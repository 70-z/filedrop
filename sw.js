/* 70 Tools 离线壳
 * 目的：首访之后，入口页直接从本地读，绕开国内到 Cloudflare 边缘的慢握手。
 * 策略：导航请求「缓存优先 + 后台静默更新」；静态小资源「缓存优先」。
 * 换版本：把 V 改一下（每次部署都改），旧缓存会在 activate 时清掉。
 * 注意：所有 key 都按 SW 的作用域算，这样挂在 70z.xyz/ 和 70-z.github.io/filedrop/ 下都能用。
 */
const V = 'v5-2026-12-10';
const CACHE = '70tools-' + V;

const SCOPE = self.registration.scope;                       // .../ 或 .../filedrop/
const URL_SHELL = new URL('./', SCOPE).href;                // 目录首页
const KEY_SHELL = new URL('index.html', SCOPE).pathname;    // 缓存里用的 key
const KEY_ICON = new URL('converter-icon.jpg', SCOPE).pathname;

self.addEventListener('install', function (e) {
  e.waitUntil((async function () {
    const c = await caches.open(CACHE);
    const jobs = [
      [KEY_SHELL, URL_SHELL],
      [KEY_ICON, new URL('converter-icon.jpg', SCOPE).href]
    ].map(async function (pair) {
      try {
        const r = await fetch(pair[1], { cache: 'reload' });
        if (r && r.ok) await c.put(pair[0], r);
      } catch (err) { /* 线路太差就算了，下次再说 */ }
    });
    await Promise.all(jobs);
    self.skipWaiting();
  })());
});

self.addEventListener('activate', function (e) {
  e.waitUntil((async function () {
    const cur = await caches.open(CACHE);
    const ready = (await cur.keys()).length > 0;   // 新缓存没铺好就先留着旧的，别把用户唯一的离线副本删了
    const keys = await caches.keys();
    if (ready) {
      await Promise.all(keys.filter(function (k) {
        return k.indexOf('70tools-') === 0 && k !== CACHE;
      }).map(function (k) { return caches.delete(k); }));
    }
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', function (e) {
  const req = e.request;
  if (req.method !== 'GET') return;

  let url;
  try { url = new URL(req.url); } catch (err) { return; }
  if (url.origin !== self.location.origin) return;   // GitHub API / R3 一律直连，不插手

  // 页面导航：有缓存立刻给（秒开），同时后台拉新版本存起来
  if (req.mode === 'navigate') {
    e.respondWith((async function () {
      const cache = await caches.open(CACHE);
      const key = url.pathname.slice(-1) === '/' ? url.pathname + 'index.html' : url.pathname;
      const hit = await cache.match(key, { ignoreSearch: true });
      const net = fetch(req).then(function (r) {
        if (r && r.ok) cache.put(key, r.clone()).catch(function () {});
        return r;
      }).catch(function () { return null; });

      if (hit) return hit;
      const r = await net;
      if (r) return r;
      return new Response('这条线路暂时连不上，稍后再试。', {
        status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' }
      });
    })());
    return;
  }

  // 静态小资源：图标、样式、脚本、字体
  if (/\.(jpe?g|png|gif|svg|webp|ico|css|js|woff2?)$/i.test(url.pathname)) {
    e.respondWith((async function () {
      const cache = await caches.open(CACHE);
      const hit = await cache.match(req, { ignoreSearch: true });
      if (hit) return hit;
      try {
        const r = await fetch(req);
        if (r && r.ok) cache.put(req, r.clone()).catch(function () {});
        return r;
      } catch (err) {
        return new Response('', { status: 504 });
      }
    })());
  }
});
