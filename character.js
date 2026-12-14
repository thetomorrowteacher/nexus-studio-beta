// Nexus Studio — Character Design, part of the Pre-Production Workspace. Design each character before you make them:
// a front / side / back turnaround sketch, a colour palette, personality, a character arc and their storyline across your chapters.
// Characters are the same entries as the Characters in Story & World, so the world bible and the design sheet never drift apart.
import { h } from './ui.js';
import { askConfirm, snapStack, toolTail } from './commands.js';
import { preStyle, dictBtn } from './storyboard.js';
import { createBrush, BRUSHES } from './brush.js';
const uid = () => Math.random().toString(36).slice(2, 9);
const W = 960, H = 420;
const ROLES = ['Protagonist', 'Antagonist', 'Mentor', 'Sidekick', 'Love interest', 'Rival', 'Supporting', 'Extra'];
const ARCHES = ['', 'The Hero', 'The Mentor', 'The Trickster', 'The Rebel', 'The Caregiver', 'The Explorer', 'The Creator', 'The Ruler', 'The Innocent', 'The Shadow'];
const ARCS = [['', 'Arc type'], ['positive', 'Positive: grows and changes'], ['negative', 'Negative: falls or breaks'], ['flat', 'Flat: stays true and changes others']];
const PAL = ['#2b2d42', '#f2c6a0', '#e5484d', '#2b8cff'];

export function initCharacter(ctx) {
  const { bus } = ctx;
  const root = h('div', { id: 'chardesign', class: 'studio', hidden: true, role: 'dialog', 'aria-label': 'Character Design' }); document.body.append(root);
  const top = h('div', { class: 'st-top' }), body = h('div', { class: 'cd-body' }), statusEl = h('div', { class: 'nx-status' }); root.append(top, body, statusEl); preStyle();
  const cast = h('aside', { class: 'cd-cast nx-side nx-panel', 'aria-label': 'Cast' }), main = h('div', { class: 'cd-main nx-stage', 'data-hud': '' });
  let L, open = false, cur = null, tool = 'pen', ink = PAL[0], size = 4, kind = 'pen', ct = 0, seen = -1;
  const pad = h('canvas', { class: 'cd-pad', width: W, height: H, 'aria-label': 'Turnaround sketch: front, side and back', tabindex: 0 }), px = pad.getContext('2d', { willReadFrequently: true, desynchronized: true });
  // Undo: sketch strokes and whole actions are one step each, typing is one step per pause. The cast is the same data as Story & World, so each studio resets its stack when the other has changed it.
  const stack = snapStack(ctx, 'chars', { get: () => L, set: s => { L = s; ctx.project.lore = L; seen = ctx._loreTick = (ctx._loreTick || 0) + 1; const cs = chars(); if (!cs.some(e => e.id === cur)) cur = cs[0] ? cs[0].id : null; if (open) draw(); } });
  const commit = () => { clearTimeout(ct); ct = 0; if (stack.commit()) seen = ctx._loreTick = (ctx._loreTick || 0) + 1; };
  const save = () => { ctx.project.lore = L; bus.emit('changed'); clearTimeout(ct); ct = setTimeout(commit, 800); };
  const done = () => { ctx.project.lore = L; bus.emit('changed'); commit(); };
  const fresh = () => { const was = L; load(); if (L !== was || seen !== (ctx._loreTick || 0)) { clearTimeout(ct); stack.reset(); seen = ctx._loreTick = ctx._loreTick || 0; } };
  const load = () => { L = ctx.project.lore && Array.isArray(ctx.project.lore.entries) ? ctx.project.lore : { entries: [] }; ctx.project.lore = L; const cs = chars(); if (!cs.some(e => e.id === cur)) cur = cs[0] ? cs[0].id : null; };
  bus.on('project-loaded', () => { L = null; if (open) { fresh(); draw(); } });
  bus.on('shared-part', p => { if (p === 'lore') { L = null; if (open) { fresh(); draw(); } } });
  const chars = () => L.entries.filter(e => e.type === 'char'), chapters = () => L.entries.filter(e => e.type === 'chapter');
  const C = () => chars().find(e => e.id === cur);
  const D = e => { e.fields = e.fields || {}; e.design = e.design || {}; const d = e.design; d.palette = Array.isArray(d.palette) ? d.palette : PAL.slice(); d.beats = Array.isArray(d.beats) ? d.beats : []; d.arc = d.arc || {}; return d; };
  const btn = (text, fn, title, cls) => h('button', { class: cls || '', title: title || null, onclick: fn }, text);
  function add(name) { const e = { id: uid(), type: 'char', name: name || 'New character', fields: { role: chars().length ? 'Supporting' : 'Protagonist' }, body: '', design: { palette: PAL.slice(), beats: [], arc: {} } }; L.entries.push(e); cur = e.id; done(); return e; }

  /* ---------- turnaround sketch ---------- */
  function showPad() { px.clearRect(0, 0, W, H); const e = C(); if (e && e.design && e.design.sheet) { const im = new Image(); im.onload = () => { if (C() === e) px.drawImage(im, 0, 0, W, H); }; im.src = e.design.sheet; } }
  function keep() { const e = C(); if (!e) return; D(e).sheet = pad.toDataURL('image/png'); done(); const im = cast.querySelector('[data-id="' + e.id + '"] img'); if (im) im.src = e.design.sheet; else castList(); }
  createBrush(pad, { enabled: () => !!C(), onStrokeStart: () => commit(), onStrokeEnd: () => keep(),
    getStyle: () => tool === 'erase' ? { preset: 'eraser', erase: 'clear', size: size * 5 } : { preset: kind, color: ink, size: kind === 'airbrush' ? size * 4 : kind === 'marker' ? size * 2.5 : size } });
  function undoStroke() { commit(); if (!stack.canUndo()) return ctx.toast('Nothing to undo here.'); stack.undo(); }
  async function clearPad() { const e = C(); if (!e || !await askConfirm(ctx, 'Wipe this whole sketch? You can undo it.', { title: 'Clear the sketch?', ok: 'Clear', danger: true }) || C() !== e) return; px.clearRect(0, 0, W, H); keep(); }
  function fromFile() { const f = h('input', { type: 'file', accept: 'image/*' }); f.onchange = () => { const file = f.files[0]; if (!file) return; const im = new Image();
    im.onload = () => { const k = Math.min(W / im.width, H / im.height), w = im.width * k, hh = im.height * k; px.drawImage(im, (W - w) / 2, (H - hh) / 2, w, hh); URL.revokeObjectURL(im.src); keep(); ctx.toast('The picture is on the sheet. Draw over it to design the character.'); };
    im.onerror = () => ctx.toast('That picture could not be opened.', { err: true }); im.src = URL.createObjectURL(file); }; f.click(); }

  /* ---------- the cast ---------- */
  function castList() {
    const cs = chars();
    cast.replaceChildren(h('div', { class: 'cd-cast-head' }, h('h4', null, 'Cast'), h('span', { class: 'hint' }, cs.length + (cs.length === 1 ? ' character' : ' characters'))),
      h('ol', null, cs.map(e => h('li', null, h('button', { class: e.id === cur ? 'on' : '', 'data-id': e.id, 'aria-pressed': String(e.id === cur), onclick: () => { cur = e.id; draw(); } },
        e.design && e.design.sheet ? h('img', { src: e.design.sheet, alt: '' }) : h('i', { style: 'background:' + ((e.design && e.design.palette && e.design.palette[0]) || PAL[0]) }),
        h('span', null, h('b', null, e.name || 'Unnamed'), h('small', null, e.fields && e.fields.role || 'No role yet')))))),
      btn('+ New character', () => { add(); draw(); }, 'Add a character to your cast and to Story & World'));
  }
  const touchName = e => { const b = cast.querySelector('[data-id="' + e.id + '"]'); if (b) { b.querySelector('b').textContent = e.name || 'Unnamed'; b.querySelector('small').textContent = e.fields.role || 'No role yet'; } };

  /* ---------- the design sheet ---------- */
  function sheet() {
    const e = C(), d = D(e), F = e.fields;
    const field = (lbl, el, cls) => h('label', { class: 'cd-field' + (cls ? ' ' + cls : '') }, h('span', null, lbl), el);
    const txt = (get, set, rows, ph, max = 600) => { const el = h(rows ? 'textarea' : 'input', { rows: rows || null, placeholder: ph, maxlength: max, value: get() || '', oninput: ev => { set(ev.target.value); save(); touchName(e); }, onchange: commit }); return rows ? h('span', { class: 'nx-field-row' }, el, dictBtn()) : el; };
    const pick = (list, get, set, aria) => h('select', { 'aria-label': aria, onchange: ev => { set(ev.target.value); done(); } }, list.map(o => { const [k, l] = Array.isArray(o) ? o : [o, o || 'Archetype']; return h('option', { value: k, selected: (get() || '') === k }, l); }));
    const roles = h('datalist', { id: 'cd-roles' }, ROLES.map(r => h('option', { value: r })));
    const swatches = h('div', { class: 'cd-pal', role: 'group', 'aria-label': 'Colour palette' },
      d.palette.map((c, i) => h('span', { class: 'cd-sw' + (c === ink && tool === 'pen' ? ' on' : '') },
        h('button', { style: 'background:' + c, title: 'Draw with this colour', 'aria-label': 'Draw with ' + c, onclick: () => { ink = c; tool = 'pen'; sheetTools(); } }),
        h('input', { type: 'color', value: c, 'aria-label': 'Change palette colour ' + (i + 1), onchange: ev => { d.palette[i] = ev.target.value; ink = ev.target.value; done(); draw(); } }),
        d.palette.length > 1 ? h('button', { class: 'cd-x', title: 'Remove this colour', 'aria-label': 'Remove colour ' + (i + 1), onclick: () => { d.palette.splice(i, 1); done(); draw(); } }, '×') : null)),
      d.palette.length < 8 ? h('button', { class: 'cd-add', title: 'Add a colour', 'aria-label': 'Add a colour', onclick: () => { d.palette.push('#888888'); done(); draw(); } }, '+') : null);
    const tools = h('div', { class: 'cd-tools', role: 'toolbar', 'aria-label': 'Sketch tools' });
    function sheetTools() { tools.replaceChildren(
      h('button', { class: tool === 'pen' ? 'on' : '', 'aria-pressed': String(tool === 'pen'), onclick: () => { tool = 'pen'; sheetTools(); } }, 'Pen'), h('button', { class: tool === 'erase' ? 'on' : '', 'aria-pressed': String(tool === 'erase'), onclick: () => { tool = 'erase'; sheetTools(); } }, 'Eraser'),
      h('select', { 'aria-label': 'Brush', title: 'Brush', onchange: ev => { kind = ev.target.value; tool = 'pen'; } }, ['pen', 'pencil', 'marker', 'airbrush'].map(v => h('option', { value: v, selected: v === kind }, BRUSHES[v].name))),
      h('select', { 'aria-label': 'Pen size', onchange: ev => { size = +ev.target.value; } }, [[2, 'Thin'], [4, 'Medium'], [9, 'Thick'], [18, 'Marker']].map(([v, l]) => h('option', { value: v, selected: v === size }, l))),
      h('span', { class: 'cd-ink', style: 'background:' + ink, title: 'Current ink' }), btn('Undo', undoStroke), btn('Clear', clearPad), btn('Use a picture…', fromFile, 'Put a reference picture or photo on the sheet')); }
    sheetTools();
    const beats = h('ol', { class: 'cd-beats' }, d.beats.map((b, i) => h('li', null, h('i', null, String(i + 1)),
      h('select', { 'aria-label': 'Chapter for beat ' + (i + 1), onchange: ev => { b.chapter = ev.target.value; done(); } }, h('option', { value: '' }, 'Any chapter'), chapters().map(c => h('option', { value: c.id, selected: b.chapter === c.id }, c.name))),
      h('input', { value: b.text || '', placeholder: 'What happens to them here?', maxlength: 240, 'aria-label': 'Beat ' + (i + 1), oninput: ev => { b.text = ev.target.value; save(); } }),
      btn('↑', () => { if (i) { d.beats.splice(i - 1, 0, d.beats.splice(i, 1)[0]); done(); draw(); } }, 'Move earlier'), btn('×', () => { d.beats.splice(i, 1); done(); draw(); }, 'Remove this beat'))));
    return [
      h('section', { class: 'sd-card cd-sheet' }, h('div', { class: 'cd-line' }, h('input', { class: 'cd-name', value: e.name, 'aria-label': 'Character name', placeholder: 'Name', maxlength: 80, oninput: ev => { e.name = ev.target.value; save(); touchName(e); } }),
          h('span', { class: 'st-spacer' }), btn('Open in Story & World', () => { ctx.storyShow && ctx.storyShow(e.id); ctx.goStudio('story'); }, 'See this character in your world bible, with their links and notes'), btn('Delete', async () => { if (!await askConfirm(ctx, 'Delete ' + (e.name || 'this character') + ' from your cast and from Story & World? You can undo this.', { title: 'Delete this character?', ok: 'Delete', danger: true })) return; const i = L.entries.indexOf(e); if (i < 0) return; L.entries.splice(i, 1); cur = null; done(); load(); draw(); }, null, 'danger')),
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
          h('div', { class: 'btns' }, btn('Add a beat', () => { d.beats.push({ id: uid(), chapter: '', text: '' }); done(); draw(); }), chapters().length ? btn('One beat per chapter', () => { chapters().forEach(c => { if (!d.beats.some(b => b.chapter === c.id)) d.beats.push({ id: uid(), chapter: c.id, text: '' }); }); done(); draw(); }, 'Add an empty beat for every chapter this character is not in yet') : null)))];
  }

  /* ---------- character sheet picture ---------- */
  function wrap(g, text, x, y, w, lh, max) { const words = String(text || '').split(/\s+/); let line = '', n = 0; for (const wd of words) { const t = line ? line + ' ' + wd : wd; if (g.measureText(t).width > w && line) { g.fillText(line, x, y + n * lh); line = wd; if (++n >= max) return n; } else line = t; } if (line) { g.fillText(line, x, y + n * lh); n++; } return n; }
  async function exportSheet() {
    const e = C(); if (!e) return ctx.toast('Pick a character first.'); const d = D(e), F = e.fields, c = document.createElement('canvas'); c.width = 1600; c.height = 1100; const g = c.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, 1600, 1100); g.fillStyle = '#16171a'; g.font = '700 48px Geist, system-ui, sans-serif'; g.fillText(e.name || 'Character', 60, 90);
    g.font = '400 22px Geist, system-ui, sans-serif'; g.fillStyle = '#575b65'; g.fillText([F.role, d.archetype, d.traits].filter(Boolean).join(' · '), 60, 130);
    g.strokeStyle = '#d4d6db'; g.lineWidth = 2; g.strokeRect(60, 160, 1480, 1480 * H / W); ['Front', 'Side', 'Back'].forEach((t, i) => { g.fillStyle = '#a3a3a3'; g.font = '600 16px Geist, system-ui, sans-serif'; g.fillText(t.toUpperCase(), 80 + i * 1480 / 3, 186); if (i) { g.beginPath(); g.moveTo(60 + i * 1480 / 3, 160); g.lineTo(60 + i * 1480 / 3, 160 + 1480 * H / W); g.stroke(); } });
    g.drawImage(pad, 60, 160, 1480, 1480 * H / W);
    const y0 = 160 + 1480 * H / W + 40; d.palette.forEach((col, i) => { g.fillStyle = col; g.fillRect(60 + i * 90, y0, 70, 70); g.strokeStyle = '#d4d6db'; g.strokeRect(60 + i * 90, y0, 70, 70); g.fillStyle = '#575b65'; g.font = '400 14px Geist Mono, monospace'; g.fillText(col, 60 + i * 90, y0 + 92); });
    const col = (x, title, rows) => { let y = y0 + 140; g.fillStyle = '#16171a'; g.font = '700 22px Geist, system-ui, sans-serif'; g.fillText(title, x, y); y += 34; rows.filter(r => r[1]).forEach(([k, v]) => { g.fillStyle = '#575b65'; g.font = '600 15px Geist, system-ui, sans-serif'; g.fillText(k.toUpperCase(), x, y); g.fillStyle = '#16171a'; g.font = '400 19px Geist, system-ui, sans-serif'; y += 24 + wrap(g, v, x, y + 2, 440, 24, 3) * 24 + 8; }); };
    col(60, 'Who they are', [['Wants', F.want], ['Fears', F.fear], ['Strength', d.strength], ['Flaw', d.flaw], ['Looks', F.look], ['Talks', F.voice]]);
    col(580, 'Arc' + (d.arc.type ? ' (' + d.arc.type + ')' : ''), [['At the start', d.arc.start], ['Turning point', d.arc.turn], ['At the end', d.arc.end]]);
    col(1100, 'Storyline', d.beats.filter(b => b.text).slice(0, 6).map((b, i) => { const ch = chapters().find(x => x.id === b.chapter); return [(i + 1) + (ch ? ' · ' + ch.name : ''), b.text]; }));
    const blob = await new Promise(res => c.toBlob(res, 'image/png')); if (!blob) return ctx.toast('The sheet could not be made.', { err: true }); if (await ctx.download(((e.name || 'character').replace(/[^\w -]+/g, '').trim().replace(/\s+/g, '-').toLowerCase() || 'character') + '-character-sheet.png', blob)) ctx.toast('Character sheet saved.');
  }

  /* ---------- AI and other studios change characters through update(); ai.js owns the prompts (buttons carry data-ai) ---------- */
  const T = (v, n = 600) => String(v == null ? '' : v).replace(/[\u0000-\u0008\u000b-\u001f]/g, '').trim().slice(0, n);
  // update(id, { name, role, want, fear, look, voice, archetype, traits, strength, flaw, backstory, palette: ['#rrggbb'], arcType | arc: { type, start, turn, end }, arcStart, arcTurn, arcEnd, beats: ['…'] })
  function update(id, f) {
    fresh(); const e = chars().find(x => x.id === id); if (!e || !f || typeof f !== 'object') return { ok: false, count: 0, note: 'That character is not in the cast.' }; commit(); const d = D(e), F = e.fields; let count = 0;
    const put = (obj, k, v, n) => { if (v == null) return; const t = T(v, n); if (t && obj[k] !== t) { obj[k] = t; count++; } };
    put(e, 'name', f.name, 80); put(F, 'role', f.role, 80); put(F, 'want', f.want); put(F, 'fear', f.fear); put(F, 'look', f.look); put(F, 'voice', f.voice, 160);
    if (f.archetype != null && ARCHES.includes(f.archetype) && d.archetype !== f.archetype) { d.archetype = f.archetype; count++; }
    put(d, 'traits', f.traits, 160); put(d, 'strength', f.strength, 120); put(d, 'flaw', f.flaw, 120); put(d, 'backstory', f.backstory, 1200);
    const arc = f.arc && typeof f.arc === 'object' ? f.arc : {}, at = arc.type ?? f.arcType; if (['positive', 'negative', 'flat'].includes(at) && d.arc.type !== at) { d.arc.type = at; count++; }
    put(d.arc, 'start', arc.start ?? f.arcStart); put(d.arc, 'turn', arc.turn ?? f.arcTurn); put(d.arc, 'end', arc.end ?? f.arcEnd);
    if (Array.isArray(f.palette)) { const p = f.palette.filter(c => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c)).slice(0, 8); if (p.length) { d.palette = p; if (e.id === cur) ink = p[0]; count++; } }
    if (Array.isArray(f.beats)) { const bs = f.beats.slice(0, 8).map(b => T(typeof b === 'object' && b ? b.text : b, 240)).filter(Boolean); if (bs.length) { d.beats = d.beats.concat(bs.map(text => ({ id: uid(), chapter: '', text }))).slice(0, 24); count++; } }
    if (!count) return { ok: false, count: 0, note: 'Nothing changed.' }; done(); if (open) draw(); return { ok: true, count, note: (e.name || 'The character') + ' was updated.' };
  }
  const describe = e => { const d = D(e), F = e.fields; return { id: e.id, name: e.name, role: F.role || '', archetype: d.archetype || '', traits: d.traits || '', strength: d.strength || '', flaw: d.flaw || '', want: F.want || '', fear: F.fear || '', look: F.look || '', voice: F.voice || '', backstory: d.backstory || '', arc: { ...d.arc }, palette: d.palette.slice(), beats: d.beats.map(b => b.text).filter(Boolean) }; };
  if (ctx.library) {
    ctx.library.provide('chars', () => { const es = ((ctx.project.lore && ctx.project.lore.entries) || []).filter(e => e && e.type === 'char'), out = [];
      es.slice(0, 30).forEach(e => { const d = e.design || {}; if (d.sheet) out.push({ id: 'chars:sheet:' + e.id, kind: 'image', name: (e.name || 'Character') + ' sketch', main: open && e.id === cur, thumb: d.sheet, get: async () => ({ url: d.sheet }) });
        if (Array.isArray(d.palette) && d.palette.length) out.push({ id: 'chars:palette:' + e.id, kind: 'palette', name: (e.name || 'Character') + ' palette', colors: d.palette.slice(), get: async () => ({ colors: d.palette.slice() }) }); }); return out; });
    ctx.library.accept('chars', { kinds: ['image', 'palette'], label: 'Character sheet', async take(item) { fresh(); commit(); let e = C(); if (!e) { e = add(T(item.name, 60) || 'New character'); }
      if (item.kind === 'palette') { const p = ((await item.get()).colors || []).filter(c => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c)).slice(0, 8); if (!p.length) return { ok: false, note: 'That palette has no colours to use.' }; D(e).palette = p; ink = p[0]; done(); if (open) draw(); return { ok: true, note: (e.name || 'The character') + ' now uses the “' + item.name + '” colours.' }; }
      const src = await ctx.library.toCanvas(item), c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'), d = D(e);
      const base = d.sheet ? await new Promise(res => { const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = d.sheet; }) : null; if (base) g.drawImage(base, 0, 0, W, H);
      const k = Math.min(W / 3 / src.width, H / src.height), w = src.width * k, hh = src.height * k; g.drawImage(src, (W / 3 - w) / 2, (H - hh) / 2, w, hh); d.sheet = c.toDataURL('image/png'); done(); if (open) draw(); return { ok: true, note: '“' + item.name + '” is on ' + (e.name || 'the character') + '’s sheet, in the Front space. Draw over it.' }; } });
  }

  /* ---------- chrome ---------- */
  function bar() { const e = C(), cs = chars();
    top.replaceChildren(ctx.pageTabs('chars'), h('div', { class: 'nx-toolbar' }, h('span', { class: 'st-spacer' }), h('button', { class: 'ai', 'data-ai': 'char.starter', title: 'Describe a character in a sentence and get a first draft to edit' }, 'AI starter'),
      e ? h('button', { class: 'ai', 'data-ai': 'char.coach', 'data-ai-arg': e.id, title: 'Claude reads this character and suggests three ways to make them stronger' }, 'Story coach') : null,
      toolTail(ctx, 'chars', { onExport: exportSheet, exportLabel: 'Save sheet', exportTitle: 'Save this character’s design sheet as one picture to print or hand in' })));
    ctx.status && ctx.status('chars', cs.length ? [{ k: 'CAST', v: cs.length }, e ? { k: 'CHARACTER', v: String(e.name || 'Unnamed').slice(0, 30) } : null, e ? { k: 'ROLE', v: (e.fields && e.fields.role) || 'none yet' } : null, e ? { k: 'COLOURS', v: D(e).palette.length } : null, e ? { k: 'BEATS', v: D(e).beats.length } : null, { k: 'TOOL', v: tool === 'erase' ? 'Eraser' : 'Pen' }].filter(Boolean) : [{ k: 'HINT', v: 'Design your first character' }]); }
  function draw() {
    if (!open) return; bar(); castList(); const e = C();
    if (!e) { body.replaceChildren(h('div', { class: 'sd-card sb-empty nx-empty' }, h('h2', null, 'Character Design'), h('p', null, 'Design the people, creatures and robots of your world before you draw, animate or film them. Sketch a front, side and back view, choose their colours, give them a personality, and plan how they change across your story. Every character here is also in Story & World.'),
      h('div', { class: 'btns' }, btn('Design my first character', () => { add('My hero'); draw(); }, null, 'primary'), h('button', { class: 'ai', 'data-ai': 'char.starter' }, 'AI character starter')))); return; }
    if (!main.isConnected || !cast.isConnected) body.replaceChildren(cast, main);
    main.replaceChildren(...sheet()); showPad();
  }
  ctx.openCharacters = () => { if (ctx.playing) ctx.stopPlay(); open = true; root.hidden = false; fresh(); draw(); };
  ctx.closeCharacters = () => { open = false; root.hidden = true; };
  ctx.characters = Object.assign(ctx.characters || {}, { add: n => { fresh(); commit(); const e = add(T(n, 80) || undefined); draw(); return e; }, update, get: id => { fresh(); const e = chars().find(x => x.id === (id || cur)); return e ? describe(e) : null; },
    current: () => { fresh(); const e = C(); return e ? describe(e) : null; }, archetypes: ARCHES.filter(Boolean), exportSheet: () => { fresh(); return exportSheet(); }, undo: () => stack.undo(), redo: () => stack.redo() });
  Object.defineProperty(ctx.characters, 'list', { configurable: true, get() { fresh(); return chars(); } });   // an array of the character entries ({ id, name, fields, design })
  /* shared tool registry */
  if (ctx.tools && ctx.tools.adapt) { const press = label => { const b = [...root.querySelectorAll('button')].find(x => x.textContent.trim() === label); if (b) b.click(); return !!b; };
    ctx.tools.adapt('chars', {
      selection: () => { if (!open) return null; const e = C(); return e ? { kind: 'character', id: e.id, name: (e.name || 'Character').slice(0, 30), rect: pad.getBoundingClientRect() } : null; },
      current: () => tool === 'erase' ? 'erase' : 'draw',
      tools: { draw: { apply: () => { tool = 'pen'; if (open) draw(); } }, erase: { apply: () => { tool = 'erase'; if (open) draw(); } },
        text: { noSelection: true, apply: () => { const t = body.querySelector('input[type="text"],textarea'); if (t) t.focus(); } },
        delete: { ownKey: true, enabled: () => !!C(), apply: () => { press('Delete'); } },
        send: { noSelection: true, apply: () => { const b = root.querySelector('.nx-send'); if (b) b.click(); } } } }); }
}
