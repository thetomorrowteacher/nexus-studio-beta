// Nexus Studio — Pre-Production start screen (owner addition O4). Clicking Pre-Production opens "What are you making?"
// with nine clear places to start instead of a blank board. Five of them are the existing studios (Whiteboard,
// Script, Storyboard, Story & World / Characters); four are small tools that live here: Mood board, Shot list,
// Schedule and Pitch deck. Their data is saved inside the project as plus.pre (optional; old files load without it).
import { h } from './ui.js';
import { askConfirm, askPrompt, snapStack, toolTail } from './commands.js';

const ICON = d => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); s.setAttribute('class', 'pre-ic'); const p = document.createElementNS(s.namespaceURI, 'path'); p.setAttribute('d', d); s.append(p); return s; };
export const PRE_OPTIONS = [
  { id: 'idea', name: 'Start from an idea', line: 'One sentence in, a full plan out.', about: 'Type what you want to make. Copilot drafts a script, a storyboard and a to-do list you can change.', tools: ['Idea prompt', 'Plan outline', 'To-do list'], feeds: ['Script', 'Storyboard'], d: 'M12 3a6 6 0 0 0-3 11v3h6v-3a6 6 0 0 0-3-11zM10 21h4' },
  { id: 'brainstorm', name: 'Brainstorm', line: 'Sticky notes, worst ideas first, then flip them.', about: 'A wall of sticky notes for you or your team. Group them, vote, and flip a bad idea into a good one.', tools: ['Sticky notes', 'Groups', 'Vote', 'Flip an idea'], feeds: ['Script', 'Pitch deck'], d: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z', studio: 'board' },
  { id: 'mood', name: 'Mood board', line: 'Collect colors, pictures and type that feel right.', about: 'Drop in pictures, pull colors from them and save the palette for every studio to use.', tools: ['Picture grid', 'Pick color', 'Palette', 'Type samples'], feeds: ['Art', 'Design', 'Arcade'], d: 'M4 5h16v14H4zM4 15l5-5 4 4 3-3 4 4', view: 'mood' },
  { id: 'script', name: 'Script', line: 'Write scenes, lines and narration.', about: 'A script page that knows scenes, speakers and timing, with read-aloud so you can hear it.', tools: ['Scenes', 'Dialogue', 'Read aloud', 'Timing'], feeds: ['Storyboard', 'Sound', 'Video'], d: 'M6 3h9l4 4v14H6zM9 11h7M9 15h7M9 7h3', studio: 'script' },
  { id: 'storyboard', name: 'Storyboard', line: 'Draw each shot in order.', about: 'Sketch your shots frame by frame with the same Draw, Text and Cut tools as the other studios, then send the frames straight into Video.', tools: ['Frames', 'Draw', 'Text', 'Shot notes', 'Play as animatic'], feeds: ['Video', 'Shot list'], d: 'M3 5h8v6H3zM13 5h8v6h-8zM3 13h8v6H3zM13 13h8v6h-8z', studio: 'storyboard' },
  { id: 'shots', name: 'Shot list', line: 'A checklist of what to film or record.', about: 'Turn your storyboard into a checklist with camera angle, place and who is in it.', tools: ['Checklist', 'Angles', 'Places', 'Who is needed'], feeds: ['Video', 'Schedule'], d: 'M5 6h2M10 6h9M5 12h2M10 12h9M5 18h2M10 18h9', view: 'shots' },
  { id: 'world', name: 'Characters and world', line: 'Who is in it and where it happens.', about: 'Character sheets and world notes for stories, games and brands, ready to use as sprites or 3D references.', tools: ['Character sheet', 'World map', 'Names and traits'], feeds: ['Art', 'Arcade', '3D'], d: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0', studio: 'story' },
  { id: 'schedule', name: 'Schedule', line: 'Plan the work against your checkpoint.', about: 'Lay out your steps on a simple timeline and see them next to your task due dates.', tools: ['Timeline', 'Due dates', 'Team roles'], feeds: ['Post-Production'], d: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4', view: 'schedule' },
  { id: 'pitch', name: 'Pitch deck', line: 'Explain your idea to a client in a few slides.', about: 'A short deck built from your idea, mood board and storyboard, ready to present or turn in.', tools: ['Slides', 'Speaker notes', 'Present'], feeds: ['Design', 'Post-Production'], d: 'M3 4h18v12H3zM12 16v4M8 20h8', view: 'pitch' },
];
const SHOTS = ['', 'EWS', 'WS', 'MS', 'CU', 'ECU', 'OTS', 'POV', 'HI', 'LO'];
const T = (s, n) => String(s ?? '').slice(0, n), hexOk = c => /^#[0-9a-f]{6}$/i.test(c);
const FONTS = [['display', 'Display', '800 22px "Geist",system-ui,sans-serif'], ['clean', 'Clean', '500 20px system-ui,sans-serif'], ['serif', 'Serif', '600 21px Georgia,serif'], ['mono', 'Mono', '500 18px ui-monospace,monospace']];

export function initPreProd(ctx) {
  const { bus } = ctx; const uid = () => ctx.uid() + ctx.uid().slice(0, 3);
  const root = h('div', { id: 'prehome', class: 'studio pre', hidden: true, role: 'region', 'aria-label': 'Pre-Production' }); document.body.append(root);
  const top = h('div', { class: 'st-top' }), body = h('div', { class: 'pre-body nx-stage' }), status = h('div', { class: 'nx-status' }); root.append(top, body, status);
  let open = false, view = 'home', picked = 'storyboard', pickCol = null;
  const data = () => { const P = ctx.plus ? ctx.plus.data : (ctx._preData ||= {}); const d = (P.pre && typeof P.pre === 'object') ? P.pre : (P.pre = {});
    if (typeof d.idea !== 'string') d.idea = ''; if (!d.mood || typeof d.mood !== 'object') d.mood = {}; if (!Array.isArray(d.mood.pics)) d.mood.pics = []; if (!Array.isArray(d.mood.colors)) d.mood.colors = []; if (typeof d.mood.font !== 'string') d.mood.font = 'display'; if (typeof d.mood.words !== 'string') d.mood.words = '';
    if (!Array.isArray(d.schedule)) d.schedule = []; if (!d.pitch || typeof d.pitch !== 'object') d.pitch = {}; if (!Array.isArray(d.pitch.slides)) d.pitch.slides = []; return d; };
  const stack = snapStack(ctx, 'prehome', { get: () => ({ pre: data(), sb: ctx.project.storyboard || null }), set: s => { (ctx.plus ? ctx.plus.data : ctx._preData).pre = s.pre; if (s.sb) { ctx.project.storyboard = s.sb; ctx.storyboard && ctx.storyboard.refresh && ctx.storyboard.refresh(); } draw(); } });
  const save = () => { stack.commit(); bus.emit('changed'); };
  const panels = () => { const s = ctx.project.storyboard; return s && Array.isArray(s.panels) ? s.panels : []; };

  /* ---------- top bar: studio tabs, then the same nine tools as tabs ---------- */
  function drawTop() {
    let nav = null; try { nav = ctx.pageTabs('world'); } catch (e) { nav = null; }
    if (nav && nav.querySelectorAll) { nav.querySelectorAll('button.on').forEach(b => { b.classList.remove('on'); b.removeAttribute('aria-current'); }); const me = [...nav.querySelectorAll('button')].find(b => b.textContent.trim() === 'Pre-Production'); if (me) { me.classList.add('on'); me.setAttribute('aria-current', 'page'); } }
    const tabs = h('nav', { class: 'plan-tabs pre-tabs nx-toolbar', 'aria-label': 'Pre-Production tools' }, h('button', { class: view === 'home' ? 'on' : '', 'aria-current': view === 'home' ? 'page' : null, onclick: () => show('home') }, 'Start'),
      PRE_OPTIONS.filter(o => o.id !== 'idea').map(o => h('button', { class: view === o.view && o.view ? 'on' : '', 'aria-current': view === o.view && o.view ? 'page' : null, title: o.line, onclick: () => go(o) }, o.name)),
      view !== 'home' ? toolTail(ctx, 'prehome', { onExport: view === 'shots' ? exportShots : view === 'schedule' ? exportSchedule : null, exportLabel: 'Export' }) : null);
    top.replaceChildren(nav, tabs);
  }
  function go(o) { if (o.studio) { hide(); ctx.goStudio(o.studio); } else if (o.view) show(o.view); else { show('home'); setTimeout(() => root.querySelector('#pre-idea')?.focus(), 0); } }

  /* ---------- start screen ---------- */
  function recent() {
    const out = [], p = ctx.project, d = data(), add = (name, meta, o) => out.push({ name, meta, o });
    const opt = id => PRE_OPTIONS.find(x => x.id === id);
    if (panels().length) add('Storyboard', panels().length + ' panels', opt('storyboard'));
    if (p.script && p.script.lines && p.script.lines.length) add('Script', p.script.lines.length + ' lines', opt('script'));
    if (p.board) add('Brainstorm board', 'Whiteboard', opt('brainstorm'));
    if (p.lore) add('Characters and world', 'Story & World', opt('world'));
    if (d.mood.pics.length || d.mood.colors.length) add('Mood board', d.mood.pics.length + ' pictures · ' + d.mood.colors.length + ' colors', opt('mood'));
    if (panels().some(x => x.done || x.place || x.who)) add('Shot list', panels().filter(x => x.done).length + ' of ' + panels().length + ' done', opt('shots'));
    if (d.schedule.length) add('Schedule', d.schedule.filter(x => x.done).length + ' of ' + d.schedule.length + ' done', opt('schedule'));
    if (d.pitch.slides.length) add('Pitch deck', d.pitch.slides.length + ' slides', opt('pitch'));
    return out;
  }
  function planIdea() {
    const d = data(), idea = T(root.querySelector('#pre-idea')?.value, 300).trim(); if (!idea) { ctx.toast('Type your idea in one sentence first.'); root.querySelector('#pre-idea')?.focus(); return; }
    d.idea = idea; if (!d.schedule.length) ['Brainstorm three versions of the idea', 'Write the script', 'Draw the storyboard', 'Make the shot list', 'Create it in the studios', 'Export and turn in'].forEach(t => d.schedule.push({ id: uid(), text: t, due: '', who: '', done: false }));
    save(); ctx.toast('Plan started: your idea is saved and a to-do list is in Schedule.', { action: { label: 'Open Schedule', fn: () => show('schedule') } }); draw();
  }
  function home() {
    const d = data(), sel = PRE_OPTIONS.find(o => o.id === picked) || PRE_OPTIONS[4], step = PRE_OPTIONS.indexOf(sel) + 1, rec = recent();
    const idea = h('input', { id: 'pre-idea', type: 'text', maxlength: 300, placeholder: 'Type your idea in one sentence', value: d.idea, onchange: e => { d.idea = T(e.target.value, 300); save(); }, onkeydown: e => { if (e.key === 'Enter') planIdea(); } });
    return h('div', { class: 'pre-home' },
      h('div', { class: 'pre-main' },
        h('div', { class: 'pre-kicker' }, 'PRE-PRODUCTION'), h('h1', null, 'What are you making?'),
        h('div', { class: 'pre-idea' }, h('label', { for: 'pre-idea' }, 'Your idea'), idea, h('button', { class: 'nx-tool', 'data-dictate': '#pre-idea', 'aria-label': 'Dictate your idea', title: 'Dictate' }, 'Mic'),
          h('button', { class: 'ai primary', 'data-ai': 'script.fromIdea', 'data-ai-arg': '#pre-idea', onclick: () => { d.idea = T(idea.value, 300); save(); } }, 'Plan it with Copilot'), h('button', { class: 'pre-plan', onclick: planIdea, title: 'Save the idea and start a to-do list' }, 'Start a plan')),
        h('div', { class: 'pre-kicker' }, 'OR PICK WHERE TO START'),
        h('div', { class: 'pre-grid', role: 'list' }, PRE_OPTIONS.map(o => h('button', { class: 'pre-card nx-card' + (o.id === picked ? ' on' : ''), role: 'listitem', 'data-opt': o.id, 'aria-pressed': String(o.id === picked), onclick: () => { if (picked === o.id) return go(o); picked = o.id; draw(); root.querySelector('[data-opt="' + o.id + '"]')?.focus(); }, ondblclick: () => go(o) }, h('span', { class: 'pre-card-h' }, ICON(o.d), h('span', null, o.name)), h('span', { class: 'pre-card-l' }, o.line)))),
        h('div', { class: 'pre-kicker' }, 'PICK UP WHERE YOU LEFT OFF'),
        h('div', { class: 'pre-recent' }, rec.length ? rec.map(r => h('button', { class: 'chip', onclick: () => go(r.o) }, h('b', null, r.name), h('small', null, r.meta))) : h('span', { class: 'hint' }, 'Nothing yet. Whatever you start here will be listed so you can jump back in.'))),
      h('aside', { class: 'pre-aside nx-panel', 'data-hud': '', 'aria-live': 'polite' },
        h('div', { class: 'pre-kicker' }, 'STEP ' + step + ' OF 9'), h('h2', null, sel.name), h('p', null, sel.about),
        h('div', { class: 'pre-kicker' }, 'TOOLS INSIDE'), h('div', { class: 'pre-tags' }, sel.tools.map(t => h('span', { class: 'chip' }, t))),
        h('div', { class: 'pre-kicker' }, 'SENDS YOUR WORK TO'), h('div', { class: 'pre-tags' }, sel.feeds.map(t => h('span', { class: 'chip' }, t))),
        h('button', { class: 'primary pre-open', onclick: () => go(sel) }, 'Open ' + sel.name), h('p', { class: 'hint' }, 'Everything here saves by itself and shows up in the asset tray.')));
  }

  /* ---------- mood board ---------- */
  const shrink = (src, max = 720) => new Promise((res, rej) => { const im = new Image(); im.onload = () => { const k = Math.min(1, max / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(im.width * k)); c.height = Math.max(1, Math.round(im.height * k)); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); res(c.toDataURL('image/jpeg', .82)); }; im.onerror = () => rej(new Error('That picture could not be opened.')); im.src = src; });
  async function addPic(src, name) { const d = data(); if (d.mood.pics.length >= 24) { ctx.toast('A mood board holds 24 pictures. Remove one first.'); return false; } try { d.mood.pics.push({ id: uid(), name: T(name || 'Picture', 40), src: await shrink(src) }); save(); if (open && view === 'mood') draw(); return true; } catch (e) { ctx.toast(e.message, { err: true }); return false; } }
  const addColor = c => { const d = data(); c = String(c).toLowerCase(); if (!hexOk(c) || d.mood.colors.includes(c)) return; d.mood.colors.push(c); if (d.mood.colors.length > 12) d.mood.colors.shift(); save(); draw(); };
  function pickFrom(e, pic) { const im = e.currentTarget.querySelector('img'); if (!im) return; const r = im.getBoundingClientRect(), c = pickCol || (pickCol = document.createElement('canvas')); c.width = c.height = 1; const x = c.getContext('2d', { willReadFrequently: true });
    try { x.drawImage(im, -((e.clientX - r.left) / r.width) * im.naturalWidth, -((e.clientY - r.top) / r.height) * im.naturalHeight); const p = x.getImageData(0, 0, 1, 1).data; addColor('#' + [p[0], p[1], p[2]].map(v => v.toString(16).padStart(2, '0')).join('')); } catch (err) { ctx.toast('Could not read a color from that picture.'); } }
  function autoPalette() { const d = data(); if (!d.mood.pics.length) return ctx.toast('Add a picture first.'); const c = document.createElement('canvas'); c.width = c.height = 24; const x = c.getContext('2d', { willReadFrequently: true }), bins = new Map(); let left = d.mood.pics.length;
    d.mood.pics.forEach(p => { const im = new Image(); im.onload = () => { x.drawImage(im, 0, 0, 24, 24); const px = x.getImageData(0, 0, 24, 24).data; for (let i = 0; i < px.length; i += 4) { const k = (px[i] >> 5) << 6 | (px[i + 1] >> 5) << 3 | (px[i + 2] >> 5); const b = bins.get(k) || [0, 0, 0, 0]; b[0] += px[i]; b[1] += px[i + 1]; b[2] += px[i + 2]; b[3]++; bins.set(k, b); }
      if (--left === 0) { const top5 = [...bins.values()].sort((a, b) => b[3] - a[3]).slice(0, 5).map(b => '#' + [0, 1, 2].map(i => Math.round(b[i] / b[3]).toString(16).padStart(2, '0')).join('')); d.mood.colors = top5; save(); draw(); } }; im.onerror = () => { --left; }; im.src = p.src; }); }
  function mood() {
    const d = data(), file = h('input', { type: 'file', accept: 'image/*', multiple: true, hidden: true, onchange: async e => { for (const f of e.target.files) { const u = URL.createObjectURL(f); await addPic(u, f.name.replace(/\.[^.]+$/, '')); URL.revokeObjectURL(u); } e.target.value = ''; } });
    const font = FONTS.find(f => f[0] === d.mood.font) || FONTS[0];
    return h('div', { class: 'pre-tool pre-mood' },
      h('div', { class: 'pre-tool-main' }, h('div', { class: 'pre-bar' }, h('h2', null, 'Mood board'), file, h('button', { class: 'primary', onclick: () => file.click() }, 'Add pictures'), h('button', { onclick: () => ctx.library.toggleTray(true), title: 'Drag a picture from the tray onto this board' }, 'From the asset tray'), ctx.writing2 ? h('button', { type: 'button', 'aria-pressed': String(d.mood.mode === 'pins'), title: 'Switch between a tidy grid and a pin board where pictures and notes are joined by threads', onclick: () => { d.mood.mode = d.mood.mode === 'pins' ? 'grid' : 'pins'; save(); draw(); } }, d.mood.mode === 'pins' ? 'Grid view' : '📌 Pin board') : null, h('span', { class: 'hint' }, d.mood.mode === 'pins' ? 'Drag pins, add notes and join them with threads.' : 'Click a picture to pick a color from it.')),
        d.mood.mode === 'pins' && ctx.writing2 ? ctx.writing2.pinBoard(d, save, draw) :
        d.mood.pics.length ? h('div', { class: 'pre-pics', role: 'list' }, d.mood.pics.map(p => h('div', { class: 'pre-pic', role: 'listitem' }, h('button', { class: 'pre-pic-b', 'aria-label': 'Pick a color from ' + p.name, onclick: e => pickFrom(e, p) }, h('img', { src: p.src, alt: p.name, draggable: 'false' })), h('button', { class: 'pre-x', 'aria-label': 'Remove ' + p.name, title: 'Remove', onclick: () => { d.mood.pics = d.mood.pics.filter(q => q.id !== p.id); save(); draw(); } }, 'Remove'))))
          : h('div', { class: 'nx-empty pre-empty' }, h('p', null, 'Collect pictures that feel like your project. Then pull the colors out of them.'), h('button', { class: 'primary', onclick: () => file.click() }, 'Add pictures'))),
      h('aside', { class: 'pre-aside nx-panel nx-inspector' }, h('div', { class: 'pre-kicker nx-head' }, 'PALETTE'),
        h('div', { class: 'pre-swatches' }, d.mood.colors.map(c => h('button', { class: 'pre-sw', style: 'background:' + c, title: c + ' · click to remove', 'aria-label': 'Remove color ' + c, onclick: () => { d.mood.colors = d.mood.colors.filter(q => q !== c); save(); draw(); } })), h('label', { class: 'pre-sw pre-sw-add', title: 'Add a color' }, '+', h('input', { type: 'color', 'aria-label': 'Add a color', onchange: e => addColor(e.target.value) }))),
        h('div', { class: 'btns' }, h('button', { onclick: autoPalette }, 'Palette from my pictures'), h('button', { class: 'ai', 'data-ai': 'design.palette' }, 'Suggest a palette')),
        h('div', { class: 'pre-kicker nx-head' }, 'TYPE SAMPLE'), h('div', { class: 'pre-fonts', role: 'group', 'aria-label': 'Type style' }, FONTS.map(f => h('button', { class: 'chip' + (f[0] === d.mood.font ? ' on' : ''), 'aria-pressed': String(f[0] === d.mood.font), onclick: () => { d.mood.font = f[0]; save(); draw(); } }, f[1]))),
        h('div', { class: 'pre-type', style: 'font:' + font[2] + ';color:' + (d.mood.colors[4] || d.mood.colors[1] || '#e6ebff') + ';background:' + (d.mood.colors[0] || '#101322') }, d.mood.words || d.idea || 'Your title here'),
        h('label', { class: 'pre-field' }, 'Three words for the mood', h('input', { type: 'text', maxlength: 60, value: d.mood.words, placeholder: 'bold, warm, playful', onchange: e => { d.mood.words = T(e.target.value, 60); save(); draw(); } })),
        h('p', { class: 'hint' }, 'The palette and pictures are in the asset tray: use Send to for Design and Art.')));
  }

  /* ---------- shot list (reads and writes the storyboard's panels) ---------- */
  function shotText() { return panels().map((p, i) => [(p.done ? '[x] ' : '[ ] ') + (i + 1), p.shot || '-', p.action || '', p.place ? 'at ' + p.place : '', p.who ? 'with ' + p.who : '', (+p.dur || 3) + 's'].filter(Boolean).join(' · ')).join('\n'); }
  const exportShots = () => ctx.download('shot-list.txt', new Blob(['SHOT LIST\n\n' + shotText() + '\n'], { type: 'text/plain' }));
  function ensureSb() { if (!ctx.project.storyboard || !Array.isArray(ctx.project.storyboard.panels)) ctx.project.storyboard = { panels: [] }; return ctx.project.storyboard.panels; }
  const sbChanged = () => { save(); ctx.storyboard && ctx.storyboard.refresh && ctx.storyboard.refresh(); };
  function shots() {
    const list = panels(), done = list.filter(p => p.done).length;
    const cell = (p, key, ph, max) => h('input', { type: 'text', value: p[key] || '', maxlength: max, placeholder: ph, 'aria-label': ph, onchange: e => { p[key] = T(e.target.value, max); sbChanged(); } });
    return h('div', { class: 'pre-tool pre-shots' }, h('div', { class: 'pre-tool-main' },
      h('div', { class: 'pre-bar' }, h('h2', null, 'Shot list'), h('span', { class: 'nx-readout' }, h('b', null, 'DONE'), h('span', null, done + ' / ' + list.length)), h('button', { class: 'primary', onclick: () => { ensureSb().push({ id: uid(), img: '', photo: false, shot: '', cam: '', action: '', dialogue: '', dur: 3 }); sbChanged(); draw(); } }, 'Add a shot'),
        h('button', { onclick: () => { hide(); ctx.goStudio('storyboard'); } }, 'Open Storyboard'), h('button', { disabled: !list.length, title: 'Put a marker in Video for every shot', onclick: toMarkers }, 'Markers in Video'), h('button', { disabled: !list.length, onclick: toSchedule }, 'Add to Schedule'), h('button', { class: 'ai', 'data-ai': 'storyboard.shots' }, 'Suggest shots')),
      list.length ? h('table', { class: 'pre-table' }, h('thead', null, h('tr', null, ['Done', '#', 'Angle', 'What happens', 'Place', 'Who is needed', 'Seconds'].map(t => h('th', { scope: 'col' }, t)))),
        h('tbody', null, list.map((p, i) => h('tr', { class: p.done ? 'done' : '' }, h('td', null, h('input', { type: 'checkbox', checked: !!p.done, 'aria-label': 'Shot ' + (i + 1) + ' done', onchange: e => { p.done = e.target.checked; sbChanged(); draw(); } })), h('td', null, p.img ? h('img', { src: p.img, alt: '', class: 'pre-thumb' }) : String(i + 1)),
          h('td', null, h('select', { 'aria-label': 'Angle', onchange: e => { p.shot = e.target.value; sbChanged(); } }, SHOTS.map(s => h('option', { value: s, selected: (p.shot || '') === s }, s || 'Angle')))), h('td', null, cell(p, 'action', 'What happens', 300)), h('td', null, cell(p, 'place', 'Place', 60)), h('td', null, cell(p, 'who', 'Who is needed', 80)),
          h('td', null, h('input', { type: 'number', min: 1, max: 60, step: .5, value: +p.dur || 3, 'aria-label': 'Seconds', onchange: e => { p.dur = Math.min(60, Math.max(1, +e.target.value || 3)); sbChanged(); } }))))))
        : h('div', { class: 'nx-empty pre-empty' }, h('p', null, 'Your shot list is the storyboard as a checklist. Add a shot here, or draw panels in Storyboard and they appear.'), h('button', { class: 'primary', onclick: () => { ensureSb().push({ id: uid(), img: '', photo: false, shot: 'WS', cam: '', action: '', dialogue: '', dur: 3 }); sbChanged(); draw(); } }, 'Add the first shot'))));
  }
  function toMarkers() { let t = 0; const marks = panels().map((p, i) => { const m = { t, name: 'Shot ' + (i + 1) + (p.action ? ': ' + T(p.action, 40) : '') }; t += +p.dur || 3; return m; });
    if (ctx.video && typeof ctx.video.addMarkers === 'function') { const r = ctx.video.addMarkers(marks); ctx.toast((r && r.note) || marks.length + ' markers added to the Video timeline.', { action: { label: 'Open Video', fn: () => { hide(); ctx.goStudio('video'); } } }); }
    else if (ctx.storyboard && ctx.storyboard.toVideo) { ctx.storyboard.toVideo(); } else ctx.toast('Open Storyboard and use Send to Video.'); }
  function toSchedule() { const d = data(); let n = 0; panels().forEach((p, i) => { const text = 'Shot ' + (i + 1) + ': ' + T(p.action || p.shot || 'film it', 80); if (!d.schedule.some(s => s.text === text)) { d.schedule.push({ id: uid(), text, due: '', who: T(p.who, 40), done: !!p.done }); n++; } }); save(); ctx.toast(n ? n + ' steps added to Schedule.' : 'Schedule already has these shots.', { action: { label: 'Open Schedule', fn: () => show('schedule') } }); }

  /* ---------- schedule / checklist ---------- */
  const exportSchedule = () => ctx.download('schedule.txt', new Blob(['SCHEDULE\n\n' + data().schedule.map(s => (s.done ? '[x] ' : '[ ] ') + s.text + (s.due ? ' · due ' + s.due : '') + (s.who ? ' · ' + s.who : '')).join('\n') + '\n'], { type: 'text/plain' }));
  function schedule() {
    const d = data(), list = d.schedule, tasksBox = h('div', { class: 'pre-tasks' }, h('p', { class: 'hint' }, 'Join a class in the Class Hub to see your task due dates here.'));
    Promise.resolve(ctx.tasks ? ctx.tasks.list() : []).then(ts => { if (ts && ts.length) tasksBox.replaceChildren(...ts.slice(0, 8).map(t => h('div', { class: 'pre-task' }, h('b', null, T(t.title, 80)), h('small', null, T([t.meta, t.due ? 'due ' + t.due : ''].filter(Boolean).join(' · '), 120))))); }).catch(() => {});
    const addStep = () => { list.push({ id: uid(), text: '', due: '', who: '', done: false }); save(); draw(); setTimeout(() => { const i = root.querySelectorAll('.pre-step input[type=text]'); i[i.length - 2]?.focus(); }, 0); };
    const sorted = list.slice().sort((a, b) => (a.due || '9999').localeCompare(b.due || '9999'));
    return h('div', { class: 'pre-tool pre-sched' },
      h('div', { class: 'pre-tool-main' }, h('div', { class: 'pre-bar' }, h('h2', null, 'Schedule'), h('span', { class: 'nx-readout' }, h('b', null, 'DONE'), h('span', null, list.filter(s => s.done).length + ' / ' + list.length)), h('button', { class: 'primary', onclick: addStep }, 'Add a step'), h('button', { disabled: !list.some(s => s.done), onclick: () => { d.schedule = list.filter(s => !s.done); save(); draw(); } }, 'Clear finished')),
        list.length ? h('div', { class: 'pre-steps', role: 'list' }, list.map((s, i) => h('div', { class: 'pre-step' + (s.done ? ' done' : ''), role: 'listitem' },
          h('input', { type: 'checkbox', checked: !!s.done, 'aria-label': 'Done: ' + (s.text || 'step ' + (i + 1)), onchange: e => { s.done = e.target.checked; save(); draw(); } }), h('input', { type: 'text', value: s.text, maxlength: 140, placeholder: 'What needs doing?', 'aria-label': 'Step', onchange: e => { const had = /\[\[/.test(s.text); s.text = T(e.target.value, 140); save(); if (had || /\[\[/.test(s.text)) draw(); } }),
          h('input', { type: 'date', value: /^\d{4}-\d\d-\d\d$/.test(s.due) ? s.due : '', 'aria-label': 'Due date', onchange: e => { s.due = e.target.value; save(); draw(); } }), h('input', { type: 'text', class: 'pre-who', value: s.who || '', maxlength: 40, placeholder: 'Who', 'aria-label': 'Who does it', onchange: e => { s.who = T(e.target.value, 40); save(); } }),
          ...(ctx.link ? ctx.link.buttons(s.text) : []),
          h('button', { class: 'pre-x', 'aria-label': 'Move up', disabled: i === 0, onclick: () => { list.splice(i - 1, 0, list.splice(i, 1)[0]); save(); draw(); } }, 'Up'), h('button', { class: 'pre-x', 'aria-label': 'Remove step', onclick: () => { list.splice(i, 1); save(); draw(); } }, 'Remove'))))
          : h('div', { class: 'nx-empty pre-empty' }, h('p', null, 'Break the project into steps, give each a date and a person, and tick them off.'), h('button', { class: 'primary', onclick: addStep }, 'Add the first step'))),
      h('aside', { class: 'pre-aside nx-panel nx-inspector' }, h('div', { class: 'pre-kicker nx-head' }, 'TIMELINE'), h('ol', { class: 'pre-line' }, sorted.filter(s => s.text).slice(0, 12).map(s => h('li', { class: s.done ? 'done' : '' }, h('b', null, s.due || 'No date'), h('span', null, s.text)))), h('div', { class: 'pre-kicker nx-head' }, 'YOUR TASKS'), tasksBox));
  }

  /* ---------- pitch deck: a few slides built from the idea, mood board and storyboard, made into Design pages ---------- */
  function pitchDraft() { const d = data(), list = panels(); d.pitch.slides = [
    { id: uid(), title: T(d.idea || (ctx.$('proj-name')?.value) || 'My idea', 80), body: 'A pitch by ' + T(ctx.user?.name || 'me', 40), notes: 'Say the idea in one breath.' },
    { id: uid(), title: 'The idea', body: T(d.idea || 'What is it, and who is it for?', 240), notes: 'Why does this matter to the client?' },
    { id: uid(), title: 'Look and feel', body: T(d.mood.words || 'Three words for the mood', 120), notes: 'Show the mood board colors.' },
    { id: uid(), title: 'The story', body: T(list.slice(0, 4).map((p, i) => (i + 1) + '. ' + (p.action || 'Shot')).join('\n') || 'Beginning, middle, end.', 400), notes: 'Walk through the storyboard.' },
    { id: uid(), title: 'What happens next', body: T(d.schedule.filter(s => !s.done).slice(0, 4).map(s => '• ' + s.text).join('\n') || 'Next steps and what I need.', 400), notes: 'Ask for feedback.' }]; save(); draw(); }
  function pitchToDesign() { const d = data(); if (!ctx.design || typeof ctx.design.applyLayout !== 'function') return ctx.toast('Design is not ready yet. Try again in a moment.');
    const c = d.mood.colors, bg = c[0] || '#0e1530', fg = c[4] || c[1] || '#ffffff', ac = c[2] || c[1] || '#3de0ff'; let n = 0;
    d.pitch.slides.forEach(s => { const r = ctx.design.applyLayout({ bg, items: [{ t: 'rect', x: .08, y: .14, w: .12, h: .012, fill: ac }, { t: 'text', x: .08, y: .18, w: .84, size: .1, text: s.title, font: d.mood.font, weight: 700, align: 'left', color: fg }, { t: 'text', x: .08, y: .46, w: .84, size: .045, text: s.body, font: 'clean', weight: 400, align: 'left', color: fg }] }, { page: 'new' }); if (r && r.ok !== false) n++; });
    ctx.toast(n + ' slides added to Design as new pages.', { action: { label: 'Open Design', fn: () => { hide(); ctx.goStudio('design'); } } }); }
  function present(i = 0) { const d = data(), sl = d.pitch.slides; if (!sl.length) return; const c = d.mood.colors; const stage = h('div', { class: 'pre-present', tabindex: 0, role: 'dialog', 'aria-label': 'Presenting', style: 'background:' + (c[0] || '#0e1530') + ';color:' + (c[4] || c[1] || '#ffffff') });
    const showS = () => stage.replaceChildren(h('h1', null, sl[i].title), h('p', null, sl[i].body), h('div', { class: 'pre-present-bar' }, h('button', { onclick: () => { i = Math.max(0, i - 1); showS(); } }, 'Back'), h('span', null, (i + 1) + ' / ' + sl.length), h('button', { onclick: () => { i = Math.min(sl.length - 1, i + 1); showS(); } }, 'Next'), h('button', { onclick: () => stage.remove() }, 'Close')));
    stage.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Escape') stage.remove(); else if (e.key === 'ArrowRight' || e.key === ' ') { i = Math.min(sl.length - 1, i + 1); showS(); } else if (e.key === 'ArrowLeft') { i = Math.max(0, i - 1); showS(); } }); root.append(stage); showS(); stage.focus(); }
  function pitch() {
    const d = data(), sl = d.pitch.slides;
    return h('div', { class: 'pre-tool pre-pitch' }, h('div', { class: 'pre-tool-main' },
      h('div', { class: 'pre-bar' }, h('h2', null, 'Pitch deck'), h('button', { class: sl.length ? '' : 'primary', onclick: async () => { if (sl.length && !await askConfirm(ctx, 'Replace these slides with a new draft from your idea, mood board and storyboard?', { ok: 'Replace', danger: true })) return; pitchDraft(); } }, sl.length ? 'Draft again' : 'Draft from my plan'),
        h('button', { onclick: () => { sl.push({ id: uid(), title: 'New slide', body: '', notes: '' }); save(); draw(); } }, 'Add a slide'), h('button', { disabled: !sl.length, onclick: () => present(0) }, 'Present'), h('button', { class: sl.length ? 'primary' : '', disabled: !sl.length, onclick: pitchToDesign }, 'Make Design pages')),
      sl.length ? h('div', { class: 'pre-slides', role: 'list' }, sl.map((s, i) => h('div', { class: 'pre-slide nx-card', role: 'listitem' }, h('div', { class: 'pre-slide-n' }, String(i + 1)),
        h('input', { type: 'text', value: s.title, maxlength: 80, 'aria-label': 'Slide ' + (i + 1) + ' title', onchange: e => { s.title = T(e.target.value, 80); save(); } }), h('textarea', { rows: 3, maxlength: 400, 'aria-label': 'Slide ' + (i + 1) + ' text', value: s.body, onchange: e => { s.body = T(e.target.value, 400); save(); } }),
        (() => { const ta = h('textarea', { rows: 2, maxlength: 300, class: 'pre-notes', placeholder: 'Speaker notes', 'aria-label': 'Speaker notes', value: s.notes || '', onchange: e => { s.notes = T(e.target.value, 300); save(); } }); return ctx.rich ? h('div', { class: 'pre-notes-box' }, ta, ctx.rich.formatButton(ta, { label: 'Speaker notes' })) : ta; })(),
        h('div', { class: 'btns' }, h('button', { class: 'nx-tool', 'data-tts': 'self', 'aria-label': 'Read the notes aloud', title: 'Read aloud' }, (s.notes && ctx.rich ? ctx.rich.plain(s.notes) : s.notes) || s.body), h('button', { disabled: i === 0, onclick: () => { sl.splice(i - 1, 0, sl.splice(i, 1)[0]); save(); draw(); } }, 'Up'), h('button', { class: 'danger', onclick: () => { sl.splice(i, 1); save(); draw(); } }, 'Remove')))))
        : h('div', { class: 'nx-empty pre-empty' }, h('p', null, 'A pitch deck explains your idea in five slides. Start with a draft built from your idea, mood board and storyboard.'), h('button', { class: 'primary', onclick: pitchDraft }, 'Draft from my plan'))));
  }

  /* ---------- show / hide ---------- */
  function draw() { if (!open) return; drawTop(); body.replaceChildren(view === 'mood' ? mood() : view === 'shots' ? shots() : view === 'schedule' ? schedule() : view === 'pitch' ? pitch() : home());
    const d = data(); if (ctx.hud && typeof ctx.hud.status === 'function') ctx.hud.status('prehome', [{ k: 'STUDIO', v: 'Pre-Production' }], 'base'); ctx.status('prehome', [{ k: 'TOOL', v: view === 'home' ? 'Start' : (PRE_OPTIONS.find(o => o.view === view) || {}).name || view }, { k: 'SHOTS', v: panels().length }, { k: 'STEPS', v: d.schedule.filter(s => s.done).length + '/' + d.schedule.length }, { k: 'PALETTE', v: d.mood.colors.length }]); }
  function show(v = 'home') { view = v; if (!open) { open = true; root.hidden = false; stack.reset(); } draw(); }
  function hide() { if (!open) return; open = false; root.hidden = true; }
  bus.on('project-loaded', () => { if (open) { stack.reset(); draw(); } }); bus.on('plus-restored', () => open && draw());
  // the plan's to-do list (the Schedule): the AI planner adds steps here, as one undo step
  bus.on('studio', id => { if (id === 'prehome') setTimeout(() => { if (ctx.hud && typeof ctx.hud.status === 'function') ctx.hud.status('prehome', [{ k: 'STUDIO', v: 'Pre-Production' }], 'base'); }, 0); });
  ctx.plan = { addTodos: list => { const d = data(); let n = 0; (Array.isArray(list) ? list : []).slice(0, 40).forEach(t => { const text = T(t && (t.text || t.title) || t, 140).trim(); if (text && !d.schedule.some(s => s.text === text)) { d.schedule.push({ id: uid(), text, due: T(t && t.due || '', 20), who: T(t && t.who || '', 40), done: false }); n++; } }); if (n) { save(); if (open) draw(); } return { ok: n > 0, count: n }; }, todos: () => data().schedule.map(s => ({ ...s })) };
  ctx.preProd = { open: show, close: hide, get isOpen() { return open; }, get view() { return view; }, data, options: PRE_OPTIONS, addPicture: addPic, addColor };
  ctx.addCommand({ id: 'go:prehome', label: 'Go to the Pre-Production start screen', run: () => ctx.goStudio('plan-home') });
  PRE_OPTIONS.filter(o => o.view).forEach(o => ctx.addCommand({ id: 'pre:' + o.view, label: 'Open ' + o.name, run: () => { ctx.goStudio('plan-home'); show(o.view); } }));

  /* library: the mood board feeds every studio */
  ctx.library.provide('prehome', () => { const d = data(), out = d.mood.pics.map((p, i) => ({ id: 'pre:pic:' + p.id, kind: 'image', name: p.name || 'Mood picture ' + (i + 1), from: 'prehome', thumb: p.src, get: () => ({ url: p.src }) }));
    if (d.mood.colors.length) out.unshift({ id: 'pre:palette', kind: 'palette', name: 'Mood board palette', from: 'prehome', main: view === 'mood', colors: d.mood.colors.slice(), get: () => ({ colors: d.mood.colors.slice() }) });
    if (panels().length) out.push({ id: 'pre:shots', kind: 'text', name: 'Shot list', from: 'prehome', main: view === 'shots', get: () => ({ text: shotText() }) }); return out; });
  ctx.library.accept('prehome', { kinds: ['image', 'palette'], label: 'Mood board', take: async item => { if (item.kind === 'palette') { const p = await item.get(); (p.colors || []).filter(hexOk).slice(0, 8).forEach(c => { const d = data(); if (!d.mood.colors.includes(c.toLowerCase())) d.mood.colors.push(c.toLowerCase()); }); save(); draw(); return { note: 'Colors added to the mood board palette.' }; } return await addPic(await ctx.library.toDataURL(item, 720), item.name); } });

  if (!document.getElementById('nx-preprod-style')) document.head.append(h('style', { id: 'nx-preprod-style', textContent: CSS }));
}

const CSS = `
:where(#prehome){display:flex;flex-direction:column}:where(#prehome[hidden]){display:none}
:where(.pre-body){flex:1 1 auto;overflow:auto;min-height:0}
:where(.pre-home,.pre-tool){display:grid;grid-template-columns:minmax(0,1fr) 340px;gap:24px;padding:28px 32px;max-width:1360px;margin:0 auto;box-sizing:border-box}
:where(.pre-tool.pre-shots,.pre-tool.pre-pitch){grid-template-columns:minmax(0,1fr)}
:where(.pre-kicker){font:500 10px/1.2 ui-monospace,monospace;letter-spacing:.12em;color:var(--mute,#7f88a8);margin:18px 0 8px;text-transform:uppercase}
:where(.pre-main h1){font-size:34px;line-height:1.1;margin:0 0 16px}:where(.pre-aside h2,.pre-bar h2){font-size:20px;margin:0}
:where(.pre-idea){display:flex;gap:8px;align-items:center;flex-wrap:wrap}:where(.pre-idea label){position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
:where(.pre-idea input){flex:1 1 260px;min-height:44px;padding:0 14px;border-radius:10px;border:1px solid var(--line2,#33406a);background:var(--s2,#151a2c);color:inherit;font:inherit;font-size:15px}
:where(.pre-grid){display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}
:where(.pre-card){display:flex;flex-direction:column;gap:6px;align-items:flex-start;text-align:left;padding:14px;min-height:92px;border-radius:10px;border:1px solid var(--line,#222a45);background:var(--s1,#101322);color:inherit;font:inherit;cursor:pointer}
:where(.pre-card.on){border-color:var(--ac,#00d4ff);background:var(--s3,#1c2238)}:where(.pre-card:hover){border-color:var(--line2,#33406a)}
:where(.pre-card-h){display:flex;gap:8px;align-items:center;font-weight:600;font-size:14px}:where(.pre-card-l){font-size:12px;color:var(--dim,#a3add0);line-height:1.4}
:where(.pre-ic){width:20px;height:20px;fill:none;stroke:var(--ac,#00d4ff);stroke-width:1.6;stroke-linecap:round;stroke-linejoin:round;flex:none}
:where(.pre-recent,.pre-tags,.pre-fonts){display:flex;gap:8px;flex-wrap:wrap}:where(.pre-recent .chip){display:flex;flex-direction:column;align-items:flex-start;gap:2px;padding:8px 12px;border-radius:8px;border:1px solid var(--line,#222a45);background:var(--s1,#101322);color:inherit;cursor:pointer;font:inherit;font-size:13px}
:where(.pre-recent small){color:var(--mute,#7f88a8);font-size:11px}
:where(.pre-tags .chip,.pre-fonts .chip){font-size:12px;padding:4px 10px;border-radius:99px;border:1px solid var(--line2,#33406a);background:none;color:inherit}:where(.pre-fonts .chip){cursor:pointer}:where(.pre-fonts .chip.on){border-color:var(--ac,#00d4ff);background:var(--ac-soft,rgba(0,212,255,.14))}
:where(.pre-aside){align-self:start;padding:18px;border-radius:10px;border:1px solid var(--line2,#33406a);background:var(--s1,#101322);position:sticky;top:12px}
:where(.pre-aside p){color:var(--dim,#a3add0);font-size:13px;line-height:1.5}:where(.pre-open){width:100%;min-height:44px;margin-top:18px}
:where(.pre-bar){display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:14px}:where(.pre-bar h2){margin-right:auto}
:where(.pre-pics){display:grid;grid-template-columns:repeat(auto-fill,minmax(170px,1fr));gap:10px}:where(.pre-pic){position:relative}
:where(.pre-pic-b){display:block;width:100%;padding:0;border:1px solid var(--line,#222a45);border-radius:8px;overflow:hidden;background:none;cursor:crosshair}:where(.pre-pic img){display:block;width:100%;height:140px;object-fit:cover}
:where(.pre-x){font-size:11px;padding:3px 8px;border-radius:6px;border:1px solid var(--line2,#33406a);background:var(--s2,#151a2c);color:inherit;cursor:pointer}:where(.pre-pic .pre-x){position:absolute;right:6px;top:6px}
:where(.pre-swatches){display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px}:where(.pre-sw){width:36px;height:36px;border-radius:8px;border:1px solid var(--line2,#33406a);cursor:pointer;display:grid;place-items:center;color:inherit;position:relative}
:where(.pre-sw-add input){position:absolute;inset:0;opacity:0;cursor:pointer}
:where(.pre-type){padding:18px 14px;border-radius:8px;border:1px solid var(--line,#222a45);margin:8px 0}
:where(.pre-field){display:flex;flex-direction:column;gap:4px;font-size:12px;color:var(--dim,#a3add0)}:where(.pre-field input,.pre-table input[type=text],.pre-table select,.pre-table input[type=number],.pre-step input[type=text],.pre-step input[type=date],.pre-slide input,.pre-slide textarea){min-height:34px;padding:4px 8px;border-radius:6px;border:1px solid var(--line,#222a45);background:var(--s2,#151a2c);color:inherit;font:inherit;font-size:13px;box-sizing:border-box;width:100%}
:where(.pre-table){width:100%;border-collapse:collapse;font-size:13px}:where(.pre-table th){text-align:left;font:500 10px ui-monospace,monospace;letter-spacing:.08em;text-transform:uppercase;color:var(--mute,#7f88a8);padding:6px}:where(.pre-table td){padding:4px 6px;border-top:1px solid var(--line,#222a45);vertical-align:middle}
:where(.pre-table tr.done td input[type=text]){opacity:.55;text-decoration:line-through}:where(.pre-thumb){width:56px;height:32px;object-fit:cover;border-radius:4px;display:block}:where(.pre-table input[type=number]){width:70px}
:where(.pre-steps){display:flex;flex-direction:column;gap:6px}:where(.pre-step){display:grid;grid-template-columns:auto minmax(0,1fr) 150px 110px auto auto;gap:6px;align-items:center}:where(.pre-step.done input[type=text]){opacity:.55;text-decoration:line-through}
:where(.pre-line){list-style:none;margin:0;padding:0 0 0 12px;border-left:2px solid var(--line2,#33406a);display:flex;flex-direction:column;gap:8px;font-size:12px}:where(.pre-line li){display:flex;flex-direction:column}:where(.pre-line b){font:500 10px ui-monospace,monospace;color:var(--ac,#00d4ff)}:where(.pre-line li.done){opacity:.5}
:where(.pre-task){display:flex;flex-direction:column;padding:6px 0;border-top:1px solid var(--line,#222a45);font-size:13px}:where(.pre-task small){color:var(--mute,#7f88a8)}
:where(.pre-slides){display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:12px}:where(.pre-slide){display:flex;flex-direction:column;gap:6px;padding:12px;border-radius:10px;border:1px solid var(--line,#222a45);background:var(--s1,#101322)}
:where(.pre-slide-n){font:500 10px ui-monospace,monospace;color:var(--mute,#7f88a8)}:where(.pre-slide [data-tts]){font-size:0}:where(.pre-slide [data-tts])::before{content:'Read aloud';font-size:12px}
:where(.pre-empty){padding:48px 16px;text-align:center;border:1px dashed var(--line2,#33406a);border-radius:10px;color:var(--dim,#a3add0)}
:where(.pre-present){position:fixed;inset:0;z-index:600;display:flex;flex-direction:column;justify-content:center;padding:8vw;outline:none}:where(.pre-present h1){font-size:clamp(28px,6vw,72px);margin:0 0 3vh}:where(.pre-present p){font-size:clamp(16px,2.4vw,30px);white-space:pre-wrap;line-height:1.4;margin:0}
:where(.pre-present-bar){position:absolute;left:0;right:0;bottom:18px;display:flex;gap:10px;justify-content:center;align-items:center}
@media (max-width:1100px){:where(.pre-home,.pre-tool){grid-template-columns:minmax(0,1fr);padding:18px 16px}:where(.pre-aside){position:static}}
@media (max-width:700px){:where(.pre-grid){grid-template-columns:repeat(2,minmax(0,1fr))}:where(.pre-main h1){font-size:26px}:where(.pre-step){grid-template-columns:auto minmax(0,1fr) auto}:where(.pre-step input[type=date],.pre-step .pre-who){grid-column:2}:where(.pre-table th:nth-child(5),.pre-table td:nth-child(5),.pre-table th:nth-child(6),.pre-table td:nth-child(6)){display:none}}
@media (max-width:420px){:where(.pre-grid){grid-template-columns:minmax(0,1fr)}}
`;
