// Lädt die 3D-Bühne erst, wenn sie gebraucht wird, damit der Start schnell bleibt.
let mod = null, want = 0, here = null;
const load = () => mod ||= import('./stage.js').then(m => here = m).catch(() => null);
export const stage = {
  show(img, name, opt) { const n = ++want; load().then(m => { if (m && n === want && img?.isConnected) requestAnimationFrame(() => n === want && img.isConnected && m.show(img, name === 'coach' ? 'gold' : name, opt)); }); },
  /** Die Figur lässt sich umwerfen, indem man sie gedrückt hält. Liefert false, wenn das hier nicht geht. */
  hold(opt) { const n = want; return load().then(m => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => r(n === want && !!m?.hold(opt)))))); },
  push() { here?.push(); },
  /** Standbild der Figur, wie sie gerade zu sehen ist. */
  snap: () => here?.snap() || null,
  hide() { want++; if (mod) load().then(m => m?.hide()); },
  fall() { const n = want; load().then(m => requestAnimationFrame(() => requestAnimationFrame(() => n === want && m?.fall()))); },
};
const CALM = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
/** Ein geschlossenes Fenster gleitet als Abbild hinaus. Das echte ist sofort weg, damit es weitergehen kann. */
export function leave(d, from = 0) {
  if (CALM() || !d.isConnected || document.hidden) return; const r = d.getBoundingClientRect(), g = document.createElement('div'), pic = d.querySelector('canvas.stage') && stage.snap(); g.className = 'leave'; g.setAttribute('aria-hidden', 'true'); g.inert = true;
  const box = d.firstElementChild.cloneNode(true); box.querySelectorAll('[id]').forEach(e => e.removeAttribute('id')); box.querySelectorAll('canvas.stage').forEach(e => { if (pic) { pic.style.cssText = e.style.cssText; e.replaceWith(pic); } else { e.previousElementSibling.style.opacity = ''; e.remove(); } });
  const s = document.createElement('div'); s.className = 'sheetbox'; s.style.cssText = `left:${r.left}px;top:${r.top - from}px;width:${r.width}px;height:${r.height}px`; s.append(box); g.innerHTML = '<u></u>'; g.append(s); document.body.append(g);
  const centred = r.bottom - from < innerHeight - 8, o = { duration: 210, easing: 'cubic-bezier(.3,0,.8,.15)', fill: 'forwards' };
  g.firstChild.animate([{ opacity: Math.max(.2, 1 - from / r.height) }, { opacity: 0 }], o); s.animate(centred ? [{ transform: `translateY(${from}px)`, opacity: 1 }, { transform: `translateY(${from + 60}px) scale(.96)`, opacity: 0 }] : [{ transform: `translateY(${from}px)` }, { transform: 'translateY(105%)' }], o).onfinish = () => g.remove(); setTimeout(() => g.remove(), 400);
}
/** Fenster folgen dem Finger nach unten und schließen sich, wenn man weit genug oder schnell genug wischt. */
export function swipe(d) {
  // Ist das Fenster höher als der Bildschirm, gehört der Finger dem Scrollen
  const fit = new ResizeObserver(() => d.toggleAttribute('data-long', d.scrollHeight > d.clientHeight + 1)); fit.observe(d); d.addEventListener('close', () => fit.disconnect());
  let p = null; const end = (e, done) => {
    if (!p || e.pointerId !== p.id) return; const { y, on, v } = p; p = null; if (!on) return; d.swiped = Date.now();
    if (done && (y > Math.min(140, d.clientHeight * .3) || v > .5 && y > 20)) { d.style.transform = ''; leave(d, y); d.shut(); return; }
    d.style.transform = ''; if (!CALM()) d.animate([{ transform: `translateY(${y}px)` }, { transform: 'none' }], { duration: 315, easing: 'cubic-bezier(.2,.9,.3,1)' });
  };
  d.addEventListener('pointerdown', e => { if (p || 'long' in d.dataset || e.pointerType === 'mouse' || e.target.closest('input,canvas.stage')) return; p = { id: e.pointerId, x: e.clientX, y0: e.clientY, y: 0, v: 0, t: e.timeStamp, on: false }; });
  d.addEventListener('pointermove', e => {
    if (!p || e.pointerId !== p.id) return; const y = e.clientY - p.y0; if (!p.on) { if (Math.abs(e.clientX - p.x) > 12 && Math.abs(y) < 12) { p = null; return; } if (y < 10) return; p.on = true; p.y0 += 10; try { d.setPointerCapture(e.pointerId); } catch { /* Zeiger schon weg */ } }
    const n = Math.max(0, e.clientY - p.y0), dt = e.timeStamp - p.t; if (dt > 0) p.v = .7 * (n - p.y) / dt + .3 * p.v; p.t = e.timeStamp; p.y = n; d.style.transform = `translateY(${n}px)`;
  });
  d.addEventListener('pointerup', e => end(e, true)); d.addEventListener('pointercancel', e => end(e, false));
}
/** Zählt eine Zahl sichtbar hoch oder runter. */
export function count(el, from, to) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || from === to) { el.textContent = to; return; }
  const t0 = performance.now(), f = now => { const k = Math.min(1, (now - t0) / 650); el.textContent = Math.round(from + (to - from) * (1 - (1 - k) ** 3)); if (k < 1 && el.isConnected) requestAnimationFrame(f); }; f(t0);
}
