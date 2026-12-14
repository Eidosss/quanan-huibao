// Interactive Two-Point 3D Architectural Measurement Tool:
// - Start Point (起点) & End Point (终点) BOTH feature magnetic edge-line snapping (wall edges, jambs, cabinet edges, floor edges — NO vertex snap!)
// - Live glowing snap cursor before clicking Point 1 so you see exact edge lock before placing start point
// - End Point also combines automatic ±8.5° orthogonal axis snapping (X / Z / 垂直 / 水平)
// - Auto-clears ALL measurements cleanly whenever Measure mode exits!
import * as THREE from 'three';

const SNAP_SIN = Math.sin(THREE.MathUtils.degToRad(8.5)); // ±8.5° auto-orthogonal snap
const EDGE_SNAP_DIST = 0.14; // 14 cm magnetic attraction radius onto architectural edge lines (no vertex jumping)

export function createMeasure({ scene, camera, domElement, getPickables, onChange }) {
  const group = new THREE.Group();
  group.name = 'measure-group';
  group.renderOrder = 998;
  scene.add(group);

  const labelBox = document.getElementById('measureLabels');
  const bar = document.getElementById('measureBar');
  const tipEl = document.getElementById('measTip');
  const undoBtn = document.getElementById('measUndo');
  const clearBtn = document.getElementById('measClear');
  const exitBtn = document.getElementById('measExit');

  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const _mid = new THREE.Vector3();
  const _va = new THREE.Vector3(), _vb = new THREE.Vector3(), _vc = new THREE.Vector3();
  const _ab = new THREE.Vector3(), _ap = new THREE.Vector3(), _proj = new THREE.Vector3();

  const lineMat = new THREE.LineBasicMaterial({ color: '#002FA7', depthTest: false, transparent: true, opacity: 0.96 });
  const prevMat = new THREE.LineDashedMaterial({ color: '#002FA7', dashSize: 0.16, gapSize: 0.10, depthTest: false, transparent: true, opacity: 0.85 });
  const dotGeo = new THREE.SphereGeometry(0.055, 16, 12);
  const dotMat = new THREE.MeshBasicMaterial({ color: '#002FA7', depthTest: false });
  const ringGeo = new THREE.SphereGeometry(0.084, 16, 12);
  const ringMat = new THREE.MeshBasicMaterial({ color: '#ffffff', depthTest: false, transparent: true, opacity: 0.92 });
  const snapRingGeo = new THREE.SphereGeometry(0.115, 18, 12);
  const snapRingMat = new THREE.MeshBasicMaterial({ color: '#10b981', depthTest: false, transparent: true, opacity: 0.45 });

  // Live hover cursor for Start Point (shows magnetic edge-line lock BEFORE clicking!)
  const hoverCursor = new THREE.Group();
  const hcSnap = new THREE.Mesh(snapRingGeo, snapRingMat);
  const hcOuter = new THREE.Mesh(ringGeo, ringMat);
  const hcInner = new THREE.Mesh(dotGeo, dotMat);
  hcSnap.renderOrder = 997; hcOuter.renderOrder = 998; hcInner.renderOrder = 999;
  hoverCursor.add(hcSnap, hcOuter, hcInner);
  hoverCursor.visible = false;
  group.add(hoverCursor);

  let active = false;
  let nightMode = false;
  let pendingStart = null;
  let previewEnd = null;
  let previewAxis = '';
  let previewObj = null;
  let previewEl = null;
  const items = [];
  let nextId = 1;

  function makeDot(pos, snapped = false) {
    const g = new THREE.Group();
    if (snapped) {
      const halo = new THREE.Mesh(snapRingGeo, snapRingMat);
      halo.renderOrder = 997;
      g.add(halo);
    }
    const outer = new THREE.Mesh(ringGeo, ringMat);
    const inner = new THREE.Mesh(dotGeo, dotMat);
    outer.renderOrder = 998; inner.renderOrder = 999;
    g.add(outer, inner);
    g.position.copy(pos);
    return g;
  }

  // Magnetic snap onto true architectural edge lines (horizontal or vertical boundary edges of hit face;
  // skips internal triangulation diagonals and never jumps aggressively to corners/vertices).
  function snapToArchEdge(hit) {
    const pt = hit.point.clone();
    const o = hit.object;
    const face = hit.face;
    const posAttr = o?.geometry?.attributes?.position;
    if (!face || !posAttr) return { point: pt, snapped: false };

    _va.fromBufferAttribute(posAttr, face.a).applyMatrix4(o.matrixWorld);
    _vb.fromBufferAttribute(posAttr, face.b).applyMatrix4(o.matrixWorld);
    _vc.fromBufferAttribute(posAttr, face.c).applyMatrix4(o.matrixWorld);

    const edges = [[_va, _vb], [_vb, _vc], [_vc, _va]];
    let bestD = EDGE_SNAP_DIST;
    let bestPt = null;

    for (const [e0, e1] of edges) {
      const dx = e1.x - e0.x, dy = e1.y - e0.y, dz = e1.z - e0.z;
      const lenSq = dx * dx + dy * dy + dz * dz;
      if (lenSq < 1e-4) continue;
      // Keep ONLY true horizontal or vertical architectural edges (skip slanted face triangulation diagonals!)
      const isHoriz = Math.abs(dy) < 0.006;
      const isVert = Math.hypot(dx, dz) < 0.006;
      if (!isHoriz && !isVert) continue;

      _ab.set(dx, dy, dz);
      _ap.subVectors(pt, e0);
      // Clamp cleanly inside edge segment without forcing jumps onto endpoints/vertices
      const t = Math.max(0.0, Math.min(1.0, _ap.dot(_ab) / lenSq));
      _proj.copy(e0).addScaledVector(_ab, t);
      const dist = pt.distanceTo(_proj);
      if (dist < bestD) {
        bestD = dist;
        bestPt = _proj.clone();
      }
    }
    if (bestPt) return { point: bestPt, snapped: true };
    return { point: pt, snapped: false };
  }

  function applyOrthoSnap(a, rawB, forceStrong = false) {
    const b = rawB.clone();
    const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
    const len = Math.hypot(dx, dy, dz);
    if (len < 0.04) return { b, axis: '' };
    const adx = Math.abs(dx), ady = Math.abs(dy), adz = Math.abs(dz);
    if (forceStrong) {
      if (adx >= ady && adx >= adz) { b.y = a.y; b.z = a.z; return { b, axis: 'X' }; }
      if (adz >= adx && adz >= ady) { b.x = a.x; b.y = a.y; return { b, axis: 'Z' }; }
      b.x = a.x; b.z = a.z; return { b, axis: '垂直' };
    }
    if (Math.hypot(dy, dz) / len < SNAP_SIN) { b.y = a.y; b.z = a.z; return { b, axis: 'X' }; }
    if (Math.hypot(dx, dy) / len < SNAP_SIN) { b.x = a.x; b.y = a.y; return { b, axis: 'Z' }; }
    if (Math.hypot(dx, dz) / len < SNAP_SIN) { b.x = a.x; b.z = a.z; return { b, axis: '垂直' }; }
    if (ady / len < 0.11) { b.y = a.y; return { b, axis: '水平' }; }
    return { b, axis: '' };
  }

  function formatLabel(a, b, axis, id = null) {
    const dist = a.distanceTo(b);
    const mm = Math.round(dist * 1000);
    const horiz = Math.hypot(b.x - a.x, b.z - a.z);
    const dy = Math.abs(b.y - a.y);
    const axisTag = axis ? `<span class="ml-ax">${axis}</span>` : '';
    const sub = (horiz > 0.04 && dy > 0.04)
      ? `<span class="ml-sub">水平 ${horiz.toFixed(2)}m · 高差 ${dy.toFixed(2)}m</span>`
      : '';
    const del = id !== null ? `<button class="ml-x" data-del="${id}" title="删除此测量">×</button>` : '';
    return `<div class="ml-top">${axisTag}<b>${dist.toFixed(2)} m</b><em>${mm} mm</em>${del}</div>${sub}`;
  }

  function clearPreview() {
    if (previewObj) {
      previewObj.traverse(o => { if (o.geometry && o.geometry !== dotGeo && o.geometry !== ringGeo && o.geometry !== snapRingGeo) o.geometry.dispose(); });
      group.remove(previewObj);
      previewObj = null;
    }
    if (previewEl) { previewEl.remove(); previewEl = null; }
    previewEnd = null;
    previewAxis = '';
  }

  function updatePreview(a, b, axis, endSnapped = false) {
    clearPreview();
    const g = new THREE.Group();
    g.add(makeDot(a, false));
    if (b) {
      g.add(makeDot(b, endSnapped));
      const geo = new THREE.BufferGeometry().setFromPoints([a, b]);
      const line = new THREE.Line(geo, prevMat);
      line.computeLineDistances();
      line.renderOrder = 999;
      g.add(line);
      if (labelBox) {
        const el = document.createElement('div');
        el.className = 'm-pill preview';
        el.innerHTML = formatLabel(a, b, axis, null);
        labelBox.appendChild(el);
        previewEl = el;
      }
      previewEnd = b.clone();
      previewAxis = axis;
    }
    group.add(g);
    previewObj = g;
    placeLabels();
    onChange?.();
  }

  function addSegment(a, b, axis = '') {
    const id = nextId++;
    const g = new THREE.Group();
    g.add(makeDot(a), makeDot(b));
    const geo = new THREE.BufferGeometry().setFromPoints([a, b]);
    const line = new THREE.Line(geo, lineMat);
    line.renderOrder = 999;
    g.add(line);
    group.add(g);

    let el = null;
    if (labelBox) {
      el = document.createElement('div');
      el.className = 'm-pill';
      el.innerHTML = formatLabel(a, b, axis, id);
      el.querySelector('.ml-x')?.addEventListener('click', e => {
        e.stopPropagation();
        removeById(id);
      });
      labelBox.appendChild(el);
    }
    items.push({ id, a: a.clone(), b: b.clone(), axis, grp: g, el });
    syncUI();
    placeLabels();
    onChange?.();
    return id;
  }

  function removeById(id) {
    const idx = items.findIndex(x => x.id === id);
    if (idx < 0) return;
    const [it] = items.splice(idx, 1);
    it.grp.traverse(o => { if (o.geometry && o.geometry !== dotGeo && o.geometry !== ringGeo && o.geometry !== snapRingGeo) o.geometry.dispose(); });
    group.remove(it.grp);
    it.el?.remove();
    syncUI();
    onChange?.();
  }

  function undo() {
    if (pendingStart) {
      pendingStart = null;
      clearPreview();
      syncUI();
      onChange?.();
      return;
    }
    if (items.length) removeById(items[items.length - 1].id);
  }

  function clearAll() {
    pendingStart = null;
    hoverCursor.visible = false;
    clearPreview();
    while (items.length) removeById(items[items.length - 1].id);
    syncUI();
    onChange?.();
  }

  function pickPoint(clientX, clientY) {
    const rect = domElement.getBoundingClientRect();
    ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(ndc, camera);
    const roots = (getPickables?.() || []).filter(o => o && o.visible);
    const hits = raycaster.intersectObjects(roots, true);
    for (const h of hits) {
      const o = h.object;
      if (!o.isMesh || !o.visible) continue;
      if (o.name === 'glass' || o.name === 'drape-sheer' || o.name === 'leaf-cards' || o.userData?.aoProxy) continue;
      let p = o.parent, vis = true;
      while (p) { if (!p.visible) { vis = false; break; } p = p.parent; }
      if (!vis) continue;
      return snapToArchEdge(h);
    }
    return null;
  }

  function placeLabels() {
    const W = innerWidth, H = innerHeight;
    const proj = (a, b, el) => {
      if (!el) return;
      _mid.copy(a).add(b).multiplyScalar(0.5).project(camera);
      if (_mid.z > 1) { el.style.display = 'none'; return; }
      el.style.display = '';
      el.style.transform = `translate3d(${((_mid.x + 1) / 2 * W).toFixed(1)}px,${((1 - _mid.y) / 2 * H).toFixed(1)}px,0) translate(-50%,-115%)`;
    };
    for (const it of items) proj(it.a, it.b, it.el);
    if (pendingStart && previewEnd && previewEl) proj(pendingStart, previewEnd, previewEl);
  }

  function syncUI(snappedHint = false) {
    bar?.classList.toggle('show', active);
    document.body.classList.toggle('measuring', active);
    const btn = document.getElementById('cMeas');
    btn?.classList.toggle('on', active);
    if (tipEl) {
      if (!active) tipEl.textContent = '';
      else if (pendingStart) tipEl.textContent = snappedHint ? '已吸附边线 · 点击确定终点' : '点击确定终点 · 边线/正交自动吸附';
      else tipEl.textContent = snappedHint
        ? '已吸附边线 · 点击确定起点'
        : (items.length ? `已测 ${items.length} 段 · 靠近墙边自动吸附起点` : '靠近墙边/地面自动吸附起点');
    }
    if (undoBtn) undoBtn.disabled = !pendingStart && !items.length;
    if (clearBtn) clearBtn.disabled = !pendingStart && !items.length;
    if (exitBtn) exitBtn.style.display = active ? '' : 'none';
  }

  function setActive(v) {
    const next = !!v;
    if (!next) {
      active = false;
      clearAll(); // Auto-clear ALL measurements whenever exiting measure mode!
      return;
    }
    active = true;
    syncUI();
    onChange?.();
  }

  function setNight(isNight) {
    nightMode = !!isNight;
    const col = nightMode ? '#7ea8ff' : '#002FA7';
    lineMat.color.set(col);
    prevMat.color.set(col);
    dotMat.color.set(col);
  }

  let downPos = null, activePointers = 0;
  domElement.addEventListener('pointerdown', e => {
    activePointers++;
    if (!active || activePointers > 1 || (e.pointerType === 'mouse' && e.button !== 0)) { downPos = null; return; }
    downPos = { x: e.clientX, y: e.clientY, id: e.pointerId };
  }, { passive: true });

  domElement.addEventListener('pointerup', e => {
    activePointers = Math.max(0, activePointers - 1);
    if (!active || !downPos || downPos.id !== e.pointerId) return;
    const moved = Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y);
    downPos = null;
    if (moved > 6) return;
    const hit = pickPoint(e.clientX, e.clientY);
    if (!hit) return;
    if (!pendingStart) {
      pendingStart = hit.point;
      hoverCursor.visible = false;
      updatePreview(pendingStart, null, '', hit.snapped);
      syncUI(false);
    } else {
      const { b, axis } = applyOrthoSnap(pendingStart, hit.point, e.shiftKey);
      if (pendingStart.distanceTo(b) > 0.02) addSegment(pendingStart, b, axis);
      pendingStart = null;
      clearPreview();
      syncUI(false);
    }
  }, { passive: true });

  domElement.addEventListener('pointercancel', () => { activePointers = 0; downPos = null; }, { passive: true });

  domElement.addEventListener('pointermove', e => {
    if (!active || e.pointerType === 'touch') return;
    const hit = pickPoint(e.clientX, e.clientY);
    if (!hit) {
      if (!pendingStart && hoverCursor.visible) { hoverCursor.visible = false; onChange?.(); }
      return;
    }
    if (!pendingStart) {
      // Live Start-Point magnetic edge-line cursor preview!
      hoverCursor.position.copy(hit.point);
      hcSnap.visible = hit.snapped;
      hoverCursor.visible = true;
      syncUI(hit.snapped);
      onChange?.();
    } else {
      hoverCursor.visible = false;
      const { b, axis } = applyOrthoSnap(pendingStart, hit.point, e.shiftKey);
      updatePreview(pendingStart, b, axis, hit.snapped);
      syncUI(hit.snapped);
    }
  }, { passive: true });

  domElement.addEventListener('pointerleave', () => {
    if (hoverCursor.visible) { hoverCursor.visible = false; onChange?.(); }
  }, { passive: true });

  undoBtn?.addEventListener('click', e => { e.stopPropagation(); undo(); });
  clearBtn?.addEventListener('click', e => { e.stopPropagation(); clearAll(); });
  exitBtn?.addEventListener('click', e => { e.stopPropagation(); setActive(false); });

  return {
    group,
    get active() { return active; },
    get count() { return items.length; },
    setActive,
    toggle: () => setActive(!active),
    cancelOrExit() {
      if (pendingStart) { pendingStart = null; clearPreview(); syncUI(); onChange?.(); return true; }
      if (active) { setActive(false); return true; }
      return false;
    },
    addPair(p1, p2) {
      const a = new THREE.Vector3(...p1), rawB = new THREE.Vector3(...p2);
      const { b, axis } = applyOrthoSnap(a, rawB, false);
      return addSegment(a, b, axis);
    },
    undo,
    clear: clearAll,
    placeLabels,
    setNight,
  };
}
