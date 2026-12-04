// The Gridiron Gentlemen's Society — service worker
// Strategy:
//  - HTML / navigations: NETWORK-FIRST. The site republishes constantly
//    (weekly updates + live polling), so the page must always try the
//    network first and only fall back to the cached copy when offline.
//  - Manifest + icons: stale-while-revalidate (they rarely change).
//  - Everything else: pass through to the network untouched.
var CACHE_NAME = 'gg-society-v1';
var STATIC_ASSETS = [
  'manifest.webmanifest',
  'icon-192.png',
  'icon-512.png',
  'icon-maskable-512.png',
  'apple-touch-icon.png'
];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE_NAME).then(function (cache) {
      return cache.addAll(STATIC_ASSETS);
    }).then(function () {
      return self.skipWaiting();
    })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (key) {
        if (key !== CACHE_NAME) return caches.delete(key);
      }));
    }).then(function () {
      return self.clients.claim();
    })
  );
});

self.addEventListener('fetch', function (event) {
  var request = event.request;
  if (request.method !== 'GET') return;

  var url = new URL(request.url);
  if (url.origin !== self.location.origin) return; // leave cross-origin (fonts etc.) alone

  var isNavigation = request.mode === 'navigate' ||
    (request.headers.get('accept') || '').indexOf('text/html') !== -1;

  if (isNavigation) {
    // Network-first: fresh page whenever possible, cache only as offline fallback.
    event.respondWith(
      fetch(request).then(function (response) {
        var copy = response.clone();
        caches.open(CACHE_NAME).then(function (cache) {
          cache.put('index.html', copy);
        });
        return response;
      }).catch(function () {
        return caches.match('index.html', { ignoreSearch: true });
      })
    );
    return;
  }

  var isStatic = STATIC_ASSETS.some(function (asset) {
    return url.pathname.endsWith('/' + asset) || url.pathname.endsWith(asset);
  });

  if (isStatic) {
    // Stale-while-revalidate for manifest + icons.
    event.respondWith(
      caches.match(request, { ignoreSearch: true }).then(function (cached) {
        var network = fetch(request).then(function (response) {
          var copy = response.clone();
          caches.open(CACHE_NAME).then(function (cache) {
            cache.put(request, copy);
          });
          return response;
        }).catch(function () {
          return cached;
        });
        return cached || network;
      })
    );
  }
  // All other same-origin requests: default browser network behavior.
});
