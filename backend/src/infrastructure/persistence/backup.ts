import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { SqlitePersistence, resolveDefaultDbPath } from './sqlite.persistence.ts';
import { PostgresPersistence } from './postgres.persistence.ts';

export interface BackupResult {
  ok: boolean;
  kind: 'sqlite' | 'postgres' | 'both';
  file?: string;
  sizeBytes?: number;
  retained?: number;
  error?: string;
}

export interface BackupOptions {
  directory?: string;
  keep?: number;
  dbPath?: string;
}

function backupDirectory(options: BackupOptions = {}): string {
  const dir =
    options.directory ??
    process.env.BACKUP_DIR ??
    path.resolve(process.cwd(), 'data', 'backups');
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function timestamp(): string {
  return new Date().toISOString().replace(/[:.]/g, '-');
}

function listBackups(dir: string, prefix: string): string[] {
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((f) => f.startsWith(prefix) && f.endsWith('.json'))
    .sort();
}

function pruneBackups(dir: string, prefix: string, keep: number): number {
  const files = listBackups(dir, prefix);
  const excess = files.length - keep;
  if (excess <= 0) return files.length;
  for (const file of files.slice(0, excess)) {
    fs.unlinkSync(path.join(dir, file));
  }
  return keep;
}

/**
 * Snapshot the SQLite working database to a JSON backup file with retention.
 */
export function backupSqlite(options: BackupOptions = {}): BackupResult {
  try {
    const dbPath = options.dbPath ?? resolveDefaultDbPath();
    if (dbPath === ':memory:') {
      return { ok: false, kind: 'sqlite', error: 'Cannot back up an in-memory SQLite database.' };
    }
    const dir = backupDirectory(options);
    const keep = Math.max(1, options.keep ?? Number(process.env.BACKUP_KEEP ?? 7));
    const sqlite = new SqlitePersistence(dbPath);
    const state = sqlite.loadState();
    sqlite.close();
    if (!state) {
      return { ok: false, kind: 'sqlite', error: 'SQLite database is not initialized.' };
    }
    const fileName = `sqlite-${timestamp()}.json`;
    const filePath = path.join(dir, fileName);
    fs.writeFileSync(filePath, JSON.stringify(state), 'utf8');
    const sizeBytes = fs.statSync(filePath).size;
    const retained = pruneBackups(dir, 'sqlite-', keep);
    return { ok: true, kind: 'sqlite', file: filePath, sizeBytes, retained };
  } catch (error) {
    return { ok: false, kind: 'sqlite', error: error instanceof Error ? error.message : String(error) };
  }
}

/**
 * Dump the PostgreSQL durable state to a JSON backup file with retention.
 * Uses a logical JSON export (portable, no pg_dump dependency required).
 */
export async function backupPostgres(options: BackupOptions = {}): Promise<BackupResult> {
  let pg: PostgresPersistence | null = null;
  try {
    pg = new PostgresPersistence(process.env.DATABASE_URL);
    await pg.initialize();
    const state = await pg.loadState();
    if (!state) {
      return { ok: false, kind: 'postgres', error: 'PostgreSQL database is not initialized.' };
    }
    const dir = backupDirectory(options);
    const keep = Math.max(1, options.keep ?? Number(process.env.BACKUP_KEEP ?? 7));
    const fileName = `postgres-${timestamp()}.json`;
    const filePath = path.join(dir, fileName);
    fs.writeFileSync(filePath, JSON.stringify(state), 'utf8');
    const sizeBytes = fs.statSync(filePath).size;
    const retained = pruneBackups(dir, 'postgres-', keep);
    return { ok: true, kind: 'postgres', file: filePath, sizeBytes, retained };
  } catch (error) {
    return { ok: false, kind: 'postgres', error: error instanceof Error ? error.message : String(error) };
  } finally {
    if (pg) await pg.close();
  }
}

export async function backupAll(options: BackupOptions = {}): Promise<BackupResult> {
  const sqlite = backupSqlite(options);
  const postgres = await backupPostgres(options);
  const ok = sqlite.ok || postgres.ok;
  return {
    ok,
    kind: 'both',
    file: sqlite.file ?? postgres.file,
    sizeBytes: (sqlite.sizeBytes ?? 0) + (postgres.sizeBytes ?? 0),
    retained: Math.max(sqlite.retained ?? 0, postgres.retained ?? 0),
    error: ok
      ? undefined
      : [sqlite.error, postgres.error].filter(Boolean).join('; ') || 'No backup source available.',
  };
}

function isMain(): boolean {
  const invoked = process.argv[1] ? process.argv[1] : '';
  return invoked.endsWith('backup.ts') || invoked.endsWith('backup.js');
}

if (isMain()) {
  const id = crypto.randomBytes(4).toString('hex');
  backupAll()
    .then((result) => {
      console.log(`[backup:${id}]`, JSON.stringify(result, null, 2));
      process.exit(result.ok ? 0 : 1);
    })
    .catch((error: unknown) => {
      console.error('Backup failed:', error instanceof Error ? error.message : error);
      process.exit(1);
    });
}