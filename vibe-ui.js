// Vibe tab: editor, live compile, cheat-sheet, and the AI layer (describe → program, expand `vibe "…"` lines,
// fix, explain). Everything Claude writes must pass compileVibe() before it reaches the editor.
import { compileVibe, cheatsheet, LANGUAGE_RULES } from './vibe.js';
import { ASSETS } from './assets.js';
import { h } from './ui.js';
import { icon } from './chrome.js';

export const VIBE_EXAMPLES = {
  'Coin chase': `# Collect every coin, then the goal opens.
when game starts
  set score to 0
  start timer
  say "Grab the coins!" for 2s

when player touches Energy Coin
  add 1 to score
  play sound coin

when all coins collected
  play sound win
  say "Now reach the goal!" for 2s
`,
  'Friendly robot': `# A robot that greets you and dances.
to celebrate
  play sound win
  Zork spins y 360 in 1s
  Zork says "Woohoo!" for 2s

when Zork is clicked
  ask "What shall we do?" with "Dance", "Glow" into pick
  if pick is "Dance"
    start dance on Zork
    do celebrate
  else
    Zork glows 3
    Zork says "Shiny!" for 2s
`,
  'Vibe line (AI)': `# A vibe line is a prompt in your code. Press Expand and Claude writes the lines underneath.
# You can read, edit, or delete them. They are the saved result, so nothing is regenerated behind your back.
when game starts
  vibe "make every coin spin and bob, then say hello"
`,
};

export function initVibe(ctx) {
  const { $, bus } = ctx; const pane = document.querySelector('[data-pane="vibe"]');
  const src = h('textarea', { id: 'vibe-src', spellcheck: 'false', placeholder: '# Write in plain sentences. Indent with 2 spaces.\nwhen game starts\n  say "Hello!" for 2s' });
  const status = h('div', { id: 'vibe-status' });
  const out = h('div', { id: 'vibe-out' });
  const aiBtns = {}; let busy = false, last = { js: '', errors: [] };
  const world = () => ({ names: ctx.listObjectNames(), cams: (ctx.project.cameras || []).map((c, i) => ({ id: c.id || String(i), name: c.name || 'View ' + (i + 1) })), beats: ctx.project.story.beats || [] });
  const compile = () => { try { last = compileVibe(src.value, world()); } catch (e) { last = { js: '', errors: [{ line: 1, msg: 'Compiler problem: ' + e.message }], needsExpand: [] }; } return last; };
  ctx.vibe = { get source() { return src.value; }, set source(v) { src.value = v || ''; refresh(); }, js: () => { const r = compile(); return r.errors.some(e => e.expand) ? r.js : r.js; }, compile };

  function refresh() {
    const r = compile(); out.innerHTML = '';
    if (!src.value.trim()) status.textContent = 'Empty. Write something, pick an example, or describe your idea.';
    else if (!r.errors.length) status.textContent = (r.js.match(/^(?:on\w+|every)\(/gm) || []).length + ' event(s) ready. Press Run.';
    else status.textContent = r.errors.length + ' thing' + (r.errors.length > 1 ? 's' : '') + ' to look at';
    r.errors.forEach(e => out.append(h('div', { class: 'verr' + (e.expand ? ' expand' : ''), onclick: () => jump(e.line) },
      h('b', null, 'line ' + e.line), ' ', e.msg, e.hint ? h('small', null, e.hint) : null)));
    ctx.bus.emit('vibe-status', r);
  }
  function jump(line) { const lines = src.value.split('\n'); let pos = 0; for (let i = 0; i < line - 1; i++) pos += lines[i].length + 1; src.focus(); src.setSelectionRange(pos, pos + (lines[line - 1] || '').length); }
  let t; src.addEventListener('input', () => { clearTimeout(t); t = setTimeout(() => { refresh(); bus.emit('changed'); }, 250); });
  src.addEventListener('keydown', e => {
    if (e.key === 'Tab') { e.preventDefault(); const s = src.selectionStart; src.setRangeText('  ', s, src.selectionEnd, 'end'); }
    else if (e.key === 'Enter') { const s = src.selectionStart; const ls = src.value.lastIndexOf('\n', s - 1) + 1; const cur = src.value.slice(ls, s); let ind = cur.match(/^ */)[0]; if (/^\s*(when |every |to |if |else|repeat |forever|while |for each |vibe )/i.test(cur) && !/^\s*vibe\b.*"\s*$/i.test(cur) || (/^\s*(when |every |to |if |else|repeat |forever|while |for each )/i.test(cur))) ind += '  '; e.preventDefault(); src.setRangeText('\n' + ind, s, src.selectionEnd, 'end'); src.dispatchEvent(new Event('input')); }
  });

  /* ---------- AI ---------- */
  // Every Claude call goes through ctx.ai (ai.js): one place for the capability, safety preamble, errors and cool-down.
  const ai = () => (ctx.ai && ctx.ai.has && ctx.ai.has('sample') ? ctx.ai : null);
  const tag = (t, n = 4000) => '<student>' + String(t || '').replace(/<\/?student>/gi, '').slice(0, n) + '</student>';
  function sceneContext() {
    const w = world(); const lines = ctx.things().map(o => { const d = ASSETS.find(a => a.id === o.userData.assetId); const p = o.position; return `- ${o.name}${d ? ' (' + d.name + ')' : o.userData.imported ? ' (imported model)' : ''} role=${o.userData.role || 'prop'} at (${p.x.toFixed(1)}, ${p.y.toFixed(1)}, ${p.z.toFixed(1)})`; });
    return `WORLD OBJECTS (use these names exactly):\n${lines.join('\n') || '(empty)'}\nSAVED CAMERA VIEWS: ${w.cams.map(c => '"' + c.name + '"').join(', ') || 'none'}\nSTORY BEATS: ${w.beats.map(b => '"' + (b.title || b.id) + '"').join(', ') || 'none'}\nSPAWNABLE ASSETS: ${ASSETS.map(a => a.name).join(', ')}`;
  }
  function sheet() { const g = cheatsheet(); return Object.entries(g).map(([k, v]) => `[${k}]\n` + v.join('\n')).join('\n\n'); }
  const SYS = () => `You write programs in Vibe, a tiny language for 3D classroom stories and games. Reply with ONLY Vibe source — no prose, no markdown fences.\n\n${LANGUAGE_RULES}\n\nSENTENCES YOU MAY USE (examples):\n${sheet()}\n\n${sceneContext()}\n\nOnly use sentences shaped like the examples. If an idea cannot be said with them, choose the closest allowed sentence rather than inventing syntax. Keep it short, readable and kid-friendly.`;
  const clean = s => s.replace(/^```\w*\n?|```$/gm, '').replace(/\r/g, '').replace(/\s+$/, '');
  async function ask(prompt, signal) {
    const a = ai(); if (!a) throw Object.assign(new Error('Claude is not available in this view'), { code: 'not_granted' });
    return clean(await a.text(`${SYS()}\n\n${prompt}`, { signal, modelTier: 'default', cache: false, feature: 'vibe', label: 'Writing Vibe', quiet: true }));
  }
  const errText = errs => errs.map(e => `line ${e.line}: ${e.msg}${e.hint ? ' (' + e.hint + ')' : ''}  ⟵  ${e.text}`).join('\n');
  // ask, compile-check, and give Claude the compiler's complaints to repair — up to 2 rounds.
  async function checked(prompt, accept) {
    let text = await ask(prompt), tries = 0;
    for (;;) {
      const bad = accept(text); if (!bad.length) return { text, repaired: tries };
      if (++tries > 2) return { text, errors: bad, repaired: tries - 1 };
      status.textContent = `Claude is fixing ${bad.length} problem(s) (try ${tries})`;
      text = await ask(`${prompt}\n\nYour previous answer:\n${text}\n\nThe Vibe compiler rejected it:\n${errText(bad)}\n\nReturn the complete corrected answer.`);
    }
  }
  const wrap = async (label, fn) => {
    if (busy) return; busy = true; Object.values(aiBtns).forEach(b => b.disabled = true); status.textContent = label;
    let res = null;
    try { res = await fn(); } catch (e) { const code = e && e.code; res = { ok: false, code }; refresh(); status.textContent = code === 'not_granted' ? 'Claude is not available here. Plain Vibe still works.' : code === 'rate_limited' ? 'Claude is busy. Try again in a minute.' : code === 'aborted' ? 'Stopped.' : 'Claude could not help this time. Try again.'; busy = false; Object.values(aiBtns).forEach(b => b.disabled = false); return res; }
    busy = false; Object.values(aiBtns).forEach(b => b.disabled = false); refresh(); return res;
  };
  const errorsOf = text => compileVibe(text, world()).errors.filter(e => !e.expand);

  async function describe(given, o = {}) {
    let idea = typeof given === 'string' ? given.trim().slice(0, 300) : '';
    if (!idea) { if (!ai()) return { ok: false }; idea = await ctx.ai.ask('Describe it in Vibe', { label: 'What should happen?', placeholder: 'When the player touches the reactor, the lights flicker and an alarm sounds', maxLength: 300, ok: 'Write it' }); idea = typeof idea === 'string' ? idea.trim().slice(0, 300) : ''; }
    if (!idea) return { ok: false };
    return wrap('Claude is writing Vibe', async () => {
      const r = await checked(`Write a Vibe program for this idea:\n${tag(idea, 300)}\n\nExisting program (extend or rewrite as needed; keep working parts):\n${src.value ? tag(src.value) : '(none)'}`, t => errorsOf(t));
      src.value = (src.value.trim() ? src.value.replace(/\s+$/, '') + '\n\n' : '') + `# ${idea.replace(/\n/g, ' ')}\n` + r.text + '\n'; bus.emit('changed');
      if (!o.quiet) ctx.toast(r.errors ? 'Claude wrote it, but ' + r.errors.length + ' line(s) still need a look.' : 'Added to your Vibe program' + (r.repaired ? ' (repaired ' + r.repaired + ' time' + (r.repaired > 1 ? 's' : '') + ')' : '') + '. Read it and change it.');
      return { ok: true, left: r.errors ? r.errors.length : 0 };
    });
  }
  async function expandAll() {
    return wrap('Expanding vibe lines', async () => {
      let guard = 0;
      for (;;) {
        const pending = compile().needsExpand; if (!pending.length || guard++ > 12) break;
        const ln = pending[0].line - 1; let lines = src.value.split('\n'); const line = lines[ln]; const ind = line.match(/^ */)[0]; const req = (line.match(/"([^"]*)"|“([^”]*)”/) || [])[0] || line;
        // the context Claude sees: its enclosing event, so it writes lines that belong there
        const ctxLines = []; for (let i = ln - 1; i >= 0; i--) { const li = lines[i].match(/^ */)[0].length; if (li < ind.length && lines[i].trim()) { ctxLines.unshift(lines[i]); if (li === 0) break; } }
        const inside = ctxLines.length ? `This goes inside:\n${ctxLines.join('\n')}\n(Write ONLY the indented body lines, no event heading, unless the request itself asks for a new event.)` : 'This is at the top level, so write complete events/routines.';
        const accept = text => { const body = text.split('\n').map(l => ind + '  ' + l).join('\n'); const trial = lines.slice(0, ln + 1).concat(body.split('\n'), lines.slice(ln + 1)).join('\n'); const lo = ln + 2, hi = ln + 1 + body.split('\n').length; return compileVibe(trial, world()).errors.filter(e => e.line >= lo && e.line <= hi); };
        status.textContent = `Expanding line ${ln + 1}`;
        const r = await checked(`Expand this request into Vibe lines: ${tag(req, 300)}\n${inside}\nNever write a "vibe" line. Dedent your answer to start at column 0.`, accept);
        const body = r.text.split('\n').filter(l => !/^\s*vibe\b/i.test(l)).map(l => (l.trim() ? ind + '  ' + l : l)); lines.splice(ln + 1, 0, ...body); src.value = lines.join('\n');
        if (r.errors) { status.textContent = 'Expanded, but check the highlighted lines.'; break; }
      }
      bus.emit('changed'); ctx.toast('Vibe lines expanded. The lines under them are yours to edit.'); return { ok: true };
    });
  }
  async function fix() {
    const r0 = compile(); const real = r0.errors.filter(e => !e.expand); if (!real.length) { ctx.toast(r0.errors.length ? 'Press Expand for the vibe lines.' : 'Nothing to fix. It compiles.'); return { ok: true }; }
    return wrap('Claude is fixing your program', async () => {
      const r = await checked(`Fix this Vibe program so it compiles, changing as little as possible. Keep every "vibe" line and the lines under it as they are. Return the whole program.\n\nPROGRAM:\n${tag(src.value)}\n\nCOMPILER ERRORS:\n${errText(real)}`, t => errorsOf(t));
      src.value = r.text + '\n'; bus.emit('changed'); ctx.toast(r.errors ? 'Fixed some, ' + r.errors.length + ' left' : 'Fixed. Read what changed.'); return { ok: true, left: r.errors ? r.errors.length : 0 };
    });
  }
  async function explain() {
    if (!src.value.trim()) return { ok: false };
    return wrap('Claude is reading', async () => {
      const a = ai(); if (!a) throw Object.assign(new Error('Claude is not available'), { code: 'not_granted' });
      const t = (await a.text(`Explain this Vibe program to a student in 4 to 6 short sentences. Say what happens and in what order. Plain text, no markdown.\n\n${tag(src.value)}\n\n${sceneContext()}`, { modelTier: 'quick', cache: true, feature: 'vibe.explain', label: 'Reading your program', quiet: true })).slice(0, 1500);
      const p = h('p', { class: 'vibe-explain', style: 'line-height:1.6;white-space:pre-wrap' }); p.textContent = t;
      ctx.modal ? ctx.modal('What this program does', p) : ctx.toast(t, { ms: 12000 }); return { ok: true };
    });
  }
  ctx.vibe.ai = { describe, expand: expandAll, fix, explain };   // ai.js routes data-ai="vibe.*" clicks and Copilot's write_vibe tool here

  /* ---------- chrome ---------- */
  const mk = (label, title, id, ic) => h('button', { title, class: 'ai', 'data-ai': id }, icon(ic), label);   // hidden unless body.ai-on; ai.js handles the click
  aiBtns.d = mk('Describe', 'Tell Claude what you want; it writes Vibe lines', 'vibe.describe', 'sparkle');
  aiBtns.e = mk('Expand', 'Turn every  vibe "…"  line into real lines underneath it', 'vibe.expand', 'sparkle');
  aiBtns.f = mk('Fix', 'Claude repairs compile errors (and must pass the compiler)', 'vibe.fix', 'wrench');
  aiBtns.x = mk('Explain', 'Claude explains your program in plain words', 'vibe.explain', 'chat');
  const exSel = h('select', { title: 'Load an example', onchange: e => { const v = e.target.value; e.target.value = ''; if (!v) return; const put = () => { src.value = VIBE_EXAMPLES[v]; refresh(); bus.emit('changed'); }; if (!src.value.trim()) return put(); const q = 'Replace your Vibe program with this example?', yes = ctx.confirm ? ctx.confirm(q) : ctx.ai && ctx.ai.confirm ? ctx.ai.confirm(q, { ok: 'Replace it' }) : null; if (yes && yes.then) yes.then(ok => ok && put()); else if (yes === true) put(); else if (yes === null) ctx.toast('Clear your program first to load an example.'); } }, h('option', { value: '' }, 'Examples…'), ...Object.keys(VIBE_EXAMPLES).map(k => h('option', { value: k }, k)));
  const bar = h('div', { id: 'vibe-bar' }, aiBtns.d, aiBtns.e, aiBtns.f, aiBtns.x, exSel, status);
  const g = cheatsheet(); const side = h('div', { id: 'vibe-help' }, h('b', null, 'Vibe'), h('div', { class: 'hint' }, 'Plain sentences. Indent 2 spaces to put lines inside an event. Click a line to copy it into your program.'),
    ...Object.entries(g).flatMap(([k, v]) => [h('h5', null, k), ...v.map(x => h('code', { class: 'vline', title: 'Insert', onclick: () => { const line = x.split(/\s{3,}/)[0]; const s = src.value; src.setRangeText((s && !s.endsWith('\n') ? '\n' : '') + line + '\n', s.length, s.length, 'end'); refresh(); bus.emit('changed'); } }, x))]));
  pane.append(h('div', { id: 'vibe-wrap' }, h('div', { id: 'vibe-main' }, bar, src, out), side));

  bus.on('project-loaded', () => refresh()); bus.on('frame-names', refresh);
  ['select', 'changed'].forEach(ev => bus.on(ev, () => { clearTimeout(t); t = setTimeout(refresh, 400); }));
  refresh();
}
