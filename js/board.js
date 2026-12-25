import { Chess } from './chess.js';
import { piece } from './art.js';
import { t, uci } from './util.js';

const FILES = 'abcdefgh';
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
    this.closePromo(); this.squares(); this.men.innerHTML = ''; this.els.clear(); this.sync();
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
    for (const [s, k] of want) if (!this.els.has(s) && old.get(s)?.dataset.k === k) { this.els.set(s, old.get(s)); old.delete(s); }
    for (const [s, k] of want) if (!this.els.has(s)) {
      let from = null; for (const [o, e] of old) if (e.dataset.k === k) { from = o; break; }
      if (from) { this.els.set(s, old.get(from)); old.delete(from); } else { const e = document.createElement('div'); e.className = 'man'; this.paint(e, k); this.men.append(e); this.els.set(s, e); }
    }
    for (const e of old.values()) e.remove();
    for (const [s, e] of this.els) { const [x, y] = this.xy(s); e.style.transform = `translate(${x * 100}%,${y * 100}%)`; }
    const names = { p: t('Bauer', 'pawn'), n: t('Springer', 'knight'), b: t('Läufer', 'bishop'), r: t('Turm', 'rook'), q: t('Dame', 'queen'), k: t('König', 'king') };
    const side = c => t(c === 'w' ? 'Weiß' : 'Schwarz', c === 'w' ? 'White' : 'Black');
    this.el.setAttribute('aria-label', [...want].map(([s, k]) => `${side(k[0])} ${names[k[1]]} ${s}`).join(', '));
    this.mark();
  }
  paint(e, k) { e.dataset.k = k; e.innerHTML = piece(k[1], k[0] === 'w'); }
  mark() {
    const chk = this.chess.inCheck() ? this.chess.findPiece({ type: 'k', color: this.chess.turn() })[0] : null;
    for (const i of this.sq.children) { const s = i.dataset.s; i.classList.toggle('sel', s === this.sel || this.hints.includes(s)); i.classList.toggle('last', this.last.includes(s)); i.classList.toggle('chk', s === chk); }
    this.marks.innerHTML = this.sel ? [...new Set(this.chess.moves({ square: this.sel, verbose: true }).map(m => m.to))].map(s => { const [x, y] = this.xy(s); return `<i class="${this.chess.get(s) ? 'hit' : ''}" style="left:${x * 12.5}%;top:${y * 12.5}%"></i>`; }).join('') : '';
  }
  play(u) {
    const m = this.chess.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
    this.last = [m.from, m.to]; this.sel = null; this.hints = []; this.sync(m); return m;
  }
  undo() { const m = this.chess.undo(); const h = this.chess.history({ verbose: true }).at(-1); this.last = h ? [h.from, h.to] : []; this.sel = null; this.hints = []; this.sync(m ? { from: m.to, to: m.from } : null); return m; }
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
/** Kleines unbewegliches Brett für Vorschauen. */
export const mini = (fen, flip) => { const c = new Chess(fen, { skipValidation: true }); let h = ''; const b = c.board().flat(); if (flip) b.reverse(); b.forEach((p, i) => { h += `<i class="${(i % 8 + (i >> 3)) % 2 ? 'd' : 'l'}">${p ? piece(p.type, p.color === 'w') : ''}</i>`; }); return `<span class="mini" aria-hidden="true">${h}</span>`; };
