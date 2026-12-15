// Nexus Studio — project variables: values set once and read by every studio.
//   title        the project name (the same field as the top bar)
//   colours      the brand kit's colours (ctx.project.review.brand.colors when the review pack is there, so there is ONE list)
//   fonts        heading and body font (the font keys Design uses); Video titles and captions use the heading font
//   capColor     colour for new Video titles and captions (optional)
//   bpm          tempo for a new song; changing it can also retime the song you have
//   characters   the cast (Story & World / Character Design entries). Renaming one here also renames it in the script, the
//                character sheet and the storyboard, as ONE step you can undo.
//   custom       your own name/value pairs; any text can use {{name}} through ctx.vars.fill(text)
// Saved in the project as plus.vars (optional: old saves load without it).
import { h } from './ui.js';
import { touchTargets } from './commands.js';

export const VAR_FONTS = { display: ['Display', 'Geist, sans-serif'], clean: ['Clean', 'Geist, system-ui, sans-serif'], serif: ['Serif', 'Georgia, "Times New Roman", serif'], mono: ['Mono', 'ui-monospace, Menlo, Consolas, monospace'], hand: ['Handwritten', '"Comic Sans MS", "Segoe Print", cursive'] };
const HEX = /^#[0-9a-f]{6}$/i, cut = (s, n) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim().slice(0, n);
const esc = s => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export function initVars(ctx) {
  const { bus } = ctx;
  const raw = () => { const d = ctx.plus.data; if (!d.vars || typeof d.vars !== 'object') d.vars = {}; const v = d.vars; v.fonts = v.fonts && typeof v.fonts === 'object' ? v.fonts : {}; v.custom = Array.isArray(v.custom) ? v.custom.filter(x => x && typeof x.k === 'string').slice(0, 40) : []; return v; };
  const brand = () => { const r = ctx.project.review; return r && r.brand && typeof r.brand === 'object' ? r.brand : null; };
  const changed = key => { bus.emit('changed'); bus.emit('vars', key); if (key === 'colors' && brand()) bus.emit('review-changed'); };
  const colors = () => { const b = brand(), l = b && Array.isArray(b.colors) && b.colors.length ? b.colors : raw().colors; return (Array.isArray(l) ? l : []).filter(c => HEX.test(c)).slice(0, 6); };
  const setColors = list => { const l = (Array.isArray(list) ? list : []).filter(c => HEX.test(c)).slice(0, 6).map(c => c.toLowerCase()); const b = brand(); if (b) b.colors = l.slice(); raw().colors = l; changed('colors'); return l; };
  const fontKey = which => { const k = raw().fonts[which === 'body' ? 'body' : 'head']; return VAR_FONTS[k] ? k : null; };
  const fontCss = which => { const k = VAR_FONTS[which] ? which : fontKey(which); return k ? VAR_FONTS[k][1] : null; };
  const bpm = () => { const n = +raw().bpm; return n >= 40 && n <= 220 ? Math.round(n) : null; };
  const lore = () => (ctx.project.lore && Array.isArray(ctx.project.lore.entries) ? ctx.project.lore.entries : []);
  const characters = () => lore().filter(e => e && e.type === 'char').map(e => ({ id: e.id, name: e.name || '' }));
  const title = () => { const el = document.getElementById('proj-name'); return el ? el.value : ''; };
  function get(key) { const v = raw(); if (key === 'title') return title(); if (key === 'colors') return colors(); if (key === 'bpm') return bpm(); if (key === 'fonts') return { head: fontKey('head'), body: fontKey('body') }; if (key === 'capColor') return HEX.test(v.capColor || '') ? v.capColor : null; if (key === 'characters') return characters();
    const c = v.custom.find(x => x.k.toLowerCase() === String(key).toLowerCase()); return c ? c.v : null; }
  function set(key, val) { const v = raw();
    if (key === 'title') { const el = document.getElementById('proj-name'); if (el) { el.value = cut(val, 60) || 'My Project'; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); } }
    else if (key === 'colors') return setColors(val);
    else if (key === 'bpm') { const n = Math.round(+val); if (n >= 40 && n <= 220) v.bpm = n; else delete v.bpm; }
    else if (key === 'fonts') { ['head', 'body'].forEach(w => { if (val && VAR_FONTS[val[w]]) v.fonts[w] = val[w]; else if (val && w in val) delete v.fonts[w]; }); }
    else if (key === 'capColor') { if (HEX.test(val || '')) v.capColor = val.toLowerCase(); else delete v.capColor; }
    else { const k = cut(key, 30).replace(/[{}]/g, ''); if (!k) return null; const i = v.custom.findIndex(x => x.k.toLowerCase() === k.toLowerCase()); if (val == null || val === '') { if (i >= 0) v.custom.splice(i, 1); } else if (i >= 0) v.custom[i].v = cut(val, 200); else if (v.custom.length < 40) v.custom.push({ k, v: cut(val, 200) }); }
    changed(key); return get(key); }
  // {{name}} in any text -> the variable's value (title, bpm, a custom name, or a colour as {{color1}})
  const fill = text => String(text == null ? '' : text).replace(/\{\{\s*([^{}]{1,30})\s*\}\}/g, (m, k) => { const c = /^colou?r\s*(\d)$/i.exec(k); const v = c ? colors()[+c[1] - 1] : get(k.trim()); return v == null || typeof v === 'object' ? m : String(v); });
  // the song follows the tempo variable when asked
  function applyBpm() { const n = bpm(), s = ctx.project.song; if (!n || !s) return false; s.bpm = n; bus.emit('shared-part', 'song'); bus.emit('changed'); return true; }

  /* ---------- rename a character everywhere, as one step ---------- */
  let lastRename = null;
  const parts = () => ({ lore: ctx.project.lore || null, script: ctx.project.script || null, storyboard: ctx.project.storyboard || null });
  const strip = (k, x) => (k && k[0] === '_' ? undefined : x);
  const tell = () => { ['lore', 'script', 'storyboard'].forEach(p => bus.emit('shared-part', p)); ctx._loreTick = (ctx._loreTick || 0) + 1; bus.emit('changed'); bus.emit('vars', 'characters'); };
  function renameCharacter(ref, to) {
    const e = lore().find(x => x && x.type === 'char' && (x.id === ref || String(x.name || '').toLowerCase() === String(ref || '').toLowerCase())), name = cut(to, 80);
    if (!e) return { ok: false, count: 0, note: 'That character is not in the cast.' }; if (!name) return { ok: false, count: 0, note: 'Type the new name first.' };
    const old = String(e.name || '').trim(); if (!old || old === name) return { ok: old === name, count: 0, note: old === name ? 'That is already the name.' : 'This character has no name yet.' };
    const before = JSON.stringify(parts(), strip), re = new RegExp('(^|[^\\p{L}\\p{N}_])' + esc(old) + '(?![\\p{L}\\p{N}_])', 'giu'); let count = 0;
    const swap = s => (typeof s === 'string' && s ? s.replace(re, (m, pre) => { count++; const hit = m.slice(pre.length); return pre + (hit === hit.toUpperCase() && hit !== hit.toLowerCase() ? name.toUpperCase() : name); }) : s);
    e.name = name; count++;
    lore().forEach(x => { if (!x || x === e) return; if (typeof x.body === 'string') x.body = swap(x.body); if (x.fields && typeof x.fields === 'object') Object.keys(x.fields).forEach(k => { x.fields[k] = swap(x.fields[k]); }); });
    if (typeof e.body === 'string') e.body = swap(e.body);
    const sc = ctx.project.script; if (sc && Array.isArray(sc.lines)) sc.lines.forEach(l => { if (l) l.text = swap(l.text); });
    const sb = ctx.project.storyboard; if (sb && Array.isArray(sb.panels)) sb.panels.forEach(p => { if (p) { p.action = swap(p.action); p.dialogue = swap(p.dialogue); } });
    lastRename = { before, from: old, to: name, id: e.id }; tell();
    return { ok: true, count, from: old, to: name, note: 'Renamed ' + old + ' to ' + name + ' in ' + count + (count === 1 ? ' place.' : ' places.') };
  }
  function undoRename() { if (!lastRename) return false; let b; try { b = JSON.parse(lastRename.before); } catch (e) { return false; }
    ['lore', 'script', 'storyboard'].forEach(p => { if (b[p]) ctx.project[p] = b[p]; }); const r = lastRename; lastRename = null; tell(); ctx.toast('Back to “' + r.from + '”.'); return true; }

  /* ---------- the panel ---------- */
  if (!document.getElementById('nx-vars-style')) document.head.append(h('style', { id: 'nx-vars-style' }, `
:where(.vr){display:grid;gap:14px;min-width:0}
:where(.vr h4){margin:0 0 6px;font-size:13px;letter-spacing:.04em;text-transform:uppercase;opacity:.75}
:where(.vr-row){display:flex;gap:8px;align-items:center;flex-wrap:wrap}
:where(.vr-row input,.vr-row select,.vr-row button){min-height:44px}
:where(.vr-row input[type=text]){flex:1 1 140px;min-width:0}
:where(.vr-row input[type=color]){width:44px;padding:2px}
:where(.vr-row label){display:flex;gap:6px;align-items:center}
:where(.vr-list){display:grid;gap:6px}
`));
  function open() {
    const body = h('div', { class: 'vr' }); const draw = () => {
      const v = raw(), cols = colors(), cast = characters();
      const fontSel = (w, label) => h('label', null, label, h('select', { 'aria-label': label, onchange: e => set('fonts', { [w]: e.target.value }) }, [h('option', { value: '' }, 'Studio default'), ...Object.entries(VAR_FONTS).map(([k, f]) => h('option', { value: k, selected: fontKey(w) === k }, f[0]))]));
      body.replaceChildren(h('h3', null, 'Project variables'), h('p', { class: 'hint' }, 'Set these once. Design, Art, Sound, Video, Script and Storyboard read them.'),
        h('section', null, h('h4', null, 'Title'), h('div', { class: 'vr-row' }, h('input', { type: 'text', value: title(), maxLength: 60, 'aria-label': 'Project title', onchange: e => set('title', e.target.value) }))),
        h('section', null, h('h4', null, 'Colours'), h('div', { class: 'vr-row' }, cols.map((c, i) => h('span', { class: 'vr-row' }, h('input', { type: 'color', value: c, 'aria-label': 'Project colour ' + (i + 1), onchange: e => { const l = colors(); l[i] = e.target.value; setColors(l); } }), h('button', { 'aria-label': 'Remove colour ' + (i + 1), onclick: () => { const l = colors(); l.splice(i, 1); setColors(l); draw(); } }, 'Remove'))),
          cols.length < 6 ? h('button', { onclick: () => { setColors([...colors(), '#40e0ff']); draw(); } }, 'Add a colour') : null), h('p', { class: 'hint' }, 'The same colours as the brand kit. They appear first in the Design and Art swatches.'),
          h('div', { class: 'vr-row' }, h('label', null, 'New titles and captions in Video', h('input', { type: 'color', value: get('capColor') || '#ffffff', 'aria-label': 'Colour for new titles and captions', onchange: e => set('capColor', e.target.value) })), get('capColor') ? h('button', { onclick: () => { set('capColor', null); draw(); } }, 'Use white') : null)),
        h('section', null, h('h4', null, 'Fonts'), h('div', { class: 'vr-row' }, fontSel('head', 'Headings and titles'), fontSel('body', 'Body text'))),
        h('section', null, h('h4', null, 'Tempo'), h('div', { class: 'vr-row' }, h('label', null, 'BPM', h('input', { type: 'number', min: 40, max: 220, step: 1, value: bpm() || '', placeholder: '100', 'aria-label': 'Beats per minute', style: 'width:6em', onchange: e => { set('bpm', e.target.value); draw(); } })),
          bpm() && ctx.project.song && ctx.project.song.bpm !== bpm() ? h('button', { onclick: () => { if (applyBpm()) ctx.toast('The song now plays at ' + bpm() + ' BPM.'); draw(); } }, 'Use it in the song I have (' + ctx.project.song.bpm + ' now)') : null), h('p', { class: 'hint' }, 'A new song starts at this tempo.')),
        h('section', null, h('h4', null, 'Characters'), cast.length ? h('div', { class: 'vr-list' }, cast.map(c => { const inp = h('input', { type: 'text', value: c.name, maxLength: 80, 'aria-label': 'Name of ' + (c.name || 'character') }); return h('div', { class: 'vr-row' }, inp, h('button', { onclick: () => { const r = renameCharacter(c.id, inp.value); ctx.toast(r.note, r.ok ? {} : { err: true }); draw(); } }, 'Rename everywhere')); })) : h('p', { class: 'hint nx-empty' }, 'No characters yet. Add them in Character Design or Story & World.'),
          lastRename ? h('div', { class: 'vr-row' }, h('button', { onclick: () => { undoRename(); draw(); } }, 'Undo: ' + lastRename.from + ' → ' + lastRename.to)) : null, h('p', { class: 'hint' }, 'Renaming changes the script, the character sheet and the storyboard in one step.')),
        h('section', null, h('h4', null, 'Your own'), h('div', { class: 'vr-list' }, v.custom.map(c => h('div', { class: 'vr-row' }, h('input', { type: 'text', value: c.k, maxLength: 30, 'aria-label': 'Variable name', style: 'flex:0 1 150px', onchange: e => { const nk = cut(e.target.value, 30).replace(/[{}]/g, ''); if (nk) { c.k = nk; changed(nk); } draw(); } }), h('input', { type: 'text', value: c.v, maxLength: 200, 'aria-label': 'Value of ' + c.k, onchange: e => { c.v = cut(e.target.value, 200); changed(c.k); } }), h('button', { 'aria-label': 'Remove ' + c.k, onclick: () => { set(c.k, null); draw(); } }, 'Remove')))),
          h('div', { class: 'vr-row' }, v.custom.length < 40 ? h('button', { onclick: () => { let n = 1; while (v.custom.some(x => x.k === 'name' + n)) n++; set('name' + n, 'value'); draw(); } }, 'Add a variable') : null), h('p', { class: 'hint' }, 'Write {{name}} in export names and bundles to use one.')),
        h('div', { class: 'btns' }, h('button', { class: 'primary', onclick: ctx.closeModal }, 'Done')));
    };
    draw(); touchTargets(body); ctx.modal(body, { label: 'Project variables' });
  }
  ctx.vars = { get, set, all: () => ({ title: title(), colors: colors(), fonts: get('fonts'), capColor: get('capColor'), bpm: bpm(), characters: characters(), custom: raw().custom.map(c => ({ ...c })) }), colors, setColors, fontKey, fontCss, bpm, applyBpm, characters, renameCharacter, undoRename, canUndoRename: () => !!lastRename, fill, open, fonts: VAR_FONTS };
  if (ctx.addCommand) { ctx.addCommand({ id: 'vars:open', label: 'Project variables (colours, fonts, tempo, names)', run: () => open() }); ctx.addCommand({ id: 'vars:undo-rename', label: 'Undo character rename', run: () => { if (!undoRename()) ctx.toast('No rename to undo.'); } }); }
  if (ctx.plus && ctx.plus.addStudioButton) ctx.plus.addStudioButton({ id: 'vars', label: 'Variables', title: 'Project variables: colours, fonts, tempo and names every studio reads', show: here => ['prehome', 'design', 'sound', 'video', 'script', 'storyboard', 'chardesign', 'story'].includes(here), onclick: () => open() });
  if (ctx.summaryParts) ctx.summaryParts.vars = () => { const a = ctx.vars.all(); return 'PROJECT VARIABLES: colours ' + (a.colors.join(' ') || 'none') + '; tempo ' + (a.bpm || 'not set') + '; characters ' + (a.characters.map(c => c.name).join(', ') || 'none') + (a.custom.length ? '; ' + a.custom.map(c => c.k + '=' + c.v).join(', ') : ''); };
}
