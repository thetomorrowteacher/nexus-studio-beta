// Nexus Studio — the shared library: one registry of everything in the project that another studio can reuse, the asset
// tray that shows it, and the "Send to" menu every studio's tool bar opens. Items are live views of project data
// (an Art frame, a Design page, the song…), not copies, so the saved project does not grow. Uploads are kept in this
// browser's 'nexus-media' store.
//
//   ctx.library.provide('art', () => [{ id: 'art:frame:0', kind: 'image', name: 'Frame 1', main: true, thumb, get }])
//       kind: 'image' | 'audio' | 'video' | 'text' | 'palette'.  thumb: data/blob URL, canvas, or a function giving one.
//       get() → (a promise of) { canvas } | { url } | { blob } for pictures, { blob } | { url } for sound and video,
//       { text } for words, { colors: ['#rrggbb', …] } for a palette. `main: true` marks the thing being worked on.
//   ctx.library.accept('design', { kinds: ['image', 'palette'], label: 'Design page', take(item, { at }) { … } })
//       take may be async; return false (or { ok: false, note }) when nothing was added. Helpers for take():
//       ctx.library.toCanvas(item), .toBlob(item), .toDataURL(item, maxSide), .toText(item)
import { h } from './ui.js';
import { popMenu, studioName, curStudio } from './commands.js';

const KINDS = [['', 'Everything'], ['image', 'Pictures'], ['audio', 'Sound'], ['video', 'Video'], ['text', 'Words'], ['palette', 'Palettes']];

export function initLibrary(ctx) {
  const { bus } = ctx;
  const providers = {}, acceptors = {}; let uploads = [], tray = null, filter = '', open = false, minStars = 0, tagPick = '', query = '';

  /* ---------- uploads (browser store, shared by every project on this device) ---------- */
  const idb = () => new Promise((res, rej) => { const r = indexedDB.open('nexus-media', 1); r.onupgradeneeded = () => r.result.createObjectStore('f'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  const put = async (k, v) => { try { const d = await idb(); await new Promise((res, rej) => { const tx = d.transaction('f', 'readwrite'); tx.objectStore('f').put(v, k); tx.oncomplete = res; tx.onerror = () => rej(tx.error); }); return true; } catch (e) { return false; } };
  const get = async k => { try { const d = await idb(); return await new Promise(res => { const q = d.transaction('f').objectStore('f').get(k); q.onsuccess = () => res(q.result ?? null); q.onerror = () => res(null); }); } catch (e) { return null; } };
  const del = async k => { try { const d = await idb(); d.transaction('f', 'readwrite').objectStore('f').delete(k); } catch (e) { /* fine */ } };
  ctx.mediaStore = { put, get, del };
  const mem = new Map();                                                 // blobs for this visit, in case the store is unavailable
  get('lib:index').then(l => { if (Array.isArray(l)) { uploads = l.filter(u => u && u.id && u.kind); changed(); } });
  const blobOf = async u => mem.get(u.id) || await get('lib:' + u.id);
  const uploadItem = u => ({ id: 'up:' + u.id, kind: u.kind, name: u.name, from: 'upload', thumb: u.thumb || null, removable: true,
    get: async () => { const b = await blobOf(u); if (!b) throw new Error('That upload is no longer stored in this browser.'); return { blob: b }; } });
  async function thumbOf(blob) { try { const bm = await createImageBitmap(blob), k = Math.min(1, 96 / Math.max(bm.width, bm.height)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(bm.width * k)); c.height = Math.max(1, Math.round(bm.height * k)); c.getContext('2d').drawImage(bm, 0, 0, c.width, c.height); return c.toDataURL('image/webp', .8); } catch (e) { return null; } }

  /* ---------- registry ---------- */
  const safe = (fn, d) => { try { return fn(); } catch (e) { return d; } };
  function list(o = {}) {
    const out = [];
    for (const [id, fn] of Object.entries(providers)) for (const it of safe(fn, []) || []) { if (it && it.id && it.kind) out.push({ from: id, ...it, from: it.from || id }); }
    uploads.forEach(u => out.push(uploadItem(u)));
    return o.kind ? out.filter(i => i.kind === o.kind) : out;
  }
  const find = id => list().find(i => i.id === id) || null;
  const targets = item => !item ? [] : Object.entries(acceptors).filter(([id, a]) => a.kinds.includes(item.kind) && id !== item.from && !(a.when && !safe(() => a.when(item), true))).map(([id, a]) => ({ studio: id, label: a.label || studioName(id) }));
  async function send(itemId, studio, opt = {}) {
    const item = typeof itemId === 'string' ? find(itemId) : itemId, a = acceptors[studio];
    if (!item || !a || !a.kinds.includes(item.kind)) { ctx.toast('That cannot go there.'); return { ok: false }; }
    try { const r = await a.take(item, opt); if (r === false || (r && r.ok === false)) { if (r && r.note) ctx.toast(r.note); return { ok: false }; }
      const here = curStudio(ctx) === studio;
      ctx.toast((r && r.note) || ('“' + item.name + '” added to ' + (a.label || studioName(studio)) + '.'), here || opt.quiet ? {} : { action: { label: 'Open', fn: () => ctx.goStudio(studio) } });
      bus.emit('changed'); return { ok: true, ...(r && typeof r === 'object' ? r : {}) }; }
    catch (e) { ctx.toast('Could not send that: ' + (e && e.message || e), { err: true }); return { ok: false }; }
  }
  async function add({ kind, name, blob }) {
    if (!blob || !['image', 'audio', 'video'].includes(kind)) return null;
    const u = { id: ctx.uid(), kind, name: String(name || 'Upload').slice(0, 40), thumb: kind === 'image' ? await thumbOf(blob) : null };
    mem.set(u.id, blob); await put('lib:' + u.id, blob); uploads.unshift(u); uploads = uploads.slice(0, 60); await put('lib:index', uploads); changed(); return 'up:' + u.id;
  }
  function removeUpload(id) { id = id.replace(/^up:/, ''); uploads = uploads.filter(u => u.id !== id); mem.delete(id); del('lib:' + id); put('lib:index', uploads); changed(); }

  /* ---------- payload helpers ---------- */
  const loadImg = url => new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => rej(new Error('That picture could not be opened.')); im.src = url; });
  async function toCanvas(item) {
    const p = await item.get(); if (p.canvas) return p.canvas;
    const url = p.url || (p.blob && URL.createObjectURL(p.blob)); if (!url) throw new Error('This item has no picture.');
    try { const im = await loadImg(url), c = document.createElement('canvas'); c.width = im.naturalWidth || im.width; c.height = im.naturalHeight || im.height; c.getContext('2d').drawImage(im, 0, 0); return c; } finally { if (p.blob && !p.url) URL.revokeObjectURL(url); }
  }
  async function toBlob(item) { const p = await item.get(); if (p.blob) return p.blob; if (p.canvas) return await new Promise(res => p.canvas.toBlob(res, 'image/png')); if (p.url) return await (await fetch(p.url)).blob(); if (p.text != null) return new Blob([p.text], { type: 'text/plain' }); throw new Error('Nothing to read.'); }
  async function toDataURL(item, max = 1600) { const c = await toCanvas(item), k = Math.min(1, max / Math.max(c.width, c.height)); if (k === 1) return c.toDataURL('image/png'); const d = document.createElement('canvas'); d.width = Math.round(c.width * k); d.height = Math.round(c.height * k); d.getContext('2d').drawImage(c, 0, 0, d.width, d.height); return d.toDataURL('image/png'); }
  async function toText(item) { const p = await item.get(); return String(p.text ?? ''); }

  /* ---------- "Send to" menu ---------- */
  function sendMenu(anchor, studio, itemId) {
    let items = itemId ? [find(itemId)].filter(Boolean) : list().filter(i => i.from === studio && i.main); if (!items.length) items = list().filter(i => i.from === studio).slice(0, 1);
    const rows = []; items.slice(0, 4).forEach(it => { const t = targets(it); if (!t.length) return; if (items.length > 1) rows.push({ head: it.name }); t.forEach(x => rows.push({ label: x.label, hint: items.length > 1 ? '' : it.name, run: () => send(it, x.studio) })); });
    if (!rows.length) rows.push({ label: 'Nothing here to send yet', disabled: true });
    rows.push('-', { label: 'Open the asset tray', hint: 'Shift+A', run: () => toggleTray(true) });
    return popMenu(anchor, rows);
  }

  /* ---------- tray ---------- */
  function thumbNode(it) {
    let t = it.thumb; if (typeof t === 'function') t = safe(t, null);
    if (t && t.then) { const im = h('img', { alt: '', draggable: 'false' }); t.then(u => { if (typeof u === 'string') im.src = u; else if (u && u.toDataURL) im.src = u.toDataURL(); }).catch(() => {}); return im; }
    if (t && t.nodeType) { if (t.tagName === 'CANVAS') { const c = h('canvas', { width: 96, height: 64 }), k = Math.min(96 / (t.width || 1), 64 / (t.height || 1)); try { c.getContext('2d').drawImage(t, (96 - t.width * k) / 2, (64 - t.height * k) / 2, t.width * k, t.height * k); } catch (e) { /* empty */ } return c; } return t; }
    if (typeof t === 'string' && t) return h('img', { src: t, alt: '', draggable: 'false' });
    if (it.kind === 'palette') { const c = safe(() => it.colors || [], []); return h('span', { class: 'tr-pal' }, c.slice(0, 5).map(x => h('i', { style: 'background:' + (/^#[0-9a-f]{3,8}$/i.test(x) ? x : '#888') }))); }
    return h('span', { class: 'tr-kind', 'data-kind': it.kind }, { audio: 'Sound', video: 'Video', text: 'Words', image: 'Picture', palette: 'Palette' }[it.kind] || it.kind);
  }
  function drawTray() {
    if (!tray || !open) return; const all = list(), tagSet = [...new Set(all.flatMap(i => tagsOf(i.id)))].sort(); if (tagPick && !tagSet.includes(tagPick)) tagPick = '';
    const items = all.filter(i => (!filter || i.kind === filter) && (!minStars || starsOf(i.id) >= minStars) && (!tagPick || tagsOf(i.id).includes(tagPick)) && (!query || (i.name || '').toLowerCase().includes(query) || tagsOf(i.id).some(t => t.includes(query))));
    // Lightroom-style culling: 1–5 stars and keywords on anything in the tray. Number keys rate the focused item; 0 clears.
    const stars = it => { const n = starsOf(it.id); return h('span', { class: 'tr-stars', role: 'group', 'aria-label': 'Rating for ' + it.name }, [1, 2, 3, 4, 5].map(k => h('button', { type: 'button', class: k <= n ? 'on' : '', 'aria-pressed': String(k <= n), 'aria-label': k + ' star' + (k > 1 ? 's' : ''), title: k === n ? 'Clear the rating' : 'Rate ' + k + ' of 5 (or press ' + k + ')', onclick: () => setStars(it.id, k === n ? 0 : k) }, '★'))); };
    const tagRow = it => { const t = tagsOf(it.id), add = h('button', { type: 'button', class: 'tr-tag-add', 'aria-label': 'Add a keyword to ' + it.name, title: 'Add a keyword', onclick: e => { const inp = h('input', { class: 'tr-tag-in', 'aria-label': 'New keyword for ' + it.name, maxlength: 24, placeholder: 'keyword', onkeydown: ev => { ev.stopPropagation(); if (ev.key === 'Enter') { const w = inp.value.trim(); inp.blur(); if (w) setTags(it.id, [...t, w]); else drawTray(); } else if (ev.key === 'Escape') { inp.blur(); drawTray(); } }, onblur: () => setTimeout(() => { if (inp.isConnected) drawTray(); }, 150) }); e.currentTarget.replaceWith(inp); inp.focus(); } }, '+ tag');
      return h('span', { class: 'tr-tags' }, ...t.map(w => h('button', { type: 'button', class: 'tr-tag', 'aria-label': 'Remove keyword ' + w + ' from ' + it.name, title: 'Remove this keyword', onclick: () => setTags(it.id, t.filter(x => x !== w)) }, '#' + w)), add); };
    const file = h('input', { type: 'file', accept: 'image/*,audio/*,video/*', multiple: true, hidden: true, onchange: async e => { for (const f of e.target.files) { const kind = f.type.startsWith('image/') ? 'image' : f.type.startsWith('audio/') ? 'audio' : f.type.startsWith('video/') ? 'video' : null; if (kind) await add({ kind, name: f.name.replace(/\.[^.]+$/, ''), blob: f }); else ctx.toast(f.name + ' is not a picture, sound or video file.'); } e.target.value = ''; } });
    const ae = document.activeElement, keep = ae && tray.contains(ae) && ae.classList.contains('tr-pick') ? ae.closest('.tr-item')?.dataset.id : null;
    tray.replaceChildren(
      h('div', { class: 'tr-head nx-head' }, h('b', null, 'Asset tray'), h('span', { class: 'tr-filter', role: 'group', 'aria-label': 'Show' }, KINDS.map(([k, l]) => h('button', { class: 'chip' + (filter === k ? ' on' : ''), 'aria-pressed': String(filter === k), onclick: () => { filter = k; drawTray(); } }, l))),
        h('input', { type: 'search', class: 'tr-search', placeholder: 'Find by name or #tag', 'aria-label': 'Find in the tray by name or keyword', value: query, oninput: e => { query = e.target.value.trim().toLowerCase().replace(/^#/, ''); const at = e.target.selectionStart; drawTray(); const n = tray.querySelector('.tr-search'); if (n) { n.focus(); n.setSelectionRange(at, at); } } }),
        h('select', { class: 'tr-sel', 'aria-label': 'Show by rating', onchange: e => { minStars = +e.target.value; drawTray(); } }, [[0, 'Any rating'], [1, '★ 1 and up'], [2, '★ 2 and up'], [3, '★ 3 and up'], [4, '★ 4 and up'], [5, '★ 5 only']].map(([v, l]) => h('option', { value: v, selected: minStars === v }, l))),
        tagSet.length ? h('select', { class: 'tr-sel', 'aria-label': 'Show one keyword', onchange: e => { tagPick = e.target.value; drawTray(); } }, h('option', { value: '' }, 'Any keyword'), tagSet.map(w => h('option', { value: w, selected: tagPick === w }, '#' + w))) : null,
        h('span', { class: 'nx-readout' }, h('b', null, 'ITEMS'), h('span', null, String(items.length))), file, h('button', { onclick: () => file.click(), title: 'Add a picture, sound or video from this device' }, 'Upload'), h('button', { class: 'tr-x', 'aria-label': 'Close the asset tray', title: 'Close (Shift+A)', onclick: () => toggleTray(false) }, 'Close')),
      h('div', { class: 'tr-list', role: 'list' }, items.length ? items.map(it => h('div', { class: 'tr-item', role: 'listitem', draggable: 'true', title: it.name + ' · from ' + (it.from === 'upload' ? 'your uploads' : studioName(it.from)) + '. Drag onto a studio, or click for Send to.',
        ondragstart: e => { e.dataTransfer.setData('text/nexus-lib', it.id); e.dataTransfer.setData('text/plain', it.name); e.dataTransfer.effectAllowed = 'copy'; },
        onkeydown: e => { if (/^[0-5]$/.test(e.key) && !e.ctrlKey && !e.metaKey && !e.altKey && e.target.tagName !== 'INPUT') { e.preventDefault(); e.stopPropagation(); setStars(it.id, +e.key); } }, 'data-id': it.id },
        h('button', { class: 'tr-pick', 'aria-label': it.name + ', from ' + (it.from === 'upload' ? 'uploads' : studioName(it.from)) + '. Send to…', onclick: e => { const t = targets(it), rows = t.map(x => ({ label: 'Send to ' + x.label, run: () => send(it, x.studio) })); if (!rows.length) rows.push({ label: 'No studio can take this yet', disabled: true }); if (it.removable) rows.push('-', { label: 'Remove this upload', run: () => removeUpload(it.id) }); popMenu(e.currentTarget, rows); } }, thumbNode(it), h('span', { class: 'tr-name' }, it.name), h('small', null, it.from === 'upload' ? 'Upload' : studioName(it.from))), stars(it), tagRow(it)))
        : h('p', { class: 'tr-empty nx-empty' }, filter || minStars || tagPick || query ? 'Nothing matches. Try another rating, keyword or kind.' : 'Nothing to reuse yet. Draw in Art, lay out a Design page, make a beat or upload a file, and it will show up here for every studio.')));
    if (keep) { const b = [...tray.querySelectorAll('.tr-item')].find(x => x.dataset.id === keep); b && b.querySelector('.tr-pick')?.focus({ preventScroll: true }); }
  }
  function toggleTray(on) {
    if (!tray) { tray = document.getElementById('nx-tray') || document.body.appendChild(h('div', { id: 'nx-tray', hidden: true })); tray.classList.add('nx-dock'); tray.setAttribute('role', 'region'); tray.setAttribute('aria-label', 'Asset tray'); }
    open = on == null ? !open : !!on; tray.hidden = !open; document.body.classList.toggle('tray-open', open); if (open) drawTray(); bus.emit('tray', open); return open;
  }
  let pend = 0; const changed = () => { bus.emit('library'); if (!open || pend) return; pend = setTimeout(() => { pend = 0; drawTray(); }, 250); };
  bus.on('changed', () => { if (open && !pend) pend = setTimeout(() => { pend = 0; if (!document.body.classList.contains('is-drawing') && !tray.contains(document.activeElement)) drawTray(); }, 900); });
  bus.on('project-loaded', changed); bus.on('studio', () => open && drawTray());

  /* dropping a tray item onto any studio sends it there */
  const zoneOf = t => { const el = t && t.closest && t.closest('.studio,#board,#viewport'); if (!el) return null; return el.id === 'viewport' ? 'world' : el.id === 'chars' || el.id === 'characters' || el.id === 'character' ? 'chars' : el.id; };
  const isLib = e => [...(e.dataTransfer?.types || [])].includes('text/nexus-lib');
  document.addEventListener('dragover', e => { if (isLib(e) && zoneOf(e.target)) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; } }, true);
  document.addEventListener('drop', e => { if (!isLib(e)) return; const z = zoneOf(e.target); if (!z) return; e.preventDefault(); e.stopPropagation(); const id = e.dataTransfer.getData('text/nexus-lib'), a = acceptors[z] ? z : curStudio(ctx); send(id, a, { at: [e.clientX, e.clientY], target: e.target }); }, true);

  const tagStore = () => { const d = ctx.plus && ctx.plus.data; if (!d) return {}; if (!d.libTags || typeof d.libTags !== 'object') d.libTags = {}; return d.libTags; };
  const setTags = (id, tags) => { if (!find(id) || !Array.isArray(tags)) return { ok: false }; const t = [...new Set(tags.map(x => String(x == null ? '' : x).slice(0, 24).trim().toLowerCase()).filter(Boolean))].slice(0, 8); const st = tagStore(); if (t.length) st[id] = t; else delete st[id]; bus.emit('changed'); changed(); return { ok: true, tags: t }; };
  const tagsOf = id => (tagStore()[id] || []).slice();
  const rateStore = () => { const d = ctx.plus && ctx.plus.data; if (!d) return {}; if (!d.libRate || typeof d.libRate !== 'object') d.libRate = {}; return d.libRate; };
  const starsOf = id => { const n = rateStore()[id]; return Number.isInteger(n) && n > 0 && n <= 5 ? n : 0; };
  const setStars = (id, n) => { if (!find(id)) return { ok: false }; n = Math.max(0, Math.min(5, Math.round(+n) || 0)); const st = rateStore(); if (n) st[id] = n; else delete st[id]; bus.emit('changed'); if (open) drawTray(); return { ok: true, stars: n }; };
  ctx.library = { setTags, tagsOf, setStars, starsOf, list, find, targets, send, add, removeUpload, toCanvas, toBlob, toDataURL, toText, sendMenu, toggleTray, isOpen: () => open,
    provide(id, fn) { providers[id] = fn; changed(); }, accept(id, a) { if (a && Array.isArray(a.kinds) && typeof a.take === 'function') acceptors[id] = a; } };

  if (!document.getElementById('nx-lib-style')) document.head.append(h('style', { id: 'nx-lib-style', textContent: CSS }));
}

const CSS = `
:where(#nx-tray){position:fixed;left:0;right:0;bottom:0;z-index:95;background:var(--s1,#101322);color:var(--tx,#e6ebff);border-top:1px solid var(--line2,#33406a);box-shadow:0 -8px 24px rgba(2,4,16,.5);display:flex;flex-direction:column;max-height:46vh}
:where(#nx-tray[hidden]){display:none}
:where(#nx-tray .tr-head){display:flex;align-items:center;gap:10px;padding:7px 12px;border-bottom:1px solid var(--line,#222a45);flex-wrap:wrap}
:where(#nx-tray .tr-head b){font:600 11px/1 ui-monospace,monospace;letter-spacing:.08em;text-transform:uppercase}
:where(#nx-tray .tr-filter){display:flex;gap:4px;flex:1 1 auto;flex-wrap:wrap}
:where(#nx-tray .tr-filter .chip){font-size:12px;padding:4px 10px;border-radius:99px;border:1px solid var(--line2,#33406a);background:none;color:inherit;cursor:pointer}
:where(#nx-tray .tr-filter .chip.on){background:var(--ac-soft,rgba(0,212,255,.14));border-color:var(--ac,#00d4ff)}
:where(#nx-tray .nx-readout){font:11px ui-monospace,monospace;color:var(--dim,#a3add0)}:where(#nx-tray .nx-readout b){font:inherit;color:var(--mute,#7f88a8);margin-right:5px}
:where(#nx-tray .tr-list){display:flex;gap:8px;padding:10px 12px;overflow-x:auto;overflow-y:hidden;align-items:stretch;min-height:112px}
:where(#nx-tray .tr-item){flex:0 0 112px}
:where(#nx-tray .tr-pick){width:112px;height:100%;display:flex;flex-direction:column;gap:3px;align-items:stretch;text-align:left;background:var(--s2,#151a2c);border:1px solid var(--line,#222a45);border-radius:8px;padding:5px;color:inherit;cursor:grab;font:inherit}
:where(#nx-tray .tr-pick:hover,#nx-tray .tr-pick:focus-visible){border-color:var(--ac,#00d4ff)}
:where(#nx-tray .tr-pick img,#nx-tray .tr-pick canvas,#nx-tray .tr-kind,#nx-tray .tr-pal){width:100%;height:64px;object-fit:contain;border-radius:5px;background:repeating-conic-gradient(#232a45 0 25%,#1a2036 0 50%) 0 0/12px 12px;display:flex}
:where(#nx-tray .tr-kind){align-items:center;justify-content:center;font:600 10px ui-monospace,monospace;letter-spacing:.08em;text-transform:uppercase;color:var(--dim,#a3add0);background:var(--s3,#1c2238)}
:where(#nx-tray .tr-pal i){flex:1}
:where(#nx-tray .tr-name){font-size:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}:where(#nx-tray small){font-size:10px;color:var(--mute,#7f88a8)}
:where(#nx-tray .tr-empty){margin:auto;color:var(--dim,#a3add0);font-size:13px;max-width:520px;text-align:center}
@media (max-width:700px){:where(#nx-tray .tr-item){flex-basis:96px}:where(#nx-tray .tr-pick){width:96px}}
`;
