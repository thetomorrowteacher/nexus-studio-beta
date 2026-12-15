// Nexus Studio — Storyboard, part of the Pre-Production Workspace. Plan a film, cutscene or game level shot by shot: sketch each panel (or snap
// it from your world), say what happens, what is said and how the camera moves, then play it as an animatic or send it to Video.
import { h } from './ui.js';
import { askConfirm, snapStack, toolTail } from './commands.js';
import { createBrush, BRUSHES } from './brush.js';
// Layout for the shared tool bar wrapper and the small helper buttons the Pre-Production studios add. :where() keeps it easy for hud.css to override.
export function preStyle() { if (document.getElementById('nx-pre-style')) return; document.head.append(h('style', { id: 'nx-pre-style', textContent: ':where(.st-top>.nx-toolbar){display:flex;align-items:center;gap:6px;flex:1 1 auto!important;min-width:0}:where(.nx-field-row){display:flex;gap:6px;align-items:flex-start}:where(.nx-field-row>textarea,.nx-field-row>input){flex:1 1 auto;min-width:0}:where(.studio>.nx-status){flex:none}:where(.sc-ac){position:absolute;z-index:5;display:flex;flex-wrap:wrap;gap:4px;padding:4px;background:var(--s2,#151a2c);border:1px solid var(--line2,#33406a);border-radius:8px;box-shadow:0 8px 24px rgba(2,4,16,.5)}:where(.sc-ac button){font:inherit;font-size:12px;padding:4px 8px;border-radius:6px;border:1px solid transparent;background:var(--s3,#1c2238);color:var(--tx,#e6ebff);cursor:pointer}:where(.sc-ac button.on,.sc-ac button:hover){border-color:var(--ac,#00d4ff)}:where(.sc-row){position:relative}' })); }
export const dictBtn = (sel = 'textarea') => h('button', { class: 'nx-tool', type: 'button', 'data-dictate': sel, 'data-icon': 'mic', 'aria-label': 'Dictate', title: 'Talk instead of typing' });
export const ttsBtn = (sel, label = 'Read aloud') => h('button', { class: 'nx-tool', type: 'button', 'data-tts': sel, 'data-icon': 'speaker', 'aria-label': label, title: label });
const str = (v, n) => String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, n);
const uid = () => Math.random().toString(36).slice(2, 10);
const W = 640, H = 360;
const SHOTS = [['', 'Shot size'], ['EWS', 'Extreme wide'], ['WS', 'Wide'], ['MS', 'Medium'], ['CU', 'Close-up'], ['ECU', 'Extreme close-up'], ['OTS', 'Over the shoulder'], ['POV', 'Point of view'], ['HI', 'High angle'], ['LO', 'Low angle']];
const MOVES = [['', 'Camera still'], ['pan', 'Pan'], ['tilt', 'Tilt'], ['in', 'Push in'], ['out', 'Pull out'], ['track', 'Track / follow'], ['hand', 'Handheld'], ['cut', 'Quick cuts']];
const INKS = ['#16171a', '#6b7280', '#2563eb', '#dc2626', '#16a34a', '#f59e0b'];
const label = (list, k) => (list.find(x => x[0] === k) || ['', ''])[1];

export function initStoryboard(ctx) {
  const { bus } = ctx;
  const root = h('div', { id: 'storyboard', class: 'studio', hidden: true, role: 'dialog', 'aria-label': 'Storyboard' }); document.body.append(root);
  const top = h('div', { class: 'st-top' }), body = h('div', { class: 'sb-body nx-stage', 'data-hud': '' }), statusEl = h('div', { class: 'nx-status' }); root.append(top, body, statusEl); preStyle();
  const grid = h('div', { class: 'sb-grid', role: 'list', 'aria-label': 'Storyboard panels' }), side = h('aside', { class: 'sb-side nx-inspector nx-panel', 'aria-label': 'Selected panel' });
  let S, open = false, cur = null, tool = 'pen', ink = INKS[0], size = 4, kind = 'pen', anim = null, ct = 0;
  const pad = h('canvas', { class: 'sb-pad', width: W, height: H, 'aria-label': 'Sketch pad for this panel', tabindex: 0 }), px = pad.getContext('2d', { willReadFrequently: true, desynchronized: true });
  // Undo: every change to the board (panels, order, words and sketch strokes) is one step in a snapshot stack that the shell's Undo / Redo and Ctrl/Cmd+Z use.
  const stack = snapStack(ctx, 'storyboard', { get: () => S, set: s => { S = s; ctx.project.storyboard = S; if (!S.panels.some(p => p.id === cur)) cur = S.panels[0] ? S.panels[0].id : null; if (open) draw(); } });
  const commit = () => { clearTimeout(ct); ct = 0; stack.commit(); };
  const save = () => { ctx.project.storyboard = S; bus.emit('changed'); clearTimeout(ct); ct = setTimeout(commit, 700); };        // typing: one step per pause
  const done = () => { ctx.project.storyboard = S; bus.emit('changed'); commit(); };                                             // a whole action: one step now
  const load = () => { const s = ctx.project.storyboard; S = s && Array.isArray(s.panels) ? s : { panels: [] }; ctx.project.storyboard = S; if (!S.panels.some(p => p.id === cur)) cur = S.panels[0] ? S.panels[0].id : null; clearTimeout(ct); stack.reset(); };
  const sync = () => { if (!S || ctx.project.storyboard !== S) load(); };
  bus.on('project-loaded', () => { if (open) { load(); draw(); } });
  bus.on('shared-part', p => { if (p === 'storyboard' && open) { load(); draw(); } });
  const P = () => S.panels.find(p => p.id === cur), idx = () => S.panels.findIndex(p => p.id === cur);
  const total = () => S.panels.reduce((a, p) => a + (+p.dur || 3), 0);
  const btn = (text, fn, title, cls) => h('button', { class: cls || '', title: title || null, onclick: fn }, text);
  function add(extra, at) { const p = { id: uid(), img: '', photo: false, shot: '', cam: '', action: '', dialogue: '', dur: 3, ...extra }; S.panels.splice(at == null ? S.panels.length : at, 0, p); cur = p.id; return p; }

  /* ---------- sketch pad ---------- */
  const blank = () => { px.fillStyle = '#fff'; px.fillRect(0, 0, W, H); };
  function showPad() { const p = P(); blank(); if (p && p.img) { const im = new Image(); im.onload = () => { if (P() === p) px.drawImage(im, 0, 0, W, H); }; im.src = p.img; } }
  function keep() { const p = P(); if (!p) return; p.img = p.photo ? pad.toDataURL('image/jpeg', .85) : pad.toDataURL('image/png'); done(); const im = grid.querySelector('[data-id="' + p.id + '"] img'); if (im) im.src = p.img; else touch(p); }
  // drawing goes through the shared brush engine (pressure, tilt, smooth fast strokes)
  createBrush(pad, { enabled: () => !!P() && tool !== 'select', onStrokeStart: () => commit(), onStrokeEnd: () => keep(),
    getStyle: () => tool === 'erase' ? { preset: 'eraser', erase: '#fff', size: size * 5 } : { preset: kind, color: ink, size: kind === 'airbrush' ? size * 4 : kind === 'marker' ? size * 2.5 : size } });
  function undoStroke() { commit(); if (!stack.canUndo()) return ctx.toast('Nothing to undo on this board.'); stack.undo(); }
  function clearPad() { const p = P(); if (!p) return; p.photo = false; blank(); keep(); }
  function cover(src) { const k = Math.max(W / src.width, H / src.height), w = src.width * k, hh = src.height * k; blank(); px.drawImage(src, (W - w) / 2, (H - hh) / 2, w, hh); P().photo = true; keep(); }
  function fromWorld() { if (!P()) add(); try { ctx.renderer.render(ctx.scene, ctx.camera); cover(ctx.renderer.domElement); draw(); ctx.toast('This panel now shows your world. Draw over it to plan the shot.'); } catch (e) { ctx.toast('Could not take a snapshot of the world.', { err: true }); } }
  function fromFile() { const f = h('input', { type: 'file', accept: 'image/*' }); f.onchange = () => { const file = f.files[0]; if (!file) return; const im = new Image(); im.onload = () => { if (!P()) add(); cover(im); URL.revokeObjectURL(im.src); draw(); }; im.onerror = () => ctx.toast('That picture could not be opened.', { err: true }); im.src = URL.createObjectURL(file); }; f.click(); }

  /* ---------- panels ---------- */
  function move(d) { const i = idx(), j = i + d; if (i < 0 || j < 0 || j >= S.panels.length) return; const [p] = S.panels.splice(i, 1); S.panels.splice(j, 0, p); done(); draw(); }
  function dup() { const p = P(); if (!p) return; add({ ...p, id: uid() }, idx() + 1); done(); draw(); }
  async function del() { const p = P(), n = idx(); if (!p) return; if (!await askConfirm(ctx, 'Delete panel ' + (n + 1) + '? You can undo this.', { title: 'Delete this panel?', ok: 'Delete', danger: true })) return; const i = S.panels.indexOf(p); if (i < 0) return; S.panels.splice(i, 1); cur = (S.panels[Math.min(i, S.panels.length - 1)] || {}).id || null; done(); draw(); }
  let dragId = null;
  const inner = (p, i) => [p.img ? h('img', { src: p.img, alt: '', draggable: 'false' }) : h('span', { class: 'sb-nopic' }, 'No sketch yet'),
    h('span', { class: 'sb-meta' }, h('b', null, String(i + 1)), h('span', null, [p.name, p.shot, p.cam ? label(MOVES, p.cam) : ''].filter(Boolean).join(' · ') || 'Shot'), h('span', { class: 'sb-dur' }, (+p.dur || 3) + ' s')),
    h('span', { class: 'sb-act' }, p.action || 'What happens in this shot?'), p.dialogue ? h('span', { class: 'sb-say' }, '“' + p.dialogue + '”') : null];
  // Change one card in place. Rebuilding the grid or the top bar while a field loses focus would swallow the click that took the focus.
  const totalEl = h('span', { class: 'sb-total' }), sum = () => { totalEl.textContent = S.panels.length + (S.panels.length === 1 ? ' panel · ' : ' panels · ') + total().toFixed(1) + ' s'; };
  function touch(p) { const el = grid.querySelector('[data-id="' + p.id + '"] .sb-pick'); if (el) el.replaceChildren(...inner(p, S.panels.indexOf(p)).filter(Boolean)); sum(); status(); }
  function cards() {
    grid.replaceChildren(...S.panels.map((p, i) => h('div', { class: 'sb-card' + (p.id === cur ? ' on' : ''), role: 'listitem', 'data-id': p.id, draggable: 'true',
      ondragstart: e => { dragId = p.id; e.dataTransfer.effectAllowed = 'move'; }, ondragover: e => { if (dragId && dragId !== p.id) e.preventDefault(); },
      ondrop: e => { e.preventDefault(); const a = S.panels.findIndex(x => x.id === dragId), b = S.panels.findIndex(x => x.id === p.id); dragId = null; if (a < 0 || b < 0) return; const [m] = S.panels.splice(a, 1); S.panels.splice(b, 0, m); done(); cards(); } },
      h('button', { class: 'sb-pick', 'aria-label': 'Panel ' + (i + 1) + (p.action ? ': ' + p.action.slice(0, 60) : ''), 'aria-pressed': String(p.id === cur), onclick: () => { cur = p.id; draw(); toolsChanged(); } }, inner(p, i)))),
      h('button', { class: 'sb-add', onclick: () => { add(); done(); draw(); } }, h('span', { 'aria-hidden': 'true' }, '+'), 'Add a panel'));
  }
  function editor() {
    const p = P(); if (!p) { side.replaceChildren(); side.hidden = true; return; } side.hidden = false; const i = idx();
    const field = (lbl, el) => h('label', { class: 'sb-field' }, lbl, el);
    const sel = (list, key, aria) => h('select', { 'aria-label': aria, onchange: e => { p[key] = e.target.value; done(); touch(p); } }, list.map(([k, l]) => h('option', { value: k, selected: p[key] === k }, k && list === SHOTS ? k + ' · ' + l : l)));
    const text = (key, rows, ph, max) => h('span', { class: 'nx-field-row' }, h('textarea', { rows, placeholder: ph, maxlength: max, value: p[key] || '', oninput: e => { p[key] = e.target.value; save(); touch(p); }, onchange: commit }), dictBtn());
    side.replaceChildren(
      h('div', { class: 'sb-head nx-head' }, h('h3', null, 'Panel ' + (i + 1) + ' of ' + S.panels.length), btn('←', () => move(-1), 'Move this panel earlier'), btn('→', () => move(1), 'Move this panel later'), btn('Duplicate', dup), btn('Delete', del, null, 'danger')),
      h('div', { class: 'sb-tools', role: 'toolbar', 'aria-label': 'Sketch tools' },
        h('button', { class: tool === 'pen' ? 'on' : '', 'aria-pressed': String(tool === 'pen'), onclick: () => setTool('pen') }, 'Pen'), h('button', { class: tool === 'erase' ? 'on' : '', 'aria-pressed': String(tool === 'erase'), onclick: () => setTool('erase') }, 'Eraser'),
        INKS.map(c => h('button', { class: 'sb-ink' + (c === ink && tool === 'pen' ? ' on' : ''), style: 'background:' + c, title: 'Ink colour', 'aria-label': 'Ink colour ' + c, 'aria-pressed': String(c === ink), onclick: () => { ink = c; tool = 'pen'; editor(); } })),
        h('select', { 'aria-label': 'Brush', title: 'Brush', onchange: e => { kind = e.target.value; if (tool !== 'pen') setTool('pen'); } }, ['pen', 'pencil', 'marker', 'airbrush'].map(v => h('option', { value: v, selected: v === kind }, BRUSHES[v].name))),
        h('select', { 'aria-label': 'Pen size', onchange: e => { size = +e.target.value; } }, [[2, 'Thin'], [4, 'Medium'], [9, 'Thick']].map(([v, l]) => h('option', { value: v, selected: v === size }, l))),
        btn('Undo', undoStroke, 'Undo the last change (Ctrl/Cmd+Z)'), btn('Clear', clearPad, 'Wipe this sketch')),
      pad,
      h('div', { class: 'sb-row' }, btn('Snapshot my world', fromWorld, 'Use what the World camera sees as this panel'), btn('Use a picture…', fromFile, 'Use a picture from this device')),
      h('div', { class: 'sb-row sb-two' }, field('Shot', sel(SHOTS, 'shot', 'Shot size')), field('Camera', sel(MOVES, 'cam', 'Camera move')), field('Seconds', h('input', { type: 'number', min: .5, max: 60, step: .5, value: p.dur || 3, onchange: e => { p.dur = Math.min(60, Math.max(.5, +e.target.value || 3)); e.target.value = p.dur; done(); touch(p); } }))),
      field('What happens', text('action', 3, 'The hero opens the door and sees the flooded city.', 300)),
      field('What is said or heard', text('dialogue', 2, 'A line of speech, a sound or music cue.', 200)));
    showPad();
  }

  /* ---------- helpers that fill the board ---------- */
  function fromChapters() {
    const ch = ((ctx.project.lore && ctx.project.lore.entries) || []).filter(e => e.type === 'chapter');
    if (!ch.length) return ctx.toast('There are no chapters yet. Write some in Story & World, then come back.');
    ch.slice(0, 24).forEach(e => add({ action: (e.name + (e.fields && e.fields.goal ? ': ' + e.fields.goal : '')).slice(0, 300) })); cur = S.panels[S.panels.length - ch.slice(0, 24).length].id; done(); draw();
    ctx.toast(Math.min(24, ch.length) + (ch.length === 1 ? ' chapter is now a panel.' : ' chapters are now panels.') + ' Sketch each one.');
  }
  // AI shot list: the button carries data-ai="storyboard.shots"; ai.js asks Claude and hands the answer to addMany, which checks every field.
  const aiBtn = (label, title) => h('button', { class: 'ai', 'data-ai': 'storyboard.shots', title: title || 'Claude drafts shots for a scene you describe. You do the drawing.' }, label || 'AI shot list');
  function addMany(list) {
    sync(); if (!Array.isArray(list)) return { ok: false, count: 0, note: 'No shots to add.' }; commit(); const n0 = S.panels.length;
    list.slice(0, 40).forEach(a => { if (!a || typeof a !== 'object') return; const action = str(a.action, 300), dialogue = str(a.dialogue, 200); if (!action && !dialogue) return;
      const shot = String(a.shot || '').toUpperCase(), cam = String(a.cam || '').toLowerCase(); add({ shot: shot && SHOTS.some(x => x[0] === shot) ? shot : '', cam: cam && MOVES.some(x => x[0] === cam) ? cam : '', action, dialogue, dur: Math.min(10, Math.max(1, Math.round((+a.dur || 3) * 2) / 2)) }); });
    const count = S.panels.length - n0; if (!count) return { ok: false, count: 0, note: 'No shots to add.' };
    cur = S.panels[n0].id; done(); if (open) draw(); return { ok: true, count, note: count + (count === 1 ? ' shot' : ' shots') + ' added to the Storyboard.' };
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
  const fileBase = () => ((ctx.$('proj-name') && ctx.$('proj-name').value) || 'storyboard').replace(/[^\w -]+/g, '').trim().replace(/\s+/g, '-').toLowerCase() || 'storyboard';
  async function sheet() {
    if (!S.panels.length) return ctx.toast('Add a panel first.');
    const cols = 3, cw = 420, ih = 236, ch = ih + 150, m = 40, rows = Math.ceil(S.panels.length / cols), c = document.createElement('canvas'); c.width = m * 2 + cols * cw + (cols - 1) * 24; c.height = m * 2 + 50 + rows * (ch + 24);
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.fillStyle = '#16171a'; g.font = '600 26px Geist, system-ui, sans-serif'; g.fillText(((ctx.$('proj-name') && ctx.$('proj-name').value) || 'Storyboard') + ' · storyboard', m, m + 22);
    g.font = '400 15px Geist, system-ui, sans-serif'; g.fillStyle = '#6b7280'; g.fillText(S.panels.length + ' panels · ' + total().toFixed(1) + ' s', m, m + 46);
    for (let i = 0; i < S.panels.length; i++) { const p = S.panels[i], x = m + (i % cols) * (cw + 24), y = m + 70 + Math.floor(i / cols) * (ch + 24), im = await imgOf(p);
      if (im) g.drawImage(im, x, y, cw, ih); g.strokeStyle = '#16171a'; g.lineWidth = 2; g.strokeRect(x, y, cw, ih);
      g.fillStyle = '#16171a'; g.font = '600 15px Geist, system-ui, sans-serif'; g.fillText((i + 1) + '  ' + [p.shot, p.cam ? label(MOVES, p.cam) : '', (+p.dur || 3) + ' s'].filter(Boolean).join(' · '), x, y + ih + 24);
      g.font = '400 14px Geist, system-ui, sans-serif'; const n = wrap(g, p.action || '', x, y + ih + 48, cw, 19, 3); if (p.dialogue) { g.fillStyle = '#6b7280'; g.font = 'italic 400 14px Geist, system-ui, sans-serif'; wrap(g, '“' + p.dialogue + '”', x, y + ih + 52 + n * 19, cw, 19, 2); } }
    const blob = await new Promise(res => c.toBlob(res, 'image/png')); if (!blob) return ctx.toast('The sheet could not be made.', { err: true }); if (await ctx.download(fileBase() + '-storyboard.png', blob)) ctx.toast('Storyboard sheet saved.');
  }
  function stopAnim() { if (!anim) return; clearTimeout(anim.t); anim.el.remove(); anim = null; }
  function play() {
    if (!S.panels.length) return ctx.toast('Add a panel first.'); stopAnim(); let i = 0;
    const pic = h('img', { alt: '' }), none = h('div', { class: 'sb-an-none' }), cap = h('p', { class: 'sb-an-cap', 'aria-live': 'polite' }), count = h('span', { class: 'sb-an-n' }), fill = h('i'), el = h('div', { class: 'sb-anim', role: 'dialog', 'aria-label': 'Animatic', tabindex: -1, onkeydown: e => { if (e.key === 'Escape') stopAnim(); } },
      h('div', { class: 'sb-an-top' }, count, h('span', { class: 'st-spacer' }), ttsBtn('.sb-an-cap', 'Read this caption aloud'), btn('Stop', stopAnim, 'Stop the animatic (Esc)')), h('div', { class: 'sb-an-stage' }, pic, none), cap, h('div', { class: 'sb-an-bar' }, fill));
    const show = () => { const p = S.panels[i]; if (!p) return stopAnim(); const d = +p.dur || 3; pic.hidden = !p.img; none.hidden = !!p.img; if (p.img) pic.src = p.img; else none.textContent = p.action || 'Shot ' + (i + 1);
      cap.textContent = p.dialogue ? '“' + p.dialogue + '”' : (p.img ? p.action : ''); count.textContent = 'Shot ' + (i + 1) + ' of ' + S.panels.length + (p.shot ? ' · ' + p.shot : '') + (p.cam ? ' · ' + label(MOVES, p.cam) : '');
      fill.style.transition = 'none'; fill.style.width = '0'; void fill.offsetWidth; fill.style.transition = 'width ' + d + 's linear'; fill.style.width = '100%'; anim.t = setTimeout(() => { i++; show(); }, d * 1000); };
    anim = { el, t: 0 }; root.append(el); el.focus(); show();
  }

  /* ---------- chrome ---------- */
  function status() { const i = idx(), p = P(); ctx.status && ctx.status('storyboard', S.panels.length ? [{ k: 'PANELS', v: S.panels.length }, { k: 'LENGTH', v: total().toFixed(1) + ' s' }, p ? { k: 'PANEL', v: (i + 1) + (p.shot ? ' · ' + p.shot : '') + ' · ' + (+p.dur || 3) + ' s' } : null, { k: 'HINT', v: 'N new panel · P play · drag cards to reorder' }].filter(Boolean) : [{ k: 'HINT', v: 'Add a panel to start planning' }]); }
  function bar() {
    sum(); status(); top.replaceChildren(ctx.pageTabs('storyboard'), h('div', { class: 'nx-toolbar' }, h('span', { class: 'st-spacer' }),
      btn('Send to Video', toVideo, 'Put every panel on the Video timeline, in order, for the time you set'), btn('Play animatic', play, 'Play the panels in order, each for its seconds (P)', 'primary'),
      toolTail(ctx, 'storyboard', { onExport: sheet, exportLabel: 'Save sheet', exportTitle: 'Save the whole storyboard as one picture to print or hand in' })));
  }
  function draw() {
    if (!open) return; bar();
    if (!S.panels.length) { body.replaceChildren(h('div', { class: 'sd-card sb-empty nx-empty' }, h('h2', null, 'Storyboard'), h('p', null, 'Plan your film, cutscene or level one shot at a time. Each panel has a sketch, a shot size, a camera move, what happens and how long it lasts. When it reads well, play it as an animatic or send it to Video.'),
      h('div', { class: 'btns' }, btn('Add the first panel', () => { add(); done(); draw(); }, null, 'primary'), btn('From my chapters', fromChapters), aiBtn()))); return; }
    if (!grid.isConnected) body.replaceChildren(h('div', { class: 'sb-left' }, h('div', { class: 'sb-gridbar' }, btn('Add panel', () => { add(); done(); draw(); }, 'Add an empty panel at the end (N)'), btn('From my chapters', fromChapters, 'Make one panel for each chapter in Story & World'), aiBtn(), h('span', { class: 'st-spacer' }), totalEl), grid), side); cards(); editor();
  }
  // Keys for the board itself. Text boxes keep their own keys; Ctrl/Cmd combinations are left for the shell (Copilot, save, export, undo).
  root.addEventListener('keydown', e => { if (e.ctrlKey || e.metaKey || e.altKey || anim || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return; const k = e.key.toLowerCase();
    if (k === 'n') { e.preventDefault(); add(); done(); draw(); } else if (k === 'p' && S.panels.length) { e.preventDefault(); play(); } else if (k === 'delete' && P()) { e.preventDefault(); del(); } });
  if (ctx.addCommand) { ctx.addCommand({ id: 'storyboard:add', label: 'Add a storyboard panel', studio: 'storyboard', keys: 'N', run: () => { ctx.goStudio('storyboard'); add(); done(); draw(); } });
    ctx.addCommand({ id: 'storyboard:play', label: 'Play the animatic', studio: 'storyboard', keys: 'P', run: () => { ctx.goStudio('storyboard'); play(); } });
    ctx.addCommand({ id: 'storyboard:delete', label: 'Delete the selected panel', studio: 'storyboard', keys: 'Delete', safe: false, run: () => del() });
    ctx.addCommand({ id: 'storyboard:video', label: 'Send the storyboard to Video', studio: 'storyboard', run: () => { sync(); return toVideo(); } }); }

  /* ---------- library: panels are pictures other studios can use; pictures and words from elsewhere become panels ---------- */
  const fitCover = src => { const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'), k = Math.max(W / src.width, H / src.height), w = src.width * k, hh = src.height * k; g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); g.drawImage(src, (W - w) / 2, (H - hh) / 2, w, hh); return c.toDataURL('image/jpeg', .85); };
  if (ctx.library) {
    ctx.library.provide('storyboard', () => { const ps = (ctx.project.storyboard && ctx.project.storyboard.panels) || []; const out = ps.map((p, i) => p.img ? { id: 'storyboard:panel:' + p.id, kind: 'image', name: 'Storyboard shot ' + (i + 1), main: open ? p.id === cur : i === 0, thumb: p.img, get: async () => ({ url: p.img }) } : null).filter(Boolean);
      if (ps.length) out.push({ id: 'storyboard:shots', kind: 'text', name: 'Shot list', get: async () => ({ text: ps.map((p, i) => (i + 1) + '. ' + [p.shot, p.cam ? label(MOVES, p.cam) : '', p.action, p.dialogue ? '“' + p.dialogue + '”' : '', (+p.dur || 3) + ' s'].filter(Boolean).join(' · ')).join('\n') }) }); return out; });
    ctx.library.accept('storyboard', { kinds: ['image', 'text'], label: 'Storyboard panel', async take(item, o = {}) { sync(); commit();
      if (item.kind === 'text') { const t = await ctx.library.toText(item), parts = t.split(/\n\s*\n|\n/).map(x => str(x, 300)).filter(Boolean).slice(0, 12); if (!parts.length) return { ok: false, note: 'There are no words to add.' }; const n0 = S.panels.length; parts.forEach(x => add({ action: x })); cur = S.panels[n0].id; done(); if (open) draw(); return { ok: true, count: parts.length, note: parts.length + (parts.length === 1 ? ' panel' : ' panels') + ' added to the Storyboard from “' + item.name + '”.' }; }
      const img = fitCover(await ctx.library.toCanvas(item)), onPad = open && P() && o.target && side.contains(o.target);
      if (onPad) { const p = P(); p.img = img; p.photo = true; } else add({ img, photo: true, action: str(item.name, 300) });
      done(); if (open) draw(); return { ok: true, count: 1, note: onPad ? '“' + item.name + '” is now this panel’s picture.' : '“' + item.name + '” is a new storyboard panel.' }; } });
  }
  ctx.openStoryboard = () => { if (ctx.playing) ctx.stopPlay(); open = true; root.hidden = false; adaptTools(); sync(); if (!S.panels.some(p => p.id === cur)) cur = S.panels[0] ? S.panels[0].id : null; draw(); toolsChanged(); };
  ctx.closeStoryboard = () => { stopAnim(); open = false; root.hidden = true; };
  /* ---------- shared tool registry (tools.js): what Draw, Erase, Select, Text, Duplicate and Delete mean on the storyboard ---------- */
  const toolsChanged = () => ctx.tools && ctx.tools.changed && ctx.tools.changed('storyboard');
  const setTool = t => { tool = t; if (open && P()) editor(); toolsChanged(); };
  const adaptTools = () => { if (!ctx.tools || !ctx.tools.adapt || adaptTools.done) return; adaptTools.done = true; ctx.tools.adapt('storyboard', {
    selection: () => { if (!open || !S) return null; const p = P(); if (!p) return null; const el = grid.querySelector('[data-id="' + p.id + '"]'); return { kind: 'panel', id: p.id, name: 'Panel ' + (idx() + 1), rect: el ? el.getBoundingClientRect() : null }; },
    current: () => tool === 'erase' ? 'erase' : tool === 'select' ? 'select' : 'draw',
    tools: { draw: { apply: () => setTool('pen') }, erase: { apply: () => setTool('erase') }, select: { apply: () => setTool('select') },
      duplicate: { apply: () => dup(), enabled: () => !!P() }, delete: { apply: () => del(), enabled: () => !!P(), ownKey: true },
      text: { apply: () => { if (!P()) { add(); done(); draw(); } const el = side.querySelector('.sb-field textarea'); if (el) el.focus(); } } } }); };
  adaptTools();
  ctx.storyboard = Object.assign(ctx.storyboard || {}, { renamables: () => { sync(); return S.panels.map((p, i) => ({ id: p.id, name: p.name || 'Shot ' + (i + 1) })); }, renameMany: (kind, map) => { sync(); commit(); let n = 0; S.panels.forEach(p => { if (map[p.id]) { p.name = String(map[p.id]).slice(0, 40); n++; } }); if (n) { ctx.project.storyboard = S; bus.emit('changed'); commit(); if (open) draw(); } return n; }, where: () => { sync(); const i = S.panels.findIndex(p => p.id === cur); return i >= 0 ? { panel: i + 1 } : {}; }, goto: n => { if (!open) return false; sync(); const p = S.panels[Math.round(+n || 1) - 1]; if (!p) return false; cur = p.id; draw(); return true; }, list: () => { sync(); return S.panels; }, refresh: () => { S = null; load(); if (open) { grid.remove(); draw(); } }, add: x => { sync(); const p = add(x); save(); draw(); return p; }, addMany, play: () => { sync(); play(); }, stop: stopAnim, toVideo: () => { sync(); return toVideo(); }, sheet: () => { sync(); return sheet(); }, undo: () => stack.undo(), redo: () => stack.redo() });
  Object.defineProperties(ctx.storyboard, { panels: { configurable: true, get() { return S ? S.panels : (ctx.project.storyboard && ctx.project.storyboard.panels) || []; } }, playing: { configurable: true, get() { return !!anim; } } });
}
