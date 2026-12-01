import { shouldForceSnapshotSync } from '../../../shared/rules.ts';
import type { CatalogSnapshot } from '../../../shared/types.ts';

const DB_NAME = 'techboutique_local_db';
// Version 2 deliberately invalidates the former browser snapshot. Some users
// still have a partially written v1 entry (without `categories`), which makes
// navigation crash as soon as the catalogue is rendered.
const DB_VERSION = 2;
const STORE_SNAPSHOT = 'snapshot';
const SNAPSHOT_KEY = 'catalog_v1';

interface LocalCacheRecord {
  key: string;
  lastSyncedAt: string | null;
  snapshot: CatalogSnapshot | null;
}

/**
 * API responses are typed at compile time, but an existing IndexedDB entry can
 * have been written by an older application version. Never let such an entry
 * take down the React tree: catalog collections must always be arrays.
 */
export function normalizeCatalogSnapshot(snapshot: CatalogSnapshot): CatalogSnapshot {
  const candidate = snapshot as CatalogSnapshot & {
    stores?: unknown;
    categories?: unknown;
    products?: unknown;
    variants?: unknown;
    stock?: unknown;
    offers?: unknown;
    settings?: unknown;
  };
  const settings = candidate.settings as { hideOutOfStock?: unknown } | undefined;

  return {
    ...candidate,
    stores: Array.isArray(candidate.stores) ? candidate.stores : [],
    categories: Array.isArray(candidate.categories) ? candidate.categories : [],
    products: Array.isArray(candidate.products) ? candidate.products : [],
    variants: Array.isArray(candidate.variants) ? candidate.variants : [],
    stock: Array.isArray(candidate.stock) ? candidate.stock : [],
    offers: Array.isArray(candidate.offers) ? candidate.offers : [],
    settings: { hideOutOfStock: settings?.hideOutOfStock === true },
  } as CatalogSnapshot;
}

function openDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_SNAPSHOT)) {
        db.createObjectStore(STORE_SNAPSHOT, { keyPath: 'key' });
      } else {
        // A v1 snapshot may predate required catalogue collections. It is
        // cheaper and safer to fetch a fresh 5-minute snapshot once.
        req.transaction?.objectStore(STORE_SNAPSHOT).clear();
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
    req.onsuccess = () => {
      const record = (req.result as LocalCacheRecord | undefined) ?? null;
      resolve(record ? { ...record, snapshot: record.snapshot ? normalizeCatalogSnapshot(record.snapshot) : null } : null);
    };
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
      snapshot: normalizeCatalogSnapshot(snapshot),
    };
    store.put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
    tx.onabort = () => resolve();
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
          const safeRemote = normalizeCatalogSnapshot(remote);
        if (
          shouldForceSnapshotSync({
            lastSyncedAt: local.lastSyncedAt,
            productsCount: local.snapshot?.products?.length ?? 0,
            variantsCount: local.snapshot?.variants?.length ?? 0,
            categoriesCount: local.snapshot?.categories?.length ?? 0,
            localVersion: local.snapshot?.version ?? null,
            remoteVersion: safeRemote.version,
          })
        ) {
          await writeLocalSnapshot(safeRemote);
        }
      })
      .catch(() => undefined);

    return { snapshot: local.snapshot, source: 'local-cache' };
  }

  const remote = normalizeCatalogSnapshot(await fetchRemoteSnapshot());
  await writeLocalSnapshot(remote);
  return { snapshot: remote, source: 'remote' };
}
