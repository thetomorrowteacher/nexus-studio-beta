// Nexus Studio — Part Forge: parametric solids for 3D printing (O-Craft 17).
// Pick a blueprint (gear, plate with holes, tray, cup, spring, phone stand, hex standoff, or your own Drafting Table drawing),
// set its sizes in millimetres and watch it rebuild. Any size can be linked to another with a formula ("width / 4",
// "teeth * 2"), so a part keeps its proportions when one number changes. A print check reports the size, whether it fits the
// printer bed, the plastic it needs and a rough print time, and warns about walls that are too thin. The part goes into the
// world and stays editable (Edit part… in the inspector), and Save STL writes just this part in true millimetres, Z up.
// Stored on the object as userData.part = { type, params: { key: number | "formula" } }.
import * as THREE from 'three';
import { h } from './ui.js';
import { chains } from './drafting.js';

export const WORLD_MM = 20; // one world unit shows 20 mm of the part
const TAU = Math.PI * 2;
function roundRect(w, d, r, cx = 0, cy = 0) { const s = new THREE.Shape(), x = cx - w / 2, y = cy - d / 2; r = Math.max(0, Math.min(r, w / 2 - .01, d / 2 - .01));
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); if (r) s.absarc(x + w - r, y + r, r, -Math.PI / 2, 0); s.lineTo(x + w, y + d - r); if (r) s.absarc(x + w - r, y + d - r, r, 0, Math.PI / 2); s.lineTo(x + r, y + d); if (r) s.absarc(x + r, y + d - r, r, Math.PI / 2, Math.PI); s.lineTo(x, y + r); if (r) s.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5); return s; }
const circle = (r, cx = 0, cy = 0, ccw = false) => { const p = new THREE.Path(); p.absarc(cx, cy, r, 0, TAU, ccw); return p; };
const ext = (shape, depth, curve = 6) => new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: curve });

// each blueprint: params [key, label, min, max, step, default], build(p) -> geometry in mm with Z up, check(p) -> warnings
export const PARTS = {
  gear: { name: 'Spur gear', icon: '⚙', note: 'Two gears mesh when they share the same tooth size.', params: [['teeth', 'Teeth', 6, 80, 1, 20], ['tooth', 'Tooth size (module, mm)', .8, 5, .1, 2], ['thick', 'Thickness', 2, 40, .5, 6], ['bore', 'Centre hole Ø', 0, 40, .5, 5]],
    build(p) { const n = Math.round(p.teeth), m = p.tooth, rp = m * n / 2, ra = rp + m, rf = Math.max(.5, rp - 1.25 * m), s = new THREE.Shape(), pa = TAU / n;
      for (let i = 0; i < n; i++) { const a = i * pa, pts = [[rf, a], [rf, a + pa * .12], [rp, a + pa * .2], [ra, a + pa * .32], [ra, a + pa * .52], [rp, a + pa * .64], [rf, a + pa * .72], [rf, a + pa]];
        pts.forEach(([r, t], k) => { const x = r * Math.cos(t), y = r * Math.sin(t); if (i === 0 && k === 0) s.moveTo(x, y); else s.lineTo(x, y); }); }
      if (p.bore > 0 && p.bore / 2 < rf - .8) s.holes.push(circle(p.bore / 2, 0, 0, true)); return ext(s, p.thick, 24); },
    check: p => [p.tooth < 1 && 'Teeth under 1 mm module are hard to print cleanly.', p.bore / 2 >= p.tooth * p.teeth / 2 - 1.25 * p.tooth - .8 && 'The centre hole is bigger than the gear body, so it was left out.'] },
  plate: { name: 'Plate with holes', icon: '▦', note: 'Mounting plates, brackets and pegboards.', params: [['width', 'Width', 10, 220, 1, 80], ['depth', 'Depth', 10, 220, 1, 50], ['thick', 'Thickness', 1, 20, .5, 3], ['corner', 'Corner radius', 0, 30, .5, 4], ['hole', 'Hole Ø', 0, 20, .5, 4], ['nx', 'Holes across', 0, 12, 1, 2], ['ny', 'Holes down', 0, 12, 1, 2], ['margin', 'Hole margin', 2, 40, .5, 7]],
    build(p) { const s = roundRect(p.width, p.depth, p.corner), nx = Math.round(p.nx), ny = Math.round(p.ny);
      if (p.hole > 0 && nx > 0 && ny > 0) for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { const x = nx === 1 ? 0 : -p.width / 2 + p.margin + i * (p.width - 2 * p.margin) / (nx - 1), y = ny === 1 ? 0 : -p.depth / 2 + p.margin + j * (p.depth - 2 * p.margin) / (ny - 1); s.holes.push(circle(p.hole / 2, x, y, true)); }
      return ext(s, p.thick, 16); },
    check: p => [p.thick < 1.5 && 'Plates thinner than 1.5 mm bend easily.', p.margin < p.hole / 2 + 1 && 'Holes sit very close to the edge.', p.nx > 1 && (p.width - 2 * p.margin) / (p.nx - 1) < p.hole + 1 && 'Holes across overlap each other.', p.ny > 1 && (p.depth - 2 * p.margin) / (p.ny - 1) < p.hole + 1 && 'Holes down overlap each other.'] },
  tray: { name: 'Box or tray', icon: '▭', note: 'Open-top boxes, organisers and planters.', params: [['width', 'Width', 10, 220, 1, 70], ['depth', 'Depth', 10, 220, 1, 50], ['height', 'Height', 5, 200, 1, 30], ['wall', 'Wall', .8, 10, .2, 2], ['floor', 'Floor', .8, 10, .2, 2], ['corner', 'Corner radius', 0, 30, .5, 6]],
    build(p) { const floor = ext(roundRect(p.width, p.depth, p.corner), p.floor, 12), ring = roundRect(p.width, p.depth, p.corner), iw = p.width - 2 * p.wall, id = p.depth - 2 * p.wall;
      if (iw > 1 && id > 1) { const inner = roundRect(iw, id, Math.max(0, p.corner - p.wall)); ring.holes.push(new THREE.Path(inner.getPoints(12).reverse())); }
      const walls = ext(ring, Math.max(.1, p.height - p.floor), 12); walls.translate(0, 0, p.floor); return merge([floor, walls]); },
    check: p => [p.wall < 1.2 && 'Walls under 1.2 mm are fragile: try two nozzle widths or more.', p.floor < 1 && 'A floor under 1 mm may leak or split.'] },
  cup: { name: 'Cup or vase', icon: '◡', note: 'Turned shapes: cups, vases, pots and lamp shades.', params: [['height', 'Height', 10, 240, 1, 80], ['base', 'Base Ø', 10, 200, 1, 50], ['top', 'Top Ø', 10, 200, 1, 70], ['bulge', 'Bulge', -30, 30, 1, 6], ['wall', 'Wall', .8, 8, .2, 2], ['floor', 'Floor', .8, 10, .2, 2]],
    build(p) { const rb = p.base / 2, rt = p.top / 2, N = 24, out = [], inn = []; for (let i = 0; i <= N; i++) { const t = i / N, r = rb + (rt - rb) * t + Math.sin(t * Math.PI) * p.bulge; out.push([Math.max(1, r), t * p.height]); }
      for (let i = N; i >= 0; i--) { const [r, y] = out[i]; if (y < p.floor) continue; inn.push([Math.max(.4, r - p.wall), y]); } inn.push([Math.max(.4, out[0][0] - p.wall), p.floor]);
      const pts = [[0, 0], ...out, ...inn, [0, p.floor]].map(([x, y]) => new THREE.Vector2(x, y)), g = new THREE.LatheGeometry(pts, 64); g.rotateX(Math.PI / 2); return g; },
    check: p => [p.wall < 1.2 && 'Walls under 1.2 mm may not hold water.', Math.abs(p.top - p.base) / 2 > p.height * 1.2 && 'A very steep flare will need supports.'] },
  spring: { name: 'Coil spring', icon: '➰', note: 'Springs, helixes and bracelets.', params: [['dia', 'Coil Ø', 5, 120, 1, 20], ['wire', 'Wire Ø', .8, 8, .1, 2], ['turns', 'Turns', 1, 30, .5, 6], ['pitch', 'Gap between turns', .5, 30, .5, 5]],
    build(p) { const r = p.dia / 2, hgt = p.turns * (p.pitch + p.wire); class Helix extends THREE.Curve { getPoint(t, o = new THREE.Vector3()) { const a = t * p.turns * TAU; return o.set(r * Math.cos(a), r * Math.sin(a), p.wire / 2 + t * (hgt - p.wire)); } }
      const tube = new THREE.TubeGeometry(new Helix(), Math.ceil(p.turns * 48), p.wire / 2, 12, false), cap = (t) => { const s = new THREE.SphereGeometry(p.wire / 2, 12, 8), q = new Helix().getPoint(t); s.translate(q.x, q.y, q.z); return s; };
      return merge([tube, cap(0), cap(1)]); },
    check: p => [p.wire < 1.5 && 'Wire under 1.5 mm snaps easily in PLA.', p.pitch < .8 && 'Turns this close may fuse together.', 'Print springs lying on supports or in a flexible plastic such as TPU.'] },
  stand: { name: 'Phone or tablet stand', icon: '◺', note: 'A side profile pulled out to any width.', params: [['width', 'Width', 20, 200, 1, 70], ['angle', 'Lean angle °', 45, 85, 1, 65], ['back', 'Back length', 30, 200, 1, 90], ['foot', 'Base depth', 30, 200, 1, 80], ['lip', 'Front lip', 4, 30, 1, 12], ['slot', 'Slot for device', 4, 20, .5, 11], ['thick', 'Thickness', 2, 10, .5, 4]],
    build(p) { const a = p.angle * Math.PI / 180, t = p.thick, s = new THREE.Shape(), bx = p.foot - p.lip - p.slot - t, ux = Math.cos(a), uy = Math.sin(a);
      // side profile: a base with a front lip and a slot, a thin back leaning at the angle, and a rear foot under the back so it cannot tip
      const tix = bx - p.back * ux, tiy = t + p.back * uy, tox = tix - uy * t, toy = tiy - ux * t, ox = bx - uy * t - (ux * ux * t) / uy, rear = Math.min(ox - t, tox);
      s.moveTo(rear, 0); s.lineTo(p.foot, 0); s.lineTo(p.foot, p.lip); s.lineTo(p.foot - t, p.lip); s.lineTo(p.foot - t, t); s.lineTo(bx, t); s.lineTo(tix, tiy); s.lineTo(tox, toy); s.lineTo(ox, t); s.lineTo(rear, t); s.lineTo(rear, 0);
      const g = ext(s, p.width, 4); g.rotateX(Math.PI / 2); return g; },
    check: p => [p.thick < 3 && 'A stand thinner than 3 mm may wobble under a tablet.', p.angle > 80 && 'A nearly upright back may tip forwards: try 60–75°.', p.slot < 8 && 'Most phones in a case need a slot of 9 mm or more.'] },
  hex: { name: 'Hex standoff or nut', icon: '⬡', note: 'Spacers, nuts and feet.', params: [['flats', 'Across flats', 4, 60, .5, 10], ['height', 'Height', 2, 120, .5, 12], ['bore', 'Hole Ø', 0, 40, .1, 3.4]],
    build(p) { const R = p.flats / Math.sqrt(3), s = new THREE.Shape(); for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; i ? s.lineTo(R * Math.cos(a), R * Math.sin(a)) : s.moveTo(R * Math.cos(a), R * Math.sin(a)); } s.closePath();
      if (p.bore > 0 && p.bore < p.flats - 1) s.holes.push(circle(p.bore / 2, 0, 0, true)); return ext(s, p.height, 24); },
    check: p => [p.flats - p.bore < 2.4 && 'The wall around the hole is under 1.2 mm.', p.bore > 0 && 'Printed holes come out about 0.2 mm small: add that to the hole size for a snug screw.'] },
  drawing: { name: 'My Drafting Table drawing', icon: '✎', note: 'Pulls the closed outlines of your Design → Drafting drawing up into a solid. Shapes inside shapes become holes.', params: [['thick', 'Thickness', .5, 60, .5, 4], ['scale', 'Scale %', 10, 400, 1, 100]],
    build(p, ctx) { const D = ctx && ctx.project && ctx.project.draft, ents = D && D.ents ? D.ents.filter(e => (e.L || 'outline') === 'outline') : [], k = p.scale / 100;
      const loops = chains(ents).filter(c => c.closed && c.pts.length > 2).map(c => c.pts.map(([x, y]) => new THREE.Vector2(x * k, y * k)));
      ents.filter(e => e.t === 'circle').forEach(e => { const pts = []; for (let i = 0; i < 48; i++) { const a = i / 48 * TAU; pts.push(new THREE.Vector2((e.c[0] + e.r * Math.cos(a)) * k, (e.c[1] + e.r * Math.sin(a)) * k)); } loops.push(pts); });
      if (!loops.length) return null; const area = l => Math.abs(THREE.ShapeUtils.area(l)), inside = (pt, l) => { let c = false; for (let i = 0, j = l.length - 1; i < l.length; j = i++) { const a = l[i], b = l[j]; if ((a.y > pt.y) !== (b.y > pt.y) && pt.x < (b.x - a.x) * (pt.y - a.y) / (b.y - a.y) + a.x) c = !c; } return c; };
      loops.sort((a, b) => area(b) - area(a)); const depth = loops.map((l, i) => loops.slice(0, i).filter(o => inside(l[0], o)).length), shapes = [];
      loops.forEach((l, i) => { if (depth[i] % 2) return; const pts = THREE.ShapeUtils.isClockWise(l) ? l.slice().reverse() : l, s = new THREE.Shape(pts);
        loops.forEach((m, j) => { if (depth[j] === depth[i] + 1 && inside(m[0], l)) s.holes.push(new THREE.Path(THREE.ShapeUtils.isClockWise(m) ? m : m.slice().reverse())); }); shapes.push(s); });
      return ext(shapes, p.thick, 12); },
    check: p => [p.thick < 1 && 'Under 1 mm thick will be floppy.'] },
};

async function mergeLib() { return (await import('three/addons/utils/BufferGeometryUtils.js')).mergeGeometries; }
let mergeFn = null; mergeLib().then(f => { mergeFn = f; }).catch(() => {});
function merge(gs) { const clean = gs.map(g => { const n = g.index ? g.toNonIndexed() : g; const o = new THREE.BufferGeometry(); o.setAttribute('position', n.getAttribute('position')); o.computeVertexNormals(); return o; });
  if (mergeFn) return mergeFn(clean, false); const pos = []; clean.forEach(g => pos.push(...g.getAttribute('position').array)); const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); o.computeVertexNormals(); return o; }

// linked sizes: a value may be a number or a formula that names other sizes ("width / 4 + 1")
export function resolve(type, raw) { const def = PARTS[type], out = {}, keys = def.params.map(q => q[0]); def.params.forEach(([k, , , , , d]) => { out[k] = typeof raw[k] === 'number' ? raw[k] : d; });
  for (let pass = 0; pass < 4; pass++) def.params.forEach(([k, , mn, mx]) => { const v = raw[k]; if (typeof v !== 'string') { if (typeof v === 'number') out[k] = Math.min(mx, Math.max(mn, v)); return; }
    let expr = v; keys.slice().sort((a, b) => b.length - a.length).forEach(n => { expr = expr.replace(new RegExp('\\b' + n + '\\b', 'g'), '(' + out[n] + ')'); });
    if (!/^[\d.+\-*/() ]+$/.test(expr)) return; let r; try { r = Function('"use strict";return (' + expr + ')')(); } catch (e) { return; } if (Number.isFinite(r)) out[k] = Math.min(mx, Math.max(mn, r)); });
  return out; }
export function buildPart(type, raw, ctx) { const p = resolve(type, raw); let g = PARTS[type].build(p, ctx); if (!g) return null; g = g.index ? g.toNonIndexed() : g; g.computeBoundingBox(); const b = g.boundingBox;
  g.translate(-(b.min.x + b.max.x) / 2, -(b.min.y + b.max.y) / 2, -b.min.z); g.computeVertexNormals(); g.computeBoundingBox(); return { geo: g, p }; }
export function printCheck(type, geo, p, bed = [220, 220, 250]) { const pos = geo.getAttribute('position').array; let v = 0; for (let i = 0; i < pos.length; i += 9) v += (pos[i] * (pos[i + 4] * pos[i + 8] - pos[i + 5] * pos[i + 7]) - pos[i + 1] * (pos[i + 3] * pos[i + 8] - pos[i + 5] * pos[i + 6]) + pos[i + 2] * (pos[i + 3] * pos[i + 7] - pos[i + 4] * pos[i + 6])) / 6;
  const b = geo.boundingBox, size = [b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z], cm3 = Math.abs(v) / 1000, grams = cm3 * 1.24 * .45 + .5, fits = (size[0] <= bed[0] && size[1] <= bed[1]) || (size[1] <= bed[0] && size[0] <= bed[1]);
  return { size, cm3, grams, minutes: Math.max(3, Math.round(grams * 4.5)), fits: fits && size[2] <= bed[2], warn: (PARTS[type].check(p) || []).filter(Boolean) }; }
const partMat = () => new THREE.MeshStandardMaterial({ color: 0x8fd3ff, roughness: .55, metalness: .1 });
export function makeMesh(type, raw, ctx) { const r = buildPart(type, raw, ctx); if (!r) return null; const m = new THREE.Mesh(r.geo, partMat()); m.castShadow = true; m.rotation.x = -Math.PI / 2; m.scale.setScalar(1 / WORLD_MM);
  m.name = PARTS[type].name; m.userData.part = { type, params: { ...raw } }; return m; }

export function initParts(ctx) {
  const serBase = ctx.serializeObject, createBase = ctx.createFromData;
  ctx.serializeObject = o => { const d = serBase(o); if (o.userData.part) d.part = JSON.parse(JSON.stringify(o.userData.part)); return d; };
  ctx.createFromData = d => { if (!d.part || !PARTS[d.part.type]) return createBase(d); const o = makeMesh(d.part.type, d.part.params || {}, ctx); if (!o) return createBase(d); o.userData.nid = d.nid || ctx.uid(); if (d.name) o.name = d.name; if (d.pos) o.position.fromArray(d.pos); ctx.finishAdd(o, { silent: true }); ctx.applyObjectData(o, d); return o; };
  ctx.parts = { open: (o, opt) => partForge(ctx, o && o.userData && o.userData.part ? o : null, opt), PARTS };
}

export function partForge(ctx, target, opt = {}) {
  let type = target ? target.userData.part.type : (opt && PARTS[opt.type] ? opt.type : 'gear'), raw = target ? { ...target.userData.part.params } : {}, cur = null, yaw = .7, pitch = .9, zoom = 1, timer = 0;
  const W = 520, H = 360, cv = h('canvas', { class: 'pf-cv', width: W, height: H, tabindex: 0, 'aria-label': 'Part preview. Drag or use the arrow keys to turn it, scroll to zoom.' });
  let renderer; try { renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true, preserveDrawingBuffer: true }); } catch (e) { renderer = null; }
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(35, W / H, 1, 5000), mesh = new THREE.Mesh(new THREE.BufferGeometry(), partMat()), grid = new THREE.GridHelper(220, 22, 0x2f4a6a, 0x1c2c40);
  grid.rotation.x = Math.PI / 2; scene.add(grid, mesh, new THREE.HemisphereLight(0xdfefff, 0x203040, 1.4)); const sun = new THREE.DirectionalLight(0xffffff, 1.6); sun.position.set(80, -120, 200); scene.add(sun); cam.up.set(0, 0, 1);
  if (renderer) { renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1)); renderer.setSize(W, H, false); }
  const draw = () => { if (!renderer || !cur) return; const b = cur.geo.boundingBox, rad = Math.max(10, b.max.distanceTo(b.min) / 2) * 2.6 * zoom, c = new THREE.Vector3(0, 0, (b.max.z) / 2);
    cam.position.set(c.x + rad * Math.cos(yaw) * Math.sin(pitch), c.y - rad * Math.sin(yaw) * Math.sin(pitch), c.z + rad * Math.cos(pitch)); cam.lookAt(c); renderer.render(scene, cam); };
  const listEl = h('div', { class: 'pf-list', role: 'radiogroup', 'aria-label': 'Blueprint' }), form = h('div', { class: 'pf-form' }), report = h('div', { class: 'pf-report', role: 'status' }), noteEl = h('p', { class: 'hint pf-note' });
  function rebuild() { const r = buildPart(type, raw, ctx); if (!r) { cur = null; mesh.visible = false; report.replaceChildren(h('p', { class: 'pf-warn' }, type === 'drawing' ? 'Draw a closed outline on the Drafting Table first (Design → Add → Drafting).' : 'This part could not be built.')); return; }
    cur = r; mesh.visible = true; mesh.geometry.dispose(); mesh.geometry = r.geo; const c = printCheck(type, r.geo, r.p), f = v => v.toFixed(1);
    report.replaceChildren(h('div', { class: 'pf-stats' }, h('span', null, h('b', null, f(c.size[0]) + ' × ' + f(c.size[1]) + ' × ' + f(c.size[2])), ' mm'), h('span', { class: c.fits ? 'pf-ok' : 'pf-bad' }, c.fits ? '✓ fits a 220 mm bed' : '✕ too big for a 220 mm bed'),
      h('span', null, '≈ ' + c.grams.toFixed(0) + ' g of plastic'), h('span', null, '≈ ' + (c.minutes >= 60 ? Math.floor(c.minutes / 60) + ' h ' + (c.minutes % 60) + ' min' : c.minutes + ' min') + ' to print')),
      ...c.warn.map(w => h('p', { class: 'pf-warn' }, '⚠ ' + w)));
    draw(); }
  function fields() { const def = PARTS[type], p = resolve(type, raw); noteEl.textContent = def.note;
    form.replaceChildren(...def.params.map(([k, label, mn, mx, st]) => { const isF = typeof raw[k] === 'string', id = 'pf-' + k, inp = h('input', { id, type: 'text', inputmode: 'decimal', value: isF ? raw[k] : String(+p[k].toFixed(3)), 'aria-describedby': id + '-v', spellcheck: 'false' }), val = h('output', { id: id + '-v', class: 'pf-val' }, isF ? '= ' + (+p[k].toFixed(2)) : mn + '–' + mx);
      const set = v => { const s = String(v).trim(); if (s === '') delete raw[k]; else if (/^-?[\d.]+$/.test(s)) raw[k] = +s; else raw[k] = s.slice(0, 60); clearTimeout(timer); timer = setTimeout(() => { rebuild(); const q = resolve(type, raw); form.querySelectorAll('.pf-val').forEach(o => { const kk = o.id.slice(3, -2); o.textContent = typeof raw[kk] === 'string' ? '= ' + (+q[kk].toFixed(2)) : PARTS[type].params.find(z => z[0] === kk).slice(2, 4).join('–'); }); }, 120); };
      inp.addEventListener('input', () => set(inp.value)); inp.addEventListener('keydown', e => { if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown' || typeof raw[k] === 'string') return; e.preventDefault(); const v = Math.min(mx, Math.max(mn, +(resolve(type, raw)[k] + (e.key === 'ArrowUp' ? st : -st)).toFixed(3))); inp.value = String(v); set(v); });
      return h('div', { class: 'pf-row' }, h('label', { for: id }, label), inp, val); })); }
  function blueprints() { listEl.replaceChildren(...Object.entries(PARTS).map(([k, d]) => h('button', { type: 'button', role: 'radio', 'aria-checked': String(type === k), class: 'pf-bp' + (type === k ? ' on' : ''), disabled: !!target && k !== type, onclick: () => { type = k; raw = {}; blueprints(); fields(); rebuild(); } }, h('span', { 'aria-hidden': 'true' }, d.icon), d.name))); }
  // turn the preview
  let drag = null; cv.addEventListener('pointerdown', e => { drag = [e.clientX, e.clientY, yaw, pitch]; cv.setPointerCapture(e.pointerId); });
  cv.addEventListener('pointermove', e => { if (!drag) return; yaw = drag[2] + (e.clientX - drag[0]) * .01; pitch = Math.max(.15, Math.min(Math.PI - .15, drag[3] - (e.clientY - drag[1]) * .01)); draw(); });
  cv.addEventListener('pointerup', () => { drag = null; }); cv.addEventListener('wheel', e => { e.preventDefault(); zoom = Math.max(.35, Math.min(3, zoom * (e.deltaY > 0 ? 1.1 : .9))); draw(); }, { passive: false });
  cv.addEventListener('keydown', e => { const k = { ArrowLeft: [-.15, 0], ArrowRight: [.15, 0], ArrowUp: [0, -.12], ArrowDown: [0, .12] }[e.key]; if (!k) return; e.preventDefault(); yaw += k[0]; pitch = Math.max(.15, Math.min(Math.PI - .15, pitch + k[1])); draw(); });
  const fname = () => (PARTS[type].name + '-' + Object.values(resolve(type, raw)).map(v => +v.toFixed(1)).slice(0, 3).join('x')).replace(/[^\w.-]+/g, '-').toLowerCase() + '.stl';
  async function saveSTL() { if (!cur) return; try { const { STLExporter } = await import('three/addons/exporters/STLExporter.js'), m = new THREE.Mesh(cur.geo), data = new STLExporter().parse(m, { binary: true });
    await ctx.download(fname(), new Blob([data], { type: 'model/stl' })); ctx.toast('STL saved in millimetres, standing on the bed.'); } catch (e) { ctx.toast('STL export failed: ' + e.message, { err: true }); } }
  function place() { if (!cur) return; if (target) { const before = JSON.parse(JSON.stringify(target.userData.part)), after = { type, params: JSON.parse(JSON.stringify(raw)) }, apply = st => { const r = buildPart(st.type, st.params, ctx); if (!r) return; target.geometry.dispose(); target.geometry = r.geo; target.userData.part = JSON.parse(JSON.stringify(st)); ctx.bus.emit('changed', target); };
      apply(after); ctx.pushCmd({ undo: () => apply(before), redo: () => apply(after) }); ctx.toast('Part updated.'); }
    else { const o = makeMesh(type, raw, ctx); if (!o) return; o.userData.nid = ctx.uid(); if (ctx.uniqueName) o.name = ctx.uniqueName(o.name); const t = ctx.controls && ctx.controls.target; if (t) o.position.set(t.x, 0, t.z); ctx.finishAdd(o, {}); ctx.toast(PARTS[type].name + ' added. Select it and choose Edit part… to change its sizes.'); }
    close(); }
  const close = () => { clearTimeout(timer); ctx.closeModal(); };
  ctx.modal(h('div', { class: 'pf-dlg' }, h('h3', null, target ? 'Edit part' : 'Part Forge'), h('p', { class: 'hint' }, 'Sizes are in millimetres. Type a formula such as ', h('code', null, 'width / 4'), ' to link one size to another. Arrow keys nudge a number.'),
    h('div', { class: 'pf-wrap' }, listEl, h('div', { class: 'pf-mid' }, renderer ? cv : h('p', { class: 'pf-warn' }, 'This device cannot show a 3D preview, but the part can still be made.'), report), h('div', { class: 'pf-side' }, noteEl, form)),
    h('div', { class: 'btns' }, h('button', { type: 'button', class: 'primary', onclick: place }, target ? 'Update part' : 'Add to world'), h('button', { type: 'button', onclick: saveSTL }, 'Save STL'), h('button', { type: 'button', onclick: close }, 'Close'))));
  blueprints(); fields(); rebuild();
  const dlg = document.querySelector('#modal-card .pf-dlg'), mEl = document.getElementById('modal'), mo = new MutationObserver(() => { if (mEl && !mEl.hidden && dlg && dlg.isConnected) return; mo.disconnect(); clearTimeout(timer); mesh.geometry = new THREE.BufferGeometry(); if (renderer) { renderer.dispose(); renderer.forceContextLoss && renderer.forceContextLoss(); } });
  if (mEl) { mo.observe(mEl, { attributes: true, attributeFilter: ['hidden'] }); mo.observe(document.getElementById('modal-card'), { childList: true }); }
  return { get raw() { return raw; }, get type() { return type; }, set(k, v) { raw[k] = v; fields(); rebuild(); }, choose(k) { type = k; raw = {}; blueprints(); fields(); rebuild(); }, check: () => cur && printCheck(type, cur.geo, cur.p), place, saveSTL }; }
