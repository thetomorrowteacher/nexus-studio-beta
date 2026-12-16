// Nexus Studio — pixel tools for the Art Studio: magic wand, selection outlines, background removal, healing,
// and the Adjustments and Filters menus. Each filter takes a canvas and returns a new canvas, so the studio can
// preview it live on a layer and put the layer back if the person cancels.

const cv = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const copyOf = src => { const c = cv(src.width, src.height); c.getContext('2d').drawImage(src, 0, 0); return c; };
const clamp = v => v < 0 ? 0 : v > 255 ? 255 : v;

/* ---------- magic wand: pixels like the clicked one ---------- */
export function wandMask(im, x, y, tol, contiguous = true) {
  const { width: w, height: h, data: d } = im, n = w * h, m = new Uint8Array(n); x = Math.round(x); y = Math.round(y);
  if (x < 0 || y < 0 || x >= w || y >= h) return m;
  const i0 = (y * w + x) * 4, t0 = d[i0], t1 = d[i0 + 1], t2 = d[i0 + 2], t3 = d[i0 + 3], T = tol * 4;
  const ok = p => { const i = p * 4; return Math.abs(d[i] - t0) + Math.abs(d[i + 1] - t1) + Math.abs(d[i + 2] - t2) + Math.abs(d[i + 3] - t3) * 1.5 <= T; };
  if (!contiguous) { for (let p = 0; p < n; p++) if (ok(p)) m[p] = 1; return m; }
  const st = [y * w + x]; m[st[0]] = 1;
  while (st.length) { const p = st.pop(), px = p % w;
    if (px > 0 && !m[p - 1] && ok(p - 1)) { m[p - 1] = 1; st.push(p - 1); } if (px < w - 1 && !m[p + 1] && ok(p + 1)) { m[p + 1] = 1; st.push(p + 1); }
    if (p >= w && !m[p - w] && ok(p - w)) { m[p - w] = 1; st.push(p - w); } if (p < n - w && !m[p + w] && ok(p + w)) { m[p + w] = 1; st.push(p + w); } }
  return m;
}

/* ---------- a pixel mask as outline polygons (holes included, filled even-odd) ---------- */
export function maskToPolys(m, w, h) {
  const W1 = w + 1, next = new Map(), add = (a, b) => { const l = next.get(a); if (l) l.push(b); else next.set(a, [b]); };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const p = y * w + x; if (!m[p]) continue;
    const tl = y * W1 + x, tr = tl + 1, bl = tl + W1, br = bl + 1;
    if (y === 0 || !m[p - w]) add(tl, tr); if (x === w - 1 || !m[p + 1]) add(tr, br); if (y === h - 1 || !m[p + w]) add(br, bl); if (x === 0 || !m[p - 1]) add(bl, tl); }
  const polys = [];
  for (const [start] of next) { let l = next.get(start); while (l && l.length) { const loop = [start]; let cur = l.pop();
      while (cur !== start) { loop.push(cur); const nl = next.get(cur); if (!nl || !nl.length) break; cur = nl.pop(); }
      // keep only the corners
      const pts = []; for (let i = 0; i < loop.length; i++) { const a = loop[(i - 1 + loop.length) % loop.length], b = loop[i], c = loop[(i + 1) % loop.length];
        const ax = a % W1, ay = (a / W1) | 0, bx = b % W1, by = (b / W1) | 0, cx = c % W1, cy = (c / W1) | 0; if ((bx - ax) * (cy - by) - (by - ay) * (cx - bx) !== 0) pts.push(bx, by); }
      if (pts.length >= 6) polys.push(pts); l = next.get(start); } }
  return polys;
}

/* ---------- background removal ---------- */
// Plain backdrop: start from every edge pixel and take away colours close to the backdrop, then soften the cut edge.
export function backdropMask(im, tol, soft) {
  const { width: w, height: h, data: d } = im, n = w * h, bgm = new Uint8Array(n), st = [], T = tol * 3.2;
  const edge = []; for (let x = 0; x < w; x += Math.max(1, (w / 64) | 0)) edge.push(x, (h - 1) * w + x); for (let y = 0; y < h; y += Math.max(1, (h / 64) | 0)) edge.push(y * w, y * w + w - 1);
  const refs = edge.map(p => [d[p * 4], d[p * 4 + 1], d[p * 4 + 2], d[p * 4 + 3]]);
  const near = (p, r) => { const i = p * 4; if (d[i + 3] < 16) return true; return Math.abs(d[i] - r[0]) + Math.abs(d[i + 1] - r[1]) + Math.abs(d[i + 2] - r[2]) <= T; };
  edge.forEach((p, k) => { if (!bgm[p] && near(p, refs[k])) { bgm[p] = 1; st.push(p, k); } });
  while (st.length) { const k = st.pop(), p = st.pop(), r = refs[k], px = p % w;
    const go = q => { if (!bgm[q] && near(q, r)) { bgm[q] = 1; st.push(q, k); } };
    if (px > 0) go(p - 1); if (px < w - 1) go(p + 1); if (p >= w) go(p - w); if (p < n - w) go(p + w); }
  const keep = new Uint8ClampedArray(n); for (let p = 0; p < n; p++) keep[p] = bgm[p] ? 0 : 255;
  return soft ? blurAlpha(keep, w, h, soft) : keep;
}
function blurAlpha(a, w, h, r) { const c = cv(w, h), g = c.getContext('2d'), im = g.createImageData(w, h); for (let p = 0; p < a.length; p++) im.data[p * 4 + 3] = a[p]; g.putImageData(im, 0, 0);
  const o = cv(w, h), og = o.getContext('2d'); og.filter = `blur(${r}px)`; og.drawImage(c, 0, 0); const od = og.getImageData(0, 0, w, h).data, out = new Uint8ClampedArray(w * h);
  for (let p = 0; p < out.length; p++) out[p] = Math.min(a[p], od[p * 4 + 3] * 1.15); return out; }
// Smart removal runs in the browser with MediaPipe's image segmenter (Apache-2.0), the same one quick.js uses for video: bgremove-mp.js,
// loaded the first time it is needed (about 1 MB of model). It finds people. With no person in the picture it throws { code: 'no-subject' };
// callers must catch that and offer the hand tools, never just fail.
export const SMART_ENGINE = 'mediapipe';
export async function smartMask(canvas, onProgress) { const { smartMaskMP } = await import('./bgremove-mp.js'); return smartMaskMP(canvas, onProgress); }
export function applyAlpha(src, a) { const c = copyOf(src), g = c.getContext('2d'), im = g.getImageData(0, 0, c.width, c.height), d = im.data; for (let p = 0; p < a.length; p++) d[p * 4 + 3] = d[p * 4 + 3] * a[p] / 255; g.putImageData(im, 0, 0); return c; }

/* ---------- spot healing: fill the painted area from its surroundings ---------- */
export function heal(layer, sheet) {
  const w = layer.width, h = layer.height, sd = sheet.getContext('2d').getImageData(0, 0, w, h).data;
  let x0 = w, y0 = h, x1 = -1, y1 = -1; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (sd[(y * w + x) * 4 + 3] > 20) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 < 0) return false; const pad = 6; x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad); x1 = Math.min(w - 1, x1 + pad); y1 = Math.min(h - 1, y1 + pad);
  const bw = x1 - x0 + 1, bh = y1 - y0 + 1, g = layer.getContext('2d'), im = g.getImageData(x0, y0, bw, bh), d = im.data, m = new Uint8Array(bw * bh);
  for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) if (sd[((y + y0) * w + x + x0) * 4 + 3] > 20) m[y * bw + x] = 1;
  const f = new Float32Array(d.length); for (let i = 0; i < d.length; i++) f[i] = d[i];
  // start from the average of the edge, then let the surroundings flow in (a few hundred smoothing passes)
  const iters = Math.min(600, 40 + Math.max(bw, bh) * 3);
  for (let it = 0; it < iters; it++) for (let y = 1; y < bh - 1; y++) for (let x = 1; x < bw - 1; x++) { const p = y * bw + x; if (!m[p]) continue; const i = p * 4;
    for (let c = 0; c < 4; c++) f[i + c] = (f[i + c - 4] + f[i + c + 4] + f[i + c - bw * 4] + f[i + c + bw * 4]) / 4; }
  for (let p = 0; p < m.length; p++) if (m[p]) { const i = p * 4, nz = (Math.random() - .5) * 6; d[i] = clamp(f[i] + nz); d[i + 1] = clamp(f[i + 1] + nz); d[i + 2] = clamp(f[i + 2] + nz); d[i + 3] = clamp(f[i + 3]); }
  g.putImageData(im, x0, y0); return true;
}

/* ---------- adjustments ---------- */
const px = (src, fn) => { const c = copyOf(src), g = c.getContext('2d', { willReadFrequently: true }), im = g.getImageData(0, 0, c.width, c.height); fn(im.data, c.width, c.height); g.putImageData(im, 0, 0); return c; };
function rgb2hsl(r, g, b) { r /= 255; g /= 255; b /= 255; const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2; let hh = 0, s = 0;
  if (mx !== mn) { const dd = mx - mn; s = l > .5 ? dd / (2 - mx - mn) : dd / (mx + mn); hh = mx === r ? (g - b) / dd + (g < b ? 6 : 0) : mx === g ? (b - r) / dd + 2 : (r - g) / dd + 4; hh /= 6; } return [hh, s, l]; }
function hsl2rgb(hh, s, l) { if (!s) return [l * 255, l * 255, l * 255]; const q = l < .5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q, f = t => { t = (t + 1) % 1; return t < 1 / 6 ? p + (q - p) * 6 * t : t < .5 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p; };
  return [f(hh + 1 / 3) * 255, f(hh) * 255, f(hh - 1 / 3) * 255]; }
const lut = fn => { const t = new Uint8ClampedArray(256); for (let i = 0; i < 256; i++) t[i] = fn(i); return t; };
export const ADJUST = [
  { id: 'bc', name: 'Brightness and contrast', ctl: [['b', 'Brightness', -100, 100, 0], ['c', 'Contrast', -100, 100, 0]],
    run: (s, o) => { const k = (259 * (o.c * 2.55 + 255)) / (255 * (259 - o.c * 2.55)), t = lut(v => k * (v + o.b * 1.5 - 128) + 128); return px(s, d => { for (let i = 0; i < d.length; i += 4) { d[i] = t[d[i]]; d[i + 1] = t[d[i + 1]]; d[i + 2] = t[d[i + 2]]; } }); } },
  { id: 'hsl', name: 'Hue and saturation', ctl: [['h', 'Hue', -180, 180, 0], ['s', 'Saturation', -100, 100, 0], ['l', 'Lightness', -100, 100, 0], ['v', 'Vibrance', -100, 100, 0]],
    run: (s, o) => px(s, d => { for (let i = 0; i < d.length; i += 4) { if (!d[i + 3]) continue; let [hh, sa, l] = rgb2hsl(d[i], d[i + 1], d[i + 2]); hh = (hh + o.h / 360 + 1) % 1;
      sa = Math.max(0, Math.min(1, sa * (1 + o.s / 100) + (o.v / 100) * (1 - sa) * sa)); l = Math.max(0, Math.min(1, o.l > 0 ? l + (1 - l) * o.l / 100 : l * (1 + o.l / 100))); const r = hsl2rgb(hh, sa, l); d[i] = r[0]; d[i + 1] = r[1]; d[i + 2] = r[2]; } }) },
  { id: 'levels', name: 'Levels', ctl: [['lo', 'Shadows (black point)', 0, 250, 0], ['mid', 'Midtones (gamma ×100)', 10, 300, 100], ['hi', 'Highlights (white point)', 5, 255, 255], ['ex', 'Exposure', -100, 100, 0]],
    run: (s, o) => { const lo = Math.min(o.lo, o.hi - 1), t = lut(v => 255 * Math.pow(Math.max(0, Math.min(1, (v - lo) / (o.hi - lo))), 100 / o.mid) * Math.pow(2, o.ex / 50)); return px(s, d => { for (let i = 0; i < d.length; i += 4) { d[i] = t[d[i]]; d[i + 1] = t[d[i + 1]]; d[i + 2] = t[d[i + 2]]; } }); } },
  { id: 'auto', name: 'Auto tone', ctl: [],
    run: s => px(s, d => { const lo = [255, 255, 255], hi = [0, 0, 0], hs = [0, 1, 2].map(() => new Uint32Array(256)); let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 8) { n++; for (let c = 0; c < 3; c++) hs[c][d[i + c]]++; }
      for (let c = 0; c < 3; c++) { let a = 0; for (let v = 0; v < 256; v++) { a += hs[c][v]; if (a > n * .005) { lo[c] = v; break; } } a = 0; for (let v = 255; v >= 0; v--) { a += hs[c][v]; if (a > n * .005) { hi[c] = v; break; } } }
      const ts = [0, 1, 2].map(c => lut(v => (v - lo[c]) * 255 / Math.max(1, hi[c] - lo[c]))); for (let i = 0; i < d.length; i += 4) for (let c = 0; c < 3; c++) d[i + c] = ts[c][d[i + c]]; }) },
  { id: 'temp', name: 'Colour balance', ctl: [['t', 'Temperature (cool to warm)', -100, 100, 0], ['g', 'Tint (green to magenta)', -100, 100, 0]],
    run: (s, o) => px(s, d => { for (let i = 0; i < d.length; i += 4) { d[i] = clamp(d[i] + o.t * .6 + o.g * .3); d[i + 1] = clamp(d[i + 1] - o.g * .6); d[i + 2] = clamp(d[i + 2] - o.t * .6 + o.g * .3); } }) },
  { id: 'bw', name: 'Black and white', ctl: [['r', 'Reds', 0, 100, 30], ['g', 'Greens', 0, 100, 59], ['b', 'Blues', 0, 100, 11]],
    run: (s, o) => { const k = (o.r + o.g + o.b) || 1; return px(s, d => { for (let i = 0; i < d.length; i += 4) d[i] = d[i + 1] = d[i + 2] = clamp((d[i] * o.r + d[i + 1] * o.g + d[i + 2] * o.b) / k); }); } },
  { id: 'invert', name: 'Invert', ctl: [], run: s => px(s, d => { for (let i = 0; i < d.length; i += 4) { d[i] = 255 - d[i]; d[i + 1] = 255 - d[i + 1]; d[i + 2] = 255 - d[i + 2]; } }) },
  { id: 'post', name: 'Posterize', ctl: [['n', 'Levels', 2, 16, 4]], run: (s, o) => { const st = 255 / (o.n - 1), t = lut(v => Math.round(v / st) * st); return px(s, d => { for (let i = 0; i < d.length; i += 4) { d[i] = t[d[i]]; d[i + 1] = t[d[i + 1]]; d[i + 2] = t[d[i + 2]]; } }); } },
  { id: 'thr', name: 'Threshold', ctl: [['t', 'Level', 1, 254, 128]], run: (s, o) => px(s, d => { for (let i = 0; i < d.length; i += 4) d[i] = d[i + 1] = d[i + 2] = (d[i] * .3 + d[i + 1] * .59 + d[i + 2] * .11) >= o.t ? 255 : 0; }) },
  // Lightroom's Basic panel, tone curve, split toning and colour mixer. Each is an ordinary adjustment, so it also works as a live effect.
  { id: 'basic', name: 'Exposure and tone', ctl: [['ev', 'Exposure (tenths of a stop)', -30, 30, 0], ['hl', 'Highlights', -100, 100, 0], ['sh', 'Shadows', -100, 100, 0], ['wh', 'Whites', -100, 100, 0], ['bl', 'Blacks', -100, 100, 0]],
    run: (s, o) => { const k = Math.pow(2, o.ev / 10), w1 = 1 - o.wh / 400, b0 = -o.bl / 400, t = lut(v => { let x = v / 255 * k; x = (x - b0) / Math.max(.05, w1 - b0); const ws = Math.max(0, 1 - x * 2), wh = Math.max(0, x * 2 - 1); x += o.sh / 100 * .22 * ws * (1 - ws * .5) + o.hl / 100 * .22 * wh * (1 - wh * .5); return x * 255; });
      return px(s, d => { for (let i = 0; i < d.length; i += 4) { d[i] = t[d[i]]; d[i + 1] = t[d[i + 1]]; d[i + 2] = t[d[i + 2]]; } }); } },
  { id: 'curve', name: 'Tone curve', ctl: [['sh', 'Shadows', -100, 100, 0], ['dk', 'Darks', -100, 100, 0], ['lt', 'Lights', -100, 100, 0], ['hl', 'Highlights', -100, 100, 0]],
    run: (s, o) => { const xs = [0, .125, .375, .625, .875, 1], ys = [0, .125 + o.sh * .0011, .375 + o.dk * .0016, .625 + o.lt * .0016, .875 + o.hl * .0011, 1]; for (let i = 1; i < ys.length; i++) ys[i] = Math.max(ys[i], ys[i - 1]);
      const raw = new Float32Array(256); for (let v = 0; v < 256; v++) { const x = v / 255; let j = 0; while (j < xs.length - 2 && x > xs[j + 1]) j++; const f = (x - xs[j]) / (xs[j + 1] - xs[j]), e = f * f * (3 - 2 * f); raw[v] = (ys[j] + (ys[j + 1] - ys[j]) * (f * .5 + e * .5)) * 255; }
      const t = lut(v => { let a = 0, n = 0; for (let q = -6; q <= 6; q++) { const i = v + q; if (i >= 0 && i < 256) { a += raw[i]; n++; } } return a / n; });
      return px(s, d => { for (let i = 0; i < d.length; i += 4) { d[i] = t[d[i]]; d[i + 1] = t[d[i + 1]]; d[i + 2] = t[d[i + 2]]; } }); } },
  { id: 'split', name: 'Split toning', ctl: [['hh', 'Highlight hue', 0, 360, 40], ['hs', 'Highlight strength', 0, 100, 0], ['sh', 'Shadow hue', 0, 360, 215], ['ss', 'Shadow strength', 0, 100, 0], ['bal', 'Balance', -100, 100, 0]],
    run: (s, o) => { const H1 = hsl2rgb(o.hh / 360, 1, .5), S1 = hsl2rgb(o.sh / 360, 1, .5), mid = .5 - o.bal / 400;
      return px(s, d => { for (let i = 0; i < d.length; i += 4) { if (!d[i + 3]) continue; const L = (d[i] * .3 + d[i + 1] * .59 + d[i + 2] * .11) / 255, wH = Math.max(0, Math.min(1, (L - mid) / (1 - mid))) * o.hs / 100 * .45, wS = Math.max(0, Math.min(1, (mid - L) / mid)) * o.ss / 100 * .45;
        for (let c = 0; c < 3; c++) d[i + c] = clamp(d[i + c] + (H1[c] - 127.5) * wH + (S1[c] - 127.5) * wS); } }); } },
  { id: 'mixer', name: 'Colour mixer (HSL)', ctl: [['rs', 'Reds: saturation', -100, 100, 0], ['rl', 'Reds: lightness', -100, 100, 0], ['ys', 'Yellows: saturation', -100, 100, 0], ['yl', 'Yellows: lightness', -100, 100, 0], ['gs', 'Greens: saturation', -100, 100, 0], ['gl', 'Greens: lightness', -100, 100, 0],
      ['as', 'Aquas: saturation', -100, 100, 0], ['al', 'Aquas: lightness', -100, 100, 0], ['bs', 'Blues: saturation', -100, 100, 0], ['bl', 'Blues: lightness', -100, 100, 0], ['ms', 'Magentas: saturation', -100, 100, 0], ['ml', 'Magentas: lightness', -100, 100, 0]],
    run: (s, o) => { const S = ['rs', 'ys', 'gs', 'as', 'bs', 'ms'].map(k => o[k] / 100), Lt = ['rl', 'yl', 'gl', 'al', 'bl', 'ml'].map(k => o[k] / 100); if (!S.some(Boolean) && !Lt.some(Boolean)) return copyOf(s);
      return px(s, d => { for (let i = 0; i < d.length; i += 4) { if (!d[i + 3]) continue; let [hh, sa, l] = rgb2hsl(d[i], d[i + 1], d[i + 2]); if (sa < .02) continue; const b = hh * 6, j = Math.floor(b) % 6, f = b - Math.floor(b), j2 = (j + 1) % 6;
        const ds = S[j] * (1 - f) + S[j2] * f, dl = (Lt[j] * (1 - f) + Lt[j2] * f) * sa; sa = Math.max(0, Math.min(1, sa * (1 + ds))); l = Math.max(0, Math.min(1, l + dl * (dl > 0 ? 1 - l : l) * .9)); const r = hsl2rgb(hh, sa, l); d[i] = r[0]; d[i + 1] = r[1]; d[i + 2] = r[2]; } }); } },
  { id: 'sepia', name: 'Sepia', ctl: [['a', 'Amount', 0, 100, 80]], run: (s, o) => { const c = copyOf(s), g = c.getContext('2d'); g.clearRect(0, 0, c.width, c.height); g.filter = `sepia(${o.a}%)`; g.drawImage(s, 0, 0); return c; } },
];

/* ---------- filters ---------- */
const viaFilter = (s, f) => { const c = cv(s.width, s.height), g = c.getContext('2d'); g.filter = f; g.drawImage(s, 0, 0); return c; };
export const FILTERS = [
  { id: 'gblur', name: 'Gaussian blur', ctl: [['r', 'Radius (px)', 0, 60, 4]], run: (s, o) => viaFilter(s, `blur(${o.r}px)`) },
  { id: 'mblur', name: 'Motion blur', ctl: [['d', 'Distance (px)', 0, 80, 16], ['a', 'Angle', -90, 90, 0]],
    run: (s, o) => { const c = cv(s.width, s.height), g = c.getContext('2d'), n = Math.max(1, Math.round(o.d / 2)), r = o.a * Math.PI / 180; for (let i = -n; i <= n; i++) { g.globalAlpha = 1 / (i + n + 1); g.drawImage(s, Math.cos(r) * i, Math.sin(r) * i); } return c; } },
  { id: 'sharp', name: 'Sharpen (unsharp mask)', ctl: [['a', 'Amount %', 0, 300, 80], ['r', 'Radius (px)', 1, 10, 2]],
    run: (s, o) => { const b = viaFilter(s, `blur(${o.r}px)`).getContext('2d').getImageData(0, 0, s.width, s.height).data, k = o.a / 100; return px(s, d => { for (let i = 0; i < d.length; i += 4) for (let c = 0; c < 3; c++) d[i + c] = clamp(d[i + c] + (d[i + c] - b[i + c]) * k); }); } },
  { id: 'noise', name: 'Add noise', ctl: [['a', 'Amount', 0, 100, 18], ['m', 'Colour noise (0 or 1)', 0, 1, 0]],
    run: (s, o) => px(s, d => { const a = o.a * 1.6; for (let i = 0; i < d.length; i += 4) { const n = (Math.random() - .5) * a; d[i] = clamp(d[i] + (o.m ? (Math.random() - .5) * a : n)); d[i + 1] = clamp(d[i + 1] + (o.m ? (Math.random() - .5) * a : n)); d[i + 2] = clamp(d[i + 2] + (o.m ? (Math.random() - .5) * a : n)); } }) },
  { id: 'pix', name: 'Pixelate', ctl: [['s', 'Cell size (px)', 2, 80, 12]],
    run: (s, o) => { const w = Math.max(1, Math.round(s.width / o.s)), hh = Math.max(1, Math.round(s.height / o.s)), sm = cv(w, hh); sm.getContext('2d').drawImage(s, 0, 0, w, hh); const c = cv(s.width, s.height), g = c.getContext('2d'); g.imageSmoothingEnabled = false; g.drawImage(sm, 0, 0, s.width, s.height); return c; } },
  { id: 'shadow', name: 'Drop shadow', ctl: [['x', 'Offset X', -60, 60, 10], ['y', 'Offset Y', -60, 60, 12], ['b', 'Blur', 0, 60, 14], ['o', 'Opacity %', 0, 100, 55]],
    run: (s, o, col) => { const c = cv(s.width, s.height), g = c.getContext('2d'); g.shadowColor = hexA('#000000', o.o / 100); g.shadowOffsetX = o.x; g.shadowOffsetY = o.y; g.shadowBlur = o.b; g.drawImage(s, 0, 0); return c; } },
  { id: 'glow', name: 'Outer glow (paint colour)', ctl: [['b', 'Size', 1, 80, 18], ['o', 'Opacity %', 0, 100, 80]],
    run: (s, o, col) => { const c = cv(s.width, s.height), g = c.getContext('2d'); g.shadowColor = hexA(col, o.o / 100); g.shadowBlur = o.b; for (let i = 0; i < 2; i++) g.drawImage(s, 0, 0); g.shadowColor = 'transparent'; g.drawImage(s, 0, 0); return c; } },
  { id: 'stroke', name: 'Outline (paint colour)', ctl: [['w', 'Width (px)', 1, 40, 6]],
    run: (s, o, col) => { const c = cv(s.width, s.height), g = c.getContext('2d'), sil = cv(s.width, s.height), sg = sil.getContext('2d'); sg.drawImage(s, 0, 0); sg.globalCompositeOperation = 'source-in'; sg.fillStyle = col; sg.fillRect(0, 0, s.width, s.height);
      const n = Math.max(12, o.w * 3); for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; g.drawImage(sil, Math.cos(a) * o.w, Math.sin(a) * o.w); } g.drawImage(s, 0, 0); return c; } },
  { id: 'emboss', name: 'Emboss', ctl: [['a', 'Strength', 1, 10, 3]],
    run: (s, o) => { const w = s.width, src = s.getContext ? s.getContext('2d').getImageData(0, 0, w, s.height).data : null; return px(s, (d, ww, hh) => { for (let y = 1; y < hh - 1; y++) for (let x = 1; x < ww - 1; x++) { const i = (y * ww + x) * 4, j = ((y - 1) * ww + x - 1) * 4, k = ((y + 1) * ww + x + 1) * 4; for (let c = 0; c < 3; c++) d[i + c] = clamp(128 + (src[k + c] - src[j + c]) * o.a / 2); } }); } },
];
const hexA = (hx, a) => { const n = parseInt(hx.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; };

/* ---------- transform ---------- */
export function transformCanvas(s, o) { const c = cv(s.width, s.height), g = c.getContext('2d'); g.imageSmoothingQuality = 'high';
  g.translate(s.width / 2 + o.x, s.height / 2 + o.y); g.rotate(o.r * Math.PI / 180); g.scale(o.s / 100 * (o.fh ? -1 : 1), o.s / 100 * (o.fv ? -1 : 1)); g.drawImage(s, -s.width / 2, -s.height / 2); return c; }
export { copyOf };

/* ---------- content-aware fill: grow the surroundings into a hole, ring by ring, then add a little of their grain ---------- */
// hole: Uint8Array (1 = fill), the canvas size. Works inside the hole's box plus a margin so big pages stay quick.
export function patchFill(canvas, hole) {
  const W = canvas.width, H = canvas.height; let x0 = W, y0 = H, x1 = -1, y1 = -1;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (hole[y * W + x]) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 < 0) return 0; const m = 12; x0 = Math.max(0, x0 - m); y0 = Math.max(0, y0 - m); x1 = Math.min(W - 1, x1 + m); y1 = Math.min(H - 1, y1 + m);
  const w = x1 - x0 + 1, h = y1 - y0 + 1, g = canvas.getContext('2d', { willReadFrequently: true }), im = g.getImageData(x0, y0, w, h), d = im.data, known = new Uint8Array(w * h);
  let left = 0; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const k = y * w + x; known[k] = hole[(y + y0) * W + x + x0] ? 0 : 1; if (!known[k]) left++; }
  const total = left, grain = new Float32Array(w * h); let guard = 0;
  while (left && guard++ < 4000) { const ring = [];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const k = y * w + x; if (known[k]) continue; let r = 0, gg = 0, b = 0, a = 0, n = 0, vv = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { if (!dx && !dy) continue; const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue; const q = yy * w + xx; if (!known[q]) continue; const p = q * 4, wt = dx && dy ? .7 : 1; r += d[p] * wt; gg += d[p + 1] * wt; b += d[p + 2] * wt; a += d[p + 3] * wt; n += wt; vv += grain[q] * wt; }
      if (n) ring.push([k, r / n, gg / n, b / n, a / n, vv / n]); }
    if (!ring.length) break;
    ring.forEach(([k, r, gg, b, a, vv]) => { const p = k * 4; d[p] = r; d[p + 1] = gg; d[p + 2] = b; d[p + 3] = a; grain[k] = vv; known[k] = 2; left--; });
    ring.forEach(([k]) => { known[k] = 1; }); }
  // grain: copy the texture (difference from a local average) from just outside the hole, so the patch is not a smear
  const src = []; for (let y = 0; y < h; y += 2) for (let x = 0; x < w; x += 2) { const k = y * w + x; if (!hole[(y + y0) * W + x + x0]) src.push(k); }
  if (src.length > 16) for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const k = y * w + x; if (!hole[(y + y0) * W + x + x0]) continue; const s2 = src[(Math.random() * src.length) | 0], sx = s2 % w, sy = (s2 / w) | 0; if (sx < 1 || sy < 1 || sx >= w - 1 || sy >= h - 1) continue;
    const p = k * 4, q = s2 * 4; for (let c = 0; c < 3; c++) { const avg = (d[q - 4 + c] + d[q + 4 + c] + d[q - w * 4 + c] + d[q + w * 4 + c]) / 4; d[p + c] = clamp(d[p + c] + (d[q + c] - avg) * .8); } }
  g.putImageData(im, x0, y0); return total;
}

/* ---------- print preview: an approximate CMYK soft-proof. Screens show colours that ink on paper cannot, so the
   brightest blues, greens and oranges are pulled in, paper white and ink black are shown as they print, and (optionally)
   anything that had to change much is marked grey. It is a guide: the printer makes the real CMYK separation. ---------- */
const GAMUT = [.92, .86, .96, .78, .7, .66, .8, .7, .58, .62, .82, .88];          // the most saturated a colour can print, by 30° of hue
export function softProof(d, warn) { let out = 0;
  for (let i = 0; i < d.length; i += 4) { let [hh, sa, l] = rgb2hsl(d[i], d[i + 1], d[i + 2]); const b = hh * 12, j = Math.floor(b) % 12, f = b - Math.floor(b), lim = (GAMUT[j] * (1 - f) + GAMUT[(j + 1) % 12] * f) * (1 - Math.pow(Math.abs(l - .5) * 2, 3) * .5);
    let moved = 0; if (sa > lim) { moved = sa - lim; sa = lim + (sa - lim) * .25; } l = .07 + l * (.955 - .07); const r = hsl2rgb(hh, sa, l);
    if (warn && moved > .12) { out++; const gy = (r[0] + r[1] + r[2]) / 3; d[i] = d[i + 1] = d[i + 2] = gy * .6 + 70; } else { d[i] = r[0]; d[i + 1] = r[1]; d[i + 2] = r[2]; } }
  return out; }
