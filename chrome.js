// App chrome: one icon set, the top bar (File menu, ribbon), the status bar and the first-run coach card.
const P = {
  move: 'M12 3v18M3 12h18M12 3l-3 3M12 3l3 3M12 21l-3-3M12 21l3-3M3 12l3-3M3 12l3 3M21 12l-3-3M21 12l-3 3',
  rotate: 'M20 12a8 8 0 1 1-2.6-5.9M20 4v5h-5',
  scale: 'M4 20V10M4 20h10M4 20L20 4M14 4h6v6',
  magnet: 'M6 4v8a6 6 0 0 0 12 0V4M6 4h4v8a2 2 0 0 0 4 0V4h4M6 8h4M14 8h4',
  axes: 'M12 21V10M12 10l8-5M12 10L4 5M12 21l-2-2M12 21l2-2',
  target: 'M12 3v4M12 17v4M3 12h4M17 12h4M12 12h.01M18 12a6 6 0 1 1-12 0 6 6 0 0 1 12 0z',
  undo: 'M9 14L4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3',
  redo: 'M15 14l5-5-5-5M20 9H10a6 6 0 0 0 0 12h3',
  copy: 'M9 9h11v11H9zM5 15H4V4h11v1',
  trash: 'M4 7h16M10 4h4M6 7l1 13h10l1-13M10 11v6M14 11v6',
  cube: 'M12 3l8 4.5v9L12 21l-8-4.5v-9zM12 12l8-4.5M12 12L4 7.5M12 12v9',
  sphere: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0zM3 12c2 2.5 16 2.5 18 0M12 3c-3 3-3 15 0 18',
  cylinder: 'M5 6c0-1.7 3.1-3 7-3s7 1.3 7 3-3.1 3-7 3-7-1.3-7-3zM5 6v12c0 1.7 3.1 3 7 3s7-1.3 7-3V6',
  text: 'M5 6V4h14v2M12 4v16M9 20h6',
  bulb: 'M9 18h6M10 21h4M8 14a6 6 0 1 1 8 0c-.7.7-1 1.4-1 2H9c0-.6-.3-1.3-1-2z',
  person: 'M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM5 21a7 7 0 0 1 14 0',
  grid: 'M4 4h16v16H4zM4 9.3h16M4 14.7h16M9.3 4v16M14.7 4v16',
  home: 'M4 11l8-7 8 7M6 10v10h4v-6h4v6h4V10',
  topview: 'M4 4h16v16H4zM12 8v8M9 13l3 3 3-3',
  play: 'M7 4l13 8-13 8z', stop: 'M6 6h12v12H6z',
  file: 'M6 3h8l4 4v14H6zM14 3v4h4', filePlus: 'M6 3h8l4 4v14H6zM14 3v4h4M12 11v6M9 14h6',
  upload: 'M12 16V4M7 9l5-5 5 5M4 20h16', download: 'M12 4v12M7 11l5 5 5-5M4 20h16',
  save: 'M5 4h11l3 3v13H5zM8 4v5h7V4M8 20v-6h8v6',
  headset: 'M3 10a3 3 0 0 1 3-3h12a3 3 0 0 1 3 3v5a3 3 0 0 1-3 3h-2.5l-2-3h-3l-2 3H6a3 3 0 0 1-3-3z',
  phone: 'M8 3h8a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zM11 18h2',
  help: 'M9.5 9a2.5 2.5 0 1 1 3.6 2.2c-.8.5-1.1 1-1.1 1.8M12 17h.01M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z',
  blocks: 'M4 5h6v2h2V5h8v6H4zM4 13h9v2h2v-2h5v6H4z',
  code: 'M8 7l-5 5 5 5M16 7l5 5-5 5M14 4l-4 16',
  wave: 'M2 9c2.5-3 5-3 7.5 0s5 3 7.5 0 3-3 5-1M2 16c2.5-3 5-3 7.5 0s5 3 7.5 0 3-3 5-1',
  book: 'M12 6c-2-1.5-5-2-8-2v14c3 0 6 .5 8 2 2-1.5 5-2 8-2V4c-3 0-6 .5-8 2zM12 6v14',
  terminal: 'M4 5h16v14H4zM7 9l3 3-3 3M12 15h5',
  chevDown: 'M6 9l6 6 6-6', chevUp: 'M6 15l6-6 6 6',
  sparkle: 'M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM19 16l.7 2.3L22 19l-2.3.7L19 22l-.7-2.3L16 19l2.3-.7z',
  wrench: 'M15 6a4 4 0 0 0 5 5l-9 9a2.1 2.1 0 0 1-3-3l9-9a4 4 0 0 1-2-2zM15 6l3-3M18 9l3-3',
  chat: 'M4 5h16v11H9l-5 4z',
  hole: 'M4 4h16v16H4zM12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z',
  group: 'M3 3h4v4H3zM17 3h4v4h-4zM3 17h4v4H3zM17 17h4v4h-4zM7 5h10M7 19h10M5 7v10M19 7v10M9 9h6v6H9z',
  ungroup: 'M3 3h9v9H3zM12 12h9v9h-9zM15 4h2M20 4v2M20 9h-2M4 15v2M4 20h2M9 20v-2',
  align: 'M4 3v18M8 6h10v4H8zM8 14h6v4H8z',
  flip: 'M12 3v18M9 7L4 12l5 5zM15 7l5 5-5 5z',
  lock: 'M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3M12 15v2',
  print: 'M7 8V3h10v5M7 17H4v-7a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v7h-3M7 14h10v7H7z',
  sun: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4',
  moon: 'M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z',
  expand: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5',
  share: 'M12 15V4M8 8l4-4 4 4M5 12v7h14v-7',
  map: 'M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2zM9 4v14M15 6v14',
  speaker: 'M4 10v4h4l5 4V6L8 10H4zM16 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11',
  mute: 'M4 10v4h4l5 4V6L8 10H4zM16 9l5 6M21 9l-5 6',
  close: 'M6 6l12 12M18 6L6 18',
  check: 'M5 12l5 5 9-10',
  scene: 'M3 18l6-8 4 5 3-4 5 7H3zM16 7a2 2 0 1 0 0-.01',
  layers: 'M12 3l9 5-9 5-9-5 9-5zM3 13l9 5 9-5M3 17l9 5 9-5',
  board: 'M3 4h18v12H3zM8 20l4-4 4 4M7 12l3-3 2 2 4-4',
};
const NS = 'http://www.w3.org/2000/svg';
export function icon(name) {
  const s = document.createElementNS(NS, 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', 'ic'); s.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS(NS, 'path'); p.setAttribute('d', P[name] || P.cube); if (name === 'play' || name === 'stop') p.setAttribute('class', 'fill'); s.append(p); return s;
}
export const iconize = root => root.querySelectorAll('[data-icon]').forEach(b => { if (!b.querySelector(':scope > svg.ic')) b.prepend(icon(b.dataset.icon)); });

export function initChrome(ctx) {
  const { $, bus } = ctx; iconize(document);

  /* Light and dark mode: follows the viewer's setting until they choose one here */
  const root = document.documentElement, TK = 'nexus.theme'; let saved = null; try { saved = localStorage.getItem(TK); } catch (e) { /* private mode */ }
  const BT = { dark: { workspaceBackgroundColour: '#110f13', toolboxBackgroundColour: '#211d25', toolboxForegroundColour: '#f4ede8', flyoutBackgroundColour: '#2b2630', flyoutForegroundColour: '#f4ede8', scrollbarColour: '#4a4152' },
    light: { workspaceBackgroundColour: '#f6f1ec', toolboxBackgroundColour: '#f4eee8', toolboxForegroundColour: '#2a2024', flyoutBackgroundColour: '#ebe3dc', flyoutForegroundColour: '#2a2024', scrollbarColour: '#cbbfb4' } };
  function setTheme(t) {
    root.dataset.theme = t; $('btn-theme').replaceChildren(icon(t === 'dark' ? 'sun' : 'moon')); $('btn-theme').title = t === 'dark' ? 'Switch to light mode' : 'Switch to dark mode';
    if (window.Blockly && ctx.ws) ctx.ws.setTheme(Blockly.Theme.defineTheme('nexus-' + t, { name: 'nexus-' + t, base: Blockly.Themes.Classic, componentStyles: { ...BT[t], flyoutOpacity: .97, scrollbarOpacity: .7, insertionMarkerColour: t === 'dark' ? '#ffffff' : '#000000', insertionMarkerOpacity: .3, cursorColour: '#ff7a3d' } }));
    bus.emit('theme', t);
  }
  setTheme('dark'); /* Nexus Studio is dark only (Ennis, 2026-12-08) */
  $('btn-theme').onclick = () => { const t = 'dark'; setTheme(t); try { localStorage.setItem(TK, t); } catch (e) { /* ignore */ } };

  /* File menu */
  const fb = $('btn-file'), pop = $('file-pop');
  const menu = open => { pop.hidden = !open; fb.setAttribute('aria-expanded', String(open)); };
  fb.addEventListener('click', e => { e.stopPropagation(); menu(pop.hidden); });
  pop.addEventListener('click', () => menu(false));
  document.addEventListener('click', e => { if (!pop.hidden && !pop.contains(e.target)) menu(false); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !pop.hidden) { menu(false); fb.focus(); } });
  $('btn-new').onclick = () => { if (confirm('Start a new, empty project? Your current world will be cleared. Save it first if you want to keep it.')) ctx.newProject(); };

  /* Ribbon */
  $('t-dup').onclick = () => ctx.duplicate(); $('t-del').onclick = () => ctx.deleteSelected();
  document.querySelectorAll('[data-add]').forEach(b => b.onclick = () => { const o = ctx.addAsset(b.dataset.add); if (o) ctx.select(o); });
  const S = ctx.settings;
  $('t-grid').onclick = () => { S.grid = !S.grid; ctx.applySettings(); };
  const view = (p, t) => { ctx.camera.position.set(...p); ctx.controls.target.set(...t); ctx.controls.update(); };
  $('v-home').onclick = () => view([9, 7, 11], [0, 1, 0]);
  $('v-top').onclick = () => { const t = ctx.controls.target; view([t.x, 28, t.z + .01], [t.x, 0, t.z]); };
  const sync = () => { $('t-grid').classList.toggle('on', !!S.grid); $('t-snap').classList.toggle('on', !!S.snapOn); };
  bus.on('settings', sync); sync();

  /* Code panel collapse */
  const bt = $('bottom-toggle');
  bt.onclick = () => { const c = document.body.classList.toggle('code-min'); bt.replaceChildren(icon(c ? 'chevUp' : 'chevDown')); window.dispatchEvent(new Event('resize')); if (window.Blockly && ctx.ws) Blockly.svgResize(ctx.ws); };
  document.querySelectorAll('.tabs[data-group="bottom"] [data-tab]').forEach(b => b.addEventListener('click', () => { if (document.body.classList.contains('code-min')) bt.click(); }));

  /* Status bar */
  const tip = $('st-tip'), sel = $('st-sel'), count = $('st-count');
  function status() {
    const o = ctx.getSelected && ctx.getSelected(), n = ctx.things().length;
    document.querySelectorAll('.needs-sel').forEach(b => b.disabled = !o); $('t-focus').disabled = !o;
    count.textContent = n + (n === 1 ? ' object' : ' objects');
    sel.textContent = o ? o.name : '';
    tip.textContent = ctx.playing ? 'Playing. Press Esc or Stop to go back to building.'
      : o ? 'Drag the coloured handles to move it. Change its look in the Inspector on the right.'
      : n ? 'Click something in the world to select it, or click an asset on the left to add one.'
      : 'Your world is empty. Click an asset on the left to add your first object.';
  }
  let t; const later = () => { clearTimeout(t); t = setTimeout(status, 60); };
  ['select', 'changed', 'mode', 'project-loaded'].forEach(e => bus.on(e, later)); status();
  bus.on('mode', () => document.body.classList.toggle('playing', !!ctx.playing));

  /* First-run coach */
  const KEY = 'nexus.coach.v1'; let seen = false; try { seen = !!localStorage.getItem(KEY); } catch (e) { /* private mode */ }
  if (!seen) { $('coach').hidden = false; $('coach-ok').onclick = () => { $('coach').hidden = true; try { localStorage.setItem(KEY, '1'); } catch (e) { /* ignore */ } }; bus.on('mode', () => { if (ctx.playing) $('coach-ok').click(); }); }
}
