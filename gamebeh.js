// Game behaviours: no-code game rules you drop on an object in the Animate tab (or add with blocks), in 2D and 3D.
//   follow  - moves toward the player when it notices them (how far it notices, how close it stops, whether it needs to see them)
//   shoot   - fires a shot on a timer or when a key is held; shots fly, hit walls, and hurt the other side
//   collect - the player picks it up: points, a sound, and it can come back after a while
//   health  - hit points, what hurts it, a short flash when hit, a bar over it or in the HUD, and what happens at zero
//   spawner - makes copies of a named object every few seconds, up to a limit
//   door    - opens (disappears) when the player touches its switch, or holds a key nearby
// Each behaviour is a plain entry in o.userData.beh like the movement ones, so it saves, undoes, copies and shares the same way.
// The runtime runs them through ctx.behExtra; ctx.gameBeh.playerHurt lets a player's Health soak up hazard hits first.
import * as THREE from 'three';

export const GAME_BEH = ['follow', 'shoot', 'collect', 'health', 'spawner', 'door'];
// [key, min, max, step, default] like the movement behaviours (ui.js BEH_PARAMS)
export const GAME_PARAMS = {
  follow: [['speed', .2, 8, .1, 2], ['range', 1, 30, .5, 8], ['keep', 0, 6, .1, 1]],
  shoot: [['every', .2, 5, .1, 1.2], ['speed', 2, 30, .5, 10], ['life', .3, 4, .1, 1.5], ['damage', 1, 5, 1, 1]],
  collect: [['points', 0, 50, 1, 1], ['respawn', 0, 30, 1, 0]],
  health: [['hp', 1, 20, 1, 3], ['flash', 0, 3, .1, 1]],
  spawner: [['every', .5, 20, .5, 3], ['max', 1, 20, 1, 5]],
  door: []
};
// choices and words: [key, label, kind ('check' | 'text' | [choices]), default]
export const GAME_OPTS = {
  follow: [['sight', 'Only when it can see the player', 'check', true]],
  shoot: [['fire', 'Fires', [['timer', 'on a timer'], ['key', 'while a key is held']], 'timer'], ['key', 'Key', 'text', 'f'], ['aim', 'Aims', [['player', 'at the player'], ['facing', 'the way it faces'], ['right', 'right'], ['left', 'left']], 'player']],
  collect: [['sound', 'Sound', [['coin', 'coin'], ['powerup', 'power-up'], ['blip', 'blip'], ['none', 'none']], 'coin']],
  health: [['hurtBy', 'Hurt by (hazard, shot, enemy or names)', 'text', 'hazard, shot'], ['bar', 'Health bar', [['over', 'over it'], ['hud', 'in the HUD'], ['none', 'none']], 'over'],
    ['atZero', 'At zero', [['auto', 'lose a life (player) or vanish'], ['respawn', 'back to its start'], ['lose', 'game over'], ['card', 'go to a Game Map card'], ['remove', 'vanish']], 'auto'], ['card', 'Card name', 'text', '']],
  spawner: [['what', 'Copies the object named', 'text', '']],
  door: [['switch', 'Opens when the player touches', 'text', 'Switch'], ['key', 'or holds this key nearby', 'text', 'e']]
};
export const GAME_LABELS = { follow: 'Follow player', shoot: 'Shoot', collect: 'Collect', health: 'Health', spawner: 'Spawner', door: 'Door / switch',
  speed: 'Speed', range: 'Notices within', keep: 'Stops this close', every: 'Every (secs)', life: 'Shot flies for (secs)', damage: 'Damage', points: 'Points', respawn: 'Comes back after (secs, 0 = never)', hp: 'Health', flash: 'Safe after a hit (secs)', max: 'At most' };
export const GAME_HELP = { follow: 'Chases the player once it notices them.', shoot: 'Fires shots that hurt the other side and stop at walls.', collect: 'The player picks it up for points.',
  health: 'Takes hits, flashes, and does something at zero.', spawner: 'Makes copies of another object.', door: 'Opens when its switch is touched.' };

export function defaultsOf(type) { const d = { type }; (GAME_PARAMS[type] || []).forEach(([k, , , , v]) => d[k] = v); (GAME_OPTS[type] || []).forEach(([k, , , v]) => d[k] = v); return d; }

export function initGameBehaviours(ctx) {
  const RTo = () => ctx.rt && ctx.rt.RT, api = () => ctx.rt && ctx.rt.api;
  const running = () => { const R = RTo(); return !!(R && R.running && ctx.playing); };
  const is2d = () => !!(ctx.settings && ctx.settings.mode2d);
  const player = () => { const R = RTo(); return R && R.player && R.player.visible ? R.player : null; };
  const isPlayer = o => o && o.userData.role === 'player';
  const box = new THREE.Box3(), box2 = new THREE.Box3(), v = new THREE.Vector3(), v2 = new THREE.Vector3(), ray = new THREE.Raycaster();
  const touch = (a, b) => a.visible && b.visible && box.setFromObject(a).intersectsBox(box2.setFromObject(b));
  const behOf = (o, t) => (o.userData._rt || []).find(b => b.type === t);
  const centre = (o, out) => box.setFromObject(o).getCenter(out);
  const words = s => String(s || '').toLowerCase().split(/[,;]+/).map(x => x.trim()).filter(Boolean);
  const matches = (o, list) => list.some(w => (w === 'hazard' && o.userData.role === 'hazard') || (w === 'enemy' && (o.userData._rt || []).some(b => /follow|shoot|walker|patrol/.test(b.type)) && !isPlayer(o)) || (w === 'player' && isPlayer(o)) || o.name.toLowerCase() === w);
  const hidden = o => { const R = RTo(); o.visible = false; if (R) { R.deleted && R.deleted.add(o); R.dirty = true; } };

  /* ---------- shots ---------- */
  const shots = [];
  const shotGeo = new THREE.SphereGeometry(.13, 10, 8), mats = { player: new THREE.MeshBasicMaterial({ color: 0x40e0ff }), other: new THREE.MeshBasicMaterial({ color: 0xff7a3d }) };
  function fire(o, b, dir) { const m = new THREE.Mesh(shotGeo, isPlayer(o) ? mats.player : mats.other); centre(o, m.position); if (is2d()) m.position.z = o.position.z + .1; ctx.scene.add(m);
    shots.push({ m, from: o, fromPlayer: isPlayer(o), vel: dir.clone().normalize().multiplyScalar(b.speed || 10), t: 0, life: b.life || 1.5, dmg: b.damage || 1 }); const A = api(); A && A.sound && A.sound('blip'); }
  function clearShots() { shots.forEach(s => ctx.scene.remove(s.m)); shots.length = 0; }
  function stepShots(dt) { const R = RTo(); if (!R) return; const p = player();
    for (let i = shots.length - 1; i >= 0; i--) { const s = shots[i]; s.t += dt; s.m.position.addScaledVector(s.vel, dt); let done = s.t > s.life;
      const sb = new THREE.Box3().setFromCenterAndSize(s.m.position, v.set(.26, .26, .26));
      if (!done) for (const c of R.colliders || []) { if (c !== s.from && c.visible && c.userData.role !== 'player' && box.setFromObject(c).intersectsBox(sb)) { done = true; break; } }
      if (!done && !s.fromPlayer && p && box.setFromObject(p).intersectsBox(sb)) { done = true; hurtPlayer(s.dmg, 'shot'); }
      if (!done && s.fromPlayer) for (const o of ctx.things()) { if (o === s.from || !o.visible || isPlayer(o)) continue; const hb = behOf(o, 'health'), hostile = hb || o.userData.role === 'hazard'; if (!hostile || !box.setFromObject(o).intersectsBox(sb)) continue;
        done = true; if (hb) { if (words(hb.hurtBy).includes('shot')) damage(o, hb, s.dmg); } else { hidden(o); const A = api(); A && A.addScore && A.addScore(2); A && A.effect && A.effect('boom', o.position); } break; }
      if (done) { ctx.scene.remove(s.m); shots.splice(i, 1); } } }

  /* ---------- health ---------- */
  function damage(o, b, n = 1) { const R = RTo(), st = b._st; if (!R) return false; if (st.hp == null) st.hp = b.hp || 3; if ((st.safeUntil || 0) > R.time) return true;
    st.hp = Math.max(0, st.hp - n); st.safeUntil = R.time + (b.flash ?? 1); st.flashOn = true; const A = api(); A && A.sound && A.sound('hit');
    if (st.hp <= 0) zero(o, b); return true; }
  function zero(o, b) { const R = RTo(), A = api(), st = b._st, what = b.atZero || 'auto';
    const refill = () => { st.hp = b.hp || 3; };
    if (what === 'card' && b.card && ctx.gameMap && ctx.gameMap.goto(b.card)) { refill(); return; }
    if (what === 'lose') { A && A.lose && A.lose((isPlayer(o) ? 'You' : o.name) + ' ran out of health.'); return; }
    if (what === 'respawn') { refill(); if (isPlayer(o)) { ctx.rt.respawn && ctx.rt.respawn(); } else if (st.home) o.position.copy(st.home); return; }
    if (what === 'remove' || (what === 'auto' && !isPlayer(o))) { A && A.effect && A.effect('boom', o.position); if (!isPlayer(o)) { hidden(o); A && A.addScore && A.addScore(1); } else A && A.lose && A.lose('You ran out of health.'); return; }
    refill(); A && A.loseLife && A.loseLife(); }   // 'auto' on the player: a life goes, health refills
  function hurtPlayer(n, why) { const p = player(); if (!p) return; const hb = behOf(p, 'health'); if (hb) { if (why === 'shot' && !words(hb.hurtBy).includes('shot')) return; damage(p, hb, n); return; }
    const R = RTo(); if (!R || (R.hurt && R.time - R.hurt < 1)) return; R.hurt = R.time; const A = api(); A && A.loseLife && A.loseLife(); }
  // the runtime asks before it takes a life for a hazard: true means the player's Health took the hit instead
  function playerHurt(src) { const p = player(); if (!p) return false; const hb = behOf(p, 'health'); if (!hb) return false; if (!matches(src, words(hb.hurtBy))) return true; damage(p, hb, 1); return true; }
  function flash(o, b) { const R = RTo(), st = b._st; if (!st.flashOn) return; const on = (st.safeUntil || 0) > R.time; const show = !on || Math.floor(R.time * 12) % 2 === 0;
    o.traverse(c => { if (c.isMesh) c.layers.set(show ? 0 : 31); }); if (!on) st.flashOn = false; }

  /* ---------- bars (over the object, or in the HUD) ---------- */
  let barLayer = null; const bars = new Map();
  function barFor(o) { if (!barLayer) { barLayer = document.createElement('div'); barLayer.className = 'gb-bars'; barLayer.setAttribute('aria-hidden', 'true'); }
    const vp = document.getElementById('viewport'); if (vp && barLayer.parentElement !== vp) vp.append(barLayer);
    let el = bars.get(o); if (!el) { el = document.createElement('div'); el.className = 'gb-bar'; el.innerHTML = '<i></i>'; barLayer.append(el); bars.set(o, el); } return el; }
  let hudBar = null;
  function drawBars() { const R = RTo(), vp = document.getElementById('viewport'); if (!R || !vp) return; const W = vp.clientWidth, H = vp.clientHeight, seen = new Set(); let hudShown = false;
    for (const o of ctx.things()) { const b = behOf(o, 'health'); if (!b || b.bar === 'none') continue; const st = b._st; const hp = st.hp ?? b.hp ?? 3, k = Math.max(0, Math.min(1, hp / (b.hp || 3)));
      if (b.bar === 'hud' || (isPlayer(o) && b.bar !== 'over')) { hudShown = true; const hud = document.getElementById('hud'); if (!hud) continue; if (!hudBar) { hudBar = document.createElement('div'); hudBar.className = 'gb-hudbar'; hudBar.setAttribute('role', 'meter'); hudBar.setAttribute('aria-valuemin', '0'); hudBar.innerHTML = '<span></span><b><i></i></b>'; }
        if (hudBar.parentElement !== hud) hud.append(hudBar); hudBar.firstChild.textContent = (isPlayer(o) ? 'Health' : o.name) + ' ' + hp; hudBar.querySelector('i').style.width = (k * 100) + '%'; hudBar.setAttribute('aria-label', (isPlayer(o) ? 'Health' : o.name)); hudBar.setAttribute('aria-valuenow', String(hp)); hudBar.setAttribute('aria-valuemax', String(b.hp || 3)); continue; }
      if (!o.visible) continue; box.setFromObject(o); v.set((box.min.x + box.max.x) / 2, box.max.y + .25, (box.min.z + box.max.z) / 2).project(ctx.camera); if (v.z > 1) continue;
      const el = barFor(o); seen.add(o); el.style.transform = `translate(${((v.x + 1) / 2 * W).toFixed(1)}px,${((1 - v.y) / 2 * H).toFixed(1)}px)`; el.firstChild.style.width = (k * 100) + '%'; el.classList.toggle('low', k <= .34); }
    bars.forEach((el, o) => { if (!seen.has(o)) { el.remove(); bars.delete(o); } }); if (hudBar && !hudShown) hudBar.remove(); }
  function clearBars() { bars.forEach(el => el.remove()); bars.clear(); if (hudBar) hudBar.remove(); if (barLayer) barLayer.remove(); }

  /* ---------- the behaviours ---------- */
  const keyHeld = k => { const R = RTo(); return !!(R && R.keys && R.keys.has(String(k || '').toLowerCase())); };
  const X = {
    follow: (o, st, t, dt, b) => { if (!running()) return; const p = player(); if (!p || p === o) return; centre(o, v); centre(p, v2); const d = is2d() ? Math.abs(v2.x - v.x) : Math.hypot(v2.x - v.x, v2.z - v.z);
      if (d > (b.range ?? 8) || d <= (b.keep ?? 1)) return;
      if (b.sight !== false) { const R = RTo(); const dir = v2.clone().sub(v), len = dir.length(); ray.set(v, dir.normalize()); ray.far = len; const hit = ray.intersectObjects((R.colliders || []).filter(c => c !== o && c !== p && c.visible), true)[0]; if (hit && hit.distance < len - .3) return; }
      const step = Math.min((b.speed ?? 2) * dt, d - (b.keep ?? 1));
      if (is2d()) { const s = Math.sign(v2.x - v.x); o.position.x += s * step; o.scale.x = Math.abs(o.scale.x) * (s > 0 ? -1 : 1) * (o.userData.flipFollow ? -1 : 1); }
      else { const dx = v2.x - v.x, dz = v2.z - v.z, n = Math.hypot(dx, dz) || 1; o.position.x += dx / n * step; o.position.z += dz / n * step; o.rotation.y = Math.atan2(dx, dz); }
      const R = RTo(); if (R) R.dirty = true; },
    shoot: (o, st, t, dt, b) => { if (!running()) return; const R = RTo(); if ((st.next || 0) > R.time) return; if (b.fire === 'key' ? !keyHeld(b.key || 'f') : false) return;
      let dir; const p = player();
      if (isPlayer(o) && is2d()) { if (keyHeld('arrowleft') || keyHeld('a')) st.face = -1; else if (keyHeld('arrowright') || keyHeld('d')) st.face = 1; }
      if (b.aim === 'player' && p && p !== o) { centre(o, v); centre(p, v2); dir = v2.sub(v); if (is2d()) dir.z = 0; if (dir.length() > 25) return; }
      else if (b.aim === 'left') dir = new THREE.Vector3(-1, 0, 0); else if (b.aim === 'right') dir = new THREE.Vector3(1, 0, 0);
      else dir = is2d() ? new THREE.Vector3(st.face || (o.scale.x < 0 ? 1 : -1) * (isPlayer(o) ? -1 : 1), 0, 0) : new THREE.Vector3(Math.sin(o.rotation.y), 0, Math.cos(o.rotation.y));
      if (dir.lengthSq() < 1e-6) return; st.next = R.time + (b.every ?? 1.2); fire(o, b, dir); },
    collect: (o, st, t, dt, b) => { if (!running()) return; const R = RTo();
      if (st.back && R.time >= st.back) { st.back = 0; o.visible = true; R.deleted && R.deleted.delete(o); R.dirty = true; }
      const p = player(); if (!p || !o.visible || !touch(o, p)) return; const A = api(); o.visible = false; R.dirty = true;
      if (b.points) A.addScore(b.points); if (b.sound !== 'none') A.sound(b.sound || 'coin'); A.effect && A.effect('sparkle', o.position); st.back = b.respawn > 0 ? R.time + b.respawn : 0; },
    health: (o, st, t, dt, b) => { if (!running()) return; if (st.hp == null) { st.hp = b.hp || 3; st.home = o.position.clone(); } flash(o, b);
      if (!o.visible) return; const list = words(b.hurtBy).filter(w => w !== 'shot' && w !== 'hazard' || !isPlayer(o)); if (!list.length) return;
      for (const s of ctx.things()) { if (s === o || !s.visible || !matches(s, list) || !touch(o, s)) continue; if (isPlayer(o)) { if (s.userData.role !== 'hazard') damage(o, b, 1); } else damage(o, b, 1); break; } },
    spawner: (o, st, t, dt, b) => { if (!running() || !b.what) return; const R = RTo(); st.made ||= []; st.made = st.made.filter(x => x.visible);
      if ((st.next ?? (st.next = R.time + (b.every ?? 3))) > R.time || st.made.length >= (b.max ?? 5)) return; st.next = R.time + (b.every ?? 3);
      const A = api(), src = A.obj ? A.obj(b.what) : null; if (!src || !src.o) return; const c = src.clone(b.what + ' copy', o.position.x, o.position.y, o.position.z); if (c && c.o) { c.o.visible = true; st.made.push(c.o); } },
    door: (o, st, t, dt, b) => { if (!running() || !o.visible) return; const p = player(); if (!p) return; const R = RTo();
      const sw = b.switch ? ctx.things().find(s => s.name === b.switch && s.visible) : null; centre(o, v); centre(p, v2);
      if ((sw && touch(sw, p)) || (b.key && v.distanceTo(v2) < 2.2 && keyHeld(b.key))) { hidden(o); const A = api(); A.sound('powerup'); A.effect && A.effect('sparkle', o.position); } }
  };
  ctx.behExtra = Object.assign(ctx.behExtra || {}, X);

  // the runtime's own update calls behaviours per object; shots and bars run once a frame from here
  let last = 0;
  (function loop() { requestAnimationFrame(loop); const now = performance.now(), dt = Math.min(.1, (now - last) / 1000 || 0); last = now; if (running() && !ctx.paused) { stepShots(dt); drawBars(); } })();
  ctx.bus.on('mode', m => { if (m !== 'play') { clearShots(); clearBars(); ctx.things().forEach(o => o.traverse(c => { if (c.isMesh && c.layers.mask !== 1) c.layers.set(0); })); } });

  // the Animate tab lists these with friendly names and their choices (ui.js reads these)
  if (ctx.BEH_PARAMS) Object.assign(ctx.BEH_PARAMS, GAME_PARAMS);
  ctx.BEH_OPTS = Object.assign(ctx.BEH_OPTS || {}, GAME_OPTS); ctx.BEH_LABELS = Object.assign(ctx.BEH_LABELS || {}, GAME_LABELS); ctx.GAME_BEH = GAME_BEH; ctx.GAME_HELP = GAME_HELP; ctx.behDefaults = defaultsOf;

  // script API (and blocks): give an object a game behaviour while playing, hurt it, read its health
  const A = api(); if (A) Object.assign(A, {
    addBehaviour: (t, type, params = {}) => { const o = t && t.o; if (!o || !X[type]) return; const R = RTo(); o.userData._rt ||= []; o.userData._rt = o.userData._rt.filter(b => b.type !== type); o.userData._rt.push({ ...defaultsOf(type), ...params, _st: {}, _t0: R ? R.time : 0 }); },
    hurt: (t, n = 1) => { const o = t && t.o; if (!o) return; if (isPlayer(o) && !behOf(o, 'health')) { hurtPlayer(+n || 1); return; } const b = behOf(o, 'health'); if (b) damage(o, b, +n || 1); },
    heal: (t, n = 1) => { const o = t && t.o, b = o && behOf(o, 'health'); if (b) b._st.hp = Math.min(b.hp || 3, (b._st.hp ?? b.hp ?? 3) + (+n || 1)); },
    getHealth: t => { const o = t && t.o, b = o && behOf(o, 'health'); return b ? (b._st.hp ?? b.hp ?? 3) : 0; }
  });
  ctx.gameBeh = { playerHurt, hurtPlayer, damage, shots: () => shots.length, list: GAME_BEH, defaults: defaultsOf };
}
