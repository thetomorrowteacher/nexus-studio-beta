// Nexus Studio — 3D modifier stack (O6 A, Blender/Maya style) and extra 3D exports (O6 H: OBJ, USDZ).
//   Every object can carry a list of modifiers that change its shape without destroying it: Smooth/Subdivide, Mirror, Array,
//   Round edges (bevel for box shapes), Twist and Taper. They run top to bottom, can be switched off, reordered, removed or
//   applied (baked in). The list is saved with the object (userData.mods, through ctx.plus.objKeys) so it autosaves, undoes
//   and travels through live rooms like any other property. Booleans stay with Group / Hole (tinker.js), not here.
//   The original shape of each mesh is kept in memory only; the saved project keeps the recipe, never the generated triangles.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { h } from './ui.js';

const MAX_TRIS = 400000;   // a Chromebook keeps a smooth frame rate well below this; past it a modifier stops and says so
export const MODS = {
  subdiv: { name: 'Smooth', hint: 'Adds detail and rounds the shape. Level 2 is four times the detail of level 1.', def: { level: 1, smooth: .6 },
    props: [['level', 'Level', 1, 5, 1], ['smooth', 'Roundness', 0, 1, .05]] },
  mirror: { name: 'Mirror', hint: 'A copy flipped across the middle of the object. Build half, get both sides.', def: { axis: 'x', gap: 0 },
    props: [['axis', 'Across', ['x', 'y', 'z']], ['gap', 'Gap', 0, 2, .01]] },
  array: { name: 'Array', hint: 'Copies in a row. Offset 1 means one object-width apart.', def: { count: 3, ox: 1.1, oy: 0, oz: 0 },
    props: [['count', 'Copies', 2, 24, 1], ['ox', 'Offset across', -3, 3, .05], ['oy', 'Offset up', -3, 3, .05], ['oz', 'Offset back', -3, 3, .05]] },
  bevel: { name: 'Round edges', hint: 'Rounds the edges of box shapes. Other shapes: use Smooth.', def: { radius: .15, segments: 3 },
    props: [['radius', 'Radius', .01, .5, .01], ['segments', 'Steps', 1, 8, 1]] },
  twist: { name: 'Twist', hint: 'Turns the top against the bottom. Add Smooth first for a smoother twist.', def: { angle: 90, axis: 'y' },
    props: [['angle', 'Degrees', -720, 720, 5], ['axis', 'Around', ['x', 'y', 'z']]] },
  taper: { name: 'Taper', hint: 'Makes one end thinner. Below 1 shrinks the top, above 1 widens it.', def: { amount: .4, axis: 'y' },
    props: [['amount', 'Top size', 0, 3, .05], ['axis', 'Along', ['x', 'y', 'z']]] },
  scatter: { name: 'Scatter', hint: 'Sprinkles copies of a rock, grass, a tree or one of your own objects over this surface. Same seed, same pattern.', def: { of: 'rock', count: 40, seed: 1, size: .3, jit: .5, spin: 1, up: .7 },
    props: [['of', 'Copies of', o => scatterChoices(o)], ['count', 'How many', 1, 400, 1], ['size', 'Size', .02, 3, .01], ['jit', 'Size mix', 0, 1, .05], ['spin', 'Random turn', 0, 1, .05], ['up', 'Follow the slope', 0, 1, .05], ['seed', 'Pattern', 1, 99, 1]] },
  sculpt: { name: 'Sculpt', hint: 'Brush strokes that push, pull, smooth, puff up or grab the surface. Keep Sculpt at the bottom of the list while you sculpt.', def: { n: 0, d: '' }, props: [] }
};
export const SCATTER_BUILTIN = { rock: 'Rocks', grass: 'Grass', tree: 'Trees', cube: 'Cubes' };
let scatterChoices = () => Object.entries(SCATTER_BUILTIN);
const AX = { x: 0, y: 1, z: 2 };
const tris = g => (g.index ? g.index.count : g.attributes.position.count) / 3;

/* ---------- geometry helpers (pure: geometry in, new geometry out) ---------- */
function indexed(g) { if (g.index) return g; const n = g.attributes.position.count, a = new (n > 65535 ? Uint32Array : Uint16Array)(n); for (let i = 0; i < n; i++) a[i] = i; const c = g.clone(); c.setIndex(new THREE.BufferAttribute(a, 1)); return c; }
function groupsOf(g) { return g.groups && g.groups.length ? g.groups.map(x => ({ ...x })) : null; }
function mergeKeep(list) {   // merge copies of one geometry, keeping per-face material groups
  const base = list[0], gr = groupsOf(base); const m = mergeGeometries(list.map(x => { const c = x.clone(); c.clearGroups(); return c; }), false); if (!m) throw new Error('these shapes could not be joined');
  if (gr) { const per = base.index ? base.index.count : base.attributes.position.count; list.forEach((_, i) => gr.forEach(x => m.addGroup(x.start + i * per, x.count, x.materialIndex))); }
  return m; }
function flipWinding(g) { if (g.index) { const a = g.index.array; for (let i = 0; i < a.length; i += 3) { const t = a[i + 1]; a[i + 1] = a[i + 2]; a[i + 2] = t; } g.index.needsUpdate = true; return g; }
  for (const k of Object.keys(g.attributes)) { const at = g.attributes[k], s = at.itemSize, ar = at.array; for (let i = 0; i < at.count; i += 3) for (let c = 0; c < s; c++) { const p = (i + 1) * s + c, q = (i + 2) * s + c, t = ar[p]; ar[p] = ar[q]; ar[q] = t; } at.needsUpdate = true; } return g; }
export function subdivide(src, level = 1, smooth = .6) {
  let g = indexed(src.clone()); const notes = [];
  for (let L = 0; L < level; L++) {
    if (tris(g) * 4 > MAX_TRIS) { notes.push('Stopped at level ' + L + ' to keep it fast.'); break; }
    const idx = g.index.array, names = Object.keys(g.attributes), A = names.map(n => g.attributes[n]), out = names.map(() => []), outI = [], key = new Map(); let n = 0;
    const vert = (i, j) => { const k = i < j ? i + ',' + j : j + ',' + i; let v = key.get(k); if (v != null) return v; v = n++; key.set(k, v); A.forEach((at, a) => { for (let c = 0; c < at.itemSize; c++) out[a].push(j < 0 ? at.array[i * at.itemSize + c] : (at.array[i * at.itemSize + c] + at.array[j * at.itemSize + c]) / 2); }); return v; };
    for (let t = 0; t < idx.length; t += 3) { const a = vert(idx[t], -1), b = vert(idx[t + 1], -1), c = vert(idx[t + 2], -1), ab = vert(idx[t], idx[t + 1]), bc = vert(idx[t + 1], idx[t + 2]), ca = vert(idx[t + 2], idx[t]);
      outI.push(a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca); }
    const ng = new THREE.BufferGeometry(); names.forEach((nm, a) => ng.setAttribute(nm, new THREE.BufferAttribute(new Float32Array(out[a]), A[a].itemSize, A[a].normalized)));
    ng.setIndex(new THREE.BufferAttribute(new (n > 65535 ? Uint32Array : Uint16Array)(outI), 1)); (groupsOf(g) || []).forEach(x => ng.addGroup(x.start * 4, x.count * 4, x.materialIndex)); g = ng;
    if (smooth > 0) relax(g, smooth); }
  g.computeVertexNormals(); return { geo: g, notes }; }
function relax(g, amt) {   // Laplacian smoothing over welded positions, so UV seams move together and nothing tears
  const P = g.attributes.position, idx = g.index.array, q = 1e4, id = new Int32Array(P.count), map = new Map(); let n = 0;
  for (let i = 0; i < P.count; i++) { const k = Math.round(P.getX(i) * q) + '|' + Math.round(P.getY(i) * q) + '|' + Math.round(P.getZ(i) * q); let v = map.get(k); if (v == null) { v = n++; map.set(k, v); } id[i] = v; }
  const pos = new Float64Array(n * 3), sum = new Float64Array(n * 3), cnt = new Uint32Array(n);
  for (let i = 0; i < P.count; i++) { const v = id[i]; pos[v * 3] = P.getX(i); pos[v * 3 + 1] = P.getY(i); pos[v * 3 + 2] = P.getZ(i); }
  const seen = new Set();
  for (let t = 0; t < idx.length; t += 3) for (let e = 0; e < 3; e++) { const a = id[idx[t + e]], b = id[idx[t + (e + 1) % 3]]; if (a === b) continue; const k = a < b ? a * n + b : b * n + a; if (seen.has(k)) continue; seen.add(k);
    for (let c = 0; c < 3; c++) { sum[a * 3 + c] += pos[b * 3 + c]; sum[b * 3 + c] += pos[a * 3 + c]; } cnt[a]++; cnt[b]++; }
  for (let i = 0; i < P.count; i++) { const v = id[i]; if (!cnt[v]) continue; for (let c = 0; c < 3; c++) { const avg = sum[v * 3 + c] / cnt[v]; P.array[i * 3 + c] = pos[v * 3 + c] + (avg - pos[v * 3 + c]) * amt * .5; } }
  P.needsUpdate = true; }
export function mirror(src, axis = 'x', gap = 0, box) {
  const a = AX[axis] ?? 0, c = src.clone(), s = [1, 1, 1]; s[a] = -1; c.scale(...s); flipWinding(c);
  if (gap && box) { const o = [0, 0, 0], w = box.max.getComponent(a) - box.min.getComponent(a); o[a] = gap * w / 2; src = src.clone(); src.translate(...o); c.translate(...o.map(x => -x)); }
  const m = mergeKeep([src, c]); m.computeVertexNormals(); return m; }
export function array(src, count = 3, off = [1.1, 0, 0], box) {
  const size = box ? box.getSize(new THREE.Vector3()) : new THREE.Vector3(1, 1, 1), list = [];
  count = Math.max(2, Math.min(24, Math.round(count))); if (tris(src) * count > MAX_TRIS) count = Math.max(2, Math.floor(MAX_TRIS / tris(src)));
  for (let i = 0; i < count; i++) { const c = src.clone(); c.translate(off[0] * size.x * i, off[1] * size.y * i, off[2] * size.z * i); list.push(c); }
  return mergeKeep(list); }
export function deform(src, fn) { const g = src.clone(), P = g.attributes.position, v = new THREE.Vector3(); g.computeBoundingBox(); const b = g.boundingBox;
  for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i); fn(v, b); P.setXYZ(i, v.x, v.y, v.z); } P.needsUpdate = true; g.computeVertexNormals(); return g; }
export const twist = (src, deg = 90, axis = 'y') => { const a = AX[axis] ?? 1, rad = deg * Math.PI / 180;
  return deform(src, (v, b) => { const lo = b.min.getComponent(a), hi = b.max.getComponent(a), t = hi - lo > 1e-6 ? (v.getComponent(a) - lo) / (hi - lo) - .5 : 0, ang = t * rad, cs = Math.cos(ang), sn = Math.sin(ang);
    const [i, j] = a === 0 ? [1, 2] : a === 1 ? [2, 0] : [0, 1], p = v.getComponent(i), q = v.getComponent(j); v.setComponent(i, p * cs - q * sn); v.setComponent(j, p * sn + q * cs); }); };
export const taper = (src, amount = .4, axis = 'y') => { const a = AX[axis] ?? 1;
  return deform(src, (v, b) => { const lo = b.min.getComponent(a), hi = b.max.getComponent(a), t = hi - lo > 1e-6 ? (v.getComponent(a) - lo) / (hi - lo) : 0, s = 1 + (amount - 1) * t, ctr = b.getCenter(new THREE.Vector3());
    for (let c = 0; c < 3; c++) if (c !== a) v.setComponent(c, ctr.getComponent(c) + (v.getComponent(c) - ctr.getComponent(c)) * s); }); };
export function bevel(src, radius = .15, segments = 3) {
  if (!/Box/.test(src.type || '') && !src.userData?.boxLike) return null; src.computeBoundingBox(); const b = src.boundingBox, s = b.getSize(new THREE.Vector3()), c = b.getCenter(new THREE.Vector3());
  const r = Math.max(.001, Math.min(radius, Math.min(s.x, s.y, s.z) / 2 - .001)), g = new RoundedBoxGeometry(s.x, s.y, s.z, Math.max(1, Math.round(segments)), r); g.translate(c.x, c.y, c.z); return g; }
/* sculpt deltas: base64 of Float32 [vertex, dx, dy, dz, …] in object space */
export function encodeDeltas(map) { const a = new Float32Array(map.size * 4); let i = 0; map.forEach((v, k) => { a[i++] = k; a[i++] = v[0]; a[i++] = v[1]; a[i++] = v[2]; }); let s = ''; const b = new Uint8Array(a.buffer); for (let j = 0; j < b.length; j += 8192) s += String.fromCharCode.apply(null, b.subarray(j, j + 8192)); return btoa(s); }
export function decodeDeltas(str) { const map = new Map(); if (!str) return map; try { const bin = atob(str), b = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) b[i] = bin.charCodeAt(i); const a = new Float32Array(b.buffer, 0, b.length >> 2); for (let i = 0; i + 3 < a.length; i += 4) map.set(a[i], [a[i + 1], a[i + 2], a[i + 3]]); } catch (e) { /* a damaged sculpt is skipped */ } return map; }
function addDeltas(g, str) { const P = g.attributes.position; decodeDeltas(str).forEach((v, k) => { if (k >= 0 && k < P.count) P.setXYZ(k, P.getX(k) + v[0], P.getY(k) + v[1], P.getZ(k) + v[2]); }); P.needsUpdate = true; g.computeVertexNormals(); }
/* scatter: copies placed on the surface by area, with a seed so the pattern stays put */
const rng = seed => { let a = (seed * 2654435761) >>> 0 || 1; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
function plain(g, uv) { let c = g.index ? g.toNonIndexed() : g.clone(); const out = new THREE.BufferGeometry(); out.setAttribute('position', c.attributes.position.clone()); if (!c.attributes.normal) c.computeVertexNormals(); out.setAttribute('normal', c.attributes.normal.clone()); if (uv) out.setAttribute('uv', c.attributes.uv ? c.attributes.uv.clone() : new THREE.BufferAttribute(new Float32Array(c.attributes.position.count * 2), 2)); if (c !== g) c.dispose(); return out; }
export function builtinShape(kind) { let g;
  if (kind === 'grass') { g = new THREE.ConeGeometry(.12, 1, 4, 1, true); g.translate(0, .5, 0); }
  else if (kind === 'tree') { const t = new THREE.CylinderGeometry(.08, .1, .5, 6); t.translate(0, .25, 0); const c = new THREE.ConeGeometry(.4, 1, 7); c.translate(0, 1, 0); g = mergeGeometries([plain(t, true), plain(c, true)]); }
  else if (kind === 'cube') { g = new THREE.BoxGeometry(1, 1, 1); g.translate(0, .5, 0); }
  else { g = new THREE.IcosahedronGeometry(.5, 0); g.scale(1, .6, .85); g.translate(0, .2, 0); }
  return g; }
export function scatter(base, p, env = {}) { const notes = [];
  let src = null; try { src = SCATTER_BUILTIN[p.of] ? builtinShape(p.of) : env.source ? env.source(p.of) : null; } catch (e) { src = null; }
  if (!src) { notes.push('Scatter: that object is gone, so rocks are used instead.'); src = builtinShape('rock'); }
  const B = base.index ? base.toNonIndexed() : base, P = B.attributes.position, nt = P.count / 3; if (!nt) return { geo: base, notes };
  const area = new Float64Array(nt), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3(); let tot = 0;
  for (let t = 0; t < nt; t++) { a.fromBufferAttribute(P, t * 3); b.fromBufferAttribute(P, t * 3 + 1); c.fromBufferAttribute(P, t * 3 + 2); tot += new THREE.Triangle(a, b, c).getArea(); area[t] = tot; }
  const srcTris = tris(src), want = Math.max(1, Math.min(400, Math.round(p.count))), count = Math.max(1, Math.min(want, Math.floor((MAX_TRIS - tris(base)) / Math.max(1, srcTris))));
  if (count < want) notes.push('Scatter: ' + count + ' copies, not ' + want + ', to keep it fast.');
  const R = rng(p.seed || 1), sInv = env.rootScale ? new THREE.Vector3(1 / env.rootScale.x, 1 / env.rootScale.y, 1 / env.rootScale.z) : new THREE.Vector3(1, 1, 1), uv = !!base.attributes.uv;
  const S = plain(src, uv), list = [plain(base, uv)], up = new THREE.Vector3(0, 1, 0), q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), M = new THREE.Matrix4(), pt = new THREE.Vector3();
  for (let i = 0; i < count && tot > 0; i++) { const r = R() * tot; let lo = 0, hi = nt - 1; while (lo < hi) { const mid = (lo + hi) >> 1; if (area[mid] < r) lo = mid + 1; else hi = mid; }
    a.fromBufferAttribute(P, lo * 3); b.fromBufferAttribute(P, lo * 3 + 1); c.fromBufferAttribute(P, lo * 3 + 2); let u = R(), v = R(); if (u + v > 1) { u = 1 - u; v = 1 - v; }
    pt.copy(a).addScaledVector(b.clone().sub(a), u).addScaledVector(c.clone().sub(a), v); new THREE.Triangle(a, b, c).getNormal(n); n.multiply(sInv).normalize();
    const dir = up.clone().lerp(n, Math.max(0, Math.min(1, p.up))).normalize(); q.setFromUnitVectors(up, dir); q2.setFromAxisAngle(up, R() * Math.PI * 2 * (p.spin ?? 1)); q.multiply(q2);
    const s = (p.size || .3) * (1 + (p.jit || 0) * (R() * 2 - 1) * .8);
    M.compose(new THREE.Vector3(), q, new THREE.Vector3(s, s, s)); M.premultiply(new THREE.Matrix4().makeScale(sInv.x, sInv.y, sInv.z)); M.setPosition(pt);
    const cp = S.clone(); cp.applyMatrix4(M); list.push(cp); }
  if (B !== base) B.dispose();
  const m = mergeGeometries(list, false); if (!m) { notes.push('Scatter could not join the copies.'); return { geo: base, notes }; }
  const gr = groupsOf(base); if (gr) { gr.forEach(x => m.addGroup(x.start, x.count, x.materialIndex)); const done = list[0].attributes.position.count; m.addGroup(done, m.attributes.position.count - done, 0); }
  m.computeVertexNormals(); return { geo: m, notes }; }
export function runStack(base, mods, box, env = {}) {   // base: geometry in object space. Returns { geo, notes }
  let g = base, notes = []; const bx = () => { g.computeBoundingBox(); return g.boundingBox.clone(); };
  for (const m of mods || []) { if (!m || m.on === false || !MODS[m.type]) continue; const p = { ...MODS[m.type].def, ...(m.p || {}) };
    try {
      if (m.type === 'subdiv') { const r = subdivide(g, p.level, p.smooth); g = r.geo; notes.push(...r.notes); }
      else if (m.type === 'mirror') g = mirror(g, p.axis, p.gap, bx());
      else if (m.type === 'array') g = array(g, p.count, [p.ox, p.oy, p.oz], box || bx());
      else if (m.type === 'twist') g = twist(g, p.angle, p.axis);
      else if (m.type === 'taper') g = taper(g, p.amount, p.axis);
      else if (m.type === 'scatter') { const r = scatter(g, p, env); g = r.geo; notes.push(...r.notes); }
      else if (m.type === 'sculpt') { if (p.d && p.n) { if (g.attributes.position.count === p.n) { g = g === base ? g.clone() : g; addDeltas(g, p.d); } else notes.push('Sculpt was made at a different level of detail, so it is switched off for now. Put the Smooth level back to see it.'); } }
      else if (m.type === 'bevel') { const r = bevel(g, p.radius, p.segments); if (r) g = r; else notes.push('Round edges only works on box shapes, and only as the first modifier.'); }
      if (tris(g) > MAX_TRIS) { notes.push('This shape is very detailed now; the rest of the list was skipped.'); break; }
    } catch (e) { notes.push(MODS[m.type].name + ' could not run: ' + e.message); } }
  return { geo: g, notes }; }

/* ---------- the studio side ---------- */
export function initModifiers(ctx) {
  const { bus } = ctx, $ = id => document.getElementById(id);
  if (ctx.plus && !ctx.plus.objKeys.includes('mods')) ctx.plus.objKeys.push('mods');
  const kept = new WeakMap(), outs = new WeakMap();   // mesh -> { base, out }: the shape before modifiers, and the one we made; out -> base for copies that share it
  const meshesOf = o => { const out = []; o.traverse(m => { if (m.isMesh && !m.userData.helper && !m.isInstancedMesh && !m.isSkinnedMesh) out.push(m); }); return out; };
  const uid = () => Math.random().toString(36).slice(2, 9);
  let lastNotes = new WeakMap();
  const sharedOut = (g, self) => { let n = 0; (ctx.world || { traverse() {} }).traverse(x => { if (x !== self && x.geometry === g) n++; }); return n > 0; };   // a copy still uses it: do not free it
  function rebuild(o) {
    if (!o || !o.userData) return; const all0 = (o.userData.mods || []).filter(m => m && MODS[m.type]), mods = all0.filter(m => m.baked).concat(all0.filter(m => !m.baked)); o.updateMatrixWorld(true); const inv = new THREE.Matrix4().copy(o.matrixWorld).invert(), notes = [];
    const env = { rootScale: o.getWorldScale(new THREE.Vector3()), source: nid => { const s = ctx.byNid && ctx.byNid(nid); return s && s !== o ? shapeOf(s) : null; } };
    const box = new THREE.Box3(); meshesOf(o).forEach(m => { const k = kept.get(m); const base = k && m.geometry === k.out ? k.base : (outs.get(m.geometry) || m.geometry); const g = base.clone(); g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld)); g.computeBoundingBox(); box.union(g.boundingBox); g.dispose(); });
    meshesOf(o).forEach(m => {
      let k = kept.get(m); if (!k || m.geometry !== k.out) { const b0 = outs.get(m.geometry) || m.geometry; k = { base: b0, out: m.geometry }; kept.set(m, k); }   // someone else replaced the shape: that is the new original
      if (!mods.some(x => x.on !== false)) { if (m.geometry !== k.base) { if (!sharedOut(k.out, m)) k.out.dispose(); m.geometry = k.base; k.out = k.base; } return; }
      const M = new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld), Mi = M.clone().invert();
      const g = k.base.clone(); g.applyMatrix4(M); if (/Box/.test(k.base.type)) g.userData.boxLike = true; g.type = k.base.type;
      const r = runStack(g, mods, box, env); notes.push(...r.notes); const out = r.geo === g ? g : (g.dispose(), r.geo); out.applyMatrix4(Mi); out.computeBoundingBox(); out.computeBoundingSphere();
      if (k.out !== k.base && !sharedOut(k.out, m)) k.out.dispose(); k.out = out; outs.set(out, k.base); m.geometry = out; });
    lastNotes.set(o, [...new Set(notes)]); bus.emit('mods-built', o); }
  function shapeOf(s) {   // another object's shape in its own space, its size included, for Scatter
    s.updateMatrixWorld(true); const inv = new THREE.Matrix4().copy(s.matrixWorld).invert(), sc = s.getWorldScale(new THREE.Vector3()), list = [];
    meshesOf(s).forEach(m => { if (m.userData.hole) return; const g = plain(m.geometry, true); g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld)); g.scale(sc.x, sc.y, sc.z); list.push(g); });
    if (!list.length) return null; const g = list.length === 1 ? list[0] : mergeGeometries(list, false); if (!g) return null; if (tris(g) > 20000) { g.dispose(); return null; } return g; }
  scatterChoices = o => [...Object.entries(SCATTER_BUILTIN), ...(ctx.things ? ctx.things() : []).filter(x => x !== o && meshesOf(x).length).slice(0, 60).map(x => [x.userData.nid, x.name || 'Object'])];
  const usersOf = nid => (ctx.things ? ctx.things() : []).filter(x => (x.userData.mods || []).some(m => m && m.type === 'scatter' && m.on !== false && m.p && m.p.of === nid));
  let depT = 0, flushing = false; const deps = new Set();
  const touch = o => { if (flushing || !o || !o.userData || !o.userData.nid) return; usersOf(o.userData.nid).forEach(x => deps.add(x)); if (!depT && deps.size) depT = setTimeout(() => { depT = 0; const l = [...deps]; deps.clear(); flushing = true; try { l.forEach(x => rebuild(x)); } finally { flushing = false; } }, 60); };
  bus.on('transform-done', touch); bus.on('mods-built', touch); bus.on('prop', (o, k) => { if (k !== 'mods') touch(o); });
  bus.on('transform', o => { if (o && (o.userData.mods || []).some(m => m && m.type === 'scatter' && m.on !== false)) { clearTimeout(o.__scT); o.__scT = setTimeout(() => rebuild(o), 120); } });   // scaling the surface keeps the copies their own size
  const set = (o, mods, label) => ctx.setProp(o, 'mods', mods, label);
  ctx.modifiers = { MODS, rebuild, extraUI: {}, kept: m => kept.get(m), meshesOf, list: o => (o && o.userData.mods) || [], notes: o => lastNotes.get(o) || [],
    add(o, type, p) { if (!o || !MODS[type]) return null; const m = { id: uid(), type, on: true, p: { ...MODS[type].def, ...(p || {}) } }; set(o, [...(o.userData.mods || []), m], 'Add ' + MODS[type].name); return m; },
    update(o, id, p) { set(o, (o.userData.mods || []).map(m => m.id === id ? { ...m, p: { ...m.p, ...p } } : m)); },
    toggle(o, id) { set(o, (o.userData.mods || []).map(m => m.id === id ? { ...m, on: m.on === false } : m)); },
    remove(o, id) { set(o, (o.userData.mods || []).filter(m => m.id !== id)); },
    move(o, id, d) { const a = [...(o.userData.mods || [])], i = a.findIndex(m => m.id === id), j = i + d; if (i < 0 || j < 0 || j >= a.length) return; [a[i], a[j]] = [a[j], a[i]]; set(o, a); },
    apply(o, id) {   // lock this modifier and the ones above it into the shape. The project keeps the recipe, so an applied step is
      const a = o.userData.mods || [], i = a.findIndex(m => m.id === id); if (i < 0) return;   // marked baked: it still runs first on load, but leaves the list
      set(o, a.map((m, j) => j <= i ? { ...m, baked: true, on: true } : m), 'Apply ' + (MODS[a[i].type] || {}).name); ctx.toast && ctx.toast('Applied. The shape keeps that change; Undo brings the step back.'); },
    unapply(o) { set(o, (o.userData.mods || []).map(m => { const c = { ...m }; delete c.baked; return c; })); } };
  bus.on('prop', (o, k) => { if (k === 'mods') rebuild(o); });
  const all = () => (ctx.things ? ctx.things() : []).forEach(o => { if (o.userData.mods && o.userData.mods.length) rebuild(o); });
  bus.on('project-loaded', () => setTimeout(all, 0)); bus.on('added', o => { if (o && o.userData && o.userData.mods && o.userData.mods.length) setTimeout(() => rebuild(o), 0); });
  (function restore() {   // the session may have been restored before this file loaded (plus.js does the same for its own keys)
    if (ctx.booting) return setTimeout(restore, 100); let p = null; try { p = JSON.parse(localStorage.getItem('nexus.autosave.v1') || 'null'); } catch (e) { p = null; }
    if (p && Array.isArray(p.objects)) for (const d of p.objects) { const o = d.nid && ctx.byNid && ctx.byNid(d.nid); if (o && Array.isArray(d.mods) && o.userData.mods == null) o.userData.mods = d.mods; }
    all(); })();

  /* inspector section, after Physics/Game like the other per-object sections */
  const row = (label, ...kids) => h('div', { class: 'row' }, h('label', null, label), ...kids);
  function control(o, m, [key, label, a, b, st]) { const p = { ...MODS[m.type].def, ...(m.p || {}) };
    if (Array.isArray(a) || typeof a === 'function') { const opts = typeof a === 'function' ? a(o) : a.map(v => [v, v.toUpperCase()]); if (!opts.some(([v]) => v === p[key])) opts.push([p[key], '(missing object)']);
      return row(label, h('select', { 'aria-label': MODS[m.type].name + ' ' + label, onchange: e => ctx.modifiers.update(o, m.id, { [key]: e.target.value }) }, opts.map(([v, l]) => h('option', { value: v, selected: p[key] === v }, l)))); }
    const val = h('span', { class: 'px-val' }, String(p[key])), r = h('input', { type: 'range', min: a, max: b, step: st, value: p[key], 'aria-label': MODS[m.type].name + ' ' + label, oninput: () => { val.textContent = r.value; }, onchange: () => ctx.modifiers.update(o, m.id, { [key]: +r.value }) });
    return row(label, r, val); }
  const btn = (label, title, on, extra = {}) => h('button', { type: 'button', class: 'tool mini', title, 'aria-label': title, onclick: on, ...extra }, label);
  function section() {
    const o = ctx.getSelected && ctx.getSelected(), root = $('inspector'); if (!o || !root || root.querySelector('.mod-sec') || !root.querySelector('.sec')) return;
    if (!meshesOf(o).length) return; const allM = o.userData.mods || [], mods = allM.filter(m => !m.baked), baked = allM.length - mods.length, notes = lastNotes.get(o) || [];
    const add = h('select', { 'aria-label': 'Add a modifier', onchange: e => { const t = e.target.value; e.target.value = ''; if (t) ctx.modifiers.add(o, t); } }, h('option', { value: '' }, 'Add a modifier…'), Object.entries(MODS).map(([k, d]) => h('option', { value: k }, d.name)));
    const items = mods.map((m, i) => { const d = MODS[m.type]; if (!d) return null;
      return h('div', { class: 'mod-item' + (m.on === false ? ' off' : '') },
        h('div', { class: 'mod-head' }, h('b', null, d.name),
          h('label', { class: 'px-switch' }, h('input', { type: 'checkbox', checked: m.on !== false, 'aria-label': 'Use ' + d.name, onchange: () => ctx.modifiers.toggle(o, m.id) })),
          btn('↑', 'Move ' + d.name + ' up', () => ctx.modifiers.move(o, m.id, -1), { disabled: i === 0 }), btn('↓', 'Move ' + d.name + ' down', () => ctx.modifiers.move(o, m.id, 1), { disabled: i === mods.length - 1 }),
          btn('Apply', 'Bake ' + d.name + ' and the ones above it into the shape', () => ctx.modifiers.apply(o, m.id)), btn('✕', 'Remove ' + d.name, () => ctx.modifiers.remove(o, m.id))),
        h('div', { class: 'hint' }, d.hint), ...d.props.map(pr => control(o, m, pr)), ctx.modifiers.extraUI[m.type] ? ctx.modifiers.extraUI[m.type](o, m) : null); });
    const sec = h('div', { class: 'sec mod-sec' }, h('h4', null, 'Modifiers'), h('div', null, row('Shape', add),
      mods.length ? null : h('div', { class: 'hint' }, 'Change the shape without losing the original: smooth it, mirror it, repeat it, twist it. Switch any step off, or Apply it to keep it.'),
      ...items, baked ? h('div', { class: 'row' }, h('span', { class: 'hint' }, baked + (baked === 1 ? ' applied step is' : ' applied steps are') + ' part of the shape.'), btn('Unapply', 'Bring the applied steps back into the list', () => ctx.modifiers.unapply(o))) : null, notes.length ? h('div', { class: 'hint mod-note', role: 'status' }, notes.join(' ')) : null));
    const after = root.querySelector('.px-sec') || [...root.querySelectorAll('.sec')].pop(); after ? after.after(sec) : root.append(sec); }
  const resect = () => setTimeout(() => { const old = $('inspector')?.querySelector('.mod-sec'); if (old) old.remove(); section(); }, 0);
  ['select', 'mods-built', 'project-loaded'].forEach(e => bus.on(e, resect)); bus.on('prop', (o, k) => { if (k === 'mods') resect(); else setTimeout(section, 0); });
  if ($('inspector')) new MutationObserver(() => section()).observe($('inspector'), { childList: true });
  if (ctx.addCommand) Object.entries(MODS).forEach(([k, d]) => ctx.addCommand({ id: 'mod:' + k, label: 'Add modifier: ' + d.name, studio: 'world', run: () => { const o = ctx.getSelected && ctx.getSelected(); if (!o) return ctx.toast && ctx.toast('Select an object first.'); ctx.modifiers.add(o, k); } }));

  /* ---------- OBJ and USDZ export, next to GLB and STL in the File menu ---------- */
  const fname = ext => (($('proj-name') && $('proj-name').value) || 'model').replace(/[^\w\- ]+/g, '').trim() + '.' + ext;
  const visibleWorld = fn => { const hidden = []; (ctx.things ? ctx.things() : []).forEach(o => { if (o.visible && o.userData.hole) { o.visible = false; hidden.push(o); } }); try { return fn(); } finally { hidden.forEach(o => o.visible = true); } };
  ctx.exportOBJ = async () => { try { const { OBJExporter } = await import('three/addons/exporters/OBJExporter.js'); const txt = visibleWorld(() => new OBJExporter().parse(ctx.world)); await ctx.download(fname('obj'), new Blob([txt], { type: 'text/plain' })); ctx.toast('OBJ saved. Most 3D apps open it; colours stay in Nexus.'); } catch (e) { ctx.toast('OBJ export failed: ' + e.message, { err: true }); } };
  ctx.exportUSDZ = async () => { try { const { USDZExporter } = await import('three/addons/exporters/USDZExporter.js'); ctx.world.updateMatrixWorld(true); const data = await visibleWorld(() => new USDZExporter().parseAsync(ctx.world)); await ctx.download(fname('usdz'), new Blob([data], { type: 'model/vnd.usdz+zip' })); ctx.toast('USDZ saved. Open it on an iPhone or iPad to place it in the room.'); } catch (e) { ctx.toast('USDZ export failed: ' + e.message, { err: true }); } };
  const stl = $('btn-stl'); if (stl && !$('btn-obj')) {
    const mk = (id, text, title, run) => { const b = document.createElement('button'); b.id = id; b.setAttribute('role', 'menuitem'); b.dataset.icon = 'download'; b.title = title; const s = document.createElement('span'); s.textContent = text; b.append(s); b.onclick = run; return b; };
    stl.after(mk('btn-obj', 'Export as OBJ', 'An .obj file most 3D apps can open', () => ctx.exportOBJ()), mk('btn-usdz', 'Export for AR on iPhone and iPad (USDZ)', 'A .usdz file that opens in AR Quick Look', () => ctx.exportUSDZ())); }
  if (ctx.addCommand) { ctx.addCommand({ id: 'export:obj', label: 'Export the world as OBJ', studio: 'world', run: () => ctx.exportOBJ() }); ctx.addCommand({ id: 'export:usdz', label: 'Export the world for AR (USDZ)', studio: 'world', run: () => ctx.exportUSDZ() }); }
}
