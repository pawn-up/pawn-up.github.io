// Fehlerheft: eigene Patzer und falsch gelöste Aufgaben kommen nach 1, 3, 7 und 21 Tagen wieder. Danach gelten sie als gelernt.
// Eintrag: k Art (g Partie, t Taktik), f Stellung, m letzter Zug, b Lösung, w eigener Fehler, c Bewertung, h Matt in, n Thema, r Schwierigkeit, x von Lichess, o Partie, s Stufe, d fällig am, l zuletzt geübt am, t geändert.
import { store, dayKey, shift } from './util.js';

export const STEPS = [1, 3, 7, 21], PER_DAY = 5, LEARNED = STEPS.length;
const ACTIVE = 100, ALL = 300;
const all = () => store.get('book', {}), later = n => dayKey(shift(n));
/** Behält höchstens 100 offene und insgesamt 300 Einträge. Gelernte bleiben als kurzer Vermerk, damit ein anderes Gerät sie nicht zurückbringt. */
export function trim(o) {
  const e = Object.entries(o).sort((a, b) => b[1].t - a[1].t || (a[0] < b[0] ? -1 : 1)), open = e.filter(x => x[1].s < LEARNED).slice(0, ACTIVE), done = e.filter(x => x[1].s >= LEARNED).slice(0, ALL - open.length);
  return Object.fromEntries([...open, ...done]);
}
const put = (id, v) => store.set('book', trim({ ...all(), [id]: { ...v, t: Date.now() } }));
const hash = s => { let a = 0xdeadbeef, b = 0x41c6ce57; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); } return ((a ^ b >>> 15) >>> 0).toString(36) + ((b ^ a >>> 13) >>> 0).toString(36); };

/** Ein Patzer aus der Analyse. Dieselbe Partie zählt nur einmal, derselbe Fehler in einer neuen Partie fängt wieder vorn an. */
export function fromGame(game, fen, last, bad, e) {
  const id = 'g' + hash(fen.split(' ').slice(0, 4).join(' ')), old = all()[id]; if (old && !(game > (old.o || 0))) return false;
  put(id, { k: 'g', f: fen, ...(last && { m: last }), b: e.pv.slice(0, 6), w: bad, c: e.cp, ...(e.mate !== null && { h: e.mate }), o: game, s: 0, d: later(1) }); return true;
}
export function fromPuzzle(p) {
  const n = p.themes.find(x => /^mateIn[1-3]$/.test(x)), id = 't' + p.id; if (all()[id]?.s === 0) return;
  put(id, { k: 't', f: p.fen, ...(p.last && { m: p.last }), b: p.line, ...(n && { n }), r: p.rating, ...(p.lichess && { x: 1 }), s: 0, d: later(1) });
}
/** Was heute dran ist, höchstens fünf Stellungen am Tag. */
export function due() {
  const k = dayKey(), e = Object.entries(all()), did = e.filter(x => x[1].l === k).length;
  return e.filter(([, x]) => x.s < LEARNED && x.d <= k).sort((a, b) => a[1].d < b[1].d ? -1 : a[1].d > b[1].d ? 1 : a[1].t - b[1].t).slice(0, Math.max(0, PER_DAY - did)).map(([id, x]) => ({ id, ...x }));
}
/** Trägt ein Ergebnis ein und liefert die Tage bis zur nächsten Wiederholung, 0 heißt gelernt. */
export function result(id, ok) {
  const v = all()[id]; if (!v) return 1; const s = ok ? v.s + 1 : 0, l = dayKey(); if (s >= LEARNED) { put(id, { s: LEARNED, l, ...(v.o && { o: v.o }) }); return 0; }
  put(id, { ...v, s, l, d: later(STEPS[s]) }); return STEPS[s];
}
export function stats() {
  const v = Object.values(all()), open = v.filter(x => x.s < LEARNED), k = dayKey(), wait = due().length;
  return { open: open.length, learned: v.length - open.length, due: wait, next: wait || !open.length ? '' : [open.map(x => x.d).sort()[0], open.some(x => x.d <= k) ? later(1) : ''].sort().at(-1) };
}
