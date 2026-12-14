// Universal Architectural Gallery White-Model Viewer (flat / duplex / villa).
// Zero project-specific hardcoding: reads everything dynamically from data/white.json.
// Enforces: FOV 6° telephoto axonometric camera, NeutralToneMapping, 4096 PCF shadows, GTAO with clean
// transparency/hairline exclusions, 28° hairline edges, 4-channel baked night light, Style D leaf-card trees,
// and movable doors/curtains/lift via components.js.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { materials, cloneMats } from './build.js';
import { skyTexture, paintSky, lawnTexture, gravelTexture, poolFloorTexture } from './env.js';
import { bakeFloor, floorUniforms, injectNight, applyScene, lerpScene, SCENES, KELVINS, DEFAULT_KELVIN } from './nightlight.js';
import { buildGenericFloor, buildGenericSite } from './scene-builder.js';
import { buildComponents } from './components.js';
import { createMeasure } from './measure.js';
import { leafMaterial, mossMaterial } from './foliage.js';

const Q = new URLSearchParams(location.search);
const $ = s => document.querySelector(s);
const SHOT = Q.has('shot');
const C = h => new THREE.Color(h);
const DEG = THREE.MathUtils.degToRad;

// ---------- non-blocking async boot (NEVER blocks DOMContentLoaded or the instant French line-art intro!) ----------
async function boot() {
const __t0 = performance.now();
const __P = (window.__perf = {});
const __mk = k => { __P[k] = Math.round(performance.now() - __t0); };
const setLoad = v => { if (window.__setLoadTarget) window.__setLoadTarget(v); };
// ---------- load data (cached cleanly on Cloudflare Edge + browser!) ----------
setLoad(22);
const data = await fetch('data/white.json').then(r => r.json());
__mk('fetchData');
setLoad(32);
const yieldFrame = () => SHOT ? Promise.resolve() : new Promise(r => requestAnimationFrame(r));
await yieldFrame();
const ORDER = Object.keys(data.floors).sort((a, b) => data.levels[a].floor - data.levels[b].floor);
const MULTI = ORDER.length > 1;
const TYPOLOGY = data.meta?.typology || (MULTI ? 'villa' : 'flat');

// Populate dynamic chrome from data.meta
const projTitle = data.meta?.project || '建筑白模';
const projKicker = data.meta?.kicker || (TYPOLOGY === 'flat' ? 'RESIDENTIAL FLAT' : TYPOLOGY === 'duplex' ? 'DUPLEX RESIDENCE' : 'RESIDENTIAL VILLA');
const projRange = ORDER.length > 1 ? `${ORDER[0]}–${ORDER[ORDER.length - 1]}` : ORDER[0];
const projSub = data.meta?.subtitle || '建筑白模';
document.title = `${projTitle} · ${projSub}`;
if ($('.brand .kicker')) $('.brand .kicker').textContent = projKicker;
if ($('.brand h1')) $('.brand h1').textContent = projTitle;
if ($('.brand .sub')) $('.brand .sub').innerHTML = `<span>${projRange}</span><em></em><span>${projSub}</span>`;
if ($('#veil .ld span')) $('#veil .ld span').textContent = projTitle;
if ($('#veil .fi-title')) $('#veil .fi-title').textContent = projTitle;
if ($('#veil .fi-sub')) $('#veil .fi-sub').textContent = ` · `;
if ($('.legend')) $('.legend').innerHTML = `<b></b>${data.meta?.legend || `${projRange} · ${projSub}`}`;

// ---------- renderer (mobile-safe hardware AA + desktop 4K composer) ----------
const IS_MOBILE = (typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches)
  || /Mobi|Android|iPhone|iPad|iPod|MicroMessenger/i.test(navigator.userAgent);
const DPR = Q.has('dpr') ? +Q.get('dpr') : Math.min(devicePixelRatio || 1, 2);
const renderer = new THREE.WebGLRenderer({ antialias: IS_MOBILE, powerPreference: 'high-performance', preserveDrawingBuffer: SHOT });
renderer.setPixelRatio(DPR);
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.shadowMap.autoUpdate = false;
const CAN_HALF_FLOAT = renderer.capabilities.isWebGL2
  && (renderer.extensions.has('EXT_color_buffer_half_float') || renderer.extensions.has('EXT_color_buffer_float'));
// Bypass multi-pass HalfFloat/GTAO composer on mobile phones (avoids black GTAO/FBO & unlocks 60 FPS!)
const USE_COMPOSER = !IS_MOBILE && !Q.has('nocmp') && CAN_HALF_FLOAT;
let shadowDirty = 2;
const markShadows = () => { shadowDirty = 2; };
$('#stage').appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = C('#f0f0ef');

// ---------- compute scene bounds ----------
let bx0 = Infinity, bx1 = -Infinity, bz0 = Infinity, bz1 = -Infinity, by0 = Infinity, by1 = -Infinity;
for (const f of ORDER) {
  const Lv = data.levels[f];
  by0 = Math.min(by0, Lv.slab0 ?? Lv.floor - 0.25);
  by1 = Math.max(by1, Lv.ceil);
  for (const L of [...(data.floors[f].slab || []), ...(data.floors[f].walls || [])]) {
    for (const [x, z] of L) { bx0 = Math.min(bx0, x); bx1 = Math.max(bx1, x); bz0 = Math.min(bz0, z); bz1 = Math.max(bz1, z); }
  }
}
const BLDG_SPAN = Math.max(bx1 - bx0, bz1 - bz0, 8);
for (const L of [...(data.site?.terrace || []), ...(data.site?.deck || []), ...(data.site?.paving || []), ...(data.site?.boundary || [])]) {
  for (const [x, z] of L) { bx0 = Math.min(bx0, x); bx1 = Math.max(bx1, x); bz0 = Math.min(bz0, z); bz1 = Math.max(bz1, z); }
}
const CX = (bx0 + bx1) / 2, CZ = (bz0 + bz1) / 2, CY = (by0 + by1) / 2;
const SPAN = Math.max(bx1 - bx0, bz1 - bz0, 8);

// ---------- telephoto axonometric camera (tight near/far = 5x cleaner Z-buffer precision for noise-free GTAO!) ----------
const FOV = 6, K_DIST = 1 / (2 * Math.tan(DEG(FOV / 2)));
const camera = new THREE.PerspectiveCamera(FOV, innerWidth / innerHeight, 25, 2400);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true; controls.dampingFactor = 0.08;
controls.minDistance = 4 * K_DIST; controls.maxDistance = 180 * K_DIST;
controls.maxPolarAngle = DEG(88);
controls.screenSpacePanning = true;
controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };
renderer.domElement.addEventListener('pointerdown', () => document.body.classList.add('touched'), { passive: true, once: true });

// ---------- sun, hemisphere fill & IBL (razor-crisp gallery shadows + guaranteed mobile brightness!) ----------
const sun = new THREE.DirectionalLight('#ffffff', 3.0);
sun.castShadow = true;
const SM_SIZE = IS_MOBILE ? 2048 : 4096;
sun.shadow.mapSize.set(SM_SIZE, SM_SIZE);
const SR_TIGHT = Math.max(15, BLDG_SPAN * 0.64);
const SR_EXPLODE = Math.max(24, BLDG_SPAN * 1.02);
function setShadowFrustum(sr) {
  if (sun.shadow.camera.right === sr) return;
  // Tight 110 m depth span (near=15..far=125 at 65 m sun distance) = 6.4x shadow depth precision -> ZERO Peter-Panning base gaps!
  Object.assign(sun.shadow.camera, { left: -sr, right: sr, top: sr, bottom: -sr, near: 15, far: 125 });
  sun.shadow.camera.updateProjectionMatrix();
}
setShadowFrustum(SR_TIGHT);
sun.shadow.intensity = 0.85; sun.shadow.bias = -0.00001; sun.shadow.normalBias = 0.005; sun.shadow.radius = 1.25; sun.shadow.blurSamples = 8;
const SUN_TGT = new THREE.Vector3(CX, CY, CZ);
// Hemisphere fill guarantees bright, balanced gallery luminosity on ALL mobile GPUs (even WeChat/older Android without PMREM!)
const hemi = new THREE.HemisphereLight('#eef2f8', '#cfd4dc', 0);
scene.add(sun, sun.target, hemi);
const sky = skyTexture();
if (CAN_HALF_FLOAT) scene.environment = sky;

// ---------- post-processing (desktop 4K MSAA + 24-sample GTAO; mobile renders directly via native hardware AA!) ----------
let composer = null, gtao = null;
const GTAO_SCALE = 1.0;
const AO_STRENGTH = 0.72;
const aoProxies = [];
let aoSkipStatic = null; // built lazily once after scene setup — eliminates O(N) scene.traverse() on every frame!
if (USE_COMPOSER) {
  composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 }));
  composer.addPass(new RenderPass(scene, camera));
  gtao = new GTAOPass(scene, camera, innerWidth, innerHeight);
  gtao.updateGtaoMaterial({ radius: 0.36, distanceExponent: 1.9, thickness: 0.48, scale: 0.82, samples: +(Q.get('aos') || 24), distanceFallOff: 1 });
  gtao.updatePdMaterial({ lumaPhi: 12, depthPhi: 1.5, normalPhi: 2.2, radius: 6, rings: 3, samples: +(Q.get('pds') || 24) });
  gtao.blendIntensity = AO_STRENGTH;
  {
    const origRender = gtao.render.bind(gtao);
    gtao.render = function (r, writeBuf, readBuf, dt, maskActive) {
      if (!aoSkipStatic) {
        aoSkipStatic = [];
        scene.traverse(o => {
          if (o.name === 'measure-group') { aoSkipStatic.push(o); return; }
          if ((o.isMesh || o.isLineSegments) && (
            o.name === 'glass' || o.name === 'stair-tread' || o.name === 'water' ||
            o.name === 'leaf-cards' || o.name === 'drape-sheer' || o.isLineSegments
          )) aoSkipStatic.push(o);
        });
      }
      const hidden = [];
      for (let i = 0; i < aoSkipStatic.length; i++) {
        const o = aoSkipStatic[i];
        if (o.visible) { o.visible = false; hidden.push(o); }
      }
      // O(5) floor fade exclusion: skip floors/roofs mid-dissolve from GTAO without traversing thousands of child meshes!
      for (const f of ORDER) {
        const fl = floors[f];
        if (!fl) continue;
        if (fl.group.visible && fl.a.floor < 0.92) { fl.group.visible = false; hidden.push(fl.group); }
        if (fl.roof.visible && fl.a.roof < 0.92) { fl.roof.visible = false; hidden.push(fl.roof); }
      }
      for (const p of aoProxies) if (p.userData.live?.()) p.visible = true;
      try {
        return origRender(r, writeBuf, readBuf, dt, maskActive);
      } finally {
        for (let i = 0; i < hidden.length; i++) hidden[i].visible = true;
        for (const p of aoProxies) p.visible = false;
      }
    };
  }
  if (!Q.has('noao')) composer.addPass(gtao);
  composer.addPass(new OutputPass());
}
const drawFrame = () => { if (composer) composer.render(); else renderer.render(scene, camera); };

// ---------- gallery white-model material family ----------
const base = materials();
base.door = new THREE.MeshStandardMaterial({ color: '#f6f5f2', roughness: 0.6 });
base.drapeS = new THREE.MeshStandardMaterial({ color: '#f8f6f1', roughness: 0.92, transparent: true, opacity: 0.5, depthWrite: false, side: THREE.DoubleSide });
base.drapeH = new THREE.MeshStandardMaterial({ color: '#d8d0c4', roughness: 0.95, side: THREE.DoubleSide });
base.leaf = leafMaterial();
base.moss = mossMaterial();
base.tree.color.set('#c9c3ba'); base.tree.roughness = 0.88;
base.sill = new THREE.MeshStandardMaterial({ color: '#efeeea', roughness: 0.82 });
base.coping = new THREE.MeshStandardMaterial({ color: '#e0dfdb', roughness: 0.55 });
base.linen = new THREE.MeshStandardMaterial({ color: '#d8dee6', roughness: 0.90 });
// Unified Shuangbao Design inspired French gallery palette:
// warm French greige-oak cabinetry, tactile cream-oatmeal bouclé soft furnishings,
// signature dusty French ice-blue, deep espresso-charcoal architectural accents & warm brushed brass
base.cabinet = new THREE.MeshStandardMaterial({ color: '#ddd3c4', roughness: 0.76 });
base.soft = new THREE.MeshStandardMaterial({ color: '#e5e0d7', roughness: 0.88 });
base.iceBlue = new THREE.MeshStandardMaterial({ color: '#b2c4d1', roughness: 0.86 });
base.accentDark = new THREE.MeshStandardMaterial({ color: '#584d45', roughness: 0.52, metalness: 0.06 });
base.brass = new THREE.MeshStandardMaterial({ color: '#c7b089', roughness: 0.34, metalness: 0.45 });
base.mirror = new THREE.MeshStandardMaterial({ color: '#dde3ea', roughness: 0.06, metalness: 0.90, envMapIntensity: 1.75 });
base.lawn = new THREE.MeshStandardMaterial({ color: '#ffffff', map: lawnTexture(), roughness: 0.96, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
base.gravel = new THREE.MeshStandardMaterial({ color: '#ffffff', map: gravelTexture(), roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
base.poolFloor = new THREE.MeshStandardMaterial({ color: '#ffffff', map: poolFloorTexture(), roughness: 0.7 });
// Refined architectural museum stone-grey table so the pure-white model pops crisply against the daylight backdrop
base.ground = new THREE.MeshStandardMaterial({ color: '#d4d8df', roughness: 0.96 });
base.pave = new THREE.MeshStandardMaterial({ color: '#e6e5e1', roughness: 0.72 });

const floorMats = () => {
  const M = cloneMats({
    white: base.white, floor: base.floor, furn: base.furn, cabinet: base.cabinet, soft: base.soft,
    iceBlue: base.iceBlue, accentDark: base.accentDark, brass: base.brass, mirror: base.mirror,
    frame: base.frame, cut: base.cut, glass: base.glass,
    roof: base.white, stair: base.stair, tread: base.tread, water: base.water, tree: base.tree, shrub: base.shrub,
    pave: base.pave, door: base.door, drapeS: base.drapeS, drapeH: base.drapeH, leaf: base.leaf, moss: base.moss,
    sill: base.sill, coping: base.coping, linen: base.linen, flow: base.blue, fig: base.blue,
  });
  M.cut.map = base.cut.map;
  M.flow.side = THREE.DoubleSide;
  return M;
};
const siteM = cloneMats({
  ground: base.ground, pave: base.pave, water: base.water, white: base.white, frame: base.frame, furn: base.furn,
  tree: base.tree, shrub: base.shrub, gravel: base.gravel, lawn: base.lawn, leaf: base.leaf, moss: base.moss,
  door: base.door, glass: base.glass, coping: base.coping, poolFloor: base.poolFloor,
});
for (const k of ['lawn', 'gravel', 'poolFloor']) siteM[k].map = base[k].map;
siteM.lawn.map.repeat.set(0.5, 0.5);

// ---------- build site & floors ----------
const site = buildGenericSite(data, siteM);
__mk('site');
setLoad(44);
await yieldFrame();
scene.add(site.closed, site.pit, site.common, site.veg);
site.pit.visible = false;
// explode: grade-level site pieces ride with 1F (otherwise they sit on top of the lifted B2/B1); below-grade retaining hides
const siteRetaining = site.common.children.filter(m => m.name === 'retaining');
// grade storey = the one whose finished floor is nearest to 0 (1F / G / 首层), or data.site.gradeFloor if given
const GRADE = data.site?.gradeFloor || Object.keys(data.levels).reduce((a, b) => Math.abs(data.levels[b].floor) < Math.abs(data.levels[a].floor) ? b : a);
let siteU0 = null, siteNLFloor0 = 0, siteNLCeil0 = 0;
const syncSite = () => {
  const y = floors[GRADE] ? floors[GRADE].offset : 0;
  site.common.position.y = y;
  site.veg.position.y = y;
  if (siteU0) {
    siteU0.uNLFloor.value = siteNLFloor0 + y;
    siteU0.uNLCeil.value = siteNLCeil0 + y;
  }
};

const floors = {};
const labelsByFloor = {};
for (const Lb of data.labels || []) {
  const fk = Lb.f || ORDER[0];
  (labelsByFloor[fk] = labelsByFloor[fk] || []).push(Lb);
}

const CAT_K = { public: 3000, private: 2700, leisure: 2800, service: 3200, other: 2900 };
const NL_MATS = ['white', 'floor', 'furn', 'cabinet', 'soft', 'iceBlue', 'accentDark', 'brass', 'mirror', 'frame', 'water', 'stair', 'tread', 'pave', 'tree', 'shrub', 'door', 'drapeS', 'drapeH', 'leaf', 'moss', 'sill', 'coping', 'linen'];

for (let i = 0; i < ORDER.length; i++) {
  if (i > 0) await yieldFrame();
  setLoad(48 + Math.round(((i + 1) / ORDER.length) * 28));
  const f = ORDER[i], M = floorMats();
  const nextFloor = i + 1 < ORDER.length ? data.levels[ORDER[i + 1]].floor : undefined;
  const built = buildGenericFloor(data, f, M, { nextFloor });
  scene.add(built.group, built.roof);

  // Collect stair AO proxies
  built.group.traverse(o => {
    if (o.userData?.aoProxy) {
      o.userData.live = () => floors[f].a.floor > 0.6;
      aoProxies.push(o);
    }
  });

  const Lv = data.levels[f];
  const bake = bakeFloor(data.floors[f], labelsByFloor[f] || [], {
    includeSlab: Lv.floor < -0.1,
    lowerInner: i > 0 ? data.floors[ORDER[i - 1]].inner : null,
  });
  const nlFloor0 = (Lv.slab0 ?? Lv.floor - 0.24) - 0.05;
  const nlCeil0 = Lv.ceil;
  const U = floorUniforms(bake, nlFloor0, nlCeil0);
  for (const k of NL_MATS) if (M[k]) injectNight(M[k], U);

  // Snapshot base opacity/transparency on every floor material and clone dedicated roof materials so roof dissolves independently!
  const snapMat = m => {
    if (!m || m.userData._snap) return;
    m.userData._snap = true;
    m.userData.baseOp = m.opacity;
    m.userData.baseTr = m.transparent;
    m.userData.baseDW = m.depthWrite;
  };
  for (const m of Object.values(M)) snapMat(m);
  const roofMats = [];
  const roofCloneCache = new Map();
  built.roof.traverse(o => {
    if (!o.isMesh || !o.material) return;
    const orig = o.material;
    let cl = roofCloneCache.get(orig);
    if (!cl) {
      cl = orig.clone();
      cl.userData = { ...orig.userData };
      snapMat(cl);
      if (NL_MATS.some(k => M[k] === orig)) injectNight(cl, U);
      roofCloneCache.set(orig, cl);
      roofMats.push(cl);
    }
    o.material = cl;
  });

  floors[f] = {
    ...built, M, roofMats, bake, U, nlFloor0, nlCeil0,
    offset: 0, startOffset: 0, targetOffset: 0,
    roofLift: 0, startRoofLift: 0, targetRoofLift: 0,
    tr: { t: 1, dur: 1.35, delay: 0 },
    a: { floor: 1, roof: MULTI ? 1 : 0, cap: MULTI ? 0 : 1 },
    s: { floor: 1, roof: MULTI ? 1 : 0, cap: MULTI ? 0 : 1 },
    t: { floor: 1, roof: MULTI ? 1 : 0, cap: MULTI ? 0 : 1 },
  };
  built.roof.visible = MULTI;
  built.cap.visible = !MULTI;
}

// Inject ground-floor night spill into site materials
{
  const f0 = ORDER.includes('1F') ? '1F' : ORDER[0];
  siteNLFloor0 = data.levels[f0].floor - 0.8;
  siteNLCeil0 = data.levels[f0].ceil + 0.5;
  siteU0 = floorUniforms(floors[f0].bake, siteNLFloor0, siteNLCeil0);
  for (const k of ['ground', 'pave', 'tree', 'shrub', 'gravel', 'lawn', 'water', 'white', 'frame', 'furn', 'leaf', 'moss', 'door', 'coping', 'poolFloor']) {
    if (siteM[k]) injectNight(siteM[k], siteU0);
  }
}

// ---------- movable components ----------
const comps = buildComponents({ data, floors, site, siteM, scene, order: ORDER });

// ---------- 3D two-point orthogonal-snap measurement tool ----------
const measure = createMeasure({
  scene, camera, domElement: renderer.domElement,
  getPickables: () => [...ORDER.map(f => floors[f].group), site.common, site.closed, site.pit],
  onChange: () => { needs = true; },
});

// ---------- 28° hairline edges (monolithic wall-opening edge clipping: zero vertical seam lines above door/window headers!) ----------
const edgeMat = new THREE.LineBasicMaterial({ color: '#4d566b', transparent: true, opacity: 0.62, depthWrite: false });
const edgeSoftMat = new THREE.LineBasicMaterial({ color: '#6b7280', transparent: true, opacity: 0.34, depthWrite: false });
function wallMaskSpans(floorData, Lv) {
  const spans = [];
  if (!floorData || !Lv) return spans;
  for (const h of floorData.headers || []) {
    const t = h.t || 0.22;
    spans.push({ a: h.a, b: h.b, halfT: t / 2 + 0.12, yLo: h.y0 - 0.01, yHi: (h.y1 ?? Lv.ceil) + 0.05 });
  }
  for (const w of floorData.windows || []) {
    const t = w.t || 0.25, sill = Lv.floor + (w.sill ?? 0.9), top = Lv.floor + (w.top ?? Math.min(Lv.ceil - Lv.floor - 0.35, 2.45));
    spans.push({ a: w.a, b: w.b, halfT: t / 2 + 0.12, yLo: (Lv.slab0 ?? Lv.floor - 0.24) - 0.05, yHi: sill + 0.01 });
    spans.push({ a: w.a, b: w.b, halfT: t / 2 + 0.12, yLo: top - 0.01, yHi: Lv.ceil + 0.05 });
  }
  return spans;
}
function nearOpeningEnd(x, z, sp) {
  const dx = sp.b[0] - sp.a[0], dz = sp.b[1] - sp.a[1], L = Math.hypot(dx, dz) || 1;
  const ux = dx / L, uz = dz / L, nx = -uz, nz = ux;
  const rx = x - sp.a[0], rz = z - sp.a[1];
  const along = rx * ux + rz * uz, perp = Math.abs(rx * nx + rz * nz);
  return perp <= sp.halfT && (Math.abs(along) <= 0.18 || Math.abs(along - L) <= 0.18);
}
function clipWallEdges(geo, spans) {
  if (!spans.length) return geo;
  const pos = geo.attributes.position, out = [];
  for (let i = 0; i < pos.count; i += 2) {
    const x0 = pos.getX(i), y0 = pos.getY(i), z0 = pos.getZ(i);
    const x1 = pos.getX(i + 1), y1 = pos.getY(i + 1), z1 = pos.getZ(i + 1);
    const isVert = Math.abs(x1 - x0) < 0.015 && Math.abs(z1 - z0) < 0.015 && Math.abs(y1 - y0) > 0.05;
    if (!isVert) { out.push(x0, y0, z0, x1, y1, z1); continue; }
    let segs = [[Math.min(y0, y1), Math.max(y0, y1)]];
    for (const sp of spans) {
      if (!nearOpeningEnd(x0, z0, sp)) continue;
      const next = [];
      for (const [a, b] of segs) {
        if (b <= sp.yLo || a >= sp.yHi) { next.push([a, b]); continue; }
        if (a < sp.yLo - 0.01) next.push([a, sp.yLo]);
        if (b > sp.yHi + 0.01) next.push([sp.yHi, b]);
      }
      segs = next;
    }
    for (const [a, b] of segs) if (b - a > 0.02) out.push(x0, a, z0, x0, b, z0);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(out, 3));
  return g;
}
function addOpeningSoffitEdges(floorData, Lv, parent, mat = edgeMat) {
  const pts = [];
  for (const h of floorData?.headers || []) {
    const dx = h.b[0] - h.a[0], dz = h.b[1] - h.a[1], L = Math.hypot(dx, dz) || 1;
    const nx = -dz / L, nz = dx / L, ht = (h.t || 0.20) / 2;
    for (const s of [-ht, ht]) {
      pts.push(h.a[0] + nx * s, h.y0, h.a[1] + nz * s, h.b[0] + nx * s, h.y0, h.b[1] + nz * s);
    }
  }
  if (!pts.length) return;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  const l = new THREE.LineSegments(g, mat);
  l.name = 'edges'; l.frustumCulled = false;
  parent.add(l);
}
async function addEdgesAsync(root, floorData = null, Lv = null, matMain = edgeMat, matSoft = edgeSoftMat) {
  const spans = wallMaskSpans(floorData, Lv);
  const list = [];
  root.traverse(o => { if (o.isMesh && o.geometry && o.userData?.edge) list.push(o); });
  let sliceT = performance.now();
  for (const m of list) {
    if (!SHOT && performance.now() - sliceT > 10) {
      await yieldFrame();
      sliceT = performance.now();
    }
    let eg = new THREE.EdgesGeometry(m.geometry, 28);
    if (m.name === 'walls' && spans.length) eg = clipWallEdges(eg, spans);
    const l = new THREE.LineSegments(eg, m.userData.edge === 'soft' ? matSoft : matMain);
    l.name = 'edges'; l.frustumCulled = false;
    m.add(l);
  }
  if (floorData && Lv) addOpeningSoffitEdges(floorData, Lv, root, matMain);
}
const allEdgeMats = [edgeMat], allEdgeSoftMats = [edgeSoftMat];
for (const f of ORDER) {
  const fl = floors[f];
  fl.edgeMat = edgeMat.clone(); fl.edgeMat.userData = { baseOp: edgeMat.opacity };
  fl.edgeSoftMat = edgeSoftMat.clone(); fl.edgeSoftMat.userData = { baseOp: edgeSoftMat.opacity };
  fl.roofEdgeMat = edgeMat.clone(); fl.roofEdgeMat.userData = { baseOp: edgeMat.opacity };
  fl.roofEdgeSoftMat = edgeSoftMat.clone(); fl.roofEdgeSoftMat.userData = { baseOp: edgeSoftMat.opacity };
  allEdgeMats.push(fl.edgeMat, fl.roofEdgeMat);
  allEdgeSoftMats.push(fl.edgeSoftMat, fl.roofEdgeSoftMat);
  await addEdgesAsync(fl.group, data.floors[f], data.levels[f], fl.edgeMat, fl.edgeSoftMat);
  await addEdgesAsync(fl.roof, null, null, fl.roofEdgeMat, fl.roofEdgeSoftMat);
}
await addEdgesAsync(site.common);
__mk('edges');
setLoad(88);
await yieldFrame();

// ---------- dynamic UI dock wiring ----------
const viewsBox = $('#viewsPrimary');
const floorBtnsBox = $('#viewsFloors');
if (viewsBox) {
  viewsBox.innerHTML = MULTI
    ? `<button data-view="overview" class="on">全景</button><button data-view="explode">分层</button><button data-view="top">顶视</button>`
    : `<button data-view="overview" class="on">全景</button><button data-view="top">顶视</button>`;
}
if (floorBtnsBox) {
  if (MULTI) {
    floorBtnsBox.innerHTML = ORDER.map(f => `<button data-view="${f}">${f}</button>`).join('');
  } else {
    floorBtnsBox.style.display = 'none';
    const sep = floorBtnsBox.previousElementSibling;
    if (sep && sep.classList.contains('sep')) sep.style.display = 'none';
  }
}
if ($('#cDoor') && !comps.doors.length) $('#cDoor').style.display = 'none';
if ($('#cCur') && !comps.curtains.length) $('#cCur').style.display = 'none';
if ($('#cLift') && !comps.hasLift) $('#cLift').style.display = 'none';
const anyComp = comps.doors.length || comps.curtains.length || comps.hasLift;
if (!anyComp && $('.dock .comps')) {
  $('.dock .comps').style.display = 'none';
  const sep = $('.dock .comps').previousElementSibling;
  if (sep && sep.classList.contains('sep')) sep.style.display = 'none';
}

// ---------- room labels ----------
const labelBox = $('#labels');
let labelEls = [], showLabels = true;
function buildLabels() {
  labelBox.innerHTML = ''; labelEls = [];
  for (const Lb of data.labels || []) {
    const fk = Lb.f || ORDER[0];
    const Lv = data.levels[fk];
    const el = document.createElement('div');
    el.className = 'tag' + (Lb.v ? ' void' : '');
    el.innerHTML = `<b>${Lb.n}</b>${Lb.e ? `<em>${Lb.e}</em>` : ''}<i></i>`;
    labelBox.appendChild(el);
    labelEls.push({ el, f: fk, p: new THREE.Vector3(Lb.p[0], (Lb.y ?? (Lv.floor + 0.12)), Lb.p[1]) });
  }
  requestAnimationFrame(() => labelEls.forEach((L, i) => setTimeout(() => L.el.classList.add('in'), 80 + i * 25)));
}
buildLabels();
const _v = new THREE.Vector3();
function placeLabels() {
  for (const L of labelEls) {
    const fl = floors[L.f];
    // In multi-storey overview/top, hide stacked interior labels so exterior reads crisp;
    // in single-floor cut, show ONLY the active floor's labels; in explode, show all floors cleanly!
    const viewAllows = !MULTI
      || curView === 'explode'
      || (ORDER.includes(curView) && L.f === curView)
      || (curView === 'top' && L.f === ORDER[ORDER.length - 1]);
    const show = showLabels && viewAllows && !(fl && fl.a.floor < 0.4);
    if (!show) {
      if (L._vis !== false) { L.el.style.display = 'none'; L._vis = false; }
      continue;
    }
    _v.set(L.p.x, L.p.y + (fl?.offset || 0), L.p.z).project(camera);
    if (_v.z > 1) {
      if (L._vis !== false) { L.el.style.display = 'none'; L._vis = false; }
      continue;
    }
    if (L._vis !== true) { L.el.style.display = ''; L._vis = true; }
    L.el.style.transform = `translate3d(${((_v.x + 1) / 2 * innerWidth).toFixed(1)}px,${((1 - _v.y) / 2 * innerHeight).toFixed(1)}px,0)`;
  }
}

// ---------- camera views (auto-framed from bounds, overridable by data.views) ----------
const VIEWS = {
  overview: { tgt: [CX, CY, CZ], h: SPAN * 1.18, az: 36, el: 40 },
  top: { tgt: [CX, by0, CZ], h: SPAN * 1.24, az: 0, el: 89.6 },
  explode: { tgt: [CX, CY + ORDER.length * 1.8, CZ], h: SPAN * 1.48, az: 38, el: 34 },
  ...(data.views || {}),
};
for (const f of ORDER) {
  if (!VIEWS[f]) VIEWS[f] = { tgt: [CX, data.levels[f].floor + 1.1, CZ], h: SPAN * 1.05, az: 36, el: 42 };
}
if (Q.has('cam')) {
  const [x, y, z, h, az, el] = Q.get('cam').split(',').map(Number);
  VIEWS.custom = { tgt: [x, y, z], h, az, el };
}

const rig = { on: false, t: 0, dur: 1.4, a: null, b: null };
const sph = () => {
  const o = camera.position.clone().sub(controls.target), d = o.length();
  return { tgt: controls.target.toArray(), dist: d, az: THREE.MathUtils.radToDeg(Math.atan2(o.x, o.z)), el: THREE.MathUtils.radToDeg(Math.asin(Math.max(-1, Math.min(1, o.y / d)))) };
};
const portraitScale = () => {
  const asp = camera.aspect || (innerWidth / Math.max(1, innerHeight));
  return asp < 1.0 ? Math.min(1.92, Math.max(1.0, 0.90 / Math.max(0.42, asp))) : 1.0;
};
const toSph = v => ({ tgt: v.tgt, dist: (v.dist || v.h * K_DIST) * portraitScale(), az: v.az, el: v.el });
function place(v) {
  v = toSph(v);
  const az = DEG(v.az), el = DEG(v.el);
  controls.target.set(...v.tgt);
  camera.position.set(v.tgt[0] + Math.sin(az) * Math.cos(el) * v.dist, v.tgt[1] + Math.sin(el) * v.dist, v.tgt[2] + Math.cos(az) * Math.cos(el) * v.dist);
  camera.up.set(0, 1, 0);
  if (v.el > 89) camera.up.set(0, 0, -1);
  camera.lookAt(controls.target);
}
function fly(v, dur = 1.4) {
  rig.a = sph(); rig.b = toSph(v);
  let d = rig.b.az - rig.a.az; d = ((d + 540) % 360) - 180; rig.b.az = rig.a.az + d;
  rig.t = 0; rig.dur = dur; rig.on = true; controls.enabled = false;
}
function stepRig(dt) {
  if (!rig.on) return false;
  rig.t += dt;
  const k0 = Math.min(1, rig.t / rig.dur);
  const k = k0 < 0.5 ? 4 * k0 * k0 * k0 : 1 - Math.pow(-2 * k0 + 2, 3) / 2;
  const L = (x, y) => x + (y - x) * k;
  place({ tgt: rig.a.tgt.map((x, i) => L(x, rig.b.tgt[i])), dist: Math.exp(L(Math.log(rig.a.dist), Math.log(rig.b.dist))), az: L(rig.a.az, rig.b.az), el: L(rig.a.el, rig.b.el) });
  if (k0 >= 1) { rig.on = false; controls.enabled = true; }
  return true;
}

// ---------- butter-silky C² smootherstep floor dissolve + floating vertical choreography ----------
const smoother01 = t => { const c = Math.max(0, Math.min(1, t)); return c * c * c * (c * (c * 6 - 15) + 10); };
function setMatAlpha(m, a) {
  if (!m) return;
  const baseOp = m.userData.baseOp ?? 1;
  const baseTr = m.userData.baseTr ?? false;
  const baseDW = m.userData.baseDW ?? true;
  const needTr = baseTr || a < 0.996;
  // Avoid m.needsUpdate=true here so WebGL never triggers a shader-recompile stutter frame on transition start!
  m.transparent = needTr;
  m.opacity = baseOp * a;
  // Keep depthWrite=true down to 12% ghost opacity so back walls never pop harshly through front walls mid-fade!
  m.depthWrite = baseTr ? baseDW : (a > 0.12);
}
function applyFloorAlpha(fl) {
  const af = Math.max(0, Math.min(1, fl.a.floor));
  const ar = Math.max(0, Math.min(1, fl.a.roof));
  const ac = Math.max(0, Math.min(1, fl.a.cap));
  for (const [k, m] of Object.entries(fl.M)) {
    if (k === 'cut') setMatAlpha(m, ac);
    else if (k === 'roof') setMatAlpha(m, ar);
    else setMatAlpha(m, af);
  }
  for (const m of fl.roofMats || []) setMatAlpha(m, ar);
  if (fl.edgeMat) fl.edgeMat.opacity = (fl.edgeMat.userData.baseOp ?? 0.62) * af;
  if (fl.edgeSoftMat) fl.edgeSoftMat.opacity = (fl.edgeSoftMat.userData.baseOp ?? 0.34) * af;
  if (fl.roofEdgeMat) fl.roofEdgeMat.opacity = (fl.roofEdgeMat.userData.baseOp ?? 0.62) * ar;
  if (fl.roofEdgeSoftMat) fl.roofEdgeSoftMat.opacity = (fl.roofEdgeSoftMat.userData.baseOp ?? 0.34) * ar;
  fl.group.visible = af > 0.005;
  fl.roof.visible = ar > 0.005;
  fl.cap.visible = ac > 0.005 && af > 0.005;
}

// ---------- view mode switching ----------
let curView = 'overview';
function applyViewMode(v, instant = false) {
  curView = v;
  setShadowFrustum(v === 'explode' ? SR_EXPLODE : SR_TIGHT);
  document.querySelectorAll('[data-view]').forEach(x => x.classList.toggle('on', x.dataset.view === v));
  if (MULTI) {
    const idx = ORDER.indexOf(v);
    const minSlab = Math.min(...ORDER.map(k => data.levels[k].slab0 ?? data.levels[k].floor));
    const liftBase = Math.max(0, -minSlab + 0.25); // lift B2/B1 cleanly above ground plane during explode!
    const isSub = idx >= 0 && data.levels[v].floor < -0.1;
    const solid = isSub || v === 'explode';                 // explode / basement cut: plain ground, no court openings
    site.closed.visible = !solid; site.pit.visible = solid;
    // basement cut: drop the solid ground below the lowest slab so voids / double-height spaces read through
    site.pit.position.y = isSub ? (minSlab - 0.05) - (data.site?.groundY ?? -0.15) : 0;
    site.common.visible = !isSub;
    site.veg.visible = !isSub;
    for (const m of siteRetaining) m.visible = v !== 'explode';
    ORDER.forEach((f, i) => {
      const fl = floors[f];
      const wasHidden = fl.a.floor < 0.08;
      let targetOffset = 0, targetRoofLift = 0, delay = 0, dur = 1.35;
      let nextT;
      if (v === 'explode') {
        targetOffset = liftBase + i * 3.8;
        targetRoofLift = 2.0;
        delay = i * 0.04;
        dur = 1.05;
        nextT = { floor: 1, roof: 0, cap: 1 };
      } else if (idx >= 0) {
        if (i > idx) {
          // Upper floors glide cleanly upward while feathering softly out of sight
          targetOffset = 2.0 + (i - idx - 1) * 0.7;
          targetRoofLift = 1.8;
          delay = (ORDER.length - 1 - i) * 0.045;
          dur = 0.92;
        } else {
          targetOffset = 0;
          targetRoofLift = 1.8;
          if (!instant && wasHidden) fl.offset = Math.max(fl.offset, 1.8 + (idx - i) * 0.45);
          delay = wasHidden ? i * 0.05 : 0;
          dur = 0.92;
        }
        nextT = { floor: i <= idx ? 1 : 0, roof: 0, cap: i === idx ? 1 : 0 };
      } else {
        targetOffset = 0;
        targetRoofLift = v === 'top' ? 1.8 : 0;
        if (!instant && wasHidden) fl.offset = Math.max(fl.offset, 1.8 + i * 0.4);
        delay = wasHidden ? i * 0.045 : 0;
        dur = 0.98;
        nextT = { floor: 1, roof: v === 'top' ? 0 : 1, cap: v === 'top' ? 1 : 0 };
      }
      const changed = (
        Math.abs(fl.offset - targetOffset) > 0.005 ||
        Math.abs(fl.roofLift - targetRoofLift) > 0.005 ||
        Math.abs(fl.a.floor - nextT.floor) > 0.005 ||
        Math.abs(fl.a.roof - nextT.roof) > 0.005 ||
        Math.abs(fl.a.cap - nextT.cap) > 0.005
      );
      fl.startOffset = fl.offset;
      fl.targetOffset = targetOffset;
      fl.startRoofLift = fl.roofLift;
      fl.targetRoofLift = targetRoofLift;
      fl.s = { ...fl.a };
      fl.t = nextT;
      fl.tr = { t: (instant || !changed) ? 1 : 0, dur, delay: instant ? 0 : delay };
      if (instant) {
        fl.offset = fl.targetOffset;
        fl.roofLift = fl.targetRoofLift;
        fl.group.position.y = fl.offset;
        fl.roof.position.y = fl.offset + fl.roofLift;
        fl.U.uNLFloor.value = fl.nlFloor0 + fl.offset;
        fl.U.uNLCeil.value = fl.nlCeil0 + fl.offset;
        fl.a = { ...fl.t };
        applyFloorAlpha(fl);
      }
    });
    if (instant) syncSite();
  }
  // Show complete 3D stair flights in cut views (so upper flights such as 1F->2F east run at Fig 4 read clearly in 3D!)
  if (MULTI) ORDER.forEach((f) => { floors[f].group.traverse(o => { if (o.name === 'stair-upper') o.visible = true; }); });
  // Auto-track elevator to the active floor when switching floor views
  if (comps.hasLift && ORDER.includes(v)) {
    comps.setLiftFloor(v, instant);
    syncCompButtons();
  }
  const camTarget = (instant && Q.has('cam') && Q.has('view')) ? VIEWS.custom : (VIEWS[v] || VIEWS.overview);   // ?view=…&cam=… close-ups
  if (instant) { place(camTarget); markShadows(); } else fly(camTarget, 1.15);
  needs = true;
}

// ---------- day / night look ----------
const LOOK = {
  day: { sunAz: 146, sunEl: 44, sun: C('#fffefc'), sunI: 3.0, zen: C('#cfd5df'), hor: C('#dde1e8'), gnd: C('#c2c7d0'), envK: 0.85, bg: C('#d8dce3'), exp: 0.96, edge: C('#4d566b') },
  night: { sunAz: 142, sunEl: 54, sun: C('#ffeedb'), sunI: 1.05, zen: C('#3f4759'), hor: C('#363c48'), gnd: C('#2c3038'), envK: 1.08, bg: C('#363a43'), exp: 1.02, edge: C('#9aa4b8') },
};
let night = 0, look = 0, lookT = 0, lookFrom = 0, lookStart = 0;
let sceneIdx = 0, curScene = SCENES[0], curKelvin = DEFAULT_KELVIN;
let lightTr = null; // smooth progressive bloom/crossfade when switching scenes or Kelvins
const allBakes = ORDER.map(f => floors[f].bake);
const allGlassMats = [...ORDER.map(f => floors[f].M.glass), siteM.glass];

function syncLookButtons() {
  document.querySelectorAll('[data-look]').forEach(btn => btn.classList.toggle('on', +btn.dataset.look === lookT));
}
function applyLighting(scObj = curScene, kVal = curKelvin, nVal = night) {
  const lightCol = applyScene(scObj, allBakes, allGlassMats, nVal, kVal);
  // In 就寝 (rest) mode, dim elevator cab & moonlight key so non-bedroom rooms stay clearly dark while lit bedrooms shine!
  const cabMul = Math.max(0.08, scObj.rooms?.public ?? 1);
  comps.setNight(nVal * cabMul, lightCol);
  if (look > 0.01) {
    const nightKey = lightCol.clone().lerp(C('#ffffff'), 0.25);
    sun.color.copy(LOOK.day.sun).lerp(nightKey, look);
    const sMul = scObj.sunMul ?? 1;
    sun.intensity = LOOK.day.sunI + (LOOK.night.sunI * sMul - LOOK.day.sunI) * look;
    sun.shadow.intensity = 0.85 + 0.11 * look;
  } else {
    sun.shadow.intensity = 0.85;
  }
}
function applyLook(k) {
  const a = LOOK.day, b = LOOK.night, L = (x, y) => x + (y - x) * k, CL = (x, y) => x.clone().lerp(y, k);
  const az = DEG(L(a.sunAz, b.sunAz)), el = DEG(L(a.sunEl, b.sunEl));
  sun.position.copy(SUN_TGT).add(new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)).multiplyScalar(65));
  sun.target.position.copy(SUN_TGT);
  sun.color.copy(CL(a.sun, b.sun)); sun.intensity = L(a.sunI, b.sunI);
  const zenC = CL(a.zen, b.zen), horC = CL(a.hor, b.hor), gndC = CL(a.gnd, b.gnd), envI = L(a.envK, b.envK);
  if (CAN_HALF_FLOAT) {
    paintSky(sky, { zenith: zenC, horizon: horC, ground: gndC, k: envI });
    // On mobile, let hardware-guaranteed HemisphereLight carry primary diffuse sky bounce (never black even on quirky iOS/WeChat GPUs!)
    scene.environmentIntensity = IS_MOBILE ? envI * 0.45 : envI;
  }
  hemi.color.copy(horC).lerp(C('#ffffff'), k < 0.5 ? 0.18 * (1 - k) : 0);
  hemi.groundColor.copy(gndC);
  hemi.intensity = !CAN_HALF_FLOAT ? envI * 1.45 : (IS_MOBILE ? envI * 0.92 : 0);
  scene.background.copy(CL(a.bg, b.bg));
  siteM.ground.color.copy(CL(C('#d4d8df'), C('#585e6b')));
  siteM.ground.emissive.set('#3d414a');
  siteM.ground.emissiveIntensity = k * 0.42;
  const ec = CL(a.edge, b.edge);
  for (const em of allEdgeMats) em.color.copy(ec);
  for (const em of allEdgeSoftMats) em.color.copy(ec);
  renderer.toneMappingExposure = L(a.exp, b.exp);
  // Progressive halo bloom (光晕渐亮): dusk settles slightly first, then interior light halos rise smoothly!
  const glowU = k <= 0 ? 0 : k >= 1 ? 1 : Math.pow(Math.max(0, (k - 0.08) / 0.92), 1.45);
  night = glowU;
  applyLighting(curScene, curKelvin, night);
  markShadows();
  document.body.classList.toggle('night', k > 0.5);
  measure.setNight(k > 0.5);
  syncLookButtons();
  needs = true;
}
function setLook(n, instant = false) {
  lookT = n ? 1 : 0;
  if (instant) { look = lookT; lightTr = null; applyLook(look); return; }
  lookFrom = look; lookStart = performance.now();
  syncLookButtons();
}
function stepLook() {
  let moving = false;
  if (Math.abs(look - lookT) >= 0.001) {
    // 1.75s cinematic progressive bloom when entering Night mode; 1.1s crisp rise back to Day
    const dur = lookT > lookFrom ? 1750 : 1100;
    const t = Math.min(1, (performance.now() - lookStart) / dur);
    const e = t * t * (3 - 2 * t);
    look = lookFrom + (lookT - lookFrom) * e;
    if (t >= 1) look = lookT;
    applyLook(look);
    moving = t < 1;
  } else {
    look = lookT;
  }
  if (lightTr) {
    const t = Math.min(1, (performance.now() - lightTr.t0) / lightTr.dur);
    const e = t * t * (3 - 2 * t);
    const scBlend = lerpScene(lightTr.fromSc, lightTr.toSc, e);
    const kBlend = lightTr.fromK + (lightTr.toK - lightTr.fromK) * e;
    const nMul = lightTr.bloom ? (0.45 + 0.55 * e) : 1;
    applyLighting(scBlend, kBlend, night * nMul);
    needs = true;
    if (t >= 1) { lightTr = null; applyLighting(curScene, curKelvin, night); }
    else moving = true;
  }
  return moving;
}
function setScene(i, instant = false) {
  const prevSc = curScene;
  sceneIdx = (i + SCENES.length) % SCENES.length;
  curScene = SCENES[sceneIdx];
  document.querySelectorAll('[data-scene]').forEach(b => b.classList.toggle('on', +b.dataset.scene === sceneIdx));
  if (instant || SHOT || night < 0.05) { lightTr = null; applyLighting(); }
  else { lightTr = { fromSc: prevSc, toSc: curScene, fromK: curKelvin, toK: curKelvin, t0: performance.now(), dur: 780, bloom: true }; }
  needs = true;
}
function setKelvin(k, instant = false) {
  const num = Number(k);
  if (!Number.isFinite(num) || num < 1500) return;
  const prevK = curKelvin;
  curKelvin = num;
  document.querySelectorAll('[data-kelvin]').forEach(b => b.classList.toggle('on', +b.dataset.kelvin === curKelvin));
  if (instant || SHOT || night < 0.05) { lightTr = null; applyLighting(); }
  else { lightTr = { fromSc: curScene, toSc: curScene, fromK: prevK, toK: curKelvin, t0: performance.now(), dur: 620, bloom: false }; }
  needs = true;
}

$('#scenes').innerHTML =
  `<div class="sc-grp">` +
  SCENES.map((sc, i) => `<button data-scene="${i}"${i === 0 ? ' class="on"' : ''}>${sc.name}</button>`).join('') +
  `</div><span class="sep"></span><div class="sc-grp sc-kelvin"><span class="sc-lbl">色温</span>` +
  KELVINS.map(kv => `<button data-kelvin="${kv.k}"${kv.k === curKelvin ? ' class="on"' : ''}><i style="background:${kv.dot}"></i>${kv.label}</button>`).join('') +
  `</div>`;
$('#scenes').querySelectorAll('button[data-scene]').forEach(b => b.addEventListener('click', () => {
  setScene(+b.dataset.scene);
  if (lookT < 0.5) setLook(1);
}));
$('#scenes').querySelectorAll('button[data-kelvin]').forEach(b => b.addEventListener('click', () => {
  setKelvin(+b.dataset.kelvin);
  if (lookT < 0.5) setLook(1);
}));

// ---------- UI & keyboard ----------
let needs = true, idleUntil = 0;
const liftWrap = $('#liftWrap');
const liftMenu = $('#liftMenu');
if (liftMenu && comps.hasLift) {
  liftMenu.innerHTML = `<div class="lm-hd">选择楼层</div>` + [...ORDER].reverse().map(f => `<button data-lift="${f}">${f}</button>`).join('');
  liftMenu.querySelectorAll('button[data-lift]').forEach(btn => btn.addEventListener('click', e => {
    e.stopPropagation();
    comps.setLiftFloor(btn.dataset.lift);
    liftWrap?.classList.remove('open');
    syncCompButtons();
    needs = true;
  }));
} else if (liftWrap && !comps.hasLift) {
  liftWrap.style.display = 'none';
}
function syncCompButtons() {
  if ($('#cDoor')) { const o = comps.doorsOpen > 0.5; $('#cDoor').textContent = '门 · ' + (o ? '开' : '关'); $('#cDoor').classList.toggle('on', o); }
  if ($('#cCur')) { const o = comps.curtainsOpen > 0.5; $('#cCur').textContent = '窗帘 · ' + (o ? '开' : '关'); $('#cCur').classList.toggle('on', o); }
  if ($('#cLift') && comps.hasLift) {
    const curF = comps.liftFloor;
    $('#cLift').textContent = '电梯 · ' + curF;
    liftMenu?.querySelectorAll('button[data-lift]').forEach(b => b.classList.toggle('on', b.dataset.lift === curF));
  }
}
$('#cDoor')?.addEventListener('click', () => { comps.setDoors(comps.doorsOpen > 0.5 ? 0 : 1); syncCompButtons(); needs = true; });
$('#cCur')?.addEventListener('click', () => { comps.setCurtains(comps.curtainsOpen > 0.5 ? 0 : 1); syncCompButtons(); needs = true; });
$('#cLift')?.addEventListener('click', e => {
  e.stopPropagation();
  if (!comps.hasLift) return;
  liftWrap?.classList.toggle('open');
  syncCompButtons();
});
document.addEventListener('click', e => {
  if (liftWrap?.classList.contains('open') && !liftWrap.contains(e.target)) liftWrap.classList.remove('open');
});
$('#lbl')?.addEventListener('click', () => { showLabels = !showLabels; $('#lbl').classList.toggle('on', showLabels); placeLabels(); needs = true; });
$('#cMeas')?.addEventListener('click', () => measure.toggle());
document.querySelectorAll('[data-look]').forEach(b => b.addEventListener('click', () => setLook(+b.dataset.look)));
document.querySelectorAll('[data-view]').forEach(b => b.addEventListener('click', () => applyViewMode(b.dataset.view)));

addEventListener('keydown', e => {
  if (e.target.tagName === 'INPUT') return;
  const k = e.key.toLowerCase();
  if (k === 'escape') { if (measure.cancelOrExit()) return; liftWrap?.classList.remove('open'); return; }
  if (k === 'm') { measure.toggle(); return; }
  if (k === ' ') { e.preventDefault(); setLook(lookT > 0.5 ? 0 : 1); }
  else if (k === 'l') { setScene(sceneIdx + 1); if (lookT < 0.5) setLook(1); }
  else if (k === 'k') {
    const ki = KELVINS.findIndex(x => x.k === curKelvin);
    setKelvin(KELVINS[(ki + 1) % KELVINS.length].k);
    if (lookT < 0.5) setLook(1);
  }
  else if (k === 'b') { showLabels = !showLabels; $('#lbl')?.classList.toggle('on', showLabels); placeLabels(); }
  else if (k === 'd' && comps.doors.length) { comps.setDoors(comps.doorsOpen > 0.5 ? 0 : 1); syncCompButtons(); needs = true; }
  else if (k === 'c' && comps.curtains.length) { comps.setCurtains(comps.curtainsOpen > 0.5 ? 0 : 1); syncCompButtons(); needs = true; }
  else if (k === 'v' && comps.hasLift) { comps.cycleLift(); syncCompButtons(); needs = true; }
  else if (k === 'h') document.body.classList.toggle('clean');
  else if (k === '0') applyViewMode('overview');
  else if (k === 't') applyViewMode('top');
  else if (k === 'e' && MULTI) applyViewMode('explode');
  else if (MULTI && k >= '1' && k <= String(ORDER.length)) applyViewMode(ORDER[+k - 1]);
});

controls.addEventListener('change', () => { needs = true; idleUntil = performance.now() + 800; });

// ---------- boot ----------
const initView = Q.get('view') || (Q.has('cam') ? 'custom' : 'overview');
applyViewMode(initView, true);
if (Q.has('lift') && comps.hasLift) comps.setLiftFloor(Q.get('lift'), true);
const qLook = Q.get('look');
const startNight = qLook === '1' || qLook === 'night';
setLook(startNight ? 1 : 0, true);
const qScene = Q.get('scene');
if (qScene) {
  const idx = SCENES.findIndex(s => s.id === qScene);
  setScene(idx >= 0 ? idx : (+qScene || 0));
}
const qKelvin = Q.get('kelvin');
if (qKelvin) setKelvin(+qKelvin);
comps.setDoors(Q.get('doors') === '1' ? 1 : 0, true);
comps.setCurtains(Q.has('curtains') ? +Q.get('curtains') : 0.85, true);
syncCompButtons();
if (Q.get('labels') === '0') { showLabels = false; $('#lbl')?.classList.remove('on'); }
if (composer) {
  composer.setSize(innerWidth, innerHeight);
  gtao.setSize(Math.round(innerWidth * GTAO_SCALE), Math.round(innerHeight * GTAO_SCALE));
}
controls.update();
// Fast single-pass GPU shader & PSO pre-warm (cuts boot shader compile time while keeping first-click 分层 / 切层 at locked 60.0 FPS!)
{
  const prevVis = [];
  const showTmp = o => { if (o && !o.visible) { prevVis.push(o); o.visible = true; } };
  for (const f of ORDER) { showTmp(floors[f].group); showTmp(floors[f].roof); showTmp(floors[f].cap); }
  showTmp(site.pit); showTmp(site.closed);
  if (composer) {
    composer.setSize(256, 144);
    gtao.enabled = false;
    renderer.compile(scene, camera);
    composer.render();
  } else {
    renderer.compile(scene, camera);
    renderer.render(scene, camera);
  }
  for (const o of prevVis) o.visible = false;
  __mk('compileWarm');
  // Restore full native resolution & render the true settled overview frame cleanly behind #veil!
  if (composer) {
    composer.setSize(innerWidth, innerHeight);
    gtao.setSize(Math.round(innerWidth * GTAO_SCALE), Math.round(innerHeight * GTAO_SCALE));
    gtao.enabled = !SHOT && !Q.has('noao');
  }
  renderer.shadowMap.needsUpdate = true;
  drawFrame();
  __mk('first4kRender');
  shadowDirty = 0;
  needs = false;
}

// Update compass needle
const needle = $('#needle');
function updateCompass() {
  if (!needle) return;
  const az = Math.atan2(camera.position.x - controls.target.x, camera.position.z - controls.target.z);
  needle.style.transform = `rotate(${(-THREE.MathUtils.radToDeg(az)).toFixed(1)}deg)`;
}

function stepFloors(dt) {
  let moving = false;
  for (const f of ORDER) {
    const fl = floors[f];
    if (fl.tr.t >= 1) continue;
    moving = true;
    if (fl.tr.delay > 0) {
      fl.tr.delay = Math.max(0, fl.tr.delay - dt);
      continue;
    }
    fl.tr.t = Math.min(1, fl.tr.t + dt / Math.max(0.25, fl.tr.dur));
    const u = fl.tr.t;
    const ePos = smoother01(u);
    fl.offset = fl.startOffset + (fl.targetOffset - fl.startOffset) * ePos;
    fl.roofLift = fl.startRoofLift + (fl.targetRoofLift - fl.startRoofLift) * ePos;
    fl.group.position.y = fl.offset;
    fl.roof.position.y = fl.offset + fl.roofLift;
    fl.U.uNLFloor.value = fl.nlFloor0 + fl.offset;
    fl.U.uNLCeil.value = fl.nlCeil0 + fl.offset;
    for (const k of ['floor', 'roof', 'cap']) {
      const a0 = fl.s[k], a1 = fl.t[k];
      if (a0 === a1) { fl.a[k] = a1; continue; }
      // Perceptually feathered fade-out (soft immediate mist dissolve) vs velvety fade-in!
      const eA = a1 < a0
        ? (1 - Math.pow(1 - smoother01(u), 1.65))
        : (k === 'cap' ? smoother01(Math.max(0, (u - 0.22) / 0.78)) : Math.pow(smoother01(u), 0.85));
      fl.a[k] = a0 + (a1 - a0) * eA;
    }
    applyFloorAlpha(fl);
  }
  syncSite();
  if (moving) comps.place();
  return moving;
}

let wasFloorsMoving = false, wasCompsMoving = false;
let aoBlend = 1; // smoothly pauses heavy double-render GTAO during active floor/explode motion, then blooms back in 0.35s on settle!
function renderOnce(dt = 1 / 60) {
  let moving = stepLook();
  const rigMoving = stepRig(dt);
  if (rigMoving) moving = true;
  // Never re-bake shadows during active motion: keep 60fps liquid smooth and refresh shadows ONCE cleanly on settle!
  const fMoving = stepFloors(dt);
  if (fMoving) moving = true;
  else if (wasFloorsMoving) shadowDirty = Math.max(shadowDirty, 1);
  wasFloorsMoving = fMoving;
  const cMoving = comps.step(dt);
  if (cMoving) moving = true;
  else if (wasCompsMoving) shadowDirty = Math.max(shadowDirty, 1);
  wasCompsMoving = cMoving;
  if (controls.update()) moving = true;
  // Dynamic motion fast-path: skip expensive second full-scene GTAO geometry pass while floors/camera glide
  // (or on the single settle frame baking shadowMap), then bloom GTAO softly back (0 -> 1 in 0.38s) with zero pop!
  if (gtao && !SHOT && !Q.has('noao')) {
    const fast = fMoving || rigMoving || shadowDirty > 0;
    if (fast) {
      if (fMoving || rigMoving) aoBlend = 0;
      gtao.enabled = false;
      if (shadowDirty > 0) moving = true;
    } else if (aoBlend < 1) {
      aoBlend = Math.min(1, aoBlend + dt / 0.38);
      gtao.enabled = true;
      gtao.blendIntensity = AO_STRENGTH * aoBlend * aoBlend * (3 - 2 * aoBlend);
      moving = true;
    } else {
      gtao.enabled = true;
      gtao.blendIntensity = AO_STRENGTH;
    }
  }
  if (shadowDirty > 0) { renderer.shadowMap.needsUpdate = true; shadowDirty--; needs = true; }
  if (moving) { needs = true; idleUntil = performance.now() + 260; }
  if (needs || performance.now() < idleUntil) {
    drawFrame();
    placeLabels();
    measure.placeLabels();
    updateCompass();
    needs = false;
  }
}

window.__w = {
  settle() {
    rig.on = false; controls.enabled = true;
    applyViewMode(curView, true);
    applyLook(lookT);
    comps.setDoors(comps.doorsOpen, true);
    comps.setCurtains(comps.curtainsOpen, true);
    markShadows(); needs = true;
  },
  kick() { markShadows(); needs = true; },
  frame: renderOnce,
  setView: (v, inst = true) => applyViewMode(v, inst),
  setLook: (n, inst = true) => setLook(n, inst),
  setScene,
  setKelvin,
  measure,
  counts: () => comps.counts(),
};
document.body.classList.add('ready');
window.__ready = true;
const fiEnterBtn = $('#fiEnter');
if (fiEnterBtn) fiEnterBtn.innerHTML = '进入白模空间 <em>ENTER</em>';

// ---------- romantic French line-art intro curtain choreography ----------
const veil = $('#veil');
const HOLD_INTRO = Q.has('intro');
let introClosed = false;
function dismissIntro(withSweep = true) {
  if (introClosed) return;
  introClosed = true;
  veil?.classList.add('dismiss');
  if (withSweep && !SHOT && !Q.has('view') && !Q.has('cam')) {
    const hero = VIEWS.overview;
    place({ tgt: hero.tgt, h: hero.h * 1.18, az: hero.az - 14, el: hero.el + 7 });
    fly(hero, 1.65);
    needs = true;
  }
}
if (SHOT && !HOLD_INTRO) {
  dismissIntro(false);
} else if (HOLD_INTRO) {
  document.body.classList.add('intro-play');
} else if (veil) {
  // Drive smooth percentage bar to 100%; once 100% displays, index.html fires body.intro-play for 100% locked 60 FPS villa reveal!
  if (window.__setLoadTarget) window.__setLoadTarget(100);
  else requestAnimationFrame(() => requestAnimationFrame(() => document.body.classList.add('intro-play')));
  fiEnterBtn?.addEventListener('click', e => { e.stopPropagation(); dismissIntro(true); });
  veil.addEventListener('click', () => { if (document.body.classList.contains('intro-play')) dismissIntro(true); });
  addEventListener('keydown', e => {
    if (!introClosed && document.body.classList.contains('intro-play') && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); dismissIntro(true); }
  });
}

let lastWasPortrait = innerWidth < innerHeight;
addEventListener('resize', () => {
  camera.aspect = innerWidth / Math.max(1, innerHeight); camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
  if (composer) {
    composer.setSize(innerWidth, innerHeight);
    gtao.setSize(Math.round(innerWidth * GTAO_SCALE), Math.round(innerHeight * GTAO_SCALE));
  }
  const nowPortrait = innerWidth < innerHeight;
  if (nowPortrait !== lastWasPortrait) {
    lastWasPortrait = nowPortrait;
    if (!rig.on) place(VIEWS[curView] || VIEWS.overview);
  }
  needs = true;
});

let last = performance.now();
function loop(now) {
  requestAnimationFrame(loop);
  renderOnce(Math.min(0.05, (now - last) / 1000));
  last = now;
}
requestAnimationFrame(loop);
}
// Give Act 1 typography & percentage bar 180 ms of clean main-thread breathing room on normal open before starting 3D build!
if (SHOT) boot().catch(err => console.error('White-model boot failed:', err));
else setTimeout(() => boot().catch(err => console.error('White-model boot failed:', err)), 180);
