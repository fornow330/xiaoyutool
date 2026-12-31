/* 小羽工具箱 Service Worker —— 离线可用，且不残留旧版本 */
const CACHE = 'xy-toolbox-v267';
const CORE = ['./', './index.html', './manifest.json', './icon-192.png', './icon-512.png','./toolbox-static.js','./app.js','./lib.js'];
// 大体积数据表按需缓存：不走 cache:reload，允许命中浏览器 HTTP 缓存，减少每次更新的重复下载
const WARM = ['./cn-data.js'];

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    await Promise.all(CORE.map(u => c.add(new Request(u, { cache: 'reload' })).catch(() => {})));
    await Promise.all(WARM.map(u => c.add(u).catch(() => {})));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.endsWith('/sw.js')) return;

  // 页面导航：网络优先，保证总是最新版本；断网回缓存
  if (req.mode === 'navigate' || url.pathname.endsWith('/index.html') || url.pathname === '/' || url.pathname === '') {
    e.respondWith((async () => {
      try {
        const res = await fetch(req, { cache: 'no-store' });
        if (res && res.ok) {
          const c = await caches.open(CACHE);
          c.put('./index.html', res.clone());
        }
        return res;
      } catch (err) {
        const hit = await caches.match('./index.html');
        return hit || Response.error();
      }
    })());
    return;
  }

  // 其他同源静态资源：缓存优先，后台顺带更新
  e.respondWith((async () => {
    const cached = (await caches.match(req)) || (await caches.match(req, { ignoreSearch: true }));
    const network = fetch(req).then(res => {
      if (res && res.ok) caches.open(CACHE).then(c => c.put(req, res.clone())).catch(() => {});
      return res;
    }).catch(() => null);
    return cached || (await network) || Response.error();
  })());
});
