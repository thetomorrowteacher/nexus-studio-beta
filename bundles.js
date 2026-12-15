// Nexus Studio — export bundles. A bundle is a saved list of "this creation, in this format, at this size" lines that
// exports all of them in one go, with names made for you:  Project_v3_Design-PNG.png
// It uses Post-Production's own exporters (ctx.postProd.creations / export), so nothing is exported twice in two ways.
// Files are saved one after another with ctx.download (there is no zip helper in the app). Nothing here publishes
// anything: a bundle only saves files to this device.
// Saved in the project as plus.bundles = { n, presets: [{ id, name, pattern, items: [{ c, f, size, variant }] }] } (optional).
import { h } from './ui.js';
import { askConfirm, touchTargets } from './commands.js';

const SIZES = [['pflx', 'Best for PFLX'], ['small', 'Small file'], ['full', 'Full quality'], ['tall', 'Phone, tall']];
const DEFAULT_PATTERN = '{project}_v{n}_{variant}';
const safe = s => String(s == null ? '' : s).normalize('NFKD').replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-').slice(0, 60);
const uid = () => 'b' + Math.random().toString(36).slice(2, 9);
export function bundleName(pattern, o) {
  const ext = String(o.ext || '').replace(/^\./, '').replace(/[^\w.]+/g, '') || 'bin';
  let base = String(pattern || DEFAULT_PATTERN).replace(/\{project\}/gi, safe(o.project) || 'Project').replace(/\{n\}/gi, String(o.n)).replace(/\{(n{2,})\}/gi, (m, ns) => String(o.n).padStart(ns.length, '0')).replace(/\{variant\}/gi, safe(o.variant) || 'File').replace(/\{date\}/gi, new Date().toISOString().slice(0, 10)).replace(/\{bundle\}/gi, safe(o.bundle) || 'Bundle');
  base = base.replace(/[\\/:*?"<>|{}]+/g, '').replace(/\s+/g, '-').replace(/^[.\-_]+/, '').slice(0, 100) || 'Project'; return base + '.' + ext;
}

export function initBundles(ctx) {
  const store = () => { const d = ctx.plus.data; if (!d.bundles || typeof d.bundles !== 'object') d.bundles = {}; const b = d.bundles; b.n = Number.isFinite(+b.n) && +b.n >= 1 ? Math.round(+b.n) : 1; b.presets = Array.isArray(b.presets) ? b.presets.filter(p => p && Array.isArray(p.items)).slice(0, 20) : []; return b; };
  const saved = () => ctx.bus.emit('changed');
  const projName = () => (document.getElementById('proj-name') || {}).value || 'My Project';
  const creations = () => { try { return ctx.postProd ? ctx.postProd.creations() : []; } catch (e) { return []; } };
  const variantOf = (it, c) => { if (it.variant) return it.variant; const kind = String(c ? c.kind : it.c).split(/\s+/).map(w => (/\d/.test(w) ? w.toUpperCase() : w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())).join(''), f = String(it.f).replace(/\s*\(.*\)$/, '').replace(/ file$| picture| for the Arcade| for printing/gi, '').trim(); return (f.toLowerCase() === kind.toLowerCase() ? kind : kind + '-' + f) + (it.size && it.size !== 'pflx' ? '-' + it.size : ''); };
  // every format that makes a real file here (some 3D formats start their own download and cannot be bundled)
  const UNBUNDLED = /^(STL)/i;
  function choices() { const out = []; creations().forEach(c => Object.keys(c.formats).forEach(f => { if (!UNBUNDLED.test(f)) out.push({ c: c.id, f, title: c.title, kind: c.kind }); })); return out; }
  function suggest() { const items = []; creations().forEach(c => { const fs = Object.keys(c.formats).filter(f => !UNBUNDLED.test(f)); if (c.id === 'project' || !fs.length) return; items.push({ c: c.id, f: fs[0], size: 'pflx' }); if (fs.includes('PDF') && fs[0] !== 'PDF') items.push({ c: c.id, f: 'PDF', size: 'pflx' }); }); items.push({ c: 'project', f: 'Project file', size: 'pflx' }); return items; }
  function add(p) { const b = store(); if (b.presets.length >= 20) return null; const x = { id: uid(), name: String(p.name || 'My bundle').slice(0, 40), pattern: String(p.pattern || DEFAULT_PATTERN).slice(0, 80), items: (p.items || []).slice(0, 24).map(i => ({ c: String(i.c), f: String(i.f), size: SIZES.some(s => s[0] === i.size) ? i.size : 'pflx', ...(i.variant ? { variant: String(i.variant).slice(0, 30) } : {}) })) }; b.presets.push(x); saved(); return x; }
  const remove = id => { const b = store(), i = b.presets.findIndex(p => p.id === id); if (i >= 0) { b.presets.splice(i, 1); saved(); } return i >= 0; };
  function plan(p, n) { const b = store(), cs = creations(), v = n == null ? b.n : n, used = new Set();
    return p.items.map(it => { const c = cs.find(x => x.id === it.c), ok = !!(c && c.formats[it.f]); return { it, c, ok, variant: variantOf(it, c), n: v }; }).map(r => ({ ...r, nameFor: ext => { let nm = bundleName(ctx.vars ? ctx.vars.fill(p.pattern) : p.pattern, { project: projName(), n: r.n, variant: r.variant, ext, bundle: p.name }), k = 2; const dot = nm.lastIndexOf('.'); while (used.has(nm.toLowerCase())) nm = nm.slice(0, dot) + '-' + k++ + nm.slice(dot); used.add(nm.toLowerCase()); return nm; } })); }
  let running = false;
  async function run(id, opt = {}) {
    const b = store(), p = typeof id === 'object' ? id : b.presets.find(x => x.id === id); if (!p) return { ok: false, files: [], skipped: [], note: 'That bundle is not saved in this project.' };
    if (running) return { ok: false, files: [], skipped: [], note: 'A bundle is already exporting.' }; running = true;
    const files = [], skipped = [], rows = plan(p), n = b.n, busy = t => { try { ctx.hud && ctx.hud.busy && ctx.hud.busy(t || null); } catch (e) { /* no shell */ } if (opt.onProgress) opt.onProgress(t); };
    try {
      for (let i = 0; i < rows.length; i++) { const r = rows[i]; if (!r.ok) { skipped.push({ what: r.variant, why: 'not in this project any more' }); continue; }
        busy('Exporting ' + (i + 1) + ' of ' + rows.length + ': ' + r.variant);
        try { const out = await ctx.postProd.export(r.it.c, r.it.f, r.it.size); if (!out || !out.blob) { skipped.push({ what: r.variant, why: out && out.note ? out.note : 'this format exports from its own studio' }); continue; }
          const ext = (/\.([A-Za-z0-9.]+)$/.exec(out.name.replace(/^[^.]*/, '')) || [, 'bin'])[1], name = r.nameFor(ext);
          if (opt.dry) { files.push({ name, bytes: out.blob.size, type: out.blob.type }); continue; }
          if (await ctx.download(name, out.blob)) files.push({ name, bytes: out.blob.size, type: out.blob.type }); else skipped.push({ what: r.variant, why: 'the download was stopped' });
          for (const x of out.extra || []) { const xe = (/\.([A-Za-z0-9]+)$/.exec(x.name) || [, 'bin'])[1]; const xn = r.nameFor(xe); if (await ctx.download(xn, x.blob)) files.push({ name: xn, bytes: x.blob.size, type: x.blob.type }); }
        } catch (e) { skipped.push({ what: r.variant, why: String((e && e.message) || 'it could not be made').slice(0, 120) }); } }
    } finally { running = false; busy(null); }
    if (files.length && !opt.dry) { b.n = n + 1; b.last = { at: Date.now(), id: p.id, n, files: files.map(f => f.name) }; saved(); }
    const note = files.length ? 'Saved ' + files.length + (files.length === 1 ? ' file' : ' files') + ' as version ' + n + (skipped.length ? '. Left out: ' + skipped.map(s => s.what).join(', ') + '.' : '.') : 'Nothing was exported' + (skipped.length ? ': ' + skipped.map(s => s.what + ' (' + s.why + ')').join('; ') : '.');
    return { ok: files.length > 0, n, files, skipped, note };
  }

  if (!document.getElementById('nx-bundles-style')) document.head.append(h('style', { id: 'nx-bundles-style' }, `
:where(.bn){display:grid;gap:12px;min-width:0}
:where(.bn-card){border:1px solid var(--line,#3334);border-radius:10px;padding:10px 12px;display:grid;gap:6px}
:where(.bn-card h4){margin:0;font-size:15px}
:where(.bn-files){margin:0;padding:0;list-style:none;display:grid;gap:2px;font:12px ui-monospace,Menlo,monospace;opacity:.8;overflow-wrap:anywhere}
:where(.bn-row){display:flex;gap:8px;flex-wrap:wrap;align-items:center}
:where(.bn-row button,.bn-row input,.bn-row select){min-height:44px}
:where(.bn-row input[type=text]){flex:1 1 160px;min-width:0}
:where(.bn-pick){display:grid;gap:4px;max-height:260px;overflow:auto}
:where(.bn-pick label){display:flex;gap:8px;align-items:center;min-height:44px}
:where(.bn-pick select){margin-left:auto;min-height:36px;max-width:45%}
`));
  function edit(p, done) {
    const isNew = !p, d = p ? JSON.parse(JSON.stringify(p)) : { name: 'Hand-in bundle', pattern: DEFAULT_PATTERN, items: suggest() }, all = choices(), key = (c, f) => c + '|' + f;
    const body = h('div', { class: 'bn' }), draw = () => { const on = new Map(d.items.map(i => [key(i.c, i.f), i])), rows = plan(d);
      body.replaceChildren(h('h3', null, isNew ? 'New export bundle' : 'Edit bundle'),
        h('div', { class: 'bn-row' }, h('input', { type: 'text', value: d.name, maxLength: 40, 'aria-label': 'Bundle name', onchange: e => { d.name = e.target.value.trim().slice(0, 40) || 'My bundle'; } })),
        h('div', { class: 'bn-pick', role: 'group', 'aria-label': 'What to export' }, all.length ? all.map(ch => { const it = on.get(key(ch.c, ch.f)); return h('label', null, h('input', { type: 'checkbox', checked: !!it, onchange: e => { if (e.target.checked) d.items.push({ c: ch.c, f: ch.f, size: 'pflx' }); else d.items = d.items.filter(i => key(i.c, i.f) !== key(ch.c, ch.f)); draw(); } }), h('span', null, ch.title + ' · ' + ch.f),
          it ? h('select', { 'aria-label': 'Size for ' + ch.title + ' ' + ch.f, onchange: e => { it.size = e.target.value; draw(); } }, SIZES.map(s => h('option', { value: s[0], selected: it.size === s[0] }, s[1]))) : null); }) : [h('p', { class: 'hint nx-empty' }, 'Make something in a studio first, then bundle its exports here.')]),
        h('label', { class: 'bn-row' }, 'File names', h('input', { type: 'text', value: d.pattern, maxLength: 80, 'aria-label': 'File name pattern', onchange: e => { d.pattern = e.target.value.trim() || DEFAULT_PATTERN; draw(); } })),
        h('p', { class: 'hint' }, '{project}, {n} (the version number), {variant}, {date} and {bundle} are filled in for you. Project variables work too: {{name}}.'),
        h('ul', { class: 'bn-files', 'aria-label': 'Names this bundle will use' }, rows.slice(0, 12).map(r => h('li', null, r.nameFor(extGuess(r.it.f))))),
        h('div', { class: 'btns' }, h('button', { class: 'primary', disabled: !d.items.length, onclick: () => { if (isNew) add(d); else { Object.assign(p, { name: d.name, pattern: d.pattern, items: d.items }); saved(); } done(); } }, 'Save bundle'), h('button', { onclick: done }, 'Back'))); };
    draw(); touchTargets(body); ctx.modal(body, { label: 'Export bundle' });
  }
  const extGuess = f => (/png/i.test(f) ? 'png' : /jpg/i.test(f) ? 'jpg' : /pdf/i.test(f) ? 'pdf' : /svg/i.test(f) ? 'svg' : /wav/i.test(f) ? 'wav' : /glb/i.test(f) ? 'glb' : /video/i.test(f) ? 'webm' : /text/i.test(f) ? 'txt' : /project|game file/i.test(f) ? 'nexus.json' : 'file');
  function open() {
    const body = h('div', { class: 'bn' }), status = h('p', { class: 'hint', role: 'status', 'aria-live': 'polite' });
    const draw = () => { const b = store();
      body.replaceChildren(h('h3', null, 'Export bundles'), h('p', { class: 'hint' }, 'Save a set of exports once, then make every file in one press. Files are saved to this device one after another.'),
        h('div', { class: 'bn-row' }, h('label', { class: 'bn-row' }, 'Next version number', h('input', { type: 'number', min: 1, max: 9999, step: 1, value: b.n, style: 'width:6em', 'aria-label': 'Next version number', onchange: e => { b.n = Math.max(1, Math.round(+e.target.value || 1)); saved(); draw(); } }))),
        ...(b.presets.length ? b.presets.map(p => h('div', { class: 'bn-card' }, h('h4', null, p.name), h('ul', { class: 'bn-files' }, plan(p).slice(0, 8).map(r => h('li', { style: r.ok ? null : 'text-decoration:line-through' }, r.nameFor(extGuess(r.it.f)))), p.items.length > 8 ? h('li', null, '+ ' + (p.items.length - 8) + ' more') : null),
          h('div', { class: 'bn-row' }, h('button', { class: 'primary', disabled: running, onclick: async e => { e.target.disabled = true; const r = await run(p.id, { onProgress: t => { status.textContent = t || ''; } }); status.textContent = r.note; ctx.toast(r.note, r.ok ? { ms: 7000 } : { err: true, ms: 8000 }); draw(); } }, 'Export all ' + p.items.length), h('button', { onclick: () => edit(p, open) }, 'Edit'),
            h('button', { onclick: async () => { if (await askConfirm(ctx, 'Remove the bundle “' + p.name + '”? Files you already exported stay where they are.', { title: 'Remove bundle', ok: 'Remove', danger: true })) { remove(p.id); open(); } } }, 'Remove')))) : [h('p', { class: 'hint nx-empty' }, 'No bundles yet. Make one to export several formats at once.')]),
        status, h('div', { class: 'btns' }, b.presets.length < 20 ? h('button', { class: b.presets.length ? '' : 'primary', onclick: () => edit(null, open) }, 'New bundle') : null, h('button', { onclick: ctx.closeModal }, 'Done'))); };
    draw(); touchTargets(body); ctx.modal(body, { label: 'Export bundles' });
  }
  ctx.bundles = { list: () => store().presets, add, remove, run, plan: (id, n) => { const p = typeof id === 'object' ? id : store().presets.find(x => x.id === id); return p ? plan(p, n).map(r => ({ variant: r.variant, ok: r.ok, name: r.nameFor(extGuess(r.it.f)) })) : []; }, suggest, name: bundleName, open, get version() { return store().n; }, set version(v) { store().n = Math.max(1, Math.round(+v || 1)); saved(); } };
  if (ctx.addCommand) ctx.addCommand({ id: 'bundles:open', label: 'Export bundles: several formats at once', run: () => open() });
}
