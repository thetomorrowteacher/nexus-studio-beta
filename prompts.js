// Nexus Studio — Prompt Designer: build a clear prompt for an AI tool block by block, see it as Markdown, check its quality,
// and save it as a .md file. No AI runs here: the prompt is the student's own work to take to whichever tool their class uses.
// Saved with the project: plus.prompts = { list: [{ id, title, studio, tags, blocks: [{ k, label, text, on }], vars, versions, updated }], cur }.
import { h } from './ui.js';
import { askPrompt, askConfirm } from './commands.js';

const BLOCKS = [
  ['role', 'Role', 'Who should the AI act as?', 'You are a friendly game-design coach who explains ideas simply.'],
  ['goal', 'Goal', 'What exactly do you want back? One clear sentence.', 'Give me five level ideas for a platform game about cleaning the ocean.'],
  ['context', 'Context', 'What does the AI need to know about your project?', 'My game is called {{game}}. The player is a small robot that collects plastic.'],
  ['audience', 'Audience and age', 'Who is this for? How old are they?', 'Players aged 11 to 14 who are new to platform games.'],
  ['constraints', 'Constraints', 'Limits: length, rules, tools, time.', 'Each idea must fit in one screen and use only jumping and pushing.'],
  ['steps', 'Steps', 'Should the AI work in a certain order?', '1. List the ideas. 2. Rate each for difficulty. 3. Pick the best one and explain why.'],
  ['format', 'Output format', 'How should the answer look? A list, a table, a script?', 'A table with columns: Idea, What the player does, Difficulty (1 to 5).'],
  ['examples', 'Examples', 'Show one example of the kind of answer you want.', 'Example: "Bottle bridge: push floating bottles to make a path. Difficulty 2."'],
  ['tone', 'Tone', 'How should it sound?', 'Encouraging and clear. No jargon.'],
  ['donts', "Don'ts", 'What should the AI avoid?', "Don't use violence. Don't make ideas that need more than one player."]
];
const BL = Object.fromEntries(BLOCKS.map(b => [b[0], b]));
const STUDIO_NAMES = { general: 'Any studio', design: 'Design', art: 'Art', sound: 'Sound', video: 'Video', world: '3D & Games', story: 'Story & World', arcade: 'Arcade' };
// Starter templates: written for Nexus, one or two per studio. Text uses {{variables}} so students fill in their own details.
const TEMPLATES = {
  general: [['Study helper', { role: 'You are a patient tutor for a student aged {{age}}.', goal: 'Explain {{topic}} so I can teach it to a friend in two minutes.', audience: 'Me, a student aged {{age}}.', steps: '1. Explain it in three short sentences.\n2. Give one everyday example.\n3. Ask me two questions to check I understood.', format: 'Short paragraphs and a numbered list for the questions.', tone: 'Friendly and simple.', donts: "Don't give me the answers to the check questions until I reply." }]],
  design: [['Poster feedback', { role: 'You are a graphic designer who gives kind, specific feedback.', goal: 'Help me improve my poster about {{cause}} so people notice it from across a room.', context: 'The poster has a headline "{{headline}}", one photo and a short call to action. Colours: {{colours}}.', audience: 'Students and families at my school.', format: '- Three things that work\n- Three changes, each with a reason\n- One bold idea to try', donts: "Don't redesign it for me. Don't suggest paid fonts or tools." }],
    ['Logo brainstorm', { role: 'You are a brand designer helping a student studio.', goal: 'Suggest 6 logo ideas for our studio "{{studio name}}".', context: 'Our studio makes {{what you make}}. We like {{style words}}.', format: 'A table: Idea, Shapes, Colours, Why it fits.', constraints: 'Ideas must work in one colour and at small sizes.' }]],
  art: [['Character concept questions', { role: 'You are an art director at an animation studio.', goal: 'Ask me questions that help me design my character {{name}}.', context: '{{name}} is a {{what they are}} who wants {{goal}}.', steps: '1. Ask 8 questions about looks, shape language and colour.\n2. Wait for my answers.\n3. Suggest three silhouettes in words.', tone: 'Curious and encouraging.', donts: "Don't draw or describe a real person or copy an existing character." }]],
  sound: [['Sound effect list', { role: 'You are a game sound designer.', goal: 'Make a list of the sound effects my game needs.', context: 'My game is {{game}}. The main actions are {{actions}}.', format: 'A table: Moment, Sound, How to make it at home (Foley idea), Length in seconds.', constraints: 'No more than 15 sounds. Everything must be recordable with things found at home or school.' }]],
  video: [['Shot list', { role: 'You are a film director helping a student crew.', goal: 'Turn my idea into a shot list for a {{length}}-second video.', context: 'The video is about {{topic}}. We have {{equipment}} and {{number}} people.', format: 'A numbered table: Shot, Camera angle, What we see, What we hear, Seconds.', constraints: 'Only film in places we can use at school. No faces of people who have not agreed to be filmed.' }]],
  world: [['Level design ideas', { role: 'You are a level designer who loves puzzles.', goal: 'Give me three level layouts for my 3D world {{world}}.', context: 'The player can {{abilities}}. The theme is {{theme}}.', steps: '1. Describe each layout from start to goal.\n2. Name the one new idea each level teaches.\n3. Say where a player might get stuck.', format: 'Headings for each level, with a short bullet list under each.' }]],
  story: [['Plot check', { role: 'You are a story editor for young writers.', goal: 'Read my plot outline and tell me where the story feels weak.', context: 'My story world: {{world summary}}.\nMy outline: {{outline}}', audience: 'Readers aged {{age}}.', format: '- What is working (2 points)\n- Where readers might get confused (up to 3)\n- One question I should answer before I write', donts: "Don't rewrite my story. Don't add new characters." }]],
  arcade: [['Game rules tester', { role: 'You are a careful playtester who reads rules like a new player.', goal: 'Find the gaps in my game rules.', context: 'Rules: {{rules}}', steps: '1. Explain the rules back in your own words.\n2. List any situation the rules do not cover.\n3. Suggest the smallest fix for each.', format: 'Numbered lists under three headings.' }]]
};
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const uid = () => 'pr' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const VAR = /\{\{\s*([^{}\n]{1,40}?)\s*\}\}/g;
const PRIVATE = [[/[\w.+-]+@[\w-]+\.[\w.]+/, 'an email address'], [/(?:\+?\d[\s-]?){9,}/, 'a phone number'], [/\b(password|passcode|pin)\b\s*[:=]/i, 'a password'], [/\b\d{1,5}\s+\w+\s+(street|st|road|rd|avenue|ave|lane|ln|drive|dr)\b/i, 'a home address']];

export function promptMarkdown(p, { fill = true, front = true, plainMd = s => s } = {}) {
  const vars = p.vars || {}; const sub = t => fill ? String(t).replace(VAR, (m, k) => (vars[k.trim()] || '').trim() ? vars[k.trim()].trim() : m) : String(t);
  const date = new Date(p.updated || Date.now()).toISOString().slice(0, 10), q = v => '"' + String(v).replace(/["\\]/g, '\\$&') + '"';
  const head = front ? '---\ntitle: ' + q(p.title || 'Untitled prompt') + '\nstudio: ' + (p.studio || 'general') + '\ndate: ' + date + '\ntags: [' + (p.tags || []).map(q).join(', ') + ']\nmade_with: Nexus Studio Prompt Designer\n---\n\n' : '';
  const body = (p.blocks || []).filter(b => b.on !== false && String(b.text || '').trim()).map(b => '## ' + (b.label || (BL[b.k] || [0, 'Notes'])[1]) + '\n\n' + sub(plainMd(String(b.text).trim()))).join('\n\n');
  return head + '# ' + (p.title || 'Untitled prompt') + '\n\n' + body + '\n';
}
export function promptScore(p, plain = s => s) {
  const t = k => { const b = (p.blocks || []).find(x => x.k === k && x.on !== false); return b ? plain(b.text || '').trim() : ''; };
  let s = 0; const tips = [];
  const add = (k, pts, tip) => { if (t(k)) s += pts; else tips.push(tip); };
  add('role', 10, 'Add a Role so the AI knows who to be.'); add('goal', 20, 'Say what you want back in the Goal block.'); add('context', 14, 'Give some Context about your project.');
  add('audience', 10, 'Say who the answer is for in Audience and age.'); add('format', 14, 'Choose an Output format (list, table, script).');
  if (t('constraints') || t('donts')) s += 10; else tips.push("Add Constraints or Don'ts to keep the answer on track.");
  add('examples', 10, 'One Example shows the AI what good looks like.'); add('steps', 6, 'Steps help with bigger jobs.'); add('tone', 6, 'Pick a Tone.');
  const g = t('goal'); if (g && g.split(/\s+/).length < 6) { s -= 6; tips.unshift('Make the Goal more specific: what, how many, about what?'); }
  const all = (p.blocks || []).filter(b => b.on !== false).map(b => b.text || '').join('\n'); const unfilled = [...new Set([...all.matchAll(VAR)].map(m => m[1].trim()))].filter(k => !String((p.vars || {})[k] || '').trim());
  if (unfilled.length) { s -= Math.min(15, unfilled.length * 5); tips.unshift('Fill in: ' + unfilled.map(v => '{{' + v + '}}').join(', ') + '.'); }
  s = Math.max(0, Math.min(100, s)); return { score: s, level: s >= 80 ? 'Strong' : s >= 55 ? 'Good' : s >= 30 ? 'Getting there' : 'Just started', tips: tips.slice(0, 4), unfilled };
}

export function initPrompts(ctx) {
  const D = () => { const pd = ctx.plus ? ctx.plus.data : (ctx._pp ||= {}); if (!pd.prompts || typeof pd.prompts !== 'object') pd.prompts = { list: [], cur: null }; if (!Array.isArray(pd.prompts.list)) pd.prompts.list = []; return pd.prompts; };
  const R = () => ctx.rich; const plain = s => R() ? R().plain(s, { notes: false }) : String(s || '');
  const save = () => { ctx.bus.emit('changed'); };
  const here = () => { const s = ctx.studio || 'world'; return STUDIO_NAMES[s] ? s : s === 'story' || s === 'plan' || s === 'board' || s === 'chars' || s === 'storyboard' ? 'story' : s === 'post' ? 'video' : 'general'; };
  const fresh = (studio, tpl) => ({ id: uid(), title: tpl ? tpl[0] : 'My prompt', studio: studio || 'general', tags: [], vars: {}, versions: [], updated: Date.now(), blocks: BLOCKS.map(([k, label]) => ({ k, label, text: tpl && tpl[1][k] ? tpl[1][k] : '', on: true })) });
  let root = null, openBlock = 'goal', showRaw = false, filter = '';

  function open(opts = {}) {
    const d = D(); if (opts.studio && !d.list.some(p => p.id === d.cur)) d.cur = null;
    if (!d.list.length || opts.new) { const p = fresh(STUDIO_NAMES[opts.studio] ? opts.studio : here()); d.list.unshift(p); d.cur = p.id; save(); }
    if (!d.list.some(p => p.id === d.cur)) d.cur = d.list[0].id;
    root = h('div', { class: 'pd-root' }); draw(); ctx.modal(root, { label: 'Prompt Designer', wide: true });
  }
  const cur = () => D().list.find(p => p.id === D().cur);
  const touch = () => { const p = cur(); if (p) p.updated = Date.now(); save(); };

  function draw() { if (!root) return; const p = cur(); if (!p) return;
    root.replaceChildren(h('div', { class: 'pd-head' }, h('h3', null, 'Prompt Designer'), h('span', { class: 'hint' }, 'Build a clear prompt for an AI tool, one block at a time. Nothing is sent anywhere.'), h('span', { class: 'st-spacer' }), h('button', { onclick: () => ctx.closeModal(), 'aria-label': 'Close Prompt Designer' }, 'Done')),
      h('p', { class: 'pd-safe', role: 'note' }, h('b', null, 'Stay safe: '), 'never put your full name, address, school, phone, passwords or photos of real people in a prompt. Check what an AI tells you, and use AI the way your teacher allows.'),
      h('div', { class: 'pd-grid' }, listPane(), editPane(p), previewPane(p))); }

  function listPane() { const d = D(); const items = d.list.filter(p => !filter || (p.title + ' ' + (p.tags || []).join(' ')).toLowerCase().includes(filter.toLowerCase()));
    return h('aside', { class: 'pd-list', 'aria-label': 'Your prompts' },
      h('div', { class: 'btns' }, h('button', { class: 'primary', onclick: () => { const p = fresh(here()); d.list.unshift(p); d.cur = p.id; openBlock = 'goal'; save(); draw(); } }, '+ New'), h('button', { onclick: e => templateMenu(e.currentTarget) }, 'Templates')),
      h('input', { type: 'search', placeholder: 'Find a prompt', 'aria-label': 'Find a prompt', value: filter, oninput: e => { filter = e.target.value; const l = root.querySelector('.pd-items'); l && l.replaceWith(itemsList(items0())); } }),
      itemsList(items)); }
  const items0 = () => D().list.filter(p => !filter || (p.title + ' ' + (p.tags || []).join(' ')).toLowerCase().includes(filter.toLowerCase()));
  function itemsList(items) { const d = D(); return h('ul', { class: 'pd-items' }, items.length ? items.map(p => { const sc = promptScore(p, plain); return h('li', null, h('button', { type: 'button', class: 'pd-item' + (p.id === d.cur ? ' on' : ''), 'aria-current': p.id === d.cur ? 'true' : null, onclick: () => { d.cur = p.id; draw(); } }, h('b', null, p.title || 'Untitled'), h('small', null, STUDIO_NAMES[p.studio] || 'Any studio', ' · ', sc.level))); }) : h('li', { class: 'hint' }, 'No prompts match.')); }
  function templateMenu(anchor) { const s = here(); const order = [s, ...Object.keys(TEMPLATES).filter(k => k !== s)];
    const rows = []; order.forEach(k => { if (!TEMPLATES[k]) return; rows.push({ head: STUDIO_NAMES[k] }); TEMPLATES[k].forEach(t => rows.push({ label: t[0], run: () => { const p = fresh(k, t); D().list.unshift(p); D().cur = p.id; openBlock = 'goal'; save(); draw(); ctx.toast('Template added. Fill in the {{blanks}} on the right.'); } })); });
    ctx.hud && ctx.hud.menu ? ctx.hud.menu(anchor, rows) : import('./commands.js').then(m => m.popMenu(anchor, rows)); }

  function editPane(p) {
    const title = h('input', { class: 'pd-title', value: p.title, 'aria-label': 'Prompt title', maxlength: 80, oninput: e => { p.title = e.target.value; touch(); refreshPreview(); const it = root.querySelector('.pd-item.on b'); if (it) it.textContent = p.title || 'Untitled'; } });
    const studio = h('select', { 'aria-label': 'Studio', onchange: e => { p.studio = e.target.value; touch(); refreshPreview(); } }, Object.entries(STUDIO_NAMES).map(([k, n]) => h('option', { value: k, selected: p.studio === k }, n)));
    const tags = h('input', { value: (p.tags || []).join(', '), placeholder: 'tags, comma between', 'aria-label': 'Tags', oninput: e => { p.tags = e.target.value.split(',').map(t => t.trim().replace(/^#/, '')).filter(Boolean).slice(0, 8); touch(); refreshPreview(); } });
    const list = h('ol', { class: 'pd-blocks', 'aria-label': 'Prompt blocks' });
    p.blocks.forEach((b, i) => list.append(blockCard(p, b, i)));
    return h('section', { class: 'pd-edit', 'aria-label': 'Blocks' }, h('div', { class: 'pd-meta' }, title, studio, tags),
      h('div', { class: 'btns pd-tools' }, h('button', { onclick: e => pullMenu(e.currentTarget, p) }, 'Pull from my world'), h('button', { onclick: async () => { const nm = await askPrompt(ctx, 'Add a block', { label: 'Name your block, for example "Sources" or "Rubric".' }); if (!nm || !nm.trim()) return; p.blocks.push({ k: 'x' + uid(), label: nm.trim().slice(0, 30), text: '', on: true }); openBlock = p.blocks[p.blocks.length - 1].k; touch(); draw(); } }, '+ Block')),
      list, varsBox(p)); }

  function blockCard(p, b, i) { const meta = BL[b.k] || [b.k, b.label, 'Anything else the AI should know.', '']; const isOpen = openBlock === b.k; const txt = plain(b.text || '').trim();
    const li = h('li', { class: 'pd-block' + (isOpen ? ' open' : '') + (b.on === false ? ' off' : '') + (txt ? ' filled' : ''), draggable: isOpen ? 'false' : 'true', 'data-k': b.k });
    const move = d => { const j = i + d; if (j < 0 || j >= p.blocks.length) return; [p.blocks[i], p.blocks[j]] = [p.blocks[j], p.blocks[i]]; touch(); draw(); setTimeout(() => { const btn = root.querySelector('.pd-block[data-k="' + b.k + '"] .pd-' + (d < 0 ? 'up' : 'down')); btn && btn.focus(); }, 0); };
    const head = h('div', { class: 'pd-bhead' }, h('span', { class: 'pd-grip', 'aria-hidden': 'true' }, '⠿'),
      h('button', { type: 'button', class: 'pd-bname', 'aria-expanded': String(isOpen), onclick: () => { openBlock = isOpen ? null : b.k; draw(); } }, h('b', null, b.label || meta[1]), h('small', null, txt ? txt.slice(0, 70) + (txt.length > 70 ? '…' : '') : meta[2])),
      h('label', { class: 'pd-on', title: 'Include this block' }, h('input', { type: 'checkbox', checked: b.on !== false, 'aria-label': 'Include ' + (b.label || meta[1]), onchange: e => { b.on = e.target.checked; touch(); draw(); } })),
      h('button', { type: 'button', class: 'pd-up', 'aria-label': 'Move ' + (b.label || meta[1]) + ' up', disabled: i === 0, onclick: () => move(-1) }, '↑'),
      h('button', { type: 'button', class: 'pd-down', 'aria-label': 'Move ' + (b.label || meta[1]) + ' down', disabled: i === p.blocks.length - 1, onclick: () => move(1) }, '↓'),
      !BL[b.k] ? h('button', { type: 'button', 'aria-label': 'Remove ' + b.label, onclick: async () => { if (!await askConfirm(ctx, 'Remove the block "' + b.label + '" and its text?', { ok: 'Remove', danger: true })) return; p.blocks.splice(i, 1); touch(); draw(); } }, '✕') : null);
    li.append(head);
    li.addEventListener('dragstart', e => { e.dataTransfer.setData('text/x-pd', String(i)); e.dataTransfer.effectAllowed = 'move'; li.classList.add('dragging'); });
    li.addEventListener('dragend', () => li.classList.remove('dragging'));
    li.addEventListener('dragover', e => { if ([...e.dataTransfer.types].includes('text/x-pd')) { e.preventDefault(); li.classList.add('drop'); } });
    li.addEventListener('dragleave', () => li.classList.remove('drop'));
    li.addEventListener('drop', e => { const from = +e.dataTransfer.getData('text/x-pd'); li.classList.remove('drop'); if (isNaN(from) || from === i) return; e.preventDefault(); const [m] = p.blocks.splice(from, 1); p.blocks.splice(i, 0, m); touch(); draw(); });
    if (isOpen) { const body = h('div', { class: 'pd-bbody' }, h('p', { class: 'hint' }, meta[2] + (meta[3] ? ' For example: ' + meta[3] : '')));
      if (R()) { const ed = R().createEditor({ value: b.text || '', compact: true, key: 'prompt:' + p.id + ':' + b.k, label: (b.label || meta[1]) + ' block', placeholder: meta[3] || 'Write here…', onInput: v => { b.text = v; touch(); refreshPreview(); const sm = li.querySelector('.pd-bname small'); if (sm) { const t2 = plain(v).trim(); sm.textContent = t2 ? t2.slice(0, 70) + (t2.length > 70 ? '…' : '') : meta[2]; } li.classList.toggle('filled', !!plain(v).trim()); refreshVars(); } }); body.append(ed.el); setTimeout(() => ed.focus(), 30); }
      else body.append(h('textarea', { rows: 4, 'aria-label': (b.label || meta[1]) + ' block', value: b.text || '', oninput: e => { b.text = e.target.value; touch(); refreshPreview(); refreshVars(); } }));
      li.append(body); }
    return li; }

  function varsBox(p) { const box = h('div', { class: 'pd-vars' }); box._p = p; fillVars(box); return box; }
  function fillVars(box) { const p = box._p; const all = p.blocks.filter(b => b.on !== false).map(b => b.text || '').join('\n'); const names = [...new Set([...all.matchAll(VAR)].map(m => m[1].trim()))]; p.vars = p.vars || {};
    box.replaceChildren(h('h4', null, 'Fill-ins'), names.length ? h('div', { class: 'pd-vgrid' }, names.map(n => h('label', null, '{{' + n + '}}', h('input', { value: p.vars[n] || '', placeholder: 'your ' + n, oninput: e => { p.vars[n] = e.target.value; touch(); refreshPreview(); } })))) : h('p', { class: 'hint' }, 'Type {{something}} in any block to make a blank you fill in here. Great for reusing a prompt.')); }
  function refreshVars() { const box = root && root.querySelector('.pd-vars'); if (!box) return; const act = document.activeElement; if (box.contains(act)) return; fillVars(box); }

  function pullMenu(anchor, p) { const L = (ctx.project && ctx.project.lore && ctx.project.lore.entries) || []; const by = t => L.filter(e => e.type === t);
    const addTo = (k, text) => { let b = p.blocks.find(x => x.k === k); if (!b) return; b.text = (b.text ? b.text.replace(/\s+$/, '') + '\n' : '') + text; b.on = true; openBlock = k; touch(); draw(); ctx.toast('Added to ' + b.label + '.'); };
    const summary = e => e.name + (e.fields && (e.fields.role || e.fields.kind || e.fields.does || e.fields.goal) ? ' (' + (e.fields.role || e.fields.kind || e.fields.does || e.fields.goal) + ')' : '');
    const name = (ctx.$('proj-name') && ctx.$('proj-name').value) || 'my project'; const g = ctx.genre && ctx.genre.get ? ctx.genre.get() : null;
    const rows = [{ head: 'Add to Context' }, { label: 'Project name and genre', run: () => addTo('context', 'My project is called "' + name + '"' + (g && g.name ? ', a ' + g.name.toLowerCase() + ' story' : '') + '.') }];
    [['char', 'Characters'], ['place', 'Places'], ['item', 'Items'], ['group', 'Factions']].forEach(([t, n]) => { const list = by(t); if (list.length) rows.push({ label: n + ' (' + list.length + ')', run: () => addTo('context', '- ' + n + ': ' + list.slice(0, 12).map(summary).join('; ')) }); });
    const ch = by('chapter'); if (ch.length) rows.push({ label: 'Chapter outline (' + ch.length + ')', run: () => addTo('context', ch.map((c, i) => (i + 1) + '. ' + c.name + (c.fields && c.fields.must ? ': ' + c.fields.must : '')).join('\n')) });
    const ent = L.filter(e => e.name).slice(0, 30); if (ent.length) { rows.push('-', { head: 'One entry in full' }); ent.slice(0, 10).forEach(e => rows.push({ label: e.name, run: () => addTo('context', '**' + e.name + '**: ' + plain(e.body || '').replace(/\[\[([^\]]+)\]\]/g, '$1').replace(/\s+/g, ' ').slice(0, 400)) })); }
    if (!L.length) rows.push({ label: 'Your Story & World is empty. Add characters and places there first.', disabled: true });
    ctx.hud && ctx.hud.menu ? ctx.hud.menu(anchor, rows) : import('./commands.js').then(m => m.popMenu(anchor, rows)); }

  const md = (p, o) => promptMarkdown(p, { ...o, plainMd: R() ? s => R().toMarkdown(s, { review: 'accept' }) : s => s });
  function previewPane(p) { return h('section', { class: 'pd-prev', 'aria-label': 'Preview' }, meter(p),
      h('div', { class: 'pd-prev-bar' }, h('div', { class: 'rt-seg', role: 'group', 'aria-label': 'Preview style' }, h('button', { type: 'button', 'aria-pressed': String(!showRaw), onclick: () => { showRaw = false; draw(); } }, 'Preview'), h('button', { type: 'button', 'aria-pressed': String(showRaw), onclick: () => { showRaw = true; draw(); } }, 'Markdown')), h('span', { class: 'st-spacer' })),
      h('div', { class: 'pd-out', tabindex: '0', 'aria-label': 'Prompt preview', 'aria-live': 'off' }),
      privacyWarn(p),
      h('div', { class: 'btns pd-actions' }, h('button', { class: 'primary', onclick: () => download(p) }, 'Download .md'), h('button', { onclick: e => copy(p, e.currentTarget) }, 'Copy'), h('button', { onclick: () => saveVersion(p) }, 'Save version'), h('button', { onclick: e => moreMenu(e.currentTarget, p) }, 'More…'))); }
  function meter(p) { const sc = promptScore(p, plain); return h('div', { class: 'pd-meter', role: 'group', 'aria-label': 'Prompt quality' }, h('div', { class: 'pd-mtop' }, h('b', null, 'Quality: ' + sc.level), h('span', null, sc.score + '/100')), h('div', { class: 'pd-mbar', role: 'meter', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': String(sc.score), 'aria-label': 'Prompt quality ' + sc.score + ' out of 100' }, h('i', { style: '--pd-v:' + sc.score + '%' })), sc.tips.length ? h('ul', { class: 'pd-tips' }, sc.tips.map(t => h('li', null, t))) : h('p', { class: 'hint' }, 'Clear and complete. Nice work.')); }
  function privacyWarn(p) { const all = p.blocks.filter(b => b.on !== false).map(b => b.text || '').join('\n') + ' ' + Object.values(p.vars || {}).join(' '); const hit = PRIVATE.filter(([rx]) => rx.test(all)).map(x => x[1]); return hit.length ? h('p', { class: 'pd-warn', role: 'alert' }, 'This prompt seems to contain ' + hit.join(' and ') + '. Take it out before you use the prompt.') : h('span', { class: 'pd-warn-slot' }); }
  let prevT = 0; function refreshPreview() { clearTimeout(prevT); prevT = setTimeout(paintPreview, 120); }
  function paintPreview() { const p = cur(); if (!root || !p) return; const out = root.querySelector('.pd-out'); if (!out) return; const m = md(p);
    if (showRaw) { out.replaceChildren(h('pre', { class: 'pd-raw' }, m)); }
    else { const body = m.replace(/^---[\s\S]*?---\n\n/, ''); const html = R() ? R().toHtml(body, { review: 'accept' }) : '<pre>' + esc(body) + '</pre>'; out.innerHTML = html.replace(/\{\{\s*([^{}\n]{1,40}?)\s*\}\}/g, (x, k) => '<mark class="pd-blank" title="Fill this in under Fill-ins">{{' + k + '}}</mark>'); out.classList.add('rt-ed', 'rt-read'); }
    const mt = root.querySelector('.pd-meter'); if (mt) mt.replaceWith(meter(p)); const w = root.querySelector('.pd-warn, .pd-warn-slot'); if (w) w.replaceWith(privacyWarn(p)); }
  const fileName = p => (p.title || 'prompt').replace(/[^\w -]+/g, '').trim().replace(/\s+/g, '-').toLowerCase() || 'prompt';
  async function download(p) { const sc = promptScore(p, plain); if (sc.unfilled.length && !await askConfirm(ctx, 'Some blanks are still empty: ' + sc.unfilled.map(v => '{{' + v + '}}').join(', ') + '. Save anyway?', { ok: 'Save anyway' })) return; if (await ctx.download(fileName(p) + '.md', new Blob([md(p)], { type: 'text/markdown' }))) ctx.toast('Saved ' + fileName(p) + '.md. Open it in any text editor or paste it into the AI tool your class uses.'); }
  async function copy(p, btn) { const text = md(p, { front: false }); try { await navigator.clipboard.writeText(text); btn.textContent = 'Copied'; setTimeout(() => { btn.textContent = 'Copy'; }, 1400); ctx.toast('Prompt copied.'); } catch (e) { ctx.modal(h('div', null, h('h3', null, 'Copy your prompt'), h('p', { class: 'hint' }, 'Select all and copy.'), h('textarea', { rows: 12, readonly: true, value: text, style: 'width:100%' }), h('div', { class: 'btns' }, h('button', { class: 'primary', onclick: () => open() }, 'Back'))), { label: 'Copy your prompt' }); } }
  function saveVersion(p) { const now = JSON.stringify({ title: p.title, blocks: p.blocks, vars: p.vars }); p.versions = p.versions || []; if (p.versions[0] && p.versions[0].snap === now) return ctx.toast('This version is already saved.'); p.versions.unshift({ t: Date.now(), snap: now }); p.versions = p.versions.slice(0, 15); touch(); ctx.toast('Version saved.'); }
  function moreMenu(anchor, p) { const rows = [{ label: 'Duplicate prompt', run: () => { const c = JSON.parse(JSON.stringify(p)); c.id = uid(); c.title = p.title + ' (copy)'; c.versions = []; D().list.unshift(c); D().cur = c.id; touch(); draw(); } },
      { label: 'Versions (' + (p.versions || []).length + ')…', disabled: !(p.versions || []).length, run: () => versionsDlg(p) },
      '-', { label: 'Delete prompt…', run: async () => { if (!await askConfirm(ctx, 'Delete "' + (p.title || 'Untitled') + '"? This cannot be undone.', { ok: 'Delete', danger: true })) return; const d = D(); d.list = d.list.filter(x => x.id !== p.id); d.cur = d.list[0] ? d.list[0].id : null; save(); if (!d.list.length) { ctx.closeModal(); ctx.toast('Prompt deleted.'); return; } draw(); open(); } }];
    ctx.hud && ctx.hud.menu ? ctx.hud.menu(anchor, rows) : import('./commands.js').then(m => m.popMenu(anchor, rows)); }
  function versionsDlg(p) { const box = h('div', { class: 'rt-dlg' }, h('h3', null, 'Versions of "' + (p.title || 'Untitled') + '"'), h('ul', { class: 'rt-bm-list' }, (p.versions || []).map(v => { const o = JSON.parse(v.snap); return h('li', null, h('b', null, new Date(v.t).toLocaleString()), h('small', null, o.blocks.filter(b => plain(b.text || '').trim()).length + ' blocks filled'), h('span', { class: 'btns' }, h('button', { onclick: () => { saveVersion(p); Object.assign(p, { title: o.title, blocks: o.blocks, vars: o.vars || {} }); touch(); open(); ctx.toast('Version restored. Your previous text was saved as a version first.'); } }, 'Restore'))); })), h('div', { class: 'btns' }, h('button', { class: 'primary', onclick: () => open() }, 'Back')));
    ctx.modal(box, { label: 'Prompt versions' }); }

  const _draw = draw; draw = () => { _draw(); paintPreview(); };

  ctx.prompts = { open, list: () => D().list.slice(), markdown: id => { const p = D().list.find(x => x.id === id); return p ? md(p) : ''; }, score: id => { const p = D().list.find(x => x.id === id); return p ? promptScore(p, plain) : null; } };
  if (ctx.addCommand) ctx.addCommand({ id: 'prompts:open', label: 'Prompt Designer: build a prompt and save it as .md', run: () => open() });
}
