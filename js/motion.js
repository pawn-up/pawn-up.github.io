// Lädt die 3D-Bühne erst, wenn sie gebraucht wird, damit der Start schnell bleibt.
let mod = null, want = 0;
const load = () => mod ||= import('./stage.js').catch(() => null);
export const stage = {
  show(img, name, opt) { const n = ++want; load().then(m => { if (m && n === want && img?.isConnected) requestAnimationFrame(() => n === want && img.isConnected && m.show(img, name === 'coach' ? 'gold' : name, opt)); }); },
  hide() { want++; if (mod) load().then(m => m?.hide()); },
  fall() { const n = want; load().then(m => requestAnimationFrame(() => requestAnimationFrame(() => n === want && m?.fall()))); },
};
/** Zählt eine Zahl sichtbar hoch oder runter. */
export function count(el, from, to) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || from === to) { el.textContent = to; return; }
  const t0 = performance.now(), f = now => { const k = Math.min(1, (now - t0) / 650); el.textContent = Math.round(from + (to - from) * (1 - (1 - k) ** 3)); if (k < 1 && el.isConnected) requestAnimationFrame(f); }; f(t0);
}
