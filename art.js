// Nexus Media Production Studio — Art Studio. One document, two ways to work (the Affinity "personas" idea): Paint with
// pressure-sensitive brushes, and Vector shapes that stay sharp at any size. Trace turns a painted drawing into vector shapes
// (outline tracing with Colours, Detail and Smoothing, the controls CorelDRAW's PowerTRACE gives). Frames turn drawings into animation.
import { h } from './ui.js';
import { camDialog, camPlan, shoot } from './artcam.js';
import { poseBuddy } from './mannequin.js';
import { d3Dialog, defaultSpec } from './art3d.js';
import { boneDialog } from './artbones.js';
import { tweenShapes, EASE } from './tween.js';
import { makeSeamless, repeatPreview, seamScore } from './seamless.js';
import { askConfirm, askPrompt, toolTail } from './commands.js';
import { BRUSHES, BLENDS, loadBrushes, saveBrush, stroke, preview, floating, ic } from './paint.js';
import { wandMask, maskToPolys, backdropMask, smartMask, applyAlpha, heal, ADJUST, FILTERS, transformCanvas, copyOf, patchFill, softProof } from './imagetools.js';

let W = 1280, H = 720;
const MAXSIDE = 4096, MAXAREA = 4096 * 4096;
// Page presets, Canva-style: [name, width, height, unit]. Print sizes become pixels at the chosen resolution.
export const PAGES = [
  ['Social', [['Instagram post', 1080, 1080, 'px'], ['Instagram portrait', 1080, 1350, 'px'], ['Story, Reel, TikTok', 1080, 1920, 'px'], ['YouTube thumbnail', 1280, 720, 'px'], ['LinkedIn post', 1200, 627, 'px'], ['X post', 1600, 900, 'px'], ['Facebook cover', 1640, 624, 'px']]],
  ['Screen and video', [['Widescreen 720p', 1280, 720, 'px'], ['Full HD 1080p', 1920, 1080, 'px'], ['Presentation 4:3', 1600, 1200, 'px'], ['Desktop wallpaper', 2560, 1440, 'px'], ['Phone screen', 1170, 2532, 'px'], ['Tablet', 2048, 1536, 'px']]],
  ['Print', [['A4', 210, 297, 'mm'], ['A5', 148, 210, 'mm'], ['A3', 297, 420, 'mm'], ['US Letter', 8.5, 11, 'in'], ['Tabloid', 11, 17, 'in'], ['Poster 18 × 24', 18, 24, 'in'], ['Postcard', 6, 4, 'in'], ['Business card', 3.5, 2, 'in']]],
  ['Art and games', [['Square canvas', 2048, 2048, 'px'], ['Comic page', 1988, 3057, 'px'], ['Concept art', 3000, 1688, 'px'], ['Game sprite', 512, 512, 'px'], ['Pixel art', 128, 128, 'px'], ['Icon', 256, 256, 'px']]]];
const toPx = (v, unit, dpi) => Math.round(unit === 'in' ? v * dpi : unit === 'mm' ? v / 25.4 * dpi : unit === 'cm' ? v / 2.54 * dpi : v);
const INK = ['#2a2024', '#ffffff', '#e5484d', '#ff7a3d', '#ffb22e', '#4fbf5a', '#19b8a6', '#2b8cff', '#6548d2', '#d65cd6', '#8a5a32', '#8d8086'];
const uid = () => Math.random().toString(36).slice(2, 9);
const hex = (r, g, b) => '#' + [r, g, b].map(v => Math.round(v).toString(16).padStart(2, '0')).join('');

/* ---------- trace: raster to vector ---------- */
export function traceImage(img, { colours = 4, detail = 5, smooth = 5 } = {}) {
  const k = Math.min(1, 360 / img.width), w = Math.max(2, Math.round(img.width * k)), hh = Math.max(2, Math.round(img.height * k));
  const c = document.createElement('canvas'); c.width = w; c.height = hh; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0, w, hh);
  const px = x.getImageData(0, 0, w, hh).data, n = w * hh, lab = new Int8Array(n).fill(-1), pts = [];
  for (let i = 0; i < n; i++) if (px[i * 4 + 3] > 96) pts.push(i);
  if (!pts.length) return { shapes: [], nodes: 0, colours: 0 };
  // choose the colours: k-means on the painted pixels
  let cen = Array.from({ length: colours }, (_, j) => { const p = pts[Math.floor((j + .5) * pts.length / colours)] * 4; return [px[p], px[p + 1], px[p + 2]]; });
  for (let it = 0; it < 8; it++) {
    const sum = cen.map(() => [0, 0, 0, 0]);
    for (let q = 0; q < pts.length; q += 1 + (pts.length > 60000 ? 2 : 0)) { const p = pts[q] * 4; let b = 0, bd = 1e9; cen.forEach((m, j) => { const d = (px[p] - m[0]) ** 2 + (px[p + 1] - m[1]) ** 2 + (px[p + 2] - m[2]) ** 2; if (d < bd) { bd = d; b = j; } }); const s = sum[b]; s[0] += px[p]; s[1] += px[p + 1]; s[2] += px[p + 2]; s[3]++; }
    cen = cen.map((m, j) => sum[j][3] ? [sum[j][0] / sum[j][3], sum[j][1] / sum[j][3], sum[j][2] / sum[j][3]] : m);
  }
  cen = cen.filter((m, j) => !cen.slice(0, j).some(o => (o[0] - m[0]) ** 2 + (o[1] - m[1]) ** 2 + (o[2] - m[2]) ** 2 < 500));       // merge near-identical colours
  pts.forEach(i => { const p = i * 4; let b = 0, bd = 1e9; cen.forEach((m, j) => { const d = (px[p] - m[0]) ** 2 + (px[p + 1] - m[1]) ** 2 + (px[p + 2] - m[2]) ** 2; if (d < bd) { bd = d; b = j; } }); lab[i] = b; });
  const tol = .35 + smooth * .16, minArea = 2 + (10 - detail) * 5, V = w + 1, shapes = []; let nodes = 0;
  const rdp = (p, a, b, out) => { let md = 0, mi = -1; const ax = p[a][0], ay = p[a][1], dx = p[b][0] - ax, dy = p[b][1] - ay, l = Math.hypot(dx, dy) || 1; for (let i = a + 1; i < b; i++) { const d = Math.abs((p[i][0] - ax) * dy - (p[i][1] - ay) * dx) / l; if (d > md) { md = d; mi = i; } } if (md > tol) { rdp(p, a, mi, out); out.push(p[mi]); rdp(p, mi, b, out); } };
  cen.forEach((m, j) => {
    const inside = (xx, yy) => xx >= 0 && yy >= 0 && xx < w && yy < hh && lab[yy * w + xx] === j, next = new Map(); let count = 0;
    const edge = (a, b) => { const l = next.get(a); if (l) l.push(b); else next.set(a, [b]); };
    for (let yy = 0; yy < hh; yy++) for (let xx = 0; xx < w; xx++) if (lab[yy * w + xx] === j) { count++; const a = yy * V + xx, b = a + 1, d = a + V, e = d + 1; if (!inside(xx, yy - 1)) edge(a, b); if (!inside(xx + 1, yy)) edge(b, e); if (!inside(xx, yy + 1)) edge(e, d); if (!inside(xx - 1, yy)) edge(d, a); }
    if (count < minArea) return; const subs = [];
    for (const [start] of next) { while (next.get(start) && next.get(start).length) { const loop = []; let at = start; do { loop.push([at % V, Math.floor(at / V)]); const l = next.get(at); if (!l || !l.length) break; at = l.pop(); } while (at !== start && loop.length < 200000);
      let area = 0; for (let i = 0; i < loop.length; i++) { const p = loop[i], q = loop[(i + 1) % loop.length]; area += p[0] * q[1] - q[0] * p[1]; } if (Math.abs(area) / 2 < minArea || loop.length < 4) continue;
      let far = 0, fd = 0; loop.forEach((p, i) => { const d = (p[0] - loop[0][0]) ** 2 + (p[1] - loop[0][1]) ** 2; if (d > fd) { fd = d; far = i; } });
      const out = [loop[0]]; rdp(loop, 0, far, out); out.push(loop[far]); const rest = loop.slice(far).concat([loop[0]]); rdp(rest, 0, rest.length - 1, out);
      if (out.length >= 3) { subs.push(out.flatMap(p => [Math.round(p[0] / k * 10) / 10, Math.round(p[1] / k * 10) / 10])); nodes += out.length; } } }
    if (subs.length) shapes.push({ id: uid(), t: 'path', subs, fill: hex(m[0], m[1], m[2]), smooth: smooth > 2, area: count });
  });
  shapes.sort((a, b) => b.area - a.area); shapes.forEach(s => delete s.area);
  return { shapes, nodes, colours: shapes.length };
}


export function initArt(ctx) {
  const { $, bus } = ctx;
  let A = null, mode = 'paint', tool = 'brush', color = INK[0], color2 = '#ffffff', size = 10, onion = true, mirror = false, open = false, sel = null, drag = null, undo = [], playing = 0, poly = null;
  let tolerance = 30, gradClear = false, msel = null, recent = [];
  const root = h('div', { id: 'art', class: 'studio', hidden: true, role: 'dialog', 'aria-label': 'Art Studio' }); document.body.append(root);
  const view = h('canvas', { class: 'ar-canvas', width: W, height: H, 'aria-label': 'Drawing' }), vg = view.getContext('2d');
  const sheet = document.createElement('canvas'); sheet.width = W; sheet.height = H; const shg = sheet.getContext('2d');   // the stroke being drawn
  const tmp = document.createElement('canvas'); tmp.width = W; tmp.height = H; const tg = tmp.getContext('2d');
  const flatC = document.createElement('canvas'); flatC.width = W; flatC.height = H; const fg = flatC.getContext('2d');
  const ghost = new Image(); let ghostFor = -1;

  /* ---------- brushes ---------- */
  const brushes = loadBrushes(), defs = Object.fromEntries(loadBrushesDefault().map(b => [b.id, b]));
  function loadBrushesDefault() { return BRUSHES.map(b => ({ kind: 'paint', comp: 'source-over', angle: 0, scatter: 0, jitter: 0, ...b })); }
  const byId = id => brushes.find(b => b.id === id);
  let paintBrush = byId('round'), eraseBrush = byId('hard-eraser');
  const RETOUCH = { smudge: 'smudge', blur: 'blur', sharpen: 'sharpen', dodge: 'dodge', burn: 'burn', clone: 'clone', heal: 'heal' };
  const BRUSHY = ['brush', 'eraser', 'smudge', 'blur', 'sharpen', 'dodge', 'burn', 'clone', 'heal'];
  const SELTOOLS = ['marquee', 'emarq', 'lasso', 'plasso', 'wand', 'qsel'];
  let cloneSrc = null, cloneOff = null, cloneAligned = true, wandAll = false, contiguous = true, plz = null, cropR = null, pcurve = +(localStorage.getItem('nexus.art.pcurve') || 1), bare = false;
  const B = () => tool === 'eraser' ? eraseBrush : RETOUCH[tool] ? byId(RETOUCH[tool]) : paintBrush;
  const useBrush = b => { if (b.kind === 'erase') { eraseBrush = b; tool = 'eraser'; } else if (b.kind === 'paint' || b.kind === 'wet' || b.kind === 'liquify') { paintBrush = b; tool = 'brush'; } else tool = b.kind; if (mode !== 'paint') { mode = 'paint'; sel = null; } bar(); };

  /* ---------- layers ---------- */
  let layers = [], li = 0;
  const blank = () => ({ frames: [{ id: uid(), png: null, shapes: [], layers: null }], cur: 0, fps: 8 });
  const F = () => A.frames[A.cur], L = () => layers[li];
  const mkLayer = (meta = {}) => { const c = document.createElement('canvas'); c.width = W; c.height = H; return { id: meta.id || uid(), name: meta.name || 'Layer ' + (layers.length + 1), op: meta.op ?? 1, vis: meta.vis ?? true, blend: meta.blend || 'source-over', lock: !!meta.lock, c, g: c.getContext('2d', { willReadFrequently: true }), dirty: false, fx: meta.fx ? JSON.parse(JSON.stringify(meta.fx)) : [], adj: meta.adj ? JSON.parse(JSON.stringify(meta.adj)) : null, mk: null, mg: null, med: false, d3: meta.d3 ? JSON.parse(JSON.stringify(meta.d3)) : null }; };
  /* ---------- non-destructive layers (Photoshop's masks, adjustment layers and live filters) ----------
     A mask hides parts of a layer without erasing them: the Brush shows, the Eraser hides. While "Paint on mask" is on, the
     layer's mask and pixels swap places, so every brush and selection tool works on the mask without knowing it.
     Live effects are adjustments or filters kept as settings on the layer, worked out again when the layer changes. */
  const pixC = l => l.med ? l.mk : l.c, maskC = l => l.med ? l.c : l.mk;
  const swapMask = l => { [l.c, l.mk] = [l.mk, l.c]; [l.g, l.mg] = [l.mg, l.g]; l.med = !l.med; };
  const mkMask = (l, fill = true) => { const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d', { willReadFrequently: true }); if (fill) { g.fillStyle = '#ffffff'; g.fillRect(0, 0, W, H); } if (l.med) swapMask(l); l.mk = c; l.mg = g; return l; };
  const FXDEFS = [...ADJUST, ...FILTERS], fxDef = id => FXDEFS.find(d => d.id === id);
  let gen = 0;
  function layerSrc(l, live) {
    const ed = live || l.c, P = l.med ? l.mk : ed, M = l.med ? ed : l.mk, fx = live ? [] : (l.fx || []).filter(f => f.on !== false && fxDef(f.id));
    if (!M && !fx.length) return P;
    const key = gen + '|' + W + 'x' + H + '|' + JSON.stringify(fx) + '|' + (M ? 1 : 0) + (l.med ? 1 : 0);
    if (!live && l._k === key && l._o) return l._o;
    let out = P; if (M) { out = document.createElement('canvas'); out.width = W; out.height = H; const g = out.getContext('2d'); g.drawImage(P, 0, 0); g.globalCompositeOperation = 'destination-in'; g.drawImage(M, 0, 0); }
    for (const f of fx) { try { out = fxDef(f.id).run(out, f.o, f.col || color); } catch (e) { /* a bad setting skips that effect */ } }
    if (!live) { l._k = key; l._o = out; } return out; }
  function adjOnto(c, l, live) { const d = fxDef(l.adj.id); if (!d) return; const M = l.med ? (live || l.c) : l.mk, now = Date.now();
    let out; if (drag && l._ao && now - (l._at || 0) < 90) out = l._ao; else { out = d.run(c.canvas, l.adj.o, color); if (M) { const g = out.getContext('2d'); g.globalCompositeOperation = 'destination-in'; g.drawImage(M, 0, 0); g.globalCompositeOperation = 'source-over'; } l._ao = out; l._at = now; }
    c.save(); c.globalAlpha = l.op; c.globalCompositeOperation = 'source-over'; c.drawImage(out, 0, 0); c.restore(); }
  function composeLayers(c, live) { layers.forEach((l, i) => { if (!l.vis) return; const lv = i === li ? live : null; if (l.adj) return adjOnto(c, l, lv);
      c.globalAlpha = l.op; c.globalCompositeOperation = l.blend; c.drawImage(layerSrc(l, lv), 0, 0); }); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over'; }
  function flatten(c = fg) { c.clearRect(0, 0, W, H); composeLayers(c, null); return c.canvas; }
  let pend = null;                                                    // a frame whose saved layers are still loading: do not save over them yet
  function saveFrame() { if (pend === F()) return; const f = F(); layers.forEach(l => { if (l.dirty || !l.png) { l.png = pixC(l).toDataURL('image/png'); const M = maskC(l); l.mpng = M ? M.toDataURL('image/png') : null; l.dirty = false; } });
    f.layers = layers.map(l => { const m = { id: l.id, name: l.name, op: l.op, vis: l.vis, blend: l.blend, lock: l.lock, png: l.png }; if (l.mpng) m.mpng = l.mpng; if (l.fx && l.fx.length) m.fx = JSON.parse(JSON.stringify(l.fx)); if (l.adj) m.adj = JSON.parse(JSON.stringify(l.adj)); if (l.d3) m.d3 = JSON.parse(JSON.stringify(l.d3)); return m; }); f.al = li; f.png = flatten().toDataURL('image/png'); }
  // Time-lapse (Procreate): every finished change adds a small picture of the page. Saved with the project (plus.data.artLapse,
  // so it goes through autosave, project files and the hosted cloud save) as small WebP/JPEG pictures, longest side 480 px.
  // Kept under LAPSE_MAX characters (about 2.5 MB) and 240 pictures: when either is reached every other picture is dropped,
  // keeping the first and the newest, so the whole story still plays.
  const LAPSE_MAX = 2.5e6, LAPSE_N = 240; let lapseBusy = false;
  const lapseStore = () => { const d = ctx.plus.data; if (!d.artLapse || !Array.isArray(d.artLapse.f)) d.artLapse = { v: 1, f: [] }; return d.artLapse; };
  const lapseList = () => { const a = ctx.plus.data.artLapse; return a && Array.isArray(a.f) ? a.f.filter(x => typeof x === 'string' && x.startsWith('data:image/')) : []; };
  const lapseSize = () => lapseList().reduce((n, x) => n + x.length, 0);
  function lapseAdd() { if (lapseBusy || !A) return; lapseBusy = true; requestAnimationFrame(() => { try { const k = Math.min(1, 480 / Math.max(W, H)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(W * k)); c.height = Math.max(1, Math.round(H * k)); const g = c.getContext('2d'), b = bgOf(); if (b) { g.fillStyle = b; g.fillRect(0, 0, c.width, c.height); } g.drawImage(flatten(), 0, 0, c.width, c.height);
    let url = c.toDataURL('image/webp', .55); if (!url.startsWith('data:image/webp')) url = c.toDataURL('image/jpeg', .6);
    const st = lapseStore(); st.f.push(url); let tot = st.f.reduce((n, x) => n + x.length, 0);
    while ((st.f.length > LAPSE_N || tot > LAPSE_MAX) && st.f.length > 2) { for (let i = st.f.length - 2; i > 0; i -= 2) st.f.splice(i, 1); tot = st.f.reduce((n, x) => n + x.length, 0); }
    } catch (e) { /* the picture is skipped; drawing goes on */ } lapseBusy = false; }); }
  const keep = () => { if (A && A.frames[A.cur] && A.frames[A.cur].tw) delete A.frames[A.cur].tw; gen++; L().dirty = true; saveFrame(); ctx.project.art = A; bus.emit('changed'); strip(); layerList(); lapseAdd(); };
  const keepNow = () => saveFrame();
  let redoS = [], redoWas = [];
  const cap = () => ({ cur: A.cur, fid: F().id, lid: L().id, med: L().med, img: L().g.getImageData(0, 0, W, H), shapes: JSON.stringify(F().shapes), msel: msel && JSON.stringify(msel) });
  const capAll = () => ({ cur: A.cur, fid: F().id, all: layers.map(l => ({ id: l.id, name: l.name, op: l.op, vis: l.vis, blend: l.blend, lock: l.lock, fx: l.fx, adj: l.adj, d3: l.d3, img: pixC(l).getContext('2d').getImageData(0, 0, W, H), mimg: maskC(l) ? maskC(l).getContext('2d').getImageData(0, 0, W, H) : null })), li, shapes: JSON.stringify(F().shapes) });
  const put = u => { gen++; if (u.all) { layers = u.all.map(m => { const l = mkLayer(m); l.g.putImageData(m.img, 0, 0); if (m.mimg) { mkMask(l, false); l.mg.putImageData(m.mimg, 0, 0); } l.dirty = true; return l; }); li = Math.min(u.li, layers.length - 1); }
    else { const i = layers.findIndex(l => l.id === u.lid); if (i >= 0) { const l = layers[i], g = u.med === undefined || !!u.med === !!l.med ? l.g : l.mg; if (g) g.putImageData(u.img, 0, 0); l.dirty = true; li = i; } msel = u.msel ? JSON.parse(u.msel) : null; }
    F().shapes = JSON.parse(u.shapes); sel = null; };
  // Frame steps (add, copy, move, delete) are undo entries too: a copy of the frame list. Frames keep their pixels as strings, so the copy is cheap.
  const cloneFrames = fr => fr.map(f => ({ ...f, shapes: JSON.parse(JSON.stringify(f.shapes || [])), layers: f.layers ? f.layers.map(m => ({ ...m })) : null }));
  const capFrames = () => { keepNow(); return { fr: cloneFrames(A.frames), cur: A.cur }; };
  const putFrames = u => { A.frames = cloneFrames(u.fr); show(u.cur); ctx.project.art = A; bus.emit('changed'); };
  const tellHist = () => ctx.history && ctx.history.changed('art');
  const push = u => { undo.push(u); if (undo.length > 24) undo.shift(); redoWas = redoS; redoS = []; tellHist(); };
  const snapFrames = () => push(capFrames());
  const snap = () => push(cap()), snapAll = () => push(capAll());
  // One step back or forward. A pixel step belongs to one frame: if that frame is not the one on screen, go to it first.
  function step(from, to) { let u; while ((u = from.pop())) {
      if (u.fr) { to.push(capFrames()); putFrames(u); bar(); break; }
      const i = u.fid ? A.frames.findIndex(f => f.id === u.fid) : u.cur; if (i < 0 || i >= A.frames.length) continue;
      if (i !== A.cur) { from.push(u); keepNow(); show(i); bar(); ctx.toast('Now on frame ' + (i + 1) + '. Press again to change it.'); break; }
      to.push(u.all ? capAll() : cap()); put(u); keep(); draw(); bar(); break; }
    tellHist(); }
  const doUndo = () => step(undo, redoS), doRedo = () => step(redoS, undo);
  ctx.history && ctx.history.register('art', { undo: doUndo, redo: doRedo, canUndo: () => undo.length > 0, canRedo: () => redoS.length > 0, ownKeys: true });

  /* zoom and pan the page: pinch or scroll to zoom, two fingers or Space-drag to move; two-finger tap undoes, three-finger tap redoes */
  let zoom = 1, panX = 0, panY = 0, gest = null, spaceDown = false, zoomBtn = null; const fing = new Map();
  const applyView = () => { setTimeout(() => status && status(), 0); const lim = (zoom - 1) / 2; panX = Math.max(-lim * view.offsetWidth, Math.min(lim * view.offsetWidth, panX)); panY = Math.max(-lim * view.offsetHeight, Math.min(lim * view.offsetHeight, panY)); view.style.transform = zoom === 1 ? '' : `translate(${panX}px,${panY}px) scale(${zoom})`; if (zoomBtn) { zoomBtn.textContent = Math.round(zoom * 100) + '%'; zoomBtn.disabled = zoom === 1; } };
  const home = () => { const r = view.getBoundingClientRect(); return [r.left + r.width / 2 - panX, r.top + r.height / 2 - panY]; };
  const zoomAt = (z, sx, sy) => { const [cx, cy] = home(); z = Math.max(1, Math.min(8, z)); panX = (sx - cx) - z / zoom * (sx - cx - panX); panY = (sy - cy) - z / zoom * (sy - cy - panY); zoom = z; applyView(); };
  const mid = () => { const a = [...fing.values()]; return [a.reduce((n, p) => n + p[0], 0) / a.length, a.reduce((n, p) => n + p[1], 0) / a.length]; }, spread = () => { const a = [...fing.values()]; return a.length > 1 ? Math.hypot(a[0][0] - a[1][0], a[0][1] - a[1][1]) || 1 : 1; };

  function show(i) {
    A.cur = Math.max(0, Math.min(A.frames.length - 1, i)); sel = null; msel = null; const f = F(); pend = null;
    const metas = f.layers && f.layers.length ? f.layers : [{ name: 'Layer 1', png: f.png }];
    gen++; layers = metas.map(m => { const l = mkLayer(m); l.png = m.png || null; l.mpng = m.mpng || null; if (l.mpng) mkMask(l, false); return l; }); li = Math.min(f.al || 0, layers.length - 1);
    let waiting = layers.filter(l => l.png).length + layers.filter(l => l.mpng).length; if (waiting) pend = f;
    const onto = (l, src, g) => { const im = new Image(); im.onload = () => { if (F() === f) { g().drawImage(im, 0, 0); gen++; draw(); layerList(); } if (--waiting === 0 && pend === f) pend = null; }; im.onerror = () => { if (--waiting === 0 && pend === f) pend = null; }; im.src = src; };
    layers.forEach(l => { if (l.png) onto(l, l.png, () => pixC(l).getContext('2d')); if (l.mpng) onto(l, l.mpng, () => maskC(l).getContext('2d')); });
    const prev = A.frames[A.cur - 1], gi = A.cur; ghostFor = -1; ghost.onload = null;   // a ghost still loading for another frame must not land on this one (undo right after adding frames)
    if (prev && prev.png) { ghost.onload = () => { if (A.cur !== gi || A.frames[gi - 1] !== prev) return; ghostFor = gi; draw(); }; ghost.src = prev.png; }
    draw(); strip(); layerList();
  }
  function load() { const a = ctx.project.art, fresh = !(a && Array.isArray(a.frames) && a.frames.length); A = fresh ? blank() : a; ctx.project.art = A; undo = []; redoS = []; tellHist(); setDims(); show(A.cur || 0); return fresh; }
  /* ---------- page size, background and guides ---------- */
  const bgOf = () => A.bg === undefined ? '#ffffff' : A.bg;                // null means see-through
  let guide = localStorage.getItem('nexus.art.guide') || 'none';
  function setDims() { W = A.w || 1280; H = A.h || 720; [view, sheet, tmp, flatC].forEach(c => { if (c.width !== W || c.height !== H) { c.width = W; c.height = H; } });
    view.style.aspectRatio = W + ' / ' + H; view.classList.toggle('px', W <= 320 && H <= 320); zoom = 1; panX = panY = 0; applyView(); }
  let checker = null;
  function paintBg(c, forScreen) { const bg = bgOf(); if (bg) { c.fillStyle = bg; c.fillRect(0, 0, W, H); return; } if (!forScreen) return;
    if (!checker) { const t = document.createElement('canvas'); t.width = t.height = 16; const x = t.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, 16, 16); x.fillStyle = '#d9dce6'; x.fillRect(0, 0, 8, 8); x.fillRect(8, 8, 8, 8); checker = c.createPattern(t, 'repeat'); }
    c.save(); const k = Math.max(1, Math.round(W / 640)); c.scale(k, k); c.fillStyle = checker; c.fillRect(0, 0, W / k + 16, H / k + 16); c.restore(); }
  function guides(c) { if (guide === 'none') return; const lw = Math.max(1, W / 900); c.save(); c.lineWidth = lw; c.strokeStyle = 'rgba(0,212,255,.75)'; c.setLineDash([lw * 6, lw * 4]); c.beginPath();
    const vl = x => { c.moveTo(x, 0); c.lineTo(x, H); }, hl = y => { c.moveTo(0, y); c.lineTo(W, y); };
    if (guide === 'thirds') { vl(W / 3); vl(W * 2 / 3); hl(H / 3); hl(H * 2 / 3); }
    else if (guide === 'centre') { vl(W / 2); hl(H / 2); }
    else if (guide === 'safe') { const m = Math.min(W, H) * .05, m2 = Math.min(W, H) * .1; c.rect(m, m, W - 2 * m, H - 2 * m); c.stroke(); c.beginPath(); c.strokeStyle = 'rgba(124,58,237,.8)'; c.rect(m2, m2, W - 2 * m2, H - 2 * m2); }
    else if (guide === 'grid') { const st = Math.min(W, H) / 8; for (let x = st; x < W; x += st) vl(x); for (let y = st; y < H; y += st) hl(y); }
    c.stroke(); c.restore(); }
  const mapShape = (s, k, ox, oy) => { const X = v => +(v * k + ox).toFixed(1), Y = v => +(v * k + oy).toFixed(1);
    if (s.t === 'path') s.subs = s.subs.map(p => p.map((v, i) => i % 2 ? Y(v) : X(v))); else { s.x = X(s.x); s.y = Y(s.y); if (s.w != null) s.w *= k; if (s.h != null) s.h *= k; }
    if (s.size) s.size *= k; if (s.sw) s.sw *= k; if (s.sw2) s.sw2 *= k; if (s.dx) s.dx *= k; if (s.dy) s.dy *= k; };
  async function resizeDoc(nw, nh, how, ax, ay, off) {
    keepNow(); const ow = W, oh = H, k = how === 'scale' ? Math.min(nw / ow, nh / oh) : 1, ox = off ? off[0] : (nw - ow * k) * ax, oy = off ? off[1] : (nh - oh * k) * ay;
    const redo = src => new Promise(r => { if (!src) return r(null); const im = new Image(); im.onload = () => { const c = document.createElement('canvas'); c.width = nw; c.height = nh; const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(im, ox, oy, ow * k, oh * k); r(c.toDataURL('image/png')); }; im.onerror = () => r(null); im.src = src; });
    ctx.toast('Changing the page size…');
    for (const f of A.frames) { if (!f.layers || !f.layers.length) f.layers = [{ id: uid(), name: 'Layer 1', op: 1, vis: true, blend: 'source-over', lock: false, png: f.png }];
      for (const m of f.layers) { m.png = await redo(m.png); if (m.mpng) m.mpng = await redo(m.mpng); } f.png = await redo(f.png); f.shapes.forEach(s => mapShape(s, k, ox, oy)); }
    A.w = nw; A.h = nh; setDims(); undo = []; redoS = []; show(A.cur); bar(); ctx.project.art = A; bus.emit('changed'); }
  function pageDialog(isNew) {
    let unit = 'px', dpi = 150, pw = W, ph = H, how = 'scale', ax = .5, ay = .5, bg = bgOf(), g2 = guide, cat = 0, picked = null;
    const err = h('p', { class: 'hint pg-err', role: 'alert' }), wIn = h('input', { type: 'number', min: 1, step: 'any', 'aria-label': 'Width' }), hIn = h('input', { type: 'number', min: 1, step: 'any', 'aria-label': 'Height' });
    const px = () => [toPx(+wIn.value, unit, dpi), toPx(+hIn.value, unit, dpi)], out = h('em', { class: 'pg-px' });
    const fromPx = v => unit === 'px' ? v : unit === 'in' ? +(v / dpi).toFixed(2) : unit === 'mm' ? +(v / dpi * 25.4).toFixed(1) : +(v / dpi * 2.54).toFixed(2);
    const sync = () => { const [a, b] = px(); out.textContent = a > 0 && b > 0 ? a + ' × ' + b + ' px' : ''; err.textContent = a > MAXSIDE || b > MAXSIDE || a * b > MAXAREA ? 'Too big for the browser. Keep each side under ' + MAXSIDE + ' px: lower the resolution or the size.' : ''; orient(); };
    const setPx = (a, b) => { wIn.value = fromPx(a); hIn.value = fromPx(b); sync(); };
    wIn.oninput = hIn.oninput = () => { picked = null; grid(); sync(); };
    const unitSel = h('select', { 'aria-label': 'Units', onchange: e => { const [a, b] = px(); unit = e.target.value; setPx(a, b); dpiL.hidden = unit === 'px'; } }, [['px', 'Pixels'], ['in', 'Inches'], ['mm', 'Millimetres'], ['cm', 'Centimetres']].map(([v, n]) => h('option', { value: v }, n)));
    const dpiL = h('label', { class: 'pg-f', hidden: true }, h('span', null, 'Resolution'), h('select', { 'aria-label': 'Resolution', onchange: e => { dpi = +e.target.value; sync(); } }, [[72, '72 dpi, screen'], [150, '150 dpi, home print'], [300, '300 dpi, pro print']].map(([v, n]) => h('option', { value: v, selected: v === dpi }, n))));
    const oBtns = h('span', { class: 'pg-orient', role: 'group', 'aria-label': 'Orientation' });
    function orient() { const [a, b] = px(); oBtns.replaceChildren(...[['portrait', 'Portrait', b > a], ['landscape', 'Landscape', a >= b]].map(([k, n, on]) => h('button', { class: 'fp-ib' + (on ? ' on' : ''), 'aria-pressed': String(on), title: n, 'aria-label': n, onclick: () => { const [x, y] = px(); if ((k === 'portrait') !== (y > x) && x !== y) { const t = wIn.value; wIn.value = hIn.value; hIn.value = t; sync(); } } }, h('i', { class: 'pg-o pg-o-' + k })))); }
    const tabs = h('div', { class: 'pg-cats', role: 'tablist', 'aria-label': 'Kinds of page' }), cards = h('div', { class: 'pg-grid' });
    function grid() { tabs.replaceChildren(...PAGES.map(([n], i) => h('button', { role: 'tab', class: i === cat ? 'on' : '', 'aria-selected': String(i === cat), onclick: () => { cat = i; grid(); } }, n)));
      cards.replaceChildren(...PAGES[cat][1].map(p => { const [n, a, b, u] = p, r = a / b, tw = r >= 1 ? 54 : Math.round(54 * r), th = r >= 1 ? Math.round(54 / r) : 54;
        return h('button', { class: 'pg-card' + (picked === p ? ' on' : ''), 'aria-pressed': String(picked === p), onclick: () => { picked = p; if (u !== 'px') { unit = u; unitSel.value = u; dpiL.hidden = false; wIn.value = a; hIn.value = b; } else { unit = 'px'; unitSel.value = 'px'; dpiL.hidden = true; wIn.value = a; hIn.value = b; } sync(); grid(); } },
          h('i', { class: 'pg-thumb', style: `width:${tw}px;height:${th}px` }), h('b', null, n), h('small', null, a + ' × ' + b + ' ' + u)); })); }
    const bgRow = h('span', { class: 'pg-bg', role: 'group', 'aria-label': 'Background' });
    const bgDraw = () => bgRow.replaceChildren(...[['#ffffff', 'White'], ['#000000', 'Black'], [null, 'See-through']].map(([v, n]) => h('button', { class: 'pg-sw' + (bg === v ? ' on' : '') + (v ? '' : ' clear'), style: v ? 'background:' + v : '', 'aria-pressed': String(bg === v), title: n, 'aria-label': n, onclick: () => { bg = v; bgDraw(); } })),
      h('label', { class: 'pg-sw pg-cus' + (bg && !['#ffffff', '#000000'].includes(bg) ? ' on' : ''), title: 'Any colour', style: bg && !['#ffffff', '#000000'].includes(bg) ? 'background:' + bg : '' }, h('input', { type: 'color', value: bg || '#ffffff', 'aria-label': 'Background colour', oninput: e => { bg = e.target.value; bgDraw(); } })));
    const anc = h('span', { class: 'pg-anchor', role: 'group', 'aria-label': 'Where the drawing sits on the new page' });
    const ancDraw = () => anc.replaceChildren(...[0, .5, 1].flatMap(y => [0, .5, 1].map(x => h('button', { class: x === ax && y === ay ? 'on' : '', 'aria-pressed': String(x === ax && y === ay), 'aria-label': (y === 0 ? 'Top' : y === 1 ? 'Bottom' : 'Middle') + ' ' + (x === 0 ? 'left' : x === 1 ? 'right' : 'centre'), onclick: () => { ax = x; ay = y; ancDraw(); } }))));
    const howRow = isNew ? null : h('div', { class: 'pg-how' }, h('span', { class: 'pg-lbl' }, 'Your drawing'),
      h('label', { class: 'st-check' }, h('input', { type: 'radio', name: 'pg-how', checked: true, onchange: () => { how = 'scale'; } }), 'Scale it to fit the new page'),
      h('label', { class: 'st-check' }, h('input', { type: 'radio', name: 'pg-how', onchange: () => { how = 'keep'; } }), 'Keep its size, crop or add space'), anc);
    const gSel = h('select', { 'aria-label': 'Layout guides', onchange: e => { g2 = e.target.value; } }, [['none', 'None'], ['thirds', 'Rule of thirds'], ['centre', 'Centre lines'], ['safe', 'Safe margins'], ['grid', 'Grid']].map(([v, n]) => h('option', { value: v, selected: v === g2 }, n)));
    const apply = async () => { const [a, b] = px(); if (!(a > 0 && b > 0) || err.textContent) return sync(); ctx.closeModal(); A.bg = bg; guide = g2; localStorage.setItem('nexus.art.guide', g2);
      if (a !== W || b !== H) { if (isNew) { A.w = a; A.h = b; setDims(); show(A.cur); bar(); ctx.project.art = A; bus.emit('changed'); } else await resizeDoc(a, b, how, ax, ay); } else { draw(); bar(); bus.emit('changed'); } };
    ctx.modal(h('div', { class: 'pg-dlg' }, h('h3', null, isNew ? 'New drawing: choose a page' : 'Page size and layout'), h('p', { class: 'hint' }, 'Pick a ready-made size or type your own. ' + (isNew ? 'You can change it later from the size button at the top.' : 'Every frame and layer changes with it.')),
      tabs, cards,
      h('div', { class: 'pg-custom' }, h('label', { class: 'pg-f' }, h('span', null, 'Width'), wIn), h('label', { class: 'pg-f' }, h('span', null, 'Height'), hIn), h('label', { class: 'pg-f' }, h('span', null, 'Units'), unitSel), dpiL, h('div', { class: 'pg-f' }, h('span', null, 'Orientation'), oBtns), out),
      err, h('div', { class: 'pg-row' }, h('div', { class: 'pg-f' }, h('span', null, 'Background'), bgRow), h('label', { class: 'pg-f' }, h('span', null, 'Layout guides'), gSel)), howRow,
      h('div', { class: 'btns' }, h('button', { class: 'primary', onclick: apply }, isNew ? 'Create' : 'Apply'), h('button', { onclick: () => ctx.closeModal() }, isNew ? 'Use 1280 × 720' : 'Cancel'))));
    grid(); setPx(W, H); bgDraw(); ancDraw();
  }
  bus.on('project-loaded', () => { if (open && ctx.project.art !== A) load(); });
  bus.on('shared-part', p => { if (p === 'art' && open) { load(); bar(); } });

  /* ---------- vector drawing ---------- */
  function path(c, s) { c.beginPath(); if (s.t === 'rect') c.rect(s.x, s.y, s.w, s.h); else if (s.t === 'text') { const b = bbox(s); c.rect(b[0], b[1], b[2], b[3]); } else if (s.t === 'ellipse') c.ellipse(s.x + s.w / 2, s.y + s.h / 2, Math.abs(s.w / 2), Math.abs(s.h / 2), 0, 0, 7); else if (s.t === 'line') { c.moveTo(s.x, s.y); c.lineTo(s.x + s.w, s.y + s.h); }
    else s.subs.forEach(p => { const n = p.length / 2; if (s.smooth && n > 3) { c.moveTo((p[0] + p[2]) / 2, (p[1] + p[3]) / 2); for (let i = 1; i <= n; i++) { const a = (i % n) * 2, b = ((i + 1) % n) * 2; c.quadraticCurveTo(p[a], p[a + 1], (p[a] + p[b]) / 2, (p[a + 1] + p[b + 1]) / 2); } } else { c.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]); } c.closePath(); }); }
  function bbox(s) { if (s.t === 'path') { let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; s.subs.forEach(p => { for (let i = 0; i < p.length; i += 2) { x0 = Math.min(x0, p[i]); x1 = Math.max(x1, p[i]); y0 = Math.min(y0, p[i + 1]); y1 = Math.max(y1, p[i + 1]); } }); return [x0, y0, x1 - x0, y1 - y0]; }
    if (s.t === 'line') return [Math.min(s.x, s.x + s.w), Math.min(s.y, s.y + s.h), Math.abs(s.w), Math.abs(s.h)];
    if (s.t === 'text') { vg.save(); vg.font = `800 ${s.size}px Geist, sans-serif`; const w = vg.measureText(s.text || ' ').width; vg.restore(); return [s.x, s.y, w, s.size * 1.15]; } return [s.x, s.y, s.w, s.h]; }
  function xf(c, s) { c.translate(s.dx || 0, s.dy || 0); if (s.rot || (s.sc && s.sc !== 1)) { const [x, y, w, hh] = bbox(s); c.translate(x + w / 2, y + hh / 2); c.rotate((s.rot || 0) * Math.PI / 180); c.scale(s.sc || 1, s.sc || 1); c.translate(-x - w / 2, -y - hh / 2); } }
  const paint = (c, s) => { if (!s.fill2) return s.fill; const [, y, , hh] = bbox(s), gr = c.createLinearGradient(0, y, 0, y + hh); gr.addColorStop(0, s.fill); gr.addColorStop(1, s.fill2); return gr; };
  function shapes(c, list) { list.forEach(s => { c.save(); xf(c, s); c.globalAlpha *= s.op ?? 1;
    if (s.t === 'text') { c.font = `800 ${s.size}px Geist, sans-serif`; c.textBaseline = 'top'; c.fillStyle = paint(c, s); c.fillText(s.text, s.x, s.y); if (s.stroke && s.sw2) { c.strokeStyle = s.stroke; c.lineWidth = s.sw2; c.strokeText(s.text, s.x, s.y); } }
    else { path(c, s); if (s.t === 'line') { c.strokeStyle = s.fill; c.lineWidth = s.sw || 6; c.lineCap = 'round'; c.stroke(); } else { if (s.fill) { c.fillStyle = paint(c, s); c.fill(s.rule || 'evenodd'); } if (s.stroke && s.sw2) { c.strokeStyle = s.stroke; c.lineWidth = s.sw2; c.lineJoin = 'round'; c.stroke(); } } }
    c.restore(); }); }
  // Bake a shape's move, turn and size into plain points, so its points can be edited or combined with another shape.
  function toPath(s) { if (s.t === 'line' || s.t === 'text') return null; let subs; if (s.t === 'rect') subs = [[s.x, s.y, s.x + s.w, s.y, s.x + s.w, s.y + s.h, s.x, s.y + s.h]]; else if (s.t === 'ellipse') { const p = []; for (let i = 0; i < 28; i++) { const a = i / 28 * Math.PI * 2; p.push(s.x + s.w / 2 + Math.cos(a) * s.w / 2, s.y + s.h / 2 + Math.sin(a) * s.h / 2); } subs = [p]; } else subs = s.subs.map(p => p.slice());
    const [x, y, w, hh] = bbox(s), cx = x + w / 2, cy = y + hh / 2, r = (s.rot || 0) * Math.PI / 180, k = s.sc || 1, co = Math.cos(r) * k, si = Math.sin(r) * k;
    subs.forEach(p => { for (let i = 0; i < p.length; i += 2) { const px = p[i] - cx, py = p[i + 1] - cy; p[i] = +(cx + px * co - py * si + (s.dx || 0)).toFixed(1); p[i + 1] = +(cy + px * si + py * co + (s.dy || 0)).toFixed(1); } });
    const smooth = s.t === 'ellipse' ? true : !!s.smooth; Object.keys(s).forEach(k2 => { if (['x', 'y', 'w', 'h', 'dx', 'dy', 'rot', 'sc'].includes(k2)) delete s[k2]; }); s.t = 'path'; s.subs = subs; s.smooth = smooth; return s; }
  function compose(c, f, rasterSrc, solid) { paintBg(c, false); if (solid && !bgOf()) { c.fillStyle = '#ffffff'; c.fillRect(0, 0, W, H); } if (rasterSrc) c.drawImage(rasterSrc, 0, 0); shapes(c, f.shapes); }

  /* ---------- pixel selection (marquee and lasso) ---------- */
  const selPath = () => { const p = new Path2D(); if (msel.inv) p.rect(-2, -2, W + 4, H + 4); msel.polys.forEach(q => { p.moveTo(q[0], q[1]); for (let i = 2; i < q.length; i += 2) p.lineTo(q[i], q[i + 1]); p.closePath(); }); return p; };
  const clipSel = g => { if (msel) g.clip(selPath(), 'evenodd'); };
  const commitOp = b => b.kind === 'erase' ? 'destination-out' : L().lock ? 'source-atop' : b.comp || 'source-over';
  function applySheet(g, b) { g.save(); clipSel(g); g.globalAlpha = b.opacity; g.globalCompositeOperation = commitOp(b); g.drawImage(sheet, 0, 0); g.restore(); }

  // While painting a mask, the hidden parts show a red tint (Photoshop's quick-mask colour), so you can see what is masked.
  let ovC = null; function maskOver(m) { if (!ovC || ovC.width !== W || ovC.height !== H) { ovC = document.createElement('canvas'); ovC.width = W; ovC.height = H; } const g = ovC.getContext('2d'); g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, W, H); g.fillStyle = 'rgba(229,72,77,.38)'; g.fillRect(0, 0, W, H); g.globalCompositeOperation = 'destination-out'; g.drawImage(m, 0, 0); g.globalCompositeOperation = 'source-over'; return ovC; }
  let proof = 0, proofOut = 0;                                          // print preview: 0 off, 1 on, 2 on with gamut warning
  function draw() {
    vg.clearRect(0, 0, W, H); paintBg(vg, true);
    if (onion && ghostFor === A.cur && A.frames[A.cur - 1] && !playing) { vg.globalAlpha = .22; vg.drawImage(ghost, 0, 0); shapes(vg, A.frames[A.cur - 1].shapes || []); vg.globalAlpha = 1; }
    let live = null; const lc = L();
    if (lc && drag && (drag.st && drag.sheet || drag.float || drag.grad)) { tg.clearRect(0, 0, W, H); tg.drawImage(lc.c, 0, 0);
      if (drag.st && drag.sheet) applySheet(tg, drag.b);
      if (drag.float) tg.drawImage(drag.float, drag.dx, drag.dy);
      if (drag.grad) fillGradient(tg, drag.o, drag.grad);
      live = tmp; }
    composeLayers(vg, live);
    if (lc && lc.med && !playing) { const ov = maskOver(live || lc.c); vg.drawImage(ov, 0, 0); }
    shapes(vg, F().shapes);
    if (proof && !drag) { const im = vg.getImageData(0, 0, W, H); proofOut = softProof(im.data, proof === 2); vg.putImageData(im, 0, 0); }
    if (drag && drag.temp) shapes(vg, [drag.temp]);
    if (poly) { vg.strokeStyle = color; vg.lineWidth = 3; vg.beginPath(); poly.forEach((p, i) => i ? vg.lineTo(p[0], p[1]) : vg.moveTo(p[0], p[1])); vg.stroke(); }
    const ants = p => { vg.save(); vg.lineWidth = 1.5; vg.setLineDash([7, 5]); vg.strokeStyle = '#000'; vg.stroke(p); vg.lineDashOffset = 6; vg.strokeStyle = '#fff'; vg.stroke(p); vg.restore(); };
    if (msel && !(drag && drag.float)) { const p = new Path2D(); msel.polys.forEach(q => { p.moveTo(q[0], q[1]); for (let i = 2; i < q.length; i += 2) p.lineTo(q[i], q[i + 1]); p.closePath(); }); ants(p); }
    if (drag && drag.marq) { const [x0, y0] = drag.o, [x1, y1] = drag.marq, p = new Path2D(); if (drag.ell) { const q = ellPoly(x0, y0, x1, y1); p.moveTo(q[0], q[1]); for (let i = 2; i < q.length; i += 2) p.lineTo(q[i], q[i + 1]); p.closePath(); } else p.rect(Math.min(x0, x1), Math.min(y0, y1), Math.abs(x1 - x0), Math.abs(y1 - y0)); ants(p); }
    if (plz) { const p = new Path2D(); plz.pts.forEach((q, i) => i ? p.lineTo(q[0], q[1]) : p.moveTo(q[0], q[1])); if (plz.hover) p.lineTo(plz.hover[0], plz.hover[1]); ants(p); }
    const cr = drag && drag.crop ? [Math.min(drag.o[0], drag.crop[0]), Math.min(drag.o[1], drag.crop[1]), Math.abs(drag.crop[0] - drag.o[0]), Math.abs(drag.crop[1] - drag.o[1])] : tool === 'crop' && mode === 'paint' ? cropR : null;
    if (cr) { vg.save(); vg.fillStyle = 'rgba(6,8,20,.55)'; vg.beginPath(); vg.rect(0, 0, W, H); vg.rect(cr[0], cr[1], cr[2], cr[3]); vg.fill('evenodd'); vg.strokeStyle = '#fff'; vg.lineWidth = Math.max(1.5, W / 700); vg.strokeRect(cr[0], cr[1], cr[2], cr[3]); vg.globalAlpha = .5; vg.beginPath(); [1, 2].forEach(k => { vg.moveTo(cr[0] + cr[2] * k / 3, cr[1]); vg.lineTo(cr[0] + cr[2] * k / 3, cr[1] + cr[3]); vg.moveTo(cr[0], cr[1] + cr[3] * k / 3); vg.lineTo(cr[0] + cr[2], cr[1] + cr[3] * k / 3); }); vg.stroke(); vg.restore(); }
    if (tool === 'clone' && mode === 'paint' && cloneSrc) { const [x, y] = drag && drag.st && cloneOff ? [drag.cur[0] + cloneOff[0], drag.cur[1] + cloneOff[1]] : cloneSrc, r = Math.max(6, B().size / 2); vg.save(); vg.lineWidth = Math.max(1.5, W / 700); vg.strokeStyle = '#fff'; vg.beginPath(); vg.arc(x, y, r, 0, 7); vg.moveTo(x - r * .5, y); vg.lineTo(x + r * .5, y); vg.moveTo(x, y - r * .5); vg.lineTo(x, y + r * .5); vg.stroke(); vg.strokeStyle = '#000'; vg.setLineDash([4, 4]); vg.stroke(); vg.restore(); }
    if (drag && drag.lasso) { const p = new Path2D(); drag.lasso.forEach((q, i) => i ? p.lineTo(q[0], q[1]) : p.moveTo(q[0], q[1])); ants(p); }
    if (drag && drag.grad) { vg.save(); vg.strokeStyle = '#fff'; vg.lineWidth = 3; vg.beginPath(); vg.moveTo(drag.o[0], drag.o[1]); vg.lineTo(drag.grad[0], drag.grad[1]); vg.stroke(); vg.strokeStyle = '#111'; vg.lineWidth = 1.2; vg.stroke(); vg.restore(); }
    guides(vg);
    if (sel) { vg.save(); xf(vg, sel); path(vg, sel); vg.setLineDash([10, 8]); vg.strokeStyle = '#2b8cff'; vg.lineWidth = 3 / (sel.sc || 1); vg.stroke(); vg.restore(); if (tool === 'node' && sel.t === 'path') { vg.fillStyle = '#fff'; vg.strokeStyle = '#2b8cff'; vg.lineWidth = 2; sel.subs.forEach(p => { for (let i = 0; i < p.length; i += 2) { vg.beginPath(); vg.rect(p[i] - 6, p[i + 1] - 6, 12, 12); vg.fill(); vg.stroke(); } }); } }
  }
  const at = e => { const r = view.getBoundingClientRect(); return [(e.clientX - r.left) * W / r.width, (e.clientY - r.top) * H / r.height]; };
  const pr = e => e.pointerType === 'pen' ? Math.max(.05, Math.pow(e.pressure || .5, pcurve)) : .85;
  const tilt = e => e.pointerType === 'pen' ? Math.min(1, Math.hypot(e.tiltX || 0, e.tiltY || 0) / 70) : 0, twist = e => e.pointerType === 'pen' && e.twist ? e.twist : null;
  let penSeen = false;                                                            // palm rejection: once a pen draws, a finger only pans and zooms
  const rgb = c => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
  function fillGradient(g, a, b) { g.save(); clipSel(g); const gr = g.createLinearGradient(a[0], a[1], b[0], b[1]); gr.addColorStop(0, color); gr.addColorStop(1, gradClear ? color + '00' : color2); g.fillStyle = gr; if (L().lock) g.globalCompositeOperation = 'source-atop'; g.fillRect(0, 0, W, H); g.restore(); }
  // ColorDrop (Procreate): drag the paint colour off its well and let go on the page; the area under the finger fills.
  function colorDrop(e) { if (e.button || mode !== 'paint') return; const x0 = e.clientX, y0 = e.clientY, id = e.pointerId; let ghost = null;
    const mv = ev => { if (ev.pointerId !== id) return; if (!ghost && Math.hypot(ev.clientX - x0, ev.clientY - y0) > 8) { ghost = h('div', { class: 'ar-drop-ghost', 'aria-hidden': 'true', style: 'background:' + color }); document.body.append(ghost); }
      if (ghost) { ev.preventDefault(); ghost.style.left = ev.clientX + 'px'; ghost.style.top = ev.clientY + 'px'; } };
    const end = ev => { if (ev.pointerId !== id) return; removeEventListener('pointermove', mv, true); removeEventListener('pointerup', end, true); removeEventListener('pointercancel', end, true); if (!ghost) return; ghost.remove();
      const eat = k => { k.preventDefault(); k.stopPropagation(); }; addEventListener('click', eat, { capture: true, once: true }); setTimeout(() => removeEventListener('click', eat, true), 300);
      if (ev.type === 'pointercancel') return; const el = document.elementFromPoint(ev.clientX, ev.clientY); if (!el || !stage.contains(el)) return;
      if (!L().vis || L().adj) return ctx.toast('Pick a visible paint layer to drop colour on.'); const p = at(ev); if (p[0] < 0 || p[1] < 0 || p[0] >= W || p[1] >= H) return; snap(); flood(p[0], p[1]); remember(color); keep(); draw(); };
    addEventListener('pointermove', mv, true); addEventListener('pointerup', end, true); addEventListener('pointercancel', end, true); }
  function flood(x, y) { x = Math.round(x); y = Math.round(y); if (x < 0 || y < 0 || x >= W || y >= H) return; const rg = L().g, im = rg.getImageData(0, 0, W, H), d = im.data, i0 = (y * W + x) * 4, t = [d[i0], d[i0 + 1], d[i0 + 2], d[i0 + 3]], n = [...rgb(color), 255];
    if (t.every((v, i) => Math.abs(v - n[i]) < 4)) return; const tol = tolerance * 4, ok = i => Math.abs(d[i] - t[0]) + Math.abs(d[i + 1] - t[1]) + Math.abs(d[i + 2] - t[2]) + Math.abs(d[i + 3] - t[3]) <= tol, st = [x, y], seen = new Uint8Array(W * H);
    while (st.length) { const yy = st.pop(); let xx = st.pop(), i = (yy * W + xx) * 4; while (xx >= 0 && !seen[yy * W + xx] && ok(i)) { xx--; i -= 4; } xx++; i += 4; let up = false, dn = false; while (xx < W && !seen[yy * W + xx] && ok(i)) { seen[yy * W + xx] = 1; d[i] = n[0]; d[i + 1] = n[1]; d[i + 2] = n[2]; d[i + 3] = 255; if (yy > 0) { const o = !seen[(yy - 1) * W + xx] && ok(i - W * 4); if (o && !up) st.push(xx, yy - 1); up = o; } if (yy < H - 1) { const o = !seen[(yy + 1) * W + xx] && ok(i + W * 4); if (o && !dn) st.push(xx, yy + 1); dn = o; } xx++; i += 4; } }
    tg.clearRect(0, 0, W, H); tg.putImageData(im, 0, 0); rg.save(); clipSel(rg); rg.clearRect(0, 0, W, H); rg.drawImage(tmp, 0, 0); rg.restore(); }
  const remember = c => { recent = [c, ...recent.filter(x => x !== c)].slice(0, 8); };
  const pickAt = p => { const d = vg.getImageData(Math.round(p[0]), Math.round(p[1]), 1, 1).data; color = hex(d[0], d[1], d[2]); remember(color); };
  const hit = p => { for (let i = F().shapes.length - 1; i >= 0; i--) { const s = F().shapes[i]; vg.save(); vg.setTransform(1, 0, 0, 1, 0, 0); xf(vg, s); path(vg, s); const ok = s.t === 'line' ? (vg.lineWidth = 18, vg.isPointInStroke(p[0], p[1])) : (vg.isPointInPath(p[0], p[1], s.rule || 'evenodd') || (!s.fill && (vg.lineWidth = Math.max(14, s.sw2 || 0), vg.isPointInStroke(p[0], p[1])))); vg.restore(); if (ok) return s; } return null; };

  /* ---------- the brush outline that follows the pointer ---------- */
  const cursor = h('div', { class: 'ar-cursor', hidden: true });
  const cursorSize = () => { const b = B(), r = view.getBoundingClientRect(); if (!cursor.hidden && b) { const d0 = parseFloat(cursor.style.width) || 0, d = Math.max(4, b.size * r.width / W); cursor.style.left = (parseFloat(cursor.style.left) + (d0 - d) / 2) + 'px'; cursor.style.top = (parseFloat(cursor.style.top) + (d0 - d) / 2) + 'px'; cursor.style.width = cursor.style.height = d + 'px'; } };
  const moveCursor = e => { const b = BRUSHY.includes(tool) && mode === 'paint' && !gest && !spaceDown ? B() : null; if (!b || e.pointerType === 'touch') { cursor.hidden = true; return; } const r = view.getBoundingClientRect(), sr = stage.getBoundingClientRect(), d = Math.max(4, b.size * r.width / W);
    cursor.hidden = false; cursor.style.width = cursor.style.height = d + 'px'; cursor.style.left = (e.clientX - sr.left - d / 2) + 'px'; cursor.style.top = (e.clientY - sr.top - d / 2) + 'px'; };

  view.addEventListener('pointerdown', e => {
    if (playing) return; try { view.setPointerCapture(e.pointerId); } catch (_) {}
    if (e.pointerType === 'touch') { fing.set(e.pointerId, [e.clientX, e.clientY]); if (fing.size > 1) { if (drag) { drag = null; const u = undo.pop(); if (u && u.cur === A.cur) put(u); redoS = redoWas; shg.clearRect(0, 0, W, H); draw(); } if (!gest) { const [cx, cy] = home(); gest = { t0: performance.now(), n: 0, moved: false, d0: spread(), z0: zoom, m0: mid(), px: panX, py: panY, cx, cy }; } gest.n = Math.max(gest.n, fing.size); return; } }
    if (gest) return;
    if (spaceDown || e.button === 1 || tool === 'hand') { e.preventDefault(); gest = { hand: e.pointerId, x: e.clientX, y: e.clientY, px: panX, py: panY }; return; }
    if (tool === 'zoom') { zoomAt(e.altKey ? zoom / 1.5 : zoom * 1.5, e.clientX, e.clientY); return; }
    const p = at(e);
    if (mode === 'paint') {
      if (e.pointerType === 'pen') penSeen = true;
      if (tool === 'clone' && e.altKey) { cloneSrc = p; cloneOff = null; ctx.toast('Source set. Now paint where you want the copy.'); return draw(); }
      if (tool === 'pick' || (e.altKey && BRUSHY.includes(tool))) { pickAt(p); return bar(); }
      const smode = e.shiftKey ? 'add' : e.altKey ? 'sub' : 'new';
      if (tool === 'crop') { drag = { o: p, crop: p }; return; }
      if (tool === 'emarq') { drag = { o: p, marq: p, ell: true, smode }; return; }
      if (tool === 'plasso') { if (!plz) plz = { pts: [p], smode }; else if (plz.pts.length > 2 && Math.hypot(p[0] - plz.pts[0][0], p[1] - plz.pts[0][1]) < 12 * W / view.getBoundingClientRect().width) closePlz(); else plz.pts.push(p); return draw(); }
      if (tool === 'wand') { setSel(wandMask((wandAll ? flatten() : L().c).getContext('2d').getImageData(0, 0, W, H), p[0], p[1], tolerance, contiguous), smode); return; }
      if (tool === 'qsel') { drag = { qsel: new Uint8Array(W * H), smode, last: null, src: (wandAll ? flatten() : L().c).getContext('2d').getImageData(0, 0, W, H) }; qgrow(p); return; }
      if (!L().vis) { ctx.toast('This layer is hidden. Show it in Layers to paint on it.'); return; }
      if (L().d3 && (BRUSHY.includes(tool) || tool === 'fill' || tool === 'gradient')) { if (layers.length >= MAXL) { ctx.toast('This is a 3D layer. Pick a paint layer, or use Edit 3D on it.'); return; } addLayer(); ctx.toast('Your paint went on a new layer above the 3D layer, so the 3D stays editable.', { ms: 5000 }); }
      if (tool === 'fill') { snap(); flood(p[0], p[1]); remember(color); keep(); return draw(); }
      if (tool === 'gradient') { snap(); drag = { o: p, grad: p }; return draw(); }
      if (tool === 'marquee') { drag = { o: p, marq: p, smode }; return; }
      if (tool === 'lasso') { drag = { lasso: [p], smode }; return; }
      if (tool === 'pmove') { snap(); const fl = document.createElement('canvas'); fl.width = W; fl.height = H; const flg = fl.getContext('2d'); flg.save(); clipSel(flg); flg.drawImage(L().c, 0, 0); flg.restore(); const g = L().g; g.save(); clipSel(g); g.clearRect(0, 0, W, H); g.restore(); drag = { float: fl, o: p, dx: 0, dy: 0 }; return draw(); }
      if (BRUSHY.includes(tool)) { if (e.pointerType === 'touch' && penSeen) return;
        let src = null; if (tool === 'clone') { if (!cloneSrc) { ctx.toast('First Alt-click (or long-press with two fingers off) the spot to copy from.'); return; } if (!cloneOff || !cloneAligned) cloneOff = [cloneSrc[0] - p[0], cloneSrc[1] - p[1]]; src = { c: copyOf(L().c), dx: cloneOff[0], dy: cloneOff[1] }; }
        snap(); const b = B(); shg.clearRect(0, 0, W, H); const cl = msel ? clipSel : null;
        const st = stroke(b, color, sheet, L().c, cl, src), st2 = mirror && !src ? stroke(b, color, sheet, L().c, cl) : null; drag = { st, st2, b, sheet: ['paint', 'erase', 'clone', 'heal'].includes(b.kind), first: p, cur: p, pe: e.pointerType, t: performance.now() }; if (b.kind === 'liquify' && b.warp !== 'push') { const d0 = drag; d0.hold = setInterval(() => { if (drag !== d0) return clearInterval(d0.hold); d0.st.again(); if (d0.st2) d0.st2.again(); draw(); }, 45); }
        st.to(p[0], p[1], pr(e), tilt(e), twist(e)); if (st2) st2.to(W - p[0], p[1], pr(e), tilt(e), twist(e)); if (b.kind === 'paint') remember(color); quickShape(); return draw(); }
      return;
    }
    if (tool === 'move') { sel = hit(p); bar(); if (sel) { snap(); drag = { move: sel, last: p }; } }
    else if (tool === 'node') { if (sel && sel.t !== 'line' && sel.t !== 'text' && (sel.t !== 'path' || sel.rot || sel.dx || sel.dy || (sel.sc && sel.sc !== 1))) { snap(); toPath(sel); } const near = () => { if (!sel || sel.t !== 'path') return null; for (const sub of sel.subs) for (let i = 0; i < sub.length; i += 2) if (Math.hypot(sub[i] - p[0], sub[i + 1] - p[1]) < 14) return { sub, i }; return null; };
      let n = near(); if (!n) { const s2 = hit(p); if (s2 && s2 !== sel) { sel = s2; if (sel.t !== 'path' || sel.rot || sel.dx || sel.dy || (sel.sc && sel.sc !== 1)) { snap(); if (!toPath(sel)) { ctx.toast('Lines and text have no points to edit.'); sel = null; } } bar(); return draw(); }
        if (sel && sel.t === 'path') { let best = null; sel.subs.forEach(sub => { const m = sub.length / 2; for (let k = 0; k < m; k++) { const a = k * 2, b2 = ((k + 1) % m) * 2, ax = sub[a], ay = sub[a + 1], bx = sub[b2], by = sub[b2 + 1], l2 = (bx - ax) ** 2 + (by - ay) ** 2 || 1, t = Math.max(0, Math.min(1, ((p[0] - ax) * (bx - ax) + (p[1] - ay) * (by - ay)) / l2)), d = Math.hypot(ax + t * (bx - ax) - p[0], ay + t * (by - ay) - p[1]); if (d < 12 && (!best || d < best.d)) best = { d, sub, at: a + 2 }; } }); if (best) { snap(); best.sub.splice(best.at, 0, p[0], p[1]); n = { sub: best.sub, i: best.at }; } } }
      if (n) { if (e.detail > 1 && n.sub.length > 6) { snap(); n.sub.splice(n.i, 2); keep(); } else { snap(); drag = { node: n }; } } else if (!hit(p)) { sel = null; bar(); } }
    else if (tool === 'text') { const fid = F().id; askPrompt(ctx, 'Add text', { label: 'What should the text say?', value: 'Hello', maxLength: 80 }).then(t => { if (!t || !t.trim() || F().id !== fid) return; snap(); const s2 = { id: uid(), t: 'text', x: p[0], y: p[1], text: t.slice(0, 80), size: Math.max(28, size * 4), fill: color }; F().shapes.push(s2); sel = s2; tool = 'move'; keep(); draw(); bar(); }); }
    else if (tool === 'poly') { if (!poly) { snap(); poly = [p]; } else poly.push(p); }
    else { snap(); drag = { temp: { id: uid(), t: tool, x: p[0], y: p[1], w: 0, h: 0, fill: color, sw: Math.max(3, size) }, o: p }; }
    draw();
  });
  view.addEventListener('pointermove', e => {
    moveCursor(e);
    if (gest && gest.hand != null) { if (e.pointerId === gest.hand) { panX = gest.px + e.clientX - gest.x; panY = gest.py + e.clientY - gest.y; applyView(); } return; }
    if (gest) { if (!fing.has(e.pointerId)) return; fing.set(e.pointerId, [e.clientX, e.clientY]); if (fing.size < 2) return; const m = mid(), k = spread() / gest.d0; if (Math.hypot(m[0] - gest.m0[0], m[1] - gest.m0[1]) > 10 || Math.abs(k - 1) > .08) gest.moved = true; if (gest.moved) { const z = Math.max(1, Math.min(8, gest.z0 * k)); panX = (m[0] - gest.cx) - z / gest.z0 * (gest.m0[0] - gest.cx - gest.px); panY = (m[1] - gest.cy) - z / gest.z0 * (gest.m0[1] - gest.cy - gest.py); zoom = z; applyView(); } return; }
    if (!drag) return; const ps = drag.st && e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
    ps.forEach(ev => { const p = at(ev);
      if (drag.st) { if (drag.line) return; if (Math.hypot(p[0] - drag.cur[0], p[1] - drag.cur[1]) > 2) { drag.cur = p; drag.t = performance.now(); quickShape(); } drag.st.to(p[0], p[1], pr(ev), tilt(ev), twist(ev)); if (drag.st2) drag.st2.to(W - p[0], p[1], pr(ev), tilt(ev), twist(ev)); }
      else if (drag.crop) drag.crop = p; else if (drag.qsel) qgrow(p);
      else if (drag.float) { drag.dx = p[0] - drag.o[0]; drag.dy = p[1] - drag.o[1]; }
      else if (drag.grad) { drag.grad = ev.shiftKey ? (Math.abs(p[0] - drag.o[0]) > Math.abs(p[1] - drag.o[1]) ? [p[0], drag.o[1]] : [drag.o[0], p[1]]) : p; }
      else if (drag.marq) drag.marq = p; else if (drag.lasso) { const q = drag.lasso[drag.lasso.length - 1]; if (Math.hypot(p[0] - q[0], p[1] - q[1]) > 3) drag.lasso.push(p); }
      else if (drag.node) { drag.node.sub[drag.node.i] = +p[0].toFixed(1); drag.node.sub[drag.node.i + 1] = +p[1].toFixed(1); } else if (drag.move) { drag.move.dx = (drag.move.dx || 0) + p[0] - drag.last[0]; drag.move.dy = (drag.move.dy || 0) + p[1] - drag.last[1]; drag.last = p; } else if (drag.temp) { const s = drag.temp; if (s.t === 'line') { s.w = p[0] - drag.o[0]; s.h = p[1] - drag.o[1]; } else { s.x = Math.min(p[0], drag.o[0]); s.y = Math.min(p[1], drag.o[1]); s.w = Math.abs(p[0] - drag.o[0]); s.h = Math.abs(p[1] - drag.o[1]); } } }); drawSoon(); });
  let rafD = 0; const drawSoon = () => { if (!rafD) rafD = requestAnimationFrame(() => { rafD = 0; draw(); }); };
  view.addEventListener('pointermove', e => { if (plz && !gest) { plz.hover = at(e); draw(); } });
  view.addEventListener('pointerleave', () => { cursor.hidden = true; });
  const up = e => { if (e && e.pointerType === 'touch') fing.delete(e.pointerId); if (drag && drag.hold) clearInterval(drag.hold);
    if (gest) { if (gest.hand != null) { if (!e || e.pointerId === gest.hand) gest = null; return; } if (fing.size) return; const g = gest; gest = null; if (!g.moved && performance.now() - g.t0 < 400) { if (g.n === 2) { doUndo(); ctx.toast('Undone'); } else if (g.n === 3) { doRedo(); ctx.toast('Redone'); } else if (g.n > 3) toggleBare(); } return; }
    const d = drag; drag = null; if (!d) return;
    if (d.st) { clearTimeout(qsT); if (d.b.kind === 'heal') { heal(L().c, sheet); shg.clearRect(0, 0, W, H); } else if (d.sheet) { applySheet(L().g, d.b); shg.clearRect(0, 0, W, H); } keep(); return draw(); }
    if (d.crop) { const [x0, y0] = d.o, [x1, y1] = d.crop; cropR = Math.abs(x1 - x0) > 4 && Math.abs(y1 - y0) > 4 ? [Math.min(x0, x1), Math.min(y0, y1), Math.abs(x1 - x0), Math.abs(y1 - y0)].map(Math.round) : null; bar(); return draw(); }
    if (d.qsel) { setSel(d.qsel, d.smode); return; }
    if (d.float) { const g = L().g; g.drawImage(d.float, d.dx, d.dy); if (msel) msel.polys = msel.polys.map(q => q.map((v, i) => +(v + (i % 2 ? d.dy : d.dx)).toFixed(1))); keep(); return draw(); }
    if (d.grad) { if (Math.hypot(d.grad[0] - d.o[0], d.grad[1] - d.o[1]) > 3) { fillGradient(L().g, d.o, d.grad); keep(); } else undo.pop(); return draw(); }
    if (d.marq) { const [x0, y0] = d.o, [x1, y1] = d.marq; if (Math.abs(x1 - x0) > 3 && Math.abs(y1 - y0) > 3) setPolySel([d.ell ? ellPoly(x0, y0, x1, y1) : [x0, y0, x1, y0, x1, y1, x0, y1]], d.smode); else if (d.smode === 'new') { msel = null; bar(); draw(); } return; }
    if (d.lasso) { if (d.lasso.length > 3) setPolySel([d.lasso.flat().map(v => +v.toFixed(1))], d.smode); else if (d.smode === 'new') { msel = null; bar(); draw(); } return; }
    if (d.temp) { if (Math.abs(d.temp.w) + Math.abs(d.temp.h) > 6) { F().shapes.push(d.temp); sel = d.temp; tool = 'move'; bar(); } else undo.pop(); } keep(); draw(); };
  view.addEventListener('pointerup', up); view.addEventListener('pointercancel', up);
  window.addEventListener('keyup', e => { if (e.key === ' ' && spaceDown) { spaceDown = false; view.style.cursor = ''; } });
  view.addEventListener('wheel', e => { if (playing) return; e.preventDefault(); zoomAt(zoom * Math.exp(-e.deltaY * (e.ctrlKey ? .01 : .0015)), e.clientX, e.clientY); }, { passive: false });
  view.addEventListener('dblclick', () => { if (plz) { closePlz(); return; } if (mode === 'paint') return; if (poly && poly.length > 2) { const s = { id: uid(), t: 'path', subs: [poly.flat()], fill: color }; F().shapes.push(s); sel = s; } poly = null; keep(); draw(); bar(); });

  /* ---------- selection and layer commands ---------- */
  const selectAll = () => { msel = { polys: [[0, 0, W, 0, W, H, 0, H]], inv: false }; bar(); draw(); };
  const deselect = () => { msel = null; bar(); draw(); };
  const invertSel = () => { if (!msel) return selectAll(); msel.inv = !msel.inv; draw(); };
  const clearSel = () => { snap(); const g = L().g; g.save(); clipSel(g); g.clearRect(0, 0, W, H); g.restore(); keep(); draw(); };
  // Content-aware fill: the selection is filled from what is around it (Photoshop's content-aware fill, done without AI).
  function patchSel() { if (!msel) return ctx.toast('Select the part to remove first: Lasso round it, then press Patch.'); if (L().adj) return ctx.toast('Pick a picture layer: an adjustment layer has no pixels.'); snap();
    const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fill(selPath(), 'evenodd'); const a = g.getImageData(0, 0, W, H).data, hole = new Uint8Array(W * H); let n = 0; for (let i = 0; i < hole.length; i++) if (a[i * 4 + 3] > 100) { hole[i] = 1; n++; }
    if (n > W * H * .4) { undo.pop(); return ctx.toast('That selection is too big to patch. Select a smaller area.'); }
    patchFill(L().c, hole); msel = null; keep(); draw(); bar(); ctx.toast('Patched from the area around it. Fix any repeat with the Clone stamp (S).'); }
  const fillSel = () => { snap(); const g = L().g; g.save(); clipSel(g); g.fillStyle = color; if (L().lock) g.globalCompositeOperation = 'source-atop'; g.fillRect(0, 0, W, H); g.restore(); keep(); draw(); };
  const MAXL = 16;
  function addLayer(copyFrom) { if (layers.length >= MAXL) return ctx.toast('A frame can have up to ' + MAXL + ' layers.'); snapAll(); const l = mkLayer(copyFrom ? { name: copyFrom.name + ' copy', op: copyFrom.op, blend: copyFrom.blend, fx: copyFrom.fx, adj: copyFrom.adj, d3: copyFrom.d3 } : {}); if (copyFrom) { l.g.drawImage(pixC(copyFrom), 0, 0); if (maskC(copyFrom)) { mkMask(l, false); l.mg.drawImage(maskC(copyFrom), 0, 0); } } l.dirty = true; layers.splice(li + 1, 0, l); li++; keep(); draw(); bar(); }
  // 3D layers (art3d.js): the third kind of artwork beside paint and vector. The layer keeps its recipe in d3.
  function add3dLayer() { if (layers.length >= MAXL) return ctx.toast('A frame can have up to ' + MAXL + ' layers.');
    d3Dialog(ctx, { W, H, bg: bgOf() || '#ffffff', spec: defaultSpec(color), onDone: (pix, spec) => { if (mode !== 'paint') { mode = 'paint'; sel = null; } snapAll(); const l = mkLayer({ name: '3D ' + spec.name, d3: spec }); l.g.drawImage(pix, 0, 0); l.dirty = true; layers.splice(li + 1, 0, l); li++; keep(); draw(); bar(); ctx.toast('3D layer added. Click 3D on the layer to turn it again.'); } }); }
  function edit3d(x) { if (!x || !x.d3) return; d3Dialog(ctx, { W, H, bg: bgOf() || '#ffffff', spec: x.d3, editing: true,
    onDone: (pix, spec) => { snapAll(); x.d3 = spec; if (/^3D /.test(x.name)) x.name = '3D ' + spec.name; x.g.clearRect(0, 0, W, H); x.g.drawImage(pix, 0, 0); x.dirty = true; keep(); draw(); bar(); },
    onFlatten: () => { snapAll(); x.d3 = null; x.dirty = true; keep(); draw(); bar(); ctx.toast('This layer is pixels now. Paint on it like any layer.'); } }); }
  function copySelToLayer() { if (layers.length >= MAXL) return; snapAll(); const l = mkLayer({ name: 'Selection' }); l.g.save(); clipSel(l.g); l.g.drawImage(pixC(L()), 0, 0); l.g.restore(); l.dirty = true; layers.splice(li + 1, 0, l); li++; msel = null; tool = 'pmove'; keep(); draw(); bar(); }
  function delLayer() { if (layers.length < 2) return ctx.toast('A frame needs at least one layer.'); snapAll(); layers.splice(li, 1); li = Math.max(0, li - 1); keep(); draw(); bar(); ctx.toast('Layer deleted.', { ms: 6000, action: { label: 'Undo', fn: doUndo } }); }
  function mergeDown() { if (li === 0) return ctx.toast('There is no layer below this one.'); snapAll(); const a = layers[li], b = layers[li - 1], bg = pixC(b).getContext('2d');
    if (a.adj) { const d = fxDef(a.adj.id); if (d) { let out = d.run(pixC(b), a.adj.o, color); const M = maskC(a); if (M) { const g = out.getContext('2d'); g.globalCompositeOperation = 'destination-in'; g.drawImage(M, 0, 0); } bg.save(); bg.globalAlpha = a.op; bg.globalCompositeOperation = 'source-atop'; bg.drawImage(out, 0, 0); bg.restore(); } }
    else { bg.save(); bg.globalAlpha = a.op; bg.globalCompositeOperation = a.blend; bg.drawImage(layerSrc(a), 0, 0); bg.restore(); } b.dirty = true; layers.splice(li, 1); li--; keep(); draw(); bar(); }
  /* ---------- selections from masks (magic wand, quick selection, add and take away) ---------- */
  const ellPoly = (x0, y0, x1, y1) => { const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, rx = Math.abs(x1 - x0) / 2, ry = Math.abs(y1 - y0) / 2, q = []; for (let i = 0; i < 72; i++) { const a = i / 72 * Math.PI * 2; q.push(+(cx + Math.cos(a) * rx).toFixed(1), +(cy + Math.sin(a) * ry).toFixed(1)); } return q; };
  function polyMask(polys, inv) { const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'), p = new Path2D(); if (inv) p.rect(-2, -2, W + 4, H + 4); polys.forEach(q => { p.moveTo(q[0], q[1]); for (let i = 2; i < q.length; i += 2) p.lineTo(q[i], q[i + 1]); p.closePath(); }); g.fill(p, 'evenodd');
    const d = g.getImageData(0, 0, W, H).data, m = new Uint8Array(W * H); for (let i = 0; i < m.length; i++) m[i] = d[i * 4 + 3] > 127 ? 1 : 0; return m; }
  function setSel(m, smode = 'new') { if (smode !== 'new' && msel) { const cur = polyMask(msel.polys, msel.inv); for (let i = 0; i < m.length; i++) m[i] = smode === 'add' ? cur[i] | m[i] : cur[i] & (m[i] ^ 1); } else if (smode === 'sub') { bar(); return draw(); }
    const polys = maskToPolys(m, W, H); msel = polys.length ? { polys, inv: false } : null; bar(); draw(); }
  const setPolySel = (polys, smode) => { if (smode === 'new' || !msel) { msel = smode === 'sub' ? msel : { polys, inv: false }; bar(); return draw(); } setSel(polyMask(polys), smode); };
  function closePlz() { const z = plz; plz = null; if (z && z.pts.length > 2) setPolySel([z.pts.flat().map(v => +v.toFixed(1))], z.smode); else draw(); }
  // quick selection: paint over an area and it grows to the edges of similar colour near the brush
  function qgrow(p) { const d = drag; if (d.last && Math.hypot(p[0] - d.last[0], p[1] - d.last[1]) < Math.max(4, B0().size / 3)) return; d.last = p;
    const R = Math.max(24, paintBrush.size * 3), x0 = Math.max(0, Math.round(p[0] - R)), y0 = Math.max(0, Math.round(p[1] - R)), x1 = Math.min(W, Math.round(p[0] + R)), y1 = Math.min(H, Math.round(p[1] + R)), w = x1 - x0, hh = y1 - y0; if (w < 2 || hh < 2) return;
    const sub = new ImageData(w, hh); for (let y = 0; y < hh; y++) sub.data.set(d.src.data.subarray(((y + y0) * W + x0) * 4, ((y + y0) * W + x1) * 4), y * w * 4);
    const m = wandMask(sub, p[0] - x0, p[1] - y0, Math.max(12, tolerance)); for (let y = 0; y < hh; y++) for (let x = 0; x < w; x++) if (m[y * w + x]) d.qsel[(y + y0) * W + x + x0] = 1;
    const polys = maskToPolys(d.qsel, W, H); msel = polys.length ? { polys, inv: false } : msel; draw(); }
  const B0 = () => paintBrush;
  // QuickShape: hold still at the end of a stroke and it snaps into a straight line, as in Procreate
  let qsT = 0;
  function quickShape() { clearTimeout(qsT); const d = drag; if (!d || !d.sheet || d.b.kind === 'clone') return; qsT = setTimeout(() => { if (drag !== d || d.line || Math.hypot(d.cur[0] - d.first[0], d.cur[1] - d.first[1]) < 20) return; d.line = true; shg.clearRect(0, 0, W, H);
      const b = { ...d.b, smooth: 0, jitter: 0, scatter: 0, taper: false }, st = stroke(b, color, sheet, L().c, msel ? clipSel : null); const n = Math.ceil(Math.hypot(d.cur[0] - d.first[0], d.cur[1] - d.first[1]) / 2);
      for (let i = 0; i <= n; i++) st.to(d.first[0] + (d.cur[0] - d.first[0]) * i / n, d.first[1] + (d.cur[1] - d.first[1]) * i / n, .85); ctx.toast('QuickShape: straight line'); draw(); }, 650); }

  /* ---------- crop ---------- */
  async function applyCrop(r = cropR) { if (!r) return; cropR = null; msel = null; await resizeDoc(r[2], r[3], 'keep', 0, 0, [-r[0], -r[1]]); tool = 'pmove'; bar(); }
  const cropToSel = () => { if (!msel) return ctx.toast('Make a selection first.'); let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; msel.polys.forEach(q => { for (let i = 0; i < q.length; i += 2) { x0 = Math.min(x0, q[i]); x1 = Math.max(x1, q[i]); y0 = Math.min(y0, q[i + 1]); y1 = Math.max(y1, q[i + 1]); } });
    x0 = Math.max(0, Math.floor(x0)); y0 = Math.max(0, Math.floor(y0)); x1 = Math.min(W, Math.ceil(x1)); y1 = Math.min(H, Math.ceil(y1)); if (x1 - x0 > 2 && y1 - y0 > 2) applyCrop([x0, y0, x1 - x0, y1 - y0]); };

  /* ---------- place an image (button, drag and drop, or paste) ---------- */
  const fileIn = h('input', { type: 'file', accept: 'image/*', multiple: true, hidden: true, onchange: async e => { for (const f of e.target.files) await placeImage(f); e.target.value = ''; } });
  async function placeImage(file, o = {}) { if (!file || !/^image\//.test(file.type)) return; let bmp; try { bmp = await createImageBitmap(file); } catch (_) { return ctx.toast('That picture could not be opened.'); }
    if (layers.length >= MAXL) return ctx.toast('A frame can have up to ' + MAXL + ' layers.'); mode = 'paint'; snapAll();
    const l = mkLayer({ name: (file.name || 'Image').replace(/\.\w+$/, '').slice(0, 40), ...(o.op ? { op: o.op } : {}) }), k = Math.min(1, W / bmp.width, H / bmp.height), w = bmp.width * k, hh = bmp.height * k; l.g.imageSmoothingQuality = 'high'; l.g.drawImage(bmp, (W - w) / 2, (H - hh) / 2, w, hh); l.dirty = true;
    layers.splice(li + 1, 0, l); li++; tool = 'pmove'; keep(); draw(); bar();
    const nw = Math.min(MAXSIDE, bmp.width), nh = Math.round(nw * bmp.height / bmp.width);
    if ((nw !== W || nh !== H) && nh <= MAXSIDE) ctx.toast('Placed on a new layer.', { ms: 9000, action: { label: 'Make the page ' + nw + ' × ' + nh, fn: () => resizeDoc(nw, nh, 'scale', .5, .5) } }); else ctx.toast('Placed on a new layer.'); }
  window.addEventListener('paste', e => { if (!open || /INPUT|TEXTAREA/.test((e.target || {}).tagName || '')) return; const f = [...(e.clipboardData || {}).files || []].find(x => /^image\//.test(x.type)); if (f) { e.preventDefault(); placeImage(f); } });

  /* ---------- live dialogs: adjustments, filters, transform ---------- */
  function liveDialog(def, opts = {}) {
    if (mode !== 'paint') { mode = 'paint'; sel = null; bar(); } if (!L().vis) return ctx.toast('This layer is hidden. Show it in Layers first.');
    const orig = copyOf(L().c), o = Object.fromEntries(def.ctl.map(c => [c[0], c[4]])); let raf = 0; snap();
    const floatSel = opts.float && msel; let fl = null, base = null;
    if (floatSel) { fl = document.createElement('canvas'); fl.width = W; fl.height = H; const fg2 = fl.getContext('2d'); fg2.save(); clipSel(fg2); fg2.drawImage(orig, 0, 0); fg2.restore(); base = copyOf(orig); const bg2 = base.getContext('2d'); bg2.save(); clipSel(bg2); bg2.clearRect(0, 0, W, H); bg2.restore(); }
    const render = () => { raf = 0; const g = L().g; g.save(); g.clearRect(0, 0, W, H);
      if (floatSel) { g.drawImage(base, 0, 0); g.drawImage(def.run(fl, o, color), 0, 0); }
      else { const out = def.run(orig, o, color); if (msel) { g.drawImage(orig, 0, 0); clipSel(g); g.clearRect(0, 0, W, H); } g.drawImage(out, 0, 0); }
      g.restore(); L().dirty = true; draw(); };
    if (!def.ctl.length) { render(); keep(); return; }
    const later = () => { if (!raf) raf = requestAnimationFrame(render); };
    const rows = def.ctl.map(([k, label, min, max, v]) => h('label', { class: 'vd-row' }, h('span', null, label), h('input', { type: 'range', min, max, step: 1, value: v, oninput: e => { o[k] = +e.target.value; e.target.nextSibling.textContent = Math.round(o[k]); later(); } }), h('em', null, String(v))));
    let done = false; const cancel = () => { if (done) return; done = true; cancelAnimationFrame(raf); L().g.clearRect(0, 0, W, H); L().g.drawImage(orig, 0, 0); undo.pop(); draw(); ctx.closeModal(); };
    ctx.modal(h('div', { class: 'ar-live' }, h('h3', null, def.name), h('p', { class: 'hint' }, msel ? 'Changes only what is selected. You see the result on the page as you move the sliders.' : 'Changes the layer "' + L().name + '". You see the result on the page as you move the sliders.'), ...rows,
      h('div', { class: 'btns' }, h('button', { class: 'primary', onclick: () => { done = true; cancelAnimationFrame(raf); render(); if (floatSel) msel = null; keep(); ctx.closeModal(); bar(); } }, 'Apply'), h('button', { onclick: cancel }, 'Cancel'))));
    render();
  }
  const TRANSFORM = { name: 'Transform layer', ctl: [['s', 'Scale %', 5, 400, 100], ['r', 'Rotate °', -180, 180, 0], ['x', 'Move left or right', -2000, 2000, 0], ['y', 'Move up or down', -2000, 2000, 0]], run: (s, o) => transformCanvas(s, { ...o, fh: 0, fv: 0 }) };
  const quickXf = o => liveDialog({ name: '', ctl: [], run: s => transformCanvas(s, { s: 100, r: 0, x: 0, y: 0, fh: 0, fv: 0, ...o }) }, { float: true });

  /* ---------- remove background and select subject ---------- */
  function bgDialog(asSel) {
    if (mode !== 'paint') { mode = 'paint'; bar(); } const orig = copyOf(L().c), od = orig.getContext('2d').getImageData(0, 0, W, H); let how = asSel ? 'smart' : 'backdrop', tol = 30, soft = 1, aiMask = null, mask = null, raf = 0;
    const st = h('p', { class: 'hint', role: 'status' }, ''), go = h('button', { class: 'primary' }, asSel ? 'Select' : 'Remove background');
    const render = () => { raf = 0; mask = how === 'smart' ? aiMask : backdropMask(od, tol, soft); const g = L().g; g.clearRect(0, 0, W, H); g.drawImage(mask && !asSel ? applyAlpha(orig, mask) : orig, 0, 0); L().dirty = true;
      if (asSel && mask) { const m = new Uint8Array(W * H); for (let i = 0; i < m.length; i++) m[i] = mask[i] > 127 ? 1 : 0; const polys = maskToPolys(m, W, H); msel = polys.length ? { polys, inv: false } : null; } draw(); };
    const later = () => { if (!raf) raf = requestAnimationFrame(render); };
    async function runAI() { st.textContent = 'Loading the person finder (small, only the first time)…'; go.disabled = true;
      try { aiMask = await smartMask(orig, (k, f) => { st.textContent = (/fetch/.test(k) ? 'Downloading the model… ' : 'Working… ') + (f ? Math.round(f * 100) + '%' : ''); }); st.textContent = 'Done. Check the edges, then ' + (asSel ? 'Select.' : 'Remove background.'); go.disabled = false; later(); }
      catch (err) { if (err && err.code === 'no-subject') return noSubject();
        st.textContent = 'The person finder could not load here (' + (err && err.message || 'no connection') + '). Use Plain backdrop instead.'; how = 'backdrop'; pick(); go.disabled = false; later(); } }
    const backRows = h('div', null, h('label', { class: 'vd-row' }, h('span', null, 'Colour range'), h('input', { type: 'range', min: 2, max: 120, value: tol, oninput: e => { tol = +e.target.value; e.target.nextSibling.textContent = tol; later(); } }), h('em', null, String(tol))),
      h('label', { class: 'vd-row' }, h('span', null, 'Soften edge'), h('input', { type: 'range', min: 0, max: 8, value: soft, oninput: e => { soft = +e.target.value; e.target.nextSibling.textContent = soft; later(); } }), h('em', null, String(soft))));
    const r1 = h('input', { type: 'radio', name: 'bg-how', onchange: () => { how = 'backdrop'; pick(); later(); } }), r2 = h('input', { type: 'radio', name: 'bg-how', onchange: () => { how = 'smart'; pick(); if (!aiMask) runAI(); else later(); } });
    function pick() { r1.checked = how === 'backdrop'; r2.checked = how === 'smart'; backRows.hidden = how !== 'backdrop'; }
    // no person in the picture: say so and hand over the tools that cut by hand, or the plain-backdrop way. Never a dead end.
    function noSubject() { cancel(); const use = t => { ctx.closeModal(); if (mode !== 'paint') mode = 'paint'; tool = t; bar(); draw(); ctx.toast(t === 'eraser' ? 'Eraser is ready. Rub out what you do not want.' : 'Magic Wand is ready. Tap the background to select it, then press Delete.'); };
      ctx.modal(h('div', { class: 'ar-nosubject' }, h('h3', null, 'No person found'), h('p', null, 'No person found in this picture — try the Eraser or Magic Wand to cut it out by hand.'),
        h('div', { class: 'btns' }, h('button', { class: 'primary', onclick: () => use('eraser') }, 'Use the Eraser'), h('button', { onclick: () => use('wand') }, 'Use the Magic Wand'), asSel ? null : h('button', { onclick: () => { ctx.closeModal(); bgDialog(false); } }, 'Try Plain backdrop'), h('button', { onclick: ctx.closeModal }, 'Close'))), { label: 'No person found' }); }
    let done = false; const cancel = () => { if (done) return; done = true; L().g.clearRect(0, 0, W, H); L().g.drawImage(orig, 0, 0); if (asSel) msel = null; draw(); bar(); ctx.closeModal(); };
    go.onclick = () => { if (!mask) return; done = true; if (asSel) { L().g.clearRect(0, 0, W, H); L().g.drawImage(orig, 0, 0); draw(); bar(); } else { const now = copyOf(L().c); L().g.clearRect(0, 0, W, H); L().g.drawImage(orig, 0, 0); snap(); L().g.clearRect(0, 0, W, H); L().g.drawImage(now, 0, 0); keep(); draw(); } ctx.closeModal(); };
    ctx.modal(h('div', { class: 'ar-live' }, h('h3', null, asSel ? 'Select subject' : 'Remove background'), h('p', { class: 'hint' }, 'Works on the layer "' + L().name + '". ' + (asSel ? 'Selects the main subject so you can copy, adjust or cut it.' : 'The background becomes see-through. Touch up any edge with the Eraser or a soft brush afterwards.')),
      h('label', { class: 'st-check' }, r1, 'Plain backdrop: fast, works offline. Best for a plain wall, sky or studio background.'),
      h('label', { class: 'st-check' }, r2, 'Find the person: cuts a person out of a busy background. Downloads a small model the first time.'), backRows, st,
      h('div', { class: 'btns' }, go, h('button', { onclick: cancel }, 'Cancel'))));
    pick(); if (how === 'smart') runAI(); else render();
  }
  function toggleBare() { bare = !bare; root.classList.toggle('ar-bare', bare); ctx.toast(bare ? 'Interface hidden. Press Tab or tap with four fingers to bring it back.' : 'Interface back.'); }
  async function lapseDialog() {
    const list = lapseList(); if (list.length < 2) return ctx.toast('Draw a few strokes first. The time-lapse records every change you make in Art and is saved with your project.');
    const imgs = await Promise.all(list.map(u => new Promise(r => { const im = new Image(); im.onload = () => r(im); im.onerror = () => r(null); im.src = u; }))).then(a => a.filter(Boolean)); if (imgs.length < 2) return;
    const cv = h('canvas', { class: 'ar-lapse-cv', width: imgs[0].width, height: imgs[0].height, role: 'img', 'aria-label': 'Time-lapse of your drawing' }), g = cv.getContext('2d');
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches; let i = still ? imgs.length - 1 : 0, playing = !still, raf = 0, last = 0, secs = 10;
    const scrub = h('input', { type: 'range', min: 0, max: imgs.length - 1, value: i, 'aria-label': 'Time-lapse position', oninput: e => { i = +e.target.value; paint(); } });
    const paint = () => { const im = imgs[Math.min(imgs.length - 1, Math.round(i))]; g.clearRect(0, 0, cv.width, cv.height); g.drawImage(im, 0, 0, cv.width, cv.height); scrub.value = Math.round(i); };
    const tick = t => { if (!cv.isConnected) return; if (playing) { const dt = last ? (t - last) / 1000 : 0; i += dt * imgs.length / secs; if (i >= imgs.length - 1) { i = imgs.length - 1; playing = false; pb.textContent = 'Play'; pb.setAttribute('aria-pressed', 'false'); } paint(); } last = t; raf = requestAnimationFrame(tick); };
    const pb = h('button', { class: 'primary', 'aria-pressed': String(playing), onclick: () => { if (i >= imgs.length - 1) i = 0; playing = !playing; pb.textContent = playing ? 'Pause' : 'Play'; pb.setAttribute('aria-pressed', String(playing)); } }, playing ? 'Pause' : 'Play');
    const save = h('button', { onclick: async () => { if (!window.MediaRecorder || !cv.captureStream) return ctx.toast('This browser cannot record video. Try Chrome, Edge or Firefox.'); save.disabled = true; save.textContent = 'Recording…'; playing = false;
      const type = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm', 'video/mp4'].find(t => MediaRecorder.isTypeSupported(t)) || ''; const rec = new MediaRecorder(cv.captureStream(30), type ? { mimeType: type } : {}), parts = []; rec.ondataavailable = e => e.data.size && parts.push(e.data);
      const done = new Promise(r => rec.onstop = r); rec.start(); const n = Math.max(30, Math.round(secs * 30)); for (let f = 0; f <= n; f++) { i = f / n * (imgs.length - 1); paint(); await new Promise(r => setTimeout(r, 1000 / 30)); } await new Promise(r => setTimeout(r, 600)); rec.stop(); await done;
      const blob = new Blob(parts, { type: (type || 'video/webm').split(';')[0] }); save.disabled = false; save.textContent = 'Save video'; if (await ctx.download(name() + '-timelapse.' + (blob.type.includes('mp4') ? 'mp4' : 'webm'), blob)) ctx.toast('Time-lapse saved. Send it to Video to add music or a voice-over.'); } }, 'Save video');
    const speed = h('select', { 'aria-label': 'Length of the replay', onchange: e => { secs = +e.target.value; } }, [[5, '5 s'], [10, '10 s'], [20, '20 s'], [30, '30 s']].map(([v, l]) => h('option', { value: v, selected: v === secs }, l)));
    ctx.modal(h('div', { class: 'ar-lapse' }, h('h3', null, 'Time-lapse replay'), h('p', { class: 'hint' }, imgs.length + ' steps saved with this project (' + (z => z < 1048576 ? Math.max(1, Math.round(z / 1024)) + ' KB' : (z / 1048576).toFixed(1) + ' MB')(lapseSize() * .75) + '). Older steps are thinned out as you draw, so the whole story still fits.'), cv, scrub,
      h('div', { class: 'btns' }, pb, h('label', { class: 'ar-lapse-len' }, 'Length ', speed), save, h('button', { onclick: async () => { if (!(await askConfirm(ctx, 'Clear the saved time-lapse for this drawing? Your drawing stays as it is. Recording starts again with your next change.', { title: 'Clear time-lapse?', ok: 'Clear time-lapse', danger: true }))) return; cancelAnimationFrame(raf); ctx.plus.data.artLapse = { v: 1, f: [] }; bus.emit('changed'); ctx.closeModal(); ctx.toast('Time-lapse cleared.'); } }, 'Clear time-lapse'), h('button', { onclick: () => { cancelAnimationFrame(raf); ctx.closeModal(); } }, 'Close'))));
    paint(); raf = requestAnimationFrame(tick);
  }
  function imageMenu(v) { if (v === 'timelapse') return lapseDialog(); if (v === 'd3') return add3dLayer(); if (v === 'place') fileIn.click(); else if (v === 'mannequin') poseBuddy(ctx, { W, H, place: (f, o) => placeImage(f, o) }); else if (v === 'removebg') bgDialog(false); else if (v === 'subject') bgDialog(true); else if (v === 'cropsel') cropToSel(); else if (v === 'page') pageDialog(false);
    else if (v === 'fliph') quickXf({ fh: 1 }); else if (v === 'flipv') quickXf({ fv: 1 }); else if (v === 'rotr') quickXf({ r: 90 }); else if (v === 'rotl') quickXf({ r: -90 }); else if (v === 'xf') liveDialog(TRANSFORM, { float: true }); else if (v === 'full') toggleBare(); else if (v === 'trace') traceDialog();
    else if (v === 'proof' || v === 'proofw') { const want = v === 'proof' ? 1 : 2; proof = proof === want ? 0 : want; draw(); bar(); if (proof) ctx.toast(proof === 2 ? (proofOut ? 'Grey marks colours that print noticeably duller (' + Math.round(proofOut / (W * H) * 100) + '% of the page).' : 'Every colour here prints close to how it looks.') + ' This is a guide: the printer makes the real CMYK version.' : 'Print preview off.', { ms: 7000 }); } }
  function moveLayer(d) { const j = li + d; if (j < 0 || j >= layers.length) return; snapAll(); [layers[li], layers[j]] = [layers[j], layers[li]]; li = j; keep(); draw(); bar(); }

  /* ---------- frames and animation ---------- */
  const thumbs = h('div', { class: 'ar-frames' });
  function strip() { if (!open) return; thumbs.replaceChildren(...A.frames.map((f, i) => h('button', { class: 'ar-thumb' + (i === A.cur ? ' on' : '') + (f.key ? ' key' : '') + (f.tw ? ' tw' : ''), 'aria-label': 'Frame ' + (i + 1) + (f.key ? ', key frame' : f.tw ? ', in-between' : ''), 'aria-pressed': String(i === A.cur), onclick: () => { if (i !== A.cur) { keepNow(); show(i); bar(); } } }, f.png ? h('img', { src: f.png, alt: '' }) : h('i'), h('span', null, String(i + 1))))); }
  // Shape tween: in-between frames from key frame i to key frame j. Vector shapes slide, turn, recolour and morph; the
  // painting on layers holds from the first key. Running it again replaces the in-betweens it made before.
  function tween(i, j, n = 4, ease = 'inout') { if (i > j) [i, j] = [j, i]; if (i < 0 || j >= A.frames.length || i === j) return false; keepNow(); snapFrames();
    for (let k = j - 1; k > i; k--) if (A.frames[k].tw) { A.frames.splice(k, 1); j--; } if (j - i !== 1) { ctx.toast('Tween works between two frames that sit next to each other (in-betweens from an earlier tween are replaced).'); return false; }
    const a = A.frames[i], b = A.frames[j], fn = EASE[ease] || EASE.linear, made = []; a.key = b.key = true; n = Math.max(1, Math.min(24, Math.round(n)));
    for (let k = 1; k <= n; k++) { const t = fn(k / (n + 1)); made.push({ id: uid(), png: a.png, shapes: tweenShapes(a.shapes, b.shapes, t, s2 => toPath(s2)), layers: a.layers ? a.layers.map(m => ({ ...m, id: uid() })) : null, al: a.al, tw: { ease } }); }
    A.frames.splice(i + 1, 0, ...made); for (let k = 1; k <= n; k++) { show(i + k); keepNow(); } show(i); ctx.project.art = A; bus.emit('changed'); bar(); return true; }
  function tweenDlg() { if (A.frames.length < 2 && !A.frames[A.cur + 1]) return ctx.toast('Make two frames first: draw a pose, Copy frame, then change the shapes. Tween fills the frames between.');
    let i = A.cur, j = A.frames[A.cur + 1] ? A.cur + 1 : A.cur - 1; while (A.frames[j] && A.frames[j].tw && j < A.frames.length - 1) j++;
    let n = 4, ease = 'inout'; const body = h('div', { class: 'tw-dlg' }, h('h3', null, 'Shape tween'), h('p', { class: 'hint' }, 'Nexus draws the frames in between two key frames. Vector shapes move, turn, change colour and morph from one shape into another. Painting on layers stays as it is in the first key.'),
      h('div', { class: 'row' }, h('label', { class: 'wr-f' }, 'From frame', h('input', { type: 'number', min: 1, max: A.frames.length, value: i + 1, onchange: e => { i = Math.round(+e.target.value) - 1; } })), h('label', { class: 'wr-f' }, 'To frame', h('input', { type: 'number', min: 1, max: A.frames.length, value: j + 1, onchange: e => { j = Math.round(+e.target.value) - 1; } }))),
      h('div', { class: 'row' }, h('label', { class: 'wr-f' }, 'Frames in between', h('input', { type: 'number', min: 1, max: 24, value: n, onchange: e => { n = +e.target.value || 4; } })),
        h('label', { class: 'wr-f' }, 'Easing', h('select', { onchange: e => { ease = e.target.value; } }, [['inout', 'Ease in and out'], ['linear', 'Steady'], ['in', 'Ease in (start slow)'], ['out', 'Ease out (end slow)'], ['bounce', 'Bounce']].map(([v, t]) => h('option', { value: v, selected: v === ease }, t))))),
      h('div', { class: 'btns' }, h('button', { type: 'button', onclick: () => ctx.closeModal() }, 'Cancel'), h('button', { type: 'button', class: 'primary', onclick: () => { ctx.closeModal(); if (tween(i, j, n, ease)) ctx.toast(n + ' in-between frames made. Press Play to see the tween.'); } }, 'Make the tween')));
    ctx.modal(body, { label: 'Shape tween' }); }
  const addFrame = copy => { snapFrames(); const src = F(), f = { id: uid(), png: copy ? src.png : null, shapes: copy ? JSON.parse(JSON.stringify(src.shapes)) : [], layers: copy && src.layers ? src.layers.map(m => ({ ...m, id: uid() })) : null, al: copy ? src.al : 0 }; A.frames.splice(A.cur + 1, 0, f); show(A.cur + 1); keep(); bar(); };
  const delFrame = async () => { if (A.frames.length < 2) return ctx.toast('A drawing needs at least one frame.'); const at = A.cur;
    if (!await askConfirm(ctx, 'Delete frame ' + (at + 1) + ' of ' + A.frames.length + '? You can bring it back with Undo.', { title: 'Delete this frame?', ok: 'Delete frame', danger: true })) return; if (at !== A.cur || A.frames.length < 2) return;
    snapFrames(); A.frames.splice(at, 1); show(Math.min(at, A.frames.length - 1)); ctx.project.art = A; bus.emit('changed'); bar();
    ctx.toast('Frame ' + (at + 1) + ' deleted.', { ms: 8000, action: { label: 'Undo', fn: () => doUndo() } }); };
  const moveFrame = d => { const i = A.cur, j = i + d; if (j < 0 || j >= A.frames.length) return; snapFrames(); const [f] = A.frames.splice(i, 1); A.frames.splice(j, 0, f); show(j); ctx.project.art = A; bus.emit('changed'); bar(); };
  async function frameCanvas(f, solid) { const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'); let im = null; if (f.png) { im = new Image(); await new Promise(r => { im.onload = im.onerror = r; im.src = f.png; }); } compose(x, f, im, solid); return c; }
  const camOn = () => !!(A.cam && A.cam.on && Array.isArray(A.cam.stops) && A.cam.stops.length);
  async function play() { if (playing) { clearInterval(playing); playing = 0; show(A.cur); return bar(); } keepNow(); const cs = await Promise.all(A.frames.map(f => frameCanvas(f, true))); let i = 0;
    if (camOn()) { const P = camPlan(cs.length, A.fps, A.cam); playing = setInterval(() => { const st = P.at(i % P.n); shoot(vg, cs[st.frame], W, H, A.cam, st.u, st.t); i++; }, 1000 / A.fps); return bar(); }
    playing = setInterval(() => { vg.drawImage(cs[i % cs.length], 0, 0); i++; }, 1000 / A.fps); bar(); }
  async function bones() { keepNow(); const frame = await frameCanvas(F(), false); boneDialog(ctx, { A, W, H, frame, save: R => { if (R) A.rig = R; else delete A.rig; ctx.project.art = A; bus.emit('changed'); bar(); },
    addFrames: pngs => { snapFrames(); const fr = pngs.map(png => ({ id: uid(), png, shapes: [], layers: null })); A.frames.splice(A.cur + 1, 0, ...fr); show(A.cur + 1); keep(); bar(); } }); }
  /* Make seamless: offset the layer half its width and blend the join, so it repeats side by side (a parallax layer, a
     floor or a sky). The preview shows three copies in a row; Apply can be undone like any other paint change. */
  function seamlessDlg() { if (!A) return; if (!L() || L().adj || !L().vis) return ctx.toast('Pick a visible paint layer first: Make seamless works on one layer of the frame.');
    keepNow(); const src = copyOf(L().c); let blend = .25, vert = false, res = null;
    const pv = h('canvas', { class: 'ar-seam-pv', role: 'img', 'aria-label': 'Three copies of the layer side by side' }), note = h('p', { class: 'hint', 'aria-live': 'polite' });
    const redraw = () => { res = makeSeamless(src, { blend, vertical: vert }); const r = repeatPreview(res, 3, vert); pv.width = r.width; pv.height = r.height; pv.getContext('2d').drawImage(r, 0, 0);
      const before = seamScore(src), after = seamScore(res); note.textContent = 'Join before: ' + Math.round(before * 100) + '% visible. After: ' + Math.round(after * 100) + '%. Look along the two joins between the copies.'; };
    const num = h('output', null, '25%');
    ctx.modal(h('div', { class: 'ar-seam' }, h('h3', null, 'Make seamless'), h('p', { class: 'hint' }, 'Slides this layer half its width so the edges meet in the middle, then blends that join away. Use it for parallax layers, skies and floors that repeat.'),
      pv, note,
      h('div', { class: 'ar-seam-row' }, h('label', { class: 'px-row' }, 'Blend width', h('input', { type: 'range', min: 5, max: 60, value: 25, 'aria-label': 'Blend width', oninput: e => { blend = e.target.value / 100; num.textContent = e.target.value + '%'; redraw(); } }), num),
        h('label', { class: 'px-check' }, h('input', { type: 'checkbox', onchange: e => { vert = e.target.checked; redraw(); } }), 'Also repeat top to bottom')),
      h('div', { class: 'btns' }, h('button', { type: 'button', onclick: () => ctx.closeModal() }, 'Cancel'), h('button', { type: 'button', class: 'primary', onclick: () => { if (!res) return; snap(); const g = L().g; g.save(); g.globalCompositeOperation = 'copy'; g.drawImage(res, 0, 0); g.restore(); keep(); draw(); ctx.closeModal(); ctx.toast('The layer now repeats without a join. Undo brings the old one back.'); } }, 'Apply'))), { label: 'Make seamless' });
    redraw(); }
  async function camera() { keepNow(); const frames = await Promise.all(A.frames.map(f => frameCanvas(f, true))); camDialog(ctx, { A, W, H, frames, save: cam => { if (cam) A.cam = cam; else delete A.cam; ctx.project.art = A; bus.emit('changed'); bar(); ctx.toast(cam ? 'Camera saved. Press Play to watch it, or send the animation to Video.' : 'Camera removed.'); } }); }

  /* ---------- trace ---------- */
  function traceDialog() {
    if (ctx.vectorize) return ctx.vectorize.open({ source: flatten(), name: 'Art frame ' + (A.cur + 1), from: 'art' });
    const o = { colours: 4, detail: 6, smooth: 5 }; let res = null; const info = h('p', { class: 'hint' }, ''), PW = W >= H * 480 / 360 ? 480 : Math.round(360 * W / H), PH = Math.round(PW * H / W), pv = h('canvas', { width: PW, height: PH, class: 'ar-pv' }), pg = pv.getContext('2d');
    const run = () => { res = traceImage(flatten(), o); pg.fillStyle = '#fff'; pg.fillRect(0, 0, PW, PH); pg.save(); pg.scale(PW / W, PH / H); shapes(pg, res.shapes); pg.restore(); info.textContent = res.shapes.length ? `${res.shapes.length} shapes, ${res.nodes} points, ${res.colours} colours` : 'Nothing to trace yet. Paint something on this frame first.'; };
    const row = (label, key, min, max, tip2) => h('label', { class: 'vd-row', title: tip2 }, h('span', null, label), h('input', { type: 'range', min, max, value: o[key], oninput: e => { o[key] = +e.target.value; e.target.nextSibling.textContent = o[key]; }, onchange: run }), h('em', null, String(o[key])));
    ctx.modal(h('div', { class: 'ar-trace' }, h('h3', null, 'Trace to vector'), h('p', { class: 'hint' }, 'Turns your painting into shapes that stay sharp at any size. Each shape can be moved and recoloured.'), pv,
      row('Colours', 'colours', 2, 8, 'How many colours to keep'), row('Detail', 'detail', 1, 10, 'Higher keeps small marks; lower keeps only big shapes'), row('Smoothing', 'smooth', 0, 10, 'Higher gives rounder shapes with fewer points'), info,
      h('div', { class: 'btns' }, h('button', { class: 'primary', onclick: () => { if (!res || !res.shapes.length) return; snapAll(); F().shapes.push(...res.shapes); layers.forEach(l => { l.g.clearRect(0, 0, W, H); l.dirty = true; }); mode = 'vector'; tool = 'move'; keep(); ctx.closeModal(); draw(); bar(); ctx.toast('Traced. Your drawing is now ' + res.shapes.length + ' vector shapes.'); } }, 'Replace painting with shapes'), h('button', { onclick: () => { if (!res || !res.shapes.length) return; snap(); F().shapes.push(...res.shapes); mode = 'vector'; tool = 'move'; keep(); ctx.closeModal(); draw(); bar(); } }, 'Keep both'), h('button', { onclick: () => ctx.closeModal() }, 'Cancel'))));
    run();
  }

  /* ---------- out to the other studios ---------- */
  const dl = (blob, name) => ctx.download(name, blob);
  const name = () => $('proj-name').value || 'drawing';
  // Print PDF with bleed and crop marks, the way a print shop wants it. The picture goes in as RGB: the shop's own software
  // makes the CMYK plates, and Image > Print preview shows roughly how the colours will come out.
  function printDialog() { keepNow(); let dpi = 300, bleed = 3, marks = true;
    const info = h('p', { class: 'hint', 'aria-live': 'polite' }), upd = () => { const wi = W / dpi, hi = H / dpi; info.textContent = 'Trim size ' + Math.round(wi * 25.4) + ' × ' + Math.round(hi * 25.4) + ' mm (' + wi.toFixed(2) + ' × ' + hi.toFixed(2) + ' in).' + (bleed ? ' The edges of the picture carry on ' + bleed + ' mm past the trim, so no white shows after cutting.' : '') + (dpi === 300 && Math.min(W, H) < 900 ? ' At 300 dpi this prints small: make the page bigger for a poster.' : ''); };
    const sel = (label, opts, v, set) => h('label', { class: 'vd-row' }, h('span', null, label), h('select', { 'aria-label': label, onchange: e => { set(+e.target.value); upd(); } }, opts.map(([k, n]) => h('option', { value: k, selected: k === v }, n))));
    const go = async () => { ctx.closeModal(); const { makePdf, dataUrlBytes } = await import('./pdfmini.js'); const src = await frameCanvas(F(), true), bp = Math.round(bleed / 25.4 * dpi);
      const c = document.createElement('canvas'); c.width = W + 2 * bp; c.height = H + 2 * bp; const g = c.getContext('2d'); g.drawImage(src, bp, bp);
      if (bp) { g.drawImage(src, 0, 0, 1, H, 0, bp, bp, H); g.drawImage(src, W - 1, 0, 1, H, W + bp, bp, bp, H); g.drawImage(src, 0, 0, W, 1, bp, 0, W, bp); g.drawImage(src, 0, H - 1, W, 1, bp, H + bp, W, bp);
        [[0, 0, 0, 0], [W - 1, 0, W + bp, 0], [0, H - 1, 0, H + bp], [W - 1, H - 1, W + bp, H + bp]].forEach(([sx, sy, dx, dy]) => g.drawImage(src, sx, sy, 1, 1, dx, dy, bp, bp)); }
      const pt = 72 / dpi, tw = W * pt, th = H * pt, b = bp * pt, slug = marks ? 30 : 0, pw = tw + 2 * (b + slug), ph = th + 2 * (b + slug), doc = makePdf({ title: name() }).page(pw, ph);
      doc.image(dataUrlBytes(c.toDataURL('image/jpeg', .93)).bytes, c.width, c.height, slug, slug, tw + 2 * b, th + 2 * b);
      if (marks) { const x0 = slug + b, y0 = slug + b, x1 = x0 + tw, y1 = y0 + th, gap = b + 4, len = 16, o = { stroke: '#000000', lw: .3 };
        [[x0, y0, -1, -1], [x1, y0, 1, -1], [x0, y1, -1, 1], [x1, y1, 1, 1]].forEach(([x, y, sx, sy]) => { doc.line(x + sx * gap, y, x + sx * (gap + len), y, o); doc.line(x, y + sy * gap, x, y + sy * (gap + len), o); });
        doc.text(name() + '  ·  trim ' + Math.round(tw / 72 * 25.4) + ' × ' + Math.round(th / 72 * 25.4) + ' mm  ·  ' + bleed + ' mm bleed  ·  ' + dpi + ' dpi  ·  RGB: the printer makes the CMYK separation', slug, ph - 10, { size: 6, color: '#000000' }); }
      if (await ctx.download(name() + '-print.pdf', doc.blob())) ctx.toast('Print PDF saved, with ' + (bleed ? bleed + ' mm bleed' : 'no bleed') + (marks ? ' and crop marks.' : '.')); };
    ctx.modal(h('div', { class: 'ar-live' }, h('h3', null, 'Print PDF'), h('p', { class: 'hint' }, 'For a print shop: the page plus bleed (picture past the cut line) and crop marks (where to cut). Check colours first with Image > Print preview.'),
      sel('Resolution', [[150, '150 dpi (home printer)'], [300, '300 dpi (print shop)']], dpi, v => { dpi = v; }), sel('Bleed', [[0, 'None'], [3, '3 mm (most shops)'], [5, '5 mm']], bleed, v => { bleed = v; }),
      h('label', { class: 'st-check' }, h('input', { type: 'checkbox', checked: marks, onchange: e => { marks = e.target.checked; } }), 'Crop marks and a note of the size'), info,
      h('div', { class: 'btns' }, h('button', { class: 'primary', onclick: go }, 'Save PDF'), h('button', { onclick: () => ctx.closeModal() }, 'Cancel')))); upd(); }
  async function png() { keepNow(); return new Promise(async r => (await frameCanvas(F())).toBlob(r, 'image/png')); }
  function svg() { const defs2 = []; const fillOf = s => s.fill2 ? (defs2.push(`<linearGradient id="g${s.id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${s.fill}"/><stop offset="1" stop-color="${s.fill2}"/></linearGradient>`), `url(#g${s.id})`) : (s.fill || 'none');
    const st = s => `fill="${fillOf(s)}"` + (s.stroke && s.sw2 ? ` stroke="${s.stroke}" stroke-width="${s.sw2}" stroke-linejoin="round"` : '') + (s.op != null && s.op < 1 ? ` opacity="${s.op}"` : '');
    const d = s => s.t === 'rect' ? `<rect x="${s.x}" y="${s.y}" width="${s.w}" height="${s.h}" ${st(s)}/>` : s.t === 'ellipse' ? `<ellipse cx="${s.x + s.w / 2}" cy="${s.y + s.h / 2}" rx="${s.w / 2}" ry="${s.h / 2}" ${st(s)}/>` : s.t === 'line' ? `<line x1="${s.x}" y1="${s.y}" x2="${s.x + s.w}" y2="${s.y + s.h}" stroke="${s.fill}" stroke-width="${s.sw || 6}" stroke-linecap="round"/>` : s.t === 'text' ? `<text x="${s.x}" y="${s.y + s.size * .85}" font-size="${s.size}" font-weight="800" font-family="sans-serif" ${st(s)}>${String(s.text).replace(/[<&>]/g, c => ({ '<': '&lt;', '&': '&amp;', '>': '&gt;' }[c]))}</text>` : `<path ${st(s)} fill-rule="${s.rule || 'evenodd'}" d="${s.subs.map(p => 'M' + p.map(v => +v.toFixed(1)).join(' ') + 'Z').join('')}"/>`;
    const tf = s => { const [x, y, w, hh] = bbox(s), cx = +(x + w / 2).toFixed(1), cy = +(y + hh / 2).toFixed(1), parts = []; if (s.dx || s.dy) parts.push(`translate(${s.dx || 0} ${s.dy || 0})`); if (s.rot) parts.push(`rotate(${s.rot} ${cx} ${cy})`); if (s.sc && s.sc !== 1) parts.push(`translate(${cx} ${cy}) scale(${s.sc}) translate(${-cx} ${-cy})`); return parts.join(' '); };
    const body = F().shapes.map(s => { const t = tf(s); return t ? `<g transform="${t}">${d(s)}</g>` : d(s); }).join('');
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}">` + (defs2.length ? '<defs>' + defs2.join('') + '</defs>' : '') + body + '</svg>'; }
  async function toVideo() {
    keepNow(); if (A.frames.length === 1 && !camOn()) { const c = await frameCanvas(F(), true); ctx.goStudio('video'); ctx.videoAdd({ kind: 'image', data: c.toDataURL('image/jpeg', .92), name: 'Drawing' }); return; }
    if (!window.MediaRecorder) return ctx.toast('This browser cannot make a video clip from frames.'); ctx.toast('Making your animation into a clip…');
    const cs = await Promise.all(A.frames.map(f => frameCanvas(f, true))), c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'); x.drawImage(cs[0], 0, 0);
    const type = ctx.video.pickType(), rec = new MediaRecorder(c.captureStream(30), type ? { mimeType: type } : {}), chunks = []; rec.ondataavailable = e => e.data.size && chunks.push(e.data);
    const P = camOn() ? camPlan(cs.length, A.fps, A.cam) : null, loops = Math.max(1, Math.ceil(2 / (cs.length / A.fps))), totalF = P ? P.n : cs.length * loops; let i = 0;
    rec.onstop = () => { ctx.goStudio('video'); ctx.videoAdd({ kind: 'video', blob: new Blob(chunks, { type: rec.mimeType || 'video/webm' }), name: 'Animation', dur: totalF / A.fps }); };
    rec.start(100); const iv = setInterval(() => { if (i >= totalF) { clearInterval(iv); setTimeout(() => rec.stop(), 150); return; } if (P) { const st = P.at(i); shoot(x, cs[st.frame], W, H, A.cam, st.u, st.t); } else x.drawImage(cs[i % cs.length], 0, 0); i++; }, 1000 / A.fps);
  }
  async function toWorld() { const b = await png(); ctx.goStudio('world'); ctx.importFiles([new File([b], 'drawing.png', { type: 'image/png' })]); ctx.toast('Your drawing is now a picture in your world.'); }
  async function toBoard() { keepNow(); const c = await frameCanvas(F(), true), b = ctx.project.board || (ctx.project.board = { items: [], view: { x: -400, y: -300, z: 1 } }); b.items.push({ id: uid(), t: 'img', src: c.toDataURL('image/jpeg', .9), x: b.view.x + 120, y: b.view.y + 100, w: 480, h: Math.round(480 * H / W) }); ctx.goStudio('board'); ctx.toast('Your drawing is on the whiteboard.'); }
  function plugin(p) { snap(); const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'); p.run(x, L().c, W, H); L().g.clearRect(0, 0, W, H); L().g.drawImage(c, 0, 0); keep(); draw(); }

  /* ---------- screen ---------- */
  const top = h('div', { class: 'st-top' }), opts = h('div', { class: 'ar-opts' }), stage = h('div', { class: 'ar-stage nx-stage nx-scan', 'data-hud': '' }, view, cursor);
  root.append(top, h('div', { class: 'bd-body' }, h('div', { class: 'ar-main' }, opts, stage, h('div', { class: 'ar-strip nx-dock' }, thumbs, h('div', { class: 'ar-fbtns' })))), h('div', { class: 'nx-status', role: 'status', 'aria-label': 'Art status' }));
  let curXY = null, statT = 0;
  const TOOLNAME = id => (TOOLS[id] || [0, id])[1];
  const status = () => { if (!open || !A) return; ctx.status && ctx.status('art', [{ k: 'TOOL', v: TOOLNAME(tool) }, { k: 'ZOOM', v: Math.round(zoom * 100) + '%' }, { k: 'X Y', v: curXY ? Math.round(curXY[0]) + ', ' + Math.round(curXY[1]) : '–' }, { k: 'PAGE', v: W + ' × ' + H }, { k: 'LAYER', v: mode === 'paint' && L() ? L().name : 'Vector shapes' }, { k: 'FRAME', v: (A.cur + 1) + ' / ' + A.frames.length }]); };
  const statusSoon = () => { if (!statT) statT = setTimeout(() => { statT = 0; status(); }, 80); };
  view.addEventListener('pointermove', e => { curXY = at(e); statusSoon(); }); view.addEventListener('pointerleave', () => { curXY = null; statusSoon(); });
  const btn = (label, fn, title, cls) => h('button', { class: cls || '', title: title || label, onclick: fn }, label);
  const ibtn = (icn, label, fn, cls) => h('button', { class: 'fp-ib ' + (cls || ''), title: label, 'aria-label': label, onclick: fn }, ic(icn));

  // the floating tool palette, Brushes panel and Layers panel
  const palBody = h('div', { class: 'tp-tools', role: 'toolbar', 'aria-label': 'Tools', 'aria-orientation': 'vertical' });
  const pal = floating(stage, 'tools', 'Tools', palBody, { x: 10, y: 10 });
  const brBody = h('div', { class: 'br-body' }), brPanel = floating(stage, 'brushes', 'Brushes', brBody, { x: -270, y: 10, hidden: true });
  const lyBody = h('div', { class: 'ly-body' }), lyPanel = floating(stage, 'layers', 'Layers', lyBody, { x: -10, y: 10 });
  pal.el.classList.add('nx-rail', 'nx-panel'); [brPanel, lyPanel].forEach(p2 => p2.el.classList.add('nx-inspector', 'nx-panel')); [pal, brPanel, lyPanel].forEach(p2 => p2.el.querySelector('.fp-head')?.classList.add('nx-head'));
  // every tool: icon, name, shortcut. Tools that share a slot sit in a group with a flyout, as in Photoshop and SketchUp.
  const TOOLS = { pmove: ['move', 'Move', 'V'], marquee: ['marquee', 'Rectangle select', 'M'], emarq: ['emarq', 'Ellipse select', 'M'], lasso: ['lasso', 'Lasso', 'L'], plasso: ['plasso', 'Polygon lasso', 'L'], wand: ['wand', 'Magic wand', 'W'], qsel: ['qsel', 'Quick selection', 'W'], crop: ['crop', 'Crop', 'C'],
    brush: ['brush', 'Brush', 'B'], eraser: ['eraser', 'Eraser', 'E'], clone: ['clone', 'Clone stamp', 'S'], heal: ['heal', 'Spot healing', 'J'], smudge: ['smudge', 'Smudge', 'R'], blur: ['blur', 'Blur', 'R'], sharpen: ['sharpen', 'Sharpen', 'R'], dodge: ['dodge', 'Dodge (lighten)', 'O'], burn: ['burn', 'Burn (darken)', 'O'],
    fill: ['fill', 'Paint bucket', 'G'], gradient: ['gradient', 'Gradient', 'G'], pick: ['pick', 'Eyedropper', 'I'], hand: ['hand', 'Hand', 'H'], zoom: ['zoom', 'Zoom (Alt-click zooms out)', 'Z'],
    move: ['select', 'Select and move', 'V'], node: ['node', 'Edit points', 'A'], rect: ['rect', 'Rectangle', 'U'], ellipse: ['ellipse', 'Ellipse', 'U'], line: ['line', 'Line', 'U'], poly: ['pen', 'Pen', 'P'], text: ['text', 'Text', 'T'] };
  const PAINT_GROUPS = [['pmove'], ['marquee', 'emarq'], ['lasso', 'plasso'], ['wand', 'qsel'], ['crop'], ['pick'], ['brush'], ['eraser'], ['clone'], ['heal'], ['smudge', 'blur', 'sharpen'], ['dodge', 'burn'], ['fill', 'gradient'], ['hand'], ['zoom']];
  const VECTOR_GROUPS = [['move', 'node'], ['rect', 'ellipse', 'line'], ['poly'], ['text'], ['hand'], ['zoom']];
  const groupsNow = () => mode === 'paint' ? PAINT_GROUPS : VECTOR_GROUPS, gcur = {};
  // The shell's floating tool rail already offers Move, Brush, Eraser, Eyedropper and Text, so the column only keeps what the rail does not have. Without the rail the full column is shown.
  const RAILED = ['pmove', 'pick', 'brush', 'eraser', 'text'];
  const railOn = () => { try { return !!(ctx.hud && ctx.tools && ctx.tools.list && ctx.tools.list('art').filter(t => t.kind === 'mode').length > 1); } catch (e) { return false; } };
  const columnGroups = () => (railOn() ? groupsNow().filter(g => !(g.length === 1 && RAILED.includes(g[0]))) : groupsNow());
  const shown = g => g.includes(tool) ? tool : gcur[g[0]] || g[0];
  let fly = null;
  const closeFly = () => { if (fly) { fly.remove(); fly = null; } };
  function openFly(g, btnEl) { closeFly(); const sr = stage.getBoundingClientRect(), br = btnEl.getBoundingClientRect();
    fly = h('div', { class: 'tp-fly', role: 'menu', 'aria-label': 'Tools' }, g.map(id => h('button', { role: 'menuitemradio', 'aria-checked': String(id === tool), class: id === tool ? 'on' : '', onclick: () => { closeFly(); setTool(id); } }, h('i', { class: 'tp-chk' }, id === tool ? '✓' : ''), ic(TOOLS[id][0]), h('span', null, TOOLS[id][1]), h('kbd', null, TOOLS[id][2]))));
    stage.append(fly); fly.style.left = (br.right - sr.left + 6) + 'px'; fly.style.top = Math.min(br.top - sr.top, sr.height - fly.offsetHeight - 6) + 'px'; fly.querySelector('button').focus(); }
  window.addEventListener('pointerdown', e => { if (fly && !fly.contains(e.target)) closeFly(); }, true);
  const setTool = id => { const g = groupsNow().find(x => x.includes(id)); if (g) gcur[g[0]] = id; tool = id; poly = null; plz = null; if (id !== 'crop') cropR = null; cursor.hidden = true; bar(); draw(); };
  function palette() {
    const slot = g => { const id = shown(g), [icn, name, key] = TOOLS[id], more = g.length > 1; let hold = 0;
      return h('button', { class: (g.includes(tool) ? 'on' : '') + (more ? ' more' : ''), 'aria-pressed': String(g.includes(tool)), 'aria-haspopup': more ? 'menu' : null, 'data-tip': name + '  ' + key + (more ? '\nHold or right-click for ' + (g.length - 1) + ' more' : ''), 'aria-label': name + ', shortcut ' + key + (more ? ', has more tools' : ''),
        onclick: e => { if (e.detail === 0 && more && g.includes(tool)) return openFly(g, e.currentTarget); setTool(id); }, oncontextmenu: e => { if (!more) return; e.preventDefault(); openFly(g, e.currentTarget); },
        onpointerdown: e => { if (!more) return; const t = e.currentTarget; hold = setTimeout(() => openFly(g, t), 450); }, onpointerup: () => clearTimeout(hold), onpointerleave: () => clearTimeout(hold),
        onkeydown: e => { if (more && (e.key === 'ArrowRight' || e.key === 'ArrowDown' && e.altKey)) { e.preventDefault(); openFly(g, e.currentTarget); } } }, ic(icn)); };
    const groups = [h('div', { class: 'tp-group tp-grid' }, columnGroups().map(slot))];
    const chips = h('div', { class: 'tp-colors' }, h('label', { class: 'tp-fg', 'data-tip': 'Paint colour. Drag it onto the page to fill an area (ColorDrop).', style: 'background:' + color, onpointerdown: colorDrop }, h('input', { type: 'color', value: color, 'aria-label': 'Paint colour', oninput: e => { color = e.target.value; palette(); }, onchange: () => { remember(color); bar(); } })),
      h('label', { class: 'tp-bg', 'data-tip': 'Second colour', style: 'background:' + color2 }, h('input', { type: 'color', value: color2, 'aria-label': 'Second colour', oninput: e => { color2 = e.target.value; palette(); } })),
      h('button', { class: 'tp-swap', 'data-tip': 'Swap colours  X', 'aria-label': 'Swap colours', onclick: () => { [color, color2] = [color2, color]; bar(); } }, ic('swap')));
    // Procreate-style sidebar: brush size and opacity on two upright sliders, the eyedropper, undo and redo
    const b = BRUSHY.includes(tool) && mode === 'paint' ? B() : null;
    const vs = (label, val, min, max, step, set, fmt) => h('label', { class: 'tp-vs', 'data-tip': label }, h('input', { type: 'range', min, max, step, value: val, 'aria-label': label, oninput: e => { set(+e.target.value); e.target.parentNode.lastChild.textContent = fmt(+e.target.value); cursorSize(); }, onchange: () => { saveBrush(b, defs[b.id]); bar(); } }), h('small', null, fmt(val)));
    const side = h('div', { class: 'tp-group tp-side' }, b ? [vs('Brush size', b.size, 1, 300, 1, v => { b.size = v; size = v; }, v => Math.round(v)), h('button', { 'data-tip': 'Eyedropper  I, or Alt-click', 'aria-label': 'Eyedropper', onclick: () => setTool('pick') }, ic('pick')), vs('Brush opacity', b.opacity, .01, 1, .01, v => { b.opacity = v; }, v => Math.round(v * 100) + '%')] : null,
      h('button', { 'data-tip': 'Undo  Ctrl+Z, two-finger tap', 'aria-label': 'Undo', onclick: doUndo }, ic('undo')), h('button', { 'data-tip': 'Redo  Ctrl+Shift+Z, three-finger tap', 'aria-label': 'Redo', onclick: doRedo }, ic('redo')));
    palBody.replaceChildren(...groups, chips, side, h('div', { class: 'tp-group' }, h('button', { class: brPanel.shown ? 'on' : '', 'data-tip': 'Brushes panel  F5', 'aria-label': 'Brushes panel', 'aria-pressed': String(brPanel.shown), onclick: () => { brPanel.toggle(); palette(); } }, ic('brushes')), h('button', { class: lyPanel.shown ? 'on' : '', 'data-tip': 'Layers panel  F7', 'aria-label': 'Layers panel', 'aria-pressed': String(lyPanel.shown), onclick: () => { lyPanel.toggle(); palette(); } }, ic('layers')),
      h('button', { 'data-tip': 'Place image  Ctrl+V pastes', 'aria-label': 'Place image', onclick: () => fileIn.click() }, ic('image')), h('button', { 'data-tip': 'Hide interface  Tab', 'aria-label': 'Hide interface', onclick: toggleBare }, ic('full'))));
  }
  const pvCache = new Map();
  function brushPanel() {
    const cur = B(), groups = [...new Set(brushes.map(b => b.group))];
    const lib = h('div', { class: 'br-lib', role: 'listbox', 'aria-label': 'Brush library' }, groups.map(g => [h('div', { class: 'br-group' }, g), ...brushes.filter(b => b.group === g).map(b => {
      const k = b.id + JSON.stringify([b.size, b.flow, b.hard, b.spacing, b.opacity, b.scatter, b.angle]); if (!pvCache.has(k)) pvCache.set(k, preview(b, '#e0e6ff'));
      return h('button', { class: 'br-item' + (b === cur ? ' on' : ''), role: 'option', 'aria-selected': String(b === cur), onclick: () => useBrush(b) }, pvCache.get(k).cloneNode ? (() => { const c = pvCache.get(k), cc = document.createElement('canvas'); cc.width = c.width; cc.height = c.height; cc.style.cssText = c.style.cssText; cc.getContext('2d').drawImage(c, 0, 0); return cc; })() : null, h('span', null, b.name)); })]).flat());
    const sl = (label, key, min, max, step, fmt) => h('label', { class: 'br-sl' }, h('span', null, label), h('input', { type: 'range', min, max, step, value: cur[key], 'aria-label': label, oninput: e => { cur[key] = +e.target.value; e.target.nextSibling.textContent = fmt(cur[key]); if (key === 'size') size = cur.size; }, onchange: () => { saveBrush(cur, defs[cur.id]); brushPanel(); bar(); } }), h('em', null, fmt(cur[key])));
    const pct = v => Math.round(v * 100) + '%', px = v => Math.round(v) + ' px', num = v => String(Math.round(v));
    const ck = (label, key) => h('label', { class: 'br-ck' }, h('input', { type: 'checkbox', checked: !!cur[key], onchange: e => { cur[key] = e.target.checked; saveBrush(cur, defs[cur.id]); } }), label);
    brBody.replaceChildren(lib, h('div', { class: 'br-set' }, h('b', null, cur.name),
      sl('Size', 'size', 1, 300, 1, px), sl('Opacity', 'opacity', .01, 1, .01, pct), sl('Flow', 'flow', .01, 1, .01, pct), sl('Hardness', 'hard', 0, 1, .01, pct), sl('Spacing', 'spacing', 1, 100, 1, v => Math.round(v) + '%'), sl('StreamLine', 'smooth', 0, 95, 1, v => Math.round(v) + '%'),
      sl('Scatter', 'scatter', 0, 1, .01, pct), sl('Size jitter', 'jitter', 0, 1, .01, pct), cur.tip === 'flat' ? sl('Angle', 'angle', 0, 180, 1, v => Math.round(v) + '°') : null,
      h('div', { class: 'br-cks' }, ck('Pressure changes size', 'pSize'), ck('Pressure changes opacity', 'pOpacity'), ck('Pen tilt shades (wider, lighter)', 'pTilt')),
      h('label', { class: 'br-sl', title: 'How hard you need to press. Left: light touch gives a full mark. Right: you need to press firmly.' }, h('span', null, 'Pen pressure'), h('input', { type: 'range', min: .4, max: 2.5, step: .05, value: pcurve, 'aria-label': 'Pen pressure curve', oninput: e => { pcurve = +e.target.value; e.target.nextSibling.textContent = pcurve < .85 ? 'Light' : pcurve > 1.2 ? 'Firm' : 'Normal'; localStorage.setItem('nexus.art.pcurve', pcurve); } }), h('em', null, pcurve < .85 ? 'Light' : pcurve > 1.2 ? 'Firm' : 'Normal')),
      h('button', { class: 'br-reset', onclick: () => { Object.assign(cur, defs[cur.id]); saveBrush(cur, defs[cur.id]); brushPanel(); bar(); } }, 'Reset brush')));
  }
  /* ---------- masks, live effects and adjustment layers: the commands ---------- */
  const fxClone = v => JSON.parse(JSON.stringify(v || []));
  const fxDefaults = d => Object.fromEntries(d.ctl.map(c => [c[0], c[4]]));
  const fxNorm = list => (list || []).filter(f => f && fxDef(f.id)).map(f => ({ id: f.id, on: f.on !== false, o: { ...fxDefaults(fxDef(f.id)), ...(f.o || {}) } }));
  // Lightroom-style looks, built from the adjustments above, so every slider stays editable afterwards.
  const FX_PRESETS = [
    ['Warm film', [{ id: 'basic', o: { hl: -25, sh: 20, bl: 10 } }, { id: 'temp', o: { t: 22, g: 4 } }, { id: 'curve', o: { sh: 18, dk: 4, lt: 4, hl: -12 } }]],
    ['Cool night', [{ id: 'basic', o: { ev: -4, hl: -10, sh: 10, bl: -10 } }, { id: 'split', o: { hh: 200, hs: 20, sh: 230, ss: 45, bal: -20 } }]],
    ['Punchy', [{ id: 'curve', o: { sh: -20, dk: -12, lt: 14, hl: 10 } }, { id: 'hsl', o: { v: 35, s: 12 } }]],
    ['Faded matte', [{ id: 'curve', o: { sh: 60, dk: 10, hl: -25 } }, { id: 'hsl', o: { s: -25 } }]],
    ['Golden hour', [{ id: 'split', o: { hh: 38, hs: 45, sh: 260, ss: 20, bal: 20 } }, { id: 'basic', o: { ev: 2, hl: -30, sh: 25 } }]],
    ['Noir', [{ id: 'bw', o: { r: 40, g: 45, b: 15 } }, { id: 'curve', o: { sh: -30, dk: -15, lt: 15, hl: 20 } }]]];
  const myPresets = () => { try { const v = JSON.parse(localStorage.getItem('nexus.art.fxpresets') || '[]'); return Array.isArray(v) ? v.filter(p => p && p.name && Array.isArray(p.fx)) : []; } catch (e) { return []; } };
  const fxClip = () => { try { return JSON.parse(localStorage.getItem('nexus.art.fxclip') || 'null'); } catch (e) { return null; } };
  function addMask(fromSel) { const l = L(); snapAll(); if (!maskC(l)) mkMask(l, !(fromSel && msel)); if (fromSel && msel) { const g = maskC(l).getContext('2d'); g.clearRect(0, 0, W, H); g.fillStyle = '#ffffff'; g.fill(selPath(), 'evenodd'); msel = null; }
    l.dirty = true; keep(); draw(); bar(); if (!fromSel) ctx.toast('Mask added. Turn on "Paint on mask", then use the Eraser to hide and the Brush to show.'); }
  const maskFromSel = () => addMask(true);
  function toggleMaskEdit() { const l = L(); if (!maskC(l)) return; swapMask(l); if (l.med) { if (mode !== 'paint') { mode = 'paint'; sel = null; } if (!BRUSHY.includes(tool) && !SELTOOLS.includes(tool) && tool !== 'fill' && tool !== 'gradient') tool = 'brush'; }
    gen++; draw(); bar(); ctx.toast(l.med ? 'Painting on the mask. The Brush shows the layer, the Eraser hides it. Red marks what is hidden.' : 'Back to painting the layer itself.'); }
  function invertMask() { const l = L(), M = maskC(l); if (!M) return; snapAll(); const g = M.getContext('2d'), im = g.getImageData(0, 0, W, H), d = im.data; for (let i = 0; i < d.length; i += 4) { d[i] = d[i + 1] = d[i + 2] = 255; d[i + 3] = 255 - d[i + 3]; } g.putImageData(im, 0, 0); l.dirty = true; keep(); draw(); bar(); }
  function dropMask(apply) { const l = L(); if (!maskC(l)) return; snapAll(); if (l.med) swapMask(l); if (apply && !l.adj) { l.g.save(); l.g.globalCompositeOperation = 'destination-in'; l.g.drawImage(l.mk, 0, 0); l.g.restore(); } l.mk = null; l.mg = null; l.mpng = null; l.dirty = true; keep(); draw(); bar(); }
  // The settings of one live effect or adjustment layer. You see the change on the page as you move a slider; Cancel puts it back.
  function fxDialog(l, f, fresh, onCancel) { const d = fxDef(f.id); if (!d) return; if (!fresh) snapAll(); const was = JSON.stringify(f.o); let t = 0;
    const later = () => { clearTimeout(t); t = setTimeout(() => { gen++; l._at = 0; l.dirty = true; draw(); }, 30); };
    const rows = d.ctl.map(([k, label, min, max]) => h('label', { class: 'vd-row' }, h('span', null, label), h('input', { type: 'range', min, max, step: 1, value: f.o[k] ?? 0, 'aria-label': label, oninput: e => { f.o[k] = +e.target.value; e.target.nextSibling.textContent = String(f.o[k]); later(); } }), h('em', null, String(f.o[k] ?? 0))));
    let done = false; const close = ok => { if (done) return; done = true; clearTimeout(t); if (!ok) { undo.pop(); tellHist(); if (onCancel) onCancel(); else f.o = JSON.parse(was); } gen++; l._at = 0; l.dirty = true; keep(); draw(); bar(); ctx.closeModal(); };
    ctx.modal(h('div', { class: 'ar-live' }, h('h3', null, d.name), h('p', { class: 'hint' }, l.adj ? 'An adjustment layer: it changes every layer below it and never touches their pixels. Change it again whenever you like.' : 'A live effect on "' + l.name + '": the pixels stay as they are, so you can change or switch it off later.'), ...rows,
      h('div', { class: 'btns' }, h('button', { class: 'primary', onclick: () => close(true) }, 'Done'), h('button', { onclick: () => close(false) }, 'Cancel'))));
    later(); }
  function addFx(id) { const d = fxDef(id), l = L(); if (!d) return; if (l.adj) return ctx.toast('An adjustment layer already changes everything below it.'); snapAll(); const f = { id, on: true, o: fxDefaults(d) }; l.fx.push(f); gen++; keep(); draw(); bar();
    if (d.ctl.length) fxDialog(l, f, true, () => { l.fx = l.fx.filter(q => q !== f); }); }
  function addAdjLayer(id) { const d = fxDef(id); if (!d) return; if (layers.length >= MAXL) return ctx.toast('A frame can have up to ' + MAXL + ' layers.'); if (mode !== 'paint') { mode = 'paint'; sel = null; } snapAll();
    const l = mkLayer({ name: d.name, adj: { id, o: fxDefaults(d) } }); mkMask(l, true); swapMask(l); layers.splice(li + 1, 0, l); li++; if (!BRUSHY.includes(tool)) tool = 'brush'; keep(); draw(); bar();
    if (d.ctl.length) fxDialog(l, l.adj, true, () => { const i = layers.indexOf(l); if (i >= 0) { layers.splice(i, 1); li = Math.max(0, Math.min(li, layers.length) - 1); } }); }
  function setFx(list, note) { const l = L(); if (l.adj) return ctx.toast('Pick a picture layer: adjustment layers have one setting of their own.'); snapAll(); l.fx = fxNorm(list); gen++; keep(); draw(); bar(); if (note) ctx.toast(note); }
  async function fxAllFrames() { const l = L(), fx = fxClone(l.fx), idx = li, id = l.id, here = A.cur; if (A.frames.length < 2) return ctx.toast('This drawing has one frame.');
    snapFrames(); keepNow(); const loaded = async () => { for (let n = 0; n < 100 && pend; n++) await new Promise(r => setTimeout(r, 40)); }; let n = 0;
    for (let i = 0; i < A.frames.length; i++) { if (i === here) continue; show(i); await loaded(); const t = layers.find(q => q.id === id) || layers[Math.min(idx, layers.length - 1)]; if (!t || t.adj) continue; t.fx = fxClone(fx); t.dirty = true; gen++; saveFrame(); n++; }
    show(here); ctx.project.art = A; bus.emit('changed'); bar(); ctx.toast('Live effects copied to ' + n + ' other frame' + (n === 1 ? '' : 's') + '.'); }
  function fxPanel(l) {
    const sec = (title, ...kids) => h('div', { class: 'ly-sec' }, h('b', { class: 'ly-sec-t' }, title), ...kids), chips = (...k) => h('div', { class: 'ly-chips' }, ...k), chip = (label, fn, title) => btn(label, fn, title, 'ly-chip');
    const hasM = !!maskC(l);
    const maskSec = sec('Mask', chips(...(hasM ? [h('button', { class: 'ly-chip' + (l.med ? ' on' : ''), 'aria-pressed': String(l.med), title: 'Paint on the mask: the Brush shows the layer, the Eraser hides it', onclick: toggleMaskEdit }, 'Paint on mask'),
        chip('Invert', invertMask, 'Swap what is shown and what is hidden'), msel ? chip('From selection', maskFromSel, 'Show only what is selected') : null,
        l.adj ? null : chip('Apply', () => dropMask(true), 'Erase the hidden parts for good and remove the mask'), chip('Delete', () => dropMask(false), 'Remove the mask and show the whole layer')]
      : [chip('Add mask', () => addMask(false), 'Hide parts of this layer without erasing them'), msel ? chip('Mask from selection', maskFromSel, 'Show only what is selected') : null])));
    if (l.adj) { const d = fxDef(l.adj.id); return [sec('Adjustment layer', h('p', { class: 'ly-note' }, (d ? d.name : 'This adjustment') + ' changes every layer below it. Paint its mask to choose where.'), d && d.ctl.length ? chips(chip('Edit settings…', () => fxDialog(l, l.adj, false), 'Change the adjustment')) : null), maskSec]; }
    const rows = l.fx.map(f => { const d = fxDef(f.id); return h('div', { class: 'ly-fxrow', role: 'listitem' },
      h('input', { type: 'checkbox', checked: f.on !== false, 'aria-label': 'Use ' + (d ? d.name : f.id), onchange: e => { snapAll(); f.on = e.target.checked; gen++; keep(); draw(); } }),
      h('span', { class: 'ly-fxname' }, d ? d.name : f.id), d && d.ctl.length ? chip('Edit', () => fxDialog(l, f, false), 'Change ' + (d ? d.name : 'this effect')) : null,
      ibtn('trash', 'Remove ' + (d ? d.name : 'this effect'), () => { snapAll(); l.fx = l.fx.filter(q => q !== f); gen++; keep(); draw(); bar(); })); });
    const addSel = h('select', { class: 'ly-add', 'aria-label': 'Add a live effect to this layer', onchange: e => { const v = e.target.value; e.target.value = ''; if (v) addFx(v); } }, h('option', { value: '' }, 'Add live effect…'),
      h('optgroup', { label: 'Adjustments' }, ADJUST.map(d => h('option', { value: d.id }, d.name))), h('optgroup', { label: 'Filters' }, FILTERS.map(d => h('option', { value: d.id }, d.name))));
    const mine = myPresets(), preSel = h('select', { class: 'ly-add', 'aria-label': 'Presets', onchange: async e => { const v = e.target.value; e.target.value = ''; if (!v) return;
        if (v === 'save') { const n = await askPrompt(ctx, 'Save as a preset', { label: 'Preset name', value: 'My look', maxLength: 30 }); if (!n || !n.trim()) return; const all = myPresets().filter(p => p.name !== n.trim()); all.push({ name: n.trim().slice(0, 30), fx: fxClone(l.fx) }); localStorage.setItem('nexus.art.fxpresets', JSON.stringify(all.slice(-24))); bar(); ctx.toast('Preset saved. It is in the Presets list on every drawing.'); return; }
        if (v === 'forget') { localStorage.removeItem('nexus.art.fxpresets'); bar(); return ctx.toast('Your saved presets are removed.'); }
        const [kind, i] = v.split(':'), pr = kind === 'b' ? FX_PRESETS[+i] : mine[+i]; if (pr) setFx(kind === 'b' ? pr[1] : pr.fx, (kind === 'b' ? pr[0] : pr.name) + ' applied. Every slider stays editable.'); } },
      h('option', { value: '' }, 'Presets…'), h('optgroup', { label: 'Looks' }, FX_PRESETS.map((p, i) => h('option', { value: 'b:' + i }, p[0]))), mine.length ? h('optgroup', { label: 'Mine' }, mine.map((p, i) => h('option', { value: 'm:' + i }, p.name))) : null,
      h('optgroup', { label: 'Manage' }, l.fx.length ? h('option', { value: 'save' }, 'Save these effects as a preset…') : null, mine.length ? h('option', { value: 'forget' }, 'Remove my saved presets') : null));
    const clip = fxClip();
    return [sec('Live effects', rows.length ? h('div', { class: 'ly-fx', role: 'list', 'aria-label': 'Live effects, applied top to bottom' }, rows) : h('p', { class: 'ly-note' }, 'Effects you add here stay editable: the layer\'s pixels are never changed.'),
        h('div', { class: 'ly-chips' }, addSel, preSel),
        chips(l.fx.length ? chip('Copy edits', () => { localStorage.setItem('nexus.art.fxclip', JSON.stringify(l.fx)); bar(); ctx.toast('Edits copied. Paste them on another layer or frame, or on a picture in Design.'); }, 'Copy these live effects') : null,
          clip && clip.length ? chip('Paste edits', () => setFx(clip, 'Edits pasted.'), 'Put the copied live effects on this layer') : null,
          l.fx.length && A.frames.length > 1 ? chip('Every frame', fxAllFrames, 'Give this layer the same live effects on every frame (batch apply)') : null)),
      maskSec]; }

  function layerList() {
    if (!open) return; const l = L(); if (!l) return;
    const rows = layers.map((x, i) => { const th = h('canvas', { width: 64, height: 36, class: 'ly-th' }); const tg2 = th.getContext('2d'); tg2.fillStyle = '#fff'; tg2.fillRect(0, 0, 64, 36); if (x.adj) { tg2.fillStyle = '#222'; tg2.beginPath(); tg2.arc(32, 18, 12, Math.PI / 2, Math.PI * 1.5); tg2.fill(); tg2.strokeStyle = '#222'; tg2.lineWidth = 2; tg2.beginPath(); tg2.arc(32, 18, 12, 0, Math.PI * 2); tg2.stroke(); } else tg2.drawImage(pixC(x), 0, 0, 64, 36);
      const mth = maskC(x) ? h('canvas', { width: 32, height: 18, class: 'ly-mth' + (x.med ? ' on' : ''), title: x.med ? 'Mask (painting on it now)' : 'Mask' }) : null; if (mth) { const mg2 = mth.getContext('2d'); mg2.fillStyle = '#000'; mg2.fillRect(0, 0, 32, 18); mg2.globalCompositeOperation = 'destination-out'; mg2.drawImage(maskC(x), 0, 0, 32, 18); mg2.globalCompositeOperation = 'destination-over'; mg2.fillStyle = '#fff'; mg2.fillRect(0, 0, 32, 18); }
      return h('div', { class: 'ly-row' + (i === li ? ' on' : ''), role: 'option', 'aria-selected': String(i === li), onclick: e => { if (e.target.closest('.ly-eye')) return; li = i; bar(); draw(); } },
        h('button', { class: 'ly-eye', title: x.vis ? 'Hide layer' : 'Show layer', 'aria-label': (x.vis ? 'Hide ' : 'Show ') + x.name, onclick: () => { x.vis = !x.vis; x.dirty = true; keep(); draw(); } }, ic(x.vis ? 'eye' : 'eyeOff')), th, mth,
        h('span', { class: 'ly-name', title: 'Double-click to rename', ondblclick: async () => { const n = await askPrompt(ctx, 'Rename layer', { label: 'Layer name', value: x.name, maxLength: 40 }); if (n && n.trim()) { x.name = n.trim().slice(0, 40); keep(); } } }, x.name), x.fx && x.fx.some(f => f.on !== false) ? h('i', { class: 'ly-badge', title: 'Live effects: ' + x.fx.filter(f => f.on !== false).map(f => (fxDef(f.id) || {}).name).join(', ') }, 'fx') : null, x.adj ? h('i', { class: 'ly-badge', title: 'Adjustment layer' }, 'adj') : null, x.d3 ? h('button', { class: 'ly-badge ly-3d', title: 'Edit this 3D layer: turn it, restyle it, change the light', 'aria-label': 'Edit 3D layer ' + x.name, onclick: e => { e.stopPropagation(); edit3d(x); } }, '3D') : null, x.lock ? h('i', { class: 'ly-lock', title: 'Transparent pixels are locked' }, ic('lock')) : null); }).reverse();
    lyBody.replaceChildren(
      h('div', { class: 'ly-props' }, h('label', null, h('span', null, 'Opacity'), h('input', { type: 'range', min: 0, max: 1, step: .01, value: l.op, 'aria-label': 'Layer opacity', oninput: e => { l.op = +e.target.value; e.target.nextSibling.textContent = Math.round(l.op * 100) + '%'; draw(); }, onchange: () => keep() }), h('em', null, Math.round(l.op * 100) + '%')),
        h('label', null, h('span', null, 'Blend'), h('select', { 'aria-label': 'Blend mode', onchange: e => { l.blend = e.target.value; keep(); draw(); } }, BLENDS.map(([v, n]) => h('option', { value: v, selected: v === l.blend }, n)))),
        h('label', { class: 'br-ck', title: 'Paint only where this layer already has colour (Procreate calls it Alpha Lock)' }, h('input', { type: 'checkbox', checked: l.lock, onchange: e => { l.lock = e.target.checked; keep(); } }), 'Lock transparent pixels')),
      h('div', { class: 'ly-list', role: 'listbox', 'aria-label': 'Layers, top first' }, rows),
      h('div', { class: 'ly-btns' }, ibtn('plus', 'New layer (Ctrl+Shift+N)', () => addLayer()), ibtn('cube', 'New 3D layer: a shape or a world object drawn as art', add3dLayer), ibtn('copy', 'Duplicate layer (Ctrl+J)', () => addLayer(L())), ibtn('merge', 'Merge down (Ctrl+Shift+E)', mergeDown), ibtn('up', 'Move layer up', () => moveLayer(1)), ibtn('down', 'Move layer down', () => moveLayer(-1)), ibtn('trash', 'Delete layer', delLayer)),
      h('div', { class: 'ly-btns ly-adjrow' }, h('select', { class: 'ly-add', 'aria-label': 'New adjustment layer', onchange: e => { const v = e.target.value; e.target.value = ''; if (v) addAdjLayer(v); } }, h('option', { value: '' }, 'New adjustment layer…'), ADJUST.filter(d => d.ctl.length).map(d => h('option', { value: d.id }, d.name)))),
      ...fxPanel(l));
  }
  const slider = (label, val, min, max, step, fmt, set) => h('label', { class: 'st-group ar-sl' }, label, h('input', { type: 'range', min, max, step, value: val, 'aria-label': label, oninput: e => { set(+e.target.value); e.target.nextSibling.textContent = fmt(+e.target.value); }, onchange: () => { const b = B(); saveBrush(b, defs[b.id]); brushPanel(); } }), h('span', { class: 'st-num' }, fmt(val)));
  const tail = toolTail(ctx, 'art', { exportLabel: 'Export', exportTitle: 'Save this frame as a PNG picture', onExport: async () => { if (!A) return; if (await ctx.download(name() + '.png', await png())) ctx.toast('Picture saved.'); }, sendItem: () => A ? 'art:frame:' + A.cur : null });
  function bar() {
    if (!A) return;
    top.replaceChildren(ctx.pageTabs('art'), h('div', { class: 'nx-toolbar', role: 'toolbar', 'aria-label': 'Art tools' },
      h('span', { class: 'st-group pages', role: 'group', 'aria-label': 'Way of working' }, [['paint', 'Paint'], ['vector', 'Vector']].map(([k, l]) => h('button', { class: k === mode ? 'on' : '', 'aria-pressed': String(k === mode), title: k === 'paint' ? 'Brushes, layers and pixels' : 'Shapes that stay sharp', onclick: () => { mode = k; tool = k === 'paint' ? 'brush' : 'move'; sel = null; poly = null; bar(); draw(); } }, l))),
      h('span', { class: 'st-group' }, (zoomBtn = h('button', { class: 'ar-zoom', title: 'Zoom: pinch or scroll on the page. Hold Space and drag to move around. Press to fit the page again.', disabled: zoom === 1, onclick: () => { zoom = 1; panX = panY = 0; applyView(); } }, Math.round(zoom * 100) + '%'))),
      h('span', { class: 'st-group' }, h('button', { class: 'ar-page', title: 'Page size, background and layout guides', onclick: () => pageDialog(false) }, ic('page'), W + ' × ' + H)),
      h('span', { class: 'st-group ar-menus' },
        h('select', { 'aria-label': 'Image menu', onchange: e => { const v = e.target.value; e.target.value = ''; imageMenu(v); } }, h('option', { value: '' }, 'Image'), [['place', 'Place image…'], ['mannequin', 'Pose mannequin…'], ['d3', 'New 3D layer…'], ['removebg', 'Remove background…'], ['subject', 'Select subject…'], ['cropsel', 'Crop to selection'], ['page', 'Page size and layout…'], ['trace', 'Trace to vector…'], ['xf', 'Transform layer…'], ['fliph', 'Flip horizontal'], ['flipv', 'Flip vertical'], ['rotr', 'Rotate 90° right'], ['rotl', 'Rotate 90° left'], ['full', 'Hide interface (Tab)'], ['timelapse', 'Time-lapse replay…'], ['proof', (proof === 1 ? '✓ ' : '') + 'Print preview (CMYK soft-proof)'], ['proofw', (proof === 2 ? '✓ ' : '') + 'Print preview with gamut warning']].map(([v, n]) => h('option', { value: v }, n))),
        h('select', { 'aria-label': 'Adjustments menu', onchange: e => { const v = e.target.value; e.target.value = ''; if (v.startsWith('adj:')) return addAdjLayer(v.slice(4)); if (v.startsWith('fx:')) return addFx(v.slice(3)); const d = ADJUST.find(q => q.id === v); if (d) liveDialog(d); } }, h('option', { value: '' }, 'Adjust'),
          h('optgroup', { label: 'Change the pixels' }, ADJUST.map(d => h('option', { value: d.id }, d.name + (d.ctl.length ? '…' : '')))),
          h('optgroup', { label: 'New adjustment layer (editable)' }, ADJUST.filter(d => d.ctl.length).map(d => h('option', { value: 'adj:' + d.id }, d.name + '…'))),
          h('optgroup', { label: 'Live effect on this layer (editable)' }, ADJUST.map(d => h('option', { value: 'fx:' + d.id }, d.name + (d.ctl.length ? '…' : ''))))),
        h('select', { 'aria-label': 'Filters menu', onchange: e => { const v = e.target.value; e.target.value = ''; const d = FILTERS.find(q => q.id === v); if (d) return liveDialog(d); const p = ctx.plugins.art.find(q => q.id === v); if (p) plugin(p); } }, h('option', { value: '' }, 'Filter'), FILTERS.map(d => h('option', { value: d.id }, d.name + '…')), ctx.plugins.art.length ? h('optgroup', { label: 'Plugins' }, ctx.plugins.art.map(p => h('option', { value: p.id }, p.name))) : null)),
      h('span', { class: 'st-spacer' }),
      h('span', { class: 'st-group' }, h('label', { class: 'st-group ar-send' }, h('select', { 'aria-label': 'Send or save', onchange: async e => { const v = e.target.value; e.target.value = ''; if (v === 'video') toVideo(); else if (v === 'world') toWorld(); else if (v === 'board') toBoard(); else if (v === 'png') dl(await png(), name() + '.png'); else if (v === 'print') printDialog(); else if (v === 'svg') { if (F().shapes.length) dl(new Blob([svg()], { type: 'image/svg+xml' }), name() + '.svg'); else ctx.toast('SVG saves vector shapes. Add shapes or use Trace to vector first.'); } } },
        h('option', { value: '' }, 'Send or save…'), h('option', { value: 'video' }, 'Send to Video'), h('option', { value: 'world' }, 'Send to 3D world'), h('option', { value: 'board' }, 'Send to Whiteboard'), h('option', { value: 'png' }, 'Save PNG'), h('option', { value: 'svg' }, 'Save SVG'), h('option', { value: 'print' }, 'Print PDF (bleed, crop marks)…')))),
      tail.slice(1)));
    status(); ctx.tools && ctx.tools.changed && ctx.tools.changed('art');
    // options bar: what the current tool can do, as in Photoshop
    const b = BRUSHY.includes(tool) && mode === 'paint' ? B() : null, pct = v => Math.round(v * 100) + '%';
    const swatches = h('span', { class: 'bd-group bd-colors', role: 'group', 'aria-label': 'Colour' }, [...new Set([...recent, ...(ctx.vars ? ctx.vars.colors() : []), ...INK])].slice(0, 16).map(c => h('button', { class: 'bd-sw' + (c === color ? ' on' : ''), style: 'background:' + c, 'aria-label': 'Colour ' + c, 'aria-pressed': String(c === color), onclick: () => { color = c; if (sel) { snap(); sel.fill = c; keep(); draw(); } bar(); } })));
    const selCmds = mode === 'paint' && (msel || SELTOOLS.includes(tool)) ? h('span', { class: 'st-group' }, btn('All', selectAll, 'Select all (Ctrl+A)'), btn('Subject', () => bgDialog(true), 'Select the main subject with AI'), msel ? [btn('Crop', cropToSel, 'Crop the page to the selection'), btn('Deselect', deselect, 'Ctrl+D'), btn('Invert', invertSel, 'Ctrl+Shift+I'), btn('Clear', clearSel, 'Delete what is inside (Delete)'), btn('Fill', fillSel, 'Fill with the paint colour'), btn('Patch', patchSel, 'Content-aware fill: fill the selection from what is around it'), L() && L().mk ? btn('Mask', () => maskFromSel(), 'Make the layer mask from this selection') : null, btn('To new layer', copySelToLayer, 'Copy what is inside onto a new layer (Ctrl+J)')] : null) : null;
    opts.replaceChildren(...[swatches,
      b ? [h('button', { class: 'ar-brushname', title: 'Open the Brushes panel', onclick: () => { if (!brPanel.shown) { brPanel.toggle(); palette(); } } }, preview(b, '#e0e6ff', 72, 20), b.name),
        slider('Size', b.size, 1, 300, 1, v => Math.round(v) + 'px', v => { b.size = v; size = v; }), slider('Opacity', b.opacity, .01, 1, .01, pct, v => { b.opacity = v; }), slider('Flow', b.flow, .01, 1, .01, pct, v => { b.flow = v; }), slider('StreamLine', b.smooth, 0, 95, 1, v => Math.round(v) + '%', v => { b.smooth = v; }),
        tool === 'brush' ? h('label', { class: 'st-check', title: 'Everything you paint is copied on the other side, like a folded butterfly painting' }, h('input', { type: 'checkbox', checked: mirror, onchange: e => { mirror = e.target.checked; } }), 'Mirror') : null] : null,
      mode === 'paint' && tool === 'fill' ? h('label', { class: 'st-group ar-sl' }, 'Tolerance', h('input', { type: 'range', min: 0, max: 100, value: tolerance, oninput: e => { tolerance = +e.target.value; e.target.nextSibling.textContent = tolerance; } }), h('span', { class: 'st-num' }, String(tolerance))) : null,
      mode === 'paint' && tool === 'gradient' ? h('label', { class: 'st-check', title: 'Fade from the paint colour to see-through instead of to the second colour' }, h('input', { type: 'checkbox', checked: gradClear, onchange: e => { gradClear = e.target.checked; } }), 'Fade to clear') : null,
      mode === 'paint' && (tool === 'wand' || tool === 'qsel') ? [tool === 'wand' ? h('label', { class: 'st-group ar-sl' }, 'Tolerance', h('input', { type: 'range', min: 0, max: 100, value: tolerance, oninput: e => { tolerance = +e.target.value; e.target.nextSibling.textContent = tolerance; } }), h('span', { class: 'st-num' }, String(tolerance))) : null,
        tool === 'wand' ? h('label', { class: 'st-check', title: 'Only pixels touching the one you click' }, h('input', { type: 'checkbox', checked: contiguous, onchange: e => { contiguous = e.target.checked; } }), 'Contiguous') : null,
        h('label', { class: 'st-check', title: 'Look at every visible layer, not just this one' }, h('input', { type: 'checkbox', checked: wandAll, onchange: e => { wandAll = e.target.checked; } }), 'Sample all layers')] : null,
      mode === 'paint' && SELTOOLS.includes(tool) ? h('span', { class: 'ar-hint' }, tool === 'plasso' ? 'Click each corner. Double-click or Enter closes. Shift adds, Alt takes away.' : 'Shift adds to the selection. Alt takes away.') : null,
      mode === 'paint' && tool === 'crop' ? (cropR ? h('span', { class: 'st-group' }, h('span', { class: 'st-num' }, cropR[2] + ' × ' + cropR[3]), btn('Crop', () => applyCrop(), 'Crop the page to the box (Enter)', 'primary'), btn('Cancel', () => { cropR = null; draw(); bar(); }, 'Esc')) : h('span', { class: 'ar-hint' }, 'Drag a box over the part to keep.')) : null,
      mode === 'paint' && tool === 'clone' ? [h('span', { class: 'ar-hint' }, cloneSrc ? 'Paint to copy. Alt-click picks a new source.' : 'Alt-click the spot to copy from.'), h('label', { class: 'st-check', title: 'The source moves with you between strokes' }, h('input', { type: 'checkbox', checked: cloneAligned, onchange: e => { cloneAligned = e.target.checked; cloneOff = null; } }), 'Aligned')] : null,
      selCmds,
      mode === 'vector' ? h('label', { class: 'st-group' }, 'Size', h('input', { type: 'range', min: 2, max: 60, value: size, oninput: e => { size = +e.target.value; } })) : null,
      sel ? h('span', { class: 'st-group ar-shape' },
        sel.t !== 'line' ? btn('No fill', () => { snap(); sel.fill = null; sel.fill2 = null; if (!sel.stroke) { sel.stroke = color; sel.sw2 = 6; } keep(); draw(); }, 'Outline only') : null,
        sel.t !== 'line' ? h('label', { title: 'A second colour: the shape fades from the first colour at the top to this one at the bottom' }, 'Fade to', h('input', { type: 'color', value: sel.fill2 || '#ffffff', 'aria-label': 'Fade to colour', onchange: e => { snap(); if (!sel.fill) sel.fill = color; sel.fill2 = e.target.value; keep(); draw(); } })) : null,
        sel.fill2 ? btn('Solid', () => { snap(); sel.fill2 = null; keep(); draw(); bar(); }, 'Back to one colour') : null,
        sel.t !== 'line' ? h('label', null, 'Outline', h('input', { type: 'color', value: sel.stroke || '#2a2024', 'aria-label': 'Outline colour', onchange: e => { snap(); sel.stroke = e.target.value; if (!sel.sw2) sel.sw2 = 6; keep(); draw(); bar(); } }), h('input', { type: 'range', min: 0, max: 40, value: sel.sw2 || 0, 'aria-label': 'Outline thickness', oninput: e => { sel.sw2 = +e.target.value; if (sel.sw2 && !sel.stroke) sel.stroke = '#2a2024'; draw(); }, onchange: keep })) : null,
        h('label', null, 'Size', h('input', { type: 'range', min: .2, max: 3, step: .05, value: sel.sc || 1, 'aria-label': 'Shape size', oninput: e => { sel.sc = +e.target.value; draw(); }, onchange: keep })),
        h('label', null, 'Turn', h('input', { type: 'range', min: -180, max: 180, step: 1, value: sel.rot || 0, 'aria-label': 'Turn the shape', oninput: e => { sel.rot = +e.target.value; draw(); }, onchange: keep })),
        h('label', null, 'Opacity', h('input', { type: 'range', min: .05, max: 1, step: .05, value: sel.op ?? 1, 'aria-label': 'Shape opacity', oninput: e => { sel.op = +e.target.value; draw(); }, onchange: keep })),
        sel.t === 'path' ? btn(sel.smooth ? 'Straight edges' : 'Curved edges', () => { snap(); sel.smooth = !sel.smooth; keep(); draw(); bar(); }, 'Switch between sharp corners and smooth curves') : null,
        sel.t === 'text' ? btn('Change words', async () => { const it = sel, t = await askPrompt(ctx, 'Change words', { label: 'What should the text say?', value: it.text, maxLength: 80 }); if (t && t.trim() && sel === it) { snap(); it.text = t.slice(0, 80); keep(); draw(); } }) : null,
        btn('Duplicate', () => { snap(); const b2 = JSON.parse(JSON.stringify(sel)); b2.id = uid(); b2.dx = (b2.dx || 0) + 30; b2.dy = (b2.dy || 0) + 30; F().shapes.push(b2); sel = b2; keep(); draw(); bar(); }),
        btn('Centre', () => { snap(); const [x, y, w, hh] = bbox(sel); sel.dx = W / 2 - (x + w / 2); sel.dy = H / 2 - (y + hh / 2); keep(); draw(); }, 'Move to the middle of the page'),
        (() => { const l = F().shapes, i = l.indexOf(sel), above = l[i + 1]; return above && sel.t !== 'line' && sel.t !== 'text' && above.t !== 'line' && above.t !== 'text' ? [btn('Cut out', () => { snap(); toPath(sel); toPath(above); sel.subs.push(...above.subs); sel.rule = 'evenodd'; l.splice(l.indexOf(above), 1); keep(); draw(); bar(); }, 'Use the shape just above this one as a cookie cutter: where they overlap becomes a hole'), btn('Join', () => { snap(); toPath(sel); toPath(above); sel.subs.push(...above.subs); sel.rule = 'nonzero'; l.splice(l.indexOf(above), 1); keep(); draw(); bar(); }, 'Join this shape and the one just above it into one shape')] : null; })(),
        btn('To back', () => { snap(); const l = F().shapes; l.unshift(l.splice(l.indexOf(sel), 1)[0]); keep(); draw(); bar(); }), btn('To front', () => { snap(); const l = F().shapes; l.push(l.splice(l.indexOf(sel), 1)[0]); keep(); draw(); }), btn('Delete shape', () => { snap(); F().shapes = F().shapes.filter(s => s !== sel); sel = null; keep(); draw(); bar(); })) : null].flat(4).filter(Boolean));
    root.querySelector('.ar-fbtns').replaceChildren(btn(playing ? '■ Stop' : '▶ Play', play, 'Play the frames as an animation', playing ? 'danger' : 'run'), btn('+ Frame', () => addFrame(false), 'Add an empty frame after this one'), btn('Copy frame', () => addFrame(true), 'Add a copy of this frame, with its layers, so you can change it a little'), btn('Delete frame', delFrame), btn('Tween…', tweenDlg, 'Make in-between frames that move and morph your vector shapes from this frame to the next'), btn(A.rig && A.rig.bones && A.rig.bones.length ? '🦴 Bones ✓' : '🦴 Bones…', bones, 'Give your drawing a skeleton, pose it and make frames from the poses'), btn((camOn() ? '🎥 Camera ✓' : '🎥 Camera…'), camera, 'A camera that glides, zooms and turns over your drawing while the frames play'), btn('Make seamless…', seamlessDlg, 'Make this layer repeat side by side with no visible join, for parallax layers and backgrounds'), btn('Earlier', () => moveFrame(-1), 'Move this frame one place earlier'), btn('Later', () => moveFrame(1), 'Move this frame one place later'),
      h('label', { class: 'st-check', title: 'Show a faint copy of the frame before, to help you draw the next one' }, h('input', { type: 'checkbox', checked: onion, onchange: e => { onion = e.target.checked; draw(); } }), 'Show last frame'),
      h('label', { class: 'st-group' }, 'Speed', h('input', { type: 'range', min: 2, max: 24, value: A.fps, 'aria-label': 'Frames per second', oninput: e => { A.fps = +e.target.value; e.target.nextSibling.textContent = A.fps + ' fps'; ctx.project.art = A; } }), h('span', { class: 'st-num' }, A.fps + ' fps')));
    fitOpts();
    palette(); brushPanel(); layerList(); view.style.cursor = tool === 'hand' ? 'grab' : tool === 'zoom' ? 'zoom-in' : BRUSHY.includes(tool) && mode === 'paint' ? 'none' : '';
  }
  // Godot-style overflow: whatever does not fit in the options bar folds into a ⋮ menu, keeping its groups
  let optsMore = null;
  function fitOpts() { if (optsMore) { optsMore.btn.remove(); optsMore.pop.remove(); optsMore.items.forEach(el => opts.append(el)); optsMore = null; }
    if (opts.scrollWidth <= opts.clientWidth + 1) return;
    const pop = h('div', { class: 'ar-more-pop', role: 'group', 'aria-label': 'More options', hidden: true }), btn2 = h('button', { class: 'ar-more', 'aria-label': 'More options', 'aria-expanded': 'false', title: 'More options', onclick: e => { e.stopPropagation(); pop.hidden = !pop.hidden; btn2.setAttribute('aria-expanded', String(!pop.hidden)); } }, '⋮');
    opts.append(btn2); const items = [];
    while (opts.scrollWidth > opts.clientWidth + 1 && opts.children.length > 2) { const el = btn2.previousElementSibling; if (!el) break; items.unshift(el); pop.prepend(el); }
    optsMore = { btn: btn2, pop, items }; root.querySelector('.ar-main').append(pop); }
  window.addEventListener('pointerdown', e => { if (optsMore && !optsMore.pop.hidden && !optsMore.pop.contains(e.target) && e.target !== optsMore.btn) { optsMore.pop.hidden = true; optsMore.btn.setAttribute('aria-expanded', 'false'); } }, true);
  new ResizeObserver(() => { if (open) fitOpts(); }).observe(opts);
  const setSize = v => { const b = B(); b.size = Math.max(1, Math.min(300, Math.round(v))); size = b.size; saveBrush(b, defs[b.id]); bar(); };
  window.addEventListener('keydown', e => { if (!open || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || e.target.isContentEditable || (e.target.closest && e.target.closest('[role="slider"]')) || document.querySelector('.nx-ask,.nx-scrim')) return; const k = (e.key || '').toLowerCase(), mod = e.ctrlKey || e.metaKey;
    // keys that belong to the whole studio pass straight through: Copilot (Ctrl/Cmd+K), save, export, the shortcuts list (?) and the asset tray (Shift+A)
    if ((mod && (k === 'k' || k === 's' || (k === 'e' && !e.shiftKey))) || e.key === '?' || (!mod && !e.altKey && e.shiftKey && k === 'a')) return;
    if (document.getElementById('modal') && !document.getElementById('modal').hidden) return;   // a dialog is open: its own keys (Esc closes it) win
    e.stopImmediatePropagation();
    if (e.key === 'Tab' && !mod) { e.preventDefault(); return toggleBare(); }
    if (e.key === 'Enter' && plz) { e.preventDefault(); return closePlz(); } if (e.key === 'Enter' && cropR && tool === 'crop') { e.preventDefault(); return applyCrop(); }
    if (e.key === 'Escape') { if (fly) { closeFly(); return; } if (plz) { plz = null; return draw(); } if (cropR) { cropR = null; draw(); return bar(); } if (msel) return deselect(); }
    if (mod && (k === '=' || k === '+')) { e.preventDefault(); const r = view.getBoundingClientRect(); return zoomAt(zoom * 1.25, r.left + r.width / 2, r.top + r.height / 2); } if (mod && k === '-') { e.preventDefault(); const r = view.getBoundingClientRect(); return zoomAt(zoom / 1.25, r.left + r.width / 2, r.top + r.height / 2); } if (mod && k === '0') { e.preventDefault(); zoom = 1; panX = panY = 0; return applyView(); }
    if (k === ' ' && e.target.tagName !== 'BUTTON') { e.preventDefault(); spaceDown = true; view.style.cursor = 'grab'; cursor.hidden = true; return; }
    if (mod && (k === 'y' || (k === 'z' && e.shiftKey))) { e.preventDefault(); doRedo(); } else if (mod && k === 'z') { e.preventDefault(); doUndo(); }
    else if (mod && mode === 'paint' && k === 'a') { e.preventDefault(); selectAll(); } else if (mod && k === 'd') { e.preventDefault(); deselect(); } else if (mod && e.shiftKey && k === 'i') { e.preventDefault(); invertSel(); }
    else if (mod && e.shiftKey && k === 'n') { e.preventDefault(); addLayer(); } else if (mod && k === 'j') { e.preventDefault(); if (msel) copySelToLayer(); else addLayer(L()); } else if (mod && e.shiftKey && k === 'e') { e.preventDefault(); mergeDown(); }
    else if ((k === 'delete' || k === 'backspace') && e.target.tagName !== 'BUTTON') { if (mode === 'vector' && sel) { snap(); F().shapes = F().shapes.filter(s => s !== sel); sel = null; keep(); draw(); bar(); } else if (mode === 'paint' && msel) clearSel(); }
    else if (e.key === 'F5') { e.preventDefault(); brPanel.toggle(); palette(); } else if (e.key === 'F7') { e.preventDefault(); lyPanel.toggle(); palette(); }
    else if (!mod && mode === 'paint' && k === '[') setSize(B().size * .85); else if (!mod && mode === 'paint' && k === ']') setSize(B().size / .85 + 1);
    else if (!mod && mode === 'paint' && /^[0-9]$/.test(k) && BRUSHY.includes(tool)) { const b = B(); b.opacity = k === '0' ? 1 : +k / 10; saveBrush(b, defs[b.id]); bar(); }
    else if (!mod && k === 'x') { [color, color2] = [color2, color]; bar(); } else if (!mod && k === 'd') { color = '#2a2024'; color2 = '#ffffff'; bar(); }
    else if (!mod && !e.altKey) { const g = groupsNow().find(x => x.some(id => TOOLS[id][2].toLowerCase() === k)); if (!g) return; const ids = g.filter(id => TOOLS[id][2].toLowerCase() === k);
      if (e.shiftKey && ids.includes(tool)) setTool(ids[(ids.indexOf(tool) + 1) % ids.length]); else setTool(ids.includes(shown(g)) ? shown(g) : ids[0]); } }, true);
  ctx.openArt = () => { if (ctx.playing) ctx.stopPlay(); open = true; if (!document.getElementById('nx-art-style')) document.head.append(h('style', { id: 'nx-art-style', textContent: ':where(#art .st-top>.nx-toolbar){display:contents}' }));   /* zero specificity: the shell's hud.css decides the real layout */ root.hidden = false; const fresh = load(); if (document.body.classList.contains('phone') && !localStorage.getItem('nexus.art.phonePanels')) { localStorage.setItem('nexus.art.phonePanels', '1'); if (brPanel.shown) brPanel.toggle(false); if (lyPanel.shown) lyPanel.toggle(false); } bar(); if (fresh && !localStorage.getItem('nexus.art.asked')) { localStorage.setItem('nexus.art.asked', '1'); pageDialog(true); } };
  ctx.artPage = () => pageDialog(false);
  root.append(fileIn);
  stage.addEventListener('dragover', e => { if ([...(e.dataTransfer || {}).types || []].includes('Files')) { e.preventDefault(); stage.classList.add('drop'); } });
  stage.addEventListener('dragleave', () => stage.classList.remove('drop'));
  stage.addEventListener('drop', async e => { stage.classList.remove('drop'); const fs = [...(e.dataTransfer || {}).files || []].filter(f => /^image\//.test(f.type)); if (!fs.length) return; e.preventDefault(); e.stopPropagation(); for (const f of fs) await placeImage(f); });
  ctx.closeArt = () => { if (document.querySelector(".pg-dlg") && ctx.closeModal) ctx.closeModal(); if (playing) { clearInterval(playing); playing = 0; } if (A) keepNow(); open = false; root.hidden = true; };
  ctx.art = Object.assign(ctx.art || {}, { makeSeamless: () => { if (!open) { ctx.goStudio('art'); setTimeout(seamlessDlg, 120); } else seamlessDlg(); }, tween: (i, j, n, e) => tween(i, j, n, e), tweenDlg: () => tweenDlg(), trace: o => traceImage(flatten(), o), redraw: () => { keep(); draw(); },
    size: () => [W, H], isOpen: () => open,
    // traced shapes (Art's own { t: 'path', subs: [[x, y, …]] } form) onto the current frame; replace clears the painting first
    // pictures (a scanned sketchbook) become new frames at the end, each fitted to the canvas
    addFrames: list => { const go = () => { if (!A || !list.length) return 0; snapFrames(); const made = list.map(c => { const t = document.createElement('canvas'); t.width = W; t.height = H; const g = t.getContext('2d'), k = Math.min(W / c.width, H / c.height); g.fillStyle = '#ffffff'; g.fillRect(0, 0, W, H); g.drawImage(c, (W - c.width * k) / 2, (H - c.height * k) / 2, c.width * k, c.height * k); return { id: uid(), png: t.toDataURL('image/png'), shapes: [], layers: null, al: 0 }; });
        const at = A.frames.length; A.frames.push(...made); show(at); ctx.project.art = A; bus.emit('changed'); bar(); return made.length; };
      if (open && A) return go(); ctx.goStudio('art'); setTimeout(go, 80); return list.length; },
    addTraced: (list, o = {}) => { const go = () => { if (!A) return false; if (o.replace) { snapAll(); layers.forEach(l => { l.g.clearRect(0, 0, W, H); l.dirty = true; }); } else snap(); F().shapes.push(...list.map(sh => ({ ...sh, id: uid() }))); mode = 'vector'; tool = 'move'; keep(); draw(); bar(); return true; };
      if (open && A) return go(); ctx.goStudio('art'); setTimeout(go, 80); return true; } });
  Object.defineProperty(ctx.art, 'state', { configurable: true, get: () => A }); Object.defineProperty(ctx.art, 'raster', { configurable: true, get: () => flatten() });

  /* ---------- shared library: every frame and layer can be reused in the other studios ---------- */
  // The document that is saved in the project. While Art is open it is the one being edited, so its live pixels are used.
  const docNow = () => { const a = ctx.project.art; return a && Array.isArray(a.frames) && a.frames.length ? a : null; };
  const live = (a, f) => open && a === A && f === F() && pend !== f;
  const imgCache = new Map();                                             // decoded pictures, by their data URL
  const decode = src => { let e = imgCache.get(src); if (!e) { const im = new Image(); e = { im, ok: false, p: new Promise(r => { im.onload = () => { e.ok = true; r(im); }; im.onerror = () => r(null); }) }; im.src = src; imgCache.set(src, e); if (imgCache.size > 80) imgCache.delete(imgCache.keys().next().value); } return e; };
  // All visible layers and shapes of one frame on a see-through page. The canvas comes back at once; a frame that is not on screen is drawn onto it as soon as its picture has decoded.
  function frameOut(a, i) { const f = a.frames[i], w = a.w || 1280, hh = a.h || 720, c = document.createElement('canvas'); c.width = w; c.height = hh; const x = c.getContext('2d'); if (!f) return { c, done: Promise.resolve(c) };
    const vec = () => { try { shapes(x, f.shapes || []); } catch (e) { /* a broken shape is skipped */ } };
    if (live(a, f)) { flatten(x); vec(); return { c, done: Promise.resolve(c) }; }
    if (!f.png) { vec(); return { c, done: Promise.resolve(c) }; }
    const e = decode(f.png); if (e.ok) { x.drawImage(e.im, 0, 0, w, hh); vec(); return { c, done: Promise.resolve(c) }; }
    return { c, done: e.p.then(im => { if (im) x.drawImage(im, 0, 0, w, hh); vec(); return c; }) }; }
  Object.assign(ctx.art, { frameCount: () => (docNow() || { frames: [] }).frames.length, size: () => { const a = docNow(); return { w: (a && a.w) || 1280, h: (a && a.h) || 720 }; }, fps: () => (docNow() || {}).fps || 8,
    frameCanvas: i => { const a = docNow(); if (!a) { const c = document.createElement('canvas'); c.width = 1280; c.height = 720; return c; } if (open && a === A) keepNow(); return frameOut(a, i).c; },
    frameCanvasAsync: i => { const a = docNow(); if (!a) return Promise.resolve(null); if (open && a === A) keepNow(); return frameOut(a, i).done; } });
  if (ctx.library) {
    ctx.library.provide('art', () => { const a = docNow(); if (!a) return []; const cur = Math.max(0, Math.min(a.frames.length - 1, a.cur || 0)), out = [];
      a.frames.forEach((f, i) => { if (!f.png && !(f.shapes && f.shapes.length) && !live(a, f)) return; out.push({ id: 'art:frame:' + i, kind: 'image', name: 'Frame ' + (i + 1), main: i === cur, thumb: f.png || null, frame: i, frames: a.frames.length, fps: a.fps || 8, get: async () => ({ canvas: await ctx.art.frameCanvasAsync(i) }) }); });
      const f = a.frames[cur], metas = f && f.layers || [];
      if (metas.length > 1) metas.forEach(m => { if (!m.png && !live(a, f)) return; out.push({ id: 'art:layer:' + m.id, kind: 'image', name: m.name || 'Layer', thumb: m.png || null,
        get: async () => { const w = a.w || 1280, hh = a.h || 720, c = document.createElement('canvas'); c.width = w; c.height = hh; const l = live(a, f) && layers.find(q => q.id === m.id); if (l) c.getContext('2d').drawImage(layerSrc(l), 0, 0); else if (m.png) { const im = await decode(m.png).p; if (im) c.getContext('2d').drawImage(im, 0, 0, w, hh); } return { canvas: c }; } }); });
      return out; });
    const settle = async () => { for (let n = 0; n < 60 && pend; n++) await new Promise(r => setTimeout(r, 50)); };
    ctx.library.accept('art', { kinds: ['image', 'palette'], label: 'Art (new layer)', take: async item => {
      if (item.kind === 'palette') { const p2 = await item.get(), cols = (p2.colors || []).filter(c => /^#[0-9a-f]{6}$/i.test(c)); if (!cols.length) return { ok: false, note: 'That palette has no colours.' }; cols.slice().reverse().forEach(remember); color = cols[0]; if (open) bar(); return { ok: true, note: 'Palette added to your Art swatches.' }; }
      const blob = await ctx.library.toBlob(item); if (!open) ctx.goStudio('art'); await settle(); if (layers.length >= MAXL) return { ok: false, note: 'A frame can have up to ' + MAXL + ' layers.' };
      await placeImage(new File([blob], (item.name || 'Image') + '.png', { type: blob.type && /^image\//.test(blob.type) ? blob.type : 'image/png' }));
      if (item.from === 'board') { L().op = .5; L().name = 'Tracing: ' + L().name; keep(); draw(); return { ok: true, note: 'Your whiteboard is a faint tracing layer in Art. Add a new layer and draw over it.' } }
      return { ok: true, note: '“' + item.name + '” is a new layer in Art.' }; } });
  }
  /* ---------- apply functions for the AI features (each is one undo step) ---------- */
  const ready = () => { if (!open) ctx.goStudio('art'); return !!(open && A && L()); };
  const hex3 = c => { const m = /^#?([0-9a-f]{6})$/i.exec(String(c || '').trim()); return m ? [parseInt(m[1].slice(0, 2), 16), parseInt(m[1].slice(2, 4), 16), parseInt(m[1].slice(4, 6), 16)] : null; };
  const lum = c => c[0] * .299 + c[1] * .587 + c[2] * .114;
  // Pixels inside the selection (or the whole layer), run through fn(data) in place.
  const pixels = fn => { const l = L(), img = l.g.getImageData(0, 0, W, H), src = msel ? new Uint8ClampedArray(img.data) : null; const n = fn(img.data); if (msel) { const t2 = document.createElement('canvas'); t2.width = W; t2.height = H; const g2 = t2.getContext('2d'); g2.putImageData(img, 0, 0); const keepImg = new ImageData(src, W, H); l.g.putImageData(keepImg, 0, 0); l.g.save(); clipSel(l.g); l.g.clearRect(0, 0, W, H); l.g.drawImage(t2, 0, 0); l.g.restore(); } else l.g.putImageData(img, 0, 0); l.dirty = true; return n; };
  // Recolour: every pixel moves to the nearest-in-brightness colour of the new palette, keeping its shading a little so the drawing still reads.
  function recolor(colors, name) { const pal = (Array.isArray(colors) ? colors : []).map(hex3).filter(Boolean).slice(0, 12); if (pal.length < 2) return { ok: false, count: 0, note: 'A palette needs at least two colours.' }; if (!ready()) return { ok: false, count: 0, note: 'Art is not open.' }; if (L().lock) return { ok: false, count: 0, note: 'This layer is locked.' };
    pal.sort((a, b) => lum(a) - lum(b)); snap(); const count = pixels(d => { let k = 0; for (let i = 0; i < d.length; i += 4) { if (d[i + 3] < 8) continue; const v = lum([d[i], d[i + 1], d[i + 2]]) / 255 * (pal.length - 1), a = Math.floor(v), b = Math.min(pal.length - 1, a + 1), t2 = v - a; d[i] = pal[a][0] + (pal[b][0] - pal[a][0]) * t2; d[i + 1] = pal[a][1] + (pal[b][1] - pal[a][1]) * t2; d[i + 2] = pal[a][2] + (pal[b][2] - pal[a][2]) * t2; k++; } return k; });
    F().shapes.forEach(sh => ['fill', 'stroke'].forEach(key => { const c = hex3(sh[key]); if (c) { const q = pal[Math.round(lum(c) / 255 * (pal.length - 1))]; sh[key] = '#' + q.map(v => v.toString(16).padStart(2, '0')).join(''); } }));
    colors.filter(c => hex3(c)).slice(0, 8).reverse().forEach(c => remember('#' + String(c).replace('#', '').toLowerCase())); keep(); draw(); bar(); return { ok: true, count, name: name || 'Recolour' }; }
  // Adjust: brightness, contrast, saturation, temperature, hue and blur, each from -100 to 100 (blur 0 to 100).
  function applyAdjust(values, opt = {}) { const v = values && typeof values === 'object' ? values : {}, n = k => Math.max(-100, Math.min(100, +v[k] || 0)); const br = n('brightness'), co = n('contrast'), sa = n('saturation'), te = n('temperature'), hu = n('hue'), bl = Math.max(0, n('blur'));
    if (!(br || co || sa || te || hu || bl)) return { ok: false, count: 0, note: 'Nothing to change.' }; if (!ready()) return { ok: false, count: 0, note: 'Art is not open.' }; if (L().lock) return { ok: false, count: 0, note: 'This layer is locked.' }; snap();
    if (bl) { const l = L(), t2 = document.createElement('canvas'); t2.width = W; t2.height = H; const g2 = t2.getContext('2d'); g2.filter = 'blur(' + (bl / 100 * 12).toFixed(1) + 'px)'; g2.drawImage(l.c, 0, 0); l.g.save(); if (msel) clipSel(l.g); l.g.clearRect(0, 0, W, H); l.g.drawImage(t2, 0, 0); l.g.restore(); l.dirty = true; }
    const cf = (259 * (co * 1.27 + 255)) / (255 * (259 - co * 1.27)), sf = 1 + sa / 100, bo = br * 1.27, ha = hu / 100 * Math.PI, cosA = Math.cos(ha), sinA = Math.sin(ha), tr = te * .5;
    const count = (br || co || sa || te || hu) ? pixels(d => { let k = 0; for (let i = 0; i < d.length; i += 4) { if (d[i + 3] < 8) continue; let r = d[i], g = d[i + 1], b = d[i + 2];
        if (hu) { const r2 = r * (.213 + cosA * .787 - sinA * .213) + g * (.715 - cosA * .715 - sinA * .715) + b * (.072 - cosA * .072 + sinA * .928), g2 = r * (.213 - cosA * .213 + sinA * .143) + g * (.715 + cosA * .285 + sinA * .14) + b * (.072 - cosA * .072 - sinA * .283), b2 = r * (.213 - cosA * .213 - sinA * .787) + g * (.715 - cosA * .715 + sinA * .715) + b * (.072 + cosA * .928 + sinA * .072); r = r2; g = g2; b = b2; }
        r = cf * (r - 128) + 128 + bo + tr; g = cf * (g - 128) + 128 + bo; b = cf * (b - 128) + 128 + bo - tr; if (sa) { const y = r * .299 + g * .587 + b * .114; r = y + (r - y) * sf; g = y + (g - y) * sf; b = y + (b - y) * sf; } d[i] = r; d[i + 1] = g; d[i + 2] = b; k++; } return k; }) : W * H;
    keep(); draw(); return { ok: true, count, name: opt.name || 'Adjust' }; }
  // Brush: set the current paint brush from plain values. Sizes in pixels; opacity, flow, hardness, spacing and smooth from 0 to 1 (or 0 to 100).
  function setBrush(values, opt = {}) { const v = values && typeof values === 'object' ? values : {}, unit = x => { x = +x; if (!Number.isFinite(x)) return null; return Math.max(.01, Math.min(1, x > 1 ? x / 100 : x)); };
    let b = (v.shape || v.id) && brushes.find(q => q.kind === 'paint' && (q.id === v.shape || q.id === v.id || String(q.name || '').toLowerCase() === String(v.shape || v.id).toLowerCase())) || paintBrush; if (!b || b.kind !== 'paint') b = paintBrush; let count = 0;
    if (Number.isFinite(+v.size) && +v.size > 0) { b.size = Math.max(1, Math.min(300, Math.round(+v.size))); size = b.size; count++; }
    [['opacity', 'opacity'], ['flow', 'flow'], ['hardness', 'hard'], ['hard', 'hard'], ['spacing', 'spacing'], ['smooth', 'smooth'], ['scatter', 'scatter']].forEach(([from, to]) => { if (v[from] != null) { const u = unit(v[from]); if (u != null) { b[to] = to === 'scatter' || to === 'smooth' ? Math.min(1, u) : u; count++; } } });
    if (v.angle != null && Number.isFinite(+v.angle)) { b.angle = +v.angle % 360; count++; } const c = hex3(v.color || v.colour); if (c) { color = '#' + c.map(x => x.toString(16).padStart(2, '0')).join(''); remember(color); count++; }
    try { saveBrush(b, defs[b.id]); } catch (e) { /* kept for this session only */ } if (open) { useBrush(b); } else paintBrush = b; return { ok: count > 0, count, name: opt.name || b.name || 'Brush' }; }
  // Keyframes: the current frame's picture is moved, scaled, turned and faded between the keys, one new frame per step.
  function addKeyframes(keys, opt = {}) { const ks = (Array.isArray(keys) ? keys : []).map(k => ({ frame: Math.max(0, Math.round(+k.frame || 0)), x: +k.x || 0, y: +k.y || 0, scale: k.scale == null ? 1 : Math.max(.05, Math.min(8, +k.scale || 1)), rotate: +k.rotate || 0, opacity: k.opacity == null ? 1 : Math.max(0, Math.min(1, +k.opacity)) })).sort((a, b) => a.frame - b.frame);
    if (ks.length < 2) return { ok: false, count: 0, note: 'Movement needs at least two keys.' }; if (!ready()) return { ok: false, count: 0, note: 'Art is not open.' };
    const total = Math.max(2, Math.min(48, Math.round(+opt.frames || ks[ks.length - 1].frame + 1))), room = 60 - A.frames.length; if (room < 1) return { ok: false, count: 0, note: 'This drawing already has the most frames it can hold.' }; const n = Math.min(total, room);
    keepNow(); snapFrames(); const src = document.createElement('canvas'); src.width = W; src.height = H; const sg = src.getContext('2d'); flatten(sg); try { shapes(sg, F().shapes || []); } catch (e) { /* shapes skipped */ }
    const at = fr => { let a = ks[0], b = ks[ks.length - 1]; for (let i = 0; i < ks.length - 1; i++) if (fr >= ks[i].frame && fr <= ks[i + 1].frame) { a = ks[i]; b = ks[i + 1]; break; } if (fr <= ks[0].frame) return ks[0]; if (fr >= b.frame && b === ks[ks.length - 1] && fr > b.frame) return b; const t2 = b.frame === a.frame ? 0 : (fr - a.frame) / (b.frame - a.frame), e = t2 * t2 * (3 - 2 * t2), mix = k => a[k] + (b[k] - a[k]) * e; return { x: mix('x'), y: mix('y'), scale: mix('scale'), rotate: mix('rotate'), opacity: mix('opacity') }; };
    const made = []; for (let i = 0; i < n; i++) { const k = at(i * (total - 1) / Math.max(1, n - 1)), c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'); g.globalAlpha = k.opacity; g.translate(W / 2 + k.x, H / 2 + k.y); g.rotate(k.rotate * Math.PI / 180); g.scale(k.scale, k.scale); g.drawImage(src, -W / 2, -H / 2); made.push({ id: uid(), png: c.toDataURL('image/png'), shapes: [], layers: null, al: 0 }); }
    A.frames.splice(A.cur + 1, 0, ...made); if (opt.fps) A.fps = Math.max(1, Math.min(24, Math.round(+opt.fps))); show(A.cur + 1); ctx.project.art = A; bus.emit('changed'); strip(); bar(); return { ok: true, count: made.length, name: 'Movement' }; }
  Object.assign(ctx.art, { add3dLayer: () => { if (!open) ctx.goStudio('art'); add3dLayer(); }, edit3d: () => edit3d(L()), fxPresets: () => [...FX_PRESETS.map(p => ({ name: p[0], fx: p[1] })), ...myPresets()], renamables: () => (ready() ? layers.slice().reverse().map(l => ({ id: l.id, name: l.name })) : []), renameMany: (kind, map) => { if (!ready()) return 0; const hit = layers.filter(l => map[l.id] && map[l.id] !== l.name); if (!hit.length) return 0; snapAll(); hit.forEach(l => { l.name = String(map[l.id]).slice(0, 40); }); keep(); return hit.length; }, where: () => (A ? { frame: A.cur + 1, layer: li + 1, label: (L() && L().name) || '' } : {}), goto: o => { if (!ready()) return false; o = o || {}; if (o.frame != null) { const f = Math.round(+o.frame) - 1; if (f < 0 || f >= A.frames.length) return false; if (f !== A.cur) { keepNow(); show(f); } } if (o.layer != null) { const i = Math.round(+o.layer) - 1; if (i < 0 || i >= layers.length) return false; li = i; } bar(); draw(); layerList(); return true; }, recolor, applyAdjust, setBrush, addKeyframes, removeBackground: () => { if (ready()) bgDialog(false); }, tool: () => tool });

  /* ---------- shared tool registry: the same tool ids as every other studio, mapped to Art's own tools ---------- */
  if (ctx.tools && ctx.tools.adapt) {
    const paint = () => mode === 'paint', go = (p2, v) => () => { if (!open) ctx.goStudio('art'); if (paint()) setTool(p2); else setTool(v || p2); };
    const centre = () => { const r = view.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
    const CUR = { pmove: 'select', move: 'select', node: 'select', marquee: 'select', emarq: 'select', lasso: 'select', plasso: 'select', wand: 'select', qsel: 'select', brush: 'draw', eraser: 'erase', text: 'text', rect: 'shape', ellipse: 'shape', line: 'shape', poly: 'shape', pick: 'pick', crop: 'crop' };
    ctx.tools.adapt('art', {
      // The real target only: a selected shape, or the marquee / lasso area. Nothing selected means no selection bar.
      selection() { if (!open || !A) return null; const r = view.getBoundingClientRect(), kx = r.width / W, ky = r.height / H;
        const scr = (x0, y0, x1, y1) => { x0 = Math.max(0, x0); y0 = Math.max(0, y0); x1 = Math.min(W, x1); y1 = Math.min(H, y1); const left = r.left + x0 * kx, top = r.top + y0 * ky, width = Math.max(1, (x1 - x0) * kx), height = Math.max(1, (y1 - y0) * ky); return { left, top, right: left + width, bottom: top + height, width, height }; };
        if (mode === 'vector') { if (!sel) return null; let b = null; try { b = bbox(sel); } catch (e) { b = null; } const bb = Array.isArray(b) ? [b[0], b[1], b[0] + b[2], b[1] + b[3]] : null; const ok = bb && bb.every(Number.isFinite);
          return { kind: 'item', id: sel.id, name: sel.t === 'text' ? String(sel.text).slice(0, 30) : 'Shape', rect: ok ? scr(bb[0] + (sel.dx || 0), bb[1] + (sel.dy || 0), bb[2] + (sel.dx || 0), bb[3] + (sel.dy || 0)) : scr(0, 0, W, H) }; }
        if (!msel || !msel.polys || !msel.polys.length) return null; let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; if (msel.inv) { x0 = 0; y0 = 0; x1 = W; y1 = H; } else msel.polys.forEach(p2 => { for (let i = 0; i < p2.length; i += 2) { x0 = Math.min(x0, p2[i]); x1 = Math.max(x1, p2[i]); y0 = Math.min(y0, p2[i + 1]); y1 = Math.max(y1, p2[i + 1]); } });
        return { kind: 'selection', id: 'selection', name: 'Selected area', bounds: { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }, rect: scr(x0, y0, x1, y1) }; },
      current: () => CUR[tool] || null,
      tools: {
        select: { ownKey: true, apply: () => { if (!open) ctx.goStudio('art'); setTool(paint() ? 'marquee' : 'move'); } }, move: { apply: go('pmove', 'move') },
        draw: { ownKey: true, apply: () => { if (!paint()) { mode = 'paint'; sel = null; } setTool('brush'); } }, erase: { ownKey: true, apply: () => { if (!paint()) { mode = 'paint'; sel = null; } setTool('eraser'); } },
        text: { ownKey: true, apply: () => { mode = 'vector'; setTool('text'); } }, shape: { ownKey: true, apply: () => { mode = 'vector'; setTool('rect'); } },
        pick: { ownKey: true, apply: () => { mode = 'paint'; setTool('pick'); } }, crop: { noSelection: true, apply: () => { mode = 'paint'; setTool('crop'); } },
        transform: { noSelection: true, apply: () => imageMenu('xf') },
        cut: { enabled: () => paint() && !!msel, apply: () => { if (paint() && msel) copySelToLayer(); else ctx.toast('Select an area first, then Cut lifts it onto its own layer.'); } },
        duplicate: { apply: () => { if (paint()) addLayer(L()); else if (sel) { snap(); const c = JSON.parse(JSON.stringify(sel)); c.id = uid(); c.dx = (c.dx || 0) + 24; c.dy = (c.dy || 0) + 24; F().shapes.push(c); sel = c; keep(); draw(); bar(); } } },
        delete: { ownKey: true, apply: () => { if (mode === 'vector' && sel) { snap(); F().shapes = F().shapes.filter(q => q !== sel); sel = null; keep(); draw(); bar(); } else if (paint() && msel) clearSel(); else if (paint()) delLayer(); } },
        zoomIn: { ownKey: true, apply: () => zoomAt(zoom * 1.25, ...centre()) }, zoomOut: { ownKey: true, apply: () => zoomAt(zoom / 1.25, ...centre()) }, fit: { ownKey: true, apply: () => { zoom = 1; panX = panY = 0; applyView(); } },
        send: { noSelection: true, apply: () => ctx.library && ctx.library.sendMenu(root.querySelector('.nx-send') || top, 'art', 'art:frame:' + A.cur) },
      } });
  }
  if (ctx.addCommand) [['art:brush', 'Brush', 'B', () => setTool('brush')], ['art:eraser', 'Eraser', 'E', () => setTool('eraser')], ['art:text', 'Text (Vector)', 'T', () => { mode = 'vector'; setTool('text'); }], ['art:select', 'Move or select', 'V', () => setTool(mode === 'paint' ? 'pmove' : 'move')], ['art:fill', 'Paint bucket or gradient', 'G', () => setTool('fill')], ['art:size', 'Brush smaller or larger', '[ ]', () => {}],
    ['art:new-layer', 'New layer', 'Ctrl+Shift+N', () => addLayer()], ['art:merge', 'Merge layer down', 'Ctrl+Shift+E', () => mergeDown()], ['art:add-frame', 'Add a frame', '', () => addFrame(false)], ['art:tween', 'Shape tween: in-between frames', '', () => tweenDlg()], ['art:fit', 'Fit the page', 'Ctrl+0', () => { zoom = 1; panX = panY = 0; applyView(); }], ['art:hide-ui', 'Hide or show the interface', 'Tab', () => toggleBare()]]
    .forEach(([id, label, keys, run]) => ctx.addCommand({ id, label, studio: 'art', keys, run: () => { if (!open) ctx.goStudio('art'); run(); } }));
}
