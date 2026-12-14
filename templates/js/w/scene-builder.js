// Universal, typology-aware 3D gallery scene builder (replaces project-specific b1f.js).
// Driven 100% by data/white.json — supports:
//   - flat   : slab-building / high-rise apartment (clean museum plinth; zero invented lawns/walls; optional CAD-backed terrace only)
//   - duplex : multi-floor apartment / stacked duplex
//   - villa  : detached villa with courtyard boundary walls, lawn, paving, pools, and Oriental layered foliage
// Enforces aesthetic spec: Klein-blue halftone caps on walls + window/door headers, 5 cm stone window sills,
// ceiling-flush tall cabinets, Style D leaf-card canopies (NEVER spheres), and Clearance anti-clipping.
import * as THREE from 'three';
import { extrude, flat, bar, box, merge, shapeWithHoles, pip } from '../geo.js';
import { furnitureGeometry, glazing, balustrade, loungerCushions } from './build.js';
import { buildStairs } from '../stairs.js';
import { orientalTree } from '../trees.js';
import { Foliage, leafDepthMaterial } from './foliage.js';
import { siteClearance, floorClearance } from './clearance.js';
import { capQuads } from './components.js';
import { flowLines, figures } from './graphics.js';

const mesh = (geo, mat, { cast = true, recv = true, name = '', edge = null } = {}) => {
  if (!geo) return null;
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = cast; m.receiveShadow = recv;
  if (name) m.name = name;
  if (edge) m.userData.edge = edge;
  return m;
};

const planarUV = (g, k = 1) => {
  if (!g) return g;
  const p = g.attributes.position, uv = g.attributes.uv;
  if (uv) for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / k, p.getZ(i) / k);
  return g;
};

// Build Style-D Oriental layered trees + lush trimmed botanical hedges + moss cushions using Foliage.pad() + leafMaterial() + leafDepthMaterial() + Clearance.
function buildStyleDGreenery(trees, shrubs, planterBeds, yDefault, clear, M, seed = 23, hedges = []) {
  const g = new THREE.Group(); g.name = 'greenery';
  const fol = new Foliage(seed);
  const trunks = [];

  for (const h of hedges || []) {
    const [x0, z0, x1, z1, hh = 1.55, hyOpt] = h;
    const hy = hyOpt ?? yDefault;
    const dx = x1 - x0, dz = z1 - z0, L = Math.max(dx, dz), W = Math.min(dx, dz);
    const alongZ = dz >= dx;
    const step = 0.36, n = Math.max(2, Math.round(L / step));
    const cxMid = (x0 + x1) / 2, czMid = (z0 + z1) / 2;
    // Dense, soft, manicured sage-green Style-D leaf clouds + inner moss cushions (zero dark box, sunlit botanical depth!)
    const tiers = hh >= 1.1 ? [0.22, 0.56, 0.90, 1.24] : [0.20, 0.42];
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const px = alongZ ? cxMid : (x0 + 0.18 + (dx - 0.36) * t);
      const pz = alongZ ? (z0 + 0.18 + (dz - 0.36) * t) : czMid;
      for (let ti = 0; ti < tiers.length; ti++) {
        const yPad = hy + Math.min(hh - 0.14, tiers[ti] * (hh / 1.48));
        const rad = Math.max(0.28, W * 0.52);
        fol.pad({ x: px + (fol.r() - 0.5) * 0.06, y: yPad, z: pz + (fol.r() - 0.5) * 0.06, R: rad, T: 0.26, h01: 0.25 + 0.75 * ((ti + 1) / tiers.length) }, null, 1.35);
      }
    }
  }

  for (const t of trees || []) {
    const [x, z, H, W, stems] = Array.isArray(t)
      ? [t[0], t[1], t[2] ?? 3.6, t[3] ?? 2.4, t[4] ?? 3]
      : [t.x, t.z, t.H ?? 3.6, t.W ?? 2.4, t.stems ?? 3];
    const y = (Array.isArray(t) ? t[5] : t.y) ?? yDefault;
    const local = clear ? clear.near(x, z, Math.max(W, H) + 1.5) : null;
    const tr = orientalTree({ x, y, z, H, W, stems, rnd: fol.r, clear: local });
    trunks.push(tr.geo);
    const clampFn = local
      ? (v, margin) => {
          const [cx, cz] = local.clamp(x, z, v.x, v.y, v.z, margin, 0.08);
          v.x = cx; v.z = cz;
          return true;
        }
      : null;
    const pushFn = local ? (px, pz, py, rad) => local.pushOut(px, pz, py, rad, 0.1) : null;
    for (const p of tr.pads) fol.pad(p, clampFn, 1.3);
    fol.skirt(x, y, z, Math.min(0.62, W * 0.24), 4, clampFn, pushFn);
  }

  for (const s of shrubs || []) {
    const [x, z, size] = Array.isArray(s) ? [s[0], s[1], s[2] ?? 0.45] : [s.x, s.z, s.size ?? 0.45];
    const y = (Array.isArray(s) ? s[3] : s.y) ?? yDefault;
    const local = clear ? clear.near(x, z, size + 1.5) : null;
    const clampFn = local ? (v, m) => { const q = local.pushOut(v.x, v.z, v.y, m, 0.05); if (q) { v.x = q[0]; v.z = q[1]; } return true; } : null;
    const pushFn = local ? (px, pz, py, rad) => local.pushOut(px, pz, py, rad, 0.05) : null;
    fol.shrub(x, y, z, size, clampFn, pushFn);
  }

  for (const b of planterBeds || []) {
    const [x0, z0, x1, z1, yOpt] = b;
    const by = yOpt ?? yDefault;
    const local = clear ? clear.near((x0 + x1) / 2, (z0 + z1) / 2, Math.hypot(x1 - x0, z1 - z0) + 1.5) : null;
    const clampFn = local ? (v, m) => { const q = local.pushOut(v.x, v.z, v.y, m, 0.05); if (q) { v.x = q[0]; v.z = q[1]; } return true; } : null;
    const pushFn = local ? (px, pz, py, rad) => local.pushOut(px, pz, py, rad, 0.05) : null;
    fol.bed([x0, z0, x1, z1], by, clampFn, pushFn);
  }

  if (trunks.length) {
    const tg = merge(trunks);
    if (tg) g.add(mesh(tg, M.tree, { name: 'trees' }));
  }
  const fg = fol.geometry();
  if (fg.solid) g.add(mesh(fg.solid, M.moss, { name: 'moss' }));
  if (fg.cards) {
    const cm = mesh(fg.cards, M.leaf, { name: 'leaf-cards' });
    cm.customDepthMaterial = leafDepthMaterial();
    g.add(cm);
  }
  return g;
}

// Build windows with sill wall, header wall + unbroken Klein-blue halftone cap, 5 cm stone sill, mullions, glazing
function buildWindows(winList, y0, yc, M, parent, cap, slab0 = y0) {
  if (!winList || !winList.length) return;
  const solidWalls = [], panes = [], frames = [], sills = [], caps = [];

  for (const w of winList) {
    const a = w.a, b = w.b, t = w.t || 0.25;
    const sill = y0 + (w.sill ?? 0.9);
    const top = y0 + (w.top ?? Math.min(yc - y0 - 0.35, 2.45));
    const dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz);
    if (L < 0.1) continue;
    const ux = dx / L, uz = dz / L, nx = -uz, nz = ux;
    // Exact grid-snapped wall infill (tiny 0.008 m overlap, zero step, zero vertical side seam!)
    const ext = 0.008;
    const ea = [a[0] - ux * ext, a[1] - uz * ext];
    const eb = [b[0] + ux * ext, b[1] + uz * ext];

    if (sill > slab0 + 0.03) solidWalls.push(bar(ea, eb, slab0, sill, t));
    if (top < yc - 0.02) {
      solidWalls.push(bar(ea, eb, top, yc, t));
      const ht = t / 2;
      caps.push([
        [ea[0] - nx * ht, ea[1] - nz * ht],
        [eb[0] - nx * ht, eb[1] - nz * ht],
        [eb[0] + nx * ht, eb[1] + nz * ht],
        [ea[0] + nx * ht, ea[1] + nz * ht],
      ]);
    }
    const fa = [a[0] - ux * 0.01, a[1] - uz * 0.01];
    const fb = [b[0] + ux * 0.01, b[1] + uz * 0.01];
    panes.push(bar(fa, fb, sill + 0.03, top - 0.03, 0.02));
    frames.push(bar(fa, fb, sill, sill + 0.045, 0.065), bar(fa, fb, top - 0.045, top, 0.065));
    const n = Math.max(1, Math.round(L / 1.2));
    for (let i = 0; i <= n; i++) {
      const px = a[0] + dx * i / n, pz = a[1] + dz * i / n;
      frames.push(bar([px - ux * 0.025, pz - uz * 0.025], [px + ux * 0.025, pz + uz * 0.025], sill, top, 0.065));
    }
    // 5 cm projecting stone sill
    sills.push(bar(fa, fb, sill - 0.025, sill + 0.025, t + 0.10));
  }

  // edge: null on window sill/header masonry so it fuses monolithically with the wall (no vertical side lines!)
  if (solidWalls.length) parent.add(mesh(merge(solidWalls), M.white, { name: 'wall-window', edge: null }));
  if (panes.length) parent.add(mesh(merge(panes), M.glass, { cast: false, recv: false, name: 'glass' }));
  if (frames.length) parent.add(mesh(merge(frames), M.frame, { name: 'frames', edge: 'soft' }));
  if (sills.length) parent.add(mesh(merge(sills), M.sill || M.white, { name: 'sills', edge: 'soft' }));
  if (cap && caps.length) cap.add(mesh(capQuads(caps, yc + 0.0036), M.cut, { cast: false, name: 'cut' }));
}

export function buildGenericFloor(data, f, M, { nextFloor } = {}) {
  const F = data.floors[f], L = data.levels[f];
  const g = new THREE.Group(); g.name = 'floor-' + f;
  const cap = new THREE.Group(); cap.name = 'cap-' + f;
  const roof = new THREE.Group(); roof.name = 'roof-' + f;
  const y0 = L.floor, yc = L.ceil, slab0 = L.slab0 ?? (y0 - 0.24);
  const add = o => { if (o) g.add(o); return o; };

  add(mesh(extrude(F.slab, slab0, y0), M.white, { name: 'slab', edge: 'soft' }));
  add(mesh(flat(F.inner, y0 + 0.006), M.floor, { cast: false, name: 'floor' }));
  add(mesh(extrude(F.walls, slab0, yc), M.white, { name: 'walls', edge: 'hard' }));
  const wallCap = mesh(flat(F.walls, yc + 0.004), M.cut, { cast: false, name: 'cut' });
  if (wallCap) cap.add(wallCap);
  g.add(cap);

  if (F.low && F.low.length) add(mesh(extrude(F.low, y0, y0 + 1.05), M.white, { name: 'low', edge: 'hard' }));

  // Raised platforms (地台) with optional step
  for (const pf of F.platforms || []) {
    const h = pf.h ?? 0.16;
    if (pf.loop) {
      add(mesh(extrude([pf.loop], y0, y0 + h), M.white, { name: 'platform', edge: 'soft' }));
      add(mesh(flat([pf.loop], y0 + h + 0.005), M.floor, { cast: false, name: 'floor' }));
    } else if (pf.rect) {
      const [x0, z0, x1, z1] = pf.rect;
      add(mesh(box(x0, y0, z0, x1, y0 + h, z1), M.white, { name: 'platform', edge: 'soft' }));
      add(mesh(box(x0, y0 + h, z0, x1, y0 + h + 0.005, z1), M.floor, { cast: false, name: 'floor' }));
    }
    if (pf.step) {
      const [sx0, sz0, sx1, sz1] = pf.step;
      add(mesh(box(sx0, y0, sz0, sx1, y0 + h * 0.5, sz1), M.white, { name: 'step', edge: 'soft' }));
    }
  }

  // Windows (silled) vs full-height glazing
  buildWindows(F.windows, y0, yc, M, g, cap, slab0);
  if (F.glass && F.glass.length) {
    // Only extrude glass segments that aren't already in F.windows
    const segs = F.glass.filter(s => Array.isArray(s) && s.length >= 4);
    const winSet = new Set((F.windows || []).map(w => `${w.a[0]},${w.a[1]},${w.b[0]},${w.b[1]}`));
    const fullH = segs.filter(s => !winSet.has(`${s[0]},${s[1]},${s[2]},${s[3]}`));
    if (fullH.length) {
      const gz = glazing(fullH, y0, yc);
      add(mesh(gz.panes, M.glass, { cast: false, recv: false, name: 'glass' }));
      add(mesh(gz.frames, M.frame, { name: 'frames', edge: 'soft' }));
    }
  }

  // Balustrades
  if (F.rail && F.rail.length) {
    const polys = F.rail.map(r => Array.isArray(r) ? r : r.p).filter(Boolean);
    if (polys.length) {
      const b = balustrade(polys, y0);
      add(mesh(b.glass, M.glass, { cast: false, recv: false, name: 'glass' }));
      add(mesh(b.cap, M.frame, { name: 'rail', edge: 'soft' }));
    }
  }

  // Furniture (ceiling-flush tall cabinets + Shuangbao Design palette separation:
  // warm greige-oak custom millwork vs cream-oatmeal bouclé soft seating vs dusty ice-blue living rugs vs sculptural stone tables!)
  const CABINET_TYPES = new Set(['tall', 'console', 'low', 'vanity', 'fireplace']);
  const SOFT_TYPES = new Set(['sofa', 'arcSofa', 'sectional', 'armchair', 'bed', 'chair', 'seat', 'pouf', 'lounger', 'night']);
  const STONE_TYPES = new Set(['table', 'coffee', 'roundDining', 'roundTable', 'roundCoffee']);
  const RUG_TYPES = new Set(['rug', 'roundRug']);
  const addFurnBatch = (list, yBase) => {
    const cabs = [], softs = [], stones = [], iceRugs = [], softRugs = [], others = [];
    for (const item of list) {
      if (CABINET_TYPES.has(item[0])) cabs.push(item);
      else if (SOFT_TYPES.has(item[0])) softs.push(item);
      else if (STONE_TYPES.has(item[0])) stones.push(item);
      else if (RUG_TYPES.has(item[0])) {
        // Signature Slide 1/2/3 dusty French ice-blue rug in main reception / living / dining spaces!
        if ((f === 'B2' || f === '1F') && item[3] >= 2.8) iceRugs.push(item);
        else softRugs.push(item);
      } else others.push(item);
    }
    if (cabs.length) add(mesh(furnitureGeometry(cabs, yBase, { tallTop: yc }), M.cabinet || M.furn, { name: 'cabinetry', edge: 'soft' }));
    if (softs.length) add(mesh(furnitureGeometry(softs, yBase, { tallTop: yc }), M.soft || M.furn, { name: 'soft-furniture', edge: 'soft' }));
    if (stones.length) add(mesh(furnitureGeometry(stones, yBase, { tallTop: yc }), M.furn, { name: 'stone-furniture', edge: 'soft' }));
    if (iceRugs.length) add(mesh(furnitureGeometry(iceRugs, yBase, { tallTop: yc }), M.iceBlue || M.soft, { name: 'ice-rug', cast: false }));
    if (softRugs.length) add(mesh(furnitureGeometry(softRugs, yBase, { tallTop: yc }), M.soft || M.furn, { name: 'soft-rug', cast: false }));
    if (others.length) add(mesh(furnitureGeometry(others, yBase, { tallTop: yc }), M.furn, { name: 'furniture', edge: 'soft' }));
    const pads = loungerCushions(list, yBase);
    if (pads) add(mesh(pads, M.linen || M.soft || M.furn, { name: 'cushions' }));
  };
  const furnList = F.furniture || [];
  if (furnList.length) {
    const onPlatform = [];
    const onMain = [];
    for (const item of furnList) {
      const [, x, z] = item;
      let matched = null;
      for (const pf of F.platforms || []) {
        if (pf.rect) {
          const [x0, z0, x1, z1] = pf.rect;
          if (x >= x0 && x <= x1 && z >= z0 && z <= z1) { matched = pf.h ?? 0.16; break; }
        } else if (pf.loop && pip(pf.loop, x, z)) {
          matched = pf.h ?? 0.16; break;
        }
      }
      if (matched !== null) onPlatform.push({ item, h: matched });
      else onMain.push(item);
    }
    if (onMain.length) addFurnBatch(onMain, y0);
    // Group platform furniture by height
    const byH = new Map();
    for (const { item, h } of onPlatform) {
      if (!byH.has(h)) byH.set(h, []);
      byH.get(h).push(item);
    }
    for (const [h, list] of byH) addFurnBatch(list, y0 + h);
  }

  // Stairs
  if (F.stairs && F.stairs.length) {
    const H = nextFloor !== undefined ? nextFloor - y0 : yc - y0;
    add(buildStairs(F.stairs, y0, H, { plaster: M.stair, tread: M.tread || M.stair, glass: M.glass }));
  }

  // Floor-level planters & terrace trees (with floorClearance)
  if ((F.planters && F.planters.length) || (F.trees && F.trees.length)) {
    const fc = floorClearance(data, f);
    const beds = [];
    for (const p of F.planters || []) {
      const [x0, z0, x1, z1, hOpt] = p;
      const ph = hOpt ?? 0.42;
      add(mesh(box(x0, y0, z0, x1, y0 + ph, z1), M.white, { name: 'planters', edge: 'soft' }));
      add(mesh(box(x0 - 0.03, y0 + ph, z0 - 0.03, x1 + 0.03, y0 + ph + 0.035, z1 + 0.03), M.coping || M.frame, { name: 'coping', edge: 'soft' }));
      beds.push([x0 + 0.06, z0 + 0.06, x1 - 0.06, z1 - 0.06, y0 + ph + 0.02]);
    }
    add(buildStyleDGreenery(F.trees || [], F.shrubs || [], beds, y0, fc, M, 31 + f.length));
  }

  if (F.flows && F.flows.length) add(flowLines(F.flows, y0 + 0.022, M.flow, { width: 0.075, dash: 0.34, gap: 0.26, head: 0.5 }));
  if (F.figures && F.figures.length) add(figures(F.figures, y0 + 0.006, M.fig));

  // Horizontal glazed skylights / walk-on glass over light wells: [x0, z0, x1, z1] (CAD glazing grid)
  for (const [x0, z0, x1, z1] of F.skylights || []) {
    add(mesh(box(x0, y0 - 0.035, z0, x1, y0 - 0.01, z1), M.glass, { cast: false, recv: false, name: 'glass' }));
    const fr = [box(x0, y0 - 0.06, z0, x0 + 0.06, y0, z1), box(x1 - 0.06, y0 - 0.06, z0, x1, y0, z1),
      box(x0, y0 - 0.06, z0, x1, y0, z0 + 0.06), box(x0, y0 - 0.06, z1 - 0.06, x1, y0, z1)];
    const n = Math.max(1, Math.round((z1 - z0) / 1.17));
    for (let i = 1; i < n; i++) { const z = z0 + (z1 - z0) * i / n; fr.push(box(x0, y0 - 0.06, z - 0.025, x1, y0, z + 0.025)); }
    add(mesh(merge(fr), M.frame, { name: 'frames', edge: 'soft' }));
  }

  // Optional roof slab
  if (F.roof) {
    const loops = Array.isArray(F.roof) ? F.roof : F.roof.slab;
    const ry0 = Array.isArray(F.roof) ? yc : F.roof.y[0];
    const ry1 = Array.isArray(F.roof) ? yc + 0.35 : F.roof.y[1];
    if (loops && loops.length) {
      const rm = mesh(extrude(loops, ry0, ry1), M.roof || M.white, { name: 'roof', edge: 'hard' });
      if (rm) roof.add(rm);
    }
  }

  // Classical architectural columns (round fluted/tapered or flared square garage columns)
  if (F.columns && F.columns.length) {
    const colParts = [];
    for (const c of F.columns) {
      const cy0 = c.y0 ?? y0, cy1 = c.y1 ?? yc, ch = cy1 - cy0;
      if (ch <= 0.1) continue;
      const r = c.r ?? 0.24;
      if (c.shape === 'square') {
        colParts.push(box(c.x - r, cy0, c.z - r, c.x + r, cy1, c.z + r));
        if (c.base !== false) colParts.push(box(c.x - r * 1.15, cy0, c.z - r * 1.15, c.x + r * 1.15, cy0 + 0.14, c.z + r * 1.15));
        if (c.cap !== false) {
          colParts.push(box(c.x - r * 1.25, cy1 - 0.24, c.z - r * 1.25, c.x + r * 1.25, cy1 - 0.10, c.z + r * 1.25));
          colParts.push(box(c.x - r * 1.45, cy1 - 0.10, c.z - r * 1.45, c.x + r * 1.45, cy1, c.z + r * 1.45));
        }
      } else {
        const bH = c.base !== false ? 0.24 : 0, cH = c.cap !== false ? 0.26 : 0;
        if (bH) {
          colParts.push(box(c.x - r * 1.28, cy0, c.z - r * 1.28, c.x + r * 1.28, cy0 + 0.16, c.z + r * 1.28));
          const torus = new THREE.CylinderGeometry(r * 1.08, r * 1.18, 0.08, 24);
          torus.translate(c.x, cy0 + 0.20, c.z);
          colParts.push(torus.index ? torus.toNonIndexed() : torus);
        }
        const shaftH = Math.max(0.1, ch - bH - cH);
        const shaft = new THREE.CylinderGeometry(r * 0.90, r, shaftH, 24);
        shaft.translate(c.x, cy0 + bH + shaftH / 2, c.z);
        colParts.push(shaft.index ? shaft.toNonIndexed() : shaft);
        if (cH) {
          const ech = new THREE.CylinderGeometry(r * 1.16, r * 0.92, 0.14, 24);
          ech.translate(c.x, cy1 - cH + 0.07, c.z);
          colParts.push(ech.index ? ech.toNonIndexed() : ech);
          colParts.push(box(c.x - r * 1.32, cy1 - 0.12, c.z - r * 1.32, c.x + r * 1.32, cy1, c.z + r * 1.32));
        }
      }
    }
    const cg = merge(colParts);
    if (cg) add(mesh(cg, M.white, { name: 'columns', edge: 'soft' }));
  }

  // Classical cornices, belt courses, and entablature beams
  if (F.cornices && F.cornices.length) {
    const floorParts = [], roofParts = [];
    for (const co of F.cornices) {
      const target = co.inRoof ? roofParts : floorParts;
      const cy0 = co.y0 ?? (yc - 0.22), cy1 = co.y1 ?? yc;
      if (co.rect) {
        const [x0, z0, x1, z1] = co.rect;
        target.push(box(x0, cy0, z0, x1, cy1, z1));
        if (co.step) {
          const s = co.step;
          target.push(box(x0 - s, cy1 - (cy1 - cy0) * 0.45, z0 - s, x1 + s, cy1, z1 + s));
        }
      } else if (co.loop) {
        target.push(extrude([co.loop], cy0, cy1));
      }
    }
    const cg = merge(floorParts.filter(Boolean));
    if (cg) add(mesh(cg, M.white, { name: 'cornices', edge: 'soft' }));
    const rg = merge(roofParts.filter(Boolean));
    if (rg) roof.add(mesh(rg, M.white, { name: 'cornices-roof', edge: 'soft' }));
  }

  // Classical French balustrades (wrought-iron picket rails or carved stone balusters)
  if (F.balustrades && F.balustrades.length) {
    const ironParts = [], stoneParts = [], ironRoof = [], stoneRoof = [];
    for (const bl of F.balustrades) {
      const a = bl.a, b = bl.b, by0 = bl.y0 ?? y0, bh = bl.h ?? 1.00;
      const dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz);
      if (L < 0.15) continue;
      if (bl.style === 'stone') {
        const dst = bl.inRoof ? stoneRoof : stoneParts;
        dst.push(bar(a, b, by0, by0 + 0.14, 0.22));
        dst.push(bar(a, b, by0 + bh - 0.12, by0 + bh, 0.24));
        const n = Math.max(2, Math.round(L / 0.26));
        for (let i = 1; i < n; i++) {
          const px = a[0] + (dx * i) / n, pz = a[1] + (dz * i) / n;
          const cyl = new THREE.CylinderGeometry(0.045, 0.055, bh - 0.24, 10);
          cyl.translate(px, by0 + 0.14 + (bh - 0.24) / 2, pz);
          dst.push(cyl.index ? cyl.toNonIndexed() : cyl);
        }
      } else {
        const dst = bl.inRoof ? ironRoof : ironParts;
        dst.push(bar(a, b, by0 + 0.06, by0 + 0.095, 0.04));
        dst.push(bar(a, b, by0 + bh - 0.04, by0 + bh, 0.05));
        const n = Math.max(2, Math.round(L / 0.15));
        for (let i = 0; i <= n; i++) {
          const px = a[0] + (dx * i) / n, pz = a[1] + (dz * i) / n;
          dst.push(box(px - 0.012, by0 + 0.06, pz - 0.012, px + 0.012, by0 + bh, pz + 0.012));
        }
      }
    }
    const ig = merge(ironParts);
    if (ig) add(mesh(ig, M.frame, { name: 'iron-rail', edge: 'soft' }));
    const sg = merge(stoneParts);
    if (sg) add(mesh(sg, M.white, { name: 'stone-balustrade', edge: 'soft' }));
    const irg = merge(ironRoof);
    if (irg) roof.add(mesh(irg, M.frame, { name: 'iron-rail-roof', edge: 'soft' }));
    const srg = merge(stoneRoof);
    if (srg) roof.add(mesh(srg, M.white, { name: 'stone-balustrade-roof', edge: 'soft' }));
  }

  // French Boiserie accent wall moldings (supports Slide 8 asymmetric two-tone ice-blue panel & Slide 13 half-height wainscot!)
  if (F.wallMoldings && F.wallMoldings.length) {
    const mp = [], iceWash = [];
    for (const wm of F.wallMoldings) {
      const a = wm.a, b = wm.b;
      const dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz);
      if (L < 0.8) continue;
      const ux = dx / L, uz = dz / L;
      const nx = wm.n ? wm.n[0] : -uz, nz = wm.n ? wm.n[1] : ux;
      const my0 = wm.y0 ?? y0, my1 = wm.y1 ?? yc, H = my1 - my0;
      if (H < 1.2) continue;
      const pt = (s, off) => [a[0] + ux * s + nx * off, a[1] + uz * s + nz * off];
      const rail = (s0, s1, ya, yb, d) => bar(pt(s0, d / 2), pt(s1, d / 2), ya, yb, d);
      const isHalf = !!wm.half;
      const dadoY = wm.dadoY ?? (isHalf ? my0 + 1.32 : my0 + 0.88);
      // Slide 8 signature asymmetric two-tone dusty French ice-blue paint wash (left 58% crossing through boiserie!)
      if (wm.twoTone) {
        iceWash.push(rail(0, L * 0.58, my0 + 0.12, my1 - 0.10, 0.006));
      }
      // Baseboard skirting + dado chair rail + ceiling crown molding
      if (wm.base !== false) mp.push(rail(0, L, my0, my0 + 0.12, 0.018));
      if (wm.dado !== false) mp.push(rail(0, L, dadoY, dadoY + (isHalf ? 0.065 : 0.055), isHalf ? 0.032 : 0.024));
      if (wm.crown !== false && !isHalf) mp.push(rail(0, L, my1 - 0.10, my1 - 0.02, 0.026));
      // Evenly spaced French Boiserie picture-frame moldings
      const nPan = wm.panels || Math.max(2, Math.round(L / (isHalf ? 0.72 : 1.35)));
      const pad = 0.14, gap = isHalf ? 0.11 : 0.16;
      const pw = (L - 2 * pad - (nPan - 1) * gap) / nPan;
      if (pw >= 0.34) {
        const mw = 0.034, rel = 0.018;
        const addPanel = (s0, s1, ya, yb) => {
          mp.push(
            rail(s0, s1, ya, ya + mw, rel),
            rail(s0, s1, yb - mw, yb, rel),
            rail(s0, s0 + mw, ya + mw, yb - mw, rel),
            rail(s1 - mw, s1, ya + mw, yb - mw, rel),
          );
        };
        for (let k = 0; k < nPan; k++) {
          const s0 = pad + k * (pw + gap), s1 = s0 + pw;
          if (isHalf) {
            addPanel(s0, s1, my0 + 0.22, dadoY - 0.10);
          } else if (wm.dado !== false) {
            addPanel(s0, s1, dadoY + 0.16, my1 - 0.24);
            addPanel(s0, s1, my0 + 0.20, dadoY - 0.10);
          } else {
            addPanel(s0, s1, my0 + 0.16, my1 - 0.22);
          }
        }
      }
    }
    const mg = merge(mp.filter(Boolean));
    if (mg) add(mesh(mg, M.white, { name: 'wall-moldings', edge: 'soft' }));
    if (iceWash.length) {
      const iwg = merge(iceWash.filter(Boolean));
      if (iwg) add(mesh(iwg, M.iceBlue || M.soft, { name: 'boiserie-ice-wash', cast: false }));
    }
  }

  // Shuangbao Design Slide 2 Signature Monumental Concave Curved Dark-Espresso Chimney Breast
  // + Flanking Slim Black-Steel Architectural Glass/Mirror Grid Panels + Sculptural Oak Plinths & Art
  if (F.featureWalls && F.featureWalls.length) {
    const darkParts = [], glassParts = [], mirrorParts = [], plinthParts = [];
    for (const fw of F.featureWalls) {
      const [cx, cz] = fw.pos;
      const yA = fw.y0, yB = fw.y1;
      const W = fw.w || 2.16, D = fw.d || 0.42, curveIn = fw.curveIn ?? 0.18;
      // Smooth concave curved timber chimney breast along X projecting cleanly into the room (dirZ = -1 projects toward -Z!)
      const dirZ = fw.dirZ ?? -1;
      const sh = new THREE.Shape();
      const hw = W / 2, segs = 28;
      sh.moveTo(-hw, 0);
      sh.lineTo(hw, 0);
      sh.lineTo(hw, D);
      for (let i = 0; i <= segs; i++) {
        const t = i / segs; // 0 (+hw) -> 1 (-hw)
        const u = hw - t * W;
        const zFace = D - curveIn * Math.pow(Math.sin(t * Math.PI), 1.35);
        sh.lineTo(u, zFace);
      }
      sh.closePath();
      // rotateX(-PI/2) maps Shape +Y -> World -Z (into room when dirZ = -1) and extrusion +Z -> World +Y!
      const gBreast = new THREE.ExtrudeGeometry(sh, { depth: yB - yA, bevelEnabled: false, curveSegments: 24 });
      gBreast.rotateX(dirZ < 0 ? -Math.PI / 2 : Math.PI / 2);
      gBreast.translate(cx, dirZ < 0 ? yA : yB, cz);
      darkParts.push(gBreast.index ? gBreast.toNonIndexed() : gBreast);

      // Symmetrical flanking tall black-steel-framed architectural grid panels + base oak plinths & abstract sculptures!
      if (fw.flanks) {
        const gOff = hw + 0.44, gw = 0.62, gz = cz + dirZ * 0.04;
        const fy0 = fw.flankY0 ?? yA, fy1 = yB;
        for (const sx of [-1, 1]) {
          const x0 = cx + sx * gOff - gw / 2, x1 = cx + sx * gOff + gw / 2;
          const xm = (x0 + x1) / 2;
          // Slim black steel perimeter frame + vertical & horizontal muntins (Slide 2!)
          darkParts.push(
            box(x0, fy0, gz - 0.02, x0 + 0.032, fy1, gz + 0.02),
            box(x1 - 0.032, fy0, gz - 0.02, x1, fy1, gz + 0.02),
            box(x0, fy0, gz - 0.02, x1, fy0 + 0.032, gz + 0.02),
            box(x0, fy1 - 0.032, gz - 0.02, x1, fy1, gz + 0.02),
            box(xm - 0.014, fy0, gz - 0.016, xm + 0.014, fy1, gz + 0.016),
          );
          const nRows = Math.max(2, Math.round((fy1 - fy0) / 0.95));
          for (let r = 1; r < nRows; r++) {
            const yr = fy0 + ((fy1 - fy0) * r) / nRows;
            darkParts.push(box(x0, yr - 0.014, gz - 0.016, x1, yr + 0.014, gz + 0.016));
          }
          if (fw.mirror) {
            mirrorParts.push(box(x0 + 0.028, fy0 + 0.028, gz - 0.008, x1 - 0.028, fy1 - 0.028, gz + 0.008));
          } else {
            glassParts.push(box(x0 + 0.032, fy0 + 0.032, gz - 0.006, x1 - 0.032, fy1 - 0.032, gz + 0.006));
          }
          // Sculptural natural-oak art plinth & abstract dark bronze gallery sculpture at floor level (Slide 2!)
          if (fw.plinths) {
            const py0 = y0, py1 = y0 + 0.88, pzC = cz + dirZ * 0.26;
            plinthParts.push(box(x0 + 0.02, py0, pzC - 0.20, x1 - 0.02, py1, pzC + 0.20));
            // Abstract organic dark sculptural monoliths on top of plinth
            const s1 = new THREE.CylinderGeometry(0.06, 0.09, 0.42, 12);
            s1.translate(xm - 0.08, py1 + 0.21, pzC); darkParts.push(s1.index ? s1.toNonIndexed() : s1);
            const s2 = new THREE.CylinderGeometry(0.045, 0.075, 0.30, 12);
            s2.rotateZ(0.18); s2.translate(xm + 0.09, py1 + 0.15, pzC + 0.02); darkParts.push(s2.index ? s2.toNonIndexed() : s2);
          }
        }
      }
    }
    const dg = merge(darkParts.filter(Boolean));
    if (dg) add(mesh(dg, M.accentDark || M.frame, { name: 'feature-dark', edge: 'soft' }));
    const gg = merge(glassParts.filter(Boolean));
    if (gg) add(mesh(gg, M.glass, { name: 'glass', cast: false, recv: false, edge: 'hard' }));
    const mg2 = merge(mirrorParts.filter(Boolean));
    if (mg2) add(mesh(mg2, M.mirror || M.frame, { name: 'feature-mirror', cast: false, edge: 'soft' }));
    const pg = merge(plinthParts.filter(Boolean));
    if (pg) add(mesh(pg, M.cabinet || M.furn, { name: 'art-plinths', edge: 'soft' }));
  }

  // Double-height upper cabinetry extensions (with stepped French crown cornice & recessed boiserie door moldings!)
  if (F.doubleHeightCabs && F.doubleHeightCabs.length) {
    const cp = [];
    for (const [x0, z0, x1, z1, cy0, cy1] of F.doubleHeightCabs) {
      cp.push(box(x0, cy0, z0, x1, cy1 - 0.08, z1));
      cp.push(box(x0 - 0.006, cy1 - 0.08, z0 - 0.008, x1 + 0.012, cy1, z1 + 0.008));
      // Subtle French vertical door molding strips on east-facing front (x1)
      const Lz = z1 - z0, nD = Math.max(2, Math.round(Lz / 0.56)), dw = Lz / nD;
      for (let k = 0; k < nD; k++) {
        const za = z0 + k * dw + 0.03, zb = z0 + (k + 1) * dw - 0.03;
        cp.push(
          box(x1, cy0 + 0.08, za, x1 + 0.014, cy0 + 0.11, zb),
          box(x1, cy1 - 0.16, za, x1 + 0.014, cy1 - 0.13, zb),
          box(x1, cy0 + 0.11, za, x1 + 0.014, cy1 - 0.16, za + 0.028),
          box(x1, cy0 + 0.11, zb - 0.028, x1 + 0.014, cy1 - 0.16, zb),
        );
      }
    }
    const cg = merge(cp);
    if (cg) add(mesh(cg, M.cabinet || M.furn, { name: 'cabinetry', edge: 'soft' }));
  }

  // Architectural upper wall-hung cabinets (吊柜: e.g. 350 mm deep French paneled wall cabinet flush to ceiling)
  if (F.wallCabs && F.wallCabs.length) {
    const wp = [];
    for (const wc of F.wallCabs) {
      const cy0 = y0 + wc.y0, cy1 = wc.y1 ?? (yc - 0.02);
      // Main carcass + stepped top French crown cornice matching adjacent tall cabinets
      wp.push(box(wc.x0, cy0, wc.z0, wc.x1, cy1 - 0.08, wc.z1));
      wp.push(box(wc.x0 - 0.012, cy1 - 0.08, wc.z0 - 0.004, wc.x1, cy1, wc.z1 + 0.004));
      // Recessed French shaker door panels along the room-facing side
      const nD = wc.doors || Math.max(2, Math.round((wc.z1 - wc.z0) / 0.56));
      if (wc.face === '-x' || wc.face === '+x') {
        const fx = wc.face === '-x' ? wc.x0 - 0.007 : wc.x1 + 0.007;
        const dw = (wc.z1 - wc.z0 - 0.04) / nD, mw = 0.028;
        for (let k = 0; k < nD; k++) {
          const za = wc.z0 + 0.02 + k * dw + 0.018, zb = wc.z0 + 0.02 + (k + 1) * dw - 0.018;
          if (zb - za > 0.14) {
            wp.push(
              box(fx - 0.006, cy0 + 0.04, za, fx + 0.006, cy0 + 0.04 + mw, zb),
              box(fx - 0.006, cy1 - 0.14 - mw, za, fx + 0.006, cy1 - 0.14, zb),
              box(fx - 0.006, cy0 + 0.04 + mw, za, fx + 0.006, cy1 - 0.14 - mw, za + mw),
              box(fx - 0.006, cy0 + 0.04 + mw, zb - mw, fx + 0.006, cy1 - 0.14 - mw, zb),
            );
          }
        }
      }
    }
    const wg = merge(wp);
    if (wg) add(mesh(wg, M.cabinet || M.furn, { name: 'wall-cabs', edge: 'soft' }));
  }

  // Architectural slim black metal wall shelves (e.g. 1.2 cm matte black steel floating shelves)
  if (F.metalShelves && F.metalShelves.length) {
    const sp = F.metalShelves.map(sh => box(sh.x0, y0 + sh.y, sh.z0, sh.x1, y0 + sh.y + (sh.t ?? 0.012), sh.z1));
    const sg = merge(sp);
    if (sg) {
      const matBlack = new THREE.MeshStandardMaterial({ color: '#1e2024', roughness: 0.34, metalness: 0.42 });
      matBlack.userData = { baseOp: 1, baseTr: false, baseDW: true };
      M.blackMetal = matBlack;
      add(mesh(sg, matBlack, { name: 'metal-shelves', edge: 'soft' }));
    }
  }

  // Architectural wall-mounted TV screens: { a: [x0,z0], b: [x1,z1], n: [nx,nz], y0, y1 }
  if (F.tvScreens && F.tvScreens.length) {
    const bezelParts = [], screenParts = [];
    for (const tv of F.tvScreens) {
      const dx = tv.b[0] - tv.a[0], dz = tv.b[1] - tv.a[1], L = Math.hypot(dx, dz);
      if (L < 0.4) continue;
      const ux = dx / L, uz = dz / L, nx = tv.n ? tv.n[0] : -uz, nz = tv.n ? tv.n[1] : ux;
      const pt = (s, off) => [tv.a[0] + ux * s + nx * off, tv.a[1] + uz * s + nz * off];
      bezelParts.push(bar(pt(0, 0.022), pt(L, 0.022), tv.y0, tv.y1, 0.04));
      screenParts.push(bar(pt(0.025, 0.044), pt(L - 0.025, 0.044), tv.y0 + 0.025, tv.y1 - 0.025, 0.008));
    }
    const bg = merge(bezelParts);
    if (bg) add(mesh(bg, M.frame, { name: 'tv-frame', edge: 'soft' }));
    const sg = merge(screenParts);
    if (sg) {
      const tvMat = new THREE.MeshStandardMaterial({ color: '#2b303a', roughness: 0.22, metalness: 0.15 });
      add(mesh(sg, tvMat, { name: 'tv-screen', cast: false }));
    }
  }

  // Architectural roof details (French mansard slopes, pavilion crowns, north arched pediment) — lifts away in cut/top views!
  if (F.roofDetails) {
    const whiteParts = [], darkParts = [];
    for (const m of F.roofDetails.mansards || []) {
      const [x0, z0, x1, z1] = m.rect;
      const my0 = m.y0 ?? yc, my1 = m.y1 ?? (yc + 1.45), ins = m.inset ?? 0.75;
      const ix0 = x0 + (m.insetW ?? ins), ix1 = x1 - (m.insetE ?? ins);
      const iz0 = z0 + (m.insetN ?? ins), iz1 = z1 - (m.insetS ?? ins);
      // Build 4 sloped mansard faces + flat top cap as non-indexed BufferGeometry
      const v = [
        [x0, my0, z0], [x1, my0, z0], [x1, my0, z1], [x0, my0, z1],
        [ix0, my1, iz0], [ix1, my1, iz0], [ix1, my1, iz1], [ix0, my1, iz1],
      ];
      const quads = [
        [1, 0, 4, 5], [2, 1, 5, 6], [3, 2, 6, 7], [0, 3, 7, 4], [4, 7, 6, 5],
      ];
      const pos = [];
      for (const [a, b, c, d] of quads) {
        pos.push(...v[a], ...v[b], ...v[c], ...v[a], ...v[c], ...v[d]);
      }
      const mg = new THREE.BufferGeometry();
      mg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      mg.computeVertexNormals();
      (m.dark ? darkParts : whiteParts).push(mg);
    }
    for (const co of F.roofDetails.cornices || []) {
      const [x0, z0, x1, z1] = co.rect;
      whiteParts.push(box(x0, co.y0, z0, x1, co.y1, z1));
      if (co.step) {
        const s = co.step;
        whiteParts.push(box(x0 - s, co.y1 - (co.y1 - co.y0) * 0.45, z0 - s, x1 + s, co.y1, z1 + s));
      }
    }
    for (const pd of F.roofDetails.pediments || []) {
      const w = pd.x1 - pd.x0, cx0 = (pd.x0 + pd.x1) / 2, h = pd.h ?? 1.15, t = pd.t ?? 0.35;
      const sh = new THREE.Shape();
      sh.moveTo(-w / 2, 0);
      sh.lineTo(w / 2, 0);
      sh.lineTo(w / 2, h * 0.28);
      sh.quadraticCurveTo(w * 0.30, h * 0.35, w * 0.22, h * 0.72);
      sh.absarc(0, h * 0.55, w * 0.24, 0.25, Math.PI - 0.25, false);
      sh.quadraticCurveTo(-w * 0.30, h * 0.35, -w / 2, h * 0.28);
      sh.closePath();
      const pg = new THREE.ExtrudeGeometry(sh, { depth: t, bevelEnabled: false, curveSegments: 24 });
      pg.translate(cx0, pd.y0, pd.z - t / 2);
      whiteParts.push(pg.index ? pg.toNonIndexed() : pg);
    }
    const wg = merge(whiteParts);
    if (wg) roof.add(mesh(wg, M.roof || M.white, { name: 'roof-arch', edge: 'soft' }));
    const dg = merge(darkParts);
    if (dg) roof.add(mesh(dg, M.frame, { name: 'roof-mansard', edge: 'soft' }));
  }

  return { group: g, roof, cap };
}

export function buildGenericSite(data, M) {
  const typology = data.meta?.typology || 'flat';
  const S = data.site || {};
  const firstKey = Object.keys(data.floors)[0];
  const baseLevel = data.levels['1F'] || data.levels[firstKey];
  const GR = S.groundY ?? baseLevel.ground ?? (baseLevel.slab0 ?? -0.22);

  const closed = new THREE.Group(); closed.name = 'ground-closed';
  const pit = new THREE.Group(); pit.name = 'ground-pit';
  const common = new THREE.Group(); common.name = 'site-common';
  const veg = new THREE.Group(); veg.name = 'site-veg';

  // Clean endless matte architectural table / shadow catcher
  const groundGeo = new THREE.PlaneGeometry(2400, 2400).rotateX(-Math.PI / 2);
  const gm = mesh(groundGeo, M.ground, { cast: false, recv: true, name: 'ground' });
  gm.position.y = GR - 0.012;
  // site.groundHoles: CAD-drawn openings in grade (sunken courts, light wells) → 'closed' ground gets real holes;
  // the solid plane stays available as 'pit' for explode / basement cut views
  if (S.groundHoles && S.groundHoles.length) {
    const E = 1200, sh = shapeWithHoles([[-E, -E], [E, -E], [E, E], [-E, E]], S.groundHoles);
    const hg = new THREE.ShapeGeometry(sh, 8).rotateX(-Math.PI / 2);
    const hm = mesh(hg, M.ground, { cast: false, recv: true, name: 'ground' });
    hm.position.y = GR - 0.012;
    closed.add(hm);
  } else closed.add(gm.clone());
  pit.add(gm);
  // site.retaining: [{ y0, y1, loops }] — below-grade retaining walls around sunken courts (CAD wall lines)
  for (const r of S.retaining || []) common.add(mesh(extrude(r.loops, r.y0, r.y1), M.white, { name: 'retaining', edge: 'hard' }));

  // Typology-aware outdoor elements:
  // For 'flat': ONLY render explicitly CAD-declared terrace/deck/water/planters/trees (ZERO invented lawns or villa walls!)
  const terraceLoops = [...(S.terrace || []), ...(S.deck || [])];
  if (terraceLoops.length) {
    common.add(mesh(extrude(terraceLoops, GR, (baseLevel.floor ?? 0) - 0.02), M.pave, { name: 'terrace', edge: 'soft' }));
  }
  if (S.paving && S.paving.length) {
    common.add(mesh(extrude(S.paving, GR, GR + 0.05), M.pave, { name: 'paving', edge: 'soft' }));
  }
  // Porch / courtyard architectural stone steps: [x0, z0, x1, z1, y0, y1]
  if (S.steps && S.steps.length) {
    const stParts = S.steps.map(([x0, z0, x1, z1, y0, y1]) => box(x0, y0, z0, x1, y1, z1));
    const stg = merge(stParts);
    if (stg) common.add(mesh(stg, M.white, { name: 'steps', edge: 'soft' }));
  }

  // Villa / duplex lawn & courtyard boundary walls (strictly skipped for flat)
  if (typology !== 'flat') {
    if (S.lawn && S.lawn.length) {
      const lg = planarUV(flat(S.lawn, GR + 0.008), 2.0);
      if (lg) common.add(mesh(lg, M.lawn, { cast: false, name: 'lawn' }));
    }
    if (S.gravel && S.gravel.length) {
      const gg = planarUV(flat(S.gravel, GR + 0.006), 1.5);
      if (gg) common.add(mesh(gg, M.gravel, { cast: false, name: 'gravel' }));
    }
    if (S.boundary && S.boundary.length) {
      const wh = S.wallH ?? 2.0;
      common.add(mesh(extrude(S.boundary, GR, GR + wh), M.white, { name: 'boundary', edge: 'hard' }));
    }
  }

  // Water features (CAD-drawn only)
  for (const p of S.pools || []) {
    if (Array.isArray(p) && typeof p[0] === 'number') {
      const [x0, z0, x1, z1] = p;
      const wy = (baseLevel.floor ?? 0) - 0.02;
      common.add(mesh(box(x0, GR, z0, x1, wy - 0.04, z1), M.poolFloor || M.pave, { cast: false, name: 'pool-floor' }));
      common.add(mesh(box(x0, wy - 0.04, z0, x1, wy, z1), M.water, { cast: false, recv: false, name: 'water' }));
      const rim = 0.05;
      common.add(mesh(merge([
        box(x0 - rim, wy - 0.06, z0 - rim, x0, wy + 0.02, z1 + rim),
        box(x1, wy - 0.06, z0 - rim, x1 + rim, wy + 0.02, z1 + rim),
        box(x0, wy - 0.06, z0 - rim, x1, wy + 0.02, z0),
        box(x0, wy - 0.06, z1, x1, wy + 0.02, z1 + rim),
      ]), M.coping || M.white, { name: 'pool-rim', edge: 'soft' }));
    } else if (Array.isArray(p) && Array.isArray(p[0])) {
      common.add(mesh(flat([p], GR + 0.02), M.water, { cast: false, recv: false, name: 'water' }));
    }
  }

  // Planters + Style D Oriental foliage (clamped via Clearance)
  const planterBeds = [];
  for (const b of S.planters || []) {
    const [x0, z0, x1, z1, hOpt] = b;
    const ph = hOpt ?? 0.32;
    const py0 = (baseLevel.floor ?? 0) - 0.02;
    common.add(mesh(box(x0, py0, z0, x1, py0 + ph, z1), M.white, { name: 'planter', edge: 'soft' }));
    common.add(mesh(box(x0 - 0.03, py0 + ph, z0 - 0.03, x1 + 0.03, py0 + ph + 0.035, z1 + 0.03), M.coping || M.frame, { name: 'coping', edge: 'soft' }));
    planterBeds.push([x0 + 0.06, z0 + 0.06, x1 - 0.06, z1 - 0.06, py0 + ph + 0.02]);
  }

  if ((S.trees && S.trees.length) || (S.shrubs && S.shrubs.length) || (S.hedges && S.hedges.length) || planterBeds.length) {
    const clear = siteClearance(data);
    const treeY = typology === 'flat' ? ((baseLevel.floor ?? 0) - 0.02) : GR;
    veg.add(buildStyleDGreenery(S.trees || [], S.shrubs || [], planterBeds, treeY, clear, M, 23, S.hedges || []));
  }

  // Grounded site furniture (e.g. driveway cars so they stay on the ground when floors explode)
  if (S.furniture && S.furniture.length) {
    common.add(mesh(furnitureGeometry(S.furniture, GR), M.furn, { name: 'site-furniture', edge: 'soft' }));
  }

  // Outdoor rail / low terrace edging
  if (S.rail && S.rail.length) {
    const polys = S.rail.map(r => Array.isArray(r) ? r : r.p).filter(Boolean);
    if (polys.length) {
      const b = balustrade(polys, (baseLevel.floor ?? 0) - 0.02);
      common.add(mesh(b.glass, M.glass, { cast: false, recv: false, name: 'glass' }));
      common.add(mesh(b.cap, M.frame, { name: 'rail', edge: 'soft' }));
    }
  }

  return { closed, pit, common, veg };
}
