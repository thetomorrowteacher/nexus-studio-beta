// Nexus Studio — Story & World, part of the Pre-Production Workspace. A world bible and a writing desk in one: entries for characters, places, items, groups, events and lore,
// linked with [[double brackets]]; a corkboard, a link map, a timeline, and a manuscript made of chapters.
import { h } from './ui.js';
const uid = () => Math.random().toString(36).slice(2, 9);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const TYPES = {
  char: { name: 'Character', many: 'Characters', hue: '#f04be0', fields: [['role', 'Role in the story'], ['want', 'What they want'], ['fear', 'What they fear'], ['look', 'How they look'], ['voice', 'How they talk']] },
  place: { name: 'Place', many: 'Places', hue: '#22b8cf', fields: [['kind', 'Kind of place'], ['feel', 'Mood and weather'], ['who', 'Who lives here'], ['secret', 'Its secret']] },
  item: { name: 'Item', many: 'Items', hue: '#f2a516', fields: [['does', 'What it does'], ['owner', 'Who has it'], ['cost', 'Its cost or danger']] },
  group: { name: 'Group', many: 'Groups', hue: '#7c5cff', fields: [['goal', 'Their goal'], ['leader', 'Who leads'], ['rival', 'Their rivals']] },
  event: { name: 'Event', many: 'Events', hue: '#ff6b5e', fields: [['when', 'When (a number: year, day or order)'], ['where', 'Where'], ['result', 'What changed']] },
  lore: { name: 'Lore', many: 'Lore', hue: '#2bb673', fields: [['rule', 'The rule or fact'], ['why', 'Why it matters']] },
  chapter: { name: 'Chapter', many: 'Chapters', hue: '#8a93a8', fields: [['goal', 'What must happen'], ['pov', 'Whose eyes we see through'], ['status', 'Status (idea, draft, done)']] },
};
const VIEWS = [['write', 'Write'], ['board', 'Corkboard'], ['map', 'Link map'], ['time', 'Timeline'], ['book', 'Manuscript']];
const words = s => (String(s || '').match(/\S+/g) || []).length;

export function initStory(ctx) {
  const { bus } = ctx;
  const root = h('div', { id: 'story', class: 'studio', hidden: true, role: 'dialog', 'aria-label': 'Story & World' }); document.body.append(root);
  const top = h('div', { class: 'st-top' }), body = h('div', { class: 'sy-body' }); root.append(top, body);
  let L, open = false, view = 'write', cur = null, q = '', busy = false;
  const save = () => { ctx.project.lore = L; bus.emit('changed'); };
  const load = () => { L = ctx.project.lore && ctx.project.lore.entries ? ctx.project.lore : { entries: [] }; ctx.project.lore = L; if (!L.entries.some(e => e.id === cur)) cur = L.entries[0] ? L.entries[0].id : null; };
  bus.on('project-loaded', () => { if (open) { load(); draw(); } });
  bus.on('shared-part', p => { if (p === 'lore' && open) { load(); draw(); } });
  const E = id => L.entries.find(e => e.id === id), byName = n => L.entries.find(e => e.name.trim().toLowerCase() === String(n).trim().toLowerCase());
  const linksOf = e => [...new Set([...String(e.body || '').matchAll(/\[\[([^\]\n]+)\]\]/g)].map(m => m[1].trim()))];
  const backlinks = e => L.entries.filter(x => x !== e && linksOf(x).some(n => n.toLowerCase() === e.name.trim().toLowerCase()));
  const add = (type, name, extra) => { const e = { id: uid(), type, name: name || 'New ' + TYPES[type].name.toLowerCase(), fields: {}, body: '', ...extra }; L.entries.push(e); cur = e.id; save(); return e; };
  const go = n => { let e = byName(n); if (!e) { if (!confirm('There is no entry called "' + n + '" yet. Make it?')) return; e = add('lore', n); } cur = e.id; view = 'write'; draw(); };
  const btn = (label, fn, title, cls) => h('button', { class: cls || '', title: title || null, onclick: fn }, label);

  function bar() {
    const total = L.entries.filter(e => e.type === 'chapter').reduce((n, e) => n + words(e.body), 0);
    top.replaceChildren(ctx.pageTabs('story'), h('div', { class: 'sd-views', role: 'tablist', 'aria-label': 'Story views' }, VIEWS.map(([k, l]) => h('button', { class: view === k ? 'on' : '', role: 'tab', 'aria-selected': String(view === k), onclick: () => { view = k; draw(); } }, l))),
      h('span', { class: 'st-spacer' }), h('span', { class: 'hint' }, L.entries.length + ' entries · ' + total + ' words'),
      btn(busy ? 'Thinking…' : 'AI world starter', aiStart, 'Describe an idea and get characters, places and a first chapter to edit', 'ai'), btn('Save as text', exportBook, 'Download the whole story bible and manuscript', 'primary'));
  }
  function binder() {
    const hit = e => !q || (e.name + ' ' + e.body + ' ' + Object.values(e.fields || {}).join(' ')).toLowerCase().includes(q);
    return h('aside', { class: 'sy-binder' }, h('input', { type: 'search', placeholder: 'Search the story…', 'aria-label': 'Search the story', value: q, oninput: e => { q = e.target.value.trim().toLowerCase(); const old = body.querySelector('.sy-binder'); const n = binder(); old.replaceWith(n); n.querySelector('input').focus(); } }),
      Object.entries(TYPES).map(([k, t]) => { const list = L.entries.filter(e => e.type === k && hit(e)); return h('section', null, h('div', { class: 'sy-group' }, h('b', { style: 'border-left:4px solid ' + t.hue }, t.many + ' (' + list.length + ')'), h('button', { title: 'New ' + t.name.toLowerCase(), 'aria-label': 'New ' + t.name.toLowerCase(), onclick: () => { add(k); view = 'write'; draw(); } }, '+')),
        list.map(e => h('button', { class: 'sy-item' + (e.id === cur ? ' on' : ''), 'aria-current': e.id === cur ? 'true' : null, onclick: () => { cur = e.id; view = 'write'; draw(); } }, e.name || 'Untitled'))); }));
  }
  // The body with [[links]] turned into buttons, shown under the editor.
  function rendered(e) { const out = []; String(e.body || '').split(/(\[\[[^\]\n]+\]\])/).forEach(part => { const m = part.match(/^\[\[(.+)\]\]$/); if (m) out.push(h('button', { class: 'sy-link' + (byName(m[1]) ? '' : ' new'), title: byName(m[1]) ? 'Open ' + m[1] : 'Not written yet. Click to make it.', onclick: () => go(m[1]) }, m[1])); else out.push(part); }); return out; }
  function writeView() {
    const e = E(cur); if (!e) return h('div', { class: 'sy-main' }, h('div', { class: 'sd-card sy-empty' }, h('h4', null, 'Start your world'), h('p', null, 'A story bible keeps everything about your world in one place: who lives there, where things happen, and the rules. Add an entry on the left, or let the AI starter draft a few for you to change.'), h('div', { class: 'btns' }, btn('New character', () => { add('char'); draw(); }, null, 'primary'), btn('New place', () => { add('place'); draw(); }), btn('New chapter', () => { add('chapter'); draw(); }))));
    const t = TYPES[e.type], back = backlinks(e), prev = h('div', { class: 'sy-prev' }, rendered(e)), cnt = h('em', null, words(e.body) + ' words');
    const ta = h('textarea', { class: 'sy-text', rows: e.type === 'chapter' ? 18 : 9, 'aria-label': 'Notes', placeholder: e.type === 'chapter' ? 'Write the chapter here. Put [[double brackets]] around a name to link it to its entry.' : 'Notes. Put [[double brackets]] around a name to link it to another entry.', value: e.body,
      oninput: ev => { e.body = ev.target.value; prev.replaceChildren(...rendered(e)); cnt.textContent = words(e.body) + ' words'; }, onchange: () => { save(); bar(); } });
    return h('div', { class: 'sy-main' }, h('section', { class: 'sd-card' },
      h('div', { class: 'sd-line' }, h('span', { class: 'sy-chip', style: 'background:' + t.hue }, t.name), h('input', { class: 'sy-name', 'aria-label': 'Name', value: e.name, onchange: ev => { const old = e.name, nu = ev.target.value.trim() || 'Untitled'; if (old !== nu) { const re = new RegExp('\\[\\[' + old.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\]\\]', 'gi'); L.entries.forEach(x => x.body = String(x.body || '').replace(re, '[[' + nu + ']]')); } e.name = nu; save(); draw(); } }),
        h('label', null, 'Type', h('select', { onchange: ev => { e.type = ev.target.value; save(); draw(); } }, Object.entries(TYPES).map(([k, x]) => h('option', { value: k, selected: k === e.type }, x.name)))),
        btn(busy ? 'Thinking…' : 'AI: add ideas', () => aiExpand(e), 'The AI suggests details that fit the rest of your world. You decide what to keep.', 'ai'),
        btn('Delete', () => { if (!confirm('Delete "' + e.name + '"?')) return; L.entries.splice(L.entries.indexOf(e), 1); cur = L.entries[0] ? L.entries[0].id : null; save(); draw(); })),
      h('div', { class: 'sy-fields' }, t.fields.map(([k, l]) => h('label', null, l, h('input', { value: e.fields[k] || '', onchange: ev => { e.fields[k] = ev.target.value; save(); } })))),
      ta, h('div', { class: 'sd-line' }, cnt, h('span', { class: 'st-spacer' }),
        e.type === 'chapter' ? btn('Title card in Video', () => { ctx.goStudio('video'); const c = ctx.video.addTitle(false); const v = ctx.video.state.clips[ctx.video.state.clips.length - 1]; if (v) { v.text = e.name; } ctx.toast('A title card for "' + e.name + '" is on the video timeline.'); }, 'Make a full-screen title for this chapter in the Video Studio') : null,
        ctx.board && ctx.board.addNote ? btn('Note on Whiteboard', () => { ctx.board.addNote(e.name + '\n' + (e.body || '').slice(0, 160)); ctx.toast('Added to the whiteboard.'); }) : null)),
      h('section', { class: 'sd-card' }, h('h4', null, 'Linked view'), prev.childNodes.length ? prev : h('p', { class: 'hint' }, 'Nothing written yet.'),
        h('h4', { style: 'margin-top:var(--sp3)' }, 'Mentioned in'), back.length ? h('div', { class: 'sy-back' }, back.map(x => h('button', { class: 'sy-link', onclick: () => { cur = x.id; draw(); } }, x.name))) : h('p', { class: 'hint' }, 'No other entry links here yet. Write [[' + e.name + ']] in another entry to link them.')));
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
  function mapView() {
    const cv = h('canvas', { class: 'sy-map', 'aria-label': 'Map of how entries link to each other' }), W = 1100, H = 620; cv.width = W; cv.height = H;
    const nodes = L.entries.map((e, i) => { const a = i / Math.max(1, L.entries.length) * Math.PI * 2, r = 120 + (i % 3) * 70; return { e, x: W / 2 + Math.cos(a) * r * 1.5, y: H / 2 + Math.sin(a) * r, vx: 0, vy: 0 }; }), at = n => nodes.find(x => x.e.name.trim().toLowerCase() === n.toLowerCase());
    const edges = []; nodes.forEach(n => linksOf(n.e).forEach(l => { const m = at(l); if (m && m !== n) edges.push([n, m]); }));
    for (let it = 0; it < 220; it++) { nodes.forEach(a => nodes.forEach(b => { if (a === b) return; const dx = a.x - b.x, dy = a.y - b.y, d = Math.max(30, Math.hypot(dx, dy)), f = 5200 / (d * d); a.vx += dx / d * f; a.vy += dy / d * f; })); edges.forEach(([a, b]) => { const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1, f = (d - 150) * .02; a.vx += dx / d * f; a.vy += dy / d * f; b.vx -= dx / d * f; b.vy -= dy / d * f; }); nodes.forEach(n => { n.vx += (W / 2 - n.x) * .004; n.vy += (H / 2 - n.y) * .004; n.x = clamp(n.x + n.vx * .5, 70, W - 70); n.y = clamp(n.y + n.vy * .5, 30, H - 30); n.vx *= .6; n.vy *= .6; }); }
    const g = cv.getContext('2d'), css = getComputedStyle(document.documentElement), tx = css.getPropertyValue('--tx').trim() || '#fff', line = css.getPropertyValue('--line2').trim() || '#888';
    g.strokeStyle = line; g.lineWidth = 1.5; edges.forEach(([a, b]) => { g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke(); });
    g.font = '600 13px Geist, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'top'; nodes.forEach(n => { const k = edges.filter(x => x.includes(n)).length; g.fillStyle = TYPES[n.e.type].hue; g.beginPath(); g.arc(n.x, n.y, 7 + Math.min(10, k * 2), 0, 7); g.fill(); if (n.e.id === cur) { g.strokeStyle = tx; g.lineWidth = 2.5; g.stroke(); g.strokeStyle = line; g.lineWidth = 1.5; } g.fillStyle = tx; g.fillText(n.e.name.slice(0, 22), n.x, n.y + 12 + Math.min(10, k * 2)); });
    cv.onclick = ev => { const r = cv.getBoundingClientRect(), x = (ev.clientX - r.left) / r.width * W, y = (ev.clientY - r.top) / r.height * H, n = nodes.find(n => Math.hypot(n.x - x, n.y - y) < 24); if (n) { cur = n.e.id; view = 'write'; draw(); } };
    return h('div', { class: 'sy-main wide' }, h('section', { class: 'sd-card' }, h('div', { class: 'sd-line' }, h('h4', null, 'Link map'), h('span', { class: 'hint' }, 'Every dot is an entry. A line means one mentions the other with [[brackets]]. Bigger dots have more links. Click a dot to open it.')),
      h('div', { class: 'sy-legend' }, Object.values(TYPES).map(t => h('span', null, h('i', { style: 'background:' + t.hue }), t.many))), L.entries.length ? cv : h('p', { class: 'hint' }, 'Add some entries first.'),
      L.entries.length ? h('ul', { class: 'sr-only' }, edges.map(([a, b]) => h('li', null, a.e.name + ' links to ' + b.e.name))) : null));
  }
  function timeView() {
    const ev = L.entries.filter(e => e.type === 'event'), num = e => parseFloat(e.fields.when), sorted = ev.slice().sort((a, b) => (isNaN(num(a)) ? 1e12 : num(a)) - (isNaN(num(b)) ? 1e12 : num(b)));
    return h('div', { class: 'sy-main wide' }, h('section', { class: 'sd-card' }, h('div', { class: 'sd-line' }, h('h4', null, 'Timeline'), h('span', { class: 'hint' }, 'Events in order of their "When" number. Use any counting you like: years, days, or just 1, 2, 3.'), h('span', { class: 'st-spacer' }), btn('New event', () => { add('event', 'New event', { fields: { when: String((Math.max(0, ...ev.map(num).filter(n => !isNaN(n))) || 0) + 1) } }); view = 'write'; draw(); }, null, 'primary')),
      sorted.length ? h('ol', { class: 'sy-time' }, sorted.map(e => h('li', null, h('span', { class: 'sy-when' }, e.fields.when || '?'), h('div', null, h('button', { class: 'sy-link', onclick: () => { cur = e.id; view = 'write'; draw(); } }, e.name), e.fields.where ? h('small', null, ' at ' + e.fields.where) : null, h('p', null, e.fields.result || (e.body || '').slice(0, 140) || 'No notes yet.'))))) : h('p', { class: 'hint' }, 'No events yet. Add the big moments of your world: a war, a discovery, the day the hero left home.')));
  }
  const bookText = () => { const ch = L.entries.filter(e => e.type === 'chapter'), strip = s => String(s || '').replace(/\[\[([^\]\n]+)\]\]/g, '$1'); let out = (ctx.$('proj-name') ? ctx.$('proj-name').value : 'My story') + '\n\n'; ch.forEach((e, i) => out += 'CHAPTER ' + (i + 1) + ': ' + e.name.toUpperCase() + '\n\n' + strip(e.body) + '\n\n'); out += '\n--- STORY BIBLE ---\n\n'; Object.entries(TYPES).forEach(([k, t]) => { if (k === 'chapter') return; const list = L.entries.filter(e => e.type === k); if (!list.length) return; out += t.many.toUpperCase() + '\n'; list.forEach(e => { out += '\n' + e.name + '\n'; t.fields.forEach(([f, l]) => { if (e.fields[f]) out += '  ' + l + ': ' + e.fields[f] + '\n'; }); if (e.body) out += '  ' + strip(e.body).replace(/\n/g, '\n  ') + '\n'; }); out += '\n'; }); return out; };
  function exportBook() { if (!L.entries.length) return ctx.toast('Write something first.'); const a = h('a', { href: URL.createObjectURL(new Blob([bookText()], { type: 'text/plain' })), download: 'story.txt' }); document.body.append(a); a.click(); a.remove(); ctx.toast('Saved your story as a text file.'); }
  function bookView() {
    const ch = L.entries.filter(e => e.type === 'chapter');
    return h('div', { class: 'sy-main' }, h('section', { class: 'sd-card sy-book' }, h('div', { class: 'sd-line' }, h('h4', null, 'Manuscript'), h('span', { class: 'hint' }, 'All your chapters in order, as a reader would see them.'), h('span', { class: 'st-spacer' }), btn('Save as text', exportBook, null, 'primary')),
      ch.length ? ch.map((e, i) => h('article', null, h('h3', null, 'Chapter ' + (i + 1) + ': ' + e.name), h('div', { class: 'sy-prev' }, e.body ? rendered(e) : h('p', { class: 'hint' }, 'Not written yet.')))) : h('p', { class: 'hint' }, 'No chapters yet. Add a chapter from the list on the left.')));
  }
  function draw() { if (!open) return; bar(); body.replaceChildren(binder(), view === 'board' ? boardView() : view === 'map' ? mapView() : view === 'time' ? timeView() : view === 'book' ? bookView() : writeView()); }

  /* ---------- AI: drafts to edit, never finished work ---------- */
  async function ask(prompt) { const s = await window.claude.use('sample'); return (await s(prompt, { modelTier: 'fast', cache: false })).text; }
  const json = t => { const m = String(t).match(/[\[{][\s\S]*[\]}]/); return m ? JSON.parse(m[0]) : null; };
  async function aiExpand(e) {
    if (busy) return; busy = true; bar(); const t = TYPES[e.type], others = L.entries.filter(x => x !== e).slice(0, 30).map(x => TYPES[x.type].name + ': ' + x.name).join('; ');
    try { const r = json(await ask(`You help a school student build a story world. Suggest details for this ${t.name.toLowerCase()} named "${e.name}". Other entries in the world: ${others || 'none yet'}. What the student wrote so far: ${JSON.stringify(e.fields)} ${e.body.slice(0, 600)}\nReturn only JSON: {"fields": {${t.fields.map(([k]) => '"' + k + '": "short text"').join(', ')}}, "ideas": ["three short what-if ideas, each one sentence, that mention other entries by exact name where it fits"]}. Keep it suitable for school. Do not replace what the student already wrote.`));
      if (!r) throw new Error('no answer'); const fill = Object.entries(r.fields || {}).filter(([k, v]) => v && !e.fields[k] && t.fields.some(f => f[0] === k));
      ctx.modal(h('div', null, h('h3', null, 'Ideas for ' + e.name), h('p', { class: 'hint' }, 'These are suggestions. Keep what fits your story and change the rest.'), fill.length ? h('ul', null, fill.map(([k, v]) => h('li', null, h('b', null, t.fields.find(f => f[0] === k)[1] + ': '), String(v)))) : null, h('ul', null, (r.ideas || []).map(i => h('li', null, String(i)))),
        h('div', { class: 'btns' }, h('button', { onclick: ctx.closeModal }, 'No thanks'), h('button', { class: 'primary', onclick: () => { fill.forEach(([k, v]) => e.fields[k] = String(v)); if ((r.ideas || []).length) e.body = (e.body ? e.body + '\n\n' : '') + 'Ideas to try:\n' + r.ideas.map(i => '- ' + i).join('\n'); save(); ctx.closeModal(); draw(); } }, 'Add to my entry'))));
    } catch (err) { ctx.toast('The AI could not answer just now. Try again in a moment.'); } busy = false; bar();
  }
  function aiStart() {
    if (busy) return; const inp = h('textarea', { rows: 3, 'aria-label': 'Your idea', placeholder: 'For example: a floating city where music is used as money' });
    ctx.modal(h('div', null, h('h3', null, 'AI world starter'), h('p', { class: 'hint' }, 'Describe your idea in a sentence or two. You get a few characters, places and a first chapter outline to rewrite in your own words.'), inp,
      h('div', { class: 'btns' }, h('button', { onclick: ctx.closeModal }, 'Cancel'), h('button', { class: 'primary', onclick: async () => { const idea = inp.value.trim(); if (!idea) return; ctx.closeModal(); busy = true; bar();
        try { const r = json(await ask(`A school student wants to build a story world from this idea: "${idea}". Return only a JSON array of 7 to 9 entries: {"type": one of char, place, item, group, event, lore, chapter; "name": short name; "fields": object using these keys per type ${JSON.stringify(Object.fromEntries(Object.entries(TYPES).map(([k, t]) => [k, t.fields.map(f => f[0])])))}; "body": two or three sentences that mention other entries by exact name inside [[double brackets]]}. Include at least two characters, two places, one event with a numeric "when", and one chapter. Keep it suitable for school and leave room for the student's own ideas.`));
          if (!Array.isArray(r)) throw new Error('bad'); r.forEach(x => { if (TYPES[x.type] && x.name && !byName(x.name)) L.entries.push({ id: uid(), type: x.type, name: String(x.name), fields: Object.fromEntries(Object.entries(x.fields || {}).map(([k, v]) => [k, String(v)])), body: String(x.body || '') }); }); cur = L.entries[0] && L.entries[0].id; save(); ctx.toast('Your world starter is ready. Change anything you like.');
        } catch (err) { ctx.toast('The AI could not answer just now. Try again in a moment.'); } busy = false; draw(); } }, 'Build a starter'))));
  }

  const storyWorld = ctx.openStory;   // stories.js loads a Nexus Narratives story world by id; with no id this opens the Story & World studio
  ctx.openStory = id => { if (typeof id === 'string' && storyWorld) { if (ctx.goStudio) ctx.goStudio('world'); return storyWorld(id); } if (ctx.playing) ctx.stopPlay(); open = true; root.hidden = false; load(); draw(); };
  ctx.closeStory = () => { open = false; root.hidden = true; };
  ctx.storyShow = id => { load(); if (L.entries.some(e => e.id === id)) { cur = id; view = 'write'; } };   // open on one entry, for example from Character Design
  ctx.storyStudio = { get state() { return L; }, add: (t, n, x) => { load(); const e = add(t, n, x); if (open) draw(); return e; }, text: () => { load(); return bookText(); } };
}
