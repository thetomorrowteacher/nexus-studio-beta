// Nexus Studio — batch rename & number. One dialog for every list of named things:
//   3D objects · Art layers · Sound tracks and clips · Video clips (their media) · Storyboard shots · Design layers and pages
// Pattern: {name} is the current name, {n} a running number ({nn}, {nnn} pad it with zeros). Find/replace runs first,
// "Copy of …" / "… copy" can be stripped, and the whole rename is ONE undo step in the studio it happens in.
//   ctx.rename.open(kind?)      the dialog, for the studio you are in
//   ctx.rename.names(list, o)   the pure function behind it: o = { pattern, start, find, replace, strip, matchCase }
//   ctx.rename.apply(kind, o)   rename without the dialog (returns { ok, count, note })
import { h } from './ui.js';
import { touchTargets } from './commands.js';

const esc = s => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
export function batchNames(list, o = {}) {
  const start = Number.isFinite(+o.start) ? Math.round(+o.start) : 1, max = Math.max(1, Math.min(80, +o.max || 60));
  const find = String(o.find || ''), re = find ? new RegExp(esc(find), o.matchCase ? 'g' : 'gi') : null, pattern = String(o.pattern == null || o.pattern === '' ? '{name}' : o.pattern);
  return list.map((name, i) => {
    let base = String(name == null ? '' : name);
    if (o.strip) base = base.replace(/^\s*copy of\s+/i, '').replace(/\s+copy(\s*\d+)?\s*$/i, '').replace(/\s*\(\s*copy\s*\d*\s*\)\s*$/i, '').replace(/\s*\(\d+\)\s*$/, '');
    if (re) base = base.replace(re, String(o.replace || ''));
    const n = start + i, out = pattern.replace(/\{name\}/gi, base).replace(/\{(n+)\}/gi, (m, ns) => String(n).padStart(ns.length, '0'));
    return out.replace(/\s+/g, ' ').trim().slice(0, max);
  });
}

export function initRename(ctx) {
  // every provider: list() -> [{ id, name }] in display order, set(map id -> name) as one undo step
  const world = { label: 'Objects', studio: 'world', list: () => { const sel = ctx.getSelectedAll ? ctx.getSelectedAll() : []; const src = sel && sel.length > 1 ? sel : ctx.things(); return src.map(o => ({ id: o.uuid, name: o.name, o })); },
    set: map => { const ch = ctx.things().filter(o => map[o.uuid] != null && map[o.uuid] !== o.name).map(o => ({ o, a: o.name, b: map[o.uuid] })); if (!ch.length) return 0; const taken = new Set(ctx.things().filter(o => !ch.some(c => c.o === o)).map(o => o.name));
      ch.forEach(c => { let nm = c.b || c.a, k = 2; const root = nm; while (taken.has(nm)) nm = root + ' ' + k++; taken.add(nm); c.b = nm; });
      const put = k => { ch.forEach(c => { c.o.name = c[k]; ctx.bus.emit('prop', c.o, 'name'); }); ctx.bus.emit('changed'); ctx.bus.emit('scene-list'); }; put('b'); ctx.pushCmd({ undo: () => put('a'), redo: () => put('b') }); return ch.length; } };
  const via = (label, studio, api, kind) => ({ label, studio, list: () => { const a = api(); return a && a.renamables ? a.renamables(kind) : []; }, set: map => { const a = api(); return a && a.renameMany ? a.renameMany(kind, map) : 0; } });
  const P = { objects: world, layers: via('Layers', 'art', () => ctx.art, 'layers'), tracks: via('Tracks', 'sound', () => ctx.sound, 'tracks'), regions: via('Clips on the timeline', 'sound', () => ctx.sound, 'clips'),
    clips: via('Clips', 'video', () => ctx.video, 'clips'), shots: via('Shots', 'storyboard', () => ctx.storyboard, 'shots'), items: via('Layers on this page', 'design', () => ctx.design, 'items'), artboards: via('Pages (artboards)', 'design', () => ctx.design, 'pages') };
  const here = () => { const s = (ctx.plus && ctx.plus.currentStudio ? ctx.plus.currentStudio() : document.body.dataset.page) || 'world'; return Object.keys(P).filter(k => P[k].studio === s); };
  function apply(kind, o) { const p = P[kind]; if (!p) return { ok: false, count: 0, note: 'Nothing to rename here.' }; const items = p.list(); if (!items.length) return { ok: false, count: 0, note: 'There is nothing to rename yet.' };
    const names = batchNames(items.map(i => i.name), o), map = {}; items.forEach((it, i) => { if (names[i] && names[i] !== it.name) map[it.id] = names[i]; });
    if (!Object.keys(map).length) return { ok: true, count: 0, note: 'The names already look like that.' }; const n = p.set(map) || 0;
    return { ok: n > 0, count: n, note: n ? 'Renamed ' + n + (n === 1 ? ' name' : ' names') + '. Undo puts them all back.' : 'Nothing changed.' }; }

  if (!document.getElementById('nx-rename-style')) document.head.append(h('style', { id: 'nx-rename-style' }, `
:where(.rn){display:grid;gap:12px;min-width:0}
:where(.rn-grid){display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:10px}
:where(.rn label){display:grid;gap:4px;font-size:13px}
:where(.rn input[type=text],.rn input[type=number],.rn select){min-height:44px;min-width:0}
:where(.rn-check){display:flex!important;grid-auto-flow:column;align-items:center;gap:8px;min-height:44px}
:where(.rn-prev){max-height:220px;overflow:auto;border:1px solid var(--line,#3334);border-radius:8px;padding:6px 10px;display:grid;gap:4px;font-size:13px}
:where(.rn-prev div){display:grid;grid-template-columns:1fr auto 1fr;gap:8px;align-items:center}
:where(.rn-prev s){opacity:.6;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
:where(.rn-prev b){overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
:where(.rn-prev .same b){font-weight:400;opacity:.6}
`));
  function open(kind) {
    const kinds = here(); if (kind && P[kind] && !kinds.includes(kind)) kinds.unshift(kind); if (!kinds.length) return ctx.toast('Open a studio with layers, tracks, clips, shots or objects to rename them.');
    let k = kind && P[kind] ? kind : kinds.find(x => P[x].list().length) || kinds[0]; const o = { pattern: '{name}', start: 1, find: '', replace: '', strip: false };
    const prev = h('div', { class: 'rn-prev', role: 'list', 'aria-label': 'Preview' }), count = h('p', { class: 'hint', 'aria-live': 'polite' }), go = h('button', { class: 'primary' }, 'Rename');
    const draw = () => { const items = P[k].list(), names = batchNames(items.map(i => i.name), o); let n = 0; prev.replaceChildren(...(items.length ? items.slice(0, 200).map((it, i) => { const same = !names[i] || names[i] === it.name; if (!same) n++; return h('div', { role: 'listitem', class: same ? 'same' : '' }, h('s', null, it.name || '(no name)'), h('span', { 'aria-hidden': 'true' }, '→'), h('b', null, names[i] || it.name || '(no name)')); }) : [h('p', { class: 'hint nx-empty' }, 'Nothing here to rename yet.')])); count.textContent = items.length ? n + ' of ' + items.length + ' will change.' : ''; go.disabled = !n; };
    const text = (label, key, ph) => h('label', null, label, h('input', { type: 'text', value: o[key], placeholder: ph || '', maxLength: 60, oninput: e => { o[key] = e.target.value; draw(); } }));
    go.onclick = () => { const r = apply(k, o); ctx.closeModal(); ctx.toast(r.note, r.ok ? {} : { err: !r.ok && r.count === 0 && !/already/.test(r.note) }); };
    const body = h('div', { class: 'rn' }, h('h3', null, 'Rename and number'),
      kinds.length > 1 ? h('label', null, 'What to rename', h('select', { onchange: e => { k = e.target.value; draw(); } }, kinds.map(x => h('option', { value: x, selected: x === k }, P[x].label)))) : h('p', { class: 'hint' }, P[k].label + (k === 'objects' ? ': the selected ones when more than one is selected, otherwise all.' : '')),
      h('div', { class: 'rn-grid' }, text('New name', 'pattern', 'Shot {n}'), h('label', null, 'Start numbering at', h('input', { type: 'number', value: o.start, min: 0, max: 9999, step: 1, oninput: e => { o.start = +e.target.value || 0; draw(); } })), text('Find', 'find', 'Text to look for'), text('Replace with', 'replace', 'New text')),
      h('p', { class: 'hint' }, '{name} keeps the current name. {n} adds a number; {nn} or {nnn} pads it: 01, 001.'),
      h('label', { class: 'rn-check' }, h('input', { type: 'checkbox', onchange: e => { o.strip = e.target.checked; draw(); } }), 'Remove “Copy of”, “copy” and “(2)”'),
      prev, count, h('div', { class: 'btns' }, go, h('button', { onclick: ctx.closeModal }, 'Cancel')));
    draw(); touchTargets(body); ctx.modal(body, { label: 'Rename and number' });
  }
  ctx.rename = { open, apply, names: batchNames, kinds: () => Object.keys(P), here, list: k => (P[k] ? P[k].list().map(i => ({ id: i.id, name: i.name })) : []) };
  if (ctx.addCommand) ctx.addCommand({ id: 'rename:batch', label: 'Rename and number (layers, tracks, clips, shots, objects)', run: () => open() });
}
