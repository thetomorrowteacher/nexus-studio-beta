// Nexus Studio — Pose Buddy: a posable 3D drawing mannequin for the Art studio (O-Craft 19).
// A jointed figure made of simple shapes. Pick a ready pose or click a body part and turn its joint with the sliders (each
// joint has human limits). Mirror flips left and right. Proportions go from a 6-heads-tall child to a 9-heads-tall hero,
// with a slim, regular or strong build. The camera has drawing-class angles (eye level, hero low, high, bird's eye,
// three-quarter) and lenses from wide to telephoto to show foreshortening; a key light shows where shadows fall.
// The Nexus twists: a Line of action overlay that draws the pose's main curve, and a Silhouette mode to check that the
// pose reads as a shape. "Use as drawing guide" drops the view into the current Art frame as a faded layer to draw over.
// Saved as project.mannequin = { pose: { joint: [x, y, z] degrees }, heads, build, cam: { yaw, pitch, lens }, light }.
import * as THREE from 'three';
import { h } from './ui.js';

const D = Math.PI / 180, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
// joint: [parent, offset in head units from the parent joint, segment length (down = negative y), radius, limits [[min,max] x, y, z], label]
const J = {
  hips: [null, [0, 4, 0], .9, .62, [[-40, 40], [-60, 60], [-30, 30]], 'Hips'],
  spine: ['hips', [0, .25, 0], 1.0, .55, [[-30, 60], [-40, 40], [-30, 30]], 'Waist'],
  chest: ['spine', [0, 1.0, 0], 1.35, .7, [[-25, 40], [-35, 35], [-20, 20]], 'Chest'],
  neck: ['chest', [0, 1.35, 0], .35, .2, [[-40, 50], [-70, 70], [-35, 35]], 'Neck'],
  head: ['neck', [0, .35, 0], 1, .48, [[-30, 30], [-30, 30], [-20, 20]], 'Head'],
  armL: ['chest', [.92, 1.12, 0], -1.45, .2, [[-180, 60], [-90, 90], [-10, 180]], 'Left upper arm'],
  foreL: ['armL', [0, -1.45, 0], -1.3, .17, [[-150, 0], [-90, 90], [0, 0]], 'Left forearm'],
  handL: ['foreL', [0, -1.3, 0], -.65, .13, [[-70, 70], [-60, 60], [-30, 40]], 'Left hand'],
  armR: ['chest', [-.92, 1.12, 0], -1.45, .2, [[-180, 60], [-90, 90], [-180, 10]], 'Right upper arm'],
  foreR: ['armR', [0, -1.45, 0], -1.3, .17, [[-150, 0], [-90, 90], [0, 0]], 'Right forearm'],
  handR: ['foreR', [0, -1.3, 0], -.65, .13, [[-70, 70], [-60, 60], [-40, 30]], 'Right hand'],
  thighL: ['hips', [.42, -.25, 0], -1.95, .27, [[-120, 40], [-45, 45], [-10, 70]], 'Left thigh'],
  shinL: ['thighL', [0, -1.95, 0], -1.85, .2, [[0, 150], [0, 0], [0, 0]], 'Left shin'],
  footL: ['shinL', [0, -1.85, 0], .2, .15, [[-45, 50], [-30, 30], [-20, 20]], 'Left foot'],
  thighR: ['hips', [-.42, -.25, 0], -1.95, .27, [[-120, 40], [-45, 45], [-70, 10]], 'Right thigh'],
  shinR: ['thighR', [0, -1.95, 0], -1.85, .2, [[0, 150], [0, 0], [0, 0]], 'Right shin'],
  footR: ['shinR', [0, -1.85, 0], .2, .15, [[-45, 50], [-30, 30], [-20, 20]], 'Right foot'],
};
export const POSES = {
  Stand: { armL: [0, 0, 8], armR: [0, 0, -8], foreL: [-8, 0, 0], foreR: [-8, 0, 0] },
  Walk: { thighL: [-25, 0, 0], shinL: [10, 0, 0], thighR: [20, 0, 0], shinR: [25, 0, 0], footR: [-15, 0, 0], armL: [22, 0, 6], armR: [-22, 0, -6], foreL: [-12, 0, 0], foreR: [-25, 0, 0], spine: [4, 0, 0] },
  Run: { spine: [14, 0, 0], thighL: [-70, 0, 0], shinL: [70, 0, 0], thighR: [30, 0, 0], shinR: [95, 0, 0], footR: [-25, 0, 0], armL: [45, 0, 8], armR: [-55, 0, -8], foreL: [-85, 0, 0], foreR: [-95, 0, 0], neck: [-10, 0, 0] },
  Sit: { thighL: [-88, 0, 4], thighR: [-88, 0, -4], shinL: [88, 0, 0], shinR: [88, 0, 0], armL: [-25, 0, 8], armR: [-25, 0, -8], foreL: [-55, 0, 0], foreR: [-55, 0, 0], spine: [-6, 0, 0] },
  Jump: { thighL: [-55, 0, 6], shinL: [80, 0, 0], thighR: [-15, 0, -6], shinR: [60, 0, 0], armL: [-10, 0, 155], armR: [-10, 0, -155], foreL: [-15, 0, 0], foreR: [-15, 0, 0], neck: [-15, 0, 0], _lift: .6 },
  Wave: { armL: [0, 0, 8], foreL: [-10, 0, 0], armR: [0, 0, -135], foreR: [-40, 0, 0], handR: [0, 0, -20], neck: [0, -15, 8], hips: [0, 0, 4], spine: [0, 0, -4] },
  Think: { armR: [-55, 0, -12], foreR: [-140, 0, 0], handR: [30, 0, 0], armL: [-20, 0, 10], foreL: [-100, 30, 0], neck: [18, 0, -8], head: [5, 0, -6], spine: [6, 0, 0] },
  Kneel: { thighR: [10, 0, -4], shinR: [85, 0, 0], footR: [40, 0, 0], thighL: [-85, 0, 6], shinL: [85, 0, 0], armL: [-15, 0, 12], foreL: [-60, 0, 0], armR: [-5, 0, -10], spine: [8, 0, 0] },
  Reach: { armR: [-10, 0, -170], foreR: [-5, 0, 0], armL: [0, 0, 35], spine: [0, 10, 12], chest: [0, 10, 10], thighL: [0, 0, 18], hips: [0, 0, -6], neck: [-20, 0, 10], footR: [40, 0, 0] },
  Punch: { hips: [0, -35, 0], spine: [6, -15, 0], chest: [0, 40, 0], armR: [-88, 0, -6], foreR: [-5, 0, 0], armL: [-60, 0, 30], foreL: [-130, 0, 0], thighL: [-30, 0, 8], shinL: [30, 0, 0], thighR: [20, 0, -8], shinR: [15, 0, 0] },
};
const CAMS = { 'Eye level': [25, 4, 50], 'Hero low': [20, -28, 40], 'High': [30, 38, 50], "Bird's eye": [5, 82, 40], 'Three-quarter': [40, 10, 50], 'Side': [90, 4, 50], 'Back': [180, 6, 50] };
const LENSES = { Wide: 70, Normal: 38, Telephoto: 18 };

export function poseBuddy(ctx, { W = 1280, H = 720, place } = {}) {
  const S = ctx.project.mannequin = Object.assign({ pose: JSON.parse(JSON.stringify(POSES.Stand)), heads: 8, build: 1, cam: { yaw: 25, pitch: 4, lens: 38 }, light: 40, floor: true, sil: false, loa: true }, ctx.project.mannequin || {});
  const VW = 560, VH = 420, cv = h('canvas', { class: 'pb-cv', width: VW, height: VH, tabindex: 0, 'aria-label': 'Mannequin view. Click a body part to choose its joint. Drag empty space to walk around the figure; arrow keys also turn the camera.' });
  let R; try { R = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true, preserveDrawingBuffer: true }); } catch (e) { ctx.toast('This device cannot show 3D, so Pose Buddy is not available here.'); return null; }
  R.setPixelRatio(Math.min(2, devicePixelRatio || 1)); R.setSize(VW, VH, false); R.shadowMap.enabled = true; R.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(38, VW / VH, .05, 100), hu = .22;
  const wood = new THREE.MeshStandardMaterial({ color: 0xd9b48a, roughness: .62 }), jointM = new THREE.MeshStandardMaterial({ color: 0x8b6a4a, roughness: .5 }), selM = new THREE.MeshStandardMaterial({ color: 0x22e3f2, roughness: .4, emissive: 0x0a4d55 }), silM = new THREE.MeshBasicMaterial({ color: 0x0b1220 });
  scene.add(new THREE.HemisphereLight(0xe8f0ff, 0x3a3040, .9)); const key = new THREE.DirectionalLight(0xffffff, 2.2); key.castShadow = true; key.shadow.mapSize.set(1024, 1024); Object.assign(key.shadow.camera, { left: -2, right: 2, top: 2.5, bottom: -1, near: .1, far: 10 }); scene.add(key, key.target);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(8, 8), new THREE.ShadowMaterial({ opacity: .32 })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
  const ring = new THREE.Mesh(new THREE.RingGeometry(.55, .58, 64), new THREE.MeshBasicMaterial({ color: 0x5b93ff, transparent: true, opacity: .35 })); ring.rotation.x = -Math.PI / 2; ring.position.y = .002; scene.add(ring);
  // build the figure
  const G = {}, parts = [], root = new THREE.Group(); scene.add(root);
  function segMesh(name, len, rad) { const g = new THREE.Group(), L = Math.abs(len) * hu, r = rad * hu, m = name === 'head' ? new THREE.Mesh(new THREE.SphereGeometry(r, 24, 18), wood) : name === 'footL' || name === 'footR' ? new THREE.Mesh(new THREE.BoxGeometry(r * 1.8, r * 1.2, .95 * hu), wood) : name === 'handL' || name === 'handR' ? new THREE.Mesh(new THREE.BoxGeometry(r * .9, L, r * 2.2), wood) : new THREE.Mesh(new THREE.CapsuleGeometry(r, Math.max(.001, L - r * 2), 6, 16), wood);
    if (name === 'head') { m.scale.set(1, 1.18, 1.05); m.position.y = r * 1.1; const nose = new THREE.Mesh(new THREE.ConeGeometry(r * .18, r * .4, 8), wood); nose.rotation.x = Math.PI / 2; nose.position.set(0, r * 1.05, r * 1.08); m.add(nose); }
    else if (name === 'footL' || name === 'footR') m.position.set(0, -r * .6, .3 * hu); else m.position.y = Math.sign(len) * L / 2;
    if (name === 'hips') { m.geometry.dispose(); m.geometry = new THREE.BoxGeometry(1.25 * hu, .8 * hu, .7 * hu); m.position.y = -.05 * hu; }
    if (name === 'chest') { m.geometry.dispose(); m.geometry = new THREE.CapsuleGeometry(.62 * hu, .5 * hu, 6, 16); m.scale.set(1.35, 1, .78); }
    m.castShadow = true; m.userData.joint = name; parts.push(m); g.add(m);
    if (!['hips', 'head', 'spine', 'chest', 'footL', 'footR'].includes(name)) { const ball = new THREE.Mesh(new THREE.SphereGeometry(r * 1.12, 14, 10), jointM); ball.castShadow = true; ball.userData.joint = name; parts.push(ball); g.add(ball); } return g; }
  Object.entries(J).forEach(([n, [par, off, len, rad]]) => { const g = new THREE.Group(); g.name = n; g.position.set(off[0] * hu, off[1] * hu, off[2] * hu); g.add(segMesh(n, len, rad)); G[n] = g; (par ? G[par] : root).add(g); });
  function apply() { Object.keys(J).forEach(n => { const v = S.pose[n] || [0, 0, 0], lim = J[n][4]; G[n].rotation.set(clamp(v[0], ...lim[0]) * D, clamp(v[1], ...lim[1]) * D, clamp(v[2], ...lim[2]) * D, n.startsWith('arm') || n.startsWith('thigh') ? 'ZXY' : 'XYZ'); });
    const hs = 8 / S.heads; G.head.scale.setScalar(hs * (S.heads >= 9 ? .92 : 1)); G.neck.children[0].scale.set(1, 1, 1);
    parts.forEach(m => { const j = m.userData.joint; if (j === 'head') return; if (m.material === jointM || m.geometry.type === 'SphereGeometry') return; const b = S.build; if (j === 'chest') m.scale.set(1.35 * (.85 + .15 * b * 1.1), 1, .78 * (.9 + .1 * b)); else if (j !== 'hips') { m.scale.x = m.scale.z = .8 + .2 * b * (j.startsWith('arm') || j.startsWith('thigh') ? 1.15 : 1); } });
    root.position.set(0, 0, 0); root.rotation.y = 0; root.updateMatrixWorld(true); const box = new THREE.Box3(); parts.forEach(m => box.expandByObject(m)); root.position.y = -box.min.y + (S.pose._lift || 0) * hu; root.updateMatrixWorld(true); }
  // camera and light
  let target = new THREE.Vector3(0, 0, 0);
  function frame() { const box = new THREE.Box3(); parts.forEach(m => box.expandByObject(m)); const c = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3()); target = c; const r = Math.max(size.y, size.x, size.z) * .62 + .15, fov = S.cam.lens, d = r / Math.tan(fov * D / 2);
    cam.fov = fov; cam.aspect = VW / VH; cam.updateProjectionMatrix(); const y = S.cam.yaw * D, p = S.cam.pitch * D; cam.position.set(c.x + d * Math.sin(y) * Math.cos(p), c.y + d * Math.sin(p), c.z + d * Math.cos(y) * Math.cos(p)); cam.lookAt(c);
    const ly = S.light * D; key.position.set(Math.sin(ly) * 4, 4, Math.cos(ly) * 4); key.target.position.set(0, .8, 0); floor.visible = S.floor; ring.visible = S.floor && !S.sil; }
  let selJ = null; function mats() { parts.forEach(m => { const isBall = m.geometry.type === 'SphereGeometry' && m.userData.joint !== 'head'; m.material = S.sil ? silM : m.userData.joint === selJ ? selM : isBall ? jointM : wood; }); }
  const loaC = h('canvas', { class: 'pb-loa', width: VW, height: VH, 'aria-hidden': 'true' }), lg0 = loaC.getContext('2d'), VW0 = VW, VH0 = VH;
  function lineOfAction(lg = lg0, VW = VW0, VH = VH0) { if (lg === lg0) lg.clearRect(0, 0, VW, VH); if (!S.loa) return; lg.save(); const pt = n => { const v = new THREE.Vector3(); G[n].getWorldPosition(v); v.project(cam); return [(v.x + 1) / 2 * VW, (1 - v.y) / 2 * VH]; };
    const headTop = (() => { const v = new THREE.Vector3(0, hu * 1.1, 0); G.head.localToWorld(v); v.project(cam); return [(v.x + 1) / 2 * VW, (1 - v.y) / 2 * VH]; })(), footPt = n => { const v = new THREE.Vector3(0, -.2 * hu, .3 * hu); G[n].localToWorld(v); v.project(cam); return [(v.x + 1) / 2 * VW, (1 - v.y) / 2 * VH]; };
    const fl = footPt('footL'), fr = footPt('footR'), hp = pt('hips'), lead = Math.hypot(fl[0] - hp[0], fl[1] - hp[1]) * (1 + Math.abs((S.pose.thighL || [0])[0]) / 90) > Math.hypot(fr[0] - hp[0], fr[1] - hp[1]) * (1 + Math.abs((S.pose.thighR || [0])[0]) / 90) ? fl : fr, P = [headTop, pt('chest'), hp, lead];
    lg.strokeStyle = 'rgba(255,178,46,.9)'; lg.lineWidth = Math.max(4, VH / 105); lg.lineCap = 'round'; lg.beginPath(); lg.moveTo(...P[0]); for (let i = 1; i < P.length - 1; i++) { const mx = (P[i][0] + P[i + 1][0]) / 2, my = (P[i][1] + P[i + 1][1]) / 2; lg.quadraticCurveTo(P[i][0], P[i][1], mx, my); } lg.lineTo(...P[P.length - 1]); lg.stroke(); lg.restore(); }
  function draw() { apply(); frame(); mats(); R.render(scene, cam); lineOfAction(); }
  // picking and orbiting
  const ray = new THREE.Raycaster(); let drag = null;
  cv.addEventListener('pointerdown', e => { const r = cv.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * 2 - 1, y = -(e.clientY - r.top) / r.height * 2 + 1; ray.setFromCamera(new THREE.Vector2(x, y), cam); const hit = ray.intersectObjects(parts, false)[0];
    if (hit) { selJ = hit.object.userData.joint; jointPanel(); draw(); return; } drag = [e.clientX, e.clientY, S.cam.yaw, S.cam.pitch]; cv.setPointerCapture(e.pointerId); });
  cv.addEventListener('pointermove', e => { if (!drag) return; S.cam.yaw = drag[2] - (e.clientX - drag[0]) * .5; S.cam.pitch = clamp(drag[3] + (e.clientY - drag[1]) * .35, -60, 88); draw(); });
  cv.addEventListener('pointerup', () => { if (drag) { drag = null; save(); } });
  cv.addEventListener('keydown', e => { const k = { ArrowLeft: [-8, 0], ArrowRight: [8, 0], ArrowUp: [0, 6], ArrowDown: [0, -6] }[e.key]; if (!k) return; e.preventDefault(); S.cam.yaw += k[0]; S.cam.pitch = clamp(S.cam.pitch + k[1], -60, 88); draw(); save(); });
  const save = () => { ctx.project.mannequin = S; ctx.bus && ctx.bus.emit('changed'); };
  // panels
  const jointEl = h('div', { class: 'pb-joint' }), selBox = h('select', { 'aria-label': 'Joint to turn', onchange: e => { selJ = e.target.value || null; jointPanel(); draw(); } }, h('option', { value: '' }, 'Choose a joint…'), Object.entries(J).map(([k, v]) => h('option', { value: k }, v[5])));
  function jointPanel() { selBox.value = selJ || ''; if (!selJ) { jointEl.replaceChildren(h('p', { class: 'hint' }, 'Click a body part, or choose a joint above, to turn it.')); return; } const lim = J[selJ][4], v = S.pose[selJ] = S.pose[selJ] || [0, 0, 0];
    jointEl.replaceChildren(...[['Bend', 0], ['Twist', 1], ['Side', 2]].filter(([, i]) => lim[i][0] !== lim[i][1]).map(([l, i]) => { const id = 'pb-' + selJ + i; return h('label', { class: 'pb-f', for: id }, h('span', null, l), h('input', { id, type: 'range', min: lim[i][0], max: lim[i][1], step: 1, value: clamp(v[i], ...lim[i]), oninput: e => { v[i] = +e.target.value; draw(); }, onchange: save }), h('output', null, Math.round(v[i]) + '°')); }),
      h('button', { type: 'button', class: 'tool mini', onclick: () => { delete S.pose[selJ]; jointPanel(); draw(); save(); } }, 'Straighten this joint'));
    jointEl.querySelectorAll('input[type=range]').forEach(r => r.addEventListener('input', () => { r.nextSibling.textContent = r.value + '°'; })); }
  function mirror() { const p = {}, sw = n => n.endsWith('L') ? n.slice(0, -1) + 'R' : n.endsWith('R') ? n.slice(0, -1) + 'L' : n;
    Object.entries(S.pose).forEach(([n, v]) => { if (n.startsWith('_')) { p[n] = v; return; } p[sw(n)] = [v[0], -v[1], -v[2]]; }); S.pose = p; if (selJ) selJ = sw(selJ); jointPanel(); draw(); save(); }
  const chip = (label, on, cur) => h('button', { type: 'button', class: 'tool mini' + (cur ? ' on' : ''), 'aria-pressed': String(!!cur), onclick: on }, label);
  const poseRow = h('div', { class: 'pb-chips', role: 'group', 'aria-label': 'Ready poses' }), camRow = h('div', { class: 'pb-chips', role: 'group', 'aria-label': 'Camera angles' }), lensRow = h('div', { class: 'pb-chips', role: 'group', 'aria-label': 'Lens' }), bodyRow = h('div', { class: 'pb-chips', role: 'group', 'aria-label': 'Body' });
  function rows() { poseRow.replaceChildren(...Object.keys(POSES).map(k => chip(k, () => { S.pose = JSON.parse(JSON.stringify(POSES[k])); jointPanel(); draw(); save(); })), chip('⇋ Mirror', mirror));
    camRow.replaceChildren(...Object.entries(CAMS).map(([k, [y, p]]) => chip(k, () => { S.cam.yaw = y; S.cam.pitch = p; draw(); save(); })));
    lensRow.replaceChildren(...Object.entries(LENSES).map(([k, f]) => chip(k, () => { S.cam.lens = f; rows(); draw(); save(); }, S.cam.lens === f)));
    bodyRow.replaceChildren(...[[6, 'Child (6 heads)'], [7, 'Teen (7)'], [8, 'Adult (8)'], [9, 'Hero (9)']].map(([n, l]) => chip(l, () => { S.heads = n; rows(); draw(); save(); }, S.heads === n)), ...[[0, 'Slim'], [1, 'Regular'], [2.2, 'Strong']].map(([b, l]) => chip(l, () => { S.build = b; rows(); draw(); save(); }, S.build === b))); }
  const tog = (label, k) => h('label', { class: 'pb-tog' }, h('input', { type: 'checkbox', checked: !!S[k], onchange: e => { S[k] = e.target.checked; draw(); save(); } }), label);
  async function snapshot(w, hh) { R.setSize(w, hh, false); R.setClearColor(0x000000, 0); apply(); frame(); cam.aspect = w / hh; cam.updateProjectionMatrix(); mats(); R.render(scene, cam);
    const out = document.createElement('canvas'); out.width = w; out.height = hh; const o = out.getContext('2d'); o.drawImage(cv, 0, 0, w, hh); lineOfAction(o, w, hh); R.setSize(VW, VH, false); draw(); return out; }
  const close = () => ctx.closeModal();
  ctx.modal(h('div', { class: 'pb-dlg' }, h('div', { class: 'pb-head' }, h('h3', null, 'Pose Buddy'), h('p', { class: 'hint' }, 'A drawing mannequin. Pose it, pick an angle, then draw over it.')),
    h('div', { class: 'pb-wrap' }, h('div', { class: 'pb-stage' }, cv, loaC),
      h('div', { class: 'pb-side' }, h('h4', null, 'Pose'), poseRow, h('h4', null, 'Joint'), selBox, jointEl, h('h4', null, 'Camera'), camRow, lensRow,
        h('label', { class: 'pb-f' }, h('span', null, 'Light'), h('input', { type: 'range', min: -180, max: 180, step: 5, value: S.light, 'aria-label': 'Light direction', oninput: e => { S.light = +e.target.value; draw(); }, onchange: save })),
        h('h4', null, 'Body'), bodyRow, h('div', { class: 'pb-togs' }, tog('Line of action', 'loa'), tog('Silhouette', 'sil'), tog('Floor shadow', 'floor')))),
    h('div', { class: 'btns' }, place ? h('button', { type: 'button', class: 'primary', onclick: async () => { const c = await snapshot(W, H); const b = await new Promise(r => c.toBlob(r, 'image/png')); close(); place(new File([b], 'Pose guide.png', { type: 'image/png' }), { op: .45 }); ctx.toast('Pose guide added as a faded layer. Draw on a new layer above it, then hide or delete the guide.'); } }, 'Use as drawing guide') : null,
      h('button', { type: 'button', onclick: async () => { const c = await snapshot(W, H); const b = await new Promise(r => c.toBlob(r, 'image/png')); await ctx.download('pose-' + Date.now().toString(36) + '.png', b); } }, 'Save PNG'), h('button', { type: 'button', onclick: close }, 'Close'))));
  rows(); jointPanel(); draw();
  const mEl = document.getElementById('modal'), dlg = document.querySelector('#modal-card .pb-dlg'), mo = new MutationObserver(() => { if (mEl && !mEl.hidden && dlg && dlg.isConnected) return; mo.disconnect(); R.dispose(); R.forceContextLoss && R.forceContextLoss(); });
  if (mEl) { mo.observe(mEl, { attributes: true, attributeFilter: ['hidden'] }); mo.observe(document.getElementById('modal-card'), { childList: true }); }
  return { get state() { return S; }, pose: k => { S.pose = JSON.parse(JSON.stringify(POSES[k])); draw(); }, select: j => { selJ = j; jointPanel(); draw(); }, mirror, draw, snapshot, footY: () => { const b = new THREE.Box3(); parts.forEach(m => b.expandByObject(m)); return b.min.y; } }; }
