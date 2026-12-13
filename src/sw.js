// The build supplies CACHE and PRECACHE. Map data is cached as each layer loads.
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(PRECACHE))
      .then(() => self.skipWaiting()),
  );
});
self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      // Layer URLs are content-addressed and cached by the app, including the first visit.
      for (const name of names) {
        if (name.startsWith('changwon-smash-') && name !== CACHE) await caches.delete(name);
      }
      await self.clients.claim();
    })(),
  );
});
self.addEventListener('fetch', (event) => {
  const req = event.request,
    url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin || url.pathname.endsWith('.gz')) return;
  const immutable = url.pathname.startsWith('/assets/');
  const page = req.mode === 'navigate';
  if (!immutable && !page && !['/icon.svg', '/manifest.json', '/og.jpg'].includes(url.pathname)) return;
  let saved;
  const response = (async () => {
    const cache = await caches.open(CACHE).catch(() => null);
    if (immutable) {
      const hit = await cache?.match(req);
      if (hit) return hit;
    }
    try {
      const res = await fetch(req);
      if (res.ok && cache && (!page || ['/', '/index.html'].includes(url.pathname))) {
        saved = cache.put(page ? 'index.html' : req, res.clone()).catch(() => {});
      }
      return res;
    } catch {
      return (await cache?.match(page ? 'index.html' : req)) || Response.error();
    }
  })();
  event.respondWith(response);
  event.waitUntil(response.then(() => saved));
});
