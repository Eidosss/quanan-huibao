// Night lighting layer (bakes 4-channel architectural lighting per floor):
// 1) Per-room 4-channel independent control via RGBA FloatTexture (tNLK):
//      R = room fill   (环境漫反射)
//      G = task pool   (家具群重点光斑：沙发/茶桌/床头)
//      B = spill       (窗外/庭院溢光 — 可随窗帘开合实时裁切)
//      A = wall wash   (墙面洗墙灯槽 — 可先于主灯 0.5s 亮起)
// 2) Per-room colour temperature tint via RGBA FloatTexture (tNLC):
//      Allows simultaneous 3000K foyer/living, 2700K cigar/tea/master, 2200K night-up.
import * as THREE from 'three';

const RES = 0.15;
export const CATS = ['bedroom', 'public', 'leisure', 'service', 'other'];
export const CAT_NAMES = { bedroom: '卧室', public: '公共', leisure: '休闲', service: '后勤', other: '走廊 / 其他' };
const BEDROOM_RE = /卧室|主卧|次卧|客房|儿童房|长辈房|老人房|保姆房|套房|休息区/;
const CAT_RE = [
  ['bedroom', BEDROOM_RE],
  ['service', /厨房|中厨|洗衣|库房|员工|车库|设备|储|家政|生活阳台/],
  ['leisure', /酒|雪茄|收藏|影|歌|健身|SPA|汗蒸|桑拿|水吧|吧台|斯诺克|棋牌|泳池|音乐|品茗|休闲厅|花园|景观|书房/],
  ['public', /客厅|会客|门厅|玄关|茶|家庭|餐|西厨|宴|起居|休闲|私享|楼梯|中庭|庭|廊|挑空|挑高|露台|阳台|衣帽|礼品|卫浴|主卫/],
];
const catOf = name => (CAT_RE.find(([, re]) => re.test(name)) || ['other'])[0];

// Strict real-life residential lighting logic:
// - 全屋 (all)  : all bedrooms + non-bedrooms ON
// - 会客 (host) : ONLY non-bedrooms ON (all bedrooms 0 = OFF!)
// - 就寝 (rest) : ONLY bedrooms ON (all non-bedrooms 0 = OFF!)
export const SCENES = [
  { id: 'all',  name: '全屋', k: 4000, fill: 0.24, pool: 0.58, wash: 0.52, spill: 0.36, glow: 0.42, sunMul: 1.0,  rooms: { bedroom: 1.0, public: 1.0,  leisure: 1.0,  service: 0.90, other: 0.90 } },
  { id: 'host', name: '会客', k: 4000, fill: 0.23, pool: 0.64, wash: 0.56, spill: 0.38, glow: 0.44, sunMul: 1.0,  rooms: { bedroom: 0.0, public: 1.08, leisure: 0.98, service: 0.90, other: 0.94 } },
  { id: 'rest', name: '就寝', k: 4000, fill: 0.28, pool: 0.72, wash: 0.58, spill: 0.22, glow: 0.28, sunMul: 0.38, rooms: { bedroom: 1.0, public: 0.0,  leisure: 0.0,  service: 0.0,  other: 0.0  } },
];

export const DEFAULT_KELVIN = 4000;

export const KELVINS = [
  { k: 3500, label: '3500K', dot: '#ffce9d' },
  { k: 4000, label: '4000K', dot: '#ffe5cb' },
  { k: 5000, label: '5000K', dot: '#f4f7ff' },
];

// Perceptually calibrated architectural LED colour-temperature curve (3000K warm amber -> 3500K luxury hotel ->
// 4000K neutral ivory -> 5000K crisp daylight -> 6000K cool architectural white) with balanced Rec.709 luminance!
const K_STOPS = [
  [2400, 1.00, 0.61, 0.26],
  [3000, 1.00, 0.70, 0.41],
  [3500, 1.00, 0.80, 0.60],
  [4000, 1.00, 0.89, 0.77],
  [5000, 0.96, 0.97, 1.00],
  [6000, 0.80, 0.89, 1.00],
  [6500, 0.74, 0.85, 1.00],
];

export function kelvin(K, out = new THREE.Color()) {
  let r, g, b;
  if (K <= K_STOPS[0][0]) [, r, g, b] = K_STOPS[0];
  else if (K >= K_STOPS[K_STOPS.length - 1][0]) [, r, g, b] = K_STOPS[K_STOPS.length - 1];
  else {
    for (let i = 0; i < K_STOPS.length - 1; i++) {
      const a = K_STOPS[i], c = K_STOPS[i + 1];
      if (K >= a[0] && K <= c[0]) {
        const t = (K - a[0]) / (c[0] - a[0]);
        r = a[1] + (c[1] - a[1]) * t;
        g = a[2] + (c[2] - a[2]) * t;
        b = a[3] + (c[3] - a[3]) * t;
        break;
      }
    }
  }
  out.setRGB(r, g, b, THREE.SRGBColorSpace);
  // Balance linear Rec.709 luminance across 3000K..6000K so 5000K/6000K never blow out white walls while 3000K stays rich
  const lum = 0.2126 * out.r + 0.7152 * out.g + 0.0722 * out.b;
  const scale = 0.56 / Math.max(0.18, lum);
  return out.multiplyScalar(scale);
}

export function bakeFloor(F, labels = [], opts = {}) {
  const t0 = performance.now();
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
  for (const L of F.slab) for (const [x, z] of L) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
  x0 -= 7; x1 += 7; z0 -= 7; z1 += 7;
  const W = Math.ceil((x1 - x0) / RES), H = Math.ceil((z1 - z0) / RES), N = W * H;
  const cv = new OffscreenCanvas(W, H), g = cv.getContext('2d', { willReadFrequently: true });
  const X = x => (x - x0) / RES, Z = z => (z - z0) / RES;
  const mask = draw => {
    g.clearRect(0, 0, W, H); g.fillStyle = g.strokeStyle = '#fff'; draw();
    const d = g.getImageData(0, 0, W, H).data, m = new Uint8Array(N);
    for (let i = 0; i < N; i++) m[i] = d[i * 4 + 3] > 127 ? 1 : 0;
    return m;
  };
  const poly = loops => { g.beginPath(); for (const L of loops) { L.forEach(([x, z], i) => i ? g.lineTo(X(x), Z(z)) : g.moveTo(X(x), Z(z))); g.closePath(); } g.fill('nonzero'); };
  const inner = mask(() => { poly(F.inner || []); if (opts.includeSlab) poly(F.slab || []); });
  const wall = mask(() => { poly(F.walls || []); g.lineWidth = 1.6; g.lineJoin = 'miter'; g.stroke(); });
  // Mezzanine double-height void support: include lower floor's interior footprint when enclosed by this floor's perimeter walls
  if (opts.lowerInner && opts.lowerInner.length) {
    const lowM = mask(() => poly(opts.lowerInner));
    const ext = new Uint8Array(N);
    const st = [];
    for (let x = 0; x < W; x++) {
      if (!wall[x]) { ext[x] = 1; st.push(x); }
      const b = (H - 1) * W + x;
      if (!wall[b]) { ext[b] = 1; st.push(b); }
    }
    for (let y = 1; y < H - 1; y++) {
      const l = y * W, r = y * W + W - 1;
      if (!wall[l]) { ext[l] = 1; st.push(l); }
      if (!wall[r]) { ext[r] = 1; st.push(r); }
    }
    while (st.length) {
      const i = st.pop();
      for (const j of [i - 1, i + 1, i - W, i + W]) {
        if (j >= 0 && j < N && !ext[j] && !wall[j]) { ext[j] = 1; st.push(j); }
      }
    }
    for (let i = 0; i < N; i++) if (lowM[i] && !ext[i] && !wall[i]) inner[i] = 1;
  }
  const glass = mask(() => { g.lineWidth = 1.6; g.lineCap = 'square'; g.beginPath(); for (const [ax, az, bx, bz] of F.glass || []) { g.moveTo(X(ax), Z(az)); g.lineTo(X(bx), Z(bz)); } g.stroke(); });
  // Door-threshold partition barrier (extends ±18cm into wall jambs so pocket/swing doorways never 1px-leak room IDs!)
  const doorBar = mask(() => {
    g.lineWidth = 2.6; g.lineCap = 'square'; g.beginPath();
    for (const dr of F.doors || []) {
      const p1 = dr.hinge || dr.from || dr.a, p2 = dr.jamb || dr.other || dr.to || dr.b;
      if (p1 && p2) {
        const dx = p2[0] - p1[0], dz = p2[1] - p1[1], L = Math.hypot(dx, dz) || 1;
        const ex = (dx / L) * 0.18, ez = (dz / L) * 0.18;
        g.moveTo(X(p1[0] - ex), Z(p1[1] - ez));
        g.lineTo(X(p2[0] + ex), Z(p2[1] + ez));
      }
    }
    g.stroke();
  });
  const free = new Uint8Array(N);
  for (let i = 0; i < N; i++) free[i] = inner[i] && !wall[i] && !glass[i] ? 1 : 0;

  const d = new Float32Array(N);
  {
    const INF = 1e9, D = Math.SQRT2;
    for (let i = 0; i < N; i++) d[i] = free[i] ? INF : 0;
    for (let y = 1; y < H; y++) for (let x = 1; x < W - 1; x++) { const i = y * W + x; if (d[i]) d[i] = Math.min(d[i], d[i - 1] + 1, d[i - W] + 1, d[i - W - 1] + D, d[i - W + 1] + D); }
    for (let y = H - 2; y >= 0; y--) for (let x = W - 2; x > 0; x--) { const i = y * W + x; if (d[i]) d[i] = Math.min(d[i], d[i + 1] + 1, d[i + W] + 1, d[i + W + 1] + D, d[i + W - 1] + D); }
    for (let i = 0; i < N; i++) d[i] = d[i] >= INF ? 0 : d[i] * RES;
  }

  const id = new Uint8Array(N);
  {
    const lab = new Int32Array(N).fill(-1), comps = [];
    const flood = (start, ok) => { const st = [start], cells = []; lab[start] = comps.length; while (st.length) { const i = st.pop(); cells.push(i); for (const j of [i - 1, i + 1, i - W, i + W]) if (j >= 0 && j < N && lab[j] < 0 && ok(j)) { lab[j] = comps.length; st.push(j); } } comps.push(cells); };
    // Separate rooms cleanly across every door threshold and narrow passage
    for (let i = 0; i < N; i++) if (lab[i] < 0 && free[i] && !doorBar[i] && d[i] >= 0.48) flood(i, j => free[j] && !doorBar[j] && d[j] >= 0.48);
    // Grow within door-bounded cells first, then fill the 1-2px door threshold seam
    let q = []; for (let i = 0; i < N; i++) if (lab[i] >= 0) q.push(i);
    while (q.length) { const nq = []; for (const i of q) for (const j of [i - 1, i + 1, i - W, i + W]) if (j >= 0 && j < N && free[j] && !doorBar[j] && lab[j] < 0) { lab[j] = lab[i]; nq.push(j); } q = nq; }
    for (let i = 0; i < N; i++) if (free[i] && !doorBar[i] && lab[i] < 0) flood(i, j => free[j] && !doorBar[j] && lab[j] < 0);
    q = []; for (let i = 0; i < N; i++) if (lab[i] >= 0) q.push(i);
    while (q.length) { const nq = []; for (const i of q) for (const j of [i - 1, i + 1, i - W, i + W]) if (j >= 0 && j < N && free[j] && lab[j] < 0) { lab[j] = lab[i]; nq.push(j); } q = nq; }
    const order = comps.map((c, k) => k).sort((a, b) => comps[b].length - comps[a].length);
    const map = new Int32Array(comps.length).fill(255); order.slice(0, 250).forEach((k, n) => { map[k] = n + 1; });
    for (let i = 0; i < N; i++) if (lab[i] >= 0) id[i] = map[lab[i]];
  }
  const names = new Array(256).fill('');
  const labelCenters = new Array(256).fill(null); // [wx, wz] focal illumination point for labeled rooms
  {
    const seeds = [];
    for (const Lb of labels) {
      if (Lb.v) continue;                                  // open-air / void labels are not rooms
      const cx = Math.round(X(Lb.p[0])), cz = Math.round(Z(Lb.p[1]));
      let hit = -1;
      for (let rr = 0; rr <= 14 && hit < 0; rr++) for (let dz = -rr; dz <= rr && hit < 0; dz++) for (let dx = -rr; dx <= rr && hit < 0; dx++) {
        const x = cx + dx, z = cz + dz, i = z * W + x; if (x >= 0 && x < W && z >= 0 && z < H && id[i] && id[i] !== 255) hit = i;
      }
      if (hit >= 0) seeds.push({ i: hit, room: id[hit], name: Lb.n, p: [Lb.p[0], Lb.p[1]] });
    }
    let next = 1; for (let i = 0; i < N; i++) if (id[i] !== 255) next = Math.max(next, id[i] + 1);
    const byRoom = new Map(); for (const sd of seeds) { if (!byRoom.has(sd.room)) byRoom.set(sd.room, []); byRoom.get(sd.room).push(sd); }
    for (const [room, list] of byRoom) {
      list.forEach((sd, k) => {
        sd.id = k === 0 ? room : next < 255 ? next++ : room;
        if (!names[sd.id]) names[sd.id] = sd.name;
        if (!labelCenters[sd.id]) labelCenters[sd.id] = sd.p;
      });
      if (list.length < 2) continue;
      const own = new Int16Array(N).fill(-1); let q = [];
      for (const sd of list) { own[sd.i] = sd.id; q.push(sd.i); }
      while (q.length) { const nq = []; for (const i of q) for (const j of [i - 1, i + 1, i - W, i + W]) if (j >= 0 && j < N && id[j] === room && own[j] < 0) { own[j] = own[i]; nq.push(j); } q = nq; }
      for (let i = 0; i < N; i++) if (own[i] >= 0) id[i] = own[i];
    }
  }
  const rooms = Array.from({ length: 256 }, (_, k) => ({
    id: k, cells: 0, bx0: 1e9, bx1: -1e9, bz0: 1e9, bz1: -1e9, sx: 0, sz: 0, maxD: 0,
    name: names[k], cat: names[k] ? catOf(names[k]) : 'other', focal: labelCenters[k],
  }));
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, r = rooms[id[i]];
    if (!r.id) continue;
    r.cells++; r.sx += x; r.sz += y;
    if (d[i] > r.maxD) r.maxD = d[i];
    r.bx0 = Math.min(r.bx0, x); r.bx1 = Math.max(r.bx1, x); r.bz0 = Math.min(r.bz0, y); r.bz1 = Math.max(r.bz1, y);
  }
  // Dual truth for Bedroom detection: any room containing a 'bed' furniture piece is guaranteed cat = 'bedroom'!
  for (const item of F.furniture || []) {
    if (item[0] !== 'bed') continue;
    const bx = Math.round(X(item[1])), bz = Math.round(Z(item[2]));
    if (bx >= 0 && bx < W && bz >= 0 && bz < H) {
      const rid = id[bz * W + bx];
      if (rid > 0 && rid < 255 && rooms[rid]) rooms[rid].cat = 'bedroom';
    }
  }
  // For every unlabeled region (no text label), compute its interior region center (pole-of-inaccessibility weighted to centroid)
  for (const r of rooms) {
    if (!r.id || r.id === 255 || r.cells < 4 || r.focal) continue;
    const mx = r.sx / r.cells, mz = r.sz / r.cells;
    const dThresh = r.maxD * 0.72;
    let bestX = mx, bestZ = mz, bestDist = 1e18;
    for (let y = r.bz0; y <= r.bz1; y++) {
      for (let x = r.bx0; x <= r.bx1; x++) {
        const i = y * W + x;
        if (id[i] !== r.id || d[i] < dThresh) continue;
        const dd = (x - mx) * (x - mx) + (y - mz) * (y - mz);
        if (dd < bestDist) { bestDist = dd; bestX = x; bestZ = y; }
      }
    }
    r.focal = [x0 + (bestX + 0.5) * RES, z0 + (bestZ + 0.5) * RES];
  }

  const R = new Float32Array(N), G = new Float32Array(N), B = new Float32Array(N), A = new Float32Array(N);
  const ss = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
  const hash = k => { const s = Math.sin(k * 127.1 + 31.7) * 43758.5453; return s - Math.floor(s); };
  for (let i = 0; i < N; i++) {
    if (!free[i]) continue;
    const r = rooms[id[i]], area = r.cells * RES * RES;
    const base = area < 4 ? 0.74 : 0.88 + 0.10 * hash(r.id);
    R[i] = base * (0.78 + 0.22 * ss(0.15, 1.5, d[i]));
    A[i] = Math.exp(-Math.max(0, d[i] - 0.22) / 0.34);
  }
  // Primary focal illumination points:
  // 1) Every labeled room -> its text label center (Lb.p)
  // 2) Every unlabeled room -> its interior region center
  // 3) Large open halls / foyers / stair lobbies (any interior open space > 2.4 m from existing lights) ->
  //    auto-place additional ceiling focal lights at the farthest open centers AND mark large open halls as 'public'
  //    so they stay brightly illuminated in both 全屋 and 会客 modes!
  const lights = [];
  for (const r of rooms) {
    if (!r.id || r.id === 255 || r.cells < 4 || !r.focal) continue;
    const area = r.cells * RES * RES;
    if (!r.name && area >= 6.5) r.cat = 'public';
    lights.push({ x: r.focal[0], z: r.focal[1], rid: r.id, rad: Math.max(1.35, Math.min(3.5, Math.sqrt(area) * 0.50)), anyRoom: false });
  }
  // Iteratively fill any dark interior pockets (e.g. B2 foyer, spiral-stair lounge, large public halls) > 2.4 m from all lights
  for (let pass = 0; pass < 14; pass++) {
    let bestI = -1, bestScore = 0;
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const i = y * W + x;
        if (!free[i] || d[i] < 0.42) continue;
        const r = rooms[id[i]];
        if (!r || !r.id || r.id === 255) continue;
        const wx = x0 + (x + 0.5) * RES, wz = z0 + (y + 0.5) * RES;
        let minGlobal = 1e9;
        for (const lt of lights) {
          const dist = Math.hypot(wx - lt.x, wz - lt.z);
          if (dist < minGlobal) minGlobal = dist;
        }
        if (minGlobal < 2.15) continue;
        const score = minGlobal * (0.65 + 0.35 * Math.min(1.6, d[i]));
        if (score > bestScore) { bestScore = score; bestI = i; }
      }
    }
    if (bestI < 0) break;
    const bx = bestI % W, bz = (bestI / W) | 0;
    const wx = x0 + (bx + 0.5) * RES, wz = z0 + (bz + 0.5) * RES;
    const rid = id[bestI];
    const r = rooms[rid];
    if (r && !r.name) r.cat = 'public';
    lights.push({ x: wx, z: wz, rid, rad: 2.65, anyRoom: true });
  }
  // If an open public hall (like B2 foyer / stair hall) got Voronoi-assigned to a neighboring 'private' label
  // (e.g. 衣帽间) across a doorway, promote any large unlabeled/open hallway (> 10 m²) whose cells lie far from the private label to 'public'
  for (const r of rooms) {
    if (!r.id || r.id === 255 || r.cells < 4) continue;
    const area = r.cells * RES * RES;
    if (r.cat === 'other' && area >= 5.0) r.cat = 'public';
  }

  for (const lt of lights) {
    const coreDen = (lt.rad * 0.72) * (lt.rad * 0.72);
    const haloDen = (lt.rad * 1.65) * (lt.rad * 1.65);
    const reach = Math.ceil((lt.rad * 2.4) / RES);
    const lcx = Math.round(X(lt.x)), lcz = Math.round(Z(lt.z));
    const xMin = Math.max(0, lcx - reach), xMax = Math.min(W - 1, lcx + reach);
    const zMin = Math.max(0, lcz - reach), zMax = Math.min(H - 1, lcz + reach);
    const srcBed = rooms[lt.rid]?.cat === 'bedroom';
    for (let cz = zMin; cz <= zMax; cz++) {
      for (let cx = xMin; cx <= xMax; cx++) {
        const i = cz * W + cx;
        if (!free[i]) continue;
        // Never bleed focal pools across bedroom <-> non-bedroom boundaries!
        if (!lt.anyRoom && id[i] !== lt.rid) continue;
        if (lt.anyRoom && (rooms[id[i]]?.cat === 'bedroom') !== srcBed) continue;
        const dx = x0 + (cx + 0.5) * RES - lt.x, dz = z0 + (cz + 0.5) * RES - lt.z;
        const d2 = dx * dx + dz * dz;
        const core = Math.exp(-d2 / coreDen);
        const halo = Math.exp(-d2 / haloDen);
        const focalVal = Math.min(1, 0.42 * halo + 0.68 * core);
        if (focalVal > G[i]) G[i] = focalVal;
      }
    }
  }
  // Subtle ambient center brilliance without dimming large public halls into grey patches
  for (let i = 0; i < N; i++) {
    if (!free[i]) continue;
    R[i] = Math.min(1, R[i] * (0.84 + 0.24 * G[i]));
  }
  // Gentle secondary accent pools on major furniture (keeps label/region center unmistakably the brightest focal point!)
  {
    const TASK = {
      table: 0.42, roundTable: 0.42, roundDining: 0.42, snooker: 0.45, coffee: 0.38, roundCoffee: 0.38,
      rug: 0.34, roundRug: 0.34, sectional: 0.34, sofa: 0.32, arcSofa: 0.36, armchair: 0.28,
      bed: 0.40, vanity: 0.34, ovalTub: 0.38, lounger: 0.34, fireplace: 0.44, car: 0.42, console: 0.26, low: 0.26,
    };
    for (const [t, x, z, L, Wd, ang] of F.furniture || []) {
      const k = TASK[t]; if (!k) continue;
      const hl = L / 2, hw = Wd / 2, margin = t === 'rug' ? 0 : 0.32, fall = 0.58, reach = Math.hypot(hl, hw) + margin + fall * 2.2;
      const c = Math.cos(ang), sn = Math.sin(ang);
      const cx0 = Math.max(0, Math.floor(X(x - reach))), cx1 = Math.min(W - 1, Math.ceil(X(x + reach)));
      const cz0 = Math.max(0, Math.floor(Z(z - reach))), cz1 = Math.min(H - 1, Math.ceil(Z(z + reach)));
      const own = id[Math.round(Z(z)) * W + Math.round(X(x))];
      for (let cz = cz0; cz <= cz1; cz++) for (let cx = cx0; cx <= cx1; cx++) {
        const i = cz * W + cx; if (!free[i] || (own && id[i] !== own)) continue;
        const dx = x0 + (cx + 0.5) * RES - x, dz = z0 + (cz + 0.5) * RES - z;
        const u = Math.abs(dx * c + dz * sn) - hl, v = Math.abs(-dx * sn + dz * c) - hw;
        const sd = Math.hypot(Math.max(u, 0), Math.max(v, 0)) + Math.min(Math.max(u, v), 0);
        const e = Math.max(0, sd - margin) / fall, val = k * Math.exp(-e * e);
        if (val > G[i]) G[i] = val;
      }
    }
  }
  {
    const out = new Uint8Array(N); for (let i = 0; i < N; i++) out[i] = !free[i] && !wall[i] ? 1 : 0;
    const dist = new Float32Array(N).fill(1e9); let q = [];
    for (let y = 2; y < H - 2; y++) for (let x = 2; x < W - 2; x++) {
      const i = y * W + x; if (!out[i]) continue;
      for (let dz = -2; dz <= 2 && dist[i]; dz++) for (let dx = -2; dx <= 2; dx++) { const j = i + dz * W + dx; if (free[j]) { dist[i] = 0; id[i] = id[j]; q.push(i); break; } }
    }
    const MAX = 5.4 / RES;
    while (q.length) {
      const nq = [];
      for (const i of q) for (const [o, w] of [[-1, 1], [1, 1], [-W, 1], [W, 1], [-W - 1, 1.414], [-W + 1, 1.414], [W - 1, 1.414], [W + 1, 1.414]]) {
        const j = i + o, nd = dist[i] + w; if (j < 0 || j >= N || !out[j] || nd > MAX || nd >= dist[j]) continue;
        dist[j] = nd; id[j] = id[i]; nq.push(j);
      }
      q = nq;
    }
    for (let i = 0; i < N; i++) if (out[i] && dist[i] < 1e9) B[i] = 0.96 * Math.exp(-dist[i] * RES / 1.5);
  }
  const px = new Uint8Array(N * 4);
  const blur = (src, ch) => { for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let s = 0, n = 0; for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) { const xx = x + dx, zz = y + dz; if (xx >= 0 && xx < W && zz >= 0 && zz < H) { s += src[zz * W + xx]; n++; } } px[(y * W + x) * 4 + ch] = Math.round(Math.min(1, s / n) * 255); } };
  blur(R, 0); blur(G, 1); blur(B, 2); blur(A, 3);
  const tex = new THREE.DataTexture(px, W, H, THREE.RGBAFormat, THREE.UnsignedByteType);
  tex.magFilter = tex.minFilter = THREE.LinearFilter; tex.needsUpdate = true;
  const idTex = new THREE.DataTexture(id, W, H, THREE.RedFormat, THREE.UnsignedByteType); idTex.unpackAlignment = 1;
  idTex.magFilter = idTex.minFilter = THREE.NearestFilter; idTex.needsUpdate = true;

  // 4-channel room multipliers: [fill, pool, spill, wash] encoded in UnsignedByteType (0..255 -> 0..2.0)
  // 100% WebGL-core compatible on every iOS / Android / WeChat mobile GPU (zero FloatType dependency!)
  const K4 = new Uint8Array(256 * 4).fill(128);
  const kTex = new THREE.DataTexture(K4, 256, 1, THREE.RGBAFormat, THREE.UnsignedByteType);
  kTex.magFilter = kTex.minFilter = THREE.NearestFilter; kTex.needsUpdate = true;

  // Per-room colour temperature tint: [r, g, b, 1] encoded in UnsignedByteType (128 = 1.0 neutral)
  const C4 = new Uint8Array(256 * 4).fill(128);
  const cTex = new THREE.DataTexture(C4, 256, 1, THREE.RGBAFormat, THREE.UnsignedByteType);
  cTex.magFilter = cTex.minFilter = THREE.NearestFilter; cTex.needsUpdate = true;

  const box = new THREE.Vector4(x0, z0, 1 / (W * RES), 1 / (H * RES));
  return { tex, idTex, kTex, K4, cTex, C4, box, rooms: rooms.filter(r => r.cells), ms: performance.now() - t0 };
}

export const NL = {
  uNLOn: { value: 0 },
  uNLFill: { value: new THREE.Color() },
  uNLPool: { value: new THREE.Color() },
  uNLWash: { value: new THREE.Color() },
  uNLSpill: { value: new THREE.Color() },
};

export function floorUniforms(bake, floorY, ceil) {
  return {
    ...NL,
    tNL: { value: bake.tex },
    tNLId: { value: bake.idTex },
    tNLK: { value: bake.kTex },
    tNLC: { value: bake.cTex },
    uNLBox: { value: bake.box },
    uNLFloor: { value: floorY },
    uNLCeil: { value: ceil },
  };
}

const HEAD = `
uniform sampler2D tNL; uniform sampler2D tNLId; uniform sampler2D tNLK; uniform sampler2D tNLC;
uniform vec4 uNLBox; uniform float uNLFloor; uniform float uNLCeil; uniform float uNLOn;
uniform vec3 uNLFill; uniform vec3 uNLPool; uniform vec3 uNLWash; uniform vec3 uNLSpill;
varying vec3 vNLPos; varying vec3 vNLNrm;`;

const BODY = `
if (uNLOn > 0.001) {
  vec3 nn = normalize(vNLNrm);
  float hh = vNLPos.y - uNLFloor;
  float hMax = uNLCeil - uNLFloor;
  float inside = step(-0.08, hh) * (1.0 - smoothstep(hMax - 0.35, hMax + 0.05, hh));
  if (inside > 0.0) {
    vec2 uvN = (vNLPos.xz + nn.xz * 0.24 - uNLBox.xy) * uNLBox.zw;
    vec4 Ln = texture2D(tNL, uvN);
    vec2 Pq = (vNLPos.xz + nn.xz * 0.24) / 0.45 - 0.5, Pi = floor(Pq), Pf = fract(Pq);
    vec4 rk = vec4(0.0);
    vec3 rc = vec3(0.0);
    float rw = 0.0;
    for (int t = 0; t < 4; t++) {
      vec2 c = Pi + vec2(float(t - (t / 2) * 2), float(t / 2));
      vec2 wv = mix(1.0 - Pf, Pf, c - Pi);
      float rid = floor(texture2D(tNLId, ((c + 0.5) * 0.45 - uNLBox.xy) * uNLBox.zw).r * 255.0 + 0.5);
      float wt = wv.x * wv.y * step(0.5, rid) + 1e-4;
      float u = (rid + 0.5) / 256.0;
      rk += wt * texture2D(tNLK, vec2(u, 0.5));
      rc += wt * texture2D(tNLC, vec2(u, 0.5)).rgb;
      rw += wt;
    }
    rk = (rk / rw) * 2.0;
    rc = (rc / rw) * 2.0;
    float up = max(nn.y, 0.0), dn = max(-nn.y, 0.0), sd = 1.0 - abs(nn.y);
    float prof = mix(1.0, 0.55, smoothstep(0.2, 2.8, hh));
    // Progressive halo bloom (光晕渐亮): focal pool & wall wash ignite gently first, then expand outward smoothly
    float bCore = smoothstep(0.0, 0.72, uNLOn);
    float bHalo = smoothstep(0.16, 1.0, uNLOn);
    float poolBloom = pow(max(Ln.g, 0.0), mix(2.2, 1.0, bHalo)) * bCore;
    float fillBloom = Ln.r * (0.28 * bCore + 0.72 * bHalo);
    float washBloom = Ln.a * (0.45 * bCore + 0.55 * bHalo);
    float spillBloom = Ln.b * bHalo;
    vec3 e = uNLFill * fillBloom * rk.r * (up * 0.72 + sd * 0.46 * prof + dn * 0.04)
           + uNLPool * poolBloom * rk.g * (up * 0.95 + sd * 0.24 * prof)
           + uNLWash * washBloom * rk.a * (sd * smoothstep(0.0, 0.55, hh) * mix(1.0, 0.58, smoothstep(1.0, 3.2, hh)) + up * 0.24)
           + uNLSpill * spillBloom * rk.b * (up * 0.85 + sd * 0.36);
    totalEmissiveRadiance += diffuseColor.rgb * e * rc * inside * (0.30 + 0.70 * bHalo);
  }
}`;

export function injectNight(mat, U) {
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vNLPos; varying vec3 vNLNrm;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvNLPos = (modelMatrix * vec4(transformed, 1.0)).xyz; vNLNrm = normalize(mat3(modelMatrix) * objectNormal);');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\n' + HEAD)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' + BODY);
  };
  mat.customProgramCacheKey = () => 'nightlight-4ch';
  mat.needsUpdate = true;
}

const _cTmp = new THREE.Color();
const pack2 = v => Math.round(Math.max(0, Math.min(2, v)) * 127.5);
export function setRoomChannels(bake, id, fill, pool, spill, wash) {
  const o = id * 4;
  bake.K4[o] = pack2(fill); bake.K4[o + 1] = pack2(pool); bake.K4[o + 2] = pack2(spill); bake.K4[o + 3] = pack2(wash);
}
export function setRoomKelvin(bake, id, K) {
  // Normalized relative to 2900K base so 2900K = (1,1,1)
  const base = kelvin(2900, new THREE.Color());
  kelvin(K, _cTmp);
  const o = id * 4;
  bake.C4[o] = pack2(_cTmp.r / Math.max(0.05, base.r));
  bake.C4[o + 1] = pack2(_cTmp.g / Math.max(0.05, base.g));
  bake.C4[o + 2] = pack2(_cTmp.b / Math.max(0.05, base.b));
  bake.C4[o + 3] = 128;
}

export function applyScene(sc, bakes, glassMats, night, overrideK = null) {
  const c = kelvin(overrideK ?? sc.k);
  NL.uNLFill.value.copy(c).multiplyScalar(sc.fill);
  NL.uNLPool.value.copy(c).multiplyScalar(sc.pool);
  NL.uNLWash.value.copy(c).multiplyScalar(sc.wash);
  NL.uNLSpill.value.copy(c).multiplyScalar(sc.spill);
  NL.uNLOn.value = night;
  const floorActive = [];
  for (let bi = 0; bi < bakes.length; bi++) {
    const b = bakes[bi];
    const otherV = sc.rooms.other ?? 0;
    setRoomChannels(b, 0, otherV, otherV, otherV, otherV);
    let maxV = 0;
    for (const r of b.rooms) {
      const v = sc.rooms[r.cat] ?? otherV;
      if (v > maxV) maxV = v;
      setRoomChannels(b, r.id, v, v, v, v);
    }
    setRoomChannels(b, 255, otherV, otherV, otherV, otherV);
    b.kTex.needsUpdate = true;
    b.cTex.needsUpdate = true;
    floorActive[bi] = maxV;
  }
  for (let i = 0; i < glassMats.length; i++) {
    const m = glassMats[i];
    // Floor glass only glows if at least one room on that floor is lit (site glass follows ground/public weight)
    const mult = i < floorActive.length ? Math.min(1, floorActive[i]) : (sc.rooms.public ?? 0);
    m.emissive.copy(c);
    m.emissiveIntensity = night * sc.glow * mult;
  }
  return c;
}

export function lerpScene(a, b, t) {
  const L = (x, y) => x + (y - x) * t;
  return {
    id: t < 0.5 ? a.id : b.id,
    k: L(a.k, b.k), fill: L(a.fill, b.fill), pool: L(a.pool, b.pool), wash: L(a.wash, b.wash), spill: L(a.spill, b.spill), glow: L(a.glow, b.glow),
    sunMul: L(a.sunMul ?? 1, b.sunMul ?? 1),
    rooms: Object.fromEntries(CATS.map(k => [k, L(a.rooms[k] ?? 0, b.rooms[k] ?? 0)])),
  };
}
