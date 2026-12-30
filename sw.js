// BLQ HQ service worker: keeps the shell installable and usable offline.
// Pages are network-first so a new deploy is picked up on the next visit; hashed build
// assets are cache-first because their names already change with every release.
const VERSION = 'blq-v5';
const CACHE = 'blq-' + VERSION;
const BASE = new URL(self.registration.scope).pathname;
// Install without replaying the homepage and HQ downloads on a cold public visit.
// Pre-cache /higher/ so Solo Flight Mode loads even if opened directly in Airplane Mode!
const OFFLINE = BASE + 'offline.html';
const HIGHER_SHELL = BASE + 'higher/';

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE).then(async cache => {
      await Promise.all([
        cache.add(OFFLINE).catch(() => {}),
        cache.add(HIGHER_SHELL).catch(() => {}),
      ]);
      await self.skipWaiting();
    }),
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(keys.filter(key => key.startsWith('blq-') && key !== CACHE).map(key => caches.delete(key)));
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith(BASE+'hq/poster-files/')) return;

  if (request.mode === 'navigate' && /^event-0\/(crew|play|screen|pass|order)\/?$/.test(url.pathname.slice(BASE.length))) return;

  if (request.mode === 'navigate') {
    event.respondWith(
      (async () => {
        try {
          const fresh = await fetch(request, {cache: 'no-cache'});
          if (fresh.ok) {
            const cache = await caches.open(CACHE);
            event.waitUntil(cache.put(request, fresh.clone()).catch(() => {}));
          }
          return fresh;
        } catch {
          return (await caches.match(request)) || (await caches.match(OFFLINE)) || Response.error();
        }
      })(),
    );
    return;
  }

  // Only public artwork. Reuse an existing print immediately on repeat
  // visits, and allow unversioned photos to change between releases.
  if (request.destination === 'image' && !request.headers.has('range') &&
      (url.pathname.startsWith(BASE + 'images/plates/') || url.pathname.startsWith(BASE + 'editorial/'))) {
    const cache = caches.open(CACHE);
    const cached = cache.then(store => store.match(request));
    const refresh = fetch(request);
    event.waitUntil(refresh.then(async response => {
      if (response.status === 200 && !/no-store|private/i.test(response.headers.get('cache-control') || '')) {
        const copy = response.clone();
        await (await cache).put(request, copy);
      }
    }).catch(() => {}));
    event.respondWith(cached.then(response => response || refresh, () => refresh));
    return;
  }

  if (url.pathname.startsWith(BASE + '_next/static/') ||
      url.pathname.startsWith(BASE + 'icons/') ||
      url.pathname.startsWith(BASE + 'images/cover/v1/') ||
      url.pathname.startsWith(BASE + 'images/cover/v2/') ||
      url.pathname.startsWith(BASE + 'images/cover/v3/') ||
      url.pathname.startsWith(BASE + 'images/prints/v1/')) {
    event.respondWith(
      (async () => {
        const cached = await caches.match(request);
        if (cached) return cached;
        const fresh = await fetch(request);
        if (fresh.ok) {
          const cache = await caches.open(CACHE);
          event.waitUntil(cache.put(request, fresh.clone()).catch(() => {}));
        }
        return fresh;
      })(),
    );
  }
});
