// Nexus Studio — classroom-scale simulations for the 3D studio (O6 F).
//   Cloth: a hanging curtain, a flag, a sheet held at two corners, or a sheet that drops and drapes over objects. Wind,
//          stiffness and weight are sliders. Pinned edges follow the object, so moving it (or its keyframes) swings the cloth.
//   Jelly (soft body): any object can wobble. When Run starts it can drop, bounce and squash; it also jiggles whenever
//          something moves it (keyframes, behaviours, scripts).
//   Particles: an emitter object with ready looks: smoke, fire, sparks, liquid (a fountain), snow and bubbles.
// Settings live in userData.sim and save with the project. Everything runs in the browser at small sizes: a 21x21 cloth,
// up to 20,000 jelly points and 800 particles per emitter.
import * as THREE from 'three';
import { h } from './ui.js';
import { ASSETS } from './assets.js';

const N = 20;   // cloth squares per side
const CLOTH_DEF = { kind: 'cloth', pin: 'top', wind: .5, stiff: .9, weight: 1, collide: true, live: true };
const JELLY_DEF = { kind: 'jelly', soft: .5, drop: true, bounce: .45 };
export const LOOKS = {
  smoke:   { name: 'Smoke',   rate: 16, life: 3.2, speed: .7, spread: .35, size: [.5, 1.8], grav: -.25, drag: .5, colors: ['#9aa3ad', '#59606a'], alpha: .32, add: false },
  fire:    { name: 'Fire',    rate: 70, life: .9,  speed: 1.4, spread: .3, size: [.45, .08], grav: -1.6, drag: .3, colors: ['#fff3a0', '#ff8a2a', '#c0261b'], alpha: .85, add: true },
  sparks:  { name: 'Sparks',  rate: 45, life: .9,  speed: 4,  spread: .9, size: [.08, .03], grav: 9.8, drag: .05, colors: ['#fff1b0', '#ffb22e'], alpha: 1, add: true, bounce: .35 },
  liquid:  { name: 'Liquid (fountain)', rate: 90, life: 1.6, speed: 4.6, spread: .14, size: [.13, .09], grav: 9.8, drag: .02, colors: ['#7fd0ff', '#2a86ff'], alpha: .9, add: false, bounce: .2 },
  snow:    { name: 'Snow',    rate: 30, life: 6,   speed: .25, spread: 1, size: [.09, .09], grav: .35, drag: .6, colors: ['#ffffff', '#dfefff'], alpha: .95, add: false, area: 4, from: 3 },
  bubbles: { name: 'Bubbles', rate: 8,  life: 4,   speed: .6, spread: .4, size: [.18, .26], grav: -.35, drag: .4, colors: ['#bff6ff', '#7de9ff'], alpha: .45, add: false, wobble: 1 },
};
const PART_DEF = { kind: 'particles', look: 'smoke', amount: 1, size: 1, speed: 1, color: '', live: true };
const MAXP = 800;

/* the two new objects in the asset tray (Props) */
if (!ASSETS.some(a => a.id === 'cloth')) ASSETS.push({ id: 'cloth', name: 'Cloth', cat: 'Props', y: 0, make: () => {
  const g = new THREE.Group(), geo = new THREE.PlaneGeometry(2, 2, N, N); geo.translate(0, 1.5, 0);
  const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0xd94f70, roughness: .85, side: THREE.DoubleSide })); m.name = 'ClothSheet'; m.castShadow = m.receiveShadow = true;
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(.03, .03, 2.3, 12), new THREE.MeshStandardMaterial({ color: 0x8c98a8, metalness: .8, roughness: .3 })); rod.name = 'ClothRod'; rod.rotation.z = Math.PI / 2; rod.position.y = 2.52;
  g.add(m, rod); g.userData.sim = { ...CLOTH_DEF }; return g; } });
if (!ASSETS.some(a => a.id === 'emitter')) ASSETS.push({ id: 'emitter', name: 'Particle emitter', cat: 'Props', y: 0, make: () => {
  const g = new THREE.Group(), ring = new THREE.Mesh(new THREE.TorusGeometry(.22, .035, 10, 32), new THREE.MeshStandardMaterial({ color: 0x25e4ff, emissive: 0x25e4ff, emissiveIntensity: 1.4 }));
  ring.name = 'EmitterMarker'; ring.rotation.x = Math.PI / 2; ring.position.y = .05; const cone = new THREE.Mesh(new THREE.ConeGeometry(.08, .22, 16), ring.material); cone.name = 'EmitterMarker'; cone.position.y = .2; g.add(ring, cone); return g; } });

export function initSim(ctx) {
  const { bus } = ctx, T = THREE, $ = id => document.getElementById(id);
  if (ctx.plus && ctx.plus.objKeys && !ctx.plus.objKeys.includes('sim')) ctx.plus.objKeys.push('sim');
  // the autosave may have been restored before this module registered its keys: pick them up now (as modifiers.js does)
  (function lateRestore() { if (ctx.booting) return setTimeout(lateRestore, 100); let p = null; try { p = JSON.parse(localStorage.getItem('nexus.autosave.v1') || 'null'); } catch (e) { p = null; }
    if (!p || !Array.isArray(p.objects)) return; let n = 0; for (const d of p.objects) { const o = d.nid && ctx.byNid(d.nid); if (o) for (const k of ['sim']) if (d[k] != null && o.userData[k] == null) { o.userData[k] = d[k]; n++; } } if (n) bus.emit('changed'); })();

  const simOf = o => { const s = o.userData.sim; if (o.userData.assetId === 'cloth') return { ...CLOTH_DEF, ...(s || {}) }; if (o.userData.assetId === 'emitter') return { ...PART_DEF, ...(s || {}) }; return s && s.kind === 'jelly' ? { ...JELLY_DEF, ...s } : null; };
  const groundY = () => (ctx.ground && ctx.ground.position ? ctx.ground.position.y : 0);
  const STATE = new Map();   // object -> live state of its simulation
  let time = 0, colliders = [], colT = 0;

  /* ---------- colliders: the boxes of the other objects (spheres for balls) ---------- */
  function refreshColliders() { colliders = []; for (const o of ctx.things()) { if (!o.visible || ['cloth', 'emitter', 'drawing'].includes(o.userData.assetId) || o.userData.role === 'player') continue;
      const b = new T.Box3().setFromObject(o); if (b.isEmpty()) continue; const s = b.getSize(new T.Vector3()); if (Math.max(s.x, s.y, s.z) > 60) continue;
      let ball = false; o.traverse(c => { if (c.isMesh && c.geometry && c.geometry.type === 'SphereGeometry') ball = true; }); const ms = []; o.traverse(c => c.isMesh && ms.push(c));
      if (ball && ms.length === 1) { const sp = b.getBoundingSphere(new T.Sphere()); colliders.push({ o, sphere: sp }); } else colliders.push({ o, box: b }); } }
  function collide(p, r, self) { const gy = groundY() + r; if (p.y < gy) p.y = gy;
    for (const c of colliders) { if (c.o === self) continue;
      if (c.sphere) { const d = p.distanceTo(c.sphere.center), R = c.sphere.radius + r; if (d < R && d > 1e-6) p.sub(c.sphere.center).multiplyScalar(R / d).add(c.sphere.center); continue; }
      const b = c.box; if (p.x < b.min.x - r || p.x > b.max.x + r || p.y < b.min.y - r || p.y > b.max.y + r || p.z < b.min.z - r || p.z > b.max.z + r) continue;
      const pen = [[p.x - (b.min.x - r), 'x', b.min.x - r], [(b.max.x + r) - p.x, 'x', b.max.x + r], [p.y - (b.min.y - r), 'y', b.min.y - r], [(b.max.y + r) - p.y, 'y', b.max.y + r], [p.z - (b.min.z - r), 'z', b.min.z - r], [(b.max.z + r) - p.z, 'z', b.max.z + r]];
      let m = pen[0]; for (const q of pen) if (q[0] < m[0]) m = q; p[m[1]] = m[2]; } }

  /* ---------- cloth (Verlet: points joined by sticks, a few passes per frame) ---------- */
  function clothInit(o, s) { const m = o.getObjectByName('ClothSheet'); if (!m || !m.isMesh) return null; o.updateMatrixWorld(true); const pos = m.geometry.attributes.position, n = pos.count, side = Math.round(Math.sqrt(n));
    const rest = Float32Array.from(pos.array), X = [], Xp = [], v = new T.Vector3(); for (let i = 0; i < n; i++) { v.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld); X.push(v.clone()); Xp.push(v.clone()); }
    const id = (i, j) => j * side + i, sticks = [], add = (a, b, k) => sticks.push([a, b, X[a].distanceTo(X[b]), k]);
    for (let j = 0; j < side; j++) for (let i = 0; i < side; i++) { if (i < side - 1) add(id(i, j), id(i + 1, j), 1); if (j < side - 1) add(id(i, j), id(i, j + 1), 1);
      if (i < side - 1 && j < side - 1) { add(id(i, j), id(i + 1, j + 1), .7); add(id(i + 1, j), id(i, j + 1), .7); } if (i < side - 2) add(id(i, j), id(i + 2, j), .25); if (j < side - 2) add(id(i, j), id(i, j + 2), .25); }
    const pins = new Set(), top = 0; if (s.pin === 'top') for (let i = 0; i < side; i++) pins.add(id(i, top)); else if (s.pin === 'left') for (let j = 0; j < side; j++) pins.add(id(0, j)); else if (s.pin === 'corners') { pins.add(id(0, top)); pins.add(id(side - 1, top)); }
    const rod = o.getObjectByName('ClothRod'); if (rod) rod.visible = s.pin === 'top';
    return { kind: 'cloth', m, rest, X, Xp, sticks, pins, side, s, acc: 0 }; }
  function clothStep(o, S, dt) { const s = S.s, m = S.m; o.updateMatrixWorld(true); const W = m.matrixWorld, v = new T.Vector3(), g = -9.8 * s.weight * dt * dt, damp = .985;
    const wdir = new T.Vector3(.35, 0, 1).applyQuaternion(o.getWorldQuaternion(new T.Quaternion())).normalize(), stiffP = Math.max(.2, Math.min(1, s.stiff));
    for (let i = 0; i < S.X.length; i++) { const x = S.X[i]; if (S.pins.has(i)) { v.fromArray(S.rest, i * 3).applyMatrix4(W); x.copy(v); S.Xp[i].copy(v); continue; }
      const p = S.Xp[i], gust = s.wind * (.55 + .45 * Math.sin(time * 1.7 + i * .37) * Math.sin(time * .63 + i * .11)) * 3 * dt * dt;
      const nx = x.x + (x.x - p.x) * damp + wdir.x * gust, ny = x.y + (x.y - p.y) * damp + g + wdir.y * gust, nz = x.z + (x.z - p.z) * damp + wdir.z * gust; p.copy(x); x.set(nx, ny, nz); }
    for (let it = 0; it < 6; it++) { for (const [a, b, L, k] of S.sticks) { const A = S.X[a], B = S.X[b], dx = B.x - A.x, dy = B.y - A.y, dz = B.z - A.z, d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6, f = (d - L) / d * .5 * k * stiffP;
        const pa = S.pins.has(a), pb = S.pins.has(b); if (pa && pb) continue; const wa = pa ? 0 : pb ? 2 : 1, wb = pb ? 0 : pa ? 2 : 1; A.x += dx * f * wa; A.y += dy * f * wa; A.z += dz * f * wa; B.x -= dx * f * wb; B.y -= dy * f * wb; B.z -= dz * f * wb; }
      if (s.collide && it % 2 === 1) for (let i = 0; i < S.X.length; i++) if (!S.pins.has(i)) collide(S.X[i], .02, o); }
    const inv = new T.Matrix4().copy(W).invert(), pos = m.geometry.attributes.position; for (let i = 0; i < S.X.length; i++) { v.copy(S.X[i]).applyMatrix4(inv); pos.setXYZ(i, v.x, v.y, v.z); }
    pos.needsUpdate = true; m.geometry.computeVertexNormals(); if ((S.acc = (S.acc + 1) % 20) === 0) m.geometry.computeBoundingSphere(); }
  function clothReset(o, S) { const pos = S.m.geometry.attributes.position; pos.array.set(S.rest); pos.needsUpdate = true; S.m.geometry.computeVertexNormals(); S.m.geometry.computeBoundingSphere(); }

  /* ---------- jelly: every point springs back to its place, lagging when the object speeds up or lands ---------- */
  function jellyInit(o, s) { const ms = []; o.traverse(c => { if (c.isMesh && !c.isSkinnedMesh && !c.userData.helper && c.geometry && c.geometry.attributes.position) ms.push(c); }); const nv = ms.reduce((n, m) => n + m.geometry.attributes.position.count, 0);
    if (!ms.length || nv > 20000) return { kind: 'jelly', parts: [], s, tooBig: nv > 20000 }; o.updateMatrixWorld(true); const box = new T.Box3().setFromObject(o);
    const parts = ms.map(m => { const pos = m.geometry.attributes.position, rest = Float32Array.from(pos.array), hf = new Float32Array(pos.count), v = new T.Vector3();
      for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld); hf[i] = .25 + Math.max(0, Math.min(1, (v.y - box.min.y) / Math.max(1e-3, box.max.y - box.min.y))) * 1.1; }
      return { m, geo: m.geometry, rest, hf, d: new Float32Array(pos.count * 3), vel: new Float32Array(pos.count * 3) }; });
    return { kind: 'jelly', parts, s, pos0: o.position.clone(), lastP: o.getWorldPosition(new T.Vector3()), lastV: new T.Vector3(), vy: 0, dropping: !!(s.drop && ctx.playing) }; }
  function jellyStep(o, S, dt) { if (!S.parts.length || dt <= 0) return; const s = S.s;
    if (S.dropping) { S.vy -= 9.8 * dt; o.position.y += S.vy * dt; o.updateMatrixWorld(true); const b = new T.Box3().setFromObject(o); let floor = groundY();
      const c = b.getCenter(new T.Vector3()); for (const k of colliders) { if (k.o === o) continue; const kb = k.box || new T.Box3().setFromCenterAndSize(k.sphere.center, new T.Vector3().setScalar(k.sphere.radius * 2)); if (c.x > kb.min.x && c.x < kb.max.x && c.z > kb.min.z && c.z < kb.max.z && kb.max.y <= b.min.y + .05 && kb.max.y > floor) floor = kb.max.y; }
      if (b.min.y < floor) { o.position.y += floor - b.min.y; S.vy = Math.abs(S.vy) > 1 ? -S.vy * s.bounce : 0; if (!S.vy) S.dropping = false; } }
    o.updateMatrixWorld(true); const P = o.getWorldPosition(new T.Vector3()), V = P.clone().sub(S.lastP).divideScalar(dt), A = V.clone().sub(S.lastV).divideScalar(dt); S.lastP.copy(P); S.lastV.copy(V); if (A.length() > 400) A.setLength(400);
    const k = 40 + (1 - s.soft) * 260, c = 2 * Math.sqrt(k) * (.12 + (1 - s.soft) * .2), sub = Math.max(1, Math.ceil(dt / (1 / 120))), h1 = dt / sub;
    for (const p of S.parts) { if (p.m.geometry !== p.geo) { S.parts = []; STATE.delete(o); return; } const pos = p.m.geometry.attributes.position, arr = pos.array, q = p.m.getWorldQuaternion(new T.Quaternion()).invert(), a = A.clone().applyQuaternion(q), sc = p.m.getWorldScale(new T.Vector3());
      const ax = a.x / (sc.x || 1), ay = a.y / (sc.y || 1), az = a.z / (sc.z || 1);
      for (let st = 0; st < sub; st++) for (let i = 0; i < pos.count; i++) { const f = p.hf[i], i3 = i * 3;
        for (let e = 0; e < 3; e++) { const ae = (e ? e === 1 ? ay : az : ax) * f * .02; p.vel[i3 + e] += (-k * p.d[i3 + e] - c * p.vel[i3 + e] - ae * k * .09) * h1; p.d[i3 + e] += p.vel[i3 + e] * h1; } }
      for (let i = 0; i < arr.length; i++) arr[i] = p.rest[i] + Math.max(-.6, Math.min(.6, p.d[i])); pos.needsUpdate = true; p.m.geometry.computeVertexNormals(); } }
  function jellyReset(o, S) { for (const p of S.parts) { if (p.m.geometry !== p.geo) continue; const pos = p.m.geometry.attributes.position; pos.array.set(p.rest); pos.needsUpdate = true; p.m.geometry.computeVertexNormals(); } }

  /* ---------- particles: a pool of soft round sprites ---------- */
  const VERT = `attribute float aSize; attribute vec4 aColor; varying vec4 vC; uniform float uScale; void main(){ vC = aColor; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = aSize * uScale / max(.05, -mv.z); gl_Position = projectionMatrix * mv; }`;
  const FRAG = `varying vec4 vC; void main(){ float d = length(gl_PointCoord - .5); if (d > .5) discard; gl_FragColor = vec4(vC.rgb, vC.a * smoothstep(.5, .18, d)); }`;
  function partInit(o, s) { const L = LOOKS[s.look] || LOOKS.smoke, geo = new T.BufferGeometry(); geo.setAttribute('position', new T.BufferAttribute(new Float32Array(MAXP * 3), 3)); geo.setAttribute('aSize', new T.BufferAttribute(new Float32Array(MAXP), 1)); geo.setAttribute('aColor', new T.BufferAttribute(new Float32Array(MAXP * 4), 4));
    const mat = new T.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: { uScale: { value: 400 } }, transparent: true, depthWrite: false, blending: L.add ? T.AdditiveBlending : T.NormalBlending });
    const pts = new T.Points(geo, mat); pts.frustumCulled = false; pts.userData.fx = true; pts.raycast = () => {}; ctx.scene.add(pts);
    const cols = (s.color ? [s.color] : L.colors).map(c => new T.Color(c)); return { kind: 'particles', s, L, pts, cols, P: [], acc: 0, seed: 1 }; }
  function partStep(o, S, dt) { const s = S.s, L = S.L, P = S.P; o.updateMatrixWorld(true); const at = o.getWorldPosition(new T.Vector3()), up = new T.Vector3(0, 1, 0).applyQuaternion(o.getWorldQuaternion(new T.Quaternion())), rnd = () => (S.seed = (S.seed * 16807) % 2147483647) / 2147483647;
    S.acc += L.rate * s.amount * dt; while (S.acc >= 1 && P.length < MAXP) { S.acc--; const d = up.clone(); const a = rnd() * Math.PI * 2, r = L.spread * Math.sqrt(rnd()); const t1 = new T.Vector3(1, 0, 0); if (Math.abs(d.x) > .9) t1.set(0, 0, 1); const t2 = t1.clone().cross(d).normalize(), t3 = d.clone().cross(t2);
      d.addScaledVector(t2, Math.cos(a) * r).addScaledVector(t3, Math.sin(a) * r).normalize().multiplyScalar(L.speed * s.speed * (.7 + rnd() * .6));
      const p = at.clone(); if (L.area) { p.x += (rnd() - .5) * L.area; p.z += (rnd() - .5) * L.area; p.y += L.from || 0; }
      P.push({ p, v: d, age: 0, life: L.life * (.75 + rnd() * .5), c: S.cols[Math.floor(rnd() * S.cols.length)], ph: rnd() * 6.28 }); }
    if (S.acc > 1) S.acc = 1; const gy = groundY(), pos = S.pts.geometry.attributes.position, sz = S.pts.geometry.attributes.aSize, co = S.pts.geometry.attributes.aColor; let n = 0;
    for (let i = P.length - 1; i >= 0; i--) { const q = P[i]; q.age += dt; if (q.age >= q.life) { P.splice(i, 1); continue; } q.v.y -= L.grav * dt; q.v.multiplyScalar(Math.max(0, 1 - L.drag * dt));
      if (L.wobble) { q.v.x += Math.sin(time * 3 + q.ph) * dt * .6; q.v.z += Math.cos(time * 2.3 + q.ph) * dt * .6; }
      if (s.look === 'snow') { q.v.x += Math.sin(time * .7 + q.ph) * dt * .3; } q.p.addScaledVector(q.v, dt); if (q.p.y < gy) { if (L.bounce) { q.p.y = gy; q.v.y = -q.v.y * L.bounce; q.v.x *= .7; q.v.z *= .7; } else if (s.look === 'snow') { q.v.set(0, 0, 0); q.p.y = gy + .01; } else q.p.y = gy; } }
    for (const q of P) { const u = q.age / q.life; pos.setXYZ(n, q.p.x, q.p.y, q.p.z); sz.setX(n, (L.size[0] + (L.size[1] - L.size[0]) * u) * s.size); const fade = Math.min(1, u * 8) * (1 - Math.pow(u, 2));
      const c = q.c, c2 = s.look === 'fire' && S.cols.length > 2 ? S.cols[Math.min(S.cols.length - 1, Math.floor(u * S.cols.length))] : c; co.setXYZW(n, c2.r, c2.g, c2.b, L.alpha * fade); n++; }
    S.pts.geometry.setDrawRange(0, n); pos.needsUpdate = sz.needsUpdate = co.needsUpdate = true; S.pts.material.uniforms.uScale.value = ctx.renderer.domElement.height * .5 * ctx.camera.projectionMatrix.elements[5];
    o.traverse(c => { if (c.name === 'EmitterMarker') c.visible = !ctx.playing; }); }
  function partReset(o, S) { S.P.length = 0; S.pts.geometry.setDrawRange(0, 0); o.traverse(c => { if (c.name === 'EmitterMarker') c.visible = true; }); }
  function partDispose(S) { S.pts.parent && S.pts.parent.remove(S.pts); S.pts.geometry.dispose(); S.pts.material.dispose(); }

  /* ---------- the loop ---------- */
  const KEY = s => JSON.stringify(s);
  function reset(o) { const S = STATE.get(o); if (!S) return; if (S.kind === 'cloth') clothReset(o, S); else if (S.kind === 'jelly') { jellyReset(o, S); if (S.trial && S.pos0) o.position.copy(S.pos0); } else if (S.kind === 'particles') { partReset(o, S); partDispose(S); } STATE.delete(o); }
  bus.on('frame', dt => { if (!dt) return; dt = Math.min(dt, 1 / 30); time += dt; if ((colT -= dt) <= 0) { refreshColliders(); colT = .5; }
    const seen = new Set();
    for (const o of ctx.things()) { const s = simOf(o); if (!s) continue; seen.add(o); let S = STATE.get(o);
      const on = ctx.playing || (s.kind === 'jelly' ? !!(S && S.tried) : s.live !== false); if (!on || !o.visible) { if (S) reset(o); continue; }
      if (S && S.key !== KEY(s)) { reset(o); S = null; }
      if (!S) { S = s.kind === 'cloth' ? clothInit(o, s) : s.kind === 'jelly' ? jellyInit(o, s) : partInit(o, s); if (!S) continue; S.key = KEY(s); STATE.set(o, S); }
      if (S.kind === 'cloth') clothStep(o, S, dt); else if (S.kind === 'jelly') { jellyStep(o, S, dt); if (S.tried && (S.tried -= dt) <= 0) { reset(o); } } else partStep(o, S, dt); }
    for (const o of [...STATE.keys()]) if (!seen.has(o) || !o.parent) { const S = STATE.get(o); if (S.kind === 'particles') partDispose(S); STATE.delete(o); } });
  bus.on('play-start', () => { for (const o of [...STATE.keys()]) reset(o); refreshColliders(); });
  bus.on('mode', m => { if (m !== 'play') for (const o of [...STATE.keys()]) reset(o); });
  bus.on('transform-done', o => { const S = o && STATE.get(o); if (S && S.kind === 'cloth' && S.s.pin === 'none') reset(o); if (S && S.kind === 'jelly') reset(o); colT = 0; });
  function tryJelly(o) { reset(o); const s = simOf(o); if (!s) return; const S = jellyInit(o, s); if (!S.parts.length) return ctx.toast(S.tooBig ? 'This shape has too many points for Jelly (over 20,000).' : 'There is no shape here to wobble.');
    S.key = KEY(s); S.tried = 3; S.trial = true; S.dropping = !!s.drop; if (s.drop) { o.position.y += .6; o.updateMatrixWorld(true); S.lastP = o.getWorldPosition(new T.Vector3()); } STATE.set(o, S); }

  /* ---------- inspector section ---------- */
  const row = (label, ...kids) => h('div', { class: 'row' }, h('label', null, label), ...kids);
  const set = (o, patch) => ctx.setProp(o, 'sim', { ...(simOf(o) || {}), ...patch }, 'Change simulation');
  const slider = (o, s, key, label, min, max, step) => { const val = h('span', { class: 'px-val' }, String(s[key])); const r = h('input', { type: 'range', min, max, step, value: s[key], 'aria-label': label, oninput: () => { val.textContent = r.value; }, onchange: () => set(o, { [key]: +r.value }) }); return row(label, r, val); };
  const check = (o, s, key, label) => row(label, h('input', { type: 'checkbox', checked: !!s[key], 'aria-label': label, onchange: e => set(o, { [key]: e.target.checked }) }));
  function section() { const o = ctx.getSelected && ctx.getSelected(), root = $('inspector'); if (!o || !root || root.querySelector('.sim-sec') || !root.querySelector('.sec')) return; const s = simOf(o), id = o.userData.assetId; let kids;
    if (id === 'cloth') kids = [h('div', { class: 'hint' }, 'A soft sheet that hangs, flaps or drapes. Pinned edges follow the object when it moves.'),
      row('Held by', h('select', { 'aria-label': 'Held by', onchange: e => set(o, { pin: e.target.value }) }, [['top', 'Top edge (curtain)'], ['left', 'Left edge (flag)'], ['corners', 'Two top corners'], ['none', 'Nothing: it drops and drapes']].map(([v, l]) => h('option', { value: v, selected: s.pin === v }, l)))),
      slider(o, s, 'wind', 'Wind', 0, 3, .1), slider(o, s, 'stiff', 'Stiffness', .3, 1, .05), slider(o, s, 'weight', 'Weight', .2, 2.5, .1), check(o, s, 'collide', 'Bump into objects'), check(o, s, 'live', 'Move while building'),
      h('div', { class: 'btns' }, h('button', { type: 'button', onclick: () => reset(o) }, 'Reset the cloth'))];
    else if (id === 'emitter') kids = [h('div', { class: 'hint' }, 'Turn the emitter to aim it. Snow falls from above it.'),
      row('Look', h('select', { 'aria-label': 'Particle look', onchange: e => set(o, { look: e.target.value }) }, Object.entries(LOOKS).map(([k, l]) => h('option', { value: k, selected: s.look === k }, l.name)))),
      slider(o, s, 'amount', 'Amount', .1, 3, .1), slider(o, s, 'size', 'Size', .3, 3, .1), slider(o, s, 'speed', 'Speed', .2, 3, .1),
      row('Colour', h('input', { type: 'color', value: s.color || LOOKS[s.look]?.colors[0] || '#ffffff', 'aria-label': 'Particle colour', onchange: e => set(o, { color: e.target.value }) }), s.color ? h('button', { type: 'button', class: 'tool mini', onclick: () => set(o, { color: '' }) }, 'Use the look’s colours') : null),
      check(o, s, 'live', 'Play while building')];
    else { let nm = 0; o.traverse(c => { if (c.isMesh && !c.userData.helper) nm++; }); if (!nm || o.userData.role === 'player') return;
      kids = s ? [h('div', { class: 'hint' }, 'Wobbles like jelly when it moves or lands. With Drop on, it falls and bounces when Run starts.'), slider(o, s, 'soft', 'Wobble', .05, 1, .05), check(o, s, 'drop', 'Drop when Run starts'), slider(o, s, 'bounce', 'Bounce', 0, .9, .05),
        h('div', { class: 'btns' }, h('button', { type: 'button', class: 'primary', onclick: () => tryJelly(o) }, 'Try it'), h('button', { type: 'button', onclick: () => { reset(o); ctx.setProp(o, 'sim', null, 'Remove Jelly'); } }, 'Remove Jelly'))]
        : [row('Soft body', h('button', { type: 'button', class: 'tool mini', title: 'Make it wobble like jelly', onclick: () => ctx.setProp(o, 'sim', { ...JELLY_DEF }, 'Add Jelly') }, 'Add Jelly'))]; }
    const sec = h('div', { class: 'sec sim-sec' }, h('h4', null, 'Simulation'), h('div', null, ...kids)); const after = root.querySelector('.mod-sec') || root.querySelector('.px-sec') || [...root.querySelectorAll('.sec')].pop(); after ? after.after(sec) : root.append(sec); }
  const resect = () => setTimeout(() => { const old = $('inspector')?.querySelector('.sim-sec'); if (old) old.remove(); section(); }, 0);
  ['select', 'project-loaded'].forEach(e => bus.on(e, resect)); bus.on('prop', (o, k) => { if (k === 'sim') resect(); else setTimeout(section, 0); });
  if ($('inspector')) new MutationObserver(() => section()).observe($('inspector'), { childList: true });

  ctx.sim = { reset, tryJelly, LOOKS, get count() { return STATE.size; }, state: o => STATE.get(o) };
  if (ctx.addCommand) { ctx.addCommand({ id: 'sim:cloth', label: 'Add a cloth (curtain, flag or drape)', studio: 'world', run: () => ctx.addAsset('cloth') }); ctx.addCommand({ id: 'sim:emitter', label: 'Add a particle emitter (smoke, fire, sparks, liquid, snow, bubbles)', studio: 'world', run: () => ctx.addAsset('emitter') });
    ctx.addCommand({ id: 'sim:jelly', label: 'Make the selected object wobble like jelly', studio: 'world', run: () => { const o = ctx.getSelected && ctx.getSelected(); if (!o) return ctx.toast('Select an object first.'); ctx.setProp(o, 'sim', { ...JELLY_DEF }, 'Add Jelly'); } }); }
}
