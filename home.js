// Nexus Studio — Home. The first screen of a digital media production studio: pick a Core Pathway at Entry, Mid or Advanced level,
// plan in the Pre-Production Workspace, go straight to any studio, pick up a recent project, or begin a lesson.
// Recent projects are kept on this device only (in the browser's storage), newest first.
import { h } from './ui.js';
import { icon } from './chrome.js';
import { LESSONS } from './learn.js';
const LIST = 'nexus.recent.v1', ITEM = 'nexus.recent.', MAX = 8, BIG = 9e5;
const uid = () => Math.random().toString(36).slice(2, 10);
const svg = d => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', 'ic'); s.innerHTML = d; return s; };
const ago = t => { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'just now' : m < 60 ? m + ' min ago' : m < 1440 ? Math.round(m / 60) + ' h ago' : Math.round(m / 1440) + ' d ago'; };
const IC = {
  world: () => icon('cube'), game2d: () => svg('<rect x="3" y="6" width="18" height="12" rx="3"/><path d="M7 12h4M9 10v4M15.5 11.5h.01M17.5 13.5h.01"/>'), board: () => icon('board'),
  story: () => icon('book'), design: () => svg('<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h4"/>'), art: () => svg('<path d="M4 20c4 0 5-3 5-5l8-10 3 3-10 8c-2 0-5 1-6 4z"/>'),
  sound: () => icon('speaker'), video: () => svg('<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M10 9l5 3-5 3z" class="fill"/>'), arcade: () => icon('play'),
  home: () => icon('home'), learn: () => svg('<path d="M2 9l10-5 10 5-10 5z"/><path d="M6 11.5V16c0 1.5 3 3 6 3s6-1.5 6-3v-4.5M22 9v6"/>'), plus: () => svg('<path d="M12 5v14M5 12h14"/>'), join: () => icon('person'), open: () => icon('upload'),
};

export function initHome(ctx) {
  const { bus } = ctx, $ = id => document.getElementById(id);
  const ls = { get: k => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } }, del: k => { try { localStorage.removeItem(k); } catch (e) { /* fine */ } } };
  const list = () => { try { return JSON.parse(ls.get(LIST) || '[]'); } catch (e) { return []; } };
  let cur = uid(), timer = 0, q = '', open = false;
  const root = h('div', { id: 'home-page', hidden: true, role: 'dialog', 'aria-label': 'Home' }); document.body.append(root);

  /* ---------- recent projects ---------- */
  function thumb() { try { ctx.renderer.render(ctx.scene, ctx.camera); const s = ctx.renderer.domElement, c = document.createElement('canvas'); c.width = 320; c.height = 180; const g = c.getContext('2d'), k = Math.max(320 / s.width, 180 / s.height); g.drawImage(s, (320 - s.width * k) / 2, (180 - s.height * k) / 2, s.width * k, s.height * k); return c.toDataURL('image/jpeg', .6); } catch (e) { return ''; } }
  // Recent projects live in ctx.recents (project.js: IndexedDB, any size). Ones saved by older builds in localStorage still open.
  const R = () => (ctx.recents && ctx.recents.list ? ctx.recents : null); let cache = [];
  async function refresh() { let a = []; try { a = R() ? await R().list() : []; } catch (e) { a = []; } const ids = new Set(a.map(x => x.id)); cache = [...a, ...list().filter(x => !ids.has(x.id)).map(x => ({ ...x, old: true }))].sort((x, y) => (y.at || 0) - (x.at || 0)); }
  async function keep() {
    if (ctx.playing || ctx.booting || open) return;
    try { const p = await ctx.serializeProject({ glb: false }), json = JSON.stringify(p); if (!ctx.hasWork(p)) return;
      const meta = { name: ($('proj-name') && $('proj-name').value) || 'My project', thumb: (ctx.book3d && ctx.book3d.thumb()) || thumb(), book: !!(ctx.book3d && ctx.book3d.has()), n: (p.objects || []).length };
      if (R()) { await R().put(cur, meta, json); if (list().some(x => x.id === cur)) { ls.del(ITEM + cur); ls.set(LIST, JSON.stringify(list().filter(x => x.id !== cur))); } return; }
      if (json.length > BIG) return;
      let l = list().filter(x => x.id !== cur); l.unshift({ id: cur, at: Date.now(), ...meta });
      l.slice(MAX).forEach(x => ls.del(ITEM + x.id)); l = l.slice(0, MAX);
      while (!ls.set(ITEM + cur, json) && l.length > 1) { const old = l.pop(); ls.del(ITEM + old.id); }
      ls.set(LIST, JSON.stringify(l));
    } catch (e) { /* storage may be unavailable */ }
  }
  const dirty = () => { if (ctx.booting) return; clearTimeout(timer); timer = setTimeout(keep, 4000); };
  bus.on('changed', dirty); if ($('proj-name')) $('proj-name').addEventListener('input', dirty);
  let quietLoad = false; const fresh = () => { if (!quietLoad && !ctx.booting) { clearTimeout(timer); cur = uid(); } };
  bus.on('project-loaded', fresh); const clearBase = ctx.clearWorld; ctx.clearWorld = (...a) => { fresh(); return clearBase(...a); };
  async function openRecent(r) { let s = null; try { s = !r.old && R() ? await R().get(r.id) : ls.get(ITEM + r.id); } catch (e) { s = null; } if (!s) return ctx.toast('That project is no longer on this device.', { err: true });
    try { quietLoad = true; await ctx.loadProject(JSON.parse(s), { quiet: true }); cur = r.id; close(); ctx.goStudio('world'); ctx.toast('Opened “' + r.name + '”.'); } catch (e) { ctx.toast('That project could not be opened.', { err: true }); } finally { quietLoad = false; } }
  async function forget(r) { if (!await ctx.confirm('“' + r.name + '” will be removed from this device. This cannot be undone.', { title: 'Remove this project?', ok: 'Remove', danger: true })) return; if (!r.old && R()) { try { await R().remove(r.id); } catch (e) { /* already gone */ } } else { ls.del(ITEM + r.id); ls.set(LIST, JSON.stringify(list().filter(x => x.id !== r.id))); } await refresh(); draw(); }
  // Version history: the snapshots project.js keeps of this project, newest first; restoring asks first and keeps the current work as a version
  async function versions() {
    const V = ctx.versions; if (!V || !V.list) return; let l = []; try { l = await V.list(); } catch (e) { l = []; }
    const kb = n => (n > 1e6 ? (n / 1e6).toFixed(1) + ' MB' : Math.max(1, Math.round((n || 0) / 1024)) + ' KB');
    ctx.modal(h('div', { class: 'hp-versions' }, h('h3', null, 'Version history'), h('p', { class: 'hint' }, 'Nexus Studio keeps earlier versions of this project in this browser. Going back to one keeps what you have now as a version too.'),
      l.length ? h('ul', { class: 'hp-vlist' }, l.map(v => h('li', null, h('span', null, h('b', null, v.label || 'Autosave'), h('small', null, (v.name || 'Project') + ' · ' + ago(v.at) + ' · ' + kb(v.bytes))),
        h('button', { onclick: async () => { ctx.closeModal(); if (await V.restore(v.id)) { close(); } } }, 'Restore')))) : h('p', { class: 'nx-empty' }, 'No earlier versions yet. They appear here as you work.'),
      h('div', { class: 'btns' }, V.snapshot ? h('button', { onclick: async () => { const name = await ctx.prompt('Name this version', { label: 'A short name, such as “before the boss level”.', maxLength: 60 }); if (name == null) return; await V.snapshot(String(name).trim() || 'Named version'); ctx.toast('Version saved.'); versions(); } }, 'Save a version now') : null, h('button', { class: 'primary', onclick: () => ctx.closeModal() }, 'Done'))), { label: 'Version history' });
  }

  /* ---------- the page: resume first, then start by pathway, with the lesson path alongside ---------- */
  const go = id => () => { close(); if (id === 'game2d') { ctx.setMode2d(true); ctx.goStudio('world'); } else ctx.goStudio(id); };
  const to3d = () => { close(); if (ctx.settings.mode2d) ctx.setMode2d(false); ctx.goStudio('world'); };
  // Core Pathways, media production first. Each has three levels (Entry, Mid, Advanced): what you do there and the studio it opens.
  const ai = () => { close(); ctx.goStudio('world'); ctx.aiBuild && ctx.aiBuild(); };
  const LEVELS = [['entry', 'Entry'], ['mid', 'Mid'], ['adv', 'Advanced']];
  const PATHS = [
    ['cc', 'Content Creator', { entry: ['Cut clips, add titles and music.', go('video'), 'Video'], mid: ['Storyboard a short, then edit it with transitions and keyframes.', go('storyboard'), 'Storyboard · Video'], adv: ['Write the script, plan every shot, then cut and deliver the film.', go('script'), 'Script · Storyboard · Video'] }],
    ['da', 'Digital Artist', { entry: ['Paint and draw with brushes and colour.', go('art'), 'Art'], mid: ['Draw vector shapes and lay out posters and posts.', go('design'), 'Art · Design'], adv: ['Animate frame by frame and finish a portfolio piece.', go('art'), 'Art · Design · Video'] }],
    ['sd', 'Sound Designer', { entry: ['Make a beat from loops and drums.', go('sound'), 'Sound'], mid: ['Write a melody and mix your tracks.', go('sound'), 'Sound'], adv: ['Score a video or a game with music and effects.', go('sound'), 'Sound · Video'] }],
    ['3d', '3D Modeler', { entry: ['Shape and colour simple 3D models.', to3d, '3D & Games'], mid: ['Join, cut and group shapes into props and sets.', to3d, '3D & Games'], adv: ['Model a full set, then export it for 3D printing or AR.', to3d, '3D & Games · Export'] }],
    ['gd', 'Game Designer', { entry: ['Place a player, coins and a goal, then play.', go('world'), '3D & Games'], mid: ['Give your game rules with code blocks.', go('world'), '3D & Games · Blocks'], adv: ['Plan your levels in Pre-Production, then build and code them.', go('board'), 'Pre-Production · 3D & Games'] }],
    ['cs', 'CS / AI Specialist', { entry: ['Describe a world in plain words and let AI start it.', ai, '3D & Games · AI'], mid: ['Read and change the code the AI wrote.', ai, 'Vibe · Blocks'], adv: ['Write JavaScript for your own rules and characters.', go('world'), 'JavaScript'] }]];
  const PREPRO = [['board', 'Whiteboard'], ['storyboard', 'Storyboard'], ['story', 'Story & World'], ['chars', 'Character Design'], ['script', 'Script']];
  const STUDIOS = [['design', 'Design'], ['art', 'Art'], ['sound', 'Sound'], ['video', 'Video'], ['world', '3D world'], ['game2d', '2D game'], ['arcade', 'Arcade']];
  let level = ls.get('nexus.level'); if (!LEVELS.some(l => l[0] === level)) level = 'entry';
  function close() { open = false; root.hidden = true; ctx.hud && ctx.hud.refreshTools && ctx.hud.refreshTools(); }
  function draw() {
    const hit = s => !q || s.toLowerCase().includes(q), rec = cache.filter(r => hit(r.name || '')), [first, ...rest] = rec;
    let done = new Set(); try { done = new Set(JSON.parse(ls.get('nexus.learn.done') || '[]')); } catch (e) { /* none yet */ }
    const les = LESSONS.filter(l => hit(l.title + ' ' + l.about)), next = LESSONS.find(l => !done.has(l.id));
    const paths = PATHS.filter(p => hit(p[1] + ' ' + p[2][level].join(' '))), studios = STUDIOS.filter(x => hit(x[1])), prepro = PREPRO.filter(x => hit(x[1] + ' pre-production plan'));
    const search = h('input', { type: 'search', id: 'hp-search', class: 'hp-search', placeholder: 'Find a project, pathway or lesson', 'aria-label': 'Find a project, pathway or lesson', value: q });
    search.oninput = () => { q = search.value.trim().toLowerCase(); const at = search.selectionStart; draw(); const el = $('hp-search'); el.focus(); el.setSelectionRange(at, at); };
    const bar = h('header', { class: 'hp-bar' }, h('div', { class: 'hp-brand' }, h('i', { class: 'nx-icon', 'aria-hidden': 'true' }), h('span', { class: 'nx-word', role: 'img', 'aria-label': 'Nexus Studio' })), search, h('span', { class: 'hp-grow' }),
      h('button', { onclick: () => { close(); $('btn-import').click(); } }, IC.open(), 'Open a file'), ctx.versions ? h('button', { onclick: versions, title: 'Earlier versions of this project kept in this browser' }, icon('undo'), 'Version history') : null, h('button', { onclick: () => { close(); ctx.collab.open(); } }, IC.join(), 'Join with a code'),
      h('button', { class: 'primary', title: 'Go back to the studio (Esc)', onclick: () => { close(); } }, 'Back to my studio'));
    const resume = first ? h('section', { class: 'hp-resume' },
        h('button', { class: 'hp-hero', 'aria-label': 'Continue ' + first.name, onclick: () => openRecent(first) }, first.thumb ? h('img', { src: first.thumb, alt: '' }) : IC.world()),
        h('div', { class: 'hp-hero-meta' }, h('small', null, 'Pick up where you left off'), h('h1', null, first.name), h('p', null, (first.n || 0) + (first.n === 1 ? ' object' : ' objects') + ' · edited ' + ago(first.at)),
          h('div', { class: 'hp-row' }, h('button', { class: 'run', onclick: () => openRecent(first) }, 'Continue'), h('button', { onclick: () => forget(first) }, 'Remove'))),
        rest.length ? h('ul', { class: 'hp-rest', 'aria-label': 'Other recent projects' }, rest.slice(0, 4).map(r => h('li', null, h('button', { onclick: () => openRecent(r) }, r.thumb ? h('img', { src: r.thumb, alt: '' }) : h('i'), h('span', null, h('b', null, r.name), h('small', null, 'edited ' + ago(r.at)))),
          h('button', { class: 'icon-only hp-x', title: 'Remove from this device', 'aria-label': 'Remove ' + r.name, onclick: () => forget(r) }, icon('trash'))))) : null)
      : h('section', { class: 'hp-resume none' }, h('div', { class: 'hp-hero-meta' }, h('small', null, q ? 'No project matches' : 'Welcome'), h('h1', null, q ? 'Nothing called “' + q + '” yet' : 'Make your first project'),
          h('p', null, 'Your projects are kept on this device and appear here, so you can carry on from where you stopped.'),
          h('div', { class: 'hp-row' }, h('button', { class: 'run', onclick: () => { close(); ctx.goStudio('plan'); } }, 'Start in Pre-Production'), next ? h('button', { onclick: () => { close(); ctx.goStudio('world'); ctx.startLesson(next.id); } }, 'Start lesson 1') : null)));
    const lv = h('div', { class: 'hp-level', role: 'radiogroup', 'aria-label': 'Your level' }, LEVELS.map(([k, n]) => h('button', { role: 'radio', 'aria-checked': String(k === level), class: k === level ? 'on' : '', onclick: () => { level = k; ls.set('nexus.level', k); draw(); } }, n)));
    const start = h('section', { class: 'hp-sec' }, h('div', { class: 'hp-sec-head' }, h('h2', null, 'Start something new'), lv),
      h('p', { class: 'hp-sub' }, 'Nexus is a digital media production studio. Pick a Core Pathway and your level: each one runs from Entry to Mid to Advanced, all in this one app.'),
      paths.length ? h('div', { class: 'hp-paths' }, paths.map(([k, name, lvls]) => { const [sub, fn, uses] = lvls[level]; return h('button', { class: 'hp-path', 'data-pw': k, onclick: fn }, h('img', { src: 'pathways/' + k + '.png', alt: '' }), h('span', null, h('b', null, name), h('small', null, sub), h('em', null, LEVELS.find(l => l[0] === level)[1] + ' · ' + uses))); })) : null,
      ctx.academy && (!q || 'core pathway modules micro-credential'.includes(q)) ? h('div', { class: 'hp-modules' }, h('span', null, h('b', null, 'Core Pathway modules'), h('small', null, 'Step-by-step modules at Starter, Novice or Pro, with Nexus Studio beside the steps. Submit your work sample for approval in PFLX.')),
        h('button', { class: 'primary', onclick: () => { close(); ctx.academy.catalog(); } }, 'Browse modules')) : null,
      prepro.length ? h('div', { class: 'hp-prepro' }, h('span', null, h('b', null, 'Pre-Production Workspace'), h('small', null, 'Plan it before you make it.')), prepro.map(([id, name]) => h('button', { onclick: go(id) }, name))) : null,
      studios.length ? h('div', { class: 'hp-studios' }, h('span', null, 'Or go straight to a studio:'), studios.map(([id, name]) => h('button', { onclick: go(id) }, name))) : null,
      h('div', { class: 'hp-row' }, h('button', { onclick: () => { close(); ctx.newProject(); ctx.goStudio('plan'); } }, IC.plus(), 'New project'), h('button', { onclick: () => { close(); ctx.home('stories'); } }, 'Story worlds'), h('button', { onclick: () => { close(); ctx.home('scenes'); } }, 'Scenes')));
    const learn = h('aside', { class: 'hp-learn', 'aria-label': 'Lessons' }, h('h2', null, 'Your lesson path'), h('p', { class: 'hp-sub' }, done.size + ' of ' + LESSONS.length + ' done. Each lesson reads its steps aloud.'),
      h('ol', { class: 'hp-steps' }, les.map(l => { const i = LESSONS.indexOf(l), d = done.has(l.id), now = next && l.id === next.id;
        return h('li', { class: d ? 'done' : now ? 'now' : '' }, h('button', { onclick: () => { close(); ctx.goStudio('world'); ctx.startLesson(l.id); } }, h('i', { 'aria-hidden': 'true' }, d ? icon('check') : String(i + 1)), h('span', null, h('b', null, l.title), h('small', null, d ? 'Done · do it again' : l.mins + ' min · ' + l.about)))); })));
    root.replaceChildren(bar, h('div', { class: 'hp-main' }, h('div', { class: 'hp-col' }, resume, ctx.worlds && ctx.project && (ctx.project.lore || (ctx.project.worlds || []).length) ? ctx.worlds.homeSection(close) : null, start), learn),
      h('div', { class: 'tt-prototype hp-credit', 'aria-hidden': 'true' }));
  }
  ctx.homePage = () => { if (ctx.playing) ctx.stopPlay(); ctx.closeModal(); clearTimeout(timer); keep().then(refresh).then(() => { open = true; root.hidden = false; draw(); ctx.hud && ctx.hud.refreshTools && ctx.hud.refreshTools(); }); open = false; };
  ctx.closeHomePage = close;
  const old = ctx.home; ctx.home = tab => (!tab || tab === 'paths') ? ctx.homePage() : old(tab);
  document.addEventListener('keydown', e => { if (open && e.key === 'Escape') close(); });
  const brand = document.querySelector('#titlebar .brand'); if (brand) { brand.setAttribute('role', 'button'); brand.tabIndex = 0; brand.title = 'Home'; brand.style.cursor = 'pointer'; brand.onclick = ctx.homePage; brand.onkeydown = e => { if (e.key === 'Enter') ctx.homePage(); }; }
  // open on Home when the app starts
  if (!navigator.webdriver) { const wait = setInterval(() => { if (ctx.booting === false) { clearInterval(wait); ctx.closeModal(); open = true; root.hidden = false; draw(); } }, 200); }
  ctx.homeState = { get open() { return open; }, list, keep };
}
