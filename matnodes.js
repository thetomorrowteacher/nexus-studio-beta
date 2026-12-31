// Nexus Studio — Material Lab: a node graph that grows textures for 3D materials (O-Craft 12). Pattern nodes (noise, cells,
// bricks, stripes, checker, gradient) feed shaping nodes (colour ramp, mix, warp, levels, invert) and end in the Output node,
// whose sockets drive the material's Colour, Roughness, Bumps and Glow. Every pattern tiles, so the result repeats without
// seams. The graph is saved in the material's userData.mg = { nodes: [{ id, t, x, y, p }], links: [{ from, to, port }], rep }
// and rebuilt into textures when the world loads. Textures are made on the CPU at 256 x 256: no shaders, no network.
import * as THREE from 'three';
import { h } from './ui.js';

const N = 256, uid = () => Math.random().toString(36).slice(2, 8), clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const hash = (x, y, s) => { let n = (x * 374761393 + y * 668265263 + s * 2147483647) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
const fade = t => t * t * (3 - 2 * t), md = (a, p) => ((a % p) + p) % p;
// value noise on a grid of period p, so it tiles across the texture
function vnoise(u, v, p, s) { const x = u * p, y = v * p, xi = Math.floor(x), yi = Math.floor(y), fx = fade(x - xi), fy = fade(y - yi), a = hash(md(xi, p), md(yi, p), s), b = hash(md(xi + 1, p), md(yi, p), s), c = hash(md(xi, p), md(yi + 1, p), s), d = hash(md(xi + 1, p), md(yi + 1, p), s);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy; }
const hexRgb = s => { const m = /^#?([0-9a-f]{6})$/i.exec(String(s || '')); return m ? [0, 2, 4].map(i => parseInt(m[1].slice(i, i + 2), 16) / 255) : [1, 1, 1]; };

// t: [label, inputs, params [key, label, min, max, step, default] or [key, label, 'color', default], what it makes]
export const NODES = {
  noise: ['Cloudy noise', [], [['scale', 'Size', 1, 32, 1, 6], ['detail', 'Detail', 1, 6, 1, 4], ['seed', 'Seed', 0, 99, 1, 1]], 'A soft, cloudy pattern'],
  cells: ['Cells', [], [['scale', 'Cells', 2, 24, 1, 8], ['edge', 'Edges', 0, 1, 1, 0], ['seed', 'Seed', 0, 99, 1, 3]], 'Pebbles, scales or cracked mud'],
  bricks: ['Bricks', [], [['rows', 'Rows', 2, 24, 1, 8], ['cols', 'Across', 1, 12, 1, 4], ['gap', 'Mortar', 0, .3, .01, .06], ['vary', 'Vary', 0, 1, .05, .3]], 'Rows of bricks with mortar'],
  stripes: ['Stripes', [], [['count', 'Stripes', 1, 32, 1, 6], ['angle', 'Angle', 0, 3, 1, 0], ['soft', 'Soft', 0, 1, .05, .3]], 'Bands across the surface'],
  checker: ['Checker', [], [['count', 'Squares', 2, 32, 2, 8]], 'A chess-board grid'],
  gradient: ['Gradient', [], [['angle', 'Direction', 0, 3, 1, 1]], 'Light to dark across the surface'],
  colour: ['Colour', [], [['c', 'Colour', 'color', '#25e4ff']], 'One flat colour'],
  picture: ['Picture', [], [['seam', 'Seamless', 0, 1, .05, .25], ['grey', 'Grey', 0, 1, 1, 0]], 'Your own photo or drawing, blended at the edges so it tiles'],
  height: ['Height → Rough', ['in'], [['shiny', 'Shiny tops', 0, 1, 1, 1], ['k', 'Strength', 0, 2, .05, 1]], 'Turns bumps into roughness: dents stay matte, raised parts shine (or the other way round)'],
  ramp: ['Colour ramp', ['in'], [['a', 'Dark', 'color', '#1a2130'], ['b', 'Light', 'color', '#e9eff7'], ['mid', 'Middle', 0, 1, .05, .5]], 'Turns grey into two colours'],
  mix: ['Mix', ['a', 'b', 'f'], [['k', 'Amount', 0, 1, .05, .5]], 'Blends A and B, by Amount or by a pattern into the third socket'],
  warp: ['Warp', ['in'], [['amt', 'Twist', 0, .3, .01, .08], ['scale', 'Size', 1, 16, 1, 4]], 'Swirls its input like marble or water'],
  levels: ['Levels', ['in'], [['con', 'Contrast', 0, 4, .05, 1.4], ['bri', 'Brightness', -1, 1, .05, 0]], 'Makes a pattern punchier or softer'],
  invert: ['Invert', ['in'], [], 'Swaps light and dark'],
  out: ['Material', ['colour', 'rough', 'bump', 'glow'], [['rep', 'Repeat', 1, 8, 1, 2], ['bs', 'Bump height', 0, 1, .05, .4], ['nm', 'Bumps as', 'choice', 1, ['Bump map', 'Normal map']]], 'Where the graph lands on the 3D object'] };
const PORT_NAMES = { in: 'In', a: 'A', b: 'B', f: 'Amount', colour: 'Colour', rough: 'Roughness', bump: 'Bumps', glow: 'Glow' };
const pv = (n, k) => { const d = NODES[n.t][2].find(q => q[0] === k); return n.p && n.p[k] != null ? n.p[k] : d ? (d[2] === 'color' || d[2] === 'choice' ? d[3] : d[5]) : 0; };
// pictures are decoded once into 256 x 256 RGB floats; evaluate() reads them from here
const PICS = new Map();
export function loadPic(src) { if (!src || PICS.has(src)) return Promise.resolve(PICS.get(src)); return new Promise(res => { const im = new Image(); im.onload = () => { const c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d'), s = Math.min(im.width, im.height);
  g.drawImage(im, (im.width - s) / 2, (im.height - s) / 2, s, s, 0, 0, N, N); const d = g.getImageData(0, 0, N, N).data, B = new Float32Array(N * N * 3); for (let i = 0; i < N * N; i++) { B[i * 3] = d[i * 4] / 255; B[i * 3 + 1] = d[i * 4 + 1] / 255; B[i * 3 + 2] = d[i * 4 + 2] / 255; } PICS.set(src, B); res(B); }; im.onerror = () => res(null); im.src = src; }); }
const picsOf = G => G.nodes.filter(n => n.t === 'picture' && n.p && n.p.src).map(n => n.p.src);
// height (grey) to an OpenGL-style normal map, wrapping at the edges so it tiles
export function heightToNormal(H, strength = 1) { const o = new Float32Array(N * N * 3), hv = (x, y) => H[(md(y, N) * N + md(x, N)) * 3], s = strength * 6;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const dx = (hv(x + 1, y - 1) + 2 * hv(x + 1, y) + hv(x + 1, y + 1)) - (hv(x - 1, y - 1) + 2 * hv(x - 1, y) + hv(x - 1, y + 1)), dy = (hv(x - 1, y + 1) + 2 * hv(x, y + 1) + hv(x + 1, y + 1)) - (hv(x - 1, y - 1) + 2 * hv(x, y - 1) + hv(x + 1, y - 1));
    let nx = -dx * s, ny = dy * s, nz = 1; const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l; const i = (y * N + x) * 3; o[i] = nx * .5 + .5; o[i + 1] = ny * .5 + .5; o[i + 2] = nz * .5 + .5; } return o; }

// evaluate the graph: each node becomes a Float32Array of N*N*3 (grey nodes write the same value to r, g and b)
export function evaluate(G) { const buf = {}, byId = Object.fromEntries(G.nodes.map(n => [n.id, n])), inOf = (n, port) => { const l = G.links.find(q => q.to === n.id && q.port === port); return l && byId[l.from] ? run(byId[l.from]) : null; }, busy = new Set();
  function run(n) { if (buf[n.id]) return buf[n.id]; if (busy.has(n.id)) return null; busy.add(n.id); const o = new Float32Array(N * N * 3), P = k => pv(n, k), put = (i, v) => { o[i * 3] = o[i * 3 + 1] = o[i * 3 + 2] = v; };
    const at = (B, x, y) => { const i = (md(Math.round(y), N) * N + md(Math.round(x), N)) * 3; return [B[i], B[i + 1], B[i + 2]]; };
    if (n.t === 'picture') { const P0 = n.p && n.p.src && PICS.get(n.p.src), sm = P('seam'), gr = P('grey') > .5; if (P0) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = (y * N + x) * 3;
        // blend each edge band with the opposite side, so the picture repeats without a hard line
        const bw = Math.max(1, sm * N / 2), wx = x < bw ? .5 - x / bw * .5 : x > N - 1 - bw ? .5 - (N - 1 - x) / bw * .5 : 0, wy = y < bw ? .5 - y / bw * .5 : y > N - 1 - bw ? .5 - (N - 1 - y) / bw * .5 : 0, ox = (N - 1 - x), oy = (N - 1 - y);
        for (let k = 0; k < 3; k++) { let v = P0[i + k]; if (sm > 0) { v = v * (1 - wx) + P0[(y * N + ox) * 3 + k] * wx; v = v * (1 - wy) + P0[(oy * N + x) * 3 + k] * wy; } o[i + k] = v; }
        if (gr) { const g = (o[i] * .3 + o[i + 1] * .59 + o[i + 2] * .11); o[i] = o[i + 1] = o[i + 2] = g; } } else for (let i = 0; i < N * N * 3; i++) o[i] = .5; }
    else if (n.t === 'height') { const I = inOf(n, 'in'), sh = P('shiny') > .5, k = P('k'); if (I) for (let i = 0; i < N * N; i++) { const hgt = (I[i * 3] + I[i * 3 + 1] + I[i * 3 + 2]) / 3; put(i, clamp(.5 + ((sh ? 1 - hgt : hgt) - .5) * k + (sh ? .1 : 0), 0, 1)); } }
    else if (n.t === 'noise') { const sc = P('scale'), oc = P('detail'), sd = P('seed'); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { let v = 0, a = .5, f = 1, t = 0; for (let k = 0; k < oc; k++) { v += vnoise(x / N, y / N, sc * f, sd + k * 7) * a; t += a; a *= .5; f *= 2; } put(y * N + x, v / t); } }
    else if (n.t === 'cells') { const sc = P('scale'), sd = P('seed'), edge = P('edge') > .5; const pts = []; for (let j = 0; j < sc; j++) for (let i = 0; i < sc; i++) pts.push([(i + hash(i, j, sd)) / sc, (j + hash(i, j, sd + 9)) / sc]);
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const u = x / N, v = y / N, ci = Math.floor(u * sc), cj = Math.floor(v * sc); let d1 = 9, d2 = 9;
        for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { const ii = ci + di, jj = cj + dj, p = pts[md(jj, sc) * sc + md(ii, sc)], px = p[0] + Math.floor(ii / sc) * 1, py = p[1] + Math.floor(jj / sc) * 1, d = Math.hypot(u - px, v - py); if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d; }
        put(y * N + x, clamp(edge ? (d2 - d1) * sc * 2.2 : d1 * sc * 1.1, 0, 1)); } }
    else if (n.t === 'bricks') { const R = P('rows'), C = P('cols'), gp = P('gap'), vr = P('vary'); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const v = y / N * R, row = Math.floor(v), u = x / N * C + (row % 2 ? .5 : 0), col = Math.floor(u), fu = u - col, fv = v - row; const gu = gp * C / R, m = fu < gu / 2 || fu > 1 - gu / 2 || fv < gp / 2 || fv > 1 - gp / 2; put(y * N + x, m ? 0 : 1 - vr * hash(md(col, C * 2), row, 5)); } }
    else if (n.t === 'stripes') { const c = P('count'), an = P('angle'), sf = P('soft'); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const u = x / N, v = y / N, s = an === 0 ? u : an === 1 ? v : an === 2 ? u + v : u - v + 1, w = Math.sin(s * c * Math.PI * 2); put(y * N + x, sf > 0 ? clamp(.5 + w / (2 * Math.max(.02, sf)), 0, 1) : (w > 0 ? 1 : 0)); } }
    else if (n.t === 'checker') { const c = P('count'); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) put(y * N + x, (Math.floor(x / N * c) + Math.floor(y / N * c)) % 2); }
    else if (n.t === 'gradient') { const an = P('angle'); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const u = x / N, v = y / N; put(y * N + x, an === 0 ? u : an === 1 ? v : an === 2 ? 1 - Math.abs(u - .5) * 2 : 1 - Math.min(1, Math.hypot(u - .5, v - .5) * 2)); } }
    else if (n.t === 'colour') { const c = hexRgb(P('c')); for (let i = 0; i < N * N; i++) { o[i * 3] = c[0]; o[i * 3 + 1] = c[1]; o[i * 3 + 2] = c[2]; } }
    else if (n.t === 'ramp') { const I = inOf(n, 'in'), a = hexRgb(P('a')), b = hexRgb(P('b')), mid = P('mid'); for (let i = 0; i < N * N; i++) { let v = I ? (I[i * 3] + I[i * 3 + 1] + I[i * 3 + 2]) / 3 : i % N / N; v = v < mid ? v / Math.max(.01, mid) * .5 : .5 + (v - mid) / Math.max(.01, 1 - mid) * .5; for (let k = 0; k < 3; k++) o[i * 3 + k] = a[k] + (b[k] - a[k]) * v; } }
    else if (n.t === 'mix') { const A = inOf(n, 'a'), B = inOf(n, 'b'), F = inOf(n, 'f'), k0 = P('k'); for (let i = 0; i < N * N * 3; i++) { const f = F ? F[i - i % 3] : k0; o[i] = (A ? A[i] : 0) * (1 - f) + (B ? B[i] : 1) * f; } }
    else if (n.t === 'warp') { const I = inOf(n, 'in'), am = P('amt') * N, sc = P('scale'); if (I) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const dx = (vnoise(x / N, y / N, sc, 11) - .5) * 2 * am, dy = (vnoise(x / N, y / N, sc, 23) - .5) * 2 * am, c = at(I, x + dx, y + dy), i = (y * N + x) * 3; o[i] = c[0]; o[i + 1] = c[1]; o[i + 2] = c[2]; } }
    else if (n.t === 'levels') { const I = inOf(n, 'in'), con = P('con'), bri = P('bri'); if (I) for (let i = 0; i < N * N * 3; i++) o[i] = clamp((I[i] - .5) * con + .5 + bri, 0, 1); }
    else if (n.t === 'invert') { const I = inOf(n, 'in'); if (I) for (let i = 0; i < N * N * 3; i++) o[i] = 1 - I[i]; }
    busy.delete(n.id); return (buf[n.id] = o); }
  const out = G.nodes.find(n => n.t === 'out'), res = { rep: out ? pv(out, 'rep') : 2, bs: out ? pv(out, 'bs') : .4, nm: out ? +pv(out, 'nm') === 1 : false }; if (out) ['colour', 'rough', 'bump', 'glow'].forEach(p => { res[p] = inOf(out, p); });
  res.run = run; return res; }
export function toCanvas(B, size = N) { const c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d'), im = g.createImageData(N, N); for (let i = 0; i < N * N; i++) { im.data[i * 4] = B[i * 3] * 255; im.data[i * 4 + 1] = B[i * 3 + 1] * 255; im.data[i * 4 + 2] = B[i * 3 + 2] * 255; im.data[i * 4 + 3] = 255; } g.putImageData(im, 0, 0);
  if (size === N) return c; const s = document.createElement('canvas'); s.width = s.height = size; s.getContext('2d').drawImage(c, 0, 0, size, size); return s; }
const tex = (B, rep, srgb) => { const t = new THREE.CanvasTexture(toCanvas(B)); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep, rep); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
// put the graph's textures on a material (or take them off when it has no graph)
export function applyGraph(m) { const G = m.userData && m.userData.mg; if (m._mgMaps) { m._mgMaps.forEach(k => { if (m[k] && m[k].dispose) m[k].dispose(); m[k] = null; }); m._mgMaps = null; }
  if (!G || !Array.isArray(G.nodes)) { m.needsUpdate = true; return; } const miss = picsOf(G).filter(s => !PICS.has(s)); if (miss.length) { Promise.all(miss.map(loadPic)).then(() => { if (m.userData && m.userData.mg === G) applyGraph(m); }); }
  const r = evaluate(G), used = [];
  if (r.colour) { m.map = tex(r.colour, r.rep, true); if (m.color) m.color.set('#ffffff'); used.push('map'); }
  if (r.rough && 'roughnessMap' in m) { m.roughnessMap = tex(r.rough, r.rep); m.roughness = 1; used.push('roughnessMap'); }
  if (r.bump && r.nm && 'normalMap' in m) { m.normalMap = tex(heightToNormal(r.bump, r.bs * 2), r.rep); m.normalScale = new THREE.Vector2(1, 1); used.push('normalMap'); }
  else if (r.bump && 'bumpMap' in m) { m.bumpMap = tex(r.bump, r.rep); m.bumpScale = r.bs * 4; used.push('bumpMap'); }
  if (r.glow && 'emissiveMap' in m) { m.emissiveMap = tex(r.glow, r.rep, true); if (m.emissive) m.emissive.set('#ffffff'); m.emissiveIntensity = Math.max(1, m.emissiveIntensity || 0); used.push('emissiveMap'); }
  m._mgMaps = used; m.needsUpdate = true; }

export const RECIPES = [
  ['Marble', () => graph([['noise', 40, 40, { scale: 4, detail: 5 }], ['warp', 220, 40, { amt: .12, scale: 3 }], ['ramp', 400, 40, { a: '#d8dde6', b: '#ffffff', mid: .55 }], ['levels', 400, 250, { con: 2 }]], [[0, 1, 'in'], [1, 2, 'in'], [1, 3, 'in'], [2, 'out', 'colour'], [3, 'out', 'rough']])],
  ['Lava rock', () => graph([['cells', 40, 40, { scale: 7, edge: 1 }], ['invert', 220, 40], ['ramp', 400, 40, { a: '#1b1210', b: '#3a2a26', mid: .3 }], ['ramp', 400, 250, { a: '#000000', b: '#ff5a1f', mid: .85 }]], [[0, 1, 'in'], [1, 2, 'in'], [0, 3, 'in'], [2, 'out', 'colour'], [1, 'out', 'bump'], [3, 'out', 'glow']])],
  ['Old bricks', () => graph([['bricks', 40, 40, { rows: 10, cols: 4 }], ['noise', 40, 250, { scale: 12, detail: 4 }], ['ramp', 240, 40, { a: '#5b5a58', b: '#a4482f' }], ['mix', 420, 120, { k: .25 }]], [[0, 2, 'in'], [2, 3, 'a'], [1, 3, 'b'], [3, 'out', 'colour'], [0, 'out', 'bump'], [1, 'out', 'rough']])],
  ['Sci-fi panels', () => graph([['checker', 40, 40, { count: 4 }], ['stripes', 40, 250, { count: 16, angle: 1, soft: 0 }], ['mix', 240, 120, { k: .15 }], ['ramp', 420, 40, { a: '#1a2130', b: '#8c98a8' }]], [[0, 2, 'a'], [1, 2, 'b'], [2, 3, 'in'], [3, 'out', 'colour'], [0, 'out', 'bump'], [1, 'out', 'glow']])],
  ['Wood', () => graph([['stripes', 40, 40, { count: 9, angle: 0, soft: .8 }], ['warp', 220, 40, { amt: .05, scale: 2 }], ['ramp', 400, 40, { a: '#6b3f1f', b: '#c98b4f', mid: .45 }]], [[0, 1, 'in'], [1, 2, 'in'], [2, 'out', 'colour'], [1, 'out', 'bump']])]];
function graph(nodes, links) { const ns = nodes.map(([t, x, y, p]) => ({ id: uid(), t, x, y, p: p || {} })), out = { id: uid(), t: 'out', x: 600, y: 120, p: {} }; ns.push(out);
  return { nodes: ns, links: links.map(([a, b, port]) => ({ from: ns[a].id, to: b === 'out' ? out.id : ns[b].id, port })) }; }
RECIPES.push(['Maps from my picture', () => graph([['picture', 40, 40, {}], ['picture', 40, 300, { grey: 1 }], ['levels', 240, 300, { con: 1.6 }], ['height', 420, 300, {}]], [[0, 'out', 'colour'], [1, 2, 'in'], [2, 'out', 'bump'], [2, 3, 'in'], [3, 'out', 'rough']])]);
const blank = () => graph([['noise', 60, 60, {}], ['ramp', 260, 60, {}]], [[0, 1, 'in'], [1, 'out', 'colour']]);

export function openLab(ctx, { mats, onChange, onDone }) {
  const first = mats[0], G = first.userData && first.userData.mg ? JSON.parse(JSON.stringify(first.userData.mg)) : blank();
  const board = h('div', { class: 'ml-board', tabindex: 0, 'aria-label': 'Material graph. Drag a node by its title. Drag from a round output on the right of a node to an input on the left of another.' }), svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), layer = h('div', { class: 'ml-nodes' });
  svg.setAttribute('class', 'ml-wires'); board.append(svg, layer); const thumbs = {}; let timer = 0, wire = null, selN = null;
  const live = () => { clearTimeout(timer); timer = setTimeout(() => { mats.forEach(m => { m.userData = { ...(m.userData || {}), mg: JSON.parse(JSON.stringify(G)) }; delete m.userData.proc; applyGraph(m); }); onChange && onChange(); paintThumbs(); paintStrip(); }, 120); };
  function paintThumbs() { const r = evaluate(G); G.nodes.forEach(n => { const c = thumbs[n.id]; if (!c || n.t === 'out') return; const B = r.run(n); if (B) c.getContext('2d').drawImage(toCanvas(B, 64), 0, 0); }); }
  const portEl = (n, port, side) => { const el = h('button', { type: 'button', class: 'ml-port ' + side, 'data-n': n.id, 'data-p': port, title: side === 'in' ? PORT_NAMES[port] + ' (drop a wire here)' : 'Drag from here to an input', 'aria-label': (side === 'in' ? 'Input ' + PORT_NAMES[port] : 'Output') + ' of ' + NODES[n.t][0] });
    if (side === 'out') el.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); wire = { from: n.id, x: e.clientX, y: e.clientY }; board.setPointerCapture(e.pointerId); });
    else el.addEventListener('click', () => { const i = G.links.findIndex(l => l.to === n.id && l.port === port); if (i >= 0) { G.links.splice(i, 1); wires(); live(); } }); return el; };
  // a picture goes into this node and into every other picture node that has none yet (so "Maps from my picture" needs one choice)
  async function setPic(n, src) { const sm = await shrink(src); if (!sm) return ctx.toast('That picture could not be opened.'); await loadPic(sm); G.nodes.forEach(x => { if (x === n || (x.t === 'picture' && !(x.p && x.p.src))) x.p = { ...(x.p || {}), src: sm }; }); draw(); live(); }
  const shrink = src => new Promise(res => { const im = new Image(); im.onload = () => { const c = document.createElement('canvas'), s = Math.min(im.width, im.height); c.width = c.height = 384; c.getContext('2d').drawImage(im, (im.width - s) / 2, (im.height - s) / 2, s, s, 0, 0, 384, 384); res(c.toDataURL('image/jpeg', .85)); }; im.onerror = () => res(null); im.src = src; });
  function picRow(n) { const f = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: e => { const fl = e.target.files[0]; if (!fl) return; const rd = new FileReader(); rd.onload = () => setPic(n, rd.result); rd.readAsDataURL(fl); } });
    const art = ctx.project && ctx.project.art, fr = art && art.frames && art.frames[art.cur || 0];
    return h('div', { class: 'btns ml-pic' }, f, h('button', { type: 'button', onclick: () => f.click() }, n.p && n.p.src ? 'Change picture…' : 'Choose picture…'), fr && fr.png ? h('button', { type: 'button', title: 'Use the drawing you have open in Art', onclick: () => setPic(n, fr.png) }, 'Art frame') : null); }
  function nodeEl(n) { const D = NODES[n.t], c = h('canvas', { width: 64, height: 64, class: 'ml-th', 'aria-hidden': 'true' }); thumbs[n.id] = c;
    const params = D[2].map(q => { const [k, label, mn] = q; if (mn === 'choice') return h('label', { class: 'ml-f' }, h('span', null, label), h('select', { 'aria-label': D[0] + ' ' + label, onchange: e => { n.p[k] = +e.target.value; live(); } }, q[4].map((o, i) => h('option', { value: i, selected: +pv(n, k) === i }, o))));
      if (mn === 'color') return h('label', { class: 'ml-f' }, h('span', null, label), h('input', { type: 'color', value: pv(n, k), 'aria-label': D[0] + ' ' + label, oninput: e => { n.p[k] = e.target.value; live(); } }));
      const [, , , mx, st] = q, val = h('output', null, String(pv(n, k))); return h('label', { class: 'ml-f' }, h('span', null, label), h('input', { type: 'range', min: mn, max: mx, step: st, value: pv(n, k), 'aria-label': D[0] + ' ' + label, oninput: e => { n.p[k] = +e.target.value; val.textContent = e.target.value; live(); } }), val); });
    const head = h('div', { class: 'ml-head', title: D[3] }, h('span', null, D[0]), n.t !== 'out' ? h('button', { type: 'button', class: 'ml-del', 'aria-label': 'Delete ' + D[0], onclick: () => { G.nodes = G.nodes.filter(x => x !== n); G.links = G.links.filter(l => l.from !== n.id && l.to !== n.id); draw(); live(); } }, '×') : null);
    const el = h('div', { class: 'ml-node' + (n.t === 'out' ? ' out' : ''), style: `left:${n.x}px;top:${n.y}px`, 'data-id': n.id }, head,
      h('div', { class: 'ml-body' }, h('div', { class: 'ml-ins' }, D[1].map(p => h('div', { class: 'ml-in' }, portEl(n, p, 'in'), h('span', null, PORT_NAMES[p])))), n.t !== 'out' ? c : null, n.t !== 'out' ? portEl(n, 'out', 'out') : null), (params.length || n.t === 'picture') ? h('div', { class: 'ml-ps' }, params, n.t === 'picture' ? picRow(n) : null) : null);
    head.addEventListener('pointerdown', e => { if (e.target.closest('button')) return; e.preventDefault(); const x0 = e.clientX, y0 = e.clientY, nx = n.x, ny = n.y; head.setPointerCapture(e.pointerId); const mv = ev => { n.x = Math.max(0, nx + ev.clientX - x0); n.y = Math.max(0, ny + ev.clientY - y0); el.style.left = n.x + 'px'; el.style.top = n.y + 'px'; wires(); }; const up = () => { head.removeEventListener('pointermove', mv); head.removeEventListener('pointerup', up); }; head.addEventListener('pointermove', mv); head.addEventListener('pointerup', up); });
    return el; }
  const portXY = (id, port, side) => { const el = layer.querySelector(`.ml-port.${side}[data-n="${id}"]` + (side === 'in' ? `[data-p="${port}"]` : '')); if (!el) return null; const r = el.getBoundingClientRect(), b = board.getBoundingClientRect(); return [r.left + r.width / 2 - b.left + board.scrollLeft, r.top + r.height / 2 - b.top + board.scrollTop]; };
  const curve = (a, b) => `M${a[0]},${a[1]} C${a[0] + 60},${a[1]} ${b[0] - 60},${b[1]} ${b[0]},${b[1]}`;
  function wires(extra) { svg.setAttribute('width', board.scrollWidth); svg.setAttribute('height', board.scrollHeight); svg.replaceChildren(...G.links.map(l => { const a = portXY(l.from, null, 'out'), b = portXY(l.to, l.port, 'in'); if (!a || !b) return null; const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', curve(a, b)); return p; }).filter(Boolean));
    if (extra) { const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', curve(extra[0], extra[1])); p.setAttribute('class', 'live'); svg.append(p); } }
  board.addEventListener('pointermove', e => { if (!wire) return; const b = board.getBoundingClientRect(); wires([portXY(wire.from, null, 'out'), [e.clientX - b.left + board.scrollLeft, e.clientY - b.top + board.scrollTop]]); });
  board.addEventListener('pointerup', e => { if (!wire) return; const t = document.elementFromPoint(e.clientX, e.clientY), p = t && t.closest('.ml-port.in'); if (p && p.dataset.n !== wire.from) { const to = p.dataset.n, port = p.dataset.p; G.links = G.links.filter(l => !(l.to === to && l.port === port)); // no loops: the target must not feed the source
      const feeds = (a, b, seen = new Set()) => a === b || (!seen.has(a) && (seen.add(a), G.links.some(l => l.from === a && feeds(l.to, b, seen)))); if (!feeds(to, wire.from)) { G.links.push({ from: wire.from, to, port }); live(); } else ctx.toast('That would make a loop.'); } wire = null; wires(); });
  const strip = h('div', { class: 'ml-strip', 'aria-label': 'The maps this graph makes' });
  function maps() { const r = evaluate(G), out = []; if (r.colour) out.push(['Colour', r.colour]); if (r.bump) { out.push(['Height', r.bump]); out.push(['Normal', heightToNormal(r.bump, r.bs * 2)]); } if (r.rough) out.push(['Roughness', r.rough]); if (r.glow) out.push(['Glow', r.glow]); return out; }
  function paintStrip() { strip.replaceChildren(...maps().map(([l, B]) => h('figure', null, toCanvas(B, 72), h('figcaption', null, l)))); }
  function saveMaps() { const ms = maps(); if (!ms.length) return ctx.toast('Connect something to the Material node first.'); ms.forEach(([l, B], i) => setTimeout(() => { const a = document.createElement('a'); a.href = toCanvas(B).toDataURL('image/png'); a.download = 'nexus-material-' + l.toLowerCase() + '.png'; a.click(); }, i * 300)); }
  function draw() { layer.replaceChildren(...G.nodes.map(nodeEl)); requestAnimationFrame(() => wires()); paintThumbs(); }
  const add = h('select', { 'aria-label': 'Add a node', onchange: e => { const t = e.target.value; e.target.value = ''; if (!t) return; const b = board.getBoundingClientRect(); G.nodes.push({ id: uid(), t, x: board.scrollLeft + 40 + Math.random() * 80, y: board.scrollTop + Math.max(20, b.height - 260) * Math.random(), p: {} }); draw(); } },
    h('option', { value: '' }, '+ Add a node…'), Object.entries(NODES).filter(([k]) => k !== 'out').map(([k, d]) => h('option', { value: k, title: d[3] }, d[0] + ' — ' + d[3])));
  const recipes = h('select', { 'aria-label': 'Start from a recipe', onchange: async e => { const r = RECIPES.find(x => x[0] === e.target.value); e.target.value = ''; if (!r) return; const g2 = r[1](); G.nodes = g2.nodes; G.links = g2.links; draw(); live(); } }, h('option', { value: '' }, 'Start from a recipe…'), RECIPES.map(([n]) => h('option', { value: n }, n)));
  ctx.modal(h('div', { class: 'ml-dlg' }, h('h3', null, 'Material Lab'), h('p', { class: 'hint' }, 'Patterns on the left flow into the Material node on the right. Changes show on your object straight away. Click an input to unplug it.'),
    h('div', { class: 'ml-bar' }, recipes, add, h('button', { type: 'button', title: 'Save the colour, normal and roughness maps as PNG pictures for other 3D programs', onclick: saveMaps }, 'Save maps…')), board, strip,
    h('div', { class: 'btns' }, first.userData && first.userData.mg ? h('button', { type: 'button', class: 'danger', onclick: () => { mats.forEach(m => { if (m.userData) delete m.userData.mg; applyGraph(m); }); onDone && onDone(); ctx.closeModal(); } }, 'Remove graph') : null,
      h('button', { type: 'button', class: 'primary', onclick: () => { clearTimeout(timer); mats.forEach(m => { m.userData = { ...(m.userData || {}), mg: JSON.parse(JSON.stringify(G)) }; delete m.userData.proc; applyGraph(m); }); onDone && onDone(); ctx.closeModal(); } }, 'Done'))));
  draw(); live(); }
