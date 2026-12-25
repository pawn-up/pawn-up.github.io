import { Chess } from './chess.js';
import { store, lang, t, esc, $, $$, wait, dayKey, shift, parse } from './util.js';
import { icon, glyph, avatar, coach } from './art.js';
import { Board, mini } from './board.js';
import { search, stop } from './engine.js';
import { BOTS, choose } from './bots.js';
import * as P from './puzzles.js';
import * as Q from './queens.js';

const app = $('#app'), nav = $('#nav');
let screen = 0; // zählt Bildschirmwechsel, damit verspätete Aktionen alter Bildschirme nichts tun
let cleanup = null;
const go = h => { location.hash = h; };
const toast = s => { const e = $('#toast'); e.textContent = s; e.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => e.classList.remove('on'), 2600); };
const head = (title, back, right = '') => `<header class="head"><a class="icb" href="#${back}" aria-label="${t('Zurück', 'Back')}">${icon('back')}</a><h1>${esc(title)}</h1>${right}</header>`;
const say = (face, text) => `<div class="say">${face}<p id="say" aria-live="polite">${text}</p></div>`;
const tell = (text, cls = '') => { const e = $('#say'); if (e) { e.className = cls; e.innerHTML = text; } };
const btn = (id, label, ic = '', cls = '') => `<button class="btn ${cls}" id="${id}">${ic && icon(ic)}${label}</button>`;
const side = fen => fen.split(' ')[1];
const toMove = fen => side(fen) === 'w' ? t('Weiß ist am Zug.', 'White to move.') : t('Schwarz ist am Zug.', 'Black to move.');

const APK = 'https://github.com/pawn-up/pawn-up.github.io/releases/latest/download/pawn-up.apk';
const TABS = [['home', 'home', 'Start', 'Home'], ['tactics', 'tactic', 'Taktik', 'Tactics'], ['learn', 'learn', 'Lernen', 'Learn'], ['bots', 'bot', 'Bots', 'Bots'], ['logic', 'logic', 'Logik', 'Logic']];
const ROUTES = { home, tactics, learn, bots, logic, daily, train, sprint, lesson, game, queens, settings };
function route() {
  const [name, arg] = (location.hash.slice(1) || 'home').split('-');
  screen++; cleanup?.(); cleanup = null; stop();
  const f = ROUTES[name] || home; const tab = TABS.some(x => x[0] === f.name);
  nav.hidden = !tab;
  nav.innerHTML = TABS.map(x => `<a href="#${x[0]}" ${x[0] === f.name ? 'aria-current="page"' : ''}>${icon(x[1])}${t(x[2], x[3])}</a>`).join('');
  document.documentElement.lang = lang(); app.innerHTML = ''; app.scrollTop = 0; f(arg);
}

/* ---------- Tägliches Rätsel ---------- */
const streak = () => { const d = store.get('days', {}); let n = 0, i = d[dayKey()] ? 0 : -1; while (d[dayKey(shift(i - n))]) n++; return n; };
async function dailyPuzzle() {
  const k = dayKey(), s = store.get('daily', null);
  if (s && s.day === k) return s;
  let p; try { p = await P.daily(); } catch {
    const all = (await P.offline()).filter(x => x.themes[0] === 'mateIn2' || x.themes[0] === 'mateIn1'), [y, m, d] = k.split('-').map(Number);
    p = all[Math.floor(Date.UTC(y, m - 1, d) / 864e5) * 37 % all.length];
  }
  const cur = store.get('daily', null); if (cur && cur.day === k) return cur;
  const v = { day: k, p, hearts: 5, state: '' }; store.set('daily', v); return v;
}
async function daily() {
  const my = screen;
  app.innerHTML = head(t('Tägliches Rätsel', 'Daily puzzle'), 'home') + say(coach(), t('Einen Moment, das Rätsel kommt.', 'One moment, the puzzle is coming.'));
  const s = await dailyPuzzle(); if (my !== screen) return;
  const hearts = () => { $('#hearts').innerHTML = [0, 1, 2, 3, 4].map(i => icon('heart', i < s.hearts ? '' : 'off')).join(''); $('#hearts').setAttribute('aria-label', t(`${s.hearts} Herzen`, `${s.hearts} hearts`)); };
  app.insertAdjacentHTML('beforeend', `<div id="board"></div><div id="hearts" class="hearts" role="img"></div><div class="btns">${btn('hint', t('Tipp', 'Hint'), 'hint')}${btn('ok', t('Fertig', 'Done'), '', 'go')}</div><p class="soft" style="margin-top:14px;text-align:center">${credit(s.p)}</p>`);
  hearts(); $('#ok').hidden = true; $('#ok').onclick = () => go('home');
  const end = () => { $('#hint').hidden = true; $('#ok').hidden = false; };
  const won = () => tell(t(`<b>Gelöst!</b> Deine Serie: ${streak()} ${streak() === 1 ? 'Tag' : 'Tage'}.`, `<b>Solved!</b> Your streak: ${streak()} ${streak() === 1 ? 'day' : 'days'}.`), 'good');
  const pl = player(s.p, {
    wrong() { s.hearts--; store.set('daily', s); hearts(); if (s.hearts > 0) { tell(t('Das war es nicht. Ein Herz ist weg.', 'That was not it. You lost a heart.'), 'bad'); return; }
      s.state = 'lost'; store.set('daily', s); tell(t('Keine Herzen mehr. Ich zeige dir die Lösung.', 'No hearts left. Here is the solution.'), 'bad'); $('#hint').hidden = true; pl.reveal().then(end); },
    right() { tell(t('Genau! Weiter so.', 'Exactly! Keep going.'), 'good'); },
    solved() { s.state = 'won'; store.set('daily', s); store.set('days', { ...store.get('days', {}), [s.day]: 1 }); won(); end(); },
  });
  $('#hint').onclick = () => pl.hint();
  if (s.state) { pl.finish(); end(); if (s.state === 'won') won(); else tell(t('Heute hat es nicht geklappt. Morgen gibt es ein neues Rätsel.', 'Not today. A new puzzle comes tomorrow.')); } else tell(intro(s.p));
}
const credit = p => p.lichess ? `<a href="https://lichess.org/training/${encodeURIComponent(p.id)}">${t('Aufgabe von Lichess', 'Puzzle from Lichess')} (CC0)</a>` : t('Aufgabe aus der App', 'Puzzle from the app');
const intro = p => { const n = [1, 2, 3].find(i => p.themes.includes('mateIn' + i)); return toMove(p.fen) + ' ' + (n ? t(`Setze matt in ${n}.`, `Mate in ${n}.`) : t('Finde den besten Zug.', 'Find the best move.')); };

/** Spielt eine Aufgabe auf #board durch. */
function player(p, ev) {
  const my = screen; let i = 0, hinted = 0, used = false, done = false;
  const b = new Board($('#board'), { onMove });
  b.set(p.fen, side(p.fen) === 'b', p.last); b.locked = false;
  async function onMove(u) {
    const last = i >= p.line.length - 1; let ok = u === p.line[i];
    if (!ok && last) { const c = new Chess(b.chess.fen()); c.move(parse(u)); ok = c.isCheckmate(); } // jedes Matt am Ende zählt
    if (!ok) {
      b.locked = true; b.play(u); ev.wrong(); await wait(520); if (my !== screen || done) return;
      if (b.revealing) return; b.undo(); if (!b.last.length && p.last) { b.last = [p.last.slice(0, 2), p.last.slice(2, 4)]; b.mark(); } b.locked = false; return;
    }
    b.play(u); i++; hinted = 0;
    if (i >= p.line.length) { done = true; b.locked = true; ev.solved(used); return; }
    b.locked = true; ev.right(); await wait(480); if (my !== screen) return;
    b.play(p.line[i++]); b.locked = false;
  }
  return {
    board: b,
    hint() { if (done || b.locked) return; used = true; const u = p.line[i]; b.hint(...(hinted++ ? [u.slice(0, 2), u.slice(2, 4)] : [u.slice(0, 2)])); ev.hint?.(); },
    async reveal() { done = true; b.locked = true; b.revealing = true; await wait(700); if (my !== screen) return; while (b.chess.history().length > i) b.undo(); while (i < p.line.length) { await wait(650); if (my !== screen) return; b.play(p.line[i++]); } },
    finish() { done = true; b.locked = true; for (const u of p.line) b.play(u); },
  };
}

/* ---------- Start ---------- */
async function home() {
  const my = screen, s = store.get('daily', null), today = s?.day === dayKey() ? s : null, days = store.get('days', {}), n = streak();
  const g = store.get('game', null), L = await lessons(), done = store.get('lessons', []).length, qs = Object.keys(store.get('queens', {})).length; if (my !== screen) return;
  const mon = (new Date().getDay() + 6) % 7, wd = t('Mo Di Mi Do Fr Sa So', 'Mo Tu We Th Fr Sa Su').split(' ');
  app.innerHTML = `<header class="head" style="margin:0"><h1 style="font-size:32px">Pawn Up</h1><a class="icb" href="#settings" aria-label="${t('Einstellungen', 'Settings')}">${icon('gear')}</a></header>
  <button class="daily" data-go="daily"><span id="prev">${mini(today ? today.p.fen : '8/8/8/8/8/8/8/8 w - - 0 1', today && side(today.p.fen) === 'b')}</span><span><h2>${t('Tägliches Rätsel', 'Daily puzzle')}</h2><p>${today?.state === 'won' ? t('Heute gelöst.', 'Solved today.') : today?.state ? t('Morgen geht es weiter.', 'Back tomorrow.') : t('Halte deine Serie am Leben.', 'Keep your streak alive.')}</p><span class="btn">${today?.state ? t('Ansehen', 'View') : t('Lösen', 'Solve')}</span></span></button>
  <div class="week" role="img" aria-label="${t(`Serie: ${n} Tage`, `Streak: ${n} days`)}">${wd.map((w, i) => { const on = days[dayKey(shift(i - mon))]; return `<span class="${on ? 'on' : ''} ${i === mon ? 'now' : ''}"><i>${on ? icon('check') : ''}</i>${w}</span>`; }).join('')}</div>
  <div class="tiles">
  ${g ? `<button class="tile wide" data-go="game">${face(BOTS[g.bot])}<span class="grow"><h3>${t('Partie fortsetzen', 'Resume game')}</h3><span class="soft">${t('gegen', 'against')} ${BOTS[g.bot].name}, ${t('Zug', 'move')} ${(g.moves.length >> 1) + 1}</span></span></button>` : ''}
  <button class="tile" data-go="tactics">${glyph('n')}<h3>${t('Taktik', 'Tactics')}</h3><span class="num">${store.get('rating', 600)}</span></button>
  <button class="tile" data-go="learn">${glyph('p')}<h3>${t('Lernen', 'Learn')}</h3><span class="num">${done}/${L.length}</span></button>
  <button class="tile" data-go="bots">${glyph('r')}<h3>${t('Bots', 'Bots')}</h3><span class="num">${Object.keys(store.get('beaten', {})).length}/${BOTS.length}</span></button>
  <button class="tile" data-go="logic">${glyph('q')}<h3>${t('Damen-Rätsel', 'Queens puzzle')}</h3><span class="num">${qs}/120</span></button></div>${window.Android ? '' : `<a class="btn" id="apk" style="margin-top:12px;text-decoration:none" href="${APK}">${icon('down')}${t('Android-App laden', 'Get the Android app')}</a>`}`;
  links();
  if (!today) { const d = await dailyPuzzle(); if (my === screen) $('#prev').innerHTML = mini(d.p.fen, side(d.p.fen) === 'b'); }
}
const links = () => $$('[data-go]').forEach(b => { b.onclick = () => go(b.dataset.go); });

/* ---------- Taktik ---------- */
function tactics() {
  const a = store.get('angle', 'mix'), r = store.get('rating', 600);
  app.innerHTML = `<header class="head" style="margin:0"><h1>${t('Taktikaufgaben', 'Tactics')}</h1></header>
  <div class="tile wide" style="margin-top:6px">${coach()}<span class="grow"><span class="soft">${t('Deine Taktikwertung', 'Your tactics rating')}</span><span class="num" style="display:block;font-size:44px">${r}</span><span class="soft">${store.get('solvedN', 0)} ${t('gelöst', 'solved')}, ${t('Bestwert', 'best')} ${store.get('best', 600)}</span></span></div>
  <h3 class="sec">${t('Thema', 'Theme')}</h3><div class="chips">${P.ANGLES.map(x => `<button class="chip" data-a="${x[0]}" aria-pressed="${x[0] === a}">${t(x[1], x[2])}</button>`).join('')}</div>
  <div class="btns">${btn('start', t('Aufgaben lösen', 'Solve puzzles'), '', 'go')}</div>
  <h3 class="sec">${t('3-Minuten-Sprint', '3-minute sprint')}</h3><button class="tile wide" data-go="sprint" style="width:100%"><span class="grow">${t('Löse so viele Aufgaben wie möglich. Nach drei Fehlern ist Schluss.', 'Solve as many as you can. Three mistakes end the run.')}<br><b>${t('Rekord', 'Record')}: ${store.get('sprint', 0)}</b></span><span class="icb">${icon('clock')}</span></button>`;
  $$('[data-a]').forEach(b => { b.onclick = () => { store.set('angle', b.dataset.a); $$('[data-a]').forEach(x => x.setAttribute('aria-pressed', x === b)); }; });
  $('#start').onclick = () => go('train'); links();
}
async function train() {
  const my = screen;
  app.innerHTML = head(t('Taktik', 'Tactics'), 'tactics', `<span class="num" id="rate" style="font-size:24px;padding-right:8px"></span>`) + say(coach(), t('Ich suche eine passende Aufgabe.', 'Looking for a good puzzle.')) + '<div id="board"></div><div class="btns" id="bs"></div><p class="soft" id="src" style="margin-top:14px;text-align:center"></p>';
  $('#rate').textContent = store.get('rating', 600);
  const p = await P.next(store.get('rating', 600), store.get('angle', 'mix')); if (my !== screen) return;
  if (p.substitute) toast(t('Dieses Thema braucht Internet. Hier ist ein Matt aus der App.', 'This theme needs internet. Here is a mate from the app.'));
  let rated = false;
  const rate = won => { if (rated) return; rated = true; const o = store.get('rating', 600), n = P.newRating(o, p.rating, won); store.set('rating', n); store.set('best', Math.max(n, store.get('best', 600))); $('#rate').innerHTML = `${n} <span class="${won ? 'good' : 'bad'}" style="font-size:17px">${n >= o ? '+' : '−'}${Math.abs(n - o)}</span>`; };
  const nextBtn = () => { $('#bs').innerHTML = btn('nx', t('Nächste Aufgabe', 'Next puzzle'), '', 'go'); $('#nx').onclick = route; };
  tell(intro(p)); $('#src').innerHTML = `${credit(p)}, ${t('Schwierigkeit', 'difficulty')} ${p.lichess ? p.rating : t('etwa ', 'about ') + p.rating}`;
  const pl = player(p, {
    wrong() { rate(false); tell(t('Leider nicht. Versuch es noch einmal.', 'Not quite. Try again.'), 'bad'); },
    right() { tell(t('Genau! Und weiter?', 'Exactly! What next?'), 'good'); },
    hint() { rate(false); },
    solved(h) { if (!h) rate(true); store.set('solvedN', store.get('solvedN', 0) + 1); const n = P.themeName(p); tell(`<b>${t('Gelöst!', 'Solved!')}</b>${n ? ' ' + t('Thema', 'Theme') + ': ' + n + '.' : ''}`, 'good'); nextBtn(); },
  });
  $('#bs').innerHTML = btn('hint', t('Tipp', 'Hint'), 'hint') + btn('sol', t('Lösung', 'Solution'), 'eye');
  $('#hint').onclick = () => pl.hint();
  $('#sol').onclick = () => { rate(false); $('#bs').innerHTML = ''; tell(t('So geht es:', 'Here is how:')); pl.reveal().then(() => my === screen && nextBtn()); };
}
async function sprint() {
  const my = screen; const all = await P.offline(); if (my !== screen) return;
  app.innerHTML = head('Sprint', 'tactics', `<span class="num" id="clock" style="font-size:26px;padding-right:8px">3:00</span>`) + say(coach(), '') + `<div id="board"></div><div class="hearts" id="err"></div>`;
  let score = 0, bad = 0, over = false; const end = Date.now() + 180000, used = new Set();
  const finish = () => {
    if (over) return; over = true; clearInterval(iv); const rec = store.get('sprint', 0); store.set('sprint', Math.max(rec, score));
    app.innerHTML = head('Sprint', 'tactics') + `<div class="over"><p class="num" style="font-size:72px">${score}</p><h2>${score > rec ? t('Neuer Rekord!', 'New record!') : t('Aufgaben gelöst', 'puzzles solved')}</h2><p class="soft" style="margin-top:6px">${t('Rekord', 'Record')}: ${Math.max(rec, score)}</p><div class="btns">${btn('again', t('Noch einmal', 'Again'), '', 'go')}</div></div>`; $('#again').onclick = route;
  };
  const iv = setInterval(() => { const s = Math.max(0, Math.ceil((end - Date.now()) / 1000)); $('#clock').textContent = `${s / 60 | 0}:${String(s % 60).padStart(2, '0')}`; if (!s) finish(); }, 250); cleanup = () => { over = true; clearInterval(iv); };
  const nextOne = async delay => {
    await wait(delay); if (over || my !== screen) return; if (bad > 2) return finish();
    const goal = 400 + score * 45, c = all.filter(p => !used.has(p.id)).sort((a, b) => Math.abs(a.rating - goal) - Math.abs(b.rating - goal)).slice(0, 15), p = c[Math.random() * c.length | 0]; used.add(p.id);
    const el = document.createElement('div'); el.id = 'board'; $('#board').replaceWith(el); // frisches Brett ohne alte Ereignisse
    $('#err').innerHTML = [0, 1, 2].map(i => icon('heart', i < 3 - bad ? '' : 'off')).join(''); tell(`<b>${score} ${t('gelöst', 'solved')}</b>${intro(p)}`);
    const pl = player(p, { wrong() { bad++; pl.board.revealing = true; tell(t('Fehler!', 'Mistake!'), 'bad'); nextOne(650); }, right() {}, solved() { score++; tell(t('Richtig!', 'Correct!'), 'good'); nextOne(350); } });
  };
  nextOne(0);
}

/* ---------- Lernen ---------- */
let lessonList = null;
async function lessons() {
  return lessonList ||= (await (await fetch('data/lessons.txt')).text()).trim().split('\n#').map(b => {
    const [h, ...s] = b.replace(/^#/, '').split('\n'), [type, de, en] = h.split('|');
    return { type, de, en, steps: s.map(l => { const [d, e, fen, mv, pd, pe] = l.split('|'); return { de: d, en: e, fen, moves: mv ? mv.split(',') : [], pd, pe }; }) };
  });
}
async function learn() {
  const my = screen, L = await lessons(); if (my !== screen) return; const done = store.get('lessons', []), cur = L.findIndex((_, i) => !done.includes(i));
  app.innerHTML = `<header class="head" style="margin:0"><h1>${t('Lernen', 'Learn')}</h1></header>` + say(coach(), cur < 0 ? t('Alle Lektionen geschafft! Jetzt zeig es den Bots.', 'All lessons done! Now show the bots.') : t(`Als Nächstes: <b>${esc(L[cur].de)}</b>`, `Up next: <b>${esc(L[cur].en)}</b>`)) + `<div class="bar" role="img" aria-label="${done.length}/${L.length}"><i style="width:${done.length / L.length * 100}%"></i></div>
  <div class="path">${L.map((l, i) => { const c = i % 2 ? 3 : 2; return `<div class="step ${done.includes(i) ? 'done' : i === cur ? 'cur' : ''} ${i % 2 ? 'odd' : 'even'}" style="--r:${i + 1};--c:${c}"><button data-go="lesson-${i}" aria-label="${esc(t(l.de, l.en))}">${glyph(l.type)}${done.includes(i) ? icon('check', 'tick') : ''}</button><span aria-hidden="true">${esc(t(l.de, l.en))}</span></div>`; }).join('')}</div>`;
  links(); if (cur > 2) $$('.step button')[cur].scrollIntoView({ block: 'center' });
}
async function lesson(arg) {
  const my = screen, L = await lessons(); if (my !== screen) return; const n = +arg, l = L[n]; if (!l) return go('learn'); let k = 0;
  app.innerHTML = head(t(l.de, l.en), 'learn') + `<div class="bar" style="margin-bottom:10px"><i id="pb" style="width:0"></i></div>` + say(coach(), '') + `<div id="board"></div><div class="btns" id="bs"></div>`;
  const b = new Board($('#board'), { onMove }); let s;
  const cont = () => { $('#bs').innerHTML = btn('nx', t('Weiter', 'Continue'), '', 'go'); $('#nx').onclick = () => { k++; show(); }; };
  function show() {
    $('#pb').style.width = k / l.steps.length * 100 + '%';
    if (k >= l.steps.length) {
      const d = store.get('lessons', []); if (!d.includes(n)) store.set('lessons', [...d, n]); b.locked = true; tell(t('<b>Lektion geschafft!</b>', '<b>Lesson complete!</b>'), 'good');
      $('#bs').innerHTML = btn('path', t('Zum Pfad', 'To the path')) + (L[n + 1] ? btn('nx', t('Nächste Lektion', 'Next lesson'), '', 'go') : ''); $('#path').onclick = () => go('learn'); if (L[n + 1]) $('#nx').onclick = () => go('lesson-' + (n + 1)); return;
    }
    s = l.steps[k]; b.set(s.fen, side(s.fen) === 'b'); const box = $('#say'); box.style.minHeight = ''; tell(esc(t(s.de, s.en))); box.style.minHeight = box.offsetHeight + 'px'; b.locked = !s.moves.length;
    if (s.moves.length) { $('#bs').innerHTML = btn('hint', t('Tipp', 'Hint'), 'hint'); let h = 0; $('#hint').onclick = () => { if (!b.locked) { const u = s.moves[0]; b.hint(...(h++ ? [u.slice(0, 2), u.slice(2, 4)] : [u.slice(0, 2)])); } }; } else cont();
  }
  async function onMove(u) {
    b.locked = true; b.play(u);
    if (s.moves.includes(u)) { tell(esc(t(s.pd, s.pe)), 'good'); cont(); return; }
    tell(t('Das ist es noch nicht. ', 'Not yet. ') + esc(t(s.de, s.en)), 'bad'); await wait(600); if (my !== screen) return; b.undo(); b.locked = false;
  }
  show();
}

/* ---------- Bots ---------- */
const face = b => avatar(b.type, b.bg, b.body, b.mood);
function bots() {
  let i = store.get('bot', 0), c = store.get('color', 'w'); const beaten = store.get('beaten', {});
  app.innerHTML = `<header class="head" style="margin:0"><h1>Bots</h1></header><div id="who"></div><div class="bots">${BOTS.map((b, k) => `<button data-b="${k}">${face(b)}${b.name}</button>`).join('')}</div>
  <h3 class="sec">${t('Du spielst', 'You play')}</h3><div class="seg">${[['w', 'Weiß', 'White'], ['?', 'Zufall', 'Random'], ['b', 'Schwarz', 'Black']].map(x => `<button data-c="${x[0]}">${t(x[1], x[2])}</button>`).join('')}</div><div class="btns">${btn('play', t('Spielen', 'Play'), '', 'go')}</div>`;
  const show = () => { const b = BOTS[i]; $('#who').innerHTML = say(face(b), esc(t(b.de[0], b.en[0]))) + `<div class="row" style="margin-bottom:16px"><span class="grow"><h2>${b.name}</h2><span class="soft">${t('Stufe', 'Level')} ${i + 1} ${t('von', 'of')} ${BOTS.length}. ${t(b.de[1], b.en[1])}.${beaten[b.id] ? ' <b class="good">' + t('Besiegt', 'Beaten') + '</b>' : ''}</span></span></div>`; $$('[data-b]').forEach(x => x.setAttribute('aria-pressed', +x.dataset.b === i)); $$('[data-c]').forEach(x => x.setAttribute('aria-pressed', x.dataset.c === c)); };
  $$('[data-b]').forEach(x => { x.onclick = () => { store.set('bot', i = +x.dataset.b); show(); }; }); $$('[data-c]').forEach(x => { x.onclick = () => { store.set('color', c = x.dataset.c); show(); }; });
  $('#play').onclick = () => { store.set('game', { bot: i, me: c === '?' ? 'wb'[Math.random() * 2 | 0] : c, moves: [] }); go('game'); }; show();
}
function game() {
  const my = screen, g = store.get('game', null); if (!g) return go('bots'); const bot = BOTS[g.bot]; let over = false, busy = false;
  const L = (de, en) => tell(t(de, en));
  app.innerHTML = head(bot.name, 'bots', `<button class="icb" id="flip" aria-label="${t('Brett drehen', 'Flip board')}">${icon('flip')}</button><button class="icb" id="resign" aria-label="${t('Aufgeben', 'Resign')}">${icon('flag')}</button>`) + say(face(bot), esc(t(bot.de[0], bot.en[0]))) + `<div id="board"></div><div class="moves" id="mv"></div><div id="end"></div><div class="btns" id="bs">${btn('back', t('Zurück', 'Undo'), 'undo')}${btn('hint', t('Tipp', 'Hint'), 'hint')}</div>`;
  const b = new Board($('#board'), { onMove: u => { b.locked = true; add(u); botMove(); } }), start = new Chess().fen();
  b.set(start, g.me === 'b'); for (const u of g.moves) { const m = b.chess.move(parse(u)); b.last = [m.from, m.to]; } b.sync();
  const mine = () => b.chess.turn() === g.me;
  function moves() { const h = b.chess.history(); $('#mv').innerHTML = h.map((m, i) => (i % 2 ? '' : `<span>${(i >> 1) + 1}.</span>`) + `<b>${m}</b>`).join(' '); $('#mv').scrollLeft = 1e6; $('#back').disabled = g.moves.length < (g.me === 'w' ? 1 : 2); }
  function add(u) { b.play(u); g.moves.push(u); store.set('game', g); moves(); check(); }
  function check() {
    const c = b.chess; if (!c.isGameOver()) return;
    if (c.isCheckmate()) return finish(mine() ? 'l' : 'w', t('Schachmatt.', 'Checkmate.'));
    finish('d', c.isStalemate() ? t('Patt.', 'Stalemate.') : c.isThreefoldRepetition() ? t('Dreimal dieselbe Stellung.', 'Same position three times.') : c.isInsufficientMaterial() ? t('Zu wenig Figuren zum Mattsetzen.', 'Not enough pieces to give mate.') : t('50 Züge ohne Schlagen oder Bauernzug.', '50 moves without a capture or pawn move.'));
  }
  function finish(r, why) {
    over = true; b.locked = true; store.set('game', null); if (r === 'w') store.set('beaten', { ...store.get('beaten', {}), [bot.id]: 1 });
    r === 'w' ? L('Stark gespielt! Revanche?', 'Well played! Rematch?') : r === 'l' ? L('Gute Partie. Gleich noch einmal?', 'Good game. Once more?') : L('Unentschieden. Das war knapp.', 'A draw. That was close.');
    $('#end').innerHTML = `<div class="over"><h2>${r === 'w' ? t('Gewonnen!', 'You won!') : r === 'l' ? t('Verloren', 'You lost') : t('Remis', 'Draw')}</h2><p class="soft" style="margin-top:6px">${why}</p></div>`;
    $('#bs').innerHTML = btn('other', t('Anderer Bot', 'Other bot')) + btn('re', t('Revanche', 'Rematch'), '', 'go'); $('#resign').hidden = true;
    $('#other').onclick = () => go('bots'); $('#re').onclick = () => { store.set('game', { bot: g.bot, me: g.me === 'w' ? 'b' : 'w', moves: [] }); route(); };
  }
  async function botMove() {
    if (over || my !== screen) return; if (mine()) { b.locked = false; return; }
    b.locked = true; busy = true; const len = g.moves.length, t0 = Date.now(); let u;
    try { const legal = b.chess.moves({ verbose: true }).map(m => m.from + m.to + (m.promotion || '')); u = choose(bot, await search(start, g.moves, bot), legal); }
    catch { if (my !== screen) return; busy = false; tell(t('Stockfish startet auf diesem Gerät nicht. Aktualisiere bitte „Android System WebView“ oder den Browser.', 'Stockfish does not start on this device. Please update "Android System WebView" or your browser.'), 'bad'); return; }
    await wait(Math.max(0, 550 - (Date.now() - t0))); busy = false; if (my !== screen || over || g.moves.length !== len) return;
    add(u); if (!over) { b.locked = false; if (b.chess.inCheck()) L('Schach!', 'Check!'); else if (g.moves.length < 3) L('Du bist dran.', 'Your turn.'); }
  }
  $('#flip').onclick = () => { b.flip = !b.flip; b.squares(); b.sync(); };
  $('#back').onclick = () => { if (busy || over) return; do { b.undo(); g.moves.pop(); } while (g.moves.length && !mine()); store.set('game', g); moves(); botMove(); };
  $('#hint').onclick = async () => { if (busy || over || !mine()) return; busy = true; const len = g.moves.length; try { const r = await search(start, g.moves, { depth: 11 }); if (my === screen && g.moves.length === len) b.hint(r.best.slice(0, 2), r.best.slice(2, 4)); } catch { /* ohne Engine kein Tipp */ } busy = false; };
  let sure = 0; $('#resign').onclick = () => { if (Date.now() - sure < 3000) finish('l', t('Du hast aufgegeben.', 'You resigned.')); else { sure = Date.now(); toast(t('Zum Aufgeben noch einmal tippen.', 'Tap again to resign.')); } };
  moves(); botMove();
}

/* ---------- Logik ---------- */
async function logic() {
  const my = screen, all = await Q.levels(), done = store.get('queens', {}); if (my !== screen) return; let n = store.get('qsize', 6);
  app.innerHTML = `<header class="head" style="margin:0"><h1>${t('Damen-Rätsel', 'Queens puzzle')}</h1></header><p class="soft">${t('Setze eine Dame in jede Zeile, jede Spalte und jede Farbe. Zwei Damen dürfen sich nie berühren, auch nicht schräg.', 'Place one queen in every row, column and colour. Two queens may never touch, not even diagonally.')}</p><div class="seg" style="margin:16px 0">${[6, 7, 8, 9].map(k => `<button data-n="${k}">${k} × ${k}</button>`).join('')}</div><div class="nums"></div>`;
  const show = () => { $$('[data-n]').forEach(x => x.setAttribute('aria-pressed', +x.dataset.n === n)); $('.nums').innerHTML = all.map((p, i) => p.n === n ? `<button data-go="queens-${i}" class="${done[i] ? 'ok' : ''}" aria-label="${t('Rätsel', 'Puzzle')} ${i % 30 + 1}${done[i] ? ', ' + t('gelöst', 'solved') : ''}">${i % 30 + 1}</button>` : '').join(''); links(); };
  $$('[data-n]').forEach(x => { x.onclick = () => { store.set('qsize', n = +x.dataset.n); show(); }; }); show();
}
async function queens(arg) {
  const my = screen, all = await Q.levels(); if (my !== screen) return; const id = +arg, p = all[id]; if (!p) return go('logic'); const n = p.n, saved = store.get('qs.' + id, null);
  let cells = saved?.c || Array(n * n).fill(0), secs = saved?.s || 0, hist = [], over = false, hintAt = -1, drag = null;
  const stars = [t('leicht', 'easy'), t('mittel', 'medium'), t('schwer', 'hard'), t('sehr schwer', 'very hard')][p.level - 1], fmt = s => `${s / 60 | 0}:${String(s % 60).padStart(2, '0')}`;
  app.innerHTML = head(`${n} × ${n}, ${t('Nr.', 'no.')} ${id % 30 + 1}`, 'logic', `<span class="num" id="clock" style="font-size:20px;padding-right:8px">${fmt(secs)}</span>`) + say(avatar('q', '#D3B4F2', '#FFFDF7'), '') + `<div class="q" id="q" style="grid-template:repeat(${n},1fr)/repeat(${n},1fr)"></div><div class="btns" id="bs">${btn('undo', t('Zurück', 'Undo'), 'undo')}${btn('hint', t('Tipp', 'Hint'), 'hint')}${btn('clear', t('Leeren', 'Clear'), 'erase')}</div>`;
  const rule = `${stars[0].toUpperCase() + stars.slice(1)}. ${t('Tippen: Kreuz, dann Dame. Wischen setzt viele Kreuze.', 'Tap for a cross, tap again for a queen. Swipe to cross out many.')}`; tell(rule);
  const el = $('#q'); el.innerHTML = p.region.map((r, i) => `<i style="background:${Q.COLORS[r]};--x:${i % n === n - 1 ? 0 : p.region[i + 1] !== r ? '3px' : '1px'};--y:${i >= n * (n - 1) ? 0 : p.region[i + n] !== r ? '3px' : '1px'}"></i>`).join('');
  const X = icon('erase', 'x').replace('M5 6l14 12M19 6L5 18', 'M3 3l18 18M21 3L3 21');
  const draw = () => { const bad = Q.conflicts(p, cells); [...el.children].forEach((c, i) => { if (c.dataset.v !== String(cells[i])) { c.dataset.v = cells[i]; c.innerHTML = cells[i] === 1 ? X : cells[i] === 2 ? glyph('q') : ''; } c.classList.toggle('bad', bad.includes(i)); c.classList.toggle('hint', i === hintAt); }); $('#undo') && ($('#undo').disabled = !hist.length); };
  const save = () => store.set('qs.' + id, { c: cells, s: secs });
  const iv = setInterval(() => { if (document.hidden || over) return; secs++; $('#clock').textContent = fmt(secs); if (secs % 5 === 0) save(); }, 1000); cleanup = () => { clearInterval(iv); if (!over) save(); };
  const push = () => { hist.push([...cells]); hintAt = -1; };
  const check = () => {
    draw(); save(); if (!Q.solved(p, cells)) return; over = true; clearInterval(iv);
    store.set('qs.' + id, null); const d = store.get('queens', {}); d[id] = Math.min(d[id] || 1e9, Math.max(1, secs)); store.set('queens', d);
    tell(t(`<b>Gelöst in ${fmt(secs)}!</b> Bestzeit: ${fmt(d[id])}`, `<b>Solved in ${fmt(secs)}!</b> Best time: ${fmt(d[id])}`), 'good'); $('#bs').innerHTML = btn('list', t('Alle Rätsel', 'All puzzles')) + (all[id + 1] ? btn('nx', t('Nächstes', 'Next'), '', 'go') : ''); $('#list').onclick = () => go('logic'); if (all[id + 1]) $('#nx').onclick = () => go('queens-' + (id + 1));
  };
  const at = e => { const r = el.getBoundingClientRect(), x = Math.floor((e.clientX - r.left) / r.width * n), y = Math.floor((e.clientY - r.top) / r.height * n); return x < 0 || y < 0 || x >= n || y >= n ? -1 : y * n + x; };
  el.onpointerdown = e => { if (over) return; drag = { i: at(e), on: false }; try { el.setPointerCapture(e.pointerId); } catch { /* Zeiger schon weg */ } };
  el.onpointermove = e => { if (!drag) return; const i = at(e); if (i < 0 || (!drag.on && i === drag.i)) return; if (!drag.on) { drag.on = true; push(); if (!cells[drag.i]) cells[drag.i] = 1; } if (!cells[i]) cells[i] = 1; draw(); };
  el.onpointerup = e => { const d = drag; drag = null; if (!d) return; if (!d.on && at(e) === d.i && d.i >= 0) { push(); cells[d.i] = (cells[d.i] + 1) % 3; } check(); };
  el.onpointercancel = () => { drag = null; };
  el.addEventListener('touchend', e => { if (e.cancelable) e.preventDefault(); }, { passive: false });
  $('#undo').onclick = () => { if (hist.length) { cells = hist.pop(); hintAt = -1; check(); } };
  $('#clear').onclick = () => { push(); cells = Array(n * n).fill(0); tell(rule); check(); };
  $('#hint').onclick = () => {
    const good = i => p.sol[i / n | 0] === i % n, wrong = cells.findIndex((v, i) => v === 2 && !good(i));
    if (wrong >= 0) { hintAt = wrong; tell(t('Diese Dame steht falsch.', 'This queen is in the wrong place.'), 'bad'); draw(); return; }
    const free = p.sol.map((c, r) => r * n + c).filter(i => cells[i] !== 2); push(); hintAt = free[0]; cells[hintAt] = 2; tell(t('Hier gehört eine Dame hin.', 'A queen belongs here.')); check();
  };
  draw();
}

/* ---------- Einstellungen ---------- */
function settings() {
  const seg = (k, d, o) => `<div class="seg">${o.map(x => `<button data-k="${k}" data-v="${x[0]}" aria-pressed="${store.get(k, d) === x[0]}">${x[1]}</button>`).join('')}</div>`;
  app.innerHTML = head(t('Einstellungen', 'Settings'), 'home') + `<div class="set"><h3>${t('Sprache', 'Language')}</h3>${seg('lang', 'auto', [['auto', t('Automatisch', 'Automatic')], ['de', 'Deutsch'], ['en', 'English']])}</div><div class="set"><h3>${t('Design', 'Appearance')}</h3>${seg('theme', 'auto', [['auto', t('Automatisch', 'Automatic')], ['light', t('Hell', 'Light')], ['dark', t('Dunkel', 'Dark')]])}</div>
  <div class="set prose"><h3>${t('Über Pawn Up', 'About Pawn Up')}</h3><p>${t('Kostenlos, ohne Konto und ohne Werbung. Dein Fortschritt bleibt auf diesem Gerät.', 'Free, no account and no ads. Your progress stays on this device.')}</p><p>${t('Aufgaben und tägliches Rätsel kommen mit Internet von', 'With internet, puzzles and the daily puzzle come from')} <a href="https://database.lichess.org/">Lichess</a> (CC0). ${t('Die Bots nutzen', 'The bots use')} <a href="https://github.com/nmrugg/stockfish.js">Stockfish</a> (GPLv3).</p><p>${t('Pawn Up ist freie Software unter der GPLv3.', 'Pawn Up is free software under the GPLv3.')} <a href="https://github.com/pawn-up/pawn-up.github.io">${t('Quellcode', 'Source code')}</a></p><p class="soft">${t('Nicht mit chess.com oder Lichess verbunden.', 'Not affiliated with chess.com or Lichess.')}</p></div>`;
  $$('[data-k]').forEach(b => { b.onclick = () => { store.set(b.dataset.k, b.dataset.v); theme(); route(); }; });
}
const light = matchMedia('(prefers-color-scheme: light)');
function theme() {
  const m = store.get('theme', 'auto'), r = document.documentElement; if (m === 'auto') delete r.dataset.theme; else r.dataset.theme = m;
  const isLight = m === 'light' || (m === 'auto' && light.matches); $('meta[name=theme-color]').content = isLight ? '#FFFFFF' : '#2A1A3A'; window.Android?.bars(isLight);
}
light.addEventListener('change', theme); addEventListener('hashchange', route); theme(); route();
if ('serviceWorker' in navigator && !window.Android) navigator.serviceWorker.register('sw.js').catch(() => {});
