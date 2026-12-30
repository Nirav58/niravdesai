// Keeps the card working without internet after the first visit.
const N = 'holocard-3';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== N).map(x => caches.delete(x)))).then(() => clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.endsWith('api.php') || e.request.headers.has('range')) return;
  const put = r => { if (r.ok && r.status === 200) { const c = r.clone(); caches.open(N).then(k => k.put(e.request, c)); } return r; };
  if (/\/(media|vendor|people)\//.test(u.pathname)) e.respondWith(caches.match(e.request).then(h => h || fetch(e.request).then(put)));
  else e.respondWith(fetch(e.request).then(put).catch(() => caches.match(e.request)));
});
