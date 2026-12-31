// Nexus Studio — Copilot (Workstream B). Ctrl/Cmd+K opens one palette everywhere. Without Claude it is a plain command
// palette over ctx.commands (go to a studio, undo, export, shortcuts…). With Claude it gains an "Ask Copilot" row: one
// streamed call with page tools that act across studios through the studios' own apply functions.

const STUDIOS = [['world', '3D & Games'], ['board', 'Whiteboard'], ['storyboard', 'Storyboard'], ['story', 'Story & World'], ['chars', 'Character Design'], ['script', 'Script'], ['design', 'Design'], ['art', 'Art'], ['sound', 'Sound'], ['video', 'Video'], ['arcade', 'Arcade']];
const IDS = STUDIOS.map(s => s[0]);

export function initCopilot(k) {
  const { ctx, el, ic, V, student, toast, fn, askConfirm, STUDIO_NAMES, layer } = k;
  const bus = ctx.bus || { on() {}, emit() {} };
  const safe = (f, def) => { try { const v = f(); return v == null ? def : v; } catch (e) { return def; } };
  const recent = [];   // ids of rows run this session, newest first
  let pal = null;

  /* ---------- rows ---------- */
  function commandRows() {
    const here = k.studio(), rows = [], seen = new Set();
    const map = ctx.commands instanceof Map ? ctx.commands : null;
    if (map) for (const c of map.values()) {
      if (!c || !c.id || c.id === 'palette' || typeof c.run !== 'function' || !c.label) continue;
      if (c.studio && c.studio !== '*' && c.studio !== here) continue;
      if (c.enabled && !safe(() => c.enabled(), false)) continue;
      seen.add(c.id); rows.push({ id: 'cmd:' + c.id, label: String(c.label).slice(0, 80), hint: c.keys ? String(c.keys).slice(0, 20) : '', group: 'Commands', run: () => ctx.cmd(c.id) });
    }
    // the basics, for builds where the command registry has not landed (or does not list them)
    STUDIOS.forEach(([id, name]) => { if (!seen.has('go:' + id) && !seen.has('studio:' + id) && id !== here && !rows.some(r => r.label.toLowerCase() === ('go to ' + name).toLowerCase())) rows.push({ id: 'go:' + id, label: 'Go to ' + name, group: 'Go to', run: () => ctx.goStudio && ctx.goStudio(id) }); });
    if (!map) {
      const undo = fn('history.undo') || (here === 'world' ? fn('undo') : null), redo = fn('history.redo') || (here === 'world' ? fn('redo') : null);
      if (undo) rows.push({ id: 'cmd:undo', label: 'Undo', hint: 'Ctrl Z', group: 'Commands', run: undo });
      if (redo) rows.push({ id: 'cmd:redo', label: 'Redo', hint: 'Ctrl Shift Z', group: 'Commands', run: redo });
      if (fn('homePage')) rows.push({ id: 'cmd:home', label: 'Go to Home', group: 'Go to', run: () => ctx.homePage() });
      if (fn('shortcuts')) rows.push({ id: 'cmd:keys', label: 'Keyboard shortcuts', hint: '?', group: 'Commands', run: () => ctx.shortcuts() });
    }
    return rows;
  }
  const aiRows = () => k.listFor(k.studio(), { all: true }).filter(f => f.id !== 'copilot').map(f => ({ id: 'ai:' + f.id, label: f.label, hint: f.hint || '', group: f.needs === 'none' ? 'Helpers' : 'AI helpers', ai: f.needs !== 'none', run: () => k.run(f.id, { studio: k.studio() }) }));
  function score(q, text) {   // subsequence match; word starts and runs score higher
    q = q.toLowerCase(); const t = text.toLowerCase(); if (!q) return 1; const at = t.indexOf(q); if (at >= 0) return 100 - at + (at === 0 || t[at - 1] === ' ' ? 20 : 0);
    let i = 0, s = 0, last = -2; for (let j = 0; j < t.length && i < q.length; j++) if (t[j] === q[i]) { s += (j === last + 1 ? 3 : 1) + (j === 0 || t[j - 1] === ' ' ? 2 : 0); last = j; i++; } return i === q.length ? s : 0;
  }
  function rowsFor(q) {
    const all = [...aiRows(), ...commandRows()]; q = q.trim();
    if (!q) { const rec = recent.map(id => all.find(r => r.id === id)).filter(Boolean).slice(0, 4).map(r => ({ ...r, group: 'Recent' })); return [...rec, ...all.filter(r => !rec.some(x => x.id === r.id))].slice(0, 40); }
    const hits = all.map(r => ({ r, s: score(q, r.label) })).filter(x => x.s > 0).sort((a, b) => b.s - a.s).slice(0, 12).map(x => x.r);
    return k.has('sample') ? [{ id: 'ask', label: 'Ask Copilot: ' + q.slice(0, 80), group: 'Copilot', ai: true, ask: q }, ...hits] : hits;
  }

  /* ---------- tools Claude may call (each returns a short string; none deletes) ---------- */
  const S = (type, extra) => ({ type, ...extra }), str = S('string'), num = S('number');
  const shotSchema = S('object', { properties: { shot: str, cam: str, action: str, dialogue: str, dur: num }, required: ['action'] });
  function makeTools(chip) {
    let calls = 0; const done = (res, okText, where) => { if (!res || res.ok === false) return 'Could not do that: ' + ((res && res.note) || 'the studio refused it') + '.'; chip(okText, where); return okText; };
    const T = (name, description, inputSchema, run) => ({ name, description, inputSchema, execute: async input => {
      if (++calls > 4) return 'Tool limit reached (4). Tell the student what you did.';
      try { return String(await run(V.obj(input)) || 'Done.').slice(0, 800); } catch (e) { return 'That did not work.'; } } });
    const list = [
      T('go_to_studio', 'Open one of the studios.', S('object', { properties: { studio: S('string', { enum: [...IDS, 'plan'] }) }, required: ['studio'] }), i => { const id = V.one(i.studio, [...IDS, 'plan'], ''); if (!id || !ctx.goStudio) return 'No such studio.'; ctx.goStudio(id); chip('Opened ' + (STUDIO_NAMES[id] || 'Pre-Production'), id === 'plan' ? '' : id); return 'Opened ' + id + '.'; }),
      T('get_project', 'Read the student\'s project as text. part is optional: one studio id.', S('object', { properties: { part: S('string', { enum: IDS }) } }), i => k.summary(V.one(i.part, IDS, '') || null, 3000)),
    ];
    const safeCmds = safe(() => [...ctx.commands.values()].filter(c => c && c.safe !== false && c.id !== 'palette' && !/delete|remove|clear|new|reset/i.test(c.id + ' ' + c.label)).slice(0, 60), []);
    if (safeCmds.length) list.push(T('run_command', 'Run one studio command by id. Commands: ' + safeCmds.map(c => c.id + ' (' + String(c.label).slice(0, 40) + ')').join(', ').slice(0, 1800), S('object', { properties: { id: str }, required: ['id'] }), i => { const c = safeCmds.find(x => x.id === i.id); if (!c) return 'That command is not available.'; const r = ctx.cmd(c.id); if (r === false) return 'The command could not run right now.'; chip(String(c.label).slice(0, 60)); return 'Ran ' + c.id + '.'; }));
    if (fn('storyboard.addMany') || fn('storyboard.add')) list.push(T('add_storyboard_shots', 'Add shots to the storyboard. shot is one of EWS, WS, MS, CU, ECU, OTS, POV, HI, LO; cam one of pan, tilt, in, out, track, hand, cut or empty; dur 2 to 6 seconds.', S('object', { properties: { shots: S('array', { items: shotSchema, maxItems: 8 }) }, required: ['shots'] }), async i => { const s = k.shotsOf(i.shots); if (!s.length) return 'No usable shots.'; const r = await k.addShots(s); return done(r, `${r.count || s.length} shots added to Storyboard`, 'storyboard'); }));
    if (fn('script.setLines')) list.push(T('write_script', 'Add screenplay lines to the script. type is scene, action, character, paren, dialogue or transition. mode append adds to the end; replace asks the student first.', S('object', { properties: { lines: S('array', { items: S('object', { properties: { type: str, text: str }, required: ['type', 'text'] }), maxItems: 30 }), mode: S('string', { enum: ['append', 'replace'] }) }, required: ['lines'] }), async i => { const l = k.linesOf(i.lines); if (!l.length) return 'No usable lines.'; let mode = 'append'; if (i.mode === 'replace') { if (!(await askConfirm('Copilot wants to replace your whole script with a new draft. Your current script can be brought back with Undo.', { title: 'Replace your script?', ok: 'Replace it', cancel: 'Keep mine' }))) return 'The student said no to replacing the script.'; mode = 'replace'; } const r = await k.callApply('script.setLines', l, { mode }); return done(r, `${r.count || l.length} lines ${mode === 'replace' ? 'written to' : 'added to'} Script`, 'script'); }));
    if (fn('board.addNotes') || fn('board.add')) list.push(T('add_sticky_notes', 'Add up to 12 sticky notes to the whiteboard. Prefer questions that make the student think.', S('object', { properties: { notes: S('array', { items: S('object', { properties: { text: str, color: str }, required: ['text'] }), maxItems: 12 }) }, required: ['notes'] }), async i => { const n = k.notesOfBoard(i.notes); if (!n.length) return 'No usable notes.'; const r = await k.addNotes(n); return done(r, `${r.count || n.length} sticky notes added to Whiteboard`, 'board'); }));
    if (fn('design.applyLayout')) list.push(T('make_design_page', 'Add a new Design page. Positions and sizes are fractions of the page, 0 to 1.2. items: text {t:"text",x,y,w,size,text,font,weight,align,color} and shapes {t:"rect|ellipse|line",x,y,w,h,fill,radius,op}. Four to eight items, shapes first.', S('object', { properties: { bg: str, items: S('array', { items: S('object', {}), maxItems: 8 }) }, required: ['bg', 'items'] }), async i => { const pg = safe(() => ({ w: ctx.design.state.w, h: ctx.design.state.h }), null) || { w: 1080, h: 1350 }; const L = k.layoutOf(i, pg); if (!L) return 'That layout had no usable items.'; const r = await k.callApply('design.applyLayout', { bg: L.bg, items: L.items }, { page: 'new' }); return done(r, 'A new page added to Design', 'design'); }));
    if (fn('sound.applyBeat')) list.push(T('make_beat', 'Put a 16-step beat in an empty pattern. kick, snare, hat, clap are arrays of 16 zeros and ones; leadNotes and bassNotes are [step 0-15, row 0-9, length 1-8].', S('object', { properties: { bpm: num, scale: S('string', { enum: ['pentatonic', 'major', 'minor'] }), lead: str, kick: S('array', { items: num }), snare: S('array', { items: num }), hat: S('array', { items: num }), clap: S('array', { items: num }), leadNotes: S('array', { items: S('array', { items: num }) }), bassNotes: S('array', { items: S('array', { items: num }) }) }, required: ['bpm', 'kick'] }), async i => { const b = k.beatOf(i); if (!b) return 'That beat was empty.'; const r = await k.callApply('sound.applyBeat', b, { pattern: 'new', play: false }); return done(r, 'A starting beat added to Sound', 'sound'); }));
    if (fn('video.addTitles')) list.push(T('add_title_cards', 'Add title cards to the end of the video timeline. seconds 2 to 4, bg a dark hex colour.', S('object', { properties: { cards: S('array', { items: S('object', { properties: { text: str, seconds: num, bg: str }, required: ['text'] }), maxItems: 8 }) }, required: ['cards'] }), async i => { const c = k.cardsOf(i.cards); if (!c.length) return 'No usable cards.'; const r = await k.callApply('video.addTitles', c); return done(r, `${r.count || c.length} title cards added to Video`, 'video'); }));
    if (fn('addAsset') && fn('listAssets')) { const pool = V.arr(safe(() => ctx.listAssets(), []), 600).filter(a => a && typeof a.id === 'string' && !a.id.startsWith('sp_')); list.push(T('place_world_objects', 'Place up to 12 objects in the 3D world. x and z between -14 and 14, y is 0 unless it floats. Asset ids: ' + [...new Set(pool.map(a => a.id))].join(', ').slice(0, 1500), S('object', { properties: { objects: S('array', { items: S('object', { properties: { id: str, x: num, y: num, z: num, name: str }, required: ['id'] }), maxItems: 12 }) }, required: ['objects'] }), i => { let n = 0, player = safe(() => ctx.things().some(o => o.userData.role === 'player'), false); for (const o of V.arr(i.objects, 12)) { const a = V.obj(o), def = pool.find(p => p.id === a.id); if (!def) continue; if (def.role === 'player') { if (player) continue; player = true; } if (safe(() => ctx.addAsset(def.id, { pos: [V.num(a.x, -14, 14, 0), V.num(a.y, 0, 12, 0) + (Number(def.y) || 0), V.num(a.z, -14, 14, 0)], name: V.str(a.name, 28) || V.str(def.name, 28) }), null)) n++; } if (!n) return 'No objects could be placed.'; chip(`${n} objects placed in 3D & Games`, 'world'); return n + ' objects placed.'; })); }
    if (fn('game2d.applyLevel')) { const lg = k.legend(); list.push(T('make_2d_level', 'Add a side-scrolling level. rows: 12 strings of equal length (40 to 120), row 0 is the sky. Legend: "." empty, ' + Object.entries(lg.map).map(([c, id]) => `"${c}" ${lg.name[c] || id}`).join(', ') + '. One player start on the left, one goal on the right, gaps at most 4 wide.', S('object', { properties: { name: str, theme: str, rows: S('array', { items: str, maxItems: 12 }) }, required: ['rows'] }), async i => { const w = V.int(Math.max(0, ...V.arr(i.rows, 12).map(r => String(r || '').length)), 40, 120, 40), d = k.levelOf(i, { width: w }, lg); if (!d) return 'That level had no rows.'; const r = await k.callApply('game2d.applyLevel', d.level, { as: 'new' }); return done(r, `Level "${d.level.name}" added to your 2D game`, 'world'); })); }
    if (ctx.vibe && ctx.vibe.ai && typeof ctx.vibe.ai.describe === 'function') list.push(T('write_vibe', 'Write plain-sentence Vibe code for an idea and add it to the student\'s Vibe program (it is compile-checked).', S('object', { properties: { idea: str }, required: ['idea'] }), async i => { const idea = V.str(i.idea, 300); if (!idea) return 'No idea given.'; const r = await ctx.vibe.ai.describe(idea, { quiet: true }); if (!r || !r.ok) return 'The Vibe code could not be written.'; chip('Vibe code added', 'world'); return 'Vibe code added' + (r.left ? ', with ' + r.left + ' lines to check.' : '.'); }));
    if (fn('startLesson')) list.push(T('start_lesson', 'Start a built-in lesson by id (a number as text, 1 to 14).', S('object', { properties: { id: str }, required: ['id'] }), i => { const id = V.str(i.id, 20); if (!id) return 'No lesson id.'; const r = safe(() => ctx.startLesson(/^\d+$/.test(id) ? +id : id), false); if (r === false) return 'That lesson could not start.'; chip('Lesson started'); return 'Lesson started.'; }));
    return list;
  }

  /* ---------- the palette ---------- */
  function close() { if (!pal) return; const p = pal; pal = null; p.ac && p.ac.abort(); k.stopSpeaking(); p.scrim.remove(); try { p.back && p.back.isConnected && p.back.focus && p.back.focus(); } catch (e) { /* gone */ } }
  function open(preset) {
    if (pal) { pal.input.focus(); return; }
    const back = document.activeElement;
    const input = el('input', { class: 'cp-input ai-input', type: 'text', maxlength: 300, role: 'combobox', 'aria-expanded': 'true', 'aria-controls': 'cp-list', 'aria-autocomplete': 'list', 'aria-label': k.has('sample') ? 'Ask Copilot or search commands' : 'Search commands', placeholder: k.has('sample') ? 'Ask Copilot, or type a command' : 'Type a command', autocomplete: 'off', spellcheck: 'false' });
    const mic = el('button', { type: 'button', class: 'nx-tool ai-mic', 'data-dictate': '.cp-input', 'aria-label': 'Dictate', title: 'Talk instead of typing' }, ic('mic'));
    const list = el('div', { class: 'cp-list', id: 'cp-list', role: 'listbox', 'aria-label': 'Results' });
    const out = el('div', { class: 'cp-out', hidden: true });
    const card = el('div', { class: 'cp-card nx-ai', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Copilot', 'data-hud': '' },
      el('div', { class: 'cp-top' }, ic(k.has('sample') ? 'sparkle' : 'search'), input, mic, el('kbd', { class: 'nx-kbd' }, 'Esc')), out, list,
      el('div', { class: 'cp-foot' }, el('span', null, el('kbd', { class: 'nx-kbd' }, '↑'), el('kbd', { class: 'nx-kbd' }, '↓'), ' move'), el('span', null, el('kbd', { class: 'nx-kbd' }, 'Enter'), ' run'), el('span', { class: 'cp-here' }, STUDIO_NAMES[k.studio()] || '')));
    const scrim = el('div', { class: 'cp-scrim', onpointerdown: e => { if (e.target === scrim) close(); } }, card);
    const p = pal = { scrim, card, input, list, out, back, rows: [], at: 0, ac: null };
    const draw = () => {
      p.rows = rowsFor(input.value); p.at = Math.min(p.at, Math.max(0, p.rows.length - 1)); let group = '';
      list.replaceChildren(...(p.rows.length ? p.rows.flatMap((r, i) => { const head = r.group !== group ? el('div', { class: 'cp-group', role: 'presentation' }, group = r.group) : null;
        return [head, el('div', { class: 'cp-row' + (i === p.at ? ' on' : '') + (r.ai ? ' is-ai' : ''), role: 'option', id: 'cp-r' + i, 'aria-selected': String(i === p.at), onclick: () => runRow(i), onpointermove: () => { if (p.at !== i) { p.at = i; mark(); } } }, r.ai ? ic('sparkle') : ic('go'), el('span', null, r.label), r.hint ? el('small', null, r.hint) : null)]; }) : [el('p', { class: 'cp-none hint' }, 'Nothing matches. Try another word.')]));
      mark();
    };
    const mark = () => { [...list.querySelectorAll('.cp-row')].forEach((n, i) => { n.classList.toggle('on', i === p.at); n.setAttribute('aria-selected', String(i === p.at)); if (i === p.at) { input.setAttribute('aria-activedescendant', n.id); n.scrollIntoView({ block: 'nearest' }); } }); };
    const runRow = i => {
      const r = p.rows[i]; if (!r) return;
      if (r.ask) { ask(r.ask); return; }
      const j = recent.indexOf(r.id); if (j >= 0) recent.splice(j, 1); recent.unshift(r.id); recent.length = Math.min(recent.length, 8);
      close(); try { const x = r.run(); x && x.catch && x.catch(() => {}); } catch (e) { toast('That command could not run.'); }
    };
    input.addEventListener('input', () => { p.at = 0; draw(); });
    card.addEventListener('keydown', e => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); if (p.ac) { p.ac.abort(); return; } close(); return; }
      e.stopPropagation();
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { if (!p.rows.length) return; e.preventDefault(); p.at = (p.at + (e.key === 'ArrowDown' ? 1 : -1) + p.rows.length) % p.rows.length; mark(); }
      else if (e.key === 'Enter' && e.target === input) { e.preventDefault(); if (!p.ac) runRow(p.at); }
      else if (e.key === 'Tab') { const f = [...card.querySelectorAll('input,button:not(:disabled)')].filter(x => x.offsetParent !== null), i = f.indexOf(document.activeElement); if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); } else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); } }
    });

    async function ask(q) {
      if (p.ac) return; if (k.cooling()) { out.hidden = false; out.replaceChildren(el('p', { class: 'ai-err', role: 'alert' }, k.MSG.rate_limited)); return; }
      const ac = p.ac = new AbortController(), chips = el('div', { class: 'cp-chips' }), answer = el('p', { class: 'cp-answer', 'aria-live': 'polite' });
      const think = el('div', { class: 'cp-think' }); list.hidden = true; out.hidden = false; out.replaceChildren(el('p', { class: 'cp-q' }, q), think, chips, answer);
      k.thinking(think, 'Copilot is thinking', () => ac.abort());
      const chip = (label, where) => { const undo = fn('history.undo'); chips.append(el('span', { class: 'nx-chip cp-chip', 'data-tone': 'ai' }, ic('check'), el('span', null, String(label).slice(0, 80)),
        where && ctx.goStudio ? el('button', { type: 'button', onclick: () => { close(); ctx.goStudio(where); } }, 'Open') : null,
        undo && where ? el('button', { type: 'button', onclick: e => { safe(() => { if (k.studio() !== where) ctx.goStudio(where); undo(); }); e.currentTarget.closest('.cp-chip').classList.add('undone'); e.currentTarget.remove(); } }, 'Undo') : null)); };
      const lvl = safe(() => localStorage.getItem('nexus.level'), '') || 'entry';
      try {
        const r = await k.text(`You are Nexus Copilot. Use the tools to act in the studio. Use at most 4 tool calls. Never delete. If the student only asks a question, answer it without tools. After acting, say in one or two sentences what you did and one thing the student could do next. Plain text only.\nSTUDIO: ${k.studio()}\nLEVEL: ${V.one(lvl, ['entry', 'mid', 'adv'], 'entry')}\nPROJECT: ${student(k.summary(null, 3000), 3000)}\nThe student says: ${student(q, 300)}`,
          { feature: 'copilot', modelTier: 'default', cache: false, signal: ac.signal, label: 'Copilot', tools: makeTools(chip), onText: ({ text: t }) => { if (pal === p && typeof t === 'string') answer.textContent = t.slice(0, 1500); } });
        if (pal !== p) return; think.remove(); answer.textContent = V.str(r, 1500) || (chips.childElementCount ? 'Done.' : 'I have no answer for that. Try asking another way.');
        if (k.has('tts')) out.append(el('button', { type: 'button', class: 'nx-tool ai-say', 'data-tts': '.cp-answer', 'aria-label': 'Read aloud', title: 'Read aloud' }, ic('speaker')));
        if (chips.childElementCount) bus.emit('ai-applied', { feature: 'copilot', studio: k.studio(), summary: 'Copilot acted' });
      } catch (e) {
        if (pal !== p) return; think.remove(); const c = e.code || 'other';
        answer.className = c === 'aborted' ? 'cp-answer hint' : 'cp-answer ai-err'; answer.textContent = k.MSG[c] || k.MSG.other;
        if (c === 'not_granted') { close(); toast(k.MSG.not_granted); return; }
      } finally { if (pal === p) { p.ac = null; list.hidden = false; input.select(); draw(); } }
    }
    p.ask = ask;
    layer.append(scrim); if (typeof preset === 'string' && preset) input.value = preset.slice(0, 300); draw(); input.focus();
  }
  let lastToggle = 0;   // the shell's data-cmd listener and ours may both fire for one click: act once
  const toggle = arg => { const now = Date.now(); if (now - lastToggle < 250) return; lastToggle = now; pal ? close() : open(typeof arg === 'string' ? arg : ''); };
  k.openPalette = open; k.closePalette = close; ctx.ai.palette = toggle;

  // Ctrl/Cmd+K anywhere, before any studio's own key handler (inside a rich-text editor it adds a link instead).
  window.addEventListener('keydown', e => {
    if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && (e.key === 'k' || e.key === 'K') && !(e.target && e.target.closest && e.target.closest('.rt-ed'))) { e.preventDefault(); e.stopImmediatePropagation(); toggle(); }
  }, true);
  if (typeof ctx.addCommand === 'function') ctx.addCommand({ id: 'palette', label: 'Copilot and commands', keys: 'Ctrl+K', icon: 'sparkle', run: toggle });
  // The Copilot button works even when the shell's data-cmd listener or the command registry is not there.
  document.addEventListener('click', e => { if (e.target instanceof Element && e.target.closest('[data-cmd="palette"]')) toggle(); });
  bus.on && bus.on('ai-close', close);
  reg();
  function reg() { k.register({ id: 'copilot', studio: '*', label: 'Ask Copilot', needs: 'none', menu: false, run: a => open(a && typeof a.arg === 'string' ? a.arg : '') }); }
}
