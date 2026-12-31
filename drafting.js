// Nexus Studio — Drafting Table: exact 2D technical drawing in millimetres, with DXF in and out (O-Craft 16).
// Tools: Line (chains until Esc), Rectangle, Circle, Arc (centre, start, end), Dimension, Note and Select. Points snap to the
// grid and to ends, middles and centres of what is already drawn. While drawing, type a length and press Enter ("40") or a
// step ("40,25" or "@40<30" for 40 mm at 30°) for exact sizes. Layers keep outlines, construction lines, dimensions and notes
// apart. A title block names the student, the date and the scale. Out: DXF (R12, opens in CAD and laser programs), SVG, or
// shapes on the Design page (so the Cut File Workshop and Make 3D can use them). In: DXF lines, circles, arcs, polylines, text.
// Saved on the project as project.draft = { name, ents: [...], grid, title }. Coordinates are millimetres, y pointing up.
import { h } from './ui.js';
import { askPrompt } from './commands.js';

export const LAYERS = [['outline', 'Outline', '#e9eff7', 'OUTLINE', 7], ['cons', 'Construction', '#5b93ff', 'CONSTRUCTION', 5], ['dims', 'Dimensions', '#ffb22e', 'DIMENSIONS', 2], ['notes', 'Notes', '#39ff88', 'NOTES', 3]];
const LAY = Object.fromEntries(LAYERS.map(l => [l[0], l])), TOOLS = [['select', 'Select', 'V'], ['line', 'Line', 'L'], ['rect', 'Rectangle', 'R'], ['circle', 'Circle', 'C'], ['arc', 'Arc', 'A'], ['dim', 'Dimension', 'D'], ['text', 'Note', 'T']];
const uid = () => Math.random().toString(36).slice(2, 8), r3 = v => Math.round(v * 1000) / 1000, D2 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const norm = a => { const t = Math.PI * 2; return ((a % t) + t) % t; };

// ---------- DXF out (R12 ASCII, understood by almost every CAD, laser and cutter program) ----------
export function toDXF(ents) { const o = ['0', 'SECTION', '2', 'HEADER', '9', '$INSUNITS', '70', '4', '0', 'ENDSEC', '0', 'SECTION', '2', 'TABLES', '0', 'TABLE', '2', 'LAYER', '70', String(LAYERS.length)];
  LAYERS.forEach(l => o.push('0', 'LAYER', '2', l[3], '70', '0', '62', String(l[4]), '6', l[0] === 'cons' ? 'DASHED' : 'CONTINUOUS')); o.push('0', 'ENDTAB', '0', 'ENDSEC', '0', 'SECTION', '2', 'ENTITIES');
  const L = e => LAY[e.L || 'outline'][3], line = (a, b, ly) => o.push('0', 'LINE', '8', ly, '10', r3(a[0]), '20', r3(a[1]), '30', '0', '11', r3(b[0]), '21', r3(b[1]), '31', '0'), text = (p, s, ht, ly, rot = 0) => o.push('0', 'TEXT', '8', ly, '10', r3(p[0]), '20', r3(p[1]), '30', '0', '40', r3(ht), '1', String(s).replace(/\n/g, ' '), '50', r3(rot));
  ents.forEach(e => { if (e.t === 'line') line(e.a, e.b, L(e)); else if (e.t === 'circle') o.push('0', 'CIRCLE', '8', L(e), '10', r3(e.c[0]), '20', r3(e.c[1]), '30', '0', '40', r3(e.r));
    else if (e.t === 'arc') o.push('0', 'ARC', '8', L(e), '10', r3(e.c[0]), '20', r3(e.c[1]), '30', '0', '40', r3(e.r), '50', r3(e.a0 * 180 / Math.PI), '51', r3(e.a1 * 180 / Math.PI));
    else if (e.t === 'text') text(e.p, e.s, e.h || 5, L(e));
    else if (e.t === 'dim') { const g = dimGeom(e); g.lines.forEach(([a, b]) => line(a, b, 'DIMENSIONS')); text(g.tp, g.label, g.th, 'DIMENSIONS', g.rot * 180 / Math.PI); } });
  o.push('0', 'ENDSEC', '0', 'EOF'); return o.join('\r\n') + '\r\n'; }
// ---------- DXF in: LINE, CIRCLE, ARC, LWPOLYLINE, POLYLINE/VERTEX, TEXT/MTEXT ----------
export function fromDXF(src) { const raw = String(src).split(/\r?\n/), pairs = []; for (let i = 0; i + 1 < raw.length; i += 2) pairs.push([+raw[i].trim(), raw[i + 1].trim()]);
  let i = pairs.findIndex((p, k) => p[0] === 2 && p[1] === 'ENTITIES' && pairs[k - 1] && pairs[k - 1][1] === 'SECTION'); if (i < 0) i = 0; const out = [], lay = n => { n = String(n || '').toUpperCase(); return n.includes('DIM') ? 'dims' : n.includes('CONS') ? 'cons' : n.includes('NOTE') || n.includes('TEXT') ? 'notes' : 'outline'; };
  let poly = null;
  while (++i < pairs.length) { const [c, v] = pairs[i]; if (c !== 0) continue; if (v === 'ENDSEC') break; const g = {}, multi = { 10: [], 20: [], 42: [] }; let j = i + 1;
    for (; j < pairs.length && pairs[j][0] !== 0; j++) { const [k, val] = pairs[j]; if (k in multi) multi[k].push(+val); g[k] = val; } const n = k => +g[k] || 0, L = lay(g[8]);
    if (v === 'LINE') out.push({ id: uid(), t: 'line', a: [n(10), n(20)], b: [n(11), n(21)], L });
    else if (v === 'CIRCLE') out.push({ id: uid(), t: 'circle', c: [n(10), n(20)], r: n(40), L });
    else if (v === 'ARC') out.push({ id: uid(), t: 'arc', c: [n(10), n(20)], r: n(40), a0: n(50) * Math.PI / 180, a1: n(51) * Math.PI / 180, L });
    else if (v === 'TEXT' || v === 'MTEXT') out.push({ id: uid(), t: 'text', p: [n(10), n(20)], s: String(g[1] || '').replace(/\\P/g, ' ').replace(/\{|\}|\\[A-Za-z][^;]*;/g, ''), h: n(40) || 5, L: 'notes' });
    else if (v === 'LWPOLYLINE') { const pts = multi[10].map((x, k) => [x, multi[20][k]]), closed = (n(70) & 1) === 1; for (let k = 1; k < pts.length + (closed ? 1 : 0); k++) out.push({ id: uid(), t: 'line', a: pts[k - 1], b: pts[k % pts.length], L }); }
    else if (v === 'POLYLINE') poly = { pts: [], closed: (n(70) & 1) === 1, L };
    else if (v === 'VERTEX' && poly) poly.pts.push([n(10), n(20)]);
    else if (v === 'SEQEND' && poly) { const p = poly.pts; for (let k = 1; k < p.length + (poly.closed ? 1 : 0); k++) out.push({ id: uid(), t: 'line', a: p[k - 1], b: p[k % p.length], L: poly.L }); poly = null; }
    i = j - 1; }
  return out; }
// dimension geometry: extension lines, the dimension line with ticks, and the label in mm
export function dimGeom(e) { const [a, b] = [e.a, e.b], dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L, nx = -uy, ny = ux, o = e.off ?? 10;
  const A = [a[0] + nx * o, a[1] + ny * o], B = [b[0] + nx * o, b[1] + ny * o], ext = Math.sign(o) * 2, tk = 1.6;
  const lines = [[a, [A[0] + nx * ext, A[1] + ny * ext]], [b, [B[0] + nx * ext, B[1] + ny * ext]], [A, B], [[A[0] - (ux + nx) * tk, A[1] - (uy + ny) * tk], [A[0] + (ux + nx) * tk, A[1] + (uy + ny) * tk]], [[B[0] - (ux + nx) * tk, B[1] - (uy + ny) * tk], [B[0] + (ux + nx) * tk, B[1] + (uy + ny) * tk]]];
  let rot = Math.atan2(uy, ux); if (rot > Math.PI / 2 || rot < -Math.PI / 2) rot += Math.PI; const th = 3.5, label = (Math.round(L * 10) / 10).toString();
  return { lines, label, th, rot, tp: [(A[0] + B[0]) / 2 + nx * 1.5 * Math.sign(o || 1), (A[1] + B[1]) / 2 + ny * 1.5 * Math.sign(o || 1)] }; }
export function extents(ents) { let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; const add = (x, y) => { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); };
  ents.forEach(e => { if (e.t === 'line' || e.t === 'dim') { add(...e.a); add(...e.b); } else if (e.t === 'circle' || e.t === 'arc') { add(e.c[0] - e.r, e.c[1] - e.r); add(e.c[0] + e.r, e.c[1] + e.r); } else if (e.t === 'text') { add(...e.p); add(e.p[0] + String(e.s).length * (e.h || 5) * .6, e.p[1] + (e.h || 5)); } });
  return x0 > x1 ? [0, 0, 100, 100] : [x0, y0, x1, y1]; }
// join touching lines into chains (closed when they come back to the start); arcs are sampled into the chain
export function chains(ents) { const segs = []; ents.forEach(e => { if (e.L && e.L !== 'outline') return; if (e.t === 'line') segs.push([e.a, e.b]); else if (e.t === 'arc') { let a1 = e.a1; if (a1 < e.a0) a1 += Math.PI * 2; const n = Math.max(6, Math.ceil((a1 - e.a0) / (Math.PI / 24))), pts = []; for (let k = 0; k <= n; k++) { const t = e.a0 + (a1 - e.a0) * k / n; pts.push([e.c[0] + e.r * Math.cos(t), e.c[1] + e.r * Math.sin(t)]); } for (let k = 1; k < pts.length; k++) segs.push([pts[k - 1], pts[k]]); } });
  const eq = (p, q) => D2(p, q) < .01, used = new Set(), out = [];
  segs.forEach((s, i) => { if (used.has(i)) return; used.add(i); const pts = [s[0], s[1]]; let grew = true;
    while (grew) { grew = false; for (let k = 0; k < segs.length; k++) { if (used.has(k)) continue; const [p, q] = segs[k], end = pts[pts.length - 1], st = pts[0];
      if (eq(p, end)) pts.push(q); else if (eq(q, end)) pts.push(p); else if (eq(q, st)) pts.unshift(p); else if (eq(p, st)) pts.unshift(q); else continue; used.add(k); grew = true; } }
    const closed = pts.length > 3 && eq(pts[0], pts[pts.length - 1]); if (closed) pts.pop(); out.push({ pts, closed }); }); return out; }

export function draftingTable(ctx) {
  const P = ctx.project.draft = Object.assign({ name: 'Drawing 1', ents: [], grid: 5, title: { by: '', scale: '1:1' } }, ctx.project.draft || {});
  let tool = 'line', layer = 'outline', view = { x: -20, y: -20, k: 3 }, sel = null, tmp = null, hover = null, typed = '', ortho = false;
  const undo = [], redo = [], snapshot = () => JSON.stringify(P.ents), push = () => { undo.push(snapshot()); if (undo.length > 80) undo.shift(); redo.length = 0; }, save = () => { ctx.project.draft = P; ctx.bus && ctx.bus.emit('changed'); };
  const cv = h('canvas', { class: 'df-cv', tabindex: 0, 'aria-label': 'Drawing sheet. Choose a tool, then click points. Type a length and press Enter for exact sizes. Esc stops. Scroll to zoom, drag with the right button to pan.' }), g = cv.getContext('2d');
  const W = () => cv.width, H = () => cv.height, toS = ([x, y]) => [(x - view.x) * view.k, H() - (y - view.y) * view.k], toW = (sx, sy) => [sx / view.k + view.x, (H() - sy) / view.k + view.y];
  const readout = h('div', { class: 'df-read', role: 'status' }), typedEl = h('output', { class: 'df-typed' });
  // ---------- snapping ----------
  function snapPts() { const s = []; P.ents.forEach(e => { if (e.t === 'line') s.push(['end', e.a], ['end', e.b], ['mid', [(e.a[0] + e.b[0]) / 2, (e.a[1] + e.b[1]) / 2]]); else if (e.t === 'circle') { s.push(['centre', e.c]); [0, 1, 2, 3].forEach(q => s.push(['quad', [e.c[0] + e.r * Math.cos(q * Math.PI / 2), e.c[1] + e.r * Math.sin(q * Math.PI / 2)]])); } else if (e.t === 'arc') s.push(['centre', e.c], ['end', [e.c[0] + e.r * Math.cos(e.a0), e.c[1] + e.r * Math.sin(e.a0)]], ['end', [e.c[0] + e.r * Math.cos(e.a1), e.c[1] + e.r * Math.sin(e.a1)]]); }); return s; }
  function snap(sx, sy) { const w = toW(sx, sy); let best = null, bd = 10; snapPts().forEach(([kind, p]) => { const s = toS(p), d = Math.hypot(s[0] - sx, s[1] - sy); if (d < bd) { bd = d; best = { p: p.slice(), kind }; } }); if (best) return best;
    let p = [Math.round(w[0] / P.grid) * P.grid, Math.round(w[1] / P.grid) * P.grid]; const from = tmp && tmp.pts && tmp.pts[tmp.pts.length - 1];
    if (ortho && from) { if (Math.abs(p[0] - from[0]) > Math.abs(p[1] - from[1])) p[1] = from[1]; else p[0] = from[0]; } return { p, kind: 'grid' }; }
  // ---------- drawing ----------
  function paintEnt(e, on) { const col = on ? '#22e3f2' : LAY[e.L || 'outline'][2]; g.strokeStyle = col; g.fillStyle = col; g.lineWidth = on ? 2.2 : (e.L === 'outline' || !e.L) ? 1.6 : 1; g.setLineDash(e.L === 'cons' ? [6, 4] : []);
    if (e.t === 'line') { const a = toS(e.a), b = toS(e.b); g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.stroke(); }
    else if (e.t === 'circle') { const c = toS(e.c); g.beginPath(); g.arc(c[0], c[1], e.r * view.k, 0, 7); g.stroke(); }
    else if (e.t === 'arc') { const c = toS(e.c); g.beginPath(); g.arc(c[0], c[1], e.r * view.k, -e.a0, -e.a1, true); g.stroke(); }
    else if (e.t === 'text') { const p = toS(e.p); g.font = Math.max(6, (e.h || 5) * view.k) + 'px sans-serif'; g.textBaseline = 'alphabetic'; g.fillText(e.s, p[0], p[1]); }
    else if (e.t === 'dim') { const d = dimGeom(e); g.setLineDash([]); d.lines.forEach(([a, b]) => { g.beginPath(); g.moveTo(...toS(a)); g.lineTo(...toS(b)); g.stroke(); }); const tp = toS(d.tp); g.save(); g.translate(...tp); g.rotate(-d.rot); g.font = Math.max(8, d.th * view.k) + 'px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'bottom'; g.fillText(d.label, 0, 0); g.restore(); }
    g.setLineDash([]); }
  function draw() { const r = cv.getBoundingClientRect(); if (r.width && (cv.width !== Math.round(r.width) || cv.height !== Math.round(r.height))) { cv.width = Math.round(r.width); cv.height = Math.round(r.height); }
    g.fillStyle = '#0d1522'; g.fillRect(0, 0, W(), H()); const step = P.grid * view.k >= 6 ? P.grid : P.grid * 5, [x0, y0] = toW(0, H()), [x1, y1] = toW(W(), 0);
    for (let x = Math.floor(x0 / step) * step; x <= x1; x += step) { const s = toS([x, 0])[0]; g.strokeStyle = Math.abs(x % (step * 10)) < 1e-6 ? 'rgba(120,160,220,.28)' : 'rgba(120,160,220,.1)'; g.beginPath(); g.moveTo(s, 0); g.lineTo(s, H()); g.stroke(); }
    for (let y = Math.floor(y0 / step) * step; y <= y1; y += step) { const s = toS([0, y])[1]; g.strokeStyle = Math.abs(y % (step * 10)) < 1e-6 ? 'rgba(120,160,220,.28)' : 'rgba(120,160,220,.1)'; g.beginPath(); g.moveTo(0, s); g.lineTo(W(), s); g.stroke(); }
    const o = toS([0, 0]); g.strokeStyle = 'rgba(255,61,240,.5)'; g.beginPath(); g.moveTo(o[0] - 8, o[1]); g.lineTo(o[0] + 8, o[1]); g.moveTo(o[0], o[1] - 8); g.lineTo(o[0], o[1] + 8); g.stroke();
    P.ents.forEach(e => paintEnt(e, sel === e.id));
    if (tmp && hover) { const pv = preview(hover.p); pv.forEach(e => paintEnt({ ...e, L: e.L || layer }, true)); }
    if (hover) { const s = toS(hover.p); g.strokeStyle = hover.kind === 'grid' ? 'rgba(255,255,255,.5)' : '#ff3df0'; g.lineWidth = 1.5; g.beginPath(); if (hover.kind === 'centre') g.arc(s[0], s[1], 6, 0, 7); else if (hover.kind === 'mid') { g.moveTo(s[0], s[1] - 7); g.lineTo(s[0] + 7, s[1] + 5); g.lineTo(s[0] - 7, s[1] + 5); g.closePath(); } else if (hover.kind === 'grid') { g.moveTo(s[0] - 5, s[1]); g.lineTo(s[0] + 5, s[1]); g.moveTo(s[0], s[1] - 5); g.lineTo(s[0], s[1] + 5); } else g.rect(s[0] - 5, s[1] - 5, 10, 10); g.stroke(); }
    titleBlock(); }
  function titleBlock() { const w = 200, hh = 46, x = W() - w - 10, y = H() - hh - 10; g.fillStyle = 'rgba(13,21,34,.9)'; g.fillRect(x, y, w, hh); g.strokeStyle = 'rgba(233,239,247,.6)'; g.lineWidth = 1; g.strokeRect(x, y, w, hh); g.beginPath(); g.moveTo(x, y + 22); g.lineTo(x + w, y + 22); g.moveTo(x + 120, y + 22); g.lineTo(x + 120, y + hh); g.stroke();
    g.fillStyle = '#e9eff7'; g.font = '600 12px sans-serif'; g.textBaseline = 'middle'; g.textAlign = 'left'; g.fillText(P.name.slice(0, 28), x + 6, y + 11); g.font = '10px sans-serif'; g.fillText((P.title.by || 'Drawn by …').slice(0, 20), x + 6, y + 34); g.fillText('Scale ' + P.title.scale + ' · mm', x + 124, y + 34); }
  function preview(p) { const a = tmp.pts[0], last = tmp.pts[tmp.pts.length - 1];
    if (tool === 'line') return [{ t: 'line', a: last, b: p }]; if (tool === 'rect') return rectLines(a, p); if (tool === 'circle') return [{ t: 'circle', c: a, r: D2(a, p) }];
    if (tool === 'arc') return tmp.pts.length === 1 ? [{ t: 'line', a, b: p, L: 'cons' }] : [{ t: 'arc', c: a, r: D2(a, tmp.pts[1]), a0: norm(Math.atan2(tmp.pts[1][1] - a[1], tmp.pts[1][0] - a[0])), a1: norm(Math.atan2(p[1] - a[1], p[0] - a[0])) }];
    if (tool === 'dim') return tmp.pts.length === 1 ? [{ t: 'line', a, b: p, L: 'dims' }] : [{ t: 'dim', a, b: tmp.pts[1], off: offOf(a, tmp.pts[1], p), L: 'dims' }]; return []; }
  const rectLines = (a, b) => [[a, [b[0], a[1]]], [[b[0], a[1]], b], [b, [a[0], b[1]]], [[a[0], b[1]], a]].map(([p, q]) => ({ t: 'line', a: p, b: q }));
  const offOf = (a, b, p) => { const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1; return ((p[0] - a[0]) * -dy + (p[1] - a[1]) * dx) / L; };
  const add = (...es) => { push(); es.forEach(e => P.ents.push({ id: uid(), L: e.L || layer, ...e })); save(); };
  async function place(p) {
    if (tool === 'select') { sel = pick(p); draw(); side(); return; }
    if (tool === 'text') { const s = await askPrompt(ctx, 'Note', { label: 'Words for the drawing', value: '' }); if (s) add({ t: 'text', p, s: String(s).slice(0, 120), h: 5, L: layer === 'outline' ? 'notes' : layer }); draw(); return; }
    if (!tmp) { tmp = { pts: [p] }; draw(); return; }
    const a = tmp.pts[0];
    if (tool === 'line') { if (D2(p, tmp.pts[tmp.pts.length - 1]) > 1e-6) add({ t: 'line', a: tmp.pts[tmp.pts.length - 1], b: p }); tmp.pts.push(p); if (D2(p, a) < 1e-6 && tmp.pts.length > 2) tmp = null; }
    else if (tool === 'rect') { add(...rectLines(a, p)); tmp = null; }
    else if (tool === 'circle') { const r = D2(a, p); if (r > 0) add({ t: 'circle', c: a, r }); tmp = null; }
    else if (tool === 'arc') { if (tmp.pts.length === 1) tmp.pts.push(p); else { const e = preview(p)[0]; add(e); tmp = null; } }
    else if (tool === 'dim') { if (tmp.pts.length === 1) tmp.pts.push(p); else { add({ t: 'dim', a, b: tmp.pts[1], off: offOf(a, tmp.pts[1], p), L: 'dims' }); tmp = null; } }
    draw(); }
  function pick(p) { let best = null, bd = 8 / view.k; P.ents.forEach(e => { let d = 1e9;
      if (e.t === 'line' || e.t === 'dim') { const [a, b] = [e.a, e.b], dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy || 1, t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L)); d = Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy); }
      else if (e.t === 'circle' || e.t === 'arc') d = Math.abs(D2(p, e.c) - e.r); else if (e.t === 'text') d = D2(p, e.p) < (e.h || 5) * 2 ? 0 : 1e9;
      if (d < bd) { bd = d; best = e.id; } }); return best; }
  // typed input: "40" = length along the rubber band, "40,25" = step, "@40<30" = length at an angle
  function applyTyped() { const s = typed.trim(); typed = ''; typedEl.textContent = ''; if (!s || !tmp) return; const last = tmp.pts[tmp.pts.length - 1]; let p = null, m;
    if ((m = /^@?(-?[\d.]+)\s*<\s*(-?[\d.]+)$/.exec(s))) { const L = +m[1], a = +m[2] * Math.PI / 180; p = [last[0] + L * Math.cos(a), last[1] + L * Math.sin(a)]; }
    else if ((m = /^@?(-?[\d.]+)\s*[, ]\s*(-?[\d.]+)$/.exec(s))) p = tool === 'rect' ? [last[0] + +m[1], last[1] + +m[2]] : [last[0] + +m[1], last[1] + +m[2]];
    else if ((m = /^(-?[\d.]+)$/.exec(s))) { const L = +m[1], hp = hover ? hover.p : [last[0] + 1, last[1]]; if (tool === 'circle' || (tool === 'arc' && tmp.pts.length === 1)) { const a = Math.atan2(hp[1] - last[1], hp[0] - last[0]); p = [last[0] + L * Math.cos(a), last[1] + L * Math.sin(a)]; } else { const dx = hp[0] - last[0], dy = hp[1] - last[1], l = Math.hypot(dx, dy) || 1; p = [last[0] + dx / l * L, last[1] + dy / l * L]; } }
    if (p) place([r3(p[0]), r3(p[1])]); }
  // ---------- events ----------
  let pan = null, mv = null;
  cv.addEventListener('contextmenu', e => e.preventDefault());
  cv.addEventListener('pointerdown', e => { cv.focus(); const r = cv.getBoundingClientRect(), sx = e.clientX - r.left, sy = e.clientY - r.top;
    if (e.button === 2 || e.button === 1) { pan = { sx, sy, x: view.x, y: view.y }; cv.setPointerCapture(e.pointerId); return; }
    const s = snap(sx, sy); if (tool === 'select') { const id = pick(s.p); sel = id; if (id) { push(); const en = P.ents.find(x => x.id === id); mv = { en, from: s.p, orig: JSON.parse(JSON.stringify(en)) }; cv.setPointerCapture(e.pointerId); } draw(); side(); return; }
    place(s.p); });
  cv.addEventListener('pointermove', e => { const r = cv.getBoundingClientRect(), sx = e.clientX - r.left, sy = e.clientY - r.top;
    if (pan) { view.x = pan.x - (sx - pan.sx) / view.k; view.y = pan.y + (sy - pan.sy) / view.k; draw(); return; } ortho = e.shiftKey; hover = snap(sx, sy);
    if (mv) { const dx = hover.p[0] - mv.from[0], dy = hover.p[1] - mv.from[1], o = mv.orig, en = mv.en, sh = q => [q[0] + dx, q[1] + dy]; ['a', 'b', 'c', 'p'].forEach(k => { if (o[k]) en[k] = sh(o[k]); }); }
    const last = tmp && tmp.pts[tmp.pts.length - 1]; readout.textContent = `x ${hover.p[0].toFixed(1)}  y ${hover.p[1].toFixed(1)} mm` + (last ? `  ·  length ${D2(last, hover.p).toFixed(1)}  angle ${(Math.atan2(hover.p[1] - last[1], hover.p[0] - last[0]) * 180 / Math.PI).toFixed(1)}°` : '') + (hover.kind !== 'grid' ? '  ·  snap: ' + hover.kind : ''); draw(); });
  cv.addEventListener('pointerup', () => { if (mv) { save(); mv = null; } pan = null; });
  cv.addEventListener('wheel', e => { e.preventDefault(); const r = cv.getBoundingClientRect(), sx = e.clientX - r.left, sy = e.clientY - r.top, w = toW(sx, sy), k = Math.max(.2, Math.min(60, view.k * (e.deltaY < 0 ? 1.15 : 1 / 1.15))); view.k = k; view.x = w[0] - sx / k; view.y = w[1] - (H() - sy) / k; draw(); }, { passive: false });
  cv.addEventListener('keydown', e => { const k = e.key; if (k !== 'Tab') e.stopPropagation();
    if (/^[\d.,@<\- ]$/.test(k) && tmp) { e.preventDefault(); typed += k; typedEl.textContent = typed; return; } if (k === 'Backspace' && typed) { e.preventDefault(); typed = typed.slice(0, -1); typedEl.textContent = typed; return; }
    if (k === 'Enter') { e.preventDefault(); if (typed) applyTyped(); else { tmp = null; draw(); } return; } if (k === 'Escape') { e.preventDefault(); e.stopPropagation(); tmp = null; typed = ''; typedEl.textContent = ''; draw(); return; }
    if ((k === 'Delete' || k === 'Backspace') && sel) { e.preventDefault(); push(); P.ents = P.ents.filter(x => x.id !== sel); sel = null; save(); draw(); side(); return; }
    if ((e.ctrlKey || e.metaKey) && k.toLowerCase() === 'z') { e.preventDefault(); e.stopPropagation(); (e.shiftKey ? doRedo : doUndo)(); return; }
    const t = TOOLS.find(q => q[2] === k.toUpperCase()); if (t && !e.ctrlKey && !e.metaKey) { e.preventDefault(); setTool(t[0]); } }, true);
  const doUndo = () => { if (!undo.length) return; redo.push(snapshot()); P.ents = JSON.parse(undo.pop()); sel = null; save(); draw(); side(); }, doRedo = () => { if (!redo.length) return; undo.push(snapshot()); P.ents = JSON.parse(redo.pop()); save(); draw(); side(); };
  function fit() { const [x0, y0, x1, y1] = extents(P.ents), m = 15; view.k = Math.max(.2, Math.min(60, Math.min((W() - 40) / (x1 - x0 + m * 2), (H() - 70) / (y1 - y0 + m * 2)))); view.x = x0 - m - (W() / view.k - (x1 - x0 + m * 2)) / 2; view.y = y0 - m - (H() / view.k - (y1 - y0 + m * 2)) / 2 + 10 / view.k; draw(); }
  // ---------- out ----------
  const download = (name, data, type) => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([data], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); };
  const fname = ext => (P.name || 'drawing').replace(/[^\w-]+/g, '-').toLowerCase() + '.' + ext;
  function toSVG() { const [x0, y0, x1, y1] = extents(P.ents), m = 5, Wm = x1 - x0 + m * 2, Hm = y1 - y0 + m * 2, f = v => (+v).toFixed(3), X = x => f(x - x0 + m), Y = y => f(y1 + m - y), parts = {};
    P.ents.forEach(e => { const L = e.L || 'outline', put = s => (parts[L] = parts[L] || []).push(s);
      if (e.t === 'line') put(`<line x1="${X(e.a[0])}" y1="${Y(e.a[1])}" x2="${X(e.b[0])}" y2="${Y(e.b[1])}"/>`); else if (e.t === 'circle') put(`<circle cx="${X(e.c[0])}" cy="${Y(e.c[1])}" r="${f(e.r)}"/>`);
      else if (e.t === 'arc') { const p0 = [e.c[0] + e.r * Math.cos(e.a0), e.c[1] + e.r * Math.sin(e.a0)], p1 = [e.c[0] + e.r * Math.cos(e.a1), e.c[1] + e.r * Math.sin(e.a1)], sw = norm(e.a1 - e.a0); put(`<path d="M${X(p0[0])} ${Y(p0[1])} A${f(e.r)} ${f(e.r)} 0 ${sw > Math.PI ? 1 : 0} 0 ${X(p1[0])} ${Y(p1[1])}"/>`); }
      else if (e.t === 'text') put(`<text x="${X(e.p[0])}" y="${Y(e.p[1])}" font-size="${f(e.h || 5)}" font-family="sans-serif" stroke="none" fill="currentColor">${String(e.s).replace(/[<&>]/g, c => ({ '<': '&lt;', '&': '&amp;', '>': '&gt;' })[c])}</text>`);
      else if (e.t === 'dim') { const d = dimGeom(e); d.lines.forEach(([a, b]) => put(`<line x1="${X(a[0])}" y1="${Y(a[1])}" x2="${X(b[0])}" y2="${Y(b[1])}"/>`)); put(`<text x="${X(d.tp[0])}" y="${Y(d.tp[1])}" font-size="${d.th}" text-anchor="middle" transform="rotate(${f(-d.rot * 180 / Math.PI)} ${X(d.tp[0])} ${Y(d.tp[1])})" stroke="none" fill="currentColor">${d.label}</text>`); } });
    const colors = { outline: '#000000', cons: '#5b93ff', dims: '#c77700', notes: '#1a7f3a' };
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${f(Wm)}mm" height="${f(Hm)}mm" viewBox="0 0 ${f(Wm)} ${f(Hm)}">\n` + Object.entries(parts).map(([L, a]) => `<g id="${L}" fill="none" stroke="${colors[L]}" color="${colors[L]}" stroke-width="0.25"${L === 'cons' ? ' stroke-dasharray="2 1"' : ''}>${a.join('')}</g>`).join('\n') + '\n</svg>'; }
  function toDesign() { if (!ctx.design || !ctx.design.pathItem) return ctx.toast('Open the Design studio once first.'); const outl = P.ents.filter(e => (e.L || 'outline') === 'outline'); if (!outl.length) return ctx.toast('Draw something on the Outline layer first.');
    const D = ctx.design.state, [x0, , , y1] = extents(outl), s = Math.min(4, (D.w * .8) / Math.max(1, extents(outl)[2] - x0)), X = x => (x - x0) * s + D.w * .1, Y = y => (y1 - y) * s + D.h * .1; let n = 0;
    chains(outl).forEach(c => { ctx.design.addItem(ctx.design.pathItem([{ c: c.closed, p: c.pts.map(([x, y]) => { const a = X(x), b = Y(y); return [a, b, a, b, a, b]; }) }], { stroke: '#e9eff7', sw: 3, fill: c.closed ? 'rgba(233,239,247,0.08)' : null, name: P.name })); n++; });
    outl.filter(e => e.t === 'circle').forEach(e => { ctx.design.addItem({ id: uid(), t: 'ellipse', x: X(e.c[0] - e.r), y: Y(e.c[1] + e.r), w: e.r * 2 * s, h: e.r * 2 * s, fill: null, stroke: '#e9eff7', sw: 3, name: P.name }); n++; });
    ctx.closeModal(); ctx.goStudio('design'); ctx.toast(n + ' shape' + (n === 1 ? '' : 's') + ' added to your Design page at ' + (Math.round(s * 100) / 100) + ' px per mm. Use Export → Make a cut file to cut them.'); }
  const fileIn = h('input', { type: 'file', accept: '.dxf', hidden: true, onchange: async e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; const ents = fromDXF(await f.text()); if (!ents.length) return ctx.toast('No lines, circles or arcs were found in that DXF.'); push(); P.ents.push(...ents); save(); fit(); side(); ctx.toast(ents.length + ' parts brought in from ' + f.name + '.'); } });
  // ---------- side panel ----------
  const toolBar = h('div', { class: 'df-tools', role: 'toolbar', 'aria-label': 'Drafting tools' }), layerBox = h('div', { class: 'df-layers', role: 'radiogroup', 'aria-label': 'Layer for new lines' }), selBox = h('div', { class: 'df-sel' });
  function setTool(t) { tool = t; tmp = null; typed = ''; typedEl.textContent = ''; side(); draw(); cv.focus(); }
  function side() { toolBar.replaceChildren(...TOOLS.map(([k, l, key]) => h('button', { type: 'button', class: 'tool mini' + (tool === k ? ' on' : ''), 'aria-pressed': String(tool === k), title: l + ' (' + key + ')', onclick: () => setTool(k) }, l)));
    layerBox.replaceChildren(...LAYERS.map(([k, l, c]) => h('button', { type: 'button', role: 'radio', 'aria-checked': String(layer === k), class: 'df-lay' + (layer === k ? ' on' : ''), onclick: () => { layer = k; side(); } }, h('i', { style: `background:${c}`, 'aria-hidden': 'true' }), l)));
    const e = P.ents.find(x => x.id === sel); selBox.replaceChildren(...(e ? [h('p', null, ({ line: 'Line', circle: 'Circle', arc: 'Arc', dim: 'Dimension', text: 'Note' })[e.t] + (e.t === 'line' ? ' · ' + D2(e.a, e.b).toFixed(2) + ' mm' : e.t === 'circle' || e.t === 'arc' ? ' · radius ' + e.r.toFixed(2) + ' mm' : '')),
      e.t === 'circle' || e.t === 'arc' ? h('label', { class: 'df-f' }, h('span', null, 'Radius mm'), h('input', { type: 'number', min: .1, step: .1, value: r3(e.r), onchange: ev => { push(); e.r = Math.max(.1, +ev.target.value || e.r); save(); draw(); side(); } })) : null,
      e.t === 'line' ? h('label', { class: 'df-f' }, h('span', null, 'Length mm'), h('input', { type: 'number', min: .1, step: .1, value: r3(D2(e.a, e.b)), onchange: ev => { const L = +ev.target.value; if (!(L > 0)) return; push(); const l0 = D2(e.a, e.b) || 1; e.b = [e.a[0] + (e.b[0] - e.a[0]) / l0 * L, e.a[1] + (e.b[1] - e.a[1]) / l0 * L]; save(); draw(); side(); } })) : null,
      h('label', { class: 'df-f' }, h('span', null, 'Layer'), h('select', { onchange: ev => { push(); e.L = ev.target.value; save(); draw(); } }, LAYERS.map(([k, l]) => h('option', { value: k, selected: (e.L || 'outline') === k }, l)))),
      h('button', { type: 'button', class: 'tool mini', onclick: () => { push(); P.ents = P.ents.filter(x => x.id !== sel); sel = null; save(); draw(); side(); } }, 'Delete')] : [h('p', { class: 'hint' }, tool === 'select' ? 'Click a line to change its size or layer. Drag to move it.' : 'Click to place points. Type a length and Enter for an exact size: 40, or 40,25 for a step, or @40<30 for 40 mm at 30°. Shift keeps lines straight.')])); }
  const nameIn = h('input', { type: 'text', value: P.name, 'aria-label': 'Drawing name', maxlength: 40, onchange: e => { P.name = e.target.value || 'Drawing'; save(); draw(); } }), byIn = h('input', { type: 'text', value: P.title.by, 'aria-label': 'Drawn by', maxlength: 30, placeholder: 'Drawn by', onchange: e => { P.title.by = e.target.value; save(); draw(); } });
  const gridSel = h('select', { 'aria-label': 'Grid step', onchange: e => { P.grid = +e.target.value; save(); draw(); } }, [1, 2, 5, 10].map(v => h('option', { value: v, selected: P.grid === v }, v + ' mm grid')));
  ctx.modal(h('div', { class: 'df-dlg' }, h('div', { class: 'df-head' }, h('h3', null, 'Drafting table'), nameIn, byIn, gridSel),
    h('div', { class: 'df-wrap' }, h('div', { class: 'df-main' }, toolBar, cv, h('div', { class: 'df-foot' }, readout, typedEl)),
      h('aside', { class: 'df-side' }, h('h4', null, 'Layer'), layerBox, h('h4', null, 'Selected'), selBox,
        h('div', { class: 'btns df-small' }, h('button', { type: 'button', onclick: doUndo }, 'Undo'), h('button', { type: 'button', onclick: doRedo }, 'Redo'), h('button', { type: 'button', onclick: fit }, 'Fit view')),
        h('h4', null, 'Files'), h('div', { class: 'btns df-small' }, fileIn, h('button', { type: 'button', onclick: () => fileIn.click() }, 'Open DXF…'), h('button', { type: 'button', onclick: () => { if (!P.ents.length) return ctx.toast('Draw something first.'); download(fname('dxf'), toDXF(P.ents), 'application/dxf'); ctx.toast('DXF saved in millimetres.'); } }, 'Save DXF'), h('button', { type: 'button', onclick: () => { if (!P.ents.length) return ctx.toast('Draw something first.'); download(fname('svg'), toSVG(), 'image/svg+xml'); } }, 'Save SVG')),
        h('button', { type: 'button', class: 'primary', title: 'Put the Outline layer on your Design page as shapes', onclick: toDesign }, 'Send to Design'),
        h('button', { type: 'button', class: 'danger', onclick: async () => { if (!P.ents.length) return; if (!await ctx.confirm('Clear the whole drawing? Undo can bring it back while this window is open.', { title: 'Clear drawing', ok: 'Clear' })) return; push(); P.ents = []; sel = null; save(); draw(); side(); } }, 'Clear drawing'))),
    h('div', { class: 'btns' }, h('button', { type: 'button', onclick: () => ctx.closeModal() }, 'Close'))));
  side(); if (window.ResizeObserver) { const ro = new ResizeObserver(() => { if (!cv.isConnected) { ro.disconnect(); return; } draw(); }); ro.observe(cv); }
  requestAnimationFrame(() => { if (P.ents.length) fit(); else { view.k = 3; view.x = -15; view.y = -15; draw(); } cv.focus(); });
  return { get state() { return P; }, toDXF: () => toDXF(P.ents), toSVG, fit, setTool, place, get view() { return view; } }; }
