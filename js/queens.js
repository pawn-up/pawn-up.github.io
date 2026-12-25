// Damen-Rätsel: je eine Dame pro Zeile, Spalte und Farbe, keine zwei berühren sich.
export const COLORS = ['#F7A6A0', '#FFD36E', '#9BD8F0', '#B7E3A1', '#D3B4F2', '#F9C08F', '#C9CCD6', '#7FD1C2', '#F3B0DA'];
let all = null;
export async function levels() {
  return all ||= (await (await fetch('data/queens.txt')).text()).trim().split('\n').map(l => { const [n, lv, , r, s] = l.split(' '); return { n: +n, level: +lv, region: [...r].map(c => c.charCodeAt(0) - 97), sol: [...s].map(Number) }; });
}
export const clash = (p, a, b) => { const n = p.n, r = Math.abs((a / n | 0) - (b / n | 0)), c = Math.abs(a % n - b % n); return a !== b && (!r || !c || (r < 2 && c < 2) || p.region[a] === p.region[b]); };
export const conflicts = (p, cells) => { const q = cells.flatMap((v, i) => v === 2 ? [i] : []); return q.filter(a => q.some(b => clash(p, a, b))); };
export const solved = (p, cells) => cells.filter(v => v === 2).length === p.n && !conflicts(p, cells).length;
