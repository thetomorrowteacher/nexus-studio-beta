// 2D side-scroller level editor and level data (the "true 2D" layer on top of the flat world view).
// Tiles are ordinary world objects on a 1-unit grid at z = 0, tagged userData.tile and userData.level, so old 2D
// projects, live sharing and the save format keep working. Level settings live in ctx.plus.data.game2d (all optional).
import * as THREE from 'three';
import { h } from './ui.js';
import { askPrompt, askConfirm } from './commands.js';

const TILES = [
  { id: 'ground', asset: 'sp_dirt', name: 'Ground', kind: 'solid', ch: '#' },
  { id: 'brick', asset: 'sp_brick', name: 'Brick block', kind: 'solid', ch: 'B' },
  { id: 'oneway', asset: 'sp_oneway', name: 'Jump-through ledge', kind: 'solid', ch: '-' },
  { id: 'spike', asset: 'sp_spike', name: 'Spikes', kind: 'hazard', ch: '^' },
  { id: 'coin', asset: 'sp_coin', name: 'Coin', kind: 'pickup', ch: 'o' },
  { id: 'heart', asset: 'sp_heart', name: 'Extra life', kind: 'pickup', ch: 'H' },
  { id: 'key', asset: 'sp_key', name: 'Key', kind: 'pickup', ch: 'K' },
  { id: 'door', asset: 'sp_door', name: 'Locked door', kind: 'solid', ch: 'D' },
  { id: 'question', asset: 'sp_question', name: 'Question block (answer to pass)', kind: 'solid', ch: '?' },
  { id: 'checkpoint', asset: 'sp_checkpoint', name: 'Checkpoint', kind: 'goal', ch: 'C' },
  { id: 'walker', asset: 'sp_walker', name: 'Walker (enemy)', kind: 'enemy', ch: 'E' },
  { id: 'flyer', asset: 'sp_flyer', name: 'Flyer (enemy)', kind: 'enemy', ch: 'F' },
  { id: 'start', asset: 'sp_hero', name: 'Player start', kind: 'player', ch: 'P' },
  { id: 'goal', asset: 'sp_flag', name: 'Goal flag', kind: 'goal', ch: 'G' },
  { id: 'tree', asset: 'sp_tree', name: 'Tree', kind: 'scenery', ch: 'T' },
  { id: 'cloud', asset: 'sp_cloud', name: 'Cloud', kind: 'scenery', ch: 'c' }
];
const ALIAS = { empty: '.', air: '.', sky: '.', sp_grass: 'ground', grass: 'ground', sp_dirt: 'ground', dirt: 'ground', platform: 'ground', sp_question: 'question', quiz: 'question', sp_brick: 'brick', sp_cloudstep: 'oneway', ledge: 'oneway', sp_spike: 'spike', spikes: 'spike', hazard: 'spike', sp_coin: 'coin', life: 'heart', sp_hero: 'start', player: 'start', hero: 'start', sp_flag: 'goal', flag: 'goal', finish: 'goal', enemy: 'walker', bat: 'flyer', sp_tree: 'tree', sp_cloud: 'cloud' };
const BGS = [['hills', 'Green hills'], ['city', 'City at dusk'], ['cave', 'Cave'], ['space', 'Space'], ['none', 'No backdrop']];
const SOLID = new Set(['ground', 'brick', 'oneway', 'door']), DANGER = new Set(['spike', 'walker', 'flyer']);
const byId = id => TILES.find(t => t.id === id), clamp = (v, a, b) => Math.max(a, Math.min(b, Math.round(+v) || 0));

const CSS = `
:where(#g2){position:absolute;left:8px;right:8px;bottom:8px;z-index:6;display:none;flex-direction:column;gap:6px;pointer-events:none}
:where(body.mode2d[data-page="world"]:not(.playing) #g2),:where(body.mode2d:not([data-page]):not(.playing) #g2){display:flex}
:where(#g2>*){pointer-events:auto}
:where(#g2-palette,#g2-levels){display:flex;gap:6px;align-items:center;overflow-x:auto;padding:6px;border-radius:12px;background:var(--nx-panel,rgba(10,16,36,.92));border:1px solid var(--nx-line,rgba(120,150,255,.25));scrollbar-width:thin}
:where(#g2-palette button,#g2-levels button){flex:none;min-width:44px;min-height:44px;border-radius:9px;border:1px solid var(--nx-line,rgba(120,150,255,.25));background:rgba(255,255,255,.04);color:inherit;font:inherit;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:6px;padding:0 8px}
:where(#g2-palette button canvas){width:30px;height:30px;display:block}
:where(#g2-palette button.on,#g2-levels button.on){border-color:var(--nx-cyan,#40e0ff);box-shadow:inset 0 0 0 1px var(--nx-cyan,#40e0ff)}
:where(#g2 .g2-cap){font-size:11px;letter-spacing:.08em;text-transform:uppercase;opacity:.7;flex:none;padding:0 4px}
:where(#g2-level){display:none;flex-wrap:wrap;gap:8px;padding:8px;border-radius:12px;background:var(--nx-panel,rgba(10,16,36,.95));border:1px solid var(--nx-line,rgba(120,150,255,.25))}
:where(#g2-level.on){display:flex}
:where(#g2-level label){display:flex;flex-direction:column;gap:3px;font-size:12px}
:where(#g2-level input,#g2-level select){min-height:40px;width:110px;border-radius:8px;border:1px solid var(--nx-line,rgba(120,150,255,.25));background:rgba(0,0,0,.3);color:inherit;font:inherit;padding:0 8px}
:where(#g2-level input[type=number]){width:76px}
:where(#g2 .g2-sp){flex:1}
`;

export function initGame2d(ctx) {
  const { bus } = ctx;
  if (ctx.plus && ctx.plus.objKeys) ['tile', 'level', 'sprite'].forEach(k => { if (!ctx.plus.objKeys.includes(k)) ctx.plus.objKeys.push(k); });
  if (!document.getElementById('nx-g2-style')) document.head.appendChild(h('style', { id: 'nx-g2-style' }, CSS));

  /* ---------- data ---------- */
  const raw = () => (ctx.plus && ctx.plus.data ? ctx.plus.data.game2d : null);
  const has = () => { const d = raw(); return !!(d && Array.isArray(d.levels) && d.levels.length); };
  const fixLevel = l => ({ ...l, name: String(l.name || 'Level').slice(0, 40), w: clamp(l.w || 60, 12, 160), h: clamp(l.h || 12, 6, 24), bg: BGS.some(b => b[0] === l.bg) ? l.bg : 'hills', music: l.music === 'song' || /^chip:[\w-]{1,12}$/.test(l.music || '') ? l.music : 'none', lives: clamp(l.lives == null ? 3 : l.lives, 1, 9), time: clamp(l.time || 0, 0, 999) });
  const ensure = () => { if (!ctx.plus.data.game2d || typeof ctx.plus.data.game2d !== 'object') ctx.plus.data.game2d = {}; const d = ctx.plus.data.game2d; if (!Array.isArray(d.levels)) d.levels = [];
    if (!d.levels.length) { d.levels.push(fixLevel({ name: 'Level 1', w: 60, h: 12 })); d.cur = 0; ctx.things().forEach(o => { if (o.userData.level == null && Math.abs(o.position.z) < .01 && /^sp_/.test(o.userData.assetId || '')) o.userData.level = 0; }); }
    d.levels = d.levels.map(fixLevel); d.cur = clamp(d.cur || 0, 0, d.levels.length - 1); return d; };
  const cur = () => (has() ? clamp(raw().cur || 0, 0, raw().levels.length - 1) : 0);
  const levelOf = n => (has() ? fixLevel(raw().levels[n == null ? cur() : n] || raw().levels[0]) : null);
  const inLevel = (o, n) => o.userData.level == null || o.userData.level === n;
  const cellPos = (L, cx, cy) => [cx - L.w / 2 + .5, cy, 0];
  const posCell = (L, x, y) => [Math.floor(x + L.w / 2), Math.floor(y + .001)];
  const tilesOf = n => ctx.things().filter(o => o.userData.level === n && o.userData.tile);
  /* Auto-tiling (Godot/Unity tilemaps): a ground tile with ground or brick right above it is buried, so it shows plain soil
     with no grass; a ground tile with sky above keeps its grass top. Edge tiles (open on the left or right) get a darker
     side so platforms read as solid blocks. Only the look changes: the tile stays "ground" in the level data. */
  const own = new WeakMap(); let soil = null, soilL = null, soilR = null;
  const soilTex = edge => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); g.fillStyle = '#8a5a32'; g.fillRect(0, 0, 128, 128); g.fillStyle = '#6f4526'; for (let i = 0; i < 6; i++) g.fillRect((i * 37) % 100, (i * 23) % 110, 14, 7);
    if (edge) { g.fillStyle = 'rgba(40,20,8,.35)'; g.fillRect(edge < 0 ? 0 : 116, 0, 12, 128); } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.NearestFilter; return t; };
  const autotile = n => { if (!has()) return; const L = levelOf(n), grid = new Map(); const ts = tilesOf(n); ts.forEach(o => { const [x, y] = posCell(L, o.position.x, o.position.y); if (SOLID.has(o.userData.tile) && o.userData.tile !== 'oneway' && o.userData.tile !== 'door') grid.set(x + ',' + y, 1); });
    if (!soil) { soil = soilTex(0); soilL = soilTex(-1); soilR = soilTex(1); }
    ts.forEach(o => { if (o.userData.tile !== 'ground') return; const m = meshOf(o); if (!m) return; if (!own.has(m)) own.set(m, m.material.map); const [x, y] = posCell(L, o.position.x, o.position.y);
      const buried = grid.has(x + ',' + (y + 1)), l = !grid.has((x - 1) + ',' + y), r = !grid.has((x + 1) + ',' + y); const want = buried ? (l && !r ? soilL : r && !l ? soilR : soil) : own.get(m);
      if (m.material.map !== want) { m.material.map = want; m.material.needsUpdate = true; } }); };
  const changed = () => { autotile(cur()); bus.emit('changed'); bus.emit('game2d'); };

  /* ---------- level visibility, bounds outline and backdrop ---------- */
  const extra = new THREE.Group(); extra.name = 'g2-extra'; ctx.scene.add(extra);
  let outline = null, backdrop = null, bgKey = '';
  const paint = (w, hh, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = hh; draw(c.getContext('2d'), w, hh); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; return t; };
  const BG_DRAW = {
    hills: [(g, w, hh) => { g.fillStyle = '#9ad1a0'; for (let i = 0; i < 4; i++) { g.beginPath(); g.ellipse(w * (i / 4 + .12), hh, w * .2, hh * (.5 + (i % 2) * .25), 0, 0, 7); g.fill(); } }, (g, w, hh) => { g.fillStyle = '#5fae6a'; for (let i = 0; i < 5; i++) { g.beginPath(); g.ellipse(w * (i / 5 + .1), hh, w * .16, hh * (.35 + (i % 3) * .12), 0, 0, 7); g.fill(); } }],
    city: [(g, w, hh) => { g.fillStyle = '#3b3f6b'; for (let i = 0; i < 12; i++) { const bw = w / 12, bh = hh * (.35 + ((i * 37) % 50) / 100); g.fillRect(i * bw, hh - bh, bw - 6, bh); } }, (g, w, hh) => { for (let i = 0; i < 9; i++) { const bw = w / 9, bh = hh * (.2 + ((i * 53) % 40) / 100); g.fillStyle = '#23264a'; g.fillRect(i * bw, hh - bh, bw - 10, bh); g.fillStyle = '#ffd866'; for (let y = hh - bh + 10; y < hh - 10; y += 22) for (let x = i * bw + 8; x < (i + 1) * bw - 22; x += 20) if ((x + y + i) % 3) g.fillRect(x, y, 8, 10); } }],
    cave: [(g, w, hh) => { g.fillStyle = '#2a2233'; g.fillRect(0, 0, w, hh); g.fillStyle = '#3a3046'; for (let i = 0; i < 10; i++) { g.beginPath(); g.moveTo(i * w / 10, 0); g.lineTo(i * w / 10 + w / 20, hh * (.2 + ((i * 31) % 30) / 100)); g.lineTo((i + 1) * w / 10, 0); g.fill(); } }, (g, w, hh) => { g.fillStyle = '#1c1624'; for (let i = 0; i < 7; i++) { g.beginPath(); g.moveTo(i * w / 7, hh); g.lineTo(i * w / 7 + w / 14, hh * (.55 + ((i * 17) % 25) / 100)); g.lineTo((i + 1) * w / 7, hh); g.fill(); } }],
    space: [(g, w, hh) => { g.fillStyle = '#0a0d24'; g.fillRect(0, 0, w, hh); g.fillStyle = '#fff'; for (let i = 0; i < 90; i++) g.fillRect((i * 131) % w, (i * 71) % hh, 1 + i % 2, 1 + i % 2); }, (g, w, hh) => { g.fillStyle = '#6b5bd6'; g.beginPath(); g.arc(w * .25, hh * .4, hh * .16, 0, 7); g.fill(); g.fillStyle = '#e59a4d'; g.beginPath(); g.arc(w * .75, hh * .6, hh * .09, 0, 7); g.fill(); }]
  };
  const hasPx = L => !!(L && L.px && Array.isArray(L.px.layers) && L.px.layers.length);   // parallax layers (parallax.js) take the place of the ready-made backdrop
  const drawBackdrop = () => { const L = levelOf(); const on = !!(L && ctx.settings.mode2d), key = on ? L.bg + ':' + L.w + ':' + L.h + ':' + hasPx(L) : '';
    if (key === bgKey) return; bgKey = key; if (backdrop) { backdrop.traverse(c => { if (c.isMesh) { c.geometry.dispose(); c.material.map && c.material.map.dispose(); c.material.dispose(); } }); extra.remove(backdrop); backdrop = null; }
    if (outline) { extra.remove(outline); outline.geometry.dispose(); outline.material.dispose(); outline = null; } if (!on) return;
    const x0 = -L.w / 2, pts = [[x0, 0], [x0 + L.w, 0], [x0 + L.w, L.h], [x0, L.h], [x0, 0]].map(([x, y]) => new THREE.Vector3(x, y, .02));
    outline = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0x40e0ff, transparent: true, opacity: .6 })); extra.add(outline);
    const layers = hasPx(L) ? null : BG_DRAW[L.bg]; if (!layers) return; backdrop = new THREE.Group();
    layers.forEach((draw, i) => { const z = i ? -12 : -26, ww = L.w + 90 + (i ? 0 : 60), hh = i ? 16 : 26, t = paint(1024, 256, draw); t.repeat.x = Math.max(1, Math.round(ww / (hh * 4))); const m = new THREE.Mesh(new THREE.PlaneGeometry(ww, hh), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, fog: false })); m.position.set(0, hh / 2 - (i ? .5 : 2), z); m.renderOrder = -2 + i; backdrop.add(m); });
    extra.add(backdrop); };
  let shownN = 0; const showLevel = (n, playing) => { if (!has()) return; const d = raw(); n = clamp(n, 0, d.levels.length - 1); shownN = n; bus.emit('g2-shown', n); if (!playing) d.cur = n; ctx.things().forEach(o => { if (o.userData.level != null) o.visible = o.userData.level === n; }); if (!playing) { ctx.select && ctx.select(null); drawBackdrop(); drawLevels(); syncPanel(); } else { const keep = d.cur; d.cur = n; bgKey = ''; drawBackdrop(); d.cur = keep; bgKey = ''; } };
  const afterLoad = () => { if (has()) { ensure(); showLevel(cur(), false); autotile(cur()); [300, 1500, 4000].forEach(t => setTimeout(() => autotile(cur()), t)); } else { drawBackdrop(); drawLevels(); syncPanel(); } refreshSprites(); drawPalette(); };

  /* ---------- placing tiles ---------- */
  const at = (L, n, cx, cy) => tilesOf(n).filter(o => { const [x, y] = posCell(L, o.position.x, o.position.y); return x === cx && y === cy; });
  const addBack = o => { ctx.world.add(o); bus.emit('added', o); };
  const place = (id, cx, cy, n, L, log) => { const t = byId(id) || (String(id).startsWith('spr:') ? { id, asset: 'sp_sprite', kind: 'player' } : null); if (!t || cx < 0 || cy < 0 || cx >= L.w || cy >= L.h) return null;
    for (const o of at(L, n, cx, cy)) { if (o.userData.tile === id) return null; ctx.removeObject(o, { silent: true }); log && log.push({ o, add: false }); }
    if (id === 'start' || id === 'goal' || t.kind === 'player') tilesOf(n).filter(o => (id === 'goal' ? o.userData.tile === 'goal' : o.userData.role === 'player')).forEach(o => { ctx.removeObject(o, { silent: true }); log && log.push({ o, add: false }); });
    const o = ctx.addAsset(t.asset, { pos: cellPos(L, cx, cy), silent: true }); if (!o) return null; o.userData.tile = id; o.userData.level = n; if (id === 'question') o.userData.quiz = '*';
    if (t.asset === 'sp_sprite') { o.userData.sprite = id.slice(4); o.userData.role = 'player'; const s = sprites().find(x => x.id === o.userData.sprite); if (s) o.name = s.name; applySprite(o); }
    log && log.push({ o, add: true }); return o; };
  const erase = (cx, cy, n, L, log) => { let k = 0; for (const o of at(L, n, cx, cy)) { ctx.removeObject(o, { silent: true }); log && log.push({ o, add: false }); k++; } return k; };
  const commit = log => { if (!log.length) return; const ops = log.slice(); ctx.pushCmd({ undo: () => { ops.slice().reverse().forEach(e => (e.add ? ctx.removeObject(e.o, { silent: true }) : addBack(e.o))); changed(); }, redo: () => { ops.forEach(e => (e.add ? addBack(e.o) : ctx.removeObject(e.o, { silent: true }))); changed(); } }); changed(); };

  /* ---------- painter ---------- */
  let armed = null, stroke = null; const ray = new THREE.Raycaster(), plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0), hit = new THREE.Vector3(), ndc = new THREE.Vector2();
  const dom = () => ctx.renderer && ctx.renderer.domElement;
  const cellAt = e => { const el = dom(), r = el.getBoundingClientRect(); ndc.set((e.clientX - r.left) / r.width * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); ray.setFromCamera(ndc, ctx.camera); if (!ray.ray.intersectPlane(plane, hit)) return null; return posCell(levelOf(), hit.x, hit.y); };
  const paintAt = e => { const c = cellAt(e); if (!c || (stroke.last && stroke.last[0] === c[0] && stroke.last[1] === c[1])) return; stroke.last = c; const L = levelOf(), n = cur(); if (armed === 'erase') erase(c[0], c[1], n, L, stroke.log); else place(armed, c[0], c[1], n, L, stroke.log); };
  const canPaint = () => armed && ctx.settings.mode2d && !ctx.playing && (document.body.dataset.page || 'world') === 'world';
  const onDown = e => { if (!canPaint() || e.button !== 0 || e.target !== dom()) return; e.preventDefault(); e.stopImmediatePropagation(); ensure(); if (!stroke) drawLevels(); stroke = { log: [], last: null, id: e.pointerId }; try { dom().setPointerCapture(e.pointerId); } catch (er) { /* fine */ } paintAt(e); };
  const onMove = e => { if (stroke && e.pointerId === stroke.id) { e.stopImmediatePropagation(); paintAt(e); } };
  const onUp = e => { if (stroke && e.pointerId === stroke.id) { e.stopImmediatePropagation(); const s = stroke; stroke = null; commit(s.log); } };
  const hook = () => { const el = dom(); if (!el || el._g2) return; el._g2 = 1; el.addEventListener('pointerdown', onDown, true); el.addEventListener('pointermove', onMove, true); el.addEventListener('pointerup', onUp, true); el.addEventListener('pointercancel', onUp, true); };
  const arm = id => { armed = armed === id ? null : id; drawPalette(); const el = dom(); if (el) el.style.cursor = armed ? 'crosshair' : ''; if (armed && ctx.select) ctx.select(null); };
  window.addEventListener('keydown', e => { if (e.key === 'Escape' && armed && !/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) arm(armed); });

  /* ---------- sprites made from Art frames ---------- */
  const sprites = () => { const d = raw(); return d && Array.isArray(d.sprites) ? d.sprites : []; };
  const texCache = new Map();
  const texFor = url => { let t = texCache.get(url); if (!t) { t = new THREE.TextureLoader().load(url); t.colorSpace = THREE.SRGBColorSpace; texCache.set(url, t); if (texCache.size > 80) { const k = texCache.keys().next().value; texCache.get(k).dispose(); texCache.delete(k); } } return t; };
  const meshOf = o => { let m = null; o.traverse(c => { if (!m && c.isMesh && c.material && 'map' in c.material) m = c; }); return m; };
  const applySprite = (o, frame = 0) => { const s = sprites().find(x => x.id === o.userData.sprite), m = meshOf(o); if (!s || !m || !s.frames.length) return; const t = texFor(s.frames[frame % s.frames.length]); if (m.material.map !== t) { m.material.map = t; m.material.needsUpdate = true; } };
  const shrink = (c, max = 128) => { const k = Math.min(1, max / Math.max(c.width, c.height)), out = document.createElement('canvas'); out.width = Math.max(1, Math.round(c.width * k)); out.height = Math.max(1, Math.round(c.height * k)); out.getContext('2d').drawImage(c, 0, 0, out.width, out.height); return out.toDataURL('image/png'); };
  const spriteFromCanvases = (canvases, { name = 'My sprite', fps = 6, anims = null, src = null } = {}) => { const d = ensure(); if (!Array.isArray(d.sprites)) d.sprites = []; const frames = canvases.slice(0, 12).map(c => shrink(c)); if (!frames.length) return null;
    let s = src && d.sprites.find(x => x.src && x.src.from === src.from); if (s) Object.assign(s, { frames, fps: clamp(fps, 1, 24), anims: anims || s.anims || null, src }); else { s = { id: Math.random().toString(36).slice(2, 8), name: String(name).slice(0, 30), fps: clamp(fps, 1, 24), frames, anims, src }; d.sprites.push(s); if (d.sprites.length > 12) d.sprites.shift(); }
    drawPalette(); refreshSprites(); changed(); return s; };
  const spriteFromArt = (frameIds, opt = {}) => { const A = ctx.art; if (!A || !A.frameCanvas) return null; const n = A.frameCount ? A.frameCount() : 1, ids = (Array.isArray(frameIds) && frameIds.length ? frameIds : Array.from({ length: n }, (_, i) => i)).map(i => +String(i).replace(/^art:frame:/, '')).filter(i => i >= 0 && i < n);
    const cs = ids.map(i => A.frameCanvas(i)).filter(Boolean); return spriteFromCanvases(cs, { name: opt.name || 'My hero', fps: opt.fps || (A.fps ? A.fps() : 6), anims: opt.anims || null, src: { from: 'art', frames: ids } }); };
  const refreshSprites = () => ctx.things().forEach(o => { if (o.userData.sprite) applySprite(o); });
  let animT = 0; bus.on('frame', dt => { if (!sprites().length) return; animT += dt || 0; for (const o of ctx.things()) { const id = o.userData.sprite; if (!id || !o.visible) continue; const s = sprites().find(x => x.id === id); if (s && s.frames.length > 1) applySprite(o, Math.floor(animT * s.fps)); } });
  bus.on('studio', id => { if (id !== 'world') return; const s = sprites().find(x => x.src && x.src.from === 'art'); if (s && ctx.art && ctx.art.frameCanvas && ctx.project.art) { try { spriteFromArt(s.src.frames, { name: s.name, fps: s.fps, anims: s.anims }); } catch (e) { /* Art is not ready: keep the old frames */ } } });

  /* ---------- palette, levels strip and level panel ---------- */
  const root = h('div', { id: 'g2', 'aria-label': '2D level editor' }), palEl = h('div', { id: 'g2-palette', role: 'toolbar', 'aria-label': 'Tiles' }), lvEl = h('div', { id: 'g2-levels', role: 'toolbar', 'aria-label': 'Levels' }), panel = h('div', { id: 'g2-level' });
  root.append(panel, lvEl, palEl);
  const swatch = t => { const c = h('canvas', { width: 60, height: 60, 'aria-hidden': 'true' }); try { const def = ctx.listAssets().find(a => a.id === t.asset), o = def && def.make(), m = o && meshOf(o), img = m && m.material.map && m.material.map.image; if (img) { const k = Math.min(60 / img.width, 60 / img.height); c.getContext('2d').drawImage(img, (60 - img.width * k) / 2, (60 - img.height * k) / 2, img.width * k, img.height * k); } } catch (e) { /* plain button */ } return c; };
  const swCache = new Map();
  function drawPalette() { palEl.textContent = ''; palEl.append(h('span', { class: 'g2-cap' }, 'Tiles'));
    const b = (id, label, inner) => { const el = h('button', { type: 'button', 'data-tile': id, title: label + (id === 'erase' ? '' : ': click, then paint on the grid'), 'aria-label': label, 'aria-pressed': armed === id ? 'true' : 'false', class: armed === id ? 'on' : '', onclick: () => arm(id) }, inner); palEl.append(el); };
    b('erase', 'Eraser', h('span', null, 'Erase'));
    TILES.forEach(t => { if (!swCache.has(t.id)) swCache.set(t.id, swatch(t)); const c = h('canvas', { width: 60, height: 60, 'aria-hidden': 'true' }); c.getContext('2d').drawImage(swCache.get(t.id), 0, 0); b(t.id, t.name, c); });
    sprites().forEach(s => { const im = h('img', { alt: '', width: 30, height: 30 }); im.src = s.frames[0]; b('spr:' + s.id, s.name + ' (your sprite)', im); }); }
  function drawLevels() { lvEl.textContent = ''; lvEl.append(h('span', { class: 'g2-cap' }, 'Levels')); const d = raw(), list = has() ? d.levels : [{ name: 'Level 1' }];
    list.forEach((l, i) => lvEl.append(h('button', { type: 'button', class: i === cur() ? 'on' : '', 'aria-pressed': i === cur() ? 'true' : 'false', title: 'Show ' + (l.name || 'Level ' + (i + 1)), onclick: () => { ensure(); showLevel(i, false); changed(); } }, (i + 1) + '. ' + String(l.name || 'Level').slice(0, 16))));
    lvEl.append(h('button', { type: 'button', title: 'Add a new, empty level after this one', onclick: () => addLevel() }, 'Add level'), h('button', { type: 'button', title: 'Copy this level', onclick: () => dupLevel() }, 'Duplicate'), h('span', { class: 'g2-sp' }),
      h('button', { type: 'button', id: 'g2-px-btn', 'aria-expanded': ctx.parallax && ctx.parallax.isOpen() ? 'true' : 'false', title: 'Background and foreground layers that scroll at their own speeds', onclick: e => { ensure(); if (ctx.parallax) ctx.parallax.toggle(e.currentTarget); } }, 'Parallax layers'),
      h('button', { type: 'button', 'aria-expanded': panel.classList.contains('on') ? 'true' : 'false', title: 'Level size, lives, time limit, backdrop and music', onclick: e => { ensure(); const on = panel.classList.toggle('on'); e.currentTarget.setAttribute('aria-expanded', on ? 'true' : 'false'); syncPanel(); } }, 'Level settings')); }
  const setL = (k, v) => { const d = ensure(); d.levels[d.cur] = fixLevel({ ...d.levels[d.cur], [k]: v }); bgKey = ''; drawBackdrop(); if (k === 'name') drawLevels(); changed(); };
  function syncPanel() { if (!panel.classList.contains('on')) return; const L = levelOf() || fixLevel({}); panel.textContent = '';
    const f = (label, el) => h('label', null, label, el), num = (k, min, max) => h('input', { type: 'number', min, max, value: L[k], onchange: e => setL(k, e.target.value) });
    panel.append(f('Name', h('input', { type: 'text', maxlength: 40, value: L.name, onchange: e => setL('name', e.target.value) })), f('Width (tiles)', num('w', 12, 160)), f('Height (tiles)', num('h', 6, 24)), f('Lives', num('lives', 1, 9)), f('Time limit (0 = none)', num('time', 0, 999)),
      f('Backdrop', h('select', { onchange: e => setL('bg', e.target.value) }, BGS.map(([id, nm]) => h('option', { value: id, selected: L.bg === id ? '' : null }, nm)))),
      f('Music', h('select', { onchange: e => setL('music', e.target.value) }, [['none', 'None'], ['song', 'My song from Sound'], ...(ctx.chip ? ctx.chip.tunes().map(t => ['chip:' + t.id, 'Chiptune: ' + t.name]) : [])].map(([id, nm]) => h('option', { value: id, selected: L.music === id ? '' : null }, nm)))),
      h('button', { type: 'button', style: 'min-height:44px;align-self:flex-end', onclick: () => renameOrDelete() }, 'Delete this level')); }
  const addLevel = async () => { const d = ensure(); if (d.levels.length >= 20) return ctx.toast('Twenty levels is the most one game can have.'); const name = await askPrompt(ctx, 'Name the new level', { label: 'Level name', value: 'Level ' + (d.levels.length + 1), maxLength: 40 }); if (name == null) return; d.levels.push(fixLevel({ ...levelOf(), px: undefined, name: name || 'Level ' + (d.levels.length + 1) })); showLevel(d.levels.length - 1, false); const L = levelOf(), log = []; for (let x = 0; x < Math.min(L.w, 14); x++) place('ground', x, 0, cur(), L, log); place('start', 1, 1, cur(), L, log); commit(log); };
  const dupLevel = () => { const d = ensure(), from = d.cur; if (d.levels.length >= 20) return; d.levels.push(fixLevel({ ...d.levels[from], px: d.levels[from].px ? JSON.parse(JSON.stringify(d.levels[from].px)) : undefined, name: (d.levels[from].name + ' copy').slice(0, 40) })); const n = d.levels.length - 1, L = levelOf(from), log = []; tilesOf(from).forEach(o => { const [cx, cy] = posCell(L, o.position.x, o.position.y); place(o.userData.tile, cx, cy, n, L, log); }); showLevel(n, false); commit(log); };
  const renameOrDelete = async () => { const d = ensure(); if (d.levels.length < 2) return ctx.toast('A game needs at least one level.'); if (!(await askConfirm(ctx, 'Delete “' + d.levels[d.cur].name + '” and everything painted in it?', { title: 'Delete level', ok: 'Delete', danger: true }))) return; const n = d.cur, log = []; tilesOf(n).forEach(o => { ctx.removeObject(o, { silent: true }); log.push({ o, add: false }); }); d.levels.splice(n, 1); ctx.things().forEach(o => { if (o.userData.level > n) o.userData.level--; }); ctx.clearHistory && ctx.clearHistory(); showLevel(Math.min(n, d.levels.length - 1), false); changed(); };
  const mount = () => { const vp = document.getElementById('viewport') || (dom() && dom().parentElement); if (vp && root.parentElement !== vp) { if (getComputedStyle(vp).position === 'static') vp.style.position = 'relative'; vp.appendChild(root); } hook(); };

  /* ---------- applyLevel: turn a character grid into a level that can always be finished ---------- */
  function repair(json) {
    const fixed = [], note = t => { if (!fixed.includes(t)) fixed.push(t); }, legend = {};
    TILES.forEach(t => { legend[t.ch] = t.id; }); legend['.'] = '.'; legend[' '] = '.';
    if (json.legend && typeof json.legend === 'object') for (const [ch, nm] of Object.entries(json.legend)) { const k = String(nm).toLowerCase().trim(), id = byId(k) ? k : ALIAS[k]; if (String(ch).length === 1 && id) legend[ch] = id; }
    let rows = Array.isArray(json.rows) ? json.rows.map(r => String(r == null ? '' : r)) : Array.isArray(json.grid) ? json.grid.map(r => (Array.isArray(r) ? r.join('') : String(r))) : [];
    if (!rows.length) { rows = ['']; note('The level was empty, so a flat one was made'); }
    const H = clamp(json.h || rows.length, 6, 24), W = clamp(json.w || Math.max(...rows.map(r => r.length)), 12, 160);
    if (rows.length > H) { rows = rows.slice(rows.length - H); note('Trimmed rows that did not fit'); } if (rows.some(r => r.length !== W)) note('Made every row the same width');
    while (rows.length < H) rows.unshift('');
    let unknown = 0; const g = []; for (let y = 0; y < H; y++) { const r = rows[H - 1 - y]; g.push(Array.from({ length: W }, (_, x) => { const ch = r[x]; if (ch == null) return '.'; const id = legend[ch]; if (!id) { unknown++; return '.'; } return id; })); }
    if (unknown) note('Cleared ' + unknown + ' unknown tile' + (unknown > 1 ? 's' : ''));
    const get = (x, y) => (x < 0 || x >= W || y < 0 || y >= H ? '.' : g[y][x]), set = (x, y, v) => { if (x >= 0 && x < W && y >= 0 && y < H) g[y][x] = v; }, solid = (x, y) => SOLID.has(get(x, y));
    const find = id => { const out = []; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (g[y][x] === id) out.push([x, y]); return out; };
    // one start (leftmost), one goal (rightmost)
    let starts = find('start').sort((a, b) => a[0] - b[0]); if (starts.length > 1) { starts.slice(1).forEach(([x, y]) => set(x, y, '.')); note('Kept one player start'); }
    let goals = find('goal').sort((a, b) => b[0] - a[0]); if (goals.length > 1) { goals.slice(1).forEach(([x, y]) => set(x, y, '.')); note('Kept one goal flag'); }
    let S = starts[0], G = goals[0]; if (!S) { S = [1, 1]; note('Added a player start'); } if (!G || G[0] <= S[0] + 1) { if (G) set(G[0], G[1], '.'); G = [W - 2, 1]; note(goals.length ? 'Moved the goal to the far end' : 'Added a goal flag'); }
    // stand each on ground
    const settle = (P, id, what) => { let [x, y] = P; set(x, y, '.'); while (y > 0 && !solid(x, y - 1)) y--; if (y === 0 || !solid(x, y - 1)) { for (let i = -1; i <= 1; i++) if (!solid(x + i, 0)) set(x + i, 0, 'ground'); y = 1; note('Added ground under the ' + what); } else if (y !== P[1]) note('Stood the ' + what + ' on the ground');
      if (y > H - 2) { y = H - 2; set(x, y - 1, 'ground'); } [0, 1].forEach(d => { if (get(x, y + d) !== '.' ) set(x, y + d, '.'); }); set(x, y, id);
      let cleared = 0; for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) if (DANGER.has(get(x + dx, y + dy))) { set(x + dx, y + dy, '.'); cleared++; } if (cleared) note('Moved danger away from the ' + what); return [x, y]; };
    S = settle(S, 'start', 'start'); G = settle(G, 'goal', 'goal');
    // keys and doors: never more doors than keys
    const doors = find('door'), keys = find('key'); if (doors.length > keys.length) { doors.slice(keys.length).forEach(([x, y]) => set(x, y, '.')); note('Removed a door that had no key'); }
    // walk from start to goal: every gap at most 4 tiles, every step up at most 3
    let hc = S[1], gap = 0, bridged = 0, lowered = 0;
    for (let x = S[0] + 1; x <= G[0]; x++) {
      const isGoal = x === G[0]; let best = null;
      for (let y = 1; y < H - 1; y++) { const c = get(x, y); if (!solid(x, y - 1) || solid(x, y) || solid(x, y + 1) || (DANGER.has(c) && c !== 'flyer' && c !== 'walker') ) continue; if (y <= hc + 3 && (best == null || Math.abs(y - hc) < Math.abs(best - hc))) best = y; }
      if (isGoal) { if (G[1] > hc + 3 || best == null || best !== G[1]) { if (G[1] > hc + 3) { set(x, G[1], '.'); const ny = Math.min(H - 2, hc); for (let y = ny; y < H; y++) if (solid(x, y) || get(x, y) !== '.') set(x, y, '.'); set(x, ny - 1, 'ground'); set(x, ny, 'goal'); G = [x, ny]; note('Lowered the goal so it can be reached'); } } break; }
      if (best != null) { hc = best; gap = 0; continue; }
      gap++; if (gap > 4) { const fy = Math.max(1, Math.min(H - 2, hc)); set(x, fy - 1, 'ground'); [0, 1].forEach(d => set(x, fy + d, get(x, fy + d) === 'coin' ? 'coin' : '.')); hc = fy; gap = 0; bridged++; }
      else { // a wall taller than the jump: cut it down
        let top = -1; for (let y = H - 1; y >= 0; y--) if (solid(x, y)) { top = y; break; } if (top >= hc + 3 && solid(x, hc) ) { for (let y = hc + 3; y <= top; y++) set(x, y, '.'); lowered++; hc = hc + 3; gap = 0; } }
    }
    if (bridged) note('Bridged ' + bridged + ' gap' + (bridged > 1 ? 's' : '') + ' that were too wide to jump'); if (lowered) note('Lowered ' + lowered + ' wall' + (lowered > 1 ? 's' : '') + ' that were too tall to climb');
    return { g, W, H, fixed };
  }
  function applyLevel(json, { as = 'new' } = {}) {
    if (typeof json === 'string') { try { json = JSON.parse(json); } catch (e) { return { ok: false, count: 0, fixed: [], error: 'That level could not be read.' }; } }
    if (!json || typeof json !== 'object') return { ok: false, count: 0, fixed: [], error: 'That level could not be read.' };
    if (ctx.playing) ctx.stopPlay(); if (!ctx.settings.mode2d) ctx.setMode2d(true);
    const { g, W, H, fixed } = repair(json), d = ensure(), log = []; let n = d.cur;
    const meta = fixLevel({ name: json.name || 'New level', w: W, h: H, bg: { grass: 'hills', ice: 'hills', castle: 'cave' }[json.theme] || json.theme || (typeof json.bg === 'string' ? json.bg : 'hills'), lives: json.lives, time: json.time, music: d.levels[n] ? d.levels[n].music : 'none' });
    if (as === 'replace' || (d.levels.length === 1 && !tilesOf(0).length)) { tilesOf(n).forEach(o => { ctx.removeObject(o, { silent: true }); log.push({ o, add: false }); }); d.levels[n] = meta; }
    else { if (d.levels.length >= 20) return { ok: false, count: 0, fixed, error: 'Twenty levels is the most one game can have.' }; d.levels.push(meta); n = d.levels.length - 1; }
    showLevel(n, false); let count = 0; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (g[y][x] !== '.' && place(g[y][x], x, y, n, meta, log)) count++;
    commit(log); const [sx] = cellPos(meta, 0, 0); ctx.controls.target.set(sx + Math.min(W, 16) / 2, 4, 0); ctx.camera.position.set(sx + Math.min(W, 16) / 2, 5, 30);
    return { ok: true, count, fixed, level: n, name: meta.name };
  }
  const toGrid = n => { const L = levelOf(n); if (!L) return null; const rows = Array.from({ length: L.h }, () => Array(L.w).fill('.')); tilesOf(n == null ? cur() : n).forEach(o => { const [x, y] = posCell(L, o.position.x, o.position.y), t = byId(o.userData.tile); if (t && x >= 0 && y >= 0 && x < L.w && y < L.h) rows[L.h - 1 - y][x] = t.ch; }); return { name: L.name, w: L.w, h: L.h, rows: rows.map(r => r.join('')), legend: Object.fromEntries(TILES.map(t => [t.ch, t.id])) }; };
  const summary = () => { if (!has()) { const n = ctx.things().filter(o => /^sp_/.test(o.userData.assetId || '')).length; return '2D GAME: no painted levels yet' + (n ? ' (' + n + ' loose 2D pieces in the world)' : '') + '.'; }
    const d = raw(); return '2D GAME: ' + d.levels.length + ' level' + (d.levels.length > 1 ? 's' : '') + '. ' + d.levels.map((l, i) => { const L = fixLevel(l), by = {}; tilesOf(i).forEach(o => { const t = byId(o.userData.tile); const k = t ? t.kind : 'other'; by[k] = (by[k] || 0) + 1; }); return (i + 1) + '. "' + L.name + '" ' + L.w + 'x' + L.h + ', ' + L.lives + ' lives' + (L.time ? ', ' + L.time + ' s' : '') + ', ' + (Object.entries(by).map(([k, v]) => v + ' ' + k).join(', ') || 'empty') + (i === d.cur ? ' (open)' : ''); }).join(' | ').slice(0, 1500); };
  const playInfo = n => { if (!has() || !ctx.settings.mode2d) return null; const d = raw(); n = clamp(n == null ? d.cur : n, 0, d.levels.length - 1); const L = fixLevel(d.levels[n]); return { level: n, count: d.levels.length, name: L.name, lives: L.lives, time: L.time, minX: -L.w / 2, maxX: L.w / 2, minY: 0, maxY: L.h, music: L.music }; };

  /* ---------- three built-in starter levels (work without AI) ---------- */
  const STARTERS = [
    { name: 'Green Run', theme: 'hills', rows: ['........................................', '........................................', '........................................', '..............o.o.......................', '.............-----...........o..........', '.........o..............BBB.....o.......', '........BBB....................BBB......', '....o..............E................C...', 'P...........^^.......####.........####G.', '##########..######..######..###########.', '##########..######..######..############', '##########..######..######..############'] },
    { name: 'Crystal Cave', theme: 'cave', lives: 3, rows: ['########################################', '........................................', '...........o...............K............', '..........BBB.............---...........', '....o..............o..............o.....', '...---.....F......BBB.......F....---....', '..................................... G.', 'P.......BB.....C.......BB.....D.....####', '####....BB...####......BB...###.....####', '####^^^^BB...####..E...BB...###^^...####', '#############################.##########', '########################################'] },
    { name: 'Star Hop', theme: 'space', time: 90, rows: ['........................................', '..................o.....................', '.................---..........o.........', '..........o..............H...---........', '.........---.....F......---.............', '....o...........................o.....G.', '...---....C.........---........---..----', 'P.......-----..............E............', '---..............----....------.........', '........................................', '........................................', '........................................'] }
  ];
  const starter = i => applyLevel(STARTERS[clamp(i, 0, STARTERS.length - 1)], { as: 'new' });

  /* ---------- music while playing ---------- */
  let tune = null; const stopTune = () => { if (tune) { try { tune.pause(); URL.revokeObjectURL(tune.src); } catch (e) { /* gone */ } tune = null; } };
  bus.on('mode', async m => { stopTune(); if (m !== 'play') return; const p = playInfo(); if (!p || p.music !== 'song' || !ctx.songAudio) return; try { const s = await ctx.songAudio(); if (!s || !s.blob || !ctx.playing) return; tune = new Audio(URL.createObjectURL(s.blob)); tune.loop = true; tune.volume = .5; tune.play().catch(() => {}); } catch (e) { /* no song: play in silence */ } });

  /* ---------- wiring ---------- */
  bus.on('project-loaded', afterLoad); let atT = 0; const atSoon = () => { clearTimeout(atT); atT = setTimeout(() => autotile(cur()), 300); }; bus.on('added', o => { if (o && o.userData && o.userData.tile === 'ground') atSoon(); }); bus.on('changed', () => { if (has()) atSoon(); }); let atSig = ''; setInterval(() => { if (document.hidden || !has() || ctx.playing) return; const n = cur(), ts = tilesOf(n), sig = n + ':' + ts.length + ':' + (ts[0] ? ts[0].uuid : ''); if (sig !== atSig) { atSig = sig; autotile(n); } }, 1000); bus.on('settings', () => { mount(); bgKey = ''; drawBackdrop(); autotile(cur()); });
  bus.on('mode', m => { if (m !== 'play' && has()) { bgKey = ''; setTimeout(() => { showLevel(cur(), false); }, 0); } if (m === 'play' && armed) arm(armed); });
  ctx.game2d = { autotile: () => autotile(cur()), palette: () => [...TILES.map(t => ({ id: t.id, name: t.name, kind: t.kind, ch: t.ch, asset: t.asset })), ...sprites().map(s => ({ id: 'spr:' + s.id, name: s.name, kind: 'player' }))],
    applyLevel, summary, get levels() { return has() ? raw().levels.map(fixLevel) : []; }, cur, goLevel: n => { ensure(); showLevel(n, false); changed(); return cur(); }, showLevel, playInfo, toGrid, repair: j => { const r = repair(j); return { fixed: r.fixed, w: r.W, h: r.H, rows: r.g.slice().reverse().map(row => row.map(id => (id === '.' ? '.' : byId(id).ch)).join('')) }; },
    add: id => { ensure(); const L = levelOf(), log = [], [cx] = posCell(L, ctx.controls.target.x, 0); let cy = 1; while (cy < L.h - 1 && at(L, cur(), cx, cy).length) cy++; const o = place(id, clamp(cx, 0, L.w - 1), cy, cur(), L, log); commit(log); return o; },
    pick: id => { if (armed !== id) arm(id); }, shown: () => (ctx.playing ? shownN : cur()), backdrops: () => BGS.filter(b => BG_DRAW[b[0]]), backdropCanvas: (key, i, w = 1024, hh = 256) => { const L = BG_DRAW[key]; if (!L || !L[i]) return null; const c = document.createElement('canvas'); c.width = w; c.height = hh; L[i](c.getContext('2d'), w, hh); return c; }, redrawBackdrop: () => { bgKey = ''; drawBackdrop(); }, drawLevels: () => drawLevels(), armed: () => armed, sprites, spriteFromArt, spriteFromCanvases, starters: () => STARTERS.map(s => s.name), starter, tiles: TILES };
  if (ctx.summaryParts) ctx.summaryParts.game2d = summary;
  if (ctx.addCommand) { ctx.addCommand({ id: 'g2:starter', label: 'Add a ready-made 2D level', studio: 'world', run: () => { const r = starter(has() ? raw().levels.length % STARTERS.length : 0); if (r.ok) ctx.toast('Added “' + r.name + '”. Press Run to play it.'); } }); ctx.addCommand({ id: 'g2:level', label: '2D level settings', studio: 'world', run: () => { ctx.goStudio('world'); ctx.setMode2d(true); ensure(); panel.classList.add('on'); syncPanel(); } }); }
  if (ctx.library && ctx.library.accept) ctx.library.accept('game2d', { kinds: ['image'], label: '2D game sprite', take: async item => { let cs = []; if (item.from === 'art' && ctx.art && ctx.art.frameCanvas) { const s = spriteFromArt(null, { name: 'My hero' }); if (s) { ctx.goStudio('world'); ctx.setMode2d(true); ctx.toast('Your Art frames are now a sprite in the tile palette.'); return true; } }
      const c = await ctx.library.toCanvas(item); if (c) cs = [c]; const s = spriteFromCanvases(cs, { name: item.name || 'My sprite' }); if (!s) return false; ctx.goStudio('world'); ctx.setMode2d(true); ctx.toast('“' + s.name + '” is now in the tile palette.'); return true; } });
  mount(); drawPalette(); drawLevels(); setTimeout(() => { mount(); afterLoad(); }, 0);
}
