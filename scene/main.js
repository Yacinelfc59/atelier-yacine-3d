// Atelier Yacine — « Construit pièce par pièce »
// Scène Three.js pilotée image par image : window.setTime(t) rend l'image à l'instant t (secondes).
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

// polices locales chargées avant de dessiner le monogramme
await document.fonts.load('300px "Instrument Serif"');
await document.fonts.load('italic 250px "Instrument Serif"');
await document.fonts.load('500 27px "Work Sans"');

const W = 1080, H = 1920, PR = 2;            // rendu interne 2160×3840
const RW = W * PR, RH = H * PR;
const DURATION = 10;

const C = {
  navy: new THREE.Color('#0B1440'),
  navy2: new THREE.Color('#16244F'),
  sage: new THREE.Color('#8DAA92'),
  sageLight: new THREE.Color('#B4CDB8'),
  cream: new THREE.Color('#F4EFE7'),
};

// ---------- utilitaires ----------
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a, b, t) => a + (b - a) * t;
const smoothstep = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const smootherstep = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * t * (t * (t * 6 - 15) + 10); };
const easeInOutSine = (t) => -(Math.cos(Math.PI * clamp(t)) - 1) / 2;
const easeOutSine = (t) => Math.sin(clamp(t) * Math.PI / 2);
const easeOutCubic = (t) => 1 - Math.pow(1 - clamp(t), 3);
function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const rnd = mulberry32(20261211);
const rr = (a, b) => lerp(a, b, rnd());

function roundedRectShape(w, h, r) {
  const s = new THREE.Shape(), x = -w / 2, y = -h / 2;
  r = Math.min(r, w / 2, h / 2);
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
  return s;
}
function roundedRectPath(w, h, r, s = new THREE.Path()) {
  const x = -w / 2, y = -h / 2;
  r = Math.min(r, w / 2, h / 2);
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y); s.absarc(x + w - r, y + r, r, -Math.PI / 2, 0, false);
  s.lineTo(x + w, y + h - r); s.absarc(x + w - r, y + h - r, r, 0, Math.PI / 2, false);
  s.lineTo(x + r, y + h); s.absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI, false);
  s.lineTo(x, y + r); s.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5, false);
  return s;
}
function remapUV(geo) {
  geo.computeBoundingBox();
  const b = geo.boundingBox, uv = geo.attributes.uv, p = geo.attributes.position;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (p.getX(i) - b.min.x) / (b.max.x - b.min.x), (p.getY(i) - b.min.y) / (b.max.y - b.min.y));
  uv.needsUpdate = true;
  return geo;
}

// ---------- renderer ----------
const renderer = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(PR);
renderer.setSize(W, H);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
document.getElementById('stage').prepend(renderer.domElement);

const scene = new THREE.Scene();
scene.background = C.navy.clone();
const pmrem = new THREE.PMREMGenerator(renderer);
// carte d'environnement studio attribuée matériau par matériau (le mur n'en reçoit pas)
function studioEnvironment() {
  // studio sombre : quelques boîtes à lumière nettes, pour des reflets premium sur le verre
  const env = new THREE.Scene();
  const room = new THREE.Mesh(new THREE.SphereGeometry(20, 48, 24), new THREE.MeshBasicMaterial({ color: new THREE.Color('#0A1235').multiplyScalar(0.9), side: THREE.BackSide }));
  env.add(room);
  const box = (w, h, color, k, pos, look) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), side: THREE.DoubleSide }));
    m.position.set(...pos); m.lookAt(...look); env.add(m); return m;
  };
  box(7, 4.5, '#FFF3E4', 5.0, [-7, 7, 9], [0, 0, 0]);      // grande boîte à lumière principale
  box(1.2, 14, '#FFFFFF', 3.2, [9, 1, 4], [0, 0, 0]);      // strip vertical à droite
  box(1.0, 12, '#B4CDB8', 3.0, [-10, -1, -3], [0, 0, 0]);  // strip sauge arrière-gauche
  box(14, 0.8, '#F4EFE7', 1.6, [0, -9, 5], [0, 0, 0]);     // rebond crème au sol
  box(10, 1.0, '#8DAA92', 2.2, [2, 9, -8], [0, 0, 0]);     // contre-jour sauge haut
  box(16, 7, '#DCE4F0', 0.55, [1, 4.5, 15], [0, 0, 0]);    // grand voile derrière la caméra : reflet doux sur les faces
  box(0.5, 9, '#FFFFFF', 4.0, [-4.5, 0, 14], [0, 0, 0]);   // fin strip qui glisse sur le verre
  return env;
}
const envTex = pmrem.fromScene(studioEnvironment(), 0.02).texture;
const envMats = [];

// caméra : ~50 mm (champ vertical 39,6° sur le grand côté du cadre vertical)
const camera = new THREE.PerspectiveCamera(39.6, W / H, 0.5, 60);
camera.layers.enable(1);                // couche 1 : poussière + filet lumineux (hors AO/profondeur)
const aoCamera = camera.clone();
aoCamera.layers.set(0);

// ---------- fond : mur bleu nuit qui reçoit les ombres ----------
function makeBackdropTexture() {
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 1024;
  const g = cv.getContext('2d');
  const lg = g.createLinearGradient(0, 0, 0, 1024);
  lg.addColorStop(0, '#16244F'); lg.addColorStop(0.55, '#101B48'); lg.addColorStop(1, '#0B1440');
  g.fillStyle = lg; g.fillRect(0, 0, 512, 1024);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const backdropMat = new THREE.MeshStandardMaterial({
  color: new THREE.Color('#1B2A5E'), roughness: 0.96, metalness: 0,
  emissive: new THREE.Color('#ffffff'), emissiveMap: makeBackdropTexture(), emissiveIntensity: 0.42,
  envMapIntensity: 0.0,
});
const backdrop = new THREE.Mesh(new THREE.PlaneGeometry(26, 34), backdropMat);
backdrop.position.set(0, 0, -1.9);
backdrop.receiveShadow = true;
scene.add(backdrop);

// ---------- lumières de studio ----------
const key = new THREE.SpotLight('#FFF4E6', 1.6, 0, 0.42, 1.0, 0);   // principale douce
key.position.set(-5.5, 7.5, 9.5);
key.target.position.set(0.2, -0.2, -0.5);
key.castShadow = true;
key.shadow.mapSize.set(2048, 2048);
key.shadow.camera.near = 6; key.shadow.camera.far = 24;
key.shadow.radius = 10; key.shadow.blurSamples = 24;
key.shadow.bias = -0.0004; key.shadow.normalBias = 0.015;
key.shadow.intensity = 0.62;
scene.add(key, key.target);

const rim = new THREE.PointLight(C.sage, 9.0, 0, 0);               // contre-jour vert sauge
rim.position.set(2.0, 2.9, -1.35);
const rim2 = new THREE.PointLight(C.sage, 3.5, 0, 0);
rim2.position.set(-2.3, -2.6, -1.35);
const rimDir = new THREE.DirectionalLight(C.sageLight, 1.4);       // liseré vert sur les chanfreins
rimDir.position.set(3, 4, -5);
scene.add(rim, rim2, rimDir);

const bounce = new THREE.PointLight(C.cream, 0.9, 0, 0);            // rebond crème
bounce.position.set(1.8, -5.5, 6.0);
scene.add(bounce);

// ---------- matériaux ----------
const glassMat = new THREE.MeshPhysicalMaterial({
  color: 0xffffff, metalness: 0, roughness: 0.03,
  transmission: 1, thickness: 0.45, ior: 1.5,
  attenuationColor: new THREE.Color('#DDEBE1'), attenuationDistance: 2.2,
  clearcoat: 1, clearcoatRoughness: 0.02,
  iridescence: 0.45, iridescenceIOR: 1.32, iridescenceThicknessMinimum: 180, iridescenceThicknessMaximum: 520,
  specularIntensity: 1, specularColor: new THREE.Color('#ffffff'),
  envMap: envTex, envMapIntensity: 1.0,
});
envMats.push(glassMat);
const envMat = (m, k = 0.35) => { m.envMap = envTex; m.envMapIntensity = k; envMats.push(m); return m; };
const creamMat = envMat(new THREE.MeshStandardMaterial({ color: C.cream, roughness: 0.32, metalness: 0, emissive: C.cream, emissiveIntensity: 0.1 }));
const creamSoftMat = envMat(new THREE.MeshStandardMaterial({ color: C.cream, roughness: 0.4, metalness: 0, emissive: C.cream, emissiveIntensity: 0.05 }));
const sageMat = envMat(new THREE.MeshStandardMaterial({ color: C.sage, roughness: 0.3, metalness: 0, emissive: C.sage, emissiveIntensity: 0.12 }));

function gradientTexture(seed = 0) {
  const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 1024;
  const g = cv.getContext('2d');
  const lg = g.createLinearGradient(0, 0, 1024, 1024);
  lg.addColorStop(0, '#22345E'); lg.addColorStop(0.45, '#3A5468'); lg.addColorStop(1, '#86A68F');
  g.fillStyle = lg; g.fillRect(0, 0, 1024, 1024);
  // halos de lumière doux
  const blob = (x, y, r, c, a) => { const rg = g.createRadialGradient(x, y, 0, x, y, r); rg.addColorStop(0, c.replace('A', a)); rg.addColorStop(1, c.replace('A', 0)); g.fillStyle = rg; g.fillRect(0, 0, 1024, 1024); };
  blob(760 - seed * 90, 260, 520, 'rgba(244,239,231,A)', 0.38);
  blob(180, 840, 560, 'rgba(141,170,146,A)', 0.42);
  blob(520, 560, 380, 'rgba(180,205,184,A)', 0.18);
  // collines abstraites très douces
  g.globalAlpha = 0.22; g.fillStyle = '#0B1440';
  g.beginPath(); g.moveTo(0, 1024); g.lineTo(0, 760);
  for (let x = 0; x <= 1024; x += 8) g.lineTo(x, 760 - 70 * Math.sin(x / 260 + seed) - 30 * Math.sin(x / 90 + 1.3));
  g.lineTo(1024, 1024); g.fill();
  g.globalAlpha = 0.16; g.fillStyle = '#F4EFE7';
  g.beginPath(); g.arc(720 - seed * 120, 330, 70, 0, Math.PI * 2); g.fill();
  g.globalAlpha = 1;
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}
function imageMat(seed) {
  const tex = gradientTexture(seed);
  return envMat(new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: 0.55, roughness: 0.38, metalness: 0 }), 0.3);
}
function monogramTexture() {
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 512;
  const g = cv.getContext('2d');
  g.fillStyle = '#F4EFE7'; g.fillRect(0, 0, 512, 512);
  g.strokeStyle = '#8DAA92'; g.lineWidth = 10; g.beginPath(); g.arc(256, 256, 226, 0, Math.PI * 2); g.stroke();
  g.fillStyle = '#0B1440'; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
  g.font = '300px "Instrument Serif"'; g.fillText('A', 214, 350);
  g.font = 'italic 250px "Instrument Serif"'; g.fillText('y', 318, 352);
  g.fillStyle = '#8DAA92'; g.beginPath(); g.arc(268, 300, 11, 0, Math.PI * 2); g.fill();
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

// ---------- éléments de site (à l'intérieur du verre) ----------
const extrudeCfg = { depth: 0.006, bevelEnabled: true, bevelThickness: 0.0025, bevelSize: 0.0025, bevelSegments: 2, curveSegments: 12 };
function bar(w, h, mat = creamMat, r = h / 2) {
  const geo = new THREE.ExtrudeGeometry(roundedRectShape(w, h, r), extrudeCfg);
  geo.translate(0, 0, -extrudeCfg.depth / 2);
  const m = new THREE.Mesh(geo, mat); m.castShadow = true; return m;
}
function ring(w, h, t, mat = creamMat) {
  const s = roundedRectShape(w, h, h / 2);
  s.holes.push(roundedRectPath(w - 2 * t, h - 2 * t, (h - 2 * t) / 2));
  const geo = new THREE.ExtrudeGeometry(s, extrudeCfg); geo.translate(0, 0, -extrudeCfg.depth / 2);
  const m = new THREE.Mesh(geo, mat); m.castShadow = true; return m;
}
function image(w, h, r, seed) {
  const geo = remapUV(new THREE.ShapeGeometry(roundedRectShape(w, h, r), 16));
  const m = new THREE.Mesh(geo, imageMat(seed)); m.castShadow = true; return m;
}
function disc(r, mat) { const m = new THREE.Mesh(new THREE.CircleGeometry(r, 64), mat); m.castShadow = true; return m; }
const at = (m, x, y, z = 0) => { m.position.set(x, y, z); return m; };

// contenu en coordonnées locales du panneau ; cx(x) aligne à gauche depuis le bord
const builders = {
  monogram(w, h) {
    const g = new THREE.Group();
    const mt = monogramTexture();
    g.add(at(disc(0.088, envMat(new THREE.MeshStandardMaterial({ map: mt, emissiveMap: mt, emissive: 0xffffff, emissiveIntensity: 0.12, roughness: 0.35 }))), 0, 0));
    return g;
  },
  nav(w, h) {
    const g = new THREE.Group(), L = -w / 2 + 0.12;
    g.add(at(bar(0.42, 0.04), L + 0.21, 0));
    const R = w / 2 - 0.12;
    g.add(at(ring(0.36, 0.13, 0.014, sageMat), R - 0.18, 0));
    g.add(at(bar(0.16, 0.022, sageMat), R - 0.18, 0, 0.002));
    for (let i = 0; i < 3; i++) g.add(at(bar(0.15, 0.024, creamSoftMat), R - 0.5 - i * 0.22, 0));
    return g;
  },
  hero(w, h) {
    const g = new THREE.Group();
    g.add(at(image(w - 0.12, h - 0.12, 0.04, 0), 0, 0, -0.004));
    return g;
  },
  title(w, h) {
    const g = new THREE.Group(), L = -w / 2 + 0.12;
    g.add(at(bar(1.86, 0.13), L + 0.93, 0.1));
    g.add(at(bar(1.28, 0.13), L + 0.64, -0.1));
    return g;
  },
  subtitle(w, h) {
    const g = new THREE.Group(), L = -w / 2 + 0.12;
    g.add(at(bar(1.72, 0.032, creamSoftMat), L + 0.86, 0.035));
    g.add(at(bar(1.14, 0.032, creamSoftMat), L + 0.57, -0.035));
    return g;
  },
  cta(w, h) {
    const g = new THREE.Group();
    g.add(at(bar(w - 0.14, 0.17, sageMat), 0, 0));
    g.add(at(bar(0.38, 0.032, creamMat), -0.04, 0, 0.007));
    g.add(at(bar(0.08, 0.032, creamMat), 0.26, 0, 0.007));
    return g;
  },
  secondary(w, h) {
    const g = new THREE.Group();
    g.add(at(ring(w - 0.14, 0.17, 0.012, creamMat), 0, 0));
    g.add(at(bar(0.42, 0.03, creamSoftMat), 0, 0));
    return g;
  },
  card(w, h, i) {
    const g = new THREE.Group(), L = -w / 2 + 0.06;
    g.add(at(image(w - 0.1, 0.44, 0.03, 1 + i * 0.9), 0, h / 2 - 0.05 - 0.22, -0.004));
    g.add(at(bar(0.46, 0.05), L + 0.23, -0.06));
    g.add(at(bar(0.56, 0.022, creamSoftMat), L + 0.28, -0.17));
    g.add(at(bar(0.38, 0.022, creamSoftMat), L + 0.19, -0.23));
    g.add(at(bar(0.18, 0.05, sageMat, 0.025), L + 0.09, -0.34));
    return g;
  },
  footL(w, h) {
    const g = new THREE.Group(), L = -w / 2 + 0.12;
    g.add(at(bar(0.62, 0.034), L + 0.31, 0.04));
    g.add(at(bar(1.04, 0.022, creamSoftMat), L + 0.52, -0.045));
    return g;
  },
  footR(w, h) {
    const g = new THREE.Group();
    for (let i = 0; i < 3; i++) g.add(at(disc(0.042, i === 1 ? sageMat : creamSoftMat), (i - 1) * 0.15, 0));
    return g;
  },
};

// ---------- mise en page (la page finale) ----------
const PAGE_W = 2.4, GAP = 0.07, T = 0.16, RAD = 0.065;
const rows = [
  { h: 0.30, cells: [{ w: 0.30, type: 'monogram' }, { w: 'rest', type: 'nav' }] },
  { h: 1.45, cells: [{ w: 'rest', type: 'hero' }] },
  { h: 0.50, cells: [{ w: 'rest', type: 'title' }] },
  { h: 0.22, cells: [{ w: 'rest', type: 'subtitle' }] },
  { h: 0.30, cells: [{ w: 1.05, type: 'cta' }, { w: 'rest', type: 'secondary' }] },
  { h: 0.95, cells: [{ w: 'third', type: 'card' }, { w: 'third', type: 'card' }, { w: 'third', type: 'card' }] },
  { h: 0.30, cells: [{ w: 1.6, type: 'footL' }, { w: 'rest', type: 'footR' }] },
];
const PAGE_H = rows.reduce((s, r) => s + r.h, 0) + GAP * (rows.length - 1);
const PAGE_CY = 0.0;
const slots = [];
{
  let y = PAGE_CY + PAGE_H / 2, cardI = 0;
  for (const row of rows) {
    const fixed = row.cells.filter(c => typeof c.w === 'number').reduce((s, c) => s + c.w, 0);
    const nRest = row.cells.filter(c => c.w === 'rest').length;
    const nThird = row.cells.filter(c => c.w === 'third').length;
    const gaps = GAP * (row.cells.length - 1);
    let x = -PAGE_W / 2;
    for (const c of row.cells) {
      const w = typeof c.w === 'number' ? c.w : c.w === 'rest' ? (PAGE_W - fixed - gaps) / nRest : (PAGE_W - gaps) / nThird;
      slots.push({ type: c.type, w, h: row.h, x: x + w / 2, y: y - row.h / 2, idx: c.type === 'card' ? cardI++ : 0 });
      x += w + GAP;
    }
    y -= row.h + GAP;
  }
}

// ordre d'arrivée
const order = ['hero', 'monogram', 'nav', 'title', 'subtitle', 'cta', 'secondary', 'card0', 'card1', 'card2', 'footL', 'footR'];
const slotKey = (s) => s.type === 'card' ? 'card' + s.idx : s.type;
slots.sort((a, b) => order.indexOf(slotKey(a)) - order.indexOf(slotKey(b)));

// positions de départ dispersées (grille 3×4 mélangée + jitter)
const grid = [];
for (let gy = 0; gy < 4; gy++) for (let gx = 0; gx < 3; gx++) grid.push([(gx - 1) * 1.55, (1.5 - gy) * 1.75]);
for (let i = grid.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [grid[i], grid[j]] = [grid[j], grid[i]]; }

const FLIGHT0 = 0.85, STAGGER = 0.36;
const panels = slots.map((s, i) => {
  const geo = new RoundedBoxGeometry(s.w, s.h, T, 7, RAD);
  const glass = new THREE.Mesh(geo, glassMat);
  glass.castShadow = true; glass.receiveShadow = true;
  const g = new THREE.Group();
  g.add(glass);
  const content = builders[s.type](s.w, s.h, s.idx);
  content.position.z = -0.004;
  g.add(content);
  scene.add(g);
  const [gx, gy] = grid[i];
  const start = new THREE.Vector3(gx + rr(-0.35, 0.35), gy + rr(-0.35, 0.35), rr(-0.9, 1.3));
  if (s.type === 'hero') start.set(-0.45, 1.25, 0.55);            // la grande image, bien visible au départ
  const startRot = new THREE.Euler(rr(-0.55, 0.55), rr(-0.8, 0.8), rr(-0.35, 0.35));
  return {
    ...s, group: g, start, startRot,
    target: new THREE.Vector3(s.x, s.y, 0),
    t0: FLIGHT0 + i * STAGGER,
    ph: Array.from({ length: 6 }, () => rr(0, Math.PI * 2)),
    arc: rr(0.55, 0.95), arcSide: rr(-0.25, 0.25),
  };
});

// ---------- ressort (amorti léger) intégré de façon déterministe ----------
const SPRING = { w: 7.2, z: 0.6, ramp: 0.6 };
function spring(tau) {
  if (tau <= 0) return [0, 0];
  const dt = 1 / 960; let x = 0, v = 0;
  const n = Math.ceil(tau / dt), h = tau / n;
  for (let i = 0; i < n; i++) {
    const tt = i * h, r = smootherstep(0, SPRING.ramp, tt);
    const a = SPRING.w * SPRING.w * (r - x) - 2 * SPRING.z * SPRING.w * v;
    v += a * h; x += v * h;
  }
  return [x, v];
}

const _q0 = new THREE.Quaternion(), _q1 = new THREE.Quaternion(), _qt = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3();
function updatePanel(p, t) {
  const tau = t - p.t0;
  const [x, v] = spring(tau);
  const ph = p.ph;
  // dérive lente avant l'emboîtement
  const drift = _v.set(0.13 * Math.sin(0.37 * t + ph[0]), 0.17 * Math.sin(0.29 * t + ph[1]), 0.12 * Math.sin(0.23 * t + ph[2]));
  const from = p.start.clone().add(drift);
  const xc = clamp(x, 0, 1.2);
  const pos = from.clone().lerp(p.target, x);
  const arcK = Math.sin(Math.PI * clamp(x));
  pos.z += p.arc * arcK;
  pos.x += p.arcSide * arcK;
  p.group.position.copy(pos);
  // rotation : dérive -> à plat, + inclinaison résiduelle liée à la vitesse (inertie)
  _e.set(p.startRot.x + 0.09 * Math.sin(0.31 * t + ph[3]), p.startRot.y + 0.11 * Math.sin(0.26 * t + ph[4]), p.startRot.z + 0.05 * Math.sin(0.21 * t + ph[5]));
  _q0.setFromEuler(_e);
  _q1.identity();
  _qt.slerpQuaternions(_q0, _q1, smoothstep(0, 1, clamp(x)));
  const d = p.target.clone().sub(from);
  const vel = d.multiplyScalar(v);
  _e.set(-vel.y * 0.028 + (x > 1 ? -(x - 1) * 0.6 : 0), vel.x * 0.028, -vel.x * 0.008);
  _q1.setFromEuler(_e);
  _qt.multiply(_q1);
  p.group.quaternion.copy(_qt);
  p.progress = xc; p.speed = Math.abs(v);
}

// ---------- filet de lumière sur les contours ----------
const outlineCurve = (() => {
  const path = roundedRectPath(PAGE_W + 0.075, PAGE_H + 0.075, 0.085);
  // départ en haut au centre
  const pts = path.getSpacedPoints(900).slice(0, -1);
  let k = 0, best = -1e9; pts.forEach((p, i) => { const s = p.y * 10 - Math.abs(p.x); if (s > best) { best = s; k = i; } });
  const ordered = pts.slice(k).concat(pts.slice(0, k));
  return new THREE.CatmullRomCurve3(ordered.map(p => new THREE.Vector3(p.x, p.y + PAGE_CY, T / 2 + 0.002)), true);
})();
const outlineMat = new THREE.ShaderMaterial({
  uniforms: { uHead: { value: 0 }, uGlow: { value: 0 }, uFade: { value: 0 }, uColor: { value: new THREE.Color('#A9C7AE') } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
  fragmentShader: `
    uniform float uHead, uGlow, uFade; uniform vec3 uColor; varying vec2 vUv;
    void main(){
      // deux têtes partent du haut et se rejoignent en bas
      float u = vUv.x; float d = min(u, 1.0 - u) * 2.0;      // 0 en haut, 1 en bas
      float behind = uHead - d;
      float trail = behind >= 0.0 ? exp(-behind * 4.5) : 0.0;
      float head = exp(-pow(behind * 38.0, 2.0)) * 2.2;
      float lit = step(0.0, behind);
      float k = (trail * 1.4 + head) * (1.0 - uFade) + uGlow * lit;
      float across = 1.0 - abs(vUv.y - 0.5) * 2.0;
      gl_FragColor = vec4(uColor * k * (0.55 + 0.45 * across), 1.0);
    }`,
  blending: THREE.AdditiveBlending, transparent: true, depthWrite: false,
});
const outline = new THREE.Mesh(new THREE.TubeGeometry(outlineCurve, 1400, 0.0045, 8, true), outlineMat);
outline.layers.set(1);
outline.visible = false;
scene.add(outline);

// ---------- poussière en suspension ----------
const DUST = 1100;
const dustGeo = new THREE.BufferGeometry();
{
  const p = new Float32Array(DUST * 3), a = new Float32Array(DUST * 4);
  for (let i = 0; i < DUST; i++) {
    p.set([rr(-4.2, 4.2), rr(-5.8, 5.8), rr(-1.6, 7.5)], i * 3);
    a.set([rr(0, 6.283), rr(0.5, 1.5), rr(0.15, 1.0), rnd() < 0.18 ? 1 : 0], i * 4);
  }
  dustGeo.setAttribute('position', new THREE.BufferAttribute(p, 3));
  dustGeo.setAttribute('aRand', new THREE.BufferAttribute(a, 4));
}
const dustMat = new THREE.ShaderMaterial({
  uniforms: { uTime: { value: 0 }, uFocus: { value: 8 }, uPx: { value: RH }, uFov: { value: Math.tan(THREE.MathUtils.degToRad(39.6 / 2)) }, uAperture: { value: 1 }, uFade: { value: 1 } },
  vertexShader: `
    uniform float uTime, uFocus, uPx, uFov, uAperture;
    attribute vec4 aRand; varying float vA; varying float vSage;
    void main(){
      vec3 p = position;
      float t = uTime;
      p += vec3(0.05*sin(t*0.4*aRand.y + aRand.x), 0.035*t*aRand.y + 0.06*sin(t*0.3 + aRand.x*2.0), 0.04*cos(t*0.33*aRand.y + aRand.x));
      vec4 mv = modelViewMatrix * vec4(p, 1.0);
      float z = -mv.z;
      float pxPerUnit = uPx / (2.0 * uFov * z);
      float base = 0.0075 * pxPerUnit * (0.6 + 0.6 * aRand.z);
      float coc = 46.0 * uAperture * abs(z - uFocus) / z;
      float size = max(base, 2.0) + coc;
      gl_PointSize = size;
      // énergie conservée : plus c'est flou, plus c'est diffus
      vA = aRand.z * clamp(pow(max(base,2.0) / size, 1.6), 0.0, 1.0) * (0.55 + 0.45 * sin(t * 0.8 * aRand.y + aRand.x * 3.0));
      // plus lumineux dans le faisceau de la lumière principale (en haut à gauche)
      vA *= 0.35 + 0.9 * smoothstep(2.5, -1.5, p.x - p.y * 0.6);
      vSage = aRand.w;
      gl_Position = projectionMatrix * mv;
    }`,
  fragmentShader: `
    uniform float uFade; varying float vA; varying float vSage;
    void main(){
      vec2 c = gl_PointCoord - 0.5; float r = length(c) * 2.0;
      float disk = smoothstep(1.0, 0.72, r);
      float a = disk * (0.75 + 0.25 * smoothstep(0.4, 0.95, r)) * vA * 0.55 * uFade;
      vec3 col = mix(vec3(0.957,0.937,0.906), vec3(0.62,0.75,0.65), vSage);
      gl_FragColor = vec4(col * a, 1.0);
    }`,
  blending: THREE.AdditiveBlending, transparent: true, depthWrite: false,
});
const dust = new THREE.Points(dustGeo, dustMat);
dust.layers.set(1);
dust.frustumCulled = false;
scene.add(dust);

// ---------- post-production ----------
const rt = new THREE.WebGLRenderTarget(RW, RH, { type: THREE.HalfFloatType });
const composer = new EffectComposer(renderer, rt);
composer.setPixelRatio(1);
composer.setSize(RW, RH);
composer.addPass(new RenderPass(scene, camera));

const gtao = new GTAOPass(scene, aoCamera, RW, RH);
gtao.output = GTAOPass.OUTPUT.Default;
gtao.blendIntensity = 0.9;
gtao.updateGtaoMaterial({ radius: 0.35, distanceExponent: 1.6, thickness: 1.2, scale: 1.0, samples: 12, distanceFallOff: 1.0 });
gtao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 12 });
composer.addPass(gtao);

// profondeur de champ (bokeh « à la Gustafsson », disque de Vogel)
const dofPass = new ShaderPass({
  uniforms: {
    tDiffuse: { value: null }, tDepth: { value: null },
    uNear: { value: camera.near }, uFar: { value: camera.far },
    uFocus: { value: 8 }, uK: { value: 44 }, uMax: { value: 36 },
    uRes: { value: new THREE.Vector2(RW, RH) }, uBgCoc: { value: 0.12 },
  },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
  fragmentShader: `
    #include <packing>
    uniform sampler2D tDiffuse, tDepth; uniform float uNear, uFar, uFocus, uK, uMax, uBgCoc; uniform vec2 uRes;
    varying vec2 vUv;
    float linZ(vec2 uv){ float d = texture2D(tDepth, uv).x; if (d >= 0.99999) return 1e4; return -perspectiveDepthToViewZ(d, uNear, uFar); }
    float coc(float z){ if (z > 9e3) return clamp(uK * uBgCoc, 0.0, uMax); return clamp(uK * abs(z - uFocus) / z, 0.0, uMax); }
    const int N = 96; const float GA = 2.39996323;
    void main(){
      vec2 px = 1.0 / uRes;
      float cz = linZ(vUv); float cs = coc(cz);
      vec3 col = texture2D(tDiffuse, vUv).rgb; float tot = 1.0;
      if (uMax < 0.5) { gl_FragColor = vec4(min(col, vec3(4.0)),1.0); return; }
      float rot = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 6.2831853;
      for (int i = 0; i < N; i++) {
        float fi = float(i) + 0.5;
        float r = uMax * sqrt(fi / float(N));
        float a = fi * GA + rot;
        vec2 uv = vUv + vec2(cos(a), sin(a)) * r * px;
        vec3 sc = texture2D(tDiffuse, uv).rgb;
        float sz = linZ(uv); float ss = coc(sz);
        if (sz > cz) ss = clamp(ss, 0.0, cs * 2.0);
        float m = smoothstep(r - 1.5, r + 1.5, ss);
        col += mix(col / tot, sc, m); tot += 1.0;
      }
      col /= tot;
      // limite les pics spéculaires isolés (évite un éclair de bloom sur une seule image)
      float l = max(max(col.r, col.g), col.b);
      col *= l > 4.0 ? (4.0 + log(1.0 + l - 4.0) * 0.5) / l : 1.0;
      gl_FragColor = vec4(col, 1.0);
    }`,
});
dofPass.uniforms.tDepth.value = gtao.depthTexture;
composer.addPass(dofPass);

const bloom = new UnrealBloomPass(new THREE.Vector2(RW, RH), 0.14, 0.5, 1.05);
composer.addPass(bloom);
composer.addPass(new OutputPass());

const gradePass = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uRes: { value: new THREE.Vector2(RW, RH) }, uCA: { value: 1.3 }, uVig: { value: 0.32 }, uGrain: { value: 0.03 } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float uTime, uCA, uVig, uGrain; uniform vec2 uRes; varying vec2 vUv;
    float hash(vec3 p){ p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
    void main(){
      vec2 c = vUv - 0.5; c.x *= uRes.x / uRes.y;
      float d2 = dot(c, c);
      // aberration chromatique discrète, uniquement vers les bords
      float r = texture2D(tDiffuse, vUv + (vUv - 0.5) * d2 * uCA * 0.0045).r;
      float g = texture2D(tDiffuse, vUv).g;
      float b = texture2D(tDiffuse, vUv - (vUv - 0.5) * d2 * uCA * 0.0045).b;
      vec3 col = vec3(r, g, b);
      float vig = 1.0 - uVig * smoothstep(0.12, 0.62, d2 * 1.4);
      col *= vig;
      vec2 gp = floor(gl_FragCoord.xy / 1.5);
      float n = hash(vec3(gp, floor(uTime * 30.0) * 7.0)) + hash(vec3(gp + 17.0, floor(uTime * 30.0) * 3.0)) - 1.0;
      float lum = dot(col, vec3(0.299, 0.587, 0.114));
      col += n * uGrain * (0.45 + 0.55 * (1.0 - lum));
      gl_FragColor = vec4(col, 1.0);
    }`,
});
composer.addPass(gradePass);

// ---------- titre final (HTML, police locale) ----------
const lines = [...document.querySelectorAll('#headline .l')];
const headline = document.getElementById('headline');
const rule = document.getElementById('rule');
const brand = document.getElementById('brand');
const scrim = document.getElementById('scrim');
function updateTitle(t) {
  headline.style.opacity = t > 7.9 ? 1 : 0;
  lines.forEach((el, i) => {
    const k = easeOutCubic((t - (8.05 + i * 0.2)) / 0.95);
    el.style.display = 'inline-block';
    el.style.opacity = k.toFixed(4);
    el.style.transform = `translateY(${(1 - k) * 22}px)`;
    el.style.filter = `blur(${((1 - k) * 9).toFixed(2)}px)`;
  });
  scrim.style.opacity = smootherstep(7.9, 9.0, t).toFixed(4);
  const kr = easeOutCubic((t - 8.75) / 0.9);
  rule.style.opacity = kr; rule.style.width = (kr * 150).toFixed(1) + 'px';
  const kb = easeOutCubic((t - 9.0) / 0.85);
  brand.style.opacity = kb;
  brand.style.letterSpacing = (0.62 - 0.2 * kb).toFixed(3) + 'em';
  brand.style.filter = `blur(${((1 - kb) * 5).toFixed(2)}px)`;
}

// ---------- caméra sur rail ----------
function updateCamera(t) {
  const u = easeOutSine(t / 7.4);
  const settle = smoothstep(5.6, 7.6, t);
  let z = lerp(10.9, 7.75, u) - 0.32 * easeInOutSine((t - 7.2) / 2.8);
  let x = lerp(0.62, 0.0, easeInOutSine(t / 7.0));
  let y = lerp(-0.48, 0.02, easeInOutSine(t / 7.0));
  const amp = 0.02 * (1 - 0.75 * settle);
  x += amp * (Math.sin(0.83 * t + 0.4) + 0.45 * Math.sin(1.91 * t + 1.1));
  y += amp * 0.8 * (Math.sin(0.67 * t + 1.7) + 0.4 * Math.sin(1.53 * t + 0.2));
  camera.position.set(x, y, z);
  const look = new THREE.Vector3(x * 0.25 + amp * 0.3 * Math.sin(0.5 * t), PAGE_CY + y * 0.2, 0);
  camera.lookAt(look);
  camera.rotateZ(0.006 * (1 - 0.7 * settle) * Math.sin(0.45 * t + 0.6) - 0.012 * (1 - easeInOutSine(t / 7)));
  camera.updateMatrixWorld();
  aoCamera.position.copy(camera.position); aoCamera.quaternion.copy(camera.quaternion); aoCamera.updateMatrixWorld();
}

// ---------- mise au point qui suit le panneau en mouvement ----------
function focusDistance(t) {
  let sw = 0, sd = 0;
  const pageD = camera.position.distanceTo(new THREE.Vector3(0, PAGE_CY, 0));
  for (const p of panels) {
    const tau = t - p.t0;
    let w = 0;
    if (tau > -0.2 && tau < 1.25) w = Math.pow(Math.sin(Math.PI * clamp((tau + 0.2) / 1.45)), 2);
    if (p.type === 'hero') w += 1.2 * smoothstep(1.3, 0.2, t);
    if (w > 0) { sw += w; sd += w * camera.position.distanceTo(p.group.position); }
  }
  const wp = 0.35 + 3 * smoothstep(5.4, 6.4, t);
  sw += wp; sd += wp * pageD;
  return sd / sw;
}

// ---------- pilotage temporel ----------
function setTime(t) {
  t = clamp(t, 0, DURATION);
  updateCamera(t);
  for (const p of panels) updatePanel(p, t);

  // filet lumineux 6 → 8 s
  outline.visible = t > 5.9 && t < 9.6;
  outlineMat.uniforms.uHead.value = lerp(-0.05, 1.25, easeInOutSine((t - 6.0) / 1.55));
  outlineMat.uniforms.uFade.value = smoothstep(7.2, 8.0, t);
  outlineMat.uniforms.uGlow.value = 0.32 * smoothstep(6.9, 7.5, t) * (1 - smoothstep(7.7, 8.6, t));

  // reflets qui glissent sur le verre
  for (const m of envMats) m.envMapRotation.set(0.05 * Math.sin(t * 0.3), -0.25 + 0.06 * t + 0.32 * smootherstep(5.8, 8.2, t), 0);
  key.position.x = -5.5 + 0.9 * smootherstep(5.8, 8.2, t);

  // mise au point
  let focus = focusDistance(t);
  const out = smootherstep(7.85, 9.1, t);              // la page part dans le flou
  focus = lerp(focus, 3.2, out);
  dofPass.uniforms.uFocus.value = focus;
  dofPass.uniforms.uK.value = lerp(44, 110, out);
  dofPass.uniforms.uMax.value = lerp(34, 64, out);
  dustMat.uniforms.uFocus.value = focus;
  dustMat.uniforms.uAperture.value = lerp(1, 1.5, out);
  dustMat.uniforms.uTime.value = t;
  dustMat.uniforms.uFade.value = 1 - 0.35 * out;

  renderer.toneMappingExposure = lerp(1.08, 0.4, out) * lerp(0.94, 1.0, smoothstep(0, 1.2, t));
  gradePass.uniforms.uTime.value = t;
  gradePass.uniforms.uVig.value = lerp(0.32, 0.42, out);

  updateTitle(t);
  composer.render();
  return { focus, t };
}

// ---------- démarrage ----------
await document.fonts.ready;

window.setTime = setTime;
window.DURATION = DURATION;
const q = new URLSearchParams(location.search);
setTime(parseFloat(q.get('t') || '0'));
window.sceneReady = true;
