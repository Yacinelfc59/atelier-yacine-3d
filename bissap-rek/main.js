/* ═══════════════════════════════════════════════════════════════
   Bissap Rek — expérience 3D par scènes
   Three.js (3D) · GSAP + ScrollTrigger (scènes épinglées) · Lenis (défilement doux)
   Aucune étape de compilation : ce fichier est servi tel quel.
   ═══════════════════════════════════════════════════════════════ */
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const { gsap, ScrollTrigger } = window;
gsap.registerPlugin(ScrollTrigger);

/* ─────────────── Réglages faciles à modifier ─────────────── */
const WHATSAPP = '33782682849';
// price: null  →  affiché « [PRIX À CONFIRMER] » (à remplacer par le vrai prix, ex. 20)
const PRODUCTS = [
  { id: 'duo',       name: 'Pack Duo',         detail: '2 bouteilles de 1 L',     price: 14 },
  { id: 'sportif',   name: 'Pack Sportif',     detail: '3 bouteilles de 500 mL',  price: 13 },
  { id: 'evenement', name: 'Pack Événement',   detail: '3 bouteilles de 1 L',     price: null },
  { id: 'u1l',       name: 'Bouteille 1 L',    detail: 'à l\'unité',              price: 7.5 },
  { id: 'u500',      name: 'Bouteille 500 mL', detail: 'à l\'unité',              price: null },
];
const TBC = '[PRIX À CONFIRMER]';

/* ─────────────── Environnement ─────────────── */
const Q = new URLSearchParams(location.search);
const CAPTURE = Q.has('capture');
const RM = matchMedia('(prefers-reduced-motion: reduce)').matches || Q.has('calme');
const FINE = matchMedia('(pointer: fine)').matches && !CAPTURE;
const isSmall = () => innerWidth < 760;
const LOW = !matchMedia('(pointer: fine)').matches || innerWidth < 760 || (navigator.hardwareConcurrency || 8) <= 4 || Q.has('low');
const HAS_GL = (() => { try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch (e) { return false; } })();
const USE3D = HAS_GL && !RM;
const root = document.documentElement;
if (RM) root.classList.add('rm');
if (FINE) root.classList.add('has-cursor');

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const rand = (a, b) => a + Math.random() * (b - a);
const euro = (n) => (Number.isInteger(n) ? String(n) : n.toFixed(2).replace('.', ',')) + ' €';

/* ─────────────── Images (manifest généré par outils/preparer-assets.py) ─────────────── */
let MANIFEST = { images: {}, video: null };
async function loadManifest() {
  try { const r = await fetch('assets/web/manifest.json', { cache: 'no-cache' }); if (r.ok) MANIFEST = await r.json(); } catch (e) { /* pas de manifest : remplacements */ }
}
const asset = (n) => MANIFEST.images[n];
function srcFor(n, want = 960) {
  const a = asset(n); if (!a) return null;
  if (a.file) return 'assets/web/' + a.file;
  const w = a.widths.find((x) => x >= want) || a.widths[a.widths.length - 1];
  return `assets/web/${n}-${w}.webp`;
}
function bottleArt(n = 1) {
  // remplacement élégant : silhouettes de bouteilles dorées
  let s = '';
  const w = 26, gap = 8, tot = n * w + (n - 1) * gap;
  for (let i = 0; i < n; i++) {
    const x = 50 - tot / 2 + i * (w + gap);
    s += `<g transform="translate(${x} 18)"><rect x="8" y="0" width="10" height="7" rx="1.5" fill="currentColor"/><path d="M8 9h10v4c5 3 8 7 8 12v45a4 4 0 0 1-4 4H4a4 4 0 0 1-4-4V25c0-5 3-9 8-12z" fill="none" stroke="currentColor" stroke-width="1.6"/><rect x="2" y="38" width="22" height="20" fill="currentColor" opacity=".55"/></g>`;
  }
  return `<svg viewBox="0 0 100 100" aria-hidden="true">${s}</svg>`;
}
function primeImage(img) {
  if (img.dataset.done) return;
  img.dataset.done = '1';
  const n = img.dataset.asset, a = asset(n);
  if (!a) {
    const ph = document.createElement('div'); ph.className = 'img-missing';
    ph.innerHTML = bottleArt(n.includes('3x') ? 3 : n === 'duo' ? 2 : 1);
    img.replaceWith(ph); return;
  }
  if (a.file) { img.src = 'assets/web/' + a.file; return; }
  img.decoding = 'async';
  img.sizes = img.dataset.sizes || '(max-width: 760px) 60vw, 30vw';
  img.srcset = a.widths.map((w) => `assets/web/${n}-${w}.webp ${w}w`).join(', ');
  img.src = `assets/web/${n}-${a.widths[0]}.webp`;
}
function primeScene(el) { if (el) $$('img[data-asset]', el).forEach(primeImage); }
function loadImage(src) { return new Promise((res) => { if (!src) return res(null); const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = src; }); }

/* ─────────────── Écran de chargement ─────────────── */
const Loader = {
  shown: 0, target: 0, el: $('#loader'), pct: $('.loader-pct span'), liquid: $('.loader-liquid'), done: false,
  set(v) { this.target = Math.max(this.target, v); },
  tick() {
    if (!this.el) return;
    this.shown += (this.target - this.shown) * 0.12;
    const v = Math.min(100, Math.round(this.shown));
    this.pct.textContent = v;
    this.liquid.setAttribute('transform', `translate(${(performance.now() / 18) % 50 - 50} ${240 - this.shown * 2.15})`);
  },
  finish() {
    return new Promise((res) => {
      this.set(100);
      const wait = () => { if (this.shown > 99.3 || CAPTURE) { this.shown = 100; this.tick(); res(); } else requestAnimationFrame(wait); };
      wait();
    }).then(() => new Promise((res) => {
      root.classList.add('is-loaded');
      if (CAPTURE) { this.el.remove(); return res(); }
      gsap.to(this.el, { yPercent: -100, duration: 1.05, ease: 'power4.inOut', delay: .15, onComplete: () => { this.el.remove(); res(); } });
      gsap.to('.loader-b', { scale: 1.15, opacity: 0, duration: .6, delay: .05 });
    }));
  },
};

/* ─────────────── Sons (désactivés par défaut, synthétisés : pas de fichier audio) ─────────────── */
const Sound = {
  on: false, ctx: null, master: null, pourNode: null,
  ensure() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return false;
      this.ctx = new AC(); this.master = this.ctx.createGain(); this.master.gain.value = .55; this.master.connect(this.ctx.destination);
      const len = this.ctx.sampleRate * 2, buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      this.noise = buf;
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
    return true;
  },
  toggle(btn) {
    this.on = !this.on;
    if (this.on && !this.ensure()) this.on = false;
    btn.setAttribute('aria-pressed', String(this.on));
    btn.setAttribute('aria-label', this.on ? 'Couper le son' : 'Activer le son');
    if (this.on) this.clink(3); else this.pour(false);
  },
  clink(n = 1, vol = 1) {
    if (!this.on || !this.ctx) return;
    for (let i = 0; i < n; i++) setTimeout(() => this._clink(vol), i * rand(60, 130));
  },
  _clink(vol) {
    const c = this.ctx, t = c.currentTime, f = rand(2300, 4200);
    [[1, .5, .9], [2.76, .25, .45], [5.4, .12, .25]].forEach(([m, g, dur]) => {
      const o = c.createOscillator(), e = c.createGain();
      o.type = 'sine'; o.frequency.value = f * m;
      e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(g * .35 * vol, t + .003); e.gain.exponentialRampToValueAtTime(.0001, t + dur * .5);
      o.connect(e).connect(this.master); o.start(t); o.stop(t + dur);
    });
    const s = c.createBufferSource(), hp = c.createBiquadFilter(), e = c.createGain();
    s.buffer = this.noise; hp.type = 'highpass'; hp.frequency.value = 5000;
    e.gain.setValueAtTime(.18 * vol, t); e.gain.exponentialRampToValueAtTime(.0001, t + .03);
    s.connect(hp).connect(e).connect(this.master); s.start(t, rand(0, 1.5), .05);
  },
  pour(on) {
    if (on && this.on && this.ctx && !this.pourNode) {
      const c = this.ctx, s = c.createBufferSource(), bp = c.createBiquadFilter(), lp = c.createBiquadFilter(), g = c.createGain();
      s.buffer = this.noise; s.loop = true; bp.type = 'bandpass'; bp.frequency.value = 700; bp.Q.value = .8; lp.type = 'lowpass'; lp.frequency.value = 2400;
      g.gain.value = 0; g.gain.linearRampToValueAtTime(.42, c.currentTime + .15);
      s.connect(bp).connect(lp).connect(g).connect(this.master); s.start();
      const glug = setInterval(() => { const t = c.currentTime; bp.frequency.setTargetAtTime(rand(450, 1300), t, .04); g.gain.setTargetAtTime(rand(.22, .5), t, .05); }, 90);
      this.pourNode = { s, g, glug };
    } else if (!on && this.pourNode) {
      const { s, g, glug } = this.pourNode; clearInterval(glug);
      g.gain.setTargetAtTime(0, this.ctx.currentTime, .08); setTimeout(() => s.stop(), 400); this.pourNode = null;
    }
  },
};

/* ─────────────── Curseur doré → goutte rouge ─────────────── */
function initCursor() {
  if (!FINE) return;
  const c = $('#cursor'); const xTo = gsap.quickTo(c, 'x', { duration: .16, ease: 'power3' }), yTo = gsap.quickTo(c, 'y', { duration: .16, ease: 'power3' });
  addEventListener('pointermove', (e) => { xTo(e.clientX); yTo(e.clientY); }, { passive: true });
  const sel = 'a, button, [role="button"], .tilt';
  document.addEventListener('pointerover', (e) => { c.classList.toggle('is-drop', !!e.target.closest(sel)); });
  addEventListener('pointerdown', () => c.classList.add('is-press'));
  addEventListener('pointerup', () => c.classList.remove('is-press'));
}

/* ─────────────── Parallaxe souris (variables CSS --mx / --my) ─────────────── */
function initParallax() {
  if (RM) return;
  let tx = 0, ty = 0, x = 0, y = 0;
  addEventListener('pointermove', (e) => { if (e.pointerType !== 'mouse') return; tx = e.clientX / innerWidth * 2 - 1; ty = e.clientY / innerHeight * 2 - 1; }, { passive: true });
  if (!FINE && window.DeviceOrientationEvent && !CAPTURE) {
    addEventListener('deviceorientation', (e) => { if (e.gamma == null) return; tx = clamp(e.gamma / 30, -1, 1); ty = clamp((e.beta - 45) / 30, -1, 1); }, { passive: true });
  }
  gsap.ticker.add(() => {
    x += (tx - x) * .06; y += (ty - y) * .06;
    root.style.setProperty('--mx', x.toFixed(3)); root.style.setProperty('--my', y.toFixed(3));
  });
}

/* ─────────────── Illustrations SVG (feuilles, hibiscus, ornements) ─────────────── */
const f1 = (n) => Math.round(n * 10) / 10;
function palmFrond() {
  const P = (t) => [(1 - t) ** 2 * 60 + 2 * (1 - t) * t * 92 + t * t * 50, (1 - t) ** 2 * 238 + 2 * (1 - t) * t * 120 + t * t * 6];
  let d = '';
  for (let i = 0; i < 17; i++) {
    const t = .08 + i * .053, [x, y] = P(t), [x2, y2] = P(t + .01), a = Math.atan2(y2 - y, x2 - x);
    for (const s of [-1, 1]) {
      const ang = a + s * (1.2 - t * .55), L = 66 * Math.pow(Math.sin(Math.PI * Math.min(.98, t * 1.02)), .75) + 8, w = L * .12;
      const tx = x + Math.cos(ang) * L, ty = y + Math.sin(ang) * L, mx = x + Math.cos(ang) * L * .5, my = y + Math.sin(ang) * L * .5;
      const nx = -Math.sin(ang) * w, ny = Math.cos(ang) * w;
      d += `M${f1(x)} ${f1(y)}Q${f1(mx + nx)} ${f1(my + ny)} ${f1(tx)} ${f1(ty)}Q${f1(mx - nx)} ${f1(my - ny)} ${f1(x)} ${f1(y)}Z`;
    }
  }
  return `<symbol id="leaf-palm" viewBox="0 0 120 240"><path d="${d}"/><path d="M60 238Q92 120 50 6" fill="none" stroke="currentColor" stroke-width="3"/></symbol>`;
}
function splitLeaf(id, { seg = 7, gapA = .05, rx = 86, ry = 104, cx = 100, cy = 120, vb = '0 0 200 240', tear = null } = {}) {
  const O = (p) => [cx + rx * Math.cos(p) * (1 - .1 * Math.sin(p)), cy + ry * Math.sin(p)];
  let d = '';
  for (const side of [1, -1]) {
    for (let k = 0; k < seg; k++) {
      if (tear && tear.includes(k) && side === -1) continue;
      const a0 = -Math.PI / 2 + Math.PI * k / seg + gapA, a1 = -Math.PI / 2 + Math.PI * (k + 1) / seg - gapA;
      const m0 = cy + ry * .96 * Math.sin(-Math.PI / 2 + Math.PI * k / seg), m1 = cy + ry * .96 * Math.sin(-Math.PI / 2 + Math.PI * (k + 1) / seg);
      let s = `M${f1(cx + side * 1.6)} ${f1(m0)}`;
      for (let j = 0; j <= 6; j++) { const [x, y] = O(lerp(a0, a1, j / 6)); s += `L${f1(cx + side * (x - cx))} ${f1(y)}`; }
      s += `L${f1(cx + side * 1.6)} ${f1(m1)}Z`; d += s;
    }
  }
  return `<symbol id="${id}" viewBox="${vb}"><path d="${d}"/><path d="M${cx} ${cy - ry}V${cy + ry + 14}" fill="none" stroke="currentColor" stroke-width="3"/></symbol>`;
}
function simpleLeaf() {
  let v = '';
  for (let i = 0; i < 6; i++) { const y = 160 - i * 24; v += `M40 ${y}Q${22} ${y - 14} ${12} ${y - 26}M40 ${y}Q58 ${y - 14} 68 ${y - 26}`; }
  return `<symbol id="leaf-simple" viewBox="0 0 80 200"><path d="M40 198C2 150 0 62 40 4c40 58 38 146 0 194z"/><path d="M40 196V14${v}" fill="none" stroke="var(--c2, rgba(255,255,255,.25))" stroke-width="1.6" stroke-linecap="round"/></symbol>`;
}
function hibiscusSymbol() {
  const petal = 'M0 0C-32-8-62-46-48-78-40-98-16-100 0-88 16-100 40-98 48-78 62-46 32-8 0 0Z';
  const ruffle = 'M-48-78c6-6 10 2 16-4s8 4 14-2 8 2 18-4 10 6 16 0 8 8 14 2';
  let s = '';
  for (let k = 0; k < 5; k++) {
    const r = k * 72 + 8, sc = [1, .96, 1.03, .94, 1][k];
    s += `<g transform="rotate(${r}) scale(${sc})"><path d="${petal}"/><path d="${ruffle}" fill="none" stroke="var(--c2, #5E0F12)" stroke-width="1.4" opacity=".35"/>`
       + `<path d="M0-6C-6-30-8-56-4-80M0-6C6-30 10-56 6-80M0-6C-16-28-28-50-32-70M0-6C16-28 28-50 32-70" fill="none" stroke="var(--c2, #5E0F12)" stroke-width="1.2" opacity=".35"/></g>`;
  }
  const eye = `<circle r="24" fill="var(--c2, #5E0F12)"/><circle r="12" fill="var(--c2, #5E0F12)" opacity=".7"/>`;
  const stamen = `<path d="M0 0C6-20 18-44 32-62" fill="none" stroke="var(--c3, #C9A24A)" stroke-width="4" stroke-linecap="round"/>`
    + [[28, -60], [34, -56], [33, -66], [38, -63], [27, -68]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3.2" fill="var(--c3, #E8CF8A)"/>`).join('')
    + `<circle cx="38" cy="-72" r="4" fill="var(--c2, #5E0F12)"/>`;
  return `<symbol id="hibiscus" viewBox="-100 -100 200 200">${s}${eye}${stamen}</symbol>`;
}
function ornaments() {
  return `<symbol id="bud" viewBox="0 0 60 140"><path d="M30 6C14 30 12 64 30 86 48 64 46 30 30 6z"/><path d="M30 86C18 80 12 70 14 60 22 70 26 76 30 78 34 76 38 70 46 60 48 70 42 80 30 86zM30 86v52" fill="var(--c2, #2f5226)" stroke="var(--c2, #2f5226)" stroke-width="3"/></symbol>`
    + `<symbol id="dried" viewBox="-50 -50 100 100"><path d="M0-46C8-24 14-20 36-30 24-12 26-4 44 10 22 12 16 18 22 40 6 26-2 26-20 42-16 20-20 14-44 8-24-2-24-10-34-30-14-20-8-24 0-46z"/><path d="M0-30L0 0M26-18L0 0M28 14L0 0M-12 30L0 0M-28-14L0 0" stroke="var(--c2, #2a0507)" stroke-width="2" fill="none" opacity=".5"/></symbol>`
    + `<symbol id="drop" viewBox="0 0 20 30"><path d="M10 0C10 0 20 13 20 19.5A10 10 0 0 1 0 19.5C0 13 10 0 10 0Z"/></symbol>`
    + `<symbol id="star4" viewBox="0 0 20 20"><path d="M10 0C11 7 13 9 20 10 13 11 11 13 10 20 9 13 7 11 0 10 7 9 9 7 10 0Z"/></symbol>`
    + `<symbol id="corner" viewBox="0 0 30 30"><g fill="none" stroke="currentColor" stroke-width="1"><path d="M6 30V6h24"/><path d="M6 18A12 12 0 0 1 18 6"/><path d="M10 30V12a2 2 0 0 1 2-2h18"/><path d="M6 6l7 7M6 6l3 9M6 6l9 3"/></g><path d="M6 1.5L10.5 6 6 10.5 1.5 6z" fill="currentColor"/></symbol>`;
}
function buildSprite() {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('width', '0'); svg.setAttribute('height', '0'); svg.setAttribute('aria-hidden', 'true');
  svg.style.position = 'absolute';
  svg.innerHTML = palmFrond() + splitLeaf('leaf-split') + splitLeaf('leaf-banana', { seg: 6, gapA: .03, rx: 42, ry: 112, cx: 60, cy: 118, vb: '0 0 120 250', tear: [1, 3] })
    + simpleLeaf() + hibiscusSymbol() + ornaments();
  document.body.prepend(svg);
}

/* Feuillages : [symbole, gauche %, haut %, largeur vmax, rotation, couleur, profondeur parallaxe, miroir, visible sur téléphone] */
const G = { d: '#16301a', m: '#24441f', l: '#4E7D3A', or: '#C9A24A', ord: '#8a6a24', orc: '#E8CF8A', b: '#5E0F12', bd: '#3d070a', r: '#A3161A', rv: '#C8262B', n: '#0D0606' };
const FOLIAGE = {
  'hero-back': [['leaf-palm', -7, 46, 26, 32, G.d, 10, 1, 1], ['leaf-split', 80, 50, 26, -28, G.m, 14, 1, 1], ['leaf-banana', 88, 4, 22, -150, G.bd, 8, 1, 0],
    ['leaf-palm', -4, -8, 22, 150, G.bd, 8, -1, 0], ['hibiscus', 6, 64, 9, 12, G.r, 22, 1, 0], ['leaf-simple', 84, 30, 9, 40, G.ord, 18, 1, 0]],
  'hero-front': [['leaf-split', -12, 74, 24, 38, G.d, 34, 1, 1], ['leaf-palm', 84, 72, 24, -36, '#10230f', 40, -1, 1], ['hibiscus', 86, 70, 11, -20, G.rv, 46, 1, 1],
    ['leaf-simple', 4, 78, 8, 60, G.or, 30, 1, 0], ['hibiscus', -3, 82, 8, 30, G.r, 44, 1, 0]],
  histoire: [['leaf-palm', -8, 62, 26, 34, G.bd, 12, 1, 1], ['leaf-split', 82, -10, 22, 160, G.bd, 10, 1, 0], ['leaf-simple', 2, 4, 9, 140, G.ord, 16, 1, 0], ['hibiscus', 88, 80, 8, 0, G.r, 20, 1, 0]],
  filet: [['leaf-palm', -8, 66, 22, 30, G.m, 12, 1, 1], ['leaf-split', 86, -12, 22, 158, G.d, 10, 1, 1], ['hibiscus', 90, 4, 8, 20, G.rv, 18, 1, 0], ['hibiscus', 1, 86, 7, -10, G.r, 20, 1, 1]],
  'pack-0': [['leaf-palm', -6, 30, 30, 40, G.b, 10, 1, 1], ['leaf-split', 72, 58, 32, -30, G.bd, 14, 1, 1], ['leaf-banana', 86, -6, 26, -160, G.ord, 8, 1, 0], ['leaf-palm', 34, 78, 24, -8, G.r, 18, -1, 0], ['hibiscus', 60, 4, 10, 30, G.orc, 20, 1, 0], ['leaf-simple', 4, -4, 12, 150, G.d, 12, 1, 0]],
  'pack-1': [['leaf-split', -10, 52, 32, 30, G.r, 12, 1, 1], ['leaf-palm', 76, 40, 30, -38, G.d, 16, 1, 1], ['leaf-banana', 10, -12, 24, 170, G.ord, 8, 1, 0], ['hibiscus', 88, 6, 10, -10, G.rv, 20, 1, 0], ['leaf-simple', 46, 82, 12, 10, G.or, 14, 1, 0]],
  'pack-2': [['leaf-palm', -8, 44, 32, 36, G.b, 12, 1, 1], ['leaf-split', 78, 54, 32, -24, G.m, 16, 1, 1], ['leaf-banana', 84, -10, 24, -165, G.r, 8, 1, 0], ['hibiscus', 4, 8, 10, 14, G.rv, 20, 1, 0], ['leaf-simple', 56, 80, 12, -12, G.ord, 14, 1, 0]],
  'pack-3': [['leaf-split', -12, 50, 32, 28, G.b, 12, 1, 1], ['leaf-palm', 78, 44, 30, -32, G.bd, 16, -1, 1], ['leaf-banana', 6, -8, 22, 160, G.d, 8, 1, 0], ['hibiscus', 86, 8, 10, -20, G.r, 20, 1, 0], ['leaf-simple', 44, 84, 12, 6, G.n, 14, 1, 0]],
  verse: [['leaf-palm', -10, 60, 26, 30, '#0c1a0b', 26, 1, 1], ['leaf-split', 84, 64, 26, -30, '#0f2010', 30, 1, 1], ['leaf-simple', 90, 2, 10, -150, G.d, 14, 1, 0]],
  soif: [['leaf-simple', 2, 6, 7, 140, G.l, 10, 1, 1], ['leaf-simple', 90, 76, 7, -30, G.l, 10, 1, 1], ['hibiscus', 88, 8, 7, 10, G.rv, 14, 1, 0], ['leaf-palm', -6, 70, 18, 30, G.m, 12, 1, 0]],
  dedans: [['leaf-palm', -6, 62, 20, 30, G.ord, 14, 1, 0], ['leaf-split', 90, 74, 16, -30, G.bd, 10, 1, 1], ['hibiscus', 91, 4, 8, 0, G.r, 18, 1, 0]],
  commander: [['leaf-palm', -8, 70, 22, 34, G.bd, 8, 1, 1], ['leaf-split', 86, 72, 22, -30, G.bd, 8, 1, 1]],
};
function buildFoliage() {
  $$('.foliage[data-set]').forEach((box) => {
    const list = FOLIAGE[box.dataset.set] || [];
    box.innerHTML = list.map(([sym, x, y, w, r, c, d, f, m], i) => {
      const c2 = sym === 'hibiscus' ? (c === G.orc ? G.b : '#3d070a') : 'rgba(255,255,255,.14)';
      return `<span class="leaf" data-m="${m}" style="left:${x}%;top:${y}%;--w:${w}vmax;--r:${r}deg;--c:${c};--c2:${c2};--c3:${G.orc};--d:${d};--f:${f};--sd:${6 + (i % 4) * 1.3}s"><svg viewBox="0 0 10 10" preserveAspectRatio="xMidYMid meet"><use href="#${sym}"/></svg></span>`;
    }).join('');
    $$('svg', box).forEach((s, i) => { const sym = list[i][0]; const vb = { 'leaf-palm': '0 0 120 240', 'leaf-split': '0 0 200 240', 'leaf-banana': '0 0 120 250', 'leaf-simple': '0 0 80 200', hibiscus: '-100 -100 200 200' }[sym]; s.setAttribute('viewBox', vb); });
  });
}

/* Coins art déco des cadres dorés + reflet qui suit la souris */
function decorateFrames() {
  $$('.deco-frame').forEach((f) => {
    if (f.querySelector('.corner')) return;
    ['c-tl', 'c-tr', 'c-bl', 'c-br'].forEach((c) => f.insertAdjacentHTML('beforeend', `<svg class="corner ${c}" viewBox="0 0 30 30" aria-hidden="true"><use href="#corner"/></svg>`));
    if (FINE) f.addEventListener('pointermove', (e) => { const r = f.getBoundingClientRect(); f.style.setProperty('--sx', `${e.clientX - r.left}px`); f.style.setProperty('--sy', `${e.clientY - r.top}px`); });
  });
}

/* Découpe des textes en lettres ou en mots */
function splitText(el) {
  const mode = el.dataset.split;
  const text = el.textContent;
  el.setAttribute('aria-label', text.replace(/\s+/g, ' ').trim());
  if (mode === 'words') {
    el.innerHTML = text.trim().split(/(\s+)/).map((w) => (/^\s+$/.test(w) ? ' ' : `<span class="w" aria-hidden="true">${w}</span>`)).join('');
  } else {
    // lettres groupées par mot (pas de coupure au milieu d'un mot)
    el.innerHTML = text.split(/( )/).map((w) => (w === ' ' ? ' ' : `<span style="display:inline-block;white-space:nowrap" aria-hidden="true">${[...w].map((ch) => `<span class="ch">${ch}</span>`).join('')}</span>`)).join('');
  }
}

/* Boutons magnétiques + cadres qui s'inclinent en 3D au survol */
function initMagnetic() {
  if (!FINE) return;
  $$('.btn-mag').forEach((b) => {
    const xTo = gsap.quickTo(b, 'x', { duration: .5, ease: 'elastic.out(1, .5)' }), yTo = gsap.quickTo(b, 'y', { duration: .5, ease: 'elastic.out(1, .5)' });
    b.addEventListener('pointermove', (e) => { const r = b.getBoundingClientRect(); xTo((e.clientX - r.left - r.width / 2) * .28); yTo((e.clientY - r.top - r.height / 2) * .38); });
    b.addEventListener('pointerleave', () => { xTo(0); yTo(0); });
  });
  $$('.tilt').forEach((t) => {
    t.addEventListener('pointermove', (e) => {
      const r = t.getBoundingClientRect(), px = (e.clientX - r.left) / r.width - .5, py = (e.clientY - r.top) / r.height - .5;
      gsap.to(t, { rotateY: px * 16, rotateX: -py * 14, transformPerspective: 900, duration: .5, ease: 'power2.out' });
    });
    t.addEventListener('pointerleave', () => gsap.to(t, { rotateY: 0, rotateX: 0, duration: .9, ease: 'elastic.out(1, .45)' }));
  });
}

/* ═══════════════════════════════════════════════════════════════
   3D — outils communs
   ═══════════════════════════════════════════════════════════════ */
function makeRenderer(canvas) {
  const r = new THREE.WebGLRenderer({ canvas, antialias: !LOW, alpha: true, powerPreference: 'high-performance', premultipliedAlpha: true });
  r.setPixelRatio(Math.min(devicePixelRatio || 1, LOW ? 1.5 : 2));
  r.outputColorSpace = THREE.SRGBColorSpace;
  r.toneMapping = THREE.ACESFilmicToneMapping;
  r.toneMappingExposure = 1.05;
  r.setClearColor(0x000000, 0);
  return r;
}
function makeEnv(renderer) {
  const pm = new THREE.PMREMGenerator(renderer);
  const tex = pm.fromScene(new RoomEnvironment(), 0.04).texture;
  pm.dispose();
  return tex;
}
let patchId = 0;
// Lumière qui traverse le liquide : plus claire face à la caméra (contre-jour), sombre sur les bords
function glowPatch(mat, { inner = '#b3121c', outer = '#160102', power = 2.2, strength = 1 } = {}, extra = null) {
  const u = { uGlowA: { value: new THREE.Color(outer) }, uGlowB: { value: new THREE.Color(inner) }, uGlowP: { value: power }, uGlowS: { value: strength } };
  const key = 'glow' + (patchId++) + (extra ? extra.key : '');
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    if (extra) extra.apply(sh);
    sh.fragmentShader = 'uniform vec3 uGlowA; uniform vec3 uGlowB; uniform float uGlowP; uniform float uGlowS;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      { float fz = clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0);
        totalEmissiveRadiance += mix(uGlowA, uGlowB, pow(fz, uGlowP)) * uGlowS; }`);
  };
  mat.customProgramCacheKey = () => key;
  mat.userData.glow = u;
  return u;
}
function liquidMaterial(opts = {}) {
  const m = new THREE.MeshPhysicalMaterial({ color: 0x2a0306, roughness: .1, metalness: 0, clearcoat: .8, clearcoatRoughness: .08, envMapIntensity: .9, specularIntensity: .9, ...opts.mat });
  glowPatch(m, { inner: opts.inner || '#b0121c', outer: opts.outer || '#140102', power: opts.power || 2.3, strength: opts.strength ?? .9 }, opts.extra);
  return m;
}
function iceMaterial() {
  // glaçon : verre clair qui reflète la lumière (pas de transmission : plus lisible sur fond sombre et plus léger sur téléphone)
  return new THREE.MeshPhysicalMaterial({ color: 0xffffff, transparent: true, opacity: .5, roughness: .04, metalness: 0, clearcoat: 1, clearcoatRoughness: .03, envMapIntensity: 2.6, depthWrite: false, specularIntensity: 1, emissive: 0x31424d });
}
function gridGeo(nu, nv, fn) {
  const pos = [], idx = [];
  for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) pos.push(...fn(i / nu, j / nv * 2 - 1));
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = i * (nv + 1) + j, b = a + nv + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
function mergeGeos(list) {
  const pos = [], nor = [], idx = []; let off = 0;
  for (const g of list) {
    const p = g.attributes.position.array, n = g.attributes.normal.array; pos.push(...p); nor.push(...n);
    for (const i of g.index.array) idx.push(i + off); off += p.length / 3;
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx); return g;
}
// feuille de menthe : pliée sur la nervure, bords dentelés
function mintGeo(len = .42, wid = .14) {
  return gridGeo(20, 6, (u, v) => {
    const w = wid * Math.pow(Math.sin(Math.PI * Math.min(u * 1.03 + .02, 1)), .75) * (1 + .07 * Math.sin(u * 70));
    return [v * w, u * len - len * .45, Math.abs(v) * w * .45 + .5 * len * (u - .4) ** 2];
  });
}
// fleur d'hibiscus séchée (calice) : 5 sépales pointus en coupe, froissés
function driedGeo(L = .2) {
  const parts = [];
  for (let k = 0; k < 5; k++) {
    const phi = k / 5 * Math.PI * 2 + rand(-.15, .15), s = rand(.85, 1.15);
    parts.push(gridGeo(8, 4, (u, v) => {
      const r = u * L * s, lat = v * L * .42 * Math.pow(1 - u, .9) * (.55 + .45 * Math.sin(Math.PI * Math.min(1, u * 2.2)));
      const up = Math.pow(u, 1.4) * L * .9 + .012 * Math.sin(u * 22 + v * 6 + k * 3);
      return [Math.cos(phi) * r - Math.sin(phi) * lat, up, Math.sin(phi) * r + Math.cos(phi) * lat];
    }));
  }
  return mergeGeos(parts);
}
function shadowTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
  const g = x.createRadialGradient(64, 64, 4, 64, 64, 64); g.addColorStop(0, 'rgba(0,0,0,.55)'); g.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = g; x.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c);
}
function dotTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d');
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.5, 'rgba(255,255,255,.5)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c);
}

/* Étiquette : texture dépliée de la vraie étiquette (etiquette.jpg), sinon étiquette dessinée */
let LABEL_TEX = null;
async function labelTexture() {
  if (LABEL_TEX) return LABEL_TEX;
  const e = asset('etiquette');
  const img = e && e.texture ? await loadImage('assets/web/' + e.texture) : null;
  let tex;
  if (img) tex = new THREE.Texture(img);
  else {
    const c = document.createElement('canvas'); c.width = 2048; c.height = 1040; const x = c.getContext('2d');
    x.fillStyle = '#7f2621'; x.fillRect(0, 0, 2048, 1040);
    x.strokeStyle = '#f3e9dc'; x.lineWidth = 6; x.strokeRect(760, 150, 528, 740);
    x.fillStyle = '#f3e9dc'; x.textAlign = 'center'; x.font = '700 150px "Cormorant Garamond", serif'; x.fillText('Bissap', 1024, 470); x.fillText('Rek', 1024, 620);
    x.font = 'italic 46px "Cormorant Garamond", serif'; x.fillText('Fait maison à Dunkerque', 1024, 730);
    x.font = '700 52px "Cormorant Garamond", serif'; x.fillText('Originale', 1024, 960);
    tex = new THREE.CanvasTexture(c);
  }
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8; tex.needsUpdate = true;
  LABEL_TEX = tex; return tex;
}

/* Bouteille PET 500 mL (profil relevé sur les photos) */
const BOTTLE = [[0, 0], [.3, 0], [.4, .015], [.465, .05], [.493, .1], [.5, .17], [.5, 1.0], [.497, 1.55], [.5, 2.08], [.495, 2.18], [.48, 2.29], [.452, 2.4], [.415, 2.5],
  [.375, 2.58], [.34, 2.64], [.322, 2.68], [.32, 2.7], [.342, 2.712], [.342, 2.75], [.318, 2.762], [.305, 2.78], [.305, 2.8]];
const B_MID = 1.515, B_TOP = 3.03;
function bottleRadiusAt(y) { for (let i = 1; i < BOTTLE.length; i++) { const [r1, y1] = BOTTLE[i], [r0, y0] = BOTTLE[i - 1]; if (y <= y1) return lerp(r0, r1, (y - y0) / (y1 - y0 || 1)); } return .3; }
function makeBottle(labelTex, { hi = false, seg = 64 } = {}) {
  const g = new THREE.Group();
  const inner = new THREE.Group(); inner.position.y = -B_MID; g.add(inner);
  const shellMat = hi
    ? new THREE.MeshPhysicalMaterial({ color: 0xffffff, transmission: 1, thickness: .05, roughness: .05, ior: 1.45, metalness: 0, clearcoat: 1, clearcoatRoughness: .05, envMapIntensity: 1.4, specularIntensity: 1 })
    : new THREE.MeshPhysicalMaterial({ color: 0xffffff, transparent: true, opacity: .17, roughness: .04, metalness: 0, clearcoat: 1, clearcoatRoughness: .04, envMapIntensity: 1.7, depthWrite: false, specularIntensity: 1 });
  const shell = new THREE.Mesh(new THREE.LatheGeometry(BOTTLE.map(([r, y]) => new THREE.Vector2(r, y)), seg), shellMat);
  shell.renderOrder = 3; inner.add(shell);
  // liquide rouge sombre (jusqu'à l'épaule, comme sur les photos)
  const TOP = 2.6, lp = [new THREE.Vector2(0, .03)];
  for (const [r, y] of BOTTLE) { if (y >= TOP) break; lp.push(new THREE.Vector2(r * .955, Math.max(y, .03))); }
  lp.push(new THREE.Vector2(bottleRadiusAt(TOP) * .955, TOP), new THREE.Vector2(0, TOP));
  const liq = new THREE.Mesh(new THREE.LatheGeometry(lp, seg), liquidMaterial({ mat: { color: 0x1a0204 }, inner: '#8a0c15', outer: '#0c0102', power: 2.8, strength: .6 }));
  inner.add(liq);
  const foam = new THREE.Mesh(new THREE.CylinderGeometry(bottleRadiusAt(TOP + .04) * .955, bottleRadiusAt(TOP) * .955, .05, seg, 1, true),
    new THREE.MeshStandardMaterial({ color: 0xb4545e, roughness: .6, emissive: 0x3a0a10, transparent: true, opacity: .85 }));
  foam.position.y = TOP + .02; inner.add(foam);
  // étiquette enroulée autour du corps
  const LH = 1.614, label = new THREE.Mesh(new THREE.CylinderGeometry(.506, .506, LH, seg + 32, 1, true, Math.PI, Math.PI * 2),
    new THREE.MeshPhysicalMaterial({ map: labelTex, roughness: .48, clearcoat: .35, clearcoatRoughness: .35, envMapIntensity: .55 }));
  label.position.y = .3 + LH / 2; inner.add(label);
  // bouchon blanc strié
  const capG = new THREE.CylinderGeometry(.296, .3, .25, 96, 4, false);
  const p = capG.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), r = Math.hypot(x, z);
    if (r > .2 && Math.abs(y) < .1) { const a = Math.atan2(z, x), k = 1 + .016 * Math.max(0, Math.cos(a * 48)); p.setX(i, x * k); p.setZ(i, z * k); }
  }
  capG.computeVertexNormals();
  const cap = new THREE.Mesh(capG, new THREE.MeshPhysicalMaterial({ color: 0xf4f2ee, roughness: .36, clearcoat: .3, envMapIntensity: 1 }));
  cap.position.y = 2.78 + .125; inner.add(cap);
  g.userData = { shell, liq, label, cap };
  return g;
}

/* Ruban de bissap : tube ondulant déformé dans le shader (spirale animée) */
const RIB_GLSL = `
uniform float uTime; uniform float uR; uniform float uTurns; uniform float uW; uniform float uSeed; uniform float uY0; uniform float uY1; uniform float uSpread; uniform float uSpeed;
attribute vec2 aRib;
vec3 ribC(float u){
  float a = u * 6.28318 * uTurns + uTime * uSpeed + uSeed;
  float y = mix(uY0, uY1, u) + 0.16 * sin(u * 9.0 + uTime * 1.1 + uSeed);
  float r = (uR + 0.2 * sin(u * 7.0 - uTime * 0.8 + uSeed * 2.0)) * uSpread;
  return vec3(cos(a) * r, y, sin(a) * r);
}`;
const RIB_NORMAL = `
float ru = aRib.x, rv = aRib.y;
vec3 rc = ribC(ru);
vec3 rT = normalize(ribC(ru + 0.0025) - ribC(ru - 0.0025));
vec3 rN0 = normalize(cross(rT, vec3(0.0, 1.0, 0.0)));
vec3 rB0 = cross(rN0, rT);
float rtw = ru * 4.5 + uTime * 0.6 + uSeed;
vec3 rN = cos(rtw) * rN0 + sin(rtw) * rB0;
vec3 rB = -sin(rtw) * rN0 + cos(rtw) * rB0;
float rw = uW * pow(sin(3.14159 * ru), 0.6) * (0.85 + 0.15 * sin(ru * 13.0 + uTime * 2.0));
vec3 ribPos = rc + rN * cos(rv) * rw * 0.24 + rB * sin(rv) * rw;
vec3 objectNormal = normalize(rN * cos(rv) + rB * sin(rv) * 0.24);
`;
function ribCenter(U, u, t, out) {
  const s = U.uSeed.value, a = u * 6.28318 * U.uTurns.value + t * U.uSpeed.value + s;
  const y = lerp(U.uY0.value, U.uY1.value, u) + .16 * Math.sin(u * 9 + t * 1.1 + s);
  const r = (U.uR.value + .2 * Math.sin(u * 7 - t * .8 + s * 2)) * U.uSpread.value;
  return out.set(Math.cos(a) * r, y, Math.sin(a) * r);
}
function makeRibbon(params, nu = 240, nv = 14) {
  const U = {}; for (const k of ['uTime', 'uR', 'uTurns', 'uW', 'uSeed', 'uY0', 'uY1', 'uSpread', 'uSpeed']) U[k] = { value: params[k] ?? (k === 'uSpread' ? 1 : 0) };
  const g = new THREE.BufferGeometry(), n = (nu + 1) * (nv + 1);
  const rib = new Float32Array(n * 2), idx = [];
  for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { const k = i * (nv + 1) + j; rib[k * 2] = i / nu; rib[k * 2 + 1] = j / nv * Math.PI * 2; }
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = i * (nv + 1) + j, b = a + nv + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  g.setAttribute('aRib', new THREE.BufferAttribute(rib, 2)); g.setIndex(idx);
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 8);
  const mat = liquidMaterial({ mat: { color: 0x7d0a12, roughness: .12, clearcoat: 1, clearcoatRoughness: .04, envMapIntensity: 1.5, side: THREE.DoubleSide }, inner: '#d62a33', outer: '#3a0306', power: 1.6, strength: .55,
    extra: { key: 'rib', apply: (sh) => {
      Object.assign(sh.uniforms, U);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + RIB_GLSL)
        .replace('#include <beginnormal_vertex>', RIB_NORMAL).replace('#include <begin_vertex>', 'vec3 transformed = ribPos;');
    } } });
  const mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; mesh.userData.U = U;
  return mesh;
}

/* Gouttes qui s'échappent (InstancedMesh) */
class Droplets {
  constructor(n, mat) {
    this.n = n; this.mesh = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 8), mat, n);
    this.mesh.frustumCulled = false; this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.p = Array.from({ length: n }, () => ({ pos: new THREE.Vector3(), vel: new THREE.Vector3(), life: 0, max: 1, size: .04 }));
    this.m = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.s = new THREE.Vector3(); this.up = new THREE.Vector3(0, 1, 0); this.dir = new THREE.Vector3();
    for (let i = 0; i < n; i++) { this.m.makeScale(0, 0, 0); this.mesh.setMatrixAt(i, this.m); }
  }
  spawn(pos, vel, size, life) {
    const d = this.p.find((x) => x.life <= 0); if (!d) return;
    d.pos.copy(pos); d.vel.copy(vel); d.size = size; d.life = d.max = life;
  }
  update(dt, g = -3.2) {
    this.p.forEach((d, i) => {
      if (d.life <= 0) { this.m.makeScale(0, 0, 0); this.mesh.setMatrixAt(i, this.m); return; }
      d.life -= dt; d.vel.y += g * dt; d.pos.addScaledVector(d.vel, dt);
      const k = Math.max(0, d.life / d.max), sp = d.vel.length();
      this.dir.copy(d.vel).normalize(); this.q.setFromUnitVectors(this.up, this.dir);
      const s = d.size * Math.sqrt(k); this.s.set(s, s * (1 + sp * .35), s);
      this.m.compose(d.pos, this.q, this.s); this.mesh.setMatrixAt(i, this.m);
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

/* Gestion des vues 3D : jamais plus de 2 scènes 3D rendues en même temps */
const Views = {
  list: [],
  add(v) { this.list.push(v); return v; },
  tick(dt) {
    let n = 0;
    for (const v of this.list) {
      if (!v.ready || !v.wanted) continue;
      if (n >= 2) break;
      v.update(Math.min(dt, .05)); v.renderer.render(v.scene, v.camera); n++;
    }
  },
};
function watchSize(view, el) {
  const fit = () => { const w = Math.max(1, el.clientWidth), h = Math.max(1, el.clientHeight); view.renderer.setSize(w, h, false); view.resize(w, h); };
  new ResizeObserver(fit).observe(el); fit();
}
function lights(scene, { key = 2.3, rim = 4.2 } = {}) {
  scene.add(new THREE.HemisphereLight(0xfff0e0, 0x2a0808, .55));
  const k = new THREE.DirectionalLight(0xfff1dc, key); k.position.set(-3.5, 4, 5); scene.add(k);
  const r1 = new THREE.DirectionalLight(0xE8CF8A, rim); r1.position.set(3, 3.5, -4); scene.add(r1);
  const r2 = new THREE.DirectionalLight(0xffb070, rim * .6); r2.position.set(-3.2, 1, -3.5); scene.add(r2);
  const red = new THREE.PointLight(0xff2a2a, 6, 9, 1.6); red.position.set(1.8, -1.2, 2.2); scene.add(red);
}

/* ═══════════ Scène 1 : bouteille + tourbillon de bissap ═══════════ */
class HeroView {
  constructor(canvas) { this.canvas = canvas; this.wanted = true; this.ready = false; this.dive = 0; this.intro = 0; this.t = 0; this.rotY = 0; this.vel = 0; this.drag = null; this.tmp = new THREE.Vector3(); this.tmp2 = new THREE.Vector3(); }
  async init() {
    const r = this.renderer = makeRenderer(this.canvas);
    const s = this.scene = new THREE.Scene();
    s.environment = makeEnv(r); s.environmentIntensity = .95;
    this.camera = new THREE.PerspectiveCamera(30, 1, .1, 80);
    lights(s);
    const label = await labelTexture();
    this.world = new THREE.Group(); s.add(this.world);
    // halo doré derrière la bouteille (contre-jour)
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uC: { value: new THREE.Color('#e9b75a') }, uO: { value: .85 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform vec3 uC; uniform float uO; varying vec2 vUv; void main(){ vec2 q = (vUv - .5) * vec2(2.0, 1.6); float d = length(q); float a = pow(max(0., 1. - d), 2.4) * uO; gl_FragColor = vec4(uC * a, a); }',
    }));
    glow.scale.set(5.2, 6.4, 1); glow.position.set(0, .15, -1.6); this.glow = glow; this.world.add(glow);
    this.bottle = makeBottle(label, { hi: !LOW, seg: LOW ? 48 : 72 }); this.world.add(this.bottle);
    // rubans
    this.ribs = [
      makeRibbon({ uR: 1.06, uTurns: 1.3, uW: .32, uSeed: 0, uY0: -1.6, uY1: 1.7, uSpeed: .5 }, LOW ? 170 : 260, LOW ? 10 : 14),
      makeRibbon({ uR: 1.38, uTurns: .85, uW: .13, uSeed: 2.4, uY0: -1.25, uY1: 1.35, uSpeed: -.38 }, LOW ? 120 : 180, 10),
    ];
    this.ribs.forEach((m) => this.world.add(m));
    // éclaboussures
    const dm = liquidMaterial({ mat: { color: 0x8a0c14, roughness: .08, clearcoat: 1 }, inner: '#e0333c', outer: '#3a0306', power: 1.4, strength: .7 });
    this.drops = new Droplets(LOW ? 18 : 42, dm); this.world.add(this.drops.mesh);
    // glaçons, fleurs séchées, menthe
    this.floaters = [];
    const iceG = new RoundedBoxGeometry(1, 1, 1, 3, .14), iceM = iceMaterial(!LOW);
    const dryG = driedGeo(), dryM = new THREE.MeshStandardMaterial({ color: 0x5c0b13, roughness: .62, emissive: 0x1a0204, side: THREE.DoubleSide });
    const mintG = mintGeo(), mintM = new THREE.MeshStandardMaterial({ color: 0x4E7D3A, roughness: .5, side: THREE.DoubleSide, emissive: 0x0b1a06 });
    const add = (geo, mat, n, scale, kind) => {
      for (let i = 0; i < n; i++) {
        const m = new THREE.Mesh(geo, mat); const sc = rand(scale[0], scale[1]);
        m.scale.set(sc * rand(.9, 1.1), sc * rand(.85, 1.08), sc * rand(.9, 1.1)); m.rotation.set(rand(0, 6), rand(0, 6), rand(0, 6));
        this.world.add(m);
        this.floaters.push({ m, kind, sc: m.scale.clone(), ang: rand(0, Math.PI * 2), rad: rand(1.55, 2.7), y: rand(-1.9, 2.0), spd: rand(.06, .14) * (Math.random() < .5 ? -1 : 1),
          bob: rand(.06, .16), ph: rand(0, 6), rs: new THREE.Vector3(rand(-.5, .5), rand(-.6, .6), rand(-.4, .4)) });
      }
    };
    add(iceG, iceM, LOW ? 5 : 8, [.2, .29], 'ice');
    add(dryG, dryM, LOW ? 5 : 8, [.9, 1.3], 'dry');
    add(mintG, mintM, LOW ? 4 : 7, [.85, 1.2], 'mint');
    this.bindPointer();
    watchSize(this, this.canvas);
    this.ready = true;
  }
  resize(w, h) {
    const cam = this.camera, aspect = w / h, small = w < 760;
    cam.aspect = aspect;
    let Hv = B_TOP / (small ? .5 : .62);
    const needW = small ? 3.3 : 6.2; if (Hv * aspect < needW) Hv = needW / aspect;
    this.Hv = Hv; this.d0 = Hv / 2 / Math.tan(THREE.MathUtils.degToRad(cam.fov / 2));
    this.lookY = (small ? .03 : .07) * Hv; this.small = small;
    this.floaters.forEach((f) => { f.radK = small ? .72 : 1; f.yK = small ? 1.25 : 1; });
    cam.updateProjectionMatrix();
  }
  bindPointer() {
    const c = this.canvas;
    c.addEventListener('pointerdown', (e) => { this.drag = { x: e.clientX, y: e.clientY, id: e.pointerId, moved: false }; this.vel = 0; });
    addEventListener('pointermove', (e) => {
      if (!this.drag || e.pointerId !== this.drag.id) return;
      const dx = e.clientX - this.drag.x, dy = e.clientY - this.drag.y;
      if (!this.drag.moved && Math.abs(dy) > Math.abs(dx) * 1.2 && e.pointerType !== 'mouse') { this.drag = null; return; }
      this.drag.moved = true; this.drag.x = e.clientX; this.drag.y = e.clientY;
      this.rotY += dx * .012; this.vel = dx * .012 * 60;
      if (Math.random() < .08) Sound.clink(1, .4);
    }, { passive: true });
    const end = () => { this.drag = null; };
    addEventListener('pointerup', end); addEventListener('pointercancel', end);
  }
  update(dt) {
    this.t += dt; const t = this.t, dv = this.dive, it = this.intro;
    // rotation : inertie puis retour doux en place
    if (!this.drag) { const target = Math.round(this.rotY / (Math.PI * 2)) * Math.PI * 2; this.vel += (target - this.rotY) * 9 * dt; this.vel *= Math.exp(-3.2 * dt); this.rotY += this.vel * dt; }
    const b = this.bottle;
    b.rotation.y = this.rotY + Math.sin(t * .45) * .22 * (1 - dv) + (1 - it) * -1.6 + dv * 1.2;
    b.rotation.z = Math.sin(t * .7) * .035 + (1 - it) * .25;
    b.position.y = Math.sin(t * .9) * .05 - (1 - it) * 5;
    // rubans
    this.ribs.forEach((m, i) => { const U = m.userData.U; U.uTime.value = t; U.uSpread.value = (1 + dv * 1.4) * (.2 + .8 * it); U.uW.value = (i ? .13 : .32) * it; });
    // éclaboussures depuis le ruban principal
    if (it > .5 && Math.random() < (LOW ? .35 : .7)) {
      const U = this.ribs[0].userData.U, u = rand(.12, .88);
      ribCenter(U, u, t, this.tmp); ribCenter(U, u + .01, t, this.tmp2);
      const tan = this.tmp2.sub(this.tmp).normalize();
      const out = this.tmp.clone().setY(0).normalize();
      const vel = tan.multiplyScalar(rand(1.2, 2.4) * Math.sign(U.uSpeed.value)).addScaledVector(out, rand(.4, 1.1)).add(new THREE.Vector3(0, rand(.4, 1.4), 0));
      this.drops.spawn(this.tmp, vel, rand(.025, .06), rand(.6, 1.3));
    }
    this.drops.update(dt);
    // objets flottants
    this.floaters.forEach((f) => {
      f.ang += f.spd * dt;
      const rad = f.rad * f.radK * (1 + dv * 2.2) * (.4 + .6 * it), y = f.y * f.yK + Math.sin(t * .8 + f.ph) * f.bob;
      f.m.position.set(Math.cos(f.ang) * rad, y, Math.sin(f.ang) * rad * .85 - .2);
      f.m.rotation.x += f.rs.x * dt; f.m.rotation.y += f.rs.y * dt; f.m.rotation.z += f.rs.z * dt;
      f.m.scale.copy(f.sc).multiplyScalar(Math.max(.001, it));
    });
    this.glow.material.uniforms.uO.value = .85 * it * (1 - dv * .5);
    // caméra : légère parallaxe souris, puis plongée dans le liquide au défilement
    const mx = parseFloat(root.style.getPropertyValue('--mx')) || 0, my = parseFloat(root.style.getPropertyValue('--my')) || 0;
    const e = dv * dv * (3 - 2 * dv);
    const d = lerp(this.d0, .8, e), ly = lerp(this.lookY, .74, e);
    this.camera.position.set(mx * .5 * (1 - e), ly - my * .25 * (1 - e), d);
    this.camera.lookAt(0, ly, 0);
    this.camera.fov = lerp(30, 40, e); this.camera.updateProjectionMatrix();
  }
}

/* ═══════════ Scène 5 : le verre à remplir ═══════════ */
const GLASS = [[0, 0], [.58, 0], [.63, .015], [.655, .05], [.66, .2], [.74, 2.1], [.745, 2.16], [.737, 2.185], [.722, 2.175], [.715, 2.12], [.64, .34], [.6, .3], [.4, .29], [0, .29]];
const rIn = (y) => lerp(.64, .715, clamp((y - .34) / (2.12 - .34)));
class PourView {
  constructor(canvas, ctrl) { this.canvas = canvas; this.ctrl = ctrl; this.wanted = false; this.ready = false; this.t = 0; this.tilt = 0; this.lastFill = -1; this.v = new THREE.Vector3(); }
  async init() {
    const r = this.renderer = makeRenderer(this.canvas);
    const s = this.scene = new THREE.Scene();
    s.environment = makeEnv(r); s.environmentIntensity = 1;
    this.camera = new THREE.PerspectiveCamera(30, 1, .1, 60);
    lights(s, { key: 2.1, rim: 3.6 });
    const label = await labelTexture();
    // ombre douce sous le verre
    const sh = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.6), new THREE.MeshBasicMaterial({ map: shadowTexture(), transparent: true, depthWrite: false }));
    sh.rotation.x = -Math.PI / 2; sh.position.y = .002; s.add(sh);
    // verre
    const gm = !LOW
      ? new THREE.MeshPhysicalMaterial({ color: 0xffffff, transmission: 1, thickness: .2, roughness: .03, ior: 1.5, metalness: 0, clearcoat: 1, envMapIntensity: 1.4, specularIntensity: 1 })
      : new THREE.MeshPhysicalMaterial({ color: 0xffffff, transparent: true, opacity: .2, roughness: .03, metalness: 0, clearcoat: 1, envMapIntensity: 1.8, depthWrite: false, specularIntensity: 1 });
    this.glass = new THREE.Mesh(new THREE.LatheGeometry(GLASS.map(([a, b]) => new THREE.Vector2(a, b)), 72), gm);
    this.glass.renderOrder = 3; s.add(this.glass);
    this.liqMat = liquidMaterial({ mat: { color: 0x1a0204 }, inner: '#8e0d16', outer: '#0e0102', power: 2.4, strength: .58 });
    this.liquid = new THREE.Mesh(new THREE.BufferGeometry(), this.liqMat); s.add(this.liquid);
    // glaçons (le verre est rempli de glaçons avant de verser, comme dans la vidéo)
    const iceG = new RoundedBoxGeometry(1, 1, 1, 3, .14);
    const rest = LOW ? [[-.24, .52, -.08], [.25, .52, .12], [.02, .93, -.16], [-.06, 1.34, .1]] : [[-.25, .52, -.1], [.26, .52, .12], [.0, .52, .3], [.04, .93, -.18], [-.2, 1.32, .1]];
    this.ices = rest.map(([x, y, z], i) => {
      const m = new THREE.Mesh(iceG, iceMaterial(!LOW)); const sc = rand(.36, .42); m.scale.set(sc, sc * rand(.9, 1), sc);
      m.position.set(x, y, z); m.rotation.set(rand(-.4, .4), rand(0, 3), rand(-.4, .4)); s.add(m);
      return { m, rest: y, x, z, ph: rand(0, 6), white: m.material.color.clone() };
    });
    this.topRest = Math.max(...rest.map((r) => r[1]));
    // bouteille qui verse
    this.bottle = makeBottle(label, { hi: false, seg: 48 }); this.bottle.scale.setScalar(.62); s.add(this.bottle);
    // filet de bissap
    this.streamMat = liquidMaterial({ mat: { color: 0x9a0d17, roughness: .08, clearcoat: 1 }, inner: '#ff3b44', outer: '#4a0408', power: 1.2, strength: .9 });
    this.stream = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 14, 1, true), this.streamMat); s.add(this.stream);
    this.drops = new Droplets(LOW ? 12 : 24, this.streamMat); s.add(this.drops.mesh);
    // bulles
    const nb = LOW ? 30 : 60; this.bub = Array.from({ length: nb }, () => ({ x: rand(-.5, .5), y: rand(.35, 1), z: rand(-.5, .5), v: rand(.25, .7) }));
    this.bubGeo = new THREE.BufferGeometry(); this.bubGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(nb * 3), 3));
    this.bubbles = new THREE.Points(this.bubGeo, new THREE.PointsMaterial({ size: .05, map: dotTexture(), transparent: true, depthWrite: false, color: 0xffb3bb, opacity: .8 }));
    this.bubbles.frustumCulled = false; s.add(this.bubbles);
    // feuille de menthe qui tombe quand le verre est plein
    this.mint = new THREE.Mesh(mintGeo(.62, .22), new THREE.MeshStandardMaterial({ color: 0x4E7D3A, roughness: .45, side: THREE.DoubleSide, emissive: 0x0c1c07 }));
    this.mint.visible = false; s.add(this.mint);
    watchSize(this, this.canvas);
    this.ready = true;
  }
  resize(w, h) {
    const cam = this.camera, aspect = w / h; cam.aspect = aspect;
    let Hv = 3.75; if (Hv * aspect < 3.3) Hv = 3.3 / aspect;
    const d = Hv / 2 / Math.tan(THREE.MathUtils.degToRad(15));
    cam.position.set(.42, 1.55 + d * .26, d); cam.lookAt(.42, 1.6, 0); cam.updateProjectionMatrix();
  }
  dropMint() {
    const m = this.mint, yT = .3 + 1.62;
    m.visible = true; m.position.set(.25, 3.9, .1); m.rotation.set(-1.1, .4, .6);
    gsap.to(m.position, { y: yT + .04, x: .12, duration: 1.1, ease: 'bounce.out' });
    gsap.to(m.rotation, { x: -1.45, z: .2, y: 1.1, duration: 1.1, ease: 'power2.out' });
  }
  hideMint() { this.mint.visible = false; }
  update(dt) {
    this.t += dt; const c = this.ctrl, f = c.fill, t = this.t;
    // inclinaison de la bouteille
    this.tilt += ((c.pouring ? 1 : 0) - this.tilt) * (1 - Math.exp(-dt * 7));
    const k = this.tilt, e = k * k * (3 - 2 * k), b = this.bottle;
    b.position.set(lerp(1.62, 1.05, e), lerp(1.2, 2.85, e) + Math.sin(t * 1.3) * .02, lerp(.25, 0, e));
    b.rotation.set(0, lerp(-.5, 0, e), lerp(.08, 2.05, e) + Math.sin(t * 7) * .01 * e);
    // liquide
    const yT = .3 + f * 1.62;
    if (Math.abs(f - this.lastFill) > .001) {
      this.lastFill = f;
      this.liquid.visible = f > .004;
      if (this.liquid.visible) {
        const pts = [new THREE.Vector2(0, .3), new THREE.Vector2(.59, .3), new THREE.Vector2(.63, .34)];
        if (yT > .36) pts.push(new THREE.Vector2(rIn(yT) * .985, yT)); pts.push(new THREE.Vector2(0, yT));
        this.liquid.geometry.dispose(); this.liquid.geometry = new THREE.LatheGeometry(pts, 56);
      }
    }
    // glaçons : montent avec le liquide et se teintent de rouge
    const lift = Math.max(0, yT - .12 - this.topRest);
    this.ices.forEach((ic, i) => {
      const y = ic.rest + lift + (lift > 0 ? Math.sin(t * 2 + ic.ph) * .015 : 0);
      ic.m.position.y = y;
      const red = smooth(y - .25, y + .1, yT);
      ic.m.material.color.copy(ic.white).lerp(new THREE.Color('#c2343e'), red * .85);
      if (ic.m.material.transmission) ic.m.material.attenuationColor.set('#e6f4ff').lerp(new THREE.Color('#8e0f18'), red);
      else ic.m.material.opacity = .5 + red * .3;
    });
    // filet de bissap entre le goulot et la surface
    const pour = c.pouring && k > .85 && f < 1;
    const mouth = this.v.set(0, (B_TOP - B_MID) * 1, 0); b.localToWorld(mouth);
    const r = pour ? .045 * (.85 + .15 * Math.sin(t * 25)) : 0;
    this.stream.visible = pour;
    if (pour) {
      const len = Math.max(.05, mouth.y - yT);
      this.stream.position.set(mouth.x, mouth.y - len / 2, mouth.z); this.stream.scale.set(r, len, r);
      if (Math.random() < .6) this.drops.spawn(new THREE.Vector3(mouth.x, yT + .02, mouth.z), new THREE.Vector3(rand(-.6, .6), rand(.6, 1.4), rand(-.6, .6)), rand(.018, .035), rand(.25, .5));
    }
    this.drops.update(dt, -6);
    // bulles
    const arr = this.bubGeo.attributes.position.array, show = f > .04;
    this.bub.forEach((p, i) => {
      p.y += p.v * dt * (pour ? 1.6 : .6);
      const top = yT - .03; if (p.y > top || p.y < .32) { p.y = .33 + Math.random() * .15; p.x = rand(-.5, .5); p.z = rand(-.5, .5); }
      const lim = rIn(p.y) * .9, rr = Math.hypot(p.x, p.z); const kk = rr > lim ? lim / rr : 1;
      arr[i * 3] = show && p.y < top ? p.x * kk : 999; arr[i * 3 + 1] = p.y; arr[i * 3 + 2] = p.z * kk;
    });
    this.bubGeo.attributes.position.needsUpdate = true;
    if (this.mint.visible) this.mint.position.y += Math.sin(t * 2) * .0008;
  }
}

/* ═══════════ Scène 6 : la bouteille qui tombe et rebondit ═══════════ */
class DropView {
  constructor(canvas) { this.canvas = canvas; this.wanted = false; this.ready = false; this.t = 0; this.y = 6; this.vy = 0; this.wob = 0; this.wv = 0; }
  async init() {
    const r = this.renderer = makeRenderer(this.canvas);
    const s = this.scene = new THREE.Scene(); s.environment = makeEnv(r);
    this.camera = new THREE.PerspectiveCamera(28, 1, .1, 40);
    lights(s, { key: 2.6, rim: 3 });
    this.bottle = makeBottle(await labelTexture(), { hi: false, seg: 48 }); s.add(this.bottle);
    this.shadow = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 2.2), new THREE.MeshBasicMaterial({ map: shadowTexture(), transparent: true, depthWrite: false }));
    this.shadow.rotation.x = -Math.PI / 2; this.shadow.position.y = -B_MID; s.add(this.shadow);
    watchSize(this, this.canvas);
    this.ready = true;
  }
  resize(w, h) {
    const cam = this.camera; cam.aspect = w / h;
    let Hv = 3.9; if (Hv * cam.aspect < 2.2) Hv = 2.2 / cam.aspect;
    const d = Hv / 2 / Math.tan(THREE.MathUtils.degToRad(14));
    cam.position.set(0, .9, d); cam.lookAt(0, .1, 0); cam.updateProjectionMatrix();
  }
  play() { this.y = 6; this.vy = 0; this.wob = .5; this.wv = 0; this.bounces = 0; this.bottle.rotation.y = -.4; }
  update(dt) {
    this.t += dt;
    this.vy -= 22 * dt; this.y += this.vy * dt;
    if (this.y < 0) { this.y = 0; if (Math.abs(this.vy) > 1.2) { this.vy = -this.vy * .42; this.wv += rand(-3, 3); this.bounces++; Sound.clink(1, .7); } else this.vy = 0; }
    this.wv += -this.wob * 40 * dt; this.wv *= Math.exp(-4 * dt); this.wob += this.wv * dt;
    const b = this.bottle; b.position.y = this.y; b.rotation.z = this.wob * .35; b.rotation.y += dt * .5;
    const k = clamp(1 - this.y / 5); this.shadow.material.opacity = .9 * k; this.shadow.scale.setScalar(.6 + .4 * k);
  }
}

/* ═══════════════════════════════════════════════════════════════
   Panier + message WhatsApp
   ═══════════════════════════════════════════════════════════════ */
const Cart = {
  key: 'bissap-rek-panier', q: {},
  load() { try { this.q = JSON.parse(localStorage.getItem(this.key)) || {}; } catch (e) { this.q = {}; } },
  save() { try { localStorage.setItem(this.key, JSON.stringify(this.q)); } catch (e) { /* navigation privée */ } },
  get: (id) => PRODUCTS.find((p) => p.id === id),
  count() { return Object.values(this.q).reduce((a, b) => a + b, 0); },
  add(id, n = 1) { this.set(id, (this.q[id] || 0) + n); },
  set(id, n) { this.q[id] = Math.max(0, Math.min(20, n)); if (!this.q[id]) delete this.q[id]; this.save(); this.render(); },
  render() {
    const box = $('#cart'); if (!box) return;
    box.innerHTML = PRODUCTS.map((p) => {
      const n = this.q[p.id] || 0;
      const price = p.price == null ? `<span class="is-tbc">${TBC}</span>` : euro(p.price);
      return `<div class="cart-line${n ? '' : ' is-zero'}" data-id="${p.id}">
        <p class="cl-name">${p.name}<span class="cl-detail">${p.detail}</span></p>
        <p class="cl-price">${price}</p>
        <div class="stepper"><button type="button" data-step="-1" aria-label="Retirer un ${p.name}" ${n ? '' : 'disabled'}>−</button><output aria-live="polite" aria-label="Quantité ${p.name}">${n}</output><button type="button" data-step="1" aria-label="Ajouter un ${p.name}">+</button></div>
      </div>`;
    }).join('');
    let sum = 0; const tbc = [];
    const lines = PRODUCTS.filter((p) => this.q[p.id]).map((p) => {
      const n = this.q[p.id];
      if (p.price == null) { tbc.push(p.name); return `- ${n} × ${p.name} (${p.detail}) : prix à confirmer`; }
      sum += n * p.price; return `- ${n} × ${p.name} (${p.detail}) : ${euro(n * p.price)}`;
    });
    const total = euro(sum) + (tbc.length ? ' + prix à confirmer' : '');
    $('#cart-total').textContent = lines.length ? total : '0 €';
    const note = $('#cart-note');
    note.hidden = !tbc.length;
    if (tbc.length) note.textContent = `Le prix ${tbc.length > 1 ? 'des articles' : 'du ' + tbc[0]} reste à confirmer : il te sera précisé sur WhatsApp.`;
    const send = $('#send-order'), empty = !lines.length;
    const msg = `Bonjour Bissap Rek ! Je voudrais commander :\n${lines.join('\n')}\nTotal : ${total}`;
    send.href = `https://wa.me/${WHATSAPP}?text=${encodeURIComponent(msg)}`;
    send.setAttribute('aria-disabled', String(empty));
    $('#order-empty').hidden = !empty;
    const c = this.count();
    $$('[data-cart-count]').forEach((el) => { el.textContent = c; });
    root.classList.toggle('has-items', c > 0);
    updateFloat();
  },
  init() {
    this.load();
    $('#cart').addEventListener('click', (e) => {
      const b = e.target.closest('[data-step]'); if (!b) return;
      const id = b.closest('.cart-line').dataset.id; this.add(id, +b.dataset.step);
      Sound.clink(1, .5);
      const out = $(`.cart-line[data-id="${id}"] output`); if (out && !RM) gsap.fromTo(out, { scale: 1.5 }, { scale: 1, duration: .4, ease: 'back.out(3)' });
      const s = $(`.cart-line[data-id="${id}"] [data-step="${b.dataset.step}"]`); if (s && !s.disabled) s.focus();
    });
    $('#send-order').addEventListener('click', (e) => { if (!this.count()) e.preventDefault(); });
    $$('[data-add]').forEach((b) => b.addEventListener('click', () => {
      this.add(b.dataset.add); Sound.clink(2, .7);
      const txt = b.dataset.label || (b.dataset.label = b.textContent);
      b.textContent = 'Ajouté ✦'; b.classList.add('is-added');
      clearTimeout(b._t); b._t = setTimeout(() => { b.textContent = txt; b.classList.remove('is-added'); }, 1600);
      flyToCart(b);
    }));
    this.render();
  },
};
let inCommander = false;
function updateFloat() { root.classList.toggle('show-float', Cart.count() > 0 && !inCommander); }
function flyToCart(from) {
  const target = isSmall() && root.classList.contains('show-float') ? $('.float-cta b') : $('.cart-btn');
  if (!target || RM) return;
  const a = from.getBoundingClientRect(), b = target.getBoundingClientRect();
  const d = document.createElement('div'); d.className = 'fly-drop'; d.innerHTML = '<svg viewBox="0 0 20 30"><use href="#drop"/></svg>';
  document.body.appendChild(d);
  gsap.set(d, { x: a.left + a.width / 2 - 9, y: a.top + a.height / 2 - 13 });
  gsap.to(d, { x: b.left + b.width / 2 - 9, duration: .8, ease: 'power1.inOut' });
  gsap.to(d, { y: b.top + b.height / 2 - 13, duration: .8, ease: 'back.in(1.6)', onComplete: () => { d.remove(); gsap.fromTo(target, { scale: 1.35 }, { scale: 1, duration: .5, ease: 'elastic.out(1, .4)' }); } });
  gsap.to(d, { rotation: 360, scale: .6, duration: .8 });
}

/* ═══════════════════════════════════════════════════════════════
   Scène 2 : l'hibiscus qui s'ouvre pétale par pétale
   ═══════════════════════════════════════════════════════════════ */
function buildFlower() {
  const svg = $('.flower'); if (!svg) return [];
  const petal = 'M0 0C-34-6-68-44-54-80-46-102-18-104 0-90 18-104 46-102 54-80 68-44 34-6 0 0Z';
  const ruffle = 'M-54-80c7-7 11 3 18-4s9 5 16-2 9 3 20-4 11 7 18 0 9 9 16 2';
  const veins = 'M0-6C-6-32-9-60-5-88M0-6C7-32 11-60 7-88M0-6C-18-30-31-54-36-76M0-6C18-30 31-54 36-76';
  let s = `<defs><radialGradient id="pg" cx="0" cy="0" r="100" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#3d070a"/><stop offset=".22" stop-color="#5E0F12"/><stop offset=".45" stop-color="#A3161A"/><stop offset=".85" stop-color="#C8262B"/><stop offset="1" stop-color="#d9474a"/></radialGradient></defs>`;
  s += `<g class="fl-all"><g class="fl-leaves">${[[-150, 1], [150, -1], [-30, 1]].map(([r, f]) => `<g transform="rotate(${r}) scale(${f} 1)"><path d="M0 -40C-30-70-26-110 0-128 26-110 30-70 0-40Z" fill="#2f5226" stroke="#C9A24A" stroke-width=".8" stroke-opacity=".5"/><path d="M0-42V-124" stroke="#4E7D3A" stroke-width="1.4"/></g>`).join('')}</g>`;
  for (let k = 0; k < 5; k++) {
    const r = k * 72 - 18;
    s += `<g transform="rotate(${r})"><g class="petal"><path d="${petal}" fill="url(#pg)" stroke="#E8CF8A" stroke-width=".9" stroke-opacity=".55"/><path d="${ruffle}" fill="none" stroke="#5E0F12" stroke-width="1.3" opacity=".35"/><path d="${veins}" fill="none" stroke="#3d070a" stroke-width="1.1" opacity=".45"/></g></g>`;
  }
  s += `<g class="fl-heart"><circle r="16" fill="#3d070a"/><path d="M0 0C6-20 18-46 34-66" fill="none" stroke="#E8CF8A" stroke-width="4" stroke-linecap="round"/>${[[30, -64], [36, -60], [35, -70], [40, -66], [29, -72]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3.4" fill="#E8CF8A"/>`).join('')}<circle cx="41" cy="-76" r="4.2" fill="#C8262B"/></g></g>`;
  svg.innerHTML = s;
  return $$('.petal', svg);
}

/* ═══════════════════════════════════════════════════════════════
   Scène 3 : le filet de bissap qui serpente entre les photos
   ═══════════════════════════════════════════════════════════════ */
const SNAPS = {
  big: [[8, 30, 15, -5], [31, 47, 15, 4], [55, 21, 15, -3], [76, 43, 15, 5]],
  small: [[6, 24, 40, -5], [52, 33, 40, 4], [8, 52, 40, -3], [52, 61, 40, 5]],
};
const FILET_PTS = {
  big: [[-.05, .3], [.05, .29], [.16, .45], [.27, .7], [.385, .62], [.48, .86], [.56, .7], [.625, .38], [.73, .17], [.835, .58], [.95, .74], [1.06, .66]],
  small: [[1.06, .17], [.7, .2], [.3, .33], [.5, .43], [.74, .45], [.55, .56], [.27, .64], [.5, .7], [.74, .75], [.6, .87], [.3, .9], [-.07, .86]],
};
function catmull(pts) {
  let d = `M${f1(pts[0][0])} ${f1(pts[0][1])}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6], c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += `C${f1(c1[0])} ${f1(c1[1])} ${f1(c2[0])} ${f1(c2[1])} ${f1(p2[0])} ${f1(p2[1])}`;
  }
  return d;
}
const Filet = {
  p: 0, len: 1,
  init() {
    this.scene = $('#filet'); this.back = $('.filet-back'); this.front = $('.filet-front');
    new ResizeObserver(() => this.layout()).observe(this.scene); this.layout();
  },
  layout() {
    const W = this.scene.clientWidth, H = this.scene.clientHeight; if (!W || !H) return;
    const mode = W < 760 ? 'small' : 'big';
    $$('.snap', this.scene).forEach((s, i) => { const [x, y, w, r] = SNAPS[mode][i]; Object.assign(s.style, { left: x + '%', top: y + '%' }); s.style.setProperty('--sw', (mode === 'big' ? Math.min(w * W / 100, H * .3) : w * W / 100) + 'px'); s.style.setProperty('--sr', r + 'deg'); });
    const d = catmull(FILET_PTS[mode].map(([x, y]) => [x * W, y * H]));
    const w = mode === 'big' ? 26 : 17;
    const strokes = (id) => `<path class="fs-shadow" d="${d}" fill="none" stroke="rgba(61,7,10,.22)" stroke-width="${w + 8}" stroke-linecap="round" transform="translate(3 7)"/>`
      + `<path d="${d}" fill="none" stroke="#6e0b12" stroke-width="${w}" stroke-linecap="round"/>`
      + `<path d="${d}" fill="none" stroke="#C8262B" stroke-width="${w * .7}" stroke-linecap="round"/>`
      + `<path d="${d}" fill="none" stroke="#e2474c" stroke-width="${w * .32}" stroke-linecap="round" transform="translate(-1.5 -2.5)"/>`
      + `<path d="${d}" fill="none" stroke="rgba(255,236,236,.75)" stroke-width="${Math.max(2, w * .1)}" stroke-linecap="round" transform="translate(-3 -4.5)"/>`;
    // devant : seulement là où le filet croise les photos 2 et 4
    const clip = [1, 3].map((k) => { const el = $(`.snap[data-k="${k}"] .snap-frame`, this.scene); const r = this.rect(el); return `<rect x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}"/>`; }).join('');
    this.back.innerHTML = `<g class="fs">${strokes()}</g>`;
    this.front.innerHTML = `<defs><clipPath id="filet-clip">${clip}</clipPath></defs><g class="fs" clip-path="url(#filet-clip)">${strokes()}</g>`
      + `<g class="fl-follow">${['dried', 'drop', 'dried', 'drop', 'drop'].map((s, i) => `<use href="#${s}" class="ff ff-${s}" width="${s === 'dried' ? 34 : 14}" height="${s === 'dried' ? 34 : 21}"/>`).join('')}</g>`;
    this.paths = $$('.fs path', this.scene);
    this.len = this.paths[0].getTotalLength();
    this.paths.forEach((p) => { p.style.strokeDasharray = `${this.len} ${this.len + 40}`; });
    this.ref = this.paths[0]; this.ff = $$('.ff', this.front);
    this.set(this.p);
  },
  rect(el) {
    // rectangle (sans rotation) de la photo dans le repère de la scène
    const s = el.closest('.snap'), W = this.scene.clientWidth, H = this.scene.clientHeight;
    const x = parseFloat(s.style.left) / 100 * W, y = parseFloat(s.style.top) / 100 * H;
    return { x: f1(x - 6), y: f1(y - 6), w: f1(s.offsetWidth + 12), h: f1(el.offsetHeight + 12) };
  },
  set(p) {
    this.p = p; if (!this.paths) return;
    const off = this.len * (1 - p);
    this.paths.forEach((el) => { el.style.strokeDashoffset = off; });
    const head = this.len * p, t = performance.now() / 1000;
    this.ff.forEach((u, i) => {
      const at = head - [0, 46, 120, 170, 240][i] * (this.len / 2600 + .6);
      if (p <= 0.002 || p >= .995 || at < 0) { u.style.opacity = 0; return; }
      const pt = this.ref.getPointAtLength(at), pt2 = this.ref.getPointAtLength(Math.min(this.len, at + 2));
      const a = Math.atan2(pt2.y - pt.y, pt2.x - pt.x), off2 = (i ? Math.sin(t * 3 + i) * 14 + (i % 2 ? 22 : -22) : 0);
      const x = pt.x - Math.sin(a) * off2, y = pt.y + Math.cos(a) * off2, isD = u.classList.contains('ff-dried'), sz = isD ? 34 : 14;
      u.style.opacity = 1;
      u.setAttribute('transform', `translate(${f1(x - sz / 2)} ${f1(y - sz / 2)}) rotate(${isD ? f1(at * .6) : f1(a * 57.3 - 90)} ${sz / 2} ${sz / 2})`);
    });
  },
};

/* Fil doré qui serpente sous les packs */
const PacksLine = {
  p: 0,
  init() { this.track = $('.packs-track'); this.svg = $('.packs-filet'); new ResizeObserver(() => this.layout()).observe(this.track); this.layout(); },
  layout() {
    const W = this.track.clientWidth, H = this.track.clientHeight; if (!W) return;
    const big = innerWidth >= 760, pts = [];
    const N = big ? 28 : 18, A = big ? .13 : .07;
    for (let j = 0; j <= N; j++) { const u = j / N; pts.push([u * W, H * ((big ? .62 : .66) + A * Math.sin(j * 1.1) + A * .38 * Math.sin(j * 2.7 + 1))]); }
    const d = catmull(pts);
    this.svg.innerHTML = `<path d="${d}" fill="none" stroke="rgba(13,6,6,.25)" stroke-width="5" stroke-linecap="round" transform="translate(2 5)"/><path d="${d}" fill="none" stroke="#E8CF8A" stroke-width="2.4" stroke-linecap="round"/><path d="${d}" fill="none" stroke="#C9A24A" stroke-width="1" stroke-dasharray="2 9" transform="translate(0 7)"/><use href="#hibiscus" class="pl-head" width="54" height="54" style="color:#E8CF8A;--c2:#5E0F12;--c3:#5E0F12"/>`;
    this.paths = $$('path', this.svg); this.len = this.paths[1].getTotalLength(); this.head = $('.pl-head', this.svg);
    this.paths.forEach((p) => { p.style.strokeDasharray = `${this.len} ${this.len + 20}`; });
    this.set(this.p);
  },
  set(p) {
    this.p = p; if (!this.paths) return;
    this.paths.forEach((el) => { el.style.strokeDashoffset = this.len * (1 - p); });
    const pt = this.paths[1].getPointAtLength(this.len * p);
    this.head.setAttribute('transform', `translate(${f1(pt.x - 27)} ${f1(pt.y - 27)}) rotate(${f1(p * 1400)} 27 27)`);
    this.head.style.opacity = p > .003 && p < .997 ? 1 : 0;
  },
};

/* ═══════════════════════════════════════════════════════════════
   Scène 5 : verse ton bissap
   ═══════════════════════════════════════════════════════════════ */
const Pour = {
  fill: 0, pouring: false, full: false, view: null, svg: null, nextClink: 0,
  init() {
    const zone = $('.pour-zone');
    const start = (e) => { if (e) e.preventDefault(); if (this.full) return; this.pouring = true; zone.classList.add('is-pouring'); Sound.ensure && Sound.on && Sound.pour(true); gsap.to('.pour-hint', { opacity: .35, duration: .3 }); };
    const stop = () => { if (!this.pouring) return; this.pouring = false; zone.classList.remove('is-pouring'); Sound.pour(false); gsap.to('.pour-hint', { opacity: 1, duration: .3 }); };
    zone.addEventListener('pointerdown', (e) => { zone.setPointerCapture?.(e.pointerId); start(e); });
    zone.addEventListener('pointerup', stop); zone.addEventListener('pointercancel', stop); zone.addEventListener('lostpointercapture', stop);
    zone.addEventListener('contextmenu', (e) => e.preventDefault());
    zone.addEventListener('keydown', (e) => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { start(e); } });
    zone.addEventListener('keyup', (e) => { if (e.key === ' ' || e.key === 'Enter') stop(); });
    $('.pour-reset').addEventListener('click', () => this.reset());
    if (!USE3D) this.build2D();
    gsap.ticker.add((t, dms) => this.tick(dms / 1000));
  },
  tick(dt) {
    if (this.pouring && !this.full) {
      this.fill = Math.min(1, this.fill + dt / 3.4);
      if (performance.now() > this.nextClink) { Sound.clink(1, .35); this.nextClink = performance.now() + rand(350, 900); }
      if (this.fill >= 1) this.done();
    }
    (this.meter ||= $('.pour-meter span')).style.width = (this.fill * 100).toFixed(1) + '%';
    if (this.svg) this.draw2D();
  },
  set(f) { this.fill = clamp(f); if (this.fill >= 1 && !this.full) this.done(); },
  done() {
    this.full = true; this.pouring = false; Sound.pour(false); Sound.clink(3, .6);
    $('.pour-zone').classList.remove('is-pouring');
    const sante = $('.sante');
    gsap.to('.verse-title', { opacity: 0, duration: .4 });
    gsap.set(sante, { opacity: 1 });
    if (!RM) gsap.fromTo($$('.ch', sante).concat($$('.star', sante)), { opacity: 0, yPercent: 50, rotate: -10 }, { opacity: 1, yPercent: 0, rotate: 0, stagger: .06, duration: .7, ease: 'back.out(2)', delay: .9 });
    if (this.view && this.view.ready) this.view.dropMint(); else if (this.svg) gsap.fromTo($('.p2-mint', this.svg), { opacity: 0, y: -80, rotate: -40 }, { opacity: 1, y: 0, rotate: 0, duration: RM ? 0 : 1, ease: 'bounce.out', transformOrigin: '50% 50%' });
    $('.pour-reset').hidden = false; $('.pour-hint').style.visibility = 'hidden';
  },
  reset() {
    this.full = false; $('.pour-reset').hidden = true; $('.pour-hint').style.visibility = '';
    gsap.to('.sante', { opacity: 0, duration: .3 }); gsap.to('.verse-title', { opacity: 1, duration: .5 });
    gsap.to(this, { fill: 0, duration: RM ? 0 : .9, ease: 'power2.inOut' });
    if (this.view && this.view.ready) this.view.hideMint(); else if (this.svg) gsap.set($('.p2-mint', this.svg), { opacity: 0 });
  },
  build2D() {
    const svg = this.svg = $('.pour-2d'); svg.removeAttribute('hidden');
    svg.innerHTML = `<defs><clipPath id="p2-in"><path d="M57 98 L66 242 Q67 246 72 246 L128 246 Q133 246 134 242 L143 98Z"/></clipPath>
      <linearGradient id="p2-liq" x1="0" x2="1"><stop offset="0" stop-color="#4a0408"/><stop offset=".45" stop-color="#A3161A"/><stop offset="1" stop-color="#5E0F12"/></linearGradient></defs>
      <ellipse cx="100" cy="252" rx="54" ry="6" fill="rgba(0,0,0,.35)"/>
      <g clip-path="url(#p2-in)"><rect class="p2-liq" x="40" y="246" width="120" height="0" fill="url(#p2-liq)"/>
        ${[[70, 200], [102, 206], [84, 170], [112, 160]].map(([x, y], i) => `<rect class="p2-ice" data-y="${y}" x="${x}" y="${y}" width="26" height="24" rx="5" fill="rgba(235,245,255,.55)" stroke="rgba(255,255,255,.8)" transform="rotate(${[-8, 10, 4, -12][i]} ${x + 13} ${y + 12})"/>`).join('')}</g>
      <path d="M52 92 L64 244 Q66 252 74 252 L126 252 Q134 252 136 244 L148 92" fill="none" stroke="rgba(255,255,255,.75)" stroke-width="2.2"/>
      <path d="M60 104 L70 236" stroke="rgba(255,255,255,.35)" stroke-width="3" stroke-linecap="round"/>
      <rect class="p2-stream" x="114" y="70" width="5" height="0" rx="2.5" fill="#C8262B"/>
      <g class="p2-bottle"><path d="M-16 60V-6Q-16-20-7-28V-38H7V-28Q16-20 16-6V60Q16 64 12 64H-12Q-16 64-16 60Z" fill="#7d0a12" stroke="rgba(255,255,255,.6)"/><rect x="-16.5" y="4" width="33" height="34" fill="#8e2a24" stroke="#F3E9DC" stroke-width=".8"/><text x="0" y="25" text-anchor="middle" font-family="Pinyon Script, cursive" font-size="11" fill="#F3E9DC">Bissap</text><rect x="-8" y="-46" width="16" height="9" rx="2" fill="#f4f2ee"/></g>
      <g class="p2-mint" opacity="0"><path d="M100 90C82 78 78 62 88 52 100 60 104 74 100 90Z" fill="#4E7D3A"/><path d="M100 90C112 74 124 70 134 76 126 88 114 92 100 90Z" fill="#3f6a2e"/></g>`;
    this.p2 = { liq: $('.p2-liq', svg), ice: $$('.p2-ice', svg), stream: $('.p2-stream', svg), bottle: $('.p2-bottle', svg), tilt: 0 };
  },
  draw2D() {
    const P = this.p2, f = this.fill;
    P.tilt += ((this.pouring ? 1 : 0) - P.tilt) * .15;
    const ang = lerp(-12, -118, P.tilt);
    P.bottle.setAttribute('transform', `translate(156 52) rotate(${ang.toFixed(1)})`);
    const top = 246 - f * 140;
    P.liq.setAttribute('y', top.toFixed(1)); P.liq.setAttribute('height', (246 - top).toFixed(1));
    P.ice.forEach((r) => { const y0 = +r.dataset.y, lift = Math.max(0, (246 - f * 140) < y0 + 10 ? (y0 + 10) - top : 0); r.setAttribute('y', (y0 - Math.min(lift, 60)).toFixed(1)); r.setAttribute('fill', f > .2 ? 'rgba(200,60,70,.55)' : 'rgba(235,245,255,.55)'); });
    const a = ang * Math.PI / 180, mx = 156 + 44 * Math.sin(a), my = 52 - 44 * Math.cos(a);
    const on = this.pouring && P.tilt > .8;
    P.stream.setAttribute('x', (mx - 2.5).toFixed(1)); P.stream.setAttribute('y', my.toFixed(1)); P.stream.setAttribute('height', on ? Math.max(0, top - my).toFixed(1) : 0);
  },
};

/* ═══════════════════════════════════════════════════════════════
   Scène 6 : « T'as soif ? » (d'après l'organigramme de Bissap Rek)
   ═══════════════════════════════════════════════════════════════ */
const QUIZ = {
  soif: { q: "T'as soif ?", a: [['Oui', 'FIN'], ['Non', 'bu'], ['Pas pour du bissap', 'meilleur']] },
  meilleur: { say: "T'as pas goûté le meilleur !", a: [['Ah bon ?', 'FIN']] },
  bu: { q: "T'as bu aujourd'hui ?", a: [['Oui', 'varier'], ['Pas envie', 'sport']] },
  varier: { q: "T'aimes varier les goûts ?", a: [['Oui', 'FIN'], ['Non', 'sport']] },
  sport: { q: 'Tu fais du sport ?', a: [['Oui', 'hydrate', 'sport'], ['Non', 'humain']] },
  hydrate: { say: 'Hydrate-toi !', a: [["C'est noté", 'FIN']] },
  humain: { q: "T'es un être humain ?", a: [['Oui', 'plaisir'], ['Non', 'mytho']] },
  mytho: { say: 'Mytho !', a: [['Bon… oui', 'humain']] },
  plaisir: { say: 'Alors fais-toi plaisir !', a: [['Avec plaisir', 'FIN']] },
};
const Quiz = {
  trail: [], sport: false, drop: null, ended: false,
  init() {
    this.cur = $('.quiz-current'); this.tr = $('.quiz-trail');
    this.cur.addEventListener('click', (e) => { const b = e.target.closest('button[data-to]'); if (b) this.answer(b); });
    $('.quiz-replay').addEventListener('click', () => this.reset());
    $('.quiz-reco').addEventListener('click', (e) => {
      const b = e.target.closest('[data-reco]'); if (b) return this.reco(b.dataset.reco === '1' ? 'evenement' : 'duo', b.textContent);
      const g = e.target.closest('[data-goto]'); if (g) { e.preventDefault(); goto(g.dataset.goto, +g.dataset.pack); }
    });
    this.show('soif');
  },
  reset() {
    this.trail = []; this.sport = false; this.ended = false; this.tr.innerHTML = '';
    $('.quiz-end').hidden = true; $('.quiz').hidden = false; if (this.drop) this.drop.wanted = false;
    this.show('soif');
  },
  show(id, focus = false) {
    const n = QUIZ[id]; this.at = id;
    this.cur.innerHTML = `<div class="box quiz-card">${n.q ? `<p class="quiz-q">${n.q}</p>` : `<p class="quiz-say">${n.say}</p>`}<div class="quiz-answers">${n.a.map(([t, to, flag]) => `<button type="button" data-to="${to}" ${flag ? `data-flag="${flag}"` : ''}>${t}</button>`).join('')}</div></div>`;
    if (!RM) gsap.from(this.cur.firstChild, { y: 26, opacity: 0, rotate: -1.5, duration: .55, ease: 'back.out(1.8)' });
    if (focus) this.cur.querySelector('button').focus({ preventScroll: true });
  },
  answer(b) {
    Sound.clink(1, .5);
    if (b.dataset.flag === 'sport') this.sport = true;
    const n = QUIZ[this.at], label = b.textContent;
    this.trail.push([n.q || n.say, label]);
    const keep = isSmall() ? 1 : 2;
    this.tr.innerHTML = this.trail.slice(-keep).map(([q, a]) => `<div class="q-past"><div class="box">${q}</div><svg class="q-arrow" viewBox="0 0 120 46"><path d="M60 2C60 16 ${rand(30, 90).toFixed(0)} 18 60 40M53 33L60 41 67 33"/><text x="72" y="24">${a}</text></svg></div>`).join('');
    const ar = $$('.q-arrow path', this.tr).pop();
    if (ar && !RM) { const L = ar.getTotalLength(); gsap.fromTo(ar, { strokeDasharray: L, strokeDashoffset: L }, { strokeDashoffset: 0, duration: .5, ease: 'power2.out' }); }
    if (b.dataset.to === 'FIN') this.end(); else this.show(b.dataset.to, true);
  },
  async end() {
    this.ended = true;
    $('.quiz').hidden = true; const end = $('.quiz-end'); end.hidden = false;
    $('.quiz-reco').innerHTML = '';
    if (USE3D) {
      if (!this.drop) { this.drop = Views.add(new DropView($('#gl-drop'))); await this.drop.init(); }
      this.drop.wanted = true; this.drop.play();
    } else {
      const st = $('.drop-stage'); if (!st.querySelector('.img-missing')) st.insertAdjacentHTML('beforeend', `<div class="img-missing drop-2d">${bottleArt(1)}</div>`);
      if (!RM) gsap.fromTo('.drop-2d svg', { y: -260 }, { y: 0, duration: 1.2, ease: 'bounce.out' });
    }
    if (!RM) {
      gsap.fromTo('.quiz-final-box', { scale: .3, opacity: 0, rotate: -6 }, { scale: 1, opacity: 1, rotate: 0, duration: .8, ease: 'back.out(2)', delay: .35 });
      setTimeout(() => confetti(), 450);
    }
    if (this.sport) this.reco('sportif'); else {
      $('.quiz-reco').innerHTML = `<p class="reco-q">Une fête ou un repas de famille de prévu&nbsp;?</p><div class="quiz-answers"><button type="button" data-reco="1">Oui</button><button type="button" data-reco="0">Non</button></div>`;
      if (!RM) gsap.from('.quiz-reco', { opacity: 0, y: 20, delay: 1, duration: .6 });
    }
    $('.quiz-replay').focus({ preventScroll: true });
  },
  reco(id, said) {
    const map = { sportif: ['02', 'Pack Sportif', '3 bouteilles de 500 mL', 1], evenement: ['03', 'Pack Événement', '3 bouteilles de 1 L', 2], duo: ['01', 'Pack Duo', '2 bouteilles de 1 L', 0] };
    const [num, name, det, pi] = map[id], p = Cart.get(id), price = p.price == null ? `<span class="is-tbc">${TBC}</span>` : euro(p.price);
    $('.quiz-reco').innerHTML = `${said ? `<p class="reco-q">${said === 'Oui' ? 'Alors il te faut…' : 'Alors on part sur…'}</p>` : '<p class="reco-q">Pour toi, le sportif :</p>'}
      <div class="reco-card"><span class="num">${num}</span><p><small>Notre conseil</small><strong>${name}</strong><br>${det} · ${price}</p>
      <button class="btn btn-gold btn-small" type="button" data-add="${id}">Je le veux</button></div>
      <a class="reco-link" href="#packs" data-goto="packs" data-pack="${pi}">Voir le pack</a>`;
    const b = $('.quiz-reco [data-add]');
    b.addEventListener('click', () => { Cart.add(id); Sound.clink(2, .7); b.textContent = 'Ajouté ✦'; b.classList.add('is-added'); flyToCart(b); });
    if (!RM) gsap.from('.reco-card', { y: 24, opacity: 0, duration: .6, ease: 'back.out(1.6)', delay: said ? 0 : 1.1 });
  },
};
function confetti() {
  const c = $('.confetti'), x = c.getContext('2d'), dpr = Math.min(2, devicePixelRatio || 1);
  const W = c.clientWidth, H = c.clientHeight; c.width = W * dpr; c.height = H * dpr; x.scale(dpr, dpr);
  const cols = ['#C8262B', '#A3161A', '#5E0F12', '#E8CF8A', '#C9A24A', '#d9474a', '#4E7D3A'];
  const n = LOW ? 46 : 90, ps = Array.from({ length: n }, () => ({ x: W / 2 + rand(-60, 60), y: H * .42, vx: rand(-1, 1) * W * .9, vy: rand(-1.1, -.35) * H, r: rand(5, 11), a: rand(0, 6), va: rand(-8, 8), c: cols[(Math.random() * cols.length) | 0], s: rand(0, 6) }));
  let last = performance.now(), t0 = last;
  const step = (now) => {
    const dt = Math.min(.033, (now - last) / 1000); last = now; const age = (now - t0) / 1000;
    x.clearRect(0, 0, W, H);
    for (const p of ps) {
      p.vy += H * 1.15 * dt; p.vx *= Math.exp(-1.6 * dt); p.vy *= Math.exp(-.9 * dt);
      p.x += (p.vx + Math.sin(age * 3 + p.s) * 40) * dt; p.y += p.vy * dt; p.a += p.va * dt;
      x.save(); x.translate(p.x, p.y); x.rotate(p.a); x.scale(1, Math.abs(Math.cos(p.a * 1.3)) * .8 + .2);
      x.globalAlpha = clamp(3.6 - age); x.fillStyle = p.c; x.beginPath(); x.ellipse(0, 0, p.r, p.r * .55, 0, 0, Math.PI * 2); x.fill(); x.restore();
    }
    if (age < 3.7) requestAnimationFrame(step); else x.clearRect(0, 0, W, H);
  };
  requestAnimationFrame(step);
}

/* ═══════════════════════════════════════════════════════════════
   La grande scène épinglée : une seule timeline pilotée par le défilement
   (1 unité = 1 hauteur d'écran de défilement)
   ═══════════════════════════════════════════════════════════════ */
const TOTAL = 17.2;
const LABELS = { accueil: 0, histoire: 1.62, filet: 4.75, packs: 7.95, verse: 11.85, soif: 13.75, dedans: 16.1 };
const PACK_AT = [7.95, 9.05, 10.05, 11.05];
let tl = null, st = null, lenis = null, hero = null, pourView = null;

function buildTimeline() {
  const S = (id) => $('#' + id);
  const show = (id, t) => tl.set(S(id), { visibility: 'visible' }, t);
  const hide = (id, t) => tl.set(S(id), { visibility: 'hidden' }, t);
  gsap.set('.curtain-l', { xPercent: -102, x: 0 }); gsap.set('.curtain-r', { xPercent: 102, x: 0 }); gsap.set('.flood', { y: 0, yPercent: 110 });
  gsap.set('.outro-cover', { y: 0, yPercent: -101 });
  tl = gsap.timeline({ paused: true, defaults: { ease: 'none' } });
  const curtain = (t0, from, to) => {
    tl.fromTo('.curtain-l', { xPercent: -102 }, { xPercent: 0, duration: .4, ease: 'power2.in', immediateRender: false }, t0)
      .fromTo('.curtain-r', { xPercent: 102 }, { xPercent: 0, duration: .4, ease: 'power2.in', immediateRender: false }, t0);
    hide(from, t0 + .41); show(to, t0 + .4);
    tl.fromTo('.curtain-l', { xPercent: 0 }, { xPercent: -102, duration: .4, ease: 'power2.out', immediateRender: false }, t0 + .42)
      .fromTo('.curtain-r', { xPercent: 0 }, { xPercent: 102, duration: .4, ease: 'power2.out', immediateRender: false }, t0 + .42);
  };

  /* 1 → 2 : plongée dans le bissap */
  if (hero) tl.fromTo(hero, { dive: 0 }, { dive: 1, duration: 1.25, ease: 'power1.in' }, 0);
  else tl.to('.hero-still', { scale: 2.6, opacity: 0, duration: 1.2, ease: 'power2.in' }, 0);
  tl.to('.hero-title', { yPercent: -35, opacity: 0, scale: 1.12, duration: .6 }, 0)
    .to('.hero-copy', { y: 50, opacity: 0, duration: .4 }, 0)
    .to('.hero-hint', { opacity: 0, duration: .3 }, 0)
    .to('.foliage-front', { scale: 1.7, opacity: 0, duration: .9, ease: 'power1.in' }, .1)
    .to('.foliage-back', { scale: 1.35, opacity: .2, duration: 1 }, .1)
    .fromTo('.hero-dive', { clipPath: 'circle(14% at 50% 50%)', opacity: 0 }, { clipPath: 'circle(100% at 50% 50%)', opacity: 1, duration: .5, ease: 'power2.in' }, .8);
  show('histoire', 1.3); hide('accueil', 1.32);

  /* 2 : l'histoire */
  const petals = buildFlower();
  // transformations SVG écrites à la main (fiable sur tous les navigateurs)
  const svgT = (el, f) => { const o = { k: 0 }; const apply = () => el.setAttribute('transform', f(o.k)); apply(); return o; };
  const leaves = $('.fl-leaves'), heart = $('.fl-heart'), all = $('.fl-all');
  const oL = svgT(leaves, (k) => `scale(${(.4 + .6 * k).toFixed(3)})`); leaves.style.opacity = 0;
  tl.to(oL, { k: 1, duration: .5, ease: 'power2.out', onUpdate() { leaves.setAttribute('transform', `scale(${(.4 + .6 * oL.k).toFixed(3)})`); leaves.style.opacity = oL.k; } }, 1.35);
  petals.forEach((p, i) => {
    const o = svgT(p, () => 'scale(0.001)');
    tl.to(o, { k: 1, duration: .55, ease: 'back.out(1.4)', onUpdate() { p.setAttribute('transform', `rotate(${(-40 * (1 - o.k)).toFixed(2)}) scale(${Math.max(.001, o.k).toFixed(3)})`); } }, 1.5 + i * .33);
  });
  const oH = svgT(heart, () => 'scale(0.001)');
  tl.to(oH, { k: 1, duration: .4, ease: 'back.out(2)', onUpdate() { heart.setAttribute('transform', `scale(${Math.max(.001, oH.k).toFixed(3)})`); } }, 3.05);
  const oA = svgT(all, () => 'rotate(-25)');
  tl.to(oA, { k: 1, duration: 2.6, onUpdate() { all.setAttribute('transform', `rotate(${(-25 + 35 * oA.k).toFixed(2)})`); } }, 1.3)
    .from('#histoire .chapter-tag', { opacity: 0, y: -10, duration: .2 }, 1.35);
  const words = $$('.story .w');
  tl.to(words, { opacity: 1, duration: .14, stagger: 1.7 / words.length }, 1.5);
  gsap.set('.quote p .ch, .quote cite', { opacity: 0, y: 14 }); gsap.set('.quote-rule', { scaleX: 0 });
  tl.to('.quote-rule', { scaleX: 1, duration: .25 }, 3.15)
    .to('.quote p .ch', { opacity: 1, y: 0, duration: .08, stagger: .45 / $$('.quote p .ch').length }, 3.2)
    .to('.quote cite', { opacity: 1, y: 0, duration: .15 }, 3.65);
  curtain(3.9, 'histoire', 'filet');

  /* 3 : le filet */
  const fp = { p: 0 };
  tl.fromTo(fp, { p: 0 }, { p: 1, duration: 2.55, onUpdate: () => Filet.set(fp.p) }, 4.45);
  gsap.set('.snap', { opacity: 0, scale: .82, y: 30 }); gsap.set('.filet-title, .filet-end', { opacity: 0, x: -30 });
  tl.to('.filet-title', { opacity: 1, x: 0, duration: .3 }, 4.4);
  (isSmall() ? [4.55, 4.95, 5.4, 5.85] : [4.6, 5.15, 5.75, 6.3]).forEach((t, i) => tl.to(`.snap[data-k="${i}"]`, { opacity: 1, scale: 1, y: 0, duration: .35, ease: 'back.out(1.6)' }, t));
  tl.to('.filet-end', { opacity: 1, x: 0, duration: .3 }, 6.7);

  /* 3 → 4 : le bissap inonde l'écran */
  tl.fromTo('.flood', { yPercent: 110 }, { yPercent: 0, duration: .35, ease: 'power2.in', immediateRender: false }, 7.2);
  show('packs', 7.55); hide('filet', 7.56);
  tl.fromTo('.flood', { yPercent: 0 }, { yPercent: -118, duration: .4, ease: 'power2.out', immediateRender: false }, 7.56);

  /* 4 : les packs, en défilement horizontal */
  const packs = $$('.pack'), BG = ['#C8262B', '#5E0F12', '#0D0606', '#3b2c0e'];
  gsap.set('#packs', { backgroundColor: BG[0] });
  packs.forEach((pk, i) => {
    const chars = $$('.pack-title .ch', pk), t = i ? PACK_AT[i] - .55 : 7.5;
    tl.from(chars, { yPercent: 110, opacity: 0, rotate: 6, duration: .3, stagger: .2 / chars.length, ease: 'power2.out' }, t + .15)
      .from($('.pack-num', pk), { xPercent: 30, opacity: 0, duration: .5, ease: 'power2.out' }, t)
      .from($('.pack-photo', pk), { xPercent: 40, rotate: 6, duration: .55, ease: 'power2.out' }, t)
      .from($('.pack-tag', pk), { y: 60, opacity: 0, duration: .35, ease: 'power2.out' }, t + .2);
    if (i) tl.to('.packs-track', { xPercent: -25 * i, duration: .6, ease: 'power2.inOut' }, PACK_AT[i] - .65)
      .to('#packs', { backgroundColor: BG[i], duration: .6, ease: 'power1.inOut' }, PACK_AT[i] - .65);
  });
  const lp = { p: 0 };
  tl.fromTo(lp, { p: 0 }, { p: 1, duration: 3.6, onUpdate: () => PacksLine.set(lp.p) }, 7.6);

  /* 4 → 5 : on zoome dans la photo, le verre apparaît */
  const ph = $('.pack[data-pack="3"] .pack-photo');
  const irisAt = () => { const pk = ph.parentElement, r = { x: ph.offsetLeft + ph.offsetWidth / 2, y: ph.offsetTop + ph.offsetHeight / 2 }; return `${(r.x / pk.clientWidth * 100).toFixed(1)}% ${(r.y / pk.clientHeight * 100).toFixed(1)}%`; };
  show('verse', 11.3);
  tl.fromTo('#verse', { clipPath: () => `circle(0% at ${irisAt()})` }, { clipPath: () => `circle(150% at ${irisAt()})`, duration: .5, ease: 'power2.in', immediateRender: false }, 11.3)
    .to(ph, { scale: 1.5, duration: .5, ease: 'power2.in' }, 11.3)
    .set('#verse', { clipPath: 'none' }, 11.81);
  hide('packs', 11.82);
  tl.from('.verse-title', { yPercent: 40, opacity: 0, duration: .3 }, 11.6)
    .from('.pour-video', { opacity: 0, y: 40, duration: .3 }, 11.75);

  /* 5 → 6 : rideau rouge */
  curtain(12.9, 'verse', 'soif');

  /* 6 → 7 : la dentelle remonte et découvre l'étiquette */
  show('dedans', 14.9);
  tl.fromTo('#dedans', { '--wipe': '100%' }, { '--wipe': '0%', duration: .5, ease: 'power2.inOut', immediateRender: false }, 14.9);
  hide('soif', 15.41);
  tl.from('.old-label', { y: 70, opacity: 0, rotate: -3, duration: .45, ease: 'power2.out' }, 15.25)
    .from('.dedans-photo', { x: 80, opacity: 0, rotate: 18, duration: .45, ease: 'power2.out' }, 15.35)
    .from('.ol-list li', { x: -24, opacity: 0, duration: .2, stagger: .08 }, 15.5)
    .from('.ol-stamp', { scale: 2.6, opacity: 0, rotate: 30, duration: .25, ease: 'power3.in' }, 15.85)
    .from('.dedans-lines li', { y: 30, opacity: 0, duration: .25, stagger: .18 }, 15.75);

  /* 7 → 8 : rideau noir à dentelle, la page « Commander » suit */
  tl.fromTo('.outro-cover', { yPercent: -101 }, { yPercent: 0, duration: .55, ease: 'power2.in', immediateRender: false }, 16.6);
  tl.set({}, {}, TOTAL);
}

const SCENE_RANGES = [['accueil', 0], ['histoire', 1.3], ['filet', 4.3], ['packs', 7.55], ['verse', 11.3], ['soif', 13.3], ['dedans', 14.9]];
const primed = new Set();
function primeAround(t) {
  const want = [];
  if (t > -1) want.push('histoire', 'filet');
  if (t > 2.5) want.push('packs');
  if (t > 6) want.push('verse');
  if (t > 9.5) want.push('soif', 'dedans', 'commander');
  want.forEach((id) => { if (primed.has(id)) return; primed.add(id); primeScene($('#' + id)); if (id === 'verse') primeVerse(); });
}
function primeVerse() {
  const v = $('.pour-video video'), m = MANIFEST.video;
  if (m && !v.src) { v.poster = 'assets/web/' + m.poster; v.src = 'assets/web/' + m.src; v.preload = 'auto'; }
  else if (!m) $('.pour-video').hidden = true;
  const nb = asset('nature-flou'); if (nb) { const el = $('.nature-bg'); el.style.backgroundImage = `url(assets/web/${nb.file})`; el.classList.add('has-img'); }
}
let lastActive = '';
function onProgress() {
  const t = tl.time();
  primeAround(t);
  if (hero) hero.wanted = t < 1.36 && !inCommander;
  const inVerse = t > 11.2 && t < 13.35 && !inCommander;
  if (pourView) pourView.wanted = inVerse;
  else if (USE3D && t > 9.3) initPourView();
  const v = $('.pour-video video');
  if (v.src) { if (inVerse && v.paused) v.play().catch(() => {}); else if (!inVerse && !v.paused) v.pause(); }
  if (Quiz.drop) Quiz.drop.wanted = Quiz.ended && t > 13.2 && t < 15.45 && !inCommander;
  // chapitre actif + points des packs
  let act = 'accueil'; for (const [k, v2] of Object.entries(LABELS)) if (t >= v2 - .35) act = k;
  if (inCommander) act = 'commander';
  if (act !== lastActive) { lastActive = act; $$('.chapters a').forEach((a) => a.classList.toggle('is-active', a.dataset.goto === act)); }
  const pi = t < PACK_AT[1] - .35 ? 0 : t < PACK_AT[2] - .35 ? 1 : t < PACK_AT[3] - .35 ? 2 : 3;
  $$('.packs-dots i').forEach((d, i) => d.classList.toggle('on', i === pi));
  root.classList.toggle('on-light', (t > 4.3 && t < 7.55) || (t > 13.3 && t < 14.9));
}
async function initPourView() {
  if (pourView || !USE3D) return;
  pourView = Views.add(new PourView($('#gl-pour'), Pour)); Pour.view = pourView;
  try { await pourView.init(); } catch (e) { console.warn(e); Pour.view = null; pourView.ready = false; Pour.build2D(); }
}

function initScroll() {
  if (!CAPTURE && window.Lenis) {
    lenis = new window.Lenis({ duration: 1.15, smoothWheel: true, wheelMultiplier: .9, touchMultiplier: 1.1 });
    lenis.on('scroll', ScrollTrigger.update);
    gsap.ticker.add((time) => lenis.raf(time * 1000));
    gsap.ticker.lagSmoothing(0);
    root.classList.add('lenis');
  }
  ScrollTrigger.config({ ignoreMobileResize: true });
  st = ScrollTrigger.create({
    trigger: '#stage', start: 'top top', end: () => '+=' + Math.round(TOTAL * $('#stage').clientHeight), pin: true, anticipatePin: 1,
    animation: tl, scrub: CAPTURE ? true : .7, invalidateOnRefresh: true, onUpdate: onProgress, onRefresh: onProgress,
  });
  ScrollTrigger.create({ trigger: '#commander', start: 'top 70%', end: 'bottom top', onToggle: (s) => { inCommander = s.isActive; updateFloat(); onProgress(); } });
}
function scrollForTime(t) { return st.start + (st.end - st.start) * (t / TOTAL); }
function goto(name, pack) {
  let y;
  if (name === 'commander') y = $('#commander').getBoundingClientRect().top + scrollY - (RM ? 0 : 0);
  else if (RM || !st) { const el = $('#' + name); if (el) y = el.getBoundingClientRect().top + scrollY; if (name === 'packs' && pack != null) y = $$('.pack')[pack].getBoundingClientRect().top + scrollY; }
  else y = scrollForTime(name === 'packs' && pack != null ? PACK_AT[pack] : LABELS[name] ?? 0);
  if (y == null) return;
  if (lenis) { const dist = Math.abs(y - scrollY); lenis.scrollTo(y, { duration: clamp(dist / 4000, .9, 2.6), easing: (x) => 1 - Math.pow(1 - x, 4) }); }
  else window.scrollTo({ top: y, behavior: RM || CAPTURE ? 'auto' : 'smooth' });
}

/* Mode calme (prefers-reduced-motion) : scènes les unes sous les autres, états finaux, pas de 3D */
function initStatic() {
  $('.hero-still').hidden = false; $('#gl-hero').hidden = true;
  buildFlower();
  $$('img[data-asset]').forEach((i) => { if (!i.dataset.eager) i.loading = 'lazy'; });
  primeScene(document); primeVerse();
  Filet.set(1); PacksLine.set(1);
  const v = $('.pour-video video'); v.removeAttribute('autoplay'); v.controls = true;
  ScrollTrigger.create({ trigger: '#commander', start: 'top 70%', end: 'bottom top', onToggle: (s) => { inCommander = s.isActive; updateFloat(); } });
}

/* ═══════════════════════════════════════════════════════════════
   Démarrage
   ═══════════════════════════════════════════════════════════════ */
function fillPrices() {
  PRODUCTS.forEach((p) => $$(`[data-price="${p.id}"]`).forEach((el) => { el.textContent = p.price == null ? TBC : euro(p.price); el.classList.toggle('is-tbc', p.price == null); }));
  $$('.tag-price').forEach((el) => el.classList.toggle('is-tbc', el.textContent.includes('CONFIRMER')));
  $$('.pack-title').forEach((h) => h.closest('.pack').style.setProperty('--len', h.textContent.replace(/\s/g, '').length));
  const HL = ['bissap', 'hibiscus', 'main', 'Dunkerque'];
  $$('.story .w').forEach((w) => { if (HL.some((k) => w.textContent.includes(k))) w.classList.add('hl'); });
}
function waitImages(list, from, to) {
  if (!list.length) return Promise.resolve();
  let n = 0;
  return Promise.all(list.map((img) => new Promise((res) => {
    const ok = () => { n++; Loader.set(from + (to - from) * n / list.length); res(); };
    if (img.complete && img.naturalWidth) ok(); else { img.addEventListener('load', ok, { once: true }); img.addEventListener('error', ok, { once: true }); setTimeout(ok, 6000); }
  })));
}
async function boot() {
  let looping = true; const loop = () => { Loader.tick(); if (looping) requestAnimationFrame(loop); }; loop();
  Loader.set(6);
  const fonts = Promise.race([Promise.all(['400 40px "Pinyon Script"', '400 40px Anton', '500 20px "Cormorant Garamond"', 'italic 500 20px "Cormorant Garamond"', '400 12px "Special Elite"'].map((f) => document.fonts.load(f))), new Promise((r) => setTimeout(r, 3000))]);
  await Promise.all([loadManifest(), fonts]); Loader.set(22);
  buildSprite(); buildFoliage(); decorateFrames();
  $$('[data-split]').forEach(splitText); fillPrices();
  Cart.init(); Quiz.init(); Pour.init(); Filet.init(); PacksLine.init();
  const eager = $$('img[data-eager]'); eager.forEach(primeImage);
  if (!USE3D) { const hs = $('.hero-still'); hs.hidden = false; $('#gl-hero').hidden = true; primeImage($('img', hs)); }
  await waitImages($$('img[data-eager], .hero-still:not([hidden]) img').filter((i) => i.src), 22, 50);
  if (USE3D) {
    try { hero = Views.add(new HeroView($('#gl-hero'))); Loader.set(58); await hero.init(); Loader.set(88); }
    catch (e) { console.warn('3D indisponible', e); hero = null; const hs = $('.hero-still'); hs.hidden = false; $('#gl-hero').hidden = true; primeImage($('img', hs)); }
    gsap.ticker.add((t, dms) => Views.tick(dms / 1000));
  }
  initCursor(); initParallax(); initMagnetic();
  $('#sound-toggle').addEventListener('click', (e) => Sound.toggle(e.currentTarget));
  document.addEventListener('click', (e) => {
    const a = e.target.closest('[data-goto]'); if (!a || a.closest('.quiz-reco')) return;
    e.preventDefault(); goto(a.dataset.goto);
  });
  if (RM) initStatic(); else { buildTimeline(); initScroll(); }
  if (hero) { hero.intro = CAPTURE ? 1 : 0; hero.update(0); hero.renderer.render(hero.scene, hero.camera); }
  await Loader.finish(); looping = false;
  if (!RM && !CAPTURE) {
    if (hero) gsap.to(hero, { intro: 1, duration: 2.4, ease: 'power3.out' });
    gsap.from('.hero-title .ch', { yPercent: 70, opacity: 0, rotate: 10, duration: 1.1, stagger: .06, ease: 'power3.out', delay: .1 });
    gsap.from('.hero-copy > *', { y: 30, opacity: 0, duration: .9, stagger: .12, ease: 'power3.out', delay: .5 });
    gsap.from('.hero-hint, .topbar', { opacity: 0, duration: 1, delay: .9 });
    gsap.from('.foliage-front .leaf, .foliage-back .leaf', { opacity: 0, scale: .6, duration: 1.4, stagger: .05, ease: 'power3.out' });
  }
  setTimeout(() => primeAround(20), CAPTURE ? 0 : 5000);
  if (CAPTURE && st) ScrollTrigger.refresh();
  window.__br = {
    TOTAL, LABELS, PACK_AT, tl: () => tl, st: () => st,
    seek(t) { window.scrollTo(0, Math.round(scrollForTime(t))); ScrollTrigger.update(); },
    goto, pour: (f) => Pour.set(f), quiz: (answers) => { answers.forEach((txt) => { const b = $$('.quiz button').find((x) => x.textContent === txt) || $$('.quiz-reco button').find((x) => x.textContent === txt); if (b) b.click(); }); },
    ready: true,
  };
  document.dispatchEvent(new Event('br:ready'));
}
boot().catch((e) => { console.error(e); root.classList.add('is-loaded'); const l = $('#loader'); if (l) l.remove(); });
