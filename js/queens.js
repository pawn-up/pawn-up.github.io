// Damen-Rätsel: je eine Dame pro Zeile, Spalte und Farbe, keine zwei berühren sich.
import { t } from './util.js';
export const COLORS = ['#DDB585', '#8DBBA0', '#D08A6C', '#AFBCC9', '#EFE6D4', '#D6B24C', '#8AA4CB', '#C3A0BC', '#A99384'];
const read = l => { const [n, lv, , r, s] = l.split(' '); return { n: +n, level: +lv, region: [...r].map(c => c.charCodeAt(0) - 97), sol: [...s].map(Number) }; };
let all = null;
export async function levels() { return all ||= (await (await fetch('data/queens.txt')).text()).trim().split('\n').map(read); }
/** Kleines Brett für die Anleitung. */
export const FIRST = read('4 0 0 aaaacaabccddccdd 1302');
export const clash = (p, a, b) => { const n = p.n, r = Math.abs((a / n | 0) - (b / n | 0)), c = Math.abs(a % n - b % n); return a !== b && (!r || !c || (r < 2 && c < 2) || p.region[a] === p.region[b]); };
const queensOf = cells => cells.flatMap((v, i) => v === 2 ? [i] : []);
export const conflicts = (p, cells) => { const q = queensOf(cells); return q.filter(a => q.some(b => clash(p, a, b))); };
export const solved = (p, cells) => cells.filter(v => v === 2).length === p.n && !conflicts(p, cells).length;
/** Welche Dame sperrt dieses Feld? */
export const blocker = (p, cells, i) => queensOf(cells).find(q => clash(p, q, i));
export const open = (p, cells) => cells.map((v, i) => v === 0 && blocker(p, cells, i) === undefined);

/** Begründung, warum neben der Dame q auf Feld i keine zweite stehen darf. */
export function reason(p, q, i) {
  const n = p.n, r = x => x / n | 0, c = x => x % n, within = f => p.region.flatMap((_, x) => f(x) ? [x] : []);
  if (p.region[q] === p.region[i]) return { mark: within(x => p.region[x] === p.region[q]), text: t('In dieser Farbe steht schon eine Dame.', 'This colour already has a queen.') };
  if (r(q) === r(i)) return { mark: within(x => r(x) === r(q)), text: t('In dieser Zeile steht schon eine Dame.', 'This row already has a queen.') };
  if (c(q) === c(i)) return { mark: within(x => c(x) === c(q)), text: t('In dieser Spalte steht schon eine Dame.', 'This column already has a queen.') };
  return { mark: [q, i], text: t('Damen dürfen sich nicht berühren, auch nicht schräg.', 'Queens may not touch, not even diagonally.') };
}
/** Alle Farben, Zeilen und Spalten, in denen noch eine Dame fehlt, mit ihren freien Feldern. */
function groups(p, cells) {
  const n = p.n, o = open(p, cells), out = [], q = queensOf(cells);
  for (const [kind, key] of [['color', i => p.region[i]], ['row', i => i / n | 0], ['col', i => i % n]]) for (let k = 0; k < n; k++) {
    const own = p.region.flatMap((_, i) => key(i) === k ? [i] : []); if (!own.some(i => q.includes(i))) out.push({ kind, own, free: own.filter(i => o[i]) });
  }
  return out;
}
const NAME = { color: ['Diese Farbe', 'This colour'], row: ['Diese Zeile', 'This row'], col: ['Diese Spalte', 'This column'] };
/** Eine Farbe, Zeile oder Spalte ohne freies Feld: Dann stimmt vorher etwas nicht. */
export function stuck(p, cells) {
  const g = groups(p, cells).find(g => !g.free.length); if (!g) return null;
  return { mark: g.own, text: t(`${NAME[g.kind][0]} hat kein freies Feld mehr. Etwas steht falsch.`, `${NAME[g.kind][1]} has no free square left. Something is wrong.`) };
}
/** Nächster Schritt mit Begründung: queen = Feld für eine Dame, out = Felder für Kreuze, wrong = falsches Feld. */
export function next(p, cells) {
  const n = p.n, right = i => p.sol[i / n | 0] === i % n;
  const bad = cells.findIndex((v, i) => v === 2 && !right(i)); if (bad >= 0) return { wrong: bad, mark: [bad], text: t('Diese Dame steht falsch.', 'This queen is in the wrong place.') };
  const cross = cells.findIndex((v, i) => v === 1 && right(i)); if (cross >= 0) return { wrong: cross, mark: [cross], text: t('Dieses Kreuz stimmt nicht. Hier könnte eine Dame stehen.', 'This cross is not right. A queen could go here.') };
  const gs = groups(p, cells), single = gs.find(g => g.free.length === 1);
  if (single) return { queen: single.free[0], mark: single.own, text: t(`${NAME[single.kind][0]} hat nur noch ein freies Feld. Da muss die Dame hin.`, `${NAME[single.kind][1]} has only one free square left. The queen goes there.`) };
  const o = open(p, cells), line = { row: i => i / n | 0, col: i => i % n };
  for (const g of gs.filter(g => g.kind === 'color')) for (const k of ['row', 'col']) if (new Set(g.free.map(line[k])).size === 1) {
    const at = line[k](g.free[0]), out = o.flatMap((v, i) => v && line[k](i) === at && !g.free.includes(i) ? [i] : []);
    if (out.length) return { out, mark: g.free, text: k === 'row' ? t('Diese Farbe passt nur noch in eine Zeile. Andere Farben können dort keine Dame haben.', 'This colour only fits in one row. Other colours cannot have a queen there.') : t('Diese Farbe passt nur noch in eine Spalte. Andere Farben können dort keine Dame haben.', 'This colour only fits in one column. Other colours cannot have a queen there.') };
  }
  for (const g of gs.filter(g => g.kind !== 'color')) if (new Set(g.free.map(i => p.region[i])).size === 1) {
    const r = p.region[g.free[0]], out = o.flatMap((v, i) => v && p.region[i] === r && !g.free.includes(i) ? [i] : []);
    if (out.length) return { out, mark: g.free, text: t(`${NAME[g.kind][0]} hat nur noch Felder in einer Farbe. Die Dame dieser Farbe steht also hier.`, `${NAME[g.kind][1]} only has squares of one colour left. So that colour's queen is here.`) };
  }
  for (let i = 0; i < o.length; i++) if (o[i]) { const hit = gs.find(g => !g.own.includes(i) && g.free.every(x => clash(p, i, x))); if (hit) return { out: [i], mark: hit.free, text: t(`Eine Dame auf dem umrandeten Feld würde ${{ color: 'dieser Farbe', row: 'dieser Zeile', col: 'dieser Spalte' }[hit.kind]} alle Felder nehmen.`, `A queen on the outlined square would take every square from ${NAME[hit.kind][1].toLowerCase()}.`) }; }
  const cs = gs.filter(g => g.kind === 'color');
  for (const k of ['row', 'col']) for (const a of cs) for (const b of cs) if (a !== b) {
    const both = new Set([...a.free, ...b.free].map(line[k])); if (both.size !== 2) continue;
    const out = o.flatMap((v, i) => v && both.has(line[k](i)) && !a.free.includes(i) && !b.free.includes(i) ? [i] : []);
    if (out.length) return { out, mark: [...a.free, ...b.free], text: k === 'row' ? t('Diese zwei Farben teilen sich zwei Zeilen. Für andere Farben ist dort kein Platz.', 'These two colours share two rows. There is no room for other colours.') : t('Diese zwei Farben teilen sich zwei Spalten. Für andere Farben ist dort kein Platz.', 'These two colours share two columns. There is no room for other colours.') };
  }
  const i = p.sol.map((c, r) => r * n + c).find(i => cells[i] !== 2); return { queen: i, guess: true, mark: [i], text: t('Das ist knifflig. Hier gehört eine Dame hin.', 'This one is tricky. A queen belongs here.') };
}
