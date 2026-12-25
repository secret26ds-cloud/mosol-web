/*
 * sw.js — MOSOL 웹(PWA) 서비스 워커 (오프라인 셸 캐시)
 *
 * · 같은 출처의 정적 파일(HTML·CSS·JS·아이콘)만 캐시한다.
 * · Supabase(/auth, /rest, /storage, /realtime) 는 서비스 워커를 거치지 않고 그대로 네트워크로 보낸다.
 * · 화면 이동(navigate)은 네트워크 우선, 끊겼을 때만 캐시된 index.html 을 돌려준다.
 */
var CACHE = 'mosol-web-v1.1';
var SHELL = [
  './',
  'index.html',
  'styles.css',
  'config.js',
  'supabase-client.js',
  'holo.js',
  'season.js',
  'demo.js',
  'store.js',
  'app.js',
  'manifest.json',
  'icons/favicon.svg',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-512.png',
  'icons/apple-touch-icon.png'
];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE).then(function (cache) {
      return cache.addAll(SHELL.map(function (u) { return new Request(u, { cache: 'reload' }); }));
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function (event) {
  var req = event.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // Supabase 등 외부 요청은 그대로

  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req).then(function (res) {
        var copy = res.clone();
        caches.open(CACHE).then(function (cache) { cache.put('index.html', copy); });
        return res;
      }).catch(function () {
        return caches.match('index.html').then(function (hit) { return hit || caches.match('./'); });
      })
    );
    return;
  }

  event.respondWith(
    caches.match(req).then(function (hit) {
      if (hit) return hit;
      return fetch(req).then(function (res) {
        if (res && res.status === 200 && res.type === 'basic') {
          var copy = res.clone();
          caches.open(CACHE).then(function (cache) { cache.put(req, copy); });
        }
        return res;
      });
    })
  );
});
