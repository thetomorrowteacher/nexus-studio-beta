// Nexus Studio — 1. the review layer (Frame.io, Canva, Google Vids): comments pinned where they belong, in every studio.
//   Video: pinned to a moment or a range of time, on the picture (a spot on the frame) or on a clip; shown as markers on the ruler.
//   Every other studio: pinned to a spot on the studio, and to the thing under it when it has an id.
//   Any comment can carry a drawing (pen, arrow, box), replies and @mentions; resolve and reopen; everyone in the session sees it live.
//   Class Hub: a teacher who opens a student's work pins comments that go back with the work; the student sees them in place.
//   Live cursors: in every studio that does not already have its own (the Whiteboard and the 3D world do), you see the others' pointers,
//   and in Video the others' playheads.
import { h } from './ui.js';
import { askConfirm } from './commands.js';

const PENS = ['#ff4d6d', '#ffb22e', '#3ddc84', '#00d4ff', '#ffffff'];

export function initComments(ctx) {
  const { bus } = ctx, R = ctx.review;
  const L = () => R.data.comments;
  let open = false, scope = 'here', showDone = false, focus = null, pinMode = false, composing = null;

  /* ---------- the panel ---------- */
  const list = h('div', { class: 'rv-list', role: 'list' });
  const scopeSel = h('select', { 'aria-label': 'Which comments', onchange: e => { scope = e.target.value; draw(); } }, h('option', { value: 'here' }, 'This studio'), h('option', { value: 'all' }, 'All studios'));
  const doneTg = h('label', { class: 'rv-check' }, h('input', { type: 'checkbox', onchange: e => { showDone = e.target.checked; draw(); } }), 'Show resolved');
  const addBtn = h('button', { class: 'primary', onclick: () => startPin() }, '+ Comment');
  const title = h('b', null, 'Review');
  const panel = h('aside', { id: 'rv-panel', class: 'plus-panel rv-ui', hidden: true, 'aria-label': 'Review: comments' },
    h('header', null, title, h('span', { class: 'st-spacer' }), h('button', { class: 'rv-x', 'aria-label': 'Close review', title: 'Close', onclick: () => toggle(false) }, '×')),
    h('div', { class: 'rv-tools' }, addBtn, scopeSel, doneTg),
    h('p', { class: 'hint rv-tip' }, 'Press + Comment, then click the spot, the frame or the clip you mean. In Video the comment is pinned to the playhead; add an end time for a range.'),
    list);
  document.body.append(panel);
  function toggle(on = !open) { open = on; panel.hidden = !open; document.body.classList.toggle('rv-open', open); if (open) { pullTeacherPins(); draw(); } else { stopPin(); setFocus(null); } refreshBtn(); }

  const here = () => R.studio();
  const visible = () => L().filter(c => (scope === 'all' || c.st === here()) && (showDone || !c.done)).sort((a, b) => (a.st === 'video' && b.st === 'video' && a.t != null && b.t != null) ? a.t - b.t : a.ts - b.ts);
  const openCount = s => L().filter(c => c.st === s && !c.done).length;
  const names = () => [...new Set([R.me().name, ...R.peers().map(p => p.name), ...Object.keys((R.data.roles && R.data.roles.people) || {}), ...L().map(c => c.by)].filter(Boolean))];
  function rich(txt) {           // @mentions in bold, everything else as text
    const ns = names().sort((a, b) => b.length - a.length), out = []; let s = String(txt || '');
    const push = t => { if (typeof t === 'string' && ctx.link && t.includes('[[')) out.push(...ctx.link.render(t)); else out.push(t); };   // [[links]] become buttons that jump there
    while (s.length) { const i = s.indexOf('@'); if (i < 0) { push(s); break; } push(s.slice(0, i)); const n = ns.find(x => s.slice(i + 1, i + 1 + x.length).toLowerCase() === x.toLowerCase()); if (n) { out.push(h('b', { class: 'rv-at' }, '@' + n)); s = s.slice(i + 1 + n.length); } else { out.push('@'); s = s.slice(i + 1); } }
    return out;
  }
  const where = c => {
    const parts = [];
    if (scope === 'all') parts.push(R.studioName(c.st));
    if (c.t != null) parts.push(c.t2 != null && c.t2 > c.t ? R.tc(c.t) + '–' + R.tc(c.t2) : R.tc(c.t));
    if (c.at === 'clip') parts.push('on clip ' + (c.elName || '')); else if (c.at === 'frame') parts.push('on the picture'); else if (c.elName) parts.push('on ' + c.elName);
    if (c.v) { const v = R.data.versions.find(x => x.id === c.v); if (v) parts.push('v' + v.n); }
    return parts.join(' · ');
  };
  function card(c, n) {
    const mine = c.by === R.me().name, canWrite = R.can ? R.can('comment') : true;
    const reply = h('input', { type: 'text', placeholder: 'Reply…', 'aria-label': 'Reply to ' + c.by, maxLength: 600, onkeydown: e => { if (e.key === 'Enter' && e.target.value.trim()) { addReply(c, e.target.value.trim()); e.target.value = ''; } } });
    const el = h('article', { class: 'rv-card' + (c.done ? ' done' : '') + (focus === c.id ? ' on' : '') + (c.tch ? ' tch' : ''), role: 'listitem', 'data-id': c.id },
      h('div', { class: 'rv-head', onclick: () => goTo(c) },
        h('i', { class: 'rv-num', style: 'background:' + (c.col || '#00d4ff') }, String(n)), h('b', null, c.by || 'Someone'), c.tch ? h('em', { class: 'rv-tag' }, 'Teacher') : null, h('span', { class: 'rv-when' }, R.ago(c.ts))),
      h('div', { class: 'rv-where', onclick: () => goTo(c) }, where(c), c.dr && c.dr.length ? h('span', { class: 'rv-tag' }, '✎ drawing') : null),
      h('p', { class: 'rv-txt' }, rich(c.txt)),
      (c.re || []).map(r => h('div', { class: 'rv-re' }, h('i', { class: 'rv-dot', style: 'background:' + (r.col || '#888') }), h('b', null, r.by), ' ', rich(r.txt), h('span', { class: 'rv-when' }, ' · ' + R.ago(r.ts)))),
      h('div', { class: 'rv-acts' },
        canWrite ? reply : null,
        h('button', { onclick: () => goTo(c), title: 'Show where this comment is pinned' }, 'Show'),
        canWrite ? h('button', { onclick: () => { c.done = !c.done; c.doneBy = R.me().name; R.save(); }, title: c.done ? 'Open this comment again' : 'Mark as done' }, c.done ? 'Reopen' : 'Resolve') : null,
        mine || R.isHost() ? h('button', { class: 'rv-del', onclick: async () => { if (!(await askConfirm(window.nexus, 'Delete this comment and its replies?', { title: 'Delete comment', ok: 'Delete', danger: true }))) return; R.data.comments = L().filter(x => x !== c); if (focus === c.id) setFocus(null); R.save(); }, title: 'Delete' }, 'Delete') : null));
    return el;
  }
  function draw() {
    if (!open) return; title.textContent = 'Review · ' + (scope === 'all' ? 'all studios' : R.studioName(here()));
    const v = visible(); addBtn.disabled = R.can ? !R.can('comment') : false;
    list.replaceChildren(...(v.length ? v.map((c, i) => card(c, i + 1)) : [h('p', { class: 'hint' }, showDone ? 'No comments here yet.' : 'No open comments here. Press + Comment to leave one.')]));
    pins();
  }
  function addReply(c, txt) { c.re = c.re || []; const m = R.me(); c.re.push({ id: R.uid('r'), txt: txt.slice(0, 600), by: m.name, col: m.color, ts: Date.now() }); c.done = false; R.save(); ping(txt, c); pushTeacher(c); }

  /* ---------- the studio-bar button ---------- */
  const label = () => { const n = openCount(here()); return n ? 'Review · ' + n : 'Review'; };
  R.button({ id: 'review', label: 'Review', title: 'Review: comments pinned to times, frames, clips and spots, with drawings and replies', onclick: () => toggle(), render: el => { el.textContent = label(); el.classList.toggle('on', open); } });
  const refreshBtn = () => ctx.plus.refreshButtons();
  bus.on('review-changed', () => { refreshBtn(); draw(); pins(); R.redrawVideo(); });
  new MutationObserver(() => { refreshBtn(); stopPin(); if (open) draw(); else pins(); }).observe(document.body, { attributes: true, attributeFilter: ['data-page'] });

  /* ---------- pinning ---------- */
  const shield = h('div', { id: 'rv-shield', class: 'rv-ui', hidden: true, 'aria-hidden': 'true' });
  const hint = h('div', { id: 'rv-pinhint', class: 'rv-ui', hidden: true, role: 'status' }, 'Click where your comment belongs. Esc to cancel.');
  document.body.append(shield, hint);
  function startPin() {
    if (R.can && !R.can('comment')) return ctx.toast('Viewers can read comments but not add them.');
    const root = R.rootOf(here()) || document.body; pinMode = true; const r = root.getBoundingClientRect();
    Object.assign(shield.style, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' }); shield.hidden = false; hint.hidden = false;
    if (ctx.video && here() === 'video' && ctx.video.playing) ctx.video.pause();
  }
  function stopPin() { pinMode = false; shield.hidden = true; hint.hidden = true; }
  addEventListener('keydown', e => { if (e.key === 'Escape') { if (pinMode) stopPin(); if (composing) closeComposer(); } }, true);
  shield.addEventListener('pointerdown', e => {
    e.preventDefault(); e.stopPropagation(); stopPin();
    shield.hidden = true; const under = document.elementFromPoint(e.clientX, e.clientY); const st = here(), root = R.rootOf(st) || document.body, rr = root.getBoundingClientRect();
    const c = { id: R.uid('c'), st, at: 'spot', x: (e.clientX - rr.left) / rr.width, y: (e.clientY - rr.top) / rr.height };
    if (st === 'video' && ctx.video) {
      const V = ctx.video, cv = V.canvas.getBoundingClientRect(); c.t = +V.t.toFixed(2);
      if (e.clientX >= cv.left && e.clientX <= cv.right && e.clientY >= cv.top && e.clientY <= cv.bottom) { c.at = 'frame'; c.x = (e.clientX - cv.left) / cv.width; c.y = (e.clientY - cv.top) / cv.height; }
      else { const lane = under && under.closest('.vd-lane'); if (lane) { const lr = V.lanes.getBoundingClientRect(), at = (e.clientX - lr.left - V.HW) / V.pps, clip = V.byTrack(lane.dataset.k).find(x => at >= x.start && at < x.start + x.dur);
          if (clip) { c.at = 'clip'; c.el = clip.id; c.elName = clip.kind === 'text' ? '“' + String(clip.text || '').slice(0, 24) + '”' : ((V.mediaOf(clip) || {}).name || 'clip'); c.t = +Math.max(clip.start, Math.min(at, clip.start + clip.dur)).toFixed(2); } else c.at = 'time'; } else c.at = 'time'; }
    } else if (under) { const tagged = under.closest('[data-id]'); if (tagged && root.contains(tagged) && tagged !== root) { c.el = tagged.dataset.id; c.elName = (tagged.getAttribute('aria-label') || tagged.title || tagged.textContent || '').trim().slice(0, 30) || null; } }
    composer(c, e.clientX, e.clientY);
  });

  /* ---------- the composer ---------- */
  const draft = { strokes: [], pen: PENS[0], tool: 'pen' };
  function composer(c, x, y) {
    closeComposer(); draft.strokes = []; const isVid = c.st === 'video' && c.t != null;
    const ta = h('textarea', { rows: 3, maxLength: 1200, placeholder: 'What should change? Type @ to mention someone.', 'aria-label': 'Comment' });
    const at = h('div', { class: 'rv-mentions' }, names().filter(n => n !== R.me().name).slice(0, 6).map(n => h('button', { class: 'plus-chip', onclick: () => { ta.value += (ta.value && !/\s$/.test(ta.value) ? ' ' : '') + '@' + n + ' '; ta.focus(); } }, '@' + n)));
    const endIn = isVid ? h('input', { type: 'number', min: c.t, step: .1, placeholder: 'end (s)', 'aria-label': 'End of the range in seconds', class: 'rv-end' }) : null;
    const drawBtn = h('button', { 'aria-pressed': 'false', onclick: () => { const on = drawBtn.getAttribute('aria-pressed') !== 'true'; drawBtn.setAttribute('aria-pressed', String(on)); drawBtn.classList.toggle('on', on); drawMode(on ? c : null); } }, '✎ Draw');
    const post = () => {
      const txt = ta.value.trim(); if (!txt && !draft.strokes.length) return ta.focus();
      const m = R.me(); Object.assign(c, { txt: txt.slice(0, 1200), by: m.name, col: m.color, ts: Date.now(), done: false, re: [], dr: draft.strokes.slice(0, 60) });
      if (endIn && +endIn.value > c.t) c.t2 = +(+endIn.value).toFixed(2);
      const vs = R.data.versions.filter(v => v.st === c.st); if (vs.length) c.v = vs[vs.length - 1].id;
      const sub = ctx.classHub && ctx.classHub.openSub; if (R.isTeacher() && sub) { c.tch = true; c.sub = sub.id; }
      L().push(c); R.save(); closeComposer(); if (!open) toggle(true); setFocus(c.id); ping(txt, c); pushTeacher(c);
    };
    const box = h('div', { id: 'rv-composer', class: 'plus-panel rv-ui', role: 'dialog', 'aria-label': 'New comment' },
      h('div', { class: 'rv-where' }, isVid ? (c.at === 'clip' ? 'On clip ' + c.elName + ' at ' : c.at === 'frame' ? 'On the picture at ' : 'At ') + R.tc(c.t) : 'Pinned here' + (c.elName ? ' on ' + c.elName : '')),
      ta, at.childNodes.length ? at : null,
      isVid ? h('div', { class: 'rv-range' }, h('span', null, 'Range to'), endIn, h('button', { onclick: () => { ctx.video.play(); ctx.toast('Playing. Press Use playhead when the part you mean ends.'); } }, 'Play'), h('button', { onclick: () => { ctx.video.pause(); endIn.value = Math.max(c.t, ctx.video.t).toFixed(1); } }, 'Use playhead')) : null,
      h('div', { class: 'btns' }, drawBtn, h('span', { class: 'st-spacer' }), h('button', { onclick: closeComposer }, 'Cancel'), h('button', { class: 'primary', onclick: post }, 'Post')));
    document.body.append(box); const w = 320, bh = 230; box.style.left = Math.min(innerWidth - w - 12, Math.max(12, x + 14)) + 'px'; box.style.top = Math.min(innerHeight - bh - 12, Math.max(12, y + 10)) + 'px';
    composing = { c, box }; ta.focus(); tempPin(c);
    ta.addEventListener('keydown', e => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) post(); e.stopPropagation(); });
  }
  function closeComposer() { if (!composing) return; composing.box.remove(); composing = null; drawMode(null); tempPin(null); }

  /* ---------- drawing on the frame or the studio ---------- */
  const dcv = h('canvas', { id: 'rv-draw', class: 'rv-ui', hidden: true, 'aria-label': 'Draw on your comment' }), dbar = h('div', { id: 'rv-drawbar', class: 'plus-panel rv-ui', hidden: true });
  document.body.append(dcv, dbar);
  let drawFor = null;
  const rectFor = c => { if (c.st === 'video' && (c.at === 'frame' || c.at === 'clip' || c.at === 'time') && ctx.video && ctx.video.open) return ctx.video.canvas.getBoundingClientRect(); const root = R.rootOf(c.st); return root ? root.getBoundingClientRect() : null; };
  function drawMode(c) {
    drawFor = c; dcv.hidden = !c; dbar.hidden = !c; if (!c) { paintStrokes(null); return; }
    const r = rectFor(c); if (!r) return; Object.assign(dcv.style, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' }); dcv.width = Math.round(r.width); dcv.height = Math.round(r.height); dcv.classList.add('edit');
    dbar.replaceChildren(...PENS.map(p => h('button', { class: 'rv-pen' + (draft.pen === p ? ' on' : ''), style: 'background:' + p, 'aria-label': 'Pen colour ' + p, onclick: () => { draft.pen = p; drawMode(c); } })),
      ...[['pen', '✎ Pen'], ['arrow', '➚ Arrow'], ['box', '▭ Box']].map(([k, l]) => h('button', { class: draft.tool === k ? 'on' : '', 'aria-pressed': String(draft.tool === k), onclick: () => { draft.tool = k; drawMode(c); } }, l)),
      h('button', { onclick: () => { draft.strokes = []; paintStrokes(draft.strokes, dcv); } }, 'Clear'));
    Object.assign(dbar.style, { left: r.left + 'px', top: Math.max(4, r.top - 46) + 'px' });
    paintStrokes(draft.strokes, dcv);
  }
  let cur = null;
  dcv.addEventListener('pointerdown', e => { if (!drawFor) return; e.preventDefault(); dcv.setPointerCapture(e.pointerId); const r = dcv.getBoundingClientRect(); cur = { k: draft.tool, c: draft.pen, p: [[+((e.clientX - r.left) / r.width).toFixed(4), +((e.clientY - r.top) / r.height).toFixed(4)]] }; draft.strokes.push(cur); });
  dcv.addEventListener('pointermove', e => { if (!cur) return; const r = dcv.getBoundingClientRect(), p = [+((e.clientX - r.left) / r.width).toFixed(4), +((e.clientY - r.top) / r.height).toFixed(4)]; if (cur.k === 'pen') { if (cur.p.length < 400) cur.p.push(p); } else cur.p[1] = p; paintStrokes(draft.strokes, dcv); });
  const dEnd = () => { if (cur && cur.p.length < 2) draft.strokes.pop(); cur = null; }; dcv.addEventListener('pointerup', dEnd); dcv.addEventListener('pointercancel', dEnd);
  function paintStrokes(strokes, cv = dcv) {
    const g = cv.getContext('2d'); g.clearRect(0, 0, cv.width, cv.height); if (!strokes) return; const W = cv.width, H = cv.height;
    g.lineCap = g.lineJoin = 'round'; g.lineWidth = Math.max(3, W / 220);
    for (const s of strokes) { if (!s || !Array.isArray(s.p) || s.p.length < 2) continue; g.strokeStyle = /^#[0-9a-f]{6}$/i.test(s.c) ? s.c : '#ff4d6d'; g.beginPath(); const P = s.p.map(([x, y]) => [x * W, y * H]);
      if (s.k === 'box') { g.strokeRect(P[0][0], P[0][1], P[1][0] - P[0][0], P[1][1] - P[0][1]); continue; }
      g.moveTo(P[0][0], P[0][1]); for (const p of (s.k === 'arrow' ? [P[1]] : P.slice(1))) g.lineTo(p[0], p[1]); g.stroke();
      if (s.k === 'arrow') { const [a, b] = [P[0], P[1]], ang = Math.atan2(b[1] - a[1], b[0] - a[0]), l = g.lineWidth * 4; g.beginPath(); g.moveTo(b[0], b[1]); g.lineTo(b[0] - l * Math.cos(ang - .5), b[1] - l * Math.sin(ang - .5)); g.moveTo(b[0], b[1]); g.lineTo(b[0] - l * Math.cos(ang + .5), b[1] - l * Math.sin(ang + .5)); g.stroke(); } }
  }

  /* ---------- pins over the studio, the focused comment's drawing, markers on the Video ruler ---------- */
  const layer = h('div', { id: 'rv-layer', class: 'rv-ui', 'aria-hidden': 'true' }), show = h('canvas', { id: 'rv-show', class: 'rv-ui', hidden: true });
  document.body.append(layer, show);
  let tmp = null; const tempPin = c => { tmp = c; pins(); };
  function pinPos(c) {
    if (c.st !== here()) return null;
    if (c.st === 'video') { const V = ctx.video; if (!V || !V.open || c.at !== 'frame') return null; const t = V.t, end = c.t2 != null ? c.t2 : c.t; if (t < c.t - .6 || t > end + .6) return null; const r = V.canvas.getBoundingClientRect(); return [r.left + c.x * r.width, r.top + c.y * r.height]; }
    const root = R.rootOf(c.st); if (!root || c.x == null) return null; const r = root.getBoundingClientRect(); return [r.left + c.x * r.width, r.top + c.y * r.height];
  }
  function pins() {
    const shown = L().filter(c => !c.done && c.st === here()), nums = new Map(visible().map((c, i) => [c.id, i + 1]));
    const kids = [];
    shown.concat(tmp ? [tmp] : []).forEach(c => { const p = pinPos(c); if (!p) return; const n = c === tmp ? '+' : (nums.get(c.id) || '•');
      kids.push(h('button', { class: 'rv-pin' + (focus === c.id ? ' on' : ''), style: `left:${p[0]}px;top:${p[1]}px;--c:${c.col || '#00d4ff'}`, title: c === tmp ? 'New comment' : (c.by + ': ' + String(c.txt || '').slice(0, 80)), onclick: () => { if (c !== tmp) { if (!open) toggle(true); setFocus(c.id); } } }, String(n))); });
    layer.replaceChildren(...kids); showFocusDrawing();
  }
  function showFocusDrawing() {
    const c = focus && L().find(x => x.id === focus); if (!c || !c.dr || !c.dr.length || c.st !== here() || drawFor) { show.hidden = true; return; }
    if (c.st === 'video') { const V = ctx.video; const end = c.t2 != null ? c.t2 : c.t; if (!V || !V.open || V.t < c.t - .6 || V.t > end + .6) { show.hidden = true; return; } }
    const r = rectFor(c); if (!r) { show.hidden = true; return; }
    Object.assign(show.style, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' }); if (show.width !== Math.round(r.width)) show.width = Math.round(r.width); if (show.height !== Math.round(r.height)) show.height = Math.round(r.height); show.hidden = false; paintStrokes(c.dr, show);
  }
  // pins follow the layout and the playhead
  let lastSig = ''; setInterval(() => { const V = ctx.video, sig = here() + '|' + (V && V.open ? V.t.toFixed(1) : '') + '|' + innerWidth + 'x' + innerHeight + '|' + (R.rootOf(here()) ? JSON.stringify(R.rootOf(here()).getBoundingClientRect()) : ''); if (sig !== lastSig) { lastSig = sig; pins(); } }, 250);
  function setFocus(id) { focus = id; list.querySelectorAll('.rv-card').forEach(el => el.classList.toggle('on', el.dataset.id === id)); pins(); const el = id && list.querySelector(`.rv-card[data-id="${id}"]`); if (el) el.scrollIntoView({ block: 'nearest' }); }
  function goTo(c) {
    if (c.st !== here()) { ctx.goStudio(c.st); setTimeout(() => goTo(c), 350); return; }
    if (c.st === 'video' && ctx.video && c.t != null) { ctx.video.pause(); ctx.video.seek(c.t); if (c.el) { const clip = ctx.video.state.clips.find(x => x.id === c.el); if (clip && ctx.video.guard(clip)) ctx.video.select(clip); } }
    else if (c.el) { const root = R.rootOf(c.st), el = root && root.querySelector(`[data-id="${CSS.escape(c.el)}"]`); if (el) { el.scrollIntoView({ block: 'center', inline: 'center' }); el.classList.add('rv-flash'); setTimeout(() => el.classList.remove('rv-flash'), 1600); } }
    setFocus(c.id);
  }
  R.hooks.ruler.push((ruler, HW, pps) => {
    L().filter(c => c.st === 'video' && c.t != null && (showDone || !c.done)).forEach(c => {
      const w = c.t2 != null && c.t2 > c.t ? (c.t2 - c.t) * pps : 0;
      ruler.append(h('i', { class: 'rv-mk' + (c.done ? ' done' : ''), style: `left:${HW + c.t * pps}px;--c:${c.col || '#00d4ff'};--w:${w}px`, title: c.by + ' at ' + R.tc(c.t) + ': ' + String(c.txt || '').slice(0, 80), onpointerdown: e => e.stopPropagation(), onclick: () => { if (!open) toggle(true); goTo(c); } }));
    });
  });
  R.hooks.deco.push((clip, el) => { const n = L().filter(c => c.st === 'video' && c.el === clip.id && !c.done).length; if (n) el.append(h('b', { class: 'rv-clipn', title: n + ' open comment' + (n > 1 ? 's' : '') + ' on this clip' }, '💬' + n)); });

  /* ---------- @mentions reach the person if they are here ---------- */
  function ping(txt, c) { const ns = names().filter(n => n !== R.me().name && String(txt || '').toLowerCase().includes('@' + n.toLowerCase())); if (ns.length) R.send('ping', { to: ns, st: c.st, txt: String(txt).slice(0, 140), cid: c.id }); }
  R.on('ping', d => { if (!Array.isArray(d.to) || !d.to.includes(R.me().name)) return; ctx.toast((d.by || 'Someone') + ' mentioned you in ' + R.studioName(d.st) + ': ' + String(d.txt || ''), { ms: 9000, action: { label: 'Show', fn: () => { toggle(true); const c = L().find(x => x.id === d.cid); if (c) goTo(c); } } }); });

  /* ---------- Class Hub: the teacher's pins travel with the student's work ---------- */
  async function pushTeacher(c) {
    const sub = c.sub && ctx.classHub && ctx.classHub.openSub; const db = ctx.classHub && ctx.classHub.db; if (!sub || !db || sub.id !== c.sub) return;
    try { const ref = db.doc('classes/' + sub.code + '/subs/' + sub.id), s = await ref.get(); const pinsNow = (s.exists && Array.isArray(s.data().pins)) ? s.data().pins.filter(x => x.id !== c.id) : []; pinsNow.push(JSON.parse(JSON.stringify(c))); await ref.update({ pins: pinsNow.slice(-80), pinAt: Date.now() }); }
    catch (e) { ctx.toast('Could not send that comment to the student. It is still in this copy.', { err: true }); }
  }
  async function pullTeacherPins() {
    const ch = ctx.classHub, cls = ch && ch.current; if (!cls || cls.role !== 'student' || !ch.db || !ch.uid) return;
    try { const q = await ch.db.collection('classes/' + cls.code + '/subs').where('uid', '==', ch.uid).get(); let added = 0;
      (q.docs || []).forEach(d => { const x = d.data(); (x.pins || []).forEach(p => { if (!p || typeof p.id !== 'string') return; const have = L().find(c => c.id === p.id); if (!have) { L().push({ ...p, tch: true }); added++; } else if ((p.re || []).length > (have.re || []).length) { have.re = p.re; added++; } }); });
      if (added) { R.save(); ctx.toast(added === 1 ? 'Your teacher left a comment on your work.' : 'Your teacher left ' + added + ' comments on your work.', { ms: 7000 }); } }
    catch (e) { /* the class may be offline */ }
  }
  bus.on('class-state', pullTeacherPins); setTimeout(pullTeacherPins, 4000);

  /* ---------- live cursors in the studios that do not have their own ---------- */
  const OWN = new Set(['board', 'world', 'arcade']);
  const curs = new Map(); const curLayer = h('div', { id: 'rv-cursors', class: 'rv-ui', 'aria-hidden': 'true' }); document.body.append(curLayer);
  let lastSend = 0, lastPos = null;
  addEventListener('pointermove', e => {
    if (!R.live || performance.now() - lastSend < 80) return; const st = here(); if (OWN.has(st)) return; const root = R.rootOf(st); if (!root) return; const r = root.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height; if (x < 0 || y < 0 || x > 1 || y > 1) return; lastSend = performance.now(); lastPos = [x, y];
    R.send('cur', { pg: st, x: +x.toFixed(4), y: +y.toFixed(4), vt: st === 'video' && ctx.video ? +ctx.video.t.toFixed(2) : null });
  }, { passive: true });
  setInterval(() => { if (R.live && here() === 'video' && ctx.video && ctx.video.playing && lastPos) R.send('cur', { pg: 'video', x: lastPos[0], y: lastPos[1], vt: +ctx.video.t.toFixed(2) }); }, 500);
  R.on('cur', d => { if (typeof d.x !== 'number' || typeof d.y !== 'number') return; curs.set(d.rid, { ...d, at: performance.now() }); paintCursors(); });
  function paintCursors() {
    const now = performance.now(), st = here(), root = R.rootOf(st), r = root && root.getBoundingClientRect(), kids = [];
    curs.forEach((c, k) => { if (now - c.at > 6000) { curs.delete(k); return; } if (!r || c.pg !== st) return;
      kids.push(h('div', { class: 'rv-cur', style: `left:${r.left + c.x * r.width}px;top:${r.top + c.y * r.height}px;--c:${/^#[0-9a-f]{6}$/i.test(c.col) ? c.col : '#00d4ff'}` }, h('i'), h('span', null, String(c.by || '').slice(0, 20)))); });
    curLayer.replaceChildren(...kids); paintPlayheads();
  }
  // the others' playheads on the Video timeline
  function paintPlayheads() {
    const V = ctx.video; if (!V || !V.open || !V.lanes) return; V.lanes.querySelectorAll('.rv-ph').forEach(x => x.remove()); const now = performance.now();
    curs.forEach(c => { if (c.pg !== 'video' || c.vt == null || now - c.at > 6000) return; V.lanes.append(h('i', { class: 'rv-ph', style: `left:${V.HW + c.vt * V.pps}px;--c:${/^#[0-9a-f]{6}$/i.test(c.col) ? c.col : '#00d4ff'}`, title: c.by + '’s playhead' })); });
  }
  setInterval(() => { if (curs.size) paintCursors(); }, 1000);

  R.comments = { toggle, startPin, goTo, get open() { return open; } };
}
