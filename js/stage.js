// Drehbare 3D-Figuren. Ein einziger Renderer wandert von Bildschirm zu Bildschirm und zeichnet nur, wenn sich etwas bewegt.
// Wird erst geladen, wenn die Seite schon steht; bis dahin (oder ohne WebGL) ist das Standbild aus img/ zu sehen.
import * as T from './vendor/three.js';
import { RoomEnvironment } from './vendor/room.js';

// Figur und Bildausschnitt (x, y, Kante) der Standbilder, damit der Wechsel zum 3D-Bild nicht springt
const CROP = { cork: ['p', 66, 79, 589], chalk: ['p', 66, 79, 589], clay: ['n', 54, 54, 613], pine: ['b', 58, 62, 604], walnut: ['r', 58, 63, 605], copper: ['n', 54, 54, 613], brass: ['b', 58, 62, 604], jade: ['q', 56, 57, 609], marble: ['r', 58, 63, 605], steel: ['k', 52, 50, 616], onyx: ['q', 56, 57, 609], titan: ['k', 52, 50, 616], gold: ['p', 66, 79, 589] };
// Profile der gedrehten Figuren: [Radius, Höhe]
const foot=[[0,0],[.62,0],[.66,.03],[.66,.13],[.62,.18],[.55,.2],[.56,.25],[.5,.32]];
const P={p:[...foot,[.34,.44],[.24,.62],[.2,.82],[.2,.92],[.36,.96],[.37,1.0],[.3,1.04],[.19,1.07]],
 r:[...foot,[.4,.42],[.33,.62],[.3,.95],[.31,1.12],[.45,1.17],[.46,1.22],[.44,1.25],[.45,1.52],[.33,1.52],[.33,1.4],[0,1.4]],
 b:[...foot,[.36,.44],[.25,.66],[.19,1.0],[.19,1.15],[.37,1.19],[.38,1.23],[.28,1.27],[.2,1.3],[.29,1.42],[.31,1.55],[.25,1.72],[.12,1.88],[.06,1.93],[.1,1.98],[.09,2.05],[0,2.09]],
 q:[...foot,[.4,.44],[.28,.7],[.2,1.1],[.2,1.3],[.4,1.34],[.41,1.39],[.3,1.43],[.23,1.47],[.29,1.7],[.43,1.98],[.38,1.99],[.3,1.93],[.2,2.02],[.08,2.08],[.1,2.15],[.06,2.21],[0,2.23]],
 k:[...foot,[.42,.44],[.3,.7],[.22,1.15],[.22,1.36],[.42,1.4],[.43,1.45],[.32,1.49],[.25,1.53],[.3,1.75],[.39,2.0],[.36,2.04],[.2,2.12],[0,2.16]],n:[...foot,[.46,.36],[.44,.42],[0,.44]]};
function tex(kind,c1,c2){const c=document.createElement('canvas');c.width=c.height=512;const x=c.getContext('2d');x.fillStyle=c1;x.fillRect(0,0,512,512);let s=7;const rnd=()=>(s=(s*16807)%2147483647)/2147483647;
 if(kind==='wood')for(let i=0;i<150;i++){x.strokeStyle=c2;x.globalAlpha=.05+rnd()*.2;x.lineWidth=.6+rnd()*3;const u=rnd()*512;x.beginPath();x.moveTo(u,0);x.bezierCurveTo(u+rnd()*26-13,170,u+rnd()*26-13,340,u,512);x.stroke()}
 if(kind==='cork')for(let i=0;i<2600;i++){x.fillStyle=rnd()<.6?c2:'#f0cf9c';x.globalAlpha=.15+rnd()*.5;x.beginPath();x.ellipse(rnd()*512,rnd()*512,1+rnd()*5,1+rnd()*3,rnd()*3,0,7);x.fill()}
 if(kind==='marble')for(let i=0;i<26;i++){x.strokeStyle=c2;x.globalAlpha=.1+rnd()*.35;x.lineWidth=.5+rnd()*3.5;let a=rnd()*512,b=rnd()*512;x.beginPath();x.moveTo(a,b);for(let k=0;k<8;k++){a+=rnd()*90-20;b+=rnd()*90-45;x.lineTo(a,b)}x.stroke()}
 const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.wrapS=t.wrapT=T.RepeatWrapping;return t}
const M={chalk:()=>({color:'#f3efe6',roughness:1}),pine:()=>({map:tex('wood','#e9b872','#b06a25'),roughness:.5,clearcoat:.25,clearcoatRoughness:.35}),jade:()=>({map:tex('marble','#2f8f6b','#0d4a35'),roughness:.14,clearcoat:1}),titan:()=>({color:'#8f8a86',metalness:1,roughness:.3}),gold:()=>({color:'#f0b63a',metalness:1,roughness:.14}),cork:()=>({map:tex('cork','#c99a63','#8b5a2e'),roughness:.95}),clay:()=>({color:'#b9583a',roughness:.85}),walnut:()=>({map:tex('wood','#6b4027','#2c150a'),roughness:.4,clearcoat:.5,clearcoatRoughness:.25}),copper:()=>({color:'#d9835a',metalness:1,roughness:.24}),brass:()=>({color:'#d9b158',metalness:1,roughness:.2}),marble:()=>({map:tex('marble','#f1efec','#6d6a68'),roughness:.18,clearcoat:.7}),steel:()=>({color:'#c5cad0',metalness:1,roughness:.16}),onyx:()=>({color:'#0c0c0e',roughness:.08,clearcoat:1}),};
const HEIGHT = { p: 1.61, r: 1.67, n: 1.86, b: 2.09, q: 2.23, k: 2.48 }, REST = t => t === 'n' ? .35 : .2;
const mats = {}, geos = {};
const mat = n => mats[n] ||= new T.MeshPhysicalMaterial(M[n]());
function build(type, name) {
  const m = mat(name), g = new T.Group(), add = (k, make, x = 0, y = 0, z = 0) => { const o = new T.Mesh(geos[k] ||= make(), m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; g.add(o); return o; };
  add('l' + type, () => { let p = P[type].map(q => new T.Vector2(...q)); for (let k = 0; k < 3; k++) { const o = [p[0]]; for (let i = 0; i < p.length - 1; i++) o.push(p[i].clone().lerp(p[i + 1], .22), p[i].clone().lerp(p[i + 1], .78)); o.push(p.at(-1)); p = o; } return new T.LatheGeometry(p, 96); });
  if (type === 'p') add('ph', () => new T.SphereGeometry(.31, 64, 48), 0, 1.3);
  if (type === 'q') for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2; add('qb', () => new T.SphereGeometry(.062, 20, 16), Math.cos(a) * .41, 2, Math.sin(a) * .41); }
  if (type === 'k') { add('k1', () => new T.BoxGeometry(.09, .36, .09), 0, 2.3); add('k2', () => new T.BoxGeometry(.28, .09, .09), 0, 2.34); }
  if (type === 'r') for (let i = 0; i < 6; i++) { const a = (i + .5) / 6 * Math.PI * 2; add('rz', () => new T.BoxGeometry(.15, .17, .2), Math.cos(a) * .385, 1.58, Math.sin(a) * .385).rotation.y = -a; }
  if (type === 'n') {
    add('nh', () => { const s = new T.Shape(); s.moveTo(-.34, .4); s.bezierCurveTo(-.36, .75, .02, .86, 0, 1.08); s.bezierCurveTo(-.12, 1.12, -.2, 1.08, -.3, .98); s.bezierCurveTo(-.4, .9, -.55, .98, -.52, 1.12); s.bezierCurveTo(-.46, 1.3, -.34, 1.42, -.27, 1.62); s.lineTo(-.2, 1.84); s.lineTo(-.08, 1.7); s.bezierCurveTo(.3, 1.66, .48, 1.2, .42, .4); s.closePath(); return new T.ExtrudeGeometry(s, { depth: .2, bevelEnabled: true, bevelThickness: .13, bevelSize: .05, bevelSegments: 10, curveSegments: 40 }); }, 0, 0, -.1);
    for (const z of [.225, -.225]) { const e = new T.Mesh(geos.eye ||= new T.SphereGeometry(.035, 16, 12), mats.eye ||= new T.MeshStandardMaterial({ color: '#1a1210', roughness: .3 })); e.position.set(-.24, 1.4, z); g.add(e); }
  }
  return g;
}

let wired, R, scene, cam, cv, pivot, fig, cur = null, raf = 0, anims = [], vel = 0, drag = null, tip = null;
function init() {
  if (R) return; const canvas = document.createElement('canvas');
  // Nimmt das System den Grafikspeicher weg (auch mitten im Start), wird die Szene verworfen: Das Standbild steht wieder da, der nächste Aufruf fängt neu an.
  // Ein zurückgeholter Kontext wäre ohne Umgebungslicht, die Figur also schwarz.
  canvas.addEventListener('webglcontextlost', e => { e.stopImmediatePropagation(); if (cv === canvas) { hide(); R = null; } });
  try { build3d(canvas); } catch (e) { R = null; throw e; }
}
function build3d(canvas) {
  R = new T.WebGLRenderer({ canvas, antialias: true, alpha: true }); R.shadowMap.enabled = true; R.shadowMap.type = T.PCFSoftShadowMap; R.toneMapping = T.ACESFilmicToneMapping; R.toneMappingExposure = .72; R.setClearColor(0, 0);
  cv = R.domElement; cv.className = 'stage'; cv.setAttribute('aria-hidden', 'true');
  scene = new T.Scene(); const pm = new T.PMREMGenerator(R); scene.environment = pm.fromScene(new RoomEnvironment(), .03).texture; scene.environmentIntensity = .75; pm.dispose();
  const floor = new T.Mesh(new T.PlaneGeometry(20, 20), new T.ShadowMaterial({ opacity: .32 })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
  const l = new T.DirectionalLight('#fff4e4', 2.6); l.position.set(-2.6, 5, 3.4); l.castShadow = true; l.shadow.mapSize.set(1024, 1024); l.shadow.radius = 9; Object.assign(l.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3 }); scene.add(l);
  cam = new T.PerspectiveCamera(24, 1, .1, 50); pivot = new T.Group(); scene.add(pivot);
  cv.addEventListener('pointerdown', e => { drag = { x: e.clientX, sum: 0 }; vel = 0; anims = anims.filter(a => !a.spin); if (tip) { tip.on = true; run(); } }); if (!wired) { wired = true; wire(); }
}
function wire() {
  addEventListener('pointermove', e => { if (!drag || !fig || tip) return; const d = e.clientX - drag.x; drag.x = e.clientX; drag.sum += Math.abs(d); if (drag.sum > 6) { vel = d * .013; fig.rotation.y += vel; run(); } });
  const up = () => { if (tip) tip.on = false; if (drag?.sum > 6) cv.dataset.dragged = Date.now(); drag = null; run(); }; addEventListener('pointerup', up); addEventListener('pointercancel', up);
  // Nach dem Drehen soll der Finger nicht auch noch den Knopf darunter auslösen
  addEventListener('click', e => { if (Date.now() - (cv?.dataset.dragged || 0) < 80 && cur?.box.contains(e.target)) { e.stopPropagation(); e.preventDefault(); } }, true);
}
const run = () => { raf ||= requestAnimationFrame(frame); };
function frame(now) {
  raf = 0; if (!cur || !cv.isConnected) { anims = []; return; }
  anims = anims.filter(a => { a.t0 ??= now; const k = Math.min(1, (now - a.t0) / a.ms); a.f(k); if (k === 1) a.end?.(); return k < 1; });
  if (!drag && Math.abs(vel) > .0004) { fig.rotation.y += vel; vel *= .955; } else if (!drag) vel = 0;
  if (tip) tilt(now);
  R.render(scene, cam); if (!cur.on) { cur.on = true; cv.style.opacity = 1; cur.img.style.opacity = 0; }
  if (anims.length || vel || tip && (tip.on || tip.k)) run();
}
const out = k => 1 - (1 - k) ** 4;
const bounce = k => { const n = 7.5625, d = 2.75; return k < 1 / d ? n * k * k : k < 2 / d ? n * (k -= 1.5 / d) * k + .75 : k < 2.5 / d ? n * (k -= 2.25 / d) * k + .9375 : n * (k -= 2.625 / d) * k + .984375; };
/** Legt die 3D-Figur über das Standbild img. spin: Drehung beim Erscheinen, wide: Platz zum Umfallen. */
export function show(img, name, { spin = true, wide = false } = {}) {
  try {
    init(); if (R.getContext().isContextLost()) return hide(); const [type, x, y, s] = CROP[name], h = HEIGHT[type], px = Math.round(img.clientWidth * Math.min(2, devicePixelRatio)); if (!px) return;
    cam.position.set(0, h * .5 + 1.5, h * 2.75 + 1.2); cam.lookAt(0, h * .48, 0);
    if (wide) cam.setViewOffset(720, 720, 90, 40, 700, 700); else cam.setViewOffset(720, 720, x, y, s, s);
    R.setSize(px, px, false); pivot.clear(); pivot.rotation.set(0, 0, 0); pivot.position.set(0, 0, 0); fig = build(type, name); fig.rotation.y = REST(type); pivot.add(fig); anims = []; vel = 0; tip = null;
    const cs = getComputedStyle(img); Object.assign(cv.style, { position: 'absolute', left: img.offsetLeft + 'px', top: img.offsetTop + 'px', width: img.clientWidth + 'px', height: (img.clientHeight || img.clientWidth) + 'px', opacity: 0, zIndex: cs.zIndex === 'auto' ? 0 : cs.zIndex });
    img.after(cv); cur = { img, box: img.parentElement, on: false };
    if (spin && !matchMedia('(prefers-reduced-motion: reduce)').matches) { const r = REST(type); anims.push({ ms: 1500, spin: true, f: k => { fig.rotation.y = r - (1 - out(k)) * 5.2; } }); }
    run();
  } catch { cur = null; /* ohne WebGL bleibt das Standbild */ }
}
const EDGE = .64, LEAN = .5, FLAT = Math.PI / 2 - .13;
const stand = () => { fig.position.x = -EDGE; pivot.position.x = EDGE; };
/** Lässt die gezeigte Figur umkippen (Bot besiegt). */
export function fall(delay = 350) {
  if (!cur) return; stand(); setTimeout(() => topple(0, 1150), delay);
}
function topple(from, ms, hit) {
  if (!cur) return; let told = false;
  anims.push({ ms, f: k => { const b = bounce(k); pivot.rotation.z = -(from + b * (FLAT - from)); pivot.position.x = EDGE - out(k) * .95; if (!told && k > .36) { told = true; hit?.(); } } }); run();
}
/** Gedrückt halten neigt die Figur, loslassen richtet sie wieder auf. feel() spürt man unterwegs, done() kommt beim Aufschlag. */
export function hold({ feel, done }) { if (!cur) return false; stand(); tip = { k: 0, on: false, at: 0, step: 0, feel, done }; return true; }
function tilt(now) {
  const dt = Math.min(50, now - (tip.at || now)); tip.at = tip.on || tip.k ? now : 0; tip.k = Math.max(0, Math.min(1, tip.k + (tip.on ? dt / 900 : -dt / 260)));
  const a = tip.k ** 1.6 * LEAN; pivot.rotation.z = -a; if (tip.on && tip.k >= tip.step + .125) { tip.step = tip.k; tip.feel?.(); } if (!tip.k) tip.step = 0;
  if (tip.k === 1) { const { done } = tip; tip = null; topple(a, 900, done); }
}
/** Dasselbe ohne Halten, für Tastatur und Screenreader. */
export function push() { if (!tip) return; const { done } = tip; tip = null; topple(0, 1150, done); }
/** Abbild der Figur als einfaches Bild. */
export function snap() { if (!cur?.on) return null; const c = document.createElement('canvas'); c.width = cv.width; c.height = cv.height; R.render(scene, cam); c.getContext('2d').drawImage(cv, 0, 0); return c; }
export function hide() { tip = null; if (cur) cur.img.style.opacity = ''; cur = null; cancelAnimationFrame(raf); raf = 0; cv?.remove(); }
