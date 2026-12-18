// App chrome: the one icon registry (icon, addIcons, iconize), the theme switch, the top bar (File menu, ribbon),
// the status bar and the first-run coach card.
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
// One icon set for every studio: 24 grid, stroke 1.6, round caps. A value is path data, or { d, fill: true } for a solid shape.
// Other files add theirs with addIcons({ name: 'M…' }) and then use icon(name) or data-icon="name".
Object.assign(P, {
  play: { d: P.play, fill: true }, stop: { d: P.stop, fill: true },
  pause: { d: 'M7 5h3.5v14H7zM13.5 5H17v14h-3.5z', fill: true },
  more: 'M5 12h.01M12 12h.01M19 12h.01', menu: 'M4 7h16M4 12h16M4 17h16',
  search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM16 16l5 5',
  command: 'M9 6v12M15 6v12M6 9h12M6 15h12M6 9a3 3 0 1 1 3-3M18 9a3 3 0 1 0-3-3M6 15a3 3 0 1 0 3 3M18 15a3 3 0 1 1-3 3',
  tray: 'M3 13l3-8h12l3 8v6H3zM3 13h5l1 3h6l1-3h5',
  keys: 'M3 7h18v10H3zM7 10.5h.01M11 10.5h.01M15 10.5h.01M18 10.5h.01M8 14h8',
  float: 'M8 8h12v12H8zM4 16V4h12', popout: 'M14 4h6v6M20 4l-9 9M18 14v6H4V6h6',
  plus: 'M12 5v14M5 12h14', minus: 'M5 12h14',
  chevLeft: 'M15 6l-6 6 6 6', chevRight: 'M9 6l6 6-6 6',
  arrowUp: 'M12 19V5M6 11l6-6 6 6', arrowDown: 'M12 5v14M6 13l6 6 6-6',
  info: 'M12 11v6M12 7.5h.01M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z',
  warn: 'M12 4l9.5 16h-19zM12 10v4.5M12 17.5h.01',
  eye: 'M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  eyeOff: 'M4 4l16 16M9.9 5.2A9.6 9.6 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-3.2 4M6.3 6.6A17 17 0 0 0 2 12s3.6 7 10 7c1.6 0 3-.4 4.3-1M9.9 9.9a3 3 0 0 0 4.2 4.2',
  palette: 'M12 3a9 9 0 1 0 0 18c1.2 0 2-.9 2-2 0-.5-.2-1-.5-1.3-.3-.4-.5-.8-.5-1.3 0-1 .9-1.9 2-1.9h2.2A3.8 3.8 0 0 0 21 10.7C21 6.5 17 3 12 3zM7.5 11.5h.01M10 7.5h.01M14.5 7.5h.01',
  film: 'M4 4h16v16H4zM8 4v16M16 4v16M4 8h4M4 12h4M4 16h4M16 8h4M16 12h4M16 16h4',
  image: 'M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M15.5 9.5h.01',
  music: 'M9 18V5l11-2v13M9 18a3 3 0 1 1-3-3 3 3 0 0 1 3 3zM20 16a3 3 0 1 1-3-3 3 3 0 0 1 3 3z',
  video: 'M3 6h13v12H3zM16 10l5-3v10l-5-3z',
  pen: 'M4 20l1-4L16.5 4.5l3 3L8 19zM14 7l3 3', brush: 'M4 20c4 0 5-3 5-5l8-10 3 3-10 8c-2 0-5 1-6 4z',
  design: 'M4 3h16v18H4zM8 8h8M8 12h8M8 16h4',
  pointer: 'M5 3l14 8-6 2-2 6z', hand: 'M8 13V5.5a1.5 1.5 0 0 1 3 0V11M11 11V4.5a1.5 1.5 0 0 1 3 0V11M14 11V6.5a1.5 1.5 0 0 1 3 0V14c0 4-2.5 7-6 7s-5-2-6.5-5L3 13.5c-.6-1.2.9-2.2 1.8-1.3L8 15',
  zoomIn: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM16 16l5 5M8 11h6M11 8v6', zoomOut: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM16 16l5 5M8 11h6',
  fit: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5M9 9h6v6H9z',
  mic: 'M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM5 11a7 7 0 0 0 14 0M12 18v3M9 21h6',
  link: 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7L12 6.3M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1',
  users: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20a6.5 6.5 0 0 1 13 0M16 4.3a3.5 3.5 0 0 1 0 6.5M18 14.5a6.5 6.5 0 0 1 3.5 5.5',
  bolt: 'M13 3L5 14h6l-1 7 8-11h-6z', star: 'M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.9-5.2-2.8-5.2 2.8 1-5.9L3.5 9.7l5.9-.8z',
  flag: 'M5 21V4M5 4h13l-2.5 4L18 12H5', clock: 'M12 7v5l3 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z',
  send: 'M4 12h13M12 6l6 6-6 6M21 5v14', export: 'M12 15V4M8 8l4-4 4 4M5 12v7h14v-7',
  settings: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4', live: 'M12 13a1 1 0 1 0 0-2 1 1 0 0 0 0 2zM8.5 8.5a5 5 0 0 0 0 7M15.5 8.5a5 5 0 0 1 0 7M5.5 5.5a9 9 0 0 0 0 13M18.5 5.5a9 9 0 0 1 0 13',
  gamepad: 'M7 8h10a4 4 0 0 1 4 4v1.5A3.5 3.5 0 0 1 14.8 15l-.3-.5h-5l-.3.5A3.5 3.5 0 0 1 3 13.5V12a4 4 0 0 1 4-4zM7 12h3M8.5 10.5v3M15.5 11.5h.01M17.5 13h.01',
  cap: 'M2 9l10-5 10 5-10 5zM6 11.5V16c0 1.5 3 3 6 3s6-1.5 6-3v-4.5M22 9v6',
  note: 'M5 4h14v11l-5 5H5zM14 20v-5h5', clip: 'M8 12.5l6-6a3 3 0 0 1 4.2 4.2l-8 8a4.5 4.5 0 0 1-6.4-6.4l7.5-7.5',
  theme: 'M12 3a9 9 0 1 0 0 18zM12 3a9 9 0 0 1 0 18',
});
export function addIcons(map) { for (const [k, v] of Object.entries(map || {})) { if (typeof v === 'string' ? v : v && typeof v.d === 'string') P[k] = v; } }
export const hasIcon = name => name in P;
export function icon(name) {
  const s = document.createElementNS(NS, 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', 'ic'); s.setAttribute('aria-hidden', 'true');
  const v = P[name] || P.cube, p = document.createElementNS(NS, 'path'); p.setAttribute('d', typeof v === 'string' ? v : v.d); if (v.fill) p.setAttribute('class', 'fill'); s.append(p); return s;
}
export const iconize = root => root.querySelectorAll('[data-icon]').forEach(b => { if (!b.querySelector(':scope > svg.ic')) b.prepend(icon(b.dataset.icon)); });

export function initChrome(ctx) {
  const { $, bus } = ctx; iconize(document);

  /* Theme: dark is the default; light is a choice under Menu, View (saved as nexus.theme). Canvases do not change. */
  const root = document.documentElement, TK = 'nexus.theme'; let saved = null; try { saved = localStorage.getItem(TK); } catch (e) { /* private mode */ }
  const BT = { dark: { workspaceBackgroundColour: '#0b0d18', toolboxBackgroundColour: '#101322', toolboxForegroundColour: '#e6ebff', flyoutBackgroundColour: '#151a2c', flyoutForegroundColour: '#e6ebff', scrollbarColour: '#33406a', cursorColour: '#00d4ff', insertionMarkerColour: '#ffffff' },
    light: { workspaceBackgroundColour: '#f5f7fd', toolboxBackgroundColour: '#ffffff', toolboxForegroundColour: '#0c1330', flyoutBackgroundColour: '#e9edf8', flyoutForegroundColour: '#0c1330', scrollbarColour: '#b4bfdc', cursorColour: '#0077a8', insertionMarkerColour: '#000000' } };
  function setTheme(t, keep) {
    t = t === 'light' ? 'light' : 'dark'; root.dataset.theme = t;
    if (window.Blockly && ctx.ws) { try { ctx.ws.setTheme(Blockly.Theme.defineTheme('nexus-' + t, { name: 'nexus-' + t, base: Blockly.Themes.Classic, componentStyles: { ...BT[t], flyoutOpacity: .97, scrollbarOpacity: .7, insertionMarkerOpacity: .3 } })); } catch (e) { /* Blockly keeps its theme */ } }
    if (keep) { try { localStorage.setItem(TK, t); } catch (e) { /* ignore */ } }
    bus.emit('theme', t);
  }
  ctx.theme = { get: () => root.dataset.theme === 'light' ? 'light' : 'dark', set: t => setTheme(t, true), toggle: () => setTheme(root.dataset.theme === 'light' ? 'dark' : 'light', true) };
  /* Skins: Nexus's own colour sets (hud.css, html[data-skin]); saved per device as nexus.skin. A PFLX Reality Warp
     (html[data-warp]) outranks any skin in hud.css, so nothing here needs to watch for it. */
  const SK = 'nexus.skin', SKINS = [
    { id: 'navy', name: 'Navy', hint: 'The standard Nexus look', dot: ['#1c2752', '#3de0ff'] },
    { id: 'frost', name: 'Frost', hint: 'Navy with lighter, slate-toned panels', dot: ['#344774', '#8cecff'] },
    { id: 'cyan', name: 'Cyan', hint: 'Cyan accents on cyan-tinted panels', dot: ['#183d50', '#3de0ff'] },
    { id: 'violet', name: 'Violet', hint: 'Violet panels with lilac highlights', dot: ['#322268', '#a78bfa'] },
    { id: 'lilac', name: 'Lilac Light', hint: 'An airy lilac light look (turns on Light)', dot: ['#f1edfc', '#6d28d9'] },
    { id: 'studio', name: 'Studio colours', hint: 'Each studio takes its own pathway colour', dot: ['#ffb547', '#5cf2a6', '#ff5d8f', '#a78bfa'] }];
  const skinOk = id => SKINS.some(k => k.id === id) ? id : 'navy';
  let skinSaved = null; try { skinSaved = localStorage.getItem(SK); } catch (e) { /* private mode */ }
  const paintSkin = id => { id = skinOk(id); if (id === 'navy') delete root.dataset.skin; else root.dataset.skin = id; return id; };
  let skinCur = paintSkin(skinSaved);
  ctx.skin = { list: () => SKINS.map(k => ({ ...k })), get: () => skinCur,
    preview: id => paintSkin(id == null ? skinCur : id),
    set: id => { skinCur = paintSkin(id); try { localStorage.setItem(SK, skinCur); } catch (e) { /* ignore */ } if (skinCur === 'lilac' && ctx.theme.get() !== 'light') ctx.theme.set('light'); bus.emit('skin', skinCur); return skinCur; } };
  setTheme(saved === 'light' ? 'light' : 'dark');

  /* File menu */
  const fb = $('btn-file'), pop = $('file-pop');
  const menu = open => { pop.hidden = !open; fb.setAttribute('aria-expanded', String(open)); };
  fb.addEventListener('click', e => { e.stopPropagation(); menu(pop.hidden); });
  pop.addEventListener('click', () => menu(false));
  document.addEventListener('click', e => { if (!pop.hidden && !pop.contains(e.target)) menu(false); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !pop.hidden) { menu(false); fb.focus(); } });
  $('btn-new').onclick = async () => { if (await ctx.confirm('Your current project will be cleared. Save it first if you want to keep it.', { title: 'Start a new, empty project?', ok: 'Start new project', danger: true })) ctx.newProject(); };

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
    if (count) count.textContent = n + (n === 1 ? ' object' : ' objects');
    if (sel) sel.textContent = o ? o.name : '';
    const many = ctx.getSelection ? ctx.getSelection().length : (o ? 1 : 0);
    ctx.hud && ctx.hud.status('world', [{ k: 'MODE', v: ctx.playing ? 'PLAY' : ctx.settings && ctx.settings.mode2d ? 'BUILD 2D' : 'BUILD 3D', tone: ctx.playing ? 'ok' : 'live' }, { k: 'OBJECTS', v: n }, { k: 'SELECTED', v: o ? (many > 1 ? many + ' objects' : String(o.name).slice(0, 28)) : 'none' }], 'base');
    if (tip) tip.textContent = ctx.playing ? 'Playing. Press Esc or Stop to go back to building.'
      : o ? 'Drag the coloured handles to move it. Change its look in the Inspector on the right.'
      : n ? 'Click something in the world to select it, or click an asset on the left to add one.'
      : 'Your world is empty. Click an asset on the left to add your first object.';
  }
  let t; const later = () => { clearTimeout(t); t = setTimeout(status, 60); };
  ['select', 'changed', 'mode', 'project-loaded', 'settings'].forEach(e => bus.on(e, later)); status();
  bus.on('mode', () => document.body.classList.toggle('playing', !!ctx.playing));

  /* First-run coach */
  const KEY = 'nexus.coach.v1'; let seen = false; try { seen = !!localStorage.getItem(KEY); } catch (e) { /* private mode */ }
  if (!seen) { $('coach').hidden = false; $('coach-ok').onclick = () => { $('coach').hidden = true; try { localStorage.setItem(KEY, '1'); } catch (e) { /* ignore */ } }; bus.on('mode', () => { if (ctx.playing) $('coach-ok').click(); }); }
}
