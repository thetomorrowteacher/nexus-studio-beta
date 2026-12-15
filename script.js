// Nexus Studio — Script, part of the Pre-Production Workspace. Write a screenplay the way the pros format it: scene headings,
// action, character, parenthetical, dialogue and transitions. Tab changes what a line is, Enter starts the next one.
// A script becomes a storyboard (one panel per scene) and can be saved as text or printed.
import { h } from './ui.js';
import { askConfirm, snapStack, toolTail } from './commands.js';
import { preStyle, dictBtn, ttsBtn } from './storyboard.js';
const uid = () => Math.random().toString(36).slice(2, 10);
const TYPES = [['scene', 'Scene heading', 'INT. CLASSROOM – DAY'], ['action', 'Action', 'What we see and hear.'], ['character', 'Character', 'NAME'], ['paren', 'Parenthetical', '(quietly)'], ['dialogue', 'Dialogue', 'What they say.'], ['transition', 'Transition', 'CUT TO:']];
const CYCLE = ['action', 'character', 'paren', 'dialogue', 'transition', 'scene'];
const NEXT = { scene: 'action', action: 'action', character: 'dialogue', paren: 'dialogue', dialogue: 'character', transition: 'scene' };
const UP = { scene: 1, character: 1, transition: 1 };
const name = t => (TYPES.find(x => x[0] === t) || TYPES[1])[1];

export function initScript(ctx) {
  const { bus } = ctx;
  const root = h('div', { id: 'script', class: 'studio', hidden: true, role: 'dialog', 'aria-label': 'Script' }); document.body.append(root);
  const top = h('div', { class: 'st-top' }), body = h('div', { class: 'sc-body' }), statusEl = h('div', { class: 'nx-status' }); root.append(top, body, statusEl); preStyle();
  const nav = h('aside', { class: 'sc-nav nx-side nx-panel', 'aria-label': 'Scenes' }), page = h('div', { id: 'script-page', class: 'sc-page', role: 'list', 'aria-label': 'Script' }), stats = h('span', { class: 'sb-total' });
  const typeSel = h('select', { 'aria-label': 'What this line is', title: 'What this line is (Tab changes it)', onchange: e => { const l = L(); if (l) { l.type = e.target.value; done(); draw(l.id); } } }, TYPES.map(([k, n]) => h('option', { value: k }, n)));
  let S, open = false, cur = null, ct = 0;
  // Undo: typing is one step per pause; adding, joining, retyping a line and anything a button does is one step. The shell's Undo / Redo call this stack; inside a line Ctrl/Cmd+Z stays the browser's own text undo.
  const stack = snapStack(ctx, 'script', { get: () => S, set: s => { S = s; ctx.project.script = S; if (!S.lines.some(l => l.id === cur)) cur = S.lines[0] ? S.lines[0].id : null; if (open) { page.remove(); draw(); } } });
  const commit = () => { clearTimeout(ct); ct = 0; stack.commit(); };
  const save = () => { ctx.project.script = S; bus.emit('changed'); clearTimeout(ct); ct = setTimeout(commit, 900); };
  const done = () => { ctx.project.script = S; bus.emit('changed'); commit(); };
  const load = () => { const s = ctx.project.script; S = s && Array.isArray(s.lines) ? s : { lines: [] }; ctx.project.script = S; if (!S.lines.some(l => l.id === cur)) cur = S.lines[0] ? S.lines[0].id : null; clearTimeout(ct); stack.reset(); };
  const sync = () => { if (!S || ctx.project.script !== S) load(); };
  bus.on('project-loaded', () => { if (open) { load(); draw(); } });
  bus.on('shared-part', p => { if (p === 'script' && open) { load(); draw(); } });
  const L = () => S.lines.find(l => l.id === cur), at = id => S.lines.findIndex(l => l.id === id);
  const btn = (text, fn, title, cls) => h('button', { class: cls || '', title: title || null, onclick: fn }, text);
  function add(type, text, after) { const l = { id: uid(), type, text: text || '' }; if (S.sp && S.sp.rev) l.rev = S.sp.rev; const i = after == null ? S.lines.length : at(after) + 1; S.lines.splice(i, 0, l); return l; }
  const fit = el => { el.style.height = 'auto'; el.style.height = el.scrollHeight + 'px'; };
  const focus = (id, end = true) => { const el = page.querySelector('[data-id="' + id + '"]'); if (!el) return; el.focus(); const n = end ? el.value.length : 0; el.setSelectionRange(n, n); };

  /* ---------- writing ---------- */
  function setType(l, t) { l.type = t; done(); const el = page.querySelector('[data-id="' + l.id + '"]'); if (el) { el.className = 'sc-line sc-' + t + (el.classList.contains('sc-cur') ? ' sc-cur' : ''); el.placeholder = (TYPES.find(x => x[0] === t) || [])[2] || ''; el.setAttribute('aria-label', name(t)); fit(el); } typeSel.value = t; scenes(); }
  function key(e, l) {
    const el = e.target, i = at(l.id);
    if (ac && ac.id === l.id) { if (e.key === 'Escape') { e.stopPropagation(); hideAc(); return; }
      if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && ac.list.length > 1) { e.preventDefault(); ac.i = (ac.i + (e.key === 'ArrowDown' ? 1 : -1) + ac.list.length) % ac.list.length; paintAc(); return; }
      if (e.key === 'Enter' && !e.shiftKey && ac.list[ac.i] && el.value.trim() && ac.list[ac.i].toLowerCase() !== el.value.trim().toLowerCase()) { el.value = l.text = ac.list[ac.i]; el.setSelectionRange(el.value.length, el.value.length); } }
    hideAc();
    if (e.key === 'Tab') { e.preventDefault(); const k = CYCLE.indexOf(l.type), d = e.shiftKey ? -1 : 1; setType(l, CYCLE[(k + d + CYCLE.length) % CYCLE.length]); return; }
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault();
      const tail = el.value.slice(el.selectionEnd); l.text = el.value.slice(0, el.selectionStart); el.value = l.text;
      const t = !l.text.trim() && l.type !== 'action' && !tail ? 'action' : NEXT[l.type]; if (!l.text.trim() && !tail) { setType(l, t); return; }
      const n = add(t, tail, l.id); cur = n.id; done(); draw(n.id, false); return; }
    if (e.key === 'Backspace' && el.selectionStart === 0 && el.selectionEnd === 0 && i > 0) { e.preventDefault();
      const p = S.lines[i - 1], keepAt = p.text.length; p.text += l.text; S.lines.splice(i, 1); cur = p.id; done(); draw(p.id); const pe = page.querySelector('[data-id="' + p.id + '"]'); if (pe) pe.setSelectionRange(keepAt, keepAt); return; }
    if (e.key === 'ArrowUp' && el.selectionStart === 0 && i > 0) { e.preventDefault(); focus(S.lines[i - 1].id); }
    if (e.key === 'ArrowDown' && el.selectionEnd === el.value.length && i < S.lines.length - 1) { e.preventDefault(); focus(S.lines[i + 1].id, false); }
  }
  function input(e, l) { l.text = e.target.value; if (S.sp && S.sp.rev && l.rev !== S.sp.rev) { l.rev = S.sp.rev; e.target.dataset.rev = l.rev; } e.target.textContent = l.text + '\n'; if (l.type === 'action' && /^(int|ext|int\/ext|i\/e)[.\s]/i.test(l.text)) setType(l, 'scene'); fit(e.target); save(); sum(); if (l.type === 'scene') scenes(); if (l.type === 'character') showAc(l, e.target); }
  // Character names: typing a Character line offers the cast from Story & World and Character Design, and names already used in this script.
  let ac = null;
  const castNames = () => { const seen = new Set(), out = []; const put = n => { n = String(n || '').replace(/\s*\(.*$/, '').trim().toUpperCase().slice(0, 40); if (n && !seen.has(n)) { seen.add(n); out.push(n); } };
    S.lines.forEach(x => { if (x.type === 'character' && x.id !== cur) put(x.text); }); ((ctx.project.lore && ctx.project.lore.entries) || []).forEach(x => { if (x && x.type === 'char') put(x.name); }); return out; };
  function hideAc() { if (ac) { ac.el.remove(); ac = null; } }
  function paintAc() { ac.el.replaceChildren(...ac.list.map((n, i) => h('button', { type: 'button', class: i === ac.i ? 'on' : '', tabindex: -1, 'aria-selected': String(i === ac.i), onpointerdown: ev => { ev.preventDefault(); const l = S.lines.find(x => x.id === ac.id), el = page.querySelector('[data-id="' + ac.id + '"]'); hideAc(); if (!l || !el) return; el.value = l.text = n; el.textContent = n + '\n'; done(); const nx = add('dialogue', '', l.id); cur = nx.id; done(); draw(nx.id); } }, n))); }
  function showAc(l, el) { hideAc(); const q = el.value.trim().toUpperCase(), list = castNames().filter(n => n.startsWith(q) && n !== q).slice(0, 6); if (!list.length) return;
    ac = { id: l.id, i: 0, list, el: h('div', { class: 'sc-ac', role: 'listbox', 'aria-label': 'Character names' }) }; paintAc(); el.parentNode.append(ac.el); }
  const line = l => { const el = h('textarea', { class: 'sc-line sc-' + l.type, rows: 1, 'data-id': l.id, spellcheck: 'true', 'aria-label': name(l.type), placeholder: (TYPES.find(x => x[0] === l.type) || [])[2] || '', value: l.text,
    onfocus: () => { cur = l.id; page.querySelectorAll('.sc-cur').forEach(x => x.classList.remove('sc-cur')); el.classList.add('sc-cur'); typeSel.value = l.type; scenes(); status(); if (l.type === 'character' && !l.text) showAc(l, el); }, onblur: () => { commit(); setTimeout(() => { if (ac && ac.id === l.id) hideAc(); }, 120); }, onkeydown: e => key(e, l), oninput: e => input(e, l) }); el.textContent = (l.text || '') + '\n'; if (l.rev) el.dataset.rev = l.rev; if (l.omit) el.classList.add('sc-omit'); if (l.dual) el.dataset.dual = '1'; if (l.alts && l.alts.length) el.title = l.alts.length + (l.alts.length === 1 ? ' other version' : ' other versions') + ' kept with this line (Writing room, Screenplay)'; return el; };

  /* ---------- scene list and numbers ---------- */
  const sceneLines = () => S.lines.filter(l => l.type === 'scene');
  function sum() { let pg = 0; const n = S.lines.reduce((a, l) => a + Math.max(1, Math.ceil((l.text || '').length / (l.type === 'dialogue' ? 35 : 60))) + (l.type === 'scene' || l.type === 'character' || l.type === 'action' ? 1 : 0), 0), pages = n / 55;
    stats.textContent = sceneLines().length + (sceneLines().length === 1 ? ' scene · ' : ' scenes · ') + 'about ' + (pages < 1 ? Math.max(1, Math.round(pages * 60)) + ' s' : pages.toFixed(1) + ' min') + ' on screen' + (ctx.screenplay && S.lines.length ? ' · ' + (pg = ctx.screenplay.pages()) + (pg === 1 ? ' page' : ' pages') : ''); }
  function scenes() { const list = sceneLines(), ci = at(cur), nums = ctx.screenplay && S.sp && (S.sp.on || S.sp.locked) ? ctx.screenplay.numbers() : null; let on = null; list.forEach(s => { if (at(s.id) <= ci) on = s.id; });
    nav.replaceChildren(h('h4', null, 'Scenes'), list.length ? h('ol', null, list.map((s, i) => h('li', null, h('button', { class: s.id === on ? 'on' : '', onclick: () => focus(s.id) }, h('b', null, nums ? nums.get(s.id) || String(i + 1) : String(i + 1)), h('span', null, s.omit ? 'OMITTED' : (s.text || 'Untitled scene').toUpperCase())))))
      : h('p', { class: 'hint' }, 'Start a line with INT. or EXT., or press Tab until it says Scene heading. Each scene shows up here.'),
      h('div', { class: 'sc-keys' }, h('h4', null, 'Keys'), h('p', null, h('kbd', null, 'Tab'), ' change what a line is'), h('p', null, h('kbd', null, 'Enter'), ' next line, in the usual order'), h('p', null, h('kbd', null, 'Shift'), '+', h('kbd', null, 'Enter'), ' new line in the same block'))); }

  /* ---------- helpers that fill the script ---------- */
  function fromChapters() {
    const ch = ((ctx.project.lore && ctx.project.lore.entries) || []).filter(e => e.type === 'chapter');
    if (!ch.length) return ctx.toast('There are no chapters yet. Write some in Story & World, then come back.');
    ch.slice(0, 40).forEach(e => { const s = add('scene', String(e.name || 'Scene').toUpperCase()); if (e.fields && e.fields.goal) add('action', e.fields.goal, s.id); });
    done(); draw(); ctx.toast(Math.min(40, ch.length) + (ch.length === 1 ? ' chapter is now a scene.' : ' chapters are now scenes.') + ' Write what happens in each.');
  }
  function toStoryboard() {
    const list = sceneLines(); if (!list.length) return ctx.toast('Add a scene heading first. Each scene becomes a storyboard panel.');
    if (!ctx.storyboard) return ctx.toast('The Storyboard is not available.', { err: true });
    list.slice(0, 40).forEach(s => { const i = at(s.id), rest = S.lines.slice(i + 1), end = rest.findIndex(l => l.type === 'scene'), block = end < 0 ? rest : rest.slice(0, end);
      const act = block.find(l => l.type === 'action' && l.text.trim()), say = block.find(l => l.type === 'dialogue' && l.text.trim()), who = say ? block.slice(0, block.indexOf(say)).reverse().find(l => l.type === 'character') : null;
      ctx.storyboard.add({ action: (s.text.toUpperCase() + (act ? ': ' + act.text : '')).slice(0, 300), dialogue: say ? ((who && who.text ? who.text.toUpperCase() + ': ' : '') + say.text).slice(0, 200) : '' }); });
    ctx.goStudio('storyboard'); ctx.toast(Math.min(40, list.length) + (list.length === 1 ? ' scene is' : ' scenes are') + ' now storyboard panels. Sketch each shot.');
  }
  const proj = () => (ctx.$('proj-name') && ctx.$('proj-name').value) || 'My script';
  function asText() { return proj().toUpperCase() + '\n\n' + S.lines.map(l => { const t = l.text || '';
    return l.type === 'scene' ? '\n' + t.toUpperCase() : l.type === 'character' ? '\n' + ' '.repeat(20) + t.toUpperCase() : l.type === 'paren' ? ' '.repeat(15) + (t.startsWith('(') ? t : '(' + t + ')') : l.type === 'dialogue' ? t.split('\n').map(x => ' '.repeat(10) + x).join('\n') : l.type === 'transition' ? '\n' + ' '.repeat(45) + t.toUpperCase() : '\n' + t; }).join('\n').replace(/\n{3,}/g, '\n\n') + '\n'; }
  async function saveText() { if (!S.lines.length) return ctx.toast('Write something first.'); if (await ctx.download((proj().replace(/[^\w -]+/g, '').trim().replace(/\s+/g, '-').toLowerCase() || 'my') + '-script.txt', new Blob([asText()], { type: 'text/plain' }))) ctx.toast('Script saved as a text file.'); }
  function print() {
    if (!S.lines.length) return ctx.toast('Write something first.'); const esc = s => String(s).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
    const html = '<!doctype html><title>' + esc(proj()) + '</title><style>@page{margin:1in 1in 1in 1.5in}body{font:12pt/1.15 "Courier Prime","Courier New",Courier,monospace;color:#000;max-width:6in}h1{font:inherit;text-align:center;text-transform:uppercase;margin:0 0 3em}p{margin:0;white-space:pre-wrap}.scene,.character,.transition{text-transform:uppercase}.scene{margin-top:1.5em;font-weight:700}.action{margin-top:1em}.character{margin:1em 0 0 2.2in}.paren{margin-left:1.6in}.dialogue{margin:0 1.5in 0 1in}.transition{text-align:right;margin-top:1em}</style><h1>' + esc(proj()) + '</h1>'
      + S.lines.map(l => '<p class="' + l.type + '">' + esc(l.type === 'paren' && l.text && !l.text.startsWith('(') ? '(' + l.text + ')' : l.text) + '</p>').join('');
    const f = h('iframe', { title: 'Print', style: 'position:fixed;width:0;height:0;border:0;opacity:0' }); document.body.append(f); const d = f.contentDocument; d.open(); d.write(html); d.close();
    setTimeout(() => { try { f.contentWindow.focus(); f.contentWindow.print(); } catch (e) { ctx.toast('This browser will not print from here. Use Save as text instead.', { err: true }); } setTimeout(() => f.remove(), 2000); }, 200);
  }
  function starter() { const s = add('scene', 'INT. SCHOOL MEDIA LAB – DAY'); add('action', 'Rows of screens glow. MAYA (14) leans close to a monitor, headphones on.', s.id);
    const c = add('character', 'MAYA', S.lines[S.lines.length - 1].id); add('paren', '(to herself)', c.id); add('dialogue', 'One more take. Then it’s perfect.', S.lines[S.lines.length - 1].id); add('transition', 'CUT TO:', S.lines[S.lines.length - 1].id); cur = S.lines[1].id; done(); draw(cur); }

  /* ---------- filling the script from outside: AI drafts (ai.js), the library and Copilot all come through setLines ---------- */
  const KINDS = TYPES.map(t => t[0]);
  const clean = list => (Array.isArray(list) ? list : []).slice(0, 200).map(x => { if (!x || typeof x !== 'object') return null; const type = KINDS.includes(x.type) ? x.type : 'action', text = String(x.text == null ? '' : x.text).replace(/[\u0000-\u0008\u000b-\u001f]/g, '').trim().slice(0, type === 'action' || type === 'dialogue' ? 600 : 120); return text ? { type, text } : null; }).filter(Boolean);
  async function setLines(list, o = {}) {
    sync(); const lines = clean(list), mode = o.mode === 'replace' ? 'replace' : 'append'; if (!lines.length) return { ok: false, count: 0, note: 'There were no script lines to add.' };
    if (mode === 'replace' && S.lines.some(l => (l.text || '').trim()) && !await askConfirm(ctx, 'This replaces the ' + S.lines.length + ' lines you have with ' + lines.length + ' new ones. You can undo it.', { title: 'Replace your script?', ok: 'Replace', danger: true })) return { ok: false, count: 0, note: 'Your script was left as it was.' };
    commit(); if (mode === 'replace') S.lines.length = 0; else while (S.lines.length && S.lines.length + lines.length > 600) lines.pop();
    const made = lines.map(l => add(l.type, l.text)); if (!made.length) return { ok: false, count: 0, note: 'The script is full.' };
    cur = made[0].id; done(); if (open) { page.remove(); draw(cur); } return { ok: true, count: made.length, note: made.length + (made.length === 1 ? ' line' : ' lines') + (mode === 'replace' ? ' written as your script.' : ' added to your script.') };
  }
  // Plain text (from the library, a dictated note, another studio) into script lines: INT./EXT. start a scene, NAME: starts a speech, the rest is action.
  const fromText = t => { const out = []; String(t || '').split(/\n+/).map(x => x.trim()).filter(Boolean).slice(0, 200).forEach(x => { const m = /^([A-Z][A-Z0-9 .'’-]{1,30}):\s*(.+)$/.exec(x);
    if (/^(int|ext|int\/ext|i\/e)[.\s]/i.test(x)) out.push({ type: 'scene', text: x }); else if (m) out.push({ type: 'character', text: m[1] }, { type: 'dialogue', text: m[2] }); else if (/^[A-Z ]+ TO:$/.test(x)) out.push({ type: 'transition', text: x }); else out.push({ type: 'action', text: x }); }); return out; };
  if (ctx.library) {
    ctx.library.provide('script', () => { const ls = (ctx.project.script && ctx.project.script.lines) || []; return ls.some(l => (l.text || '').trim()) ? [{ id: 'script:text', kind: 'text', name: 'Script', main: true, get: async () => { sync(); return { text: asText() }; } },
      { id: 'script:dialogue', kind: 'text', name: 'Script dialogue', get: async () => ({ text: ls.filter(l => l.type === 'dialogue' && (l.text || '').trim()).map(l => l.text.trim()).join('\n') }) }] : []; });
    ctx.library.accept('script', { kinds: ['text'], label: 'Script', async take(item) { const r = await setLines(fromText(await ctx.library.toText(item)), { mode: 'append' }); return r.ok ? { ok: true, note: r.count + (r.count === 1 ? ' line' : ' lines') + ' from “' + item.name + '” added to your script.' } : r; } });
  }
  function status() { if (!ctx.status) return; const l = L(), sc = sceneLines().length, wordsN = S.lines.reduce((a, x) => a + ((x.text || '').match(/\S+/g) || []).length, 0);
    ctx.status('script', S.lines.length ? [{ k: 'SCENES', v: sc }, { k: 'LINES', v: S.lines.length }, { k: 'WORDS', v: wordsN }, l ? { k: 'LINE', v: name(l.type) } : null, { k: 'HINT', v: 'Tab changes the line type · Enter next line' }].filter(Boolean) : [{ k: 'HINT', v: 'Start writing, or bring in your chapters' }]); }
  const aiIdea = () => h('button', { class: 'ai', 'data-ai': 'script.fromIdea', title: 'Describe an idea and Claude drafts an outline script for you to rewrite' }, 'AI: script from an idea');

  /* ---------- chrome ---------- */
  function bar() { sum(); status(); top.replaceChildren(ctx.pageTabs('script'), h('div', { class: 'nx-toolbar' }, h('span', { class: 'st-spacer' }), typeSel, ttsBtn('#script-page', 'Table read: read the script aloud'), dictBtn('.sc-line.sc-cur'),
    h('button', { class: 'ai', 'data-ai': 'script.toShots', title: 'Claude reads your script and drafts a shot list in the Storyboard' }, 'AI: shots from script'), btn('Make a storyboard', toStoryboard, 'One storyboard panel for each scene, with its action and first line of dialogue', 'primary'),
    toolTail(ctx, 'script', { onExport: saveText, exportLabel: 'Save as text', exportTitle: 'Save the script as a text file' }))); }
  function draw(focusId, end = true) {
    if (!open) return; bar();
    if (!S.lines.length) { body.replaceChildren(h('div', { class: 'sd-card sb-empty nx-empty' }, h('h2', null, 'Script'), h('p', null, 'Write your film, video or cutscene as a script. Scene headings say where and when, action says what we see, and each character’s lines sit under their name. Press Tab to change what a line is and Enter to move on. When it reads well, turn each scene into a storyboard panel.'),
      h('div', { class: 'btns' }, btn('Start writing', () => { const l = add('scene', ''); cur = l.id; done(); draw(l.id); }, null, 'primary'), btn('From my chapters', fromChapters, 'One scene for each chapter in Story & World'), btn('Show me an example', starter), aiIdea()))); return; }
    if (!page.isConnected) body.replaceChildren(nav, h('div', { class: 'sc-scroll nx-stage', 'data-hud': '' }, h('div', { class: 'sc-gridbar' }, btn('Add a scene', () => { const l = add('scene', ''); cur = l.id; done(); draw(l.id); }, 'Add a scene heading at the end'), btn('From my chapters', fromChapters, 'One scene for each chapter in Story & World'), aiIdea(), h('span', { class: 'st-spacer' }), stats,
      btn('Writing room', e => ctx.writingRoom && ctx.writingRoom.menu(e.currentTarget, 'script'), 'Screenplay numbers and revisions, Fountain and PDF, format shifter, breakdown, continuity check, recorded table read'), btn('Print', print, 'Print in screenplay format, or save it as a PDF')), page));
    hideAc(); page.replaceChildren(...S.lines.map(l => h('div', { class: 'sc-row', role: 'listitem' }, line(l))));
    requestAnimationFrame(() => { page.querySelectorAll('.sc-line').forEach(fit); if (focusId) focus(focusId, end); });
    const l = L(); if (l) typeSel.value = l.type; scenes();
  }
  ctx.openScript = () => { if (ctx.playing) ctx.stopPlay(); open = true; root.hidden = false; sync(); draw(); };
  ctx.closeScript = () => { open = false; root.hidden = true; };
  ctx.script = Object.assign(ctx.script || {}, { where: () => { sync(); const list = sceneLines(), ci = at(cur); let n = 0; list.forEach((s, i) => { if (at(s.id) <= ci) n = i + 1; }); const s = list[n - 1]; return n ? { scene: n, label: s && s.text ? s.text.slice(0, 40) : '' } : {}; },
    goto: o => { if (!open) return false; o = o || {}; const l = o.line ? S.lines.find(x => x.id === o.line) : o.scene != null ? sceneLines()[Math.round(+o.scene) - 1] : S.lines[0]; if (!l) return false; cur = l.id; focus(l.id); const el = page.querySelector('[data-id="' + l.id + '"]'); if (el && el.scrollIntoView) el.scrollIntoView({ block: 'center' }); return true; }, text: () => { sync(); return asText(); }, current: () => (open && S ? L() || null : null), refresh: () => { sync(); done(); if (open) { page.remove(); draw(cur); } },
    setRaw: (lines, sp) => { sync(); commit(); const ok = (Array.isArray(lines) ? lines : []).filter(x => x && KINDS.includes(x.type)).map(x => ({ ...x, id: uid(), text: String(x.text == null ? '' : x.text).slice(0, 4000) })); S.lines = ok; if (sp && typeof sp === 'object') S.sp = sp; else delete S.sp; cur = ok[0] ? ok[0].id : null; done(); if (open) { page.remove(); draw(cur); } return ok.length; }, toStoryboard: () => { sync(); return toStoryboard(); }, setLines, fromText, types: KINDS.slice(), undo: () => stack.undo(), redo: () => stack.redo() });
  Object.defineProperty(ctx.script, 'lines', { configurable: true, get() { return S ? S.lines : (ctx.project.script && ctx.project.script.lines) || []; } });
  if (ctx.addCommand) { ctx.addCommand({ id: 'script:storyboard', label: 'Make a storyboard from the script', studio: 'script', run: () => { sync(); return toStoryboard(); } });
    ctx.addCommand({ id: 'script:type', label: 'Change what a script line is', studio: 'script', keys: 'Tab', run: () => {} }); ctx.addCommand({ id: 'script:next', label: 'Next script line', studio: 'script', keys: 'Enter', run: () => {} }); }
  /* shared tool registry */
  if (ctx.tools && ctx.tools.adapt) ctx.tools.adapt('script', {
    selection: () => { if (!open || !S) return null; const l = L(); if (!l) return null; const el = page.querySelector('[data-id="' + l.id + '"]'); return { kind: 'line', id: l.id, name: (l.text || l.type || 'Line').slice(0, 30), rect: el ? el.getBoundingClientRect() : null }; },
    current: () => 'text',
    tools: { text: { ownKey: true, noSelection: true, apply: () => { if (!open) ctx.goStudio('script'); const l = L() || add('action', ''); if (!S.lines.includes(l)) return; cur = l.id; draw(l.id); } },
      duplicate: { ownKey: true, enabled: () => !!L(), apply: () => { const l = L(); if (!l) return; sync(); const n = add(l.type, l.text, l.id); cur = n.id; done(); draw(n.id); } },
      delete: { ownKey: true, enabled: () => !!L() && S.lines.length > 1, apply: () => { const l = L(); if (!l || S.lines.length < 2) return; sync(); const i = at(l.id); S.lines.splice(i, 1); cur = (S.lines[Math.max(0, i - 1)] || S.lines[0]).id; done(); draw(cur); } },
      send: { noSelection: true, apply: () => ctx.library && ctx.library.sendMenu(root.querySelector('.nx-send') || root, 'script', 'script:text') } } });
}
