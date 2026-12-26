// Prüft die App im Browser: node tools/test.mjs <Ordner für Bilder>   (braucht playwright)
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module'; import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT || 'playwright');
const root = path.resolve(process.env.WWW || path.join(import.meta.dirname, '..')), out = process.argv[2] || '/tmp/shots'; fs.mkdirSync(out, { recursive: true });
const mime = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', wasm: 'application/wasm', woff2: 'font/woff2', txt: 'text/plain; charset=utf-8', webmanifest: 'application/json', webp: 'image/webp', png: 'image/png' };
const srv = http.createServer((q, r) => { const f = path.join(root, q.url.split('?')[0] === '/' ? 'index.html' : q.url.split('?')[0]); if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': mime[f.split('.').pop()] || 'text/plain' }); r.end(fs.readFileSync(f)); }).listen(0);
const url = `http://localhost:${srv.address().port}/`, demo = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, 'lichess-sample.json')));
let fails = 0; const ok = (n, v) => { console.log(v ? 'ok  ' : 'FAIL', n); if (!v) fails++; };
const br = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
async function open(opt = {}, online = false, init = {}) {
  const c = await br.newContext({ viewport: { width: 412, height: 860 }, deviceScaleFactor: 1.5, hasTouch: true, isMobile: true, locale: 'de-DE', colorScheme: 'dark', serviceWorkers: 'block', ...opt }), p = await c.newPage(); p.setDefaultTimeout(9000);
  p.errs = []; p.on('pageerror', e => p.errs.push(e.message)); p.on('console', m => m.type() === 'error' && !/Failed to load/.test(m.text()) && p.errs.push(m.text()));
  await p.route('https://lichess.org/**', r => online ? r.fulfill({ json: r.request().url().includes('batch') ? { puzzles: [demo] } : demo, headers: { 'access-control-allow-origin': '*' } }) : r.abort());
  await p.addInitScript(i => { for (const k in i) if (localStorage.getItem('pu.' + k) === null) localStorage.setItem('pu.' + k, JSON.stringify(i[k])); }, init);
  await p.goto(url); await p.waitForSelector('.hero').catch(e => { console.log(p.errs); throw e; }); return p;
}
const to = async (p, h) => { await p.evaluate(x => { location.hash = x; }, h); await p.waitForTimeout(650); await p.waitForFunction(() => !document.documentElement.dataset.nav); };
const shot = (p, n) => p.screenshot({ path: `${out}/${n}.png` });
const tap = async (p, s) => { const b = await p.locator(`.squares i[data-s=${s}]`).boundingBox(); await p.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2); };
const mv = async (p, u) => { await tap(p, u.slice(0, 2)); await tap(p, u.slice(2, 4)); if (u[4]) await p.click(`.promo [data-k=${u[4]}]`); };
const get = (p, k) => p.evaluate(k => JSON.parse(localStorage.getItem('pu.' + k)), k);
const wide = p => p.evaluate(() => { const m = document.querySelector('main'); return m.scrollWidth <= m.clientWidth && document.documentElement.scrollWidth <= innerWidth; });

const tests = {
  async daily() {
    const p = await open({}, true); await p.waitForTimeout(2500); await shot(p, 'home-dark'); ok('Start passt in die Breite', await wide(p));
    await to(p, 'daily'); await shot(p, 'daily'); const line = demo.puzzle.solution;
    ok('Lichess-Stellung = FEN der Antwort', (await get(p, 'daily')).p.fen.split(' ').slice(0, 2).join() === demo.puzzle.fen.split(' ').slice(0, 2).join());
    await mv(p, 'g6e5'); await p.waitForTimeout(700); ok('Falscher Zug kostet ein Herz', (await get(p, 'daily')).hearts === 4);
    for (let i = 0; i < line.length; i += 2) { await mv(p, line[i]); await p.waitForTimeout(700); }
    ok('Tägliches Rätsel gelöst', (await get(p, 'daily')).state === 'won'); ok('Serie zählt', /1 Tag/.test(await p.textContent('#dock'))); ok('keine Fehler (daily)', !p.errs.length || console.log(p.errs));
    await shot(p, 'daily-won');
    const l = await open(); await to(l, 'daily'); const d = (await get(l, 'daily')).p; ok('Ohne Internet kommt ein eigenes Rätsel', !d.lichess);
    const legalWrong = await l.evaluate(async d => { const { Chess } = await import('./js/chess.js'); const c = new Chess(d.fen); return c.moves({ verbose: true }).filter(m => m.from + m.to !== d.line[0].slice(0, 4) && !m.promotion).map(m => m.from + m.to).slice(0, 1)[0]; }, d);
    for (let i = 0; i < 5; i++) { await mv(l, legalWrong); await l.waitForTimeout(650); } await l.waitForTimeout(6000); ok('Nach fünf Fehlern Lösung', (await get(l, 'daily')).state === 'lost' && await l.isVisible('#ok')); ok('Matt steht auf dem Brett', await l.locator('.chk').count() === 1); ok('keine Fehler (verloren)', !l.errs.length || console.log(l.errs));
  },
  async train() {
    const p = await open(); await to(p, 'puzzles'); await shot(p, 'puzzles'); ok('Taktik Breite', await wide(p));
    for (let k = 0; k < 3; k++) {
      await to(p, 'train'); await p.waitForSelector('#hint'); const id = (await get(p, 'seen')).at(-1);
      const z = await p.evaluate(async id => (await (await import('./js/puzzles.js')).offline()).find(x => x.id === id), id);
      if (!k) await shot(p, 'train'); for (let i = 0; i < z.line.length; i += 2) { await mv(p, z.line[i]); await p.waitForTimeout(700); }
      ok(`Aufgabe ${k + 1} gelöst`, await p.isVisible('#nx')); await to(p, 'puzzles');
    }
    ok('Wertung steigt', await get(p, 'rating') > 600); await to(p, 'train'); await p.click('#sol'); await p.waitForSelector('#nx', { timeout: 9000 }); ok('Lösung wird gezeigt', true);
    const q = await open({}, true, { rating: 900, angle: 'fork' }); await to(q, 'train'); ok('Lichess-Stapel wird genutzt', /Lichess/.test(await q.textContent('#under')));
    const o = await open({}, false, { rating: 900, angle: 'fork' }); await to(o, 'train'); ok('Offline-Ersatz mit Hinweis', await o.locator('#toast.on').count() === 1);
    for (const x of [p, q, o]) ok('keine Fehler (Taktik)', !x.errs.length || console.log(x.errs));
  },
  async sprint() {
    const p = await open(); await to(p, 'sprint'); await p.waitForTimeout(900); await shot(p, 'sprint'); let n = 0;
    for (let k = 0; k < 6 && await p.locator('#clock').count(); k++) {
      const u = await p.evaluate(async () => { const { Chess } = await import('./js/chess.js'); const all = await (await import('./js/puzzles.js')).offline(); const men = document.querySelector('#board').getAttribute('aria-label'); const M = { p: 'Bauer', n: 'Springer', b: 'Läufer', r: 'Turm', q: 'Dame', k: 'König' }; const lab = f => new Chess(f).board().flat().filter(Boolean).map(x => `${x.color === 'w' ? 'Weiß' : 'Schwarz'} ${M[x.type]} ${x.square}`).join(', '); const z = all.find(x => lab(x.fen) === men); const c = new Chess(z.fen); const w = c.moves({ verbose: true }).map(m => m.from + m.to).find(u => u !== z.line[0].slice(0, 4)); return { good: z.line, bad: w }; });
      if (k < 3) { for (let i = 0; i < u.good.length; i += 2) { await mv(p, u.good[i]); await p.waitForTimeout(650); } n++; } else await mv(p, u.bad); await p.waitForTimeout(900);
    }
    ok('Sprint endet nach drei Fehlern, 3 Punkte', await p.isVisible('.over') && await get(p, 'sprint') === 3); await shot(p, 'sprint-end'); ok('keine Fehler (Sprint)', !p.errs.length || console.log(p.errs));
  },
  async lessons() {
    const p = await open(); const L = fs.readFileSync(root + '/data/lessons.txt', 'utf8').trim().split('\n#').map(b => b.split('\n').slice(1).map(l => l.split('|')[3])); let good = 0; await to(p, 'learn'); await shot(p, 'learn'); ok('Lernpfad Breite', await wide(p));
    for (let i = 0; i < L.length; i++) { await to(p, 'lesson-' + i); for (const m of L[i]) { if (m) await mv(p, m.split(',')[0]); await p.waitForSelector('#nx', { timeout: 3000 }).catch(async e => { await shot(p, 'fail'); console.log(await p.evaluate(() => location.hash), p.errs); throw new Error('Lektion ' + i + ' ' + m); }); if (i === 13) { await p.waitForTimeout(500); await shot(p, 'lesson'); } await p.click('#nx'); await p.waitForTimeout(60); } if ((await get(p, 'lessons')).includes(i)) good++; }
    ok(`alle ${L.length} Lektionen spielbar`, good === L.length); await to(p, 'learn'); await shot(p, 'learn-done'); ok('keine Fehler (Lektionen)', !p.errs.length || console.log(p.errs));
  },
  async bots() {
    const p = await open({ colorScheme: 'light' }); await to(p, 'bots'); await shot(p, 'bots-light'); ok('Bots Breite', await wide(p)); await p.click('[data-b="8"]'); await p.waitForTimeout(1800); await shot(p, 'bots-marble'); ok('3D-Figur ist da', await p.locator('.stage').count() === 1); await p.click('[data-b="0"]'); await p.click('#play'); await p.waitForTimeout(1100);
    await mv(p, 'e2e4'); await p.waitForFunction(() => JSON.parse(localStorage.getItem('pu.game')).moves.length === 2, null, { timeout: 25000 }); ok('Bot antwortet mit Stockfish', true);
    await shot(p, 'game-light'); await p.click('#hint'); await p.waitForFunction(() => document.querySelectorAll('.squares .sel').length === 2, null, { timeout: 9000 }); ok('Tipp zeigt Zug', true); await p.click('#prev'); ok('Zurückblättern', await p.locator('.moves [aria-current]').textContent() === 'e4' && !(await p.isDisabled('#fwd'))); await p.click('#fwd'); await p.click('#opt'); await p.waitForTimeout(300); await shot(p, 'options'); await p.click('#shut');
    await p.click('#undo'); ok('Zurücknehmen', (await get(p, 'game')).moves.length === 0); await mv(p, 'd2d4'); await p.waitForFunction(() => JSON.parse(localStorage.getItem('pu.game')).moves.length === 2, null, { timeout: 9000 });
    await p.reload(); await p.waitForTimeout(900); ok('Partie bleibt nach Neustart', (await get(p, 'game')).moves.length === 2 && await p.locator('.man').count() === 32);
    await p.click('#opt'); await p.click('#resign'); await p.click('#resign'); await p.waitForSelector('#re'); ok('Aufgeben', true); await p.waitForTimeout(400); await p.click('#re'); await p.waitForFunction(() => JSON.parse(localStorage.getItem('pu.game')).moves.length === 1, null, { timeout: 9000 }); ok('Revanche mit Schwarz: Bot beginnt', true);
    await p.evaluate(() => localStorage.setItem('pu.game', JSON.stringify({ bot: 'cork', me: 'w', moves: ['e2e4', 'e7e5', 'd1h5', 'b8c6', 'f1c4', 'g8f6'] }))); await p.goto(url + '#home'); await p.reload(); await p.waitForSelector('.hero'); await shot(p, 'home-light'); await to(p, 'game'); await mv(p, 'h5f7'); await p.waitForTimeout(200); ok('Matt gewinnt und zählt', (await get(p, 'beaten'))?.cork === 1); await p.waitForTimeout(500); await shot(p, 'mate-light'); await p.waitForTimeout(3200); await shot(p, 'won-light');
    await p.evaluate(() => localStorage.setItem('pu.game', JSON.stringify({ bot: 7, me: 'w', moves: ['e2e4', 'e7e5'] }))); await p.goto(url + '#game'); await p.reload(); await p.waitForTimeout(3500); await mv(p, 'g2g4'); await p.waitForSelector('#better', { timeout: 15000 }); await p.waitForTimeout(900); ok('Zugbewertung und alter Spielstand', /Titan/.test(await p.textContent('main'))); await shot(p, 'grade');
    ok('keine Fehler (Bots)', !p.errs.length || console.log(p.errs));
  },
  async review() {
    const moves = ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4', 'c6d4', 'f3e5', 'd8g5', 'e5f7', 'g5g2', 'h1f1', 'g2e4', 'c4e2', 'd4f3'];
    const p = await open({}, false, { last: { bot: 'clay', me: 'w', moves } }); ok('Startseite bietet Analyse an', /Letzte Partie/.test(await p.textContent('main')));
    await to(p, 'review'); await shot(p, 'review-load'); const t0 = Date.now(); await p.waitForSelector('#go', { timeout: 40000 }); console.log('     Analyse nach', Date.now() - t0, 'ms'); await p.waitForTimeout(900); await shot(p, 'review'); ok('Analyse Breite', await wide(p));
    const n = await p.locator('[data-k]').count(); ok('Schlüsselzüge gefunden', n >= 2 && n <= 8); await p.click('#go'); await p.waitForTimeout(1500); await shot(p, 'review-key'); ok('Fehler wird erklärt', /Patzer|Fehler/.test(await p.textContent('#say')) && (await p.textContent('#say .soft')).length > 15);
    const best = async () => { const i = await p.evaluate(async () => { const g = JSON.parse(localStorage.getItem('pu.games'))[0], { report } = await import('./js/review.js'); return report(g.moves, g.eval, g.me, 'Clay').keys.map(x => [x.best, x.u, x.bad, x.text]); }); return i; }, K = await best(); console.log(K.map(x => '     ' + x.join(' ')).join('\n'));
    await p.click('#try'); await mv(p, K[0][1]); await p.waitForTimeout(300); ok('Partiezug zählt nicht', /aus der Partie/.test(await p.textContent('#say'))); await p.waitForTimeout(900); await mv(p, K[0][0]); await p.waitForTimeout(500); ok('Besserer Zug wird erkannt', await p.locator('.dock.good').count() === 1); await shot(p, 'review-better');
    for (let i = 1; i < n; i++) { await p.click('#nx'); await p.waitForTimeout(150); if (K[i][2]) { await p.click('#try'); await p.click('#sol'); await p.waitForTimeout(100); } } await p.click('#nx'); await p.waitForTimeout(400); ok('Abschluss zählt verbesserte Fehler', /1 von/.test(await p.textContent('#dock'))); await shot(p, 'review-end');
    const s = await open({ locale: 'en-US', viewport: { width: 360, height: 640 }, colorScheme: 'light' }, false, { last: { bot: 'clay', me: 'b', moves } }); await to(s, 'review'); await s.waitForSelector('.curve', { timeout: 40000 }); await s.waitForTimeout(800); ok('360 px: Analyse mit Schwarz', await wide(s)); await shot(s, 'review-en'); await s.click('.row'); await s.waitForTimeout(1500); await shot(s, 'review-en-key');
    const q = await open(); await to(q, 'lesson-0'); await q.click('#nx'); await mv(q, 'd5d8'); await q.waitForTimeout(300); await to(q, 'lesson-11'); await mv(q, 'c4e6'); await q.waitForSelector('#again', { timeout: 4000 }); await q.waitForTimeout(300); await shot(q, 'punish'); ok('Gegner schlägt in der Lektion', /Läufer wurde geschlagen/.test(await q.textContent('#dock'))); await q.click('#again'); await mv(q, 'c4d5'); await q.waitForSelector('#nx'); ok('Danach neuer Versuch', true);
    for (const x of [p, q, s]) ok('keine Fehler (Analyse)', !x.errs.length || console.log(x.errs));
  },
  async queens() {
    const p = await open(); await p.evaluate(() => { location.hash = 'logic'; }); await p.waitForTimeout(1500); ok('Beim ersten Mal kommt die Anleitung', /queens-start/.test(p.url())); await shot(p, 'queens-guide1'); const Q = fs.readFileSync(root + '/data/queens.txt', 'utf8').trim().split('\n').map(l => l.split(' ')); let bad = 0;
    const tapAt = async (n, i) => { const b = await p.locator('#q i').nth(i).boundingBox(); await p.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2); await p.waitForTimeout(40); }, count = s => p.locator('.q ' + s).count();
    await tapAt(4, 0); ok('Anleitung führt', await count('img') === 0); await tapAt(4, 7); await p.waitForTimeout(400); await shot(p, 'queens-guide2'); await p.click('#nx'); await tapAt(4, 14); await tapAt(4, 8); await tapAt(4, 1); await p.waitForTimeout(700); ok('Anleitung geschafft', await p.locator('.dock.good').count() === 1); await p.click('#nx'); await p.waitForTimeout(900); ok('Danach ein leichtes Rätsel', /queens-120/.test(p.url()));
    await to(p, 'logic'); await shot(p, 'logic'); ok('Logik Breite', await wide(p) && await p.locator('.nums button').count() === 30);
    for (const id of [120, 149, 0, 35, 65, 119]) {
      await to(p, 'queens-' + id); const n = +Q[id][0], sol = [...Q[id][4]].map(Number);
      if (id === 119) { await tapAt(n, 0); await tapAt(n, 2); ok('Gesperrtes Feld wird erklärt', await count('img') === 1 && /schon eine Dame|berühren/.test(await p.textContent('#say'))); await p.waitForTimeout(300); await shot(p, 'queens-why'); await tapAt(n, 0); ok('Zweimal tippen setzt ein Kreuz', await count('.x') === 1); await p.click('#clear'); }
      for (let r = 0; r < n; r++) await tapAt(n, r * n + sol[r]); if (!(await get(p, 'queens'))?.[id]) bad++; }
    ok('Damen-Rätsel lösbar (5 Größen)', !bad); await p.waitForTimeout(700); await shot(p, 'queens-won');
    await to(p, 'queens-64'); await p.click('#hint'); await p.waitForTimeout(300); await shot(p, 'queens-tip'); ok('Tipp begründet', (await p.textContent('#say')).length > 60 && await count('.hl') > 0); for (let k = 0; k < 200 && !(await get(p, 'queens'))?.[64]; k++) await p.click('#hint'); ok('Tipps führen bis zur Lösung', !!(await get(p, 'queens'))?.[64]);
    await to(p, 'queens-10'); await p.click('#rules'); await p.waitForTimeout(400); await shot(p, 'queens-rules'); ok('Regeln abrufbar', await p.locator('.rules li').count() === 3); await p.click('#shut'); const f = [...Q[10][4]].map(Number)[0] === 0 ? 1 : 0; await tapAt(6, f); await p.click('#hint'); ok('Falsche Dame wird erkannt', /steht falsch/.test(await p.textContent('#say'))); ok('keine Fehler (Damen)', !p.errs.length || console.log(p.errs));
  },
  async account() {
    // Nachgebautes Supabase: ein Server für mehrere Geräte
    const users = {}, rows = {}, S = { down: false, slow: null, deny: false, calls: 0 }; let n = 0, pkce = null; const ses = m => ({ access_token: 'a-' + m + '-' + ++n, refresh_token: 'r-' + m, expires_in: 3600, user: { id: m, email: m } });
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
    const server = async r => {
      const q = r.request(), u = new URL(q.url()), b = q.postDataJSON?.() ?? null, who = (q.headers().authorization || '').split('-')[1], put = (json, status = 200) => r.fulfill({ status, json, headers: cors }); if (q.method() === 'OPTIONS') return r.fulfill({ status: 200, headers: cors }); if (S.down) return r.abort(); S.calls++;
      if (u.pathname.endsWith('/otp')) { users[b.email] = 1; return put({}); }
      if (u.pathname.endsWith('/verify')) return b.token === '123456' ? put(ses(b.email)) : put({ error_code: 'otp_expired', msg: 'x' }, 403);
      if (u.pathname.endsWith('/authorize')) { pkce = u.searchParams; return r.fulfill({ contentType: 'text/html', body: `<script>location.href=${JSON.stringify(u.searchParams.get('redirect_to') + '?code=abc')}</script>` }); }
      if (u.searchParams.get('grant_type') === 'pkce') { const h = createHash('sha256').update(b.code_verifier).digest('base64url'); return h === pkce.get('code_challenge') && b.auth_code === 'abc' ? put(ses('g@x.de')) : put({ error_code: 'bad_code_verifier' }, 400); }
      if (u.searchParams.get('grant_type') === 'refresh_token') return S.deny ? put({ error_code: 'refresh_token_not_found' }, 400) : put(ses(b.refresh_token.slice(2)));
      if (u.pathname.endsWith('/logout')) return r.fulfill({ status: 204, headers: cors });
      if (!who) return put({ message: 'JWT' }, 401);
      if (u.pathname.endsWith('/progress')) return put(rows[who] ? [rows[who]] : []);
      if (u.pathname.endsWith('/save_progress')) { if (S.slow) { S.slow(); S.slow = null; } const o = rows[who]; if ((o?.revision || 0) !== b.p_revision) return put(0); rows[who] = { data: b.p_data, revision: b.p_revision + 1 }; return put(b.p_revision + 1); }
      if (u.pathname.endsWith('/delete_account')) { delete rows[who]; delete users[who]; return put(null); }
      return put({}, 404);
    };
    const device = async (init = {}, opt = {}) => { const p = await open(opt, false, init); await p.context().route('https://test.supabase.co/**', server); await p.context().route('**/js/config.js', r => r.fulfill({ contentType: 'text/javascript', body: "export const URL_ = 'https://test.supabase.co', KEY = 'sb_publishable_test', SWITCH = 'https://pawn-up.github.io/konto.json';" })); await p.context().route('https://pawn-up.github.io/konto.json', r => r.fulfill({ json: { email: true }, headers: cors })); await p.reload(); await p.waitForSelector('.hero'); return p; };
    const login = async (p, m) => { await to(p, 'account'); if (await p.locator('#other').count()) await p.click('#other'); await p.fill('#em', m); await p.click('#send'); await p.fill('#co', '123456'); await p.click('#ok'); await p.waitForSelector('#bye'); await p.waitForFunction(() => /Zuletzt/.test(document.querySelector('#syn').textContent)); };
    const now = async p => { await to(p, 'account'); await p.click('#now'); await p.waitForTimeout(500); };
    const A = await device({ solvedN: 12, rating: 720, best: 730, hist: [600, 700], lessons: [0, 2], beaten: { cork: 1 }, game: { bot: 'cork', me: 'w', moves: ['e2e4', 'e7e5'] } });
    ok('ohne Anmeldung keine Anfrage', S.calls === 0); ok('Hinweis zum Sichern', /Fortschritt sichern/.test(await A.textContent('main')));
    await to(A, 'account'); await shot(A, 'account'); ok('passt in die Breite', await wide(A)); await A.fill('#em', 'a@x.de'); await A.click('#send'); await A.waitForSelector('#co'); await shot(A, 'account-code'); await A.fill('#co', '000000'); await A.click('#ok'); await A.waitForFunction(() => /stimmt nicht/.test(document.querySelector('#err').textContent)); ok('falscher Code wird erklärt', true); ok('erneut senden gesperrt', await A.isDisabled('#again'));
    await login(A, 'a@x.de'); await shot(A, 'account-in'); ok('Stand liegt auf dem Server', rows['a@x.de'].data.data.rating === 720 && rows['a@x.de'].revision === 1);
    const B = await device({ solvedN: 3, rating: 610, lessons: [1], queens: { 120: 9000 } }); await login(B, 'a@x.de');
    ok('zweites Gerät: zusammengeführt', await get(B, 'rating') === 720 && (await get(B, 'lessons')).join() === '0,1,2' && (await get(B, 'game')).moves.length === 2); await now(A); ok('erstes Gerät bekommt beides', (await get(A, 'lessons')).join() === '0,1,2' && (await get(A, 'queens'))[120] === 9000);
    const rev = rows['a@x.de'].revision; await now(A); await now(B); await now(A); ok('kein Hin und Her ohne Änderung', rows['a@x.de'].revision === rev);
    // Partie auf A beenden: B darf sie nicht wiederbeleben
    await A.evaluate(async () => { const { store } = await import('/js/util.js'); store.set('game', null); store.set('sprint', 9); }); await A.waitForTimeout(3400); ok('Änderung wird von selbst hochgeladen', rows['a@x.de'].data.data.sprint === 9); await now(B); await now(A); ok('beendete Partie bleibt beendet', await get(B, 'game') === null && await get(A, 'game') === null);
    // Ein anderes Gerät speichert genau dazwischen
    await B.evaluate(async () => { const { store } = await import('/js/util.js'); store.set('sprint', 14); }); S.slow = () => { const o = rows['a@x.de']; rows['a@x.de'] = { data: { ...o.data, data: { ...o.data.data, lessons: [0, 1, 2, 5] } }, revision: o.revision + 1 }; }; await now(B); const D = rows['a@x.de'].data.data; ok('gleichzeitiges Speichern verliert nichts', D.sprint === 14 && D.lessons.join() === '0,1,2,5');
    S.down = true; await B.evaluate(async () => { const { store } = await import('/js/util.js'); store.set('sprint', 20); }); await now(B); ok('ohne Netz bleibt man angemeldet', !!(await get(B, 'session')) && /Ohne Internet/.test(await B.textContent('#syn')));
    await B.click('#bye'); await B.click('#b2'); await B.waitForTimeout(500); ok('leert nichts, was nicht gesichert ist', await get(B, 'sprint') === 20 && !!(await get(B, 'session'))); S.down = false;
    await B.click('#bye'); await shot(B, 'account-bye'); await B.click('#b2'); await B.waitForSelector('#goo'); ok('abgemeldet und geleert', await get(B, 'sprint') === null && await get(B, 'session') === null && rows['a@x.de'].data.data.sprint === 20);
    await A.evaluate(() => { const s = JSON.parse(localStorage.getItem('pu.session')); localStorage.setItem('pu.session', JSON.stringify({ ...s, until: 1 })); }); await now(A); ok('Sitzung wird erneuert', (await get(A, 'session')).until > Date.now() && await get(A, 'sprint') === 20);
    await A.click('#del'); await A.click('#d2'); await A.waitForSelector('#goo'); ok('Konto gelöscht, Gerät behält den Stand', !rows['a@x.de'] && await get(A, 'rating') === 720);
    await A.click('#goo'); await A.waitForSelector('#bye', { timeout: 9000 }); ok('Google-Anmeldung', /g@x\.de/.test(await A.textContent('main')) && !A.url().includes('code=')); await A.waitForTimeout(500);
    S.deny = true; await A.evaluate(() => { const s = JSON.parse(localStorage.getItem('pu.session')); localStorage.setItem('pu.session', JSON.stringify({ ...s, until: 1 })); }); await A.click('#now'); await A.waitForSelector('#goo'); ok('beendete Sitzung führt zur Anmeldung', await get(A, 'rating') === 720);
    await to(A, 'privacy'); await shot(A, 'privacy'); ok('Datenschutz', /Frankfurt/.test(await A.textContent('main'))); const C = await device({}, { viewport: { width: 1180, height: 820 }, colorScheme: 'light' }); await to(C, 'account'); await shot(C, 'account-ipad'); await to(C, 'settings'); await shot(C, 'settings-ipad');
    const X = await open(); await X.context().route('**/js/config.js', r => r.fulfill({ contentType: 'text/javascript', body: "export const URL_ = '', KEY = '', SWITCH = '';" })); await X.reload(); await to(X, 'settings'); ok('ohne Einrichtung kein Konto-Knopf', !/Anmelden/.test(await X.textContent('main'))); for (const p of [A, B, C, X]) ok('keine Fehler', !p.errs.length || console.log(p.errs));
  },
  async update() {
    for (const [name, key] of [['Android', 'Android'], ['iPad', 'iOSApp']]) {
      const p = await open(); await p.addInitScript(k => { window.U = []; window[k] = { bars() {}, save() {}, open() {}, update: (...a) => window.U.push(a) }; }, key); let v = '9.0';
      await p.route('https://pawn-up.github.io/version.json*', r => v ? r.fulfill({ json: { android: { version: v, sha256: 'ab', de: 'Neues.', en: 'News.' }, ios: { version: v, de: 'Neues.', en: 'News.' } }, headers: { 'access-control-allow-origin': '*' } }) : r.abort());
      await p.reload(); await p.waitForSelector('#upgo'); await shot(p, 'update-' + name); await p.click('#upgo'); await p.waitForSelector('#up'); await p.waitForTimeout(700); ok(name + ': Update wird angeboten', /9\.0/.test(await p.textContent('#uptext')));
      if (key === 'Android') { await p.click('#up'); ok('Android lädt mit Prüfsumme', JSON.stringify(await p.evaluate(() => window.U)) === '[["9.0","ab"]]'); await p.evaluate(() => pawnupUpdate('load', 40)); ok('zeigt Fortschritt', /40/.test(await p.textContent('#uptext'))); await p.evaluate(() => pawnupUpdate('hash', 0)); ok('meldet beschädigte Datei', /beschädigt/.test(await p.textContent('#uptext')) && await p.isEnabled('#up')); }
      else ok('iPad öffnet Feather', await p.textContent('#up') === 'In Feather öffnen');
      await p.reload(); await p.waitForTimeout(3200); ok(name + ': fragt nicht zweimal', !await p.locator('#upgo').count()); v = '1.0'; await to(p, 'settings'); await p.click('#up'); await p.waitForTimeout(400); ok(name + ': aktuell', /aktuell/.test(await p.textContent('#uptext'))); v = ''; await p.click('#up'); await p.waitForTimeout(400); ok(name + ': ohne Internet', /Verbindung/.test(await p.textContent('#uptext'))); ok('keine Fehler', !p.errs.length || console.log(p.errs));
    }
  },
  async offline() {
    const p = await open({ serviceWorkers: 'allow' }); await to(p, 'settings'); await p.waitForFunction(() => /Bereit/.test(document.querySelector('#off')?.textContent), null, { timeout: 15000 }); ok('meldet, dass es offline geht', true);
    await p.context().setOffline(true); await p.reload(); await p.waitForTimeout(1200); await to(p, 'settings'); ok('startet ohne Internet', /Bereit/.test(await p.textContent('#off')));
    ok('Stockfish ohne Internet', await p.evaluate(async () => (await (await import('/js/engine.js')).search('8/8/8/8/8/5k2/8/7K w - - 0 1', [], { depth: 4 })).best.length >= 4));
    await p.evaluate(() => localStorage.setItem('pu.game', JSON.stringify({ bot: 'cork', me: 'w', moves: [] })));
    for (const [n, width, height] of [['hoch', 820, 1180], ['quer', 1180, 820]]) { await p.setViewportSize({ width, height }); await to(p, 'home'); await to(p, 'game'); const b = await p.locator('#board').boundingBox(), l = await p.locator('.tools').boundingBox(); ok('iPad ' + n + ': großes Brett, alles sichtbar', b.width > 600 && b.y >= 0 && b.y + b.height <= height && l.y + l.height <= height && await wide(p)); await shot(p, 'ipad-' + n); }
  },
  async sounds() {
    const p = await open({}, false, { game: { bot: 'cork', me: 'w', moves: ['e2e4', 'e7e5', 'g1f3', 'd7d6', 'f1c4', 'c8g4', 'b1c3', 'g7g6'] } }); await p.evaluate(() => { window.S = []; const o = AudioBufferSourceNode.prototype.start; AudioBufferSourceNode.prototype.start = function (...a) { window.S.push(+this.buffer.duration.toFixed(2)); return o.apply(this, a); }; });
    await to(p, 'game'); await p.waitForTimeout(1500); await mv(p, 'f3e5'); await p.waitForSelector('.spark', { state: 'attached', timeout: 15000 }); await p.waitForTimeout(260); await shot(p, 'brilliant'); ok('Brillanter Zug wird gefeiert', /Brillant/.test(await p.textContent('#talk')) && await p.locator('.fx b').textContent() === '!!'); await p.waitForTimeout(800); const n = await p.evaluate(() => window.S); ok('Zug und Funkeln klingen verschieden', n.length >= 2 && new Set(n).size >= 2);
    await p.evaluate(() => { window.S = []; }); await to(p, 'settings'); await p.locator('[data-k=sound][data-v=false]').click(); await to(p, 'queens-120'); const b = await p.locator('#q i').first().boundingBox(); await p.touchscreen.tap(b.x + 9, b.y + 9); ok('Schalter macht alles still', !(await p.evaluate(() => window.S.length)));
    const q = await open({}, false, { games: [{ id: 7, bot: 'clay', me: 'w', r: 'w', moves: ['e2e4', 'e7e5', 'g1f3', 'd7d6', 'f1c4', 'c8g4', 'b1c3', 'g7g6', 'f3e5', 'g4d1', 'c4f7', 'e8e7', 'c3d5'] }] }); await to(q, 'review-7'); await q.waitForSelector('#go', { timeout: 40000 }); await q.waitForTimeout(700); ok('Analyse zeigt brillanten Zug', /Brillant/.test(await q.textContent('main'))); await shot(q, 'brilliant-review'); for (const x of [p, q]) ok('keine Fehler (Töne)', !x.errs.length || console.log(x.errs));
  },
  async coach() {
    const p = await open({ colorScheme: 'light' }); await to(p, 'bots'); await shot(p, 'coach-bots'); ok('Bots mit Coach Breite', await wide(p)); await p.click('#coach'); await p.waitForTimeout(1300); await shot(p, 'coach-start');
    const set = async (moves, q = p) => { await q.evaluate(m => localStorage.setItem('pu.game', JSON.stringify({ bot: 'coach', me: 'w', moves: m })), moves); await q.goto(url + '#game'); await q.reload(); await q.waitForSelector('#bub'); }, says = (r, q = p) => q.waitForFunction(r => new RegExp(r).test(document.querySelector('#bub')?.textContent), r, { timeout: 12000 }).then(() => true, async () => { console.log('     sagt:', await q.textContent('#bub')); return false; }), n = async () => (await get(p, 'game')).moves.length;
    await set(['e2e4', 'd7d5']); await p.waitForTimeout(900); await mv(p, 'd1g4'); await p.waitForSelector('#back', { timeout: 15000 }); await p.waitForTimeout(400); await shot(p, 'coach-warn'); ok('Coach hält bei einem Patzer an', /Dame auf g4 kann geschlagen/.test(await p.textContent('#bub')) && await n() === 3); await p.click('#back'); await p.waitForTimeout(400); ok('Zurücknehmen', await n() === 2 && /besseren Zug/.test(await p.textContent('#bub')));
    await mv(p, 'd1g4'); await p.waitForSelector('#keep', { timeout: 15000 }); await p.click('#keep'); await p.waitForFunction(() => JSON.parse(localStorage.getItem('pu.game')).moves.length === 4, null, { timeout: 15000 }); ok('So lassen: Partie geht weiter', true);
    await set(['e2e4', 'e7e5', 'f1c4', 'b8c6', 'd1h5', 'g8f6']); ok('Coach sieht das Matt', await says('sofort matt')); await set(['e2e4', 'e7e5', 'g1f3', 'd8g5']); ok('Coach sieht eine Chance', await says('gewinnen|schlagen kannst|nicht sicher|bringt')); await p.click('#hint'); await p.click('#hint'); await p.waitForTimeout(100); ok('Zweite Frage zeigt die Figur', await p.locator('.squares .sel').count() === 1); await p.click('#hint'); ok('Dritte Frage zeigt den Zug', await p.locator('.arr').count() === 1); await p.waitForTimeout(300); await shot(p, 'coach-ask');
    await set(['e2e4', 'd7d5', 'b1c3', 'd5d4']); ok('Coach warnt vor Gefahr', await says('Springer auf c3 ist in Gefahr')); await p.click('#hint'); await p.waitForTimeout(300); await shot(p, 'coach-danger');
    await p.click('#opt'); await p.click('[data-t=coachTalk]'); await p.click('#shut'); await set(['e2e4', 'd7d5', 'b1c3', 'd5d4']); await p.waitForTimeout(1500); const still = /Weiter geht/.test(await p.textContent('#bub')); await p.click('#hint'); ok('Nur auf Nachfrage', still && await says('in Gefahr'));
    await set(['e2e4', 'e7e5', 'd1h5', 'b8c6', 'f1c4', 'g8f6']); await p.waitForTimeout(800); await mv(p, 'h5f7'); await p.waitForSelector('#ana', { timeout: 5000 }); ok('Sieg macht den Coach stärker', await get(p, 'coach') === 1 && !(await get(p, 'beaten'))?.coach); await p.waitForTimeout(500); await shot(p, 'coach-won');
    const q = await open({ viewport: { width: 360, height: 640 } }, false, { last: { bot: 'coach', me: 'w', moves: ['e2e4', 'd7d5', 'd1g4', 'c8g4', 'f2f3', 'd5e4', 'f3g4', 'e4e3'] } }); await to(q, 'review'); await q.waitForSelector('#tip', { timeout: 40000 }); await q.waitForTimeout(800); ok('Empfehlung nach der Partie', await wide(q) && /Lektion/.test(await q.textContent('#tip'))); await shot(q, 'coach-tip'); await to(q, 'learn'); ok('Empfehlung im Lernbereich', await q.isVisible('#tip') && await wide(q)); await shot(q, 'coach-learn'); await q.click('#tip'); await q.waitForTimeout(500); ok('Empfehlung öffnet die Lektion', /lesson-/.test(q.url())); await set(['e2e4', 'd7d5'], q); await q.waitForTimeout(900); await mv(q, 'd1g4'); await q.waitForSelector('#back', { timeout: 15000 }); await q.waitForTimeout(500); await shot(q, 'coach-small'); ok('360 px: Coach', await wide(q));
    for (const x of [p, q]) ok('keine Fehler (Coach)', !x.errs.length || console.log(x.errs));
  },
  async games() {
    const m = ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4', 'c6d4', 'f3e5', 'd8g5', 'e5f7', 'g5g2', 'h1f1', 'g2e4', 'c4e2', 'd4f3'], now = Date.now(), day = 864e5;
    const p = await open({ viewport: { width: 360, height: 640 } }, false, { games: [{ id: now, bot: 'cork', me: 'w', r: 'w', moves: ['e2e4', 'e7e5', 'd1h5', 'b8c6', 'f1c4', 'g8f6', 'h5f7'], seen: true }, { id: now - day, bot: 'clay', me: 'w', r: 'l', moves: m }, { id: now - 5 * day, bot: 'coach', me: 'b', r: 'd', moves: m.slice(0, 9) }] });
    ok('Startseite führt zu den Partien', /Letzte Partien/.test(await p.textContent('main'))); await to(p, 'games'); await shot(p, 'games'); ok('Liste mit drei Partien', await p.locator('[data-go^=review]').count() === 3 && /Gestern/.test(await p.textContent('main')) && await wide(p));
    await p.click(`[data-go="review-${now - day}"]`); await p.waitForSelector('#all', { timeout: 40000 }); await p.waitForTimeout(900); ok('Ältere Partie wird analysiert', /Clay/.test(await p.textContent('main')) && (await get(p, 'games'))[1].eval.length === 15 && !(await get(p, 'games'))[0].eval); await shot(p, 'games-over');
    await p.click('#all'); for (let i = 0; i < 9; i++) await p.click('#fwd'); await p.waitForTimeout(500); ok('Ganze Partie: Fehler markiert', /Patzer/.test(await p.textContent('#say')) && await p.locator('.arr').count() === 1); await shot(p, 'games-replay'); await p.click('[data-i="14"]'); ok('Sprung ans Ende', await p.isDisabled('#fwd') && await wide(p)); await p.click('#ov2'); await p.waitForTimeout(300);
    await p.click('#go'); await p.waitForTimeout(1300); ok('Noch einmal üben', await p.isVisible('#try')); await to(p, 'games'); ok('Genauigkeit in der Liste', /Genauigkeit \d+/.test(await p.textContent('main'))); await to(p, 'bots'); await shot(p, 'games-bots'); ok('Spielen führt zu den Partien', await p.isVisible('.hl') && await wide(p));
    ok('keine Fehler (Partien)', !p.errs.length || console.log(p.errs));
  },
  async backup() {
    const had = { rating: 742, best: 750, hist: [600, 700], solvedN: 12, lessons: [0, 1], days: { '2026-12-24': 1 }, queens: { 0: 40, 3: 90 }, beaten: { cork: 1 }, sprint: 5, game: { bot: 'clay', me: 'w', moves: ['e2e4', 'e7e5'] }, games: [{ id: 5, bot: 'coach', me: 'w', r: 'w', eval: [1], moves: ['e2e4', 'e7e5', 'd1h5', 'b8c6', 'f1c4', 'g8f6', 'h5f7'] }] };
    const p = await open({}, false, had); await to(p, 'settings'); await p.locator('#save').scrollIntoViewIfNeeded(); await shot(p, 'backup'); const [d] = await Promise.all([p.waitForEvent('download'), p.click('#save')]), file = await d.path(); ok('Sicherung heißt nach dem Tag', /^pawn-up-\d{4}-\d\d-\d\d\.json$/.test(d.suggestedFilename()));
    const q = await open({}, false, { lessons: [2], queens: { 0: 30 }, sprint: 9, solvedN: 1, rating: 610 }); await to(q, 'settings'); const load = async f => { await q.setInputFiles('#file', f); await q.waitForTimeout(300); };
    await load({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('{"app":"anders"}') }); ok('Fremde Datei wird abgelehnt', /keine Sicherung/.test(await q.textContent('#toast')) && await get(q, 'rating') === 610);
    await load({ name: 'b.json', mimeType: 'application/json', buffer: fs.readFileSync(file) }); const g = k => get(q, k);
    ok('Beides wird zusammengeführt', await g('rating') === 742 && await g('sprint') === 9 && (await g('lessons')).sort().join() === '0,1,2' && JSON.stringify(await g('queens')) === '{"0":30,"3":90}' && (await g('beaten')).cork === 1 && (await g('days'))['2026-12-24'] === 1 && (await g('game')).moves.length === 2 && (await g('games')).length === 1 && !(await g('games'))[0].eval);
    const evil = { app: 'pawn-up', version: 1, data: { rating: '<img src=x>', solvedN: 99, lessons: ['<b>'], beaten: { '<i>': 1 }, days: { '<u>': 1 }, game: { bot: 'cork', me: 'w', moves: ['e2e5'] } } }; await load({ name: 'e.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(evil)) }); ok('Fremde Werte werden ausgesiebt', await g('rating') === 600 && !JSON.stringify([await g('lessons'), await g('beaten'), await g('days')]).includes('<') && (await g('game')).bot === 'clay');
    await q.evaluate(() => { window.Android = { save: (n, x) => { window.S = [n, x]; pawnup.saved(true); }, open: () => pawnup.loaded(window.S[1]), bars() {} }; }); await q.click('#save'); await q.click('#load'); ok('Weg über Android', /geladen/.test(await q.textContent('#toast')));
    const i = await open({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1' }); await i.evaluate(() => { navigator.canShare = () => true; navigator.share = async x => { window.S = x.files[0].name; }; }); await to(i, 'settings'); await i.click('#save'); await i.waitForTimeout(200); ok('iPhone öffnet das Teilen-Menü', /^pawn-up-.*json$/.test(await i.evaluate(() => window.S)));
    for (const x of [p, q, i]) ok('keine Fehler (Sicherung)', !x.errs.length || console.log(x.errs));
  },
  async misc() {
    const p = await open({ locale: 'en-US', viewport: { width: 360, height: 640 }, colorScheme: 'light' }); ok('Englisch automatisch', /Puzzle of/.test(await p.textContent('main')));
    for (const h of ['home', 'daily', 'puzzles', 'train', 'learn', 'lesson-0', 'bots', 'game', 'logic', 'queens-0', 'settings']) { await to(p, h); ok('360 px: ' + h, await wide(p)); if (/daily|settings|lesson/.test(h)) await shot(p, 'en-' + h); }
    await to(p, 'settings'); ok('Download-Knopf im Browser', await p.isVisible('#apk')); if (!process.env.WWW) { const [d] = await Promise.all([p.waitForEvent('download'), p.click('#apk')]); ok('APK lädt', d.suggestedFilename() === 'pawn-up.apk' && fs.statSync(await d.path()).size > 1e6); }; await p.click('[data-v=dark]'); await p.waitForTimeout(500); ok('Dunkel wählbar', await p.evaluate(() => getComputedStyle(document.body).backgroundColor) === 'rgb(0, 0, 0)'); await p.click('[data-v=de]'); await p.waitForTimeout(500); ok('Deutsch wählbar', /Mehr/.test(await p.textContent('h1'))); ok('keine Fehler (misc)', !p.errs.length || console.log(p.errs));
  },
};
const only = process.argv[3]; const run = Object.entries(tests).filter(([k]) => !only || only.split(',').includes(k));
await Promise.all(run.map(async ([k, f]) => { try { await f(); } catch (e) { ok(k + ': ' + e.message.split('\n')[0], false); } }));
await br.close(); srv.close(); console.log(fails ? fails + ' Fehler' : 'Alles in Ordnung'); process.exit(fails ? 1 : 0);
