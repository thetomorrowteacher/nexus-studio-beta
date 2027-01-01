// Nexus Studio — Design Studio. Page layout for posters, social posts, slides and cards: text, shapes and pictures on pages,
// with templates, a brand kit, alignment and layer order. Everything is drawn on a canvas, so what you see is what exports.
import { cutDialog } from './cutfile.js';
import { draftingTable } from './drafting.js';
import { h } from './ui.js';
import { askConfirm, askPrompt, toolTail, popMenu } from './commands.js';
import { initProto } from './proto.js';
import { paintChart, paintTable, dataPanel } from './datavis.js';
import { initPacks, PACK_FONTS, PACK_KITS, PACK_SIZES, clipFrame, recolourArt, artColours } from './packs.js';
import { layoutStacks, paintStacks, outlineStack, syncVariant, layoutPanel } from './dlayout.js';
const uid = () => Math.random().toString(36).slice(2, 9);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const HEXRE = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;
const hexOk = (c, d) => { c = typeof c === 'string' ? c.trim() : ''; if (!HEXRE.test(c)) return d; return (c.length === 4 ? '#' + c[1] + c[1] + c[2] + c[2] + c[3] + c[3] : c).toLowerCase(); };
const lum = c => { const n = parseInt(hexOk(c, '#000000').slice(1), 16), f = v => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }; return .2126 * f(n >> 16 & 255) + .7152 * f(n >> 8 & 255) + .0722 * f(n & 255); };
const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
/* Chart series colours that can be seen on the page: Nexus cyan and violet on a dark page (deeper versions on a light page),
   then the kit's own colours that stand out from the background (3:1 or more, greys left out), then more Nexus colours. */
export const chartColors = (kitCols, bg) => { const b = /^#[0-9a-f]{6}$/i.test(bg || '') ? bg : '#ffffff', dark = lum(b) < .2;
  const fall = dark ? ['#40e0ff', '#a070ff', '#ff5ad9', '#ffc24a', '#3dff9a'] : ['#0b6fb8', '#6b3fd1', '#c2187a', '#a35f00', '#1b7f45'];
  const sat = c => { const n = parseInt(c.slice(1), 16), r = n >> 16 & 255, g = n >> 8 & 255, bl = n & 255; return Math.max(r, g, bl) - Math.min(r, g, bl); };
  const out = fall.slice(0, 2); (kitCols || []).forEach(c => { c = String(c).toLowerCase(); if (/^#[0-9a-f]{6}$/.test(c) && sat(c) > 40 && contrast(c, b) >= 3 && !out.includes(c)) out.push(c); });
  fall.slice(2).forEach(c => { if (out.length < 5 && !out.includes(c)) out.push(c); }); return out.slice(0, 5); };
export const chartInk = bg => { const b = /^#[0-9a-f]{6}$/i.test(bg || '') ? bg : '#ffffff'; return lum(b) < .2 ? '#eef2fa' : '#1c2133'; };
const num = (v, d, a, b) => { v = typeof v === 'number' ? v : parseFloat(v); return Number.isFinite(v) ? clamp(v, a, b) : d; };
const cut = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u0008\u000b-\u001f]/g, '').slice(0, n);
const SIZES = { post: ['Square post', 1080, 1080], poster: ['Poster', 1080, 1350], story: ['Tall story', 1080, 1920], slide: ['Slide (wide)', 1920, 1080], flyer: ['Flyer (A4)', 1240, 1754], card: ['Card', 1050, 600], thumb: ['Video thumbnail', 1280, 720], desktop: ['Web page (desktop)', 1440, 900], tablet: ['Tablet screen', 834, 1112], phone: ['Phone screen', 390, 844] };
const FONTS = { display: ['Display', 'Geist, sans-serif'], clean: ['Clean', 'Geist, system-ui, sans-serif'], serif: ['Serif', 'Georgia, "Times New Roman", serif'], mono: ['Mono', 'ui-monospace, Menlo, Consolas, monospace'], hand: ['Handwritten', '"Comic Sans MS", "Segoe Print", cursive'] };
const KITS = { Nexus: ['#16171a', '#5b93ff', '#f0668a', '#3ecf8e', '#ffffff'], Sunrise: ['#2a2024', '#ff6b5e', '#f2a516', '#0a7f8f', '#fff8ee'], Forest: ['#10261c', '#2bb673', '#c7e36b', '#f5f1e3', '#ffffff'], Mono: ['#111111', '#555555', '#bbbbbb', '#eeeeee', '#ffffff'] };
Object.assign(SIZES, PACK_SIZES); Object.assign(FONTS, PACK_FONTS); Object.assign(KITS, PACK_KITS);   // the design packs (packs.js)
const T = (text, x, y, w, size, o) => ({ id: uid(), t: 'text', x, y, w, h: size * 1.3, text, size, font: 'display', weight: 800, align: 'center', color: '#ffffff', lh: 1.15, ...o });
const S = (t, x, y, w, hh, fill, o) => ({ id: uid(), t, x, y, w, h: hh, fill, stroke: null, sw: 0, radius: 0, ...o });
const TEMPLATES = {
  'Event poster': (W, H, k) => ({ bg: k[0], items: [S('ellipse', W * .55, -H * .1, W * .8, W * .8, k[2], { op: .85 }), S('ellipse', -W * .25, H * .55, W * .8, W * .8, k[1], { op: .8 }), T('BIG EVENT', W * .08, H * .3, W * .84, W * .16, { color: k[4] }), T('Friday · 3 pm · Main hall', W * .08, H * .52, W * .84, W * .05, { font: 'clean', weight: 600, color: k[4] }), S('rect', W * .3, H * .82, W * .4, H * .06, k[4], { radius: 99 }), T('Join us', W * .3, H * .832, W * .4, W * .04, { color: k[0] })] }),
  'Quote': (W, H, k) => ({ bg: k[4], items: [S('rect', W * .08, H * .12, W * .02, H * .76, k[2]), T('“Write a line worth sharing here.”', W * .16, H * .3, W * .74, W * .085, { align: 'left', color: k[0], font: 'serif', weight: 700 }), T('— Your name', W * .16, H * .72, W * .74, W * .04, { align: 'left', color: k[3], font: 'clean', weight: 600 })] }),
  'Title slide': (W, H, k) => ({ bg: k[0], items: [S('rect', 0, H * .78, W, H * .22, k[3]), S('rect', W * .08, H * .2, W * .12, H * .012, k[1]), T('Project title', W * .08, H * .26, W * .84, H * .15, { align: 'left', color: k[4] }), T('Your name · Class · Date', W * .08, H * .5, W * .84, H * .05, { align: 'left', color: k[1], font: 'clean', weight: 600 })] }),
  'Game cover': (W, H, k) => ({ bg: k[3], items: [S('rect', W * .06, H * .06, W * .88, H * .88, null, { stroke: k[1], sw: W * .012, radius: W * .04 }), S('ellipse', W * .3, H * .22, W * .4, W * .4, k[2]), T('GAME NAME', W * .1, H * .62, W * .8, W * .13, { color: k[4] }), T('A game by you', W * .1, H * .8, W * .8, W * .045, { font: 'mono', weight: 600, color: k[1] })] }),
};

// Ready-made web sections (Wix / Canva style), all original: each fills a band of the page W wide and bh tall from y.
// k is the brand kit: [dark, accent, accent 2, mid, light].
const SECTIONS = {
  Hero: (W, y, bh, k) => [S('rect', 0, y, W, bh, k[0], { name: 'Hero band' }), T('Your big idea', W * .08, y + bh * .22, W * .84, Math.min(bh * .2, W * .07), { color: k[4], name: 'Hero title' }),
    T('One line that says who it is for and why it matters.', W * .14, y + bh * .5, W * .72, Math.min(bh * .07, W * .025), { font: 'clean', weight: 500, color: k[4], name: 'Hero line' }),
    S('rect', W * .38, y + bh * .7, W * .24, bh * .13, k[1], { radius: bh * .065, name: 'Hero button' }), T('Get started', W * .38, y + bh * .735, W * .24, Math.min(bh * .055, W * .02), { font: 'clean', weight: 700, color: k[0], name: 'Hero button text' })],
  Gallery: (W, y, bh, k) => { const g = W * .02, cw = (W * .84 - g * 2) / 3, ch = bh * .62; return [S('rect', 0, y, W, bh, k[4], { name: 'Gallery band' }), T('Gallery', W * .08, y + bh * .07, W * .84, Math.min(bh * .1, W * .04), { color: k[0], name: 'Gallery title' }),
    ...[0, 1, 2].map(i => S('rect', W * .08 + i * (cw + g), y + bh * .27, cw, ch, [k[1], k[2], k[3]][i], { radius: W * .01, name: 'Gallery picture ' + (i + 1) }))]; },
  'Contact form': (W, y, bh, k) => { const fx = W * .25, fw = W * .5, fh = bh * .11; return [S('rect', 0, y, W, bh, k[3], { name: 'Contact band' }), T('Get in touch', fx, y + bh * .06, fw, Math.min(bh * .1, W * .04), { color: k[4], name: 'Contact title' }),
    ...['Your name', 'Your message'].flatMap((l, i) => [S('rect', fx, y + bh * (.28 + i * .2), fw, i ? fh * 1.6 : fh, k[4], { radius: W * .006, name: 'Field ' + (i + 1) }), T(l, fx + W * .015, y + bh * (.28 + i * .2) + fh * .25, fw * .6, Math.min(fh * .4, W * .016), { font: 'clean', weight: 500, align: 'left', color: k[3], name: 'Field label ' + (i + 1) })]),
    S('rect', fx, y + bh * .78, W * .16, fh, k[1], { radius: fh / 2, name: 'Send button' }), T('Send', fx, y + bh * .78 + fh * .22, W * .16, Math.min(fh * .45, W * .017), { font: 'clean', weight: 700, color: k[0], name: 'Send button text' })]; },
  Feed: (W, y, bh, k) => { const rh = bh * .22; return [S('rect', 0, y, W, bh, k[4], { name: 'Feed band' }), T('Latest news', W * .08, y + bh * .05, W * .84, Math.min(bh * .09, W * .035), { color: k[0], align: 'left', name: 'Feed title' }),
    ...[0, 1, 2].flatMap(i => [S('rect', W * .08, y + bh * .22 + i * rh * 1.12, rh * .9, rh * .9, [k[1], k[2], k[3]][i], { radius: W * .008, name: 'Post picture ' + (i + 1) }),
      T('Post title ' + (i + 1), W * .08 + rh, y + bh * .24 + i * rh * 1.12, W * .6, Math.min(rh * .28, W * .02), { color: k[0], align: 'left', name: 'Post title ' + (i + 1) }),
      T('A short line about this post.', W * .08 + rh, y + bh * .24 + i * rh * 1.12 + rh * .4, W * .6, Math.min(rh * .2, W * .015), { font: 'clean', weight: 500, color: k[3], align: 'left', name: 'Post line ' + (i + 1) })])]; },
  Footer: (W, y, bh, k) => [S('rect', 0, y, W, bh, k[0], { name: 'Footer band' }), T('Your name or studio', W * .06, y + bh * .3, W * .4, Math.min(bh * .22, W * .02), { color: k[4], align: 'left', name: 'Footer name' }),
    T('About · Work · Contact', W * .5, y + bh * .32, W * .44, Math.min(bh * .18, W * .016), { font: 'clean', weight: 600, color: k[1], align: 'right', name: 'Footer links' })]
};
const SECTION_H = { Hero: .55, Gallery: .5, 'Contact form': .55, Feed: .6, Footer: .14 };

export function initDesign(ctx) {
  const { bus } = ctx;
  const root = h('div', { id: 'design', class: 'studio', hidden: true, role: 'dialog', 'aria-label': 'Design Studio' }); document.body.append(root);
  const top = h('div', { class: 'st-top' }), side = h('div', { class: 'vd-media dz-add' }), stage = h('div', { class: 'dz-stage' }), props = h('div', { class: 'vd-props' }), strip = h('div', { class: 'dz-pages' });
  const cv = h('canvas', { class: 'dz-canvas', 'aria-label': 'Design page', tabindex: 0 }), g = cv.getContext('2d'); stage.append(cv);
  side.classList.add('nx-side', 'nx-panel'); stage.classList.add('nx-stage', 'nx-scan'); stage.setAttribute('data-hud', ''); props.classList.add('nx-inspector', 'nx-panel'); strip.classList.add('nx-dock'); strip.setAttribute('aria-label', 'Pages');
  root.append(top, h('div', { class: 'dz-body' }, side, stage, props), strip, h('div', { class: 'nx-status', role: 'status', 'aria-label': 'Design status' }));
  let pen = null, PC = null, proto = null, D, open = false, pg = 0, sel = null, undo = [], redo = [], last = '', guides = [], zoom = 0, spaceDown = false, pickMode = false;
  const tell = () => { ctx.history && ctx.history.changed('design'); }, toolsTell = () => { ctx.tools && ctx.tools.changed('design'); };
  const imgs = new Map(), img = src => { let i = imgs.get(src); if (!i) { i = new Image(); i.onload = () => { if (!open) return; render(); clearTimeout(stripT); stripT = setTimeout(() => open && drawStrip(), 120); }; i.src = src; imgs.set(src, i); } return i; }; let stripT = 0;
  const fresh = () => { const [, w, hh] = SIZES.poster; return { size: 'poster', w, h: hh, kit: 'Nexus', pages: [TEMPLATES['Event poster'](w, hh, KITS.Nexus)] }; };
  const load = () => { D = ctx.project.design && ctx.project.design.pages ? ctx.project.design : fresh(); ctx.project.design = D; pg = clamp(pg, 0, D.pages.length - 1); sel = null; last = JSON.stringify(D); undo = []; redo = []; tell(); };
  const ensure = () => { if (!D || ctx.project.design !== D) load(); return D; };   // the apply functions and the library work while the studio is closed
  bus.on('project-loaded', () => { if (open) { load(); draw(); } });
  bus.on('look-changed', () => { if (open && D) draw(); });   // the project look changed: pictures that follow it redraw
  bus.on('shared-part', p => { if (p === 'design' && open) { load(); draw(); } });   // someone else changed the shared design
  const P = () => D.pages[pg], I = () => P().items.find(i => i.id === sel), kits = () => ({ ...KITS, ...(D && D.kits && typeof D.kits === 'object' && !Array.isArray(D.kits) ? D.kits : {}) }), kit = () => { const k = kits()[D.kit]; return Array.isArray(k) && k.length >= 5 ? k : KITS.Nexus; };
  // Symbols (Affinity): items that share a link id are copies of one symbol. Change one and every copy, on any page,
  // takes the same look and size; each copy keeps its own place and turn.
  const OWN = new Set(['stk', 'sti', 'vr', 'ph', 'id', 'x', 'y', 'rot', 'link', 'grid', 'cell', 'hide', 'lock', 'rg', 'rgi']), CELL_OWN = new Set(['text', 'src', 'crop']);
  function syncSymbol() { const it = D && D.pages && I(); if (!it || !it.sym) return; syncVariant(D, it); D.pages.forEach(p => p.items.forEach(o => { if (o === it || o.sym !== it.sym || (o.vr || '') !== (it.vr || '')) return; const own = k => OWN.has(k) || (o.rgOf && o.rgOf === it.rgOf && CELL_OWN.has(k));
    Object.keys(o).forEach(k => { if (!own(k) && !(k in it)) delete o[k]; }); Object.keys(it).forEach(k => { if (!own(k)) o[k] = JSON.parse(JSON.stringify(it[k])); }); })); }
  /* Repeat grid (Adobe XD): one item repeated across and down. The first cell holds rg = { id, c, r, gx, gy }; every cell has
     rgOf = id, its place rgi and a shared symbol id, so colour, size and style follow the cell you change while each
     cell keeps its own words and picture. Changing Across, Down or Gap lays the cells out again from the first one. */
  const rgCells = id => P().items.filter(o => o.rgOf === id).sort((a, b) => (a.rgi || 0) - (b.rgi || 0));
  const rgMaster = it => it && it.rgOf ? P().items.find(o => o.rgOf === it.rgOf && o.rg) : null;
  function rgLayout(m) { const g = m.rg, old = rgCells(g.id), keep = new Map(old.map(o => [o.rgi || 0, o])); const n = g.c * g.r, items = P().items;
    old.forEach(o => { if (o !== m && (o.rgi || 0) >= n) items.splice(items.indexOf(o), 1); });
    for (let k = 1; k < n; k++) { let o = keep.get(k); if (!o) { o = { ...JSON.parse(JSON.stringify(m)), id: uid(), rgi: k }; delete o.rg; delete o.link; items.splice(items.indexOf(m) + k, 0, o); }
      o.x = m.x + (k % g.c) * (m.w + g.gx); o.y = m.y + Math.floor(k / g.c) * (m.h + g.gy); o.rot = m.rot || 0; } }
  function makeGrid(it) { const id = uid(); it.rgOf = id; it.rgi = 0; it.sym = it.sym || 'g' + id; it.rg = { id, c: 3, r: 2, gx: Math.round(D.w * .02), gy: Math.round(D.w * .02) }; rgLayout(it); commit(); ctx.toast('Repeat grid made. Change Across and Down to add cells; restyle any cell and every cell follows.'); }
  function ungrid(m) { rgCells(m.rgOf).forEach(o => { delete o.rgOf; delete o.rgi; delete o.rg; delete o.sym; }); commit(); }
  async function fillCells(m) { const cells = rgCells(m.rgOf), texts = cells.filter(o => o.t === 'text'); if (!texts.length) return ctx.toast('Fill with a list works on text. Make a grid from a text box to fill it.');
    const v = await askPrompt(ctx, 'Fill the grid', { label: 'One line per cell, in order: left to right, then down. Ctrl+Enter fills.', value: texts.map(o => o.text || '').join('\n'), multiline: true, maxLength: 6000, ok: 'Fill' }); if (v == null) return;
    String(v).split('\n').forEach((line, i) => { if (texts[i]) texts[i].text = line.slice(0, 400); }); commit(); }
  const symCount = it => it && it.sym ? D.pages.reduce((n, p) => n + p.items.filter(o => o.sym === it.sym).length, 0) : 0;
  // A symbol id used to live in item.link, which prototype links also use ({ to, fx }); move any old string id to item.sym.
  const fixSym = () => D && D.pages && D.pages.forEach(p => p.items.forEach(o => { if (typeof o.link === 'string') { o.sym = o.link; delete o.link; } }));
  function commit() { fixSym(); syncSymbol(); syncFlowStyle(); D && D.pages && D.pages.forEach(layoutStacks); const now = JSON.stringify(D); if (now !== last) { undo.push(last); if (undo.length > 60) undo.shift(); redo = []; last = now; } ctx.project.design = D; bus.emit('changed'); tell(); draw(); toolsTell(); }
  const restore = s => { last = s; D = JSON.parse(s); ctx.project.design = D; pg = clamp(pg, 0, D.pages.length - 1); if (!I()) sel = null; bus.emit('changed'); tell(); draw(); };
  const doUndo = () => { if (!undo.length) return false; redo.push(last); restore(undo.pop()); return true; }, doRedo = () => { if (!redo.length) return false; undo.push(last); restore(redo.pop()); return true; };
  if (ctx.history) ctx.history.register('design', { undo: doUndo, redo: doRedo, canUndo: () => undo.length > 0, canRedo: () => redo.length > 0, ownKeys: false });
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
  /* ---------- text threading: one story flows from a text box into the next, on this page or any other ---------- */
  // a box keeps .next (the box after it) and .from (the box before it); the first box holds the words and the type style
  const byId = id => { if (!D || !id) return null; for (const p of D.pages) { const q = p.items.find(i => i.id === id); if (q) return q; } return null; };
  const pageOfId = id => D ? D.pages.findIndex(p => p.items.some(i => i.id === id)) : -1;
  const chainHead = it => { let a = it, n = 0; while (a.from && n++ < 60) { const p = byId(a.from); if (!p || p.next !== a.id) break; a = p; } return a; };
  const chainOf = it => { const head = chainHead(it), out = [head]; let cur = head, n = 0; while (cur.next && n++ < 60) { const q = byId(cur.next); if (!q || q.t !== 'text' || q.from !== cur.id || out.includes(q)) break; out.push(q); cur = q; } return out; };
  const inChain = it => !!(it && it.t === 'text' && (it.next || it.from) && chainOf(it).length > 1);
  let flowMemo = null;
  function flowLayout(c, head) { if (!flowSig.has(head.id)) flowSig.set(head.id, JSON.stringify(FLOW_STYLE.map(k => head[k]))); const boxes = chainOf(head), font = `${head.weight || 700} ${head.size}px ${FONTS[head.font || 'display'][1]}`;
    const key = boxes.map(b => b.id + ':' + Math.round(b.w) + 'x' + Math.round(b.h)).join(',') + '|' + font + '|' + (head.lh || 1.15) + '|' + (head.caps ? 1 : 0) + '|' + head.text;
    if (flowMemo && flowMemo.key === key) return flowMemo; c.font = font;
    const lh = head.size * (head.lh || 1.15), paras = String(head.text || '').split('\n').map(p => p.split(' ')), res = new Map(), cap = s => head.caps ? s.toUpperCase() : s; let pi = 0, wi = 0;
    boxes.forEach(b => { const room = Math.max(1, Math.floor((b.h + .5) / lh)), out = [];
      while (out.length < room && pi < paras.length) { const ws = paras[pi]; let line = '';
        while (wi < ws.length) { const x = line ? line + ' ' + ws[wi] : ws[wi]; if (c.measureText(cap(x)).width > b.w && line) break; line = x; wi++; }
        out.push(line); if (wi >= ws.length) { pi++; wi = 0; } }
      res.set(b.id, out); });
    let left = 0; for (let k = pi; k < paras.length; k++) left += paras[k].slice(k === pi ? wi : 0).filter(Boolean).length;
    flowMemo = { key, res, left, lh, last: boxes[boxes.length - 1].id, count: boxes.length, index: new Map(boxes.map((b, i) => [b.id, i])) }; return flowMemo; }
  // the words that land in one box (for the website export and anything else that reads a box on its own)
  const flowText = it => { if (!inChain(it)) return it.text; const c = document.createElement('canvas').getContext('2d'); return (flowLayout(c, chainHead(it)).res.get(it.id) || []).join('\n'); };
  function fitFlow(it) { const head = chainHead(it), c = cv.getContext('2d'), orig = head.size; let lo = 6, hi = Math.max(8, Math.round(D.w * .3)), best = 0;
    while (lo <= hi) { const mid = (lo + hi) >> 1; head.size = mid; flowMemo = null; if (!flowLayout(c, head).left) { best = mid; lo = mid + 1; } else hi = mid - 1; }
    head.size = best || orig; flowMemo = null; return best ? (best === orig ? 'same' : best) : 0; }
  function linkFlow(a, b) { const head = chainHead(a); if (String(b.text || '').trim()) head.text = (head.text ? head.text + '\n' : '') + b.text; b.text = ''; a.next = b.id; b.from = a.id; FLOW_STYLE.forEach(k => { if (head[k] === undefined) delete b[k]; else b[k] = head[k]; }); delete b.curve; delete b.follow;
    const lh = head.size * (head.lh || 1.15), fitA = Math.max(lh * 2, D.h - a.y - D.h * .04); if (a.h > fitA) a.h = Math.round(fitA); if (b.h < lh * 2) b.h = Math.round(Math.min(a.h, Math.max(lh * 2, D.h - b.y - D.h * .04))); flowMemo = null; }
  function unlinkFlow(a) { const b = byId(a.next); delete a.next; if (b && b.from === a.id) delete b.from; flowMemo = null; }
  // keep a story whole when one of its boxes is deleted: the boxes either side join up, and a deleted first box hands over the words and style
  function repairFlow(it) { if (!it || it.t !== 'text' || !(it.next || it.from)) return; const prev = it.from ? byId(it.from) : null, nxt = it.next ? byId(it.next) : null;
    if (prev && prev.next === it.id) { if (nxt) prev.next = nxt.id; else delete prev.next; }
    if (nxt && nxt.from === it.id) { if (prev) nxt.from = prev.id; else { delete nxt.from; ['text', 'font', 'size', 'weight', 'lh', 'color', 'align', 'caps', 'shadow'].forEach(k => { if (it[k] !== undefined) nxt[k] = it[k]; }); } }
    flowMemo = null; }
  function flowMenu(anchor, it) { const head = chainHead(it), mine = new Set(chainOf(it).map(b => b.id)), lh = head.size * (head.lh || 1.15);
    const others = []; D.pages.forEach((p, i) => p.items.forEach(q => { if (q.t === 'text' && !mine.has(q.id) && !q.next && !q.from && !q.curve && !q.follow && !q.lock) others.push({ q, i }); }));
    const newBox = (pi, x, y, w, hh) => { const b = { ...JSON.parse(JSON.stringify(it)), id: uid(), x, y, w, h: hh, text: '' }; delete b.next; delete b.from; delete b.name; D.pages[pi].items.push(b); return b; };
    popMenu(anchor, [{ head: 'Let the words continue in…' },
      { label: 'A new box on the next page', hint: pg + 1 < D.pages.length ? 'Page ' + (pg + 2) : 'adds a page', run: () => { if (pg + 1 >= D.pages.length) D.pages.splice(pg + 1, 0, { bg: P().bg, items: [] }); const b = newBox(pg + 1, it.x, Math.round(D.h * .06), it.w, Math.round(D.h * .88)); linkFlow(it, b); commit(); ctx.toast('Linked. The words that do not fit now carry on, on page ' + (pg + 2) + '.'); } },
      { label: 'A new box below this one', disabled: it.y + it.h + lh * 3 > D.h, run: () => { const y = Math.round(it.y + Math.min(it.h, D.h * .3) + D.h * .02); const b = newBox(pg, it.x, y, it.w, Math.round(Math.max(lh * 2, D.h - y - D.h * .04))); if (it.h > y - it.y - D.h * .02) it.h = Math.round(y - it.y - D.h * .02); linkFlow(it, b); sel = b.id; commit(); } },
      ...(others.length ? ['-', { head: 'Or an existing text box' }, ...others.slice(0, 14).map(({ q, i }) => ({ label: 'Page ' + (i + 1) + ' · ' + nameOf(q), hint: String(q.text || '').trim() ? 'its words join the end' : 'empty', run: () => { linkFlow(it, q); commit(); } }))] : [])]); }

  // every box of a story shares one type style: whichever box was just restyled passes its style to the rest
  const FLOW_STYLE = ['font', 'size', 'weight', 'lh', 'color', 'align', 'caps', 'shadow'];
  const flowSig = new Map();   // the style each story had when last synced, so the box that changed is the one to copy from
  function syncFlowStyle() { if (!D || !D.pages) return; const seen = new Set();
    D.pages.forEach(p => p.items.forEach(it => { if (it.t !== 'text' || !it.next || it.from || seen.has(it.id)) return; const ch = chainOf(it); ch.forEach(b => seen.add(b.id)); if (ch.length < 2) return;
      const sig = b => JSON.stringify(FLOW_STYLE.map(k => b[k])), was = flowSig.get(it.id), src = (was && ch.find(b => sig(b) !== was)) || it; flowSig.set(it.id, sig(src));
      ch.forEach(b => { if (b !== src) FLOW_STYLE.forEach(k => { if (src[k] === undefined) delete b[k]; else b[k] = src[k]; }); }); })); }

  function lines(c, it) { c.font = `${it.weight || 700} ${it.size}px ${FONTS[it.font || 'display'][1]}`; const out = []; String(it.text || '').split('\n').forEach(par => { let line = ''; par.split(' ').forEach(w => { const x = line ? line + ' ' + w : w; if (c.measureText(x).width > it.w && line) { out.push(line); line = w; } else line = x; }); out.push(line); }); return out; }
  // Type on a path (Illustrator) and curved text (Canva's Curve). One line of words follows either an arc or the outline of
  // another shape on the page; the shape stays a shape, so moving or reshaping it carries the words along.
  function glyphRun(c, it) { c.font = `${it.weight || 700} ${it.size}px ${FONTS[it.font || 'display'][1]}`; const t = String(it.text || '').replace(/\s*\n\s*/g, ' '); return [...(it.caps ? t.toUpperCase() : t)].map(ch => [ch, c.measureText(ch).width]); }
  function followRing(it) { const tg = it.follow && P() && P().items.find(q => q.id === it.follow && SHAPES.has(q.t)); if (!tg) return null; const r = ringsOf(tg)[0]; if (!r || r.length < 2) return null; const ring = r.slice(); ring.push(r[0]); if (it.flip) ring.reverse(); return ring; }
  function paintRun(c, it, at) { const run = glyphRun(c, it), total = run.reduce((a, g) => a + g[1], 0); c.fillStyle = it.color; c.textBaseline = 'alphabetic'; c.textAlign = 'center';
    if (it.shadow) { c.shadowColor = 'rgba(0,0,0,.45)'; c.shadowBlur = it.size * .15; c.shadowOffsetY = it.size * .05; } let d = -total / 2; run.forEach(([ch, w]) => { const [x, y, a] = at(d + w / 2, total); c.save(); c.translate(x, y); c.rotate(a); c.fillText(ch, 0, 0); c.restore(); d += w; }); }
  function paintFollow(c, it) { const ring = followRing(it); if (!ring) return false; const segs = []; let L = 0; for (let i = 1; i < ring.length; i++) { const l = Math.hypot(ring[i][0] - ring[i - 1][0], ring[i][1] - ring[i - 1][1]); segs.push(l); L += l; } if (!L) return false;
    const mid = (it.flip ? 100 - (it.pstart ?? 75) : (it.pstart ?? 75)) / 100 * L, rise = -it.size * .18;
    c.save(); c.globalAlpha = it.op ?? 1; paintRun(c, it, s0 => { let s = ((mid + s0) % L + L) % L, i = 0; while (i < segs.length - 1 && s > segs[i]) { s -= segs[i]; i++; } const a0 = ring[i], b = ring[i + 1], f = segs[i] ? s / segs[i] : 0, ang = Math.atan2(b[1] - a0[1], b[0] - a0[0]);
      return [a0[0] + (b[0] - a0[0]) * f + Math.sin(ang) * rise, a0[1] + (b[1] - a0[1]) * f - Math.cos(ang) * rise, ang]; }); c.restore(); return true; }
  function paintArc(c, it) { const k = clamp(it.curve, -100, 100) / 100, run = glyphRun(c, it), total = run.reduce((a, g) => a + g[1], 0) || 1, th = Math.abs(k) * Math.PI * 1.9, R = Math.max(total / th, it.size), up = k > 0;
    const cx = it.w / 2, cy = up ? R + it.size : it.size * .2 - R + it.size; it.h = Math.max(it.size * 1.3, up ? R - R * Math.cos(Math.min(th, Math.PI * 2) / 2) + it.size * 1.4 : R - R * Math.cos(th / 2) + it.size * 1.4);
    paintRun(c, it, (s0) => { const a = s0 / R * (up ? 1 : -1) + (up ? -Math.PI / 2 : Math.PI / 2); return [cx + Math.cos(a) * R, cy + Math.sin(a) * R, a + (up ? Math.PI / 2 : -Math.PI / 2)]; }); }
  function paintItem(c, it) {
    if (it.hide) return;
    if (it.t === 'text' && it.follow && it.id !== editId && paintFollow(c, it)) return;
    c.save(); c.globalAlpha = it.op ?? 1; c.translate(it.x + it.w / 2, it.y + it.h / 2); c.rotate((it.rot || 0) * Math.PI / 180); c.translate(-it.w / 2, -it.h / 2);
    if (it.t === 'text' && it.curve && it.id !== editId) paintArc(c, it);
    else if (it.t === 'text') { const fl = inChain(it) ? flowLayout(c, chainHead(it)) : null, st = fl ? chainHead(it) : it; let ls, lh;
      if (fl) { ls = fl.res.get(it.id) || []; lh = fl.lh; c.font = `${st.weight || 700} ${st.size}px ${FONTS[st.font || 'display'][1]}`; } else { ls = lines(c, it); lh = it.size * (it.lh || 1.15); it.h = Math.max(lh, ls.length * lh); }
      c.fillStyle = st.color; c.textBaseline = 'top'; c.textAlign = st.align || 'left'; const x = st.align === 'center' ? it.w / 2 : st.align === 'right' ? it.w : 0; if (st.shadow) { c.shadowColor = 'rgba(0,0,0,.45)'; c.shadowBlur = st.size * .15; c.shadowOffsetY = st.size * .05; }
      if (it.id !== editId && !(fl && editId === st.id)) ls.forEach((l, i) => c.fillText(st.caps ? l.toUpperCase() : l, x, i * lh + (lh - st.size) / 2));
      if (fl && c.canvas === cv) { c.shadowColor = 'transparent'; const s2 = Math.max(10, D.w * .014); c.save(); c.setLineDash([s2 * .5, s2 * .4]); c.strokeStyle = 'rgba(120,140,255,.55)'; c.lineWidth = Math.max(1, D.w * .0012); c.strokeRect(0, 0, it.w, it.h); c.restore();
        // the thread map: a numbered badge on every box, and for the selected story a line to the next box (or the page it goes on)
        const idx = fl.index.get(it.id), mine = sel && fl.index.has(sel), r0 = s2 * .9; c.save(); c.fillStyle = mine ? '#6f7bff' : 'rgba(111,123,255,.7)'; c.beginPath(); c.arc(0, 0, r0, 0, 6.283); c.fill(); c.fillStyle = '#ffffff'; c.font = `700 ${Math.round(r0 * 1.15)}px system-ui,sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(String(idx + 1), 0, r0 * .06); c.restore();
        if (mine && it.next) { const nb = byId(it.next), samePage = nb && P().items.includes(nb); c.save(); c.strokeStyle = '#6f7bff'; c.fillStyle = '#6f7bff'; c.lineWidth = Math.max(1.5, D.w * .002); c.setLineDash([s2 * .6, s2 * .35]);
          if (samePage) { const ex = nb.x - it.x, ey = nb.y - it.y, sx = it.w, sy = it.h; c.beginPath(); c.moveTo(sx, sy); c.bezierCurveTo(sx + (ex - sx) * .5, sy, sx + (ex - sx) * .5, ey, ex, ey); c.stroke(); c.setLineDash([]); c.beginPath(); c.arc(ex, ey, r0 * .45, 0, 6.283); c.fill(); }
          else if (nb) { const pi = pageOfId(nb.id); c.setLineDash([]); c.font = `700 ${Math.round(r0 * 1.1)}px system-ui,sans-serif`; c.textAlign = 'right'; c.textBaseline = 'top'; c.fillText('continues on page ' + (pi + 1) + ' →', it.w, it.h + r0 * .5); }
          c.restore(); }
        if (fl.left && fl.last === it.id) { c.fillStyle = '#e5484d'; c.fillRect(it.w - s2, it.h - s2, s2, s2); c.fillStyle = '#ffffff'; c.fillRect(it.w - s2 * .75, it.h - s2 * .56, s2 * .5, s2 * .12); c.fillRect(it.w - s2 * .56, it.h - s2 * .75, s2 * .12, s2 * .5); } } }
    else if (it.t === 'img') { const im = img(it.src); if (im.complete && im.naturalWidth) { const k = Math.max(it.w / im.naturalWidth, it.h / im.naturalHeight) * (it.pz || 1), dw = im.naturalWidth * k, dh = im.naturalHeight * k, dx = (it.w - dw) * (.5 + (it.px || 0) / 2), dy = (it.h - dh) * (.5 + (it.py || 0) / 2); const efx = ctx.photoEdits ? (it.look ? ctx.photoEdits.projectLook() : it.fx) : null, pic = efx && efx.length ? ctx.photoEdits.render(im, it.src, efx) : im; if (it.id === cropId) { c.save(); c.globalAlpha *= .3; c.drawImage(pic, dx, dy, dw, dh); c.restore(); } if (!(it.mask && clipFrame(c, it))) { c.beginPath(); if (it.radius) c.roundRect(0, 0, it.w, it.h, Math.min(it.radius, it.w / 2, it.h / 2)); else c.rect(0, 0, it.w, it.h); c.clip(); } c.drawImage(pic, dx, dy, dw, dh); } else { c.fillStyle = '#8884'; c.fillRect(0, 0, it.w, it.h); } }
    else if (it.t === 'chart') paintChart(c, it, (FONTS[it.font] || FONTS.clean)[1]);
    else if (it.t === 'table') paintTable(c, it, (FONTS[it.font] || FONTS.clean)[1]);
    else if (it.t === 'path') { const p2 = new Path2D(pathD(it)); if (it.fill) { c.fillStyle = it.fill; c.fill(p2, 'evenodd'); } if (it.stroke && it.sw) { c.strokeStyle = it.stroke; c.lineWidth = it.sw; c.lineJoin = 'round'; c.lineCap = 'round'; c.stroke(p2); } }
    else { c.beginPath(); if (it.t === 'ellipse') c.ellipse(it.w / 2, it.h / 2, Math.abs(it.w / 2), Math.abs(it.h / 2), 0, 0, 7); else if (it.t === 'line') { c.moveTo(0, it.h / 2); c.lineTo(it.w, it.h / 2); } else if (it.radius) c.roundRect(0, 0, it.w, it.h, Math.min(it.radius, it.w / 2, it.h / 2)); else c.rect(0, 0, it.w, it.h);
      if (it.t === 'line') { c.strokeStyle = it.fill || '#fff'; c.lineWidth = it.sw || 8; c.lineCap = 'round'; c.stroke(); } else { if (it.fill) { c.fillStyle = it.fill; c.fill(); } if (it.stroke && it.sw) { c.strokeStyle = it.stroke; c.lineWidth = it.sw; c.stroke(); } } }
    c.restore();
  }
  function paintPage(c, page, W, H, k = 1) { c.setTransform(k, 0, 0, k, 0, 0); c.globalAlpha = 1; c.fillStyle = page.bg || '#fff'; c.fillRect(0, 0, W, H);
    // Master page (Affinity Publisher / InDesign): its items sit under every other page that has not switched it off.
    const m = D && D.pages && D.pages.includes(page) ? D.pages.find(q => q.master) : null; if (m && m !== page && !page.noMaster) m.items.forEach(it => paintItem(c, it));
    paintStacks(c, page); page.items.forEach(it => paintItem(c, it)); }
  function render() {
    if (cv.width !== D.w || cv.height !== D.h) { cv.width = D.w; cv.height = D.h; } paintPage(g, P(), D.w, D.h); const it = I(), u = D.w / 500; if (proto) proto.marks(g, P(), u);
    g.save(); g.strokeStyle = '#f04be0'; g.lineWidth = u; g.setLineDash([u * 4, u * 4]); guides.forEach(([o, v]) => { g.beginPath(); if (o === 'v') { g.moveTo(v, 0); g.lineTo(v, D.h); } else { g.moveTo(0, v); g.lineTo(D.w, v); } g.stroke(); }); g.restore();
    if (pen) penPaint(u);
    if (it && it.stk) outlineStack(g, P(), it, 1 / u);
    if (it) { g.save(); g.translate(it.x + it.w / 2, it.y + it.h / 2); g.rotate((it.rot || 0) * Math.PI / 180); g.strokeStyle = '#22e3f2'; g.lineWidth = u * 1.5; g.strokeRect(-it.w / 2, -it.h / 2, it.w, it.h); g.fillStyle = '#fff'; [[1, 1], [-1, 1], [1, -1], [-1, -1]].forEach(([sx, sy]) => { g.beginPath(); g.rect(sx * it.w / 2 - u * 4, sy * it.h / 2 - u * 4, u * 8, u * 8); g.fill(); g.stroke(); }); g.restore(); }
    status();
  }
  const pageCanvas = i => { const c = document.createElement('canvas'); c.width = D.w; c.height = D.h; paintPage(c.getContext('2d'), D.pages[i], D.w, D.h); return c; };

  /* ---------- pointer: select, move with snapping, resize from a corner ---------- */
  { let drag = null;
    const at = e => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * D.w, (e.clientY - r.top) / r.height * D.h]; };
    const local = (it, x, y) => { const a = -(it.rot || 0) * Math.PI / 180, dx = x - (it.x + it.w / 2), dy = y - (it.y + it.h / 2); return [dx * Math.cos(a) - dy * Math.sin(a), dx * Math.sin(a) + dy * Math.cos(a)]; };
    const hit = (x, y) => [...P().items].reverse().find(it => { if (it.hide) return false; const [lx, ly] = local(it, x, y), pad = it.t === 'line' ? Math.max(12, it.sw || 8) : 0; return Math.abs(lx) <= it.w / 2 && Math.abs(ly) <= it.h / 2 + pad; });
    cv.addEventListener('contextmenu', e => { e.preventDefault(); const [x, y] = at(e), it = hit(x, y); if (it && sel !== it.id) { sel = it.id; drawProps(); render(); } itemMenu(e.clientX, e.clientY); });
    cv.addEventListener('pointerdown', e => { if (e.button === 2) return; const [x, y] = at(e), cur = I(), u = D.w / 500; cv.setPointerCapture(e.pointerId);
      if (pickMode) { const src = hit(x, y), c = src ? (src.t === 'text' ? src.color : src.fill || src.stroke) : P().bg; setPick(false); if (c && cur && cur !== src) { if (cur.t === 'text') cur.color = c; else if (cur.t !== 'img') cur.fill = c; commit(); ctx.toast('Colour picked.'); } else if (c && !cur && src) { P().bg = c; commit(); ctx.toast('Page colour set from that item.'); } else ctx.toast(cur ? 'Click a different item to take its colour.' : 'Select an item first, then pick a colour for it.'); return; }
      if (spaceDown || e.button === 1) { e.preventDefault(); drag = { mode: 'scroll', sx: e.clientX, sy: e.clientY, l: stage.scrollLeft, t: stage.scrollTop }; return; }
      if (pen) { penDown(x, y, u); return; }
      if (cur && cur.lock && !cur.hide) { /* a locked item keeps its place: fall through to picking */ } else
      if (cur) { const [lx, ly] = local(cur, x, y); if (Math.abs(Math.abs(lx) - cur.w / 2) < u * 9 && Math.abs(Math.abs(ly) - cur.h / 2) < u * 9) { drag = { mode: 'size', it: cur, sx: Math.sign(lx), sy: Math.sign(ly), o: { ...cur } }; return; } }
      const it = hit(x, y); if (cropId && (!it || it.id !== cropId)) { cropId = null; drawProps(); } if (it && it.id === cropId) { const [lx, ly] = local(it, x, y); drag = { mode: 'pan', it, lx, ly, px: it.px || 0, py: it.py || 0 }; } else if (it && !it.lock) { if (sel !== it.id) { sel = it.id; drawProps(); } drag = { mode: 'move', it, dx: x - it.x, dy: y - it.y, moved: false }; } else { if (sel) { sel = null; drawProps(); } } render(); });
    cv.addEventListener('pointermove', e => { if (pen && !drag) { const [x, y] = at(e); penMove(x, y); return; } if (!drag) return; if (drag.mode === 'scroll') { stage.scrollLeft = drag.l - (e.clientX - drag.sx); stage.scrollTop = drag.t - (e.clientY - drag.sy); return; } const [x, y] = at(e), it = drag.it; guides = [];
      if (drag.mode === 'move') { let nx = x - drag.dx, ny = y - drag.dy; const tol = D.w / 120;
        [[D.w / 2, 'c'], [0, 'l'], [D.w, 'r']].forEach(([gx, k]) => { const p = k === 'c' ? nx + it.w / 2 : k === 'l' ? nx : nx + it.w; if (Math.abs(p - gx) < tol) { nx += gx - p; guides.push(['v', gx]); } });
        [[D.h / 2, 'c'], [0, 't'], [D.h, 'b']].forEach(([gy, k]) => { const p = k === 'c' ? ny + it.h / 2 : k === 't' ? ny : ny + it.h; if (Math.abs(p - gy) < tol) { ny += gy - p; guides.push(['h', gy]); } });
        P().items.forEach(o => { if (o === it) return; if (Math.abs(nx + it.w / 2 - (o.x + o.w / 2)) < tol) { nx = o.x + o.w / 2 - it.w / 2; guides.push(['v', o.x + o.w / 2]); } if (Math.abs(ny + it.h / 2 - (o.y + o.h / 2)) < tol) { ny = o.y + o.h / 2 - it.h / 2; guides.push(['h', o.y + o.h / 2]); } });
        it.x = Math.round(nx); it.y = Math.round(ny); drag.moved = true; }
      else if (drag.mode === 'pan') { const [lx, ly] = local(it, x, y), [ox, oy] = over(it); if (ox > .5) it.px = Math.max(-1, Math.min(1, drag.px - 2 * (lx - drag.lx) / ox)); if (oy > .5) it.py = Math.max(-1, Math.min(1, drag.py - 2 * (ly - drag.ly) / oy)); }
      else { const o = drag.o, [lx, ly] = local(o, x, y), w = Math.max(20, Math.abs(lx) + o.w / 2), hh = Math.max(10, Math.abs(ly) + o.h / 2), cx = o.x + o.w / 2, cy = o.y + o.h / 2; const k = it.t === 'text' ? w / o.w : 1; if (e.shiftKey || (it.t === 'img' && it.id !== cropId)) { const r = Math.max(w / o.w, hh / o.h); it.w = Math.round(o.w * r); it.h = Math.round(o.h * r); } else { it.w = Math.round(w); if (it.t !== 'text' || inChain(it)) it.h = Math.round(hh); } if (it.t === 'text' && e.shiftKey) it.size = Math.max(8, Math.round(o.size * k)); it.x = Math.round(cx - it.w / 2); it.y = Math.round(cy - it.h / 2); }
      render(); });
    const end = () => { if (pen) pen.drag = null; if (!drag) return; const m = drag.mode; drag = null; guides = []; if (m !== 'scroll') commit(); }; cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);
    cv.addEventListener('dblclick', () => { if (pen) { penFinish(false); return; } const it = I(); if (!it || it.lock) return; if (it.t === 'text') { const hd = inChain(it) ? chainHead(it) : it; if (hd !== it) { const pi = pageOfId(hd.id); if (pi >= 0 && pi !== pg) { pg = pi; draw(); } sel = hd.id; } editText(hd); } else if (it.t === 'img') { cropId = cropId === it.id ? null : it.id; drawProps(); render(); } });
    cv.addEventListener('wheel', e => { const it = I(); if ((e.ctrlKey || e.metaKey) && !(it && it.id === cropId)) { e.preventDefault(); zoomBy(Math.exp(-e.deltaY * .01)); return; } if (!it || it.id !== cropId) return; e.preventDefault(); it.pz = Math.max(1, Math.min(5, +((it.pz || 1) * (e.deltaY < 0 ? 1.08 : 1 / 1.08)).toFixed(3))); render(); clearTimeout(cv._wz); cv._wz = setTimeout(() => { commit(); }, 400); }, { passive: false });
    cv.addEventListener('keydown', e => { if (cropId && (e.key === 'Escape' || e.key === 'Enter')) { e.preventDefault(); e.stopImmediatePropagation(); cropId = null; drawProps(); render(); } }, true);
  }
  // Keys for the whole studio (not while typing). Ctrl/Cmd+Z, K, S, E, Shift+A and ? are left for the shared handlers.
  root.addEventListener('keydown', e => {
    const t = e.target, mod = e.ctrlKey || e.metaKey, k = (e.key || '').toLowerCase(); if (!open || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable || e.altKey) return;
    if (k === ' ' && t.tagName !== 'BUTTON') { spaceDown = true; cv.style.cursor = 'grab'; e.preventDefault(); return; }
    if (mod && (k === '=' || k === '+')) { e.preventDefault(); zoomBy(1.25); return; } if (mod && k === '-') { e.preventDefault(); zoomBy(.8); return; } if (mod && k === '0') { e.preventDefault(); setZoom(0); return; }
    if (mod && k === 'd') { e.preventDefault(); dup(); return; } if (mod && k === ']') { e.preventDefault(); order(e.shiftKey ? 'top' : 1); return; } if (mod && k === '[') { e.preventDefault(); order(e.shiftKey ? 'bottom' : -1); return; }
    if (pen && !mod) { if (k === 'enter') { e.preventDefault(); penFinish(false); return; } if (k === 'escape') { e.preventDefault(); if (pen.pts.length >= 2) penFinish(false); else setPen(false); return; } if (k === 'backspace' || k === 'delete') { e.preventDefault(); pen.pts.pop(); render(); return; } }
    if (mod || e.shiftKey && k.length === 1) return;
    if (k === 'p') { e.preventDefault(); setPen(!pen); return; }
    if (k === 't') { e.preventDefault(); quick('text'); return; } if (k === 'r') { e.preventDefault(); quick('rect'); return; } if (k === 'o') { e.preventDefault(); quick('ellipse'); return; }
    const it = I(); if (k === 'escape' && pickMode) { setPick(false); return; } if (k === 'escape' && sel && !cropId) { sel = null; drawProps(); render(); return; } if (!it || t.tagName === 'BUTTON' && t !== cv) return;
    const step = e.shiftKey ? 10 : 1, a = { arrowleft: [-step, 0], arrowright: [step, 0], arrowup: [0, -step], arrowdown: [0, step] }[k];
    if (a) { e.preventDefault(); if (!it.lock) { it.x += a[0]; it.y += a[1]; commit(); } } else if (k === 'delete' || k === 'backspace') { e.preventDefault(); del(); }
  });
  window.addEventListener('keyup', e => { if (e.key === ' ' && spaceDown) { spaceDown = false; cv.style.cursor = ''; } });
  window.addEventListener('blur', () => { spaceDown = false; cv.style.cursor = ''; });

  function setPick(on) { pickMode = !!on; cv.style.cursor = pickMode ? 'crosshair' : ''; toolsTell(); }
  /* ---------- zoom, pan, status ---------- */
  const curZoom = () => zoom || (D ? cv.getBoundingClientRect().width / D.w : 1) || 1;
  function applyZoom() { const st = cv.style; if (!zoom) { st.width = st.height = st.maxWidth = st.maxHeight = st.margin = ''; stage.style.overflow = ''; } else { st.maxWidth = st.maxHeight = 'none'; st.width = Math.round(D.w * zoom) + 'px'; st.height = Math.round(D.h * zoom) + 'px'; st.margin = 'auto'; stage.style.overflow = 'auto'; } const z = root.querySelector('.dz-zoom'); if (z) z.textContent = zoom ? Math.round(zoom * 100) + '%' : 'Fit'; status(); toolsTell(); }
  function setZoom(z) { zoom = z ? clamp(z, .05, 8) : 0; applyZoom(); }
  function zoomBy(f) { const cx = stage.scrollLeft + stage.clientWidth / 2, cy = stage.scrollTop + stage.clientHeight / 2, z0 = curZoom(); setZoom(z0 * f); const k = curZoom() / z0; stage.scrollLeft = cx * k - stage.clientWidth / 2; stage.scrollTop = cy * k - stage.clientHeight / 2; }
  const nameOf = it => it.name || (it.t === 'text' ? (String(it.text || '').split('\n')[0].slice(0, 22) || 'Text') : it.t === 'img' ? 'Picture' : it.t === 'path' ? 'Path' : it.t === 'ellipse' ? 'Circle' : it.t === 'line' ? 'Line' : it.t === 'chart' ? (it.title ? 'Chart: ' + String(it.title).slice(0, 16) : 'Chart') : it.t === 'table' ? 'Table' : 'Rectangle');
  let statT = 0;
  function status() { if (statT || !open) return; statT = requestAnimationFrame(() => { statT = 0; if (!open || !D || !ctx.status) return; const it = I();
    ctx.status('design', [{ k: 'PAGE', v: (pg + 1) + ' / ' + D.pages.length }, { k: 'SIZE', v: D.w + ' × ' + D.h }, { k: 'ZOOM', v: Math.round(curZoom() * 100) + '%' + (zoom ? '' : ' fit') }, { k: 'ITEMS', v: P().items.length }, { k: 'SEL', v: it ? nameOf(it) + ' · ' + Math.round(it.w) + ' × ' + Math.round(it.h) + ' at ' + Math.round(it.x) + ', ' + Math.round(it.y) : 'none' }, { k: 'HINT', v: pen ? 'Click for corners · drag for curves · Enter or double-click to finish · Esc to stop' : it ? 'Arrows nudge · Ctrl+D copy · right-click for more' : 'T text · R box · O circle · P pen · Space-drag to pan' }]); }); }
  new ResizeObserver(() => { if (open && !zoom) status(); }).observe(stage);

  /* ---------- pen paths and combining shapes (round 8) ---------- */
  // A path item keeps its points 0..1 inside its box, so moving, resizing and turning work like any other item.
  // d: [{ c: closed, p: [[x, y, inX, inY, outX, outY], …] }]
  const SHAPES = new Set(['rect', 'ellipse', 'path']);
  const COMBINE = [['unite', 'Unite', 'Join this with the shape under it'], ['cut', 'Cut out', 'Cut this shape out of the one under it'], ['intersect', 'Overlap', 'Keep only where the two shapes overlap'], ['exclude', 'Exclude', 'Keep everything except where they overlap']];
  function pathD(it, W = it.w, H = it.h) { const f = n => +(+n).toFixed(2);
    return (it.d || []).map(sp => { const p = sp.p || []; if (!p.length) return ''; let d = `M${f(p[0][0] * W)} ${f(p[0][1] * H)}`;
      const seg = (a, b) => (a[4] === a[0] && a[5] === a[1] && b[2] === b[0] && b[3] === b[1]) ? ` L${f(b[0] * W)} ${f(b[1] * H)}` : ` C${f(a[4] * W)} ${f(a[5] * H)} ${f(b[2] * W)} ${f(b[3] * H)} ${f(b[0] * W)} ${f(b[1] * H)}`;
      for (let i = 1; i < p.length; i++) d += seg(p[i - 1], p[i]); if (sp.c && p.length > 2) d += seg(p[p.length - 1], p[0]) + ' Z'; return d; }).join(' '); }
  function flat(sp, n = 12) { const p = sp.p, out = []; if (!p.length) return out; out.push([p[0][0], p[0][1]]);
    const seg = (a, b) => { if (a[4] === a[0] && a[5] === a[1] && b[2] === b[0] && b[3] === b[1]) { out.push([b[0], b[1]]); return; } for (let i = 1; i <= n; i++) { const t = i / n, m = 1 - t; out.push([m * m * m * a[0] + 3 * m * m * t * a[4] + 3 * m * t * t * b[2] + t * t * t * b[0], m * m * m * a[1] + 3 * m * m * t * a[5] + 3 * m * t * t * b[3] + t * t * t * b[1]]); } };
    for (let i = 1; i < p.length; i++) seg(p[i - 1], p[i]); if (sp.c) seg(p[p.length - 1], p[0]); return out; }
  function pathItem(subs, o) { let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; subs.forEach(sp => flat(sp, 16).forEach(([x, y]) => { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }));
    const w = Math.max(1, x1 - x0), hh = Math.max(1, y1 - y0), N = q => +q.toFixed(5), r2 = q => Math.round(q * 100) / 100;
    return { id: uid(), t: 'path', x: r2(x0), y: r2(y0), w: r2(w), h: r2(hh), d: subs.map(sp => ({ c: !!sp.c, p: sp.p.map(a => [N((a[0] - x0) / w), N((a[1] - y0) / hh), N((a[2] - x0) / w), N((a[3] - y0) / hh), N((a[4] - x0) / w), N((a[5] - y0) / hh)]) })), fill: null, stroke: null, sw: 0, radius: 0, ...o }; }
  function setPen(on) { if (on && !pen) { setPick(false); cropId = null; sel = null; pen = { pts: [], drag: null, hover: null }; cv.style.cursor = 'crosshair'; drawProps(); cv.focus && cv.focus(); ctx.toast('Pen: click for corners, drag for curves. Click the first point to close, or press Enter to finish.'); }
    else if (!on && pen) { pen = null; cv.style.cursor = ''; } render(); toolsTell(); }
  function penDown(x, y, u) { const p = pen.pts; if (p.length > 2 && Math.hypot(x - p[0][0], y - p[0][1]) < u * 10) { penFinish(true); return; } p.push([x, y, x, y, x, y]); pen.drag = p.length - 1; render(); }
  function penMove(x, y) { pen.hover = [x, y]; if (pen.drag != null) { const a = pen.pts[pen.drag]; if (a && Math.hypot(x - a[0], y - a[1]) > 2) { a[4] = x; a[5] = y; a[2] = 2 * a[0] - x; a[3] = 2 * a[1] - y; } } render(); }
  function penFinish(closed) { if (!pen) return; const p = pen.pts; while (p.length > 1) { const a = p[p.length - 1], b = p[p.length - 2]; if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 3) p.pop(); else break; }
    setPen(false); if (p.length < 2) { ctx.toast('A path needs at least two points.'); return; }
    const k = kit(), bg = P().bg || '#ffffff', ink = contrast(k[4], bg) >= contrast(k[0], bg) ? k[4] : k[0], shut = closed && p.length > 2;
    addItem(pathItem([{ c: shut, p }], shut ? { fill: k[1] } : { stroke: ink, sw: Math.max(2, Math.round(D.w * .008)) })); }
  function penPaint(u) { const p = pen.pts; g.save(); g.lineWidth = u * 1.5; g.strokeStyle = '#22e3f2'; g.setLineDash([]);
    if (p.length) { const pts = pen.hover && pen.drag == null ? [...p, [...pen.hover, ...pen.hover, ...pen.hover]] : p; g.stroke(new Path2D(pathD({ d: [{ c: false, p: pts }] }, 1, 1))); }
    p.forEach((a, i) => { if (a[4] !== a[0] || a[5] !== a[1]) { g.beginPath(); g.moveTo(a[2], a[3]); g.lineTo(a[4], a[5]); g.stroke(); g.fillStyle = '#22e3f2'; [[a[2], a[3]], [a[4], a[5]]].forEach(([hx, hy]) => { g.beginPath(); g.arc(hx, hy, u * 3, 0, 7); g.fill(); }); }
      g.beginPath(); g.rect(a[0] - u * 4, a[1] - u * 4, u * 8, u * 8); g.fillStyle = i === 0 && p.length > 2 ? '#f04be0' : '#fff'; g.fill(); g.stroke(); }); g.restore(); }
  // Outline rings of a shape in page coordinates, turn included.
  function ringsOf(it) { const W = it.w, H = it.h; let rings;
    if (it.t === 'rect') { const r = Math.min(it.radius || 0, W / 2, H / 2); if (!r) rings = [[[0, 0], [W, 0], [W, H], [0, H]]]; else { const ring = []; [[W - r, r, -90], [W - r, H - r, 0], [r, H - r, 90], [r, r, 180]].forEach(([cx, cy, a0]) => { for (let i = 0; i <= 8; i++) { const a = (a0 + i * 90 / 8) * Math.PI / 180; ring.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); } }); rings = [ring]; } }
    else if (it.t === 'ellipse') { const ring = []; for (let i = 0; i < 96; i++) { const a = i / 96 * Math.PI * 2; ring.push([W / 2 + W / 2 * Math.cos(a), H / 2 + H / 2 * Math.sin(a)]); } rings = [ring]; }
    else rings = (it.d || []).filter(sp => sp.p && sp.p.length > 2).map(sp => flat({ c: true, p: sp.p.map(a => [a[0] * W, a[1] * H, a[2] * W, a[3] * H, a[4] * W, a[5] * H]) }, 16));
    const A = (it.rot || 0) * Math.PI / 180, cs = Math.cos(A), sn = Math.sin(A), cx = W / 2, cy = H / 2;
    return rings.map(r => r.map(([x, y]) => [it.x + cx + (x - cx) * cs - (y - cy) * sn, it.y + cy + (x - cx) * sn + (y - cy) * cs])); }
  function boxOf(it) { const pts = ringsOf(it).flat(); return pts.length ? [Math.min(...pts.map(q => q[0])), Math.min(...pts.map(q => q[1])), Math.max(...pts.map(q => q[0])), Math.max(...pts.map(q => q[1]))] : null; }
  async function combine(op) { const a = P().items, top = I(); if (!top || !SHAPES.has(top.t)) { ctx.toast('Select a rectangle, circle or path first.'); return false; }
    const tb = boxOf(top), i = a.indexOf(top), low = tb && a.slice(0, i).reverse().find(o => { if (o.hide || !SHAPES.has(o.t)) return false; const b = boxOf(o); return b && b[0] < tb[2] && b[2] > tb[0] && b[1] < tb[3] && b[3] > tb[1]; });
    if (!low) { ctx.toast('Put another shape under this one so they overlap, then try again.'); return false; }
    let lib; try { PC = PC || (await import('./vendor/polygon-clipping/polygon-clipping.esm.js')).default; lib = PC; } catch (e) { ctx.toast('The shape tools could not load. Check the internet connection and try again.'); return false; }
    const geo = it => { const rs = ringsOf(it); let gm = [[rs[0]]]; for (let j = 1; j < rs.length; j++) gm = lib.xor(gm, [[rs[j]]]); return gm; };
    let out; try { out = lib[{ unite: 'union', cut: 'difference', intersect: 'intersection', exclude: 'xor' }[op]](geo(low), geo(top)); } catch (e) { ctx.toast('Those shapes could not be combined. Try moving one a little.'); return false; }
    const subs = []; out.forEach(poly => poly.forEach(ring => { const r = ring.slice(0, -1); if (r.length > 2) subs.push({ c: true, p: r.map(([x, y]) => [x, y, x, y, x, y]) }); }));
    if (!subs.length) { ctx.toast(op === 'intersect' ? 'Those shapes do not overlap, so nothing would be left.' : 'Nothing would be left of the shapes.'); return false; }
    const it = pathItem(subs, { fill: low.fill || top.fill || '#888888', stroke: low.stroke || null, sw: low.sw || 0, ...(low.op != null ? { op: low.op } : {}), ...(low.name ? { name: low.name } : {}) });
    if (!P().items.includes(top) || !P().items.includes(low)) return false; a.splice(a.indexOf(top), 1); a.splice(a.indexOf(low), 1, it); sel = it.id; commit();
    ctx.toast({ unite: 'Joined into one shape.', cut: 'Cut out. Undo puts both shapes back.', intersect: 'Only the overlap is left.', exclude: 'The overlap is cut away.' }[op]); return true; }

  /* ---------- actions ---------- */
  const addItem = it => { P().items.push(it); sel = it.id; commit(); };
  function addSection(n) { const W = D.w, H = D.h, k = kit(), bh = Math.round(Math.min(H, W * 1.1) * SECTION_H[n]); let y = P().items.reduce((m, it) => it.hide ? m : Math.max(m, it.y + it.h), 0); if (n === 'Footer') y = H - bh; else if (y + bh > H) y = Math.max(0, H - bh);
    const items = SECTIONS[n](W, Math.round(y), bh, k); P().items.push(...items); sel = items[1] ? items[1].id : items[0].id; commit(); ctx.toast(n + ' added. Every part is yours to change; the names show in Layers.'); }
  const quick = t => { const k = kit(), W = D.w, H = D.h, ink = contrast(k[4], P().bg || '#ffffff') >= contrast(k[0], P().bg || '#ffffff') ? k[4] : k[0]; if (t === 'text') { const it = T('Write something here.', W * .1, H * .4, W * .8, Math.round(W * .05), { font: 'clean', weight: 600, align: 'left', lh: 1.3, color: ink }); addItem(it); editText(it); } else addItem(t === 'rect' ? S('rect', W * .3, H * .35, W * .4, W * .25, k[1]) : S('ellipse', W * .35, H * .35, W * .3, W * .3, k[2])); };
  const del = () => { const it = I(); if (!it) return; repairFlow(it); P().items.splice(P().items.indexOf(it), 1); sel = null; commit(); };
  const dup = () => { const it = I(); if (!it) return; const b = { ...JSON.parse(JSON.stringify(it)), id: uid(), x: it.x + D.w * .03, y: it.y + D.w * .03 }; if (inChain(it)) { b.text = flowText(it); ['font', 'size', 'weight', 'lh', 'color', 'align', 'caps', 'shadow'].forEach(k => { const hd = chainHead(it); if (hd[k] !== undefined) b[k] = hd[k]; }); } delete b.next; delete b.from; P().items.push(b); sel = b.id; commit(); };
  const order = d => { const a = P().items, it = I(), i = a.indexOf(it); if (i < 0) return; a.splice(i, 1); a.splice(d === 'top' ? a.length : d === 'bottom' ? 0 : clamp(i + d, 0, a.length), 0, it); commit(); };
  const align = k => { const it = I(); if (!it) return; if (k === 'l') it.x = 0; if (k === 'c') it.x = Math.round((D.w - it.w) / 2); if (k === 'r') it.x = D.w - it.w; if (k === 't') it.y = 0; if (k === 'm') it.y = Math.round((D.h - it.h) / 2); if (k === 'b') it.y = D.h - it.h; commit(); };
  const fileIn = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: async e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; const url = URL.createObjectURL(f), im = new Image(); im.onload = () => { const k = Math.min(1, 1400 / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement('canvas'); c.width = Math.round(im.naturalWidth * k); c.height = Math.round(im.naturalHeight * k); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(url); const data = c.toDataURL(f.type === 'image/png' ? 'image/png' : 'image/jpeg', .88), sw = swapFor; swapFor = null; if (sw && P().items.includes(sw)) { sw.src = data; sw.px = sw.py = 0; sw.pz = 1; img(data).onload = render; commit(); ctx.toast('Picture swapped. The frame stayed the same.'); } else addPicture(data, c.width, c.height); }; im.onerror = () => ctx.toast('Could not open that picture.'); im.src = url; } }); root.append(fileIn);
  function addPicture(src, w, hh) { const k = Math.min(D.w * .6 / w, D.h * .6 / hh); addItem({ id: uid(), t: 'img', src, x: Math.round((D.w - w * k) / 2), y: Math.round((D.h - hh * k) / 2), w: Math.round(w * k), h: Math.round(hh * k), radius: 0 }); }
  function setSize(key) { resizeTo(key); commit(); }
  function resizeTo(key) { if (!SIZES[key] || (D.w === SIZES[key][1] && D.h === SIZES[key][2])) return false; const [, w, hh] = SIZES[key], kx = w / D.w, ky = hh / D.h, k = Math.min(kx, ky); D.pages.forEach(p => p.items.forEach(it => { const cx = (it.x + it.w / 2) * kx, cy = (it.y + it.h / 2) * ky; it.w = Math.round(it.w * k); it.h = Math.round(it.h * k); if (it.size) it.size = Math.round(it.size * k); if (it.sw) it.sw = +(it.sw * k).toFixed(1); if (it.radius) it.radius = Math.round(it.radius * k); it.x = Math.round(cx - it.w / 2); it.y = Math.round(cy - it.h / 2); })); D.size = key; D.w = w; D.h = hh; packs.fit(); return true; }
  // The nearest ready-made page size for a frame name ('desktop' | 'tablet' | 'phone' | any size key) or a width and height.
  const sizeKeyFor = o => { if (o.frame && SIZES[o.frame]) return o.frame; const w = +o.w, hh = +o.h; if (!(w > 0 && hh > 0)) return null; let best = null, bd = 1e9; for (const [k, [, sw, sh]] of Object.entries(SIZES)) { const d = Math.abs(Math.log((sw / sh) / (w / hh))) * 4 + Math.abs(Math.log(sw / w)); if (d < bd) { bd = d; best = k; } } return best; };
  function setKit(name) { const a = kit(), b = kits()[name]; if (!Array.isArray(b) || b.length < 5) return; const swap = c => { const i = a.findIndex(x => x.toLowerCase() === String(c || '').toLowerCase()); return i >= 0 ? b[i] : c; }; D.pages.forEach(p => { p.bg = swap(p.bg); p.items.forEach(it => ['color', 'fill', 'stroke'].forEach(k => { if (it[k]) it[k] = swap(it[k]); })); recolourArt(p.items, swap); }); D.kit = name; commit(); }
  const fileName = () => (String(document.getElementById('proj-name')?.value || 'design').replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-') || 'design');
  async function exportPages(list, fmt) { let n = 0; for (const i of list) { const c = pageCanvas(i), b = await new Promise(res => c.toBlob(res, fmt === 'jpg' ? 'image/jpeg' : 'image/png', .92)); if (!b) { ctx.toast('Could not make the picture. Try a smaller page size.', { err: true }); break; } let ok = false; try { ok = await ctx.download(fileName() + '-page-' + (i + 1) + '.' + fmt, b); } catch (e) { ok = false; } if (!ok) break; n++; }
    ctx.toast(n ? 'Saved ' + n + (n === 1 ? ' page as a picture.' : ' pages as pictures.') : 'Nothing was saved.', n ? {} : { err: true }); }
  const exportPng = () => exportPages([pg], 'png');
  function exportDialog() { ensure(); let fmt = 'png'; const picks = new Set([pg]);
    const fm = (k, l) => h('label', { class: 'dz-opt' }, h('input', { type: 'radio', name: 'dz-fmt', checked: k === fmt, onchange: () => { fmt = k; } }), ' ' + l);
    const boxes = D.pages.map((p, i) => h('label', { class: 'dz-opt' }, h('input', { type: 'checkbox', checked: i === pg, onchange: e => { e.target.checked ? picks.add(i) : picks.delete(i); } }), ' Page ' + (i + 1)));
    ctx.modal(h('div', { class: 'dz-export' }, h('h3', null, 'Export pictures'), h('p', { class: 'hint' }, 'PNG keeps every detail sharp. JPG makes a smaller file, good for photos.'),
      h('p', { class: 'hint' }, 'Making it real with a cutting machine or laser? ', h('button', { type: 'button', class: 'link', onclick: () => { ctx.closeModal(); cutFile(); } }, '✂ Make a cut file…')),
      h('div', { class: 'dz-opts', role: 'radiogroup', 'aria-label': 'File type' }, fm('png', 'PNG (best quality)'), fm('jpg', 'JPG (smaller file)')),
      h('div', { class: 'dz-opts', role: 'group', 'aria-label': 'Pages to export' }, boxes, D.pages.length > 1 ? h('button', { onclick: () => { D.pages.forEach((p, i) => picks.add(i)); boxes.forEach(b => { b.firstChild.checked = true; }); } }, 'All pages') : null),
      h('div', { class: 'btns' }, h('button', { class: 'primary', onclick: () => { ctx.closeModal(); const l = [...picks].sort((a, b) => a - b); if (!l.length) return ctx.toast('Tick at least one page.'); exportPages(l, fmt); } }, 'Export'), h('button', { onclick: () => ctx.closeModal() }, 'Cancel')))); }
  function cutFile() { ensure(); return cutDialog(ctx, { D, page: P(), ringsOf, commit }); }
  function movePage(d) { const j = pg + d; if (j < 0 || j >= D.pages.length) return; const [p] = D.pages.splice(pg, 1); D.pages.splice(j, 0, p); pg = j; commit(); }
  function itemMenu(x, y) { const it = I(), id = 'design:page:' + pg, tg = ctx.library ? ctx.library.targets({ id, kind: 'image', from: 'design' }) : [];
    const rows = it ? [{ label: 'Duplicate', hint: 'Ctrl+D', run: dup }, { label: 'Delete', hint: 'Del', run: del }, '-', { label: 'Bring forward', hint: 'Ctrl+]', run: () => order(1) }, { label: 'Send back', hint: 'Ctrl+[', run: () => order(-1) }, { label: 'Bring to front', run: () => order('top') }, { label: 'Send to back', run: () => order('bottom') }, '-', { label: it.lock ? 'Unlock' : 'Lock', run: () => { it.lock = !it.lock; if (!it.lock) delete it.lock; commit(); } }, { label: 'Hide', run: () => { it.hide = true; sel = null; commit(); } }, it.t === 'text' ? { label: 'Edit the words', run: () => editText(it) } : null].filter(Boolean)
      : [{ label: 'Add text', hint: 'T', run: () => quick('text') }, { label: 'Add a rectangle', hint: 'R', run: () => quick('rect') }, { label: 'Add a circle', hint: 'O', run: () => quick('ellipse') }, { label: 'Fit the page in view', hint: 'Ctrl+0', run: () => setZoom(0) }];
    if (tg.length) { rows.push('-', { head: 'Send this page to' }); tg.forEach(t => rows.push({ label: t.label, run: () => ctx.library.send(id, t.studio) })); }
    if (ctx.link) rows.push('-', { label: 'Copy link to here', hint: 'page ' + (pg + 1), run: () => ctx.link.copyHere() });
    popMenu(cv, rows, { at: [x, y] }); }
  function toVideo() { ctx.videoAdd({ kind: 'image', data: pageCanvas(pg).toDataURL('image/jpeg', .9), name: 'Design page ' + (pg + 1), dur: 4 }); ctx.goStudio('video'); }

  /* ---------- design packs: templates, stickers, icons, shapes, frames, backgrounds (packs.js) ---------- */
  const packs = initPacks(ctx, { sizes: SIZES, side, D: () => ensure(), kit, kits, page: () => P(), pageIndex: () => pg, setPage: i => { pg = i; sel = null; }, sel: () => I(), uid, commit, addItem, drawSide: () => drawSide(), paintPage, pathItem: (subs, o) => pathItem(subs, o),
    freshSig: f => f(fresh().pages), redraw: () => { flowMemo = null; if (open && D) { render(); drawStrip(); } },
    decode: src => { const im = img(src); return im.complete ? null : new Promise(res => { im.addEventListener('load', res, { once: true }); im.addEventListener('error', res, { once: true }); setTimeout(res, 3000); }); } });

  /* ---------- panels ---------- */
  function bar() { const k = kits(), viaLib = !!(ctx.library && ctx.library.targets({ id: 'design:page:' + pg, kind: 'image', from: 'design' }).some(t => t.studio === 'video'));
    top.replaceChildren(ctx.pageTabs('design'), h('div', { class: 'nx-toolbar', role: 'toolbar', 'aria-label': 'Design tools' },
    h('label', null, 'Size ', h('select', { 'aria-label': 'Page size', onchange: e => setSize(e.target.value) }, Object.entries(SIZES).map(([k2, s2]) => h('option', { value: k2, selected: k2 === D.size }, s2[0] + ' ' + s2[1] + '×' + s2[2])))),
    h('label', null, 'Brand kit ', h('select', { 'aria-label': 'Brand kit colours', title: 'Swap every colour on every page to another set', onchange: e => setKit(e.target.value) }, Object.keys(k).map(n => h('option', { value: n, selected: n === D.kit }, n)))),
    h('span', { class: 'st-group', role: 'group', 'aria-label': 'Undo and redo' }, btn('Undo', doUndo, 'Undo (Ctrl+Z)'), btn('Redo', doRedo, 'Redo (Ctrl+Shift+Z)')),
    h('span', { class: 'st-group dz-zoomer', role: 'group', 'aria-label': 'Zoom' }, h('button', { title: 'Zoom out (Ctrl+-)', 'aria-label': 'Zoom out', onclick: () => zoomBy(.8) }, '−'), h('button', { class: 'dz-zoom', title: 'Zoom: click for 100%', 'aria-label': 'Zoom level. Click for 100%', onclick: () => setZoom(1) }, zoom ? Math.round(zoom * 100) + '%' : 'Fit'), h('button', { title: 'Zoom in (Ctrl++)', 'aria-label': 'Zoom in', onclick: () => zoomBy(1.25) }, '+'), btn('Fit', () => setZoom(0), 'Fit the page in view (Ctrl+0). Hold Space and drag to move around.')),
    h('span', { class: 'st-group', role: 'group', 'aria-label': 'Claude ideas' }, h('button', { class: 'ai', 'data-ai': 'design.layout', title: 'Describe what you need and pick from three layouts' }, 'Layout ideas'), h('button', { class: 'ai', 'data-ai': 'design.palette', title: 'Three colour palettes for this page' }, 'Palette ideas')),
    viaLib ? null : btn('Send to Video', toVideo, 'Put this page on the video timeline as a picture'), btn('Music video', () => { if (!ctx.videoMontageDlg) return; ctx.goStudio('video'); ctx.videoMontageDlg(); }, 'All your pages as a video cut on the beat of your Sound song'),
    btn('Present', () => proto && proto.present(pg), 'Play the pages full screen and click through the links (Escape leaves)'),
    toolTail(ctx, 'design', { onExport: exportDialog, exportLabel: 'Export', exportTitle: 'Save pages as PNG or JPG pictures', sendItem: () => 'design:page:' + pg }))); }
  const tplCache = new Map();
  function tplThumb(n) { const key = n + '|' + D.w + 'x' + D.h + '|' + kit().join(''); let c = tplCache.get(key); if (!c) { if (tplCache.size > 40) tplCache.clear(); const w = 150, k = w / D.w; c = document.createElement('canvas'); c.width = w; c.height = Math.round(D.h * k); paintPage(c.getContext('2d'), TEMPLATES[n](D.w, D.h, kit()), D.w, D.h, k); tplCache.set(key, c); } const o = document.createElement('canvas'); o.width = c.width; o.height = c.height; o.getContext('2d').drawImage(c, 0, 0); return o; }
  function drawSide() { if (packs.side(side)) return; const k = kit(), W = D.w, H = D.h;
    side.replaceChildren(packs.tabs(), h('h4', null, 'Add'), h('div', { class: 'vd-add' },
      btn('Heading', () => addItem(T('Heading', W * .1, H * .1, W * .8, Math.round(W * .11), { font: (ctx.vars && ctx.vars.fontKey('head')) || 'display', color: k[4] === P().bg ? k[0] : k[4] })), 'Big title text', 'primary'), btn('Text', () => addItem(T('Write something here.', W * .1, H * .4, W * .8, Math.round(W * .04), { font: (ctx.vars && ctx.vars.fontKey('body')) || 'clean', weight: 500, align: 'left', lh: 1.35, color: k[4] === P().bg ? k[0] : k[4] })), 'Smaller body text'),
      btn('Rectangle', () => addItem(S('rect', W * .3, H * .35, W * .4, W * .25, k[1]))), btn('Circle', () => addItem(S('ellipse', W * .35, H * .35, W * .3, W * .3, k[2]))), btn('Line', () => addItem(S('line', W * .2, H * .5, W * .6, 20, k[1], { sw: Math.round(W * .008) }))), btn('Drafting', () => draftingTable(ctx), 'Exact technical drawing in millimetres, with DXF files'), btn('Pen', () => setPen(true), 'Draw your own shape: click for corners, drag for curves (P)'),
      btn('Picture from file', () => { swapFor = null; fileIn.click(); }, 'A photo or picture from this device'),
      btn('Chart', () => addItem({ id: uid(), t: 'chart', kind: 'column', x: W * .1, y: H * .3, w: W * .8, h: W * .5, title: 'Votes for our mascot', data: { labels: ['Owl', 'Fox', 'Robot', 'Whale'], series: [{ name: 'Votes', values: [12, 7, 15, 9] }] }, colors: chartColors(k, P().bg), ink: chartInk(P().bg), font: 'clean' }), 'Columns, bars, line, area, pie or donut, from numbers you type or paste'),
      btn('Table', () => addItem({ id: uid(), t: 'table', x: W * .1, y: H * .3, w: W * .8, h: W * .36, rows: [['Team', 'Ideas', 'Prototypes'], ['Gentech', '14', '3'], ['Innov8', '11', '4'], ['Massive Dynamic', '9', '2']], header: true, band: true, head: k[1], headInk: '#ffffff', ink: '#111111', fill: '#ffffff', font: 'clean' }), 'Rows and columns of words or numbers; paste from a spreadsheet'),
      ctx.sheets ? btn('Sheets', () => ctx.sheets.open(), 'Nexus Sheets: a spreadsheet with formulas; select cells and choose Make chart to bring them here') : null,
      ctx.board && ctx.board.render ? btn('My whiteboard', () => { const items = ctx.project.board && ctx.project.board.items, c = items && items.length && ctx.board.render(items, 2, 24); if (!c) return ctx.toast('Your whiteboard is empty. Draw something there first.'); addPicture(c.toDataURL('image/png'), c.width, c.height); }, 'Bring in your whiteboard as a picture') : null),
      h('h4', { style: 'margin-top:var(--sp3)' }, 'Templates'), h('div', { class: 'dz-tpls' }, h('button', { class: 'ai dz-tpl', 'data-ai': 'design.layout', title: 'Tell Claude what the page is for and pick from three layouts' }, h('span', { class: 'dz-tpl-ai', 'aria-hidden': 'true' }, '+'), h('span', null, 'Describe a layout')),
        Object.keys(TEMPLATES).map(n => h('button', { class: 'dz-tpl', title: 'Start this page from the "' + n + '" layout. You can change everything.', onclick: async () => { if (P().items.length && !(await askConfirm(ctx, 'Replace this page with the "' + n + '" template?', { title: 'Use this template?', ok: 'Replace page' }))) return; D.pages[pg] = TEMPLATES[n](D.w, D.h, kit()); sel = null; commit(); } }, tplThumb(n), h('span', null, n)))), btn('More templates', () => packs.show('templates'), packs.count + ' more, from posters to game screens', 'pk-all'),
      h('h4', { style: 'margin-top:var(--sp3)' }, 'Web sections'), h('div', { class: 'vd-add' }, Object.keys(SECTIONS).map(n => btn(n, () => addSection(n), 'Add a ready-made ' + n.toLowerCase() + ' below what is already on the page'))),
      h('h4', { style: 'margin-top:var(--sp3)' }, 'Page colour'), swatches(P().bg, c => { P().bg = c; commit(); }, 'Page colour')); }
  const swatches = (cur, set, label) => h('div', { class: 'vd-sw', role: 'group', 'aria-label': label }, [...new Set([...(ctx.vars ? ctx.vars.colors() : []), ...kit()])].map(c => h('button', { class: 'bd-sw' + (String(cur).toLowerCase() === c.toLowerCase() ? ' on' : ''), style: 'background:' + c, 'aria-label': label + ' ' + c, 'aria-pressed': String(String(cur).toLowerCase() === c.toLowerCase()), onclick: () => set(c) })), h('input', { type: 'color', value: /^#[0-9a-f]{6}$/i.test(cur || '') ? cur : '#ffffff', 'aria-label': label + ': any colour', title: 'Any colour', onchange: e => set(e.target.value) }));
  function layers() { const a = P().items, n = a.length; const ib = (label, on, fn, txt) => h('button', { class: 'dz-lb' + (on ? ' on' : ''), title: label, 'aria-label': label, 'aria-pressed': on == null ? null : String(!!on), onclick: e => { e.stopPropagation(); fn(); } }, txt);
    return h('div', { class: 'dz-layers nx-panel' }, h('h4', { class: 'nx-head' }, 'Layers', h('span', { class: 'nx-readout' }, h('span', null, String(n)))), n ? h('ul', { role: 'list', 'aria-label': 'Layers, front first' }, [...a].reverse().map(it => { const i = a.indexOf(it); return h('li', { class: 'dz-layer' + (it.id === sel ? ' on' : '') + (it.hide ? ' off' : '') },
      h('button', { class: 'dz-lname', title: 'Select. Double-click to rename.', 'aria-pressed': String(it.id === sel), onclick: () => { sel = it.id; drawProps(); render(); }, ondblclick: async () => { const v = await askPrompt(ctx, 'Name this layer', { value: nameOf(it), maxLength: 40 }); if (v == null) return; if (v.trim()) it.name = v.trim().slice(0, 40); else delete it.name; commit(); } }, nameOf(it)),
      ib(it.hide ? 'Show this layer' : 'Hide this layer', !!it.hide, () => { if (it.hide) delete it.hide; else { it.hide = true; if (sel === it.id) sel = null; } commit(); }, it.hide ? 'Show' : 'Hide'),
      ib(it.lock ? 'Unlock this layer' : 'Lock this layer so it cannot be moved by accident', !!it.lock, () => { if (it.lock) delete it.lock; else it.lock = true; commit(); }, it.lock ? 'Unlock' : 'Lock'),
      h('button', { class: 'dz-lb', title: 'Bring forward', 'aria-label': 'Bring ' + nameOf(it) + ' forward', disabled: i === n - 1, onclick: () => { a.splice(i, 1); a.splice(i + 1, 0, it); commit(); } }, '↑'), h('button', { class: 'dz-lb', title: 'Send back', 'aria-label': 'Send ' + nameOf(it) + ' back', disabled: i === 0, onclick: () => { a.splice(i, 1); a.splice(i - 1, 0, it); commit(); } }, '↓')); })) : h('p', { class: 'hint' }, 'This page is empty. Add text, a shape or a picture from the left.')); }
  // Glyphs (Illustrator's Glyphs panel): symbols many keyboards cannot type, shown in the item's own font.
  const GLYPHS = [['Arrows', '← → ↑ ↓ ↔ ↕ ⇄ ⇆ ➜ ➔ ➤ ↩ ↪ ⟵ ⟶ ⤴ ⤵'], ['Stars and shapes', '★ ☆ ✦ ✧ ✪ ✩ ● ○ ◆ ◇ ■ □ ▲ △ ▼ ▽ ♥ ♡ ♦ ♣ ♠ ✿ ❀ ❖'], ['Ticks and boxes', '✓ ✔ ✗ ✘ ☐ ☑ ☒ ⚑ ⚐'],
    ['Punctuation', '“ ” ‘ ’ « » ‹ › — – … • · ¶ § † ‡ ※ ¡ ¿ © ® ™'], ['Maths', '± × ÷ ≈ ≠ ≤ ≥ ∞ √ ∑ π Δ Ω µ ° ² ³ ½ ¼ ¾ ⅓ ‰'], ['Money', '€ £ ¥ ₹ ₩ ₦ ₱ ₺ ¢'], ['Music and weather', '♩ ♪ ♫ ♬ ♭ ♯ ☀ ☁ ☂ ☃ ⚡ ❄'], ['Accents', 'á à â ä ã å é è ê ë í ì î ï ñ ó ò ô ö õ ø ú ù û ü ç ß æ œ Á É Ñ Ö Ü']];
  function glyphDialog(it) { const fam = FONTS[it.font || 'display'][1]; let at = null; if (ed && editId === it.id) at = [ed.selectionStart, ed.selectionEnd];
    const put = ch => { if (ed && editId === it.id) { const a = ed.selectionStart, b = ed.selectionEnd; ed.setRangeText(ch, a, b, 'end'); it.text = ed.value; } else { const t = String(it.text || ''); it.text = at ? t.slice(0, at[0]) + ch + t.slice(at[1]) : t + ch; if (at) at = [at[0] + ch.length, at[0] + ch.length]; } render(); commit(); };
    ctx.modal(h('div', { class: 'dz-glyphs' }, h('h3', null, 'Symbols'), h('p', { class: 'hint' }, 'Click a symbol to add it to the words. Shown in the "' + FONTS[it.font || 'display'][0] + '" font.'),
      ...GLYPHS.map(([n, list]) => h('section', null, h('h4', null, n), h('div', { class: 'dz-glyph-grid', role: 'group', 'aria-label': n }, list.split(' ').map(ch => h('button', { class: 'dz-glyph', style: 'font-family:' + fam, title: 'Add ' + ch + ' (U+' + ch.codePointAt(0).toString(16).toUpperCase().padStart(4, '0') + ')', 'aria-label': 'Add ' + ch, onclick: () => put(ch) }, ch))))),
      h('div', { class: 'btns' }, h('button', { class: 'primary', onclick: () => ctx.closeModal() }, 'Done')))); }
  // Recolour the page from a kit (Illustrator's Recolor Artwork): every colour on the page, darkest to lightest, moves to the kit colour in the same place.
  function recolourPage(name) { const k = kits()[name]; if (!Array.isArray(k) || !k.length) return; const p = P(), keys = ['color', 'fill', 'stroke'], seen = new Map();
    const note = v => { const c = hexOk(v, null); if (c && !seen.has(c)) seen.set(c, lum(c)); }; note(p.bg); p.items.forEach(it => keys.forEach(q => note(it[q]))); artColours(p.items).forEach(note);
    const from = [...seen.keys()].sort((a, b) => seen.get(a) - seen.get(b)), to = k.map(c => hexOk(c, '#000000')).sort((a, b) => lum(a) - lum(b)), map = new Map();
    from.forEach((c, i) => map.set(c, to[from.length < 2 ? to.length - 1 : Math.round(i * (to.length - 1) / (from.length - 1))])); const sw = v => map.get(hexOk(v, '')) || v;
    if (p.bg) p.bg = sw(p.bg); p.items.forEach(it => keys.forEach(q => { if (it[q]) it[q] = sw(it[q]); })); recolourArt(p.items, sw); commit(); ctx.toast(from.length + ' colour' + (from.length === 1 ? '' : 's') + ' moved to the "' + name + '" kit. Undo (Ctrl+Z) puts them back.'); }
  // Make 3D: the shape's outline goes to the 3D studio as an SVG, which it extrudes into a solid.
  function toThreeD(it) { const rings = ringsOf(it); if (!rings.length) return ctx.toast('This shape has no outline to make 3D.'); const b = boxOf(it), f = n => (+n).toFixed(1);
    const d = rings.map(r => 'M' + r.map(([x, y]) => f(x - b[0]) + ' ' + f(y - b[1])).join(' L') + ' Z').join(' '), col = hexOk(it.fill, null) || hexOk(it.stroke, '#5b93ff');
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${f(b[2] - b[0])} ${f(b[3] - b[1])}"><path d="${d}" fill="${col}" fill-rule="evenodd"/></svg>`;
    ctx.goStudio('world'); ctx.importFiles([new File([svg], 'design-shape.svg', { type: 'image/svg+xml' })]); ctx.toast('Your shape is now a 3D solid in the world. Scale it or change its depth there.'); }
  function drawProps() { const di = D && I(); if (di && (di.t === 'chart' || di.t === 'table')) { toolsTell(); props.replaceChildren(dataPanel(di, { commit, render, kit: () => chartColors(kit(), P().bg), fonts: FONTS, addItem: o => addItem({ id: uid(), ...o }) })); return; } drawProps0(); const li = D && I(), pk = packs.props(li); if (pk) props.firstChild.after(...pk); if (li) { const row = (label, ...kids) => h('div', { class: 'vd-row dz-row' }, h('span', null, label), h('div', { class: 'dz-btns' }, kids)); props.append(h('div', { class: 'dz-layout' }, h('h4', null, 'Layout'), ...layoutPanel(li, { D, page: P(), commit, toast: m => ctx.toast(m), row, btn, ask: (t, o) => askPrompt(ctx, t, o) }))); } if (proto && D) { const x = proto.panel(I()); if (x) props.append(x); } }
  function drawProps0() { toolsTell(); const it = I(); if (!it) return props.replaceChildren(h('h4', null, 'Details'), h('p', { class: 'hint' }, 'Click something on the page to change it. Drag to move; it snaps to the middle and edges. Drag a corner to resize. Arrow keys nudge. Double-click text to edit the words. Right-click for more.'),
      h('label', { class: 'vd-row' }, h('span', null, 'Recolour'), h('select', { 'aria-label': 'Recolour this page with a kit', onchange: e => { const v = e.target.value; e.target.value = ''; if (v) recolourPage(v); } }, h('option', { value: '' }, 'This page, with a kit…'), Object.keys(kits()).map(n => h('option', { value: n }, n)))), layers());
    const num = (label, key, min, max, step, dflt = 0) => h('label', { class: 'vd-row' }, h('span', null, label), h('input', { type: 'range', min, max, step, value: it[key] ?? dflt, 'aria-label': label, oninput: e => { it[key] = +e.target.value; e.target.nextSibling.textContent = it[key]; render(); }, onchange: commit }), h('em', null, String(it[key] ?? dflt)));
    const row = (label, ...kids) => h('div', { class: 'vd-row dz-row' }, h('span', null, label), h('div', { class: 'dz-btns' }, kids));
    props.replaceChildren(...[h('h4', null, it.t === 'text' ? 'Text' : it.t === 'img' ? 'Picture' : it.t === 'line' ? 'Line' : 'Shape'),
      it.t === 'text' ? (() => { const tg = inChain(it) ? chainHead(it) : it; return h('textarea', { rows: 3, 'aria-label': tg === it ? 'Words' : 'Words of the whole story', value: tg.text, oninput: e => { tg.text = e.target.value; render(); }, onchange: commit }); })() : null,
      it.t === 'text' && !it.curve && !it.follow ? (() => { const fl = inChain(it) ? flowLayout(cv.getContext('2d'), chainHead(it)) : null, hd = fl ? chainHead(it) : null, i = fl ? fl.index.get(it.id) : 0;
        const status = fl ? h('p', { class: 'dz-hint dz-flow-note', role: 'status' }, 'Box ' + (i + 1) + ' of ' + fl.count + ' in this story.' + (hd !== it ? ' The words live in the first box; type style changes reach every box.' : '') + (fl.left ? ' ' + fl.left + ' word' + (fl.left === 1 ? '' : 's') + ' do not fit yet: make a box bigger or add one more.' : '')) : null;
        return h('div', { class: 'dz-flow' }, row('Text flow', it.next ? btn('Unlink next box', () => { unlinkFlow(it); commit(); }, 'Stop the words flowing into the next box') : h('button', { type: 'button', class: 'nx-tool', title: 'Let words that do not fit carry on in another text box, on this page or another', onclick: e => flowMenu(e.currentTarget, it) }, 'Flow into…'),
          fl && fl.count > 1 ? btn('Fit the words', () => { const r = fitFlow(it); commit(); ctx.toast(r === 'same' ? 'The words already fill the boxes.' : r ? 'Text size set to ' + r + ' so the whole story fits its ' + fl.count + ' boxes.' : 'Even the smallest size does not fit. Add a box or make one bigger.'); }, 'Pick the biggest text size that still fits the whole story in its boxes') : null,
          hd && hd !== it ? btn('First box', () => { const pi = pageOfId(hd.id); if (pi >= 0 && pi !== pg) pg = pi; sel = hd.id; draw(); }, 'Go to the box where this story starts') : null), status); })() : null,
      it.t === 'text' ? h('div', { class: 'btns' }, h('button', { class: 'ai', 'data-ai': 'design.copy', 'data-ai-arg': it.id, title: 'Three other ways to say this' }, 'Rewrite ideas'), h('button', { class: 'nx-tool', 'data-dictate': 'textarea', 'aria-label': 'Dictate', title: 'Talk instead of typing' }, 'Dictate')) : null,
      it.t === 'text' ? h('label', { class: 'vd-row' }, h('span', null, 'Font'), h('select', { onchange: e => { it.font = e.target.value; commit(); } }, Object.entries(FONTS).map(([k, f]) => h('option', { value: k, selected: k === it.font }, f[0])))) : null,
      it.t === 'text' ? row('Symbols', btn('Symbols…', () => glyphDialog(it), 'Arrows, stars, ticks, maths and accented letters')) : null,
      it.t === 'text' ? num('Size', 'size', 12, Math.round(D.w * .3), 1) : null, it.t === 'text' ? num('Weight', 'weight', 300, 900, 100) : null, it.t === 'text' ? num('Line gap', 'lh', .9, 2, .05) : null,
      it.t === 'text' ? row('Align', ...[['left', 'Left'], ['center', 'Centre'], ['right', 'Right']].map(([k, l]) => h('button', { class: it.align === k ? 'on' : '', 'aria-pressed': String(it.align === k), onclick: () => { it.align = k; commit(); } }, l))) : null,
      it.t === 'text' ? row('Style', h('button', { class: it.caps ? 'on' : '', 'aria-pressed': String(!!it.caps), onclick: () => { it.caps = !it.caps; commit(); } }, 'ALL CAPS'), h('button', { class: it.shadow ? 'on' : '', 'aria-pressed': String(!!it.shadow), onclick: () => { it.shadow = !it.shadow; commit(); } }, 'Shadow')) : null,
      it.t === 'text' ? h('div', { class: 'vd-row dz-row' }, h('span', null, 'Colour'), swatches(it.color, c => { it.color = c; commit(); }, 'Text colour')) : null,
      it.t === 'text' && !it.follow ? num('Curve', 'curve', -100, 100, 1) : null,
      it.t === 'text' ? (() => { const sh = P().items.filter(q => SHAPES.has(q.t) && !q.hide); return sh.length ? h('label', { class: 'vd-row' }, h('span', null, 'On a path'), h('select', { 'aria-label': 'Words follow the outline of', onchange: e => { const v = e.target.value; if (v) { it.follow = v; delete it.curve; if (it.pstart == null) it.pstart = 75; } else delete it.follow; commit(); } },
        h('option', { value: '' }, 'No: a straight line'), sh.map((q, i) => h('option', { value: q.id, selected: it.follow === q.id }, (q.t === 'ellipse' ? 'Circle ' : q.t === 'rect' ? 'Rectangle ' : 'Path ') + (i + 1))))) : null; })() : null,
      it.t === 'text' && it.follow ? num('Start', 'pstart', 0, 100, 1, 75) : null,
      it.t === 'text' && it.follow ? row('Side', h('button', { class: it.flip ? 'on' : '', 'aria-pressed': String(!!it.flip), title: 'Put the words on the other side of the line', onclick: () => { it.flip = !it.flip; commit(); } }, 'Flip')) : null,
      it.t !== 'text' && it.t !== 'img' ? h('div', { class: 'vd-row dz-row' }, h('span', null, it.t === 'line' ? 'Colour' : 'Fill'), swatches(it.fill, c => { it.fill = c; commit(); }, 'Fill colour')) : null,
      it.t === 'rect' || it.t === 'ellipse' || it.t === 'path' ? h('div', { class: 'vd-row dz-row' }, h('span', null, 'Outline'), swatches(it.stroke, c => { it.stroke = c; if (!it.sw) it.sw = Math.round(D.w * .006); commit(); }, 'Outline colour')) : null,
      it.t !== 'text' && it.t !== 'img' ? num(it.t === 'line' ? 'Thickness' : 'Outline', 'sw', 0, Math.round(D.w * .05), 1) : null,
      it.t === 'img' ? row('Inside frame', h('button', { class: cropId === it.id ? 'on' : '', 'aria-pressed': String(cropId === it.id), title: 'Drag the picture to choose which part shows. Corners then reshape the frame. Double-click the picture does the same.', onclick: () => { cropId = cropId === it.id ? null : it.id; drawProps(); render(); } }, cropId === it.id ? 'Done' : 'Reposition'), btn('Swap', () => { swapFor = it; fileIn.click(); }, 'Put a different picture in this frame'), btn('Reset', () => { it.px = it.py = 0; it.pz = 1; commit(); }, 'Centre the picture and show all that fits')) : null,
      it.t === 'img' ? h('label', { class: 'vd-row' }, h('span', null, 'Zoom'), h('input', { type: 'range', min: 1, max: 5, step: .05, value: it.pz || 1, 'aria-label': 'Zoom inside frame', oninput: e => { it.pz = +e.target.value; e.target.nextSibling.textContent = it.pz.toFixed(2); render(); }, onchange: commit }), h('em', null, (it.pz || 1).toFixed(2))) : null,
      cropId === it.id ? h('p', { class: 'dz-hint' }, 'Drag the picture to move it. Scroll to zoom. Drag a corner to reshape the frame. Enter when done.') : null,
      it.t === 'img' && ctx.photoEdits ? h('details', { class: 'dz-edits', open: !!(it.look || (it.fx && it.fx.length)) || null }, h('summary', null, 'Photo edits' + (it.look ? ' (🔗 project look)' : it.fx && it.fx.length ? ' (' + it.fx.filter(f => f.on !== false).length + ')' : '')),
        ctx.photoEdits.panel(() => it.fx || [], (list, live) => { if (list.length) it.fx = list; else delete it.fx; if (live) render(); else commit(); }, { key: it.id, linked: { get: () => !!it.look, set: b => { if (b) it.look = true; else delete it.look; commit(); } }, pasteAllLabel: 'Paste on all pictures', pasteAllTitle: 'Put the copied edits on every picture on this page',
          pasteAll: list => { const pics = P().items.filter(q => q.t === 'img' && !q.lock); pics.forEach(q => { q.fx = JSON.parse(JSON.stringify(list)); delete q.look; }); commit(); return pics.length; } })) : null,
      it.t === 'rect' || it.t === 'img' ? num('Round', 'radius', 0, Math.round(Math.min(it.w, it.h) / 2), 1) : null,
      SHAPES.has(it.t) ? row('Combine', ...COMBINE.map(([k, l, t]) => btn(l, () => combine(k), t))) : null,
      SHAPES.has(it.t) ? row('3D', btn('Make 3D', () => toThreeD(it), 'Send this shape to the 3D studio as a solid you can walk round')) : null,
      row('Symbol', ...(it.sym ? [btn('Place a copy', () => { const b = { ...JSON.parse(JSON.stringify(it)), id: uid(), x: it.x + D.w * .03, y: it.y + D.w * .03 }; P().items.push(b); sel = b.id; commit(); }, 'Another copy that changes with this one'), btn('Detach', () => { delete it.sym; commit(); ctx.toast('This item is no longer a symbol copy. The other copies stay linked.'); }, 'Stop this item following the symbol')]
        : [btn('Make symbol', () => { it.sym = uid(); commit(); ctx.toast('Symbol made. Place copies, then change any one: every copy follows.'); }, 'Turn this into a symbol: copies of it change together')])),
      it.sym ? h('p', { class: 'dz-hint' }, symCount(it) + ' linked cop' + (symCount(it) === 1 ? 'y' : 'ies') + '. Colour, size, words and style change on all of them; place and turn stay your own.') : null,
      ...(() => { const m = rgMaster(it); if (!m) return [row('Repeat', btn('Repeat grid', () => makeGrid(it), 'Repeat this across and down, like a gallery or a list of cards'))];
        const g = m.rg, nIn = (label, key, a, b) => h('label', { class: 'dz-rg' }, label + ' ', h('input', { type: 'number', min: a, max: b, value: g[key], 'aria-label': label, onchange: e => { g[key] = clamp(Math.round(+e.target.value) || a, a, b); if (key === 'gx') g.gy = g.gx; if (g.c * g.r > 48) { g[key] = Math.max(1, Math.floor(48 / (key === 'c' ? g.r : g.c))); ctx.toast('A repeat grid can have 48 cells.'); } rgLayout(m); commit(); } }));
        return [row('Repeat', nIn('Across', 'c', 1, 12), nIn('Down', 'r', 1, 12), nIn('Gap', 'gx', 0, 400)), row('', btn('Fill with list…', () => fillCells(m), 'Type one line per cell'), btn('Ungroup grid', () => ungrid(m), 'Keep the cells as separate items'))]; })(),
      num('Turn', 'rot', -180, 180, 1), num('Opacity', 'op', 0, 1, .05, 1),
      row('Line up', ...[['l', 'Left'], ['c', 'Centre'], ['r', 'Right'], ['t', 'Top'], ['m', 'Middle'], ['b', 'Bottom']].map(([k, l]) => btn(l, () => align(k), 'Line this up with the page: ' + l.toLowerCase()))),
      row('Layer', btn('To front', () => order('top')), btn('Forward', () => order(1)), btn('Back', () => order(-1)), btn('To back', () => order('bottom'))),
      h('div', { class: 'btns' }, btn('Duplicate', dup, 'Make a copy (Ctrl+D)'), btn(it.lock ? 'Unlock' : 'Lock', () => { if (it.lock) delete it.lock; else it.lock = true; commit(); }, 'A locked item cannot be dragged by accident'), btn('Delete', del, 'Delete (Del)')), layers()].filter(Boolean)); }
  let dragPg = -1;
  function drawStrip() { strip.replaceChildren(...D.pages.map((p, i) => { const c = document.createElement('canvas'), k = 84 / D.h; c.width = Math.max(1, Math.round(D.w * k)); c.height = 84; paintPage(c.getContext('2d'), p, D.w, D.h, k);
      return h('button', { class: 'dz-page' + (i === pg ? ' on' : ''), 'aria-label': (p.name ? p.name + ', page ' : 'Page ') + (i + 1) + ' of ' + D.pages.length + '. Drag to reorder.', title: p.name || null, 'aria-current': i === pg ? 'page' : null, draggable: 'true', onclick: () => { pg = i; sel = null; draw(); },
        ondragstart: e => { dragPg = i; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', 'Page ' + (i + 1)); }, ondragover: e => { if (dragPg >= 0 && dragPg !== i) e.preventDefault(); }, ondragend: () => { dragPg = -1; },
        ondrop: e => { if (dragPg < 0 || dragPg === i) return; e.preventDefault(); const cur = P(), [m] = D.pages.splice(dragPg, 1); D.pages.splice(i, 0, m); dragPg = -1; pg = D.pages.indexOf(cur); commit(); } }, c, h('span', null, String(i + 1))); }),
    btn('+ Page', () => { D.pages.splice(pg + 1, 0, { bg: P().bg, items: [] }); pg++; sel = null; commit(); }, 'Add an empty page'), btn('Copy page', () => { D.pages.splice(pg + 1, 0, JSON.parse(JSON.stringify(P()))); delete D.pages[pg + 1].id; D.pages[pg + 1].items.forEach(it => { if (it.t === 'text' && inChain(it)) it.text = flowText(it); it.id = uid(); delete it.next; delete it.from; }); pg++; sel = null; commit(); }, 'Duplicate this page'),
    D.pages.length > 1 ? btn(P().master ? 'Master ✓' : 'Make master', () => { const was = !!P().master; D.pages.forEach(q => delete q.master); if (!was) P().master = true; commit(); ctx.toast(was ? 'No master page now.' : 'This page is the master: its items show under every other page.'); }, 'A master page holds what repeats on every page: a logo, a frame, page numbers') : null,
    D.pages.some(q => q.master) && !P().master ? btn(P().noMaster ? 'Master off' : 'Master on', () => { if (P().noMaster) delete P().noMaster; else P().noMaster = true; commit(); }, 'Show or hide the master page under this page') : null,
    D.pages.length > 1 ? btn('Move left', () => movePage(-1), 'Move this page earlier') : null, D.pages.length > 1 ? btn('Move right', () => movePage(1), 'Move this page later') : null,
    h('label', { class: 'dz-notes', title: 'Speaker notes: you see them in Presenter view while presenting; the audience does not' }, h('span', { class: 'hint' }, 'Notes'), (() => { const ta = h('textarea', { 'aria-label': 'Speaker notes for page ' + (pg + 1), placeholder: 'Speaker notes for page ' + (pg + 1), maxlength: 2000 }); ta.value = P().notes || ''; ta.onchange = () => { const v = ta.value.slice(0, 2000); if (v) P().notes = v; else delete P().notes; commit(); }; ta.onkeydown = e => e.stopPropagation(); return ctx.rich ? h('span', { class: 'dz-notes-box' }, ta, ctx.rich.formatButton(ta, { label: 'Speaker notes', title: 'Speaker notes for page ' + (pg + 1), hint: 'Only you see these, in Presenter view and the Notes window.' })) : ta; })()),
    D.pages.length > 1 ? btn('Delete page', async () => { if (!(await askConfirm(ctx, 'Delete page ' + (pg + 1) + '? You can undo this.', { title: 'Delete this page?', ok: 'Delete page', danger: true }))) return; D.pages.splice(pg, 1); pg = clamp(pg, 0, D.pages.length - 1); sel = null; commit(); }) : null); }
  function draw() { if (!open) return; bar(); drawSide(); drawProps(); drawStrip(); render(); applyZoom(); }

  /* ---------- apply functions (Copilot and the AI features call these; every value is checked here) ---------- */
  // A layout is { bg, items } with positions and sizes as fractions of the page, so one answer fits any page size.
  function buildLayout(L, W, H) {
    const bg = hexOk(L && L.bg, '#ffffff'), items = [], raw = L && Array.isArray(L.items) ? L.items : [];
    const behind = (cx, cy) => { for (let i = items.length - 1; i >= 0; i--) { const o = items[i]; if (o.t !== 'text' && o.t !== 'line' && o.fill && (o.op ?? 1) >= .5 && cx >= o.x && cx <= o.x + o.w && cy >= o.y && cy <= o.y + o.h) return o.fill; } return bg; };
    for (const r of raw) { if (items.length >= 12) break; if (!r || typeof r !== 'object') continue;
      const x = num(r.x, .1, -.5, 1.2) * W, y = num(r.y, .1, -.5, 1.2) * H, w = Math.max(20, num(r.w, .5, .02, 1.2) * W);
      if (r.t === 'text') { const text = cut(r.text, 300).trim(); if (!text) continue; const size = Math.round(num(r.size, .05, .015, .4) * W);
        const it = T(text, Math.round(x), Math.round(y), Math.round(w), size, { font: Object.prototype.hasOwnProperty.call(FONTS, r.font) ? r.font : 'display', weight: clamp(Math.round(num(r.weight, 700, 300, 900) / 100) * 100, 300, 900), align: ['left', 'center', 'right'].includes(r.align) ? r.align : 'left', color: hexOk(r.color, '#ffffff') });
        const back = behind(it.x + it.w / 2, it.y + it.h / 2); if (contrast(it.color, back) < 4.5) it.color = contrast('#ffffff', back) >= contrast('#000000', back) ? '#ffffff' : '#000000';     // words must be readable
        items.push(it); }
      else if (r.t === 'rect' || r.t === 'ellipse' || r.t === 'line') { const hh = r.t === 'line' ? 20 : Math.max(10, num(r.h, .2, .005, 1.2) * H), fill = hexOk(r.fill, '#888888'), rad = num(r.radius, 0, 0, 4000), o = { op: num(r.op, 1, .05, 1) };
        if (r.t === 'rect' && rad) o.radius = Math.round(rad <= 1 ? rad * Math.min(w, hh) : rad); if (r.t === 'line') o.sw = Math.max(2, Math.round(W * .008));
        items.push(S(r.t, Math.round(x), Math.round(y), Math.round(w), Math.round(hh), fill, o)); }
    }
    return { bg, items };
  }
  function applyLayout(L, o = {}) {
    if (!L || typeof L !== 'object') return { ok: false, count: 0, note: 'There was no layout to add.' };
    const had = !!(ctx.project.design && ctx.project.design.pages); ensure(); const key = sizeKeyFor({ frame: o.frame || L.frame, w: o.w || L.w, h: o.h || L.h }); if (key) resizeTo(key);      // same undo step as the layout
    const page = buildLayout(L, D.w, D.h);
    if (!page.items.length) return { ok: false, count: 0, note: 'That layout had nothing in it.' };
    if (o.page === 'current') { P().bg = page.bg; P().items = page.items; } else if (!had) { D.pages = [page]; pg = 0; } else { D.pages.splice(pg + 1, 0, page); pg++; }      // 'new' (the default) never replaces a page
    sel = null; commit(); return { ok: true, count: page.items.length, page: pg, note: page.items.length + ' items laid out on ' + (o.page === 'current' ? 'this page' : 'a new page') + ' in Design.' };
  }
  function preview(L, w = 160) { const W = D ? D.w : SIZES.poster[1], H = D ? D.h : SIZES.poster[2]; w = clamp(Math.round(+w || 160), 40, 800); const c = document.createElement('canvas'), k = w / W; c.width = w; c.height = Math.max(1, Math.round(H * k)); try { paintPage(c.getContext('2d'), buildLayout(L, W, H), W, H, k); } catch (e) { /* an empty thumbnail */ } return c; }
  /* Repeat grid: a grid of cards (picture, title, words). Filling it again puts the new words into the cards that are there and adds or removes cards to match. One undo step. */
  const gridItems = () => P().items.filter(it => it.grid);
  const gridCount = () => { ensure(); return new Set(gridItems().map(it => it.grid + ':' + it.cell)).size; };
  function fillGrid(cards, o = {}) { const list = (Array.isArray(cards) ? cards : []).filter(c => c && typeof c === 'object').slice(0, 24).map(c => ({ title: cut(c.title, 80).trim(), text: cut(c.text, 240).trim(), image: typeof c.image === 'string' && /^data:image\/(png|jpeg|webp|gif);base64,/.test(c.image) ? c.image : null }));
    if (!list.length) return { ok: false, count: 0, note: 'There were no cards to add.' }; ensure(); const page = P(), old = gridItems(), first = old.find(it => it.t === 'rect'), gid = (old[0] && old[0].grid) || uid();
    const n = list.length, cols = clamp(Math.round(+o.cols) || (D.w < 600 ? 1 : D.w < 1000 ? 2 : n <= 4 ? 2 : 3), 1, 6), rows = Math.ceil(n / cols), gap = Math.round(D.w * .025);
    let x0 = Math.round(D.w * .06), y0 = Math.round(D.h * .16), gw = D.w - x0 * 2, gh = D.h - y0 - Math.round(D.h * .06);
    if (old.length) { const xs = old.map(it => it.x), ys = old.map(it => it.y), xe = old.map(it => it.x + it.w), ye = old.map(it => it.y + it.h); x0 = Math.min(...xs); y0 = Math.min(...ys); gw = Math.max(200, Math.max(...xe) - x0); gh = Math.max(120, Math.max(...ye) - y0); }
    const cw = Math.floor((gw - gap * (cols - 1)) / cols), ch = Math.max(90, Math.min(Math.floor((gh - gap * (rows - 1)) / rows), Math.round(cw * 1.15))), fill = (first && first.fill) || contrastCard(page.bg), ink = contrast('#ffffff', fill) >= contrast('#111111', fill) ? '#ffffff' : '#111111';
    page.items = page.items.filter(it => !it.grid);
    list.forEach((c, i) => { const x = x0 + (i % cols) * (cw + gap), y = y0 + Math.floor(i / cols) * (ch + gap), pad = Math.round(cw * .07), tag = { grid: gid, cell: i }; let ty = y + pad;
      page.items.push({ ...S('rect', x, y, cw, ch, fill, { radius: Math.round(cw * .05) }), ...tag });
      if (c.image) { const ih = Math.round(ch * .45); page.items.push({ id: uid(), t: 'img', src: c.image, x: x + pad, y: ty, w: cw - pad * 2, h: ih, radius: Math.round(cw * .03), ...tag }); ty += ih + Math.round(pad * .6); }
      const ts = Math.max(14, Math.round(cw * .075)); if (c.title) { page.items.push({ ...T(c.title, x + pad, ty, cw - pad * 2, ts, { align: 'left', color: ink, weight: 800 }), ...tag }); ty += Math.round(ts * 1.3 * Math.max(1, Math.ceil(c.title.length * ts * .55 / (cw - pad * 2)))) + Math.round(pad * .4); }
      if (c.text) page.items.push({ ...T(c.text, x + pad, ty, cw - pad * 2, Math.max(11, Math.round(ts * .6)), { align: 'left', color: ink, weight: 400, font: 'clean' }), ...tag }); });
    sel = null; commit(); return { ok: true, count: n, cols, note: n + ' cards in a grid on this page in Design.' }; }
  const contrastCard = bg => (contrast('#ffffff', hexOk(bg, '#ffffff')) >= 4.5 ? '#2a2f45' : '#f1f3f8');
  function setPalette(colors, name) {
    if (!Array.isArray(colors) || colors.length < 5) return { ok: false, count: 0, note: 'A palette needs five colours.' };
    const c = colors.slice(0, 5).map(x => hexOk(x, null)); if (c.some(x => !x)) return { ok: false, count: 0, note: 'Those colours could not be read.' };
    ensure(); let n = cut(name, 24).replace(/[<>"'&]/g, '').trim() || 'My palette'; const all = kits(); if (all[n] && all[n].join() !== c.join()) { let i = 2; while (all[n + ' ' + i]) i++; n = n + ' ' + i; }
    const before = JSON.stringify(D.pages); D.kits = { ...(D.kits && typeof D.kits === 'object' && !Array.isArray(D.kits) ? D.kits : {}), [n]: c }; const names = Object.keys(D.kits); if (names.length > 12) delete D.kits[names[0]];
    const a = kit(), swap = v => { const i = a.findIndex(x => x.toLowerCase() === String(v || '').toLowerCase()); return i >= 0 ? c[i] : v; }; let count = 0;
    D.pages.forEach(p => { const b = swap(p.bg); if (b !== p.bg) { p.bg = b; count++; } p.items.forEach(it => ['color', 'fill', 'stroke'].forEach(k => { if (it[k]) { const v = swap(it[k]); if (v !== it[k]) { it[k] = v; count++; } } })); count += recolourArt(p.items, swap); });
    D.kit = n; commit(); return { ok: true, count, name: n, note: 'Palette “' + n + '” added to your brand kits' + (before !== JSON.stringify(D.pages) ? ' and used on your pages.' : '.') };
  }
  function setText(itemId, text) { ensure(); let it = null; D.pages.some(p => (it = p.items.find(i => i.id === itemId && i.t === 'text'))); if (!it) return { ok: false, count: 0, note: 'That text is no longer on the page.' }; const v = cut(text, 600); if (!v.trim()) return { ok: false, count: 0, note: 'There were no words to use.' }; it.text = v; commit(); return { ok: true, count: 1, note: 'Words changed.' }; }

  /* ---------- library: pages and palettes other studios can use; pictures, palettes and words this one takes ---------- */
  const decode = page => Promise.all(page.items.filter(it => it.t === 'img' && it.src).map(it => { const im = img(it.src); return im.complete ? null : new Promise(res => { im.addEventListener('load', res, { once: true }); im.addEventListener('error', res, { once: true }); setTimeout(res, 3000); }); }));
  function placePicture(src, w, hh, at) { const k = Math.min(D.w * .6 / w, D.h * .6 / hh), W2 = Math.round(w * k), H2 = Math.round(hh * k); let x = Math.round((D.w - W2) / 2), y = Math.round((D.h - H2) / 2);
    if (at && open) { const r = cv.getBoundingClientRect(); if (at[0] >= r.left && at[0] <= r.right && at[1] >= r.top && at[1] <= r.bottom) { x = Math.round((at[0] - r.left) / r.width * D.w - W2 / 2); y = Math.round((at[1] - r.top) / r.height * D.h - H2 / 2); } }
    addItem({ id: uid(), t: 'img', src, x, y, w: W2, h: H2, radius: 0 }); }
  if (ctx.library) {
    ctx.library.provide('design', () => { const d = ctx.project.design; if (!d || !Array.isArray(d.pages)) return []; const out = d.pages.map((p, i) => ({ id: 'design:page:' + i, kind: 'image', name: 'Design page ' + (i + 1), main: d === D ? i === pg : i === 0,
        thumb: async () => { ensure(); const page = D.pages[i]; if (!page) return null; await decode(page); const k = 96 / Math.max(D.w, D.h), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(D.w * k)); c.height = Math.max(1, Math.round(D.h * k)); paintPage(c.getContext('2d'), page, D.w, D.h, k); return c; },
        get: async () => { ensure(); if (!D.pages[i]) throw new Error('That page is gone.'); await decode(D.pages[i]); return { canvas: pageCanvas(i) }; } }));
      const ks = d.kits && typeof d.kits === 'object' && !Array.isArray(d.kits) ? d.kits : {}, cur = d.kit && !ks[d.kit] && KITS[d.kit] ? { [d.kit]: KITS[d.kit] } : {};
      Object.entries({ ...cur, ...ks }).forEach(([n, c]) => { if (Array.isArray(c)) out.push({ id: 'design:kit:' + n, kind: 'palette', name: n + ' palette', colors: c.slice(0, 5), get: async () => ({ colors: c.slice(0, 5) }) }); }); return out; });
    ctx.library.accept('design', { kinds: ['image', 'palette', 'text'], label: 'Design page', async take(item, o = {}) { ensure();
      if (item.kind === 'palette') { const p = await item.get(); const r = setPalette(p && p.colors, String(item.name || '').replace(/ palette$/i, '')); return r.ok ? { note: r.note } : r; }
      if (item.kind === 'text') { const t = cut(await ctx.library.toText(item), 600).trim(); if (!t) return { ok: false, note: 'There were no words to add.' }; const k = kit(), bg = P().bg || '#ffffff'; addItem(T(t, D.w * .1, D.h * .4, D.w * .8, Math.round(D.w * .04), { font: 'clean', weight: 500, align: 'left', lh: 1.35, color: contrast(k[4], bg) >= contrast(k[0], bg) ? k[4] : k[0] })); return { note: 'Words added to your Design page.' }; }
      const src = await ctx.library.toDataURL(item, 1400), im = await new Promise((res, rej) => { const x = new Image(); x.onload = () => res(x); x.onerror = () => rej(new Error('That picture could not be opened.')); x.src = src; }); placePicture(src, im.naturalWidth, im.naturalHeight, o.at); return { note: '“' + item.name + '” is now a picture on your Design page.' }; } });
  }
  if (ctx.addCommand) [['design.text', 'Add text', 'T', () => quick('text')], ['design.rect', 'Add a rectangle', 'R', () => quick('rect')], ['design.circle', 'Add a circle', 'O', () => quick('ellipse')], ['design.pen', 'Draw a shape with the pen', 'P', () => setPen(true)], ...COMBINE.map(([k, l, t]) => ['design.' + k, l + ': ' + t.toLowerCase(), '', () => combine(k)]), ['design.dup', 'Duplicate the selected item', 'Ctrl+D', () => dup()], ['design.del', 'Delete the selected item', 'Delete', () => del()], ['design.fwd', 'Bring forward', 'Ctrl+]', () => order(1)], ['design.back', 'Send back', 'Ctrl+[', () => order(-1)],
    ['design.zoomin', 'Zoom in', 'Ctrl++', () => zoomBy(1.25)], ['design.zoomout', 'Zoom out', 'Ctrl+-', () => zoomBy(.8)], ['design.fit', 'Fit the page in view', 'Ctrl+0', () => setZoom(0)], ['design.pan', 'Move around the page', 'Space+drag', () => ctx.toast('Hold Space and drag the page.')], ['design.nudge', 'Nudge the selected item (Shift for 10)', 'Arrows', () => {}], ['design.addpage', 'Add a page', '', () => { D.pages.splice(pg + 1, 0, { bg: P().bg, items: [] }); pg++; sel = null; commit(); }]]
    .forEach(([id, label, keys, run]) => ctx.addCommand({ id, label, studio: 'design', keys, run: () => { if (!open) ctx.goStudio('design'); ensure(); return run(); } }));

  proto = initProto(ctx, { flow: it => inChain(it) ? { head: chainHead(it), text: flowText(it) } : null, paintPage: (c, page, W, H) => paintPage(c, page, W, H), D: () => ensure(), page: () => pg, sel: () => I(), goPage: i => { if (!D || i === pg || !D.pages[i]) return; pg = i; sel = null; draw(); }, commit, decode: p => decode(p), pageCanvas, img, fonts: FONTS, pathD: it => pathD(it), title: () => document.getElementById('proj-name')?.value || 'My site' });
  if (ctx.tools && ctx.tools.register && !ctx.tools.defs.has('pen')) ctx.tools.register('pen', { name: 'Pen', key: 'P', kind: 'mode', group: 'make', hint: 'Click for corners, drag for curves. Click the first point to close the shape.', icon: 'M4 20l3-9 6-6 6 6-6 6zM13 5l6 6M4 20l6-6' });
  if (ctx.tools && ctx.tools.adapt) { const lockT = () => { const it = I(); if (!it) return false; if (it.lock) delete it.lock; else it.lock = true; commit(); };
    ctx.tools.adapt('design', {
      selection() { const it = open && D ? I() : null; if (!it) return null; const r = cv.getBoundingClientRect(), k = r.width / D.w; return { kind: 'item', id: it.id, name: nameOf(it), type: it.t, locked: !!it.lock, rect: { left: r.left + it.x * k, top: r.top + it.y * k, width: it.w * k, height: it.h * k, right: r.left + (it.x + it.w) * k, bottom: r.top + (it.y + it.h) * k, x: r.left + it.x * k, y: r.top + it.y * k } }; },
      current: () => pen ? 'pen' : pickMode ? 'pick' : cropId ? 'crop' : 'select',
      tools: { select: { apply: () => { setPick(false); if (cropId) { cropId = null; drawProps(); render(); } } }, move: { apply: () => { setPick(false); ctx.toast('Drag an item to move it. Arrow keys nudge it.'); } }, transform: { apply: () => { setPick(false); ctx.toast('Drag a corner to resize. Use Turn in Details to rotate.'); }, enabled: t => !!t },
        text: { apply: () => quick('text'), ownKey: true }, pen: { apply: () => setPen(!pen), ownKey: true }, shape: { apply: (t, a) => quick(a === 'ellipse' ? 'ellipse' : 'rect') }, pick: { apply: () => setPick(!pickMode), hint: 'Select an item, press I, then click another item to take its colour.' },
        crop: { apply: () => { const it = I(); if (!it || it.t !== 'img') return false; cropId = cropId === it.id ? null : it.id; drawProps(); render(); }, enabled: t => !!t && t.type === 'img' },
        duplicate: { apply: () => dup(), ownKey: true }, delete: { apply: () => del(), ownKey: true }, forward: { apply: () => order(1), ownKey: true }, backward: { apply: () => order(-1), ownKey: true }, lock: { apply: lockT },
        zoomIn: { apply: () => zoomBy(1.25), ownKey: true }, zoomOut: { apply: () => zoomBy(.8), ownKey: true }, fit: { apply: () => setZoom(0), ownKey: true } } }); }
  if (!document.getElementById('nx-dz-style')) document.head.append(h('style', { id: 'nx-dz-style', textContent: CSS }));
  ctx.openDesign = () => { if (ctx.playing) ctx.stopPlay(); open = true; root.hidden = false; load(); draw(); if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => open && render()); };
  ctx.closeDesign = () => { if (pen) setPen(false); if (proto) proto.stop(); open = false; root.hidden = true; };
  ctx.design = { chartColors: () => chartColors(kit(), P().bg), chartInk: () => chartInk(P().bg), cutFile: () => cutFile(), drafting: () => draftingTable(ctx), pathItem: (subs, o) => pathItem(subs, o), get state() { return D; }, get sel() { return sel; }, get page() { return pg; }, select: id => { sel = id; draw(); }, pageCanvas: i => { ensure(); return pageCanvas(i); }, addItem: it => { ensure(); return addItem(it); }, commit,
    addPages: list => { ensure(); const ok = (Array.isArray(list) ? list : []).filter(p => p && Array.isArray(p.items)).slice(0, 40); if (!ok.length) return 0; D.pages.splice(pg + 1, 0, ...ok.map(p => ({ bg: p.bg || '#ffffff', items: p.items, ...(p.name ? { name: String(p.name).slice(0, 40) } : {}) }))); pg++; sel = null; commit(); return ok.length; },
    renamables: kind => { ensure(); return kind === 'pages' ? D.pages.map((p, i) => ({ id: 'p' + i, name: p.name || 'Page ' + (i + 1) })) : P().items.slice().reverse().map(it => ({ id: it.id, name: nameOf(it) })); },
    renameMany: (kind, map) => { ensure(); let n = 0; if (kind === 'pages') D.pages.forEach((p, i) => { if (map['p' + i]) { p.name = String(map['p' + i]).slice(0, 40); n++; } }); else P().items.forEach(it => { if (map[it.id]) { it.name = String(map[it.id]).slice(0, 40); n++; } }); if (n) commit(); return n; },
    where: () => ({ page: pg + 1 }), goPage: n => { if (!open) return false; ensure(); const i = Math.round(+n || 1) - 1; if (!D.pages[i]) return false; pg = i; sel = null; draw(); return true; },
    applyLayout, fillGrid, gridCount, setPalette, applyPalette: setPalette, present: i => { ensure(); return proto.present(i == null ? pg : i); }, exportSite: () => { ensure(); return proto.exportSite(); }, siteVersion: () => { ensure(); return proto.siteVersion(); }, setLink: (itemId, toPage, fx) => { ensure(); let it = null; D.pages.some(p => (it = p.items.find(i => i.id === itemId))); const tp = D.pages[toPage]; if (!it) return false; if (!tp) delete it.link; else { if (!tp.id) tp.id = 'p' + uid(); it.link = { to: tp.id, fx: proto.FX[fx] ? fx : 'fade' }; } commit(); return true; }, setText, preview, summary: () => (ctx.summary ? ctx.summary('design') : ''), fonts: Object.keys(FONTS), setZoom, exportDialog, templates: () => packs.browse(), useTemplate: n => { ensure(); return packs.useTemplate(n); } };
}

// Fallback looks for what this file adds. Zero-specificity (:where) so the shell's hud.css always wins.
const CSS = `
:where(.st-top>.nx-toolbar){display:contents}
:where(#design .dz-zoomer){display:inline-flex;align-items:center;gap:2px}:where(#design .dz-zoom){min-width:52px;font-variant-numeric:tabular-nums}
:where(#design .dz-tpls){display:grid;grid-template-columns:1fr 1fr;gap:6px}
:where(#design .dz-tpl){display:flex;flex-direction:column;align-items:stretch;gap:4px;padding:5px;height:auto;font-size:11px;line-height:1.2;text-align:center}
:where(#design .dz-tpl canvas){width:100%;height:auto;border-radius:3px;display:block}
:where(#design .dz-tpl-ai){display:grid;place-items:center;aspect-ratio:4/5;border:1px dashed var(--ai,#a78bfa);border-radius:3px;font-size:22px;color:var(--ai,#a78bfa)}
:where(#design .dz-layers){margin-top:14px;border-top:1px solid var(--line,#222a45);padding-top:8px}
:where(#design .dz-layers h4){display:flex;justify-content:space-between;align-items:center;margin:0 0 6px}
:where(#design .dz-layers ul){list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:2px;max-height:240px;overflow:auto}
:where(#design .dz-layer){display:flex;gap:2px;align-items:center;border-radius:6px}:where(#design .dz-layer.on){background:var(--ac-soft,rgba(0,212,255,.14))}:where(#design .dz-layer.off .dz-lname){opacity:.45}
:where(#design .dz-lname){flex:1 1 auto;min-width:0;text-align:left;justify-content:flex-start;background:none;border-color:transparent;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:12px;min-height:28px;padding:2px 6px}
:where(#design .dz-lb){flex:none;min-height:26px;padding:2px 6px;font-size:10px;background:none;border-color:transparent;color:var(--dim,#a3add0)}:where(#design .dz-lb.on){color:var(--ac-hi,#7de9ff)}
:where(.dz-export .dz-opts){display:flex;flex-wrap:wrap;gap:6px 14px;margin:0 0 12px;align-items:center}:where(.dz-export .dz-opt){display:inline-flex;align-items:center;gap:4px;font-size:13px}
:where(#design>.dz-pages){flex-wrap:nowrap}
@media (max-width:700px){:where(#design .dz-layers ul){max-height:120px}}
`;
