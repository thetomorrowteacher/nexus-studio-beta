// Nexus Studio — Kit Bench: kitbash packs that snap together (O-Craft 20).
// Four packs of procedural pieces (Starship, Mech, Castle, Eco City). Every piece has glowing sockets; click a socket, then
// a piece, and it snaps on facing outwards. Mirror mode puts a matching piece on the other side at the same time, Spin turns
// a piece in quarter turns around its socket, Size and Paint change it, and "Greeble it" scatters small detail pieces over
// the free sockets (Reroll for a new mix). The model goes into the world as one object and stays editable (Edit kit…).
// Saved on the object as userData.kit = { pack, nodes: [{ id, piece, parent, socket, spin, size, paint, twin }] }.
import * as THREE from 'three';
import { h } from './ui.js';

const TAU = Math.PI * 2, uid = () => Math.random().toString(36).slice(2, 7);
const box = (w, hh, d) => new THREE.BoxGeometry(w, hh, d), cyl = (rt, rb, hh, s = 20) => new THREE.CylinderGeometry(rt, rb, hh, s), sph = (r, s = 20) => new THREE.SphereGeometry(r, s, Math.round(s * .7));
// a part: [geometry, paint slot 0..3 (3 = glow, 4 = glass), x, y, z, rx, ry, rz]; a socket: [x, y, z, nx, ny, nz, small?]
const S6 = (w, hh, d, top = true) => [top && [0, hh, 0, 0, 1, 0], [w / 2, hh / 2, 0, 1, 0, 0], [-w / 2, hh / 2, 0, -1, 0, 0], [0, hh / 2, d / 2, 0, 0, 1], [0, hh / 2, -d / 2, 0, 0, -1]].filter(Boolean);
function wingGeo(len, root, tip, t) { const s = new THREE.Shape(); s.moveTo(-root / 2, 0); s.lineTo(root / 2, 0); s.lineTo(tip / 2 + root * .2, len); s.lineTo(-tip / 2 + root * .2, len); s.closePath(); const g = new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: false }); g.translate(0, 0, -t / 2); g.rotateY(Math.PI / 2); return g; }
export const PACKS = {
  starship: { name: 'Starship', paints: [0xe9eff7, 0x2a3140, 0xff7a3d, 0x25e4ff], pieces: {
    hull: { n: 'Hull block', p: () => [[box(1.2, .6, 2), 0, 0, .3, 0], [box(1.24, .08, 1.6), 1, 0, .62, 0]], s: () => [...S6(1.2, .6, 2), [.35, .6, .6, 0, 1, 0, 1], [-.35, .6, .6, 0, 1, 0, 1], [.35, .6, -.6, 0, 1, 0, 1], [-.35, .6, -.6, 0, 1, 0, 1]] },
    wing: { n: 'Wing', p: () => [[wingGeo(1.7, 1.1, .45, .08), 0, 0, 0, 0], [box(.09, .5, .09), 3, 0, 1.45, .25]], s: () => [[0, 1.7, .2, 0, 1, 0], [0, .8, 0, 0, 0, 1, 1], [0, .8, 0, 0, 0, -1, 1], [.05, .7, 0, 1, 0, 0, 1], [-.05, .7, 0, -1, 0, 0, 1]] },
    engine: { n: 'Engine pod', p: () => [[cyl(.26, .3, .9), 1, 0, .45, 0], [cyl(.2, .2, .06), 3, 0, .93, 0], [cyl(.32, .32, .12), 0, 0, .2, 0]], s: () => [[0, .9, 0, 0, 1, 0]] },
    cockpit: { n: 'Cockpit dome', p: () => [[new THREE.SphereGeometry(.42, 24, 12, 0, TAU, 0, Math.PI / 2), 4, 0, 0, 0], [cyl(.44, .44, .06), 1, 0, .03, 0]], s: () => [] },
    fin: { n: 'Tail fin', p: () => [[wingGeo(.8, .7, .25, .06), 2, 0, 0, 0]], s: () => [[0, .8, .14, 0, 1, 0, 1]] },
    antenna: { n: 'Antenna', g: 1, p: () => [[cyl(.02, .03, .6, 8), 1, 0, .3, 0], [sph(.06, 10), 3, 0, .62, 0]], s: () => [] },
    cannon: { n: 'Cannon', g: 1, p: () => [[box(.18, .1, .18), 1, 0, .05, 0], [cyl(.05, .05, .6, 10), 0, 0, .4, 0]], s: () => [] },
    vent: { n: 'Vent', g: 1, p: () => [[box(.34, .06, .34), 1, 0, .03, 0], [box(.26, .02, .04), 3, 0, .07, -.06], [box(.26, .02, .04), 3, 0, .07, .06]], s: () => [] } } },
  mech: { name: 'Mech', paints: [0xffb22e, 0x2a3140, 0x8c98a8, 0x39ff88], pieces: {
    torso: { n: 'Torso', p: () => [[box(1, 1.1, .7), 0, 0, .55, 0], [box(.6, .3, .05), 3, 0, .75, .36]], s: () => [[0, 1.1, 0, 0, 1, 0], [.5, .85, 0, 1, 0, 0], [-.5, .85, 0, -1, 0, 0], [.28, 0, 0, 0, -1, 0], [-.28, 0, 0, 0, -1, 0], [0, .55, -.35, 0, 0, -1], [0, .4, .35, 0, 0, 1, 1]] },
    limb: { n: 'Limb', p: () => [[new THREE.CapsuleGeometry(.14, .7, 4, 12), 2, 0, .5, 0]], s: () => [[0, 1, 0, 0, 1, 0], [.14, .5, 0, 1, 0, 0, 1], [-.14, .5, 0, -1, 0, 0, 1]] },
    joint: { n: 'Joint ball', p: () => [[sph(.2), 1, 0, .18, 0]], s: () => [[0, .36, 0, 0, 1, 0], [0, .18, .2, 0, 0, 1], [0, .18, -.2, 0, 0, -1]] },
    head: { n: 'Visor head', p: () => [[box(.5, .4, .5), 0, 0, .2, 0], [box(.42, .1, .05), 3, 0, .24, .26]], s: () => [[0, .4, 0, 0, 1, 0, 1]] },
    claw: { n: 'Claw', p: () => [[box(.24, .14, .24), 1, 0, .07, 0], [box(.05, .3, .08), 2, .08, .28, 0, 0, 0, -.25], [box(.05, .3, .08), 2, -.08, .28, 0, 0, 0, .25]], s: () => [] },
    pad: { n: 'Shoulder pad', p: () => [[new THREE.SphereGeometry(.34, 18, 10, 0, TAU, 0, Math.PI / 2), 0, 0, 0, 0]], s: () => [[0, .34, 0, 0, 1, 0, 1]] },
    jet: { n: 'Jet pack', p: () => [[box(.6, .5, .2), 1, 0, .1, 0, Math.PI / 2], [cyl(.12, .14, .6), 2, .18, .25, -.1, Math.PI / 2], [cyl(.12, .14, .6), 2, -.18, .25, -.1, Math.PI / 2], [cyl(.09, .09, .03), 3, .18, .25, -.41, Math.PI / 2], [cyl(.09, .09, .03), 3, -.18, .25, -.41, Math.PI / 2]], s: () => [] },
    foot: { n: 'Foot', p: () => [[box(.4, .16, .6), 1, 0, .08, .1]], s: () => [] },
    bolt: { n: 'Bolt', g: 1, p: () => [[cyl(.06, .06, .05, 6), 2, 0, .025, 0]], s: () => [] },
    light: { n: 'Status light', g: 1, p: () => [[cyl(.05, .05, .04, 12), 3, 0, .02, 0]], s: () => [] } } },
  castle: { name: 'Castle', paints: [0xc9bfae, 0x5a4636, 0x3b7bff, 0xffcc33], pieces: {
    wall: { n: 'Wall block', p: () => [[box(2, 1.2, .4), 0, 0, .6, 0]], s: () => [...S6(2, 1.2, .4), [.6, .6, .2, 0, 0, 1, 1], [-.6, .6, .2, 0, 0, 1, 1]] },
    tower: { n: 'Tower', p: () => [[cyl(.55, .6, 2, 16), 0, 0, 1, 0]], s: () => [[0, 2, 0, 0, 1, 0], [.58, 1, 0, 1, 0, 0], [-.58, 1, 0, -1, 0, 0], [0, 1, .58, 0, 0, 1], [0, 1, -.58, 0, 0, -1], [0, 1.5, .56, 0, 0, 1, 1]] },
    roof: { n: 'Cone roof', p: () => [[new THREE.ConeGeometry(.72, 1.1, 16), 2, 0, .55, 0]], s: () => [[0, 1.1, 0, 0, 1, 0, 1]] },
    gate: { n: 'Arch gate', p: () => [[box(1.4, 1.5, .5), 0, 0, .75, 0], [box(.7, 1, .52), 1, 0, .5, 0], [cyl(.35, .35, .52, 16, 1), 1, 0, 1, 0, Math.PI / 2]], s: () => [[0, 1.5, 0, 0, 1, 0]] },
    merlons: { n: 'Battlement', g: 1, p: () => [[box(.25, .3, .3), 0, -.35, .15, 0], [box(.25, .3, .3), 0, 0, .15, 0], [box(.25, .3, .3), 0, .35, .15, 0]], s: () => [] },
    banner: { n: 'Banner', g: 1, p: () => [[cyl(.02, .02, 1, 8), 1, 0, .5, 0], [box(.3, .45, .02), 2, .16, .75, 0]], s: () => [] },
    window: { n: 'Window', g: 1, p: () => [[box(.18, .04, .36), 1, 0, .02, 0], [box(.12, .05, .3), 3, 0, .03, 0]], s: () => [] },
    chimney: { n: 'Chimney', g: 1, p: () => [[box(.2, .5, .2), 0, 0, .25, 0]], s: () => [] } } },
  eco: { name: 'Eco City', paints: [0xe9eff7, 0x2fae5f, 0x8fd3ff, 0x39ff88], pieces: {
    pod: { n: 'Pod home', p: () => [[box(1.2, .9, 1), 0, 0, .45, 0], [box(.3, .5, .04), 1, 0, .25, .51], [box(1.26, .06, 1.06), 1, 0, .92, 0]], s: () => [...S6(1.2, .95, 1), [.3, .95, .25, 0, 1, 0, 1], [-.3, .95, -.25, 0, 1, 0, 1]] },
    dome: { n: 'Glass dome', p: () => [[new THREE.SphereGeometry(.6, 24, 12, 0, TAU, 0, Math.PI / 2), 4, 0, 0, 0], [new THREE.TorusGeometry(.6, .04, 8, 32), 1, 0, .02, 0, Math.PI / 2]], s: () => [[0, .6, 0, 0, 1, 0, 1]] },
    tube: { n: 'Tube bridge', p: () => [[cyl(.22, .22, 1.4, 18), 4, 0, .7, 0], [new THREE.TorusGeometry(.23, .03, 6, 20), 1, 0, 1.38, 0, Math.PI / 2]], s: () => [[0, 1.4, 0, 0, 1, 0]] },
    turbine: { n: 'Wind turbine', p: () => [[cyl(.04, .07, 1.8, 10), 0, 0, .9, 0], [box(.12, .12, .25), 0, 0, 1.8, .05], ...[0, 1, 2].map(i => [box(.06, .7, .02), 0, Math.sin(i * TAU / 3) * .35, 1.8 + Math.cos(i * TAU / 3) * .35, .19, 0, 0, -i * TAU / 3])], s: () => [] },
    solar: { n: 'Solar panel', g: 1, p: () => [[cyl(.02, .02, .2, 6), 1, 0, .1, 0], [box(.5, .03, .34), 2, 0, .22, 0, -.5]], s: () => [] },
    garden: { n: 'Garden box', g: 1, p: () => [[box(.5, .14, .3), 1, 0, .07, 0], [sph(.1, 10), 1, -.13, .19, 0], [sph(.12, 10), 3, .05, .2, 0], [sph(.09, 10), 1, .17, .18, 0]], s: () => [] },
    tree: { n: 'Tree', g: 1, p: () => [[cyl(.04, .05, .4, 8), 1, 0, .2, 0], [sph(.22, 12), 3, 0, .5, 0]], s: () => [] },
    tank: { n: 'Rain tank', g: 1, p: () => [[cyl(.16, .16, .4, 14), 2, 0, .2, 0], [cyl(.17, .17, .04, 14), 0, 0, .3, 0]], s: () => [] } } },
};

const up = new THREE.Vector3(0, 1, 0);
function pieceMesh(pack, key, paint) { const P = PACKS[pack], def = P.pieces[key], g = new THREE.Group(), body = [P.paints[0], P.paints[2], P.paints[1]][paint % 3], trim = paint % 3 === 2 ? P.paints[0] : P.paints[1];
  def.p().forEach(([geo, slot, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0]) => { const col = slot === 0 ? body : slot === 1 ? trim : slot === 2 ? P.paints[2] : slot === 3 ? P.paints[3] : 0x9fe8ff;
    const mat = slot === 3 ? new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 1.6, roughness: .4 }) : slot === 4 ? new THREE.MeshStandardMaterial({ color: col, transparent: true, opacity: .35, roughness: .05, side: THREE.DoubleSide }) : new THREE.MeshStandardMaterial({ color: col, roughness: .45, metalness: slot === 1 ? .55 : .2 });
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.castShadow = m.receiveShadow = true; g.add(m); }); return g; }
// build the whole model; returns the group plus every node's object and its world-space sockets
export function buildKit(kit) { const root = new THREE.Group(), objs = {}, by = Object.fromEntries(kit.nodes.map(n => [n.id, n]));
  const place = n => { if (objs[n.id] || !PACKS[kit.pack].pieces[n.piece]) return objs[n.id]; const o = pieceMesh(kit.pack, n.piece, n.paint || 0); o.userData.node = n.id; o.scale.setScalar(n.size || 1);
    if (n.parent && by[n.parent]) { const par = place(by[n.parent]); if (!par) return null; const s = PACKS[kit.pack].pieces[by[n.parent].piece].s()[n.socket]; if (!s) return null;
      const q = new THREE.Quaternion().setFromUnitVectors(up, new THREE.Vector3(s[3], s[4], s[5]).normalize()), spin = new THREE.Quaternion().setFromAxisAngle(up, (n.spin || 0) * Math.PI / 2);
      o.quaternion.copy(q).multiply(spin); o.position.set(s[0], s[1], s[2]); par.add(o); } else root.add(o);
    objs[n.id] = o; return o; };
  kit.nodes.forEach(place); return { root, objs }; }
export function freeSockets(kit) { const used = new Set(kit.nodes.filter(n => n.parent).map(n => n.parent + ':' + n.socket)), out = [];
  kit.nodes.forEach(n => { const d = PACKS[kit.pack].pieces[n.piece]; if (d) d.s().forEach((s, i) => { if (!used.has(n.id + ':' + i)) out.push({ node: n.id, socket: i, small: !!s[6], s }); }); }); return out; }
const mirrorIdx = (pack, piece, i) => { const ss = PACKS[pack].pieces[piece].s(), s = ss[i]; if (!s) return -1; return ss.findIndex(t => Math.abs(t[0] + s[0]) < 1e-3 && Math.abs(t[1] - s[1]) < 1e-3 && Math.abs(t[2] - s[2]) < 1e-3 && Math.abs(t[3] + s[3]) < 1e-3); };
export function attach(kit, nodeId, socket, piece, { mirror = true, spin = 0, size = 1, paint = 0 } = {}) {
  const used = n => kit.nodes.some(x => x.parent === n && x.socket === socket); const nd = kit.nodes.find(n => n.id === nodeId); if (!nd || kit.nodes.some(x => x.parent === nodeId && x.socket === socket)) return [];
  const a = { id: uid(), piece, parent: nodeId, socket, spin, size, paint }, made = [a]; kit.nodes.push(a);
  if (mirror) { let tn = null, ti = -1; const mi = mirrorIdx(kit.pack, nd.piece, socket);
    if (nd.twin) { tn = kit.nodes.find(n => n.id === nd.twin); ti = mi >= 0 ? mi : socket; } else if (mi >= 0 && mi !== socket) { tn = nd; ti = mi; }
    if (tn && ti >= 0 && !kit.nodes.some(x => x.parent === tn.id && x.socket === ti)) { const b = { id: uid(), piece, parent: tn.id, socket: ti, spin: -spin, size, paint, twin: a.id }; a.twin = b.id; kit.nodes.push(b); made.push(b); } }
  return made; }
function removeTree(kit, id) { const kill = new Set([id]); let grew = true; while (grew) { grew = false; kit.nodes.forEach(n => { if (n.parent && kill.has(n.parent) && !kill.has(n.id)) { kill.add(n.id); grew = true; } }); }
  kit.nodes = kit.nodes.filter(n => !kill.has(n.id)); kit.nodes.forEach(n => { if (n.twin && kill.has(n.twin)) delete n.twin; }); }
export function greeble(kit, seed = 1, amount = .6) { let r = seed * 9301 + 49297; const rnd = () => (r = (r * 9301 + 49297) % 233280) / 233280, small = Object.entries(PACKS[kit.pack].pieces).filter(([, d]) => d.g).map(([k]) => k); let n = 0;
  freeSockets(kit).forEach(f => { if (!f.small && rnd() > amount * .5) return; if (rnd() > amount) return; const k = small[Math.floor(rnd() * small.length)]; const nd = kit.nodes.find(x => x.id === f.node); if (!nd || kit.nodes.some(x => x.parent === f.node && x.socket === f.socket)) return; kit.nodes.push({ id: uid(), piece: k, parent: f.node, socket: f.socket, spin: Math.floor(rnd() * 4), size: 1, paint: 0, gr: 1 }); n++; }); return n; }
export function kitObject(kit) { const { root } = buildKit(kit), g = new THREE.Group(); g.add(root); const b = new THREE.Box3().setFromObject(root); root.position.y = -b.min.y; g.name = PACKS[kit.pack].name + ' kit'; g.userData.kit = JSON.parse(JSON.stringify(kit)); return g; }

export function initKitbash(ctx) {
  const serBase = ctx.serializeObject, createBase = ctx.createFromData;
  ctx.serializeObject = o => { const d = serBase(o); if (o.userData.kit) d.kit = JSON.parse(JSON.stringify(o.userData.kit)); return d; };
  ctx.createFromData = d => { if (!d.kit || !PACKS[d.kit.pack]) return createBase(d); const o = kitObject(d.kit); o.userData.nid = d.nid || ctx.uid(); if (d.name) o.name = d.name; if (d.pos) o.position.fromArray(d.pos); ctx.finishAdd(o, { silent: true }); ctx.applyObjectData(o, d); return o; };
  ctx.kitbash = { open: o => kitBench(ctx, o && o.userData && o.userData.kit ? o : null), PACKS };
}

export function kitBench(ctx, target) {
  let kit = target ? JSON.parse(JSON.stringify(target.userData.kit)) : { pack: 'starship', nodes: [] }, selSock = null, selNode = null, mirror = true, seed = 1, undo = [], yaw = .8, pitch = .5, zoom = 1, built = null;
  const VW = 600, VH = 420, cv = h('canvas', { class: 'kb-cv', width: VW, height: VH, tabindex: 0, 'aria-label': 'Kit model. Click a glowing socket, then a piece from the pack. Click a piece to select it. Drag empty space to turn the view.' });
  let R; try { R = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true }); } catch (e) { ctx.toast('This device cannot show 3D, so the Kit Bench is not available here.'); return null; }
  R.setPixelRatio(Math.min(2, devicePixelRatio || 1)); R.setSize(VW, VH, false); R.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(40, VW / VH, .05, 200), grid = new THREE.GridHelper(10, 20, 0x2f4a6a, 0x1c2c40), dots = new THREE.Group();
  scene.add(grid, dots, new THREE.HemisphereLight(0xe8f0ff, 0x203040, 1.3)); const sun = new THREE.DirectionalLight(0xffffff, 1.8); sun.position.set(4, 7, 5); scene.add(sun);
  const dotGeo = new THREE.SphereGeometry(.07, 12, 8), dotM = new THREE.MeshBasicMaterial({ color: 0x22e3f2 }), dotS = new THREE.MeshBasicMaterial({ color: 0xff3df0 }), dotSmall = new THREE.MeshBasicMaterial({ color: 0x22e3f2, transparent: true, opacity: .55 });
  const save = () => { undo.push(JSON.stringify(kit)); if (undo.length > 60) undo.shift(); };
  function rebuild() { if (built) { scene.remove(built.root); built.root.traverse(o => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } }); } built = buildKit(kit); scene.add(built.root); built.root.updateMatrixWorld(true);
    if (selNode && built.objs[selNode]) built.objs[selNode].traverse(o => { if (o.isMesh && !o.material.transparent) { o.material = o.material.clone(); o.material.emissive = new THREE.Color(0x0a4d55); } });
    dots.clear(); freeSockets(kit).forEach(f => { const o = built.objs[f.node]; if (!o) return; const d = new THREE.Mesh(dotGeo, selSock && selSock.node === f.node && selSock.socket === f.socket ? dotS : f.small ? dotSmall : dotM); d.position.set(f.s[0], f.s[1], f.s[2]).applyMatrix4(o.matrixWorld); d.scale.setScalar(f.small ? .7 : 1); d.userData.sock = f; dots.add(d); });
    status(); draw(); }
  function draw() { const b = new THREE.Box3().setFromObject(built ? built.root : scene); if (b.isEmpty()) b.set(new THREE.Vector3(-1, 0, -1), new THREE.Vector3(1, 1, 1)); const c = b.getCenter(new THREE.Vector3()), r = Math.max(1.2, b.getSize(new THREE.Vector3()).length() * .62) * zoom / Math.tan(20 * Math.PI / 180) * .5;
    cam.position.set(c.x + r * Math.sin(yaw) * Math.cos(pitch), c.y + r * Math.sin(pitch), c.z + r * Math.cos(yaw) * Math.cos(pitch)); cam.lookAt(c); grid.position.y = b.min.y; R.render(scene, cam); }
  // picking
  const ray = new THREE.Raycaster(); let drag = null;
  cv.addEventListener('pointerdown', e => { const r = cv.getBoundingClientRect(); ray.setFromCamera(new THREE.Vector2((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1), cam);
    const dh = ray.intersectObjects(dots.children, false)[0]; if (dh) { selSock = dh.object.userData.sock; selNode = null; rebuild(); side(); return; }
    const ph = built && ray.intersectObject(built.root, true)[0]; if (ph) { let o = ph.object; while (o && !o.userData.node) o = o.parent; if (o) { selNode = o.userData.node; selSock = null; rebuild(); side(); return; } }
    drag = [e.clientX, e.clientY, yaw, pitch]; cv.setPointerCapture(e.pointerId); });
  cv.addEventListener('pointermove', e => { if (!drag) return; yaw = drag[2] - (e.clientX - drag[0]) * .01; pitch = Math.max(-.3, Math.min(1.45, drag[3] + (e.clientY - drag[1]) * .01)); draw(); });
  cv.addEventListener('pointerup', () => { drag = null; }); cv.addEventListener('wheel', e => { e.preventDefault(); zoom = Math.max(.4, Math.min(3, zoom * (e.deltaY > 0 ? 1.1 : .9))); draw(); }, { passive: false });
  cv.addEventListener('keydown', e => { if (e.key === 'Delete' || e.key === 'Backspace') { if (selNode) { e.preventDefault(); del(); } return; } const k = { ArrowLeft: [-.15, 0], ArrowRight: [.15, 0], ArrowUp: [0, .1], ArrowDown: [0, -.1] }[e.key]; if (!k) return; e.preventDefault(); yaw += k[0]; pitch = Math.max(-.3, Math.min(1.45, pitch + k[1])); draw(); });
  // actions
  function addPiece(key) { save(); if (!kit.nodes.length) { kit.nodes.push({ id: uid(), piece: key, parent: null, socket: 0, spin: 0, size: 1, paint: 0 }); selNode = kit.nodes[0].id; selSock = null; }
    else { if (!selSock) { undo.pop(); return ctx.toast('Click a glowing socket first, then the piece to put there.'); } const made = attach(kit, selSock.node, selSock.socket, key, { mirror }); if (!made.length) { undo.pop(); return; } selNode = made[0].id; selSock = null; }
    rebuild(); side(); }
  const cur = () => kit.nodes.find(n => n.id === selNode), twinOf = n => n && n.twin && kit.nodes.find(x => x.id === n.twin);
  const edit = fn => { const n = cur(); if (!n) return; save(); fn(n); const t = twinOf(n); if (t) fn(t, true); rebuild(); side(); };
  function del() { const n = cur(); if (!n) return; save(); const t = twinOf(n); removeTree(kit, n.id); if (t && kit.nodes.includes(t)) removeTree(kit, t.id); selNode = null; rebuild(); side(); }
  function doUndo() { if (!undo.length) return; kit = JSON.parse(undo.pop()); selNode = selSock = null; rebuild(); side(); packBar(); }
  // panels
  const packEl = h('div', { class: 'kb-packs', role: 'radiogroup', 'aria-label': 'Pack' }), piecesEl = h('div', { class: 'kb-pieces', role: 'group', 'aria-label': 'Pieces' }), sideEl = h('div', { class: 'kb-sel' }), statusEl = h('p', { class: 'hint kb-status', role: 'status' });
  function packBar() { packEl.replaceChildren(...Object.entries(PACKS).map(([k, p]) => h('button', { type: 'button', role: 'radio', 'aria-checked': String(kit.pack === k), class: 'tool mini' + (kit.pack === k ? ' on' : ''), disabled: kit.nodes.length > 0 && kit.pack !== k, title: kit.nodes.length && kit.pack !== k ? 'Clear the model to change packs' : '', onclick: () => { kit.pack = k; packBar(); rebuild(); } }, p.name)));
    piecesEl.replaceChildren(...Object.entries(PACKS[kit.pack].pieces).map(([k, d]) => h('button', { type: 'button', class: 'kb-piece' + (d.g ? ' small' : ''), onclick: () => addPiece(k) }, d.n, d.g ? h('small', null, ' detail') : null))); }
  function status() { const free = freeSockets(kit).length; statusEl.textContent = !kit.nodes.length ? 'Start with a big piece: it becomes the core of your model.' : selSock ? 'Socket chosen. Pick a piece to snap there' + (mirror ? ' (and on the matching side).' : '.') : `${kit.nodes.length} pieces · ${free} free sockets. Click a socket to add, or a piece to change it.`; }
  function side() { const n = cur(); if (!n) { sideEl.replaceChildren(); return; } const d = PACKS[kit.pack].pieces[n.piece];
    sideEl.replaceChildren(h('h4', null, d.n + (n.twin ? ' (mirrored pair)' : '')), h('div', { class: 'btns kb-small' }, h('button', { type: 'button', onclick: () => edit((x, tw) => { x.spin = ((x.spin || 0) + (tw ? 3 : 1)) % 4; }) }, '⟳ Spin'), h('button', { type: 'button', onclick: () => edit(x => { x.size = Math.min(2.5, +((x.size || 1) + .25).toFixed(2)); }) }, 'Bigger'), h('button', { type: 'button', onclick: () => edit(x => { x.size = Math.max(.25, +((x.size || 1) - .25).toFixed(2)); }) }, 'Smaller'),
      h('button', { type: 'button', onclick: () => edit(x => { x.paint = ((x.paint || 0) + 1) % 3; }) }, 'Paint'), h('button', { type: 'button', class: 'danger', onclick: del }, 'Remove'))); }
  const close = () => ctx.closeModal();
  function toWorld() { if (!kit.nodes.length) return ctx.toast('Snap a few pieces together first.');
    if (target) { const before = JSON.parse(JSON.stringify(target.userData.kit)), after = JSON.parse(JSON.stringify(kit)), apply = k => { const fresh = kitObject(k); target.clear(); fresh.children.slice().forEach(c => target.add(c)); target.userData.kit = JSON.parse(JSON.stringify(k)); ctx.bus.emit('changed', target); }; apply(after); ctx.pushCmd({ undo: () => apply(before), redo: () => apply(after) }); ctx.toast('Kit updated.'); }
    else { const o = kitObject(kit); o.userData.nid = ctx.uid(); if (ctx.uniqueName) o.name = ctx.uniqueName(o.name); const t = ctx.controls && ctx.controls.target; if (t) o.position.set(t.x, 0, t.z); ctx.finishAdd(o, {}); ctx.toast('Your kit model is in the world. Select it and choose Edit kit… to keep building.'); }
    close(); }
  ctx.modal(h('div', { class: 'kb-dlg' }, h('div', { class: 'kb-head' }, h('h3', null, target ? 'Edit kit' : 'Kit Bench'), packEl),
    h('div', { class: 'kb-wrap' }, h('div', { class: 'kb-left' }, h('h4', null, 'Pieces'), piecesEl), h('div', { class: 'kb-mid' }, cv, statusEl),
      h('div', { class: 'kb-right' }, h('label', { class: 'kb-tog' }, h('input', { type: 'checkbox', checked: mirror, onchange: e => { mirror = e.target.checked; status(); } }), 'Mirror: add matching pieces on both sides'),
        h('div', { class: 'btns kb-small' }, h('button', { type: 'button', onclick: () => { if (!kit.nodes.length) return; save(); kit.nodes = kit.nodes.filter(n => !n.gr); const n = greeble(kit, seed); rebuild(); ctx.toast(n ? n + ' detail pieces scattered.' : 'No free sockets left for details.'); } }, '✦ Greeble it'), h('button', { type: 'button', onclick: () => { save(); kit.nodes = kit.nodes.filter(n => !n.gr); seed++; greeble(kit, seed); rebuild(); } }, 'Reroll'), h('button', { type: 'button', onclick: () => { save(); kit.nodes = kit.nodes.filter(n => !n.gr); rebuild(); } }, 'Clear details')),
        h('div', { class: 'btns kb-small' }, h('button', { type: 'button', onclick: doUndo }, 'Undo'), h('button', { type: 'button', class: 'danger', onclick: () => { if (!kit.nodes.length) return; save(); kit.nodes = []; selNode = selSock = null; packBar(); rebuild(); side(); } }, 'Clear model')), sideEl)),
    h('div', { class: 'btns' }, h('button', { type: 'button', class: 'primary', onclick: toWorld }, target ? 'Update model' : 'Add to world'), h('button', { type: 'button', onclick: close }, 'Close'))));
  packBar(); rebuild(); side();
  const mEl = document.getElementById('modal'), dlg = document.querySelector('#modal-card .kb-dlg'), mo = new MutationObserver(() => { if (mEl && !mEl.hidden && dlg && dlg.isConnected) return; mo.disconnect(); R.dispose(); R.forceContextLoss && R.forceContextLoss(); });
  if (mEl) { mo.observe(mEl, { attributes: true, attributeFilter: ['hidden'] }); mo.observe(document.getElementById('modal-card'), { childList: true }); }
  return { get kit() { return kit; }, addPiece, pickSocket: (node, socket) => { selSock = freeSockets(kit).find(f => f.node === node && f.socket === socket) || null; rebuild(); }, select: id => { selNode = id; rebuild(); side(); }, toWorld, freeSockets: () => freeSockets(kit) }; }
