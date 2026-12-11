const CACHE = 'xy-toolbox-v57';
const PRE = ['./', './index.html', './calcdata.js?v=590', './manifest.json', './icon-192.png', './icon-512.png', './libs/qrcode.min.js', './libs/jspdf.umd.min.js', './libs/jsQR.js', './cn-data.js'];

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    await Promise.all(PRE.map(u => fetch(u).then(r => { if (r && r.ok) return c.put(u, r); }).catch(() => {})));
    self.skipWaiting();
  })());
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

function isDoc(req, url) {
  return req.mode === 'navigate'
    || url.pathname.endsWith('/')
    || url.pathname.endsWith('/index.html');
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;

  if (isDoc(req, url)) {
    // 主文档：网络优先，3 秒超时回退缓存，保证打开就是新版本
    e.respondWith((async () => {
      const cached = await caches.match(req);
      try {
        const ctl = new AbortController();
        const timer = setTimeout(() => ctl.abort(), 3000);
        const net = await fetch(req, { signal: ctl.signal });
        clearTimeout(timer);
        const copy = net.clone();
        caches.open(CACHE).then(c => c.put(req, copy)).catch(() => {});
        return net;
      } catch (err) {
        const fb = cached || await caches.match('./index.html') || await caches.match('./');
        return fb || new Response('离线缓存还没准备好，先联网打开一次再断网。',
          { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
      }
    })());
    return;
  }

  // 图标、manifest、calcdata 等静态资源：缓存优先，后台静默更新
  e.respondWith((async () => {
    const cached = await caches.match(req);
    const net = fetch(req).then(r => {
      const copy = r.clone();
      caches.open(CACHE).then(c => c.put(req, copy)).catch(() => {});
      return r;
    }).catch(() => null);
    if (cached) { e.waitUntil(net); return cached; }
    const r = await net;
    return r || new Response('', { status: 504 });
  })());
});
