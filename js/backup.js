// Fortschritt als Datei sichern und wieder laden. Laden führt zusammen: Es geht nie etwas verloren.
import { Chess } from './chess.js';
import { store, dayKey, parse } from './util.js';
import { BOTS, botOf } from './bots.js';
import { trim, LEARNED } from './book.js';

const int = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
const list = (v, ok) => Array.isArray(v) ? v.filter(ok) : [];
const map = (v, key, val) => Object.fromEntries(Object.entries(v && typeof v === 'object' ? v : {}).filter(([k, x]) => key(k) && val(x)));
export const KEYS = ['rating', 'best', 'hist', 'seen', 'solvedN', 'sprint', 'days', 'lessons', 'queens', 'beaten', 'game', 'coach', 'games', 'book', 'player', 'dailies', 'at'];
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

export function pack() {
  const data = {}; for (const k of KEYS) { const v = store.get(k, null); if (v !== null) data[k] = k === 'dailies' ? v.map(({ id, key, foe, over, game }) => ({ id, key, ...(foe && { foe }), ...(over && { over }), ...(game && { game }) })) : k === 'games' ? v.map(({ id, bot, me, moves, r, name }) => ({ id, bot, me, moves, r, ...(name && { name }) })) : v; }
  return { name: `pawn-up-${dayKey()}.json`, text: JSON.stringify({ app: 'pawn-up', version: 1, date: dayKey(), data }) };
}
function game(g, ended) {
  try { if (!botOf(g.bot) || !'wb'.includes(g.me) || g.me.length !== 1) return null; const c = new Chess(), moves = g.moves.slice(0, 1000).map(u => { c.move(parse(u)); return u.slice(0, 5); }); if (ended) return moves.length > 5 && int(g.id, 1, 9e15) ? { id: g.id, bot: botOf(g.bot).id, me: g.me, moves, r: ['w', 'l', 'd'].includes(g.r) ? g.r : undefined, ...(g.bot === 'friend' && typeof g.name === 'string' && g.name && { name: g.name.slice(0, 16) }) } : null; return c.isGameOver() || g.bot === 'friend' ? null : { bot: botOf(g.bot).id, me: g.me, moves }; } catch { return null; }
}
const isDay = x => typeof x === 'string' && /^\d{4}-\d\d-\d\d$/.test(x), isMove = x => typeof x === 'string' && /^[a-h][1-8][a-h][1-8][qrbn]?$/.test(x);
/** Ein Eintrag im Fehlerheft: nur Stellungen, die es gibt, und Züge, die gehen. */
function note(x) {
  try {
    if (!int(x.s, 0, LEARNED) || !int(x.t, 1, Date.now() + 864e5)) return null; const base = { s: x.s, t: x.t, ...(isDay(x.l) && { l: x.l }), ...(int(x.o, 1, 9e15) && { o: x.o }) }; if (x.s === LEARNED) return base;
    if (!['g', 't'].includes(x.k) || !isDay(x.d) || !x.b.length || x.b.length > 30 || !x.b.every(isMove) || x.k === 'g' && !isMove(x.w)) return null; const c = new Chess(x.f), f = c.fen(); if (x.k === 'g') { c.move(parse(x.w)); c.undo(); } for (const u of x.b) c.move(parse(u));
    return { k: x.k, f, ...(isMove(x.m) && { m: x.m }), b: [...x.b], ...(x.k === 'g' && { w: x.w, c: int(x.c, -30000, 30000) ? x.c : 0 }), ...(x.k === 'g' && int(x.h, -99, 99) && { h: x.h }), ...(/^mateIn[1-3]$/.test(x.n) && { n: x.n }), ...(int(x.r, 100, 4000) && { r: x.r }), ...(x.x === 1 && { x: 1 }), d: x.d, ...base };
  } catch { return null; }
}
const notes = o => trim(Object.fromEntries(Object.entries(o && typeof o === 'object' ? o : {}).filter(([k]) => /^[gt]\w{1,16}$/.test(k)).slice(0, 400).map(([k, x]) => [k, note(x)]).filter(x => x[1])));
/** Liest eine Sicherung und behält nur Werte, die Pawn Up selbst geschrieben haben kann. */
export function unpack(text) {
  const o = JSON.parse(text); if (o?.app !== 'pawn-up' || o.version !== 1 || !o.data) throw new Error('keine Sicherung'); const d = o.data, r = v => int(v, 100, 4000);
  const at = map(d.at, k => ['game', 'coach', 'rating'].includes(k), x => int(x, 1, Date.now() + 864e5));
  return {
    dailies: list(d.dailies, x => UUID.test(x?.id) && UUID.test(x.key)).slice(0, 50).map(x => ({ id: x.id, key: x.key, ...(typeof x.foe === 'string' && x.foe && { foe: x.foe.slice(0, 16) }), ...(x.over === true && { over: true }), ...(int(x.game, 1, 9e15) && { game: x.game }) })).sort((a, b) => a.id < b.id ? -1 : 1),
    player: /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(d.player?.k) && int(d.player.n, 0, 1e7) ? { k: d.player.k, n: d.player.n } : null,
    at, rating: r(d.rating) ? d.rating : 600, best: r(d.best) ? d.best : 600, solvedN: int(d.solvedN, 0, 1e7) ? d.solvedN : 0, sprint: int(d.sprint, 0, 1e4) ? d.sprint : 0,
    hist: list(d.hist, r).slice(-30), seen: list(d.seen, x => typeof x === 'string' && /^\w{1,12}$/.test(x)).slice(-600), lessons: list(d.lessons, x => int(x, 0, 99)),
    days: map(d.days, k => /^\d{4}-\d\d-\d\d$/.test(k), x => x === 1), queens: map(d.queens, k => /^\d{1,3}$/.test(k), x => int(x, 1, 1e9)), beaten: map(d.beaten, k => BOTS.some(b => b.id === k), x => x === 1), game: game(d.game), coach: int(d.coach, 0, BOTS.length - 1) ? d.coach : null, book: notes(d.book), games: list(d.games, () => true).slice(0, 50).map(x => game(x, true)).filter(Boolean),
  };
}
/** Führt eine Sicherung mit dem Stand auf diesem Gerät zusammen. */
export function merge(d, playing = false) {
  const old = (k, v) => store.get(k, v);
  // Wertung und Verlauf gehören zusammen und kommen von dort, wo mehr Aufgaben gelöst sind, bei Gleichstand vom neueren Stand: Auch eine verlorene Aufgabe zählt.
  const more = [[d.solvedN, old('solvedN', 0)], [d.at.rating || 0, old('at', {}).rating || 0], [d.hist.length, old('hist', []).length], [d.rating, old('rating', 600)]].find(([a, b]) => a !== b);
  if (more && more[0] > more[1]) for (const k of ['rating', 'hist', 'seen', 'solvedN']) store.set(k, d[k]);
  if (more && more[0] > more[1] && d.at.rating) store.set('at', { ...old('at', {}), rating: d.at.rating });
  store.set('best', Math.max(d.best, old('best', 600))); store.set('sprint', Math.max(d.sprint, old('sprint', 0)));
  store.set('lessons', [...new Set([...old('lessons', []), ...d.lessons])].sort((a, b) => a - b));
  store.set('days', { ...d.days, ...old('days', {}) }); store.set('beaten', { ...d.beaten, ...old('beaten', {}) });
  const q = { ...old('queens', {}) }; for (const k in d.queens) q[k] = Math.min(q[k] || 1e9, d.queens[k]); store.set('queens', q);
  const mine = old('games', []); store.set('games', [...mine, ...d.games.filter(x => !mine.some(y => y.id === x.id))].sort((a, b) => b.id - a.id).slice(0, 50));
  const bk = { ...old('book', {}) }; for (const k in d.book) if (!bk[k] || d.book[k].t > bk[k].t) bk[k] = d.book[k]; if (Object.keys(bk).length) store.set('book', trim(bk));
  // Kennung für die 1v1-Wertung: Es gilt die mit mehr gewerteten Partien, bei Gleichstand auf allen Geräten dieselbe.
  const pl = old('player', null); if (d.player && (!pl || d.player.n > pl.n || d.player.n === pl.n && d.player.k < pl.k)) store.set('player', d.player);
  // Tagespartien: alle von beiden Geräten. Gesehen ist gesehen, egal wo.
  const dl = old('dailies', []), dn = [...dl.map(x => { const y = d.dailies.find(z => z.id === x.id); return y?.over && !x.over ? { ...x, over: true, game: y.game || x.game } : x; }), ...d.dailies.filter(y => !dl.some(x => x.id === y.id))].slice(0, 50);
  if (dn.length && JSON.stringify(dn) !== JSON.stringify(dl)) store.set('dailies', dn);
  // Laufende Partie und Coach-Stufe: Der neuere Stand gilt, auch wenn die Partie dort schon beendet ist.
  for (const k of ['game', 'coach']) {
    const at = old('at', {}), theirs = d.at[k] || 0, ours = at[k] || 0; if (k === 'game' && playing) continue;
    if (theirs > ours ? d[k] !== null || k === 'game' : !ours && d[k] !== null && old(k, null) === null) { store.set(k, d[k]); store.set('at', { ...at, [k]: theirs || Date.now() }); }
  }
}
