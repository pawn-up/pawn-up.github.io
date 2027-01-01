import { Chess } from './chess.js';
import { piece } from './art.js';
import { t, uci, parse } from './util.js';
import { Variant } from './variants.js';
import { landing, feel } from './sound.js';

export const SHINE = '#1BA7A6';
const FILES = 'abcdefgh', CALM = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
/** Schachbrett zum Tippen und Ziehen. onMove(uci) entscheidet, was mit einem legalen Zug passiert.
 *  ahead: Farbe, die gerade nicht dran ist, aber schon vorausziehen darf (Premoves). Die Züge warten in queue, onPre() meldet jede Änderung. */
export class Board {
  constructor(el, { onMove = () => {}, onPre = () => {} } = {}) {
    this.el = el; this.onMove = onMove; this.onPre = onPre; this.ahead = this.by = null; this.queue = []; this.fog = null; this.spots = null; this.chess = new Chess(); this.flip = false; this.locked = true; this.sel = null; this.els = new Map(); this.last = []; this.hints = [];
    el.className = 'board'; el.setAttribute('role', 'application');
    el.innerHTML = '<div class="squares"></div><div class="men"></div><div class="marks"></div>';
    this.sq = el.children[0]; this.men = el.children[1]; this.marks = el.children[2];
    el.addEventListener('pointerdown', e => this.down(e));
    el.addEventListener('pointermove', e => this.moving(e));
    el.addEventListener('pointerup', e => this.up(e));
    for (const k of ['pointercancel', 'lostpointercapture']) el.addEventListener(k, e => { if (this.drag?.id === e.pointerId) this.drop(); });
    // Sonst landet der Klick nach dem Tippen auf einem Knopf, der gerade unter den Finger gerutscht ist.
    el.addEventListener('touchend', e => { if (!e.target.closest('.promo') && e.cancelable) e.preventDefault(); }, { passive: false });
  }
  xy(s) { const f = FILES.indexOf(s[0]), r = 8 - s[1]; return this.flip ? [7 - f, 7 - r] : [f, r]; }
  at(e) {
    const b = this.el.getBoundingClientRect(); let f = Math.floor((e.clientX - b.left) / b.width * 8), r = Math.floor((e.clientY - b.top) / b.height * 8);
    if (f < 0 || r < 0 || f > 7 || r > 7) return null;
    if (this.flip) { f = 7 - f; r = 7 - r; }
    return FILES[f] + (8 - r);
  }
  set(fen, flip = false, last = '') {
    this.chess = typeof fen === 'string' ? new Chess(fen) : fen; this.flip = flip; this.last = last ? [last.slice(0, 2), last.slice(2, 4)] : []; this.sel = null; this.hints = []; this.drag = null; this.queue = []; this.spots = null;
    this.closePromo(); this.clearFx(); this.squares(); this.men.innerHTML = ''; this.els.clear(); this.sync();
  }
  /** Zeigt eine andere Stellung derselben Partie. Anders als bei set gleiten die Figuren dorthin. */
  show(chess, last = []) {
    if (this.drawn !== this.flip || !this.els.size) { this.set(chess, this.flip); this.last = last; this.mark(); return; }
    this.drop(); this.chess = chess; this.last = last; this.sel = null; this.hints = []; this.queue = []; this.spots = null; this.closePromo(); this.clearFx(); this.sync();
  }
  squares() {
    let h = ''; this.drawn = this.flip;
    for (let i = 0; i < 64; i++) {
      const c = i % 8, r = i >> 3, f = this.flip ? 7 - c : c, k = this.flip ? r + 1 : 8 - r;
      h += `<i class="${(c + r) % 2 ? 'd' : 'l'}" data-s="${FILES[f]}${k}">${c === 0 ? `<b>${k}</b>` : ''}${r === 7 ? `<u>${FILES[f]}</u>` : ''}</i>`;
    }
    this.sq.innerHTML = h;
  }
  /** Sperrt das Brett oder gibt es frei. ahead erlaubt Premoves für diese Farbe. */
  mode(locked, ahead = null) { this.locked = locked; if (this.ahead !== ahead) { this.ahead = ahead; if (ahead) this.by = ahead; this.mark(); } }
  /** Was auf dem Brett zu sehen ist: die Stellung, darauf die vorgemerkten Züge. */
  shown() {
    const v = new Map(); this.chess.board().flat().forEach(p => p && v.set(p.square, p.color + p.type));
    if (this.fog) { const see = this.chess.sees(this.fog); for (const s of [...v.keys()]) if (!see.has(s)) v.delete(s); }
    for (const u of this.queue) {
      const a = u.slice(0, 2), z = u.slice(2, 4); if (a[1] === '@') { v.set(z, this.by + a[0].toLowerCase()); continue; } const k = v.get(a), cs = k?.[1] === 'k' && this.chess.castle?.(k[0], a, z); if (cs) { v.delete(a); v.delete(cs.rook); v.set(cs.king, k); v.set(cs.to, k[0] + 'r'); continue; } if (!k || k[0] !== this.by) break; v.delete(a); v.set(z, u[4] ? k[0] + u[4] : k);
      if (k[1] === 'k' && !this.chess.castle && Math.abs(FILES.indexOf(a[0]) - FILES.indexOf(z[0])) === 2) { const h = (z[0] === 'g' ? 'h' : 'a') + a[1], r = v.get(h); if (r === k[0] + 'r') { v.delete(h); v.set((z[0] === 'g' ? 'f' : 'd') + a[1], r); } }
    }
    return v;
  }
  /** Felder, auf die eine Figur vorausziehen darf: nur was nach irgendeinem erlaubten Zug des Gegners möglich ist, also auch Decken und Zurückschlagen.
   *  Bei weiteren vorgemerkten Zügen gilt das ab der Stellung, die gerade zu sehen ist. */
  targets(s) {
    const key = [s, this.chess.fen(), this.fog, ...this.queue].join('|'); if (this.memo?.key === key) return this.memo.list;
    const men = this.shown(), all = this.reach(s), open = () => all.filter(z => this.free(s, z, men)), v = this.chess.soon ? this.chess : new Variant('std', 518, this.chess.fen());
    // Im Fog of War darf die Anzeige nichts verraten, dort zählt nur, was man selbst sieht.
    const list = all.length ? (this.fog ? null : v.soon(s, all, men)) || open() : all; this.memo = { key, list }; return list;
  }
  /** Eigene Figuren bleiben stehen und versperren den Weg, fremde können noch wegziehen. */
  free(a, z, men) {
    if (a[1] === '@') return true; const k = men.get(a), own = s => men.get(s)?.[0] === k[0], x = FILES.indexOf(a[0]), y = +a[1], dx = FILES.indexOf(z[0]) - x, dy = z[1] - y, n = Math.max(Math.abs(dx), Math.abs(dy));
    if (men.get(z) === k[0] + 'k') return false; if (k[1] === 'n') return true; if (k[1] === 'p' && !dx && own(z)) return false; if (k[1] === 'k' && n > 1 && own(z)) return false;
    for (let i = 1; i < n; i++) if (own(FILES[x + Math.sign(dx) * i] + (y + Math.sign(dy) * i))) return false; return true;
  }
  /** Alle Felder, die zur Gangart passen, egal was im Weg steht. */
  reach(s) {
    if (s[1] === '@') { const v = this.shown(), out = []; for (const f of FILES) for (let r = 1; r < 9; r++) if (!v.has(f + r) && (s[0] !== 'P' || r > 1 && r < 8)) out.push(f + r); return out; }
    const k = this.shown().get(s), f = FILES.indexOf(s[0]), r = +s[1], out = []; if (!k) return out; const up = k[0] === 'w' ? 1 : -1, home = k[0] === 'w' ? 1 : 8;
    const add = (x, y) => { if (x >= 0 && x < 8 && y > 0 && y < 9) out.push(FILES[x] + y); }, ray = (dx, dy) => { for (let i = 1; i < 8; i++) add(f + dx * i, r + dy * i); };
    if (k[1] === 'n') for (const [x, y] of [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]]) add(f + x, r + y);
    if ('rq'.includes(k[1])) { ray(1, 0); ray(-1, 0); ray(0, 1); ray(0, -1); } if ('bq'.includes(k[1])) { ray(1, 1); ray(1, -1); ray(-1, 1); ray(-1, -1); }
    if (k[1] === 'p') { add(f, r + up); add(f - 1, r + up); add(f + 1, r + up); if (r === home + up || this.chess.kind === 'horde' && r === home) add(f, r + 2 * up); }
    if (k[1] === 'k') { for (const x of [-1, 0, 1]) for (const y of [-1, 0, 1]) if (x || y) add(f + x, r + y); if (this.chess.castle) { if (this.chess.get(s)?.type === 'k') out.push(...this.chess.castleTo(k[0])); return out; } const c = this.chess.getCastlingRights(k[0]); if (s === 'e' + home) { if (c.k) add(6, r); if (c.q) add(2, r); } }
    return out;
  }
  /** Nächster vorgemerkter Zug, wenn er jetzt erlaubt ist. Sonst verfallen alle, und die Figur wackelt kurz. */
  next() {
    const u = this.queue[0], m = u && this.chess.moves({ square: u.slice(0, 2), verbose: true }).find(m => m.to === u.slice(2, 4) && (!m.promotion || m.promotion === (u[4] || 'q')));
    if (!m) { this.cancel(); if (u && this.els.get(u.slice(0, 2))?.dataset.k[0] === this.by) this.wiggle(u.slice(0, 2)); return null; } this.queue.shift(); return uci(m);
  }
  cancel() { if (!this.queue.length) return; this.queue = []; this.sel = null; this.sync(); this.onPre(); }
  /** Gleicht die Figuren auf dem Brett mit der Stellung ab; vorhandene gleiten auf ihr neues Feld. */
  sync(move) {
    const want = this.shown();
    const old = this.els; this.els = new Map();
    if (move && old.has(move.from) && want.has(move.to) && (!move.piece || old.get(move.from).dataset.k === move.color + move.piece)) { const e = old.get(move.from); old.delete(move.from); const k = want.get(move.to); if (e.dataset.k !== k) this.paint(e, k); this.els.set(move.to, e); }
    this.els.forEach(e => e.firstChild.getAnimations().forEach(a => a.cancel())); old.forEach(e => e.firstChild.getAnimations().forEach(a => a.cancel()));
    for (const [s, k] of want) if (!this.els.has(s) && old.get(s)?.dataset.k === k) { this.els.set(s, old.get(s)); old.delete(s); }
    for (const [s, k] of want) if (!this.els.has(s)) {
      let from = null; for (const [o, e] of old) if (e.dataset.k === k) { from = o; break; }
      if (from) { this.els.set(s, old.get(from)); old.delete(from); } else { const e = document.createElement('div'); e.className = 'man'; this.paint(e, k); this.men.append(e); this.els.set(s, e); }
    }
    for (const e of old.values()) this.vanish(e, !!move);
    for (const [s, e] of this.els) { if (e.classList.contains('drag') && this.drag?.s === s) continue; const [x, y] = this.xy(s); e.style.transform = `translate(${x * 100}%,${y * 100}%)`; }
    const names = { p: t('Bauer', 'pawn'), n: t('Springer', 'knight'), b: t('Läufer', 'bishop'), r: t('Turm', 'rook'), q: t('Dame', 'queen'), k: t('König', 'king'), d: t('Ente', 'duck') };
    const side = c => t(c === 'w' ? 'Weiß' : 'Schwarz', c === 'w' ? 'White' : 'Black');
    this.el.setAttribute('aria-label', [...want].map(([s, k]) => `${k[0] === 'x' ? '' : side(k[0]) + ' '}${names[k[1]]} ${s}`).join(', '));
    this.mark();
  }
  vanish(e, soft) { if (!soft || CALM()) { e.remove(); return; } e.classList.add('gone'); e.firstChild.animate([{ transform: 'none', opacity: 1 }, { transform: 'scale(1.18)', opacity: .9, offset: .35 }, { transform: 'scale(.3)', opacity: 0 }], { duration: 260, easing: 'ease-in' }).onfinish = () => e.remove(); }
  svg(s) { return this.els.get(s)?.firstChild; }
  /** Figuren setzen sich Reihe für Reihe aufs Brett. */
  intro() { if (CALM()) return; for (const [s, e] of this.els) { const [x, y] = this.xy(s); e.firstChild.animate([{ transform: 'translateY(-55%) scale(1.25)', opacity: 0 }, { transform: 'translateY(4%) scale(.97)', opacity: 1, offset: .7 }, { transform: 'none', opacity: 1 }], { duration: 380, delay: x * 22 + (y > 3 ? 7 - y : y) * 45, easing: 'cubic-bezier(.3,.8,.4,1)', fill: 'backwards' }); } }
  /** Der mattgesetzte König kippt um und bleibt liegen. */
  topple(s) { const e = this.svg(s); if (!e) return; e.style.transformOrigin = '50% 62%'; e.animate([{ transform: 'none' }, { transform: 'rotate(-7deg)', offset: .18, easing: 'ease-in' }, { transform: 'rotate(94deg)', offset: .62, easing: 'ease-out' }, { transform: 'rotate(84deg)', offset: .78, easing: 'ease-in' }, { transform: 'rotate(94deg)' }], { duration: CALM() ? 1 : 900, delay: CALM() ? 0 : 160, fill: 'forwards' }); }
  /** Welle und Zeichen auf einem Feld, etwa ✓ für einen richtigen Zug. */
  badge(s, color, sign) {
    this.fx?.remove(); const [x, y] = this.xy(s), d = this.fx = document.createElement('div'); d.className = 'fx'; d.style.cssText = `left:${x * 12.5}%;top:${y * 12.5}%;--c:${color}`; d.innerHTML = `<i></i><b class="${x === 7 ? 'in' : ''} ${y === 0 ? 'low' : ''}">${sign}</b>`; this.el.append(d);
    if (!CALM()) { d.firstChild.animate([{ transform: 'scale(.4)', opacity: .75 }, { transform: 'scale(2.1)', opacity: 0 }], { duration: 520, easing: 'ease-out', fill: 'forwards' }); d.lastChild.animate([{ transform: 'scale(0)' }, { transform: 'scale(1.25)', offset: .6 }, { transform: 'scale(1)' }], { duration: 300, delay: 90, easing: 'ease-out', fill: 'backwards' }); } else d.firstChild.remove();
  }
  /** Brillanter Zug: Licht läuft über das Feld, Funken fliegen heraus. */
  shine(s) {
    this.badge(s, SHINE, '!!'); if (CALM()) return; const [x, y] = this.xy(s), d = document.createElement('div'); d.className = 'spark'; d.style.cssText = `left:${x * 12.5}%;top:${y * 12.5}%`; d.innerHTML = '<u></u>' + '<i></i>'.repeat(12); this.el.append(d);
    d.firstChild.animate([{ transform: 'translateX(-120%) skewX(-18deg)' }, { transform: 'translateX(260%) skewX(-18deg)' }], { duration: 620, delay: 120, easing: 'ease-in-out', fill: 'both' });
    [...d.children].slice(1).forEach((e, i) => { const a = i / 12 * 6.283, r = i % 2 ? 150 : 105; e.animate([{ transform: 'translate(-50%,-50%) scale(0)', opacity: 1 }, { transform: `translate(calc(-50% + ${Math.cos(a) * r}px * .4), calc(-50% + ${Math.sin(a) * r}px * .4)) scale(1)`, opacity: 1, offset: .55 }, { transform: `translate(calc(-50% + ${Math.cos(a) * r}px * .55), calc(-50% + ${Math.sin(a) * r}px * .55)) scale(0)`, opacity: 0 }], { duration: 780, delay: 60 + i * 14, easing: 'cubic-bezier(.15,.7,.3,1)', fill: 'both' }); });
    this.svg(s)?.animate([{ transform: 'none' }, { transform: 'translateY(-16%) scale(1.22)', offset: .4 }, { transform: 'none' }], { duration: 640, easing: 'ease-in-out' }); setTimeout(() => d.remove(), 1100);
  }
  wiggle(s) { if (!CALM()) this.svg(s)?.animate([0, -11, 9, -7, 4, 0].map(x => ({ transform: `rotate(${x}deg)` })), { duration: 420, delay: 130, easing: 'ease-in-out' }); }
  shake() { if (!CALM()) this.el.animate([0, -7, 6, -4, 2, 0].map(x => ({ transform: `translateX(${x}px)` })), { duration: 340 }); }
  paint(e, k) { e.dataset.k = k; e.innerHTML = piece(k[1], k[0] === 'w'); }
  mark() {
    const chk = this.chess.inCheck() ? this.chess.findPiece({ type: 'k', color: this.chess.turn() })[0] : null;
    const see = this.fog && this.chess.sees(this.fog); this.onMark?.(); for (const i of this.sq.children) { const s = i.dataset.s; i.classList.toggle('sel', s === this.sel || this.hints.includes(s)); i.classList.toggle('fog', !!see && !see.has(s)); i.classList.toggle('last', this.last.includes(s) && (!see || see.has(s))); i.classList.toggle('pre', this.queue.some(u => u.slice(0, 2) === s || u.slice(2, 4) === s)); i.classList.toggle('chk', s === chk); }
    const v = this.sel && this.shown(); this.marks.innerHTML = this.spots ? this.spots.list.map(s => { const [x, y] = this.xy(s); return `<i style="left:${x * 12.5}%;top:${y * 12.5}%"></i>`; }).join('') : this.sel ? [...new Set(this.ahead ? this.targets(this.sel) : this.chess.moves({ square: this.sel, verbose: true }).map(m => m.to))].map(s => { const [x, y] = this.xy(s); return `<i class="${v.has(s) ? 'hit' : ''}" style="left:${x * 12.5}%;top:${y * 12.5}%"></i>`; }).join('') : '';
  }
  play(u) {
    const m = this.chess.move(parse(u)); landing(this.carried || CALM() ? 0 : 90); // Der Ton kommt, wenn die Figur aufsetzt
    const z = m.land || m.to; this.last = [m.from, m.to]; this.hints = []; this.clearFx();
    // Wer beim Vorausziehen gerade eine Figur hält, behält sie, solange sie noch da steht.
    if (this.sel && !(this.by && (this.sel[1] === '@' ? this.stock(this.by, this.sel[0].toLowerCase()) : this.shown().get(this.sel)?.[0] === this.by))) { this.sel = null; this.drop(); } this.sync(z === m.to ? m : { ...m, to: z });
    if (!CALM()) this.svg(z)?.animate([{ transform: m.drop ? 'scale(1.6)' : 'none' }, { transform: `scale(${m.captured ? 1.2 : 1.12})`, offset: .45 }, { transform: 'none' }], { duration: 230 });
    if (m.boom) this.blast(z); if (this.chess.isCheckmate()) this.topple(this.chess.findPiece({ type: 'k', color: this.chess.turn() })[0]);
    return m;
  }
  /** Lässt ein freies Feld antippen, etwa für die Ente. */
  spot(list, done) { this.spots = { list, done }; this.sel = null; this.mark(); }
  /** Zweiter Teil im Duck Chess: Die Ente schwimmt auf ihr neues Feld. */
  duck(s) { this.spots = null; this.chess.quack(s); this.sync(); if (!CALM()) this.svg(s)?.animate([{ transform: 'none' }, { transform: 'translateY(-14%) rotate(-9deg)', offset: .4 }, { transform: 'rotate(6deg)', offset: .7 }, { transform: 'none' }], { duration: 420, easing: 'ease-in-out' }); }
  /** Explosion im Atomic. */
  blast(s) {
    if (CALM()) return; const [x, y] = this.xy(s), d = document.createElement('div'); d.className = 'blast'; d.style.cssText = `left:${x * 12.5}%;top:${y * 12.5}%`; d.innerHTML = '<b></b><i></i>'; this.el.append(d);
    d.firstChild.animate([{ transform: 'scale(.2)', opacity: 1 }, { transform: 'scale(1)', opacity: .95, offset: .35 }, { transform: 'scale(1.15)', opacity: 0 }], { duration: 520, easing: 'ease-out', fill: 'both' }); d.lastChild.animate([{ transform: 'scale(.3)', opacity: .9 }, { transform: 'scale(1.35)', opacity: 0 }], { duration: 640, easing: 'cubic-bezier(.1,.7,.3,1)', fill: 'both' }).onfinish = () => d.remove(); this.shake();
  }
  /** Pfeil von Feld zu Feld: Rot zeigt die Strafe, Grün den besseren Zug. */
  arrow(u, color) {
    this.arr?.remove(); const p = s => this.xy(s).map(v => v * 100 + 50), [x, y] = p(u.slice(0, 2)), [X, Y] = p(u.slice(2, 4)), n = Math.hypot(X - x, Y - y), a = (X - x) / n, c = (Y - y) / n, q = (l, w) => `${x + a * l - c * w},${y + c * l + a * w}`, d = this.arr = document.createElement('div'); d.className = 'arr';
    d.innerHTML = `<svg viewBox="0 0 800 800"><polygon fill="${color}" points="${q(28, 10)} ${q(n - 36, 10)} ${q(n - 36, 28)} ${q(n + 6, 0)} ${q(n - 36, -28)} ${q(n - 36, -10)} ${q(28, -10)}"/></svg>`; this.el.append(d); if (!CALM()) d.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200 });
  }
  clearFx() { this.fx?.remove(); this.fx = null; this.arr?.remove(); this.arr = null; }
  undo() { this.clearFx(); const m = this.chess.undo(); const h = this.chess.history({ verbose: true }).at(-1); this.last = h ? [h.from, h.to] : []; this.sel = null; this.hints = []; this.sync(m ? { from: m.to, to: m.from } : null); return m; }
  hint(...s) { this.hints = s; this.mark(); }
  /** Wie viele Figuren dieser Art noch im Vorrat sind (Crazyhouse), ohne die schon vorgemerkten. */
  stock(c, p) { return [...this.chess.bag?.(c) || ''].filter(x => x === p).length - (c === this.by ? this.queue.filter(u => u.slice(0, 2) === p.toUpperCase() + '@').length : 0); }
  /** Nimmt eine Figur aus dem Vorrat in die Hand. */
  hold(p) { const s = p && p.toUpperCase() + '@'; if (s && (this.locked && !this.ahead || this.stock(this.ahead || this.chess.turn(), p) < 1)) return false; this.closePromo(); this.sel = s || null; this.mark(); return true; }
  own(s) { return !!s && (this.ahead ? this.shown().get(s)?.[0] === this.ahead : this.chess.get(s)?.color === this.chess.turn()); }
  try(from, to) {
    if (this.ahead) {
      if (this.queue.length > 19 || !this.targets(from).includes(to)) return false; this.sel = null; const put = k => { if (!this.ahead) { if (this.own(from)) this.finish(from, to, k); return; } this.queue.push(from + to + k); this.sync(); this.onPre(); };
      if (this.shown().get(from)?.[1] === 'p' && '18'.includes(to[1])) { this.mark(); this.promo(this.ahead, put); } else put(''); return true;
    }
    const ms = this.chess.moves({ square: from, verbose: true }).filter(m => m.to === to);
    if (!ms.length) return false;
    this.sel = null; this.mark();
    if (ms[0].promotion) this.promo(ms[0].color, k => this.finish(from, to, k)); else this.onMove(uci(ms[0]));
    return true;
  }
  finish(from, to, k) { const m = this.chess.moves({ square: from, verbose: true }).find(m => m.to === to && m.promotion === k); if (m) this.onMove(uci(m)); }
  promo(color, done) {
    const d = this.pick = document.createElement('div'); d.className = 'promo'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-label', t('Umwandeln in', 'Promote to'));
    d.innerHTML = (this.chess.promos || ['q', 'r', 'b', 'n']).map(k => `<button data-k="${k}" aria-label="${{ k: t('König', 'King'), q: t('Dame', 'Queen'), r: t('Turm', 'Rook'), b: t('Läufer', 'Bishop'), n: t('Springer', 'Knight') }[k]}">${piece(k, color === 'w')}</button>`).join('');
    d.addEventListener('pointerdown', e => e.stopPropagation());
    d.onclick = e => { const k = e.target.closest('button')?.dataset.k; if (!k) return; this.closePromo(); done(k); };
    this.el.append(d);
  }
  closePromo() { this.pick?.remove(); this.pick = null; }
  down(e) {
    if (this.pick) { this.closePromo(); return; }
    if (this.locked && !this.ahead) return;
    if (this.drag && this.drag.id !== e.pointerId) return; // ein zweiter Finger stört nicht
    const s = this.at(e); if (this.spots) { if (this.spots.list.includes(s)) this.spots.done(s); return; }
    // Beim Vorausziehen wählt ein Tippen auf eine eigene Figur diese aus. Decken geht durch Ziehen.
    if (this.sel && s !== this.sel && !(this.ahead && this.own(s)) && this.try(this.sel, s)) return;
    if (!this.own(s)) { if (this.ahead && !this.sel) this.cancel(); this.sel = null; this.mark(); return; }
    if (this.sel !== s) feel('grab'); this.drag = { s, id: e.pointerId, again: this.sel === s, x: e.clientX, y: e.clientY, on: false };
    this.sel = s; this.mark(); try { this.el.setPointerCapture(e.pointerId); } catch { /* Zeiger schon weg */ }
  }
  moving(e) {
    const d = this.drag; if (!d || d.id !== e.pointerId || !this.els.has(d.s)) return;
    const b = this.el.getBoundingClientRect(), q = b.width / 8, m = this.els.get(d.s);
    if (!d.on && Math.hypot(e.clientX - d.x, e.clientY - d.y) > q / 5) { d.on = true; m.classList.add('drag'); m.classList.toggle('touch', e.pointerType !== 'mouse'); d.trace = m.cloneNode(true); d.trace.className = 'man trace'; const [x, y] = this.xy(d.s); d.trace.style.transform = `translate(${x * 100}%,${y * 100}%)`; this.men.prepend(d.trace); }
    if (!d.on) return; m.style.transform = `translate(${e.clientX - b.left - q / 2}px,${e.clientY - b.top - q / 2}px)`; // Größe und Abstand zum Finger wachsen weich, siehe .man.drag in style.css
    const z = this.at(e), ok = z && z !== d.s && (d.to ||= new Set(this.ahead ? this.targets(d.s) : this.chess.moves({ square: d.s, verbose: true }).map(x => x.to))).has(z); if (d.over !== (ok ? z : null)) { d.over = ok ? z : null; for (const i of this.sq.children) i.classList.toggle('over', i.dataset.s === d.over); }
  }
  up(e) {
    const d = this.drag; if (!d || d.id !== e.pointerId) return; this.drop();
    const s = this.at(e); this.carried = d.on;
    if (d.on) { if (s !== d.s && !(s && this.try(d.s, s))) { this.sel = null; this.mark(); } } else if (d.again) { this.sel = null; this.mark(); }
    this.carried = false;
  }
  drop() { const d = this.drag; this.drag = null; d?.trace?.remove(); if (d?.over) for (const i of this.sq.children) i.classList.remove('over'); const m = d && this.els.get(d.s); if (m) { m.classList.remove('drag', 'touch'); const [x, y] = this.xy(d.s); m.style.transform = `translate(${x * 100}%,${y * 100}%)`; } }
}
