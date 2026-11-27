import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { StaffAttachment } from '../../../../shared/types.ts';

/**
 * Disk-backed store for private-messaging attachments (photos, files, videos).
 * Files live under <dataDir>/uploads and are served through an authenticated
 * endpoint. Only the metadata (id/name/type/size/url) is persisted in the
 * message record, keeping the message store lightweight.
 */

const MAX_ATTACHMENT_BYTES = 20 * 1024 * 1024; // 20 MB

function resolveUploadDir(): string {
  if (process.env.UPLOAD_DIR && process.env.UPLOAD_DIR.trim()) {
    return path.resolve(process.env.UPLOAD_DIR.trim());
  }
  const dbPath = process.env.DB_PATH && process.env.DB_PATH.trim() ? process.env.DB_PATH.trim() : '';
  const baseDir = dbPath ? path.dirname(path.resolve(dbPath)) : path.resolve(process.cwd(), 'data');
  return path.join(baseDir, 'uploads');
}

export interface StoredAttachmentFile {
  attachment: StaffAttachment;
  absolutePath: string;
}

export class AttachmentStore {
  private readonly dir = resolveUploadDir();

  private ensureDir(): void {
    fs.mkdirSync(this.dir, { recursive: true });
  }

  /**
   * Persists a base64 (or data-URL) payload to disk and returns the attachment
   * metadata plus the absolute file path for streaming.
   */
  save(input: {
    name?: unknown;
    type?: unknown;
    dataBase64?: unknown;
    size?: unknown;
  }): { ok: true; file: StoredAttachmentFile } | { ok: false; error: string } {
    const raw = typeof input.dataBase64 === 'string' ? input.dataBase64 : '';
    if (!raw) return { ok: false, error: 'Aucune donnée de fichier fournie.' };

    // Strip an optional data-URL prefix (data:<type>;base64,....).
    const commaIdx = raw.indexOf(',');
    let base64 = raw;
    let declaredType = '';
    if (raw.startsWith('data:') && commaIdx !== -1) {
      declaredType = raw.slice(5, raw.indexOf(';'));
      base64 = raw.slice(commaIdx + 1);
    }

    let buffer: Buffer;
    try {
      buffer = Buffer.from(base64, 'base64');
    } catch {
      return { ok: false, error: 'Fichier illisible.' };
    }
    if (buffer.length === 0) return { ok: false, error: 'Fichier vide.' };
    if (buffer.length > MAX_ATTACHMENT_BYTES) {
      return { ok: false, error: 'Fichier trop volumineux (max 20 Mo).' };
    }

    const type = String(input.type || declaredType || 'application/octet-stream').slice(0, 120);
    const safeName = String(input.name || 'fichier').replace(/[\/\\]/g, '_').slice(0, 200) || 'fichier';
    const id = crypto.randomUUID();
    // Preserve a sensible extension from the original name.
    const extMatch = safeName.match(/\.([A-Za-z0-9]{1,8})$/);
    const ext = extMatch ? `.${extMatch[1].toLowerCase()}` : '';
    const fileName = `${id}${ext}`;

    try {
      this.ensureDir();
      fs.writeFileSync(path.join(this.dir, fileName), buffer);
    } catch {
      return { ok: false, error: "Impossible d'enregistrer le fichier." };
    }

    const declaredSize = Number(input.size);
    const attachment: StaffAttachment = {
      id,
      name: safeName,
      type,
      size: Number.isFinite(declaredSize) && declaredSize > 0 ? declaredSize : buffer.length,
      url: `/messaging/files/${id}`,
    };
    return { ok: true, file: { attachment, absolutePath: path.join(this.dir, fileName) } };
  }

  /** Resolves the absolute path + metadata for a stored attachment id, if any. */
  resolve(id: string): { absolutePath: string; size: number } | null {
    const safeId = String(id).replace(/[^A-Za-z0-9-]/g, '');
    if (!safeId) return null;
    try {
      const entries = fs.readdirSync(this.dir);
      const match = entries.find((name) => name.startsWith(`${safeId}.`) || name === safeId);
      if (!match) return null;
      const absolutePath = path.join(this.dir, match);
      const stat = fs.statSync(absolutePath);
      if (!stat.isFile()) return null;
      return { absolutePath, size: stat.size };
    } catch {
      return null;
    }
  }
}

export const attachmentStore = new AttachmentStore();