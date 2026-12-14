// Nexus Studio — Character Design, part of the Pre-Production Workspace. Design each character before you make them:
// a front / side / back turnaround sketch, a colour palette, personality, a character arc and their storyline across your chapters.
// Characters are the same entries as the Characters in Story & World, so the world bible and the design sheet never drift apart.
import { h } from './ui.js';
const uid = () => Math.random().toString(36).slice(2, 9);
const W = 960, H = 420;
const ROLES = ['Protagonist', 'Antagonist', 'Mentor', 'Sidekick', 'Love interest', 'Rival', 'Supporting', 'Extra'];
const ARCHES = ['', 'The Hero', 'The Mentor', 'The Trickster', 'The Rebel', 'The Caregiver', 'The Explorer', 'The Creator', 'The Ruler', 'The Innocent', 'The Shadow'];
const ARCS = [['', 'Arc type'], ['positive', 'Positive: grows and changes'], ['negative', 'Negative: falls or breaks'], ['flat', 'Flat: stays true and changes others']];
const PAL = ['#2b2d42', '#f2c6a0', '#e5484d', '#2b8cff'];

export function initCharacter(ctx) {
  const { bus } = ctx;
  const root = h('div', { id: 'chardesign', class: 'studio', hidden: true, role: 'dialog', 'aria-label': 'Character Design' }); document.body.append(root);
  const top = h('div', { class: 'st-top' }), body = h('div', { class: 'cd-body' }); root.append(top, body);
  const cast = h('aside', { class: 'cd-cast', 'aria-label': 'Cast' }), main = h('div', { class: 'cd-main' });
  let L, open = false, cur = null, tool = 'pen', ink = PAL[0], size = 4, undo = [];
  const pad = h('canvas', { class: 'cd-pad', width: W, height: H, 'aria-label': 'Turnaround sketch: front, side and back', tabindex: 0 }), px = pad.getContext('2d', { willReadFrequently: true });
  const save = () => { ctx.project.lore = L; bus.emit('changed'); };
  const load = () => { L = ctx.project.lore && Array.isArray(ctx.project.lore.entries) ? ctx.project.lore : { entries: [] }; ctx.project.lore = L; const cs = chars(); if (!cs.some(e => e.id === cur)) cur = cs[0] ? cs[0].id : null; };
  bus.on('project-loaded', () => { if (open) { load(); draw(); } });
  bus.on('shared-part', p => { if (p === 'lore' && open) { load(); draw(); } });
  const chars = () => L.entries.filter(e => e.type === 'char'), chapters = () => L.entries.filter(e => e.type === 'chapter');
  const C = () => chars().find(e => e.id === cur);
  const D = e => { e.fields = e.fields || {}; e.design = e.design || {}; const d = e.design; d.palette = Array.isArray(d.palette) ? d.palette : PAL.slice(); d.beats = Array.isArray(d.beats) ? d.beats : []; d.arc = d.arc || {}; return d; };
  const btn = (text, fn, title, cls) => h('button', { class: cls || '', title: title || null, onclick: fn }, text);
  function add(name) { const e = { id: uid(), type: 'char', name: name || 'New character', fields: { role: chars().length ? 'Supporting' : 'Protagonist' }, body: '', design: { palette: PAL.slice(), beats: [], arc: {} } }; L.entries.push(e); cur = e.id; undo = []; save(); return e; }

  /* ---------- turnaround sketch ---------- */
  function showPad() { px.clearRect(0, 0, W, H); const e = C(); if (e && e.design && e.design.sheet) { const im = new Image(); im.onload = () => { if (C() === e) px.drawImage(im, 0, 0, W, H); }; im.src = e.design.sheet; } }
  function keep() { const e = C(); if (!e) return; D(e).sheet = pad.toDataURL('image/png'); save(); const im = cast.querySelector('[data-id="' + e.id + '"] img'); if (im) im.src = e.design.sheet; else castList(); }
  const snap = () => { undo.push(px.getImageData(0, 0, W, H)); if (undo.length > 20) undo.shift(); };
  let stroke = null;
  const at = ev => { const r = pad.getBoundingClientRect(); return [(ev.clientX - r.left) * W / r.width, (ev.clientY - r.top) * H / r.height]; };
  pad.addEventListener('pointerdown', ev => { if (!C()) return; ev.preventDefault(); pad.setPointerCapture(ev.pointerId); snap(); stroke = at(ev); px.globalCompositeOperation = tool === 'erase' ? 'destination-out' : 'source-over'; px.lineCap = px.lineJoin = 'round'; px.strokeStyle = ink; px.lineWidth = tool === 'erase' ? size * 5 : size; px.beginPath(); px.moveTo(...stroke); px.lineTo(stroke[0] + .01, stroke[1]); px.stroke(); });
  pad.addEventListener('pointermove', ev => { if (!stroke) return; const q = at(ev); px.beginPath(); px.moveTo(...stroke); px.lineTo(...q); px.stroke(); stroke = q; });
  const endStroke = () => { if (!stroke) return; stroke = null; px.globalCompositeOperation = 'source-over'; keep(); };
  pad.addEventListener('pointerup', endStroke); pad.addEventListener('pointercancel', endStroke);
  function undoStroke() { const d = undo.pop(); if (!d) return ctx.toast('Nothing to undo on this sheet.'); px.putImageData(d, 0, 0); keep(); }
  function clearPad() { if (!C() || !confirm('Wipe this whole sketch?')) return; snap(); px.clearRect(0, 0, W, H); keep(); }
  function fromFile() { const f = h('input', { type: 'file', accept: 'image/*' }); f.onchange = () => { const file = f.files[0]; if (!file) return; const im = new Image();
    im.onload = () => { const k = Math.min(W / im.width, H / im.height), w = im.width * k, hh = im.height * k; snap(); px.drawImage(im, (W - w) / 2, (H - hh) / 2, w, hh); URL.revokeObjectURL(im.src); keep(); ctx.toast('The picture is on the sheet. Draw over it to design the character.'); };
    im.onerror = () => ctx.toast('That picture could not be opened.', { err: true }); im.src = URL.createObjectURL(file); }; f.click(); }

  /* ---------- the cast ---------- */
  function castList() {
    const cs = chars();
    cast.replaceChildren(h('div', { class: 'cd-cast-head' }, h('h4', null, 'Cast'), h('span', { class: 'hint' }, cs.length + (cs.length === 1 ? ' character' : ' characters'))),
      h('ol', null, cs.map(e => h('li', null, h('button', { class: e.id === cur ? 'on' : '', 'data-id': e.id, 'aria-pressed': String(e.id === cur), onclick: () => { cur = e.id; undo = []; draw(); } },
        e.design && e.design.sheet ? h('img', { src: e.design.sheet, alt: '' }) : h('i', { style: 'background:' + ((e.design && e.design.palette && e.design.palette[0]) || PAL[0]) }),
        h('span', null, h('b', null, e.name || 'Unnamed'), h('small', null, e.fields && e.fields.role || 'No role yet')))))),
      btn('+ New character', () => { add(); draw(); }, 'Add a character to your cast and to Story & World'));
  }
  const touchName = e => { const b = cast.querySelector('[data-id="' + e.id + '"]'); if (b) { b.querySelector('b').textContent = e.name || 'Unnamed'; b.querySelector('small').textContent = e.fields.role || 'No role yet'; } };

  /* ---------- the design sheet ---------- */
  function sheet() {
    const e = C(), d = D(e), F = e.fields;
    const field = (lbl, el, cls) => h('label', { class: 'cd-field' + (cls ? ' ' + cls : '') }, h('span', null, lbl), el);
    const txt = (get, set, rows, ph, max = 600) => h(rows ? 'textarea' : 'input', { rows: rows || null, placeholder: ph, maxlength: max, value: get() || '', oninput: ev => { set(ev.target.value); save(); touchName(e); } });
    const pick = (list, get, set, aria) => h('select', { 'aria-label': aria, onchange: ev => { set(ev.target.value); save(); } }, list.map(o => { const [k, l] = Array.isArray(o) ? o : [o, o || 'Archetype']; return h('option', { value: k, selected: (get() || '') === k }, l); }));
    const roles = h('datalist', { id: 'cd-roles' }, ROLES.map(r => h('option', { value: r })));
    const swatches = h('div', { class: 'cd-pal', role: 'group', 'aria-label': 'Colour palette' },
      d.palette.map((c, i) => h('span', { class: 'cd-sw' + (c === ink && tool === 'pen' ? ' on' : '') },
        h('button', { style: 'background:' + c, title: 'Draw with this colour', 'aria-label': 'Draw with ' + c, onclick: () => { ink = c; tool = 'pen'; sheetTools(); } }),
        h('input', { type: 'color', value: c, 'aria-label': 'Change palette colour ' + (i + 1), onchange: ev => { d.palette[i] = ev.target.value; ink = ev.target.value; save(); draw(); } }),
        d.palette.length > 1 ? h('button', { class: 'cd-x', title: 'Remove this colour', 'aria-label': 'Remove colour ' + (i + 1), onclick: () => { d.palette.splice(i, 1); save(); draw(); } }, '×') : null)),
      d.palette.length < 8 ? h('button', { class: 'cd-add', title: 'Add a colour', 'aria-label': 'Add a colour', onclick: () => { d.palette.push('#888888'); save(); draw(); } }, '+') : null);
    const tools = h('div', { class: 'cd-tools', role: 'toolbar', 'aria-label': 'Sketch tools' });
    function sheetTools() { tools.replaceChildren(
      h('button', { class: tool === 'pen' ? 'on' : '', 'aria-pressed': String(tool === 'pen'), onclick: () => { tool = 'pen'; sheetTools(); } }, 'Pen'), h('button', { class: tool === 'erase' ? 'on' : '', 'aria-pressed': String(tool === 'erase'), onclick: () => { tool = 'erase'; sheetTools(); } }, 'Eraser'),
      h('select', { 'aria-label': 'Pen size', onchange: ev => { size = +ev.target.value; } }, [[2, 'Thin'], [4, 'Medium'], [9, 'Thick'], [18, 'Marker']].map(([v, l]) => h('option', { value: v, selected: v === size }, l))),
      h('span', { class: 'cd-ink', style: 'background:' + ink, title: 'Current ink' }), btn('Undo', undoStroke), btn('Clear', clearPad), btn('Use a picture…', fromFile, 'Put a reference picture or photo on the sheet')); }
    sheetTools();
    const beats = h('ol', { class: 'cd-beats' }, d.beats.map((b, i) => h('li', null, h('i', null, String(i + 1)),
      h('select', { 'aria-label': 'Chapter for beat ' + (i + 1), onchange: ev => { b.chapter = ev.target.value; save(); } }, h('option', { value: '' }, 'Any chapter'), chapters().map(c => h('option', { value: c.id, selected: b.chapter === c.id }, c.name))),
      h('input', { value: b.text || '', placeholder: 'What happens to them here?', maxlength: 240, 'aria-label': 'Beat ' + (i + 1), oninput: ev => { b.text = ev.target.value; save(); } }),
      btn('↑', () => { if (i) { d.beats.splice(i - 1, 0, d.beats.splice(i, 1)[0]); save(); draw(); } }, 'Move earlier'), btn('×', () => { d.beats.splice(i, 1); save(); draw(); }, 'Remove this beat'))));
    return [
      h('section', { class: 'sd-card cd-sheet' }, h('div', { class: 'cd-line' }, h('input', { class: 'cd-name', value: e.name, 'aria-label': 'Character name', placeholder: 'Name', maxlength: 80, oninput: ev => { e.name = ev.target.value; save(); touchName(e); } }),
          h('span', { class: 'st-spacer' }), btn('Open in Story & World', () => { ctx.storyShow && ctx.storyShow(e.id); ctx.goStudio('story'); }, 'See this character in your world bible, with their links and notes'), btn('Delete', () => { if (!confirm('Delete ' + (e.name || 'this character') + ' from your cast and from Story & World?')) return; L.entries.splice(L.entries.indexOf(e), 1); cur = null; save(); load(); draw(); }, null, 'danger')),
        tools, h('div', { class: 'cd-stage' }, h('div', { class: 'cd-guide', 'aria-hidden': 'true' }, h('span', null, 'Front'), h('span', null, 'Side'), h('span', null, 'Back')), pad),
        h('div', { class: 'cd-line' }, h('b', { class: 'cd-lbl' }, 'Palette'), swatches)),
      h('div', { class: 'cd-cols' },
        h('section', { class: 'sd-card' }, h('h4', null, 'Who they are'), roles,
          h('div', { class: 'cd-two' }, field('Role in the story', h('input', { list: 'cd-roles', value: F.role || '', placeholder: 'Protagonist', maxlength: 80, oninput: ev => { F.role = ev.target.value; save(); touchName(e); } })), field('Archetype', pick(ARCHES, () => d.archetype, v => { d.archetype = v; }, 'Archetype'))),
          field('Personality', txt(() => d.traits, v => { d.traits = v; }, 0, 'Curious, stubborn, funny under pressure', 160)),
          h('div', { class: 'cd-two' }, field('Strength', txt(() => d.strength, v => { d.strength = v; }, 0, 'Never gives up', 120)), field('Flaw', txt(() => d.flaw, v => { d.flaw = v; }, 0, 'Won’t ask for help', 120))),
          h('div', { class: 'cd-two' }, field('What they want', txt(() => F.want, v => { F.want = v; }, 2, 'To win the robotics cup')), field('What they fear', txt(() => F.fear, v => { F.fear = v; }, 2, 'Letting their team down'))),
          field('How they look', txt(() => F.look, v => { F.look = v; }, 2, 'Silhouette, shapes, clothes, one thing people remember')),
          field('How they talk', txt(() => F.voice, v => { F.voice = v; }, 0, 'Fast, full of questions', 160)),
          field('Backstory', txt(() => d.backstory, v => { d.backstory = v; }, 3, 'Where they come from and what shaped them', 1200))),
        h('section', { class: 'sd-card' }, h('h4', null, 'Character arc'), field('Kind of arc', pick(ARCS, () => d.arc.type, v => { d.arc.type = v; }, 'Kind of arc')),
          h('div', { class: 'cd-arc' }, field('At the start', txt(() => d.arc.start, v => { d.arc.start = v; }, 3, 'Who they are when we meet them')), h('span', { class: 'cd-arrow', 'aria-hidden': 'true' }, '→'),
            field('Turning point', txt(() => d.arc.turn, v => { d.arc.turn = v; }, 3, 'The moment that changes them')), h('span', { class: 'cd-arrow', 'aria-hidden': 'true' }, '→'),
            field('At the end', txt(() => d.arc.end, v => { d.arc.end = v; }, 3, 'Who they become'))),
          h('div', { class: 'cd-line' }, h('h4', null, 'Storyline'), h('span', { class: 'hint' }, 'Their path through your chapters, beat by beat.')),
          d.beats.length ? beats : h('p', { class: 'hint' }, chapters().length ? 'Add a beat for each moment this character matters. Link it to a chapter from Story & World.' : 'Add a beat for each moment this character matters. Write chapters in Story & World to link beats to them.'),
          h('div', { class: 'btns' }, btn('Add a beat', () => { d.beats.push({ id: uid(), chapter: '', text: '' }); save(); draw(); }), chapters().length ? btn('One beat per chapter', () => { chapters().forEach(c => { if (!d.beats.some(b => b.chapter === c.id)) d.beats.push({ id: uid(), chapter: c.id, text: '' }); }); save(); draw(); }, 'Add an empty beat for every chapter this character is not in yet') : null)))];
  }

  /* ---------- character sheet picture ---------- */
  function wrap(g, text, x, y, w, lh, max) { const words = String(text || '').split(/\s+/); let line = '', n = 0; for (const wd of words) { const t = line ? line + ' ' + wd : wd; if (g.measureText(t).width > w && line) { g.fillText(line, x, y + n * lh); line = wd; if (++n >= max) return n; } else line = t; } if (line) { g.fillText(line, x, y + n * lh); n++; } return n; }
  function exportSheet() {
    const e = C(); if (!e) return; const d = D(e), F = e.fields, c = document.createElement('canvas'); c.width = 1600; c.height = 1100; const g = c.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, 1600, 1100); g.fillStyle = '#16171a'; g.font = '700 48px Geist, system-ui, sans-serif'; g.fillText(e.name || 'Character', 60, 90);
    g.font = '400 22px Geist, system-ui, sans-serif'; g.fillStyle = '#575b65'; g.fillText([F.role, d.archetype, d.traits].filter(Boolean).join(' · '), 60, 130);
    g.strokeStyle = '#d4d6db'; g.lineWidth = 2; g.strokeRect(60, 160, 1480, 1480 * H / W); ['Front', 'Side', 'Back'].forEach((t, i) => { g.fillStyle = '#a3a3a3'; g.font = '600 16px Geist, system-ui, sans-serif'; g.fillText(t.toUpperCase(), 80 + i * 1480 / 3, 186); if (i) { g.beginPath(); g.moveTo(60 + i * 1480 / 3, 160); g.lineTo(60 + i * 1480 / 3, 160 + 1480 * H / W); g.stroke(); } });
    g.drawImage(pad, 60, 160, 1480, 1480 * H / W);
    const y0 = 160 + 1480 * H / W + 40; d.palette.forEach((col, i) => { g.fillStyle = col; g.fillRect(60 + i * 90, y0, 70, 70); g.strokeStyle = '#d4d6db'; g.strokeRect(60 + i * 90, y0, 70, 70); g.fillStyle = '#575b65'; g.font = '400 14px Geist Mono, monospace'; g.fillText(col, 60 + i * 90, y0 + 92); });
    const col = (x, title, rows) => { let y = y0 + 140; g.fillStyle = '#16171a'; g.font = '700 22px Geist, system-ui, sans-serif'; g.fillText(title, x, y); y += 34; rows.filter(r => r[1]).forEach(([k, v]) => { g.fillStyle = '#575b65'; g.font = '600 15px Geist, system-ui, sans-serif'; g.fillText(k.toUpperCase(), x, y); g.fillStyle = '#16171a'; g.font = '400 19px Geist, system-ui, sans-serif'; y += 24 + wrap(g, v, x, y + 2, 440, 24, 3) * 24 + 8; }); };
    col(60, 'Who they are', [['Wants', F.want], ['Fears', F.fear], ['Strength', d.strength], ['Flaw', d.flaw], ['Looks', F.look], ['Talks', F.voice]]);
    col(580, 'Arc' + (d.arc.type ? ' (' + d.arc.type + ')' : ''), [['At the start', d.arc.start], ['Turning point', d.arc.turn], ['At the end', d.arc.end]]);
    col(1100, 'Storyline', d.beats.filter(b => b.text).slice(0, 6).map((b, i) => { const ch = chapters().find(x => x.id === b.chapter); return [(i + 1) + (ch ? ' · ' + ch.name : ''), b.text]; }));
    c.toBlob(b => { const a = h('a', { href: URL.createObjectURL(b), download: (e.name || 'character').replace(/[^\w -]+/g, '').trim().replace(/\s+/g, '-').toLowerCase() + '-character-sheet.png' }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); });
  }

  /* ---------- AI helpers: a starter from one sentence, and a story coach that reads the whole character ---------- */
  let busy = false;
  const sample = async (prompt) => { const s = window.claude && await window.claude.use('sample'); if (!s) throw 0; const r = await s(prompt, { modelTier: 'fast', cache: false }); return r.text; };
  function aiStart() {
    if (busy) return; const idea = h('textarea', { rows: 3, 'aria-label': 'Describe your character', placeholder: 'For example: a shy robot mechanic who secretly builds wings for her little brother.', maxlength: 400 });
    ctx.modal(h('div', null, h('h3', null, 'Start a character with AI'), h('p', { class: 'hint' }, 'Describe them in a sentence. Claude fills in a first draft of their personality, arc and storyline. You do the drawing and change anything you like.'), h('label', { class: 'ac-field' }, 'Who is this character?', idea),
      h('div', { class: 'btns' }, h('button', { onclick: ctx.closeModal }, 'Cancel'), h('button', { class: 'primary', onclick: async () => { const t = idea.value.trim(); if (!t) return idea.focus(); ctx.closeModal(); busy = true; ctx.toast('Designing a character…');
        try { const txt = await sample(`A student is designing a character for a story in a classroom media studio: "${t}". Reply with ONLY a JSON object: {"name","role" (Protagonist, Antagonist, Mentor, Sidekick, Rival or Supporting),"archetype" (one of The Hero, The Mentor, The Trickster, The Rebel, The Caregiver, The Explorer, The Creator, The Ruler, The Innocent, The Shadow),"traits" (3-4 words, comma separated),"strength","flaw","want","fear","look" (silhouette, shapes, clothes, one memorable detail),"voice","backstory" (2 sentences),"palette" (4 hex colours that suit them),"arcType" (positive, negative or flat),"arcStart","arcTurn","arcEnd","beats" (4 short sentences: their storyline)}. Keep it suitable for school.`);
          const j = JSON.parse((txt.match(/\{[\s\S]*\}/) || [txt])[0]), S = v => String(v || '').slice(0, 600), e = add(S(j.name).slice(0, 80) || 'New character'), d = D(e);
          Object.assign(e.fields, { role: S(j.role).slice(0, 80), want: S(j.want), fear: S(j.fear), look: S(j.look), voice: S(j.voice).slice(0, 160) });
          Object.assign(d, { archetype: ARCHES.includes(j.archetype) ? j.archetype : '', traits: S(j.traits).slice(0, 160), strength: S(j.strength).slice(0, 120), flaw: S(j.flaw).slice(0, 120), backstory: S(j.backstory).slice(0, 1200), arc: { type: ['positive', 'negative', 'flat'].includes(j.arcType) ? j.arcType : '', start: S(j.arcStart), turn: S(j.arcTurn), end: S(j.arcEnd) } });
          if (Array.isArray(j.palette)) { const p = j.palette.filter(c => /^#[0-9a-f]{6}$/i.test(c)).slice(0, 8); if (p.length) d.palette = p; }
          if (Array.isArray(j.beats)) d.beats = j.beats.slice(0, 8).map(b => ({ id: uid(), chapter: '', text: S(b).slice(0, 240) }));
          ink = d.palette[0]; save(); draw(); ctx.toast(e.name + ' is ready. Now sketch them.');
        } catch (err) { ctx.toast('The AI helper is not available here. Open this studio inside Claude to use it.', { err: true }); } busy = false; } }, 'Make the character'))));
  }
  async function aiCoach() {
    const e = C(); if (!e || busy) return; const d = D(e), F = e.fields; busy = true; ctx.toast('Reading ' + (e.name || 'your character') + '…');
    const others = chars().filter(x => x !== e).map(x => x.name + ' (' + (x.fields && x.fields.role || 'no role') + ')').join(', ') || 'none yet';
    try { const txt = await sample(`You are a friendly story coach for a student designing a character. Character: ${JSON.stringify({ name: e.name, role: F.role, archetype: d.archetype, traits: d.traits, strength: d.strength, flaw: d.flaw, want: F.want, fear: F.fear, look: F.look, voice: F.voice, backstory: d.backstory, arc: d.arc, storyline: d.beats.map(b => b.text) })}. Other characters in the cast: ${others}. Give exactly 3 short suggestions that make this character stronger and teach one storytelling idea each (for example want versus need, a flaw that causes trouble, contrast with another character, a silhouette you can recognise, a turning point caused by a choice). Name the idea, then say what to try. Reply with ONLY a JSON array of 3 objects {"idea","tip"}. Keep it suitable for school.`);
      const arr = JSON.parse((txt.match(/\[[\s\S]*\]/) || [txt])[0]).slice(0, 3);
      ctx.modal(h('div', null, h('h3', null, 'Story coach: ' + (e.name || 'your character')), h('ol', { class: 'cd-coach' }, arr.map(x => h('li', null, h('b', null, String(x.idea || '')), h('p', null, String(x.tip || ''))))), h('div', { class: 'btns' }, h('button', { class: 'primary', onclick: ctx.closeModal }, 'Got it'))));
    } catch (err) { ctx.toast('The AI helper is not available here. Open this studio inside Claude to use it.', { err: true }); } busy = false;
  }

  /* ---------- chrome ---------- */
  function bar() { top.replaceChildren(ctx.pageTabs('chars'), h('span', { class: 'st-spacer' }), btn(busy ? 'Thinking…' : 'AI starter', aiStart, 'Describe a character in a sentence and get a first draft to edit', 'ai'), C() ? btn('Story coach', aiCoach, 'Claude reads this character and suggests three ways to make them stronger', 'ai') : null, btn('Save sheet', exportSheet, 'Download this character’s design sheet as one picture to print or hand in', 'primary')); }
  function draw() {
    if (!open) return; bar(); castList(); const e = C();
    if (!e) { body.replaceChildren(h('div', { class: 'sd-card sb-empty' }, h('h2', null, 'Character Design'), h('p', null, 'Design the people, creatures and robots of your world before you draw, animate or film them. Sketch a front, side and back view, choose their colours, give them a personality, and plan how they change across your story. Every character here is also in Story & World.'),
      h('div', { class: 'btns' }, btn('Design my first character', () => { add('My hero'); draw(); }, null, 'primary'), btn('AI character starter', aiStart, null, 'ai')))); return; }
    if (!main.isConnected || !cast.isConnected) body.replaceChildren(cast, main);
    main.replaceChildren(...sheet()); showPad();
  }
  ctx.openCharacters = () => { if (ctx.playing) ctx.stopPlay(); open = true; root.hidden = false; load(); draw(); };
  ctx.closeCharacters = () => { open = false; root.hidden = true; };
  ctx.characters = { get list() { if (!L) load(); return chars(); }, add: n => { if (!L) load(); const e = add(n); draw(); return e; }, exportSheet };
}
