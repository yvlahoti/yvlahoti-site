// Offline support. The page itself is encrypted; this only stores the encrypted file.
const CACHE = 'u19wc-20261211';
const CORE = ['./', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png'];
const WAIT_MS = 4000; // on a weak connection, show the saved copy after 4 s and update in the background

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(CORE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('u19wc-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  if (url.pathname.endsWith('/version.json')) return; // always from the network: tells the page if it is offline

  if (req.mode === 'navigate' || url.pathname.endsWith('/') || url.pathname.endsWith('/index.html')) {
    e.respondWith(pageFirstNetwork(e));
    return;
  }
  e.respondWith(caches.match(req).then((hit) => hit || fetch(req)));
});

function pageFirstNetwork(e) {
  let done;
  e.waitUntil(new Promise((r) => { done = r; })); // keep the worker alive until the fresh copy is saved
  const net = fetch(e.request, { cache: 'no-cache' }).then((res) => {
    if (res.ok) {
      const copy = res.clone();
      caches.open(CACHE).then((c) => c.put('./', copy)).finally(done);
    } else done();
    return res;
  }, (err) => { done(); throw err; });
  const saved = new Promise((resolve) => setTimeout(resolve, WAIT_MS)).then(() => caches.match('./'));
  return Promise.race([
    net.catch(() => caches.match('./')),
    saved.then((hit) => hit || net),
  ]).then((res) => res || net);
}
