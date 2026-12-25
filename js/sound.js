// Alle Töne werden hier berechnet, es gibt keine Klangdateien: Holz und Stein als gedämpfte Schwingungen, Metall und Glas als Glocken.
import { store } from './util.js';

const TAU = 6.283185;
/** Rechnet einen Ton aus. Gibt Abtastwerte zwischen -1 und 1 zurück. */
export function render(name, rate = 44100) {
  let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 1073741823 - 1; };
  const parts = [], add = (at, len, f) => parts.push([at, len, f]);
  const modes = (at, list, amp, click) => { // angeschlagener Körper: jede Eigenschwingung klingt für sich aus
    add(at, Math.max(...list.map(m => m[2])) * 5, x => { let y = 0; for (const [f, a, d] of list) y += a * Math.sin(TAU * f * x) * Math.exp(-x / d); return y * amp * Math.min(1, x * 3000); });
    if (click) { let l = 0; add(at, .02, x => { l += (rnd() - l) * .55; return l * amp * click * Math.exp(-x / .0028); }); }
  };
  const wood = (at, f, amp) => modes(at, [[f, 1, .026], [f * 2.57, .5, .014], [f * 4.63, .26, .008], [f * .5, .45, .034]], amp, 1.1);
  const stone = (at, f, amp) => modes(at, [[f, 1, .03], [f * 2.76, .4, .012], [f * 5.4, .2, .006]], amp, .7);
  const thud = (at, f, amp) => { add(at, .3, x => Math.sin(TAU * (f * x + f * .02 * (1 - Math.exp(-x / .02)))) * Math.exp(-x / .055) * amp); modes(at, [[f * 3.1, .3, .02]], amp, .8); };
  const bell = (at, f, amp, d = .5) => modes(at, [[f, 1, d], [f * 2.003, .32, d * .6], [f * 3.01, .16, d * .35], [f * 5.42, .07, d * .14]], amp * .55, .05);
  const notes = (at, gap, list, amp, d) => list.forEach((f, i) => bell(at + i * gap, f, amp, d));
  ({
    move() { wood(0, 330, .62); },
    capture() { wood(0, 540, .62); stone(.012, 1250, .24); wood(.062, 235, .72); },
    castle() { wood(0, 330, .55); wood(.115, 285, .62); },
    check() { wood(0, 350, .6); bell(.03, 1174.7, .34, .22); bell(.1, 1244.5, .26, .3); },
    mate() { wood(0, 300, .7); thud(.02, 74, .75); bell(.05, 293.7, .42, .8); bell(.05, 440, .3, .8); bell(.05, 587.3, .24, .9); wood(.7, 210, .6); wood(.79, 250, .3); wood(.85, 270, .16); },
    promote() { wood(0, 330, .5); notes(.07, .075, [587.3, 740, 880, 1174.7], .36, .4); },
    brilliant() { wood(0, 330, .4); notes(.05, .06, [880, 1108.7, 1318.5, 1760, 2217.5], .34, .75); bell(.42, 2637, .22, 1.1); },
    start() { wood(0, 300, .42); wood(.12, 360, .46); bell(.2, 440, .2, .4); },
    win() { notes(0, .1, [523.3, 659.3, 784], .4, .7); notes(.34, 0, [523.3, 784, 1046.5], .32, 1.1); },
    lose() { notes(0, .2, [392, 311.1], .36, .6); thud(.2, 82, .3); },
    draw() { notes(0, .17, [440, 440], .32, .45); },
    good() { notes(0, .085, [784, 1174.7], .34, .32); },
    bad() { thud(0, 118, .5); wood(.09, 190, .34); },
    heart() { thud(0, 96, .6); bell(.05, 415.3, .3, .3); bell(.17, 311.1, .3, .45); },
    streak() { notes(0, .07, [659.3, 784, 987.8, 1318.5], .3, .4); },
    lesson() { notes(0, .11, [587.3, 740, 880], .34, .55); },
    best() { notes(0, .07, [784, 987.8, 1174.7], .3, .5); bell(.22, 1568, .3, .9); },
    queen() { stone(0, 620, .5); },
    no() { stone(0, 240, .34); },
    queens() { [523.3, 587.3, 659.3, 784, 1046.5].forEach((f, i) => { stone(i * .085 + .15, f, .3); bell(i * .085 + .15, f, .26, .5); }); },
    coach() { bell(0, 698.5, .15, .12); bell(.07, 880, .13, .16); },
  })[name]();
  const len = Math.min(3, Math.max(...parts.map(([a, l]) => a + l))) + .12, out = new Float32Array(len * rate | 0);
  for (const [at, l, f] of parts) { const s = at * rate | 0, n = Math.min(out.length - s, l * rate | 0); for (let i = 0; i < n; i++) out[s + i] += f(i / rate); }
  for (const [d, g] of [[.0231, .13], [.0373, .09], [.0517, .06]]) { const k = d * rate | 0; for (let i = out.length - 1; i >= k; i--) out[i] += out[i - k] * g; } // ein wenig Raum
  const fade = .02 * rate; for (let i = 0; i < out.length; i++) out[i] = Math.tanh(out[i] * .85) * Math.min(1, (out.length - i) / fade);
  return out;
}
const VIB = { move: 8, castle: [8, 60, 8], capture: 14, check: [12, 40, 12], mate: [30, 60, 60], promote: [10, 40, 20], brilliant: [10, 40, 10, 40, 30], good: 18, bad: [30, 40, 30], heart: [30, 40, 30], win: [20, 60, 40], queens: [20, 60, 40], queen: 8, no: 12 };
let ctx = null; const ready = {};
const make = k => { if (!ready[k]) { const d = render(k, ctx.sampleRate); ready[k] = ctx.createBuffer(1, d.length, ctx.sampleRate); ready[k].copyToChannel(d, 0); } return ready[k]; };
/** Rechnet die Töne nach der ersten Berührung nach und nach aus, damit später nichts stockt. */
globalThis.addEventListener?.('pointerup', () => {
  if (!store.get('sound', true)) return; try { ctx ||= new AudioContext(); } catch { return; }
  ['move', 'capture', 'check', 'good', 'bad', 'mate', 'castle', 'win', 'lose', 'brilliant', 'coach', 'start', 'queen', 'queens', 'heart', 'lesson', 'streak', 'best', 'promote', 'draw', 'no'].forEach((k, i) => setTimeout(() => make(k), 300 + i * 140));
}, { once: true });
export function play(k, delay = 0) {
  if (delay) { setTimeout(() => play(k), delay); return; }
  if (store.get('vib', true) && VIB[k]) try { navigator.vibrate?.(VIB[k]); } catch { /* geht hier nicht */ }
  if (!store.get('sound', true)) return;
  try {
    ctx ||= new AudioContext(); if (ctx.state !== 'running') ctx.resume();
    const s = ctx.createBufferSource(); s.buffer = make(k); if (['move', 'capture', 'castle', 'queen'].includes(k)) s.playbackRate.value = .96 + Math.random() * .08; // jeder Zug klingt ein wenig anders
    s.connect(ctx.destination); s.start();
  } catch { /* ohne Ton weiter */ }
}
export const moveSound = m => play(m.san.includes('#') ? 'mate' : m.san.includes('+') ? 'check' : m.promotion ? 'promote' : m.san.startsWith('O-O') ? 'castle' : m.captured ? 'capture' : 'move');
