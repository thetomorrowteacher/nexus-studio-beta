// Nexus Media Production Studio — Video Studio. Media, text, audio and transitions on the left; a Source monitor and a Program
// monitor in the middle; the inspector on the right; a five-track timeline below with thumbnails, waveforms and track controls.
// The Main track is magnetic: clips close up and never leave gaps. Overlays and titles sit above it, music and voice below.
import { h } from './ui.js';
import { nodeEditor, nodeVal } from './nodes.js';
import { drawFx, rack, slotOf, TRANSITIONS, TEXT_ANIMS } from './fx.js';
import { toolTail } from './commands.js';
import { transport } from './transport.js';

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
  let skimHome = null, skimLine = null;
  let V = { fmt: '16:9', clips: [], media: [] }, R = new Map(), open = false, t = 0, playing = false, sel = null, pps = 60, snapOn = true, undo = [], redo = [], last = '', raf = 0, lastNow = 0, actx = null, master = null, dest = null, exporting = null, recording = null, tool = 'select', loop = false, src = null, dragging = false, recVoice = null, an = null, lv = [0, 0];
  const root = h('div', { id: 'video', class: 'studio', hidden: true, role: 'dialog', 'aria-label': 'Video Studio' }); document.body.append(root);
  const cv = h('canvas', { class: 'vd-canvas', 'aria-label': 'Video preview' }), G = cv.getContext('2d'), layer = document.createElement('canvas'), layer2 = document.createElement('canvas'), layer3 = document.createElement('canvas'); let g = G, matting = false, pathMode = false;
  const fileIn = h('input', { type: 'file', accept: 'image/*,video/*,audio/*', multiple: true, hidden: true, onchange: e => { addFiles([...e.target.files]); e.target.value = ''; } });

  /* ---------- state ---------- */
  const snapS = () => JSON.stringify({ fmt: V.fmt, clips: V.clips, media: V.media, tk: V.tk, markers: V.markers, vo: V.vo, gradeRef: V.gradeRef });   /* vo (voiceover cues) and gradeRef (colour reference) are optional */
  const store = () => { ctx.project.video = V; bus.emit('changed'); };
  // light = a field edit: redraw the timeline only, so the button the user is about to click is not replaced under the pointer
  const hist = () => { ctx.history && ctx.history.changed('video'); };
  const commit = light => { undo.push(last); if (undo.length > 50) undo.shift(); redo = []; layout(); last = snapS(); store(); hist(); if (light === true && open) { drawTools(); drawTL(); sync(); render(); } else drawAll(); };
  const restore = s => { const d = JSON.parse(s); V.fmt = d.fmt; V.clips = d.clips; V.media = d.media; V.tk = d.tk || {}; V.markers = d.markers || []; if (d.vo) V.vo = d.vo; else delete V.vo; if (d.gradeRef) V.gradeRef = d.gradeRef; else delete V.gradeRef; last = s; if (!V.clips.includes(sel)) sel = V.clips.find(c => sel && c.id === sel.id) || null; store(); hist(); drawAll(); };
  function load() { const v = ctx.project.video; V = v && Array.isArray(v.clips) ? v : { fmt: '16:9', clips: [], media: [] }; ctx.project.video = V; V.tk = V.tk || {}; V.markers = V.markers || []; if (!Array.isArray(V.media)) V.media = [];   /* a shared video with no files yet arrives without a media list */ sel = null; t = 0; undo = []; redo = []; closeSrc(true); layout(); last = snapS(); V.media.forEach(ready); hist(); }
  bus.on('project-loaded', () => { if (ctx.project.video !== V) { pause(); load(); if (open) drawAll(); } });
  bus.on('vars', k => { if (k === 'fonts' && open && !playing) drawAll(); });
  bus.on('shared-part', p => { if (p !== 'video') return; const keepT = t, sid = sel && sel.id; if (playing) pause(); load(); t = keepT; sel = sid ? V.clips.find(c => c.id === sid) || null : null; if (open) drawAll(); });   // keep the playhead and selection
  const byTrack = k => V.clips.filter(c => c.track === k).sort((a, b) => a.start - b.start);
  function layout() { if (V.mag === false) return;   /* magnetic timeline off: clips on the main track stay where they are put */ let at = 0; byTrack('main').forEach(c => { c.start = at; at += c.dur; }); }      // the magnetic main track: no gaps
  const total = () => V.clips.reduce((m, c) => Math.max(m, c.start + c.dur), 0);
  const mediaOf = c => c.media && V.media.find(m => m.id === c.media);
  const tk = k => (V.tk && V.tk[k]) || {}, audible = k => !tk(k).mute && (!TRACKS.some(x => tk(x[0]).solo) || !!tk(k).solo);

  /* ---------- media ---------- */
  function ready(m) {                                                 // make the element a saved media item plays through
    if (R.has(m.id)) return R.get(m.id);
    if (m.kind === 'image' && m.data) { const el = new Image(); el.onload = () => open && render(); el.src = m.data; R.set(m.id, { el }); }
    else if (m.kind === 'video' || m.kind === 'audio') { R.set(m.id, { el: null, pending: true }); getFile(m.id).then(b => { if (b && !hasFile(m)) { attach(m, URL.createObjectURL(b)); if (open) drawAll(); } else if (!b && m.asset && ctx.video && ctx.video.fetchAsset) { ctx.video.fetchAsset(m).then(bl => { if (bl && !hasFile(m)) { attachBlob(m, bl); if (open) drawAll(); } else if (!bl) { const r = R.get(m.id); if (r && !r.el) r.missing = true; if (open) drawMedia(); } }); }   /* shared through the session: fetch the preview copy */
      else if (!b) { const r = R.get(m.id); if (r && !r.el) r.missing = true; if (open) drawMedia(); } }); }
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
  function addTitle(over) { const c = { id: uid(), track: over ? 'over' : 'main', kind: 'text', start: over ? t : 0, dur: 3, text: over ? 'Your words here' : 'My Title', color: (ctx.vars && ctx.vars.get('capColor')) || '#ffffff', bg: over ? null : '#2a2024', size: over ? 56 : 96, pos: over ? 'bottom' : 'center', fadeIn: .3, fadeOut: .3 }; if (!over) c.start = total() + 1; V.clips.push(c); sel = c; commit(); }
  async function addSong() { const a = ctx.songAudio && await ctx.songAudio(); if (!a) return ctx.toast('Make a song in the Sound Studio first.'); V.media = V.media.filter(m => m.kind !== 'song' || V.clips.some(c => c.media === m.id)); const m = { id: uid(), name: 'My song', kind: 'song', dur: a.seconds }; attach(m, URL.createObjectURL(a.blob)); V.media.push(m); place(m); commit(); ctx.toast('Your song is on the Music track.'); }
  ctx.videoAddSong = addSong;
  ctx.videoAdd = ({ kind, data, blob, name, dur }) => { const m = { id: uid(), name: name || 'Clip', kind, dur: dur || 4 }; if (kind === 'image') { m.data = data; ready(m); } else attachBlob(m, blob); V.media.push(m); place(m); commit(); ctx.toast(m.name + ' is on the timeline.'); };
  // Sound + Video + Design together: every Design page becomes a picture clip cut on the song's bars, with the song
  // under it (looped or trimmed to end on a whole bar), a transition on every cut and a slow push-in on each page.
  // Without a song (or a tempo) each page holds for 3 seconds and no music is added.
  const designState = () => { if (!ctx.design) return null; if (!ctx.design.state) { try { ctx.design.pageCanvas(0); } catch (e) { /* Design not set up yet */ } } return ctx.design.state || null; };   // Design builds its pages on first use
  async function beatMontage(o = {}) {
    const ds = designState(), pages = ds && Array.isArray(ds.pages) ? ds.pages.map((p, i) => i).filter(i => !ds.pages[i].master && !ds.pages[i].skip) : [];
    if (!pages.length) { ctx.toast('Make some pages in Design first.'); return null; }
    const bars = [1, 2, 4].includes(+o.bars) ? +o.bars : 2, fx = TRANSITIONS.some(([k]) => k === o.fx) ? o.fx : 'dissolve';
    const a = o.music === false || !ctx.songAudio ? null : await ctx.songAudio().catch(() => null), bpm = a ? songBpm() : 0, hold = bpm ? 240 / bpm * bars : 3;
    const start = Math.max(0, ...V.clips.filter(c => c.track === 'main').map(c => c.start + c.dur)); const made = [];
    for (let k = 0; k < pages.length; k++) { const i = pages[k]; let data;
      try { data = ctx.design.pageCanvas(i).toDataURL('image/jpeg', .9); } catch (e) { continue; }
      const m = { id: uid(), name: 'Design page ' + (i + 1), kind: 'image', data, dur: hold }; ready(m); V.media.push(m);
      const c = place(m, +(start + made.length * hold).toFixed(3)); c.dur = +hold.toFixed(3); if (made.length || start > 0) { c.trans = fx; c.transDur = Math.min(.6, hold / 3); }
      if (o.push !== false) { c.kf = { scale: [[0, 1], [+c.dur.toFixed(2), 1.08]] }; }
      made.push(c); }
    if (!made.length) { ctx.toast('Could not draw the Design pages.'); return null; }
    let song = null; V.beat = !!bpm || V.beat;
    if (a) { V.media = V.media.filter(m => m.kind !== 'song' || V.clips.some(c => c.media === m.id)); const m = { id: uid(), name: 'My song', kind: 'song', dur: a.seconds }; attach(m, URL.createObjectURL(a.blob)); V.media.push(m); song = place(m, start); }
    sel = made[0]; if (!(song && fitMusic(song))) commit();   // fitMusic saves the step itself, so the whole montage is one undo
    ctx.toast(made.length + (made.length === 1 ? ' page' : ' pages') + ' on the timeline' + (bpm ? ', ' + bars + (bars === 1 ? ' bar' : ' bars') + ' each at ' + Math.round(bpm) + ' BPM, with your song under them.' : a ? ', 3 seconds each. Your song has no tempo, so the cuts are not on the beat.' : ', 3 seconds each. Make a song in Sound to cut them on the beat.'), { ms: 7000 });
    return { clips: made.length, hold, bpm, song: !!song };
  }
  function montageDlg() {
    const ds = designState(), n = ds && ds.pages ? ds.pages.filter(p => !p.master).length : 0, bpm = songBpm();
    let bars = 2, fx = 'dissolve';
    const pick = (label, opts, cur, set) => h('label', { class: 'vd-row' }, h('span', null, label), h('select', { 'aria-label': label, onchange: e => set(e.target.value) }, opts.map(([k, l]) => h('option', { value: k, selected: k === cur }, l))));
    ctx.modal(h('div', { class: 'vd-montage' }, h('h3', null, 'Music video from Design'),
      h('p', { class: 'hint' }, n ? `Your ${n} Design ${n === 1 ? 'page goes' : 'pages go'} on the Main track, cut ${bpm ? 'on the bars of your song (' + Math.round(bpm) + ' BPM)' : 'every 3 seconds (make a song in Sound to cut on the beat)'}.` : 'Make some pages in Design first.'),
      bpm ? pick('Each page lasts', [['1', '1 bar'], ['2', '2 bars'], ['4', '4 bars']], '2', v => { bars = +v; }) : null,
      pick('Cut', TRANSITIONS.map(([k, l]) => [k, l]), fx, v => { fx = v; }),
      h('div', { class: 'btns mp-foot' }, h('button', { onclick: ctx.closeModal }, 'Cancel'), h('button', { class: 'primary', disabled: !n, onclick: async () => { ctx.closeModal(); await beatMontage({ bars, fx }); } }, 'Make it'))), { label: 'Music video from Design' });
  }
  ctx.videoMontage = beatMontage; ctx.videoMontageDlg = montageDlg;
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
    const fs = (c.size || 64) * (W / 1280) * (W < H ? 1.5 : 1); g.font = `800 ${fs}px ${(ctx.vars && ctx.vars.fontCss(c.font || 'head')) || 'Geist, sans-serif'}`; g.textAlign = 'center'; g.textBaseline = 'middle';   /* the project's heading font, when one is set */
    const lines = []; String(c.text || '').split('\n').forEach(par => { let line = ''; par.split(' ').forEach(w => { const x = line ? line + ' ' + w : w; if (g.measureText(x).width > W * .86 && line) { lines.push(line); line = w; } else line = x; }); lines.push(line); });
    const lh = fs * 1.15, y0 = c.pos === 'top' ? H * .14 : c.pos === 'bottom' ? H * .86 - (lines.length - 1) * lh : H / 2 - (lines.length - 1) * lh / 2;
    lines.forEach((l, i) => { if (!c.bg) { g.lineWidth = fs * .16; g.strokeStyle = c.line || 'rgba(0,0,0,.55)'; g.lineJoin = 'round'; g.strokeText(l, W / 2, y0 + i * lh); } g.fillStyle = c.color || '#fff'; g.fillText(l, W / 2, y0 + i * lh); });
    if (Array.isArray(c.words) && c.words.length && c._now != null) { // word-by-word highlight: the word being said is drawn again in the highlight colour
      let k = 0; const now = c._now; lines.forEach((l, i) => { const lw = g.measureText(l).width; let x = W / 2 - lw / 2; g.textAlign = 'left'; l.split(' ').forEach(w => { const ww = g.measureText(w).width, wd = c.words[k++]; if (wd && now >= wd.t && now < wd.t + wd.d) { g.fillStyle = c.hi || '#40e0ff'; g.fillText(w, x, y0 + i * lh); } x += ww + g.measureText(' ').width; }); g.textAlign = 'center'; }); }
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
    if (c.kind === 'scene') return paintScene(c, W, H, tc);
    if (c.gen) { if (ctx.video.gen) { g.save(); try { ctx.video.gen(g, c, W, H, tc, t); } catch (e) { /* a broken generator draws nothing */ } g.restore(); } return; }   /* particles, puppets, smart templates: drawn by motion.js, saved as a text clip so older copies still open the file */
    if (c.kind === 'text' && c.ta && ctx.textAnim) { ctx.textAnim.draw(g, c, W, H, tc); return; }
    if (c.kind === 'text') { if (c.bg) { g.fillStyle = c.bg; g.fillRect(0, 0, W, H); } const p = clamp(tc / .6, 0, 1), e = 1 - Math.pow(1 - p, 3), an = c.anim || ''; g.save(); let cc = c;
      if (an === 'rise') { g.globalAlpha *= e; g.translate(0, (1 - e) * H * .08); } else if (an === 'drop') { g.globalAlpha *= e; g.translate(0, -(1 - e) * H * .12); }
      else if (an === 'pop') { const sc = p < 1 ? .4 + e * .6 + Math.sin(p * Math.PI) * .12 : 1; g.translate(W / 2, H / 2); g.scale(sc, sc); g.translate(-W / 2, -H / 2); }
      else if (an === 'slide') g.translate(-(1 - e) * W, 0); else if (an === 'wave') g.translate(0, Math.sin(tc * 5) * H * .012);
      else if (an === 'type') { const full = String(c.text || ''); cc = { ...c, text: full.slice(0, Math.ceil(full.length * clamp(tc / Math.min(c.dur * .6, Math.max(.4, full.length * .05)), 0, 1))) }; }
      if (c.words) cc = { ...cc, _now: c.start + tc }; words(cc, W, H); g.restore(); return; }
    const r = R.get(c.media), el = r && r.el;
    if (c.kind === 'image' && el && el.complete && el.naturalWidth) fit(el, el.naturalWidth, el.naturalHeight, W, H, k === 'main'); else if (c.kind === 'video' && el && el.readyState >= 2) fit(el, el.videoWidth, el.videoHeight, W, H, true); else { g.fillStyle = '#2a2024'; g.fillRect(0, 0, W, H); g.fillStyle = '#fff'; g.font = `600 ${W / 36}px Geist, sans-serif`; g.textAlign = 'center'; g.fillText(el ? 'Loading…' : 'This clip needs its file again. Import "' + ((mediaOf(c) || {}).name || 'file') + '".', W / 2, H / 2); }
  }
  // Draw one clip, with its effects, into a layer; then place the layer on the frame with its motion.
  function clipLayer(L, c, k, W, H, tc) { const out = drawFx(L, slotsOf(c), ctx.plugins.video, gg => { const o = g; g = gg; try { paintClip(c, k, W, H, tc); } finally { g = o; } }, W, H, t, tc, c.dur); if (!ctx.video.post || !(c.grade || c.mock)) return out; try { return ctx.video.post(out, c, k, W, H, tc, t) || out; } catch (e) { return out; } }
  // behaviours and expressions (motion.js) change a value only as it is drawn; the saved base and keyframes stay as the student set them
  const mvv = (c, key, tc) => { const v = kv(c, key, tc); if (!ctx.video.mod) return v; try { const r = ctx.video.mod(c, key, v, tc, t); return Number.isFinite(r) ? r : v; } catch (e) { return v; } };
  // Masks and track mattes (O-Craft 3): c.mask = { shape: 'rect'|'ellipse', x, y, w, h (fractions), feather, invert } cuts the clip
  // to a shape; c.matte = { mode: 'alpha'|'alpha-inv'|'luma'|'luma-inv' } uses the clip on the track above, at the same moment, as
  // the matte: that clip is then hidden and only shapes the one below. Both change the picture only as it is drawn.
  const ABOVE = { main: 'over', over: 'over2' }, mk = document.createElement('canvas');
  const matteSrc = c => { const k = ABOVE[c.track]; return k && !tk(k).hide && byTrack(k).find(x => t >= x.start && t < x.start + x.dur && !x.matte); };
  function maskLayer(L, c, W, H, tc) { const m = c.mask, mt = c.matte; if (!(m && m.shape) && !(mt && mt.mode)) return L; if (mk.width !== W || mk.height !== H) { mk.width = W; mk.height = H; }
    const o = mk.getContext('2d'); o.setTransform(1, 0, 0, 1, 0, 0); o.globalCompositeOperation = 'source-over'; o.globalAlpha = 1; o.filter = 'none'; o.clearRect(0, 0, W, H); o.drawImage(L, 0, 0);
    if (m && m.shape) { const sh = document.createElement('canvas'); sh.width = W; sh.height = H; const q = sh.getContext('2d'), x = (m.x ?? .2) * W, y = (m.y ?? .2) * H, w = (m.w ?? .6) * W, hh = (m.h ?? .6) * H;
      if (m.feather) q.filter = 'blur(' + Math.round(m.feather * Math.min(W, H) / 100) + 'px)'; q.fillStyle = '#fff'; q.beginPath(); if (m.shape === 'ellipse') q.ellipse(x + w / 2, y + hh / 2, w / 2, hh / 2, 0, 0, 7); else q.rect(x, y, w, hh); q.fill();
      o.globalCompositeOperation = m.invert ? 'destination-out' : 'destination-in'; o.drawImage(sh, 0, 0); o.globalCompositeOperation = 'source-over'; }
    const src = mt && mt.mode && !matting ? matteSrc(c) : null;
    if (src) { matting = true; let ML; try { ML = clipLayer(layer3, src, src.track, W, H, t - src.start); } finally { matting = false; }
      const sh = document.createElement('canvas'); sh.width = W; sh.height = H; const q = sh.getContext('2d'); q.save(); const sc = mvv(src, 'scale', t - src.start); q.translate(W / 2 + mvv(src, 'x', t - src.start) * W, H / 2 + mvv(src, 'y', t - src.start) * H); q.rotate(mvv(src, 'rot', t - src.start) * Math.PI / 180); q.scale(sc, sc); q.drawImage(ML, -W / 2, -H / 2); q.restore();
      if (mt.mode.startsWith('luma')) { const im = q.getImageData(0, 0, W, H), d = im.data; for (let i = 0; i < d.length; i += 4) { d[i + 3] = Math.round((d[i] * .299 + d[i + 1] * .587 + d[i + 2] * .114) * d[i + 3] / 255); } q.putImageData(im, 0, 0); }
      o.globalCompositeOperation = mt.mode.endsWith('-inv') ? 'destination-out' : 'destination-in'; o.drawImage(sh, 0, 0); o.globalCompositeOperation = 'source-over'; }
    return mk; }
  const isMatte = x => { const k = Object.keys(ABOVE).find(kk => ABOVE[kk] === x.track); return !!k && byTrack(k).some(c => c.matte && c.matte.mode && t >= c.start && t < c.start + c.dur && t >= x.start && t < x.start + x.dur); };
  // Follow (layer parenting, O-Craft 8): c.par = another picture clip's id. The clip moves, turns and grows with that clip,
  // on top of its own motion, like a sticker riding on a moving card. Chains are followed up to four deep; loops are ignored.
  // Scenes (precompose): c.kind 'scene' holds c.kids, clips with start times inside the scene, drawn as one picture.
  function follow(T, c, W, H, at, scope, depth = 0) { const p = c.par && depth < 4 && scope.find(x => x.id === c.par && x !== c); if (!p) return; follow(T, p, W, H, at, scope, depth + 1);
    const ptc = clamp(at - p.start, 0, p.dur), sc = mvv(p, 'scale', ptc); T.translate(W / 2 + mvv(p, 'x', ptc) * W, H / 2 + mvv(p, 'y', ptc) * H); T.rotate(mvv(p, 'rot', ptc) * Math.PI / 180); T.scale(sc, sc); T.translate(-W / 2, -H / 2); }
  function stamp(L, c, W, H, tc, alpha, T = G, scope = V.clips, at = t) { if (!matting) L = maskLayer(L, c, W, H, tc); T.save(); T.globalAlpha = clamp(alpha * mvv(c, 'op', tc), 0, 1); if (c.par) follow(T, c, W, H, at, scope); const sc = mvv(c, 'scale', tc), rot = mvv(c, 'rot', tc); T.translate(W / 2 + mvv(c, 'x', tc) * W, H / 2 + mvv(c, 'y', tc) * H); T.rotate(rot * Math.PI / 180); T.scale(sc, sc); T.drawImage(L, -W / 2, -H / 2); T.restore(); }
  const sceneBufs = [];
  function paintScene(c, W, H, tc, depth = 0) { if (depth > 3 || !Array.isArray(c.kids)) return; const T = g, buf = sceneBufs[depth] = sceneBufs[depth] || document.createElement('canvas');
    ['main', 'over', 'over2'].forEach(k => c.kids.filter(x => x.track === k).sort((a, b) => a.start - b.start).forEach(kid => { if (tc < kid.start || tc >= kid.start + kid.dur) return; const ktc = tc - kid.start;
      const L = kid.kind === 'scene' ? drawFx(buf, slotsOf(kid), ctx.plugins.video, gg => { const o = g; g = gg; try { paintScene(kid, W, H, ktc, depth + 1); } finally { g = o; } }, W, H, t, ktc, kid.dur) : clipLayer(buf, kid, k, W, H, ktc);
      const m = matting; try { matting = true; const LL = kid.mask && kid.mask.shape ? maskLayer(L, { ...kid, matte: null }, W, H, ktc) : L; stamp(LL, kid, W, H, ktc, fade(kid, tc), T, c.kids, tc); } finally { matting = m; } })); }
  function render() {
    const [W, H] = FORMATS[V.fmt]; if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    G.globalAlpha = 1; G.fillStyle = '#000'; G.fillRect(0, 0, W, H);
    ['main', 'over', 'over2'].forEach(k => !tk(k).hide && byTrack(k).forEach(c => {
      if (t < c.start || t >= c.start + c.dur || isMatte(c)) return; const tc = t - c.start, td = Math.min(c.transDur || .6, c.dur / 2), tr = k === 'main' && c.trans && tc < td ? c.trans : '';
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
  function graph() { if (!actx) { actx = new (window.AudioContext || window.webkitAudioContext)(); master = actx.createGain(); master.connect(actx.destination); dest = actx.createMediaStreamDestination(); master.connect(dest); try { const sp = actx.createChannelSplitter(2); master.connect(sp); an = [0, 1].map(i => { const a = actx.createAnalyser(); a.fftSize = 1024; sp.connect(a, i); return a; }); } catch (e) { an = null; } } if (actx.state === 'suspended') actx.resume(); R.forEach(r => { if (r.el && r.el.play && !r.node) { try { r.node = actx.createMediaElementSource(r.el); r.gain = actx.createGain(); r.fx = fxChain(); r.node.connect(r.fx.in); r.fx.out.connect(r.gain).connect(master); } catch (e) { r.node = true; } } }); }
  /* O7 D: sound finishing. "Clear voice" on a clip: a rumble cut (high-pass 90 Hz), a presence lift (+4 dB at 3 kHz) and a level
     evener (compressor). Off, the same nodes are flat, so switching never clicks. "Duck music": while a voice clip or a clip with
     a transcript is playing, the Music track drops to the chosen level and comes back after. Both run in the export too. */
  function fxChain() { const hp = actx.createBiquadFilter(), pr = actx.createBiquadFilter(), cp = actx.createDynamicsCompressor(); hp.type = 'highpass'; pr.type = 'peaking'; pr.frequency.value = 3000; pr.Q.value = .9; hp.connect(pr).connect(cp); const f = { in: hp, out: cp, hp, pr, cp, on: null }; setEnh(f, false); return f; }
  function setEnh(f, on) { if (!f || f.on === on) return; f.on = on; f.hp.frequency.value = on ? 90 : 10; f.pr.gain.value = on ? 4 : 0; f.cp.threshold.value = on ? -26 : 0; f.cp.ratio.value = on ? 3.5 : 1; f.cp.knee.value = on ? 8 : 0; f.cp.attack.value = .006; f.cp.release.value = .2; }
  const speaking = c => c.track === 'voice' || !!(c.tr && c.tr.words && c.tr.words.length) || !!c.dlg;
  function sync() {
    const active = new Map(); V.clips.forEach(c => { if ((c.kind === 'video' || c.kind === 'audio') && t >= c.start && t < c.start + c.dur) { const r = R.get(c.media); if (r && r.el && !active.has(r)) active.set(r, c); } });
    const talk = !!(V.duck && V.duck.on) && [...active.values()].some(c => c.track !== 'audio' && audible(c.track) && speaking(c)), dk = talk ? clamp(+V.duck.amt || .3, .05, 1) : 1;
    R.forEach(r => { const el = r.el; if (!el || !el.play) return; const c = active.get(r);
      if (!c) { if (!el.paused) el.pause(); return; }
      const sp = c.speed || 1, want = (t - c.start) * sp + (c.in || 0), v = audible(c.track) ? clamp(nodeVal(c.kf && c.kf.vol, t - c.start, c.vol ?? 1) * (tk(c.track).vol ?? 1) * fade(c, t), 0, 1) : 0; if (el.playbackRate !== sp) el.playbackRate = sp; const vv = c.track === 'audio' ? v * dk : v; if (r.fx) setEnh(r.fx, !!c.enh); if (r.gain) { if (playing && actx) r.gain.gain.setTargetAtTime(vv, actx.currentTime, .06); else r.gain.gain.value = vv; } else el.volume = vv;
      if (playing) { if (el.paused) { el.currentTime = want; el.play().catch(() => {}); } else if (Math.abs(el.currentTime - want) > .35) el.currentTime = want; }
      else { if (!el.paused) el.pause(); if (Math.abs(el.currentTime - want) > .04) el.currentTime = want; } });
  }
  function frame(now) { const dt = Math.min(.1, (now - lastNow) / 1000); lastNow = now; t += dt; if (t >= total()) { if (loop && !exporting && !recVoice && total() > .2) { t = 0; R.forEach(r => { if (r.el && r.el.pause && !r.el.paused) r.el.pause(); }); } else { t = total(); pause(); if (exporting) exporting.done(); return; } } sync(); render(); head(); meter(); raf = requestAnimationFrame(frame); }
  function play() { if (typeof unskim === 'function') unskim(); if (!V.clips.length) return ctx.toast('Add a clip first.'); if (t >= total() - .05) t = 0; graph(); playing = true; lastNow = performance.now(); sync(); raf = requestAnimationFrame(frame); bar(); if (!exporting) TP.tell('play', 'video', t); }
  function pause() { const was = playing; cancelAnimationFrame(raf); playing = false; sync(); if (was && !exporting) TP.tell('pause', 'video', t); if (open) { render(); head(); bar(); lv = [0, 0]; meter(); } }
  function seek(x) { if (skimHome != null) { skimHome = null; if (skimLine) skimLine.style.display = 'none'; } t = clamp(x, 0, Math.max(total(), 0)); sync(); render(); head(); if (!exporting) TP.tell('seek', 'video', t); if (sel && sel.kf && Object.keys(sel.kf).length && !playing) drawProps(); }

  /* ---------- deliver ---------- */
  const fileBase = () => ($('proj-name').value || 'video').replace(/[^\w\- ]+/g, '').trim() || 'video';
  // Export dialog: pick the quality, see how long it will take, then the video plays through once while it is recorded.
  function exportVideo(o) {
    if (!V.clips.length) return ctx.toast('Add a clip first.'); if (ctx.video.beforeExport && ctx.video.beforeExport() === false) return; if (!window.MediaRecorder) return ctx.toast('This browser cannot save video. Try Chrome, Edge or Safari.');
    if (o && o.bits) return startExport(o.bits);
    const [W, H] = FORMATS[V.fmt], secs = total(), Q = [['Best', 5e6, 'Sharpest picture, biggest file'], ['Standard', 2.5e6, 'Good for sharing in class'], ['Small', 1e6, 'Smallest file, softer picture']]; let pick = 1;
    const size = b => { const mb = (b + 128e3) * secs / 8 / 1e6; return mb < 1 ? 'under 1 MB' : 'about ' + Math.round(mb) + ' MB'; };
    const opts = h('div', { class: 'vd-list', role: 'radiogroup', 'aria-label': 'Quality' }), draw = () => opts.replaceChildren(...Q.map(([n, b, tip], i) => h('button', { role: 'radio', 'aria-checked': String(i === pick), class: i === pick ? 'on' : '', onclick: () => { pick = i; draw(); } }, h('b', null, n + ' · ' + size(b)), h('span', null, tip)))); draw();
    ctx.modal(h('div', { class: 'vd-exportdlg' }, h('h3', null, 'Export your video'), h('p', null, FORMATS[V.fmt][2] + ' · ' + W + ' × ' + H + ' · ' + tcode(secs) + ' long. It plays through once while it saves, so it takes about ' + Math.max(1, Math.round(secs)) + ' seconds. Keep this tab open.'), opts,
      h('div', { class: 'btns' }, h('button', { class: 'primary', onclick: () => { ctx.closeModal(); startExport(Q[pick][1]); } }, 'Export'), h('button', { onclick: () => ctx.closeModal() }, 'Cancel'))));
  }
  async function startExport(bits) {
    if (ctx.mediaPacks) await ctx.mediaPacks.ready();   /* stickers and backgrounds are drawn before the first frame is saved */
    pause(); t = 0; graph(); const type = pickType(), stream = cv.captureStream(30); dest.stream.getAudioTracks().forEach(a => stream.addTrack(a));
    const rec = new MediaRecorder(stream, type ? { mimeType: type, videoBitsPerSecond: bits || 5e6 } : {}), chunks = []; rec.ondataavailable = e => e.data.size && chunks.push(e.data);
    const prog = h('span', { class: 'nx-readout' }, h('b', null, 'SAVED'), h('span', null, '0%')), meterEl = h('progress', { max: 100, value: 0, 'aria-label': 'Export progress' });
    const note = h('div', { class: 'vd-export', role: 'status' }, h('b', null, 'Saving your video…'), prog, meterEl, h('span', null, 'It plays through once while it saves. Keep this tab open.'), h('button', { onclick: () => { exporting.cancel = true; rec.stop(); } }, 'Cancel'));
    const iv = setInterval(() => { const tot = total() || 1, pc = Math.round(clamp(t / tot, 0, 1) * 100); prog.lastChild.textContent = pc + '% · ' + tcode(t) + ' of ' + tcode(tot); meterEl.value = pc; }, 250);
    root.append(note); exporting = { rec, cancel: false, done: () => setTimeout(() => rec.state !== 'inactive' && rec.stop(), 200) };
    rec.onstop = async () => { const ex = exporting; exporting = null; clearInterval(iv); note.remove(); pause(); if (ex.cancel) return; const ext = (rec.mimeType || type).includes('mp4') ? 'mp4' : 'webm';
      try { if (await ctx.download(fileBase() + '.' + ext, new Blob(chunks, { type: rec.mimeType || 'video/webm' }))) ctx.toast('Video saved as a .' + ext + ' file.'); } catch (e) { ctx.toast('The video could not be saved: ' + (e && e.message || e), { err: true }); } };
    rec.start(250); play();
  }

  /* ---------- words: title cards and captions. AI features and "Send to" write through these (checked, clamped, one undo step) ---------- */
  const stale = () => { if (ctx.project.video !== V || !last) load(); };
  function addTitles(cards) {
    stale(); if (!Array.isArray(cards)) return { ok: false, count: 0, note: 'There were no title cards to add.' }; let n = 0;
    cards.slice(0, 8).forEach(x => { const text = String((x && x.text) ?? '').trim().slice(0, 80); if (!text) return; const c = { id: uid(), track: 'main', kind: 'text', start: total() + 1, dur: clamp(+x.seconds || 3, 1.5, 6), text, color: '#ffffff', bg: typeof x.bg === 'string' && /^#[0-9a-f]{6}$/i.test(x.bg) ? x.bg : '#2a2024', size: 84, pos: 'center', fadeIn: .3, fadeOut: .3 }; V.clips.push(c); sel = c; n++; });
    if (!n) return { ok: false, count: 0, note: 'There were no title cards to add.' }; commit();
    return { ok: true, count: n, note: n + (n === 1 ? ' title card' : ' title cards') + ' added to the Main track. Put your own clips between them.' };
  }
  const capAnim = a => (TEXT_ANIMS.some(x => x[0] === a) || ['rise', 'drop', 'pop', 'slide', 'wave', 'type'].includes(a) ? a : '');
  // word timings: [{ w, t (seconds on the timeline), d }]; kept only when they are numbers
  const capWords = (ws, base) => { if (!Array.isArray(ws)) return null; const out = ws.slice(0, 60).map(w => ({ w: String((w && w.w) ?? '').trim().slice(0, 40), t: +(w && w.t), d: clamp(+(w && w.d) || .3, .05, 5) })).filter(w => w.w && Number.isFinite(w.t)); return out.length ? out : null; };
  function addCaptions(list, opt = {}) {
    stale(); if (!Array.isArray(list)) return { ok: false, count: 0, note: 'There were no captions to add.' };
    const st0 = opt && opt.style, so = st0 && typeof st0 === 'object' ? st0 : {}, preset = { karaoke: { hi: '#40e0ff' }, pop: { anim: 'pop' }, big: { size: 56 }, top: { pos: 'top' } }[typeof st0 === 'string' ? st0 : ''] || {};
    const capStyle = { ...preset, color: /^#[0-9a-f]{6}$/i.test(so.color || '') ? so.color : undefined, size: so.size ? clamp(+so.size, 20, 120) : preset.size, pos: ['top', 'center', 'bottom'].includes(so.pos) ? so.pos : preset.pos, anim: capAnim(so.anim) || preset.anim, hi: /^#[0-9a-f]{6}$/i.test(so.hi || so.highlight || '') ? (so.hi || so.highlight) : preset.hi };
    const end = total(), caps = list.slice(0, 80).map(x => ({ start: +(x && x.start), dur: clamp(+(x && x.dur) || 2.5, 1.2, 5), text: String((x && x.text) ?? '').replace(/\s+/g, ' ').trim().slice(0, 120), anim: capAnim(x && x.anim), words: capWords(x && x.words, +(x && x.start)) })).filter(x => x.text && Number.isFinite(x.start)).sort((a, b) => a.start - b.start);
    if (!caps.length) return { ok: false, count: 0, note: 'There were no captions to add.' };
    const taken = byTrack('over').filter(c => !tk('over').lock).map(c => [c.start, c.start + c.dur]); let n = 0, made = null;
    caps.forEach(x => { let st = clamp(x.start, 0, end > x.dur ? end - x.dur : Math.max(0, x.start)); for (let guard = 0; guard < 200; guard++) { const hit = taken.find(([a, b]) => st < b - .01 && st + x.dur > a + .01); if (!hit) break; st = hit[1]; }      /* overlaps are nudged later */
      const c = { id: uid(), track: 'over', kind: 'text', start: +st.toFixed(2), dur: +x.dur.toFixed(2), text: x.text, color: capStyle.color || (ctx.vars && ctx.vars.get('capColor')) || '#ffffff', bg: null, size: capStyle.size || 36, pos: capStyle.pos || 'bottom', anim: x.anim || capStyle.anim || '', fadeIn: .15, fadeOut: .15, cap: true }; if (x.words) c.words = x.words.map(w => ({ ...w, t: +(w.t + st - x.start).toFixed(2) })); if (capStyle.hi) c.hi = capStyle.hi; V.clips.push(c); taken.push([c.start, c.start + c.dur]); made = made || c; n++; });
    sel = made; ptab = 'clip'; commit();
    return { ok: true, count: n, note: n + (n === 1 ? ' caption' : ' captions') + ' added to the Titles track. Drag them to match the picture.' };
  }
  function captionsFromScript() {
    const lines = ((ctx.project.script && ctx.project.script.lines) || []).filter(l => l && l.type === 'dialogue' && String(l.text || '').trim()); if (!lines.length) return ctx.toast('Your script has no dialogue yet. Write some lines in Pre-Production, Script, first.');
    stale(); const tot = total() > 1 ? total() : lines.length * 3, each = tot / lines.length, r = addCaptions(lines.slice(0, 80).map((l, i) => ({ start: i * each, dur: clamp(each - .1, 1.2, 5), text: String(l.text).trim() })));
    ctx.toast(r.ok ? r.count + ' captions made from your script, spread evenly. Drag each one to where the line is spoken.' : r.note);
  }
  function summary() {
    stale(); const [W, H] = FORMATS[V.fmt], name = c => c.kind === 'text' ? '"' + String(c.text || '').replace(/\s+/g, ' ').slice(0, 50) + '"' : ((mediaOf(c) || {}).name || c.kind);
    const cl = [...V.clips].sort((a, b) => a.start - b.start || TRACKS.findIndex(x => x[0] === a.track) - TRACKS.findIndex(x => x[0] === b.track));
    return FORMATS[V.fmt][2] + ' ' + W + 'x' + H + ', ' + total().toFixed(1) + ' s long, ' + V.clips.length + ' clips, ' + V.clips.filter(c => c.cap).length + ' captions. ' + cl.slice(0, 40).map(c => '[' + (TRACKS.find(x => x[0] === c.track) || [0, 0, c.track])[2] + ' start ' + c.start.toFixed(1) + ' dur ' + c.dur.toFixed(1) + ' ' + c.kind + ' ' + name(c) + ']').join(' ') + (cl.length > 40 ? ' …' : '');
  }
  const noAI = () => { if (!ctx.ai) ctx.toast('The AI helper is not available here. Open this studio inside Claude to use it.'); };
  const aiBtn = (id, label, title, arg) => h('button', { class: 'ai', 'data-ai': id, 'data-ai-arg': arg || null, title, onclick: noAI }, label);

  /* ---------- editing ---------- */
  function splitAt(c, at) { const b = JSON.parse(JSON.stringify(c)), cut = at - c.start; b.id = uid(); b.start = at; b.dur = c.dur - cut; b.in = (c.in || 0) + cut * (c.speed || 1); b.fadeIn = 0; b.trans = ''; if (b.kf) Object.values(b.kf).forEach(a => { a.forEach(k => k[0] -= cut); }); (b.fx || []).forEach(sl => { if (sl.kf) Object.values(sl.kf).forEach(a => a.forEach(k => k[0] -= cut)); }); c.dur = cut; c.fadeOut = 0; V.clips.push(b); return b; }
  const under = (at, k) => V.clips.find(x => (!k || x.track === k) && !tk(x.track).lock && at > x.start + .15 && at < x.start + x.dur - .15);
  const locked = c => (!!(c && tk(c.track).lock) && (ctx.toast('That track is locked. Unlock it in the track header first.'), true)) || (!!c && !!ctx.video.guard && ctx.video.guard(c) === false);   // guard: someone else holds the clip, or your crew role does not own it
  function split() { const c = sel && t > sel.start + .15 && t < sel.start + sel.dur - .15 ? sel : under(t, 'main') || under(t); if (!c) return ctx.toast('Move the playhead over a clip, then split.'); if (locked(c)) return; sel = splitAt(c, t); commit(); }
  function del() { if (!sel || locked(sel)) return; const g2 = sel.grp; V.clips = V.clips.filter(c => c !== sel && !(g2 && c.grp === g2 && !tk(c.track).lock)); sel = null; commit(); }
  function rippleDel() { const c = sel; if (!c || locked(c)) return; V.clips = V.clips.filter(x => x !== c); const edge = c.start + c.dur - .01; V.clips.forEach(x => { if (x.track === 'main' || tk(x.track).lock) return; if ((c.track === 'main' || x.track === c.track) && x.start >= edge) x.start = Math.max(0, +(x.start - c.dur).toFixed(3)); }); sel = null; commit(); ctx.toast('Deleted, and everything after it moved up to close the gap.'); }
  function dup() { if (!sel || locked(sel)) return; const b = JSON.parse(JSON.stringify(sel)); b.id = uid(); b.start = sel.start + sel.dur - (sel.track === 'main' ? .0005 : 0);   /* on the main track, land right after the original, not after the next clip */ V.clips.push(b); sel = b; commit(); }
  const maxDur = c => { const m = mediaOf(c); return (c.kind === 'video' || c.kind === 'audio') && m ? Math.max(.3, (m.dur - (c.in || 0)) / (c.speed || 1)) : 600; };
  function snap(x, self) { if (!snapOn) return x; const pts = [0, t]; V.clips.forEach(c => { if (c !== self) pts.push(c.start, c.start + c.dur); }); const bl = beatLen(); if (bl) { const o = songStart(); pts.push(o + Math.round((x - o) / bl) * bl); } let best = x, d = 8 / pps; pts.forEach(p => { if (Math.abs(p - x) < d) { d = Math.abs(p - x); best = p; } }); return best; }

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
  function levelAt(time) { let mx = 0; for (const c of V.clips) { if (time < c.start || time >= c.start + c.dur || !(c.kind === 'audio' || c.kind === 'video' || c.kind === 'song') || tk(c.track).mute) continue; const r = R.get(c.media), pk = r && r.peaks; if (!pk) { const m = mediaOf(c); if (m) peaksFor(m); continue; } const i = Math.floor(((c.in || 0) + (time - c.start) * (c.speed || 1)) * PK), a = (pk[i] || 0) * (c.vol == null ? 1 : c.vol); if (a > mx) mx = a; } return mx; }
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
  const top = h('div', { class: 'st-top' }), media = h('aside', { class: 'vd-media nx-side nx-panel' }), props = h('aside', { class: 'vd-props nx-inspector nx-panel' }), tools = h('div', { class: 'vd-tools nx-toolbar' }), rail = h('div', { class: 'vd-rail nx-rail', role: 'toolbar', 'aria-label': 'Timeline tools', 'aria-orientation': 'vertical' }), lanes = h('div', { class: 'vd-lanes' }), headEl = h('div', { class: 'vd-head' }), tl = h('div', { class: 'vd-tl' }, lanes);
  const meterCv = h('canvas', { class: 'vd-meter', width: 32, height: 240, 'aria-hidden': 'true' }), cornerTc = h('b', { class: 'vd-corner' }, '00:00:00');
  // Program monitor: what the timeline plays. Built once, so its buttons are never replaced under the pointer.
  const progTc = h('span', { class: 'vd-tc' }, '00:00:00'), progDur = h('span', { class: 'vd-tc dim' }, '00:00:00'), progScrub = scrubber(p => { pause(); seek(p * total()); }, 'Position in the video');
  const playBtn = ib('play', 'Play (Space)', () => playing ? pause() : play(), 'big'), loopBtn = ib('loop', 'Loop: play again from the start', () => { loop = !loop; loopBtn.classList.toggle('on', loop); loopBtn.setAttribute('aria-pressed', String(loop)); });
  const cuts = () => [...new Set([0, total(), ...V.clips.flatMap(c => [c.start, c.start + c.dur]), ...V.markers.map(m => m.t)].map(x => +x.toFixed(3)))].sort((a, b) => a - b);
  const jump = d => { const cs = cuts(); pause(); seek(d < 0 ? ([...cs].reverse().find(x => x < t - .02) ?? 0) : (cs.find(x => x > t + .02) ?? total())); };
  function still() { render(); cv.toBlob(async b => { if (!b) return; if (await ctx.download(fileBase() + '-frame.png', b)) ctx.toast('This frame is saved as a picture.'); }); }
  const progPane = h('section', { class: 'vd-mon', 'aria-label': 'Program monitor' }, h('header', null, h('b', null, 'Program'), h('span', null, 'What your timeline plays')), h('div', { class: 'vd-view' }, cv), progScrub.el,
    h('div', { class: 'vd-trans' }, progTc, h('span', { class: 'vd-keys' }, ib('start', 'Back to the last cut (Up arrow)', () => jump(-1)), ib('stepb', 'Back one frame (Left arrow)', () => { pause(); seek(t - 1 / FPS); }), playBtn, ib('stepf', 'Forward one frame (Right arrow)', () => { pause(); seek(t + 1 / FPS); }), ib('end', 'On to the next cut (Down arrow)', () => jump(1))),
      h('span', { class: 'vd-tr-r' }, loopBtn, ib('camera', 'Save this frame as a picture', still), progDur)));
  // Source monitor: look at one file before it goes in, mark the part you want, then insert it.
  const srcPane = h('section', { class: 'vd-mon vd-src', 'aria-label': 'Source monitor', hidden: true }), mons = h('div', { class: 'vd-mons nx-stage nx-scan', 'data-hud': '' }, srcPane, progPane);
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
  root.append(top, h('div', { class: 'vd-main' }, media, mons, props), h('div', { class: 'vd-deck nx-dock' }, rail, h('div', { class: 'vd-tlwrap' }, tools, tl, kfBox), h('div', { class: 'vd-meterbox', title: 'Sound level. Keep the loud parts out of the red.' }, meterCv, h('span', null, 'L R'))), h('div', { class: 'nx-status' }), fileIn);

  const tail = h('span', { class: 'st-group nx-toolbar vd-tail', style: 'flex:1 1 auto;display:flex;justify-content:flex-end;gap:6px;align-items:center' }, toolTail(ctx, 'video', { onExport: () => exportVideo(), exportLabel: 'Export video', exportTitle: 'Save the finished video as a file', sendItem: () => 'video:frame' }).slice(1));
  tail.querySelector('.nx-slot').append(aiBtn('video.outline', 'AI outline', 'Claude plans title cards for your idea'), aiBtn('video.titles', 'Title ideas', 'Claude suggests three titles for your film')); tail.querySelector('.nx-export')?.classList.add('primary');
  function bar() {
    top.replaceChildren(ctx.pageTabs('video'), h('label', { class: 'st-group' }, 'Shape', h('select', { onchange: e => { V.fmt = e.target.value; commit(); } }, Object.entries(FORMATS).map(([k, f]) => h('option', { value: k, selected: k === V.fmt }, f[2])))),
      tail);
    playBtn.replaceChildren(ic(playing ? 'pause' : 'play')); playBtn.title = playing ? 'Pause (Space)' : 'Play (Space)'; playBtn.setAttribute('aria-label', playBtn.title); head();
  }
  let stAt = 0; const stat = force => { const now = performance.now(); if (!force && now - stAt < 200) return; stAt = now; if (ctx.status) ctx.status('video', [{ k: 'TOOL', v: tool === 'razor' ? 'Razor' : 'Select' }, { k: 'TIME', v: tcode(t) + ' / ' + tcode(total()) }, { k: 'ZOOM', v: Math.round(pps) + ' px/s' }, { k: 'CLIPS', v: V.clips.length }, { k: 'SELECTED', v: sel ? (sel.kind === 'text' ? 'Text' : (mediaOf(sel) || {}).name || sel.kind) + ' · ' + sel.dur.toFixed(1) + ' s' : 'none' }, { k: 'SHAPE', v: V.fmt }]); };
  function head() { stat(!playing); if (kfOpen && kfEd) kfEd.paint(); const x = HW + t * pps, s = tcode(t), tot = total(); headEl.style.transform = `translateX(${x}px)`; progTc.textContent = s; cornerTc.textContent = s; progDur.textContent = tcode(tot); progScrub.set(tot ? t / tot : 0);
    if (playing) { const L = tl.scrollLeft, vw = tl.clientWidth; if (x > L + vw - 48 || x < L + HW) tl.scrollLeft = Math.max(0, x - HW - 80); } }

  /* ---------- left panel: media, text, audio, transitions ---------- */
  let tab = 'media';
  const TEXTS = [['Title card', 'A full-screen title between clips', { text: 'My Title', bg: '#16171a', size: 96, pos: 'center' }], ['Words on top', 'Text over your video at the playhead', { text: 'Your words here', size: 56, pos: 'bottom' }], ['Name strip', 'Who is speaking, low on the screen', { text: 'Name · what they do', size: 40, pos: 'bottom', anim: 'slide' }],
    ['Caption', 'What is being said, for viewers with the sound off', { text: 'What is being said', size: 36, pos: 'bottom' }], ['Big word', 'One word that pops', { text: 'WOW', size: 150, pos: 'center', anim: 'pop' }], ['Credits', 'Who made it, at the end', { text: 'Made by\nYour name', bg: '#000000', size: 52, pos: 'center', anim: 'rise' }]];
  function addText(p) { const c = { id: uid(), track: p.bg ? 'main' : 'over', kind: 'text', start: p.bg ? total() + 1 : t, dur: 3, text: p.text, color: (ctx.vars && ctx.vars.get('capColor')) || '#ffffff', bg: p.bg || null, size: p.size, pos: p.pos, anim: p.anim || '', fadeIn: .3, fadeOut: .3 }; V.clips.push(c); sel = c; ptab = 'clip'; commit(); }
  function setTrans(k) { const c = sel && sel.track === 'main' ? sel : byTrack('main').find(x => t >= x.start && t < x.start + x.dur); if (!c) return ctx.toast('Select a clip on the Main track first. A transition is how that clip arrives.'); c.trans = k; sel = c; commit(); if (k) { seek(Math.max(0, c.start - .5)); play(); } }
  function item(m) { const r = R.get(m.id), lost = !r || r.missing || (!r.el && !r.pending);
    return h('button', { class: 'vd-item' + (lost ? ' lost' : '') + (src && src.m === m ? ' on' : ''), 'data-id': m.id, title: lost ? 'This file was not saved with the project. Import it again.' : 'Click to look at it in the Source monitor. Double-click to add it to the end.', onclick: () => { if (lost) return fileIn.click(); if (narrow()) { place(m); commit(); } else if (!src || src.m !== m) openSrc(m); }, ondblclick: () => { if (!lost && !narrow()) { place(m); commit(); } } },
      m.kind === 'image' && m.data ? h('img', { src: m.data, alt: '' }) : m.kind === 'video' ? h('img', { alt: '', 'data-th': thumb(m, 0), src: thumbs.get(m.id + '@0') || 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==' }) : h('i', null, 'Sound'), h('em', null, m.kind === 'image' ? 'Picture' : tcode(m.dur)), h('span', null, m.name)); }
  const xtabs = [];
  function drawMedia() {
    const tabs = h('div', { class: 'vd-tabs', role: 'tablist', 'aria-label': 'Add to your video' }, [['media', 'Media'], ['text', 'Text'], ['audio', 'Audio'], ['trans', 'Transitions'], ...xtabs.map(x => [x.id, x.label])].map(([k, l]) => h('button', { role: 'tab', 'aria-selected': String(tab === k), class: tab === k ? 'on' : '', onclick: () => { tab = k; drawMedia(); } }, l)));
    const pics = V.media.filter(m => m.kind === 'image' || m.kind === 'video'), snds = V.media.filter(m => m.kind === 'audio' || m.kind === 'song'); let body;
    if (tab === 'media') body = [h('div', { class: 'vd-add' }, btn('Import files', () => fileIn.click(), 'Pictures, videos or sounds from this device', 'primary'), btn('Record my world', recordWorld, 'Record your 2D or 3D world as a video clip'), btn('My whiteboard', addBoard, 'Your whiteboard as a picture'), btn('Music video from Design', montageDlg, 'Every Design page as a clip, cut on the beat of your song, with the song under it')),
      pics.length ? h('div', { class: 'vd-bin' }, pics.map(item)) : h('p', { class: 'hint' }, 'Nothing here yet. Import pictures and videos, record your world, or send your storyboard here from Pre-Production.')];
    else if (tab === 'text') body = [h('div', { class: 'vd-add' }, btn('Captions from my script', captionsFromScript, 'One caption for every line of dialogue in your Script, spread evenly along the timeline'), aiBtn('video.captions', 'AI captions', 'Claude times captions from your script to your clips'), aiBtn('video.titles', 'Title ideas', 'Claude suggests three titles for your film')),
      h('div', { class: 'vd-list' }, TEXTS.map(([n, tip, p]) => h('button', { onclick: () => addText(p) }, h('b', null, n), h('span', null, tip))))];
    else if (tab === 'audio') body = [h('div', { class: 'vd-add' }, btn('Import sounds', () => fileIn.click(), 'Music or sound files from this device', 'primary'), btn('My song', addSong, 'Music from the Sound Studio')),
      snds.length ? h('div', { class: 'vd-bin' }, snds.map(item)) : h('p', { class: 'hint' }, 'Music goes on the Music track and a voice file on the Voice track. Record your voice on your device, then import the file here. Each track has its own volume, mute and solo.'), ...(ctx.sfx ? ctx.sfx.shelf('video') : [])];
    else if (xtabs.some(x => x.id === tab)) body = xtabs.find(x => x.id === tab).render();      /* tabs added by the review pack (Tools, Templates) */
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
  function drawProps() { hist2(); drawKf();
    const c = sel; if (!c) return props.replaceChildren(h('h4', null, 'Inspector'), h('p', { class: 'hint' }, 'Select a clip on the timeline to change it. Drag a clip to move it, even to another track. Drag its ends to trim it.'));
    const isTxt = c.kind === 'text' && !c.gen, more = ctx.video.tabs ? ctx.video.tabs(c) || [] : [];   /* more: inspector tabs from motion.js and grade.js, [{ id, label, render(c) }] */
    const vis = c.kind !== 'audio' && c.kind !== 'song', snd = c.kind === 'video' || c.kind === 'audio', tabsFor = [['clip', isTxt ? 'Text' : 'Clip'], vis && ['motion', 'Motion'], snd && ['audio', 'Audio'], vis && ['fx', 'Effects' + (slotsOf(c).length ? ' ' + c.fx.length : '')], ...more.map(x => [x.id, x.label])].filter(Boolean);
    if (!tabsFor.some(x => x[0] === ptab)) ptab = 'clip';
    const num = (label, key, min, max, step, unit) => h('label', { class: 'vd-row' }, h('span', null, label), h('input', { type: 'range', min, max, step, value: c[key] ?? 0, oninput: e => { c[key] = +e.target.value; e.target.nextSibling.textContent = c[key] + unit; if (key === 'dur') { layout(); drawTL(); } render(); }, onchange: () => commit(true) }), h('em', null, (c[key] ?? 0) + unit));
    const sw = (key, list) => h('div', { class: 'vd-sw', role: 'group' }, list.map(col => h('button', { class: 'bd-sw' + (c[key] === col ? ' on' : ''), style: 'background:' + col, 'aria-label': 'Colour ' + col, 'aria-pressed': String(c[key] === col), onclick: () => { c[key] = col; commit(); } })));
    const m = mediaOf(c), name = c.gen ? (c.name || 'Motion clip') : c.kind === 'text' ? 'Words' : (m ? m.name : 'Clip'); let body;
    if (ptab === 'clip') body = [
      isTxt ? h('div', { class: 'vd-wordsbox' }, h('textarea', { class: 'vd-words', rows: 3, 'aria-label': 'Words', value: c.text, oninput: e => { c.text = e.target.value; render(); }, onchange: () => commit(true), onblur: () => { if (snapS() !== last) commit(true); } }),
        h('span', { class: 'vd-wordsbtns', style: 'display:flex;gap:6px;margin-top:4px' }, h('button', { class: 'nx-tool', 'data-tts': '.vd-words', 'aria-label': 'Read aloud', title: 'Read these words aloud' }, 'Read aloud'), h('button', { class: 'nx-tool', 'data-dictate': '.vd-words', 'aria-label': 'Dictate', title: 'Say the words instead of typing them' }, 'Dictate'))) : null,
      isTxt ? h('label', { class: 'vd-row' }, h('span', null, 'Colour'), sw('color', INK)) : null,
      isTxt && c.bg ? h('label', { class: 'vd-row' }, h('span', null, 'Background'), sw('bg', INK.slice(1).concat('#000000'))) : null,
      isTxt ? num('Size', 'size', 24, 160, 4, '') : null,
      isTxt ? h('label', { class: 'vd-row' }, h('span', null, 'Place'), h('select', { onchange: e => { c.pos = e.target.value; commit(); } }, ['top', 'center', 'bottom'].map(p => h('option', { value: p, selected: p === c.pos }, p === 'center' ? 'Middle' : p[0].toUpperCase() + p.slice(1))))) : null,
      isTxt ? h('label', { class: 'vd-row' }, h('span', null, 'Animate'), h('select', { 'aria-label': 'Text animation', onchange: e => { c.anim = e.target.value; commit(); seek(c.start); play(); } }, TEXT_ANIMS.map(([k2, l]) => h('option', { value: k2, selected: k2 === (c.anim || '') }, l)))) : null,
      num('Length', 'dur', .5, Math.min(60, maxDur(c)), .1, ' s'),
      snd ? h('label', { class: 'vd-row' }, h('span', null, 'Speed'), h('select', { 'aria-label': 'Playback speed', onchange: e => { const o = c.speed || 1, n = +e.target.value; c.speed = n; c.dur = clamp(c.dur * o / n, .3, maxDur(c)); commit(); } }, [[.25, 'Quarter speed'], [.5, 'Half speed'], [1, 'Normal'], [1.5, '1.5 times'], [2, 'Double'], [4, '4 times']].map(([v, l]) => h('option', { value: v, selected: v === (c.speed || 1) }, l)))) : null,
      num('Fade in', 'fadeIn', 0, 2, .1, ' s'), num('Fade out', 'fadeOut', 0, 2, .1, ' s'),
      snd ? h('label', { class: 'vd-row vd-chk', title: 'Cuts rumble, lifts the voice and evens out loud and quiet parts' }, h('input', { type: 'checkbox', checked: !!c.enh, onchange: e => { if (e.target.checked) c.enh = true; else delete c.enh; commit(); } }), h('span', null, 'Clear voice')) : null,
      snd && c.track !== 'audio' && c.track !== 'voice' ? h('label', { class: 'vd-row vd-chk', title: 'Someone talks in this clip: the music ducks under it when Duck music is on' }, h('input', { type: 'checkbox', checked: speaking(c), disabled: !!(c.tr && c.tr.words && c.tr.words.length), onchange: e => { if (e.target.checked) c.dlg = true; else delete c.dlg; commit(); } }), h('span', null, 'Has talking')) : null,
      snd && c.track === 'audio' ? h('div', { class: 'vd-row' }, h('button', { type: 'button', title: 'Loop or trim this music so it ends with the video, on a beat when the song has a tempo, with a fade out', onclick: () => fitMusic(c) }, 'Fit to the edit')) : null,
      snd && c.track === 'audio' ? h('label', { class: 'vd-row vd-chk', title: 'The Music track gets quieter whenever someone talks' }, h('input', { type: 'checkbox', checked: !!(V.duck && V.duck.on), onchange: e => { V.duck = { on: e.target.checked, amt: (V.duck && V.duck.amt) || .3 }; commit(); } }), h('span', null, 'Duck music under voices')) : null,
      snd && c.track === 'audio' && V.duck && V.duck.on ? h('label', { class: 'vd-row' }, h('span', null, 'Duck to'), h('select', { 'aria-label': 'Music level while someone talks', onchange: e => { V.duck.amt = +e.target.value; commit(); } }, [[.5, 'Half'], [.3, 'A third'], [.15, 'Very quiet']].map(([v2, l]) => h('option', { value: v2, selected: Math.abs(v2 - (V.duck.amt || .3)) < .01 }, l)))) : null,
      snd ? h('div', { class: 'vd-tr-box' }, h('span', { class: 'hint' }, c.tr ? c.tr.words.length + ' words of transcript' + (c.tr.estimated ? ' (timing is a guess)' : '') : 'No transcript yet. Paste what is said and the words are spread over the clip.'),
        h('div', { class: 'vd-row' }, h('button', { type: 'button', title: 'Type or paste the words said in this clip', onclick: async () => { const { askPrompt } = await import('./commands.js'); const txt = await askPrompt(ctx, 'Paste transcript', { label: 'The words said in this clip', value: c.tr ? c.tr.words.map(w => w.w).join(' ') : '', multiline: true, maxLength: 20000, ok: 'Save' }); if (txt == null) return; const r = pasteTranscript(c, txt); ctx.toast(r.note); } }, 'Paste transcript'),
          c.tr ? h('button', { type: 'button', title: 'Make captions from the transcript, with each word lighting up as it is said', onclick: () => { const r = transcriptCaptions(c); ctx.toast(r.note, r.ok ? undefined : { err: true }); } }, 'Make captions') : null)) : null,
      vis && c.track === 'main' ? h('label', { class: 'vd-row' }, h('span', null, 'Transition'), h('select', { 'aria-label': 'Transition into this clip', title: 'How this clip arrives from the one before it', onchange: e => { c.trans = e.target.value; commit(); if (c.trans) { seek(Math.max(0, c.start - .5)); play(); } } }, TRANSITIONS.map(([k2, l]) => h('option', { value: k2, selected: k2 === (c.trans || '') }, l)))) : null];
    else if (ptab === 'motion') body = [h('p', { class: 'hint' }, 'Move the playhead, press a diamond to set a keyframe, change the value, and the clip animates between them.'),
      MOTION.map(([key, label, min, max, step]) => { const tc = clamp(t - c.start, 0, c.dur), has = c.kf && c.kf[key] && c.kf[key].length, on = !!kfAt(c, key, tc);
        return h('label', { class: 'vd-row vd-kf' }, h('span', null, label), h('input', { type: 'range', min, max, step, value: kv(c, key, tc), 'aria-label': label, oninput: e => { setMotion(c, key, +e.target.value, clamp(t - c.start, 0, c.dur)); render(); }, onchange: () => commit(true) }),
          h('button', { class: 'vd-key' + (on ? ' on' : has ? ' some' : ''), 'aria-pressed': String(on), title: on ? 'Remove the keyframe here' : 'Add a keyframe here', 'aria-label': label + ' keyframe', onclick: e => { e.preventDefault(); toggleKey(c, key, clamp(t - c.start, 0, c.dur)); commit(); } }, '◆')); }),
      h('div', { class: 'btns' }, h('button', { class: pathMode ? 'on' : '', 'aria-pressed': String(pathMode), title: 'Draw on the Program monitor with a finger, mouse or pencil. The clip follows your line.', onclick: () => { pathMode = !pathMode; cv.classList.toggle('path', pathMode); drawProps(); if (pathMode) ctx.toast('Draw a path on the Program monitor. The clip will follow it.'); } }, 'Draw a path'),
        btn('Zoom in here', () => zoomKeys(c, 2), 'Adds keyframes that zoom in over half a second from the playhead. Then drag the picture on the monitor to choose the spot.'),
        btn('Zoom back out', () => zoomKeys(c, 0), 'Adds keyframes that go back to the full picture over half a second from the playhead'),
        btn('Clear motion', () => { if (c.kf) MOTION.forEach(m => delete c.kf[m[0]]); c.m = {}; commit(); }, 'Remove all keyframes and put the clip back in the middle')),
      followRow(c), sceneRow(c)];
    else if (ptab === 'audio') body = [num('Volume', 'vol', 0, 1, .05, ''), num('Fade in', 'fadeIn', 0, 2, .1, ' s'), num('Fade out', 'fadeOut', 0, 2, .1, ' s'), h('p', { class: 'hint' }, 'The track this clip sits on also has its own volume, mute and solo, in the track header.')];
    else if (more.some(x => x.id === ptab)) body = [].concat(more.find(x => x.id === ptab).render(c));
    else body = [rack(ctx, { title: 'Effects', slots: slotsOf(c), lib: ctx.plugins.video, changed: st => { render(); if (st) { commit(true); drawKf(); } }, empty: 'No effects yet. Add colour correction, blur, glow, green screen and more. They apply from top to bottom.' })];
    props.replaceChildren(...[h('h4', { title: name }, name), h('div', { class: 'vd-tabs', role: 'tablist', 'aria-label': 'Inspector' }, tabsFor.map(([k, l]) => h('button', { role: 'tab', 'aria-selected': String(ptab === k), class: ptab === k ? 'on' : '', onclick: () => { ptab = k; drawProps(); } }, l))), ...body.flat()].filter(Boolean));
  }

  /* ---------- timeline ---------- */
  const doUndo = () => undo.length && (redo.push(last), restore(undo.pop())), doRedo = () => redo.length && (undo.push(last), restore(redo.pop()));
  function setPps(v) { pps = clamp(v, 6, 400); drawTL(); tl.scrollLeft = Math.max(0, HW + t * pps - tl.clientWidth / 2); zoomIn.value = Math.log(pps); }
  const zoomIn = h('input', { type: 'range', class: 'vd-zoom', min: Math.log(6), max: Math.log(400), step: .01, value: Math.log(60), 'aria-label': 'Timeline zoom', oninput: e => setPps(Math.exp(+e.target.value)) });
  const toolBtns = { select: ib('select', 'Select: move and trim clips (V)', () => setTool('select')), razor: ib('razor', 'Razor: click a clip to cut it there (C)', () => setTool('razor')) };
  const snapBtn = ib('magnet', 'Snap: clips click into place next to each other', () => { snapOn = !snapOn; drawTools(); }, 'tgl'), micBtn = ib('mic', 'Import a voice recording at the playhead', () => voice());
  function setTool(k) { tool = k; drawTools(); }
  function addMarker() { V.markers.push({ id: uid(), t: +t.toFixed(2) }); commit(true); }
  function addMarkers(list) { stale(); let n = 0; (Array.isArray(list) ? list : []).slice(0, 200).forEach(mk => { const at = +(mk && mk.t); if (!Number.isFinite(at) || at < 0) return; const o = { id: uid(), t: +Math.min(at, 36000).toFixed(2) }; if (mk.label) o.label = String(mk.label).slice(0, 60); V.markers.push(o); n++; }); if (n) { V.markers.sort((a, b) => a.t - b.t); commit(true); } return { ok: n > 0, count: n }; }
  /* ---------- O2: the song's beats, and the shared transport ---------- */
  const TP = transport(ctx);
  const songBpm = () => { const sg = ctx.project.song; return sg && Number.isFinite(+sg.bpm) && +sg.bpm > 30 ? +sg.bpm : 0; };
  const songClip = () => V.clips.find(c => { const m = mediaOf(c); return m && m.kind === 'song'; });
  const songStart = () => { const c = songClip(); return c ? Math.max(0, c.start - (c.in || 0)) : 0; };
  const beatLen = () => V.beat && songBpm() ? 60 / songBpm() : 0;
  let hq = 0; const hist2 = () => { if (hq || !ctx.tools) return; hq = 1; Promise.resolve().then(() => { hq = 0; ctx.tools.changed('video'); }); };
  TP.attach('video', { time: () => t, playing: () => playing, play: () => { if (open) play(); }, pause: () => pause(), seek: x => { stale(); if (V.clips.length) seek(x); }, has: () => V.clips.length > 0 });
  // the live-linked song: when the song changes in Sound, the clip on the timeline plays the new mix (no re-export)
  let songSig = '', songTimer = 0;
  const songNow = () => { try { return JSON.stringify(ctx.project.song || null).length + ':' + ((ctx.project.song || {}).bpm || 0) + ':' + JSON.stringify((ctx.project.song || {}).clips || []).length; } catch (e) { return ''; } };
  async function relinkSong() { const ms = V.media.filter(m => m.kind === 'song' && V.clips.some(c => c.media === m.id)); if (!ms.length || !ctx.songAudio) return; const a = await ctx.songAudio(); if (!a) return;
    ms.forEach(m => { const old = R.get(m.id), was = m.dur; if (old && old.el) { try { old.el.pause(); } catch (e) { /* gone */ } if (old.url) URL.revokeObjectURL(old.url); } R.delete(m.id); attach(m, URL.createObjectURL(a.blob)); m.dur = a.seconds; m.live = true;
      V.clips.forEach(c => { if (c.media !== m.id) return; if (Math.abs(c.dur - was) < .05 && !(c.in > 0)) c.dur = a.seconds; else c.dur = Math.min(c.dur, Math.max(.3, a.seconds - (c.in || 0))); }); });
    layout(); last = snapS(); store(); if (open) drawAll(); }
  bus.on('changed', () => { if (exporting) return; const sig = songNow(); if (sig === songSig) return; const first = !songSig; songSig = sig; if (first || !V.media.some(m => m.kind === 'song')) return; clearTimeout(songTimer); songTimer = setTimeout(() => { relinkSong().catch(() => {}); if (open && V.beat) drawTL(); }, 1200); });
  /* ---------- O7: roll, slip and slide edits, and compound clips ---------- */
  const isMedia = c => (c.kind === 'video' || c.kind === 'audio') && !!mediaOf(c);
  function neighbours(c) { const L = byTrack(c.track), i = L.indexOf(c), p = L[i - 1], n = L[i + 1]; return [p && Math.abs(p.start + p.dur - c.start) < .03 ? p : null, n && Math.abs(c.start + c.dur - n.start) < .03 ? n : null]; }
  function slipBy(c, d) { if (!c || !isMedia(c)) return false; const m = mediaOf(c), sp = c.speed || 1; c.in = clamp((c.in || 0) - d * sp, 0, Math.max(0, m.dur - c.dur * sp)); return true; }   // same place and length, a different part of the file
  function rollBy(a, b, d) { if (!a || !b) return false; const spb = b.speed || 1; let lo = -(a.dur - .3), hi = Math.min(b.dur - .3, maxDur(a) - a.dur); if (isMedia(b)) lo = Math.max(lo, -(b.in || 0) / spb); d = clamp(d, lo, hi); if (hi < lo) return false;
    a.dur += d; b.start += d; b.dur -= d; if (isMedia(b)) b.in = (b.in || 0) + d * spb; return true; }                                                                                                 // the cut moves, the total length stays
  function slideBy(a, c, b, d) { if (!c || !a || !b) return false; const spb = b.speed || 1; let lo = -(a.dur - .3), hi = Math.min(b.dur - .3, maxDur(a) - a.dur); if (isMedia(b)) lo = Math.max(lo, -(b.in || 0) / spb); if (hi < lo) return false; d = clamp(d, lo, hi);
    a.dur += d; c.start += d; b.start += d; b.dur -= d; if (isMedia(b)) b.in = (b.in || 0) + d * spb; return true; }                                                                                    // the clip moves between its neighbours
  function nudgeEdit(kind, d) { const c = sel; if (!c || locked(c)) return false; const [a, b] = neighbours(c), ok = kind === 'slip' ? slipBy(c, d) : kind === 'slide' ? slideBy(a, c, b, d) : rollBy(c, b, d) || rollBy(a, c, d); if (!ok) { ctx.toast(kind === 'slip' ? 'Slip works on video and sound clips.' : 'This needs a clip touching the selected one on the same track.'); return false; } commit(); return true; }
  function groupSel() { const c = sel; if (!c) return ctx.toast('Select a clip first, then group it.'); if (locked(c)) return;
    if (c.grp) { const g2 = c.grp; V.clips.forEach(x => { if (x.grp === g2) delete x.grp; }); commit(); return ctx.toast('Ungrouped.'); }
    const mates = V.clips.filter(x => x !== c && !tk(x.track).lock && x.start < c.start + c.dur - .01 && x.start + x.dur > c.start + .01); if (!mates.length) return ctx.toast('Nothing sits above or below this clip to group it with.');
    const g2 = uid(); [c, ...mates].forEach(x => { x.grp = g2; }); commit(); ctx.toast('Grouped ' + (mates.length + 1) + ' clips. They move and delete together.'); }
  function trimTo(end) { const c = sel && t > sel.start + .15 && t < sel.start + sel.dur - .15 ? sel : under(t, sel ? sel.track : 'main') || under(t); if (!c) { ctx.toast('Move the playhead inside a clip first.'); return false; } if (locked(c)) return false;
    const b = splitAt(c, t), drop = end ? b : c, keep = end ? c : b; V.clips = V.clips.filter(x => x !== drop); if (!end) { keep.fadeIn = c.fadeIn || 0; keep.trans = c.trans || ''; } sel = keep; commit(); return true; }
  // Fit music: the edit's length is the end of the last clip on the picture tracks. Shorter music loops (copies end to end),
  // longer music is trimmed; with a song tempo the end lands on a whole bar. The last piece fades out over a second.
  function fitMusic(c) { if (!c || locked(c)) return false; const end = Math.max(0, ...V.clips.filter(x => ['main', 'over', 'over2'].includes(x.track)).map(x => x.start + x.dur));
    if (end < 1) { ctx.toast('Add picture to the Main track first.'); return false; }
    const bpm = songBpm(), bar = bpm ? 240 / bpm : 0, want = bar && end > bar ? Math.max(bar, Math.round((end - c.start) / bar) * bar) : end - c.start; if (want <= .5) { ctx.toast('The music starts after the video ends.'); return false; }
    const piece = Math.min(c.dur, maxDur(c)), mine = V.clips.filter(x => x !== c && x.track === 'audio' && x.media === c.media && x.start > c.start && x.fit === c.id); V.clips = V.clips.filter(x => !mine.includes(x));
    let at = c.start, n = 0; c.fit = c.id; c.dur = Math.min(piece, want); at += c.dur; let last = c;
    while (at < c.start + want - .05 && n < 40) { const d = Math.min(piece, c.start + want - at), k = { ...JSON.parse(JSON.stringify(c)), id: uid(), start: at, dur: d, fadeIn: 0, fadeOut: 0, fit: c.id }; delete k.kf; V.clips.push(k); last = k; at += d; n++; }
    last.fadeOut = Math.min(1, last.dur / 2); commit(); ctx.toast(n ? 'The music loops ' + (n + 1) + ' times and ends with the video' + (bar ? ', on a bar.' : '.') : 'The music now ends with the video' + (bar ? ', on a bar.' : '.')); return true; }
  // Follow and scenes: the controls (see follow() and paintScene()).
  const PIC = ['main', 'over', 'over2'], clipLabel = x => x.kind === 'text' ? (x.text || 'Words').slice(0, 24) : (x.name || (mediaOf(x) || {}).name || 'Clip');
  const ancestors = c => { const out = new Set(); let x = c; for (let i = 0; i < 6 && x && x.par; i++) { x = V.clips.find(y => y.id === x.par); if (x) out.add(x.id); } return out; };
  function followRow(c) { if (!PIC.includes(c.track)) return null; const opts = V.clips.filter(x => x !== c && PIC.includes(x.track) && x.kind !== 'audio' && x.kind !== 'song' && x.start < c.start + c.dur && x.start + x.dur > c.start && !(x.par && (x.par === c.id || ancestors(x).has(c.id))));
    return h('div', { class: 'vd-follow' }, h('label', { class: 'vd-row' }, h('span', null, 'Follows'), h('select', { 'aria-label': 'Clip this one follows', title: 'This clip moves, turns and grows with the clip you pick, on top of its own motion', onchange: e => { if (locked(c)) return; if (e.target.value) c.par = e.target.value; else delete c.par; commit(); } },
      h('option', { value: '' }, 'Nothing (moves on its own)'), opts.map(x => h('option', { value: x.id, selected: c.par === x.id }, clipLabel(x) + ' · ' + ((TRACKS.find(tr => tr[0] === x.track) || [0, 0, x.track])[2]))))),
      c.par ? h('p', { class: 'hint' }, 'Rides along with "' + clipLabel(V.clips.find(x => x.id === c.par) || {}) + '". Its own motion is added on top, so it can wobble while it travels.') : null); }
  function sceneRow(c) { if (!PIC.includes(c.track)) return null;
    if (c.kind === 'scene') return h('div', { class: 'btns' }, btn('Unpack scene', () => unpackScene(c), 'Put the clips inside this scene back on the timeline, where they were'), h('span', { class: 'hint' }, (c.kids || []).length + ' clips inside. Sound inside a scene is quiet until you unpack it.'));
    return h('div', { class: 'btns' }, btn('Make a scene', () => makeScene(c), 'Fold this clip and every picture clip stacked with it into one scene clip you can move, fade and animate as one')); }
  function sceneSet(c) { let s0 = c.start, e0 = c.start + c.dur, set = new Set([c]), grew = true; const pool = V.clips.filter(x => PIC.includes(x.track));
    while (grew) { grew = false; pool.forEach(x => { if (!set.has(x) && x.start < e0 - .01 && x.start + x.dur > s0 + .01) { set.add(x); s0 = Math.min(s0, x.start); e0 = Math.max(e0, x.start + x.dur); grew = true; } }); } return { set: [...set], s0, e0 }; }
  function makeScene(c) { if (locked(c)) return; const { set, s0, e0 } = sceneSet(c); if (set.length < 2) return ctx.toast('Stack another clip above or below this one first: a scene folds clips that play at the same time.');
    if (set.some(x => tk(x.track).lock)) return ctx.toast('One of those clips is on a locked track. Unlock it first.'); const ids = new Set(set.map(x => x.id));
    const kids = set.map(x => { const k = JSON.parse(JSON.stringify(x)); k.start = +(x.start - s0).toFixed(3); delete k.grp; if (k.par && !ids.has(k.par)) delete k.par; return k; }), n = V.clips.filter(x => x.kind === 'scene').length + 1;
    const sc = { id: uid(), kind: 'scene', name: 'Scene ' + n, track: 'main', start: +s0.toFixed(3), dur: +(e0 - s0).toFixed(3), kids };
    V.clips = V.clips.filter(x => !ids.has(x.id)); V.clips.forEach(x => { if (x.par && ids.has(x.par)) x.par = sc.id; }); V.clips.push(sc); sel = sc; commit(); ctx.toast(kids.length + ' clips folded into ' + sc.name + '. Move, fade or animate it as one; "Unpack scene" brings them back.'); }
  function unpackScene(c) { if (locked(c)) return; const kids = (c.kids || []).map(k => ({ ...k, start: +(c.start + k.start).toFixed(3) })), clash = kids.some(k => V.clips.some(x => x !== c && x.track === k.track && x.start < k.start + k.dur - .01 && x.start + x.dur > k.start + .01));
    if (clash) return ctx.toast('Something else now sits where those clips go. Move it out of the way, then unpack.', { err: true });
    V.clips = V.clips.filter(x => x !== c); kids.forEach(k => V.clips.push(k)); V.clips.forEach(x => { if (x.par === c.id) delete x.par; }); sel = kids[0] || null; commit(); ctx.toast('Scene unpacked: ' + kids.length + ' clips are back on the timeline.'); }
  function fadeSel(v) { const c = sel; if (!c || locked(c)) return false; const on = !(c.fadeIn > 0 || c.fadeOut > 0), d = Number.isFinite(+v) && v !== undefined ? clamp(+v, 0, c.dur / 2) : on ? Math.min(.5, c.dur / 3) : 0; c.fadeIn = d; c.fadeOut = d; commit(); return true; }
  function speedSel(v) { const c = sel; if (!c || locked(c)) return false; if (c.kind !== 'video' && c.kind !== 'audio') { ctx.toast('Speed works on video and sound clips.'); return false; } const old = c.speed || 1, L = [.5, 1, 1.5, 2], nv = Number.isFinite(+v) && v !== undefined ? clamp(+v, .25, 4) : L[(L.indexOf(old) + 1) % L.length] || 1; c.speed = nv; c.dur = clamp(c.dur * old / nv, .3, maxDur(c)); if (nv === 1) delete c.speed; commit(); return true; }
  const exportBlob = async o => { if (ctx.mediaPacks) await ctx.mediaPacks.ready(); return exportNow(o); };
  function exportNow({ size, onProgress, bits } = {}) { return new Promise((res, rej) => { stale(); if (!V.clips.length) return rej(new Error('The video is empty.')); if (!window.MediaRecorder) return rej(new Error('This browser cannot save video.')); if (exporting) return rej(new Error('An export is already running.'));
    pause(); t = 0; graph(); render(); const [W, H] = FORMATS[V.fmt], hh = Math.round(+size); let out = cv, copy = 0;
    if (hh && hh > 0 && hh < H) { out = document.createElement('canvas'); out.height = hh - hh % 2; out.width = Math.round(W * hh / H / 2) * 2; const og = out.getContext('2d'), loopC = () => { og.drawImage(cv, 0, 0, out.width, out.height); copy = requestAnimationFrame(loopC); }; loopC(); }
    const type = pickType(), stream = out.captureStream(30); dest.stream.getAudioTracks().forEach(a => stream.addTrack(a));
    const rec = new MediaRecorder(stream, type ? { mimeType: type, videoBitsPerSecond: bits || (out.height <= 720 ? 2.5e6 : 5e6) } : {}), chunks = []; rec.ondataavailable = e => e.data.size && chunks.push(e.data);
    const iv = setInterval(() => { try { onProgress && onProgress(clamp(t / (total() || 1), 0, 1)); } catch (e) { /* the caller's meter */ } }, 250);
    exporting = { rec, cancel: false, done: () => setTimeout(() => rec.state !== 'inactive' && rec.stop(), 200) };
    rec.onstop = () => { const ex = exporting; exporting = null; clearInterval(iv); cancelAnimationFrame(copy); pause(); if (!ex || ex.cancel) return rej(new Error('The export was cancelled.')); try { onProgress && onProgress(1); } catch (e) { /* meter */ } res(new Blob(chunks, { type: rec.mimeType || type || 'video/webm' })); };
    rec.onerror = e => { exporting = null; clearInterval(iv); cancelAnimationFrame(copy); pause(); rej(e.error || new Error('The video could not be saved.')); };
    rec.start(250); play(); if (!playing) { exporting = null; clearInterval(iv); cancelAnimationFrame(copy); rej(new Error('The video could not start playing.')); } }); }
  function frameAt(sec) { stale(); if (!V.clips.length) return null; if (!playing && !exporting) { const keep = TP.busy; t = clamp(+sec || 0, 0, total()); sync(); render(); if (open) head(); void keep; } return cv; }
  const railDup = [toolBtns.select, toolBtns.razor, h('hr'), ib('text', 'Add words on top at the playhead (T)', () => addText(TEXTS[1][2])), ib('marker', 'Add a marker at the playhead (M)', addMarker)];
  rail.append(...railDup, snapBtn, micBtn);
  // A's floating tool rail (ctx.hud + ctx.tools) already offers Select, Cut, Words and Marker: this column then keeps only what it does not have.
  const slimRail = () => { const fl = !!(ctx.hud && ctx.tools && ctx.tools.list && ctx.tools.list('video').length > 1); railDup.forEach(b => { b.style.display = fl ? 'none' : ''; }); rail.classList.toggle('is-slim', fl); };
  slimRail(); bus.on('studio', id => { if (id === 'video') slimRail(); }); setTimeout(slimRail, 600);
  if (!document.getElementById('nx-vd-style')) document.head.append(h('style', { id: 'nx-vd-style' }, ':where(.vd-o2){display:inline-flex;gap:4px;align-items:center}:where(.vd-beat){position:absolute;bottom:0;width:1px;height:5px;background:currentColor;opacity:.45;pointer-events:none}:where(.vd-beat.bar){height:9px}:where(.vd-tr-box){display:grid;gap:6px}:where(.vd-tr-box textarea){min-height:88px;width:100%}'));   /* the microphone cannot be used on this platform: voice-over is an imported file, and captions can be dictated or read aloud */
  tools.append(ib('split', 'Split the clip under the playhead (S)', () => split()), ib('copy', 'Duplicate the selected clip', () => dup()), ib('trash', 'Delete the selected clip (Del). Shift+Del also closes the gap.', e => e.shiftKey ? rippleDel() : del()), h('i', { class: 'vd-sep' }), ib('undo', 'Undo', doUndo), ib('redo', 'Redo', doRedo), h('i', { class: 'vd-sep' }), kfBtn, h('span', { class: 'st-spacer' }),
    ib('zoomout', 'Show more time', () => setPps(pps / 1.4)), zoomIn, ib('zoomin', 'Show less time, bigger clips', () => setPps(pps * 1.4)), btn('Fit', () => fitTL(), 'Fit the whole video in view'));
  const magBtn = btn('Magnetic', () => { V.mag = V.mag === false ? undefined : false; if (V.mag === undefined) delete V.mag; commit(); ctx.toast(V.mag === false ? 'Magnetic timeline off: clips on the Main track stay where you put them.' : 'Magnetic timeline on: the Main track closes its gaps.'); }, 'Magnetic timeline: the Main track closes gaps by itself'), beatBtn = btn('Beats', () => { if (!V.beat && !songBpm()) return ctx.toast('Make a song in the Sound Studio first. Its beats then show here.'); V.beat = !V.beat; if (!V.beat) delete V.beat; commit(true); }, 'Show the bars of your song on the ruler and snap cuts to its beats'), grpBtn = btn('Group', () => groupSel(), 'Compound clip: group the selected clip with the clips above and below it, or ungroup it');
  tools.insertBefore(h('span', { class: 'vd-o2' }, magBtn, beatBtn, grpBtn), tools.querySelector('.st-spacer'));
  function fitTL() { setPps((tl.clientWidth - HW - 60) / Math.max(4, total())); }
  function drawTools() { hist2(); Object.entries(toolBtns).forEach(([k, b]) => { b.classList.toggle('on', tool === k); b.setAttribute('aria-pressed', String(tool === k)); }); snapBtn.classList.toggle('on', snapOn); snapBtn.setAttribute('aria-pressed', String(snapOn)); lanes.classList.toggle('razor', tool === 'razor'); if (magBtn) { magBtn.classList.toggle('on', V.mag !== false); magBtn.setAttribute('aria-pressed', String(V.mag !== false)); beatBtn.classList.toggle('on', !!V.beat); beatBtn.setAttribute('aria-pressed', String(!!V.beat)); grpBtn.textContent = sel && sel.grp ? 'Ungroup' : 'Group'; } }
  // Voice-over: the microphone cannot be used on this platform, so a recording made on the device is imported onto the Voice track at the playhead.
  const voiceIn = h('input', { type: 'file', accept: 'audio/*', hidden: true, onchange: async e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; const at = t, m = { id: uid(), name: String(f.name || 'Voice-over').replace(/\.[^.]+$/, '').slice(0, 40), kind: 'audio', dur: 4 }; m.dur = (await metaDur(attachBlob(m, f))) || 4; V.media.push(m); const c = place(m, at); c.track = 'voice'; c.start = at; commit(); ctx.toast('Your recording is on the Voice track.'); } }); root.append(voiceIn);
  function voice() { voiceIn.click(); }
  const STEPS = [.5, 1, 2, 5, 10, 15, 30, 60, 120, 300];
  function drawTL() {
    const len = Math.max(total() + 10, 30), w = HW + len * pps, step = STEPS.find(s => s * pps >= 76) || 600, minor = step / (step >= 5 ? 5 : step === 2 ? 4 : 2) * pps;
    const ruler = h('div', { class: 'vd-ruler', style: `width:${w}px;--minor:${minor}px;--hw:${HW}px` }, cornerTc, Array.from({ length: Math.floor(len / step) + 1 }, (_, i) => h('span', { style: `left:${HW + i * step * pps}px` }, tcode(i * step).slice(0, 5))),
      V.markers.map(mk => h('i', { class: 'vd-mk', style: `left:${HW + mk.t * pps}px`, title: (mk.label ? mk.label + ': m' : 'M') + 'arker at ' + tcode(mk.t) + '. Click to go there. Double-click to remove it.', onpointerdown: e => e.stopPropagation(), onclick: () => { pause(); seek(mk.t); }, ondblclick: () => { V.markers = V.markers.filter(x => x !== mk); commit(true); } })));
    { const bl = beatLen(); if (bl) { const barL = bl * 4, o = songStart(), n = Math.min(400, Math.floor((len - o) / barL)); if (barL * pps >= 14) for (let i = 0; i <= n; i++) ruler.append(h('i', { class: 'vd-beat' + (i % 4 ? '' : ' bar'), 'aria-hidden': 'true', style: `left:${HW + (o + i * barL) * pps}px` })); } }
    if (ctx.video.ruler) ctx.video.ruler(ruler, HW, pps);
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
    const m = mediaOf(c), name = c.kind === 'text' ? (c.text || c.name || 'Words') : (c.name || (m ? m.name : 'Clip')), wpx = Math.max(10, c.dur * pps), pic = c.kind === 'video' || c.kind === 'image', snd = c.kind === 'video' || c.kind === 'audio';
    let strip = null; if (pic && m && wpx > 40) { strip = h('div', { class: 'vd-strip' }); if (c.kind === 'image') { if (m.data) strip.style.backgroundImage = 'url("' + m.data + '")'; } else { const n = Math.min(30, Math.ceil(wpx / TW)); for (let i = 0; i < n; i++) { const tm = Math.round(((c.in || 0) + i * TW / pps * (c.speed || 1)) * 2) / 2, key = thumb(m, tm); strip.append(h('img', { alt: '', draggable: 'false', 'data-th': key, src: thumbs.get(key) || 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==' })); } } }
    let wv = null; if (snd && m && wpx > 16) { wv = h('canvas', { class: 'vd-wave', width: Math.min(2400, Math.round(wpx)), height: c.kind === 'video' ? 16 : 34 }); wave(wv, m, c); }
    const el = h('div', { class: 'vd-clip k-' + c.kind + (c === sel ? ' on' : ''), tabindex: '0', role: 'button', 'aria-label': name + ', ' + c.dur.toFixed(1) + ' seconds', style: `left:${HW + c.start * pps}px;width:${wpx}px` }, strip, h('span', { class: 'vd-nm' }, (c.trans ? '⧓ ' : '') + name + ((c.speed || 1) !== 1 ? ' · ' + c.speed + '×' : '') + (c.fx && c.fx.length ? ' · fx' : '') + (c.grp ? ' · group' : '')), wv,
      c.fadeIn > 0 ? h('i', { class: 'vd-fi', style: `width:${c.fadeIn * pps}px` }) : null, c.fadeOut > 0 ? h('i', { class: 'vd-fo', style: `width:${c.fadeOut * pps}px` }) : null, h('i', { class: 'vd-h l' }), h('i', { class: 'vd-h r' }));
    if (ctx.video.deco) ctx.video.deco(c, el);
    el.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); sel = c; drawAll(); } });
    el.addEventListener('pointerdown', e => {
      e.stopPropagation(); if (tk(c.track).lock || (ctx.video.guard && ctx.video.guard(c) === false)) return;
      if (tool === 'razor') { const r = lanes.getBoundingClientRect(), at = (e.clientX - r.left - HW) / pps; if (at > c.start + .15 && at < c.start + c.dur - .15) { seek(at); sel = splitAt(c, at); commit(); } return; }
      const mode = e.target.classList.contains('l') ? 'l' : e.target.classList.contains('r') ? 'r' : 'm', x0 = e.clientX, o = { start: c.start, dur: c.dur, in: c.in || 0 }, sp = c.speed || 1, v0 = VIS.includes(c.track); let moved = false;
      if (sel !== c) { sel = c; drawProps(); lanes.querySelectorAll('.vd-clip.on').forEach(x => x.classList.remove('on')); el.classList.add('on'); }
      if (tool === 'roll' || tool === 'slip' || tool === 'slide') { const r0 = el.getBoundingClientRect(), [pv, nx] = neighbours(c), left = e.clientX < r0.left + r0.width / 2, snap0 = JSON.stringify(V.clips); let did = false;
        const mv = ev => { const d = (ev.clientX - x0) / pps; if (Math.abs(ev.clientX - x0) < 3 && !did) return; did = true; dragging = true; V.clips = JSON.parse(snap0); const cc = V.clips.find(x => x.id === c.id), a = pv && V.clips.find(x => x.id === pv.id), b = nx && V.clips.find(x => x.id === nx.id); sel = cc;
          const ok = tool === 'slip' ? slipBy(cc, d) : tool === 'slide' ? slideBy(a, cc, b, d) : left ? rollBy(a, cc, d) : rollBy(cc, b, d); if (ok) { layout(); drawTL(); render(); } };
        const done = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', done); removeEventListener('pointercancel', done); dragging = false; if (did) { const now = JSON.stringify(V.clips); if (now !== snap0) commit(); else drawAll(); } };
        addEventListener('pointermove', mv); addEventListener('pointerup', done); addEventListener('pointercancel', done); return; }
      const mates = c.grp ? V.clips.filter(x => x !== c && x.grp === c.grp && x.track !== 'main').map(x => [x, x.start]) : [];
      const move = ev => { const d = (ev.clientX - x0) / pps; if (Math.abs(ev.clientX - x0) > 3) moved = true; if (!moved) return; dragging = true;
        if (mode === 'm') { const ln = [...lanes.querySelectorAll('.vd-lane')].find(L => { const r = L.getBoundingClientRect(); return ev.clientY >= r.top && ev.clientY < r.bottom; }), k2 = ln && ln.dataset.k;
          if (k2 && k2 !== c.track && !tk(k2).lock && VIS.includes(k2) === v0) { c.track = k2; ln.append(el); }
          c.start = c.track === 'main' ? o.start + d : Math.max(0, snap(o.start + d, c)); if (mates.length && c.track !== 'main') { const dd = c.start - o.start; mates.forEach(([x, s0]) => { x.start = Math.max(0, s0 + dd); }); } }
        else if (mode === 'r') { c.dur = clamp(snap(o.start + o.dur + d, c) - o.start, .3, maxDur(c)); }
        else { const lim = snd ? -o.in / sp : -1e9, dd = clamp(c.track === 'main' ? d : snap(o.start + d, c) - o.start, Math.max(lim, c.track === 'main' ? -1e9 : -o.start), o.dur - .3); c.dur = o.dur - dd; if (snd) c.in = o.in + dd * sp; if (c.track !== 'main') c.start = o.start + dd; }
        el.style.left = HW + c.start * pps + 'px'; el.style.width = Math.max(10, c.dur * pps) + 'px'; render(); };
      const up = () => { removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); dragging = false; if (moved) commit(); else hist2(); };
      addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', up);
    });
    return el;
  }
  /* O7 B: skimming. With nothing playing, the Program monitor shows the frame under the pointer as it moves over the timeline;
     the playhead stays where it is and the picture goes back when the pointer leaves. Off with V.skim === false (Shift+S). */
  skimLine = h('div', { class: 'vd-skim', 'aria-hidden': 'true', style: 'position:absolute;top:0;bottom:0;width:2px;margin-left:-1px;background:var(--warn);pointer-events:none;z-index:3;display:none' });
  function unskim() { if (skimHome == null) return; t = skimHome; skimHome = null; skimLine.style.display = 'none'; sync(); render(); }
  tl.addEventListener('pointermove', e => { if (V.skim === false || playing || exporting || dragging || e.buttons || e.pointerType === 'touch') return unskim();
    const r = lanes.getBoundingClientRect(), at = (e.clientX - r.left - HW) / pps; if (at < 0 || at > total() || e.clientY < r.top) return unskim();
    if (skimHome == null) skimHome = t; t = at; if (!skimLine.isConnected) { if (getComputedStyle(lanes).position === 'static') lanes.style.position = 'relative'; lanes.append(skimLine); }
    skimLine.style.left = (HW + at * pps) + 'px'; skimLine.style.display = 'block'; sync(); render(); });
  tl.addEventListener('pointerleave', unskim); tl.addEventListener('pointerdown', unskim, true);
  tl.addEventListener('pointerdown', e => { if (e.target === tl || e.target === lanes || e.target.classList.contains('vd-lane')) { if (sel) { sel = null; drawProps(); lanes.querySelectorAll('.vd-clip.on').forEach(x => x.classList.remove('on')); } const r = lanes.getBoundingClientRect(), at = (e.clientX - r.left - HW) / pps; if (at >= 0 && e.target.classList.contains('vd-lane')) { pause(); seek(at); } } });
  tl.addEventListener('wheel', e => { if (e.ctrlKey || e.metaKey) { e.preventDefault(); setPps(pps * (e.deltaY < 0 ? 1.15 : 1 / 1.15)); } }, { passive: false });
  function drawAll() { if (!open) return; bar(); drawMedia(); drawProps(); drawTools(); drawTL(); sync(); render(); meter(); }
  window.addEventListener('keydown', e => {
    if (!open || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return; const k = e.key.toLowerCase(), mod = e.ctrlKey || e.metaKey, onBtn = e.target.tagName === 'BUTTON';
    if (e.target.closest && (e.target.closest('[role=slider],[role=application]') || (e.target.closest('.vd-clip') && (k === 'enter' || k === ' ')))) return;   // knobs, the keyframe graph and clips handle their own keys
    if (e.target !== document.body && e.target !== document.documentElement && !root.contains(e.target)) return;                                                      // a dialog, the Copilot palette or the asset tray has the keyboard
    if ((mod || e.altKey) && !(mod && !e.altKey && ['z', 'd', 'b'].includes(k))) return;                                                                      // Ctrl/Cmd+K, S and E belong to the whole app
    if (e.key === '?' || (e.shiftKey && k === 'a')) return;                                                                                                    // shortcuts overlay and asset tray                                                                      // leave the browser's own shortcuts alone
    e.stopImmediatePropagation();
    if (k === 's' && e.shiftKey && !mod) { e.preventDefault(); V.skim = V.skim === false; unskim(); ctx.toast(V.skim === false ? 'Skimming is off.' : 'Skimming is on: point at the timeline to preview.'); } else if (k === ' ' && !onBtn) { e.preventDefault(); playing ? pause() : play(); } else if ((k === 's' && !mod) || (mod && k === 'b')) { e.preventDefault(); split(); } else if ((k === 'delete' || k === 'backspace') && !onBtn) { e.preventDefault(); e.shiftKey ? rippleDel() : del(); }
    else if (mod && k === 'z') { e.preventDefault(); e.shiftKey ? doRedo() : doUndo(); } else if (mod && k === 'd') { e.preventDefault(); dup(); }
    else if (k === 'arrowleft') { e.preventDefault(); pause(); seek(t - (e.shiftKey ? 1 : 1 / FPS)); } else if (k === 'arrowright') { e.preventDefault(); pause(); seek(t + (e.shiftKey ? 1 : 1 / FPS)); } else if (k === 'arrowup') { e.preventDefault(); jump(-1); } else if (k === 'arrowdown') { e.preventDefault(); jump(1); }
    else if (k === 'home') seek(0); else if (k === 'end') seek(total()); else if (k === 'r' && !mod) setTool('trim'); else if (k === 'q' && !mod) trimTo(false); else if (k === 'w' && !mod) trimTo(true); else if (k === 'f' && !mod) fadeSel(); else if (k === 'n' && !mod) setTool('roll'); else if (k === 'y' && !mod) setTool('slip'); else if (k === 'u' && !mod) setTool('slide'); else if (k === 'v' && !mod) setTool('select'); else if (k === 'c' && !mod) setTool('razor'); else if (k === 'm') addMarker(); else if (k === 't') addText(TEXTS[1][2]);
    else if (k === 'l') play(); else if (k === 'k') pause(); else if (k === 'j') { pause(); seek(t - 1); } else if (k === 'i' && src && src.el) { src.in = clamp(src.el.currentTime, 0, src.out - .3); drawSrc(); } else if (k === 'o' && src && src.el) { src.out = clamp(src.el.currentTime, src.in + .3, src.m.dur); drawSrc(); }
    else if (k === '=' || k === '+') setPps(pps * 1.4); else if (k === '-') setPps(pps / 1.4);
  }, true);
  ctx.openVideo = () => { if (ctx.playing && !recording) ctx.stopPlay(); if (ctx.project.video !== V || !last) load(); open = true; root.hidden = false; drawAll(); };
  ctx.closeVideo = () => { if (exporting) { exporting.cancel = true; if (exporting.rec.state !== 'inactive') exporting.rec.stop(); } if (src && src.el) src.el.pause(); pause(); open = false; root.hidden = true; };
  /* transcripts: from AI (B) or pasted by hand. Stored on the clip as an optional field; times are seconds inside the clip. */
  const clipById = id => V.clips.find(c => c.id === id) || null;
  function setTranscript(clipId, tr) { stale(); const c = clipById(clipId) || sel; if (!c) return { ok: false, note: 'Pick a clip first.' }; const ws = (tr && Array.isArray(tr.words) ? tr.words : []).slice(0, 4000).map(w => ({ w: String((w && w.w) ?? '').trim().slice(0, 40), t: +(w && w.t), d: clamp(+(w && w.d) || .3, .03, 10) })).filter(w => w.w && Number.isFinite(w.t) && w.t >= 0);
    if (!ws.length) { delete c.tr; commit(); return { ok: true, count: 0, note: 'The transcript was cleared.' }; } c.tr = { words: ws, estimated: !!(tr && tr.estimated) }; commit(); return { ok: true, count: ws.length, note: ws.length + ' words saved on the clip.' + (c.tr.estimated ? ' The timing is a guess: check it by ear.' : '') }; }
  const transcript = clipId => { stale(); const c = clipById(clipId) || sel; return c && c.tr ? { words: c.tr.words.map(w => ({ ...w })), estimated: !!c.tr.estimated, text: c.tr.words.map(w => w.w).join(' ') } : null; };
  function pasteTranscript(c, text) { const ws = String(text || '').replace(/\s+/g, ' ').trim().split(' ').filter(Boolean).slice(0, 4000); if (!ws.length) return setTranscript(c.id, null); const each = c.dur / ws.length; return setTranscript(c.id, { estimated: true, words: ws.map((w, i) => ({ w, t: +(i * each).toFixed(3), d: +(each * .9).toFixed(3) })) }); }
  function transcriptCaptions(c) { if (!c || !c.tr) return { ok: false, count: 0, note: 'This clip has no transcript yet.' }; const out = []; let cur = null; c.tr.words.forEach(w => { if (w.t >= c.dur) return; if (!cur || cur.words.length >= 7 || w.t - (cur.end) > .8) { cur = { start: c.start + w.t, words: [], end: w.t }; out.push(cur); } cur.words.push({ w: w.w, t: c.start + w.t, d: w.d }); cur.end = w.t + w.d; }); return addCaptions(out.map(x => ({ start: x.start, dur: Math.max(1.2, x.end - (x.start - c.start)), text: x.words.map(w => w.w).join(' '), words: x.words })), { style: 'karaoke' }); }
  const selInfo = () => { stale(); if (!sel) return null; const m = mediaOf(sel); return { id: sel.id, kind: sel.kind, start: sel.start, dur: sel.dur, track: sel.track, name: sel.name || (sel.kind === 'text' ? String(sel.text || 'Words').slice(0, 60) : (m ? m.name : 'Clip')), hasTranscript: !!sel.tr }; };
  ctx.video = { renamables: () => { stale(); return V.clips.slice().sort((a, b) => a.start - b.start).map(c => { const m = mediaOf(c); return { id: c.id, name: c.name || (c.kind === 'text' ? String(c.text || 'Words').split('\n')[0].slice(0, 40) : (m ? m.name : 'Clip')) }; }); },
    renameMany: (kind, map) => { stale(); let n = 0; V.clips.forEach(c => { if (map[c.id]) { c.name = String(map[c.id]).slice(0, 60); n++; } }); if (n) commit(); return n; }, selected: selInfo, setTranscript, transcript, transcriptCaptions: id => transcriptCaptions(clipById(id) || sel), addMarkers, markers: () => { stale(); return V.markers.map(m => ({ id: m.id, t: m.t, label: m.label || '' })); }, cuts: () => { stale(); return cuts(); }, exportBlob, frameAt, songStart: () => { stale(); return songStart(); }, roll: d => nudgeEdit('roll', d), slip: d => nudgeEdit('slip', d), slide: d => nudgeEdit('slide', d), group: () => groupSel(), trimStart: () => trimTo(false), trimEnd: () => trimTo(true), fade: fadeSel, speed: speedSel, fitMusic: id => fitMusic(clipById(id) || sel), clearVoice: (id, on = true) => { const c = clipById(id) || sel; if (!c) return false; if (on) c.enh = true; else delete c.enh; commit(); return true; }, duck: (on, amt) => { V.duck = { on: !!on, amt: amt || (V.duck && V.duck.amt) || .3 }; commit(); return V.duck; }, addTitles, addCaptions, summary, captionsFromScript, rippleDelete: rippleDel, undo: () => doUndo(), redo: () => doRedo(), get state() { return V; }, get t() { return t; }, get tool() { return tool; }, seek, play, pause, addTitle, addText, split, total, pickType, setTool, openSrc, useSrc, get src() { return src; }, zoom: setPps,
    // for the review pack (review.js and its modules): the edit list, redraws and files. Hooks it may set: guard(c), deco(c, el), ruler(el, HW, pps), fetchAsset(m), beforeExport()
    get sel() { return sel; }, select: c => { sel = c || null; drawAll(); }, commit, drawAll: () => drawAll(), render: () => render(), get open() { return open; }, get playing() { return playing; }, get pps() { return pps; }, HW, FORMATS, TRACKS,
    levelAt, setFormat: k => { if (!FORMATS[k] || k === V.fmt) return false; V.fmt = k; commit(); return true; }, get format() { return V.fmt; }, drawProps: () => { if (open) drawProps(); }, showTab: k => { ptab = k; if (open) drawProps(); },
    addFile: async (f, o = {}) => { const n = V.media.length; await addFiles([f]); const m = V.media.length > n && V.media[V.media.length - 1]; if (m && o.dur > 0) { m.dur = o.dur; V.clips.forEach(c => { if (c.media === m.id) c.dur = o.dur; }); commit(); } return m || null; },  /* recorded clips often report no length, so the maker passes it */ canvas: cv, root, lanes, byTrack, layout, mediaOf, place, uid, splitAt, under, kv, setMotion, getFile, attachBlob, hasFile, exportVideo, addTab: x => { xtabs.push(x); if (open) drawMedia(); }, drawMedia: () => { if (open) drawMedia(); }, snapshot: () => snapS(), restore: s => { undo.push(last); restore(s); }, file: m => { const r = R.get(m.id); return r && r.url ? fetch(r.url).then(x => x.blob()) : getFile(m.id); } };
  /* one undo for the whole app, the shared library, and the shortcut list */
  ctx.history && ctx.history.register('video', { undo: () => { doUndo(); hist(); }, redo: () => { doRedo(); hist(); }, canUndo: () => undo.length > 0, canRedo: () => redo.length > 0, ownKeys: true });
  if (ctx.tools) {
    const reg = (id, name, key, hint, icon) => ctx.tools.register(id, { name, key, kind: 'mode', group: 'time', hint, icon });
    reg('roll', 'Roll edit', 'N', 'Drag a cut between two clips: one gets longer, the other shorter.', 'M12 4v16M5 9l-2 3 2 3M19 9l2 3-2 3M8 12H3M16 12h5');
    reg('slip', 'Slip', 'Y', 'Drag inside a clip to show a different part of the file. Its place and length stay.', 'M4 7h16v10H4zM9 12h6M9 12l2-2M9 12l2 2M15 12l-2-2M15 12l-2 2');
    reg('slide', 'Slide', 'U', 'Drag a clip between its neighbours. They stretch and shrink to make room.', 'M9 7h6v10H9zM3 9v6M21 9v6M6 12H3M18 12h3');
    const mode = k => ({ ownKey: true, noSelection: true, apply: () => { setTool(k); } }), act = (fn, o) => ({ ownKey: true, apply: (target, arg) => fn(arg), ...o });
    ctx.tools.adapt('video', {
      selection: () => { if (!open || !sel) return null; const m = mediaOf(sel), el = lanes.querySelector('.vd-clip.on'); return { kind: 'clip', id: sel.id, name: sel.kind === 'text' ? (sel.text || 'Words') : (m ? m.name : 'Clip'), rect: el ? el.getBoundingClientRect() : null }; },
      current: () => tool === 'razor' ? 'cut' : tool,
      tools: { select: mode('select'), cut: mode('razor'), trim: mode('trim'), roll: mode('roll'), slip: mode('slip'), slide: mode('slide'),
        split: act(() => split(), { noSelection: true }), trimStart: act(() => trimTo(false), { noSelection: true }), trimEnd: act(() => trimTo(true), { noSelection: true }), ripple: act(() => rippleDel()), fade: act(v => fadeSel(v)), speed: act(v => speedSel(v)),
        marker: act(() => addMarker(), { noSelection: true }), duplicate: act(() => dup()), delete: act(() => del()), text: { ownKey: true, noSelection: true, apply: () => addText(TEXTS[1][2]) },
        zoomIn: { noSelection: true, apply: () => setPps(pps * 1.4) }, zoomOut: { noSelection: true, apply: () => setPps(pps / 1.4) }, fit: { noSelection: true, apply: () => fitTL() } } });
  }
  if (ctx.library) {
    ctx.library.provide('video', () => { const v = ctx.project.video; if (!v || !Array.isArray(v.clips)) return []; if (v !== V) load(); const out = [];
      if (V.clips.length) out.push({ id: 'video:frame', kind: 'image', name: 'Video frame at ' + tcode(t), main: true, thumb: () => { try { render(); } catch (e) { /* nothing to draw yet */ } return cv; }, get: async () => { render(); const c = document.createElement('canvas'); c.width = cv.width; c.height = cv.height; c.getContext('2d').drawImage(cv, 0, 0); return { canvas: c }; } });
      V.media.filter(m => m.kind === 'image' && m.data).slice(0, 24).forEach(m => out.push({ id: 'video:media:' + m.id, kind: 'image', name: m.name, thumb: m.data, get: async () => ({ url: m.data }) }));
      V.media.filter(m => (m.kind === 'audio' || m.kind === 'video') && hasFile(m)).slice(0, 12).forEach(m => out.push({ id: 'video:media:' + m.id, kind: m.kind, name: m.name, get: async () => ({ blob: await ctx.video.file(m) }) })); return out; });
    ctx.library.accept('video', { kinds: ['image', 'audio', 'video', 'text'], label: 'Video timeline', take: async item => {
      stale(); const name = String(item.name || 'Clip').slice(0, 40);
      if (item.kind === 'text') { const text = (await ctx.library.toText(item)).trim().slice(0, 200); if (!text) return { ok: false, note: 'There were no words to add.' }; const c = { id: uid(), track: 'over', kind: 'text', start: t, dur: 3, text, color: '#ffffff', bg: null, size: 56, pos: 'bottom', anim: '', fadeIn: .3, fadeOut: .3 }; V.clips.push(c); sel = c; commit(); return { note: 'The words are on the Titles track at the playhead.' }; }
      const m = { id: uid(), name, kind: item.kind, dur: 4 };
      if (item.kind === 'image') { m.data = await ctx.library.toDataURL(item, 1280); ready(m); } else { const blob = await ctx.library.toBlob(item); m.dur = (await metaDur(attachBlob(m, blob))) || 5; }
      V.media.push(m); if (item.kind === 'audio' && (item.sfx || m.dur <= 6)) { const c = place(m, t); c.track = 'voice'; c.sfx = true; commit(); return { note: name + ' is a sound effect at the playhead (Voice track) in Video.' }; }
      place(m); commit(); return { note: name + ' is on the ' + (item.kind === 'audio' ? 'Music track' : 'Main track') + ' in Video.' }; } });
  }
  if (ctx.addCommand) [['video.play', 'Play or pause', 'Space', () => { playing ? pause() : play(); }], ['video.split', 'Split the clip under the playhead', 'S', () => split()], ['video.delete', 'Delete the selected clip', 'Delete', () => del()], ['video.ripple', 'Delete and close the gap', 'Shift+Delete', () => rippleDel()], ['video.duplicate', 'Duplicate the selected clip', 'Ctrl+D', () => dup()],
    ['video.select', 'Select tool', 'V', () => setTool('select')], ['video.razor', 'Razor tool', 'C', () => setTool('razor')], ['video.text', 'Add words on top at the playhead', 'T', () => addText(TEXTS[1][2])], ['video.marker', 'Add a marker', 'M', () => addMarker()], ['video.jkl', 'Back, pause, play', 'J K L', () => { playing ? pause() : play(); }], ['video.frame', 'Step one frame', 'Left / Right', () => { pause(); seek(t + 1 / FPS); }], ['video.captions', 'Captions from my script', '', () => captionsFromScript()]]
    .forEach(([id, label, keys, run]) => ctx.addCommand({ id, label, studio: 'video', keys, run: () => { if (open) run(); } }));
}
