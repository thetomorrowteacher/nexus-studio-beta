// Nexus Studio — 3. roles and locks (Canva and Google Drive sharing, Resolve's pages as roles, Premiere's sequence locks done per clip).
//   Access, set by the host (or the Class Hub teacher) for each person in the session:
//     Editor: changes anything · Commenter: looks and comments · Viewer: looks only.
//   Crew role in Video, like the pages of a post house: Cut (all clips), Colour (picture clips and their effects),
//     Sound (music and voice), Titles (words and overlays). Any = no limit. A role only lets you pick up the clips it owns.
//   Clip locks: when you pick up a clip in Video, the others see your name and colour on it and cannot change it until you
//     move on (it frees itself after a few seconds without you touching it). Nobody overwrites anybody.
import { h } from './ui.js';
import { askConfirm } from './commands.js';

const ACCESS = [['editor', 'Editor', 'Changes anything'], ['commenter', 'Commenter', 'Looks and comments'], ['viewer', 'Viewer', 'Looks only']];
const CREW = [['', 'Any', 'All clips'], ['cut', 'Cut', 'All clips: order, trims and timing'], ['colour', 'Colour', 'Picture clips and their effects'], ['sound', 'Sound', 'Music and voice clips'], ['titles', 'Titles', 'Words and overlay clips']];
const HOLD_MS = 9000, IDLE_MS = 20000;

export function initRoles(ctx) {
  const { bus } = ctx, R = ctx.review;
  const roles = () => { const r = R.data.roles; r.people = r.people || {}; r.crew = r.crew || {}; return r; };
  const accessOf = name => roles().people[name] || 'editor';
  const crewOf = name => roles().crew[name] || '';
  // what I may do: 'edit' | 'comment' | 'view'
  R.can = what => { if (!R.live) return true; const a = accessOf(R.me().name); if (R.isTeacher()) return true; return what === 'view' || (what === 'comment' && a !== 'viewer') || (what === 'edit' && a === 'editor'); };
  R.crewOf = crewOf;

  /* ---------- read-only for Commenters and Viewers ---------- */
  const banner = h('div', { id: 'rv-ro', class: 'rv-ui', hidden: true, role: 'status' });
  document.body.append(banner);
  let wasRO = false;
  function applyAccess() {
    const ro = R.live && !R.can('edit'); document.body.classList.toggle('rv-readonly', ro); banner.hidden = !ro;
    if (ro) banner.textContent = (accessOf(R.me().name) === 'viewer' ? 'You are a Viewer in this session: you can look around.' : 'You are a Commenter in this session: look around and leave comments with Review.') + ' The host can change this in Team.';
    wasRO = ro;
  }
  // keys that change things are stopped too (the studios' own shortcuts)
  addEventListener('keydown', e => { if (!document.body.classList.contains('rv-readonly')) return; const t = e.target; if (t && (t.closest && t.closest('.rv-ui,#modal'))) return; const k = e.key.toLowerCase(); if (['delete', 'backspace'].includes(k) || ((e.ctrlKey || e.metaKey) && ['z', 'y', 'd', 'x', 'v', 'b'].includes(k)) || (!e.ctrlKey && !e.metaKey && /^[a-z]$/.test(k) && !/INPUT|TEXTAREA/.test(t.tagName))) { e.stopImmediatePropagation(); e.preventDefault(); } }, true);
  bus.on('review-changed', applyAccess); bus.on('collab-state', applyAccess);

  /* ---------- crew roles and clip locks in Video ---------- */
  const owns = (crew, c) => { if (!crew || crew === 'cut') return true; const pic = c.kind === 'video' || c.kind === 'image';
    if (crew === 'colour') return pic; if (crew === 'sound') return c.kind === 'audio' || c.track === 'audio' || c.track === 'voice'; if (crew === 'titles') return c.kind === 'text' || c.track === 'over' || c.track === 'over2'; return true; };
  const holds = new Map();         // clip id -> { by, col, rid, at }
  const heldByOther = id => { const x = holds.get(id); if (!x) return null; if (performance.now() - x.at > HOLD_MS) { holds.delete(id); return null; } return x; };
  let warnAt = 0; const warn = msg => { if (performance.now() - warnAt > 1500) { warnAt = performance.now(); ctx.toast(msg); } };
  R.hooks.guard.push(c => {
    if (!R.live) return true;
    if (!R.can('edit')) { warn('You can look and comment, but not change clips in this session.'); return false; }
    const x = heldByOther(c.id); if (x) { warn(x.by + ' is working on this clip. It frees up when they move on.'); return false; }
    const crew = crewOf(R.me().name); if (!owns(crew, c)) { warn('Your crew role is ' + CREW.find(k => k[0] === crew)[1] + ', so this clip belongs to someone else. The host can change roles in Team.'); return false; }
    return true;
  });
  R.hooks.deco.push((c, el) => { const x = heldByOther(c.id); if (!x) return; el.classList.add('rv-held'); el.style.setProperty('--hc', /^#[0-9a-f]{6}$/i.test(x.col) ? x.col : '#ff7a3d'); el.append(h('em', { class: 'rv-holder' }, x.by)); });
  R.on('hold', d => { if (typeof d.clip !== 'string') return; for (const [k, v] of holds) if (v.rid === d.rid) holds.delete(k); holds.set(d.clip, { by: d.by, col: d.col, rid: d.rid, at: performance.now() }); paint(); });
  R.on('free', d => { let ch = false; for (const [k, v] of holds) if (v.rid === d.rid) { holds.delete(k); ch = true; } if (ch) paint(); });
  // what I hold: the selected clip while I keep working on it
  let mine = null, active = performance.now();
  ['pointerdown', 'keydown', 'pointermove'].forEach(ev => addEventListener(ev, () => { active = performance.now(); }, { passive: true, capture: true }));
  setInterval(() => {
    const V = ctx.video; if (!R.live || !V) { mine = null; return; }
    const sel = V.open && V.sel ? V.sel.id : null, idle = performance.now() - active > IDLE_MS, want = sel && !idle ? sel : null;
    if (want !== mine) { mine = want; if (want) R.send('hold', { clip: want }); else R.send('free', {}); }
    else if (mine && Math.random() < .2) R.send('hold', { clip: mine });       // about every 2.5 s: still here
  }, 500);
  let paintT = 0; function paint() { clearTimeout(paintT); paintT = setTimeout(() => { const V = ctx.video; if (!V || !V.open || !V.lanes) return; V.lanes.querySelectorAll('.vd-clip').forEach(el => { el.classList.remove('rv-held'); el.querySelector('.rv-holder')?.remove(); }); R.redrawVideo(); }, 120); }
  setInterval(() => { let gone = false; for (const [k, v] of holds) if (performance.now() - v.at > HOLD_MS) { holds.delete(k); gone = true; } if (gone) paint(); }, 2000);

  /* ---------- the Team window ---------- */
  function show() {
    const r = roles(), host = R.isHost(), meName = R.me().name;
    const people = [...new Set([meName, ...R.peers().map(p => p.name), ...Object.keys(r.people)])];
    const row = name => { const isMe = name === meName, here = isMe || R.peers().some(p => p.name === name);
      return h('div', { class: 'rv-person' }, h('i', { class: 'rv-dot', style: 'background:' + ((R.peers().find(p => p.name === name) || {}).color || (isMe ? R.me().color : '#556')) }),
        h('b', null, name + (isMe ? ' (you)' : '') + (r.host === name ? ' · host' : '')), here ? null : h('em', { class: 'rv-when' }, 'not here now'),
        h('select', { 'aria-label': 'Access for ' + name, disabled: !host || (isMe && r.host === name), onchange: e => { r.people[name] = e.target.value; R.save(); show(); } }, ACCESS.map(([k, l, t]) => h('option', { value: k, selected: accessOf(name) === k, title: t }, l))),
        h('select', { 'aria-label': 'Crew role for ' + name, disabled: !host && !isMe, onchange: e => { if (e.target.value) r.crew[name] = e.target.value; else delete r.crew[name]; R.save(); show(); } }, CREW.map(([k, l, t]) => h('option', { value: k, selected: crewOf(name) === k, title: t }, l + (k ? ' crew' : ' role'))))); };
    R.modal('Team',
      h('p', { class: 'hint' }, R.live ? 'Everyone in this live session. The host sets who can change things (Editor), who can only look and comment (Commenter) and who can only look (Viewer). Crew roles split the Video work like a post house: each person picks up only the clips their role owns.' : 'Roles apply in a live session. Start one with Go live, then set them here.'),
      r.host ? h('p', null, 'Host: ', h('b', null, r.host), R.isTeacher() && r.host !== meName ? ' · you are the teacher, so you can change roles too' : '') : h('div', { class: 'row' }, h('span', null, 'Nobody is host yet.'), h('button', { class: 'primary', onclick: () => { r.host = meName; R.save(); show(); } }, 'Make me the host')),
      h('div', { class: 'rv-people' }, people.map(row)),
      h('h5', null, 'Rules'),
      h('label', { class: 'rv-check' }, h('input', { type: 'checkbox', checked: !!R.data.rules.approval, disabled: !host, onchange: e => { R.data.rules.approval = e.target.checked; R.save(); } }), 'The host approves a Video version before anyone can save the video'),
      host && r.host === meName ? h('div', { class: 'btns' }, h('button', { onclick: async () => { if (await askConfirm(window.nexus, 'Hand the host seat back? The next person to open Team can take it.', { title: 'Give up the host seat', ok: 'Give it up' })) { delete r.host; R.save(); show(); } } }, 'Give up the host seat')) : null,
      h('div', { class: 'btns' }, R.media ? h('button', { onclick: () => R.media.open() }, 'Shared media and phone camera') : null, h('button', { onclick: ctx.closeModal }, 'Close')));
  }
  R.button({ id: 'team', label: 'Team', title: 'Team: who can edit, comment or view, crew roles and rules', onclick: () => show(), render: el => { const a = accessOf(R.me().name), c = crewOf(R.me().name); el.textContent = R.live && (c || a !== 'editor') ? 'Team · ' + (c ? CREW.find(k => k[0] === c)[1] : ACCESS.find(k => k[0] === a)[1]) : 'Team'; el.hidden = !R.live; } });
  bus.on('collab-state', () => ctx.plus.refreshButtons()); bus.on('review-changed', () => ctx.plus.refreshButtons());
  R.team = { show };
  applyAccess();
}
