const CACHE_VERSION = 'planner-2027-v3';
const HTML_CACHE = CACHE_VERSION + '-html';
const ASSETS_CACHE = CACHE_VERSION + '-assets';

const PRECACHE_URLS = ['./', './index.html', './manifest.json', './icon.svg'];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(HTML_CACHE)
      .then(cache => cache.addAll(PRECACHE_URLS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => !k.startsWith(CACHE_VERSION)).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // Navigation HTML : network-first avec timeout
  if (req.mode === 'navigate' || (req.headers.get('accept') || '').includes('text/html')){
    event.respondWith(
      Promise.race([
        fetch(req).then(res => {
          const copy = res.clone();
          caches.open(HTML_CACHE).then(c => c.put(req, copy));
          return res;
        }),
        new Promise((_, reject) => setTimeout(() => reject(), 2500))
      ]).catch(() => caches.match(req).then(r => r || caches.match('./index.html')))
    );
    return;
  }

  // Fonts Google : cache-first
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com'){
    event.respondWith(
      caches.match(req).then(cached => {
        if (cached) return cached;
        return fetch(req).then(res => {
          if (res.status === 200 || res.type === 'opaque'){
            const copy = res.clone();
            caches.open(ASSETS_CACHE).then(c => c.put(req, copy));
          }
          return res;
        });
      })
    );
    return;
  }

  // Autres : cache-first + runtime cache
  event.respondWith(
    caches.match(req).then(cached => {
      if (cached) return cached;
      return fetch(req).then(res => {
        if (res.status === 200 && (res.type === 'basic' || res.type === 'cors')){
          const copy = res.clone();
          caches.open(ASSETS_CACHE).then(c => c.put(req, copy));
        }
        return res;
      }).catch(() => cached);
    })
  );
});

self.addEventListener('message', event => {
  if (event.data === 'SKIP_WAITING') self.skipWaiting();
});