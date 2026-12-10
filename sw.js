/* 70 Tools 离线壳
 * 目的：首访之后，入口页直接从本地读，绕开国内到 Cloudflare 边缘的慢握手。
 * 策略：导航请求「缓存优先 + 后台静默更新」；静态小资源「缓存优先」。
 * 换版本：把 V 改一下（每次部署都改），旧缓存会在 activate 时清掉。
 * 注意：所有 key 都按 SW 的作用域算，这样挂在 70z.xyz/ 和 70-z.github.io/filedrop/ 下都能用。
 */
const V = 'v6-2026-12-10';
const CACHE = '70tools-' + V;

const SCOPE = self.registration.scope;                       // .../ 或 .../filedrop/
const URL_SHELL = new URL('./', SCOPE).href;                // 目录首页
const KEY_SHELL = new URL('index.html', SCOPE).pathname;    // 缓存里用的 key
const KEY_ICON = new URL('converter-icon.jpg', SCOPE).pathname;

const OFFLINE_HTML = '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
  + '<title>线路有点慢</title>'
  + '<div style="margin:0;background:#0f0a0d;color:#f6eef2;font:14px/1.7 -apple-system,system-ui,sans-serif;display:grid;place-items:center;min-height:100vh;text-align:center;padding:24px">'
  + '<div><div style="font-size:19px;font-weight:600;margin-bottom:8px">这条线路暂时连不上</div>'
  + '<p style="color:#ad98a3;margin:0 0 18px">等一下再试，或者换镜像打开。</p>'
  + '<button onclick="location.reload()" style="font:inherit;padding:10px 20px;border-radius:10px;border:1px solid #ff5f8e;background:rgba(255,95,142,.15);color:#ff5f8e">重试</button>'
  + '<p style="margin-top:18px;font-size:12px"><a href="https://70-z.github.io/filedrop/" style="color:#77626e">镜像 70-z.github.io/filedrop</a></p>'
  + '</div></div>';

// 单个文件最多等 6 秒：线路烂的时候宁可不缓存，也不能让 install 卡死
// （install 挂太久会被浏览器直接掐掉，等于离线壳永远装不上）
function grab(c, key, url, ms) {
  return (async function () {
    let ctl = null, timer = null;
    try { ctl = new AbortController(); } catch (e) {}
    timer = setTimeout(function () { try { if (ctl) ctl.abort(); } catch (e) {} }, ms || 6000);
    try {
      const r = await fetch(url, { cache: 'reload', signal: ctl ? ctl.signal : undefined });
      if (r && r.ok) await c.put(key, r);
    } catch (err) { /* 这次没拿到就算了，运行时还会补 */ }
    clearTimeout(timer);
  })();
}

self.addEventListener('install', function (e) {
  e.waitUntil((async function () {
    const c = await caches.open(CACHE);
    // 三个页面一起铺，装完之后门户 / R3 / 转换器都是秒开
    await Promise.all([
      grab(c, KEY_SHELL, URL_SHELL),
      grab(c, KEY_ICON, new URL('converter-icon.jpg', SCOPE).href),
      grab(c, new URL('r3/index.html', SCOPE).pathname, new URL('r3/', SCOPE).href),
      grab(c, new URL('converter/index.html', SCOPE).pathname, new URL('converter/', SCOPE).href)
    ]);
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
      // 没缓存时也别无限等：15 秒还拿不到就给一页能重试的说明
      const r = await Promise.race([
        net,
        new Promise(function (res) { setTimeout(function () { res(null); }, 15000); })
      ]);
      if (r) return r;
      return new Response(OFFLINE_HTML, {
        status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' }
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
