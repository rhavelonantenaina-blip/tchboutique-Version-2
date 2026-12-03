import crypto from 'node:crypto';

export interface IdempotencyRequest {
  actorId: string;
  method: string;
  path: string;
  key: string;
  body: unknown;
}

interface IdempotencyEntry {
  bodyDigest: string;
  status: number;
  response: unknown;
  createdAt: number;
}

export type IdempotencyLookup =
  | { kind: 'miss' }
  | { kind: 'conflict' }
  | { kind: 'replay'; status: number; body: unknown };

export class IdempotencyStore {
  private readonly entries = new Map<string, IdempotencyEntry>();
  private readonly now: () => number;
  private readonly ttlMs: number;
  private readonly maxEntries: number;

  constructor(options: { now?: () => number; ttlMs?: number; maxEntries?: number } = {}) {
    this.now = options.now ?? Date.now;
    this.ttlMs = options.ttlMs ?? 24 * 60 * 60 * 1000;
    this.maxEntries = options.maxEntries ?? 10_000;
  }

  get size(): number {
    return this.entries.size;
  }

  lookup(request: IdempotencyRequest): IdempotencyLookup {
    this.prune();
    const entry = this.entries.get(this.scope(request));
    if (!entry) return { kind: 'miss' };
    if (entry.bodyDigest !== this.digest(request.body)) return { kind: 'conflict' };
    return { kind: 'replay', status: entry.status, body: entry.response };
  }

  record(request: IdempotencyRequest, status: number, response: unknown): void {
    this.prune();
    const scope = this.scope(request);
    this.entries.delete(scope);
    this.entries.set(scope, {
      bodyDigest: this.digest(request.body),
      status,
      response,
      createdAt: this.now(),
    });
    while (this.entries.size > this.maxEntries) {
      const oldest = this.entries.keys().next().value;
      if (oldest === undefined) break;
      this.entries.delete(oldest);
    }
  }

  private prune(): void {
    const cutoff = this.now() - this.ttlMs;
    for (const [scope, entry] of this.entries) {
      if (entry.createdAt > cutoff) break;
      this.entries.delete(scope);
    }
  }

  private scope(request: IdempotencyRequest): string {
    return `${request.actorId}\u0000${request.method.toUpperCase()}\u0000${request.path}\u0000${request.key}`;
  }

  private digest(body: unknown): string {
    return crypto.createHash('sha256').update(JSON.stringify(body) ?? '').digest('hex');
  }
}
