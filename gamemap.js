// Game Map (3D & Games): one board for the whole game. Cards stand for the title screen, each level (2D levels and the 3D
// world), menus (pause, settings, level select), cutscenes and endings (win, lose, credits). Wires run from a card's exits
// ("Start", "Level cleared", "Lose", "Pause", choice buttons) to the card that comes next, and Play follows them.
// With no map, or no wire for an exit, play keeps today's order (the next level, then the win or game over card).
// Data: ctx.plus.data.gmap = { cards: [...], wires: [{ id, from, exit, to }], start } (saved in the project file, versions and
// Arcade exports). Live share mirrors it through the shared part "gmap".
import { h } from './ui.js';
import { popMenu, askConfirm } from './commands.js';

const uid = () => Math.random().toString(36).slice(2, 9);
const KINDS = {
  title: { label: 'Title screen', hue: 'ac', about: 'The first thing players see, with buttons such as Start.' },
  level: { label: '2D level', hue: 'ok', about: 'One of the 2D levels you painted.' },
  world3d: { label: '3D world', hue: 'ok', about: 'Your 3D world, played in 3D.' },
  menu: { label: 'Menu', hue: 'warn', about: 'Pause, settings or level select.' },
  cutscene: { label: 'Cutscene', hue: 'vi', about: 'Story slides between levels.' },
  ending: { label: 'Ending', hue: 'err', about: 'Win, lose or credits.' }
};
const MENU_TYPES = { pause: 'Pause menu', settings: 'Settings', select: 'Level select' };
const ENDINGS = { win: 'You win', lose: 'Game over', credits: 'Credits' };
const W = 190, HH = 118, BOARD_W = 2400, BOARD_H = 1500;
const clampN = (v, a, b, d) => { v = +v; return Number.isFinite(v) ? Math.max(a, Math.min(b, v)) : d; };
const txt = (v, n, d = '') => String(v == null ? d : v).slice(0, n);

// the exits each card has, in the order they are drawn
export function exitsOf(c, all = []) {
  switch (c.kind) {
    case 'title': return (c.buttons || []).map(b => ({ id: 'btn:' + b.id, label: b.label }));
    case 'level': case 'world3d': return [{ id: 'clear', label: 'Level cleared' }, { id: 'lose', label: 'Lose' }, { id: 'pause', label: 'Pause (P)' }];
    case 'menu': return c.menu === 'select' ? [{ id: 'back', label: 'Back' }] : c.menu === 'settings' ? [{ id: 'back', label: 'Back' }] : [{ id: 'resume', label: 'Resume' }].concat((c.buttons || []).map(b => ({ id: 'btn:' + b.id, label: b.label })));
    case 'cutscene': return [{ id: 'next', label: 'Continue' }];
    case 'ending': return (c.buttons || []).map(b => ({ id: 'btn:' + b.id, label: b.label }));
    default: return [];
  }
}
const cleanCard = c => { c = c && typeof c === 'object' ? c : {}; const kind = KINDS[c.kind] ? c.kind : 'title';
  const out = { id: /^[\w-]{1,12}$/.test(c.id) ? c.id : uid(), kind, name: txt(c.name, 40, KINDS[kind].label), x: clampN(c.x, 0, BOARD_W - W, 40), y: clampN(c.y, 0, BOARD_H - HH, 40) };
  if (kind === 'level') out.level = clampN(c.level, 0, 99, 0) | 0;
  if (kind === 'menu') out.menu = MENU_TYPES[c.menu] ? c.menu : 'pause';
  if (kind === 'ending') out.ending = ENDINGS[c.ending] ? c.ending : 'win';
  if (kind === 'title' || kind === 'cutscene' || kind === 'ending' || kind === 'menu') out.text = txt(c.text, 400);
  if (kind === 'cutscene') out.slides = (Array.isArray(c.slides) ? c.slides : []).slice(0, 12).map(s => txt(s, 300)).filter(Boolean);
  if (kind === 'title' || kind === 'ending' || (kind === 'menu' && out.menu === 'pause')) out.buttons = (Array.isArray(c.buttons) ? c.buttons : []).slice(0, 6).map(b => ({ id: /^[\w-]{1,12}$/.test(b && b.id) ? b.id : uid(), label: txt(b && b.label, 24, 'Button') }));
  return out; };
export const cleanMap = m => { m = m && typeof m === 'object' ? m : {}; const cards = (Array.isArray(m.cards) ? m.cards : []).slice(0, 60).map(cleanCard), ids = new Set(cards.map(c => c.id));
  const wires = (Array.isArray(m.wires) ? m.wires : []).filter(w => w && ids.has(w.from) && ids.has(w.to) && typeof w.exit === 'string').slice(0, 300).map(w => ({ id: /^[\w-]{1,12}$/.test(w.id) ? w.id : uid(), from: w.from, exit: txt(w.exit, 20), to: w.to }));
  const seen = new Set(), wires2 = wires.filter(w => { const k = w.from + '|' + w.exit; if (seen.has(k)) return false; seen.add(k); return true; });   // one wire per exit
  return { cards, wires: wires2, start: ids.has(m.start) ? m.start : (cards[0] ? cards[0].id : null) }; };

// what is wrong with the map, in plain words
export function checkMap(m, levelCount = 0) {
  const out = [], by = new Map(m.cards.map(c => [c.id, c])), wireOf = (c, e) => m.wires.find(w => w.from === c.id && w.exit === e);
  if (!m.cards.length) return [{ kind: 'info', text: 'The map is empty. Add a title screen and your levels, or press Make from my levels.' }];
  if (!m.start) out.push({ kind: 'warn', text: 'No card is marked Start here.' });
  // reachable from the start; a level select reaches every level card
  const reach = new Set(), q = m.start ? [m.start] : [];
  while (q.length) { const id = q.shift(); if (reach.has(id)) continue; reach.add(id); const c = by.get(id); if (!c) continue;
    m.wires.filter(w => w.from === id).forEach(w => q.push(w.to)); if (c.kind === 'menu' && c.menu === 'select') m.cards.filter(x => x.kind === 'level' || x.kind === 'world3d').forEach(x => q.push(x.id));
    if ((c.kind === 'level') && !wireOf(c, 'clear')) { const nx = m.cards.find(x => x.kind === 'level' && x.level === c.level + 1); if (nx) q.push(nx.id); } }
  m.cards.forEach(c => { if (!reach.has(c.id)) out.push({ kind: 'warn', card: c.id, text: '“' + c.name + '” can never be reached from the start.' }); });
  m.cards.forEach(c => { const ex = exitsOf(c);
    if (c.kind === 'level' && c.level >= levelCount) out.push({ kind: 'warn', card: c.id, text: '“' + c.name + '” points at level ' + (c.level + 1) + ', which does not exist yet.' });
    if ((c.kind === 'title' || c.kind === 'ending') && !ex.length) out.push({ kind: 'warn', card: c.id, text: '“' + c.name + '” has no buttons, so players get stuck there.' });
    if (c.kind === 'title' && ex.length && !ex.some(e => wireOf(c, e.id))) out.push({ kind: 'warn', card: c.id, text: 'Dead end: no button on “' + c.name + '” leads anywhere.' });
    if (c.kind === 'cutscene' && !wireOf(c, 'next')) out.push({ kind: 'warn', card: c.id, text: 'Dead end: “' + c.name + '” has nowhere to go after the last slide.' });
    if (c.kind === 'level' && !wireOf(c, 'clear')) { const nx = m.cards.find(x => x.kind === 'level' && x.level === c.level + 1); out.push({ kind: 'info', card: c.id, text: '“' + c.name + '”: Level cleared is not wired, so Play goes to ' + (nx ? '“' + nx.name + '”' : 'the win card') + ' as usual.' }); }
    if (c.kind === 'world3d' && !wireOf(c, 'clear')) out.push({ kind: 'info', card: c.id, text: '“' + c.name + '”: Level cleared is not wired, so reaching the goal shows the win card.' });
    if (c.kind === 'menu' && c.menu === 'pause') (c.buttons || []).forEach(b => { if (!wireOf(c, 'btn:' + b.id)) out.push({ kind: 'warn', card: c.id, text: 'Dead end: “' + b.label + '” on “' + c.name + '” leads nowhere.' }); }); });
  if (!out.some(o => o.kind === 'warn')) out.unshift({ kind: 'ok', text: 'Every card can be reached and every button leads somewhere.' });
  return out;
}

export function initGameMap(ctx) {
  const { bus } = ctx;
  const data = () => (ctx.plus && ctx.plus.data ? ctx.plus.data : null);
  const raw = () => { const d = data(); return d && d.gmap ? d.gmap : null; };
  const map = () => cleanMap(raw());
  const hasMap = () => { const m = raw(); return !!(m && Array.isArray(m.cards) && m.cards.length); };
  const levelsN = () => (ctx.game2d && ctx.game2d.levels ? ctx.game2d.levels.length : 0);
  const levelName = n => { const L = ctx.game2d && ctx.game2d.levels ? ctx.game2d.levels[n] : null; return L && L.name ? L.name : 'Level ' + (n + 1); };

  /* ---------- editing, undo, live share ---------- */
  let applying = false;
  const put = (m, quiet) => { const d = data(); if (!d) return; d.gmap = cleanMap(m); if (!quiet) { mirror(); bus.emit('changed'); } draw(); };
  const edit = (fn, label) => { const before = JSON.stringify(map()); const m = map(); fn(m); const after = JSON.stringify(cleanMap(m)); if (after === before) return; put(JSON.parse(after));
    ctx.pushCmd({ label: label || 'Game Map', undo: () => put(JSON.parse(before)), redo: () => put(JSON.parse(after)) }); };
  const mirror = () => { if (applying) return; ctx.project.gmap = hasMap() ? map() : null; };
  try { if (ctx.collab && ctx.collab.sharePart) ctx.collab.sharePart('gmap'); } catch (e) { /* no live share in this build */ }
  bus.on('shared-part', p => { if (p !== 'gmap') return; const m = ctx.project.gmap, d = data(); if (!d) return; applying = true; try { if (m && Array.isArray(m.cards)) d.gmap = cleanMap(m); else delete d.gmap; } finally { applying = false; } draw(); });
  bus.on('collab-state', () => { if (!ctx.project.gmap && hasMap()) mirror(); });
  bus.on('project-loaded', () => { ctx.project.gmap = null; sel = null; draw(); });

  /* ---------- making cards ---------- */
  const freeSpot = m => { for (let r = 0; r < 12; r++) for (let col = 0; col < 10; col++) { const x = 40 + col * (W + 60), y = 40 + r * (HH + 70); if (!m.cards.some(c => Math.abs(c.x - x) < W && Math.abs(c.y - y) < HH)) return { x, y }; } return { x: 40, y: 40 }; };
  function makeCard(kind, extra = {}) { const m = map(); if (m.cards.length >= 60) { ctx.toast('A Game Map holds 60 cards.'); return null; }
    const base = { id: uid(), kind, ...freeSpot(m), ...extra };
    if (kind === 'title') Object.assign(base, { name: extra.name || 'Title screen', text: extra.text || (ctx.project && ctx.project.name) || '', buttons: extra.buttons || [{ id: uid(), label: 'Start' }] });
    if (kind === 'menu') { base.menu = extra.menu || 'pause'; base.name = extra.name || MENU_TYPES[base.menu]; if (base.menu === 'pause') base.buttons = extra.buttons || [{ id: uid(), label: 'Quit to title' }]; }
    if (kind === 'cutscene') Object.assign(base, { name: extra.name || 'Cutscene', slides: extra.slides || ['Write what happens here.'] });
    if (kind === 'ending') { base.ending = extra.ending || 'win'; base.name = extra.name || ENDINGS[base.ending]; base.text = extra.text || (base.ending === 'credits' ? 'Made by our studio team.' : ''); base.buttons = extra.buttons || [{ id: uid(), label: 'Play again' }]; }
    if (kind === 'level') { base.level = extra.level || 0; base.name = extra.name || levelName(base.level); }
    if (kind === 'world3d') base.name = extra.name || '3D world';
    const c = cleanCard(base); edit(mm => { mm.cards.push(c); if (!mm.start) mm.start = c.id; }, 'Add a card'); sel = c.id; draw(); return c; }
  // a first map from what the project already has: title -> each level in order -> win, lose back to the level
  function fromLevels() { const n = levelsN(); if (hasMap()) return askConfirm(ctx, 'Replace this Game Map with one made from your levels?').then(ok => ok && build()); build();
    function build() { const cards = [], wires = [], t = { id: uid(), kind: 'title', name: 'Title screen', text: (ctx.project && ctx.project.name) || 'My game', x: 40, y: 220, buttons: [{ id: uid(), label: 'Start' }] }; cards.push(t);
      const lv = []; for (let i = 0; i < Math.max(1, n); i++) lv.push(n ? { id: uid(), kind: 'level', level: i, name: levelName(i), x: 40 + (i + 1) * (W + 110), y: 220 } : { id: uid(), kind: 'world3d', name: '3D world', x: 40 + (W + 110), y: 220 });
      cards.push(...lv); const win = { id: uid(), kind: 'ending', ending: 'win', name: 'You win', x: 40 + (lv.length + 1) * (W + 110), y: 220, buttons: [{ id: uid(), label: 'Play again' }] }, lose = { id: uid(), kind: 'ending', ending: 'lose', name: 'Game over', x: 40 + (W + 110), y: 470, buttons: [{ id: uid(), label: 'Try again' }] };
      const pause = { id: uid(), kind: 'menu', menu: 'pause', name: 'Pause menu', x: 40 + (W + 110) * 2, y: 20, buttons: [{ id: uid(), label: 'Quit to title' }] };
      cards.push(win, lose, pause); wires.push({ id: uid(), from: t.id, exit: 'btn:' + t.buttons[0].id, to: lv[0].id });
      lv.forEach((c, i) => { wires.push({ id: uid(), from: c.id, exit: 'clear', to: (lv[i + 1] || win).id }, { id: uid(), from: c.id, exit: 'lose', to: lose.id }, { id: uid(), from: c.id, exit: 'pause', to: pause.id }); });
      wires.push({ id: uid(), from: pause.id, exit: 'btn:' + pause.buttons[0].id, to: t.id }, { id: uid(), from: win.id, exit: 'btn:' + win.buttons[0].id, to: t.id }, { id: uid(), from: lose.id, exit: 'btn:' + lose.buttons[0].id, to: lv[0].id });
      edit(m => { m.cards = cards; m.wires = wires; m.start = t.id; }, 'Make a Game Map'); sel = null; draw(); ctx.toast('Made a map: title, ' + (n || 1) + (n === 1 || !n ? ' level' : ' levels') + ', pause menu, win and game over. Drag cards to rearrange, drag from a dot to rewire.'); } }

  /* ---------- the board ---------- */
  const root = h('section', { class: 'gm-board', id: 'gm-board', role: 'dialog', 'aria-label': 'Game Map', hidden: true });
  let open = false, sel = null, linking = null, opener = null, checks = null;
  const svgNS = 'http://www.w3.org/2000/svg';
  function toggle(force, btn) { open = force == null ? !open : !!force; if (btn) opener = btn; if (open) { document.body.append(root); root.hidden = false; draw(); setTimeout(() => { const f = root.querySelector('.gm-tools button'); if (f) f.focus({ preventScroll: true }); }, 0); } else { root.hidden = true; linking = null; if (opener && opener.isConnected) opener.focus({ preventScroll: true }); } document.body.classList.toggle('gm-open', open); const b = document.getElementById('t-gmap'); if (b) { b.classList.toggle('on', open); b.setAttribute('aria-pressed', String(open)); } }
  root.addEventListener('keydown', e => { if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); if (linking) { linking = null; draw(); } else toggle(false); } });
  function thumb(c) { const cv = document.createElement('canvas'); cv.width = 160; cv.height = 44; cv.className = 'gm-thumb'; cv.setAttribute('aria-hidden', 'true'); const g = cv.getContext('2d');
    if (c.kind === 'level') { const objs = ctx.things().filter(o => (o.userData.level == null ? 0 : o.userData.level) === c.level && o.userData.role);
      g.fillStyle = '#1b2440'; g.fillRect(0, 0, 160, 44); const col = { ground: '#5ac16a', solid: '#b8764a', collectible: '#ffd24a', hazard: '#ff5a5a', goal: '#40e0ff', player: '#ffffff' };
      if (objs.length) { let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity; objs.forEach(o => { x0 = Math.min(x0, o.position.x); x1 = Math.max(x1, o.position.x); y0 = Math.min(y0, o.position.y); y1 = Math.max(y1, o.position.y); });
        const sx = 150 / Math.max(1, x1 - x0), sy = 36 / Math.max(1, y1 - y0), k = Math.min(sx, sy * 3);
        objs.forEach(o => { g.fillStyle = col[o.userData.role] || '#8890a8'; g.fillRect(5 + (o.position.x - x0) * k - 1.5, 40 - (o.position.y - y0) * Math.min(sy, k) - 1.5, 3, 3); }); }
      else { g.fillStyle = '#8890a8'; g.font = '11px system-ui, sans-serif'; g.fillText('Empty level', 8, 26); } }
    else { const pal = { title: ['#13294a', '#40e0ff'], world3d: ['#173a2a', '#5ac16a'], menu: ['#3a2a10', '#ffc24a'], cutscene: ['#2a1a44', '#a070ff'], ending: ['#3a1620', '#ff5a7a'] }[c.kind] || ['#222', '#888'];
      g.fillStyle = pal[0]; g.fillRect(0, 0, 160, 44); g.fillStyle = pal[1]; g.font = '600 11px system-ui, sans-serif'; g.textBaseline = 'middle';
      const s = c.kind === 'cutscene' ? (c.slides || [])[0] || '' : c.kind === 'world3d' ? 'Plays your 3D world' : (c.text || c.name); g.fillText(String(s).slice(0, 26), 8, 22); }
    return cv; }
  function draw() { if (!open) return; const m = map(), pos = root.querySelector('.gm-scroll'), sx = pos ? pos.scrollLeft : 0, sy = pos ? pos.scrollTop : 0;
    const scroll = h('div', { class: 'gm-scroll', tabindex: '-1' }), plane = h('div', { class: 'gm-plane', style: `width:${BOARD_W}px;height:${BOARD_H}px` });
    const svg = document.createElementNS(svgNS, 'svg'); svg.setAttribute('class', 'gm-wires'); svg.setAttribute('width', BOARD_W); svg.setAttribute('height', BOARD_H); svg.setAttribute('aria-hidden', 'true'); plane.append(svg);
    const exitPos = (c, i) => ({ x: c.x + W, y: c.y + 44 + i * 18 }), by = new Map(m.cards.map(c => [c.id, c]));
    m.wires.forEach(w => { const a = by.get(w.from), b = by.get(w.to); if (!a || !b) return; const i = exitsOf(a).findIndex(e => e.id === w.exit); if (i < 0) return; const p = exitPos(a, i), q = { x: b.x, y: b.y + 20 };
      const path = document.createElementNS(svgNS, 'path'), dx = Math.max(40, Math.abs(q.x - p.x) / 2), back = q.x < p.x + 20, dy = back ? Math.max(p.y, q.y) + 90 : 0;
      path.setAttribute('d', back ? `M${p.x},${p.y} C${p.x + 70},${p.y} ${p.x + 70},${dy} ${(p.x + q.x) / 2},${dy} S${q.x - 70},${q.y} ${q.x},${q.y}` : `M${p.x},${p.y} C${p.x + dx},${p.y} ${q.x - dx},${q.y} ${q.x},${q.y}`); path.setAttribute('class', 'gm-wire' + (sel && (w.from === sel || w.to === sel) ? ' on' : '') + (w.exit === 'lose' ? ' lose' : '')); svg.append(path); });
    const warnCards = new Set((checks || []).filter(x => x.kind === 'warn' && x.card).map(x => x.card));
    m.cards.forEach(c => { const ex = exitsOf(c);
      const card = h('div', { class: 'gm-card k-' + c.kind + (sel === c.id ? ' on' : '') + (linking ? ' can-drop' : '') + (warnCards.has(c.id) ? ' warn' : ''), style: `left:${c.x}px;top:${c.y}px;width:${W}px`, 'data-id': c.id },
        h('button', { type: 'button', class: 'gm-card-head', 'aria-pressed': String(sel === c.id), 'aria-label': KINDS[c.kind].label + ': ' + c.name + (m.start === c.id ? ', start here' : '') + (linking ? '. Press to connect the wire here' : '. Press to edit, drag to move'),
          onclick: () => { if (linking) { finishLink(c.id); return; } sel = sel === c.id ? null : c.id; draw(); }, onpointerdown: e => dragCard(e, c) },
          m.start === c.id ? h('span', { class: 'gm-start' }, '▶ Start') : null, h('small', null, KINDS[c.kind].label + (c.kind === 'menu' ? ' · ' + MENU_TYPES[c.menu] : c.kind === 'ending' ? ' · ' + ENDINGS[c.ending] : c.kind === 'level' ? ' · level ' + (c.level + 1) : '')), h('b', null, c.name)),
        thumb(c),
        h('ul', { class: 'gm-exits', 'aria-label': 'Exits of ' + c.name }, ex.map((e, i) => { const w = m.wires.find(x => x.from === c.id && x.exit === e.id), to = w && by.get(w.to);
          return h('li', null, h('span', null, e.label), h('button', { type: 'button', class: 'gm-dot' + (w ? ' wired' : '') + (linking && linking.from === c.id && linking.exit === e.id ? ' live' : ''), 'aria-label': e.label + (to ? ' goes to ' + to.name + '. Press to rewire' : ' goes nowhere. Press, then press the card it should go to'),
            onpointerdown: ev => dragWire(ev, c, e, i), onclick: () => { linking = { from: c.id, exit: e.id }; draw(); ctx.toast('Now press the card “' + e.label + '” should go to. Esc cancels.'); } })); })));
      plane.append(card); });
    scroll.append(plane); const side = sidePanel(m);
    root.replaceChildren(
      h('header', { class: 'gm-head' }, h('h2', null, 'Game Map'), h('p', { class: 'gm-sub' }, 'Cards are screens and levels. Wires show where each exit leads. Play follows them.'),
        h('div', { class: 'gm-tools', role: 'toolbar', 'aria-label': 'Game Map tools' },
          h('button', { type: 'button', class: 'primary', 'aria-haspopup': 'menu', onclick: e => addMenu(e.currentTarget) }, 'Add card ▾'),
          h('button', { type: 'button', onclick: fromLevels, title: 'A title screen, every level in order, a pause menu, win and game over, all wired' }, 'Make from my levels'),
          h('button', { type: 'button', onclick: () => { checks = checkMap(map(), levelsN()); draw(); }, title: 'Look for dead ends and cards nobody can reach' }, 'Check the map'),
          h('button', { type: 'button', class: 'gm-close', 'aria-label': 'Close the Game Map', onclick: () => toggle(false) }, '✕'))),
      h('div', { class: 'gm-body' }, scroll, side));
    const sc = root.querySelector('.gm-scroll'); sc.scrollLeft = sx; sc.scrollTop = sy; }
  function addMenu(anchor) { const n = levelsN(), have = new Set(map().cards.filter(c => c.kind === 'level').map(c => c.level));
    popMenu(anchor, [{ head: 'Screens' }, { label: 'Title screen', run: () => makeCard('title') }, { label: 'Cutscene', run: () => makeCard('cutscene') },
      { head: 'Levels' }, ...Array.from({ length: n }, (_, i) => ({ label: levelName(i) + (have.has(i) ? ' (again)' : ''), hint: '2D level ' + (i + 1), run: () => makeCard('level', { level: i }) })), { label: '3D world', hint: 'play in 3D', run: () => makeCard('world3d') },
      { head: 'Menus' }, ...Object.entries(MENU_TYPES).map(([k, v]) => ({ label: v, run: () => makeCard('menu', { menu: k }) })),
      { head: 'Endings' }, ...Object.entries(ENDINGS).map(([k, v]) => ({ label: v, run: () => makeCard('ending', { ending: k }) }))]); }
  function finishLink(toId) { const L = linking; linking = null; if (!L) return; if (L.from === toId) { ctx.toast('A wire needs to go to a different card.'); draw(); return; }
    edit(m => { m.wires = m.wires.filter(w => !(w.from === L.from && w.exit === L.exit)); m.wires.push({ id: uid(), from: L.from, exit: L.exit, to: toId }); }, 'Connect a wire'); checks = checks && checkMap(map(), levelsN()); draw(); }
  function dragCard(e, c) { if (e.button !== 0 || linking) return; const start = { x: e.clientX, y: e.clientY, cx: c.x, cy: c.y }, el = e.currentTarget.parentElement; let moved = false;
    const mv = ev => { const dx = ev.clientX - start.x, dy = ev.clientY - start.y; if (!moved && Math.hypot(dx, dy) < 5) return; moved = true; el.style.left = clampN(start.cx + dx, 0, BOARD_W - W, 0) + 'px'; el.style.top = clampN(start.cy + dy, 0, BOARD_H - HH, 0) + 'px'; };
    const up = ev => { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); if (!moved) return; const nx = Math.round(clampN(start.cx + ev.clientX - start.x, 0, BOARD_W - W, 0) / 10) * 10, ny = Math.round(clampN(start.cy + ev.clientY - start.y, 0, BOARD_H - HH, 0) / 10) * 10;
      e.currentTarget && e.currentTarget.addEventListener('click', stop1, { capture: true, once: true }); edit(m => { const x = m.cards.find(q => q.id === c.id); if (x) { x.x = nx; x.y = ny; } }, 'Move a card'); };
    const stop1 = ev => { ev.stopPropagation(); ev.preventDefault(); };
    window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up); }
  function dragWire(e, c, ex, i) { if (e.button !== 0) return; const plane = root.querySelector('.gm-plane'), svg = root.querySelector('.gm-wires'); if (!plane) return; const R = () => plane.getBoundingClientRect(); let moved = false, path = null; const p0 = { x: c.x + W, y: c.y + 44 + i * 18 };
    const mv = ev => { const r = R(), x = ev.clientX - r.left, y = ev.clientY - r.top; if (!moved && Math.hypot(x - p0.x, y - p0.y) < 8) return; moved = true; if (!path) { path = document.createElementNS(svgNS, 'path'); path.setAttribute('class', 'gm-wire live'); svg.append(path); } path.setAttribute('d', `M${p0.x},${p0.y} L${x},${y}`); };
    const up = ev => { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); if (path) path.remove(); if (!moved) return; ev.preventDefault();
      const hit = document.elementFromPoint(ev.clientX, ev.clientY), card = hit && hit.closest && hit.closest('.gm-card'); e.target.addEventListener('click', s => { s.stopPropagation(); s.preventDefault(); }, { capture: true, once: true });
      if (card && card.dataset.id && card.dataset.id !== c.id) { linking = { from: c.id, exit: ex.id }; finishLink(card.dataset.id); } else if (!card) { edit(m => { m.wires = m.wires.filter(w => !(w.from === c.id && w.exit === ex.id)); }, 'Remove a wire'); } };
    window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up); }
  // the side panel: checks, and the selected card's settings (everything the board does by mouse can be done here by keyboard)
  function sidePanel(m) { const side = h('aside', { class: 'gm-side', 'aria-label': 'Card settings' });
    if (checks) side.append(h('div', { class: 'gm-checks', role: 'status' }, h('h3', null, 'Map check'), h('ul', null, checks.map(x => h('li', { class: 'gm-ck ' + x.kind }, x.card ? h('button', { type: 'button', class: 'gm-link', onclick: () => { sel = x.card; draw(); const el = root.querySelector('.gm-card[data-id="' + x.card + '"]'); if (el) el.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } }, x.text) : x.text))), h('button', { type: 'button', onclick: () => { checks = null; draw(); } }, 'Hide the check')));
    const c = m.cards.find(q => q.id === sel);
    if (!c) { side.append(h('p', { class: 'gm-hint' }, m.cards.length ? 'Press a card to change it. Drag a card to move it. Drag from a dot to another card to wire it, or press the dot and then the card.' : 'Start with Make from my levels, or add cards one by one.')); return side; }
    const set = (k, v) => edit(mm => { const x = mm.cards.find(q => q.id === c.id); if (x) x[k] = v; });
    const field = (label, el) => h('label', { class: 'gm-f' }, label, el);
    side.append(h('h3', null, KINDS[c.kind].label), h('p', { class: 'gm-hint' }, KINDS[c.kind].about),
      field('Name', h('input', { type: 'text', maxlength: 40, value: c.name, onchange: e => set('name', e.target.value.trim() || KINDS[c.kind].label) })));
    if (c.kind === 'level') side.append(field('Which level', h('select', { onchange: e => set('level', +e.target.value) }, Array.from({ length: Math.max(levelsN(), c.level + 1) }, (_, i) => h('option', { value: i, selected: i === c.level }, (i + 1) + '. ' + levelName(i))))));
    if (c.kind === 'menu') side.append(field('Menu type', h('select', { onchange: e => set('menu', e.target.value) }, Object.entries(MENU_TYPES).map(([k, v]) => h('option', { value: k, selected: k === c.menu }, v)))));
    if (c.kind === 'ending') side.append(field('Ending', h('select', { onchange: e => set('ending', e.target.value) }, Object.entries(ENDINGS).map(([k, v]) => h('option', { value: k, selected: k === c.ending }, v)))));
    if ('text' in c) side.append(field(c.kind === 'title' ? 'Game title on the screen' : 'Words on the screen', h('textarea', { rows: 3, maxlength: 400, value: c.text || '', onchange: e => set('text', e.target.value) })));
    if (c.kind === 'cutscene') side.append(field('Slides, one per line', h('textarea', { rows: 5, value: (c.slides || []).join('\n'), onchange: e => set('slides', e.target.value.split('\n').map(s => s.trim()).filter(Boolean)) })));
    if (c.buttons) side.append(h('div', { class: 'gm-f' }, 'Buttons', h('ul', { class: 'gm-btnlist' }, c.buttons.map(b => h('li', null, h('input', { type: 'text', maxlength: 24, value: b.label, 'aria-label': 'Button text', onchange: e => set('buttons', c.buttons.map(q => q.id === b.id ? { ...q, label: e.target.value.trim() || 'Button' } : q)) }),
        h('button', { type: 'button', class: 'gm-ico', 'aria-label': 'Remove button ' + b.label, onclick: () => edit(mm => { const x = mm.cards.find(q => q.id === c.id); if (x) x.buttons = x.buttons.filter(q => q.id !== b.id); mm.wires = mm.wires.filter(w => !(w.from === c.id && w.exit === 'btn:' + b.id)); }) }, '✕')))),
      c.buttons.length < 6 ? h('button', { type: 'button', onclick: () => set('buttons', c.buttons.concat({ id: uid(), label: 'Choice ' + (c.buttons.length + 1) })) }, '+ Button') : null));
    // exits by keyboard
    const ex = exitsOf(c); if (ex.length) side.append(h('div', { class: 'gm-f' }, 'Where each exit leads', ex.map(e => { const w = m.wires.find(x => x.from === c.id && x.exit === e.id);
      return h('label', { class: 'gm-exit-row' }, h('span', null, e.label), h('select', { onchange: ev => { const to = ev.target.value; edit(mm => { mm.wires = mm.wires.filter(x => !(x.from === c.id && x.exit === e.id)); if (to) mm.wires.push({ id: uid(), from: c.id, exit: e.id, to }); }, 'Connect a wire'); } },
        h('option', { value: '' }, e.id === 'resume' ? '(back to the level)' : e.id === 'back' ? '(back to where it opened)' : e.id === 'clear' && c.kind === 'level' ? '(next level in order)' : '(nowhere)'), m.cards.filter(q => q.id !== c.id).map(q => h('option', { value: q.id, selected: !!(w && w.to === q.id) }, q.name)))); })));
    side.append(h('div', { class: 'gm-side-btns' }, m.start === c.id ? h('span', { class: 'gm-start' }, '▶ Play starts here') : h('button', { type: 'button', onclick: () => edit(mm => { mm.start = c.id; }, 'Start here') }, 'Start here'),
      h('button', { type: 'button', onclick: () => edit(mm => { const src = mm.cards.find(q => q.id === c.id); if (src) mm.cards.push({ ...JSON.parse(JSON.stringify(src)), id: uid(), name: (src.name + ' copy').slice(0, 40), x: Math.min(BOARD_W - W, src.x + 30), y: Math.min(BOARD_H - HH, src.y + 30) }); }, 'Copy a card') }, 'Copy'),
      h('button', { type: 'button', class: 'danger', onclick: () => { edit(mm => { mm.cards = mm.cards.filter(q => q.id !== c.id); mm.wires = mm.wires.filter(w => w.from !== c.id && w.to !== c.id); if (mm.start === c.id) mm.start = mm.cards[0] ? mm.cards[0].id : null; }, 'Remove a card'); sel = null; draw(); ctx.toast('Card removed. Undo brings it back.'); } }, 'Remove')));
    return side; }

  /* ---------- Play follows the wires ---------- */
  const screen = h('div', { class: 'gm-screen', role: 'dialog', 'aria-modal': 'true', hidden: true });
  let run = null;   // { card, prev, back, pending }
  let pending = null;
  const rt = () => ctx.rt, RT = () => ctx.rt && ctx.rt.RT;
  const cardBy = id => map().cards.find(c => c.id === id);
  const active = () => !!(run && ctx.playing);
  function showScreen(c) { const vp = document.getElementById('viewport'); if (vp && screen.parentElement !== vp) vp.append(screen); ctx.paused = true; screen.hidden = false; screen.className = 'gm-screen k-' + c.kind + (c.kind === 'ending' ? ' e-' + c.ending : '');
    const m = map(), btn = (label, fn, primary) => h('button', { type: 'button', class: primary ? 'primary' : '', onclick: fn }, label); let body = [];
    if (c.kind === 'title') body = [h('h2', null, c.text || (ctx.project && ctx.project.name) || c.name), h('div', { class: 'gm-sbtns' }, (c.buttons || []).map((b, i) => btn(b.label, () => follow('btn:' + b.id), i === 0)))];
    else if (c.kind === 'ending') { const R = RT(); body = [h('h2', null, c.name), c.text ? h('p', null, c.text) : null, R ? h('p', { class: 'gm-score' }, 'Score ' + (R.score || 0)) : null, h('div', { class: 'gm-sbtns' }, (c.buttons || []).map((b, i) => btn(b.label, () => follow('btn:' + b.id, true), i === 0)), btn('Stop playing', () => ctx.stopPlay()))]; }
    else if (c.kind === 'cutscene') { const slides = c.slides && c.slides.length ? c.slides : ['…']; let i = 0; const p = h('p', { class: 'gm-slide', 'aria-live': 'polite' }, slides[0]), count = h('small', null, '1 / ' + slides.length);
      body = [h('h2', null, c.name), p, count, h('div', { class: 'gm-sbtns' }, btn('Continue ▸', () => { if (++i < slides.length) { p.textContent = slides[i]; count.textContent = (i + 1) + ' / ' + slides.length; } else follow('next'); }, true))]; }
    else if (c.kind === 'menu' && c.menu === 'select') body = [h('h2', null, c.name), h('div', { class: 'gm-sbtns grid' }, m.cards.filter(q => q.kind === 'level' || q.kind === 'world3d').map(q => btn(q.name, () => enter(q.id)))), h('div', { class: 'gm-sbtns' }, btn('Back', () => follow('back')))];
    else if (c.kind === 'menu' && c.menu === 'settings') { const mo = document.body.classList.contains('motion-off'); body = [h('h2', null, c.name), c.text ? h('p', null, c.text) : null, h('label', { class: 'gm-set' }, h('input', { type: 'checkbox', checked: mo, onchange: e => { document.body.classList.toggle('motion-off', e.target.checked); } }), 'Less motion'), h('div', { class: 'gm-sbtns' }, btn('Back', () => follow('back'), true))]; }
    else if (c.kind === 'menu') body = [h('h2', null, c.name), c.text ? h('p', null, c.text) : null, h('div', { class: 'gm-sbtns' }, btn('Resume', () => follow('resume'), true), (c.buttons || []).map(b => btn(b.label, () => follow('btn:' + b.id))))];
    screen.setAttribute('aria-label', c.name); screen.replaceChildren(h('div', { class: 'gm-screen-in' }, body)); setTimeout(() => { const f = screen.querySelector('button'); if (f) f.focus({ preventScroll: true }); }, 0); }
  function hideScreen() { screen.hidden = true; ctx.paused = false; }
  function enter(id, opts = {}) { const c = cardBy(id); if (!c || !run) return false; const prev = run.card; run.prev = prev; run.card = c.id; if (c.kind === 'menu' && !opts.back) run.back = prev;
    const R = RT();
    if (c.kind === 'level' || c.kind === 'world3d') { const want2d = c.kind === 'level'; if (!!ctx.settings.mode2d !== want2d) { pending = c.id; run = null; ctx.stopPlay(); ctx.setMode2d(want2d); setTimeout(() => ctx.startPlay(), 60); return true; }
      hideScreen(); run.lastLevel = c.id;
      if (R) { R.over = false; const ec = document.getElementById('endcard'); if (ec) ec.className = ''; }
      const from = prev && cardBy(prev), fresh = !from || from.kind === 'title' || from.kind === 'ending';   // from a title or an ending: a fresh start
      if (R && from && from.kind === 'ending') R.score = 0;
      if (want2d && rt() && rt().enterLevel) { if (!(R && R.g2 && R.g2.level === c.level && opts.first)) rt().enterLevel(c.level); if (R && R.g2 && (fresh || opts.first)) R.lives = R.g2.lives; rt().hud && rt().hud(); }
      else if (!want2d && R && opts.again) { ctx.restartPlay(); }
      return true; }
    showScreen(c); return true; }
  // an exit happened on the current card: follow its wire if there is one
  function follow(exit, fromEnding) { if (!run) return false; const c = cardBy(run.card); if (!c) return false; const w = map().wires.find(x => x.from === c.id && x.exit === exit);
    const restart3d = id => { pending = id; run = null; ctx.restartPlay(); return true; };   // a fresh 3D run: the world goes back to how it was built
    if (w) { const t = cardBy(w.to); if (t && t.kind === 'world3d' && fromEnding) return restart3d(t.id); return enter(w.to); }
    if (exit === 'resume' || exit === 'back') { const b = run.back && cardBy(run.back); if (b && (b.kind === 'level' || b.kind === 'world3d')) { run.card = b.id; hideScreen(); return true; } if (b) return enter(b.id, { back: true }); hideScreen(); return true; }
    if (fromEnding) { const st = map().start && cardBy(map().start); if (st) return st.kind === 'world3d' ? restart3d(st.id) : enter(st.id); }
    return false; }
  const onExit = exit => { if (!active()) return false; const c = cardBy(run.card); if (!c || (c.kind !== 'level' && c.kind !== 'world3d')) return false;
    if (follow(exit)) return true;
    if (exit === 'clear' && c.kind === 'level') { const nx = map().cards.find(q => q.kind === 'level' && q.level === c.level + 1); if (nx) return enter(nx.id); }
    return false; };
  bus.on('mode', m => { if (m === 'play' && open) toggle(false); if (m === 'play') { if (!hasMap()) { run = null; return; } const id = pending || map().start; pending = null; if (!id || !cardBy(id)) { run = null; return; } run = { card: null };
      // a level card first: play starts on that level; other cards show their screen over the paused world
      setTimeout(() => { if (run) enter(id, { first: true }); }, 0); }
    else { run = null; screen.hidden = true; if (screen.parentElement) screen.remove(); } });
  window.addEventListener('keydown', e => { if (!active() || e.ctrlKey || e.metaKey || e.altKey || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return; if ((e.key === 'p' || e.key === 'P') && screen.hidden) { const c = cardBy(run.card); if (c && (c.kind === 'level' || c.kind === 'world3d')) { const w = map().wires.find(x => x.from === c.id && x.exit === 'pause'); if (w) { e.preventDefault(); run.back = c.id; enter(w.to); } } } });
  const goto = name => { if (!active()) return false; const n = String(name).trim().toLowerCase(), c = map().cards.find(q => q.name.toLowerCase() === n) || map().cards.find(q => q.id === name); return c ? enter(c.id) : false; };

  /* ---------- where the board opens ---------- */
  function addButton() { if (document.getElementById('t-gmap')) return; const sc = document.getElementById('t-scene'); if (!sc) return; const b = h('button', { class: 'tool', id: 't-gmap', 'data-icon': 'map', type: 'button', title: 'Game Map: title screen, levels, menus, cutscenes and endings, wired together', onclick: e => toggle(null, e.currentTarget) }, h('span', null, 'Game Map'));
    sc.after(b); import('./chrome.js').then(m => m.iconize && m.iconize(b.parentElement)).catch(() => {}); }
  addButton(); setTimeout(addButton, 500);
  if (ctx.addCommand) ctx.addCommand({ id: 'g3:gamemap', label: 'Game Map: how the screens and levels connect', studio: 'world', run: () => { ctx.goStudio('world'); toggle(true); } });
  if (ctx.summaryParts) ctx.summaryParts.gamemap = () => { if (!hasMap()) return ''; const m = map(), by = new Map(m.cards.map(c => [c.id, c])); return 'GAME MAP (cards and wires): ' + m.cards.map(c => c.name + ' [' + c.kind + ']').join(', ') + ' | ' + m.wires.map(w => (by.get(w.from) || {}).name + ' --' + w.exit + '--> ' + (by.get(w.to) || {}).name).join('; '); };
  bus.on('studio', () => { if (open && (document.body.dataset.page || 'world') !== 'world') toggle(false); });

  ctx.gameMap = { open: () => toggle(true), close: () => toggle(false), toggle, isOpen: () => open, get data() { return map(); }, set: m => put(m), edit, makeCard, fromLevels, check: () => checkMap(map(), levelsN()), onExit, goto, follow, get current() { return run && run.card; }, active, exitsOf };
}
