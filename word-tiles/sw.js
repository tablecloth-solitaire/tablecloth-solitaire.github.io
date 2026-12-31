// Change VERSION each time any file changes. Phones and computers then fetch the new copy.
const VERSION = '14';
const CACHE = 'tablecloth-word-tiles-' + VERSION;
// What words mean: big, so it has a copy of its own that lasts from one version to the next. meanings.js fetches it and uses the same name. Change both when meanings-text.js changes.
const MEANINGS = 'tablecloth-word-tiles-meanings-2';
const FILES = ['./', 'index.html', 'play.html', 'manifest.webmanifest', 'app/style.css', 'app/words.js', 'app/words-long.js', 'app/rules.js', 'app/meanings.js', 'app/game.js', 'app/offline.js', 'app/install.js',
  'fonts/atkinson-hyperlegible-latin-400-normal.woff2', 'fonts/atkinson-hyperlegible-latin-700-normal.woff2',
  'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE)
    .then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' }))))
    .then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith('tablecloth-word-tiles-') && k !== CACHE && k !== MEANINGS).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(e.request.url.includes('/app/meanings-text.js') ? MEANINGS : CACHE)
    .then((c) => c.match(e.request, { ignoreSearch: true }))
    .then((hit) => hit || fetch(e.request)));
});
