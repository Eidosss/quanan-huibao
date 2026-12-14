// Movable architectural components (data/white.json -> floors[f].doors / curtains / glassPartitions / headers, optional data.lift):
//   doors    : swing, double (pair of swing leaves), slide (bypass / multi-panel / overhead garage), pocket
//   curtains : pleated double layer — translucent sheer (window side) + warm-neutral blackout (room side)
//   glass    : frameless shower / WC partitions, 1.2 cm clear glass on slender 3 cm trims
//   headers  : solid white lintels with unbroken Klein-blue halftone section-cut caps
//   lift     : optional multi-storey elevator cab + landing doors (only built when data.lift is present)
import * as THREE from 'three';
import { box, bar, merge } from '../geo.js';

const easeIO = t => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
const smooth = t => t * t * (3 - 2 * t);
const clamp01 = v => Math.max(0, Math.min(1, v));

function mk(geo, mat, { cast = true, recv = true, name = 'comp', edge = null, comp = null } = {}) {
  if (!geo) return null;
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = cast; m.receiveShadow = recv; m.name = name;
  if (edge) m.userData.edge = edge;
  if (comp) m.userData.comp = comp;
  return m;
}

function leaf(L, h, M, kind, comp, { thick = 0.045, frameless = false, panels = 0, handleAt = 'end', frenchEntry = false, isDaughter = false } = {}) {
  const g = new THREE.Group();
  const hx = handleAt === 'end' ? Math.max(0.08, L - 0.085) : Math.min(L - 0.08, 0.085);
  if (kind === 'glass') {
    const fz = 0.017, r = frameless ? 0.022 : 0.04, s = frameless ? 0 : 0.035;
    g.add(mk(box(s + 0.002, r, -0.006, L - s - 0.002, h - r, 0.006), M.glass, { cast: false, recv: false, name: 'glass', edge: 'hard', comp }));
    const fr = [box(0, 0, -fz, L, r, fz), box(0, h - r, -fz, L, h, fz)];
    if (!frameless) fr.push(box(0, r, -fz, s, h - r, fz), box(L - s, r, -fz, L, h - r, fz));
    // French classical horizontal muntin bars on tall glass doors (法式格子玻璃门分格线条)
    if (!frameless && h >= 2.30 && L >= 0.48) {
      const m1 = h * 0.36, m2 = h * 0.68;
      fr.push(box(s, m1 - 0.012, -0.012, L - s, m1 + 0.012, 0.012));
      fr.push(box(s, m2 - 0.012, -0.012, L - s, m2 + 0.012, 0.012));
    }
    fr.push(box(hx - 0.011, 0.86, -0.052, hx + 0.011, 1.46, 0.052));
    g.add(mk(merge(fr), M.frame, { name: 'frames', edge: 'soft', comp }));
  } else if (panels) {
    const t = thick, parts = [box(0.02, 0.03, -t / 2 + 0.012, L - 0.02, h - 0.03, t / 2 - 0.012)];
    for (let i = 0; i < panels; i++) parts.push(box(0, i * h / panels + 0.012, -t / 2, L, (i + 1) * h / panels - 0.012, t / 2));
    g.add(mk(merge(parts), M.door, { name: 'door', edge: 'soft', comp }));
  } else if (frenchEntry) {
    // Luxury French Villa Mother-Daughter Armored Entry Door (法式别墅装甲子母门: multi-stepped boiserie panels + long pull bar)
    const t = 0.064, parts = [box(0.004, 0.008, -t / 2, L - 0.004, h, t / 2)];
    const ins = Math.min(0.11, L * 0.18), mw = 0.028, rel = 0.012;
    const addSteppedPanel = (x0, x1, y0, y1) => {
      if (x1 - x0 < 0.10 || y1 - y0 < 0.14) return;
      for (const sd of [-1, 1]) {
        const z0 = sd > 0 ? t / 2 : -t / 2 - rel, z1 = sd > 0 ? t / 2 + rel : -t / 2;
        parts.push(
          box(x0, y0, z0, x1, y0 + mw, z1), box(x0, y1 - mw, z0, x1, y1, z1),
          box(x0, y0 + mw, z0, x0 + mw, y1 - mw, z1), box(x1 - mw, y0 + mw, z0, x1, y1 - mw, z1),
        );
        // Inner raised beveled boiserie plaque
        const ix0 = x0 + mw + 0.022, ix1 = x1 - mw - 0.022, iy0 = y0 + mw + 0.022, iy1 = y1 - mw - 0.022;
        if (ix1 > ix0 + 0.04 && iy1 > iy0 + 0.06) {
          const rz0 = sd > 0 ? t / 2 : -t / 2 - 0.007, rz1 = sd > 0 ? t / 2 + 0.007 : -t / 2;
          parts.push(box(ix0, iy0, rz0, ix1, iy1, rz1));
        }
      }
    };
    // Harmonized upper tall panel + lower wainscoting panel (aligned identically across mother & daughter leaves!)
    const midSplit = Math.min(0.92, h * 0.36);
    addSteppedPanel(ins, L - ins, midSplit + 0.10, h - 0.16);
    addSteppedPanel(ins, L - ins, 0.18, midSplit - 0.04);
    g.add(mk(merge(parts), M.door, { name: 'door', edge: 'soft', comp }));
    // Grand vertical pull bar handle on the main mother leaf (daughter leaf stays clean with flush astragal trim)
    if (!isDaughter) {
      const hBar = [
        box(hx - 0.012, 0.78, -t / 2 - 0.055, hx + 0.012, 1.56, -t / 2 - 0.032),
        box(hx - 0.012, 0.78, t / 2 + 0.032, hx + 0.012, 1.56, t / 2 + 0.055),
        box(hx - 0.01, 0.86, -t / 2 - 0.035, hx + 0.01, 0.89, t / 2 + 0.035),
        box(hx - 0.01, 1.46, -t / 2 - 0.035, hx + 0.01, 1.49, t / 2 + 0.035),
      ];
      g.add(mk(merge(hBar), M.frame, { name: 'frames', comp }));
    }
  } else {
    // French classical 2-panel Boiserie door (法式双框线条门)
    const parts = [box(0.003, 0.008, -thick / 2, L - 0.003, h, thick / 2)];
    if (L >= 0.55 && h >= 1.95) {
      const ins = Math.min(0.11, L * 0.14), mw = 0.026, rel = 0.009;
      const addRectFrame = (x0, x1, y0, y1) => {
        for (const sd of [-1, 1]) {
          const z0 = sd > 0 ? thick / 2 : -thick / 2 - rel;
          const z1 = sd > 0 ? thick / 2 + rel : -thick / 2;
          parts.push(
            box(x0, y0, z0, x1, y0 + mw, z1),
            box(x0, y1 - mw, z0, x1, y1, z1),
            box(x0, y0 + mw, z0, x0 + mw, y1 - mw, z1),
            box(x1 - mw, y0 + mw, z0, x1, y1 - mw, z1),
          );
        }
      };
      addRectFrame(ins, L - ins, 0.94, h - 0.15);   // tall upper French picture-frame molding
      addRectFrame(ins, L - ins, 0.17, 0.78);       // lower wainscoting panel molding
    }
    g.add(mk(merge(parts), M.door, { name: 'door', edge: 'soft', comp }));
    g.add(mk(box(hx - 0.01, 0.88, -thick / 2 - 0.034, hx + 0.01, 1.24, thick / 2 + 0.034), M.frame, { name: 'frames', comp }));
  }
  return g;
}

// Build French Classical molded door casing / architrave surround (法式立体门套: strictly 2 cm proud of host wall on both faces!)
function addFrenchDoorCasing(pA, pB, yBase, h, wallT, M, parent, grand = false) {
  const dx = pB[0] - pA[0], dz = pB[1] - pA[1], L = Math.hypot(dx, dz);
  if (L < 0.35) return;
  const ux = dx / L, uz = dz / L, nx = -uz, nz = ux;
  const cw = grand ? 0.095 : 0.072;               // casing face width
  const rel = 0.020;                              // exact 2 cm proud relief on both faces of host wall
  const jt = 0.020;                               // inner jamb liner thickness
  const halfT = Math.min(0.36, Math.max(0.10, wallT)) / 2;
  const P = (s, off) => [pA[0] + ux * s + nx * off, pA[1] + uz * s + nz * off];
  const parts = [
    bar(P(0, 0), P(jt, 0), yBase, yBase + h, halfT * 2 + 0.004),
    bar(P(L - jt, 0), P(L, 0), yBase, yBase + h, halfT * 2 + 0.004),
    bar(P(0, 0), P(L, 0), yBase + h - jt, yBase + h + 0.004, halfT * 2 + 0.004),
  ];
  // Front & back French architrave trim strips protruding exactly 2 cm from the wall face
  for (const sd of [-1, 1]) {
    const off = sd * (halfT + rel / 2);
    parts.push(
      bar(P(-cw + jt, off), P(jt, off), yBase, yBase + h + cw, rel),
      bar(P(L - jt, off), P(L + cw - jt, off), yBase, yBase + h + cw, rel),
      bar(P(-cw + jt, off), P(L + cw - jt, off), yBase + h, yBase + h + cw, rel),
    );
    if (grand) {
      const off2 = sd * (halfT + rel + 0.004);
      parts.push(bar(P(-cw - 0.02, off2), P(L + cw + 0.02, off2), yBase + h + cw - 0.015, yBase + h + cw + 0.032, 0.010));
    }
  }
  parent.add(mk(merge(parts.filter(Boolean)), M.door || M.white, { name: 'door-casing', edge: 'soft' }));
}

function buildDoor(d, M, parent, floor, floorY = 0, wallT = 0.22, hostH = null) {
  const comp = { type: 'door', id: d.id, floor };
  const ctl = { id: d.id, floor, t: 0, target: 0, label: d.label };
  const yBase = d.y ?? floorY;
  const h = d.h ?? 2.25;
  const isFrenchEntry = d.style === 'frenchEntry';
  // Project door endpoints perpendicularly onto host wall centerline (from snapped wall header)
  // so every door leaf & 2 cm French door casing sits dead-center in its host wall with ZERO excess protrusion!
  const alignPt = p => {
    if (!hostH || !p) return p;
    const hdx = hostH.b[0] - hostH.a[0], hdz = hostH.b[1] - hostH.a[1], hL = Math.hypot(hdx, hdz);
    if (hL < 0.05) return p;
    const hux = hdx / hL, huz = hdz / hL, hnx = -huz, hnz = hux;
    const off = (p[0] - hostH.a[0]) * hnx + (p[1] - hostH.a[1]) * hnz;
    if (Math.abs(off) > 0.18) return p;
    return [p[0] - hnx * off, p[1] - hnz * off];
  };

  if (d.kind === 'swing') {
    const pH = alignPt(d.hinge), pJ = alignPt(d.jamb);
    const pivot = new THREE.Group(); pivot.name = 'door-' + d.id;
    pivot.position.set(pH[0], yBase, pH[1]);
    let w = d.width, aClosed = d.angleClosed, aOpen = d.angleOpen;
    if (pJ && (w === undefined || aClosed === undefined)) {
      const dx = pJ[0] - pH[0], dz = pJ[1] - pH[1];
      w = Math.hypot(dx, dz);
      aClosed = Math.atan2(dz, dx);
      aOpen = aClosed + THREE.MathUtils.degToRad(d.open ?? 95);
    }
    pivot.add(leaf(w, h, M, d.mat || 'white', comp, { frameless: d.mat === 'glass' && h < 2.3, frenchEntry: isFrenchEntry }));
    parent.add(pivot);
    if ((d.mat || 'white') !== 'glass' && pJ) addFrenchDoorCasing(pH, pJ, yBase, h, d.wallT ?? wallT, M, parent, isFrenchEntry);
    ctl.apply = e => { pivot.rotation.y = -(aClosed + (aOpen - aClosed) * e); };
  } else if (d.kind === 'double') {
    const pH = alignPt(d.hinge), pO = alignPt(d.other);
    const sp = d.split ?? 0.5; // 0.5 = equal double doors; 0.68 = mother-daughter entry door (子母门)!
    const mid = [pH[0] + (pO[0] - pH[0]) * sp, pH[1] + (pO[1] - pH[1]) * sp];
    const openRad = THREE.MathUtils.degToRad(d.open ?? 95);
    const pivots = [];
    for (const [hinge, sign, isDaughter] of [[pH, 1, false], [pO, -1, sp !== 0.5]]) {
      const dx = mid[0] - hinge[0], dz = mid[1] - hinge[1], w = Math.hypot(dx, dz);
      const aClosed = Math.atan2(dz, dx), aOpen = aClosed + sign * openRad;
      const pv = new THREE.Group(); pv.name = 'door-' + d.id;
      pv.position.set(hinge[0], yBase, hinge[1]);
      pv.add(leaf(w, h, M, d.mat || 'white', comp, { frenchEntry: isFrenchEntry, isDaughter }));
      parent.add(pv);
      pivots.push({ pv, aClosed, aOpen, isDaughter });
    }
    if ((d.mat || 'white') !== 'glass') addFrenchDoorCasing(pH, pO, yBase, h, d.wallT ?? wallT, M, parent, isFrenchEntry);
    // Mother-daughter door: main mother leaf swings full angle, narrow daughter leaf opens gently on full open
    ctl.apply = e => { for (const { pv, aClosed, aOpen, isDaughter } of pivots) pv.rotation.y = -(aClosed + (aOpen - aClosed) * (isDaughter ? e * 0.45 : e)); };
  } else {
    const pA = alignPt(d.from || d.a), pB = alignPt(d.to || d.b);
    const [x0, z0] = pA, [x1, z1] = pB;
    const L = Math.hypot(x1 - x0, z1 - z0);
    const u = [(x1 - x0) / L, (z1 - z0) / L], n = [-u[1], u[0]];
    const rot = -Math.atan2(u[1], u[0]);
    const dir = d.dir || u;
    const leavesN = d.leaves || d.panels || 2;
    const travel = d.travel ?? (L / leavesN) * 0.85;
    const groups = [];
    const make = (s0, len, off, moving, mult = 1) => {
      const G = new THREE.Group(); G.rotation.y = rot;
      const base = new THREE.Vector3(x0 + u[0] * s0 + n[0] * off, yBase, z0 + u[1] * s0 + n[1] * off);
      G.position.copy(base);
      const glass = (d.mat ?? 'glass') === 'glass';
      G.add(leaf(len, h, M, glass ? 'glass' : 'white', comp, {
        thick: d.thick || (glass ? 0.035 : 0.045),
        panels: d.up ? 5 : 0,
        handleAt: Math.sign(dir[0] * u[0] + dir[1] * u[1]) > 0 ? 'start' : 'end',
      }));
      parent.add(G); groups.push({ G, base, moving, mult });
    };
    if (leavesN >= 2 && !d.up) {
      // leaves translate by −dir and stack behind the fixed leaf at that end of the opening, so they never leave it
      const pw = L / leavesN, toEnd = dir[0] * u[0] + dir[1] * u[1] < 0, last = leavesN - 1;
      for (let i = 0; i < leavesN; i++) {
        const k = toEnd ? last - i : i;                       // k = steps away from the fixed leaf
        const off = (k % 2 ? 0.048 : 0);
        make(i * pw - (i > 0 ? 0.015 : 0), pw + 0.015, off, k > 0, k / Math.max(1, last));
      }
    } else {
      make(0, L, 0, true, 1);
    }
    ctl.apply = e => {
      for (const { G, base, moving, mult } of groups) {
        if (!moving) continue;
        if (d.up) G.position.set(base.x, base.y + travel * e, base.z);
        else G.position.set(base.x - dir[0] * travel * mult * e, base.y, base.z - dir[1] * travel * mult * e);
      }
    };
  }
  ctl.apply(0);
  return ctl;
}

const pleated = (n, h) => {
  const g = new THREE.PlaneGeometry(1, h, n * 6, 1);
  g.translate(0.5, h / 2, 0);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    p.setZ(i, 0.042 * Math.sin(x * n * Math.PI * 2) * (0.6 + 0.4 * Math.min(1, x * 6)));
  }
  g.deleteAttribute('uv'); g.computeVertexNormals();
  return g;
};

function buildCurtain(c, M, parent, floor, Lv) {
  const comp = { type: 'curtain', id: c.id, floor };
  const L0 = Math.hypot(c.b[0] - c.a[0], c.b[1] - c.a[1]);
  if (L0 < 0.1) return null;
  const ux = (c.b[0] - c.a[0]) / L0, uz = (c.b[1] - c.a[1]) / L0;
  const n = c.n || [-uz, ux];
  const y0 = c.y0 ?? Lv.floor;
  const y1 = Math.min(c.y1 ?? (Lv.ceil - 0.14), Lv.ceil - 0.14);
  const h = Math.max(0.4, y1 - y0 - 0.04);
  const half = L0 / 2 + 0.02, drapes = [], track = [];
  for (const [kind, off, mat] of [['sheer', -0.04, M.drapeS], ['heavy', 0.055, M.drapeH]]) {
    const geo = pleated(Math.max(4, Math.round(half / 0.19)), h);
    for (const end of [0, 1]) {
      const m = new THREE.Mesh(geo, mat); m.name = kind === 'sheer' ? 'drape-sheer' : 'drape';
      const [px, pz] = end ? c.b : c.a, dx = end ? -ux : ux, dz = end ? -uz : uz;
      m.position.set(px + n[0] * off, y0 + 0.02, pz + n[1] * off);
      m.rotation.y = -Math.atan2(dz, dx);
      m.castShadow = false; m.receiveShadow = true; m.userData.comp = comp;
      m.userData.half = half;
      m.userData.stack = Math.max(0.18, Math.min(0.42, half * (kind === 'heavy' ? 0.16 : 0.12)));
      parent.add(m); drapes.push(m);
    }
    track.push(bar(
      [c.a[0] + n[0] * off - ux * 0.04, c.a[1] + n[1] * off - uz * 0.04],
      [c.b[0] + n[0] * off + ux * 0.04, c.b[1] + n[1] * off + uz * 0.04],
      y1 - 0.035, y1 + 0.01, 0.022
    ));
  }
  parent.add(mk(merge(track), M.frame, { name: 'frames', cast: false, comp }));
  const ctl = { id: c.id, floor, t: 1, target: 1 };
  ctl.apply = e => { for (const m of drapes) m.scale.x = THREE.MathUtils.lerp(m.userData.half, m.userData.stack, e); };
  ctl.apply(1);
  return ctl;
}

function buildGlassPartitions(list, y0, M, parent) {
  if (!list || !list.length) return;
  const panes = [], trims = [], H = 2.35;
  for (const item of list) {
    const [x0, z0, x1, z1, hOpt] = Array.isArray(item) ? item : [item.a[0], item.a[1], item.b[0], item.b[1], item.h];
    const h = hOpt || H;
    const a = [x0, z0], b = [x1, z1], L = Math.hypot(x1 - x0, z1 - z0);
    if (L < 0.05) continue;
    const ux = (x1 - x0) / L * 0.014, uz = (z1 - z0) / L * 0.014;
    panes.push(bar(a, b, y0 + 0.03, y0 + h - 0.03, 0.012));
    trims.push(bar(a, b, y0, y0 + 0.03, 0.028), bar(a, b, y0 + h - 0.03, y0 + h, 0.028));
    for (const [px, pz] of [a, b]) trims.push(bar([px - ux, pz - uz], [px + ux, pz + uz], y0, y0 + h, 0.028));
  }
  parent.add(mk(merge(panes), M.glass, { cast: false, recv: false, name: 'glass', edge: 'hard' }));
  parent.add(mk(merge(trims), M.frame, { name: 'frames', edge: 'soft' }));
}

export function capQuads(quads, y) {
  const pos = [], nor = [], uv = [];
  for (const q of quads) {
    let [A, B, C, D] = q;
    if ((B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]) > 0) [B, D] = [D, B];
    for (const p of [A, B, C, A, C, D]) { pos.push(p[0], y, p[1]); nor.push(0, 1, 0); uv.push(p[0], -p[1]); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return g;
}

export function buildHeaders(list, M, parent, cap, defaultY1) {
  if (!list || !list.length) return 0;
  const parts = [], caps = [];
  let capY = defaultY1;
  for (const h of list) {
    const y0 = h.y0;
    const y1 = h.y1 ?? defaultY1;
    capY = y1;
    const dx = h.b[0] - h.a[0], dz = h.b[1] - h.a[1], L = Math.hypot(dx, dz) || 1;
    const ux = dx / L, uz = dz / L;
    // Slight 0.008 m overlap into exact grid-snapped flanking walls (zero gap, zero thickness step!)
    const ext = h.ext ?? 0.008;
    const ea = [h.a[0] - ux * ext, h.a[1] - uz * ext];
    const eb = [h.b[0] + ux * ext, h.b[1] + uz * ext];
    let n = h.n, s0, s1;
    if (h.n && h.s) {
      [s0, s1] = h.s;
    } else {
      n = [-uz, ux];
      const t = h.t || 0.20;
      s0 = -t / 2; s1 = t / 2;
    }
    const P = (p, s) => [p[0] + n[0] * s, p[1] + n[1] * s];
    parts.push(bar(P(ea, (s0 + s1) / 2), P(eb, (s0 + s1) / 2), y0, y1, Math.abs(s1 - s0)));
    caps.push([P(ea, s0), P(eb, s0), P(eb, s1), P(ea, s1)]);
  }
  // edge: null so headers merge 100% monolithically into walls with ZERO left/right vertical seam lines (Fig 8!)
  parent.add(mk(merge(parts), M.white, { name: 'wall-header', edge: null }));
  if (cap && caps.length) {
    const c = mk(capQuads(caps, capY + 0.0036), M.cut, { cast: false, name: 'cut' });
    c.renderOrder = 0;
    cap.add(c);
  }
  return list.length;
}

// ---------- luxury 3-sided panoramic glass villa home elevator (steel frame + East backpack rails + W/N/S panoramic glass!) ----------
function liftMaterials() {
  const frame = new THREE.MeshStandardMaterial({ color: '#c4bdb3', metalness: 0.48, roughness: 0.32, emissive: '#ffdfb8', emissiveIntensity: 0 });
  const shell = new THREE.MeshStandardMaterial({ color: '#e5ddd2', metalness: 0.34, roughness: 0.36, emissive: '#ffdfb8', emissiveIntensity: 0 });
  const glass = new THREE.MeshPhysicalMaterial({ color: '#dce6ec', transparent: true, opacity: 0.22, roughness: 0.04, metalness: 0.08, depthWrite: false, side: THREE.DoubleSide, emissive: '#ffdfb8', emissiveIntensity: 0 });
  const panel = new THREE.MeshStandardMaterial({ color: '#fff6ea', emissive: '#ffdfb8', emissiveIntensity: 0.62, roughness: 0.52, transparent: true, opacity: 0.88, side: THREE.DoubleSide, depthWrite: false });
  const inlay = new THREE.MeshStandardMaterial({ color: '#d4cabd', roughness: 0.42, emissive: '#ffdfb8', emissiveIntensity: 0 });
  const dark = new THREE.MeshStandardMaterial({ color: '#4c4742', metalness: 0.38, roughness: 0.26, emissive: '#ffdfb8', emissiveIntensity: 0 });
  for (const m of [frame, shell, glass, panel, inlay, dark]) { m.userData.base = m.opacity; m.userData.baseT = m.transparent; }
  return { frame, shell, glass, panel, inlay, dark };
}

function buildCab(LM) {
  const g = new THREE.Group(); g.name = 'lift-cab';
  // 3-sided panoramic glass villa cab (W/N/S crystal glass, solid decorative feature wall + COP + handrail on EAST backpack side!)
  const X0 = -0.66, X1 = 0.62, Z0 = -0.54, Z1 = 0.50, Hc = 2.26, opH = 2.06, opHalf = 0.32, comp = { type: 'lift' };
  const shell = [
    box(X0, -0.05, Z0, X1, 0.03, Z1),                                                         // floating stone/champagne cab floor platform
    box(X1 - 0.04, 0.03, Z0, X1, Hc, Z1),                                                     // EAST solid wall (against backpack guide rails & East masonry wall)
    // Low panoramic glass-clamp baseboard plinth around W/N/S
    box(X0, 0.03, Z0, X0 + 0.035, 0.09, Z1),                                                  // West plinth
    box(X0, 0.03, Z0, X1 - 0.04, 0.09, Z0 + 0.035),                                           // North plinth
    box(X0, 0.03, Z1 - 0.035, -opHalf, 0.09, Z1),                                             // South-west plinth
    box(opHalf, 0.03, Z1 - 0.035, X1 - 0.04, 0.09, Z1),                                       // South-east plinth
    // Slim top ceiling canopy cove frame
    box(X0, Hc - 0.055, Z0, X1, Hc, Z0 + 0.11), box(X0, Hc - 0.055, Z1 - 0.11, X1, Hc, Z1),
    box(X0, Hc - 0.055, Z0, X0 + 0.11, Hc, Z1), box(X1 - 0.11, Hc - 0.055, Z0, X1, Hc, Z1),
    box(-opHalf, opH, Z1 - 0.035, opHalf, Hc - 0.05, Z1),                                     // South front door header rail
    // Sleek brushed handrail mounted along East feature wall (y = 0.90 m) + standoffs
    box(X1 - 0.105, 0.89, Z0 + 0.12, X1 - 0.072, 0.922, Z1 - 0.12),
    box(X1 - 0.072, 0.898, Z0 + 0.20, X1 - 0.04, 0.914, Z0 + 0.225),
    box(X1 - 0.072, 0.898, Z1 - 0.225, X1 - 0.04, 0.914, Z1 - 0.20),
  ];
  g.add(mk(merge(shell), LM.shell, { name: 'lift', edge: 'soft', comp }));
  // Slim structural steel corner posts at NW & SW + vertical front glass jamb mullions
  g.add(mk(merge([
    box(X0, 0.03, Z0, X0 + 0.036, Hc, Z0 + 0.036),                                            // NW cab post
    box(X0, 0.03, Z1 - 0.036, X0 + 0.036, Hc, Z1),                                            // SW cab post
    box(-opHalf - 0.028, 0.03, Z1 - 0.032, -opHalf, opH, Z1),                                 // South-west door jamb
    box(opHalf, 0.03, Z1 - 0.032, opHalf + 0.028, opH, Z1),                                   // South-east door jamb
  ]), LM.frame, { name: 'lift', edge: 'soft', comp }));
  // East wall decorative fluted feature inlay + sleek vertical dark-crystal COP touch column
  const eastFlutes = [box(X1 - 0.054, 0.10, Z0 + 0.08, X1 - 0.04, Hc - 0.10, Z1 - 0.08)];
  for (let z = Z0 + 0.14; z <= Z1 - 0.36; z += 0.085) {
    eastFlutes.push(box(X1 - 0.062, 0.12, z, X1 - 0.052, Hc - 0.12, z + 0.024));
  }
  g.add(mk(merge(eastFlutes), LM.inlay, { name: 'lift-inlay', edge: 'soft', comp }));
  g.add(mk(box(X1 - 0.064, 0.88, Z1 - 0.28, X1 - 0.048, 1.56, Z1 - 0.10), LM.dark, { name: 'lift', edge: 'soft', comp }));
  // 3-SIDED PANORAMIC SAFETY GLASS (West wall, North wall, South sidelights!)
  g.add(mk(merge([
    box(X0 + 0.012, 0.09, Z0 + 0.036, X0 + 0.024, Hc - 0.055, Z1 - 0.036),                    // WEST panoramic glass
    box(X0 + 0.036, 0.09, Z0 + 0.012, X1 - 0.04, Hc - 0.055, Z0 + 0.024),                     // NORTH panoramic glass
    box(X0 + 0.036, 0.09, Z1 - 0.022, -opHalf - 0.028, Hc - 0.055, Z1 - 0.010),               // SOUTH-WEST glass sidelight
    box(opHalf + 0.028, 0.09, Z1 - 0.022, X1 - 0.04, Hc - 0.055, Z1 - 0.010),                 // SOUTH-EAST glass sidelight
  ]), LM.glass, { cast: false, recv: false, name: 'glass', edge: 'hard', comp }));
  // Warm backlit recessed luminous ceiling panel
  g.add(mk(box(X0 + 0.11, Hc - 0.038, Z0 + 0.11, X1 - 0.11, Hc - 0.02, Z1 - 0.11), LM.panel, { cast: false, recv: false, name: 'lift-panel', comp }));
  // Full-glass center-opening panoramic cab doors (slim metallic perimeter stiles + full clear glass leaves!)
  const doors = [-1, 1].map(s => {
    const G = new THREE.Group();
    const x0 = s < 0 ? -opHalf : 0.003, x1 = s < 0 ? -0.003 : opHalf, fw = 0.030;
    G.add(mk(merge([
      box(x0, 0.03, -0.011, x0 + fw, opH, 0.011),
      box(x1 - fw, 0.03, -0.011, x1, opH, 0.011),
      box(x0 + fw, 0.03, -0.011, x1 - fw, 0.085, 0.011),
      box(x0 + fw, opH - 0.045, -0.011, x1 - fw, opH, 0.011),
    ]), LM.frame, { name: 'lift', edge: 'soft', comp }));
    G.add(mk(box(x0 + fw, 0.085, -0.005, x1 - fw, opH - 0.045, 0.005), LM.glass, { cast: false, recv: false, name: 'glass', comp }));
    G.position.z = Z1 + 0.018; g.add(G); return { G, s };
  });
  return { g, doors };
}

function buildLanding(f, L, LM, M, parent, cap, opening) {
  // 3-sided panoramic glass steel shaft (ONLY existing CAD East wall is masonry — ZERO white walls / ZERO blue caps on W/N/S!)
  const y0 = L.floor, yc = L.ceil, comp = { type: 'lift' };
  const [ox0, oz0, ox1, oz1] = opening; // [-0.32, 0.58, 0.32, 0.68]
  const opH = 2.08;
  const sW = -0.78, sE = 0.74, sN = -0.66, sS = 0.66; // steel frame footprint inside 1.60 × 1.32 m shaft (East masonry wall starts at +0.80)
  const pR = 0.026; // 52×52 mm slender architectural steel corner columns
  const zDoor = sS - 0.042; // landing glass doors slide cleanly right inside the South glass sidelights!
  const steel = [
    // 4 slender full-height structural steel corner columns
    box(sW - pR, L.slab0, sN - pR, sW + pR, yc, sN + pR),                                     // NW column
    box(sW - pR, L.slab0, sS - pR, sW + pR, yc, sS + pR),                                     // SW column
    box(sE - pR, L.slab0, sN - pR, sE + pR, yc, sN + pR),                                     // NE column (flush against East masonry wall)
    box(sE - pR, L.slab0, sS - pR, sE + pR, yc, sS + pR),                                     // SE column (flush against East masonry wall)
    // Floor-slab structural tie ring wrapping W / N / S (conceals floor slab cutout cleanly)
    box(sW - pR, L.slab0, sN + pR, sW + pR, y0 + 0.015, sS - pR),                             // West slab ring
    box(sW + pR, L.slab0, sN - pR, sE - pR, y0 + 0.015, sN + pR),                             // North slab ring
    box(sW + pR, L.slab0, sS - pR, sE - pR, y0 + 0.008, sS + pR),                             // South slab ring / flush door sill
    // Door-head / mid-level architectural horizontal transom ring wrapping W / N / S
    box(sW - pR, y0 + opH, sN + pR, sW + pR, y0 + opH + 0.045, sS - pR),                      // West transom
    box(sW + pR, y0 + opH, sN - pR, sE - pR, y0 + opH + 0.045, sN + pR),                      // North transom
    box(sW + pR, y0 + opH, sS - pR, sE - pR, y0 + opH + 0.062, sS + pR),                      // South door track transom header
    // Top ceiling structural ring beam tying the 4 corner columns cleanly
    box(sW - pR, yc - 0.045, sN + pR, sW + pR, yc, sS - pR),                                  // West top beam
    box(sW + pR, yc - 0.045, sN - pR, sE - pR, yc, sN + pR),                                  // North top beam
    box(sW + pR, yc - 0.045, sS - pR, sE - pR, yc, sS + pR),                                  // South top beam
    // Slim vertical landing door jamb mullions on South face
    box(ox0 - 0.032, y0 + 0.008, sS - pR, ox0, y0 + opH, sS + pR),
    box(ox1, y0 + 0.008, sS - pR, ox1 + 0.032, y0 + opH, sS + pR),
    // Backpack twin guide rails + counterweight channel mounted ONLY on the EAST masonry wall (+X) so W/N/S stay 100% panoramic!
    box(0.665, L.slab0, -0.34, 0.705, yc, -0.29),
    box(0.665, L.slab0, 0.29, 0.705, yc, 0.34),
    box(0.705, L.slab0, -0.36, 0.765, yc, -0.33),
    box(0.705, L.slab0, 0.33, 0.765, yc, 0.36),
    box(0.705, y0 + 1.10, -0.34, 0.77, y0 + 1.15, 0.34),                                      // guide rail tie bracket
  ];
  parent.add(mk(merge(steel), LM.frame, { name: 'lift', edge: 'soft', comp }));
  // Flush metallic door threshold sill + miniature hall call button mounted neatly on SE corner column
  parent.add(mk(box(ox0, y0, zDoor - 0.03, ox1, y0 + 0.009, sS + pR + 0.006), LM.shell, { name: 'lift', cast: false, comp }));
  parent.add(mk(box(sE - 0.022, y0 + 1.02, sS + pR, sE + 0.022, y0 + 1.20, sS + pR + 0.012), LM.dark, { name: 'lift', cast: false, comp }));
  // Slim backlit floor-indicator bar centered on South transom
  parent.add(mk(box(-0.10, y0 + opH + 0.014, sS + pR, 0.10, y0 + opH + 0.048, sS + pR + 0.008), LM.panel, { cast: false, recv: false, name: 'lift-panel', comp }));
  // 3-SIDED FULL-HEIGHT TEMPERED LAMINATED PANORAMIC GLASS SHAFT ENCLOSURE (West, North, South sidelights + upper transoms!)
  const glassPanels = [
    // West panoramic glass (lower + upper transom)
    box(sW - 0.006, y0 + 0.015, sN + pR, sW + 0.006, y0 + opH, sS - pR),
    box(sW - 0.006, y0 + opH + 0.045, sN + pR, sW + 0.006, yc - 0.045, sS - pR),
    // North panoramic glass (lower + upper transom)
    box(sW + pR, y0 + 0.015, sN - 0.006, sE - pR, y0 + opH, sN + 0.006),
    box(sW + pR, y0 + opH + 0.045, sN - 0.006, sE - pR, yc - 0.045, sN + 0.006),
    // South panoramic glass sidelights + full-width upper transom
    box(sW + pR, y0 + 0.008, sS - 0.006, ox0 - 0.032, y0 + opH, sS + 0.006),
    box(ox1 + 0.032, y0 + 0.008, sS - 0.006, sE - pR, y0 + opH, sS + 0.006),
    box(sW + pR, y0 + opH + 0.062, sS - 0.006, sE - pR, yc - 0.045, sS + 0.006),
  ];
  parent.add(mk(merge(glassPanels), LM.glass, { cast: false, recv: false, name: 'glass', edge: 'hard', comp }));
  // Panoramic full-glass center-opening landing doors (slim 34 mm brushed steel frame around full clear viewing glass!)
  return [-1, 1].map(s => {
    const G = new THREE.Group();
    const x0 = s < 0 ? ox0 : 0.003, x1 = s < 0 ? -0.003 : ox1, fw = 0.034;
    const leafParts = [
      box(x0, y0 + 0.009, zDoor - 0.012, x0 + fw, y0 + opH, zDoor + 0.012),
      box(x1 - fw, y0 + 0.009, zDoor - 0.012, x1, y0 + opH, zDoor + 0.012),
      box(x0 + fw, y0 + 0.009, zDoor - 0.012, x1 - fw, y0 + 0.065, zDoor + 0.012),
      box(x0 + fw, y0 + opH - 0.048, zDoor - 0.012, x1 - fw, y0 + opH, zDoor + 0.012),
    ];
    G.add(mk(merge(leafParts), LM.frame, { name: 'lift', edge: 'soft', comp }));
    G.add(mk(box(x0 + fw, y0 + 0.065, zDoor - 0.005, x1 - fw, y0 + opH - 0.048, zDoor + 0.005), LM.glass, { cast: false, recv: false, name: 'glass', comp }));
    parent.add(G); return { G, s };
  });
}

export function buildComponents({ data, floors, site, siteM, scene, order }) {
  const ORDER = order || Object.keys(data.floors).sort((a, b) => data.levels[a].floor - data.levels[b].floor);
  const doors = [], curtains = [], byId = new Map();
  let nHeaders = 0;

  for (const f of ORDER) {
    const F = floors[f], D = data.floors[f], Lv = data.levels[f];
    const g = new THREE.Group(); g.name = 'comps-' + f;
    for (const d of D.doors || []) {
      // Match host wall thickness AND exact wall centerline from corresponding snapped header!
      let wt = 0.22, hostH = null;
      const p1 = d.hinge || d.from || d.a, p2 = d.jamb || d.other || d.to || d.b;
      if (p1 && p2) {
        const mx = (p1[0] + p2[0]) / 2, mz = (p1[1] + p2[1]) / 2;
        for (const h of D.headers || []) {
          const hx = (h.a[0] + h.b[0]) / 2, hz = (h.a[1] + h.b[1]) / 2;
          if (Math.hypot(mx - hx, mz - hz) < 0.45) { hostH = h; if (h.t) wt = h.t; break; }
        }
      }
      const c = buildDoor(d, F.M, g, f, Lv.floor, wt, hostH);
      doors.push(c); byId.set('door:' + d.id, c);
    }
    for (const c of D.curtains || []) {
      const k = buildCurtain(c, F.M, g, f, Lv);
      if (k) { curtains.push(k); byId.set('curtain:' + c.id, k); }
    }
    buildGlassPartitions(D.glassPartitions, Lv.floor, F.M, g);
    nHeaders += buildHeaders(D.headers, F.M, g, F.cap, Lv.ceil);
    F.group.add(g); F.comps = g;
  }

  if (data.site?.doors && site?.common) {
    const g = new THREE.Group(); g.name = 'comps-site';
    const grY = data.levels[ORDER[0]]?.ground ?? 0;
    for (const d of data.site.doors) {
      const c = buildDoor(d, siteM, g, 'site', grY);
      doors.push(c); byId.set('door:' + d.id, c);
    }
    site.common.add(g);
  }

  // Optional lift
  let lift = null, LM = null, cab = null, landings = null;
  if (data.lift && ORDER.length > 1) {
    LM = liftMaterials();
    cab = buildCab(LM);
    if (data.lift.pos) cab.g.position.set(data.lift.pos[0], 0, data.lift.pos[1]);
    if (data.lift.rotY) cab.g.rotation.y = data.lift.rotY;
    scene.add(cab.g);
    landings = {};
    for (const f of ORDER) {
      const lg = new THREE.Group();
      if (data.lift.pos) lg.position.set(data.lift.pos[0], 0, data.lift.pos[1]);
      if (data.lift.rotY) lg.rotation.y = data.lift.rotY;
      floors[f].comps.add(lg);
      const lcap = new THREE.Group();
      if (data.lift.pos) lcap.position.set(data.lift.pos[0], 0, data.lift.pos[1]);
      if (data.lift.rotY) lcap.rotation.y = data.lift.rotY;
      floors[f].cap.add(lcap);
      landings[f] = buildLanding(f, data.levels[f], LM, floors[f].M, lg, lcap, data.lift.opening);
      nHeaders++;
    }
    const startIdx = Math.max(0, ORDER.indexOf('1F'));
    lift = { s: startIdx, from: startIdx, to: startIdx, phase: 'idle', t: 0, dur: 1, door: 1, queue: null };
  }

  const stopY = i => data.levels[ORDER[i]].floor + (floors[ORDER[i]].offset || 0);
  const yAt = s => { const k = Math.max(0, Math.min(ORDER.length - 2, Math.floor(s))), fr = s - k; return stopY(k) + (stopY(k + 1) - stopY(k)) * fr; };
  const aAt = s => { const k = Math.max(0, Math.min(ORDER.length - 2, Math.floor(s))), fr = s - k; return floors[ORDER[k]].a.floor + (floors[ORDER[k + 1]].a.floor - floors[ORDER[k]].a.floor) * fr; };

  function placeLift() {
    if (!lift || !cab) return;
    cab.g.position.y = yAt(lift.s);
    const e = smooth(clamp01(lift.door));
    for (const { G, s } of cab.doors) G.position.x = s * 0.30 * e;
    const at = Math.round(lift.s), parked = Math.abs(lift.s - at) < 1e-3 && lift.phase !== 'moving';
    ORDER.forEach((f, i) => { const o = parked && i === at ? e : 0; for (const { G, s } of landings[f]) G.position.x = s * 0.30 * o; });
    const a = aAt(lift.s);
    for (const m of Object.values(LM)) {
      const base = m.userData.base ?? 1, t = m.userData.baseT || a < 0.995;
      if (m.transparent !== t) { m.transparent = t; m.needsUpdate = true; }
      m.opacity = base * a;
      if (!m.userData.baseT) m.depthWrite = a > 0.6;
    }
    cab.g.visible = a > 0.01;
  }

  function setLiftFloor(f, snap = false) {
    if (!lift) return;
    const i = ORDER.indexOf(f); if (i < 0) return;
    if (snap) { Object.assign(lift, { s: i, from: i, to: i, phase: 'idle', door: 1, queue: null }); placeLift(); return; }
    if (lift.phase === 'idle' && Math.abs(lift.s - i) < 1e-3) { lift.queue = null; if (lift.door < 1) lift.phase = 'opening'; return; }
    if (lift.phase === 'moving') { lift.queue = i; return; }
    lift.queue = null; lift.to = i; lift.phase = lift.door > 0 ? 'closing' : 'start';
  }

  function stepLift(dt) {
    if (!lift) return false;
    const ph = lift.phase;
    if (ph === 'closing') { lift.door -= dt / 0.75; if (lift.door <= 0) { lift.door = 0; lift.phase = 'start'; } }
    else if (ph === 'start') { lift.from = lift.s; lift.t = 0; lift.dur = 1.1 + Math.abs(data.levels[ORDER[lift.to]].floor - data.levels[ORDER[Math.round(lift.from)]].floor) * 0.32; lift.phase = 'moving'; }
    else if (ph === 'moving') {
      lift.t += dt / lift.dur; const k = Math.min(1, lift.t); lift.s = lift.from + (lift.to - lift.from) * easeIO(k);
      if (k >= 1) { lift.s = lift.to; if (lift.queue !== null && lift.queue !== lift.to) { lift.to = lift.queue; lift.queue = null; lift.phase = 'start'; } else { lift.queue = null; lift.phase = 'opening'; } }
    } else if (ph === 'opening') { lift.door += dt / 0.9; if (lift.door >= 1) { lift.door = 1; lift.phase = 'idle'; } }
    placeLift();
    return ph !== 'idle';
  }

  const setAll = (list, v) => { for (const c of list) c.target = clamp01(v); };
  function stepList(list, dur, dt) {
    let moving = false;
    for (const c of list) {
      if (c.t === c.target) continue;
      const d = Math.sign(c.target - c.t); c.t += d * dt / dur;
      if ((d > 0 && c.t > c.target) || (d < 0 && c.t < c.target)) c.t = c.target;
      c.apply(easeIO(c.t)); moving = true;
    }
    return moving;
  }
  const snapList = list => { for (const c of list) { c.t = c.target; c.apply(easeIO(c.t)); } };

  const api = {
    doors, curtains, lift, cab: cab?.g || null,
    hasLift: !!lift,
    setDoors(v, snap) { setAll(doors, v); if (snap) snapList(doors); },
    setDoor(id, v, snap) { const c = byId.get('door:' + id); if (!c) return false; c.target = clamp01(v); if (snap) snapList([c]); return true; },
    setCurtains(v, snap) { setAll(curtains, v); if (snap) snapList(curtains); },
    setCurtain(id, v, snap) { const c = byId.get('curtain:' + id); if (!c) return false; c.target = clamp01(v); if (snap) snapList([c]); return true; },
    toggle(comp) {
      if (comp.type === 'lift') { api.cycleLift(); return; }
      const c = byId.get(comp.type + ':' + comp.id); if (!c) return;
      c.target = c.target > 0.5 ? 0 : 1;
    },
    setLiftFloor,
    cycleLift() { if (!lift) return null; const i = (Math.round(lift.phase === 'moving' ? lift.to : lift.s) + 1) % ORDER.length; setLiftFloor(ORDER[i]); return ORDER[i]; },
    get liftFloor() { return lift ? ORDER[lift.queue !== null ? lift.queue : Math.round(lift.phase === 'idle' || lift.phase === 'opening' ? lift.s : lift.to)] : null; },
    get doorsOpen() { return doors.length ? doors.reduce((s, c) => s + c.target, 0) / doors.length : 0; },
    get curtainsOpen() { return curtains.length ? curtains.reduce((s, c) => s + c.target, 0) / curtains.length : 0; },
    get busy() { return (lift && lift.phase !== 'idle') || doors.some(c => c.t !== c.target) || curtains.some(c => c.t !== c.target); },
    setNight(k, color) {
      if (!LM) return;
      if (color) {
        LM.panel.emissive.copy(color);
        LM.frame.emissive.copy(color);
        LM.shell.emissive.copy(color);
        LM.inlay.emissive.copy(color);
        LM.glass.emissive.copy(color);
      }
      LM.panel.emissiveIntensity = 0.55 + k * 2.1;
      LM.frame.emissiveIntensity = k * 0.12;
      LM.shell.emissiveIntensity = k * 0.16;
      LM.inlay.emissiveIntensity = k * 0.22;
      LM.glass.emissiveIntensity = k * 0.35;
    },
    place: placeLift,
    step(dt) { const a = stepList(doors, 1.1, dt), b = stepList(curtains, 1.4, dt), c = stepLift(dt); return a || b || c; },
    counts() {
      const k = {};
      for (const f of ORDER) for (const d of data.floors[f].doors || []) k[d.kind] = (k[d.kind] || 0) + 1;
      return {
        doors: doors.length,
        headers: nHeaders,
        byKind: k,
        curtains: curtains.length,
        glassPartitions: ORDER.reduce((s, f) => s + (data.floors[f].glassPartitions || []).length, 0),
      };
    },
  };
  placeLift();
  return api;
}
