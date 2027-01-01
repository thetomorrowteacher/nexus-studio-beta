// Panels: asset library, materials, outliner, inspector, animate, world, code editors, story editor, help.
import * as THREE from 'three';
import { ASSETS, CATEGORIES, MATERIAL_PRESETS, procTexture } from './assets.js';
import { initBlocks } from './blocks.js';
import { openLab, applyGraph } from './matnodes.js';
import { icon } from './chrome.js';
import { initHud } from './hud.js';

// replaceChildren and append turn null into the text "null"; many callers pass `cond ? node : null`, so drop empty values here once.
for (const m of ['replaceChildren', 'append']) { const base = Element.prototype[m]; Element.prototype[m] = function (...a) { return base.apply(this, a.filter(x => x != null && x !== false)); }; }
export const h = (tag, props, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (k === 'class') e.className = v; else if (k === 'style') e.style.cssText = v; else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (['value', 'checked', 'disabled', 'selected', 'textContent', 'innerHTML'].includes(k)) e[k] = v; else if (v !== false && v != null) e.setAttribute(k, v === true ? '' : v);
  }
  kids.flat(9).forEach(c => c != null && c !== false && e.append(c.nodeType ? c : document.createTextNode(c))); return e;
};
const HEX = c => '#' + new THREE.Color(c).getHexString();
const deg = r => +(r * 180 / Math.PI).toFixed(2), rad = d => d * Math.PI / 180;

export function buildUI(ctx) {
  const { $, bus } = ctx;
  initHud(ctx);   // ctx.hud and ctx.shortcuts exist before any studio is built
  bus.on('select', () => { ctx.matTarget = -1; });

  /* ---------- tabs ---------- */
  document.querySelectorAll('.tabs').forEach(nav => nav.addEventListener('click', e => {
    const b = e.target.closest('button[data-tab]'); if (!b) return; const root = nav.parentElement;
    nav.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); root.querySelectorAll(':scope > .pane').forEach(p => p.classList.toggle('on', p.dataset.pane === b.dataset.tab));
    if (b.dataset.tab === 'blocks') setTimeout(() => window.Blockly && ctx.ws && Blockly.svgResize(ctx.ws), 20);
    if (b.dataset.tab === 'console') $('log-count').textContent = '';
    bus.emit('tab', b.dataset.tab);
  }));
  const gotoTab = (group, tab) => document.querySelector(`.tabs[data-group="${group}"] button[data-tab="${tab}"]`).click();
  ctx.gotoTab = gotoTab;

  /* ---------- splitter ---------- */
  { let drag = false; const sp = $('splitter');
    sp.addEventListener('pointerdown', e => { drag = true; sp.setPointerCapture(e.pointerId); });
    sp.addEventListener('pointermove', e => { if (!drag) return; const r = $('center').getBoundingClientRect(); const hgt = Math.max(90, Math.min(r.height - 160, r.bottom - e.clientY)); document.documentElement.style.setProperty('--bh', hgt + 'px'); });
    sp.addEventListener('pointerup', () => { drag = false; window.Blockly && ctx.ws && Blockly.svgResize(ctx.ws); }); }

  /* ================= ASSET LIBRARY ================= */
  const thumbs = new Map(); let thumbQ = [];
  const tr = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); tr.setSize(128, 128); tr.setPixelRatio(1); tr.toneMapping = THREE.ACESFilmicToneMapping;
  const ts = new THREE.Scene(); ts.add(new THREE.HemisphereLight(0xdfeaff, 0x203050, 1.6)); const tl = new THREE.DirectionalLight(0xffffff, 2.4); tl.position.set(3, 5, 4); ts.add(tl);
  { const e = new THREE.PMREMGenerator(tr); import('three/addons/environments/RoomEnvironment.js').then(m => { ts.environment = e.fromScene(new m.RoomEnvironment(), .04).texture; ts.environmentIntensity = .5; }); }
  const tcam = new THREE.PerspectiveCamera(35, 1, .1, 200);
  function thumb(def) {
    if (thumbs.has(def.id)) return thumbs.get(def.id);
    const o = def.make(); const rm = []; o.traverse(c => c.isLight && rm.push(c)); rm.forEach(c => c.parent.remove(c)); ts.add(o);
    const b = new THREE.Box3().setFromObject(o), c = b.getCenter(new THREE.Vector3()), r = b.getSize(new THREE.Vector3()).length() || 1;
    tcam.position.copy(c).add(new THREE.Vector3(.9, .65, 1.2).normalize().multiplyScalar(r * 1.35)); tcam.lookAt(c); tr.render(ts, tcam);
    const url = tr.domElement.toDataURL('image/png'); ts.remove(o); thumbs.set(def.id, url); return url;
  }
  let catSel = 'All', q = '';
  function drawAssets() {
    const g = $('asset-grid'); g.innerHTML = '';
    ASSETS.filter(a => !a.hidden && (catSel === 'All' || a.cat === catSel) && (!q || a.name.toLowerCase().includes(q))).forEach(a => {
      const img = h('img', { alt: '', width: 64, height: 64 }); if (thumbs.has(a.id)) img.src = thumbs.get(a.id); else thumbQ.push([a, img]);
      g.append(h('div', { class: 'asset', role: 'button', draggable: 'true', title: `${a.name} — click to add, or drag into the world`, tabindex: 0,
        onclick: () => ctx.addAsset(a.id), onkeydown: e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); ctx.addAsset(a.id); } },
        ondragstart: e => { e.dataTransfer.setData('text/nexus-asset', a.id); e.dataTransfer.effectAllowed = 'copy'; } }, img, a.name));
    });
    pump();
  }
  let pumping = false;
  function pump() { if (pumping) return; pumping = true; const step = () => { const t = performance.now(); while (thumbQ.length && performance.now() - t < 12) { const [a, img] = thumbQ.shift(); try { img.src = thumb(a); } catch (e) { /* skip */ } } if (thumbQ.length) setTimeout(step, 0); else pumping = false; }; setTimeout(step, 30); }
  $('asset-cats').append(...['All', ...CATEGORIES].map(c => h('button', { class: c === 'All' ? 'on' : '', onclick: e => { catSel = c; [...$('asset-cats').children].forEach(b => b.classList.toggle('on', b === e.target)); drawAssets(); } }, c)));
  $('asset-search').oninput = e => { q = e.target.value.trim().toLowerCase(); drawAssets(); };
  drawAssets();

  /* ================= MATERIAL HELPERS ================= */
  const stdify = o => {
    let ch = false;
    o.traverse(c => { if (!c.isMesh) return; const conv = m => { if (!(m.isMeshPhongMaterial || m.isMeshLambertMaterial || m.isMeshToonMaterial)) return m; ch = true;
      const n = new THREE.MeshStandardMaterial({ color: m.color.clone(), map: m.map, opacity: m.opacity, transparent: m.transparent, side: m.side, emissive: m.emissive.clone(), emissiveMap: m.emissiveMap, normalMap: m.normalMap, vertexColors: m.vertexColors, alphaTest: m.alphaTest, metalness: .1, roughness: .6, wireframe: m.wireframe }); n.name = m.name; n.userData = m.userData; return n; };
      c.material = Array.isArray(c.material) ? c.material.map(conv) : conv(c.material); });
    return ch;
  };
  const snap = m => ({ c: m.color?.getHex(), e: m.emissive?.getHex(), ei: m.emissiveIntensity, m: m.metalness, r: m.roughness, o: m.opacity, tr: m.transparent, w: m.wireframe, s: m.side, map: m.map, meta: JSON.stringify(m.userData || {}) });
  const restore = (m, s) => { if (s.c !== undefined && m.color) m.color.setHex(s.c); if (s.e !== undefined && m.emissive) m.emissive.setHex(s.e); if (s.ei !== undefined) m.emissiveIntensity = s.ei; if (s.m !== undefined) m.metalness = s.m; if (s.r !== undefined) m.roughness = s.r;
    m.opacity = s.o; m.transparent = s.tr; m.wireframe = s.w; m.side = s.s; m.map = s.map; m.userData = JSON.parse(s.meta); if (m.userData.mg || m._mgMaps) applyGraph(m); m.needsUpdate = true; };
  const sameSnap = (a, b) => JSON.stringify(a, (k, v) => k === 'map' ? !!v : v) === JSON.stringify(b, (k, v) => k === 'map' ? !!v : v) && a.map === b.map;
  function commitMats(o, mats, before, label) {
    const after = mats.map(snap); if (before.every((b, i) => sameSnap(b, after[i]))) return;
    ctx.pushCmd({ undo: () => { mats.forEach((m, i) => restore(m, before[i])); bus.emit('changed', o); bus.emit('mats', o); }, redo: () => { mats.forEach((m, i) => restore(m, after[i])); bus.emit('changed', o); bus.emit('mats', o); } });
    bus.emit('changed', o);
  }
  function applyPreset(o, p, target) {
    if (stdify(o)) bus.emit('mats', o); const all = ctx.matsOf(o); const mats = target == null || target < 0 ? all : [all[target]].filter(Boolean); const before = mats.map(snap);
    mats.forEach(m => {
      if (m.color) m.color.set(p.color); if (m.emissive) { m.emissive.set(p.emissive || '#000000'); m.emissiveIntensity = p.ei ?? 1; }
      if ('metalness' in m) { m.metalness = p.metalness ?? .1; m.roughness = p.roughness ?? .5; } m.opacity = p.opacity ?? 1; m.transparent = (p.opacity ?? 1) < 1; m.side = p.double ? THREE.DoubleSide : THREE.FrontSide; m.wireframe = false;
      m.userData = { preset: p.name }; if (m.map && m.map.userData?.proc) m.map = null;
      if (p.tex) { const t = procTexture(p.tex, '#8899aa', p.emissive || '#25e4ff'); t.repeat.set(p.rep || 1, p.rep || 1); m.map = t; m.userData = { preset: p.name, proc: p.tex, rep: p.rep || 1 }; }
      m.needsUpdate = true;
    });
    commitMats(o, mats, before); bus.emit('mats', o);
  }
  ctx.matTarget = -1;
  const presetDot = p => `radial-gradient(circle at 35% 30%, ${p.emissive && p.ei > 1 ? '#fff' : '#ffffff55'}, ${p.color} 55%, #0008)`;
  $('mat-grid').append(...MATERIAL_PRESETS.map(p => h('button', { class: 'mat', onclick: () => { const o = ctx.getSelected(); if (!o) return ctx.toast('Select an object first, then pick a material.'); applyPreset(o, p, ctx.matTarget); } },
    h('i', { style: `background:${presetDot(p)};${p.opacity < 1 ? 'opacity:.7;' : ''}${p.emissive && p.ei > 1 ? `box-shadow:0 0 10px ${p.color}` : ''}` }), p.name)));

  /* ================= OUTLINER ================= */
  const ROLE_ICON = { player: 'person', collectible: 'star', hazard: 'warn', goal: 'flag', trigger: 'target', solid: 'cube', ground: 'grid' };
  function drawOutliner() {
    const el = $('outliner'); el.innerHTML = ''; const f = $('out-search').value.trim().toLowerCase(); const sel = ctx.getSelected(); const list = ctx.things().filter(o => !f || o.name.toLowerCase().includes(f));
    if (!list.length) el.append(h('div', { class: 'empty' }, f ? 'No matches' : 'The world is empty.', h('br'), 'Add things from the Assets tab.'));
    list.forEach(o => el.append(h('div', { class: 'orow' + (o === sel ? ' sel' : ''), onclick: () => ctx.select(o), ondblclick: () => ctx.focus(o) },
      h('span', { title: o.name, class: 'out-name' }, icon(ROLE_ICON[o.userData.role] || 'cube'), o.name), o.userData.imported ? h('em', { class: 'tag' }, 'imported') : null,
      h('button', { title: 'Show / hide', 'aria-label': 'toggle visibility', onclick: e => { e.stopPropagation(); o.visible = !o.visible; bus.emit('changed', o); drawOutliner(); } }, o.visible ? '👁' : '🚫'))));
  }
  $('out-search').oninput = drawOutliner;
  ['added', 'removed', 'select', 'prop', 'project-loaded'].forEach(e => bus.on(e, drawOutliner));

  /* ================= INSPECTOR ================= */
  const ROLES = [['none', 'None (decoration)'], ['solid', 'Solid — blocks the player'], ['ground', 'Ground — walkable'], ['collectible', 'Collectible — +1 score'], ['hazard', 'Hazard — sends player back'], ['goal', 'Goal — wins the game'], ['trigger', 'Trigger — fires touch events'], ['player', 'Player start']];
  const BEH_PARAMS = { spin: [['speed', 0, 8, .1, 1]], float: [['amp', 0, 2, .01, .2], ['speed', .1, 5, .1, 1]], pulse: [['amp', 0, .5, .01, .08], ['speed', .1, 6, .1, 2]], sway: [['amp', 0, 1, .01, .1], ['speed', .1, 5, .1, 1]],
    orbit: [['radius', .2, 12, .1, 2], ['speed', .1, 5, .1, 1]], patrol: [['dist', 1, 24, .5, 4], ['speed', .1, 6, .1, 1]], rotors: [['speed', 0, 20, .1, 3]], idle: [], walk: [], wave: [], dance: [] };
  ctx.BEH_PARAMS = BEH_PARAMS;
  let liveFns = [];
  const row = (label, ...kids) => h('div', { class: 'row' }, h('label', null, label), ...kids);
  const sec = (title, body, right) => h('div', { class: 'sec' }, h('h4', null, title, right || ''), h('div', null, ...body));
  function num(get, set, step = .1) {
    const i = h('input', { type: 'number', step, 'aria-label': 'value' }); const upd = () => { if (document.activeElement !== i) i.value = +get().toFixed(3); }; upd(); liveFns.push(upd);
    i.onchange = () => { const v = parseFloat(i.value); if (!isNaN(v)) set(v); }; return i;
  }
  function renderInspector() {
    const o = ctx.getSelected(), root = $('inspector'); root.innerHTML = ''; liveFns = [];
    if (!o) { root.append(h('div', { class: 'empty' }, 'Nothing selected.', h('br'), 'Click an object in the world, or pick one from the Scene tab.', h('br'), h('br'), 'Add things from the Assets tab — drag them into the viewport.')); return; }
    const def = ASSETS.find(a => a.id === o.userData.assetId);
    // header
    root.append(sec('Object', [
      row('Name', h('input', { type: 'text', value: o.name, onchange: e => { const n = ctx.uniqueName(e.target.value.trim() || o.name, o); e.target.value = n; ctx.setProp(o, 'name', n); } })),
      row('Visible', h('input', { type: 'checkbox', checked: o.visible, onchange: e => { o.visible = e.target.checked; bus.emit('changed', o); drawOutliner(); } })),
      h('div', { class: 'btns' }, h('button', { onclick: () => ctx.duplicate() }, 'Duplicate'), h('button', { onclick: () => ctx.focus(o) }, 'Focus'), h('button', { class: 'danger', onclick: () => ctx.deleteSelected() }, 'Delete')),
    ]));
    root.append(prefabSection(o));
    // transform
    const T = [h('div', { class: 'row xyz' }, h('label', null, 'Position'), ...['x', 'y', 'z'].map(a => num(() => o.position[a], v => { const b = X(o); o.position[a] = v; ctx.recordTransform(o, b); }))),
      h('div', { class: 'row xyz' }, h('label', null, 'Rotation°'), ...['x', 'y', 'z'].map(a => num(() => deg(o.rotation[a]), v => { const b = X(o); o.rotation[a] = rad(v); ctx.recordTransform(o, b); }, 5)))];
    const sc = a => num(() => o.scale[a], v => { const b = X(o); if (uni.checked) o.scale.setScalar(v); else o.scale[a] = v; ctx.recordTransform(o, b); });
    const uni = h('input', { type: 'checkbox', checked: true, title: 'Scale all axes together' });
    T.push(h('div', { class: 'row xyz' }, h('label', null, 'Scale'), sc('x'), sc('y'), sc('z')), row('Uniform', uni));
    T.push(h('div', { class: 'btns' },
      h('button', { onclick: () => { const b = X(o); const bx = new THREE.Box3().setFromObject(o); o.position.y -= bx.min.y; ctx.recordTransform(o, b); } }, 'Drop to floor'),
      h('button', { title: 'Many CAD / STL files are Z-up', onclick: () => { const b = X(o); o.rotation.x -= Math.PI / 2; ctx.recordTransform(o, b); } }, '⟲ Z-up → Y-up'),
      h('button', { onclick: () => { const b = X(o); o.rotation.set(0, 0, 0); ctx.recordTransform(o, b); } }, 'Reset rotation')));
    root.append(sec('Transform', T));
    // game
    const G = [row('Role', h('select', { onchange: e => ctx.setProp(o, 'role', e.target.value) }, ROLES.map(([v, l]) => h('option', { value: v, selected: v === o.userData.role }, l))))];
    if (def && def.textTarget) G.push(row('Screen text', h('textarea', { rows: 2, style: 'flex:1;resize:vertical', value: o.userData.text || '', onchange: e => { ctx.setProp(o, 'text', e.target.value); ctx.applyText(o); } })));
    root.append(sec('Game', G));
    // behaviours
    const beh = o.userData.beh || []; const B = [];
    const LBL = k => (ctx.BEH_LABELS && ctx.BEH_LABELS[k]) || k;
    beh.forEach((b, i) => B.push(h('div', { class: 'beh' }, row(LBL(b.type), h('button', { 'aria-label': 'Remove behaviour', style: 'margin-left:auto;padding:0 7px', onclick: () => { ctx.setProp(o, 'beh', beh.filter((_, j) => j !== i)); renderInspector(); renderAnimate(); } }, icon('close'))),
      ...(BEH_PARAMS[b.type] || []).map(([k, mn, mx, st, d]) => { const r = h('input', { type: 'range', min: mn, max: mx, step: st, value: b[k] ?? d }); const val = h('span', { style: 'width:34px;text-align:right;color:var(--dim)' }, (b[k] ?? d));
        r.oninput = () => { b[k] = +r.value; val.textContent = r.value; }; r.onchange = () => { const nb = JSON.parse(JSON.stringify(beh)); nb[i][k] = +r.value; ctx.setProp(o, 'beh', nb); };
        r.setAttribute('aria-label', LBL(k)); return row(LBL(k), r, val); }),
      ...(ctx.BEH_OPTS && ctx.BEH_OPTS[b.type] || []).map(([k, label, kind, d]) => { const put = val => { const nb = JSON.parse(JSON.stringify(beh)); nb[i][k] = val; ctx.setProp(o, 'beh', nb); }, cur = b[k] ?? d;
        const el = kind === 'check' ? h('input', { type: 'checkbox', checked: cur !== false, 'aria-label': label, onchange: e => put(e.target.checked) }) : kind === 'text' ? h('input', { type: 'text', value: cur || '', maxlength: 60, 'aria-label': label, style: 'flex:1;min-width:0', onchange: e => put(e.target.value.trim()) }) : h('select', { 'aria-label': label, onchange: e => put(e.target.value) }, kind.map(([val, txt]) => h('option', { value: val, selected: cur === val }, txt)));
        return row(label, el); }),
      b.type === 'patrol' ? row('axis', h('select', { onchange: e => { const nb = JSON.parse(JSON.stringify(beh)); nb[i].axis = e.target.value; ctx.setProp(o, 'beh', nb); } }, ['x', 'z'].map(a => h('option', { value: a, selected: (b.axis || 'x') === a }, a)))) : null)));
    if (!beh.length) B.push(h('div', { class: 'hint' }, 'No behaviours. Add some in the Animate tab — they run when you press Run.'));
    root.append(sec('Behaviours', B));
    if (ctx.typedRules) root.append(sec('Type a rule', [ctx.typedRules.box('inspector', () => o.name), h('div', { class: 'hint' }, 'Say what ' + o.name + ' should do. Claude suggests blocks; you check them and press Add.')]));
    // light
    const L = ctx.lightOf(o);
    if (L) root.append(sec('Light', [row('Colour', h('input', { type: 'color', value: HEX(L.color), oninput: e => { L.color.set(e.target.value); }, onchange: () => bus.emit('changed', o) })),
      row('Intensity', h('input', { type: 'range', min: 0, max: 80, step: .5, value: L.intensity, oninput: e => { L.intensity = +e.target.value; }, onchange: () => bus.emit('changed', o) })),
      L.distance !== undefined ? row('Reach', h('input', { type: 'range', min: 1, max: 60, step: 1, value: L.distance || 10, oninput: e => { L.distance = +e.target.value; }, onchange: () => bus.emit('changed', o) })) : null]));
    // materials
    root.append(materialSection(o));
    // info
    let tris = 0; o.traverse(c => { if (c.isMesh) tris += (c.geometry.index ? c.geometry.index.count : c.geometry.attributes.position.count) / 3; });
    root.append(h('div', { class: 'hint', style: 'padding:0 4px 12px' }, `${Math.round(tris).toLocaleString()} triangles` + (o.userData.imported ? ` · from ${o.userData.file}` : '')));
  }
  const X = o => ({ p: o.position.clone(), q: o.quaternion.clone(), s: o.scale.clone() });
  /* Prefabs (Unity prefabs / Godot scenes): save an object as a reusable part, place copies, then change one and push the
     change to every copy. Each copy keeps its own place and turn. Stored in plus.data.prefabs; each copy carries
     userData.prefab, which Duplicate keeps, so duplicates of a copy are copies too. */
  const prefabs = () => { const d = ctx.plus && ctx.plus.data; if (!d) return []; if (!Array.isArray(d.prefabs)) d.prefabs = []; return d.prefabs; };
  const copiesOf = id => ctx.things().filter(c => c.userData.prefab === id);
  const pfData = o => { const d = ctx.serializeObject(o); delete d.nid; delete d.pos; delete d.rot; delete d.name; return d; };
  function placePrefab(pf, near) { const live = copiesOf(pf.id)[0], at = near ? near.position.toArray() : null; if (at) at[0] += 1.5;
    let c = null; if (live) c = ctx.cloneObject(live, { name: pf.name, pos: at || undefined });
    else if (pf.d.asset) { c = ctx.addAsset(pf.d.asset, { name: pf.name, pos: at || undefined }); if (c) ctx.applyObjectData(c, { ...pf.d, name: undefined }); }
    if (!c) return ctx.toast('This prefab came from an imported model that is no longer in the scene. Import it again to place copies.');
    c.userData.prefab = pf.id; ctx.select(c); bus.emit('changed', c); return c; }
  function pushPrefab(o) { const pf = prefabs().find(p => p.id === o.userData.prefab); if (!pf) return; const d = pfData(o), others = copiesOf(pf.id).filter(c => c !== o);
    const before = others.map(c => ({ c, d: ctx.serializeObject(c) })), was = pf.d; const apply = c => ctx.applyObjectData(c, { ...d, name: undefined, pos: c.position.toArray(), rot: [c.rotation.x, c.rotation.y, c.rotation.z] });
    pf.d = d; others.forEach(apply); ctx.pushCmd({ undo: () => { pf.d = was; before.forEach(b => ctx.applyObjectData(b.c, { ...b.d, name: undefined })); bus.emit('changed'); }, redo: () => { pf.d = d; others.forEach(apply); bus.emit('changed'); } });
    bus.emit('changed'); ctx.toast(others.length ? 'Updated ' + others.length + ' cop' + (others.length === 1 ? 'y' : 'ies') + ' of ' + pf.name + '. Each one kept its place and turn.' : 'Saved the prefab. Place copies and they will match.'); renderInspector(); }
  function prefabSection(o) { const list = prefabs(), mine = list.find(p => p.id === o.userData.prefab), B = [];
    if (mine) { const n = copiesOf(mine.id).length;
      B.push(h('div', { class: 'hint' }, 'A copy of the prefab "' + mine.name + '" (' + n + ' in the scene). Change this one, then press Apply to all copies.'),
        h('div', { class: 'btns' }, h('button', { class: 'primary', onclick: () => pushPrefab(o), title: 'Copy this object\'s look, size, role and behaviours to every copy' }, 'Apply to all copies'),
          h('button', { onclick: () => placePrefab(mine, o) }, 'Place a copy'), h('button', { onclick: () => { ctx.setProp(o, 'prefab', null); renderInspector(); }, title: 'This object stops following the prefab' }, 'Unlink')));
    } else B.push(h('div', { class: 'btns' }, h('button', { onclick: () => { if (list.length >= 40) return ctx.toast('A project can keep 40 prefabs. Delete one first.'); const pf = { id: 'pf' + Math.random().toString(36).slice(2, 8), name: String(o.name).replace(/\s*\d+$/, '').slice(0, 30) || 'Prefab', d: pfData(o) }; list.push(pf); o.userData.prefab = pf.id; bus.emit('changed', o); ctx.toast('Saved "' + pf.name + '" as a prefab. Place copies from here; change any copy and apply it to all.'); renderInspector(); }, title: 'Make this a reusable part' }, 'Save as prefab')));
    if (list.length) { const pick = h('select', { 'aria-label': 'Prefab to place' }, list.map(p => h('option', { value: p.id }, p.name + ' (' + copiesOf(p.id).length + ')')));
      B.push(row('Place', pick, h('button', { onclick: () => { const pf = list.find(p => p.id === pick.value); if (pf) placePrefab(pf, o); } }, 'Add'), h('button', { 'aria-label': 'Delete this prefab (copies stay, unlinked)', title: 'Delete this prefab. Copies stay in the scene, unlinked.', onclick: () => { const i = list.findIndex(p => p.id === pick.value); if (i < 0) return; const id = list[i].id; list.splice(i, 1); copiesOf(id).forEach(c => delete c.userData.prefab); bus.emit('changed'); renderInspector(); } }, icon('close')))); }
    return sec('Prefab', B); }
  ctx.prefabs = { list: prefabs, place: id => { const pf = prefabs().find(p => p.id === id); return pf ? placePrefab(pf) : null; }, push: pushPrefab };
  function materialSection(o) {
    const mats = ctx.matsOf(o); if (ctx.matTarget >= mats.length) ctx.matTarget = -1;
    const names = mats.map((m, i) => { const ms = []; o.traverse(c => c.isMesh && [].concat(c.material).includes(m) && ms.push(c.name)); return `${i + 1}. ${m.name || ms[0] || 'material'}`; });
    const tgt = ctx.matTarget; const tm = tgt < 0 ? mats : [mats[tgt]];
    const first = tm[0]; const body = [];
    body.push(row('Part', h('select', { onchange: e => { ctx.matTarget = +e.target.value; renderInspector(); } }, h('option', { value: -1, selected: tgt < 0 }, `All parts (${mats.length})`), names.map((n, i) => h('option', { value: i, selected: i === tgt }, n)))));
    if (!first) { body.push(h('div', { class: 'hint' }, 'This object has no materials.')); return sec('Material', body); }
    const mk = (apply) => { let ses = null; return { input: () => { if (!ses) { stdify(o); ses = tm.map(snap); } apply(); }, change: () => { if (ses) { commitMats(o, tm, ses); ses = null; } } }; };
    const colorRow = (label, key, getter) => { const c = mk(() => tm.forEach(m => { m[key]?.set(i.value); if (key === 'emissive' && m.emissiveIntensity === 0) m.emissiveIntensity = 1; })); const i = h('input', { type: 'color', value: HEX(getter(first) || '#000000'), oninput: c.input, onchange: c.change }); return row(label, i); };
    body.push(colorRow('Colour', 'color', m => m.color));
    body.push(h('div', { class: 'swatches' }, ['#e9eff7', '#8c98a8', '#1a2130', '#25e4ff', '#ff3df0', '#ffb22e', '#39ff88', '#ff4455', '#3b7bff', '#9b5cff', '#ffcc33', '#ffffff'].map(c => h('b', { style: `background:${c}`, title: c, onclick: () => { stdify(o); const b = tm.map(snap); tm.forEach(m => m.color?.set(c)); commitMats(o, tm, b); renderInspector(); } }))));
    const slider = (label, key, mn, mx, st, get, set) => { const c = mk(() => tm.forEach(m => set(m, +r.value))); const r = h('input', { type: 'range', min: mn, max: mx, step: st, value: get(first) ?? 0, oninput: e => { c.input(); v.textContent = (+e.target.value).toFixed(2); }, onchange: c.change }); const v = h('span', { style: 'width:34px;text-align:right;color:var(--dim)' }, (+(get(first) ?? 0)).toFixed(2)); return row(label, r, v); };
    if (first.emissive) { body.push(colorRow('Glow colour', 'emissive', m => m.emissive)); body.push(slider('Glow', 'ei', 0, 6, .1, m => m.emissiveIntensity, (m, v) => { m.emissiveIntensity = v; })); }
    if ('metalness' in first) { body.push(slider('Metalness', 'm', 0, 1, .01, m => m.metalness, (m, v) => { m.metalness = v; })); body.push(slider('Roughness', 'r', 0, 1, .01, m => m.roughness, (m, v) => { m.roughness = v; })); }
    body.push(slider('Opacity', 'o', 0, 1, .01, m => m.opacity, (m, v) => { m.opacity = v; m.transparent = v < 1; m.needsUpdate = true; }));
    body.push(h('div', { class: 'row' }, h('label', null, 'Options'), h('label', { style: 'width:auto;display:flex;gap:4px;align-items:center' }, h('input', { type: 'checkbox', checked: first.wireframe, onchange: e => { const b = tm.map(snap); tm.forEach(m => m.wireframe = e.target.checked); commitMats(o, tm, b); } }), 'wireframe'),
      h('label', { style: 'width:auto;display:flex;gap:4px;align-items:center' }, h('input', { type: 'checkbox', checked: first.side === THREE.DoubleSide, onchange: e => { const b = tm.map(snap); tm.forEach(m => { m.side = e.target.checked ? THREE.DoubleSide : THREE.FrontSide; m.needsUpdate = true; }); commitMats(o, tm, b); } }), '2-sided')));
    const file = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: e => { const f = e.target.files[0]; if (!f) return; stdify(o); const url = URL.createObjectURL(f);
      new THREE.TextureLoader().load(url, t => { t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; const b = tm.map(snap); tm.forEach(m => { m.map = t; m.userData = { ...m.userData, preset: 'custom texture' }; delete m.userData.proc; m.needsUpdate = true; }); commitMats(o, tm, b); renderInspector(); }); } });
    body.push(h('div', { class: 'btns' }, h('button', { onclick: () => file.click() }, 'Texture…'), file,
      h('button', { onclick: () => { const b = tm.map(snap); tm.forEach(m => { m.map = null; if (m.userData) delete m.userData.proc; m.needsUpdate = true; }); commitMats(o, tm, b); } }, 'Clear texture'),
      h('button', { onclick: () => ctx.gotoTab('left', 'materials') }, '✦ Presets'),
      h('button', { title: 'Grow your own textures by wiring pattern nodes together', onclick: () => { stdify(o); const b = tm.map(snap); openLab(ctx, { mats: tm, onChange: () => bus.emit('mats', o), onDone: () => { commitMats(o, tm, b); renderInspector(); } }); } }, (first.userData && first.userData.mg ? '⬡ Material Lab ✓' : '⬡ Material Lab…')),
      o.userData.part && ctx.parts ? h('button', { title: 'Change this part\'s sizes', onclick: () => ctx.parts.open(o) }, '⚙ Edit part…') : null,
      o.userData.kit && ctx.kitbash ? h('button', { title: 'Keep building this kit model', onclick: () => ctx.kitbash.open(o) }, '🧩 Edit kit…') : null,
      ctx.paint3d ? h('button', { title: 'Brush paint, glow and stickers straight onto this object in the 3D view', onclick: () => ctx.paint3d.start(o) }, mats.some(m => m.userData && m.userData.paint) ? '🖌 Paint on model ✓' : '🖌 Paint on model') : null));
    return sec('Material', body);
  }
  ['select', 'prop', 'mats', 'added'].forEach(e => bus.on(e, () => renderInspector()));
  bus.on('transform', () => liveFns.forEach(f => f()));
  bus.on('removed', () => renderInspector());
  bus.on('project-loaded', () => { renderInspector(); renderWorld(); renderAnimate(); drawStory(); });

  /* ================= ANIMATE TAB ================= */
  let previewing = false;
  function renderAnimate() {
    const root = $('animate'); root.innerHTML = ''; const o = ctx.getSelected();
    root.append(sec('Preview', [h('div', { class: 'hint' }, 'Behaviours and keyframes play in Build mode too, so you can test them without pressing Run.'),
      row('Live preview', h('input', { type: 'checkbox', checked: previewing, onchange: e => { previewing = e.target.checked; ctx.rt.setPreview(previewing); } }))]));
    if (!o) { root.append(h('div', { class: 'empty' }, 'Select an object to animate it.')); return; }
    const beh = o.userData.beh || [];
    const GB = ctx.GAME_BEH || [];
    root.append(sec('Add behaviour', [h('div', { class: 'btns' }, Object.keys(BEH_PARAMS).filter(t => !GB.includes(t)).map(t => h('button', { onclick: () => {
      const d = { type: t }; (BEH_PARAMS[t] || []).forEach(([k, , , , v]) => d[k] = v); ctx.setProp(o, 'beh', [...beh, d]); renderInspector(); renderAnimate();
    } }, t))),
      h('div', { class: 'hint' }, 'spin · float · pulse · sway · orbit · patrol are movement. idle · walk · wave · dance move the limbs of people & robots. rotors spins rings and propellers.')]));
    if (GB.length) root.append(sec('Game behaviours', [h('div', { class: 'btns' }, GB.map(t => h('button', { title: (ctx.GAME_HELP || {})[t] || '', 'aria-label': 'Add ' + ((ctx.BEH_LABELS || {})[t] || t), onclick: () => { ctx.setProp(o, 'beh', [...beh.filter(x => x.type !== t), ctx.behDefaults ? ctx.behDefaults(t) : { type: t }]); renderInspector(); renderAnimate(); } }, (ctx.BEH_LABELS || {})[t] || t))),
      h('div', { class: 'hint' }, 'They work in 2D and 3D when you press Run. Change their settings in the Inspector under Behaviours. Blocks can add them too (Game).')]));
    // imported clips
    const clips = ctx.clipsOf.get(o) || [];
    root.append(sec(`Model animations (${clips.length})`, clips.length ? [
      ...clips.map(c => h('div', { class: 'row' }, h('button', { onclick: () => { ctx.stopClips(o); ctx.playClip(o, c.name); } }, icon('play')), h('span', { style: 'flex:1;overflow:hidden;text-overflow:ellipsis' }, c.name || '(unnamed)'), h('small', { style: 'color:var(--dim)' }, c.duration.toFixed(1) + 's'))),
      h('div', { class: 'btns' }, h('button', { onclick: () => ctx.stopClips(o) }, icon('stop'), 'Stop')),
      row('Play on Run', h('select', { onchange: e => ctx.setProp(o, 'autoClip', e.target.value || undefined) }, h('option', { value: '' }, '— none —'), clips.map(c => h('option', { value: c.name, selected: o.userData.autoClip === c.name }, c.name || '(unnamed)')))),
      h('div', { class: 'hint' }, 'Scripts can start one too: ', h('code', null, `obj("${o.name}").clip("${clips[0].name}")`)),
    ] : [h('div', { class: 'hint' }, 'This object has no built-in animations. Import a rigged glb / fbx / dae to get some, or use behaviours and keyframes.')]));
    // keyframes
    const keys = o.userData.keys || []; const dur = o.userData.keyDur || 2; const kb = beh.find(b => b.type === 'keys');
    const t0 = Math.min(dur, +(ctx.animTime || 0)); const tS = h('input', { type: 'range', min: 0, max: dur, step: .05, value: t0, 'aria-label': 'Keyframe time' }); const tV = h('span', { style: 'width:42px;text-align:right;color:var(--dim)' }, t0.toFixed(2) + 's');
    tS.oninput = () => { tV.textContent = (+tS.value).toFixed(2) + 's'; ctx.animTime = +tS.value; bus.emit('anim-time', ctx.animTime); if (keys.length && !previewing) { ctx.rt.sampleKeys(o, +tS.value); bus.emit('transform', o); } };
    root.append(sec(`Keyframes (${keys.length})`, [
      h('div', { class: 'hint' }, 'Pose the object (move / rotate / scale it), scrub the time slider, then record a key. The object glides between keys.'),
      row('Length (s)', h('input', { type: 'number', min: .5, step: .5, value: dur, onchange: e => { const v = Math.max(.5, +e.target.value); ctx.setProp(o, 'keyDur', v); if (kb) { const nb = JSON.parse(JSON.stringify(beh)); nb.find(b => b.type === 'keys').dur = v; ctx.setProp(o, 'beh', nb); } renderAnimate(); } })),
      row('Time', tS, tV),
      h('div', { class: 'btns' }, h('button', { onclick: () => { const t = +tS.value; const nk = keys.filter(k => Math.abs(k.t - t) > .01).concat({ t, p: o.position.toArray(), q: o.quaternion.toArray(), s: o.scale.toArray(), pose: ctx.pose3d ? ctx.pose3d.capture(o) : undefined, e: (keys.find(k => Math.abs(k.t - t) <= .01) || {}).e }).sort((a, b) => a.t - b.t); ctx.setProp(o, 'keys', nk); renderAnimate(); } }, '● Record key here'),
        h('button', { onclick: () => { ctx.setProp(o, 'keys', []); renderAnimate(); } }, 'Clear keys')),
      ...keys.map((k, i) => h('div', { class: 'row' }, h('span', { style: 'flex:1' }, `${k.t.toFixed(2)} s`), h('button', { onclick: () => { tS.value = k.t; tS.oninput(); } }, 'go'), h('button', { 'aria-label': 'Delete keyframe', onclick: () => { ctx.setProp(o, 'keys', keys.filter((_, j) => j !== i)); renderAnimate(); } }, icon('close')))),
      row('Play on Run', h('input', { type: 'checkbox', checked: !!kb, disabled: !keys.length, onchange: e => { const nb = beh.filter(b => b.type !== 'keys'); if (e.target.checked) nb.push({ type: 'keys', dur, loop: true }); ctx.setProp(o, 'beh', nb); renderInspector(); renderAnimate(); } })),
      kb ? row('Loop', h('input', { type: 'checkbox', checked: kb.loop !== false, onchange: e => { const nb = JSON.parse(JSON.stringify(beh)); nb.find(b => b.type === 'keys').loop = e.target.checked; ctx.setProp(o, 'beh', nb); } })) : null,
    ]));
    if (ctx.pose3d) root.append(...ctx.pose3d.animateUI(o, { dur }));   // skeleton, timing graph, onion skin, motion trail
  }
  ['select', 'clip'].forEach(e => bus.on(e, renderAnimate));
  bus.on('prop', (o, k) => { if ((k === 'keys' || k === 'rig') && o === ctx.getSelected()) setTimeout(renderAnimate, 0); });
  bus.on('mode', m => { if (m === 'play') { previewing = false; renderAnimate(); } });

  /* ================= WORLD TAB ================= */
  function renderWorld() {
    const root = $('worldtab'); root.innerHTML = ''; const S = ctx.settings;
    const sl = (label, key, mn, mx, st) => row(label, h('input', { type: 'range', min: mn, max: mx, step: st, value: S[key], oninput: e => { S[key] = +e.target.value; ctx.applySettings(); }, onchange: () => bus.emit('changed') }));
    root.append(sec('Environment', [h('div', { class: 'btns' }, Object.keys(ctx.SKY).map(k => h('button', { class: S.sky === k ? 'primary' : '', onclick: () => { ctx.applySettings(k); renderWorld(); bus.emit('changed'); } }, k))),
      row('Background', h('input', { type: 'color', value: S.bg, oninput: e => { S.bg = e.target.value; ctx.applySettings(); } })),
      sl('Fog', 'fog', 0, .06, .002), sl('Ambient', 'hemi', 0, 3, .05), sl('Sun', 'sun', 0, 6, .1), sl('Sun angle', 'sunAngle', 0, 360, 5), sl('Exposure', 'exposure', .2, 2.5, .05), sl('Reflections', 'env', 0, 2, .05),
      row('Shadows', h('input', { type: 'checkbox', checked: S.shadows, onchange: e => { S.shadows = e.target.checked; ctx.applySettings(); } })),
      row('Grid', h('input', { type: 'checkbox', checked: S.grid, onchange: e => { S.grid = e.target.checked; ctx.applySettings(); } })),
      row('Snap size', h('select', { onchange: e => { S.snap = +e.target.value; ctx.applySettings(); } }, [.1, .25, .5, 1, 2].map(v => h('option', { value: v, selected: v === S.snap }, v + ' m'))))]));
    const cams = ctx.project.cameras;
    root.append(sec('Camera views', [h('div', { class: 'hint' }, 'Save views to use in your story or scripts (“move camera to view…”).'),
      h('div', { class: 'btns' }, h('button', { onclick: () => { cams.push({ id: 'cam' + Date.now().toString(36), name: 'View ' + (cams.length + 1), pos: ctx.camera.position.toArray(), target: ctx.controls.target.toArray() }); renderWorld(); bus.emit('changed'); } }, 'Save current view')),
      ...cams.map((c, i) => h('div', { class: 'row' }, h('input', { type: 'text', value: c.name, onchange: e => { c.name = e.target.value; bus.emit('changed'); } }),
        h('button', { title: 'Go to view', onclick: () => { ctx.camera.position.set(...c.pos); ctx.controls.target.set(...c.target); } }, '→'), h('button', { title: 'Update to current view', onclick: () => { c.pos = ctx.camera.position.toArray(); c.target = ctx.controls.target.toArray(); bus.emit('changed'); } }, '⟳'),
        h('button', { 'aria-label': 'Delete view', title: 'Delete', onclick: () => { cams.splice(i, 1); renderWorld(); bus.emit('changed'); } }, icon('close'))))]));
    root.append(sec('Playing the world', [h('div', { class: 'hint', style: 'line-height:1.6' }, 'Place a ', h('b', null, 'Player Start'), ' to walk around: ', h('kbd', null, 'WASD'), ' move · ', h('kbd', null, 'Space'), ' jump · ', h('kbd', null, 'Shift'), ' run · drag to look · ', h('kbd', null, 'Q/E'), ' turn camera. Without a Player Start you fly with the mouse.'),
      h('div', { class: 'btns' }, h('button', { onclick: () => ctx.startPlay() }, 'Run'), h('button', { onclick: () => helpModal() }, 'Help'))]));
    root.append(sec('Project', [h('div', { class: 'btns' }, h('button', { onclick: () => confirmNew() }, 'New project'), h('button', { onclick: () => ctx.buildDemo() }, 'Load demo world'))]));
  }
  const confirmNew = async () => { if (await ctx.confirm('Anything unsaved will be lost. Use File, Save project file first if you want to keep it.', { title: 'Start a new world?', ok: 'Yes, clear everything', danger: true })) ctx.newProject(); };
  bus.on('settings', () => { /* keep sliders honest when presets change */ });
  renderWorld();

  /* ================= BLOCKS + JS ================= */
  const blockApi = ctx.blockApi = initBlocks(window.Blockly, ctx);
  ctx.listCameras = () => ctx.project.cameras.map(c => ({ id: c.id, name: c.name }));
  ctx.listBeats = () => ctx.project.story.beats;
  const theme = Blockly.Theme.defineTheme('nexus', { name: 'nexus', base: Blockly.Themes.Classic, componentStyles: { workspaceBackgroundColour: '#0b0d18', toolboxBackgroundColour: '#101322', toolboxForegroundColour: '#e6ebff', flyoutBackgroundColour: '#151a2c', flyoutForegroundColour: '#e6ebff', flyoutOpacity: .97, scrollbarColour: '#33406a', scrollbarOpacity: .7, insertionMarkerColour: '#ffffff', insertionMarkerOpacity: .3, cursorColour: '#00d4ff' } });
  const ws = ctx.ws = Blockly.inject('blockly', { toolbox: blockApi.toolbox(), renderer: 'zelos', theme, sounds: false, media: './blockly-media/', trashcan: false, grid: { spacing: 24, length: 2, colour: '#283050', snap: true }, zoom: { wheel: true, startScale: .85, maxScale: 1.5, minScale: .4, controls: false }, move: { scrollbars: true, drag: true, wheel: false } });
  new ResizeObserver(() => Blockly.svgResize(ws)).observe($('blockly'));
  ws.addChangeListener(e => { if (e.isUiEvent) return; bus.emit('changed'); if (!$('blocks-js').hidden) showJS(); });
  ctx.blocks = { save: () => Blockly.serialization.workspaces.save(ws), load: s => { Blockly.Events.disable(); try { s ? Blockly.serialization.workspaces.load(s, ws) : ws.clear(); } finally { Blockly.Events.enable(); } },
    code: () => { try { return blockApi.gen.workspaceToCode(ws); } catch (e) { ctx.log('error', 'Blocks → code failed: ' + e.message); return ''; } } };
  ctx.getCode = () => ctx.blocks.code() + '\n' + (ctx.vibe ? ctx.vibe.js() : '') + '\n' + $('js-code').value;
  const showJS = () => { $('blocks-js').textContent = ctx.blocks.code() || '// drag some blocks in to see their JavaScript'; };
  $('show-js').onclick = () => { const p = $('blocks-js'); p.hidden = !p.hidden; if (!p.hidden) showJS(); };
  $('js-code').addEventListener('keydown', e => { if (e.key === 'Tab') { e.preventDefault(); const t = e.target, s = t.selectionStart; t.setRangeText('  ', s, t.selectionEnd, 'end'); } });
  $('console-clear').onclick = () => { $('console').innerHTML = ''; $('log-count').textContent = ''; };
  const snippets = [['Move on key', "onKey('d', () => obj('Robo').moveBy(1, 0, 0));"], ['Say on click', "onClick('Robo', async () => {\n  await obj('Robo').say('Hi there!', 2);\n});"], ['Glide', "await obj('Crate').glideTo(2, 1, 0, 1.5);"],
    ['Spawn coins', "for (let i = 0; i < 5; i++) {\n  spawn('coin', random(-4, 4), 0, random(-4, 4), 'Bonus ' + i);\n  await wait(0.4);\n}"], ['Every 2s', "every(2, () => obj('Drone').turn('y', 90));"], ['Touch', "onTouch('Player', 'Goal Flag', () => win('Nice run!'));"],
    ['Ask a question', "const pick = await ask('Which door?', ['Red', 'Blue']);\nmessage('You chose ' + pick, 2);"], ['Raw three.js', "const m = obj('Crate').object;      // a THREE.Object3D\nm.rotation.y += 0.5;"]];
  $('js-help').append(h('b', null, 'JavaScript API'), h('div', { class: 'hint' }, 'Everything below is available globally. Click a snippet to insert it.'),
    h('h5', null, 'Snippets'), ...snippets.map(([n, c]) => h('button', { onclick: () => { const t = $('js-code'); t.setRangeText((t.value && !t.value.endsWith('\n') ? '\n' : '') + c + '\n', t.value.length, t.value.length, 'end'); t.focus(); bus.emit('changed'); } }, n)),
    h('h5', null, 'Events'), h('code', null, 'onStart(fn) onClick(name, fn) onKey(key, fn) onTouch(a, b, fn) every(sec, fn) onMessage(msg, fn)'),
    h('h5', null, 'Objects — obj("Name")'), h('code', null, '.x .y .z .position .object\n.moveBy(x,y,z) .moveTo(x,y,z) .forward(d)\n.glideTo(x,y,z,secs) ⏳ .spin(axis,deg,secs) ⏳\n.turn(axis,deg) .lookAt(other) .size(%)\n.setColor("#hex") .glow(n) .opacity(%)\n.show() .hide() .remove() .say(text,secs) ⏳\n.play("spin") .stop("spin") .clip("Walk")\n.clone(name,x,y,z) .distanceTo(o) .touching(o)'),
    h('h5', null, 'World & game'), h('code', null, 'spawn(asset,x,y,z,name) find(name) findAll()\nwait(s) ⏳ frame() ⏳ broadcast(msg) broadcastAndWait(msg)\nsound(name) note(midi,secs) message(text,secs) ⏳\naddScore(n) setScore(n) getScore() startTimer(reset) getTimer()\nwin(text) lose(text) restart() keyDown(key) touching(a,b)\nteleportPlayer(x,y,z) playerSpeed(n) cameraMode("third person")\ncameraTo(viewId,secs) ⏳ random(a,b) log(...)'),
    h('h5', null, 'Story'), h('code', null, 'narrate(text, who) ⏳ ask(q, [choices]) ⏳\nstartStory(beatId) story.goto(beatId)'),
    h('h5', null, 'Advanced'), h('code', null, 'THREE  world  scene   // raw three.js\nasync/await works everywhere ⏳'));

  /* ================= STORY EDITOR ================= */
  let curBeat = null;
  const story = () => ctx.project.story;
  const speakers = () => ctx.listObjectNames();
  function drawStory() {
    const root = $('story-ui'); root.innerHTML = ''; const st = story(); if (!st.beats.find(b => b.id === curBeat)) curBeat = st.beats[0]?.id || null;
    const list = h('div', { id: 'story-list' }, h('div', { class: 'btns', style: 'margin-bottom:8px' }, h('button', { class: 'primary', onclick: () => { const id = 'b' + (Date.now().toString(36)); st.beats.push({ id, title: 'Beat ' + (st.beats.length + 1), speaker: '', text: '', cam: '', next: '', choices: [] }); curBeat = id; if (!st.start) st.start = id; bus.emit('changed'); drawStory(); } }, '+ Beat')),
      row('Auto-start', h('input', { type: 'checkbox', checked: !!st.auto, title: 'Begin the story as soon as you press Run', onchange: e => { st.auto = e.target.checked; bus.emit('changed'); } })),
      row('Starts at', h('select', { onchange: e => { st.start = e.target.value; bus.emit('changed'); } }, st.beats.map(b => h('option', { value: b.id, selected: b.id === st.start }, b.title || b.id)))),
      h('div', { style: 'height:6px' }), ...st.beats.map(b => h('div', { class: 'beat' + (b.id === curBeat ? ' on' : ''), onclick: () => { curBeat = b.id; drawStory(); } }, (b.id === st.start ? '▶ ' : '') + (b.title || b.id), h('small', null, (b.speaker ? b.speaker + ': ' : '') + (b.text || '…')))),
      !st.beats.length ? h('div', { class: 'hint' }, 'A story is a chain of beats: someone speaks, the camera can move, and the player picks what happens next.') : null);
    const b = st.beats.find(x => x.id === curBeat);
    const ed = h('div', { id: 'story-edit' });
    if (!b) ed.append(h('div', { class: 'empty' }, 'Add a beat to start your storyline.', h('br'), 'Beats can branch with choices, move the camera and trigger blocks.'));
    else {
      const upd = (k, v) => { b[k] = v; bus.emit('changed'); };
      const beatOpts = (sel) => [h('option', { value: '' }, '— end of story —'), ...st.beats.filter(x => x.id !== b.id).map(x => h('option', { value: x.id, selected: x.id === sel }, x.title || x.id))];
      ed.append(row('Title', h('input', { type: 'text', value: b.title, onchange: e => { upd('title', e.target.value); drawStory(); } })),
        row('Speaker', h('input', { type: 'text', list: 'spk', value: b.speaker || '', placeholder: 'object name or any name', onchange: e => { upd('speaker', e.target.value); drawStory(); } }), h('datalist', { id: 'spk' }, speakers().map(n => h('option', { value: n })))),
        h('textarea', { rows: 3, placeholder: 'What happens or what is said…', value: b.text || '', onchange: e => { upd('text', e.target.value); drawStory(); } }),
        row('Camera', h('select', { onchange: e => upd('cam', e.target.value) }, h('option', { value: '' }, '— keep —'), ctx.project.cameras.map(c => h('option', { value: c.id, selected: c.id === b.cam }, c.name)))),
        row('Broadcast', h('input', { type: 'text', value: b.emit || '', placeholder: 'message sent when this beat starts', onchange: e => upd('emit', e.target.value.trim()) })));
      const ch = b.choices || (b.choices = []);
      if (!ch.length) ed.append(row('Then', h('select', { onchange: e => upd('next', e.target.value) }, beatOpts(b.next))));
      ed.append(h('div', { class: 'hint' }, ch.length ? 'Choices (the player picks one):' : 'Or give the player choices:'));
      ch.forEach((c, i) => ed.append(h('div', { class: 'row' }, h('input', { type: 'text', value: c.label, placeholder: 'choice text', onchange: e => { c.label = e.target.value; bus.emit('changed'); } }), h('select', { onchange: e => { c.goto = e.target.value; bus.emit('changed'); } }, beatOpts(c.goto)), h('button', { 'aria-label': 'Delete choice', onclick: () => { ch.splice(i, 1); bus.emit('changed'); drawStory(); } }, icon('close')))));
      ed.append(h('div', { class: 'btns' }, ch.length < 4 ? h('button', { onclick: () => { ch.push({ label: 'Choice ' + (ch.length + 1), goto: '' }); bus.emit('changed'); drawStory(); } }, '+ Choice') : null,
        h('button', { onclick: () => { ctx.startPlay(); } }, icon('play'), 'Test story'), h('button', { class: 'danger', onclick: () => { st.beats = st.beats.filter(x => x.id !== b.id); st.beats.forEach(x => { if (x.next === b.id) x.next = ''; (x.choices || []).forEach(c => { if (c.goto === b.id) c.goto = ''; }); }); if (st.start === b.id) st.start = st.beats[0]?.id || ''; bus.emit('changed'); drawStory(); } }, 'Delete beat')));
    }
    root.append(list, ed);
  }
  drawStory();
  ctx.drawStory = drawStory;

  /* ================= MODAL, CONFIRM, PROMPT, HELP ================= */
  // The platform refuses the browser's own alert, confirm and prompt, so every question is asked in the page.
  const FOCUS = 'button:not(:disabled),[href],input:not(:disabled):not([type=hidden]),select:not(:disabled),textarea:not(:disabled),[tabindex]:not([tabindex="-1"])';
  const focusables = box => [...box.querySelectorAll(FOCUS)].filter(n => n.offsetParent !== null || n === document.activeElement);
  const trap = (box, e) => { if (e.key !== 'Tab') return; const f = focusables(box); if (!f.length) { e.preventDefault(); return; } const i = f.indexOf(document.activeElement), last = f.length - 1;
    if (e.shiftKey ? i <= 0 : i === last || i < 0) { e.preventDefault(); f[e.shiftKey ? last : 0].focus(); } };
  const layer = () => document.getElementById('nx-layer') || document.body;
  let back = null;
  function modal(node, o = {}) {
    const m = $('modal'), card = $('modal-card'); if (m.hidden) back = document.activeElement;
    card.replaceChildren(node); card.classList.toggle('wide', !!o.wide); card.setAttribute('aria-label', o.label || node.querySelector?.('h3')?.textContent || 'Dialog'); m.hidden = false;
    requestAnimationFrame(() => { if (!m.hidden && !card.contains(document.activeElement)) (card.querySelector('[autofocus]') || focusables(card)[0] || card).focus(); });
  }
  function closeModal() { const m = $('modal'); if (m.hidden) return; m.hidden = true; const b = back; back = null; if (b && b.isConnected && b.focus) { try { b.focus(); } catch (e) { /* gone */ } } }
  { const card = $('modal-card'); card.setAttribute('role', 'dialog'); card.setAttribute('aria-modal', 'true'); card.tabIndex = -1; card.addEventListener('keydown', e => trap(card, e)); }
  $('modal').addEventListener('pointerdown', e => { if (e.target === $('modal')) closeModal(); });
  window.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('modal').hidden && !document.querySelector('.nx-scrim')) closeModal(); });

  // one question at a time on its own layer, above any open dialog; settles with the answer and puts focus back where it was
  function ask(build, { danger = false, wide = false } = {}) {
    return new Promise(res => {
      const prev = document.activeElement; let done = false;
      const card = h('div', { class: 'nx-dialog nx-panel' + (wide ? ' wide' : '') + (danger ? ' is-danger' : ''), role: danger ? 'alertdialog' : 'dialog', 'aria-modal': 'true', 'data-hud': '', tabindex: '-1' });
      const scrim = h('div', { class: 'nx-scrim', onpointerdown: e => { if (e.target === scrim) close(null); } }, card);
      const close = v => { if (done) return; done = true; scrim.remove(); if (prev && prev.isConnected && prev.focus) { try { prev.focus(); } catch (e) { /* gone */ } } res(v); };
      card.addEventListener('keydown', e => { if (e.key === 'Escape') { e.preventDefault(); close(null); } else trap(card, e); e.stopPropagation(); });
      const first = build(card, close); layer().append(scrim); (first || focusables(card)[0] || card).focus();
    });
  }
  let askId = 0;
  ctx.confirm = (message, { title, ok = 'OK', cancel = 'Cancel', danger = false } = {}) => ask((card, close) => {
    const id = 'nx-ask-' + (++askId), yes = h('button', { class: danger ? 'danger' : 'primary', onclick: () => close(true) }, ok), no = h('button', { onclick: () => close(false) }, cancel);
    card.setAttribute('aria-labelledby', id + (title ? 't' : 'm')); card.setAttribute('aria-describedby', id + 'm');
    card.append(title ? h('h3', { id: id + 't' }, String(title)) : null, h('p', { id: id + 'm', class: title ? 'nx-dialog-text' : 'nx-dialog-text lead' }, String(message ?? '')), h('div', { class: 'btns' }, no, yes));
    return danger ? no : yes;
  }, { danger }).then(v => v === true);
  ctx.prompt = (title, { label, value = '', placeholder = '', multiline = false, ok = 'OK', maxLength = 400 } = {}) => ask((card, close) => {
    const id = 'nx-ask-' + (++askId), inp = h(multiline ? 'textarea' : 'input', { class: 'nx-prompt-input', id: id + 'i', maxlength: maxLength, placeholder, value: String(value ?? ''), spellcheck: 'true', 'aria-labelledby': id + 't' + (label ? ' ' + id + 'l' : '') });
    if (multiline) inp.rows = 5; else { inp.type = 'text'; inp.autocomplete = 'off'; }
    const count = h('span', { class: 'nx-count', 'aria-hidden': 'true' }), tick = () => { count.textContent = inp.value.length > maxLength * .8 ? inp.value.length + ' / ' + maxLength : ''; }; inp.addEventListener('input', tick);
    inp.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing && (!multiline || e.ctrlKey || e.metaKey)) { e.preventDefault(); close(inp.value); } });
    card.setAttribute('aria-labelledby', id + 't');
    card.append(h('h3', { id: id + 't' }, String(title ?? '')), label ? h('label', { id: id + 'l', for: id + 'i', class: 'nx-dialog-text' }, String(label)) : null,
      h('div', { class: 'nx-prompt-row' }, inp, h('button', { class: 'nx-tool', type: 'button', 'data-dictate': '.nx-prompt-input', 'aria-label': 'Dictate', 'data-tip': 'Say it instead of typing' }, icon('mic'))),
      h('div', { class: 'btns' }, count, multiline ? h('span', { class: 'hint nx-enter-hint' }, 'Ctrl+Enter to finish') : null, h('button', { onclick: () => close(null) }, 'Cancel'), h('button', { class: 'primary', onclick: () => close(inp.value) }, ok)));
    setTimeout(() => { try { inp.select(); } catch (e) { /* not selectable */ } }, 0); return inp;
  }, { wide: multiline }).then(v => v == null ? null : String(v));

  function helpModal() {
    const step = (n, title, ...body) => h('li', null, h('i', { 'aria-hidden': 'true' }, String(n)), h('div', null, h('b', null, title), h('p', null, ...body)));
    modal(h('div', { class: 'nx-help' }, h('h3', null, 'How Nexus Studio works'),
      h('p', null, 'One app for every core media pathway, from Entry to Mid to Advanced. Plan in ', h('b', null, 'Pre-Production'), ' (Whiteboard, Storyboard, Story & World, Character Design and Script), then make it in Design, Art, Sound, Video or 3D & Games. The studio tabs at the top move between them, and your work saves on this device as you go.'),
      h('ol', { class: 'nx-steps' },
        step(1, 'Build', 'Add things from ', h('b', null, 'Assets'), ', or import your own 3D files with Menu, File, Import files. Drop several files together so textures are found.'),
        step(2, 'Customise', 'In the Inspector change colour, glow, metal, see-through or add a texture, on the whole object or one part. Materials has one-click looks.'),
        step(3, 'Make it do things', 'Use ', h('b', null, 'Blocks'), ', plain sentences in ', h('b', null, 'Vibe'), ', or ', h('b', null, 'JavaScript'), '. Give an object a Role (collectible, hazard, goal) to make a game with no code at all.'),
        step(4, 'Tell a story', 'The Story tab chains dialogue with choices and camera moves. Blocks can react to any beat.'),
        step(5, 'Share', 'File, Save project file keeps your work. Multiplayer lets your group build in the same world. Export world as GLB makes a model any AR viewer opens.')),
      h('div', { class: 'btns' }, h('button', { onclick: () => { closeModal(); ctx.shortcuts(); } }, icon('keys'), 'Keyboard shortcuts'), h('button', { onclick: () => { closeModal(); ctx.home('lessons'); } }, icon('cap'), 'Lessons'), h('button', { class: 'primary', onclick: closeModal }, 'Got it'))), { label: 'How Nexus Studio works', wide: true });
  }
  $('btn-help').onclick = helpModal; ctx.help = helpModal; ctx.modal = modal; ctx.closeModal = closeModal;
  ctx.refreshInspector = renderInspector;
}
