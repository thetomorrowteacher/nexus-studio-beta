// Nexus Studio — Story & World, part of the Pre-Production Workspace. A world bible and a writing desk in one: entries for characters, places, items, groups, events and lore,
// linked with [[double brackets]]; a corkboard, a link map, a timeline, and a manuscript made of chapters.
import { h } from './ui.js';
import { askConfirm, snapStack, toolTail, popMenu } from './commands.js';
import { preStyle, dictBtn, ttsBtn } from './storyboard.js';
const uid = () => Math.random().toString(36).slice(2, 9);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const TYPES = {
  char: { name: 'Character', many: 'Characters', hue: '#f04be0', fields: [['role', 'Role in the story'], ['want', 'What they want'], ['fear', 'What they fear'], ['look', 'How they look'], ['voice', 'How they talk']] },
  place: { name: 'Place', many: 'Places', hue: '#22b8cf', fields: [['kind', 'Kind of place'], ['feel', 'Mood and weather'], ['who', 'Who lives here'], ['secret', 'Its secret']] },
  item: { name: 'Item', many: 'Items', hue: '#f2a516', fields: [['does', 'What it does'], ['owner', 'Who has it'], ['cost', 'Its cost or danger'], ['origin', 'Where it came from']] },
  group: { name: 'Faction', many: 'Factions', hue: '#7c5cff', fields: [['goal', 'Their goal'], ['leader', 'Who leads'], ['rival', 'Their rivals'], ['symbol', 'Their symbol or colours'], ['belief', 'What they believe']] },
  event: { name: 'Event', many: 'Events', hue: '#ff6b5e', fields: [['when', 'When (a number: year, day or order)'], ['where', 'Where'], ['result', 'What changed']] },
  lore: { name: 'Lore', many: 'Lore', hue: '#2bb673', fields: [['rule', 'The rule or fact'], ['why', 'Why it matters']] },
  chapter: { name: 'Chapter', many: 'Chapters', hue: '#8a93a8', fields: [['goal', 'What must happen'], ['pov', 'Whose eyes we see through'], ['status', 'Status (idea, draft, done)']] },
};
const VIEWS = [['write', 'Write'], ['wall', 'Gallery'], ['lanes', 'Story lanes'], ['pulse', 'Writing Pulse'], ['board', 'Corkboard'], ['map', 'Constellation'], ['time', 'Timeline'], ['book', 'Manuscript'], ['rel', 'Relationships'], ['track', 'Trackers'], ['atlas', 'Map'], ['beats', 'Beat board'], ['calendar', 'Calendar'], ['mission', 'Mission'], ['arg', 'Clue trail'], ['collage', 'Collage']];   // the last four are drawn by bible.js
const words = s => (String(s || '').match(/\S+/g) || []).length;

export function initStory(ctx) {
  const { bus } = ctx;
  const root = h('div', { id: 'story', class: 'studio', hidden: true, role: 'dialog', 'aria-label': 'Story & World' }); document.body.append(root);
  const top = h('div', { class: 'st-top' }), body = h('div', { class: 'sy-body' }), statusEl = h('div', { class: 'nx-status' }); root.append(top, body, statusEl); preStyle();
  let L, open = false, view = 'write', cur = null, q = '', seen = -1; const mapHide = new Set();
  // Undo: one step per change. Story & World and Character Design edit the same entries, so each resets its stack when the other has changed them.
  const stack = snapStack(ctx, 'story', { get: () => L, set: s => { L = s; ctx.project.lore = L; seen = ctx._loreTick = (ctx._loreTick || 0) + 1; if (!L.entries.some(e => e.id === cur)) cur = L.entries[0] ? L.entries[0].id : null; if (open) draw(); } });
  const save = () => { ctx.project.lore = L; bus.emit('changed'); stack.commit(); seen = ctx._loreTick = (ctx._loreTick || 0) + 1; };
  const fresh = () => { const was = L; load(); if (L !== was || seen !== (ctx._loreTick || 0)) { stack.reset(); seen = ctx._loreTick = ctx._loreTick || 0; } };
  const load = () => { L = ctx.project.lore && ctx.project.lore.entries ? ctx.project.lore : { entries: [] }; ctx.project.lore = L; if (!L.entries.some(e => e.id === cur)) cur = L.entries[0] ? L.entries[0].id : null; };
  bus.on('project-loaded', () => { L = null; if (open) { fresh(); draw(); } });
  bus.on('genre', () => { if (open && L) bar(); });
  bus.on('book3d', () => { if (open && L) bar(); });
  bus.on('shared-part', p => { if (p === 'lore') { L = null; if (open) { fresh(); draw(); } } });
  const E = id => L.entries.find(e => e.id === id), byName = n => (ctx.loreKit ? ctx.loreKit.byName(L, n) : L.entries.find(e => e.name.trim().toLowerCase() === String(n).trim().toLowerCase()));
  const linksOf0 = e => (ctx.bible ? ctx.bible.mentionsOf(e) : [...new Set([...String(e.body || '').matchAll(/\[\[([^\]\n]+)\]\]/g)].map(m => m[1].trim()))]);
  const linksOf = e => { const a = linksOf0(e); return ctx.loreKit ? [...new Set(a.concat(ctx.loreKit.auto(e, L)))] : a; };
  const openE = x => { cur = x.id; view = 'write'; draw(); };
  // Spoiler locks: with 'Reading as' set to a chapter, entries locked to a later chapter are hidden, the way a reader would meet the world.
  const readerAt = () => (L && L.bible && L.bible.reader) || 0, locked = e => { const n = readerAt(); return !!(n && e && e.spoil && e.spoil > n); };
  const backlinks = e => L.entries.filter(x => x !== e && linksOf(x).some(n => byName(n) === e));
  const add = (type, name, extra) => { const e = { id: uid(), type, name: name || 'New ' + TYPES[type].name.toLowerCase(), fields: {}, body: '', ...extra }; L.entries.push(e); cur = e.id; save(); return e; };
  const go = async n => { let e = byName(n); if (!e) { if (!await askConfirm(ctx, 'There is no entry called "' + n + '" yet. Make it?', { title: 'Make a new entry?', ok: 'Make it' })) return; e = byName(n) || add('lore', String(n).slice(0, 80)); } cur = e.id; view = 'write'; draw(); };
  const btn = (label, fn, title, cls) => h('button', { class: cls || '', title: title || null, onclick: fn }, label);

  function bar() {
    const total = L.entries.filter(e => e.type === 'chapter').reduce((n, e) => n + words(e.body), 0);
    top.replaceChildren(ctx.pageTabs('story'), h('div', { class: 'nx-toolbar' }, h('div', { class: 'sd-views', role: 'tablist', 'aria-label': 'Story views' }, VIEWS.map(([k, l]) => h('button', { class: view === k ? 'on' : '', role: 'tab', 'aria-selected': String(view === k), onclick: () => { view = k; draw(); } }, l))),
        h('span', { class: 'st-spacer' }), h('span', { class: 'hint' }, L.entries.length + ' entries · ' + total + ' words'),
        (() => { const n = L.entries.filter(e => e.type === 'chapter').length; return n && L.entries.some(e => e.spoil) ? h('select', { 'aria-label': 'Reading as', title: 'See the world as a reader would after a chapter: entries locked to later chapters are hidden', onchange: ev => { L.bible = L.bible || {}; L.bible.reader = +ev.target.value || 0; if (E(cur) && locked(E(cur))) cur = (L.entries.find(x => !locked(x)) || {}).id || null; save(); draw(); } }, h('option', { value: 0 }, 'Reading as: the author'), Array.from({ length: n }, (_, i) => h('option', { value: i + 1, selected: readerAt() === i + 1 }, 'Reader after chapter ' + (i + 1)))) : null; })(),
        ctx.book3d ? (() => { const m = ctx.book3d.mini(); if (m) m.onclick = () => ctx.book3d.open(); return m; })() : null,
        ctx.genre ? h('button', { title: 'Genre workspace: a look for these writing pages', onclick: () => ctx.genre.open() }, ctx.genre.get() ? (ctx.genre.list().find(g => g.id === ctx.genre.get().id) || {}).name : 'Genre') : null,
        h('button', { title: 'Format shifter, breakdown, continuity check, book, cover and cards', onclick: ev => ctx.writingRoom && ctx.writingRoom.menu(ev.currentTarget, 'story') }, 'Writing room'),
        h('button', { class: 'ai', 'data-ai': 'story.starter', title: 'Describe an idea and get characters, places and a first chapter to edit' }, 'AI world starter'),
        toolTail(ctx, 'story', { onExport: exportBook, exportLabel: 'Save as text', exportTitle: 'Save the whole story bible and manuscript as a text file', sendItem: () => { const e = E(cur); return e && e.type === 'chapter' ? 'story:chapter:' + e.id : 'story:book'; } })));
    const cur_ = E(cur), n = t => L.entries.filter(e => e.type === t).length;
    ctx.status && ctx.status('story', [{ k: 'ENTRIES', v: L.entries.length }, { k: 'CHARACTERS', v: n('char') }, { k: 'PLACES', v: n('place') }, { k: 'CHAPTERS', v: n('chapter') }, { k: 'WORDS', v: total }, cur_ && view === 'write' ? { k: 'OPEN', v: TYPES[cur_.type].name + ': ' + String(cur_.name).slice(0, 30) } : null, { k: 'HINT', v: 'Link entries with [[double brackets]]' }].filter(Boolean));
  }
  function binder() {
    const hit = e => !locked(e) && (!q || (ctx.loreKit ? ctx.loreKit.searchText(e) : (e.name + ' ' + e.body + ' ' + Object.values(e.fields || {}).join(' ')).toLowerCase()).includes(q));
    const item = e => h('button', { class: 'sy-item' + (e.id === cur ? ' on' : ''), 'aria-current': e.id === cur ? 'true' : null, onclick: () => { cur = e.id; view = 'write'; draw(); } }, e.name || 'Untitled');
    const items = list => { if (!ctx.loreKit) return list.map(item); const g = ctx.loreKit.group(list); return g.loose.map(item).concat(g.folders.map(([f, es]) => h('details', { class: 'lk-drawer', open: q || es.some(x => x.id === cur) ? true : null }, h('summary', null, h('span', { class: 'lk-handle', 'aria-hidden': 'true' }), f, h('small', null, es.length)), es.map(item)))); };
    return h('aside', { class: 'sy-binder nx-side nx-panel' }, ctx.worlds ? ctx.worlds.chip() : null, h('input', { type: 'search', placeholder: 'Search the story…', 'aria-label': 'Search the story', value: q, oninput: e => { q = e.target.value.trim().toLowerCase(); const old = body.querySelector('.sy-binder'); const n = binder(); old.replaceWith(n); n.querySelector('input[type=search]').focus(); } }),
      Object.entries(TYPES).map(([k, t]) => { const list = L.entries.filter(e => e.type === k && hit(e)); return h('section', null, h('div', { class: 'sy-group' }, h('b', { style: 'border-left:4px solid ' + t.hue }, t.many + ' (' + list.length + ')'), h('button', { title: 'New ' + t.name.toLowerCase(), 'aria-label': 'New ' + t.name.toLowerCase(), onclick: ev => { if (ctx.loreKit) { ctx.loreKit.newEntry(ev.currentTarget, k, L, (t2, n2, x2) => { const e2 = add(t2, n2, x2); view = 'write'; draw(); return e2; }); return; } add(k); view = 'write'; draw(); } }, '+')),
        items(list)); }),
      ctx.loreKit ? h('button', { class: 'lk-bpbtn', title: 'Make your own kinds of entry, with their own questions and game stats', onclick: () => ctx.loreKit.typesDlg(L, () => { save(); draw(); }) }, '+ Entry blueprint') : null);
  }
  // The body with [[links]] turned into buttons, shown under the editor.
  function rendered(e) { const out = []; String(ctx.rich ? ctx.rich.plain(e.body, { notes: false }) : e.body || '').split(/(\[\[[^\]\n]+\]\]|@[A-Za-z][\w’'-]{1,40}(?![\w(:[]))/).forEach(part => { const m = part.match(/^\[\[(.+)\]\]$/), deep = m && ctx.link && ctx.link.parse(part), tag = !m && /^@/.test(part) && ctx.bible ? ctx.bible.resolveTag(part.slice(1)) : null;
    if (deep) { out.push(...ctx.link.render(part)); return; } if (tag) { out.push(locked(tag) ? h('span', { class: 'sy-lock' }, '(hidden for now)') : h('button', { class: 'sy-link sy-tag', title: 'Open ' + tag.name, onclick: () => { cur = tag.id; view = 'write'; draw(); } }, '@' + tag.name)); return; }
    if (m && byName(m[1]) && locked(byName(m[1]))) { out.push(h('span', { class: 'sy-lock' }, '(hidden for now)')); return; }
    if (m) { const bt = h('button', { class: 'sy-link' + (byName(m[1]) ? '' : ' new'), title: byName(m[1]) ? 'Open ' + m[1] : 'Not written yet. Click to make it.', onclick: () => go(m[1]) }, m[1]); out.push(byName(m[1]) && ctx.loreKit ? ctx.loreKit.hoverable(bt, byName(m[1])) : bt); } else out.push(...(ctx.loreKit ? ctx.loreKit.parts(part, e, L, openE, locked) : [part])); }); return out; }
  function writeView() {
    const e = E(cur); if (!e) return h('div', { class: 'sy-main' }, h('div', { class: 'sd-card sy-empty nx-empty' }, h('h4', null, 'Start your world'), h('p', null, 'A story bible keeps everything about your world in one place: who lives there, where things happen, and the rules. Add an entry on the left, or let the AI starter draft a few for you to change.'), h('div', { class: 'btns' }, btn('New character', () => { add('char'); draw(); }, null, 'primary'), btn('New place', () => { add('place'); draw(); }), btn('New chapter', () => { add('chapter'); draw(); }), h('button', { class: 'ai', 'data-ai': 'story.starter' }, 'AI world starter'))));
    const t = TYPES[e.type], back = backlinks(e), prev = h('div', { class: 'sy-prev' }, rendered(e)), cnt = h('em', null, words(e.body) + ' words');
    const ta = h('textarea', { class: 'sy-text', rows: e.type === 'chapter' ? 18 : 9, 'aria-label': 'Notes', placeholder: e.type === 'chapter' ? 'Write the chapter here. Put [[double brackets]] around a name to link it to its entry.' : 'Notes. Put [[double brackets]] around a name to link it to another entry.', value: e.body,
      oninput: ev => { e.body = ev.target.value; prev.replaceChildren(...rendered(e)); cnt.textContent = words(e.body) + ' words'; }, onchange: () => { save(); bar(); } });
    return h('div', { class: 'sy-main' }, h('section', { class: 'sd-card' },
      h('div', { class: 'sd-line' }, h('span', { class: 'sy-chip', style: 'background:' + t.hue }, t.name), h('input', { class: 'sy-name', 'aria-label': 'Name', value: e.name, onchange: ev => { const old = e.name, nu = ev.target.value.trim() || 'Untitled'; if (old !== nu) { const re = new RegExp('\\[\\[' + old.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\]\\]', 'gi'); L.entries.forEach(x => x.body = String(x.body || '').replace(re, '[[' + nu + ']]')); } e.name = nu; save(); draw(); } }),
        h('label', null, 'Type', h('select', { onchange: ev => { e.type = ev.target.value; save(); draw(); } }, Object.entries(TYPES).map(([k, x]) => h('option', { value: k, selected: k === e.type }, x.name)))),
        e.type !== 'chapter' && L.entries.some(x => x.type === 'chapter') ? h('label', { title: 'A spoiler lock: readers do not see this entry until they have finished that chapter. It is left out of a wiki made for earlier chapters.' }, 'Spoiler', h('select', { onchange: ev => { const n = +ev.target.value || 0; if (n) e.spoil = n; else delete e.spoil; save(); bar(); } }, h('option', { value: 0 }, 'Not a spoiler'), L.entries.filter(x => x.type === 'chapter').map((c, i) => h('option', { value: i + 1, selected: e.spoil === i + 1 }, 'Hidden until after chapter ' + (i + 1))))) : null,
        h('button', { class: 'ai', 'data-ai': 'story.expand', 'data-ai-arg': e.id, title: 'Claude suggests details that fit the rest of your world. You decide what to keep.' }, 'AI: add ideas'),
        btn('Delete', async () => { if (!await askConfirm(ctx, 'Delete "' + e.name + '"? You can undo this.', { title: 'Delete this entry?', ok: 'Delete', danger: true })) return; const i = L.entries.indexOf(e); if (i < 0) return; L.entries.splice(i, 1); cur = L.entries[0] ? L.entries[0].id : null; save(); draw(); }, null, 'danger')),
      h('div', { class: 'sy-fields' }, t.fields.map(([k, l]) => h('label', null, l, h('input', { value: e.fields[k] || '', onchange: ev => { e.fields[k] = ev.target.value; save(); } })))),
      ctx.loreKit ? ctx.loreKit.panel(e, L, { save, draw, open: openE }) : null,
      ctx.rich ? ctx.rich.attach(ta, { key: 'lore:' + e.id, source: () => e.body || '', label: e.type === 'chapter' ? 'Chapter text' : 'Notes' }) : ta, ctx.loreKit ? ctx.loreKit.suggest(ta, L, e) : null, h('div', { class: 'sd-line' }, cnt, ttsBtn('.sy-text', 'Read this aloud'), dictBtn('.sy-text'), h('span', { class: 'st-spacer' }),
        e.type === 'chapter' ? btn('Title card in Video', () => { ctx.goStudio('video'); const c = ctx.video.addTitle(false); const v = ctx.video.state.clips[ctx.video.state.clips.length - 1]; if (v) { v.text = e.name; } ctx.toast('A title card for "' + e.name + '" is on the video timeline.'); }, 'Make a full-screen title for this chapter in the Video Studio') : null,
        ctx.board && ctx.board.addNote ? btn('Note on Whiteboard', () => { ctx.board.addNote(e.name + '\n' + (e.body || '').slice(0, 160)); ctx.toast('Added to the whiteboard.'); }) : null)),
      h('section', { class: 'sd-card' }, h('h4', null, 'Linked view'), prev.childNodes.length ? prev : h('p', { class: 'hint' }, 'Nothing written yet.'),
        h('h4', { style: 'margin-top:var(--sp3)' }, 'Mentioned in'), back.length ? h('div', { class: 'sy-back' }, back.map(x => h('button', { class: 'sy-link', onclick: () => { cur = x.id; draw(); } }, x.name))) : h('p', { class: 'hint' }, 'No other entry links here yet. Write [[' + e.name + ']] in another entry to link them.')),
      ctx.worldHub ? ctx.worldHub.panel(e, () => draw()) : null);
  }
  function boardView() {
    const ch = L.entries.filter(e => e.type === 'chapter'); let dragId = null;
    const move = (e, d) => { const i = ch.indexOf(e), j = i + d; if (j < 0 || j >= ch.length) return; const a = L.entries.indexOf(e), b = L.entries.indexOf(ch[j]); [L.entries[a], L.entries[b]] = [L.entries[b], L.entries[a]]; save(); draw(); };
    return h('div', { class: 'sy-main wide' }, h('section', { class: 'sd-card' }, h('div', { class: 'sd-line' }, h('h4', null, 'Corkboard'), h('span', { class: 'hint' }, 'One card per chapter. Drag a card onto another, or use the arrows, to change the order of the story.'), h('span', { class: 'st-spacer' }), btn('New chapter', () => { add('chapter', 'Chapter ' + (ch.length + 1)); draw(); }, null, 'primary')),
      h('div', { class: 'sy-cork' }, ch.length ? ch.map((e, i) => h('article', { class: 'sy-card', draggable: 'true', ondragstart: () => dragId = e.id, ondragover: ev => ev.preventDefault(), ondrop: ev => { ev.preventDefault(); const from = E(dragId); if (!from || from === e) return; const a = L.entries.indexOf(from); L.entries.splice(a, 1); L.entries.splice(L.entries.indexOf(e), 0, from); save(); draw(); } },
        h('div', { class: 'sy-card-top' }, h('b', null, (i + 1) + '. ' + e.name), h('button', { 'aria-label': 'Move ' + e.name + ' earlier', disabled: i === 0, onclick: () => move(e, -1) }, '←'), h('button', { 'aria-label': 'Move ' + e.name + ' later', disabled: i === ch.length - 1, onclick: () => move(e, 1) }, '→')),
        h('textarea', { rows: 4, 'aria-label': 'What must happen in ' + e.name, placeholder: 'What must happen?', value: e.fields.goal || '', onchange: ev => { e.fields.goal = ev.target.value; save(); } }),
        h('div', { class: 'sd-line' }, h('em', null, words(e.body) + ' words'), h('span', { class: 'sy-status' }, e.fields.status || 'idea'), h('span', { class: 'st-spacer' }), btn('Open', () => { cur = e.id; view = 'write'; draw(); })))) : h('p', { class: 'hint' }, 'No chapters yet. Add one to start planning the order of your story.'))));
  }
  function mapView() { if (ctx.constellation) return ctx.constellation.view({ L, cur, mapHide, linksOf, byName, openE, connectHelp, draw, save });
    const cv = h('canvas', { class: 'sy-map', 'aria-label': 'Map of how entries link to each other' }), W = 1100, H = 620; cv.width = W; cv.height = H;
    const shown = L.entries.filter(e => !mapHide.has(e.type)), nodes = shown.map((e, i) => { const a = i / Math.max(1, L.entries.length) * Math.PI * 2, r = 120 + (i % 3) * 70; return { e, x: W / 2 + Math.cos(a) * r * 1.5, y: H / 2 + Math.sin(a) * r, vx: 0, vy: 0 }; }), at = n => nodes.find(x => x.e.name.trim().toLowerCase() === n.toLowerCase());
    const at2 = n => { const x = byName(n); return x && nodes.find(y => y.e === x); }, edges = []; nodes.forEach(n => linksOf(n.e).forEach(l => { const m = at2(l); if (m && m !== n) edges.push([n, m]); })); (L.rels || []).forEach(r => { const a = nodes.find(n => n.e.id === r.a), b = nodes.find(n => n.e.id === r.b); if (a && b && a !== b && !edges.some(([x, y]) => (x === a && y === b) || (x === b && y === a))) edges.push([a, b, r.kind]); });
    const loose = nodes.filter(n => !edges.some(x => x[0] === n || x[1] === n));
    for (let it = 0; it < 220; it++) { nodes.forEach(a => nodes.forEach(b => { if (a === b) return; const dx = a.x - b.x, dy = a.y - b.y, d = Math.max(30, Math.hypot(dx, dy)), f = 5200 / (d * d); a.vx += dx / d * f; a.vy += dy / d * f; })); edges.forEach(([a, b]) => { const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1, f = (d - 150) * .02; a.vx += dx / d * f; a.vy += dy / d * f; b.vx -= dx / d * f; b.vy -= dy / d * f; }); nodes.forEach(n => { n.vx += (W / 2 - n.x) * .004; n.vy += (H / 2 - n.y) * .004; n.x = clamp(n.x + n.vx * .5, 70, W - 70); n.y = clamp(n.y + n.vy * .5, 30, H - 30); n.vx *= .6; n.vy *= .6; }); }
    const g = cv.getContext('2d'), css = getComputedStyle(document.documentElement), tx = css.getPropertyValue('--tx').trim() || '#fff', line = css.getPropertyValue('--line2').trim() || '#888';
    g.strokeStyle = line; g.lineWidth = 1.5; edges.forEach(([a, b]) => { g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke(); });
    g.font = '600 13px Geist, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'top'; nodes.forEach(n => { const k = edges.filter(x => x.includes(n)).length; g.fillStyle = TYPES[n.e.type].hue; g.beginPath(); if (!k) { for (let i = 0; i < 10; i++) { const r = i % 2 ? 4 : 10, a = i / 10 * Math.PI * 2 - Math.PI / 2; g.lineTo(n.x + Math.cos(a) * r, n.y + Math.sin(a) * r); } g.closePath(); g.globalAlpha = .75; g.fill(); g.globalAlpha = 1; } else { g.arc(n.x, n.y, 7 + Math.min(10, k * 2), 0, 7); g.fill(); } if (n.e.id === cur) { g.strokeStyle = tx; g.lineWidth = 2.5; g.stroke(); g.strokeStyle = line; g.lineWidth = 1.5; } g.fillStyle = tx; g.fillText(n.e.name.slice(0, 22), n.x, n.y + 12 + Math.min(10, k * 2)); });
    cv.onclick = ev => { const r = cv.getBoundingClientRect(), x = (ev.clientX - r.left) / r.width * W, y = (ev.clientY - r.top) / r.height * H, n = nodes.find(n => Math.hypot(n.x - x, n.y - y) < 24); if (n) { cur = n.e.id; view = 'write'; draw(); } };
    return h('div', { class: 'sy-main wide' }, h('section', { class: 'sd-card' }, h('div', { class: 'sd-line' }, h('h4', null, 'Link map'), h('span', { class: 'hint' }, 'Every dot is an entry. A line means one mentions the other with [[brackets]]. Bigger dots have more links. Click a dot to open it.')),
      h('div', { class: 'sy-legend', role: 'group', 'aria-label': 'Show types' }, Object.entries(TYPES).map(([k, t]) => h('button', { type: 'button', class: 'lk-filter' + (mapHide.has(k) ? '' : ' on'), 'aria-pressed': String(!mapHide.has(k)), onclick: () => { mapHide.has(k) ? mapHide.delete(k) : mapHide.add(k); draw(); } }, h('i', { style: 'background:' + t.hue }), t.many))), L.entries.length ? cv : h('p', { class: 'hint' }, 'Add some entries first.'),
      L.entries.length ? h('ul', { class: 'sr-only' }, edges.map(([a, b]) => h('li', null, a.e.name + ' links to ' + b.e.name))) : null,
      loose.length ? h('div', { class: 'lk-loose' }, h('h4', null, 'Loose stars (' + loose.length + ')'), h('p', { class: 'hint' }, 'These entries are not linked to anything yet. Connect each one to the entry it belongs with.'), h('div', { class: 'lk-loose-row' }, loose.map(n => h('span', { class: 'lk-star' }, h('button', { class: 'sy-link', onclick: () => openE(n.e) }, n.e.name), h('button', { type: 'button', class: 'lk-connect', onclick: ev => connectHelp(ev.currentTarget, n.e) }, 'Connect'))))) : null));
  }
  // One-tap connect for a loose star: entries whose words it shares come first.
  function connectHelp(anchor, e) { const words2 = x => new Set(String(x.name + ' ' + x.body + ' ' + Object.values(x.fields || {}).join(' ')).toLowerCase().match(/[a-z]{4,}/g) || []), mine = words2(e);
    const cands = L.entries.filter(x => x !== e && x.type !== 'chapter').map(x => { let n = 0; words2(x).forEach(w => { if (mine.has(w)) n++; }); return [x, n]; }).sort((a, b) => b[1] - a[1]).slice(0, 8);
    if (!cands.length) return ctx.toast('Make another entry first.'); popMenu(anchor, [{ head: 'Connect ' + e.name + ' to…' }].concat(cands.map(([x, n]) => ({ label: x.name, hint: TYPES[x.type].name + (n ? ' · shares ' + n + ' words' : ''), run: () => { L.rels = Array.isArray(L.rels) ? L.rels : []; L.rels.push({ id: uid(), a: e.id, b: x.id, kind: 'other' }); save(); draw(); ctx.toast(e.name + ' now orbits ' + x.name + '. Change the kind of link on its page.'); } }))));
  }
  function timeView() {
    const ev = L.entries.filter(e => e.type === 'event'), num = e => (e.cal && ctx.calendar ? e.cal.y + ctx.calendar.frac(e.cal) : parseFloat(e.fields.when)), sorted = ev.slice().sort((a, b) => (isNaN(num(a)) ? 1e12 : num(a)) - (isNaN(num(b)) ? 1e12 : num(b)));
    return h('div', { class: 'sy-main wide' }, h('section', { class: 'sd-card' }, h('div', { class: 'sd-line' }, h('h4', null, 'Timeline'), h('span', { class: 'hint' }, 'Events in order of their "When" number. Use any counting you like: years, days, or just 1, 2, 3.'), h('span', { class: 'st-spacer' }), btn('New event', () => { add('event', 'New event', { fields: { when: String((Math.max(0, ...ev.map(num).filter(n => !isNaN(n))) || 0) + 1) } }); view = 'write'; draw(); }, null, 'primary')),
      sorted.length ? h('ol', { class: 'sy-time' }, sorted.map(e => h('li', null, h('span', { class: 'sy-when' }, (e.cal && ctx.calendar ? ctx.calendar.format(e.cal) : e.fields.when) || '?'), h('div', null, h('button', { class: 'sy-link', onclick: () => { cur = e.id; view = 'write'; draw(); } }, e.name), e.fields.where ? h('small', null, ' at ' + e.fields.where) : null, h('p', null, e.fields.result || (e.body || '').slice(0, 140) || 'No notes yet.'))))) : h('p', { class: 'hint' }, 'No events yet. Add the big moments of your world: a war, a discovery, the day the hero left home.')));
  }
  const bookText = () => { const ch = L.entries.filter(e => e.type === 'chapter'), strip = s => String(ctx.rich ? ctx.rich.plain(s) : s || '').replace(/\[\[([^\]\n]+)\]\]/g, '$1'); let out = (ctx.$('proj-name') ? ctx.$('proj-name').value : 'My story') + '\n\n'; ch.forEach((e, i) => out += 'CHAPTER ' + (i + 1) + ': ' + e.name.toUpperCase() + '\n\n' + strip(e.body) + '\n\n'); out += '\n--- STORY BIBLE ---\n\n'; Object.entries(TYPES).forEach(([k, t]) => { if (k === 'chapter') return; const list = L.entries.filter(e => e.type === k); if (!list.length) return; out += t.many.toUpperCase() + '\n'; list.forEach(e => { out += '\n' + e.name + '\n'; t.fields.forEach(([f, l]) => { if (e.fields[f]) out += '  ' + l + ': ' + e.fields[f] + '\n'; }); if (e.body) out += '  ' + strip(e.body).replace(/\n/g, '\n  ') + '\n'; }); out += '\n'; }); return out; };
  async function exportBook() { if (!L.entries.length) return ctx.toast('Write something first.'); const base = ((ctx.$('proj-name') && ctx.$('proj-name').value) || 'story').replace(/[^\w -]+/g, '').trim().replace(/\s+/g, '-').toLowerCase() || 'story'; if (await ctx.download(base + '-story.txt', new Blob([bookText()], { type: 'text/plain' }))) ctx.toast('Saved your story as a text file.'); }
  function richPrev(e) { const d = h('div', { class: 'sy-prev rt-ed rt-read' }); const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); d.innerHTML = ctx.rich.toHtml(e.body, { review: 'accept', lib: ctx.rich.libUrl, wiki: n => '<b class="sy-wl">' + esc(n) + '</b>', mention: n => esc(n), link: (href, inner) => inner }); d.querySelectorAll('a[href^="https:"]').forEach(a => { a.target = '_blank'; a.rel = 'noopener noreferrer'; }); d.querySelectorAll('a[href^="#"]').forEach(a => a.addEventListener('click', ev => { ev.preventDefault(); const t = d.querySelector('[id="' + a.getAttribute('href').slice(1) + '"]'); t && t.scrollIntoView({ block: 'center' }); })); return d; }
  function bookView() {
    const ch = L.entries.filter(e => e.type === 'chapter');
    return h('div', { class: 'sy-main' }, h('section', { class: 'sd-card sy-book' }, h('div', { class: 'sd-line' }, h('h4', null, 'Manuscript'), h('span', { class: 'hint' }, 'All your chapters in order, as a reader would see them.'), h('span', { class: 'st-spacer' }), btn('Save as text', exportBook, null, 'primary')),
      ch.length ? ch.map((e, i) => h('article', null, h('h3', null, 'Chapter ' + (i + 1) + ': ' + e.name, e.body ? ttsBtn('.sy-prev', 'Read this chapter aloud') : null), (e.body && ctx.rich) ? richPrev(e) : h('div', { class: 'sy-prev' }, e.body ? rendered(e) : h('p', { class: 'hint' }, 'Not written yet.')))) : h('p', { class: 'hint' }, 'No chapters yet. Add a chapter from the list on the left.')));
  }
  const TYPE_HUE = t => (TYPES[t] || TYPES.lore).hue;
  const bibleApi = { L: () => L, save: () => save(), draw: () => draw(), go: id => { if (E(id)) { cur = id; view = 'write'; draw(); } }, btn, hue: TYPE_HUE };
  function draw() { if (!open) return; bar(); const extra = ctx.bible && ['rel', 'track', 'atlas', 'beats'].includes(view) ? ctx.bible.view(view, bibleApi) : view === 'mission' && ctx.mission ? ctx.mission.view(bibleApi) : view === 'calendar' && ctx.calendar ? ctx.calendar.view(bibleApi) : view === 'arg' && ctx.argTrail ? ctx.argTrail.view(bibleApi) : view === 'collage' && ctx.collage ? ctx.collage.view(bibleApi) : ['wall', 'lanes', 'pulse'].includes(view) && ctx.writing2 ? ctx.writing2.view(view, bibleApi) : null; if (['wall', 'lanes', 'pulse'].includes(view) && !extra) view = 'write'; if ((view === 'mission' || view === 'calendar' || view === 'arg' || view === 'collage') && !extra) view = 'write'; if (!extra && ['rel', 'track', 'atlas', 'beats'].includes(view)) view = 'write';
    const mainEl = extra || (view === 'board' ? boardView() : view === 'map' ? mapView() : view === 'time' ? timeView() : view === 'book' ? bookView() : writeView()); mainEl.classList.add('nx-stage'); mainEl.setAttribute('data-hud', ''); body.replaceChildren(binder(), mainEl); }

  /* ---------- AI and other studios add to the world through these (ai.js owns the prompts; the buttons carry data-ai) ---------- */
  const txt = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u0008\u000b-\u001f]/g, '').trim().slice(0, n);
  const cleanFields = (type, f) => { const out = {}; if (f && typeof f === 'object') TYPES[type].fields.forEach(([k]) => { const v = txt(f[k], 300); if (v) out[k] = v; }); return out; };
  function addMany(list) {            // [{ type, name, fields, body }] → one undo step; names already in the world are skipped
    fresh(); let count = 0, first = null; (Array.isArray(list) ? list : []).slice(0, 24).forEach(x => { if (!x || !TYPES[x.type]) return; const name = txt(x.name, 80); if (!name || byName(name)) return;
      const e = { id: uid(), type: x.type, name, fields: cleanFields(x.type, x.fields), body: txt(x.body, 4000) }; L.entries.push(e); first = first || e; count++; });
    if (!count) return { ok: false, count: 0, note: 'Nothing new to add.' }; cur = first.id; view = 'write'; save(); if (open) draw(); return { ok: true, count, note: count + (count === 1 ? ' entry' : ' entries') + ' added to Story & World.' };
  }
  function update(id, f = {}) {       // { name, fields, body, appendBody }: fields only fill the entry's own field keys; one undo step
    fresh(); const e = E(id); if (!e || !f || typeof f !== 'object') return { ok: false, count: 0, note: 'That entry is not in the world.' }; let count = 0; e.fields = e.fields || {};
    if (f.name != null && txt(f.name, 80) && !byName(txt(f.name, 80))) { e.name = txt(f.name, 80); count++; }
    Object.entries(cleanFields(e.type, f.fields)).forEach(([k, v]) => { if (f.overwrite || !e.fields[k]) { e.fields[k] = v; count++; } });
    if (f.body != null) { e.body = txt(f.body, 20000); count++; } if (f.appendBody) { const more = txt(f.appendBody, 2000); if (more) { e.body = (e.body ? e.body + '\n\n' : '') + more; count++; } }
    if (!count) return { ok: false, count: 0, note: 'Nothing changed.' }; save(); if (open) draw(); return { ok: true, count, note: 'Updated “' + e.name + '”.' };
  }
  if (ctx.library) {
    const strip = t => String(t || '').replace(/\[\[([^\]\n]+)\]\]/g, '$1');
    ctx.library.provide('story', () => { const es = (ctx.project.lore && ctx.project.lore.entries) || []; if (!es.length) return []; const ch = es.filter(e => e.type === 'chapter' && (e.body || (e.fields && e.fields.goal)));
      return [{ id: 'story:book', kind: 'text', name: 'Story bible and manuscript', main: !(open && E(cur) && E(cur).type === 'chapter'), get: async () => { fresh(); return { text: bookText() }; } },
        ...ch.slice(0, 30).map((e, i) => ({ id: 'story:chapter:' + e.id, kind: 'text', name: 'Chapter: ' + String(e.name).slice(0, 40), main: open && e.id === cur, get: async () => ({ text: String(e.name).toUpperCase() + '\n\n' + (strip(e.body) || (e.fields && e.fields.goal) || '') }) })),
        ...(es.some(e => e.type === 'char') ? [{ id: 'story:cast', kind: 'text', name: 'Character names', get: async () => ({ text: es.filter(e => e.type === 'char').map(e => e.name).join('\n') }) }] : [])]; });
    ctx.library.accept('story', { kinds: ['text'], label: 'Story & World chapter', async take(item) { fresh(); const t = txt(await ctx.library.toText(item), 20000); if (!t) return { ok: false, note: 'There are no words to add.' }; let name = txt(item.name, 70) || 'Chapter', k = 2; const base = name; while (byName(name)) name = base + ' ' + k++; L.entries.push({ id: uid(), type: 'chapter', name, fields: {}, body: t }); cur = L.entries[L.entries.length - 1].id; view = 'write'; save(); if (open) draw(); return { ok: true, note: '“' + item.name + '” is a new chapter in Story & World.' }; } });
  }

  const storyWorld = ctx.openStory;   // stories.js loads a Nexus Narratives story world by id; with no id this opens the Story & World studio
  ctx.openStory = id => { if (typeof id === 'string' && storyWorld) { if (ctx.goStudio) ctx.goStudio('world'); return storyWorld(id); } if (ctx.playing) ctx.stopPlay(); open = true; root.hidden = false; fresh(); draw(); };
  ctx.closeStory = () => { open = false; root.hidden = true; };
  ctx.storyShow = id => { fresh(); if (L.entries.some(e => e.id === id)) { cur = id; view = 'write'; } };   // open on one entry, for example from Character Design
  ctx.storyStudio = Object.assign(ctx.storyStudio || {}, { add: (t, n, x) => { fresh(); if (!TYPES[t]) t = 'lore'; const e = add(t, n, x); if (open) draw(); return e; }, addMany, update, text: () => { fresh(); return bookText(); },
    show: v => { if (VIEWS.some(x => x[0] === v)) { view = v; if (open) draw(); } }, current: () => { fresh(); const e = E(cur); return e ? { id: e.id, type: e.type, name: e.name, fields: { ...e.fields }, body: e.body || '' } : null; }, types: Object.fromEntries(Object.entries(TYPES).map(([k, t]) => [k, t.fields.map(f => f[0])])), undo: () => stack.undo(), redo: () => stack.redo() });
  Object.defineProperty(ctx.storyStudio, 'state', { configurable: true, get() { fresh(); return L; } });
  if (ctx.addCommand) VIEWS.forEach(([k, l]) => ctx.addCommand({ id: 'story:view:' + k, label: 'Story & World: ' + l, studio: 'story', run: () => { ctx.goStudio('story'); view = k; draw(); } }));
  /* shared tool registry */
  if (ctx.tools && ctx.tools.adapt) { const press = label => { const b = [...root.querySelectorAll('button')].find(x => x.textContent.trim() === label); if (b) b.click(); return !!b; };
    ctx.tools.adapt('story', {
      selection: () => { if (!open) return null; const e = E(cur); return e ? { kind: 'entry', id: e.id, name: (e.name || 'Entry').slice(0, 30), rect: body.getBoundingClientRect() } : null; },
      current: () => 'text',
      tools: { text: { ownKey: true, noSelection: true, apply: () => { if (!open) ctx.goStudio('story'); const t = body.querySelector('textarea.sy-text') || body.querySelector('textarea'); if (t) t.focus(); } },
        delete: { ownKey: true, enabled: () => !!E(cur), apply: () => { press('Delete'); } },
        send: { noSelection: true, apply: () => { const b = root.querySelector('.nx-send'); if (b) b.click(); } } } }); }
}
