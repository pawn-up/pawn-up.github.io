// Läuft im iPhone-Simulator in der echten App, siehe ios/check.sh.
const out = [], ok = (n, v) => out.push((v ? 'ok   ' : 'FAIL ') + n), wait = ms => new Promise(r => setTimeout(r, ms)), $ = s => document.querySelector(s);
const until = async (f, ms = 20000) => { for (const end = Date.now() + ms; Date.now() < end; await wait(100)) { const v = await f(); if (v) return v; } return null; };
const errs = []; addEventListener('error', e => errs.push(e.message)); addEventListener('unhandledrejection', e => errs.push(String(e.reason)));
const to = async h => { location.hash = h; await wait(900); await until(() => !document.documentElement.dataset.nav); }; // solange die Seite überblendet, kommt kein Tippen an
try {
  if (localStorage.getItem('check')) { ok('Fortschritt übersteht den Neustart', JSON.parse(localStorage.getItem('pu.game')).moves.length >= 2); await to('game'); return out.join('\n'); }
  await wait(1500); ok('Start wird gezeigt', $('#app').children.length > 0); ok('App-Hülle ist da', !!window.iOSApp);
  ok('Abstand oben zur Kamera', parseFloat(getComputedStyle(document.body).paddingTop) > 20 || $('#app').getBoundingClientRect().top > 20 || out.push('     top ' + $('#app').getBoundingClientRect().top + ' ' + getComputedStyle(document.body).paddingTop));
  ok('passt in die Breite', document.documentElement.scrollWidth <= innerWidth); ok('Schrift geladen', await document.fonts.load('16px Inter').then(f => f.length > 0)); ok('WebGL für 3D-Figuren', !!document.createElement('canvas').getContext('webgl2'));
  const starts = []; const o = AudioBufferSourceNode.prototype.start; AudioBufferSourceNode.prototype.start = function (...a) { starts.push(this.context); return o.apply(this, a); };
  const E = await import('pawnup://app/js/engine.js'), t0 = Date.now(), r = await E.search('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', [], { depth: 12 }); ok('Stockfish rechnet: ' + r.best + ', ' + (Date.now() - t0) + ' ms', /^[a-h][1-8][a-h][1-8]/.test(r.best));
  localStorage.setItem('pu.game', JSON.stringify({ bot: 'cork', me: 'w', moves: ['e2e4', 'e7e5'] })); await to('game'); await until(() => $('.squares i[data-s=g1]')); await wait(1200); await until(() => !document.documentElement.dataset.nav); // auf langsamen Rechnern blendet die Seite jetzt erst über
  const tap = s => { const b = $(`.squares i[data-s=${s}]`).getBoundingClientRect(), p = { bubbles: true, cancelable: true, pointerId: 1, pointerType: 'touch', isPrimary: true, clientX: b.x + b.width / 2, clientY: b.y + b.height / 2 }, e = document.elementFromPoint(p.clientX, p.clientY); if (!e.closest('#board')) out.push('     Tippen auf ' + s + ' trifft ' + e.tagName + ', nav ' + document.documentElement.dataset.nav); e.dispatchEvent(new PointerEvent('pointerdown', p)); e.dispatchEvent(new PointerEvent('pointerup', p)); };
  let vib = 0; const v = iOSApp.haptic; iOSApp.haptic = k => { vib++; return v(k); }; iOSApp.watch(JSON.stringify({ ask: false, games: [{ id: 'x', key: 'y', seen: 0, foe: '', late: 9 }], friend: 'x', late: '{foe}' })); iOSApp.watch('{"games":[]}');
  tap('g1'); await wait(150); tap('f3'); const n = () => JSON.parse(localStorage.getItem('pu.game')).moves.length;
  ok('Zug wird angenommen', await until(() => n() >= 3)); ok('Bot antwortet', await until(() => n() >= 4)); await wait(600);
  ok('Töne laufen: ' + starts.length + ', ' + starts[0]?.state, starts.length > 0 && starts[0].state === 'running'); ok('Vibration wird ausgelöst', vib > 0);
  const net = await fetch('https://lichess.org/api/puzzle/daily').then(x => x.status, e => String(e)); out.push('     Lichess: ' + net);
  await to('settings'); ok('kein Android-Knopf in der iPhone-App', !$('#apk')); const text = await new Promise(async done => { const s = iOSApp.save; iOSApp.save = (n, t) => { iOSApp.save = s; done(t); }; $('#save').click(); });
  pawnup.loaded(text); await wait(300); ok('Sicherung lädt', /geladen|loaded/.test($('#toast').textContent)); ok('keine Fehler', !errs.length || out.push('     ' + errs.join(' | ')) < 0);
  localStorage.setItem('check', 1); await wait(3200); $('#save').click(); await wait(1500);
} catch (e) { out.push('FAIL ' + e + ' ' + (e.stack || '')); }
return out.join('\n');
