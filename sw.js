// Macht die Website offline nutzbar: erst Netz, bei fehlender Verbindung der gespeicherte Stand.
const CACHE = 'pawnup-24';
const FILES = ['./', 'style.css', 'manifest.webmanifest', ...['account', 'app', 'art', 'backup', 'board', 'book', 'bots', 'chess', 'coach', 'config', 'demo', 'duel', 'engine', 'motion', 'puzzles', 'queens', 'review', 'sound', 'stage', 'update', 'util', 'variants', 'vendor/three', 'vendor/room'].map(n => `js/${n}.js`), 'data/tactics.txt', 'data/lessons.txt', 'data/queens.txt', 'fonts/inter-latin-wght-normal.woff2', ...['cork', 'chalk', 'clay', 'pine', 'walnut', 'copper', 'brass', 'jade', 'marble', 'steel', 'onyx', 'titan', 'gold', 'wood'].map(n => `img/${n}.webp`), 'img/icon-192.png', 'engine/stockfish-19-lite-single.js', 'engine/stockfish-19-lite-single.wasm'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('pawnup-') && x !== CACHE).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin || /\.(apk|ipa)|(version|feather|konto)\.json/.test(e.request.url)) return;
  // Bei sehr schlechtem Netz nicht ewig warten: nach drei Sekunden kommt der gespeicherte Stand.
  const saved = () => caches.match(e.request, { ignoreSearch: true });
  const net = fetch(e.request).then(r => { if (r.ok && !new URL(e.request.url).search) { const k = r.clone(); caches.open(CACHE).then(c => c.put(e.request, k)); } return r; });
  const late = new Promise(done => setTimeout(done, 3000)).then(saved).then(r => r || net);
  e.respondWith(Promise.race([net, late]).catch(saved));
});
