// Parallax layers for 2D levels (3D & Games, 2D mode). Pictures behind and in front of the play plane that scroll at their
// own speeds. The six ideas carry the names the Core Pathways Game Designer lesson uses:
//   Scroll factor            each layer's speed: 0 = fixed sky, 1 = moves with the ground, above 1 = foreground
//   Zoom parallax            a camera zoom where near layers grow more than far ones
//   Foreground layers        in front of the play plane, faster than the ground, never in the way, fade when the player is behind
//   Chunk recycling          only the layer tiles and level pieces near the camera are drawn; the rest wait to be reused
//   Atmospheric perspective  haze that makes far layers paler, by hand or automatically by distance
//   Seamless tiling          every layer repeats side by side (and top to bottom if asked); "Make seamless" hides the join
// Data: saved with each level, in ctx.plus.data.game2d.levels[n].px = { layers: [...], autoHaze, hazeColor, hazeMax, zoom, zoomKey, zoomGoal }
// (so it travels in the project file, versions and Arcade exports). Live share mirrors it through the shared part "gpx".
import * as THREE from 'three';
import { h } from './ui.js';
import { popMenu } from './commands.js';
import { makeSeamless, repeatPreview } from './seamless.js';

export const PX_IDEAS = [
  ['Scroll factor', 'Each layer moves at its own speed. 0 stays still like a far sky, 1 moves with the ground, more than 1 rushes past in front.'],
  ['Zoom parallax', 'When the camera zooms, near layers grow more than far ones, so the scene feels deep. Press Z in Play, or zoom near the goal.'],
  ['Foreground layers', 'Layers with a scroll factor above 1 sit in front of the play plane. They never block play, and can fade when the player walks behind them.'],
  ['Chunk recycling', 'Only the pieces near the camera are drawn. Tiles that scroll off screen are reused for the ones coming on. Tick Show chunks to watch it.'],
  ['Atmospheric perspective', 'Far away things look paler and closer to the sky colour. Give each layer some haze, or let Auto haze do it by distance.'],
  ['Seamless tiling', 'Each layer repeats side by side. Make seamless slides the picture and blends the join so you cannot see where copies meet.']
];
const HEX = /^#[0-9a-f]{6}$/i, CHUNK = 8, MAXL = 10, C0Y = 4;
const num = (v, a, b, d) => { v = +v; return Number.isFinite(v) ? Math.max(a, Math.min(b, v)) : d; };
const uid = () => Math.random().toString(36).slice(2, 9);
const cleanLayer = l => ({ id: /^[\w-]{1,12}$/.test(l && l.id) ? l.id : uid(), name: String((l && l.name) || 'Layer').slice(0, 30), img: l && typeof l.img === 'string' && l.img.startsWith('data:image/') ? l.img : '', src: String((l && l.src) || '').slice(0, 40),
  factor: num(l && l.factor, 0, 2, .5), y: num(l && l.y, -20, 40, 0), height: num(l && l.height, 1, 60, 10), offX: num(l && l.offX, -200, 200, 0), repeatY: !!(l && l.repeatY), haze: num(l && l.haze, 0, 1, 0), hazeColor: HEX.test(l && l.hazeColor) ? l.hazeColor : '#c3cce6',
  fade: !(l && l.fade === false), opacity: num(l && l.opacity, .1, 1, 1), hidden: !!(l && l.hidden) });
export const cleanPx = p => { p = p && typeof p === 'object' ? p : {}; return { layers: (Array.isArray(p.layers) ? p.layers : []).slice(0, MAXL).map(cleanLayer), autoHaze: !!p.autoHaze, hazeColor: HEX.test(p.hazeColor) ? p.hazeColor : '#c3cce6', hazeMax: num(p.hazeMax, 0, 1, .55), zoom: num(p.zoom, 1, 2, 1.4), zoomKey: p.zoomKey !== false, zoomGoal: !!p.zoomGoal }; };
export const hazeOf = (px, l) => (l.factor > 1 ? 0 : px.autoHaze ? px.hazeMax * (1 - Math.min(1, l.factor)) : l.haze);
const hazeColOf = (px, l) => (px.autoHaze ? px.hazeColor : l.hazeColor);
const cv = (w, hh) => { const c = document.createElement('canvas'); c.width = Math.max(1, w | 0); c.height = Math.max(1, hh | 0); return c; };
// a picture for a layer: at most 1024 wide and 512 high, kept as WebP (PNG where WebP is missing), see-through parts kept
export function layerImage(src) { const k = Math.min(1, 1024 / src.width, 512 / src.height), c = cv(Math.round(src.width * k), Math.round(src.height * k)); c.getContext('2d').drawImage(src, 0, 0, c.width, c.height); const w = c.toDataURL('image/webp', .86); return w.startsWith('data:image/webp') ? w : c.toDataURL('image/png'); }

/* ---------- the example: five original layers, painted here so it works offline ---------- */
function wrap(g, W, fn) { for (const dx of [-W, 0, W]) { g.save(); g.translate(dx, 0); fn(); g.restore(); } }
function exampleLayers() {
  const sky = cv(1024, 512), s = sky.getContext('2d'); { const gr = s.createLinearGradient(0, 0, 0, 512); gr.addColorStop(0, '#1d3557'); gr.addColorStop(.55, '#6a5d9e'); gr.addColorStop(1, '#f4b393'); s.fillStyle = gr; s.fillRect(0, 0, 1024, 512);
    s.fillStyle = 'rgba(255,236,200,.9)'; s.beginPath(); s.arc(700, 330, 58, 0, 7); s.fill(); s.fillStyle = 'rgba(255,236,200,.18)'; s.beginPath(); s.arc(700, 330, 110, 0, 7); s.fill();
    s.fillStyle = 'rgba(255,255,255,.16)'; wrap(s, 1024, () => { [[120, 140, 180], [420, 90, 240], [860, 170, 200]].forEach(([x, y, w]) => { s.beginPath(); s.ellipse(x, y, w / 2, 16, 0, 0, 7); s.fill(); s.beginPath(); s.ellipse(x + w * .2, y - 12, w / 3, 14, 0, 0, 7); s.fill(); }); });
    s.fillStyle = '#fff'; for (let i = 0; i < 60; i++) { s.globalAlpha = .25 + (i % 4) * .15; s.fillRect((i * 173) % 1024, (i * 59) % 200, 2, 2); } s.globalAlpha = 1; }
  const ridge = (W, H, col, pts, base) => { const c = cv(W, H), g = c.getContext('2d'); g.fillStyle = col; wrap(g, W, () => { g.beginPath(); g.moveTo(0, H); pts.forEach(([x, y]) => g.lineTo(x * W, y * H)); g.lineTo(W, H); g.closePath(); g.fill(); }); if (base) base(g, W, H); return c; };
  const far = ridge(1024, 256, '#5b5a8f', [[0, .55], [.08, .3], [.15, .42], [.24, .12], [.33, .4], [.41, .28], [.5, .5], [.58, .2], [.67, .38], [.75, .1], [.84, .36], [.92, .26], [1, .55]]);
  const mid = ridge(1024, 256, '#2f5d62', [[0, .6], [.12, .45], [.25, .55], [.38, .4], [.5, .58], [.62, .44], [.75, .56], [.88, .42], [1, .6]], (g, W, H) => { g.fillStyle = '#2f5d62';
    [[.2, .45], [.66, .44]].forEach(([x, y]) => wrap(g, W, () => { const X = x * W, Y = y * H; g.fillRect(X - 9, Y - 70, 18, 72); g.beginPath(); g.moveTo(X - 16, Y - 70); g.lineTo(X, Y - 96); g.lineTo(X + 16, Y - 70); g.fill(); g.fillStyle = 'rgba(255,214,120,.85)'; g.fillRect(X - 3, Y - 60, 6, 9); g.fillStyle = '#2f5d62'; })); });
  const near = cv(1024, 256), n = near.getContext('2d'); n.fillStyle = '#1f3b2f'; wrap(n, 1024, () => { n.fillRect(0, 200, 1024, 56); for (let i = 0; i < 11; i++) { const x = i * 94 + 20, r = 38 + (i * 13) % 26, y = 170 - (i * 17) % 40; n.fillRect(x - 5, y, 10, 256 - y); n.beginPath(); n.arc(x, y, r, 0, 7); n.arc(x - r * .6, y + 14, r * .7, 0, 7); n.arc(x + r * .6, y + 12, r * .72, 0, 7); n.fill(); } });
  const fg = cv(1024, 256), f = fg.getContext('2d'); f.strokeStyle = '#13261c'; f.fillStyle = '#13261c'; f.lineCap = 'round';
  wrap(f, 1024, () => { for (let i = 0; i < 70; i++) { const x = (i * 37) % 1024, hh = 40 + (i * 29) % 70, lean = ((i * 7) % 9 - 4) * 4; f.lineWidth = 4 + i % 3; f.beginPath(); f.moveTo(x, 256); f.quadraticCurveTo(x + lean, 256 - hh * .6, x + lean * 2, 256 - hh); f.stroke(); }
    [[180, 1], [610, -1], [890, 1]].forEach(([x, d]) => { f.save(); f.translate(x, 256); f.rotate(d * .35); f.beginPath(); f.moveTo(0, 0); f.quadraticCurveTo(d * 60, -120, d * 20, -200); f.quadraticCurveTo(-d * 30, -110, 0, 0); f.fill(); f.restore(); }); });
  return [
    { name: 'Dusk sky', img: sky, factor: 0, y: -6, height: 34 },
    { name: 'Far peaks', img: far, factor: .15, y: -1, height: 12 },
    { name: 'Tower hills', img: mid, factor: .4, y: -1, height: 9 },
    { name: 'Near wood', img: near, factor: .7, y: -1.2, height: 7 },
    { name: 'Tall grass', img: fg, factor: 1.35, y: -1.6, height: 5, fade: true }
  ];
}

export function initParallax(ctx) {
  const { bus } = ctx, G = () => ctx.game2d;
  const still = () => document.body.classList.contains('motion-off') || matchMedia('(prefers-reduced-motion: reduce)').matches;
  const levels = () => (ctx.plus && ctx.plus.data && ctx.plus.data.game2d && Array.isArray(ctx.plus.data.game2d.levels) ? ctx.plus.data.game2d.levels : null);
  const shown = () => { const g = G(); return g && g.shown ? g.shown() : 0; };
  const levelObj = n => { const L = levels(); return L ? L[n == null ? shown() : n] || null : null; };
  const pxOf = n => { const l = levelObj(n); return l && l.px ? cleanPx(l.px) : null; };
  const active = () => !!(ctx.settings.mode2d && levels() && pxOf() && pxOf().layers.length);

  /* ---------- editing, undo and live share ---------- */
  let before = null, beforeN = -1, applying = false;
  const setPx = (n, px, quiet) => { const l = levelObj(n); if (!l) return; if (px && px.layers && px.layers.length + (px.autoHaze ? 1 : 0) >= 0) l.px = cleanPx(px); else delete l.px; rebuildSoon(); if (G() && G().redrawBackdrop) G().redrawBackdrop(); if (!quiet) draw(); };
  const begin = () => { if (before == null) { before = JSON.stringify(levelObj() && levelObj().px ? levelObj().px : null); beforeN = shown(); } };
  const commit = () => { if (before == null) return; const n = beforeN, b = before, a = JSON.stringify(levelObj(n) && levelObj(n).px ? levelObj(n).px : null); before = null; if (a === b) return;
    ctx.pushCmd({ undo: () => { setPx(n, JSON.parse(b)); mirror(); bus.emit('changed'); }, redo: () => { setPx(n, JSON.parse(a)); mirror(); bus.emit('changed'); } }); mirror(); bus.emit('changed'); };
  const edit = (fn, live) => { if (!levelObj()) return; begin(); const px = cleanPx(levelObj().px); fn(px); levelObj().px = px; rebuildSoon(); if (G() && G().redrawBackdrop) G().redrawBackdrop(); if (!live) { commit(); draw(); } };
  // live share: a mirror of every level's layers in ctx.project.gpx, which share.js keeps in step for everyone in the session
  const mirror = () => { if (applying) return; const L = levels(); if (!L) return; ctx.project.gpx = { levels: L.map((l, i) => ({ id: 'l' + i, px: l.px ? cleanPx(l.px) : null })) }; };
  try { if (ctx.collab && ctx.collab.sharePart) ctx.collab.sharePart('gpx'); } catch (e) { /* no live share in this build */ }
  bus.on('shared-part', p => { if (p !== 'gpx') return; const m = ctx.project.gpx, L = levels(); if (!m || !Array.isArray(m.levels) || !L) return; applying = true;
    try { m.levels.forEach(e => { const i = +String(e.id || '').slice(1); if (L[i]) { if (e.px) L[i].px = cleanPx(e.px); else delete L[i].px; } }); } finally { applying = false; } rebuildSoon(); if (G() && G().redrawBackdrop) G().redrawBackdrop(); draw(); });
  bus.on('collab-state', () => { if (!ctx.project.gpx && levels() && levels().some(l => l.px)) mirror(); });   // joining or starting a live session: put this project's layers in the shared copy
  bus.on('project-loaded', () => { ctx.project.gpx = null; rebuildSoon(); setTimeout(draw, 50); });

  /* ---------- drawing the layers: tiles from a pool (chunk recycling) ---------- */
  const group = new THREE.Group(); group.name = 'px-layers'; ctx.scene.add(group);
  const geo = new THREE.PlaneGeometry(1, 1), states = new Map(); let rebuildT = 0, made = 0;
  const rebuildSoon = () => { clearTimeout(rebuildT); rebuildT = setTimeout(syncStates, 0); };
  function bake(st, l, px) { const im = st.im, W = im.naturalWidth || im.width, H = im.naturalHeight || im.height, c = cv(W, H), g = c.getContext('2d'); g.drawImage(im, 0, 0, W, H);
    const hz = hazeOf(px, l); if (hz > 0) { g.globalCompositeOperation = 'source-atop'; g.globalAlpha = hz; g.fillStyle = hazeColOf(px, l); g.fillRect(0, 0, W, H); }
    if (!st.tex) { st.tex = new THREE.CanvasTexture(c); st.tex.colorSpace = THREE.SRGBColorSpace; st.tex.anisotropy = 4; } else { st.tex.image = c; st.tex.needsUpdate = true; }
    // a small see-through map, to know whether the player stands behind a solid part of a foreground layer
    const a = cv(48, 24), ag = a.getContext('2d', { willReadFrequently: true }); ag.drawImage(im, 0, 0, 48, 24); const d = ag.getImageData(0, 0, 48, 24).data; st.alpha = new Uint8Array(48 * 24); for (let i = 0; i < st.alpha.length; i++) st.alpha[i] = d[i * 4 + 3];
    st.aspect = W / H; st.hazeKey = hz.toFixed(3) + hazeColOf(px, l); }
  function syncStates() { const px = active() ? pxOf() : null, want = new Set(px ? px.layers.map(l => l.id) : []);
    for (const [id, st] of states) if (!want.has(id)) { st.live.forEach(m => group.remove(m)); st.pool.forEach(m => group.remove(m)); if (st.tex) st.tex.dispose(); st.mat.dispose(); states.delete(id); }
    if (!px) return; const bgs = px.layers.filter(l => l.factor <= 1), fgs = px.layers.filter(l => l.factor > 1);
    px.layers.forEach(l => { let st = states.get(l.id); const fg = l.factor > 1;
      if (!st) { st = { live: new Map(), pool: [], mat: new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, fog: false }), img: '', ready: false, hazeKey: '', op: l.opacity }; states.set(l.id, st); }
      st.l = l; st.fg = fg; const bi = bgs.indexOf(l), fi = fgs.indexOf(l);
      st.z = fg ? 2 + fi * .05 : -2 - (bgs.length - 1 - bi) * .05; st.order = fg ? 900 + fi : -60 + bi; st.mat.depthTest = !fg;
      const hk = hazeOf(px, l).toFixed(3) + hazeColOf(px, l);
      if (st.img !== l.img) { st.img = l.img; st.ready = false; if (!l.img) return; const im = new Image(); im.onload = () => { if (st.img !== l.img) return; st.im = im; bake(st, st.l, pxOf() || px); st.mat.map = st.tex; st.mat.needsUpdate = true; st.ready = true; }; im.src = l.img; }
      else if (st.ready && st.hazeKey !== hk) bake(st, l, px); });
  }
  const tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3();
  let Z = 1, zoomOwned = false, zoomOn = false, previewZoom = false, showChunks = false, stats = { tiles: 0, pieces: 0, resting: 0, chunks: 0 };
  function setZoom(z) { const cam = ctx.camera; if (Math.abs((cam.zoom || 1) - z) < 1e-4) return; cam.zoom = z; cam.updateProjectionMatrix(); zoomOwned = z !== 1; }
  function frame(dt) {
    const on = active(); if (!on) { if (group.visible) group.visible = false; if (zoomOwned) { Z = 1; setZoom(1); } restorePieces(); chunkLines(null); return; }
    group.visible = true; const px = pxOf(), cam = ctx.camera, D0 = Math.max(4, cam.position.z || 30), camX = cam.position.x, camY = cam.position.y;
    // Zoom parallax
    let target = 1; if (ctx.playing) { if (zoomOn && px.zoomKey) target = px.zoom; if (px.zoomGoal && nearGoal()) target = px.zoom; } else if (previewZoom && isOpen()) target = px.zoom;
    const soft = still(), eff = soft ? 1 + (target - 1) * .35 : target; Z += (eff - Z) * Math.min(1, (dt || .016) * (soft ? 1.6 : 5)); if (Math.abs(Z - eff) < 1e-3) Z = eff; setZoom(Z);
    const tanH = Math.tan((cam.fov || 30) * Math.PI / 360), aspect = cam.aspect || 1.6; let tiles = 0;
    const player = playerObj(), pN = player ? tmp2.setFromMatrixPosition(player.matrixWorld).add(tmp.set(0, .5, 0)).project(cam) : null;
    for (const st of states.values()) { const l = st.l; if (!st.ready || l.hidden) { st.live.forEach(m => { m.visible = false; st.pool.push(m); }); st.live.clear(); continue; }
      const k = (D0 - st.z) / D0, S = 1 + (Z - 1) * Math.min(l.factor, 2), m = S / Z, TH = l.height * k * m, TW = TH * (st.aspect || 4), f = l.factor;
      const baseX = camX + m * k * (l.offX - f * camX), baseY = camY + m * k * ((l.y - C0Y) + f * (C0Y - camY));
      const halfH = tanH * (D0 - st.z) / Z, halfW = halfH * aspect;
      const i0 = Math.floor((camX - halfW - baseX) / TW), i1 = Math.floor((camX + halfW - baseX) / TW);
      const j0 = l.repeatY ? Math.floor((camY - halfH - baseY) / TH) : 0, j1 = l.repeatY ? Math.floor((camY + halfH - baseY) / TH) : 0;
      const need = new Set();
      for (let i = i0; i <= i1 && i - i0 < 40; i++) for (let j = j0; j <= j1 && j - j0 < 20; j++) { const key = i + ',' + j; need.add(key); let mesh = st.live.get(key);
        if (!mesh) { mesh = st.pool.pop(); if (!mesh) { mesh = new THREE.Mesh(geo, st.mat); mesh.frustumCulled = false; group.add(mesh); made++; } mesh.renderOrder = st.order; st.live.set(key, mesh); }
        mesh.visible = true; mesh.position.set(baseX + (i + .5) * TW, baseY + (j + .5) * TH, st.z); mesh.scale.set(TW * 1.002, TH, 1); tiles++; }
      for (const [key, mesh] of st.live) if (!need.has(key)) { mesh.visible = false; st.live.delete(key); st.pool.push(mesh); }     // off screen: back to the pool, reused for the next tile that comes on
      // Foreground layers fade while the player is behind a solid part of them
      let op = l.opacity; if (st.fg && l.fade && pN && st.alpha) { for (const mesh of st.live.values()) { tmp.set(mesh.position.x - mesh.scale.x / 2, mesh.position.y - mesh.scale.y / 2, st.z).project(cam); const x0 = tmp.x, y0 = tmp.y; tmp.set(mesh.position.x + mesh.scale.x / 2, mesh.position.y + mesh.scale.y / 2, st.z).project(cam);
        const u = (pN.x - x0) / (tmp.x - x0), v = (pN.y - y0) / (tmp.y - y0); if (u >= 0 && u <= 1 && v >= 0 && v <= 1) { const ax = Math.min(47, Math.floor(u * 48)), ay = Math.min(23, Math.floor((1 - v) * 24)); if (st.alpha[ay * 48 + ax] > 60) { op = Math.min(op, .3); break; } } } }
      st.op += (op - st.op) * Math.min(1, (dt || .016) * 6); st.mat.opacity = st.op; }
    stats.tiles = tiles; stats.made = made;
    recyclePieces(cam, D0, tanH, aspect); chunkLines(px);
    if (showChunks) badge(); else if (badgeEl.isConnected) badgeEl.remove();
  }
  let playerCache = null, playerT = 0; const playerObj = () => { const t = performance.now(); if (t - playerT > 500 || (playerCache && !playerCache.parent)) { playerT = t; playerCache = ctx.things().find(o => o.userData.role === 'player' && o.visible && (o.userData.level == null || o.userData.level === shown())) || null; } return playerCache; };
  const nearGoal = () => { const p = playerObj(); if (!p) return false; const g = ctx.things().find(o => o.userData.tile === 'goal' && o.userData.level === shown()); return !!g && Math.abs(g.position.x - p.position.x) < 6 && Math.abs(g.position.y - p.position.y) < 5; };

  /* ---------- Chunk recycling for level pieces (in Play): pieces far from the camera are not drawn ---------- */
  const hidden = new Map();       // object -> [meshes this switched off]
  function restorePieces() { if (!hidden.size) return; hidden.forEach(list => list.forEach(m => { m.visible = true; })); hidden.clear(); }
  let lastRange = '';
  function recyclePieces(cam, D0, tanH, aspect) { const L = levelObj(); if (!L) return; const w = num(L.w, 12, 160, 60), halfW = tanH * D0 / Z * aspect, nC = Math.ceil(w / CHUNK);
    const c0 = Math.max(0, Math.floor((cam.position.x - halfW + w / 2) / CHUNK) - 1), c1 = Math.min(nC - 1, Math.floor((cam.position.x + halfW + w / 2) / CHUNK) + 1);
    stats.chunks = nC; stats.c0 = c0; stats.c1 = c1; if (!ctx.playing) { restorePieces(); stats.pieces = stats.resting = 0; return; }
    let live = 0, rest = 0; const n = shown();
    for (const o of ctx.things()) { const lv = o.userData.level; if ((lv != null && lv !== n) || o.userData.role === 'player' || o.userData.humanoid) continue;   // pieces of this level, and loose pieces in 2D mode; never the player
      const c = Math.max(0, Math.min(nC - 1, Math.floor((o.position.x + w / 2) / CHUNK))), far = c < c0 || c > c1, was = hidden.get(o);
      if (far && !was) { const list = []; o.traverse(m => { if (m !== o && m.isMesh && m.visible) { m.visible = false; list.push(m); } }); hidden.set(o, list); } else if (!far && was) { was.forEach(m => { m.visible = true; }); hidden.delete(o); }
      if (far) rest++; else live++; }
    stats.pieces = live; stats.resting = rest; }
  bus.on('mode', m => { if (m !== 'play') { restorePieces(); zoomOn = false; } });

  /* ---------- Show chunks: outlines on the play plane and a counter ---------- */
  const lines = new THREE.Group(); lines.name = 'px-chunks'; ctx.scene.add(lines);
  const lineMat = new THREE.LineBasicMaterial({ color: 0x40e0ff, transparent: true, opacity: .9, depthTest: false }), restMat = new THREE.LineDashedMaterial({ color: 0x8890a8, dashSize: .4, gapSize: .3, transparent: true, opacity: .6, depthTest: false });
  function chunkLines(px) { const key = px && showChunks ? [stats.c0, stats.c1, stats.chunks, shown(), ctx.playing].join(':') : ''; if (key === lastRange) return; lastRange = key;
    lines.children.slice().forEach(c => { lines.remove(c); c.geometry.dispose(); }); if (!key) return; const L = levelObj(), w = num(L.w, 12, 160, 60), hh = num(L.h, 6, 24, 12);
    for (let c = 0; c < stats.chunks; c++) { const x0 = -w / 2 + c * CHUNK, x1 = Math.min(w / 2, x0 + CHUNK), on = c >= stats.c0 && c <= stats.c1, pad = on ? .08 : .16;
      const g = new THREE.BufferGeometry().setFromPoints([[x0 + pad, pad], [x1 - pad, pad], [x1 - pad, hh - pad], [x0 + pad, hh - pad], [x0 + pad, pad]].map(([x, y]) => new THREE.Vector3(x, y, .75))); const ln = new THREE.Line(g, on ? lineMat : restMat); if (!on) ln.computeLineDistances(); ln.renderOrder = 999; lines.add(ln); } }
  const badgeEl = h('div', { class: 'px-badge', role: 'status', 'aria-live': 'off' });
  function badge() { const vp = document.getElementById('viewport'); if (vp && !badgeEl.isConnected) vp.append(badgeEl); if (badgeEl._pl !== ctx.playing) { badgeEl._pl = ctx.playing; const sb = document.getElementById('scenebar'), rb = document.getElementById('ribbon'), t = Math.max(sb ? sb.getBoundingClientRect().bottom : 0, rb ? rb.getBoundingClientRect().bottom : 0, 70);
      if (ctx.playing) { badgeEl.style.top = 'auto'; badgeEl.style.bottom = '136px'; } else { badgeEl.style.bottom = 'auto'; badgeEl.style.top = Math.round(t + 8) + 'px'; } }
    // in Play it sits above the talk box, clear of the score chips
    const live = stats.c1 - stats.c0 + 1;
    badgeEl.textContent = 'Chunks: ' + live + ' drawn, ' + Math.max(0, stats.chunks - live) + ' resting · Layer tiles: ' + stats.tiles + ' in use, ' + stats.made + ' ever made' + (ctx.playing ? ' · Level pieces: ' + stats.pieces + ' drawn, ' + stats.resting + ' resting' : ''); }
  let warned = false; bus.on('frame', dt => { try { frame(dt); } catch (e) { if (!warned) { warned = true; console.warn('parallax:', e); } } });   // never stop the render loop
  bus.on('g2-shown', () => { rebuildSoon(); lastRange = ''; }); bus.on('settings', () => { rebuildSoon(); draw(); });
  window.addEventListener('keydown', e => { if (!ctx.playing || !ctx.settings.mode2d || e.ctrlKey || e.metaKey || e.altKey || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return; if (e.key === 'z' || e.key === 'Z') { const px = pxOf(); if (px && px.zoomKey) { zoomOn = !zoomOn; } } });

  /* ---------- making layers ---------- */
  const addLayer = (canvas, o = {}) => { if (!levelObj()) return null; const px0 = cleanPx(levelObj().px); if (px0.layers.length >= MAXL) { ctx.toast('Ten layers is the most one level can have.'); return null; } const l = cleanLayer({ ...o, id: uid(), img: layerImage(canvas) });
    edit(px => { px.layers.push(l); }); selId = l.id; draw(); return l; };
  async function fromArt(anchor) { const A = ctx.art; if (!A || !A.frameCount || !A.frameCount()) return ctx.toast('Draw something in Art first. Each frame can become a layer.', { action: { label: 'Open Art', fn: () => ctx.goStudio('art') } });
    const n = A.frameCount(); popMenu(anchor, [{ head: 'Art frames' }, ...Array.from({ length: Math.min(n, 24) }, (_, i) => ({ label: 'Frame ' + (i + 1), run: async () => { const c = await A.frameCanvasAsync(i); if (c) addLayer(c, { name: 'Art frame ' + (i + 1), src: 'art:' + i, factor: .5, height: 8 }); } }))]); }
  function fromLibrary() { const L = ctx.library; const items = L ? L.list({ kind: 'image' }).slice(0, 40) : []; if (!items.length) return ctx.toast('The library has no pictures yet. Add one from any studio, or use Art.');
    const grid = h('div', { class: 'px-pick', role: 'list' }, items.map(it => h('button', { type: 'button', class: 'px-pick-it', role: 'listitem', onclick: async () => { ctx.closeModal(); try { const c = await L.toCanvas(it); if (c) addLayer(c, { name: String(it.name || 'Picture').slice(0, 30), src: 'lib', factor: .5, height: 8 }); } catch (e) { ctx.toast('That picture could not be opened.', { err: true }); } } },
      it.thumb ? h('img', { src: it.thumb, alt: '' }) : h('span', { class: 'px-pick-none', 'aria-hidden': 'true' }, '🖼'), h('span', null, String(it.name || 'Picture').slice(0, 24)))));
    ctx.modal(h('div', { class: 'px-dlg' }, h('h3', null, 'Pick a picture for the layer'), h('p', { class: 'hint' }, 'Pictures with see-through parts work best for layers in front.'), grid, h('div', { class: 'btns' }, h('button', { type: 'button', onclick: () => ctx.closeModal() }, 'Cancel'))), { label: 'Pick a picture' }); }
  const PRESET = { hills: ['Hills, far', 'Hills, near'], city: ['City, far', 'City, near'], cave: ['Cave, back', 'Cave, front'], space: ['Space, stars', 'Space, planets'] };
  const presetLayer = (key, i) => { const c = G() && G().backdropCanvas ? G().backdropCanvas(key, i, 1024, i ? 256 : 384) : null; if (!c) return null; return addLayer(c, { name: PRESET[key][i], src: 'preset:' + key + ':' + i, factor: i ? .45 : .12, height: i ? 8 : 14, y: i ? -1 : -2 }); };
  function backdropToLayers() { const l = levelObj(); if (!l) return; const key = l.bg; if (!PRESET[key]) return ctx.toast('This level has no ready-made backdrop to turn into layers.');
    begin(); const px = cleanPx(l.px); [0, 1].forEach(i => { const c = G().backdropCanvas(key, i, 1024, i ? 256 : 384); if (c) px.layers.push(cleanLayer({ id: uid(), name: PRESET[key][i], img: layerImage(c), src: 'preset:' + key + ':' + i, factor: i ? .45 : .12, height: i ? 8 : 14, y: i ? -1 : -2 })); });
    l.px = px; rebuildSoon(); G().redrawBackdrop(); commit(); draw(); ctx.toast('The backdrop is now two layers you can change, move and repaint.'); }
  function example() { const l = levelObj(); if (!l) return; begin(); const px = cleanPx({ autoHaze: true, hazeColor: '#f1c6b3', hazeMax: .5, zoom: 1.35, zoomKey: true, zoomGoal: true });
    exampleLayers().forEach(e => px.layers.push(cleanLayer({ ...e, id: uid(), img: layerImage(e.img), src: 'example' }))); l.px = px; rebuildSoon(); G().redrawBackdrop(); commit(); selId = null; draw();
    ctx.toast('Five layers, from a still sky to grass that rushes past in front. Press Run and walk to see them move.'); }
  function seamlessLayer(l) { const im = new Image(); im.onload = () => { const src = cv(im.naturalWidth, im.naturalHeight); src.getContext('2d').drawImage(im, 0, 0); let blend = .25, res = null; const pv = h('canvas', { class: 'px-seam-pv', role: 'img', 'aria-label': 'Three copies of the layer side by side' });
      const redraw = () => { res = makeSeamless(src, { blend, vertical: l.repeatY }); const r = repeatPreview(res, 3, l.repeatY, 640); pv.width = r.width; pv.height = r.height; pv.getContext('2d').drawImage(r, 0, 0); }; const out = h('output', null, '25%');
      ctx.modal(h('div', { class: 'px-dlg' }, h('h3', null, 'Make seamless: ' + l.name), h('p', { class: 'hint' }, 'Three copies side by side. Look at the two joins: after this they should be hard to find.'), pv,
        h('label', { class: 'px-row' }, 'Blend width', h('input', { type: 'range', min: 5, max: 60, value: 25, 'aria-label': 'Blend width', oninput: e => { blend = e.target.value / 100; out.textContent = e.target.value + '%'; redraw(); } }), out),
        h('div', { class: 'btns' }, h('button', { type: 'button', onclick: () => ctx.closeModal() }, 'Cancel'), h('button', { type: 'button', class: 'primary', onclick: () => { ctx.closeModal(); const url = layerImage(res); edit(px => { const x = px.layers.find(q => q.id === l.id); if (x) x.img = url; }); ctx.toast('Layer made seamless. Undo brings the old picture back.'); } }, 'Apply'))), { label: 'Make seamless' }); redraw(); }; im.src = l.img; }
  async function refreshFromArt(l) { const i = +String(l.src).slice(4); if (!ctx.art || !ctx.art.frameCanvasAsync) return; const c = await ctx.art.frameCanvasAsync(i); if (!c) return ctx.toast('That Art frame is gone.'); const url = layerImage(c); edit(px => { const x = px.layers.find(q => q.id === l.id); if (x) x.img = url; }); ctx.toast('Layer updated from Art frame ' + (i + 1) + '.'); }

  /* ---------- the panel ---------- */
  const panel = h('section', { class: 'px-panel', id: 'px-panel', 'aria-label': 'Parallax layers', hidden: true }); let open = false, selId = null, tip = 0, opener = null;
  const isOpen = () => open;
  function mount() { const vp = document.getElementById('viewport'); if (vp && panel.parentElement !== vp) vp.append(panel); place(); }
  // sit inside the free part of the 3D view: under the top bars, above the 2D level strip, inside the right-hand rail
  function place() { const vp = document.getElementById('viewport'); if (!vp || panel.hidden) return; const R = vp.getBoundingClientRect(), box = id => { const e = document.getElementById(id); if (!e) return null; const b = e.getBoundingClientRect(); return b.width && b.height ? b : null; };
    const g2 = box('g2'), tb = box('titlebar'), top = Math.max(box('scenebar') ? box('scenebar').bottom : 0, box('ribbon') ? box('ribbon').bottom : 0, tb ? tb.bottom : 0) + 8;
    const right = Math.min(g2 ? g2.right : R.right, tb ? tb.right : R.right, R.right - 12), bottom = g2 ? g2.top - 8 : R.bottom - 12, gz = box('nx-gizmo');
    const top2 = gz && gz.right > right - 360 && gz.left < right ? Math.max(top, gz.bottom + 4) : top;   // keep clear of the axis gizmo
    panel.style.top = Math.round(top2 - R.top) + 'px'; panel.style.right = Math.round(R.right - right) + 'px'; panel.style.bottom = Math.max(12, Math.round(R.bottom - bottom)) + 'px'; }
  window.addEventListener('resize', () => { if (open) place(); });
  function toggle(btn, force) { open = force == null ? !open : !!force; if (btn) opener = btn; mount(); panel.hidden = !open; document.body.classList.toggle('px-open', open);   // the Orbit look re-fits its tool ring beside the panel
    const b = document.getElementById('g2-px-btn'); if (b) b.setAttribute('aria-expanded', String(open)); if (open) { draw(); const f = panel.querySelector('button,input'); if (f) f.focus({ preventScroll: true }); } else { previewZoom = false; if (opener && opener.isConnected) opener.focus({ preventScroll: true }); } }
  const slider = (label, val, min, max, step, onIn, fmt, hint) => { const o = h('output', null, fmt(val)); const id = 'px-' + uid(); return h('div', { class: 'px-field' }, h('label', { for: id }, label, ' ', o), h('input', { id, type: 'range', min, max, step, value: val, 'aria-describedby': hint ? id + '-h' : null, onpointerdown: begin, onkeydown: begin, oninput: e => { o.textContent = fmt(+e.target.value); onIn(+e.target.value, true); }, onchange: e => { onIn(+e.target.value, false); } }), hint ? h('small', { id: id + '-h', class: 'px-hint' }, hint) : null); };
  const factorWord = f => (f === 0 ? 'fixed, like a far sky' : f < .35 ? 'far away' : f < .8 ? 'in the middle' : f <= 1 ? 'moves with the ground' : 'foreground, rushes past');
  function layerEditor(l, px) { const set = (k, live) => v => edit(p => { const x = p.layers.find(q => q.id === l.id); if (x) x[k] = v; }, live);
    const fg = l.factor > 1;
    return h('div', { class: 'px-edit', role: 'group', 'aria-label': 'Settings for ' + l.name },
      slider('Scroll factor', l.factor, 0, 2, .05, (v, live) => { set('factor', live)(v); if (!live) draw(); }, v => v.toFixed(2) + ' · ' + factorWord(v), '0 stays still, 1 moves with the ground, above 1 is in front of the play plane'),
      slider('Height', l.height, 2, 40, .5, (v, live) => set('height', live)(v), v => v + ' tiles'),
      slider('Lift', l.y, -10, 30, .5, (v, live) => set('y', live)(v), v => (v > 0 ? '+' : '') + v),
      slider('Slide across', l.offX, -40, 40, .5, (v, live) => set('offX', live)(v), v => (v > 0 ? '+' : '') + v),
      h('label', { class: 'px-check' }, h('input', { type: 'checkbox', checked: l.repeatY, onchange: e => { set('repeatY')(e.target.checked); } }), 'Repeat top to bottom as well'),
      fg ? h('label', { class: 'px-check' }, h('input', { type: 'checkbox', checked: l.fade, onchange: e => set('fade')(e.target.checked) }), 'Fade when the player is behind it') : null,
      fg ? slider('See-through', l.opacity, .1, 1, .05, (v, live) => set('opacity', live)(v), v => Math.round(v * 100) + '%') : null,
      fg ? h('p', { class: 'px-hint' }, 'Foreground: drawn in front of everything, never blocks the player.') : px.autoHaze ? h('p', { class: 'px-hint' }, 'Auto haze gives this layer ' + Math.round(hazeOf(px, l) * 100) + '% haze from its scroll factor. Turn Auto haze off below to set it by hand.') :
        h('div', { class: 'px-hz' }, slider('Haze', l.haze, 0, 1, .05, (v, live) => set('haze', live)(v), v => Math.round(v * 100) + '%'), h('label', { class: 'px-col' }, 'Haze colour', h('input', { type: 'color', value: l.hazeColor, onchange: e => set('hazeColor')(e.target.value) }))),
      h('div', { class: 'px-btns' }, h('button', { type: 'button', onclick: () => seamlessLayer(l), title: 'Slide and blend the picture so copies join with no seam' }, 'Make seamless…'),
        /^art:\d+$/.test(l.src) ? h('button', { type: 'button', onclick: () => refreshFromArt(l), title: 'Use the Art frame as it is now' }, 'Update from Art') : h('button', { type: 'button', onclick: () => { if (ctx.art && ctx.art.addFrames) { const im = new Image(); im.onload = () => { const c = cv(im.naturalWidth, im.naturalHeight); c.getContext('2d').drawImage(im, 0, 0); ctx.art.addFrames([c]); ctx.toast('The layer is now a new Art frame. Paint on it, then choose the frame from Add layer.'); }; im.src = l.img; } }, title: 'Copy this layer to a new Art frame to paint on it' }, 'Paint in Art'))); }
  function draw() { if (!open) return; mount(); const lv = levelObj(), px = lv ? cleanPx(lv.px) : cleanPx(null), pos = panel.scrollTop;
    const tipEl = h('p', { class: 'px-tip', 'aria-live': 'polite' }, PX_IDEAS[tip][1]);
    const ideas = h('div', { class: 'px-ideas', role: 'group', 'aria-label': 'The six parallax ideas' }, PX_IDEAS.map(([nm], i) => h('button', { type: 'button', class: i === tip ? 'on' : '', 'aria-pressed': String(i === tip), onclick: () => { tip = i; draw(); } }, (i + 1) + '. ' + nm)));
    const list = h('ol', { class: 'px-list', 'aria-label': 'Layers, front first' });
    px.layers.slice().reverse().forEach(l => { const idx = px.layers.indexOf(l), on = selId === l.id;
      list.append(h('li', { class: 'px-li' + (on ? ' on' : '') + (l.factor > 1 ? ' fg' : '') }, h('button', { type: 'button', class: 'px-pick-row', 'aria-expanded': String(on), onclick: () => { selId = on ? null : l.id; draw(); }, 'aria-label': (on ? 'Hide settings for ' : 'Settings for ') + l.name },
          l.img ? h('img', { src: l.img, alt: '' }) : h('span', { class: 'px-thumb-none' }), h('span', { class: 'px-li-t' }, h('b', null, l.name), h('small', null, (l.factor > 1 ? 'Front · ' : '') + 'speed ' + l.factor.toFixed(2)))),
        h('button', { type: 'button', class: 'px-ico', 'aria-label': (l.hidden ? 'Show ' : 'Hide ') + l.name, 'aria-pressed': String(!l.hidden), onclick: () => edit(p => { const x = p.layers.find(q => q.id === l.id); if (x) x.hidden = !x.hidden; }) }, l.hidden ? '◌' : '●'),
        h('button', { type: 'button', class: 'px-ico', 'aria-label': 'Move ' + l.name + ' to the front', disabled: idx === px.layers.length - 1 || null, onclick: () => edit(p => { const a = p.layers.splice(idx, 1)[0]; p.layers.splice(idx + 1, 0, a); }) }, '▲'),
        h('button', { type: 'button', class: 'px-ico', 'aria-label': 'Move ' + l.name + ' to the back', disabled: idx === 0 || null, onclick: () => edit(p => { const a = p.layers.splice(idx, 1)[0]; p.layers.splice(idx - 1, 0, a); }) }, '▼'),
        h('button', { type: 'button', class: 'px-ico', 'aria-label': 'Remove ' + l.name, onclick: () => { edit(p => { p.layers = p.layers.filter(q => q.id !== l.id); }); ctx.toast('Layer removed. Undo brings it back.'); } }, '✕'),
        on ? h('div', { class: 'px-li-edit' }, h('label', { class: 'px-field' }, 'Name', h('input', { type: 'text', maxlength: 30, value: l.name, onchange: e => edit(p => { const x = p.layers.find(q => q.id === l.id); if (x) x.name = e.target.value.trim() || 'Layer'; }) })), layerEditor(l, px)) : null)); });
    const addBtn = h('button', { type: 'button', class: 'primary', 'aria-haspopup': 'menu', onclick: e => popMenu(e.currentTarget, [{ head: 'Add a layer from' }, { label: 'An Art frame…', hint: 'your own drawing', run: () => fromArt(addBtn) }, { label: 'The library…', hint: 'any picture in Nexus', run: fromLibrary },
      { head: 'Ready-made, to change' }, ...Object.keys(PRESET).flatMap(k => [0, 1].map(i => ({ label: PRESET[k][i], run: () => presetLayer(k, i) })))]) }, 'Add layer ▾');
    const zoomRow = h('div', { class: 'px-group', role: 'group', 'aria-label': 'Zoom parallax' }, h('h4', null, 'Zoom parallax'),
      slider('Zoom amount', px.zoom, 1, 2, .05, (v, live) => edit(p => { p.zoom = v; }, live), v => '×' + v.toFixed(2)),
      h('button', { type: 'button', 'aria-pressed': String(previewZoom), class: previewZoom ? 'on' : '', onclick: () => { previewZoom = !previewZoom; draw(); } }, previewZoom ? 'Stop zoom preview' : 'Preview the zoom'),
      h('label', { class: 'px-check' }, h('input', { type: 'checkbox', checked: px.zoomKey, onchange: e => edit(p => { p.zoomKey = e.target.checked; }) }), 'In Play, Z zooms in and out'),
      h('label', { class: 'px-check' }, h('input', { type: 'checkbox', checked: px.zoomGoal, onchange: e => edit(p => { p.zoomGoal = e.target.checked; }) }), 'Zoom in near the goal flag'),
      still() ? h('p', { class: 'px-hint' }, 'Reduced motion is on, so the zoom is gentler and slower. The layers still scroll.') : null);
    const hazeRow = h('div', { class: 'px-group', role: 'group', 'aria-label': 'Atmospheric perspective' }, h('h4', null, 'Atmospheric perspective'),
      h('label', { class: 'px-check' }, h('input', { type: 'checkbox', checked: px.autoHaze, onchange: e => edit(p => { p.autoHaze = e.target.checked; }) }), 'Auto haze by distance'),
      px.autoHaze ? h('div', { class: 'px-hz' }, slider('Strength', px.hazeMax, 0, 1, .05, (v, live) => edit(p => { p.hazeMax = v; }, live), v => Math.round(v * 100) + '%'), h('label', { class: 'px-col' }, 'Haze colour', h('input', { type: 'color', value: px.hazeColor, onchange: e => edit(p => { p.hazeColor = e.target.value; }) }))) : null);
    const chunkRow = h('div', { class: 'px-group', role: 'group', 'aria-label': 'Chunk recycling' }, h('h4', null, 'Chunk recycling'),
      h('label', { class: 'px-check' }, h('input', { type: 'checkbox', checked: showChunks, onchange: e => { showChunks = e.target.checked; lastRange = ''; } }), 'Show chunks'),
      h('p', { class: 'px-hint' }, 'Cyan boxes are drawn. Grey dashed boxes are resting until the camera comes near. The counter stays on in Play.'));
    const bgNote = lv && lv.bg !== 'none' && PRESET[lv.bg] && !px.layers.length ? h('button', { type: 'button', onclick: backdropToLayers, title: 'Turn this level’s ready-made backdrop into two layers you can edit' }, 'Backdrop → layers') : null;
    panel.replaceChildren(
      h('header', { class: 'px-head' }, h('h3', null, 'Parallax layers'), h('button', { type: 'button', class: 'px-ico', 'aria-label': 'Close parallax layers', onclick: () => toggle(null, false) }, '✕')),
      lv ? null : h('p', { class: 'px-hint' }, 'Paint a level first, or add a ready-made one.'),
      ideas, tipEl,
      h('div', { class: 'px-btns' }, addBtn, h('button', { type: 'button', onclick: example, title: 'Replace this level’s layers with an example scene of five layers' }, 'Try the example'), bgNote),
      px.layers.length ? list : h('p', { class: 'px-empty' }, 'No layers yet. Add one from your Art, the library or a ready-made backdrop, or try the example.'),
      px.layers.length ? hazeRow : null, px.layers.length ? zoomRow : null, px.layers.length ? chunkRow : null);
    panel.scrollTop = pos; }
  bus.on('mode', m => { if (m === 'play' && open) { panel.hidden = true; } else if (m !== 'play' && open) { panel.hidden = false; draw(); } });
  bus.on('studio', () => { if (open && (document.body.dataset.page || 'world') !== 'world') toggle(null, false); });
  panel.addEventListener('keydown', e => { if (e.key === 'Escape' && !/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) { e.stopPropagation(); toggle(null, false); } });

  if (ctx.library && ctx.library.accept) ctx.library.accept('parallax', { kinds: ['image'], label: '2D parallax layer', take: async item => { const c = await ctx.library.toCanvas(item); if (!c) return false; ctx.goStudio('world'); if (!ctx.settings.mode2d) ctx.setMode2d(true); if (G() && G().goLevel) G().goLevel(G().cur()); const l = addLayer(c, { name: String(item.name || 'Picture').slice(0, 30), src: 'lib', factor: .5, height: 8 }); if (l) toggle(null, true); return !!l; } });
  if (ctx.addCommand) ctx.addCommand({ id: 'g2:parallax', label: 'Parallax layers for this 2D level', studio: 'world', run: () => { ctx.goStudio('world'); ctx.setMode2d(true); if (G() && G().goLevel) G().goLevel(G().cur()); toggle(null, true); } });
  if (ctx.summaryParts) ctx.summaryParts.parallax = () => { const L = levels(); if (!L) return ''; const parts = L.map((l, i) => (l.px && l.px.layers && l.px.layers.length ? 'level ' + (i + 1) + ': ' + l.px.layers.map(x => x.name + ' (' + (+x.factor).toFixed(2) + ')').join(', ') : '')).filter(Boolean); return parts.length ? 'PARALLAX LAYERS (name and scroll factor): ' + parts.join(' | ') : ''; };

  ctx.parallax = { toggle, isOpen, open: () => toggle(null, true), close: () => toggle(null, false), example, addLayer, backdropToLayers, get layers() { const p = pxOf(); return p ? p.layers : []; }, get stats() { return { ...stats }; }, get zoom() { return Z; },
    showChunks: v => { if (v != null) { showChunks = !!v; lastRange = ''; } return showChunks; }, zoomToggle: () => { zoomOn = !zoomOn; return zoomOn; }, step: dt => frame(dt || 1 / 60), ideas: PX_IDEAS, cleanPx };   // step: one frame by hand, for checks while the page is in the background
}
