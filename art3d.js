// Nexus Studio — 3D layers for the Art studio: the third kind of artwork on one canvas.
// The Art canvas already mixes paint layers (pixels) and vector shapes (always on top). A 3D layer sits in the layer stack
// like a paint layer, but it remembers how it was made: a shape or an object from the student's 3D world, the colour, the
// drawing style (Toon, Soft, Flat cut-out, or Lines only as a guide to draw over), the ink line, the light and the turn.
// Editing it re-poses and redraws it. Strokes never land on it: they go to a new layer above, so the 3D stays editable.
// Saved on the layer as d3 = { src, uuid?, name, color, own, style, ink, yaw, pitch, light, shadow, x, y, size }.
import * as THREE from 'three';
import { h } from './ui.js';
import { gfx, envMap } from './gfx.js';

const D = Math.PI / 180, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const SHAPES = [['cube', 'Cube'], ['sphere', 'Ball'], ['cyl', 'Cylinder'], ['cone', 'Cone'], ['torus', 'Ring'], ['knot', 'Knot'], ['gem', 'Gem']];
export const STYLES = [['toon', 'Toon (cel shading)'], ['soft', 'Soft light'], ['flat', 'Flat cut-out'], ['lines', 'Lines only (a guide to draw over)']];
// a near-black brush colour would make a shape you cannot read, so it starts blue instead
const readable = c => { try { const k = new THREE.Color(c); return k.r * .3 + k.g * .59 + k.b * .11 > .22 ? '#' + k.getHexString() : '#4f8cff'; } catch (e) { return '#4f8cff'; } };
export const defaultSpec = (color = '#4f8cff') => ({ src: 'cube', name: 'Cube', color: readable(color), own: false, style: 'toon', ink: 4, yaw: 35, pitch: 20, light: 45, shadow: true, x: .5, y: .5, size: .9 });

function shapeGeo(src) {
  switch (src) {
    case 'sphere': return new THREE.SphereGeometry(1, 48, 32);
    case 'cyl': return new THREE.CylinderGeometry(.8, .8, 1.8, 40);
    case 'cone': return new THREE.ConeGeometry(1, 1.9, 40);
    case 'torus': return new THREE.TorusGeometry(.85, .32, 24, 64);
    case 'knot': return new THREE.TorusKnotGeometry(.7, .24, 160, 20);
    case 'gem': return new THREE.OctahedronGeometry(1.1, 0);
    default: return new THREE.BoxGeometry(1.4, 1.4, 1.4);
  }
}
const worldObj = (ctx, uuid) => { try { return (ctx.things ? ctx.things() : []).find(o => o.uuid === uuid) || null; } catch (e) { return null; } };
export const worldList = ctx => { try { return (ctx.things ? ctx.things() : []).filter(o => { let n = 0; o.traverse(c => { if (c.isMesh) n++; }); return n > 0; }).slice(0, 60).map(o => ({ uuid: o.uuid, name: o.name || 'Object' })); } catch (e) { return []; } };

let R = null, toonRamp = null;   // one shared offscreen renderer, so editing many 3D layers does not use up WebGL contexts
function renderer() { if (R) return R; const c = document.createElement('canvas'); R = new THREE.WebGLRenderer({ canvas: c, antialias: true, alpha: true, preserveDrawingBuffer: true }); R.setClearColor(0x000000, 0); R.outputColorSpace = THREE.SRGBColorSpace; return R; }
function ramp() { if (toonRamp) return toonRamp; const d = new Uint8Array([90, 170, 255]); toonRamp = new THREE.DataTexture(d, 3, 1, THREE.RedFormat); toonRamp.minFilter = toonRamp.magFilter = THREE.NearestFilter; toonRamp.needsUpdate = true; return toonRamp; }
function matFor(style, color, map) { const o = { color, map: map || null };
  if (style === 'soft') return new THREE.MeshStandardMaterial({ ...o, roughness: .55, metalness: .05 });
  if (style === 'flat' || style === 'mask') return new THREE.MeshBasicMaterial(style === 'mask' ? { color: 0x000000 } : o);
  return new THREE.MeshToonMaterial({ ...o, gradientMap: ramp() }); }

// Build the scene for a spec. The world object is cloned and given its own materials, so the original is never touched.
function build(ctx, sp, style) {
  const scene = new THREE.Scene(), root = new THREE.Group(), made = []; scene.add(root);
  if (sp.src === 'world') { const o = worldObj(ctx, sp.uuid); if (!o) return null; const k = o.clone(true); k.position.set(0, 0, 0); k.rotation.set(0, 0, 0); k.updateMatrixWorld(true);
    k.traverse(c => { if (!c.isMesh) return; const m0 = Array.isArray(c.material) ? c.material[0] : c.material, col = !sp.own && m0 && m0.color ? m0.color.clone() : new THREE.Color(sp.color); c.material = matFor(style, col, !sp.own && m0 ? m0.map : null); made.push(c.material); c.castShadow = c.receiveShadow = false; });
    root.add(k); }
  else { const g = shapeGeo(sp.src), m = matFor(style, new THREE.Color(sp.color)); made.push(m); root.add(new THREE.Mesh(g, m)); }
  const box = new THREE.Box3().setFromObject(root), c = box.getCenter(new THREE.Vector3()); root.position.sub(c);
  const r = Math.max(.001, box.getSize(new THREE.Vector3()).length() / 2);
  const amb = new THREE.HemisphereLight(0xffffff, 0x445566, style === 'soft' ? .55 : .35), key = new THREE.DirectionalLight(0xffffff, style === 'soft' ? 2.2 : 2.6);
  key.position.set(Math.sin(sp.light * D) * 5, 4, Math.cos(sp.light * D) * 5); scene.add(amb, key);
  return { scene, root, r, made, dispose: () => { made.forEach(m => m.dispose()); if (sp.src !== 'world') root.traverse(x => x.geometry && x.geometry.dispose()); } };
}
function shoot(ctx, sp, w, hh, style) {
  const b = build(ctx, sp, style); if (!b) return null; const rr = renderer();
  // graphics tier: soft layers get the Nexus studio light and filmic tone; high draws at twice the size and shrinks, for cleaner edges
  const rich = !gfx.classic() && gfx.tier() !== 'light' && style !== 'mask', ss = rich && gfx.tier() === 'high' ? 2 : 1;
  rr.toneMapping = rich && style === 'soft' ? THREE.ACESFilmicToneMapping : THREE.NoToneMapping; if (rich && style === 'soft') { b.scene.environment = envMap(rr, 'nexus'); b.scene.environmentIntensity = .55; }
  rr.setPixelRatio(ss); rr.setSize(w, hh, false);
  const cam = new THREE.PerspectiveCamera(30, w / hh, .01, 1000), dist = b.r / Math.sin(15 * D) * 1.08, yaw = sp.yaw * D, pit = clamp(sp.pitch, -85, 85) * D;
  if (w < hh) cam.zoom = w / hh;
  cam.position.set(Math.sin(yaw) * Math.cos(pit) * dist, Math.sin(pit) * dist, Math.cos(yaw) * Math.cos(pit) * dist); cam.lookAt(0, 0, 0); cam.updateProjectionMatrix();
  rr.clear(); rr.render(b.scene, cam); const out = document.createElement('canvas'); out.width = w; out.height = hh; const og = out.getContext('2d'); og.imageSmoothingQuality = 'high'; og.drawImage(rr.domElement, 0, 0, w, hh); b.dispose(); return out;
}
// the silhouette grown by r pixels, in one colour: the ink line and the shadow are both made from it
function grow(mask, r, color) { const w = mask.width, hh = mask.height, c = document.createElement('canvas'); c.width = w; c.height = hh; const g = c.getContext('2d');
  if (r <= 0) { g.drawImage(mask, 0, 0); } else { const n = Math.max(8, Math.round(r * 4)); for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; g.drawImage(mask, Math.cos(a) * r, Math.sin(a) * r); } g.drawImage(mask, 0, 0); }
  g.globalCompositeOperation = 'source-in'; g.fillStyle = color; g.fillRect(0, 0, w, hh); return c; }

// Draw the spec into a W x H canvas (transparent where there is nothing). Returns null if a world object is gone.
export function render3d(ctx, sp, W, H) {
  let col, mask; try { mask = shoot(ctx, sp, W, H, 'mask'); if (!mask) return null; col = sp.style === 'lines' ? null : shoot(ctx, sp, W, H, sp.style); } catch (e) { return null; }
  const s = clamp(+sp.size || .6, .1, 2), out = document.createElement('canvas'); out.width = W; out.height = H; const g = out.getContext('2d'), ink = clamp(+sp.ink || 0, 0, 12) * Math.max(1, W / 1280);
  g.save(); g.translate(clamp(sp.x, -.5, 1.5) * W, clamp(sp.y, -.5, 1.5) * H); g.scale(s, s); g.translate(-W / 2, -H / 2);
  if (sp.shadow) { const sh = grow(mask, 0, 'rgba(0,0,0,.28)'); g.save(); g.filter = 'blur(' + Math.round(W / 90) + 'px)'; g.translate(W * .04, H * .62); g.scale(1, .3); g.drawImage(sh, 0, 0); g.restore(); }
  if (sp.style === 'lines') { const ln = Math.max(1.5, ink || 3); const o = grow(mask, ln, '#1d1d24'), hole = document.createElement('canvas'); hole.width = W; hole.height = H; const hg = hole.getContext('2d'); hg.drawImage(o, 0, 0); hg.globalCompositeOperation = 'destination-out'; hg.drawImage(mask, 0, 0); g.drawImage(hole, 0, 0); }
  else { if (ink > 0) g.drawImage(grow(mask, ink, '#1d1d24'), 0, 0); g.drawImage(col, 0, 0); }
  g.restore(); return out;
}

// The dialog: a live preview the student turns by dragging (or with the arrow keys), then the settings beside it.
export function d3Dialog(ctx, { W, H, spec, editing, onDone, onFlatten, bg }) {
  const sp = Object.assign(defaultSpec(), JSON.parse(JSON.stringify(spec || {}))), world = worldList(ctx);
  const PW = W >= H ? 380 : Math.round(260 * W / H), PH = Math.round(PW * H / W);
  const pv = h('canvas', { width: PW, height: PH, class: 'a3-pv', tabindex: 0, 'aria-label': '3D preview. Drag to turn the object; arrow keys turn it too.' }), pg = pv.getContext('2d');
  let raf = 0; const redraw = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => { const im = render3d(ctx, sp, PW, PH); pg.clearRect(0, 0, PW, PH); pg.fillStyle = bg || '#ffffff'; pg.fillRect(0, 0, PW, PH); if (im) pg.drawImage(im, 0, 0); else { pg.fillStyle = 'rgba(128,128,128,.5)'; pg.font = '14px system-ui'; pg.fillText('That object is no longer in your world.', 16, 28); } }); };
  let dr = null; pv.addEventListener('pointerdown', e => { dr = { x: e.clientX, y: e.clientY, yaw: sp.yaw, pitch: sp.pitch }; try { pv.setPointerCapture(e.pointerId); } catch (_) {} });
  pv.addEventListener('pointermove', e => { if (!dr) return; sp.yaw = Math.round(dr.yaw - (e.clientX - dr.x) * .6) % 360; sp.pitch = clamp(Math.round(dr.pitch + (e.clientY - dr.y) * .5), -80, 80); syncTurn(); redraw(); });
  pv.addEventListener('pointerup', () => { dr = null; });
  pv.addEventListener('keydown', e => { const k = { ArrowLeft: [-10, 0], ArrowRight: [10, 0], ArrowUp: [0, 8], ArrowDown: [0, -8] }[e.key]; if (!k) return; e.preventDefault(); sp.yaw = (sp.yaw + k[0]) % 360; sp.pitch = clamp(sp.pitch + k[1], -80, 80); syncTurn(); redraw(); });
  const sl = (label, key, min, max, step, fmt) => { const out = h('span', { class: 'st-num' }, fmt(sp[key])); const inp = h('input', { type: 'range', min, max, step, value: sp[key], 'aria-label': label, oninput: e => { sp[key] = +e.target.value; out.textContent = fmt(sp[key]); redraw(); } }); return { row: h('label', { class: 'a3-row' }, h('span', null, label), inp, out), inp, out }; };
  const yawS = sl('Turn', 'yaw', -180, 180, 1, v => v + '°'), pitS = sl('Tilt', 'pitch', -80, 80, 1, v => v + '°');
  const syncTurn = () => { yawS.inp.value = sp.yaw; yawS.out.textContent = sp.yaw + '°'; pitS.inp.value = sp.pitch; pitS.out.textContent = sp.pitch + '°'; };
  const srcSel = h('select', { 'aria-label': 'What to draw in 3D', onchange: e => { const v = e.target.value; if (v.startsWith('w:')) { sp.src = 'world'; sp.uuid = v.slice(2); sp.name = (world.find(x => x.uuid === sp.uuid) || {}).name || 'Object'; } else { sp.src = v; delete sp.uuid; sp.name = (SHAPES.find(x => x[0] === v) || [, 'Shape'])[1]; } ownRow.hidden = sp.src !== 'world'; redraw(); } },
    h('optgroup', { label: 'Shapes' }, SHAPES.map(([k, n]) => h('option', { value: k, selected: sp.src === k }, n))),
    world.length ? h('optgroup', { label: 'From my 3D world' }, world.map(o => h('option', { value: 'w:' + o.uuid, selected: sp.src === 'world' && sp.uuid === o.uuid }, o.name))) : null);
  const ownRow = h('label', { class: 'a3-row a3-chk', hidden: sp.src !== 'world' }, h('input', { type: 'checkbox', checked: !!sp.own, onchange: e => { sp.own = e.target.checked; redraw(); } }), h('span', null, 'Use one colour instead of its own'));
  const styleSel = h('select', { 'aria-label': 'Drawing style', onchange: e => { sp.style = e.target.value; redraw(); } }, STYLES.map(([k, n]) => h('option', { value: k, selected: sp.style === k }, n)));
  const colIn = h('input', { type: 'color', value: sp.color, 'aria-label': 'Colour', oninput: e => { sp.color = e.target.value; redraw(); } });
  const done = () => { cancelAnimationFrame(raf); const out = render3d(ctx, sp, W, H); if (!out) { ctx.toast('That object is no longer in your 3D world. Pick another one.'); return; } ctx.closeModal(); onDone(out, JSON.parse(JSON.stringify(sp))); };
  ctx.modal(h('div', { class: 'a3-dlg' }, h('h3', null, editing ? 'Edit 3D layer' : 'New 3D layer'),
    h('p', { class: 'hint' }, 'A 3D shape or one of your world’s objects, drawn as artwork. Drag the preview to turn it. It stays editable: paint goes on a layer above it.'),
    h('div', { class: 'a3-body' }, pv, h('div', { class: 'a3-side' },
      h('label', { class: 'a3-row' }, h('span', null, 'Object'), srcSel), ownRow,
      h('label', { class: 'a3-row' }, h('span', null, 'Style'), styleSel),
      h('label', { class: 'a3-row' }, h('span', null, 'Colour'), colIn),
      yawS.row, pitS.row, sl('Light from', 'light', -180, 180, 1, v => v + '°').row, sl('Ink line', 'ink', 0, 12, 1, v => v ? v + ' px' : 'none').row,
      sl('Size', 'size', .1, 1.6, .01, v => Math.round(v * 100) + '%').row, sl('Across', 'x', 0, 1, .01, v => Math.round(v * 100) + '%').row, sl('Up / down', 'y', 0, 1, .01, v => Math.round(v * 100) + '%').row,
      h('label', { class: 'a3-row a3-chk' }, h('input', { type: 'checkbox', checked: !!sp.shadow, onchange: e => { sp.shadow = e.target.checked; redraw(); } }), h('span', null, 'Shadow on the ground')))),
    h('div', { class: 'btns mp-foot' }, editing && onFlatten ? h('button', { title: 'Keep the picture as it is and paint on it directly. It can no longer be turned.', onclick: () => { ctx.closeModal(); onFlatten(); } }, 'Turn into pixels') : null,
      h('button', { onclick: () => { cancelAnimationFrame(raf); ctx.closeModal(); } }, 'Cancel'), h('button', { class: 'primary', onclick: done }, editing ? 'Update layer' : 'Add 3D layer'))), { label: editing ? 'Edit 3D layer' : 'New 3D layer' });
  redraw(); setTimeout(() => pv.focus(), 50);
}
