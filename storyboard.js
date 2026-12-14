// Nexus Studio — Storyboard, part of the Pre-Production Workspace. Plan a film, cutscene or game level shot by shot: sketch each panel (or snap
// it from your world), say what happens, what is said and how the camera moves, then play it as an animatic or send it to Video.
import { h } from './ui.js';
const uid = () => Math.random().toString(36).slice(2, 10);
const W = 640, H = 360;
const SHOTS = [['', 'Shot size'], ['EWS', 'Extreme wide'], ['WS', 'Wide'], ['MS', 'Medium'], ['CU', 'Close-up'], ['ECU', 'Extreme close-up'], ['OTS', 'Over the shoulder'], ['POV', 'Point of view'], ['HI', 'High angle'], ['LO', 'Low angle']];
const MOVES = [['', 'Camera still'], ['pan', 'Pan'], ['tilt', 'Tilt'], ['in', 'Push in'], ['out', 'Pull out'], ['track', 'Track / follow'], ['hand', 'Handheld'], ['cut', 'Quick cuts']];
const INKS = ['#16171a', '#6b7280', '#2563eb', '#dc2626', '#16a34a', '#f59e0b'];
const label = (list, k) => (list.find(x => x[0] === k) || ['', ''])[1];

export function initStoryboard(ctx) {
  const { bus } = ctx;
  const root = h('div', { id: 'storyboard', class: 'studio', hidden: true, role: 'dialog', 'aria-label': 'Storyboard' }); document.body.append(root);
  const top = h('div', { class: 'st-top' }), body = h('div', { class: 'sb-body' }); root.append(top, body);
  const grid = h('div', { class: 'sb-grid', role: 'list', 'aria-label': 'Storyboard panels' }), side = h('aside', { class: 'sb-side', 'aria-label': 'Selected panel' });
  let S, open = false, cur = null, tool = 'pen', ink = INKS[0], size = 4, undo = [], busy = false, anim = null;
  const pad = h('canvas', { class: 'sb-pad', width: W, height: H, 'aria-label': 'Sketch pad for this panel', tabindex: 0 }), px = pad.getContext('2d', { willReadFrequently: true });
  const save = () => { ctx.project.storyboard = S; bus.emit('changed'); };
  const load = () => { const s = ctx.project.storyboard; S = s && Array.isArray(s.panels) ? s : { panels: [] }; ctx.project.storyboard = S; if (!S.panels.some(p => p.id === cur)) cur = S.panels[0] ? S.panels[0].id : null; undo = []; };
  bus.on('project-loaded', () => { if (open) { load(); draw(); } });
  bus.on('shared-part', p => { if (p === 'storyboard' && open) { load(); draw(); } });
  const P = () => S.panels.find(p => p.id === cur), idx = () => S.panels.findIndex(p => p.id === cur);
  const total = () => S.panels.reduce((a, p) => a + (+p.dur || 3), 0);
  const btn = (text, fn, title, cls) => h('button', { class: cls || '', title: title || null, onclick: fn }, text);
  function add(extra, at) { const p = { id: uid(), img: '', photo: false, shot: '', cam: '', action: '', dialogue: '', dur: 3, ...extra }; S.panels.splice(at == null ? S.panels.length : at, 0, p); cur = p.id; undo = []; return p; }

  /* ---------- sketch pad ---------- */
  const blank = () => { px.fillStyle = '#fff'; px.fillRect(0, 0, W, H); };
  function showPad() { const p = P(); blank(); if (p && p.img) { const im = new Image(); im.onload = () => { if (P() === p) px.drawImage(im, 0, 0, W, H); }; im.src = p.img; } }
  function keep() { const p = P(); if (!p) return; p.img = p.photo ? pad.toDataURL('image/jpeg', .85) : pad.toDataURL('image/png'); save(); const im = grid.querySelector('[data-id="' + p.id + '"] img'); if (im) im.src = p.img; else touch(p); }
  const snap = () => { undo.push(px.getImageData(0, 0, W, H)); if (undo.length > 20) undo.shift(); };
  let stroke = null;
  const at = e => { const r = pad.getBoundingClientRect(); return [(e.clientX - r.left) * W / r.width, (e.clientY - r.top) * H / r.height]; };
  pad.addEventListener('pointerdown', e => { if (!P()) return; e.preventDefault(); pad.setPointerCapture(e.pointerId); snap(); stroke = at(e); px.lineCap = px.lineJoin = 'round'; px.strokeStyle = tool === 'erase' ? '#fff' : ink; px.lineWidth = tool === 'erase' ? size * 5 : size; px.beginPath(); px.moveTo(...stroke); px.lineTo(stroke[0] + .01, stroke[1]); px.stroke(); });
  pad.addEventListener('pointermove', e => { if (!stroke) return; const q = at(e); px.beginPath(); px.moveTo(...stroke); px.lineTo(...q); px.stroke(); stroke = q; });
  const endStroke = () => { if (!stroke) return; stroke = null; keep(); };
  pad.addEventListener('pointerup', endStroke); pad.addEventListener('pointercancel', endStroke);
  function undoStroke() { const d = undo.pop(); if (!d) return ctx.toast('Nothing to undo on this panel.'); px.putImageData(d, 0, 0); keep(); }
  function clearPad() { const p = P(); if (!p) return; snap(); p.photo = false; blank(); keep(); }
  function cover(src) { const k = Math.max(W / src.width, H / src.height), w = src.width * k, hh = src.height * k; snap(); blank(); px.drawImage(src, (W - w) / 2, (H - hh) / 2, w, hh); P().photo = true; keep(); }
  function fromWorld() { if (!P()) add(); try { ctx.renderer.render(ctx.scene, ctx.camera); cover(ctx.renderer.domElement); draw(); ctx.toast('This panel now shows your world. Draw over it to plan the shot.'); } catch (e) { ctx.toast('Could not take a snapshot of the world.', { err: true }); } }
  function fromFile() { const f = h('input', { type: 'file', accept: 'image/*' }); f.onchange = () => { const file = f.files[0]; if (!file) return; const im = new Image(); im.onload = () => { if (!P()) add(); cover(im); URL.revokeObjectURL(im.src); draw(); }; im.onerror = () => ctx.toast('That picture could not be opened.', { err: true }); im.src = URL.createObjectURL(file); }; f.click(); }

  /* ---------- panels ---------- */
  function move(d) { const i = idx(), j = i + d; if (i < 0 || j < 0 || j >= S.panels.length) return; const [p] = S.panels.splice(i, 1); S.panels.splice(j, 0, p); save(); draw(); }
  function dup() { const p = P(); if (!p) return; add({ ...p, id: uid() }, idx() + 1); save(); draw(); }
  function del() { const i = idx(); if (i < 0) return; if (!confirm('Delete panel ' + (i + 1) + '?')) return; S.panels.splice(i, 1); cur = (S.panels[Math.min(i, S.panels.length - 1)] || {}).id || null; undo = []; save(); draw(); }
  let dragId = null;
  const inner = (p, i) => [p.img ? h('img', { src: p.img, alt: '', draggable: 'false' }) : h('span', { class: 'sb-nopic' }, 'No sketch yet'),
    h('span', { class: 'sb-meta' }, h('b', null, String(i + 1)), h('span', null, [p.shot, p.cam ? label(MOVES, p.cam) : ''].filter(Boolean).join(' · ') || 'Shot'), h('span', { class: 'sb-dur' }, (+p.dur || 3) + ' s')),
    h('span', { class: 'sb-act' }, p.action || 'What happens in this shot?'), p.dialogue ? h('span', { class: 'sb-say' }, '“' + p.dialogue + '”') : null];
  // Change one card in place. Rebuilding the grid or the top bar while a field loses focus would swallow the click that took the focus.
  const totalEl = h('span', { class: 'sb-total' }), sum = () => { totalEl.textContent = S.panels.length + (S.panels.length === 1 ? ' panel · ' : ' panels · ') + total().toFixed(1) + ' s'; };
  function touch(p) { const el = grid.querySelector('[data-id="' + p.id + '"] .sb-pick'); if (el) el.replaceChildren(...inner(p, S.panels.indexOf(p)).filter(Boolean)); sum(); }
  function cards() {
    grid.replaceChildren(...S.panels.map((p, i) => h('div', { class: 'sb-card' + (p.id === cur ? ' on' : ''), role: 'listitem', 'data-id': p.id, draggable: 'true',
      ondragstart: e => { dragId = p.id; e.dataTransfer.effectAllowed = 'move'; }, ondragover: e => { if (dragId && dragId !== p.id) e.preventDefault(); },
      ondrop: e => { e.preventDefault(); const a = S.panels.findIndex(x => x.id === dragId), b = S.panels.findIndex(x => x.id === p.id); dragId = null; if (a < 0 || b < 0) return; const [m] = S.panels.splice(a, 1); S.panels.splice(b, 0, m); save(); cards(); } },
      h('button', { class: 'sb-pick', 'aria-label': 'Panel ' + (i + 1) + (p.action ? ': ' + p.action.slice(0, 60) : ''), 'aria-pressed': String(p.id === cur), onclick: () => { cur = p.id; undo = []; draw(); } }, inner(p, i)))),
      h('button', { class: 'sb-add', onclick: () => { add(); save(); draw(); } }, h('span', { 'aria-hidden': 'true' }, '+'), 'Add a panel'));
  }
  function editor() {
    const p = P(); if (!p) { side.replaceChildren(); side.hidden = true; return; } side.hidden = false; const i = idx();
    const field = (lbl, el) => h('label', { class: 'sb-field' }, lbl, el);
    const sel = (list, key, aria) => h('select', { 'aria-label': aria, onchange: e => { p[key] = e.target.value; save(); touch(p); } }, list.map(([k, l]) => h('option', { value: k, selected: p[key] === k }, k && list === SHOTS ? k + ' · ' + l : l)));
    const text = (key, rows, ph, max) => h('textarea', { rows, placeholder: ph, maxlength: max, value: p[key] || '', oninput: e => { p[key] = e.target.value; save(); touch(p); } });
    side.replaceChildren(
      h('div', { class: 'sb-head' }, h('h3', null, 'Panel ' + (i + 1) + ' of ' + S.panels.length), btn('←', () => move(-1), 'Move this panel earlier'), btn('→', () => move(1), 'Move this panel later'), btn('Duplicate', dup), btn('Delete', del, null, 'danger')),
      h('div', { class: 'sb-tools', role: 'toolbar', 'aria-label': 'Sketch tools' },
        h('button', { class: tool === 'pen' ? 'on' : '', 'aria-pressed': String(tool === 'pen'), onclick: () => { tool = 'pen'; editor(); } }, 'Pen'), h('button', { class: tool === 'erase' ? 'on' : '', 'aria-pressed': String(tool === 'erase'), onclick: () => { tool = 'erase'; editor(); } }, 'Eraser'),
        INKS.map(c => h('button', { class: 'sb-ink' + (c === ink && tool === 'pen' ? ' on' : ''), style: 'background:' + c, title: 'Ink colour', 'aria-label': 'Ink colour ' + c, 'aria-pressed': String(c === ink), onclick: () => { ink = c; tool = 'pen'; editor(); } })),
        h('select', { 'aria-label': 'Pen size', onchange: e => { size = +e.target.value; } }, [[2, 'Thin'], [4, 'Medium'], [9, 'Thick']].map(([v, l]) => h('option', { value: v, selected: v === size }, l))),
        btn('Undo', undoStroke), btn('Clear', clearPad, 'Wipe this sketch')),
      pad,
      h('div', { class: 'sb-row' }, btn('Snapshot my world', fromWorld, 'Use what the World camera sees as this panel'), btn('Use a picture…', fromFile, 'Use a picture from this device')),
      h('div', { class: 'sb-row sb-two' }, field('Shot', sel(SHOTS, 'shot', 'Shot size')), field('Camera', sel(MOVES, 'cam', 'Camera move')), field('Seconds', h('input', { type: 'number', min: .5, max: 60, step: .5, value: p.dur || 3, onchange: e => { p.dur = Math.min(60, Math.max(.5, +e.target.value || 3)); e.target.value = p.dur; save(); touch(p); } }))),
      field('What happens', text('action', 3, 'The hero opens the door and sees the flooded city.', 300)),
      field('What is said or heard', text('dialogue', 2, 'A line of speech, a sound or music cue.', 200)));
    showPad();
  }

  /* ---------- helpers that fill the board ---------- */
  function fromChapters() {
    const ch = ((ctx.project.lore && ctx.project.lore.entries) || []).filter(e => e.type === 'chapter');
    if (!ch.length) return ctx.toast('There are no chapters yet. Write some in Story & World, then come back.');
    ch.slice(0, 24).forEach(e => add({ action: (e.name + (e.fields && e.fields.goal ? ': ' + e.fields.goal : '')).slice(0, 300) })); cur = S.panels[S.panels.length - ch.slice(0, 24).length].id; save(); draw();
    ctx.toast(Math.min(24, ch.length) + (ch.length === 1 ? ' chapter is now a panel.' : ' chapters are now panels.') + ' Sketch each one.');
  }
  async function aiShots() {
    if (busy) return; const idea = h('textarea', { rows: 3, 'aria-label': 'What happens in this scene', placeholder: 'For example: a robot finds a seed in a junkyard and hides it from a storm.', maxlength: 400 });
    ctx.modal(h('div', null, h('h3', null, 'Draft a shot list'), h('p', { class: 'hint' }, 'Describe the scene. Claude suggests six shots with a shot size, a camera move and what happens. You do the drawing and change anything you like.'), h('label', { class: 'ac-field' }, 'What happens in this scene?', idea),
      h('div', { class: 'btns' }, h('button', { onclick: ctx.closeModal }, 'Cancel'), h('button', { class: 'primary', onclick: async () => {
        const t = idea.value.trim(); if (!t) return idea.focus(); ctx.closeModal(); busy = true; ctx.toast('Drafting a shot list…');
        try { const s = window.claude && await window.claude.use('sample'); if (!s) throw 0;
          const r = await s(`A student is storyboarding this scene in a classroom media studio: "${t}". Suggest 6 shots that tell it clearly, with variety in shot size. Reply with ONLY a JSON array of objects: {"shot": one of EWS, WS, MS, CU, ECU, OTS, POV, HI, LO; "cam": one of "", pan, tilt, in, out, track, hand; "action": one short sentence of what we see; "dialogue": a short line or sound cue, or ""; "dur": seconds, 2 to 6}. Keep it suitable for school.`, { modelTier: 'fast', cache: false });
          const arr = JSON.parse((r.text.match(/\[[\s\S]*\]/) || [r.text])[0]).slice(0, 8); const n0 = S.panels.length;
          arr.forEach(a => add({ shot: SHOTS.some(x => x[0] === a.shot) ? a.shot : '', cam: MOVES.some(x => x[0] === a.cam) ? a.cam : '', action: String(a.action || '').slice(0, 300), dialogue: String(a.dialogue || '').slice(0, 200), dur: Math.min(10, Math.max(1, +a.dur || 3)) }));
          if (S.panels[n0]) cur = S.panels[n0].id; save(); draw(); ctx.toast(arr.length + ' shots added. Now sketch them.');
        } catch (e) { ctx.toast('The AI helper is not available here. Open this studio inside Claude to use it.', { err: true }); } busy = false; } }, 'Draft shots'))));
  }

  /* ---------- outputs ---------- */
  const imgOf = p => new Promise(res => { if (!p.img) return res(null); const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = p.img; });
  function wrap(g, text, x, y, w, lh, max) { const words = String(text).split(/\s+/); let line = '', n = 0; for (const wd of words) { const t = line ? line + ' ' + wd : wd; if (g.measureText(t).width > w && line) { g.fillText(line, x, y + n * lh); line = wd; if (++n >= max) return n; } else line = t; } if (line) { g.fillText(line, x, y + n * lh); n++; } return n; }
  async function frame(p, i) {                                        // a clean 16:9 frame for Video: the sketch, or a card with the words when there is none
    const c = document.createElement('canvas'); c.width = 1280; c.height = 720; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 1280, 720); const im = await imgOf(p);
    if (im) g.drawImage(im, 0, 0, 1280, 720); else { g.fillStyle = '#16171a'; g.font = '600 44px Geist, system-ui, sans-serif'; g.fillText('Shot ' + (i + 1), 80, 140); g.font = '400 34px Geist, system-ui, sans-serif'; wrap(g, p.action || '', 80, 220, 1120, 46, 8); }
    return c.toDataURL('image/jpeg', .88);
  }
  async function toVideo() {
    if (!S.panels.length) return ctx.toast('Add a panel first.'); if (!ctx.videoAdd) return ctx.toast('The Video studio is not available.', { err: true });
    const list = S.panels.slice(0, 40), frames = []; for (let i = 0; i < list.length; i++) frames.push(await frame(list[i], i));
    ctx.goStudio('video'); list.forEach((p, i) => ctx.videoAdd({ kind: 'image', data: frames[i], name: 'Shot ' + (i + 1), dur: +p.dur || 3 }));
    ctx.toast(list.length + (list.length === 1 ? ' shot is' : ' shots are') + ' on the Video timeline, in order. Replace each with the real footage as you make it.');
  }
  async function sheet() {
    if (!S.panels.length) return ctx.toast('Add a panel first.');
    const cols = 3, cw = 420, ih = 236, ch = ih + 150, m = 40, rows = Math.ceil(S.panels.length / cols), c = document.createElement('canvas'); c.width = m * 2 + cols * cw + (cols - 1) * 24; c.height = m * 2 + 50 + rows * (ch + 24);
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.fillStyle = '#16171a'; g.font = '600 26px Geist, system-ui, sans-serif'; g.fillText(((ctx.$('proj-name') && ctx.$('proj-name').value) || 'Storyboard') + ' · storyboard', m, m + 22);
    g.font = '400 15px Geist, system-ui, sans-serif'; g.fillStyle = '#6b7280'; g.fillText(S.panels.length + ' panels · ' + total().toFixed(1) + ' s', m, m + 46);
    for (let i = 0; i < S.panels.length; i++) { const p = S.panels[i], x = m + (i % cols) * (cw + 24), y = m + 70 + Math.floor(i / cols) * (ch + 24), im = await imgOf(p);
      if (im) g.drawImage(im, x, y, cw, ih); g.strokeStyle = '#16171a'; g.lineWidth = 2; g.strokeRect(x, y, cw, ih);
      g.fillStyle = '#16171a'; g.font = '600 15px Geist, system-ui, sans-serif'; g.fillText((i + 1) + '  ' + [p.shot, p.cam ? label(MOVES, p.cam) : '', (+p.dur || 3) + ' s'].filter(Boolean).join(' · '), x, y + ih + 24);
      g.font = '400 14px Geist, system-ui, sans-serif'; const n = wrap(g, p.action || '', x, y + ih + 48, cw, 19, 3); if (p.dialogue) { g.fillStyle = '#6b7280'; g.font = 'italic 400 14px Geist, system-ui, sans-serif'; wrap(g, '“' + p.dialogue + '”', x, y + ih + 52 + n * 19, cw, 19, 2); } }
    c.toBlob(b => { const a = h('a', { href: URL.createObjectURL(b), download: 'storyboard.png' }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); });
  }
  function stopAnim() { if (!anim) return; clearTimeout(anim.t); anim.el.remove(); anim = null; }
  function play() {
    if (!S.panels.length) return ctx.toast('Add a panel first.'); stopAnim(); let i = 0;
    const pic = h('img', { alt: '' }), none = h('div', { class: 'sb-an-none' }), cap = h('p', { class: 'sb-an-cap', 'aria-live': 'polite' }), count = h('span', { class: 'sb-an-n' }), fill = h('i'), el = h('div', { class: 'sb-anim', role: 'dialog', 'aria-label': 'Animatic', tabindex: -1, onkeydown: e => { if (e.key === 'Escape') stopAnim(); } },
      h('div', { class: 'sb-an-top' }, count, h('span', { class: 'st-spacer' }), btn('Stop', stopAnim, 'Stop the animatic (Esc)')), h('div', { class: 'sb-an-stage' }, pic, none), cap, h('div', { class: 'sb-an-bar' }, fill));
    const show = () => { const p = S.panels[i]; if (!p) return stopAnim(); const d = +p.dur || 3; pic.hidden = !p.img; none.hidden = !!p.img; if (p.img) pic.src = p.img; else none.textContent = p.action || 'Shot ' + (i + 1);
      cap.textContent = p.dialogue ? '“' + p.dialogue + '”' : (p.img ? p.action : ''); count.textContent = 'Shot ' + (i + 1) + ' of ' + S.panels.length + (p.shot ? ' · ' + p.shot : '') + (p.cam ? ' · ' + label(MOVES, p.cam) : '');
      fill.style.transition = 'none'; fill.style.width = '0'; void fill.offsetWidth; fill.style.transition = 'width ' + d + 's linear'; fill.style.width = '100%'; anim.t = setTimeout(() => { i++; show(); }, d * 1000); };
    anim = { el, t: 0 }; root.append(el); el.focus(); show();
  }

  /* ---------- chrome ---------- */
  function bar() {
    sum(); top.replaceChildren(ctx.pageTabs('storyboard'), h('span', { class: 'st-spacer' }),
      btn('Save sheet', sheet, 'Download the whole storyboard as one picture to print or hand in'), btn('Send to Video', toVideo, 'Put every panel on the Video timeline, in order, for the time you set'), btn('▶ Play animatic', play, 'Play the panels in order, each for its seconds', 'primary'));
  }
  function draw() {
    if (!open) return; bar();
    if (!S.panels.length) { body.replaceChildren(h('div', { class: 'sd-card sb-empty' }, h('h2', null, 'Storyboard'), h('p', null, 'Plan your film, cutscene or level one shot at a time. Each panel has a sketch, a shot size, a camera move, what happens and how long it lasts. When it reads well, play it as an animatic or send it to Video.'),
      h('div', { class: 'btns' }, btn('Add the first panel', () => { add(); save(); draw(); }, null, 'primary'), btn('From my chapters', fromChapters), btn('AI shot list', aiShots)))); return; }
    if (!grid.isConnected) body.replaceChildren(h('div', { class: 'sb-left' }, h('div', { class: 'sb-gridbar' }, btn('Add panel', () => { add(); save(); draw(); }, 'Add an empty panel at the end'), btn('From my chapters', fromChapters, 'Make one panel for each chapter in Story & World'), btn('AI shot list', aiShots, 'Claude drafts shots for a scene you describe. You do the drawing.'), h('span', { class: 'st-spacer' }), totalEl), grid), side); cards(); editor();
  }
  ctx.openStoryboard = () => { if (ctx.playing) ctx.stopPlay(); open = true; root.hidden = false; load(); draw(); };
  ctx.closeStoryboard = () => { stopAnim(); open = false; root.hidden = true; };
  ctx.storyboard = { get panels() { return S ? S.panels : []; }, add: x => { if (!S) load(); const p = add(x); save(); draw(); return p; }, play, stop: stopAnim, toVideo, sheet, get playing() { return !!anim; } };
}
