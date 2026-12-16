// Nexus Studio — the paint engine behind the Art Studio. Brushes work the way Procreate, Affinity and Photoshop brushes do:
// a stroke is a row of "dabs" (stamps of a brush tip) spaced along the path. Flow sets how much each dab lays down; Opacity
// caps the whole stroke, because the stroke is built on its own sheet and laid onto the layer once, at that opacity.
// Also here: the brush library, tool icons, and the floating panels (tool palette, Brushes, Layers) the studio uses.
import { h } from './ui.js';

/* ---------- brush library ---------- */
// tip: round | grain | flat | bristle | spray | square.   comp: how the finished stroke meets the layer.
// size, opacity, flow, hard (hardness), spacing (% of size), smooth (StreamLine), scatter, angle, jitter (size wobble),
// pSize / pOpacity: pen pressure changes size / opacity.   kind: paint | erase | smudge | blur | dodge | burn
export const BRUSHES = [
  { group: 'Sketching', id: 'hb-pencil', name: 'HB Pencil', tip: 'grain', size: 3, opacity: .9, flow: .55, hard: .9, spacing: 6, smooth: 10, pSize: true, pOpacity: true, key: 'p' },
  { group: 'Sketching', id: '6b-pencil', name: '6B Pencil', tip: 'grain', size: 8, opacity: .95, flow: .45, hard: .7, spacing: 8, smooth: 10, pSize: true, pOpacity: true, pTilt: true },
  { group: 'Sketching', id: 'tech-pen', name: 'Technical Pen', tip: 'round', size: 3, opacity: 1, flow: 1, hard: 1, spacing: 4, smooth: 40, pSize: false, pOpacity: false },
  { group: 'Inking', id: 'ink-pen', name: 'Ink Pen', tip: 'round', size: 7, opacity: 1, flow: 1, hard: .95, spacing: 4, smooth: 55, pSize: true, pOpacity: false, taper: true },
  { group: 'Inking', id: 'calligraphy', name: 'Calligraphy', tip: 'flat', size: 18, opacity: 1, flow: 1, hard: .95, spacing: 3, smooth: 35, angle: 40, pSize: true, pOpacity: false },
  { group: 'Inking', id: 'marker', name: 'Marker', tip: 'square', size: 22, opacity: .5, flow: 1, hard: .85, spacing: 4, smooth: 20, pSize: false, pOpacity: false, comp: 'multiply', key: 'm' },
  { group: 'Painting', id: 'round', name: 'Round Brush', tip: 'round', size: 16, opacity: 1, flow: .9, hard: .8, spacing: 6, smooth: 20, pSize: true, pOpacity: false, key: 'b' },
  { group: 'Painting', id: 'oil', name: 'Oil Bristle', tip: 'bristle', size: 28, opacity: 1, flow: .7, hard: .7, spacing: 5, smooth: 20, pSize: true, pOpacity: true, jitter: .08 },
  { group: 'Painting', id: 'gouache', name: 'Flat Gouache', tip: 'flat', size: 30, opacity: .95, flow: .55, hard: .6, spacing: 6, smooth: 20, angle: 90, pSize: true, pOpacity: true },
  { group: 'Painting', id: 'watercolour', name: 'Watercolour', tip: 'round', size: 40, opacity: .55, flow: .12, hard: .1, spacing: 10, smooth: 25, pSize: true, pOpacity: true, jitter: .15, comp: 'multiply' },
  { group: 'Painting', id: 'wet-wash', name: 'Wet Watercolour (pooled edges)', tip: 'wash', size: 46, opacity: .6, flow: .2, hard: .2, spacing: 9, smooth: 25, pSize: true, pOpacity: true, jitter: .12, comp: 'multiply' },
  { group: 'Painting', id: 'wet-oil', name: 'Wet Oil (mixes colours)', kind: 'wet', tip: 'round', size: 30, opacity: .9, flow: 1, hard: .55, spacing: 7, smooth: 20, pSize: true, pOpacity: true, mix: .55 },
  { group: 'Airbrush', id: 'soft-air', name: 'Soft Airbrush', tip: 'round', size: 60, opacity: .8, flow: .06, hard: 0, spacing: 8, smooth: 15, pSize: false, pOpacity: true },
  { group: 'Airbrush', id: 'hard-air', name: 'Hard Airbrush', tip: 'round', size: 30, opacity: 1, flow: .25, hard: .75, spacing: 8, smooth: 15, pSize: false, pOpacity: true },
  { group: 'Texture', id: 'charcoal', name: 'Charcoal', tip: 'grain', size: 24, opacity: .9, flow: .5, hard: .5, spacing: 7, smooth: 10, pSize: true, pOpacity: true, pTilt: true, jitter: .12 },
  { group: 'Texture', id: 'chalk', name: 'Chalk', tip: 'grain', size: 16, opacity: 1, flow: .8, hard: .85, spacing: 9, smooth: 10, pSize: true, pOpacity: false, scatter: .1 },
  { group: 'Texture', id: 'spray', name: 'Spray Paint', tip: 'spray', size: 50, opacity: 1, flow: .5, hard: .5, spacing: 12, smooth: 5, pSize: false, pOpacity: true },
  { group: 'Retouch', id: 'smudge', name: 'Smudge', kind: 'smudge', tip: 'round', size: 30, opacity: .6, flow: 1, hard: .3, spacing: 10, smooth: 20, pSize: true, pOpacity: true },
  { group: 'Retouch', id: 'blur', name: 'Blur', kind: 'blur', tip: 'round', size: 36, opacity: .7, flow: 1, hard: .2, spacing: 20, smooth: 10, pSize: false, pOpacity: true },
  { group: 'Retouch', id: 'sharpen', name: 'Sharpen', kind: 'sharpen', tip: 'round', size: 36, opacity: .6, flow: 1, hard: .3, spacing: 25, smooth: 10, pSize: false, pOpacity: true },
  { group: 'Retouch', id: 'clone', name: 'Clone Stamp', kind: 'clone', tip: 'round', size: 40, opacity: 1, flow: 1, hard: .5, spacing: 6, smooth: 10, pSize: false, pOpacity: false },
  { group: 'Retouch', id: 'heal', name: 'Spot Healing', kind: 'heal', tip: 'round', size: 30, opacity: 1, flow: 1, hard: .9, spacing: 5, smooth: 10, pSize: false, pOpacity: false },
  { group: 'Retouch', id: 'dodge', name: 'Dodge (lighten)', kind: 'dodge', tip: 'round', size: 50, opacity: .6, flow: .12, hard: .1, spacing: 10, smooth: 10, pSize: false, pOpacity: true },
  { group: 'Retouch', id: 'burn', name: 'Burn (darken)', kind: 'burn', tip: 'round', size: 50, opacity: .6, flow: .12, hard: .1, spacing: 10, smooth: 10, pSize: false, pOpacity: true },
  { group: 'Liquify', id: 'liq-push', name: 'Liquify: Push', kind: 'liquify', warp: 'push', tip: 'round', size: 80, opacity: 1, flow: 1, hard: .3, spacing: 8, smooth: 15, pSize: false, pOpacity: false },
  { group: 'Liquify', id: 'liq-twirl', name: 'Liquify: Twirl', kind: 'liquify', warp: 'twirl', tip: 'round', size: 90, opacity: 1, flow: 1, hard: .3, spacing: 6, smooth: 15, pSize: false, pOpacity: false },
  { group: 'Liquify', id: 'liq-pinch', name: 'Liquify: Pinch', kind: 'liquify', warp: 'pinch', tip: 'round', size: 90, opacity: 1, flow: 1, hard: .3, spacing: 10, smooth: 15, pSize: false, pOpacity: false },
  { group: 'Liquify', id: 'liq-bloat', name: 'Liquify: Bloat', kind: 'liquify', warp: 'bloat', tip: 'round', size: 90, opacity: 1, flow: 1, hard: .3, spacing: 10, smooth: 15, pSize: false, pOpacity: false },
  { group: 'Erasers', id: 'hard-eraser', name: 'Hard Eraser', kind: 'erase', tip: 'round', size: 24, opacity: 1, flow: 1, hard: .95, spacing: 5, smooth: 10, pSize: false, pOpacity: false, key: 'e' },
  { group: 'Erasers', id: 'soft-eraser', name: 'Soft Eraser', kind: 'erase', tip: 'round', size: 60, opacity: 1, flow: .2, hard: 0, spacing: 8, smooth: 10, pSize: false, pOpacity: true },
];
export const BLENDS = [['source-over', 'Normal'], ['multiply', 'Multiply'], ['screen', 'Screen'], ['overlay', 'Overlay'], ['darken', 'Darken'], ['lighten', 'Lighten'], ['color-dodge', 'Colour dodge'], ['color-burn', 'Colour burn'], ['soft-light', 'Soft light'], ['hard-light', 'Hard light'], ['difference', 'Difference'], ['hue', 'Hue'], ['saturation', 'Saturation'], ['color', 'Colour'], ['luminosity', 'Luminosity']];

/* each brush remembers its own settings on this device, as in Procreate */
const BKEY = 'nexus.art.brushes';
export function loadBrushes() { let saved = {}; try { saved = JSON.parse(localStorage.getItem(BKEY) || '{}'); } catch (e) { /* defaults */ }
  return BRUSHES.map(b => ({ kind: 'paint', comp: 'source-over', angle: 0, scatter: 0, jitter: 0, ...b, ...(saved[b.id] || {}) })); }
export function saveBrush(b, def) { let saved = {}; try { saved = JSON.parse(localStorage.getItem(BKEY) || '{}'); } catch (e) { /* none */ }
  const d = {}; ['size', 'opacity', 'flow', 'hard', 'spacing', 'smooth', 'scatter', 'angle', 'jitter', 'pSize', 'pOpacity', 'pTilt'].forEach(k => { if (b[k] !== def[k]) d[k] = b[k]; });
  if (Object.keys(d).length) saved[b.id] = d; else delete saved[b.id]; try { localStorage.setItem(BKEY, JSON.stringify(saved)); } catch (e) { /* full */ } }

/* ---------- brush tips ---------- */
const noise = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), im = g.createImageData(128, 128); for (let i = 0; i < im.data.length; i += 4) { const v = Math.random(); im.data[i] = im.data[i + 1] = im.data[i + 2] = 0; im.data[i + 3] = v < .35 ? 0 : Math.round(255 * (.4 + .6 * v)); } g.putImageData(im, 0, 0); return c; })();
const tipCache = new Map();
// A tip is drawn once in the brush colour at 128px and scaled for every dab.
export function tip(b, color) {
  const key = [b.tip, b.hard, color, b.id].join('|'); if (tipCache.has(key)) return tipCache.get(key);
  const S = 128, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'), r = S / 2;
  const soft = (x, y, rad) => { const gr = g.createRadialGradient(x, y, 0, x, y, rad), hd = Math.min(.99, b.hard); gr.addColorStop(0, color); gr.addColorStop(hd, color); gr.addColorStop(1, color + '00'); g.fillStyle = gr; g.beginPath(); g.arc(x, y, rad, 0, 7); g.fill(); };
  if (b.tip === 'square') { g.fillStyle = color; g.globalAlpha = 1; g.fillRect(S * .12, S * .12, S * .76, S * .76); }
  else if (b.tip === 'flat') { g.save(); g.translate(r, r); g.scale(1, .28); g.translate(-r, -r); soft(r, r, r); g.restore(); }
  else if (b.tip === 'bristle') { for (let i = 0; i < 26; i++) { const a = Math.random() * 7, d = Math.sqrt(Math.random()) * r * .8; g.globalAlpha = .45 + Math.random() * .5; soft(r + Math.cos(a) * d, r + Math.sin(a) * d * .7, r * (.12 + Math.random() * .14)); } }
  else if (b.tip === 'wash') { const gr = g.createRadialGradient(r, r, 0, r, r, r); gr.addColorStop(0, color + '55'); gr.addColorStop(.72, color + '77'); gr.addColorStop(.9, color + 'dd'); gr.addColorStop(1, color + '00'); g.fillStyle = gr; g.beginPath(); g.arc(r, r, r, 0, 7); g.fill(); }
  else if (b.tip === 'spray') { g.fillStyle = color; for (let i = 0; i < 260; i++) { const a = Math.random() * 7, d = Math.sqrt(Math.random()) * r; g.globalAlpha = Math.random(); g.fillRect(r + Math.cos(a) * d, r + Math.sin(a) * d, 1.6, 1.6); } }
  else soft(r, r, r);
  if (b.tip === 'grain') { g.globalAlpha = 1; g.globalCompositeOperation = 'destination-in'; g.drawImage(noise, 0, 0, S, S); }
  if (tipCache.size > 60) tipCache.clear(); tipCache.set(key, c); return c;
}

/* ---------- strokes ---------- */
// Start a stroke; feed it points; it stamps dabs onto `sheet` (paint, erase) or straight onto the layer (smudge, blur, dodge, burn).
export function stroke(b, color, sheet, layer, clip, src) {
  const sg = sheet.getContext('2d'), lg = layer.getContext('2d'); let last = null, carry = 0, sm = null, buf = null, n = 0, pd = null, wet = null;
  // Liquify (Procreate / Photoshop): pixels under the brush slide (push), swirl (twirl), gather (pinch) or swell (bloat).
  // Each dab reads a patch with room around it, maps every pixel back to where it should come from, and writes it back.
  function warpDab(x, y, d) {
    const R = Math.max(4, d / 2), M = Math.ceil(R * 1.6), S = M * 2, x0 = Math.round(x) - M, y0 = Math.round(y) - M, W = layer.width, H = layer.height;
    const sx = Math.max(0, x0), sy = Math.max(0, y0), ex = Math.min(W, x0 + S), ey = Math.min(H, y0 + S); if (ex <= sx || ey <= sy) return;
    const w = ex - sx, hh = ey - sy, src = lg.getImageData(sx, sy, w, hh), out = lg.createImageData(w, hh), a = src.data, o = out.data, cx = x - sx, cy = y - sy;
    let dx = 0, dy = 0; if (b.warp === 'push') { if (!pd) { pd = [x, y]; return; } dx = x - pd[0]; dy = y - pd[1]; const l = Math.hypot(dx, dy); if (l > R * .5) { dx *= R * .5 / l; dy *= R * .5 / l; } }
    const samp = (fx, fy, k) => { fx = Math.max(0, Math.min(w - 1.001, fx)); fy = Math.max(0, Math.min(hh - 1.001, fy)); const ix = fx | 0, iy = fy | 0, tx = fx - ix, ty = fy - iy, i00 = (iy * w + ix) * 4, i10 = i00 + 4, i01 = i00 + w * 4, i11 = i01 + 4;
      return a[i00 + k] * (1 - tx) * (1 - ty) + a[i10 + k] * tx * (1 - ty) + a[i01 + k] * (1 - tx) * ty + a[i11 + k] * tx * ty; };
    for (let j = 0; j < hh; j++) for (let i = 0; i < w; i++) { const px = i + .5 - cx, py = j + .5 - cy, r2 = (px * px + py * py) / (R * R), q = (j * w + i) * 4;
      if (r2 >= 1) { o[q] = a[q]; o[q + 1] = a[q + 1]; o[q + 2] = a[q + 2]; o[q + 3] = a[q + 3]; continue; }
      const f = (1 - r2) * (1 - r2); let fx, fy;
      if (b.warp === 'push') { fx = i - dx * f * 1.4; fy = j - dy * f * 1.4; }
      else if (b.warp === 'twirl') { const t = f * .22, c = Math.cos(t), s2 = Math.sin(t); fx = cx + px * c - py * s2 - .5; fy = cy + px * s2 + py * c - .5; }
      else { const k = 1 + (b.warp === 'pinch' ? .16 : -.16) * f; fx = cx + px * k - .5; fy = cy + py * k - .5; }
      for (let k = 0; k < 4; k++) o[q + k] = samp(fx, fy, k); }
    if (clip) { const t = document.createElement('canvas'); t.width = w; t.height = hh; t.getContext('2d').putImageData(out, 0, 0);
      // inside a selection only: clear the selected part of the patch, then draw the warped pixels through the same clip
      lg.save(); clip(lg); lg.clearRect(sx, sy, w, hh); lg.drawImage(t, sx, sy); lg.restore(); }
    else lg.putImageData(out, sx, sy);
  }
  const T = b.kind === 'paint' || b.kind === 'erase' || b.kind === 'heal' ? tip(b, b.kind === 'erase' ? '#000000' : b.kind === 'heal' ? '#ff2d6f' : color) : null;
  const mask = b.kind !== 'paint' && b.kind !== 'erase' ? tip({ ...b, tip: 'round' }, '#000000') : null;
  function dab(x, y, p, tl = 0, tw = null) {
    n++; const ps = (b.pSize ? .25 + .75 * p : 1) * (b.pTilt ? 1 + tl * 1.6 : 1), taper = b.taper ? Math.min(1, n / 8) : 1, jit = b.jitter ? 1 + (Math.random() * 2 - 1) * b.jitter : 1;
    const d = Math.max(1, b.size * ps * taper * jit), a = b.flow * (b.pOpacity ? .2 + .8 * p : 1) * (b.pTilt ? 1 - tl * .55 : 1);
    if (b.scatter) { x += (Math.random() * 2 - 1) * b.scatter * d * 2; y += (Math.random() * 2 - 1) * b.scatter * d * 2; }
    if (T) { sg.save(); sg.globalAlpha = Math.min(1, a); sg.translate(x, y); const ang = (tw != null && b.tip === 'flat' ? tw : b.angle || 0) * Math.PI / 180 + (b.tip === 'grain' || b.tip === 'spray' || b.tip === 'bristle' ? Math.random() * 6.28 : 0); if (ang) sg.rotate(ang); sg.drawImage(T, -d / 2, -d / 2, d, d); sg.restore(); return; }
    // retouch tools work on the layer itself, through a soft round mask
    if (b.kind === 'liquify') { warpDab(x, y, d); pd = [x, y]; return; }
    const D = Math.ceil(d), x0 = Math.round(x - D / 2), y0 = Math.round(y - D / 2), t = document.createElement('canvas'); t.width = t.height = D; const tg = t.getContext('2d');
    const amt = Math.min(1, b.opacity * (b.pOpacity ? .3 + .7 * p : 1));
    if (b.kind === 'clone') { const sc = src || { c: layer, dx: 8, dy: 0 }; tg.drawImage(sc.c, x0 + sc.dx, y0 + sc.dy, D, D, 0, 0, D, D); tg.globalCompositeOperation = 'destination-in'; tg.drawImage(mask, 0, 0, D, D); sg.save(); sg.globalAlpha = Math.min(1, a); sg.drawImage(t, x0, y0); sg.restore(); return; }
    if (b.kind === 'sharpen') { tg.drawImage(layer, x0, y0, D, D, 0, 0, D, D); const o = tg.getImageData(0, 0, D, D), bl = document.createElement('canvas'); bl.width = bl.height = D; const bg = bl.getContext('2d'); bg.filter = 'blur(1.5px)'; bg.drawImage(t, 0, 0); const bd = bg.getImageData(0, 0, D, D).data, od = o.data;
      for (let i = 0; i < od.length; i += 4) for (let c = 0; c < 3; c++) od[i + c] = Math.max(0, Math.min(255, od[i + c] + (od[i + c] - bd[i + c]) * .9)); tg.putImageData(o, 0, 0); }
    else
    if (b.kind === 'wet') { // paint that picks up what is already there, like wet oil: the colour on the brush is a running mix
      tg.drawImage(layer, x0, y0, D, D, 0, 0, D, D); const pick = avg(tg.getImageData(0, 0, D, D).data); if (!wet) wet = rgbOf(color); if (pick) { const m = b.mix * pick[3] / 255; wet = wet.map((v, i) => v + (pick[i] - v) * m * .35); }
      const back = rgbOf(color); wet = wet.map((v, i) => v + (back[i] - v) * .06); tg.globalCompositeOperation = 'source-over'; tg.fillStyle = `rgb(${wet.map(Math.round).join(',')})`; tg.globalAlpha = .85; tg.fillRect(0, 0, D, D); tg.globalAlpha = 1; }
    else if (b.kind === 'smudge') { if (!buf) { buf = document.createElement('canvas'); buf.width = buf.height = D; buf.getContext('2d').drawImage(layer, x0, y0, D, D, 0, 0, D, D); return; } tg.drawImage(buf, 0, 0, buf.width, buf.height, 0, 0, D, D); }
    else if (b.kind === 'blur') { tg.filter = `blur(${Math.max(1, D / 14)}px)`; tg.drawImage(layer, x0, y0, D, D, 0, 0, D, D); tg.filter = 'none'; }
    else { // dodge lightens, burn darkens, keeping the colour's own transparency
      tg.drawImage(layer, x0, y0, D, D, 0, 0, D, D); tg.globalCompositeOperation = 'soft-light'; tg.fillStyle = b.kind === 'dodge' ? '#ffffff' : '#000000'; tg.fillRect(0, 0, D, D);
      tg.globalCompositeOperation = 'destination-in'; tg.drawImage(layer, x0, y0, D, D, 0, 0, D, D); }
    tg.globalCompositeOperation = 'destination-in'; tg.globalAlpha = 1; tg.drawImage(mask, 0, 0, D, D);
    lg.save(); if (clip) clip(lg); lg.globalAlpha = amt; lg.drawImage(t, x0, y0); lg.restore();
    if (b.kind === 'smudge') { const bg2 = buf.getContext('2d'); if (buf.width !== D) { buf.width = buf.height = D; } bg2.globalAlpha = .35; bg2.drawImage(layer, x0, y0, D, D, 0, 0, D, D); bg2.globalAlpha = 1; }
  }
  return {
    to(x, y, p, tl = 0, tw = null) {
      // StreamLine: the brush trails the pointer, which steadies a shaky hand
      const k = 1 - Math.min(.92, (b.smooth || 0) / 100); if (!sm) sm = [x, y]; else { sm[0] += (x - sm[0]) * k; sm[1] += (y - sm[1]) * k; } x = sm[0]; y = sm[1];
      if (!last) { dab(x, y, p, tl, tw); last = [x, y, p]; return; }
      const dx = x - last[0], dy = y - last[1], dist = Math.hypot(dx, dy), step = Math.max(.6, b.size * (b.pSize ? .25 + .75 * p : 1) * b.spacing / 100);
      let t = step - carry; while (t <= dist) { const f = t / dist; dab(last[0] + dx * f, last[1] + dy * f, last[2] + (p - last[2]) * f, tl, tw); t += step; } carry = dist - (t - step); last = [x, y, p];
    },
    again() { if (last) dab(last[0], last[1], last[2]); },   // keep working while the pen is held still (liquify twirl, pinch, bloat)
    get dabs() { return n; },
  };
}

const rgbOf = c => { c = String(c || '#000000'); if (c.length === 4) c = '#' + c[1] + c[1] + c[2] + c[2] + c[3] + c[3]; const n = parseInt(c.slice(1, 7), 16) || 0; return [n >> 16 & 255, n >> 8 & 255, n & 255]; };
const avg = d => { let r = 0, g = 0, bl = 0, al = 0; for (let i = 0; i < d.length; i += 16) { const w = d[i + 3]; r += d[i] * w; g += d[i + 1] * w; bl += d[i + 2] * w; al += w; } const n = d.length / 16; return al ? [r / al, g / al, bl / al, al / n] : null; };

/* ---------- icons (24px line icons) ---------- */
const P = {
  move: '<path d="M12 3v18M3 12h18M12 3l-3 3M12 3l3 3M12 21l-3-3M12 21l3-3M3 12l3-3M3 12l3 3M21 12l-3-3M21 12l-3 3"/>',
  marquee: '<rect x="4" y="5" width="16" height="14" stroke-dasharray="3 2.5"/>',
  lasso: '<path d="M7 17c-3-1.5-4-4-3-6.5C5.5 6 10 4.5 14 5c4.5.5 7 3.5 6 6.5-1 3-5 4.5-9 4.3"/><path d="M8 15.5c1.5 1 1.5 3 0 4.5-1 1-2.5.5-2.5-.8"/>',
  brush: '<path d="M14.5 4.5l5 5L11 18l-5-5z"/><path d="M6 13c-2 .5-3 2-3 4 0 1.2-.5 2.3-1 3 2.6 0 6-.6 7-3"/>',
  eraser: '<path d="M8 20h12"/><path d="M4.5 15.5l9-9a2 2 0 0 1 2.8 0l3.2 3.2a2 2 0 0 1 0 2.8L13 19H8.2z"/><path d="M9 11l5 5"/>',
  smudge: '<path d="M9 21v-6.5a1.5 1.5 0 0 1 3 0V12a1.5 1.5 0 0 1 3 0v1a1.5 1.5 0 0 1 3 0v3c0 3-2 5-5 5z"/><path d="M12 12V4.5a1.5 1.5 0 0 0-3 0V15"/>',
  blur: '<path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z"/>',
  dodge: '<circle cx="9" cy="9" r="5"/><path d="M12.5 12.5L20 20"/>',
  burn: '<path d="M7 20c-2-1.5-2-4 0-6 1 1 2 1.2 3 .5-.5-3 1-6 4-8-.5 3 1 4.5 2.5 6s1.5 5-1 7.5"/>',
  fill: '<path d="M5 11l6-6 7 7-6 6a2 2 0 0 1-2.8 0L5 13.8a2 2 0 0 1 0-2.8z"/><path d="M5 12h13"/><path d="M20 15s1.5 2 1.5 3a1.5 1.5 0 0 1-3 0c0-1 1.5-3 1.5-3z"/>',
  gradient: '<rect x="3.5" y="4.5" width="17" height="15" rx="2"/><path d="M7 4.5v15M10.5 4.5v15M13.5 4.5v15" opacity=".5"/>',
  pick: '<path d="M14 4.5l5.5 5.5-2 2-5.5-5.5z"/><path d="M13 10.5L5.5 18 4 20l2-1.5 7.5-7.5"/>',
  hand: '<path d="M8 13V6.5a1.5 1.5 0 0 1 3 0V12V5a1.5 1.5 0 0 1 3 0v7V6.5a1.5 1.5 0 0 1 3 0V15c0 3.5-2.5 6-6 6s-5-2-6.5-4.5L3 13.5a1.5 1.5 0 0 1 2.4-1.8z"/>',
  zoom: '<circle cx="10.5" cy="10.5" r="6"/><path d="M15 15l5 5M8 10.5h5M10.5 8v5"/>',
  select: '<path d="M5 3l12 8-5.5 1.5L9 18z"/>',
  rect: '<rect x="4" y="6" width="16" height="12" rx="1.5"/>',
  ellipse: '<ellipse cx="12" cy="12" rx="8" ry="6.5"/>',
  line: '<path d="M5 19L19 5"/>',
  pen: '<path d="M12 3l6 9-6 9-6-9z"/><circle cx="12" cy="12" r="1.5"/>',
  node: '<path d="M5 19C8 9 16 15 19 5"/><rect x="3" y="17" width="4" height="4"/><rect x="17" y="3" width="4" height="4"/>',
  text: '<path d="M5 6V4.5h14V6M12 4.5V20M9 20h6"/>',
  layers: '<path d="M12 4l9 5-9 5-9-5z"/><path d="M3 14l9 5 9-5"/>',
  brushes: '<path d="M4 20c4 0 6-2 6-4.5S8 12 6 13.5C4.5 14.6 5 17 4 20z"/><path d="M9.5 13L19 3.5l1.5 1.5L11 14.5"/>',
  swap: '<path d="M7 4L4 7l3 3M4 7h11a4 4 0 0 1 4 4M17 20l3-3-3-3M20 17H9a4 4 0 0 1-4-4"/>',
  eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>',
  eyeOff: '<path d="M3 3l18 18M10.6 6.2A9 9 0 0 1 12 6c6 0 9.5 6 9.5 6a16 16 0 0 1-3 3.6M6.5 7.6C4 9.3 2.5 12 2.5 12S6 18 12 18a9 9 0 0 0 4-.9"/>',
  plus: '<path d="M12 5v14M5 12h14"/>', copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
  merge: '<path d="M7 4v5l5 5 5-5V4M12 14v6"/>', trash: '<path d="M4 7h16M10 7V4.5h4V7M6 7l1 13h10l1-13"/>', up: '<path d="M12 19V5M6 11l6-6 6 6"/>', down: '<path d="M12 5v14M6 13l6 6 6-6"/>',
  lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>', grip: '<circle cx="9" cy="6" r="1.2"/><circle cx="15" cy="6" r="1.2"/><circle cx="9" cy="12" r="1.2"/><circle cx="15" cy="12" r="1.2"/><circle cx="9" cy="18" r="1.2"/><circle cx="15" cy="18" r="1.2"/>',
  wand: '<path d="M4 20L14 10"/><path d="M15 3v3M15 12v3M18 9h3M9 9h3M17.2 6.8l1.8-1.8M12.8 11.2L11 13M17.2 11.2L19 13"/>',
  qsel: '<path d="M6 18c-2-2-2-6 1-8.5S14 6 16 4" stroke-dasharray="2.5 2"/><circle cx="17" cy="16" r="3.5"/><path d="M17 12.5v7M13.5 16h7" opacity=".6"/>',
  emarq: '<ellipse cx="12" cy="12" rx="8" ry="6.5" stroke-dasharray="3 2.5"/>',
  plasso: '<path d="M5 17L8 5l11 4-4 8z" stroke-dasharray="3 2"/><circle cx="5" cy="17" r="1.4"/><circle cx="8" cy="5" r="1.4"/><circle cx="19" cy="9" r="1.4"/>',
  crop: '<path d="M7 3v14h14"/><path d="M3 7h14v14"/>',
  clone: '<path d="M8 21h8M9 17h6l1 4H8z"/><path d="M10 17v-4a4 4 0 1 1 4 0v4"/>',
  heal: '<rect x="3" y="8.5" width="18" height="7" rx="3.5" transform="rotate(-45 12 12)"/><path d="M10.5 10.5l3 3M13.5 10.5l-3 3" opacity=".7"/>',
  sharpen: '<path d="M12 3l7 17H5z"/>',
  page: '<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4"/><path d="M9 13h6M9 16.5h4" opacity=".6"/>',
  image: '<rect x="3.5" y="5" width="17" height="14" rx="2"/><circle cx="9" cy="10" r="1.6"/><path d="M4 17l5-4.5 3.5 3 3-2.5L20 17"/>',
  cutout: '<path d="M12 4c2.5 0 4 2 4 4.2S14.5 12 12 12s-4-1.6-4-3.8S9.5 4 12 4z"/><path d="M5 20c.8-4 3.6-6 7-6s6.2 2 7 6"/><path d="M3 3h3M18 3h3M3 21h3M18 21h3M3 3v3M21 3v3M3 18v3M21 18v3" opacity=".6"/>',
  undo: '<path d="M9 7L4 12l5 5"/><path d="M4 12h10a6 6 0 0 1 0 12h-2" transform="translate(0 -6)"/>',
  redo: '<path d="M15 7l5 5-5 5"/><path d="M20 12H10a6 6 0 0 0 0 12h2" transform="translate(0 -6)"/>',
  full: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
  flipH: '<path d="M12 3v18" stroke-dasharray="2 2"/><path d="M9 7L4 17h5zM15 7l5 10h-5z"/>',
  rotR: '<path d="M20 12a8 8 0 1 1-2.3-5.6"/><path d="M20 4v5h-5"/>',
    min: '<path d="M6 12h12"/>', close: '<path d="M6 6l12 12M18 6L6 18"/>',
};
export function ic(name) { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', 'ic'); s.setAttribute('aria-hidden', 'true'); s.setAttribute('fill', 'none'); s.setAttribute('stroke', 'currentColor'); s.setAttribute('stroke-width', '1.7'); s.setAttribute('stroke-linecap', 'round'); s.setAttribute('stroke-linejoin', 'round'); s.innerHTML = P[name] || ''; return s; }

/* ---------- floating panels ---------- */
// A panel floats over the work area. Drag it by its title bar; it remembers where it was. Double-click the title to fold it.
const PKEY = 'nexus.art.panels';
const readPos = () => { try { return JSON.parse(localStorage.getItem(PKEY) || '{}'); } catch (e) { return {}; } };
export function floating(host, id, title, body, def) {
  const pos = { ...def, ...(readPos()[id] || {}) };
  const fold = h('button', { class: 'fp-btn', title: 'Fold or unfold', 'aria-label': 'Fold ' + title, 'aria-expanded': String(!pos.folded) }, ic('min'));
  const head = h('div', { class: 'fp-head' }, h('span', { class: 'fp-grip' }, ic('grip')), h('b', null, title), fold);
  const el = h('section', { class: 'fp fp-' + id, 'aria-label': title }, head, h('div', { class: 'fp-body' }, body));
  const save = () => { const all = readPos(); all[id] = { x: pos.x, y: pos.y, folded: pos.folded, hidden: pos.hidden }; try { localStorage.setItem(PKEY, JSON.stringify(all)); } catch (e) { /* full */ } };
  const place = () => { const W2 = host.clientWidth || 800, H2 = host.clientHeight || 600, w = el.offsetWidth || 200, hh = el.offsetHeight || 40;
    const x = Math.max(4, Math.min(W2 - w - 4, pos.x < 0 ? W2 + pos.x - w : pos.x)), y = Math.max(4, Math.min(H2 - Math.min(hh, 60) - 4, pos.y)); el.style.left = x + 'px'; el.style.top = y + 'px'; };
  const setFold = f => { pos.folded = f; el.classList.toggle('folded', f); fold.setAttribute('aria-expanded', String(!f)); save(); };
  fold.onclick = () => setFold(!pos.folded); head.ondblclick = e => { if (e.target.closest('button')) return; setFold(!pos.folded); };
  head.addEventListener('pointerdown', e => { if (e.target.closest('button')) return; e.preventDefault(); head.setPointerCapture(e.pointerId); const r = el.getBoundingClientRect(), hr = host.getBoundingClientRect(), ox = e.clientX - r.left, oy = e.clientY - r.top;
    const mv = ev => { pos.x = ev.clientX - hr.left - ox; pos.y = ev.clientY - hr.top - oy; place(); }; const upf = () => { head.removeEventListener('pointermove', mv); head.removeEventListener('pointerup', upf); const W2 = host.clientWidth; if (pos.x > W2 / 2) pos.x = -(W2 - pos.x - el.offsetWidth); save(); };
    head.addEventListener('pointermove', mv); head.addEventListener('pointerup', upf); });
  el.classList.toggle('folded', !!pos.folded); el.hidden = !!pos.hidden; host.append(el);
  new ResizeObserver(place).observe(host); requestAnimationFrame(place);
  return { el, place, toggle(v) { pos.hidden = v === undefined ? !pos.hidden : !v; el.hidden = pos.hidden; save(); if (!el.hidden) requestAnimationFrame(place); }, get shown() { return !el.hidden; } };
}

/* a small picture of a brush's stroke for the Brushes panel */
export function preview(b, color, w = 132, hh = 34) {
  const c = document.createElement('canvas'); c.width = w * 2; c.height = hh * 2; const sheet = document.createElement('canvas'); sheet.width = c.width; sheet.height = c.height;
  const lay = document.createElement('canvas'); lay.width = c.width; lay.height = c.height; const lg = lay.getContext('2d');
  if (b.kind !== 'paint' && b.kind !== 'erase') { const gr = lg.createLinearGradient(0, 0, c.width, 0); gr.addColorStop(0, '#2b8cff'); gr.addColorStop(.5, '#ff7a3d'); gr.addColorStop(1, '#19b8a6'); lg.fillStyle = gr; lg.fillRect(0, 0, c.width, c.height); }
  else if (b.kind === 'erase') { lg.fillStyle = color; lg.fillRect(0, 0, c.width, c.height); }
  const bb = { ...b, size: Math.min(b.size, hh * 1.1) * 1.4, smooth: 0 }, s = stroke(bb, color, sheet, lay);
  for (let i = 0; i <= 40; i++) { const t = i / 40, x = 12 + t * (c.width - 24), y = c.height / 2 + Math.sin(t * 6.28) * c.height * .22; s.to(x, y, Math.sin(t * 3.14) * .9 + .1); }
  const g = c.getContext('2d'); g.drawImage(lay, 0, 0); g.globalAlpha = b.opacity; g.globalCompositeOperation = b.kind === 'erase' ? 'destination-out' : 'source-over'; g.drawImage(sheet, 0, 0);
  c.style.width = w + 'px'; c.style.height = hh + 'px'; return c;
}
