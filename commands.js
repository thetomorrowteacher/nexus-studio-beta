// Nexus Studio — the glue every studio shares: commands (ctx.cmd), one undo/redo (ctx.history), in-page questions
// (askConfirm / askPrompt, which use the shell's ctx.confirm / ctx.prompt when they exist), a snapshot undo stack for
// studios that keep their work as plain data, the "AI · Send to · Export" end of a tool bar, and the project summary.
import { h } from './ui.js';

const STUDIOS = [['world', '3D & Games'], ['board', 'Whiteboard'], ['storyboard', 'Storyboard'], ['story', 'Story & World'], ['chars', 'Character Design'], ['script', 'Script'], ['design', 'Design'], ['art', 'Art'], ['sound', 'Sound'], ['video', 'Video'], ['arcade', 'Arcade'], ['prehome', 'Pre-Production'], ['post', 'Post-Production']];
export const studioName = id => (STUDIOS.find(s => s[0] === id) || [id, id])[1];
export const curStudio = ctx => { const p = document.body.dataset.page; return p === 'prehome' || p === 'post' ? p : ctx.studio || p || 'world'; };
const editable = t => !!t && (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable);
const clip = (s, n) => { s = String(s ?? ''); return s.length > n ? s.slice(0, n - 1) + '…' : s; };

/* ---------- questions (never the browser's own confirm / prompt: the platform refuses them) ---------- */
function ask(build) {
  return new Promise(res => {
    const back = document.activeElement; let done = false;
    const close = v => { if (done) return; done = true; scrim.remove(); window.removeEventListener('keydown', key, true); try { back && back.focus && back.focus(); } catch (e) { /* gone */ } res(v); };
    const card = h('div', { class: 'nx-ask-card', role: 'dialog', 'aria-modal': 'true' }), scrim = h('div', { class: 'nx-ask', onpointerdown: e => { if (e.target === scrim) close(null); } }, card);
    const key = e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(null); } else if (e.key === 'Tab') { const f = [...card.querySelectorAll('button,input,textarea')]; if (!f.length) return; const i = f.indexOf(document.activeElement); e.preventDefault(); e.stopPropagation(); f[(i + (e.shiftKey ? -1 : 1) + f.length) % f.length].focus(); } else if (!card.contains(e.target)) e.stopPropagation(); };
    window.addEventListener('keydown', key, true); card.addEventListener('keydown', e => e.stopPropagation());
    const first = build(card, close); (document.body).append(scrim); (first || card.querySelector('button')).focus();
  });
}
// Keeps every control in a dialog body at least 44px tall (touch target), also after the body redraws itself.
export function touchTargets(body) { const fit = () => body.querySelectorAll('button,select,input:not([type=checkbox]):not([type=range]):not([type=color]):not([type=radio]),summary').forEach(b => { if (!b.dataset.tiny && !b.style.minHeight) b.style.minHeight = '44px'; }); fit(); try { new MutationObserver(fit).observe(body, { childList: true, subtree: true }); } catch (e) { /* older browsers: the first pass is enough */ } return body; }
export function askConfirm(ctx, message, o = {}) {
  if (typeof ctx.confirm === 'function') return Promise.resolve(ctx.confirm(message, o)).then(Boolean, () => false);
  return ask((card, close) => { const ok = h('button', { class: o.danger ? 'danger' : 'primary', onclick: () => close(true) }, o.ok || 'OK');
    card.append(o.title ? h('h3', null, o.title) : null, h('p', null, message), h('div', { class: 'btns' }, ok, h('button', { onclick: () => close(false) }, o.cancel || 'Cancel'))); return ok; }).then(v => v === true);
}
export function askPrompt(ctx, title, o = {}) {
  if (typeof ctx.prompt === 'function') return Promise.resolve(ctx.prompt(title, o)).then(v => v == null ? null : String(v), () => null);
  return ask((card, close) => { const inp = h(o.multiline ? 'textarea' : 'input', { class: 'nx-prompt-input', maxlength: o.maxLength || 400, placeholder: o.placeholder || '', 'aria-label': o.label || title, value: o.value || '' }); if (o.multiline) inp.rows = 4; else inp.type = 'text';
    inp.addEventListener('keydown', e => { if (e.key === 'Enter' && (!o.multiline || e.ctrlKey || e.metaKey)) { e.preventDefault(); close(inp.value); } });
    card.append(h('h3', null, title), o.label ? h('p', null, o.label) : null, inp, h('div', { class: 'btns' }, h('button', { class: 'primary', onclick: () => close(inp.value) }, o.ok || 'OK'), h('button', { onclick: () => close(null) }, 'Cancel'))); setTimeout(() => inp.select && inp.select(), 0); return inp; });
}

/* ---------- small popover menu: rows = [{ label, hint, icon, run, disabled } | '-' | { head }] ---------- */
export function popMenu(anchor, rows, o = {}) {
  document.querySelectorAll('.nx-menu.nx-pop').forEach(m => m.remove()); if (!rows.length) return null;
  const m = h('div', { class: 'nx-menu nx-pop', role: 'menu' }, rows.map(r => r === '-' ? h('hr') : r.head ? h('div', { class: 'nx-menu-head' }, r.head) : h('button', { role: 'menuitem', disabled: !!r.disabled, onclick: () => { close(); r.run && r.run(); } }, h('span', null, r.label), r.hint ? h('small', null, r.hint) : null)));
  const close = () => { m.remove(); document.removeEventListener('pointerdown', away, true); window.removeEventListener('keydown', key, true); if (anchor && anchor.focus && !o.at) anchor.focus(); };
  const away = e => { if (!m.contains(e.target)) close(); }, key = e => { if (e.key === 'Escape') { e.stopPropagation(); close(); } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); const b = [...m.querySelectorAll('button:not(:disabled)')]; const i = b.indexOf(document.activeElement); (b[(i + (e.key === 'ArrowDown' ? 1 : -1) + b.length) % b.length] || b[0])?.focus(); } };
  (anchor?.ownerDocument || document).body.append(m);
  const r = o.at ? { left: o.at[0], right: o.at[0], top: o.at[1], bottom: o.at[1] } : anchor.getBoundingClientRect(), w = m.offsetWidth, hh = m.offsetHeight;
  m.style.left = Math.max(6, Math.min(innerWidth - w - 6, o.at ? r.left : r.right - w)) + 'px'; m.style.top = (r.bottom + hh + 8 > innerHeight ? Math.max(6, r.top - hh - 4) : r.bottom + 4) + 'px';
  setTimeout(() => { document.addEventListener('pointerdown', away, true); window.addEventListener('keydown', key, true); m.querySelector('button:not(:disabled)')?.focus(); }, 0); return m;
}

/* ---------- snapshot undo for a studio whose work is plain JSON ----------
   const stack = snapStack(ctx, 'storyboard', { get: () => S, set: s => { S = s; ctx.project.storyboard = S; redraw(); } });
   stack.reset() after loading; stack.commit() AFTER every change that should be one undo step. */
export function snapStack(ctx, studio, { get, set, depth = 60, maxBytes = 24e6, ownKeys = false }) {
  let u = [], r = [], last = null; const snap = () => { try { return JSON.stringify(get()); } catch (e) { return null; } };
  const trim = () => { let n = 0; for (const s of u) n += s.length; while (u.length > 1 && (u.length > depth || n > maxBytes)) n -= u.shift().length; };
  const tell = () => ctx.history && ctx.history.changed(studio);
  const st = {
    reset() { u = []; r = []; last = snap(); tell(); },
    commit() { const now = snap(); if (now == null || now === last) return false; if (last != null) { u.push(last); trim(); } r = []; last = now; tell(); return true; },
    undo() { if (!u.length) return false; const now = snap(); if (now != null && now !== last) { u.push(last); last = now; } const s = u.pop(); r.push(last); last = s; set(JSON.parse(s)); tell(); ctx.bus.emit('changed'); return true; },
    redo() { if (!r.length) return false; const s = r.pop(); u.push(last); last = s; set(JSON.parse(s)); tell(); ctx.bus.emit('changed'); return true; },
    canUndo: () => u.length > 0, canRedo: () => r.length > 0,
  };
  ctx.history && ctx.history.register(studio, { undo: st.undo, redo: st.redo, canUndo: st.canUndo, canRedo: st.canRedo, ownKeys }); return st;
}

/* ---------- the right end of every studio tool bar: AI slot · Send to · Export ----------
   toolTail(ctx, 'design', { onExport: () => …, exportLabel: 'Export', sendItem: () => library item id or null }) → [nodes] */
export function toolTail(ctx, studio, o = {}) {
  const send = h('button', { class: 'nx-send', 'aria-haspopup': 'menu', title: 'Send this work to another studio', onclick: () => ctx.library ? ctx.library.sendMenu(send, studio, o.sendItem && o.sendItem()) : ctx.toast('Nothing to send yet.') }, 'Send to');
  const exp = o.onExport ? h('button', { class: 'nx-export', title: (o.exportTitle || 'Save this to your device') + ' (Ctrl/Cmd+E)', onclick: () => o.onExport() }, o.exportLabel || 'Export') : null;
  if (o.onExport && ctx.addCommand) ctx.addCommand({ id: 'export:' + studio, label: (o.exportLabel || 'Export') + ' from ' + studioName(studio), studio, run: () => o.onExport() });
  const pr = h('button', { class: 'nx-prompt', title: 'Prompt Designer: build a prompt for an AI tool and save it as .md', onclick: () => ctx.prompts ? ctx.prompts.open({ studio }) : null }, 'Prompt');
  return [h('span', { class: 'nx-tail-gap', style: 'flex:1 1 auto' }), h('span', { class: 'nx-slot', 'data-slot': 'ai' }), pr, send, exp];
}

export function initCommands(ctx) {
  const { bus, $ } = ctx;
  if (!('studio' in ctx)) { let forced; Object.defineProperty(ctx, 'studio', { configurable: true, enumerable: true, get: () => forced || document.body.dataset.page || 'world', set: v => { forced = v; } }); }
  if (!document.getElementById('nx-c-style')) document.head.append(h('style', { id: 'nx-c-style', textContent: CSS }));

  /* commands */
  const commands = ctx.commands = new Map();
  ctx.addCommand = c => { if (!c || !c.id) return; commands.set(c.id, { studio: '*', safe: true, ...c }); };
  ctx.cmd = (id, arg) => { const c = commands.get(id); if (!c) return false; if (c.enabled && !c.enabled()) return false; try { const r = c.run(arg); if (r && r.catch) r.catch(e => ctx.log('error', e.message || String(e))); return r === undefined ? true : r; } catch (e) { ctx.log('error', e.message || String(e)); return false; } };

  /* history: one undo and redo that goes to whichever studio is open */
  const stacks = {}; let tick = 0;
  const worldStack = { undo: () => ctx.undo(), redo: () => ctx.redo(), canUndo: () => ctx.canUndo ? ctx.canUndo() : true, canRedo: () => ctx.canRedo ? ctx.canRedo() : true, ownKeys: true };
  const stackOf = id => id === 'world' ? worldStack : stacks[id];
  const state = () => { const id = curStudio(ctx), s = stackOf(id); return { studio: id, canUndo: !!(s && s.canUndo && s.canUndo()), canRedo: !!(s && s.canRedo && s.canRedo()) }; };
  const emit = () => { if (tick) return; tick = setTimeout(() => { tick = 0; bus.emit('history', state()); }, 0); };
  ctx.history = {
    register(id, api) { stacks[id] = api; emit(); }, changed() { emit(); }, state,
    undo() { const s = stackOf(curStudio(ctx)); if (!s || (s.canUndo && !s.canUndo())) { ctx.toast('Nothing to undo here.'); return false; } s.undo(); emit(); return true; },
    redo() { const s = stackOf(curStudio(ctx)); if (!s || (s.canRedo && !s.canRedo())) { ctx.toast('Nothing to redo here.'); return false; } s.redo(); emit(); return true; },
  };
  bus.on('changed', emit); bus.on('project-loaded', emit); bus.on('studio', emit);
  new MutationObserver(emit).observe(document.body, { attributes: true, attributeFilter: ['data-page'] });

  /* built-in commands */
  const add = ctx.addCommand;
  add({ id: 'undo', label: 'Undo', keys: 'Ctrl+Z', icon: 'undo', run: () => ctx.history.undo(), enabled: () => state().canUndo });
  add({ id: 'redo', label: 'Redo', keys: 'Ctrl+Shift+Z', icon: 'redo', run: () => ctx.history.redo(), enabled: () => state().canRedo });
  add({ id: 'save', label: 'Save project file', keys: 'Ctrl+S', icon: 'save', run: () => $('btn-save')?.click() });
  add({ id: 'export', label: 'Export from this studio', keys: 'Ctrl+E', icon: 'export', run: () => { const id = curStudio(ctx); if (commands.has('export:' + id)) return ctx.cmd('export:' + id); if (id === 'world') return $('btn-export')?.click(); ctx.toast('This studio has nothing to export. Use Send to instead.'); } });
  add({ id: 'tray', label: 'Open or close the asset tray', keys: 'Shift+A', icon: 'tray', run: () => ctx.library && ctx.library.toggleTray() });
  add({ id: 'keys', label: 'Keyboard shortcuts', keys: '?', icon: 'keys', run: () => typeof ctx.shortcuts === 'function' ? ctx.shortcuts() : shortcutsFallback() });
  add({ id: 'home', label: 'Go to Home', run: () => ctx.homePage && ctx.homePage() });
  add({ id: 'run', label: 'Run the world or game', studio: 'world', keys: '', run: () => ctx.startPlay() });
  add({ id: 'stop', label: 'Stop playing', studio: 'world', keys: 'Esc', run: () => ctx.stopPlay() });
  add({ id: 'mode2d', label: 'Switch to the 2D game editor', studio: 'world', run: () => { ctx.goStudio('world'); ctx.setMode2d(true); } });
  add({ id: 'mode3d', label: 'Switch to the 3D world', studio: 'world', run: () => { ctx.goStudio('world'); ctx.setMode2d(false); } });
  add({ id: 'duplicate', label: 'Duplicate the selected object', studio: 'world', keys: 'Ctrl+D', run: () => ctx.duplicate() });
  add({ id: 'lessons', label: 'Start a lesson', run: () => ctx.openLessons ? ctx.openLessons() : ctx.homePage && ctx.homePage() });
  STUDIOS.filter(s => s[0] !== 'prehome' && s[0] !== 'post').forEach(([id, name]) => add({ id: 'go:' + id, label: 'Go to ' + name, run: () => ctx.goStudio(id) }));

  function shortcutsFallback() {
    const here = curStudio(ctx), rows = [...commands.values()].filter(c => c.keys && (c.studio === '*' || c.studio === here));
    const col = (title, list) => h('div', null, h('h4', null, title), h('dl', { class: 'nx-keys' }, list.map(c => [h('dt', null, h('kbd', { class: 'nx-kbd' }, c.keys.replace('Ctrl', /Mac|iPhone|iPad/.test(navigator.platform) ? 'Cmd' : 'Ctrl'))), h('dd', null, c.label)])));
    ctx.modal(h('div', null, h('h3', null, 'Keyboard shortcuts'), h('div', { class: 'nx-keys-cols' }, col('Everywhere', rows.filter(c => c.studio === '*')), col(studioName(here), rows.filter(c => c.studio !== '*'))), h('div', { class: 'btns' }, h('button', { class: 'primary', onclick: () => ctx.closeModal() }, 'Close'))));
  }

  /* shared keys. Ctrl/Cmd+K belongs to Copilot (ai.js listens in the capture phase) and is never handled here. */
  window.addEventListener('keydown', e => {
    if (e.defaultPrevented) return; const mod = e.ctrlKey || e.metaKey, k = (e.key || '').toLowerCase(), ed = editable(e.target);
    if (document.querySelector('.nx-ask')) return;
    if (mod && k === 's') { e.preventDefault(); ctx.cmd('save'); return; }
    if (mod && k === 'e' && !e.shiftKey && !e.altKey) { e.preventDefault(); ctx.cmd('export'); return; }
    if (ed || e.target.closest?.('#blockly,.blocklyWidgetDiv')) return;
    if (!mod && !e.altKey && e.shiftKey && k === 'a') { e.preventDefault(); ctx.cmd('tray'); return; }
    if (!mod && !e.altKey && e.key === '?') { e.preventDefault(); ctx.cmd('keys'); return; }
    const id = curStudio(ctx), s = stackOf(id); if (!s || s.ownKeys) return;      // studios with their own undo keys keep them
    if (mod && k === 'z') { e.preventDefault(); e.shiftKey ? ctx.history.redo() : ctx.history.undo(); } else if (mod && k === 'y') { e.preventDefault(); ctx.history.redo(); }
  });

  /* body.is-drawing while a pointer is down on a canvas: the shell pauses endless animations */
  document.addEventListener('pointerdown', e => { if (e.target.closest && e.target.closest('canvas') && e.target.closest('.studio,#board,#viewport')) document.body.classList.add('is-drawing'); }, true);
  const up = () => document.body.classList.remove('is-drawing'); window.addEventListener('pointerup', up, true); window.addEventListener('pointercancel', up, true); window.addEventListener('blur', up);

  /* status bar: studios call ctx.status(id, [{k, v}]); it goes to the shell's ctx.hud.status when that exists */
  ctx.status = (id, list) => { try { if (ctx.hud && typeof ctx.hud.status === 'function') return ctx.hud.status(id, list); } catch (e) { /* shell not ready */ }
    const el = document.querySelector((id === 'world' ? '#viewport' : '#' + id) + ' .nx-status'); if (!el) return; el.replaceChildren(...(list || []).map(r => h('span', { class: 'nx-readout' }, h('b', null, r.k), h('span', null, String(r.v))))); };

  /* project summary: plain text for Copilot, critique and the Class Hub */
  const parts = {
    world: () => { const t = ctx.things(); const by = {}; t.forEach(o => { const k = o.userData.role && o.userData.role !== 'none' ? o.userData.role : (o.userData.assetId || 'model'); by[k] = (by[k] || 0) + 1; });
      return 'WORLD (' + (ctx.settings.mode2d ? '2D side view' : '3D') + ', sky ' + ctx.settings.sky + '): ' + t.length + ' objects. ' + Object.entries(by).sort((a, b) => b[1] - a[1]).slice(0, 14).map(([k, n]) => n + ' ' + k).join(', ') + '. Names: ' + clip(t.slice(0, 30).map(o => o.name).join(', '), 400) + (ctx.game2d && ctx.settings.mode2d ? '\n' + ctx.game2d.summary() : '') + '\nCODE: ' + clip((ctx.getCode ? (() => { try { return ctx.getCode(); } catch (e) { return ''; } })() : '') || '(none)', 700); },
    script: () => { const l = ctx.project.script && ctx.project.script.lines || []; return 'SCRIPT (' + l.length + ' lines): ' + (l.length ? clip(l.map(x => (x.type === 'character' ? String(x.text || '').toUpperCase() + ':' : x.text) || '').join('\n'), 1400) : '(empty)'); },
    storyboard: () => { const p = ctx.project.storyboard && ctx.project.storyboard.panels || []; return 'STORYBOARD (' + p.length + ' panels): ' + (p.length ? clip(p.map((x, i) => (i + 1) + '. ' + [x.shot, x.cam, x.action, x.dialogue ? '"' + x.dialogue + '"' : '', (x.dur || 3) + 's'].filter(Boolean).join(' | ')).join('\n'), 900) : '(empty)'); },
    story: () => { const L = ctx.project.lore; if (!L) return 'STORY & WORLD: (empty)'; const e = Array.isArray(L.entries) ? L.entries : Array.isArray(L.items) ? L.items : []; return 'STORY & WORLD: ' + clip(e.map(x => (x.type || x.kind || '') + ' ' + (x.name || x.title || '')).join('; ') || JSON.stringify(L).slice(0, 300), 500); },
    chars: () => { let c = []; try { c = ctx.characters && ctx.characters.list ? (typeof ctx.characters.list === 'function' ? ctx.characters.list() : ctx.characters.list) : []; } catch (e) { c = []; } return 'CHARACTERS: ' + (c.length ? clip(c.map(x => x.name + (x.role ? ' (' + x.role + ')' : '')).join(', '), 300) : '(none)'); },
    board: () => { const b = ctx.project.board; const it = b && (b.items || b.things || b.notes) || []; return 'WHITEBOARD: ' + (Array.isArray(it) ? it.length + ' items. ' + clip(it.map(x => x.text || x.t || '').filter(s => typeof s === 'string' && s.trim()).slice(0, 20).join(' / '), 400) : b ? 'has work' : '(empty)'); },
    design: () => { const d = ctx.project.design; const pg = d && d.pages || []; return 'DESIGN (' + pg.length + ' pages' + (d && d.w ? ', ' + d.w + 'x' + d.h : '') + '): ' + clip(pg.map((p, i) => 'page ' + (i + 1) + ': ' + (p.items || []).filter(x => x.t === 'text' || x.text).map(x => '"' + clip(x.text, 60) + '"').join(', ')).join('; ') || '(empty)', 600); },
    art: () => { const a = ctx.project.art; return 'ART: ' + (a ? ((a.frames && a.frames.length) || 1) + ' frames, ' + ((a.layers && a.layers.length) || (a.frames && a.frames[0] && a.frames[0].layers && a.frames[0].layers.length) || 0) + ' layers' + (a.w ? ', ' + a.w + 'x' + a.h : '') : '(empty)'); },
    sound: () => { try { if (ctx.sound && ctx.sound.summary) return 'SOUND: ' + clip(ctx.sound.summary(), 500); } catch (e) { /* below */ } const s = ctx.project.song; return 'SOUND: ' + (s ? (s.bpm || '?') + ' bpm' + (s.patterns ? ', ' + s.patterns.length + ' patterns' : '') : '(empty)'); },
    video: () => { try { if (ctx.video && ctx.video.summary) return 'VIDEO: ' + clip(ctx.video.summary(), 600); } catch (e) { /* below */ } const v = ctx.project.video; return 'VIDEO: ' + (v && v.clips ? v.clips.length + ' clips' : '(empty)'); },
    lessons: () => { let d = []; try { d = JSON.parse(localStorage.getItem('nexus.learn.done') || '[]'); } catch (e) { d = []; } return 'LESSONS DONE: ' + (Array.isArray(d) ? d.length : Object.keys(d || {}).length); },
  };
  ctx.summaryParts = parts;
  ctx.summary = part => { const one = id => { try { return parts[id] ? parts[id]() : ''; } catch (e) { return ''; } };
    if (part && parts[part]) return clip(one(part), 4000);
    return clip(['PROJECT: ' + ($('proj-name')?.value || 'Untitled') + ' · open studio: ' + studioName(curStudio(ctx)), ...Object.keys(parts).map(one)].filter(Boolean).join('\n'), 4000); };
}

// Fallback looks for the pieces this workstream draws. Every selector is wrapped in :where() so the shell's hud.css wins.
const CSS = `
:where(.nx-ask){position:fixed;inset:0;z-index:1000;display:grid;place-items:center;background:rgba(2,4,16,.6);padding:16px}
:where(.nx-ask-card){background:var(--s1,#101322);color:var(--tx,#e6ebff);border:1px solid var(--line2,#33406a);border-radius:14px;padding:18px 20px;width:min(440px,100%);box-shadow:0 16px 48px rgba(2,4,16,.6)}
:where(.nx-ask-card h3){margin:0 0 8px;font-size:16px}:where(.nx-ask-card p){margin:0 0 12px;color:var(--dim,#a3add0);font-size:13px;line-height:1.45}
:where(.nx-ask-card .nx-prompt-input){width:100%;box-sizing:border-box;margin:0 0 12px;padding:9px 10px;background:var(--s3,#1c2238);color:inherit;border:1px solid var(--line2,#33406a);border-radius:6px;font:inherit}
:where(.nx-ask-card .btns){display:flex;gap:8px;justify-content:flex-end}
:where(.nx-menu.nx-pop){position:fixed;z-index:900;min-width:190px;max-width:320px;max-height:70vh;overflow:auto;background:var(--s2,#151a2c);color:var(--tx,#e6ebff);border:1px solid var(--line2,#33406a);border-radius:10px;padding:5px;box-shadow:0 8px 24px rgba(2,4,16,.5);display:flex;flex-direction:column}
:where(.nx-menu.nx-pop button){display:flex;justify-content:space-between;gap:14px;align-items:center;text-align:left;background:none;border:0;color:inherit;padding:8px 10px;border-radius:6px;font:inherit;font-size:13px;cursor:pointer;min-height:34px}
:where(.nx-menu.nx-pop button:hover,.nx-menu.nx-pop button:focus-visible){background:var(--s4,#283050)}:where(.nx-menu.nx-pop button:disabled){opacity:.45;cursor:default}
:where(.nx-menu.nx-pop small){color:var(--mute,#7f88a8);font-size:11px}:where(.nx-menu.nx-pop hr){border:0;border-top:1px solid var(--line,#222a45);margin:4px 0;width:100%}
:where(.nx-menu-head){font:600 10px/1.2 var(--mono,ui-monospace,monospace);letter-spacing:.08em;text-transform:uppercase;color:var(--mute,#7f88a8);padding:7px 10px 3px}
:where(.nx-keys-cols){display:grid;grid-template-columns:1fr 1fr;gap:18px}:where(.nx-keys){display:grid;grid-template-columns:auto 1fr;gap:6px 12px;margin:0;font-size:13px}:where(.nx-keys dd){margin:0}
:where(.nx-kbd){font:11px ui-monospace,monospace;border:1px solid var(--line2,#33406a);border-radius:4px;padding:1px 5px;background:var(--s3,#1c2238)}
:where(.nx-status){display:flex;gap:14px;align-items:center;min-height:26px;padding:0 10px;font:11px/1 ui-monospace,monospace;color:var(--dim,#a3add0);border-top:1px solid var(--line,#222a45);background:var(--s1,#101322);overflow:hidden;white-space:nowrap}
:where(.nx-status .nx-readout b){color:var(--mute,#7f88a8);font-weight:500;margin-right:5px;letter-spacing:.06em}
`;
