// Nexus Studio — the explorable world map. It sits on top of the Story & World map (bible.js keeps pins and routes):
// paint regions with a fill colour, stamp terrain (mountains, forest, castle, ruins, camp, water), let region names curve
// along their land, switch between a parchment and a painted look, and explore: clicking a region or pin opens a card
// with the entry's summary, portrait and links, and "Read more" opens a wiki page for it.
// Saved in project.lore.map = { style: 'parchment'|'painted', regions: [{ id, name, color, pts: [[x,y]…], entry }],
// stamps: [{ id, kind, x, y, s }] } with x, y as fractions of the map, so it fits any size.
import { h } from './ui.js';

const uid = () => Math.random().toString(36).slice(2, 9);
export const SWATCHES = ['#7fa35b', '#a9c47f', '#d8c27a', '#c9955c', '#a86a4a', '#8a8f99', '#6c8fb0', '#9b7fb8', '#c46a6a', '#e4dcc8'];
export const STAMPS = [['mountain', 'Mountains'], ['forest', 'Forest'], ['castle', 'Castle'], ['ruins', 'Ruins'], ['camp', 'Camp'], ['water', 'Water']];
// Layers the eye toggles can hide; pin icons; region fill patterns.
export const LAYERS = [['land', 'Land'], ['regions', 'Regions'], ['terrain', 'Terrain'], ['labels', 'Labels'], ['pins', 'Pins and routes']];
export const PIN_ICONS = [['', 'Number'], ['star', '★'], ['flag', '⚑'], ['home', '⌂'], ['tower', '♜'], ['danger', '☠'], ['gem', '◆'], ['secret', '?'], ['heart', '♥'], ['anchor', '⚓']];
const ICON_CH = Object.fromEntries(PIN_ICONS.filter(x => x[0]));
export const PATTERNS = [['solid', 'Solid'], ['hatch', 'Lines'], ['cross', 'Crosshatch'], ['dots', 'Dots'], ['waves', 'Waves']];
const MODES = [['explore', 'Explore'], ['pin', 'Pin'], ['region', 'Paint region'], ['stamp', 'Stamp'], ['erase', 'Erase']];
const clamp01 = v => Math.max(0, Math.min(1, v));
const plain = s => String(s || '').replace(/\[\[([^\]|]+)(\|([^\]]*))?\]\]/g, (m, a, b, c) => c || a).replace(/@([A-Za-z][\w]*)/g, (m, a) => a.replace(/_/g, ' '));

export function initWorldMap(ctx) {
  const lights = new Set(); ctx.bus.on('save-state', st => lights.forEach(l => (l.isConnected ? l._set(st && st.state) : lights.delete(l))));
  const M = L => { if (!L.map || typeof L.map !== 'object') L.map = {}; const m = L.map; if (!Array.isArray(m.regions)) m.regions = []; if (!Array.isArray(m.stamps)) m.stamps = []; if (m.style !== 'painted') m.style = 'parchment'; return m; };

  // Deterministic speckle so the parchment does not shimmer between repaints.
  const rnd = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  function ground(g, W, H, style) {
    if (style === 'painted') { const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#2d6a8a'); gr.addColorStop(1, '#1d4a66'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
      g.strokeStyle = 'rgba(255,255,255,.12)'; g.lineWidth = 1.5; const r = rnd(7); for (let i = 0; i < 90; i++) { const x = r() * W, y = r() * H; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + 6, y - 4, x + 12, y); g.quadraticCurveTo(x + 18, y + 4, x + 24, y); g.stroke(); } return; }
    const gr = g.createRadialGradient(W / 2, H / 2, H * .2, W / 2, H / 2, W * .7); gr.addColorStop(0, '#efe0bb'); gr.addColorStop(1, '#c9ad78'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
    const r = rnd(11); for (let i = 0; i < 900; i++) { g.fillStyle = 'rgba(90,60,20,' + (r() * .08).toFixed(3) + ')'; g.fillRect(r() * W, r() * H, 1.5, 1.5); }
    g.strokeStyle = 'rgba(90,60,25,.55)'; g.lineWidth = 3; g.strokeRect(10, 10, W - 20, H - 20); g.lineWidth = 1; g.strokeRect(17, 17, W - 34, H - 34); }
  // A smooth closed shape through the points (curves through the midpoints).
  function blob(g, pts) { const n = pts.length; if (n < 3) return; const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; let m = mid(pts[n - 1], pts[0]); g.beginPath(); g.moveTo(m[0], m[1]);
    for (let i = 0; i < n; i++) { const p = pts[i], q = mid(p, pts[(i + 1) % n]); g.quadraticCurveTo(p[0], p[1], q[0], q[1]); } g.closePath(); }
  function region(g, r, W, H, style) { const pts = r.pts.map(p => [p[0] * W, p[1] * H]); blob(g, pts); g.save(); const op = r.op == null ? 1 : r.op; g.globalAlpha = (style === 'painted' ? .9 : .55) * op; g.fillStyle = r.color || SWATCHES[0]; if (r.pat && r.pat !== 'solid') { g.globalAlpha = Math.min(1, op * 1.1); g.fillStyle = pattern(g, r.pat, r.color || SWATCHES[0]); } g.fill(); g.restore();
    g.save(); if (style === 'painted') { g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 3; g.stroke(); g.strokeStyle = 'rgba(20,30,20,.35)'; g.lineWidth = 1; g.stroke(); }
    else { g.strokeStyle = 'rgba(80,50,20,.8)'; g.lineWidth = 2; g.setLineDash([6, 3, 1, 3]); g.stroke(); } g.restore(); }
  function stamp(g, s, W, H, style) { const x = s.x * W, y = s.y * H, k = (s.s || 1) * 24, ink = style === 'painted' ? null : '#5a3d1e'; g.save(); g.lineJoin = 'round'; g.lineWidth = 2; g.strokeStyle = ink || '#2a2a2a';
    const tri = (cx, cy, w, hh, fill, snow) => { g.beginPath(); g.moveTo(cx - w, cy); g.lineTo(cx, cy - hh); g.lineTo(cx + w, cy); g.closePath(); g.fillStyle = fill; g.fill(); g.stroke(); if (snow) { g.beginPath(); g.moveTo(cx - w * .35, cy - hh * .65); g.lineTo(cx, cy - hh); g.lineTo(cx + w * .35, cy - hh * .65); g.closePath(); g.fillStyle = '#ffffff'; g.fill(); } };
    if (s.kind === 'mountain') { tri(x - k * .7, y + k * .4, k * .7, k * 1.3, ink ? '#e8d6ad' : '#8c8f99', !ink); tri(x + k * .3, y + k * .4, k * .9, k * 1.8, ink ? '#efdfba' : '#9ea2ad', !ink); }
    else if (s.kind === 'forest') { [[-.7, .2], [0, -.2], [.7, .25], [-.3, .5], [.4, .6]].forEach(([dx, dy]) => { const tx = x + dx * k, ty = y + dy * k; g.fillStyle = ink ? '#efe0bb' : '#3f7a3a'; g.beginPath(); g.arc(tx, ty - k * .35, k * .42, 0, 7); g.fill(); g.stroke(); g.beginPath(); g.moveTo(tx, ty + k * .05); g.lineTo(tx, ty + k * .4); g.stroke(); }); }
    else if (s.kind === 'castle') { g.fillStyle = ink ? '#efe0bb' : '#c9c3b5'; g.fillRect(x - k, y - k * .6, k * 2, k); g.strokeRect(x - k, y - k * .6, k * 2, k); [-1, 1].forEach(d => { g.fillRect(x + d * k - k * .35, y - k * 1.2, k * .7, k * 1.6); g.strokeRect(x + d * k - k * .35, y - k * 1.2, k * .7, k * 1.6); });
      g.fillStyle = ink || '#c0392b'; g.beginPath(); g.moveTo(x, y - k * 1.6); g.lineTo(x, y - k * .6); g.stroke(); g.beginPath(); g.moveTo(x, y - k * 1.6); g.lineTo(x + k * .6, y - k * 1.4); g.lineTo(x, y - k * 1.2); g.fill(); }
    else if (s.kind === 'ruins') { g.fillStyle = ink ? '#efe0bb' : '#b9b2a2'; [[-.8, 1], [-.2, .6], [.4, 1.2], [1, .4]].forEach(([dx, hh]) => { g.fillRect(x + dx * k - k * .18, y - hh * k + k * .4, k * .36, hh * k); g.strokeRect(x + dx * k - k * .18, y - hh * k + k * .4, k * .36, hh * k); }); g.beginPath(); g.moveTo(x - k * 1.1, y + k * .45); g.lineTo(x + k * 1.3, y + k * .45); g.stroke(); }
    else if (s.kind === 'camp') { tri(x - k * .3, y + k * .4, k * .8, k * 1.1, ink ? '#efe0bb' : '#d9a25b', false); g.fillStyle = ink || '#ff8a3d'; g.beginPath(); g.moveTo(x + k * .9, y + k * .4); g.quadraticCurveTo(x + k * .6, y, x + k * .95, y - k * .35); g.quadraticCurveTo(x + k * 1.25, y, x + k * 1.05, y + k * .4); g.fill(); }
    else if (s.kind === 'water') { g.strokeStyle = ink || '#bfe6ff'; g.lineWidth = 2.5; for (let i = 0; i < 3; i++) { const yy = y - k * .5 + i * k * .5, xx = x - k + (i % 2) * k * .3; g.beginPath(); g.moveTo(xx, yy); g.quadraticCurveTo(xx + k * .4, yy - k * .3, xx + k * .8, yy); g.quadraticCurveTo(xx + k * 1.2, yy + k * .3, xx + k * 1.6, yy); g.stroke(); } }
    g.restore(); }
  // The region's name, bowed along an arc across its widest part.
  const patCache = new Map();
  function pattern(g, kind, color) { const key = kind + color; if (patCache.has(key)) return g.createPattern(patCache.get(key), 'repeat'); const c = document.createElement('canvas'); c.width = c.height = 16; const q = c.getContext('2d'); q.strokeStyle = q.fillStyle = color; q.lineWidth = 2;
    if (kind === 'hatch' || kind === 'cross') { q.beginPath(); q.moveTo(0, 16); q.lineTo(16, 0); q.moveTo(-4, 4); q.lineTo(4, -4); q.moveTo(12, 20); q.lineTo(20, 12); if (kind === 'cross') { q.moveTo(0, 0); q.lineTo(16, 16); q.moveTo(-4, 12); q.lineTo(4, 20); q.moveTo(12, -4); q.lineTo(20, 4); } q.stroke(); }
    else if (kind === 'dots') { q.beginPath(); q.arc(4, 4, 2, 0, 7); q.arc(12, 12, 2, 0, 7); q.fill(); } else if (kind === 'waves') { q.beginPath(); q.moveTo(0, 8); q.quadraticCurveTo(4, 3, 8, 8); q.quadraticCurveTo(12, 13, 16, 8); q.stroke(); }
    patCache.set(key, c); return g.createPattern(c, 'repeat'); }
  function curvedLabel(g, r, W, H, style, font) { if (!r.name) return; const xs = r.pts.map(p => p[0] * W), ys = r.pts.map(p => p[1] * H), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    const cx = xs.reduce((a, b) => a + b, 0) / xs.length, cy = ys.reduce((a, b) => a + b, 0) / ys.length, span = Math.max(60, (x1 - x0) * .8), text = String(r.name).toUpperCase().slice(0, 28);
    const fs = Math.max(11, Math.min(26, span / Math.max(4, text.length) * 1.3, (y1 - y0) * .35)); g.save(); g.font = '600 ' + fs + 'px ' + font; g.textAlign = 'center'; g.textBaseline = 'middle';
    const sp = fs * (r.spacing == null ? .18 : r.spacing), arch = r.arch == null ? 1 : r.arch, total = g.measureText(text).width + text.length * sp, R = arch > 0 ? Math.max(total * .9, span) / arch : 1e6, ang = total / R; let a = -Math.PI / 2 - ang / 2;
    for (const ch of text) { const w = g.measureText(ch).width + sp; a += (w / 2) / R; const px = cx + R * Math.cos(a), py = cy + R + R * Math.sin(a) - fs * .2; g.save(); g.translate(px, py); g.rotate(a + Math.PI / 2);
      g.lineWidth = 4; g.strokeStyle = style === 'painted' ? 'rgba(10,20,30,.6)' : 'rgba(239,224,187,.9)'; g.strokeText(ch, 0, 0); g.fillStyle = style === 'painted' ? '#ffffff' : '#4a2f12'; g.fillText(ch, 0, 0); g.restore(); a += (w / 2) / R; }
    g.restore(); }
  function pinsRoutes(g, L, W, H, style) {
    (L.routes || []).forEach(r => { const pts = (r.pins || []).map(id => (L.pins || []).find(p => p.id === id)).filter(p => p && pinVisible(L, p)); if (pts.length < 2) return; g.save(); g.strokeStyle = r.color || '#ff6b5e'; g.lineWidth = 4; g.setLineDash([10, 8]); g.lineCap = 'round'; g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(p.x * W, p.y * H) : g.moveTo(p.x * W, p.y * H))); g.stroke(); g.restore(); });
    g.font = '700 14px Geist, sans-serif'; g.textAlign = 'center'; (L.pins || []).forEach((p, i) => { if (!pinVisible(L, p)) return; const x = p.x * W, y = p.y * H; g.fillStyle = p.color || (style === 'parchment' ? '#9c1f35' : '#ff3b30'); g.beginPath(); g.arc(x, y - 14, p.icon ? 11 : 9, 0, 7); g.fill(); g.beginPath(); g.moveTo(x - 7, y - 9); g.lineTo(x, y + 2); g.lineTo(x + 7, y - 9); g.fill(); g.fillStyle = '#fff'; if (p.icon && ICON_CH[p.icon]) { g.save(); g.font = '700 13px Geist, sans-serif'; g.textBaseline = 'middle'; g.fillText(ICON_CH[p.icon], x, y - 14); g.restore(); } else g.fillText(String(i + 1), x, y - 9);
      const label = String(p.name || 'Pin ' + (i + 1)).slice(0, 24), w = g.measureText(label).width + 10; g.fillStyle = 'rgba(0,0,0,.65)'; g.fillRect(x - w / 2, y + 5, w, 20); g.fillStyle = '#fff'; g.fillText(label, x, y + 20); }); }
  // A pin set to one era shows only while that era is on.
  const pinVisible = (L, p) => !p.era || !L.map || !L.map.era || p.era === L.map.era;
  function inPoly(x, y, pts) { let c = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const [xi, yi] = pts[i], [xj, yj] = pts[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; }

  // Card and wiki page for an entry.
  const E = (L, id) => (L.entries || []).find(e => e.id === id);
  const portraitOf = e => { if (!e) return null; const H = ctx.worldHub; if (e.portrait && H) { const l = H.links(e).find(x => x.ref === e.portrait); if (l && l.thumb) return l.thumb; } return e.design && e.design.sheet ? e.design.sheet : null; };
  const linksOf = (L, e) => { const names = new Set(); String(e.body || '').replace(/\[\[([^\]|]+)/g, (m, n) => names.add(n.trim().toLowerCase())); return (L.entries || []).filter(x => x !== e && names.has(String(x.name).toLowerCase())); };
  const backOf = (L, e) => { const re = new RegExp('\\[\\[' + String(e.name).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(\\]\\]|\\|)', 'i'); return (L.entries || []).filter(x => x !== e && re.test(x.body || '')); };
  function wikiPage(L, id, api) { const show = eid => { const e = E(L, eid); if (!e) return; const pic = portraitOf(e), made = ctx.worldHub ? ctx.worldHub.links(e).filter(l => !l.missing) : [];
      const body = h('div', { class: 'wm-wiki' }, h('div', { class: 'wm-wiki-head' }, pic ? h('img', { src: pic, alt: 'Portrait of ' + e.name }) : null, h('div', null, h('span', { class: 'hint' }, e.type), h('h3', null, e.name),
          h('dl', null, Object.entries(e.fields || {}).filter(([k, v]) => v && !/secret/i.test(k)).slice(0, 8).flatMap(([k, v]) => [h('dt', null, k.replace(/_/g, ' ')), h('dd', null, String(v))])))),
        h('div', { class: 'wm-wiki-body' }, String(e.body || 'Nothing written yet.').split(/\n{2,}/).map(par => h('p', null, ...par.split(/(\[\[[^\]]+\]\])/).map(bit => { const m = bit.match(/^\[\[([^\]|]+)(\|([^\]]*))?\]\]$/); if (!m) return bit; const t = (L.entries || []).find(x => String(x.name).toLowerCase() === m[1].trim().toLowerCase()); return t ? h('button', { type: 'button', class: 'sy-link', onclick: () => show(t.id) }, m[3] || m[1]) : (m[3] || m[1]); })))),
        made.length ? h('div', null, h('h4', null, 'Made from this world'), h('div', { class: 'wm-chips' }, made.map(l => h('button', { type: 'button', onclick: () => { ctx.closeModal(); l.open && l.open(); } }, l.name)))) : null,
        backOf(L, e).length ? h('div', null, h('h4', null, 'Mentioned in'), h('div', { class: 'wm-chips' }, backOf(L, e).map(x => h('button', { type: 'button', class: 'sy-link', onclick: () => show(x.id) }, x.name)))) : null,
        h('div', { class: 'btns' }, api ? h('button', { type: 'button', onclick: () => { ctx.closeModal(); api.go(e.id); } }, 'Edit this entry') : null, h('button', { type: 'button', class: 'primary', onclick: () => ctx.closeModal() }, 'Close')));
      ctx.modal(body, { label: 'Wiki: ' + e.name, wide: true }); }; show(id); }

  function view(api, L, o = {}) { const m = M(L), W = 1000, H = 640; let mode = 'explore', color = m.lastColor || SWATCHES[0], kind = 'mountain', draft = null, hover = null;
    const cv = h('canvas', { class: 'bb-cv wm-cv', width: W, height: H, tabindex: 0, 'aria-label': 'World map. Choose Explore to open a place, or a tool to paint regions, stamp terrain or drop pins. Every region and pin is also listed below.' });
    const card = h('div', { class: 'wm-card', hidden: true, role: 'dialog', 'aria-label': 'Map card' }), wrap = h('div', { class: 'wm-wrap' }, cv, card);
    const font = () => (ctx.genre && ctx.genre.suggest && ctx.genre.suggest() ? ctx.genre.suggest().font : '"Cinzel", Georgia, serif');
    const light = h('span', { class: 'wm-save', role: 'status', 'aria-live': 'polite', title: 'Every change to the map is kept as you go' }, h('i'), h('span', null, 'Saved'));
    const setLight = st => { light.dataset.state = st; light.lastChild.textContent = { dirty: 'Saving…', saving: 'Saving…', saved: 'Saved', error: 'Not saved: check the connection', toobig: 'Too big to save' }[st] || 'Saved'; };
    light._set = setLight; lights.add(light); setLight(ctx.saveState ? ctx.saveState.state : 'saved');
    const save = () => { setLight('saving'); api.save(); setTimeout(() => { if (light.dataset.state === 'saving' && !(ctx.saveState && /dirty|saving/.test(ctx.saveState.state))) setLight('saved'); }, 900); };
    const hid = k => !!(m.hide && m.hide[k]);
    function paint() { const g = cv.getContext('2d'); g.clearRect(0, 0, W, H); const bg = o.bgImg && o.bgImg(); if (hid('land')) { g.fillStyle = '#20242c'; g.fillRect(0, 0, W, H); } else if (bg) g.drawImage(bg, 0, 0, W, H); else ground(g, W, H, m.style);
      if (!hid('regions')) m.regions.forEach(r => region(g, r, W, H, m.style)); if (!hid('terrain')) m.stamps.forEach(s => stamp(g, s, W, H, m.style)); if (!hid('labels')) m.regions.forEach(r => curvedLabel(g, r, W, H, m.style, font()));
      if (!hid('pins')) pinsRoutes(g, L, W, H, m.style);
      if (draft && draft.length) { g.save(); g.strokeStyle = '#ffffff'; g.lineWidth = 2; g.setLineDash([6, 4]); g.beginPath(); draft.forEach((p, i) => (i ? g.lineTo(p[0] * W, p[1] * H) : g.moveTo(p[0] * W, p[1] * H))); if (hover) g.lineTo(hover[0] * W, hover[1] * H); g.stroke();
        g.setLineDash([]); g.fillStyle = color; draft.forEach((p, i) => { g.beginPath(); g.arc(p[0] * W, p[1] * H, i ? 4 : 7, 0, 7); g.fill(); g.stroke(); }); g.restore(); } }
    const at = e => { const r = cv.getBoundingClientRect(); return [clamp01((e.clientX - r.left) / r.width), clamp01((e.clientY - r.top) / r.height)]; };
    const hitPin = ([x, y]) => (L.pins || []).filter(p => pinVisible(L, p) && !hid('pins')).find(p => Math.hypot((p.x - x) * W, (p.y - y) * H - 14) < 14 || Math.hypot((p.x - x) * W, (p.y - y) * H) < 12);
    const hitRegion = ([x, y]) => m.regions.slice().reverse().find(r => inPoly(x, y, r.pts));
    const hitStamp = ([x, y]) => m.stamps.slice().reverse().find(s => Math.hypot((s.x - x) * W, (s.y - y) * H) < 22 * (s.s || 1));
    function finish() { if (!draft || draft.length < 3) { draft = null; paint(); return; } m.regions.push({ id: uid(), name: 'Region ' + (m.regions.length + 1), color, pts: draft.map(p => [+p[0].toFixed(4), +p[1].toFixed(4)]) }); draft = null; save(); api.draw(); }
    function openCard(pt, it) { const e = it.entry ? E(L, it.entry) : null, r = cv.getBoundingClientRect(), pic = portraitOf(e), sum = e ? plain(e.body).slice(0, 180) : '';
      const places = [['', 'Not linked'], ...(L.entries || []).filter(x => ['place', 'group', 'lore', 'event'].includes(x.type)).map(x => [x.id, x.name])];
      card.replaceChildren(h('button', { type: 'button', class: 'wm-x', 'aria-label': 'Close the card', onclick: () => { card.hidden = true; cv.focus(); } }, '×'),
        pic ? h('img', { src: pic, alt: '' }) : null, h('span', { class: 'hint' }, e ? e.type : it.kind), h('h4', null, e ? e.name : it.name || 'Unnamed'),
        sum ? h('p', null, sum + (plain(e.body).length > 180 ? '…' : '')) : h('p', { class: 'hint' }, e ? 'Nothing written yet.' : 'Link this to an entry to show its story here.'),
        e && linksOf(L, e).length ? h('div', { class: 'wm-chips' }, linksOf(L, e).slice(0, 6).map(x => h('button', { type: 'button', class: 'sy-link', onclick: () => wikiPage(L, x.id, api) }, x.name))) : null,
        !e ? h('label', { class: 'wr-f' }, 'Link to', h('select', { onchange: ev => { it.entry = ev.target.value || ''; save(); openCard(pt, it); paint(); } }, places.map(([v, n]) => h('option', { value: v, selected: v === (it.entry || '') }, n)))) : null,
        e ? h('div', { class: 'btns' }, h('button', { type: 'button', class: 'primary', onclick: () => wikiPage(L, e.id, api) }, 'Read more'), h('button', { type: 'button', onclick: () => api.go(e.id) }, 'Edit')) : null,
        it._p ? h('div', { class: 'wm-pinset' }, h('input', { 'aria-label': 'Pin name', value: it._p.name || '', maxlength: 24, onchange: ev => { it._p.name = ev.target.value.trim(); save(); paint(); } }),
          h('div', { class: 'wm-icons', role: 'radiogroup', 'aria-label': 'Pin icon' }, PIN_ICONS.map(([k, ch]) => h('button', { type: 'button', role: 'radio', 'aria-checked': String((it._p.icon || '') === k), 'aria-label': k || 'number', class: (it._p.icon || '') === k ? 'on' : '', onclick: () => { if (k) it._p.icon = k; else delete it._p.icon; save(); paint(); openCard(pt, it); } }, k ? ch : '#'))),
          h('label', { class: 'wm-pc' }, 'Colour', h('input', { type: 'color', value: it._p.color || '#9c1f35', onchange: ev => { it._p.color = ev.target.value; save(); paint(); } })),
          m.eras && m.eras.length ? h('label', { class: 'st-check' }, h('input', { type: 'checkbox', checked: !!it._p.era, onchange: ev => { if (ev.target.checked) it._p.era = m.era; else delete it._p.era; save(); } }), 'Only in this era') : null) : null);
      card.hidden = false; const cw = 260, x = Math.min(r.width - cw - 8, Math.max(8, pt[0] * r.width + 12)), y = Math.min(Math.max(8, r.height - 280), Math.max(8, pt[1] * r.height - 40));
      card.style.left = x + 'px'; card.style.top = y + 'px'; requestAnimationFrame(() => (card.querySelector('.primary') || card.querySelector('button')).focus()); }
    cv.addEventListener('click', e => { const pt = at(e); card.hidden = true;
      if (mode === 'explore') { const p = hitPin(pt); if (p) return openCard(pt, { ...p, kind: 'pin', _p: p, get entry() { return p.entry; }, set entry(v) { p.entry = v; } }); const r = hitRegion(pt); if (r) return openCard(pt, Object.assign(r, { kind: 'region' })); return; }
      if (mode === 'pin') return o.addPin && o.addPin(pt[0], pt[1]);
      if (mode === 'stamp') { if (m.stamps.length >= 200) return ctx.toast('A map holds 200 stamps.'); m.stamps.push({ id: uid(), kind, x: +pt[0].toFixed(4), y: +pt[1].toFixed(4), s: 1 }); save(); paint(); return; }
      if (mode === 'erase') { const s = hitStamp(pt); if (s) { m.stamps.splice(m.stamps.indexOf(s), 1); save(); paint(); return; } const r = hitRegion(pt); if (r) { m.regions.splice(m.regions.indexOf(r), 1); save(); api.draw(); } return; }
      if (mode === 'region') { if (!draft) draft = []; if (draft.length >= 3 && Math.hypot((draft[0][0] - pt[0]) * W, (draft[0][1] - pt[1]) * H) < 14) return finish(); if (draft.length >= 80) return finish(); draft.push(pt); paint(); } });
    cv.addEventListener('dblclick', () => { if (mode === 'region') finish(); });
    cv.addEventListener('pointermove', e => { if (mode === 'region' && draft) { hover = at(e); paint(); } else if (mode === 'explore') { const pt = at(e); cv.style.cursor = hitPin(pt) || hitRegion(pt) ? 'pointer' : 'default'; } });
    cv.addEventListener('keydown', e => { if (e.key === 'Escape') { if (draft) { draft = null; paint(); } card.hidden = true; } if (e.key === 'Enter' && draft) { e.preventDefault(); finish(); } });
    card.addEventListener('keydown', e => { if (e.key === 'Escape') { card.hidden = true; cv.focus(); } });

    const toolRow = h('div', { class: 'wm-tools' }); function tools() {
      toolRow.replaceChildren(h('div', { class: 'sd-views', role: 'radiogroup', 'aria-label': 'Map tool' }, MODES.map(([k, n]) => h('button', { type: 'button', role: 'radio', 'aria-checked': String(mode === k), class: mode === k ? 'on' : '', onclick: () => { mode = k; draft = null; card.hidden = true; tools(); paint(); cv.style.cursor = k === 'explore' ? 'default' : 'crosshair'; } }, n))),
        mode === 'region' ? h('div', { class: 'wm-sw', role: 'radiogroup', 'aria-label': 'Fill colour' }, SWATCHES.map(c => h('button', { type: 'button', role: 'radio', 'aria-checked': String(color === c), 'aria-label': 'Colour ' + c, style: 'background:' + c, onclick: () => { color = m.lastColor = c; tools(); paint(); } })),
          h('input', { type: 'color', 'aria-label': 'Any colour', value: color, oninput: ev => { color = m.lastColor = ev.target.value; } }), h('span', { class: 'hint' }, 'Click around the land; click the first dot, press Enter or double-click to finish.'), draft ? h('button', { type: 'button', onclick: finish }, 'Finish region') : null) : null,
        mode === 'stamp' ? h('div', { class: 'wm-sw', role: 'radiogroup', 'aria-label': 'Terrain stamp' }, STAMPS.map(([k, n]) => h('button', { type: 'button', role: 'radio', 'aria-checked': String(kind === k), class: 'wm-stamp' + (kind === k ? ' on' : ''), onclick: () => { kind = k; tools(); } }, n))) : null,
        mode === 'explore' ? h('span', { class: 'hint' }, 'Click a region or pin to see its story.') : null, mode === 'erase' ? h('span', { class: 'hint' }, 'Click a stamp or region to remove it. Undo brings it back.') : null,
        h('span', { class: 'st-spacer' }), light, ctx.terrain ? h('button', { type: 'button', class: 'wm-3d', title: 'See the map as 3D land and take a journey along a route', onclick: () => ctx.terrain.open(api) }, '⛰ 3D land') : null,
        h('div', { class: 'wm-layers', role: 'group', 'aria-label': 'Map layers' }, LAYERS.map(([k, n]) => h('button', { type: 'button', class: 'wm-eye' + (hid(k) ? '' : ' on'), 'aria-pressed': String(!hid(k)), title: (hid(k) ? 'Show ' : 'Hide ') + n.toLowerCase(), onclick: () => { m.hide = m.hide || {}; m.hide[k] = !m.hide[k]; if (!m.hide[k]) delete m.hide[k]; save(); tools(); paint(); } }, h('span', { class: 'wm-eyei', 'aria-hidden': 'true' }), n))),
        h('label', { class: 'wr-f wm-style' }, 'Look', h('select', { onchange: ev => { m.style = ev.target.value; save(); paint(); } }, [['parchment', 'Parchment'], ['painted', 'Painted']].map(([v, n]) => h('option', { value: v, selected: m.style === v }, n))))); }
    tools();
    // Eras: the same map at different times. Each era keeps its own regions, terrain and picture; pins can belong to one era.
    // Dragging the time slider swaps them in. An era's year is a plain number so the world calendar can place it.
    const keepEra = () => { const cur = (m.eras || []).find(x => x.id === m.era); if (cur) { cur.regions = m.regions; cur.stamps = m.stamps; cur.img = L._mapImg || ''; } };
    function goEra(id) { if (id === m.era) return; keepEra(); const nx = m.eras.find(x => x.id === id); if (!nx) return; m.era = id; m.regions = nx.regions || []; m.stamps = nx.stamps || []; if (nx.img) L._mapImg = nx.img; else delete L._mapImg; save(); api.draw(); }
    function addEra() { m.eras = Array.isArray(m.eras) ? m.eras : []; if (m.eras.length >= 12) return ctx.toast('A map holds 12 eras.');
      if (!m.eras.length) { const first = { id: uid(), name: 'Now', year: 0, regions: m.regions, stamps: m.stamps, img: L._mapImg || '' }; m.eras.push(first); m.era = first.id; }
      keepEra(); const last = m.eras.slice().sort((a, b) => a.year - b.year).pop(), nx = { id: uid(), name: 'Era ' + (m.eras.length + 1), year: (last ? last.year : 0) + 100, regions: JSON.parse(JSON.stringify(m.regions)).map(r => ({ ...r, id: uid() })), stamps: JSON.parse(JSON.stringify(m.stamps)), img: L._mapImg || '' };
      m.eras.push(nx); m.era = nx.id; m.regions = nx.regions; m.stamps = nx.stamps; save(); api.draw(); ctx.toast('A new era starts as a copy of the last one. Repaint what changed, and the slider moves between them.'); }
    const eras = (m.eras || []).slice().sort((a, b) => a.year - b.year), ei = Math.max(0, eras.findIndex(x => x.id === m.era)), cal = ctx.calendar && ctx.calendar.label;
    const eraBar = h('div', { class: 'wm-eras' }, h('b', null, 'Eras'),
      eras.length > 1 ? h('div', { class: 'wm-eraslide' }, h('input', { type: 'range', min: 0, max: eras.length - 1, step: 1, value: ei, 'aria-label': 'Era', 'aria-valuetext': eras[ei].name, oninput: ev => goEra(eras[+ev.target.value].id) }),
        h('div', { class: 'wm-eraticks' }, eras.map((x, i) => h('button', { type: 'button', class: i === ei ? 'on' : '', onclick: () => goEra(x.id) }, x.name, h('small', null, cal ? cal(x.year) : 'Year ' + x.year))))) : h('span', { class: 'hint' }, 'Show your world at different times: before the war, after the flood, a thousand years on.'),
      eras.length ? h('span', { class: 'wm-eraedit' }, h('input', { 'aria-label': 'Era name', value: eras[ei].name, maxlength: 24, onchange: ev => { eras[ei].name = ev.target.value.trim() || eras[ei].name; save(); api.draw(); } }), h('input', { type: 'number', 'aria-label': 'Era year', value: eras[ei].year, onchange: ev => { eras[ei].year = Math.round(+ev.target.value || 0); save(); api.draw(); } })) : null,
      h('button', { type: 'button', onclick: addEra }, eras.length ? '+ Era' : 'Add eras'),
      eras.length > 1 ? h('button', { type: 'button', onclick: () => { if (m.eras.length < 2) return; const cur = eras[ei]; m.eras.splice(m.eras.indexOf(cur), 1); const nx = m.eras[0]; m.era = null; m.regions = []; m.stamps = []; goEra(nx.id); } }, 'Remove era') : null);
    const list = m.regions.length ? h('div', null, h('h4', null, 'Regions'), h('ul', { class: 'bb-rows' }, m.regions.map(r => h('li', null, h('input', { type: 'color', value: r.color || SWATCHES[0], 'aria-label': 'Region colour', onchange: ev => { r.color = ev.target.value; save(); paint(); } }),
      h('input', { 'aria-label': 'Region name', value: r.name || '', maxlength: 28, onchange: ev => { r.name = ev.target.value.trim(); save(); paint(); } }),
      h('select', { 'aria-label': 'Linked entry', onchange: ev => { r.entry = ev.target.value || ''; save(); } }, [['', 'Not linked'], ...(L.entries || []).filter(x => x.type !== 'chapter').map(x => [x.id, x.name])].map(([v, n]) => h('option', { value: v, selected: v === (r.entry || '') }, n))),
      h('select', { 'aria-label': 'Fill pattern', onchange: ev => { r.pat = ev.target.value; save(); paint(); } }, PATTERNS.map(([v, n]) => h('option', { value: v, selected: (r.pat || 'solid') === v }, n))),
      h('label', { class: 'wm-op', title: 'How see-through the fill is' }, 'Fill', h('input', { type: 'range', min: .1, max: 1, step: .05, value: r.op == null ? 1 : r.op, 'aria-label': 'Fill opacity', oninput: ev => { r.op = +ev.target.value; paint(); }, onchange: save })),
      h('select', { 'aria-label': 'Label shape', onchange: ev => { const [a2, s2] = ev.target.value.split(':').map(Number); r.arch = a2; r.spacing = s2; save(); paint(); } }, [['1:0.18', 'Arched label'], ['2:0.18', 'Deep arch'], ['0:0.18', 'Straight label'], ['1:0.6', 'Arched, spaced out'], ['0:0.6', 'Straight, spaced out']].map(([v, n]) => h('option', { value: v, selected: v === (r.arch == null ? 1 : r.arch) + ':' + (r.spacing == null ? 0.18 : r.spacing) }, n))),
      r.entry && E(L, r.entry) ? h('button', { type: 'button', onclick: () => wikiPage(L, r.entry, api) }, 'Read more') : null,
      h('button', { type: 'button', onclick: () => { m.regions.splice(m.regions.indexOf(r), 1); save(); api.draw(); } }, 'Remove'))))) : null;
    setTimeout(paint, 0);
    return { el: h('div', { class: 'wm' }, toolRow, wrap, eraBar), list, paint }; }

  // A still picture of the whole map (every layer shown), for the Atlas page.
  async function snapshot(W = 1200, H = 768) { const L = ctx.project && ctx.project.lore; if (!L || !L.map) return null; const m = M(L); if (!m.regions.length && !m.stamps.length && !L._mapImg && !(L.pins || []).length) return null;
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d'), f = ctx.genre && ctx.genre.suggest && ctx.genre.suggest() ? ctx.genre.suggest().font : '"Cinzel", Georgia, serif';
    const bg = L._mapImg ? await new Promise(res => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = L._mapImg; }) : null;
    if (bg) g.drawImage(bg, 0, 0, W, H); else ground(g, W, H, m.style); m.regions.forEach(r => region(g, r, W, H, m.style)); m.stamps.forEach(s => stamp(g, s, W, H, m.style)); m.regions.forEach(r => curvedLabel(g, r, W, H, m.style, f)); pinsRoutes(g, L, W, H, m.style); return cv; }
  ctx.worldMap = { snapshot, LAYERS, PIN_ICONS, PATTERNS, view, wiki: (id, api) => { const L = ctx.project && ctx.project.lore; if (L) wikiPage(L, id, api); }, draw: { ground, region, stamp, curvedLabel, pinsRoutes }, SWATCHES, STAMPS };
}
