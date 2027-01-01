// Play-mode engine: scripting API, behaviours, player controller, game rules, story engine, HUD, sound.
import * as THREE from 'three';
import { createSystem, PRESETS } from './particles.js';

const $ = id => document.getElementById(id);
const RAD = Math.PI / 180;
const ease = t => t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;

export function createRuntime(ctx) {
  const RT = {
    running: false, runId: 0, time: 0, handlers: {}, timers: [], waiters: [], tweens: [], touchState: new Map(), keys: new Set(),
    score: 0, collected: 0, totalCollect: 0, timerOn: false, timerT: 0, over: false, bubbles: [], snaps: new Map(), spawned: [], deleted: new Set(),
    player: null, vy: 0, onGround: false, speed: 5, camMode: 'third', camYaw: 0, camPitch: .35, camDist: 5, dialogOpen: false, start: null, startPos: new THREE.Vector3(),
    colliders: [], groundMeshes: [], dirty: true, story: null,
  };
  const ray = new THREE.Raycaster(); const tmpBox = new THREE.Box3(); const v3 = new THREE.Vector3(); const down = new THREE.Vector3(0, -1, 0);
  const log = (kind, ...a) => ctx.log(kind, a.map(x => typeof x === 'object' ? JSON.stringify(x) : String(x)).join(' '));
  const nameMatch = (o, n) => n === 'anything' || (n === 'Player' ? o.userData.role === 'player' : o.name === n);

  /* ---------- sound ---------- */
  let ac = null;
  const audio = () => (ac ||= new (window.AudioContext || window.webkitAudioContext)());
  function tone(f, dur, type = 'sine', slide = 0, vol = .15, delay = 0) {
    try {
      const a = audio(), o = a.createOscillator(), g = a.createGain(), t = a.currentTime + delay;
      o.type = type; o.frequency.setValueAtTime(f, t); if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, slide), t + dur);
      g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0001, t + dur); o.connect(g).connect(a.destination); o.start(t); o.stop(t + dur + .02);
    } catch (e) { /* audio not available */ }
  }
  const SND = {
    coin: () => { tone(988, .09, 'square'); tone(1319, .22, 'square', 0, .15, .09); }, win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, .25, 'triangle', 0, .18, i * .13)),
    hit: () => tone(220, .3, 'sawtooth', 60, .2), click: () => tone(660, .05, 'square', 0, .1), whoosh: () => tone(200, .4, 'sine', 1200, .12),
    alarm: () => [0, 1, 2, 3].forEach(i => tone(i % 2 ? 600 : 900, .15, 'square', 0, .12, i * .16)), blip: () => tone(880, .08, 'sine'),
    powerup: () => tone(300, .5, 'square', 1400, .12),
  };

  /* ---------- HUD ---------- */
  function hud() {
    $('hud-score').textContent = '★ ' + RT.score;
    $('hud-items').textContent = RT.totalCollect ? `◆ ${RT.collected}/${RT.totalCollect}` : '';
    $('hud-items').style.display = RT.totalCollect ? '' : 'none';
    $('hud-timer').style.display = RT.timerOn ? '' : 'none';
    $('hud-timer').textContent = '⏱ ' + RT.timerT.toFixed(1) + 's';
    const g = RT.g2, chip = (id, on, text) => { let el = $(id); if (!el) { if (!on) return; el = document.createElement('span'); el.id = id; el.className = 'chip'; $('hud').appendChild(el); } el.style.display = on ? '' : 'none'; if (on) el.textContent = text; };
    chip('hud-lives', !!g, g ? 'Lives ' + Math.max(0, RT.lives) : ''); chip('hud-level', !!(g && g.count > 1), g ? 'Level ' + (g.level + 1) + ' of ' + g.count : ''); chip('hud-keys', !!(g && RT.keysHeld), 'Keys ' + RT.keysHeld); chip('hud-acc', !!(RT.quiz && RT.quiz.asked), RT.quiz ? 'Answers ' + RT.quiz.right + ' of ' + RT.quiz.asked : '');
    if (g && g.time > 0) { $('hud-timer').style.display = ''; $('hud-timer').textContent = 'Time ' + Math.max(0, Math.ceil(g.time - RT.levelT)); }
  }
  /* ---------- question decks: answer to act (decks.js keeps the decks and each player's difficulty) ---------- */
  const QZ = () => (RT.quiz || (RT.quiz = { asked: 0, right: 0, streak: 0, level: 1, busy: false }));
  async function askDeck(name) {
    const D = ctx.decks, q = QZ(); if (!D || RT.over || q.busy) return false;
    const it = D.next(name); if (!it) { banner('No questions yet. Add some in Question decks.', 2.2); return false; }
    q.busy = true; const run = RT.runId, t0 = RT.time; let pick = -1;
    try { pick = await showDialog(it.deck, it.q, it.options.map((t, i) => ({ label: t, value: i }))); } finally { q.busy = false; closeDialog(); }
    if (!RT.running || RT.runId !== run) return false;
    const ok = pick === it.answer; q.asked++; if (ok) { q.right++; q.streak++; } else q.streak = 0; q.level = D.mark(it, ok); q.last = { deck: it.deck, ok, secs: +(RT.time - t0).toFixed(1) };
    sound(ok ? 'coin' : 'hit'); if (ok) effect('sparkle'); banner(ok ? (q.streak > 2 ? q.streak + ' in a row!' : 'Correct!') : 'The answer was: ' + it.options[it.answer], ok ? 1.2 : 2.8); hud();
    (RT.handlers.answer || []).filter(h => h.w === (ok ? 'right' : 'wrong') && (!h.d || /^(any deck|any|\*)$/i.test(h.d) || String(h.d).toLowerCase() === it.deck.toLowerCase())).forEach(h => safe(h.f));
    broadcast(ok ? 'answer:right' : 'answer:wrong'); return ok;
  }
  const accuracy = () => { const q = QZ(); return q.asked ? Math.round(100 * q.right / q.asked) : 100; };
  // a question gate or ? block: touching it asks; a right answer opens it
  function quizGates(pb) { if (RT.dialogOpen || RT.over || (RT.quiz && RT.quiz.busy)) return;
    for (const o of ctx.things()) { const d = o.userData.quiz || (o.userData.tile === 'question' ? '*' : null); if (!d || !o.visible || RT.deleted.has(o) || (o.userData._qz || 0) > RT.time) continue;
      if (!boxOf(o).expandByScalar(.4).intersectsBox(pb)) continue; o.userData._qz = RT.time + 1.5;
      askDeck(d).then(ok => { o.userData._qz = RT.time + 1.5; if (ok && RT.running) { o.visible = false; RT.dirty = true; addScore(1); effect('confetti', o.position); broadcast('gate:' + o.name); } }); break; } }
  /* ---------- 2D levels: lives, checkpoints, stomps, next level (only when the game was made with the 2D level editor) ---------- */
  const fx = [];
  // effects run on the app's one particle system (particles.js), the same one a particle clip in Video uses: 100 units to a metre, +y up
  function effect(name = 'sparkle', at) { const p = at || (RT.player && RT.player.position); if (!p) return; const key = PRESETS[name] ? name : 'sparkle', pr = PRESETS[key], n = Math.max(12, Math.min(60, pr.burst || 26)), col = { sparkle: 0xffe066, dust: 0xcbbfa8, confetti: 0x40e0ff, boom: 0xff7a3d, hearts: 0xff5d8f }[key] || new THREE.Color((pr.colors || ['#ffffff'])[0]).getHex();
    const sys = createSystem({ preset: key, rate: 0, burst: n, w: 0, h: 0, x: p.x * 100, y: (p.y + .6) * 100, angle: 90, spread: key === 'dust' ? 180 : 300, gravity: key === 'dust' ? 0 : -Math.max(300, Math.abs(pr.gravity || 0) || 700), life: Math.min(1.2, pr.life || .8), seed: 1 + Math.floor(Math.random() * 9e4), collide: 'none' });
    const pos = new Float32Array(n * 3), z = (p.z || 0) + .2; for (let i = 0; i < n; i++) { pos[i * 3] = p.x; pos[i * 3 + 1] = p.y + .6; pos[i * 3 + 2] = z; }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); const m = new THREE.Points(geo, new THREE.PointsMaterial({ color: col, size: key === 'dust' ? .14 : .2, transparent: true, depthWrite: false })); m.frustumCulled = false; ctx.scene.add(m); fx.push({ m, sys, n, z, life: sys.cfg.life }); }
  function stepFx(dt) { for (let i = fx.length - 1; i >= 0; i--) { const f = fx[i]; f.sys.step(dt); const a = f.m.geometry.attributes.position, arr = a.array; for (let j = 0; j < f.n; j++) arr[j * 3 + 1] = -9999; for (const q of f.sys.parts) { if (q.k >= f.n) continue; arr[q.k * 3] = q.x / 100; arr[q.k * 3 + 1] = q.y / 100; arr[q.k * 3 + 2] = f.z; } a.needsUpdate = true; f.m.material.opacity = Math.max(0, 1 - f.sys.t / f.life); if (f.sys.t >= f.life || !f.sys.parts.length) { ctx.scene.remove(f.m); f.m.geometry.dispose(); f.m.material.dispose(); fx.splice(i, 1); } } }
  const clearFx = () => { fx.forEach(f => { ctx.scene.remove(f.m); f.m.geometry.dispose(); f.m.material.dispose(); }); fx.length = 0; };
  function respawn() { teleportPlayer(RT.startPos.x, RT.startPos.y, RT.startPos.z); RT.hurt = RT.time; }
  function loseLife() { if (RT.over) return; if (!RT.g2) { respawn(); return; } RT.lives--; sound('hit'); effect('boom'); hud(); broadcast('hurt');
    if (RT.lives <= 0) { const hs = RT.handlers.livesout || []; if (hs.length) hs.forEach(f => safe(f)); else lose('You ran out of lives.'); return; } respawn(); banner(RT.lives === 1 ? 'Last life!' : 'Ouch! ' + RT.lives + ' lives left', 1.4); }
  const addLife = (n = 1) => { RT.lives = Math.min(99, RT.lives + (+n || 1)); hud(); };
  function setCheckpoint(o) { const p = o && o.position ? o.position : RT.player && RT.player.position; if (!p) return; RT.startPos.set(p.x, p.y + .05, 0); }
  function enterLevel(n, first) { const g = ctx.game2d && ctx.game2d.playInfo ? ctx.game2d.playInfo(n) : null; RT.g2 = g; if (!g) return false;
    if (!first) { ctx.game2d.showLevel(n, true); RT.player = ctx.things().find(o => o.userData.role === 'player' && o.visible) || RT.player; if (RT.player) RT.startPos.copy(RT.player.position); RT.vy = 0; RT.dirty = true; RT.collected = 0; ctx.things().forEach(o => { if (o.visible) { ensureSnap(o); o.userData._rt ||= (o.userData.beh || []).map(b => ({ ...b, _st: {}, _t0: RT.time })); } }); }
    RT.totalCollect = ctx.things().filter(o => o.userData.role === 'collectible' && o.visible).length; RT.levelT = 0; RT.keysHeld = 0; if (first) RT.lives = g.lives; hud(); if (g.count > 1 || !first) banner(g.name || 'Level ' + (n + 1), 1.6); return true; }
  // a Game Map (gamemap.js) can take over where play goes next; with no map, or no wire for this exit, the usual order runs
  const mapTakes = exit => !!(ctx.gameMap && ctx.gameMap.onExit && ctx.gameMap.onExit(exit));
  function nextLevel() { if (mapTakes('clear')) return true; const g = RT.g2; if (!g || g.level + 1 >= g.count) { win(RT.totalCollect ? `You collected ${RT.collected} of ${RT.totalCollect} items` : 'You reached the goal!'); return false; } sound('powerup'); effect('confetti'); enterLevel(g.level + 1, false); broadcast('level'); return true; }
  function restartLevel() { if (RT.g2) { respawn(); RT.levelT = 0; } else ctx.restartPlay(); }
  let msgTimer = 0;
  function banner(text, secs = 2) {
    const m = $('hud-msg'); m.textContent = text; m.classList.add('on'); const id = ++msgTimer;
    return new Promise(res => { RT.waiters.push({ t: RT.time + secs, run: RT.runId, res: () => { if (id === msgTimer) m.classList.remove('on'); res(); } }); });
  }
  function endCard(title, text, kind) {
    if (RT.over) return; RT.over = true; sound(kind === 'win' ? 'win' : 'hit');
    $('end-title').textContent = title; $('end-text').textContent = text || ''; $('endcard').className = 'on ' + kind;
    ctx.bus.emit('play-end', playStats(kind));
  }
  // how this play went, for results.js: told once when the game ends (win / lose) or when the player stops before that
  const playStats = kind => { const q = RT.quiz || { asked: 0, right: 0 }; return { kind, finished: kind === 'win', over: kind !== 'stop', score: RT.score, correct: q.right, incorrect: q.asked - q.right, level: RT.g2 ? RT.g2.level + 1 : 1, secs: +RT.time.toFixed(1) }; };

  /* ---------- Thing handles (what scripts touch) ---------- */
  const things = new WeakMap();
  const active = () => RT.running || RT.previewing;
  function ensureSnap(o) {
    if (RT.snaps.has(o) || !active()) return;
    const list = []; let n = 0;
    o.traverse(c => { if (n++ < 400 || c === o) list.push([c, c.position.clone(), c.quaternion.clone(), c.scale.clone(), c.visible]); }); RT.snaps.set(o, list);
  }
  function mats(o) { const s = new Set(); o.traverse(c => { if (c.isMesh) [].concat(c.material).forEach(m => m && s.add(m)); }); return [...s]; }
  const matSnap = new Map();
  function snapMats(o) { for (const m of mats(o)) if (!matSnap.has(m)) matSnap.set(m, { c: m.color?.clone(), e: m.emissive?.clone(), ei: m.emissiveIntensity, op: m.opacity, tr: m.transparent }); }
  const tween = (dur, fn) => new Promise(res => { dur = Math.max(.0001, dur); RT.tweens.push({ t: 0, dur, fn, run: RT.runId, res }); });

  class Thing {
    constructor(o) { this.o = o; }
    get object() { return this.o; } get name() { return this.o.name; } get position() { return this.o.position; }
    get x() { return +this.o.position.x.toFixed(3); } get y() { return +this.o.position.y.toFixed(3); } get z() { return +this.o.position.z.toFixed(3); }
    get visible() { return this.o.visible; }
    moveBy(x = 0, y = 0, z = 0) { ensureSnap(this.o); this.o.position.add(v3.set(+x, +y, +z)); }
    moveTo(x, y, z) { ensureSnap(this.o); this.o.position.set(+x, +y, +z); if (this.o === RT.player) RT.vy = 0; }
    glideTo(x, y, z, s = 1) { ensureSnap(this.o); const a = this.o.position.clone(), b = new THREE.Vector3(+x, +y, +z), o = this.o; return tween(s, k => o.position.lerpVectors(a, b, ease(k))); }
    forward(d = 1) { ensureSnap(this.o); const r = this.o.rotation.y; this.o.position.x += Math.sin(r) * d; this.o.position.z += Math.cos(r) * d; }
    turn(ax, deg) { ensureSnap(this.o); this.o.rotation[ax] += deg * RAD; }
    spin(ax, deg, s = 1) { ensureSnap(this.o); const o = this.o, a = o.rotation[ax]; return tween(s, k => { o.rotation[ax] = a + deg * RAD * ease(k); }); }
    lookAt(t) { const o = this.o, p = t.o ? t.o.position : t.position; if (!p) return; ensureSnap(o); o.rotation.y = Math.atan2(p.x - o.position.x, p.z - o.position.z); }
    size(pct) { ensureSnap(this.o); const sn = RT.snaps.get(this.o)[0][3]; this.o.scale.copy(sn).multiplyScalar(pct / 100); }
    setColor(c) { snapMats(this.o); const col = new THREE.Color(c); for (const m of mats(this.o)) { m.color?.copy(col); if (m.emissive && m.emissive.getHex() !== 0) m.emissive.copy(col); } }
    glow(n) { snapMats(this.o); for (const m of mats(this.o)) { if (!m.emissive) continue; if (m.emissive.getHex() === 0) m.emissive.copy(m.color); m.emissiveIntensity = +n; } }
    opacity(p) { snapMats(this.o); for (const m of mats(this.o)) { m.transparent = p < 100; m.opacity = p / 100; m.needsUpdate = true; } }
    show() { this.o.visible = true; RT.dirty = true; } hide() { this.o.visible = false; RT.dirty = true; }
    remove() { if (!RT.running) return; this.o.visible = false; RT.deleted.add(this.o); RT.dirty = true; }
    say(text, secs = 2) { return bubble(this.o, text, secs); }
    play(b) { addBehavior(this.o, b); } stop(b) { removeBehavior(this.o, b); }
    clip(n) { ctx.playClip(this.o, n); }
    clone(name, x = 0, y = 0, z = 0) { const c = ctx.cloneObject(this.o, { name, pos: [x, y, z], silent: true }); if (c) { RT.spawned.push(c); RT.dirty = true; } return c && thing(c); }
    distanceTo(t) { return +this.o.position.distanceTo(t.o.position).toFixed(3); }
    touching(t) { return boxTouch(this.o, t.o); }
  }
  const nullThing = n => new Proxy({}, { get: (_, k) => { if (k === 'x' || k === 'y' || k === 'z') return 0; if (k === 'name') return n; if (k === 'then') return undefined; warnOnce(n); return () => Promise.resolve(); } });
  const warned = new Set(); const warnOnce = n => { if (!warned.has(n)) { warned.add(n); log('warn', `No object named "${n}" in the world`); } };
  const thing = o => { let t = things.get(o); if (!t) things.set(o, t = new Thing(o)); return t; };
  function obj(name) {
    const o = name === 'Player' ? (RT.player || ctx.byName('Player')) : ctx.byName(name);
    if (!o || RT.deleted.has(o) && false) return nullThing(name); return thing(o);
  }

  /* ---------- bubbles ---------- */
  function bubble(o, text, secs) {
    const el = document.createElement('div'); el.className = 'bubble'; el.textContent = text; $('bubbles').appendChild(el);
    const b = { o, el }; RT.bubbles.push(b);
    return new Promise(res => RT.waiters.push({ t: RT.time + secs, run: RT.runId, res: () => { el.remove(); RT.bubbles = RT.bubbles.filter(x => x !== b); res(); } }));
  }
  function placeBubbles() {
    const r = ctx.renderer.domElement.getBoundingClientRect();
    for (const b of RT.bubbles) {
      tmpBox.setFromObject(b.o); v3.set((tmpBox.min.x + tmpBox.max.x) / 2, tmpBox.max.y + .15, (tmpBox.min.z + tmpBox.max.z) / 2).project(ctx.camera);
      const vis = v3.z < 1; b.el.style.display = vis ? '' : 'none';
      b.el.style.left = ((v3.x + 1) / 2 * r.width) + 'px'; b.el.style.top = ((1 - v3.y) / 2 * r.height) + 'px';
    }
  }

  /* ---------- behaviours ---------- */
  const LIMB = /^(Ring|Rotor|Fan|Blade)/;
  const B = {
    spin: (o, st, t, dt, p) => { o.rotation[p.axis || 'y'] += (p.speed ?? 1) * dt; },
    float: (o, st, t, dt, p) => off(o, st, 0, Math.sin(t * (p.speed ?? 1) * 2) * (p.amp ?? .2), 0),
    pulse: (o, st, t, dt, p) => { const k = 1 + Math.sin(t * (p.speed ?? 2) * 2) * (p.amp ?? .08); o.scale.multiplyScalar(k / (st.k || 1)); st.k = k; },
    sway: (o, st, t, dt, p) => { const a = Math.sin(t * (p.speed ?? 1) * 2) * (p.amp ?? .1); o.rotation.z += a - (st.a || 0); st.a = a; },
    orbit: (o, st, t, dt, p) => { const r = p.radius ?? 2, a = t * (p.speed ?? 1); off(o, st, (Math.cos(a) - 1) * r, 0, Math.sin(a) * r); },
    patrol: (o, st, t, dt, p) => { const d = p.dist ?? 3, s = p.speed ?? 1, ph = t * s * .5, tri = Math.abs(((ph % 2) + 2) % 2 - 1) * 2 - 1; const x = tri * d / 2; off(o, st, p.axis === 'z' ? 0 : x, 0, p.axis === 'z' ? x : 0);
      const dir = Math.sign(Math.cos(Math.PI * ph)) * (tri >= 0 ? 1 : 1); if (st.lastX !== undefined && o.userData.humanoid) { const dx = x - st.lastX; if (Math.abs(dx) > 1e-5) o.rotation.y = p.axis === 'z' ? (dx > 0 ? 0 : Math.PI) : (dx > 0 ? Math.PI / 2 : -Math.PI / 2); } st.lastX = x; },
    rotors: (o, st, t, dt, p) => { st.parts ||= []; if (!st.init) { st.init = 1; o.traverse(c => { if (LIMB.test(c.name)) st.parts.push(c); }); }
      st.parts.forEach((c, i) => c.rotateOnAxis(/Rotor/.test(c.name) ? v3.set(0, 1, 0) : v3.set(i % 2 ? 1 : 0, 0, i % 2 ? 0 : 1).normalize(), (p.speed ?? 3) * dt * (1 + i * .35))); },
    // 2D enemy: walks along the ground and turns round at a wall or an edge.
    walker: (o, st, t, dt, p) => { if (RT.dirty) rebuildColliders(); st.dir ||= (p.dir || -1); const sp = p.speed ?? 1.6, nx = o.position.x + st.dir * sp * dt, ax = nx + st.dir * .5, y = o.position.y;
      const wall = RT.colliders.some(c => c !== o && c.visible && tmpBox.setFromObject(c).intersectsBox(_wb.set(_wa.set(ax - .05, y + .15, -.4), _wc.set(ax + .05, y + .85, .4))));
      ray.set(v3.set(ax, y + .4, 0), down); ray.far = 1.2; const floor = RT.groundMeshes.length ? ray.intersectObjects(RT.groundMeshes.filter(m => m.visible), false)[0] : null;
      if (wall || !floor) { st.dir *= -1; return; } o.position.x = nx; o.scale.x = Math.abs(o.scale.x) * (st.dir > 0 ? -1 : 1); },
    idle: (o, st, t) => limbs(o, t, { breathe: 1, armsRest: 1 }),
    walk: (o, st, t, dt, p) => limbs(o, t, { swing: p.amount ?? 1, rate: p.speed ?? 8 }),
    wave: (o, st, t) => limbs(o, t, { wave: 1 }),
    dance: (o, st, t) => { limbs(o, t, { dance: 1 }); },
  };
  const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _wb = new THREE.Box3(), _wa = new THREE.Vector3(), _wc = new THREE.Vector3();
  function sampleKeys(o, t) {
    const k = o.userData.keys; if (!k || !k.length) return; const ks = [...k].sort((a, b) => a.t - b.t);
    let i = ks.findIndex(x => x.t > t); if (i < 0) i = ks.length; const a = ks[Math.max(0, i - 1)], b = ks[Math.min(ks.length - 1, i)];
    const raw = b.t === a.t ? 0 : (t - a.t) / (b.t - a.t), f = ctx.keyEase ? ctx.keyEase(a.e, raw) : ease(raw);   // each key picks how it eases into the next (pose3d.js)
    o.position.set(...a.p).lerp(v3.set(...b.p), f); o.quaternion.set(...a.q).slerp(_q2.set(...b.q), f); o.scale.set(...a.s).lerp(v3.set(...b.s), f);
    if (ctx.pose3d && (a.pose || b.pose)) ctx.pose3d.blend(o, a.pose, b.pose, f);
  }
  B.keys = (o, st, t, dt, p) => { const dur = Math.max(.1, p.dur || 2); sampleKeys(o, p.loop === false ? Math.min(t, dur) : t % dur); };
  function off(o, st, x, y, z) { o.position.x += x - (st.x || 0); o.position.y += y - (st.y || 0); o.position.z += z - (st.z || 0); st.x = x; st.y = y; st.z = z; }
  function limbs(o, t, m) {
    const g = n => o.getObjectByName(n); const aL = g('ArmL'), aR = g('ArmR'), lL = g('LegL'), lR = g('LegR'), hd = g('Head');
    if (!aL) return;
    if (m.swing) { const s = Math.sin(t * m.rate) * .8 * m.swing; aL.rotation.x = s; aR.rotation.x = -s; lL.rotation.x = -s; lR.rotation.x = s; }
    if (m.breathe) { const b = Math.sin(t * 2); aL.rotation.z = .08 + b * .03; aR.rotation.z = -.08 - b * .03; if (hd) hd.position.y = 1.58 + b * .012; }
    if (m.wave) { aR.rotation.z = -2.5 + Math.sin(t * 9) * .35; aL.rotation.z = .08; if (hd) hd.rotation.z = Math.sin(t * 2) * .05; }
    if (m.dance) { const s = Math.sin(t * 6); aL.rotation.z = 1.6 + s * .5; aR.rotation.z = -1.6 + s * .5; lL.rotation.x = s * .4; lR.rotation.x = -s * .4; if (hd) hd.rotation.z = s * .15; o.position.y += 0; }
  }
  function addBehavior(o, type) { ensureSnap(o); o.userData._rt ||= []; if (!o.userData._rt.find(b => b.type === type)) o.userData._rt.push({ type, _st: {}, _t0: RT.time }); }
  function removeBehavior(o, type) { if (o.userData._rt) o.userData._rt = o.userData._rt.filter(b => b.type !== type); }

  /* ---------- geometry helpers ---------- */
  function boxOf(o) { return tmpBox.clone().setFromObject(o); }
  // a painted sprite can carry a hitbox (playable.js): the part of the picture that counts. Fractions from the picture's top-left.
  function hitBoxOf(o) { const b = boxOf(o), hb = ctx.game2d && ctx.game2d.hitOf ? ctx.game2d.hitOf(o) : null; if (!hb) return b; const W = b.max.x - b.min.x, H = b.max.y - b.min.y, fx = o.scale.x < 0 ? 1 - hb.x - hb.w : hb.x, x0 = b.min.x + fx * W, y1 = b.max.y - hb.y * H; b.min.x = x0; b.max.x = x0 + hb.w * W; b.max.y = y1; b.min.y = y1 - hb.h * H; return b; }
  function boxTouch(a, b) { if (!a.visible || !b.visible) return false; return boxOf(a).intersectsBox(boxOf(b)); }

  /* ---------- scripting API ---------- */
  const on = (k, f) => (RT.handlers[k] ||= []).push(f);
  const safe = (fn, ...a) => { const id = RT.runId; Promise.resolve().then(() => RT.runId === id && fn(...a)).catch(e => log('error', e.message || e)); };
  const wait = s => new Promise(res => RT.waiters.push({ t: RT.time + Math.max(0, +s || 0), run: RT.runId, res }));
  const frame = () => new Promise(res => RT.waiters.push({ t: 0, run: RT.runId, res }));
  let lastYield = 0;
  const __loop = async () => { const n = performance.now(); if (n - lastYield > 25) { await frame(); lastYield = performance.now(); } };
  const broadcast = m => { (RT.handlers['msg:' + m] || []).forEach(f => safe(f)); };
  const broadcastAndWait = m => Promise.all((RT.handlers['msg:' + m] || []).map(f => Promise.resolve().then(f).catch(e => log('error', e.message))));
  const sound = n => { if (ctx.chip && !SND[n] && ctx.chip.playSfx(n)) return; (SND[n] || SND.blip)(); };   // a sound effect made in the chiptune maker wins over the fallback blip
  const note = async (m, s = .5) => { tone(440 * Math.pow(2, (m - 69) / 12), s, 'triangle', 0, .2); await wait(s); };
  const win = t => { if (!mapTakes('clear')) endCard('You win!', t, 'win'); }; const lose = t => { if (!mapTakes('lose')) endCard('Game over', t, 'lose'); };
  const addScore = n => { RT.score += +n; hud(); }; const setScore = n => { RT.score = +n; hud(); };
  const startTimer = reset => { RT.timerOn = true; if (reset) RT.timerT = 0; hud(); };
  const keyDown = k => RT.keys.has(String(k).toLowerCase());
  const touching = (a, b) => { const A = ctx.things().filter(o => nameMatch(o, a) && o.visible); const Bs = ctx.things().filter(o => nameMatch(o, b) && o.visible); return A.some(x => Bs.some(y => x !== y && boxTouch(x, y))); };
  const spawn = (id, x = 0, y = 0, z = 0, name) => { const o = ctx.addAsset(id, { pos: [+x, +y, +z], name, silent: true }); if (o) { RT.spawned.push(o); RT.dirty = true; } return o && thing(o); };
  const random = (a, b) => { a = +a; b = +b; if (a > b) [a, b] = [b, a]; return Math.floor(Math.random() * (b - a + 1)) + a; };
  const teleportPlayer = (x, y, z) => { if (RT.player) { RT.player.position.set(+x, +y, +z); RT.vy = 0; } };
  const cameraMode = m => { const k = /first/i.test(m) ? 'first' : /free|orbit/i.test(m) ? 'orbit' : 'third'; setCamMode(k); };
  async function cameraTo(id, secs = 1.5) {
    const c = ctx.project.cameras.find(x => x.id === id || x.name === id); if (!c) return log('warn', 'Unknown camera view: ' + id);
    setCamMode('orbit'); const p0 = ctx.camera.position.clone(), t0 = ctx.controls.target.clone(), p1 = new THREE.Vector3(...c.pos), t1 = new THREE.Vector3(...c.target);
    await tween(secs, k => { k = ease(k); ctx.camera.position.lerpVectors(p0, p1, k); ctx.controls.target.lerpVectors(t0, t1, k); ctx.controls.update(); });
  }
  function stopAll() { RT.runId++; RT.waiters = []; RT.tweens = []; RT.timers = []; RT.handlers = {}; }

  /* ---------- story ---------- */
  const dlg = { who: () => $('dlg-who'), txt: () => $('dlg-txt'), btns: () => $('dlg-btns'), box: () => $('dialog') };
  let typing = null;
  function showDialog(who, text, buttons) {
    return new Promise(res => {
      RT.dialogOpen = true; dlg.box().classList.add('on'); dlg.who().textContent = who || ''; dlg.who().style.display = who ? '' : 'none';
      const el = dlg.txt(), btns = dlg.btns(); btns.innerHTML = ''; el.textContent = '';
      let i = 0; clearInterval(typing); const full = String(text); const t0 = performance.now();
      const finish = () => { clearInterval(typing); el.textContent = full; btns.innerHTML = ''; buttons.forEach(b => { const x = document.createElement('button'); x.textContent = b.label; x.onclick = () => { sound('click'); res(b.value); }; btns.appendChild(x); }); const f = btns.querySelector('button'); if (f) f.focus({ preventScroll: true }); };
      typing = setInterval(() => { i = Math.floor((performance.now() - t0) / 14); el.textContent = full.slice(0, i); if (i >= full.length) finish(); }, 30);
      el.onclick = finish;
    });
  }
  const closeDialog = () => { clearInterval(typing); RT.dialogOpen = false; dlg.box().classList.remove('on'); };
  async function narrate(text, who = '') { await showDialog(who, text, [{ label: 'Continue ▸', value: 1 }]); closeDialog(); }
  async function ask(q, options) { const r = await showDialog('', q, options.map(o => ({ label: String(o), value: String(o) }))); closeDialog(); return r; }
  async function startStory(id) {
    const beats = ctx.project.story.beats; const id0 = RT.runId; let cur = beats.find(b => b.id === id) || beats[0];
    while (cur && RT.runId === id0) {
      if (cur.cam) cameraTo(cur.cam, 1.2);
      broadcast('beat:' + cur.id); if (cur.emit) broadcast(cur.emit);
      const spk = cur.speaker || '';
      const sp = spk && ctx.byName(spk); if (sp) { addBehavior(sp, sp.userData.humanoid ? 'wave' : 'sway'); }
      let btns;
      if (cur.choices && cur.choices.length) btns = cur.choices.map(c => ({ label: c.label || 'Continue', value: c.goto || '' }));
      else btns = [{ label: cur.next ? 'Continue ▸' : 'End ■', value: cur.next || '' }];
      const pick = await showDialog(spk, cur.text || '', btns);
      if (sp) removeBehavior(sp, sp.userData.humanoid ? 'wave' : 'sway');
      if (RT.runId !== id0) return;
      cur = pick ? beats.find(b => b.id === pick) : null;
    }
    closeDialog(); broadcast('story:end');
  }

  const api = { gotoCard: name => !!(ctx.gameMap && ctx.gameMap.goto && ctx.gameMap.goto(String(name || ''))), playTune: (n, vol) => !!(ctx.chip && ctx.chip.play(String(n == null ? '' : n), { volume: vol == null ? .6 : +vol })), stopTune: () => { if (ctx.chip) ctx.chip.stop(); }, askDeck, onAnswer: (d, w, f) => on('answer', { d: String(d == null ? '' : d), w: /wrong|incorrect|false/i.test(String(w)) ? 'wrong' : 'right', f }), getAccuracy: accuracy, getStreak: () => QZ().streak, getQuestionLevel: () => QZ().level, getAnswered: () => QZ().asked, loseLife, addLife, nextLevel, restartLevel, setCheckpoint: () => setCheckpoint(), effect: n => effect(String(n || 'sparkle')), onStomp: (n, f) => on('stomp', { n, f }), onLivesOut: f => on('livesout', f), getLives: () => RT.lives, getLevel: () => (RT.g2 ? RT.g2.level + 1 : 1), obj, wait, frame, __loop, broadcast, broadcastAndWait, sound, note, win, lose, addScore, setScore, startTimer, keyDown, touching, spawn, random, teleportPlayer, cameraMode, cameraTo, stopAll, narrate, ask, startStory,
    getScore: () => RT.score, getTimer: () => +RT.timerT.toFixed(2), playerSpeed: n => { RT.speed = +n; }, restart: () => ctx.restartPlay(), message: banner, log: (...a) => log('log', ...a), find: n => ctx.byName(n) && thing(ctx.byName(n)), findAll: () => ctx.things().map(thing),
    onStart: f => on('start', f), onClick: (n, f) => on('click', { n, f }), onKey: (k, f) => on('key', { k: String(k).toLowerCase(), f }), onTouch: (a, b, f) => on('touch', { a, b, f, id: RT.handlers.touch?.length || 0 }),
    every: (s, f) => RT.timers.push({ s: Math.max(.05, +s), next: RT.time + Math.max(.05, +s), f, run: RT.runId }), onMessage: (m, f) => on('msg:' + m, f),
    THREE, world: ctx.world, scene: ctx.scene, story: { goto: startStory }, game: { get score() { return RT.score; }, set score(v) { setScore(v); } }, Math };

  function setCamMode(m) {
    RT.camMode = m; const orbit = m === 'orbit' || !RT.player; ctx.controls.enabled = orbit;
    if (RT.player) RT.player.visible = m !== 'first' && !RT.deleted.has(RT.player);
  }

  /* ---------- compile / start / stop ---------- */
  function compile(code) {
    try { return new Function('api', `with(api){ return (async () => {\n${code}\n})(); }`); }
    catch (e) {
      if (!(e instanceof EvalError)) throw e;
      // Fallback for sandboxes that forbid eval: inject an inline script that registers the function.
      let err = null; const onErr = ev => { err = ev.error || new Error(ev.message); ev.preventDefault(); };
      window.addEventListener('error', onErr);
      const s = document.createElement('script'); s.textContent = `window.__nexusFn=function(api){with(api){return (async()=>{\n${code}\n})();}}`; document.head.appendChild(s); s.remove();
      window.removeEventListener('error', onErr); if (err) throw err; const f = window.__nexusFn; window.__nexusFn = null; return f;
    }
  }

  function start() {
    if (RT.running) stop();
    ctx.bus.emit('play-start');
    RT.running = true; RT.runId++; RT.time = 0; RT.over = false; RT.score = 0; RT.collected = 0; RT.timerOn = false; RT.timerT = 0; RT.handlers = {}; RT.timers = []; RT.waiters = []; RT.tweens = [];
    RT.touchState.clear(); RT.snaps.clear(); matSnap.clear(); RT.spawned = []; RT.g2 = null; RT.quiz = null; ctx.things().forEach(o => { delete o.userData._qz; }); RT.lives = 3; RT.keysHeld = 0; RT.levelT = 0; RT.coyote = 0; RT.jumpBuf = 0; RT.hurt = 0; clearFx(); RT.deleted = new Set(); RT.bubbles = []; RT.dirty = true; warned.clear();
    $('endcard').className = ''; closeDialog(); ctx.select(null); lastYield = performance.now();
    ctx.things().forEach(o => { ensureSnap(o); o.userData._rt = (o.userData.beh || []).map(b => ({ ...b, _st: {}, _t0: 0 })); });
    RT.totalCollect = ctx.things().filter(o => o.userData.role === 'collectible').length;
    RT.player = ctx.things().find(o => o.userData.role === 'player') || null;
    if (RT.player) { RT.startPos.copy(RT.player.position); RT.camYaw = RT.player.rotation.y + Math.PI; RT.camPitch = .3; RT.vy = 0; ctx.camBackup = { p: ctx.camera.position.clone(), t: ctx.controls.target.clone() }; }
    RT.speed = 5; setCamMode(RT.player ? 'third' : 'orbit'); if (ctx.settings.mode2d) { RT.player = ctx.things().find(o => o.userData.role === 'player' && o.visible) || RT.player; if (RT.player) RT.startPos.copy(RT.player.position); enterLevel(ctx.game2d && ctx.game2d.cur ? ctx.game2d.cur() : 0, true); }
    ctx.things().forEach(o => { if (o.userData.autoClip) ctx.playClip(o, o.userData.autoClip); });
    ctx.setBannerMode('play'); hud();
    // compile + run user code (blocks first, then the JS tab)
    const code = ctx.getCode();
    try {
      const fn = compile(code); fn(api).catch(e => log('error', e.message || e));
      if (ctx.objScript) ctx.things().forEach(o => { const src = ctx.objScript.codeFor(o); if (!src) return; try { compile(src)(api).catch(e => log('error', o.name + ': ' + (e.message || e))); } catch (e) { log('error', o.name + ' has a mistake in its code: ' + (e.message || e)); } });   // each object's own blocks / JavaScript
      (RT.handlers.start || []).forEach(f => safe(f));
      if (ctx.project.story.beats.length && ctx.project.story.auto) safe(() => startStory(ctx.project.story.start || ctx.project.story.beats[0].id));
      log('info', 'Running — ' + (RT.player ? 'WASD to move, Space to jump, drag to look' : 'no Player Start placed, using the free camera'));
    } catch (e) { log('error', 'Script error: ' + (e.message || e)); }
    window.addEventListener('keydown', onKey); window.addEventListener('keyup', onKeyUp);
  }
  function stop() {
    if (!RT.running) return;
    if (!RT.over) { try { ctx.bus.emit('play-end', playStats('stop')); } catch (e) { /* results are optional */ } }
    RT.running = false; RT.runId++; RT.waiters = []; RT.tweens = []; RT.timers = []; RT.handlers = {};
    window.removeEventListener('keydown', onKey); window.removeEventListener('keyup', onKeyUp); RT.keys.clear();
    RT.spawned.forEach(o => ctx.removeObject(o, { silent: true })); RT.spawned = [];
    RT.snaps.forEach(list => list.forEach(([c, p, q, s, v]) => { c.position.copy(p); c.quaternion.copy(q); c.scale.copy(s); c.visible = v; }));
    matSnap.forEach((s, m) => { s.c && m.color.copy(s.c); s.e && m.emissive.copy(s.e); m.emissiveIntensity = s.ei; m.opacity = s.op; m.transparent = s.tr; m.needsUpdate = true; }); matSnap.clear();
    RT.snaps.clear(); RT.deleted.clear(); RT.bubbles.forEach(b => b.el.remove()); RT.bubbles = []; ctx.things().forEach(o => { delete o.userData._rt; });
    closeDialog(); $('endcard').className = ''; $('hud-msg').classList.remove('on'); ctx.controls.enabled = true; ctx.stopClips(); clearFx(); RT.g2 = null; ['hud-lives', 'hud-level', 'hud-keys'].forEach(id => { const el = $(id); if (el) el.style.display = 'none'; });
    if (RT.player && ctx.camBackup) { ctx.camera.position.copy(ctx.camBackup.p); ctx.controls.target.copy(ctx.camBackup.t); } RT.player = null;
    ctx.setBannerMode('build');
  }

  const normKey = e => { const k = e.key.toLowerCase(); return k === ' ' ? 'space' : k.replace('arrow', ''); };
  function onKey(e) {
    if (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || e.target.isContentEditable) return;
    const k = normKey(e); if (['space', 'up', 'down', 'left', 'right'].includes(k)) e.preventDefault();
    if (RT.keys.has(k)) return; RT.keys.add(k);
    (RT.handlers.key || []).filter(h => h.k === k).forEach(h => safe(h.f));
  }
  const onKeyUp = e => RT.keys.delete(normKey(e));

  function click(o) {
    if (!RT.running || RT.dialogOpen) return;
    (RT.handlers.click || []).filter(h => nameMatch(o, h.n)).forEach(h => safe(h.f));
  }

  /* ---------- per-frame ---------- */
  function rebuildColliders() {
    RT.colliders = []; RT.groundMeshes = [];
    ctx.things().forEach(o => {
      if (!o.visible || RT.deleted.has(o)) return; const r = o.userData.role;
      if (r === 'solid') RT.colliders.push(o);
      if (r === 'solid' || r === 'ground') o.traverse(c => { if (c.isMesh && c.visible) RT.groundMeshes.push(c); });
    }); RT.dirty = false;
  }
  function updatePlayer(dt) {
    const p = RT.player; if (!p) return;
    if (RT.dirty) rebuildColliders();
    let ix = 0, iz = 0; const K = RT.keys;
    if (!RT.dialogOpen && !RT.over) { if (K.has('w') || K.has('up')) iz += 1; if (K.has('s') || K.has('down')) iz -= 1; if (K.has('d') || K.has('right')) ix += 1; if (K.has('a') || K.has('left')) ix -= 1; }
    if (RT.xr) { ix += RT.xr.x; iz += RT.xr.z; RT.camYaw = RT.xr.yaw; }
    const flat = !!ctx.settings.mode2d && !RT.xr; if (flat) { iz = 0; RT.camYaw = 0; }
    if (!flat) { if (K.has('q')) RT.camYaw += dt * 1.8; if (K.has('e')) RT.camYaw -= dt * 1.8; }
    const sy = Math.sin(RT.camYaw), cyw = Math.cos(RT.camYaw), fx = -sy, fz = -cyw, rx = cyw, rz = -sy;
    let mx = fx * iz + rx * ix, mz = fz * iz + rz * ix; const len = Math.hypot(mx, mz); const moving = len > .01;
    if (moving) { mx /= len; mz /= len; }
    const spd = RT.speed * (K.has('shift') ? 1.6 : 1);
    const feet = () => p.position.y;
    const blocked = (x, z) => {
      let y0 = feet() + .4, y1 = feet() + 1.6, hw = .3, ox = 0; const hbx = ctx.game2d && ctx.game2d.hitOf && ctx.game2d.hitOf(p) ? hitBoxOf(p) : null;
      if (hbx) { hw = Math.max(.1, (hbx.max.x - hbx.min.x) / 2); ox = (hbx.min.x + hbx.max.x) / 2 - p.position.x; y1 = Math.max(y0 + .2, hbx.max.y); }   // a sprite with a hitbox is as wide and tall as its box
      const pb = new THREE.Box3(new THREE.Vector3(x + ox - hw, y0, z - .3), new THREE.Vector3(x + ox + hw, y1, z + .3));
      return RT.colliders.some(c => c !== p && c.visible && boxOf(c).intersectsBox(pb));
    };
    if (moving) {
      const nx = p.position.x + mx * spd * dt, nz = p.position.z + mz * spd * dt;
      if (!blocked(nx, p.position.z)) p.position.x = nx; if (!blocked(p.position.x, nz)) p.position.z = nz;
      if (String(p.userData.assetId || '').startsWith('sp_')) { p.rotation.y = 0; p.scale.x = Math.abs(p.scale.x) * (mx < 0 ? -1 : 1); } else { const target = Math.atan2(mx, mz); let d = target - p.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d)); p.rotation.y += d * Math.min(1, dt * 12); }
    }
    // vertical
    const jumpKey = (K.has('space') || (flat && (K.has('w') || K.has('up')))) && !RT.dialogOpen && !RT.over;
    if (flat) { // forgiving jumps: 0.1 s of coyote time after leaving a ledge, and a jump pressed 0.1 s early still counts
      RT.coyote = RT.onGround ? .1 : Math.max(0, RT.coyote - dt); RT.jumpBuf = jumpKey && !RT.jumpHeld ? .1 : Math.max(0, RT.jumpBuf - dt); RT.jumpHeld = jumpKey;
      if (RT.jumpBuf > 0 && RT.coyote > 0) { RT.vy = RT.g2 ? 12 : 7; RT.onGround = false; RT.coyote = 0; RT.jumpBuf = 0; sound('blip'); if (RT.g2) effect('dust'); }
      else if (!RT.g2 && RT.onGround && jumpKey) { RT.vy = 7; RT.onGround = false; sound('blip'); }
    } else if (RT.onGround && jumpKey) { RT.vy = 7; RT.onGround = false; sound('blip'); }
    RT.vy -= 22 * dt; p.position.y += RT.vy * dt;
    ray.set(v3.set(p.position.x, p.position.y + .6, p.position.z), down); ray.far = .6 + Math.max(0, -RT.vy * dt) + .05;
    const hit = RT.groundMeshes.length ? ray.intersectObjects(RT.groundMeshes.filter(m => m.visible && !RT.deleted.has(m)), false)[0] : null;
    if (hit && RT.vy <= 0) { p.position.y = hit.point.y; RT.vy = 0; RT.onGround = true; } else RT.onGround = false;
    if (p.position.y < (RT.g2 ? RT.g2.minY - 6 : -25)) { if (RT.g2) loseLife(); else teleportPlayer(RT.startPos.x, RT.startPos.y, RT.startPos.z); }
    if (flat && RT.g2) { p.position.x = Math.max(RT.g2.minX + .4, Math.min(RT.g2.maxX - .4, p.position.x)); p.position.z = 0; }
    // procedural limbs
    if (p.userData.humanoid) { const st = p.userData._pl ||= {}; st.t = (st.t || 0) + dt; limbs(p, st.t, moving && RT.onGround ? { swing: 1, rate: 10 } : (RT.onGround ? { breathe: 1 } : { swing: .15, rate: 4 })); }
    // camera
    if (flat && RT.g2 && RT.camMode !== 'orbit') { // bounded follow camera: a dead zone in the middle, a look-ahead in the walking direction, and it never shows past the level's ends
      const g = RT.g2, cam = ctx.camera, dist = 30, halfH = Math.tan((cam.fov || 50) * Math.PI / 360) * dist, halfW = halfH * (cam.aspect || 1.6);
      RT.lookX = (RT.lookX || 0) + ((moving ? Math.sign(mx) * 2.5 : 0) - (RT.lookX || 0)) * Math.min(1, dt * 2.5); let cx = RT.camX ?? p.position.x; const tx = p.position.x + RT.lookX, dz = 1.5; if (tx > cx + dz) cx = tx - dz; else if (tx < cx - dz) cx = tx + dz;
      cx = g.maxX - g.minX <= halfW * 2 ? (g.minX + g.maxX) / 2 : Math.max(g.minX + halfW, Math.min(g.maxX - halfW, cx)); RT.camX = cx;
      let cy = RT.camY ?? p.position.y + 2; const ty = p.position.y + 2; if (ty > cy + 2) cy = ty - 2; else if (ty < cy - 1) cy = ty + 1; cy = Math.max(g.minY + halfH - 1, cy); RT.camY = cy;
      cam.position.lerp(v3.set(cx, cy, dist), Math.min(1, dt * 8)); cam.lookAt(cam.position.x, cam.position.y, 0); ctx.controls.target.set(cam.position.x, cam.position.y, 0); }
    else if (flat && RT.camMode !== 'orbit') { const want = new THREE.Vector3(p.position.x, Math.max(3, p.position.y + 2), p.position.z + 30); ctx.camera.position.lerp(want, Math.min(1, dt * 8)); ctx.camera.lookAt(ctx.camera.position.x, ctx.camera.position.y - .6, p.position.z); ctx.controls.target.set(ctx.camera.position.x, ctx.camera.position.y - .6, p.position.z); }
    else if (RT.camMode !== 'orbit' && !RT.xr) {
      const head = v3.set(p.position.x, p.position.y + 1.45, p.position.z).clone();
      if (RT.camMode === 'first') { ctx.camera.position.copy(head); ctx.camera.position.y += .12; ctx.camera.lookAt(head.x + fx * Math.cos(RT.camPitch - .3), head.y + .12 + Math.sin(RT.camPitch - .3), head.z + fz * Math.cos(RT.camPitch - .3)); }
      else { const d = RT.camDist, cp = Math.cos(RT.camPitch); const want = new THREE.Vector3(head.x + sy * cp * d, head.y + Math.sin(RT.camPitch) * d, head.z + cyw * cp * d); ctx.camera.position.lerp(want, Math.min(1, dt * 10)); ctx.camera.lookAt(head); ctx.controls.target.copy(head); }
    }
    // roles
    const pb = hitBoxOf(p); const eps = .1; quizGates(pb);
    if (RT.g2 && RT.keysHeld) for (const c of RT.colliders) if (c.visible && c.userData.tile === 'door' && boxOf(c).expandByScalar(.35).intersectsBox(pb)) { c.visible = false; RT.dirty = true; RT.keysHeld--; sound('powerup'); effect('sparkle', c.position); hud(); break; }
    ctx.things().forEach(o => {
      if (o === p || !o.visible || RT.deleted.has(o)) return; const r = o.userData.role; if (!r || r === 'solid' || r === 'ground' || r === 'player') return;
      if (!boxOf(o).expandByScalar(eps).intersectsBox(pb)) return;
      if (r === 'collectible' && (o.userData._rt || []).some(b => b.type === 'collect')) return;   // its Collect behaviour (gamebeh.js) scores it instead
      if (r === 'collectible') { o.visible = false; RT.dirty = true; RT.collected++; addScore(1); sound('coin'); broadcast('collect:' + o.name); if (RT.collected >= RT.totalCollect && RT.totalCollect) broadcast('all-collected'); }
      else if (r === 'checkpoint') { if (RT.lastCp !== o) { RT.lastCp = o; setCheckpoint(o); sound('powerup'); effect('sparkle', o.position); banner('Checkpoint', 1.2); broadcast('checkpoint'); } }
      else if (r === 'life') { o.visible = false; RT.dirty = true; addLife(1); sound('powerup'); effect('hearts', o.position); }
      else if (r === 'key') { o.visible = false; RT.dirty = true; RT.keysHeld++; sound('coin'); hud(); broadcast('key'); }
      else if (r === 'hazard' && RT.g2) { const enemy = /walker|flyer/.test(o.userData.tile || '') || (o.userData._rt || []).some(b => b.type === 'walker');
        if (enemy && RT.vy < -1 && p.position.y > o.position.y + .35) { o.visible = false; RT.dirty = true; RT.vy = 8; addScore(2); sound('hit'); effect('boom', o.position); (RT.handlers.stomp || []).filter(h => nameMatch(o, h.n)).forEach(h => safe(h.f)); broadcast('stomp:' + o.name); }
        else if (!RT.hurt || RT.time - RT.hurt > 1) { if (!(ctx.gameBeh && ctx.gameBeh.playerHurt(o))) loseLife(); } }   // a player with a Health behaviour loses health first
      else if (r === 'goal' && RT.g2) { if (!RT.over && RT.time - (RT.goalAt || -9) > 1) { RT.goalAt = RT.time; broadcast('goal'); nextLevel(); } }
      else if (r === 'hazard') { if (ctx.gameBeh && ctx.gameBeh.playerHurt(o)) return; if (!RT.hurt || RT.time - RT.hurt > 1) { RT.hurt = RT.time; sound('hit'); teleportPlayer(RT.startPos.x, RT.startPos.y, RT.startPos.z); banner('Ouch! Back to start', 1.5); broadcast('hurt'); } }
      else if (r === 'goal') { if (!RT.over) { win(RT.totalCollect ? `You collected ${RT.collected} of ${RT.totalCollect} items` : 'You reached the goal!'); broadcast('goal'); } }
    });
  }
  function update(dt) {
    if (!RT.running) return;
    dt = Math.min(dt, .05); RT.time += dt; if (RT.timerOn && !RT.over) { RT.timerT += dt; $('hud-timer').textContent = '⏱ ' + RT.timerT.toFixed(1) + 's'; }
    if (RT.g2 && !RT.over && !RT.dialogOpen) { RT.levelT += dt; if (RT.g2.time > 0) { hud(); if (RT.levelT >= RT.g2.time) { RT.levelT = 0; banner('Out of time!', 1.4); loseLife(); } } }
    stepFx(dt);
    // behaviours
    stepBehaviors(dt);
    // tweens
    RT.tweens = RT.tweens.filter(tw => { if (tw.run !== RT.runId) return false; tw.t += dt; const k = Math.min(1, tw.t / tw.dur); tw.fn(k); if (k >= 1) { tw.res(); return false; } return true; });
    // waiters (frame waiters have t = 0)
    const ready = RT.waiters.filter(w => w.run === RT.runId && (w.t === 0 || w.t <= RT.time)); RT.waiters = RT.waiters.filter(w => w.run === RT.runId && !ready.includes(w)); ready.forEach(w => w.res());
    // timers
    for (const t of RT.timers) if (t.run === RT.runId && RT.time >= t.next) { t.next += t.s; safe(t.f); }
    // touch events
    const th = RT.handlers.touch; if (th && th.length) for (const h of th) {
      const A = ctx.things().filter(o => o.visible && nameMatch(o, h.a)); const Bs = ctx.things().filter(o => o.visible && nameMatch(o, h.b)); let hit = false;
      outer: for (const a of A) for (const b of Bs) if (a !== b && boxTouch(a, b)) { hit = true; break outer; }
      const was = RT.touchState.get(h); RT.touchState.set(h, hit); if (hit && !was) safe(h.f);
    }
    if (!RT.dialogOpen || true) updatePlayer(dt);
    placeBubbles();
  }
  function stepBehaviors(dt) { for (const o of ctx.things()) { const list = o.userData._rt; if (!list || !list.length || !o.visible) continue; for (const b of list) (B[b.type] || (ctx.behExtra && ctx.behExtra[b.type]))?.(o, b._st, RT.time, dt, b); } }   // game behaviours (gamebeh.js) add theirs in ctx.behExtra
  function setPreview(on) {
    if (RT.running) return;
    if (on === !!RT.previewing) return; RT.previewing = on;
    if (on) { RT.time = 0; RT.snaps.clear(); ctx.things().forEach(o => { ensureSnap(o); o.userData._rt = (o.userData.beh || []).map(b => ({ ...b, _st: {}, _t0: 0 })); }); }
    else { RT.snaps.forEach(list => list.forEach(([c, p, q, s, v]) => { c.position.copy(p); c.quaternion.copy(q); c.scale.copy(s); c.visible = v; })); RT.snaps.clear(); ctx.things().forEach(o => { delete o.userData._rt; }); }
  }
  function previewStep(dt) { if (!RT.previewing) return; RT.time += Math.min(dt, .05); stepBehaviors(Math.min(dt, .05)); }
  function look(dx, dy) { if (!RT.running || !RT.player || RT.camMode === 'orbit') return false; if (ctx.settings.mode2d) return true; RT.camYaw -= dx * .006; RT.camPitch = Math.max(-.2, Math.min(1.2, RT.camPitch + dy * .006)); return true; }
  function zoom(d) { if (RT.camMode === 'third') RT.camDist = Math.max(2, Math.min(12, RT.camDist + d * .005)); }

  return { RT, api, respawn, boxTouch, enterLevel: n => enterLevel(n, false), start, stop, update, click, look, zoom, setPreview, previewStep, sampleKeys, setCamMode, narrate, startStory, sound, get running() { return RT.running; }, hud };
}
