// Nexus Studio — auto-rig and pose for the 3D studio (O6 C).
//   Auto-rig: one click puts a two-legged or four-legged skeleton inside the selected object, sized from its box. The student
//   drags the joint dots onto the elbows, knees and so on (left and right move together), then presses Bind. Binding turns
//   the object's shapes into skinned shapes: each point follows the nearest bones.
//   Pose: drag a hand or foot handle and the arm or leg bends itself (two-bone IK); drag the hips to crouch with the feet
//   kept in place; click any other joint to turn it with the rotate handles.
//   Keyframes: the Animate tab's keys also remember the pose, each key has an easing ("Smooth", "Bounce" ...), and the
//   timing graph, onion skin (ghosts of the keys before and after) and motion trail show how it moves.
// Saved per object: userData.rig { kind, p: parents, j: joint points in the object's own space, f: forward, c: centre, bound }
// and userData.pose { bone: quaternion, '@hips': position }. Nothing here touches the network.
import * as THREE from 'three';
import { clone as skClone } from 'three/addons/utils/SkeletonUtils.js';
import { h } from './ui.js';

const bounceOut = t => { const n = 7.5625, d = 2.75; if (t < 1 / d) return n * t * t; if (t < 2 / d) return n * (t -= 1.5 / d) * t + .75; if (t < 2.5 / d) return n * (t -= 2.25 / d) * t + .9375; return n * (t -= 2.625 / d) * t + .984375; };
export const EASES = { smooth: t => t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2, linear: t => t, in: t => t * t * t, out: t => 1 - Math.pow(1 - t, 3), bounce: bounceOut, hold: t => t < 1 ? 0 : 1 };
export const EASE_LIST = [['smooth', 'Smooth'], ['linear', 'Steady'], ['in', 'Speed up'], ['out', 'Slow down'], ['bounce', 'Bounce'], ['hold', 'Hold, then jump']];
export const keyEase = (name, t) => (EASES[name] || EASES.smooth)(Math.max(0, Math.min(1, t)));

/* ---------- skeleton templates, sized from the object's box (in its own space) ---------- */
const sideOfName = n => /L$/.test(n) ? 1 : /R$/.test(n) ? -1 : 0;
export function template(kind, box) {
  const S = box.getSize(new THREE.Vector3()), C = box.getCenter(new THREE.Vector3()), y0 = box.min.y, H = Math.max(S.y, 1e-3), J = {}, P = {};
  const put = (n, parent, v) => { J[n] = v.map(x => +x.toFixed(4)); P[n] = parent; };
  if (kind === 'quad') {
    const alongZ = S.z >= S.x, Lr = alongZ ? S.z : S.x, Wd = alongZ ? S.x : S.z;
    const Q = (a, y, l) => alongZ ? [C.x + a, y0 + y * H, C.z + l * Lr] : [C.x + l * Lr, y0 + y * H, C.z - a];   // a: across (+ = left), l: along (+ = front)
    put('hips', null, Q(0, .62, -.30)); put('spine', 'hips', Q(0, .64, 0)); put('chest', 'spine', Q(0, .66, .26)); put('neck', 'chest', Q(0, .74, .36));
    put('head', 'neck', Q(0, .82, .42)); put('headEnd', 'head', Q(0, .85, .5)); put('tail', 'hips', Q(0, .66, -.42)); put('tailEnd', 'tail', Q(0, .72, -.5));
    for (const [F, z, par] of [['F', .28, 'chest'], ['B', -.30, 'hips']]) for (const s of [1, -1]) { const k = F + (s > 0 ? 'L' : 'R'), a = s * Wd * .3;
      put('upper' + k, par, Q(a, .56, z)); put('lower' + k, 'upper' + k, Q(a, .30, z)); put('paw' + k, 'lower' + k, Q(a, .03, z)); }
    return { kind, p: P, j: J, f: alongZ ? [0, 0, 1] : [1, 0, 0], c: [C.x, C.y, C.z] };
  }
  const W = S.x, D = S.z, tpose = W > H * .75, legX = Math.min(W * .16, H * .075), B = (x, y, z = 0) => [C.x + x, y0 + y * H, C.z + z * D];
  put('hips', null, B(0, .50)); put('spine', 'hips', B(0, .62)); put('chest', 'spine', B(0, .74)); put('neck', 'chest', B(0, .84)); put('head', 'neck', B(0, .88)); put('headEnd', 'head', B(0, 1));
  for (const s of [1, -1]) { const k = s > 0 ? 'L' : 'R';   // the character faces +z, so its left hand is on +x
    if (tpose) { const sh = H * .09; put('arm' + k, 'chest', B(s * sh, .80)); put('fore' + k, 'arm' + k, B(s * (sh + (W / 2 - sh) * .45), .80)); put('hand' + k, 'fore' + k, B(s * W / 2 * .9, .80)); }
    else { const ax = W / 2 * .8; put('arm' + k, 'chest', B(s * ax, .79)); put('fore' + k, 'arm' + k, B(s * ax * 1.04, .64)); put('hand' + k, 'fore' + k, B(s * ax * 1.07, .50)); }
    put('leg' + k, 'hips', B(s * legX, .48)); put('shin' + k, 'leg' + k, B(s * legX, .27)); put('foot' + k, 'shin' + k, B(s * legX, .05)); put('toe' + k, 'foot' + k, B(s * legX, .01, .35)); }
  return { kind: 'biped', p: P, j: J, f: [0, 0, 1], c: [C.x, C.y, C.z] };
}
// the IK chains: [upper, lower, end, pole] with the pole in the object's own space (which way the elbow or knee points)
export function chains(rig) { const f = rig.f || [0, 0, 1], back = f.map(v => -v);
  if (rig.kind === 'quad') return ['FL', 'FR', 'BL', 'BR'].map(k => ['upper' + k, 'lower' + k, 'paw' + k, k[0] === 'F' ? back : f]);
  return [['armL', 'foreL', 'handL', back], ['armR', 'foreR', 'handR', back], ['legL', 'shinL', 'footL', f], ['legR', 'shinR', 'footR', f]]; }
const children = rig => { const c = {}; for (const n in rig.p) { const p = rig.p[n]; if (p) (c[p] ||= []).push(n); } return c; };

/* ---------- skin weights: each point follows its nearest bones ---------- */
function segDist(p, a, b) { const abx = b[0] - a[0], aby = b[1] - a[1], abz = b[2] - a[2], L = abx * abx + aby * aby + abz * abz; let t = L ? ((p[0] - a[0]) * abx + (p[1] - a[1]) * aby + (p[2] - a[2]) * abz) / L : 0; t = Math.max(0, Math.min(1, t));
  const x = a[0] + abx * t - p[0], y = a[1] + aby * t - p[1], z = a[2] + abz * t - p[2]; return Math.sqrt(x * x + y * y + z * z); }
// A model built from separate parts (a body, two arms, two legs) binds each part only to the bones that pass through it,
// so raising an arm does not pull the body along. A part that no bone passes through follows its nearest bones.
function segHitsBox(a, b, mn, mx) { for (let k = 0; k <= 8; k++) { const t = k / 8, x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t, z = a[2] + (b[2] - a[2]) * t; if (x >= mn[0] && x <= mx[0] && y >= mn[1] && y <= mx[1] && z >= mn[2] && z <= mx[2]) return true; } return false; }
export function weightsFor(points, rig, names) {   // points: Float32Array xyz in the object's space -> { idx: Uint16Array, w: Float32Array } 4 per point
  const ch = children(rig), left = new THREE.Vector3(0, 1, 0).cross(new THREE.Vector3(...(rig.f || [0, 0, 1]))).normalize(), c = rig.c || [0, 0, 0];
  let lo = Infinity, hi = -Infinity; for (const n in rig.j) { lo = Math.min(lo, rig.j[n][1]); hi = Math.max(hi, rig.j[n][1]); } const H = Math.max(hi - lo, 1e-3);
  let all = []; names.forEach((n, i) => { const k = ch[n]; if (k && k.length) all.push({ i, a: rig.j[n], b: rig.j[k[0]], side: sideOfName(n) }); });
  const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity]; for (let v = 0; v < points.length; v += 3) for (let e = 0; e < 3; e++) { mn[e] = Math.min(mn[e], points[v + e]); mx[e] = Math.max(mx[e], points[v + e]); }
  const pad = H * .02; for (let e = 0; e < 3; e++) { mn[e] -= pad; mx[e] += pad; } const inside = all.filter(s => segHitsBox(s.a, s.b, mn, mx)), segs = inside.length ? inside : all;
  const N = points.length / 3, idx = new Uint16Array(N * 4), w = new Float32Array(N * 4), best = [];
  for (let v = 0; v < N; v++) { const p = [points[v * 3], points[v * 3 + 1], points[v * 3 + 2]], sd = (p[0] - c[0]) * left.x + (p[1] - c[1]) * left.y + (p[2] - c[2]) * left.z; best.length = 0;
    for (const s of segs) { const d = segDist(p, s.a, s.b) / H; let q = 1 / (d * d * d * d + 1e-7); if (s.side && sd * s.side < -.02 * H) q *= .001; best.push([q, s.i]); }
    best.sort((x, y) => y[0] - x[0]); let sum = 0; for (let k = 0; k < 4 && k < best.length; k++) sum += best[k][0];
    for (let k = 0; k < 4 && k < best.length; k++) { idx[v * 4 + k] = best[k][1]; w[v * 4 + k] = best[k][0] / (sum || 1); } }
  return { idx, w }; }

export function initPose(ctx) {
  const { bus } = ctx, T = THREE, $ = id => document.getElementById(id), canvas = ctx.renderer.domElement, vp = $('viewport');
  if (ctx.plus && ctx.plus.objKeys) for (const k of ['rig', 'pose']) if (!ctx.plus.objKeys.includes(k)) ctx.plus.objKeys.push(k);
  // the autosave may have been restored before this module registered its keys: pick them up now (as modifiers.js does)
  (function lateRestore() { if (ctx.booting) return setTimeout(lateRestore, 100); let p = null; try { p = JSON.parse(localStorage.getItem('nexus.autosave.v1') || 'null'); } catch (e) { p = null; }
    if (!p || !Array.isArray(p.objects)) return; let n = 0; for (const d of p.objects) { const o = d.nid && ctx.byNid(d.nid); if (o) for (const k of ['rig', 'pose']) if (d[k] != null && o.userData[k] == null) { o.userData[k] = d[k]; n++; } } if (n) bus.emit('changed'); })();

  const LIVE = new Map();   // object -> { rig, pose, bones: {name: Bone}, skeleton, skinned: [[skinnedMesh, original]] }
  const meshesOf = o => { const out = []; o.traverse(c => { if (c.isMesh && !c.userData.helper && !c.isInstancedMesh && c.geometry && c.geometry.attributes.position) out.push(c); }); return out; };

  /* ---------- bind and unbind ---------- */
  function unbind(o) { const L = LIVE.get(o); if (!L) return; for (const [sm, m] of L.skinned) { const par = sm.parent; if (par) { const i = par.children.indexOf(sm); par.remove(sm); par.add(m); par.children.splice(par.children.indexOf(m), 1); par.children.splice(i, 0, m); } [...sm.children].forEach(k => m.add(k)); sm.geometry.dispose(); }
    const root = L.bones[Object.keys(L.bones).find(n => !L.rig.p[n])]; if (root && root.parent) root.parent.remove(root); LIVE.delete(o); bus.emit('rig-built', o); }
  function bind(o) { unbind(o); const rig = o.userData.rig; if (!rig || !rig.bound) return;
    const names = Object.keys(rig.p), bones = {}; names.forEach(n => { const b = new T.Bone(); b.name = 'rig:' + n; b.userData.rigBone = true; bones[n] = b; });
    names.forEach(n => { const par = rig.p[n], b = bones[n], v = rig.j[n]; if (par) { const pv = rig.j[par]; b.position.set(v[0] - pv[0], v[1] - pv[1], v[2] - pv[2]); bones[par].add(b); } else { b.position.set(...v); o.add(b); } });
    o.updateMatrixWorld(true); const skeleton = new T.Skeleton(names.map(n => bones[n])), inv = new T.Matrix4().copy(o.matrixWorld).invert(), skinned = [], M = new T.Matrix4(), v = new T.Vector3();
    for (const m of meshesOf(o)) { if (m.isSkinnedMesh) continue; const g = m.geometry.clone(), pos = g.attributes.position, pts = new Float32Array(pos.count * 3); M.multiplyMatrices(inv, m.matrixWorld);
      for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i).applyMatrix4(M); pts[i * 3] = v.x; pts[i * 3 + 1] = v.y; pts[i * 3 + 2] = v.z; }
      const W = weightsFor(pts, rig, names); g.setAttribute('skinIndex', new T.Uint16BufferAttribute(W.idx, 4)); g.setAttribute('skinWeight', new T.Float32BufferAttribute(W.w, 4));
      const sm = new T.SkinnedMesh(g, m.material); sm.name = m.name; sm.position.copy(m.position); sm.quaternion.copy(m.quaternion); sm.scale.copy(m.scale); sm.castShadow = m.castShadow; sm.receiveShadow = m.receiveShadow; sm.visible = m.visible; sm.renderOrder = m.renderOrder; sm.userData = { ...m.userData }; sm.frustumCulled = false;
      const par = m.parent, i = par.children.indexOf(m); par.remove(m); par.add(sm); par.children.splice(par.children.indexOf(sm), 1); par.children.splice(i, 0, sm); [...m.children].forEach(k => sm.add(k));
      sm.updateMatrixWorld(true); sm.bind(skeleton, sm.matrixWorld); skinned.push([sm, m]); }
    LIVE.set(o, { rig, pose: null, bones, skeleton, skinned }); applyPose(o, o.userData.pose); LIVE.get(o).pose = o.userData.pose; bus.emit('rig-built', o); }
  const bonesOf = o => { const L = LIVE.get(o); if (L) return L.bones; const b = {}; o.traverse(c => { if (c.isBone && c.name.startsWith('rig:')) b[c.name.slice(4)] = c; }); return b; };
  function applyPose(o, pose) { const B = bonesOf(o), rig = o.userData.rig; if (!rig) return; for (const n in B) { const q = pose && pose[n]; B[n].quaternion.set(...(q || [0, 0, 0, 1])); }
    const hb = B.hips; if (hb) { const off = pose && pose['@hips'] || [0, 0, 0], r = rig.j.hips; hb.position.set(r[0] + off[0], r[1] + off[1], r[2] + off[2]); } }
  function capture(o) { const B = bonesOf(o), rig = o.userData.rig; if (!rig || !rig.bound || !Object.keys(B).length) return undefined; const out = {};
    for (const n in B) { const q = B[n].quaternion; if (Math.abs(q.w) < .99999) out[n] = [q.x, q.y, q.z, q.w].map(x => +x.toFixed(5)); }
    if (B.hips) { const r = rig.j.hips, p = B.hips.position, off = [p.x - r[0], p.y - r[1], p.z - r[2]]; if (Math.hypot(...off) > 1e-4) out['@hips'] = off.map(x => +x.toFixed(4)); } return out; }
  const _qa = new T.Quaternion(), _qb = new T.Quaternion();
  function blend(o, pa, pb, f) { const B = bonesOf(o), rig = o.userData.rig; if (!rig || !rig.bound) return;
    for (const n in B) { const a = pa && pa[n], b = pb && pb[n]; _qa.set(...(a || [0, 0, 0, 1])); _qb.set(...(b || [0, 0, 0, 1])); B[n].quaternion.copy(_qa).slerp(_qb, f); }
    if (B.hips) { const r = rig.j.hips, a = pa && pa['@hips'] || [0, 0, 0], b = pb && pb['@hips'] || [0, 0, 0]; B.hips.position.set(r[0] + a[0] + (b[0] - a[0]) * f, r[1] + a[1] + (b[1] - a[1]) * f, r[2] + a[2] + (b[2] - a[2]) * f); } }

  /* ---------- keep the live skeletons in step with the saved data (load, undo, redo, collab) ---------- */
  function sync() { for (const o of ctx.things()) { const rig = o.userData.rig, L = LIVE.get(o);
      if (rig && rig.bound) { if (!L || L.rig !== rig) bind(o); else if (L.pose !== o.userData.pose && !ctx.playing && !(P && P.drag)) { L.pose = o.userData.pose; applyPose(o, L.pose); } }
      else if (L) unbind(o); }
    for (const o of [...LIVE.keys()]) if (!o.parent) LIVE.delete(o); }
  bus.on('frame', () => { sync(); if (P) overlay(); });

  /* ---------- the rig session: fit the joints, then pose ---------- */
  let P = null;   // { o, drag, fk }
  const helpers = new T.Group(); helpers.userData.helper = true; helpers.visible = false; ctx.scene.add(helpers);
  const dotGeo = new T.SphereGeometry(1, 14, 10), dotMat = new T.MeshBasicMaterial({ color: 0x22e3f2, depthTest: false, transparent: true, opacity: .95 }), ikMat = new T.MeshBasicMaterial({ color: 0xffb22e, depthTest: false, transparent: true }), selMat = new T.MeshBasicMaterial({ color: 0xff3df0, depthTest: false, transparent: true });
  const lineMat = new T.LineBasicMaterial({ color: 0x22e3f2, depthTest: false, transparent: true, opacity: .7 }); let lines = null; const dots = {};
  const proxy = new T.Object3D(); proxy.userData.helper = true; ctx.scene.add(proxy);
  const ray = new T.Raycaster(), ndc = new T.Vector2(), wp = new T.Vector3();
  const opt = { mirror: true };
  const ends = () => P && P.o.userData.rig ? new Set(chains(P.o.userData.rig).map(c => c[2])) : new Set();
  function jointWorld(n, out) { const o = P.o, rig = o.userData.rig; if (rig.bound) { const b = bonesOf(o)[n]; if (b) return b.getWorldPosition(out); } return out.set(...rig.j[n]).applyMatrix4(o.matrixWorld); }
  function overlay() { const o = P.o, rig = o.userData.rig; if (!rig || !o.parent) return stop(); o.updateMatrixWorld(true);
    const names = Object.keys(rig.p), box = new T.Box3().setFromObject(o), sz = box.getSize(new T.Vector3()).length() * .016, E = ends();
    for (const n of Object.keys(dots)) if (!rig.p[n] || (rig.bound && /End$|^toe/.test(n))) { helpers.remove(dots[n]); delete dots[n]; }
    for (const n of names) { if (rig.bound && /End$|^toe/.test(n)) continue; let d = dots[n]; if (!d) { d = dots[n] = new T.Mesh(dotGeo, dotMat); d.renderOrder = 1000; d.userData.joint = n; helpers.add(d); }
      jointWorld(n, d.position); d.scale.setScalar(sz * (E.has(n) || n === 'hips' ? 1.5 : 1)); d.material = P.fk === n || (P.drag && P.drag.n === n) ? selMat : rig.bound && (E.has(n) || n === 'hips') ? ikMat : dotMat; }
    const arr = []; for (const n of names) { const p = rig.p[n]; if (!p) continue; arr.push(...jointWorld(p, wp).toArray(), ...jointWorld(n, wp).toArray()); }
    if (!lines) { lines = new T.LineSegments(new T.BufferGeometry(), lineMat); lines.renderOrder = 999; helpers.add(lines); } lines.geometry.setAttribute('position', new T.Float32BufferAttribute(arr, 3)); lines.geometry.computeBoundingSphere(); }
  function pickDot(x, y) { const r = canvas.getBoundingClientRect(); ndc.set((x - r.left) / r.width * 2 - 1, -(y - r.top) / r.height * 2 + 1); ray.setFromCamera(ndc, ctx.camera);
    const hits = ray.intersectObjects(Object.values(dots), false); return hits.length ? hits[0].object.userData.joint : null; }
  function hitsObject(x, y) { const r = canvas.getBoundingClientRect(); ndc.set((x - r.left) / r.width * 2 - 1, -(y - r.top) / r.height * 2 + 1); ray.setFromCamera(ndc, ctx.camera); return ray.intersectObject(P.o, true).length > 0; }
  const planeAt = p => new T.Plane().setFromNormalAndCoplanarPoint(ctx.camera.getWorldDirection(new T.Vector3()).negate(), p);
  function rayPoint(x, y, plane) { const r = canvas.getBoundingClientRect(); ndc.set((x - r.left) / r.width * 2 - 1, -(y - r.top) / r.height * 2 + 1); ray.setFromCamera(ndc, ctx.camera); return ray.ray.intersectPlane(plane, new T.Vector3()); }

  function start(o) { o = o || (ctx.getSelected && ctx.getSelected()); if (!o) return ctx.toast('Select a character or object first.'); if (ctx.playing) return ctx.toast('Stop playing first.');
    if (ctx.sculpt && ctx.sculpt.active) ctx.sculpt.stop(); if (ctx.draw3d && ctx.draw3d.active) ctx.draw3d.stop();
    let skinnedOwn = false; o.traverse(c => { if (c.isSkinnedMesh && !(LIVE.get(o) || { skinned: [] }).skinned.some(([s]) => s === c)) skinnedOwn = true; });
    if (skinnedOwn) return ctx.toast('This model already has its own skeleton. Use its animations in the Animate tab.');
    if ((o.userData.mods || []).some(m => m && m.on !== false && !m.baked)) return ctx.toast('Apply or remove its Modifiers first, then rig it.');
    const ms = meshesOf(o), nv = ms.reduce((n, m) => n + m.geometry.attributes.position.count, 0); if (!ms.length) return ctx.toast('There is no shape to rig here.'); if (nv > 80000) return ctx.toast('This shape is too detailed to rig here (over 80,000 points).');
    if (!o.userData.rig) { const kind = o.userData.humanoid || o.userData.assetId === 'player' ? 'biped' : guessKind(o); autoRig(o, kind); }
    P = { o }; ctx.select(o); ctx.tc.detach(); helpers.visible = true; vp.classList.add('posing'); bar(); }
  function guessKind(o) { const b = localBox(o), s = b.getSize(new T.Vector3()); return Math.max(s.x, s.z) > s.y * 1.15 ? 'quad' : 'biped'; }
  function localBox(o) { o.updateMatrixWorld(true); const inv = new T.Matrix4().copy(o.matrixWorld).invert(), b = new T.Box3(), v = new T.Vector3(), M = new T.Matrix4();
    for (const m of meshesOf(o)) { M.multiplyMatrices(inv, m.matrixWorld); const pos = m.geometry.attributes.position, step = Math.max(1, Math.floor(pos.count / 4000)); for (let i = 0; i < pos.count; i += step) b.expandByPoint(v.fromBufferAttribute(pos, i).applyMatrix4(M)); } return b; }
  function autoRig(o, kind) { const t = template(kind, localBox(o)); ctx.setProp(o, 'rig', { ...t, bound: false }, 'Add a skeleton'); }
  function stop() { if (!P) return; const o = P.o; P = null; helpers.visible = false; vp.classList.remove('posing'); bar(); if (ctx.tc.object === proxy) ctx.tc.detach(); ctx.controls.enabled = !ctx.playing; if (o && o.parent && ctx.getSelected() === o) ctx.select(o); }

  /* fit: drag a joint dot, its mirror twin follows */
  const twin = n => /L$/.test(n) ? n.slice(0, -1) + 'R' : /R$/.test(n) ? n.slice(0, -1) + 'L' : null;
  function mirrorPoint(rig, v) { const c = rig.c || [0, 0, 0], f = rig.f || [0, 0, 1], left = new T.Vector3(0, 1, 0).cross(new T.Vector3(...f)).normalize(), d = (v[0] - c[0]) * left.x + (v[1] - c[1]) * left.y + (v[2] - c[2]) * left.z;
    return [v[0] - 2 * d * left.x, v[1] - 2 * d * left.y, v[2] - 2 * d * left.z]; }
  /* pose: IK for hands and feet, hips move with feet planted, other joints turn */
  function aim(o, n, childWorld, want) { const b = bonesOf(o)[n], p = b.getWorldPosition(new T.Vector3()), cur = childWorld.clone().sub(p), des = want.clone().sub(p); if (cur.lengthSq() < 1e-10 || des.lengthSq() < 1e-10) return;
    const dq = new T.Quaternion().setFromUnitVectors(cur.normalize(), des.normalize()), wq = b.getWorldQuaternion(new T.Quaternion()), pq = b.parent.getWorldQuaternion(new T.Quaternion()).invert();
    b.quaternion.copy(pq.multiply(dq.multiply(wq))); b.updateMatrixWorld(true); }
  function solve(o, [a, bn, c, pole], target) { const B = bonesOf(o); if (!B[a] || !B[bn] || !B[c]) return; const A = B[a].getWorldPosition(new T.Vector3()), Bp = B[bn].getWorldPosition(new T.Vector3()), Cp = B[c].getWorldPosition(new T.Vector3());
    const l1 = A.distanceTo(Bp), l2 = Bp.distanceTo(Cp), toT = target.clone().sub(A), d = Math.max(Math.abs(l1 - l2) + 1e-4, Math.min(l1 + l2 - 1e-4, toT.length())), u = toT.lengthSq() > 1e-12 ? toT.normalize() : new T.Vector3(0, -1, 0);
    const pa = (l1 * l1 - l2 * l2 + d * d) / (2 * d), hh = Math.sqrt(Math.max(0, l1 * l1 - pa * pa)); let w = new T.Vector3(...pole).transformDirection(o.matrixWorld);
    w.sub(u.clone().multiplyScalar(w.dot(u))); if (w.lengthSq() < 1e-8) { w = Bp.clone().sub(A); w.sub(u.clone().multiplyScalar(w.dot(u))); } if (w.lengthSq() < 1e-8) w.set(0, 0, 1); w.normalize();
    aim(o, a, Bp, A.clone().addScaledVector(u, pa).addScaledVector(w, hh)); aim(o, bn, B[c].getWorldPosition(new T.Vector3()), A.clone().addScaledVector(u, d)); }
  vp.addEventListener('pointerdown', e => {
    if (!P || e.button !== 0 || e.target !== canvas || e.altKey || ctx.tc.axis !== null) return; const n = pickDot(e.clientX, e.clientY);
    if (!n) { if (hitsObject(e.clientX, e.clientY)) { e.stopPropagation(); e.preventDefault(); } return; }   // the body itself does nothing; empty space still turns the view
    e.preventDefault(); e.stopPropagation(); ctx.controls.enabled = false; canvas.setPointerCapture?.(e.pointerId);
    const o = P.o, rig = o.userData.rig, E = ends(), at = jointWorld(n, new T.Vector3());
    if (rig.bound && !E.has(n) && n !== 'hips') { P.fk = n; const b = bonesOf(o)[n]; proxy.position.copy(at); b.getWorldQuaternion(proxy.quaternion); ctx.tc.attach(proxy); ctx.tc.setMode('rotate'); P.drag = null; return; }
    P.fk = null; if (ctx.tc.object === proxy) ctx.tc.detach();
    const keep = {}; if (rig.bound && n === 'hips') for (const c of chains(rig)) if (/^(leg|upperB)/.test(c[0])) keep[c[2]] = jointWorld(c[2], new T.Vector3());
    P.drag = { n, plane: planeAt(at), keep, orig: rig }; });
  window.addEventListener('pointermove', e => { if (!P || !P.drag) return; const D = P.drag, o = P.o, rig = o.userData.rig, w = rayPoint(e.clientX, e.clientY, D.plane); if (!w) return;
    if (!rig.bound) { const l = o.worldToLocal(w.clone()), j = { ...rig.j, [D.n]: [l.x, l.y, l.z].map(x => +x.toFixed(4)) }, t = twin(D.n); if (opt.mirror && t && j[t]) j[t] = mirrorPoint(rig, j[D.n]).map(x => +x.toFixed(4));
      D.rig = { ...rig, j }; o.userData.rig = D.rig; return; }   // shown live; saved (one undo) on release
    if (D.n === 'hips') { const B = bonesOf(o).hips, l = B.parent.worldToLocal(w.clone()); B.position.copy(l); B.updateMatrixWorld(true); for (const c of chains(rig)) if (D.keep[c[2]]) solve(o, c, D.keep[c[2]]); D.moved = true; return; }
    const c = chains(rig).find(x => x[2] === D.n); if (c) { solve(o, c, w); D.moved = true; } });
  window.addEventListener('pointerup', () => { if (!P || !P.drag) return; const D = P.drag, o = P.o; P.drag = null; ctx.controls.enabled = !ctx.playing;
    // while a joint is dragged in "fit" the preview changes userData.rig directly; the saved value goes back first so the undo is right
    if (D.rig) { o.userData.rig = D.orig; ctx.setProp(o, 'rig', D.rig, 'Move a joint'); } else if (D.moved) commitPose(o); });
  function commitPose(o) { const L = LIVE.get(o), pose = capture(o); ctx.setProp(o, 'pose', pose || {}, 'Pose'); if (L) L.pose = o.userData.pose; }
  ctx.tc.addEventListener('objectChange', () => { if (!P || !P.fk || ctx.tc.object !== proxy) return; const b = bonesOf(P.o)[P.fk]; if (!b) return; const pq = b.parent.getWorldQuaternion(new T.Quaternion()).invert(); b.quaternion.copy(pq.multiply(proxy.quaternion.clone())); b.updateMatrixWorld(true); P.turned = true; });
  ctx.tc.addEventListener('mouseUp', () => { if (P && P.fk && P.turned && ctx.tc.object === proxy) { P.turned = false; commitPose(P.o); } });
  bus.on('select', o => { if (!P) return; if (o !== P.o) return stop(); ctx.tc.detach(); if (P.fk) ctx.tc.attach(proxy); });
  bus.on('mode', m => { if (m === 'play') stop(); }); bus.on('removed', o => { if (P && o === P.o) stop(); LIVE.delete(o); });
  window.addEventListener('keydown', e => { if (!P || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return; if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); if (P.fk) { P.fk = null; ctx.tc.detach(); } else stop(); } }, true);

  /* ---------- the floating rig bar ---------- */
  const mini = (label, title, on, cls = '') => h('button', { type: 'button', class: 'tool mini ' + cls, title, onclick: on }, label);
  function bar() { let b = $('pose-bar'); if (!P) { if (b) b.remove(); return; } const o = P.o, rig = o.userData.rig || {};
    const fit = !rig.bound, nb = h('div', { id: 'pose-bar', class: 'sculpt-bar', role: 'toolbar', 'aria-label': fit ? 'Fit the skeleton' : 'Pose' },
      h('b', { class: 'sc-title' }, fit ? 'Fit the skeleton' : 'Pose'),
      h('span', { class: 'hint' }, fit ? 'Drag the dots onto the joints, then Bind.' : 'Drag an orange handle to move a hand, foot or the hips. Click a blue dot to turn that joint.'),
      fit ? [mini(rig.kind === 'quad' ? 'Two legs' : 'Four legs', 'Swap to a ' + (rig.kind === 'quad' ? 'two-legged' : 'four-legged') + ' skeleton', () => { autoRig(o, rig.kind === 'quad' ? 'biped' : 'quad'); bar(); }),
        rig.kind === 'quad' ? mini('Flip front', 'The head is at the other end', () => { const c = rig.c, f = rig.f, j = {}; for (const n in rig.j) { const v = rig.j[n], d = (v[0] - c[0]) * f[0] + (v[2] - c[2]) * f[2]; j[n] = [v[0] - 2 * d * f[0], v[1], v[2] - 2 * d * f[2]].map(x => +x.toFixed(4)); } ctx.setProp(o, 'rig', { ...rig, j, f: f.map(x => -x || 0) }, 'Flip the skeleton'); bar(); }) : null,
        h('label', { class: 'sc-sym', title: 'Left and right joints move together' }, h('input', { type: 'checkbox', checked: opt.mirror, onchange: e => { opt.mirror = e.target.checked; } }), h('span', null, 'Mirror')),
        mini('Bind', 'Join the shapes to the skeleton', () => { ctx.setProp(o, 'rig', { ...rig, bound: true }, 'Bind the skeleton'); ctx.setProp(o, 'pose', {}, 'Bind the skeleton'); bar(); }, 'primary'),
        mini('Remove', 'Take the skeleton out', () => { stop(); ctx.setProp(o, 'rig', null, 'Remove the skeleton'); ctx.setProp(o, 'pose', null, 'Remove the skeleton'); })]
      : [mini('Record key', 'Save this pose as a keyframe at the Animate tab’s time', () => recordKey(o)),
        mini('Reset pose', 'Back to the standing pose', () => { ctx.setProp(o, 'pose', {}, 'Reset pose'); }),
        mini('Refit', 'Unbind and move the joints again', () => { ctx.setProp(o, 'rig', { ...rig, bound: false }, 'Unbind the skeleton'); bar(); })],
      mini('Done', 'Finish (Esc)', () => stop(), 'primary'));
    if (b) b.replaceWith(nb); else vp.append(nb); }
  bus.on('prop', (o, k) => { if (P && o === P.o && k === 'rig') setTimeout(bar, 0); });
  function recordKey(o) { const t = +(ctx.animTime || 0), keys = o.userData.keys || [], old = keys.find(k => Math.abs(k.t - t) <= .01);
    const nk = keys.filter(k => Math.abs(k.t - t) > .01).concat({ t, p: o.position.toArray(), q: o.quaternion.toArray(), s: o.scale.toArray(), pose: capture(o), e: old && old.e }).sort((a, b) => a.t - b.t);
    ctx.setProp(o, 'keys', nk, 'Record a key'); ctx.toast('Key recorded at ' + t.toFixed(2) + ' s.'); }

  /* ---------- onion skin, motion trail and the timing graph (Animate tab) ---------- */
  const ghostMat = new T.MeshBasicMaterial({ color: 0x7de9ff, transparent: true, opacity: .22, depthWrite: false }), ghostMat2 = new T.MeshBasicMaterial({ color: 0xff8fd8, transparent: true, opacity: .2, depthWrite: false });
  const view = { onion: false, trail: false, o: null, ghosts: [], trailObj: null };
  function clearView() { view.ghosts.forEach(g => g.parent && g.parent.remove(g)); view.ghosts = []; if (view.trailObj) { view.trailObj.parent && view.trailObj.parent.remove(view.trailObj); view.trailObj.traverse(c => c.geometry && c.geometry.dispose()); view.trailObj = null; } }
  function saveState(o) { const B = bonesOf(o), s = { p: o.position.clone(), q: o.quaternion.clone(), s: o.scale.clone(), b: {} }; for (const n in B) s.b[n] = [B[n].position.clone(), B[n].quaternion.clone()]; return s; }
  function loadState(o, s) { o.position.copy(s.p); o.quaternion.copy(s.q); o.scale.copy(s.s); const B = bonesOf(o); for (const n in s.b) if (B[n]) { B[n].position.copy(s.b[n][0]); B[n].quaternion.copy(s.b[n][1]); } o.updateMatrixWorld(true); }
  function refreshView() { clearView(); const o = ctx.getSelected && ctx.getSelected(); view.o = o; if (!o || ctx.playing || !ctx.rt || !ctx.rt.sampleKeys) return; const keys = o.userData.keys || []; if (!keys.length) return;
    const st = saveState(o), t = +(ctx.animTime || 0);
    if (view.onion) { const ks = [...keys].sort((a, b) => a.t - b.t), prev = [...ks].reverse().find(k => k.t < t - .01), next = ks.find(k => k.t > t + .01);
      for (const [k, mat] of [[prev, ghostMat], [next, ghostMat2]]) { if (!k) continue; let g; try { ctx.rt.sampleKeys(o, k.t); o.updateMatrixWorld(true); g = skClone(o); } catch (e) { continue; }
        g.userData = { helper: true }; g.traverse(c => { if (c !== g) c.userData = { ...c.userData, helper: true }; if (c.isMesh) { c.material = mat; c.raycast = () => {}; c.castShadow = false; c.receiveShadow = false; } }); o.parent.add(g); view.ghosts.push(g); } }
    if (view.trail) { const dur = Math.max(.1, o.userData.keyDur || Math.max(...keys.map(k => k.t), 1)), rig = o.userData.rig, effs = rig && rig.bound ? chains(rig).map(c => c[2]) : [], tracks = [[], ...effs.map(() => [])], B = bonesOf(o), v = new T.Vector3();
      for (let i = 0; i <= 80; i++) { ctx.rt.sampleKeys(o, dur * i / 80); o.updateMatrixWorld(true); tracks[0].push(...o.getWorldPosition(v).toArray()); effs.forEach((n, j) => { if (B[n]) tracks[j + 1].push(...B[n].getWorldPosition(v).toArray()); }); }
      const grp = new T.Group(); grp.userData.helper = true; tracks.forEach((arr, j) => { if (arr.length < 6) return; const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(arr, 3)); const l = new T.Line(g, new T.LineBasicMaterial({ color: j ? 0xffb22e : 0x22e3f2, transparent: true, opacity: j ? .6 : .9, depthTest: false })); l.renderOrder = 998; l.raycast = () => {}; grp.add(l); });
      for (const k of keys) { ctx.rt.sampleKeys(o, k.t); o.updateMatrixWorld(true); const d = new T.Mesh(dotGeo, dotMat); d.scale.setScalar(.05); d.position.copy(o.getWorldPosition(v)); d.renderOrder = 999; d.raycast = () => {}; grp.add(d); }
      ctx.scene.add(grp); view.trailObj = grp; }
    loadState(o, st); }
  let vt = 0; const later = () => { clearTimeout(vt); vt = setTimeout(refreshView, 30); };
  bus.on('select', later); bus.on('anim-time', later); bus.on('prop', (o, k) => { if (k === 'keys' || k === 'pose' || k === 'rig') later(); }); bus.on('transform-done', later); bus.on('mode', m => { if (m === 'play') clearView(); else later(); });
  function graph(o, keys, dur, onPick) { const c = h('canvas', { class: 'kf-graph', width: 520, height: 110, 'aria-label': 'Timing graph: how fast the object moves between keys. Click between two keys to change the easing.' }), g = c.getContext('2d'), W = 520, H = 110, X = t => 14 + (W - 28) * t / dur;
    const ks = [...keys].sort((a, b) => a.t - b.t); g.clearRect(0, 0, W, H); g.strokeStyle = 'rgba(125,233,255,.18)'; g.lineWidth = 1; for (let i = 0; i <= 4; i++) { const x = X(dur * i / 4); g.beginPath(); g.moveTo(x, 8); g.lineTo(x, H - 18); g.stroke(); }
    g.fillStyle = 'rgba(163,173,208,.9)'; g.font = '10px system-ui'; for (let i = 0; i <= 4; i++) g.fillText((dur * i / 4).toFixed(1) + 's', X(dur * i / 4) - 8, H - 4);
    for (let i = 0; i < ks.length - 1; i++) { const a = ks[i], b = ks[i + 1], up = i % 2 === 0; g.strokeStyle = '#22e3f2'; g.lineWidth = 2; g.beginPath();
      for (let s = 0; s <= 40; s++) { const u = s / 40, y = keyEase(a.e, u), px = X(a.t + (b.t - a.t) * u), py = up ? (H - 22) - y * (H - 34) : 12 + y * (H - 34); s ? g.lineTo(px, py) : g.moveTo(px, py); } g.stroke();
      g.fillStyle = 'rgba(232,236,255,.8)'; g.fillText((EASE_LIST.find(e => e[0] === (a.e || 'smooth')) || EASE_LIST[0])[1], (X(a.t) + X(b.t)) / 2 - 18, 10); }
    for (const k of ks) { const x = X(k.t); g.fillStyle = '#ffb22e'; g.beginPath(); g.moveTo(x, H / 2 - 7); g.lineTo(x + 6, H / 2); g.lineTo(x, H / 2 + 7); g.lineTo(x - 6, H / 2); g.fill(); }
    c.onclick = e => { const r = c.getBoundingClientRect(), t = ((e.clientX - r.left) / r.width * W - 14) / (W - 28) * dur, i = ks.findIndex((k, j) => j < ks.length - 1 && t >= k.t && t <= ks[j + 1].t); if (i >= 0) onPick(ks[i]); };
    return c; }
  // the Animate tab asks for these after its Keyframes section
  function animateUI(o, { dur }) { const keys = o.userData.keys || [], rig = o.userData.rig, sec = (t, kids) => h('div', { class: 'sec' }, h('h4', null, t), h('div', null, ...kids)), row = (l, ...k) => h('div', { class: 'row' }, h('label', null, l), ...k);
    const setEase = (k, e) => { const nk = keys.map(x => x === k ? { ...x, e } : x); ctx.setProp(o, 'keys', nk, 'Change easing'); };
    const out = [sec('Skeleton', [h('div', { class: 'hint' }, rig ? (rig.bound ? 'Bound. Pose it, then record keys: each key remembers the pose.' : 'Fit the joints, then Bind.') : 'Give this object a skeleton, then pose its arms and legs with handles.'),
      h('div', { class: 'btns' }, h('button', { type: 'button', class: 'primary', onclick: () => start(o) }, rig ? (rig.bound ? 'Pose' : 'Fit joints') : 'Auto-rig'),
        rig ? h('button', { type: 'button', onclick: () => { stop(); ctx.setProp(o, 'rig', null, 'Remove the skeleton'); ctx.setProp(o, 'pose', null, 'Remove the skeleton'); } }, 'Remove skeleton') : null)])];
    if (keys.length > 1) out.push(sec('Timing', [h('div', { class: 'hint' }, 'Each curve is how the move speeds up and slows down between two keys. Click one to change it.'),
      graph(o, keys, dur, k => { const i = EASE_LIST.findIndex(e => e[0] === (k.e || 'smooth')); setEase(k, EASE_LIST[(i + 1) % EASE_LIST.length][0]); }),
      ...[...keys].sort((a, b) => a.t - b.t).slice(0, -1).map(k => row(k.t.toFixed(2) + ' s →', h('select', { 'aria-label': 'Easing after the key at ' + k.t.toFixed(2) + ' seconds', onchange: e => setEase(k, e.target.value) }, EASE_LIST.map(([v, l]) => h('option', { value: v, selected: (k.e || 'smooth') === v }, l)))))]));
    if (keys.length) out.push(sec('See the motion', [row('Onion skin', h('input', { type: 'checkbox', checked: view.onion, 'aria-label': 'Onion skin: ghosts of the keys before and after', onchange: e => { view.onion = e.target.checked; refreshView(); } })),
      row('Motion trail', h('input', { type: 'checkbox', checked: view.trail, 'aria-label': 'Motion trail', onchange: e => { view.trail = e.target.checked; refreshView(); } })),
      h('div', { class: 'hint' }, 'Blue ghost: the key before. Pink ghost: the key after. The trail shows the path; orange lines follow hands and feet.')]));
    return out; }

  ctx.keyEase = keyEase;
  ctx.pose3d = { start, stop, get active() { return !!P; }, capture, blend, applyPose, animateUI, refreshView, bonesOf, autoRig, solve, chains, opt };
  if (ctx.addCommand) { ctx.addCommand({ id: 'rig:auto', label: 'Auto-rig the selected object (add a skeleton)', studio: 'world', run: () => start() }); ctx.addCommand({ id: 'rig:stop', label: 'Stop posing', studio: 'world', run: () => stop() }); }
  bus.on('project-loaded', () => setTimeout(sync, 0));
}
