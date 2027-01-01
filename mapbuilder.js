// Nexus Studio — Map builder: a top-down terrain map made from movable props (rivers, ponds, rocks, trees, a log bridge and more),
// with moving water, an optional grid, and character tokens from the story bible. Props snap to the grid, rotate and scale;
// every change is one step of Story & World's undo. Everything is drawn on this device; nothing is uploaded.
// Saved in project.lore.tmap = { cur, maps: [{ id, name, ground, grid, snap, cell, props: [{ id, k, x, y, r, s }], tokens: [{ id, name, color, entry, x, y }] }] }
// with x, y in map units (the map is 1200 × 800).
import { h } from './ui.js';

const uid = () => Math.random().toString(36).slice(2, 9);
const W = 1200, H = 800, TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rnd = seed => { let s = 0; for (const c of String(seed)) s = (s * 31 + c.charCodeAt(0)) >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); };
export const GROUNDS = { grass: ['Grass', '#6f9a4a', '#5d8a3c', '#86ad5c'], meadow: ['Meadow', '#8aae57', '#789d47', '#a3c46f'], sand: ['Sand', '#d9c08a', '#c8ad74', '#e8d4a4'], dirt: ['Dirt', '#9a7750', '#876642', '#ad8a60'], snow: ['Snow', '#e8eef4', '#d3dde8', '#f7fafc'], stone: ['Stone', '#8d8f93', '#7b7d82', '#a2a4a8'] };
const TOKEN_COLORS = ['#f04be0', '#3de0ff', '#ffb547', '#5cf2a6', '#a78bfa', '#ff6b5e', '#6aa5ff', '#f2f5fc'];

/* ---------- props: each draws itself centred on 0,0 ---------- */
const water = (g, path, t, anim, len = 200) => { g.save(); path(); g.fillStyle = '#3b86bf'; g.fill(); g.clip(); const gr = g.createLinearGradient(0, -40, 0, 40); gr.addColorStop(0, 'rgba(120,200,240,.45)'); gr.addColorStop(.5, 'rgba(40,110,170,0)'); gr.addColorStop(1, 'rgba(20,70,120,.35)'); g.fillStyle = gr; g.fillRect(-len, -len, len * 2, len * 2); g.restore(); };
const ripples = (g, drawLine, t, anim, speed = 26) => { g.save(); g.strokeStyle = 'rgba(225,245,255,.55)'; g.lineWidth = 2; g.lineCap = 'round'; g.setLineDash([10, 18]); g.lineDashOffset = anim ? -t * speed : 0; drawLine(); g.restore(); };
const blob = (g, r, n, rr) => { g.beginPath(); for (let i = 0; i <= n; i++) { const a = i / n * TAU, k = r * (1 + (rr[i % rr.length] - .5) * .35); i ? g.lineTo(Math.cos(a) * k, Math.sin(a) * k) : g.moveTo(Math.cos(a) * k, Math.sin(a) * k); } g.closePath(); };
const shadow = (g, rx, ry, dx = 5, dy = 6) => { g.fillStyle = 'rgba(20,30,10,.28)'; g.beginPath(); g.ellipse(dx, dy, rx, ry, 0, 0, TAU); g.fill(); };
export const PROPS = {
  river: { n: 'River', hw: 100, hh: 32, layer: 0, draw(g, t, a) { g.fillStyle = '#7d6240'; g.beginPath(); g.roundRect(-100, -32, 200, 64, 10); g.fill();
    water(g, () => { g.beginPath(); g.rect(-100, -26, 200, 52); }, t, a); ripples(g, () => { [-12, 2, 14].forEach((y, i) => { g.beginPath(); g.moveTo(-96, y); g.bezierCurveTo(-40, y - 5, 40, y + 5, 96, y); g.stroke(); }); }, t, a); g.strokeStyle = 'rgba(240,250,255,.5)'; g.lineWidth = 2; g.beginPath(); g.moveTo(-100, -25); g.lineTo(100, -25); g.moveTo(-100, 25); g.lineTo(100, 25); g.stroke(); } },
  bend: { n: 'River bend', hw: 66, hh: 66, layer: 0, draw(g, t, a) { const cx = -66, cy = 66; g.fillStyle = '#7d6240'; g.beginPath(); g.arc(cx, cy, 106, -Math.PI / 2, 0); g.arc(cx, cy, 26, 0, -Math.PI / 2, true); g.closePath(); g.fill();
    water(g, () => { g.beginPath(); g.arc(cx, cy, 100, -Math.PI / 2, 0); g.arc(cx, cy, 32, 0, -Math.PI / 2, true); g.closePath(); }, t, a, 140); ripples(g, () => { [52, 66, 80].forEach(r => { g.beginPath(); g.arc(cx, cy, r, -Math.PI / 2, 0); g.stroke(); }); }, t, a); } },
  pond: { n: 'Pond', hw: 70, hh: 52, layer: 0, draw(g, t, a) { const rr = [.5, .8, .3, .6, .9, .4, .7, .2, .6, .5]; g.save(); g.scale(1, .74); g.fillStyle = '#7d6240'; blob(g, 74, 20, rr); g.fill(); water(g, () => blob(g, 66, 20, rr), t, a, 90);
    g.strokeStyle = 'rgba(225,245,255,.5)'; g.lineWidth = 2; for (let i = 0; i < 3; i++) { const p = a ? ((t * .35 + i / 3) % 1) : (i + 1) / 4; g.globalAlpha = 1 - p; g.beginPath(); g.arc(-10 + i * 12, -6 + i * 5, 6 + p * 34, 0, TAU); g.stroke(); } g.globalAlpha = 1; g.restore(); } },
  path: { n: 'Dirt path', hw: 100, hh: 20, layer: 0, draw(g) { g.fillStyle = '#b8935f'; g.beginPath(); g.roundRect(-100, -20, 200, 40, 14); g.fill(); g.fillStyle = 'rgba(90,60,30,.35)'; for (let i = 0; i < 14; i++) { g.beginPath(); g.arc(-90 + i * 14 + (i % 3) * 3, (i % 2 ? -8 : 7), 2.2, 0, TAU); g.fill(); } } },
  bridge: { n: 'Log bridge', hw: 46, hh: 38, layer: 1, draw(g) { shadow(g, 44, 34, 4, 5); for (let i = 0; i < 8; i++) { const x = -42 + i * 12; const gr = g.createLinearGradient(x - 5, 0, x + 5, 0); gr.addColorStop(0, '#6b4424'); gr.addColorStop(.5, '#a8743f'); gr.addColorStop(1, '#5a391d'); g.fillStyle = gr; g.beginPath(); g.roundRect(x - 5.5, -36, 11, 72, 5); g.fill(); g.fillStyle = '#c8955a'; g.beginPath(); g.ellipse(x, -36, 5, 2.5, 0, 0, TAU); g.fill(); }
    g.strokeStyle = '#d9c59a'; g.lineWidth = 2; [-26, 26].forEach(y => { g.beginPath(); g.moveTo(-48, y); g.lineTo(48, y); g.stroke(); }); } },
  rock: { n: 'Rock', hw: 22, hh: 18, layer: 2, draw(g) { shadow(g, 20, 14); g.fillStyle = '#8b8e94'; g.beginPath(); g.moveTo(-20, 4); g.lineTo(-12, -14); g.lineTo(8, -17); g.lineTo(21, -3); g.lineTo(14, 14); g.lineTo(-10, 15); g.closePath(); g.fill(); g.fillStyle = '#b3b6bb'; g.beginPath(); g.moveTo(-12, -14); g.lineTo(8, -17); g.lineTo(4, -2); g.lineTo(-10, 0); g.closePath(); g.fill(); } },
  boulders: { n: 'Boulders', hw: 38, hh: 28, layer: 2, draw(g) { [[-16, 4, 1], [14, -6, .8], [16, 14, .6]].forEach(([x, y, s]) => { g.save(); g.translate(x, y); g.scale(s, s); PROPS.rock.draw(g); g.restore(); }); } },
  tree: { n: 'Leafy tree', hw: 34, hh: 34, layer: 3, draw(g, t, a, seed = 0) { shadow(g, 32, 26, 9, 10); const sw = a ? Math.sin(t * 1.3 + seed) * 1.6 : 0; g.save(); g.translate(sw, sw * .4);
    [['#3f6e2c', 30, 0, 0], ['#4f8a36', 22, -8, -7], ['#5f9c40', 16, 9, -9], ['#6fb04a', 11, -2, -13]].forEach(([c, r, x, y]) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); }); g.restore(); } },
  pine: { n: 'Pine tree', hw: 28, hh: 28, layer: 3, draw(g, t, a, seed = 0) { shadow(g, 26, 22, 8, 9); const sw = a ? Math.sin(t * 1.1 + seed) * .06 : 0; g.save(); g.rotate(sw);
    [['#24503a', 27], ['#2f6647', 19], ['#3d7d57', 11]].forEach(([c, r]) => { g.fillStyle = c; g.beginPath(); for (let i = 0; i <= 18; i++) { const an = i / 18 * TAU, k = i % 2 ? r * .72 : r; g.lineTo(Math.cos(an) * k, Math.sin(an) * k); } g.closePath(); g.fill(); }); g.fillStyle = '#5a3a22'; g.beginPath(); g.arc(0, 0, 3, 0, TAU); g.fill(); g.restore(); } },
  bush: { n: 'Bush', hw: 22, hh: 16, layer: 2, draw(g) { shadow(g, 20, 13, 4, 5); [[-9, 2, 11, '#4c8434'], [8, 0, 12, '#5a9a3e'], [0, -6, 10, '#6aae4b']].forEach(([x, y, r, c]) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); }); } },
  flowers: { n: 'Flowers', hw: 24, hh: 20, layer: 1, draw(g) { const c = ['#f7d34a', '#f26d8f', '#ffffff', '#b889f5']; for (let i = 0; i < 14; i++) { const an = i * 2.4, r = 4 + (i * 7) % 17; g.fillStyle = c[i % 4]; g.beginPath(); g.arc(Math.cos(an) * r, Math.sin(an) * r * .8, 2.6, 0, TAU); g.fill(); } } },
  reeds: { n: 'Reeds', hw: 20, hh: 18, layer: 2, draw(g, t, a, seed = 0) { g.strokeStyle = '#6f8f3a'; g.lineWidth = 2; g.lineCap = 'round'; for (let i = 0; i < 9; i++) { const x = -16 + i * 4, sw = a ? Math.sin(t * 2 + i + seed) * 3 : 0; g.beginPath(); g.moveTo(x, 14); g.quadraticCurveTo(x, 0, x + sw + (i % 3 - 1) * 3, -14); g.stroke(); g.fillStyle = '#7a5533'; g.beginPath(); g.ellipse(x + sw + (i % 3 - 1) * 3, -14, 1.8, 4, 0, 0, TAU); g.fill(); } } },
  tent: { n: 'Tent', hw: 30, hh: 26, layer: 2, draw(g) { shadow(g, 30, 24, 6, 7); g.fillStyle = '#d9783a'; g.beginPath(); g.moveTo(-28, -22); g.lineTo(28, -22); g.lineTo(28, 22); g.lineTo(-28, 22); g.closePath(); g.fill(); g.fillStyle = '#b85d27'; g.beginPath(); g.moveTo(-28, -22); g.lineTo(28, -22); g.lineTo(28, 0); g.lineTo(-28, 0); g.closePath(); g.fill(); g.strokeStyle = '#f2c79a'; g.lineWidth = 2; g.beginPath(); g.moveTo(-30, 0); g.lineTo(30, 0); g.stroke(); } },
  campfire: { n: 'Campfire', hw: 20, hh: 20, layer: 2, draw(g, t, a) { for (let i = 0; i < 9; i++) { const an = i / 9 * TAU; g.fillStyle = i % 2 ? '#7d8086' : '#9a9da2'; g.beginPath(); g.arc(Math.cos(an) * 15, Math.sin(an) * 15, 4.5, 0, TAU); g.fill(); }
    const f = a ? .8 + Math.sin(t * 11) * .12 + Math.sin(t * 17) * .08 : .9, gr = g.createRadialGradient(0, 0, 1, 0, 0, 13 * f); gr.addColorStop(0, '#fff3b0'); gr.addColorStop(.45, '#ffb547'); gr.addColorStop(1, 'rgba(240,80,40,0)'); g.fillStyle = gr; g.beginPath(); g.arc(0, 0, 14, 0, TAU); g.fill(); g.fillStyle = 'rgba(255,200,90,.12)'; g.beginPath(); g.arc(0, 0, 30 * f, 0, TAU); g.fill(); } },
  hut: { n: 'Hut', hw: 36, hh: 32, layer: 2, draw(g) { shadow(g, 36, 30, 7, 8); g.fillStyle = '#a87c46'; g.fillRect(-34, -30, 68, 60); g.fillStyle = '#c99a58'; g.fillRect(-34, -30, 68, 30); g.strokeStyle = 'rgba(80,50,20,.5)'; g.lineWidth = 1.5; for (let i = -30; i <= 30; i += 7) { g.beginPath(); g.moveTo(-34, i); g.lineTo(34, i); g.stroke(); } g.strokeStyle = '#6e4c26'; g.lineWidth = 3; g.beginPath(); g.moveTo(-36, 0); g.lineTo(36, 0); g.stroke(); } },
  fence: { n: 'Fence', hw: 60, hh: 8, layer: 2, draw(g) { g.strokeStyle = '#8a6237'; g.lineWidth = 3; [-3, 3].forEach(y => { g.beginPath(); g.moveTo(-58, y); g.lineTo(58, y); g.stroke(); }); g.fillStyle = '#6e4c26'; for (let i = 0; i < 6; i++) { g.beginPath(); g.arc(-55 + i * 22, 0, 4, 0, TAU); g.fill(); } } },
  sign: { n: 'Signpost', hw: 18, hh: 12, layer: 2, draw(g) { shadow(g, 16, 6, 3, 8); g.fillStyle = '#6e4c26'; g.beginPath(); g.arc(0, 4, 3, 0, TAU); g.fill(); g.fillStyle = '#c99a58'; g.beginPath(); g.moveTo(-16, -10); g.lineTo(10, -10); g.lineTo(17, -4); g.lineTo(10, 2); g.lineTo(-16, 2); g.closePath(); g.fill(); g.strokeStyle = '#6e4c26'; g.lineWidth = 1.5; g.stroke(); } },
  chest: { n: 'Treasure chest', hw: 16, hh: 12, layer: 2, draw(g, t, a) { shadow(g, 15, 10, 3, 4); g.fillStyle = '#8a5a2b'; g.fillRect(-15, -11, 30, 22); g.fillStyle = '#e0b64a'; g.fillRect(-15, -2, 30, 4); g.fillRect(-2, -11, 4, 22); if (a) { g.fillStyle = 'rgba(255,240,170,' + (.3 + Math.sin(t * 3) * .3).toFixed(2) + ')'; g.beginPath(); g.arc(8, -7, 2.5, 0, TAU); g.fill(); } } },
};
const ORDER = ['river', 'bend', 'pond', 'path', 'bridge', 'rock', 'boulders', 'tree', 'pine', 'bush', 'flowers', 'reeds', 'tent', 'campfire', 'hut', 'fence', 'sign', 'chest'];

export function initMapBuilder(ctx) {
  let sel = null, mode = null;   // sel = { kind: 'prop'|'token', id }
  const reduced = () => (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches) || document.body.classList.contains('motion-off');
  const store = L => { if (!L.tmap || typeof L.tmap !== 'object') L.tmap = { cur: null, maps: [] }; if (!Array.isArray(L.tmap.maps)) L.tmap.maps = []; return L.tmap; };
  const blank = name => ({ id: uid(), name, ground: 'grass', grid: true, snap: true, cell: 50, props: [], tokens: [] });
  function starter(m) { const P = (k, x, y, r = 0, s = 1) => m.props.push({ id: uid(), k, x, y, r, s });
    P('river', 250, 400, 0, 1.3); P('river', 500, 400, 0, 1.3); P('bend', 696, 400, 0, 1); P('river', 696, 596, Math.PI / 2, 1.3); P('bridge', 450, 400, 0, 1); P('path', 450, 520, Math.PI / 2, 1); P('path', 450, 280, Math.PI / 2, 1);
    P('pond', 1000, 330, 0, 1.1); P('reeds', 940, 290); P('tree', 150, 180); P('tree', 240, 250, 0, .9); P('pine', 320, 150); P('pine', 1020, 180, 0, 1.1); P('pine', 1100, 260); P('boulders', 830, 640); P('rock', 180, 620); P('tent', 300, 620); P('campfire', 380, 640); P('flowers', 560, 220); P('bush', 840, 520); P('chest', 1120, 700);
    m.tokens.push({ id: uid(), name: 'Hero', color: TOKEN_COLORS[0], entry: '', x: 425, y: 575 }); }
  const kindOf = p => PROPS[p.k] || PROPS.rock;

  // the ground: speckled, cached per map and ground kind
  const groundCache = new Map();
  function groundTex(m) { const key = m.id + m.ground; if (groundCache.has(key)) return groundCache.get(key); const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'), G = GROUNDS[m.ground] || GROUNDS.grass, r = rnd(key);
    g.fillStyle = G[1]; g.fillRect(0, 0, W, H); for (let i = 0; i < 90; i++) { g.fillStyle = r() < .5 ? G[2] : G[3]; g.globalAlpha = .35; g.beginPath(); g.ellipse(r() * W, r() * H, 20 + r() * 70, 14 + r() * 40, r() * 3, 0, TAU); g.fill(); }
    g.globalAlpha = .5; for (let i = 0; i < 1400; i++) { g.fillStyle = r() < .5 ? G[2] : G[3]; g.fillRect(r() * W, r() * H, 2, 2); } g.globalAlpha = 1; if (groundCache.size > 12) groundCache.clear(); groundCache.set(key, c); return c; }

  function render(g, m, t, { anim = true, chrome = true } = {}) { g.drawImage(groundTex(m), 0, 0);
    const items = m.props.map((p, i) => [p, i]).sort((a, b) => kindOf(a[0]).layer - kindOf(b[0]).layer || a[1] - b[1]);
    items.forEach(([p, i]) => { g.save(); g.translate(p.x, p.y); g.rotate(p.r || 0); g.scale(p.s || 1, p.s || 1); kindOf(p).draw(g, t, anim, i * 1.7); g.restore(); });
    if (m.grid && chrome) { g.save(); g.strokeStyle = 'rgba(255,255,255,.22)'; g.lineWidth = 1; g.beginPath(); for (let x = m.cell; x < W; x += m.cell) { g.moveTo(x + .5, 0); g.lineTo(x + .5, H); } for (let y = m.cell; y < H; y += m.cell) { g.moveTo(0, y + .5); g.lineTo(W, y + .5); } g.stroke(); g.restore(); }
    m.tokens.forEach(tk => { const r = m.cell * .38; g.save(); g.translate(tk.x, tk.y); g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.arc(3, 4, r, 0, TAU); g.fill(); g.fillStyle = tk.color; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fill(); g.lineWidth = 3; g.strokeStyle = '#ffffff'; g.stroke();
      g.fillStyle = '#0b1020'; g.font = '700 ' + Math.round(r * .8) + 'px Geist, system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(initials(tk.name), 0, 1);
      g.font = '600 13px Geist, system-ui, sans-serif'; const tw = g.measureText(tk.name).width + 10; g.fillStyle = 'rgba(8,12,28,.78)'; g.beginPath(); g.roundRect(-tw / 2, r + 4, tw, 18, 9); g.fill(); g.fillStyle = '#ffffff'; g.fillText(tk.name, 0, r + 13.5); g.restore(); });
    if (chrome && sel) { const o = find(m, sel); if (o) { g.save(); g.strokeStyle = '#3de0ff'; g.lineWidth = 2; g.setLineDash([6, 5]);
      if (sel.kind === 'prop') { const K = kindOf(o), s = o.s || 1; g.translate(o.x, o.y); g.rotate(o.r || 0); g.strokeRect(-K.hw * s - 6, -K.hh * s - 6, K.hw * s * 2 + 12, K.hh * s * 2 + 12); g.setLineDash([]); g.beginPath(); g.moveTo(0, -K.hh * s - 6); g.lineTo(0, -K.hh * s - 26); g.stroke();
        g.fillStyle = '#3de0ff'; g.beginPath(); g.arc(0, -K.hh * s - 30, 7, 0, TAU); g.fill(); g.fillRect(K.hw * s + 1, K.hh * s + 1, 11, 11); }
      else { g.beginPath(); g.arc(o.x, o.y, m.cell * .38 + 7, 0, TAU); g.stroke(); } g.restore(); } } }
  const initials = n => String(n || '?').split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0].toUpperCase()).join('') || '?';
  const find = (m, s) => s && (s.kind === 'prop' ? m.props : m.tokens).find(x => x.id === s.id);
  const local = (p, x, y) => { const s = p.s || 1, c = Math.cos(-(p.r || 0)), n = Math.sin(-(p.r || 0)), dx = x - p.x, dy = y - p.y; return [(dx * c - dy * n) / s, (dx * n + dy * c) / s]; };
  function hit(m, x, y) { for (let i = m.tokens.length - 1; i >= 0; i--) { const t = m.tokens[i]; if (Math.hypot(t.x - x, t.y - y) < m.cell * .45) return { kind: 'token', id: t.id }; }
    const items = m.props.map((p, i) => [p, i]).sort((a, b) => kindOf(b[0]).layer - kindOf(a[0]).layer || b[1] - a[1]);
    for (const [p] of items) { const [lx, ly] = local(p, x, y), K = kindOf(p); if (Math.abs(lx) <= K.hw && Math.abs(ly) <= K.hh) return { kind: 'prop', id: p.id }; } return null; }
  const snapP = (m, v) => (m.snap ? Math.round(v / (m.cell / 2)) * (m.cell / 2) : v);
  const snapT = (m, v) => (m.snap ? Math.floor(v / m.cell) * m.cell + m.cell / 2 : v);

  function view(api) { const L = api.L(), T = store(L), E = id => L.entries.find(e => e.id === id);
    if (!T.maps.length) { const m = blank('Map 1'); starter(m); T.maps.push(m); T.cur = m.id; }
    const m = T.maps.find(x => x.id === T.cur) || T.maps[0]; T.cur = m.id; if (sel && !find(m, sel)) sel = null;
    const save = () => api.save();
    const cv = h('canvas', { class: 'mb-cv', tabindex: 0, role: 'application', 'aria-label': 'Map. Click a prop or token to select it, drag to move it. Arrow keys move, R rotates, plus and minus resize, Delete removes.', 'aria-describedby': 'mb-live' });
    const dpr = Math.min(2, window.devicePixelRatio || 1); cv.width = W * dpr; cv.height = H * dpr; const g = cv.getContext('2d'); g.scale(dpr, dpr);
    const live = h('p', { id: 'mb-live', class: 'sr-only', 'aria-live': 'polite' });
    let t0 = performance.now(), dirty = true;
    const paint = () => { render(g, m, (performance.now() - t0) / 1000, { anim: !reduced() }); dirty = false; };
    const loop = () => { if (started && !cv.isConnected) return; if (!reduced() || dirty) paint(); requestAnimationFrame(loop); };
    let started = false; requestAnimationFrame(() => { started = true; paint(); loop(); });
    const redraw = () => { dirty = true; if (reduced()) paint(); side.replaceChildren(...sidePanel()); };
    const toMap = ev => { const r = cv.getBoundingClientRect(); return [(ev.clientX - r.left) / r.width * W, (ev.clientY - r.top) / r.height * H]; };
    const say = s => { live.textContent = s; };
    const nameOf = s => { const o = find(m, s); return !o ? '' : s.kind === 'prop' ? kindOf(o).n : 'Token ' + o.name; };

    // pointer: select, move, rotate handle, scale handle
    let drag = null; const cap = ev => { try { cv.setPointerCapture(ev.pointerId); } catch (e) { /* synthetic pointer */ } };
    cv.addEventListener('pointerdown', ev => { if (ev.button) return; cv.focus(); const [x, y] = toMap(ev); const o = sel && find(m, sel);
      if (o && sel.kind === 'prop') { const K = kindOf(o), s = o.s || 1, [lx, ly] = local(o, x, y); const sx = lx * s, sy = ly * s;
        if (Math.hypot(sx, sy + K.hh * s + 30) < 12) { drag = { mode: 'rot', o }; cap(ev); return; }
        if (Math.abs(sx - (K.hw * s + 6)) < 10 && Math.abs(sy - (K.hh * s + 6)) < 10) { drag = { mode: 'scale', o, d0: Math.hypot(x - o.x, y - o.y), s0: s }; cap(ev); return; } }
      const hsel = hit(m, x, y); sel = hsel; if (hsel) { const it = find(m, hsel); drag = { mode: 'move', o: it, dx: x - it.x, dy: y - it.y, moved: false }; cap(ev); say(nameOf(hsel) + ' selected.'); } redraw(); });
    cv.addEventListener('pointermove', ev => { if (!drag) return; const [x, y] = toMap(ev), o = drag.o;
      if (drag.mode === 'move') { o.x = clamp(x - drag.dx, 0, W); o.y = clamp(y - drag.dy, 0, H); drag.moved = true; }
      else if (drag.mode === 'rot') { let a = Math.atan2(y - o.y, x - o.x) + Math.PI / 2; if (m.snap) a = Math.round(a / (Math.PI / 12)) * (Math.PI / 12); o.r = a; drag.moved = true; }
      else { o.s = clamp(drag.s0 * Math.hypot(x - o.x, y - o.y) / Math.max(8, drag.d0), .3, 4); drag.moved = true; } dirty = true; if (reduced()) paint(); });
    const up = () => { if (!drag) return; const d = drag; drag = null; if (d.moved) { if (d.mode === 'move') { if (sel.kind === 'token') { d.o.x = snapT(m, d.o.x); d.o.y = snapT(m, d.o.y); } else { d.o.x = snapP(m, d.o.x); d.o.y = snapP(m, d.o.y); } } save(); redraw(); } };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    // drop from the palette
    cv.addEventListener('dragover', ev => { if ([...ev.dataTransfer.types].includes('text/nx-prop')) ev.preventDefault(); });
    cv.addEventListener('drop', ev => { const k = ev.dataTransfer.getData('text/nx-prop'); if (!PROPS[k]) return; ev.preventDefault(); const [x, y] = toMap(ev); addProp(k, x, y); });
    cv.addEventListener('keydown', k => { if ((k.ctrlKey || k.metaKey) && (k.key === 'z' || k.key === 'Z')) { k.preventDefault(); k.stopPropagation(); return k.shiftKey ? ctx.storyStudio.redo() : ctx.storyStudio.undo(); }
      const o = sel && find(m, sel); if (!o) return; const st = m.snap ? (sel.kind === 'token' ? m.cell : m.cell / 2) : (k.shiftKey ? 20 : 4), mv = { ArrowLeft: [-st, 0], ArrowRight: [st, 0], ArrowUp: [0, -st], ArrowDown: [0, st] }[k.key];
      if (mv) { k.preventDefault(); k.stopPropagation(); o.x = clamp(o.x + mv[0], 0, W); o.y = clamp(o.y + mv[1], 0, H); save(); redraw(); say(nameOf(sel) + ' moved.'); return; }
      if (sel.kind === 'prop' && (k.key === 'r' || k.key === 'R')) { k.preventDefault(); rotate(k.shiftKey ? -1 : 1); }
      else if (sel.kind === 'prop' && (k.key === '+' || k.key === '=')) { k.preventDefault(); scale(1.15); } else if (sel.kind === 'prop' && k.key === '-') { k.preventDefault(); scale(1 / 1.15); }
      else if (k.key === 'Delete' || k.key === 'Backspace') { k.preventDefault(); k.stopPropagation(); remove(); } else if (k.key === 'Escape') { sel = null; redraw(); } });

    function addProp(k, x = W / 2, y = H / 2) { const p = { id: uid(), k, x: snapP(m, clamp(x, 0, W)), y: snapP(m, clamp(y, 0, H)), r: 0, s: 1 }; m.props.push(p); sel = { kind: 'prop', id: p.id }; save(); redraw(); say(PROPS[k].n + ' added.'); cv.focus(); }
    function addToken(name, entry) { const used = m.tokens.length, tk = { id: uid(), name: String(name || 'Token').slice(0, 24), color: TOKEN_COLORS[used % TOKEN_COLORS.length], entry: entry || '', x: snapT(m, W / 2 + (used % 4) * m.cell), y: snapT(m, H / 2) }; m.tokens.push(tk); sel = { kind: 'token', id: tk.id }; save(); redraw(); say('Token ' + tk.name + ' added.'); cv.focus(); }
    function rotate(dir) { const o = find(m, sel); if (!o || sel.kind !== 'prop') return; o.r = ((o.r || 0) + dir * Math.PI / 12) % TAU; save(); redraw(); say(kindOf(o).n + ' rotated to ' + Math.round(((o.r * 180 / Math.PI) % 360 + 360) % 360) + ' degrees.'); }
    function scale(f) { const o = find(m, sel); if (!o || sel.kind !== 'prop') return; o.s = clamp((o.s || 1) * f, .3, 4); save(); redraw(); say(kindOf(o).n + ' size ' + Math.round(o.s * 100) + '%.'); }
    function remove() { const o = find(m, sel); if (!o) return; const n = nameOf(sel); if (sel.kind === 'prop') m.props = m.props.filter(x => x !== o); else m.tokens = m.tokens.filter(x => x !== o); sel = null; save(); redraw(); say(n + ' removed. Undo brings it back.'); }
    function dup() { const o = find(m, sel); if (!o) return; const c = { ...o, id: uid(), x: clamp(o.x + m.cell, 0, W), y: clamp(o.y + m.cell / 2, 0, H) }; (sel.kind === 'prop' ? m.props : m.tokens).push(c); sel = { kind: sel.kind, id: c.id }; save(); redraw(); say(nameOf(sel) + ' copied.'); }

    const icon = k => { const c = h('canvas', { width: 64, height: 48, 'aria-hidden': 'true' }), gg = c.getContext('2d'), K = PROPS[k], s = Math.min(26 / K.hw, 20 / K.hh, 1.2); gg.translate(32, 24); gg.scale(s, s); K.draw(gg, 0, false, 0); return c; };
    const chars = L.entries.filter(e => e.type === 'char');
    function sidePanel() { const o = sel && find(m, sel);
      return [h('div', { class: 'mb-row' }, h('select', { 'aria-label': 'Map', onchange: ev => { T.cur = ev.target.value; sel = null; save(); api.draw(); } }, T.maps.map(x => h('option', { value: x.id, selected: x === m }, x.name))),
          api.btn('New map', () => { const n = blank('Map ' + (T.maps.length + 1)); T.maps.push(n); T.cur = n.id; sel = null; save(); api.draw(); }, 'Start an empty map')),
        h('label', { class: 'mb-f' }, h('span', null, 'Name'), h('input', { value: m.name, maxlength: 40, onchange: ev => { m.name = ev.target.value.trim().slice(0, 40) || 'Map'; save(); } })),
        h('div', { class: 'mb-row' }, h('label', { class: 'mb-f' }, h('span', null, 'Ground'), h('select', { onchange: ev => { m.ground = ev.target.value; save(); redraw(); } }, Object.entries(GROUNDS).map(([k, v]) => h('option', { value: k, selected: m.ground === k }, v[0])))),
          h('label', { class: 'mb-f' }, h('span', null, 'Grid size'), h('select', { onchange: ev => { m.cell = +ev.target.value; save(); redraw(); } }, [40, 50, 64, 80].map(n => h('option', { value: n, selected: m.cell === n }, n + ' px'))))),
        h('div', { class: 'mb-row' }, h('label', { class: 'mb-ck' }, h('input', { type: 'checkbox', checked: m.grid, onchange: ev => { m.grid = ev.target.checked; save(); redraw(); } }), 'Show grid'), h('label', { class: 'mb-ck' }, h('input', { type: 'checkbox', checked: m.snap, onchange: ev => { m.snap = ev.target.checked; save(); redraw(); } }), 'Snap to grid')),
        o ? h('fieldset', { class: 'mb-sel' }, h('legend', null, nameOf(sel)), h('div', { class: 'mb-row' },
          sel.kind === 'prop' ? [api.btn('⟲', () => rotate(-1), 'Rotate left 15°'), api.btn('⟳', () => rotate(1), 'Rotate right 15°'), api.btn('−', () => scale(1 / 1.15), 'Smaller'), api.btn('+', () => scale(1.15), 'Bigger')] : [h('input', { type: 'color', 'aria-label': 'Token colour', value: o.color, onchange: ev => { o.color = ev.target.value; save(); redraw(); } }), o.entry && E(o.entry) ? api.btn('Open entry', () => api.go(o.entry)) : null],
          api.btn('Copy', dup, 'Duplicate'), api.btn('Delete', remove, 'Remove from the map'))) : h('p', { class: 'hint' }, 'Select a prop to rotate, resize or copy it. Drag the round handle to rotate and the square handle to resize.'),
        h('h5', null, 'Props'), h('div', { class: 'mb-pal', role: 'group', 'aria-label': 'Props. Click to add to the middle of the map, or drag onto it.' }, ORDER.map(k => { const b = h('button', { type: 'button', class: 'mb-prop', draggable: 'true', title: PROPS[k].n, 'aria-label': 'Add ' + PROPS[k].n, onclick: () => addProp(k) }, icon(k), h('small', null, PROPS[k].n)); b.addEventListener('dragstart', ev => { ev.dataTransfer.setData('text/nx-prop', k); ev.dataTransfer.effectAllowed = 'copy'; }); return b; })),
        h('h5', null, 'Character tokens'), h('div', { class: 'mb-row' }, chars.length ? h('select', { 'aria-label': 'Add a character from your story bible', onchange: ev => { const c = E(ev.target.value); if (c) addToken(c.name, c.id); } }, h('option', { value: '' }, 'Add from story bible…'), chars.map(c => h('option', { value: c.id }, c.name))) : null,
          (() => { const inp = h('input', { class: 'mb-tname', 'aria-label': 'New token name', placeholder: 'Token name', maxlength: 24, onkeydown: k => { if (k.key === 'Enter') { k.preventDefault(); go(); } } }), go = () => { const n = inp.value.trim(); if (n) addToken(n, ''); else inp.focus(); }; return [inp, api.btn('Add token', go, 'A token for anyone not in the story bible yet')]; })()),
        h('h5', null, 'On this map (' + (m.props.length + m.tokens.length) + ')'), h('ul', { class: 'mb-list' }, m.tokens.map(tk => ({ kind: 'token', id: tk.id, n: 'Token ' + tk.name })).concat(m.props.map(p => ({ kind: 'prop', id: p.id, n: kindOf(p).n }))).slice(0, 60).map(x => h('li', null, h('button', { type: 'button', class: 'sy-link' + (sel && sel.id === x.id ? ' on' : ''), 'aria-pressed': String(!!(sel && sel.id === x.id)), onclick: () => { sel = { kind: x.kind, id: x.id }; redraw(); cv.focus(); say(x.n + ' selected.'); } }, x.n)))),
        h('div', { class: 'btns' }, api.btn('Undo', () => ctx.storyStudio.undo(), 'Undo the last change'), api.btn('Redo', () => ctx.storyStudio.redo()),
          api.btn('Save picture', async () => { const c = document.createElement('canvas'); c.width = W; c.height = H; const was = sel; sel = null; render(c.getContext('2d'), m, 0, { anim: false, chrome: m.grid }); sel = was; const b = await new Promise(r => c.toBlob(r, 'image/png'));
            if (b && await ctx.download((m.name || 'map').replace(/[^\w -]+/g, '').trim().replace(/\s+/g, '-').toLowerCase() + '.png', b)) ctx.toast('Map saved as a picture on this device.'); }, 'Saves the map as a PNG on this device', 'primary'))]; }
    const side = h('div', { class: 'mb-side' }, ...sidePanel());
    return h('div', { class: 'sy-main wide mb-main' }, h('section', { class: 'sd-card' }, h('div', { class: 'sd-line' }, h('h4', null, 'Map builder'), h('span', { class: 'hint' }, 'Build a top-down map from props. Drag them around, snap them to the grid, and place character tokens for your scenes. Water moves; turn on Reduce motion to keep it still.')),
      h('div', { class: 'mb-body' }, h('div', { class: 'mb-stage' }, cv, live), side))); }

  ctx.mapBuilder = { view, PROPS, GROUNDS, render: (m, c) => render(c.getContext('2d'), m, 0, { anim: false, chrome: m.grid }) };
}
