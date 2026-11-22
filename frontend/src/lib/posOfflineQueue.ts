import { apiRequest } from './api.ts';

/**
 * Offline-capable POS sale queue backed by IndexedDB.
 *
 * When the cashier's device loses connectivity, sales are enqueued locally and
 * replayed to POST /api/v1/pos/sales once the connection is restored. Each
 * queued sale carries a client-generated idempotencyKey so replays are safe
 * (the backend deduplicates by idempotencyKey).
 */

export interface QueuedPosSale {
  localId: string;
  sessionId: string;
  idempotencyKey: string;
  paymentMethod: string;
  customerId?: string;
  customerName?: string;
  customerPhone?: string;
  items: Array<{ variantId: string; quantity: number }>;
  queuedAt: string;
  status: 'pending' | 'syncing' | 'synced' | 'failed';
  error?: string;
  remoteOrderId?: string;
}

const DB_NAME = 'techboutique_pos_offline';
const DB_VERSION = 1;
const STORE = 'sale_queue';

function openDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) {
        const store = db.createObjectStore(STORE, { keyPath: 'localId' });
        store.createIndex('status', 'status', { unique: false });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => resolve(null);
  });
}

export function generateIdempotencyKey(): string {
  const rand =
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  return `pos-offline-${rand}`;
}

export async function enqueueSale(
  sale: Omit<QueuedPosSale, 'localId' | 'queuedAt' | 'status'>,
): Promise<QueuedPosSale | null> {
  const record: QueuedPosSale = {
    ...sale,
    localId: `local-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    idempotencyKey: sale.idempotencyKey || generateIdempotencyKey(),
    queuedAt: new Date().toISOString(),
    status: 'pending',
  };
  const db = await openDb();
  if (!db) return null;
  const saved = await new Promise<boolean>((resolve) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).put(record);
    tx.oncomplete = () => {
      db.close();
      resolve(true);
    };
    tx.onerror = () => {
      db.close();
      resolve(false);
    };
  });
  return saved ? record : null;
}

export async function listQueue(): Promise<QueuedPosSale[]> {
  const db = await openDb();
  if (!db) return [];
  return new Promise((resolve) => {
    const tx = db.transaction(STORE, 'readonly');
    const req = tx.objectStore(STORE).getAll();
    req.onsuccess = () => resolve((req.result as QueuedPosSale[]) ?? []);
    req.onerror = () => resolve([]);
  });
}

async function updateRecord(id: string, patch: Partial<QueuedPosSale>): Promise<void> {
  const db = await openDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    const tx = db.transaction(STORE, 'readwrite');
    const store = tx.objectStore(STORE);
    const getReq = store.get(id);
    getReq.onsuccess = () => {
      const current = getReq.result as QueuedPosSale | undefined;
      if (current) store.put({ ...current, ...patch });
    };
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
  });
}

async function removeRecord(id: string): Promise<void> {
  const db = await openDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
  });
}

export interface SyncResult {
  synced: number;
  failed: number;
  remaining: number;
}

/**
 * Replays all pending queued sales to the backend. Called on reconnection and
 * on app foreground. Idempotent: replays are safe to repeat.
 */
export async function syncPendingSales(): Promise<SyncResult> {
  const queue = await listQueue();
  const pending = queue.filter((s) => s.status === 'pending' || s.status === 'failed');
  let synced = 0;
  let failed = 0;

  for (const sale of pending) {
    await updateRecord(sale.localId, { status: 'syncing' });
    try {
      const res = await apiRequest<{ order: { id: string }; deduplicated: boolean }>('/pos/sales', {
        method: 'POST',
        body: JSON.stringify({
          sessionId: sale.sessionId,
          idempotencyKey: sale.idempotencyKey,
          paymentMethod: sale.paymentMethod,
          customerId: sale.customerId,
          customerName: sale.customerName,
          customerPhone: sale.customerPhone,
          items: sale.items,
        }),
      });
      await removeRecord(sale.localId);
      synced += 1;
      void res;
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Échec de synchronisation.';
      await updateRecord(sale.localId, { status: 'failed', error: message });
      failed += 1;
    }
  }

  const remaining = (await listQueue()).filter((s) => s.status === 'pending' || s.status === 'failed').length;
  return { synced, failed, remaining };
}

/**
 * Registers connectivity + visibility listeners to auto-sync the queue.
 * Returns a cleanup function.
 */
export function registerOfflineAutoSync(onSync?: (result: SyncResult) => void): () => void {
  const trySync = () => {
    if (typeof navigator === 'undefined' || !navigator.onLine) return;
    void syncPendingSales().then((r) => {
      if (onSync && (r.synced > 0 || r.failed > 0)) onSync(r);
    });
  };

  const onVisibilityChange = () => {
    if (document.visibilityState === 'visible') trySync();
  };

  window.addEventListener('online', trySync);
  document.addEventListener('visibilitychange', onVisibilityChange);
  trySync();

  return () => {
    window.removeEventListener('online', trySync);
    document.removeEventListener('visibilitychange', onVisibilityChange);
  };
}
