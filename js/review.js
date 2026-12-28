// Partieanalyse: findet die wichtigsten Züge einer Partie und erklärt sie in ein bis zwei Sätzen.
import { Chess } from './chess.js';
import { t, uci, parse } from './util.js';

export const VAL = { p: 1, n: 3, b: 3, r: 5, q: 9 };
const NAME = { p: ['Bauer', 'pawn'], n: ['Springer', 'knight'], b: ['Läufer', 'bishop'], r: ['Turm', 'rook'], q: ['Dame', 'queen'] };
export const mine = p => t((p === 'q' ? 'Deine ' : 'Dein ') + NAME[p][0], 'Your ' + NAME[p][1]);
export const one = p => t((p === 'q' ? 'eine ' : 'einen ') + (p === 'p' ? 'Bauern' : NAME[p][0]), 'a ' + NAME[p][1]);
/** Gewinnchance in Prozent aus der Bewertung in Hundertstelbauern. */
export const chance = cp => 100 / (1 + Math.exp(-.00368 * Math.max(-1200, Math.min(1200, cp))));

/** Bewertet jede Stellung der Partie. step(n) meldet den Fortschritt, stay() beendet die Suche, wenn der Bildschirm weg ist. */
export async function evaluate(moves, search, step, stay) {
  const c = new Chess(), start = c.fen(), E = [];
  for (let i = 0; i <= moves.length; i++) {
    if (i) c.move(parse(moves[i - 1]));
    E.push(await judge(c, start, moves.slice(0, i), search)); if (!stay()) return null; await step(i); if (!stay()) return null;
  }
  return E;
}
export async function judge(c, start, moves, search) {
  if (c.isCheckmate()) return { cp: -30000, mate: 0, pv: [] };
  if (c.isGameOver()) return { cp: 0, mate: null, pv: [] };
  const l = (await search(start, moves, { depth: 10 })).lines[0]; return { cp: l?.cp ?? 0, mate: l?.mate ?? null, pv: l?.pv.slice(0, 8) ?? [] };
}
const sum = c => c.board().flat().reduce((s, p) => s + (p ? (VAL[p.type] || 0) * (p.color === 'w' ? 1 : -1) : 0), 0);
/** Was gewinnt die Seite am Zug, wenn beide der Hauptvariante folgen? Zählt nur, wenn gerade nichts mehr geschlagen wird. */
export function gain(fen, pv) {
  const c = new Chess(fen), s = c.turn() === 'w' ? 1 : -1, base = sum(c), ms = []; let net = 0;
  for (const u of pv.slice(0, 7)) { const before = (sum(c) - base) * s, m = c.move(parse(u)); if (!m.captured && ms.length) net = before; ms.push(m); }
  const own = ms.filter((m, i) => i % 2 === 0 && m.captured); if (ms.length && !ms.at(-1).captured) net = (sum(c) - base) * s;
  if (ms.length === 1 && ms[0].captured) net = (sum(c) - base) * s;
  return { net, first: ms[0], prey: ms[0]?.captured ? ms[0] : own.sort((a, b) => VAL[b.captured] - VAL[a.captured])[0] };
}
const inMoves = n => n === 1 ? t('einem Zug', 'one move') : t(`${n} Zügen`, `${n} moves`);

/** Kurze Matts zählen auch dann, wenn die Partie schon fast entschieden war. */
const slipMate = (a, z) => z.mate > 0 && z.mate < 3 && !(a.mate < 0) ? 25 : a.mate > 0 && a.mate < 3 && z.cp > -29900 ? 12 : 0;

/** Welche deiner Figuren könnte die Seite am Zug mit Gewinn schlagen? Feld zu Verlust. */
function loose(c) {
  const out = {}; for (const r of c.moves({ verbose: true })) {
    if (!r.captured || r.captured === 'p') continue; c.move(r); const back = c.moves({ verbose: true }).some(x => x.to === r.to); c.undo();
    out[r.to] = Math.max(out[r.to] || 0, VAL[r.captured] - (back ? VAL[r.piece] ?? 99 : 0));
  }
  return out;
}
/** Brillant ist ein starker Zug, der eine Figur opfert, obwohl die Partie noch nicht entschieden ist. */
export function brilliant(before, u, a, z) {
  const c = new Chess(before); if (c.moves().length < 2) return false; const held = c.get(u.slice(0, 2)), p = before.split(' '); p[1] = p[1] === 'w' ? 'b' : 'w'; p[3] = '-';
  const m = c.move(parse(u)), win = chance(a.cp) - chance(-z.cp); if (win > 2 || chance(-z.cp) < 55 || chance(a.cp) > 96 && !(a.mate > 0) || c.isGameOver()) return false;
  let was = {}; try { was = loose(new Chess(p.join(' '))); } catch { /* im Schach: vorher zählt nicht */ }
  const got = m.captured ? VAL[m.captured] : 0; return Object.entries(loose(c)).some(([s, v]) => v - got >= 2 && (s === m.to ? held.type !== 'p' && !(was[u.slice(0, 2)] >= 2) : !(was[s] >= 2)));
}
/** Beurteilt einen einzelnen Zug während der Partie, für den Coach. */
export function look(before, u, a, z) {
  const c = new Chess(before), m = c.move(parse(u)), loss = u === a.pv[0] ? 0 : Math.max(0, chance(a.cp) - chance(-z.cp), slipMate(a, z));
  return { loss, shine: brilliant(before, u, a, z), won: m.captured && loss < 4 && gain(before, a.pv).net >= 2 ? m.captured : null, ...(loss >= 10 && a.pv[0] ? why(before, c.fen(), m, a, z, '') : {}) };
}

/** Wertet die Partie aus Sicht von me aus: Genauigkeit, Verlauf und Schlüsselzüge. */
/** few: Anfänger sehen höchstens drei Momente, möglichst einen guten davon. all enthält immer alle. */
export function report(moves, E, me, foe, few = false) {
  const c = new Chess(), acc = { w: [], b: [] }, keys = []; let slip = 0;
  moves.forEach((u, i) => {
    const fen = c.fen(), who = c.turn(), a = E[i], z = E[i + 1], best = a.pv[0], loss = u === best ? 0 : Math.max(0, chance(a.cp) - chance(-z.cp), slipMate(a, z)), m = c.move(parse(u));
    acc[who].push(Math.max(0, Math.min(100, 103.17 * Math.exp(-.04354 * loss) - 3.17)));
    if (who === me) {
      const k = { i, u, best, loss, san: m.san, no: (i >> 1) + 1 };
      if (loss >= 10 && best) keys.push({ ...k, bad: true, big: loss >= 20, ...why(fen, c.fen(), m, a, z, foe) });
      else if (brilliant(fen, u, a, z)) keys.push({ ...k, shine: true, text: t('Du hast Material geopfert, und dein Gegner kann es nicht ausnutzen.', 'You sacrificed material and your opponent cannot profit from it.') });
      else if (c.isCheckmate()) keys.push({ ...k, text: t('Schachmatt. Der König findet kein Feld mehr.', 'Checkmate. The king has no square left.') });
      else if (m.captured && slip >= 10 && loss < 4 && gain(fen, a.pv).net >= 2) keys.push({ ...k, text: t(`${foe} hat nicht aufgepasst und du hast dir ${one(m.captured)} geholt.`, `${foe} slipped and you took ${one(m.captured)}.`) });
    }
    slip = loss;
  });
  const avg = x => x.length ? Math.round(x.reduce((s, v) => s + v, 0) / x.length) : 0, by = (f, n) => keys.filter(f).sort((x, y) => y.loss - x.loss).slice(0, n), order = l => l.sort((x, y) => x.i - y.i), bad = by(k => k.bad, 6), good = by(k => !k.bad, 9).sort((x, y) => !!x.shine - !!y.shine || x.i - y.i).slice(-3), full = order([...bad, ...good]);
  const best = good.slice(-Math.max(1, 3 - bad.length)), short = order([...bad.slice(0, 3 - Math.min(best.length, 3)), ...best]);
  return { me: avg(acc[me]), foe: avg(acc[me === 'w' ? 'b' : 'w']), keys: few ? short : full, all: full, slips: keys.filter(k => k.big).sort((x, y) => y.loss - x.loss).slice(0, 3), curve: E.map((e, i) => chance((i % 2 ? 'b' : 'w') === me ? e.cp : -e.cp)) };
}
const better = foe => foe ? t(`Danach steht ${foe} klar besser.`, `After this ${foe} is clearly better.`) : t('Danach stehe ich klar besser.', 'After this I am clearly better.');
/** Warum war der Zug ein Fehler? Erst die Strafe, dann die verpasste Chance. hit ist die Antwort des Gegners. */
function why(before, after, m, a, z, foe) {
  const out = []; let hit = null, tag = ''; // ohne Namen spricht der Coach selbst: „Ich kann …“
  const pain = gain(after, z.pv), miss = gain(before, a.pv);
  if (z.mate > 0) { hit = z.pv[0]; tag = 'mated'; out.push(t(`${foe || 'Ich'} kann jetzt in ${inMoves(z.mate)} matt setzen.`, `${foe || 'I'} can now mate in ${inMoves(z.mate)}.`)); }
  else if (pain.net >= 1 && pain.prey) {
    tag = 'hang'; hit = z.pv[0]; const p = pain.prey;
    out.push(p === pain.first ? t(`${mine(p.captured)} auf ${p.to} kann geschlagen werden.`, `${mine(p.captured)} on ${p.to} can be taken.`) : t(`${mine(p.captured)} geht in wenigen Zügen verloren.`, `${mine(p.captured)} will be lost in a few moves.`));
    if (p.captured === 'p' && chance(-z.cp) < 35) out.push(better(foe));
  }
  if (a.mate > 0) { tag = 'mate'; out.push(t(`Du hattest ein Matt in ${inMoves(a.mate)}.`, `You had mate in ${inMoves(a.mate)}.`)); }
  else if (miss.net >= 1 && miss.prey && !(m.captured && m.to === miss.prey.to)) { tag ||= 'win'; out.push(t(`Du hättest ${one(miss.prey.captured)} gewinnen können.`, `You could have won ${one(miss.prey.captured)}.`)); }
  if (!out.length) out.push(-z.cp > 100 ? t('Du stehst noch gut, aber es gab einen viel stärkeren Zug.', 'You are still doing well, but there was a much stronger move.') : -z.cp > -100 ? t('Damit ist dein Vorteil weg.', 'That gives your advantage away.') : better(foe));
  return { text: out.join(' '), hit, tag };
}
/** Taktik: Wie antwortet der Gegner auf einen falschen Zug? Einfache Strafen sieht das Regelwerk, für den Rest rechnet Stockfish. */
export async function refute(before, u, search, n = 0, z = null) {
  const c = new Chess(before), m = c.move(parse(u)), quick = punish(c, m); if (quick) return quick; if (c.isGameOver()) return { text: t('Das ist nur Remis.', 'That is only a draw.') };
  z ||= await judge(c, c.fen(), [], search); const r = z.pv[0]; if (!r) return null; const p = gain(c.fen(), z.pv);
  if (z.mate > 0) return { u: r, text: t(`Dein Gegner kann jetzt in ${inMoves(z.mate)} matt setzen.`, `Your opponent can now mate in ${inMoves(z.mate)}.`) };
  if (p.net >= 1 && p.prey) return { u: r, text: p.prey === p.first ? t(`${mine(p.prey.captured)} auf ${p.prey.to} geht verloren.`, `${mine(p.prey.captured)} on ${p.prey.to} is lost.`) : t(`${mine(p.prey.captured)} geht in wenigen Zügen verloren.`, `${mine(p.prey.captured)} will be lost in a few moves.`) };
  if (n) return { u: r, text: c.inCheck() ? t('Schach, aber der König kommt davon.', 'Check, but the king gets away.') : t(`So gibt es kein Matt in ${inMoves(n)}.`, `This does not lead to mate in ${inMoves(n)}.`) };
  return { u: r, text: t('Dein Gegner kann sich gut verteidigen.', 'Your opponent can defend well.') };
}
/** Was macht den gefundenen Zug gut? */
export function praise(fen, u, e) {
  const c = new Chess(fen), m = c.move(parse(u)); if (c.isCheckmate()) return t('Schachmatt.', 'Checkmate.');
  if (u !== e.pv[0]) return t('Auch dieser Zug ist gut.', 'This move is good too.');
  if (e.mate > 0) return t(`Das führt in ${inMoves(e.mate)} zum Matt.`, `This leads to mate in ${inMoves(e.mate)}.`);
  const g = gain(fen, e.pv); if (g.net >= 1 && g.prey) return t(`Das gewinnt ${one(g.prey.captured)}.`, `This wins ${one(g.prey.captured)}.`);
  return m.captured ? t('Schlagen war hier am besten.', 'Capturing was best here.') : t('Das war der stärkste Zug.', 'That was the strongest move.');
}

/** Lektionen: Wie bestraft der Gegner einen falschen Zug? c steht nach dem Zug m, der Gegner ist dran. */
export function punish(c, m) {
  if (c.isStalemate()) return { text: t('Das ist Patt, also nur Remis.', 'That is stalemate, so only a draw.') };
  let top = null;
  for (const r of c.moves({ verbose: true })) {
    c.move(r); const mate = c.isCheckmate(), back = c.moves({ verbose: true }).some(x => x.to === r.to); c.undo();
    if (mate) return { u: uci(r), text: t('Das erlaubt sofort Matt.', 'That allows mate at once.') };
    if (!r.captured) continue; const here = r.to === m.to, worth = VAL[r.captured] - (back ? VAL[r.piece] ?? 99 : 0) - (here && m.captured ? VAL[m.captured] : 0);
    const score = worth + (here ? .5 : 0) - (VAL[r.piece] ?? 0) / 100; if (worth >= (here ? 1 : 2) && (!top || score > top.score)) top = { u: uci(r), score, text: t(`${mine(r.captured)} wurde geschlagen.`, `${mine(r.captured)} was taken.`) };
  }
  return top;
}
