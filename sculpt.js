// Nexus Studio — Sculpt mode (O6 B) and render passes (O6 G) for the 3D studio.
//   Sculpt: brushes that push, pull, smooth, puff up (inflate) or grab the surface, with size, strength and X symmetry.
//   The strokes live in a Sculpt modifier (modifiers.js) as small offsets per point, so they autosave, undo one stroke at a
//   time and can be switched off like any other step. Sculpting adds a Smooth step first when the shape has too few points.
//   Render passes: Color, Clay, Depth and Outline pictures of the current view, saved together as one .zip.
import * as THREE from 'three';
import { h } from './ui.js';
import { decodeDeltas, encodeDeltas } from './modifiers.js';
import { makeZip, dataUrlBytes } from './pdfmini.js';

const BRUSHES = [['push', 'Push', 'Raise the surface where you paint. Hold Shift to dig in.'], ['pull', 'Pull', 'Dig into the surface. Hold Shift to raise it.'], ['smooth', 'Smooth', 'Even out bumps.'],
  ['inflate', 'Inflate', 'Puff the surface out in every direction. Shift shrinks it.'], ['grab', 'Grab', 'Drag a piece of the surface to a new place.']];
const MIN_TRIS = 8000;

export function initSculpt(ctx) {
  const { bus, THREE: T = THREE } = ctx, $ = id => document.getElementById(id), canvas = ctx.renderer.domElement, vp = $('viewport');
  let S = null;   // the live session: { o, m, mod, P, start, weld, nbr, wn, ... }
  const opt = { brush: 'push', size: .35, strength: .5, sym: true };
  const ray = new T.Raycaster(), ndc = new T.Vector2();
  const ring = new T.Mesh(new T.RingGeometry(.92, 1, 48), new T.MeshBasicMaterial({ color: 0x22e3f2, transparent: true, opacity: .9, depthTest: false, side: T.DoubleSide }));
  ring.renderOrder = 999; ring.visible = false; ring.userData.helper = true; ctx.scene.add(ring);
  const tris = g => (g.index ? g.index.count : g.attributes.position.count) / 3;

  /* ---------- the session ---------- */
  function start(o) {
    o = o || (ctx.getSelected && ctx.getSelected()); if (!o) return ctx.toast('Select an object first, then Sculpt.');
    if (ctx.playing) return ctx.toast('Stop playing first.');
    const meshes = ctx.modifiers.meshesOf(o); if (meshes.length !== 1) return ctx.toast(meshes.length ? 'Sculpt works on one shape at a time. Ungroup this first.' : 'There is no shape to sculpt here.');
    let mods = (o.userData.mods || []).slice(), i = mods.findIndex(x => x.type === 'sculpt' && !x.baked);
    if (i >= 0 && mods.slice(i + 1).some(x => x.on !== false && !x.baked)) return ctx.toast('Move Sculpt to the bottom of the Modifiers list, then sculpt again.');
    if (i < 0) {   // add detail first if needed, then the Sculpt step
      const add = [], base = meshes[0].geometry, t0 = tris(base);
      if (t0 < MIN_TRIS && !mods.some(x => x.type === 'subdiv' && x.on !== false)) { let L = 1; while (L < 5 && t0 * Math.pow(4, L) < MIN_TRIS) L++; add.push({ id: ctx.uid(), type: 'subdiv', on: true, p: { level: L, smooth: /Box/.test(base.type) ? .15 : .5 } }); }
      add.push({ id: ctx.uid(), type: 'sculpt', on: true, p: { n: 0, d: '' } }); mods = mods.concat(add); ctx.setProp(o, 'mods', mods, 'Start sculpting');
    } else if (mods[i].on === false) { mods[i] = { ...mods[i], on: true }; ctx.setProp(o, 'mods', mods); }
    if (S) stop(); S = { o }; ctx.select(o); ctx.tc.detach(); grab(); bar(true); vp.classList.add('sculpting');
    ctx.toast('Sculpt: paint on the shape. Drag off the shape to turn the view. Esc when done.'); }
  function grab() {   // (re)read the shape after every rebuild: undo, redo and our own strokes all make a new geometry
    if (!S) return; const o = S.o, m = ctx.modifiers.meshesOf(o)[0], mod = (o.userData.mods || []).find(x => x.type === 'sculpt' && !x.baked);
    if (!m || !mod || !o.parent) { stop(); return; }
    const g = m.geometry, P = g.attributes.position; if (g.boundsTree) g.boundsTree = undefined;
    const q = 1e4, map = new Map(), weld = new Int32Array(P.count); let n = 0;
    for (let i = 0; i < P.count; i++) { const k = Math.round(P.getX(i) * q) + '|' + Math.round(P.getY(i) * q) + '|' + Math.round(P.getZ(i) * q); let v = map.get(k); if (v == null) { v = n++; map.set(k, v); } weld[i] = v; }
    const nb = Array.from({ length: n }, () => new Set()), idx = g.index ? g.index.array : null, nt = idx ? idx.length : P.count;
    for (let t = 0; t < nt; t += 3) { const a = weld[idx ? idx[t] : t], b = weld[idx ? idx[t + 1] : t + 1], c = weld[idx ? idx[t + 2] : t + 2]; nb[a].add(b).add(c); nb[b].add(a).add(c); nb[c].add(a).add(b); }
    const members = Array.from({ length: n }, () => []); for (let i = 0; i < P.count; i++) members[weld[i]].push(i);
    o.updateMatrixWorld(true); const toRoot = new T.Matrix4().copy(o.matrixWorld).invert().multiply(m.matrixWorld);
    Object.assign(S, { m, g, P, mod, weld, nb: nb.map(s => [...s]), members, n, toRoot: new T.Matrix3().setFromMatrix4(toRoot), base: Float32Array.from(P.array), stroke: null }); }
  function stop() { if (!S) return; const o = S.o; S = null; ring.visible = false; bar(false); vp.classList.remove('sculpting'); ctx.controls.enabled = !ctx.playing; if (o && o.parent) { ctx.select(o); o.traverse(c => { if (c.isMesh) { c.geometry.computeBoundingSphere(); c.geometry.computeBoundingBox(); } }); } }

  /* ---------- brushes ---------- */
  function hit(cx, cy) { const r = canvas.getBoundingClientRect(); ndc.set((cx - r.left) / r.width * 2 - 1, -(cy - r.top) / r.height * 2 + 1); ray.setFromCamera(ndc, ctx.camera); const h0 = ray.intersectObject(S.m, false)[0]; return h0 || null; }
  const scaleOf = () => { const s = S.m.getWorldScale(new T.Vector3()); return (Math.abs(s.x) + Math.abs(s.y) + Math.abs(s.z)) / 3 || 1; };
  function dab(lp, R, dir, kind, sign, mirror) {   // lp: point in mesh space; R: radius in mesh space
    const P = S.P, A = P.array, n = S.n, weldPos = i => S.members[i][0];
    const affected = []; for (let v = 0; v < n; v++) { const i = weldPos(v), dx = A[i * 3] - lp.x, dy = A[i * 3 + 1] - lp.y, dz = A[i * 3 + 2] - lp.z, d2 = dx * dx + dy * dy + dz * dz; if (d2 < R * R) { const t = 1 - Math.sqrt(d2) / R; affected.push([v, t * t * (3 - 2 * t)]); } }
    if (!affected.length) return; const k = opt.strength, nrm = S.g.attributes.normal ? S.g.attributes.normal.array : null, move = new Float32Array(affected.length * 3);
    affected.forEach(([v, w], j) => { const i = weldPos(v); let mx = 0, my = 0, mz = 0;
      if (kind === 'smooth') { const nb = S.nb[v]; if (!nb.length) return; let sx = 0, sy = 0, sz = 0; nb.forEach(u => { const q = weldPos(u); sx += A[q * 3]; sy += A[q * 3 + 1]; sz += A[q * 3 + 2]; }); const f = w * k * .6; mx = (sx / nb.length - A[i * 3]) * f; my = (sy / nb.length - A[i * 3 + 1]) * f; mz = (sz / nb.length - A[i * 3 + 2]) * f; }
      else if (kind === 'inflate') { let nx = 0, ny = 0, nz = 0; if (nrm) S.members[v].forEach(q => { nx += nrm[q * 3]; ny += nrm[q * 3 + 1]; nz += nrm[q * 3 + 2]; }); const l = Math.hypot(nx, ny, nz) || 1, f = w * k * R * .08 * sign; mx = nx / l * f; my = ny / l * f; mz = nz / l * f; }
      else { const f = w * k * R * .08 * sign; mx = dir.x * f; my = dir.y * f; mz = dir.z * f; }
      move[j * 3] = mx; move[j * 3 + 1] = my; move[j * 3 + 2] = mz; });
    affected.forEach(([v], j) => S.members[v].forEach(i => { A[i * 3] += move[j * 3]; A[i * 3 + 1] += move[j * 3 + 1]; A[i * 3 + 2] += move[j * 3 + 2]; }));
    if (mirror) { const q = lp.clone(); q.x = -q.x; if (Math.abs(q.x) > R * .25) dab(q, R, new T.Vector3(-dir.x, dir.y, dir.z), kind, sign, false); } }
  function brushNormal(lp, R) { const A = S.P.array, N = S.g.attributes.normal.array, out = new T.Vector3(); for (let i = 0; i < S.P.count; i++) { const dx = A[i * 3] - lp.x, dy = A[i * 3 + 1] - lp.y, dz = A[i * 3 + 2] - lp.z; if (dx * dx + dy * dy + dz * dz < R * R) out.x += N[i * 3], out.y += N[i * 3 + 1], out.z += N[i * 3 + 2]; } return out.lengthSq() ? out.normalize() : null; }
  function refresh() { S.P.needsUpdate = true; S.g.computeVertexNormals(); }
  function strokeEnd() {
    if (!S || !S.stroke) return; S.stroke = null; ctx.controls.enabled = !ctx.playing;
    const A = S.P.array, B = S.base, d = decodeDeltas(S.mod.p && S.mod.p.d), v = new T.Vector3(); let changed = 0;
    for (let i = 0; i < S.P.count; i++) { const dx = A[i * 3] - B[i * 3], dy = A[i * 3 + 1] - B[i * 3 + 1], dz = A[i * 3 + 2] - B[i * 3 + 2]; if (Math.abs(dx) + Math.abs(dy) + Math.abs(dz) < 1e-7) continue;
      v.set(dx, dy, dz).applyMatrix3(S.toRoot); const old = d.get(i) || [0, 0, 0]; d.set(i, [old[0] + v.x, old[1] + v.y, old[2] + v.z]); changed++; }
    if (!changed) return; const o = S.o, id = S.mod.id; ctx.modifiers.update(o, id, { n: S.P.count, d: encodeDeltas(d) }); }
  vp.addEventListener('pointerdown', e => {
    if (!S || e.button !== 0 || e.target !== canvas) return; const hh = hit(e.clientX, e.clientY); if (!hh) return;   // off the shape: the view turns as usual
    e.preventDefault(); e.stopPropagation(); ctx.controls.enabled = false; canvas.setPointerCapture?.(e.pointerId);
    const R = opt.size / scaleOf(), lp = S.m.worldToLocal(hh.point.clone());
    S.stroke = { last: lp.clone(), R, sign: (opt.brush === 'pull' ? -1 : 1) * (e.shiftKey ? -1 : 1) };
    if (opt.brush === 'grab') { const A = S.P.array, w = new Float32Array(S.P.count); for (let i = 0; i < S.P.count; i++) { const d = Math.hypot(A[i * 3] - lp.x, A[i * 3 + 1] - lp.y, A[i * 3 + 2] - lp.z); if (d < R) { const t = 1 - d / R; w[i] = t * t * (3 - 2 * t); } }
      S.stroke.grab = { w, from: Float32Array.from(A), plane: new T.Plane().setFromNormalAndCoplanarPoint(ctx.camera.getWorldDirection(new T.Vector3()).negate(), hh.point), p0: hh.point.clone() }; }
    else paint(lp, R); }, true);
  function paint(lp, R) { const dir = brushNormal(lp, R) || new T.Vector3(0, 1, 0); dab(lp, R, dir, opt.brush === 'pull' ? 'push' : opt.brush, S.stroke.sign, opt.sym); refresh(); }
  window.addEventListener('pointermove', e => {
    if (!S) return; if (!S.stroke) { const hh = e.target === canvas && hit(e.clientX, e.clientY); ring.visible = !!hh; if (hh) { ring.position.copy(hh.point); const n = hh.face ? hh.face.normal.clone().transformDirection(S.m.matrixWorld) : new T.Vector3(0, 1, 0); ring.quaternion.setFromUnitVectors(new T.Vector3(0, 0, 1), n); ring.scale.setScalar(opt.size); } return; }
    const st = S.stroke;
    if (st.grab) { const r = canvas.getBoundingClientRect(); ndc.set((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1); ray.setFromCamera(ndc, ctx.camera); const p = ray.ray.intersectPlane(st.grab.plane, new T.Vector3()); if (!p) return;
      const d = S.m.worldToLocal(p.clone()).sub(S.m.worldToLocal(st.grab.p0.clone())), A = S.P.array, F = st.grab.from, W = st.grab.w;
      for (let i = 0; i < S.P.count; i++) { if (!W[i]) continue; A[i * 3] = F[i * 3] + d.x * W[i]; A[i * 3 + 1] = F[i * 3 + 1] + d.y * W[i]; A[i * 3 + 2] = F[i * 3 + 2] + d.z * W[i]; }
      if (opt.sym) for (let i = 0; i < S.P.count; i++) { if (W[i]) continue; const mx = -F[i * 3]; const dd = Math.hypot(mx - st.last.x, F[i * 3 + 1] - st.last.y, F[i * 3 + 2] - st.last.z); if (dd < st.R && Math.abs(st.last.x) > st.R * .25) { const t = 1 - dd / st.R, w = t * t * (3 - 2 * t); A[i * 3] = F[i * 3] - d.x * w; A[i * 3 + 1] = F[i * 3 + 1] + d.y * w; A[i * 3 + 2] = F[i * 3 + 2] + d.z * w; } }
      refresh(); ring.visible = false; return; }
    const hh = hit(e.clientX, e.clientY); if (!hh) return; const lp = S.m.worldToLocal(hh.point.clone()); if (lp.distanceTo(st.last) < st.R * .2) return; st.last.copy(lp); paint(lp, st.R); ring.position.copy(hh.point); });
  window.addEventListener('pointerup', () => { if (S && S.stroke) strokeEnd(); });
  bus.on('mods-built', o => { if (S && o === S.o) grab(); });
  bus.on('select', o => { if (S && o !== S.o) stop(); });
  bus.on('mode', m => { if (m === 'play') stop(); });
  bus.on('removed', o => { if (S && o === S.o) stop(); });
  window.addEventListener('keydown', e => { if (!S || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
    if (e.key === 'Escape') { e.preventDefault(); stop(); return; } const n = '12345'.indexOf(e.key); if (n >= 0 && !e.ctrlKey && !e.metaKey) { opt.brush = BRUSHES[n][0]; bar(true); }
    if (e.key === '[' || e.key === ']') { opt.size = Math.max(.05, Math.min(3, opt.size * (e.key === ']' ? 1.15 : 1 / 1.15))); bar(true); } }, true);

  /* ---------- the floating sculpt bar ---------- */
  function bar(on) { let b = $('sculpt-bar'); if (!on) { if (b) b.remove(); return; }
    const sl = (label, key, min, max, step) => { const val = h('span', { class: 'sc-val' }, (+opt[key]).toFixed(2)); return h('label', { class: 'sc-sl' }, h('span', null, label), h('input', { type: 'range', min, max, step, value: opt[key], 'aria-label': label, oninput: e => { opt[key] = +e.target.value; val.textContent = opt[key].toFixed(2); } }), val); };
    const nb = h('div', { id: 'sculpt-bar', class: 'sculpt-bar', role: 'toolbar', 'aria-label': 'Sculpt brushes' },
      h('b', { class: 'sc-title' }, 'Sculpt'),
      h('div', { class: 'sc-brushes' }, BRUSHES.map(([k, l, t], i) => h('button', { type: 'button', class: 'tool mini' + (opt.brush === k ? ' on' : ''), 'aria-pressed': String(opt.brush === k), title: t + ' (' + (i + 1) + ')', onclick: () => { opt.brush = k; bar(true); } }, l))),
      sl('Size', 'size', .05, 3, .01), sl('Strength', 'strength', .05, 1, .05),
      h('label', { class: 'sc-sym', title: 'Mirror strokes across the middle (left and right)' }, h('input', { type: 'checkbox', checked: opt.sym, onchange: e => { opt.sym = e.target.checked; } }), h('span', null, 'Mirror X')),
      h('button', { type: 'button', class: 'tool mini primary', title: 'Finish sculpting (Esc)', onclick: () => stop() }, 'Done'));
    if (b) b.replaceWith(nb); else vp.append(nb); }

  /* ---------- the Sculpt step in the Modifiers list ---------- */
  ctx.modifiers.extraUI.sculpt = (o, m) => h('div', { class: 'row' }, h('button', { type: 'button', class: 'tool mini primary', onclick: () => start(o) }, S && S.o === o ? 'Sculpting…' : 'Sculpt'),
    h('button', { type: 'button', class: 'tool mini', title: 'Remove every stroke but keep the Sculpt step', onclick: () => ctx.modifiers.update(o, m.id, { n: 0, d: '' }) }, 'Clear strokes'));
  ctx.sculpt = { start, stop, get active() { return !!S; }, opt };
  if (ctx.addCommand) { ctx.addCommand({ id: 'sculpt:start', label: 'Sculpt the selected object', studio: 'world', keys: '', run: () => start() }); ctx.addCommand({ id: 'sculpt:stop', label: 'Stop sculpting', studio: 'world', keys: 'Esc', run: () => stop() }); }

  /* ---------- render passes ---------- */
  async function passes(width = 1280) {
    if (S) stop(); const r = ctx.renderer, sc = ctx.scene, cam = ctx.camera, size = r.getSize(new T.Vector2()), pr = r.getPixelRatio();
    const W = Math.round(width), H = Math.round(width / (cam.aspect || 16 / 9)), hidden = [], files = [], bg = sc.background, fog = sc.fog, near = cam.near, far = cam.far;
    sc.traverse(c => { if (c.visible && (c.type === 'GridHelper' || c.type === 'Box3Helper' || c.userData.helper || c.userData.ground || c.isTransformControlsRoot || c.userData.hole || c.isPoints)) { c.visible = false; hidden.push(c); } });
    const helper = ctx.tc && ctx.tc.getHelper && ctx.tc.getHelper(); if (helper && helper.visible) { helper.visible = false; hidden.push(helper); }
    const shot = () => { r.render(sc, cam); const c = document.createElement('canvas'); c.width = W; c.height = H; c.getContext('2d').drawImage(r.domElement, 0, 0, W, H); return c; };
    const box = new T.Box3(); (ctx.things ? ctx.things() : []).forEach(o => { if (o.visible) box.expandByObject(o); });
    const mats = [];
    try {
      r.setPixelRatio(1); r.setSize(W, H, false);
      files.push(['1-color.png', shot()]);
      const clay = new T.MeshStandardMaterial({ color: 0xe8e4dc, roughness: .85 }); mats.push(clay); sc.overrideMaterial = clay; files.push(['2-clay.png', shot()]);
      if (!box.isEmpty()) { const sp = box.getBoundingSphere(new T.Sphere()), dist = cam.position.distanceTo(sp.center); cam.near = Math.max(.05, dist - sp.radius * 1.1); cam.far = dist + sp.radius * 1.1; cam.updateProjectionMatrix(); }
      sc.background = new T.Color(0x000000); sc.fog = null;
      const dm = new T.ShaderMaterial({ uniforms: { n: { value: cam.near }, f: { value: cam.far } }, vertexShader: 'varying float vz; void main(){ vec4 mv = modelViewMatrix * vec4(position,1.0); vz = -mv.z; gl_Position = projectionMatrix * mv; }', fragmentShader: 'uniform float n; uniform float f; varying float vz; void main(){ float d = clamp((vz - n) / (f - n), 0.0, 1.0); gl_FragColor = vec4(vec3(1.0 - d), 1.0); }', toneMapped: false }); mats.push(dm);
      sc.overrideMaterial = dm; const depth = stretch(shot()); files.push(['3-depth.png', depth]);
      const nm = new T.MeshNormalMaterial(); nm.toneMapped = false; mats.push(nm); sc.overrideMaterial = nm; const nrm = shot();
      files.push(['4-outline.png', outline(nrm, depth)]);
    } finally {
      sc.overrideMaterial = null; sc.background = bg; sc.fog = fog; cam.near = near; cam.far = far; cam.updateProjectionMatrix(); hidden.forEach(c => { c.visible = true; }); mats.forEach(m => m.dispose());
      r.setPixelRatio(pr); r.setSize(size.x, size.y, false); }
    const name = (($('proj-name') && $('proj-name').value) || 'render').replace(/[^\w\- ]+/g, ' ').replace(/\s+/g, ' ').trim() || 'render';
    const zip = makeZip(files.map(([n, c]) => ({ name: n, data: dataUrlBytes(c.toDataURL('image/png')).bytes })));
    await ctx.download(name + ' passes.zip', new Blob([zip], { type: 'application/zip' }));
    ctx.toast('Saved 4 pictures in one .zip: color, clay, depth and outline.'); return files.map(f => f[0]); }
  function stretch(c) {   // spread the depth over the whole grey range so near and far are easy to tell apart
    const x = c.getContext('2d'), im = x.getImageData(0, 0, c.width, c.height), d = im.data; let lo = 255, hi = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i]) { lo = Math.min(lo, d[i]); hi = Math.max(hi, d[i]); }
    if (hi > lo) { const k = 235 / (hi - lo); for (let i = 0; i < d.length; i += 4) if (d[i]) d[i] = d[i + 1] = d[i + 2] = 20 + Math.round((d[i] - lo) * k); x.putImageData(im, 0, 0); } return c; }
  function outline(nc, dc) {   // edges where the surface turns sharply or the distance jumps: black lines on white
    const W = nc.width, H = nc.height, n = nc.getContext('2d').getImageData(0, 0, W, H).data, d = dc.getContext('2d').getImageData(0, 0, W, H).data, out = new ImageData(W, H), o = out.data;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = (y * W + x) * 4; let e = 0;
      for (const [dx, dy] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= W || Y >= H) continue; const j = (Y * W + X) * 4;
        const nd = Math.abs(n[i] - n[j]) + Math.abs(n[i + 1] - n[j + 1]) + Math.abs(n[i + 2] - n[j + 2]), dd = Math.abs(d[i] - d[j]); e = Math.max(e, nd > 90 ? 1 : nd / 90 * .6, dd > 6 ? 1 : 0); }
      const v = 255 - Math.round(Math.min(1, e) * 255); o[i] = o[i + 1] = o[i + 2] = v; o[i + 3] = 255; }
    const c = document.createElement('canvas'); c.width = W; c.height = H; c.getContext('2d').putImageData(out, 0, 0); return c; }
  ctx.renderPasses = passes;
  const after = $('btn-usdz') || $('btn-obj') || $('btn-stl');
  if (after && !$('btn-passes')) { const b = document.createElement('button'); b.id = 'btn-passes'; b.setAttribute('role', 'menuitem'); b.dataset.icon = 'download'; b.title = 'Color, clay, depth and outline pictures of this view, in one .zip';
    const s = document.createElement('span'); s.textContent = 'Render passes (pictures, .zip)'; b.append(s); b.onclick = () => passes().catch(e => ctx.toast('Render passes failed: ' + e.message, { err: true })); after.after(b); }
  if (ctx.addCommand) ctx.addCommand({ id: 'export:passes', label: 'Render passes: color, clay, depth and outline pictures', studio: 'world', run: () => passes() });
}
