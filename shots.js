// Nexus Studio — Shots: camera paths for 3D & Games that feed the rest of the production.
// A shot is a list of camera views (the World tab's saved views) with a move time for each. You can:
//   • play it as a smooth camera move (in Build, or while the world is running),
//   • film it straight onto the Video studio timeline,
//   • send one frame per view to the Storyboard as panels (previs → storyboard → edit),
//   • play it from code: playShot(name), or the "play shot" block, and from story beats.
// Saved in plus.data.shots = [{ id, name, keys: [{ cam, secs }], run }].
import * as THREE from 'three';
import { h } from './ui.js';
import { iconize } from './chrome.js';

const uid = () => Math.random().toString(36).slice(2, 9);
const ease = t => t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;

export function initShots(ctx) {
  const { bus, $ } = ctx;
  const shots = () => (ctx.plus.data.shots ||= []);
  const cams = () => ctx.project.cameras || [];
  const camOf = id => cams().find(c => c.id === id || c.name === id);
  let cur = null, playing = null;

  /* ---------- moving the camera ---------- */
  function path(s) {
    const keys = s.keys.map(k => ({ c: camOf(k.cam), secs: Math.max(.2, +k.secs || 2) })).filter(k => k.c);
    if (keys.length < 1) return null;
    const P = keys.map(k => new THREE.Vector3(...k.c.pos)), T = keys.map(k => new THREE.Vector3(...k.c.target));
    if (keys.length === 1) { P.push(P[0].clone()); T.push(T[0].clone()); keys.push({ ...keys[0] }); }
    const total = keys.slice(1).reduce((a, k) => a + k.secs, 0);
    const pc = new THREE.CatmullRomCurve3(P, false, 'centripetal'), tc = new THREE.CatmullRomCurve3(T, false, 'centripetal');
    // spread time along the curve by each move's seconds, not by distance
    const at = t => { let acc = 0; for (let i = 1; i < keys.length; i++) { const d = keys[i].secs; if (t <= acc + d || i === keys.length - 1) { const k = Math.min(1, (t - acc) / d); return ((i - 1) + ease(k)) / (keys.length - 1); } acc += d; } return 1; };
    return { total, pos: t => pc.getPoint(at(t)), tgt: t => tc.getPoint(at(t)), first: keys[0].c };
  }
  function play(s, { onFrame } = {}) {
    const p = path(s); if (!p) { ctx.toast('Add at least one camera view to this shot.'); return Promise.resolve(false); }
    stop(); const RT = ctx.rt.RT; const hadMode = RT.camMode; if (ctx.playing) ctx.rt.setCamMode('orbit');
    const ctl = ctx.controls.enabled; ctx.controls.enabled = false; let t = 0;
    return new Promise(res => { playing = { s, res, restore: () => { ctx.controls.enabled = ctl; if (ctx.playing && hadMode !== 'orbit') ctx.rt.setCamMode(hadMode); } };
      playing.step = dt => { t += dt; const k = Math.min(t, p.total); ctx.camera.position.copy(p.pos(k)); const g = p.tgt(k); ctx.controls.target.copy(g); ctx.camera.lookAt(g); onFrame && onFrame(k / p.total); if (t >= p.total) finish(true); }; drawPanel(); });
  }
  function finish(done) { if (!playing) return; const p = playing; playing = null; p.restore(); p.res(done); drawPanel(); bus.emit('shot-done'); }
  const stop = () => finish(false);
  bus.on('frame', dt => { if (playing) playing.step(ctx.playing ? dt : Math.min(dt, .1)); });

  /* ---------- film into the Video studio ---------- */
  function pickType() { for (const t of ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm', 'video/mp4']) if (window.MediaRecorder && MediaRecorder.isTypeSupported(t)) return t; return ''; }
  async function film(s, { run = s.run } = {}) {
    if (!window.MediaRecorder || !ctx.renderer.domElement.captureStream) return ctx.toast('This browser cannot record video.', { err: true });
    if (!path(s)) return ctx.toast('Add at least one camera view to this shot.');
    if (run && !ctx.playing) { ctx.startPlay(); await new Promise(r => setTimeout(r, 300)); }
    const type = pickType(), stream = ctx.renderer.domElement.captureStream(30), rec = new MediaRecorder(stream, type ? { mimeType: type } : {}), chunks = []; const t0 = performance.now();
    rec.ondataavailable = e => e.data.size && chunks.push(e.data);
    const done = new Promise(r => { rec.onstop = r; }); rec.start(200); filming = true; drawPanel();
    await play(s); await new Promise(r => setTimeout(r, 150)); rec.stop(); await done; filming = false;
    if (run && ctx.playing) ctx.stopPlay();
    const blob = new Blob(chunks, { type: rec.mimeType || type || 'video/webm' }), dur = (performance.now() - t0) / 1000;
    if (!blob.size) { drawPanel(); return ctx.toast('Nothing was filmed. Try again with the 3D view showing.', { err: true }); }
    if (ctx.videoAdd) { ctx.videoAdd({ kind: 'video', blob, name: 'Shot: ' + s.name, dur: Math.max(.5, dur - .1) }); ctx.toast(`"${s.name}" is on the Video timeline.`, { action: { label: 'Open Video', fn: () => ctx.goStudio('video') } }); }
    drawPanel(); bus.emit('shot-filmed', s);
  }
  let filming = false;

  /* ---------- frames to the Storyboard ---------- */
  function frameAt(c) {
    const p0 = ctx.camera.position.clone(), t0 = ctx.controls.target.clone();
    ctx.camera.position.set(...c.pos); ctx.camera.lookAt(new THREE.Vector3(...c.target)); ctx.camera.updateMatrixWorld();
    ctx.renderer.render(ctx.scene, ctx.camera); const src = ctx.renderer.domElement;
    const w = 640, hh = Math.round(w * src.height / src.width), cv = document.createElement('canvas'); cv.width = w; cv.height = hh; cv.getContext('2d').drawImage(src, 0, 0, w, hh);
    ctx.camera.position.copy(p0); ctx.controls.target.copy(t0); ctx.camera.lookAt(t0);
    return cv.toDataURL('image/jpeg', .82);
  }
  function toStoryboard(s) {
    if (!ctx.storyboard) return; const ks = s.keys.filter(k => camOf(k.cam)); if (!ks.length) return ctx.toast('Add camera views to this shot first.');
    ks.forEach((k, i) => { const c = camOf(k.cam); ctx.storyboard.add({ img: frameAt(c), photo: true, shot: i === 0 ? 'Establishing' : 'Camera move', cam: c.name, action: `${s.name}: ${c.name}`, dur: Math.max(1, +k.secs || 2) }); });
    ctx.toast(`${ks.length} panel${ks.length > 1 ? 's' : ''} added to the Storyboard.`, { action: { label: 'Open Storyboard', fn: () => ctx.goStudio('storyboard') } });
  }

  /* ---------- views ---------- */
  function addView(name) {
    const c = { id: 'v' + uid(), name: ctx.uniqueCamName ? ctx.uniqueCamName(name) : name, pos: ctx.camera.position.toArray().map(n => +n.toFixed(3)), target: ctx.controls.target.toArray().map(n => +n.toFixed(3)) };
    ctx.project.cameras.push(c); bus.emit('changed'); bus.emit('settings'); return c;
  }

  /* ---------- panel ---------- */
  const panel = h('div', { id: 'shots', class: 'plus-panel', hidden: true, role: 'dialog', 'aria-label': 'Shots' }); document.body.append(panel);
  function newShot() { const s = { id: uid(), name: 'Shot ' + (shots().length + 1), keys: [], run: false }; shots().push(s); cur = s.id; bus.emit('changed'); return s; }
  function drawPanel() {
    if (panel.hidden) return; const list = shots(); let s = list.find(x => x.id === cur) || list[0]; cur = s ? s.id : null;
    const head = h('div', { class: 'ai-head' }, h('b', null, 'Shots'), h('span', { class: 'hint' }, 'camera paths for previs and film'), h('button', { class: 'ai-x', 'aria-label': 'Close', onclick: () => { panel.hidden = true; stop(); } }, '✕'));
    const tabs = h('div', { class: 'sh-tabs' }, list.map(x => h('button', { class: x.id === cur ? 'on' : '', onclick: () => { cur = x.id; drawPanel(); } }, x.name)), h('button', { onclick: () => { newShot(); drawPanel(); }, title: 'New shot' }, '+ New shot'));
    if (!s) { panel.replaceChildren(head, tabs, h('p', { class: 'hint' }, 'A shot is a camera move through views you set up. Frame the 3D view the way you want, then make a shot and add the view.')); return; }
    const save = () => bus.emit('changed');
    const keys = h('ol', { class: 'sh-keys' }, s.keys.map((k, i) => h('li', null,
      h('select', { 'aria-label': 'Camera view', onchange: e => { k.cam = e.target.value; save(); } }, cams().map(c => h('option', { value: c.id, selected: c.id === k.cam }, c.name))),
      i ? h('label', null, h('input', { type: 'number', min: .2, max: 30, step: .1, value: k.secs, 'aria-label': 'Seconds to move here', onchange: e => { k.secs = Math.max(.2, +e.target.value || 2); save(); } }), 's') : h('span', { class: 'hint' }, 'start'),
      h('button', { title: 'Look through this view', onclick: () => { const c = camOf(k.cam); if (c) { ctx.camera.position.set(...c.pos); ctx.controls.target.set(...c.target); } } }, '👁'),
      h('button', { title: 'Remove', 'aria-label': 'Remove view', onclick: () => { s.keys.splice(i, 1); save(); drawPanel(); } }, '✕'))));
    panel.replaceChildren(head, tabs,
      h('div', { class: 'row' }, h('label', null, 'Name'), h('input', { type: 'text', value: s.name, onkeydown: e => e.stopPropagation(), onchange: e => { s.name = e.target.value.trim() || s.name; save(); drawPanel(); } })),
      s.keys.length ? keys : h('p', { class: 'hint' }, 'No views yet. Frame the 3D view, then press "Add this view".'),
      h('div', { class: 'btns' }, h('button', { class: 'primary', onclick: () => { const c = addView(`${s.name} ${s.keys.length + 1}`); s.keys.push({ cam: c.id, secs: s.keys.length ? 2 : 0 }); save(); drawPanel(); } }, '+ Add this view'),
        cams().length ? h('button', { onclick: () => { s.keys.push({ cam: cams()[0].id, secs: 2 }); save(); drawPanel(); } }, '+ Saved view') : null),
      h('label', { class: 'px-switch' }, h('input', { type: 'checkbox', checked: !!s.run, onchange: e => { s.run = e.target.checked; save(); } }), 'Run the world while filming (things move, behaviours play)'),
      h('div', { class: 'btns' },
        playing ? h('button', { onclick: stop }, '■ Stop') : h('button', { onclick: () => play(s), disabled: !s.keys.length }, '▶ Play shot'),
        h('button', { class: 'primary', disabled: !s.keys.length || filming, onclick: () => film(s) }, filming ? 'Filming…' : '● Film to Video'),
        h('button', { disabled: !s.keys.length, onclick: () => toStoryboard(s) }, 'Frames to Storyboard'),
        h('button', { class: 'danger', onclick: () => { ctx.plus.data.shots = list.filter(x => x !== s); cur = null; save(); drawPanel(); } }, 'Delete')),
      h('p', { class: 'hint' }, 'Use a shot in code with the "play shot" block, or playShot("' + s.name + '").'));
  }
  ctx.shots = { open: () => { panel.hidden = false; if (!shots().length) newShot(); drawPanel(); }, play: n => { const s = shots().find(x => x.name === n || x.id === n); return s ? play(s) : Promise.resolve(false); }, film, toStoryboard, path, list: shots, stop };
  bus.on('project-loaded', () => { cur = null; drawPanel(); });

  // the button sits with Present and Share on the 3D & Games title bar
  const anchor = $('btn-present'); if (anchor) anchor.after(h('button', { id: 'btn-shots', 'data-icon': 'film', title: 'Shots: camera paths to film into Video or the Storyboard', onclick: () => panel.hidden ? ctx.shots.open() : (panel.hidden = true) }, h('span', null, 'Shots')));
  if ($('btn-shots')) { try { iconize($('btn-shots').parentElement); } catch (e) { /* text label is enough */ } }

  /* ---------- code ---------- */
  Object.assign(ctx.rt.api, { playShot: n => ctx.shots.play(String(n)) });
  ctx.plus.addBlocks({ id: 'shots', name: 'Camera', colour: '#0ea5e9' }, def => {
    def('sh_play', 'play shot {dyn:S} and wait', 'stmt', ({ f, q }) => `await playShot(${q(f('S'))});\n`, { options: { S: () => shots().map(s => [s.name, s.name]) } });
  });
}
