import { Chess } from './chess.js';
import { store, lang, t, esc, $, $$, wait, dayKey, shift, parse, uci } from './util.js';
import { icon, glyph, piece } from './art.js';
import { VERSION, check as findUpdate, due, install } from './update.js';
import { Board, SHINE } from './board.js';
import { search, stop } from './engine.js';
import { BOTS, botOf, choose, coachLevel } from './bots.js';
import { play as sound, playLanding, feel, moveSound } from './sound.js';
import { stage, count, leave, swipe } from './motion.js';
import * as P from './puzzles.js';
import * as Q from './queens.js';
import { pack, unpack, merge } from './backup.js';
import { VAL, brilliant, chance, evaluate, judge, look, one, report, praise, punish, refute } from './review.js';
import * as A from './account.js';
import { advice, flipped, nudge, quiet } from './coach.js';
import * as D from './duel.js';
import { KINDS, kindOf, Variant } from './variants.js';
import * as B from './book.js';
import { DEMOS } from './demo.js';

const app = $('#app'), nav = $('#nav');
let screen = 0; // zählt Bildschirmwechsel, damit verspätete Aktionen alter Bildschirme nichts tun
let cleanup = null;
const APK = 'pawn-up.apk'; // liegt neben der Website, bei jeder neuen Version austauschen
/** Die App-Hülle: in der APK von Android gestellt, in der IPA von iOS, im Browser leer. */
const SHELL = window.Android || window.iOSApp;
let update = null; // gefundene neuere App-Version
const IOS = /iPhone|iPad/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const go = h => { location.hash = h; };
const pic = (n, cls = 'th') => n === 'friend' ? `<span class="th g">${icon('users')}</span>` : `<img class="${cls}" src="img/${n === 'coach' ? 'gold' : n}.webp" alt="">`;
const toast = s => { const e = $('#toast'); e.textContent = s; e.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => e.classList.remove('on'), 2600); };
const centre = (box, e) => { box.scrollLeft = e.offsetLeft - box.offsetLeft - box.clientWidth / 2 + 30; box.scrollTop = e.offsetTop - box.offsetTop - box.clientHeight / 2 + 17; };
const top = (title, back, right = '') => `<header class="top"><a class="icb" href="#${back}" aria-label="${t('Zurück', 'Back')}">${icon('back')}</a><h1>${esc(title)}</h1><span class="end">${right}</span></header>`;
const big = (title, right = '') => `<header class="big"><h1>${title}</h1>${right}</header>`;
const btn = (id, label, cls = '') => `<button class="btn ${cls}" id="${id}">${label}</button>`;
const tool = (id, ic, label) => `<button id="${id}">${icon(ic)}${label}</button>`;
const row = (dest, img, title, sub, end = '') => `<button class="row" data-go="${dest}">${img}<span><b>${title}</b><span class="soft">${sub}</span></span>${end || icon('chev')}</button>`;
const links = () => $$('[data-go]').forEach(b => { b.onclick = () => go(b.dataset.go); });
const ask = (text, cls = '') => { const e = $('#say'); if (e) { e.className = `ask ${cls} ${text.replace(/<[^>]*>/g, '').length > 95 ? 'long' : ''}`; e.innerHTML = `<div>${text}</div>`; } };
/** Spielt Züge nach und liefert Stellung und letzten Zug fürs Brett. */
const replayTo = (c, moves) => { let last = []; for (const u of moves) { const m = c.move(parse(u)); last = [m.from, m.to]; } return [c, last]; };
const side = fen => fen.split(' ')[1];
const boardPage = (h, dock) => `${h}<section class="ask" id="say" aria-live="polite"></section><div id="board"></div><div id="under"></div><footer class="dock" id="dock">${dock}</footer>`;
const done = (cls, title, sub, buttons) => { const d = $('#dock'); d.className = 'dock done ' + cls; d.innerHTML = `<div><h3>${title}</h3>${sub ? `<p class="soft" style="margin-top:3px">${sub}</p>` : ''}</div><div class="pair">${buttons}</div>`; };
function sheet(html) {
  const d = document.createElement('dialog'), close = () => HTMLDialogElement.prototype.close.call(d); d.innerHTML = `<div class="sheet">${html}</div>`; document.body.append(d);
  d.shut = close; d.close = () => { if (d.open) leave(d); close(); }; d.oncancel = () => leave(d); swipe(d);
  d.onclick = e => { if (e.target === d && !(Date.now() - d.swiped < 80)) d.close(); }; d.onclose = () => d.remove(); d.tabIndex = -1; d.showModal(); d.focus(); return d;
}

/* ---------- Konto ---------- */
const GOOGLE = '<svg viewBox="0 0 48 48" width="20" height="20" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.5 0 6.700 1.200 9.200 3.600l6.900-6.900C35.900 2.400 30.500 0 24 0 14.600 0 6.500 5.400 2.600 13.200l8 6.200C12.400 13.700 17.700 9.500 24 9.500z"/><path fill="#4285F4" d="M47 24.500c0-1.600-.1-3.100-.4-4.500H24v9h12.900c-.6 3-2.300 5.500-4.800 7.200l7.700 6C44.400 38 47 31.800 47 24.500z"/><path fill="#FBBC05" d="M10.500 28.600a14.500 14.500 0 010-9.200l-8-6.200a24 24 0 000 21.600l8-6.200z"/><path fill="#34A853" d="M24 48c6.500 0 11.900-2.100 15.900-5.800l-7.700-6c-2.200 1.500-4.900 2.300-8.200 2.300-6.300 0-11.600-4.200-13.500-9.900l-8 6.200C6.500 42.600 14.600 48 24 48z"/></svg>';
const oops = e => ({ offline: t('Keine Verbindung. Prüfe dein Internet.', 'No connection. Check your internet.'), rate: t('Zu viele Versuche. Warte bitte ein paar Minuten.', 'Too many attempts. Please wait a few minutes.'), code: t('Der Code stimmt nicht oder ist abgelaufen.', 'That code is wrong or has expired.'), email: t('Diese E-Mail-Adresse funktioniert nicht.', 'That email address does not work.') })[A.kind(e)] || t('Das hat nicht geklappt. Versuch es später noch einmal.', 'That did not work. Please try again later.');
const syncText = () => { const at = store.get('synced', 0); return A.state.sync === 'busy' ? t('Wird abgeglichen …', 'Syncing …') : A.state.sync === 'offline' ? t('Ohne Internet. Wird später abgeglichen.', 'Offline. Will sync later.') : A.state.sync === 'error' ? t('Der Abgleich hat gerade nicht geklappt.', 'Syncing did not work just now.') : at ? t('Zuletzt abgeglichen: ', 'Last synced: ') + new Date(at).toLocaleString(lang() === 'de' ? 'de-DE' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short' }) : t('Noch nicht abgeglichen', 'Not synced yet'); };
async function entered() { store.set('acchint', true); toast(t('Angemeldet', 'Signed in')); if (location.hash === '#account') draw(); await A.sync(); }
function account() {
  const my = screen, s = A.session(); if (!A.enabled) return go('settings'); store.set('acchint', true);
  if (s) {
    app.innerHTML = top(t('Konto', 'Account'), 'settings') + `<div class="acct"><span class="who">${icon('user')}</span><h2>${esc(s.email || t('Angemeldet', 'Signed in'))}</h2><p class="soft" id="syn" aria-live="polite">${syncText()}</p></div>
    <div class="set">${btn('now', t('Jetzt abgleichen', 'Sync now'))}${btn('bye', t('Abmelden', 'Sign out'), 'alt')}<button class="link bad" id="del">${t('Konto löschen', 'Delete account')}</button><a class="link soft" href="#privacy">${t('Datenschutz', 'Privacy')}</a></div>`;
    A.state.listen = () => { if (my !== screen) return; if (A.state.sync === 'out') return draw(); $('#syn').textContent = syncText(); $('#now').disabled = A.state.sync === 'busy'; };
    $('#now').onclick = () => A.sync();
    $('#bye').onclick = () => {
      const d = sheet(`<h2>${t('Abmelden?', 'Sign out?')}</h2><p class="soft">${t('Dein Fortschritt bleibt im Konto gespeichert.', 'Your progress stays saved in your account.')}</p>${btn('b1', t('Abmelden', 'Sign out'))}${btn('b2', t('Abmelden und Gerät leeren', 'Sign out and clear this device'), 'alt')}`);
      const bye = async wipe => { $$('.btn', d).forEach(b => { b.disabled = true; }); const ok = await A.signOut(wipe); d.close(); if (!ok) return toast(t('Nicht geleert, weil der Abgleich nicht geklappt hat', 'Not cleared because syncing failed')); toast(t('Abgemeldet', 'Signed out')); if (my === screen) draw(); };
      $('#b1').onclick = () => bye(false); $('#b2').onclick = () => bye(true);
    };
    $('#del').onclick = () => {
      const d = sheet(`<h2>${t('Konto endgültig löschen?', 'Delete account for good?')}</h2><p class="soft">${t('Deine E-Mail-Adresse, der gespeicherte Fortschritt und deine 1v1-Wertung werden vom Server gelöscht. Auf diesem Gerät bleibt dein Fortschritt.', 'Your email address, saved progress and 1v1 rating will be deleted from the server. Your progress stays on this device.')}</p>${btn('d1', t('Behalten', 'Keep it'))}${btn('d2', t('Endgültig löschen', 'Delete for good'), 'alt bad')}`);
      $('#d1').onclick = () => d.close(); $('#d2').onclick = async () => { $('#d2').disabled = true; try { await D.forget().catch(e => { if (e.code !== 'PGRST202') throw e; }); store.drop('player'); store.drop('elos'); await A.remove(); d.close(); toast(t('Konto gelöscht', 'Account deleted')); if (my === screen) draw(); } catch (e) { d.close(); toast(oops(e)); } };
    };
    return;
  }
  let email = '', left = 0; const err = x => { const e = $('#err'); if (e) e.textContent = x; };
  const shell = body => { app.innerHTML = top(t('Konto', 'Account'), 'settings') + `<div class="acct"><span class="who">${icon('user')}</span>${body}<p class="bad" id="err" role="alert"></p></div>`; };
  const start = () => {
    shell(`<h2>${t('Fortschritt sichern', 'Save your progress')}</h2><p class="soft">${t('Mit einem Konto hast du denselben Stand auf allen Geräten. Du kannst auch ohne Konto alles spielen.', 'With an account you have the same progress on all your devices. You can play everything without one too.')}</p><button class="btn alt" id="goo">${GOOGLE}${t('Mit Google anmelden', 'Sign in with Google')}</button>${A.byEmail() ? `<form id="mail"><label for="em">${t('Oder mit E-Mail, ganz ohne Passwort', 'Or by email, no password needed')}</label><input id="em" type="email" autocomplete="email" inputmode="email" placeholder="name@mail.de" maxlength="120" required value="${esc(email)}">${btn('send', t('Code senden', 'Send code'))}</form>` : ''}<p class="soft small">${t('Du bist unter 16? Dann frag bitte zuerst deine Eltern.', 'Under 16? Please ask your parents first.')} <a href="#privacy">${t('Datenschutz', 'Privacy')}</a></p>`);
    $('#goo').onclick = async () => { err(''); try { await A.google(); } catch (e) { err(oops(e)); } };
    if (A.byEmail()) $('#mail').onsubmit = e => { e.preventDefault(); email = $('#em').value; send(); };
  };
  const send = async () => {
    const b = $('#send') || $('#again'); b.disabled = true; err(''); try { await A.sendCode(email); } catch (e) { if (my === screen) { b.disabled = false; err(oops(e)); } return; } if (my !== screen) return;
    left = Date.now() + 60000; code();
  };
  const code = () => {
    shell(`<h2>${t('Code eingeben', 'Enter the code')}</h2><p class="soft">${t('Wir haben ihn geschickt an', 'We sent it to')} <b>${esc(email)}</b></p><form id="cod"><input id="co" class="code" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9 ]{6,12}" maxlength="12" aria-label="Code" required>${btn('ok', t('Anmelden', 'Sign in'))}</form><button class="link" id="again"></button><button class="link soft" id="other">${t('Andere E-Mail-Adresse', 'Different email address')}</button>`);
    $('#co').focus(); $('#other').onclick = start; $('#again').onclick = send;
    const tick = () => { const b = $('#again'); if (my !== screen || !b) return clearInterval(iv); const n = Math.ceil((left - Date.now()) / 1000); b.disabled = n > 0; b.textContent = n > 0 ? t(`Erneut senden in ${n} s`, `Send again in ${n} s`) : t('Code erneut senden', 'Send code again'); }; const iv = setInterval(tick, 1000); tick();
    $('#cod').onsubmit = async e => { e.preventDefault(); $('#ok').disabled = true; err(''); try { await A.verify(email, $('#co').value); } catch (x) { if (my === screen) { $('#ok').disabled = false; err(oops(x)); } return; } entered(); };
  };
  start(); A.askEmail().then(x => { if (x && my === screen && !$('#co') && !$('#em')?.value) start(); });
}
function privacy() {
  const p = (h, x) => `<h3>${h}</h3><p>${x}</p>`;
  app.innerHTML = top(t('Datenschutz', 'Privacy'), A.enabled ? 'account' : 'settings') + `<div class="set prose">${p(t('Ohne Konto', 'Without an account'), t('Dein Fortschritt liegt nur auf deinem Gerät. Es gibt keine Werbung und kein Tracking.', 'Your progress is stored only on your device. There are no ads and no tracking.'))}${p(t('Mit Konto', 'With an account'), t('Gespeichert werden deine E-Mail-Adresse und dein Fortschritt: Wertung, gelöste Rätsel und Lektionen, Partien, gesammelte Fehler und die Kennung deiner 1v1-Wertung. Meldest du dich mit Google an, übermittelt Google zusätzlich deinen Namen und dein Profilbild. Pawn Up zeigt beides nirgends an.', 'We store your email address and your progress: rating, solved puzzles and lessons, games, collected mistakes and the ID of your 1v1 rating. If you sign in with Google, Google also passes on your name and profile picture. Pawn Up does not show either anywhere.'))}${p(t('1v1 gegen Freunde', '1v1 with friends'), t('Dafür brauchst du kein Konto. Auf den Server kommen nur die Namen, die ihr eingebt, die Züge und die Zeiten der Partie. Dein Freund sieht deinen Namen. Die Partie wird spätestens am zweiten Tag nach ihrem Ende vom Server gelöscht, eine Tagespartie gut eine Woche danach. Auf deinem Gerät bleibt sie unter „Letzte Partien“. Spielst du mit Wertung, speichert der Server zu einer zufälligen Kennung ohne Namen deine Elo-Zahlen und wie viele Partien du gespielt hast. Dein Gegner sieht deine Elo-Zahl, nicht die Kennung. Zwei Jahre ohne Partie, und die Wertung wird gelöscht.', 'You do not need an account. Only the names you enter, the moves and the times of the game go to the server. Your friend sees your name. The game is deleted from the server no later than the second day after it ends, a daily game about a week after. On your device it stays under "Recent games". If you play rated games, the server stores your Elo numbers and how many games you have played under a random ID without your name. Your opponent sees your Elo, not the ID. After two years without a game the rating is deleted.'))}${p(t('Wo die Daten liegen', 'Where the data is stored'), t('Bei Supabase, in einem Rechenzentrum in Frankfurt. Nur du kannst deinen Fortschritt mit deinem Konto abrufen, andere Spieler sehen nichts davon.', 'With Supabase, in a data centre in Frankfurt. Only your account can access your progress, other players see none of it.'))}${p(t('Andere Dienste', 'Other services'), t('Aufgaben kommen von Lichess, die Website und Updates von GitHub. Meldest du dich mit einem Code an, verschickt Gmail von Google die E-Mail. Diese Dienste und Supabase sehen dabei technisch bedingt deine IP-Adresse.', 'Puzzles come from Lichess, the website and updates from GitHub. If you sign in with a code, the email is sent through Gmail by Google. For technical reasons these services and Supabase see your IP address.'))}${p(t('Löschen', 'Deleting'), t('Unter „Konto“ kannst du dein Konto jederzeit löschen. E-Mail-Adresse, Fortschritt und 1v1-Wertung werden dann vom Server entfernt.', 'You can delete your account any time under "Account". Your email address, progress and 1v1 rating are then removed from the server.'))}${p(t('Unter 16 Jahren', 'Under 16'), t('Bitte melde dich nur an, wenn deine Eltern einverstanden sind.', 'Please only sign in if your parents agree.'))}${p(t('Fragen', 'Questions'), `${t('Schreib uns an', 'Write to us at')} <a href="mailto:pawnup.app@gmail.com">pawnup.app@gmail.com</a>.`)}</div>`;
}

const TABS = [['home', 'home', 'Heute', 'Today'], ['puzzles', 'tactic', 'Rätsel', 'Puzzles'], ['bots', 'play', 'Spielen', 'Play'], ['learn', 'learn', 'Lernen', 'Learn'], ['settings', 'more', 'Mehr', 'More']];
const ROUTES = { account, privacy, home, puzzles, tactics: puzzles, learn, bots, logic, daily, train, sprint, lesson, game, games: gamesList, friend, join, duel, book, review, queens, settings };
const depth = h => { const n = h.split('-')[0]; return TABS.some(x => x[0] === n) ? 0 : ['queens', 'game', 'duel', 'review'].includes(n) ? 2 : 1; };
let at = null;
function route() {
  const h = location.hash.slice(1) || 'home', from = at, dir = at === null ? '' : depth(h) > depth(at) ? 'push' : depth(h) < depth(at) ? 'pop' : 'fade'; at = h;
  if (!dir || !document.startViewTransition || document.hidden || matchMedia('(prefers-reduced-motion: reduce)').matches) { draw(); return; }
  // Die große Bot-Figur wandert beim Start neben den Namen und wieder zurück.
  const bot = from === 'bots' && h === 'game' || from === 'game' && h === 'bots', big = () => $('canvas.stage') || $('#who img') || $('.pl img.th'), name = e => { if (bot && e) e.style.viewTransitionName = 'bot'; }; name(big());
  document.documentElement.dataset.nav = dir; const v = document.startViewTransition(() => { const r = draw(); name($('#who img') || $('.pl img.th')); return Promise.race([r, wait(120)]); }); v.ready.catch(() => {}); v.finished.catch(() => {}).then(() => { if (vt === v) { vt = null; delete document.documentElement.dataset.nav; } $$('#who img,.pl img.th').forEach(e => { e.style.viewTransitionName = ''; }); }); vt = v;
}
let vt = null, drawn = '';
// Die App lag über Nacht im Hintergrund: Heute, Serie und Tagesrätsel neu zeichnen, eine laufende Aufgabe nicht stören
document.addEventListener('visibilitychange', () => { if (!document.hidden && drawn !== dayKey() && !$('dialog') && (!nav.hidden || at === 'daily' && store.get('daily', null)?.state)) draw(); });
// Wer schon tippt, soll nicht auf den Übergang warten: Animation beenden und den Tipp nachreichen
addEventListener('pointerdown', e => {
  if (!vt || !e.isTrusted) return; const v = vt, { clientX, clientY, pointerId, pointerType } = e; v.skipTransition();
  v.finished.catch(() => {}).then(() => { const el = document.elementFromPoint(clientX, clientY); if (!el?.closest('.board')) return; for (const k of ['pointerdown', 'pointerup']) el.dispatchEvent(new PointerEvent(k, { clientX, clientY, pointerId, pointerType, bubbles: true, isPrimary: true })); });
}, true);
function draw() {
  const [name, arg] = (location.hash.slice(1) || 'home').split('-');
  screen++; drawn = dayKey(); cleanup?.(); cleanup = null; stop(); stage.hide(); $$('dialog').forEach(d => d.shut()); $$('.leave').forEach(d => d.remove());
  const f = ROUTES[name] || home; nav.hidden = !TABS.some(x => x[0] === f.name);
  nav.innerHTML = TABS.map(x => `<a href="#${x[0]}" ${x[0] === f.name ? 'aria-current="page"' : ''}>${icon(x[1])}${t(x[2], x[3])}</a>`).join('');
  document.documentElement.lang = lang(); document.documentElement.dataset.board = store.get('board', 'wood'); app.innerHTML = ''; app.scrollTop = 0; paintTurns();
  return f(arg);
}

/* ---------- Heute ---------- */
const streak = () => { const d = store.get('days', {}); let n = 0; const i = d[dayKey()] ? 0 : -1; while (d[dayKey(shift(i - n))]) n++; return n; };
const flame = () => `<span class="fl" role="img" aria-label="${t(`Serie: ${streak()} Tage`, `Streak: ${streak()} days`)}">${icon('flame')}${streak()}</span>`;
const goal = p => { const n = [1, 2, 3].find(i => p.themes.includes('mateIn' + i)), w = side(p.fen) === 'w'; return n ? t(`${w ? 'Weiß' : 'Schwarz'} setzt matt in ${n === 1 ? 'einem Zug' : n + ' Zügen'}.`, `${w ? 'White' : 'Black'} mates in ${n === 1 ? 'one move' : n + ' moves'}.`) : t(`${w ? 'Weiß' : 'Schwarz'} am Zug: Finde den besten Zug.`, `${w ? 'White' : 'Black'} to move: find the best move.`); };
async function home() {
  const my = screen, L = await lessons(); if (my !== screen) return;
  const s = store.get('daily', null), today = s?.day === dayKey() ? s : null, g = savedGame(), dd = A.enabled ? store.get('duel', null) : null, du = dd?.id && !dd.over ? dd : null, wt = B.stats().due, last = games()[0], dn = store.get('lessons', []), nx = L.findIndex((_, i) => !dn.includes(i)), r = store.get('rating', 600), qs = Object.keys(store.get('queens', {})).length;
  const face = ['gold', 'steel', 'copper', 'jade', 'walnut', 'marble', 'onyx'][new Date().getDay()];
  app.innerHTML = big(t('Heute', 'Today'), flame()) + `<button class="hero" data-go="daily">${pic(face, '')}<span><h2>${t('Rätsel<br>des Tages', 'Puzzle of<br>the day')}</h2><span class="soft" id="goal">${today?.state === 'won' ? t('Heute gelöst. Morgen kommt ein neues.', 'Solved. A new one comes tomorrow.') : today?.state ? t('Morgen kommt ein neues.', 'A new one comes tomorrow.') : today ? goal(today.p) : '&nbsp;'}</span><span class="btn">${today?.state ? t('Ansehen', 'View') : t('Lösen', 'Solve')}</span></span></button>
  <div class="list">${wt ? row('book', `<span class="th g">${icon('book')}</span>`, waitText(wt), t('Aus deinen eigenen Fehlern', 'From your own mistakes')) : ''}${du ? row('duel', pic('friend'), t(`Partie gegen ${esc(friendName(du.foe))}`, `Game against ${esc(friendName(du.foe))}`), t('Live weiterspielen', 'Continue live')) : ''}<div id="dh"></div>${g ? row('game', pic(botOf(g.bot).id), t(`Partie gegen ${botOf(g.bot).name}`, `Game against ${botOf(g.bot).name}`), t('Weiterspielen, Zug ', 'Continue, move ') + ((g.moves.length >> 1) + 1)) : last && !last.seen ? row('review-' + last.id, pic(last.bot), t('Letzte Partie analysieren', 'Review your last game'), t(`Gegen ${foeOf(last).name}`, `Against ${foeOf(last).name}`)) : last ? row('games', pic(last.bot), t('Letzte Partien', 'Recent games'), t('Ansehen und analysieren', 'View and review')) : ''}
  ${nx < 0 ? '' : row('lesson-' + nx, `<span class="th g">${glyph(L[nx].type)}</span>`, t('Nächste Lektion', 'Next lesson'), esc(t(L[nx].de, L[nx].en)))}
  ${row('train', `<span class="th g">${glyph('n')}</span>`, t('Taktik üben', 'Train tactics'), `${t('Deine Taktik-Wertung', 'Your tactics rating')}: ${r}`)}
  ${row('logic', `<span class="th g">${glyph('q')}</span>`, t('Damen-Rätsel', 'Queens puzzle'), t(`${qs} von 150 gelöst`, `${qs} of 150 solved`))}
  ${A.enabled && !A.session() && !store.get('acchint', false) && (games().length || dn.length || store.get('solvedN', 0) > 2) ? row('account', `<span class="th g">${icon('user')}</span>`, t('Fortschritt sichern', 'Save your progress'), t('Gleicher Stand auf allen Geräten', 'Same progress on all devices')) : ''}</div>
  <div class="foot">${btn('play', t('Spielen', 'Play'))}</div>`;
  paintTurns(); store.set('bookfrom', 'home'); $('#play').onclick = () => go('bots'); links(); stage.show($('.hero img'), face);
  if (!today) { const d = await dailyPuzzle(); if (my === screen) $('#goal').textContent = goal(d.p); }
}

/* ---------- Rätsel des Tages ---------- */
async function dailyPuzzle() {
  const k = dayKey(), s = store.get('daily', null);
  if (s && s.day === k) return s;
  let p; try { p = await P.daily(); if (s?.p?.id === p.id) throw new Error('noch das von gestern'); } catch { // kurz nach Mitternacht hat Lichess noch kein neues
    const all = (await P.offline()).filter(x => x.themes[0] === 'mateIn2' || x.themes[0] === 'mateIn1'), [y, m, d] = k.split('-').map(Number);
    p = all[Math.floor(Date.UTC(y, m - 1, d) / 864e5) * 37 % all.length];
  }
  const cur = store.get('daily', null); if (cur && cur.day === k) return cur;
  const v = { day: k, p, hearts: 5, state: '' }; store.set('daily', v); return v;
}
const credit = p => p.lichess ? `<a href="https://lichess.org/training/${encodeURIComponent(p.id)}">${t('Aufgabe von Lichess', 'Puzzle from Lichess')}</a>, ${t('Schwierigkeit', 'difficulty')} ${p.rating}` : `${t('Aufgabe aus der App, Schwierigkeit etwa', 'Puzzle from the app, difficulty about')} ${p.rating}`;
const dockTools = second => `<div class="pair">${btn('hint', t('Tipp', 'Hint'), 'alt')}${second || ''}</div>`;
async function daily() {
  const my = screen;
  app.innerHTML = boardPage(top(t('Rätsel des Tages', 'Puzzle of the day'), 'home'), dockTools());
  const s = await dailyPuzzle(); if (my !== screen) return;
  $('#under').innerHTML = '<div class="hearts" id="hearts" role="img"></div>';
  const hearts = () => { $('#hearts').innerHTML = [0, 1, 2, 3, 4].map(i => icon('heart', i < s.hearts ? '' : 'off')).join(''); $('#hearts').setAttribute('aria-label', t(`${s.hearts} von 5 Herzen`, `${s.hearts} of 5 hearts`)); };
  hearts(); const ok = () => { $('#ok').onclick = () => go('home'); }, n = () => streak();
  const won = () => { done('good', t('Gelöst', 'Solved'), t(`Deine Serie: ${n()} ${n() === 1 ? 'Tag' : 'Tage'}`, `Your streak: ${n()} ${n() === 1 ? 'day' : 'days'}`), btn('ok', t('Fertig', 'Done'))); ok(); };
  const lost = () => { done('', t('Morgen kommt ein neues Rätsel', 'A new puzzle comes tomorrow'), t('Die Lösung steht auf dem Brett.', 'The solution is on the board.'), btn('ok', t('Fertig', 'Done'))); ok(); };
  const pl = player(s.p, {
    heart: true,
    wrong() { s.hearts--; store.set('daily', s); hearts(); $$('#hearts .ic')[s.hearts]?.classList.add('lost'); if (s.hearts > 0) { ask(t('Das war es nicht. Versuch es noch einmal.', 'That was not it. Try again.'), 'bad'); return; }
      s.state = 'lost'; store.set('daily', s); ask(t('Keine Herzen mehr. So geht es:', 'No hearts left. Here is how:')); $('#hint').hidden = true; pl.reveal().then(() => my === screen && lost()); },
    right() { ask(t('Genau. Und weiter?', 'Exactly. What next?')); },
    solved() { s.state = 'won'; store.set('daily', s); store.set('days', { ...store.get('days', {}), [s.day]: 1 }); sound('streak', 620); ask(t('Stark gelöst', 'Nicely solved')); won(); },
  });
  ask(goal(s.p)); $('#hint').onclick = () => pl.hint();
  if (s.state) { pl.finish(); s.state === 'won' ? won() : lost(); }
}

/** Spielt eine Aufgabe auf #board durch. */
function player(p, ev) {
  const my = screen; let i = 0, hinted = 0, used = false, over = false;
  const b = new Board($('#board'), { onMove }); const mv = u => { const m = b.play(u); moveSound(m); return m; };
  b.set(p.fen, side(p.fen) === 'b', p.last); b.locked = false;
  async function onMove(u) {
    const last = i >= p.line.length - 1; let ok = u === p.line[i];
    if (!ok && last) { const c = new Chess(b.chess.fen()); c.move(parse(u)); ok = c.isCheckmate(); } // jedes Matt am Ende zählt
    if (!ok) {
      b.locked = true; const before = b.chess.fen(); b.play(u); let z = null; const off = () => my !== screen || over || b.revealing || !b.el.isConnected;
      if (ev.free) { // Eigene Partie: Auch andere gute Züge zählen
        const c = new Chess(before); c.move(parse(u)); try { z = await Promise.race([judge(c, c.fen(), [], search), wait(6000)]); } catch { /* ohne Stockfish zählt nur der beste Zug */ } if (off()) return;
        if (z && chance(ev.free.cp) - chance(-z.cp) < 5) { over = true; b.badge(u.slice(2, 4), '#3DBE6B', '✓'); sound('good', 110); ev.solved(used, u); return; }
      }
      b.badge(u.slice(2, 4), '#E5484D', '✕'); b.shake(); sound(ev.heart ? 'heart' : 'bad'); ev.wrong(u);
      const r = ev.explain ? Promise.race([refute(before, u, search, ev.mate, z).catch(() => null), wait(3000)]) : null; await wait(ev.explain ? 700 : 520); if (off()) return;
      const p2 = await r; if (off()) return;
      if (p2) { if (p2.u) { mv(p2.u); b.badge(p2.u.slice(2, 4), '#E5484D', '!'); } ev.why(p2.text); await wait(p2.u ? 1900 : 1100); if (off()) return; if (p2.u) b.undo(); }
      b.undo(); if (!b.last.length && p.last) { b.last = [p.last.slice(0, 2), p.last.slice(2, 4)]; b.mark(); } b.locked = false; return;
    }
    mv(u); i++; hinted = 0;
    if (i >= p.line.length) { over = true; b.locked = true; b.badge(u.slice(2, 4), '#3DBE6B', '✓'); sound('good', 110); ev.solved(used, u); return; }
    b.badge(u.slice(2, 4), '#3DBE6B', '✓'); b.locked = true; ev.right(); await wait(480); if (my !== screen || over) return; // die Lösung spielt selbst weiter
    mv(p.line[i++]); b.locked = false;
  }
  return {
    board: b,
    hint() { if (over || b.locked) return; used = true; const u = p.line[i]; b.hint(...(hinted++ ? [u.slice(0, 2), u.slice(2, 4)] : [u.slice(0, 2)])); ev.hint?.(); },
    async reveal() { over = true; b.locked = true; b.revealing = true; await wait(700); if (my !== screen) return; while (b.chess.history().length > i) b.undo(); while (i < p.line.length) { await wait(650); if (my !== screen) return; mv(p.line[i++]); } },
    finish() { over = true; b.locked = true; for (const u of p.line) b.play(u); },
  };
}

/* ---------- Rätsel ---------- */
function puzzles() {
  const a = store.get('angle', 'mix'), r = store.get('rating', 600), h = [...store.get('hist', []), r].slice(-30), lo = Math.min(...h), hi = Math.max(...h), days = store.get('days', {}), qs = Object.keys(store.get('queens', {})).length, bs = B.stats();
  const pts = h.map((v, i) => `${(h.length < 2 ? 100 : i / (h.length - 1) * 100).toFixed(1)},${(hi === lo ? 50 : 92 - (v - lo) / (hi - lo) * 84).toFixed(1)}`), mon = (new Date().getDay() + 6) % 7, wd = t('Mo Di Mi Do Fr Sa So', 'Mo Tu We Th Fr Sa Su').split(' ');
  app.innerHTML = big(t('Rätsel', 'Puzzles'), flame()) + `<div class="rate"><span><strong>${r}</strong><span class="soft">${t('Taktikwertung, Bestwert', 'Tactics rating, best')} ${store.get('best', 600)}</span></span>${h.length > 2 ? `<svg viewBox="0 0 100 100" preserveAspectRatio="none" role="img" aria-label="${t('Verlauf deiner Wertung', 'Your rating history')}"><polyline points="${pts.join(' ')}" fill="none" stroke="currentColor" stroke-width="2.5" vector-effect="non-scaling-stroke" stroke-linejoin="round" stroke-linecap="round"/></svg>` : ''}</div>
  <div class="chips" role="group" aria-label="${t('Thema', 'Theme')}">${P.ANGLES.map(x => `<button data-a="${x[0]}" aria-pressed="${x[0] === a}">${t(x[1], x[2])}</button>`).join('')}</div><div class="pad">${btn('start', t('Taktik üben', 'Train tactics'))}</div>
  <div class="list" style="margin-top:8px">${row('daily', pic('gold'), t('Rätsel des Tages', 'Puzzle of the day'), t('Fünf Herzen, jeden Tag neu', 'Five hearts, new every day'))}${row('book', `<span class="th g">${icon('book')}</span>`, t('Aus deinen Fehlern', 'From your mistakes'), bs.due ? waitText(bs.due) : bs.open ? t(`${bs.open} im Heft, heute nichts dran`, `${bs.open} to learn, nothing due today`) : t('Patzer kommen als Übung wieder', 'Blunders come back as exercises'))}${row('sprint', `<span class="th g">${icon('clock')}</span>`, t('3-Minuten-Sprint', '3-minute sprint'), `${t('Rekord', 'Record')}: ${store.get('sprint', 0)}`)}${row('logic', `<span class="th g">${glyph('q')}</span>`, t('Damen-Rätsel', 'Queens puzzle'), t(`${qs} von 150 gelöst`, `${qs} of 150 solved`))}</div>
  <h3 class="sec" style="padding-bottom:12px">${t('Diese Woche', 'This week')}</h3><div class="week" style="padding-bottom:20px">${wd.map((w, i) => { const on = days[dayKey(shift(i - mon))]; return `<span class="${on ? 'on' : ''} ${i === mon ? 'now' : ''}"><i>${on ? icon('check') : ''}</i>${w}</span>`; }).join('')}</div>`;
  $$('[data-a]').forEach(b => { b.onclick = () => { store.set('angle', b.dataset.a); $$('[data-a]').forEach(x => x.setAttribute('aria-pressed', x === b)); }; });
  store.set('bookfrom', 'puzzles'); $('#start').onclick = () => go('train'); links();
}
async function train() {
  const my = screen;
  app.innerHTML = boardPage(top(t('Taktik', 'Tactics'), 'puzzles', `<span id="rate">${store.get('rating', 600)}</span>`), dockTools(btn('sol', t('Lösung', 'Solution'), 'alt')));
  const p = await P.next(store.get('rating', 600), store.get('angle', 'mix')); if (my !== screen) return;
  if (p.substitute) toast(t('Dieses Thema braucht Internet. Hier ist ein Matt aus der App.', 'This theme needs internet. Here is a mate from the app.'));
  let diff = null;
  const rate = won => { if (diff !== null) return; const o = store.get('rating', 600), n = P.newRating(o, p.rating, won); diff = n - o; store.set('hist', [...store.get('hist', []), o].slice(-30)); store.set('rating', n); const top = store.get('best', 600); store.set('best', Math.max(n, top)); if (Math.floor(n / 50) > Math.floor(top / 50)) sound('best', 620); count($('#rate'), o, n); };
  const signed = () => `<span class="${diff >= 0 ? 'good' : 'bad'}">${diff >= 0 ? '+' : '−'}${Math.abs(diff)}</span>`;
  const next = (cls, title, sub) => { done(cls, title, sub, btn('nx', t('Nächste Aufgabe', 'Next puzzle'))); $('#nx').onclick = route; };
  ask(goal(p)); $('#under').innerHTML = `<p class="under soft">${credit(p)}</p>`;
  const pl = player(p, {
    explain: true, mate: +/^mateIn(\d)/.exec(p.themes.find(x => /^mateIn\d/.test(x)) || '')?.[1] || 0,
    wrong() { rate(false); B.fromPuzzle(p); ask(t('Nicht ganz.', 'Not quite.'), 'bad'); }, why(s) { ask(`${s} ${t('Versuch es noch einmal.', 'Try again.')}`, 'bad'); },
    right() { ask(t('Genau. Und weiter?', 'Exactly. What next?')); },
    hint() { rate(false); },
    solved(h) { if (!h) rate(true); store.set('solvedN', store.get('solvedN', 0) + 1); ask(t('Stark gelöst', 'Nicely solved')); next('good', `${t('Gelöst', 'Solved')} ${signed()}`, P.themeName(p)); },
  });
  $('#hint').onclick = () => pl.hint();
  $('#sol').onclick = () => { rate(false); B.fromPuzzle(p); $('#dock').innerHTML = ''; ask(t('So geht es:', 'Here is how:')); pl.reveal().then(() => my === screen && next('', `${t('Lösung', 'Solution')} ${signed()}`, P.themeName(p))); };
}
async function sprint() {
  const my = screen, all = await P.offline(); if (my !== screen) return;
  app.innerHTML = boardPage(top('Sprint', 'puzzles', '<span id="clock">3:00</span>'), ''); $('#under').innerHTML = '<div class="hearts" id="err"></div>';
  let score = 0, bad = 0, over = false; const end = Date.now() + 180000, used = new Set();
  const finish = () => {
    if (over) return; over = true; clearInterval(iv); const rec = store.get('sprint', 0); sound(score > rec ? 'best' : 'lesson'); store.set('sprint', Math.max(rec, score));
    app.innerHTML = top('Sprint', 'puzzles') + `<div class="over pad" style="margin:auto 0;text-align:center"><p class="end72" id="total">${score}</p><h2 style="margin-top:12px">${score > rec ? t('Neuer Rekord', 'New record') : t('gelöst', 'solved')}</h2><p class="soft" style="margin-top:6px">${t('Rekord', 'Record')}: ${Math.max(rec, score)}</p></div><div class="foot">${btn('again', t('Noch einmal', 'Again'))}</div>`; $('#again').onclick = route; count($('#total'), 0, score);
  };
  const iv = setInterval(() => { const s = Math.max(0, Math.ceil((end - Date.now()) / 1000)); $('#clock').textContent = `${s / 60 | 0}:${String(s % 60).padStart(2, '0')}`; if (!s) finish(); }, 250); cleanup = () => { over = true; clearInterval(iv); };
  const nextOne = async delay => {
    await wait(delay); if (over || my !== screen) return; if (bad > 2) return finish();
    const aim = 400 + score * 45, c = all.filter(p => !used.has(p.id)).sort((a, b) => Math.abs(a.rating - aim) - Math.abs(b.rating - aim)).slice(0, 15), p = c[Math.random() * c.length | 0]; used.add(p.id);
    const el = document.createElement('div'); el.id = 'board'; $('#board').replaceWith(el); // frisches Brett ohne alte Ereignisse
    $('#err').innerHTML = [0, 1, 2].map(i => icon('heart', i < 3 - bad ? '' : 'off')).join(''); ask(`${goal(p)}<p class="soft">${score} ${t('gelöst', 'solved')}</p>`);
    const pl = player(p, { wrong() { bad++; pl.board.revealing = true; nextOne(650); }, right() {}, solved() { score++; nextOne(350); } });
  };
  nextOne(0);
}

/* ---------- Fehlerheft ---------- */
const inDays = n => n === 1 ? t('morgen', 'tomorrow') : t(`in ${n} Tagen`, `in ${n} days`);
const waitText = n => n === 1 ? t('1 Stellung wartet', '1 position is waiting') : t(`${n} Stellungen warten`, `${n} positions are waiting`);
async function book() {
  const my = screen, list = B.due(), back = store.get('bookfrom', 'home'), title = t('Aus deinen Fehlern', 'From your mistakes'); if (!list.length) return rest();
  function rest(good) {
    const s = B.stats(), n = s.next && Math.round((new Date(s.next + 'T12:00') - new Date(dayKey() + 'T12:00')) / 864e5);
    app.innerHTML = top(title, back) + `<div class="acct"><span class="who">${icon(s.open || good !== undefined ? 'check' : 'book')}</span><h2>${good !== undefined ? t('Für heute geschafft', 'Done for today') : s.open ? t('Heute ist nichts dran', 'Nothing due today') : t('Noch keine Fehler gesammelt', 'No mistakes collected yet')}</h2><p class="soft">${good !== undefined ? t(`${good} von ${list.length} auf Anhieb gelöst.`, `${good} of ${list.length} solved right away.`) + ' ' : ''}${s.open ? t(`Die nächste Stellung kommt ${inDays(Math.max(1, n || 1))}.`, `The next position comes ${inDays(Math.max(1, n || 1))}.`) : t('Patzer aus deinen analysierten Partien und falsch gelöste Taktikaufgaben landen hier von selbst.', 'Blunders from games you review and puzzles you get wrong are collected here automatically.')}</p>${s.open || s.learned ? `<div class="stats"><span><b>${s.open}</b>${t('im Heft', 'to learn')}</span><span><b>${s.learned}</b>${t('gelernt', 'learned')}</span></div>` : ''}${btn('ok', t('Fertig', 'Done'))}</div>`; $('#ok').onclick = () => go(back);
  }
  app.innerHTML = boardPage(top(title, back, '<span id="nr"></span>') + '<div class="pad"><div class="bar"><i id="pb" style="width:0"></i></div></div>', ''); let k = 0, good = 0; show();
  function show() {
    if (k >= list.length) { sound('lesson'); return rest(good); }
    const x = list[k], own = x.k === 'g', n = +x.n?.at(-1) || 0; let failed = false, closed = false; $('#pb').style.width = k / list.length * 100 + '%'; $('#nr').textContent = `${k + 1}/${list.length}`;
    const el = document.createElement('div'); el.id = 'board'; $('#board').replaceWith(el); $('#under').innerHTML = `<p class="under soft">${own ? t('Aus deiner Partie', 'From your game') : credit({ id: x.id.slice(1), rating: x.r || 0, lichess: !!x.x })}</p>`;
    const start = own ? t(`Hier hast du <b>${local(new Chess(x.f).move(parse(x.w)).san)}</b> gespielt. Finde einen besseren Zug.`, `You played <b>${local(new Chess(x.f).move(parse(x.w)).san)}</b> here. Find a better move.`) : goal({ fen: x.f, themes: x.n ? [x.n] : [] });
    // Schon beim ersten Fehler eintragen: Wer dann aufhört, übt die Stellung morgen noch einmal.
    const fail = () => { if (!failed) { failed = true; B.result(x.id, false); } };
    const end = (cls, head, text) => { if (closed) return; closed = true; let d = 1; if (!failed) { d = B.result(x.id, true); good++; } done(cls, head, [text, d ? t(`Kommt ${inDays(d)} wieder.`, `Comes back ${inDays(d)}.`) : t('Viermal gelöst: Diese Stellung hast du gelernt.', 'Solved four times: you have learned this position.')].filter(Boolean).join(' '), btn('nx', k + 1 < list.length ? t('Weiter', 'Continue') : t('Fertig', 'Done'))); $('#nx').onclick = () => { k++; show(); }; };
    const pl = player({ fen: x.f, last: x.m || '', line: own ? x.b.slice(0, 1) : x.b }, { explain: true, mate: n, ...(own && { free: { cp: x.c } }),
      wrong(u) { fail(); ask(own && u === x.w ? t('Das war der Zug aus der Partie.', 'That was the move from the game.') : t('Nicht ganz.', 'Not quite.'), 'bad'); }, why(s) { ask(`${s} ${t('Versuch es noch einmal.', 'Try again.')}`, 'bad'); }, right() { ask(t('Genau. Und weiter?', 'Exactly. What next?')); }, hint: fail,
      solved(_, u) { ask(failed ? t('Jetzt sitzt es', 'Got it now') : t('Stark gelöst', 'Nicely solved')); end('good', t('Gelöst', 'Solved'), own ? praise(x.f, u, { pv: x.b, mate: x.h ?? null }) : ''); } });
    ask(start); $('#dock').className = 'dock'; $('#dock').innerHTML = dockTools(btn('sol', t('Lösung', 'Solution'), 'alt')); $('#hint').onclick = () => pl.hint();
    $('#sol').onclick = () => { fail(); const at = k; $('#dock').innerHTML = ''; ask(t('So geht es:', 'Here is how:')); pl.reveal().then(() => my === screen && at === k && end('', t('Lösung', 'Solution'), own ? praise(x.f, x.b[0], { pv: x.b, mate: x.h ?? null }) : '')); };
  }
}

/* ---------- Lernen ---------- */
let lessonList = null;
async function lessons() {
  return lessonList ||= (await (await fetch('data/lessons.txt')).text()).trim().split('\n#').map(b => {
    const [h, ...s] = b.replace(/^#/, '').split('\n'), [type, de, en] = h.split('|');
    return { type, de, en, steps: s.map(l => { const [d, e, fen, mv, pd, pe] = l.split('|'); return { de: d, en: e, fen, moves: mv ? mv.split(',') : [], pd, pe }; }) };
  });
}
const PARTS = [[0, 'Die Figuren', 'The pieces'], [5, 'Schach und Matt', 'Check and mate'], [10, 'Sicher spielen', 'Playing safely'], [12, 'Taktik', 'Tactics'], [16, 'Eröffnung', 'Opening']];
/** Sprechblase des Coachs mit Knöpfen darunter. */
const says = (text, acts) => `<div class="says">${pic('coach')}<div><p>${text}</p><div class="act">${acts}</div></div></div>`;
const tipLabel = (a, L) => a.lesson !== undefined ? t('Lektion: ', 'Lesson: ') + esc(t(L[a.lesson].de, L[a.lesson].en)) : t('Üben: ', 'Practise: ') + t(...P.ANGLES.find(x => x[0] === a.angle).slice(1));
const follow = a => { store.set('advice', null); if (a.lesson !== undefined) return go('lesson-' + a.lesson); store.set('angle', a.angle); go('train'); };
const playCoach = () => { const g = savedGame(), c = store.get('color', 'w'); if (g?.bot !== 'coach') store.set('game', { bot: 'coach', me: c === '?' ? 'wb'[Math.random() * 2 | 0] : c, moves: [] }); go('game'); };
async function learn() {
  const my = screen, L = await lessons(); if (my !== screen) return; const dn = store.get('lessons', []), cur = L.findIndex((_, i) => !dn.includes(i)), tip = store.get('advice', null);
  app.innerHTML = big(t('Lernen', 'Learn'), `<span class="soft">${dn.length} ${t('von', 'of')} ${L.length}</span>`) + `<div class="pad"><div class="bar"><i style="width:${dn.length / L.length * 100}%"></i></div></div>${says(tip ? tip.text : t('Hol dir hier die Grundlagen. Spielen und lernen zugleich geht mit mir.', 'Get the basics here. Or learn while you play with me.'), `${tip ? `<button id="tip">${tipLabel(tip, L)}</button>` : ''}<button id="cgame">${t('Partie mit Coach', 'Play with coach')}</button>`)}` + PARTS.map(([from, de, en], k) => `<h3 class="sec">${t(de, en)}</h3><div class="list">${L.slice(from, PARTS[k + 1]?.[0]).map((l, j) => { const i = from + j; return row('lesson-' + i, `<span class="th g" ${i === cur ? 'style="background:var(--ink);color:var(--bg)"' : ''}>${glyph(l.type)}</span>`, esc(t(l.de, l.en)), l.steps.length === 1 ? t('1 Übung', '1 exercise') : l.steps.length + t(' Übungen', ' exercises'), dn.includes(i) ? `<i class="tick" role="img" aria-label="${t('geschafft', 'done')}">${icon('check')}</i>` : ''); }).join('')}</div>`).join('') + (cur < 0 ? '' : `<div class="foot">${btn('next', dn.length ? t('Nächste Lektion', 'Next lesson') : t('Erste Lektion starten', 'Start the first lesson'))}</div>`);
  links(); $('#cgame').onclick = playCoach; if (tip) $('#tip').onclick = () => follow(tip); if (cur >= 0) $('#next').onclick = () => go('lesson-' + cur); if (cur > 2) $(`[data-go=lesson-${cur}]`).scrollIntoView({ block: 'center' });
}
async function lesson(arg) {
  const my = screen, L = await lessons(); if (my !== screen) return; const n = +arg, l = L[n]; if (!l) return go('learn'); let k = 0, s;
  app.innerHTML = boardPage(top(t(l.de, l.en), 'learn') + `<div class="pad"><div class="bar"><i id="pb" style="width:0"></i></div></div>`, '');
  const b = new Board($('#board'), { onMove }), dock = () => { $('#dock').className = 'dock'; $('#dock').innerHTML = ''; };
  const cont = () => { $('#nx').onclick = () => { k++; show(); }; };
  function show() {
    $('#pb').style.width = k / l.steps.length * 100 + '%';
    if (k >= l.steps.length) {
      const d = store.get('lessons', []); if (!d.includes(n)) store.set('lessons', [...d, n]); b.locked = true; sound('lesson'); ask(t('Lektion geschafft', 'Lesson complete'));
      done('good', esc(t(l.de, l.en)), L[n + 1] ? t('Als Nächstes: ', 'Up next: ') + esc(t(L[n + 1].de, L[n + 1].en)) : t('Das war die letzte Lektion. Jetzt zeig es den Bots.', 'That was the last lesson. Now show the bots.'), btn('path', t('Übersicht', 'Overview'), 'alt') + (L[n + 1] ? btn('nx', t('Weiter', 'Continue')) : '')); $('#path').onclick = () => go('learn'); if (L[n + 1]) $('#nx').onclick = () => go('lesson-' + (n + 1)); return;
    }
    s = l.steps[k]; b.set(s.fen, side(s.fen) === 'b'); ask(esc(t(s.de, s.en))); b.locked = !s.moves.length; dock();
    if (s.moves.length) { $('#dock').innerHTML = btn('hint', t('Tipp', 'Hint'), 'alt'); let h = 0; $('#hint').onclick = () => { if (!b.locked) { const u = s.moves[0]; b.hint(...(h++ ? [u.slice(0, 2), u.slice(2, 4)] : [u.slice(0, 2)])); } }; } else { $('#dock').innerHTML = btn('nx', t('Weiter', 'Continue')); cont(); }
  }
  async function onMove(u) {
    b.locked = true; const m = b.play(u);
    if (s.moves.includes(u)) { moveSound(m); b.badge(u.slice(2, 4), '#3DBE6B', '✓'); sound('good', 110); done('good', t('Richtig', 'Correct'), esc(t(s.pd, s.pe)), btn('nx', t('Weiter', 'Continue'))); cont(); return; }
    b.badge(u.slice(2, 4), '#E5484D', '✕'); b.shake(); sound('bad'); const p = punish(b.chess, m), at = k; await wait(p ? 750 : 600); if (my !== screen || at !== k) return;
    if (!p) { $('#hint').textContent = t('Noch nicht. Tipp zeigen?', 'Not yet. Show a hint?'); b.undo(); b.locked = false; return; }
    if (p.u) { moveSound(b.play(p.u)); b.badge(p.u.slice(2, 4), '#E5484D', '✕'); }
    done('bad', p.text, t('Such einen anderen Zug.', 'Look for another move.'), btn('again', t('Noch einmal', 'Try again'))); $('#again').onclick = show;
  }
  show();
}

/* ---------- Bots ---------- */
const eloText = b => b.elo >= 3000 ? '3000+' : '≈ ' + b.elo;
/** Die letzten 50 Partien, die neueste zuerst. */
const games = () => store.get('games', []).filter(g => botOf(g.bot));
const savedGame = () => { const g = store.get('game', null); return g && g.bot !== 'friend' && botOf(g.bot) ? g : null; };
const foeOf = g => g.bot === 'friend' ? { ...botOf('friend'), name: esc(friendName(g.name)) } : botOf(g.bot);
function bots() {
  let i = Math.max(0, BOTS.findIndex(b => b.id === store.get('bot2', 'cork'))), c = store.get('color', 'w'); const beaten = store.get('beaten', {}), g = savedGame();
  app.innerHTML = big(t('Spielen', 'Play'), games().length ? `<a class="hl" href="#games">${icon('clock')}${t('Letzte Partien', 'Recent games')}</a>` : '') + `<div class="duo"><button class="row co" id="coach">${pic('coach')}<span><b>${t('Mit Coach', 'With coach')}</b><span class="soft">${t('Hilft beim Spielen', 'Helps you play')}</span></span></button>${A.enabled ? `<button class="row co" id="fr">${pic('friend')}<span><b>${t('Gegen Freund', 'With a friend')}</b><span class="soft">${t('Live oder über Tage', 'Live or over days')}</span></span></button>` : ''}</div><div class="pick" id="who"></div><div class="bots">${BOTS.map((b, k) => `<button class="bot" data-b="${k}">${pic(b.id, '')}${b.name}<small>${b.elo >= 3000 ? '3000+' : b.elo}</small></button>`).join('')}</div>
  <div class="foot" style="display:grid;gap:10px"><div class="seg" role="group" aria-label="${t('Deine Farbe', 'Your colour')}">${[['w', 'Weiß', 'White'], ['?', 'Zufall', 'Random'], ['b', 'Schwarz', 'Black']].map(x => `<button data-c="${x[0]}">${t(x[1], x[2])}</button>`).join('')}</div><div class="pair">${g ? btn('cont', t('Fortsetzen', 'Resume'), 'alt') : ''}${btn('play', t('Spielen', 'Play'))}</div></div>`;
  let first = true; const show = turn => { const b = BOTS[i]; if (first || turn) $('#who').innerHTML = `${pic(b.id, '')}<div><h2>${b.name}</h2><span class="num">${eloText(b)} Elo</span><p class="soft">${esc(t(b.de, b.en))}</p>${beaten[b.id] ? `<b class="good">${t('Besiegt', 'Beaten')}</b>` : ''}</div>`; $$('[data-b]').forEach(x => x.setAttribute('aria-pressed', +x.dataset.b === i)); $$('[data-c]').forEach(x => x.setAttribute('aria-pressed', x.dataset.c === c)); $('#play').textContent = g ? t('Neue Partie', 'New game') : t('Spielen', 'Play'); if (first || turn) { stage.show($('#who img'), b.id); first = false; } };
  $$('[data-b]').forEach(x => { x.onclick = () => { i = +x.dataset.b; store.set('bot2', BOTS[i].id); show(true); }; }); $$('[data-c]').forEach(x => { x.onclick = () => { store.set('color', c = x.dataset.c); show(); }; });
  $('#coach').onclick = playCoach; if ($('#fr')) $('#fr').onclick = () => go('friend'); if (g) $('#cont').onclick = () => go('game');
  $('#play').onclick = () => { store.set('game', { bot: BOTS[i].id, me: c === '?' ? 'wb'[Math.random() * 2 | 0] : c, moves: [] }); go('game'); }; show();
}
const GRADE = [[25, 'Starker Zug', 'Strong move', '#3DBE6B'], [80, 'Guter Zug', 'Good move', '#8FBF4F'], [180, 'Ungenau', 'Inaccurate', '#F2C037'], [350, 'Fehler', 'Mistake', '#F08A3C'], [1e9, 'Patzer', 'Blunder', '#E5484D']];
/** Zeigt neben den Namen, was geschlagen wurde und wer mehr Material hat. */
function material(b, h, me, mine, foe) {
  const lost = { w: [], b: [] }, val = { w: 0, b: 0 }; h.forEach(m => { if (m.captured) lost[m.color === 'w' ? 'b' : 'w'].push(m.captured); m.boom?.forEach(x => lost[x.color].push(x.type)); }); b.chess.board().flat().forEach(p => p && (val[p.color] += VAL[p.type] || 0));
  const cap = (el, who) => { const o = who === 'w' ? 'b' : 'w', d = val[who] - val[o]; $(el).innerHTML = lost[o].sort((x, y) => VAL[x] - VAL[y]).map(x => `<span class="${o}">${glyph(x)}</span>`).join('') + (d > 0 ? `<span class="n">+${d}</span>` : ''); };
  cap(mine, me); if (foe) cap(foe, me === 'w' ? 'b' : 'w');
}
function game() {
  const my = screen, g = savedGame(); if (!g) return go('bots');
  const bot = botOf(g.bot), coached = bot.id === 'coach', auto = () => store.get('coachTalk', true), start = new Chess().fen(); let note = null, step = 0, over = false, busy = false, view = null, known = null, turnNo = 0; g.grades ||= [];
  app.innerHTML = `<div class="pl"><a class="icb" style="margin-left:-10px;margin-right:-8px" href="#bots" aria-label="${t('Zurück', 'Back')}">${icon('back')}</a>${pic(bot.id)}${coached ? '<div class="bub" id="bub" aria-live="polite"></div>' : `<span><b>${bot.name}</b><span class="elo">${eloText(bot)}</span><span class="cap" id="capB"></span></span>`}</div><div id="board"></div>
  <div class="pl"><span><b>${t('Du', 'You')}</b><span class="cap" id="capM"></span></span><span class="turn" id="turn" aria-live="polite" style="flex:none"></span></div><div class="moves" id="mv"></div><div class="talk" id="talk" aria-live="polite"></div>
  <div class="tools">${tool('opt', 'more', t('Optionen', 'Options'))}${tool('hint', 'hint', coached ? 'Coach' : t('Tipp', 'Hint'))}${tool('undo', 'undo', t('Rückgängig', 'Undo'))}${tool('prev', 'left', t('Zurück', 'Back'))}${tool('fwd', 'chev', t('Vor', 'Forward'))}</div>`;
  const b = new Board($('#board'), { onMove, onPre: () => { if (!over && view === null) $('#turn').textContent = b.queue.length ? t('Zug vorgemerkt', 'Move queued') : bot.name + t(' denkt nach', ' is thinking'); } }), c = new Chess(); // c = echte Partie, das Brett kann auch ältere Stellungen zeigen
  for (const u of g.moves) c.move(parse(u));
  const mine = () => c.turn() === g.me, hist = () => c.history({ verbose: true });
  const talk = (text, color, u) => { $('#talk').innerHTML = `${color ? `<i class="dot" style="background:${color}"></i>` : ''}<span>${text}</span>${u ? `<button id="better">${t('Zeigen', 'Show')}</button>` : ''}`; };
  const sync = () => { b.show(...replayTo(new Chess(), g.moves.slice(0, view ?? undefined))); lock(); info(); };
  const lock = () => { const shut = over || view !== null; if (shut) b.cancel(); b.mode(shut || busy || !mine(), !shut && !coached && !mine() && store.get('premove', true) ? g.me : null); }; // Mit Coach geht es ums Nachdenken, dort gibt es keine Premoves
  function info() {
    const h = hist(), at = view ?? h.length; material(b, h.slice(0, at), g.me, '#capM', coached ? null : '#capB');
    $('#mv').innerHTML = h.length ? h.map((m, i) => `${i % 2 ? '' : `<span>${(i >> 1) + 1}.</span>`}<button data-i="${i + 1}" ${at === i + 1 ? 'aria-current="true"' : ''}>${local(m.san)}</button>`).join('') : `<span>${t('Noch keine Züge', 'No moves yet')}</span>`;
    const cur = $('#mv [aria-current]'); if (cur) centre($('#mv'), cur);
    $$('[data-i]').forEach(x => { x.onclick = () => jump(+x.dataset.i); });
    $('#turn').textContent = over ? '' : view !== null ? t('Rückblick', 'Review') : mine() ? c.inCheck() ? t('Schach! Du bist dran', 'Check! Your turn') : t('Du bist dran', 'Your turn') : b.queue.length ? t('Zug vorgemerkt', 'Move queued') : bot.name + t(' denkt nach', ' is thinking');
    if ($('#undo')) $('#undo').disabled = over || busy || !h.some(m => m.color === g.me); if ($('#undo')) { $('#hint').disabled = over || !mine(); $('#prev').disabled = !at; $('#fwd').disabled = view === null; }
  }
  function jump(n) { view = n >= g.moves.length ? null : n; sync(); }
  function add(u) { if (view !== null) { view = null; sync(); } const m = c.move(parse(u)); g.moves.push(u); store.set('game', g); b.play(u); moveSound(m); known = null; turnNo++; lock(); info(); check(); }
  function onMove(u) { const before = known; add(u); reply(before, u); }
  /** Merkt sich vor dem eigenen Zug, was Stockfish spielen würde: Grundlage für Tipp und Bewertung. */
  async function study() { if (over || !mine()) return; const n = turnNo; try { const r = await search(start, g.moves, { depth: 10 }); if (my === screen && n === turnNo) { const l = r.lines[0]; known = { best: r.best, cp: l?.cp ?? 0, mate: l?.mate ?? null, pv: l?.pv.slice(0, 8) ?? [] }; if (coached) await advise(n); } } catch { /* Bot meldet das Problem */ } }
  /* Coach */
  const bub = text => { $('#bub').innerHTML = `<span class="${text.length > 90 ? 'long' : ''}">${text}</span>`; };
  /** Schaut nach jeder Antwort, ob etwas droht oder zu holen ist. */
  async function advise(n) {
    const f = c.inCheck() ? null : flipped(c.fen()); let d = null; if (f) { const l = (await search(f, [], { depth: 8 })).lines[0]; d = l && { mate: l.mate, pv: l.pv.slice(0, 8) }; }
    if (my !== screen || n !== turnNo || !known) return; note = nudge(c, known, d); step = 0; if (auto() && note && !(note.kind === 'open' && g.said === note.text)) { g.said = note.text; bub(note.text); if (note.kind !== 'open') sound('coach', 260); }
  }
  /** Bei einem Fehler hält der Coach an und bietet an, den Zug zurückzunehmen. true heißt: zurückgenommen. */
  async function warn(before, u) {
    const pre = new Chess(); g.moves.slice(0, -1).forEach(x => pre.move(parse(x))); const a = before || await judge(pre, start, g.moves.slice(0, -1), search), z = await judge(c, start, g.moves, search); if (my !== screen || over) return false;
    const r = look(pre.fen(), u, a, z); g.grades[g.moves.length - 1] = r.loss >= 20 ? 4 : r.loss >= 10 ? 3 : r.loss >= 5 ? 2 : r.loss >= 2 ? 1 : 0; store.set('game', g); if (!auto()) return false;
    if (r.shine) { b.shine(u.slice(2, 4)); sound('brilliant'); bub(t('Brillant! Dieses Opfer hätte ich nicht kommen sehen.', 'Brilliant! I would not have seen that sacrifice coming.')); await wait(1100); return false; }
    if (r.loss < 10 || !r.text) { if (r.won) bub(t(`Gut gesehen, du hast ${one(r.won)} gewonnen.`, `Well spotted, you won ${one(r.won)}.`)); else if (u === a.pv[0] && ['danger', 'check'].includes(note?.kind)) bub(t('Gut verteidigt.', 'Well defended.')); return false; }
    b.badge(u.slice(2, 4), '#F2C037', '!'); if (r.hit) b.arrow(r.hit, '#E5484D'); bub(r.text); sound('coach', 220); $('#turn').textContent = '';
    $('#talk').innerHTML = `<div class="pair">${btn('keep', t('So lassen', 'Keep it'), 'alt')}${btn('back', t('Zurücknehmen', 'Take back'))}</div>`;
    const back = await new Promise(ok => { $('#keep').onclick = () => ok(false); $('#back').onclick = () => ok(true); }); if (my !== screen || over) return false; talk(''); b.clearFx(); if (!back) return false;
    c.undo(); g.moves.pop(); g.grades.length = Math.min(g.grades.length, g.moves.length); store.set('game', g); busy = false; view = null; known = null; turnNo++; sync(); bub(t('Such in Ruhe einen besseren Zug.', 'Take your time and look for a better move.')); return true;
  }
  /** Erst Worte, dann die Figur, dann der Zug. */
  async function askCoach() {
    if (!known) await study(); if (!known || my !== screen || !mine()) return; const s = step++;
    if (s === 0) { bub(note?.text || quiet()); if (note?.show) b.arrow(note.show, '#E5484D'); return; }
    b.clearFx(); b.hint(known.best.slice(0, 2)); if (s === 1) bub(t('Schau dir diese Figur an.', 'Take a look at this piece.')); else { b.arrow(known.best, '#3DBE6B'); bub(t('Das würde ich spielen.', 'This is what I would play.')); }
  }
  async function grade(before, u) {
    if (!before || !store.get('rate', true) || over) return; let cp, l; try { const r = await search(start, g.moves, { depth: 9 }); l = r.lines[0]; cp = -(l?.cp ?? 0); } catch { return; }
    if (my !== screen || over) return; const cl = v => Math.max(-1200, Math.min(1200, v)), loss = u === before.best ? 0 : Math.max(0, cl(before.cp) - cl(cp)), k = GRADE.findIndex(x => loss <= x[0]), q = GRADE[k]; g.grades[g.moves.length - 1] = k; store.set('game', g); if (view === null) b.badge(u.slice(2, 4), q[3], ['★', '✓', '?!', '?', '??'][k]);
    const pre = new Chess(); g.moves.slice(0, -1).forEach(x => pre.move(parse(x))); if (l && brilliant(pre.fen(), u, before, l)) { b.shine(u.slice(2, 4)); sound('brilliant'); talk(t('Brillanter Zug! Ein Opfer, das sich lohnt.', 'Brilliant move! A sacrifice that pays off.'), SHINE); await wait(900); return; }
    const best = pre.move(parse(before.best)), at = g.moves.length - 1;
    talk(k < 2 ? t(q[1], q[2]) : `${t(q[1], q[2])}. ${t('Besser war', 'Better was')} <b>${local(best.san)}</b>`, q[3], k > 1);
    if (k > 1) $('#better').onclick = () => { jump(at); b.hint(uci(best).slice(0, 2), uci(best).slice(2, 4)); };
  }
  async function reply(before, u) {
    if (over || my !== screen) return; if (mine()) { study(); return; }
    busy = true; lock(); info(); const n = turnNo, t0 = Date.now(); let r;
    try { if (u && coached) { if (await warn(before, u)) { study(); return; } if (my !== screen || over) return; } else if (u) await grade(before, u); r = await search(start, g.moves, bot); } catch { if (my !== screen) return; busy = false; info(); talk(t('Stockfish startet auf diesem Gerät nicht. Aktualisiere bitte „Android System WebView“ oder den Browser.', 'Stockfish does not start on this device. Please update "Android System WebView" or your browser.'), '#E5484D'); return; }
    await wait(Math.max(0, 600 - (Date.now() - t0))); busy = false; if (my !== screen || over || n !== turnNo) return;
    add(choose(bot, r, c.moves({ verbose: true }).map(uci))); if (over) return; const u2 = b.queue.length && b.next(); if (u2) onMove(u2); else study();
  }
  function check() {
    if (!c.isGameOver()) return;
    if (c.isCheckmate()) return finish(mine() ? 'l' : 'w', t('Schachmatt', 'Checkmate'));
    finish('d', c.isStalemate() ? t('Patt', 'Stalemate') : c.isThreefoldRepetition() ? t('Dreimal dieselbe Stellung', 'Same position three times') : c.isInsufficientMaterial() ? t('Zu wenig Figuren zum Mattsetzen', 'Not enough pieces to give mate') : t('50 Züge ohne Schlagen oder Bauernzug', '50 moves without a capture or pawn move'));
  }
  function finish(r, why) {
    const firstWin = r === 'w' && !coached && !store.get('beaten', {})[bot.id]; over = true; lock(); store.set('game', null); if (g.moves.length > 5) store.set('games', [{ id: Date.now(), bot: bot.id, me: g.me, moves: g.moves, r }, ...games()].slice(0, 50)); const rung = coached && r !== 'd' && g.moves.length > 5; if (rung) store.set('coach', Math.max(0, Math.min(BOTS.length - 1, coachLevel() + (r === 'w' ? 1 : -1)))); if (r === 'w' && !coached) store.set('beaten', { ...store.get('beaten', {}), [bot.id]: 1 }); sound({ w: 'win', l: 'lose', d: 'draw' }[r], c.isCheckmate() ? 1150 : 60); info(); talk(why);
    const G = g.grades.filter(x => x != null), nxt = coached ? null : BOTS[BOTS.indexOf(bot) + 1], again = (id, me) => { store.set('game', { bot: id, me, moves: [] }); route(); };
    $('.tools').outerHTML = `<div class="dock"><div class="pair">${btn('other', t('Anderer Bot', 'Other bot'), 'alt')}${btn('re2', t('Revanche', 'Rematch'))}</div></div>`; $('#other').onclick = () => go('bots'); $('#re2').onclick = () => again(bot.id, g.me === 'w' ? 'b' : 'w');
    setTimeout(() => { if (my !== screen) return; const d = sheet(`${pic(bot.id, '')}${firstWin ? `<button class="link" id="tip3" style="visibility:hidden">${t('Halte die Figur gedrückt, um sie umzuwerfen', 'Press and hold the piece to knock it over')}</button>` : ''}<h2>${r === 'w' ? t('Gewonnen', 'You won') : r === 'l' ? t('Verloren', 'You lost') : t('Remis', 'Draw')}</h2><p class="soft">${why}${rung ? '. ' + (r === 'w' ? t('Beim nächsten Mal spiele ich etwas stärker.', 'Next time I will play a little stronger.') : t('Beim nächsten Mal spiele ich etwas leichter.', 'Next time I will go a little easier.')) : ''}</p>${G.length ? `<div class="stats"><span><b>${G.filter(x => x < 2).length}</b>${t('gute Züge', 'good moves')}</span><span><b>${G.filter(x => x === 2).length}</b>${t('ungenau', 'inaccurate')}</span><span><b>${G.filter(x => x > 2).length}</b>${t('Fehler', 'mistakes')}</span></div>` : ''}${g.moves.length > 5 ? btn('ana', t('Partie analysieren', 'Review game')) : ''}<div class="pair">${btn('look', t('Partie ansehen', 'View game'), 'alt')}${btn('re', r === 'w' && nxt ? t(`Weiter zu ${nxt.name}`, `Next: ${nxt.name}`) : t('Revanche', 'Rematch'), g.moves.length > 5 ? 'alt' : '')}</div>`); stage.show(d.querySelector('img'), bot.id, { spin: r !== 'w', wide: r === 'w' }); if (r === 'w' && firstWin) stage.hold({ feel: () => feel('roll'), done: () => { sound('fall'); const x = d.querySelector('#tip3'); if (x) { x.style.visibility = 'hidden'; x.removeAttribute('id'); } } }).then(ok => { const x = d.querySelector('#tip3'); if (ok && x) { x.style.visibility = ''; x.onclick = () => { x.style.visibility = 'hidden'; x.removeAttribute('id'); stage.push(); }; } else if (!ok) { x?.remove(); stage.fall(); } }); else if (r === 'w') stage.fall(); d.addEventListener('close', () => stage.hide()); d.querySelector('#look').onclick = () => d.close(); if (d.querySelector('#ana')) d.querySelector('#ana').onclick = () => { d.close(); go('review'); }; d.querySelector('#re').onclick = () => { d.close(); r === 'w' && nxt ? again(nxt.id, g.me) : again(bot.id, g.me === 'w' ? 'b' : 'w'); }; }, 700);
  }
  $('#prev').onclick = () => jump((view ?? g.moves.length) - 1); $('#fwd').onclick = () => jump(view + 1);
  $('#undo').onclick = () => { if (busy || over) return; do { c.undo(); g.moves.pop(); } while (g.moves.length && !mine()); g.grades.length = Math.min(g.grades.length, g.moves.length); store.set('game', g); view = null; known = null; turnNo++; stop(); sync(); talk(''); reply(); };
  $('#hint').onclick = async () => { if (over || !mine()) return; if (view !== null) jump(1e9); if (coached) return askCoach(); if (!known) { await study(); } if (known && my === screen && mine()) b.hint(known.best.slice(0, 2), known.best.slice(2, 4)); };
  $('#opt').onclick = () => {
    const tog = (k, l) => `<button class="row" data-t="${k}" role="switch" aria-checked="${store.get(k, true)}"><span><b>${l}</b></span><em>${store.get(k, true) ? t('An', 'On') : t('Aus', 'Off')}</em></button>`;
    const d = sheet(`<div><button class="row" id="flip"><span><b>${t('Brett drehen', 'Flip board')}</b></span>${icon('flip')}</button>${coached ? tog('coachTalk', t('Coach spricht von selbst', 'Coach speaks up')) : tog('rate', t('Meine Züge bewerten', 'Rate my moves')) + preRow()}${tog('sound', t('Töne', 'Sounds'))}<button class="row bad" id="resign"><span><b>${t('Aufgeben', 'Resign')}</b></span>${icon('flag')}</button></div>${btn('shut', t('Fertig', 'Done'))}`), q = s => d.querySelector(s);
    d.querySelectorAll('[data-t]').forEach(x => { x.onclick = () => { const v = !store.get(x.dataset.t, true); store.set(x.dataset.t, v); x.setAttribute('aria-checked', v); x.querySelector('em').textContent = v ? t('An', 'On') : t('Aus', 'Off'); }; });
    preWire(d, lock); q('#flip').onclick = () => { b.flip = !b.flip; d.close(); sync(); }; q('#shut').onclick = () => d.close();
    let sure = false; q('#resign').hidden = over; q('#resign').onclick = () => { if (!sure) { sure = true; q('#resign b').textContent = t('Wirklich aufgeben? Noch einmal tippen', 'Really resign? Tap again'); return; } d.close(); finish('l', t('Du hast aufgegeben', 'You resigned')); };
  };
  b.flip = g.me === 'b'; sync(); if (!g.moves.length) { b.intro(); sound('start', 200); } if (coached) bub(g.moves.length ? t('Weiter geht es.', 'On we go.') : auto() ? t('Ich passe auf und melde mich, wenn etwas wichtig ist.', 'I will keep watch and speak up when something matters.') : t('Tippe unten auf „Coach“, wenn du Hilfe möchtest.', 'Tap “Coach” below when you want help.')); talk(g.moves.length || coached ? '' : `${bot.name}: ${t(`„${esc(bot.hi[0])}“`, `“${esc(bot.hi[1])}”`)}`); reply();
}
/** Deutsche Buchstaben für die Figuren: Nf3 wird Sf3. */
const local = san => lang() === 'de' ? san.replace(/[NBRQKP]/g, x => ({ P: 'B', N: 'S', B: 'L', R: 'T', Q: 'D', K: 'K' })[x]) : san;

/* ---------- 1v1 gegen Freunde ---------- */
const KIND = { bullet: ['Bullet', 'Bullet'], blitz: ['Blitz', 'Blitz'], rapid: ['Schnellschach', 'Rapid'], daily: ['Tagespartie', 'Daily'] };
const dayText = n => n === 1 ? t('1 Tag', '1 day') : t(`${n} Tage`, `${n} days`);
/** Restzeit in Worten: ab zwei Tagen nur Tage, darunter genauer. */
const leftText = ms => { const h = Math.max(0, ms) / 36e5; return h >= 48 ? dayText(h / 24 | 0) : h >= 24 ? dayText(1) + (h >= 25 ? ` ${h - 24 | 0} ${t('Std.', 'h')}` : '') : h >= 1 ? `${h | 0} ${t('Std.', 'h')}` : `${Math.max(1, h * 60 | 0)} ${t('Min.', 'min')}`; };
const span = s => { const m = s / 60 | 0, r = s % 60; return [m && (m === 1 ? t('1 Minute', '1 minute') : t(`${m} Minuten`, `${m} minutes`)), r && (r === 1 ? t('1 Sekunde', '1 second') : t(`${r} Sekunden`, `${r} seconds`))].filter(Boolean).join(t(' und ', ' and ')); };
const timeText = (s, i) => s >= D.DAY ? dayText(s / D.DAY) : (s % 60 ? s < 60 ? `${s} s` : `${s / 60 | 0}:${String(s % 60).padStart(2, '0')}` : i ? s / 60 : `${s / 60} min`) + (i ? ` + ${i}` : '');
const timeLong = (s, i) => s >= D.DAY ? t(`Tagespartie: ${dayText(s / D.DAY)} für jeden Zug`, `Daily: ${dayText(s / D.DAY)} for each move`) : `${t(...KIND[D.kind(s, i)])}: ${span(s)}${i ? t(`, dazu ${span(i)} pro Zug`, `, plus ${span(i)} per move`) : t(' für jeden', ' each')}`;
const catName = k => KIND[k] ? t(...KIND[k]) : KINDS[k]?.name() || '';
const helpBtn = k => DEMOS[k] ? `<button type="button" class="qm" data-demo="${k}" aria-label="${t(`${KINDS[k].name()}: So gewinnst du`, `${KINDS[k].name()}: how to win`)}">?</button>` : '';
const demos = (el = app) => $$('[data-demo]', el).forEach(x => { x.onclick = e => { e.preventDefault(); e.stopPropagation(); demo(x.dataset.demo); }; });
/** Spielt eine kurze Partie vor, die zeigt, wie man in dieser Spielart gewinnt. */
function demo(k) {
  const x = DEMOS[k], say = x.say(), d = sheet(`<h2>${KINDS[k].name()}</h2><div class="demo"></div>${k === 'zh' ? '<div class="bagline"></div>' : ''}<p class="cap2" aria-live="polite"></p><div class="pair">${btn('dagain', t('Noch einmal', 'Play again'), 'alt')}${btn('dok', t('Verstanden', 'Got it'))}</div>`), b = new Board(d.querySelector('.demo')), p = d.querySelector('.cap2'); let run = 0;
  const tell = s => { if (s) p.textContent = s; const v = d.querySelector('.bagline'); if (v) { const h = [...b.chess.bag('w')].map(c => piece(c.toLowerCase(), true)).join(''); if (v.innerHTML !== h) v.innerHTML = h; } }; if (k === 'hill') b.el.classList.add('hill');
  async function play() {
    const my = ++run, on = () => my === run && d.isConnected; b.fog = k === 'fog' ? 'w' : null; b.set(new Variant(k, 518, x.fen), !!x.flip); tell(say[0]); d.dataset.demo = 'run'; await wait(2600);
    for (const [i, u] of x.moves.entries()) { if (!on()) return; const m = b.play(u), last = i === x.moves.length - 1; moveSound(m); tell(say[i + 1]); if (last) break; await wait(say[i + 1] ? 2600 : 1100); }
    if (!on()) return; const u = x.moves.at(-1); b.badge(u.slice(2, 4), '#3DBE6B', '✓'); sound('good', 250); d.dataset.demo = 'end';
  }
  d.querySelector('#dagain').onclick = play; d.querySelector('#dok').onclick = () => d.close(); play();
}
const friendName = n => n || t('Freund', 'Friend');
const duelOops = k => ({ gone: t('Diese Einladung gibt es nicht mehr.', 'This invitation no longer exists.'), full: t('Bei dieser Partie spielt schon jemand mit.', 'Someone has already joined this game.'), busy: t('Gerade starten zu viele Partien. Versuch es in einer Minute noch einmal.', 'Too many games are starting right now. Try again in a minute.'), offline: t('Keine Verbindung. Prüfe dein Internet.', 'No connection. Check your internet.'), update: t('Für diese Spielart brauchst du die neueste Version von Pawn Up.', 'You need the latest version of Pawn Up for this variant.'), setup: t('1v1 ist gerade noch nicht verfügbar.', '1v1 is not available yet.') })[k] || t('Das hat nicht geklappt. Versuch es noch einmal.', 'That did not work. Please try again.');
/** Merkt sich eine neue Partie und liefert die Seite dazu. */
const keepDuel = s => { if (s.secs >= D.DAY) { D.note({ id: s.id, key: s.key, foe: s.foe, over: false }); D.track(s, true); return 'duel-' + D.short(s.id); } const old = store.get('duel', null); if (old?.id && !old.over) D.drop(old); store.set('duel', { id: s.id, key: s.key, code: s.code, foe: s.foe, over: false }); return 'duel'; };
const nameField = () => `<label for="dn">${t('Dein Name', 'Your name')}</label><input class="field" id="dn" maxlength="16" autocomplete="off" autocapitalize="words" enterkeyhint="done" placeholder="${t('So sieht dich dein Freund', 'What your friend will see')}" value="${esc(store.get('duelname', ''))}">`;
const readName = () => { const n = $('#dn').value.trim(); store.set('duelname', n); return n; };
function friend() {
  if (!A.enabled) return go('bots'); const my = screen, on = store.get('duel', null); let [secs, inc] = [store.get('dueltempo', null)].flat(), c = store.get('duelcolor', '?'), kd = kindOf(store.get('duelkind', 'std')) || 'std'; if (!D.fits(secs, inc)) [secs, inc] = [600, 0]; let own = !Object.values(D.TIMES).flat().some(x => x[0] === secs && x[1] === inc);
  app.innerHTML = top(t('Gegen Freunde', 'Play a friend'), 'bots') + `<div id="dg">${on && !on.over ? `<div class="list" style="padding-bottom:0">${row('duel', pic('friend'), on.foe ? t(`Partie gegen ${esc(on.foe)}`, `Game against ${esc(on.foe)}`) : t('Deine offene Partie', 'Your open game'), t('Weiterspielen', 'Continue'))}</div>` : ''}<div id="dl"></div></div><form class="set" id="mk">${nameField()}
  <span class="lab">${t('Spielart', 'Variant')}</span><div class="tms two" role="group" aria-label="${t('Spielart', 'Variant')}">${['std', '960', 'hill', 'check3', 'zh', 'fog', 'duck', 'atomic', 'anti', 'horde'].map(k => `<div class="kd"><button type="button" data-k="${k}">${KINDS[k].name()}</button>${helpBtn(k)}</div>`).join('')}</div><p class="soft small" id="kr" aria-live="polite"></p>
  <span class="lab">${t('Bedenkzeit für jeden', 'Time for each player')}</span><div class="tempo">${Object.entries(D.TIMES).map(([k, l]) => `<p class="soft small">${t(...KIND[k])}</p><div class="tms" role="group" aria-label="${t(...KIND[k])}">${l.map(x => `<button type="button" data-z="${x}">${timeText(...x)}</button>`).join('')}</div>`).join('')}<div class="tms one"><button type="button" data-z="own">${t('Eigene Zeit', 'Custom time')}</button></div></div>
  <div class="own" id="own">${[['om', t('Minuten', 'Minutes'), 180], ['os', t('Sekunden', 'Seconds'), 59], ['oi', t('Plus pro Zug (s)', 'Plus per move (s)'), 180]].map(x => `<label>${x[1]}<input class="field" id="${x[0]}" type="text" inputmode="numeric" maxlength="3" data-max="${x[2]}" autocomplete="off"></label>`).join('')}</div><p class="soft small" id="ti" aria-live="polite"></p>
  <span class="lab">${t('Deine Farbe', 'Your colour')}</span><div class="seg" role="group" aria-label="${t('Deine Farbe', 'Your colour')}">${[['w', 'Weiß', 'White'], ['?', 'Zufall', 'Random'], ['b', 'Schwarz', 'Black']].map(x => `<button type="button" data-c="${x[0]}">${t(x[1], x[2])}</button>`).join('')}</div>
  <span class="lab">${t('Wertung (Elo)', 'Rating (Elo)')}</span><div class="seg" role="group" aria-label="${t('Wertung', 'Rating')}">${[['1', 'Mit Wertung', 'Rated'], ['0', 'Ohne Wertung', 'Unrated']].map(x => `<button type="button" data-r="${x[0]}">${t(x[1], x[2])}</button>`).join('')}</div><p class="soft small" id="ri" aria-live="polite"></p>
  ${btn('inv', t('Freund einladen', 'Invite a friend'))}</form>
  <form class="set" id="jn"><h3>${t('Code bekommen?', 'Got a code?')}</h3><input class="field code" id="jc" aria-label="Code" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="60" placeholder="ABC234">${btn('jo', t('Beitreten', 'Join'), 'alt')}<p class="bad" id="err" aria-live="polite"></p><p class="soft small">${t('Ihr braucht beide kein Konto.', 'Neither of you needs an account.')} <a href="#privacy">${t('Datenschutz', 'Privacy')}</a></p><div id="es" hidden><h3>${t('Deine Wertungen', 'Your ratings')}</h3><div class="elos"></div></div></form>`;
  let rated = store.get('duelrated', true), mine = store.get('elos', {}); const table = () => { const l = [...Object.keys(KIND), ...Object.keys(KINDS)].filter(k => mine[k]); $('#es').hidden = !l.length; $('#es .elos').innerHTML = l.map(k => `<div><span>${catName(k)}<small>${mine[k].games === 1 ? t('1 Partie', '1 game') : t(`${mine[k].games} Partien`, `${mine[k].games} games`)}, ${t('Bestwert', 'best')} ${mine[k].best}</small></span><b class="num">${mine[k].elo}</b></div>`).join(''); };
  if (store.get('player', null)) D.elos().then(e => { store.set('elos', mine = e); if (my === screen) { table(); show(); } }, () => {}); table();
  const show = () => { $$('[data-r]').forEach(x => x.setAttribute('aria-pressed', x.dataset.r === (rated ? '1' : '0'))); { const k = D.fits(secs, inc) && D.cat(secs, inc, kd), e = k && mine[k]; $('#ri').textContent = !rated ? t('An euren Wertungen ändert sich nichts.', 'Your ratings will not change.') : !k ? '' : e ? t(`Deine Wertung in ${catName(k)}: ${e.elo}`, `Your ${catName(k)} rating: ${e.elo}`) : t(`${catName(k)}: Jeder startet mit ${D.START}. Am Anfang springt die Wertung stark, später weniger.`, `${catName(k)}: Everyone starts at ${D.START}. Ratings move a lot at first and settle later.`); } $$('[data-z]').forEach(x => x.setAttribute('aria-pressed', x.dataset.z === (own ? 'own' : `${secs},${inc}`))); $('#own').hidden = !own; $$('[data-k]').forEach(x => x.setAttribute('aria-pressed', x.dataset.k === kd)); $('#kr').textContent = KINDS[kd].rule(); $$('[data-c]').forEach(x => x.setAttribute('aria-pressed', x.dataset.c === c)); const good = D.fits(secs, inc); $('#ti').textContent = good ? timeLong(secs, inc) : t('Möglich sind 10 Sekunden bis 180 Minuten und höchstens 180 Sekunden pro Zug.', 'You can choose 10 seconds to 180 minutes and at most 180 seconds per move.'); $('#ti').classList.toggle('bad', !good); $('#inv').disabled = !good; if (good) store.set('dueltempo', [secs, inc]); };
  const fill = () => { $('#om').value = secs / 60 | 0; $('#os').value = secs % 60; $('#oi').value = inc; }, read = id => { const e = $(id), n = +e.value; return /^\d*$/.test(e.value) && n <= +e.dataset.max ? n : NaN; }; if (own) fill();
  $$('#own input').forEach(x => { x.oninput = () => { secs = read('#om') * 60 + read('#os'); inc = read('#oi'); show(); }; x.onfocus = () => x.select(); });
  $$('[data-z]').forEach(x => { x.onclick = () => { own = x.dataset.z === 'own'; if (own) { if (!D.fits(secs, inc) || secs >= D.DAY) [secs, inc] = [600, 0]; fill(); } else [secs, inc] = x.dataset.z.split(',').map(Number); show(); if (own) $('#own').scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }; }); $$('[data-c]').forEach(x => { x.onclick = () => { store.set('duelcolor', c = x.dataset.c); show(); }; }); $$('[data-k]').forEach(x => { x.onclick = () => { store.set('duelkind', kd = x.dataset.k); show(); }; }); $$('[data-r]').forEach(x => { x.onclick = () => { store.set('duelrated', rated = x.dataset.r === '1'); show(); }; }); show(); links(); demos(); paintTurns(); freshTurns();
  $('#mk').onsubmit = async e => { e.preventDefault(); const b = $('#inv'); if (b.disabled) return; b.disabled = true; try { const s = await D.create(readName(), secs, inc, c, kd, rated); if (my !== screen) return D.drop(s); go(keepDuel(s)); } catch (x) { if (my !== screen) return; b.disabled = false; toast(duelOops(D.trouble(x))); } };
  $('#jn').onsubmit = e => { e.preventDefault(); readName(); const k = D.codeOf($('#jc').value.trim()); if (k) go('join-' + k); else $('#err').textContent = t('Der Code hat sechs Zeichen.', 'The code has six characters.'); };
}
/* ---------- Tagespartien ---------- */
/** Kleines Brett mit dem aktuellen Stand. Im Nebel bleibt es verdeckt. */
function tiny(d) {
  if (!d.moves || d.variant === 'fog' && d.state !== 'over') return pic('friend'); let c; try { c = d.variant && d.variant !== 'std' ? new Variant(d.variant, d.pos) : new Chess(); d.moves.forEach(u => c.move(parse(u))); } catch { return pic('friend'); }
  const r = c.board().flat(); if (d.me === 'b') r.reverse(); return `<span class="tiny" aria-hidden="true">${r.map(p => `<i>${!p ? '' : p.type === 'd' ? '<b></b>' : piece(p.type, p.color === 'w')}</i>`).join('')}</span>`;
}
const turnText = d => {
  const left = d.till ? leftText(d.till - Date.now()) : '';
  return (d.variant && d.variant !== 'std' ? KINDS[d.variant].name() + ', ' : '') + (d.again ? t('möchte Revanche', 'wants a rematch') : d.state === 'over' ? t('beendet, Ergebnis ansehen', 'finished, see result') : d.state === 'open' ? t(`wartet, Code ${d.code}`, `waiting, code ${d.code}`) : d.mine ? `<b class="my">${t('Du bist dran', 'Your turn')}</b>${t(`, noch ${left}`, `, ${left} left`)}` : left ? t(`${esc(friendName(d.foe))} ist dran, noch ${left}`, `${esc(friendName(d.foe))} to move, ${left} left`) : t('Weiterspielen', 'Continue'));
};
const turnRow = d => row('duel-' + D.short(d.id), tiny(d), d.state === 'open' ? t('Offene Einladung', 'Open invitation') : t(`Partie gegen ${esc(friendName(d.foe))}`, `Game against ${esc(friendName(d.foe))}`), turnText(d));
/** Zeigt den bekannten Stand der Tagespartien: Zahl in der Leiste, Liste unter „Gegen Freunde“, eigene Züge unter „Heute“. */
function paintTurns() {
  if (!A.enabled) return; const l = D.current(), n = l.filter(d => d.mine).length, a = $('#nav [href="#bots"]'); if (a) { a.querySelector('.dot')?.remove(); if (n) a.insertAdjacentHTML('beforeend', `<span class="dot" role="status" aria-label="${n === 1 ? t('Du bist in einer Partie dran', 'Your turn in one game') : t(`Du bist in ${n} Partien dran`, `Your turn in ${n} games`)}">${n}</span>`); }
  const fill = (e, html) => { if (!e || e.was === html) return; e.innerHTML = e.was = html; links(); };
  fill($('#dl'), l.length ? `<h3 class="sec">${t('Tagespartien', 'Daily games')}</h3><div class="list" style="padding-bottom:0">${l.map(turnRow).join('')}</div>` : ''); fill($('#dh'), l.filter(d => d.mine || d.state === 'over').slice(0, 3).map(turnRow).join(''));
}
const freshTurns = () => A.enabled && D.dailies().length ? D.refresh().then(paintTurns, () => {}) : Promise.resolve();
const onOff = v => v ? t('An', 'On') : t('Aus', 'Off');
const notifyRow = () => D.canNotify ? `<button class="row" id="noti" role="switch" aria-checked="${store.get('notify', false)}"><span><b>${t('Bescheid geben, wenn ich dran bin', 'Notify me when it is my turn')}</b></span><em>${onOff(store.get('notify', false))}</em></button>` : '';
const confRow = () => `<button class="row" id="conf" role="switch" aria-checked="${store.get('confirm', true)}"><span><b>${t('Züge vor dem Senden bestätigen', 'Confirm moves before sending')}</b></span><em>${onOff(store.get('confirm', true))}</em></button>`;
const dailyWire = d => { for (const [id, k, def] of [['#noti', 'notify', false], ['#conf', 'confirm', true]]) { const x = d.querySelector(id); if (x) x.onclick = () => { const v = !store.get(k, def); store.set(k, v); if (k === 'notify') D.watch(v); x.setAttribute('aria-checked', v); x.querySelector('em').textContent = onOff(v); }; } };
/** Fragt einmal, bei der ersten Tagespartie. */
function askNotify() {
  if (!D.canNotify || store.get('notify', null) !== null || $('dialog')) return; store.set('notify', false);
  const d = sheet(`<h2>${t('Bescheid geben?', 'Notify you?')}</h2><p class="soft">${t('Pawn Up kann dir eine Mitteilung schicken, wenn du am Zug bist. Sie kommt oft erst nach einer Weile, auf iPhone und iPad manchmal nach Stunden.', 'Pawn Up can send you a notification when it is your turn. It often takes a while, on iPhone and iPad sometimes hours.')}</p><div class="pair">${btn('nno', t('Nein', 'No'), 'alt')}${btn('nyes', t('Ja, bitte', 'Yes, please'))}</div>`);
  d.querySelector('#nno').onclick = () => d.close(); d.querySelector('#nyes').onclick = () => { d.close(); store.set('notify', true); D.watch(true); };
}
/** Premoves: schon ziehen, während der andere noch überlegt. */
const preText = b => b.queue.length === 1 ? t('Zug vorgemerkt. Zum Löschen auf ein leeres Feld tippen.', 'Move queued. Tap an empty square to cancel.') : t(`${b.queue.length} Züge vorgemerkt. Zum Löschen auf ein leeres Feld tippen.`, `${b.queue.length} moves queued. Tap an empty square to cancel.`);
const preRow = () => `<button class="row" id="pre" role="switch" aria-checked="${store.get('premove', true)}"><span><b>${t('Vorausziehen (Premoves)', 'Premoves')}</b></span><em>${store.get('premove', true) ? t('An', 'On') : t('Aus', 'Off')}</em></button>`;
const preWire = (d, lock) => { const x = d.querySelector('#pre'); if (x) x.onclick = () => { const v = !store.get('premove', true); store.set('premove', v); x.setAttribute('aria-checked', v); x.querySelector('em').textContent = v ? t('An', 'On') : t('Aus', 'Off'); lock(); }; };
/** Einladung annehmen, über den Link oder nach dem Eintippen des Codes. */
async function join(arg) {
  const my = screen, code = D.codeOf(arg || ''), on = store.get('duel', null); if (!A.enabled || !code) return go('friend'); if (on?.code === code && !on.over) return location.replace('#duel'); { const d = D.current().find(x => x.code === code && x.state === 'open'); if (d) return location.replace('#duel-' + D.short(d.id)); }
  const page = html => { app.innerHTML = top(t('Einladung', 'Invitation'), 'friend') + `<div class="acct"><span class="who">${icon('users')}</span>${html}</div>`; };
  const fail = k => { page(`<h2>${duelOops(k)}</h2>${k === 'offline' || k === 'error' ? btn('re', t('Noch einmal versuchen', 'Try again')) : btn('re', t('Selbst einladen', 'Invite someone'))}`); $('#re').onclick = () => k === 'offline' || k === 'error' ? draw() : go('friend'); };
  page(`<h2>${t('Einladung wird geöffnet …', 'Opening invitation …')}</h2>`); let s; try { s = await D.peek(code); } catch (e) { if (my === screen) fail(D.trouble(e)); return; } if (my !== screen) return;
  page(`<h2>${s.foe ? t(`${esc(s.foe)} fordert dich heraus`, `${esc(s.foe)} challenges you`) : t('Du wirst herausgefordert', 'You are challenged')}</h2>${s.variant && s.variant !== 'std' && kindOf(s.variant) ? `<p><b>${KINDS[s.variant].name()}</b> ${helpBtn(s.variant)}<br>${KINDS[s.variant].rule()}</p>` : ''}<p class="soft">${timeLong(s.secs, s.inc)}. ${s.me === 'w' ? t('Du spielst Weiß.', 'You play White.') : t('Du spielst Schwarz.', 'You play Black.')} ${s.rated ? t(`Mit Wertung, ${esc(friendName(s.foe))} hat ${s.foe_elo} in ${catName(D.cat(s.secs, s.inc, s.variant))}.`, `Rated, ${esc(friendName(s.foe))} has ${s.foe_elo} in ${catName(D.cat(s.secs, s.inc, s.variant))}.`) : t('Ohne Wertung.', 'Unrated.')}</p><form id="ac">${nameField()}${btn('yes', t('Annehmen und spielen', 'Accept and play'))}${!SHELL && (IOS || /Android/.test(navigator.userAgent)) ? `<a class="btn alt" href="de.pawnup.app://join?c=${code}">${t('In der App öffnen', 'Open in the app')}</a>` : ''}</form><p class="soft small">${t('Du brauchst kein Konto.', 'You do not need an account.')} <a href="#privacy">${t('Datenschutz', 'Privacy')}</a></p>`);
  demos(); $('#ac').onsubmit = async e => { e.preventDefault(); const b = $('#yes'); if (b.disabled) return; b.disabled = true; try { const d = await D.join(code, readName()); const h = keepDuel(d); if (my === screen) location.replace('#' + h); } catch (x) { if (my !== screen) return; const k = D.trouble(x); if (k === 'offline' || k === 'error') { b.disabled = false; toast(duelOops(k)); } else fail(k); } };
}
async function share(code) {
  const link = D.LINK + code, text = t('Spiel Schach gegen mich auf Pawn Up:', 'Play chess with me on Pawn Up:'); if (SHELL?.share) return SHELL.share(`${text} ${link}`);
  if (navigator.share && matchMedia('(pointer: coarse)').matches) { try { await navigator.share({ text, url: link }); return; } catch (e) { if (e.name === 'AbortError') return; } } copy(link);
}
function copy(s) {
  const good = () => toast(t('Kopiert', 'Copied')), old = () => { const a = document.createElement('textarea'); a.value = s; a.style.cssText = 'position:fixed;opacity:0;user-select:text;-webkit-user-select:text'; document.body.append(a); a.select(); const ok = document.execCommand('copy'); a.remove(); if (ok) good(); };
  if (navigator.clipboard?.writeText) navigator.clipboard.writeText(s).then(good, old); else old();
}
function duel(arg) {
  const my = screen, daily = !!arg, me = daily ? D.find(arg) : store.get('duel', null), keep = () => daily ? D.note(me) : store.set('duel', me); if (!A.enabled || !me?.id) return go('friend');
  let s = null, wire = null, tick = 0, quit = false; cleanup = () => { quit = true; wire?.close(); clearInterval(tick); };
  let play = null, wait0 = false;
  const next = id => { if (daily) { D.note({ id, key: me.key, foe: s?.foe, over: false }); if (me.over) D.dropDaily(me.id); return location.replace('#duel-' + D.short(id)); } store.set('duel', { id, key: me.key, foe: s?.foe, over: false }); draw(); };
  const lost = () => { if (daily) D.dropDaily(me.id); else store.set('duel', { ...me, over: true }); app.innerHTML = top(t('Gegen Freunde', 'Play a friend'), 'friend') + `<div class="acct"><span class="who">${icon('users')}</span><h2>${t('Diese Partie gibt es nicht mehr.', 'This game no longer exists.')}</h2>${btn('re', t('Neue Einladung', 'New invitation'))}</div>`; $('#re').onclick = () => go('friend'); wire.close(); };
  function waiting() {
    if (wait0) return; wait0 = true;
    app.innerHTML = top(t('Einladung', 'Invitation'), 'friend') + `<div class="acct"><span class="who pulse">${icon('users')}</span><h2>${t('Warte auf deinen Freund', 'Waiting for your friend')}</h2><p class="soft">${t('Schick den Link oder nenn diesen Code. Die Partie startet, sobald jemand beitritt.', 'Send the link or tell them this code. The game starts as soon as someone joins.')}${daily ? '<br>' + t('Du musst hier nicht warten. Die Partie steht unter „Gegen Freunde“.', 'You do not have to wait here. The game is listed under “Play a friend”.') : ''}</p><button class="bigcode" id="cc" aria-label="${t('Code kopieren', 'Copy code')} ${s.code.split('').join(' ')}">${s.code}</button>${btn('sh', icon('share') + t('Link teilen', 'Share link'))}<button class="link" id="cl">${t('Link kopieren', 'Copy link')}</button><button class="link soft" id="ab">${t('Einladung zurückziehen', 'Cancel invitation')}</button></div>`;
    $('#cc').onclick = () => copy(s.code); $('#sh').onclick = () => share(s.code); $('#cl').onclick = () => copy(D.LINK + s.code); $('#ab').onclick = async () => { try { await wire.act('abort'); } catch { return toast(duelOops('offline')); } if (quit) return; if (daily) D.dropDaily(me.id); else store.set('duel', null); go('friend'); };
  }
  wire = D.live(me, (n, err) => {
    if (quit || my !== screen) return; if (err === 'gone') return lost(); if (err) { if (!s) toast(duelOops(err)); play?.offline(true); return; }
    if (s && n.rev < s.rev) return; const was = s; s = n; if (daily) D.track(n, true); if ((me.foe ?? null) !== n.foe) { me.foe = n.foe; keep(); } if (n.next) return next(n.next); if (n.state === 'open') return waiting();
    if (!play) { play = duelBoard(s, me, wire, () => quit || my !== screen, keep); if (daily) askNotify(); tick = setInterval(play.tick, 100); if (was) sound('streak'); } else play.take(n);
  });
  app.innerHTML = top(t('Gegen Freunde', 'Play a friend'), 'friend') + `<div class="acct"><span class="who">${icon('users')}</span><h2>${t('Partie wird geladen …', 'Loading game …')}</h2></div>`;
}
/** Das Brett einer laufenden Partie. s ist immer der letzte Stand vom Server. */
function duelBoard(s, me, wire, gone, keep) {
  const DAILY = s.secs >= D.DAY, full = s.secs * 1000, started = n => DAILY || n >= 2; let held = null; // held: gezogen, aber noch nicht abgeschickt
  const V = s.variant && s.variant !== 'std' ? s.variant : '', zh = V === 'zh', fog = V === 'fog', start = () => V ? new Variant(V, s.pos) : new Chess().fen(), mineC = s.me, foeC = mineC === 'w' ? 'b' : 'w'; let moves = [], view = null, over = false, sending = null, clock = null, flagged = 0, off = false, broken = false, box = null;
  const foe = () => friendName(s.foe);
  app.innerHTML = `<div class="pl"><a class="icb" style="margin-left:-10px;margin-right:-8px" href="#friend" aria-label="${t('Zurück', 'Back')}">${icon('back')}</a>${pic('friend')}<span><b id="fn"></b><small class="elo num" id="eB"></small><span class="cap" id="capB"></span></span><span class="ck" id="ckB" role="timer"></span></div><div id="board"></div>
  <div class="pl"><span><b>${t('Du', 'You')}</b><small class="elo num" id="eM"></small><span class="cap" id="capM"></span></span><span class="ck" id="ckM" role="timer"></span></div>${zh ? `<div class="pocket" id="pk" role="group" aria-label="${t('Dein Vorrat', 'Your pieces')}"></div>` : ''}<div class="moves" id="mv"></div><div class="talk" id="talk" aria-live="polite"></div>
  <div class="tools">${tool('opt', 'more', t('Optionen', 'Options'))}${tool('rem', 'half', t('Remis', 'Draw'))}${tool('res', 'flag', t('Aufgeben', 'Resign'))}${tool('prev', 'left', t('Zurück', 'Back'))}${tool('fwd', 'chev', t('Vor', 'Forward'))}</div>`;
  const b = new Board($('#board'), { onMove, onPre: () => { if (!over) tell(); } }), c = V ? new Variant(V, s.pos) : new Chess(); b.flip = mineC === 'b'; if (V === 'hill') b.el.classList.add('hill'); if (zh) pocket(); if (fog) b.fog = mineC; let pend = null;
  const turn = () => c.turn(), my = () => turn() === mineC, lock = () => { const shut = over || broken || held || view !== null; if (shut) b.cancel(); b.mode(shut || !my(), !shut && !my() && !DAILY && V !== 'duck' && store.get('premove', true) ? mineC : null); };
  const redraw = () => { pend = held = null; b.show(...replayTo(V ? new Variant(V, s.pos) : new Chess(), moves.slice(0, view ?? undefined))); lock(); info(); };
  const setClock = (w, k, run) => { clock = { w, b: k, run, at: Date.now() }; }, left = x => Math.max(0, clock[x] - (clock.run === x ? Date.now() - clock.at : 0));
  /** Vorrat im Crazyhouse: antippen und dann ein Feld wählen, oder gleich aufs Brett ziehen. */
  function pocket() {
    const names = { q: t('Dame', 'Queen'), r: t('Turm', 'Rook'), b: t('Läufer', 'Bishop'), n: t('Springer', 'Knight'), p: t('Bauer', 'Pawn') }, el = $('#pk'); let key = '', hand = null;
    b.onMark = () => {
      const n = [...'qrbnp'].map(p => b.stock(mineC, p)), foeBag = b.chess.bag?.(foeC) || '', off = b.locked && !b.ahead, k = [n, foeBag, b.sel, off].join('|'); if (k === key || !el.isConnected) return; key = k;
      if (!el.children.length) el.innerHTML = [...'qrbnp'].map(p => `<button data-p="${p}">${piece(p, mineC === 'w')}<i></i></button>`).join('');
      [...el.children].forEach((x, i) => { const p = x.dataset.p, had = +x.lastChild.textContent || 0; x.lastChild.textContent = n[i] > 0 ? n[i] : ''; x.classList.toggle('none', n[i] < 1); x.setAttribute('aria-disabled', n[i] < 1 || off); x.setAttribute('aria-label', `${names[p]}: ${Math.max(0, n[i])}`); x.setAttribute('aria-pressed', b.sel === p.toUpperCase() + '@'); if (n[i] > had && !matchMedia('(prefers-reduced-motion: reduce)').matches) x.firstChild.animate([{ transform: 'scale(.4)' }, { transform: 'scale(1.2)', offset: .6 }, { transform: 'none' }], { duration: 320, easing: 'ease-out' }); });
      $('#capB').innerHTML = [...new Set(foeBag)].map(p => { const k = foeBag.split(p).length - 1; return `<span class="${foeC}">${glyph(p)}</span>${k > 1 ? `<span class="x">${k}</span>` : ''}`; }).join(''); $('#capB').setAttribute('aria-label', [...new Set(foeBag)].map(p => `${names[p]}: ${foeBag.split(p).length - 1}`).join(', '));
    };
    const end = () => { hand?.g?.remove(); hand = null; };
    el.onpointerdown = e => { const x = e.target.closest('button'); if (!x || hand && hand.id !== e.pointerId) return; const p = x.dataset.p, was = b.sel === p.toUpperCase() + '@'; end(); if (!b.hold(p)) return; hand = { p, was, id: e.pointerId, x: e.clientX, y: e.clientY, g: null }; try { el.setPointerCapture(e.pointerId); } catch { /* Zeiger schon weg */ } };
    el.onpointermove = e => { if (!hand || hand.id !== e.pointerId) return; const q = b.el.getBoundingClientRect().width / 8; if (!hand.g && Math.hypot(e.clientX - hand.x, e.clientY - hand.y) > q / 5) { const g = hand.g = document.createElement('div'); g.className = 'ghost'; g.style.cssText = `width:${q}px;height:${q}px`; g.innerHTML = piece(hand.p, mineC === 'w'); document.body.append(g); } if (hand.g) hand.g.style.transform = `translate(${e.clientX - q / 2}px,${e.clientY - q * (e.pointerType === 'mouse' ? .5 : .95)}px) scale(${e.pointerType === 'mouse' ? 1.1 : 1.5})`; };
    el.onpointerup = e => { if (!hand || hand.id !== e.pointerId) return; const { g, was, p } = hand, from = p.toUpperCase() + '@'; end(); if (g) { const z = b.at(e); if (b.sel === from && !(z && b.try(from, z))) b.hold(null); } else if (was) b.hold(null); }; el.onpointercancel = () => { end(); b.hold(null); };
    el.onclick = e => { const x = e.target.closest('button'); if (x && !e.detail) b.hold(b.sel === x.dataset.p.toUpperCase() + '@' ? null : x.dataset.p); }; // Tastatur
  }
  function info() {
    const h = c.history({ verbose: true }), at = view ?? h.length; if (!zh) material(b, h.slice(0, at), mineC, '#capM', '#capB');
    if (fog && !over) $$('.cap .n').forEach(x => x.remove()); // sonst verrät der Vorsprung eine Umwandlung
    if (V === 'check3') for (const [el, x] of [['#capM', mineC], ['#capB', foeC]]) $(el).insertAdjacentHTML('afterbegin', `<span class="chks" role="img" aria-label="${t(`${b.chess.checks(x)} von 3 Schachs`, `${b.chess.checks(x)} of 3 checks`)}">${[1, 2, 3].map(i => `<i class="${b.chess.checks(x) >= i ? 'on' : ''}"></i>`).join('')}</span>`); $('#fn').textContent = foe(); if (s.rated) for (const [el, e, g] of [['#eM', s.elo, s.gain], ['#eB', s.foe_elo, s.foe_gain]]) $(el).textContent = e === null ? '' : e + (g || 0);
    $('#mv').innerHTML = h.length ? h.map((m, i) => `${i % 2 ? '' : `<span>${(i >> 1) + 1}.</span>`}<button data-i="${i + 1}" ${at === i + 1 ? 'aria-current="true"' : ''}>${fog && !over && m.color === foeC ? '?' : local(m.san)}</button>`).join('') : `<span>${V ? KINDS[V].name() + ': ' : ''}${t('Noch keine Züge', 'No moves yet')}</span>`;
    const cur = $('#mv [aria-current]'); if (cur) centre($('#mv'), cur); $$('[data-i]').forEach(x => { x.onclick = () => jump(+x.dataset.i); });
    if ($('#rem')) { $('#prev').disabled = !at; $('#fwd').disabled = view === null; $('#rem').disabled = over || moves.length < 2; $('#res').disabled = over; $('#res').lastChild.textContent = moves.length < 2 ? t('Abbrechen', 'Cancel') : t('Aufgeben', 'Resign'); } tell(); tick();
  }
  let said = '';
  /** Eine Zeile unter der Zugliste: wer dran ist, Remisangebote, Verbindung. */
  function tell() {
    if (over) return; const offer = s.draw === foeC, text = broken ? t('Diese Partie enthält einen ungültigen Zug.', 'This game contains an illegal move.') : off ? t('Keine Verbindung. Deine Züge werden gleich nachgeschickt.', 'No connection. Your moves will be sent shortly.') : offer ? t(`${esc(foe())} bietet Remis an.`, `${esc(foe())} offers a draw.`) : view !== null ? t('Rückblick', 'Review') : held ? t('Zug so spielen?', 'Play this move?') : pend ? t('Setz jetzt die Ente auf ein freies Feld.', 'Now put the duck on an empty square.') : b.queue.length && !my() ? preText(b) : !DAILY && s.away > 15 && !my() ? t(`${esc(foe())} ist gerade nicht verbunden.`, `${esc(foe())} is not connected right now.`) : my() ? c.inCheck() ? t('Schach! Du bist dran.', 'Check! Your turn.') : t('Du bist dran.', 'Your turn.') : s.draw === mineC ? t('Remis angeboten.', 'Draw offered.') : t(`${esc(foe())} ist dran.`, `${esc(foe())} to move.`);
    const rule = V && moves.length < 2 && !offer && !off && !broken ? KINDS[V].rule() + '<br>' : '', k = rule + text + offer + (held || ''); if (k === said) return; said = k; $('#talk').innerHTML = `<span>${rule}${text}</span>${offer && !off && !broken ? `<div class="pair" style="flex:none">${btn('dn0', t('Nein', 'No'), 'alt')}${btn('dy', t('Annehmen', 'Accept'))}</div>` : held ? `<div class="pair" style="flex:none">${btn('hno', t('Zurück', 'Undo'), 'alt')}${btn('hyes', t('Senden', 'Send'))}</div>` : ''}`;
    if ($('#hyes')) { $('#hyes').onclick = () => { const u = held; held = null; commit(u, () => {}); }; $('#hno').onclick = redraw; }
    if ($('#dy')) { $('#dy').onclick = () => act('draw'); $('#dn0').onclick = () => act('nodraw'); }
  }
  function jump(n) { view = n >= moves.length ? null : Math.max(0, n); redraw(); }
  function put(u) { const m = c.move(parse(u)); if (c.wait) throw new Error('Ente fehlt'); moves.push(u); return m; }
  const endOf = () => V ? c.end() : !c.isGameOver() ? null : c.isCheckmate() ? 'mate' : c.isStalemate() ? 'stale' : c.isThreefoldRepetition() ? 'three' : c.isInsufficientMaterial() ? 'material' : 'fifty';
  const hear = m => { if (fog && !over && m.color === foeC) playLanding(m.captured ? 'capture' : 'move'); else moveSound(m); };
  function onMove(u) {
    if (sending || over || pend || held) return; const sure = DAILY && store.get('confirm', true), hold = u => { held = u; lock(); tell(); }; if (V !== 'duck') { if (!sure) return commit(u, m => { b.play(u); moveSound(m); }); moveSound(b.play(u)); return hold(u); }
    const m = b.play(u); moveSound(m); if (!b.chess.wait) return sure ? hold(u) : commit(u, () => {}); pend = u; b.spot(b.chess.ponds(), s => { pend = null; if (sure) { b.duck(s); sound('queen'); return hold(`${u}*${s}`); } commit(`${u}*${s}`, () => { b.duck(s); sound('queen'); }); }); tell();
  }
  function commit(u, show) {
    const n = moves.length, w = left('w'), k = left('b'), m = put(u), add = n >= 2 ? s.inc * 1000 : 0; show(m);
    setClock(DAILY ? full : w + (mineC === 'w' ? add : 0), DAILY ? full : k + (mineC === 'b' ? add : 0), started(moves.length) ? foeC : null); sending = { n, u, end: endOf() }; if (sending.end) clock.run = null; lock(); info(); push();
  }
  /** Wiederholt den Zug, bis der Server geantwortet hat. Doppelt zählt er dort nie. */
  async function push() {
    const it = sending; // Kommt die Antwort des Gegners schneller, ist inzwischen vielleicht schon ein Premove unterwegs.
    for (let d = 700; sending === it && !gone(); d = Math.min(4000, d * 1.5)) {
      let r; try { r = await wire.move(it.n, it.u, it.end); } catch (e) { if (gone()) return; if (D.trouble(e) === 'offline') offline(true); await wait(d); continue; }
      if (gone()) return; if (sending === it) sending = null; take(r); return;
    }
  }
  async function act(a) { let r; try { r = await wire.act(a); } catch { if (!gone()) toast(duelOops('offline')); return false; } if (!gone()) take(r); return true; }
  function offline(x) { if (off !== x) { off = x; if (!over) tell(); } }
  function take(n) {
    if (n.rev < s.rev) return; const asked = s.draw !== n.draw && n.draw === foeC, declined = s.draw === mineC && !n.draw && n.state === 'live' && !sending; offline(false); s = n; if (DAILY) D.track(n, true); if (n.next) return wire.pull();
    if (sending && n.moves.length <= sending.n && n.state === 'live') return; // eigener Zug ist noch unterwegs
    if (sending && n.moves.length > sending.n) sending = null;
    const same = moves.every((u, i) => u === n.moves[i]); let fresh = same ? n.moves.slice(moves.length) : null;
    if (!broken) try {
      if (!fresh) { c.reset(); moves = []; view = null; n.moves.forEach(put); redraw(); }
      else if (fresh.length) { const back = view !== null || fresh.length > 1; view = null; if (back) b.closePromo(); let m; if (back) { fresh.slice(0, -1).forEach(put); redraw(); } m = put(fresh.at(-1)); b.play(fresh.at(-1)); if (n.moves.length > 0 && !first) hear(m); }
    } catch { broken = true; }
    setClock(n.w, n.b, n.state === 'live' && started(n.moves.length) ? turn() : null); lock(); info();
    if (asked) sound('coach'); if (declined) toast(t(`${foe()} spielt weiter`, `${foe()} plays on`)); if (n.state === 'over') { if (!over) finish(); else again(); return; }
    if (my() && !sending && !broken && b.queue.length) { const u = b.next(); if (u) onMove(u); }
  }
  const mmss = ms => { const x = Math.ceil(ms / 1000), h = ms / 36e5; if (DAILY && h >= 1) return h >= 24 ? t(`${h / 24 | 0} T ${h % 24 | 0} Std`, `${h / 24 | 0}d ${h % 24 | 0}h`) : t(`${h | 0} Std ${h * 60 % 60 | 0} Min`, `${h | 0}h ${h * 60 % 60 | 0}m`); return ms < 20000 ? `0:${String(Math.floor(ms / 1000)).padStart(2, '0')}.${Math.floor(ms / 100) % 10}` : `${x >= 3600 ? `${x / 3600 | 0}:${String((x / 60 | 0) % 60).padStart(2, '0')}` : x / 60 | 0}:${String(x % 60).padStart(2, '0')}`; }, low = DAILY ? 4 * 36e5 : Math.min(20000, s.secs * 1000 / 6);
  function tick() {
    if (!clock || gone()) return; for (const [el, x] of [['#ckB', foeC], ['#ckM', mineC]]) { const e = $(el), ms = left(x), v = mmss(ms); if (!e) return; if (e.textContent !== v) e.textContent = v; e.className = `ck ${clock.run === x ? 'run' : ''} ${ms < low ? 'low' : ''}`; }
    if (!over && !broken && !sending && clock.run && left(clock.run) <= 0 && Date.now() - flagged > 1500) { flagged = Date.now(); const win = clock.run === 'w' ? 'b' : 'w', men = c.board().flat().filter(p => p && p.color === win && p.type !== 'k').map(p => p.type).join(''); wire.act((V ? !c.canWin(win) : ['', 'n', 'b'].includes(men)) ? 'lone' : 'flag').then(r => { if (!gone()) take(r); }, () => {}); }
  }
  const WHY = r => ({ king: r === 'w' ? t('Du hast den König geschlagen', 'You captured the king') : t(`${foe()} hat deinen König geschlagen`, `${foe()} captured your king`), boom: r === 'w' ? t(`Der König von ${foe()} ist explodiert`, `The king of ${foe()} blew up`) : t('Dein König ist explodiert', 'Your king blew up'), horde: t('Alle weißen Figuren sind geschlagen', 'All white pieces are captured'), empty: r === 'w' ? t('Du bist alle Figuren los', 'You lost all your pieces') : t(`${foe()} ist alle Figuren los`, `${foe()} lost all pieces`), stuck: r === 'w' ? t('Du kannst nicht mehr ziehen, das gewinnt hier', 'You have no moves left, which wins here') : t(`${foe()} kann nicht mehr ziehen und gewinnt damit`, `${foe()} has no moves left, which wins here`), hill: r === 'w' ? t('Dein König steht in der Mitte', 'Your king reached the centre') : t(`Der König von ${foe()} steht in der Mitte`, `The king of ${foe()} reached the centre`), checks: r === 'w' ? t('Du hast dreimal Schach gegeben', 'You gave check three times') : t(`${foe()} hat dreimal Schach gegeben`, `${foe()} gave check three times`), mate: t('Schachmatt', 'Checkmate'), stale: t('Patt', 'Stalemate'), three: t('Dreimal dieselbe Stellung', 'Same position three times'), material: t('Zu wenig Figuren zum Mattsetzen', 'Not enough pieces to give mate'), fifty: t('50 Züge ohne Schlagen oder Bauernzug', '50 moves without a capture or pawn move'), agree: t('Remis vereinbart', 'Draw agreed'), abort: t('Die Partie wurde abgebrochen', 'The game was cancelled'), lone: t('Zeit abgelaufen, aber zu wenig Figuren zum Mattsetzen', 'Time ran out, but not enough pieces to give mate'), resign: r === 'w' ? t(`${foe()} hat aufgegeben`, `${foe()} resigned`) : t('Du hast aufgegeben', 'You resigned'), flag: r === 'w' ? t(`Die Zeit von ${foe()} ist abgelaufen`, `${foe()} ran out of time`) : t('Deine Zeit ist abgelaufen', 'You ran out of time') })[s.why] || '';
  /** Beide müssen die Revanche wollen. Alle Knöpfe dafür zeigen denselben Stand. */
  function again() { const mine = s.again === mineC, theirs = s.again === foeC; $$('.rev').forEach(x => { x.disabled = mine; x.textContent = mine ? t(`Warte auf ${foe()} …`, `Waiting for ${foe()} …`) : theirs ? t('Revanche annehmen', 'Accept rematch') : t('Revanche', 'Rematch'); x.onclick = () => act('again'); }); if (theirs && !again.told) { again.told = true; sound('coach'); toast(t(`${foe()} möchte Revanche`, `${foe()} wants a rematch`)); } }
  function finish() {
    over = true; if (fog) b.fog = null; if (pend || held || fog) redraw(); lock(); const r = !s.result ? null : s.result === 'd' ? 'd' : s.result === mineC ? 'w' : 'l', fresh = !me.over, why = WHY(r), long = moves.length > 5; clock.run = null; info();
    if (fresh) { Object.assign(me, { over: true, game: long && r && !V ? DAILY ? s.at : Date.now() : 0 }); keep(); if (long && r && !V && !games().some(x => x.id === me.game)) store.set('games', [{ id: me.game, bot: 'friend', name: s.foe || '', me: mineC, moves, r }, ...store.get('games', [])].slice(0, 50)); if (s.gain !== null && s.gain !== undefined) { D.counted(); D.elos().then(e => store.set('elos', e), () => {}); } if (r) sound({ w: 'win', l: 'lose', d: 'draw' }[r], s.why === 'mate' ? 1150 : 60); }
    $('#talk').innerHTML = `<span>${esc(why)}</span>`; const both = !!r; $('.tools').outerHTML = `<div class="dock"><div class="pair">${btn('other', t('Neue Einladung', 'New invitation'), 'alt')}${both ? '<button class="btn rev"></button>' : ''}</div></div>`; $('#other').onclick = () => go('friend'); again();
    if (!both) return; const ana = me.game && games().some(x => x.id === me.game) ? me.game : 0;
    setTimeout(() => { if (gone() || !fresh) return; const gained = s.gain !== null && s.gain !== undefined, d = box = sheet(`${r === 'w' ? pic('coach', '') : ''}<h2>${r === 'w' ? t('Gewonnen', 'You won') : r === 'l' ? t('Verloren', 'You lost') : t('Remis', 'Draw')}</h2><p class="soft">${esc(why)}</p>${gained ? `<div class="stats"><span><b class="num" id="ne">${s.elo + s.gain}</b>${catName(D.cat(s.secs, s.inc, V))}</span><span><b class="num ${s.gain > 0 ? 'good' : s.gain < 0 ? 'bad' : ''}">${s.gain > 0 ? '+' : s.gain < 0 ? '−' : '±'}${Math.abs(s.gain)}</b>${t('Wertung', 'Rating')}</span></div>` : ''}${ana ? btn('ana', t('Partie analysieren', 'Review game')) : V ? `<p class="soft" id="noana">${t('Eine Analyse gibt es bisher nur für normales Schach.', 'Game review is only available for standard chess so far.')}</p>` : ''}<div class="pair">${btn('look', t('Partie ansehen', 'View game'), 'alt')}<button class="btn alt rev"></button></div>`); again(); if (gained) count(d.querySelector('#ne'), s.elo, s.elo + s.gain); if (r === 'w') { stage.show(d.querySelector('img'), 'coach', { spin: false, wide: true }); stage.fall(); d.addEventListener('close', () => stage.hide()); } d.querySelector('#look').onclick = () => d.close(); if (ana) d.querySelector('#ana').onclick = () => { d.close(); go('review-' + ana); }; }, 700);
  }
  const sure = (title, text, yes, cls, f) => { const d = sheet(`<h2>${title}</h2><p class="soft">${text}</p><div class="pair">${btn('no1', t('Weiterspielen', 'Keep playing'), 'alt')}${btn('yes1', yes, cls)}</div>`); d.querySelector('#no1').onclick = () => d.close(); d.querySelector('#yes1').onclick = () => { d.close(); f(); }; };
  $('#prev').onclick = () => jump((view ?? moves.length) - 1); $('#fwd').onclick = () => jump(view + 1);
  $('#rem').onclick = () => { if (s.draw === mineC) return toast(t('Remis ist schon angeboten', 'Draw already offered')); if (s.draw === foeC) return act('draw'); sure(t('Remis anbieten?', 'Offer a draw?'), t(`Nimmt ${esc(foe())} an, endet die Partie unentschieden.`, `If ${esc(foe())} accepts, the game ends in a draw.`), t('Anbieten', 'Offer'), '', async () => { if (await act('draw') && !over) toast(t('Remis angeboten', 'Draw offered')); }); };
  $('#res').onclick = () => moves.length < 2 ? sure(t('Partie abbrechen?', 'Cancel the game?'), t('Sie hat noch nicht richtig angefangen und zählt nicht.', 'It has not really started and will not count.'), t('Abbrechen', 'Cancel game'), 'alt bad', () => act('abort')) : sure(t('Aufgeben?', 'Resign?'), t(`Dann gewinnt ${esc(foe())}.`, `Then ${esc(foe())} wins.`), t('Aufgeben', 'Resign'), 'alt bad', () => act('resign'));
  $('#opt').onclick = () => { const snd = () => store.get('sound', true) ? t('An', 'On') : t('Aus', 'Off'), d = sheet(`${V ? `<h2>${KINDS[V].name()} ${helpBtn(V)}</h2><p class="soft">${KINDS[V].rule()}</p>` : ''}<div><button class="row" id="flip"><span><b>${t('Brett drehen', 'Flip board')}</b></span>${icon('flip')}</button><button class="row" id="snd" role="switch" aria-checked="${store.get('sound', true)}"><span><b>${t('Töne', 'Sounds')}</b></span><em>${snd()}</em></button>${DAILY ? confRow() + notifyRow() : V === 'duck' ? '' : preRow()}</div>${btn('shut', t('Fertig', 'Done'))}`), q = x => d.querySelector(x); preWire(d, lock); dailyWire(d); demos(d); q('#flip').onclick = () => { b.flip = !b.flip; d.close(); redraw(); }; q('#shut').onclick = () => d.close(); q('#snd').onclick = () => { store.set('sound', !store.get('sound', true)); q('#snd').setAttribute('aria-checked', store.get('sound', true)); q('#snd em').textContent = snd(); }; };
  let first = true; redrawFirst(); first = false;
  function redrawFirst() { clock = { w: s.w, b: s.b, run: null, at: Date.now() }; redraw(); if (!s.moves.length && s.state === 'live') { b.intro(); sound('start', 200); } take(s); }
  return { take, tick, offline };
}

/* ---------- Analyse ---------- */
const result = r => ({ w: t('Gewonnen', 'Won'), l: t('Verloren', 'Lost'), d: t('Remis', 'Draw') })[r] || t('Partie', 'Game');
function gamesList() {
  const all = games(), day = id => { const d = new Date(id), k = dayKey(d); return k === dayKey() ? t('Heute', 'Today') : k === dayKey(shift(-1)) ? t('Gestern', 'Yesterday') : d.toLocaleDateString(lang(), { day: 'numeric', month: 'long' }); }; let last = '';
  app.innerHTML = top(t('Letzte Partien', 'Recent games'), 'bots') + (all.map(g => {
    const h = day(g.id), b = foeOf(g), n = g.moves.length + 1 >> 1, head = h === last ? '' : `${last ? '</div>' : ''}<h3 class="sec">${h}</h3><div class="list">`; last = h;
    return head + row('review-' + g.id, pic(b.id), t(`${result(g.r)} gegen ${b.name}`, `${result(g.r)} against ${b.name}`), t(`${n} Züge`, `${n} moves`) + (g.acc ? t(`, Genauigkeit ${g.acc} %`, `, accuracy ${g.acc} %`) : ''), `<i class="res ${g.r || ''}"></i>`);
  }).join('') || `<p class="pad soft" style="padding-top:24px">${t('Nach deiner ersten Partie findest du sie hier.', 'Your games will show up here.')}</p>`) + (all.length ? '</div>' : ''); links();
}
async function review(arg) {
  const my = screen, g = arg ? games().find(x => x.id === +arg) : games()[0]; if (!g) return go('games');
  const bot = foeOf(g), start = new Chess().fen(), here = () => my === screen, title = t('Analyse', 'Review');
  let b, R, k = 0, fixed = 0, fen = '', tries = null;
  const place = n => { b.flip = g.me === 'b'; b.show(...replayTo(new Chess(), g.moves.slice(0, n))); fen = b.chess.fen(); b.locked = true; };
  const page = dock => { app.innerHTML = boardPage(top(title, 'games', '<span id="nr"></span>') + '<div class="pad"><div class="bar"><i id="pb" style="width:0"></i></div></div>', dock); b = new Board($('#board'), { onMove }); };
  const rematch = () => { if (bot.id === 'friend') return go('friend'); store.set('game', { bot: bot.id, me: g.me === 'w' ? 'b' : 'w', moves: [] }); go('game'); };
  if (!g.eval) { // Während Stockfish rechnet, läuft die Partie im Zeitraffer
    page(''); place(0); ask(t('Stockfish sieht sich deine Partie an', 'Stockfish is looking at your game'));
    try { const E = await evaluate(g.moves, search, async i => { $('#pb').style.width = (i + 1) / (g.moves.length + 1) * 100 + '%'; if (i) b.play(g.moves[i - 1]); await wait(70); }, here); if (!E) return; g.eval = E; } catch { if (here()) ask(t('Stockfish startet auf diesem Gerät nicht.', 'Stockfish does not start on this device.'), 'bad'); return; }
    await wait(500); if (!here()) return;
  }
  g.seen = true; R = report(g.moves, g.eval, g.me, bot.name, store.get('rating', 600) < 1200); const slips = collect(); g.acc = R.me; store.set('games', games().map(x => x.id === g.id ? g : x)); const tip = advice(R.all, store.get('lessons', [])), L = await lessons(); if (!here()) return; store.set('advice', tip); const wrong = R.keys.filter(x => x.bad).length; overview();

  /** Die schlimmsten Patzer kommen ins Fehlerheft. */
  function collect() { let n = 0; const c = new Chess(), at = new Map(R.slips.map(x => [x.i, x])); g.moves.forEach((u, i) => { if (at.has(i) && B.fromGame(g.id, c.fen(), g.moves[i - 1] || '', u, g.eval[i])) n++; c.move(parse(u)); }); return n; }
  function overview() {
    const n = R.curve.length - 1, X = i => i / n * 100, pts = R.curve.map((v, i) => `${X(i)},${100 - v}`).join(' ');
    app.innerHTML = top(title, 'games') + `<div class="acc"><div><strong id="acc">0</strong><span class="soft">${t('deine Genauigkeit in Prozent', 'your accuracy in percent')}</span></div><div>${pic(bot.id)}<span><b>${bot.name}</b><span class="soft" style="white-space:nowrap">${R.foe} %</span></span></div></div>
    <div class="curve" role="img" aria-label="${t('Verlauf der Partie, oben stehst du besser', 'Course of the game, you are better at the top')}"><svg viewBox="0 0 100 100" preserveAspectRatio="none"><polygon points="0,100 ${pts} 100,100"/><path d="M0 50H100"/></svg>${R.keys.map(x => `<i style="left:${X(x.i + 1)}%;top:${100 - R.curve[x.i + 1]}%;background:${mark(x)[1]}"></i>`).join('')}</div>
    <p class="pad soft" style="padding-top:10px">${t('Oben stehst du besser, unten', 'You are better at the top,')} ${bot.name}${t('.', ' at the bottom.')}</p>
    <div class="list">${R.keys.map((x, i) => `<button class="row" data-k="${i}" style="min-height:58px"><i class="mk" style="background:${mark(x)[1]}">${mark(x)[2]}</i><span><b>${x.no}. ${local(x.san)}</b></span><em class="soft">${mark(x)[0]}</em>${icon('chev')}</button>`).join('') || `<p style="padding-block:14px">${t('Kein grober Fehler in dieser Partie. Stark gespielt.', 'No big mistakes in this game. Well played.')}</p>`}</div>
    <div class="list" style="padding-block:0"><button class="row" id="all" style="min-height:58px"><i class="mk" style="background:var(--lift);color:var(--ink)">${icon('play')}</i><span><b>${t('Ganze Partie ansehen', 'View the whole game')}</b></span>${icon('chev')}</button></div>
    ${slips ? `<p class="pad soft" style="padding-block:12px">${slips === 1 ? t('Ein Patzer steht jetzt in deinem Fehlerheft und kommt morgen als Übung wieder.', 'One blunder is now in your mistake book and comes back tomorrow as an exercise.') : t(`${slips} Patzer stehen jetzt in deinem Fehlerheft und kommen morgen als Übung wieder.`, `${slips} blunders are now in your mistake book and come back tomorrow as exercises.`)}</p>` : ''}${tip ? says(tip.text, `<button id="tip">${tipLabel(tip, L)}</button>`) : ''}<div class="foot">${R.keys.length ? btn('go', R.keys.length === 1 ? t('Schlüsselzug ansehen', 'See the key move') : t(`${R.keys.length} Schlüsselzüge ansehen`, `See ${R.keys.length} key moves`)) : btn('re', t('Revanche', 'Rematch'))}</div>`;
    $('#all').onclick = () => replay(0); if (tip) $('#tip').onclick = () => follow(tip); count($('#acc'), 0, R.me); $$('[data-k]').forEach(x => { x.onclick = () => begin(+x.dataset.k); }); if ($('#go')) $('#go').onclick = () => begin(0); else $('#re').onclick = rematch;
  }
  function mark(x) { return x.bad ? x.big ? [t('Patzer', 'Blunder'), '#E5484D', '??'] : [t('Fehler', 'Mistake'), '#F08A3C', '?'] : x.shine ? [t('Brillant', 'Brilliant'), SHINE, '!!'] : [t('Stark', 'Strong'), '#3DBE6B', '★']; }
  function begin(i) { page(''); k = i; show(); }
  /** Zug für Zug durch die Partie, mit dem besseren Zug bei jedem Fehler. */
  function replay(n) {
    const c = new Chess(), sans = g.moves.map(u => c.move(parse(u)).san), N = sans.length; tries = {};
    app.innerHTML = `${top(title, 'games', `<button id="ov2">${t('Fertig', 'Done')}</button>`)}<section class="ask" id="say" aria-live="polite"></section><div id="board"></div><div class="moves" id="mv">${sans.map((x, i) => `${i % 2 ? '' : `<span>${(i >> 1) + 1}.</span>`}<button data-i="${i + 1}">${local(x)}</button>`).join('')}</div><div class="tools">${tool('first', 'undo', t('Anfang', 'Start'))}${tool('prev', 'left', t('Zurück', 'Back'))}${tool('fwd', 'chev', t('Vor', 'Forward'))}</div>`;
    b = new Board($('#board'));
    const to = m => {
      const one = m === n + 1; n = m; if (one) moveSound(b.play(g.moves[n - 1])); else place(n); b.locked = true;
      const x = R.all.find(q => q.i === n - 1), v = Math.round(R.curve[n]);
      if (x) { b.badge(x.u.slice(2, 4), mark(x)[1], mark(x)[2]); if (x.bad) b.arrow(x.best, '#3DBE6B'); }
      ask(n ? `${(n + 1) >> 1}. ${local(sans[n - 1])}${x ? ': ' + mark(x)[0] : ''}<p class="soft">${x ? x.text : t(`Deine Gewinnchance: ${v} %`, `Your winning chance: ${v} %`)}</p>` : t('Tippe auf „Vor“, um die Partie abzuspielen.', 'Tap “Forward” to play through the game.'));
      $$('#mv [data-i]').forEach(q => q.toggleAttribute('aria-current', +q.dataset.i === n)); const cur = $('#mv [aria-current]'); if (cur) { cur.setAttribute('aria-current', 'true'); centre($('#mv'), cur); } else $('#mv').scrollLeft = 0;
      $('#first').disabled = $('#prev').disabled = !n; $('#fwd').disabled = n === N;
    };
    $$('#mv [data-i]').forEach(q => { q.onclick = () => to(+q.dataset.i); }); $('#first').onclick = () => to(0); $('#prev').onclick = () => to(n - 1); $('#fwd').onclick = () => to(n + 1); $('#ov2').onclick = overview; to(0);
  }
  async function show() {
    if (k >= R.keys.length) return end();
    const x = R.keys[k], at = k, [label, color, sign] = mark(x); tries = null; $('#pb').style.width = k / R.keys.length * 100 + '%'; $('#nr').textContent = `${k + 1}/${R.keys.length}`;
    place(x.i); ask(`${x.no}. ${local(x.san)}: ${label}<p class="soft">${x.text}</p>`);
    $('#dock').className = 'dock'; $('#dock').innerHTML = `<div class="pair">${btn('nx', t('Weiter', 'Continue'), x.bad ? 'alt' : '')}${x.bad ? btn('try', t('Selbst versuchen', 'Try it yourself')) : ''}</div>`; $('#nx').onclick = next; if (x.bad) $('#try').onclick = retry;
    const still = () => here() && at === k && !tries; await wait(450); if (!still()) return; moveSound(b.play(x.u)); if (x.shine) { b.shine(x.u.slice(2, 4)); sound('brilliant', 120); } else b.badge(x.u.slice(2, 4), color, sign);
    if (x.hit) { await wait(650); if (still()) b.arrow(x.hit, '#E5484D'); }
  }
  function next() { k++; show(); }
  function retry() {
    const x = R.keys[k]; tries = { n: 0, hint: 0 }; place(x.i); b.locked = false; ask(t('Finde einen besseren Zug.', 'Find a better move.')); $('#dock').className = 'dock';
    $('#dock').innerHTML = `<div class="pair">${btn('hint', t('Tipp', 'Hint'), 'alt')}${btn('sol', t('Lösung', 'Solution'), 'alt')}</div>`;
    $('#hint').onclick = () => { if (!b.locked) { if (tries.hint++) b.arrow(x.best, '#3DBE6B'); b.hint(x.best.slice(0, 2)); } };
    $('#sol').onclick = () => { if (b.locked) return; tries.shown = true; solved(x.best); };
  }
  function solved(u) {
    const x = R.keys[k], text = praise(fen, u, g.eval[x.i]), own = !tries.shown; b.locked = true; const m = b.play(u); moveSound(m); b.badge(u.slice(2, 4), '#3DBE6B', own ? '✓' : '★'); if (own) { if (!x.fixed) fixed++; x.fixed = true; sound('good'); }
    ask(local(m.san)); done(own ? 'good' : '', own ? t('Besser', 'Better') : t('So ging es', 'This was it'), text, btn('nx', t('Weiter', 'Continue'))); $('#nx').onclick = next;
  }
  async function onMove(u) {
    const x = R.keys[k], mine = tries, still = () => here() && mine === tries; b.locked = true; if (u === x.best) return solved(u);
    const c = new Chess(fen); c.move(parse(u)); let good = c.isCheckmate(), m = null;
    if (!good && u !== x.u) { m = b.play(u); moveSound(m); let e; try { e = await judge(c, start, [...g.moves.slice(0, x.i), u], search); } catch { if (still()) { ask(t('Stockfish startet auf diesem Gerät nicht.', 'Stockfish does not start on this device.'), 'bad'); place(x.i); b.locked = false; } return; } if (!still()) return; good = chance(g.eval[x.i].cp) - chance(-e.cp) < 5; if (good) { b.undo(); return solved(u); } }
    if (good) return solved(u); if (!m) b.play(u);
    b.badge(u.slice(2, 4), '#E5484D', '✕'); b.shake(); sound('bad'); ask(u === x.u ? t('Das war der Zug aus der Partie. Such einen anderen.', 'That was the move from the game. Look for another.') : t('Noch nicht. Es gibt etwas Besseres.', 'Not yet. There is something better.'), 'bad');
    await wait(700); if (!still()) return; place(x.i); b.locked = false;
  }
  function end() {
    $('#pb').style.width = '100%'; $('#nr').textContent = ''; place(g.moves.length); sound('lesson'); ask(t('Analyse geschafft', 'Review complete'));
    done('good', wrong ? t(`${fixed} von ${wrong} ${wrong === 1 ? 'Fehler' : 'Fehlern'} selbst verbessert`, `You fixed ${fixed} of ${wrong} ${wrong === 1 ? 'mistake' : 'mistakes'}`) : t('Kein grober Fehler', 'No big mistakes'), '', btn('ov', t('Übersicht', 'Overview'), 'alt') + btn('re', t('Revanche', 'Rematch'))); $('#ov').onclick = overview; $('#re').onclick = rematch;
  }
}

/* ---------- Damen-Rätsel ---------- */
async function logic() {
  const my = screen, all = await Q.levels(), dn = store.get('queens', {}); if (my !== screen) return; if (!store.get('qhelp', false)) return go('queens-start'); let n = store.get('qsize', 5);
  app.innerHTML = top(t('Damen-Rätsel', 'Queens puzzle'), 'puzzles') + `<div class="pad" style="padding-top:8px"><div class="seg">${[5, 6, 7, 8, 9].map(k => `<button data-n="${k}">${k} × ${k}</button>`).join('')}</div></div><div class="nums"></div><div class="list">${row('queens-start', `<span class="th g">${icon('learn')}</span>`, t('So geht es', 'How to play'), t('Kurze Anleitung zum Mitmachen', 'A short guide to play along'))}</div><div class="foot">${btn('nx', '')}</div>`;
  const show = () => {
    const ids = all.flatMap((p, i) => p.n === n ? [i] : []), nxt = ids.find(i => !dn[i]) ?? ids[0]; $$('[data-n]').forEach(x => x.setAttribute('aria-pressed', +x.dataset.n === n));
    $('.nums').innerHTML = ids.map((i, k) => `<button data-go="queens-${i}" class="${dn[i] ? 'ok' : ''}" aria-label="${t('Rätsel', 'Puzzle')} ${k + 1}${dn[i] ? ', ' + t('gelöst', 'solved') : ''}">${k + 1}</button>`).join(''); links();
    $('#nx').textContent = t(`Rätsel ${ids.indexOf(nxt) + 1} spielen`, `Play puzzle ${ids.indexOf(nxt) + 1}`); $('#nx').onclick = () => go('queens-' + nxt);
  };
  $$('[data-n]').forEach(x => { x.onclick = () => { store.set('qsize', n = +x.dataset.n); show(); }; }); show();
}
const RULES = () => [t('In jede Farbe kommt genau eine Dame.', 'Every colour gets exactly one queen.'), t('Auch in jede Zeile und in jede Spalte kommt genau eine.', 'So does every row and every column.'), t('Damen dürfen sich nicht berühren, auch nicht schräg.', 'Queens may not touch, not even diagonally.')];
async function queens(arg) {
  const my = screen, all = await Q.levels(); if (my !== screen) return; const guide = arg === 'start', id = +arg, p = guide ? Q.FIRST : all[id]; if (!p) return go('logic');
  const n = p.n, saved = guide ? null : store.get('qs.' + id, null), ids = all.flatMap((q, i) => q.n === n ? [i] : []), after = guide ? all.findIndex(q => q.n === 5) : ids[ids.indexOf(id) + 1] ?? all.findIndex(q => q.n === n + 1); if (guide) store.set('qhelp', true);
  let cells = saved?.c?.length === n * n ? saved.c : Array(n * n).fill(0), secs = saved?.s || 0, hist = [], over = false, drag = null, tip = null, mark = [], ring = [], step = 0;
  const fmt = s => `${s / 60 | 0}:${String(s % 60).padStart(2, '0')}`, lv = [t('Sehr leicht', 'Very easy'), t('Leicht', 'Easy'), t('Mittel', 'Medium'), t('Schwer', 'Hard'), t('Sehr schwer', 'Very hard')][p.level];
  app.innerHTML = top(guide ? t('So geht es', 'How to play') : `${n} × ${n}, ${t('Nr.', 'no.')} ${ids.indexOf(id) + 1}`, 'logic', guide ? '' : `<span id="clock">${fmt(secs)}</span>`) + `<section class="ask" id="say" aria-live="polite"></section><div class="q" id="q" style="grid-template:repeat(${n},1fr)/repeat(${n},1fr)"></div><p class="under soft" id="left"></p><footer class="${guide ? 'dock' : 'tools'}" id="dock">${guide ? '' : tool('rules', 'learn', t('Regeln', 'Rules')) + tool('clear', 'erase', t('Leeren', 'Clear')) + tool('undo', 'undo', t('Rückgängig', 'Undo')) + tool('hint', 'hint', t('Tipp', 'Hint'))}</footer>`;
  const say = h => { ask(h); $('#say').classList.remove('long'); }, idle = () => say(`${lv}<p class="soft">${t('Eine Dame in jede Farbe, Zeile und Spalte. Tippe auf ein Feld, um eine Dame zu setzen.', 'One queen in every colour, row and column. Tap a square to place a queen.')}</p>`);
  const el = $('#q'), at2 = (i, j, inside) => inside && p.region[i] === p.region[j] ? 'in' : 'out';
  el.innerHTML = p.region.map((r, i) => `<i style="background:${Q.COLORS[r]}" class="r-${at2(i, i + 1, i % n < n - 1)} b-${at2(i, i + n, i < n * (n - 1))}"></i>`).join('');
  const X = icon('erase', 'x');
  const draw = () => {
    const bad = Q.conflicts(p, cells), free = Q.open(p, cells); el.classList.toggle('focus', !!mark.length);
    [...el.children].forEach((c, i) => {
      const v = cells[i] || (free[i] ? 0 : 'dot'); if (c.dataset.v !== String(v)) { c.dataset.v = v; c.innerHTML = v === 1 ? X : v === 2 ? '<img src="img/onyx.webp" alt="">' : ''; if (v === 1 || v === 2) c.firstChild.animate([{ transform: v === 2 ? 'translateY(-45%) scale(1.25)' : 'scale(.4)', opacity: 0 }, { transform: 'translateY(3%) scale(.97)', opacity: 1, offset: .7 }, { transform: 'none' }], { duration: v === 2 ? 260 : 130, easing: 'cubic-bezier(.3,.8,.4,1)' }); }
      c.classList.toggle('bad', bad.includes(i)); c.classList.toggle('hl', mark.includes(i)); c.classList.toggle('ring', ring.includes(i));
    });
    const k = cells.filter(v => v === 2).length; $('#left').textContent = t(`${k} von ${n} Damen`, `${k} of ${n} queens`); if ($('#undo')) $('#undo').disabled = !hist.length;
  };
  const show = (m, r = []) => { mark = m; ring = r; draw(); };
  const save = () => { if (!guide) store.set('qs.' + id, { c: cells, s: secs }); };
  const iv = guide ? 0 : setInterval(() => { if (document.hidden || over) return; secs++; $('#clock').textContent = fmt(secs); if (secs % 5 === 0) save(); }, 1000); cleanup = () => { clearInterval(iv); if (!over) save(); };
  const push = () => { hist.push([...cells]); tip = null; mark = []; ring = []; };
  const check = () => {
    draw(); save(); if (!Q.solved(p, cells)) { const s = !guide && cells.includes(2) && Q.stuck(p, cells); if (s) { say(s.text); show(s.mark); } return; }
    over = true; clearInterval(iv); show([]); sound('queens'); [...el.children].forEach((c, i) => cells[i] === 2 && c.firstChild.animate([{ transform: 'none' }, { transform: 'translateY(-24%) scale(1.18)' }, { transform: 'none' }], { duration: 440, delay: 200 + (i / n | 0) * 80, easing: 'ease-in-out' }));
    if (guide) { say(t('Geschafft. Das war schon das ganze Rätsel.', 'Done. That was the whole puzzle.')); done('good', t('Du kannst es', 'You got it'), t('Die ersten Rätsel sind klein und sehr leicht.', 'The first puzzles are small and very easy.'), btn('nx', t('Erstes Rätsel spielen', 'Play the first puzzle'))); $('#nx').onclick = () => go('queens-' + after); return; }
    store.set('qs.' + id, null); const d = store.get('queens', {}); d[id] = Math.min(d[id] || 1e9, Math.max(1, secs)); store.set('queens', d); say(t('Geschafft', 'Well done'));
    done('good', t(`Gelöst in ${fmt(Math.max(1, secs))}`, `Solved in ${fmt(Math.max(1, secs))}`), `${t('Bestzeit', 'Best time')}: ${fmt(d[id])}`, btn('list', t('Übersicht', 'Overview'), 'alt') + (after >= 0 ? btn('nx', t('Nächstes', 'Next')) : '')); $('#list').onclick = () => go('logic'); if (after >= 0) $('#nx').onclick = () => go('queens-' + after);
  };
  /** Tippen: Dame, Kreuz, leer. Auf gesperrten Feldern erklärt das Brett, warum es nicht geht. */
  const tap = i => {
    if (guide && !GUIDE[step].tap?.includes(i)) { if (GUIDE[step].tap) { el.children[GUIDE[step].tap[0]].animate([{ transform: 'none' }, { transform: 'scale(.9)' }, { transform: 'none' }], { duration: 220 }); } return; }
    const q = cells[i] ? undefined : Q.blocker(p, cells, i);
    if (q !== undefined) { const r = Q.reason(p, q, i); tip = null; say(r.text); show(r.mark, [i, q]); sound('no'); el.children[i].animate([0, -4, 4, -2, 0].map(x => ({ transform: `translateX(${x}px)` })), { duration: 240 }); return; }
    push(); cells[i] = guide ? 2 : [2, 0, 1][cells[i]]; if (cells[i] === 2) sound('queen'); if (!guide) idle(); check(); if (guide && !over) turn();
  };
  const GUIDE = [
    { text: RULES()[0], sub: t('Diese Farbe hat nur ein Feld. Tippe darauf.', 'This colour has only one square. Tap it.'), mark: [7], tap: [7] },
    { text: t('Die Punkte zeigen, wo keine Dame mehr hin darf.', 'The dots show where no other queen can go.'), sub: t('Nicht in dieselbe Zeile oder Spalte und nicht direkt daneben.', 'Not in the same row or column, and not right next to it.') },
    { text: t('Diese Farbe hat jetzt nur noch ein freies Feld.', 'This colour now has only one free square.'), sub: t('Da muss die Dame hin.', 'The queen has to go there.'), mark: [10, 11, 14, 15], tap: [14] },
    { text: t('Hier ist es genauso. Wo passt die Dame?', 'Same thing here. Where does the queen fit?'), mark: [4, 8, 9, 12, 13], tap: [8] },
    { text: t('Eine Farbe fehlt noch. Setze die letzte Dame.', 'One colour is left. Place the last queen.'), tap: [1] },
  ];
  const turn = first => {
    if (!first) step++; const g = GUIDE[step]; say(`${g.text}${g.sub ? `<p class="soft">${g.sub}</p>` : ''}`); show(g.mark || [], step < 1 ? g.tap : []);
    $('#dock').className = 'dock'; $('#dock').innerHTML = g.tap ? '' : btn('nx', t('Verstanden', 'Got it')); if (!g.tap) $('#nx').onclick = () => turn();
  };
  const at = e => { const r = el.getBoundingClientRect(), x = Math.floor((e.clientX - r.left) / r.width * n), y = Math.floor((e.clientY - r.top) / r.height * n); return x < 0 || y < 0 || x >= n || y >= n ? -1 : y * n + x; };
  el.onpointerdown = e => { if (over || at(e) < 0) return; drag = { i: at(e), on: false }; try { el.setPointerCapture(e.pointerId); } catch { /* Zeiger schon weg */ } };
  el.onpointermove = e => { if (!drag || guide) return; const i = at(e); if (i < 0 || (!drag.on && i === drag.i)) return; if (!drag.on) { drag.on = true; push(); if (!cells[drag.i]) cells[drag.i] = 1; } if (!cells[i]) cells[i] = 1; draw(); };
  el.onpointerup = e => { const d = drag; drag = null; if (!d || over) return; if (d.on) check(); else if (at(e) === d.i && d.i >= 0) tap(d.i); };
  el.onpointercancel = () => { drag = null; };
  el.addEventListener('touchend', e => { if (e.cancelable) e.preventDefault(); }, { passive: false });
  if (guide) { turn(true); return; }
  $('#undo').onclick = () => { if (hist.length) { cells = hist.pop(); tip = null; mark = []; ring = []; idle(); check(); } };
  $('#clear').onclick = () => { push(); cells = Array(n * n).fill(0); idle(); check(); };
  $('#rules').onclick = () => { const d = sheet(`<h2>${t('Regeln', 'Rules')}</h2><ol class="rules">${RULES().map(x => `<li>${x}</li>`).join('')}</ol><p class="soft">${t('Einmal tippen setzt eine Dame, noch einmal ein Kreuz. Wischen setzt viele Kreuze.', 'Tap once for a queen, again for a cross. Swipe to cross out many.')}</p><div class="pair">${btn('guide', t('Anleitung', 'Guide'), 'alt')}${btn('shut', t('Fertig', 'Done'))}</div>`); d.querySelector('#shut').onclick = () => d.close(); d.querySelector('#guide').onclick = () => { d.close(); go('queens-start'); }; };
  /** Der erste Druck erklärt den nächsten Schritt, der zweite führt ihn aus. */
  $('#hint').onclick = () => {
    if (over) return; if (!tip) { tip = Q.next(p, cells); say(`${tip.text}<p class="soft">${t('Noch einmal auf „Tipp“, dann trage ich es ein.', 'Tap “Hint” again and I will fill it in.')}</p>`); show(tip.mark, tip.queen !== undefined ? [tip.queen] : tip.out || [tip.wrong]); return; }
    const h = tip; push(); if (h.queen !== undefined) { cells[h.queen] = 2; sound('queen'); } else if (h.out) h.out.forEach(i => { cells[i] = 1; }); else cells[h.wrong] = 0; idle(); check();
  };
  idle(); draw();
}

/* ---------- Mehr ---------- */
function settings() {
  const seg = (k, d, o) => `<div class="seg">${o.map(x => `<button data-k="${k}" data-v="${x[0]}" aria-pressed="${String(store.get(k, d)) === String(x[0])}">${x[1]}</button>`).join('')}</div>`, auto = ['auto', t('Automatisch', 'Automatic')], onoff = [[true, t('An', 'On')], [false, t('Aus', 'Off')]];
  app.innerHTML = big(t('Mehr', 'More')) + `${A.enabled ? `<div class="set"><h3>${t('Konto', 'Account')}</h3>${row('account', `<span class="th g">${icon('user')}</span>`, A.session() ? esc(A.session().email || t('Angemeldet', 'Signed in')) : t('Anmelden', 'Sign in'), A.session() ? syncText() : t('Gleicher Stand auf allen Geräten', 'Same progress on all devices'))}</div>` : ''}<div class="set"><h3>${t('Sprache', 'Language')}</h3>${seg('lang', 'auto', [auto, ['de', 'Deutsch'], ['en', 'English']])}</div><div class="set"><h3>${t('Design', 'Appearance')}</h3>${seg('theme', 'auto', [auto, ['light', t('Hell', 'Light')], ['dark', t('Dunkel', 'Dark')]])}</div><div class="set"><h3>${t('Brett', 'Board')}</h3>${seg('board', 'wood', [['wood', t('Holz', 'Wood')], ['green', t('Grün', 'Green')], ['blue', t('Blau', 'Blue')], ['grey', t('Grau', 'Grey')]])}</div><div class="set"><h3>${t('Töne', 'Sounds')}</h3>${seg('sound', true, onoff)}</div><div class="set"><h3>${t('Vibration', 'Vibration')}</h3>${seg('vib', true, onoff)}</div>
  <div class="set"><h3>${t('Fortschritt', 'Progress')}</h3><p class="soft">${t('Speichere deinen Fortschritt als Datei. Damit kannst du ihn auf ein anderes Gerät mitnehmen. Beim Laden wird beides zusammengeführt.', 'Save your progress as a file to take it to another device. Loading combines both.')}</p><div class="pair">${btn('load', t('Laden', 'Load'), 'alt')}${btn('save', t('Speichern', 'Save'))}</div><input type="file" id="file" accept=".json,application/json" hidden></div>
  ${SHELL ? '' : `<div class="set"><h3>${t('Ohne Internet', 'Offline')}</h3><p class="soft" id="off">${t('Pawn Up wird gerade auf dieses Gerät geladen …', 'Pawn Up is being saved to this device …')}</p>${IOS && !navigator.standalone ? `<p>${t('Tippe in Safari auf „Teilen“ und dann auf „Zum Home-Bildschirm“. Öffne Pawn Up danach einmal mit Internet über das neue Symbol.', 'In Safari, tap Share, then "Add to Home Screen". Then open Pawn Up once from the new icon while you are online.')}</p>` : ''}</div>`}
  ${SHELL ? `<div class="set"><h3>Updates</h3><p class="soft" id="uptext" aria-live="polite">Pawn Up ${VERSION}</p>${btn('up', t('Nach Updates suchen', 'Check for updates'), 'alt')}</div>` : ''}
  ${SHELL || IOS ? '' : `<div class="set"><h3>Android</h3><a class="btn" id="apk" href="${APK}" download>${icon('down')}${t('Android-App laden', 'Get the Android app')}</a></div>`}
  <div class="set prose" style="padding-bottom:28px"><h3>${t('Über Pawn Up', 'About Pawn Up')}</h3><p>${t('Kostenlos und ohne Werbung. Alles lässt sich ohne Konto spielen.', 'Free and without ads. Everything can be played without an account.')} <a href="#privacy">${t('Datenschutz', 'Privacy')}</a></p><p>${t('Die Elo-Zahlen der Bots sind geschätzt. Sie beruhen auf Partien der Bots untereinander und gegen Stockfish mit begrenzter Stärke.', 'The bots\' Elo numbers are estimates, based on games between the bots and against Stockfish at limited strength.')}</p><p>${t('Aufgaben kommen mit Internet von', 'With internet, puzzles come from')} <a href="https://database.lichess.org/">Lichess</a> (CC0). ${t('Die Bots nutzen', 'The bots use')} <a href="https://github.com/nmrugg/stockfish.js">Stockfish</a> (GPLv3). ${t('Figuren auf dem Brett: Colin M. L. Burnett (GPL).', 'Board pieces: Colin M. L. Burnett (GPL).')}</p><p>${t('Freie Software unter der GPLv3.', 'Free software under the GPLv3.')} <a href="https://github.com/pawn-up/pawn-up.github.io">${t('Quellcode', 'Source code')}</a></p><p class="soft">${t('Nicht mit chess.com oder Lichess verbunden.', 'Not affiliated with chess.com or Lichess.')}</p></div>`;
  if (!SHELL) offline.then(ok => { const e = $('#off'); if (e) e.textContent = ok ? t('Bereit. Pawn Up läuft jetzt auch ohne Internet.', 'Ready. Pawn Up now works without internet too.') : t('Dieser Browser kann Pawn Up nicht für unterwegs speichern.', 'This browser cannot save Pawn Up for offline use.'); });
  if (SHELL) {
    const b = $('#up'), say = (s, free = true) => { const e = $('#uptext'); if (e) e.textContent = s; b.disabled = !free; };
    const offer = v => { say(`${t('Neu', 'New')}: Pawn Up ${v.version}. ${t(v.de, v.en)}`); b.className = 'btn'; b.textContent = window.Android ? t('Laden und installieren', 'Download and install') : t('In Feather öffnen', 'Open in Feather'); b.onclick = () => { if (!window.Android) window.pawnupUpdate = () => say(t('Feather ist auf diesem Gerät nicht installiert.', 'Feather is not installed on this device.')); install(v, say); }; };
    b.onclick = async () => { say(t('Suche …', 'Checking …'), false); try { update = await findUpdate(); if (update) { b.disabled = false; offer(update); } else say(t(`Pawn Up ${VERSION} ist aktuell.`, `Pawn Up ${VERSION} is up to date.`)); } catch { say(t('Keine Verbindung. Versuch es später noch einmal.', 'No connection. Please try again later.')); } };
    if (update) offer(update);
  }
  const load = text => { try { merge(unpack(text)); } catch { toast(t('Das ist keine Sicherung von Pawn Up', 'This is not a Pawn Up backup')); return; } toast(t('Fortschritt geladen', 'Progress loaded')); };
  // In der App übernimmt das Gerät das Speichern und Öffnen, im Browser ein Download und das Dateifeld.
  window.pawnup = { saved: ok => toast(ok ? t('Fortschritt gespeichert', 'Progress saved') : t('Nicht gespeichert', 'Not saved')), loaded: load };
  $('#save').onclick = async () => { const f = pack(); if (SHELL?.save) return SHELL.save(f.name, f.text); const file = new File([f.text], f.name, { type: 'application/json' });
    if (IOS && navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file] }); return; } catch (e) { if (e.name === 'AbortError') return; } } // iPhone: „In Dateien sichern“ oder AirDrop
    const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = f.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 6e4); };
  $('#load').onclick = () => SHELL?.open ? SHELL.open() : $('#file').click();
  $('#file').onchange = async e => { const f = e.target.files[0]; e.target.value = ''; if (f) load(f.size < 1e6 ? await f.text() : ''); };
  links(); $$('[data-k]').forEach(b => { b.onclick = () => { const v = b.dataset.v, y = app.scrollTop; store.set(b.dataset.k, v === 'true' ? true : v === 'false' ? false : v); theme(); draw(); app.scrollTop = y; }; });
}
const light = matchMedia('(prefers-color-scheme: light)');
function theme() {
  const m = store.get('theme', 'auto'), r = document.documentElement; if (m === 'auto') delete r.dataset.theme; else r.dataset.theme = m;
  const isLight = m === 'light' || (m === 'auto' && light.matches); $('meta[name=theme-color]').content = isLight ? '#FFFFFF' : '#000000'; SHELL?.bars(isLight);
}
{ // Bis Version 1.3 gab es nur die letzte Partie
  const l = store.get('last', null); if (l) { if (!store.get('games', []).length) store.set('games', [{ ...l, id: Date.now() }]); store.set('last', null); }
}
{ // Siege aus Version 1.0 behalten
  const old = { kruemel: 'cork', hoppel: 'chalk', zack: 'pine', klotz: 'walnut', magnolia: 'copper', basalt: 'jade', onyx: 'onyx', stockfish: 'titan' }, b = store.get('beaten', {}); if (Object.keys(b).some(k => k !== 'onyx' && old[k])) store.set('beaten', Object.fromEntries(Object.keys(b).map(k => [old[k] || k, 1])));
}
/** Zweimal am Tag still nach einer neuen App-Version sehen und sie einmal anbieten. */
if (SHELL && due()) setTimeout(() => findUpdate().then(v => {
  update = v; if (!v || store.get('upseen', '') === v.version || /^#(game|daily|train|sprint|duel|join|friend|book)/.test(location.hash)) return; store.set('upseen', v.version);
  const d = sheet(`<h2>Pawn Up ${v.version}</h2><p class="soft">${esc(t(v.de, v.en))}</p>${btn('upgo', t('Zum Update', 'Go to update'))}${btn('uplater', t('Später', 'Later'), 'alt')}`); $('#upgo').onclick = () => { d.close(); go('settings'); }; $('#uplater').onclick = () => d.close();
}).catch(() => {}), 2500);
/** Wird wahr, sobald alle Dateien auf dem Gerät liegen. */
const offline = !SHELL && 'serviceWorker' in navigator ? navigator.serviceWorker.register('sw.js').then(() => navigator.serviceWorker.ready).then(() => true, () => false) : Promise.resolve(false);
if (!store.get('offline', false)) offline.then(ok => { if (ok) { store.set('offline', true); toast(t('Pawn Up läuft jetzt auch ohne Internet', 'Pawn Up now works offline too')); } });
light.addEventListener('change', theme); addEventListener('hashchange', route); theme(); route();
/** Rückkehr von der Google-Anmeldung, im Browser über die Adresse und in der App über die Hülle. */
async function welcome(href) {
  if (/^de\.pawnup\.app:\/\/join/.test(href)) { const k = D.codeOf(href); return go(k ? 'join-' + k : 'friend'); }
  if (/^de\.pawnup\.app:\/\/duel/.test(href)) { const k = /[?&]i=([0-9a-f]{8})/.exec(href)?.[1]; return go(k ? 'duel-' + k : 'friend'); }
  try { const r = await A.returned(href); if (r) await entered(); else if (r === false) toast(t('Anmeldung abgebrochen', 'Sign-in cancelled')); } catch (e) { toast(oops(e)); }
}
if (A.enabled) {
  freshTurns(); D.watch(); document.addEventListener('visibilitychange', () => { if (!document.hidden) freshTurns(); }); setInterval(() => { if (!document.hidden && !location.hash.startsWith('#duel')) freshTurns(); }, 60000);
  // Neuer Stand von einem anderen Gerät: Übersichten neu zeichnen, laufende Aufgaben nicht stören
  A.state.applied = () => { if (!$('dialog') && nav.hidden === false && !vt) { const y = app.scrollTop; draw(); app.scrollTop = y; } };
  window.pawnupLogin = welcome; const pending = SHELL?.pendingLogin?.();
  if (pending) welcome(pending); else if (/[?&](code|error)=/.test(location.search)) { const h = location.href; history.replaceState(null, '', location.pathname + '#account'); welcome(h); } else A.sync();
}
if (IOS) navigator.storage?.persist?.().catch(() => {}); // Safari räumt Daten sonst eher weg
