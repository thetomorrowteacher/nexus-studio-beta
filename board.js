// Nexus Media Production Studio — Whiteboard: an endless canvas for planning. Pen (with pressure), sticky notes, shapes,
// frames and arrows; align and distribute; and a two-way link with the studio (notes become signs, drawings become pictures).
import { h } from './ui.js';

const COLORS = ['#2a2024', '#ff7a3d', '#ffb22e', '#19b8a6', '#2b8cff', '#6548d2', '#e5484d', '#ffffff'];
const NAMES = { '#2a2024': 'black', '#ff7a3d': 'orange', '#ffb22e': 'yellow', '#19b8a6': 'teal', '#2b8cff': 'blue', '#6548d2': 'purple', '#e5484d': 'red', '#ffffff': 'white', '#ffe58a': 'yellow', '#ffc7a6': 'peach', '#b9ecd9': 'mint', '#bcdcff': 'sky blue', '#dccbff': 'lilac', '#ffc2cf': 'pink' };
const NOTE_COLORS = ['#ffe58a', '#ffc7a6', '#b9ecd9', '#bcdcff', '#dccbff', '#ffc2cf'];
const IC = {
  select: 'M5 3l14 8-6 2-2 6z', hand: 'M8 11V5a1.5 1.5 0 0 1 3 0v5V4a1.5 1.5 0 0 1 3 0v6V6a1.5 1.5 0 0 1 3 0v8c0 4-2.5 7-6.5 7S5 18 4 15l-1-3a1.4 1.4 0 0 1 2.6-1L8 14',
  pen: 'M4 20l1-5L16 4l4 4L9 19zM14 6l4 4', hl: 'M6 15l8-10 5 4-8 10H6zM4 21h8', eraser: 'M4 15l9-10 7 6-8 9H8zM9 10l6 6M4 21h16',
  note: 'M5 4h14v10l-5 6H5zM14 20v-6h5', text: 'M5 6V4h14v2M12 4v16M9 20h6', rect: 'M4 6h16v12H4z', ellipse: 'M12 5a8 7 0 1 0 0 14a8 7 0 1 0 0-14', diamond: 'M12 3l9 9-9 9-9-9z',
  line: 'M4 20L19 5M11 5h8v8', frame: 'M7 2v20M17 2v20M2 7h20M2 17h20',
};
const svg = d => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('fill', 'none'); s.setAttribute('stroke', 'currentColor'); s.setAttribute('stroke-width', '1.8'); s.setAttribute('stroke-linecap', 'round'); s.setAttribute('stroke-linejoin', 'round'); s.setAttribute('aria-hidden', 'true'); const p = document.createElementNS(s.namespaceURI, 'path'); p.setAttribute('d', d); s.append(p); return s; };
const TOOLS = [['select', 'Select and move', 'V'], ['hand', 'Move around the board', 'H'], ['pen', 'Pen (Apple Pencil presses harder for thicker lines)', 'P'], ['hl', 'Highlighter', 'M'], ['eraser', 'Eraser', 'E'], ['note', 'Sticky note', 'N'], ['text', 'Text', 'T'], ['rect', 'Rectangle', 'R'], ['ellipse', 'Circle', 'O'], ['diamond', 'Diamond', 'D'], ['line', 'Arrow: drag from one thing to another', 'L'], ['frame', 'Frame: a named area, like a page', 'F']];
const BOXY = ['note', 'text', 'rect', 'ellipse', 'diamond', 'frame', 'img'];
const uid = () => Math.random().toString(36).slice(2, 9);

export function initBoard(ctx) {
  const { $, bus } = ctx;
  let items = [], view = { x: 0, y: 0, z: 1 }, tool = 'select', color = COLORS[0], size = 4, sel = new Set(), open = false;
  let undo = [], redo = [], penSeen = false, spaceDown = false, drag = null, editing = null, imgs = new Map();
  const cv = h('canvas', { class: 'bd-canvas', tabindex: '0', 'aria-label': 'Whiteboard canvas' });
  const g = cv.getContext('2d');
  const root = h('div', { id: 'board', hidden: true, role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Whiteboard' });
  document.body.append(root);

  /* ---------- state ---------- */
  const clean = it => { const o = {}; for (const k in it) if (k[0] !== '_') o[k] = it[k]; return o; };
  const snap = () => JSON.stringify(items.map(clean));
  let mineRef = null;
  const store = () => { mineRef = ctx.project.board = { items: items.map(clean), view: { ...view } }; bus.emit('changed'); };
  const commit = () => { undo.push(last); if (undo.length > 60) undo.shift(); redo = []; last = snap(); store(); draw(); bar(); };
  let last = '[]';
  const restore = s => { items = JSON.parse(s); last = s; sel.clear(); store(); draw(); bar(); };
  const doUndo = () => { if (undo.length) { redo.push(last); restore(undo.pop()); } };
  const doRedo = () => { if (redo.length) { undo.push(last); restore(redo.pop()); } };
  function load() { const b = mineRef = ctx.project.board; items = b && Array.isArray(b.items) ? JSON.parse(JSON.stringify(b.items)) : []; view = b && b.view ? { ...b.view } : { x: 0, y: 0, z: 1 }; last = snap(); undo = []; redo = []; sel.clear(); }
  bus.on('project-loaded', () => { if (open && ctx.project.board !== mineRef) { load(); draw(); bar(); } });   // only when a different project really arrived

  /* ---------- geometry ---------- */
  const toWorld = (sx, sy) => ({ x: sx / view.z + view.x, y: sy / view.z + view.y });
  const pos = e => { const r = cv.getBoundingClientRect(); return { sx: e.clientX - r.left, sy: e.clientY - r.top, ...toWorld(e.clientX - r.left, e.clientY - r.top) }; };
  const byId = id => items.find(i => i.id === id);
  const endPt = (e, other) => { const it = e && e.id && byId(e.id); if (!it) return { x: e.x || 0, y: e.y || 0 }; const b = box(it), c = { x: b.x + b.w / 2, y: b.y + b.h / 2 }; if (!other) return c; const dx = other.x - c.x, dy = other.y - c.y; if (!dx && !dy) return c; const k = Math.min(Math.abs(b.w / 2 / (dx || 1e-9)), Math.abs(b.h / 2 / (dy || 1e-9))); return { x: c.x + dx * Math.min(1, k), y: c.y + dy * Math.min(1, k) }; };
  const ends = it => { const a0 = endPt(it.a), b0 = endPt(it.b); return [endPt(it.a, b0), endPt(it.b, a0)]; };
  function box(it) {
    if (BOXY.includes(it.t)) return it;
    if (it.t === 'line') { const [a, b] = ends(it); return { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(a.x - b.x), h: Math.abs(a.y - b.y) }; }
    if (!it._b) { let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (let i = 0; i < it.pts.length; i += 3) { x0 = Math.min(x0, it.pts[i]); x1 = Math.max(x1, it.pts[i]); y0 = Math.min(y0, it.pts[i + 1]); y1 = Math.max(y1, it.pts[i + 1]); } it._b = { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }; }
    return it._b;
  }
  const segD = (p, a, b) => { const dx = b.x - a.x, dy = b.y - a.y, l = dx * dx + dy * dy; const t = l ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l)) : 0; return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy); };
  function hits(it, p, tol = 6 / view.z) {
    const b = box(it); if (p.x < b.x - tol || p.y < b.y - tol || p.x > b.x + b.w + tol || p.y > b.y + b.h + tol) return false;
    if (it.t === 'frame') return p.y < b.y + 4 / view.z || p.x < b.x + tol || p.x > b.x + b.w - tol || p.y > b.y + b.h - tol;   // frames are picked by their edge or name
    if (it.t === 'line') { const [a, c] = ends(it); return segD(p, a, c) < tol + 3; }
    if (it.t === 'pen' || it.t === 'hl') { for (let i = 0; i + 5 < it.pts.length; i += 3) if (segD(p, { x: it.pts[i], y: it.pts[i + 1] }, { x: it.pts[i + 3], y: it.pts[i + 4] }) < tol + it.w / 2) return true; return it.pts.length <= 3; }
    return true;
  }
  const pick = p => { for (let i = items.length - 1; i >= 0; i--) if (items[i].t !== 'frame' && hits(items[i], p)) return items[i]; for (let i = items.length - 1; i >= 0; i--) if (items[i].t === 'frame' && hits(items[i], p)) return items[i]; return null; };
  const selItems = () => items.filter(i => sel.has(i.id));
  const bounds = list => { if (!list.length) return null; let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; list.forEach(i => { const b = box(i); x0 = Math.min(x0, b.x); y0 = Math.min(y0, b.y); x1 = Math.max(x1, b.x + b.w); y1 = Math.max(y1, b.y + b.h); }); return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }; };
  function moveBy(it, dx, dy) { if (BOXY.includes(it.t)) { it.x += dx; it.y += dy; } else if (it.t === 'line') { ['a', 'b'].forEach(k => { if (!it[k].id) { it[k].x += dx; it[k].y += dy; } }); } else { for (let i = 0; i < it.pts.length; i += 3) { it.pts[i] += dx; it.pts[i + 1] += dy; } delete it._b; } }
  const inside = (f, it) => { const b = box(it), cx = b.x + b.w / 2, cy = b.y + b.h / 2; return it !== f && cx > f.x && cx < f.x + f.w && cy > f.y && cy < f.y + f.h; };

  /* ---------- drawing ---------- */
  const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  function wrap(c, text, maxW) { const out = []; String(text || '').split('\n').forEach(par => { let line = ''; par.split(' ').forEach(w => { const t = line ? line + ' ' + w : w; if (c.measureText(t).width > maxW && line) { out.push(line); line = w; } else line = t; }); out.push(line); }); return out; }
  function paint(c, it, ink) {
    c.save();
    if (it.t === 'pen' || it.t === 'hl') {
      c.strokeStyle = it.c; c.lineCap = c.lineJoin = 'round'; if (it.t === 'hl') c.globalAlpha = .35; const P = it.pts;
      if (P.length <= 3) { c.fillStyle = it.c; c.beginPath(); c.arc(P[0], P[1], it.w / 2, 0, 7); c.fill(); }
      for (let i = 0; i + 5 < P.length; i += 3) { c.lineWidth = it.t === 'hl' ? it.w : Math.max(.6, it.w * (.35 + (P[i + 2] + P[i + 5]) * .65)); c.beginPath(); c.moveTo(P[i], P[i + 1]); c.lineTo(P[i + 3], P[i + 4]); c.stroke(); }
    } else if (it.t === 'line') {
      const [a, b] = ends(it), an = Math.atan2(b.y - a.y, b.x - a.x); c.strokeStyle = c.fillStyle = it.c; c.lineWidth = 2.5; c.lineCap = 'round'; c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke();
      c.beginPath(); c.moveTo(b.x, b.y); c.lineTo(b.x - 13 * Math.cos(an - .42), b.y - 13 * Math.sin(an - .42)); c.lineTo(b.x - 13 * Math.cos(an + .42), b.y - 13 * Math.sin(an + .42)); c.closePath(); c.fill();
    } else if (it.t === 'img') {
      let im = imgs.get(it.id); if (!im) { im = new Image(); im.onload = draw; im.src = it.src; imgs.set(it.id, im); } if (im.complete && im.naturalWidth) c.drawImage(im, it.x, it.y, it.w, it.h); else { c.fillStyle = '#8884'; c.fillRect(it.x, it.y, it.w, it.h); }
    } else if (it.t === 'frame') {
      c.fillStyle = css('--s1') || '#fff'; c.strokeStyle = css('--line2') || '#999'; c.lineWidth = 1.5 / view.z; c.fillRect(it.x, it.y, it.w, it.h); c.strokeRect(it.x, it.y, it.w, it.h);
      c.fillStyle = ink; c.font = `600 ${13 / view.z}px Geist, sans-serif`; c.fillText(it.name || 'Frame', it.x, it.y - 6 / view.z);
    } else {
      const { x, y, w, h: hh } = it; c.beginPath();
      if (it.t === 'ellipse') c.ellipse(x + w / 2, y + hh / 2, w / 2, hh / 2, 0, 0, 7);
      else if (it.t === 'diamond') { c.moveTo(x + w / 2, y); c.lineTo(x + w, y + hh / 2); c.lineTo(x + w / 2, y + hh); c.lineTo(x, y + hh / 2); c.closePath(); }
      else if (it.t === 'note') c.roundRect(x, y, w, hh, 4); else c.rect(x, y, w, hh);
      if (it.t === 'note') { c.shadowColor = 'rgba(0,0,0,.22)'; c.shadowBlur = 10; c.shadowOffsetY = 3; c.fillStyle = it.c; c.fill(); c.shadowColor = 'transparent'; }
      else if (it.t !== 'text') { c.fillStyle = it.c + '26'; c.fill(); c.strokeStyle = it.c; c.lineWidth = 2.5; c.stroke(); }
      if (it.text && it !== editing) {
        const fs = it.s || (it.t === 'text' ? 22 : 16); c.font = `${it.t === 'text' ? 600 : 500} ${fs}px Geist, sans-serif`; c.fillStyle = it.t === 'note' ? '#2a2024' : it.t === 'text' ? it.c : ink; c.textBaseline = 'top';
        const pad = it.t === 'text' ? 2 : 12, lines = wrap(c, it.text, w - pad * 2), lh = fs * 1.3, center = it.t !== 'text' && it.t !== 'note';
        const y0 = center ? y + (hh - lines.length * lh) / 2 : y + pad; c.textAlign = center ? 'center' : 'left';
        lines.forEach((l, i) => c.fillText(l, center ? x + w / 2 : x + pad, y0 + i * lh));
      }
    }
    c.restore();
  }
  function draw() {
    if (!open) return; const r = cv.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1);
    if (cv.width !== Math.round(r.width * d) || cv.height !== Math.round(r.height * d)) { cv.width = Math.round(r.width * d); cv.height = Math.round(r.height * d); }
    const ink = css('--tx') || '#222';
    g.setTransform(d, 0, 0, d, 0, 0); g.fillStyle = css('--s0') || css('--s1') || '#f4efe9'; g.fillRect(0, 0, r.width, r.height);
    // endless dotted paper
    let step = 24; while (step * view.z < 14) step *= 4; g.fillStyle = css('--line2') || '#bbb';
    const x0 = Math.floor(view.x / step) * step, y0 = Math.floor(view.y / step) * step;
    for (let x = x0; (x - view.x) * view.z < r.width; x += step) for (let y = y0; (y - view.y) * view.z < r.height; y += step) g.fillRect((x - view.x) * view.z - 1, (y - view.y) * view.z - 1, 2, 2);
    g.setTransform(d * view.z, 0, 0, d * view.z, -view.x * view.z * d, -view.y * view.z * d);
    items.filter(i => i.t === 'frame').forEach(i => paint(g, i, ink)); items.filter(i => i.t !== 'frame').forEach(i => paint(g, i, ink));
    if (drag && drag.temp) paint(g, drag.temp, ink);
    const ac = css('--ac') || '#ff7a3d'; g.strokeStyle = ac; g.lineWidth = 1.5 / view.z;
    selItems().forEach(i => { const b = box(i); g.strokeRect(b.x - 3 / view.z, b.y - 3 / view.z, b.w + 6 / view.z, b.h + 6 / view.z); });
    const one = sel.size === 1 && selItems()[0]; if (one && BOXY.includes(one.t)) { const s = 9 / view.z; g.fillStyle = '#fff'; g.fillRect(one.x + one.w - s / 2, one.y + one.h - s / 2, s, s); g.strokeRect(one.x + one.w - s / 2, one.y + one.h - s / 2, s, s); }
    if (drag && drag.marquee) { const m = drag.marquee; g.fillStyle = ac + '22'; g.fillRect(m.x, m.y, m.w, m.h); g.strokeRect(m.x, m.y, m.w, m.h); }
    drawPeers();
    zoomLbl.textContent = Math.round(view.z * 100) + '%';
  }

  /* ---------- live session: other people's cursors, and changes that arrive from them ---------- */
  let peers = [], live = null;           // peers: [{ id, name, color, x, y }] in board units; live: { code, n, max } or null
  function drawPeers() {
    if (!peers.length) return; g.save(); const d = Math.min(2, devicePixelRatio || 1); g.setTransform(d, 0, 0, d, 0, 0);
    peers.forEach(p => { if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) return; const sx = (p.x - view.x) * view.z, sy = (p.y - view.y) * view.z;
      g.fillStyle = p.color; g.strokeStyle = '#fff'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(sx, sy); g.lineTo(sx + 4, sy + 17); g.lineTo(sx + 8.5, sy + 11); g.lineTo(sx + 15.5, sy + 10.5); g.closePath(); g.fill(); g.stroke();
      g.font = '600 12px system-ui,sans-serif'; const t = String(p.name || 'Someone').slice(0, 18), w = g.measureText(t).width + 14;
      g.beginPath(); g.roundRect(sx + 12, sy + 16, w, 20, 10); g.fill(); g.fillStyle = '#fff'; g.fillText(t, sx + 19, sy + 30); });
    g.restore();
  }
  const busy = id => !!((drag && ((drag.move && drag.move.some(i => i.id === id)) || (drag.resize && drag.resize.id === id))) || (editing && editing.id === id));
  // Someone else changed, added (it) or deleted (null) one item. Undo history is rewritten too, so undoing your own step never undoes theirs.
  function applyRemote(id, it) {
    const put = list => { const i = list.findIndex(x => x.id === id); if (!it) { if (i >= 0) list.splice(i, 1); } else if (i >= 0) list[i] = JSON.parse(JSON.stringify(it)); else list.push(JSON.parse(JSON.stringify(it))); return list; };
    if (!open) { const b = ctx.project.board || (ctx.project.board = { items: [], view: { x: -480, y: -300, z: 1 } }); b.items = put(Array.isArray(b.items) ? b.items : []); mineRef = b; return; }
    if (busy(id)) return false;           // you are moving or typing in it right now: yours wins, and is sent when you let go
    put(items); if (!it) sel.delete(id); else if (it.t === 'img') imgs.delete(id);
    const fix = st => { try { return JSON.stringify(put(JSON.parse(st))); } catch (e) { return st; } };
    last = fix(last); undo = undo.map(fix); redo = redo.map(fix);
    mineRef = ctx.project.board = { items: items.map(clean), view: { ...view } };
    draw(); if (sel.size) bar(); return true;
  }

  /* ---------- pointer input: mouse, touch and pen ---------- */
  const touches = new Map(); let pinch = null;
  const zoomAt = (sx, sy, f) => { const z = Math.max(.08, Math.min(6, view.z * f)), w = toWorld(sx, sy); view.z = z; view.x = w.x - sx / z; view.y = w.y - sy / z; draw(); };
  cv.addEventListener('wheel', e => { e.preventDefault(); const p = pos(e); if (e.ctrlKey || e.metaKey || (e.deltaMode === 0 && !e.deltaX && Math.abs(e.deltaY) >= 50 && Number.isInteger(e.deltaY))) zoomAt(p.sx, p.sy, Math.exp(-e.deltaY * (e.ctrlKey ? .01 : .0015))); else { view.x += e.deltaX / view.z; view.y += e.deltaY / view.z; draw(); } }, { passive: false });
  cv.addEventListener('pointerdown', e => {
    cv.focus(); endEdit(); if (e.pointerType === 'pen') penSeen = true;
    const p = pos(e); cv.setPointerCapture(e.pointerId);
    if (e.pointerType === 'touch') { touches.set(e.pointerId, p); if (touches.size === 2) { const [a, b] = [...touches.values()]; pinch = { d: Math.hypot(a.sx - b.sx, a.sy - b.sy), z: view.z }; if (drag && drag.temp) drag = null; return; } }
    const drawing = ['pen', 'hl', 'eraser'].includes(tool);
    if (tool === 'hand' || spaceDown || e.button === 1 || (e.pointerType === 'touch' && penSeen && drawing)) { drag = { pan: true, sx: p.sx, sy: p.sy, vx: view.x, vy: view.y }; return; }   // with a pencil in use, a finger moves the paper (palm rest does not draw)
    if (tool === 'pen' || tool === 'hl') { drag = { temp: { id: uid(), t: tool, c: color, w: tool === 'hl' ? size * 5 : size, pts: [p.x, p.y, pr(e)] } }; }
    else if (tool === 'eraser') { drag = { erase: true, n: 0 }; erase(p); }
    else if (tool === 'line') { const it = pick(p); drag = { temp: { id: uid(), t: 'line', c: color, a: it && it.t !== 'line' ? { id: it.id } : { x: p.x, y: p.y }, b: { x: p.x, y: p.y } } }; }
    else if (tool !== 'select') { drag = { make: true, x0: p.x, y0: p.y, temp: { id: uid(), t: tool, x: p.x, y: p.y, w: 1, h: 1, c: tool === 'note' ? NOTE_COLORS[items.length % NOTE_COLORS.length] : color, text: '', ...(tool === 'frame' ? { name: 'Frame ' + (items.filter(i => i.t === 'frame').length + 1) } : {}) } }; }
    else {
      const one = sel.size === 1 && selItems()[0], s = 12 / view.z;
      if (one && BOXY.includes(one.t) && Math.abs(p.x - one.x - one.w) < s && Math.abs(p.y - one.y - one.h) < s) { drag = { resize: one, moved: false }; return; }
      const it = pick(p);
      if (it) { if (e.shiftKey) { sel.has(it.id) ? sel.delete(it.id) : sel.add(it.id); } else if (!sel.has(it.id)) { sel.clear(); sel.add(it.id); }
        const group = new Set(selItems()); selItems().filter(i => i.t === 'frame').forEach(f => items.forEach(i => { if (inside(f, i)) group.add(i); }));
        drag = { move: [...group], lx: p.x, ly: p.y, moved: false, hit: it }; }
      else { if (!e.shiftKey) sel.clear(); drag = { marquee: { x: p.x, y: p.y, w: 0, h: 0 }, x0: p.x, y0: p.y }; }
      bar();
    }
    draw();
  });
  const pr = e => e.pointerType === 'pen' ? Math.max(.05, e.pressure || .5) : .5;
  function erase(p) { const n = items.length; items = items.filter(i => !((i.t === 'pen' || i.t === 'hl' || i.t === 'line') && hits(i, p, 10 / view.z))); if (drag) drag.n += n - items.length; }
  cv.addEventListener('pointermove', e => {
    const p = pos(e); bus.emit('board-pointer', p.x, p.y);
    if (e.pointerType === 'touch' && touches.has(e.pointerId)) { const o = touches.get(e.pointerId); touches.set(e.pointerId, p);
      if (pinch && touches.size === 2) { const [a, b] = [...touches.values()], d = Math.hypot(a.sx - b.sx, a.sy - b.sy), mx = (a.sx + b.sx) / 2, my = (a.sy + b.sy) / 2; view.x -= (p.sx - o.sx) / 2 / view.z; view.y -= (p.sy - o.sy) / 2 / view.z; zoomAt(mx, my, pinch.z * d / pinch.d / view.z); return; } }
    if (!drag) return;
    if (drag.pan) { view.x = drag.vx - (p.sx - drag.sx) / view.z; view.y = drag.vy - (p.sy - drag.sy) / view.z; }
    else if (drag.erase) erase(p);
    else if (drag.temp && (drag.temp.t === 'pen' || drag.temp.t === 'hl')) { (e.getCoalescedEvents ? e.getCoalescedEvents() : [e]).forEach(ce => { const q = pos(ce), P = drag.temp.pts, n = P.length; if (Math.hypot(q.x - P[n - 3], q.y - P[n - 2]) > .7 / view.z) P.push(q.x, q.y, pr(ce)); }); }
    else if (drag.temp && drag.temp.t === 'line') { drag.temp.b = { x: p.x, y: p.y }; }
    else if (drag.make) { const t = drag.temp; t.x = Math.min(drag.x0, p.x); t.y = Math.min(drag.y0, p.y); t.w = Math.abs(p.x - drag.x0); t.h = Math.abs(p.y - drag.y0); }
    else if (drag.resize) { const it = drag.resize; it.w = Math.max(24, p.x - it.x); it.h = Math.max(24, p.y - it.y); drag.moved = true; }
    else if (drag.move) { const dx = p.x - drag.lx, dy = p.y - drag.ly; if (drag.moved || Math.hypot(dx, dy) > 3 / view.z) { drag.move.forEach(i => moveBy(i, dx, dy)); drag.lx = p.x; drag.ly = p.y; drag.moved = true; } }
    else if (drag.marquee) { const m = drag.marquee; m.x = Math.min(drag.x0, p.x); m.y = Math.min(drag.y0, p.y); m.w = Math.abs(p.x - drag.x0); m.h = Math.abs(p.y - drag.y0); }
    draw();
  });
  const up = e => {
    touches.delete(e.pointerId); if (touches.size < 2) pinch = null;
    const d = drag; drag = null; if (!d) return; const p = pos(e);
    if (d.pan) { store(); return; }
    if (d.erase) { if (d.n) commit(); return; }
    if (d.temp && (d.temp.t === 'pen' || d.temp.t === 'hl')) { items.push(d.temp); commit(); return; }
    if (d.temp && d.temp.t === 'line') { const it = pick(p), t = d.temp; if (it && it.t !== 'line' && it.id !== t.a.id) t.b = { id: it.id }; const [a, b] = ends(t); if (Math.hypot(a.x - b.x, a.y - b.y) > 8) { items.push(t); commit(); } else draw(); return; }
    if (d.make) { const t = d.temp, tiny = t.w < 12 && t.h < 12, def = { note: [180, 150], text: [220, 44], frame: [640, 420] }[t.t] || [150, 100]; if (tiny) { t.x = d.x0; t.y = d.y0; t.w = def[0]; t.h = def[1]; } items.push(t); sel.clear(); sel.add(t.id); setTool('select'); commit(); if (t.t !== 'frame') edit(t); return; }
    if (d.resize || d.move) { if (d.moved) commit(); else if (d.hit && e.detail !== 2) draw(); return; }
    if (d.marquee) { const m = d.marquee; if (m.w > 4 || m.h > 4) items.forEach(i => { const b = box(i); if (b.x >= m.x && b.y >= m.y && b.x + b.w <= m.x + m.w && b.y + b.h <= m.y + m.h) sel.add(i.id); }); bar(); draw(); }
  };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  cv.addEventListener('dblclick', e => { const it = pick(pos(e)); if (it && BOXY.includes(it.t) && it.t !== 'img') edit(it); else if (!it) { const p = pos(e), t = { id: uid(), t: 'note', x: p.x - 90, y: p.y - 75, w: 180, h: 150, c: NOTE_COLORS[items.length % NOTE_COLORS.length], text: '' }; items.push(t); sel.clear(); sel.add(t.id); commit(); edit(t); } });

  /* ---------- typing into a note, shape, text or frame name ---------- */
  const ta = h('textarea', { class: 'bd-edit', hidden: true, 'aria-label': 'Text' });
  function edit(it) {
    editing = it; const frame = it.t === 'frame', r = { x: (it.x - view.x) * view.z, y: (it.y - view.y) * view.z, w: it.w * view.z, h: it.h * view.z };
    Object.assign(ta.style, { left: r.x + 'px', top: (frame ? r.y - 30 : r.y) + 'px', width: Math.max(120, r.w) + 'px', height: (frame ? 28 : Math.max(36, r.h)) + 'px', fontSize: (frame ? 14 : (it.s || (it.t === 'text' ? 22 : 16)) * view.z) + 'px', background: it.t === 'note' ? it.c : 'var(--s1)', color: it.t === 'note' ? '#2a2024' : 'var(--tx)' });
    ta.value = frame ? (it.name || '') : (it.text || ''); ta.hidden = false; draw(); setTimeout(() => { ta.focus(); ta.select(); }, 0);
  }
  function endEdit() { if (!editing) return; const it = editing; editing = null; ta.hidden = true; const v = ta.value.trim(); if (it.t === 'frame') it.name = v || it.name; else it.text = v; if (!v && it.t === 'text') items = items.filter(i => i !== it); commit(); }
  ta.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Escape' || (e.key === 'Enter' && (e.metaKey || e.ctrlKey || (editing && editing.t === 'frame')))) { e.preventDefault(); endEdit(); cv.focus(); } });
  ta.addEventListener('blur', endEdit);

  /* ---------- actions ---------- */
  function setTool(t) { tool = t; root.querySelectorAll('.bd-tools button').forEach(b => { const on = b.dataset.tool === t; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); }); cv.style.cursor = t === 'select' ? 'default' : t === 'hand' ? 'grab' : 'crosshair'; }
  const del = () => { if (!sel.size) return; const gone = new Set(sel); items = items.filter(i => !gone.has(i.id) && !(i.t === 'line' && (gone.has(i.a.id) || gone.has(i.b.id)))); sel.clear(); commit(); };
  const dup = () => { const made = selItems().filter(i => i.t !== 'line').map(i => { const c = JSON.parse(JSON.stringify(clean(i))); c.id = uid(); moveBy(c, 24, 24); return c; }); if (!made.length) return; items.push(...made); sel = new Set(made.map(i => i.id)); commit(); };
  const front = () => { const s = selItems(); items = items.filter(i => !sel.has(i.id)).concat(s); commit(); };
  function align(how) {
    const list = selItems().filter(i => i.t !== 'line'); if (list.length < 2) return; const B = bounds(list);
    if (how === 'dh' || how === 'dv') { const ax = how === 'dh' ? 'x' : 'y', ln = how === 'dh' ? 'w' : 'h', s = [...list].sort((a, b) => box(a)[ax] - box(b)[ax]), tot = s.reduce((n, i) => n + box(i)[ln], 0), gap = (B[ln] - tot) / (s.length - 1); let at = B[ax]; s.forEach(i => { const b = box(i); moveBy(i, how === 'dh' ? at - b.x : 0, how === 'dv' ? at - b.y : 0); at += b[ln] + gap; }); }
    else list.forEach(i => { const b = box(i); moveBy(i, how === 'l' ? B.x - b.x : how === 'c' ? B.x + B.w / 2 - b.x - b.w / 2 : how === 'r' ? B.x + B.w - b.x - b.w : 0, how === 't' ? B.y - b.y : how === 'm' ? B.y + B.h / 2 - b.y - b.h / 2 : how === 'b' ? B.y + B.h - b.y - b.h : 0); });
    commit();
  }
  function recolor(c) { color = c; let n = 0; selItems().forEach(i => { if (i.t !== 'img' && i.t !== 'frame' && !(i.t === 'note' && !NOTE_COLORS.includes(c) && c === '#2a2024')) { i.c = c; n++; } }); if (n) commit(); else bar(); }
  function fit() { const B = bounds(items), r = cv.getBoundingClientRect(); if (!B) { view = { x: -r.width / 2, y: -r.height / 2, z: 1 }; return draw(); } const z = Math.max(.08, Math.min(2, Math.min(r.width / (B.w + 120), r.height / (B.h + 120)))); view = { z, x: B.x + B.w / 2 - r.width / 2 / z, y: B.y + B.h / 2 - r.height / 2 / z }; draw(); store(); }
  function render(list, scale = 2, pad = 24) { const B = bounds(list); if (!B) return null; const c = document.createElement('canvas'); const k = Math.min(scale, 2400 / Math.max(B.w + pad * 2, B.h + pad * 2)); c.width = Math.ceil((B.w + pad * 2) * k); c.height = Math.ceil((B.h + pad * 2) * k); const x = c.getContext('2d'); x.fillStyle = '#ffffff'; x.fillRect(0, 0, c.width, c.height); x.setTransform(k, 0, 0, k, (pad - B.x) * k, (pad - B.y) * k); const z = view.z; view.z = 1; list.filter(i => i.t === 'frame').forEach(i => paint(x, i, '#2a2024')); list.filter(i => i.t !== 'frame').forEach(i => paint(x, i, '#2a2024')); view.z = z; return c; }
  const chosen = () => { let list = selItems(); list.filter(i => i.t === 'frame').forEach(f => items.forEach(i => { if (inside(f, i) && !list.includes(i)) list.push(i); })); return list.length ? list : items; };
  function exportPng() { const c = render(chosen()); if (!c) return ctx.toast('The board is empty. Draw or add a note first.'); c.toBlob(b => { const a = h('a', { href: URL.createObjectURL(b), download: 'whiteboard.png' }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }); }

  /* ---------- the link with the studio ---------- */
  function toSigns() {
    const list = selItems().filter(i => i.text && BOXY.includes(i.t)).slice(0, 8); if (!list.length) return ctx.toast('Select one or more notes with words on them first.');
    list.forEach((n, i) => { const o = ctx.addAsset('sign', { name: n.text.slice(0, 18) || 'Note', pos: [ctx.controls.target.x - (list.length - 1) + i * 2, 0, ctx.settings.mode2d ? 0 : ctx.controls.target.z] }); if (o) { o.userData.text = n.text.slice(0, 80); ctx.applyText(o); } });
    close(); ctx.toast(list.length + (list.length > 1 ? ' notes are now signs in your world.' : ' note is now a sign in your world.'));
  }
  function toPicture() { const c = render(chosen(), 2, 12); if (!c) return ctx.toast('The board is empty. Draw something first.'); c.toBlob(b => { ctx.importFiles([new File([b], 'whiteboard-drawing.png', { type: 'image/png' })]); close(); ctx.toast('Your drawing is now a picture in your world. Move and resize it like any object.'); }); }
  function fromStudio() {
    try { ctx.renderer.render(ctx.scene, ctx.camera); const src = ctx.renderer.domElement, c = document.createElement('canvas'); c.width = 640; c.height = Math.round(640 * src.height / src.width); c.getContext('2d').drawImage(src, 0, 0, c.width, c.height);
      const r = cv.getBoundingClientRect(), w = toWorld(r.width / 2, r.height / 2), it = { id: uid(), t: 'img', src: c.toDataURL('image/jpeg', .8), x: w.x - 200, y: w.y - 200 * c.height / c.width, w: 400, h: 400 * c.height / c.width }; items.push(it); sel.clear(); sel.add(it.id); setTool('select'); commit(); ctx.toast('A snapshot of your world is on the board. Draw on it to plan changes.');
    } catch (e) { ctx.toast('Could not take a snapshot of the world.'); }
  }
  async function brainstorm() {
    const topic = prompt('What are you planning? For example: a game about cleaning the ocean'); if (!topic) return;
    ctx.toast('Asking Claude for sticky notes…');
    try { const s = window.claude && await window.claude.use('sample'); if (!s) throw 0; const r = await s(`A student is planning a creative project in a classroom media studio: "${topic.slice(0, 300)}". Write 8 short sticky notes that are QUESTIONS or prompts to help the student think (who is it for, what happens, what could go wrong, what to build first). Do not design it for them. Reply with ONLY a JSON array of 8 strings, each under 12 words.`, { modelTier: 'quick', cache: false });
      const arr = JSON.parse((r.text.match(/\[[\s\S]*\]/) || [r.text])[0]).slice(0, 10).map(String); const rc = cv.getBoundingClientRect(), w = toWorld(rc.width / 2, rc.height / 2); sel.clear();
      arr.forEach((t, i) => { const it = { id: uid(), t: 'note', x: w.x - 400 + (i % 4) * 200, y: w.y - 170 + Math.floor(i / 4) * 170, w: 180, h: 150, c: NOTE_COLORS[i % NOTE_COLORS.length], text: t.slice(0, 120) }; items.push(it); sel.add(it.id); }); setTool('select'); commit();
    } catch (e) { ctx.toast('The AI helper is not available here. Open this studio inside Claude to use it.'); }
  }

  /* ---------- chrome ---------- */
  const zoomLbl = h('button', { class: 'bd-zoom', title: 'Back to 100%', onclick: () => { const r = cv.getBoundingClientRect(); zoomAt(r.width / 2, r.height / 2, 1 / view.z); } }, '100%');
  const tools = h('div', { class: 'bd-tools', role: 'toolbar', 'aria-label': 'Whiteboard tools', 'aria-orientation': 'vertical' }, TOOLS.map(([id, tip, key]) => h('button', { 'data-tool': id, title: tip + ' (' + key + ')', 'aria-label': tip, onclick: () => setTool(id) }, svg(IC[id]))));
  const top = h('div', { class: 'bd-top' });
  const selBar = h('div', { class: 'bd-sel', hidden: true, role: 'toolbar', 'aria-label': 'Selection' });
  // The live pill sits over the top-right of the paper, so it never falls off a crowded toolbar.
  const livePill = h('div', { class: 'bd-live' });
  if (!document.getElementById('bd-live-css')) document.head.append(h('style', { id: 'bd-live-css' }, `
    #board .bd-live { position: absolute; top: 12px; right: 12px; z-index: 5; display: flex; }
    #board .bd-live button { display: inline-flex; align-items: center; gap: 8px; height: 34px; padding: 0 12px 0 10px; border-radius: 17px; font-family: inherit; font-size: 13px; font-weight: 600; color: #fff;
      background: linear-gradient(90deg, #0E7490, #7C3AED); border: 1px solid rgba(255,255,255,.18); box-shadow: 0 4px 16px rgba(0,0,0,.35); cursor: pointer; }
    #board .bd-live button.on { background: rgba(10,16,32,.88); border-color: rgba(0,212,255,.45); }
    #board .bd-live .bd-livedot { width: 8px; height: 8px; border-radius: 50%; background: #3ddc84; box-shadow: 0 0 8px #3ddc84; }
    #board .bd-live .bd-dots { display: inline-flex; margin-left: 2px; }
    #board .bd-live .bd-dot { width: 22px; height: 22px; border-radius: 50%; margin-left: -6px; border: 2px solid rgba(10,16,32,.9); display: inline-flex; align-items: center; justify-content: center; font-family: inherit; font-size: 11px; font-weight: 700; color: #fff; font-style: normal; }
  `));
  function drawLive() {
    const dots = peers.slice(0, 5).map(p => h('i', { class: 'bd-dot', style: 'background:' + p.color, title: p.name }, String(p.name || '?').slice(0, 1).toUpperCase()));
    livePill.replaceChildren(h('button', { class: live ? 'on' : '', title: live ? 'Live session ' + live.code + ': click for the join code and who is here' : 'Start a live session: everyone with the join code draws on this board with you', 'aria-label': live ? 'Live session, code ' + live.code + ', ' + live.n + ' here' : 'Start a live session', onclick: () => ctx.collab && ctx.collab.open() },
      live ? h('span', { class: 'bd-livedot', 'aria-hidden': 'true' }) : null, live ? 'Live · ' + live.code : 'Go live', dots.length ? h('span', { class: 'bd-dots' }, ...dots) : null));
  }
  const btn = (label, fn, title, cls) => h('button', { class: cls || '', title: title || label, 'aria-label': title || label, onclick: fn }, label);
  function bar() {
    const n = selItems().filter(i => i.t !== 'line').length;
    top.replaceChildren(
      ctx.pageTabs('board'),
      h('span', { class: 'bd-group' }, btn('Undo', doUndo), btn('Redo', doRedo)),
      h('span', { class: 'bd-group bd-colors', role: 'group', 'aria-label': 'Colour' }, (tool === 'note' ? NOTE_COLORS : COLORS).concat(tool === 'note' ? [] : NOTE_COLORS.slice(0, 0)).map(c => h('button', { class: 'bd-sw' + (c === color ? ' on' : ''), style: 'background:' + c, title: 'Colour', 'aria-label': 'Colour ' + (NAMES[c] || c), 'aria-pressed': String(c === color), onclick: () => recolor(c) }))),
      h('span', { class: 'bd-group', role: 'group', 'aria-label': 'Pen size' }, [[2, 'Thin'], [4, 'Medium'], [9, 'Thick']].map(([s, l]) => h('button', { class: s === size ? 'on' : '', 'aria-pressed': String(s === size), title: l + ' pen', onclick: () => { size = s; bar(); } }, l))),
      h('span', { class: 'bd-spacer' }),
      h('span', { class: 'bd-group bd-link' }, btn('Notes → signs', toSigns, 'Turn the selected notes into signs in your world'), btn('Drawing → picture', toPicture, 'Put the selected drawing (or the whole board) into your world as a picture'), btn('World → board', fromStudio, 'Bring a snapshot of your world here to draw on')),
      h('span', { class: 'bd-group' }, btn('AI notes', brainstorm, 'Claude adds sticky notes with questions to help you plan'), btn('Save PNG', exportPng, 'Download the selection or the whole board as an image')),
      h('span', { class: 'bd-group' }, btn('−', () => { const r = cv.getBoundingClientRect(); zoomAt(r.width / 2, r.height / 2, 1 / 1.25); }, 'Zoom out'), zoomLbl, btn('+', () => { const r = cv.getBoundingClientRect(); zoomAt(r.width / 2, r.height / 2, 1.25); }, 'Zoom in'), btn('Fit', fit, 'Show everything')));
    selBar.hidden = !sel.size; selBar.replaceChildren(...[
      h('span', { class: 'bd-group' }, btn('Duplicate', dup), btn('To front', front), btn('Delete', del)),
      n > 1 ? h('span', { class: 'bd-group', role: 'group', 'aria-label': 'Align' }, btn('⇤', () => align('l'), 'Align left'), btn('↔', () => align('c'), 'Align centres'), btn('⇥', () => align('r'), 'Align right'), btn('⤒', () => align('t'), 'Align top'), btn('↕', () => align('m'), 'Align middles'), btn('⤓', () => align('b'), 'Align bottom'), n > 2 ? btn('Space →', () => align('dh'), 'Space evenly across') : null, n > 2 ? btn('Space ↓', () => align('dv'), 'Space evenly down') : null) : null,
    ].filter(Boolean));
  }
  const empty = h('p', { class: 'bd-hint' }, 'This paper never ends. Pick the pen and draw, or double-click anywhere for a sticky note. Two fingers move and zoom.');
  root.append(top, h('div', { class: 'bd-body' }, tools, h('div', { class: 'bd-stage' }, cv, ta, empty, selBar, livePill)));

  window.addEventListener('keydown', e => {
    if (!open) return; if (e.target === ta || /INPUT|TEXTAREA/.test(e.target.tagName)) return; e.stopImmediatePropagation();
    const k = e.key.toLowerCase(), mod = e.ctrlKey || e.metaKey;
    if (e.target.tagName === 'BUTTON' && (k === ' ' || k === 'enter' || k === 'delete' || k === 'backspace')) return;   // let a focused button work as a button
    if (k === ' ') { spaceDown = true; e.preventDefault(); } else if (mod && k === 'z') { e.preventDefault(); e.shiftKey ? doRedo() : doUndo(); } else if (mod && k === 'y') { e.preventDefault(); doRedo(); }
    else if (mod && k === 'd') { e.preventDefault(); dup(); } else if (mod && k === 'a') { e.preventDefault(); sel = new Set(items.map(i => i.id)); bar(); draw(); }
    else if (k === 'delete' || k === 'backspace') { e.preventDefault(); del(); } else if (k === 'escape') { setTool('select'); sel.clear(); bar(); draw(); }
    else if (!mod) { const t = TOOLS.find(x => x[2].toLowerCase() === k); if (t) { setTool(t[0]); bar(); } }
  }, true);
  window.addEventListener('keyup', e => { if (e.key === ' ') spaceDown = false; }, true);
  new ResizeObserver(() => draw()).observe(cv);
  bus.on('frame', () => { if (open) empty.hidden = items.length > 0 || !!drag; });

  function show() { if (ctx.playing) ctx.stopPlay(); load(); open = true; root.hidden = false; document.body.classList.add('boarding'); if (!ctx.project.board) { const r = cv.getBoundingClientRect(); view = { x: -r.width / 2, y: -r.height / 2, z: 1 }; } setTool('select'); bar(); draw(); cv.focus(); }
  function close() { endEdit(); store(); open = false; root.hidden = true; document.body.classList.remove('boarding'); ctx.studioClosed && ctx.studioClosed('board'); }
  ctx.openBoard = show; ctx.closeBoard = close; ctx.board = { get items() { return items; }, get open() { return open; }, add: it => { items.push({ id: uid(), ...it }); commit(); }, render, setTool,
    applyRemote, setPeers: list => { peers = Array.isArray(list) ? list : []; drawLive(); if (open) draw(); }, setLive: l => { live = l || null; drawLive(); } };
  drawLive();
}
