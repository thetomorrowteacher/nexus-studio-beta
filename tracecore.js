// Nexus Studio — Trace core: turns pixels into vector shapes. Pure functions with no page access, so the same code runs in
// a Worker (trace-worker.js) or, if Workers are unavailable, on the main thread.
//   traceData(rgba, w, h, opts) → { layers: [{ fill, subs: [[anchor…]…] }], palette, nodes, w, h }
//   anchor = [x, y, inX, inY, outX, outY], the same shape Design's paths use (a corner has in = out = the point).
// opts: colours 1–32 · detail 1–10 (removes specks) · smooth 0–10 · corner 0–10 (higher keeps more sharp corners)
//       mode 'colour' | 'line' | 'sil' · pixel (square edges, exact colours) · removeBg · stacked (shapes overlap, no gaps)
//       palette [{ c: [r,g,b], lock, to }] seeds or fixes colours; `to` sends that colour's pixels into another entry (merge).
export const PRESETS = {
  line: { name: 'Line art', about: 'Black lines on white: sketches, ink, scanned drawings.', colours: 1, mode: 'line', smooth: 6, corner: 5, detail: 7, removeBg: true, stacked: false, pixel: false },
  logo: { name: 'Logo', about: 'A few flat colours with clean curves and crisp corners.', colours: 4, mode: 'colour', smooth: 6, corner: 6, detail: 6, removeBg: false, stacked: true, pixel: false },
  clip: { name: 'Clipart', about: 'Cartoons and stickers: more colours, smooth shapes.', colours: 8, mode: 'colour', smooth: 5, corner: 5, detail: 6, removeBg: false, stacked: true, pixel: false },
  detail: { name: 'Detailed', about: 'Paintings and photos: many colours, small shapes.', colours: 16, mode: 'colour', smooth: 3, corner: 4, detail: 9, removeBg: false, stacked: true, pixel: false, size: 900 },
  pixel: { name: 'Pixel art', about: 'Square pixels stay square. Colours kept exactly.', colours: 16, mode: 'colour', smooth: 0, corner: 10, detail: 10, removeBg: false, stacked: false, pixel: true },
  sil: { name: 'Silhouette', about: 'One solid shape: the outline of the subject.', colours: 1, mode: 'sil', smooth: 6, corner: 5, detail: 5, removeBg: true, stacked: false, pixel: false }
};
const hex = c => '#' + c.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
const dist = (r, g, b, c) => { const rm = (r + c[0]) / 2, dr = r - c[0], dg = g - c[1], db = b - c[2]; return (2 + rm / 256) * dr * dr + 4 * dg * dg + (2 + (255 - rm) / 256) * db * db; };
function rng(seed) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return (s >>> 0) / 4294967296; }; }

function otsu(gray, mask) { const hist = new Float64Array(256); let n = 0; for (let i = 0; i < gray.length; i++) if (!mask || mask[i]) { hist[gray[i]]++; n++; }
  let sum = 0; for (let i = 0; i < 256; i++) sum += i * hist[i]; let sB = 0, wB = 0, best = 0, t = 128;
  for (let i = 0; i < 256; i++) { wB += hist[i]; if (!wB) continue; const wF = n - wB; if (!wF) break; sB += i * hist[i]; const mB = sB / wB, mF = (sum - sB) / wF, v = wB * wF * (mB - mF) * (mB - mF); if (v > best) { best = v; t = i; } } return t; }

// k-means with k-means++ seeding on a sample of the opaque pixels; fixed palette entries can be locked or merged away
function quantize(px, n, opts) {
  const op = []; for (let i = 0; i < n; i++) if (px[i * 4 + 3] > 96) op.push(i);
  const lab = new Int16Array(n).fill(-1); if (!op.length) return { lab, cen: [] };
  const fixed = (opts.palette || []).filter(p => p && Array.isArray(p.c)).map(p => ({ c: p.c.slice(0, 3), lock: !!p.lock, to: Number.isInteger(p.to) ? p.to : null }));
  const live = fixed.filter(f => f.to == null).length, want = Math.max(1, Math.min(32, opts.colours | 0 || 4));
  const step = Math.max(1, Math.floor(op.length / 40000)), samp = []; for (let q = 0; q < op.length; q += step) samp.push(op[q]);
  const cen = fixed.map(f => f.c.slice()), meta = fixed.slice(), r = rng(7);
  if (opts.pixel) { const seen = new Map(); for (const i of samp) { const k = (px[i * 4] << 16) | (px[i * 4 + 1] << 8) | px[i * 4 + 2]; seen.set(k, (seen.get(k) || 0) + 1); if (seen.size > want + live + 1) break; }
    if (seen.size <= want && !fixed.length) { [...seen.keys()].forEach(k => { cen.push([k >> 16 & 255, k >> 8 & 255, k & 255]); meta.push({ lock: true, to: null }); }); } }
  // k-means++ for the free colours
  while (meta.filter(m => m.to == null).length < want) { let pick;
    if (!cen.length) pick = samp[Math.floor(r() * samp.length)];
    else { let tot = 0; const d = samp.map(i => { let b = 1e12; for (const c of cen) b = Math.min(b, dist(px[i * 4], px[i * 4 + 1], px[i * 4 + 2], c)); tot += b; return b; }); if (tot <= 0) break; let x = r() * tot; pick = samp[samp.length - 1]; for (let j = 0; j < samp.length; j++) { x -= d[j]; if (x <= 0) { pick = samp[j]; break; } } }
    cen.push([px[pick * 4], px[pick * 4 + 1], px[pick * 4 + 2]]); meta.push({ lock: false, to: null }); }
  const nearest = (r0, g0, b0) => { let b = 0, bd = 1e12; for (let j = 0; j < cen.length; j++) { const d = dist(r0, g0, b0, cen[j]); if (d < bd) { bd = d; b = j; } } return b; };
  for (let it = 0; it < 10; it++) { const s = cen.map(() => [0, 0, 0, 0]); for (const i of samp) { const j = nearest(px[i * 4], px[i * 4 + 1], px[i * 4 + 2]), a = s[j]; a[0] += px[i * 4]; a[1] += px[i * 4 + 1]; a[2] += px[i * 4 + 2]; a[3]++; }
    let moved = 0; cen.forEach((c, j) => { if (meta[j].lock || meta[j].to != null || !s[j][3]) return; const nc = [s[j][0] / s[j][3], s[j][1] / s[j][3], s[j][2] / s[j][3]]; moved += Math.abs(nc[0] - c[0]) + Math.abs(nc[1] - c[1]) + Math.abs(nc[2] - c[2]); cen[j] = nc; }); if (moved < 1) break; }
  const target = j => { let k = j, guard = 0; while (meta[k] && meta[k].to != null && guard++ < 40) k = meta[k].to; return meta[k] ? k : j; };
  const sum = cen.map(() => [0, 0, 0, 0]);
  for (const i of op) { const j = target(nearest(px[i * 4], px[i * 4 + 1], px[i * 4 + 2])); lab[i] = j; const a = sum[j]; a[0] += px[i * 4]; a[1] += px[i * 4 + 1]; a[2] += px[i * 4 + 2]; a[3]++; }
  // compact: drop empty and merged colours; unlocked colours become the average of their pixels
  const keep = [], map = new Int16Array(cen.length).fill(-1); cen.forEach((c, j) => { if (!sum[j][3] || meta[j].to != null) return; map[j] = keep.length; keep.push(meta[j].lock ? c : [sum[j][0] / sum[j][3], sum[j][1] / sum[j][3], sum[j][2] / sum[j][3]]); });
  for (const i of op) lab[i] = map[lab[i]]; return { lab, cen: keep };
}

// connected regions smaller than minArea take the colour that surrounds them most
function despeck(lab, w, h, minArea) { if (minArea < 2) return; const n = w * h, seen = new Uint8Array(n), stack = new Int32Array(n), comp = [];
  for (let s = 0; s < n; s++) { if (seen[s]) continue; const L = lab[s]; let top = 0, cnt = 0; stack[top++] = s; seen[s] = 1; comp.length = 0;
    while (top) { const i = stack[--top]; comp.push(i); cnt++; const x = i % w, y = (i / w) | 0;
      if (x > 0 && !seen[i - 1] && lab[i - 1] === L) { seen[i - 1] = 1; stack[top++] = i - 1; } if (x < w - 1 && !seen[i + 1] && lab[i + 1] === L) { seen[i + 1] = 1; stack[top++] = i + 1; }
      if (y > 0 && !seen[i - w] && lab[i - w] === L) { seen[i - w] = 1; stack[top++] = i - w; } if (y < h - 1 && !seen[i + w] && lab[i + w] === L) { seen[i + w] = 1; stack[top++] = i + w; } }
    if (cnt >= minArea) continue; const votes = new Map();
    for (const i of comp) { const x = i % w, y = (i / w) | 0; for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, y > 0 ? i - w : -1, y < h - 1 ? i + w : -1]) if (j >= 0 && lab[j] !== L) votes.set(lab[j], (votes.get(lab[j]) || 0) + 1); }
    let best = L, bv = 0; votes.forEach((v, k) => { if (v > bv) { bv = v; best = k; } }); if (best !== L) for (const i of comp) lab[i] = best; } }

// the regions of the most common border colour that touch the edge become see-through
function dropBackground(lab, w, h) { const votes = new Map(); const vote = i => { if (lab[i] >= 0) votes.set(lab[i], (votes.get(lab[i]) || 0) + 1); };
  for (let x = 0; x < w; x++) { vote(x); vote((h - 1) * w + x); } for (let y = 0; y < h; y++) { vote(y * w); vote(y * w + w - 1); }
  let bg = -1, bv = 0; votes.forEach((v, k) => { if (v > bv) { bv = v; bg = k; } }); if (bg < 0) return -1;
  const stack = []; const push = i => { if (lab[i] === bg) { lab[i] = -2; stack.push(i); } };
  for (let x = 0; x < w; x++) { push(x); push((h - 1) * w + x); } for (let y = 0; y < h; y++) { push(y * w); push(y * w + w - 1); }
  while (stack.length) { const i = stack.pop(), x = i % w, y = (i / w) | 0; if (x > 0) push(i - 1); if (x < w - 1) push(i + 1); if (y > 0) push(i - w); if (y < h - 1) push(i + w); }
  for (let i = 0; i < lab.length; i++) if (lab[i] === -2) lab[i] = -1; return bg; }

// outlines of a yes/no mask, walking pixel edges; loops come back as lists of grid corners
function loops(mask, w, h) { const V = w + 1, next = new Map(), out = [];
  const at = (x, y) => x >= 0 && y >= 0 && x < w && y < h && mask[y * w + x];
  const edge = (a, b) => { const l = next.get(a); if (l) l.push(b); else next.set(a, [b]); };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (mask[y * w + x]) { const a = y * V + x, b = a + 1, d = a + V, e = d + 1;
    if (!at(x, y - 1)) edge(a, b); if (!at(x + 1, y)) edge(b, e); if (!at(x, y + 1)) edge(e, d); if (!at(x - 1, y)) edge(d, a); }
  for (const [start] of next) { while (next.get(start) && next.get(start).length) { const loop = []; let p = start, guard = 0;
      do { loop.push([p % V, (p / V) | 0]); const l = next.get(p); if (!l || !l.length) break; p = l.pop(); } while (p !== start && guard++ < 4e6);
      if (loop.length >= 4) out.push(loop); } }
  return out; }
const ringArea = r => { let s = 0; for (let i = 0; i < r.length; i++) { const p = r[i], q = r[(i + 1) % r.length]; s += p[0] * q[1] - q[0] * p[1]; } return s / 2; };

function rdp(p, a, b, tol, out) { let md = 0, mi = -1; const ax = p[a][0], ay = p[a][1], dx = p[b][0] - ax, dy = p[b][1] - ay, l = Math.hypot(dx, dy) || 1;
  for (let i = a + 1; i < b; i++) { const d = Math.abs((p[i][0] - ax) * dy - (p[i][1] - ay) * dx) / l; if (d > md) { md = d; mi = i; } }
  if (md > tol) { rdp(p, a, mi, tol, out); out.push(mi); rdp(p, mi, b, tol, out); } }

// one loop of grid corners → anchors with curve handles (or square corners for pixel art)
function fit(loop, o) { const n = loop.length;
  if (o.pixel || o.smooth <= 0) { const pts = []; for (let i = 0; i < n; i++) { const a = loop[(i - 1 + n) % n], p = loop[i], b = loop[(i + 1) % n]; if ((p[0] - a[0]) * (b[1] - p[1]) - (p[1] - a[1]) * (b[0] - p[0]) !== 0) pts.push(p); }
    const tol = o.pixel ? 0 : .5; let keep = pts; if (tol && pts.length > 8) { const idx = [0]; rdp(pts.concat([pts[0]]), 0, pts.length, tol, idx); keep = idx.sort((x, y) => x - y).map(i => pts[i % pts.length]); }
    return keep.map(p => [p[0], p[1], p[0], p[1], p[0], p[1]]); }
  // corners on the raw outline: the angle between points k steps back and k steps ahead
  const k = Math.max(2, Math.min(5, Math.round(n / 24) + 2)), T = (100 + o.corner * 6) * Math.PI / 180, ang = new Float32Array(n);
  for (let i = 0; i < n; i++) { const p = loop[i], a = loop[(i - k + n) % n], b = loop[(i + k) % n], ux = a[0] - p[0], uy = a[1] - p[1], vx = b[0] - p[0], vy = b[1] - p[1];
    ang[i] = Math.acos(Math.max(-1, Math.min(1, (ux * vx + uy * vy) / ((Math.hypot(ux, uy) * Math.hypot(vx, vy)) || 1)))); }
  const corner = new Uint8Array(n); for (let i = 0; i < n; i++) { if (ang[i] >= T) continue; let min = true; for (let d = -k; d <= k && min; d++) if (d && ang[(i + d + n) % n] < ang[i]) min = false; if (min) corner[i] = 1; }
  // smooth the stair steps, holding the corners still
  let P = loop.map(p => [p[0], p[1]]); const passes = 1 + Math.round(o.smooth / 2.5);
  for (let s = 0; s < passes; s++) { const Q = P.map(p => p.slice()); for (let i = 0; i < n; i++) { if (corner[i]) continue; const a = P[(i - 1 + n) % n], b = P[(i + 1) % n]; Q[i][0] = (a[0] + 2 * P[i][0] + b[0]) / 4; Q[i][1] = (a[1] + 2 * P[i][1] + b[1]) / 4; } P = Q; }
  // simplify between corners
  const tol = .55 + o.smooth * .14, cs = []; for (let i = 0; i < n; i++) if (corner[i]) cs.push(i);
  let idx = [];
  if (cs.length < 2) { let far = 0, fd = 0; for (let i = 0; i < n; i++) { const d = (P[i][0] - P[0][0]) ** 2 + (P[i][1] - P[0][1]) ** 2; if (d > fd) { fd = d; far = i; } }
    const start = cs.length ? cs[0] : 0, R = P.slice(start).concat(P.slice(0, start)), f2 = (far - start + n) % n || Math.floor(n / 2); idx = [0, f2]; const A = R.concat([R[0]]); rdp(A, 0, f2, tol, idx); rdp(A, f2, n, tol, idx);
    idx = [...new Set(idx.map(i => (i % n + start) % n))]; }
  else { const A = P.concat(P), set = new Set(cs); for (let c = 0; c < cs.length; c++) { const a = cs[c], b = c + 1 < cs.length ? cs[c + 1] : cs[0] + n; const part = []; rdp(A, a, b, tol, part); part.forEach(i => set.add(i % n)); } idx = [...set]; }
  idx.sort((x, y) => x - y); if (idx.length < 3) return null;
  const pts = idx.map(i => ({ x: P[i][0], y: P[i][1], c: !!corner[i] })), m = pts.length;
  return pts.map((p, i) => { if (p.c) return [p.x, p.y, p.x, p.y, p.x, p.y]; const a = pts[(i - 1 + m) % m], b = pts[(i + 1) % m];
    let tx = (b.x - a.x) / 6, ty = (b.y - a.y) / 6; const la = Math.hypot(p.x - a.x, p.y - a.y), lb = Math.hypot(b.x - p.x, b.y - p.y), tl = Math.hypot(tx, ty) || 1;
    const ki = Math.min(1, la * .42 / tl), ko = Math.min(1, lb * .42 / tl); return [p.x, p.y, p.x - tx * ki, p.y - ty * ki, p.x + tx * ko, p.y + ty * ko]; }); }

export function traceData(px, w, h, opts = {}) {
  const o = { colours: 4, detail: 6, smooth: 5, corner: 5, mode: 'colour', removeBg: false, stacked: true, pixel: false, ...opts }, n = w * h;
  let lab, cen;
  if (o.mode === 'line') { const gray = new Uint8Array(n), alpha = new Uint8Array(n); for (let i = 0; i < n; i++) { gray[i] = (px[i * 4] * .3 + px[i * 4 + 1] * .59 + px[i * 4 + 2] * .11) | 0; alpha[i] = px[i * 4 + 3] > 96 ? 1 : 0; }
    const t = Math.min(200, otsu(gray, alpha) + 8); lab = new Int16Array(n).fill(-1); let s = [0, 0, 0, 0]; for (let i = 0; i < n; i++) if (alpha[i] && gray[i] < t) { lab[i] = 0; s[0] += px[i * 4]; s[1] += px[i * 4 + 1]; s[2] += px[i * 4 + 2]; s[3]++; }
    const avg = s[3] ? [s[0] / s[3], s[1] / s[3], s[2] / s[3]] : [17, 17, 17]; cen = [avg.map(v => Math.min(v, 40))]; }
  else if (o.mode === 'sil') { const q = quantize(px, n, { colours: 3 }); lab = q.lab; dropBackground(lab, w, h); for (let i = 0; i < n; i++) if (lab[i] >= 0) lab[i] = 0; cen = [[17, 17, 17]]; }
  else { const q = quantize(px, n, o); lab = q.lab; cen = q.cen; }
  const minArea = o.pixel ? 1 : Math.round((11 - Math.max(1, Math.min(10, o.detail))) ** 2 * Math.max(.6, Math.sqrt(n) / 500));
  despeck(lab, w, h, minArea); if (o.removeBg && o.mode === 'colour') dropBackground(lab, w, h);
  const area = cen.map(() => 0); for (let i = 0; i < n; i++) if (lab[i] >= 0) area[lab[i]]++;
  const order = cen.map((c, j) => j).filter(j => area[j] > 0).sort((a, b) => area[b] - area[a]);
  const rank = new Int16Array(cen.length).fill(-1); order.forEach((j, r) => { rank[j] = r; });
  const layers = []; let nodes = 0; const mask = new Uint8Array(n), drop = Math.max(2, minArea);
  order.forEach((j, r) => { for (let i = 0; i < n; i++) mask[i] = lab[i] >= 0 && (o.stacked && !o.pixel ? rank[lab[i]] >= r : lab[i] === j) ? 1 : 0;
    const subs = []; for (const lp of loops(mask, w, h)) { if (Math.abs(ringArea(lp)) < drop) continue; const a = fit(lp, o); if (a && a.length >= 3) { subs.push(a); nodes += a.length; } }
    if (subs.length) layers.push({ fill: hex(cen[j]), subs, area: area[j] }); });
  return { layers, palette: order.map(j => hex(cen[j])), nodes, w, h }; }

export function subPathD(a, k = 1, ox = 0, oy = 0) { const f = v => +(v * k + 0).toFixed(2); const X = v => f(v) + ox, Y = v => f(v) + oy; if (!a.length) return '';
  let d = 'M' + X(a[0][0]) + ' ' + Y(a[0][1]); const seg = (p, q) => (p[4] === p[0] && p[5] === p[1] && q[2] === q[0] && q[3] === q[1]) ? ' L' + X(q[0]) + ' ' + Y(q[1]) : ' C' + X(p[4]) + ' ' + Y(p[5]) + ' ' + X(q[2]) + ' ' + Y(q[3]) + ' ' + X(q[0]) + ' ' + Y(q[1]);
  for (let i = 1; i < a.length; i++) d += seg(a[i - 1], a[i]); return d + seg(a[a.length - 1], a[0]) + 'Z'; }
export function toSvg(res, { scale = 1, title = 'Traced with Nexus Studio' } = {}) { const W = Math.round(res.w * scale), H = Math.round(res.h * scale), esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  return '<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '">\n<title>' + esc(title) + '</title>\n' +
    res.layers.map((l, i) => '<g id="colour-' + (i + 1) + '" fill="' + l.fill + '" fill-rule="evenodd">\n<path d="' + l.subs.map(a => subPathD(a, scale)).join(' ') + '"/>\n</g>').join('\n') + '\n</svg>\n'; }
