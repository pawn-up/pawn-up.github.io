import { Chess } from './chess.js';
import { store, uci, t } from './util.js';

let pool = null;
/** Eigene geprüfte Mattaufgaben: Wertung|n|FEN|letzter Zug|Lösung */
export async function offline() {
  return pool ||= (await (await fetch('data/tactics.txt')).text()).trim().split('\n').map((l, i) => { const [r, n, fen, last, line] = l.split('|'); return { id: 'm' + i, rating: +r, themes: ['mateIn' + n], fen, last, line: line.split(' ') }; });
}
/** Wandelt die Lichess-Antwort um und prüft dabei jeden Zug. */
export function fromLichess(o) {
  const c = new Chess(), san = o.game.pgn.trim().split(/\s+/).slice(0, o.puzzle.initialPly + 1); let last = '';
  for (const s of san) last = uci(c.move(s));
  const fen = c.fen(), line = [];
  for (const u of o.puzzle.solution) line.push(uci(c.move({ from: u.slice(0, 2), to: fix(c, u), promotion: u[4] })));
  if (!line.length) throw new Error('leer');
  return { id: o.puzzle.id, rating: o.puzzle.rating, themes: o.puzzle.themes, fen, last, line, lichess: true };
}
const fix = (c, u) => { const a = c.get(u.slice(0, 2)), b = c.get(u.slice(2, 4)); return a?.type === 'k' && b?.type === 'r' && a.color === b.color ? (u[2] > u[0] ? 'g' : 'c') + u[1] : u.slice(2, 4); };

let pause = 0;
async function api(path) {
  if (Date.now() < pause) throw new Error('Pause');
  const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 7000);
  try {
    const r = await fetch('https://lichess.org/api/puzzle/' + path, { signal: ctl.signal, headers: { Accept: 'application/json' } });
    if (r.status === 429) pause = Date.now() + 60000; // Lichess bittet dann um eine Minute Ruhe
    if (!r.ok) throw new Error('Lichess ' + r.status);
    return await r.json();
  } finally { clearTimeout(timer); }
}
export const daily = async () => fromLichess(await api('daily'));

const level = r => r < 1050 ? 'easiest' : r < 1350 ? 'easier' : r < 1650 ? 'normal' : r < 2000 ? 'harder' : 'hardest';
/** Nächste Aufgabe: Vorrat von Lichess, sonst neu laden, sonst aus der App. */
export async function next(rating, angle) {
  const key = `q.${angle}.${level(rating)}`; let q = store.get(key, []);
  const seen = store.get('seen', []);
  if (rating >= 750 || !angle.startsWith('mateIn') && angle !== 'mix') {
    if (!q.length) try {
      const o = await api(`batch/${angle}?nb=15&difficulty=${level(rating)}`);
      q = (o.puzzles || []).flatMap(x => { try { return [fromLichess(x)]; } catch { return []; } }).filter(p => !seen.includes(p.id));
    } catch { /* offline weiter unten */ }
    if (q.length) { const p = q.shift(); store.set(key, q); remember(p.id); return p; }
  }
  const n = +angle.at(-1) || 0;
  let list = (await offline()).filter(p => !n || p.themes[0] === angle);
  const fresh = list.filter(p => !seen.includes(p.id)); if (fresh.length) list = fresh;
  list = [...list].sort((a, b) => Math.abs(a.rating - rating) - Math.abs(b.rating - rating)).slice(0, 12);
  const p = list[Math.floor(Math.random() * list.length)]; remember(p.id);
  return { ...p, substitute: !angle.startsWith('mateIn') && angle !== 'mix' };
}
const remember = id => store.set('seen', [...store.get('seen', []), id].slice(-600));

export const ANGLES = [['mix', 'Gemischt', 'Mixed'], ['mateIn1', 'Matt in 1', 'Mate in 1'], ['mateIn2', 'Matt in 2', 'Mate in 2'], ['mateIn3', 'Matt in 3', 'Mate in 3'], ['hangingPiece', 'Hängende Figur', 'Hanging piece'], ['fork', 'Gabel', 'Fork'], ['pin', 'Fesselung', 'Pin'], ['skewer', 'Spieß', 'Skewer'], ['discoveredAttack', 'Abzug', 'Discovery'], ['endgame', 'Endspiel', 'Endgame']];
export const themeName = p => { const a = ANGLES.find(a => p.themes.includes(a[0])); return a && a[0] !== 'mix' ? t(a[1], a[2]) : ''; };
export const newRating = (r, p, won) => Math.max(100, Math.round(r + 28 * ((won ? 1 : 0) - 1 / (1 + 10 ** ((p - r) / 400)))));
