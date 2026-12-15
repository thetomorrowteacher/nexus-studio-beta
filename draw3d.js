// Nexus Studio — Draw in 3D (O6 D): sketch strokes in the scene for 3D storyboards and quick ideas.
//   Brushes share their names and feel with the 2D brush engine (brush.js): Pen, Pencil and Marker, plus Glow and Flat
//   (a ribbon that lies on the drawing plane). Strokes land on a plane facing you, on the ground, or on the surfaces of
//   objects. Pen pressure changes the width. Every stroke is one undo step.
//   The strokes belong to a Drawing object (userData.strokes, in the Drawing's own space), so a drawing moves, hides,
//   saves and plays like any other object. Hold Alt and drag to turn the view while drawing.
import * as THREE from 'three';
import { h } from './ui.js';
import { ASSETS } from './assets.js';
import { BRUSHES as B2D, pressureOf } from './brush.js';

export const BRUSHES = {
  pen:    { name: B2D.pen.name, w: [.35, .65], seg: 8, taper: true, rough: .6 },
  pencil: { name: B2D.pencil.name, w: [.45, .3], seg: 5, taper: true, rough: .95, grey: .18 },
  marker: { name: B2D.marker.name, w: [1, 0], seg: 8, taper: false, rough: .45 },
  glow:   { name: 'Glow', w: [.6, .4], seg: 8, taper: true, glow: true },
  flat:   { name: 'Flat', w: [1, 0], flat: true, taper: false, rough: .7 },
};
const MAX_PTS = 1500, MAX_STROKES = 500;
if (!ASSETS.some(a => a.id === 'drawing')) ASSETS.push({ id: 'drawing', name: 'Drawing', cat: 'Props', hidden: true, make: () => new THREE.Group() });

/* ---------- stroke geometry: a tube (or flat ribbon) whose width follows the pen ---------- */
export function strokeGeometry(st) {
  const br = BRUSHES[st.b] || BRUSHES.pen, raw = st.p || [], P = [], R = [];
  for (let i = 0; i + 3 < raw.length + 1 && i < raw.length; i += 4) { P.push(new THREE.Vector3(raw[i], raw[i + 1], raw[i + 2])); R.push(raw[i + 3] ?? 1); }
  const size = st.s || .03; if (!P.length) return null;
  if (P.length === 1) { P.push(P[0].clone().add(new THREE.Vector3(size * .3, 0, 0))); R.push(R[0]); }
  const n = P.length, rad = P.map((p, i) => { let r = size * (br.w[0] + br.w[1] * R[i]); if (br.taper && n > 4) { const e = Math.min(i, n - 1 - i) / Math.min(6, n / 2); r *= Math.min(1, .25 + .75 * e); } return Math.max(size * .08, r); });
  const Tn = P.map((p, i) => P[Math.min(n - 1, i + 1)].clone().sub(P[Math.max(0, i - 1)]).normalize());
  const pos = [], nor = [], idx = [];
  if (br.flat) { const N = new THREE.Vector3(...(st.n || [0, 0, 1])).normalize();
    for (let i = 0; i < n; i++) { let s = new THREE.Vector3().crossVectors(Tn[i], N); if (s.lengthSq() < 1e-8) s.set(1, 0, 0); s.normalize().multiplyScalar(rad[i]);
      pos.push(...P[i].clone().add(s).toArray(), ...P[i].clone().sub(s).toArray()); nor.push(...N.toArray(), ...N.toArray()); if (i) { const a = (i - 1) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
  } else { const S = br.seg; let N0 = new THREE.Vector3(0, 1, 0); if (Math.abs(N0.dot(Tn[0])) > .9) N0.set(1, 0, 0); N0.sub(Tn[0].clone().multiplyScalar(N0.dot(Tn[0]))).normalize(); let Nn = N0;
    for (let i = 0; i < n; i++) { if (i) { const t = Nn.clone().sub(Tn[i].clone().multiplyScalar(Nn.dot(Tn[i]))); if (t.lengthSq() > 1e-10) Nn = t.normalize(); } const Bn = new THREE.Vector3().crossVectors(Tn[i], Nn);
      for (let k = 0; k < S; k++) { const a = k / S * Math.PI * 2, d = Nn.clone().multiplyScalar(Math.cos(a)).addScaledVector(Bn, Math.sin(a)); pos.push(...P[i].clone().addScaledVector(d, rad[i]).toArray()); nor.push(...d.toArray()); }
      if (i) for (let k = 0; k < S; k++) { const a = (i - 1) * S + k, b = (i - 1) * S + (k + 1) % S, c = i * S + k, d = i * S + (k + 1) % S; idx.push(a, c, b, b, c, d); } }
    for (const [i, sgn] of [[0, -1], [n - 1, 1]]) { const c = pos.length / 3; pos.push(...P[i].clone().addScaledVector(Tn[i], sgn * rad[i] * .6).toArray()); nor.push(...Tn[i].clone().multiplyScalar(sgn).toArray());
      for (let k = 0; k < S; k++) { const a = i * S + k, b = i * S + (k + 1) % S; sgn < 0 ? idx.push(c, b, a) : idx.push(c, a, b); } } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx); g.computeBoundingSphere(); return g;
}
function strokeMaterial(st) { const br = BRUSHES[st.b] || BRUSHES.pen, c = new THREE.Color(st.c || '#ffffff');
  if (br.glow) return new THREE.MeshBasicMaterial({ color: c.clone().multiplyScalar(1.6), toneMapped: false });
  if (br.grey) c.lerp(new THREE.Color(0x777777), br.grey); return new THREE.MeshStandardMaterial({ color: c, roughness: br.rough, metalness: 0, side: br.flat ? THREE.DoubleSide : THREE.FrontSide }); }

export function initDraw3d(ctx) {
  const { bus } = ctx, T = THREE, $ = id => document.getElementById(id), canvas = ctx.renderer.domElement, vp = $('viewport');
  if (ctx.plus && ctx.plus.objKeys && !ctx.plus.objKeys.includes('strokes')) ctx.plus.objKeys.push('strokes');
  // the autosave may have been restored before this module registered its keys: pick them up now (as modifiers.js does)
  (function lateRestore() { if (ctx.booting) return setTimeout(lateRestore, 100); let p = null; try { p = JSON.parse(localStorage.getItem('nexus.autosave.v1') || 'null'); } catch (e) { p = null; }
    if (!p || !Array.isArray(p.objects)) return; let n = 0; for (const d of p.objects) { const o = d.nid && ctx.byNid(d.nid); if (o) for (const k of ['strokes']) if (d[k] != null && o.userData[k] == null) { o.userData[k] = d[k]; n++; } } if (n) bus.emit('changed'); })();

  const built = new WeakMap();   // drawing -> the strokes array it was last built from
  function build(o) { const list = o.userData.strokes || []; [...o.children].forEach(c => { if (c.userData.stroke != null) { o.remove(c); c.geometry.dispose(); c.material.dispose(); } });
    list.forEach((st, i) => { const g = strokeGeometry(st); if (!g) return; const m = new T.Mesh(g, strokeMaterial(st)); m.name = 'Stroke'; m.userData.stroke = i; m.castShadow = !BRUSHES[st.b]?.glow; o.add(m); }); built.set(o, list); }
  const isDrawing = o => o && o.userData && o.userData.assetId === 'drawing';
  bus.on('frame', () => { for (const o of ctx.things()) if (isDrawing(o) && built.get(o) !== (o.userData.strokes || null) && !(D && D.o === o && D.live)) { if (!o.userData.strokes) o.userData.strokes = null; build(o); built.set(o, o.userData.strokes || null); } });

  /* ---------- the drawing session ---------- */
  const opt = { brush: 'pen', color: '#22e3f2', size: .03, plane: 'view', erase: false };
  let D = null;   // { o, live, pts, mesh, plane, n }
  const ray = new T.Raycaster(), ndc = new T.Vector2();
  const guide = new T.Mesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ color: 0x22e3f2, transparent: true, opacity: .06, depthWrite: false, side: T.DoubleSide }));
  const guideGrid = new T.GridHelper(1, 20, 0x22e3f2, 0x22e3f2); guideGrid.material.transparent = true; guideGrid.material.opacity = .25; guideGrid.rotation.x = Math.PI / 2; guide.add(guideGrid);
  guide.userData.helper = true; guide.visible = false; guide.renderOrder = 997; ctx.scene.add(guide);
  const setRay = (x, y) => { const r = canvas.getBoundingClientRect(); ndc.set((x - r.left) / r.width * 2 - 1, -(y - r.top) / r.height * 2 + 1); ray.setFromCamera(ndc, ctx.camera); };
  const groundY = () => (ctx.ground && ctx.ground.position ? ctx.ground.position.y : 0);
  function surfaceHit(x, y) { setRay(x, y); const list = ctx.things().filter(o => o.visible && !(D && D.o === o)); const hits = ray.intersectObjects(list, true).filter(hh => hh.object.isMesh && !hh.object.userData.helper); return hits[0] || null; }
  function planeFor(x, y) { if (opt.plane === 'ground') return new T.Plane(new T.Vector3(0, 1, 0), -(groundY() + .01));
    const hh = surfaceHit(x, y), at = hh ? hh.point : ctx.controls.target.clone(); return new T.Plane().setFromNormalAndCoplanarPoint(ctx.camera.getWorldDirection(new T.Vector3()).negate(), at); }
  function showGuide() { if (!D || opt.plane === 'surface' || opt.erase) { guide.visible = false; return; } const pl = D.plane || planeFor(innerWidth / 2, innerHeight / 2), c = pl.projectPoint(ctx.controls.target.clone(), new T.Vector3());
    guide.position.copy(c); guide.quaternion.setFromUnitVectors(new T.Vector3(0, 0, 1), pl.normal); const s = Math.max(4, ctx.camera.position.distanceTo(c) * 1.2); guide.scale.setScalar(s); guide.visible = true; }
  function start() { if (ctx.playing) return ctx.toast('Stop playing first.'); if (ctx.sculpt && ctx.sculpt.active) ctx.sculpt.stop(); if (ctx.pose3d && ctx.pose3d.active) ctx.pose3d.stop();
    const sel = ctx.getSelected && ctx.getSelected(); D = { o: isDrawing(sel) ? sel : null }; if (D.o) ctx.tc.detach(); vp.classList.add('drawing3d'); D.plane = null; showGuide(); bar(); }
  function stop() { if (!D) return; const o = D.o; if (D.mesh) { D.mesh.parent && D.mesh.parent.remove(D.mesh); } D = null; guide.visible = false; vp.classList.remove('drawing3d'); bar(); ctx.controls.enabled = !ctx.playing; if (o && o.parent) ctx.select(o); }
  function ensureDrawing(at) { if (D.o && D.o.parent) return D.o; D.adopting = true; const o = ctx.addAsset('drawing', { pos: [at.x, at.y, at.z] }); D.adopting = false; if (!o) return null; o.userData.strokes = []; built.set(o, o.userData.strokes); D.o = o; ctx.tc.detach(); return o; }
  function pointAt(x, y) { if (opt.plane === 'surface') { const hh = surfaceHit(x, y); if (!hh) return null; const nrm = hh.face ? hh.face.normal.clone().transformDirection(hh.object.matrixWorld) : new T.Vector3(0, 1, 0); D.lastN = nrm; return hh.point.clone().addScaledVector(nrm, opt.size * .6); }
    setRay(x, y); return ray.ray.intersectPlane(D.plane, new T.Vector3()); }
  function livePreview() { const o = D.o, st = { b: opt.brush, c: opt.color, s: opt.size, n: D.n, p: D.pts }; const g = strokeGeometry(st); if (!g) return;
    if (!D.mesh) { D.mesh = new T.Mesh(g, strokeMaterial(st)); D.mesh.userData.helper = true; o.add(D.mesh); } else { D.mesh.geometry.dispose(); D.mesh.geometry = g; } }
  function eraseAt(x, y) { if (!D.o) return; setRay(x, y); const hh = ray.intersectObjects(D.o.children.filter(c => c.userData.stroke != null), false)[0]; if (!hh) return; D.gone.add(hh.object.userData.stroke); hh.object.visible = false; }
  vp.addEventListener('pointerdown', e => {
    if (!D || e.button !== 0 || e.target !== canvas || e.altKey) return; e.preventDefault(); e.stopPropagation(); ctx.controls.enabled = false; canvas.setPointerCapture?.(e.pointerId);
    if (opt.erase) { D.gone = new Set(); D.erasing = true; eraseAt(e.clientX, e.clientY); return; }
    if (opt.plane !== 'surface') D.plane = planeFor(e.clientX, e.clientY); const p = pointAt(e.clientX, e.clientY); if (!p) return;
    const o = ensureDrawing(p); if (!o) return; o.updateMatrixWorld(true); D.n = opt.plane === 'surface' ? null : o.worldToLocal(D.plane.normal.clone().add(o.getWorldPosition(new T.Vector3()))).toArray().map(v => +v.toFixed(3));
    const l = o.worldToLocal(p.clone()); D.pts = [+l.x.toFixed(3), +l.y.toFixed(3), +l.z.toFixed(3), +pressureOf(e).toFixed(2)]; D.smooth = l.clone(); D.live = true; showGuide(); livePreview(); }, true);
  window.addEventListener('pointermove', e => { if (!D) return; if (D.erasing) { eraseAt(e.clientX, e.clientY); return; } if (!D.live) return;
    const evs = e.getCoalescedEvents ? (e.getCoalescedEvents() || [e]) : [e]; let added = false;
    for (const ev of evs.length ? evs : [e]) { const p = pointAt(ev.clientX, ev.clientY); if (!p) continue; const l = D.o.worldToLocal(p.clone()); D.smooth.lerp(l, .55);
      const n = D.pts.length, last = new T.Vector3(D.pts[n - 4], D.pts[n - 3], D.pts[n - 2]); if (last.distanceTo(D.smooth) < Math.max(.004, opt.size * .3) || n / 4 >= MAX_PTS) continue;
      D.pts.push(+D.smooth.x.toFixed(3), +D.smooth.y.toFixed(3), +D.smooth.z.toFixed(3), +pressureOf(ev).toFixed(2)); added = true; }
    if (added) livePreview(); });
  window.addEventListener('pointerup', () => { if (!D) return; ctx.controls.enabled = !ctx.playing;
    if (D.erasing) { D.erasing = false; const o = D.o; if (o && D.gone.size) ctx.setProp(o, 'strokes', (o.userData.strokes || []).filter((_, i) => !D.gone.has(i)), 'Erase strokes'); return; }
    if (!D.live) return; D.live = false; const o = D.o, st = { b: opt.brush, c: opt.color, s: +opt.size.toFixed(3), p: D.pts }; if (D.n) st.n = D.n;
    if (D.mesh) { o.remove(D.mesh); D.mesh.geometry.dispose(); D.mesh.material.dispose(); D.mesh = null; }
    const list = (o.userData.strokes || []).slice(-MAX_STROKES + 1); ctx.setProp(o, 'strokes', list.concat(st), 'Draw a stroke'); });
  bus.on('select', o => { if (!D || D.adopting) return; if (o && o === D.o) { ctx.tc.detach(); return; } if (o && isDrawing(o)) { D.o = o; ctx.tc.detach(); return; } if (o) stop(); });
  bus.on('mode', m => { if (m === 'play') stop(); }); bus.on('removed', o => { if (D && o === D.o) D.o = null; });
  window.addEventListener('keydown', e => { if (!D || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); stop(); return; } const k = Object.keys(BRUSHES), n = '12345'.indexOf(e.key); if (n >= 0 && !e.ctrlKey && !e.metaKey) { opt.brush = k[n]; opt.erase = false; bar(); }
    if (e.key === '[' || e.key === ']') { opt.size = Math.max(.004, Math.min(.4, opt.size * (e.key === ']' ? 1.2 : 1 / 1.2))); bar(); } }, true);
  ctx.controls.addEventListener && ctx.controls.addEventListener('change', () => { if (D && !D.live) showGuide(); });

  /* ---------- the floating draw bar (same look as the sculpt bar) ---------- */
  function bar() { let b = $('draw3d-bar'); if (!D) { if (b) b.remove(); return; }
    const btn = (label, title, on, active) => h('button', { type: 'button', class: 'tool mini' + (active ? ' on' : ''), 'aria-pressed': String(!!active), title, onclick: on }, label);
    const val = h('span', { class: 'sc-val' }, (opt.size * 100).toFixed(1));
    const nb = h('div', { id: 'draw3d-bar', class: 'sculpt-bar', role: 'toolbar', 'aria-label': 'Draw in 3D' },
      h('b', { class: 'sc-title' }, 'Draw in 3D'),
      h('div', { class: 'sc-brushes' }, Object.entries(BRUSHES).map(([k, d], i) => btn(d.name, d.name + ' (' + (i + 1) + ')', () => { opt.brush = k; opt.erase = false; bar(); }, !opt.erase && opt.brush === k)), btn('Eraser', 'Click or drag over strokes to remove them', () => { opt.erase = true; bar(); showGuide(); }, opt.erase)),
      h('label', { class: 'sc-sl', title: 'Colour' }, h('span', null, 'Colour'), h('input', { type: 'color', value: opt.color, 'aria-label': 'Stroke colour', oninput: e => { opt.color = e.target.value; } })),
      h('label', { class: 'sc-sl' }, h('span', null, 'Size'), h('input', { type: 'range', min: .004, max: .4, step: .002, value: opt.size, 'aria-label': 'Stroke size', oninput: e => { opt.size = +e.target.value; val.textContent = (opt.size * 100).toFixed(1); } }), val),
      h('label', { class: 'sc-sl' }, h('span', null, 'Draw on'), h('select', { 'aria-label': 'Draw on', onchange: e => { opt.plane = e.target.value; D.plane = null; showGuide(); } }, [['view', 'A wall facing me'], ['ground', 'The ground'], ['surface', 'Object surfaces']].map(([v, l]) => h('option', { value: v, selected: opt.plane === v }, l)))),
      h('span', { class: 'hint' }, 'Alt-drag turns the view.'),
      h('button', { type: 'button', class: 'tool mini primary', title: 'Finish drawing (Esc)', onclick: () => stop() }, 'Done'));
    if (b) b.replaceWith(nb); else vp.append(nb); }

  ctx.draw3d = { start, stop, get active() { return !!D; }, opt, build };
  if (ctx.addCommand) { ctx.addCommand({ id: 'draw3d:start', label: 'Draw in 3D', studio: 'world', run: () => start() }); ctx.addCommand({ id: 'draw3d:stop', label: 'Stop drawing in 3D', studio: 'world', run: () => stop() }); }
  const tb = $('t-draw3d'); if (tb) tb.onclick = () => (D ? stop() : start());
  bus.on('project-loaded', () => { for (const o of ctx.things()) if (isDrawing(o)) build(o); });
}
