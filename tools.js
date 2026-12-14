// Nexus Studio — the transferable tool registry (owner addition O3). One list of tools with one icon, one name and one
// shortcut each; every studio plugs in an adapter that says what the tool does there. The shell's floating tool rail,
// the contextual selection bar and the quick wheel all read this registry, so Cut is Cut in Video, Sound, Art and Design.
//
//   ctx.tools.register(id, { name, icon, key, kind: 'mode' | 'action', group, hint, needs: 'selection' | null,
//                            apply(ctx, target) })          // apply here is the default when a studio has no adapter entry
//   ctx.tools.adapt(studio, {
//     selection() → null | { kind: 'clip'|'note'|'layer'|'item'|'object'|'panel'|…, id, name, rect: DOMRect-like | null },
//     current()   → id of the active mode tool (for the rail's pressed state),
//     tools: { cut: { apply(target, arg), enabled(target)?, ownKey? }, select: { apply }, … } })
//         ownKey: true = the studio already handles this tool's shortcut itself; the registry will not also fire it.
//   ctx.tools.list(studio?)          → tools that apply in that studio: [{ id, name, icon, key, kind, group, hint, enabled, active }]
//   ctx.tools.forSelection(studio?)  → the action tools that apply to what is selected now (contextual bar, quick wheel)
//   ctx.tools.run(id, arg?)          → runs it in the open studio; false when it does not apply
//   ctx.tools.selection(studio?)     → the adapter's selection()
//   ctx.tools.changed(studio)        → adapters call this when their selection or active tool changes
//   bus 'tools' (studio)             → fired (once per frame at most) after changed(), adapt() and studio switches
import { curStudio } from './commands.js';

// icon: path data on a 24 grid, stroke 1.6, round caps (the shell's icon set style)
const DEFS = [
  ['select', 'Select', 'V', 'mode', 'edit', 'Pick, move and resize anything.', 'M5 3l14 8-6 2-2 6z'],
  ['move', 'Move', 'G', 'mode', 'edit', 'Slide the selection without changing it.', 'M12 3v18M3 12h18M12 3l-3 3M12 3l3 3M12 21l-3-3M12 21l3-3M3 12l3-3M3 12l3 3M21 12l-3-3M21 12l-3 3'],
  ['cut', 'Cut', 'C', 'mode', 'edit', 'Split a clip, a sound, a stroke or a shape at the line.', 'M6 9a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM6 21a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM20 4L8.1 15.9M14.5 14.5L20 20M8.1 8.1L12 12'],
  ['split', 'Split at playhead', 'S', 'action', 'time', 'Cut what is under the playhead in two.', 'M12 3v18M5 8h4M5 16h4M15 8h4M15 16h4'],
  ['trim', 'Trim', 'R', 'mode', 'time', 'Drag the ends of a clip or a sound to shorten it.', 'M4 6v12M20 6v12M8 12h8M8 12l3-3M8 12l3 3M16 12l-3-3M16 12l-3 3'],
  ['trimStart', 'Trim start to playhead', 'Q', 'action', 'time', 'Everything before the playhead is trimmed away.', 'M8 5v14M8 12h11M19 12l-4-4M19 12l-4 4'],
  ['trimEnd', 'Trim end to playhead', 'W', 'action', 'time', 'Everything after the playhead is trimmed away.', 'M16 5v14M16 12H5M5 12l4-4M5 12l4 4'],
  ['ripple', 'Ripple delete', 'Shift+Delete', 'action', 'time', 'Delete and close the gap.', 'M4 7h6v10H4zM14 7h6v10h-6zM9 12h6M13 10l2 2-2 2'],
  ['fade', 'Fade', 'F', 'action', 'time', 'Fade in at the start and out at the end.', 'M3 19L10 5h4l7 14'],
  ['speed', 'Speed', '', 'action', 'time', 'Play faster or slower.', 'M4 16a8 8 0 0 1 16 0M12 16l4-6'],
  ['marker', 'Marker', 'M', 'action', 'time', 'Drop a marker at the playhead.', 'M7 3h10v14l-5-4-5 4z'],
  ['duplicate', 'Duplicate', 'Ctrl+D', 'action', 'edit', 'Make a copy next to the original.', 'M8 8h11v11H8zM5 16V5h11'],
  ['delete', 'Delete', 'Delete', 'action', 'edit', 'Remove the selection.', 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13'],
  ['text', 'Text', 'T', 'mode', 'make', 'Titles, captions, labels and speech bubbles.', 'M5 5h14M12 5v14M9 19h6'],
  ['draw', 'Draw', 'B', 'mode', 'make', 'One brush for art, storyboards and sprites.', 'M4 20l4-1L19 8l-3-3L5 16zM14 7l3 3'],
  ['erase', 'Erase', 'E', 'mode', 'make', 'Rub things out.', 'M4 16l8-9 7 6-6 7H8zM10 20h10'],
  ['shape', 'Shape', 'U', 'mode', 'make', 'Boxes, circles and platforms you can resize.', 'M4 4h9v9H4zM15 20a5 5 0 1 0 0-10 5 5 0 0 0 0 10z'],
  ['pick', 'Pick color', 'I', 'mode', 'make', 'Grab a color from anything on screen.', 'M14 6l4 4M16 4l4 4-9 9-5 1 1-5z'],
  ['crop', 'Crop', '', 'action', 'picture', 'Keep only part of the picture.', 'M7 3v14h14M3 7h14v14'],
  ['transform', 'Transform', '', 'mode', 'picture', 'Scale, rotate and flip.', 'M4 4h4v4H4zM16 4h4v4h-4zM4 16h4v4H4zM16 16h4v4h-4zM8 6h8M6 8v8M18 8v8M8 18h8'],
  ['mask', 'Mask', '', 'action', 'picture', 'Show only part of a layer or clip.', 'M4 5h16v14H4zM12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8z'],
  ['forward', 'Bring forward', 'Ctrl+]', 'action', 'arrange', 'One step toward the front.', 'M8 8h12v12H8zM4 16V4h12'],
  ['backward', 'Send back', 'Ctrl+[', 'action', 'arrange', 'One step toward the back.', 'M4 4h12v12H4zM20 8v12H8'],
  ['lock', 'Lock', '', 'action', 'arrange', 'Stop it being moved by accident.', 'M6 11h12v9H6zM8 11V8a4 4 0 0 1 8 0v3'],
  ['zoomIn', 'Zoom in', 'Ctrl+=', 'action', 'view', 'Look closer.', 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM21 21l-5-5M8 11h6M11 8v6'],
  ['zoomOut', 'Zoom out', 'Ctrl+-', 'action', 'view', 'See more.', 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM21 21l-5-5M8 11h6'],
  ['fit', 'Fit to screen', 'Ctrl+0', 'action', 'view', 'Show everything.', 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5'],
  ['send', 'Send to', '', 'action', 'share', 'Use this in another studio.', 'M4 12h14M13 6l6 6-6 6'],
];
const NEEDS = new Set(['split', 'trimStart', 'trimEnd', 'ripple', 'fade', 'speed', 'duplicate', 'delete', 'crop', 'mask', 'forward', 'backward', 'lock', 'send']);
const editable = t => !!t && (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable);

export function initTools(ctx) {
  const { bus } = ctx; const defs = new Map(), adapters = {}; let pend = 0;
  const tell = studio => { if (pend) return; pend = requestAnimationFrame(() => { pend = 0; bus.emit('tools', studio || curStudio(ctx)); }); };
  const entry = (studio, id) => { const a = adapters[studio]; return a && a.tools && a.tools[id] || null; };
  const sel = studio => { const a = adapters[studio || curStudio(ctx)]; try { return a && a.selection ? a.selection() || null : null; } catch (e) { return null; } };
  const view = (studio, d, target) => { const e = entry(studio, d.id), a = adapters[studio]; let enabled = true, active = false;
    try { if (d.needs === 'selection' && !target && !(e && e.noSelection)) enabled = false; else if (e && e.enabled) enabled = !!e.enabled(target); } catch (x) { enabled = false; }
    try { active = d.kind === 'mode' && !!a && !!a.current && a.current() === d.id; } catch (x) { active = false; }
    return { id: d.id, name: (e && e.name) || d.name, icon: d.icon, key: d.key, kind: d.kind, group: d.group, hint: (e && e.hint) || d.hint, enabled, active }; };
  const applies = (studio, d) => !!entry(studio, d.id) || (!!d.apply && (!d.studios || d.studios.includes(studio)));
  function list(studio = curStudio(ctx)) { const t = sel(studio); return [...defs.values()].filter(d => applies(studio, d)).map(d => view(studio, d, t)); }
  function forSelection(studio = curStudio(ctx)) { const t = sel(studio); if (!t) return []; return [...defs.values()].filter(d => d.kind === 'action' && applies(studio, d)).map(d => view(studio, d, t)).filter(v => v.enabled); }
  function run(id, arg, studio = curStudio(ctx)) {
    const d = defs.get(id); if (!d || !applies(studio, d)) return false; const e = entry(studio, id), t = sel(studio);
    if (d.needs === 'selection' && !t && !(e && e.noSelection)) { ctx.toast('Select something first, then use ' + d.name + '.'); return false; }
    try { if (e && e.enabled && !e.enabled(t)) return false; const r = e ? e.apply(t, arg) : d.apply(ctx, t, arg); tell(studio); return r === undefined ? true : r; } catch (x) { ctx.log('error', d.name + ': ' + (x.message || x)); return false; }
  }
  ctx.tools = { defs, list, forSelection, run, selection: sel, changed: tell,
    register(id, d) { if (!id || !d) return; defs.set(id, { kind: 'action', group: 'edit', key: '', hint: '', needs: null, ...defs.get(id), ...d, id }); tell(); },
    adapt(studio, a) { adapters[studio] = { ...(adapters[studio] || {}), ...a, tools: { ...((adapters[studio] || {}).tools || {}), ...(a.tools || {}) } }; tell(studio); },
    has: (id, studio = curStudio(ctx)) => { const d = defs.get(id); return !!d && applies(studio, d); } };
  DEFS.forEach(([id, name, key, kind, group, hint, icon]) => ctx.tools.register(id, { name, key, kind, group, hint, icon, needs: NEEDS.has(id) ? 'selection' : null }));
  // Send to works wherever the library has something from the open studio
  ctx.tools.register('send', { apply: () => { const s = curStudio(ctx), it = ctx.library && ctx.library.list().find(i => i.from === s && i.main); if (!it) { ctx.toast('Nothing here to send yet.'); return false; } ctx.library.sendMenu(document.querySelector('#' + (s === 'world' ? 'viewport' : s) + ' .nx-send') || document.body, s, it.id); }, needs: null });
  bus.on('studio', () => tell()); bus.on('select', () => tell('world')); new MutationObserver(() => tell()).observe(document.body, { attributes: true, attributeFilter: ['data-page'] });

  // one shortcut per tool, the same in every studio that has it
  const norm = e => { const k = e.key === ' ' ? 'Space' : e.key.length === 1 ? e.key.toUpperCase() : e.key; return ((e.ctrlKey || e.metaKey) ? 'Ctrl+' : '') + (e.shiftKey && (k.length > 1 || e.ctrlKey || e.metaKey) ? 'Shift+' : '') + (k === 'Backspace' ? 'Delete' : k === '+' ? '=' : k); };
  window.addEventListener('keydown', e => {
    if (e.defaultPrevented || e.altKey || editable(e.target) || e.target.closest?.('#blockly,.blocklyWidgetDiv') || document.querySelector('.nx-ask') || ctx.playing) return;
    const studio = curStudio(ctx); if (studio === 'world' && !adapters.world) return; const k = norm(e); if (k === 'Ctrl+K') return;
    for (const d of defs.values()) { if (!d.key || d.key !== k) continue; const en = entry(studio, d.id); if (!en || en.ownKey) continue; if (d.needs === 'selection' && !sel(studio) && !en.noSelection) continue; e.preventDefault(); run(d.id, undefined, studio); return; }
  });
  ctx.addCommand && [...defs.values()].forEach(d => ctx.addCommand({ id: 'tool:' + d.id, label: d.name, keys: d.key, studio: '*', safe: d.id !== 'delete' && d.id !== 'ripple', run: a => run(d.id, a), enabled: () => ctx.tools.has(d.id) }));
}
