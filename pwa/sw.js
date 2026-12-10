const scope = self.registration.scope;
const cachePrefix = `fluorescent-depths:${scope}:`;
const cacheName = cachePrefix + BUILD_VERSION;
const offlinePage = new URL('index.html', scope).href;
const assets = new Set(BUILD_FILES.map(file => new URL(file, scope).href));

self.addEventListener('install', event => {
  event.waitUntil(caches.open(cacheName).then(cache =>
    cache.addAll([...assets].map(url => new Request(url, { cache: 'reload' })))));
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter(name => name.startsWith(cachePrefix) && name !== cacheName)
      .map(name => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'GET' || !request.url.startsWith(scope)) return;
  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).catch(async () => (await caches.open(cacheName)).match(offlinePage)));
  } else if (assets.has(request.url)) {
    event.respondWith((async () => {
      const cached = await (await caches.open(cacheName)).match(request.url, { ignoreVary: true });
      return cached || fetch(request);
    })());
  }
});
