// Nexus Studio — Design Studio. Page layout for posters, social posts, slides and cards: text, shapes and pictures on pages,
// with templates, a brand kit, alignment and layer order. Everything is drawn on a canvas, so what you see is what exports.
import { h } from './ui.js';
const uid = () => Math.random().toString(36).slice(2, 9);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const SIZES = { post: ['Square post', 1080, 1080], poster: ['Poster', 1080, 1350], story: ['Tall story', 1080, 1920], slide: ['Slide (wide)', 1920, 1080], flyer: ['Flyer (A4)', 1240, 1754], card: ['Card', 1050, 600], thumb: ['Video thumbnail', 1280, 720] };
const FONTS = { display: ['Display', 'Geist, sans-serif'], clean: ['Clean', 'Geist, system-ui, sans-serif'], serif: ['Serif', 'Georgia, "Times New Roman", serif'], mono: ['Mono', 'ui-monospace, Menlo, Consolas, monospace'], hand: ['Handwritten', '"Comic Sans MS", "Segoe Print", cursive'] };
const KITS = { Nexus: ['#16171a', '#5b93ff', '#f0668a', '#3ecf8e', '#ffffff'], Sunrise: ['#2a2024', '#ff6b5e', '#f2a516', '#0a7f8f', '#fff8ee'], Forest: ['#10261c', '#2bb673', '#c7e36b', '#f5f1e3', '#ffffff'], Mono: ['#111111', '#555555', '#bbbbbb', '#eeeeee', '#ffffff'] };
const T = (text, x, y, w, size, o) => ({ id: uid(), t: 'text', x, y, w, h: size * 1.3, text, size, font: 'display', weight: 800, align: 'center', color: '#ffffff', lh: 1.15, ...o });
const S = (t, x, y, w, hh, fill, o) => ({ id: uid(), t, x, y, w, h: hh, fill, stroke: null, sw: 0, radius: 0, ...o });
const TEMPLATES = {
  'Event poster': (W, H, k) => ({ bg: k[0], items: [S('ellipse', W * .55, -H * .1, W * .8, W * .8, k[2], { op: .85 }), S('ellipse', -W * .25, H * .55, W * .8, W * .8, k[1], { op: .8 }), T('BIG EVENT', W * .08, H * .3, W * .84, W * .16, { color: k[4] }), T('Friday · 3 pm · Main hall', W * .08, H * .52, W * .84, W * .05, { font: 'clean', weight: 600, color: k[4] }), S('rect', W * .3, H * .82, W * .4, H * .06, k[4], { radius: 99 }), T('Join us', W * .3, H * .832, W * .4, W * .04, { color: k[0] })] }),
  'Quote': (W, H, k) => ({ bg: k[4], items: [S('rect', W * .08, H * .12, W * .02, H * .76, k[2]), T('“Write a line worth sharing here.”', W * .16, H * .3, W * .74, W * .085, { align: 'left', color: k[0], font: 'serif', weight: 700 }), T('— Your name', W * .16, H * .72, W * .74, W * .04, { align: 'left', color: k[3], font: 'clean', weight: 600 })] }),
  'Title slide': (W, H, k) => ({ bg: k[0], items: [S('rect', 0, H * .78, W, H * .22, k[3]), S('rect', W * .08, H * .2, W * .12, H * .012, k[1]), T('Project title', W * .08, H * .26, W * .84, H * .15, { align: 'left', color: k[4] }), T('Your name · Class · Date', W * .08, H * .5, W * .84, H * .05, { align: 'left', color: k[1], font: 'clean', weight: 600 })] }),
  'Game cover': (W, H, k) => ({ bg: k[3], items: [S('rect', W * .06, H * .06, W * .88, H * .88, null, { stroke: k[1], sw: W * .012, radius: W * .04 }), S('ellipse', W * .3, H * .22, W * .4, W * .4, k[2]), T('GAME NAME', W * .1, H * .62, W * .8, W * .13, { color: k[4] }), T('A game by you', W * .1, H * .8, W * .8, W * .045, { font: 'mono', weight: 600, color: k[1] })] }),
};

export function initDesign(ctx) {
  const { bus } = ctx;
  const root = h('div', { id: 'design', class: 'studio', hidden: true, role: 'dialog', 'aria-label': 'Design Studio' }); document.body.append(root);
  const top = h('div', { class: 'st-top' }), side = h('div', { class: 'vd-media dz-add' }), stage = h('div', { class: 'dz-stage' }), props = h('div', { class: 'vd-props' }), strip = h('div', { class: 'dz-pages' });
  const cv = h('canvas', { class: 'dz-canvas', 'aria-label': 'Design page', tabindex: 0 }), g = cv.getContext('2d'); stage.append(cv);
  root.append(top, h('div', { class: 'dz-body' }, side, stage, props), strip);
  let D, open = false, pg = 0, sel = null, undo = [], redo = [], last = '', guides = [];
  const imgs = new Map(), img = src => { let i = imgs.get(src); if (!i) { i = new Image(); i.onload = () => open && render(); i.src = src; imgs.set(src, i); } return i; };
  const fresh = () => { const [, w, hh] = SIZES.poster; return { size: 'poster', w, h: hh, kit: 'Nexus', pages: [TEMPLATES['Event poster'](w, hh, KITS.Nexus)] }; };
  const load = () => { D = ctx.project.design && ctx.project.design.pages ? ctx.project.design : fresh(); ctx.project.design = D; pg = clamp(pg, 0, D.pages.length - 1); sel = null; last = JSON.stringify(D); undo = []; redo = []; };
  bus.on('project-loaded', () => { if (open) { load(); draw(); } });
  bus.on('shared-part', p => { if (p === 'design' && open) { load(); draw(); } });   // someone else changed the shared design
  const P = () => D.pages[pg], I = () => P().items.find(i => i.id === sel), kit = () => KITS[D.kit] || KITS.Nexus;
  function commit() { const now = JSON.stringify(D); if (now !== last) { undo.push(last); if (undo.length > 60) undo.shift(); redo = []; last = now; } ctx.project.design = D; bus.emit('changed'); draw(); }
  const restore = s => { last = s; D = JSON.parse(s); ctx.project.design = D; pg = clamp(pg, 0, D.pages.length - 1); if (!I()) sel = null; bus.emit('changed'); draw(); };
  const btn = (label, fn, title, cls) => h('button', { class: cls || '', title: title || null, onclick: fn }, label);

  /* ---------- typing straight onto the page ---------- */
  let editId = null, ed = null, cropId = null, swapFor = null;
  const over = it => { const im = img(it.src), k = Math.max(it.w / im.naturalWidth, it.h / im.naturalHeight) * (it.pz || 1); return [im.naturalWidth * k - it.w, im.naturalHeight * k - it.h]; };
  function editText(it) { if (ed) ed.blur(); editId = it.id; ed = h('textarea', { class: 'dz-inline', 'aria-label': 'Words. Escape finishes.', spellcheck: 'false', value: it.text });
    const place = () => { const r = cv.getBoundingClientRect(), sr = stage.getBoundingClientRect(), k = r.width / D.w; ed.style.cssText = `left:${r.left - sr.left - stage.clientLeft + stage.scrollLeft + it.x * k}px;top:${r.top - sr.top - stage.clientTop + stage.scrollTop + it.y * k}px;width:${it.w * k}px;height:${Math.max(it.h, it.size * 1.2) * k}px;font:${it.weight || 700} ${it.size * k}px/${it.lh || 1.15} ${FONTS[it.font || 'display'][1]};color:${it.color};text-align:${it.align || 'left'};transform:rotate(${it.rot || 0}deg);text-transform:${it.caps ? 'uppercase' : 'none'}`; };
    ed.oninput = () => { it.text = ed.value; const ta = props.querySelector('textarea'); if (ta) ta.value = it.text; render(); place(); }; ed.onkeydown = e => { e.stopPropagation(); if (e.key === 'Escape' || (e.key === 'Enter' && (e.ctrlKey || e.metaKey))) { e.preventDefault(); ed.blur(); } };
    ed.onblur = () => { const e = ed; if (!e) return; ed = null; editId = null; e.remove(); commit(); cv.focus({ preventScroll: true }); };
    stage.append(ed); render(); place(); ed.focus(); ed.select(); }

  /* ---------- drawing ---------- */
  function lines(c, it) { c.font = `${it.weight || 700} ${it.size}px ${FONTS[it.font || 'display'][1]}`; const out = []; String(it.text || '').split('\n').forEach(par => { let line = ''; par.split(' ').forEach(w => { const x = line ? line + ' ' + w : w; if (c.measureText(x).width > it.w && line) { out.push(line); line = w; } else line = x; }); out.push(line); }); return out; }
  function paintItem(c, it) {
    c.save(); c.globalAlpha = it.op ?? 1; c.translate(it.x + it.w / 2, it.y + it.h / 2); c.rotate((it.rot || 0) * Math.PI / 180); c.translate(-it.w / 2, -it.h / 2);
    if (it.t === 'text') { const ls = lines(c, it), lh = it.size * (it.lh || 1.15); it.h = Math.max(lh, ls.length * lh); c.fillStyle = it.color; c.textBaseline = 'top'; c.textAlign = it.align || 'left'; const x = it.align === 'center' ? it.w / 2 : it.align === 'right' ? it.w : 0; if (it.shadow) { c.shadowColor = 'rgba(0,0,0,.45)'; c.shadowBlur = it.size * .15; c.shadowOffsetY = it.size * .05; } if (it.id !== editId) ls.forEach((l, i) => c.fillText(it.caps ? l.toUpperCase() : l, x, i * lh + (lh - it.size) / 2)); }
    else if (it.t === 'img') { const im = img(it.src); if (im.complete && im.naturalWidth) { const k = Math.max(it.w / im.naturalWidth, it.h / im.naturalHeight) * (it.pz || 1), dw = im.naturalWidth * k, dh = im.naturalHeight * k, dx = (it.w - dw) * (.5 + (it.px || 0) / 2), dy = (it.h - dh) * (.5 + (it.py || 0) / 2); if (it.id === cropId) { c.save(); c.globalAlpha *= .3; c.drawImage(im, dx, dy, dw, dh); c.restore(); } c.beginPath(); if (it.radius) c.roundRect(0, 0, it.w, it.h, Math.min(it.radius, it.w / 2, it.h / 2)); else c.rect(0, 0, it.w, it.h); c.clip(); c.drawImage(im, dx, dy, dw, dh); } else { c.fillStyle = '#8884'; c.fillRect(0, 0, it.w, it.h); } }
    else { c.beginPath(); if (it.t === 'ellipse') c.ellipse(it.w / 2, it.h / 2, Math.abs(it.w / 2), Math.abs(it.h / 2), 0, 0, 7); else if (it.t === 'line') { c.moveTo(0, it.h / 2); c.lineTo(it.w, it.h / 2); } else if (it.radius) c.roundRect(0, 0, it.w, it.h, Math.min(it.radius, it.w / 2, it.h / 2)); else c.rect(0, 0, it.w, it.h);
      if (it.t === 'line') { c.strokeStyle = it.fill || '#fff'; c.lineWidth = it.sw || 8; c.lineCap = 'round'; c.stroke(); } else { if (it.fill) { c.fillStyle = it.fill; c.fill(); } if (it.stroke && it.sw) { c.strokeStyle = it.stroke; c.lineWidth = it.sw; c.stroke(); } } }
    c.restore();
  }
  function paintPage(c, page, W, H) { c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.fillStyle = page.bg || '#fff'; c.fillRect(0, 0, W, H); page.items.forEach(it => paintItem(c, it)); }
  function render() {
    if (cv.width !== D.w || cv.height !== D.h) { cv.width = D.w; cv.height = D.h; } paintPage(g, P(), D.w, D.h); const it = I(), u = D.w / 500;
    g.save(); g.strokeStyle = '#f04be0'; g.lineWidth = u; g.setLineDash([u * 4, u * 4]); guides.forEach(([o, v]) => { g.beginPath(); if (o === 'v') { g.moveTo(v, 0); g.lineTo(v, D.h); } else { g.moveTo(0, v); g.lineTo(D.w, v); } g.stroke(); }); g.restore();
    if (it) { g.save(); g.translate(it.x + it.w / 2, it.y + it.h / 2); g.rotate((it.rot || 0) * Math.PI / 180); g.strokeStyle = '#22e3f2'; g.lineWidth = u * 1.5; g.strokeRect(-it.w / 2, -it.h / 2, it.w, it.h); g.fillStyle = '#fff'; [[1, 1], [-1, 1], [1, -1], [-1, -1]].forEach(([sx, sy]) => { g.beginPath(); g.rect(sx * it.w / 2 - u * 4, sy * it.h / 2 - u * 4, u * 8, u * 8); g.fill(); g.stroke(); }); g.restore(); }
  }
  const pageCanvas = i => { const c = document.createElement('canvas'); c.width = D.w; c.height = D.h; paintPage(c.getContext('2d'), D.pages[i], D.w, D.h); return c; };

  /* ---------- pointer: select, move with snapping, resize from a corner ---------- */
  { let drag = null;
    const at = e => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * D.w, (e.clientY - r.top) / r.height * D.h]; };
    const local = (it, x, y) => { const a = -(it.rot || 0) * Math.PI / 180, dx = x - (it.x + it.w / 2), dy = y - (it.y + it.h / 2); return [dx * Math.cos(a) - dy * Math.sin(a), dx * Math.sin(a) + dy * Math.cos(a)]; };
    const hit = (x, y) => [...P().items].reverse().find(it => { const [lx, ly] = local(it, x, y), pad = it.t === 'line' ? Math.max(12, it.sw || 8) : 0; return Math.abs(lx) <= it.w / 2 && Math.abs(ly) <= it.h / 2 + pad; });
    cv.addEventListener('pointerdown', e => { const [x, y] = at(e), cur = I(), u = D.w / 500; cv.setPointerCapture(e.pointerId);
      if (cur) { const [lx, ly] = local(cur, x, y); if (Math.abs(Math.abs(lx) - cur.w / 2) < u * 9 && Math.abs(Math.abs(ly) - cur.h / 2) < u * 9) { drag = { mode: 'size', it: cur, sx: Math.sign(lx), sy: Math.sign(ly), o: { ...cur } }; return; } }
      const it = hit(x, y); if (cropId && (!it || it.id !== cropId)) { cropId = null; drawProps(); } if (it && it.id === cropId) { const [lx, ly] = local(it, x, y); drag = { mode: 'pan', it, lx, ly, px: it.px || 0, py: it.py || 0 }; } else if (it && !it.lock) { if (sel !== it.id) { sel = it.id; drawProps(); } drag = { mode: 'move', it, dx: x - it.x, dy: y - it.y, moved: false }; } else { if (sel) { sel = null; drawProps(); } } render(); });
    cv.addEventListener('pointermove', e => { if (!drag) return; const [x, y] = at(e), it = drag.it; guides = [];
      if (drag.mode === 'move') { let nx = x - drag.dx, ny = y - drag.dy; const tol = D.w / 120;
        [[D.w / 2, 'c'], [0, 'l'], [D.w, 'r']].forEach(([gx, k]) => { const p = k === 'c' ? nx + it.w / 2 : k === 'l' ? nx : nx + it.w; if (Math.abs(p - gx) < tol) { nx += gx - p; guides.push(['v', gx]); } });
        [[D.h / 2, 'c'], [0, 't'], [D.h, 'b']].forEach(([gy, k]) => { const p = k === 'c' ? ny + it.h / 2 : k === 't' ? ny : ny + it.h; if (Math.abs(p - gy) < tol) { ny += gy - p; guides.push(['h', gy]); } });
        P().items.forEach(o => { if (o === it) return; if (Math.abs(nx + it.w / 2 - (o.x + o.w / 2)) < tol) { nx = o.x + o.w / 2 - it.w / 2; guides.push(['v', o.x + o.w / 2]); } if (Math.abs(ny + it.h / 2 - (o.y + o.h / 2)) < tol) { ny = o.y + o.h / 2 - it.h / 2; guides.push(['h', o.y + o.h / 2]); } });
        it.x = Math.round(nx); it.y = Math.round(ny); drag.moved = true; }
      else if (drag.mode === 'pan') { const [lx, ly] = local(it, x, y), [ox, oy] = over(it); if (ox > .5) it.px = Math.max(-1, Math.min(1, drag.px - 2 * (lx - drag.lx) / ox)); if (oy > .5) it.py = Math.max(-1, Math.min(1, drag.py - 2 * (ly - drag.ly) / oy)); }
      else { const o = drag.o, [lx, ly] = local(o, x, y), w = Math.max(20, Math.abs(lx) + o.w / 2), hh = Math.max(10, Math.abs(ly) + o.h / 2), cx = o.x + o.w / 2, cy = o.y + o.h / 2; const k = it.t === 'text' ? w / o.w : 1; if (e.shiftKey || (it.t === 'img' && it.id !== cropId)) { const r = Math.max(w / o.w, hh / o.h); it.w = Math.round(o.w * r); it.h = Math.round(o.h * r); } else { it.w = Math.round(w); if (it.t !== 'text') it.h = Math.round(hh); } if (it.t === 'text' && e.shiftKey) it.size = Math.max(8, Math.round(o.size * k)); it.x = Math.round(cx - it.w / 2); it.y = Math.round(cy - it.h / 2); }
      render(); });
    const end = () => { if (!drag) return; drag = null; guides = []; commit(); }; cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);
    cv.addEventListener('dblclick', () => { const it = I(); if (!it || it.lock) return; if (it.t === 'text') editText(it); else if (it.t === 'img') { cropId = cropId === it.id ? null : it.id; drawProps(); render(); } });
    cv.addEventListener('wheel', e => { const it = I(); if (!it || it.id !== cropId) return; e.preventDefault(); it.pz = Math.max(1, Math.min(5, +((it.pz || 1) * (e.deltaY < 0 ? 1.08 : 1 / 1.08)).toFixed(3))); render(); clearTimeout(cv._wz); cv._wz = setTimeout(() => { commit(); }, 400); }, { passive: false });
    cv.addEventListener('keydown', e => { if (cropId && (e.key === 'Escape' || e.key === 'Enter')) { e.preventDefault(); e.stopImmediatePropagation(); cropId = null; drawProps(); render(); } }, true);
    cv.addEventListener('keydown', e => { const it = I(); if (!it) return; const step = e.shiftKey ? 10 : 1, k = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
      if (k) { e.preventDefault(); e.stopPropagation(); it.x += k[0]; it.y += k[1]; commit(); } else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); e.stopPropagation(); del(); } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd') { e.preventDefault(); dup(); } }); }

  /* ---------- actions ---------- */
  const addItem = it => { P().items.push(it); sel = it.id; commit(); };
  const del = () => { const it = I(); if (!it) return; P().items.splice(P().items.indexOf(it), 1); sel = null; commit(); };
  const dup = () => { const it = I(); if (!it) return; const b = { ...JSON.parse(JSON.stringify(it)), id: uid(), x: it.x + D.w * .03, y: it.y + D.w * .03 }; P().items.push(b); sel = b.id; commit(); };
  const order = d => { const a = P().items, it = I(), i = a.indexOf(it); if (i < 0) return; a.splice(i, 1); a.splice(d === 'top' ? a.length : d === 'bottom' ? 0 : clamp(i + d, 0, a.length), 0, it); commit(); };
  const align = k => { const it = I(); if (!it) return; if (k === 'l') it.x = 0; if (k === 'c') it.x = Math.round((D.w - it.w) / 2); if (k === 'r') it.x = D.w - it.w; if (k === 't') it.y = 0; if (k === 'm') it.y = Math.round((D.h - it.h) / 2); if (k === 'b') it.y = D.h - it.h; commit(); };
  const fileIn = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: async e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; const url = URL.createObjectURL(f), im = new Image(); im.onload = () => { const k = Math.min(1, 1400 / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement('canvas'); c.width = Math.round(im.naturalWidth * k); c.height = Math.round(im.naturalHeight * k); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(url); const data = c.toDataURL(f.type === 'image/png' ? 'image/png' : 'image/jpeg', .88), sw = swapFor; swapFor = null; if (sw && P().items.includes(sw)) { sw.src = data; sw.px = sw.py = 0; sw.pz = 1; img(data).onload = render; commit(); ctx.toast('Picture swapped. The frame stayed the same.'); } else addPicture(data, c.width, c.height); }; im.onerror = () => ctx.toast('Could not open that picture.'); im.src = url; } }); root.append(fileIn);
  function addPicture(src, w, hh) { const k = Math.min(D.w * .6 / w, D.h * .6 / hh); addItem({ id: uid(), t: 'img', src, x: Math.round((D.w - w * k) / 2), y: Math.round((D.h - hh * k) / 2), w: Math.round(w * k), h: Math.round(hh * k), radius: 0 }); }
  function setSize(key) { const [, w, hh] = SIZES[key], kx = w / D.w, ky = hh / D.h, k = Math.min(kx, ky); D.pages.forEach(p => p.items.forEach(it => { const cx = (it.x + it.w / 2) * kx, cy = (it.y + it.h / 2) * ky; it.w = Math.round(it.w * k); it.h = Math.round(it.h * k); if (it.size) it.size = Math.round(it.size * k); if (it.sw) it.sw = +(it.sw * k).toFixed(1); if (it.radius) it.radius = Math.round(it.radius * k); it.x = Math.round(cx - it.w / 2); it.y = Math.round(cy - it.h / 2); })); D.size = key; D.w = w; D.h = hh; commit(); }
  function setKit(name) { const a = kit(), b = KITS[name], swap = c => { const i = a.findIndex(x => x.toLowerCase() === String(c || '').toLowerCase()); return i >= 0 ? b[i] : c; }; D.pages.forEach(p => { p.bg = swap(p.bg); p.items.forEach(it => ['color', 'fill', 'stroke'].forEach(k => { if (it[k]) it[k] = swap(it[k]); })); }); D.kit = name; commit(); }
  function exportPng() { pageCanvas(pg).toBlob(async b => { if (!b) return ctx.toast('Could not make the picture. Try a smaller page size.', { err: true }); let ok = false; try { ok = await ctx.download('design-page-' + (pg + 1) + '.png', b); } catch (e) { ok = false; } ctx.toast(ok ? 'Saved page ' + (pg + 1) + ' as a picture.' : 'The picture was not saved.', ok ? {} : { err: true }); }, 'image/png'); }
  function toVideo() { ctx.videoAdd({ kind: 'image', data: pageCanvas(pg).toDataURL('image/jpeg', .9), name: 'Design page ' + (pg + 1), dur: 4 }); ctx.goStudio('video'); }

  /* ---------- panels ---------- */
  function bar() { top.replaceChildren(ctx.pageTabs('design'), h('label', null, 'Size ', h('select', { 'aria-label': 'Page size', onchange: e => setSize(e.target.value) }, Object.entries(SIZES).map(([k, s]) => h('option', { value: k, selected: k === D.size }, s[0] + ' ' + s[1] + '×' + s[2])))),
    h('label', null, 'Brand kit ', h('select', { 'aria-label': 'Brand kit colours', title: 'Swap every colour on every page to another set', onchange: e => setKit(e.target.value) }, Object.keys(KITS).map(k => h('option', { value: k, selected: k === D.kit }, k)))),
    btn('Undo', () => undo.length && (redo.push(last), restore(undo.pop())), 'Undo'), btn('Redo', () => redo.length && (undo.push(last), restore(redo.pop())), 'Redo'), h('span', { class: 'st-spacer' }),
    btn('Send to Video', toVideo, 'Put this page on the video timeline as a picture'), btn('Save picture', exportPng, 'Download this page as a PNG picture', 'primary')); }
  function drawSide() { const k = kit(), W = D.w, H = D.h;
    side.replaceChildren(h('h4', null, 'Add'), h('div', { class: 'vd-add' },
      btn('Heading', () => addItem(T('Heading', W * .1, H * .1, W * .8, Math.round(W * .11), { color: k[4] === P().bg ? k[0] : k[4] })), 'Big title text', 'primary'), btn('Text', () => addItem(T('Write something here.', W * .1, H * .4, W * .8, Math.round(W * .04), { font: 'clean', weight: 500, align: 'left', lh: 1.35, color: k[4] === P().bg ? k[0] : k[4] })), 'Smaller body text'),
      btn('Rectangle', () => addItem(S('rect', W * .3, H * .35, W * .4, W * .25, k[1]))), btn('Circle', () => addItem(S('ellipse', W * .35, H * .35, W * .3, W * .3, k[2]))), btn('Line', () => addItem(S('line', W * .2, H * .5, W * .6, 20, k[1], { sw: Math.round(W * .008) }))),
      btn('Picture from file', () => { swapFor = null; fileIn.click(); }, 'A photo or picture from this device'),
      ctx.board && ctx.board.render ? btn('My whiteboard', () => { const items = ctx.project.board && ctx.project.board.items, c = items && items.length && ctx.board.render(items, 2, 24); if (!c) return ctx.toast('Your whiteboard is empty. Draw something there first.'); addPicture(c.toDataURL('image/png'), c.width, c.height); }, 'Bring in your whiteboard as a picture') : null),
      h('h4', { style: 'margin-top:var(--sp3)' }, 'Templates'), h('div', { class: 'vd-add' }, Object.keys(TEMPLATES).map(n => btn(n, () => { if (P().items.length && !confirm('Replace this page with the "' + n + '" template?')) return; D.pages[pg] = TEMPLATES[n](W, H, k); sel = null; commit(); }, 'Start this page from a layout you can change'))),
      h('h4', { style: 'margin-top:var(--sp3)' }, 'Page colour'), swatches(P().bg, c => { P().bg = c; commit(); }, 'Page colour')); }
  const swatches = (cur, set, label) => h('div', { class: 'vd-sw', role: 'group', 'aria-label': label }, kit().map(c => h('button', { class: 'bd-sw' + (String(cur).toLowerCase() === c.toLowerCase() ? ' on' : ''), style: 'background:' + c, 'aria-label': label + ' ' + c, 'aria-pressed': String(String(cur).toLowerCase() === c.toLowerCase()), onclick: () => set(c) })), h('input', { type: 'color', value: /^#[0-9a-f]{6}$/i.test(cur || '') ? cur : '#ffffff', 'aria-label': label + ': any colour', title: 'Any colour', onchange: e => set(e.target.value) }));
  function drawProps() { const it = I(); if (!it) return props.replaceChildren(h('h4', null, 'Details'), h('p', { class: 'hint' }, 'Click something on the page to change it. Drag to move; it snaps to the middle and edges. Drag a corner to resize. Arrow keys nudge. Double-click text to edit the words.'));
    const num = (label, key, min, max, step, live) => h('label', { class: 'vd-row' }, h('span', null, label), h('input', { type: 'range', min, max, step, value: it[key] ?? 0, 'aria-label': label, oninput: e => { it[key] = +e.target.value; e.target.nextSibling.textContent = it[key]; render(); }, onchange: commit }), h('em', null, String(it[key] ?? 0)));
    const row = (label, ...kids) => h('div', { class: 'vd-row dz-row' }, h('span', null, label), h('div', { class: 'dz-btns' }, kids));
    props.replaceChildren(...[h('h4', null, it.t === 'text' ? 'Text' : it.t === 'img' ? 'Picture' : it.t === 'line' ? 'Line' : 'Shape'),
      it.t === 'text' ? h('textarea', { rows: 3, 'aria-label': 'Words', value: it.text, oninput: e => { it.text = e.target.value; render(); }, onchange: commit }) : null,
      it.t === 'text' ? h('label', { class: 'vd-row' }, h('span', null, 'Font'), h('select', { onchange: e => { it.font = e.target.value; commit(); } }, Object.entries(FONTS).map(([k, f]) => h('option', { value: k, selected: k === it.font }, f[0])))) : null,
      it.t === 'text' ? num('Size', 'size', 12, Math.round(D.w * .3), 1) : null, it.t === 'text' ? num('Weight', 'weight', 300, 900, 100) : null, it.t === 'text' ? num('Line gap', 'lh', .9, 2, .05) : null,
      it.t === 'text' ? row('Align', ...[['left', 'Left'], ['center', 'Centre'], ['right', 'Right']].map(([k, l]) => h('button', { class: it.align === k ? 'on' : '', 'aria-pressed': String(it.align === k), onclick: () => { it.align = k; commit(); } }, l))) : null,
      it.t === 'text' ? row('Style', h('button', { class: it.caps ? 'on' : '', 'aria-pressed': String(!!it.caps), onclick: () => { it.caps = !it.caps; commit(); } }, 'ALL CAPS'), h('button', { class: it.shadow ? 'on' : '', 'aria-pressed': String(!!it.shadow), onclick: () => { it.shadow = !it.shadow; commit(); } }, 'Shadow')) : null,
      it.t === 'text' ? h('div', { class: 'vd-row dz-row' }, h('span', null, 'Colour'), swatches(it.color, c => { it.color = c; commit(); }, 'Text colour')) : null,
      it.t !== 'text' && it.t !== 'img' ? h('div', { class: 'vd-row dz-row' }, h('span', null, it.t === 'line' ? 'Colour' : 'Fill'), swatches(it.fill, c => { it.fill = c; commit(); }, 'Fill colour')) : null,
      it.t === 'rect' || it.t === 'ellipse' ? h('div', { class: 'vd-row dz-row' }, h('span', null, 'Outline'), swatches(it.stroke, c => { it.stroke = c; if (!it.sw) it.sw = Math.round(D.w * .006); commit(); }, 'Outline colour')) : null,
      it.t !== 'text' && it.t !== 'img' ? num(it.t === 'line' ? 'Thickness' : 'Outline', 'sw', 0, Math.round(D.w * .05), 1) : null,
      it.t === 'img' ? row('Inside frame', h('button', { class: cropId === it.id ? 'on' : '', 'aria-pressed': String(cropId === it.id), title: 'Drag the picture to choose which part shows. Corners then reshape the frame. Double-click the picture does the same.', onclick: () => { cropId = cropId === it.id ? null : it.id; drawProps(); render(); } }, cropId === it.id ? 'Done' : 'Reposition'), btn('Swap', () => { swapFor = it; fileIn.click(); }, 'Put a different picture in this frame'), btn('Reset', () => { it.px = it.py = 0; it.pz = 1; commit(); }, 'Centre the picture and show all that fits')) : null,
      it.t === 'img' ? h('label', { class: 'vd-row' }, h('span', null, 'Zoom'), h('input', { type: 'range', min: 1, max: 5, step: .05, value: it.pz || 1, 'aria-label': 'Zoom inside frame', oninput: e => { it.pz = +e.target.value; e.target.nextSibling.textContent = it.pz.toFixed(2); render(); }, onchange: commit }), h('em', null, (it.pz || 1).toFixed(2))) : null,
      cropId === it.id ? h('p', { class: 'dz-hint' }, 'Drag the picture to move it. Scroll to zoom. Drag a corner to reshape the frame. Enter when done.') : null,
      it.t === 'rect' || it.t === 'img' ? num('Round', 'radius', 0, Math.round(Math.min(it.w, it.h) / 2), 1) : null,
      num('Turn', 'rot', -180, 180, 1), num('Opacity', 'op', 0, 1, .05),
      row('Line up', ...[['l', 'Left'], ['c', 'Centre'], ['r', 'Right'], ['t', 'Top'], ['m', 'Middle'], ['b', 'Bottom']].map(([k, l]) => btn(l, () => align(k), 'Line this up with the page: ' + l.toLowerCase()))),
      row('Layer', btn('To front', () => order('top')), btn('Forward', () => order(1)), btn('Back', () => order(-1)), btn('To back', () => order('bottom'))),
      h('div', { class: 'btns' }, btn('Duplicate', dup, 'Make a copy (Ctrl+D)'), btn('Delete', del, 'Delete (Del)'))].filter(Boolean));
    if (it.op == null) it.op = 1; }
  function drawStrip() { strip.replaceChildren(...D.pages.map((p, i) => { const c = document.createElement('canvas'), k = 84 / D.h; c.width = Math.round(D.w * k); c.height = 84; c.getContext('2d').drawImage(pageCanvas(i), 0, 0, c.width, c.height); const b = h('button', { class: 'dz-page' + (i === pg ? ' on' : ''), 'aria-label': 'Page ' + (i + 1), 'aria-current': i === pg ? 'page' : null, onclick: () => { pg = i; sel = null; draw(); } }, c, h('span', null, String(i + 1))); return b; }),
    btn('+ Page', () => { D.pages.splice(pg + 1, 0, { bg: P().bg, items: [] }); pg++; sel = null; commit(); }, 'Add an empty page'), btn('Copy page', () => { D.pages.splice(pg + 1, 0, JSON.parse(JSON.stringify(P()))); D.pages[pg + 1].items.forEach(it => it.id = uid()); pg++; sel = null; commit(); }, 'Duplicate this page'),
    D.pages.length > 1 ? btn('Delete page', () => { if (!confirm('Delete page ' + (pg + 1) + '?')) return; D.pages.splice(pg, 1); pg = clamp(pg, 0, D.pages.length - 1); sel = null; commit(); }) : null); }
  function draw() { if (!open) return; bar(); drawSide(); drawProps(); drawStrip(); render(); }

  ctx.openDesign = () => { if (ctx.playing) ctx.stopPlay(); open = true; root.hidden = false; load(); draw(); if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => open && render()); };
  ctx.closeDesign = () => { open = false; root.hidden = true; };
  ctx.design = { get state() { return D; }, get sel() { return sel; }, select: id => { sel = id; draw(); }, pageCanvas, addItem, commit };
}
