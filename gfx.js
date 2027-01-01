// Nexus Studio — graphics engine. One place that decides how good 3D can look on this device and draws it that way.
// Quality tiers: high, medium, light. Auto picks one from the device, then steps down (never up) if frames run slow.
// ?gfx=high|medium|light in the address forces a tier for this visit; the Settings choice is kept per browser.
// Classic 3D look (kept per browser) turns every effect off and draws 3D the way Nexus always has.
// What a tier adds: an image-based studio light in Nexus colours for reflections, filmic tone mapping, a colour
// grade per studio (shadows lean violet, highlights lean cyan or gold), glow on bright things, depth fog, soft
// ambient occlusion in corners (high), depth of field when a scene asks for it (high) and a short light trail on
// fast camera moves (high, never with reduced motion). Post effects only draw on 3D views: 2D canvases are untouched.
// Addons come from the page's own import map (three/addons/), loaded the first time a tier needs them.
import * as THREE from 'three';

const ls = { get: k => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* private mode */ } } };
const ss = { get: k => { try { return sessionStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { sessionStorage.setItem(k, v); } catch (e) { /* ignore */ } } };
const TIERS = ['light', 'medium', 'high'], NAMES = { high: 'High', medium: 'Medium', light: 'Light' };
const urlTier = (() => { try { const v = new URLSearchParams(location.search).get('gfx'); return TIERS.includes(v) ? v : null; } catch (e) { return null; } })();
const listeners = new Set(); const emit = why => listeners.forEach(f => { try { f(why); } catch (e) { /* a view went away */ } });

function guessTier() {
  const n = navigator.hardwareConcurrency || 4, mem = navigator.deviceMemory, small = Math.min(screen.width || 1366, screen.height || 768) < 600;
  const touch = matchMedia('(pointer: coarse)').matches;
  if (n <= 2 || (mem && mem <= 2)) return 'light';
  if (small || (touch && n < 8)) return 'medium';
  if (n >= 8 && (!mem || mem >= 8)) return 'high';
  return 'medium';
}
let autoTier = TIERS.includes(ss.get('nexus.gfx.auto')) ? ss.get('nexus.gfx.auto') : guessTier();
const saved = () => { const v = ls.get('nexus.gfx.tier'); return TIERS.includes(v) ? v : 'auto'; };
const lowPower = () => document.body && document.body.classList.contains('lowfx');
export const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches || (document.body && document.body.classList.contains('motion-off'));

// Nexus colours, read from the live skin so a PFLX Reality Warp or a skin change re-tints the 3D grade and studio light
const DEF = { ac: '#3de0ff', vi: '#a78bfa', go: '#ffb547', void: '#0a1024' };
const probe = document.createElement('canvas').getContext('2d');
function cssColor(name, fb) {
  try { const v = getComputedStyle(document.documentElement).getPropertyValue('--' + name).trim(); if (!v) return new THREE.Color(fb);
    probe.fillStyle = '#000001'; probe.fillStyle = v; const out = probe.fillStyle; if (out === '#000001') return new THREE.Color(fb);
    const c = new THREE.Color(); c.setStyle(out); return c; } catch (e) { return new THREE.Color(fb); }
}
let pal = null, palKey = '';
function readPalette() { const p = {}; for (const k in DEF) p[k] = cssColor(k, DEF[k]); const key = Object.values(p).map(c => c.getHexString()).join(''); const changed = key !== palKey; pal = p; palKey = key; return changed; }
const palette = () => pal || (readPalette(), pal);

let watching = false;
function watch() {
  if (watching || !document.body) return; watching = true;
  let t = 0; const later = () => { clearTimeout(t); t = setTimeout(() => { if (readPalette()) emit('palette'); }, 120); };
  new MutationObserver(later).observe(document.documentElement, { attributes: true, attributeFilter: ['data-skin', 'data-warp', 'data-theme', 'style', 'class'] });
  let was = lowPower() + ':' + reducedMotion();
  new MutationObserver(() => { const now = lowPower() + ':' + reducedMotion(); if (now !== was) { was = now; emit('tier'); } }).observe(document.body, { attributes: true, attributeFilter: ['class'] });
}

export const gfx = {
  TIERS, NAMES,
  // the tier in force: Low power always means light; then ?gfx=, then the Settings choice, then the device's own
  tier: () => lowPower() ? 'light' : urlTier || (saved() !== 'auto' ? saved() : autoTier),
  choice: () => urlTier ? 'url' : saved(),
  setTier(v) { ls.set('nexus.gfx.tier', TIERS.includes(v) ? v : 'auto'); emit('tier'); },
  classic: () => ls.get('nexus.gfx.classic') === '1',
  setClassic(on) { ls.set('nexus.gfx.classic', on ? '1' : '0'); emit('classic'); },
  pixelRatio: () => { const d = devicePixelRatio || 1, t = gfx.tier(); return gfx.classic() ? Math.min(2, d) : t === 'high' ? Math.min(2, d) : t === 'medium' ? Math.min(1.5, d) : 1; },
  shadowSize: () => gfx.classic() ? 2048 : ({ high: 4096, medium: 2048, light: 1024 })[gfx.tier()],
  on(fn) { watch(); listeners.add(fn); return () => listeners.delete(fn); },
  palette, notify: null,
};

/* ---------- frame watch: auto tier steps down when frames stay slow ---------- */
let fw = [], fwAt = 0, cool = 0;
function sample(ms) {
  if (urlTier || saved() !== 'auto' || lowPower() || gfx.classic() || document.hidden || ms > 250) return;
  fw.push(ms); if (fw.length < 120) return;
  const avg = fw.reduce((a, b) => a + b, 0) / fw.length; fw = [];
  const now = performance.now(); if (now < cool) return;
  if (avg > 30 && autoTier !== 'light') {
    autoTier = TIERS[TIERS.indexOf(autoTier) - 1]; ss.set('nexus.gfx.auto', autoTier); cool = now + 8000; emit('tier');
    if (gfx.notify) gfx.notify('3D quality moved to ' + NAMES[autoTier] + ' so things stay smooth. You can choose a level in Settings.');
  }
}

/* ---------- the Nexus studio light: an image-based light made from a small scene in Nexus colours ---------- */
const envCache = new WeakMap();
function gradientSphere(top, mid, bot) {
  return new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false,
    uniforms: { top: { value: top }, mid: { value: mid }, bot: { value: bot } },
    vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: 'uniform vec3 top; uniform vec3 mid; uniform vec3 bot; varying vec3 vP; void main(){ float y = normalize(vP).y; vec3 c = y > 0.0 ? mix(mid, top, smoothstep(0.0, 0.9, y)) : mix(mid, bot, smoothstep(0.0, 0.6, -y)); gl_FragColor = vec4(c, 1.0); }' }));
}
function panel(s, color, gain, pos, w, hh) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, hh), new THREE.MeshBasicMaterial({ color: color.clone().multiplyScalar(gain), side: THREE.DoubleSide, toneMapped: false })); m.position.copy(pos); m.lookAt(0, 0, 0); s.add(m); }
function envScene(kind) {
  const p = palette(), s = new THREE.Scene(), W = new THREE.Color(1, 1, 1);
  if (kind === 'day' || kind === 'dusk') {
    const sky = kind === 'day' ? new THREE.Color(.55, .75, 1) : new THREE.Color(1, .55, .4), ground = kind === 'day' ? new THREE.Color(.32, .3, .26) : new THREE.Color(.22, .15, .2);
    s.add(gradientSphere(sky.clone().multiplyScalar(1.1), sky.clone().lerp(W, .5), ground));
    panel(s, kind === 'day' ? new THREE.Color(1, .96, .88) : new THREE.Color(1, .7, .45), 14, new THREE.Vector3(4, 7, 3), 2.2, 2.2);
    return s;
  }
  // Nexus studio: navy floor and walls, violet ceiling glow, a soft white key, a cyan strip and a violet rim light
  s.add(gradientSphere(p.vi.clone().multiplyScalar(.35), p.void.clone().lerp(p.vi, .18).multiplyScalar(1.4), p.void.clone().multiplyScalar(.6)));
  panel(s, W, 5, new THREE.Vector3(0, 8, 3), 6, 3);                 // key, above and in front
  panel(s, p.ac, 3.2, new THREE.Vector3(-8, 1.5, 0), 1, 7);          // cyan strip on the left
  panel(s, p.vi, 2.6, new THREE.Vector3(7, 2, -5), 3, 5);            // violet rim behind on the right
  panel(s, W, 1.2, new THREE.Vector3(5, 1, 7), 3, 2);                // low fill in front
  return s;
}
export function envMap(renderer, kind = 'nexus') {
  let c = envCache.get(renderer); if (!c) { c = { pm: new THREE.PMREMGenerator(renderer), maps: {} }; envCache.set(renderer, c); }
  const key = kind + ':' + palKey; if (c.maps[key]) return c.maps[key];
  for (const k in c.maps) if (k.startsWith(kind + ':')) { c.maps[k].dispose(); delete c.maps[k]; }
  const s = envScene(kind), rt = c.pm.fromScene(s, .035); s.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
  return (c.maps[key] = rt.texture);
}

/* ---------- studio looks: how each place is graded ---------- */
export const LOOKS = {
  games: { bloom: [.5, .45, .85], sat: 1.08, con: 1.05, tint: .1, lo: 'vi', hi: 'ac', vig: .26, fog: .0045, ao: .85, aoR: .9, exp: 1 },
  world: { bloom: [.28, .5, .9], sat: 1.06, con: 1.04, tint: .07, lo: 'vi', hi: 'go', vig: .22, fog: 0, ao: .8, aoR: .5, exp: 1.05 },
  city: { bloom: [.7, .55, .78], sat: 1.1, con: 1.06, tint: .08, lo: 'vi', hi: 'go', vig: .3, fog: 0, ao: 1, aoR: .6, exp: 1.12 },
  art: { bloom: [.16, .4, .95], sat: 1, con: 1.02, tint: .03, lo: 'vi', hi: 'ac', vig: 0, fog: 0, ao: .6, aoR: .4, exp: 1 },
};

const GradeShader = {
  uniforms: { tDiffuse: { value: null }, lo: { value: new THREE.Vector3() }, hi: { value: new THREE.Vector3() }, sat: { value: 1 }, con: { value: 1 }, vig: { value: 0 }, aspect: { value: 1 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform vec3 lo; uniform vec3 hi; uniform float sat; uniform float con; uniform float vig; uniform float aspect; varying vec2 vUv;
    void main(){ vec4 c = texture2D(tDiffuse, vUv); vec3 col = c.rgb; float l = dot(col, vec3(.2126, .7152, .0722));
      col = mix(vec3(l), col, sat); col = (col - .5) * con + .5;
      col += lo * (1.0 - smoothstep(.0, .5, l)) + hi * smoothstep(.5, 1.0, l);
      vec2 d = (vUv - .5) * vec2(aspect, 1.0) / max(aspect, 1.0); col *= 1.0 - vig * smoothstep(.3, .78, length(d));
      gl_FragColor = vec4(clamp(col, 0.0, 1.0), c.a); }`,
};
const tintOf = (c, amt) => { const l = c.r * .2126 + c.g * .7152 + c.b * .0722; return new THREE.Vector3((c.r - l) * amt, (c.g - l) * amt, (c.b - l) * amt); };

let mods = null, loading = null;
function loadMods() {
  if (mods) return Promise.resolve(mods); if (loading) return loading;
  const A = n => import('three/addons/postprocessing/' + n + '.js');
  loading = Promise.all([A('EffectComposer'), A('RenderPass'), A('UnrealBloomPass'), A('OutputPass'), A('ShaderPass'), A('GTAOPass'), A('BokehPass'), A('AfterimagePass')])
    .then(m => (mods = Object.assign({}, ...m))).catch(e => { console.warn('Graphics effects could not load; 3D keeps its plain look.', e); loading = null; return null; });
  return loading;
}

/* ---------- a pipeline: one per 3D view ----------
   opts: look, exclude() -> objects to keep out of ambient occlusion, active() -> false draws plainly (view hidden),
   toneMap (set ACES while effects are on), watch (sample frame times for the auto tier), sun (a DirectionalLight whose
   shadow map follows the tier) */
export function pipeline(renderer, scene, camera, o = {}) {
  let look = o.look || 'games', comp = null, P = {}, builtKey = '', w = 0, hh = 0, focusD = null, last = 0, helpers = [], hf = 0;
  const base = { tm: renderer.toneMapping, exp: renderer.toneMappingExposure };
  const camPrev = new THREE.Vector3(), qPrev = new THREE.Quaternion(); let trail = 0;
  function free() { if (!comp) return; comp.passes.forEach(p => p.dispose && p.dispose()); comp.renderTarget1.dispose(); comp.renderTarget2.dispose(); comp = null; P = {}; builtKey = ''; }
  function shadows() { if (!o.sun) return; const s = gfx.shadowSize(); if (o.sun.shadow.mapSize.x !== s) { o.sun.shadow.mapSize.set(s, s); if (o.sun.shadow.map) { o.sun.shadow.map.dispose(); o.sun.shadow.map = null; } } }
  function grade() { if (!P.grade) return; const L = LOOKS[look] || LOOKS.games, p = palette(), u = P.grade.uniforms;
    u.lo.value.copy(tintOf(p[L.lo], L.tint)); u.hi.value.copy(tintOf(p[L.hi], L.tint * .7)); u.sat.value = L.sat; u.con.value = L.con; u.vig.value = L.vig; u.aspect.value = w / Math.max(1, hh); }
  function configure() {
    const t = gfx.tier(), cl = gfx.classic(), L = LOOKS[look] || LOOKS.games;
    const pr = gfx.pixelRatio(); if (renderer.getPixelRatio() !== pr) renderer.setPixelRatio(pr);
    shadows();
    if (o.toneMap) { renderer.toneMapping = cl ? base.tm : THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = cl ? base.exp : base.exp * L.exp; }
    if (cl || t === 'light') { free(); return; }
    if (!mods) { loadMods().then(m => m && configure()); return; }
    const key = t + ':' + look; if (key === builtKey && comp) { comp.setPixelRatio(pr); grade(); return; }
    free(); const M = mods, size = renderer.getDrawingBufferSize(new THREE.Vector2());
    const rt = new THREE.WebGLRenderTarget(size.x || 2, size.y || 2, { type: THREE.HalfFloatType, samples: t === 'high' ? 4 : 2 });
    comp = new M.EffectComposer(renderer, rt); comp.setPixelRatio(pr); comp.setSize(w || 2, hh || 2);
    comp.addPass(new M.RenderPass(scene, camera));
    if (t === 'high') {
      const ao = new M.GTAOPass(scene, camera, w || 2, hh || 2); ao.blendIntensity = L.ao; ao.updateGtaoMaterial({ radius: L.aoR, distanceExponent: 1.4, thickness: 1, scale: 1, samples: 12 });
      const run = ao.render.bind(ao);   // helpers, lines, stars and the move gizmo stay out of the corner shading
      ao.render = (...a) => { if (hf-- <= 0) { hf = 45; helpers = []; scene.traverse(x => { if ((x.isLine || x.isPoints || x.isSprite || x.userData.noAO) && x.visible) helpers.push(x); }); if (o.exclude) helpers.push(...o.exclude().filter(Boolean)); }
        const hid = helpers.filter(x => x.visible); hid.forEach(x => { x.visible = false; }); try { run(...a); } finally { hid.forEach(x => { x.visible = true; }); } };
      comp.addPass(ao); P.ao = ao;
      const dof = new M.BokehPass(scene, camera, { focus: 10, aperture: .0012, maxblur: .006 }); dof.enabled = false; comp.addPass(dof); P.dof = dof;
    }
    const [bs, br, bt] = L.bloom; P.bloom = new M.UnrealBloomPass(new THREE.Vector2(w || 2, hh || 2), t === 'high' ? bs : bs * .8, br, bt); comp.addPass(P.bloom);
    if (t === 'high') { P.trail = new M.AfterimagePass(0); comp.addPass(P.trail); }
    comp.addPass(new M.OutputPass());
    P.grade = new M.ShaderPass(GradeShader); comp.addPass(P.grade);
    builtKey = key; grade();
  }
  const off = gfx.on(configure); configure();
  const api = {
    get look() { return look; },
    // a view that rebuilds its scene hands the new one over; the effects are rebuilt around it
    setScene(sc, cam, sun) { scene = sc; camera = cam || camera; if (sun) o.sun = sun; free(); configure(); },
    setLook(l) { if (l !== look) { look = l; configure(); } },
    setSize(W, H) { w = W; hh = H; if (comp) { comp.setSize(W, H); grade(); } },
    // depth of field (high tier only): a distance in world units keeps that distance sharp; null turns it off
    setFocus(d) { focusD = d; },
    effects: () => !!comp,
    fog: () => (gfx.classic() || gfx.tier() === 'light') ? 0 : (LOOKS[look] || LOOKS.games).fog,
    env: kind => (gfx.classic() ? null : envMap(renderer, kind)),
    render(dt) {
      const now = performance.now(); if (o.watch && last) sample(now - last); last = now;
      if (!comp || (renderer.xr && renderer.xr.isPresenting) || (o.active && !o.active())) { renderer.render(scene, camera); return; }
      if (P.dof) { const on = focusD != null; P.dof.enabled = on; if (on) { P.dof.uniforms.focus.value = focusD; P.dof.uniforms.aperture.value = .0012; } }
      if (P.trail) { // a short light trail only while the camera swings quickly
        const mv = camera.getWorldPosition(new THREE.Vector3()), q = camera.getWorldQuaternion(new THREE.Quaternion());
        const speed = (mv.distanceTo(camPrev) + 4 * q.angleTo(qPrev)) / Math.max(.008, dt || .016); camPrev.copy(mv); qPrev.copy(q);
        const want = reducedMotion() ? 0 : Math.min(.5, Math.max(0, (speed - 6) * .03)); trail += (want - trail) * .25;
        P.trail.uniforms.damp.value = trail < .02 ? 0 : trail; }
      comp.render(dt);
    },
    dispose() { off(); free(); },
  };
  return api;
}
