// Tinkercad-style modelling: multi-select, solids and holes, Group (boolean combine) / Ungroup, Align, Flip,
// Lock, exact sizes, copy/paste, snap sizes and STL export for 3D printing.
import * as THREE from 'three';
import { h } from './ui.js';

export function initTinker(ctx) {
  const { $, bus, world, scene } = ctx;
  const solid = o => !o.userData.hole;
  const X = o => ({ p: o.position.clone(), q: o.quaternion.clone(), s: o.scale.clone() });

  /* ---------- multi-select (Shift+click) ---------- */
  const multi = new Set(), boxes = []; const tmpBox = new THREE.Box3();
  const sel = ctx.selection = () => { const p = ctx.getSelected(); return p ? [p, ...[...multi].filter(o => o !== p && o.parent === world)] : []; };
  const baseSelect = ctx.select;
  ctx.select = (o, opts = {}) => { if (!opts.keep) multi.clear(); baseSelect(o); if (o && o.userData.locked) ctx.tc.detach(); };
  ctx.toggleMulti = o => {
    if (!o) return; const p = ctx.getSelected(); if (!p) return ctx.select(o);
    if (o === p) { const n = [...multi][0]; if (n) { multi.delete(n); ctx.select(n, { keep: true }); } else ctx.select(null); return; }
    multi.has(o) ? multi.delete(o) : multi.add(o); bus.emit('select', p);
  };
  ctx.selectAll = () => { const t = ctx.things(); if (!t.length) return; multi.clear(); t.slice(1).forEach(o => multi.add(o)); ctx.select(t[0], { keep: true }); };
  bus.on('frame', () => {
    const extra = ctx.playing ? [] : sel().slice(1);
    while (boxes.length < extra.length) { const b = new THREE.Box3Helper(new THREE.Box3(), 0xffc24a); scene.add(b); boxes.push(b); }
    boxes.forEach((b, i) => { b.visible = i < extra.length; if (b.visible) { tmpBox.setFromObject(extra[i]); b.box.copy(tmpBox); } });
  });
  bus.on('removed', o => multi.delete(o));
  // dragging the gizmo moves the whole selection
  let start = null;
  ctx.tc.addEventListener('mouseDown', () => { const p = ctx.getSelected(), others = sel().slice(1); start = p && others.length ? { p: p.position.clone(), others: others.map(o => [o, o.position.clone()]) } : null; });
  ctx.tc.addEventListener('objectChange', () => { if (!start || ctx.tc.mode !== 'translate') return; const d = ctx.getSelected().position.clone().sub(start.p); start.others.forEach(([o, b]) => { o.position.copy(b).add(d); bus.emit('transform', o); }); });
  ctx.tc.addEventListener('mouseUp', () => { if (!start) return; const s = start; start = null; const after = s.others.map(([o]) => [o, o.position.clone()]); if (after[0][1].equals(s.others[0][1])) return;
    const put = list => list.forEach(([o, v]) => { o.position.copy(v); bus.emit('transform', o); bus.emit('changed', o); }); ctx.pushCmd({ undo: () => put(s.others), redo: () => put(after) }); after.forEach(([o]) => bus.emit('changed', o)); });

  /* ---------- holes ---------- */
  const solidMats = new WeakMap();
  const stripe = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); g.fillStyle = '#c9ccd2'; g.fillRect(0, 0, 64, 64); g.strokeStyle = '#8d929c'; g.lineWidth = 10; for (let i = -64; i < 128; i += 32) { g.beginPath(); g.moveTo(i, 64); g.lineTo(i + 64, 0); g.stroke(); } const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(2, 2); t.colorSpace = THREE.SRGBColorSpace; return t; })();
  const showHole = o => o.traverse(c => { if (c.isMesh && !solidMats.has(c)) { solidMats.set(c, { m: c.material, cs: c.castShadow }); c.material = new THREE.MeshStandardMaterial({ map: stripe, transparent: true, opacity: .45, roughness: .9, depthWrite: false }); c.castShadow = false; } });
  const showSolid = o => o.traverse(c => { const s = c.isMesh && solidMats.get(c); if (s) { c.material = s.m; c.castShadow = s.cs; solidMats.delete(c); } });
  const paintHole = (o, v) => { o.userData.hole = !!v; if (v) showHole(o); else showSolid(o); if (!v) delete o.userData.hole; };
  ctx.setHole = (objs, v) => { objs = objs.filter(o => !o.userData.imported || true); if (!objs.length) return; const before = objs.map(o => [o, !!o.userData.hole]);
    const apply = list => { list.forEach(([o, x]) => { paintHole(o, x); bus.emit('prop', o, 'hole'); bus.emit('changed', o); }); sync(); };
    apply(objs.map(o => [o, v])); ctx.pushCmd({ undo: () => apply(before), redo: () => apply(objs.map(o => [o, v])) }); };

  /* ---------- save / load / clone know about holes, locks and groups ---------- */
  const serBase = ctx.serializeObject, applyBase = ctx.applyObjectData, createBase = ctx.createFromData, cloneBase = ctx.cloneObject;
  ctx.serializeObject = o => { const hole = !!o.userData.hole; if (hole) showSolid(o); const d = serBase(o); if (hole) { showHole(o); d.hole = true; } if (o.userData.locked) d.locked = true; if (o.userData.combo) { d.combo = o.userData.combo; delete d.asset; } return d; };
  ctx.applyObjectData = (o, d) => { showSolid(o); applyBase(o, d); paintHole(o, !!d.hole); if (d.locked) o.userData.locked = true; else delete o.userData.locked; };
  ctx.createFromData = d => {
    if (!d.combo) return createBase(d);
    const g = new THREE.Group(); g.userData = { nid: d.nid || ctx.uid(), combo: d.combo, role: d.role || 'solid', beh: d.beh || [] }; g.name = ctx.uniqueName(d.name || 'Group');
    const fill = () => { fillCombo(g, d.combo); ctx.applyObjectData(g, { ...d, name: undefined }); };
    if (CSG) fill(); else csgReady.then(() => CSG && fill());
    ctx.finishAdd(g, { silent: true }); ctx.applyObjectData(g, { ...d, name: undefined }); return g;
  };
  ctx.cloneObject = (o, opts) => { const hole = !!o.userData.hole; if (hole) showSolid(o); const c = cloneBase(o, opts); if (hole) { showHole(o); if (c) showHole(c); } return c; };

  /* ---------- Group: union the solids, cut away the holes ---------- */
  let CSG = null; const csgReady = import('three-bvh-csg').then(m => { CSG = m; }).catch(e => ctx.log('warn', 'Shape grouping could not load: ' + e.message));
  function flip(g) { for (const k of ['position', 'normal']) { const a = g.attributes[k].array; for (let i = 0; i < a.length; i += 9) for (let j = 0; j < 3; j++) { const t = a[i + 3 + j]; a[i + 3 + j] = a[i + 6 + j]; a[i + 6 + j] = t; } } }
  function brushOf(o, ev) { // one closed brush for a whole object, in the object's parent space
    o.updateMatrixWorld(true); let acc = null;
    o.traverse(c => {
      if (!c.isMesh || !c.geometry || !c.geometry.attributes.position || c.geometry.attributes.position.count < 3) return;
      let g = c.geometry.index ? c.geometry.toNonIndexed() : c.geometry.clone();
      Object.keys(g.attributes).forEach(k => { if (k !== 'position' && k !== 'normal') g.deleteAttribute(k); }); if (!g.attributes.normal) g.computeVertexNormals(); g.clearGroups();
      g.applyMatrix4(c.matrixWorld); if (c.matrixWorld.determinant() < 0) flip(g);
      const b = new CSG.Brush(g); b.updateMatrixWorld(); acc = acc ? ev.evaluate(acc, b, CSG.ADDITION) : b;
    });
    return acc;
  }
  function partObject(d) {
    let o; if (d.combo) { o = new THREE.Group(); fillCombo(o, d.combo); } else { const def = ctx.ASSETS.find(a => a.id === d.asset); if (!def) return null; o = def.make(); }
    o.position.set(...d.pos); o.rotation.set(...d.rot); o.scale.set(...d.scale); return o;
  }
  function fillCombo(g, parts) {
    g.clear(); const ev = new CSG.Evaluator(); ev.attributes = ['position', 'normal']; ev.useGroups = false;
    let acc = null; const cut = [];
    for (const d of parts) { const o = partObject(d); if (!o) continue; const b = brushOf(o, ev); if (!b) continue; if (d.hole) cut.push(b); else acc = acc ? ev.evaluate(acc, b, CSG.ADDITION) : b; }
    for (const b of cut) if (acc) acc = ev.evaluate(acc, b, CSG.SUBTRACTION);
    const first = parts.find(p => !p.hole), col = first && first.mats && first.mats[0] && first.mats[0].c || '#b8c4d6';
    const m = new THREE.Mesh(acc ? acc.geometry : new THREE.BufferGeometry(), new THREE.MeshStandardMaterial({ color: col, roughness: .5, metalness: .05 })); m.name = 'Shape'; m.castShadow = m.receiveShadow = true; g.add(m);
  }
  const swap = (out, inn, label) => { // replace objects with others as one undo step
    const go = (rm, add) => { rm.forEach(o => ctx.removeObject(o, { silent: true })); add.forEach(o => { if (o.parent !== world) { world.add(o); bus.emit('added', o); } }); bus.emit('changed'); };
    ctx.pushCmd({ undo: () => { go(inn, out); ctx.select(out[0] || null); }, redo: () => { go(out, inn); ctx.select(inn[0] || null); } });
  };
  ctx.groupSelection = async () => {
    const objs = sel(); if (objs.length < 2) return ctx.toast('Select two or more shapes first. Hold Shift and click to add to the selection.');
    if (objs.some(o => o.userData.imported)) return ctx.toast('Imported models cannot be grouped yet. Use the built-in shapes and assets.', { err: true });
    if (!objs.some(solid)) return ctx.toast('A group needs at least one solid shape. Turn one of the holes back into a solid.');
    await csgReady; if (!CSG) return ctx.toast('Grouping is not available right now (the shape engine did not load).', { err: true });
    const box = new THREE.Box3(); objs.filter(solid).forEach(o => box.expandByObject(o)); const c = box.getCenter(new THREE.Vector3()); const origin = new THREE.Vector3(c.x, box.min.y, c.z);
    const inv = new THREE.Matrix4().makeTranslation(-origin.x, -origin.y, -origin.z), m = new THREE.Matrix4(), p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3(), e = new THREE.Euler();
    const parts = objs.map(o => { const d = ctx.serializeObject(o); o.updateMatrixWorld(true); m.multiplyMatrices(inv, o.matrixWorld).decompose(p, q, s); e.setFromQuaternion(q); d.pos = p.toArray(); d.rot = [e.x, e.y, e.z]; d.scale = s.toArray(); delete d.nid; return d; });
    const g = new THREE.Group(); g.userData = { nid: ctx.uid(), combo: parts, role: 'solid', beh: [] }; g.name = ctx.uniqueName('Group'); g.position.copy(origin);
    try { fillCombo(g, parts); } catch (err) { return ctx.toast('These shapes could not be combined: ' + err.message, { err: true }); }
    objs.forEach(o => ctx.removeObject(o, { silent: true })); ctx.finishAdd(g, { silent: true }); swap(objs, [g]); ctx.select(g);
    ctx.toast(parts.some(d => d.hole) ? 'Grouped. The holes were cut out of the solids.' : 'Grouped into one shape.');
  };
  ctx.ungroupSelection = () => {
    const g = ctx.getSelected(); if (!g || !g.userData.combo) return ctx.toast('Select a grouped shape to ungroup it.');
    g.updateMatrixWorld(true); const m = new THREE.Matrix4(), p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3(), e = new THREE.Euler();
    const made = g.userData.combo.map(d => { m.compose(new THREE.Vector3(...d.pos), new THREE.Quaternion().setFromEuler(new THREE.Euler(...d.rot)), new THREE.Vector3(...d.scale)).premultiply(g.matrixWorld).decompose(p, q, s); e.setFromQuaternion(q);
      return ctx.createFromData({ ...d, nid: ctx.uid(), pos: p.toArray(), rot: [e.x, e.y, e.z], scale: s.toArray() }); }).filter(Boolean);
    ctx.removeObject(g, { silent: true }); swap([g], made); multi.clear(); made.slice(1).forEach(o => multi.add(o)); ctx.select(made[0], { keep: true });
  };

  /* ---------- Align, Flip, Drop, Lock ---------- */
  ctx.align = (axis, mode) => {
    const objs = sel().filter(o => !o.userData.locked); if (objs.length < 2) return ctx.toast('Align needs two or more shapes. Hold Shift and click to select more.');
    const bs = objs.map(o => new THREE.Box3().setFromObject(o)), all = bs.reduce((a, b) => a.union(b), new THREE.Box3());
    const at = b => mode === 'min' ? b.min[axis] : mode === 'max' ? b.max[axis] : (b.min[axis] + b.max[axis]) / 2, t = at(all);
    const before = objs.map(o => [o, o.position.clone()]); objs.forEach((o, i) => { o.position[axis] += t - at(bs[i]); }); const after = objs.map(o => [o, o.position.clone()]);
    const put = l => l.forEach(([o, v]) => { o.position.copy(v); bus.emit('transform', o); bus.emit('changed', o); }); put(after); ctx.pushCmd({ undo: () => put(before), redo: () => put(after) });
  };
  ctx.flip = axis => { const o = ctx.getSelected(); if (!o || o.userData.locked) return ctx.toast('Select a shape to flip.'); const b = X(o), y0 = new THREE.Box3().setFromObject(o).min.y; o.scale[axis] *= -1; o.updateMatrixWorld(true); o.position.y += y0 - new THREE.Box3().setFromObject(o).min.y; bus.emit('transform', o); ctx.recordTransform(o, b); };
  ctx.dropToFloor = () => sel().forEach(o => { if (o.userData.locked) return; const b = X(o); o.position.y -= new THREE.Box3().setFromObject(o).min.y; bus.emit('transform', o); ctx.recordTransform(o, b); });
  ctx.toggleLock = () => { const o = ctx.getSelected(); if (!o) return; ctx.setProp(o, 'locked', !o.userData.locked); if (!o.userData.locked) delete o.userData.locked; ctx.select(o, { keep: true }); };
  bus.on('prop', (o, k) => { if (k === 'locked' && o === ctx.getSelected()) { if (o.userData.locked) ctx.tc.detach(); else if (!ctx.playing) ctx.tc.attach(o); sync(); } });

  /* ---------- copy / paste ---------- */
  let clip = [];
  ctx.copySel = () => { clip = sel(); if (clip.length) ctx.toast(clip.length > 1 ? clip.length + ' shapes copied' : 'Copied ' + clip[0].name, { ms: 1500 }); };
  ctx.pasteSel = () => { const made = clip.filter(o => o).map(o => ctx.cloneObject(o)).filter(Boolean); if (made.length) { multi.clear(); made.slice(1).forEach(o => multi.add(o)); ctx.select(made[0], { keep: true }); } };

  /* ---------- STL export (Z-up, as slicers expect) ---------- */
  ctx.exportSTL = async () => {
    try {
      const { STLExporter } = await import('three/addons/exporters/STLExporter.js'); const hidden = [];
      ctx.things().forEach(o => { if (o.visible && (o.userData.hole)) { o.visible = false; hidden.push(o); } });
      world.rotation.x = Math.PI / 2; world.updateMatrixWorld(true); const data = new STLExporter().parse(world, { binary: true }); world.rotation.x = 0; world.updateMatrixWorld(true); hidden.forEach(o => o.visible = true);
      await ctx.download(($('proj-name').value || 'model').replace(/[^\w\- ]+/g, '').trim() + '.stl', new Blob([data], { type: 'model/stl' })); ctx.toast('STL saved. One unit is one millimetre in most slicers, so scale it up there.');
    } catch (e) { world.rotation.x = 0; ctx.toast('STL export failed: ' + e.message, { err: true }); }
  };

  /* ---------- ribbon wiring ---------- */
  $('t-hole').onclick = () => { const s = sel(); if (!s.length) return; ctx.setHole(s, !s.every(o => o.userData.hole)); };
  $('t-group').onclick = () => ctx.groupSelection(); $('t-ungroup').onclick = () => ctx.ungroupSelection(); $('t-lock').onclick = () => ctx.toggleLock();
  $('btn-stl').onclick = () => ctx.exportSTL();
  const pops = [['t-align', 'align-pop'], ['t-flip', 'flip-pop']];
  const closePops = () => pops.forEach(([b, p]) => { $(p).hidden = true; $(b).setAttribute('aria-expanded', 'false'); });
  pops.forEach(([b, p]) => { $(b).onclick = e => { e.stopPropagation(); const open = $(p).hidden; closePops(); if (!open) return; const r = $(b).getBoundingClientRect(); Object.assign($(p).style, { left: Math.min(r.left, innerWidth - 250) + 'px', top: r.bottom + 6 + 'px' }); $(p).hidden = false; $(b).setAttribute('aria-expanded', 'true'); }; });
  document.addEventListener('click', e => { if (!e.target.closest('.pop')) closePops(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closePops(); });
  document.querySelectorAll('[data-align]').forEach(b => b.onclick = () => { const [a, m] = b.dataset.align.split(':'); ctx.align(a, m); });
  document.querySelectorAll('[data-flip]').forEach(b => b.onclick = () => { ctx.flip(b.dataset.flip); closePops(); });
  const S = ctx.settings, ss = $('t-snapsize');
  ss.onchange = () => { if (ss.value === 'off') S.snapOn = false; else { S.snapOn = true; S.snap = +ss.value; } ctx.applySettings(); };
  function sync() {
    const s = sel(), o = s[0]; $('t-hole').disabled = !o; $('t-hole').classList.toggle('on', !!o && s.every(x => x.userData.hole)); $('t-hole').querySelector('span').textContent = o && s.every(x => x.userData.hole) ? 'Solid' : 'Hole';
    $('t-group').disabled = s.length < 2; $('t-ungroup').disabled = !(o && o.userData.combo); $('t-align').disabled = s.length < 2; $('t-flip').disabled = !o; $('t-lock').disabled = !o; $('t-lock').classList.toggle('on', !!o && !!o.userData.locked);
    ss.value = S.snapOn ? String(S.snap) : 'off'; if (ss.selectedIndex < 0) ss.value = '0.5';
    if (ctx.hud && typeof ctx.hud.status === 'function') ctx.hud.status('world', s.length > 1 ? [{ k: 'GROUP', v: s.length + ' selected' }] : [], 'tinker'); else if (s.length > 1 && $('st-sel')) $('st-sel').textContent = s.length + ' selected';
  }
  bus.on('select', () => setTimeout(sync, 80)); bus.on('settings', sync); sync();

  /* ---------- exact size in the Inspector ---------- */
  const size = o => new THREE.Box3().setFromObject(o).getSize(new THREE.Vector3());
  let fields = null;
  function sizeSec() {
    const o = ctx.getSelected(), root = $('inspector'); if (!o || root.querySelector('#size-sec') || !root.querySelector('.sec')) return;
    const mk = ax => h('input', { type: 'number', step: '0.1', min: '0.01', 'aria-label': 'Size ' + ax, onchange: e => { const cur = size(o)[ax], v = Math.max(.01, +e.target.value || cur); if (!cur || o.userData.locked) return; const b = X(o), y0 = new THREE.Box3().setFromObject(o).min.y; o.scale[ax] *= v / cur; o.updateMatrixWorld(true); o.position.y += y0 - new THREE.Box3().setFromObject(o).min.y; bus.emit('transform', o); ctx.recordTransform(o, b); } });
    fields = { x: mk('x'), y: mk('y'), z: mk('z'), o };
    const sec = h('div', { class: 'sec', id: 'size-sec' }, h('h4', null, 'Size'), h('div', null, h('div', { class: 'row xyz' }, h('label', null, 'W × H × D'), fields.x, fields.y, fields.z),
      h('div', { class: 'hint' }, o.userData.combo ? 'A grouped shape. Ungroup to edit its parts.' : o.userData.hole ? 'A hole. Group it with a solid to cut that solid.' : 'Width, height and depth in grid units.')));
    root.querySelector('.sec').after(sec); fill();
  }
  function fill() { if (!fields || fields.o !== ctx.getSelected()) return; const s = size(fields.o); for (const k of 'xyz') if (document.activeElement !== fields[k]) fields[k].value = +s[k].toFixed(2); }
  new MutationObserver(() => sizeSec()).observe($('inspector'), { childList: true }); bus.on('transform', fill);

  /* ---------- shortcuts ---------- */
  window.addEventListener('keydown', e => {
    const t = e.target; if (/INPUT|TEXTAREA|SELECT/.test(t.tagName) || t.isContentEditable || t.closest?.('#blockly,.blocklyWidgetDiv,.studio,#board') || document.querySelector('.studio:not([hidden]):not(.float):not(.popped),#board:not([hidden])') || ctx.playing) return;
    const k = e.key.toLowerCase(), mod = e.ctrlKey || e.metaKey;
    if (mod && k === 'g') { e.preventDefault(); e.shiftKey ? ctx.ungroupSelection() : ctx.groupSelection(); }
    else if (mod && k === 'c') ctx.copySel(); else if (mod && k === 'v') ctx.pasteSel(); else if (mod && k === 'a') { e.preventDefault(); ctx.selectAll(); }
    else if (mod && k === 'l') { e.preventDefault(); ctx.toggleLock(); }
    else if (!mod && k === 'h') ctx.setHole(sel(), true); else if (!mod && k === 's') ctx.setHole(sel(), false);
    else if (!mod && k === 'd') ctx.dropToFloor(); else if (!mod && k === 'l') $('t-align').click();
    else if (!mod && (k === 'delete' || k === 'backspace')) [...multi].forEach(o => ctx.removeObject(o));
  }, true);
}
