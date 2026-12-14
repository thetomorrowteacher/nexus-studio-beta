// Nexus Studio — the AI features (Workstream B). Each one: asks the student, calls Claude once through the kit from
// ai.js, checks every field of the answer, shows a preview, and only then hands plain checked data to the studio's own
// apply function (owned by Workstream C). When that function is not in this build the feature says so and stops.
// Nothing here touches a studio's state, and nothing from Claude is ever used as markup.

const SHOT = ['EWS', 'WS', 'MS', 'CU', 'ECU', 'OTS', 'POV', 'HI', 'LO'], CAM = ['', 'pan', 'tilt', 'in', 'out', 'track', 'hand', 'cut'];
const LINE = ['scene', 'action', 'character', 'paren', 'dialogue', 'transition'];
const FONTS = ['display', 'clean', 'serif', 'mono'];
const PATHWAYS = [['GD', 'Game Designer'], ['CC', 'Content Creator'], ['3D', '3D Modeler'], ['DA', 'Digital Artist'], ['SD', 'Sound Designer'], ['CS', 'CS / AI Specialist']];
const PATH_OF = { video: 'CC', script: 'CC', storyboard: 'CC', story: 'CC', board: 'CC', art: 'DA', design: 'DA', chars: 'DA', sound: 'SD', world: 'GD', arcade: 'GD' };
const PW_TOKEN = { GD: '--pw-gd', CC: '--pw-cc', '3D': '--pw-3d', DA: '--pw-da', SD: '--pw-sd', CS: '--pw-cs' };
const LEVELS = [['entry', 'Entry'], ['mid', 'Mid'], ['adv', 'Advanced']];
const STUDIOS = ['world', 'board', 'storyboard', 'story', 'chars', 'script', 'design', 'art', 'sound', 'video', 'arcade'];
const STORY_TYPES = { char: ['role', 'want', 'fear', 'look', 'voice'], place: ['kind', 'feel', 'who', 'secret'], item: ['does', 'owner', 'cost'], group: ['goal', 'leader', 'rival'], event: ['when', 'where', 'result'], lore: ['rule', 'why'], chapter: ['goal', 'pov', 'status'] };
const ARCHES = ['The Hero', 'The Mentor', 'The Trickster', 'The Rebel', 'The Caregiver', 'The Explorer', 'The Creator', 'The Ruler', 'The Innocent', 'The Shadow'];
const NOTE_COLORS = ['#ffe14d', '#ff8ac8', '#7de9ff', '#a3e635', '#ffb86b', '#c4b5fd'];
// 2D level grid: one character per tile id. Ids not in a studio's palette are dropped from the legend.
const LEGEND = { '#': 'sp_grass', B: 'sp_brick', '-': 'oneway', '^': 'sp_spike', o: 'sp_coin', K: 'key', D: 'door', C: 'checkpoint', E: 'walker', F: 'flyer', P: 'sp_hero', G: 'sp_flag' };
const KIND = { sp_grass: 'solid', sp_brick: 'solid', oneway: 'solid', sp_cloudstep: 'solid', sp_spike: 'hazard', sp_coin: 'pickup', key: 'pickup', door: 'solid', checkpoint: 'goal', walker: 'enemy', flyer: 'enemy', sp_hero: 'player', sp_flag: 'goal' };
const SPARE = 'abcdefghijklmnpqrstuvwxyzAHIJLMNOQRSTUVWXYZ0123456789';
const THEMES = ['grass', 'cave', 'ice', 'city', 'space', 'castle'];

export function initFeatures(k) {
  const { ctx, el, ic, V, student, mkErr, json, text, sheet, side, form, generate, thinking, toast, askConfirm, fn, needs, applied, register, store, studio, STUDIO_NAMES, VOICES } = k;
  const bus = ctx.bus || { emit() {}, on() {} };
  const tok = (name, def) => { try { return getComputedStyle(document.body).getPropertyValue(name).trim() || def; } catch (e) { return def; } };
  const safe = (f, def) => { try { const v = f(); return v == null ? def : v; } catch (e) { return def; } };
  const level = () => { let l = 'entry'; try { l = localStorage.getItem('nexus.level') || 'entry'; } catch (e) { /* private mode */ } return LEVELS.some(x => x[0] === l) ? l : 'entry'; };
  const goTo = id => { if (STUDIOS.includes(id) && ctx.goStudio) { try { ctx.goStudio(id); } catch (e) { /* studio not ready */ } } };

  // The project as text. C provides ctx.summary; until then, read only what studios already publish.
  function summary(part, max = 4000) {
    const c = fn('summary'); if (c) { const s = safe(() => String(c(part) || ''), ''); if (s) return s.slice(0, max); }
    const out = [], add = (h, t) => { t = String(t || '').trim(); if (t) out.push(h + ':\n' + t); };
    add('Project', safe(() => ctx.$('proj-name').value, ''));
    if (!part || part === 'world') add('3D and games world objects', safe(() => ctx.listObjectNames().slice(0, 40).join(', '), ''));
    if (!part || part === 'world') add('2D game', safe(() => ctx.game2d.summary(), ''));
    if (!part || part === 'script') add('Script', safe(() => ctx.script.text().slice(0, 1500), ''));
    if (!part || part === 'storyboard') add('Storyboard shots', safe(() => ctx.storyboard.panels.slice(0, 20).map((p, i) => `${i + 1}. ${p.shot || ''} ${p.action || '(no note)'}`).join('\n'), ''));
    if (!part || part === 'story') add('Story and world', safe(() => ctx.storyStudio.text().slice(0, 1200), ''));
    if (!part || part === 'chars') add('Characters', safe(() => ctx.characters.list.slice(0, 12).map(c => c.name + (c.fields && c.fields.role ? ' (' + c.fields.role + ')' : '')).join(', '), ''));
    if (!part || part === 'sound') add('Song', safe(() => ctx.sound.summary(), ''));
    if (!part || part === 'video') add('Video timeline', safe(() => ctx.video.summary(), ''));
    return (out.join('\n\n') || 'The project is empty so far.').slice(0, max);
  }
  k.summary = summary;

  // Call one of C's apply functions. Returns { ok, count, note, fixed } and never throws.
  async function callApply(path, ...args) {
    const f = fn(path); if (!f) return { ok: false, note: k.MSG.needs_newer };
    try { const r = await f(...args); if (r && typeof r === 'object') return { ok: r.ok !== false, count: V.int(r.count, 0, 9999, 0), note: V.str(r.note, 200), fixed: V.arr(r.fixed, 12).map(x => V.str(x, 120)).filter(Boolean) }; return { ok: r !== false, count: 0, note: '', fixed: [] }; }
    catch (e) { return { ok: false, note: 'The studio could not add that.' }; }
  }

  /* ---------- the shared shape of a feature: ask → think → preview → apply ---------- */
  async function flow(o, arg = {}) {
    if (o.need && !needs(...o.need)) return;
    if (o.ready) { const why = o.ready(arg); if (why) { toast(why); return; } }
    const sh = sheet({ title: o.title, wide: !!o.wide });
    let vals = o.preset ? o.preset(arg) : null;
    if (!vals) { vals = o.fields ? await form(sh, { hint: o.hint, fields: typeof o.fields === 'function' ? o.fields(arg) : o.fields, ok: o.ok || 'Make a draft', need: o.needText }) : {}; if (!vals) { sh.close(); return; } }
    for (;;) {
      const data = await generate(sh, { label: o.label || 'Thinking', feature: o.id, modelTier: o.tier || 'default', prompt: () => o.prompt(vals, arg), check: raw => o.check(raw, vals, arg) });
      if (!data) { sh.close(); return; }
      const state = {}, note = el('p', { class: 'ai-err', role: 'alert', hidden: true });
      sh.body.replaceChildren(el('div', { class: 'ai-result' }, o.preview(data, state, vals), el('p', { class: 'hint ai-draft-note' }, o.note || 'This is a draft to change. Keep what fits and make the rest yours.')), note);
      const what = await new Promise(res => {
        sh.onclose = () => res(null);
        sh.buttons(o.apply ? el('button', { type: 'button', class: 'primary', onclick: () => res('apply') }, typeof o.applyLabel === 'function' ? o.applyLabel(state) : o.applyLabel || 'Add it') : null,
          o.again === false ? null : el('button', { type: 'button', onclick: () => res('again') }, ic('again'), 'Another'), el('button', { type: 'button', onclick: () => sh.close() }, o.apply ? 'Cancel' : 'Close'));
        sh.focus();
      });
      if (!what) return; if (what === 'again') continue;
      let done; try { done = await o.apply(data, state, vals, arg); } catch (e) { done = { error: 'The studio could not add that.' }; }
      if (done && done.error) {   // stay on the preview so nothing is lost
        note.textContent = done.error; note.hidden = false;
        const next = await new Promise(res => { sh.onclose = () => res(null); sh.buttons(el('button', { type: 'button', onclick: () => sh.close() }, 'Close')); });
        if (!next) return;
      }
      sh.onclose = null; sh.close();
      if (done && done.summary) applied(o.id, done.where || studio(), done.summary, done);
      return;
    }
  }
  const reg = (id, st, label, runFn, extra) => register({ id, studio: st, label, run: runFn, ...extra });
  const pickList = (items, state, draw) => {   // radio cards: state.pick is the chosen index
    state.pick = 0;
    const cards = items.map((it, i) => el('button', { type: 'button', class: 'ai-opt nx-card' + (i === 0 ? ' on' : ''), role: 'radio', 'aria-checked': String(i === 0), onclick: () => { state.pick = i; cards.forEach((c, j) => { c.classList.toggle('on', j === i); c.setAttribute('aria-checked', String(j === i)); }); } }, draw(it, i)));
    return el('div', { class: 'ai-opts', role: 'radiogroup', 'aria-label': 'Options' }, cards);
  };

  /* ---------- checks shared by features and Copilot tools ---------- */
  const shotOf = a => { a = V.obj(a); const action = V.str(a.action, 300); if (!action) return null; return { shot: V.one(String(a.shot || '').toUpperCase(), SHOT, ''), cam: V.one(String(a.cam || '').toLowerCase(), CAM, ''), action, dialogue: V.str(a.dialogue, 200), dur: V.int(a.dur, 2, 6, 3) }; };
  const shotsOf = (v, max = 8) => V.arr(v, 100).map(shotOf).filter(Boolean).slice(0, max);
  const linesOf = (v, max = 30) => V.arr(v, 300).map(l => { l = V.obj(l); const t = V.str(l.text, 300); return t ? { type: V.one(l.type, LINE, 'action'), text: t } : null; }).filter(Boolean).slice(0, max);
  const notesOfBoard = v => V.arr(v, 100).map((n, i) => { const t = V.str(typeof n === 'string' ? n : V.obj(n).text, 120); return t ? { text: t, color: V.hex(V.obj(n).color, NOTE_COLORS[i % NOTE_COLORS.length]) } : null; }).filter(Boolean).slice(0, 12);
  const cardsOf = v => V.arr(v, 100).map(c => { c = V.obj(c); const t = V.str(c.text, 80); return t ? { text: t, seconds: V.num(c.seconds, 1.5, 6, 3), bg: V.hex(c.bg, '#151a2c') } : null; }).filter(Boolean).slice(0, 8);
  const bits = a => Array.from({ length: 16 }, (_, i) => (Array.isArray(a) && a[i] && a[i] !== '0' ? 1 : 0));
  const notesOf = (a, max) => V.arr(a, 200).filter(Array.isArray).map(n => [V.int(n[0], 0, 15, 0), V.int(n[1], 0, 9, 0), V.int(n[2], 1, 8, 1)]).slice(0, max);
  function beatOf(d) {
    d = V.obj(d);
    const b = { bpm: V.int(d.bpm, 60, 160, 100), scale: V.one(d.scale, ['pentatonic', 'major', 'minor'], 'pentatonic'), lead: V.one(d.lead, ['pluck', 'keys', 'bell', 'buzz', 'pad', 'bit'], 'pluck'),
      kick: bits(d.kick), snare: bits(d.snare), hat: bits(d.hat), clap: bits(d.clap), leadNotes: notesOf(d.leadNotes, 16), bassNotes: notesOf(d.bassNotes, 8), why: V.str(d.why, 160) };
    return [...b.kick, ...b.snare, ...b.hat, ...b.clap].some(Boolean) || b.leadNotes.length ? b : null;
  }
  const lum = hex => { const n = parseInt(hex.slice(1), 16), f = c => { c /= 255; return c <= .03928 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4; }; return .2126 * f(n >> 16 & 255) + .7152 * f(n >> 8 & 255) + .0722 * f(n & 255); };
  const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
  function layoutOf(o, page) {
    o = V.obj(o); const bg = V.hex(o.bg, '#101322'), items = [], ratio = page.w / page.h;
    for (const it of V.arr(o.items, 60)) {
      const a = V.obj(it);
      if (a.t === 'text') { const t = V.str(a.text, 160); if (!t) continue; items.push({ t: 'text', x: V.num(a.x, 0, 1.2, .08), y: V.num(a.y, 0, 1.2, .1), w: V.num(a.w, .05, 1.2, .84), size: V.num(a.size, .015, .3, .06), text: t, font: V.one(a.font, FONTS, 'display'), weight: Math.round(V.num(a.weight, 100, 900, 700) / 100) * 100, align: V.one(a.align, ['left', 'center', 'right'], 'left'), color: V.hex(a.color, '#ffffff') }); }
      else if (a.t === 'rect' || a.t === 'ellipse' || a.t === 'line') items.push({ t: a.t, x: V.num(a.x, 0, 1.2, 0), y: V.num(a.y, 0, 1.2, 0), w: V.num(a.w, .004, 1.2, .3), h: V.num(a.h, .002, 1.2, a.t === 'line' ? .006 : .3), fill: V.hex(a.fill, '#5b93ff'), radius: V.num(a.radius, 0, 99, 0), op: V.num(a.op, .05, 1, 1) });
      if (items.length >= 8) break;
    }
    if (!items.some(i => i.t === 'text') || items.length < 2) return null;
    items.forEach((it, i) => {   // text must be readable on what is behind it; if not, it flips to black or white
      if (it.t !== 'text') return; const cx = it.x + it.w / 2, cy = it.y + it.size * ratio * .6; let behind = bg;
      for (let j = 0; j < i; j++) { const s = items[j]; if (s.t !== 'text' && s.t !== 'line' && s.op >= .6 && cx >= s.x && cx <= s.x + s.w && cy >= s.y && cy <= s.y + s.h) behind = s.fill; }
      if (contrast(it.color, behind) < 4.5) it.color = contrast('#000000', behind) >= contrast('#ffffff', behind) ? '#000000' : '#ffffff';
    });
    return { name: V.str(o.name, 40) || 'Layout', bg, items };
  }
  const FAMILY = { display: '"Geist", system-ui, sans-serif', clean: 'system-ui, sans-serif', serif: 'Georgia, serif', mono: '"Geist Mono", ui-monospace, monospace' };
  function thumb(layout, page, w = 180) {
    const viaStudio = fn('design.preview'); if (viaStudio) { const c = safe(() => viaStudio(layout, w), null); if (c && c.nodeType === 1) { c.classList.add('ai-thumb'); return c; } }
    const c = el('canvas', { class: 'ai-thumb', width: w, height: Math.round(w * page.h / page.w), role: 'img', 'aria-label': 'Layout preview: ' + layout.name }), x = c.getContext('2d'), H = c.height;
    x.fillStyle = layout.bg; x.fillRect(0, 0, w, H);
    for (const it of layout.items) {
      if (it.t === 'text') {
        const px = Math.max(5, it.size * w); x.font = `${it.weight} ${px}px ${FAMILY[it.font]}`; x.fillStyle = it.color; x.textAlign = it.align; x.textBaseline = 'top'; x.globalAlpha = 1;
        const maxW = it.w * w, words = it.text.split(/\s+/), rows = []; let row = '';
        for (const wd of words) { const t = row ? row + ' ' + wd : wd; if (x.measureText(t).width > maxW && row) { rows.push(row); row = wd; } else row = t; } if (row) rows.push(row);
        const ax = it.align === 'center' ? (it.x + it.w / 2) * w : it.align === 'right' ? (it.x + it.w) * w : it.x * w;
        rows.slice(0, 6).forEach((r, i) => x.fillText(r, ax, it.y * H + i * px * 1.15));
      } else {
        x.globalAlpha = it.op; x.fillStyle = it.fill; const X = it.x * w, Y = it.y * H, W2 = it.w * w, H2 = Math.max(1, it.h * H);
        if (it.t === 'ellipse') { x.beginPath(); x.ellipse(X + W2 / 2, Y + H2 / 2, W2 / 2, H2 / 2, 0, 0, Math.PI * 2); x.fill(); }
        else if (it.radius && x.roundRect) { x.beginPath(); x.roundRect(X, Y, W2, H2, Math.min(it.radius, W2 / 2, H2 / 2)); x.fill(); } else x.fillRect(X, Y, W2, H2);
        x.globalAlpha = 1;
      }
    }
    return c;
  }
  Object.assign(k, { shotsOf, linesOf, notesOfBoard, cardsOf, beatOf, layoutOf, callApply, flow });

  /* ============ F2. Story kit: idea → script and storyboard ============ */
  const scriptLinesView = lines => el('div', { class: 'ai-script' }, lines.map(l => el('p', { class: 'ai-sl ai-sl-' + l.type }, l.text)));
  const shotsView = shots => el('ol', { class: 'ai-shots' }, shots.map(s => el('li', null, el('b', null, (s.shot || 'Shot') + (s.cam ? ' · ' + s.cam : '') + ' · ' + s.dur + ' s'), el('span', null, s.action), s.dialogue ? el('i', null, s.dialogue) : null)));
  const cast = () => safe(() => ctx.characters.list.slice(0, 10).map(c => V.str(c.name, 40)).filter(Boolean).join(', '), '');
  const hasScript = () => safe(() => ctx.script.lines.some(l => l && String(l.text || '').trim()), false);
  async function addShots(shots) {   // one call when the studio has addMany; the older one-at-a-time add otherwise
    if (fn('storyboard.addMany')) return callApply('storyboard.addMany', shots);
    const add = fn('storyboard.add'); if (!add) return { ok: false, note: k.MSG.needs_newer };
    let n = 0; for (const s of shots) { try { add(s); n++; } catch (e) { /* skip one */ } } return { ok: n > 0, count: n };
  }
  k.addShots = addShots;
  const SHOT_SHAPE = '{"shot":"EWS|WS|MS|CU|ECU|OTS|POV|HI|LO","cam":"|pan|tilt|in|out|track|hand|cut","action":"<one sentence of what we see>","dialogue":"<a short line or sound cue, or empty>","dur":3}';

  reg('script.fromIdea', ['script', 'storyboard', 'story'], 'Idea to script and storyboard', arg => flow({
    id: 'script.fromIdea', title: 'From an idea to a script and storyboard', wide: true, label: 'Outlining your film',
    ready: () => (fn('script.setLines') || fn('storyboard.addMany') || fn('storyboard.add') ? '' : k.MSG.needs_newer),
    hint: 'Give your idea in a sentence or two. You get an outline script and a shot list to rewrite in your own words.',
    fields: [{ id: 'idea', label: 'Your idea', placeholder: 'A robot finds a seed in a junkyard and hides it from a storm', max: 400 },
      { id: 'len', kind: 'choice', label: 'Length', options: [['30 seconds', '30 seconds'], ['1 minute', '1 minute'], ['2 minutes', '2 minutes']], value: '1 minute' },
      { id: 'tone', kind: 'choice', label: 'Tone', options: ['Adventurous', 'Funny', 'Mysterious', 'Heartfelt', 'Serious'].map(t => [t, t]), value: 'Adventurous' }],
    prompt: v => `Outline a short film for a student to rewrite. Length: ${v.len}. Tone: ${v.tone}.\nIdea: ${student(v.idea, 400)}\nCharacters the student already has: ${cast() || 'none yet'}.\nStory world notes: ${student(safe(() => ctx.storyStudio.text().slice(0, 600), ''), 600)}\n\nShape:\n{"title":"", "logline":"<25 words or fewer>", "lines":[{"type":"scene|action|character|paren|dialogue|transition","text":""}], "shots":[${SHOT_SHAPE}]}\nLimits: 12 to 30 lines, 5 to 8 shots, dur 2 to 6. A "character" line is only the NAME in capitals and is followed by a "dialogue" line.`,
    check: raw => { raw = V.obj(raw); const lines = linesOf(raw.lines), shots = shotsOf(raw.shots); return lines.length || shots.length ? { title: V.str(raw.title, 80), logline: V.str(raw.logline, 200), lines, shots } : null; },
    preview: (d, st) => {
      const canS = !!fn('script.setLines') && d.lines.length > 0, canB = !!(fn('storyboard.addMany') || fn('storyboard.add')) && d.shots.length > 0;
      st.script = canS; st.board = canB; st.mode = 'append';
      const tick = (key, label, can) => el('label', { class: 'ai-tick' }, el('input', { type: 'checkbox', checked: can, disabled: !can, onchange: e => { st[key] = e.target.checked; } }), label + (can ? '' : ' (not in this version)'));
      const mode = hasScript() && canS ? el('label', { class: 'ai-field ai-field-s' }, el('span', null, 'My script already has lines'), el('select', { class: 'ai-select', onchange: e => { st.mode = e.target.value; } }, el('option', { value: 'append' }, 'Add these to the end'), el('option', { value: 'replace' }, 'Replace my script'))) : null;
      return [d.title ? el('h4', { class: 'ai-title' }, d.title) : null, d.logline ? el('p', { class: 'ai-logline' }, d.logline) : null,
        el('div', { class: 'ai-two' }, el('section', null, tick('script', `Script (${d.lines.length} lines)`, canS), scriptLinesView(d.lines)), el('section', null, tick('board', `Storyboard (${d.shots.length} shots)`, canB), shotsView(d.shots))), mode];
    },
    apply: async (d, st) => {
      if (!st.script && !st.board) return { error: 'Tick Script, Storyboard, or both.' };
      const done = [];
      if (st.script) { const r = await callApply('script.setLines', d.lines, { mode: st.mode === 'replace' ? 'replace' : 'append' }); if (!r.ok) return { error: r.note || 'The script could not be changed.' }; done.push(`${r.count || d.lines.length} script lines`); }
      if (st.board) { const r = await addShots(d.shots); if (!r.ok) return { error: r.note || 'The shots could not be added.' }; done.push(`${r.count || d.shots.length} storyboard shots`); }
      return { summary: done.join(' and ') + ' added. Rewrite them in your own words.' };
    },
  }, arg));

  const shotsFlow = (id, o) => arg => flow({
    id, wide: false, label: 'Planning shots', applyLabel: 'Add to my storyboard',
    ready: () => (fn('storyboard.addMany') || fn('storyboard.add') ? o.ready ? o.ready() : '' : k.MSG.needs_newer),
    check: raw => { const s = shotsOf(Array.isArray(raw) ? raw : V.obj(raw).shots); return s.length ? { shots: s } : null; },
    preview: d => shotsView(d.shots), note: 'You do the drawing. Change any shot that does not fit.',
    apply: async d => { const r = await addShots(d.shots); return r.ok ? { summary: `${r.count || d.shots.length} shots added to Storyboard. Now sketch them.`, where: 'storyboard' } : { error: r.note || 'The shots could not be added.' }; },
    ...o,
  }, arg);
  reg('storyboard.shots', 'storyboard', 'Draft a shot list', shotsFlow('storyboard.shots', {
    title: 'Draft a shot list', hint: 'Describe the scene. You get six shots with a size, a camera move and what happens.',
    fields: [{ id: 'idea', label: 'What happens in this scene?', placeholder: 'A robot finds a seed in a junkyard and hides it from a storm', max: 400 }],
    prompt: v => `A student is storyboarding this scene: ${student(v.idea, 400)}\nSuggest 6 shots that tell it clearly, with variety in shot size.\n\nShape:\n{"shots":[${SHOT_SHAPE}]}\nLimits: 5 to 8 shots, dur 2 to 6.`,
  }));
  reg('script.toShots', ['script', 'storyboard'], 'Shots from my script', shotsFlow('script.toShots', {
    title: 'Shots from my script', ready: () => (hasScript() ? '' : 'Write some of your script first, then ask for shots.'),
    prompt: () => `Plan storyboard shots for the student's script. Use only what happens in the script.\nScript: ${student(safe(() => ctx.script.text(), ''), 2000)}\n\nShape:\n{"shots":[${SHOT_SHAPE}]}\nLimits: 5 to 8 shots, dur 2 to 6.`,
  }));

  /* ============ F3. Design assist ============ */
  const page = () => { const D = safe(() => ctx.design.state, null) || {}; return { w: V.int(D.w, 100, 8000, 1080), h: V.int(D.h, 100, 8000, 1350) }; };
  const usedColors = () => safe(() => { const s = new Set(); for (const p of ctx.design.state.pages) { if (V.hex(p.bg)) s.add(V.hex(p.bg)); for (const it of p.items) { const c = V.hex(it.fill) || V.hex(it.color); if (c) s.add(c); } } return [...s].slice(0, 6).join(', '); }, '');
  const selText = want => safe(() => { const id = want || ctx.design.sel; for (const p of ctx.design.state.pages) for (const it of p.items) if (it.id === id && it.t === 'text' && String(it.text || '').trim()) return { id, text: String(it.text) }; return null; }, null);

  reg('design.layout', 'design', 'Describe a layout', arg => { const pg = page(); return flow({
    id: 'design.layout', title: 'Describe a layout', wide: true, need: ['design.applyLayout'], label: 'Sketching three layouts', applyLabel: 'Add as a new page',
    hint: 'Say what it is for and how it should feel. You get three layouts to pick from. Your current page is never replaced.',
    fields: [{ id: 'brief', label: 'What are you making?', placeholder: 'Poster for our science fair, Friday 3 pm, bold and friendly', max: 300 }],
    prompt: v => `Design three different layouts for a student's page. Page size: ${pg.w} x ${pg.h} pixels. Colours already used: ${usedColors() || 'none'}.\nBrief: ${student(v.brief, 300)}\n\nShape:\n{"options":[{"name":"", "bg":"#rrggbb", "items":[{"t":"text","x":0.08,"y":0.3,"w":0.84,"size":0.16,"text":"","font":"display|clean|serif|mono","weight":400,"align":"left|center|right","color":"#rrggbb"}, {"t":"rect|ellipse|line","x":0,"y":0,"w":0.5,"h":0.5,"fill":"#rrggbb","radius":0,"op":1}]}]}\nRules: positions and sizes are fractions of the page, 0 to 1.2 (x and w of the width; y and h of the height; text size is a fraction of the page width). Exactly three options, four to eight items each, shapes before the text that sits on them. Text contrast at least 4.5:1 against what is behind it. Placeholder words the student will replace are fine.`,
    check: raw => { const o = V.arr(V.obj(raw).options, 10).map(x => layoutOf(x, pg)).filter(Boolean).slice(0, 3); return o.length ? { options: o } : null; },
    preview: (d, st) => pickList(d.options, st, o => [thumb(o, pg), el('span', null, o.name)]),
    apply: async (d, st) => { const o = d.options[st.pick] || d.options[0]; const r = await callApply('design.applyLayout', { bg: o.bg, items: o.items }, { page: 'new' }); return r.ok ? { summary: `"${o.name}" added as a new page. Change the words and colours to make it yours.`, where: 'design' } : { error: r.note || 'The layout could not be added.' }; },
  }, arg); });

  reg('design.palette', 'design', 'Suggest a colour palette', arg => flow({
    id: 'design.palette', title: 'Suggest a colour palette', need: ['design.setPalette'], label: 'Mixing palettes', tier: 'quick', applyLabel: 'Use this palette',
    hint: 'Describe the mood or the subject. You get three palettes of five colours.',
    fields: [{ id: 'brief', label: 'Mood or subject', placeholder: 'Calm ocean science poster', max: 200 }],
    prompt: v => `Suggest three colour palettes for a student's design. Colours already used: ${usedColors() || 'none'}.\nBrief: ${student(v.brief, 200)}\n\nShape:\n{"palettes":[{"name":"","colors":["#background","#primary","#accent","#support","#text"],"why":"<one short sentence>"}]}\nRules: exactly three palettes, five 6-digit hex colours each, and the text colour must have contrast of at least 4.5:1 on the background colour.`,
    check: raw => { const p = V.arr(V.obj(raw).palettes, 10).map(x => { x = V.obj(x); const c = V.arr(x.colors, 5).map(h => V.hex(h)); if (c.length !== 5 || c.some(h => !h)) return null; if (contrast(c[4], c[0]) < 4.5) c[4] = contrast('#000000', c[0]) >= contrast('#ffffff', c[0]) ? '#000000' : '#ffffff'; return { name: V.str(x.name, 40) || 'Palette', colors: c, why: V.str(x.why, 140) }; }).filter(Boolean).slice(0, 3); return p.length ? { palettes: p } : null; },
    preview: (d, st) => pickList(d.palettes, st, p => [el('span', { class: 'ai-swatches', role: 'img', 'aria-label': p.colors.join(', ') }, p.colors.map(c => el('i', { style: 'background:' + c }))), el('span', null, p.name), p.why ? el('small', null, p.why) : null]),
    apply: async (d, st) => { const p = d.palettes[st.pick] || d.palettes[0]; const r = await callApply('design.setPalette', p.colors, p.name); return r.ok ? { summary: `Palette "${p.name}" is on your page.`, where: 'design' } : { error: r.note || 'The palette could not be used.' }; },
  }, arg));

  reg('design.copy', 'design', 'Rewrite the selected text', arg => { const cur = selText(arg && arg.arg); return flow({
    id: 'design.copy', title: 'Rewrite the selected text', need: ['design.setText'], label: 'Writing three options', tier: 'quick', applyLabel: 'Use this one',
    ready: () => (cur ? '' : 'Select a text box on your page first.'),
    fields: [{ id: 'how', kind: 'choice', label: 'Make it', options: ['Shorter and punchier', 'Friendlier', 'More formal', 'More exciting'].map(t => [t, t]), value: 'Shorter and punchier' }], ok: 'Give me three options',
    prompt: v => `Rewrite this text from a student's design three ways. Goal: ${v.how}. Keep the meaning and every fact (names, dates, times). Each option has at most ${Math.max(12, Math.round(cur.text.length * 1.2))} characters.\nText: ${student(cur.text, 400)}\n\nShape:\n{"options":["","",""]}`,
    check: raw => { const max = Math.max(12, Math.round(cur.text.length * 1.2)); const o = V.arr(V.obj(raw).options, 10).map(t => V.str(t, max)).filter(Boolean).slice(0, 3); return o.length ? { options: o } : null; },
    preview: (d, st) => [el('p', { class: 'hint' }, 'Now: ' + cur.text.slice(0, 160)), pickList(d.options, st, t => el('span', { class: 'ai-copy' }, t))],
    apply: async (d, st) => { const r = await callApply('design.setText', cur.id, d.options[st.pick] || d.options[0]); return r.ok ? { summary: 'Text changed. Edit it until it sounds like you.', where: 'design' } : { error: r.note || 'The text could not be changed.' }; },
  }, arg); });

  /* ============ F4. Sound ideas ============ */
  function beatGrid(b, lead) {
    const rows = lead ? 10 : 14, c = el('canvas', { class: 'ai-grid', width: 16 * 18, height: rows * 9, role: 'img', 'aria-label': lead ? 'Melody preview' : 'Beat preview: drums on top, notes underneath' }), x = c.getContext('2d');
    x.fillStyle = tok('--void', '#05060d'); x.fillRect(0, 0, c.width, c.height);
    x.fillStyle = tok('--line', '#222a45'); for (let i = 0; i < 16; i++) if (i % 4 === 0) x.fillRect(i * 18, 0, 1, c.height);
    if (!lead) ['kick', 'snare', 'hat', 'clap'].forEach((d, r) => { x.fillStyle = tok('--ac', '#00d4ff'); b[d].forEach((on, i) => { if (on) x.fillRect(i * 18 + 3, r * 9 + 2, 12, 5); }); });
    const base = lead ? 0 : 4; x.fillStyle = tok('--ai', '#a78bfa'); (b.leadNotes || []).forEach(([s, r, l]) => x.fillRect(s * 18 + 2, (base + 9 - r) * 9 + 2, Math.min(16 - s, l) * 18 - 4, 5));
    x.fillStyle = tok('--go', '#3ecf8e'); (b.bassNotes || []).forEach(([s, r, l]) => x.fillRect(s * 18 + 2, (base + 9 - r) * 9 + 5, Math.min(16 - s, l) * 18 - 4, 3));
    return c;
  }
  const listen = notes => (fn('sound.audition') ? el('button', { type: 'button', class: 'ai-listen', 'aria-label': 'Listen', onclick: e => { e.stopPropagation(); safe(() => ctx.sound.audition(notes)); } }, ic('play'), 'Listen') : null);
  const BEAT_SHAPE = '{"bpm":100, "scale":"pentatonic|major|minor", "lead":"pluck|keys|bell|buzz|pad|bit", "kick":[16 x 0 or 1], "snare":[16], "hat":[16], "clap":[16], "leadNotes":[[step 0-15, row 0-9, lengthInSteps 1-8]], "bassNotes":[[step,row,length]], "why":"<one sentence about the groove>"}';

  reg('sound.beat', 'sound', 'A beat from words', arg => flow({
    id: 'sound.beat', title: 'A beat from words', need: ['sound.applyBeat'], label: 'Finding a groove', applyLabel: 'Put it in a pattern',
    hint: 'Describe the mood. You get a 16-step starting beat to change until it sounds like yours.',
    preset: a => (a && typeof a.idea === 'string' && a.idea.trim() ? { idea: a.idea.trim().slice(0, 200) } : null),
    fields: [{ id: 'idea', label: 'Describe the music', placeholder: 'A sneaky beat for a spy level', max: 200 }],
    prompt: v => `Write a 16-step loop for a student's music sequencer.\nIdea: ${student(v.idea, 200)}\n\nShape:\n${BEAT_SHAPE}\nRules: bpm 70 to 140. Rows count up the scale from the root; 0 is lowest. Keep it simple and musical: 4 to 10 lead notes, 2 to 6 bass notes.`,
    check: raw => beatOf(raw),
    preview: d => [beatGrid(d), el('p', { class: 'ai-meta' }, `${d.bpm} bpm · ${d.scale} · ${d.lead}`), d.why ? el('p', null, d.why) : null, listen(d.leadNotes)],
    apply: async d => { const r = await callApply('sound.applyBeat', d, { pattern: 'new' }); return r.ok ? { summary: r.note || 'A starting beat is in your song. Change it until it sounds like yours.', where: 'sound' } : { error: r.note || 'The beat could not be added.' }; },
  }, arg));

  const melodyFlow = (id, title, askFor) => arg => flow({
    id, title, need: ['sound.applyBeat', 'sound.summary'], label: 'Writing three ideas', applyLabel: 'Use this melody',
    prompt: () => `${askFor}\nThe student's current pattern and song settings (rows count up the scale from the root; 0 is lowest; 16 steps):\n${student(safe(() => String(ctx.sound.summary()), ''), 1500)}\n\nShape:\n{"options":[{"name":"","leadNotes":[[step 0-15, row 0-9, lengthInSteps 1-8]],"why":"<one short sentence>"}]}\nRules: exactly three options, four to ten notes each, in the same scale.`,
    check: raw => { const o = V.arr(V.obj(raw).options, 10).map(x => { x = V.obj(x); const n = notesOf(x.leadNotes, 10); return n.length >= 2 ? { name: V.str(x.name, 40) || 'Idea', leadNotes: n, why: V.str(x.why, 140) } : null; }).filter(Boolean).slice(0, 3); return o.length ? { options: o } : null; },
    preview: (d, st) => pickList(d.options, st, o => [beatGrid(o, true), el('span', null, o.name), o.why ? el('small', null, o.why) : null, listen(o.leadNotes)]),
    note: 'Only the lead notes of the pattern you are on will change. Other patterns stay as they are.',
    apply: async (d, st) => { const o = d.options[st.pick] || d.options[0]; const r = await callApply('sound.applyBeat', { leadNotes: o.leadNotes }, { pattern: 'current' }); return r.ok ? { summary: `Melody "${o.name}" is in your pattern.`, where: 'sound' } : { error: r.note || 'The melody could not be added.' }; },
  }, arg);
  reg('sound.melody', 'sound', 'Melody idea', melodyFlow('sound.melody', 'Melody idea', 'Suggest three lead melodies that fit the student\'s beat and bass.'));
  reg('sound.vary', 'sound', 'Vary my melody', melodyFlow('sound.vary', 'Vary my melody', 'Suggest three variations of the student\'s lead melody: keep its shape recognisable and change rhythm, direction or the ending.'));

  /* ============ F5. Video words ============ */
  const cardsView = cards => el('ol', { class: 'ai-cards' }, cards.map(c => el('li', { style: 'border-left-color:' + c.bg }, el('span', null, c.text), el('small', null, (Math.round(c.seconds * 10) / 10) + ' s'))));
  reg('video.outline', 'video', 'Outline my video', arg => flow({
    id: 'video.outline', title: 'Outline my video', need: ['video.addTitles'], label: 'Planning five cards', tier: 'quick', applyLabel: 'Add the cards',
    hint: 'Say what your video is about. You get five title cards that prompt what to show next.',
    fields: [{ id: 'idea', label: 'What is your video about?', placeholder: 'How our school can save water', max: 300 }],
    prompt: v => `A student is making a short video about: ${student(v.idea, 300)}\nPlan 5 title cards that outline the video as prompts for what the student should show next (not finished content).\n\nShape:\n{"cards":[{"text":"<max 8 words>","seconds":3,"bg":"<dark #rrggbb>"}]}\nseconds is 2 to 4.`,
    check: raw => { const c = cardsOf(Array.isArray(raw) ? raw : V.obj(raw).cards); return c.length ? { cards: c } : null; },
    preview: d => cardsView(d.cards), note: 'Put your own clips between the cards, then delete the cards you do not need.',
    apply: async d => { const r = await callApply('video.addTitles', d.cards); return r.ok ? { summary: `${r.count || d.cards.length} title cards added to your timeline.`, where: 'video' } : { error: r.note || 'The cards could not be added.' }; },
  }, arg));
  reg('video.titles', 'video', 'Title ideas', arg => flow({
    id: 'video.titles', title: 'Title ideas', need: ['video.addTitles'], label: 'Writing three titles', tier: 'quick', applyLabel: 'Add as a title card',
    fields: [{ id: 'idea', label: 'What is your film about?', placeholder: 'Leave empty to use your project', max: 300, optional: true }], ok: 'Give me three titles',
    prompt: v => `Suggest three titles for a student's short film.\n${v.idea ? 'About: ' + student(v.idea, 300) : 'The project so far: ' + student(summary(null, 1500), 1500)}\n\nShape:\n{"options":[{"text":"<max 6 words>","sub":"<optional subtitle, max 8 words>"}]}`,
    check: raw => { const o = V.arr(V.obj(raw).options, 10).map(x => { x = V.obj(x); const t = V.str(x.text, 60); return t ? { text: t, sub: V.str(x.sub, 80) } : null; }).filter(Boolean).slice(0, 3); return o.length ? { options: o } : null; },
    preview: (d, st) => pickList(d.options, st, o => [el('b', null, o.text), o.sub ? el('small', null, o.sub) : null]),
    apply: async (d, st) => { const o = d.options[st.pick] || d.options[0]; const r = await callApply('video.addTitles', [{ text: (o.text + (o.sub ? '\n' + o.sub : '')).slice(0, 80), seconds: 3, bg: '#101322' }]); return r.ok ? { summary: `Title card "${o.text}" added.`, where: 'video' } : { error: r.note || 'The title could not be added.' }; },
  }, arg));
  function captionsOf(v, total) {
    const list = V.arr(v, 300).map(c => { c = V.obj(c); const t = V.str(c.text, 90).split(/\s+/).slice(0, 9).join(' '); return t ? { start: V.num(c.start, 0, 36000, 0), dur: V.num(c.dur, 1.2, 5, 2.5), text: t } : null; }).filter(Boolean).sort((a, b) => a.start - b.start);
    const out = []; let end = 0;
    for (const c of list) { c.start = Math.round(Math.max(c.start, end) * 10) / 10; if (total > 0 && c.start + 1.2 > total) break; if (total > 0) c.dur = Math.min(c.dur, total - c.start); c.dur = Math.round(c.dur * 10) / 10; end = c.start + c.dur; out.push(c); if (out.length >= 60) break; }
    return out;
  }
  k.captionsOf = captionsOf;
  reg('video.captions', 'video', 'Captions from my script', arg => { const total = V.num(safe(() => ctx.video.total(), 0), 0, 36000, 0); return flow({
    id: 'video.captions', title: 'Captions for my video', need: ['video.addCaptions'], label: 'Timing captions', applyLabel: 'Add the captions',
    hint: 'Captions come from your script\'s dialogue, or from words you type or say here.',
    fields: [{ id: 'words', label: 'Words to caption', placeholder: hasScript() ? 'Leave empty to use the dialogue in your script' : 'Type or say the words for your captions', max: 2000, rows: 4, optional: hasScript() }, { id: 'style', kind: 'choice', label: 'Caption style', options: [['', 'Plain'], ['pop', 'Pop in'], ['word', 'Word by word'], ['type', 'Typewriter']], value: '' }], needText: 'Type or say the words first. Your script is empty.',
    
    prompt: v => `Turn these words into timed captions for a student's video. Timeline length: ${total ? total.toFixed(1) + ' seconds' : 'unknown, so start at 0 and keep going'}.\nClips on the timeline: ${student(safe(() => String(ctx.video.summary()), 'not known'), 800)}\nWords: ${student(v.words || safe(() => ctx.script.text(), ''), 2000)}\n\nShape:\n{"captions":[{"start":0.0,"dur":2.5,"text":"<max 9 words>"}]}\nRules: use the student's words, in order. Captions stay inside the timeline, never overlap, and last 1.2 to 5 seconds each.`,
    check: raw => { const c = captionsOf(V.obj(raw).captions, total); return c.length ? { captions: c } : null; },
    preview: d => el('ol', { class: 'ai-cards' }, d.captions.slice(0, 40).map(c => el('li', null, el('small', null, c.start.toFixed(1) + ' s'), el('span', null, c.text)))),
    apply: async (d, st, v) => { const style = V.one(v.style, ['', 'pop', 'word', 'type'], ''); const r = await callApply('video.addCaptions', d.captions.map(c => (style ? { ...c, anim: style, words: estimateWords(c.text, c.start, c.dur).words } : c)), { style }); return r.ok ? { summary: `${r.count || d.captions.length} captions added to the Titles track.`, where: 'video' } : { error: r.note || 'The captions could not be added.' }; },
  }, arg); });

  /* ============ F6. Critique, by PFLX pathway ============ */
  const critOf = (raw, v) => {
    raw = V.obj(raw);
    const glow = V.arr(raw.glow, 6).map(g => { g = V.obj(g); const what = V.str(g.what, 240); return what ? { what, where: V.one(g.where, STUDIOS, '') } : null; }).filter(Boolean).slice(0, 2);
    const grow = V.arr(raw.grow, 8).map(g => { g = V.obj(g); const what = V.str(g.what, 240); return what ? { what, why: V.str(g.why, 240), try: V.str(g.try, 240), where: V.one(g.where, STUDIOS, '') } : null; }).filter(Boolean).slice(0, 3);
    return glow.length || grow.length ? { pathway: v.pathway, level: v.level, glow, grow, question: V.str(raw.question, 240), next: V.one(raw.next, STUDIOS, ''), at: Date.now() } : null;
  };
  const sayBtn = words => el('button', { type: 'button', class: 'nx-tool ai-say', 'data-tts': 'self', 'aria-label': 'Read aloud', title: 'Read aloud', onclick: e => { e.stopPropagation(); e.preventDefault(); k.speaking && e.currentTarget.classList.contains('is-speaking') ? k.stopSpeaking() : k.speak(words, { btn: e.currentTarget }); } }, ic('speaker'));
  function showCritique(c, panel) {
    const name = (PATHWAYS.find(p => p[0] === c.pathway) || ['', 'Pathway'])[1], lv = (LEVELS.find(l => l[0] === c.level) || ['', 'Entry'])[1];
    const there = id => (id ? el('button', { type: 'button', class: 'ai-there', onclick: () => goTo(id) }, 'Take me there', ic('go')) : null);
    const past = safe(() => store().critiques.slice(0, -1).slice(-5).reverse(), []);
    panel.body.replaceChildren(
      el('div', { class: 'ai-crit-head' }, el('span', { class: 'nx-chip', 'data-tone': 'ai', style: `--chip:var(${PW_TOKEN[c.pathway] || '--ai'}, var(--ai, #a78bfa))` }, name), el('span', { class: 'nx-chip', 'data-tone': 'info' }, lv + ' level')),
      el('h4', { class: 'ai-glow-h' }, 'Glows: what is working'),
      el('ul', { class: 'ai-crit ai-glows' }, c.glow.map(g => el('li', null, el('p', null, g.what), el('div', { class: 'ai-crit-row' }, g.where ? el('small', null, STUDIO_NAMES[g.where]) : null, sayBtn(g.what))))),
      el('h4', { class: 'ai-grow-h' }, 'Grows: what to try next'),
      el('ul', { class: 'ai-crit ai-grows' }, c.grow.map(g => el('li', null, el('p', null, el('b', null, g.what)), g.why ? el('p', { class: 'ai-why' }, g.why) : null, g.try ? el('p', { class: 'ai-try' }, el('i', null, 'Try: '), g.try) : null, el('div', { class: 'ai-crit-row' }, there(g.where), sayBtn([g.what, g.why, g.try && 'Try: ' + g.try].filter(Boolean).join('. ')))))),
      c.question ? el('div', { class: 'ai-question' }, el('small', null, 'A question for you'), el('p', null, c.question), el('div', { class: 'ai-crit-row' }, sayBtn(c.question))) : null,
      c.next ? el('p', { class: 'ai-next' }, 'A good place to go next: ', el('button', { type: 'button', class: 'ai-there', onclick: () => goTo(c.next) }, STUDIO_NAMES[c.next], ic('go'))) : null,
      el('p', { class: 'hint' }, 'This is feedback on the work, not a grade. Your teacher can see your last ten critiques.'),
      past.length ? el('details', { class: 'ai-past' }, el('summary', null, `Earlier critiques (${past.length})`), el('ul', null, past.map(p => el('li', null, el('small', null, new Date(V.num(p.at, 0, 9e15, 0)).toLocaleDateString() + ' · ' + V.str(p.pathway, 4)), el('span', null, V.str(V.obj(V.arr(p.grow, 1)[0]).what, 160) || V.str(V.obj(V.arr(p.glow, 1)[0]).what, 160)))))) : null);
  }
  reg('critique', '*', 'Critique my work', async arg => {
    const st = studio(), sh = sheet({ title: 'Critique my work' });
    const vals = await form(sh, { hint: 'A pathway coach reads your project and gives glows and grows. Nothing in your project changes.', ok: 'Read my project', fields: [
      { id: 'pathway', kind: 'choice', label: 'Pathway', options: PATHWAYS, value: V.one(arg && arg.arg, PATHWAYS.map(p => p[0]), PATH_OF[st] || 'GD') },
      { id: 'level', kind: 'choice', label: 'Level', options: LEVELS, value: level() }] });
    if (!vals) { sh.close(); return; }
    const brief = safe(() => { const c = ctx.classHub.current; return c ? V.str(c.brief || c.title || c.name, 400) : ''; }, '');
    const c = await generate(sh, { label: 'Reading your project', feature: 'critique', modelTier: 'default',
      prompt: () => `You are a PFLX pathway coach. Feedback is specific to this project, kind, and about the work. Do not grade or score.\nPathway: ${(PATHWAYS.find(p => p[0] === vals.pathway) || [])[1]} (${vals.pathway}). Level: ${vals.level} (entry is a beginner, mid has some practice, adv is advanced).\nThe student is working in: ${STUDIO_NAMES[st] || st}.${brief ? '\nAssignment brief: ' + student(brief, 400) : ''}\nThe project: ${student(summary(null, 4000), 4000)}\n\nShape:\n{"pathway":"${vals.pathway}", "level":"${vals.level}", "glow":[{"what":"", "where":"<studio id>"}], "grow":[{"what":"", "why":"", "try":"<one action the student can do now>", "where":"<studio id>"}], "question":"<one question that makes the student think>", "next":"<studio id>"}\nRules: two glows, two or three grows, each one or two sentences and about something really in the project. Studio ids: ${STUDIOS.join(', ')}.`,
      check: raw => critOf(raw, vals) });
    sh.close(); if (!c) return;
    const a = store(); if (a) { a.critiques.push(c); if (a.critiques.length > 10) a.critiques.splice(0, a.critiques.length - 10); bus.emit('changed'); }
    showCritique(c, side({ title: 'Critique' })); bus.emit('ai-applied', { feature: 'critique', studio: st, summary: 'Critique ready' });
  }, { global: true, hint: 'Glows and grows for your pathway' });

  /* ============ F7. Table read and read captions ============ */
  function reader({ title, lines, voices, onVoice }) {   // lines: [{ text, who?, voice, quiet? }]
    const panel = side({ title, icon: 'speaker' }); let rate = 1, cur = -1, playing = false, paused = false;
    const rows = lines.map(l => el('p', { class: 'ai-rl' + (l.who ? ' ai-rl-d' : '') + (l.quiet ? ' ai-rl-q' : '') }, l.who ? el('b', null, l.who) : null, l.text));
    const mark = i => { if (rows[cur]) rows[cur].classList.remove('on'); cur = i; const r = rows[i]; if (r) { r.classList.add('on'); r.scrollIntoView({ block: 'nearest' }); } };
    const playB = el('button', { type: 'button', class: 'primary', onclick: () => (playing ? (paused ? resume() : pause()) : play(Math.max(0, cur))) }, ic('play'), 'Read aloud');
    const stopB = el('button', { type: 'button', onclick: () => { k.stopSpeaking(); } }, ic('stop'), 'Stop');
    const label = () => { playB.replaceChildren(ic(playing && !paused ? 'pause' : 'play'), playing ? (paused ? 'Carry on' : 'Pause') : 'Read aloud'); };
    const pause = () => { k.pauseSpeaking(); paused = true; label(); }, resume = () => { k.resumeSpeaking(); paused = false; label(); };
    function play(from) {
      const say = lines.map((l, i) => ({ text: l.quiet ? '' : l.text, voice: l.voice, i })).slice(from).filter(l => l.text);
      if (!say.length) return; playing = true; paused = false; label();
      const idx = say.map(l => l.i);
      k.speak(say, { rate, onLine: n => mark(idx[n] ?? -1), onEnd: () => { playing = false; paused = false; label(); } });
    }
    rows.forEach((r, i) => { if (!lines[i].quiet) { r.tabIndex = 0; r.setAttribute('role', 'button'); r.setAttribute('aria-label', 'Read from here: ' + lines[i].text.slice(0, 60)); const go = () => play(i); r.addEventListener('click', go); r.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } }); } });
    const speed = el('select', { class: 'ai-select', 'aria-label': 'Speed', onchange: e => { rate = +e.target.value; } }, [['0.8', 'Slow'], ['1', 'Normal'], ['1.2', 'Fast']].map(([v, n]) => el('option', { value: v, selected: v === '1' }, n)));
    const castEl = voices && voices.length ? el('details', { class: 'ai-voices' }, el('summary', null, 'Voices'), voices.map(([name, v]) => el('label', { class: 'ai-field ai-field-s' }, el('span', null, name), el('select', { class: 'ai-select', onchange: e => onVoice(name, e.target.value) }, VOICES.map(x => el('option', { value: x, selected: x === v }, x[0].toUpperCase() + x.slice(1))))))) : null;
    panel.body.replaceChildren(el('div', { class: 'ai-read-bar btns' }, playB, stopB, speed), castEl, el('div', { class: 'ai-read', 'aria-live': 'off' }, rows), el('p', { class: 'hint' }, 'Speech plays live. It is not saved into your video.'));
    panel.onclose = () => k.stopSpeaking(); return panel;
  }
  reg('narrate.script', 'script', 'Table read', () => {
    const src = safe(() => ctx.script.lines.map(l => ({ type: V.one(l.type, LINE, 'action'), text: V.str(l.text, 600) })).filter(l => l.text), []);
    if (!src.length) { toast('Write some of your script first, then press Table read.'); return; }
    const a = store(), saved = (a && a.voices) || {}, names = []; src.forEach(l => { if (l.type === 'character') { const n = l.text.replace(/\(.*?\)/g, '').trim().toUpperCase().slice(0, 40); if (n && !names.includes(n)) names.push(n); } });
    const voiceOf = {}; names.forEach((n, i) => { voiceOf[n] = VOICES.includes(saved[n]) ? saved[n] : VOICES[i % 3]; });   // narrator keeps 'rounded'
    const build = () => { let who = ''; return src.map(l => { if (l.type === 'character') { who = l.text.replace(/\(.*?\)/g, '').trim().toUpperCase().slice(0, 40); return { text: l.text, quiet: true }; } if (l.type === 'dialogue') return { text: l.text, who: who || 'VOICE', voice: voiceOf[who] || 'rounded' }; if (l.type === 'paren' || l.type === 'transition') return { text: l.text, quiet: true }; return { text: l.text, voice: 'rounded', brk: l.type === 'scene' }; }); };
    let lines = build();
    reader({ title: 'Table read', lines, voices: names.map(n => [n, voiceOf[n]]), onVoice: (n, v) => { if (!VOICES.includes(v)) return; voiceOf[n] = v; lines.forEach(l => { if (l.who === n) l.voice = v; }); const s = store(); if (s) { s.voices[n] = v; bus.emit('changed'); } } });
  }, { needs: 'tts', hint: 'Hear your script with a voice for each character' });
  reg('narrate.storyboard', 'storyboard', 'Read captions aloud', () => {
    const lines = safe(() => ctx.storyboard.panels.flatMap((p, i) => [V.str(p.action, 300) && { text: `Shot ${i + 1}. ${V.str(p.action, 300)}`, voice: 'rounded' }, V.str(p.dialogue, 200) && { text: V.str(p.dialogue, 200), who: 'LINE', voice: 'airy' }].filter(Boolean)), []);
    if (!lines.length) { toast('Add notes to your shots first.'); return; }
    reader({ title: 'Read captions', lines });
  }, { needs: 'tts' });

  /* ============ F9. Code helper ============ */
  // Which code: data-ai-arg "js" (JavaScript mode), "graph" (event graph, as text) or nothing (everything). The studio may
  // publish ctx.code.source(kind) → string; without it the whole program from ctx.getCode() is used.
  const KINDS = { js: 'JavaScript the student wrote', graph: 'an event graph (nodes and wires, written out as text)', blocks: 'code made from the student\'s blocks' };
  const kindOf = arg => V.one(arg && arg.arg, Object.keys(KINDS), '');
  const code = kind => V.str((kind && safe(() => ctx.code.source(kind), '')) || (kind === 'graph' && safe(() => ctx.graph.describe(), '')) || safe(() => ctx.getCode(), ''), 3000);
  const codeLabel = kind => KINDS[kind] || 'made from the student\'s blocks, Vibe and JavaScript';
  const lastError = () => safe(() => { const e = [...document.querySelectorAll('#console .error')].pop(); return e ? e.textContent.slice(0, 300) : ''; }, '');
  function answer(title, parts, words) { const sh = sheet({ title }); sh.body.replaceChildren(...parts); sh.buttons(k.has('tts') ? el('button', { type: 'button', 'data-tts': 'self', onclick: e => { e.stopPropagation(); e.preventDefault(); e.currentTarget.classList.contains('is-speaking') ? k.stopSpeaking() : k.speak(words, { btn: e.currentTarget }); } }, ic('speaker'), 'Read aloud') : null, el('button', { type: 'button', class: 'primary', onclick: () => sh.close() }, 'Got it')); sh.onclose = () => k.stopSpeaking(); sh.focus(); return sh; }
  async function oneShot(title, label, runIt) {   // a sheet with thinking, one call, and manual retry
    const sh = sheet({ title });
    for (;;) {
      const ac = new AbortController(); sh.onclose = () => ac.abort(); thinking(sh.body, label, () => ac.abort()); sh.buttons();
      try { const r = await runIt(ac.signal); if (sh.closed) return null; sh.onclose = null; sh.close(); return r; }
      catch (e) { if (sh.closed) return null; const c = e.code || 'other'; sh.body.replaceChildren(el('p', { class: c === 'aborted' ? 'hint' : 'ai-err', role: 'alert' }, k.MSG[c] || k.MSG.other));
        const again = await new Promise(res => { sh.onclose = () => res(false); sh.buttons(c === 'other' || c === 'bad_shape' || c === 'aborted' ? el('button', { type: 'button', class: 'primary', onclick: () => res(true) }, 'Try again') : null, el('button', { type: 'button', onclick: () => sh.close() }, 'Close')); sh.focus(); });
        if (!again) return null; }
    }
  }
  k.oneShot = oneShot; k.answer = answer;
  reg('code.explain', ['world', 'arcade'], 'Explain my code', async arg => {
    const kind = kindOf(arg), src = code(kind); if (!src.trim()) { toast('There is no code yet. Add some blocks first.'); return; }
    const t = await oneShot('Explain my code', 'Reading your code', signal => text(`Explain what this program does to a student, in four to six short sentences. Say what happens and in what order. Do not rewrite the code.${kind === 'graph' ? ' Follow the wires: start at each event node and say what it triggers.' : ''}\nObjects in the world: ${safe(() => ctx.listObjectNames().slice(0, 40).join(', '), '')}\nCode (${codeLabel(kind)}): ${student(src, 3000)}`, { feature: 'code.explain', modelTier: 'quick', signal, label: 'Reading your code' }));
    if (t) answer('What your code does', [el('p', { class: 'ai-prose' }, V.str(t, 1500))], V.str(t, 1500));
  });
  reg('code.fix', ['world', 'arcade'], 'Help me fix an error', async arg => {
    const kind = kindOf(arg), err = V.str((!kind && arg && arg.arg) || (arg && arg.error) || safe(() => ctx.code.lastError(), '') || lastError(), 300); if (!err) { toast('There is no error in the console. Press Run first.'); return; }
    const r = await oneShot('Help me fix it', 'Looking for the problem', async signal => { const raw = V.obj(await json(`A student's program shows an error. Give a hint so the student can fix it. Do not write the finished code.\nError: ${student(err, 300)}\nCode (${codeLabel(kind)}): ${student(code(kind), 3000)}\n\nShape:\n{"where":"<the line, block or node to look at>", "why":"<why it goes wrong, one or two sentences>", "hint":"<what to change, in words, without the finished code>"}`, { feature: 'code.fix', modelTier: 'quick', signal, label: 'Looking for the problem' })); const o = { where: V.str(raw.where, 200), why: V.str(raw.why, 400), hint: V.str(raw.hint, 400) }; if (!o.why && !o.hint) throw mkErr('bad_shape'); return o; });
    if (r) answer('A hint for your error', [el('p', { class: 'hint' }, err), r.where ? el('p', null, el('b', null, 'Look at: '), r.where) : null, r.why ? el('p', null, el('b', null, 'Why: '), r.why) : null, r.hint ? el('p', { class: 'ai-try' }, el('b', null, 'Try: '), r.hint) : null], [r.where && 'Look at ' + r.where, r.why, r.hint].filter(Boolean).join('. '));
  }, { hint: 'A hint for the last error in the console' });
  // Vibe's own AI buttons (vibe-ui.js keeps the compile-and-repair loop; these ids only route the click).
  [['describe', 'Describe it in Vibe'], ['expand', 'Expand vibe lines'], ['fix', 'Fix my Vibe program'], ['explain', 'Explain my Vibe program']].forEach(([id, label]) => reg('vibe.' + id, 'world', label, arg => { const f = ctx.vibe && ctx.vibe.ai && ctx.vibe.ai[id]; if (typeof f !== 'function') { toast(k.MSG.needs_newer); return; } return f(arg && arg.idea); }, { menu: false }));

  /* ============ F10. A 2D level from a sentence ============ */
  function legend() {   // character → tile id, from the studio's palette when it has one
    const pal = safe(() => V.arr(ctx.game2d.palette(), 80).map(p => ({ id: V.str(V.obj(p).id, 40), name: V.str(V.obj(p).name, 40), kind: V.str(V.obj(p).kind, 12) })).filter(p => p.id), []);
    const map = {}, kind = {}, name = {};
    if (!pal.length) { Object.assign(map, LEGEND); Object.entries(LEGEND).forEach(([c, id]) => { kind[c] = KIND[id]; name[c] = id; }); return { map, kind, name }; }
    const byId = Object.fromEntries(Object.entries(LEGEND).map(([c, id]) => [id, c])); let spare = 0;
    for (const p of pal) { let c = byId[p.id]; if (!c || map[c]) { while (spare < SPARE.length && (map[SPARE[spare]] || LEGEND[SPARE[spare]])) spare++; c = SPARE[spare++]; if (!c) break; } map[c] = p.id; kind[c] = p.kind || KIND[p.id] || 'scenery'; name[c] = p.name || p.id; }
    return { map, kind, name };
  }
  // Make the grid well formed before it reaches the studio: right size, known characters, one start, one goal, ground
  // under both, and no gap wider than a jump. The studio's applyLevel repairs again and has the last word.
  function levelOf(raw, want, lg) {
    raw = V.obj(raw); const W = want.width, H = 12, fixed = [], solid = c => lg.kind[c] === 'solid';
    let rows = V.arr(raw.rows, 40).map(r => (typeof r === 'string' ? r : ''));
    if (!rows.length) return null;
    if (rows.length !== H) { fixed.push('Made the level 12 rows tall'); rows = rows.length > H ? rows.slice(rows.length - H) : [...Array(H - rows.length).fill(''), ...rows]; }
    let badW = false, badC = false;
    const g = rows.map(r => { const a = [...r]; if (a.length !== W) badW = true; return Array.from({ length: W }, (_, i) => { const c = a[i] ?? '.'; if (c === '.' || c === ' ') return '.'; if (!lg.map[c]) { badC = true; return '.'; } return c; }); });
    if (badW) fixed.push('Evened out the row lengths'); if (badC) fixed.push('Removed tiles the studio does not have');
    const find = ch => { const out = []; g.forEach((r, y) => r.forEach((c, x) => { if (c === ch) out.push([x, y]); })); return out; };
    const pCh = Object.keys(lg.map).find(c => lg.kind[c] === 'player') || 'P', gCh = Object.keys(lg.map).find(c => lg.map[c] === 'sp_flag') || Object.keys(lg.map).find(c => lg.kind[c] === 'goal') || 'G', ground = Object.keys(lg.map).find(c => lg.map[c] === 'sp_grass') || Object.keys(lg.map).find(solid) || '#';
    const floorY = x => { for (let y = 0; y < H; y++) if (solid(g[y][x])) return y; return -1; };
    let ps = find(pCh); if (ps.length > 1) { ps.slice(1).forEach(([x, y]) => { g[y][x] = '.'; }); fixed.push('Kept one player start'); }
    if (!ps.length) { const x = 1, f = floorY(x), y = f > 0 ? f - 1 : H - 2; g[y][x] = pCh; ps = [[x, y]]; fixed.push('Added a player start'); }
    let gs = find(gCh); if (gs.length > 1) { gs.slice(0, -1).forEach(([x, y]) => { g[y][x] = '.'; }); gs = gs.slice(-1); fixed.push('Kept one goal'); }
    if (!gs.length) { const x = W - 2, f = floorY(x), y = f > 0 ? f - 1 : H - 2; if (g[y][x] === pCh) g[y][x - 1] = gCh; else g[y][x] = gCh; gs = find(gCh); fixed.push('Added a goal flag'); }
    for (const [[x, y], what] of [[ps[0], 'start'], [gs[0], 'goal']]) { if (y + 1 >= H) { g[y][x] = '.'; g[H - 2][x] = what === 'start' ? pCh : gCh; g[H - 1][x] = ground; fixed.push('Added ground under the ' + what); } else if (!solid(g[y + 1][x])) { g[y + 1][x] = ground; fixed.push('Added ground under the ' + what); } }
    let run = 0, filled = false;   // columns with nothing to stand on: at most 4 in a row
    for (let x = 0; x <= W; x++) { const open = x < W && floorY(x) < 0; if (open) run++; else { if (run > 4) { for (let i = x - run + 4; i < x; i++) g[H - 1][i] = ground; filled = true; } run = 0; } }
    if (filled) fixed.push('Filled a gap that was too wide to jump');
    const bgs = V.arr(raw.bg, 3).map(b => V.str(b, 40));
    return { level: { name: V.str(raw.name, 40) || 'New level', theme: V.one(raw.theme, THEMES, 'grass'), bg: bgs, rows: g.map(r => r.join('')), legend: { '.': 'empty', ...lg.map }, music: V.str(raw.music, 60), tip: V.str(raw.tip, 160) }, fixed, lg };
  }
  k.levelOf = levelOf; k.legend = legend;
  function miniMap(lv, lg) {
    const W = lv.rows[0].length, s = Math.max(3, Math.min(8, Math.floor(600 / W))), c = el('canvas', { class: 'ai-map', width: W * s, height: 12 * s, role: 'img', 'aria-label': 'Level map: ' + lv.name }), x = c.getContext('2d');
    const col = { solid: tok('--dim', '#a3add0'), hazard: tok('--bad', '#f2596b'), pickup: tok('--warn', '#e5b454'), enemy: tok('--mag', '#f0668a'), goal: tok('--go', '#3ecf8e'), player: tok('--ac', '#00d4ff'), scenery: tok('--line2', '#33406a') };
    x.fillStyle = tok('--void', '#05060d'); x.fillRect(0, 0, c.width, c.height);
    lv.rows.forEach((r, y) => [...r].forEach((ch, i) => { if (ch === '.') return; x.fillStyle = col[lg.kind[ch]] || col.scenery; const small = lg.kind[ch] === 'pickup'; x.fillRect(i * s + (small ? s * .25 : 0), y * s + (small ? s * .25 : 0), small ? s * .5 : s, small ? s * .5 : s); }));
    return c;
  }
  const levelPrompt = (v, lg) => `Design a side-scrolling platform level a beginner can finish. Rows are read top to bottom; row 0 is the sky. The player can jump 3 tiles up and 4 tiles across.\nLegend (one character per tile): "." empty, ${Object.entries(lg.map).map(([c, id]) => `"${c}" ${lg.name[c] || id} (${lg.kind[c] || 'tile'})`).join(', ')}.\nDifficulty: ${v.difficulty}. Width: ${v.width} tiles. Height: 12 rows.\nIdea: ${student(v.idea, 300)}\n\nShape:\n{"name":"", "theme":"grass|cave|ice|city|space|castle", "bg":["far id","mid id","near id"], "rows":["<exactly ${v.width} characters>", "... 12 rows ..."], "music":"<mood in three words>", "tip":"<one thing the student could change to make it theirs>"}\nRules: every row has exactly ${v.width} characters and uses only legend characters. Exactly one player start near the left with ground under it, exactly one goal near the right. No gap wider than 4 tiles and no step higher than 3.`;
  k.levelPrompt = levelPrompt;
  reg('game.level', 'world', 'Describe a 2D level', arg => { const lg = legend(); return flow({
    id: 'game.level', title: 'A level from a sentence', wide: true, need: ['game2d.applyLevel'], label: 'Building your level', applyLabel: 'Add as a new level',
    hint: 'Describe a side-scrolling level. You see a map first; after you add it, every tile is yours to repaint.',
    fields: [{ id: 'idea', label: 'Describe the level', placeholder: 'An ice cave with slippery jumps, three keys and a bat near the end', max: 300 },
      { id: 'difficulty', kind: 'choice', label: 'Difficulty', options: [['easy', 'Easy'], ['medium', 'Medium'], ['hard', 'Hard']], value: 'easy' },
      { id: 'width', kind: 'choice', label: 'Length', options: [['40', 'Short (40 tiles)'], ['80', 'Medium (80 tiles)'], ['120', 'Long (120 tiles)']], value: '40' }],
    prompt: v => levelPrompt({ ...v, width: V.int(v.width, 40, 120, 40) }, lg),
    check: (raw, v) => levelOf(raw, { width: V.int(v.width, 40, 120, 40) }, lg),
    preview: d => [el('h4', { class: 'ai-title' }, d.level.name), el('div', { class: 'ai-map-wrap' }, miniMap(d.level, lg)), el('p', { class: 'ai-meta' }, `${d.level.rows[0].length} x 12 tiles · ${d.level.theme}`), d.level.tip ? el('p', null, d.level.tip) : null, d.fixed.length ? el('p', { class: 'hint' }, 'Tidied: ' + d.fixed.join(', ') + '.') : null],
    apply: async d => {
      const r = await callApply('game2d.applyLevel', d.level, { as: 'new' }); if (!r.ok) return { error: r.note || 'The level could not be added.' };
      const fixes = [...new Set([...d.fixed, ...(r.fixed || [])])].slice(0, 4), music = d.level.music;
      return { where: 'world', summary: `Level "${d.level.name}" added.` + (fixes.length ? ' Repairs: ' + fixes.join(', ') + '.' : '') + ' Press Run to try it.', action: music && fn('sound.applyBeat') ? { label: 'Make matching music', fn: () => k.run('sound.beat', { idea: music + ' music for a platform game level' }) } : undefined };
    },
  }, arg); }, { when: c => !!(c.settings && c.settings.mode2d) || !!fn('game2d.applyLevel') });

  /* ============ Moved here unchanged in behaviour: world, whiteboard, story, characters, build map ============ */
  reg('world.build', 'world', 'Build a scene from words', async arg => {
    if (safe(() => ctx.settings.mode2d, false) && fn('game2d.applyLevel')) return k.run('game.level', arg);
    if (!needs('addAsset', 'listAssets')) return;
    const flat = !!safe(() => ctx.settings.mode2d, false), pool = V.arr(safe(() => ctx.listAssets(), []), 600).filter(a => a && typeof a.id === 'string' && (flat ? a.id.startsWith('sp_') : !a.id.startsWith('sp_')));
    const scenes = flat ? [] : await safe(async () => (await import('./stories.js')).SCENES.filter(s => !s.flat).map(s => ({ id: s.id, name: s.name })), []);
    return flow({
      id: 'world.build', title: 'Build a scene from your words', label: 'Choosing pieces', applyLabel: 'Place the pieces',
      hint: 'Claude chooses pieces from the asset library and places them. You can move, change or delete every piece afterward.',
      fields: [{ id: 'idea', label: 'Describe your scene', placeholder: flat ? 'A jumping game over spikes with coins in the sky' : 'A rooftop garden in a future city with a robot helper', max: 400 }], ok: 'Plan it',
      prompt: v => `You place objects for a student's ${flat ? '2D side-view' : '3D'} world. The student is a beginner.\nIdea: ${student(v.idea, 400)}\n\nAsset ids you may use (id then name): ${[...new Map(pool.map(a => [a.id, a.name])).entries()].map(([id, n]) => id + ' (' + n + ')').join(', ')}\n${flat ? '' : 'Scene ids: ' + scenes.map(s => s.id + ' (' + s.name + ')').join(', ') + '\n'}\nShape:\n{"scene": ${flat ? 'null' : '"<scene id or null>"'}, "objects": [{"id":"<asset id>","x":0,"y":0,"z":0,"name":"<short name>"}], "tip":"<one sentence suggesting what the student could do next, without doing it for them>"}\nRules: 8 to 18 objects. x between -14 and 14. ${flat ? 'z must be 0. y is height above the ground (0 to 6). Include exactly one sp_hero near x=-10, solid platforms to stand on, some sp_coin and one sp_flag.' : 'z between -14 and 14. y is 0 unless the thing should float. Do not stack things on the same spot. Include one player near the centre.'}`,
      check: raw => { raw = V.obj(raw); const objects = V.arr(raw.objects, 200).map(o => { o = V.obj(o); const def = pool.find(a => a.id === o.id); return def ? { id: def.id, x: V.num(o.x, -14, 14, 0), y: V.num(o.y, 0, 12, 0), z: flat ? 0 : V.num(o.z, -14, 14, 0), name: V.str(o.name, 28) || V.str(def.name, 28), def } : null; }).filter(Boolean).slice(0, 24); return objects.length ? { scene: scenes.some(s => s.id === raw.scene) ? raw.scene : '', objects, tip: V.str(raw.tip, 160) } : null; },
      preview: d => [d.scene ? el('p', { class: 'ai-meta' }, 'Scene: ' + (scenes.find(s => s.id === d.scene) || {}).name) : null, el('ul', { class: 'ai-chips-list' }, d.objects.map(o => el('li', { class: 'nx-chip' }, o.name))), d.tip ? el('p', null, d.tip) : null],
      apply: async d => {
        if (d.scene && fn('applyScene')) safe(() => ctx.applyScene(d.scene, { quiet: true }));
        let gotPlayer = safe(() => ctx.things().some(o => o.userData.role === 'player'), false), n = 0;
        for (const o of d.objects) { if (o.def.role === 'player') { if (gotPlayer) continue; gotPlayer = true; } if (safe(() => ctx.addAsset(o.id, { pos: [o.x, o.y + (Number(o.def.y) || 0), o.z], name: o.name }), null)) n++; }
        safe(() => ctx.select(null)); return n ? { summary: `${n} pieces placed. ${d.tip || 'Now make it yours.'}`, where: 'world' } : { error: 'No pieces could be placed.' };
      },
    }, arg);
  });
  reg('world.idea', 'world', 'A project idea', async () => {
    const flat = !!safe(() => ctx.settings.mode2d, false);
    const t = await oneShot('A project idea', 'Thinking of an idea', signal => text(`Suggest ONE small ${flat ? '2D game' : '3D world, story or game'} project a beginner student could build in about 30 minutes in a block-coding creative studio with characters, coins, goals, hazards, dialogue and scenes. Three short sentences: what to build, the first step, and one stretch challenge. No lists.`, { feature: 'world.idea', modelTier: 'quick', signal, label: 'Thinking of an idea' }));
    if (!t) return; const sh = answer('A project idea', [el('p', { class: 'ai-prose' }, V.str(t, 600))], V.str(t, 600));
    sh.foot.prepend(el('button', { type: 'button', onclick: () => { sh.close(); k.run('world.idea'); } }, ic('again'), 'Another idea'));
  });
  reg('board.notes', 'board', 'Sticky notes to get me thinking', arg => flow({
    id: 'board.notes', title: 'Sticky notes to get you thinking', label: 'Writing questions', tier: 'quick', applyLabel: 'Add to my whiteboard',
    ready: () => (fn('board.addNotes') || fn('board.add') ? '' : k.MSG.needs_newer),
    hint: 'Say what you are planning. You get questions on sticky notes, not answers: the ideas stay yours.',
    fields: [{ id: 'topic', label: 'What are you planning?', placeholder: 'A game about cleaning the ocean', max: 300 }],
    prompt: v => `A student is planning a creative project: ${student(v.topic, 300)}\nWrite 8 short sticky notes that are QUESTIONS or prompts to help the student think (who is it for, what happens, what could go wrong, what to build first). Do not design it for them.\n\nShape:\n{"notes":["<under 12 words>"]}`,
    check: raw => { const n = notesOfBoard(Array.isArray(raw) ? raw : V.obj(raw).notes); return n.length ? { notes: n } : null; },
    preview: d => el('ul', { class: 'ai-stickies' }, d.notes.map(n => el('li', { style: 'background:' + n.color }, n.text))),
    apply: async d => { const r = await addNotes(d.notes); return r.ok ? { summary: `${r.count || d.notes.length} sticky notes added to your whiteboard.`, where: 'board' } : { error: r.note || 'The notes could not be added.' }; },
  }, arg));
  async function addNotes(notes) {
    if (fn('board.addNotes')) return callApply('board.addNotes', notes);
    const add = fn('board.add'); if (!add) return { ok: false, note: k.MSG.needs_newer };
    let n = 0; notes.forEach((t, i) => { try { add({ t: 'note', x: -400 + (i % 4) * 200, y: -170 + Math.floor(i / 4) * 170, w: 180, h: 150, c: t.color, text: t.text }); n++; } catch (e) { /* skip one */ } }); return { ok: n > 0, count: n };
  }
  k.addNotes = addNotes;

  const entryOf = x => { x = V.obj(x); const keys = STORY_TYPES[x.type], name = V.str(x.name, 80); if (!keys || !name) return null; const f = V.obj(x.fields); return { type: x.type, name, fields: Object.fromEntries(keys.map(key => [key, V.str(f[key], 300)]).filter(([, v]) => v)), body: V.str(x.body, 900) }; };
  reg('story.starter', 'story', 'World starter', arg => flow({
    id: 'story.starter', title: 'AI world starter', ready: () => (fn('storyStudio.addMany') || fn('storyStudio.add') ? '' : k.MSG.needs_newer), label: 'Sketching a world', applyLabel: 'Add to my world', wide: true,
    hint: 'Describe your idea in a sentence or two. You get a few characters, places and a first chapter outline to rewrite in your own words.',
    fields: [{ id: 'idea', label: 'Your idea', placeholder: 'A floating city where music is used as money', max: 400 }], ok: 'Build a starter',
    prompt: v => `A student wants to build a story world from this idea: ${student(v.idea, 400)}\n\nShape:\n{"entries":[{"type":"char|place|item|group|event|lore|chapter","name":"<short name>","fields":{},"body":"<two or three sentences that mention other entries by exact name inside [[double brackets]]>"}]}\nField keys per type: ${JSON.stringify(STORY_TYPES)}.\nRules: 7 to 9 entries. Include at least two characters, two places, one event with a numeric "when", and one chapter. Leave room for the student's own ideas.`,
    check: raw => { const seen = new Set(), e = V.arr(Array.isArray(raw) ? raw : V.obj(raw).entries, 40).map(entryOf).filter(x => x && !seen.has(x.name.toLowerCase()) && seen.add(x.name.toLowerCase())).slice(0, 9); return e.length ? { entries: e } : null; },
    preview: d => el('ul', { class: 'ai-entries' }, d.entries.map(e => el('li', null, el('small', null, e.type), el('b', null, e.name), el('span', null, e.body)))),
    apply: async d => { if (fn('storyStudio.addMany')) { const r = await callApply('storyStudio.addMany', d.entries); return r.ok ? { summary: `${r.count || d.entries.length} entries added to your world. Change anything you like.`, where: 'story' } : { error: r.note || 'The entries could not be added.' }; } let n = 0; for (const e of d.entries) { if (safe(() => ctx.storyStudio.add(e.type, e.name, { fields: e.fields, body: e.body }), null)) n++; } return n ? { summary: `${n} entries added to your world. Change anything you like.`, where: 'story' } : { error: 'The entries could not be added.' }; },
  }, arg));
  reg('story.expand', 'story', 'Ideas for this entry', arg => { const cur = safe(() => { const id = (arg && arg.arg) || (ctx.storyStudio.current && ctx.storyStudio.current().id); const e = ctx.storyStudio.state.entries.find(x => x.id === id); return e ? { id: e.id, type: e.type, name: e.name, fields: e.fields, body: e.body } : null; }, null); const keys = cur ? STORY_TYPES[cur.type] : null; return flow({
    id: 'story.expand', title: 'Ideas for this entry', need: ['storyStudio.update'], label: 'Thinking about your entry', tier: 'quick', applyLabel: 'Add to my entry', again: true,
    ready: () => (cur && keys ? '' : 'Pick an entry in Story & World first.'),
    prompt: () => `Suggest details for one entry in a student's story world. Do not replace what the student already wrote.\nEntry type: ${cur.type}. Name: ${student(cur.name, 80)}\nWhat the student wrote so far: ${student(JSON.stringify(V.obj(cur.fields)) + ' ' + String(cur.body || ''), 900)}\nOther entries in the world: ${student(safe(() => ctx.storyStudio.state.entries.filter(x => x.id !== cur.id).slice(0, 30).map(x => x.type + ': ' + x.name).join('; '), ''), 600)}\n\nShape:\n{"fields": {${keys.map(key => `"${key}":"<short text>"`).join(', ')}}, "ideas": ["<three short what-if ideas, one sentence each, that mention other entries by exact name where it fits>"]}`,
    check: raw => { raw = V.obj(raw); const f = V.obj(raw.fields), fields = Object.fromEntries(keys.map(key => [key, V.str(f[key], 300)]).filter(([key, v]) => v && !V.str(V.obj(cur.fields)[key], 10))), ideas = V.arr(raw.ideas, 6).map(i => V.str(i, 240)).filter(Boolean).slice(0, 3); return Object.keys(fields).length || ideas.length ? { fields, ideas } : null; },
    preview: d => [Object.keys(d.fields).length ? el('ul', { class: 'ai-entries' }, Object.entries(d.fields).map(([key, v]) => el('li', null, el('small', null, key), el('span', null, v)))) : null, el('ul', { class: 'ai-ideas' }, d.ideas.map(i => el('li', null, i)))],
    note: 'These are suggestions. Only empty fields are filled; your own words stay.',
    apply: async d => { const r = await callApply('storyStudio.update', cur.id, { fields: d.fields, appendBody: d.ideas.length ? 'Ideas to try:\n' + d.ideas.map(i => '- ' + i).join('\n') : '' }); return r.ok ? { summary: 'Ideas added to ' + V.str(cur.name, 60) + '.', where: 'story' } : { error: r.note || 'The entry could not be changed.' }; },
  }, arg); });

  reg('char.starter', 'chars', 'Character starter', arg => flow({
    id: 'char.starter', title: 'Start a character with AI', need: ['characters.add', 'characters.update'], label: 'Designing a character', applyLabel: 'Make the character', wide: true,
    hint: 'Describe them in a sentence. You get a first draft of their personality, arc and storyline. You do the drawing and change anything you like.',
    fields: [{ id: 'who', label: 'Who is this character?', placeholder: 'A shy robot mechanic who secretly builds wings for her little brother', max: 400 }],
    prompt: v => `A student is designing a character for a story: ${student(v.who, 400)}\n\nShape:\n{"name":"", "role":"Protagonist|Antagonist|Mentor|Sidekick|Rival|Supporting", "archetype":"${ARCHES.join('|')}", "traits":"<3 or 4 words, comma separated>", "strength":"", "flaw":"", "want":"", "fear":"", "look":"<silhouette, shapes, clothes, one memorable detail>", "voice":"", "backstory":"<2 sentences>", "palette":["#rrggbb x 4"], "arcType":"positive|negative|flat", "arcStart":"", "arcTurn":"", "arcEnd":"", "beats":["<4 short sentences: their storyline>"]}`,
    check: raw => { const j = V.obj(raw), name = V.str(j.name, 80); if (!name) return null; return { name, fields: { role: V.str(j.role, 80), want: V.str(j.want, 600), fear: V.str(j.fear, 600), look: V.str(j.look, 600), voice: V.str(j.voice, 160) }, design: { archetype: V.one(j.archetype, ARCHES, ''), traits: V.str(j.traits, 160), strength: V.str(j.strength, 120), flaw: V.str(j.flaw, 120), backstory: V.str(j.backstory, 1200), arc: { type: V.one(j.arcType, ['positive', 'negative', 'flat'], ''), start: V.str(j.arcStart, 600), turn: V.str(j.arcTurn, 600), end: V.str(j.arcEnd, 600) }, palette: V.arr(j.palette, 8).map(c => V.hex(c)).filter(Boolean), beats: V.arr(j.beats, 8).map(b => V.str(b, 240)).filter(Boolean) } }; },
    preview: d => [el('h4', { class: 'ai-title' }, d.name), el('p', { class: 'ai-meta' }, [d.fields.role, d.design.archetype, d.design.traits].filter(Boolean).join(' · ')), d.design.palette.length ? el('span', { class: 'ai-swatches' }, d.design.palette.map(c => el('i', { style: 'background:' + c }))) : null,
      el('ul', { class: 'ai-entries' }, [['Wants', d.fields.want], ['Fears', d.fields.fear], ['Look', d.fields.look], ['Backstory', d.design.backstory]].filter(x => x[1]).map(([a, b]) => el('li', null, el('small', null, a), el('span', null, b)))), d.design.beats.length ? el('ol', { class: 'ai-ideas' }, d.design.beats.map(b => el('li', null, b))) : null],
    apply: async d => { const e = safe(() => ctx.characters.add(d.name), null); if (!e || !e.id) return { error: 'The character could not be made.' }; const r = await callApply('characters.update', e.id, { ...d.fields, archetype: d.design.archetype, traits: d.design.traits, strength: d.design.strength, flaw: d.design.flaw, backstory: d.design.backstory, palette: d.design.palette, arcType: d.design.arc.type, arcStart: d.design.arc.start, arcTurn: d.design.arc.turn, arcEnd: d.design.arc.end, beats: d.design.beats }); return r.ok ? { summary: d.name + ' is ready. Now sketch them.', where: 'chars' } : { error: r.note || 'The character was made, but the details could not be filled in.' }; },
  }, arg));
  reg('char.coach', 'chars', 'Story coach', async arg => {
    const id = (arg && typeof arg.arg === 'string' && arg.arg) || safe(() => (ctx.characters.current ? ctx.characters.current().id : document.querySelector('#chardesign .cd-cast button.on').dataset.id), ''), list = safe(() => ctx.characters.list, []), e = list.find(c => c.id === id);
    if (!e) { toast('Add or pick a character first.'); return; }
    const d = V.obj(e.design), F = V.obj(e.fields), others = list.filter(x => x !== e).slice(0, 12).map(x => V.str(x.name, 40) + ' (' + (V.str(V.obj(x.fields).role, 40) || 'no role') + ')').join(', ') || 'none yet';
    const tips = await oneShot('Story coach', 'Reading ' + (V.str(e.name, 40) || 'your character'), async signal => { const raw = await json(`You are a friendly story coach for a student designing a character.\nCharacter: ${student(JSON.stringify({ name: e.name, role: F.role, archetype: d.archetype, traits: d.traits, strength: d.strength, flaw: d.flaw, want: F.want, fear: F.fear, look: F.look, voice: F.voice, backstory: d.backstory, arc: d.arc, storyline: V.arr(d.beats, 8).map(b => V.obj(b).text) }), 2500)}\nOther characters in the cast: ${student(others, 500)}\nGive exactly 3 short suggestions that make this character stronger and teach one storytelling idea each (for example want versus need, a flaw that causes trouble, contrast with another character, a silhouette you can recognise, a turning point caused by a choice). Name the idea, then say what to try.\n\nShape:\n{"tips":[{"idea":"","tip":""}]}`, { feature: 'char.coach', modelTier: 'quick', signal, label: 'Reading your character' }); const t = V.arr(Array.isArray(raw) ? raw : V.obj(raw).tips, 6).map(x => ({ idea: V.str(V.obj(x).idea, 80), tip: V.str(V.obj(x).tip, 400) })).filter(x => x.tip).slice(0, 3); if (!t.length) throw mkErr('bad_shape'); return t; });
    if (tips) answer('Story coach: ' + (V.str(e.name, 40) || 'your character'), [el('ol', { class: 'ai-ideas' }, tips.map(x => el('li', null, el('b', null, x.idea), el('p', null, x.tip))))], tips.map(x => x.idea + '. ' + x.tip).join(' '));
  });
  reg('buildmap.hint', 'world', 'A hint for my Build Map', async () => {
    const m = safe(() => ctx.project.buildmap, null); if (!m) { toast('Make a Build Map first, then ask for a hint.'); return; }
    const steps = safe(() => [...V.arr(m.units, 30).flatMap((u, ui) => [...(u.build ? [[`u${ui}b`, 'Build: ' + u.build]] : []), ...V.arr(u.steps, 30).map((s, si) => [`u${ui}s${si}`, s])]), ...V.arr(m.sprints, 30).map((s, i) => [`sp${i}`, `Sprint ${i + 1}: ${s}`])], []);
    const t = await oneShot('A hint for your next step', 'Reading your Build Map', signal => text(`You are a build coach inside a beginner 2D/3D creation studio. You teach; you never do the work for the student and never write finished code.\nThe studio has: an Assets panel (click an asset to add it), Scenes (whole backgrounds), shape tools (Hole, Group, Align), Materials, an Inspector, an Animate tab (keyframes), Blocks, JavaScript and Vibe (plain-sentence code) tabs, a Story tab (beats and choices), Run, Present, Share and Multiplayer.\nThe student's Build Map: ${student(`Title: ${V.str(m.title, 120)}\nGoal: ${V.str(m.goal, 300)}\nSteps:\n${steps.slice(0, 40).map(([key, s]) => `[${m.done && m.done[key] ? 'x' : ' '}] ${V.str(s, 160)}`).join('\n')}`, 2500)}\nTheir world currently contains: ${safe(() => ctx.things().slice(0, 40).map(o => o.name).join(', '), '') || 'nothing yet'}.\nGive ONE small next step for the first unchecked item, in at most 3 short sentences, naming the exact studio button or tab to use. If their step names a tool outside this studio (for example Tinkercad, Scratch, Onshape, Blender), say how to do the same idea here.`, { feature: 'buildmap.hint', modelTier: 'quick', signal, label: 'Reading your Build Map' }));
    if (!t) return; const hint = V.str(t, 600); if (fn('buildMap.setHint')) safe(() => ctx.buildMap.setHint(hint));
    answer('Your next step', [el('p', { class: 'ai-prose' }, hint)], hint);
  }, { when: c => !!(c.project && c.project.buildmap) });

  /* ============ Owner additions: Pre-Production start (O4), Sound + Video in sync (O2), Post-Production (O5), Video words (O7) ============ */
  // The text a button points at: data-ai-from="<selector>" (searched upward from the button), else data-ai-arg.
  const fromEl = arg => { const b = arg && arg.el; let t = ''; if (b && b.getAttribute) { const sel = b.getAttribute('data-ai-from'); if (sel) { try { for (let p = b.parentElement; p && !t; p = p.parentElement) { const m = p.querySelector(sel); if (m) t = String(m.value ?? m.textContent ?? ''); } } catch (e) { /* bad selector */ } } } const a = arg && typeof arg.arg === 'string' ? arg.arg : ''; if (!t && /^[#.][\w-]+$/.test(a)) { const m = safe(() => document.querySelector(a), null); if (m) return V.str(m.value ?? m.textContent, 400); return ''; } return V.str(t || a || (arg && arg.idea), 400); };
  const todosOf = v => V.arr(v, 40).map(t => V.str(typeof t === 'string' ? t : V.obj(t).text, 120)).filter(Boolean).slice(0, 8);
  async function addTodos(todos) {   // the Pre-Production checklist when the studio has one; sticky notes on the whiteboard otherwise
    if (fn('plan.addTodos')) return callApply('plan.addTodos', todos.map(text => ({ text })));
    const r = await addNotes(todos.map((text, i) => ({ text: 'To do: ' + text, color: NOTE_COLORS[i % NOTE_COLORS.length] }))); return { ...r, asNotes: true };
  }
  reg('plan.fromIdea', ['board', 'storyboard', 'story', 'chars', 'script', 'plan'], 'Start from an idea', arg => flow({
    id: 'plan.fromIdea', title: 'Start from an idea', wide: true, label: 'Drafting your plan',
    hint: 'One sentence in, a plan out: an outline script, a shot list and a to-do list. All of it is a draft for you to change.',
    preset: a => { const idea = fromEl(a); return idea ? { idea, len: '1 minute', kind: 'Short film' } : null; },
    fields: [{ id: 'idea', label: 'What do you want to make?', placeholder: 'A short film about a robot who learns to paint', max: 400 },
      { id: 'kind', kind: 'choice', label: 'It is a', options: ['Short film', 'Animation', 'Game', 'Music video', 'Poster campaign', 'Podcast or song'].map(t => [t, t]), value: 'Short film' },
      { id: 'len', kind: 'choice', label: 'Length', options: [['30 seconds', '30 seconds'], ['1 minute', '1 minute'], ['2 minutes', '2 minutes']], value: '1 minute' }], ok: 'Plan it',
    prompt: v => `Draft a pre-production plan for a student to rewrite. Project type: ${v.kind}. Length: ${v.len}.\nIdea: ${student(v.idea, 400)}\nCharacters the student already has: ${cast() || 'none yet'}.\n\nShape:\n{"title":"", "logline":"<25 words or fewer>", "lines":[{"type":"scene|action|character|paren|dialogue|transition","text":""}], "shots":[${SHOT_SHAPE}], "todos":["<one small task the student does next, under 12 words>"]}\nLimits: 10 to 24 lines, 5 to 8 shots, dur 2 to 6, 4 to 6 todos in the order to do them. A "character" line is only the NAME in capitals and is followed by a "dialogue" line. Todos are things the student does (draw, record, choose, ask), never things you did.`,
    check: raw => { raw = V.obj(raw); const lines = linesOf(raw.lines, 24), shots = shotsOf(raw.shots), todos = todosOf(raw.todos); return lines.length || shots.length || todos.length ? { title: V.str(raw.title, 80), logline: V.str(raw.logline, 200), lines, shots, todos } : null; },
    preview: (d, st) => {
      const can = { script: !!fn('script.setLines') && d.lines.length > 0, board: !!(fn('storyboard.addMany') || fn('storyboard.add')) && d.shots.length > 0, todo: !!(fn('plan.addTodos') || fn('board.addNotes') || fn('board.add')) && d.todos.length > 0 };
      Object.assign(st, can);
      const tick = (key, label) => el('label', { class: 'ai-tick' }, el('input', { type: 'checkbox', checked: can[key], disabled: !can[key], onchange: e => { st[key] = e.target.checked; } }), label + (can[key] ? '' : ' (not in this version)'));
      return [d.title ? el('h4', { class: 'ai-title' }, d.title) : null, d.logline ? el('p', { class: 'ai-logline' }, d.logline) : null,
        el('div', { class: 'ai-two ai-three' }, el('section', null, tick('script', `Script (${d.lines.length} lines)`), scriptLinesView(d.lines)), el('section', null, tick('board', `Storyboard (${d.shots.length} shots)`), shotsView(d.shots)), el('section', null, tick('todo', `To-do list (${d.todos.length})`), el('ol', { class: 'ai-ideas' }, d.todos.map(t => el('li', null, t)))))];
    },
    applyLabel: 'Add to my project',
    apply: async (d, st) => {
      if (!st.script && !st.board && !st.todo) return { error: 'Tick at least one part to add.' };
      const done = [];
      if (st.script) { const r = await callApply('script.setLines', d.lines, { mode: 'append' }); if (!r.ok) return { error: r.note || 'The script could not be changed.' }; done.push('a script outline'); }
      if (st.board) { const r = await addShots(d.shots); if (!r.ok) return { error: r.note || 'The shots could not be added.' }; done.push(`${r.count || d.shots.length} shots`); }
      if (st.todo) { const r = await addTodos(d.todos); if (r.ok) done.push(r.asNotes ? 'to-do notes on your whiteboard' : 'a to-do list'); }
      return { summary: 'Your plan has ' + done.join(', ') + '. Rewrite it in your own words.', where: st.script ? 'script' : st.board ? 'storyboard' : 'board' };
    },
  }, arg), { global: true, hint: 'A script outline, shots and a to-do list' });

  const tempo = () => V.num(safe(() => ctx.transport.bpm, 0) || safe(() => ctx.project.song.bpm, 0), 40, 240, 0);
  const videoLen = () => V.num(safe(() => ctx.video.total(), 0) || safe(() => ctx.transport.duration, 0), 0, 36000, 0);
  reg('video.cutToBeat', ['video', 'sound'], 'Cut to the beat', arg => { const bpm = tempo(), total = videoLen(), beat = bpm ? 60 / bpm : 0, marks = fn('video.addMarkers'); return flow({
    id: 'video.cutToBeat', title: 'Cut to the beat', label: 'Listening for cut points',
    ready: () => (!bpm ? 'Make a song in Sound first, so there is a beat to cut to.' : total < beat * 4 ? 'Put some clips on your Video timeline first.' : ''),
    prompt: () => `Suggest where a student could cut their video so the cuts land on the beat of their song. Tempo: ${bpm} bpm, so a beat is ${beat.toFixed(3)} seconds and a bar of four beats is ${(beat * 4).toFixed(3)} seconds. The video is ${total.toFixed(1)} seconds long.\nVideo timeline: ${student(safe(() => String(ctx.video.summary()), 'not known'), 1500)}\nSong: ${student(safe(() => String(ctx.sound.summary()), 'not known'), 800)}\n\nShape:\n{"cuts":[{"at":0.0,"why":"<a few words: what changes here>"}]}\nRules: 4 to 12 cuts, each on a beat (a multiple of ${beat.toFixed(3)} s), most on the first beat of a bar, between 1 second and the end. Prefer places near where clips already change.`,
    check: raw => { const seen = new Set(), cuts = V.arr(V.obj(raw).cuts, 60).map(c => { c = V.obj(c); const n = Math.round(V.num(c.at, 0, total, -1) / beat); const at = Math.round(n * beat * 100) / 100; return n > 0 && at < total - .2 && !seen.has(n) && seen.add(n) ? { at, beat: n, why: V.str(c.why, 80) } : null; }).filter(Boolean).sort((a, b) => a.at - b.at).slice(0, 16); return cuts.length ? { cuts } : null; },
    preview: d => [el('p', { class: 'ai-meta' }, `${bpm} bpm · every time below is exactly on a beat`), el('ol', { class: 'ai-cards' }, d.cuts.map(c => el('li', null, el('small', null, c.at.toFixed(2) + ' s · bar ' + (Math.floor(c.beat / 4) + 1) + ', beat ' + (c.beat % 4 + 1)), el('span', null, c.why || 'Cut here'))))],
    note: marks ? 'Markers are added to your timeline. You make the cuts.' : 'Use these times as a guide: move the playhead to each one and split.',
    applyLabel: 'Add markers', apply: marks ? async d => { const r = await callApply('video.addMarkers', d.cuts.map(c => ({ t: c.at, label: c.why || 'Beat cut' }))); return r.ok ? { summary: `${r.count || d.cuts.length} beat markers added to your timeline.`, where: 'video' } : { error: r.note || 'The markers could not be added.' }; } : null,
  }, arg); });
  reg('sound.score', ['sound', 'video'], 'Score this video', arg => flow({
    id: 'sound.score', title: 'Score this video', need: ['sound.applyBeat'], label: 'Reading your video', applyLabel: 'Put it in a pattern',
    ready: () => (videoLen() > 0 || hasScript() ? '' : 'Add clips to your Video timeline or write a script first, so there is something to score.'),
    prompt: () => `Suggest starting music for a student's video: a mood, a tempo and a 16-step loop that fits it.\nVideo timeline: ${student(safe(() => String(ctx.video.summary()), 'not known'), 1500)}\nScript: ${student(safe(() => ctx.script.text(), ''), 1200)}\n\nShape:\n{"mood":"<three words>", "beat":${BEAT_SHAPE}}\nRules: bpm 70 to 140. Rows count up the scale from the root; 0 is lowest. 4 to 10 lead notes, 2 to 6 bass notes. "why" says how the music fits the picture.`,
    check: raw => { raw = V.obj(raw); const b = beatOf(raw.beat || raw); return b ? { ...b, mood: V.str(raw.mood, 60) } : null; },
    preview: d => [d.mood ? el('h4', { class: 'ai-title' }, d.mood) : null, beatGrid(d), el('p', { class: 'ai-meta' }, `${d.bpm} bpm · ${d.scale} · ${d.lead}`), d.why ? el('p', null, d.why) : null, listen(d.leadNotes)],
    apply: async d => { const r = await callApply('sound.applyBeat', d, { pattern: 'new' }); return r.ok ? { summary: 'A starting score is in your song. Change it until it fits your film.', where: 'sound' } : { error: r.note || 'The music could not be added.' }; },
  }, arg));

  // Post-Production. C's panel may publish what is being exported (ctx.post.current() → { id, name, kind, studio }) and
  // take the words back (ctx.post.setMeta); without those the suggestions are shown for the student to copy by hand.
  const postItem = () => { const it = V.obj(safe(() => ctx.post.current(), null)); return { id: V.str(it.id, 80), name: V.str(it.name, 80), kind: V.str(it.kind, 20), studio: V.one(it.studio, STUDIOS, '') }; };
  const task = () => { const t = V.obj(safe(() => ctx.tasks.current(), null) || safe(() => ctx.classHub.current, null)); const rub = t.rubric; return { title: V.str(t.title || t.name, 120), brief: V.str(t.brief || t.description || t.text, 800), rubric: V.str(Array.isArray(rub) ? rub.map(r => (typeof r === 'string' ? r : [V.obj(r).name, V.obj(r).description || V.obj(r).text].filter(Boolean).join(': '))).join('\n') : rub, 1500) }; };
  reg('post.describe', '*', 'Title, description and tags', arg => { const it = postItem(), set = fn('post.setMeta'); return flow({
    id: 'post.describe', title: 'Title, description and tags', label: 'Describing your work', tier: 'quick',
    prompt: () => `Suggest a title, a short description and tags for work a student is about to export or turn in. Describe only what is really in the project.\n${it.name ? `The item: ${student(it.name + (it.kind ? ' (' + it.kind + ')' : ''), 120)}\n` : ''}The project: ${student(summary(it.studio || null, 2500), 2500)}\n\nShape:\n{"title":"<max 8 words>", "description":"<two sentences, in the student's voice, about what it is and how it was made>", "tags":["<4 to 6 short lowercase tags: pathway, studio, subject, technique>"]}`,
    check: raw => { raw = V.obj(raw); const title = V.str(raw.title, 80), description = V.str(raw.description, 400), tags = [...new Set(V.arr(raw.tags, 20).map(t => V.str(t, 24).toLowerCase().replace(/[^a-z0-9 -]/g, '').trim()).filter(Boolean))].slice(0, 6); return title || description ? { title, description, tags } : null; },
    preview: (d, st) => { const t = el('input', { class: 'ai-input', type: 'text', maxlength: 80, 'aria-label': 'Title', value: d.title }), ds = el('textarea', { class: 'ai-input', rows: 3, maxlength: 400, 'aria-label': 'Description', value: d.description }), tg = el('input', { class: 'ai-input', type: 'text', maxlength: 160, 'aria-label': 'Tags, separated by commas', value: d.tags.join(', ') }); st.read = () => ({ title: t.value.trim().slice(0, 80), description: ds.value.trim().slice(0, 400), tags: tg.value.split(',').map(x => x.trim().slice(0, 24)).filter(Boolean).slice(0, 8) }); return el('div', { class: 'ai-form' }, el('label', { class: 'ai-field' }, el('span', null, 'Title'), t), el('label', { class: 'ai-field' }, el('span', null, 'Description'), ds), el('label', { class: 'ai-field' }, el('span', null, 'Tags'), tg)); },
    note: set ? 'Change the words here first if you like. They are yours to sign off.' : 'Change the words, then copy them into your export or task.',
    applyLabel: 'Use these', apply: set ? async (d, st) => { const r = await callApply('post.setMeta', st.read(), it.id || undefined); return r.ok ? { summary: 'Title, description and tags filled in. Check them before you turn in.' } : { error: r.note || 'The words could not be filled in.' }; } : null,
  }, arg); }, { global: true, hint: 'Words for your export or turn-in' });
  function showRubric(r, panel) {
    const tone = { yes: 'ok', almost: 'warn', 'not yet': 'info' }[r.ready] || 'info', label = { yes: 'Looks ready to turn in', almost: 'Almost ready', 'not yet': 'Keep going' }[r.ready] || 'Keep going';
    panel.body.replaceChildren(el('div', { class: 'ai-crit-head' }, el('span', { class: 'nx-chip', 'data-tone': tone }, label)), r.note ? el('p', null, r.note) : null,
      el('h4', { class: 'ai-glow-h' }, 'Shown in your work'), el('ul', { class: 'ai-crit ai-glows' }, r.met.length ? r.met.map(m => el('li', null, el('p', null, el('b', null, m.criterion)), m.evidence ? el('p', { class: 'ai-why' }, m.evidence) : null)) : el('li', null, el('p', { class: 'hint' }, 'Nothing could be matched yet.'))),
      el('h4', { class: 'ai-grow-h' }, 'Not shown yet'), el('ul', { class: 'ai-crit ai-grows' }, r.missing.length ? r.missing.map(m => el('li', null, el('p', null, el('b', null, m.criterion)), m.try ? el('p', { class: 'ai-try' }, el('i', null, 'Try: '), m.try) : null, el('div', { class: 'ai-crit-row' }, m.where ? el('button', { type: 'button', class: 'ai-there', onclick: () => goTo(m.where) }, 'Take me there', ic('go')) : null, sayBtn([m.criterion, m.try].filter(Boolean).join('. '))))) : el('li', null, el('p', { class: 'hint' }, 'Every part of the rubric shows in your work.'))),
      el('p', { class: 'hint' }, 'This check reads your project as text, not the pictures or sound, and it is not a grade. Your teacher decides.'));
  }
  reg('post.rubric', '*', 'Check against the rubric', async arg => {
    let t = task(); if (!t.rubric && !t.brief) { const list = V.arr(await Promise.resolve(safe(() => ctx.tasks.list(), [])).catch(() => []), 50), want = arg && typeof arg.arg === 'string' ? arg.arg : '', one = V.obj(list.find(x => x && x.id === want) || list.find(x => x && (x.rubric || x.brief))); t = { title: V.str(one.title, 120), brief: V.str(one.brief, 800), rubric: V.str(Array.isArray(one.rubric) ? one.rubric.join('\n') : one.rubric, 1500) }; }
    const sh = sheet({ title: 'Check before you turn in' });
    let rubric = t.rubric || t.brief;
    if (!rubric) { const v = await form(sh, { hint: 'Paste or say what the task asks for. Each line is checked against your project.', fields: [{ id: 'rubric', label: 'The task or rubric', placeholder: 'Has a title card. Tells a story with a beginning, middle and end. Uses at least three shot sizes.', max: 1500, rows: 5 }], ok: 'Check my work', need: 'Paste or say what the task asks for first.' }); if (!v) { sh.close(); return; } rubric = v.rubric; }
    const r = await generate(sh, { label: 'Checking your work', feature: 'post.rubric', modelTier: 'default',
      prompt: () => `Check a student's project against their task before they turn it in. Be specific and kind. Do not grade or score. If the project text cannot show a criterion (for example how a picture looks), put it under missing with a way to check it themselves.\n${t.title ? 'Task: ' + student(t.title, 120) + '\n' : ''}Rubric or brief: ${student(rubric, 1500)}\nThe project: ${student(summary(null, 3500), 3500)}\n\nShape:\n{"ready":"yes|almost|not yet", "note":"<one encouraging sentence>", "met":[{"criterion":"","evidence":"<where it shows in the project>"}], "missing":[{"criterion":"","try":"<one action the student can do now>","where":"<studio id>"}]}\nStudio ids: ${STUDIOS.join(', ')}. At most 6 items in each list.`,
      check: raw => { raw = V.obj(raw); const met = V.arr(raw.met, 12).map(m => ({ criterion: V.str(V.obj(m).criterion, 160), evidence: V.str(V.obj(m).evidence, 240) })).filter(m => m.criterion).slice(0, 6), missing = V.arr(raw.missing, 12).map(m => ({ criterion: V.str(V.obj(m).criterion, 160), try: V.str(V.obj(m).try, 240), where: V.one(V.obj(m).where, STUDIOS, '') })).filter(m => m.criterion).slice(0, 6); return met.length || missing.length ? { ready: V.one(raw.ready, ['yes', 'almost', 'not yet'], missing.length ? 'almost' : 'yes'), note: V.str(raw.note, 200), met, missing } : null; } });
    sh.close(); if (r) showRubric(r, side({ title: 'Rubric check' }));
  }, { global: true, hint: 'See what the task asks for that is not shown yet' });

  // Video words (O7). Claude cannot hear audio here, so a transcript always starts from words the student types, says or
  // already wrote in the Script. Word times are estimated from word length and marked as such; the student nudges them.
  function estimateWords(words, start = 0, dur = 0) {
    const w = String(words || '').replace(/\s+/g, ' ').trim().split(' ').filter(Boolean).slice(0, 2000); if (!w.length) return { words: [], estimated: true };
    const cost = x => x.replace(/[^\p{L}\p{N}]/gu, '').length + 2 + (/[.!?]$/.test(x) ? 4 : /[,;:]$/.test(x) ? 2 : 0), sum = w.reduce((a, x) => a + cost(x), 0), len = dur > 0 ? dur : sum * .065; let t = +start || 0;
    return { estimated: true, words: w.map(x => { const d = len * cost(x) / sum, o = { w: x.slice(0, 40), t: Math.round(t * 100) / 100, d: Math.round(d * 100) / 100 }; t += d; return o; }) };
  }
  ctx.ai.estimateWords = estimateWords;   // plain maths, works with or without Claude
  reg('video.transcript', 'video', 'Transcript for this clip', async arg => {
    if (!needs('video.setTranscript')) return;
    const clip = V.obj(safe(() => ctx.video.selected(), null)), sh = sheet({ title: 'Transcript for this clip' });
    const v = await form(sh, { hint: 'Type or say the words spoken in this clip. Claude cannot listen to the clip, so word times are estimated and you can nudge them on the timeline.', fields: [{ id: 'words', label: 'Words spoken in the clip', max: 2000, rows: 5, placeholder: 'What is said, word for word' }], ok: 'Make the transcript', need: 'Type or say the words first.' });
    sh.close(); if (!v) return;
    const tr = estimateWords(v.words, V.num(clip.start, 0, 36000, 0), V.num(clip.dur, 0, 36000, 0)), r = await callApply('video.setTranscript', V.str(arg && arg.arg, 80) || V.str(clip.id, 80) || null, tr);
    if (r.ok) applied('video.transcript', 'video', `Transcript added (${tr.words.length} words, times estimated).`); else toast(r.note || 'The transcript could not be added.');
  }, { needs: 'none', when: () => !!fn('video.setTranscript') });
  const tagsRun = arg => { const items = safe(() => V.arr(ctx.library.list({}), 200).map(i => ({ id: V.str(V.obj(i).id, 80), name: V.str(V.obj(i).name, 60), kind: V.str(V.obj(i).kind, 12), from: V.str(V.obj(i).from, 20) })).filter(i => i.id && i.name).slice(0, 40), []), set = fn('library.setTags'); return flow({
    id: 'video.tags', title: 'Suggest tags for my clips', label: 'Sorting your clips', tier: 'quick',
    ready: () => (items.length ? '' : 'There is nothing in your asset tray to tag yet.'),
    prompt: () => `Suggest keyword tags so a student can sort the items in their asset tray into bins. Use only what each name and kind tells you. Tag subjects, places, colours, moods and uses only: never tag a person, a face, a name, an age or anything that identifies someone.\nItems (number, kind, studio, name): ${student(items.map((i, n) => `${n + 1}. ${i.kind} from ${i.from || 'project'}: ${i.name}`).join('\n'), 2500)}\n\nShape:\n{"items":[{"n":1,"tags":["<1 to 3 short lowercase tags such as b-roll, dialogue, title, music, effect, character, background>"]}]}`,
    check: raw => { const out = V.arr(V.obj(raw).items, 80).map(x => { x = V.obj(x); const it = items[V.int(x.n, 1, items.length, 0) - 1], tags = [...new Set(V.arr(x.tags, 6).map(t => V.str(t, 20).toLowerCase().replace(/[^a-z0-9 -]/g, '').trim()).filter(Boolean))].slice(0, 3); return it && tags.length ? { id: it.id, name: it.name, tags } : null; }).filter(Boolean); return out.length ? { items: out } : null; },
    preview: d => el('ul', { class: 'ai-entries' }, d.items.map(i => el('li', null, el('b', null, i.name), el('span', { class: 'ai-chips-list' }, i.tags.map(t => el('i', { class: 'nx-chip' }, t)))))),
    note: set ? 'Tags help you find clips in the tray. You can change them there.' : 'Use these as names for your own bins.',
    applyLabel: 'Tag them', apply: set ? async d => { let n = 0; for (const i of d.items) { const r = await callApply('library.setTags', i.id, i.tags); if (r.ok) n++; } return n ? { summary: `${n} items tagged in your asset tray.` } : { error: 'The tags could not be saved.' }; } : null,
  }, arg); };
  reg('video.tags', ['video', 'sound'], 'Suggest tags for my clips', tagsRun, { when: () => !!fn('library.list') });
  reg('art.tags', ['art', 'design'], 'Suggest tags for my pictures', tagsRun, { when: () => !!fn('library.list') });

  /* ============ Art and Design finishing (O8): recolour palettes and adjustment presets. Pictures are never sent. ============ */
  const palettesOf = raw => V.arr(V.obj(raw).palettes, 10).map(x => { x = V.obj(x); const c = V.arr(x.colors, 5).map(h => V.hex(h)); return c.length === 5 && c.every(Boolean) ? { name: V.str(x.name, 40) || 'Palette', colors: c, why: V.str(x.why, 140) } : null; }).filter(Boolean).slice(0, 3);
  reg('art.palette', 'art', 'Palettes to recolour with', arg => { const set = fn('art.recolor'); return flow({
    id: 'art.palette', title: 'Palettes to recolour with', label: 'Mixing palettes', tier: 'quick',
    hint: 'Describe the mood you want. You get three palettes; pick one to recolour your artwork in one step.',
    fields: [{ id: 'brief', label: 'Mood or subject', placeholder: 'Warm sunset, a little spooky', max: 200 }],
    prompt: v => `Suggest three colour palettes a student could recolour their artwork with.\nBrief: ${student(v.brief, 200)}\n\nShape:\n{"palettes":[{"name":"","colors":["#darkest","#dark","#middle","#light","#lightest"],"why":"<one short sentence>"}]}\nRules: exactly three palettes, five 6-digit hex colours each, ordered dark to light with clear steps between them.`,
    check: raw => { const p = palettesOf(raw); p.forEach(x => x.colors.sort((a, b) => lum(a) - lum(b))); return p.length ? { palettes: p } : null; },
    preview: (d, st) => pickList(d.palettes, st, p => [el('span', { class: 'ai-swatches', role: 'img', 'aria-label': p.colors.join(', ') }, p.colors.map(c => el('i', { style: 'background:' + c }))), el('span', null, p.name), p.why ? el('small', null, p.why) : null]),
    note: set ? 'Recolouring is one undo step.' : 'Use these colours in your swatches.',
    applyLabel: 'Recolour my artwork', apply: set ? async (d, st) => { const p = d.palettes[st.pick] || d.palettes[0]; const r = await callApply('art.recolor', p.colors, p.name); return r.ok ? { summary: `Recoloured with "${p.name}".`, where: 'art' } : { error: r.note || 'The artwork could not be recoloured.' }; } : null,
  }, arg); });
  const ADJ = ['exposure', 'contrast', 'highlights', 'shadows', 'temperature', 'tint', 'saturation', 'vibrance', 'clarity', 'vignette'];
  reg('art.preset', ['art', 'design', 'video'], 'A photo look from words', arg => { const set = fn('art.applyAdjust'); return flow({
    id: 'art.preset', title: 'A photo look from words', label: 'Mixing three looks', tier: 'quick',
    hint: 'Describe the look you want. You get three sets of slider values to try. Claude cannot see your picture, so treat them as a starting point.',
    fields: [{ id: 'brief', label: 'Describe the look', placeholder: 'Moody rainy evening, soft and cool', max: 200 }],
    prompt: v => `Suggest three photo adjustment presets for the look a student describes. You cannot see the photo, so keep values moderate.\nLook: ${student(v.brief, 200)}\n\nShape:\n{"presets":[{"name":"","why":"<one short sentence about what the sliders do>",${ADJ.map(a => `"${a}":0`).join(',')}}]}\nRules: exactly three presets, each value a whole number from -100 to 100 (vignette 0 to 100), most between -40 and 40.`,
    check: raw => { const p = V.arr(V.obj(raw).presets, 10).map(x => { x = V.obj(x); const values = Object.fromEntries(ADJ.map(a => [a, V.int(x[a], a === 'vignette' ? 0 : -100, 100, 0)])); return ADJ.some(a => values[a]) ? { name: V.str(x.name, 40) || 'Look', why: V.str(x.why, 140), values } : null; }).filter(Boolean).slice(0, 3); return p.length ? { presets: p } : null; },
    preview: (d, st) => pickList(d.presets, st, p => [el('b', null, p.name), p.why ? el('small', null, p.why) : null, el('span', { class: 'ai-adj' }, ADJ.filter(a => p.values[a]).map(a => el('i', null, a + ' ' + (p.values[a] > 0 ? '+' : '') + p.values[a])))]),
    note: set ? 'The look is applied as adjustments you can still change.' : 'Set these slider values by hand in the adjustments panel.',
    applyLabel: 'Apply this look', apply: set ? async (d, st) => { const p = d.presets[st.pick] || d.presets[0]; const r = await callApply('art.applyAdjust', p.values, { name: p.name }); return r.ok ? { summary: `Look "${p.name}" applied. Fine-tune the sliders.` } : { error: r.note || 'The look could not be applied.' }; } : null,
  }, arg); });

  /* ============ Brushes and motion (O9). Values only: the Art engine draws. ============ */
  const BRUSH = { size: [1, 200, 24], opacity: [0, 1, 1], flow: [0, 1, .8], hardness: [0, 1, .6], spacing: [.02, 1, .12], jitter: [0, 1, 0], scatter: [0, 1, 0], grain: [0, 1, 0], wetness: [0, 1, 0], taper: [0, 1, .3], smoothing: [0, 1, .3] };
  const TIPS = ['round', 'flat', 'chalk', 'spray', 'ink', 'marker'];
  reg('art.brush', 'art', 'A brush from words', arg => { const set = fn('art.setBrush'); return flow({
    id: 'art.brush', title: 'A brush from words', label: 'Mixing three brushes', tier: 'quick',
    hint: 'Describe how the brush should feel. You get three sets of brush settings to try.',
    fields: [{ id: 'look', label: 'Describe the brush', placeholder: 'Chalky watercolour with soft edges', max: 200 }],
    prompt: v => `Suggest three brush settings for the look a student describes in a painting app.\nLook: ${student(v.look, 200)}\n\nShape:\n{"brushes":[{"name":"","why":"<one short sentence>","tip":"${TIPS.join('|')}","size":24,"opacity":1,"flow":0.8,"hardness":0.6,"spacing":0.12,"jitter":0,"scatter":0,"grain":0,"wetness":0,"taper":0.3,"smoothing":0.3}]}\nRules: exactly three brushes. size is 1 to 200 pixels, spacing 0.02 to 1, every other number 0 to 1.`,
    check: raw => { const b = V.arr(V.obj(raw).brushes, 10).map(x => { x = V.obj(x); return { name: V.str(x.name, 40) || 'Brush', why: V.str(x.why, 140), values: { tip: V.one(x.tip, TIPS, 'round'), ...Object.fromEntries(Object.entries(BRUSH).map(([key, [lo, hi, def]]) => [key, Math.round(V.num(x[key], lo, hi, def) * 100) / 100])) } }; }).slice(0, 3); return b.length ? { brushes: b } : null; },
    preview: (d, st) => pickList(d.brushes, st, b => [el('b', null, b.name), b.why ? el('small', null, b.why) : null, el('span', { class: 'ai-adj' }, ['tip', 'size', 'opacity', 'hardness', 'grain', 'wetness'].map(key => el('i', null, key + ' ' + b.values[key])))]),
    note: set ? 'The brush is set for you to try. Change any slider.' : 'Set these values by hand in the brush panel.',
    applyLabel: 'Use this brush', apply: set ? async (d, st) => { const b = d.brushes[st.pick] || d.brushes[0]; const r = await callApply('art.setBrush', b.values, { name: b.name }); return r.ok ? { summary: `Brush "${b.name}" is ready. Try a stroke.`, where: 'art' } : { error: r.note || 'The brush could not be set.' }; } : null,
  }, arg); });
  reg('art.animate', 'art', 'Animate this', arg => { const set = fn('art.addKeyframes'); return flow({
    id: 'art.animate', title: 'Animate this', label: 'Planning the motion',
    hint: 'Describe how it should move. You get keyframes (where it is, how big, how turned) to draw or tween between.',
    fields: [{ id: 'move', label: 'How should it move?', placeholder: 'A ball bounces in from the left and squashes when it lands', max: 300 },
      { id: 'frames', kind: 'choice', label: 'Length', options: [['12', '12 frames (1 second)'], ['24', '24 frames (2 seconds)'], ['48', '48 frames (4 seconds)']], value: '24' }],
    prompt: v => `Plan frame-by-frame motion for one drawing in a student's animation: ${v.frames} frames at 12 frames per second.\nMotion: ${student(v.move, 300)}\n\nShape:\n{"keys":[{"frame":0,"x":0,"y":0,"scaleX":1,"scaleY":1,"rotate":0,"opacity":1,"note":"<a few words: what the drawing does here>"}], "principle":"<one animation principle this uses, such as squash and stretch, anticipation, ease in and out, follow through>", "tip":"<one thing the student could exaggerate>"}\nRules: 4 to 10 keys in frame order, the first at frame 0. x and y are offsets as fractions of the canvas (-1 to 1; y grows downward). scaleX and scaleY 0.2 to 3. rotate in degrees, -360 to 360. opacity 0 to 1.`,
    check: (raw, v) => { raw = V.obj(raw); const max = V.int(v.frames, 12, 48, 24) - 1, seen = new Set(), keys = V.arr(raw.keys, 40).map(x => { x = V.obj(x); return { frame: V.int(x.frame, 0, max, 0), x: Math.round(V.num(x.x, -1, 1, 0) * 1000) / 1000, y: Math.round(V.num(x.y, -1, 1, 0) * 1000) / 1000, scaleX: V.num(x.scaleX, .2, 3, 1), scaleY: V.num(x.scaleY, .2, 3, 1), rotate: V.num(x.rotate, -360, 360, 0), opacity: V.num(x.opacity, 0, 1, 1), note: V.str(x.note, 80) }; }).sort((a, b) => a.frame - b.frame).filter(x => !seen.has(x.frame) && seen.add(x.frame)).slice(0, 10); return keys.length >= 2 ? { keys, fps: 12, frames: max + 1, principle: V.str(raw.principle, 80), tip: V.str(raw.tip, 160) } : null; },
    preview: d => { const c = el('canvas', { class: 'ai-grid ai-path', width: 288, height: 162, role: 'img', 'aria-label': 'Motion path preview' }), x = c.getContext('2d'); x.fillStyle = tok('--void', '#05060d'); x.fillRect(0, 0, 288, 162); x.strokeStyle = tok('--line2', '#33406a'); x.beginPath(); d.keys.forEach((kf, i) => { const px = 144 + kf.x * 130, py = 81 + kf.y * 70; i ? x.lineTo(px, py) : x.moveTo(px, py); }); x.stroke();
      d.keys.forEach(kf => { x.save(); x.translate(144 + kf.x * 130, 81 + kf.y * 70); x.rotate(kf.rotate * Math.PI / 180); x.globalAlpha = .35 + .65 * kf.opacity; x.fillStyle = tok('--ai', '#a78bfa'); x.fillRect(-7 * kf.scaleX, -7 * kf.scaleY, 14 * kf.scaleX, 14 * kf.scaleY); x.restore(); });
      return [c, d.principle ? el('p', { class: 'ai-meta' }, 'Principle: ' + d.principle) : null, el('ol', { class: 'ai-cards' }, d.keys.map(kf => el('li', null, el('small', null, 'Frame ' + (kf.frame + 1)), el('span', null, kf.note || 'Key pose')))), d.tip ? el('p', null, d.tip) : null]; },
    note: set ? 'Keyframes are added to the selected drawing. You draw the in-between poses.' : 'Use these as key poses: draw one on each frame listed.',
    applyLabel: 'Add the keyframes', apply: set ? async d => { const r = await callApply('art.addKeyframes', d.keys, { fps: d.fps, frames: d.frames }); return r.ok ? { summary: `${r.count || d.keys.length} keyframes added. Now draw the in-betweens.`, where: 'art' } : { error: r.note || 'The keyframes could not be added.' }; } : null,
  }, arg); });

  /* ============ Interface and web mode in Design (O11) ============ */
  const DEVICES = { phone: [390, 844, 'Phone'], tablet: [820, 1180, 'Tablet'], desktop: [1440, 900, 'Desktop'] };
  reg('design.screen', 'design', 'A screen from a description', arg => flow({
    id: 'design.screen', title: 'A screen from a description', wide: true, need: ['design.applyLayout'], label: 'Sketching three screens', applyLabel: 'Add as a new page',
    hint: 'Say what the screen is for. You get three wireframe layouts to pick from and rebuild as your own.',
    fields: [{ id: 'brief', label: 'What is this screen?', placeholder: 'Home screen for a school recycling app, with a big start button', max: 300 },
      { id: 'device', kind: 'choice', label: 'Device', options: Object.entries(DEVICES).map(([id, d]) => [id, d[2]]), value: 'phone' }],
    prompt: v => { const d = DEVICES[v.device] || DEVICES.phone; return `Design three different wireframe layouts for one app or website screen a student is prototyping. Screen size: ${d[0]} x ${d[1]} pixels (${d[2]}). Colours already used: ${usedColors() || 'none'}.\nBrief: ${student(v.brief, 300)}\n\nShape:\n{"options":[{"name":"", "bg":"#rrggbb", "items":[{"t":"text","x":0.08,"y":0.3,"w":0.84,"size":0.06,"text":"","font":"display|clean|serif|mono","weight":400,"align":"left|center|right","color":"#rrggbb"}, {"t":"rect|ellipse|line","x":0,"y":0,"w":0.5,"h":0.5,"fill":"#rrggbb","radius":0,"op":1}]}]}\nRules: positions and sizes are fractions of the screen, 0 to 1 (text size is a fraction of the screen width, at least ${(16 / d[0]).toFixed(3)}). Exactly three options, five to eight items each: a header or navigation, the main content, and one clear main button (a rounded rect with a text label on it, at least ${(44 / d[1]).toFixed(3)} of the height tall). Shapes come before the text that sits on them. Text contrast at least 4.5:1. Short placeholder words are fine. No real brand names.`; },
    check: (raw, v) => { const d = DEVICES[v.device] || DEVICES.phone, pg = { w: d[0], h: d[1] }; const o = V.arr(V.obj(raw).options, 10).map(x => layoutOf(x, pg)).filter(Boolean).slice(0, 3); return o.length ? { options: o, pg, device: v.device } : null; },
    preview: (d, st) => pickList(d.options, st, o => [thumb(o, d.pg, d.device === 'desktop' ? 220 : 130), el('span', null, o.name)]),
    apply: async (d, st) => { const o = d.options[st.pick] || d.options[0]; const r = await callApply('design.applyLayout', { bg: o.bg, items: o.items }, { page: 'new', frame: d.device, w: d.pg.w, h: d.pg.h }); return r.ok ? { summary: `"${o.name}" added as a new page. Rebuild it your way, then link it to your other screens.`, where: 'design' } : { error: r.note || 'The screen could not be added.' }; },
  }, arg));
  reg('design.fillGrid', 'design', 'Sample content for a grid', arg => { const set = fn('design.fillGrid'); return flow({
    id: 'design.fillGrid', title: 'Sample content for a grid', label: 'Writing sample cards', tier: 'quick',
    hint: 'Say what the cards show. You get placeholder titles and lines to fill every card, ready for your real content later.',
    fields: [{ id: 'brief', label: 'What do the cards show?', placeholder: 'Clubs at our school, with a meeting day', max: 200 },
      { id: 'n', kind: 'choice', label: 'How many cards', options: ['3', '4', '6', '8', '12'].map(x => [x, x]), value: String(V.int(safe(() => ctx.design.gridCount(), 6), 1, 12, 6)) }],
    prompt: v => `Write placeholder content for ${v.n} cards in a repeating grid on a student's app or website prototype.\nThe cards show: ${student(v.brief, 200)}\n\nShape:\n{"cards":[{"title":"<max 5 words>","text":"<one short line, max 12 words>","tag":"<one word>"}]}\nRules: exactly ${v.n} cards, all different, invented and school-appropriate. No real people, brands or addresses.`,
    check: (raw, v) => { const c = V.arr(V.obj(raw).cards, 24).map(x => ({ title: V.str(V.obj(x).title, 60), text: V.str(V.obj(x).text, 140), tag: V.str(V.obj(x).tag, 20) })).filter(x => x.title).slice(0, V.int(v.n, 1, 12, 6)); return c.length ? { cards: c } : null; },
    preview: d => el('ul', { class: 'ai-entries' }, d.cards.map(c => el('li', null, el('b', null, c.title), c.text ? el('span', null, c.text) : null, c.tag ? el('small', null, c.tag) : null))),
    note: set ? 'This is placeholder content. Swap in your real words and pictures.' : 'Type these into your cards as placeholders.',
    applyLabel: 'Fill the grid', apply: set ? async d => { const r = await callApply('design.fillGrid', d.cards); return r.ok ? { summary: `${r.count || d.cards.length} cards filled with sample content.`, where: 'design' } : { error: r.note || 'Select a repeat grid first.' }; } : null,
  }, arg); });
  // The contrast check is plain maths on the page (WCAG ratios), so it works without Claude too.
  function designIssues() {
    const D = ctx.design.state, P = D.pages[V.int(ctx.design.page, 0, D.pages.length - 1, 0)], out = [], bgOf = it => { let bg = V.hex(P.bg) || '#ffffff'; for (const o of P.items) { if (o === it) break; const f = V.hex(o.fill); if (f && o.t !== 'text' && o.t !== 'line' && (o.op == null || o.op > .6) && o.x <= it.x + 4 && o.y <= it.y + 4 && o.x + o.w >= it.x + Math.min(it.w || 0, 40) && o.y + (o.h || 0) >= it.y + 10) bg = f; } return bg; };
    P.items.forEach(it => {
      if (it.t === 'text' && String(it.text || '').trim()) { const name = '"' + String(it.text).replace(/\s+/g, ' ').slice(0, 30) + '"', c = V.hex(it.color), bg = bgOf(it), big = (it.size || 0) >= 24, r = c ? contrast(c, bg) : 0;
        if (c && r < (big ? 3 : 4.5)) out.push({ id: it.id, what: name, why: `Contrast is ${r.toFixed(1)} to 1 against ${bg}. It needs ${big ? '3' : '4.5'} to 1.`, try: lum(bg) > .4 ? 'Make the text darker, or put it on a darker shape.' : 'Make the text lighter, or put it on a lighter shape.' });
        if ((it.size || 99) * (D.w <= 500 ? 1 : 390 / Math.max(390, D.w)) < 11) out.push({ id: it.id, what: name, why: 'This text would be very small on a phone.', try: 'Make it larger, about 16 pixels on a phone screen.' }); }
      if ((it.link || it.to) && ((it.w || 0) < 44 || (it.h || 44) < 44)) out.push({ id: it.id, what: 'A linked item', why: `It is ${Math.round(it.w || 0)} by ${Math.round(it.h || 0)} pixels, hard to tap.`, try: 'Make it at least 44 by 44 pixels.' });
      if (it.t === 'img' && (it.link || it.to) && !String(it.alt || it.name || '').trim()) out.push({ id: it.id, what: 'A linked picture', why: 'It has no name for screen readers.', try: 'Give it a short name that says where it goes.' });
    });
    return out.slice(0, 20);
  }
  reg('design.a11y', 'design', 'Check contrast and accessibility', () => {
    const issues = safe(designIssues, null); if (!issues) { toast('Open a page in Design first.'); return; }
    const sd = side({ title: 'Accessibility check' });
    sd.body.replaceChildren(el('div', { class: 'ai-crit-head' }, el('span', { class: 'nx-chip', 'data-tone': issues.length ? 'warn' : 'ok' }, issues.length ? issues.length + (issues.length === 1 ? ' thing to look at' : ' things to look at') : 'No problems found on this page')),
      el('ul', { class: 'ai-crit ai-grows' }, issues.map(x => el('li', null, el('p', null, el('b', null, x.what)), el('p', { class: 'ai-why' }, x.why), el('p', { class: 'ai-try' }, el('i', null, 'Try: '), x.try), fn('design.select') ? el('div', { class: 'ai-crit-row' }, el('button', { type: 'button', class: 'ai-there', onclick: () => safe(() => ctx.design.select(x.id)) }, 'Show me', ic('go'))) : null))),
      el('p', { class: 'hint' }, 'This checks text contrast, small text and tap sizes on the current page. It cannot judge pictures, so look at those yourself.'));
  }, { needs: 'none', hint: 'Text contrast, small text and tap sizes' });

  // The Pre-Production start screen's "Plan it with Copilot" button carries data-ai="script.fromIdea" with the idea box's
  // selector in data-ai-arg: that click gets the whole plan (script, shots, to-do list), not only a script.
  { const base = k.features.get('script.fromIdea'); if (base) register({ ...base, run: (arg, kit) => (arg && typeof arg.arg === 'string' && /^[#.][\w-]+$/.test(arg.arg) ? k.run('plan.fromIdea', arg) : base.run(arg, kit)) }); }
}
