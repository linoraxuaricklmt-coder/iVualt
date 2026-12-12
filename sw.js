const SCOPE = self.registration.scope;
const PREFIX = 'iVualt-v3:' + SCOPE + ':';
const CACHE_NAME = PREFIX + '3.1.1';
const FONT_CACHE = PREFIX + 'fonts-v1';

const CORE_ASSETS = [
  './',
  './index.html',
  './styles.css',
  './crypto.js',
  './storage.js',
  './motion3d.js',
  './app.js',
  './manifest.json',
  './icon.svg',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      await cache.addAll(CORE_ASSETS.map((p) => new Request(p, { cache: 'reload' })));
      await cache.add('./README.md').catch(() => {});
    }),
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      await Promise.all(
        names
          .filter((n) => n.startsWith('iVualt') && n.includes(SCOPE) && n !== CACHE_NAME && n !== FONT_CACHE)
          .map((n) => caches.delete(n)),
      );
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  if (url.origin === 'https://fonts.googleapis.com' || url.origin === 'https://fonts.gstatic.com') {
    event.respondWith(
      caches.open(FONT_CACHE).then(async (cache) => {
        const hit = await cache.match(req);
        if (hit) return hit;
        try {
          const res = await fetch(req);
          if (res.ok || res.type === 'opaque') cache.put(req, res.clone());
          return res;
        } catch {
          return hit || new Response('', { status: 504 });
        }
      }),
    );
    return;
  }

  if (!url.href.startsWith(SCOPE)) return;

  event.respondWith(
    caches.open(CACHE_NAME).then(async (cache) => {
      const hit = await cache.match(req, { ignoreSearch: true });
      if (hit) return hit;
      try {
        const res = await fetch(req);
        if (res.ok) cache.put(req, res.clone());
        return res;
      } catch {
        return (await cache.match('./index.html')) || new Response('Offline', { status: 503 });
      }
    }),
  );
});
