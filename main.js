// Nexus Media Production Studio — core: renderer, scene, objects, selection, undo, import registration, main loop.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { TransformControls } from 'three/addons/controls/TransformControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { gfx, pipeline } from './gfx.js';
import { clone as skClone } from 'three/addons/utils/SkeletonUtils.js';
import { ASSETS } from './assets.js';
import { createRuntime } from './runtime.js';
import { importFiles } from './importers.js';
import { buildUI } from './ui.js';
import { initProject } from './project.js';
import { initCollab } from './collab.js';
import { initVibe } from './vibe-ui.js';
import { initChrome } from './chrome.js';
import { initTinker } from './tinker.js';
import { initSketch } from './sketch.js';
import { initStories } from './stories.js';
import { initLearn } from './learn.js';
import { initBuildMap } from './buildmap.js';
import { initXR } from './xr.js';
import { initMenus } from './menus.js';
import { initBoard } from './board.js';
import { initMobile } from './mobile.js';
import { initDock } from './dock.js';
import { initHome } from './home.js';
import { initStudios } from './studios.js';
import { initFx } from './fx.js';
import { initSound } from './sound.js';
import { initVideo } from './video.js';
import { initArt } from './art.js';
import { initStory, TYPES as STORY_TYPES } from './story.js';
import { initLoreKit } from './lore.js';
import { initWorlds } from './worlds.js';
import { initReader } from './reader.js';
import { initMission } from './mission.js';
import { initAtlas } from './atlas.js';
import { initCalendar } from './calendar.js';
import { initTerrain } from './terrain3d.js';
import { initConstellation } from './constellation.js';
import { initArg } from './arg.js';
import { initCollage } from './collage.js';
import { initTextAnim } from './textanim.js';
import { initGenre } from './genre.js';
import { initWorldHub } from './worldhub.js';
import { initBook3d } from './book3d.js';
import { initWorldMap } from './worldmap.js';
import { initMotionPath } from './mpath.js';
import { initStoryboard } from './storyboard.js';
import { initScript } from './script.js';
import { initCharacter } from './character.js';
import { initArcade } from './arcade.js';
import { initDesign } from './design.js';
import { initCommands } from './commands.js';
import { initLibrary } from './library.js';
import { initTools } from './tools.js';
import { initPreProd } from './preprod.js';
import { initPostProd } from './postprod.js';
import { initAcademy } from './academy.js';
import { initDeepLink } from './deeplink.js';
import { initGame2d } from './game2d.js';
import { initParallax } from './parallax.js';
import { initGameMap } from './gamemap.js';
import { initGameBehaviours } from './gamebeh.js';
import { initTypedRules } from './typedrules.js';
import { initDecks } from './decks.js';
import { initResults } from './results.js';
import { initVars } from './vars.js';
import { initLinks } from './links.js';
import { initRecover } from './recover.js';
import { initRename } from './rename.js';
import { initBundles } from './bundles.js';
import { initObjScript } from './objscript.js';
import { initPlayable } from './playable.js';
import { initChiptune } from './chiptune.js';
import { initPlaytest } from './playtest.js';
import { initScreenplay } from './screenplay.js';
import { initBible } from './bible.js';
import { initWritingRoom } from './writingroom.js';
import { initCompile } from './compile.js';
import { initMotion } from './motion.js';
import { initRig } from './rig.js';
import { initSmart, SMART, layout as smartLayout, drawParts } from './smart.js';
import { initMediaPacks, MORE_SMART } from './packs-media.js';
import { initSoundPacks } from './packs-sound.js';
import { initWorldPacks } from './packs-world.js';
import { initGrade } from './grade.js';
import { initCut } from './cutmode.js';
import { initModifiers } from './modifiers.js';
import { initSculpt } from './sculpt.js';
import { initParts } from './parts.js';
import { initDepthStage } from './depthstage.js';
import { initKitbash } from './kitbash.js';
import { initSheets } from './sheets.js';
import { initWriting2 } from './writing2.js';
import { initStoryLoop } from './storyloop.js';
import { initMapBuilder } from './mapbuilder.js';
import { initCityPage } from './citypage.js';
import { initCampaign } from './campaign.js';
import { initRichText } from './richtext.js';
import { initPrompts } from './prompts.js';
import { initVectorize } from './vectorize.js';
import { initPhotoEdits } from './photoedits.js';
import { initScanner } from './scanner.js';
import { initPaint3d } from './paint3d.js';
import { initPose } from './pose3d.js';
import { initDraw3d } from './draw3d.js';
import { initSim } from './sim.js';

const $ = id => document.getElementById(id);
const bus = (() => { const m = {}; return { on: (e, f) => (m[e] ||= []).push(f), emit: (e, ...a) => (m[e] || []).slice().forEach(f => { try { f(...a); } catch (x) { console.error(e, x); } }) }; })();
const uid = () => Math.random().toString(36).slice(2, 9);

const ctx = { THREE, bus, uid, $, ASSETS };
window.nexus = ctx; // handy for debugging in the browser console

/* ---------- renderer / scene ---------- */
const canvas = $('gl');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.xr.enabled = true;
const scene = new THREE.Scene(); scene.background = new THREE.Color('#0a1024');
const rig = new THREE.Group(); scene.add(rig);
const camera = new THREE.PerspectiveCamera(55, 1, .05, 600); camera.position.set(9, 7, 11); rig.add(camera);
const controls = new OrbitControls(camera, canvas); controls.enableDamping = true; controls.dampingFactor = .12; controls.target.set(0, 1, 0); controls.maxPolarAngle = Math.PI * .97;
const pmrem = new THREE.PMREMGenerator(renderer), roomEnv = pmrem.fromScene(new RoomEnvironment(), .04).texture; scene.environment = roomEnv;
const hemi = new THREE.HemisphereLight(0xcfe3ff, 0x1b2236, .7); scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffffff, 2); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -.0004; sun.shadow.radius = 5; sun.shadow.blurSamples = 16; sun.shadow.normalBias = .03;
Object.assign(sun.shadow.camera, { left: -28, right: 28, top: 28, bottom: -28, near: 1, far: 120 }); scene.add(sun, sun.target);
const grid = new THREE.GridHelper(60, 60, 0x40e0ff, 0x2a3a5c); grid.material.transparent = true; grid.material.opacity = .5; scene.add(grid);
const grid2 = new THREE.GridHelper(60, 60, 0x40e0ff, 0x2a3a5c); grid2.material.transparent = true; grid2.material.opacity = .35; grid2.rotation.x = Math.PI / 2; grid2.position.z = -.35; grid2.visible = false; scene.add(grid2);
const ground = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.ShadowMaterial({ opacity: .28 })); ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; ground.userData.ground = true; scene.add(ground);
const starGeo = new THREE.BufferGeometry(); { const p = new Float32Array(2400 * 3); for (let i = 0; i < 2400; i++) { const v = new THREE.Vector3().randomDirection().multiplyScalar(250 + Math.random() * 50); p.set([v.x, v.y, v.z], i * 3); } starGeo.setAttribute('position', new THREE.BufferAttribute(p, 3)); }
const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 1.3, sizeAttenuation: false, fog: false })); stars.visible = false; scene.add(stars);
const world = new THREE.Group(); world.name = 'World'; scene.add(world);
Object.assign(ctx, { renderer, scene, camera, controls, world, rig, ground, grid });
// graphics tiers (gfx.js): post effects draw only while the 3D page is in front, so 2D studios are never slowed
const fx = pipeline(renderer, scene, camera, { look: 'games', sun, watch: true, exclude: () => [tc && tc.getHelper()], active: () => (document.body.dataset.page || 'world') === 'world' });
ctx.gfx = gfx; ctx.gfxView = fx; gfx.notify = m => ctx.toast && ctx.toast(m);

function resize() { const v = $('viewport'), w = v.clientWidth, h = v.clientHeight; if (!w || !h) return; renderer.setSize(w, h, false); fx.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix(); }
new ResizeObserver(resize).observe($('viewport')); resize();

/* ---------- world settings ---------- */
// 2D mode: the same world seen from the side. The camera cannot tilt, new things land on one flat layer.
let was2d = null;
function apply2d() {
  const on = !!ctx.settings.mode2d; if (on === was2d) return; was2d = on;
  controls.enableRotate = !on; controls.mouseButtons.LEFT = on ? THREE.MOUSE.PAN : THREE.MOUSE.ROTATE; controls.touches.ONE = on ? THREE.TOUCH.PAN : THREE.TOUCH.ROTATE;
  camera.fov = on ? 30 : 55; camera.updateProjectionMatrix(); tc.showZ = !on;
  if (!ctx.playing) { const t = controls.target; if (on) { t.set(t.x, 3, 0); camera.position.set(t.x, 3.6, 30); } else { t.set(t.x, 1, 0); camera.position.set(t.x + 9, 7, 11); } controls.update(); }
  document.body.classList.toggle('mode2d', on);
}
ctx.setMode2d = on => { ctx.settings.mode2d = !!on; ctx.applySettings(); };
const SKY = {
  lab: { bg: '#0a1024', fog: 0, hemi: .55, sun: 1.8, sunColor: '#ffffff', stars: false, env: .4 }, space: { bg: '#02030a', fog: 0, hemi: .25, sun: 1.6, sunColor: '#cfe0ff', stars: true, env: .25 },
  day: { bg: '#8fd0ff', fog: .008, hemi: 1, sun: 3, sunColor: '#fff4dd', stars: false, env: 1 }, sunset: { bg: '#ff9a6b', fog: .012, hemi: .7, sun: 2.2, sunColor: '#ffb27a', stars: false, env: .7 },
  neon: { bg: '#12002a', fog: .015, hemi: .35, sun: 1, sunColor: '#ff6cf0', stars: true, env: .4 },
};
const S = ctx.settings = { sky: 'lab', ...SKY.lab, sunAngle: 45, exposure: 1, shadows: true, grid: true, snapOn: true, snap: .5 };
ctx.SKY = SKY;
ctx.applySettings = (preset) => {
  if (preset) { Object.assign(S, SKY[preset], { sky: preset }); }
  // Nexus skies get the studio light in Nexus colours and a little depth fog; day and sunset get a daylight dome (Classic keeps the room light)
  const envKind = S.sky === 'day' ? 'day' : S.sky === 'sunset' ? 'dusk' : 'nexus', fxEnv = fx.env(envKind), fxFog = fx.fog();
  scene.environment = fxEnv || roomEnv;
  scene.background = new THREE.Color(S.bg); scene.fog = S.fog > 0 ? new THREE.FogExp2(S.bg, S.fog) : fxFog > 0 && !S.mode2d ? new THREE.FogExp2(S.bg, fxFog) : null;
  hemi.intensity = S.hemi; sun.intensity = S.sun; sun.color.set(S.sunColor); scene.environmentIntensity = S.env; renderer.toneMappingExposure = S.exposure;
  const a = S.sunAngle * Math.PI / 180; sun.position.set(Math.cos(a) * 22, 26, Math.sin(a) * 22);
  sun.castShadow = S.shadows; world.traverse(c => { if (c.isMesh) c.receiveShadow = S.shadows; });
  stars.visible = S.stars; grid.visible = S.grid && !ctx.playing && !S.mode2d; grid2.visible = S.grid && !ctx.playing && !!S.mode2d; apply2d(); tc.setTranslationSnap(S.snapOn ? S.snap : null); tc.setRotationSnap(S.snapOn ? Math.PI / 12 : null); tc.setScaleSnap(S.snapOn ? .1 : null);
  bus.emit('settings');
};
gfx.on(() => ctx.applySettings());   // tier, Classic 3D look or a skin change: re-light and re-fog the world

/* ---------- names, things, ids ---------- */
const things = ctx.things = () => world.children.filter(c => c.userData.nid);
ctx.byName = n => things().find(o => o.name === n) || (n === 'Player' ? things().find(o => o.userData.role === 'player') : null);
ctx.byNid = nid => things().find(o => o.userData.nid === nid);
ctx.uniqueName = (base, except) => {
  const names = new Set(things().filter(o => o !== except).map(o => o.name)); if (!names.has(base)) return base;
  const m = /^(.*?)(?: (\d+))?$/.exec(base); let i = +(m[2] || 1) + 1; while (names.has(`${m[1]} ${i}`)) i++; return `${m[1]} ${i}`;
};
ctx.listObjectNames = () => { const n = things().map(o => o.name); return n; };
ctx.listAssets = () => ASSETS;

/* ---------- toast + log ---------- */
ctx.toast = (msg, o = {}) => {
  const d = document.createElement('div'); if (o.err) d.className = 'err'; d.textContent = msg;
  if (o.action) { const b = document.createElement('button'); b.textContent = o.action.label; b.onclick = () => { o.action.fn(); d.remove(); }; d.appendChild(b); }
  $('toast').appendChild(d); setTimeout(() => d.remove(), o.ms || 4200);
};
let logN = 0;
ctx.log = (kind, text) => {
  const c = $('console'); const d = document.createElement('div'); d.className = kind; d.textContent = text; c.appendChild(d); c.scrollTop = c.scrollHeight;
  if (kind === 'error' || kind === 'warn') { $('log-count').textContent = `(${++logN})`; if (kind === 'error') ctx.toast(text, { err: true }); }
};
window.addEventListener('error', e => ctx.log('error', e.message));
window.addEventListener('unhandledrejection', e => ctx.log('error', String(e.reason && e.reason.message || e.reason)));

/* ---------- undo / redo ---------- */
const hist = { u: [], r: [] };
ctx.pushCmd = c => { hist.u.push(c); if (hist.u.length > 200) hist.u.shift(); hist.r.length = 0; ctx.history && ctx.history.changed('world'); };
ctx.undo = () => { const c = hist.u.pop(); if (!c) return; c.undo(); hist.r.push(c); bus.emit('changed'); };
ctx.redo = () => { const c = hist.r.pop(); if (!c) return; c.redo(); hist.u.push(c); bus.emit('changed'); };
ctx.clearHistory = () => { hist.u.length = hist.r.length = 0; ctx.history && ctx.history.changed('world'); };
ctx.canUndo = () => hist.u.length > 0; ctx.canRedo = () => hist.r.length > 0;
const xform = o => ({ p: o.position.clone(), q: o.quaternion.clone(), s: o.scale.clone() });
const setX = (o, x) => { o.position.copy(x.p); o.quaternion.copy(x.q); o.scale.copy(x.s); bus.emit('transform', o); };
ctx.recordTransform = (o, before) => { const after = xform(o); if (before.p.equals(after.p) && before.q.equals(after.q) && before.s.equals(after.s)) return;
  ctx.pushCmd({ undo: () => setX(o, before), redo: () => setX(o, after) }); bus.emit('transform-done', o); bus.emit('changed', o); };
ctx.setProp = (o, key, val, label) => { const before = JSON.parse(JSON.stringify(key === 'name' ? o.name : o.userData[key] ?? null)); const apply = v => { if (key === 'name') o.name = v; else o.userData[key] = JSON.parse(JSON.stringify(v)); bus.emit('prop', o, key); bus.emit('changed', o); };
  apply(val); ctx.pushCmd({ undo: () => apply(before), redo: () => apply(val) }); };

/* ---------- mixers (imported animation clips) ---------- */
const clipsOf = ctx.clipsOf = new WeakMap(); const mixers = new Map();
ctx.getMixer = o => { let m = mixers.get(o); if (!m) { m = new THREE.AnimationMixer(o); mixers.set(o, m); } return m; };
ctx.playClip = (o, name, opt = {}) => {
  const clips = clipsOf.get(o) || []; if (!clips.length) return null;
  const c = clips.find(x => x.name === name) || clips.find(x => x.name.toLowerCase().includes(String(name || '').toLowerCase())) || clips[0];
  const m = ctx.getMixer(o); const a = m.clipAction(c); a.reset(); a.setLoop(opt.once ? THREE.LoopOnce : THREE.LoopRepeat, Infinity); a.clampWhenFinished = true; a.timeScale = opt.speed ?? 1; a.play(); bus.emit('clip', o); return a;
};
ctx.stopClips = (o) => { (o ? [[o, mixers.get(o)]] : [...mixers]).forEach(([root, m]) => { if (!m) return; m.stopAllAction(); root.traverse(c => c.isSkinnedMesh && c.skeleton.pose()); }); bus.emit('clip'); };

/* ---------- selection ---------- */
const tc = new TransformControls(camera, canvas); scene.add(tc.getHelper()); tc.setSize(.85);
const selBox = new THREE.Box3Helper(new THREE.Box3(), 0x40e0ff); selBox.visible = false; scene.add(selBox);
let selected = null; ctx.getSelected = () => selected; ctx.tc = tc;
let before = null;
tc.addEventListener('dragging-changed', e => { controls.enabled = !e.value && !ctx.playing; });
tc.addEventListener('mouseDown', () => { if (selected) before = xform(selected); });
tc.addEventListener('mouseUp', () => { if (selected && before) { ctx.recordTransform(selected, before); before = null; } });
tc.addEventListener('objectChange', () => bus.emit('transform', selected));
ctx.select = o => {
  if (o && o.parent !== world) o = null; selected = o;
  if (o && !ctx.playing) tc.attach(o); else tc.detach(); selBox.visible = !!o && !ctx.playing;
  bus.emit('select', o);
};
ctx.setTool = m => { tc.setMode(m); document.querySelectorAll('#vp-tools [data-tool]').forEach(b => b.classList.toggle('on', b.dataset.tool === m)); };
const ray = new THREE.Raycaster(); const ndc = new THREE.Vector2();
function setRay(cx, cy) { const r = canvas.getBoundingClientRect(); ndc.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1); ray.setFromCamera(ndc, camera); }
const visibleChain = o => { for (let n = o; n && n !== scene; n = n.parent) if (!n.visible) return false; return true; };
ctx.pickObject = (cx, cy) => {
  setRay(cx, cy); const hits = ray.intersectObjects(world.children, true);
  for (const h of hits) { if (!h.object.visible || !visibleChain(h.object) || h.object.isLight) continue; let n = h.object; while (n.parent && n.parent !== world) n = n.parent; if (n.parent === world) return n; }
  return null;
};
ctx.groundPoint = (cx, cy) => {
  setRay(cx, cy); const hits = ray.intersectObjects(world.children, true).filter(h => h.object.visible && visibleChain(h.object) && !h.object.isLight);
  if (hits.length) return hits[0].point.clone(); const g = ray.intersectObject(ground)[0]; if (S.mode2d) { const pl = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0), v = new THREE.Vector3(); if (ray.ray.intersectPlane(pl, v)) { v.y = Math.max(0, v.y); return v; } }
  return g ? g.point : new THREE.Vector3(controls.target.x, 0, controls.target.z);
};
const snapV = v => { if (S.snapOn) { v.x = Math.round(v.x / S.snap) * S.snap; v.z = Math.round(v.z / S.snap) * S.snap; v.y = Math.round(v.y / .05) * .05; } if (S.mode2d) v.z = 0; return v; };
ctx.snapV = snapV;

/* ---------- adding / removing / cloning ---------- */
function freeSpot() {
  const p = snapV(new THREE.Vector3(controls.target.x, 0, controls.target.z)); const taken = o => things().some(t => Math.hypot(t.position.x - o.x, t.position.z - o.z) < .6);
  for (let i = 0; i < 12 && taken(p); i++) p.x += S.snap * 2 || 1; return p;
}
ctx.finishAdd = (o, opts) => finishAdd(o, opts);
function finishAdd(o, opts) {
  world.add(o); o.traverse(c => { if (c.isMesh) c.receiveShadow = S.shadows; });
  if (!opts.silent) { ctx.pushCmd({ undo: () => ctx.removeObject(o, { silent: true, noSelect: false }), redo: () => { world.add(o); bus.emit('added', o); bus.emit('changed'); } }); ctx.select(o); bus.emit('op', { t: 'add', o }); }
  bus.emit('added', o); bus.emit('changed', o); return o;
}
ctx.addAsset = (id, opts = {}) => {
  const def = ASSETS.find(a => a.id === id); if (!def) { ctx.log('warn', 'Unknown asset: ' + id); return null; }
  const o = def.make(); o.userData = { nid: opts.nid || uid(), assetId: id, role: opts.role || def.role || 'none', beh: JSON.parse(JSON.stringify(def.beh || [])), text: def.text, textColors: def.textColors };
  o.name = ctx.uniqueName(opts.name || def.name);
  const p = opts.pos ? new THREE.Vector3(...opts.pos) : freeSpot().setY(def.y || 0); o.position.copy(p);
  if (opts.rot) o.rotation.set(...opts.rot); if (opts.scale) o.scale.set(...opts.scale);
  if (def.textTarget && def.text) ctx.applyText(o);
  return finishAdd(o, opts);
};
ctx.applyText = o => {
  const def = ASSETS.find(a => a.id === o.userData.assetId); if (!def || !def.textTarget) return;
  const m = o.getObjectByName(def.textTarget); if (!m) return; const [fg, bg] = o.userData.textColors || ['#25e4ff', '#06101c'];
  import('./assets.js').then(({ textTexture }) => { m.material.map?.dispose(); m.material.map = textTexture(o.userData.text || '', fg, bg, 512, def.id === 'bigscreen' ? 288 : 256); m.material.needsUpdate = true; });
};
ctx.addImported = (object, anims, name, o = {}) => {
  const root = new THREE.Group(); root.add(object);
  object.traverse(c => { if (c.isMesh || c.isPoints || c.isLine) { c.castShadow = true; c.receiveShadow = true; if (!c.material) c.material = new THREE.MeshStandardMaterial({ color: 0xb8c4d6 }); if (c.isSkinnedMesh) c.frustumCulled = false; } });
  if (o.normalize !== false) {
    root.updateMatrixWorld(true); let box = new THREE.Box3().setFromObject(root), size = box.getSize(new THREE.Vector3()); const mx = Math.max(size.x, size.y, size.z);
    if (mx > 0 && isFinite(mx)) { root.scale.setScalar(3 / mx); root.updateMatrixWorld(true); box = new THREE.Box3().setFromObject(root); const c = box.getCenter(new THREE.Vector3()); root.position.set(-c.x, -box.min.y, -c.z); }
  }
  root.userData = { nid: o.nid || uid(), imported: true, file: o.file || name, role: 'none', beh: [] };
  root.name = ctx.uniqueName(name || 'Model');
  if (!o.restore) { const sp = freeSpot(); root.position.x += sp.x; root.position.z += sp.z; }
  if (anims && anims.length) clipsOf.set(root, anims);
  return finishAdd(root, o);
};
ctx.removeObject = (o, opts = {}) => {
  if (!o || o.parent !== world) return; if (selected === o) ctx.select(null); world.remove(o);
  if (!opts.silent) { ctx.pushCmd({ undo: () => { world.add(o); bus.emit('added', o); bus.emit('changed'); }, redo: () => { ctx.removeObject(o, { silent: true }); } }); bus.emit('op', { t: 'remove', o }); }
  bus.emit('removed', o); bus.emit('changed');
};
ctx.cloneObject = (o, opts = {}) => {
  const rt = o.userData._rt, pl = o.userData._pl; delete o.userData._rt; delete o.userData._pl;
  const c = skClone(o); o.userData._rt = rt; if (rt === undefined) delete o.userData._rt; if (pl) o.userData._pl = pl;
  c.userData = JSON.parse(JSON.stringify(c.userData)); c.userData.nid = uid(); delete c.userData._rt; delete c.userData._pl;
  c.traverse(n => { if (n.isMesh) n.material = Array.isArray(n.material) ? n.material.map(m => m.clone()) : n.material.clone();
    if (n.isSpotLight) { n.target = n.parent.children.find(k => k !== n && k.type === 'Object3D') || n.target; } });
  c.name = ctx.uniqueName(opts.name || o.name);
  if (opts.pos) c.position.set(...opts.pos); else c.position.add(new THREE.Vector3(1, 0, 1));
  if (clipsOf.has(o)) clipsOf.set(c, clipsOf.get(o));
  return finishAdd(c, opts);
};
ctx.duplicate = () => selected && ctx.cloneObject(selected);
ctx.deleteSelected = () => selected && ctx.removeObject(selected);
ctx.focus = o => {
  const b = new THREE.Box3(); if (o) b.setFromObject(o); else things().forEach(t => b.expandByObject(t)); if (b.isEmpty()) return;
  const c = b.getCenter(new THREE.Vector3()), r = Math.max(1.5, b.getSize(new THREE.Vector3()).length() * .8);
  const dir = camera.position.clone().sub(controls.target).normalize(); controls.target.copy(c); camera.position.copy(c).addScaledVector(dir, r * 1.6);
};

/* ---------- play mode glue ---------- */
const rt = ctx.rt = createRuntime(ctx);
ctx.playing = false;
ctx.setBannerMode = m => {
  ctx.playing = m === 'play'; $('vp-badge').textContent = ctx.playing ? 'PLAY MODE' : 'BUILD MODE'; $('vp-badge').classList.toggle('play', ctx.playing);
  $('btn-run').hidden = ctx.playing; $('btn-stop').hidden = !ctx.playing; $('hud').classList.toggle('on', ctx.playing);
  grid.visible = S.grid && !ctx.playing && !S.mode2d; grid2.visible = S.grid && !ctx.playing && !!S.mode2d; if (ctx.playing) { tc.detach(); selBox.visible = false; } bus.emit('mode', m);
};
ctx.startPlay = () => { rt.setPreview(false); rt.start(); }; ctx.stopPlay = () => rt.stop(); ctx.restartPlay = () => { rt.stop(); setTimeout(() => rt.start(), 30); };
$('btn-run').onclick = () => ctx.startPlay(); $('btn-stop').onclick = () => ctx.stopPlay(); $('end-again').onclick = () => ctx.restartPlay(); $('end-back').onclick = () => ctx.stopPlay();

/* ---------- pointer input ---------- */
let down = null;
canvas.addEventListener('pointerdown', e => { down = { x: e.clientX, y: e.clientY, t: performance.now(), tc: tc.axis !== null && !ctx.playing, moved: false }; canvas.focus(); });
canvas.addEventListener('pointermove', e => {
  if (down && e.buttons) { const dx = e.clientX - down.x, dy = e.clientY - down.y; if (Math.hypot(dx, dy) > 3) down.moved = true;
    if (ctx.playing && down.moved) { rt.look(e.movementX, e.movementY); } }
  else if (ctx.playing) { /* hover cursor */ canvas.style.cursor = 'default'; }
});
canvas.addEventListener('pointerup', e => {
  const d = down; down = null; if (!d || d.tc || d.moved || e.button !== 0) return;
  const o = ctx.pickObject(e.clientX, e.clientY);
  if (ctx.playing) { if (o) rt.click(o); } else if (e.shiftKey && ctx.toggleMulti) ctx.toggleMulti(o); else ctx.select(o);
});
canvas.addEventListener('wheel', e => { if (ctx.playing) rt.zoom(e.deltaY); }, { passive: true });
// drag assets in from the library, or files from the desktop
const vp = $('viewport'); let dragDepth = 0;
const hasFiles = e => [...(e.dataTransfer?.types || [])].includes('Files');
vp.addEventListener('dragenter', e => { if (hasFiles(e)) { dragDepth++; vp.classList.add('drag'); } });
vp.addEventListener('dragleave', e => { if (hasFiles(e) && --dragDepth <= 0) { dragDepth = 0; vp.classList.remove('drag'); } });
vp.addEventListener('dragover', e => e.preventDefault());
vp.addEventListener('drop', e => {
  e.preventDefault(); dragDepth = 0; vp.classList.remove('drag');
  const id = e.dataTransfer.getData('text/nexus-asset');
  if (id) { const p = snapV(ctx.groundPoint(e.clientX, e.clientY)); const def = ASSETS.find(a => a.id === id); ctx.addAsset(id, { pos: [p.x, p.y + (def?.y || 0), p.z] }); }
  else if (e.dataTransfer.files.length) importFiles(e.dataTransfer.files, ctx);
});
window.addEventListener('dragover', e => e.preventDefault()); window.addEventListener('drop', e => { if (!vp.contains(e.target)) e.preventDefault(); });
ctx.importFiles = fl => importFiles(fl, ctx);

/* ---------- keyboard ---------- */
window.addEventListener('keydown', e => {
  const t = e.target; if (/INPUT|TEXTAREA|SELECT/.test(t.tagName) || t.isContentEditable || t.closest?.('#blockly,.blocklyWidgetDiv,.studio,#board') || document.querySelector('.studio:not([hidden]):not(.float):not(.popped),#board:not([hidden])')) return;
  if (ctx.playing) { if (e.key === 'Escape') ctx.stopPlay(); return; }
  const k = e.key.toLowerCase(), mod = e.ctrlKey || e.metaKey;
  if (mod && k === 'z') { e.preventDefault(); e.shiftKey ? ctx.redo() : ctx.undo(); } else if (mod && k === 'y') { e.preventDefault(); ctx.redo(); }
  else if (mod && k === 'd') { e.preventDefault(); ctx.duplicate(); } else if (k === 'delete' || k === 'backspace') { ctx.deleteSelected(); }
  else if (k === 'w') ctx.setTool('translate'); else if (k === 'e') ctx.setTool('rotate'); else if (k === 'r') ctx.setTool('scale');
  else if (k === 'f') ctx.focus(selected); else if (k === 'escape') ctx.select(null);
});
document.querySelectorAll('#vp-tools [data-tool]').forEach(b => b.onclick = () => ctx.setTool(b.dataset.tool));
$('t-snap').onclick = () => { S.snapOn = !S.snapOn; ctx.applySettings(); $('t-snap').classList.toggle('on', S.snapOn); }; $('t-snap').classList.add('on');
$('t-space').onclick = () => { tc.setSpace(tc.space === 'world' ? 'local' : 'world'); $('t-space').classList.toggle('on', tc.space === 'local'); };
$('t-focus').onclick = () => ctx.focus(selected); $('t-undo').onclick = () => ctx.history ? ctx.history.undo() : ctx.undo(); $('t-redo').onclick = () => ctx.history ? ctx.history.redo() : ctx.redo();   // the open studio's own undo, as Ctrl+Z (the 3D world's when it is open)

/* ---------- main loop ---------- */
const clock = new THREE.Clock(); const box = new THREE.Box3();
renderer.setAnimationLoop(() => {
  // Pause, Step and the time scale come from the scene toolbar (engine.js): paused play holds still until Step asks for one frame
  const raw = Math.min(clock.getDelta(), .1), hold = ctx.playing && ctx.paused && !(ctx.stepFrames > 0 && ctx.stepFrames--);
  const dt = hold ? 0 : ctx.playing ? (ctx.paused ? 1 / 60 : raw * (ctx.timeScale ?? 1)) : raw;
  if (!hold) mixers.forEach(m => m.update(dt));
  if (ctx.playing) { if (!hold) rt.update(dt); } else rt.previewStep(dt);
  if (controls.enabled) controls.update();
  if (selected && selBox.visible) { box.setFromObject(selected); selBox.box.copy(box); }
  bus.emit('frame', dt);
  fx.render(raw);
});

/* ---------- boot ---------- */
initCommands(ctx);   // ctx.cmd, ctx.history, ctx.summary: studios register with these as they start
initLibrary(ctx);    // ctx.library: the asset tray and every "Send to" menu
initTools(ctx);      // ctx.tools: one tool set every studio adapts (floating toolbars read it)
initProject(ctx);
buildUI(ctx);
initVibe(ctx);
initChrome(ctx);
initTinker(ctx);
initSketch(ctx);
initStories(ctx);
initCollab(ctx);
initBuildMap(ctx);
initLearn(ctx);
initStudios(ctx);
initFx(ctx);
initBoard(ctx);
initArt(ctx);
initSoundPacks(ctx);
initWorldPacks(ctx);
Object.assign(SMART, MORE_SMART); initMediaPacks(ctx, { layout: smartLayout, drawParts });   // waits for Motion by itself
initSound(ctx);
initVideo(ctx);
initStory(ctx);
initLoreKit(ctx, STORY_TYPES);
initWorlds(ctx);
initReader(ctx);
initMission(ctx);
initAtlas(ctx, STORY_TYPES);
initCalendar(ctx);
initTerrain(ctx);
initConstellation(ctx, STORY_TYPES);
initArg(ctx, STORY_TYPES);
initCollage(ctx, STORY_TYPES);
initTextAnim(ctx);
initGenre(ctx);
initWorldHub(ctx);
initBook3d(ctx);
initWorldMap(ctx);
initMotionPath(ctx);
initStoryboard(ctx);
initScript(ctx);
initCharacter(ctx);
initArcade(ctx);
initDesign(ctx);
initMenus(ctx);
initMobile(ctx);
initDock(ctx);
initHome(ctx);
initXR(ctx);
/* ---------- Pre-Production start screen and Post-Production: two areas that sit beside the studios ---------- */
initPreProd(ctx); initPostProd(ctx); initAcademy(ctx); initDeepLink(ctx);
// 3D & Games in the shared tool registry: the same Select, Move, Duplicate and Delete as every other studio
ctx.tools.adapt('world', { selection: () => { const o = ctx.getSelected(); return o ? { kind: 'object', id: o.userData.nid, name: o.name } : null; }, current: () => 'select',
  tools: { select: { apply: () => ctx.setTool('translate'), noSelection: true }, move: { apply: () => ctx.setTool('translate') }, transform: { apply: () => ctx.setTool('scale') },
    duplicate: { apply: () => ctx.duplicate(), ownKey: true }, delete: { apply: () => ctx.deleteSelected(), ownKey: true }, fit: { apply: () => { const o = ctx.getSelected(); if (o) ctx.focus(o); else document.getElementById('v-home')?.click(); }, noSelection: true, ownKey: true },
    send: { apply: () => ctx.library.sendMenu(document.querySelector('#viewport') || document.body, 'world'), noSelection: true } } });
bus.on('select', () => ctx.tools.changed('world'));
{ // what the AI code helper reads: the student's code in each form, and the last error the game reported
  let lastErr = null; const log0 = ctx.log; if (typeof log0 === 'function') ctx.log = (kind, ...a) => { if (kind === 'error') lastErr = { message: a.map(String).join(' ').slice(0, 400), at: Date.now() }; return log0(kind, ...a); };
  bus.on('mode', m => { if (m === 'play') lastErr = null; });
  ctx.code = { source: kind => { try { if (kind === 'js') return $('js-code').value || ''; if (kind === 'blocks') return ctx.blocks && ctx.blocks.code ? ctx.blocks.code() : (ctx.getCode ? ctx.getCode() : ''); if (kind === 'graph') return ctx.graph && ctx.graph.describe ? ctx.graph.describe() : ''; if (kind === 'vibe') return ctx.vibe ? ctx.vibe.source || '' : ''; return ctx.getCode ? ctx.getCode() : ''; } catch (e) { return ''; } }, lastError: () => (lastErr ? { ...lastErr } : null) };
}
{ const g2 = () => (ctx.plus && ctx.plus.objKeys ? (initGame2d(ctx), initParallax(ctx), initGameMap(ctx), initGameBehaviours(ctx), initTypedRules(ctx), initDecks(ctx), initResults(ctx), initVars(ctx), initLinks(ctx), initRecover(ctx), initRename(ctx), initBundles(ctx), initObjScript(ctx), initPlayable(ctx), initChiptune(ctx), initPlaytest(ctx), initScreenplay(ctx), initBible(ctx), initWritingRoom(ctx), initCompile(ctx), initMotion(ctx), initRig(ctx), initSmart(ctx), initGrade(ctx), initCut(ctx), initModifiers(ctx), initSculpt(ctx), initPaint3d(ctx), initParts(ctx), initDepthStage(ctx), initKitbash(ctx), initSheets(ctx), initWriting2(ctx, STORY_TYPES), initStoryLoop(ctx), initMapBuilder(ctx), initCityPage(ctx), initCampaign(ctx), initRichText(ctx), initPrompts(ctx), initVectorize(ctx), initPhotoEdits(ctx), initScanner(ctx), initPose(ctx), initDraw3d(ctx), initSim(ctx)) : setTimeout(g2, 30)); g2(); } // plus.js (which owns the saved per-object keys) loads after this file
ctx.applySettings('lab'); ctx.setTool('translate'); resize();
ctx.boot();
