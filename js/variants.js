// Schachvarianten fürs 1v1. Eigene Regeln, gleiche Methoden wie Chess aus chess.js, damit Brett und Zugliste beides nehmen können.
import { t } from './util.js';

/** Alle Spielarten in der Reihenfolge der Auswahl: Name, Regel in einem Satz. */
export const KINDS = {
  std: { name: () => t('Standard', 'Standard'), rule: () => t('Schach, wie du es kennst.', 'Chess as you know it.') },
  960: { name: () => 'Chess960', rule: () => t('Die Figuren hinter den Bauern stehen zufällig, bei beiden gleich. Zum Rochieren ziehst du den König auf deinen Turm.', 'The pieces behind the pawns start in random order, the same for both. To castle, move your king onto your rook.') },
  hill: { name: () => 'King of the Hill', rule: () => t('Matt gewinnt wie immer. Oder du bringst deinen König zuerst auf eines der vier Felder in der Mitte.', 'Checkmate wins as usual. Or be the first to bring your king to one of the four centre squares.') },
  check3: { name: () => t('3-Schach', '3-check'), rule: () => t('Matt gewinnt wie immer. Oder du gibst dreimal Schach.', 'Checkmate wins as usual. Or give check three times.') },
  zh: { name: () => 'Crazyhouse', rule: () => t('Geschlagene Figuren gehören dir. Statt zu ziehen, darfst du eine davon auf ein freies Feld setzen.', 'Captured pieces are yours. Instead of moving, you may drop one of them on an empty square.') },
  atomic: { name: () => 'Atomic', rule: () => t('Jedes Schlagen ist eine Explosion: Beide Figuren und alles rundherum verschwinden, nur Bauern daneben bleiben stehen. Wer den gegnerischen König sprengt, gewinnt.', 'Every capture is an explosion: both pieces and everything around them disappear, only pawns next to it survive. Blow up the enemy king to win.') },
  anti: { name: () => t('Räuberschach', 'Giveaway'), rule: () => t('Hier gewinnt, wer zuerst alle Figuren los ist oder nicht mehr ziehen kann. Wer schlagen kann, muss schlagen. Der König ist eine normale Figur.', 'Lose all your pieces or run out of moves to win. If you can capture, you must. The king is an ordinary piece.') },
  horde: { name: () => 'Horde', rule: () => t('Weiß hat 36 Bauern und keinen König. Weiß gewinnt mit Matt, Schwarz, wenn alle weißen Figuren weg sind.', 'White has 36 pawns and no king. White wins by checkmate, Black by capturing everything.') },
  duck: { name: () => 'Duck Chess', rule: () => t('Nach jedem Zug setzt du die Ente auf ein anderes freies Feld. Sie versperrt den Weg, nur Springer kommen darüber. Es gibt kein Schach: Schlag den König.', 'After every move, put the duck on another empty square. It blocks the way, only knights jump over it. There is no check: capture the king.') },
  fog: { name: () => 'Fog of War', rule: () => t('Du siehst nur Felder, auf die deine Figuren ziehen können. Es gibt kein Schach und keine Warnung: Schlag den König.', 'You only see squares your pieces can move to. There is no check and no warning: capture the king.') },
};
/** Spielarten ohne Schach: Der König darf stehen bleiben, wo er geschlagen werden kann. */
const FREE = ['anti', 'duck', 'fog'];
export const kindOf = k => Object.hasOwn(KINDS, k) ? k : null;

const F = 'abcdefgh', sq = i => F[i & 7] + ((i >> 3) + 1), ix = s => F.indexOf(s[0]) + 8 * (s[1] - 1), foe = c => c === 'w' ? 'b' : 'w', HILL = [27, 28, 35, 36];
const L = [[1, 0], [-1, 0], [0, 1], [0, -1]], X = [[1, 1], [1, -1], [-1, 1], [-1, -1]], K = [...L, ...X], N = [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]];
const step = (i, [x, y]) => { const f = (i & 7) + x, r = (i >> 3) + y; return f < 0 || f > 7 || r < 0 || r > 7 ? -1 : f + 8 * r; };
/** Grundreihe Nummer n (0 bis 959) nach Scharnagl, 518 ist die normale Aufstellung. */
export function backRank(n) {
  const a = Array(8).fill(''), free = () => a.flatMap((x, i) => x ? [] : [i]); a[n % 4 * 2 + 1] = 'b'; n = n / 4 | 0; a[n % 4 * 2] = 'b'; n = n / 4 | 0; a[free()[n % 6]] = 'q'; n = n / 6 | 0;
  const [x, y] = [[0, 1], [0, 2], [0, 3], [0, 4], [1, 2], [1, 3], [1, 4], [2, 3], [2, 4], [3, 4]][n], e = free(); a[e[x]] = a[e[y]] = 'n'; free().forEach((i, j) => { a[i] = 'rkr'[j]; }); return a.join('');
}

export class Variant {
  constructor(kind = 'std', pos = 518, fen = '') { this.kind = String(kind); const r = backRank(this.kind === '960' ? pos : 518); this.from = fen || (this.kind === 'horde' ? 'rnbqkbnr/pppppppp/8/1PP2PP1/PPPPPPPP/PPPPPPPP/PPPPPPPP/PPPPPPPP w kq - 0 1' : '') || `${r}/pppppppp/8/8/8/8/PPPPPPPP/${r.toUpperCase()} w ${this.kind === 'anti' ? '-' : 'KQkq'} - 0 1`; this.reset(); }
  reset() { this.s = this.read(this.from); this.wait = false; this.log = []; this.seen = [this.key()]; this.list = null; }
  /** Liest FEN, auch mit Vorrat in eckigen Klammern und Turmlinien als Rochaderecht (HAha). */
  read(fen) {
    const [men, turn, cr, ep, half, full] = fen.split(' '), [, place, bag = ''] = /^([^[]+)(?:\[(.*)\])?$/.exec(men), b = Array(64).fill(''), up = new Set(); let f = 0, r = 7;
    for (const x of place) { if (x === '/') { f = 0; r--; } else if (x === '~') up.add(8 * r + f - 1); else if (+x) f += +x; else if (x === '*') b[8 * r + f++] = 'xd'; else { b[8 * r + f++] = (x < 'a' ? 'w' : 'b') + x.toLowerCase(); } }
    const s = { b, up, turn, ep: ep === '-' || !ep ? -1 : ix(ep), half: +half || 0, full: +full || 1, bag: { w: '', b: '' }, checks: { w: 0, b: 0 }, cr: { w: [null, null], b: [null, null] } };
    for (const x of bag) s.bag[x < 'a' ? 'w' : 'b'] += x.toLowerCase();
    if (cr !== '-') for (const x of cr) { const c = x < 'a' ? 'w' : 'b', y = x.toLowerCase(), h = c === 'w' ? 0 : 56, row = b.slice(h, h + 8), k = row.indexOf(c + 'k'), n = y === 'k' ? row.lastIndexOf(c + 'r') : y === 'q' ? row.indexOf(c + 'r') : F.indexOf(y); if (n >= 0) s.cr[c][n > k ? 0 : 1] = n; }
    return s;
  }
  fen() {
    const { b, turn, cr, ep, half, full, up } = this.s, rows = []; for (let r = 7; r >= 0; r--) { let o = '', n = 0; for (let f = 0; f < 8; f++) { const x = b[8 * r + f]; if (!x) { n++; continue; } if (n) o += n; n = 0; o += (x[0] === 'x' ? '*' : x[0] === 'w' ? x[1].toUpperCase() : x[1]) + (up.has(8 * r + f) ? '~' : ''); } rows.push(o + (n || '')); }
    const right = c => cr[c].map(n => n === null ? '' : c === 'w' ? F[n].toUpperCase() : F[n]).join('');
    return `${rows.join('/')}${this.kind === 'zh' ? `[${this.bag('w').toUpperCase()}${this.bag('b')}]` : ''} ${turn} ${right('w') + right('b') || '-'} ${ep < 0 ? '-' : sq(ep)} ${half} ${full}`;
  }
  key() { const s = this.s, ep = s.ep >= 0 && this.legal().some(m => m.ep) ? s.ep : ''; return this.fen().split(' ').slice(0, 3).join(' ') + ep + s.checks.w + s.checks.b; }
  turn() { return this.s.turn; }
  get(q) { const x = this.s.b[ix(q)]; return x ? { type: x[1], color: x[0] } : undefined; }
  board() { return Array.from({ length: 8 }, (_, y) => Array.from({ length: 8 }, (_, f) => { const i = f + 8 * (7 - y), x = this.s.b[i]; return x ? { square: sq(i), type: x[1], color: x[0] } : null; })); }
  findPiece({ type, color }) { return this.s.b.flatMap((x, i) => x === color + type ? [sq(i)] : []); }
  /** Vorrat einer Farbe im Crazyhouse, Damen zuerst. */
  bag(c) { return [...this.s.bag[c]].sort((x, y) => 'qrbnp'.indexOf(x) - 'qrbnp'.indexOf(y)).join(''); }
  checks(c) { return this.s.checks[c]; }
  hit(b, i, c) {
    if (i < 0) return false;
    for (const d of N) { const j = step(i, d); if (j >= 0 && b[j] === c + 'n') return true; } for (const d of K) { const j = step(i, d); if (j >= 0 && b[j] === c + 'k') return true; }
    for (const x of [-1, 1]) { const j = step(i, [x, c === 'w' ? -1 : 1]); if (j >= 0 && b[j] === c + 'p') return true; }
    for (const [dirs, k] of [[L, 'r'], [X, 'b']]) for (const d of dirs) for (let j = step(i, d); j >= 0; j = step(j, d)) if (b[j]) { if (b[j] === c + k || b[j] === c + 'q') return true; break; }
    return false;
  }
  /** Die zwei Rochaden einer Farbe, soweit das Recht noch da ist: Königsfeld, Turm, Zielfelder. */
  castles(c, cr = this.s.cr) { const h = c === 'w' ? 0 : 56, k = this.s.b.indexOf(c + 'k'); return cr[c].flatMap((n, q) => n === null ? [] : [{ k, r: h + n, kt: h + (q ? 2 : 6), rt: h + (q ? 3 : 5), q }]); }
  /** Felder, auf die man den König zum Rochieren zieht. In Chess960 ist es der Turm, das Zielfeld nur, wenn es eindeutig ist. */
  safe(b, i, e) { return this.kind === 'atomic' && K.some(d => { const j = step(i, d); return j >= 0 && b[j] === e + 'k'; }) || !this.hit(b, i, e); }
  aims(x) { return this.kind !== '960' ? [x.kt] : Math.abs((x.kt & 7) - (x.k & 7)) > 1 && x.kt !== x.r ? [x.r, x.kt] : [x.r]; }
  /** Für Premoves: Rochade von a nach z, unabhängig davon, ob sie gerade geht. */
  castle(c, a, z) { const x = this.castles(c).find(x => sq(x.k) === a && this.aims(x).includes(ix(z))); return x && { rook: sq(x.r), king: sq(x.kt), to: sq(x.rt) }; }
  castleTo(c) { return this.castles(c).flatMap(x => this.aims(x).map(sq)); }
  apply(m) {
    const o = this.s, s = { ...o, b: o.b.slice(), up: new Set(o.up), bag: { ...o.bag }, checks: { ...o.checks }, cr: { w: o.cr.w.slice(), b: o.cr.b.slice() }, ep: -1 }, c = o.turn, h = c === 'w' ? 0 : 56; s.half++;
    if (m.drop) { s.b[m.z] = c + m.p; s.bag[c] = s.bag[c].replace(m.p, ''); s.half = 0; }
    else if (m.cs) { s.b[m.cs.k] = s.b[m.cs.r] = ''; s.b[m.cs.kt] = c + 'k'; s.b[m.cs.rt] = c + 'r'; s.cr[c] = [null, null]; }
    else {
      const at = m.ep ? m.z + (c === 'w' ? -8 : 8) : m.z, x = s.b[at]; if (x) { if (this.kind === 'zh') s.bag[c] += s.up.has(at) ? 'p' : x[1]; s.b[at] = ''; s.up.delete(at); s.half = 0; const fh = 56 - h; s.cr[foe(c)] = s.cr[foe(c)].map(n => n !== null && at === fh + n ? null : n); }
      s.b[m.z] = m.up ? c + m.up : s.b[m.a]; s.b[m.a] = ''; if (s.up.delete(m.a)) s.up.add(m.z); if (m.up && this.kind === 'zh') s.up.add(m.z);
      if (m.p === 'p') { s.half = 0; if (Math.abs(m.z - m.a) === 16 && m.a > 7 && m.a < 56) s.ep = (m.z + m.a) / 2; } if (m.p === 'k' && this.kind !== 'anti') s.cr[c] = [null, null]; else s.cr[c] = s.cr[c].map(n => n !== null && m.a === h + n ? null : n);
    }
    if (m.x && this.kind === 'atomic') {
      s.b[m.z] = ''; for (const d of K) { const j = step(m.z, d); if (j >= 0 && s.b[j] && s.b[j][1] !== 'p') s.b[j] = ''; }
      for (const [k, g] of [['w', 0], ['b', 56]]) s.cr[k] = s.b.includes(k + 'k') ? s.cr[k].map(n => n !== null && s.b[g + n] === k + 'r' ? n : null) : [null, null];
    }
    s.turn = foe(c); if (c === 'b') s.full++; return s;
  }
  won() { const s = this.s, c = foe(s.turn); return this.kind === 'hill' && HILL.includes(s.b.indexOf(c + 'k')) ? 'hill' : this.kind === 'check3' && s.checks[c] > 2 ? 'checks' : ['duck', 'fog', 'atomic'].includes(this.kind) && !s.b.includes(s.turn + 'k') ? this.kind === 'atomic' ? 'boom' : 'king' : ['anti', 'horde'].includes(this.kind) && !s.b.some(x => x[0] === s.turn) ? this.kind === 'anti' ? 'empty' : 'horde' : ''; }
  legal() {
    if (this.list) return this.list; if (this.won()) return this.list = []; let all = this.tries(); const c = this.s.turn, e = foe(c), free = FREE.includes(this.kind);
    if (this.kind === 'anti' && all.some(m => m.x)) all = all.filter(m => m.x); if (free) return this.list = all;
    return this.list = all.filter(m => this.sound(m));
  }
  /** Steht der eigene König nach diesem Zug sicher? */
  sound(m) { const c = this.s.turn, e = foe(c), { b } = this.apply(m), k = b.indexOf(c + 'k'); return this.kind === 'atomic' ? k >= 0 && (!b.includes(e + 'k') || this.safe(b, k, e)) : !this.hit(b, k, e); }
  /** Für Premoves: die Felder aus want, auf die from nach mindestens einem erlaubten Zug des Gegners ziehen darf. men: die Stellung mit den schon vorgemerkten Zügen.
   *  null, wenn der Gegner darin gar nicht ziehen kann. */
  soon(from, want, men) {
    const v = new Variant(this.kind), o = this.s, c = foe(o.turn), h = c === 'w' ? 0 : 56, left = new Set(want.map(ix)), out = [], drop = from[1] === '@', a = drop ? -1 : ix(from), p = from[0].toLowerCase(); let moved = false;
    const b = o.b.map((x, i) => { const y = men.get(sq(i)) || ''; if (x !== y) moved = true; return y; }), same = i => b[i] === o.b[i], king = same(o.b.indexOf(c + 'k')),
      base = moved ? { ...o, b, cr: { ...o.cr, [c]: o.cr[c].map(n => n !== null && king && same(h + n) ? n : null) } } : o; v.s = base; v.list = null;
    const all = v.legal().filter(m => m.x !== 'k' || FREE.includes(this.kind)); if (!all.length) return null;
    const look = m => { // alles, was nach dem Gegnerzug m geht, ist gefunden
      v.s = v.apply(m); v.list = null; if (v.won()) return; let my = v.tries(); if (this.kind === 'anti' && my.some(x => x.x)) my = my.filter(x => x.x);
      for (const x of my) if (left.has(x.z) && (drop ? x.drop && x.p === p : x.a === a && !x.drop) && (FREE.includes(this.kind) || v.sound(x))) { left.delete(x.z); out.push(sq(x.z)); }
    };
    for (const m of all) { look(m); v.s = base; if (!left.size) return out; }
    // Mit vorgemerkten Zügen zieht der Gegner öfter: Zurückschlagen geht auch, wenn er dafür erst noch einen Zug braucht (e5, d4, exd4, Dxd4).
    for (const z of left) if (!moved || b[z][0] !== c || b[z][1] === 'k') left.delete(z);
    if (left.size) for (const m of all) {
      v.s = base; const s2 = { ...v.apply(m), turn: base.turn, ep: -1 }; v.s = s2; v.list = null; if (s2.b.indexOf(foe(c) + 'k') < 0 && this.kind !== 'anti' && this.kind !== 'horde') continue;
      for (const n of v.tries()) if (left.has(n.z) && n.x) { v.s = s2; if (FREE.includes(this.kind) || v.sound(n)) look(n); } if (!left.size) break;
    }
    return out;
  }
  /** Alle Züge, ohne zu prüfen, ob der eigene König danach im Schach steht. */
  tries() {
    const { b, turn: c, ep, bag } = this.s, e = foe(c), out = [], add = (a, z, o = {}) => out.push({ a, z, p: b[a][1], x: b[z] ? b[z][1] : '', ...o }), own = z => b[z][0] === c || b[z][0] === 'x', free = FREE.includes(this.kind);
    for (let i = 0; i < 64; i++) {
      if (b[i][0] !== c) continue; const p = b[i][1];
      if (p === 'p') {
        const up = c === 'w' ? 1 : -1, put = (z, o) => { if (z >> 3 === (c === 'w' ? 7 : 0)) for (const k of this.promos) add(i, z, { ...o, up: k }); else add(i, z, o); }, z = step(i, [0, up]);
        if (z >= 0 && !b[z]) { put(z); const y = step(z, [0, up]); if ((i >> 3 === (c === 'w' ? 1 : 6) || this.kind === 'horde' && c === 'w' && i < 8) && !b[y]) put(y); } for (const x of [-1, 1]) { const y = step(i, [x, up]); if (y < 0) continue; if (b[y][0] === e) put(y); else if (y === ep && !b[y]) put(y, { ep: true, x: 'p' }); }
      } else if ('nk'.includes(p)) { for (const d of p === 'n' ? N : K) { const z = step(i, d); if (z >= 0 && !own(z) && !(p === 'k' && b[z] && this.kind === 'atomic')) add(i, z); } } else for (const d of p === 'r' ? L : p === 'b' ? X : K) for (let z = step(i, d); z >= 0; z = step(z, d)) { if (!own(z)) add(i, z); if (b[z]) break; }
    }
    if (free || this.safe(b, b.indexOf(c + 'k'), e)) for (const x of this.castles(c)) {
      const lo = Math.min(x.k, x.r, x.kt, x.rt), hi = Math.max(x.k, x.r, x.kt, x.rt), way = (p, q) => { const o = []; for (let i = Math.min(p, q); i <= Math.max(p, q); i++) o.push(i); return o; }; if (hi - lo > 7) continue;
      if ([...way(x.k, x.kt), ...way(x.r, x.rt)].some(i => i !== x.k && i !== x.r && b[i]) || !free && way(x.k, x.kt).some(i => !this.safe(b, i, e))) continue; for (const z of this.aims(x)) out.push({ a: x.k, z, p: 'k', x: '', cs: x });
    }
    if (this.kind === 'zh') for (const p of new Set(bag[c])) for (let z = 0; z < 64; z++) if (!b[z] && (p !== 'p' || z > 7 && z < 56)) out.push({ a: -1, z, p, x: '', drop: true });
    return out;
  }
  get promos() { return this.kind === 'anti' ? ['q', 'r', 'b', 'n', 'k'] : ['q', 'r', 'b', 'n']; }
  /** Was eine Farbe im Fog of War sieht: ihre Figuren und jedes Feld, auf das sie ziehen kann. */
  sees(c) {
    const { s, list } = this, o = new Set(s.b.flatMap((x, i) => x[0] === c ? [sq(i)] : [])); if (s.turn !== c) { this.s = { ...s, turn: c, ep: -1 }; this.list = null; }
    for (const m of this.tries()) { o.add(sq(m.z)); if (m.ep) o.add(sq(m.z + (c === 'w' ? -8 : 8))); } this.s = s; this.list = list; return o;
  }
  san(m) {
    if (m.cs) return m.cs.q ? 'O-O-O' : 'O-O'; if (m.drop) return `${m.p.toUpperCase()}@${sq(m.z)}`; const x = m.x ? 'x' : ''; if (m.p === 'p') return (x ? F[m.a & 7] + x : '') + sq(m.z) + (m.up ? '=' + m.up.toUpperCase() : '');
    const o = this.legal().filter(n => !n.drop && !n.cs && n.p === m.p && n.z === m.z && n.a !== m.a), a = sq(m.a); let d = ''; if (o.length) d = !o.some(n => (n.a & 7) === (m.a & 7)) ? a[0] : !o.some(n => n.a >> 3 === m.a >> 3) ? a[1] : a; return m.p.toUpperCase() + d + x + sq(m.z);
  }
  show(m) { return { color: this.s.turn, piece: m.p, from: m.drop ? m.p.toUpperCase() + '@' : sq(m.a), to: sq(m.z), san: this.san(m), ...(m.x && { captured: m.x }), ...(m.up && { promotion: m.up }), ...(m.cs && { land: sq(m.cs.kt) }), ...(m.drop && { drop: true }) }; }
  moves({ square } = {}) { return this.legal().filter(m => !square || (m.drop ? m.p.toUpperCase() + '@' : sq(m.a)) === square).map(m => this.show(m)); }
  /** Freie Felder für die Ente. Sie darf nicht sitzen bleiben. */
  ponds() { return this.s.b.flatMap((x, i) => x ? [] : [sq(i)]); }
  /** Zweiter Teil eines Zugs im Duck Chess. Bis dahin ist wait gesetzt. */
  quack(q) { if (!this.wait || !this.ponds().includes(q)) throw new Error('Ungültiges Feld für die Ente: ' + q); const b = this.s.b.slice(), old = b.indexOf('xd'), v = this.log.at(-1).v; if (old >= 0) b[old] = ''; b[ix(q)] = 'xd'; this.s = { ...this.s, b }; this.wait = false; this.list = null; v.duck = q; v.san += ` (${q})`; this.seen.push(this.key()); return v; }
  move({ from, to, promotion, duck }) {
    if (from === '*@') return this.quack(to); if (this.wait) throw new Error('Zuerst die Ente');
    const m = this.legal().find(m => sq(m.z) === to && (m.drop ? m.p.toUpperCase() + '@' : sq(m.a)) === from && (m.up || '') === (promotion || '')); if (!m) throw new Error(`Ungültiger Zug: ${from}${to}`);
    const v = this.show(m), old = this.s; this.s = this.apply(m); this.list = null; if (this.inCheck()) { this.s.checks[old.turn]++; this.list = null; v.san += this.won() || this.isCheckmate() ? '#' : '+'; } else if (['king', 'boom', 'horde'].includes(this.won())) v.san += '#';
    if (m.x && this.kind === 'atomic') v.boom = old.b.flatMap((x, i) => x && !this.s.b[i] && i !== m.z && i !== m.a && !(m.ep && x[1] === 'p') ? [{ square: sq(i), color: x[0], type: x[1] }] : []).concat({ square: v.to, color: v.color, type: v.piece });
    if (this.kind === 'duck' && !this.won()) { this.wait = true; this.log.push({ v, old }); return duck ? this.quack(duck) : v; }
    this.log.push({ v, old }); this.seen.push(this.key()); return v;
  }
  undo() { const x = this.log.pop(); if (!x) return null; this.s = x.old; this.list = null; if (!this.wait) this.seen.pop(); this.wait = false; return x.v; }
  history({ verbose } = {}) { return this.log.map(x => verbose ? x.v : x.v.san); }
  inCheck() { if (FREE.includes(this.kind)) return false; const { b, turn } = this.s, k = b.indexOf(turn + 'k'); return k >= 0 && !this.safe(b, k, foe(turn)); }
  isCheckmate() { const s = this.s; return this.inCheck() && !(this.kind === 'hill' && this.won()) && !this.any(s); }
  any() { if (!this.won()) return this.legal().length > 0; const k = this.kind; this.list = null; this.kind = 'std'; const n = this.legal().length; this.list = null; this.kind = k; return n > 0; }
  isStalemate() { return !this.won() && !this.inCheck() && !this.legal().length; }
  isThreefoldRepetition() { const k = this.seen.at(-1); return this.seen.filter(x => x === k).length > 2; }
  /** Zu wenig Figuren gibt es nur, wo allein das Matt zählt. */
  isInsufficientMaterial() {
    const men = this.s.b.flatMap((x, i) => x && x[1] !== 'k' ? [[x[1], (i ^ i >> 3) & 1]] : []); if (['zh', 'hill', 'horde', ...FREE].includes(this.kind)) return false; if (!men.length) return true; if (['check3', 'atomic'].includes(this.kind)) return false;
    return men.length === 1 && 'nb'.includes(men[0][0]) || men.every(x => x[0] === 'b' && x[1] === men[0][1]);
  }
  /** Kann diese Farbe noch gewinnen, wenn beim anderen die Zeit abläuft? */
  canWin(c) { if (['zh', 'hill', 'horde', ...FREE].includes(this.kind)) return true; const men = this.s.b.filter(x => x[0] === c && x[1] !== 'k').map(x => x[1]).join(''); return ['check3', 'atomic'].includes(this.kind) ? !!men : !['', 'n', 'b'].includes(men); }
  /** Wie die Partie aus ist: 'mate', 'hill', 'checks', 'king', 'boom', 'horde' (wer gezogen hat, gewinnt), 'empty', 'stuck' (der andere gewinnt) oder ein Remisgrund, sonst null. */
  end() { return this.isCheckmate() ? 'mate' : this.won() || (this.isStalemate() ? ['anti', 'duck'].includes(this.kind) ? 'stuck' : 'stale' : this.isThreefoldRepetition() ? 'three' : this.isInsufficientMaterial() ? 'material' : this.kind !== 'zh' && this.s.half > 99 ? 'fifty' : null); }
  isGameOver() { return !!this.end(); }
}
