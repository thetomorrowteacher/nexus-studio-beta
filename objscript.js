// Nexus Studio — blocks for ONE object. Every object can carry its own small program, edited in its own block
// workspace, with a Blocks <-> JavaScript switch:
//   Blocks      the same toolbox as the main Code tab; object dropdowns gain "this object"
//   JavaScript  the code the blocks make (read-only), or — after "Edit the JavaScript myself" — code you type
// Saved on the object as userData.script = { mode: 'blocks' | 'js', blocks: <Blockly state>, js: '<code that runs>' }
// (in plus.objKeys, so it is saved, copied with the object and shared live). The runtime runs each object's js after the
// main program, with `me` set to that object and "@me" standing for its name. Old saves have no script and are unchanged.
import { h } from './ui.js';
import { askConfirm, touchTargets } from './commands.js';

export const ME = '@me';
export const scriptFor = (code, name) => 'const me = obj(' + JSON.stringify(name) + ');\n' + String(code || '').split('"' + ME + '"').join(JSON.stringify(name)).split("'" + ME + "'").join(JSON.stringify(name));

export function initObjScript(ctx) {
  const { bus } = ctx, Blockly = window.Blockly;
  if (ctx.plus && !ctx.plus.objKeys.includes('script')) ctx.plus.objKeys.push('script');
  const get = o => { const s = o && o.userData.script; return s && typeof s === 'object' ? s : null; };
  const scripted = () => ctx.things().filter(o => { const s = get(o); return s && String(s.js || '').trim(); });
  const set = (o, s) => { if (s && (String(s.js || '').trim() || (s.blocks && s.blocks.blocks))) o.userData.script = s; else delete o.userData.script; bus.emit('prop', o, 'script'); bus.emit('changed', o); };

  if (!document.getElementById('nx-objscript-style')) document.head.append(h('style', { id: 'nx-objscript-style' }, `
:where(#objscript){position:fixed;inset:0;z-index:900;display:flex;flex-direction:column;background:var(--bg,#0b0d18);color:var(--ink,#e6ebff)}
:where(#objscript[hidden]){display:none}
:where(.os-top){display:flex;gap:8px;align-items:center;flex-wrap:wrap;padding:8px 12px;border-bottom:1px solid var(--line,#2a3050)}
:where(.os-top h2){font-size:16px;margin:0 8px 0 0;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:46vw}
:where(.os-top button,.os-top select){min-height:44px}
:where(.os-tabs){display:flex;gap:4px}
:where(.os-tabs button[aria-pressed=true]){outline:2px solid var(--accent,#00d4ff);outline-offset:-2px}
:where(.os-sp){flex:1 1 auto}
:where(.os-body){flex:1 1 auto;min-height:0;position:relative}
:where(.os-blocks){position:absolute;inset:0}
:where(.os-js){position:absolute;inset:0;display:flex;flex-direction:column;gap:8px;padding:12px;box-sizing:border-box}
:where(.os-js textarea){flex:1 1 auto;min-height:0;width:100%;box-sizing:border-box;font:13px/1.5 ui-monospace,Menlo,Consolas,monospace;resize:none;tab-size:2}
:where(.os-js[hidden],.os-blocks[hidden]){display:none}
:where(.os-row){display:flex;gap:8px;flex-wrap:wrap;align-items:center}
:where(.os-row button){min-height:44px}
`));
  const root = h('div', { id: 'objscript', hidden: true, role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Blocks for one object' }); document.body.append(root);
  let ws = null, cur = null, before = null, view = 'blocks', backFocus = null, dirty = false;
  const genCode = () => { try { return ctx.blockApi.gen.workspaceToCode(ws); } catch (e) { return ''; } };
  const state = () => { const s = get(cur) || { mode: 'blocks', blocks: null, js: '' }; return s; };
  function pull() {                                           // the workspace -> the object (while in blocks mode)
    if (!cur || !ws) return; const s = { ...state() }; s.blocks = Blockly.serialization.workspaces.save(ws); if (s.mode !== 'js') { s.mode = 'blocks'; s.js = genCode(); } set(cur, s); dirty = true; }
  function close() {
    if (root.hidden) return; if (ws) { try { pull(); } catch (e) { /* keep what was saved */ } try { ws.dispose(); } catch (e) { /* gone */ } ws = null; }
    const o = cur, a = before, b = o && get(o) ? JSON.parse(JSON.stringify(get(o))) : null;
    if (o && dirty && JSON.stringify(a) !== JSON.stringify(b)) ctx.pushCmd({ undo: () => set(o, a ? JSON.parse(JSON.stringify(a)) : null), redo: () => set(o, b ? JSON.parse(JSON.stringify(b)) : null) });   // the whole visit is one undo step
    else if (o && !dirty) set(o, a);
    root.hidden = true; root.textContent = ''; ctx.blockScope = null; cur = null; window.removeEventListener('keydown', onKey, true);
    try { backFocus && backFocus.focus && backFocus.focus(); } catch (e) { /* gone */ }
  }
  const onKey = e => { if (e.key === 'Escape' && !root.hidden && !document.querySelector('.nx-scrim,.nx-ask') && !/blocklyHtmlInput/.test(e.target.className || '')) { e.preventDefault(); e.stopPropagation(); close(); } };
  function open(target) {
    const o = target || (ctx.getSelected && ctx.getSelected()); if (!o) { ctx.toast('Select an object first, then open its blocks.'); return false; }
    if (!Blockly || !ctx.blockApi) { ctx.toast('Blocks are not ready yet. Try again in a moment.', { err: true }); return false; }
    if (ctx.playing) ctx.stopPlay(); if (!root.hidden) close();
    cur = o; before = get(o) ? JSON.parse(JSON.stringify(get(o))) : null; dirty = false; backFocus = document.activeElement; ctx.blockScope = o.name; view = state().mode === 'js' ? 'js' : 'blocks';
    const blocksEl = h('div', { class: 'os-blocks' }), ta = h('textarea', { spellcheck: false, 'aria-label': 'JavaScript for ' + o.name }), jsNote = h('p', { class: 'hint' }), jsBtns = h('div', { class: 'os-row' }), jsEl = h('div', { class: 'os-js', hidden: true }, jsNote, ta, jsBtns);
    const tabB = h('button', { type: 'button', onclick: () => show('blocks') }, 'Blocks'), tabJ = h('button', { type: 'button', onclick: () => show('js') }, 'JavaScript');
    const others = scripted().filter(x => x !== o);
    const done = h('button', { type: 'button', class: 'primary', onclick: close }, 'Done');
    root.replaceChildren(h('div', { class: 'os-top' }, h('h2', null, 'Blocks for ' + o.name), h('div', { class: 'os-tabs', role: 'group', 'aria-label': 'View' }, tabB, tabJ),
      others.length ? h('select', { 'aria-label': 'Another object with blocks', onchange: e => { const t = ctx.things().find(x => x.uuid === e.target.value); if (t) { ctx.select && ctx.select(t); open(t); } } }, [h('option', { value: '' }, 'Other objects with blocks'), ...others.map(x => h('option', { value: x.uuid }, x.name))]) : null,
      h('span', { class: 'os-sp' }), h('button', { type: 'button', onclick: async () => { if (await askConfirm(ctx, 'Remove all the blocks and code from ' + o.name + '?', { title: 'Clear this object\'s program', ok: 'Clear it', danger: true })) { ws.clear(); set(o, null); dirty = true; ta.value = ''; show('blocks'); } } }, 'Clear'), done),
      h('div', { class: 'os-body' }, blocksEl, jsEl));
    root.hidden = false; window.addEventListener('keydown', onKey, true); touchTargets(root.querySelector('.os-top')); touchTargets(jsBtns);
    ws = Blockly.inject(blocksEl, { toolbox: ctx.blockApi.toolbox(), renderer: 'zelos', theme: ctx.ws && ctx.ws.getTheme ? ctx.ws.getTheme() : undefined, sounds: false, media: './blockly-media/', trashcan: false, grid: { spacing: 24, length: 2, colour: '#283050', snap: true }, zoom: { wheel: true, startScale: .85, maxScale: 1.5, minScale: .4, controls: false }, move: { scrollbars: true, drag: true, wheel: false } });
    const s0 = state(); if (s0.blocks) { Blockly.Events.disable(); try { Blockly.serialization.workspaces.load(s0.blocks, ws); } catch (e) { ctx.toast('Some blocks could not be opened; the JavaScript is still there.', { err: true }); } finally { Blockly.Events.enable(); } }
    ws.addChangeListener(e => { if (e.isUiEvent || !cur) return; pull(); if (view === 'js') fillJs(); });
    const fillJs = () => { const s = state(), own = s.mode === 'js'; ta.readOnly = !own; if (document.activeElement !== ta) ta.value = own ? s.js : genCode();
      jsNote.textContent = own ? 'You are writing this object\'s JavaScript yourself. This is what runs. Use me for this object, for example me.hide().' : 'This is the JavaScript your blocks make. It changes as you change the blocks.';
      jsBtns.replaceChildren(own ? h('button', { type: 'button', onclick: async () => { if (await askConfirm(ctx, 'Go back to blocks? The JavaScript you typed is replaced by what the blocks make.', { title: 'Back to blocks', ok: 'Use the blocks' })) { const x = { ...state(), mode: 'blocks' }; x.js = genCode(); set(o, x); dirty = true; fillJs(); } } }, 'Go back to blocks')
        : h('button', { type: 'button', onclick: () => { const x = { ...state(), mode: 'js', js: genCode() }; set(o, x); dirty = true; fillJs(); ta.focus(); } }, 'Edit the JavaScript myself')); };
    ta.oninput = () => { const s = state(); if (s.mode !== 'js') return; set(o, { ...s, js: ta.value.slice(0, 20000) }); dirty = true; };
    function show(v) { view = v; blocksEl.hidden = v !== 'blocks'; jsEl.hidden = v !== 'js'; tabB.setAttribute('aria-pressed', String(v === 'blocks')); tabJ.setAttribute('aria-pressed', String(v === 'js')); if (v === 'blocks') { Blockly.svgResize(ws); } else fillJs(); }
    show(view); new ResizeObserver(() => { if (ws && !blocksEl.hidden) Blockly.svgResize(ws); }).observe(blocksEl); setTimeout(() => { if (ws) Blockly.svgResize(ws); done.focus(); }, 30);
    return true;
  }
  bus.on('mode', m => { if (m === 'play') close(); }); bus.on('project-loaded', close); bus.on('removed', o => { if (o === cur) { dirty = false; before = get(o); close(); } });
  ctx.objScript = { open, close, get: o => { const s = get(o); return s ? JSON.parse(JSON.stringify(s)) : null; }, setJs: (o, js) => { const a = get(o) ? JSON.parse(JSON.stringify(get(o))) : null, b = { ...(a || { blocks: null }), mode: 'js', js: String(js || '').slice(0, 20000) }; set(o, b); ctx.pushCmd({ undo: () => set(o, a), redo: () => set(o, b) }); return true; },
    list: () => scripted().map(o => ({ name: o.name, mode: get(o).mode, lines: String(get(o).js).split('\n').length })), codeFor: o => { const s = get(o); return s && String(s.js || '').trim() ? scriptFor(s.js, o.name) : ''; }, get isOpen() { return !root.hidden; } };
  if (ctx.addCommand) ctx.addCommand({ id: 'objscript:open', label: 'Blocks for the selected object', studio: 'world', run: () => open() });
  if (ctx.plus && ctx.plus.addStudioButton) ctx.plus.addStudioButton({ id: 'objscript', label: 'Object blocks', title: 'Give the selected object its own blocks or JavaScript', show: here => here === 'world', onclick: () => open() });
  if (ctx.summaryParts) ctx.summaryParts.objscript = () => { const l = ctx.objScript.list(); return l.length ? 'OBJECT PROGRAMS: ' + l.map(x => x.name + ' (' + x.mode + ', ' + x.lines + ' lines)').join(', ') + '.' : ''; };
}
