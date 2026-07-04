/* ============================================================
   sw.js —— Service Worker：离线缓存
   策略：
   - install 阶段预缓存所有静态资源
   - 请求命中缓存直接返回（cache-first）
   - 换版本号 CACHE_VERSION 即可强制刷新
   ============================================================ */

const CACHE_VERSION = 'md-notebook-v1';

const ASSETS = [
  './',
  './index.html',
  './style.css',
  './db.js',
  './app.js',
  './vendor/marked.min.js',
  './manifest.json',
  './icons/icon-192.png',
  './icons/icon-512.png',
];

/* -------- install：预缓存 -------- */
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_VERSION).then((cache) => {
      // 用 addAll 一次性缓存；单个失败会整体失败，方便发现问题
      return cache.addAll(ASSETS);
    }).then(() => self.skipWaiting())
  );
});

/* -------- activate：清理旧版本 -------- */
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(
      keys.filter((k) => k !== CACHE_VERSION).map((k) => caches.delete(k))
    )).then(() => self.clients.claim())
  );
});

/* -------- fetch：cache-first -------- */
self.addEventListener('fetch', (event) => {
  const req = event.request;

  // 只处理 GET
  if (req.method !== 'GET') return;

  // 只处理同源
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  event.respondWith(
    caches.match(req).then((cached) => {
      if (cached) return cached;
      // 未命中缓存：走网络，成功则顺手写入缓存（应对 SW 更新期）
      return fetch(req).then((res) => {
        if (res && res.status === 200 && res.type === 'basic') {
          const copy = res.clone();
          caches.open(CACHE_VERSION).then((cache) => cache.put(req, copy));
        }
        return res;
      }).catch(() => {
        // 完全离线且无缓存时，导航请求兜底返回 index.html
        if (req.mode === 'navigate') {
          return caches.match('./index.html');
        }
        return new Response('', { status: 504, statusText: 'Offline' });
      });
    })
  );
});
