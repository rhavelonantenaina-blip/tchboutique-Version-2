import { shouldForceSnapshotSync } from '../../../shared/rules.ts';
import type { CatalogSnapshot } from '../../../shared/types.ts';

const DB_NAME = 'techboutique_local_db';
const DB_VERSION = 1;
const STORE_SNAPSHOT = 'snapshot';
const SNAPSHOT_KEY = 'catalog_v1';

interface LocalCacheRecord {
  key: string;
  lastSyncedAt: string | null;
  snapshot: CatalogSnapshot | null;
}

function openDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_SNAPSHOT)) {
        db.createObjectStore(STORE_SNAPSHOT, { keyPath: 'key' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => resolve(null);
  });
}

export async function readLocalSnapshot(): Promise<LocalCacheRecord | null> {
  const db = await openDb();
  if (!db) return null;
  return new Promise((resolve) => {
    const tx = db.transaction(STORE_SNAPSHOT, 'readonly');
    const store = tx.objectStore(STORE_SNAPSHOT);
    const req = store.get(SNAPSHOT_KEY);
    req.onsuccess = () => resolve((req.result as LocalCacheRecord | undefined) ?? null);
    req.onerror = () => resolve(null);
  });
}

export async function writeLocalSnapshot(snapshot: CatalogSnapshot): Promise<void> {
  const db = await openDb();
  if (!db) return;
  return new Promise((resolve) => {
    const tx = db.transaction(STORE_SNAPSHOT, 'readwrite');
    const store = tx.objectStore(STORE_SNAPSHOT);
    const record: LocalCacheRecord = {
      key: SNAPSHOT_KEY,
      lastSyncedAt: new Date().toISOString(),
      snapshot,
    };
    store.put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
  });
}

/**
 * Synchronizes local IndexedDB/SQLite cache with the Sync API snapshot.
 * Critical fix: Forces snapshot recovery whenever products, variants, or categories
 * are empty even if local metadata indicates a prior sync.
 */
export async function syncCatalogWithLocalCache(
  fetchRemoteSnapshot: () => Promise<CatalogSnapshot>,
  forceRefresh = false,
): Promise<{ snapshot: CatalogSnapshot; source: 'remote' | 'local-cache' }> {
  const local = await readLocalSnapshot();

  const needsSync =
    forceRefresh ||
    shouldForceSnapshotSync({
      lastSyncedAt: local?.lastSyncedAt ?? null,
      productsCount: local?.snapshot?.products?.length ?? 0,
      variantsCount: local?.snapshot?.variants?.length ?? 0,
      categoriesCount: local?.snapshot?.categories?.length ?? 0,
      localVersion: local?.snapshot?.version ?? null,
    });

  if (!needsSync && local?.snapshot) {
    // Background refresh check without blocking initial render
    void fetchRemoteSnapshot()
      .then(async (remote) => {
        if (
          shouldForceSnapshotSync({
            lastSyncedAt: local.lastSyncedAt,
            productsCount: local.snapshot?.products?.length ?? 0,
            variantsCount: local.snapshot?.variants?.length ?? 0,
            categoriesCount: local.snapshot?.categories?.length ?? 0,
            localVersion: local.snapshot?.version ?? null,
            remoteVersion: remote.version,
          })
        ) {
          await writeLocalSnapshot(remote);
        }
      })
      .catch(() => undefined);

    return { snapshot: local.snapshot, source: 'local-cache' };
  }

  const remote = await fetchRemoteSnapshot();
  await writeLocalSnapshot(remote);
  return { snapshot: remote, source: 'remote' };
}
