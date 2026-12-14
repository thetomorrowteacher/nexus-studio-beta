// Nexus Studio — Physics for 3D & Games. Objects can fall, roll, bounce and be pushed, with mass, friction and bounce
// set in the Inspector and gravity set per world (Earth, Moon, Mars, zero-g...). Runs only in Play mode, so build mode stays still.
// Engine: cannon-es (MIT, open source), loaded the first time a world with physics is played.
// Saved per object as userData.phys = { on, fixed, shape: 'box'|'ball', mass, friction, bounce } (kept in projects and shared live).
import * as THREE from 'three';
import { h } from './ui.js';

const CANNON_URL = './vendor/cannon-es/cannon-es.js';
export const GRAVITY = [['Earth', 9.8], ['Moon', 1.6], ['Mars', 3.7], ['Jupiter', 24.8], ['Zero-g', 0]];
const DEF = { on: true, fixed: false, shape: 'box', mass: 1, friction: .4, bounce: .3 };

export function initPhysics(ctx) {
  const { bus, $ } = ctx;
  let C = null, loading = null, world = null, bodies = new Map(), groundBody = null, playerBody = null, bumps = [], runId = 0;
  const v3 = new THREE.Vector3(), q4 = new THREE.Quaternion(), box = new THREE.Box3();
  const P = o => o && o.userData.phys && o.userData.phys.on ? { ...DEF, ...o.userData.phys } : null;
  const gravity = () => (ctx.settings.gravity ?? 9.8);
  const load = () => C ? Promise.resolve(C) : (loading ||= import(CANNON_URL).then(m => (C = m)).catch(e => { loading = null; throw e; }));
  ctx.plus.objKeys.push('phys');

  /* ---------- world ---------- */
  function shapeFor(o, p) {
    // measure the object without its rotation, so the body box fits the model the way it was built
    const q = o.quaternion.clone(), pos = o.position.clone(); o.quaternion.identity(); o.position.set(0, 0, 0); o.updateMatrixWorld(true);
    box.setFromObject(o); o.quaternion.copy(q); o.position.copy(pos); o.updateMatrixWorld(true);
    if (box.isEmpty()) box.set(v3.set(-.5, -.5, -.5), new THREE.Vector3(.5, .5, .5));
    const size = box.getSize(new THREE.Vector3()).max(new THREE.Vector3(.02, .02, .02)), off = box.getCenter(new THREE.Vector3());
    const shape = p.shape === 'ball' ? new C.Sphere(Math.max(size.x, size.y, size.z) / 2) : new C.Box(new C.Vec3(size.x / 2, size.y / 2, size.z / 2));
    return { shape, off, size };
  }
  function addBody(o, kind) {   // kind: 'dyn' | 'static'
    const p = P(o) || { ...DEF, fixed: true }; const { shape, off, size } = shapeFor(o, p);
    const dyn = kind === 'dyn' && !p.fixed;
    const mat = new C.Material(); mat.friction = p.friction; mat.restitution = p.bounce;
    const b = new C.Body({ mass: dyn ? Math.max(.01, +p.mass || 1) : 0, shape, material: mat, linearDamping: .05, angularDamping: .08 });
    v3.copy(off).applyQuaternion(o.quaternion); b.position.set(o.position.x + v3.x, o.position.y + v3.y, o.position.z + v3.z);
    b.quaternion.set(o.quaternion.x, o.quaternion.y, o.quaternion.z, o.quaternion.w);
    b.addEventListener('collide', e => { const other = e.body && e.body.userData && e.body.userData.o; if (other) bumps.push([o, other]); });
    b.userData = { o, off, size, dyn, last: o.position.clone(), lastQ: o.quaternion.clone() };
    world.addBody(b); bodies.set(o, b); return b;
  }
  function removeBody(o) { const b = bodies.get(o); if (b) { world.removeBody(b); bodies.delete(o); } }
  function contactMaterials() {
    // let each pair of bodies use the average of their own friction and bounce
    world.defaultContactMaterial.friction = .4; world.defaultContactMaterial.restitution = .2;
  }
  async function build() {
    const id = ++runId; const any = ctx.things().some(o => P(o));
    if (!any) return;
    try { await load(); } catch (e) { ctx.toast('Physics could not load (no internet?). The world plays without it.', { err: true }); return; }
    if (id !== runId || !ctx.playing) return;
    world = new C.World({ gravity: new C.Vec3(0, -gravity(), 0) }); world.allowSleep = true; contactMaterials();
    world.addEventListener('postStep', () => {});
    groundBody = new C.Body({ mass: 0, shape: new C.Plane() }); groundBody.quaternion.setFromEuler(-Math.PI / 2, 0, 0); groundBody.userData = { o: null }; world.addBody(groundBody);
    for (const o of ctx.things()) {
      if (!o.visible) continue; const p = P(o), r = o.userData.role;
      if (p) addBody(o, 'dyn'); else if (r === 'solid' || r === 'ground') addBody(o, 'static');
    }
    const pl = ctx.rt.RT.player; if (pl) { playerBody = new C.Body({ type: C.Body.KINEMATIC, mass: 0, shape: new C.Box(new C.Vec3(.3, .8, .3)) }); playerBody.userData = { o: pl }; world.addBody(playerBody); }
    // each pair's friction and bounce come from the two materials
    const mats = [...bodies.values()].map(b => b.material);
    for (let i = 0; i < mats.length; i++) for (let j = i; j < mats.length; j++) world.addContactMaterial(new C.ContactMaterial(mats[i], mats[j], { friction: (mats[i].friction + mats[j].friction) / 2, restitution: Math.max(mats[i].restitution, mats[j].restitution) }));
  }
  function teardown() { runId++; world = null; bodies = new Map(); groundBody = null; playerBody = null; bumps = []; handlers.length = 0; }
  bus.on('mode', m => { if (m === 'play') { handlers.length = 0; build(); } else teardown(); });

  bus.on('frame', dt => {
    if (!world || !ctx.playing) return; const RT = ctx.rt.RT;
    // objects that appeared (clones, spawns) or disappeared during play
    for (const o of ctx.things()) { const gone = !o.visible || RT.deleted.has(o); if (gone && bodies.has(o)) removeBody(o); else if (!gone && P(o) && !bodies.has(o)) addBody(o, 'dyn'); }
    for (const [o, b] of bodies) { if (!o.parent) { removeBody(o); continue; }
      // a script moved or turned it (place, glide, teleport): carry the body there and stop it
      const ud = b.userData; if (o.position.distanceToSquared(ud.last) > 1e-8 || 1 - Math.abs(o.quaternion.dot(ud.lastQ)) > 1e-8) {
        v3.copy(ud.off).applyQuaternion(o.quaternion); b.position.set(o.position.x + v3.x, o.position.y + v3.y, o.position.z + v3.z); b.quaternion.set(o.quaternion.x, o.quaternion.y, o.quaternion.z, o.quaternion.w);
        if (ud.dyn && !ud.glide) { b.velocity.set(0, 0, 0); b.angularVelocity.set(0, 0, 0); } b.wakeUp(); } }
    if (playerBody && RT.player) { const p = RT.player.position; playerBody.position.set(p.x, p.y + .8, p.z); }
    if (dt > 0) world.step(1 / 60, Math.min(dt, .1), 8);
    for (const [o, b] of bodies) { if (!b.userData.dyn) continue;
      o.quaternion.set(b.quaternion.x, b.quaternion.y, b.quaternion.z, b.quaternion.w); v3.copy(b.userData.off).applyQuaternion(o.quaternion);
      o.position.set(b.position.x - v3.x, b.position.y - v3.y, b.position.z - v3.z);
      if (o.position.y < -60) { o.visible = false; RT.dirty = true; }
      b.userData.last.copy(o.position); b.userData.lastQ.copy(o.quaternion); }
    for (const [o, b] of bodies) if (!b.userData.dyn) { b.userData.last.copy(o.position); b.userData.lastQ.copy(o.quaternion); }
    if (RT.dirty === false && [...bodies.values()].some(b => b.userData.dyn && b.sleepState === 0)) RT.dirty = true;   // keep the player's colliders following moving solids
    // bump events
    if (bumps.length && handlers.length) { const seen = new Set(); for (const [a, b] of bumps) for (const hd of handlers) {
      const k = hd.id + '|' + a.uuid + '|' + b.uuid; if (seen.has(k)) continue;
      if (match(a, hd.a) && match(b, hd.b)) { seen.add(k); fire(hd, a, b); } } }
    bumps = [];
  });
  const match = (o, n) => n === 'anything' || (n === 'Player' ? o.userData.role === 'player' : o.name === n);
  const handlers = []; const cool = new Map();
  function fire(hd, a, b) { const k = hd.id + a.uuid + b.uuid, now = performance.now(); if (now - (cool.get(k) || 0) < 250) return; cool.set(k, now); try { const r = hd.f(); if (r && r.catch) r.catch(e => ctx.log('error', e.message || e)); } catch (e) { ctx.log('error', e.message || e); } }

  /* ---------- scripting API (blocks and JavaScript) ---------- */
  const body = n => { const o = n === 'Player' ? ctx.rt.RT.player : ctx.byName(n); return o && bodies.get(o); };
  const num = x => (isFinite(+x) ? +x : 0);
  Object.assign(ctx.rt.api, {
    onBump: (a, b, f) => { handlers.push({ id: handlers.length, a: String(a), b: String(b), f }); },
    push: (n, x = 0, y = 0, z = 0) => { const b = body(n); if (!b) return ctx.log('warn', `"${n}" has no physics. Turn on Physics for it in the Inspector.`); b.wakeUp(); b.applyImpulse(new C.Vec3(num(x) * b.mass, num(y) * b.mass, num(z) * b.mass)); },
    setVelocity: (n, x = 0, y = 0, z = 0) => { const b = body(n); if (!b) return; b.wakeUp(); b.velocity.set(num(x), num(y), num(z)); },
    getSpeed: n => { const b = body(n); return b ? +b.velocity.length().toFixed(2) : 0; },
    setGravity: g => { ctx.settings.gravity = num(g); if (world) world.gravity.set(0, -num(g), 0); bodies.forEach(b => b.wakeUp()); },
    physicsOn: (n, on = true) => { const o = ctx.byName(n); if (!o || !world) return; if (on) { o.userData.phys = { ...(o.userData.phys || DEF), on: true }; if (!bodies.has(o)) addBody(o, 'dyn'); } else removeBody(o); },
  });

  /* ---------- blocks ---------- */
  ctx.plus.addBlocks({ id: 'physics', name: 'Physics', colour: '#14b8a6' }, def => {
    def('ph_bump', 'when {obj:A} bumps into {objany:B} {do:DO}', 'hat', ({ f, q, s }) => `onBump(${q(f('A'))}, ${q(f('B'))}, async () => {\n${s('DO')}});\n`);
    def('ph_push', 'push {obj:OBJ} by x {num:X=0} y {num:Y=5} z {num:Z=0}', 'stmt', ({ f, q, v }) => `push(${q(f('OBJ'))}, ${v('X')}, ${v('Y')}, ${v('Z')});\n`);
    def('ph_vel', 'set speed of {obj:OBJ} to x {num:X=0} y {num:Y=0} z {num:Z=3}', 'stmt', ({ f, q, v }) => `setVelocity(${q(f('OBJ'))}, ${v('X')}, ${v('Y')}, ${v('Z')});\n`);
    def('ph_grav', 'set gravity to {num:G=9.8}', 'stmt', ({ v }) => `setGravity(${v('G')});\n`);
    def('ph_on', 'turn physics {dd:W=on|off} for {obj:OBJ}', 'stmt', ({ f, q }) => `physicsOn(${q(f('OBJ'))}, ${f('W') === 'on'});\n`);
    def('ph_speed', 'speed of {obj:OBJ}', 'value', ({ f, q }) => `getSpeed(${q(f('OBJ'))})`, { out: 'Number' });
  });

  /* ---------- Inspector ---------- */
  const row = (label, ...kids) => h('div', { class: 'row' }, h('label', null, label), ...kids);
  function slider(label, key, mn, mx, st, o) {
    const p = P(o); const val = h('span', { class: 'px-val' }, String(p[key]));
    const r = h('input', { type: 'range', min: mn, max: mx, step: st, value: p[key], 'aria-label': label, oninput: () => { val.textContent = r.value; }, onchange: () => ctx.setProp(o, 'phys', { ...p, [key]: +r.value }) });
    return row(label, r, val);
  }
  function section() {
    const o = ctx.getSelected(), root = $('inspector'); if (!o || !root || root.querySelector('.px-sec')) return;
    const p = P(o), on = !!p;
    const body = [row('Physics', h('label', { class: 'px-switch' }, h('input', { type: 'checkbox', checked: on, onchange: e => ctx.setProp(o, 'phys', e.target.checked ? { ...DEF, ...(o.userData.phys || {}), on: true } : { ...(o.userData.phys || DEF), on: false }) }), on ? 'On' : 'Off'))];
    if (on) {
      body.push(row('Moves', h('select', { onchange: e => ctx.setProp(o, 'phys', { ...p, fixed: e.target.value === 'fixed' }) }, h('option', { value: 'free', selected: !p.fixed }, 'Falls and can be pushed'), h('option', { value: 'fixed', selected: p.fixed }, 'Fixed in place'))));
      body.push(row('Shape', h('select', { onchange: e => ctx.setProp(o, 'phys', { ...p, shape: e.target.value }) }, h('option', { value: 'box', selected: p.shape !== 'ball' }, 'Box'), h('option', { value: 'ball', selected: p.shape === 'ball' }, 'Ball (rolls)'))));
      if (!p.fixed) body.push(slider('Mass kg', 'mass', .1, 50, .1, o));
      body.push(slider('Friction', 'friction', 0, 1, .01, o), slider('Bounce', 'bounce', 0, 1, .01, o));
    } else body.push(h('div', { class: 'hint' }, 'Turn on to let this object fall, roll, bounce and be pushed when you press Run.'));
    const g = gravity(); body.push(row('Gravity', h('select', { 'aria-label': 'World gravity', onchange: e => { ctx.settings.gravity = +e.target.value; bus.emit('settings'); bus.emit('changed'); } },
      GRAVITY.map(([n, v]) => h('option', { value: v, selected: Math.abs(v - g) < .01 }, `${n} (${v} m/s²)`)), GRAVITY.some(([, v]) => Math.abs(v - g) < .01) ? null : h('option', { value: g, selected: true }, `Custom (${g})`))));
    const sec = h('div', { class: 'sec px-sec' }, h('h4', null, 'Physics'), h('div', null, ...body));
    const game = [...root.querySelectorAll('.sec')].find(s => /^game$/i.test(s.querySelector('h4')?.firstChild?.textContent?.trim() || ''));
    if (game) game.after(sec); else root.append(sec);
  }
  ['select', 'prop', 'mats', 'added', 'removed', 'project-loaded'].forEach(e => bus.on(e, () => setTimeout(section, 0)));

  ctx.physics = { get world() { return world; }, bodies, load, GRAVITY };
}
