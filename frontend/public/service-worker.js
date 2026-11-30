const CACHE_NAME = 'techboutique-web-v2';
const CACHE_MAX_AGE_MS = 5 * 60 * 1000;
const APP_SHELL = ['/', '/manifest.webmanifest', '/icon.svg'];

async function putWithExpiry(cache, request, response) {
  const headers = new Headers(response.headers);
  headers.set('x-techboutique-cached-at', String(Date.now()));
  const body = await response.clone().blob();
  await cache.put(request, new Response(body, { status: response.status, statusText: response.statusText, headers }));
}

async function readFresh(cache, request) {
  const cached = await cache.match(request);
  if (!cached) return undefined;
  const cachedAt = Number(cached.headers.get('x-techboutique-cached-at'));
  if (!Number.isFinite(cachedAt) || Date.now() - cachedAt >= CACHE_MAX_AGE_MS) {
    await cache.delete(request);
    return undefined;
  }
  return cached;
}

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then(async (cache) => {
    await Promise.all(APP_SHELL.map(async (url) => {
      const response = await fetch(url, { cache: 'no-store' });
      if (response.ok) await putWithExpiry(cache, url, response);
    }));
  }));
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))),
    ),
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
  if (new URL(request.url).pathname.startsWith('/api/')) return;

  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response.ok) {
          void caches.open(CACHE_NAME).then((cache) => putWithExpiry(cache, request, response));
        }
        return response;
      })
      .catch(async () => {
        const cache = await caches.open(CACHE_NAME);
        return (await readFresh(cache, request)) || (await readFresh(cache, '/')) || Response.error();
      }),
  );
});

self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = {};
  }
  const title = data.title || 'Nouveau message';
  const options = {
    body: data.body || '',
    icon: data.icon || '/icon.svg',
    badge: '/icon.svg',
    tag: 'techboutique-message',
    data: { url: data.url || '/' },
    requireInteraction: false,
    renotify: true,
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = event.notification.data && event.notification.data.url ? event.notification.data.url : '/';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if (client.url.includes(new URL(url).origin) && 'focus' in client) {
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(url);
      }
    }),
  );
});
