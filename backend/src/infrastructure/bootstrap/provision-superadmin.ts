/**
 * Superadmin provisioning CLI.
 *
 * Creates or resets the single SUPERADMIN account without going through the
 * public API or the dashboard. Use this once during initial deployment, and
 * later to rotate the superadmin password if needed.
 *
 * Usage:
 *   node backend/src/infrastructure/bootstrap/provision-superadmin.ts \
 *     --email owner@example.mg \
 *     --password "A-Unique-12-Plus-Char-Passphrase" \
 *     --name "Owner Name"
 *
 * The password can also be supplied via the SUPERADMIN_PASSWORD env var to
 * avoid leaving it in the shell history (the flag takes precedence if both).
 */
import 'dotenv/config';
import crypto from 'node:crypto';
import { TechBoutiqueStore } from '../persistence/techboutique.store.ts';
import { shouldUsePostgres } from '../persistence/postgres.config.ts';

interface CliArgs {
  email: string;
  password: string;
  name: string;
}

function parseArgs(argv: string[]): CliArgs {
  const args: Partial<CliArgs> = {};
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (!arg) continue;
    if (arg === '--email') args.email = argv[++i];
    else if (arg === '--password') args.password = argv[++i];
    else if (arg === '--name') args.name = argv[++i];
    else if (arg.startsWith('--email=')) args.email = arg.slice(8);
    else if (arg.startsWith('--password=')) args.password = arg.slice(11);
    else if (arg.startsWith('--name=')) args.name = arg.slice(7);
  }
  return {
    email: args.email ?? process.env.SUPERADMIN_EMAIL ?? '',
    password: args.password ?? process.env.SUPERADMIN_PASSWORD ?? '',
    name: args.name ?? process.env.SUPERADMIN_NAME ?? '',
  };
}

function printHelp(): void {
  console.log(`
Superadmin provisioning CLI — TechBoutique

Usage:
  node backend/src/infrastructure/bootstrap/provision-superadmin.ts \\
    --email owner@example.mg \\
    --password "A-Unique-12-Plus-Char-Passphrase" \\
    --name "Owner Name"

Options:
  --email       Email address of the superadmin (required)
  --password    Password, min 12 chars, letters + digits (required)
  --name        Display name (optional, defaults to "Superadmin TechBoutique")

Environment variables (used if flags are omitted):
  SUPERADMIN_EMAIL
  SUPERADMIN_PASSWORD
  SUPERADMIN_NAME

This script creates the initial SUPERADMIN on an empty database, or resets the
password if a SUPERADMIN already exists. The password never appears in API
responses (it is stored as an scrypt hash).
`);
}

async function main(): Promise<void> {
  if (shouldUsePostgres()) {
    throw new Error('Provisionnement PostgreSQL indisponible : cette commande ne modifie que SQLite.');
  }
  const { email, password, name } = parseArgs(process.argv.slice(2));

  if (!email || !password) {
    printHelp();
    process.exit(1);
    return;
  }

  const dbPath = process.env.DB_PATH ?? 'data/techboutique.sqlite';
  const store = new TechBoutiqueStore(dbPath);

  const result = store.provisionSuperadmin({ email, password, name });

  if (!result.ok) {
    console.error(`[provision] Error: ${result.error}`);
    process.exit(1);
    return;
  }

  const modeLabel = result.mode === 'created' ? 'created' : 'password reset';
  console.log(`[provision] Superadmin ${modeLabel}: ${result.user.email}`);
  console.log(`[provision] User ID: ${result.user.id}`);
  console.log('[provision] The password is stored as an scrypt hash and never exposed via API.');
  process.exit(0);
}

void main().catch((error: unknown) => {
  console.error('[provision] Fatal error:', error instanceof Error ? error.message : error);
  process.exit(1);
});
