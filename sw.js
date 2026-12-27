const CACHE = 'slides-missa-v1-6-0';
const ATIVOS = [
  './',
  './index.html',
  './manifest.json',
  './icon-192.png',
  './icon-512.png',
  './css/app.css',
  './js/assets.js',
  './js/core.js',
  './js/liturgia.js',
  './js/escala.js',
  './js/app.js'
];
const ATIVOS_EXTERNOS = [
  'https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js',
  'https://www.gstatic.com/firebasejs/10.14.1/firebase-app-compat.js',
  'https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore-compat.js',
  'https://www.gstatic.com/firebasejs/10.14.1/firebase-auth-compat.js',
  'https://fonts.googleapis.com/css2?family=Alegreya:wght@600;700&family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;600&display=swap'
];
const ORIGENS_CDN = [
  'https://cdnjs.cloudflare.com',
  'https://www.gstatic.com',
  'https://fonts.googleapis.com',
  'https://fonts.gstatic.com'
];

self.addEventListener('install', function (e) {
  e.waitUntil(
    caches.open(CACHE).then(function (c) {
      return c.addAll(ATIVOS).then(function () {
        return Promise.all(ATIVOS_EXTERNOS.map(function (u) {
          return fetch(u).then(function (resp) {
            if (resp && (resp.status === 200 || resp.type === 'opaque')) {
              return c.put(u, resp);
            }
          }).catch(function () { /* ignora se offline durante o install */ });
        }));
      });
    })
  );
  self.skipWaiting();
});

self.addEventListener('activate', function (e) {
  e.waitUntil(
    caches.keys().then(function (chaves) {
      return Promise.all(
        chaves.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); })
      );
    })
  );
  self.clients.claim();
});

self.addEventListener('fetch', function (e) {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  if (url.origin === location.origin) {
    e.respondWith(
      fetch(e.request)
        .then(function (resp) {
          if (resp && resp.status === 200) {
            const clone = resp.clone();
            caches.open(CACHE).then(function (c) { c.put(e.request, clone); });
          }
          return resp;
        })
        .catch(function () { return caches.match(e.request); })
    );
    return;
  }
  if (ORIGENS_CDN.indexOf(url.origin) >= 0) {
    e.respondWith(
      caches.match(e.request).then(function (hit) {
        const rede = fetch(e.request).then(function (resp) {
          if (resp && (resp.status === 200 || resp.type === 'opaque')) {
            const clone = resp.clone();
            caches.open(CACHE).then(function (c) { c.put(e.request, clone); });
          }
          return resp;
        }).catch(function () { return hit; });
        return hit || rede;
      })
    );
  }
});
