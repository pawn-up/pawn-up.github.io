import { Chess } from './chess.js';
import { piece } from './art.js';
import { t, uci } from './util.js';

export const SHINE = '#1BA7A6';
const FILES = 'abcdefgh', CALM = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
/** Schachbrett zum Tippen und Ziehen. onMove(uci) entscheidet, was mit einem legalen Zug passiert. */
export class Board {
  constructor(el, { onMove = () => {} } = {}) {
    this.el = el; this.onMove = onMove; this.chess = new Chess(); this.flip = false; this.locked = true; this.sel = null; this.els = new Map(); this.last = []; this.hints = [];
    el.className = 'board'; el.setAttribute('role', 'application');
    el.innerHTML = '<div class="squares"></div><div class="men"></div><div class="marks"></div>';
    this.sq = el.children[0]; this.men = el.children[1]; this.marks = el.children[2];
    el.addEventListener('pointerdown', e => this.down(e));
    el.addEventListener('pointermove', e => this.moving(e));
    el.addEventListener('pointerup', e => this.up(e));
    el.addEventListener('pointercancel', () => this.drop());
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
    this.chess = new Chess(fen); this.flip = flip; this.last = last ? [last.slice(0, 2), last.slice(2, 4)] : []; this.sel = null; this.hints = [];
    this.closePromo(); this.clearFx(); this.squares(); this.men.innerHTML = ''; this.els.clear(); this.sync();
  }
  squares() {
    let h = '';
    for (let i = 0; i < 64; i++) {
      const c = i % 8, r = i >> 3, f = this.flip ? 7 - c : c, k = this.flip ? r + 1 : 8 - r;
      h += `<i class="${(c + r) % 2 ? 'd' : 'l'}" data-s="${FILES[f]}${k}">${c === 0 ? `<b>${k}</b>` : ''}${r === 7 ? `<u>${FILES[f]}</u>` : ''}</i>`;
    }
    this.sq.innerHTML = h;
  }
  /** Gleicht die Figuren auf dem Brett mit der Stellung ab; vorhandene gleiten auf ihr neues Feld. */
  sync(move) {
    const want = new Map(); this.chess.board().flat().forEach(p => p && want.set(p.square, p.color + p.type));
    const old = this.els; this.els = new Map();
    if (move && old.has(move.from)) { const e = old.get(move.from); old.delete(move.from); const k = want.get(move.to); if (e.dataset.k !== k) this.paint(e, k); this.els.set(move.to, e); }
    this.els.forEach(e => e.firstChild.getAnimations().forEach(a => a.cancel())); old.forEach(e => e.firstChild.getAnimations().forEach(a => a.cancel()));
    for (const [s, k] of want) if (!this.els.has(s) && old.get(s)?.dataset.k === k) { this.els.set(s, old.get(s)); old.delete(s); }
    for (const [s, k] of want) if (!this.els.has(s)) {
      let from = null; for (const [o, e] of old) if (e.dataset.k === k) { from = o; break; }
      if (from) { this.els.set(s, old.get(from)); old.delete(from); } else { const e = document.createElement('div'); e.className = 'man'; this.paint(e, k); this.men.append(e); this.els.set(s, e); }
    }
    for (const e of old.values()) this.vanish(e, !!move);
    for (const [s, e] of this.els) { const [x, y] = this.xy(s); e.style.transform = `translate(${x * 100}%,${y * 100}%)`; }
    const names = { p: t('Bauer', 'pawn'), n: t('Springer', 'knight'), b: t('Läufer', 'bishop'), r: t('Turm', 'rook'), q: t('Dame', 'queen'), k: t('König', 'king') };
    const side = c => t(c === 'w' ? 'Weiß' : 'Schwarz', c === 'w' ? 'White' : 'Black');
    this.el.setAttribute('aria-label', [...want].map(([s, k]) => `${side(k[0])} ${names[k[1]]} ${s}`).join(', '));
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
  shake() { if (!CALM()) this.el.animate([0, -7, 6, -4, 2, 0].map(x => ({ transform: `translateX(${x}px)` })), { duration: 340 }); }
  paint(e, k) { e.dataset.k = k; e.innerHTML = piece(k[1], k[0] === 'w'); }
  mark() {
    const chk = this.chess.inCheck() ? this.chess.findPiece({ type: 'k', color: this.chess.turn() })[0] : null;
    for (const i of this.sq.children) { const s = i.dataset.s; i.classList.toggle('sel', s === this.sel || this.hints.includes(s)); i.classList.toggle('last', this.last.includes(s)); i.classList.toggle('chk', s === chk); }
    this.marks.innerHTML = this.sel ? [...new Set(this.chess.moves({ square: this.sel, verbose: true }).map(m => m.to))].map(s => { const [x, y] = this.xy(s); return `<i class="${this.chess.get(s) ? 'hit' : ''}" style="left:${x * 12.5}%;top:${y * 12.5}%"></i>`; }).join('') : '';
  }
  play(u) {
    const m = this.chess.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
    this.last = [m.from, m.to]; this.sel = null; this.hints = []; this.clearFx(); this.sync(m);
    if (!CALM()) this.svg(m.to).animate([{ transform: 'none' }, { transform: `scale(${m.captured ? 1.2 : 1.12})`, offset: .45 }, { transform: 'none' }], { duration: 230 });
    if (this.chess.isCheckmate()) this.topple(this.chess.findPiece({ type: 'k', color: this.chess.turn() })[0]);
    return m;
  }
  /** Pfeil von Feld zu Feld: Rot zeigt die Strafe, Grün den besseren Zug. */
  arrow(u, color) {
    this.arr?.remove(); const p = s => this.xy(s).map(v => v * 100 + 50), [x, y] = p(u.slice(0, 2)), [X, Y] = p(u.slice(2, 4)), n = Math.hypot(X - x, Y - y), a = (X - x) / n, c = (Y - y) / n, q = (l, w) => `${x + a * l - c * w},${y + c * l + a * w}`, d = this.arr = document.createElement('div'); d.className = 'arr';
    d.innerHTML = `<svg viewBox="0 0 800 800"><polygon fill="${color}" points="${q(28, 10)} ${q(n - 36, 10)} ${q(n - 36, 28)} ${q(n + 6, 0)} ${q(n - 36, -28)} ${q(n - 36, -10)} ${q(28, -10)}"/></svg>`; this.el.append(d); if (!CALM()) d.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200 });
  }
  clearFx() { this.fx?.remove(); this.fx = null; this.arr?.remove(); this.arr = null; }
  undo() { this.clearFx(); const m = this.chess.undo(); const h = this.chess.history({ verbose: true }).at(-1); this.last = h ? [h.from, h.to] : []; this.sel = null; this.hints = []; this.sync(m ? { from: m.to, to: m.from } : null); return m; }
  hint(...s) { this.hints = s; this.mark(); }
  own(s) { const p = s && this.chess.get(s); return p && p.color === this.chess.turn(); }
  try(from, to) {
    const ms = this.chess.moves({ square: from, verbose: true }).filter(m => m.to === to);
    if (!ms.length) return false;
    this.sel = null; this.mark();
    if (ms[0].promotion) this.promo(ms); else this.onMove(uci(ms[0]));
    return true;
  }
  promo(ms) {
    const d = this.pick = document.createElement('div'); d.className = 'promo'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-label', t('Umwandeln in', 'Promote to'));
    d.innerHTML = ['q', 'r', 'b', 'n'].map(k => `<button data-k="${k}" aria-label="${{ q: t('Dame', 'Queen'), r: t('Turm', 'Rook'), b: t('Läufer', 'Bishop'), n: t('Springer', 'Knight') }[k]}">${piece(k, ms[0].color === 'w')}</button>`).join('');
    d.addEventListener('pointerdown', e => e.stopPropagation());
    d.onclick = e => { const k = e.target.closest('button')?.dataset.k; if (!k) return; this.closePromo(); this.onMove(uci(ms.find(m => m.promotion === k))); };
    this.el.append(d);
  }
  closePromo() { this.pick?.remove(); this.pick = null; }
  down(e) {
    if (this.pick) { this.closePromo(); return; }
    if (this.locked) return;
    const s = this.at(e);
    if (this.sel && s !== this.sel && this.try(this.sel, s)) return;
    if (!this.own(s)) { this.sel = null; this.mark(); return; }
    this.drag = { s, again: this.sel === s, x: e.clientX, y: e.clientY, on: false };
    this.sel = s; this.mark(); try { this.el.setPointerCapture(e.pointerId); } catch { /* Zeiger schon weg */ }
  }
  moving(e) {
    const d = this.drag; if (!d) return;
    const b = this.el.getBoundingClientRect(), q = b.width / 8, m = this.els.get(d.s);
    if (!d.on && Math.hypot(e.clientX - d.x, e.clientY - d.y) > q / 5) { d.on = true; m.classList.add('drag'); }
    if (d.on) m.style.transform = `translate(${e.clientX - b.left - q / 2}px,${e.clientY - b.top - q * (e.pointerType === 'mouse' ? .5 : .95)}px) scale(${e.pointerType === 'mouse' ? 1.1 : 1.5})`;
  }
  up(e) {
    const d = this.drag; if (!d) return; this.drop();
    const s = this.at(e);
    if (d.on) { if (s !== d.s && !(s && this.try(d.s, s))) { this.sel = null; this.mark(); } } else if (d.again) { this.sel = null; this.mark(); }
  }
  drop() { const d = this.drag; this.drag = null; const m = d && this.els.get(d.s); if (m) { m.classList.remove('drag'); const [x, y] = this.xy(d.s); m.style.transform = `translate(${x * 100}%,${y * 100}%)`; } }
}
