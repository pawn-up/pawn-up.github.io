// Kleine Helfer: Sprache, Speicher, HTML.
const mem = {};
export const store = {
  get(k, d) { try { const v = localStorage.getItem('pu.' + k); return v === null ? (k in mem ? mem[k] : d) : JSON.parse(v); } catch { return k in mem ? mem[k] : d; } },
  set(k, v) { mem[k] = v; try { localStorage.setItem('pu.' + k, JSON.stringify(v)); } catch { /* ohne Speicher weiter */ } if (k === 'game' || k === 'coach' || k === 'rating') this.set('at', { ...this.get('at', {}), [k]: Date.now() }); this.changed?.(k); },
  drop(k) { delete mem[k]; try { localStorage.removeItem('pu.' + k); } catch { /* ohne Speicher weiter */ } },
  changed: null, // hört der Abgleich mit
};
export const lang = () => { const l = store.get('lang', 'auto'); return l !== 'auto' ? l : (navigator.language || 'de').startsWith('de') ? 'de' : 'en'; };
export const t = (de, en) => lang() === 'de' ? de : en;
export const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const wait = ms => new Promise(r => setTimeout(r, ms));
export const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const shift = (n, d = new Date()) => { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, 12); return x; };
export const uci = m => m.from + m.to + (m.promotion || '');
/** Im Duck Chess folgt nach einem Stern das Feld der Ente: e2e4*d5. */
export const parse = u => { const [m, duck] = u.split('*'); return { from: m.slice(0, 2), to: m.slice(2, 4), promotion: m[4], ...(duck && { duck }) }; };
