// Macht die Website offline nutzbar: erst Netz, bei fehlender Verbindung der gespeicherte Stand.
const CACHE = 'pawnup-1';
const FILES = ['./', 'style.css', 'icon.svg', 'manifest.webmanifest', 'js/app.js', 'js/art.js', 'js/board.js', 'js/bots.js', 'js/chess.js', 'js/engine.js', 'js/puzzles.js', 'js/queens.js', 'js/util.js', 'data/tactics.txt', 'data/lessons.txt', 'data/queens.txt', 'fonts/fredoka-latin-wght-normal.woff2', 'fonts/nunito-latin-wght-normal.woff2', 'engine/stockfish-19-lite-single.js', 'engine/stockfish-19-lite-single.wasm'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('pawnup-') && x !== CACHE).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const k = r.clone(); caches.open(CACHE).then(c => c.put(e.request, k)); } return r; }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
