// Nexus Studio — playtest bot for 2D levels. It does not play the game on screen; it works the level out on paper with
// the same numbers the game uses (run 5 tiles a second, 8 with Shift; jump speed 12; gravity 22; a body 0.6 wide and
// 1.6 tall; ledges you can jump up through) and reports:
//   reachability      can the goal be reached? which coins, keys, hearts and checkpoints can never be touched?
//   impossible jumps  the nearest place you CAN stand, and how wide / high the jump to the next ledge would have to be
//   soft-locks        places you can get into but never out of (no way on to the goal, and no way to lose a life)
//   keys and doors    more locked doors than reachable keys
// ctx.playtest.run(levelIndex?) -> report      ctx.playtest.check(grid) -> report for { rows: [...] } (pure, for tests)
// ctx.playtest.open() -> the report as a dialog with "Show me" for each problem
import { h } from './ui.js';
import { touchTargets } from './commands.js';

const G = 22, JUMP = 12, RUN = 5, SPRINT = 8, HALF = .3, TALL = 1.6, DT = 1 / 40;
const BLOCK = new Set(['#', 'B', 'D', '?']), LEDGE = '-', HAZ = '^', PICK = { o: 'coin', H: 'extra life', K: 'key', C: 'checkpoint', G: 'goal' };
export const JUMP_HEIGHT = JUMP * JUMP / (2 * G), JUMP_REACH = RUN * 2 * JUMP / G, SPRINT_REACH = SPRINT * 2 * JUMP / G;

export function checkLevel(grid, opt = {}) {
  const rows = (grid && grid.rows ? grid.rows : []).map(String), Hh = rows.length, W = Math.max(0, ...rows.map(r => r.length));
  const at0 = (x, y) => (x < 0 || x >= W || y < 0 || y >= Hh ? (y < 0 ? '.' : (x < 0 || x >= W ? '#' : '.')) : (rows[Hh - 1 - y][x] || '.'));   // y up; the sides are walls, below is a pit
  const issues = [], pickAll = []; let start = null;
  for (let y = 0; y < Hh; y++) for (let x = 0; x < W; x++) { const c = at0(x, y); if (c === 'P' && !start) start = [x, y]; if (PICK[c]) pickAll.push({ x, y, c }); }
  const count = c => pickAll.filter(p => p.c === c).length, doors = rows.join('').split('D').length - 1, questions = rows.join('').split('?').length - 1;
  if (!W || !Hh) return { ok: false, issues: [{ kind: 'empty', sev: 'stop', text: 'This level is empty. Paint some ground, a player start and a goal flag.' }], stats: {} };
  if (!start) issues.push({ kind: 'no-start', sev: 'stop', text: 'There is no player start. Paint one where the player should begin.' });
  if (!count('G')) issues.push({ kind: 'no-goal', sev: 'stop', text: 'There is no goal flag, so the level can never be finished.' });
  if (!start) return { ok: false, issues, stats: { w: W, h: Hh } };

  function explore(open, speed) {                            // open: set of tile letters treated as not there (opened doors, answered question blocks)
    const at = (x, y) => { const c = at0(x, y); return open.has(c) ? '.' : c; }, blockAt = (x, y) => BLOCK.has(at(x, y)), floorAt = (x, y) => { const c = at(x, y); return BLOCK.has(c) || c === LEDGE; };
    const boxBlocked = (x, y) => { const x0 = Math.floor(x - HALF), x1 = Math.floor(x + HALF), y0 = Math.floor(y + .4), y1 = Math.floor(y + TALL - 1e-6); for (let cx = x0; cx <= x1; cx++) for (let cy = y0; cy <= y1; cy++) if (blockAt(cx, cy)) return true; return false; };
    const canStand = (cx, cy) => cy >= 1 && floorAt(cx, cy - 1) && !blockAt(cx, cy) && !blockAt(cx, cy + 1);
    const key = (x, y) => x + ',' + y, nodes = new Map(), touched = new Set(), order = [];
    const touch = (x, y, into) => { const x0 = Math.floor(x - HALF), x1 = Math.floor(x + HALF), y0 = Math.floor(y + .05), y1 = Math.floor(y + TALL - .2); let dead = false; for (let cx = x0; cx <= x1; cx++) for (let cy = y0; cy <= y1; cy++) { const c = at(cx, cy); if (c === HAZ && cy === y0 && Math.abs(cx + .5 - x) < .7) dead = true; else if (PICK[c]) into.add(key(cx, cy)); } return dead; };
    // one flight: returns { land: [cx, cy] | null, dead, picks }
    function fly(x, y, vx, vy) { const picks = new Set(); let t = 0;
      while (t < 3.2) { t += DT; const nx = Math.max(.4, Math.min(W - .4, x + vx * DT)); if (!boxBlocked(nx, y)) x = nx; vy -= G * DT; const py = y; y += vy * DT;
        if (touch(x, y, picks)) return { land: null, dead: true, picks };
        if (vy <= 0) { const cx = Math.floor(x); let top = -1; for (let cy = Math.min(Hh, Math.floor(py + .6)); cy >= Math.floor(y - .1) - 1 && cy >= 0; cy--) if (floorAt(cx, cy) && cy + 1 <= py + .6 + 1e-6) { top = cy + 1; break; }
          if (top >= 0 && top >= y - .06) { if (touch(x, top, picks)) return { land: null, dead: true, picks }; return { land: [cx, top], dead: false, picks }; } }
        if (y < -6) return { land: null, dead: true, picks }; }
      return { land: null, dead: false, picks }; }
    const add = (cx, cy) => { const k = key(cx, cy); if (!nodes.has(k)) { nodes.set(k, { x: cx, y: cy, out: new Set(), dead: false, goal: false }); order.push(k); } return nodes.get(k); };
    // where does the player first stand?
    let s0 = canStand(start[0], start[1]) ? start : null; if (!s0) { const r = fly(start[0] + .5, start[1], 0, 0); if (r.land) s0 = r.land; r.picks.forEach(p => touched.add(p)); if (!s0) return { nodes, touched, startDead: true, at }; }
    add(s0[0], s0[1]); const speeds = [speed * .3, speed * .6, speed];
    for (let i = 0; i < order.length && order.length < 6000; i++) { const n = nodes.get(order[i]), picks = new Set(); if (touch(n.x + .5, n.y, picks)) { n.dead = true; }
      const use = r => { r.picks.forEach(p => picks.add(p)); if (r.dead) n.dead = true; else if (r.land && canStand(r.land[0], r.land[1])) { const m = add(r.land[0], r.land[1]); if (m !== n) n.out.add(key(m.x, m.y)); }  };
      for (const dir of [-1, 1]) { const nx = n.x + dir;
        if (canStand(nx, n.y) && !boxBlocked(nx + .5, n.y)) { const m = add(nx, n.y); n.out.add(key(m.x, m.y)); }                         // walk
        else if (!boxBlocked(nx + .5, n.y) && !floorAt(nx, n.y - 1)) for (const v of speeds) use(fly(n.x + .5 + dir * .52, n.y, dir * v, 0));   // walk off the edge
        for (const v of speeds) for (const off of [.5, .5 + dir * .45]) use(fly(n.x + off, n.y, dir * v, JUMP)); }                               // jump
      use(fly(n.x + .5, n.y, 0, JUMP));                                                                                                   // jump straight up (through a ledge)
      picks.forEach(p => { touched.add(p); const [px, py] = p.split(',').map(Number); if (at(px, py) === 'G') n.goal = true; }); }
    return { nodes, touched, canStand, at, s0 };
  }
  const openQ = new Set(questions ? ['?'] : []);
  let pass = explore(openQ, RUN); const keysReach = () => pickAll.filter(p => p.c === 'K' && pass.touched.has(p.x + ',' + p.y)).length; let keys = keysReach(), opened = false;
  if (doors && keys > 0) { const p2 = explore(new Set([...openQ, 'D']), RUN); pass = p2; opened = true; keys = pickAll.filter(p => p.c === 'K' && p2.touched.has(p.x + ',' + p.y)).length; }
  if (pass.startDead) { issues.push({ kind: 'start', sev: 'stop', text: 'The player falls out of the level straight away. Put ground under the player start.', x: start[0], y: start[1] }); return { ok: false, issues, stats: { w: W, h: Hh } }; }
  const reach = p => pass.touched.has(p.x + ',' + p.y), goalOk = pickAll.some(p => p.c === 'G' && reach(p));
  let sprintOnly = false;
  // the nearest place you can stand to something you cannot reach
  const nearest = (x, y) => { let best = null; for (const n of pass.nodes.values()) { const d = Math.abs(n.x - x) + Math.abs(n.y - y) * 1.5; if (!best || d < best.d) best = { d, n }; } return best ? best.n : null; };
  const why = (x, y) => { const n = nearest(x, y); if (!n) return ''; const dir = Math.sign(x - n.x), hasFloor = cx => { for (let dy = -5; dy <= 3; dy++) { const c = pass.at(cx, n.y - 1 + dy); if (BLOCK.has(c) || c === LEDGE) return true; } return false; }; let gap = 0; if (dir) for (let cx = n.x + dir; cx !== x + dir && !hasFloor(cx); cx += dir) gap++; const up = y - n.y; if (up > Math.floor(JUMP_HEIGHT)) return ' It is ' + up + ' tiles above the nearest place to stand; a jump reaches about ' + Math.floor(JUMP_HEIGHT) + '.'; if (gap > Math.floor(JUMP_REACH)) return ' The gap is ' + gap + ' tiles wide; a running jump crosses about ' + Math.floor(JUMP_REACH) + '.'; return ' Something is in the way between it and column ' + (n.x + 1) + '.'; };
  if (count('G') && !goalOk) { const sp = explore(new Set([...openQ, ...(opened ? ['D'] : [])]), SPRINT); const g = pickAll.find(p => p.c === 'G');
    if (pickAll.some(p => p.c === 'G' && sp.touched.has(p.x + ',' + p.y))) { sprintOnly = true; issues.push({ kind: 'sprint', sev: 'warn', text: 'The goal can only be reached with a sprint jump (holding Shift). Many players will not find that: make a gap one or two tiles narrower.', x: g.x, y: g.y }); }
    else if (doors && !opened) issues.push({ kind: 'door', sev: 'stop', text: 'The goal is behind a locked door and no key can be reached.', x: g.x, y: g.y });
    else issues.push({ kind: 'goal', sev: 'stop', text: 'The goal flag cannot be reached.' + why(g.x, g.y), x: g.x, y: g.y }); }
  if (doors > keys && opened) issues.push({ kind: 'keys', sev: 'warn', text: 'There ' + (doors === 1 ? 'is 1 locked door' : 'are ' + doors + ' locked doors') + ' but only ' + keys + (keys === 1 ? ' key' : ' keys') + ' can be reached. Every door needs its own key.' });
  if (doors && !count('K')) issues.push({ kind: 'keys', sev: goalOk ? 'warn' : 'stop', text: 'There ' + (doors === 1 ? 'is a locked door' : 'are locked doors') + ' but no key in this level.' });
  for (const [c, name] of Object.entries(PICK)) { if (c === 'G') continue; const miss = pickAll.filter(p => p.c === c && !reach(p)); if (!miss.length) continue; const m = miss[0];
    issues.push({ kind: 'unreachable', sev: c === 'K' ? 'warn' : 'note', text: (miss.length === 1 ? 'One ' + name : miss.length + ' ' + name + 's') + ' cannot be reached (the first is at column ' + (m.x + 1) + ').' + why(m.x, m.y), x: m.x, y: m.y, count: miss.length }); }
  // soft-locks: standing places with no way on to a goal and no way to lose a life
  const ks = [...pass.nodes.keys()], rev = new Map(ks.map(k => [k, []])); pass.nodes.forEach((n, k) => n.out.forEach(o => { if (rev.has(o)) rev.get(o).push(k); }));
  const fine = new Set(), q = []; pass.nodes.forEach((n, k) => { if (n.goal || n.dead) { fine.add(k); q.push(k); } }); while (q.length) { const k = q.pop(); for (const p of rev.get(k)) if (!fine.has(p)) { fine.add(p); q.push(p); } }
  const stuck = ks.filter(k => !fine.has(k)).map(k => pass.nodes.get(k));
  if (stuck.length && (goalOk || sprintOnly)) { const seen = new Set(), groups = []; for (const n of stuck) { const k = n.x + ',' + n.y; if (seen.has(k)) continue; const grp = [], st = [n]; seen.add(k); while (st.length) { const a = st.pop(); grp.push(a); for (const b of stuck) { const kb = b.x + ',' + b.y; if (!seen.has(kb) && Math.abs(a.x - b.x) <= 1 && Math.abs(a.y - b.y) <= 1) { seen.add(kb); st.push(b); } } } groups.push(grp); }
    groups.sort((a, b) => b.length - a.length).slice(0, 3).forEach(grp => { const lo = grp.reduce((a, b) => (b.y < a.y ? b : a)); issues.push({ kind: 'softlock', sev: opt.time ? 'warn' : 'stop', text: 'A player can get stuck around column ' + (lo.x + 1) + ', row ' + lo.y + ': there is no way on to the goal and nothing to lose a life on' + (opt.time ? ', so they must wait for the timer.' : '. Add a step out, or spikes, so the level can go on.'), x: lo.x, y: lo.y, count: grp.length }); }); }
  if (questions) issues.push({ kind: 'questions', sev: 'note', text: questions + (questions === 1 ? ' question block is' : ' question blocks are') + ' treated as answered. Check the game has a question deck.' });
  const ok = !issues.some(i => i.sev === 'stop');
  return { ok, goal: goalOk, sprintOnly, issues, stats: { w: W, h: Hh, standing: pass.nodes.size, coins: count('o'), coinsReached: pickAll.filter(p => p.c === 'o' && reach(p)).length, keys: count('K'), keysReached: keys, doors, questions, jumpHeight: +JUMP_HEIGHT.toFixed(2), jumpReach: +JUMP_REACH.toFixed(2) },
    map: rows.map((r, ri) => r.split('').map((c, x) => (c === '.' && pass.nodes.has(x + ',' + (Hh - 1 - ri)) ? ',' : c)).join('')) };
}

export function initPlaytest(ctx) {
  const g2 = () => ctx.game2d;
  function run(n) { const G2 = g2(); if (!G2 || !G2.levels || !G2.levels.length) return { ok: false, issues: [{ kind: 'empty', sev: 'stop', text: 'There is no 2D level yet. Switch to the 2D game editor and paint one, or add a ready-made level.' }], stats: {} };
    const i = n == null ? G2.cur() : n, grid = G2.toGrid(i), L = G2.levels[i] || {}; const r = checkLevel(grid, { time: L.time || 0 }); r.level = i; r.name = L.name || grid.name; return r; }
  const SEV = { stop: 'Must fix', warn: 'Worth fixing', note: 'Note' };
  function showAt(rep, it) { const G2 = g2(), L = G2.levels[rep.level]; if (!L || it.x == null) return; ctx.closeModal(); ctx.goStudio('world'); if (ctx.setMode2d && !ctx.settings.mode2d) ctx.setMode2d(true); if (G2.cur() !== rep.level) G2.goLevel(rep.level); const wx = it.x - L.w / 2 + .5, wy = it.y + .5; ctx.controls.target.set(wx, wy, 0); ctx.camera.position.set(wx, wy + 1, 16); ctx.toast('Here: column ' + (it.x + 1) + ', row ' + (it.y + 1) + '.'); }
  if (!document.getElementById('nx-playtest-style')) document.head.append(h('style', { id: 'nx-playtest-style' }, `
:where(.pt){display:grid;gap:12px;min-width:0}
:where(.pt-list){display:grid;gap:8px;margin:0;padding:0;list-style:none}
:where(.pt-list li){display:grid;grid-template-columns:auto 1fr auto;gap:10px;align-items:start;border:1px solid var(--line,#3334);border-radius:8px;padding:8px 10px}
:where(.pt-sev){font-size:11px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;white-space:nowrap;padding-top:2px}
:where(.pt-sev[data-s=stop]){color:#ff6b6b}:where(.pt-sev[data-s=warn]){color:#ffb020}:where(.pt-sev[data-s=note]){opacity:.7}
:where(.pt-list button,.pt-row button,.pt-row select){min-height:44px}
:where(.pt-row){display:flex;gap:8px;flex-wrap:wrap;align-items:center}
:where(.pt-map){font:11px/1.15 ui-monospace,Menlo,monospace;overflow:auto;max-height:180px;margin:0;padding:8px;border-radius:8px;border:1px solid var(--line,#3334);white-space:pre}
@media (max-width:520px){:where(.pt-list li){grid-template-columns:1fr}}
`));
  function open(n) { const G2 = g2(); let rep = run(n);
    const body = h('div', { class: 'pt' }), draw = () => { const s = rep.stats || {}, lv = G2 && G2.levels ? G2.levels : [];
      body.replaceChildren(h('h3', null, 'Playtest bot'), lv.length > 1 ? h('div', { class: 'pt-row' }, h('select', { 'aria-label': 'Level', onchange: e => { rep = run(+e.target.value); draw(); } }, lv.map((l, i) => h('option', { value: i, selected: i === rep.level }, (i + 1) + '. ' + l.name)))) : null,
        h('p', { role: 'status' }, !rep.issues.length ? 'No problems found. The goal can be reached and nothing is out of reach.' : rep.ok ? 'The level can be finished. ' + rep.issues.length + (rep.issues.length === 1 ? ' thing' : ' things') + ' to look at.' : 'This level cannot be finished yet.'),
        rep.issues.length ? h('ul', { class: 'pt-list' }, rep.issues.map(it => h('li', null, h('span', { class: 'pt-sev', 'data-s': it.sev }, SEV[it.sev] || 'Note'), h('span', null, it.text), it.x != null && rep.level != null ? h('button', { onclick: () => showAt(rep, it) }, 'Show me') : h('span')))) : null,
        s.w ? h('p', { class: 'hint' }, 'Checked ' + s.w + ' by ' + s.h + ' tiles. Coins in reach: ' + s.coinsReached + ' of ' + s.coins + '. A jump goes about ' + Math.floor(s.jumpHeight) + ' tiles up and ' + Math.floor(s.jumpReach) + ' across. The bot does not test moving enemies or your own blocks.') : null,
        rep.map ? h('details', null, h('summary', null, 'Map: a comma marks every place the player can stand'), h('pre', { class: 'pt-map', 'aria-label': 'Level map' }, rep.map.join('\n'))) : null,
        h('div', { class: 'btns' }, h('button', { onclick: () => { rep = run(rep.level); draw(); ctx.toast('Checked again.'); } }, 'Check again'), h('button', { class: 'primary', onclick: ctx.closeModal }, 'Done'))); };
    draw(); touchTargets(body); ctx.modal(body, { label: 'Playtest bot' }); return rep; }
  ctx.playtest = { run, check: checkLevel, open, limits: { jumpHeight: JUMP_HEIGHT, jumpReach: JUMP_REACH, sprintReach: SPRINT_REACH } };
  if (ctx.addCommand) ctx.addCommand({ id: 'playtest:run', label: 'Playtest bot: check this 2D level', studio: 'world', run: () => open() });
  if (ctx.plus && ctx.plus.addStudioButton) ctx.plus.addStudioButton({ id: 'playtest', label: 'Playtest bot', title: 'Check this 2D level: can it be finished, is anything out of reach, can a player get stuck?', show: here => here === 'world' && !!ctx.settings.mode2d, onclick: () => open() });
  if (ctx.summaryParts) ctx.summaryParts.playtest = () => { const G2 = g2(); if (!G2 || !G2.levels || !G2.levels.length || !ctx.settings.mode2d) return ''; try { const r = run(); return 'PLAYTEST BOT (level ' + (r.level + 1) + '): ' + (r.issues.length ? r.issues.map(i => i.text).join(' ') : 'no problems found.'); } catch (e) { return ''; } };
}
