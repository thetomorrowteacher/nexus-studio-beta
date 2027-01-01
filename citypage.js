// Nexus Studio — City page: a 3D cutaway city block under a big title. A time slider runs the day from dawn to night and
// the light follows it: the sun crosses, windows and street lamps come on. Each place is a building with a label and its
// own time ("Bakery · 6 AM"); clicking a label flies into a full scene of that place. The buildings come from the
// student's own Places in Story & World (demo places fill in until there are some). "Save as a page" writes one HTML file
// with pictures of the block at six times of day and a scene for each place, so it works anywhere with no internet.
// Saved in project.lore.city = { title, hour, places: { [entryId]: { time, kind } } }.
import * as THREE from 'three';
import { h } from './ui.js';
import { gfx, pipeline } from './gfx.js';

const TAU = Math.PI * 2, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, t) => a + (b - a) * t;
export const KINDS = {
  bakery: { n: 'Bakery', at: 6, c: '#e9b872', roof: '#b5523b', re: /bak|bread|pastr|cake/i },
  station: { n: 'Station', at: 7, c: '#9aa7b8', roof: '#4a5568', re: /station|train|port|dock|harbou?r|airship|bus/i },
  school: { n: 'School', at: 8, c: '#e0c16a', roof: '#8a4b2d', re: /school|academy|class|college|universit/i },
  market: { n: 'Market', at: 10, c: '#f0a35b', roof: '#2f8f83', re: /market|shop|store|bazaar|stall|mall/i },
  park: { n: 'Park', at: 12, c: '#7fb069', roof: '#4f7a3a', re: /park|garden|grove|square|plaza/i },
  lab: { n: 'Workshop', at: 14, c: '#b7c4d6', roof: '#3d5a80', re: /lab|workshop|factory|forge|studio|garage/i },
  library: { n: 'Library', at: 15, c: '#c7a27c', roof: '#5b3a6e', re: /librar|archive|museum|book/i },
  temple: { n: 'Hall', at: 17, c: '#ddd3c0', roof: '#7a5c3e', re: /temple|church|shrine|hall|council|palace|castle/i },
  diner: { n: 'Diner', at: 19, c: '#e07a6a', roof: '#2d3a5c', re: /diner|cafe|café|restaurant|tavern|inn|kitchen|food/i },
  house: { n: 'Home', at: 21, c: '#d9b99b', roof: '#6b4f3a', re: /house|home|flat|apartment|cottage|den|room/i },
  tower: { n: 'Observatory', at: 22, c: '#a9b4d0', roof: '#34406b', re: /tower|observ|lighthouse|spire|tower/i },
  hospital: { n: 'Clinic', at: 4, c: '#e8eef4', roof: '#c2263c', re: /hospital|clinic|doctor|healer|infirm/i },
};
const DEMO = [['Sunrise Bakery', 'bakery'], ['Cloudline School', 'school'], ['Lantern Market', 'market'], ['Riverside Park', 'park'], ['Old Stone Library', 'library'], ['Night Owl Diner', 'diner'], ['Hilltop Observatory', 'tower'], ['Maker Workshop', 'lab']];
export const fmtHour = x => { const hh = Math.floor(((x % 24) + 24) % 24), mm = Math.round((x - Math.floor(x)) * 60) % 60, ap = hh < 12 ? 'AM' : 'PM', h12 = hh % 12 || 12; return h12 + (mm ? ':' + String(mm).padStart(2, '0') : '') + ' ' + ap; };
export const guessKind = (name, fields = {}) => { const s = name + ' ' + (fields.kind || ''); return (Object.entries(KINDS).find(([, k]) => k.re.test(s)) || ['house'])[0]; };
const esc = t => String(t == null ? '' : t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// sky and light for an hour of the day
const SKY = [[0, '#0b1030'], [5, '#1b2050'], [6.2, '#f3a26b'], [8, '#9fd0f2'], [12, '#8ec9f0'], [16.5, '#a6d2ee'], [18.6, '#ea8a5e'], [19.8, '#3a2f66'], [21, '#0f1438'], [24, '#0b1030']];
function skyAt(hr) { for (let i = 1; i < SKY.length; i++) if (hr <= SKY[i][0]) { const [a, ca] = SKY[i - 1], [b, cb] = SKY[i]; return new THREE.Color(ca).lerp(new THREE.Color(cb), (hr - a) / (b - a)); } return new THREE.Color(SKY[0][1]); }
const dayness = hr => clamp(Math.sin((hr - 6) / 12 * Math.PI) * 1.4, 0, 1);

export function initCityPage(ctx) {
  let renderer = null, fx = null, hour = null, focus = null, yaw = 0, playing = false;
  const reduced = () => (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches) || document.body.classList.contains('motion-off');
  const store = L => { if (!L.city || typeof L.city !== 'object') L.city = {}; if (!L.city.places || typeof L.city.places !== 'object') L.city.places = {}; return L.city; };
  function placesOf(L) { const C = store(L), own = L.entries.filter(e => e.type === 'place').slice(0, 8);
    const list = own.length ? own.map(e => { const kind = (C.places[e.id] && KINDS[C.places[e.id].kind] && C.places[e.id].kind) || guessKind(e.name, e.fields || {}); return { id: e.id, name: e.name, kind, time: C.places[e.id] && isFinite(C.places[e.id].time) ? +C.places[e.id].time : KINDS[kind].at, entry: e }; })
      : DEMO.map(([n, k]) => ({ id: 'demo:' + k, name: n, kind: k, time: C.places['demo:' + k] && isFinite(C.places['demo:' + k].time) ? +C.places['demo:' + k].time : KINDS[k].at, entry: null, demo: true }));
    return { list, demo: !own.length }; }

  /* ---------- the scene ---------- */
  const mat = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: .85, metalness: 0, ...o });
  function strata() { const c = document.createElement('canvas'); c.width = 512; c.height = 64; const g = c.getContext('2d'); [['#5a4030', 0, 14], ['#6e4f38', 14, 18], ['#4b3526', 32, 16], ['#3a2a1f', 48, 16]].forEach(([col, y, hh]) => { g.fillStyle = col; g.fillRect(0, y, 512, hh); });
    g.fillStyle = 'rgba(0,0,0,.18)'; for (let i = 0; i < 160; i++) g.fillRect(Math.random() * 512, 14 + Math.random() * 50, 3, 2); [[80, 30, '#8aa0b6'], [230, 40, '#c97b4a'], [390, 28, '#8aa0b6']].forEach(([x, y, col]) => { g.fillStyle = '#1d1510'; g.beginPath(); g.arc(x, y, 9, 0, TAU); g.fill(); g.fillStyle = col; g.beginPath(); g.arc(x, y, 6.5, 0, TAU); g.fill(); g.fillStyle = '#1d1510'; g.beginPath(); g.arc(x, y, 3.5, 0, TAU); g.fill(); });
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }
  function windows(cols, rows) { const c = document.createElement('canvas'); c.width = 128; c.height = 128; const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, 128, 128);
    for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) { if (Math.random() < .22) continue; g.fillStyle = Math.random() < .5 ? '#ffd58a' : '#ffe9b8'; g.fillRect(8 + i * (112 / cols), 10 + j * (108 / rows), 112 / cols - 12, 108 / rows - 14); } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }

  function build(places) { const scene = new THREE.Scene(), night = [], lamps = [], cars = [], detail = !gfx.classic() && gfx.tier() !== 'light';
    const sun = new THREE.DirectionalLight(0xfff2d6, 2.2); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 12, bottom: -12, near: 1, far: 60 }); scene.add(sun, sun.target);
    const hemi = new THREE.HemisphereLight(0xcfe6ff, 0x3a2c22, .9); scene.add(hemi); const moon = new THREE.DirectionalLight(0x7f9cff, .25); moon.position.set(-8, 14, 6); scene.add(moon);
    // the block, cut open at the front and the right so the ground shows its layers and pipes
    const st = strata(); st.wrapS = THREE.RepeatWrapping; const side = mat('#ffffff', { map: st }), top = mat('#6f8f55'), under = mat('#2a1f18');
    const slab = new THREE.Mesh(new THREE.BoxGeometry(28, 2.4, 17), [side, side, top, under, side, side]); slab.position.set(0, -1.2, -1.5); slab.receiveShadow = true; scene.add(slab);
    const plane = (w, d, c, x, z, y = .012) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat(c)); m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); m.receiveShadow = true; scene.add(m); return m; };
    plane(28, 3.6, '#3b3f4a', 0, 3.6); plane(28, 1.1, '#b9b3a6', 0, 1.25, .02); plane(28, .8, '#b9b3a6', 0, 5.8, .02);
    for (let x = -13; x < 14; x += 2.2) plane(1.1, .14, '#f2e6b0', x, 3.6, .02);
    // street lamps and trees along the pavement
    for (let i = 0; i < 6; i++) { const x = -12 + i * 4.8, pole = new THREE.Mesh(new THREE.CylinderGeometry(.06, .08, 2.2, 8), mat('#2b2f3a')); pole.position.set(x, 1.1, 1.75); pole.castShadow = true; const bulb = new THREE.Mesh(new THREE.SphereGeometry(.17, 12, 8), mat('#fff1c0', { emissive: new THREE.Color('#ffcf70'), emissiveIntensity: 0 })); bulb.position.set(x, 2.25, 1.75); scene.add(pole, bulb); lamps.push(bulb); }
    for (let i = 0; i < 7; i++) { const x = -13 + i * 4.3 + 1.2, tr = new THREE.Group(), trunk = new THREE.Mesh(new THREE.CylinderGeometry(.07, .1, .7, 6), mat('#6b4a2e')), crown = new THREE.Mesh(new THREE.IcosahedronGeometry(.55, 0), mat(i % 2 ? '#4f8a3a' : '#5f9c48', { flatShading: true })); trunk.position.y = .35; crown.position.y = 1; tr.add(trunk, crown); tr.position.set(x, 0, 6.1); tr.traverse(o => { o.castShadow = true; }); scene.add(tr); }
    const lampLight = new THREE.PointLight(0xffc870, 0, 14, 1.6); lampLight.position.set(0, 2.4, 2.6); scene.add(lampLight);
    // cars
    [['#e85d5d', -10, 3.0, 1], ['#4d8fe0', 6, 4.2, -1], ['#f2c14e', 0, 3.0, 1]].forEach(([c, x, z, dir]) => { const car = new THREE.Group(), body = new THREE.Mesh(new THREE.BoxGeometry(1.1, .32, .55), mat(c, { roughness: .4 })), cab = new THREE.Mesh(new THREE.BoxGeometry(.6, .26, .5), mat('#d7e6f5', { roughness: .2 })); body.position.y = .26; cab.position.set(-.05, .52, 0);
      const hl = new THREE.Mesh(new THREE.BoxGeometry(.04, .08, .4), mat('#fff6d0', { emissive: new THREE.Color('#fff0b0'), emissiveIntensity: 0 })); hl.position.set(.56 * dir, .3, 0); car.add(body, cab, hl); car.traverse(o => { o.castShadow = true; }); car.position.set(x, 0, z); car.userData = { dir, speed: 1.4 + Math.random() }; scene.add(car); cars.push(car); lamps.push(hl); });
    // stars
    const sp = new Float32Array(300 * 3); for (let i = 0; i < 300; i++) { const a = Math.random() * TAU, b = Math.random() * .45 + .08, r = 70; sp.set([Math.cos(a) * Math.cos(b) * r, Math.sin(b) * r, Math.sin(a) * Math.cos(b) * r - 20], i * 3); }
    const stars = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(sp, 3)), new THREE.PointsMaterial({ color: 0xffffff, size: .35, transparent: true, opacity: 0, depthWrite: false })); scene.add(stars);
    // buildings: a dollhouse cutaway, open at the front so the inside shows
    const front = [-2.75, 2.75, -8.25, 8.25], back = [-5.5, 5.5, 0, -11], slots = [];
    for (let i = 0; i < 8; i++) slots.push(i % 2 ? { x: back[(i - 1) / 2], z: -6, tall: true } : { x: front[i / 2], z: -1.6, tall: false });
    const groups = [], make = (p, i) => { const K = KINDS[p.kind] || KINDS.house, s = slots[i], w = s.tall ? 4.2 : 4.4, d = s.tall ? 3.6 : 3.4, hh = s.tall ? 4.4 + (i % 3) * .7 : 2.5, g = new THREE.Group(), wall = mat(K.c), inner = mat(new THREE.Color(K.c).multiplyScalar(.75), { emissive: new THREE.Color('#ffb86b'), emissiveIntensity: 0 });
      const box = (bw, bh, bd, m, x, y, z) => { const o = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), m); o.position.set(x, y, z); o.castShadow = true; o.receiveShadow = true; g.add(o); return o; };
      box(w, .14, d, mat('#8a7560'), 0, .07, 0); box(w, hh, .14, inner, 0, hh / 2, -d / 2); box(.14, hh, d, wall, -w / 2, hh / 2, 0); box(.14, hh, d, wall, w / 2, hh / 2, 0);
      if (s.tall) { box(w, .14, d, mat('#8a7560'), 0, hh * .5, 0); const win = windows(4, 3), face = new THREE.Mesh(new THREE.PlaneGeometry(w * .9, hh * .42), new THREE.MeshStandardMaterial({ color: '#2a3550', emissive: new THREE.Color('#ffd58a'), emissiveMap: win, emissiveIntensity: 0, roughness: .3 })); face.position.set(0, hh * .74, d / 2 + .01); g.add(face); night.push(face.material);
        if (detail) { const trim = mat('#5d5a66', { roughness: .6 }); box(w + .1, .22, .16, trim, 0, hh + .11, d / 2 - .08); box(w + .1, .22, .16, trim, 0, hh + .11, -d / 2 + .08); box(.16, .22, d, trim, -w / 2, hh + .11, 0); box(.16, .22, d, trim, w / 2, hh + .11, 0);
          const metal = mat('#9aa3b5', { metalness: .6, roughness: .35 }); box(.7, .4, .5, metal, -w * .22, hh + .2, -d * .15); box(.5, .3, .5, metal, w * .18, hh + .15, d * .1);
          const tank = new THREE.Mesh(new THREE.CylinderGeometry(.32, .32, .7, 14), mat('#7a5a3c')); tank.position.set(w * .28, hh + .55, -d * .25); tank.castShadow = true; g.add(tank);
          for (let k = 0; k < 3; k++) box(w * .92, .05, .12, trim, 0, hh * (.55 + k * .14), d / 2 + .05); } }
      if (p.kind === 'tower') { const dome = new THREE.Mesh(new THREE.SphereGeometry(w * .36, 20, 12, 0, TAU, 0, Math.PI / 2), mat('#d5dcef', { metalness: .4, roughness: .35 })); dome.position.y = hh; dome.castShadow = true; g.add(dome); }
      else if (p.kind === 'park') { g.children.forEach(o => { o.visible = false; }); g.children[0].visible = true; g.children[0].material = mat('#6fae58'); for (let k = 0; k < 3; k++) { const c = new THREE.Mesh(new THREE.IcosahedronGeometry(.6 + k * .1, 0), mat('#4c8a3a', { flatShading: true })); c.position.set(-1.2 + k * 1.2, 1 + (k % 2) * .3, -.4 + (k % 2) * .6); c.castShadow = true; g.add(c); } const f = new THREE.Mesh(new THREE.CylinderGeometry(.5, .6, .3, 16), mat('#9fb3c8')); f.position.set(0, .2, 1); g.add(f); }
      else { const roof = new THREE.Mesh(new THREE.ConeGeometry(Math.hypot(w, d) / 2 * 1.02, 1.1, 4, 1), mat(K.roof, { flatShading: true })); roof.rotation.y = Math.PI / 4; roof.scale.set(1, 1, d / w); roof.position.y = hh + .55; roof.castShadow = true; g.add(roof); }
      // inside: a counter, shelves and a lamp, in the place's colours
      if (p.kind !== 'park') { box(w * .5, .6, .5, mat(K.roof), -.3, .37, .3); box(.5, 1.2, .35, mat('#6b4a2e'), w / 2 - .5, .67, -d / 2 + .3); const lamp = new THREE.Mesh(new THREE.SphereGeometry(.14, 10, 8), mat('#fff1c0', { emissive: new THREE.Color('#ffcf70'), emissiveIntensity: 0 })); lamp.position.set(0, (s.tall ? hh * .5 : hh) - .3, 0); g.add(lamp); lamps.push(lamp);
        const awn = new THREE.Mesh(new THREE.BoxGeometry(w * .96, .06, .7), mat(K.roof)); awn.position.set(0, (s.tall ? hh * .5 : hh) - .05, d / 2 + .3); awn.rotation.x = .25; g.add(awn); }
      night.push(inner); g.position.set(s.x, 0, s.z); g.userData.id = p.id; groups.push(g); scene.add(g); return { p, g, top: new THREE.Vector3(s.x, (s.tall ? hh : hh) + 1.3, s.z + (s.tall ? 0 : .6)), front: new THREE.Vector3(s.x, (s.tall ? hh * .25 : hh * .45), s.z + d / 2) }; };
    const bld = places.map(make);
    // empty lots get unlabelled homes, so the block always looks lived in
    for (let i = places.length; i < 8; i++) make({ id: 'filler' + i, name: '', kind: ['house', 'house', 'diner', 'library'][i % 4], time: 0 }, i);
    const dispose = () => scene.traverse(o => { if (o.geometry) o.geometry.dispose(); const ms = Array.isArray(o.material) ? o.material : o.material ? [o.material] : []; ms.forEach(m => { ['map', 'emissiveMap'].forEach(k => m[k] && m[k].dispose()); m.dispose(); }); });
    function light(hr) { const d = dayness(hr), a = (hr - 6) / 12 * Math.PI; sun.position.set(Math.cos(a) * 22, Math.max(.5, Math.sin(a)) * 20, 10); sun.intensity = 2.6 * d; sun.color.set(d < .5 ? 0xffb27a : 0xfff2d6); hemi.intensity = .25 + .8 * d;
      scene.background = skyAt(((hr % 24) + 24) % 24); moon.intensity = .35 * (1 - d); const n = clamp(1 - d * 1.6, 0, 1); night.forEach(m => { m.emissiveIntensity = n * 1.1; }); lamps.forEach(m => { m.material.emissiveIntensity = n * 2.2; }); lampLight.intensity = n * 14; stars.material.opacity = clamp(1 - d * 3, 0, .9); }
    // a scene shows one place on its own: the other buildings step aside
    const only = id => groups.forEach(g => { g.visible = !id || g.userData.id === id; });
    return { scene, bld, light, cars, dispose, only, sun }; }

  /* ---------- the view ---------- */
  let S = null, raf = 0;
  function view(api) { const L = api.L(), C = store(L), { list, demo } = placesOf(L);
    if (hour == null) hour = isFinite(C.hour) ? +C.hour : 9; if (focus && !list.some(p => p.id === focus)) focus = null;
    if (!renderer) { try { renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.domElement.className = 'cp-cv'; fx = pipeline(renderer, new THREE.Scene(), new THREE.PerspectiveCamera(), { look: 'city', toneMap: true }); } catch (e) { renderer = null; } }
    const title = h('input', { class: 'cp-title', value: C.title || ((ctx.$('proj-name') && ctx.$('proj-name').value) || 'Our city'), maxlength: 60, 'aria-label': 'Page title', onchange: ev => { C.title = ev.target.value.trim().slice(0, 60); api.save(); } });
    if (!renderer) return h('div', { class: 'sy-main wide cp-main' }, h('section', { class: 'sd-card' }, title, h('p', { class: 'hint' }, 'This device cannot draw 3D here, so the city block cannot be shown. The rest of Story & World still works.')));
    if (S) S.dispose(); S = build(list); cancelAnimationFrame(raf);
    const cam = new THREE.PerspectiveCamera(34, 16 / 9, .5, 200);
    // graphics tier: daylight reflections that fade at night, a haze on the far side of the block, glow and depth of field
    fx.setScene(S.scene, cam, S.sun); { const lit = S.light; S.light = hr => { lit(hr); const d = dayness(((hr % 24) + 24) % 24), env = fx.env('day'); S.scene.environment = env; S.scene.environmentIntensity = .12 + .5 * d;
      S.scene.fog = fx.effects() ? (S.scene.fog || new THREE.Fog(0, 34, 92)) : null; if (S.scene.fog) S.scene.fog.color.copy(S.scene.background); }; }
    const stage = h('div', { class: 'cp-stage' }), labels = h('div', { class: 'cp-labels' }); stage.append(renderer.domElement, labels);
    const home = { pos: new THREE.Vector3(0, 15, 31), look: new THREE.Vector3(0, .6, -1.5) }, camPos = home.pos.clone(), camLook = home.look.clone(); let want = null;
    const target = () => { if (!focus) { const r = 32.5; return { pos: new THREE.Vector3(Math.sin(yaw) * r, 15, Math.cos(yaw) * r - 1.5), look: home.look.clone() }; } const b = S.bld.find(x => x.p.id === focus); return { pos: b.front.clone().add(new THREE.Vector3(0, 1.8, 6.2)), look: b.front.clone() }; };
    const clock = h('output', { class: 'cp-clock' }, fmtHour(hour)), slider = h('input', { type: 'range', min: 0, max: 24, step: .25, value: hour, class: 'cp-slider', 'aria-label': 'Time of day', 'aria-valuetext': fmtHour(hour), oninput: ev => { setHour(+ev.target.value); }, onchange: () => { C.hour = hour; api.save(); } });
    const setHour = x => { hour = ((x % 24) + 24) % 24; slider.value = hour; slider.setAttribute('aria-valuetext', fmtHour(hour)); clock.value = fmtHour(hour); S.light(hour); marks(); if (reduced()) frame(); };
    const playBtn = api.btn(playing ? 'Pause' : 'Play the day', () => { playing = !playing; playBtn.textContent = playing ? 'Pause' : 'Play the day'; if (!playing) { C.hour = hour; api.save(); } }, 'Runs the clock so you can watch the light change');
    const chips = list.map(p => { const b = h('button', { type: 'button', class: 'cp-label', 'data-id': p.id, onclick: () => enter(p.id) }, h('b', null, p.name), h('span', null, ' · ' + fmtHour(p.time))); b.setAttribute('aria-label', p.name + ', ' + fmtHour(p.time) + '. Open the scene.'); labels.append(b); return b; });
    const marks = () => chips.forEach((b, i) => { const dt = Math.abs(((list[i].time - hour + 36) % 24) - 12); b.classList.toggle('now', dt < 1); });   // within an hour of its time
    const card = h('div', { class: 'cp-scene', hidden: true, role: 'region', 'aria-live': 'polite' });
    function enter(id) { focus = id; S.only(id); const p = list.find(x => x.id === id); setHour(p.time); want = target(); if (reduced()) { camPos.copy(want.pos); camLook.copy(want.look); want = null; } labels.hidden = true; showCard(p); }
    function leave() { focus = null; S.only(null); want = target(); if (reduced()) { camPos.copy(want.pos); camLook.copy(want.look); want = null; } labels.hidden = false; card.hidden = true; const b = chips.find(c => c.classList.contains('last')); if (b) b.focus(); frame(); }
    function showCard(p) { chips.forEach(c => c.classList.toggle('last', c.dataset.id === p.id)); const e = p.entry, f = (e && e.fields) || {}, K = KINDS[p.kind];
      const timeSel = h('select', { 'aria-label': 'Time at ' + p.name, onchange: ev => { C.places[p.id] = { ...(C.places[p.id] || {}), time: +ev.target.value }; api.save(); p.time = +ev.target.value; chips.find(c => c.dataset.id === p.id).querySelector('span').textContent = ' · ' + fmtHour(p.time); setHour(p.time); } }, Array.from({ length: 48 }, (_, i) => h('option', { value: i / 2, selected: Math.abs(p.time - i / 2) < .01 }, fmtHour(i / 2))));
      const kindSel = h('select', { 'aria-label': 'Building for ' + p.name, onchange: ev => { C.places[p.id] = { ...(C.places[p.id] || {}), kind: ev.target.value }; api.save(); api.draw(); } }, Object.entries(KINDS).map(([k, v]) => h('option', { value: k, selected: p.kind === k }, v.n)));
      const sum = e ? String(ctx.rich ? ctx.rich.plain(e.body || '') : e.body || '').replace(/\[\[([^\]\n]+)\]\]/g, '$1').trim().split(/(?<=[.!?])\s/)[0] : '';
      card.replaceChildren(h('div', { class: 'cp-scene-head' }, h('h3', null, p.name), h('span', { class: 'cp-at' }, K.n + ' · ' + fmtHour(p.time))),
        sum ? h('p', null, sum.slice(0, 220)) : p.demo ? h('p', { class: 'hint' }, 'A demo place. Add Places in Story & World and they become buildings on this block.') : null,
        f.feel ? h('p', null, h('b', null, 'Mood: '), f.feel) : null, f.who ? h('p', null, h('b', null, 'Who is here: '), f.who) : null,
        h('div', { class: 'cp-row' }, h('label', null, 'Time ', timeSel), h('label', null, 'Building ', kindSel)),
        h('div', { class: 'btns' }, api.btn('← Back to the block', leave, null, 'primary'), e ? api.btn('Open in Story & World', () => api.go(e.id)) : null));
      card.hidden = false; requestAnimationFrame(() => card.querySelector('.primary').focus()); }
    card.addEventListener('keydown', k => { if (k.key === 'Escape') { k.stopPropagation(); leave(); } });
    // drag to turn the block (not inside a scene)
    let dr = null; renderer.domElement.onpointerdown = ev => { if (focus) return; dr = { x: ev.clientX, y0: yaw }; renderer.domElement.setPointerCapture(ev.pointerId); };
    renderer.domElement.onpointermove = ev => { if (!dr) return; yaw = clamp(dr.y0 - (ev.clientX - dr.x) / 300, -.7, .7); want = target(); if (reduced()) { camPos.copy(want.pos); camLook.copy(want.look); want = null; frame(); } };
    renderer.domElement.onpointerup = () => { dr = null; };
    renderer.domElement.tabIndex = 0; renderer.domElement.setAttribute('role', 'img'); renderer.domElement.setAttribute('aria-label', 'A 3D city block at ' + fmtHour(hour) + '. Drag or use the arrow keys to turn it. The labels open each place.');
    renderer.domElement.onkeydown = k => { if (focus) return; if (k.key === 'ArrowLeft' || k.key === 'ArrowRight') { k.preventDefault(); yaw = clamp(yaw + (k.key === 'ArrowLeft' ? .1 : -.1), -.7, .7); want = target(); if (reduced()) { camPos.copy(want.pos); camLook.copy(want.look); want = null; frame(); } } };
    const v3 = new THREE.Vector3();
    function size() { const w = Math.max(320, stage.clientWidth || 900), hh = Math.round(Math.min(w * .5, Math.max(280, innerHeight - 350))); renderer.setPixelRatio(gfx.pixelRatio()); renderer.setSize(w, hh, true); fx.setSize(w, hh); cam.aspect = w / hh; cam.updateProjectionMatrix(); }
    function frame() { cam.position.copy(camPos); cam.lookAt(camLook); const fb = focus && S.bld.find(x => x.p.id === focus); fx.setFocus(fb && !want ? camPos.distanceTo(fb.front) : null); fx.render(1 / 60); const W = renderer.domElement.clientWidth, H = renderer.domElement.clientHeight;
      if (!labels.hidden) S.bld.forEach((b, i) => { v3.copy(b.top).project(cam); const el = chips[i]; el.style.transform = 'translate(-50%,-100%) translate(' + ((v3.x + 1) / 2 * W).toFixed(1) + 'px,' + ((1 - v3.y) / 2 * H).toFixed(1) + 'px)'; el.style.zIndex = String(1000 - Math.round(v3.z * 500)); }); }
    let last = performance.now();
    function tick(now) { if (!stage.isConnected && started) { playing = false; ro.disconnect(); return; } const dt = Math.min(.05, (now - last) / 1000); last = now; started = true;
      if (playing) setHour(hour + dt * 1.2);
      if (want) { const k = 1 - Math.pow(.02, dt); camPos.lerp(want.pos, k); camLook.lerp(want.look, k); if (camPos.distanceTo(want.pos) < .02) want = null; }
      if (!reduced()) S.cars.forEach(c => { c.position.x += c.userData.dir * c.userData.speed * dt; if (c.position.x > 14) c.position.x = -14; if (c.position.x < -14) c.position.x = 14; c.rotation.y = c.userData.dir > 0 ? 0 : Math.PI; });
      if (!reduced() || want || playing) frame(); raf = requestAnimationFrame(tick); }
    let started = false;
    const ro = new ResizeObserver(() => { size(); frame(); }); ro.observe(stage);
    requestAnimationFrame(() => { size(); S.light(hour); marks(); if (focus) { const p = list.find(x => x.id === focus); S.only(focus); want = target(); camPos.copy(want.pos); camLook.copy(want.look); want = null; labels.hidden = true; showCard(p); } frame(); raf = requestAnimationFrame(tick); });

    const exportBtn = api.btn('Save as a page', () => exportPage(C, list, title.value), 'One HTML file with the block at six times of day and a scene for each place. It stays on your device.', 'primary');
    return h('div', { class: 'sy-main wide cp-main' }, h('section', { class: 'sd-card' },
      h('div', { class: 'sd-line' }, h('h4', null, 'City page'), h('span', { class: 'hint' }, demo ? 'These are demo places. Add Places in Story & World and each one becomes a building here.' : 'Each of your Places is a building. Click a label to step inside.'), h('span', { class: 'st-spacer' }), exportBtn),
      title, h('div', { class: 'cp-time' }, h('span', { 'aria-hidden': 'true' }, '☀'), slider, h('span', { 'aria-hidden': 'true' }, '☾'), clock, playBtn), h('div', { class: 'cp-wrap' }, stage, card)));

    /* ---------- one HTML file: six times of day and a scene per place ---------- */
    async function exportPage(C, list, ttl) { ctx.toast('Drawing the page… this takes a moment.'); const was = { hour, focus, pr: renderer.getPixelRatio(), w: renderer.domElement.width, h: renderer.domElement.height, yaw, playing }; playing = false;
      const W = 1280, H = 720; renderer.setPixelRatio(1); renderer.setSize(W, H, false); fx.setSize(W, H); fx.setFocus(null); cam.aspect = W / H; cam.updateProjectionMatrix(); yaw = 0;
      const snap = () => renderer.domElement.toDataURL('image/jpeg', .82), times = [6, 9, 12, 16, 19, 22], shots = [];
      focus = null; S.only(null); const t0 = target(); cam.position.copy(t0.pos); cam.lookAt(t0.look);
      for (const t of times) { S.light(t); fx.render(1 / 60); shots.push({ t, src: snap() }); await new Promise(r => setTimeout(r, 0)); }
      const pins = S.bld.map(b => { v3.copy(b.top).project(cam); return { x: (v3.x + 1) / 2 * 100, y: (1 - v3.y) / 2 * 100 }; });
      const scenes = []; for (const b of S.bld) { focus = b.p.id; S.only(focus); const t = target(); cam.position.copy(t.pos); cam.lookAt(t.look); S.light(b.p.time); fx.setFocus(t.pos.distanceTo(b.front)); fx.render(1 / 60); scenes.push(snap()); await new Promise(r => setTimeout(r, 0)); }
      fx.setFocus(null); focus = was.focus; S.only(focus); yaw = was.yaw; hour = was.hour; S.light(hour); renderer.setPixelRatio(was.pr); size(); frame();
      const sum = p => (p.entry ? String(ctx.rich ? ctx.rich.plain(p.entry.body || '') : p.entry.body || '').replace(/\[\[([^\]\n]+)\]\]/g, '$1').trim().slice(0, 400) : '');
      const html = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(ttl)}</title><style>
body{margin:0;font:16px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif;background:#0b1020;color:#eef2ff}main{max-width:1280px;margin:0 auto;padding:24px}h1{font-size:clamp(32px,6vw,64px);margin:.2em 0 .4em;letter-spacing:-.02em;text-align:center}
.block{position:relative;border-radius:14px;overflow:hidden;aspect-ratio:16/9;background:#000}.block img{position:absolute;inset:0;width:100%;height:100%;opacity:0;transition:opacity .5s}.block img.on{opacity:1}
.pin{position:absolute;transform:translate(-50%,-100%);background:rgba(8,12,28,.82);color:#fff;border:1px solid rgba(255,255,255,.35);border-radius:99px;padding:4px 12px;font:600 14px system-ui,sans-serif;cursor:pointer;white-space:nowrap}.pin:focus-visible,button:focus-visible,input:focus-visible{outline:3px solid #3de0ff;outline-offset:2px}
.time{display:flex;gap:12px;align-items:center;margin:14px 0}.time input{flex:1}.time output{min-width:6em;font-weight:700}
dialog{max-width:min(900px,94vw);border:0;border-radius:14px;padding:0;background:#11172c;color:#eef2ff}dialog img{display:block;width:100%}dialog div{padding:16px 20px}dialog button{font:inherit;padding:6px 14px;border-radius:8px;border:1px solid #3a4a85;background:#1c2752;color:#fff;cursor:pointer}
@media (prefers-reduced-motion:reduce){.block img{transition:none}}</style></head><body><main><h1>${esc(ttl)}</h1>
<div class="block" id="block">${shots.map((s, i) => `<img src="${s.src}" alt="${esc(ttl)} at ${fmtHour(s.t)}" data-t="${s.t}"${i === 1 ? ' class="on"' : ''}>`).join('')}
${list.map((p, i) => `<button class="pin" style="left:${pins[i].x.toFixed(2)}%;top:${pins[i].y.toFixed(2)}%" data-i="${i}">${esc(p.name)} · ${fmtHour(p.time)}</button>`).join('')}</div>
<div class="time"><label for="tm">Time of day</label><input id="tm" type="range" min="0" max="${times.length - 1}" step="1" value="1"><output id="out">${fmtHour(times[1])}</output></div>
${list.map((p, i) => `<dialog id="d${i}" aria-label="${esc(p.name)}"><img src="${scenes[i]}" alt="${esc(p.name)} at ${fmtHour(p.time)}"><div><h2>${esc(p.name)} · ${fmtHour(p.time)}</h2>${sum(p) ? `<p>${esc(sum(p))}</p>` : ''}${p.entry && p.entry.fields && p.entry.fields.feel ? `<p><b>Mood:</b> ${esc(p.entry.fields.feel)}</p>` : ''}<button data-close>Back to the block</button></div></dialog>`).join('')}
</main><script>
const imgs=[...document.querySelectorAll('.block img')],tm=document.getElementById('tm'),out=document.getElementById('out'),T=${JSON.stringify(times.map(fmtHour))};
tm.oninput=()=>{imgs.forEach((im,i)=>im.classList.toggle('on',i==tm.value));out.textContent=T[tm.value]};
document.querySelectorAll('.pin').forEach(b=>b.onclick=()=>document.getElementById('d'+b.dataset.i).showModal());
document.querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>b.closest('dialog').close());
</script></body></html>`;
      const base = (ttl || 'city').replace(/[^\w -]+/g, '').trim().replace(/\s+/g, '-').toLowerCase() || 'city';
      if (await ctx.download(base + '-city.html', new Blob([html], { type: 'text/html' }))) ctx.toast('City page saved to your device. It is not on the web; publishing needs your teacher’s approval.'); }
  }

  ctx.cityPage = { view, KINDS, fmtHour, guessKind, places: () => placesOf(ctx.project.lore || { entries: [] }).list };
}
