// Der Coach: spielt auf deinem Niveau und sagt in einfachen Worten, worauf es gerade ankommt.
import { Chess } from './chess.js';
import { t } from './util.js';
import { gain, mine, one } from './review.js';

/** Dieselbe Stellung, nur ist die andere Seite am Zug: So findet Stockfish heraus, was droht. */
export function flipped(fen) {
  const p = fen.split(' '); p[1] = p[1] === 'w' ? 'b' : 'w'; p[3] = '-';
  try { const c = new Chess(p.join(' ')); return c.isGameOver() ? null : c.fen(); } catch { return null; }
}
/** Wechselnde Worte, damit der Coach nicht immer dasselbe sagt. */
const chanceText = ({ prey, first }, n) => (prey === first ? [
  t(`Du kannst ${one(prey.captured)} gewinnen. Siehst du, wie?`, `You can win ${one(prey.captured)}. Can you see how?`),
  t('Eine Figur von mir steht nicht sicher. Welche?', 'One of my pieces is not safe. Which one?'),
  t('Schau dir an, was du gerade schlagen kannst.', 'Have a look at what you can capture right now.'),
] : [
  t(`Es gibt einen Zug, der dir ${one(prey.captured)} bringt.`, `There is a move that wins you ${one(prey.captured)}.`),
  t('Rechne einen Zug weiter: Hier kannst du etwas gewinnen.', 'Think one move ahead: you can win something here.'),
])[n % (prey === first ? 3 : 2)];
/** Hinweis zur Stellung, wenn du am Zug bist. e ist die Bewertung, d die Bewertung mit vertauschtem Zugrecht. */
export function nudge(c, e, d) {
  const fen = c.fen(), n = c.moveNumber(), me = c.turn();
  if (c.inCheck()) return { kind: 'check', text: t('Schach! Du kannst die Figur schlagen, etwas dazwischenstellen oder wegziehen.', 'Check! You can capture the piece, block it or move away.') };
  if (e.mate > 0 && e.mate < 4) return { kind: 'mate', text: e.mate === 1 ? t('Schau genau hin: Du kannst sofort matt setzen.', 'Look closely: you can mate right now.') : t(`Schau genau hin: Du kannst in ${e.mate} Zügen matt setzen.`, `Look closely: you can mate in ${e.mate} moves.`) };
  const plus = gain(fen, e.pv); if (plus.net >= 2 && plus.prey) return { kind: 'win', text: chanceText(plus, n) };
  if (d?.mate > 0 && d.mate < 3) return { kind: 'danger', show: d.pv[0], text: t('Vorsicht, dir droht ein Matt. Schütze deinen König.', 'Careful, mate is threatened. Protect your king.') };
  const risk = d && gain(flipped(fen), d.pv); if (risk?.net >= 2 && risk.prey === risk.first) return { kind: 'danger', show: d.pv[0], text: t(`Vorsicht, ${low(mine(risk.prey.captured))} auf ${risk.prey.to} ist in Gefahr.`, `Careful, ${low(mine(risk.prey.captured))} on ${risk.prey.to} is in danger.`) };
  if (n > 14) return null;
  if (c.moves({ verbose: true }).some(m => m.isKingsideCastle() || m.isQueensideCastle())) return { kind: 'open', text: t('Du kannst rochieren. Das bringt deinen König in Sicherheit.', 'You can castle. That gets your king to safety.') };
  const row = me === 'w' ? '1' : '8', home = ['b', 'g'].filter(f => is(c, f + row, 'n', me)).length + ['c', 'f'].filter(f => is(c, f + row, 'b', me)).length;
  if (n < 3) return { kind: 'open', text: t('Besetze mit einem Bauern die Mitte. Das macht Platz für deine Figuren.', 'Take the centre with a pawn. That makes room for your pieces.') };
  return home > 1 ? { kind: 'open', text: t('Bring weitere Springer und Läufer ins Spiel.', 'Bring more knights and bishops into play.') } : null;
}
const is = (c, s, type, color) => { const p = c.get(s); return p?.type === type && p.color === color; };
const low = s => s[0].toLowerCase() + s.slice(1);
export const quiet = () => t('Nichts ist in Gefahr. Frag dich: Welche deiner Figuren steht am schlechtesten?', 'Nothing is in danger. Ask yourself: which of your pieces is placed worst?');

/** Was als Nächstes üben? Zählt, welche Fehler in der Partie am häufigsten waren. */
export function advice(keys, done) {
  const n = { hang: 0, mated: 0, mate: 0, win: 0 }; keys.forEach(k => { if (k.bad && k.tag) n[k.tag]++; });
  const [top, count] = Object.entries(n).sort((a, b) => b[1] - a[1])[0]; if (!count) return null;
  const lesson = (i, angle) => done.includes(i) ? { angle } : { lesson: i }, times = count === 1 ? t('einmal', 'once') : t(`${count}-mal`, `${count} times`);
  return {
    hang: { ...lesson(11, 'hangingPiece'), text: t(`Du hast ${times} eine Figur stehen lassen. Prüfe vor jedem Zug, was dein Gegner schlagen kann.`, `You left a piece hanging ${times}. Before each move, check what your opponent can take.`) },
    mated: { ...lesson(6, 'mateIn1'), text: t(`Du hast ${times} ein Matt zugelassen. Übe, wie so ein Matt aussieht.`, `You allowed mate ${times}. Practise what such mates look like.`) },
    mate: { angle: 'mateIn1', text: t(`Du hast ${times} ein Matt übersehen. Das lässt sich gut üben.`, `You missed a mate ${times}. That is easy to practise.`) },
    win: { ...lesson(0, 'hangingPiece'), text: t(`Du hast ${times} etwas nicht geschlagen, das zu holen war.`, `You passed up a free capture ${times}.`) },
  }[top];
}
