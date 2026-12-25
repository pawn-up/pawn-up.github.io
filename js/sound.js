// Kurze, selbst erzeugte Töne: Holz auf Holz, dazu Klänge für richtig und falsch.
import { store } from './util.js';
let ctx = null;
const knock = (at, f, vol, len = .07) => {
  const n = ctx.sampleRate * len | 0, b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 5 * .55 + Math.sin(i / ctx.sampleRate * 6.283 * f) * (1 - i / n) ** 3;
  const s = ctx.createBufferSource(), l = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = b; l.type = 'lowpass'; l.frequency.value = 2400; g.gain.value = vol; s.connect(l).connect(g).connect(ctx.destination); s.start(at);
};
const tone = (at, f, len, vol) => { const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = f; o.type = 'triangle'; g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(vol, at + .012); g.gain.exponentialRampToValueAtTime(.0008, at + len); o.connect(g).connect(ctx.destination); o.start(at); o.stop(at + len); };
export function play(k) {
  if (store.get('vib', true)) try { navigator.vibrate?.({ move: 8, capture: 14, check: [12, 40, 12], good: 18, bad: [30, 40, 30], end: [20, 60, 40] }[k]); } catch { /* geht hier nicht */ }
  if (!store.get('sound', true)) return;
  try {
    ctx ||= new AudioContext(); if (ctx.state === 'suspended') ctx.resume(); const t = ctx.currentTime + .005;
    if (k === 'move') knock(t, 210, .5); if (k === 'capture') { knock(t, 280, .55); knock(t + .045, 170, .5); } if (k === 'check') { knock(t, 230, .5); tone(t + .03, 740, .16, .1); }
    if (k === 'good') { tone(t, 660, .16, .13); tone(t + .09, 990, .28, .13); } if (k === 'bad') { tone(t, 196, .22, .16); tone(t + .1, 156, .26, .16); } if (k === 'end') [523, 659, 784, 1047].forEach((f, i) => tone(t + i * .09, f, .42, .11));
  } catch { /* ohne Ton weiter */ }
}
export const moveSound = m => play(/[+#]/.test(m.san) ? 'check' : m.captured ? 'capture' : 'move');
