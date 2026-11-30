const CACHE = 'techboutique-v2';
const CACHE_MAX_AGE_MS = 5 * 60 * 1000;
const PRECACHE = ['/', '/index.html'];

async function cacheResponse(cache, request, response) {
  const headers = new Headers(response.headers);
  headers.set('x-techboutique-cached-at', String(Date.now()));
  await cache.put(request, new Response(await response.clone().blob(), {
    status: response.status,
    statusText: response.statusText,
    headers,
  }));
}

async function getFreshCache(cache, request) {
  const cached = await cache.match(request);
  const cachedAt = Number(cached?.headers.get('x-techboutique-cached-at'));
  if (!cached || !Number.isFinite(cachedAt) || Date.now() - cachedAt >= CACHE_MAX_AGE_MS) {
    if (cached) await cache.delete(request);
    return undefined;
  }
  return cached;
}

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then(async (cache) => {
    await Promise.all(PRECACHE.map(async (url) => {
      const response = await fetch(url, { cache: 'no-store' });
      if (response.ok) await cacheResponse(cache, url, response);
    }));
  }).catch(() => undefined));
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))),
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // Ne pas mettre en cache les appels API (données dynamiques).
  if (url.pathname.startsWith('/api/')) return;
  // Stratégie stale-while-revalidate pour les ressources statiques.
  event.respondWith(
    caches.open(CACHE).then(async (cache) => {
      const cached = await getFreshCache(cache, req);
      const fetchPromise = fetch(req)
        .then((res) => {
          if (res && res.status === 200 && (url.origin === self.location.origin)) {
            void cacheResponse(cache, req, res);
          }
          return res;
        })
        .catch(() => cached);
      return cached || fetchPromise;
    }),
  );
});
