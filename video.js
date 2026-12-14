// Nexus Media Production Studio — Video Studio. Media, text, audio and transitions on the left; a Source monitor and a Program
// monitor in the middle; the inspector on the right; a five-track timeline below with thumbnails, waveforms and track controls.
// The Main track is magnetic: clips close up and never leave gaps. Overlays and titles sit above it, music and voice below.
import { h } from './ui.js';
import { nodeEditor, nodeVal } from './nodes.js';
import { drawFx, rack, slotOf, TRANSITIONS, TEXT_ANIMS } from './fx.js';

const FORMATS = { '16:9': [1280, 720, 'Wide (YouTube)'], '9:16': [720, 1280, 'Tall (phone)'], '1:1': [1080, 1080, 'Square'] };
const TRACKS = [['over2', 'V3', 'Overlay'], ['over', 'V2', 'Titles'], ['main', 'V1', 'Main'], ['audio', 'A1', 'Music'], ['voice', 'A2', 'Voice']];
const VIS = ['over2', 'over', 'main'], HW = 150, TW = 80, PK = 40, FPS = 30;
const tcode = x => { const f = Math.floor(Math.max(0, x) * FPS + 1e-6), s = Math.floor(f / FPS); return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0') + ':' + String(f % FPS).padStart(2, '0'); };
const INK = ['#ffffff', '#2a2024', '#ffb22e', '#ff7a3d', '#19b8a6', '#2b8cff', '#6548d2', '#e5484d'];
const uid = () => Math.random().toString(36).slice(2, 9);
const fmtT = t => { t = Math.max(0, t); return Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0') + '.' + Math.floor((t * 10) % 10); };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function initVideo(ctx) {
  const { $, bus } = ctx;
  let V = { fmt: '16:9', clips: [], media: [] }, R = new Map(), open = false, t = 0, playing = false, sel = null, pps = 60, snapOn = true, undo = [], redo = [], last = '', raf = 0, lastNow = 0, actx = null, master = null, dest = null, exporting = null, recording = null, tool = 'select', loop = false, src = null, dragging = false, recVoice = null, an = null, lv = [0, 0];
  const root = h('div', { id: 'video', class: 'studio', hidden: true, role: 'dialog', 'aria-label': 'Video Studio' }); document.body.append(root);
  const cv = h('canvas', { class: 'vd-canvas', 'aria-label': 'Video preview' }), G = cv.getContext('2d'), layer = document.createElement('canvas'), layer2 = document.createElement('canvas'); let g = G, pathMode = false;
  const fileIn = h('input', { type: 'file', accept: 'image/*,video/*,audio/*', multiple: true, hidden: true, onchange: e => { addFiles([...e.target.files]); e.target.value = ''; } });

  /* ---------- state ---------- */
  const snapS = () => JSON.stringify({ fmt: V.fmt, clips: V.clips, media: V.media, tk: V.tk, markers: V.markers });
  const store = () => { ctx.project.video = V; bus.emit('changed'); };
  // light = a field edit: redraw the timeline only, so the button the user is about to click is not replaced under the pointer
  const commit = light => { undo.push(last); if (undo.length > 50) undo.shift(); redo = []; layout(); last = snapS(); store(); if (light === true && open) { drawTools(); drawTL(); sync(); render(); } else drawAll(); };
  const restore = s => { const d = JSON.parse(s); V.fmt = d.fmt; V.clips = d.clips; V.media = d.media; V.tk = d.tk || {}; V.markers = d.markers || []; last = s; if (!V.clips.includes(sel)) sel = V.clips.find(c => sel && c.id === sel.id) || null; store(); drawAll(); };
  function load() { const v = ctx.project.video; V = v && Array.isArray(v.clips) ? v : { fmt: '16:9', clips: [], media: [] }; ctx.project.video = V; V.tk = V.tk || {}; V.markers = V.markers || []; sel = null; t = 0; undo = []; redo = []; closeSrc(true); layout(); last = snapS(); V.media.forEach(ready); }
  bus.on('project-loaded', () => { if (ctx.project.video !== V) { pause(); load(); if (open) drawAll(); } });
  bus.on('shared-part', p => { if (p !== 'video') return; const keepT = t, sid = sel && sel.id; if (playing) pause(); load(); t = keepT; sel = sid ? V.clips.find(c => c.id === sid) || null : null; if (open) drawAll(); });   // keep the playhead and selection
  const byTrack = k => V.clips.filter(c => c.track === k).sort((a, b) => a.start - b.start);
  function layout() { let at = 0; byTrack('main').forEach(c => { c.start = at; at += c.dur; }); }      // the magnetic main track: no gaps
  const total = () => V.clips.reduce((m, c) => Math.max(m, c.start + c.dur), 0);
  const mediaOf = c => c.media && V.media.find(m => m.id === c.media);
  const tk = k => (V.tk && V.tk[k]) || {}, audible = k => !tk(k).mute && (!TRACKS.some(x => tk(x[0]).solo) || !!tk(k).solo);

  /* ---------- media ---------- */
  function ready(m) {                                                 // make the element a saved media item plays through
    if (R.has(m.id)) return R.get(m.id);
    if (m.kind === 'image' && m.data) { const el = new Image(); el.onload = () => open && render(); el.src = m.data; R.set(m.id, { el }); }
    else if (m.kind === 'video' || m.kind === 'audio') { R.set(m.id, { el: null, pending: true }); getFile(m.id).then(b => { if (b && !hasFile(m)) { attach(m, URL.createObjectURL(b)); if (open) drawAll(); } else if (!b) { const r = R.get(m.id); if (r && !r.el) r.missing = true; if (open) drawMedia(); } }); }
    else if (m.kind === 'song') { R.set(m.id, { el: null, pending: true }); ctx.songAudio && ctx.songAudio().then(a => { if (a) attach(m, URL.createObjectURL(a.blob)); }); }
    return R.get(m.id);
  }
  // Video and sound files are too big for the project file, so they are kept in this browser's own storage and found again after a reload.
  const idb = () => new Promise((res, rej) => { const r = indexedDB.open('nexus-media', 1); r.onupgradeneeded = () => r.result.createObjectStore('f'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  const putFile = async (id, blob) => { try { const d = await idb(); d.transaction('f', 'readwrite').objectStore('f').put(blob, id); } catch (e) { /* storage is not available here: the file lasts until the page reloads */ } };
  const getFile = async id => { try { const d = await idb(); return await new Promise(res => { const q = d.transaction('f').objectStore('f').get(id); q.onsuccess = () => res(q.result || null); q.onerror = () => res(null); }); } catch (e) { return null; } };
  const hasFile = m => { const r = R.get(m.id); return !!(r && r.el); };
  function attachBlob(m, blob) { putFile(m.id, blob); return attach(m, URL.createObjectURL(blob)); }
  function attach(m, url) { const el = document.createElement(m.kind === 'video' ? 'video' : 'audio'); el.src = url; el.preload = 'auto'; el.playsInline = true; el.crossOrigin = 'anonymous'; if (m.kind === 'video') el.addEventListener('seeked', () => open && !playing && render()); el.addEventListener('loadeddata', () => open && render()); R.set(m.id, { el, url }); peaksFor(m); return el; }
  const metaDur = el => new Promise(res => { const done = () => res(Number.isFinite(el.duration) && el.duration > 0 ? el.duration : 0); if (el.readyState >= 1) done(); else { el.addEventListener('loadedmetadata', done, { once: true }); el.addEventListener('error', () => res(0), { once: true }); } });
  const shrink = file => new Promise((res, rej) => { const im = new Image(); im.onload = () => { const k = Math.min(1, 1280 / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(im.src); res(/jpe?g/i.test(file.type) ? c.toDataURL('image/jpeg', .85) : c.toDataURL('image/webp', .9)); };   /* anything that may be see-through keeps its transparency */ im.onerror = rej; im.src = URL.createObjectURL(file); });
  async function addFiles(files) {
    for (const f of files) {
      const kind = f.type.startsWith('image/') ? 'image' : f.type.startsWith('video/') ? 'video' : f.type.startsWith('audio/') ? 'audio' : null; if (!kind) { ctx.toast(f.name + ' is not a picture, video or sound file.'); continue; }
      const name = f.name.replace(/\.[^.]+$/, '').slice(0, 40), lost = kind !== 'image' && V.media.find(x => x.kind === kind && x.name === name && !hasFile(x));
      if (lost) { try { lost.dur = (await metaDur(attachBlob(lost, f))) || lost.dur; ctx.toast('Found ' + f.name + ' again. Its clips are back.'); } catch (e) { ctx.toast('Could not open ' + f.name); } continue; }     /* the same file imported again reconnects its old clips */
      const m = { id: uid(), name, kind, dur: 4 };
      try { if (kind === 'image') { m.data = await shrink(f); ready(m); } else { m.dur = (await metaDur(attachBlob(m, f))) || 5; } } catch (e) { console.warn('import failed', e); ctx.toast('Could not open ' + f.name); continue; }
      V.media.push(m); place(m);
    }
    commit();
  }
  function place(m, at, o = {}) {                                             // put a media item on the timeline
    const track = m.kind === 'audio' || m.kind === 'song' ? 'audio' : 'main', end = byTrack(track).reduce((x, c) => Math.max(x, c.start + c.dur), 0);
    const c = { id: uid(), track, kind: m.kind === 'song' ? 'audio' : m.kind, media: m.id, start: at ?? (track === 'audio' ? 0 : end), dur: m.kind === 'image' ? (m.dur || 4) : (o.dur || m.dur), in: m.kind === 'image' ? 0 : (o.in || 0), fadeIn: 0, fadeOut: 0, vol: 1 };
    if (track === 'audio' && at == null && byTrack('audio').length) c.start = end; V.clips.push(c); sel = c; return c;
  }
  function addTitle(over) { const c = { id: uid(), track: over ? 'over' : 'main', kind: 'text', start: over ? t : 0, dur: 3, text: over ? 'Your words here' : 'My Title', color: '#ffffff', bg: over ? null : '#2a2024', size: over ? 56 : 96, pos: over ? 'bottom' : 'center', fadeIn: .3, fadeOut: .3 }; if (!over) c.start = total() + 1; V.clips.push(c); sel = c; commit(); }
  async function addSong() { const a = ctx.songAudio && await ctx.songAudio(); if (!a) return ctx.toast('Make a song in the Sound Studio first.'); V.media = V.media.filter(m => m.kind !== 'song' || V.clips.some(c => c.media === m.id)); const m = { id: uid(), name: 'My song', kind: 'song', dur: a.seconds }; attach(m, URL.createObjectURL(a.blob)); V.media.push(m); place(m); commit(); ctx.toast('Your song is on the Music track.'); }
  ctx.videoAddSong = addSong;
  ctx.videoAdd = ({ kind, data, blob, name, dur }) => { const m = { id: uid(), name: name || 'Clip', kind, dur: dur || 4 }; if (kind === 'image') { m.data = data; ready(m); } else attachBlob(m, blob); V.media.push(m); place(m); commit(); ctx.toast(m.name + ' is on the timeline.'); };
  function addBoard() { const items = ctx.project.board && ctx.project.board.items; const c = items && items.length && ctx.board.render(items, 2, 24); if (!c) return ctx.toast('Your whiteboard is empty. Draw something there first.'); const m = { id: uid(), name: 'Whiteboard', kind: 'image', data: c.toDataURL('image/jpeg', .9), dur: 4 }; ready(m); V.media.push(m); place(m); commit(); }

  /* ---------- record the World as a clip ---------- */
  function recordWorld() {
    if (!window.MediaRecorder) return ctx.toast('This browser cannot record video.');
    ctx.goStudio('world'); const stream = ctx.renderer.domElement.captureStream(30), type = pickType(), rec = new MediaRecorder(stream, type ? { mimeType: type } : {}), chunks = [], t0 = performance.now();
    const time = h('b', null, '0:00'), pill = h('div', { id: 'rec-pill', role: 'status' }, h('i'), 'Recording your world ', time, h('button', { class: 'danger', onclick: () => rec.stop() }, 'Stop and use it'));
    document.body.append(pill); const iv = setInterval(() => { const s = (performance.now() - t0) / 1000; time.textContent = fmtT(s).slice(0, -2); if (s > 120) rec.stop(); }, 250);
    rec.ondataavailable = e => e.data.size && chunks.push(e.data);
    rec.onstop = () => { clearInterval(iv); pill.remove(); recording = null; const secs = (performance.now() - t0) / 1000, m = { id: uid(), name: 'World recording', kind: 'video', dur: Math.max(.5, secs - .1) }; attachBlob(m, new Blob(chunks, { type: rec.mimeType || 'video/webm' })); ctx.goStudio('video'); V.media.push(m); place(m); commit(); ctx.toast('Your recording is on the timeline.'); };
    rec.start(250); recording = rec; ctx.toast('Recording. Press Run and play your world, then press Stop and use it.');
  }
  const pickType = () => ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'].find(x => window.MediaRecorder && MediaRecorder.isTypeSupported(x)) || '';

  /* ---------- drawing a frame ---------- */
  const fade = (c, at) => { const a = at - c.start, b = c.start + c.dur - at; return clamp(Math.min(c.fadeIn > 0 ? a / c.fadeIn : 1, c.fadeOut > 0 ? b / c.fadeOut : 1), 0, 1); };
  function fit(el, w, h2, W, H, cover) { const k = cover ? Math.max(W / w, H / h2) : Math.min(W / w, H / h2); g.drawImage(el, (W - w * k) / 2, (H - h2 * k) / 2, w * k, h2 * k); }
  function words(c, W, H) {
    const fs = (c.size || 64) * (W / 1280) * (W < H ? 1.5 : 1); g.font = `800 ${fs}px Geist, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    const lines = []; String(c.text || '').split('\n').forEach(par => { let line = ''; par.split(' ').forEach(w => { const x = line ? line + ' ' + w : w; if (g.measureText(x).width > W * .86 && line) { lines.push(line); line = w; } else line = x; }); lines.push(line); });
    const lh = fs * 1.15, y0 = c.pos === 'top' ? H * .14 : c.pos === 'bottom' ? H * .86 - (lines.length - 1) * lh : H / 2 - (lines.length - 1) * lh / 2;
    lines.forEach((l, i) => { if (!c.bg) { g.lineWidth = fs * .16; g.strokeStyle = 'rgba(0,0,0,.55)'; g.lineJoin = 'round'; g.strokeText(l, W / 2, y0 + i * lh); } g.fillStyle = c.color || '#fff'; g.fillText(l, W / 2, y0 + i * lh); });
  }
  /* ---------- motion: every clip has a base position and optional keyframes per property ---------- */
  const MOTION = [['x', 'Across', -1, 1, .01, 0], ['y', 'Up / down', -1, 1, .01, 0], ['scale', 'Size', .1, 4, .01, 1], ['rot', 'Turn', -180, 180, 1, 0], ['op', 'Opacity', 0, 1, .01, 1]];
  const ease = x => x < .5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2;
  function kv(c, key, tc) { const a = c.kf && c.kf[key], d = MOTION.find(m => m[0] === key)[5], base = c.m && c.m[key] != null ? c.m[key] : d; return nodeVal(a, tc, base, 's'); }
  const kfAt = (c, key, tc) => c.kf && c.kf[key] && c.kf[key].find(k => Math.abs(k[0] - tc) < .06);
  function zoomKeys(c, by) { const tc = clamp(t - c.start, 0, c.dur), t2 = Math.min(c.dur, tc + .6); if (t2 - tc < .1) return ctx.toast('Move the playhead earlier in the clip first.'); c.kf = c.kf || {};
    for (const k of ['scale', 'x', 'y']) { const v = kv(c, k, tc), a = c.kf[k] = c.kf[k] || []; if (!kfAt(c, k, tc)) { a.push([+tc.toFixed(2), v]); a.sort((p, q) => p[0] - q[0]); } setMotion(c, k, by ? (k === 'scale' ? Math.min(4, +(v * by).toFixed(2)) : v) : k === 'scale' ? 1 : 0, t2); }
    commit(); seek(c.start + t2); ctx.toast(by ? 'Zoom added. Now drag the picture on the monitor to choose the spot.' : 'Zoom out added.'); }
  function setMotion(c, key, v, tc) { const a = c.kf && c.kf[key]; if (a && a.length) { const k = kfAt(c, key, tc); if (k) k[1] = v; else { a.push([+tc.toFixed(2), v]); a.sort((p, q) => p[0] - q[0]); } } else (c.m = c.m || {})[key] = v; }
  function toggleKey(c, key, tc) { c.kf = c.kf || {}; const a = c.kf[key] = c.kf[key] || [], k = kfAt(c, key, tc); if (k) a.splice(a.indexOf(k), 1); else { a.push([+tc.toFixed(2), kv(c, key, tc)]); a.sort((p, q) => p[0] - q[0]); } if (!a.length) delete c.kf[key]; }
  const slotsOf = c => { if (!c.fx) c.fx = []; if (c.look) { c.fx.push(slotOf('look-' + c.look)); c.look = null; } return c.fx; };
  function paintClip(c, k, W, H, tc) {
    if (c.kind === 'text') { if (c.bg) { g.fillStyle = c.bg; g.fillRect(0, 0, W, H); } const p = clamp(tc / .6, 0, 1), e = 1 - Math.pow(1 - p, 3), an = c.anim || ''; g.save(); let cc = c;
      if (an === 'rise') { g.globalAlpha *= e; g.translate(0, (1 - e) * H * .08); } else if (an === 'drop') { g.globalAlpha *= e; g.translate(0, -(1 - e) * H * .12); }
      else if (an === 'pop') { const sc = p < 1 ? .4 + e * .6 + Math.sin(p * Math.PI) * .12 : 1; g.translate(W / 2, H / 2); g.scale(sc, sc); g.translate(-W / 2, -H / 2); }
      else if (an === 'slide') g.translate(-(1 - e) * W, 0); else if (an === 'wave') g.translate(0, Math.sin(tc * 5) * H * .012);
      else if (an === 'type') { const full = String(c.text || ''); cc = { ...c, text: full.slice(0, Math.ceil(full.length * clamp(tc / Math.min(c.dur * .6, Math.max(.4, full.length * .05)), 0, 1))) }; }
      words(cc, W, H); g.restore(); return; }
    const r = R.get(c.media), el = r && r.el;
    if (c.kind === 'image' && el && el.complete && el.naturalWidth) fit(el, el.naturalWidth, el.naturalHeight, W, H, k === 'main'); else if (c.kind === 'video' && el && el.readyState >= 2) fit(el, el.videoWidth, el.videoHeight, W, H, true); else { g.fillStyle = '#2a2024'; g.fillRect(0, 0, W, H); g.fillStyle = '#fff'; g.font = `600 ${W / 36}px Geist, sans-serif`; g.textAlign = 'center'; g.fillText(el ? 'Loading…' : 'This clip needs its file again. Import "' + ((mediaOf(c) || {}).name || 'file') + '".', W / 2, H / 2); }
  }
  // Draw one clip, with its effects, into a layer; then place the layer on the frame with its motion.
  function clipLayer(L, c, k, W, H, tc) { return drawFx(L, slotsOf(c), ctx.plugins.video, gg => { const o = g; g = gg; try { paintClip(c, k, W, H, tc); } finally { g = o; } }, W, H, t, tc, c.dur); }
  function stamp(L, c, W, H, tc, alpha) { G.save(); G.globalAlpha = clamp(alpha * kv(c, 'op', tc), 0, 1); const sc = kv(c, 'scale', tc), rot = kv(c, 'rot', tc); G.translate(W / 2 + kv(c, 'x', tc) * W, H / 2 + kv(c, 'y', tc) * H); G.rotate(rot * Math.PI / 180); G.scale(sc, sc); G.drawImage(L, -W / 2, -H / 2); G.restore(); }
  function render() {
    const [W, H] = FORMATS[V.fmt]; if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    G.globalAlpha = 1; G.fillStyle = '#000'; G.fillRect(0, 0, W, H);
    ['main', 'over', 'over2'].forEach(k => !tk(k).hide && byTrack(k).forEach(c => {
      if (t < c.start || t >= c.start + c.dur) return; const tc = t - c.start, td = Math.min(c.transDur || .6, c.dur / 2), tr = k === 'main' && c.trans && tc < td ? c.trans : '';
      if (!tr) return stamp(clipLayer(layer, c, k, W, H, tc), c, W, H, tc, fade(c, t));
      const p = tc / td, e = ease(p), prev = byTrack('main').find(x => x !== c && Math.abs(x.start + x.dur - c.start) < .06);
      const old = a => { if (prev && a > 0) stamp(clipLayer(layer2, prev, k, W, H, prev.dur - .02), prev, W, H, prev.dur - .02, a); };
      const L = () => clipLayer(layer, c, k, W, H, tc);
      if (tr === 'dissolve') { old(1); stamp(L(), c, W, H, tc, e); }
      else if (tr === 'black') { if (p < .5) old(1 - p * 2); else stamp(L(), c, W, H, tc, p * 2 - 1); }
      else if (tr === 'slide') { old(1); G.save(); G.translate((1 - e) * W, 0); stamp(L(), c, W, H, tc, 1); G.restore(); }
      else if (tr === 'push') { G.save(); G.translate(-e * W, 0); old(1); G.restore(); G.save(); G.translate((1 - e) * W, 0); stamp(L(), c, W, H, tc, 1); G.restore(); }
      else if (tr === 'wipe') { old(1); G.save(); G.beginPath(); G.rect(0, 0, W * e, H); G.clip(); stamp(L(), c, W, H, tc, 1); G.restore(); }
      else if (tr === 'zoom') { old(1); G.save(); G.translate(W / 2, H / 2); G.scale(.3 + .7 * e, .3 + .7 * e); G.translate(-W / 2, -H / 2); stamp(L(), c, W, H, tc, e); G.restore(); }
      else if (tr === 'spin') { old(1); G.save(); G.translate(W / 2, H / 2); G.rotate((1 - e) * -1.2); G.scale(e, e); G.translate(-W / 2, -H / 2); stamp(L(), c, W, H, tc, e); G.restore(); }
      else stamp(L(), c, W, H, tc, fade(c, t));
    }));
  }

  /* ---------- playback: keep each video and sound in step with the playhead ---------- */
  function graph() { if (!actx) { actx = new (window.AudioContext || window.webkitAudioContext)(); master = actx.createGain(); master.connect(actx.destination); dest = actx.createMediaStreamDestination(); master.connect(dest); try { const sp = actx.createChannelSplitter(2); master.connect(sp); an = [0, 1].map(i => { const a = actx.createAnalyser(); a.fftSize = 1024; sp.connect(a, i); return a; }); } catch (e) { an = null; } } if (actx.state === 'suspended') actx.resume(); R.forEach(r => { if (r.el && r.el.play && !r.node) { try { r.node = actx.createMediaElementSource(r.el); r.gain = actx.createGain(); r.node.connect(r.gain).connect(master); } catch (e) { r.node = true; } } }); }
  function sync() {
    const active = new Map(); V.clips.forEach(c => { if ((c.kind === 'video' || c.kind === 'audio') && t >= c.start && t < c.start + c.dur) { const r = R.get(c.media); if (r && r.el && !active.has(r)) active.set(r, c); } });
    R.forEach(r => { const el = r.el; if (!el || !el.play) return; const c = active.get(r);
      if (!c) { if (!el.paused) el.pause(); return; }
      const sp = c.speed || 1, want = (t - c.start) * sp + (c.in || 0), v = audible(c.track) ? clamp(nodeVal(c.kf && c.kf.vol, t - c.start, c.vol ?? 1) * (tk(c.track).vol ?? 1) * fade(c, t), 0, 1) : 0; if (el.playbackRate !== sp) el.playbackRate = sp; if (r.gain) r.gain.gain.value = v; else el.volume = v;
      if (playing) { if (el.paused) { el.currentTime = want; el.play().catch(() => {}); } else if (Math.abs(el.currentTime - want) > .35) el.currentTime = want; }
      else { if (!el.paused) el.pause(); if (Math.abs(el.currentTime - want) > .04) el.currentTime = want; } });
  }
  function frame(now) { const dt = Math.min(.1, (now - lastNow) / 1000); lastNow = now; t += dt; if (t >= total()) { if (loop && !exporting && !recVoice && total() > .2) { t = 0; R.forEach(r => { if (r.el && r.el.pause && !r.el.paused) r.el.pause(); }); } else { t = total(); pause(); if (exporting) exporting.done(); return; } } sync(); render(); head(); meter(); raf = requestAnimationFrame(frame); }
  function play() { if (!V.clips.length) return ctx.toast('Add a clip first.'); if (t >= total() - .05) t = 0; graph(); playing = true; lastNow = performance.now(); sync(); raf = requestAnimationFrame(frame); bar(); }
  function pause() { cancelAnimationFrame(raf); playing = false; sync(); if (open) { render(); head(); bar(); lv = [0, 0]; meter(); } }
  function seek(x) { t = clamp(x, 0, Math.max(total(), 0)); sync(); render(); head(); if (sel && sel.kf && Object.keys(sel.kf).length && !playing) drawProps(); }

  /* ---------- deliver ---------- */
  function exportVideo() {
    if (!V.clips.length) return ctx.toast('Add a clip first.'); if (!window.MediaRecorder) return ctx.toast('This browser cannot save video. Try Chrome, Edge or Safari.');
    pause(); t = 0; graph(); const type = pickType(), stream = cv.captureStream(30); dest.stream.getAudioTracks().forEach(a => stream.addTrack(a));
    const rec = new MediaRecorder(stream, type ? { mimeType: type, videoBitsPerSecond: 5e6 } : {}), chunks = []; rec.ondataavailable = e => e.data.size && chunks.push(e.data);
    const note = h('div', { class: 'vd-export', role: 'status' }, h('b', null, 'Saving your video…'), h('span', null, 'It plays through once while it saves. Keep this tab open.'), h('button', { onclick: () => { exporting.cancel = true; rec.stop(); } }, 'Cancel'));
    root.append(note); exporting = { rec, cancel: false, done: () => setTimeout(() => rec.state !== 'inactive' && rec.stop(), 200) };
    rec.onstop = () => { const ex = exporting; exporting = null; note.remove(); pause(); if (ex.cancel) return; const ext = (rec.mimeType || type).includes('mp4') ? 'mp4' : 'webm', a = h('a', { href: URL.createObjectURL(new Blob(chunks, { type: rec.mimeType || 'video/webm' })), download: ($('proj-name').value || 'video') + '.' + ext }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 8000); ctx.toast('Video saved as a .' + ext + ' file.'); };
    rec.start(250); play();
  }
  async function storyboard() {
    const idea = prompt('What is your video about? For example: how our school can save water'); if (!idea) return; ctx.toast('Asking Claude for a storyboard…');
    try { const s = window.claude && await window.claude.use('sample'); if (!s) throw 0; const r = await s(`A student is making a short video in a classroom studio about: "${idea.slice(0, 300)}". Plan 5 title cards that outline the video as prompts for what the student should show next (not finished content). Reply with ONLY JSON: [{"text": "<max 8 words>", "seconds": 2-4, "bg": "<dark hex colour>"}]`, { modelTier: 'quick', cache: false });
      JSON.parse((r.text.match(/\[[\s\S]*\]/) || [r.text])[0]).slice(0, 8).forEach(x => V.clips.push({ id: uid(), track: 'main', kind: 'text', start: total() + 1, dur: clamp(+x.seconds || 3, 1.5, 6), text: String(x.text || '').slice(0, 80), color: '#ffffff', bg: /^#[0-9a-f]{6}$/i.test(x.bg) ? x.bg : '#2a2024', size: 84, pos: 'center', fadeIn: .3, fadeOut: .3 }));
      commit(); ctx.toast('Storyboard added. Put your own clips between the cards, then delete the cards you do not need.');
    } catch (e) { ctx.toast('The AI helper is not available here. Open this studio inside Claude to use it.'); }
  }

  /* ---------- editing ---------- */
  function splitAt(c, at) { const b = JSON.parse(JSON.stringify(c)), cut = at - c.start; b.id = uid(); b.start = at; b.dur = c.dur - cut; b.in = (c.in || 0) + cut * (c.speed || 1); b.fadeIn = 0; b.trans = ''; if (b.kf) Object.values(b.kf).forEach(a => { a.forEach(k => k[0] -= cut); }); (b.fx || []).forEach(sl => { if (sl.kf) Object.values(sl.kf).forEach(a => a.forEach(k => k[0] -= cut)); }); c.dur = cut; c.fadeOut = 0; V.clips.push(b); return b; }
  const under = (at, k) => V.clips.find(x => (!k || x.track === k) && !tk(x.track).lock && at > x.start + .15 && at < x.start + x.dur - .15);
  const locked = c => !!(c && tk(c.track).lock) && (ctx.toast('That track is locked. Unlock it in the track header first.'), true);
  function split() { const c = sel && t > sel.start + .15 && t < sel.start + sel.dur - .15 ? sel : under(t, 'main') || under(t); if (!c) return ctx.toast('Move the playhead over a clip, then split.'); if (locked(c)) return; sel = splitAt(c, t); commit(); }
  function del() { if (!sel || locked(sel)) return; V.clips = V.clips.filter(c => c !== sel); sel = null; commit(); }
  function dup() { if (!sel || locked(sel)) return; const b = JSON.parse(JSON.stringify(sel)); b.id = uid(); b.start = sel.start + sel.dur - (sel.track === 'main' ? .0005 : 0);   /* on the main track, land right after the original, not after the next clip */ V.clips.push(b); sel = b; commit(); }
  const maxDur = c => { const m = mediaOf(c); return (c.kind === 'video' || c.kind === 'audio') && m ? Math.max(.3, (m.dur - (c.in || 0)) / (c.speed || 1)) : 600; };
  function snap(x, self) { if (!snapOn) return x; const pts = [0, t]; V.clips.forEach(c => { if (c !== self) pts.push(c.start, c.start + c.dur); }); let best = x, d = 8 / pps; pts.forEach(p => { if (Math.abs(p - x) < d) { d = Math.abs(p - x); best = p; } }); return best; }

  /* ---------- thumbnails and waveforms, made once per file and kept ---------- */
  const thumbs = new Map(); let tq = Promise.resolve(), decodeCtx = null;
  function thumb(m, time) {                                           // one frame of a video file, grabbed with a spare player so the timeline player is never disturbed
    const key = m.id + '@' + time; if (thumbs.has(key)) return key; const r = R.get(m.id); if (!r || !r.url || m.kind !== 'video') return key; thumbs.set(key, '');
    tq = tq.then(() => new Promise(res => { const v = r.tv || (r.tv = Object.assign(document.createElement('video'), { src: r.url, muted: true, preload: 'auto', playsInline: true })); let done = false;
      const fin = ok => { if (done) return; done = true; if (ok) { try { const c = document.createElement('canvas'); c.width = 160; c.height = Math.max(40, Math.round(160 * (v.videoHeight || 9) / (v.videoWidth || 16))); c.getContext('2d').drawImage(v, 0, 0, c.width, c.height); const u = c.toDataURL('image/jpeg', .6); thumbs.set(key, u); root.querySelectorAll('img[data-th="' + key + '"]').forEach(im => { im.src = u; }); } catch (e) { /* a frame we cannot read stays blank */ } } res(); };
      v.addEventListener('seeked', () => fin(true), { once: true }); setTimeout(() => fin(false), 1500);
      const go = () => { v.currentTime = clamp(time + .04, 0, Math.max(0, (v.duration || time + 1) - .05)); }; if (v.readyState >= 1) go(); else v.addEventListener('loadedmetadata', go, { once: true }); }));
    return key;
  }
  async function peaksFor(m) {                                        // loudness over time, for drawing the sound inside a clip
    const r = R.get(m.id); if (!r || !r.url || r.peaks || r.peaking) return; r.peaking = true;
    try { const ab = await (await fetch(r.url)).arrayBuffer(); if (ab.byteLength > 150e6) return; decodeCtx = decodeCtx || new (window.OfflineAudioContext || window.webkitOfflineAudioContext)(1, 2, 44100);
      const buf = await decodeCtx.decodeAudioData(ab), d = buf.getChannelData(0), n = Math.ceil(buf.duration * PK), blk = Math.max(1, Math.floor(d.length / n)), pk = new Float32Array(n);
      for (let i = 0; i < n; i++) { let mx = 0; const e = Math.min(d.length, (i + 1) * blk); for (let j = i * blk; j < e; j += 4) { const a = d[j] < 0 ? -d[j] : d[j]; if (a > mx) mx = a; } pk[i] = mx; }
      r.peaks = pk; if (open && !dragging) { drawTL(); if (src && src.m === m) drawSrc(); }
    } catch (e) { /* a file with no sound we can read simply has no waveform */ }
  }
  function wave(cvs, m, c) { const r = m && R.get(m.id), pk = r && r.peaks; if (!pk) return; const w = cvs.width, hh = cvs.height, g2 = cvs.getContext('2d'), sp = c.speed || 1, vol = c.vol ?? 1; g2.clearRect(0, 0, w, hh); g2.fillStyle = 'rgba(255,255,255,.78)';
    for (let x = 0; x < w; x++) { const v = (pk[Math.floor(((c.in || 0) + x / w * c.dur * sp) * PK)] || 0) * vol, bh = Math.max(1, Math.min(hh, v * hh)); g2.fillRect(x, (hh - bh) / 2, 1, bh); } }
  function meter() {
    const g2 = meterCv.getContext('2d'), W = meterCv.width, H = meterCv.height, buf = meter.buf || (meter.buf = new Float32Array(1024)); g2.clearRect(0, 0, W, H);
    [0, 1].forEach(i => { let pk = 0; if (an && playing) { an[i].getFloatTimeDomainData(buf); for (let j = 0; j < buf.length; j += 2) { const a = Math.abs(buf[j]); if (a > pk) pk = a; } } lv[i] = Math.max(pk, lv[i] * .88);
      const db = lv[i] > .001 ? 20 * Math.log10(lv[i]) : -60, p = clamp((db + 60) / 60, 0, 1), x = 4 + i * 13, full = H - 8, fill = p * full; g2.fillStyle = '#25272c'; g2.fillRect(x, 4, 10, full);
      [[0, .8, '#3ecf8e'], [.8, .95, '#f2c04a'], [.95, 1, '#ef5d5d']].forEach(([a, b, col]) => { const lo = a * full, hi = Math.min(fill, b * full); if (hi > lo) { g2.fillStyle = col; g2.fillRect(x, 4 + full - hi, 10, hi - lo); } }); });
  }

  /* ---------- screen ---------- */
  const NS = 'http://www.w3.org/2000/svg';
  const IC = { select: '<path d="M6 3l12 9-5 1 3 6-2 1-3-6-4 3z"/>', razor: '<circle cx="6" cy="7" r="2.5"/><circle cx="6" cy="17" r="2.5"/><path d="M8 8.5L20 17M8 15.5L20 7"/>', text: '<path d="M5 7V4h14v3M12 4v16M9 20h6"/>', marker: '<path d="M7 21V4h10l-2.5 4 2.5 4H7"/>', magnet: '<path d="M5 4v8a7 7 0 0 0 14 0V4h-4v8a3 3 0 0 1-6 0V4zM5 8h4M15 8h4"/>',
    undo: '<path d="M8 5L3 10l5 5M3 10h11a6 6 0 0 1 0 12h-3"/>', redo: '<path d="M16 5l5 5-5 5M21 10H10a6 6 0 0 0 0 12h3"/>', trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>', split: '<path d="M12 3v18M8 8l-4 4 4 4M16 8l4 4-4 4"/>', copy: '<path d="M9 9h11v11H9zM5 15V4h11"/>',
    eye: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>', eyeoff: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM4 4l16 16"/>', lock: '<path d="M6 11h12v9H6zM8 11V8a4 4 0 0 1 8 0v3"/>', unlock: '<path d="M6 11h12v9H6zM8 11V8a4 4 0 0 1 7.6-1.8"/>',
    mic: '<path d="M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM5 11a7 7 0 0 0 14 0M12 18v3"/>', play: '<path class="f" d="M7 4l13 8-13 8z"/>', pause: '<path class="f" d="M7 4h4v16H7zM14 4h4v16h-4z"/>', start: '<path class="f" d="M20 4L9 12l11 8z"/><path d="M6 4v16"/>', end: '<path class="f" d="M4 4l11 8-11 8z"/><path d="M18 4v16"/>',
    stepb: '<path class="f" d="M15 5l-9 7 9 7z"/><path d="M19 5v14"/>', stepf: '<path class="f" d="M9 5l9 7-9 7z"/><path d="M5 5v14"/>', loop: '<path d="M17 2l4 4-4 4M3 11V9a3 3 0 0 1 3-3h15M7 22l-4-4 4-4M21 13v2a3 3 0 0 1-3 3H3"/>', camera: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
    markin: '<path d="M10 4H7v6l-2 2 2 2v6h3"/>', markout: '<path d="M14 4h3v6l2 2-2 2v6h-3"/>', insert: '<path d="M4 6h16M4 18h16M12 9v6M9 12h6"/>', append: '<path d="M4 12h10M10 8l4 4-4 4M19 5v14"/>', close: '<path d="M6 6l12 12M18 6L6 18"/>', zoomout: '<circle cx="11" cy="11" r="6"/><path d="M8 11h6M16 16l4 4"/>', zoomin: '<circle cx="11" cy="11" r="6"/><path d="M8 11h6M11 8v6M16 16l4 4"/>' };
  const ic = n => { const s = document.createElementNS(NS, 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', 'vd-ic'); s.setAttribute('aria-hidden', 'true'); s.innerHTML = IC[n] || ''; return s; };
  const btn = (label, fn, title, cls) => h('button', { class: cls || '', title: title || label, onclick: fn }, label);
  const ib = (icon, label, fn, cls) => h('button', { class: 'vd-ib ' + (cls || ''), title: label, 'aria-label': label, onclick: fn }, ic(icon));
  function scrubber(onSeek, label) { const fill = h('i', { class: 'f' }), io = h('i', { class: 'io' }), el = h('div', { class: 'vd-scrub', role: 'slider', tabindex: '0', 'aria-label': label, 'aria-valuemin': '0', 'aria-valuemax': '100' }, io, fill);
    const go = e => { const r = el.getBoundingClientRect(); onSeek(clamp((e.clientX - r.left) / r.width, 0, 1)); }; el.addEventListener('pointerdown', e => { el.setPointerCapture(e.pointerId); go(e); }); el.addEventListener('pointermove', e => { if (el.hasPointerCapture(e.pointerId)) go(e); });
    return { el, set: p => { fill.style.width = clamp(p, 0, 1) * 100 + '%'; el.setAttribute('aria-valuenow', String(Math.round(clamp(p, 0, 1) * 100))); }, range: (a, b) => { io.style.left = a * 100 + '%'; io.style.width = Math.max(0, b - a) * 100 + '%'; } }; }
  const narrow = () => document.body.classList.contains('phone');

  let kfOpen = false, kfEd = null, kfFor = null; const KHUE = { x: '#22b8cf', y: '#7c5cff', scale: '#2fbf71', rot: '#f2a516', op: '#e64980' };
  const kfBox = h('div', { class: 'vd-kfbox', hidden: true }), kfBtn = h('button', { class: 'vd-kfbtn', 'aria-pressed': 'false', title: 'Open the keyframe graph: animate the selected clip\'s motion, volume and effects with nodes', onclick: () => { kfOpen = !kfOpen; drawKf(); } }, 'Keyframes');
  const top = h('div', { class: 'st-top' }), media = h('aside', { class: 'vd-media' }), props = h('aside', { class: 'vd-props' }), tools = h('div', { class: 'vd-tools' }), rail = h('div', { class: 'vd-rail', role: 'toolbar', 'aria-label': 'Timeline tools', 'aria-orientation': 'vertical' }), lanes = h('div', { class: 'vd-lanes' }), headEl = h('div', { class: 'vd-head' }), tl = h('div', { class: 'vd-tl' }, lanes);
  const meterCv = h('canvas', { class: 'vd-meter', width: 32, height: 240, 'aria-hidden': 'true' }), cornerTc = h('b', { class: 'vd-corner' }, '00:00:00');
  // Program monitor: what the timeline plays. Built once, so its buttons are never replaced under the pointer.
  const progTc = h('span', { class: 'vd-tc' }, '00:00:00'), progDur = h('span', { class: 'vd-tc dim' }, '00:00:00'), progScrub = scrubber(p => { pause(); seek(p * total()); }, 'Position in the video');
  const playBtn = ib('play', 'Play (Space)', () => playing ? pause() : play(), 'big'), loopBtn = ib('loop', 'Loop: play again from the start', () => { loop = !loop; loopBtn.classList.toggle('on', loop); loopBtn.setAttribute('aria-pressed', String(loop)); });
  const cuts = () => [...new Set([0, total(), ...V.clips.flatMap(c => [c.start, c.start + c.dur]), ...V.markers.map(m => m.t)].map(x => +x.toFixed(3)))].sort((a, b) => a - b);
  const jump = d => { const cs = cuts(); pause(); seek(d < 0 ? ([...cs].reverse().find(x => x < t - .02) ?? 0) : (cs.find(x => x > t + .02) ?? total())); };
  function still() { cv.toBlob(b => { if (!b) return; const a = h('a', { href: URL.createObjectURL(b), download: ($('proj-name').value || 'video') + '-frame.png' }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); ctx.toast('This frame is saved as a picture.'); }); }
  const progPane = h('section', { class: 'vd-mon', 'aria-label': 'Program monitor' }, h('header', null, h('b', null, 'Program'), h('span', null, 'What your timeline plays')), h('div', { class: 'vd-view' }, cv), progScrub.el,
    h('div', { class: 'vd-trans' }, progTc, h('span', { class: 'vd-keys' }, ib('start', 'Back to the last cut (Up arrow)', () => jump(-1)), ib('stepb', 'Back one frame (Left arrow)', () => { pause(); seek(t - 1 / FPS); }), playBtn, ib('stepf', 'Forward one frame (Right arrow)', () => { pause(); seek(t + 1 / FPS); }), ib('end', 'On to the next cut (Down arrow)', () => jump(1))),
      h('span', { class: 'vd-tr-r' }, loopBtn, ib('camera', 'Save this frame as a picture', still), progDur)));
  // Source monitor: look at one file before it goes in, mark the part you want, then insert it.
  const srcPane = h('section', { class: 'vd-mon vd-src', 'aria-label': 'Source monitor', hidden: true }), mons = h('div', { class: 'vd-mons' }, srcPane, progPane);
  let srcScrub = null, srcTc = null, srcPlay = null;
  function closeSrc(quiet) { if (src && src.el) { src.el.pause(); src.el.removeAttribute('src'); try { src.el.load(); } catch (e) { /* already gone */ } } src = null; if (!quiet) { drawSrc(); media.querySelectorAll('.vd-item.on').forEach(x => x.classList.remove('on')); } }
  function openSrc(m) { closeSrc(true); const r = R.get(m.id); src = { m, in: 0, out: m.dur, el: null };
    if (m.kind !== 'image' && r && r.url) { const el = document.createElement(m.kind === 'video' ? 'video' : 'audio'); el.src = r.url; el.preload = 'auto'; el.playsInline = true; src.el = el; const s0 = src;
      const tick = () => { if (src !== s0) return; srcHead(); if (!el.paused) requestAnimationFrame(tick); }; el.addEventListener('play', tick); el.addEventListener('pause', srcHead); el.addEventListener('seeked', srcHead); }
    drawSrc(); media.querySelectorAll('.vd-item').forEach(x => x.classList.toggle('on', x.dataset.id === m.id)); }
  function srcHead() { if (!src || !srcScrub) return; const el = src.el, m = src.m, at = el ? el.currentTime : 0; if (el && !el.paused && at >= src.out) el.pause(); srcTc.textContent = tcode(at); srcScrub.set(m.dur ? at / m.dur : 0); srcScrub.range(src.in / m.dur, src.out / m.dur); if (srcPlay) { srcPlay.replaceChildren(ic(el && !el.paused ? 'pause' : 'play')); } }
  function useSrc(insert) { if (!src) return; const m = src.m, c = place(m, null, { in: src.in, dur: Math.max(.3, src.out - src.in) }); if (insert) { if (c.track === 'main') { const x = under(t, 'main'); if (x && x !== c) splitAt(x, t); c.start = t - .0005; } else c.start = t; } commit(); if (insert) seek(c.start + c.dur); }
  function drawSrc() {
    mons.classList.toggle('two', !!src); srcPane.hidden = !src; if (!src) { srcScrub = srcTc = srcPlay = null; srcPane.replaceChildren(); return; } const m = src.m, el = src.el, timed = !!el;
    let view; if (m.kind === 'image') view = h('img', { src: m.data, alt: m.name }); else if (m.kind === 'video' && el) view = el; else if (el) { view = h('canvas', { class: 'vd-srcwave', width: 900, height: 240, 'aria-label': 'Sound wave of ' + m.name }); wave(view, m, { in: 0, dur: m.dur, vol: 1 }); } else view = h('p', { class: 'hint' }, 'This file was not saved with the project. Import it again.');
    srcTc = h('span', { class: 'vd-tc' }, '00:00:00'); srcScrub = scrubber(p => { if (el) el.currentTime = p * m.dur; }, 'Position in this file'); srcPlay = ib('play', 'Play this file', () => { if (!el) return; if (el.paused) { if (el.currentTime >= src.out - .05 || el.currentTime < src.in) el.currentTime = src.in; el.play().catch(() => {}); } else el.pause(); }, 'big');
    const mark = k => { if (!el) return; if (k === 'in') src.in = clamp(el.currentTime, 0, src.out - .3); else src.out = clamp(el.currentTime, src.in + .3, m.dur); srcHead(); len.textContent = tcode(src.out - src.in); };
    const len = h('span', { class: 'vd-tc dim', title: 'Length of the part you marked' }, tcode(timed ? src.out - src.in : (m.dur || 4)));
    srcPane.replaceChildren(h('header', null, h('b', null, 'Source'), h('span', null, m.name), ib('close', 'Close the source monitor', () => closeSrc())), h('div', { class: 'vd-view' }, view), srcScrub.el,
      h('div', { class: 'vd-trans' }, srcTc, h('span', { class: 'vd-keys' }, timed ? ib('markin', 'Start here: mark the first frame you want (I)', () => mark('in')) : null, timed ? srcPlay : null, timed ? ib('markout', 'End here: mark the last frame you want (O)', () => mark('out')) : null),
        h('span', { class: 'vd-tr-r' }, btn('Insert', () => useSrc(true), 'Put the marked part in at the playhead', 'primary'), btn('Append', () => useSrc(false), 'Put the marked part at the end of the timeline'), len)));
    srcHead();
  }
  root.append(top, h('div', { class: 'vd-main' }, media, mons, props), h('div', { class: 'vd-deck' }, rail, h('div', { class: 'vd-tlwrap' }, tools, tl, kfBox), h('div', { class: 'vd-meterbox', title: 'Sound level. Keep the loud parts out of the red.' }, meterCv, h('span', null, 'L R'))), fileIn);

  function bar() {
    top.replaceChildren(ctx.pageTabs('video'), h('label', { class: 'st-group' }, 'Shape', h('select', { onchange: e => { V.fmt = e.target.value; commit(); } }, Object.entries(FORMATS).map(([k, f]) => h('option', { value: k, selected: k === V.fmt }, f[2])))),
      h('span', { class: 'st-spacer' }), h('span', { class: 'st-group' }, btn('AI outline', storyboard, 'Claude plans title cards for your idea'), btn('Save video', exportVideo, 'Save the finished video as a file', 'primary')));
    playBtn.replaceChildren(ic(playing ? 'pause' : 'play')); playBtn.title = playing ? 'Pause (Space)' : 'Play (Space)'; playBtn.setAttribute('aria-label', playBtn.title); head();
  }
  function head() { if (kfOpen && kfEd) kfEd.paint(); const x = HW + t * pps, s = tcode(t), tot = total(); headEl.style.transform = `translateX(${x}px)`; progTc.textContent = s; cornerTc.textContent = s; progDur.textContent = tcode(tot); progScrub.set(tot ? t / tot : 0);
    if (playing) { const L = tl.scrollLeft, vw = tl.clientWidth; if (x > L + vw - 48 || x < L + HW) tl.scrollLeft = Math.max(0, x - HW - 80); } }

  /* ---------- left panel: media, text, audio, transitions ---------- */
  let tab = 'media';
  const TEXTS = [['Title card', 'A full-screen title between clips', { text: 'My Title', bg: '#16171a', size: 96, pos: 'center' }], ['Words on top', 'Text over your video at the playhead', { text: 'Your words here', size: 56, pos: 'bottom' }], ['Name strip', 'Who is speaking, low on the screen', { text: 'Name · what they do', size: 40, pos: 'bottom', anim: 'slide' }],
    ['Caption', 'What is being said, for viewers with the sound off', { text: 'What is being said', size: 36, pos: 'bottom' }], ['Big word', 'One word that pops', { text: 'WOW', size: 150, pos: 'center', anim: 'pop' }], ['Credits', 'Who made it, at the end', { text: 'Made by\nYour name', bg: '#000000', size: 52, pos: 'center', anim: 'rise' }]];
  function addText(p) { const c = { id: uid(), track: p.bg ? 'main' : 'over', kind: 'text', start: p.bg ? total() + 1 : t, dur: 3, text: p.text, color: '#ffffff', bg: p.bg || null, size: p.size, pos: p.pos, anim: p.anim || '', fadeIn: .3, fadeOut: .3 }; V.clips.push(c); sel = c; ptab = 'clip'; commit(); }
  function setTrans(k) { const c = sel && sel.track === 'main' ? sel : byTrack('main').find(x => t >= x.start && t < x.start + x.dur); if (!c) return ctx.toast('Select a clip on the Main track first. A transition is how that clip arrives.'); c.trans = k; sel = c; commit(); if (k) { seek(Math.max(0, c.start - .5)); play(); } }
  function item(m) { const r = R.get(m.id), lost = !r || r.missing || (!r.el && !r.pending);
    return h('button', { class: 'vd-item' + (lost ? ' lost' : '') + (src && src.m === m ? ' on' : ''), 'data-id': m.id, title: lost ? 'This file was not saved with the project. Import it again.' : 'Click to look at it in the Source monitor. Double-click to add it to the end.', onclick: () => { if (lost) return fileIn.click(); if (narrow()) { place(m); commit(); } else if (!src || src.m !== m) openSrc(m); }, ondblclick: () => { if (!lost && !narrow()) { place(m); commit(); } } },
      m.kind === 'image' && m.data ? h('img', { src: m.data, alt: '' }) : m.kind === 'video' ? h('img', { alt: '', 'data-th': thumb(m, 0), src: thumbs.get(m.id + '@0') || 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==' }) : h('i', null, 'Sound'), h('em', null, m.kind === 'image' ? 'Picture' : tcode(m.dur)), h('span', null, m.name)); }
  function drawMedia() {
    const tabs = h('div', { class: 'vd-tabs', role: 'tablist', 'aria-label': 'Add to your video' }, [['media', 'Media'], ['text', 'Text'], ['audio', 'Audio'], ['trans', 'Transitions']].map(([k, l]) => h('button', { role: 'tab', 'aria-selected': String(tab === k), class: tab === k ? 'on' : '', onclick: () => { tab = k; drawMedia(); } }, l)));
    const pics = V.media.filter(m => m.kind === 'image' || m.kind === 'video'), snds = V.media.filter(m => m.kind === 'audio' || m.kind === 'song'); let body;
    if (tab === 'media') body = [h('div', { class: 'vd-add' }, btn('Import files', () => fileIn.click(), 'Pictures, videos or sounds from this device', 'primary'), btn('Record my world', recordWorld, 'Record your 2D or 3D world as a video clip'), btn('My whiteboard', addBoard, 'Your whiteboard as a picture')),
      pics.length ? h('div', { class: 'vd-bin' }, pics.map(item)) : h('p', { class: 'hint' }, 'Nothing here yet. Import pictures and videos, record your world, or send your storyboard here from Pre-Production.')];
    else if (tab === 'text') body = [h('div', { class: 'vd-list' }, TEXTS.map(([n, tip, p]) => h('button', { onclick: () => addText(p) }, h('b', null, n), h('span', null, tip))))];
    else if (tab === 'audio') body = [h('div', { class: 'vd-add' }, btn('Import sounds', () => fileIn.click(), 'Music or sound files from this device', 'primary'), btn('My song', addSong, 'Music from the Sound Studio'), btn('Record my voice', voice, 'Record a voice-over with the microphone, starting at the playhead')),
      snds.length ? h('div', { class: 'vd-bin' }, snds.map(item)) : h('p', { class: 'hint' }, 'Music goes on the Music track and your voice on the Voice track. Each track has its own volume, mute and solo.')];
    else body = [h('p', { class: 'hint' }, 'A transition is how the selected Main clip arrives from the one before it.'), h('div', { class: 'vd-list' }, TRANSITIONS.map(([k, l]) => h('button', { class: sel && (sel.trans || '') === k && sel.track === 'main' ? 'on' : '', onclick: () => setTrans(k) }, h('b', null, l))))];
    media.replaceChildren(tabs, ...body);
  }

  /* ---------- right panel: the selected clip ---------- */
  const secOpen = { motion: false, fx: true }; let ptab = 'clip';
  { let pts = null; const at = e => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) / r.width - .5, (e.clientY - r.top) / r.height - .5, e.pointerType === 'pen' ? e.pressure : null]; };
    cv.addEventListener('pointerdown', e => { if (!pathMode || !sel) return; e.preventDefault(); cv.setPointerCapture(e.pointerId); pts = [at(e)]; });
    /* direct handling: drag the selected clip on the monitor, pinch or scroll to size it */
    let mv = null; const fing = new Map(), liveSel = () => sel && !playing && !pathMode && !locked(sel) && sel.kind !== 'audio' && sel.kind !== 'song' && t >= sel.start - .001 && t <= sel.start + sel.dur + .001 ? sel : null;
    const outline = (c, tc) => { const [W, H] = FORMATS[V.fmt], sc = kv(c, 'scale', tc); G.save(); G.translate(W / 2 + kv(c, 'x', tc) * W, H / 2 + kv(c, 'y', tc) * H); G.rotate(kv(c, 'rot', tc) * Math.PI / 180); G.scale(sc, sc); G.strokeStyle = '#22e3f2'; G.lineWidth = Math.max(2, W / 400) / sc; G.setLineDash([W / 60 / sc, W / 90 / sc]); G.strokeRect(-W / 2, -H / 2, W, H); G.restore(); };
    const dist = () => { const [a, b] = [...fing.values()]; return Math.hypot(a[0] - b[0], a[1] - b[1]) || 1e-3; };
    cv.addEventListener('pointerdown', e => { if (pathMode) return; const c = liveSel(); if (!c) return; e.preventDefault(); cv.setPointerCapture(e.pointerId); const p = at(e), tc = clamp(t - c.start, 0, c.dur); fing.set(e.pointerId, p); if (fing.size === 1) mv = { c, tc, p, x: kv(c, 'x', tc), y: kv(c, 'y', tc), moved: false }; else if (mv && fing.size === 2) { mv.d0 = dist(); mv.s0 = kv(c, 'scale', tc); } });
    cv.addEventListener('pointermove', e => { if (!mv) { cv.style.cursor = liveSel() ? 'move' : ''; return; } if (!fing.has(e.pointerId)) return; const p = at(e); fing.set(e.pointerId, p); const c = mv.c;
      if (fing.size === 2 && mv.d0) setMotion(c, 'scale', +clamp(mv.s0 * dist() / mv.d0, .1, 4).toFixed(2), mv.tc);
      else { let nx = clamp(mv.x + p[0] - mv.p[0], -1, 1), ny = clamp(mv.y + p[1] - mv.p[1], -1, 1); if (Math.abs(nx) < .012) nx = 0; if (Math.abs(ny) < .012) ny = 0; if (Math.abs(p[0] - mv.p[0]) + Math.abs(p[1] - mv.p[1]) < .004 && !mv.moved) return; setMotion(c, 'x', +nx.toFixed(3), mv.tc); setMotion(c, 'y', +ny.toFixed(3), mv.tc); }
      mv.moved = true; render(); outline(c, mv.tc); });
    const mvEnd = e => { fing.delete(e.pointerId); if (!mv || fing.size) return; const m = mv; mv = null; if (m.moved) { commit(true); drawProps(); } };
    cv.addEventListener('pointerup', mvEnd); cv.addEventListener('pointercancel', mvEnd);
    cv.addEventListener('wheel', e => { const c = liveSel(); if (!c) return; e.preventDefault(); const tc = clamp(t - c.start, 0, c.dur); setMotion(c, 'scale', +clamp(kv(c, 'scale', tc) * (e.deltaY < 0 ? 1.05 : 1 / 1.05), .1, 4).toFixed(2), tc); render(); outline(c, tc); clearTimeout(cv._wz); cv._wz = setTimeout(() => { commit(true); drawProps(); }, 400); }, { passive: false });
    cv.addEventListener('pointermove', e => { if (!pts) return; pts.push(at(e)); const [W, H] = FORMATS[V.fmt]; render(); G.save(); G.strokeStyle = '#22e3f2'; G.lineWidth = Math.max(3, W / 300); G.lineJoin = G.lineCap = 'round'; G.beginPath(); pts.forEach((p, i) => G[i ? 'lineTo' : 'moveTo']((p[0] + .5) * W, (p[1] + .5) * H)); G.stroke(); G.restore(); });
    const end = () => { if (!pts) return; const c = sel, raw = pts; pts = null; pathMode = false; cv.classList.remove('path'); if (c && raw.length > 2) { const n = Math.min(24, raw.length), pick = i => raw[Math.round(i / (n - 1) * (raw.length - 1))]; c.kf = c.kf || {}; c.kf.x = []; c.kf.y = []; const pen = raw.some(p => p[2] != null && p[2] > 0); if (pen) c.kf.scale = []; for (let i = 0; i < n; i++) { const p = pick(i), tc = +(i / (n - 1) * c.dur).toFixed(2); c.kf.x.push([tc, +p[0].toFixed(3)]); c.kf.y.push([tc, +p[1].toFixed(3)]); if (pen) c.kf.scale.push([tc, +(.4 + (p[2] || 0) * 1.6).toFixed(2)]); } commit(); seek(c.start); play(); ctx.toast('The clip now follows your path.'); } else { drawProps(); render(); } };
    cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end); }
  /* ---------- keyframe graph: the selected clip's motion as curves with nodes ---------- */
  function drawKf() { kfBtn.classList.toggle('on', kfOpen); kfBtn.setAttribute('aria-pressed', String(kfOpen)); kfBox.hidden = !kfOpen; const deck = root.querySelector('.vd-deck'); if (deck) deck.classList.toggle('kf', kfOpen); if (!kfOpen) return;
    const c = sel; if (!c) { kfEd = null; kfFor = null; kfBox.replaceChildren(h('p', { class: 'hint' }, 'Select a clip on the timeline to animate it.')); return; }
    const vis = c.kind !== 'audio' && c.kind !== 'song', snd = c.kind === 'video' || c.kind === 'audio', FH = ['#12b886', '#fab005', '#4c6ef5', '#f06595', '#82c91e', '#15aabf'], lanes = [], at = {};      // at[key] says where a lane's nodes live
    if (vis) MOTION.forEach(([key, label, min, max, step, def]) => { lanes.push({ key, label, min, max, step, def, hue: KHUE[key] }); at[key] = { o: c, k: key, base: () => c.m && c.m[key] != null ? c.m[key] : def }; });
    if (snd) { lanes.push({ key: 'vol', label: 'Volume', min: 0, max: 1, step: .01, def: 1, hue: '#f76707' }); at.vol = { o: c, k: 'vol', base: () => c.vol ?? 1 }; }
    if (vis) slotsOf(c).forEach((sl, si) => { const d = ctx.plugins.video.find(x => x.id === sl.type); if (d) d.params.forEach(p => { if (p.type || typeof p.d !== 'number') return; const key = 'fx:' + sl.id + ':' + p.k; lanes.push({ key, label: d.name + ' · ' + p.l, min: p.min, max: p.max, step: p.step, def: p.d, hue: FH[si % FH.length] }); at[key] = { o: sl, k: p.k, base: () => sl.p && sl.p[p.k] != null ? sl.p[p.k] : p.d }; }); });
    const sig = c.id + '|' + lanes.map(l => l.key).join(',');
    if (!lanes.length) { kfEd = null; kfFor = null; kfBox.replaceChildren(h('p', { class: 'hint' }, 'This clip has nothing to animate.')); return; }
    if (kfFor !== sig) { const keep = kfEd && kfFor && kfFor.split('|')[0] === c.id ? kfEd.lane() : null; kfFor = sig; kfEd = nodeEditor({ lanes, get: k => at[k].o.kf && at[k].o.kf[at[k].k], set: (k, a) => { const o = at[k].o; o.kf = o.kf || {}; if (a) o.kf[at[k].k] = a; else delete o.kf[at[k].k]; }, base: k => at[k].base(),
      dur: () => c.dur, time: () => t - c.start, seek: x => seek(c.start + x), change: () => { render(); sync(); }, commit: () => { commit(true); drawProps(); }, tfmt: x => x.toFixed(1) + 's', hint: 'Double-click the graph to add a node. Drag nodes to shape how the clip changes over time.' }); kfBox.replaceChildren(kfEd.el); if (keep && at[keep]) kfEd.lane(keep); }
    kfEd.refresh(); }
  function drawProps() { drawKf();
    const c = sel; if (!c) return props.replaceChildren(h('h4', null, 'Inspector'), h('p', { class: 'hint' }, 'Select a clip on the timeline to change it. Drag a clip to move it, even to another track. Drag its ends to trim it.'));
    const vis = c.kind !== 'audio' && c.kind !== 'song', snd = c.kind === 'video' || c.kind === 'audio', tabsFor = [['clip', c.kind === 'text' ? 'Text' : 'Clip'], vis && ['motion', 'Motion'], snd && ['audio', 'Audio'], vis && ['fx', 'Effects' + (slotsOf(c).length ? ' ' + c.fx.length : '')]].filter(Boolean);
    if (!tabsFor.some(x => x[0] === ptab)) ptab = 'clip';
    const num = (label, key, min, max, step, unit) => h('label', { class: 'vd-row' }, h('span', null, label), h('input', { type: 'range', min, max, step, value: c[key] ?? 0, oninput: e => { c[key] = +e.target.value; e.target.nextSibling.textContent = c[key] + unit; if (key === 'dur') { layout(); drawTL(); } render(); }, onchange: () => commit(true) }), h('em', null, (c[key] ?? 0) + unit));
    const sw = (key, list) => h('div', { class: 'vd-sw', role: 'group' }, list.map(col => h('button', { class: 'bd-sw' + (c[key] === col ? ' on' : ''), style: 'background:' + col, 'aria-label': 'Colour ' + col, 'aria-pressed': String(c[key] === col), onclick: () => { c[key] = col; commit(); } })));
    const m = mediaOf(c), name = c.kind === 'text' ? 'Words' : (m ? m.name : 'Clip'); let body;
    if (ptab === 'clip') body = [
      c.kind === 'text' ? h('textarea', { rows: 3, 'aria-label': 'Words', value: c.text, oninput: e => { c.text = e.target.value; render(); }, onchange: () => commit(true) }) : null,
      c.kind === 'text' ? h('label', { class: 'vd-row' }, h('span', null, 'Colour'), sw('color', INK)) : null,
      c.kind === 'text' && c.bg ? h('label', { class: 'vd-row' }, h('span', null, 'Background'), sw('bg', INK.slice(1).concat('#000000'))) : null,
      c.kind === 'text' ? num('Size', 'size', 24, 160, 4, '') : null,
      c.kind === 'text' ? h('label', { class: 'vd-row' }, h('span', null, 'Place'), h('select', { onchange: e => { c.pos = e.target.value; commit(); } }, ['top', 'center', 'bottom'].map(p => h('option', { value: p, selected: p === c.pos }, p === 'center' ? 'Middle' : p[0].toUpperCase() + p.slice(1))))) : null,
      c.kind === 'text' ? h('label', { class: 'vd-row' }, h('span', null, 'Animate'), h('select', { 'aria-label': 'Text animation', onchange: e => { c.anim = e.target.value; commit(); seek(c.start); play(); } }, TEXT_ANIMS.map(([k2, l]) => h('option', { value: k2, selected: k2 === (c.anim || '') }, l)))) : null,
      num('Length', 'dur', .5, Math.min(60, maxDur(c)), .1, ' s'),
      snd ? h('label', { class: 'vd-row' }, h('span', null, 'Speed'), h('select', { 'aria-label': 'Playback speed', onchange: e => { const o = c.speed || 1, n = +e.target.value; c.speed = n; c.dur = clamp(c.dur * o / n, .3, maxDur(c)); commit(); } }, [[.25, 'Quarter speed'], [.5, 'Half speed'], [1, 'Normal'], [1.5, '1.5 times'], [2, 'Double'], [4, '4 times']].map(([v, l]) => h('option', { value: v, selected: v === (c.speed || 1) }, l)))) : null,
      num('Fade in', 'fadeIn', 0, 2, .1, ' s'), num('Fade out', 'fadeOut', 0, 2, .1, ' s'),
      vis && c.track === 'main' ? h('label', { class: 'vd-row' }, h('span', null, 'Transition'), h('select', { 'aria-label': 'Transition into this clip', title: 'How this clip arrives from the one before it', onchange: e => { c.trans = e.target.value; commit(); if (c.trans) { seek(Math.max(0, c.start - .5)); play(); } } }, TRANSITIONS.map(([k2, l]) => h('option', { value: k2, selected: k2 === (c.trans || '') }, l)))) : null];
    else if (ptab === 'motion') body = [h('p', { class: 'hint' }, 'Move the playhead, press a diamond to set a keyframe, change the value, and the clip animates between them.'),
      MOTION.map(([key, label, min, max, step]) => { const tc = clamp(t - c.start, 0, c.dur), has = c.kf && c.kf[key] && c.kf[key].length, on = !!kfAt(c, key, tc);
        return h('label', { class: 'vd-row vd-kf' }, h('span', null, label), h('input', { type: 'range', min, max, step, value: kv(c, key, tc), 'aria-label': label, oninput: e => { setMotion(c, key, +e.target.value, clamp(t - c.start, 0, c.dur)); render(); }, onchange: () => commit(true) }),
          h('button', { class: 'vd-key' + (on ? ' on' : has ? ' some' : ''), 'aria-pressed': String(on), title: on ? 'Remove the keyframe here' : 'Add a keyframe here', 'aria-label': label + ' keyframe', onclick: e => { e.preventDefault(); toggleKey(c, key, clamp(t - c.start, 0, c.dur)); commit(); } }, '◆')); }),
      h('div', { class: 'btns' }, h('button', { class: pathMode ? 'on' : '', 'aria-pressed': String(pathMode), title: 'Draw on the Program monitor with a finger, mouse or pencil. The clip follows your line.', onclick: () => { pathMode = !pathMode; cv.classList.toggle('path', pathMode); drawProps(); if (pathMode) ctx.toast('Draw a path on the Program monitor. The clip will follow it.'); } }, 'Draw a path'),
        btn('Zoom in here', () => zoomKeys(c, 2), 'Adds keyframes that zoom in over half a second from the playhead. Then drag the picture on the monitor to choose the spot.'),
        btn('Zoom back out', () => zoomKeys(c, 0), 'Adds keyframes that go back to the full picture over half a second from the playhead'),
        btn('Clear motion', () => { if (c.kf) MOTION.forEach(m => delete c.kf[m[0]]); c.m = {}; commit(); }, 'Remove all keyframes and put the clip back in the middle'))];
    else if (ptab === 'audio') body = [num('Volume', 'vol', 0, 1, .05, ''), num('Fade in', 'fadeIn', 0, 2, .1, ' s'), num('Fade out', 'fadeOut', 0, 2, .1, ' s'), h('p', { class: 'hint' }, 'The track this clip sits on also has its own volume, mute and solo, in the track header.')];
    else body = [rack(ctx, { title: 'Effects', slots: slotsOf(c), lib: ctx.plugins.video, changed: st => { render(); if (st) { commit(true); drawKf(); } }, empty: 'No effects yet. Add colour correction, blur, glow, green screen and more. They apply from top to bottom.' })];
    props.replaceChildren(...[h('h4', { title: name }, name), h('div', { class: 'vd-tabs', role: 'tablist', 'aria-label': 'Inspector' }, tabsFor.map(([k, l]) => h('button', { role: 'tab', 'aria-selected': String(ptab === k), class: ptab === k ? 'on' : '', onclick: () => { ptab = k; drawProps(); } }, l))), ...body.flat()].filter(Boolean));
  }

  /* ---------- timeline ---------- */
  const doUndo = () => undo.length && (redo.push(last), restore(undo.pop())), doRedo = () => redo.length && (undo.push(last), restore(redo.pop()));
  function setPps(v) { pps = clamp(v, 6, 400); drawTL(); tl.scrollLeft = Math.max(0, HW + t * pps - tl.clientWidth / 2); zoomIn.value = Math.log(pps); }
  const zoomIn = h('input', { type: 'range', class: 'vd-zoom', min: Math.log(6), max: Math.log(400), step: .01, value: Math.log(60), 'aria-label': 'Timeline zoom', oninput: e => setPps(Math.exp(+e.target.value)) });
  const toolBtns = { select: ib('select', 'Select: move and trim clips (V)', () => setTool('select')), razor: ib('razor', 'Razor: click a clip to cut it there (C)', () => setTool('razor')) };
  const snapBtn = ib('magnet', 'Snap: clips click into place next to each other', () => { snapOn = !snapOn; drawTools(); }, 'tgl'), micBtn = ib('mic', 'Record my voice from the playhead', () => voice());
  function setTool(k) { tool = k; drawTools(); }
  function addMarker() { V.markers.push({ id: uid(), t: +t.toFixed(2) }); commit(true); }
  rail.append(toolBtns.select, toolBtns.razor, h('hr'), ib('text', 'Add words on top at the playhead (T)', () => addText(TEXTS[1][2])), ib('marker', 'Add a marker at the playhead (M)', addMarker), snapBtn, h('hr'), micBtn);
  tools.append(ib('split', 'Split the clip under the playhead (S)', () => split()), ib('copy', 'Duplicate the selected clip', () => dup()), ib('trash', 'Delete the selected clip (Del)', () => del()), h('i', { class: 'vd-sep' }), ib('undo', 'Undo', doUndo), ib('redo', 'Redo', doRedo), h('i', { class: 'vd-sep' }), kfBtn, h('span', { class: 'st-spacer' }),
    ib('zoomout', 'Show more time', () => setPps(pps / 1.4)), zoomIn, ib('zoomin', 'Show less time, bigger clips', () => setPps(pps * 1.4)), btn('Fit', () => setPps((tl.clientWidth - HW - 60) / Math.max(4, total())), 'Fit the whole video in view'));
  function drawTools() { Object.entries(toolBtns).forEach(([k, b]) => { b.classList.toggle('on', tool === k); b.setAttribute('aria-pressed', String(tool === k)); }); snapBtn.classList.toggle('on', snapOn); snapBtn.setAttribute('aria-pressed', String(snapOn)); micBtn.classList.toggle('rec', !!recVoice); micBtn.title = recVoice ? 'Stop recording' : 'Record my voice from the playhead'; micBtn.setAttribute('aria-label', micBtn.title); lanes.classList.toggle('razor', tool === 'razor'); }
  async function voice() {
    if (recVoice) return recVoice.stop(); if (!navigator.mediaDevices || !window.MediaRecorder) return ctx.toast('This browser cannot record sound here. Record on your device and import the file.', { err: true });
    let stream; try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch (e) { return ctx.toast('The microphone is not available here. Allow the microphone, or record on your device and import the file.', { err: true }); }
    const rec = new MediaRecorder(stream), chunks = [], at = t, t0 = performance.now(); rec.ondataavailable = e => e.data.size && chunks.push(e.data);
    rec.onstop = () => { stream.getTracks().forEach(x => x.stop()); recVoice = null; pause(); const m = { id: uid(), name: 'Voice-over', kind: 'audio', dur: Math.max(.3, (performance.now() - t0) / 1000) }; attachBlob(m, new Blob(chunks, { type: rec.mimeType || 'audio/webm' })); V.media.push(m); const c = place(m, at); c.track = 'voice'; c.start = at; commit(); ctx.toast('Your voice is on the Voice track.'); };
    rec.start(250); recVoice = rec; drawTools(); if (V.clips.length && t < total() - .1) play(); ctx.toast('Recording your voice. Press the microphone again to stop. Headphones keep the video sound out of the recording.');
  }
  const STEPS = [.5, 1, 2, 5, 10, 15, 30, 60, 120, 300];
  function drawTL() {
    const len = Math.max(total() + 10, 30), w = HW + len * pps, step = STEPS.find(s => s * pps >= 76) || 600, minor = step / (step >= 5 ? 5 : step === 2 ? 4 : 2) * pps;
    const ruler = h('div', { class: 'vd-ruler', style: `width:${w}px;--minor:${minor}px;--hw:${HW}px` }, cornerTc, Array.from({ length: Math.floor(len / step) + 1 }, (_, i) => h('span', { style: `left:${HW + i * step * pps}px` }, tcode(i * step).slice(0, 5))),
      V.markers.map(mk => h('i', { class: 'vd-mk', style: `left:${HW + mk.t * pps}px`, title: 'Marker at ' + tcode(mk.t) + '. Click to go there. Double-click to remove it.', onpointerdown: e => e.stopPropagation(), onclick: () => { pause(); seek(mk.t); }, ondblclick: () => { V.markers = V.markers.filter(x => x !== mk); commit(true); } })));
    const scrub = e => { const r = lanes.getBoundingClientRect(); seek((e.clientX - r.left - HW) / pps); };
    ruler.addEventListener('pointerdown', e => { if (e.target.closest('.vd-corner')) return; ruler.setPointerCapture(e.pointerId); pause(); scrub(e); }); ruler.addEventListener('pointermove', e => { if (ruler.hasPointerCapture(e.pointerId)) scrub(e); });
    const tg = (k, key, kid, label) => { const on = !!tk(k)[key]; return h('button', { class: 'vd-tg' + (on ? ' on' : '') + ' t-' + key, 'aria-pressed': String(on), title: label, 'aria-label': label + ' on ' + k, onclick: () => { V.tk[k] = { ...tk(k), [key]: !on }; commit(true); } }, kid); };
    lanes.replaceChildren(ruler, ...TRACKS.map(([k, id, label]) => { const v = VIS.includes(k), list = byTrack(k);
      return h('div', { class: 'vd-lane vd-' + k + (tk(k).lock ? ' locked' : '') + (tk(k).hide || !audible(k) ? ' off' : ''), 'data-k': k, style: `width:${w}px` },
        h('div', { class: 'vd-tkh' }, h('em', null, id), h('span', { class: 'vd-tkn' }, label), h('span', { class: 'vd-tkb' }, v ? tg(k, 'hide', ic(tk(k).hide ? 'eyeoff' : 'eye'), tk(k).hide ? 'Show this track' : 'Hide this track') : tg(k, 'solo', 'S', 'Solo: hear only this track'), tg(k, 'mute', 'M', 'Mute this track'), tg(k, 'lock', ic(tk(k).lock ? 'lock' : 'unlock'), tk(k).lock ? 'Unlock this track' : 'Lock this track so it cannot change')),
          h('input', { type: 'range', class: 'vd-tkv', min: 0, max: 1, step: .05, value: tk(k).vol ?? 1, 'aria-label': label + ' track volume', title: 'Track volume', oninput: e => { V.tk[k] = { ...tk(k), vol: +e.target.value }; sync(); }, onchange: () => commit(true) })),
        list.map(c => clipEl(c)), !list.length && k === 'main' ? h('span', { class: 'vd-empty' }, 'Your clips go here. Import files, or add a title from the Text tab.') : null); }), headEl);
    lanes.style.width = w + 'px'; lanes.classList.toggle('razor', tool === 'razor'); head();
  }
  function clipEl(c) {
    const m = mediaOf(c), name = c.kind === 'text' ? (c.text || 'Words') : (m ? m.name : 'Clip'), wpx = Math.max(10, c.dur * pps), pic = c.kind === 'video' || c.kind === 'image', snd = c.kind === 'video' || c.kind === 'audio';
    let strip = null; if (pic && m && wpx > 40) { strip = h('div', { class: 'vd-strip' }); if (c.kind === 'image') { if (m.data) strip.style.backgroundImage = 'url("' + m.data + '")'; } else { const n = Math.min(30, Math.ceil(wpx / TW)); for (let i = 0; i < n; i++) { const tm = Math.round(((c.in || 0) + i * TW / pps * (c.speed || 1)) * 2) / 2, key = thumb(m, tm); strip.append(h('img', { alt: '', draggable: 'false', 'data-th': key, src: thumbs.get(key) || 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==' })); } } }
    let wv = null; if (snd && m && wpx > 16) { wv = h('canvas', { class: 'vd-wave', width: Math.min(2400, Math.round(wpx)), height: c.kind === 'video' ? 16 : 34 }); wave(wv, m, c); }
    const el = h('div', { class: 'vd-clip k-' + c.kind + (c === sel ? ' on' : ''), tabindex: '0', role: 'button', 'aria-label': name + ', ' + c.dur.toFixed(1) + ' seconds', style: `left:${HW + c.start * pps}px;width:${wpx}px` }, strip, h('span', { class: 'vd-nm' }, (c.trans ? '⧓ ' : '') + name + ((c.speed || 1) !== 1 ? ' · ' + c.speed + '×' : '') + (c.fx && c.fx.length ? ' · fx' : '')), wv,
      c.fadeIn > 0 ? h('i', { class: 'vd-fi', style: `width:${c.fadeIn * pps}px` }) : null, c.fadeOut > 0 ? h('i', { class: 'vd-fo', style: `width:${c.fadeOut * pps}px` }) : null, h('i', { class: 'vd-h l' }), h('i', { class: 'vd-h r' }));
    el.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); sel = c; drawAll(); } });
    el.addEventListener('pointerdown', e => {
      e.stopPropagation(); if (tk(c.track).lock) return;
      if (tool === 'razor') { const r = lanes.getBoundingClientRect(), at = (e.clientX - r.left - HW) / pps; if (at > c.start + .15 && at < c.start + c.dur - .15) { seek(at); sel = splitAt(c, at); commit(); } return; }
      const mode = e.target.classList.contains('l') ? 'l' : e.target.classList.contains('r') ? 'r' : 'm', x0 = e.clientX, o = { start: c.start, dur: c.dur, in: c.in || 0 }, sp = c.speed || 1, v0 = VIS.includes(c.track); let moved = false;
      if (sel !== c) { sel = c; drawProps(); lanes.querySelectorAll('.vd-clip.on').forEach(x => x.classList.remove('on')); el.classList.add('on'); }
      const move = ev => { const d = (ev.clientX - x0) / pps; if (Math.abs(ev.clientX - x0) > 3) moved = true; if (!moved) return; dragging = true;
        if (mode === 'm') { const ln = [...lanes.querySelectorAll('.vd-lane')].find(L => { const r = L.getBoundingClientRect(); return ev.clientY >= r.top && ev.clientY < r.bottom; }), k2 = ln && ln.dataset.k;
          if (k2 && k2 !== c.track && !tk(k2).lock && VIS.includes(k2) === v0) { c.track = k2; ln.append(el); }
          c.start = c.track === 'main' ? o.start + d : Math.max(0, snap(o.start + d, c)); }
        else if (mode === 'r') { c.dur = clamp(snap(o.start + o.dur + d, c) - o.start, .3, maxDur(c)); }
        else { const lim = snd ? -o.in / sp : -1e9, dd = clamp(c.track === 'main' ? d : snap(o.start + d, c) - o.start, Math.max(lim, c.track === 'main' ? -1e9 : -o.start), o.dur - .3); c.dur = o.dur - dd; if (snd) c.in = o.in + dd * sp; if (c.track !== 'main') c.start = o.start + dd; }
        el.style.left = HW + c.start * pps + 'px'; el.style.width = Math.max(10, c.dur * pps) + 'px'; render(); };
      const up = () => { removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); dragging = false; if (moved) commit(); };
      addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', up);
    });
    return el;
  }
  tl.addEventListener('pointerdown', e => { if (e.target === tl || e.target === lanes || e.target.classList.contains('vd-lane')) { if (sel) { sel = null; drawProps(); lanes.querySelectorAll('.vd-clip.on').forEach(x => x.classList.remove('on')); } const r = lanes.getBoundingClientRect(), at = (e.clientX - r.left - HW) / pps; if (at >= 0 && e.target.classList.contains('vd-lane')) { pause(); seek(at); } } });
  tl.addEventListener('wheel', e => { if (e.ctrlKey || e.metaKey) { e.preventDefault(); setPps(pps * (e.deltaY < 0 ? 1.15 : 1 / 1.15)); } }, { passive: false });
  function drawAll() { if (!open) return; bar(); drawMedia(); drawProps(); drawTools(); drawTL(); sync(); render(); meter(); }
  window.addEventListener('keydown', e => {
    if (!open || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return; const k = e.key.toLowerCase(), mod = e.ctrlKey || e.metaKey, onBtn = e.target.tagName === 'BUTTON';
    if (e.target.closest && (e.target.closest('[role=slider],[role=application]') || (e.target.closest('.vd-clip') && (k === 'enter' || k === ' ')))) return;   // knobs, the keyframe graph and clips handle their own keys
    if ((mod || e.altKey) && !(mod && !e.altKey && ['z', 'd', 'b'].includes(k))) return;                                                                      // leave the browser's own shortcuts alone
    e.stopImmediatePropagation();
    if (k === ' ' && !onBtn) { e.preventDefault(); playing ? pause() : play(); } else if ((k === 's' && !mod) || (mod && k === 'b')) { e.preventDefault(); split(); } else if ((k === 'delete' || k === 'backspace') && !onBtn) { e.preventDefault(); del(); }
    else if (mod && k === 'z') { e.preventDefault(); e.shiftKey ? doRedo() : doUndo(); } else if (mod && k === 'd') { e.preventDefault(); dup(); }
    else if (k === 'arrowleft') { e.preventDefault(); pause(); seek(t - (e.shiftKey ? 1 : 1 / FPS)); } else if (k === 'arrowright') { e.preventDefault(); pause(); seek(t + (e.shiftKey ? 1 : 1 / FPS)); } else if (k === 'arrowup') { e.preventDefault(); jump(-1); } else if (k === 'arrowdown') { e.preventDefault(); jump(1); }
    else if (k === 'home') seek(0); else if (k === 'end') seek(total()); else if (k === 'v' && !mod) setTool('select'); else if (k === 'c' && !mod) setTool('razor'); else if (k === 'm') addMarker(); else if (k === 't') addText(TEXTS[1][2]);
    else if (k === 'l') play(); else if (k === 'k') pause(); else if (k === 'j') { pause(); seek(t - 1); } else if (k === 'i' && src && src.el) { src.in = clamp(src.el.currentTime, 0, src.out - .3); drawSrc(); } else if (k === 'o' && src && src.el) { src.out = clamp(src.el.currentTime, src.in + .3, src.m.dur); drawSrc(); }
    else if (k === '=' || k === '+') setPps(pps * 1.4); else if (k === '-') setPps(pps / 1.4);
  }, true);
  ctx.openVideo = () => { if (ctx.playing && !recording) ctx.stopPlay(); if (ctx.project.video !== V || !last) load(); open = true; root.hidden = false; drawAll(); };
  ctx.closeVideo = () => { if (exporting) { exporting.cancel = true; if (exporting.rec.state !== 'inactive') exporting.rec.stop(); } if (recVoice) recVoice.stop(); if (src && src.el) src.el.pause(); pause(); open = false; root.hidden = true; };
  ctx.video = { get state() { return V; }, get t() { return t; }, get tool() { return tool; }, seek, play, pause, addTitle, addText, split, total, pickType, setTool, openSrc, useSrc, get src() { return src; }, zoom: setPps };
}
