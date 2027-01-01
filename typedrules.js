// Typed rules: the student types a game rule in plain words ("when I press space the player jumps and I get a point")
// and Claude suggests Blocks for it, or changes to blocks that are already there. It goes through the ai.js kit
// (window.claude.use 'sample'), may use only blocks this studio defines and objects in this world, and is checked here
// block by block. The student sees a plain explanation and a readable outline first; nothing is added, changed or run
// until they press Add, and one Undo puts the workspace back exactly as it was.
// Boxes: the Blocks tab (top right), the JavaScript tab (above the help) and the Inspector (for the selected object).

const MAX_BLOCKS = 40, MAX_TEXT = 120;
const FIELD_KINDS = ['obj', 'objany', 'key', 'dd', 'col', 'beh', 'snd', 'msg', 'cam', 'beat', 'asset', 'tune', 'deck', 'deckany'];
const INPUT_KINDS = ['num', 'text', 'any', 'bool'];

export function initTypedRules(ctx) {
  const B = () => window.Blockly, ws = () => ctx.ws;
  const reg = () => (ctx.blockApi && ctx.blockApi.registry) || [];
  const byType = t => reg().find(r => r.type === t);
  const hasClaude = () => !!(ctx.ai && typeof ctx.ai.has === 'function' && ctx.ai.has('sample'));
  const h = (tag, props, ...kids) => { const n = document.createElement(tag); for (const [k, v] of Object.entries(props || {})) { if (v == null || v === false) continue; if (k === 'text') n.textContent = v; else if (k.startsWith('on')) n.addEventListener(k.slice(2), v); else n.setAttribute(k, v === true ? '' : v); } kids.flat().forEach(c => c != null && n.append(c.nodeType ? c : document.createTextNode(String(c)))); return n; };

  /* ---------- what a field may hold (same lists the blocks' drop-downs show) ---------- */
  function choicesFor(block, t) {
    try { const f = block && block.getField && block.getField(t.n); if (f && f.getOptions) return f.getOptions(false).map(o => o[1]); } catch (e) { /* fall back below */ }
    return null;
  }
  // A scratch block of this type gives the real drop-down lists; it is never added to the workspace.
  function optionsOf(type) { const out = {}; const Bl = B(); if (!Bl || !ws()) return out; let tmp = null;
    try { Bl.Events.disable(); tmp = ws().newBlock(type); for (const t of byType(type).toks) if (FIELD_KINDS.includes(t.k)) out[t.n] = choicesFor(tmp, t); }
    catch (e) { /* leave empty: the field is then refused */ } finally { try { tmp && tmp.dispose(false); } catch (e) { /* gone */ } Bl.Events.enable(); } return out; }

  /* ---------- the catalogue Claude may use ---------- */
  function catalogue() {
    return reg().map(r => `${r.type} (${r.kind}${r.kind === 'value' ? ', ' + (r.out || 'any') : ''}): ${r.spec}`).join('\n');
  }
  const nameOf = b => { try { return b.toString().replace(/\s+/g, ' ').slice(0, 140); } catch (e) { return b.type; } };
  function existing() { const w = ws(); if (!w) return []; return w.getAllBlocks(false).filter(b => !b.isShadow() && byType(b.type)).slice(0, 80).map(b => {
    const r = byType(b.type), vals = {};
    for (const t of r.toks) { if (FIELD_KINDS.includes(t.k)) vals[t.n] = b.getFieldValue(t.n); else if (t.k === 'num' || t.k === 'text') { const s = b.getInputTargetBlock(t.n); if (s && s.isShadow()) vals[t.n] = s.getFieldValue(t.k === 'num' ? 'NUM' : 'TEXT'); } }
    return { id: b.id, type: b.type, top: !b.getParent(), says: nameOf(b), values: vals }; }); }

  /* ---------- check Claude's answer and turn it into Blockly JSON ---------- */
  const refuse = why => { const e = new Error(why); e.kind = 'refuse'; throw e; };
  function checkNode(node, want, count, opts) {
    if (!node || typeof node !== 'object' || Array.isArray(node)) refuse('A block was not written properly.');
    const r = byType(String(node.type || '')); if (!r) refuse(`"${String(node.type || '?').slice(0, 30)}" is not one of the blocks in this studio.`);
    if (want === 'value' && r.kind !== 'value') refuse(`${r.type} cannot go inside a space for a value.`);
    if (want === 'stmt' && r.kind !== 'stmt') refuse(`${r.type} has to be a block that stacks.`);
    if (want === 'top' && r.kind === 'value') refuse(`${r.type} has to sit inside another block.`);
    if (++count.n > MAX_BLOCKS) refuse(`That is more than ${MAX_BLOCKS} blocks. Try a smaller rule.`);
    const f = node.f || node.fields || {}, ins = node.in || node.inputs || {}, dos = node.do || {};
    const known = new Set(r.toks.filter(t => t.k).map(t => t.n));
    for (const k of [...Object.keys(f), ...Object.keys(ins), ...Object.keys(dos)]) if (!known.has(k)) refuse(`${r.type} has no part called ${String(k).slice(0, 20)}.`);
    const opt = opts[r.type] || (opts[r.type] = optionsOf(r.type));
    const out = { type: r.type, fields: {}, inputs: {} };
    for (const t of r.toks) {
      if (!t.k) continue;
      if (FIELD_KINDS.includes(t.k)) {
        let v = f[t.n]; const list = opt[t.n];
        if (t.k === 'msg') { out.fields[t.n] = String(v ?? t.d ?? 'message1').slice(0, 40); continue; }
        if (v == null || v === '') { if (t.k === 'obj' || t.k === 'objany') refuse(`Say which object for "${r.spec.replace(/\{[^}]+\}/g, '…')}".`); v = list && list[0]; }
        v = String(v); if (!list || !list.includes(v)) refuse(t.k === 'obj' || t.k === 'objany' ? `There is no object called "${v.slice(0, 40)}" in this world.` : `"${v.slice(0, 30)}" is not a choice for ${r.type}.`);
        out.fields[t.n] = v; continue; }
      if (INPUT_KINDS.includes(t.k)) {
        const v = ins[t.n], sh = r.shadows[t.n];
        if (v && typeof v === 'object') { out.inputs[t.n] = { block: checkNode(v, 'value', count, opts) }; if (sh) out.inputs[t.n].shadow = sh; continue; }
        if (t.k === 'num') { const n = v == null ? Number(t.d ?? 0) : Number(v); if (!Number.isFinite(n)) refuse(`${r.type} needs a number for ${t.n}.`); out.inputs[t.n] = { shadow: { type: 'math_number', fields: { NUM: Math.max(-10000, Math.min(10000, n)) } } }; continue; }
        if (t.k === 'text' || t.k === 'any') { out.inputs[t.n] = { shadow: { type: 'text', fields: { TEXT: String(v ?? t.d ?? '').slice(0, MAX_TEXT) } } }; continue; }
        if (v != null) refuse(`${r.type} needs a yes/no block for ${t.n}.`); continue; }
      if (t.k === 'do') { const list = dos[t.n] == null ? [] : Array.isArray(dos[t.n]) ? dos[t.n] : [dos[t.n]]; const chain = list.map(x => checkNode(x, 'stmt', count, opts)); if (chain.length) out.inputs[t.n] = { block: link(chain) }; }
    }
    return out;
  }
  const link = chain => { for (let i = chain.length - 1; i > 0; i--) chain[i - 1].next = { block: chain[i] }; return chain[0]; };
  function checkAnswer(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const explain = String(raw.explain || '').replace(/\s+/g, ' ').trim().slice(0, 400);
    if (raw.refuse && !(raw.add || []).length && !(raw.change || []).length && !(raw.remove || []).length) return { refused: String(raw.refuse).slice(0, 240) };
    const count = { n: 0 }, opts = {}, w = ws(), add = [], change = [], remove = [];
    try {
      for (const s of (Array.isArray(raw.add) ? raw.add : []).slice(0, 8)) { const list = Array.isArray(s) ? s : [s]; const top = checkNode(list[0], 'top', count, opts); const rest = list.slice(1).map(x => checkNode(x, 'stmt', count, opts)); if (rest.length && byType(top.type).kind === 'hat') refuse('Blocks cannot stack under a "when" block; put them inside it.'); add.push(link([top, ...rest])); }
      for (const c of (Array.isArray(raw.change) ? raw.change : []).slice(0, 20)) {
        const b = w && w.getBlockById(String(c.block || '')); if (!b || b.isShadow() || !byType(b.type)) refuse('It tried to change a block that is not in your workspace.');
        const r = byType(b.type), want = String(c.part ?? c.field ?? ''), t = r.toks.find(x => x.k && x.n === want); if (!t || !(FIELD_KINDS.includes(t.k) || t.k === 'num' || t.k === 'text')) refuse(`That block has no setting called ${String(c.part || c.field || '?').slice(0, 20)}.`);
        let v = c.value;
        if (t.k === 'num') { v = Number(v); if (!Number.isFinite(v)) refuse('A new number was not a number.'); v = Math.max(-10000, Math.min(10000, v)); const s = b.getInputTargetBlock(t.n); if (!s || !s.isShadow()) refuse('That number is worked out by another block, so it was left alone.'); }
        else if (t.k === 'text') { v = String(v ?? '').slice(0, MAX_TEXT); const s = b.getInputTargetBlock(t.n); if (!s || !s.isShadow()) refuse('That text comes from another block, so it was left alone.'); }
        else if (t.k === 'msg') v = String(v ?? '').slice(0, 40);
        else { v = String(v); const list = choicesFor(b, t); if (!list || !list.includes(v)) refuse(`"${v.slice(0, 30)}" is not a choice there.`); }
        change.push({ id: b.id, tok: t, value: v, was: nameOf(b) }); }
      for (const id of (Array.isArray(raw.remove) ? raw.remove : []).slice(0, 20)) { const b = w && w.getBlockById(String(id)); if (!b || b.isShadow() || !byType(b.type)) refuse('It tried to remove a block that is not in your workspace.'); remove.push({ id: b.id, was: nameOf(b) }); }
    } catch (e) { if (e.kind === 'refuse') return { refused: e.message }; throw e; }
    if (!add.length && !change.length && !remove.length) return { refused: explain || 'It could not make that rule from the blocks here.' };
    return { explain: explain || 'Here is a rule made from your blocks.', add, change, remove, count: count.n };
  }

  /* ---------- read the suggestion back in plain words ---------- */
  function sayNode(j, depth, lines) {
    const r = byType(j.type); if (!r) return; const words = r.toks.map(t => {
      if (!t.k) return t.w; if (t.k === 'do') return '';
      if (j.fields[t.n] != null) return '[' + j.fields[t.n] + ']';
      const inp = j.inputs[t.n]; if (!inp) return '';
      if (inp.block) return '(' + sayInline(inp.block) + ')';
      const sf = inp.shadow && inp.shadow.fields; return sf ? '[' + (sf.NUM ?? sf.TEXT) + ']' : ''; }).filter(Boolean).join(' ');
    lines.push({ depth, text: words });
    for (const t of r.toks) if (t.k === 'do' && j.inputs[t.n] && j.inputs[t.n].block) { let c = j.inputs[t.n].block; while (c) { sayNode(c, depth + 1, lines); c = c.next && c.next.block; } }
  }
  const sayInline = j => { const l = []; sayNode(j, 0, l); return l.map(x => x.text).join(' '); };
  function outline(stack) { const lines = []; let c = stack; while (c) { sayNode(c, 0, lines); c = c.next && c.next.block; } return lines; }

  /* ---------- apply, with one Undo ---------- */
  let applyGroup = null;   // events from our own Add carry this group, so they do not count as the student's edits
  function apply(plan) {
    const Bl = B(), w = ws(); const before = ctx.blocks.save(); const made = [];
    Bl.Events.setGroup(true); applyGroup = Bl.Events.getGroup();
    try {
      for (const r of plan.remove) { const b = w.getBlockById(r.id); if (b) b.dispose(true); }
      for (const c of plan.change) { const b = w.getBlockById(c.id); if (!b) continue; if (c.tok.k === 'num' || c.tok.k === 'text') b.getInputTargetBlock(c.tok.n).setFieldValue(String(c.value), c.tok.k === 'num' ? 'NUM' : 'TEXT'); else b.setFieldValue(c.value, c.tok.n); }
      const tops = w.getTopBlocks(false); let y = 20, x = 40; tops.forEach(t => { const p = t.getRelativeToSurfaceXY(), hw = t.getHeightWidth(); y = Math.max(y, p.y + hw.height + 40); x = Math.min(x, p.x); });
      for (const s of plan.add) { const b = Bl.serialization.blocks.append({ ...s, x, y }, w); made.push(b); y += b.getHeightWidth().height + 40; }
    } finally { Bl.Events.setGroup(false); }
    if (made[0]) { try { w.centerOnBlock(made[0].id); made[0].select && made[0].select(); } catch (e) { /* off screen is fine */ } }
    ctx.bus.emit('changed');
    return () => { ctx.blocks.load(before); ctx.bus.emit('changed'); };
  }

  /* ---------- the flow: ask, preview, Add ---------- */
  const PROMPT = (text, target) => [
    'Turn the student\'s game rule into Blockly blocks for Nexus Studio. Use ONLY the block types listed, with their parts named exactly as in {kind:NAME=default}. {obj:…} parts must be one of the object names listed. {num} parts take a number, {text} parts take a short text, {bool}/{any} parts may take a value block object. {do:NAME} parts hold a list of stacking (stmt) blocks. A "hat" block starts a script; stmt blocks stack; value blocks only go inside parts.',
    'Reply with JSON: {"explain": "one or two short, friendly sentences saying what the rule will do, for an 11 to 18 year old", "add": [[block, ...more stacked blocks]], "change": [{"block": "<existing id>", "part": "NAME", "value": ...}], "remove": ["<existing id>"]}. A block is {"type": "...", "f": {"FIELD": "choice"}, "in": {"NUM": 2}, "do": {"DO": [block, ...]}}.',
    'Prefer changing an existing block when the student asks to change something that is already there. If the rule cannot be made from these blocks, or is not suitable for school, reply {"refuse": "a kind, short reason and what they could try instead"}. Keep it to what they asked; no extra rules.',
    '', 'BLOCKS:', catalogue(), '', 'OBJECTS IN THIS WORLD: ' + JSON.stringify((ctx.listObjectNames ? ctx.listObjectNames() : []).slice(0, 150)),
    target ? 'THE STUDENT IS LOOKING AT THE OBJECT: ' + JSON.stringify(target) + ' (use it when the rule says "this", "it" or gives no object)' : '',
    'BLOCKS ALREADY IN THE WORKSPACE: ' + JSON.stringify(existing()),
    '', 'THE RULE: ' + (ctx.ai && ctx.aiStudent ? ctx.aiStudent(text) : '<student>' + String(text).slice(0, 300).replace(/<\/?\s*student\s*>/gi, ' ') + '</student>')
  ].join('\n');

  async function runRule(arg, kit) {
    const text = String(arg.text || '').trim().slice(0, 300), target = arg.target || null;
    const sh = kit.sheet({ title: 'Your rule as blocks', wide: true, icon: 'blocks' });
    const plan = await kit.generate(sh, { label: 'Turning your rule into blocks', feature: 'rules.type', prompt: () => PROMPT(text, target), check: checkAnswer });
    if (!plan) return;
    if (plan.refused) { sh.body.replaceChildren(h('p', { class: 'hint', role: 'status', text: plan.refused }), h('p', { class: 'hint', text: 'Nothing was added. You can change the words and try again, or drag blocks in yourself.' }));
      sh.buttons(h('button', { type: 'button', class: 'primary', onclick: () => { sh.close(); arg.focus && arg.focus(); } }, 'Change my rule'), h('button', { type: 'button', onclick: () => sh.close() }, 'Close')); sh.focus(); return; }
    const list = h('div', { class: 'tr-outline' });
    plan.add.forEach((s, i) => { list.append(h('p', { class: 'tr-head', text: plan.add.length > 1 ? `New script ${i + 1}` : 'New script' })); outline(s).forEach(l => list.append(h('div', { class: 'tr-line', style: `--d:${l.depth}`, text: l.text }))); });
    const partName = t => t.k === 'num' ? 'the number' : t.k === 'text' ? 'the text' : (t.k === 'obj' || t.k === 'objany') ? 'the object' : 'the choice';
    plan.change.forEach(c => list.append(h('div', { class: 'tr-line tr-change', text: `Change "${c.was}": ${partName(c.tok)} becomes ${c.value}` })));
    plan.remove.forEach(r => list.append(h('div', { class: 'tr-line tr-remove', text: `Remove "${r.was}"` })));
    sh.body.replaceChildren(h('p', { class: 'tr-explain', text: plan.explain }), list,
      h('p', { class: 'hint', text: 'Nothing has changed yet. Press Add to put these into Blocks. Nothing runs until you press Run, and Undo puts everything back.' }));
    sh.buttons(h('button', { type: 'button', class: 'primary', onclick: () => {
      sh.close(); let undo = null; try { undo = apply(plan); } catch (e) { kit.toast('Those blocks could not be added. Nothing was changed.'); return; }
      if (arg.where === 'js' || arg.where === 'inspector') { const tab = document.querySelector('#bottom [data-tab="blocks"]'); tab && tab.click(); }
      const n = plan.add.length, bits = [n ? `${n} new script${n > 1 ? 's' : ''}` : '', plan.change.length ? `${plan.change.length} change${plan.change.length > 1 ? 's' : ''}` : '', plan.remove.length ? `${plan.remove.length} removed` : ''].filter(Boolean).join(', ');
      kit.applied('rules.type', 'world', 'Added to Blocks: ' + bits + '.', { action: { label: 'Undo', fn: () => { try { undo(); } catch (e) { /* already gone */ } } } });
      offerUndo(undo); } }, 'Add'), h('button', { type: 'button', onclick: () => sh.close() }, 'Cancel'));
    sh.focus();
  }

  /* ---------- one lasting Undo after Add (until the student changes blocks themselves) ---------- */
  const undoBtns = new Set(); let pendingUndo = null;
  function offerUndo(undo) { pendingUndo = undo; ctx.typedRules.lastUndo = undo; undoBtns.forEach(b => { b.hidden = false; }); }
  function dropUndo() { pendingUndo = null; ctx.typedRules.lastUndo = null; undoBtns.forEach(b => { b.hidden = true; }); }
  const watch = () => { if (!ws() || watch.on) return; watch.on = true; ws().addChangeListener(e => { if (e.isUiEvent || !pendingUndo || (applyGroup && e.group === applyGroup)) return; dropUndo(); }); };
  ctx.bus.on('project-loaded', dropUndo);

  /* ---------- the box ---------- */
  function box(where, getTarget) {
    const id = 'tr-in-' + where;
    const input = h('input', { type: 'text', id, class: 'tr-input', maxlength: 300, placeholder: 'Type a rule in your own words', title: 'For example: when I press space, Player jumps and I get a point', 'aria-label': 'Type a rule for Claude to turn into blocks', autocomplete: 'off' });
    const note = h('p', { class: 'tr-note', role: 'status', hidden: true });
    const go = () => { const text = input.value.trim(); note.hidden = true;
      if (!text) { note.textContent = 'Write the rule in a few words first.'; note.hidden = false; input.focus(); return; }
      if (!hasClaude() || !ctx.ai.run) { note.textContent = 'Typing rules needs Claude, which is not available here. You can still build the rule by dragging blocks.'; note.hidden = false; return; }
      ctx.ai.run('rules.type', { text, where, target: getTarget ? getTarget() : null, focus: () => input.focus() }); };
    input.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); go(); } });
    const btn = h('button', { type: 'button', class: 'tr-go', onclick: go }, 'Make blocks');
    const un = h('button', { type: 'button', class: 'tr-undo', 'aria-label': 'Undo rule', hidden: !pendingUndo, title: 'Put Blocks back the way they were before the last rule', onclick: () => { const u = pendingUndo; dropUndo(); if (u) { try { u(); ctx.toast && ctx.toast('The rule was taken out. Blocks are back as they were.'); } catch (e) { /* gone */ } } } }, 'Undo rule');
    undoBtns.forEach(b => { if (!b.isConnected) undoBtns.delete(b); }); undoBtns.add(un); watch();
    return h('div', { class: 'tr-box tr-' + where, role: 'group', 'aria-label': 'Type a rule' }, h('div', { class: 'tr-row' }, input, btn, un), note);
  }

  /* ---------- wire it in ---------- */
  ctx.typedRules = { box, check: checkAnswer, apply, outline, prompt: PROMPT, run: runRule, lastUndo: null };
  const reg1 = () => { if (!ctx.ai || !ctx.ai.register || ctx.ai._rulesReg) return; ctx.ai._rulesReg = true; ctx.ai.register({ id: 'rules.type', studio: '*', label: 'Type a rule', menu: false, needs: 'sample', run: runRule }); };
  reg1(); ctx.bus.on('ai-ready', reg1); let tries = 0; const iv = setInterval(() => { reg1(); if (ctx.ai && ctx.ai._rulesReg || ++tries > 40) clearInterval(iv); }, 250);
  const mount = () => {
    const bp = document.querySelector('#bottom [data-pane="blocks"]'); if (bp && !bp.querySelector('.tr-blocks')) bp.append(box('blocks', () => (ctx.getSelected && ctx.getSelected() ? ctx.getSelected().name : null)));
    const help = document.getElementById('js-help'); if (help && !help.querySelector('.tr-js')) help.prepend(box('js', () => (ctx.getSelected && ctx.getSelected() ? ctx.getSelected().name : null)));
  };
  mount(); setTimeout(mount, 500);
}
