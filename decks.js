// Nexus Studio — question decks ("answer to act").
//   A deck is a list of cards (question, answer, optional wrong answers, optional level 1–3). Decks are saved in the project
//   (ctx.plus.data.decks), so a shared or remixed game carries its questions with it.
//   Import: paste or open a list. One card per line as  term <tab> definition  (what flashcard sites export),  term - definition,
//   term :: definition, term: definition, term = definition, or CSV (question,answer,wrong answer,…; a header row is understood).
//   Play: runtime.js asks through ctx.decks.next(name) and reports back through ctx.decks.mark(item, ok). Difficulty adapts to the
//   player on this device from their live accuracy: more choices and closer wrong answers after a run of right answers, fewer after
//   misses; cards the player keeps missing come back more often. Each player's device keeps its own numbers (nexus.decks.stats),
//   so in a shared game every player gets their own difficulty.
import { h } from './ui.js';
import { askConfirm, askPrompt } from './commands.js';

const uid = () => Math.random().toString(36).slice(2, 9);
const MAX_DECKS = 20, MAX_CARDS = 200, STATS = 'nexus.decks.stats';
const cut = (s, n) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim().slice(0, n);
const LEVELS = [[1, 'Easy'], [2, 'Medium'], [3, 'Hard']];

function csvRow(line, sep = ',') {
  const out = []; let cur = '', q = false;
  for (let i = 0; i < line.length; i++) { const c = line[i];
    if (q) { if (c === '"') { if (line[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
    else if (c === '"') q = true; else if (c === sep) { out.push(cur); cur = ''; } else cur += c; }
  out.push(cur); return out.map(s => s.trim());
}
const lvlOf = v => { const s = String(v || '').toLowerCase().trim(); if (/^(3|hard|difficult)/.test(s)) return 3; if (/^(2|med)/.test(s)) return 2; return /^(1|easy)/.test(s) ? 1 : 0; };
export function cleanCard(c) {
  if (!c) return null; const q = cut(c.q ?? c.term ?? c.question, 200), a = cut(c.a ?? c.definition ?? c.answer, 120); if (!q || !a) return null;
  const alt = (Array.isArray(c.alt) ? c.alt : []).map(x => cut(x, 120)).filter(x => x && x.toLowerCase() !== a.toLowerCase()).slice(0, 5), lvl = lvlOf(c.lvl ?? c.level);
  const out = { id: typeof c.id === 'string' && c.id ? c.id.slice(0, 16) : uid(), q, a }; if (alt.length) out.alt = alt; if (lvl) out.lvl = lvl; return out;
}
// text -> { cards, skipped, how }
export function parseDeck(text) {
  const lines = String(text || '').replace(/\r/g, '').split('\n').map(l => l.trim()).filter(Boolean); if (!lines.length) return { cards: [], skipped: 0, how: '' };
  const first = (l, re) => { const m = re.exec(l); return m ? [l.slice(0, m.index), l.slice(m.index + m[0].length)] : null; };
  const share = f => lines.filter(f).length / lines.length;
  // a table (tabs, or commas/semicolons on most lines) keeps every column; otherwise each line is read on its own, so mixed lists still work
  const strong = share(l => l.includes('\t')) >= .6 || share(l => /\s[-–—]\s|::/.test(l)) >= .6;
  const table = share(l => l.includes('\t')) >= .6 ? 'tab' : !strong && share(l => l.includes(',')) >= .6 ? 'comma' : !strong && share(l => l.includes(';')) >= .6 ? 'semicolon' : '';
  const how = table || 'lines';
  const split = table === 'tab' ? l => l.split('\t').map(x => x.trim()) : table ? l => csvRow(l, table === 'comma' ? ',' : ';')
    : l => (l.includes('\t') ? l.split('\t').map(x => x.trim()) : first(l, /\s[-–—]\s/) || first(l, /\s*::\s*/) || first(l, /:\s+/) || first(l, /\s*=\s*/) || (l.includes(',') ? csvRow(l, ',') : [l]));
  let rows = lines.map(split), cols = null;
  const head = rows[0].map(c => c.toLowerCase());
  if (head.length > 1 && /^(term|question|word|front|prompt|q)$/.test(head[0]) && /^(definition|answer|back|meaning|a)$/.test(head[1])) { cols = head.map((c, i) => i === 0 ? 'q' : i === 1 ? 'a' : /level|difficulty/.test(c) ? 'lvl' : 'alt'); rows = rows.slice(1); }
  const cards = []; let skipped = 0;
  for (const r of rows) { const c = { alt: [] }; r.forEach((v, i) => { const k = cols ? cols[i] || 'alt' : i === 0 ? 'q' : i === 1 ? 'a' : 'alt'; if (k === 'alt') { if (v) c.alt.push(v); } else c[k] = v; });
    const ok = cleanCard(c); if (ok && cards.length < MAX_CARDS) cards.push(ok); else skipped++; }
  return { cards, skipped, how };
}
const csvCell = s => /[",\n]/.test(s) ? '"' + String(s).replace(/"/g, '""') + '"' : String(s);

export function initDecks(ctx) {
  const { bus } = ctx;
  if (ctx.plus && ctx.plus.objKeys && !ctx.plus.objKeys.includes('quiz')) ctx.plus.objKeys.push('quiz');
  const raw = () => { const d = ctx.plus.data; if (!Array.isArray(d.decks)) d.decks = []; return d.decks; };
  const fix = d => { if (!d || typeof d !== 'object') return null; d.id = typeof d.id === 'string' && d.id ? d.id : uid(); d.name = cut(d.name, 40) || 'Deck'; d.cards = (Array.isArray(d.cards) ? d.cards : []).map(cleanCard).filter(Boolean).slice(0, MAX_CARDS); return d; };
  const list = () => { const l = raw(); for (let i = l.length - 1; i >= 0; i--) if (!fix(l[i])) l.splice(i, 1); return l; };
  const get = ref => { const l = list(); if (ref && typeof ref === 'object') return l.find(d => d.id === ref.id) || null; const s = String(ref == null ? '' : ref).trim().toLowerCase();
    if (!s || s === '*') return l.find(d => d.cards.length) || l[0] || null; if (s === 'any deck' || s === 'any') { const full = l.filter(d => d.cards.length); return full[Math.floor(Math.random() * full.length)] || null; }
    return l.find(d => d.id === ref) || l.find(d => d.name.toLowerCase() === s) || null; };
  const changed = () => { bus.emit('changed'); bus.emit('decks'); };
  const uniqueName = n => { n = cut(n, 40) || 'Deck'; const names = new Set(list().map(d => d.name.toLowerCase())); if (!names.has(n.toLowerCase())) return n; let i = 2; while (names.has((n + ' ' + i).toLowerCase())) i++; return n + ' ' + i; };
  // add(name, cards | text, { into }) -> { ok, deck, count, skipped, note }
  function add(name, cards, opt = {}) {
    let skipped = 0; if (typeof cards === 'string') { const r = parseDeck(cards); cards = r.cards; skipped = r.skipped; } else cards = (Array.isArray(cards) ? cards : []).map(cleanCard).filter(Boolean);
    let d = opt.into ? get(opt.into) : null;
    if (!d) { if (list().length >= MAX_DECKS) return { ok: false, count: 0, skipped, note: 'This project already has the most decks it can hold (' + MAX_DECKS + ').' }; d = { id: uid(), name: uniqueName(name || 'Deck'), cards: [] }; raw().push(d); }
    const room = MAX_CARDS - d.cards.length, take = cards.slice(0, room).map(c => ({ ...c, id: uid() })); d.cards.push(...take); skipped += cards.length - take.length; changed();
    return { ok: true, deck: d.name, id: d.id, count: take.length, skipped };
  }
  const remove = ref => { const d = get(ref); if (!d) return false; const l = raw(); l.splice(l.indexOf(d), 1); changed(); return true; };
  const toCSV = d => ['question,answer,level,wrong 1,wrong 2,wrong 3', ...d.cards.map(c => [c.q, c.a, c.lvl || '', ...(c.alt || []).slice(0, 3)].map(csvCell).join(','))].join('\n');

  /* ---------- this player's numbers (kept on this device, never in the project) ---------- */
  let stats = null;
  const S = () => { if (!stats) { try { stats = JSON.parse(localStorage.getItem(STATS) || '{}') || {}; } catch (e) { stats = {}; } } return stats; };
  const keep = () => { try { const s = S(), ids = Object.keys(s); if (ids.length > 60) ids.slice(0, ids.length - 60).forEach(k => delete s[k]); localStorage.setItem(STATS, JSON.stringify(s)); } catch (e) { /* private mode: numbers last for this visit */ } };
  const st = d => { const s = S(); const x = s[d.id] || (s[d.id] = { lvl: 1, recent: [], since: 0, c: {} }); x.c = x.c || {}; x.recent = Array.isArray(x.recent) ? x.recent : []; x.lvl = Math.max(1, Math.min(3, +x.lvl || 1)); return x; };
  const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const norm = s => String(s).toLowerCase().trim();
  function wrongFor(d, card, n, hard) {
    const seen = new Set([norm(card.a)]), out = [], take = v => { const k = norm(v); if (!k || seen.has(k) || out.length >= n) return; seen.add(k); out.push(String(v)); };
    shuffle((card.alt || []).slice()).forEach(take);
    let others = d.cards.filter(c => c !== card).map(c => c.a);
    if (hard) { const L = card.a.length, f = norm(card.a)[0]; others = shuffle(others).sort((x, y) => (Math.abs(x.length - L) + (norm(x)[0] === f ? 0 : 3)) - (Math.abs(y.length - L) + (norm(y)[0] === f ? 0 : 3))); } else shuffle(others);
    others.forEach(take);
    if (out.length < n && /^-?\d+(\.\d+)?$/.test(card.a.trim())) { const v = +card.a, dec = (card.a.split('.')[1] || '').length; shuffle([1, -1, 2, -2, 10, -10, 3]).forEach(k => take((v + k).toFixed(dec))); }
    if (!out.length) { const r = card.a.split('').reverse().join(''); take(r !== card.a ? r : card.a + '?'); }
    return out;
  }
  let lastCard = null;
  // next(deck) -> { deck, deckId, cardId, q, options, answer (index), level } or null when there is nothing to ask
  function next(ref) {
    const d = get(ref); if (!d || !d.cards.length) return null; const s = st(d), lvl = s.lvl;
    const pool = d.cards.length > 1 ? d.cards.filter(c => c.id !== lastCard) : d.cards;
    const w = pool.map(c => { const [hit, miss] = s.c[c.id] || [0, 0]; let x = (1 + 2 * miss) / (1 + hit); if (!hit && !miss) x *= 1.5; const cl = c.lvl || 1; if (cl > lvl) x *= .2; else if (cl < lvl - 1) x *= .6; return x; });
    let r = Math.random() * w.reduce((a, b) => a + b, 0), i = 0; while (i < pool.length - 1 && (r -= w[i]) > 0) i++;
    const card = pool[i]; lastCard = card.id;
    const options = shuffle([card.a, ...wrongFor(d, card, lvl, lvl === 3)]);   // level 1: two choices, level 2: three, level 3: four with the closest wrong answers
    return { deck: d.name, deckId: d.id, cardId: card.id, q: card.q, options, answer: options.indexOf(card.a), level: lvl };
  }
  function mark(item, ok) {
    const d = item && get({ id: item.deckId }); if (!d) return 1; const s = st(d), c = s.c[item.cardId] || (s.c[item.cardId] = [0, 0]); c[ok ? 0 : 1]++;
    s.recent.push(ok ? 1 : 0); while (s.recent.length > 6) s.recent.shift(); s.since = (s.since || 0) + 1;
    const last = s.recent.slice(-3), right = last.reduce((a, b) => a + b, 0);
    if (s.since >= 3 && last.length === 3 && right === 3 && s.lvl < 3) { s.lvl++; s.since = 0; } else if (last.length >= 2 && last.length - right >= 2 && s.lvl > 1 && s.since >= 2) { s.lvl--; s.since = 0; }
    Object.keys(s.c).forEach(k => { if (!d.cards.some(x => x.id === k)) delete s.c[k]; }); keep(); return s.lvl;
  }
  const levelOf = ref => { const d = get(ref); return d ? st(d).lvl : 1; };
  const resetStats = ref => { const d = get(ref); if (d) { delete S()[d.id]; keep(); } };

  /* ---------- the editor ---------- */
  if (!document.getElementById('nx-decks-style')) document.head.append(h('style', { id: 'nx-decks-style' }, `
:where(.dk){display:grid;gap:12px;min-width:0;max-width:100%}
:where(.dk > *){min-width:0}
:where(.dk-row){display:flex;gap:8px;align-items:center;flex-wrap:wrap}
:where(.dk-row select,.dk-row button,.dk-card input,.dk-card select,.dk-card button){min-height:44px}
:where(.dk-row select){flex:1 1 180px;min-width:0}
:where(.dk-cards){display:grid;gap:8px;max-height:min(34vh,300px);overflow:auto;padding-right:4px}
:where(.dk-card){display:grid;grid-template-columns:minmax(0,1.3fr) minmax(0,1fr) auto auto;gap:6px;align-items:center}
:where(.dk-card input){min-width:0;width:100%}
:where(.dk-import textarea){width:100%;min-height:96px;font:inherit}
:where(.dk-try){padding:10px 12px;border-radius:10px;border:1px solid var(--nx-line,rgba(120,150,255,.25));display:grid;gap:8px}
:where(.dk-try .dk-opts){display:flex;gap:8px;flex-wrap:wrap}
:where(.dk-try .dk-opts button){min-height:44px}
:where(.dk-try [data-ok="1"]){border-color:var(--nx-green,#3ddc97)}
:where(.dk-try [data-ok="0"]){border-color:var(--nx-red,#ff6b6b)}
@media (max-width:700px){:where(.dk-card){grid-template-columns:minmax(0,1fr) auto}:where(.dk-card input){grid-column:1/-1}}
`));
  let curId = null;
  function open(ref) {
    const pre = ref ? get(ref) : null; if (pre) curId = pre.id;
    const body = h('div', { class: 'dk' }); const draw = () => {
      const l = list(); let d = l.find(x => x.id === curId) || l[0] || null; curId = d ? d.id : null;
      const s = d ? st(d) : null, asked = s ? Object.values(s.c).reduce((a, c) => a + c[0] + c[1], 0) : 0, hits = s ? Object.values(s.c).reduce((a, c) => a + c[0], 0) : 0;
      const cards = h('div', { class: 'dk-cards' }, d && d.cards.length ? d.cards.map((c, i) => h('div', { class: 'dk-card' },
        h('input', { type: 'text', value: c.q, maxLength: 200, 'aria-label': 'Question ' + (i + 1), placeholder: 'Question or term', onchange: e => { c.q = cut(e.target.value, 200) || c.q; e.target.value = c.q; changed(); } }),
        h('input', { type: 'text', value: c.a, maxLength: 120, 'aria-label': 'Answer ' + (i + 1), placeholder: 'Answer', onchange: e => { c.a = cut(e.target.value, 120) || c.a; e.target.value = c.a; changed(); } }),
        h('select', { 'aria-label': 'Level of question ' + (i + 1), onchange: e => { c.lvl = +e.target.value; changed(); } }, LEVELS.map(([v, n]) => h('option', { value: v, selected: (c.lvl || 1) === v }, n))),
        h('button', { 'aria-label': 'Remove question ' + (i + 1), onclick: () => { d.cards.splice(i, 1); changed(); draw(); } }, 'Remove')))
        : [h('p', { class: 'nx-empty hint' }, d ? 'No cards yet. Add one, or bring in a list below.' : 'A deck is a list of questions and answers. Make one, then use the Questions blocks so players answer to open a door, win a coin or keep a life.')]);
      const ta = h('textarea', { 'aria-label': 'List to bring in', placeholder: 'One card per line, for example:\nMercury - closest planet to the Sun\nH2O\twater\n7 x 8 = 56\nor CSV: question,answer,wrong answer,wrong answer' }), note = h('p', { class: 'hint', role: 'status' });
      const bring = text => { const r = parseDeck(text); if (!r.cards.length) { note.textContent = 'No cards found. Put one card on each line with a tab, a dash, a colon or a comma between the question and the answer.'; return; }
        const out = add(d ? d.name : 'My deck', r.cards, { into: d || undefined }); curId = out.id || curId; draw(); ctx.toast('Added ' + out.count + (out.count === 1 ? ' card' : ' cards') + (r.skipped + (out.skipped || 0) ? '. ' + (r.skipped + (out.skipped || 0)) + ' lines were skipped.' : '.')); };
      const file = h('input', { type: 'file', accept: '.csv,.tsv,.txt,text/csv,text/plain', hidden: true, onchange: async e => { const f = e.target.files && e.target.files[0]; e.target.value = ''; if (!f) return; if (f.size > 400000) return ctx.toast('That file is too big for a deck.', { err: true }); try { bring(await f.text()); } catch (err) { ctx.toast('That file could not be read.', { err: true }); } } });
      const tryBox = h('div', { class: 'dk-try', hidden: true, role: 'group', 'aria-label': 'Try a question' });
      const tryOne = () => { const it = next(d); if (!it) return; tryBox.hidden = false; const say = h('p', { class: 'hint', role: 'status' }, 'Level ' + it.level + ' of 3 for you right now.');
        tryBox.replaceChildren(h('b', null, it.q), h('div', { class: 'dk-opts' }, it.options.map((o, i) => h('button', { onclick: e => { const ok = i === it.answer; e.currentTarget.dataset.ok = ok ? '1' : '0'; const lv = mark(it, ok); say.textContent = (ok ? 'Correct.' : 'The answer is: ' + it.options[it.answer] + '.') + ' Next question level: ' + lv + ' of 3.'; tryBox.querySelectorAll('.dk-opts button').forEach(b => { b.disabled = true; }); } }, o))), say, h('div', { class: 'dk-row' }, h('button', { onclick: tryOne }, 'Another'))); };
      body.replaceChildren(h('h3', null, 'Question decks'),
        h('p', { class: 'hint' }, 'Players answer to act: open a door, earn a coin, keep a life. Questions get harder after right answers and easier after misses, for each player on their own.'),
        h('div', { class: 'dk-row' }, l.length ? h('select', { 'aria-label': 'Deck', onchange: e => { curId = e.target.value; draw(); } }, l.map(x => h('option', { value: x.id, selected: x === d }, x.name + ' (' + x.cards.length + ')'))) : null,
          h('button', { class: l.length ? '' : 'primary', onclick: async () => { const n = await askPrompt(ctx, 'New deck', { label: 'Name the deck, such as “Planets” or “Times tables”.', value: '', maxLength: 40 }); if (n == null) return open(); const r = add(n || 'My deck', []); if (!r.ok) ctx.toast(r.note, { err: true }); else curId = r.id; open(); } }, 'New deck'),
          d ? h('button', { onclick: async () => { const n = await askPrompt(ctx, 'Rename deck', { label: 'Blocks that use the old name need to be pointed at the new one.', value: d.name, maxLength: 40 }); if (n != null && cut(n, 40) && cut(n, 40) !== d.name) { d.name = uniqueName(n); changed(); } open(); } }, 'Rename') : null,
          d ? h('button', { onclick: async () => { const ok = await askConfirm(ctx, 'Delete the deck “' + d.name + '” and its ' + d.cards.length + ' cards? This cannot be undone.', { title: 'Delete deck', ok: 'Delete', danger: true }); if (ok) remove(d); open(); } }, 'Delete') : null),
        d ? cards : cards,
        d ? h('div', { class: 'dk-row' }, h('button', { onclick: () => { if (d.cards.length >= MAX_CARDS) return ctx.toast('A deck holds up to ' + MAX_CARDS + ' cards.'); d.cards.push({ id: uid(), q: 'New question', a: 'Answer' }); changed(); draw(); const ins = body.querySelectorAll('.dk-card input'); const f = ins[ins.length - 2]; if (f) { f.focus(); f.select(); } } }, 'Add a card'),
          d.cards.length ? h('button', { onclick: tryOne }, 'Try a question') : null,
          d.cards.length ? h('button', { onclick: addGate }, 'Add a question gate to the world') : null,
          d.cards.length ? h('button', { onclick: () => ctx.download((d.name || 'deck').replace(/[^\w -]+/g, '') + '.csv', new Blob([toCSV(d)], { type: 'text/csv' })) }, 'Save as CSV') : null,
          asked ? h('span', { class: 'hint' }, 'You: ' + Math.round(100 * hits / asked) + '% right, level ' + s.lvl + ' of 3. ', h('button', { onclick: () => { resetStats(d); draw(); } }, 'Start over')) : null) : null,
        tryBox,
        h('details', { class: 'dk-import', open: !d || !d.cards.length }, h('summary', null, 'Bring in a list'), ta, file,
          h('div', { class: 'dk-row' }, h('button', { class: 'primary', onclick: () => bring(ta.value) }, d ? 'Add to “' + d.name + '”' : 'Make a deck from this'), h('button', { onclick: () => file.click() }, 'Open a .csv or .txt file')), note),
        h('div', { class: 'btns' }, h('button', { class: 'primary', onclick: ctx.closeModal }, 'Done')));
      function addGate() { ctx.closeModal(); ctx.goStudio('world');
        if (ctx.settings.mode2d && ctx.game2d && ctx.game2d.pick) { ctx.game2d.pick('question'); return ctx.toast('The ? block is picked. Paint it into your level: players must answer to get past it.'); }
        const o = ctx.addAsset('quiz_gate', {}); if (!o) return; o.userData.quiz = d.name; bus.emit('changed'); if (ctx.select) ctx.select(o); ctx.toast('Question gate added. It asks from “' + d.name + '” and opens on a right answer.'); }
    };
    draw(); ctx.modal(body, { label: 'Question decks' });
  }

  ctx.decks = { list: () => list().map(d => ({ id: d.id, name: d.name, count: d.cards.length })), names: () => list().map(d => d.name), get: ref => { const d = get(ref); return d ? JSON.parse(JSON.stringify(d)) : null; },
    add, remove, parse: parseDeck, importText: (text, name, opt) => add(name, String(text || ''), opt), toCSV: ref => { const d = get(ref); return d ? toCSV(d) : ''; }, next, mark, level: levelOf, resetStats, open,
    summary: () => { const l = list(); return l.length ? 'QUESTION DECKS: ' + l.map(d => '“' + d.name + '” (' + d.cards.length + ' cards)').join(', ') + '.' : ''; } };
  if (ctx.addCommand) ctx.addCommand({ id: 'decks:open', label: 'Question decks (answer to act)', studio: 'world', run: () => open() });
  if (ctx.plus && ctx.plus.addStudioButton) ctx.plus.addStudioButton({ id: 'decks', label: 'Questions', title: 'Question decks: players answer to act', show: here => here === 'world', onclick: () => open() });
  if (ctx.summaryParts) ctx.summaryParts.decks = () => ctx.decks.summary();
}
