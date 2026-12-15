// Nexus Media Production Studio — the page switcher and the plugin registry. One click moves between the studios, the way
// pages work in DaVinci Resolve, in production order: Pre-Production (whiteboard, storyboard, story & world, script), Design,
// Art (paint, vector, animate), Sound (music), Video (edit and deliver), then 3D & Games (build and play) and the Arcade.
import { h } from './ui.js';
import { icon } from './chrome.js';
export const PAGES = [['plan', 'Pre-Production', 'Pre-Production Workspace: whiteboard, storyboard, story and world builder, character design and script'], ['design', 'Design', 'Lay out posters, posts, slides and cards'], ['art', 'Art', 'Paint, draw vector shapes, trace and animate', 'da'], ['sound', 'Sound', 'Make beats and music', 'sd'], ['video', 'Video', 'Edit clips, titles and music into a video', 'cc'], ['world', '3D & Games', 'Build, model and play 2D and 3D worlds and games', 'gd'], ['arcade', 'Arcade', 'Play and remix games made by your class'], ['post', 'Post-Production', 'Post-Production: export anything, preview it, tag it and turn it in']];
export const NAMES = { prehome: 'Pre-Production', post: 'Post-Production', notes: 'Notes' };
export const PLAN = [['board', 'Whiteboard', 'Brainstorm, map and design on an endless canvas'], ['storyboard', 'Storyboard', 'Plan shot by shot, then play it as an animatic'], ['story', 'Story & World', 'Build your story and world: characters, places, lore and chapters'], ['chars', 'Character Design', 'Design your characters: turnaround sketch, palette, personality, arc and storyline'], ['script', 'Script', 'Write it as a screenplay: scenes, action and dialogue'], ['notes', 'Notes', 'Notes and time: dated notes, tasks with due dates and teacher feedback']];
const isPlan = id => PLAN.some(p => p[0] === id);
export function initStudios(ctx) {
  const openers = { world: () => {}, notes: () => ctx.openNotes && ctx.openNotes(), storyboard: () => ctx.openStoryboard(), script: () => ctx.openScript(), chars: () => ctx.openCharacters(), board: () => ctx.openBoard(), story: () => ctx.openStory(), art: () => ctx.openArt(), design: () => ctx.openDesign(), sound: () => ctx.openSound(), video: () => ctx.openVideo(), arcade: () => ctx.openArcade() };
  const closers = { notes: () => ctx.closeNotes && ctx.closeNotes(), storyboard: () => ctx.closeStoryboard && ctx.closeStoryboard(), script: () => ctx.closeScript && ctx.closeScript(), chars: () => ctx.closeCharacters && ctx.closeCharacters(), board: () => ctx.closeBoard && ctx.closeBoard(), story: () => ctx.closeStory && ctx.closeStory(), art: () => ctx.closeArt && ctx.closeArt(), design: () => ctx.closeDesign && ctx.closeDesign(), sound: () => ctx.closeSound && ctx.closeSound(), video: () => ctx.closeVideo && ctx.closeVideo(), arcade: () => ctx.closeArcade && ctx.closeArcade() };

  // Plugins: small add-ons each studio lists in its Plugins control. A plugin is { id, name, ... } registered for one studio.
  //   art:   run(ctx2d, sourceCanvas, w, h) draws a changed copy of the painting
  //   sound: build(audioContext, input, output, params, info) wires an effect between input and output; it goes on any mixer strip
  //   video: filter is a CSS filter string applied to a clip
  ctx.plugins = { art: [], sound: [], video: [], register(studio, p) { if (Array.isArray(this[studio]) && p && p.id && !this[studio].some(q => q.id === p.id)) this[studio].push(p); } };
  const cssFx = (id, name, f) => ctx.plugins.register('art', { id, name, run: (x, src) => { x.filter = f; x.drawImage(src, 0, 0); x.filter = 'none'; } });
  cssFx('soft', 'Soft blur', 'blur(3px)'); cssFx('gray', 'Black and white', 'grayscale(1)'); cssFx('vivid', 'Vivid colours', 'saturate(1.9) contrast(1.1)'); cssFx('invert', 'Invert', 'invert(1)'); cssFx('warm', 'Warm tint', 'sepia(.6) saturate(1.4)');
  ctx.plugins.register('art', { id: 'pixel', name: 'Pixel art', run: (x, src, w, hh) => { const c = document.createElement('canvas'), k = 10; c.width = Math.ceil(w / k); c.height = Math.ceil(hh / k); const y = c.getContext('2d'); y.imageSmoothingEnabled = false; y.drawImage(src, 0, 0, c.width, c.height); x.imageSmoothingEnabled = false; x.drawImage(c, 0, 0, w, hh); x.imageSmoothingEnabled = true; } });
  ctx.plugins.register('art', { id: 'glow', name: 'Glow', run: (x, src) => { x.filter = 'blur(8px) brightness(1.3)'; x.drawImage(src, 0, 0); x.filter = 'none'; x.drawImage(src, 0, 0); } });
  [['bw', 'Black and white', 'grayscale(1)'], ['old', 'Old film', 'sepia(.8) contrast(1.1)'], ['pop', 'Vivid', 'saturate(1.8) contrast(1.1)'], ['dream', 'Dreamy', 'blur(2px) brightness(1.15)'], ['night', 'Night', 'brightness(.6) hue-rotate(200deg) saturate(1.3)']].forEach(([id, name, filter]) => ctx.plugins.register('video', { id, name, filter }));

  let cur = 'world';
  // ctx.studio is the id of the open studio. Switching emits 'studio' (id, previousId) once the new one is on screen.
  Object.defineProperty(ctx, 'studio', { configurable: true, enumerable: true, get: () => cur, set: () => {} });
  const arrived = prev => { document.body.dataset.page = cur; if (cur !== prev) ctx.bus.emit('studio', cur, prev); };
  const goCore = id => { if (!openers[id]) return; if (isPlan(id)) { try { localStorage.setItem('nexus.plan', id); } catch (e) { /* fine */ } } document.querySelectorAll('.studio.float').forEach(unfloat); if (id === cur) return; const prev = cur; Object.keys(closers).forEach(k => { if (k !== id) closers[k](); }); cur = id; openers[id](); arrived(prev); };
  // Pre-Production's start screen and Post-Production are pages over the world: the Pre-Production tab opens the start screen first
  const sidePage = id => id === 'prehome' || id === 'post';
  const setPage = id => { const prev = document.body.dataset.page || 'world'; if (prev === id) return; document.body.dataset.page = id; ctx.bus.emit('studio', id, prev); };
  ctx.goStudio = id => {
    const pre = ctx.preProd, post = ctx.postProd, toPre = id === 'plan' || id === 'plan-home' || id === 'prehome';
    if (toPre && !pre) { let last = null; try { last = localStorage.getItem('nexus.plan'); } catch (e) { /* private mode */ } return goCore(isPlan(last) ? last : 'board'); }
    if (id === 'post' && !post) return;
    if (toPre || id === 'post') { ctx.closeModal && ctx.closeModal(); ctx.closeHomePage && ctx.closeHomePage(); (toPre ? post : pre)?.close(); goCore('world'); if (toPre) { pre.open('home'); setPage('prehome'); } else { post.open(); setPage('post'); } return; }
    const was = document.body.dataset.page; if (!ctx.booting && ctx.closeHomePage) ctx.closeHomePage(); pre?.close(); post?.close(); goCore(id);
    if (sidePage(was) && document.body.dataset.page === was) setPage(cur);
  };
  ctx.studioClosed = id => { if (cur === id) { cur = 'world'; arrived(id); } };   // a studio closed itself (for example, after sending something to the world)
  // Float: the studio becomes a window you can drag and resize over the world. Pop out: where the browser allows it, the studio moves into its own always-on-top window.
  const studioEl = id => document.getElementById(id);
  const unfloat = el => { el.classList.remove('float'); el.style.left = el.style.top = el.style.width = el.style.height = ''; };
  function float(id) { const el = studioEl(id); if (!el) return; if (el.classList.contains('float')) { unfloat(el); return; } el.classList.add('float'); el.style.left = Math.max(8, innerWidth - 780) + 'px'; el.style.top = '64px';
    if (!el._drag) { el._drag = true; let d = null; el.addEventListener('pointerdown', e => { if (!el.classList.contains('float') || !e.target.closest('.st-top') || e.target.closest('button,input,select,textarea,a,label')) return; const r = el.getBoundingClientRect(); d = { x: e.clientX - r.left, y: e.clientY - r.top }; el.setPointerCapture(e.pointerId); });
      el.addEventListener('pointermove', e => { if (!d) return; el.style.left = Math.min(innerWidth - 80, Math.max(-el.offsetWidth + 120, e.clientX - d.x)) + 'px'; el.style.top = Math.min(innerHeight - 48, Math.max(0, e.clientY - d.y)) + 'px'; }); const end = () => d = null; el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end); }
    ctx.toast('This studio now floats over your world. Drag its top bar to move it and its corner to resize it.'); }
  const canPop = () => { try { return 'documentPictureInPicture' in window && window.top === window.self; } catch (e) { return false; } };
  async function popOut(id) { const el = studioEl(id); if (!el) return;
    try { const w = await window.documentPictureInPicture.requestWindow({ width: 980, height: 680 }); unfloat(el);
      document.querySelectorAll('link[rel=stylesheet],style').forEach(n => w.document.head.append(n.cloneNode(true))); w.document.documentElement.dataset.theme = document.documentElement.dataset.theme || ''; w.document.body.className = document.body.className; w.document.title = 'Nexus Studio'; { const fav = w.document.createElement('link'); fav.rel = 'icon'; fav.type = 'image/png'; fav.href = new URL('nexus-favicon.png', location.href).href; w.document.head.append(fav); } w.document.body.append(el); el.classList.add('popped');
      w.addEventListener('pagehide', () => { el.classList.remove('popped'); document.body.append(el); });
    } catch (e) { ctx.toast('This browser will not open a separate window here. Use Float instead.'); float(id); } }
  ctx.floatStudio = float; ctx.popOutStudio = popOut;
  // The top bar every studio shares. Row one is always the same: the N, the studio tabs, then the project name, the save
  // chip, undo and redo, Copilot, the asset tray, status chips and shortcuts (.nx-global), in the same place in every studio.
  const nameEl = () => ctx.$('proj-name');
  const tool = (cmd, ic, label, tip) => h('button', { class: 'nx-tool', type: 'button', 'data-cmd': cmd, 'aria-label': label, 'data-tip': tip || label }, icon(ic));
  function globalGroup(here) {
    // the world keeps the real #proj-name; every other studio shows a field that edits the same name
    let name = null;
    if (here !== 'world') { const src = nameEl(); name = h('input', { class: 'nx-proj', value: src ? src.value : '', spellcheck: 'false', 'aria-label': 'Project name', title: 'Rename your project', maxlength: 60 });
      name.addEventListener('input', () => { const s = nameEl(); if (s && s.value !== name.value) { s.value = name.value; s.dispatchEvent(new Event('input', { bubbles: true })); } }); }
    return h('span', { class: 'nx-global' }, name,
      h('span', { class: 'nx-chip', 'data-nx': 'save', 'data-tone': 'ok', role: 'status' }, h('i', { class: 'nx-dot', 'aria-hidden': 'true' }), h('span', null, 'Saved')),
      tool('undo', 'undo', 'Undo', 'Undo (Ctrl+Z)'), tool('redo', 'redo', 'Redo', 'Redo (Ctrl+Shift+Z)'),
      h('button', { class: 'nx-copilot', type: 'button', 'data-cmd': 'palette', 'aria-label': 'Copilot', 'data-tip': 'Copilot: find any tool or ask for help (Ctrl+K)' }, icon('sparkle'), h('span', null, 'Copilot'), h('kbd', null, ctx.hud.keyLabel('Ctrl+K'))),
      tool('tray', 'tray', 'Asset tray', 'Asset tray: reuse your work in another studio (Shift+A)'),
      h('span', { class: 'nx-slot', 'data-slot': 'chips' }),
      tool('keys', 'keys', 'Shortcuts', 'Keyboard shortcuts (?)'));
  }
  const TAB_ICON = { post: 'export', plan: 'board', design: 'design', art: 'brush', sound: 'music', video: 'video', world: 'cube', arcade: 'gamepad' };
  ctx.pageTabs = (here, idFor = {}) => { const page = isPlan(here) ? 'plan' : here, win = here !== 'world' && here !== 'arcade' && here !== 'board';
    const pick = h('button', { class: 'pg-pick', type: 'button', 'aria-haspopup': 'true', 'aria-expanded': 'false', 'aria-label': 'Studio: ' + (PAGES.find(p => p[0] === page) || [0, ''])[1] + '. Change studio', onclick: () => ctx.hud.menu(pick, [{ head: 'Studios' }, ...PAGES.map(([id, label]) => ({ label, icon: TAB_ICON[id], checked: pick.closest('#post') ? id === 'post' : pick.closest('#prehome') ? id === 'plan' : id === page, run: () => ctx.goStudio(id) })), '-', { label: 'Home', icon: 'home', run: () => ctx.homePage() }], { label: 'Studios' }) }, icon(TAB_ICON[page] || 'cube'), h('span', null, (PAGES.find(p => p[0] === page) || [0, 'Studio'])[1]), icon('chevDown'));
    const nav = h('nav', { class: 'pages', 'aria-label': 'Studios', 'data-here': page }, h('button', { class: 'pg-home pg-brand', title: 'Nexus Studio: back to Home', 'aria-label': 'Nexus Studio, Home', onclick: () => ctx.homePage() }, h('i', { class: 'nx-icon', 'aria-hidden': 'true' }), h('i', { class: 'nx-word', 'aria-hidden': 'true' })), pick,
      PAGES.map(([id, label, tip, pw]) => h('button', { id: idFor[id] || null, class: 'pg-tab' + (id === 'post' ? ' pg-post' : '') + (id === page ? ' on' : ''), 'data-pg': id, 'data-page': id === 'post' ? 'post' : null, 'aria-current': id === page ? 'page' : null, title: tip, onclick: () => { if (id !== page || id === 'plan' || id === 'post') ctx.goStudio(id); } }, pw ? h('img', { src: 'pathways/' + pw + '.png', alt: '' }) : null, label)),
      h('i', { class: 'pg-ind', 'aria-hidden': 'true' }),
      win ? h('button', { class: 'pg-win', title: 'Float this studio as a window over your world', 'aria-label': 'Float this studio as a window', onclick: () => float(here) }, icon('float')) : null,
      win && canPop() ? h('button', { class: 'pg-win', title: 'Pop this studio out into its own window', 'aria-label': 'Pop out into its own window', onclick: () => popOut(here) }, icon('popout')) : null,
      globalGroup(here));
    ctx.hud.fill(nav); placeSoon(nav);
    if (!isPlan(here)) return nav; const f = document.createDocumentFragment();
    f.append(nav, h('nav', { class: 'plan-tabs', 'aria-label': 'Pre-Production Workspace' }, h('span', { class: 'plan-name' }, 'Pre-Production'), h('button', { class: 'plan-start', type: 'button', title: 'Pre-Production start screen: nine places to begin', onclick: () => ctx.goStudio('plan-home') }, 'Start'), PLAN.map(([id, label, tip]) => h('button', { class: id === here ? 'on' : '', 'aria-current': id === here ? 'page' : null, title: tip, onclick: () => ctx.goStudio(id) }, label)))); return f; };
  // the gradient underline: one element per bar, moved with transform only. It slides from the tab you left when you switch studios.
  let cameFrom = null, slideUntil = 0;
  // Pre-Production's start screen and Post-Production build their bar from the world's; show the right tab as current there
  function side(nav) { const host = nav.closest('#prehome,#post'); if (!host) return; const want = host.id === 'post' ? nav.querySelector(':scope > .pg-post') : nav.querySelector(':scope > .pg-tab[data-pg="plan"]'); if (!want) return;
    nav.querySelectorAll(':scope > .pg-tab.on').forEach(b => { if (b !== want) { b.classList.remove('on'); b.removeAttribute('aria-current'); } }); want.classList.add('on'); want.setAttribute('aria-current', 'page');
    const pk = nav.querySelector(':scope > .pg-pick span'); if (pk) pk.textContent = host.id === 'post' ? 'Post-Production' : 'Pre-Production'; }
  function place(nav, animate) { side(nav); const ind = nav.querySelector(':scope > .pg-ind'), on = nav.querySelector(':scope > :is(.pg-tab,.pg-post).on'); if (!ind || !on || !on.offsetWidth) { if (ind) ind.style.opacity = '0'; return; }
    const set = b => { ind.style.transform = `translate(${b.offsetLeft}px,${b.offsetTop + b.offsetHeight - 2}px) scaleX(${b.offsetWidth / 100})`; };
    const from = animate && cameFrom ? nav.querySelector(`:scope > .pg-tab[data-pg="${cameFrom}"]`) : null; ind.style.opacity = '1';
    if (from && from !== on && from.offsetWidth) { ind.style.transition = 'none'; set(from); void ind.offsetWidth; ind.style.transition = ''; } else if (!animate) { ind.style.transition = 'none'; requestAnimationFrame(() => { ind.style.transition = ''; }); }
    set(on); }
  const placeSoon = nav => requestAnimationFrame(() => { if (!nav.isConnected) return; ctx.hud && ctx.hud.fitNav && ctx.hud.fitNav(nav); place(nav, performance.now() < slideUntil); });
  ctx.placeTabs = () => placeAll();
  const placeAll = () => document.querySelectorAll('nav.pages').forEach(n => place(n, false));
  ctx.bus.on('studio', (id, prev) => { const tab = x => isPlan(x) ? 'plan' : x; cameFrom = tab(prev); slideUntil = performance.now() + 250; requestAnimationFrame(() => { document.querySelectorAll('nav.pages').forEach(n => { if (n.offsetWidth) place(n, tab(id) !== cameFrom); }); }); });
  addEventListener('resize', () => requestAnimationFrame(placeAll)); if (document.fonts && document.fonts.ready) document.fonts.ready.then(placeAll);
  // one project name everywhere: the fields in the other studios follow the real one
  const syncName = () => { const s = nameEl(); if (s) document.querySelectorAll('input.nx-proj').forEach(i => { if (i !== document.activeElement && i.value !== s.value) i.value = s.value; }); };
  { const s = nameEl(); if (s) s.addEventListener('input', syncName); ctx.bus.on('project-loaded', () => setTimeout(syncName)); ctx.bus.on('studio', syncName); }
  const slot = ctx.$('pages'); if (slot) { const nav = Object.assign(ctx.pageTabs('world', { plan: 'btn-plan', art: 'btn-art', design: 'btn-design', sound: 'btn-sound', video: 'btn-video', arcade: 'btn-arcade' }), { id: 'pages' }); slot.replaceWith(nav); const g = nav.querySelector('.nx-global'), n = nameEl(); if (g && n) g.prepend(n); }
}
