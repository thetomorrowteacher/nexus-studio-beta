// Nexus Studio — Scanner core: find the page in a photo, flatten it, and clean it up so it looks scanned. Pure pixel work on
// canvases; nothing leaves the device. No faces are looked for or detected.
//   findPage(canvas) → [[x,y] ×4] (top-left, top-right, bottom-right, bottom-left) or null
//   warp(canvas, quad, maxSide) → a flat canvas of just the page
//   classify(canvas) → 'document' | 'drawing' | 'photo'
//   clean(canvas, filter, adjust) → canvas.  filter: 'auto' | 'magic' | 'bw' | 'grey' | 'original'
const clamp = v => v < 0 ? 0 : v > 255 ? 255 : v;
function mk(w, h) { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; }
const g2 = c => c.getContext('2d', { willReadFrequently: true });

function boxBlur(src, w, h, r) { const tmp = new Float32Array(w * h), out = new Float32Array(w * h), d = 2 * r + 1;
  for (let y = 0; y < h; y++) { let s = 0; for (let x = -r; x <= r; x++) s += src[y * w + Math.min(w - 1, Math.max(0, x))]; for (let x = 0; x < w; x++) { tmp[y * w + x] = s / d; s += src[y * w + Math.min(w - 1, x + r + 1)] - src[y * w + Math.max(0, x - r)]; } }
  for (let x = 0; x < w; x++) { let s = 0; for (let y = -r; y <= r; y++) s += tmp[Math.min(h - 1, Math.max(0, y)) * w + x]; for (let y = 0; y < h; y++) { out[y * w + x] = s / d; s += tmp[Math.min(h - 1, y + r + 1) * w + x] - tmp[Math.max(0, y - r) * w + x]; } }
  return out; }
function otsu(v) { const hist = new Float64Array(256); for (let i = 0; i < v.length; i++) hist[v[i] | 0]++; let sum = 0; for (let i = 0; i < 256; i++) sum += i * hist[i];
  let sB = 0, wB = 0, best = 0, t = 128; for (let i = 0; i < 256; i++) { wB += hist[i]; if (!wB) continue; const wF = v.length - wB; if (!wF) break; sB += i * hist[i]; const mB = sB / wB, mF = (sum - sB) / wF, b = wB * wF * (mB - mF) ** 2; if (b > best) { best = b; t = i; } } return t; }
function hull(pts) { pts.sort((a, b) => a[0] - b[0] || a[1] - b[1]); const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), lo = [], up = [];
  for (const p of pts) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); }
  for (let i = pts.length - 1; i >= 0; i--) { const p = pts[i]; while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], p) <= 0) up.pop(); up.push(p); } up.pop(); lo.pop(); return lo.concat(up); }
const quadArea = q => { let s = 0; for (let i = 0; i < 4; i++) { const a = q[i], b = q[(i + 1) % 4]; s += a[0] * b[1] - b[0] * a[1]; } return Math.abs(s) / 2; };
// the four hull points that enclose the most area: start from the diagonal extremes, then improve one corner at a time
function bestQuad(H) { if (H.length < 4) return null; const pick = f => H.reduce((b, p) => f(p) > f(b) ? p : b, H[0]);
  let q = [pick(p => -p[0] - p[1]), pick(p => p[0] - p[1]), pick(p => p[0] + p[1]), pick(p => -p[0] + p[1])];
  for (let it = 0; it < 6; it++) { let better = false; for (let k = 0; k < 4; k++) { let best = quadArea(q), bp = q[k]; for (const p of H) { const t = q.slice(); t[k] = p; const a = quadArea(t); if (a > best + 1e-6) { best = a; bp = p; } } if (bp !== q[k]) { q[k] = bp; better = true; } } if (!better) break; }
  return order(q); }
// corners in reading order: top-left, top-right, bottom-right, bottom-left
export function order(q) { const c = [q.reduce((s, p) => s + p[0], 0) / 4, q.reduce((s, p) => s + p[1], 0) / 4]; const s = q.slice().sort((a, b) => Math.atan2(a[1] - c[1], a[0] - c[0]) - Math.atan2(b[1] - c[1], b[0] - c[0]));
  let tl = 0; s.forEach((p, i) => { if (p[0] + p[1] < s[tl][0] + s[tl][1]) tl = i; }); return [0, 1, 2, 3].map(i => s[(tl + i) % 4]); }
function goodQuad(q, w, h) { if (!q) return false; const a = quadArea(q); if (a < w * h * .12 || a > w * h * .995) return false;
  for (let i = 0; i < 4; i++) { const p = q[(i + 3) % 4], c = q[i], n = q[(i + 1) % 4], ux = p[0] - c[0], uy = p[1] - c[1], vx = n[0] - c[0], vy = n[1] - c[1]; const ang = Math.acos((ux * vx + uy * vy) / ((Math.hypot(ux, uy) * Math.hypot(vx, vy)) || 1)) * 180 / Math.PI; if (ang < 50 || ang > 130) return false; } return true; }

export function findPage(src) { const L = 300, k = Math.min(1, L / Math.max(src.width, src.height)), w = Math.max(8, Math.round(src.width * k)), h = Math.max(8, Math.round(src.height * k));
  const c = mk(w, h), g = g2(c); g.drawImage(src, 0, 0, w, h); const d = g.getImageData(0, 0, w, h).data, n = w * h, gray = new Float32Array(n);
  for (let i = 0; i < n; i++) gray[i] = d[i * 4] * .3 + d[i * 4 + 1] * .59 + d[i * 4 + 2] * .11;
  const b = boxBlur(gray, w, h, 2), t = otsu(b);
  const tryMask = bright => { const m = new Uint8Array(n); for (let i = 0; i < n; i++) m[i] = (bright ? b[i] > t : b[i] < t) ? 1 : 0;
    // the biggest connected region of that kind
    const lab = new Int32Array(n).fill(-1), stack = new Int32Array(n); let best = -1, bestN = 0, id = 0;
    for (let s = 0; s < n; s++) { if (!m[s] || lab[s] >= 0) continue; let top = 0, cnt = 0; stack[top++] = s; lab[s] = id;
      while (top) { const i = stack[--top]; cnt++; const x = i % w, y = (i / w) | 0; for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, y > 0 ? i - w : -1, y < h - 1 ? i + w : -1]) if (j >= 0 && m[j] && lab[j] < 0) { lab[j] = id; stack[top++] = j; } }
      if (cnt > bestN) { bestN = cnt; best = id; } id++; }
    if (best < 0 || bestN < n * .1) return null; const pts = [];
    for (let i = 0; i < n; i++) if (lab[i] === best) { const x = i % w, y = (i / w) | 0; if (x === 0 || y === 0 || x === w - 1 || y === h - 1 || lab[i - 1] !== best || lab[i + 1] !== best || lab[i - w] !== best || lab[i + w] !== best) pts.push([x, y]); }
    const q = bestQuad(hull(pts)); return goodQuad(q, w, h) ? q : null; };
  const q = tryMask(true) || tryMask(false); return q ? q.map(p => [(p[0] + .5) / k, (p[1] + .5) / k]) : null; }

// the 3×3 matrix taking the unit square's corners to the quad (projective)
function homography(q) { const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = q, dx1 = x1 - x2, dx2 = x3 - x2, dy1 = y1 - y2, dy2 = y3 - y2, sx = x0 - x1 + x2 - x3, sy = y0 - y1 + y2 - y3;
  let g = 0, hh = 0; if (Math.abs(sx) > 1e-9 || Math.abs(sy) > 1e-9) { const den = dx1 * dy2 - dx2 * dy1; g = (sx * dy2 - dx2 * sy) / den; hh = (dx1 * sy - sx * dy1) / den; }
  return [x1 - x0 + g * x1, x3 - x0 + hh * x3, x0, y1 - y0 + g * y1, y3 - y0 + hh * y3, y0, g, hh]; }
export function warp(src, quad, maxSide = 2200) { const q = quad, d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  let W = Math.max(d(q[0], q[1]), d(q[3], q[2])), H = Math.max(d(q[0], q[3]), d(q[1], q[2])); const k = Math.min(1, maxSide / Math.max(W, H)); W = Math.max(8, Math.round(W * k)); H = Math.max(8, Math.round(H * k));
  const sd = g2(src).getImageData(0, 0, src.width, src.height).data, sw = src.width, sh = src.height, out = mk(W, H), og = g2(out), od = og.createImageData(W, H), o = od.data, m = homography(q);
  for (let y = 0; y < H; y++) { const v = (y + .5) / H; for (let x = 0; x < W; x++) { const u = (x + .5) / W, z = m[6] * u + m[7] * v + 1, X = (m[0] * u + m[1] * v + m[2]) / z - .5, Y = (m[3] * u + m[4] * v + m[5]) / z - .5;
      const x0 = Math.max(0, Math.min(sw - 1, Math.floor(X))), y0 = Math.max(0, Math.min(sh - 1, Math.floor(Y))), x1 = Math.min(sw - 1, x0 + 1), y1 = Math.min(sh - 1, y0 + 1), fx = Math.max(0, Math.min(1, X - x0)), fy = Math.max(0, Math.min(1, Y - y0)), oi = (y * W + x) * 4;
      const a = (y0 * sw + x0) * 4, b = (y0 * sw + x1) * 4, c = (y1 * sw + x0) * 4, e = (y1 * sw + x1) * 4;
      for (let ch = 0; ch < 3; ch++) o[oi + ch] = (sd[a + ch] * (1 - fx) + sd[b + ch] * fx) * (1 - fy) + (sd[c + ch] * (1 - fx) + sd[e + ch] * fx) * fy; o[oi + 3] = 255; } }
  og.putImageData(od, 0, 0); return out; }

// the paper's brightness everywhere: shrink, keep the brightest nearby value (ink disappears), blur, grow back
function paperMap(src) { const s = Math.max(16, Math.round(Math.max(src.width, src.height) / 14)), k = s / Math.max(src.width, src.height), w = Math.max(4, Math.round(src.width * k)), h = Math.max(4, Math.round(src.height * k));
  const c = mk(w, h), g = g2(c); g.drawImage(src, 0, 0, w, h); const id = g.getImageData(0, 0, w, h), d = id.data, out = new Uint8ClampedArray(d.length);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4; let r = 0, gg = 0, b = 0; for (let yy = Math.max(0, y - 1); yy <= Math.min(h - 1, y + 1); yy++) for (let xx = Math.max(0, x - 1); xx <= Math.min(w - 1, x + 1); xx++) { const j = (yy * w + xx) * 4; if (d[j] + d[j + 1] + d[j + 2] > r + gg + b) { r = d[j]; gg = d[j + 1]; b = d[j + 2]; } } out[i] = r; out[i + 1] = gg; out[i + 2] = b; out[i + 3] = 255; }
  id.data.set(out); g.putImageData(id, 0, 0); const big = mk(src.width, src.height), bg = g2(big); bg.imageSmoothingEnabled = true; bg.imageSmoothingQuality = 'high'; bg.filter = 'blur(' + Math.max(2, Math.round(src.width / 80)) + 'px)'; bg.drawImage(c, -2, -2, src.width + 4, src.height + 4); return bg.getImageData(0, 0, src.width, src.height).data; }

export function classify(src) { const L = 200, k = Math.min(1, L / Math.max(src.width, src.height)), w = Math.max(4, Math.round(src.width * k)), h = Math.max(4, Math.round(src.height * k));
  const c = mk(w, h), g = g2(c); g.drawImage(src, 0, 0, w, h); const d = g.getImageData(0, 0, w, h).data, n = w * h; let sat = 0, light = 0, mid = 0;
  for (let i = 0; i < n; i++) { const r = d[i * 4], gg = d[i * 4 + 1], b = d[i * 4 + 2], mx = Math.max(r, gg, b), mn = Math.min(r, gg, b), l = (mx + mn) / 2; if (mx - mn > 60) sat++; if (l > 150) light++; else if (l > 70) mid++; }
  const fs = sat / n, fl = light / n, fm = mid / n; if (fl > .55 && fs < .12) return 'document'; if (fl > .45 && fm < .35) return 'drawing'; return 'photo'; }

// filters. adjust = { bright -50..50, contrast -50..50, sharpen 0..3, strength 0..10 (how hard B&W thresholds) }
export function clean(src, filter = 'auto', adj = {}) { let f = filter; const kind = f === 'auto' ? classify(src) : null;
  if (f === 'auto') f = kind === 'photo' ? 'photo' : 'magic';
  const W = src.width, H = src.height, out = mk(W, H), og = g2(out); og.drawImage(src, 0, 0); if (f === 'original' && !adj.bright && !adj.contrast && !adj.sharpen) return out;
  const id = og.getImageData(0, 0, W, H), d = id.data, n = W * H;
  if (f === 'magic' || f === 'bw' || f === 'grey') { const p = paperMap(src);
    for (let i = 0; i < n * 4; i += 4) for (let ch = 0; ch < 3; ch++) d[i + ch] = clamp(d[i + ch] / Math.max(40, p[i + ch]) * 255); }
  if (f === 'magic') { // stretch, whiten the paper, lift colour
    const hist = new Uint32Array(256); for (let i = 0; i < n * 4; i += 4) hist[(d[i] * .3 + d[i + 1] * .59 + d[i + 2] * .11) | 0]++;
    let lo = 0, acc = 0; while (lo < 255 && (acc += hist[lo]) < n * .01) lo++; const hi = 238, sc = 255 / Math.max(20, hi - lo);
    for (let i = 0; i < n * 4; i += 4) { let r = (d[i] - lo) * sc, g = (d[i + 1] - lo) * sc, b = (d[i + 2] - lo) * sc; const l = r * .3 + g * .59 + b * .11; r = l + (r - l) * 1.3; g = l + (g - l) * 1.3; b = l + (b - l) * 1.3; d[i] = clamp(r); d[i + 1] = clamp(g); d[i + 2] = clamp(b); } }
  else if (f === 'grey') { const hist = new Uint32Array(256), G = new Uint8ClampedArray(n); for (let i = 0; i < n; i++) { G[i] = d[i * 4] * .3 + d[i * 4 + 1] * .59 + d[i * 4 + 2] * .11; hist[G[i]]++; }
    let lo = 0, acc = 0; while (lo < 255 && (acc += hist[lo]) < n * .01) lo++; const sc = 255 / Math.max(20, 240 - lo); for (let i = 0; i < n; i++) { const v = clamp((G[i] - lo) * sc); d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v; } }
  else if (f === 'bw') { // local threshold: dark compared with its neighbourhood → ink
    const G = new Float32Array(n); for (let i = 0; i < n; i++) G[i] = d[i * 4] * .3 + d[i * 4 + 1] * .59 + d[i * 4 + 2] * .11;
    const r = Math.max(4, Math.round(Math.max(W, H) / 60)), M = boxBlur(G, W, H, r), s = adj.strength == null ? 5 : adj.strength, kf = .78 + s * .018;
    for (let i = 0; i < n; i++) { const v = G[i] < Math.min(M[i] * kf, 215) ? 0 : 255; d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v; }
    // remove single stray dots
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { const i = y * W + x; if (d[i * 4]) continue; let k2 = 0; for (const j of [i - 1, i + 1, i - W, i + W, i - W - 1, i - W + 1, i + W - 1, i + W + 1]) if (!d[j * 4]) k2++; if (!k2) d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = 255; } }
  else if (f === 'photo') { // gentle auto levels for pictures
    for (let ch = 0; ch < 3; ch++) { const hist = new Uint32Array(256); for (let i = ch; i < n * 4; i += 4) hist[d[i]]++; let lo = 0, hi = 255, a = 0; while (lo < 254 && (a += hist[lo]) < n * .005) lo++; a = 0; while (hi > lo + 1 && (a += hist[hi]) < n * .005) hi--; const sc = 255 / Math.max(30, hi - lo); for (let i = ch; i < n * 4; i += 4) d[i] = clamp((d[i] - lo) * sc); } }
  const bright = (adj.bright || 0) * 2.2, con = 1 + (adj.contrast || 0) / 60;
  if (bright || con !== 1) for (let i = 0; i < n * 4; i += 4) for (let ch = 0; ch < 3; ch++) d[i + ch] = clamp((d[i + ch] - 128) * con + 128 + bright);
  og.putImageData(id, 0, 0);
  if (adj.sharpen > 0 && f !== 'bw') { const amt = adj.sharpen * .45, s2 = og.getImageData(0, 0, W, H), b = s2.data, sm = mk(W, H), sg = g2(sm); sg.filter = 'blur(1px)'; sg.drawImage(out, 0, 0); const bl = sg.getImageData(0, 0, W, H).data;
    for (let i = 0; i < n * 4; i += 4) for (let ch = 0; ch < 3; ch++) b[i + ch] = clamp(b[i + ch] + (b[i + ch] - bl[i + ch]) * amt); og.putImageData(s2, 0, 0); }
  return out; }

export function rotate(src, turns) { const t = ((turns % 4) + 4) % 4; if (!t) return src; const W = t % 2 ? src.height : src.width, H = t % 2 ? src.width : src.height, c = mk(W, H), g = c.getContext('2d');
  g.translate(W / 2, H / 2); g.rotate(t * Math.PI / 2); g.drawImage(src, -src.width / 2, -src.height / 2); return c; }
