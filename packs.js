// Nexus Studio — design packs: the Templates and Graphics shelves in the Design studio, the pack fonts, colour kits and
// page sizes, photo frames, and the colours of stickers. The art is in packs-art.js, the layouts in packs-templates.js.
import { h } from './ui.js';
import { STICKERS, BACKGROUNDS, SHAPES, FRAMES, stickerSvg, backgroundSvg } from './packs-art.js';
import { board, CATS, PACK_TEMPLATES, SVG_URL, svgSrc, artSrc } from './packs-templates.js';

/* ---------- what the packs add to the studio's own lists ---------- */
// key: [name in the Font list, css stack, file name, weights in the file (one = every weight)]
const F = { archivo: ['Chunky', '"Archivo Black", Impact, sans-serif', 'archivo-black', [400]], anton: ['Poster', 'Anton, Impact, sans-serif', 'anton', [400]], bebas: ['Tall', '"Bebas Neue", Impact, sans-serif', 'bebas-neue', [400]], fredoka: ['Rounded', 'Fredoka, "Arial Rounded MT Bold", sans-serif', 'fredoka', [400, 600]], bangers: ['Comic', 'Bangers, Impact, sans-serif', 'bangers', [400]], future: ['Future', 'Audiowide, "Arial Black", sans-serif', 'audiowide', [400]], exo: ['Space', '"Exo 2", system-ui, sans-serif', 'exo-2', [500, 800]], grotesk: ['Tech', '"Space Grotesk", system-ui, sans-serif', 'space-grotesk', [400, 700]], poppins: ['Friendly', 'Poppins, system-ui, sans-serif', 'poppins', [400, 700]], playfair: ['Elegant', '"Playfair Display", Georgia, serif', 'playfair-display', [500, 800]], lora: ['Story', 'Lora, Georgia, serif', 'lora', [400, 700]], dmserif: ['Magazine', '"DM Serif Display", Georgia, serif', 'dm-serif-display', [400]], caveat: ['Notebook', 'Caveat, "Segoe Print", cursive', 'caveat', [400, 700]], marker: ['Marker', '"Permanent Marker", "Segoe Print", cursive', 'permanent-marker', [400]], pacifico: ['Brush', 'Pacifico, "Segoe Script", cursive', 'pacifico', [400]], righteous: ['Groovy', 'Righteous, "Arial Black", sans-serif', 'righteous', [400]], pixel: ['Pixel', '"Press Start 2P", monospace', 'press-start-2p', [400]], special: ['Typewriter', '"Special Elite", "Courier New", monospace', 'special-elite', [400]] };
export const PACK_FONTS = Object.fromEntries(Object.entries(F).map(([k, f]) => [k, [f[0], f[1]]]));
export const PACK_KITS = { Arcade: ['#140a2e', '#ff3d81', '#ffd23f', '#27e0d3', '#fff7ff'], Ocean: ['#06283d', '#1c7ed6', '#ff8c61', '#47c5c0', '#f3fbff'], Terracotta: ['#3a1f1a', '#c8553d', '#e9b44c', '#588b8b', '#fdf3e7'], Bubblegum: ['#3b1c4a', '#ff7ab6', '#ffc857', '#6fa8ff', '#fff5fa'], Citrus: ['#1f2a16', '#f77f00', '#fcbf49', '#6a994e', '#fffbea'], Midnight: ['#0b1026', '#7c9cff', '#ffb86b', '#b78bff', '#f2f4ff'], Retro: ['#2b2d42', '#ef476f', '#ffd166', '#06a77d', '#fdf6e3'], Ink: ['#15130f', '#e4572e', '#f3a712', '#4b6b8a', '#f7f3ea'], Mint: ['#123c3a', '#2ec4a6', '#ff9f6e', '#8fd694', '#f2fffa'], Berry: ['#2d0f2e', '#a4266b', '#f6a6b2', '#5c4d9a', '#fff4f2'] };
export const PACK_SIZES = { wide4: ['A4 wide', 1754, 1240], info: ['Infographic', 1080, 2700], book: ['Book cover', 1200, 1800], tcard: ['Trading card', 750, 1050], banner: ['Channel banner', 1920, 540] };

const face = (k, w, i, all) => ({ family: F[k][1].split(',')[0].replace(/"/g, ''), url: new URL('fonts/' + F[k][2] + '-' + w + '.woff2', import.meta.url).href, weight: all.length === 1 ? '100 900' : i ? '600 900' : '100 599' });
let fontsOn = false;
function addFonts() { if (fontsOn || !window.FontFace || !document.fonts) return; fontsOn = true; Object.keys(F).forEach(k => F[k][3].forEach((w, i, all) => { const f = face(k, w, i, all); try { document.fonts.add(new FontFace(f.family, `url("${f.url}") format("woff2")`, { weight: f.weight, display: 'swap' })); } catch (e) { /* the fallback font stays */ } })); }
const loadFont = (k, weight) => (F[k] && document.fonts ? document.fonts.load(`${weight || 700} 40px ${F[k][1].split(',')[0]}`).catch(() => null) : null);
const fontsOf = pages => { const s = new Map(); (pages || []).forEach(p => (p.items || []).forEach(it => it.font && F[it.font] && s.set(it.font + (it.weight || 700), [it.font, it.weight || 700]))); return [...s.values()]; };
const loadFonts = pages => Promise.all(fontsOf(pages).map(([k, w]) => loadFont(k, w)));
// the @font-face rules a website export needs, with the font files inside them
export async function packFontCss(pages) { const keys = [...new Set(fontsOf(pages).map(x => x[0]))], out = [];
  for (const k of keys) for (const [i, w] of F[k][3].entries()) { const f = face(k, w, i, F[k][3]); try { const r = await fetch(f.url); if (!r.ok) continue; const u = new Uint8Array(await r.arrayBuffer()); let s = ''; for (let n = 0; n < u.length; n += 8192) s += String.fromCharCode(...u.subarray(n, n + 8192)); out.push(`@font-face{font-family:"${f.family}";font-weight:${f.weight};font-display:swap;src:url(data:font/woff2;base64,${btoa(s)}) format("woff2")}`); } catch (e) { /* the fallback font is used */ } }
  return out.join('\n'); }

/* ---------- svg outlines -> Nexus path points (every command, arcs included) ---------- */
export function parsePath(d) {
  const tk = d.match(/[a-zA-Z]|[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi) || [], subs = []; let i = 0, cmd = '', x = 0, y = 0, sx = 0, sy = 0, cur = null, px = 0, py = 0, prev = '';
  // arc flags may be written with no space after them ("a8 8 0 018 8"), so they are read one digit at a time
  const flag = () => { const t = tk[i]; if (t.length > 1 && /^[01]/.test(t)) { tk[i] = t.slice(1); return +t[0]; } i++; return +t; }, n = () => +tk[i++];
  const pt = (a, b) => { const p = [a, b, a, b, a, b]; cur.p.push(p); return p; }, start = (a, b) => { cur = { c: false, p: [] }; subs.push(cur); pt(a, b); };
  const curve = (a, b, c, e, f, g) => { if (!cur) start(x, y); const l = cur.p[cur.p.length - 1]; l[4] = a; l[5] = b; const p = pt(f, g); p[2] = c; p[3] = e; x = f; y = g; }, lineTo = (a, b) => { if (!cur) start(x, y); pt(a, b); x = a; y = b; };
  const arc = (rx, ry, rot, big, sweep, ex, ey) => { if (!rx || !ry || (x === ex && y === ey)) return lineTo(ex, ey); const ph = rot * Math.PI / 180, cs = Math.cos(ph), sn = Math.sin(ph), dx = (x - ex) / 2, dy = (y - ey) / 2, x1 = cs * dx + sn * dy, y1 = cs * dy - sn * dx; rx = Math.abs(rx); ry = Math.abs(ry); const la = x1 * x1 / (rx * rx) + y1 * y1 / (ry * ry); if (la > 1) { rx *= Math.sqrt(la); ry *= Math.sqrt(la); }
    const q = Math.max(0, (rx * rx * ry * ry - rx * rx * y1 * y1 - ry * ry * x1 * x1) / (rx * rx * y1 * y1 + ry * ry * x1 * x1)), co = (big === sweep ? -1 : 1) * Math.sqrt(q), cx1 = co * rx * y1 / ry, cy1 = -co * ry * x1 / rx, cx = cs * cx1 - sn * cy1 + (x + ex) / 2, cy = sn * cx1 + cs * cy1 + (y + ey) / 2;
    const a0 = Math.atan2((y1 - cy1) / ry, (x1 - cx1) / rx); let da = Math.atan2((-y1 - cy1) / ry, (-x1 - cx1) / rx) - a0; if (sweep && da < 0) da += 2 * Math.PI; if (!sweep && da > 0) da -= 2 * Math.PI;
    const seg = Math.max(1, Math.ceil(Math.abs(da) / (Math.PI / 2) - 1e-6)), st = da / seg, k = 4 / 3 * Math.tan(st / 4), P = (u, v) => [cs * rx * u - sn * ry * v + cx, sn * rx * u + cs * ry * v + cy];
    for (let s = 0; s < seg; s++) { const a = a0 + s * st, b = a + st, c1 = P(Math.cos(a) - k * Math.sin(a), Math.sin(a) + k * Math.cos(a)), c2 = P(Math.cos(b) + k * Math.sin(b), Math.sin(b) - k * Math.cos(b)), e = s === seg - 1 ? [ex, ey] : P(Math.cos(b), Math.sin(b)); curve(c1[0], c1[1], c2[0], c2[1], e[0], e[1]); } };
  while (i < tk.length) { if (/[a-z]/i.test(tk[i])) cmd = tk[i++]; const r = cmd === cmd.toLowerCase(), C = cmd.toUpperCase(), ox = r ? x : 0, oy = r ? y : 0;
    if (C === 'Z') { if (cur) { const a = cur.p[0], l = cur.p[cur.p.length - 1]; if (cur.p.length > 2 && Math.hypot(a[0] - l[0], a[1] - l[1]) < 1e-3) { a[2] = l[2]; a[3] = l[3]; cur.p.pop(); } cur.c = true; } x = sx; y = sy; cur = null; prev = 'Z'; if (tk[i] && !/[a-z]/i.test(tk[i])) i++; continue; }
    if (C === 'M') { x = ox + n(); y = oy + n(); sx = x; sy = y; start(x, y); cmd = r ? 'l' : 'L'; }
    else if (C === 'L') lineTo(ox + n(), oy + n()); else if (C === 'H') lineTo(ox + n(), y); else if (C === 'V') lineTo(x, oy + n());
    else if (C === 'C') { const a = [n(), n(), n(), n(), n(), n()].map((v, j) => v + (j % 2 ? oy : ox)); px = a[2]; py = a[3]; curve(...a); }
    else if (C === 'S') { const a = [n(), n(), n(), n()].map((v, j) => v + (j % 2 ? oy : ox)), c1 = /[CS]/.test(prev) ? [2 * x - px, 2 * y - py] : [x, y]; px = a[0]; py = a[1]; curve(c1[0], c1[1], ...a); }
    else if (C === 'Q' || C === 'T') { const q = C === 'Q' ? [ox + n(), oy + n()] : /[QT]/.test(prev) ? [2 * x - px, 2 * y - py] : [x, y], ex = ox + n(), ey = oy + n(); px = q[0]; py = q[1]; curve(x + (q[0] - x) * 2 / 3, y + (q[1] - y) * 2 / 3, ex + (q[0] - ex) * 2 / 3, ey + (q[1] - ey) * 2 / 3, ex, ey); }
    else if (C === 'A') { const rx = n(), ry = n(), rot = n(), big = flag(), sw = flag(); arc(rx, ry, rot, big, sw, ox + n(), oy + n()); }
    else i++;
    prev = C; }
  return subs.filter(s => s.p.length > 1);
}

/* ---------- photo frames ---------- */
const frame2d = new Map();
export function clipFrame(c, it) { const f = FRAMES[it.mask]; if (!f) return false; let p = frame2d.get(it.mask); if (!p) frame2d.set(it.mask, p = new Path2D(f[1])); const q = new Path2D(); q.addPath(p, new DOMMatrix([it.w / 100, 0, 0, it.h / 100, 0, 0])); c.clip(q); return true; }
export const frameCss = it => { const f = FRAMES[it.mask]; if (!f) return ''; const u = `url(&quot;${svgSrc(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" preserveAspectRatio="none"><path d="${f[1]}"/></svg>`).replace(/'/g, '%27').replace(/\(/g, '%28').replace(/\)/g, '%29')}&quot;)`; return `-webkit-mask:${u} 0 0/100% 100% no-repeat;mask:${u} 0 0/100% 100% no-repeat`; };
// pack art keeps its colours in it.art; once a student swaps in their own picture the art note is ignored
const isArt = it => !!(it && it.t === 'img' && it.art && Array.isArray(it.art.c) && typeof it.src === 'string' && it.src.startsWith(SVG_URL));
const redo = it => { it.src = artSrc(it.art, it.w, it.h); };
export function recolourArt(items, swap) { let n = 0; (items || []).forEach(it => { if (!isArt(it)) return; const c = it.art.c.map(v => swap(v) || v), base = it.art.base ? swap(it.art.base) || it.art.base : null; if (c.join() === it.art.c.join() && base === (it.art.base || null)) return; it.art = { ...it.art, c, ...(base ? { base } : {}) }; redo(it); n++; }); return n; }
export const artColours = items => (items || []).filter(isArt).flatMap(it => it.art.c);

/* ---------- the shelves ---------- */
const words = s => String(s || '').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
const find = (q, ...hay) => { const w = words(hay.join(' ')); return words(q).every(x => w.some(y => y.startsWith(x))); };
const SHELF = [['stickers', 'Stickers'], ['icons', 'Icons'], ['shapes', 'Shapes'], ['frames', 'Photo frames'], ['backgrounds', 'Backgrounds']];

// api: { D, kit, kits, page, commit, render, redraw, img, paintPage, pathItem, uid, freshSig, setPage, root }
export function initPacks(ctx, api) {
  addFonts();
  if (!document.getElementById('nx-pk-style')) document.head.append(h('style', { id: 'nx-pk-style', textContent: CSS }));
  const mine = { tab: 'add', shelf: 'stickers', q: '', tq: '', cat: 'All', own: false }, subsOf = new Map();
  let ICONS = null, iconsP = null, applied = '';
  const loadIcons = () => iconsP || (iconsP = import('./packs-icons.js').then(m => (ICONS = m.ICONS)).catch(e => { iconsP = null; throw e; }));
  const shapePath = id => { let s = subsOf.get(id); if (!s) subsOf.set(id, s = parsePath(SHAPES[id][2])); return api.pathItem(JSON.parse(JSON.stringify(s)), {}); };
  const build = (t, k) => { const [, W, H] = api.sizes[t.size]; return t.pages(board(W, H, k, shapePath)); };
  if (document.fonts) document.fonts.addEventListener('loadingdone', () => api.redraw());
  ctx.bus.on('project-loaded', () => { const d = ctx.project.design; if (d && d.pages) loadFonts(d.pages); });

  /* using a template: an untouched design takes its size and colours; anything you have worked on keeps its pages and gets new ones */
  const sig = pages => JSON.stringify((pages || []).map(p => [p.bg, (p.items || []).map(({ id, h: hh, ...r }) => r)]));
  const untouched = () => { const D = api.D(); return D.pages.every(p => !p.items.length) || sig(D.pages) === applied || sig(D.pages) === api.freshSig(sig); };
  function useTemplate(t) { const D = api.D(), clean = untouched(), k = mine.own || !clean ? api.kit() : api.kits()[t.kit], [, W, H] = api.sizes[t.size], pages = build(t, k);
    if (clean) { D.size = t.size; D.w = W; D.h = H; if (!mine.own) D.kit = t.kit; D.pages.splice(0, D.pages.length, ...pages); api.setPage(0); }
    else { const s = Math.min(D.w / W, D.h / H), ox = (D.w - W * s) / 2, oy = (D.h - H * s) / 2;
      if (s !== 1 || ox || oy) pages.forEach(p => p.items.forEach(it => { const full = it.w >= W - 1 && it.x <= 0, tall = it.h >= H - 1 && it.y <= 0, top = it.y <= 0, bot = it.y + it.h >= H - 1;
        if (it.size) it.size = Math.max(6, Math.round(it.size * s)); if (it.sw) it.sw = +(it.sw * s).toFixed(1); if (it.radius) it.radius = Math.round(it.radius * s);
        const y0 = top && full && it.t !== 'text' ? 0 : oy + it.y * s, y1 = bot && full && it.t !== 'text' ? D.h : oy + (it.y + it.h) * s, x = full ? 0 : ox + it.x * s; it.w = full ? D.w : it.w * s; it.h = tall ? D.h : y1 - y0; it.x = x; it.y = tall ? 0 : y0;
        if (it.art && it.art.bg) redo(it); }));
      const at = api.pageIndex() + 1; D.pages.splice(at, 0, ...pages); api.setPage(at); }
    loadFonts(pages); if (clean) applied = sig(D.pages); api.commit();
    ctx.toast(clean ? '“' + t.name + '” is ready. Click any part to make it yours.' : '“' + t.name + '” added as ' + (pages.length > 1 ? pages.length + ' new pages' : 'a new page') + '. Your other pages are safe.'); }

  const tone = bg => { const D = api.D(), k = api.kit(); return k[1].toLowerCase() === String(bg || D.pages[0].bg).toLowerCase() ? k[2] : k[1]; };
  const centre = (w, hh) => { const D = api.D(), s = Math.min(D.w * .42 / w, D.h * .42 / hh); w = Math.round(w * s); hh = Math.round(hh * s); return { x: Math.round((D.w - w) / 2), y: Math.round((D.h - hh) / 2), w, h: hh }; };
  function addSticker(id) { const art = { id, c: api.kit().slice() }; api.addItem({ id: api.uid(), t: 'img', name: STICKERS[id][0], ...centre(1, 1), radius: 0, art, src: artSrc(art) }); }
  function addShape(id) { const it = shapePath(id); api.addItem({ ...it, name: SHAPES[id][0], fill: tone(api.page().bg), ...centre(it.w, it.h) }); }
  function addIcon(id) { const it = api.pathItem(parsePath(ICONS[id][2]), {}); api.addItem({ ...it, name: id.replace(/-/g, ' ').replace(/^./, c => c.toUpperCase()), fill: tone(api.page().bg), ...centre(it.w, it.h) }); }
  function useFrame(id) { const it = api.sel(); if (it && it.t === 'img' && !(it.art && (it.art.bg || it.art.id) && isArt(it)) && !it.lock) { it.mask = id; api.commit(); return; } const art = { ph: 0, c: api.kit().slice() }; api.addItem({ id: api.uid(), t: 'img', name: 'Your picture', ...centre(1, 1), radius: 0, mask: id, art, src: artSrc(art) }); ctx.toast('Frame added. Choose Swap in Details to put your own photo in it.'); }
  function useBackground(id) { const D = api.D(), p = api.page(), art = { bg: id, c: api.kit().slice() }, i = p.items.findIndex(it => isArt(it) && it.art.bg), it = { id: api.uid(), t: 'img', name: BACKGROUNDS[id][0] + ' background', x: 0, y: 0, w: D.w, h: D.h, radius: 0, lock: true, art, src: artSrc(art, D.w, D.h) }; if (i >= 0) p.items.splice(i, 1, it); else p.items.unshift(it); api.commit(); }
  const noBackground = () => { const p = api.page(), n = p.items.length; p.items = p.items.filter(it => !(isArt(it) && it.art.bg)); if (p.items.length !== n) api.commit(); };

  /* thumbnails are made as they scroll into view */
  const seen = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { seen.unobserve(e.target); const f = e.target._draw; e.target._draw = null; f && f(); } }), { rootMargin: '200px' });
  const lazy = (el, f) => { el._draw = f; seen.observe(el); return el; };
  const memo = new Map();
  async function paintThumb(cv, t, k, px) { const [, W, H] = api.sizes[t.size], s = px / W; cv.width = px; cv.height = Math.round(H * s); const key = t.name + px + k.join(); let pic = memo.get(key);
    if (!pic) { const page = build(t, k)[0]; await loadFonts([page]); await Promise.all(page.items.filter(i => i.src).map(i => api.decode(i.src))); pic = document.createElement('canvas'); pic.width = cv.width; pic.height = cv.height; api.paintPage(pic.getContext('2d'), page, W, H, s); if (memo.size > 160) memo.clear(); memo.set(key, pic); }
    cv.getContext('2d').drawImage(pic, 0, 0); }
  function tile(t, px, after) { const [, W, H] = api.sizes[t.size], cv = h('canvas', { width: px, height: Math.round(px * H / W), 'aria-hidden': 'true' }), n = t.pageCount || (t.pageCount = build(t, api.kits()[t.kit]).length);
    return lazy(h('button', { type: 'button', class: 'dz-tpl pk-tpl', title: t.name + ', ' + api.sizes[t.size][0].toLowerCase() + (n > 1 ? ', ' + n + ' pages' : ''), onclick: () => { after && after(); useTemplate(t); } }, cv, h('span', null, t.name + (n > 1 ? ' · ' + n + ' pages' : ''))), () => paintThumb(cv, t, mine.own ? api.kit() : api.kits()[t.kit], px).catch(() => null)); }
  const chips = (list, cur, set, label) => h('div', { class: 'pk-chips', role: 'group', 'aria-label': label }, list.map(([k, l]) => h('button', { type: 'button', class: 'chip' + (k === cur ? ' on' : ''), 'aria-pressed': String(k === cur), onclick: () => set(k) }, l)));
  const searchBox = (label, get, set) => h('input', { type: 'search', class: 'pk-search', placeholder: label, 'aria-label': label, value: get, oninput: e => set(e.target.value), onkeydown: e => e.stopPropagation() });
  const none = q => h('p', { class: 'hint', role: 'status' }, 'Nothing found for “' + q + '”. Try a shorter word.');

  function templatesView(big, after) { const body = h('div', { class: 'pk-grid' + (big ? ' big' : '') }), bar = h('div'), host = h('div', { class: 'pk-view' });
    const list = () => { const q = mine.tq.trim(), hits = PACK_TEMPLATES.filter(t => (mine.cat === 'All' || t.cat === mine.cat || q) && (!q || find(q, t.name, t.cat, t.tags, api.sizes[t.size][0]))); body.replaceChildren(...(hits.length ? hits.map(t => tile(t, big ? 220 : 150, after)) : [none(q)])); };
    const head = () => bar.replaceChildren(chips([['All', 'All'], ...CATS.map(c => [c, c])], mine.cat, c => { mine.cat = c; mine.tq = ''; host.querySelector('.pk-search').value = ''; head(); list(); }, 'Kinds of template'));
    host.append(searchBox('Search templates', mine.tq, v => { mine.tq = v; list(); }), bar, h('label', { class: 'pk-own' }, h('input', { type: 'checkbox', checked: mine.own || null, onchange: e => { mine.own = e.target.checked; list(); } }), ' Show in my colours'), body); head(); list(); host._kit = () => { if (mine.own) list(); }; return host; }
  function browse() { ctx.modal(h('div', { class: 'pk-dlg' }, h('h3', null, 'Templates'), templatesView(true, () => ctx.closeModal()), h('div', { class: 'btns' }, h('button', { type: 'button', onclick: () => ctx.closeModal() }, 'Close')))); }

  function graphicsView() { const body = h('div', { class: 'pk-grid pk-art' }), bar = h('div'), foot = h('p', { class: 'hint' }), host = h('div', { class: 'pk-view' });
    const pic = (src, w, hh) => h('img', { src, width: w, height: hh, alt: '', loading: 'lazy', draggable: 'false' });
    const b = (label, kid, fn, cls) => h('button', { type: 'button', class: 'pk-item' + (cls ? ' ' + cls : ''), title: label, 'aria-label': label, onclick: fn }, kid);
    const one = (box, d) => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); s.setAttribute('viewBox', box); s.setAttribute('aria-hidden', 'true'); p.setAttribute('d', d); p.setAttribute('fill', 'currentColor'); p.setAttribute('fill-rule', 'evenodd'); s.append(p); return s; };
    const make = {
      shapes: q => Object.entries(SHAPES).filter(([, s]) => !q || find(q, s[0], s[1])).map(([id, s]) => b(s[0], one('-4 -12 108 116', s[2]), () => addShape(id))),
      frames: q => Object.entries(FRAMES).filter(([, f]) => !q || find(q, f[0], 'photo frame')).map(([id, f]) => b(f[0] + ' photo frame', one('-4 -4 108 108', f[1]), () => useFrame(id))),
      backgrounds: q => Object.entries(BACKGROUNDS).filter(([, g]) => !q || find(q, g[0], g[1])).map(([id, g]) => { const el = b(g[0] + ' background', null, () => useBackground(id), 'pk-bg'); return lazy(el, () => el.append(pic(svgSrc(backgroundSvg(id, 200, 250, api.kit())), 64, 80))); }) };
    make.stickers = q => Object.entries(STICKERS).filter(([, s]) => !q || find(q, s[0], s[1], s[2])).map(([id, s]) => { const el = b(s[0], null, () => addSticker(id)); return lazy(el, () => el.append(pic(svgSrc(stickerSvg(id, api.kit(), 1)), 56, 56))); });
    const notes = { stickers: 'Stickers use your brand kit colours. Change them in Details.', shapes: 'Recolour, combine or make any shape 3D.', icons: 'Icons by Phosphor, free to use.', frames: 'Select a photo first to put it in a frame.', backgrounds: 'A background sits behind everything and stays still.' };
    const list = async () => { const q = mine.q.trim(), sh = mine.shelf; let els;
      if (sh === 'icons') { if (!ICONS) { body.replaceChildren(h('p', { class: 'hint', role: 'status' }, 'Getting the icons…')); try { await loadIcons(); } catch (e) { if (mine.shelf === 'icons') body.replaceChildren(h('p', { class: 'hint', role: 'status' }, 'The icons could not load. Check your connection and try again.'), h('button', { type: 'button', onclick: list }, 'Try again')); return; } if (mine.shelf !== sh || mine.q.trim() !== q) return; }
        els = Object.entries(ICONS).filter(([n, v]) => !q || find(q, n, v[0], v[1])).map(([n, v]) => { const el = b(n.replace(/-/g, ' '), null, () => addIcon(n)); return lazy(el, () => el.append(one('0 0 256 256', v[2]))); }); }
      else els = make[sh](q);
      if (sh === 'backgrounds' && !q) els.unshift(b('No background', h('span', null, 'None'), noBackground, 'pk-bg')); body.replaceChildren(...(els.length ? els : [none(q)])); foot.textContent = notes[sh]; };
    const head = () => bar.replaceChildren(chips(SHELF, mine.shelf, s => { mine.shelf = s; head(); list(); }, 'Kinds of graphic'));
    host.append(searchBox('Search graphics', mine.q, v => { mine.q = v; list(); }), bar, foot, body); head(); list(); host._kit = () => { if (mine.shelf !== 'icons' && mine.shelf !== 'shapes' && mine.shelf !== 'frames') list(); }; return host; }

  /* the side panel: Add (the studio's own list), Templates, Graphics. A shelf stays put while the page redraws, so search and scroll are kept. */
  const keep = {}; let kitNow = '';
  const tabs = () => h('div', { class: 'pk-tabs', role: 'group', 'aria-label': 'Side panel' }, [['add', 'Add'], ['templates', 'Templates'], ['graphics', 'Graphics']].map(([k, l]) => h('button', { type: 'button', class: mine.tab === k ? 'on' : '', 'aria-pressed': String(mine.tab === k), onclick: () => show(k) }, l)));
  function show(k) { mine.tab = k; api.drawSide(); const t = api.side.querySelector('.pk-tabs .on'); t && t.focus({ preventScroll: true }); api.side.scrollTop = 0; }
  function side(el) { const now = api.kit().join(), moved = now !== kitNow; kitNow = now; if (moved) Object.values(keep).forEach(v => v._kit && v._kit());
    if (mine.tab === 'add') return false; const v = keep[mine.tab] || (keep[mine.tab] = mine.tab === 'templates' ? templatesView(false) : graphicsView());
    if (v.parentNode !== el) el.replaceChildren(tabs(), ...(mine.tab === 'templates' ? [h('button', { type: 'button', class: 'pk-all', onclick: browse }, 'See them bigger')] : []), v); return true; }

  /* Details: sticker colours and white edge, and photo frames */
  function props(it) { if (!it || it.t !== 'img') return null; const art = isArt(it), a = art ? it.art : null, out = [];
    if (a && a.ph == null) { const names = ['Dark', 'Main', 'Second', 'Third', 'Light']; out.push(h('div', { class: 'vd-row dz-row' }, h('span', null, 'Colours'), h('div', { class: 'vd-sw', role: 'group', 'aria-label': 'Colours in this graphic' }, a.c.map((c, i) => h('input', { type: 'color', value: c, 'aria-label': names[i] + ' colour', title: names[i] + ' colour', onchange: e => { const n = a.c.slice(), was = n[i]; n[i] = e.target.value; it.art = { ...a, c: n, ...(a.base === was ? { base: n[i] } : {}) }; redo(it); api.commit(); } }))))); }
    if (a && a.id) out.push(h('div', { class: 'vd-row dz-row' }, h('span', null, 'Edge'), h('div', { class: 'dz-btns' }, h('button', { type: 'button', class: a.edge ? 'on' : '', 'aria-pressed': String(!!a.edge), title: 'A white edge, like a cut-out sticker', onclick: () => { it.art = { ...a }; if (a.edge) delete it.art.edge; else it.art.edge = 1; redo(it); api.commit(); } }, 'Sticker edge'))));
    if (!a || a.ph != null) out.push(h('label', { class: 'vd-row' }, h('span', null, 'Frame'), h('select', { 'aria-label': 'Photo frame', onchange: e => { if (e.target.value) it.mask = e.target.value; else delete it.mask; api.commit(); } }, h('option', { value: '' }, 'Plain box'), Object.entries(FRAMES).map(([k, f]) => h('option', { value: k, selected: it.mask === k || null }, f[0])))));
    return out.length ? out : null; }
  // after the page size changes, backgrounds fill the new page
  const fit = () => { const D = api.D(); D.pages.forEach(p => p.items.forEach(it => { if (isArt(it) && it.art.bg) { it.x = it.y = 0; it.w = D.w; it.h = D.h; redo(it); } })); };
  return { side, tabs, props, fit, browse, show, useTemplate: n => { const t = PACK_TEMPLATES.find(x => x.name === n); if (t) useTemplate(t); return !!t; }, count: PACK_TEMPLATES.length, build };
}

const CSS = `
:where(#design .pk-tabs){display:grid;grid-template-columns:auto 1fr 1fr;gap:2px;position:sticky;top:0;z-index:2;margin-bottom:var(--sp2,8px);padding:2px;background:var(--s2);border:1px solid var(--line);border-radius:var(--r2,8px)}
:where(#design .pk-tabs button){padding:6px 4px;min-width:0;font-size:12px;background:transparent;border-color:transparent}
.pk-tabs button.on,.pk-chips button.on{background:var(--ac);color:var(--ac-ink);border-color:transparent}
:where(#design .pk-all){width:100%;margin-bottom:var(--sp2,8px)}
:where(.pk-view){display:flex;flex-direction:column;gap:var(--sp2,8px);min-width:0}
:where(.pk-search){width:100%;min-width:0}
:where(.pk-view .hint){margin:0}
:where(.pk-chips){display:flex;flex-wrap:wrap;gap:4px}
:where(.pk-own){display:flex;align-items:center;gap:6px;font-size:12px}
:where(.pk-grid){display:grid;grid-template-columns:1fr 1fr;gap:6px;align-items:start}
:where(.pk-grid>.hint){grid-column:1/-1}
:where(.pk-tpl){display:flex;flex-direction:column;gap:4px;padding:5px;height:auto;min-width:0;font-size:11px;line-height:1.25;text-align:center;white-space:normal}
:where(.pk-tpl canvas){width:100%;height:auto;display:block;border-radius:3px;background:var(--s1)}
:where(.pk-grid.big){grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:12px}
:where(.pk-grid.big canvas){max-height:240px;object-fit:contain;background:transparent}
:where(.pk-art){grid-template-columns:repeat(3,1fr);gap:4px}
:where(.pk-item){display:grid;place-items:center;aspect-ratio:1;height:auto;min-width:0;padding:5px;overflow:hidden;content-visibility:auto}
:where(.pk-item img,.pk-item svg){width:100%;height:100%;object-fit:contain;display:block;pointer-events:none}
:where(.pk-item.pk-bg){aspect-ratio:4/5;padding:3px;font-size:11px}
:where(.pk-item.pk-bg img){object-fit:cover;border-radius:3px}
:where(.pk-dlg .pk-grid){max-height:min(62vh,720px);overflow:auto;padding:2px}
#modal-card:has(.pk-dlg){max-width:none;width:min(1160px,calc(100vw - 24px))}
`;
