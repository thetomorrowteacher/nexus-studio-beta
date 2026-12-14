// Nexus Studio — Sketch and pull. Draw a flat outline on the ground or on top of something, then pull it up into a solid.
// Solids made this way remember their outline and height, so they can be pulled taller or shorter later. Also a tape measure.
import * as THREE from 'three';
import { h } from './ui.js';

export function initSketch(ctx) {
  const { bus } = ctx, canvas = ctx.renderer.domElement, host = canvas.parentElement;
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), LINE = new THREE.LineBasicMaterial({ color: 0x22e3f2, depthTest: false }), FILL = new THREE.MeshStandardMaterial({ color: 0x22e3f2, transparent: true, opacity: .55 });
  let st = null;   // { mode: 'rect'|'poly'|'circle'|'measure', phase: 'draw'|'pull', pts: [Vector3], y, cur, line, mesh, h, y0, target, oldH }
  const pill = h('div', { class: 'sk-pill', hidden: true, role: 'toolbar', 'aria-label': 'Sketch and pull' }); host.append(pill);
  const snap = v => { const s = ctx.settings; if (s.snapOn) { v.x = Math.round(v.x / s.snap) * s.snap; v.z = Math.round(v.z / s.snap) * s.snap; } return v; };
  const fmt = n => (Math.round(n * 100) / 100) + ' m';
  function planePoint(e, y) { const r = canvas.getBoundingClientRect(); ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); ray.setFromCamera(ndc, ctx.camera); const v = new THREE.Vector3(); return ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -y), v) ? v : null; }
  const outline = () => { if (st.mode === 'rect' && st.pts.length === 1 && st.cur) { const a = st.pts[0], b = st.cur; return [a, new THREE.Vector3(b.x, a.y, a.z), new THREE.Vector3(b.x, a.y, b.z), new THREE.Vector3(a.x, a.y, b.z)]; }
    if (st.mode === 'circle' && st.pts.length === 1 && st.cur) { const c = st.pts[0], r = Math.max(.05, c.distanceTo(st.cur)); return Array.from({ length: 32 }, (_, i) => new THREE.Vector3(c.x + Math.cos(i / 32 * 6.2832) * r, c.y, c.z + Math.sin(i / 32 * 6.2832) * r)); }
    return st.cur && st.phase === 'draw' ? [...st.pts, st.cur] : st.pts; };
  // geometry for an outline (points relative to its centre) pulled up to a height
  function solid(rel, height) { const sh = new THREE.Shape(); rel.forEach(([x, z], i) => i ? sh.lineTo(x, -z) : sh.moveTo(x, -z)); sh.closePath(); const g = new THREE.ExtrudeGeometry(sh, { depth: Math.max(.02, height), bevelEnabled: false, curveSegments: 4 }); g.rotateX(-Math.PI / 2); return g; }
  function makeObject(sk, opts = {}) { const m = new THREE.Mesh(solid(sk.pts, sk.h), new THREE.MeshStandardMaterial({ color: sk.color || 0x8fb7ff, roughness: .7 })); m.castShadow = true; m.receiveShadow = true; m.userData = { nid: opts.nid || ctx.uid(), sketch: { pts: sk.pts, h: sk.h }, role: opts.role || 'solid', beh: [] }; m.name = ctx.uniqueName(opts.name || 'Shape'); if (opts.pos) m.position.set(...opts.pos); return m; }
  function paint() { if (!st) return; if (st.line) { ctx.scene.remove(st.line); st.line.geometry.dispose(); st.line = null; } if (st.mesh) { ctx.scene.remove(st.mesh); st.mesh.geometry.dispose(); st.mesh = null; }
    const pts = outline(); if (pts.length > 1) { const g = new THREE.BufferGeometry().setFromPoints(st.mode === 'measure' ? pts : [...pts, pts[0]].map(p => p.clone().setY(p.y + .02))); st.line = new THREE.Line(g, LINE); st.line.renderOrder = 999; ctx.scene.add(st.line); }
    if (st.phase === 'pull' && !st.target) { const c = centre(st.pts); st.mesh = new THREE.Mesh(solid(st.pts.map(p => [p.x - c.x, p.z - c.z]), st.h), FILL); st.mesh.position.set(c.x, st.y, c.z); ctx.scene.add(st.mesh); }
    say(); }
  const centre = pts => { const b = new THREE.Box3().setFromPoints(pts); return b.getCenter(new THREE.Vector3()); };
  function say() { const pts = outline(); let msg = '';
    if (st.mode === 'measure') msg = st.pts.length === 2 ? 'Distance: ' + fmt(st.pts[0].distanceTo(st.pts[1])) + '. Click to measure again.' : st.pts.length && st.cur ? fmt(st.pts[0].distanceTo(st.cur)) : 'Click the first point to measure from.';
    else if (st.phase === 'pull') msg = 'Height ' + fmt(st.h) + '. Move up or down, then click to finish. You can also type a number and press Enter.';
    else if (st.mode === 'rect') msg = st.pts.length && st.cur ? fmt(Math.abs(st.cur.x - st.pts[0].x)) + ' × ' + fmt(Math.abs(st.cur.z - st.pts[0].z)) + '. Click the opposite corner.' : 'Click one corner on the ground or on top of something.';
    else if (st.mode === 'circle') msg = st.pts.length && st.cur ? 'Radius ' + fmt(st.pts[0].distanceTo(st.cur)) + '. Click to set the size.' : 'Click where the middle goes.';
    else msg = pts.length > 1 ? 'Side ' + fmt(pts[pts.length - 1].distanceTo(pts[pts.length - 2])) + '. Click the next corner. Click the first corner again, or double-click, to close the shape.' : 'Click each corner of your shape.';
    const b = (k, l, tip) => h('button', { class: st.mode === k && st.phase === 'draw' ? 'on' : '', 'aria-pressed': String(st.mode === k), title: tip, onclick: () => start(k) }, l);
    pill.replaceChildren(b('rect', 'Rectangle', 'Draw a rectangle with two clicks'), b('poly', 'Outline', 'Click each corner of any shape'), b('circle', 'Circle', 'Click the middle, then the edge'), b('measure', 'Measure', 'Measure the distance between two points'), h('span', { class: 'sk-say', role: 'status' }, msg), h('button', { title: 'Finish. A changed height is kept. Esc cancels instead.', onclick: () => (st && st.phase === 'pull' && st.target && st.h !== st.oldH ? finish() : stop()) }, 'Done')); }
  function start(mode) { if (ctx.settings.mode2d) return ctx.toast('Sketch and pull works in 3D worlds. Switch to 3D first.'); if (ctx.playing) ctx.stopPlay(); clear(); ctx.select(null); st = { mode, phase: 'draw', pts: [], y: 0, cur: null, h: 1 }; pill.hidden = false; canvas.style.cursor = 'crosshair'; say(); }
  function clear() { if (!st) return; if (st.line) { ctx.scene.remove(st.line); st.line.geometry.dispose(); } if (st.mesh) { ctx.scene.remove(st.mesh); st.mesh.geometry.dispose(); } if (st.target && st.phase === 'pull') setHeight(st.target, st.oldH); st = null; }
  function stop() { clear(); pill.hidden = true; canvas.style.cursor = ''; }
  function setHeight(o, hh) { o.geometry.dispose(); o.geometry = solid(o.userData.sketch.pts, hh); o.userData.sketch.h = hh; }
  function toPull() { st.phase = 'pull'; st.h = 1; st.y0 = null; st.typed = ''; paint(); }
  function finish() { if (st.target) { const o = st.target, a = st.oldH, b = st.h; st.target = null; ctx.pushCmd({ undo: () => { setHeight(o, a); bus.emit('changed', o); }, redo: () => { setHeight(o, b); bus.emit('changed', o); } }); bus.emit('changed', o); ctx.select(o); return stop(); }
    const c = centre(st.pts), o = makeObject({ pts: st.pts.map(p => [+(p.x - c.x).toFixed(3), +(p.z - c.z).toFixed(3)]), h: st.h }, { pos: [c.x, st.y, c.z] }), mode = st.mode; clear(); ctx.finishAdd(o, {}); start(mode); ctx.toast('Shape made. Draw another, or press Done.'); }
  function pull(o) { if (!o || !o.userData.sketch) return ctx.toast('Select a shape made with Sketch and pull first.'); clear(); st = { mode: 'rect', phase: 'pull', pts: [], y: o.position.y, cur: null, h: o.userData.sketch.h, target: o, oldH: o.userData.sketch.h, y0: null, typed: '' }; pill.hidden = false; canvas.style.cursor = 'ns-resize'; say(); }

  const mine = e => st && e.target === canvas && (e.pointerType !== 'mouse' || e.button === 0 || e.type === 'pointermove');
  host.addEventListener('pointerdown', e => { if (!mine(e)) return; e.stopPropagation(); e.preventDefault();
    if (st.phase === 'pull') return finish();
    if (!st.pts.length) { const g = ctx.groundPoint(e.clientX, e.clientY); st.y = Math.max(0, Math.round(g.y / .05) * .05); }
    const p = planePoint(e, st.y); if (!p) return; snap(p);
    if (st.mode === 'measure') { if (st.pts.length >= 2) st.pts = []; st.pts.push(p); return paint(); }
    if (st.mode === 'poly') { if (st.pts.length > 2 && (p.distanceTo(st.pts[0]) < .3 || e.detail > 1)) { st.cur = null; return toPull(); } if (!st.pts.length || p.distanceTo(st.pts[st.pts.length - 1]) > .01) st.pts.push(p); return paint(); }
    if (!st.pts.length) { st.pts.push(p); return paint(); }
    st.cur = p; const o = outline(); if (st.mode === 'rect' && (Math.abs(p.x - st.pts[0].x) < .05 || Math.abs(p.z - st.pts[0].z) < .05)) return ctx.toast('That rectangle is too thin. Click a corner further away.'); st.pts = o; st.cur = null; toPull(); }, true);
  host.addEventListener('pointermove', e => { if (!st || e.target !== canvas || (e.buttons && e.buttons !== 1)) return; if (e.buttons === 1) e.stopPropagation();
    if (st.phase === 'pull') { if (st.y0 == null) { st.y0 = e.clientY; st.h0 = st.h; } const k = ctx.camera.position.distanceTo(ctx.controls.target) / 500; let hh = Math.max(.05, st.h0 + (st.y0 - e.clientY) * k); if (ctx.settings.snapOn) hh = Math.max(.25, Math.round(hh / .25) * .25); st.h = +hh.toFixed(2); if (st.target) { setHeight(st.target, st.h); say(); } else paint(); return; }
    const p = planePoint(e, st.pts.length ? st.y : Math.max(0, ctx.groundPoint(e.clientX, e.clientY).y)); if (p) { st.cur = snap(p); paint(); } }, true);
  ['pointerup', 'click', 'dblclick'].forEach(t => host.addEventListener(t, e => { if (st && e.target === canvas && (e.pointerType !== 'mouse' || e.button === 0)) e.stopPropagation(); }, true));
  window.addEventListener('keydown', e => { if (!st || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
    if (e.key === 'Escape') { e.stopImmediatePropagation(); return stop(); }
    if (st.phase === 'pull') { if (/^[0-9.]$/.test(e.key)) { e.stopImmediatePropagation(); st.typed += e.key; const v = parseFloat(st.typed); if (v > 0) { st.h = Math.min(200, v); st.y0 = null; st.target ? (setHeight(st.target, st.h), say()) : paint(); } } else if (e.key === 'Enter') { e.stopImmediatePropagation(); finish(); } else if (e.key === 'Backspace') { e.stopImmediatePropagation(); st.typed = st.typed.slice(0, -1); } }
    else if (e.key === 'Enter' && st.mode === 'poly' && st.pts.length > 2) { e.stopImmediatePropagation(); st.cur = null; toPull(); } }, true);
  bus.on('mode', () => { if (st && ctx.playing) stop(); });

  // save and load: a sketched solid is stored as its outline and height
  const serBase = ctx.serializeObject, createBase = ctx.createFromData;
  ctx.serializeObject = o => { const d = serBase(o); if (o.userData.sketch) d.sketch = { pts: o.userData.sketch.pts, h: o.userData.sketch.h }; return d; };
  ctx.createFromData = d => { if (!d.sketch || !Array.isArray(d.sketch.pts) || d.sketch.pts.length < 3) return createBase(d); const o = makeObject(d.sketch, { nid: d.nid, name: d.name, role: d.role, pos: d.pos }); ctx.finishAdd(o, { silent: true }); ctx.applyObjectData(o, d); return o; };
  ctx.sketch = { start, stop, pull, get active() { return !!st; }, get state() { return st; }, make: (pts, hh, pos) => ctx.finishAdd(makeObject({ pts, h: hh }, { pos }), {}) };
}
