// BLQ HQ service worker: keeps the shell installable and usable offline.
// Pages are network-first so a new deploy is picked up on the next visit; hashed build
// assets are cache-first because their names already change with every release.
const VERSION = 'blq-v2';
const CACHE = 'blq-' + VERSION;
const BASE = new URL(self.registration.scope).pathname;
const PRECACHE = [
  BASE,
  BASE + 'hq/',
  BASE + 'offline.html',
  BASE + 'icons/icon-192.png',
  BASE + 'icons/icon-512.png',
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE).then(async cache => {
      await Promise.all(PRECACHE.map(url => cache.add(url).catch(() => {})));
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
          const fresh = await fetch(request);
          if (fresh.ok) {
            const cache = await caches.open(CACHE);
            cache.put(request, fresh.clone());
          }
          return fresh;
        } catch {
          return (await caches.match(request)) || (await caches.match(BASE + 'offline.html')) || Response.error();
        }
      })(),
    );
    return;
  }

  if (url.pathname.includes('/_next/static/') || url.pathname.includes('/icons/')) {
    event.respondWith(
      (async () => {
        const cached = await caches.match(request);
        if (cached) return cached;
        const fresh = await fetch(request);
        if (fresh.ok) {
          const cache = await caches.open(CACHE);
          cache.put(request, fresh.clone());
        }
        return fresh;
      })(),
    );
  }
});
