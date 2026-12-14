// Nexus Studio — Script, part of the Pre-Production Workspace. Write a screenplay the way the pros format it: scene headings,
// action, character, parenthetical, dialogue and transitions. Tab changes what a line is, Enter starts the next one.
// A script becomes a storyboard (one panel per scene) and can be saved as text or printed.
import { h } from './ui.js';
const uid = () => Math.random().toString(36).slice(2, 10);
const TYPES = [['scene', 'Scene heading', 'INT. CLASSROOM – DAY'], ['action', 'Action', 'What we see and hear.'], ['character', 'Character', 'NAME'], ['paren', 'Parenthetical', '(quietly)'], ['dialogue', 'Dialogue', 'What they say.'], ['transition', 'Transition', 'CUT TO:']];
const CYCLE = ['action', 'character', 'paren', 'dialogue', 'transition', 'scene'];
const NEXT = { scene: 'action', action: 'action', character: 'dialogue', paren: 'dialogue', dialogue: 'character', transition: 'scene' };
const UP = { scene: 1, character: 1, transition: 1 };
const name = t => (TYPES.find(x => x[0] === t) || TYPES[1])[1];

export function initScript(ctx) {
  const { bus } = ctx;
  const root = h('div', { id: 'script', class: 'studio', hidden: true, role: 'dialog', 'aria-label': 'Script' }); document.body.append(root);
  const top = h('div', { class: 'st-top' }), body = h('div', { class: 'sc-body' }); root.append(top, body);
  const nav = h('aside', { class: 'sc-nav', 'aria-label': 'Scenes' }), page = h('div', { class: 'sc-page', role: 'list', 'aria-label': 'Script' }), stats = h('span', { class: 'sb-total' });
  const typeSel = h('select', { 'aria-label': 'What this line is', title: 'What this line is (Tab changes it)', onchange: e => { const l = L(); if (l) { l.type = e.target.value; save(); draw(l.id); } } }, TYPES.map(([k, n]) => h('option', { value: k }, n)));
  let S, open = false, cur = null;
  const save = () => { ctx.project.script = S; bus.emit('changed'); };
  const load = () => { const s = ctx.project.script; S = s && Array.isArray(s.lines) ? s : { lines: [] }; ctx.project.script = S; if (!S.lines.some(l => l.id === cur)) cur = S.lines[0] ? S.lines[0].id : null; };
  bus.on('project-loaded', () => { if (open) { load(); draw(); } });
  bus.on('shared-part', p => { if (p === 'script' && open) { load(); draw(); } });
  const L = () => S.lines.find(l => l.id === cur), at = id => S.lines.findIndex(l => l.id === id);
  const btn = (text, fn, title, cls) => h('button', { class: cls || '', title: title || null, onclick: fn }, text);
  function add(type, text, after) { const l = { id: uid(), type, text: text || '' }; const i = after == null ? S.lines.length : at(after) + 1; S.lines.splice(i, 0, l); return l; }
  const fit = el => { el.style.height = 'auto'; el.style.height = el.scrollHeight + 'px'; };
  const focus = (id, end = true) => { const el = page.querySelector('[data-id="' + id + '"]'); if (!el) return; el.focus(); const n = end ? el.value.length : 0; el.setSelectionRange(n, n); };

  /* ---------- writing ---------- */
  function setType(l, t) { l.type = t; save(); const el = page.querySelector('[data-id="' + l.id + '"]'); if (el) { el.className = 'sc-line sc-' + t; el.placeholder = (TYPES.find(x => x[0] === t) || [])[2] || ''; el.setAttribute('aria-label', name(t)); fit(el); } typeSel.value = t; scenes(); }
  function key(e, l) {
    const el = e.target, i = at(l.id);
    if (e.key === 'Tab') { e.preventDefault(); const k = CYCLE.indexOf(l.type), d = e.shiftKey ? -1 : 1; setType(l, CYCLE[(k + d + CYCLE.length) % CYCLE.length]); return; }
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault();
      const tail = el.value.slice(el.selectionEnd); l.text = el.value.slice(0, el.selectionStart); el.value = l.text;
      const t = !l.text.trim() && l.type !== 'action' && !tail ? 'action' : NEXT[l.type]; if (!l.text.trim() && !tail) { setType(l, t); return; }
      const n = add(t, tail, l.id); cur = n.id; save(); draw(n.id, false); return; }
    if (e.key === 'Backspace' && el.selectionStart === 0 && el.selectionEnd === 0 && i > 0) { e.preventDefault();
      const p = S.lines[i - 1], keepAt = p.text.length; p.text += l.text; S.lines.splice(i, 1); cur = p.id; save(); draw(p.id); const pe = page.querySelector('[data-id="' + p.id + '"]'); if (pe) pe.setSelectionRange(keepAt, keepAt); return; }
    if (e.key === 'ArrowUp' && el.selectionStart === 0 && i > 0) { e.preventDefault(); focus(S.lines[i - 1].id); }
    if (e.key === 'ArrowDown' && el.selectionEnd === el.value.length && i < S.lines.length - 1) { e.preventDefault(); focus(S.lines[i + 1].id, false); }
  }
  function input(e, l) { l.text = e.target.value; if (l.type === 'action' && /^(int|ext|int\/ext|i\/e)[.\s]/i.test(l.text)) setType(l, 'scene'); fit(e.target); save(); sum(); if (l.type === 'scene') scenes(); }
  const line = l => { const el = h('textarea', { class: 'sc-line sc-' + l.type, rows: 1, 'data-id': l.id, spellcheck: 'true', 'aria-label': name(l.type), placeholder: (TYPES.find(x => x[0] === l.type) || [])[2] || '', value: l.text,
    onfocus: () => { cur = l.id; typeSel.value = l.type; scenes(); }, onkeydown: e => key(e, l), oninput: e => input(e, l) }); return el; };

  /* ---------- scene list and numbers ---------- */
  const sceneLines = () => S.lines.filter(l => l.type === 'scene');
  function sum() { const n = S.lines.reduce((a, l) => a + Math.max(1, Math.ceil((l.text || '').length / (l.type === 'dialogue' ? 35 : 60))) + (l.type === 'scene' || l.type === 'character' || l.type === 'action' ? 1 : 0), 0), pages = n / 55;
    stats.textContent = sceneLines().length + (sceneLines().length === 1 ? ' scene · ' : ' scenes · ') + 'about ' + (pages < 1 ? Math.max(1, Math.round(pages * 60)) + ' s' : pages.toFixed(1) + ' min') + ' on screen'; }
  function scenes() { const list = sceneLines(), ci = at(cur); let on = null; list.forEach(s => { if (at(s.id) <= ci) on = s.id; });
    nav.replaceChildren(h('h4', null, 'Scenes'), list.length ? h('ol', null, list.map((s, i) => h('li', null, h('button', { class: s.id === on ? 'on' : '', onclick: () => focus(s.id) }, h('b', null, String(i + 1)), h('span', null, (s.text || 'Untitled scene').toUpperCase())))))
      : h('p', { class: 'hint' }, 'Start a line with INT. or EXT., or press Tab until it says Scene heading. Each scene shows up here.'),
      h('div', { class: 'sc-keys' }, h('h4', null, 'Keys'), h('p', null, h('kbd', null, 'Tab'), ' change what a line is'), h('p', null, h('kbd', null, 'Enter'), ' next line, in the usual order'), h('p', null, h('kbd', null, 'Shift'), '+', h('kbd', null, 'Enter'), ' new line in the same block'))); }

  /* ---------- helpers that fill the script ---------- */
  function fromChapters() {
    const ch = ((ctx.project.lore && ctx.project.lore.entries) || []).filter(e => e.type === 'chapter');
    if (!ch.length) return ctx.toast('There are no chapters yet. Write some in Story & World, then come back.');
    ch.slice(0, 40).forEach(e => { const s = add('scene', String(e.name || 'Scene').toUpperCase()); if (e.fields && e.fields.goal) add('action', e.fields.goal, s.id); });
    save(); draw(); ctx.toast(Math.min(40, ch.length) + (ch.length === 1 ? ' chapter is now a scene.' : ' chapters are now scenes.') + ' Write what happens in each.');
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
  function saveText() { if (!S.lines.length) return ctx.toast('Write something first.'); const a = h('a', { href: URL.createObjectURL(new Blob([asText()], { type: 'text/plain' })), download: proj().replace(/[^\w -]+/g, '').trim().replace(/\s+/g, '-').toLowerCase() + '-script.txt' }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }
  function print() {
    if (!S.lines.length) return ctx.toast('Write something first.'); const esc = s => String(s).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
    const html = '<!doctype html><title>' + esc(proj()) + '</title><style>@page{margin:1in 1in 1in 1.5in}body{font:12pt/1.15 "Courier Prime","Courier New",Courier,monospace;color:#000;max-width:6in}h1{font:inherit;text-align:center;text-transform:uppercase;margin:0 0 3em}p{margin:0;white-space:pre-wrap}.scene,.character,.transition{text-transform:uppercase}.scene{margin-top:1.5em;font-weight:700}.action{margin-top:1em}.character{margin:1em 0 0 2.2in}.paren{margin-left:1.6in}.dialogue{margin:0 1.5in 0 1in}.transition{text-align:right;margin-top:1em}</style><h1>' + esc(proj()) + '</h1>'
      + S.lines.map(l => '<p class="' + l.type + '">' + esc(l.type === 'paren' && l.text && !l.text.startsWith('(') ? '(' + l.text + ')' : l.text) + '</p>').join('');
    const f = h('iframe', { title: 'Print', style: 'position:fixed;width:0;height:0;border:0;opacity:0' }); document.body.append(f); const d = f.contentDocument; d.open(); d.write(html); d.close();
    setTimeout(() => { try { f.contentWindow.focus(); f.contentWindow.print(); } catch (e) { ctx.toast('This browser will not print from here. Use Save as text instead.', { err: true }); } setTimeout(() => f.remove(), 2000); }, 200);
  }
  function starter() { const s = add('scene', 'INT. SCHOOL MEDIA LAB – DAY'); add('action', 'Rows of screens glow. MAYA (14) leans close to a monitor, headphones on.', s.id);
    const c = add('character', 'MAYA', S.lines[S.lines.length - 1].id); add('paren', '(to herself)', c.id); add('dialogue', 'One more take. Then it’s perfect.', S.lines[S.lines.length - 1].id); add('transition', 'CUT TO:', S.lines[S.lines.length - 1].id); cur = S.lines[1].id; save(); draw(cur); }

  /* ---------- chrome ---------- */
  function bar() { sum(); top.replaceChildren(ctx.pageTabs('script'), h('span', { class: 'st-spacer' }), typeSel, btn('Make a storyboard', toStoryboard, 'One storyboard panel for each scene, with its action and first line of dialogue', 'primary')); }
  function draw(focusId, end = true) {
    if (!open) return; bar();
    if (!S.lines.length) { body.replaceChildren(h('div', { class: 'sd-card sb-empty' }, h('h2', null, 'Script'), h('p', null, 'Write your film, video or cutscene as a script. Scene headings say where and when, action says what we see, and each character’s lines sit under their name. Press Tab to change what a line is and Enter to move on. When it reads well, turn each scene into a storyboard panel.'),
      h('div', { class: 'btns' }, btn('Start writing', () => { const l = add('scene', ''); cur = l.id; save(); draw(l.id); }, null, 'primary'), btn('From my chapters', fromChapters, 'One scene for each chapter in Story & World'), btn('Show me an example', starter)))); return; }
    if (!page.isConnected) body.replaceChildren(nav, h('div', { class: 'sc-scroll' }, h('div', { class: 'sc-gridbar' }, btn('Add a scene', () => { const l = add('scene', ''); cur = l.id; save(); draw(l.id); }, 'Add a scene heading at the end'), btn('From my chapters', fromChapters, 'One scene for each chapter in Story & World'), h('span', { class: 'st-spacer' }), stats,
      btn('Save as text', saveText, 'Download the script as a text file'), btn('Print', print, 'Print in screenplay format, or save it as a PDF')), page));
    page.replaceChildren(...S.lines.map(l => h('div', { class: 'sc-row', role: 'listitem' }, line(l))));
    requestAnimationFrame(() => { page.querySelectorAll('.sc-line').forEach(fit); if (focusId) focus(focusId, end); });
    const l = L(); if (l) typeSel.value = l.type; scenes();
  }
  ctx.openScript = () => { if (ctx.playing) ctx.stopPlay(); open = true; root.hidden = false; load(); draw(); };
  ctx.closeScript = () => { open = false; root.hidden = true; };
  ctx.script = { get lines() { return S ? S.lines : []; }, text: () => (S ? asText() : ''), toStoryboard };
}
