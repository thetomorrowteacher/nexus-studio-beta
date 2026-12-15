// Nexus Studio — 5. quick tools in Video, the jobs people open CapCut, VEED and Opus Clip for, all running in the browser:
//   Words:   auto captions (Whisper, or the script, or typed words), caption styles, translation, .srt file
//   Timing:  cut the silences, beat markers from the music, cuts on the beat, speed ramps, freeze frame, long video to a short
//   Picture: auto reframe to a tall phone video, picture-in-picture and side by side, background removal (an effect), safe zones
//   Sound:   voice clean-up (rumble, hiss and level), screen recording
// Every tool is one undo step, works on the selected clip (or the obvious one) and tells you what it did.
import { h } from './ui.js';

const TRANSFORMERS = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.7.6';
const VISION = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.21';
const SEG_MODEL = 'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite';
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const STYLES = { clean: ['Clean', '#ffffff', 52, 'pop'], bold: ['Bold yellow', '#ffe14d', 64, 'pop'], quiet: ['Quiet', '#e8eefc', 44, ''], brand: ['Brand colour', null, 58, 'rise'] };
const LANGS = ['Spanish', 'French', 'Thai', 'Chinese', 'Japanese', 'Korean', 'Arabic', 'Hindi', 'Portuguese', 'German', 'Vietnamese', 'Indonesian'];

export function initQuick(ctx) {
  const R = ctx.review, v = () => ctx.video, V = () => ctx.video.state;
  const toast = (m, o) => ctx.toast(m, o);
  const busyBox = h('div', { id: 'rv-busy', class: 'rv-ui', hidden: true, role: 'status' }); document.body.append(busyBox);
  const busy = msg => { busyBox.hidden = !msg; busyBox.textContent = msg || ''; };
  const canEdit = () => { if (R.can && !R.can('edit')) { toast('Only Editors can change the video in this session.'); return false; } return true; };
  const hasSound = c => c && (c.kind === 'video' || c.kind === 'audio');
  const pick = (test, what) => { const s = v().sel; if (s && test(s)) return s; const c = V().clips.filter(test).sort((a, b) => a.start - b.start)[0]; if (!c) toast('Add ' + what + ' first.'); return c || null; };

  /* ---------- sound from clips ---------- */
  const decoded = new Map();
  async function bufferOf(m) {
    if (decoded.has(m.id)) return decoded.get(m.id);
    const b = await v().file(m); if (!b) throw new Error('The file for ' + (m.name || 'this clip') + ' is not on this device.');
    const ac = new (window.AudioContext || window.webkitAudioContext)(); try { const buf = await ac.decodeAudioData(await b.arrayBuffer()); decoded.set(m.id, buf); return buf; } finally { ac.close(); }
  }
  // the part of a clip's sound that plays on the timeline, as mono samples at `rate`
  async function clipPCM(c, rate) {
    const m = v().mediaOf(c), buf = await bufferOf(m), sp = c.speed || 1, a = c.in || 0, len = Math.min(c.dur * sp, buf.duration - a);
    if (len <= 0) return new Float32Array(0);
    const oc = new OfflineAudioContext(1, Math.max(1, Math.ceil(len * rate)), rate), s = oc.createBufferSource(); s.buffer = buf; s.connect(oc.destination); s.start(0, a, len);
    return (await oc.startRendering()).getChannelData(0);
  }
  const rmsFrames = (pcm, rate, step = .05) => { const n = Math.max(1, Math.round(rate * step)), out = []; for (let i = 0; i < pcm.length; i += n) { let s = 0; const e = Math.min(pcm.length, i + n); for (let j = i; j < e; j++) s += pcm[j] * pcm[j]; out.push(Math.sqrt(s / Math.max(1, e - i))); } return out; };

  /* ================= WORDS ================= */
  let asr = null;
  async function whisper() {
    if (asr) return asr;
    busy('Loading the speech-to-text model (about 40 MB, once)…');
    const T = await import(TRANSFORMERS);
    asr = await T.pipeline('automatic-speech-recognition', 'onnx-community/whisper-base', { dtype: 'q8', progress_callback: p => { if (p.status === 'progress' && p.progress) busy('Loading the speech-to-text model… ' + Math.round(p.progress) + '%'); } });
    return asr;
  }
  const speechClips = () => { const s = v().sel; if (hasSound(s)) return [s]; return V().clips.filter(c => (c.track === 'voice' && c.kind === 'audio') || (c.track === 'main' && c.kind === 'video')).sort((a, b) => a.start - b.start); };
  // break long lines into caption-sized pieces, sharing out the time
  const pieces = (text, a, b, max = 6) => { const w = text.trim().split(/\s+/).filter(Boolean); if (!w.length) return []; const n = Math.ceil(w.length / max), out = []; for (let i = 0; i < n; i++) { const part = w.slice(i * max, (i + 1) * max); out.push({ text: part.join(' '), a: a + (b - a) * i / n, b: a + (b - a) * (i + 1) / n }); } return out; };
  function placeCaptions(lines, style) {
    const st = STYLES[style] || STYLES.clean, brand = (R.data.brand && R.data.brand.colors) || [];
    V().clips = V().clips.filter(c => !c.cap);
    lines.forEach(l => { const dur = Math.max(.4, l.b - l.a); V().clips.push({ id: v().uid(), track: 'over', kind: 'text', cap: true, start: +l.a.toFixed(2), dur: +dur.toFixed(2), text: l.text, color: st[1] || brand[0] || '#00d4ff', bg: null, size: st[2], pos: 'bottom', anim: st[3], fadeIn: 0, fadeOut: 0 }); });
    v().commit(); toast(lines.length + ' captions are on the Titles track. Click one to fix a word.');
  }
  async function autoCaptions(style) {
    if (!canEdit()) return; const clips = speechClips(); if (!clips.length) return toast('Add a video or a voice recording first.');
    let lines = [];
    try {
      const run = await whisper();
      for (let i = 0; i < clips.length; i++) {
        const c = clips[i]; busy('Listening to clip ' + (i + 1) + ' of ' + clips.length + '…');
        const pcm = await clipPCM(c, 16000); if (pcm.length < 8000) continue;
        const r = await run(pcm, { return_timestamps: true, chunk_length_s: 30, stride_length_s: 5 });
        const sp = c.speed || 1; (r.chunks || [{ text: r.text, timestamp: [0, pcm.length / 16000] }]).forEach(ch => { const [a, b] = ch.timestamp; lines.push(...pieces(ch.text || '', c.start + (a || 0) / sp, c.start + (b == null ? c.dur * sp : b) / sp)); });
      }
      busy(); if (!lines.length) return toast('No speech was heard. You can type the words instead.');
      placeCaptions(lines, style);
    } catch (e) { busy(); console.warn('captions', e); typedCaptions(style, 'Speech-to-text could not run here (' + ((e && e.message) || 'blocked') + '). Use the words from your script, or type them:'); }
  }
  // fallback: words from the Script studio (its dialogue) or typed, spread over the speech in the clips
  function typedCaptions(style, why) {
    const S = ctx.project.script, dia = S && Array.isArray(S.lines) ? S.lines.filter(l => l.type === 'dialogue').map(l => l.text).join('\n') : '';
    const ta = h('textarea', { class: 'rv-ta', rows: 7, 'aria-label': 'Caption words, one line per caption' }); ta.value = dia;
    R.modal('Captions from words', h('p', { class: 'hint' }, why || 'One line per caption. They are spread over the speaking clips; adjust timings on the timeline.'), ta,
      h('div', { class: 'btns' }, h('button', { class: 'primary', onclick: () => {
        const ls = ta.value.split('\n').map(x => x.trim()).filter(Boolean); if (!ls.length) return toast('Type some words first.');
        const cs = V().clips.filter(c => (c.track === 'voice' && c.kind === 'audio') || (c.track === 'main' && c.kind === 'video')), a = cs.length ? cs[0].start : 0, b = cs.length ? Math.max(...cs.map(c => c.start + c.dur)) : Math.max(3, v().total()), wc = ls.map(l => l.split(/\s+/).length), tot = wc.reduce((x, y) => x + y, 0);
        let t = a; const out = ls.map((l, i) => { const d = (b - a) * wc[i] / tot, o = { text: l, a: t, b: t + d }; t += d; return o; }); ctx.closeModal(); placeCaptions(out, style);
      } }, 'Place captions')));
  }
  function captionStyle(style) { const st = STYLES[style], brand = (R.data.brand && R.data.brand.colors) || [], cs = V().clips.filter(c => c.cap); if (!cs.length) return toast('Make captions first.'); cs.forEach(c => { c.color = st[1] || brand[0] || '#00d4ff'; c.size = st[2]; c.anim = st[3]; }); v().commit(); toast('Captions are now ' + st[0] + '.'); }
  async function translate(lang) {
    if (!canEdit()) return; const cs = V().clips.filter(c => c.cap).sort((a, b) => a.start - b.start); if (!cs.length) return toast('Make captions first.');
    const s = await R.use('sample'); if (!s) return toast('Translation needs Claude, which is not available in this view.');
    busy('Translating ' + cs.length + ' captions into ' + lang + '…');
    try {
      const r = await s(`Translate each caption into ${lang} for on-screen video subtitles. Keep each one short and natural. Reply with ONLY a JSON array of strings, the same length and order.\n${JSON.stringify(cs.map(c => c.text))}`, { modelTier: 'fast', cache: false });
      const txt = typeof r === 'string' ? r : (r && r.text) || ''; const arr = JSON.parse((txt.match(/\[[\s\S]*\]/) || ['[]'])[0]);
      if (!Array.isArray(arr) || arr.length !== cs.length) throw new Error('mismatch');
      cs.forEach((c, i) => { c.text = String(arr[i] || c.text).slice(0, 160); c.lang = lang; }); v().commit(); toast('Captions are in ' + lang + '. Undo brings the original back.');
    } catch (e) { toast('The translation did not come back right. Try again.'); } finally { busy(); }
  }
  function srt() {
    const cs = V().clips.filter(c => c.cap || (c.kind === 'text' && !c.gen && c.track !== 'main')).sort((a, b) => a.start - b.start); if (!cs.length) return toast('Make captions first.');
    const ts = x => { const ms = Math.round(x * 1000), p = (n, l = 2) => String(n).padStart(l, '0'); return `${p(Math.floor(ms / 3600000))}:${p(Math.floor(ms / 60000) % 60)}:${p(Math.floor(ms / 1000) % 60)},${p(ms % 1000, 3)}`; };
    const body = cs.map((c, i) => `${i + 1}\n${ts(c.start)} --> ${ts(c.start + c.dur)}\n${c.text}\n`).join('\n');
    ctx.download('captions.srt', new Blob([body], { type: 'text/plain' })).then(ok => ok && toast('captions.srt is saved. Upload it with your video on YouTube or Instagram.'));
  }

  /* ================= TIMING ================= */
  // remove the quiet parts of a clip: it becomes several clips back to back, and later clips on its track move up
  async function cutSilence() {
    if (!canEdit()) return; const c = pick(hasSound, 'a video or sound clip'); if (!c) return;
    busy('Listening for silences…');
    try {
      const rate = 8000, pcm = await clipPCM(c, rate), fr = rmsFrames(pcm, rate, .05), peak = Math.max(1e-4, ...fr), thr = peak * .06, sp = c.speed || 1;
      const keep = []; let s = null, quiet = 0;
      fr.forEach((x, i) => { if (x > thr) { if (s == null) s = i; quiet = 0; } else if (s != null && ++quiet > 12) { keep.push([s, i - quiet + 3]); s = null; quiet = 0; } });
      if (s != null) keep.push([s, fr.length]);
      const parts = keep.map(([a, b]) => [Math.max(0, a * .05 - .12), Math.min(c.dur * sp, b * .05 + .12)]).filter(([a, b]) => b - a > .25);
      const merged = []; parts.forEach(p => { const l = merged[merged.length - 1]; if (l && p[0] - l[1] < .2) l[1] = p[1]; else merged.push(p.slice()); });
      const kept = merged.reduce((x, [a, b]) => x + (b - a), 0) / sp, cut = c.dur - kept;
      if (!merged.length || cut < .3) { busy(); return toast('No long silences in this clip.'); }
      let at = c.start; const base = JSON.parse(JSON.stringify(c)), news = merged.map(([a, b]) => { const n = { ...JSON.parse(JSON.stringify(base)), id: v().uid(), start: +at.toFixed(3), in: (base.in || 0) + a, dur: +((b - a) / sp).toFixed(3), fadeIn: 0, fadeOut: 0, trans: '' }; delete n.kf; at += n.dur; return n; });
      V().clips.forEach(x => { if (x !== c && x.track === c.track && x.start >= c.start + c.dur - .01) x.start = +(x.start - cut).toFixed(3); });
      V().clips.splice(V().clips.indexOf(c), 1, ...news); v().select(null); v().commit();
      toast('Cut ' + cut.toFixed(1) + ' seconds of silence in ' + (news.length - 1) + ' places. Clips after it on the same track moved up.');
    } catch (e) { toast((e && e.message) || 'Could not read the sound.'); } finally { busy(); }
  }
  // beats: energy jumps in the music, kept on a steady tempo, shown as markers you can snap to
  async function beats() {
    if (!canEdit()) return; const c = pick(x => x.kind === 'audio' && (x.track === 'audio' || x.track === 'voice'), 'music on the Music track'); if (!c) return;
    busy('Finding the beat…');
    try {
      const rate = 11025, pcm = await clipPCM(c, rate), hop = .01, fr = rmsFrames(pcm, rate, hop), flux = fr.map((x, i) => Math.max(0, x - (fr[i - 1] || 0)));
      // tempo: the strongest repeat between 70 and 180 beats a minute
      let best = 0, lag = 50; for (let L = Math.round(60 / 180 / hop); L <= Math.round(60 / 70 / hop); L++) { let s = 0; for (let i = L; i < flux.length; i++) s += flux[i] * flux[i - L]; if (s > best) { best = s; lag = L; } }
      let ph = 0, pb = -1; for (let p = 0; p < lag; p++) { let s = 0; for (let i = p; i < flux.length; i += lag) s += flux[i]; if (s > pb) { pb = s; ph = p; } }
      const sp = c.speed || 1, bpm = Math.round(60 / (lag * hop) * sp);
      V().markers = V().markers.filter(m => !m.beat);
      for (let i = ph; i < flux.length; i += lag) { const t = c.start + i * hop / sp; if (t <= c.start + c.dur) V().markers.push({ id: v().uid(), t: +t.toFixed(2), beat: true }); }
      v().commit(true); toast('About ' + bpm + ' beats a minute. Beat markers are on the ruler; clips snap to them. Try Cut on the beat.');
    } catch (e) { toast((e && e.message) || 'Could not read the music.'); } finally { busy(); }
  }
  function cutOnBeat() {
    if (!canEdit()) return; const bt = V().markers.filter(m => m.beat).map(m => m.t).sort((a, b) => a - b); if (bt.length < 2) return toast('Find the beat first.');
    const main = V().clips.filter(c => c.track === 'main').sort((a, b) => a.start - b.start); if (main.length < 2) return toast('Put two or more clips on the Main track.');
    let at = main[0].start, n = 0;
    main.forEach(c => { const want = at + c.dur, room = (c.kind === 'video' ? (((v().mediaOf(c) || {}).dur || 600) - (c.in || 0)) / (c.speed || 1) : 600); let end = bt.reduce((b, x) => x > at + .4 && x <= at + room && (b == null || Math.abs(x - want) < Math.abs(b - want)) ? x : b, null); if (end == null) end = want; if (end - at > room) end = at + room; c.start = +at.toFixed(3); c.dur = +(end - at).toFixed(3); at = end; n++; });
    v().commit(); toast(n + ' clips now change on the beat.');
  }
  // speed ramps: the clip is split into parts with stepped speeds (the sound follows; mute it for big ramps)
  const RAMPS = { hero: ['Hero', [[.35, 1], [.3, .3], [.35, 1]]], bullet: ['Bullet time', [[.25, 2], [.5, .25], [.25, 2]]], flashin: ['Flash in', [[.3, 3], [.7, 1]]], flashout: ['Flash out', [[.7, 1], [.3, 3]]], montage: ['Montage', [[.25, 2], [.25, .5], [.25, 2], [.25, .5]]] };
  function ramp(key) {
    if (!canEdit()) return; const c = pick(x => x.kind === 'video', 'a video clip'); if (!c) return;
    const [nm, steps] = RAMPS[key], src = c.dur * (c.speed || 1), base = JSON.parse(JSON.stringify(c)); let at = c.start, inP = base.in || 0;
    const news = steps.map(([f, s]) => { const part = src * f, n = { ...JSON.parse(JSON.stringify(base)), id: v().uid(), start: +at.toFixed(3), in: inP, speed: s, dur: +(part / s).toFixed(3), fadeIn: 0, fadeOut: 0, trans: '' }; delete n.kf; inP += part; at += n.dur; return n; });
    const delta = at - (c.start + c.dur); V().clips.forEach(x => { if (x !== c && x.track === c.track && x.start >= c.start + c.dur - .01) x.start = +(x.start + delta).toFixed(3); });
    V().clips.splice(V().clips.indexOf(c), 1, ...news); v().select(news[0]); v().commit(); toast(nm + ' ramp done: ' + news.length + ' parts. Undo puts the clip back.');
  }
  // freeze frame: the picture under the playhead held for two seconds
  async function freeze() {
    if (!canEdit()) return; const t = v().t, c = v().under(t, 'main'); if (!c || c.kind !== 'video') return toast('Put the playhead over a video clip on the Main track.');
    const b = await v().file(v().mediaOf(c)); if (!b) return toast('That clip\'s file is not on this device.');
    busy('Grabbing the frame…');
    try {
      const url = URL.createObjectURL(b), el = document.createElement('video'); el.muted = true; el.src = url; await new Promise((res, rej) => { el.onloadeddata = res; el.onerror = rej; });
      el.currentTime = (c.in || 0) + (t - c.start) * (c.speed || 1); await new Promise(res => { el.onseeked = res; });
      const cv = document.createElement('canvas'), k = Math.min(1, 1280 / el.videoWidth); cv.width = Math.round(el.videoWidth * k); cv.height = Math.round(el.videoHeight * k); cv.getContext('2d').drawImage(el, 0, 0, cv.width, cv.height); URL.revokeObjectURL(url);
      v().splitAt(c, t);
      const n0 = V().clips.length; ctx.videoAdd({ kind: 'image', data: cv.toDataURL('image/jpeg', .9), name: 'Freeze frame', dur: 2 });   // videoAdd loads the picture
      const f = V().clips[n0]; if (f) { f.track = 'main'; f.start = t - .0005; f.dur = 2; }   // the Main track closes up around it, like an insert
      v().commit(); toast('A two-second freeze frame is in.');
    } catch (e) { toast('Could not grab that frame.'); } finally { busy(); }
  }
  // long video to a short: Claude picks the strongest stretch from the captions; everything else is trimmed away
  async function highlight(secs) {
    if (!canEdit()) return; const cs = V().clips.filter(c => c.cap).sort((a, b) => a.start - b.start); if (cs.length < 4) return toast('Make captions first: the short is chosen from what is said.');
    const s = await R.use('sample'); if (!s) return toast('This needs Claude, which is not available in this view.');
    busy('Choosing the best ' + secs + ' seconds…');
    try {
      const lines = cs.map(c => `[${c.start.toFixed(1)}-${(c.start + c.dur).toFixed(1)}] ${c.text}`).join('\n');
      const r = await s(`From this video transcript, choose the single strongest continuous stretch of about ${secs} seconds for a short social video: a clear hook at the start and a complete thought. Reply with ONLY JSON {"start":seconds,"end":seconds,"why":"one short sentence"}.\n${lines}`, { modelTier: 'fast', cache: false });
      const txt = typeof r === 'string' ? r : (r && r.text) || '', j = JSON.parse((txt.match(/\{[\s\S]*\}/) || ['{}'])[0]); busy();
      const a = clamp(+j.start || 0, 0, v().total()), b = clamp(+j.end || a + secs, a + 3, v().total()); if (!(b > a)) throw 0;
      R.modal('Make a short', h('p', null, 'Keep ' + R.tc(a) + ' to ' + R.tc(b) + ' (' + Math.round(b - a) + ' s) and trim the rest away?'), h('p', { class: 'hint' }, String(j.why || '')),
        h('div', { class: 'btns' }, h('button', { onclick: () => { ctx.closeModal(); v().seek(a); } }, 'Just show me'),
          h('button', { class: 'primary', onclick: () => { ctx.closeModal(); keepRange(a, b); } }, 'Make the short')));
    } catch (e) { busy(); toast('Could not choose a stretch. Try again.'); }
  }
  async function keepRange(a, b) {
    if (R.versions && R.versions.auto) try { await Promise.race([R.versions.auto('video'), new Promise(r => setTimeout(r, 1500))]); } catch (e) { /* history is a bonus */ }
    const out = []; V().clips.forEach(c => { const e = c.start + c.dur; if (e <= a || c.start >= b) return; let x = c; if (x.start < a) x = v().splitAt(x, a); if (x.start + x.dur > b) v().splitAt(x, b); });
    V().clips = V().clips.filter(c => c.start >= a - .001 && c.start + c.dur <= b + .001); V().clips.forEach(c => { c.start = +(c.start - a).toFixed(3); out.push(c); });
    V().markers = V().markers.filter(m => m.t >= a && m.t <= b).map(m => ({ ...m, t: +(m.t - a).toFixed(2) })); v().seek(0); v().commit(); toast('Your short is ' + Math.round(b - a) + ' seconds. Undo brings the whole video back.');
  }

  /* ================= PICTURE ================= */
  // auto reframe: switch to the tall shape and let each video clip follow where the movement is
  async function reframe() {
    if (!canEdit()) return; const clips = V().clips.filter(c => c.kind === 'video' && (c.track === 'main' || c.track === 'over' || c.track === 'over2')); if (!clips.length) return toast('Add a video clip first.');
    V().fmt = '9:16'; const [W, H] = v().FORMATS['9:16']; let done = 0;
    for (const c of clips) {
      busy('Following the action in clip ' + (++done) + ' of ' + clips.length + '…');
      const b = await v().file(v().mediaOf(c)); if (!b) continue;
      const url = URL.createObjectURL(b), el = document.createElement('video'); el.muted = true; el.src = url;
      try { await new Promise((res, rej) => { el.onloadeddata = res; el.onerror = rej; }); } catch (e) { URL.revokeObjectURL(url); continue; }
      const vw = el.videoWidth, vh = el.videoHeight, k = Math.max(W / vw, H / vh), dw = vw * k, lim = Math.max(0, (dw - W) / 2 / W); if (lim < .01) { URL.revokeObjectURL(url); continue; }
      const sw = 96, sh = Math.max(1, Math.round(96 * vh / vw)), cv = document.createElement('canvas'); cv.width = sw; cv.height = sh; const g = cv.getContext('2d', { willReadFrequently: true });
      const sp = c.speed || 1, n = Math.min(40, Math.max(2, Math.ceil(c.dur * 2))), keys = []; let prev = null, sm = .5;
      for (let i = 0; i < n; i++) {
        const tc = c.dur * i / (n - 1); el.currentTime = Math.min((c.in || 0) + tc * sp, el.duration - .05); await new Promise(res => { el.onseeked = res; });
        g.drawImage(el, 0, 0, sw, sh); const d = g.getImageData(0, 0, sw, sh).data, lum = new Float32Array(sw * sh); for (let p = 0; p < lum.length; p++) lum[p] = d[p * 4] * .3 + d[p * 4 + 1] * .59 + d[p * 4 + 2] * .11;
        let sx = 0, sw2 = 0; if (prev) for (let y = 0; y < sh; y++) for (let x = 0; x < sw; x++) { const q = y * sw + x, m = Math.abs(lum[q] - prev[q]); if (m > 18) { sx += x * m; sw2 += m; } }
        // with no movement, lean to the brightest middle (usually a face or the subject)
        const fx = sw2 > 50 ? sx / sw2 / sw : sm; sm = sm * .6 + fx * .4; prev = lum;
        keys.push([+tc.toFixed(2), +clamp((.5 - sm) * dw / W, -lim, lim).toFixed(3)]);
      }
      URL.revokeObjectURL(url); c.kf = c.kf || {}; c.kf.x = keys;
    }
    busy(); v().commit(); toast('Now a tall phone video. Each clip follows the action; drag the Across keyframes to fix a moment.');
  }
  function pip(kind) {
    if (!canEdit()) return; const c = pick(x => (x.kind === 'video' || x.kind === 'image') && x.track !== 'main', 'a clip on an overlay track (V2 or V3)'); if (!c) return;
    const [W, H] = v().FORMATS[V().fmt]; c.kf = c.kf || {}; ['x', 'y', 'scale'].forEach(k => delete c.kf[k]); c.m = c.m || {};
    if (kind === 'corner') { c.m.scale = .32; c.m.x = .32; c.m.y = -.3; }
    else if (kind === 'side') { c.m.scale = .5; c.m.x = W >= H ? .25 : 0; c.m.y = W >= H ? 0 : .25; const main = v().under(c.start + .01, 'main'); if (main) { main.m = main.m || {}; main.m.scale = .5; main.m.x = W >= H ? -.25 : 0; main.m.y = W >= H ? 0 : -.25; } }
    else { c.m.scale = 1; c.m.x = 0; c.m.y = 0; }
    v().commit(); toast(kind === 'corner' ? 'Picture-in-picture: the clip sits in the corner.' : kind === 'side' ? 'Side by side with the Main clip under it.' : 'Back to full frame.');
  }
  function removeBg() { if (!canEdit()) return; const c = pick(x => x.kind === 'video' || x.kind === 'image', 'a video or picture clip'); if (!c) return; c.fx = (ctx.fx ? ctx.fx.normSlots(c.fx) : c.fx || []); if (!c.fx.some(s => s.type === 'bgremove')) c.fx.push(ctx.fx.slotOf('bgremove')); v().commit(); toast('Background removal is on (Effects). The first time, the model takes a few seconds to load. Put the clip on V2 over a new background.'); }
  // the effect itself: MediaPipe's selfie segmenter on each frame, in the browser
  let seg = null, segLoading = false, segFailed = false, lastTs = 0;
  async function loadSeg() {
    if (seg || segLoading || segFailed) return; segLoading = true;
    try { const M = await import(VISION + '/vision_bundle.mjs'), fs = await M.FilesetResolver.forVisionTasks(VISION + '/wasm'); seg = await M.ImageSegmenter.createFromOptions(fs, { baseOptions: { modelAssetPath: SEG_MODEL, delegate: 'GPU' }, runningMode: 'VIDEO', outputConfidenceMasks: true, outputCategoryMask: false }); R.redrawVideo(); }
    catch (e) { segFailed = true; console.warn('segmenter', e); toast('Background removal could not load here. The clip shows as it is.'); } finally { segLoading = false; }
  }
  ctx.plugins.register('video', { id: 'bgremove', name: 'Remove background', cat: 'Keying', about: 'Finds the person and makes everything else see-through, no green screen needed. Runs in the browser.', params: [{ k: 'cut', l: 'Edge', min: .1, max: .9, d: .5, step: .01, u: '' }, { k: 'soft', l: 'Soft edge', min: 0, max: .4, d: .12, step: .01, u: '' }],
    px: (g, p, W, H) => {
      if (!seg) { loadSeg(); return; }
      let res; try { lastTs = Math.max(lastTs + 1, Math.round(performance.now())); res = seg.segmentForVideo(g.canvas, lastTs); } catch (e) { return; }
      try { const m = res.confidenceMasks && res.confidenceMasks[0]; if (!m) return; const a = m.getAsFloat32Array(), mw = m.width, mh = m.height, im = g.getImageData(0, 0, W, H), d = im.data, lo = p.cut - p.soft / 2, hi = p.cut + p.soft / 2 + 1e-4;
        for (let y = 0; y < H; y++) { const my = Math.min(mh - 1, (y * mh / H) | 0); for (let x = 0; x < W; x++) { const q = a[my * mw + Math.min(mw - 1, (x * mw / W) | 0)], al = clamp((q - lo) / (hi - lo), 0, 1), i = (y * W + x) * 4 + 3; d[i] = d[i] * al; } }
        g.putImageData(im, 0, 0); } finally { try { res.close && res.close(); } catch (e) { /* fine */ } }
    } });
  // safe zones: where Reels, TikTok and Shorts put their buttons and captions
  const zone = h('div', { id: 'rv-safe', class: 'rv-ui', hidden: true, 'aria-hidden': 'true' }, h('i', { class: 'top' }), h('i', { class: 'bot' }), h('i', { class: 'side' }), h('span', null, 'Safe zone: keep words inside the clear area'));
  function placeZone() { if (zone.hidden) return; const cv = v().canvas, r = cv.getBoundingClientRect(); if (!r.width || !v().open) { zone.style.display = 'none'; return; } zone.style.display = ''; Object.assign(zone.style, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' }); requestAnimationFrame(placeZone); }
  function safeZones() { if (!zone.isConnected) document.body.append(zone); zone.hidden = !zone.hidden; if (!zone.hidden) { if (V().fmt !== '9:16') toast('Safe zones matter most for tall phone video (9:16).'); placeZone(); } }

  /* ================= SOUND ================= */
  async function cleanVoice() {
    if (!canEdit()) return; const c = pick(hasSound, 'a video or voice clip'); if (!c) return;
    busy('Cleaning up the voice…');
    try {
      const rate = 44100, pcm = await clipPCM(c, rate), len = pcm.length; if (!len) throw new Error('This clip has no sound.');
      const oc = new OfflineAudioContext(1, len, rate), b = oc.createBuffer(1, len, rate); b.copyToChannel(pcm, 0);
      const s = oc.createBufferSource(); s.buffer = b;
      const hp = oc.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 85;                 // rumble and handling noise
      const hum = oc.createBiquadFilter(); hum.type = 'notch'; hum.frequency.value = 50; hum.Q.value = 8;
      const lp = oc.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 11000;                // hiss
      const pres = oc.createBiquadFilter(); pres.type = 'peaking'; pres.frequency.value = 3200; pres.gain.value = 3; pres.Q.value = .9;  // clarity
      const cp = oc.createDynamicsCompressor(); cp.threshold.value = -26; cp.ratio.value = 4; cp.attack.value = .004; cp.release.value = .2;
      s.connect(hp).connect(hum).connect(lp).connect(pres).connect(cp).connect(oc.destination); s.start();
      const out = (await oc.startRendering()).getChannelData(0);
      // a soft gate for the room noise between words, then level to -1 dB
      const fr = rmsFrames(out, rate, .02), pk = Math.max(1e-4, ...fr), gate = pk * .05, n = Math.round(rate * .02); let gl = 1, mx = 0;
      for (let f = 0; f < fr.length; f++) { const want = fr[f] > gate ? 1 : .15; for (let i = f * n; i < Math.min(len, (f + 1) * n); i++) { gl += (want - gl) * .004; out[i] *= gl; } }
      for (let i = 0; i < len; i++) mx = Math.max(mx, Math.abs(out[i])); const k = mx > 0 ? .89 / mx : 1; for (let i = 0; i < len; i++) out[i] *= k;
      const wav = toWav(out, rate), m = { id: v().uid(), name: 'Clean voice · ' + ((v().mediaOf(c) || {}).name || 'clip'), kind: 'audio', dur: len / rate };
      v().attachBlob(m, wav); V().media.push(m); c.vol = 0;
      V().clips.push({ id: v().uid(), track: 'voice', kind: 'audio', media: m.id, start: c.start, dur: c.dur, in: 0, fadeIn: 0, fadeOut: 0, vol: 1 });
      v().commit(); toast('The cleaned voice is on the Voice track, and the original clip is muted.');
    } catch (e) { toast((e && e.message) || 'Could not clean that sound.'); } finally { busy(); }
  }
  function toWav(f, rate) { const b = new ArrayBuffer(44 + f.length * 2), d = new DataView(b), w = (o, s) => [...s].forEach((ch, i) => d.setUint8(o + i, ch.charCodeAt(0)));
    w(0, 'RIFF'); d.setUint32(4, 36 + f.length * 2, true); w(8, 'WAVE'); w(12, 'fmt '); d.setUint32(16, 16, true); d.setUint16(20, 1, true); d.setUint16(22, 1, true); d.setUint32(24, rate, true); d.setUint32(28, rate * 2, true); d.setUint16(32, 2, true); d.setUint16(34, 16, true); w(36, 'data'); d.setUint32(40, f.length * 2, true);
    for (let i = 0; i < f.length; i++) d.setInt16(44 + i * 2, clamp(f[i], -1, 1) * 32767, true); return new Blob([b], { type: 'audio/wav' }); }
  async function screenRec() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getDisplayMedia) return toast('This browser cannot record the screen. Try Chrome or Edge on a computer.');
    let st; try { st = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 30 }, audio: true }); } catch (e) { return toast('Screen recording was cancelled.'); }
    try { const mic = await navigator.mediaDevices.getUserMedia({ audio: true }); mic.getAudioTracks().forEach(t => st.addTrack(t)); } catch (e) { /* no microphone: screen only */ }
    const type = ['video/webm;codecs=vp9,opus', 'video/webm', 'video/mp4'].find(t => MediaRecorder.isTypeSupported(t)) || '', rec = new MediaRecorder(st, { mimeType: type }), parts = [], t0 = performance.now();
    const pill = h('button', { id: 'rv-recpill', class: 'rv-ui', onclick: () => rec.state !== 'inactive' && rec.stop() }, '● Recording the screen · Stop'); document.body.append(pill);
    rec.ondataavailable = e => e.data.size && parts.push(e.data);
    rec.onstop = () => { pill.remove(); st.getTracks().forEach(t => t.stop()); ctx.videoAdd({ kind: 'video', blob: new Blob(parts, { type: (type || 'video/webm').split(';')[0] }), name: 'Screen recording', dur: Math.max(.5, (performance.now() - t0) / 1000) }); };
    st.getVideoTracks()[0].addEventListener('ended', () => rec.state !== 'inactive' && rec.stop()); rec.start(1000); toast('Recording. Stop with the red button or the browser\'s Stop sharing.');
  }

  /* ---------- the Quick tools panel ---------- */
  const tool = (label, about, fn) => h('button', { class: 'rv-tool', onclick: () => { ctx.closeModal(); fn(); } }, h('b', null, label), h('span', null, about));
  const sel = (label, opts, fn) => { const s = h('select', { 'aria-label': label }, opts.map(([v2, l]) => h('option', { value: v2 }, l))); return h('div', { class: 'rv-tool rv-pick' }, h('b', null, label), h('div', { class: 'btns' }, s, h('button', { class: 'rv-mini', onclick: () => { ctx.closeModal(); fn(s.value); } }, 'Go'))); };
  const group = (t, ...kids) => h('section', { class: 'rv-grp' }, h('h4', null, t), h('div', { class: 'rv-tools' }, ...kids));
  // the tool list: in Video's left panel (the Tools tab) and as a window (R.quick.open)
  function groups() {
    const n = V().clips.filter(c => c.cap).length, styles = Object.entries(STYLES).map(([k, s]) => [k, s[0]]);
    return [
      group('Words',
        sel('Auto captions', styles, autoCaptions),
        tool('Captions from words', 'Your script\'s dialogue, or typed lines', () => typedCaptions('clean')),
        n ? sel('Caption style', styles, captionStyle) : null,
        n ? sel('Translate captions', LANGS.map(l => [l, l]), translate) : null,
        tool('Save captions (.srt)', 'A subtitle file for YouTube, Instagram and more', srt)),
      group('Timing',
        tool('Cut the silences', 'Removes the pauses in a talking clip', cutSilence),
        tool('Find the beat', 'Beat markers from the music on the ruler', beats),
        tool('Cut on the beat', 'Main-track clips change on the beat', cutOnBeat),
        sel('Speed ramp', Object.entries(RAMPS).map(([k, r]) => [k, r[0]]), ramp),
        tool('Freeze frame', 'Holds the picture under the playhead for 2 s', freeze),
        sel('Make a short', [[30, 'About 30 seconds'], [45, 'About 45 seconds'], [60, 'About 60 seconds']], s => highlight(+s))),
      group('Picture',
        tool('Auto reframe to tall', 'A 9:16 phone video that follows the action', reframe),
        sel('Overlay layout', [['corner', 'Picture-in-picture'], ['side', 'Side by side'], ['full', 'Full frame']], pip),
        tool('Remove background', 'Cuts out the person, no green screen', removeBg),
        tool(zone.hidden ? 'Show safe zones' : 'Hide safe zones', 'Where phone apps put their buttons', () => { safeZones(); v().drawMedia(); })),
      group('Sound and recording',
        tool('Clean up the voice', 'Less rumble, hum and hiss; steady level', cleanVoice),
        tool('Record the screen', 'A tab, window or screen, with your microphone', screenRec),
        R.media ? tool('Shared media', 'Which files everyone in the session has', () => R.media.open()) : null,
        R.media ? tool('Record with a phone', 'Use a phone as a camera in a live session', () => R.media.phoneInfo()) : null)];
  }
  function open() { R.modal('Quick tools', h('p', { class: 'hint' }, 'They work on the selected clip, or the obvious one. Every tool is one undo step.'), ...groups()); }
  (function tab() { if (!ctx.video || !ctx.video.addTab) return setTimeout(tab, 200); ctx.video.addTab({ id: 'tools', label: 'Tools', render: () => [h('p', { class: 'hint' }, 'Quick tools work on the selected clip, or the obvious one. Each is one undo step.'), h('div', { class: 'rv-side' }, ...groups())] }); })();
  R.quick = { open, autoCaptions, typedCaptions, translate, srt, cutSilence, beats, cutOnBeat, ramp, freeze, highlight, reframe, pip, removeBg, safeZones, cleanVoice, screenRec };
}
