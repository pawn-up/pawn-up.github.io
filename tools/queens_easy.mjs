// Erzeugt sehr leichte Damen-Rätsel (5 × 5), die sich Schritt für Schritt begründen lassen: node tools/queens_easy.mjs [Anzahl]
import { next, solved } from '../js/queens.js';
let s = 20261225; const rnd = n => { s = s + 0x6D2B79F5 | 0; let x = Math.imul(s ^ s >>> 15, 1 | s); x = x + Math.imul(x ^ x >>> 7, 61 | x) ^ x; return ((x ^ x >>> 14) >>> 0) / 4294967296 * n | 0; };
const n = 5, N = +process.argv[2] || 30, perms = []; (function go(a) { if (a.length === n) return perms.push(a); for (let c = 0; c < n; c++) if (!a.includes(c) && (!a.length || Math.abs(a.at(-1) - c) > 1)) go([...a, c]); })([]);
const found = new Map();
while (found.size < N * 12) {
  const sol = perms[rnd(perms.length)], region = Array(n * n).fill(-1); sol.forEach((c, r) => { region[r * n + c] = r; });
  while (region.includes(-1)) { const i = rnd(n * n); if (region[i] < 0) continue; const [r, c] = [i / n | 0, i % n], [dr, dc] = [[0, 1], [1, 0], [0, -1], [-1, 0]][rnd(4)], a = r + dr, b = c + dc; if (a >= 0 && b >= 0 && a < n && b < n && region[a * n + b] < 0) region[a * n + b] = region[i]; }
  const p = { n, region, sol }, cells = Array(n * n).fill(0); let hard = 0, ok = true;
  while (!solved(p, cells)) { const h = next(p, cells); if (h.guess || h.wrong !== undefined) { ok = false; break; } if (h.queen !== undefined) cells[h.queen] = 2; else { hard++; h.out.forEach(i => { cells[i] = 1; }); } }
  if (ok && hard < 4) found.set(region.map(x => String.fromCharCode(97 + x)).join(''), [hard, sol.join('')]);
}
const by = [0, 1, 2].map(h => [...found].filter(([, v]) => v[0] === h)), pick = [...by[0].slice(0, N / 3), ...by[1].slice(0, N / 3), ...by[2].slice(0, N / 3)];
for (const [r, [h, sol]] of pick) console.log(`${n} ${h ? 1 : 0} ${h} ${r} ${sol}`);
