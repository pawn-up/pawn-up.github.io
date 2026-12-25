// Lässt benachbarte Bots gegeneinander spielen: node tools/bots_check.mjs [Partien je Paar] [Nummer des schwächeren Bots]
import { spawn } from 'node:child_process'; import path from 'node:path';
import { Chess } from '../js/chess.js'; import { BOTS, choose } from '../js/bots.js'; import { parseInfo } from '../js/engine.js';
const N = +process.argv[2] || 10, p = spawn('node', [path.resolve(import.meta.dirname, '../engine/stockfish-19-lite-single.js')]);
let buf = '', on = () => {}; p.stdout.on('data', d => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { on(buf.slice(0, i)); buf = buf.slice(i + 1); } });
const go = (fen, b) => new Promise(ok => { const l = []; on = x => { if (x.startsWith('bestmove')) ok({ best: x.split(' ')[1], lines: l.filter(Boolean) }); else { const q = parseInfo(x); if (q) l[q.i] = q; } }; p.stdin.write(`setoption name MultiPV value ${b.multipv}\nsetoption name UCI_LimitStrength value ${!!b.limit}\nsetoption name UCI_Elo value ${b.limit || 2500}\nposition fen ${fen}\n${b.movetime ? 'go movetime ' + Math.min(b.movetime, 200) : 'go depth ' + b.depth}\n`); });
const pairs = process.argv[3] ? [+process.argv[3]] : BOTS.slice(1).map((_, i) => i);
for (const k of pairs) { let s = 0, mates = 0; for (let g = 0; g < N; g++) { const c = new Chess(), w = g % 2 ? k : k + 1; let n = 0;
  while (!c.isGameOver() && n++ < 240) { const b = BOTS[c.turn() === 'w' ? w : 2 * k + 1 - w]; c.move(choose(b, await go(c.fen(), b), c.moves({ verbose: true }).map(m => m.from + m.to + (m.promotion || '')))); }
  if (c.isCheckmate()) { mates++; if ((c.turn() === 'w') === (w === k)) s++; } else s += .5; }
  console.log(`${BOTS[k + 1].name} gegen ${BOTS[k].name}: ${s} von ${N} (${mates} Matts)`); }
p.kill(); process.exit(0);
