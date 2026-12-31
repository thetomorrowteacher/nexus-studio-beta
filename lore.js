// Nexus Studio — the lore kit: what Story & World entries gain for deep worldbuilding.
//   Aliases (an entry's other names) and auto-links: any entry name or alias written in plain text becomes a link as you type.
//   Connections: typed links from one entry to another (home, member of, family, owns, part of…), shown on both entries and
//   drawn in the relationship graph (they are saved as relationships). Custom entry types with their own guided questions and an
//   optional game stat block ("Entry blueprints", whose questions change with the genre workspace and can add an SDG angle).
//   Starter blueprints when making an entry. Archives (drawers) inside each type. A stat block can become an Arcade trial level.
// Saved in project.lore: kit { types: { x_key: { name, many, hue, fields: [[k, question]], stats: [names] } }, autolink }, and on an
// entry: aliases [names], folder, stats { name: number }. Connections go in lore.rels like every relationship.
import { h } from './ui.js';
import { askPrompt, popMenu } from './commands.js';
import { REL_KINDS } from './bible.js';

const uid = () => Math.random().toString(36).slice(2, 9);
// Typed connections added to the relationship kinds. [key, label from the first entry, label seen from the second, colour]
const LINKS = [['home', 'Lives in', 'Home of', '#22b8cf'], ['member', 'Member of', 'Has member', '#7c5cff'], ['leads', 'Leads', 'Led by', '#e8590c'], ['owns', 'Owns', 'Owned by', '#f2a516'], ['part', 'Part of', 'Contains', '#2bb673'], ['made', 'Made from', 'Used to make', '#a9e34b'], ['origin', 'Comes from', 'Origin of', '#4dabf7'], ['serves', 'Serves', 'Served by', '#f783ac']];
const BACK = { family: 'Family', friend: 'Friends', ally: 'Allies', mentor: 'Mentored by', rival: 'Rivals', enemy: 'Enemies', other: 'Linked' };
LINKS.forEach(([k, a, , c]) => { if (!REL_KINDS.some(x => x[0] === k)) REL_KINDS.splice(REL_KINDS.length - 1, 0, [k, a, c]); });
const DEFAULT_STATS = ['Health', 'Strength', 'Speed', 'Smarts', 'Magic'];
// Starter templates per built-in type: field answers to begin from and guiding headings in the notes.
const TEMPLATES = {
  char: [['Hero', { role: 'Main character' }, 'Ordinary life before the story:\n\nThe flaw they must overcome:\n\nWhat they learn by the end:\n'], ['Villain', { role: 'Antagonist' }, 'What they believe is right:\n\nWhat they did to get here:\n\nHow they could be stopped:\n'], ['Sidekick', { role: 'Best friend or helper' }, 'Why they stay loyal:\n\nThe skill they bring:\n'], ['Mentor', { role: 'Guide' }, 'What they know that the hero does not:\n\nTheir secret regret:\n']],
  place: [['City', { kind: 'City' }, 'Districts:\n\nWho is in charge:\n\nA place to eat, a place to hide:\n'], ['Wilderness', { kind: 'Wild land' }, 'Dangers:\n\nWhat grows or lives here:\n\nThe way through:\n'], ['Hideout', { kind: 'Secret base' }, 'How to find it:\n\nWho knows about it:\n']],
  item: [['Weapon', {}, 'How it was made:\n\nWho wielded it before:\n'], ['Artifact', {}, 'The legend about it:\n\nWhat happens if it breaks:\n'], ['Tech', {}, 'How it works (simply):\n\nIts limit:\n']],
  group: [['Guild or club', {}, 'How you join:\n\nRanks:\n\nTheir symbol:\n'], ['Kingdom or nation', {}, 'Who rules:\n\nNeighbours and rivals:\n\nWhat they trade:\n'], ['Crew', {}, 'Members and their jobs:\n\nTheir ship, van or base:\n']],
  event: [['Battle', {}, 'Who fought:\n\nThe turning point:\n\nWho remembers it, and how:\n'], ['Festival', {}, 'What it celebrates:\n\nFood, music, clothes:\n'], ['Disaster', {}, 'What went wrong:\n\nWhat was lost:\n\nWhat was rebuilt:\n']],
  lore: [['Magic or power system', {}, 'Where the power comes from:\n\nWho can use it:\n\nIts cost:\n\nWhat it can never do:\n'], ['Legend', {}, 'The story people tell:\n\nWhat really happened:\n'], ['Law or custom', {}, 'The rule:\n\nWhat happens if you break it:\n']],
};
// Extra questions a blueprint asks in each genre workspace (genre.js ids), so a gothic world asks different things than a solarpunk one.
const GENRE_Q = {
  gothic: { char: ['What haunts them?', 'Which secret would ruin them?'], place: ['What happened here that no one speaks of?', 'What sound do you hear at night?'], item: ['What does it whisper?'], any: ['What is the darkness hiding here?'] },
  cozy: { char: ['What is their favourite comfort?', 'Who do they look after?'], place: ['What smells drift through here?', 'Where would you curl up?'], item: ['Who made it by hand?'], any: ['What small kindness happens here?'] },
  space: { char: ['Which planet or station raised them?', 'What tech do they trust with their life?'], place: ['How is air, water and gravity handled?', 'How far is it from help?'], item: ['What powers it?'], any: ['What would go wrong in zero gravity?'] },
  solar: { char: ['What do they grow, fix or share?', 'Which community do they serve?'], place: ['Where does its energy and water come from?', 'How do people travel here?'], item: ['How is it repaired or recycled?'], any: ['How does this help people and planet thrive?'] },
  hist: { char: ['What year and place were they born?', 'Which real event shaped them?'], place: ['What was it like before and after?', 'What would a visitor find strange?'], item: ['Who could afford it then?'], any: ['What would a historian check here?'] },
};
// Sustainable Development Goals, for the "SDG angle" on a blueprint.
export const SDGS = ['1 No poverty', '2 Zero hunger', '3 Good health', '4 Quality education', '5 Gender equality', '6 Clean water', '7 Clean energy', '8 Decent work', '9 Industry and innovation', '10 Reduced inequalities', '11 Sustainable cities', '12 Responsible consumption', '13 Climate action', '14 Life below water', '15 Life on land', '16 Peace and justice', '17 Partnerships'];
const flat = s => String(s || '').trim().toLowerCase();
const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export function initLoreKit(ctx, TYPES) {
  const BUILT = new Set(Object.keys(TYPES));
  const kit = L => { if (!L.kit || typeof L.kit !== 'object') L.kit = {}; if (!L.kit.types || typeof L.kit.types !== 'object') L.kit.types = {}; return L.kit; };
  // Put this world's custom types into the shared type list (and take out those of a world loaded before).
  function applyTypes(L) { Object.keys(TYPES).forEach(k => { if (!BUILT.has(k)) delete TYPES[k]; }); if (!L) return; const ts = (L.kit && L.kit.types) || {};
    Object.entries(ts).forEach(([k, t]) => { if (BUILT.has(k) || !t || !t.name) return; TYPES[k] = { name: String(t.name).slice(0, 30), many: String(t.many || t.name + 's').slice(0, 34), hue: /^#[0-9a-f]{6}$/i.test(t.hue) ? t.hue : '#8a93a8', fields: (Array.isArray(t.fields) ? t.fields : []).slice(0, 12).filter(f => Array.isArray(f) && f[0]), stats: Array.isArray(t.stats) ? t.stats.slice(0, 8) : null, custom: true }; });
    (L.entries || []).forEach(e => { if (!TYPES[e.type]) e.type = 'lore'; }); }
  const typeOf = t => TYPES[t] || TYPES.lore;

  /* ---------- names, aliases and auto-links ---------- */
  const names = e => [e.name].concat(Array.isArray(e.aliases) ? e.aliases : []).map(flat).filter(Boolean);
  const byName = (L, n) => { const k = flat(n); return L.entries.find(e => flat(e.name) === k) || L.entries.find(e => names(e).includes(k)); };
  let reCache = { key: '', re: null, map: null };
  function matcher(L) { const all = []; L.entries.forEach(e => names(e).forEach(n => { if (n.length >= 3) all.push([n, e]); })); const key = all.map(x => x[0] + x[1].id).join('|');
    if (reCache.key === key) return reCache; all.sort((a, b) => b[0].length - a[0].length); const map = new Map(all);
    reCache = { key, map, re: all.length ? new RegExp('(?<![\\w’\'])(' + all.map(x => esc(x[0])).join('|') + ')(?![\\w’\'])', 'gi') : null }; return reCache; }
  const autoOn = L => !(L.kit && L.kit.autolink === false);
  // Plain text names found in an entry (not inside [[ ]]); used for "Mentioned in" and the link map.
  function auto(e, L) { if (!autoOn(L)) return []; const m = matcher(L); if (!m.re) return []; const txt = String(e.body || '').replace(/\[\[[^\]\n]+\]\]/g, ' '), out = new Set();
    for (const x of txt.matchAll(m.re)) { const t = m.map.get(flat(x[1])); if (t && t !== e) out.add(t.name); } return [...out]; }
  // A run of plain text, with names turned into links.
  function parts(text, e, L, open, locked) { if (!autoOn(L)) return [text]; const m = matcher(L); if (!m.re || !text) return [text]; const out = []; let last = 0;
    for (const x of text.matchAll(m.re)) { const t = m.map.get(flat(x[1])); if (!t || t === e) continue; out.push(text.slice(last, x.index)); last = x.index + x[0].length;
      out.push(locked && locked(t) ? h('span', { class: 'sy-lock' }, '(hidden for now)') : hoverable(h('button', { class: 'sy-link sy-auto', title: 'Open ' + t.name + (flat(x[1]) !== flat(t.name) ? ' (also called ' + x[1] + ')' : ''), onclick: () => open(t) }, x[0]), t)); }
    out.push(text.slice(last)); return out; }
  // As you type: offer to link the word being written when it starts an entry's name or alias.
  function suggest(ta, L, e) { const row = h('div', { class: 'lk-suggest', 'aria-live': 'polite' });
    const upd = () => { const v = ta.value, at = ta.selectionStart || 0, before = v.slice(0, at), w = (before.match(/([A-Za-z][\w’'-]{2,40})$/) || [])[1]; row.replaceChildren(); if (!w || /\[\[[^\]]*$/.test(before)) return;
      const k = flat(w), hits = L.entries.filter(x => x !== e && names(x).some(n => n.startsWith(k) && n !== k)).slice(0, 3); if (!hits.length) return;
      row.append(h('span', { class: 'hint' }, 'Link:'), ...hits.map(x => h('button', { type: 'button', class: 'sy-link', onclick: () => { const s = at - w.length; ta.value = v.slice(0, s) + '[[' + x.name + ']]' + v.slice(at); const p = s + x.name.length + 4; ta.focus(); ta.setSelectionRange(p, p); ta.dispatchEvent(new Event('input')); ta.dispatchEvent(new Event('change')); row.replaceChildren(); } }, x.name))); };
    ta.addEventListener('keyup', upd); ta.addEventListener('click', upd); return row; }

  /* ---------- orbit card: hover a linked name ---------- */
  let card = null, cardT = 0;
  function orbitCard(btn, t) { clearTimeout(cardT); cardT = setTimeout(() => { if (!btn.isConnected) return; closeCard(); const T = typeOf(t.type), wh = ctx.worldHub, acts = wh && wh.forType ? wh.forType(t.type) : [];
    card = h('div', { class: 'lk-orbit', role: 'dialog', 'aria-label': t.name },
      h('div', { class: 'lk-orbit-head' }, h('i', { class: 'lk-planet', style: 'background:' + T.hue }), h('b', null, t.name), h('small', null, T.name)),
      h('p', null, String(t.body || Object.values(t.fields || {}).join(' · ') || 'Nothing written yet.').replace(/\[\[|\]\]/g, '').slice(0, 140)),
      acts.length ? h('div', { class: 'lk-orbit-make' }, acts.slice(0, 4).map(([k, label]) => h('button', { type: 'button', onclick: () => { closeCard(); wh.make(t, k); } }, label))) : null);
    card.addEventListener('pointerleave', closeCard); document.body.append(card); const r = btn.getBoundingClientRect(), w = card.offsetWidth, hh = card.offsetHeight;
    card.style.left = Math.max(6, Math.min(innerWidth - w - 6, r.left)) + 'px'; card.style.top = (r.bottom + hh + 8 > innerHeight ? r.top - hh - 6 : r.bottom + 6) + 'px'; }, 380); }
  function closeCard() { clearTimeout(cardT); if (card) { card.remove(); card = null; } }
  const hoverable = (btn, t) => { btn.addEventListener('pointerenter', () => orbitCard(btn, t)); btn.addEventListener('focus', () => orbitCard(btn, t)); btn.addEventListener('pointerleave', ev => { if (!card || !card.contains(ev.relatedTarget)) { clearTimeout(cardT); setTimeout(() => { if (card && !card.matches(':hover')) closeCard(); }, 200); } }); btn.addEventListener('blur', () => setTimeout(() => { if (card && !card.contains(document.activeElement)) closeCard(); }, 100)); return btn; };

  /* ---------- the entry panel: also called, archive, orbit rings, blueprint questions, stats ---------- */
  const kindName = (k, back) => { const L2 = LINKS.find(x => x[0] === k); if (L2) return back ? L2[2] : L2[1]; const R = REL_KINDS.find(x => x[0] === k); return back ? (BACK[k] || (R && R[1]) || 'Linked') : (R ? R[1] : 'Linked'); };
  const kindHue = k => (REL_KINDS.find(x => x[0] === k) || [0, 0, '#8a93a8'])[2];
  // Orbit rings: the entry as a planet, each kind of connection a ring, connected entries as moons on it.
  function rings(e, L, mine, theirs, open) { const ns = 'http://www.w3.org/2000/svg', all = mine.map(r => [r, false]).concat(theirs.map(r => [r, true])), kinds = [...new Set(all.map(([r, back]) => r.kind + (back ? '<' : '>')))];
    const S = 220, c = S / 2, svg = document.createElementNS(ns, 'svg'); svg.setAttribute('viewBox', '0 0 ' + S + ' ' + S); svg.setAttribute('class', 'lk-rings'); svg.setAttribute('role', 'img'); svg.setAttribute('aria-label', e.name + ' with ' + all.length + ' connections');
    const el = (n, at) => { const x = document.createElementNS(ns, n); Object.entries(at).forEach(([k, v]) => x.setAttribute(k, v)); return x; };
    kinds.forEach((kk, i) => { const R = 34 + (i + 1) * (70 / Math.max(1, kinds.length)), hue = kindHue(kk.slice(0, -1)); svg.append(el('circle', { cx: c, cy: c, r: R, class: 'lk-ring', stroke: hue }));
      const on = all.filter(([r, back]) => r.kind + (back ? '<' : '>') === kk); on.forEach(([r, back], j) => { const o = L.entries.find(x => x.id === (back ? r.a : r.b)), a = (j / on.length) * Math.PI * 2 + i * .7, x = c + Math.cos(a) * R, y = c + Math.sin(a) * R;
        const g = el('g', { class: 'lk-moon', tabindex: 0, role: 'button', 'aria-label': kindName(r.kind, back) + ' ' + o.name }); g.append(el('circle', { cx: x, cy: y, r: 7, fill: typeOf(o.type).hue }), Object.assign(el('text', { x, y: y + 18, 'text-anchor': 'middle' }), { textContent: o.name.slice(0, 14) }));
        const t = el('title', {}); t.textContent = kindName(r.kind, back) + ': ' + o.name; g.append(t); g.addEventListener('click', () => open(o)); g.addEventListener('keydown', ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); open(o); } }); svg.append(g); }); });
    svg.append(el('circle', { cx: c, cy: c, r: 22, class: 'lk-core', fill: typeOf(e.type).hue })); const tt = el('text', { x: c, y: c + 4, 'text-anchor': 'middle', class: 'lk-core-t' }); tt.textContent = e.name.slice(0, 10); svg.append(tt); return svg; }
  function blueprintQs(e, L) { const g = ctx.genre && ctx.genre.get && ctx.genre.get(), q = g && GENRE_Q[g.id]; if (!q) return []; return (q[e.type] || []).concat(q.any || []); }
  function arcadeTrial(e) { const g = ctx.game2d; if (!g || !g.applyLevel) return ctx.toast('The Arcade is not ready yet.'); const st = e.stats || {}, v = k => { const key = Object.keys(st).find(n => n.toLowerCase().startsWith(k)); return key ? +st[key] || 0 : 10; };
    const W = 40 + Math.round(v('speed') / 100 * 60), H = 10, rows = Array.from({ length: H }, () => Array(W).fill('.')); rows[H - 1].fill('#'); rows[H - 2][2] = 'P'; rows[H - 2][W - 3] = 'G';
    const foes = 1 + Math.round(v('strength') / 100 * 7); for (let i = 0; i < foes; i++) { const x = 8 + Math.round((i + 1) * (W - 14) / (foes + 1)); rows[i % 3 === 2 ? H - 5 : H - 2][x] = i % 3 === 2 ? 'F' : 'E'; }
    for (let x = 6; x < W - 6; x += 7) { rows[H - 4][x] = '-'; rows[H - 4][x + 1] = '-'; rows[H - 5][x] = 'o'; } if (v('magic') > 30) rows[H - 6][Math.round(W / 2)] = 'H'; for (let x = 12; x < W - 8; x += 11) rows[H - 2][x] = '^';
    const r = g.applyLevel({ name: (e.name + "'s trial").slice(0, 40), rows: rows.map(x => x.join('')), lives: Math.max(1, Math.min(9, Math.round(v('health') / 100 * 9) || 3)), time: 60 + Math.round(v('smart') / 100 * 120) });
    if (r && r.ok === false) return ctx.toast(r.error || 'The level could not be made.'); if (ctx.worldHub && ctx.worldHub.attach) try { ctx.worldHub.attach(e, 'level:' + (g.levels.length - 1)); } catch (x) { /* linking is a bonus */ }
    ctx.goStudio && ctx.goStudio('world'); ctx.toast('An Arcade trial for ' + e.name + ' is ready: their stats set the lives, enemies, length and timer.'); }
  function panel(e, L, api) { const t = typeOf(e.type), rels = (L.rels = Array.isArray(L.rels) ? L.rels : []), others = L.entries.filter(x => x !== e && x.type !== 'chapter');
    const folders = [...new Set(L.entries.filter(x => x.type === e.type && x.folder).map(x => x.folder))], dl = 'lk-f-' + e.id;
    const mine = rels.filter(r => r.a === e.id && L.entries.some(x => x.id === r.b)), theirs = rels.filter(r => r.b === e.id && L.entries.some(x => x.id === r.a));
    const chip = (r, back) => { const o = L.entries.find(x => x.id === (back ? r.a : r.b)); return h('li', { style: '--k:' + kindHue(r.kind) }, h('span', { class: 'lk-kind' }, kindName(r.kind, back)), hoverable(h('button', { class: 'sy-link', onclick: () => api.open(o) }, o.name), o), h('button', { class: 'lk-x', 'aria-label': 'Remove ' + kindName(r.kind, back) + ' ' + o.name, title: 'Remove', onclick: () => { rels.splice(rels.indexOf(r), 1); api.save(); api.draw(); } }, '×')); };
    let kind = 'home', to = (others[0] || {}).id; const qs = blueprintQs(e, L);
    const statsOn = e.stats && typeof e.stats === 'object', statNames = statsOn ? Object.keys(e.stats) : [];
    return h('section', { class: 'lk-panel' },
      h('div', { class: 'lk-row' }, h('label', { class: 'wr-f' }, 'Also called', h('input', { value: (e.aliases || []).join(', '), placeholder: 'Nicknames, titles, short names (comma between)', onchange: ev => { const a = ev.target.value.split(',').map(s => s.trim()).filter(Boolean).slice(0, 12); if (a.length) e.aliases = a; else delete e.aliases; api.save(); api.draw(); } })),
        h('label', { class: 'wr-f' }, 'Archive drawer', h('input', { value: e.folder || '', list: dl, placeholder: 'e.g. Royal family', onchange: ev => { const f = ev.target.value.trim().slice(0, 40); if (f) e.folder = f; else delete e.folder; api.save(); api.draw(); } }), h('datalist', { id: dl }, folders.map(f => h('option', { value: f }))))),
      qs.length || e.sdg != null ? h('div', { class: 'lk-bp' }, h('h4', null, 'Blueprint questions'), h('p', { class: 'hint' }, 'From your genre workspace. Answer any in the notes.'), h('ul', null, qs.map(q => h('li', null, q))),
        e.sdg != null ? h('p', { class: 'lk-sdg' }, 'SDG angle: ', h('b', null, SDGS[e.sdg]), ' — How does ' + e.name + ' help or hurt this goal? Who in your world feels it first?') : null) : null,
      h('div', { class: 'lk-row' }, h('label', { class: 'wr-f' }, 'SDG angle', h('select', { onchange: ev => { const v = ev.target.value; if (v === '') delete e.sdg; else e.sdg = +v; api.save(); api.draw(); } }, h('option', { value: '' }, 'None'), SDGS.map((g, i) => h('option', { value: i, selected: e.sdg === i }, g))))),
      h('div', { class: 'lk-conn' }, h('h4', null, 'Orbit'), h('p', { class: 'hint' }, 'Typed links circle this entry, one ring per kind. They show on both entries and in the Relationships view.'),
        mine.length || theirs.length ? h('div', { class: 'lk-orbitwrap' }, rings(e, L, mine, theirs, api.open), h('ul', { class: 'lk-list' }, mine.map(r => chip(r, false)), theirs.map(r => chip(r, true)))) : null,
        others.length ? h('div', { class: 'lk-row' }, h('select', { 'aria-label': 'Kind of link', onchange: ev => { kind = ev.target.value; } }, LINKS.map(([k, a]) => h('option', { value: k, selected: k === kind }, a)).concat(REL_KINDS.filter(k => !LINKS.some(x => x[0] === k[0])).map(k => h('option', { value: k[0] }, k[1])))),
          h('select', { 'aria-label': 'Linked entry', onchange: ev => { to = ev.target.value; } }, others.map(x => h('option', { value: x.id }, x.name + ' (' + typeOf(x.type).name + ')'))),
          h('button', { type: 'button', onclick: () => { if (!to || rels.some(r => r.a === e.id && r.b === to && r.kind === kind)) return; rels.push({ id: uid(), a: e.id, b: to, kind }); api.save(); api.draw(); } }, 'Add to orbit')) : h('p', { class: 'hint' }, 'Make another entry to link this one to.')),
      statsOn ? h('div', { class: 'lk-stats' }, h('h4', null, 'Game stats'), h('div', { class: 'lk-sgrid' }, statNames.map(n => h('label', null, h('span', null, n), h('input', { type: 'number', min: 0, max: 100, value: e.stats[n], 'aria-label': n, oninput: ev => { e.stats[n] = Math.max(0, Math.min(100, Math.round(+ev.target.value || 0))); ev.target.nextSibling.firstChild.style.width = e.stats[n] + '%'; }, onchange: () => api.save() }), h('i', { class: 'lk-bar' }, h('b', { style: 'width:' + (+e.stats[n] || 0) + '%' }))))),
        h('div', { class: 'lk-row' }, h('button', { type: 'button', class: 'primary', title: 'Make an Arcade level that tests this entry: Health sets lives, Strength the enemies, Speed the length, Smarts the timer', onclick: () => arcadeTrial(e) }, 'Arcade trial'), h('button', { type: 'button', onclick: async () => { const n = await askPrompt(ctx, 'Name of the new stat', { title: 'Add a stat', ok: 'Add' }); if (n && n.trim()) { e.stats[n.trim().slice(0, 16)] = 10; api.save(); api.draw(); } } }, '+ Stat'), h('button', { type: 'button', onclick: () => { delete e.stats; api.save(); api.draw(); } }, 'Remove stats'))) :
        h('button', { type: 'button', class: 'lk-addstats', title: 'For heroes, creatures or items in a game: numbers out of 100', onclick: () => { e.stats = {}; (t.stats || DEFAULT_STATS).forEach(n => { e.stats[n] = 10; }); api.save(); api.draw(); } }, '+ Game stat block'));
  }

  /* ---------- making entries: templates and custom types ---------- */
  function newEntry(anchor, type, L, add) { const t = typeOf(type), tp = TEMPLATES[type] || [];
    const make = tpl => { const e = add(type, tpl ? tpl[0] : null, tpl ? { fields: { ...tpl[1] }, body: tpl[2] } : {}); if (t.stats && e) { e.stats = {}; t.stats.forEach(n => { e.stats[n] = 10; }); } return e; };
    if (!tp.length) return make(null);
    popMenu(anchor, [{ head: 'New ' + t.name.toLowerCase() }, { label: 'Blank', run: () => { make(null); ctx.storyStudio && ctx.storyStudio.redraw && ctx.storyStudio.redraw(); } }, '-'].concat(tp.map(x => ({ label: x[0], hint: 'Starter blueprint with questions', run: () => { make(x); ctx.storyStudio && ctx.storyStudio.redraw && ctx.storyStudio.redraw(); } })))); }
  function typesDlg(L, done) { const K = kit(L); const list = h('div', { class: 'lk-types' });
    const paint = () => list.replaceChildren(...Object.entries(K.types).map(([k, t]) => h('div', { class: 'lk-type' }, h('div', { class: 'lk-row' }, h('input', { type: 'color', value: t.hue || '#8a93a8', 'aria-label': 'Colour', onchange: ev => { t.hue = ev.target.value; } }), h('input', { value: t.name, 'aria-label': 'Type name', onchange: ev => { t.name = ev.target.value.trim().slice(0, 30) || t.name; t.many = t.name + 's'; } }),
        h('button', { type: 'button', class: 'danger', onclick: () => { if (L.entries.some(e => e.type === k)) return ctx.toast('Move or delete the entries of this type first.'); delete K.types[k]; paint(); } }, 'Delete blueprint')),
      h('label', { class: 'wr-f' }, 'Guided questions, one per line', h('textarea', { rows: 4, value: (t.fields || []).map(f => f[1]).join('\n'), onchange: ev => { t.fields = ev.target.value.split('\n').map(s => s.trim()).filter(Boolean).slice(0, 12).map((q, i) => ['q' + i, q.slice(0, 80)]); } })),
      h('label', { class: 'wr-f' }, 'Game stats (optional, comma between)', h('input', { value: (t.stats || []).join(', '), placeholder: 'e.g. Health, Attack, Rarity', onchange: ev => { const s = ev.target.value.split(',').map(x => x.trim()).filter(Boolean).slice(0, 8); t.stats = s.length ? s : null; } })))));
    paint();
    ctx.modal(h('div', { class: 'lk-dlg' }, h('h3', null, 'Entry blueprints'), h('p', { class: 'hint' }, 'A blueprint is your own kind of entry, like Creature, Spell, Planet or Recipe. It asks its own questions, adds your genre’s questions, and can carry game stats for the Arcade.'), list,
      h('div', { class: 'btns' }, h('button', { type: 'button', onclick: () => { const k = 'x_' + uid(); K.types[k] = { name: 'Creature', many: 'Creatures', hue: '#e8590c', fields: [['q0', 'Where does it live?'], ['q1', 'What does it eat?'], ['q2', 'Is it dangerous?']], stats: null }; paint(); } }, '+ New blueprint'),
        h('button', { type: 'button', class: 'primary', onclick: () => { applyTypes(L); ctx.closeModal(); done && done(); } }, 'Done'))), { label: 'Entry blueprints', wide: true }); }

  // Binder groups: entries of a type, split into folders.
  function group(list) { const loose = list.filter(e => !e.folder), fs = new Map(); list.filter(e => e.folder).forEach(e => { if (!fs.has(e.folder)) fs.set(e.folder, []); fs.get(e.folder).push(e); }); return { loose, folders: [...fs.entries()].sort((a, b) => a[0].localeCompare(b[0])) }; }
  const searchText = e => [e.name].concat(e.aliases || [], e.folder || [], e.body || '', Object.values(e.fields || {})).join(' ').toLowerCase();

  ctx.bus.on('studio', closeCard); document.addEventListener('pointerdown', ev => { if (card && !card.contains(ev.target)) closeCard(); }, true); addEventListener('keydown', ev => { if (ev.key === 'Escape') closeCard(); });
  ctx.bus.on('project-loaded', () => applyTypes(ctx.project.lore));
  ctx.bus.on('shared-part', p => { if (p === 'lore') applyTypes(ctx.project.lore); });
  applyTypes(ctx.project && ctx.project.lore);
  ctx.loreKit = { hoverable, closeCard, rings, kindName, kindHue, arcadeTrial, SDGS, applyTypes, typeOf, byName, auto, parts, suggest, panel, newEntry, typesDlg, group, searchText, LINKS, TEMPLATES };
}
