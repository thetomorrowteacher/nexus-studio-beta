// Nexus Studio — how the workspace behaves for this student (Workstream A, round 4):
//   1. Shortcut profiles: Nexus, Blender-style, Adobe-style, Apple gestures. A profile adds its keys on top of the shared
//      registry (ctx.tools / ctx.commands) by translating the key press, so every studio follows without being edited.
//   2. Pinned references: ctx.workspace.pin(picture | canvas | video | text | library item) floats above every studio.
//   3. Zero-UI: side lists, inspectors and the tool rail step aside; controls for what you touch appear next to it.
//   4. Mastery dial 1 to 5 per studio: anything tagged data-mastery="n" shows from level n up.
// Everything here goes through ctx hooks and the DOM other files already build; every call out is guarded.
import { icon, addIcons } from './chrome.js';

const el = (tag, a, ...kids) => { const n = document.createElement(tag); for (const [k, v] of Object.entries(a || {})) { if (v == null || v === false) continue; if (k === 'text') n.textContent = v; else if (k.startsWith('on') && typeof v === 'function') n.addEventListener(k.slice(2), v); else if (k in n && k !== 'list' && typeof v !== 'string') n[k] = v; else n.setAttribute(k, v === true ? '' : v); } n.append(...kids.flat(Infinity).filter(x => x != null && x !== false)); return n; };
const ls = { get: k => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* private mode */ } } };
const typing = t => !!t && (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable || !!t.closest?.('#blockly,.blocklyWidgetDiv'));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/* key profiles: tools = registry tool id → key; world = key → the 3D editor's own key, with a label for the overlay */
const PROFILES = {
  nexus: { name: 'Nexus', about: 'The keys printed on every tool.', tools: {}, world: [] },
  blender: { name: 'Blender-style', about: 'G R S to move, rotate and scale; X deletes; Shift+D duplicates; K splits.',
    tools: { delete: 'X', duplicate: 'Shift+D', split: 'K', cut: 'Shift+K', fit: 'Home', zoomIn: '=', zoomOut: '-' },
    world: [['G', 'W', 'Move tool'], ['R', 'E', 'Rotate tool'], ['S', 'R', 'Scale tool'], ['X', 'Delete', 'Delete'], ['Shift+D', 'Ctrl+D', 'Duplicate'], ['Home', 'F', 'Zoom to the selected object'], ['Ctrl+J', 'Ctrl+G', 'Group shapes']] },
  adobe: { name: 'Adobe-style', about: 'V selects, C cuts, Ctrl+Shift+K splits, Ctrl+J duplicates, Ctrl+2 locks.',
    tools: { move: 'A', split: 'Ctrl+Shift+K', duplicate: 'Ctrl+J', lock: 'Ctrl+2', transform: 'Shift+T', crop: 'Shift+C' },
    world: [['V', 'W', 'Move tool'], ['Ctrl+J', 'Ctrl+D', 'Duplicate'], ['Ctrl+2', 'Ctrl+L', 'Lock or unlock']] },
  apple: { name: 'Apple gestures', about: 'A selects, B is the blade, Cmd+B splits, T trims, Shift+Z fits. Pinch with two fingers to zoom.',
    tools: { select: 'A', trim: 'T', cut: 'B', split: 'Ctrl+B', text: 'Shift+T', draw: 'D', fit: 'Shift+Z' },
    world: [['Shift+Z', 'F', 'Zoom to the selected object'], ['A', 'W', 'Move tool']], gestures: true },
};
const normKey = e => { const k = e.key === ' ' ? 'Space' : e.key.length === 1 ? e.key.toUpperCase() : e.key === 'Backspace' ? 'Delete' : e.key; return ((e.ctrlKey || e.metaKey) ? 'Ctrl+' : '') + (e.altKey ? 'Alt+' : '') + (e.shiftKey && (k.length > 1 || /[A-Z0-9]/.test(k)) ? 'Shift+' : '') + (k === '+' ? '=' : k); };
const synth = combo => { const p = combo.split('+'), k = p.pop() || '+', ctrl = p.includes('Ctrl'), shift = p.includes('Shift'); const key = k === 'Space' ? ' ' : k.length === 1 ? (shift ? k.toUpperCase() : k.toLowerCase()) : k; return { key, code: /^[A-Z]$/i.test(k) ? 'Key' + k.toUpperCase() : /^\d$/.test(k) ? 'Digit' + k : k, ctrlKey: ctrl, shiftKey: shift, bubbles: true, cancelable: true }; };

/* mastery: the obvious advanced controls, found by selector or by their visible words. Lesson buttons are never tagged. */
const KEEP = '#btn-run,#btn-stop,#btn-collab,#t-hole,#t-group,[data-cmd],.pg-tab,.pg-post';
const RULES = [
  { studio: 'world', text: /^(Import 3D|Local|Gizmos)$/, level: 3 }, { studio: 'world', text: /^(Script|Code)$/, level: 4 }, { studio: 'world', text: /^Animate$/, level: 3 },
  { studio: 'video', text: /^(Keyframes|Beats|Magnetic)$/, level: 3 }, { studio: 'video', text: /^Group$/, level: 2 }, { studio: 'video', sel: '.vd-kfbox,.vd-keys', level: 3 },
  { studio: 'design', sel: '.dz-proto', level: 4 }, { studio: 'design', sel: '.dz-inspect,.dz-css', level: 5 },
  { studio: 'sound', text: /^(Arpeggiate|Score to picture)$/, level: 4 }, { studio: 'sound', text: /^(Step Sequencer|Up an octave|Down an octave)$/, level: 2 }, { studio: 'sound', text: /^(Quantize|Snap)/, tags: 'label', level: 3 },
  { studio: 'art', text: /^(Flow|Hardness|Spacing|StreamLine)/, tags: 'label', level: 3 }, { studio: 'art', sel: '.ar-trace', level: 4 }, { studio: 'art', text: /^Vector$/, level: 3 },
];
const LEVELS = ['', 'Starter: templates and the essentials', 'Explorer: the everyday tools', 'Maker: timing, effects and fine control', 'Pro: code, prototypes and scripting', 'Everything'];

function start(ctx) {
  const { bus } = ctx, B = document.body, layer = document.getElementById('nx-layer') || B;
  addIcons({ mdPin: 'M9 4h6l-1 6 3 3H7l3-3zM12 13v7', mdZero: 'M4 8V4h4M20 8V4h-4M4 16v4h4M20 16v4h-4M10 12h4', mdDial: 'M5 17a8 8 0 1 1 14 0M12 13l4-5', mdKeys: 'M3 7h18v10H3zM7 11h1M11 11h1M15 11h1M8 14h8' });
  const add = c => { try { ctx.addCommand && ctx.addCommand(c); } catch (e) { /* no registry */ } };
  const toast = (m, o) => { try { ctx.toast && ctx.toast(m, o); } catch (e) { /* no toast */ } };
  const here = () => { const p = B.dataset.page; return p === 'prehome' || p === 'post' ? p : ctx.studio || 'world'; };
  const root = () => (here() === 'world' ? B : document.querySelector('#' + CSS.escape(here())) || B);
  const store = () => { const P = ctx.plus && ctx.plus.data; if (!P) return null; if (!P.workspace || typeof P.workspace !== 'object') P.workspace = {}; return P.workspace; };
  const W = ctx.workspace = ctx.workspace || {};

  /* ================= 1. Shortcut profiles ================= */
  let profId = PROFILES[ls.get('nexus.keymap')] ? ls.get('nexus.keymap') : 'nexus', toolMap = new Map(), worldMap = new Map(); const fake = new WeakSet(), base = new Map();
  const toolDefault = id => { const c = ctx.commands && ctx.commands.get('tool:' + id); if (!c) return ''; if (!base.has(id)) base.set(id, c.keys || ''); return base.get(id); };
  function applyProfile(id, quiet) { const P = PROFILES[id] || PROFILES.nexus; profId = PROFILES[id] ? id : 'nexus'; ls.set('nexus.keymap', profId); toolMap = new Map(); worldMap = new Map();
    try { ctx.commands && ctx.commands.forEach((c, cid) => { if (!cid.startsWith('tool:')) return; const tid = cid.slice(5), d = toolDefault(tid), k = P.tools[tid]; c.keys = k || d; if (k && d && k !== d) toolMap.set(k, d); }); } catch (e) { /* registry not ready */ }
    P.world.forEach(([k, d]) => worldMap.set(k, d)); B.dataset.keymap = profId; try { ctx.hud && ctx.hud.refreshTools && ctx.hud.refreshTools(); } catch (e) { /* rail redraws later */ }
    if (!quiet) toast('Shortcuts: ' + P.name + '. ' + P.about + ' Press ? to see them all.', { ms: 7000 }); }
  // a profile key is turned into the key the studio already listens for; keys the profile does not use keep working
  window.addEventListener('keydown', e => { if (profId === 'nexus' || fake.has(e) || !e.isTrusted || e.defaultPrevented || typing(e.target) || ctx.playing || document.querySelector('.nx-ask,.nx-scrim')) return;
    if (e.key === 'Shift' || e.key === 'Control' || e.key === 'Alt' || e.key === 'Meta') return; const k = normKey(e), to = (here() === 'world' ? worldMap : toolMap).get(k); if (!to) return;
    e.preventDefault(); e.stopImmediatePropagation(); const ev = new KeyboardEvent('keydown', synth(to)); fake.add(ev); (e.target || window).dispatchEvent(ev); }, true);
  // two-finger pinch (Safari on iPad and Mac) becomes the zoom every stage already understands; other gestures are left alone
  let gScale = 1; const stageHit = t => t && t.closest && t.closest('.nx-stage,canvas,#viewport');
  window.addEventListener('gesturestart', e => { if (!PROFILES[profId].gestures || !stageHit(e.target)) return; gScale = e.scale || 1; e.preventDefault(); }, { passive: false });
  window.addEventListener('gesturechange', e => { if (!PROFILES[profId].gestures || !stageHit(e.target)) return; e.preventDefault(); const s = e.scale || 1, d = s - gScale; gScale = s; if (!d) return;
    try { e.target.dispatchEvent(new WheelEvent('wheel', { deltaY: -d * 240, ctrlKey: true, clientX: e.clientX, clientY: e.clientY, bubbles: true, cancelable: true })); } catch (x) { /* no wheel events here */ } }, { passive: false });
  const keymap = ctx.keymap = { get: () => profId, set: applyProfile, profiles: () => Object.entries(PROFILES).map(([id, p]) => ({ id, name: p.name, about: p.about })), name: () => PROFILES[profId].name,
    keyFor: (toolId, fallback) => PROFILES[profId].tools[toolId] || fallback, rows: studio => (studio === 'world' ? PROFILES[profId].world.map(([k, , l]) => [k, l]) : []),
    picker: () => el('label', { class: 'md-field md-keypick' }, el('span', { text: 'Shortcut profile' }), el('select', { 'aria-label': 'Shortcut profile', onchange: e => applyProfile(e.target.value) }, Object.entries(PROFILES).map(([id, p]) => el('option', { value: id, selected: id === profId, text: p.name })))) };
  const profileMenu = anchor => ctx.hud && ctx.hud.menu && ctx.hud.menu(anchor, [{ head: 'Shortcut profile' }, ...Object.entries(PROFILES).map(([id, p]) => ({ label: p.name, checked: id === profId, run: () => applyProfile(id) }))], { label: 'Shortcut profile' });
  Object.entries(PROFILES).forEach(([id, p]) => add({ id: 'keymap:' + id, label: 'Shortcuts: ' + p.name, icon: 'mdKeys', run: () => applyProfile(id) }));
  applyProfile(profId, true); setTimeout(() => applyProfile(profId, true), 1500);   // tools register a little after boot

  /* ================= 2. Pinned references ================= */
  const pins = new Map(); let pinSeq = 0, saveT = 0, zTop = 1;
  const savePins = () => { clearTimeout(saveT); saveT = setTimeout(() => { const s = store(); if (!s) return; const out = [...pins.values()].filter(p => p.keep).map(p => ({ id: p.id, kind: p.kind, title: p.title, src: p.src, text: p.text, x: p.x, y: p.y, w: p.w, h: p.h, op: p.op })); s.pins = out; bus.emit('changed'); }, 500); };
  const place = p => { p.w = clamp(p.w, 140, Math.max(160, innerWidth - 16)); p.h = clamp(p.h, 100, Math.max(120, innerHeight - 16)); p.x = clamp(p.x, 4 - p.w + 60, innerWidth - 60); p.y = clamp(p.y, 4, innerHeight - 44); p.node.style.width = p.w + 'px'; p.node.style.height = p.h + 'px'; p.node.style.transform = `translate(${Math.round(p.x)}px,${Math.round(p.y)}px)`; p.body.style.opacity = String(p.op); };
  function unpin(id) { const p = pins.get(id); if (!p) return; p.node.remove(); pins.delete(id); savePins(); }
  function mount(p) {
    p.body = el('div', { class: 'md-pin-body' }, p.kind === 'text' ? el('div', { class: 'md-pin-text', text: p.text }) : el('img', { src: p.src, alt: p.title || 'Pinned reference', draggable: false }));
    const drag = (ev, fn) => { if (!ev.isPrimary || ev.button > 0) return; ev.preventDefault(); const sx = ev.clientX, sy = ev.clientY, o = { x: p.x, y: p.y, w: p.w, h: p.h }, t = ev.currentTarget; t.setPointerCapture(ev.pointerId); p.node.style.zIndex = String(++zTop);
      const mv = m => { fn(o, m.clientX - sx, m.clientY - sy); place(p); }, up = () => { t.removeEventListener('pointermove', mv); t.removeEventListener('pointerup', up); t.removeEventListener('pointercancel', up); savePins(); }; t.addEventListener('pointermove', mv); t.addEventListener('pointerup', up); t.addEventListener('pointercancel', up); };
    const head = el('div', { class: 'md-pin-head', onpointerdown: e => { if (e.target.closest('button,input')) return; drag(e, (o, dx, dy) => { p.x = o.x + dx; p.y = o.y + dy; }); } }, icon('mdPin'), el('b', { text: p.title || (p.kind === 'text' ? 'Note' : 'Reference') }),
      el('input', { type: 'range', min: '20', max: '100', value: String(Math.round(p.op * 100)), 'aria-label': 'See-through', title: 'How see-through this is', oninput: e => { p.op = +e.target.value / 100; place(p); savePins(); } }),
      el('button', { type: 'button', class: 'md-pin-x', 'aria-label': 'Close this pinned reference', onclick: () => unpin(p.id) }, icon('close')));
    p.node = el('section', { class: 'md-pin', tabIndex: 0, role: 'group', 'aria-label': 'Pinned reference: ' + (p.title || p.kind) + '. Arrow keys move it, Shift and arrows resize it, Delete closes it.',
      onkeydown: e => { if (e.target !== p.node) return; const d = { ArrowLeft: [-16, 0], ArrowRight: [16, 0], ArrowUp: [0, -16], ArrowDown: [0, 16] }[e.key]; if (d) { e.preventDefault(); e.stopPropagation(); if (e.shiftKey) { p.w += d[0]; p.h += d[1]; } else { p.x += d[0]; p.y += d[1]; } place(p); savePins(); } else if (e.key === 'Delete' || e.key === 'Backspace' || e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); unpin(p.id); } },
      onpointerdown: () => { p.node.style.zIndex = String(++zTop); } }, head, p.body, el('i', { class: 'md-pin-size', 'aria-hidden': 'true', onpointerdown: e => { e.stopPropagation(); drag(e, (o, dx, dy) => { p.w = o.w + dx; p.h = o.h + dy; }); } }));
    layer.append(p.node); place(p); pins.set(p.id, p); return p;
  }
  const shrink = (src, max = 720) => { const w = src.videoWidth || src.naturalWidth || src.width, h = src.videoHeight || src.naturalHeight || src.height; if (!w || !h) return null; const k = Math.min(1, max / Math.max(w, h)), c = document.createElement('canvas'); c.width = Math.round(w * k); c.height = Math.round(h * k); c.getContext('2d').drawImage(src, 0, 0, c.width, c.height); try { return { url: c.toDataURL('image/webp', .85), w: c.width, h: c.height }; } catch (e) { return null; } };
  const loadImg = url => new Promise(res => { const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = url; });
  const swatches = colors => { const c = document.createElement('canvas'), n = Math.max(1, colors.length); c.width = 80 * n; c.height = 120; const g = c.getContext('2d'); colors.forEach((x, i) => { g.fillStyle = /^#[0-9a-f]{3,8}$/i.test(x) ? x : '#888'; g.fillRect(i * 80, 0, 80, 120); }); return c; };
  // ctx.workspace.pin(what, { title }): what is an <img>, <canvas>, <video> (its current frame), a data: or blob: picture address,
  // a library item, or plain words. Returns the pin's id, or null when there was nothing to show.
  async function pin(what, o = {}) {
    if (what == null) return null; if (pins.size >= 6) { toast('Six references are pinned already. Close one first.'); return null; }
    let kind = 'image', src = '', text = '', title = o.title || '', dim = null;
    try {
      if (what && typeof what === 'object' && what.kind && typeof what.get === 'function') { title = title || what.name || ''; const L = ctx.library;
        if (what.kind === 'text') { kind = 'text'; text = await L.toText(what); } else if (what.kind === 'palette') { dim = shrink(swatches(what.colors || [])); } else if (what.kind === 'image' || what.kind === 'video') { dim = shrink(await L.toCanvas(what)); } else { toast('Only pictures, palettes, words and video frames can be pinned.'); return null; } }
      else if (what && what.nodeType === 1) dim = shrink(what);
      else if (typeof what === 'string' && /^(data:image\/|blob:)/.test(what)) { const im = await loadImg(what); dim = im && shrink(im); }
      else { kind = 'text'; text = String(what && what.text != null ? what.text : what); }
    } catch (e) { dim = null; }
    if (kind === 'image') { if (!dim) { toast('That could not be pinned.'); return null; } src = dim.url; } else { text = text.slice(0, 6000); if (!text.trim()) { toast('There are no words to pin yet.'); return null; } }
    const n = pins.size, w = kind === 'text' ? 300 : clamp(dim.w * .45, 200, 360), h = kind === 'text' ? 240 : clamp(w * dim.h / dim.w + 40, 140, 420);
    const total = [...pins.values()].reduce((s, p) => s + (p.keep && p.src ? p.src.length : 0), 0) + src.length, keep = total < 1500000;
    const p = mount({ id: 'pin' + Date.now().toString(36) + (++pinSeq), kind, src, text, title: String(title).slice(0, 60), x: innerWidth - w - 28 - n * 22, y: 96 + n * 26, w, h, op: 1, keep });
    savePins(); toast(keep ? 'Pinned. It stays on top in every studio and is saved with this project.' : 'Pinned for now. It is too big to save with the project.'); p.node.focus({ preventScroll: true }); return p.id;
  }
  function restorePins() { [...pins.keys()].forEach(id => { pins.get(id).node.remove(); pins.delete(id); }); const s = store(), list = s && Array.isArray(s.pins) ? s.pins.slice(0, 6) : [];
    list.forEach(d => { if (!d || (d.kind === 'text' ? typeof d.text !== 'string' : !/^data:image\//.test(String(d.src)))) return; mount({ id: String(d.id || 'pin' + (++pinSeq)), kind: d.kind === 'text' ? 'text' : 'image', src: d.src || '', text: d.text || '', title: String(d.title || '').slice(0, 60), x: +d.x || 40, y: +d.y || 96, w: +d.w || 260, h: +d.h || 200, op: clamp(+d.op || 1, .2, 1), keep: true }); }); }
  bus.on('project-loaded', restorePins); bus.on('plus-restored', restorePins); restorePins(); window.addEventListener('resize', () => pins.forEach(place));
  const libItems = () => { try { return ctx.library && ctx.library.list ? ctx.library.list().filter(i => /^(image|palette|text|video)$/.test(i.kind)) : []; } catch (e) { return []; } };
  function pinMenu(anchor) { if (!ctx.hud || !ctx.hud.menu) return; const items = libItems().slice(0, 14), notes = (store() && store().notes) || '';
    ctx.hud.menu(anchor, [{ head: 'Pin a reference' }, ...items.map(it => ({ label: it.name, hint: '', run: () => pin(it) })), items.length ? null : { label: 'Nothing to pin yet. Make or upload a picture first.', disabled: true }, '-',
      { label: 'My scratchpad notes', disabled: !String(notes).trim(), run: () => pin(String(notes), { title: 'Notes' }) }, pins.size ? { label: 'Close all pinned references', run: () => [...pins.keys()].forEach(unpin) } : null], { label: 'Pin a reference' }); }
  W.pin = pin; W.unpin = unpin; W.pins = () => [...pins.values()].map(p => ({ id: p.id, kind: p.kind, title: p.title })); W.pinMenu = pinMenu;
  add({ id: 'pin', label: 'Pin a reference on top', icon: 'mdPin', run: () => pinMenu([...document.querySelectorAll('[data-cmd="workspace"]')].find(b => b.offsetWidth) || document.getElementById('ws-pad-tab') || B) });
  // the asset tray is drawn by the library; each card gets a small Pin button, matched to its item by name
  const dressTray = () => { const tray = document.getElementById('nx-tray'); if (!tray) return; const items = libItems(); tray.querySelectorAll('.tr-item').forEach(card => { if (card.querySelector('.md-traypin')) return; const t = card.getAttribute('title') || '', it = items.find(i => t.startsWith(i.name + ' · from')); if (!it) return;
    card.append(el('button', { type: 'button', class: 'md-traypin', 'aria-label': 'Pin ' + it.name + ' on top as a reference', title: 'Pin on top as a reference', onclick: e => { e.stopPropagation(); const now = libItems().find(i => i.id === it.id); now && pin(now); } }, icon('mdPin'))); }); };
  let trayT = 0; new MutationObserver(() => { clearTimeout(trayT); trayT = setTimeout(dressTray, 120); }).observe(B, { childList: true, subtree: true });

  /* ================= 3. Zero-UI ================= */
  // Which controls follow you in each studio. They are stand-ins for the studio's own inputs: changing one changes the real
  // control and fires its events, so no studio code is duplicated.
  const CTX = { art: [['range', /^size/i, 'Size'], ['color', /^paint colou?r/i, 'Colour'], ['range', /^opacity/i, 'Opacity']],
    design: [['number', /^(w|width)\b/i, 'W'], ['number', /^(h|height)\b/i, 'H']], world: [['number', /^(w|width|size x|x size)\b/i, 'W'], ['number', /^(h|height|size y|y size)\b/i, 'H'], ['number', /^(d|depth|size z|z size)\b/i, 'D']],
    board: [['color', /colou?r/i, 'Colour'], ['range', /size|width/i, 'Size']], storyboard: [['range', /size/i, 'Size'], ['color', /colou?r/i, 'Colour']] };
  const labelOf = i => (i.getAttribute('aria-label') || i.closest('label')?.textContent || i.previousElementSibling?.textContent || i.title || '').trim();
  const findCtl = (type, re) => [...root().querySelectorAll('input[type=' + type + ']')].find(i => !i.closest('.md-ctx,.md-pin,#ws-pad,#ws-find') && !i.disabled && re.test(labelOf(i)));
  let zero = ls.get('nexus.zero') === '1', ctxBar = null, last = { x: innerWidth / 2, y: innerHeight / 2 }, peeks = [];
  function drawCtx() { ctxBar?.remove(); ctxBar = null; if (!zero || B.classList.contains('is-drawing') || document.querySelector('.nx-scrim,.nx-ask')) return; const defs = CTX[here()]; if (!defs) return;
    const rows = defs.map(([type, re, name]) => { const real = findCtl(type, re); if (!real) return null; const inp = el('input', { type, value: real.value, min: real.min || null, max: real.max || null, step: real.step || null, 'aria-label': name, oninput: e => { real.value = e.target.value; real.dispatchEvent(new Event('input', { bubbles: true })); real.dispatchEvent(new Event('change', { bubbles: true })); } }); return el('label', null, el('span', { text: name }), inp); }).filter(Boolean);
    if (!rows.length) return; ctxBar = el('div', { class: 'md-ctx', role: 'toolbar', 'aria-label': 'Controls for what you are working on' }, rows, el('button', { type: 'button', 'aria-label': 'Show the full inspector', title: 'Show every option', onclick: () => peek('insp', true) }, icon('more'))); layer.append(ctxBar);
    let r = null; try { const s = ctx.tools && ctx.tools.selection && ctx.tools.selection(here()); r = s && s.rect && s.rect.width != null ? s.rect : null; } catch (e) { r = null; }
    const w = ctxBar.offsetWidth, h = ctxBar.offsetHeight, x = r ? r.left + r.width / 2 - w / 2 : last.x + 28, y = r ? r.bottom + 12 : last.y + 28; ctxBar.style.transform = `translate(${Math.round(clamp(x, 8, innerWidth - w - 8))}px,${Math.round(clamp(y, 60, innerHeight - h - 40))}px)`; }
  let ctxT = 0; const laterCtx = () => { clearTimeout(ctxT); ctxT = setTimeout(drawCtx, 160); };
  document.addEventListener('pointerdown', e => { if (!zero) return; if (stageHit(e.target) && !e.target.closest('.md-ctx,.md-pin')) { ctxBar?.remove(); ctxBar = null; peek('side', false); peek('insp', false); } }, true);
  document.addEventListener('pointerup', e => { if (!zero || !stageHit(e.target) || e.target.closest('.md-ctx,.md-pin')) return; last = { x: e.clientX, y: e.clientY }; laterCtx(); }, true);
  bus.on('tools', laterCtx); bus.on('select', laterCtx);
  const PANELS = { side: '.nx-side,.vd-media,.dz-layers', insp: '.nx-inspector,.vd-props,.dz-inspect' };
  function peek(which, on) { const cls = 'ws-peek-' + which; on = on == null ? !B.classList.contains(cls) : !!on; if (B.classList.contains(cls) === on) return; B.classList.toggle(cls, on); peeks.forEach(b => b.dataset.peek === which && b.setAttribute('aria-expanded', String(on))); dispatchEvent(new Event('resize')); }
  function drawPeeks() { peeks.forEach(b => b.remove()); peeks = []; if (!zero || here() === 'world') return; const r = root();
    [['side', 'Lists and media', 'left'], ['insp', 'Inspector', 'right']].forEach(([which, name, edge]) => { if (!r.querySelector(PANELS[which])) return; const b = el('button', { type: 'button', class: 'md-peek md-peek-' + edge, 'data-peek': which, 'aria-expanded': String(B.classList.contains('ws-peek-' + which)), 'aria-label': 'Show or hide: ' + name, title: name, onclick: () => peek(which) }, icon(edge === 'left' ? 'wsLayout' : 'settings')); layer.append(b); peeks.push(b); }); }
  function setZero(on, quiet) { zero = on == null ? !zero : !!on; ls.set('nexus.zero', zero ? '1' : '0'); B.classList.toggle('ws-zero', zero); if (!zero) { B.classList.remove('ws-peek-side', 'ws-peek-insp'); ctxBar?.remove(); ctxBar = null; } drawPeeks(); laterCtx(); dispatchEvent(new Event('resize'));
    if (!quiet) toast(zero ? 'Zero-UI is on. Panels wait at the edges; right-click, long-press or hold Q for tools, and controls appear beside what you touch.' : 'Zero-UI is off. Every panel is back.', { ms: 7000 }); }
  bus.on('studio', () => setTimeout(() => { B.classList.remove('ws-peek-side', 'ws-peek-insp'); drawPeeks(); laterCtx(); }, 120));
  W.zero = setZero; W.isZero = () => zero; add({ id: 'zero', label: 'Zero-UI mode: on or off', keys: 'Alt+Z', icon: 'mdZero', run: () => setZero() });
  if (zero) setZero(true, true);

  /* ================= 4. Mastery dial ================= */
  const rules = RULES.slice(), lvKey = s => 'nexus.mastery.' + s;
  const getLevel = (s = here()) => clamp(parseInt(ls.get(lvKey(s)) || ls.get('nexus.mastery') || '5', 10) || 5, 1, 5);
  function tagAll() { const s = here(), r = root(); rules.forEach(R => { if (R.studio && R.studio !== s) return; let nodes = [];
    try { nodes = R.sel ? [...r.querySelectorAll(R.sel)] : [...r.querySelectorAll(R.tags || 'button')].filter(n => n.childElementCount < 4 && R.text.test((n.textContent || '').trim())); } catch (e) { nodes = []; }
    nodes.forEach(n => { if (n.hasAttribute('data-mastery') || n.matches(KEEP) || (s === 'world' && n.closest('.studio,#board,.plan-tabs,nav.pages')) || n.closest('.nx-menu,.md-set,#ws-pad,#ws-find,.md-pin')) return; n.setAttribute('data-mastery', String(R.level)); }); }); }
  function applyLevel() { B.dataset.mlevel = String(getLevel()); tagAll(); }
  function setLevel(n, s = here(), quiet) { n = clamp(Math.round(+n) || 5, 1, 5); ls.set(lvKey(s), String(n)); applyLevel(); dispatchEvent(new Event('resize')); try { ctx.hud && ctx.hud.fitBars && ctx.hud.fitBars(); } catch (e) { /* fits on next resize */ } if (!quiet) toast('Level ' + n + ' here. ' + LEVELS[n] + '.'); }
  ctx.mastery = { get: getLevel, set: setLevel, levels: LEVELS.slice(1), tag: (sel, level, studio) => { if (typeof sel !== 'string' || !sel) return; rules.push({ sel, level: clamp(+level || 5, 1, 5), studio: studio || null }); tagAll(); },
    suggest: (n, from) => { n = clamp(Math.round(+n) || 5, 1, 5); toast((from ? String(from).slice(0, 40) : 'Your teacher') + ' suggests level ' + n + ' in this studio.', { ms: 12000, action: { label: 'Use level ' + n, fn: () => setLevel(n) } }); } };
  let tagT = 0; new MutationObserver(() => { clearTimeout(tagT); tagT = setTimeout(tagAll, 400); }).observe(B, { childList: true, subtree: true });
  bus.on('studio', () => setTimeout(applyLevel, 60)); applyLevel();
  const dial = () => { const lv = getLevel(), note = el('p', { class: 'hint', text: LEVELS[lv] + '.' }); return el('div', { class: 'md-field' }, el('span', { text: 'Skill level in this studio' }),
    el('div', { class: 'md-dial', role: 'radiogroup', 'aria-label': 'Skill level in this studio' }, [1, 2, 3, 4, 5].map(n => el('button', { type: 'button', role: 'radio', 'aria-checked': String(n === lv), class: n === lv ? 'on' : null, 'aria-label': 'Level ' + n + '. ' + LEVELS[n], onclick: e => { setLevel(n, here(), true); e.currentTarget.parentNode.querySelectorAll('button').forEach((b, i) => { b.classList.toggle('on', i + 1 === n); b.setAttribute('aria-checked', String(i + 1 === n)); }); note.textContent = LEVELS[n] + '.'; } }, String(n)))), note); };
  [1, 2, 3, 4, 5].forEach(n => add({ id: 'mastery:' + n, label: 'Skill level ' + n + ': ' + LEVELS[n], icon: 'mdDial', run: () => setLevel(n) }));

  /* ================= Workspace settings: one place for all of it ================= */
  function skinPicker() { if (!ctx.skin) return null; let cur = ctx.skin.get();
    const chips = ctx.skin.list().map(k => { const dot = k.dot.length > 2 ? 'conic-gradient(' + k.dot.join(',') + ',' + k.dot[0] + ')' : 'linear-gradient(135deg,' + k.dot[0] + ' 0 55%,' + k.dot[1] + ' 55%)';
      return el('button', { type: 'button', class: 'sk-chip', 'data-skin': k.id, title: k.hint, 'aria-pressed': String(k.id === cur), 'aria-label': k.name + ' skin. ' + k.hint,
        onmouseenter: () => ctx.skin.preview(k.id), onfocus: () => ctx.skin.preview(k.id), onmouseleave: () => ctx.skin.preview(), onblur: () => ctx.skin.preview(),
        onclick: () => { cur = ctx.skin.set(k.id); chips.forEach(c => c.setAttribute('aria-pressed', String(c.dataset.skin === cur))); } }, el('span', { class: 'sk-dot', 'aria-hidden': 'true', style: 'background:' + dot }), el('span', { text: k.name })); });
    return el('div', null, el('div', { class: 'sk-row', role: 'group', 'aria-label': 'Skin' }, chips), el('p', { class: 'hint', text: 'Point at a skin to preview it; click to keep it on this device. A Reality Warp from PFLX shows instead while it is on.' })); }
  function settings() { if (!ctx.modal) return; const sw = (label, on, fn, hint) => el('label', { class: 'md-switch' }, el('input', { type: 'checkbox', checked: !!on, onchange: e => fn(e.target.checked) }), el('span', null, el('b', { text: label }), hint ? el('small', { text: hint }) : null));
    // 3D quality: Auto follows the device and steps down if frames run slow; ?gfx= in the address wins for one visit
    const gfxPick = () => { const G = ctx.gfx, cur = G.choice(), id = 'md-gfx-tier', now = G.tier();
      const sel = el('select', { id, class: 'md-select', disabled: cur === 'url', onchange: e => { G.setTier(e.target.value); note.textContent = 'Now drawing at ' + G.NAMES[G.tier()] + '.'; } },
        ...[['auto', 'Auto (for this device)'], ['high', 'High'], ['medium', 'Medium'], ['light', 'Light']].map(([v, t]) => el('option', { value: v, text: t, selected: cur === v })));
      const note = el('small', { 'aria-live': 'polite', text: cur === 'url' ? 'Set by ?gfx= in the address for this visit.' : 'Now drawing at ' + G.NAMES[now] + (document.body.classList.contains('lowfx') ? ' (Low power is on).' : '.') });
      return el('div', { class: 'md-switch md-gfx' }, el('span', null, el('label', { for: id }, el('b', { text: '3D quality' })), el('small', { text: 'High adds corner shading, depth of field and light trails. Light turns effects off.' }), note), sel); };
    const show = (cls, label) => sw(label, !B.classList.contains(cls), v => { B.classList.toggle(cls, !v); dispatchEvent(new Event('resize')); });
    ctx.modal(el('div', { class: 'md-set' }, el('h3', { text: 'Workspace settings' }),
      el('section', null, el('h4', { class: 'nx-eyebrow', text: 'Keys' }), keymap.picker(), el('p', { class: 'hint', text: 'A profile adds its keys in every studio. The Nexus keys it does not replace keep working. Some browser keys cannot be changed.' })),
      el('section', null, el('h4', { class: 'nx-eyebrow', text: 'How much to show' }), dial(), sw('Zero-UI mode', zero, v => setZero(v, true), 'Hide panels until you need them. Alt+Z'), sw('Low power', B.classList.contains('lowfx'), v => W.lowPower ? W.lowPower(v) : ctx.hud && ctx.hud.lowPower.set(v), 'Softer picture, fewer frames, less motion')),
      ctx.orbit ? el('section', null, el('h4', { class: 'nx-eyebrow', text: 'Look' }), skinPicker(), sw('Orbit look', ctx.orbit.get() === 'orbit', v => ctx.orbit.set(v ? 'orbit' : 'classic'), 'The moulded bezels, lens and dials. Off brings back the Classic look.'), sw('Dial clicks', ctx.orbit.sound(), v => ctx.orbit.sound(v), 'A soft click as knobs and dials turn')) : null,
      ctx.gfx ? el('section', null, el('h4', { class: 'nx-eyebrow', text: '3D graphics' }), gfxPick(), sw('Classic 3D look', ctx.gfx.classic(), v => ctx.gfx.setClassic(v), 'Plain 3D with no glow, grade or fog. Kept on this browser.')) : null,
      el('section', null, el('h4', { class: 'nx-eyebrow', text: 'Panels' }), el('div', { class: 'md-grid' }, show('ws-noside', 'Side lists'), show('ws-noinsp', 'Inspector'), show('ws-norail', 'Floating tool rail'), show('ws-nostatus', 'Status row')),
        el('div', { class: 'btns' }, el('button', { type: 'button', onclick: () => { ctx.closeModal(); ctx.cmd && ctx.cmd('layout:save'); } }, 'Save these panels as a layout'))),
      el('div', { class: 'btns' }, el('button', { type: 'button', onclick: () => { ctx.closeModal(); ctx.cmd && ctx.cmd('keys'); } }, 'See all shortcuts'), el('button', { type: 'button', class: 'primary', onclick: () => ctx.closeModal() }, 'Done'))), { label: 'Workspace settings' }); }
  W.settings = settings; W.profileMenu = profileMenu; add({ id: 'workspace:settings', label: 'Workspace settings: keys, skill level, panels', icon: 'settings', run: settings });
  window.addEventListener('keydown', e => { if (!e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || e.code !== 'KeyZ' || e.defaultPrevented || typing(e.target) || ctx.playing || document.querySelector('.nx-ask,.nx-scrim')) return; e.preventDefault(); setZero(); });
}

(function wait(n) { const ctx = window.nexus; if (ctx && (ctx.booting === false || n > 150)) { try { start(ctx); } catch (e) { console.warn('Nexus workspace modes did not start:', e); } return; } if (n > 600) return; setTimeout(() => wait(n + 1), 100); })(0);
