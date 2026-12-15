// Nexus Studio — Sound: arranging and audio repair (O14 E and H). Plugs into sound.js through ctx.soundExt and ctx.sound.x.
//   E  drag patterns, loops and sounds onto the tracks (mouse, pen or finger) · loop clips · slice audio at its hits · take comping
//   H  simple pitch and timing correction for vocal clips, worked out offline and added as a new sound (the original is kept)
// Saved inside the song: clip.loop (steps), song.comps = [{ id, name, takes:[{ au, off }], segs:[{ a, b, t }] }]. Old songs load unchanged.
import { h } from './ui.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const TAKE_HUES = ['#22e3f2', '#f04be0', '#ffb22e', '#4fbf5a', '#8b5cf6', '#ff7a3d'];

/* ---------- finding the hits in a sound: frames whose loudness jumps well above the frames around them ---------- */
export function transients(buf, sens = .5, a0 = 0, a1 = buf.duration) {
  const sr = buf.sampleRate, d = buf.getChannelData(0), hop = 256, i0 = Math.max(0, Math.floor(a0 * sr)), i1 = Math.min(d.length, Math.floor(a1 * sr)), n = Math.floor((i1 - i0) / hop);
  if (n < 4) return [a0];
  const e = new Float32Array(n), fl = new Float32Array(n);
  for (let f = 0; f < n; f++) { let s = 0; const o = i0 + f * hop; for (let j = 0; j < hop; j++) { const v = d[o + j]; s += v * v; } e[f] = Math.sqrt(s / hop); }
  for (let f = 1; f < n; f++) fl[f] = Math.max(0, e[f] - e[f - 1]);
  const out = [a0], W = 20, k = 1.3 + (1 - sens) * 3, floor = .004 + (1 - sens) * .02, gap = Math.round(.09 * sr / hop); let last = -gap;
  for (let f = 1; f < n - 1; f++) {
    let m = 0, c = 0; for (let j = Math.max(0, f - W); j < Math.min(n, f + W); j++) { m += fl[j]; c++; } m /= c;
    if (fl[f] > m * k + floor && fl[f] >= fl[f - 1] && fl[f] >= fl[f + 1] && f - last >= gap) { const t = a0 + (f - 1) * hop / sr; if (t - a0 > .05) out.push(t); last = f; }
  }
  return out;
}

/* ---------- pitch: which note is sung in each short frame (a small YIN on a quarter-rate copy), 0 where there is no clear note ---------- */
export async function pitchTrack(d, sr, hop = 512) {
  const D = Math.max(1, Math.round(sr / 11025)), srd = sr / D, n = Math.floor(d.length / D), x = new Float32Array(n);
  for (let i = 0; i < n; i++) { let s = 0; for (let j = 0; j < D; j++) s += d[i * D + j]; x[i] = s / D; }
  const W = 512, tmax = Math.floor(srd / 75), tmin = Math.max(2, Math.floor(srd / 900)), hd = hop / D, frames = Math.max(0, Math.floor((n - W - tmax) / hd)), f0 = new Float32Array(Math.ceil(d.length / hop) + 1), df = new Float32Array(tmax + 2);
  for (let f = 0; f < frames; f++) {
    const o = Math.floor(f * hd); let en = 0; for (let j = 0; j < W; j++) en += x[o + j] * x[o + j];
    if (Math.sqrt(en / W) < .012) continue;
    let run = 0, best = 0, bv = 9, pick = 0;
    for (let t = 1; t <= tmax; t++) { let s = 0; for (let j = 0; j < W; j++) { const dv = x[o + j] - x[o + j + t]; s += dv * dv; } run += s; df[t] = run > 0 ? s * t / run : 1; }
    for (let t = tmin; t <= tmax; t++) { if (df[t] < bv) { bv = df[t]; best = t; } if (!pick && df[t] < .15) { let u = t; while (u < tmax && df[u + 1] < df[u]) u++; pick = u; break; } }
    const tau = pick || (bv < .35 ? best : 0); if (!tau) continue;
    const a = df[tau - 1] ?? df[tau], b = df[tau], c = df[tau + 1] ?? df[tau], sh = a + c - 2 * b ? .5 * (a - c) / (a + c - 2 * b) : 0;
    f0[f] = srd / (tau + clamp(sh, -1, 1));
    if (f % 150 === 149) await new Promise(r => setTimeout(r, 0));   // let the page breathe on a slow Chromebook
  }
  return f0;
}
/* ---------- retune: move each sung frame toward the nearest note of the key, keeping the length (overlapping one-period grains) ---------- */
export async function retune(d, sr, inKey, { strength = 1, speed = .5 } = {}) {
  const hop = 512, f0 = await pitchTrack(d, sr, hop), n = d.length, rat = new Float32Array(f0.length).fill(1), per = new Float32Array(f0.length).fill(256);
  let s = 0, moved = 0, voiced = 0, sum = 0; const alpha = .15 + speed * .85;
  for (let i = 0; i < f0.length; i++) {
    if (f0[i] > 0) { const m = 69 + 12 * Math.log2(f0[i] / 440); let best = Math.round(m), bd = 99; for (let c = Math.floor(m) - 6; c <= Math.ceil(m) + 6; c++) if (inKey(c) && Math.abs(c - m) < bd) { bd = Math.abs(c - m); best = c; }
      const cents = (best - m) * 100 * strength; s += (cents - s) * alpha; per[i] = clamp(sr / f0[i], 32, 1024); voiced++; sum += Math.abs(cents); if (Math.abs(cents) > 8) moved++; }
    else s *= .6;
    rat[i] = Math.pow(2, s / 1200);
  }
  const out = new Float32Array(n), norm = new Float32Array(n), fr = t => Math.min(f0.length - 1, Math.floor(t / hop));
  const marks = []; for (let t = 0; t < n; t += per[fr(t)]) marks.push(t);
  let ai = 0, step = 0;
  for (let ts = 0; ts < n; ts += per[fr(ts)] / rat[fr(ts)]) {
    while (ai < marks.length - 1 && Math.abs(marks[ai + 1] - ts) <= Math.abs(marks[ai] - ts)) ai++;
    const P = Math.round(per[fr(ts)]), am = Math.round(marks[ai]), t0 = Math.round(ts);
    for (let j = -P; j <= P; j++) { const si = am + j, oi = t0 + j; if (si < 0 || si >= n || oi < 0 || oi >= n) continue; const w = .5 * (1 + Math.cos(Math.PI * j / P)); out[oi] += d[si] * w; norm[oi] += w; }
    if (++step % 4000 === 0) await new Promise(r => setTimeout(r, 0));
  }
  for (let i = 0; i < n; i++) out[i] = norm[i] > .001 ? out[i] / norm[i] : d[i];
  return { data: out, voiced, moved, cents: voiced ? sum / voiced : 0, frames: f0.length };
}

function start(ctx) {
  const x = ctx.sound.x, X = ctx.soundExt, S = () => x.S, STEPS = x.STEPS;
  const comps = () => (S().comps = S().comps || []), compOf = cl => comps().find(c => c.id === cl.ref);
  const audioOf = id => S().audio.find(a => a.id === id);
  const busy = async (label, fn) => { const b = ctx.hud && ctx.hud.busy; try { b && b(label); return await fn(); } finally { b && b(null); } };

  /* ---------- E1: drag a pattern chip, a loop or a sound onto the tracks ---------- */
  x.root.addEventListener('pointerdown', e => {
    const src = e.target.closest && e.target.closest('[data-clip]'); if (!src || e.button > 0) return;
    const x0 = e.clientX, y0 = e.clientY, what = src.dataset.clip; let ghost = null, lane = null;
    const label = () => { const [t, r] = what.split(':'); return t === 'pat' ? 'Pattern ' + (S().patterns[+r] ? S().patterns[+r].name : '') : t === 'audio' ? (audioOf(r) || {}).name || 'Sound' : r; };
    const where = ev => { lane = x.root.querySelector('.lx-lane'); if (!lane) return null; const r = lane.getBoundingClientRect(), sc = lane.closest('.lx-scroll').getBoundingClientRect(); if (ev.clientX < Math.max(r.left, sc.left + x.HEADW) || ev.clientX > sc.right || ev.clientY < Math.max(r.top, sc.top) || ev.clientY > Math.min(r.bottom, sc.bottom)) return null; const u = x.bw >= 110 ? .25 : 1; return { bar: Math.max(0, Math.floor((ev.clientX - r.left) / x.bw / u) * u), trk: clamp(Math.floor((ev.clientY - r.top) / x.TH), 0, x.nT() - 1) }; };
    const move = ev => { if (!ghost) { if (Math.hypot(ev.clientX - x0, ev.clientY - y0) < 8) return; ghost = h('div', { class: 'ax-ghost', 'aria-hidden': 'true' }, label()); document.body.append(ghost); }
      ghost.style.transform = `translate(${ev.clientX + 12}px,${ev.clientY + 12}px)`; const q = where(ev); ghost.classList.toggle('ok', !!q); if (q) x.status([{ k: 'DROP', v: 'Bar ' + (Math.floor(q.bar) + 1) + ', track ' + (q.trk + 1) }]); };
    const done = ev => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', done); window.removeEventListener('pointercancel', done); if (!ghost) return; ghost.remove();
      const eat = c => { c.stopPropagation(); c.preventDefault(); }; window.addEventListener('click', eat, { capture: true, once: true }); setTimeout(() => window.removeEventListener('click', eat, true), 60);   /* the drag must not also count as a click on the chip */
      const q = ev.type === 'pointerup' ? where(ev) : null; if (!q) return; drop(what, q.bar, q.trk); };
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', done); window.addEventListener('pointercancel', done);
  });
  function drop(what, bar, trk) {
    const i = what.indexOf(':'), type = what.slice(0, i), ref = what.slice(i + 1), s = S();
    if (type === 'loop') { x.selTrk = trk; x.ph = bar * STEPS; x.addLoop(ref); return; }
    let len = 1, r = ref; if (type === 'pat') { r = +ref; if (!s.patterns[r]) return; x.pat = r; } else { const a = audioOf(ref); if (!a) return; len = Math.max(.25, Math.ceil(a.dur / (STEPS * x.stepLen()) * 4) / 4); }
    const c = { id: x.uid(), track: trk, start: bar, len, type, ref: r }; s.clips.push(c); x.selClip = c; x.selTrk = trk; x.save(); x.draw();
    ctx.toast((type === 'pat' ? 'Pattern ' + s.patterns[r].name : audioOf(ref).name) + ' is on track ' + (trk + 1) + ' at bar ' + (Math.floor(bar) + 1) + '. Drag its right edge to repeat it.');
  }

  /* ---------- E2 and E3: loop clips and slicing at the hits (in the Inspector, for an audio region) ---------- */
  const natural = cl => { const b = x.bufs.get(cl.ref), a = audioOf(cl.ref), dur = b ? b.duration : a ? a.dur : 1; return Math.max(1, Math.round((dur / x.stepLen() - (cl.off || 0)))); };
  function setLoop(cl, on, steps) { if (!on) { delete cl.loop; } else { const beat = Math.max(1, Math.round((steps || natural(cl)) / 4)) * 4; cl.loop = clamp(steps || beat, 1, 64 * STEPS); cl.cut = true; if (cl.len * STEPS < cl.loop * 2) cl.len = cl.loop * 2 / STEPS; } x.save(); x.draw(); }
  function sliceClip(cl, sens = .6) {
    const b = x.bufs.get(cl.ref); if (!b) { ctx.toast('This sound is still loading. Press Play once, then try again.'); return 0; }
    const s = S(), sl = x.stepLen(), offSec = (cl.off || 0) * sl, end = Math.min(b.duration, cl.cut ? offSec + cl.len * STEPS * sl : b.duration), ts = transients(b, sens, offSec, end).slice(0, 64);
    const at = []; ts.forEach(t => { const st = Math.round((t - offSec) / sl); if (!at.length || at[at.length - 1][0] !== st) at.push([st, t]); });
    if (at.length < 2) { ctx.toast('No clear hits were found in this sound. Raise the sensitivity and try again.'); return 0; }
    const last = Math.max(at[at.length - 1][0] + 1, Math.round((end - offSec) / sl));
    const made = at.map(([st, t], i) => ({ id: x.uid(), track: cl.track, start: Math.round((cl.start + st / STEPS) * 16) / 16, len: Math.max(1, (i + 1 < at.length ? at[i + 1][0] : last) - st) / STEPS, type: 'audio', ref: cl.ref, off: +(t / sl).toFixed(3), cut: true, ...(cl.gain != null ? { gain: cl.gain } : {}) }));
    s.clips = s.clips.filter(c => c !== cl); s.clips.push(...made); x.selClip = made[0]; x.save(); x.draw(); return made.length;
  }
  let sens = .6;
  X.insp.push(cl => cl.type !== 'audio' ? null : h('div', { class: 'ax-insp' },
    h('label', { class: 'lx-row2 chk', title: 'Loop: the sound starts again every time it reaches the end, for as long as the region is. Drag the region’s right edge to repeat it more.' }, h('span', null, 'Loop'), h('input', { type: 'checkbox', checked: cl.loop > 0, onchange: e => setLoop(cl, e.target.checked) })),
    cl.loop > 0 ? h('label', { class: 'lx-row2', title: 'How long one turn of the loop is, in steps (16 steps make a bar)' }, h('span', null, 'Loop length'), h('input', { type: 'number', min: 1, max: 256, step: 1, value: cl.loop, 'aria-label': 'Loop length in steps', onchange: e => setLoop(cl, true, clamp(Math.round(+e.target.value) || 16, 1, 256)) })) : null,
    h('label', { class: 'lx-row2', title: 'How easily a hit is found. Higher finds quieter hits.' }, h('span', null, 'Hit sensitivity'), h('input', { type: 'range', min: 10, max: 100, step: 5, value: Math.round(sens * 100), 'aria-label': 'Hit sensitivity', oninput: e => { sens = e.target.value / 100; } })),
    h('div', { class: 'lx-chips' },
      x.btn('Slice at hits', () => { const n = sliceClip(cl, sens); if (n) ctx.toast('Cut into ' + n + ' pieces, one for every hit. Each piece now starts on the grid. Undo puts the sound back together.'); }, 'Find every hit (drum, clap, word) in this sound, cut there and move each piece onto the nearest step'),
      x.btn('Make takes', () => makeComp(cl), 'Turn this region into a take folder. Add more takes of the same part, then pick the best bits of each.'),
      x.btn('Fix pitch and timing…', () => fixDialog(cl), 'For a sung or spoken recording: move notes into the key of the song and tighten the timing'))));

  /* ---------- E4: take comping ---------- */
  function makeComp(cl) {
    const more = x.picked.filter(c => c !== cl && c.type === 'audio' && c.track === cl.track), all = [cl, ...more], steps = Math.round(cl.len * STEPS);
    const comp = { id: x.uid(), name: (x.regionName(cl) || 'Takes').slice(0, 18), takes: all.map(c => ({ au: c.ref, off: c.off || 0 })), segs: [{ a: 0, b: steps, t: 0 }] };
    comps().push(comp); const s = S(); s.clips = s.clips.filter(c => !more.includes(c)); Object.keys(cl).forEach(k => { if (!['id', 'track', 'start', 'len', 'name', 'mute'].includes(k)) delete cl[k]; }); cl.type = 'comp'; cl.ref = comp.id;
    x.selClip = cl; x.view = 'comp'; x.save(); x.draw(); ctx.toast('This is now a take folder with ' + all.length + (all.length === 1 ? ' take' : ' takes') + '. Add another take, then drag across the best part of each one.');
  }
  const owners = (comp, n) => { const o = new Array(n).fill(-1); comp.segs.forEach(sg => { for (let k = Math.max(0, sg.a); k < Math.min(n, sg.b); k++) o[k] = sg.t; }); return o; };
  function assign(comp, n, a, b, t) { const o = owners(comp, n); for (let k = clamp(a, 0, n); k < clamp(b, 0, n); k++) o[k] = t; const segs = []; let st = 0; for (let k = 1; k <= n; k++) if (k === n || o[k] !== o[st]) { if (o[st] >= 0) segs.push({ a: st, b: k, t: o[st] }); st = k; } comp.segs = segs; }
  function playSeg(rg, comp, sg, k, zk, t, sl) {
    const tk = comp.takes[sg.t], b = tk && x.bufs.get(tk.au); if (!b) return; const off = ((tk.off || 0) + k) * sl, dur = Math.min((Math.min(sg.b, zk) - k) * sl, b.duration - off); if (dur <= .01) return;
    const s = rg.c.createBufferSource(), g = rg.c.createGain(), f = Math.min(.008, dur / 4); s.buffer = b; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(1, t + f); g.gain.setValueAtTime(1, t + dur - f); g.gain.linearRampToValueAtTime(0.0001, t + dur);
    s.connect(g).connect(rg.audio.inp); s.start(t, off, dur); rg.srcs.push(s);
  }
  X.clip.comp = { hue: '#f04be0', view: 'comp', name: cl => { const c = compOf(cl); return c ? c.name + ' (takes)' : 'Takes'; },
    fire(rg, cl, g, a, z, t, from) { const comp = compOf(cl); if (!comp) return; const k = g - a, sl = x.stepLen(); comp.segs.forEach(sg => { if (sg.a === k || (g === from && sg.a < k && sg.b > k)) playSeg(rg, comp, sg, k, z - a, t, sl); }); },
    art(cl, c2, w, hh) { const comp = compOf(cl); if (!comp) return; const n = Math.max(1, Math.round(cl.len * STEPS)); comp.segs.forEach(sg => { c2.fillStyle = TAKE_HUES[sg.t % TAKE_HUES.length]; c2.globalAlpha = .75; c2.fillRect(sg.a / n * w, 2, Math.max(1, (sg.b - sg.a) / n * w - 1), hh - 4); c2.globalAlpha = 1; c2.fillStyle = '#05060b'; c2.font = '700 10px sans-serif'; if ((sg.b - sg.a) / n * w > 14) c2.fillText(String(sg.t + 1), sg.a / n * w + 4, hh / 2 + 4); }); } };
  const takeIn = h('input', { type: 'file', accept: 'audio/*', hidden: true, 'aria-hidden': 'true' }); x.root.append(takeIn);
  function wave(buf, off, dur, w, hh, hue) { const c = h('canvas', { width: w, height: hh, 'aria-hidden': 'true' }), g = c.getContext('2d'); if (!buf) return c; const d = buf.getChannelData(0), sr = buf.sampleRate, per = dur * sr / w, i0 = off * sr; g.fillStyle = hue;
    for (let px = 0; px < w; px++) { const a = Math.floor(i0 + px * per); if (a >= d.length) break; let mx = 0; for (let j = a; j < Math.min(d.length, a + per); j += 6) { const v = Math.abs(d[j]); if (v > mx) mx = v; } const bh = Math.max(1, mx * hh); g.fillRect(px, (hh - bh) / 2, 1, bh); } return c; }
  let range = [0, 16];
  function compView() {
    const cl = x.selClip, comp = cl && cl.type === 'comp' ? compOf(cl) : null; if (!comp) return [h('section', { class: 'sd-card' }, h('p', { class: 'hint' }, 'Select a take folder on the tracks. To make one, select an audio region and press Make takes in the Inspector.'))];
    const n = Math.max(1, Math.round(cl.len * STEPS)), sl = x.stepLen(), W = clamp(n * 14, 420, 1600), own = owners(comp, n); range = [clamp(range[0], 0, n - 1), clamp(range[1], 1, n)]; if (range[1] <= range[0]) range[1] = Math.min(n, range[0] + 1);
    const use = (t, a, b) => { assign(comp, n, a, b, t); x.save(); x.draw(); };
    const rows = comp.takes.map((tk, t) => { const au = audioOf(tk.au), hue = TAKE_HUES[t % TAKE_HUES.length], lane = h('div', { class: 'ax-take-lane', style: `width:${W}px;--hue:${hue}`, role: 'img', 'aria-label': 'Take ' + (t + 1) + (au ? ', ' + au.name : '') + '. Drag across it to use that part.' }, wave(x.bufs.get(tk.au), (tk.off || 0) * sl, n * sl, W, 56, hue));
      comp.segs.filter(sg => sg.t === t).forEach(sg => lane.append(h('i', { class: 'ax-seg', style: `left:${sg.a / n * 100}%;width:${(sg.b - sg.a) / n * 100}%` })));
      const band = h('i', { class: 'ax-band', hidden: true }); lane.append(band); const st = e => clamp(Math.round((e.clientX - lane.getBoundingClientRect().left) / W * n), 0, n);
      lane.onpointerdown = e => { lane.setPointerCapture(e.pointerId); const a0 = st(e); let b0 = a0; lane.onpointermove = ev => { b0 = st(ev); const lo = Math.min(a0, b0), hi = Math.max(a0, b0); band.hidden = false; band.style.left = lo / n * 100 + '%'; band.style.width = (hi - lo) / n * 100 + '%'; };
        lane.onpointerup = () => { lane.onpointermove = lane.onpointerup = null; let lo = Math.min(a0, b0), hi = Math.max(a0, b0); if (hi - lo < 1) { lo = Math.floor(a0 / 4) * 4; hi = Math.min(n, lo + 4); } use(t, lo, hi); }; };
      return h('div', { class: 'ax-take' }, h('div', { class: 'ax-take-head' }, h('b', { style: 'color:' + hue }, 'Take ' + (t + 1)), h('small', null, au ? au.name : 'Missing sound'),
        h('span', { class: 'lx-chips' }, x.btn('Use for range', () => use(t, range[0], range[1]), 'Use take ' + (t + 1) + ' from step ' + (range[0] + 1) + ' to step ' + range[1]), x.btn('Use all', () => use(t, 0, n), 'Use the whole of take ' + (t + 1)),
          x.btn('Hear', async () => { await x.prep(); const b = x.bufs.get(tk.au); if (!b) return; const c = x.ac, s = c.createBufferSource(); s.buffer = b; s.connect(x.R.audio.inp); s.start(c.currentTime + .01, (tk.off || 0) * sl, Math.min(n * sl, b.duration)); x.R.srcs.push(s); }, 'Hear take ' + (t + 1) + ' on its own. Stop with the Stop button.'),
          comp.takes.length > 1 ? x.btn('Remove', () => { comp.takes.splice(t, 1); comp.segs = comp.segs.filter(sg => sg.t !== t).map(sg => ({ ...sg, t: sg.t > t ? sg.t - 1 : sg.t })); if (!comp.segs.length) comp.segs = [{ a: 0, b: n, t: 0 }]; x.save(); x.draw(); }, 'Remove take ' + (t + 1) + ' from the folder', 'danger') : null)),
        h('div', { class: 'ax-take-scroll' }, lane)); });
    const addTake = async (blob, name) => { const a = await x.addAudio(blob, name); if (!a) return; comp.takes.push({ au: a.id, off: 0 }); x.save(); x.draw(); ctx.toast('Take ' + comp.takes.length + ' added. Drag across the part of it you like best.'); };
    takeIn.onchange = async e => { const f = e.target.files[0]; e.target.value = ''; if (f) addTake(f, f.name); };
    const unused = S().audio.filter(a => !comp.takes.some(tk => tk.au === a.id));
    const bar = h('div', { class: 'sd-line' }, h('b', null, comp.name), h('span', { class: 'hint' }, comp.takes.length + (comp.takes.length === 1 ? ' take' : ' takes') + ' · ' + own.filter(v => v >= 0).length + ' of ' + n + ' steps chosen'),
      x.btn('Add a take from a file…', () => takeIn.click(), 'Record the same part again on your device, then add the file here as another take'),
      unused.length ? h('label', null, 'Add from your sounds', h('select', { 'aria-label': 'Add one of your sounds as a take', onchange: e => { const id = e.target.value; if (!id) return; comp.takes.push({ au: id, off: 0 }); x.save(); x.draw(); } }, h('option', { value: '' }, 'Choose…'), unused.map(a => h('option', { value: a.id }, a.name)))) : null,
      h('label', null, 'From step', h('input', { type: 'number', min: 1, max: n, value: range[0] + 1, 'aria-label': 'Range starts at step', onchange: e => { range[0] = clamp(Math.round(+e.target.value) - 1, 0, n - 1); x.draw(); } })),
      h('label', null, 'to step', h('input', { type: 'number', min: 1, max: n, value: range[1], 'aria-label': 'Range ends at step', onchange: e => { range[1] = clamp(Math.round(+e.target.value), 1, n); x.draw(); } })),
      x.btn('Flatten to one sound', () => flatten(cl, comp), 'Mix your chosen parts into one new sound, so you can slice it or fix its pitch'));
    return [h('section', { class: 'sd-card' }, bar, h('p', { class: 'hint' }, 'Every take lines up with the start of the region. Drag across a take to use that part of it: the bright blocks are what plays. Tap once to use one beat.')), h('section', { class: 'sd-card ax-takes' }, rows)];
  }
  async function flatten(cl, comp) {
    await x.prep(); const n = Math.round(cl.len * STEPS), sl = x.stepLen(), OC = window.OfflineAudioContext || window.webkitOfflineAudioContext; if (!OC) return ctx.toast('This browser cannot mix sounds offline.');
    const c = new OC(2, Math.ceil(n * sl * 44100) + 2205, 44100), rg = { c, audio: { inp: c.destination }, srcs: [] }; comp.segs.forEach(sg => playSeg(rg, comp, sg, sg.a, n, sg.a * sl + .001, sl));
    const a = await busy('Mixing your takes…', async () => x.addAudio(x.wav(await c.startRendering()), comp.name + ' comp')); if (!a) return;
    cl.type = 'audio'; cl.ref = a.id; cl.cut = true; S().comps = comps().filter(q => q !== comp || S().clips.some(k => k !== cl && k.type === 'comp' && k.ref === comp.id)); x.view = 'audio'; x.save(); x.draw(); ctx.toast('Your takes are now one sound. Undo brings the take folder back.');
  }
  X.views.comp = { ed: true, label: 'Takes', draw: compView };
  X.tabs.push({ id: 'comp', label: 'Takes', when: () => !!(x.selClip && x.selClip.type === 'comp') });

  /* ---------- H: pitch and timing correction for a vocal clip ---------- */
  function fixDialog(cl) {
    const o = { pitch: true, strength: 80, speed: 50, timing: false, sens: 60 }, s = S(), au = audioOf(cl.ref); if (!au) return;
    const out = h('p', { class: 'hint', role: 'status', 'aria-live': 'polite' }, 'Nothing is thrown away: the fixed version is added as a new sound and Undo brings the original back.');
    const row = (label, el, tip) => h('label', { class: 'ax-row', title: tip || '' }, h('span', null, label), el);
    const rng = (k, min, max, lab) => h('input', { type: 'range', min, max, step: 5, value: o[k], 'aria-label': lab, oninput: e => { o[k] = +e.target.value; } });
    const go = h('button', { type: 'button', class: 'primary', onclick: async () => { go.disabled = true; out.textContent = 'Listening to the recording…';
      try { const msg = await fixClip(cl, o, t => { out.textContent = t; }); ctx.closeModal(); ctx.toast(msg, { ms: 7000, action: { label: 'Undo', fn: () => ctx.sound.undo() } }); } catch (e) { out.textContent = 'That did not work: ' + (e && e.message ? e.message : 'the sound could not be read') + '.'; go.disabled = false; } } }, 'Fix it');
    ctx.modal(h('div', { class: 'ax-fix' }, h('h3', null, 'Fix pitch and timing'), h('p', null, 'For “' + au.name + '”. Works best on one voice or one instrument at a time, with no music behind it.'),
      h('fieldset', null, h('legend', null, 'Pitch'), row('Move notes into ' + s.root + ' ' + s.scale, h('input', { type: 'checkbox', checked: o.pitch, onchange: e => { o.pitch = e.target.checked; } }), 'Each sung note moves toward the nearest note of the song’s key'),
        row('How much', rng('strength', 0, 100, 'How much to correct the pitch'), '100 lands exactly on the note. Lower keeps more of the natural voice.'), row('How fast', rng('speed', 0, 100, 'How fast the pitch snaps'), 'Fast gives the robot-voice effect. Slow sounds natural.')),
      h('fieldset', null, h('legend', null, 'Timing'), row('Move words and hits onto the grid', h('input', { type: 'checkbox', checked: o.timing, onchange: e => { o.timing = e.target.checked; } }), 'Cuts the recording at each word or hit and moves every piece to the nearest step'),
        row('Hit sensitivity', rng('sens', 10, 100, 'Hit sensitivity'))),
      out, h('div', { class: 'btns' }, h('button', { type: 'button', onclick: ctx.closeModal }, 'Cancel'), go)), { label: 'Fix pitch and timing' });
  }
  async function fixClip(cl, o, say = () => {}) {
    await x.prep(); const b = x.bufs.get(cl.ref), au = audioOf(cl.ref); if (!b) throw new Error('the sound is not loaded'); if (b.duration > 90) throw new Error('the recording is longer than 90 seconds. Cut out the part you need first');
    let msg = '';
    if (o.pitch) { say('Finding the notes…'); const r = await retune(b.getChannelData(0), b.sampleRate, x.inScale, { strength: o.strength / 100, speed: o.speed / 100 });
      if (!r.voiced) msg = 'No clear notes were found, so the pitch was left alone. ';
      else { say('Building the tuned sound…'); const nb = x.audio().createBuffer(1, r.data.length, b.sampleRate); nb.getChannelData(0).set(r.data); const a = await x.addAudio(x.wav(nb), (au.name + ' tuned').slice(0, 24)); if (!a) throw new Error('the tuned sound could not be saved');
        cl.ref = a.id; x.save(); msg = 'Tuned to ' + S().root + ' ' + S().scale + ': ' + r.moved + ' of ' + r.voiced + ' sung moments moved, by ' + Math.round(r.cents) + ' cents on average. '; } }
    if (o.timing) { const n = sliceClip(cl, o.sens / 100); msg += n ? 'Timing: ' + n + ' pieces now start on the grid.' : 'Timing was left alone.'; } else x.draw();
    return msg || 'Nothing was changed.';
  }
  ctx.sound.arrange = { transients, sliceClip, setLoop, makeComp, fixClip, retune, pitchTrack, drop, comps };
  if (x.open) x.draw();
}
(function wait(n) { const ctx = window.nexus; if (ctx && ctx.sound && ctx.sound.x && ctx.soundExt && (ctx.booting === false || n > 150)) { try { start(ctx); } catch (e) { console.warn('arrange.js', e); } return; } setTimeout(() => wait(n + 1), 100); })(0);
