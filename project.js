// Project save/load, export, autosave, shared-world snapshots and the starter demo world.
import * as THREE from 'three';
import { clone as skClone } from 'three/addons/utils/SkeletonUtils.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { procTexture } from './assets.js';

export function initProject(ctx) {
  const { $, bus } = ctx;
  ctx.project = { cameras: [], story: { beats: [], auto: false, start: '' } };

  /* ---------- materials ---------- */
  const matsOf = ctx.matsOf = o => { const s = []; o.traverse(c => { if (c.isMesh || c.isPoints || c.isLine) [].concat(c.material).forEach(m => m && !s.includes(m) && s.push(m)); }); return s; };
  const hex = c => '#' + c.getHexString();
  const serMat = m => ({ c: m.color ? hex(m.color) : null, e: m.emissive ? hex(m.emissive) : null, ei: m.emissiveIntensity, m: m.metalness, r: m.roughness, o: m.opacity, w: !!m.wireframe, d: m.side === THREE.DoubleSide,
    meta: m.userData && Object.keys(m.userData).length ? m.userData : undefined });
  const applyMat = ctx.applyMatData = (m, d) => {
    if (d.c && m.color) m.color.set(d.c); if (d.e && m.emissive) m.emissive.set(d.e); if (d.ei !== undefined && m.emissive) m.emissiveIntensity = d.ei;
    if (d.m !== undefined && 'metalness' in m) m.metalness = d.m; if (d.r !== undefined && 'roughness' in m) m.roughness = d.r;
    if (d.o !== undefined) { m.opacity = d.o; m.transparent = d.o < 1 || m.transparent; } m.wireframe = !!d.w; m.side = d.d ? THREE.DoubleSide : THREE.FrontSide;
    if (d.meta) { m.userData = d.meta; if (d.meta.proc) { const t = procTexture(d.meta.proc); t.repeat.set(d.meta.rep || 1, d.meta.rep || 1); m.map = t; } }
    m.needsUpdate = true;
  };

  /* ---------- objects ---------- */
  const lightOf = o => { let l = null; o.traverse(c => { if (c.isLight && !l) l = c; }); return l; };
  ctx.lightOf = lightOf;
  ctx.serializeObject = o => {
    const d = { nid: o.userData.nid, asset: o.userData.assetId, name: o.name, pos: o.position.toArray(), rot: [o.rotation.x, o.rotation.y, o.rotation.z], scale: o.scale.toArray(), visible: o.visible,
      role: o.userData.role, beh: o.userData.beh, text: o.userData.text, keys: o.userData.keys, autoClip: o.userData.autoClip, mats: matsOf(o).map(serMat) };
    const l = lightOf(o); if (l) d.light = { c: hex(l.color), i: l.intensity, d: l.distance };
    return d;
  };
  ctx.applyObjectData = (o, d) => {
    if (d.name) o.name = ctx.uniqueName(d.name, o); if (d.pos) o.position.set(...d.pos); if (d.rot) o.rotation.set(...d.rot); if (d.scale) o.scale.set(...d.scale);
    if (d.visible !== undefined) o.visible = d.visible; Object.assign(o.userData, { role: d.role ?? o.userData.role, beh: d.beh ?? o.userData.beh, keys: d.keys, autoClip: d.autoClip });
    if (d.text !== undefined && d.text !== o.userData.text) { o.userData.text = d.text; ctx.applyText(o); }
    if (d.mats) matsOf(o).forEach((m, i) => d.mats[i] && applyMat(m, d.mats[i]));
    const l = lightOf(o); if (l && d.light) { l.color.set(d.light.c); l.intensity = d.light.i; if (d.light.d !== undefined) l.distance = d.light.d; }
    bus.emit('transform', o);
  };
  ctx.createFromData = d => {
    if (!d.asset) return null; const o = ctx.addAsset(d.asset, { nid: d.nid, name: d.name, pos: d.pos, silent: true }); if (!o) return null; ctx.applyObjectData(o, d); return o;
  };

  /* ---------- file helpers ---------- */
  ctx.download = async (name, blob) => {
    let dl = null; try { dl = window.claude && await window.claude.use('downloads'); } catch (e) { dl = null; }
    if (dl) {
      for (const make of [() => blob, async () => new Uint8Array(await blob.arrayBuffer())]) {
        try { await dl.save({ filename: name, data: await make() }); return true; }
        catch (e) { if (e && /cancel|declin|denied|reject/i.test(String(e.message || e) + (e.code || ''))) return false; }
      }
    }
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); return true;
  };
  const b64 = ab => { let s = ''; const u = new Uint8Array(ab), n = 0x8000; for (let i = 0; i < u.length; i += n) s += String.fromCharCode.apply(null, u.subarray(i, i + n)); return btoa(s); };
  const unb64 = s => { const bin = atob(s), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u.buffer; };
  const exportGLB = (obj, anims = []) => new Promise((res, rej) => new GLTFExporter().parse(obj, res, rej, { binary: true, animations: anims, onlyVisible: false, maxTextureSize: 2048 }));

  /* ---------- project ---------- */
  ctx.serializeProject = async ({ glb = true } = {}) => {
    const objects = [];
    for (const o of ctx.things()) {
      const d = ctx.serializeObject(o);
      if (o.userData.imported) {
        d.imported = true; d.file = o.userData.file;
        if (glb) { try { const c = skClone(o); c.position.set(0, 0, 0); c.rotation.set(0, 0, 0); c.scale.set(1, 1, 1); d.glb = b64(await exportGLB(c, ctx.clipsOf.get(o) || [])); } catch (e) { ctx.log('warn', `Couldn't embed ${o.name}: ${e.message}`); } }
        else continue;
      }
      objects.push(d);
    }
    const s = ctx.settings;
    return { format: 'nexus-1', name: $('proj-name').value, settings: { ...s }, objects, blocks: ctx.blocks.save(), js: $('js-code').value, vibe: ctx.vibe ? ctx.vibe.source : '', story: ctx.project.story, cameras: ctx.project.cameras, buildmap: ctx.project.buildmap || null, board: ctx.project.board || null, art: ctx.project.art || null, lore: ctx.project.lore || null, storyboard: ctx.project.storyboard || null, script: ctx.project.script || null, design: ctx.project.design || null, remixOf: ctx.project.remixOf || null, arcadeId: ctx.project.arcadeId || null, song: ctx.project.song || null, video: ctx.project.video || null,
      view: { p: ctx.camera.position.toArray(), t: ctx.controls.target.toArray() } };
  };
  ctx.clearWorld = () => { ctx.stopPlay(); ctx.rt.setPreview(false); ctx.select(null); ctx.things().forEach(o => ctx.removeObject(o, { silent: true })); ctx.clearHistory(); };
  ctx.loadProject = async (p, { quiet = false } = {}) => {
    if (!p || !String(p.format).startsWith('nexus')) throw new Error('unknown format');
    ctx.clearWorld(); $('proj-name').value = p.name || 'My Space Story'; Object.assign(ctx.settings, p.settings || {}); ctx.applySettings();
    ctx.project.cameras = p.cameras || []; ctx.project.buildmap = p.buildmap || null; ctx.project.board = p.board || null; ctx.project.art = p.art || null; ctx.project.lore = p.lore || null; ctx.project.storyboard = p.storyboard || null; ctx.project.script = p.script || null; ctx.project.design = p.design || null; ctx.project.remixOf = p.remixOf || null; ctx.project.arcadeId = p.arcadeId || null; ctx.project.song = p.song || null; ctx.project.video = p.video || null; ctx.project.story = p.story || { beats: [], auto: false, start: '' };
    for (const d of p.objects || []) {
      if (d.imported && d.glb) {
        try {
          const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js'); const g = await new Promise((res, rej) => new GLTFLoader().parse(unb64(d.glb), '', res, rej));
          const o = ctx.addImported(g.scene, g.animations, d.name, { silent: true, nid: d.nid, normalize: false, restore: true, file: d.file }); ctx.applyObjectData(o, d);
        } catch (e) { ctx.log('warn', `Couldn't restore ${d.name}: ${e.message}`); }
      } else ctx.createFromData(d);
    }
    $('js-code').value = p.js || ''; if (ctx.vibe) ctx.vibe.source = p.vibe || ''; ctx.blocks.load(p.blocks); bus.emit('project-loaded');
    if (p.view) { ctx.camera.position.set(...p.view.p); ctx.controls.target.set(...p.view.t); }
    ctx.clearHistory(); if (!quiet) ctx.toast('Project loaded');
  };
  $('btn-save').onclick = async () => {
    try { const p = await ctx.serializeProject(); const name = ($('proj-name').value || 'world').replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-') || 'world';
      if (await ctx.download(name + '.nexus.json', new Blob([JSON.stringify(p)], { type: 'application/json' }))) ctx.toast('Project saved — open it any time with Import.'); }
    catch (e) { ctx.toast('Save failed: ' + e.message, { err: true }); }
  };
  $('btn-import').onclick = () => $('file-in').click();
  $('file-in').onchange = e => { ctx.importFiles(e.target.files); e.target.value = ''; };
  $('btn-export').onclick = async () => {
    try {
      const g = new THREE.Group(); g.name = 'NexusWorld'; ctx.things().forEach(o => { if (o.visible) g.add(skClone(o)); });
      if (!g.children.length) return ctx.toast('Nothing to export yet — add some objects first.', { err: true });
      const buf = await exportGLB(g); if (await ctx.download(($('proj-name').value || 'world').replace(/\W+/g, '-') + '.glb', new Blob([buf], { type: 'model/gltf-binary' }))) ctx.toast('Exported GLB — open it in any 3D viewer, or on a phone for AR.');
    } catch (e) { ctx.toast('Export failed: ' + e.message, { err: true }); }
  };

  /* ---------- autosave ---------- */
  let timer = 0, warned = false; const KEY = 'nexus.autosave.v1', BIGKEY = 'nexus.autosave.big';
  // Small projects autosave to localStorage. Ones with many pictures are too big for it, so they go to the browser's larger store instead of silently not saving.
  const bigDb = () => new Promise((res, rej) => { const r = indexedDB.open('nexus-autosave', 1); r.onupgradeneeded = () => r.result.createObjectStore('p'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  const bigPut = async s => { const d = await bigDb(); await new Promise((res, rej) => { const tx = d.transaction('p', 'readwrite'); tx.objectStore('p').put(s, 'last'); tx.oncomplete = res; tx.onerror = () => rej(tx.error); }); };
  const bigGet = async () => { try { const d = await bigDb(); return await new Promise(res => { const q = d.transaction('p').objectStore('p').get('last'); q.onsuccess = () => res(q.result || null); q.onerror = () => res(null); }); } catch (e) { return null; } };
  ctx.hasWork = p => !!(p && ((p.objects && p.objects.length) || p.design || p.art || p.board || p.song || p.video || p.storyboard || (p.script && p.script.lines && p.script.lines.length) || p.lore || (p.story && p.story.beats && p.story.beats.length)));
  const dirty = () => { if (ctx.playing || ctx.booting) return; clearTimeout(timer); timer = setTimeout(async () => { let s; try { s = JSON.stringify(await ctx.serializeProject({ glb: false })); } catch (e) { return; }
    try { if (s.length >= 4e6) throw new Error('big'); localStorage.setItem(KEY, s); localStorage.removeItem(BIGKEY); warned = false; }
    catch (e) { try { await bigPut(s); localStorage.setItem(BIGKEY, '1'); warned = false; } catch (e2) { if (!warned) { warned = true; ctx.toast('This project is too big to save automatically in this browser. Use File, then Save project file, so you do not lose it.', { err: true, ms: 9000 }); } } } }, 1500); };
  bus.on('changed', dirty); bus.on('settings', dirty); ['js-code', 'proj-name'].forEach(id => $(id).addEventListener('input', dirty));

  /* ---------- demo world ---------- */
  ctx.buildDemo = async () => {
    ctx.clearWorld(); $('proj-name').value = 'Station Nexus — demo'; ctx.applySettings('lab');
    const A = (id, x, y, z, o = {}) => ctx.addAsset(id, { pos: [x, y, z], silent: true, ...o });
    for (const i of [-1, 0, 1]) for (const j of [-1, 0, 1]) A('floor', i * 4, 0, j * 4);
    [-4, 0, 4].forEach(x => A('wall', x, 0, -6)); [-4, 0, 4].forEach(z => A('wall', -6, 0, z, { rot: [0, Math.PI / 2, 0] })); [-4, 0, 4].forEach(z => A('glasswall', 6, 0, z, { rot: [0, Math.PI / 2, 0] }));
    A('desk', -4, 0, -5.2); A('chair', -4, 0, -3.9, { rot: [0, Math.PI, 0] }); A('terminal', 3.3, 0, -5.3); A('rack', 5.2, 0, -5.2); A('bigscreen', 0, 0, -5.8);
    A('plant', -5.2, 0, -5.2); A('plant', 5.3, 0, 5.3); A('lamp', -5.2, 0, 2); A('pointlight', 0, 3, 0); A('table', 0, 0, -2.6); A('sofa', -3.5, 0, 0.5, { rot: [0, Math.PI / 2, 0] });
    A('robot', 2.5, 0, -0.8, { name: 'Robo', rot: [0, -.6, 0] }); A('alien', -3.2, 0, 3, { name: 'Zork' }).userData.beh = [{ type: 'dance' }];
    [[-2, -1], [3.2, 3.2], [-4.5, 3.8], [0.2, 4.4]].forEach(([x, z]) => A('coin', x, 0, z)); const crate = A('crate', 4.6, 0, -2.4); A('coin', 4.6, 1.0, -2.4);
    A('hazard', 1, 0, 1.5); A('hazard', -1.5, 0, -1.3); A('flag', 4.8, 0, 4.8, { name: 'Goal Flag' }); A('player', -4.8, 0, 4.8, { rot: [0, Math.PI * .75, 0] });
    A('planet', -16, 3, -28, { scale: [2, 2, 2] }); A('crystal', 5.4, 0, 1.4); A('crystal', -5.4, 0, -2.5, { scale: [.8, .8, .8] });
    const B = ctx.blockApi.blockJSON;
    ctx.blocks.load({ blocks: { languageVersion: 0, blocks: [
      { ...B('ev_start', {}, { DO: B('g_msg', {}, { T: 'Collect every energy coin, avoid the lasers, then reach the green flag!', S: 4 }, B('g_timer', { W: 'start' })) }), x: 30, y: 30 },
      { ...B('ev_click', { OBJ: 'Robo' }, { DO: B('s_play', { S: 'blip' }, {}, B('l_say', { OBJ: 'Robo' }, { T: 'Beep boop! Jump with Space — Zork is dancing again.', S: 2.5 })) }), x: 30, y: 230 },
      { ...B('ev_msg', { MSG: 'all-collected' }, { DO: B('g_msg', {}, { T: 'All coins found! Now run to the flag.', S: 3 }) }), x: 420, y: 30 },
    ] } });
    $('js-code').value = `// JavaScript runs together with your blocks when you press Run.\n// Try it: press E while playing.\nonKey('e', async () => {\n  sound('powerup');\n  await obj('Zork').say('You pressed E!', 2);\n  obj('Zork').spin('y', 360, 1);\n});\n`;
    if (ctx.vibe) ctx.vibe.source = '# Vibe: plain sentences that become the same 3D actions as blocks.\n# Press Run, then click Zork.\nwhen Zork is clicked\n  play sound blip\n  Zork spins y 360 in 1s\n  Zork says "Wheee!" for 1.5s\n\n# Try Describe to have Claude write more.\n';
    ctx.project.cameras = [{ id: 'cam1', name: 'Overview', pos: [10, 8, 12], target: [0, 1, 0] }, { id: 'cam2', name: 'Meet Robo', pos: [4.6, 1.9, 2.4], target: [2.5, 1.3, -0.8] }];
    ctx.project.story = { auto: true, start: 'b1', beats: [
      { id: 'b1', title: 'Welcome', speaker: 'Robo', text: 'Welcome aboard Station Nexus, Cadet! The reactor glitched and our energy coins scattered everywhere.', cam: 'cam2', next: 'b2', choices: [] },
      { id: 'b2', title: 'The ask', speaker: 'Robo', text: 'Will you help me collect them?', cam: '', next: '', choices: [{ label: "Yes, let's go!", goto: 'b3' }, { label: 'Tell me more', goto: 'b4' }] },
      { id: 'b4', title: 'More info', speaker: 'Robo', text: 'There are five coins. Avoid the red lasers, and when you have them all, run to the green flag.', cam: '', next: 'b2', choices: [] },
      { id: 'b3', title: 'Go!', speaker: 'Robo', text: 'Brilliant! WASD to move, Space to jump, drag the mouse to look around.', cam: '', next: '', choices: [] },
    ] };
    ctx.camera.position.set(10, 8, 12); ctx.controls.target.set(0, 1, 0); ctx.clearHistory(); bus.emit('project-loaded'); bus.emit('changed');
  };
  ctx.newProject = () => { ctx.clearWorld(); $('proj-name').value = 'My Project'; ctx.project.cameras = []; ctx.project.buildmap = null; ctx.project.board = null; ctx.project.art = null; ctx.project.lore = null; ctx.project.storyboard = null; ctx.project.script = null; ctx.project.design = null; ctx.project.remixOf = null; ctx.project.arcadeId = null; ctx.project.song = null; ctx.project.video = null; ctx.settings.scene = 'studio'; ctx.settings.mode2d = false; ctx.project.story = { beats: [], auto: false, start: '' }; $('js-code').value = ''; if (ctx.vibe) ctx.vibe.source = ''; ctx.blocks.load(null); ctx.applySettings('lab'); bus.emit('project-loaded'); bus.emit('changed'); };

  ctx.boot = async () => {
    ctx.booting = true;
    try {
      const saved = localStorage.getItem(BIGKEY) ? (await bigGet()) || localStorage.getItem(KEY) : localStorage.getItem(KEY);
      if (saved) { const p = JSON.parse(saved); if (ctx.hasWork(p)) { await ctx.loadProject(p, { quiet: true }); ctx.toast('Restored your last session.', { action: { label: 'Start fresh', fn: () => ctx.newProject() } }); ctx.booting = false; return; } }
    } catch (e) { /* ignore bad autosave */ }
    await ctx.buildDemo(); ctx.booting = false; ctx.toast('Welcome! This is a demo world — press Run to play it, or drag assets in from the left.', { ms: 7000 });
  };
}
