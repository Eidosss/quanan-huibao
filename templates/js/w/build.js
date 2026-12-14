// White-model geometry: one white for architecture, one for furniture, Klein blue for the section cut.
// Everything is MeshStandard / MeshPhysical so the path tracer can render it as-is.
import * as THREE from 'three';
import { extrude, flat, bar, box, merge, shapeWithHoles } from '../geo.js';
import { flowLines, figures } from './graphics.js';
import { buildStairs } from '../stairs.js';
import { treeGeometry } from '../trees.js';
import { speckleTexture, halftoneTexture } from './env.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export const KLEIN = '#002FA7';
export const DOT = 0.06;                                      // halftone dot pitch on the section cut (m)

export function materials() {
  const M = {
    white: new THREE.MeshStandardMaterial({ color: '#f8f8f7', roughness: 0.86 }),
    floor: new THREE.MeshStandardMaterial({ color: '#d9d9d7', roughness: 0.32, emissive: '#ffb878', emissiveIntensity: 0 }),
    furn: new THREE.MeshStandardMaterial({ color: '#fbfbfb', roughness: 0.72 }),
    frame: new THREE.MeshStandardMaterial({ color: '#eeeeee', roughness: 0.45 }),
    blue: new THREE.MeshStandardMaterial({ color: KLEIN, roughness: 0.55 }),
    cut: new THREE.MeshStandardMaterial({ color: '#55667a', roughness: 0.86 }),
    glass: new THREE.MeshPhysicalMaterial({ color: '#dde4e6', transmission: 0, transparent: true, opacity: 0.14, depthWrite: false, roughness: 0.03, ior: 1.45, thickness: 0.02, envMapIntensity: 1.2, side: THREE.DoubleSide, emissive: '#ffb36b', emissiveIntensity: 0 }),
    ground: new THREE.MeshStandardMaterial({ color: '#ffffff', map: speckleTexture('#e5e5e4'), roughness: 0.95 }),
    tree: new THREE.MeshStandardMaterial({ color: '#e8e7e3', roughness: 0.8 }),      // pale warm armature under the foliage
    // art stair: refined matte architectural plaster for the soffit / ribbons, a slightly brighter honed stone for the
    // treads with a faint warm sheen, so the steps read crisp and spotless under sky light and step LEDs alike
    stair: new THREE.MeshStandardMaterial({ color: '#f7f6f4', roughness: 0.62 }),
    tread: new THREE.MeshPhysicalMaterial({ color: '#faf9f7', roughness: 0.52, sheen: 0.22, sheenRoughness: 0.55, sheenColor: '#fff3e4' }),
    // Step 5 · Craft #4: translucent pale celadon-grey mirror water over a recessed slate-grey stone basin
    water: new THREE.MeshPhysicalMaterial({ color: '#c7d6db', roughness: 0.04, envMapIntensity: 1.5, transparent: true, opacity: 0.72 }),
    pave: new THREE.MeshStandardMaterial({ color: '#f7f7f6', roughness: 0.55 }),
    earth: new THREE.MeshStandardMaterial({ color: '#e6e6e4', roughness: 0.95 }),
    shrub: new THREE.MeshStandardMaterial({ color: '#f6f6f5', roughness: 0.9 }),
  };
  M.ground.map.repeat.set(400, 400);
  return M;
}

const mesh = (geo, mat, { cast = true, recv = true, name } = {}) => { if (!geo) return null; const m = new THREE.Mesh(geo, mat); m.castShadow = cast; m.receiveShadow = recv; if (name) m.name = name; return m; };

// ---------- Step 5 · Craft #4: warm-linen lounger pads (~4 cm, softly rounded) on the white lounger frames ----------
// same local frame as furnitureGeometry's 'lounger': seat box 0…0.30 over the full length, backrest block (0.55 long,
// 0.30…0.62) at the `back` end. The pad covers the seat up to the backrest, plus a slim pad on the backrest top.
export function loungerCushions(list, y0) {
  return null; // Both SPA massage bed (L>=1.5) and French terrace lounge chair (L<1.5) include their own integrated sculpted cushions
}

// ---------- abstract furniture: one or two boxes per piece ----------
// Step 6 · `tallTop` (absolute y, the room's ceiling datum): every 'tall' built-in cabinet runs floor → tallTop − 0.02,
// i.e. floor-to-ceiling, its crisp white top 2 cm under the section cut; without it the legacy 2.25 m height is kept
export function furnitureGeometry(list, y0, { tallTop = null } = {}) {
  const tallH = tallTop !== null ? Math.max(2.25, tallTop - 0.02 - y0) : 2.25;
  const parts = [];
  const T = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3(1, 1, 1);
  let frame;
  const b = (u0, ya, v0, u1, yb, v1) => { const g = box(Math.min(u0, u1), ya, Math.min(v0, v1), Math.max(u0, u1), yb, Math.max(v0, v1)); g.applyMatrix4(frame); parts.push(g); };
  const cyl = (r, ya, yb, seg = 48) => { const g = new THREE.CylinderGeometry(r, r, yb - ya, seg); g.translate(0, (ya + yb) / 2, 0); g.applyMatrix4(frame); parts.push(g.index ? g.toNonIndexed() : g); };
  for (const [t, x, z, L, W, a, back, extra] of list) {
    frame = T.compose(P.set(x, y0, z), Q.setFromEuler(E.set(0, -a, 0)), S).clone();
    const hl = L / 2, hw = W / 2, bv = (back || 1) > 0 ? hw : -hw, s = Math.sign(bv);
    switch (t) {
      case 'sofa': case 'sectional': {
        const d = Math.min(0.24, W * 0.28);
        b(-hl, 0, -hw, hl, 0.4, hw); b(-hl, 0.4, bv - s * d, hl, 0.74, bv); break;
      }
      // ---- Shuangbao Design Slide 1/2/3 Plump Cream Bouclé Cloud Club Armchair on Chunky Wood Cylinder Legs ----
      case 'armchair': {
        const pushG = g => { g.applyMatrix4(frame); parts.push(g.index ? g.toNonIndexed() : g); };
        const baseY = 0.14, seatTop = 0.44, backH = Math.min(0.78, Math.max(0.68, W * 0.86));
        const lx = Math.max(0.16, hl - 0.09), lz = Math.max(0.14, hw - 0.10);
        // 4 signature chunky solid-oak cylindrical legs visible on the flanks + lower recessed timber plinth ring
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
          const leg = new THREE.CylinderGeometry(0.052, 0.048, baseY + 0.14, 16);
          leg.translate(sx * lx, (baseY + 0.14) / 2, sz * lz); pushG(leg);
        }
        const plinth = new RoundedBoxGeometry(L * 0.86, 0.06, W * 0.84, 2, 0.018);
        plinth.translate(0, baseY, 0); pushG(plinth);
        // Deep plump cloud bouclé seat deck (y = 0.16..0.44)
        const seat = new RoundedBoxGeometry(L * 0.86, seatTop - baseY, W * 0.88, 2, 0.075);
        seat.translate(0, (seatTop + baseY) / 2, -s * W * 0.03); pushG(seat);
        // Continuous enveloping plump horseshoe bouclé backrest & thick rounded club armrests (Slides 1, 2, 3!)
        const armW = Math.min(0.18, L * 0.22);
        for (const sx of [-1, 1]) {
          const arm = new RoundedBoxGeometry(armW, backH - baseY - 0.06, W * 0.86, 2, 0.068);
          arm.translate(sx * (hl - armW * 0.5), (backH - 0.06 + baseY) / 2, s * W * 0.02); pushG(arm);
        }
        const backRoll = new RoundedBoxGeometry(L * 0.96, backH - baseY, Math.min(0.24, W * 0.28), 2, 0.078);
        backRoll.translate(0, (backH + baseY) / 2, s * (hw - Math.min(0.12, W * 0.14))); pushG(backRoll);
        // Tilted soft square accent throw cushion resting against the plush back (Slide 3!)
        const pil = new RoundedBoxGeometry(L * 0.44, 0.30, 0.11, 2, 0.038);
        pil.rotateX(-s * 0.24);
        pil.translate(0, seatTop + 0.12, s * (hw - 0.26)); pushG(pil);
        break;
      }
      // ---- Shuangbao Design Beds:
      //   Master (W >= 1.85 m, Slide 8): Extra-Wide Vertically Channeled Headboard + Integrated Bedside Conical Sconces
      //   Guest  (W <  1.85 m, Slide 13): 5-Arch Scalloped Cloud-Wave French Headboard ----
      case 'bed': {
        const pushG = g => { g.applyMatrix4(frame); parts.push(g.index ? g.toNonIndexed() : g); };
        const hbEnd = s * hl; // headboard sits at u = s * hl, foot at -s * hl
        const isMaster = W >= 1.85;
        // Floor-grounded upholstered bed base (flush y=0..0.30, zero floating gap shadow!) + plush rounded mattress
        const base = new RoundedBoxGeometry(L * 0.95, 0.30, W * 0.98, 2, 0.024);
        base.translate(-s * 0.03, 0.15, 0); pushG(base);
        b(-hl * 0.93 - s * 0.03, 0, -hw * 0.96, hl * 0.93 - s * 0.03, 0.12, hw * 0.96);
        const mat = new RoundedBoxGeometry(L * 0.90, 0.22, W * 0.94, 2, 0.044);
        mat.translate(-s * 0.05, 0.40, 0); pushG(mat);
        // Textured bouclé draped duvet + folded top cuff + tailored bed runner
        const duvLen = L * 0.62;
        const duv = new RoundedBoxGeometry(duvLen, 0.085, W * 0.99, 2, 0.036);
        duv.translate(-hbEnd + s * (duvLen * 0.5 + 0.04), 0.515, 0); pushG(duv);
        const cuff = new RoundedBoxGeometry(0.24, 0.095, W * 1.00, 2, 0.038);
        cuff.translate(-hbEnd + s * (duvLen + 0.02), 0.525, 0); pushG(cuff);

        if (isMaster) {
          // Restored French Classical Arched Tufted Upholstered Master Bed (法式轻奢拱形软包大床: carved arched headboard + fluted ribs + Louis XVI finial posts + footboard!)
          const bedH = Math.min(1.48, Math.max(1.28, W * 0.72));
          for (const su of [-1, 1]) for (const sv of [-1, 1]) {
            const leg = new THREE.CylinderGeometry(0.026, 0.016, 0.11, 10);
            leg.translate(su * (hl - 0.10), 0.055, sv * (hw - 0.10)); pushG(leg);
          }
          const foot = new RoundedBoxGeometry(0.08, 0.36, W * 1.00, 2, 0.02);
          foot.translate(-hbEnd + s * 0.04, 0.28, 0); pushG(foot);
          const runner = new RoundedBoxGeometry(0.42, 0.035, W * 1.00, 2, 0.015);
          runner.translate(-hbEnd + s * 0.30, 0.562, 0); pushG(runner);
          const hbW = hw * 1.04, shH = bedH * 0.66;
          const sh = new THREE.Shape();
          sh.moveTo(-hbW, 0.10); sh.lineTo(-hbW, shH);
          sh.quadraticCurveTo(-hbW * 0.92, bedH * 0.94, -hbW * 0.42, bedH * 0.97);
          sh.quadraticCurveTo(0, bedH * 1.03, hbW * 0.42, bedH * 0.97);
          sh.quadraticCurveTo(hbW * 0.92, bedH * 0.94, hbW, shH);
          sh.lineTo(hbW, 0.10); sh.closePath();
          const gArch = new THREE.ExtrudeGeometry(sh, { depth: 0.066, bevelEnabled: true, bevelSize: 0.022, bevelThickness: 0.022, bevelSegments: 2, curveSegments: 22 });
          gArch.rotateY(Math.PI / 2); gArch.translate(hbEnd - s * 0.055 - 0.033, 0, 0); pushG(gArch);
          const nFlutes = 7, fluteW = (W * 0.90) / nFlutes;
          for (let k = 0; k < nFlutes; k++) {
            const vz = -W * 0.45 + (k + 0.5) * fluteW;
            const normV = Math.abs(vz) / hbW;
            const fTop = bedH * (0.94 - normV * normV * 0.20);
            const fl = new RoundedBoxGeometry(0.055, Math.max(0.45, fTop - 0.44), fluteW * 0.86, 2, 0.022);
            fl.translate(hbEnd - s * 0.12, (fTop + 0.44) / 2, vz); pushG(fl);
          }
          for (const sv of [-1, 1]) {
            const post = new THREE.CylinderGeometry(0.026, 0.030, shH - 0.06, 12);
            post.translate(hbEnd - s * 0.06, (shH + 0.06) / 2, sv * (hbW + 0.01)); pushG(post);
            const fin = new THREE.SphereGeometry(0.036, 12, 10);
            fin.translate(hbEnd - s * 0.06, shH + 0.02, sv * (hbW + 0.01)); pushG(fin);
          }
        } else {
          // Slide 13: Romantic 5-Arch Scalloped Cloud-Wave Upholstered French Headboard!
          const hbW = hw * 1.04, bedH = 1.28, sh = new THREE.Shape();
          sh.moveTo(-hbW, 0.08); sh.lineTo(-hbW, bedH - 0.20);
          const nWaves = 5, stepW = (hbW * 2) / nWaves;
          for (let k = 0; k < nWaves; k++) {
            const v0 = -hbW + k * stepW, v1 = v0 + stepW, vm = (v0 + v1) / 2;
            const peak = (k === 2 ? bedH + 0.05 : (k === 1 || k === 3 ? bedH : bedH - 0.07));
            sh.quadraticCurveTo(vm, peak, v1, k === nWaves - 1 ? bedH - 0.20 : bedH - 0.14);
          }
          sh.lineTo(hbW, 0.08); sh.closePath();
          const g = new THREE.ExtrudeGeometry(sh, { depth: 0.08, bevelEnabled: true, bevelSize: 0.026, bevelThickness: 0.026, bevelSegments: 3, curveSegments: 18 });
          g.rotateY(Math.PI / 2); g.translate(hbEnd - s * 0.08 - 0.04, 0, 0); pushG(g);
        }
        // Layered sleeping pillows + angled French throw cushions
        const nPil = W >= 1.4 ? 2 : 1;
        const pw = nPil === 2 ? W * 0.40 : W * 0.65;
        for (let k = 0; k < nPil; k++) {
          const vz = nPil === 2 ? (k === 0 ? -W * 0.23 : W * 0.23) : 0;
          const pil = new RoundedBoxGeometry(0.38, 0.15, pw, 3, 0.055);
          pil.rotateZ(s * 0.20);
          pil.translate(hbEnd - s * 0.32, 0.575, vz); pushG(pil);
          const acc = new RoundedBoxGeometry(0.18, 0.26, pw * 0.72, 3, 0.05);
          acc.rotateZ(s * 0.34);
          acc.translate(hbEnd - s * 0.50, 0.59, vz); pushG(acc);
        }
        break;
      }
      // ---- Shuangbao Design Slide 5/7 Iconic Curved-Back Waterfall-Leg Upholstered Dining Chair ----
      case 'chair': {
        const pushG = g => { g.applyMatrix4(frame); parts.push(g.index ? g.toNonIndexed() : g); };
        const seatY = 0.45, backH = 0.79;
        // Sculptural flared waterfall legs sweeping smoothly down from the rounded backrest (Slide 5 & 7!)
        for (const sx of [-1, 1]) {
          const fLeg = new RoundedBoxGeometry(0.085, seatY, 0.11, 2, 0.022);
          fLeg.translate(sx * (hl - 0.055), seatY / 2, -s * (hw - 0.07)); pushG(fLeg);
          const bLeg = new RoundedBoxGeometry(0.10, backH * 0.86, 0.13, 3, 0.028);
          bLeg.translate(sx * (hl - 0.06), (backH * 0.86) / 2, s * (hw - 0.08)); pushG(bLeg);
        }
        // Plush rounded seat deck
        const seat = new RoundedBoxGeometry(L * 0.94, 0.10, W * 0.90, 3, 0.036);
        seat.translate(0, seatY, 0); pushG(seat);
        // Wrap-around sculptural curved backrest & curved side armrests
        const back = new RoundedBoxGeometry(L * 0.96, backH - seatY + 0.06, 0.10, 3, 0.040);
        back.translate(0, (backH + seatY - 0.04) / 2, s * (hw - 0.06)); pushG(back);
        for (const sx of [-1, 1]) {
          const arm = new RoundedBoxGeometry(0.085, 0.24, W * 0.62, 3, 0.032);
          arm.translate(sx * (hl - 0.05), seatY + 0.14, s * 0.04); pushG(arm);
        }
        break;
      }
      case 'seat': {
        const pushG = g => { g.applyMatrix4(frame); parts.push(g.index ? g.toNonIndexed() : g); };
        const seat = new RoundedBoxGeometry(L, 0.14, W, 3, 0.04);
        seat.translate(0, 0.39, 0); pushG(seat);
        for (const sx of [-1, 1]) {
          const leg = new RoundedBoxGeometry(0.12, 0.34, W * 0.84, 2, 0.02);
          leg.translate(sx * (hl - 0.14), 0.17, 0); pushG(leg);
        }
        break;
      }
      case 'table': {
        const pushG = g => { g.applyMatrix4(frame); parts.push(g.index ? g.toNonIndexed() : g); };
        const top = new RoundedBoxGeometry(L, 0.06, W, 2, 0.016);
        top.translate(0, 0.73, 0); pushG(top);
        for (const sx of [-1, 1]) {
          const ped = new THREE.CylinderGeometry(Math.min(0.16, hw * 0.42), Math.min(0.20, hw * 0.48), 0.70, 20);
          ped.translate(sx * hl * 0.56, 0.35, 0); pushG(ped);
        }
        break;
      }
      // ---- Shuangbao Design Slide 5 Formal Round Marble Dining Table + Elevated Lazy Susan (转盘) + Fluted Pedestal + Floral Vessel ----
      case 'roundDining': {
        const pushG = g => { g.applyMatrix4(frame); parts.push(g.index ? g.toNonIndexed() : g); };
        const R = L / 2;
        cyl(R, 0.71, 0.76, 56);                                                   // beveled round marble dining top
        cyl(R * 0.50, 0.76, 0.805, 44);                                           // integrated rotating Lazy Susan (转盘)
        cyl(R * 0.34, 0, 0.06, 36);                                               // recessed plinth base
        cyl(R * 0.25, 0.06, 0.71, 32);                                            // chunky central cylindrical pedestal
        // Sculpted fluted vertical ribs around pedestal
        for (let k = 0; k < 14; k++) {
          const ang = (k * Math.PI * 2) / 14;
          const rib = new THREE.CylinderGeometry(0.024, 0.024, 0.63, 8);
          rib.translate(Math.cos(ang) * R * 0.25, 0.385, Math.sin(ang) * R * 0.25); pushG(rib);
        }
        // Sculptural ceramic floral vase centerpiece on Lazy Susan
        const vase = new THREE.CylinderGeometry(0.065, 0.10, 0.22, 16);
        vase.translate(0, 0.915, 0); pushG(vase);
        break;
      }
      case 'roundTable': cyl(Math.min(L, W) / 2, 0.69, 0.74, 36); cyl(Math.min(L, W) * 0.14, 0, 0.69, 20); break;
      case 'roundCoffee': {
        const R = Math.min(L, W) / 2;
        cyl(R, 0.34, 0.39, 36);
        cyl(R * 0.36, 0, 0.34, 20);
        break;
      }
      // ---- Shuangbao Design Slide 1/2 Organic Sculptural Oval Marble Slab Coffee Table + Ceramic Art Vessels ----
      case 'coffee': {
        const pushG = g => { g.applyMatrix4(frame); parts.push(g.index ? g.toNonIndexed() : g); };
        // Smooth organic oval stone slab tabletop (y = 0.32..0.375)
        const top = new THREE.CylinderGeometry(1, 1, 0.055, 44);
        top.scale(hl, 1, hw); top.translate(0, 0.348, 0); pushG(top);
        // Faceted slanted architectural stone slab pedestal base (Slide 2!)
        for (const sx of [-1, 1]) {
          const slab = new RoundedBoxGeometry(0.11, 0.32, W * 0.56, 2, 0.015);
          slab.rotateY(sx * 0.28);
          slab.translate(sx * hl * 0.42, 0.16, 0); pushG(slab);
        }
        // Sculptural organic ceramic vessels on top
        const v1 = new THREE.CylinderGeometry(0.085, 0.055, 0.18, 16);
        v1.translate(hl * 0.24, 0.465, -hw * 0.12); pushG(v1);
        const v2 = new THREE.CylinderGeometry(0.052, 0.068, 0.12, 14);
        v2.translate(-hl * 0.12, 0.435, hw * 0.14); pushG(v2);
        break;
      }
      // ---- Shuangbao Design Slide 4 / TV Console: Floor-Grounded French Paneled Console + Cantilevered Stone Top ----
      case 'console': {
        const pushG = g => { g.applyMatrix4(frame); parts.push(g.index ? g.toNonIndexed() : g); };
        const cH = extra === 'westKitchen' ? 0.95 : (L >= 2.0 ? 0.68 : 0.78);
        // Solid floor-flush base carcass (y = 0 .. cH - 0.045, zero undercut gap shadow!)
        b(-hl, 0, -hw, hl, cH - 0.045, hw);
        // Front French shaker recessed door panels along the room-facing side (-s * hw)
        const nD = Math.max(2, Math.round(L / 0.56)), dw = (L - 0.08) / nD;
        const fz = -s * (hw + 0.008);
        for (let k = 0; k < nD; k++) {
          const u0 = -hl + 0.04 + k * dw + 0.025, u1 = -hl + 0.04 + (k + 1) * dw - 0.025;
          b(u0, 0.13, fz - 0.007, u1, 0.16, fz + 0.007);
          b(u0, cH - 0.12, fz - 0.007, u1, cH - 0.09, fz + 0.007);
          b(u0, 0.16, fz - 0.007, u0 + 0.03, cH - 0.12, fz + 0.007);
          b(u1 - 0.03, 0.16, fz - 0.007, u1, cH - 0.12, fz + 0.007);
        }
        // Thick cantilevered beveled stone top
        const top = new RoundedBoxGeometry(L + 0.02, 0.05, W + 0.02, 2, 0.012);
        top.translate(0, cH - 0.022, 0); pushG(top);
        break;
      }
      // ---- Shuangbao Design Slide 10/11 Luxury French Bathroom Vanity:
      //      Thick Mitered Marble Apron + Geometric Diamond-Parquetry Oak Fronts + Bridge Faucet + Tall Mirror + Sconces ----
      case 'vanity': {
        const pushG = g => { g.applyMatrix4(frame); parts.push(g.index ? g.toNonIndexed() : g); };
        const vH = 0.84, apronH = 0.16;
        // Floor-flush warm oak vanity cabinet carcass (y = 0 .. vH - apronH, zero floating undercut shadow!)
        b(-hl + 0.01, 0, -hw + 0.01, hl - 0.01, vH - apronH, hw - 0.01);
        // Geometric diamond-parquetry front trim panels (Slide 11 signature oak millwork!)
        const fz = -s * (hw - 0.012);
        const nPan = Math.max(2, Math.round(L / 0.52)), pw = (L - 0.08) / nPan;
        for (let k = 0; k < nPan; k++) {
          const u0 = -hl + 0.04 + k * pw + 0.02, u1 = -hl + 0.04 + (k + 1) * pw - 0.02;
          b(u0, 0.15, fz - 0.008, u1, vH - apronH - 0.03, fz + 0.008);
          // Delicate brass cabinet knob
          const knob = new THREE.SphereGeometry(0.016, 10, 8);
          knob.translate((u0 + u1) / 2, vH - apronH - 0.14, fz - s * 0.016); pushG(knob);
        }
        // Signature thick mitered marble apron countertop (Slide 10 & 11!)
        const apron = new RoundedBoxGeometry(L + 0.01, apronH, W + 0.01, 2, 0.010);
        apron.translate(0, vH - apronH / 2, 0); pushG(apron);
        // Undermount basin rim(s) + traditional French cross-handle bridge faucet(s)
        const nSink = L >= 1.45 ? 2 : 1;
        for (let k = 0; k < nSink; k++) {
          const uc = nSink === 2 ? (k === 0 ? -hl * 0.45 : hl * 0.45) : 0;
          b(uc - 0.24, vH, -hw * 0.35, uc + 0.24, vH + 0.012, hw * 0.35);
          const sp = new THREE.CylinderGeometry(0.014, 0.018, 0.18, 12);
          sp.translate(uc, vH + 0.09, s * (hw - 0.10)); pushG(sp);
          const arc = new THREE.TorusGeometry(0.065, 0.010, 8, 16, Math.PI);
          arc.rotateY(Math.PI / 2); arc.translate(uc, vH + 0.18, s * (hw - 0.165)); pushG(arc);
        }
        // Tall recessed-frame French vanity mirror + paired vertical fluted-glass wall sconces ONLY on full bathroom vanities (L >= 0.85, Slide 11!)
        if (L >= 0.85) {
          const mz = s * (hw - 0.018), mh0 = vH + 0.16, mh1 = vH + 1.28, mw = hl * 0.86, ft = 0.036;
          // Recessed mirror backing + raised 4-sided picture frame bezel so it reads unmistakably as a framed vanity mirror!
          b(-mw + ft, mh0 + ft, mz - 0.008, mw - ft, mh1 - ft, mz + 0.008);
          b(-mw, mh0, mz - 0.018, mw, mh0 + ft, mz + 0.018);
          b(-mw, mh1 - ft, mz - 0.018, mw, mh1, mz + 0.018);
          b(-mw, mh0 + ft, mz - 0.018, -mw + ft, mh1 - ft, mz + 0.018);
          b(mw - ft, mh0 + ft, mz - 0.018, mw, mh1 - ft, mz + 0.018);
          for (const su of [-1, 1]) {
            const sc = new THREE.CylinderGeometry(0.020, 0.020, 0.30, 12);
            sc.translate(su * Math.min(hl * 0.92, hl - 0.05), vH + 0.84, mz - s * 0.042); pushG(sc);
          }
        }
        break;
      }
      // ---- French Luxury Fluted Stone Water Bar Island (L>=2.2 & W>=0.85: fluted apron + cantilevered marble counter + undermount sink + tall gooseneck faucet) ----
      case 'low': {
        if (L >= 2.2 && W >= 0.85) {
          const pushG = g => { g.applyMatrix4(frame); parts.push(g.index ? g.toNonIndexed() : g); };
          const barH = 0.88;
          // Floor-grounded main island carcass (y = 0 .. barH - 0.06, zero undercut shadow gap!)
          b(-hl + 0.04, 0, -hw + 0.04, hl - 0.04, barH - 0.06, hw - 0.20);
          // Classic French vertical fluted/reeded stone ribs along the guest-facing front apron & rounded end flanks!
          const ribPitch = 0.065, nRibs = Math.max(8, Math.floor((L - 0.12) / ribPitch));
          for (let k = 0; k <= nRibs; k++) {
            const u = -hl + 0.06 + ((L - 0.12) * k) / nRibs;
            const rib = new THREE.CylinderGeometry(0.022, 0.022, barH - 0.16, 10);
            rib.translate(u, (barH - 0.06 + 0.10) / 2, hw - 0.195); pushG(rib);
          }
          // Rounded French fluted bullnose end columns
          for (const su of [-1, 1]) {
            const endCyl = new THREE.CylinderGeometry(hw * 0.72, hw * 0.72, barH - 0.16, 20);
            endCyl.scale(0.32, 1, 1);
            endCyl.translate(su * (hl - 0.04), (barH - 0.06 + 0.10) / 2, -0.08); pushG(endCyl);
          }
          // Thick cantilevered French marble countertop with stepped bullnose edge (overhanging toward bar stools!)
          const top1 = new RoundedBoxGeometry(L, 0.055, W, 2, 0.014);
          top1.translate(0, barH - 0.028, 0); pushG(top1);
          const trim = new RoundedBoxGeometry(L + 0.02, 0.022, W + 0.02, 2, 0.008);
          trim.translate(0, barH - 0.062, 0); pushG(trim);
          // Integrated recessed stone bar sink rim + graceful tall French gooseneck faucet + bridge handles
          b(-0.29, barH, -hw + 0.14, 0.29, barH + 0.014, -hw + 0.54);
          const spoutBase = new THREE.CylinderGeometry(0.022, 0.026, 0.24, 14);
          spoutBase.translate(0, barH + 0.12, -hw + 0.12); pushG(spoutBase);
          const gooseneck = new THREE.TorusGeometry(0.085, 0.012, 10, 18, Math.PI);
          gooseneck.rotateY(Math.PI / 2);
          gooseneck.translate(0, barH + 0.24, -hw + 0.205); pushG(gooseneck);
          for (const su of [-0.09, 0.09]) {
            const knob = new THREE.CylinderGeometry(0.016, 0.020, 0.065, 10);
            knob.translate(su, barH + 0.032, -hw + 0.12); pushG(knob);
          }
        } else if (extra === 'sink') {
          // Laundry Utility Sink Counter (家政间水池柜: recessed plinth + French paneled doors + stone countertop + recessed utility basin + tall gooseneck faucet)
          const pushG = g => { g.applyMatrix4(frame); parts.push(g.index ? g.toNonIndexed() : g); };
          const cH = 0.85;
          b(-hl, 0, -hw, hl, cH - 0.045, hw);
          const fz = -s * (hw + 0.005);
          const nD = Math.max(2, Math.round(L / 0.54)), dw = (L - 0.06) / nD;
          for (let k = 0; k < nD; k++) {
            const u0 = -hl + 0.03 + k * dw + 0.02, u1 = -hl + 0.03 + (k + 1) * dw - 0.02;
            b(u0, 0.13, fz - 0.006, u1, cH - 0.08, fz + 0.006);
          }
          // Stone countertop + recessed sink surround + tall gooseneck utility faucet
          const top = new RoundedBoxGeometry(L + 0.01, 0.048, W + 0.01, 2, 0.010);
          top.translate(0, cH - 0.024, 0); pushG(top);
          // Raised basin rim frame (open recessed center reads clearly as a laundry sink!)
          const sx = 0, bw = Math.min(0.32, hl * 0.56), bd = Math.min(0.21, hw * 0.62), rt = 0.03;
          b(sx - bw, cH, -bd, sx + bw, cH + 0.016, -bd + rt);
          b(sx - bw, cH, bd - rt, sx + bw, cH + 0.016, bd);
          b(sx - bw, cH, -bd, sx - bw + rt, cH + 0.016, bd);
          b(sx + bw - rt, cH, -bd, sx + bw, cH + 0.016, bd);
          const sp = new THREE.CylinderGeometry(0.016, 0.020, 0.22, 12);
          sp.translate(sx, cH + 0.11, s * (hw - 0.09)); pushG(sp);
          const arc = new THREE.TorusGeometry(0.075, 0.011, 8, 16, Math.PI);
          arc.rotateY(Math.PI / 2); arc.translate(sx, cH + 0.22, s * (hw - 0.165)); pushG(arc);
        } else {
          b(-hl, 0, -hw, hl, 0.82, hw);
        }
        break;
      }
      // ---- Shuangbao Design French Custom Millwork Cabinetry (法式定制顶柜: shadow plinth + stepped crown + paneled doors + pulls) ----
      // Supports optional 8th parameter `extra`: number > 0 rounds back-right corner, or `'h:<meters>'` sets custom top height!
      case 'tall': {
        const curTallH = (typeof extra === 'string' && extra.startsWith('h:')) ? parseFloat(extra.slice(2)) : tallH;
        const cr = typeof extra === 'number' && extra > 0.02 ? Math.min(extra, hl * 0.8, hw * 0.95) : 0;
        if (cr > 0) {
          const pushG = g => { g.applyMatrix4(frame); parts.push(g.index ? g.toNonIndexed() : g); };
          const makeRoundedRect = (u0, u1, v0, v1, rad, y0c, y1c) => {
            const sh = new THREE.Shape();
            // Shape lives in (x=u, y=-v) so after rotateX(-PI/2), shape (u, -v) maps to 3D (u, 0, v)!
            if (s > 0) {
              const r = Math.min(rad, u1 - u0 - 0.02, v1 - v0 - 0.02);
              sh.moveTo(u0, -v0);
              sh.lineTo(u1, -v0);
              sh.lineTo(u1, -(v1 - r));
              sh.absarc(u1 - r, -(v1 - r), r, 0, -Math.PI / 2, true);
              sh.lineTo(u0, -v1);
              sh.closePath();
            } else {
              const r = Math.min(rad, u1 - u0 - 0.02, v1 - v0 - 0.02);
              sh.moveTo(u0, -v1);
              sh.lineTo(u1, -v1);
              sh.lineTo(u1, -(v0 + r));
              sh.absarc(u1 - r, -(v0 + r), r, 0, Math.PI / 2, false);
              sh.lineTo(u0, -v0);
              sh.closePath();
            }
            const g = new THREE.ExtrudeGeometry(sh, { depth: y1c - y0c, bevelEnabled: false, curveSegments: 16 });
            g.rotateX(-Math.PI / 2);
            g.translate(0, y0c, 0);
            pushG(g);
          };
          makeRoundedRect(-hl, hl, -hw, hw, cr, 0, curTallH - 0.08);
          makeRoundedRect(-hl - 0.008, hl + 0.008, -hw - 0.012, hw + 0.004, cr, curTallH - 0.08, curTallH);
        } else {
          b(-hl, 0, -hw, hl, curTallH - 0.08, hw);                                  // floor-flush cabinet body (zero plinth gap!)
          b(-hl - 0.008, curTallH - 0.08, -hw - 0.012, hl + 0.008, curTallH, hw + 0.012); // stepped top French crown cornice
        }
        // Recessed French boiserie door stiles & rails + slender vertical pulls on room-facing front (-s * hw)
        const fz = -s * (hw + 0.007);
        const nDoors = Math.max(1, Math.round(L / 0.52)), dw = (L - 0.04) / nDoors;
        for (let k = 0; k < nDoors; k++) {
          const u0 = -hl + 0.02 + k * dw + 0.022, u1 = -hl + 0.02 + (k + 1) * dw - 0.022;
          if (u1 - u0 > 0.16) {
            const mw = 0.028;
            b(u0, 0.14, fz - 0.006, u1, 0.14 + mw, fz + 0.006);
            b(u0, curTallH - 0.16 - mw, fz - 0.006, u1, curTallH - 0.16, fz + 0.006);
            b(u0, 0.14 + mw, fz - 0.006, u0 + mw, curTallH - 0.16 - mw, fz + 0.006);
            b(u1 - mw, 0.14 + mw, fz - 0.006, u1, curTallH - 0.16 - mw, fz + 0.006);
            // Mid chair-rail transom & slender vertical architectural pull
            b(u0 + mw, 0.88, fz - 0.006, u1 - mw, 0.91, fz + 0.006);
            const pu = (k % 2 === 0) ? u1 - 0.042 : u0 + 0.042;
            b(pu - 0.007, 0.96, fz - s * 0.012, pu + 0.007, 1.30, fz - s * 0.022);
          }
        }
        break;
      }
      case 'tub': case 'sanitary': b(-hl, 0, -hw, hl, 0.45, hw); break;
      case 'rug': b(-hl, 0.005, -hw, hl, 0.024, hw); break;
      case 'snooker': b(-hl, 0.74, -hw, hl, 0.84, hw); b(-hl * 0.7, 0, -hw * 0.55, hl * 0.7, 0.74, hw * 0.55); break;
      // ---- Sculpted white-model sports cars: variant 1 = Porsche 911 (992) fastback coupé, variant 2 = Lamborghini Huracán EVO wedge supercar ----
      case 'car': {
        const variant = Math.abs(back || 1);
        const dir = (back || 1) < 0 ? -1 : 1; // +1: nose at local -u (faces garage driving lane when a = PI/2)
        const pushGeo = g => { g.applyMatrix4(frame); parts.push(g.index ? g.toNonIndexed() : g); };
        const extrudeSide = (pts, width, bevel = 0.035, vCenter = 0, smooth = false) => {
          const ordered = dir > 0 ? pts : [...pts].reverse();
          const v2 = ordered.map(([uf, yv]) => new THREE.Vector2(uf * hl * dir, yv));
          const sh = new THREE.Shape();
          if (smooth && v2.length >= 4) {
            sh.moveTo(v2[0].x, v2[0].y);
            for (let i = 0; i < v2.length; i++) {
              const p0 = v2[i], p1 = v2[(i + 1) % v2.length];
              const mid = new THREE.Vector2((p0.x + p1.x) / 2, (p0.y + p1.y) / 2);
              if (i === 0) sh.moveTo(mid.x, mid.y);
              else sh.quadraticCurveTo(p0.x, p0.y, mid.x, mid.y);
            }
            const firstMid = new THREE.Vector2((v2[0].x + v2[1].x) / 2, (v2[0].y + v2[1].y) / 2);
            sh.quadraticCurveTo(v2[0].x, v2[0].y, firstMid.x, firstMid.y);
            sh.closePath();
          } else {
            v2.forEach((p, idx) => { if (idx === 0) sh.moveTo(p.x, p.y); else sh.lineTo(p.x, p.y); });
            sh.closePath();
          }
          const depth = Math.max(0.02, width - 2 * bevel);
          const g = new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 3, curveSegments: 20 });
          g.translate(0, 0, vCenter - depth / 2);
          pushGeo(g);
        };
        const addWheel = (uf, vSide, r = 0.335, w = 0.27) => {
          const u = uf * hl * dir;
          const tire = new THREE.CylinderGeometry(r, r, w, 28);
          tire.rotateX(Math.PI / 2); tire.translate(u, r, vSide); pushGeo(tire);
          const rim = new THREE.CylinderGeometry(r * 0.64, r * 0.64, w + 0.016, 22);
          rim.rotateX(Math.PI / 2); rim.translate(u, r, vSide); pushGeo(rim);
          const hub = new THREE.CylinderGeometry(r * 0.22, r * 0.22, w + 0.036, 14);
          hub.rotateX(Math.PI / 2); hub.translate(u, r, vSide); pushGeo(hub);
          // 5 architectural spokes on the outer wheel face
          const faceV = vSide + Math.sign(vSide) * (w * 0.5 + 0.012);
          for (let k = 0; k < 5; k++) {
            const ang = (k * Math.PI * 2) / 5;
            const sp = new THREE.BoxGeometry(r * 0.54, 0.036, 0.018);
            sp.rotateZ(ang);
            sp.translate(u + Math.cos(ang) * r * 0.31, r + Math.sin(ang) * r * 0.31, faceV);
            pushGeo(sp);
          }
        };
        if (variant >= 2) {
          // Variant 2: Lamborghini Huracán EVO (mid-engine low wedge supercar, H ≈ 1.165 m, long wheelbase, sharp tapered nose)
          // Tapered full-length center fuselage (extends slightly ahead/behind the side pods for sculpted plan curvature)
          extrudeSide([
            [-1.00, 0.13], [-0.95, 0.33], [-0.78, 0.49], [-0.52, 0.63], [-0.26, 0.72],
            [0.36, 0.77], [0.88, 0.79], [1.00, 0.71], [0.98, 0.33], [0.88, 0.16], [-0.92, 0.13],
          ], W * 0.68, 0.045, 0, false);
          // Wider sculpted main wedge chassis body (tapered at nose & tail)
          extrudeSide([
            [-0.94, 0.14], [-0.88, 0.38], [-0.66, 0.58], [-0.36, 0.70],
            [0.36, 0.76], [0.86, 0.78], [0.95, 0.66], [0.94, 0.32], [0.85, 0.16], [-0.86, 0.14],
          ], W * 0.88, 0.042, 0, false);
          // Cab-forward single-line angular cockpit & buttress spine (two-step width taper for sleek greenhouse)
          extrudeSide([
            [-0.54, 0.60], [-0.14, 1.12], [-0.01, 1.165], [0.20, 1.145], [0.56, 0.95], [0.86, 0.78], [0.86, 0.62],
          ], W * 0.64, 0.042, 0, false);
          extrudeSide([
            [-0.44, 0.72], [-0.12, 1.13], [0.00, 1.168], [0.18, 1.15], [0.52, 0.97], [0.78, 0.81], [0.78, 0.70],
          ], W * 0.50, 0.036, 0, false);
          // Wide front fenders & dramatic mid-engine rear intake haunches
          for (const sd of [-1, 1]) {
            extrudeSide([
              [-0.88, 0.18], [-0.80, 0.52], [-0.58, 0.68], [-0.34, 0.66], [-0.28, 0.24],
            ], W * 0.15, 0.032, sd * (hw - W * 0.10), true);
            extrudeSide([
              [0.16, 0.22], [0.26, 0.75], [0.60, 0.83], [0.90, 0.75], [0.93, 0.34], [0.84, 0.20],
            ], W * 0.17, 0.032, sd * (hw - W * 0.11), true);
            // Slim aero wing mirror
            b(-0.30 * hl * dir, 0.74, sd * (hw * 0.84), -0.23 * hl * dir, 0.795, sd * (hw + 0.055));
            // Wide supercar wheels (long mid-engine wheelbase)
            addWheel(-0.58, sd * (hw - 0.14), 0.33, 0.26);
            addWheel(0.57, sd * (hw - 0.155), 0.34, 0.30);
          }
          // Front aero splitter, low sculpted GT rear wing & rear louvers/diffuser
          b(-1.01 * hl * dir, 0.11, -hw * 0.88, -0.84 * hl * dir, 0.148, hw * 0.88);
          b(0.84 * hl * dir, 0.865, -hw * 0.84, 0.99 * hl * dir, 0.90, hw * 0.84);
          for (const sd of [-1, 1]) {
            b(0.85 * hl * dir, 0.76, sd * (hw * 0.30), 0.93 * hl * dir, 0.87, sd * (hw * 0.35));
            b(0.83 * hl * dir, 0.83, sd * (hw * 0.82), 1.00 * hl * dir, 0.925, sd * (hw * 0.86));
          }
          for (const vf of [-0.46, -0.16, 0.16, 0.46]) {
            b(0.88 * hl * dir, 0.14, vf * hw - 0.018, 0.98 * hl * dir, 0.29, vf * hw + 0.018);
          }
        } else {
          // Variant 1: Porsche 911 (992) Carrera Coupé (organic curved nose, iconic flyline fastback, wide rear hips, H ≈ 1.30 m)
          // Smoothly curved tapered inner fuselage (creates organic rounded plan-view nose & tail!)
          extrudeSide([
            [-1.00, 0.16], [-0.97, 0.38], [-0.84, 0.57], [-0.62, 0.66], [-0.38, 0.73],
            [0.44, 0.83], [0.84, 0.82], [0.97, 0.68], [1.00, 0.42], [0.90, 0.18], [-0.90, 0.15],
          ], W * 0.66, 0.055, 0, true);
          // Main smoothly sculpted widebody lower hull
          extrudeSide([
            [-0.93, 0.16], [-0.89, 0.42], [-0.74, 0.60], [-0.44, 0.71],
            [0.46, 0.82], [0.86, 0.80], [0.94, 0.64], [0.94, 0.36], [0.84, 0.18], [-0.84, 0.16],
          ], W * 0.86, 0.052, 0, true);
          // Iconic curved 911 flyline cabin & sweeping fastback greenhouse (smooth spline!)
          extrudeSide([
            [-0.44, 0.68], [-0.28, 1.04], [-0.11, 1.24], [0.06, 1.30], [0.25, 1.275],
            [0.48, 1.14], [0.70, 0.96], [0.88, 0.81], [0.86, 0.68],
          ], W * 0.62, 0.052, 0, true);
          // Sculpted round frog-eye front fenders & signature 911 widebody rear hips
          for (const sd of [-1, 1]) {
            extrudeSide([
              [-0.88, 0.20], [-0.80, 0.60], [-0.58, 0.74], [-0.34, 0.70], [-0.28, 0.26],
            ], W * 0.17, 0.042, sd * (hw - W * 0.11), true);
            extrudeSide([
              [0.16, 0.24], [0.28, 0.80], [0.58, 0.87], [0.88, 0.78], [0.93, 0.40], [0.84, 0.22],
            ], W * 0.20, 0.042, sd * (hw - W * 0.115), true);
            // Slim teardrop side mirror
            b(-0.32 * hl * dir, 0.80, sd * (hw * 0.80), -0.25 * hl * dir, 0.86, sd * (hw + 0.048));
            // Classic 911 wheelbase wheels with 5-spoke rims
            addWheel(-0.56, sd * (hw - 0.135), 0.335, 0.25);
            addWheel(0.52, sd * (hw - 0.15), 0.34, 0.29);
          }
          // Subtle chin lip + integrated curved 911 rear ducktail lip
          b(-0.98 * hl * dir, 0.13, -hw * 0.80, -0.82 * hl * dir, 0.165, hw * 0.80);
          b(0.84 * hl * dir, 0.80, -hw * 0.72, 0.95 * hl * dir, 0.845, hw * 0.72);
        }
        break;
      }
      // Luxury SPA Massage Bed / Treatment Table (L >= 1.5 m: sculpted curved spa base + contoured mattress + bolster + U-headrest)
      // vs compact outdoor terrace lounge chair (L < 1.5 m)
      case 'lounger': {
        const k = s > 0 ? 1 : -1;
        if (L >= 1.5) {
          const pushG = g => { g.applyMatrix4(frame); parts.push(g.index ? g.toNonIndexed() : g); };
          // 1. Sculpted inward-curving pedestal wood/stone spa base (inset from edges for therapist toe-kick)
          {
            const sh = new THREE.Shape();
            const bl = hl * 0.78, bw = hw * 0.80, r = Math.min(0.20, bw * 0.85);
            sh.moveTo(-bl + r, -bw); sh.lineTo(bl - r, -bw);
            sh.quadraticCurveTo(bl, -bw, bl, -bw + r); sh.lineTo(bl, bw - r);
            sh.quadraticCurveTo(bl, bw, bl - r, bw); sh.lineTo(-bl + r, bw);
            sh.quadraticCurveTo(-bl, bw, -bl, bw - r); sh.lineTo(-bl, -bw + r);
            sh.quadraticCurveTo(-bl, -bw, -bl + r, -bw); sh.closePath();
            const baseLower = new THREE.ExtrudeGeometry(sh, { depth: 0.16, bevelEnabled: false, curveSegments: 16 });
            baseLower.rotateX(Math.PI / 2); baseLower.translate(0, 0.16, 0); pushG(baseLower);
          }
          // Twin curved sculptural arch columns supporting the massage deck (leaving open towel-shelf niche in center)
          for (const su of [-1, 1]) {
            const col = new THREE.CylinderGeometry(hw * 0.56, hw * 0.64, 0.34, 24);
            col.scale(0.85, 1, 1);
            col.translate(su * hl * 0.44, 0.31, 0); pushG(col);
          }
          // Under-deck plinth beam + recessed curved spa shelf
          {
            const deck = new RoundedBoxGeometry(L * 0.88, 0.06, W * 0.90, 2, 0.018);
            deck.translate(0, 0.47, 0); pushG(deck);
            const shelf = new RoundedBoxGeometry(L * 0.42, 0.032, W * 0.64, 2, 0.01);
            shelf.translate(0, 0.28, 0); pushG(shelf);
          }
          // 2. Plush rounded ergonomic spa mattress (y = 0.50..0.64)
          {
            const mat = new RoundedBoxGeometry(L * 0.96, 0.14, W * 0.98, 4, 0.045);
            mat.translate(0, 0.57, 0); pushG(mat);
          }
          // 3. Gently elevated contoured backrest section + ergonomic U-shaped face-cradle pillow at head end (k * hl)
          {
            const hdLen = L * 0.28;
            const headPad = new RoundedBoxGeometry(hdLen, 0.075, W * 0.92, 3, 0.032);
            headPad.rotateZ(-k * 0.16);
            headPad.translate(k * (hl - hdLen * 0.54), 0.665, 0); pushG(headPad);
            // U-shaped crescent face cradle cushion + cylindrical bolster pillow near foot/knee
            const cradle = new THREE.TorusGeometry(0.115, 0.038, 12, 24, Math.PI * 1.45);
            cradle.rotateX(Math.PI / 2); cradle.rotateY(k > 0 ? Math.PI * 0.22 : -Math.PI * 0.78);
            cradle.translate(k * (hl - 0.17), 0.715, 0); pushG(cradle);
            const bolster = new THREE.CylinderGeometry(0.068, 0.068, W * 0.82, 18);
            bolster.rotateX(Math.PI / 2); bolster.translate(-k * hl * 0.42, 0.695, 0); pushG(bolster);
          }
        } else {
          // 3F French Outdoor Terrace Bentwood & Woven-Back Lounge Armchair (法式弯木藤编露台休闲单人椅)
          const pushG = g => { g.applyMatrix4(frame); parts.push(g.index ? g.toNonIndexed() : g); };
          const lx = Math.max(0.18, hl - 0.07), lz = Math.max(0.18, hw - 0.07);
          const seatY = 0.34, backH = 0.78;
          // 4 gently splayed tapered teak outdoor legs + lower cross-stretcher rails
          for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
            const leg = new THREE.CylinderGeometry(0.020, 0.014, seatY + 0.02, 10);
            leg.rotateZ(-sx * 0.08); leg.rotateX(sz * 0.08);
            leg.translate(sx * lx, (seatY + 0.02) / 2, sz * lz); pushG(leg);
          }
          b(-lx, 0.14, -lz, lx, 0.165, -lz + 0.025); b(-lx, 0.14, lz - 0.025, lx, 0.165, lz);
          b(-lx, 0.14, -lz, -lx + 0.025, 0.165, lz); b(lx - 0.025, 0.14, -lz, lx, 0.165, lz);
          // Rounded curved bentwood seat ring frame
          const seatFrame = new RoundedBoxGeometry(L * 0.90, 0.055, W * 0.88, 3, 0.022);
          seatFrame.translate(0, seatY, 0); pushG(seatFrame);
          // Plush thick Sunbrella outdoor seat cushion + reclined lumbar cushion
          const cushion = new RoundedBoxGeometry(L * 0.82, 0.11, W * 0.80, 3, 0.042);
          cushion.translate(0, seatY + 0.075, -s * 0.02); pushG(cushion);
          const backPad = new RoundedBoxGeometry(L * 0.68, 0.34, 0.11, 3, 0.042);
          backPad.rotateX(s * 0.24);
          backPad.translate(0, seatY + 0.27, s * (hw - 0.16)); pushG(backPad);
          // Iconic sweeping C-curve French bentwood horseshoe backrest/armrest rail + open vertical rattan spindles!
          const R = Math.min(hl, hw) * 0.96, nSeg = 14;
          const aStart = s > 0 ? -0.15 : Math.PI - 0.15, aEnd = s > 0 ? Math.PI + 0.15 : 2 * Math.PI + 0.15;
          for (let i = 0; i <= nSeg; i++) {
            const t = i / nSeg, ang = aStart + (aEnd - aStart) * t;
            const px = Math.cos(ang) * hl * 0.94, pz = Math.sin(ang) * hw * 0.94;
            const hTop = backH - Math.pow(Math.abs(t - 0.5) * 2, 1.8) * 0.18;
            // Vertical open French bistro/rattan spindle
            const spind = new THREE.CylinderGeometry(0.011, 0.011, hTop - seatY, 8);
            spind.translate(px, (hTop + seatY) / 2, pz); pushG(spind);
            // Continuous curved top bentwood rail segment
            if (i > 0) {
              const t0 = (i - 1) / nSeg, ang0 = aStart + (aEnd - aStart) * t0;
              const p0x = Math.cos(ang0) * hl * 0.94, p0z = Math.sin(ang0) * hw * 0.94;
              const h0 = backH - Math.pow(Math.abs(t0 - 0.5) * 2, 1.8) * 0.18;
              const segLen = Math.hypot(px - p0x, hTop - h0, pz - p0z);
              const railCyl = new THREE.CylinderGeometry(0.022, 0.022, segLen + 0.01, 10);
              const vA = new THREE.Vector3(p0x, h0, p0z), vB = new THREE.Vector3(px, hTop, pz);
              const midV = vA.clone().add(vB).multiplyScalar(0.5);
              const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), vB.clone().sub(vA).normalize());
              railCyl.applyMatrix4(new THREE.Matrix4().compose(midV, q, new THREE.Vector3(1, 1, 1)));
              pushG(railCyl);
            }
          }
        }
        break;
      }
      // ---- Shuangbao Design Slide 13 Slender-Leg Two-Drawer French Nightstand + Mushroom Dome Lamp ----
      case 'night': {
        const pushG = g => { g.applyMatrix4(frame); parts.push(g.index ? g.toNonIndexed() : g); };
        const nH = 0.54, legH = 0.14;
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
          const leg = new THREE.CylinderGeometry(0.014, 0.011, legH, 8);
          leg.translate(sx * (hl - 0.04), legH / 2, sz * (hw - 0.04)); pushG(leg);
        }
        const cab = new RoundedBoxGeometry(L, nH - legH, W, 2, 0.014);
        cab.translate(0, (nH + legH) / 2, 0); pushG(cab);
        // Sculptural mushroom dome bedside table lamp on top (Slide 13!)
        const stem = new THREE.CylinderGeometry(0.018, 0.042, 0.16, 14);
        stem.translate(0, nH + 0.08, 0); pushG(stem);
        const dome = new THREE.SphereGeometry(0.11, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.56);
        dome.translate(0, nH + 0.14, 0); pushG(dome);
        break;
      }
      // ---- Shuangbao Design Slide 2 Sleek Low Architectural Limestone Hearth Plinth (lets dark curved chimney breast drop low!) ----
      case 'fireplace': {
        const pushG = g => { g.applyMatrix4(frame); parts.push(g.index ? g.toNonIndexed() : g); };
        // Low monumental limestone hearth slab grounded flat to floor (y = 0..0.16, zero undercut shadow gap!) + recessed low firebox cheeks (0.16..0.54)
        b(-hl - 0.08, 0, -hw - 0.05 - s * 0.02, hl + 0.08, 0.12, hw + 0.05 - s * 0.02);
        const hearth = new RoundedBoxGeometry(L + 0.16, 0.14, W + 0.10, 2, 0.012);
        hearth.translate(0, 0.09, -s * 0.02); pushG(hearth);
        b(-hl, 0.16, -hw + 0.04, -hl + 0.28, 0.54, hw);
        b(hl - 0.28, 0.16, -hw + 0.04, hl, 0.54, hw);
        b(-hl + 0.28, 0.16, hw - 0.12, hl - 0.28, 0.54, hw);
        break;
      }
      case 'pouf': cyl(Math.min(L, W) / 2, 0, 0.42, 40); break;
      case 'tank': cyl(Math.min(L, W) / 2, 0, 1.65, 40); break;
      case 'roundRug': cyl(Math.min(L, W) / 2, 0.005, 0.024, 72); break;
      // ---- Shuangbao Design Slide 10 Hourglass Skirted Pedestal French Freestanding Soaking Tub + Floor Tub Filler ----
      case 'ovalTub': {
        const pushG = g => { g.applyMatrix4(frame); parts.push(g.index ? g.toNonIndexed() : g); };
        // Lathe graceful hourglass French pedestal soaking tub (wide rolled rim -> slender waist -> flared classical skirt base!)
        const prof = [
          new THREE.Vector2(0.0, 0.0),
          new THREE.Vector2(0.84, 0.0),
          new THREE.Vector2(0.86, 0.04),
          new THREE.Vector2(0.76, 0.16),
          new THREE.Vector2(0.82, 0.36),
          new THREE.Vector2(0.95, 0.56),
          new THREE.Vector2(1.00, 0.62),
          new THREE.Vector2(0.92, 0.635),
          new THREE.Vector2(0.84, 0.56),
          new THREE.Vector2(0.70, 0.12),
          new THREE.Vector2(0.0, 0.12),
        ];
        const tub = new THREE.LatheGeometry(prof, 48);
        tub.scale(hl, 1, hw);
        pushG(tub);
        // Freestanding curved floor-mounted tub filler beside tub (Slide 10!)
        const pipe = new THREE.CylinderGeometry(0.018, 0.026, 0.82, 12);
        pipe.translate(-hl * 0.62, 0.41, -s * (hw + 0.08)); pushG(pipe);
        const spout = new THREE.TorusGeometry(0.11, 0.013, 10, 18, Math.PI);
        spout.rotateY(Math.PI / 2);
        spout.translate(-hl * 0.62, 0.82, -s * (hw - 0.03)); pushG(spout);
        break;
      }
      // Luxury villa one-piece egg-shaped smart toilet (别墅智能一体蛋形马桶, auto-aligned to back wall via back sign)
      case 'toilet': {
        const depthAxisV = W >= L;
        const depth = Math.max(0.62, Math.min(0.74, depthAxisV ? W : L));
        const wid = Math.max(0.38, Math.min(0.46, depthAxisV ? L : W));
        const hd = depth / 2, hw2 = wid / 2;
        // Canonical toilet coordinates: +Z = back against wall, -Z = rounded front egg nose
        const yaw = depthAxisV ? (s > 0 ? 0 : Math.PI) : (s > 0 ? Math.PI / 2 : -Math.PI / 2);
        const subM = new THREE.Matrix4().multiplyMatrices(frame, new THREE.Matrix4().makeRotationY(yaw));
        const egg = (ins, zBackOff = 0, zFrontOff = 0) => {
          const rw = Math.max(0.08, hw2 - ins);
          const zb = hd - ins * 0.4 - zBackOff;
          const zf = -hd + ins + zFrontOff;
          const rF = Math.min(rw, (zb - zf) * 0.48);
          const rB = Math.min(rw * 0.48, 0.10);
          const sh = new THREE.Shape();
          // Note: ExtrudeGeometry rotated +PI/2 around X maps shape +Y -> world +Z (back wall) and shape -Y -> world -Z (front nose)
          sh.moveTo(-rw + rB, zb);
          sh.lineTo(rw - rB, zb);
          sh.quadraticCurveTo(rw, zb, rw, zb - rB);
          sh.quadraticCurveTo(rw, zf + rF * 0.9, rw * 0.92, zf + rF);
          sh.absarc(0, zf + rF, rw * 0.92, 0, -Math.PI, true);
          sh.quadraticCurveTo(-rw, zf + rF * 0.9, -rw, zb - rB);
          sh.quadraticCurveTo(-rw, zb, -rw + rB, zb);
          sh.closePath();
          return sh;
        };
        const tier = (sh, ya, yb, bev = 0.014) => {
          const d = Math.max(0.01, yb - ya - 2 * bev);
          const g = new THREE.ExtrudeGeometry(sh, { depth: d, bevelEnabled: bev > 0, bevelSize: bev, bevelThickness: bev, bevelSegments: 3, curveSegments: 24 });
          g.rotateX(Math.PI / 2); g.translate(0, yb - bev, 0); g.applyMatrix4(subM);
          parts.push(g.index ? g.toNonIndexed() : g);
        };
        tier(egg(0.042, 0.015, 0.03), 0.00, 0.16, 0);              // flat-grounded ceramic skirt base (zero bottom gap!)
        tier(egg(0.012, 0.00, 0.00), 0.14, 0.375, 0.026);         // sculptural seamless egg bowl body
        tier(egg(0.018, 0.01, 0.01), 0.372, 0.415, 0.012);        // ergonomic ceramic rim & heated seat ring
        tier(egg(0.028, 0.06, 0.02), 0.412, 0.452, 0.012);        // sleek flush smart cover lid
        // Streamlined integrated rear smart-module deck (rises gently ~4.5 cm above lid, zero boxy tank!)
        {
          const sh = new THREE.Shape(), rw = hw2 - 0.022, zb = hd - 0.01, zm = hd - 0.19, r = 0.065;
          sh.moveTo(-rw + r, zb); sh.lineTo(rw - r, zb); sh.quadraticCurveTo(rw, zb, rw, zb - r);
          sh.lineTo(rw, zm + r * 0.6); sh.quadraticCurveTo(rw, zm, rw - r, zm);
          sh.lineTo(-rw + r, zm); sh.quadraticCurveTo(-rw, zm, -rw, zm + r * 0.6);
          sh.lineTo(-rw, zb - r); sh.quadraticCurveTo(-rw, zb, -rw + r, zb); sh.closePath();
          tier(sh, 0.38, 0.498, 0.02);
        }
        break;
      }
      // Walk-in shower: flush stone tray + slim riser & rain head mounted on the solid masonry wall (respecting back: -1 = -u, +1 = +u)
      case 'shower': {
        const ws = (back || -1) >= 0 ? 1 : -1;
        const uWall = ws * hl;
        b(-hl, 0, -hw, hl, 0.024, hw);
        b(uWall - ws * 0.048, 0, -0.015, uWall - ws * 0.02, 2.08, 0.015);
        b(uWall - ws * 0.30, 2.06, -0.015, uWall - ws * 0.02, 2.085, 0.015);
        // Wall mixer valve plate at waist height
        b(uWall - ws * 0.06, 0.98, -0.08, uWall - ws * 0.015, 1.06, 0.08);
        { const g = new THREE.CylinderGeometry(0.14, 0.14, 0.022, 36); g.translate(uWall - ws * 0.35, 2.048, 0); g.applyMatrix4(frame); parts.push(g.toNonIndexed()); }
        break;
      }
      case 'arcSofa': {                                        // annular sector: x, z centre; L radius to the seat centre; W depth; a start angle; back sweep
        const r0 = L - W / 2, r1 = L + W / 2, a0 = a, a1 = a + (back || 1.5), seat = new THREE.Shape(), rest = new THREE.Shape(), rb = r1 - 0.24;
        const sector = (sh, ra, rb2) => { sh.absarc(0, 0, rb2, a0, a1, false); sh.absarc(0, 0, ra, a1, a0, true); };
        sector(seat, r0, r1); sector(rest, rb, r1);
        for (const [sh, ya, yb] of [[seat, 0, 0.4], [rest, 0.4, 0.74]]) {
          const g = new THREE.ExtrudeGeometry(sh, { depth: yb - ya, bevelEnabled: false, curveSegments: 40 });
          g.rotateX(Math.PI / 2); g.translate(x, y0 + yb, z); parts.push(g.index ? g.toNonIndexed() : g);   // shape y → world z
        }
        break;
      }
      default: b(-hl, 0, -hw, hl, L * W > 3 ? 0.3 : 0.42, hw);
    }
  }
  return merge(parts);
}

// ---------- glazing: clear pane + slender white frame ----------
export function glazing(segs, y0, y1) {
  const panes = [], frames = [];
  for (const [x0, z0, x1, z1] of segs) {
    const a = [x0, z0], c = [x1, z1], L = Math.hypot(x1 - x0, z1 - z0);
    panes.push(bar(a, c, y0 + 0.05, y1 - 0.05, 0.024));
    frames.push(bar(a, c, y0, y0 + 0.05, 0.07), bar(a, c, y1 - 0.05, y1, 0.07));
    const n = Math.max(1, Math.round(L / 2.4));
    for (let i = 0; i <= n; i++) {
      const t = i / n, px = x0 + (x1 - x0) * t, pz = z0 + (z1 - z0) * t, ux = (x1 - x0) / L * 0.02, uz = (z1 - z0) / L * 0.02;
      frames.push(bar([px - ux, pz - uz], [px + ux, pz + uz], y0, y1, 0.07));
    }
  }
  return { panes: merge(panes), frames: merge(frames) };
}

// ---------- section cut faces where walls meet the crop box ----------
function boxCuts(loops, crop, y0, y1) {
  if (!crop) return null;
  const [X0, Z0, X1, Z1] = crop, e = 0.012, parts = [];
  const on = (v, w) => Math.abs(v - w) < 0.03;
  for (const L of loops) for (let i = 0; i < L.length; i++) {
    const p = L[i], q = L[(i + 1) % L.length];
    for (const [k, v, sgn] of [[0, X0, -1], [0, X1, 1], [1, Z0, -1], [1, Z1, 1]]) {
      if (!on(p[k], v) || !on(q[k], v)) continue;
      const o = k === 0 ? [v + sgn * e, 0] : [0, v + sgn * e];
      const a = k === 0 ? [o[0], p[1]] : [p[0], o[1]], b2 = k === 0 ? [o[0], q[1]] : [q[0], o[1]];
      parts.push(bar(a, b2, y0, y1, 0.01));
    }
  }
  const g = merge(parts);
  if (g) { const p = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) + p.getZ(i), p.getY(i)); }
  return g;
}

export function buildFloor(data, f, M, { cut = 4.45 } = {}) {
  const F = data.floors[f], L = data.levels[f], crop = data.crop;
  const g = new THREE.Group(); g.name = 'white-' + f;
  const y0 = L.floor, yc = y0 + cut;
  const add = (o) => { if (o) g.add(o); return o; };
  add(mesh(extrude(F.slab, L.slab0, y0), M.white, { name: 'slab' }));
  add(mesh(flat(F.inner, y0 + 0.006), M.floor, { cast: false, name: 'floor' }));
  add(mesh(extrude(F.walls, y0, yc), M.white, { name: 'walls' }));
  add(mesh(flat(F.walls, yc + 0.003), M.cut, { cast: false, name: 'cut' }));
  add(mesh(boxCuts(F.walls, crop, y0, yc), M.cut, { cast: false, name: 'cut-side' }));
  if (F.low && F.low.length) add(mesh(extrude(F.low, y0, y0 + 1.1), M.white, { name: 'low' }));
  const gz = glazing(F.glass, y0, yc);
  add(mesh(gz.panes, M.glass, { cast: false, name: 'glass' }));
  add(mesh(gz.frames, M.frame, { name: 'frames' }));
  add(mesh(furnitureGeometry(F.furniture, y0 + 0.006), M.furn, { name: 'furniture' }));
  if (F.stairs && F.stairs.length) {
    add(buildStairs(F.stairs, y0, cut, { plaster: M.stair, tread: M.tread || M.stair }));   // shadow flags are set per mesh in stairs.js
  }
  return g;
}

export function buildGround(M, y = -0.15) {
  const geo = new THREE.PlaneGeometry(4000, 4000).rotateX(-Math.PI / 2);
  const m = mesh(geo, M.ground, { cast: false, name: 'ground' });
  m.position.y = y;
  return m;
}

export function buildTrees(list, M, y = -0.15) {
  const parts = [];
  const Q = new THREE.Quaternion(), E = new THREE.Euler(), S = new THREE.Vector3(), P = new THREE.Vector3(), T = new THREE.Matrix4();
  list.forEach(([x, z, h, w], i) => {
    const g = treeGeometry(i + 3);
    g.applyMatrix4(T.compose(P.set(x, y, z), Q.setFromEuler(E.set(0, i * 1.7, 0)), S.set(w, h, w)));
    parts.push(g.index ? g.toNonIndexed() : g);
  });
  return mesh(merge(parts), M.tree, { name: 'trees' });
}

// =====================================================================================================
// Full model
// =====================================================================================================
export function cloneMats(P) { return Object.fromEntries(Object.entries(P).map(([k, m]) => { const c = m.clone(); c.userData = { base: m.opacity, baseT: m.transparent }; return [k, c]; })); }

export function floorMaterials(base) {
  const M = cloneMats({
    white: base.white, floor: base.floor, furn: base.furn, frame: base.frame, cut: base.cut, glass: base.glass, stair: base.stair, tread: base.tread,
    roof: base.white, flow: base.blue, fig: base.blue, water: base.water, tree: base.tree, shrub: base.shrub,
  });
  M.flow.side = THREE.DoubleSide;
  return M;
}

export function balustrade(polys, y) {
  const glass = [], cap = [];
  for (const P of polys) {
    const pts = P.filter((p, i) => !i || Math.hypot(p[0] - P[i - 1][0], p[1] - P[i - 1][1]) > 0.05);
    // Step 6 · seamless corners: at every interior vertex the pane runs on by half its thickness and the cap by half its
    // width, so neighbouring runs overlap (no notch, no slit) while the free ends stop exactly on their wall faces
    const ext = (a, b, ea, eb) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L; return [[a[0] - ux * ea, a[1] - uz * ea], [b[0] + ux * eb, b[1] + uz * eb]]; };
    for (let i = 1; i < pts.length; i++) {
      const first = i === 1, last = i === pts.length - 1;
      // Match stairs.js handrail datum (glass 0.05..0.88, cap 0.88..0.94) so stair rails flow seamlessly into floor balustrades!
      glass.push(bar(...ext(pts[i - 1], pts[i], first ? 0 : 0.01, last ? 0 : 0.01), y + 0.05, y + 0.88, 0.02));
      cap.push(bar(...ext(pts[i - 1], pts[i], first ? 0 : 0.03, last ? 0 : 0.03), y + 0.88, y + 0.94, 0.055));
    }
  }
  return { glass: merge(glass), cap: merge(cap) };
}

// ---------- planting: white branching trees + soft white mounds ----------
const SPECIES = {
  canopy: { opt: { depth: 4, kids: [3, 3, 2, 2] }, h: [4.2, 7.4], k: 1.2, base: 1.6, w: 0.72 },
  columnar: { opt: { depth: 4, kids: [4, 2, 2, 2] }, h: [5.2, 8.8], k: 1.3, base: 2.0, w: 0.34 },
  maple: { opt: { depth: 4, kids: [3, 3, 2, 2] }, h: [2.8, 4.6], k: 1.1, base: 1.3, w: 0.86 },
  pine: { opt: { depth: 3, kids: [5, 2, 2] }, h: [3.6, 6.0], k: 1.0, base: 1.8, w: 0.78 },
};
const treeCache = {};
const treeGeo = (kind, v) => { const key = kind + v; if (!treeCache[key]) { const g = treeGeometry(v * 13 + kind.length * 5 + 1, SPECIES[kind].opt); treeCache[key] = g.index ? g.toNonIndexed() : g; } return treeCache[key]; };
let moundGeo = null;
export function buildPlanting(list, M, { hedges = [], hedgeY = 0 } = {}) {
  // list: [x, z, y, kind, size]
  const trees = [], mounds = [];
  const Q = new THREE.Quaternion(), E = new THREE.Euler(), S = new THREE.Vector3(), P = new THREE.Vector3(), T = new THREE.Matrix4();
  let s = 17; const r = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  if (!moundGeo) { moundGeo = new THREE.IcosahedronGeometry(1, 1); moundGeo.deleteAttribute('uv'); if (moundGeo.index) moundGeo = moundGeo.toNonIndexed(); moundGeo.computeVertexNormals(); }
  for (const [x, z, y, kind, size] of list) {
    const sp = SPECIES[kind];
    if (sp) {
      const h = Math.min(sp.h[1], Math.max(sp.h[0], size * sp.k + sp.base)) * (0.9 + r() * 0.2), w = h * sp.w * (0.9 + r() * 0.2);
      const g = treeGeo(kind, Math.floor(r() * 4)).clone();
      g.applyMatrix4(T.compose(P.set(x, y, z), Q.setFromEuler(E.set(0, r() * 6.28, 0)), S.set(w, h, w)));
      trees.push(g);
    } else if (kind === 'shrub') {
      const n = 1 + Math.floor(r() * 3);
      for (let i = 0; i < n; i++) {
        const a = r() * 6.28, d = i ? size * 0.45 : 0, rs = size * (i ? 0.55 : 0.7) * (0.85 + r() * 0.3);
        const g = moundGeo.clone(); g.applyMatrix4(T.compose(P.set(x + Math.cos(a) * d, y + rs * 0.42, z + Math.sin(a) * d), Q.identity(), S.set(rs, rs * 0.72, rs)));
        mounds.push(g);
      }
    }
  }
  const hedgeBoxes = hedges.map(([x0, z0, x1, z1]) => box(x0 + 0.1, hedgeY, z0 + 0.1, x1 - 0.1, hedgeY + 0.9, z1 - 0.1));
  const g = new THREE.Group(); g.name = 'planting';
  const t = mesh(merge(trees), M.tree, { name: 'trees' }); if (t) g.add(t);
  const m = mesh(merge([...mounds, ...hedgeBoxes]), M.shrub, { name: 'shrubs' }); if (m) g.add(m);
  return g;
}

// ---------- one floor of the full model ----------
// returns { group, roof, fadeMats } ; group holds everything that fades with the floor
export function buildFullFloor(data, f, M, { nextFloor, plants = [] } = {}) {
  const F = data.floors[f], L = data.levels[f];
  const g = new THREE.Group(); g.name = 'floor-' + f;
  const y0 = L.floor, yc = L.ceil;
  const add = (o) => { if (o) g.add(o); return o; };
  add(mesh(extrude(F.slab, L.slab0, y0), M.white, { name: 'slab' }));
  add(mesh(flat(F.inner, y0 + 0.006), M.floor, { cast: false, name: 'floor' }));
  add(mesh(extrude(F.walls, y0, yc), M.white, { name: 'walls' }));
  const cap = add(mesh(flat(F.walls, yc + 0.004), M.cut, { cast: false, name: 'cut' }));
  if (F.low && F.low.length) add(mesh(extrude(F.low, y0, y0 + 1.1), M.white, { name: 'low' }));
  const gz = glazing(F.glass, y0, yc);
  add(mesh(gz.panes, M.glass, { cast: false, name: 'glass' }));
  add(mesh(gz.frames, M.frame, { name: 'frames' }));
  if (F.rail && F.rail.length) { const b = balustrade(F.rail, y0); add(mesh(b.glass, M.glass, { cast: false, name: 'glass' })); add(mesh(b.cap, M.frame, { name: 'rail' })); }
  if (F.planters && F.planters.length) add(mesh(merge(F.planters.map(([x0, z0, x1, z1]) => box(x0, y0, z0, x1, y0 + 0.55, z1))), M.white, { name: 'planters' }));
  for (const [x0, z0, x1, z1] of F.pools || []) add(mesh(box(x0, y0 + 0.01, z0, x1, y0 + 0.05, z1), M.water, { cast: false, name: 'water' }));
  add(mesh(furnitureGeometry(F.furniture, y0 + 0.006), M.furn, { name: 'furniture' }));
  if (F.stairs && F.stairs.length && nextFloor !== undefined) {
    add(buildStairs(F.stairs, y0, nextFloor - y0, { plaster: M.stair, tread: M.tread || M.stair }));   // shadow flags are set per mesh in stairs.js
  }
  if (plants.length) add(buildPlanting(plants, M));
  // diagram layer (Klein blue): circulation + scale figures
  if (F.flows && F.flows.length) add(flowLines(F.flows, y0 + 0.022, M.flow, { width: 0.075, dash: 0.34, gap: 0.26, head: 0.5 }));
  if (F.figures && F.figures.length) add(figures(F.figures.map(([x, z, h]) => [x, z, h]), y0 + 0.006, M.fig));
  // roof: its own group so it can be lifted away in cut views
  const roof = new THREE.Group(); roof.name = 'roof-' + f;
  if (F.roof && F.roof.length) { const top = f === '3F' ? yc + 0.55 : yc + 0.5; const m = mesh(extrude(F.roof, yc, top), M.roof, { name: 'roof' }); if (m) roof.add(m); }
  return { group: g, roof, cap };
}

// ---------- site: endless ground (closed / excavated), paving, water, sunken lounge, planting ----------
export const GROUND = -0.15;
export const PIT = [-47, -17, 84, 32];
const PIT_FLOOR = -10.62, SKIN0 = -0.45, EXT = 1600;
export function siteMaterials(base) {
  const M = cloneMats({ ground: base.ground, groundPit: base.ground, earth: base.earth, pave: base.pave, water: base.water, basin: base.white, tree: base.tree, shrub: base.shrub });
  return M;
}
const planarUV = (g, k) => { const p = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / k, p.getZ(i) / k); return g; };
export function buildSite(data, M) {
  const S = data.site;
  const closed = new THREE.Group(), pit = new THREE.Group(), common = new THREE.Group(), veg = new THREE.Group();
  closed.name = 'ground-closed'; pit.name = 'ground-pit'; common.name = 'site-common'; veg.name = 'site-veg';
  const big = [[-EXT, -EXT], [EXT, -EXT], [EXT, EXT], [-EXT, EXT]];
  const lawn = planarUV(extrude([shapeWithHoles(big, [S.court, S.pool, S.booth, S.pond])], SKIN0, GROUND), 1);
  closed.add(mesh(lawn, M.ground, { cast: false, name: 'ground' }));
  {
    const [a, b, c, d] = PIT, hole = [[a, b], [c, b], [c, d], [a, d]], t = 0.3;
    pit.add(mesh(planarUV(extrude([shapeWithHoles(big, [hole])], SKIN0, GROUND - 0.004), 1), M.groundPit, { cast: false, name: 'ground' }));
    pit.add(mesh(merge([box(a - t, PIT_FLOOR, b - t, c + t, GROUND - 0.004, b), box(a - t, PIT_FLOOR, d, c + t, GROUND - 0.004, d + t), box(a - t, PIT_FLOOR, b, a, GROUND - 0.004, d), box(c, PIT_FLOOR, b, c + t, GROUND - 0.004, d)]), M.earth, { name: 'earth' }));
    pit.add(mesh(box(a, PIT_FLOOR - 0.1, b, c, PIT_FLOOR, d), M.earth, { cast: false, name: 'pit-floor' }));
  }
  common.add(mesh(extrude(S.paving, GROUND, GROUND + 0.05), M.pave, { name: 'paving' }));
  common.add(mesh(merge([flat([S.pool], GROUND - 0.2), flat([S.pond], GROUND - 0.22)]), M.water, { cast: false, name: 'water' }));
  const rim = (loop, y) => merge(loop.map((p, i) => bar(p, loop[(i + 1) % loop.length], y, GROUND, 0.04)));
  common.add(mesh(merge([rim(S.pool, GROUND - 0.32), rim(S.pond, GROUND - 0.32)]), M.basin, { cast: false, name: 'rims' }));
  {
    const [[a, b], , [c, d]] = S.booth, y = GROUND - 0.9;
    common.add(mesh(merge([box(a, y, b, c, y + 0.05, d), rim(S.booth, y),
      box(a + 0.3, y, b + 0.3, a + 0.95, y + 0.45, d - 0.3), box(c - 0.95, y, b + 0.3, c - 0.3, y + 0.45, d - 0.3), box(a + 0.95, y, b + 0.3, c - 0.95, y + 0.45, b + 0.95),
      new THREE.CylinderGeometry(0.55, 0.55, 0.36, 40).translate((a + c) / 2, y + 0.18, (b + d) / 2 + 0.4)]), M.basin, { name: 'lounge' }));
  }
  const onGround = S.plants.filter(p => Math.abs(p[2]) < 0.01 && !['grass', 'bamboo'].includes(p[3])).map(p => [p[0], p[1], GROUND, p[3], p[4]]);
  veg.add(buildPlanting(onGround, M, { hedges: S.hedges, hedgeY: GROUND }));
  // planting rooted on floors (sunken garden, terraces) → handed back per floor
  const byFloor = {};
  for (const p of S.plants) if (Math.abs(p[2]) >= 0.01 && !['grass', 'bamboo'].includes(p[3])) {
    const f = Object.keys(data.levels).reduce((best, k) => Math.abs(data.levels[k].floor - p[2]) < Math.abs(data.levels[best].floor - p[2]) ? k : best, '1F');
    (byFloor[f] = byFloor[f] || []).push(p);
  }
  return { closed, pit, common, veg, byFloor };
}
