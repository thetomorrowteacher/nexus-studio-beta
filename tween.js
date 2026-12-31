// Nexus Studio — shape tweens (morphs) for Art animation. Pure functions, no DOM.
// tweenShapes(a, b, t, toPath) gives the vector shapes part-way (t from 0 to 1) between two key frames' shape lists.
// Shapes are matched by id, then by order. Same-kind shapes slide, resize, turn and change colour; different kinds (or
// paths) morph: both are turned into points, resampled to the same number along their outline, lined up so the morph
// does not twist, and blended point by point. A shape only in one key fades out or in.
export const EASE = {
  linear: t => t,
  in: t => t * t * t,
  out: t => 1 - Math.pow(1 - t, 3),
  inout: t => (t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
  bounce: t => { const n = 7.5625, d = 2.75; if (t < 1 / d) return n * t * t; if (t < 2 / d) return n * (t -= 1.5 / d) * t + .75; if (t < 2.5 / d) return n * (t -= 2.25 / d) * t + .9375; return n * (t -= 2.625 / d) * t + .984375; },
};
const NUM = ['x', 'y', 'w', 'h', 'dx', 'dy', 'rot', 'sc', 'op', 'sw', 'sw2', 'size'];
const COL = ['fill', 'fill2', 'stroke'];
const lerp = (a, b, t) => a + (b - a) * t;
const hexRgb = c => { const m = /^#?([0-9a-f]{6})$/i.exec(String(c || '')); if (!m) return null; const n = parseInt(m[1], 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; };
export function mixColor(a, b, t) { const A = hexRgb(a), B = hexRgb(b); if (!A || !B) return t < .5 ? a : b; return '#' + A.map((v, i) => Math.round(lerp(v, B[i], t)).toString(16).padStart(2, '0')).join(''); }
const clone = s => JSON.parse(JSON.stringify(s));

// Points of a closed outline, resampled to n evenly spaced points.
export function resample(p, n) { const pts = []; for (let i = 0; i < p.length; i += 2) pts.push([p[i], p[i + 1]]); if (pts.length < 2) return Array(n * 2).fill(pts[0] ? pts[0][0] : 0);
  const seg = [], m = pts.length; let total = 0; for (let i = 0; i < m; i++) { const a = pts[i], b = pts[(i + 1) % m], d = Math.hypot(b[0] - a[0], b[1] - a[1]); seg.push(d); total += d; }
  const out = []; let k = 0, acc = 0; for (let j = 0; j < n; j++) { const want = total * j / n; while (k < m - 1 && acc + seg[k] < want) { acc += seg[k]; k++; } const a = pts[k], b = pts[(k + 1) % m], f = seg[k] ? (want - acc) / seg[k] : 0; out.push(lerp(a[0], b[0], f), lerp(a[1], b[1], f)); } return out; }
const area = p => { let s = 0; const n = p.length / 2; for (let i = 0; i < n; i++) { const j = (i + 1) % n; s += p[i * 2] * p[j * 2 + 1] - p[j * 2] * p[i * 2 + 1]; } return s / 2; };
// Turn b to wind the same way as a and start at the point that keeps the morph from twisting.
export function align(a, b) { const n = a.length / 2; if (Math.sign(area(a)) !== Math.sign(area(b))) { const r = []; for (let i = n - 1; i >= 0; i--) r.push(b[i * 2], b[i * 2 + 1]); b = r; }
  let best = 0, bestD = Infinity; for (let o = 0; o < n; o++) { let d = 0; for (let i = 0; i < n; i += Math.max(1, n >> 5)) { const j = (i + o) % n; d += (a[i * 2] - b[j * 2]) ** 2 + (a[i * 2 + 1] - b[j * 2 + 1]) ** 2; } if (d < bestD) { bestD = d; best = o; } }
  const out = []; for (let i = 0; i < n; i++) { const j = (i + best) % n; out.push(b[j * 2], b[j * 2 + 1]); } return out; }

function morph(sa, sb, t, toPath) { const pa = toPath(clone(sa)), pb = toPath(clone(sb)); if (!pa || !pb) return t < .5 ? clone(sa) : clone(sb);
  const out = clone(t < .5 ? pa : pb), subs = [], k = Math.max(pa.subs.length, pb.subs.length);
  for (let i = 0; i < k; i++) { const A = pa.subs[i], B = pb.subs[i]; if (!A || !B) { if ((A && t < .5) || (B && t >= .5)) subs.push((A || B).slice()); continue; }
    const n = Math.min(160, Math.max(24, A.length / 2, B.length / 2)), ra = resample(A, n), rb = align(ra, resample(B, n)); subs.push(ra.map((v, j) => +lerp(v, rb[j], t).toFixed(1))); }
  out.subs = subs; out.smooth = !!(pa.smooth || pb.smooth); COL.forEach(c => { if (sa[c] || sb[c]) out[c] = mixColor(sa[c] || sb[c], sb[c] || sa[c], t); }); out.op = lerp(sa.op ?? 1, sb.op ?? 1, t); ['sw2'].forEach(c => { if (sa[c] != null || sb[c] != null) out[c] = lerp(sa[c] || 0, sb[c] || 0, t); });
  return out; }

export function lerpShape(sa, sb, t, toPath) {
  if (sa.t === sb.t && sa.t !== 'path') { const out = clone(t < .5 ? sa : sb); NUM.forEach(k => { if (sa[k] != null || sb[k] != null) { const d = k === 'sc' || k === 'op' ? 1 : 0; out[k] = +lerp(sa[k] ?? d, sb[k] ?? d, t).toFixed(3); } });
    COL.forEach(c => { if (sa[c] || sb[c]) out[c] = mixColor(sa[c] || sb[c], sb[c] || sa[c], t); }); return out; }
  if (sa.t === 'text' || sb.t === 'text' || sa.t === 'line' || sb.t === 'line') { const out = clone(t < .5 ? sa : sb); out.op = (out.op ?? 1) * Math.abs(1 - 2 * t); return out; }
  return morph(sa, sb, t, toPath); }

export function tweenShapes(a, b, t, toPath) { const A = a || [], B = b || [], usedB = new Set(), pairs = [];
  A.forEach(s => { const j = B.findIndex((x, i) => !usedB.has(i) && x.id && x.id === s.id); if (j >= 0) { usedB.add(j); pairs.push([s, B[j]]); } else pairs.push([s, null]); });
  pairs.forEach(p => { if (p[1]) return; const j = B.findIndex((x, i) => !usedB.has(i)); if (j >= 0) { usedB.add(j); p[1] = B[j]; } });
  const out = pairs.map(([s, o]) => { if (o) return lerpShape(s, o, t, toPath); const f = clone(s); f.op = (f.op ?? 1) * (1 - t); return f; });
  B.forEach((s, i) => { if (usedB.has(i)) return; const f = clone(s); f.op = (f.op ?? 1) * t; out.push(f); });
  return out.filter(s => (s.op ?? 1) > .01); }
