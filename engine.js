// Nexus Studio — 3D & Games editor chrome, built on game-engine conventions (Ennis, 2026-12-08):
//   • Roblox Studio: a labelled build ribbon with snap steps (move units and rotate degrees) and Insert tools
//   • Godot: icon toolbars fold groups that do not fit into a ⋮ overflow menu, and the groups stay together
//   • Unity: a scene toolbar for play / pause / step, time scale, shading mode, 2D, gizmos and object search
//   • Unreal and Roblox: a world-building view, a sky dome over a gridded baseplate, with an axis gizmo for quick views
// Loaded as its own module after main.js; works on window.nexus. Desktop layout only; phones and tablets keep theirs.
import * as THREE from 'three';
import { h } from './ui.js';
import { icon } from './chrome.js';

const D = {
  pause: 'M7 5h3v14H7zM14 5h3v14h-3z', step: 'M5 5l9 7-9 7zM17 5h2.5v14H17z', more: 'M12 5h.01M12 12h.01M12 19h.01',
  restart: 'M4 12a8 8 0 1 0 2.3-5.7M4 4v5h5', search: 'M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13zM15.5 15.5L20 20',
  shadow: 'M12 3a9 9 0 1 0 0 18zM12 3a9 9 0 0 1 0 18', plate: 'M3 14l9 5 9-5-9-5zM7.5 11.5l9 5M16.5 11.5l-9 5',
  stats: 'M4 20V11M10 20V4M16 20v-7M21 20H3', gizmo: 'M12 13V3M12 13l8 4.5M12 13l-8 4.5', handles: 'M12 3v18M3 12h18M12 3l-2.5 2.5M12 3l2.5 2.5M21 12l-2.5-2.5M21 12l-2.5 2.5',
  front: 'M5 5h14v14H5zM9 9h6v6H9z', import: 'M12 4v10M8 10l4 4 4-4M4 15v5h16v-5', script: 'M6 3h9l4 4v14H6zM10 11l-2 2 2 2M14 11l2 2-2 2',
  palette: 'M12 3a9 9 0 1 0 0 18c1 0 1.5-.7 1.5-1.5S13 18 13 17s.7-1.5 1.7-1.5H17a4 4 0 0 0 4-4C21 6.7 17 3 12 3zM7.5 11h.01M10 7.5h.01M14.5 7.5h.01',
  sky: 'M4 15a4 4 0 0 1 4-4 5 5 0 0 1 9.6 1.5A3.5 3.5 0 0 1 17.5 19H7a3 3 0 0 1-3-4z', moveStep: 'M12 4v16M4 12h16', rotStep: 'M19 12a7 7 0 1 1-2-4.9M19 4v4h-4',
  caret: 'M7 10l5 5 5-5',
};
const ic = n => { if (!D[n]) return icon(n); const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', 'ic'); s.setAttribute('aria-hidden', 'true'); const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', D[n]); if (n === 'pause' || n === 'step') p.setAttribute('class', 'fill'); s.append(p); return s; };

// Sky dome colours per environment preset: [zenith, horizon, below horizon, baseplate tint]
const SKYCOL = {
  studio: ['#4f86d6', '#e3edf7', '#a9b4c4', '#a7afbd'], lab: ['#060a22', '#3b4c8c', '#0b0f24', '#2b3355'], space: ['#000208', '#121a4c', '#000208', '#161b33'],
  day: ['#2f6fd0', '#cfe6fb', '#8aa0b8', '#9ba5b5'], sunset: ['#2d2d78', '#ff9a6b', '#3a2a3a', '#6d6272'], neon: ['#0b0020', '#7c3aed', '#0b0020', '#2b1e4e'],
};

function start(ctx) {
  const { $, bus, settings: S } = ctx, B = document.body, tc = ctx.tc, R = ctx.renderer;
  B.classList.add('nx-eng');
  ctx.timeScale = 1; ctx.paused = false; ctx.stepFrames = 0;
  if (S.rotSnap == null) S.rotSnap = 15; if (S.baseplate == null) S.baseplate = true; if (S.skyDome == null) S.skyDome = true;
  if (!ctx.SKY.studio) ctx.SKY.studio = { bg: '#9cc0ea', fog: 0, hemi: 1, sun: 2.6, sunColor: '#fff6e8', stars: false, env: .9 };
  const desk = () => B.classList.contains('dock') && !B.classList.contains('phone') && !B.classList.contains('tablet') && !B.classList.contains('present');
  const tipOf = el => el.getAttribute('title') || el.getAttribute('aria-label') || '';
  // a toolbar button that stands in for an existing one (the original keeps its handlers and stays in place for tablets)
  const proxy = (id, label, name) => { const o = $(id); if (!o) return null; const b = h('button', { class: 'sb-btn', 'data-tip': tipOf(o) || label, 'aria-label': label, onclick: () => o.click() }, ic(name), h('span', null, label));
    const sync = () => { b.classList.toggle('on', o.classList.contains('on')); b.disabled = o.disabled; b.dataset.tip = tipOf(o) || label; }; new MutationObserver(sync).observe(o, { attributes: true, attributeFilter: ['class', 'disabled', 'title'] }); sync(); return b; };
  const btn = (label, name, tip, onclick, extra = {}) => h('button', { class: 'sb-btn', 'data-tip': tip, 'aria-label': label, onclick, ...extra }, ic(name), h('span', null, label));
  const PRI = { Play: 9, 'Draw mode': 7, Time: 6, Gizmos: 5, Environment: 4, Camera: 3, Find: 2, Transform: 9, Snap: 8, Insert: 7, Edit: 6, World: 5, Shape: 4 };
  const grp = (label, ...kids) => h('div', { class: 'grp', 'data-label': label, 'data-pri': PRI[label] || 5, role: 'group', 'aria-label': label }, ...kids);

  /* ---------- hover labels: quick tooltips with the shortcut set apart ---------- */
  const tip = h('div', { id: 'nx-tip', role: 'tooltip', hidden: true }); B.append(tip); let tt = 0, cur = null;
  const scope = '#ribbon,#scenebar,.nx-pop,#nx-gizmo';
  const tipify = root => root.querySelectorAll('[title]').forEach(el => { if (!el.closest(scope)) return; el.dataset.tip = el.title; if (!el.getAttribute('aria-label') && !el.textContent.trim()) el.setAttribute('aria-label', el.title); el.removeAttribute('title'); });
  const showTip = el => { const t = el.dataset.tip; if (!t || !desk()) return; const m = t.match(/^(.*?)\s*\(([^()]{1,24})\)\s*\.?$/); tip.replaceChildren(h('span', null, m ? m[1] : t), m ? h('kbd', null, m[2]) : null); tip.hidden = false;
    const r = el.getBoundingClientRect(), w = tip.offsetWidth; tip.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2)) + 'px'; tip.style.top = (r.bottom + 8 + tip.offsetHeight > innerHeight ? r.top - tip.offsetHeight - 8 : r.bottom + 8) + 'px'; };
  document.addEventListener('pointerover', e => { const el = e.target.closest?.('[data-tip]'); if (el === cur) return; cur = el; clearTimeout(tt); tip.hidden = true; if (el && el.closest(scope)) tt = setTimeout(() => showTip(el), 280); });
  document.addEventListener('focusin', e => { const el = e.target.closest?.('[data-tip]'); if (el && el.closest(scope) && el.matches(':focus-visible')) showTip(el); });
  ['pointerdown', 'focusout', 'scroll'].forEach(ev => document.addEventListener(ev, () => { clearTimeout(tt); tip.hidden = true; }, true));

  /* ---------- Godot-style overflow: groups that do not fit move, whole, into the ⋮ menu ---------- */
  const pops = [];
  function overflow(bar, groups, anchor) {
    const more = h('button', { class: 'sb-btn sb-more', 'data-tip': 'More tools', 'aria-label': 'More tools', 'aria-haspopup': 'true', 'aria-expanded': 'false', hidden: true }, ic('more'));
    const pop = h('div', { class: 'nx-pop sb-ovf', id: anchor, role: 'menu', 'aria-label': 'More tools', hidden: true }); bar.append(more); B.append(pop); pops.push([pop, more]);
    more.onclick = e => { e.stopPropagation(); const o = pop.hidden; closePops(); if (!o) return; pop.hidden = false; more.setAttribute('aria-expanded', 'true'); const r = more.getBoundingClientRect(); pop.style.left = Math.max(8, Math.min(innerWidth - pop.offsetWidth - 8, r.right - pop.offsetWidth)) + 'px'; pop.style.top = r.bottom + 8 + 'px'; };
    const run = () => { const gs = groups(); gs.forEach(g => { g.classList.remove('in-ovf'); more.before(g); }); more.hidden = true; pop.hidden = true;
      if (!desk() || bar.scrollWidth <= bar.clientWidth + 1) return; more.hidden = false;
      // the least important group folds first (data-pri, low first; later groups first on a tie); the menu keeps bar order
      const order = gs.slice(1).map((g, i) => [g, +(g.dataset.pri || 5), i]).sort((a, b) => a[1] - b[1] || b[2] - a[2]).map(x => x[0]);
      for (const g of order) { if (bar.scrollWidth <= bar.clientWidth + 1) break; g.classList.add('in-ovf'); pop.append(g); }
      [...pop.children].sort((a, b) => gs.indexOf(a) - gs.indexOf(b)).forEach(g => pop.append(g)); };
    let q = 0; const later = () => { cancelAnimationFrame(q); q = requestAnimationFrame(run); };
    new ResizeObserver(later).observe(bar); window.addEventListener('resize', later); return later;
  }
  const closePops = () => { pops.forEach(([p, m]) => { p.hidden = true; m?.setAttribute('aria-expanded', 'false'); }); };
  document.addEventListener('click', e => { if (!e.target.closest('.nx-pop')) closePops(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closePops(); });
  const dropdown = (b, build) => { const pop = h('div', { class: 'nx-pop sb-drop', role: 'menu', hidden: true }); B.append(pop); pops.push([pop, b]); b.setAttribute('aria-haspopup', 'true'); b.setAttribute('aria-expanded', 'false');
    b.addEventListener('click', e => { e.stopPropagation(); const o = pop.hidden; closePops(); if (!o) return; pop.replaceChildren(...build(() => closePops())); pop.hidden = false; b.setAttribute('aria-expanded', 'true'); const r = b.getBoundingClientRect(); pop.style.left = Math.min(innerWidth - pop.offsetWidth - 8, r.left) + 'px'; pop.style.top = r.bottom + 6 + 'px'; }); return b; };

  /* ---------- Roblox-style labelled ribbon ---------- */
  const tools = $('vp-tools'), ribbon = $('ribbon'), G = l => tools.querySelector(`.rgroup[data-label="${l}"]`);
  const rad = d => d * Math.PI / 180;
  const num = (val, min, step, onset, tipTxt, label) => { const i = h('input', { type: 'number', class: 'sb-num', value: val, min, step, 'aria-label': label, onchange: () => { const v = Math.max(min, +i.value || min); i.value = v; onset(v); } }); return h('label', { class: 'sb-field', 'data-tip': tipTxt }, i); };
  const chk = (on, onset, label) => { const c = h('input', { type: 'checkbox', checked: on, 'aria-label': label, onchange: () => onset(c.checked) }); return c; };
  const snapOn = chk(!!S.snapOn, v => { if (!!S.snapOn !== v) $('t-snap').click(); }, 'Snap moves to the step');
  const moveStep = num(S.snap || .5, .05, .05, v => { S.snap = v; S.snapOn = true; ctx.applySettings(); bus.emit('changed'); }, 'Move step: how far one nudge moves, in grid units', 'Move step');
  const rotOn = chk(S.rotSnapOn !== false, v => { S.rotSnapOn = v; ctx.applySettings(); }, 'Snap rotation to the angle');
  const rotStep = num(S.rotSnap, 1, 1, v => { S.rotSnap = v; S.rotSnapOn = true; ctx.applySettings(); }, 'Rotate step: how far one turn snaps, in degrees', 'Rotate step');
  const snapBox = h('div', { class: 'sb-snap' }, h('div', null, snapOn, ic('moveStep'), moveStep, h('small', null, 'grid')), h('div', null, rotOn, ic('rotStep'), rotStep, h('small', null, 'deg')));
  const place = G('Place'); if (place) { place.dataset.label = 'Snap'; place.prepend(snapBox); }
  const add = G('Quick add'); if (add) { add.dataset.label = 'Insert';
    add.append(h('button', { class: 'tool nx-only', title: 'Import a 3D model: glb, gltf, obj, fbx, stl and more', onclick: () => $('btn-import').click() }, ic('import'), h('span', null, 'Import 3D')),
      h('button', { class: 'tool nx-only', title: 'Give things a job with Blocks, JavaScript or Vibe', onclick: () => ctx.dock && ctx.dock.set('code', true) }, ic('script'), h('span', null, 'Script'))); }
  const shape = G('Shape'); if (shape) shape.append(h('button', { class: 'tool nx-only', title: 'Materials: colours and surfaces for the selected object', onclick: () => { if (ctx.dock) { ctx.dock.state.left = false; ctx.dock.toggle('left', 'materials'); } } }, ic('palette'), h('span', null, 'Material')));
  const viewG = G('View'); if (viewG) { viewG.dataset.label = 'World';
    viewG.prepend(dropdown(h('button', { class: 'tool nx-only', title: 'Sky: pick an environment preset' }, ic('sky'), h('span', null, 'Sky')), close => Object.keys(ctx.SKY).map(k => { const c = SKYCOL[k] || [S.bg, S.bg];
      return h('button', { role: 'menuitemradio', 'aria-checked': String(S.sky === k), class: 'sky-opt' + (S.sky === k ? ' on' : ''), onclick: () => { ctx.applySettings(k); bus.emit('changed'); close(); } }, h('i', { style: `background:linear-gradient(${c[0]},${c[1]} 70%,${c[3] || c[2]} 70%)` }), k[0].toUpperCase() + k.slice(1)); }))); }
  tools.querySelectorAll(':scope > .rgroup').forEach(g => { g.dataset.pri = PRI[g.dataset.label] || 5; });
  const ribbonFold = overflow(tools, () => [...tools.querySelectorAll(':scope > .rgroup'), ...document.querySelectorAll('#ribbon-ovf > .rgroup')], 'ribbon-ovf');

  /* ---------- Unity-style scene toolbar ---------- */
  const playB = btn('Play', 'play', 'Play your world (Run)', () => ctx.playing ? ctx.stopPlay() : ctx.startPlay(), { class: 'sb-btn sb-play' });
  const pauseB = btn('Pause', 'pause', 'Pause the game. Press Step to move one frame at a time.', () => setPause(!ctx.paused), { 'aria-pressed': 'false' });
  const stepB = btn('Step', 'step', 'Step one frame forward while paused', () => { if (!ctx.playing) return; setPause(true); ctx.stepFrames++; });
  const restartB = btn('Restart', 'restart', 'Restart the game from the beginning', () => ctx.playing && ctx.restartPlay());
  function setPause(on) { ctx.paused = !!on; pauseB.classList.toggle('on', ctx.paused); pauseB.setAttribute('aria-pressed', String(ctx.paused)); syncPlay(); }
  function syncPlay() { const p = !!ctx.playing; playB.replaceChildren(ic(p ? 'stop' : 'play'), h('span', null, p ? 'Stop' : 'Play')); playB.classList.toggle('on', p); playB.dataset.tip = p ? 'Stop and put everything back (Esc)' : 'Play your world';
    stepB.disabled = restartB.disabled = !p; B.classList.toggle('nx-paused', p && ctx.paused); }
  bus.on('mode', () => { if (!ctx.playing) { ctx.paused = false; ctx.stepFrames = 0; pauseB.classList.remove('on'); } syncPlay(); });
  const tRange = h('input', { type: 'range', min: 0, max: 3, step: .05, value: 1, 'aria-label': 'Time scale' }), tOut = h('output', null, '1.00×');
  const setTime = v => { ctx.timeScale = +v; tRange.value = v; tOut.textContent = (+v).toFixed(2) + '×'; tRange.style.setProperty('--p', (v / 3 * 100) + '%'); };
  tRange.oninput = () => setTime(tRange.value); tRange.ondblclick = () => setTime(1); setTime(1);
  const timeBox = h('label', { class: 'sb-time', 'data-tip': 'Time scale: slow motion below 1, fast forward above 1. Double-click to reset.' }, h('b', null, 'Time'), tRange, tOut);

  let shade = 'shaded'; const SH = [['shaded', 'Shaded'], ['wire', 'Wireframe'], ['shadedwire', 'Shaded wireframe'], ['clay', 'Clay'], ['normals', 'Normals']];
  const shadeSel = h('select', { class: 'sb-sel', 'aria-label': 'Draw mode', onchange: () => { shade = shadeSel.value; } }, SH.map(([v, l]) => h('option', { value: v }, l)));
  const shadeBox = h('label', { class: 'sb-field', 'data-tip': 'Draw mode: see surfaces, the wire mesh underneath, or plain clay for checking shapes' }, shadeSel);

  const toggle = (label, name, tip, get, set) => { const b = btn(label, name, tip, () => { set(!get()); sync(); }, { 'aria-pressed': 'false' }); const sync = () => { b.classList.toggle('on', !!get()); b.setAttribute('aria-pressed', String(!!get())); }; bus.on('settings', sync); sync(); b._sync = sync; return b; };
  const setS = (k, v) => { S[k] = v; ctx.applySettings(); bus.emit('changed'); };
  const twoD = toggle('2D', 'layers', 'Switch the view between 2D and 3D', () => S.mode2d, v => ctx.setMode2d(v));
  const shadowB = toggle('Shadows', 'shadow', 'Show or hide shadows', () => S.shadows, v => setS('shadows', v));
  const skyB = toggle('Sky', 'sky', 'Show or hide the sky dome', () => S.skyDome, v => setS('skyDome', v));
  const plateB = toggle('Baseplate', 'plate', 'Show or hide the baseplate floor', () => S.baseplate, v => setS('baseplate', v));
  const gz = { handles: true, box: true, axis: true, stats: false }; try { Object.assign(gz, JSON.parse(localStorage.getItem('nexus.gizmos') || '{}')); } catch (e) { /* defaults */ }
  const saveGz = () => { try { localStorage.setItem('nexus.gizmos', JSON.stringify(gz)); } catch (e) { /* fine */ } applyGz(); };
  const gizmoB = dropdown(h('button', { class: 'sb-btn', 'data-tip': 'Gizmos: choose which editor helpers you see', 'aria-label': 'Gizmos' }, ic('gizmo'), h('span', null, 'Gizmos'), ic('caret')), () => [
    ['grid', 'Grid', () => !!S.grid, v => { $('t-grid').click(); }], ['handles', 'Move handles', () => gz.handles, v => { gz.handles = v; saveGz(); }], ['box', 'Selection box', () => gz.box, v => { gz.box = v; saveGz(); }],
    ['axis', 'Axis gizmo', () => gz.axis, v => { gz.axis = v; saveGz(); }], ['stats', 'Stats', () => gz.stats, v => { gz.stats = v; saveGz(); }]].map(([k, l, get, set]) => {
    const b = h('button', { role: 'menuitemcheckbox', 'aria-checked': String(!!get()), class: get() ? 'on' : '', onclick: e => { e.stopPropagation(); set(!get()); setTimeout(() => { b.classList.toggle('on', !!get()); b.setAttribute('aria-checked', String(!!get())); }, 0); } }, h('i', { class: 'ck' }, ic('check')), l); return b; }));
  const frontB = btn('Front', 'front', 'Look straight at the front', () => viewAxis(new THREE.Vector3(0, 0, 1)));
  const search = h('input', { type: 'search', class: 'sb-search', placeholder: 'Find objects…', 'aria-label': 'Find objects in the scene', spellcheck: 'false' });
  const results = h('div', { class: 'nx-pop sb-results', role: 'listbox', hidden: true }); B.append(results); pops.push([results, null]);
  const pick = o => { ctx.select(o); ctx.focus(o); search.value = ''; results.hidden = true; };
  const findList = () => { const q = search.value.trim().toLowerCase(); if (!q) { results.hidden = true; return []; } const m = ctx.things().filter(o => (o.name || '').toLowerCase().includes(q)).slice(0, 8);
    results.replaceChildren(...(m.length ? m.map(o => h('button', { role: 'option', onclick: () => pick(o) }, o.name)) : [h('div', { class: 'sb-none' }, 'Nothing called that')])); const r = search.getBoundingClientRect(); results.style.left = r.left + 'px'; results.style.top = r.bottom + 6 + 'px'; results.style.width = Math.max(200, r.width) + 'px'; results.hidden = false; return m; };
  search.oninput = findList; search.onkeydown = e => { if (e.key === 'Enter') { const m = findList(); if (m[0]) pick(m[0]); } if (e.key === 'Escape') { search.value = ''; results.hidden = true; search.blur(); } };
  const searchBox = h('label', { class: 'sb-find', 'data-tip': 'Find an object by name and jump to it' }, ic('search'), search);

  const bar = h('div', { id: 'scenebar', role: 'toolbar', 'aria-label': 'Scene' },
    grp('Play', playB, pauseB, stepB, restartB), grp('Time', timeBox), grp('Draw mode', shadeBox, twoD),
    grp('Environment', skyB, plateB, shadowB), grp('Gizmos', gizmoB), grp('Camera', proxy('v-home', 'Home', 'home'), proxy('v-top', 'Top', 'topview'), frontB, proxy('t-focus', 'Focus', 'target')), grp('Find', searchBox));
  [playB, twoD, gizmoB].forEach(b => b.classList.add('sb-lbl')); B.append(bar); syncPlay();
  overflow(bar, () => [...bar.querySelectorAll(':scope > .grp'), ...document.querySelectorAll('#scene-ovf > .grp')], 'scene-ovf');
  tipify(document); ribbonFold();

  /* ---------- world-building view: sky dome, baseplate, brand grid ---------- */
  const scene = ctx.scene, camera = ctx.camera;
  const dome = new THREE.Mesh(new THREE.SphereGeometry(480, 48, 24), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: new THREE.Color() }, hor: { value: new THREE.Color() }, bot: { value: new THREE.Color() } },
    vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
    fragmentShader: 'uniform vec3 top; uniform vec3 hor; uniform vec3 bot; varying vec3 vP; void main(){ float y = vP.y; vec3 c = y > 0. ? mix(hor, top, pow(clamp(y,0.,1.), .55)) : mix(hor, bot, pow(clamp(-y*3.,0.,1.), .6)); gl_FragColor = vec4(c,1.); }' }));
  dome.renderOrder = -10; dome.frustumCulled = false; dome.userData.editorOnly = true; scene.add(dome);
  const tile = document.createElement('canvas'); tile.width = tile.height = 128; { const x = tile.getContext('2d'); x.fillStyle = '#e9ebf0'; x.fillRect(0, 0, 128, 128); x.fillStyle = '#c9cdd6'; x.fillRect(0, 0, 128, 3); x.fillRect(0, 0, 3, 128); x.fillStyle = '#d9dce3'; x.fillRect(0, 63, 128, 2); x.fillRect(63, 0, 2, 128); }
  const tileTex = new THREE.CanvasTexture(tile); tileTex.wrapS = tileTex.wrapT = THREE.RepeatWrapping; tileTex.repeat.set(100, 100); tileTex.colorSpace = THREE.SRGBColorSpace; tileTex.anisotropy = R.capabilities.getMaxAnisotropy();
  const fade = document.createElement('canvas'); fade.width = fade.height = 256; { const x = fade.getContext('2d'), g = x.createRadialGradient(128, 128, 0, 128, 128, 128); g.addColorStop(0, '#fff'); g.addColorStop(.55, '#fff'); g.addColorStop(1, '#000'); x.fillStyle = g; x.fillRect(0, 0, 256, 256); }
  const plate = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.MeshStandardMaterial({ map: tileTex, alphaMap: new THREE.CanvasTexture(fade), transparent: true, roughness: .92, metalness: 0, depthWrite: true }));
  plate.rotation.x = -Math.PI / 2; plate.position.y = -.004; plate.renderOrder = -5; plate.userData.editorOnly = true; scene.add(plate);
  // brand the floor grid: cyan centre lines, navy cells
  const tint = (g, a, b) => { const col = g?.geometry?.attributes?.color; if (!col) return; const A = new THREE.Color(a), Bc = new THREE.Color(b), n = col.count, half = n / 2;
    for (let i = 0; i < n; i++) { const c = col.getX(i) > .9 ? A : Bc; col.setXYZ(i, c.r, c.g, c.b); } col.needsUpdate = true; return half; };
  // GridHelper bakes colour per vertex; the centre lines are the ones that were orange (r=1, g≈.48)
  [ctx.grid].forEach(g => tint(g, '#00d4ff', '#5b6aa8'));
  scene.children.filter(c => c.isGridHelper && c !== ctx.grid).forEach(g => tint(g, '#00d4ff', '#5b6aa8'));
  function env() {
    const c = SKYCOL[S.sky] || (() => { const b = new THREE.Color(S.bg); return ['#' + b.clone().multiplyScalar(.55).getHexString(), '#' + b.clone().lerp(new THREE.Color('#ffffff'), .25).getHexString(), '#' + b.getHexString(), '#' + b.clone().lerp(new THREE.Color('#7f8aa8'), .5).getHexString()]; })();
    dome.material.uniforms.top.value.set(c[0]); dome.material.uniforms.hor.value.set(c[1]); dome.material.uniforms.bot.value.set(c[2]); dome.visible = S.skyDome !== false;
    plate.material.color.set(c[3]); plate.visible = S.baseplate !== false; plate.receiveShadow = false;
    if (scene.fog) scene.fog.color.set(c[1]);
    if (ctx.ground) ctx.ground.material.opacity = plate.visible ? .34 : .28;
    if (tc) tc.setRotationSnap(S.snapOn && S.rotSnapOn !== false ? rad(S.rotSnap || 15) : null);
    snapOn.checked = !!S.snapOn; rotOn.checked = S.rotSnapOn !== false; moveStep.firstChild.value = S.snap; rotStep.firstChild.value = S.rotSnap;
    [twoD, shadowB, skyB, plateB].forEach(b => b._sync());
  }
  bus.on('settings', env); bus.on('project-loaded', env); env();
  bus.on('frame', () => { dome.position.copy(camera.getWorldPosition(dome.position)); });

  /* ---------- draw modes (shaded, wireframe, clay, normals) ---------- */
  const M = { wire: new THREE.MeshBasicMaterial({ color: 0x7de9ff, wireframe: true }), clay: new THREE.MeshStandardMaterial({ color: 0xc3c8d6, roughness: .75, metalness: 0 }), normals: new THREE.MeshNormalMaterial(),
    over: new THREE.MeshBasicMaterial({ color: 0x0b1020, wireframe: true, transparent: true, opacity: .45 }) };
  const raw = R.render.bind(R);
  const swap = (m, f) => { const keep = []; ctx.world.traverse(o => { if (o.isMesh) { keep.push([o, o.material]); o.material = m; } }); try { f(); } finally { keep.forEach(([o, mat]) => o.material = mat); } };
  R.render = (s, c) => {
    if (s !== scene || shade === 'shaded' || R.xr.isPresenting) return raw(s, c);
    if (shade === 'shadedwire') { raw(s, c); const ac = R.autoClear, su = R.shadowMap.autoUpdate; R.autoClear = false; R.shadowMap.autoUpdate = false; swap(M.over, () => raw(ctx.world, c)); R.autoClear = ac; R.shadowMap.autoUpdate = su; return; }
    const gv = ctx.ground.visible; if (shade !== 'clay') ctx.ground.visible = false; swap(M[shade], () => raw(s, c)); ctx.ground.visible = gv;
  };

  /* ---------- gizmos: handles, selection box, axis gizmo, stats ---------- */
  const sel = scene.children.find(c => c.type === 'Box3Helper');
  if (sel) sel.material.color?.set('#00d4ff');
  function applyGz() { const th = tc && tc.getHelper ? tc.getHelper() : null; if (th) th.visible = gz.handles; if (sel) sel.material.opacity = gz.box ? 1 : 0, sel.material.transparent = !gz.box; giz.hidden = !gz.axis; stats.hidden = !gz.stats; }
  const giz = h('canvas', { id: 'nx-gizmo', width: 192, height: 192, 'data-tip': 'Click an axis to look along it. Click the centre for the starting view.', 'aria-label': 'View axis gizmo', role: 'img' });
  const gizLbl = h('div', { id: 'nx-gizlbl' }); const stats = h('div', { id: 'nx-stats', 'aria-live': 'off' });
  B.append(giz, stats); giz.after(gizLbl);
  const AX = [[new THREE.Vector3(1, 0, 0), '#ff4d6d', 'X'], [new THREE.Vector3(0, 1, 0), '#4ef0a0', 'Y'], [new THREE.Vector3(0, 0, 1), '#3da9ff', 'Z']];
  const q = new THREE.Quaternion(), v = new THREE.Vector3(); let ends = [];
  function drawGiz() { if (giz.hidden) return; const x = giz.getContext('2d'), s = 2, cx = 48 * s, r = 32 * s; x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, 192, 192);
    x.fillStyle = 'rgba(10,12,28,.55)'; x.beginPath(); x.arc(cx, cx, 46 * s, 0, 7); x.fill(); x.strokeStyle = 'rgba(125,233,255,.25)'; x.lineWidth = 2; x.stroke();
    q.copy(camera.quaternion).invert(); ends = [];
    AX.forEach(([a, col, n]) => [1, -1].forEach(sg => { v.copy(a).multiplyScalar(sg).applyQuaternion(q); ends.push({ x: cx + v.x * r, y: cx - v.y * r, z: v.z, col, n, sg, a }); }));
    ends.sort((p, q2) => p.z - q2.z).forEach(e => { if (e.sg > 0) { x.strokeStyle = e.col; x.lineWidth = 4; x.beginPath(); x.moveTo(cx, cx); x.lineTo(e.x, e.y); x.stroke(); }
      x.beginPath(); x.arc(e.x, e.y, e.sg > 0 ? 13 : 9, 0, 7); if (e.sg > 0) { x.fillStyle = e.col; x.fill(); x.fillStyle = '#05070f'; x.font = '600 15px Geist, system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(e.n, e.x, e.y + 1); } else { x.fillStyle = 'rgba(10,12,28,.9)'; x.fill(); x.strokeStyle = e.col; x.lineWidth = 3; x.stroke(); } });
    gizLbl.textContent = S.mode2d ? '2D' : 'Persp'; }
  function viewAxis(dir) { const t = ctx.controls.target, d = Math.max(4, camera.position.distanceTo(t)); camera.position.copy(t).addScaledVector(dir.clone().normalize(), d); if (Math.abs(dir.y) > .99) camera.position.z += .01; ctx.controls.update(); }
  giz.addEventListener('click', e => { const r = giz.getBoundingClientRect(), px = (e.clientX - r.left) * 192 / r.width, py = (e.clientY - r.top) * 192 / r.height;
    if (Math.hypot(px - 96, py - 96) < 14) { $('v-home').click(); return; } let best = null, bd = 30; ends.forEach(en => { const dd = Math.hypot(px - en.x, py - en.y); if (dd < bd) { bd = dd; best = en; } }); if (best && !S.mode2d) viewAxis(best.a.clone().multiplyScalar(best.sg)); });
  let fT = 0, fN = 0, fAcc = 0, last = performance.now(); bus.on('frame', () => { drawGiz(); const now = performance.now(); fN++; fAcc += (now - last) / 1000; last = now; if (gz.stats && now - fT > 500) { const i = R.info.render;
    stats.replaceChildren(h('b', null, Math.round(fN / Math.max(fAcc, 1e-3)) + ' fps'), h('span', null, (fAcc / Math.max(fN, 1) * 1000).toFixed(1) + ' ms'), h('span', null, ctx.things().length + ' objects'), h('span', null, i.triangles.toLocaleString() + ' tris'), h('span', null, i.calls + ' draws'), ctx.playing ? h('span', null, 'time ×' + ctx.timeScale.toFixed(2) + (ctx.paused ? ' · paused' : '')) : null); fT = now; fN = 0; fAcc = 0; } });
  applyGz();
}

const wait = () => window.nexus && window.nexus.tc && window.nexus.dock ? start(window.nexus) : setTimeout(wait, 30);
wait();
