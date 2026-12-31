// Nexus Studio — photo edits that travel. The Art Studio's live effects (exposure, curves, colour mixer, split toning…)
// also work on pictures in Design, as an editable list that never changes the picture itself. One clipboard is shared:
// Copy edits on an Art layer, Paste edits on a Design picture (or the other way round), or paste on every picture on the page.
// The list format is the same everywhere: [{ id, on, o: { setting: value } }], run top to bottom.
import { h } from './ui.js';
import { ADJUST, FILTERS } from './imagetools.js';

const CLIP_KEY = 'nexus.art.fxclip';            // the same key the Art Studio's Copy edits uses
// filters that make sense on a photo (the outline, glow and shadow ones need a paint colour and belong to Art layers)
const PHOTO_FILTERS = ['sepia', 'gblur', 'sharp', 'noise', 'pix', 'mblur', 'emboss'];
const MAX_SIDE = 1600, CACHE_MAX = 24;

export function initPhotoEdits(ctx) {
  const DEFS = [...ADJUST, ...FILTERS.filter(d => PHOTO_FILTERS.includes(d.id))], def = id => DEFS.find(d => d.id === id);
  const defaults = d => Object.fromEntries(d.ctl.map(c => [c[0], c[4]]));
  const norm = list => (Array.isArray(list) ? list : []).filter(f => f && def(f.id)).slice(0, 12).map(f => ({ id: f.id, on: f.on !== false, o: { ...defaults(def(f.id)), ...(f.o || {}) } }));
  const clip = () => { try { const v = JSON.parse(localStorage.getItem(CLIP_KEY) || 'null'); return Array.isArray(v) ? v : null; } catch (e) { return null; } };
  const setClip = list => { try { localStorage.setItem(CLIP_KEY, JSON.stringify(list || [])); } catch (e) { /* storage full: copy stays for this page only */ } mem = list; };
  let mem = null;
  const editingLook = new Set();   // pictures whose panel is editing the project look (kept across panel redraws)
  const usable = list => norm(list).filter(f => f.on);
  // Art keeps a few looks; offer them here too (they are lists of the same effects)
  const presets = () => { try { return (ctx.art && ctx.art.fxPresets ? ctx.art.fxPresets() : []).filter(p => p && Array.isArray(p.fx)); } catch (e) { return []; } };

  // ---- the project look: one named list of edits kept with the project. Pictures can follow it (linked), so changing
  // the look once changes every picture that follows it, across every page.
  const lookData = () => { const d = ctx.plus && ctx.plus.data; return d && d.look && Array.isArray(d.look.fx) ? d.look : null; };
  const projectLook = () => { const l = lookData(); return l ? norm(l.fx) : []; };
  const setProjectLook = (list, name) => { const d = ctx.plus && ctx.plus.data; if (!d) return false; d.look = { name: String(name || (d.look && d.look.name) || 'Project look').slice(0, 30), fx: norm(list) }; if (ctx.bus) { ctx.bus.emit('changed'); ctx.bus.emit('look-changed'); } return true; };

  // ---- rendering: the edited picture is cached per picture + settings, made at most 1600 px on its long side
  const cache = new Map();
  const keyOf = (src, fx) => { const s = String(src || ''); return s.length + ':' + s.slice(0, 64) + s.slice(-64) + '|' + JSON.stringify(fx); };
  function render(im, src, list) {
    const fx = usable(list); if (!fx.length || !im || !(im.naturalWidth || im.width)) return im;
    const k = keyOf(src, fx); if (cache.has(k)) { const v = cache.get(k); cache.delete(k); cache.set(k, v); return v; }
    const w0 = im.naturalWidth || im.width, h0 = im.naturalHeight || im.height, sc = Math.min(1, MAX_SIDE / Math.max(w0, h0));
    let c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w0 * sc)); c.height = Math.max(1, Math.round(h0 * sc)); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
    for (const f of fx) { try { c = def(f.id).run(c, f.o, '#000000') || c; } catch (e) { /* a bad setting skips that effect */ } }
    cache.set(k, c); while (cache.size > CACHE_MAX) cache.delete(cache.keys().next().value); return c;
  }

  // ---- the panel: list of edits with their sliders, add, looks, copy / paste
  function panel(getList, setList, o = {}) {
    const root = h('div', { class: 'pe-panel' }), EK = o.key || 'one', isEd = () => editingLook.has(EK), setEd = b => b ? editingLook.add(EK) : editingLook.delete(EK);
    const draw = () => { const linked = o.linked && o.linked.get(), look = lookData();
      if (linked) { root.replaceChildren(h('p', { class: 'pe-linked' }, h('b', null, '🔗 Following “' + (look ? look.name : 'Project look') + '”'), h('span', null, look && look.fx.length ? look.fx.filter(f => f.on !== false).map(f => (def(f.id) || {}).name).filter(Boolean).join(' → ') : 'The project look is empty.')),
          h('div', { class: 'pe-btns' }, h('button', { type: 'button', class: 'nx-tool', title: 'Change the project look: every picture that follows it changes too', onclick: () => { setEd(true); o.linked.set(false); setList(projectLook(), false); draw(); } }, 'Edit the look'), h('button', { type: 'button', class: 'nx-tool', title: 'Stop following; keep a copy of the look that you can change on this picture only', onclick: () => { o.linked.set(false); setList(projectLook(), false); draw(); } }, 'Unlink (keep a copy)'))); return; }
      const list = norm(getList()); const cp = clip() || mem;
      const rows = list.map((f, i) => { const d = def(f.id), open = o.openIndex === i;
        const sliders = open ? h('div', { class: 'pe-ctl' }, d.ctl.map(([k, label, lo, hi]) => h('label', { class: 'pe-sl' }, h('span', null, label), h('input', { type: 'range', min: lo, max: hi, step: 1, value: f.o[k], 'aria-label': d.name + ': ' + label,
          oninput: e => { f.o[k] = +e.target.value; e.target.nextSibling.textContent = String(f.o[k]); setList(list, true); }, onchange: () => setList(list, false) }), h('em', null, String(f.o[k]))))) : null;
        return h('div', { class: 'pe-row' + (f.on ? '' : ' off'), role: 'listitem' },
          h('div', { class: 'pe-head' }, h('input', { type: 'checkbox', checked: f.on, 'aria-label': 'Use ' + d.name, onchange: e => { f.on = e.target.checked; setList(list, false); draw(); } }),
            h('button', { type: 'button', class: 'pe-name', 'aria-expanded': String(open), onclick: () => { o.openIndex = open ? -1 : i; draw(); } }, d.name),
            h('button', { type: 'button', class: 'nx-tool pe-x', 'aria-label': 'Move ' + d.name + ' up', disabled: i === 0 || null, onclick: () => { list.splice(i - 1, 0, list.splice(i, 1)[0]); o.openIndex = -1; setList(list, false); draw(); } }, '↑'),
            h('button', { type: 'button', class: 'nx-tool pe-x', 'aria-label': 'Remove ' + d.name, onclick: () => { list.splice(i, 1); o.openIndex = -1; setList(list, false); draw(); } }, '×')), sliders); });
      const add = h('select', { class: 'pe-add', 'aria-label': 'Add an edit', onchange: e => { const id = e.target.value; e.target.value = ''; if (!id) return; if (id.startsWith('look:')) { const p = presets()[+id.slice(5)]; if (p) { setList(norm(p.fx), false); o.openIndex = -1; ctx.toast(p.name + ' applied. Every slider stays editable.'); draw(); } return; }
        const d = def(id); if (!d) return; list.push({ id, on: true, o: defaults(d) }); o.openIndex = list.length - 1; setList(list, false); draw(); } },
        h('option', { value: '' }, 'Add an edit…'), h('optgroup', { label: 'Adjust' }, ADJUST.filter(d => d.ctl.length || d.id === 'auto' || d.id === 'invert').map(d => h('option', { value: d.id }, d.name))),
        h('optgroup', { label: 'Effects' }, DEFS.filter(d => PHOTO_FILTERS.includes(d.id)).map(d => h('option', { value: d.id }, d.name))),
        presets().length ? h('optgroup', { label: 'Looks (replace the list)' }, presets().map((p, i) => h('option', { value: 'look:' + i }, p.name))) : null);
      root.replaceChildren(
        rows.length ? h('div', { class: 'pe-list', role: 'list', 'aria-label': 'Edits, applied top to bottom' }, rows) : h('p', { class: 'hint' }, 'Edits stay editable: the picture itself is never changed.'),
        add,
        h('div', { class: 'pe-btns' },
          list.length ? h('button', { type: 'button', class: 'nx-tool', title: 'Copy these edits. Paste them on another picture here, or on a layer in Art', onclick: () => { setClip(list); ctx.toast('Edits copied. Paste them on another picture, or on an Art layer.'); draw(); } }, 'Copy edits') : null,
          cp && cp.length ? h('button', { type: 'button', class: 'nx-tool', title: 'Replace this picture\'s edits with the copied ones (' + cp.length + ')', onclick: () => { setList(norm(cp), false); o.openIndex = -1; ctx.toast('Edits pasted.'); draw(); } }, 'Paste edits') : null,
          o.pasteAll && cp && cp.length ? h('button', { type: 'button', class: 'nx-tool', title: o.pasteAllTitle || 'Paste on every picture', onclick: () => { const n = o.pasteAll(norm(cp)); ctx.toast(n ? 'Edits pasted on ' + n + ' picture' + (n === 1 ? '' : 's') + '.' : 'No other pictures here.'); } }, o.pasteAllLabel || 'Paste on all') : null,
          o.linked && list.length ? h('button', { type: 'button', class: isEd() ? 'nx-tool primary' : 'nx-tool', title: 'Keep these edits with the project as its look. Pictures that follow the look all change together.', onclick: () => { const nm = look ? look.name : 'Project look'; setEd(false); setProjectLook(list, nm); o.linked.set(true); setList([], false); ctx.toast('Saved as the project look. Pictures that follow it now change together.'); draw(); } }, isEd() ? 'Save the look for all' : 'Save as project look') : null,
          o.linked && look && look.fx.length && !isEd() ? h('button', { type: 'button', class: 'nx-tool', title: 'Follow the project look: when it changes, this picture changes too', onclick: () => { setList([], false); o.linked.set(true); draw(); } }, '🔗 Follow project look') : null,
          list.length ? h('button', { type: 'button', class: 'nx-tool', title: 'Take every edit off this picture', onclick: () => { setList([], false); o.openIndex = -1; draw(); } }, 'Clear') : null));
    };
    draw(); root.redraw = draw; return root;
  }

  ctx.photoEdits = { defs: () => DEFS.slice(), norm, render, panel, projectLook, setProjectLook, lookData, clip: () => clip() || mem, setClip };
}
