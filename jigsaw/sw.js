// Change VERSION each time any file changes. Phones and computers then fetch the new copy.
// The games share one web address, so this only ever touches copies whose name starts with OURS.
const VERSION = '3';
const OURS = 'tablecloth-jigsaw-';
const CACHE = OURS + VERSION;
const FILES = ['./', 'index.html', 'play.html', 'manifest.webmanifest', 'app/style.css', 'app/pictures.js', 'app/pieces.js', 'app/photos.js', 'app/game.js', 'app/offline.js', 'app/install.js',
  'fonts/atkinson-hyperlegible-latin-400-normal.woff2', 'fonts/atkinson-hyperlegible-latin-700-normal.woff2',
  'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png', 'icons/hero.webp',
  ...['train', 'cat', 'dog', 'hippo', 'mountain', 'ship', 'fruit', 'beach', 'city'].flatMap((p) => ['pics/' + p + '.jpg', 'pics/' + p + '-small.jpg'])];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE)
    .then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' }))))
    .then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith(OURS) && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(CACHE)
    .then((c) => c.match(e.request, { ignoreSearch: true }))
    .then((hit) => hit || fetch(e.request)));
});
