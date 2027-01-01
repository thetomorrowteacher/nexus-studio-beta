// Nexus Media Production Studio — Sound Studio. A music workstation laid out like Logic Pro: a control bar, tool menus and a full transport,
// Library, Inspector, Tracks, Editors (piano roll, step sequencer, live pads), Mixer, Smart Controls, List Editors, Note Pad, Loops and Browsers.
// Underneath: a channel rack with step sequencing, a piano roll,
// a playlist that arranges patterns, recordings and automation, a mixer with plugins on every strip, and pads for playing live.
// Every drum and instrument is synthesised here; recordings and imported sounds are the only samples.
import { h } from './ui.js';
import { nodeEditor, nodeVal } from './nodes.js';
import { vals, normSlots, rack, knob } from './fx.js';
import { askConfirm, askPrompt, toolTail, popMenu } from './commands.js';
import { transport } from './transport.js';
import { makeZip } from './pdfmini.js';
import { MORE_PRESETS, MORE_LOOPS, moreStarters, SFX, sfxWav } from './packs-sound.js';

const STEPS = 16, HI = 84, LO = 36, RH = 14, BARS = 32, TRACKS = 6, TH = 52;
const DRUMS = { kick: 'Kick', snare: 'Snare', hat: 'Hi-hat', ohat: 'Open hat', clap: 'Clap', tom: 'Tom', rim: 'Rim', cow: 'Cowbell' };
const KITS = { studio: 'Studio', electro: 'Electro', bit: '8-bit' };
const SCALES = { pentatonic: [0, 2, 4, 7, 9], major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10], blues: [0, 3, 5, 6, 7, 10], all: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] };
const ROOT_SEMI = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const NOTE = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const PRESETS = {
  pluck: { name: 'Pluck', wave: 'triangle', cut: 2600, res: 1, att: .005, dec: .25, sus: 0, rel: .1 },
  keys: { name: 'Keys', wave: 'sine', cut: 3000, res: .7, att: .005, dec: .4, sus: .5, rel: .15, harm: 2, hmix: .18 },
  bell: { name: 'Bell', wave: 'sine', cut: 6000, res: .5, att: .003, dec: .9, sus: 0, rel: .5, harm: 3, hmix: .35 },
  buzz: { name: 'Buzz', wave: 'sawtooth', cut: 1800, res: 2, att: .01, dec: .2, sus: .8, rel: .08 },
  bass: { name: 'Bass', wave: 'sawtooth', cut: 520, res: 3, att: .008, dec: .2, sus: .8, rel: .08 },
  pad: { name: 'Soft pad', wave: 'sawtooth', cut: 1400, res: 1, att: .25, dec: .5, sus: .8, rel: .6, detune: 9 },
  bit: { name: '8-bit', wave: 'square', cut: 4000, res: .5, att: .002, dec: .1, sus: .7, rel: .03 },
  wobble: { name: 'Wobble', wave: 'sawtooth', cut: 700, res: 8, att: .01, dec: .2, sus: .9, rel: .1, lfoR: 4, lfoD: .8 },
};
const CHORDS = [['', 'Single notes', [0]], ['maj', 'Major chord', [0, 4, 7]], ['min', 'Minor chord', [0, 3, 7]], ['sev', 'Seventh chord', [0, 4, 7, 10]], ['pow', 'Power chord', [0, 7, 12]]];
const KEYS = 'awsedftgyhujk';
const HUES = ['#22e3f2', '#8b5cf6', '#f04be0', '#4fbf5a', '#ffb22e', '#ff7a3d', '#2b8cff', '#e5484d'];
const uid = () => Math.random().toString(36).slice(2, 9);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const blankPat = name => ({ name, steps: {}, notes: {} });
const isStep = ch => ch.type === 'drum' || ch.type === 'slice';
const drumCh = (k, vol) => ({ id: k, name: DRUMS[k], type: 'drum', drum: k, vol, pan: 0, fx: [] });
const synthCh = (id, name, preset, vol, role) => ({ id, name, type: 'synth', preset, synth: { ...PRESETS[preset] }, vol, pan: 0, fx: [], role });
function fresh() { return { v: 2, bpm: 100, swing: 0, scale: 'pentatonic', root: 'C', kit: 'studio', channels: [drumCh('kick', .9), drumCh('snare', .7), drumCh('hat', .45), drumCh('clap', .6), synthCh('lead', 'Melody', 'pluck', .6, 'lead'), synthCh('bass', 'Bass', 'bass', .7, 'bass')], patterns: ['A', 'B', 'C', 'D'].map(blankPat), clips: [{ id: uid(), track: 0, start: 0, len: 2, type: 'pat', ref: 0 }], audio: [], autos: [], fx: [], fxp: {}, presets: [], inGame: false }; }
// songs made before the piano roll stored drums, melody and bass per pattern and a list of pattern numbers
function migrate(o) {
  const s = fresh(); s.bpm = o.bpm || 100; s.scale = SCALES[o.scale] ? o.scale : 'pentatonic'; s.root = ROOT_SEMI[o.root] != null ? o.root : 'C'; s.inGame = !!o.inGame; s.fx = o.fx || [];
  const sc = SCALES[s.scale], n = sc.length, mid = (row, bass) => (bass ? 36 : 60) + ROOT_SEMI[s.root] + sc[row % n] + 12 * Math.floor(row / n);
  const lead = s.channels[4], bass = s.channels[5]; if (PRESETS[o.lead]) { lead.preset = o.lead; lead.synth = { ...PRESETS[o.lead] }; }
  s.channels.forEach(c => { const k = c.role || c.drum; if (o.mix && o.mix[k] != null) c.vol = o.mix[k]; if (o.mute && o.mute[k]) c.mute = true; });
  s.patterns = (o.patterns || []).map(p => { const q = blankPat(p.name); s.channels.forEach(c => { if (c.type === 'drum' && p.drums && p.drums[c.drum]) q.steps[c.id] = p.drums[c.drum].map(x => x ? .8 : 0); }); q.notes.lead = (p.lead || []).map(([a, r, l]) => [a, mid(r, false), l, .8]); q.notes.bass = (p.bass || []).map(([a, r, l]) => [a, mid(r, true), l, .8]); return q; });
  if (!s.patterns.length) s.patterns = ['A', 'B', 'C', 'D'].map(blankPat);
  s.clips = (o.song || [0]).map((pi, i) => ({ id: uid(), track: 0, start: i, len: 1, type: 'pat', ref: Math.min(pi, s.patterns.length - 1) })); return s;
}
const old = () => ({ bpm: 100, scale: 'pentatonic', root: 'C', lead: 'pluck', patterns: ['A', 'B', 'C', 'D'].map(name => ({ name, drums: { kick: Array(16).fill(0), snare: Array(16).fill(0), hat: Array(16).fill(0), clap: Array(16).fill(0) }, lead: [], bass: [] })), song: [0] });
const STARTERS = {
  'Blank': () => fresh(),
  'First beat': () => { const s = old(), p = s.patterns[0]; [0, 4, 8, 12].forEach(i => p.drums.kick[i] = 1); [4, 12].forEach(i => p.drums.snare[i] = 1); for (let i = 0; i < 16; i += 2) p.drums.hat[i] = 1; s.song = [0, 0]; return migrate(s); },
  'Adventure': () => { const s = old(); s.bpm = 112; const p = s.patterns[0]; [0, 6, 8, 14].forEach(i => p.drums.kick[i] = 1); [4, 12].forEach(i => p.drums.snare[i] = 1); for (let i = 0; i < 16; i += 2) p.drums.hat[i] = 1; p.lead = [[0, 4, 2], [2, 5, 2], [4, 7, 2], [6, 5, 2], [8, 4, 2], [10, 2, 2], [12, 4, 4]]; p.bass = [[0, 0, 4], [4, 0, 4], [8, 3, 4], [12, 2, 4]]; const q = JSON.parse(JSON.stringify(p)); q.name = 'B'; q.lead = [[0, 7, 2], [2, 8, 2], [4, 9, 4], [8, 7, 2], [10, 5, 2], [12, 4, 4]]; q.drums.clap[12] = 1; s.patterns[1] = q; s.song = [0, 0, 1, 0]; return migrate(s); },
  'Calm world': () => { const s = old(); s.bpm = 78; s.lead = 'bell'; const p = s.patterns[0]; [0, 8].forEach(i => p.drums.kick[i] = 1); [4, 12].forEach(i => p.drums.hat[i] = 1); p.lead = [[0, 2, 4], [4, 4, 4], [8, 5, 4], [12, 4, 4]]; p.bass = [[0, 0, 8], [8, 2, 8]]; s.song = [0, 0]; return migrate(s); },
};
Object.assign(PRESETS, MORE_PRESETS); Object.assign(STARTERS, moreStarters({ fresh, blankPat, drumCh, synthCh, PRESETS, SCALES, ROOT_SEMI, DRUMS, uid }));   // the sound packs (packs-sound.js)

export function initSound(ctx) {
  const { $, bus } = ctx;
  let S = fresh(), pat = 0, sel = 'lead', view = 'rack', open = false, playing = false, songMode = false, ac = null, R = null, timer = null, nextT = 0, G = 0, curStep = -1, queued = -1;
  let ph = 0, endAt = 0, playFrom = 0, brush = 'pat:0', selClip = null, chord = '', rec = false, oct = 0, lastLen = 2, mic = null, midiOn = false, rafId = 0, gameSrc = null, noiseBuf = new WeakMap();
  const bufs = new Map(), held = new Map(), padPrev = [];
  const root = h('div', { id: 'sound', class: 'studio', hidden: true, role: 'dialog', 'aria-label': 'Sound Studio' }); document.body.append(root);
  // O14 E–J: arrange.js, chords.js and mixer.js plug in here (clip kinds, editor views, mixer stages, extra rows on the tracks)
  const X = ctx.soundExt = ctx.soundExt || {}; ['clip', 'views'].forEach(k => X[k] = X[k] || {}); ['rigs', 'rows', 'tabs', 'insp', 'chan', 'mix', 'toolbar', 'loaded'].forEach(k => X[k] = X[k] || []);
  let prevPat = null, loopPrev = null; const P = () => prevPat || S.patterns[pat], CH = id => S.channels.find(c => c.id === id), SEL = () => CH(sel) || S.channels[0];
  // Undo keeps the last 40 states of the song (recordings themselves are not copied, only where they sit).
  let undoS = [], redoS = [], snapS = ''; const snapOf = () => JSON.stringify({ ...S, audio: undefined });
  const save = () => { const now = snapOf(); if (snapS && now !== snapS) { undoS.push(snapS); if (undoS.length > 40) undoS.shift(); redoS = []; } snapS = now; ctx.project.song = S; bus.emit('changed'); ctx.history && ctx.history.changed('sound'); };
  const putBack = s => { const keep = S.audio; S = JSON.parse(s); S.audio = keep; ctx.project.song = S; snapS = s; pat = Math.min(pat, S.patterns.length - 1); if (!CH(sel)) sel = S.channels[0].id; selClip = null; if (R) rerig(); bus.emit('changed'); ctx.history && ctx.history.changed('sound'); draw(); };
  const undo = () => { if (!undoS.length) return ctx.toast('Nothing to undo.'); redoS.push(snapS); putBack(undoS.pop()); }, redo = () => { if (!redoS.length) return ctx.toast('Nothing to redo.'); undoS.push(snapS); putBack(redoS.pop()); };
  const load = () => { loadCore(); X.loaded.forEach(f => { try { f(S); } catch (e) { /* add-on data is optional */ } }); };
  const loadCore = () => { const s = ctx.project.song; S = !s || !s.patterns ? Object.assign(fresh(), ctx.vars && ctx.vars.bpm() ? { bpm: ctx.vars.bpm() } : {}) : s.v === 2 ? s : migrate(s);   /* a new song starts at the project's tempo */ ['audio', 'autos', 'fx', 'presets', 'clips'].forEach(k => S[k] = S[k] || []); S.fxp = S.fxp || {}; ctx.project.song = S; pat = Math.min(pat, S.patterns.length - 1); if (!CH(sel)) sel = S.channels[0].id; if (R) rerig(); undoS = []; redoS = []; snapS = snapOf(); ctx.history && ctx.history.changed('sound'); };
  bus.on('project-loaded', () => { if (ctx.project.song !== S) { load(); if (open) draw(); } });
  bus.on('shared-part', p => { if (p === 'song') { load(); if (open) draw(); } });
  const hz = m => 440 * Math.pow(2, (m - 69) / 12);
  const inScale = m => SCALES[S.scale].includes(((m - ROOT_SEMI[S.root]) % 12 + 12) % 12);
  const stepLen = () => 60 / S.bpm / 4;
  const lockM = m => { if (!S.lock || inScale(m)) return m; for (let d = 1; d < 7; d++) { if (inScale(m - d)) return m - d; if (inScale(m + d)) return m + d; } return m; };   // scale lock: a note outside the key moves to the nearest one inside it
  const muted = ch => ch.mute || (S.channels.some(c => c.solo) && !ch.solo);
  const patHas = p => p && (Object.values(p.steps).some(a => a.some(Boolean)) || Object.values(p.notes).some(a => a.length));
  const empty = () => !S.clips.some(c => c.type === 'audio' || (c.type === 'pat' && patHas(S.patterns[c.ref])));
  const songSteps = () => Math.max(1, ...S.clips.map(c => c.start + c.len)) * STEPS;

  /* ---------- sound sources ---------- */
  const noise = c => { let b = noiseBuf.get(c); if (!b) { b = c.createBuffer(1, c.sampleRate, c.sampleRate); const d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; noiseBuf.set(c, b); } const s = c.createBufferSource(); s.buffer = b; return s; };
  const env = (c, t, a, d, peak) => { const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(.0002, peak), t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); return g; };
  function drumHit(c, out, name, kit, t, v, tune = 1) {
    const bit = kit === 'bit', el = kit === 'electro';
    const osc = (type, f0, f1, sweep, dur, pk) => { const o = c.createOscillator(), g = env(c, t, .002, dur, pk); o.type = bit ? 'square' : type; o.frequency.setValueAtTime(f0 * tune, t); if (f1) o.frequency.exponentialRampToValueAtTime(f1 * tune, t + sweep); o.connect(g).connect(out); o.start(t); o.stop(t + dur + .1); };
    const nz = (type, freq, dur, pk, at = 0) => { const n = noise(c), f = c.createBiquadFilter(), g = env(c, t + at, .001, dur, pk); f.type = type; f.frequency.value = Math.min(18000, freq * tune); if (bit) n.playbackRate.value = .35; n.connect(f).connect(g).connect(out); n.start(t + at); n.stop(t + at + dur + .05); };
    if (name === 'kick') osc('sine', el ? 190 : 150, el ? 34 : 42, el ? .22 : .14, el ? .5 : .32, v * (bit ? .5 : 1.1));
    else if (name === 'snare') { nz(el ? 'bandpass' : 'highpass', el ? 2200 : 1400, el ? .22 : .16, v * .8); osc('triangle', 210, 0, 0, .09, v * (bit ? .25 : .5)); }
    else if (name === 'hat') nz('highpass', 7000, el ? .03 : .045, v * .5);
    else if (name === 'ohat') nz('highpass', 6500, .3, v * .4);
    else if (name === 'clap') [0, .012, .026].forEach(d => nz('bandpass', 1500, .09, v * .5, d));
    else if (name === 'tom') osc('sine', el ? 160 : 190, 80, .2, .3, v * (bit ? .4 : .9));
    else if (name === 'rim') { osc('square', 820, 0, 0, .03, v * .3); nz('bandpass', 3200, .02, v * .4); }
    else if (name === 'cow') { osc('square', 560, 0, 0, .18, v * .16); osc('square', 845, 0, 0, .18, v * .16); }
  }
  function synthNote(c, out, p, m, t, len, v, cutMul = 1, ex) {
    const o = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain(), pk = v * .3, a = Math.max(.002, p.att), cut = clamp(p.cut * cutMul, 60, 18000), end = t + Math.max(len, a + .02), rel = Math.max(.02, p.rel);
    o.type = p.wave; o.frequency.setValueAtTime(hz(m), t); if (p.detune) o.detune.value = p.detune; f.type = 'lowpass'; f.frequency.setValueAtTime(cut, t); f.Q.value = p.res || .7;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(pk, t + a); g.gain.setTargetAtTime(Math.max(.0001, pk * (p.sus || 0)), t + a, Math.max(.01, p.dec) / 3); g.gain.setTargetAtTime(0.0001, end, rel / 3);
    o.connect(f).connect(g).connect(out); const stop = end + rel * 2 + .1; o.start(t); o.stop(stop);
    if (ex && ex.b) o.frequency.linearRampToValueAtTime(hz(m + ex.b), t + Math.max(.03, len));   /* per-note expression: a pitch bend across the note, and vibrato */
    if (ex && ex.m) { const vb = c.createOscillator(), vg = c.createGain(); vb.frequency.value = 5.5; vg.gain.setValueAtTime(0, t); vg.gain.linearRampToValueAtTime(hz(m) * .03 * ex.m, t + Math.min(.25, len / 2)); vb.connect(vg).connect(o.frequency); vb.start(t); vb.stop(stop); }
    if (p.detune) { const o2 = c.createOscillator(); o2.type = p.wave; o2.frequency.setValueAtTime(hz(m), t); o2.detune.value = -p.detune; o2.connect(f); o2.start(t); o2.stop(stop); }
    if (p.hmix) { const o3 = c.createOscillator(), g3 = c.createGain(); o3.frequency.setValueAtTime(hz(m) * (p.harm || 2), t); g3.gain.value = p.hmix; o3.connect(g3).connect(g); o3.start(t); o3.stop(stop); }
    if (p.lfoD) { const l = c.createOscillator(), lg = c.createGain(); l.frequency.value = p.lfoR || 4; lg.gain.value = cut * p.lfoD * .9; l.connect(lg).connect(f.frequency); l.start(t); l.stop(stop); }
  }
  function sampleNote(c, out, ch, m, t, v) {
    const b = bufs.get(ch.sample); if (!b) return; const s = c.createBufferSource(), g = c.createGain(), [a, z] = ch.slice || [0, 1]; s.buffer = b; if (m != null) s.playbackRate.value = Math.pow(2, (m - 60) / 12); g.gain.value = v;
    s.connect(g).connect(out); s.start(t, a * b.duration, Math.max(.02, (z - a) * b.duration)); R && R.c === c && R.srcs.push(s);
  }
  function trig(rig, ch, m, t, v, len, semi = 0, ex) {
    const out = rig.ch[ch.id]; if (!out || muted(ch)) return; const vv = clamp(v ?? .8, .05, 1);
    if (ch.type === 'drum') drumHit(rig.c, out.inp, ch.drum, S.kit, t, vv, Math.pow(2, semi / 12)); else if (ch.type === 'mod') { if (X.modNote) X.modNote(rig.c, out.inp, ch, m ?? 60, t, len || .25, vv, ex); } else if (ch.type === 'synth') synthNote(rig.c, out.inp, ch.synth, m ?? 60, t, len || .25, vv, rig.cut[ch.id] ?? 1, ex); else sampleNote(rig.c, out.inp, ch, ch.type === 'slice' ? null : m, t, vv);
  }

  /* ---------- the mixer graph: channel → its plugins → fader → pan → master → master plugins → speakers ---------- */
  function chainFx(c, slots, out) { let node = out; [...(slots || [])].reverse().forEach(sl => { if (sl.on === false) return; const d = ctx.plugins.sound.find(q => q.id === sl.type); if (!d) return; const i = c.createGain(); d.build(c, i, node, d.params ? vals(d, sl) : {}, { bpm: S.bpm }); node = i; }); return node; }
  const normFx = () => { const eq = k => S.fxp && S.fxp[k] && S.fxp[k].eq; S.fx = normSlots(S.fx, eq('master')); S.audioFx = normSlots(S.audioFx, eq('audio')); S.channels.forEach(ch => ch.fx = normSlots(ch.fx, eq(ch.id))); };
  function rig(c, live) {
    normFx(); const r = { c, ch: {}, cut: {}, srcs: [], master: c.createGain(), an: null }; r.master.gain.value = .8;
    let dest = c.destination; if (live) { r.an = c.createAnalyser(); r.an.fftSize = 1024; r.an.connect(dest); dest = r.an; }
    r.dest = dest; r.out = c.createGain(); r.out.connect(dest); r.master.connect(chainFx(c, S.fx, r.out));
    const strip = (id, vol, pan, fx) => { const inp = c.createGain(), g = c.createGain(), p = c.createStereoPanner ? c.createStereoPanner() : c.createGain(); g.gain.value = vol; if (p.pan) p.pan.value = pan || 0; inp.connect(chainFx(c, fx, g)); g.connect(p).connect(r.master); const o = { inp, g, p }; if (live) { o.an = c.createAnalyser(); o.an.fftSize = 256; g.connect(o.an); } return o; };
    S.channels.forEach(ch => r.ch[ch.id] = strip(ch.id, ch.vol, ch.pan, ch.fx)); r.audio = strip('audio', S.audioVol ?? .9, 0, S.audioFx); r.chain = chainFx; X.rigs.forEach(fn => { try { fn(r, c, live); } catch (e) { /* an add-on stage must not stop the mixer */ } }); return r;
  }
  const audio = () => { if (!ac) { ac = new (window.AudioContext || window.webkitAudioContext)(); R = rig(ac, true); } if (ac.state === 'suspended') ac.resume(); return ac; };
  function rerig() { if (!ac) return; try { R.master.disconnect(); R.srcs.forEach(s => { try { s.stop(); } catch (e) { /* done */ } }); } catch (e) { /* nothing connected */ } R = rig(ac, true); }
  async function prep() { audio(); for (const a of S.audio) if (!bufs.has(a.id)) { try { bufs.set(a.id, await ac.decodeAudioData(await (await fetch(a.data)).arrayBuffer())); } catch (e) { bufs.set(a.id, null); } } }

  /* ---------- sequencing: one function schedules a step for live playback and for rendering ---------- */
  function firePat(rg, p, i, t, g) { const sl = stepLen(); S.channels.forEach(ch => { if (isStep(ch)) { const v = p.steps[ch.id] && p.steps[ch.id][i]; if (v) { const d = p.det && p.det[ch.id], pr = d && d.prob[i] != null ? d.prob[i] : 1, n = d && d.rep[i] ? d.rep[i] : 1, semi = d && d.pit[i] ? d.pit[i] : 0; if (pr >= 1 || Math.random() < pr) for (let k = 0; k < n; k++) trig(rg, ch, null, t + k * sl / n, k ? v * .8 : v, undefined, semi); } } else (p.notes[ch.id] || []).forEach(n => { if (n[0] === i) trig(rg, ch, g != null && X.map ? X.map(ch, n[1], g) : n[1], t, n[3], n[2] * sl, 0, n[4]); }); }); }
  const auVal = (au, f) => au.nodes ? nodeVal(au.nodes, clamp(f, 0, 1), .8, 'l') : curve(au.pts, f);
  const curve = (pts, f) => { const x = clamp(f, 0, 1) * (pts.length - 1), i = Math.floor(x), k = x - i; return pts[i] * (1 - k) + (pts[Math.min(pts.length - 1, i + 1)] ?? pts[i]) * k; };
  function fireSong(rg, g, t, from = 0) {
    const trk = S.trk || [], anySolo = trk.some(x => x && x.solo);
    S.clips.forEach(cl => { const a = Math.round(cl.start * STEPS), z = Math.round((cl.start + cl.len) * STEPS); if (g < a || g >= z || cl.mute) return; const tr = trk[cl.track] || {}; if (tr.mute || (anySolo && !tr.solo)) return;
      if (cl.type === 'pat' && S.patterns[cl.ref]) firePat(rg, S.patterns[cl.ref], (g - a) % STEPS, t, g);
      else if (cl.type === 'audio' && (g === a || g === from || (cl.loop > 0 && (g - a) % cl.loop === 0))) { const b = bufs.get(cl.ref); if (b) { const sl = stepLen(), lp = cl.loop > 0 ? cl.loop : 0, k = lp ? (g - a) % lp : g - a, into = k * sl, off = (cl.off || 0) * sl + into, room = b.duration - off; if (room <= .01) return;   /* a loop clip starts its sound again every cl.loop steps until the region ends */
        const dur = lp ? Math.min(room, Math.min(z - g, lp - k) * sl) : cl.cut ? Math.min(room, (z - g) * sl) : room, s = rg.c.createBufferSource(), gn = rg.c.createGain(), lv = cl.gain ?? 1, fi = (cl.fi || 0) * sl, fo = (cl.fo || 0) * sl;   /* a recording plays to its end at any speed, unless its region was shortened by hand */
        s.buffer = b; gn.gain.setValueAtTime(fi > into ? 0.0001 : lv, t); if (fi > into) gn.gain.linearRampToValueAtTime(lv, t + fi - into); if (fo > 0) { gn.gain.setValueAtTime(lv, Math.max(t, t + dur - fo)); gn.gain.linearRampToValueAtTime(0.0001, t + dur); }
        s.connect(gn).connect(rg.audio.inp); s.start(t, off, dur); rg.srcs.push(s); } }
      else if (cl.type === 'auto') { const au = S.autos.find(x => x.id === cl.ref); if (!au) return; const v = auVal(au, (g - a) / Math.max(1, z - a - 1)), [who, what] = au.target.split('.');
        if (who === 'master') rg.master.gain.setValueAtTime(.8 * v, t); else if (rg.ch[who]) { if (what === 'cut') rg.cut[who] = .12 + v * 1.9; else if (what === 'pan') rg.ch[who].p.pan && rg.ch[who].p.pan.setValueAtTime(v * 2 - 1, t); else rg.ch[who].g.gain.setValueAtTime((CH(who)?.vol ?? .7) * v, t); } }
      else if (X.clip[cl.type] && X.clip[cl.type].fire) X.clip[cl.type].fire(rg, cl, g, a, z, t, from);
    });
  }
  const swung = g => (g % 2 ? (S.swing || 0) * stepLen() : 0);
  const cyc = () => { const c = S.cycle; return c && c.on && c.b > c.a ? c : null; };
  function click(t, accent) { const c = R.c, o = c.createOscillator(), g = env(c, t, .001, .05, accent ? .5 : .3); o.frequency.value = accent ? 1760 : 1175; o.connect(g).connect(c.destination); o.start(t); o.stop(t + .07); }
  function tick() {
    if (endAt && ac.currentTime >= endAt) { endAt = 0; stop(); ph = 0; mark(-1); return; }
    while (!endAt && nextT < ac.currentTime + .12) {
      const g = G, t = nextT + (g >= 0 ? swung(g) : 0);
      if ((S.metro || g < 0) && ((g % 4) + 4) % 4 === 0) click(nextT, ((g % STEPS) + STEPS) % STEPS === 0);
      if (g >= 0) { if (songMode) fireSong(R, g, t, playFrom); else { if (g % STEPS === 0 && queued >= 0) { pat = queued; queued = -1; setTimeout(draw, 0); } firePat(R, P(), g % STEPS, t); } }
      setTimeout(() => mark(g), Math.max(0, (t - ac.currentTime) * 1000));
      nextT += stepLen(); G++; const cy = cyc();
      if (songMode && cy && G >= cy.b * STEPS) { G = playFrom = Math.round(cy.a * STEPS); resetAuto(); }
      else if (songMode && !cy && G >= songSteps()) endAt = nextT;
    }
  }
  function resetAuto() { if (!R) return; const now = ac.currentTime; R.master.gain.cancelScheduledValues(now); R.master.gain.setValueAtTime(.8, now); R.cut = {}; S.channels.forEach(ch => { const o = R.ch[ch.id]; if (o) { o.g.gain.cancelScheduledValues(now); o.g.gain.setValueAtTime(ch.vol, now); if (o.p.pan) { o.p.pan.cancelScheduledValues(now); o.p.pan.setValueAtTime(ch.pan || 0, now); } } }); }
  // song mode plays the arrangement from the playhead (or loops the cycle area); pattern mode loops the pattern open in the editor. A count-in plays one bar of clicks first.
  async function play(song, countIn, over) { stop(); await prep(); prevPat = over || null; songMode = !!song; playing = true; endAt = 0; const cy = cyc();
    if (songMode && ph >= songSteps() && !cy) ph = 0; if (songMode && cy && (ph < cy.a * STEPS || ph >= cy.b * STEPS)) ph = Math.round(cy.a * STEPS);
    G = playFrom = songMode ? ph : 0; if (countIn) G -= STEPS; nextT = ac.currentTime + .06; tick(); timer = setInterval(tick, 30); bar(); if (songMode) TP.tell('play', 'sound', phSec()); }
  function stop() { if (timer) clearInterval(timer); timer = null; const was = playing; playing = false; endAt = 0; prevPat = null; loopPrev = null; curStep = -1; queued = -1; if (R) { R.srcs.forEach(s => { try { s.stop(); } catch (e) { /* done */ } }); R.srcs = []; resetAuto(); } mark(-2); if (open && was) bar(); if (was && TP) TP.tell('pause', 'sound', phSec()); }
  function mark(g) {
    root.querySelectorAll('.sq-now').forEach(e => e.classList.remove('sq-now'));
    if (playing && g >= -STEPS && g !== -2) { curStep = ((g % STEPS) + STEPS) % STEPS; if (songMode && g >= 0) ph = g; if (!songMode && g >= 0) root.querySelectorAll(`[data-step="${curStep}"]`).forEach(e => e.classList.add('sq-now')); }
    lcd(g); head();
  }

  /* ---------- render the whole song to audio (for saving, for games and for the Video Studio) ---------- */
  async function renderSong() {
    await prep(); const n = songSteps(), sl = stepLen(), c = new OfflineAudioContext(2, Math.ceil((n * sl + 1.6) * 44100), 44100), rg = rig(c, false);
    for (let g = 0; g < n; g++) fireSong(rg, g, g * sl + .02 + swung(g), 0); return c.startRendering();
  }
  function wav(buf) {
    const n = buf.length, ch = buf.numberOfChannels, out = new DataView(new ArrayBuffer(44 + n * ch * 2)), w = (o, s) => [...s].forEach((c, i) => out.setUint8(o + i, c.charCodeAt(0)));
    w(0, 'RIFF'); out.setUint32(4, 36 + n * ch * 2, true); w(8, 'WAVEfmt '); out.setUint32(16, 16, true); out.setUint16(20, 1, true); out.setUint16(22, ch, true); out.setUint32(24, buf.sampleRate, true); out.setUint32(28, buf.sampleRate * ch * 2, true); out.setUint16(32, ch * 2, true); out.setUint16(34, 16, true); w(36, 'data'); out.setUint32(40, n * ch * 2, true);
    const d = Array.from({ length: ch }, (_, i) => buf.getChannelData(i)); let o = 44; for (let i = 0; i < n; i++) for (let k = 0; k < ch; k++) { out.setInt16(o, Math.max(-1, Math.min(1, d[k][i])) * 32767, true); o += 2; }
    return new Blob([out], { type: 'audio/wav' });
  }
  async function exportWav() { if (empty()) return ctx.toast('Your song is empty. Add some notes and put a pattern on the playlist first.'); ctx.toast('Mixing your song…'); const b = wav(await renderSong()); if (await ctx.download((($('proj-name').value || 'song').replace(/[^\w\- ]+/g, '').trim() || 'song') + '.wav', b)) ctx.toast('Your song is saved as a WAV sound file.'); }
  // Stems: every playlist track on its own, from bar 1 to the end of the song, so they line up when dropped into any other mixer
  function stemTracks() { const trk = S.trk || []; return trk.map((t, i) => ({ t, i })).filter(({ t, i }) => t && !t.mute && S.clips.some(c => c.track === i && !c.mute)); }
  // how loud a bounced stem is: its peak and average level in dB below full scale, for the mix notes
  const levels = buf => { let pk = 0, sum = 0, n = 0; for (let c = 0; c < buf.numberOfChannels; c++) { const d = buf.getChannelData(c); for (let i = 0; i < d.length; i += 4) { const v = Math.abs(d[i]); if (v > pk) pk = v; sum += v * v; n++; } }
    const db = v => v > 0 ? Math.round(20 * Math.log10(v) * 10) / 10 : -Infinity; return { peak: db(pk), avg: db(Math.sqrt(sum / Math.max(1, n))) }; };
  const dbTxt = v => v === -Infinity ? 'silent' : v + ' dB';
  async function exportStems(dest = 'zip') { if (empty()) return ctx.toast('Your song is empty. Add some notes and put a pattern on the playlist first.');
    const list = stemTracks(); if (!list.length) return ctx.toast('No track has a region to export. Put a pattern or sound on the playlist first.');
    const keep = (S.trk || []).map(t => t ? !!t.solo : false), base = (($('proj-name').value || 'song').replace(/[^\w\- ]+/g, '').replace(/\s+/g, ' ').trim() || 'song'), files = [], used = new Set();
    try { for (let k = 0; k < list.length; k++) { const { t, i } = list[k]; ctx.toast('Bouncing stem ' + (k + 1) + ' of ' + list.length + ': ' + (t.name || 'Track ' + (i + 1)) + '…');
        S.trk.forEach((x, j) => { if (x) x.solo = j === i; }); const buf = await renderSong(), b = wav(buf), lv = levels(buf);
        let nm = String(k + 1).padStart(2, '0') + ' ' + (String(t.name || 'Track ' + (i + 1)).replace(/[^\w\- ]+/g, '').trim() || 'Track ' + (i + 1)); while (used.has(nm)) nm += '-2'; used.add(nm);
        files.push({ name: nm + '.wav', data: new Uint8Array(await b.arrayBuffer()), blob: b, label: String(t.name || 'Track ' + (i + 1)), lv }); }
      S.trk.forEach((x, j) => { if (x) x.solo = keep[j]; }); const mixBuf = await renderSong(), mb = wav(mixBuf); files.push({ name: '00 Full mix.wav', data: new Uint8Array(await mb.arrayBuffer()), blob: mb, label: 'Full mix', lv: levels(mixBuf) });
    } finally { S.trk.forEach((x, j) => { if (x) x.solo = keep[j]; }); }
    files.push({ name: 'README.txt', data: 'Stems from "' + base + '" made in Nexus Studio.\nEach file is one track, starting at the beginning of the song, ' + (S.bpm || '') + (S.bpm ? ' BPM' : '') + '.\nDrop them all in at the same start time and they line up.\n' });
    // mix notes: a level for every stem, and what to listen for, so the remix starts from a plan
    const wavs = files.filter(f => f.lv), loud = wavs.filter(f => f.label !== 'Full mix').sort((a, b) => b.lv.avg - a.lv.avg);
    const notes = ['MIX NOTES for "' + base + '"', '', 'Stem'.padEnd(24) + 'Loudest'.padEnd(12) + 'Average', ...wavs.map(f => f.label.slice(0, 22).padEnd(24) + dbTxt(f.lv.peak).padEnd(12) + dbTxt(f.lv.avg)), '',
      loud.length ? 'Loudest part of the song: ' + loud[0].label + '. Quietest: ' + loud[loud.length - 1].label + '.' : '', ...wavs.filter(f => f.lv.peak > -0.5).map(f => 'Watch out: ' + f.label + (f.lv.peak > 0 ? ' goes past the top' : ' touches the top') + ' (loudest ' + dbTxt(f.lv.peak) + '; 0 dB is the limit). Turn it down so it does not crackle.'),
      'Try this: mute one stem at a time and listen. Which one carries the feeling of the song?'].filter(x => x !== '');
    files.push({ name: 'Mix notes.txt', data: notes.join('\n') + '\n' });
    if (dest === 'library') { if (!ctx.library || !ctx.library.add) return ctx.toast('The Library is not open in this project.'); let n = 0; for (const f of wavs) { const id = await ctx.library.add({ kind: 'audio', name: (f.label === 'Full mix' ? 'Mix' : 'Stem') + ' · ' + f.label, blob: f.blob }); if (id) { n++; if (ctx.library.setTags) ctx.library.setTags(id, ['remix kit', base.slice(0, 24)]); } }
      if (n) ctx.toast('Remix kit ready: ' + n + ' sounds in the Library, tagged "remix kit". Drag them into Video or another song.'); return; }
    if (await ctx.download(base + '-stems.zip', new Blob([makeZip(files)], { type: 'application/zip' }))) ctx.toast('Saved ' + list.length + ' stem' + (list.length === 1 ? '' : 's') + ' and the full mix in a zip.'); }
  ctx.songAudio = async () => empty() ? null : { blob: wav(await renderSong()), seconds: songSteps() * stepLen() };
  // game music: loop the song while the world is playing
  bus.on('mode', async () => {
    if (gameSrc) { try { gameSrc.stop(); } catch (e) { /* already stopped */ } gameSrc = null; }
    const s = ctx.project.song; if (!ctx.playing || !s || !s.inGame) return; if (s !== S) load(); if (empty()) return;
    const buf = await renderSong(); if (!ctx.playing) return; audio(); const src = ac.createBufferSource(), g = ac.createGain(); g.gain.value = .5; src.buffer = buf; src.loop = true; src.loopEnd = songSteps() * stepLen(); src.connect(g).connect(ac.destination); src.start(); gameSrc = src;
  });
  // one-shot sounds for the World: code blocks and triggers can play any channel by name
  ctx.playSound = name => { const s = ctx.project.song; if (!s) return false; if (s !== S) load(); const ch = S.channels.find(c => c.name.toLowerCase() === String(name).toLowerCase()) || CH(name); if (!ch) return false; audio(); trig(R, ch, 60, ac.currentTime + .01, .9, .3); return true; };
  ctx.soundNames = () => { const s = ctx.project.song; return (s && s.channels ? s.channels : fresh().channels).map(c => c.name); };

  /* ---------- playing live: computer keyboard, on-screen keys, MIDI keyboards and game controllers ---------- */
  function noteOn(m, v = .85) { audio(); m = lockM(m); let ch = SEL(); if (isStep(ch)) { ch = S.channels.find(c => !isStep(c)); if (!ch) return; sel = ch.id; }   /* the keys always play an instrument, never a drum */ trig(R, ch, m, ac.currentTime + .005, v, .35); root.querySelector(`[data-key="${m}"]`)?.classList.add('down');
    if (rec && playing && !songMode && !isStep(ch)) { const p = P(), s = Math.max(0, curStep), n = [s, m, 1, v]; (p.notes[ch.id] = p.notes[ch.id] || []).push(n); held.set(m, n); save(); if (view === 'roll') draw(); } }
  function noteOff(m) { root.querySelector(`[data-key="${m}"]`)?.classList.remove('down'); const n = held.get(m); if (!n) return; held.delete(m); n[2] = clamp(curStep - n[0] + 1, 1, STEPS - n[0]); save(); if (view === 'roll') draw(); }
  function padHit(i) { const chs = S.channels.filter(isStep), ch = chs[i]; if (!ch) return; audio(); trig(R, ch, null, ac.currentTime + .005, .9); root.querySelector(`[data-pad="${ch.id}"]`)?.animate([{ filter: 'brightness(2)' }, { filter: 'none' }], 180);
    if (rec && playing && !songMode) { const p = P(); (p.steps[ch.id] = p.steps[ch.id] || Array(STEPS).fill(0))[Math.max(0, curStep)] = .9; save(); } }
  async function midiConnect() {
    if (!navigator.requestMIDIAccess) return ctx.toast('This browser has no MIDI support. MIDI keyboards work in Chrome and Edge on a computer or Chromebook, not on iPad or iPhone.', { ms: 7000 });
    try { const acc = await navigator.requestMIDIAccess(), hook = () => acc.inputs.forEach(inp => inp.onmidimessage = e => { const [st, d1, d2] = e.data, cmd = st & 0xf0; if (!open) return; if (cmd === 0x90 && d2 > 0) noteOn(d1, d2 / 127); else if (cmd === 0x80 || (cmd === 0x90 && d2 === 0)) noteOff(d1); });
      hook(); acc.onstatechange = hook; midiOn = true; ctx.toast(acc.inputs.size ? 'MIDI keyboard connected. Play it to hear the selected instrument.' : 'MIDI is on. Plug in a keyboard and play.'); bar();
    } catch (e) { ctx.toast('MIDI is blocked on this page, so a MIDI keyboard cannot be used here.', { ms: 6000 }); }
  }
  function loop() { rafId = 0; if (!open) return;
    if (view === 'pads' && navigator.getGamepads) { try { const gp = [...navigator.getGamepads()].find(Boolean); if (gp) gp.buttons.slice(0, 8).forEach((b, i) => { if (b.pressed && !padPrev[i]) padHit(i); padPrev[i] = b.pressed; }); } catch (e) { /* controllers are blocked on this page */ } }
    if (view === 'mixer' && R) { const d = new Uint8Array(256); root.querySelectorAll('[data-meter]').forEach(el => { const an = el.dataset.meter === 'master' ? R.an : (R.ch[el.dataset.meter] || (R.bus && R.bus[el.dataset.meter]) || R.audio).an; if (!an) return; const a = d.subarray(0, Math.min(256, an.fftSize)); an.getByteTimeDomainData(a); let pk = 0; for (let i = 0; i < a.length; i++) pk = Math.max(pk, Math.abs(a[i] - 128)); el.style.height = Math.min(100, pk / 128 * 140) + '%'; });
      const sp = root.querySelector('.mx-spec'), sc = root.querySelector('.mx-scope'), cs = getComputedStyle(root), col = cs.getPropertyValue('--ac'), col2 = cs.getPropertyValue('--mag');
      if (sp) { const x = sp.getContext('2d'), f = new Uint8Array(R.an.frequencyBinCount); R.an.getByteFrequencyData(f); x.clearRect(0, 0, sp.width, sp.height); const n = 48; for (let i = 0; i < n; i++) { const v = f[Math.floor(Math.pow(i / n, 2) * f.length * .7)] / 255; x.fillStyle = i % 2 ? col : col2; x.fillRect(i * sp.width / n, sp.height * (1 - v), sp.width / n - 1, sp.height * v); } }
      if (sc) { const x = sc.getContext('2d'), w = new Uint8Array(512); R.an.getByteTimeDomainData(w); x.clearRect(0, 0, sc.width, sc.height); x.strokeStyle = col; x.lineWidth = 2; x.beginPath(); for (let i = 0; i < 512; i++) { const y = w[i] / 255 * sc.height; i ? x.lineTo(i / 511 * sc.width, y) : x.moveTo(0, y); } x.stroke(); } }
    if (view === 'pads' || view === 'mixer') rafId = requestAnimationFrame(loop);
  }

  /* ---------- recordings and imported sounds ---------- */
  const toData = blob => new Promise(r => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(blob); });
  async function addAudio(blob, name) { audio(); const data = await toData(blob); let b; try { b = await ac.decodeAudioData(await blob.arrayBuffer()); } catch (e) { ctx.toast('That file is not a sound this browser can play.'); return null; } const a = { id: uid(), name: name.replace(/\.[^.]+$/, '').slice(0, 24) || 'Sound', data, dur: b.duration }; bufs.set(a.id, b); S.audio.push(a); if (data.length > 6e6) ctx.toast('That is a long sound. It will make your saved project file large.'); save(); return a; }
  const fileIn = h('input', { type: 'file', accept: 'audio/*', hidden: true, onchange: async e => { const f = e.target.files[0]; e.target.value = ''; if (f) gotAudio(await addAudio(f, f.name)); } }); root.append(fileIn);
  let audioWant = 'clip';
  function gotAudio(a) { if (!a) return; if (audioWant === 'channel') { const ch = { id: uid(), name: a.name, type: 'sample', sample: a.id, vol: .8, pan: 0, fx: [] }; S.channels.push(ch); sel = ch.id; rerig(); ctx.toast(a.name + ' is now an instrument. Open the Piano roll to play it at different pitches.'); } else { brush = 'audio:' + a.id; placeAt('audio', a.id); ctx.toast(a.name + ' is on the tracks at the playhead. Drag it to move it.'); } save(); draw(); }
  // The microphone is not available on this platform: a recording is made on the device and imported as a file.
  function micToggle(want) { audioWant = want || 'clip'; fileIn.click(); }

  /* ---------- AI and other helpers write through these: checked, clamped, one undo step ---------- */
  // beat = { bpm, scale, lead, kick:[16], snare:[16], hat:[16], clap:[16], leadNotes:[[step,row,len]], bassNotes:[[step,row,len]] }. Rows count up the scale from the root.
  const rowMidi = (row, bass) => { const sc = SCALES[S.scale], n = sc.length; return (bass ? 36 : 60) + ROOT_SEMI[S.root] + sc[row % n] + 12 * Math.floor(row / n); };
  const beatNotes = (a, bass) => (Array.isArray(a) ? a : []).filter(Array.isArray).slice(0, 24).map(([s2, r2, l]) => { const st = clamp(s2 | 0, 0, STEPS - 1); return [st, clamp(rowMidi(clamp(r2 | 0, 0, 9), bass), LO, HI), clamp(l | 0 || 1, 1, Math.min(8, STEPS - st)), .8]; });
  function applyBeat(d, o = {}) {
    if (!d || typeof d !== 'object' || Array.isArray(d)) return { ok: false, count: 0, note: 'There was no beat to add.' };
    if (ctx.project.song !== S) load();
    const firstEmpty = S.patterns.findIndex(q => !patHas(q)); let to = pat;
    if (Number.isInteger(o.pattern)) to = clamp(o.pattern, 0, S.patterns.length - 1);
    else if (o.pattern === 'current') to = pat;
    else if (patHas(S.patterns[pat]) || o.pattern === 'new') { if (firstEmpty >= 0) to = firstEmpty; else if (S.patterns.length < 12) { S.patterns.push(blankPat(String.fromCharCode(65 + S.patterns.length))); to = S.patterns.length - 1; } }
    const p = S.patterns[to]; let count = 0;
    if (typeof d.scale === 'string' && SCALES[d.scale]) S.scale = d.scale; if (Number.isFinite(+d.bpm) && +d.bpm > 40 && +d.bpm < 240) S.bpm = clamp(Math.round(+d.bpm), 60, 180);
    S.channels.forEach(ch => { if (ch.type === 'drum' && Array.isArray(d[ch.drum])) { p.steps[ch.id] = Array.from({ length: STEPS }, (_, i) => d[ch.drum][i] ? .8 : 0); count += p.steps[ch.id].filter(Boolean).length; } });
    const lead = S.channels.find(c => c.role === 'lead') || S.channels.find(c => c.type === 'synth'), bass = S.channels.find(c => c.role === 'bass');
    if (lead && Array.isArray(d.leadNotes)) { p.notes[lead.id] = beatNotes(d.leadNotes, false); count += p.notes[lead.id].length; if (typeof d.lead === 'string' && Object.prototype.hasOwnProperty.call(PRESETS, d.lead)) { lead.preset = d.lead; lead.synth = { ...PRESETS[d.lead] }; } }
    if (bass && Array.isArray(d.bassNotes)) { p.notes[bass.id] = beatNotes(d.bassNotes, true); count += p.notes[bass.id].length; }
    if (!count) return { ok: false, count: 0, note: 'That beat had no notes in it.' };
    pat = to; brush = 'pat:' + to; if (lead && Array.isArray(d.leadNotes)) sel = lead.id; if (R) rerig(); save();
    if (open) { draw(); if (o.play !== false) play(false); }
    return { ok: true, count, pattern: to, note: 'A starting beat is in pattern ' + p.name + '. Change it until it sounds like yours.' };
  }
  // hear notes ([[step,row,len]] or a whole beat) once, without changing the song
  function audition(x) {
    if (ctx.project.song !== S) load(); const d = Array.isArray(x) ? { leadNotes: x } : (x && typeof x === 'object' ? x : null); if (!d) return { ok: false, count: 0 };
    audio(); const t0 = ac.currentTime + .06, sl = stepLen(); let count = 0;
    const lead = S.channels.find(c => c.role === 'lead') || S.channels.find(c => c.type === 'synth'), bass = S.channels.find(c => c.role === 'bass');
    S.channels.forEach(ch => { if (ch.type === 'drum' && Array.isArray(d[ch.drum])) d[ch.drum].slice(0, STEPS).forEach((v, i) => { if (v) { trig(R, ch, null, t0 + i * sl, .8); count++; } }); });
    if (lead) beatNotes(d.leadNotes, false).forEach(n => { trig(R, lead, n[1], t0 + n[0] * sl, .8, n[2] * sl); count++; });
    if (bass) beatNotes(d.bassNotes, true).forEach(n => { trig(R, bass, n[1], t0 + n[0] * sl, .8, n[2] * sl); count++; });
    return { ok: count > 0, count };
  }
  function summary() {
    if (ctx.project.song && ctx.project.song !== S) load(); const p = S.patterns[pat] || S.patterns[0];
    const midiRow = (m, bassOct) => { let best = 0, bd = 99; for (let r = 0; r < 10; r++) { const dd = Math.abs(rowMidi(r, bassOct) - m); if (dd < bd) { bd = dd; best = r; } } return best; };
    const lead = S.channels.find(c => c.role === 'lead') || S.channels.find(c => c.type === 'synth'), bass = S.channels.find(c => c.role === 'bass');
    const j = { bpm: S.bpm, scale: S.scale, root: S.root, lead: lead && PRESETS[lead.preset] ? lead.preset : undefined };
    S.channels.forEach(ch => { if (ch.type === 'drum' && ['kick', 'snare', 'hat', 'clap'].includes(ch.drum) && !j[ch.drum]) j[ch.drum] = Array.from({ length: STEPS }, (_, i) => (p.steps[ch.id] || [])[i] ? 1 : 0); });
    if (lead) j.leadNotes = (p.notes[lead.id] || []).slice(0, 24).map(n => [n[0], midiRow(n[1], false), n[2]]); if (bass) j.bassNotes = (p.notes[bass.id] || []).slice(0, 24).map(n => [n[0], midiRow(n[1], true), n[2]]);
    return S.bpm + ' bpm, key ' + S.root + ' ' + S.scale + (S.swing ? ', swing ' + Math.round(S.swing * 200) + '%' : '') + '. Channels: ' + S.channels.map(c => c.name).join(', ') + '. ' + S.patterns.length + ' patterns (' + S.patterns.filter(patHas).map(q => q.name).join(', ') + ' have notes), ' + S.clips.length + ' regions on the tracks, about ' + Math.round(songSteps() * stepLen()) + ' s long' + (S.inGame ? ', plays in the game' : '') + '. Editing pattern ' + p.name + '. PATTERN ' + p.name + ' JSON: ' + JSON.stringify(j);
  }
  const noAI = () => { if (!ctx.ai) ctx.toast('The AI helper is not available here. Open this studio inside Claude to use it.'); };


  /* ---------- screen: laid out like a professional DAW (Logic Pro). A brand bar with the studio tabs; a control bar with
     icon-only view buttons, the transport and the display; a toolbar with the tool menus, snap and zoom; Library and
     Inspector on the left, the Tracks area in the middle, Editors, Mixer or Smart Controls under it, and List Editors,
     Note Pad, Loops or Browsers on the right. Every icon button names itself on hover and in Quick Help. ---------- */
  if (!document.querySelector('link[href="sound.css"]')) document.head.append(h('link', { rel: 'stylesheet', href: 'sound.css' }));
  const IC = {
    library: 'M4 4h16v5H4zM5 9v11h14V9M9.5 13h5', inspector: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 11v6M12 7.6v.01', toolbar: 'M3 5h18v14H3zM3 10h18M6.5 7.5h.01M9.5 7.5h.01M12.5 7.5h.01',
    help: 'M9.5 9a2.5 2.5 0 1 1 3.6 2.2c-.8.5-1.1 1-1.1 1.8M12 17h.01M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z', smart: 'M12 8a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM12 15l3.2-3.2M12 2v2.5M4.5 4.8l1.8 1.8M19.5 4.8l-1.8 1.8',
    mixer: 'M6 3v18M12 3v18M18 3v18M3.5 15h5M9.5 8h5M15.5 12h5', editors: 'M8.5 7a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0zM8.5 17a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0zM8 8.5L20 17M8 15.5L20 7',
    list: 'M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01', notes: 'M5 3h11l3 3v15H5zM8 9h8M8 13h8M8 17h5M15 3v4h4', loops: 'M12 12c-2-3-4-4.5-6-4.5a4.5 4.5 0 0 0 0 9c2 0 4-1.5 6-4.5s4-4.5 6-4.5a4.5 4.5 0 0 1 0 9c-2 0-4-1.5-6-4.5z',
    browser: 'M3 6h6l2 2h10v11H3zM3 11h18', begin: 'M6 5v14M19 5.5L9 12l10 6.5z', rew: 'M11.5 5.5L3.5 12l8 6.5zM20.5 5.5l-8 6.5 8 6.5z', fwd: 'M12.5 5.5l8 6.5-8 6.5zM3.5 5.5l8 6.5-8 6.5z',
    stop: 'M6.5 6.5h11v11h-11z', play: 'M7 4.5l12.5 7.5L7 19.5z', pause: 'M7 5h3.5v14H7zM13.5 5H17v14h-3.5z', rec: 'M12 5.5a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13z',
    cycle: 'M17 3l3 3-3 3M4 11V9.5A3.5 3.5 0 0 1 7.5 6H20M7 21l-3-3 3-3M20 13v1.5a3.5 3.5 0 0 1-3.5 3.5H4', metro: 'M9.5 3h5l4.5 18H5zM12 16l5-11M7 15.5h10', countin: 'M4 19h16M6 15v4M10 11v8M14 15v4M18 7v12',
    pointer: 'M6 3l12.5 9-6 1.2L9.5 19z', pencil: 'M4 20l4.2-1L19 8.2 15.8 5 5 15.8zM13.8 7l3.2 3.2', eraser: 'M8 20h12M4.5 15.5l9.5-9.5 5 5-8.5 8.5H8.5z', text: 'M8 4h8M12 4v16M8 20h8',
    scissors: 'M8.5 7a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0zM8.5 17a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0zM8 8.5L20 17M8 15.5L20 7', glue: 'M9 3h6v4H9zM8 7h8v4l2 3v7H6v-7l2-3z',
    zoom: 'M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zM15.5 15.5L21 21M8 10.5h5M10.5 8v5', fade: 'M3 19L18 5M3 19h18M18 5a1.2 1.2 0 1 0 0 .01', marquee: 'M12 3v7M12 14v7M3 12h7M14 12h7',
    gain: 'M4 19v-5M8 19V9M12 19v-7M16 19V6M20 19v-9M15 4l1-1 1 1', undo: 'M9 14L4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3', redo: 'M15 14l5-5-5-5M20 9H10a6 6 0 0 0 0 12h3',
    sparkle: 'M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM19 16l.7 2.3L22 19l-2.3.7L19 22l-.7-2.3L16 19l2.3-.7z', video: 'M3 6h12v12H3zM15 10l6-3.5v11L15 14z',
    download: 'M12 4v12M7 11l5 5 5-5M4 20h16', game: 'M6.5 8h11A3.5 3.5 0 0 1 21 11.5v3a2.5 2.5 0 0 1-4.4 1.6L15 14H9l-1.6 2.1A2.5 2.5 0 0 1 3 14.5v-3A3.5 3.5 0 0 1 6.5 8zM8 10.5v3M6.5 12h3M16 11h.01M17.5 13h.01',
    plus: 'M12 5v14M5 12h14', close: 'M6 6l12 12M18 6L6 18', chev: 'M7 10l5 5 5-5', power: 'M12 3v8M7.2 6.2a7 7 0 1 0 9.6 0', mic: 'M12 3a3 3 0 0 1 3 3v6a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3zM5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21',
    upload: 'M12 16V4M7 9l5-5 5 5M4 20h16', trash: 'M4 7h16M10 4h4M6 7l1 13h10l1-13', keys: 'M3 6h18v12H3zM7 6v7M11 6v7M15 6v7M19 6v7M5.5 13h3M13.5 13h3', minus: 'M5 12h14', speaker: 'M4 10v4h4l5 4V6L8 10H4zM16 9a4 4 0 0 1 0 6',
  };
  const FILLED = new Set(['begin', 'rew', 'fwd', 'stop', 'play', 'pause', 'rec', 'pointer']);
  const ico = n => { const NS = 'http://www.w3.org/2000/svg', s = document.createElementNS(NS, 'svg'), p = document.createElementNS(NS, 'path'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', 'lx-ic' + (FILLED.has(n) ? ' fill' : '')); s.setAttribute('aria-hidden', 'true'); p.setAttribute('d', IC[n] || IC.help); s.append(p); return s; };
  // an icon-only button: its name shows as a hover label, and Quick Help shows the longer explanation
  const ib = (icn, tip, fn, o = {}) => h('button', { type: 'button', class: 'lx-ib' + (o.on ? ' on' : '') + (o.cls ? ' ' + o.cls : ''), 'aria-label': tip, 'data-tip': tip + (o.key ? '  ' + o.key : ''), 'data-help': o.help || null, 'aria-pressed': o.tog ? String(!!o.on) : null, disabled: !!o.dis, onclick: fn }, ico(icn), o.txt ? h('span', null, o.txt) : null);
  const btn = (label, fn, title, cls) => h('button', { type: 'button', class: cls || '', title: title || label, onclick: fn }, label);
  const tog = (label, on, fn, title) => h('button', { type: 'button', class: on ? 'on' : '', 'aria-pressed': String(!!on), title: title || label, onclick: fn }, label);
  const slider = (label, o, k, min, max, step, after, fmt = v => v) => h('label', { class: 'sd-knob' }, h('span', null, label), h('input', { type: 'range', min, max, step, value: o[k] ?? 0, 'aria-label': label, oninput: e => { o[k] = +e.target.value; e.target.nextSibling.textContent = fmt(o[k]); save(); after && after(); } }), h('em', null, fmt(o[k] ?? 0)));

  // what is showing. view is the lower pane: an editor (rack, roll, pads, auto, audio), the mixer, Smart Controls, or '' for none
  let left = { lib: false, insp: innerWidth > 1100 }, right = '', showTools = true, help = false, edTab = 'roll', botH = 0, mt = false, listTab = 'regions', loopCat = 'All', loopQ = '';
  view = 'roll';
  let tool = 'pointer', tool2 = 'pencil', bw = 56, selTrk = 0, picked = new Set(), menuEl = null;
  const TOOLS = [['pointer', 'Pointer Tool', 'Select, move and resize regions. Drag an empty spot to select several. Double-click a region to open it in the Editor.', 'P'],
    ['pencil', 'Pencil Tool', 'Click an empty spot on a track to add a region of what New regions is set to. Drag to make it longer.', 'N'],
    ['eraser', 'Eraser Tool', 'Click or drag across regions to delete them.', 'E'], ['text', 'Text Tool', 'Click a region to give it a name.', 'T'],
    ['scissors', 'Scissors Tool', 'Click a region to cut it in two at that spot. The cut lands on the snap grid.', 'I'], ['glue', 'Join Tool', 'Click a region to join it to the next one on its track. They must use the same pattern or sound and touch.', 'J'],
    ['solo', 'Solo Tool', 'Hold the mouse on a region to hear only that track, starting there.', 'S'], ['mute', 'Mute Tool', 'Click a region to mute or unmute it.', 'M'],
    ['zoom', 'Zoom Tool', 'Click to zoom in on that spot. Shift-click to zoom out.', 'Z'], ['fade', 'Fade Tool', 'Drag across the start of an audio region to fade it in, or across the end to fade it out.', 'A'],
    ['marquee', 'Marquee Tool', 'Drag a box to select every region it touches. Press Delete to remove them.', 'R'], ['gain', 'Gain Tool', 'Drag an audio region up or down to make it louder or quieter.', 'G']];
  const toolOf = id => TOOLS.find(t => t[0] === id) || TOOLS[0];
  const LETTER = { solo: 'S', mute: 'M' };
  const tIco = id => LETTER[id] ? h('b', { class: 'lx-letter', 'aria-hidden': 'true' }, LETTER[id]) : ico(id);
  const q16 = v => Math.round(v * 16) / 16;
  const snapU = () => { const sn = S.snap || {}; if (sn.on === false) return 1 / 16; const v = sn.v || 'smart'; return v === 'bar' ? 1 : v === 'beat' ? .25 : v === 'div' ? 1 / 16 : bw >= 110 ? .25 : 1; };
  const snapTo = (fb, u = snapU()) => Math.max(0, Math.floor(fb / u + 1e-6) * u);
  const nT = () => { S.trk = S.trk || []; const n = Math.max(TRACKS, S.trk.length, ...S.clips.map(c => c.track + 1)); for (let i = 0; i < n; i++) S.trk[i] = S.trk[i] || { name: 'Track ' + (i + 1) }; return n; };
  const trackLabel = (tr, i) => { if (!/^Track \d+$/.test(tr.name || '')) return tr.name; const cl = S.clips.filter(c => c.track === i).sort((a, b) => a.start - b.start)[0]; return cl ? regionName(cl).slice(0, 18) : tr.name; };   // an unnamed track shows what plays on it
  const songBars = () => Math.max(1, ...S.clips.map(c => c.start + c.len));
  const laneBars = () => Math.max(BARS, Math.ceil(songBars()) + 8, S.cycle ? Math.ceil(S.cycle.b) + 4 : 0);
  const regionName = cl => cl.name || (X.clip[cl.type] ? X.clip[cl.type].name(cl) : cl.type === 'pat' ? 'Pattern ' + (S.patterns[cl.ref]?.name || '?') : cl.type === 'audio' ? (S.audio.find(a => a.id === cl.ref)?.name || 'Sound') : (S.autos.find(a => a.id === cl.ref)?.name || 'Automation'));
  const hueOf = cl => X.clip[cl.type] ? X.clip[cl.type].hue || '#8b5cf6' : cl.type === 'pat' ? HUES[cl.ref % HUES.length] : cl.type === 'audio' ? '#22b8cf' : '#f2a516';
  const fmtPos = st => { const s = Math.max(0, Math.round(st)); return (Math.floor(s / STEPS) + 1) + ' ' + (Math.floor(s % STEPS / 4) + 1) + ' ' + (s % 4 + 1); };
  const fmtTime = sec => { const m = Math.floor(sec / 60), s = sec - m * 60; return m + ':' + (s < 10 ? '0' : '') + s.toFixed(1); };
  function placeAt(type, ref, len) {
    const st = q16(ph / STEPS); if (type === 'audio') { const a = S.audio.find(x => x.id === ref); len = Math.max(.25, Math.ceil(a.dur / (STEPS * stepLen()) * 4) / 4); } len = len || (type === 'auto' ? 2 : 1);
    nT(); const free = k => !S.clips.some(c => c.track === k && c.start < st + len && c.start + c.len > st); let t = selTrk; if (!free(t)) { t = 0; while (!free(t)) t++; }
    selClip = { id: uid(), track: t, start: st, len, type, ref }; picked = new Set([selClip]); S.clips.push(selClip); nT(); return selClip;
  }

  const brandBar = h('div', { class: 'st-top lx-brand' }), ctrl = h('div', { class: 'lx-ctrl nx-toolbar', role: 'toolbar', 'aria-label': 'Control bar' }), toolRow = h('div', { class: 'lx-tools nx-toolbar', role: 'toolbar', 'aria-label': 'Toolbar' });
  const work = h('div', { class: 'lx-work' }), foot = h('div', { class: 'lx-foot' }, h('span', { class: 'lx-status nx-status' }), h('div', { class: 'tt-prototype lx-credit', 'aria-hidden': 'true' }), h('span', { class: 'lx-foot-r' }));
  const tipEl = h('div', { class: 'lx-tip', role: 'tooltip', hidden: true }), qh = h('aside', { class: 'lx-qh', 'aria-live': 'polite', hidden: true }, h('b', null, 'Quick Help'), h('p', null, 'Point at anything to learn what it does.'));
  root.append(brandBar, ctrl, toolRow, work, foot, tipEl, qh);
  const body = work;

  // hover labels and Quick Help
  let tipT = 0;
  root.addEventListener('pointerover', e => { const t = e.target.closest && e.target.closest('[data-tip],[title]'); if (!t || !root.contains(t)) return;
    if (help) { const name = t.dataset.tip || t.getAttribute('aria-label') || t.title, more = t.dataset.help || (t.dataset.tip ? '' : ''); qh.replaceChildren(h('b', null, (name || '').replace(/\s{2}\S+$/, '')), h('p', null, more || t.title || 'Point at anything to learn what it does.')); }
    if (!t.dataset.tip) return; clearTimeout(tipT); tipT = setTimeout(() => { const r = t.getBoundingClientRect(); tipEl.textContent = t.dataset.tip; tipEl.hidden = false; const w = tipEl.offsetWidth; tipEl.style.left = clamp(r.left + r.width / 2 - w / 2, 6, innerWidth - w - 6) + 'px'; tipEl.style.top = (r.bottom + 8 + 30 > innerHeight ? r.top - 34 : r.bottom + 8) + 'px'; }, 380); });
  root.addEventListener('pointerout', e => { if (e.target.closest && e.target.closest('[data-tip]')) { clearTimeout(tipT); tipEl.hidden = true; } });
  root.addEventListener('pointerdown', () => { clearTimeout(tipT); tipEl.hidden = true; }, true);
  const status = list => { if (ctx.status) ctx.status('sound', list); else { const s = foot.querySelector('.lx-status'); if (s) s.textContent = list.map(r => r.k + ' ' + r.v).join('  ·  '); } };

  /* ---------- the bars ---------- */
  const lcdPos = h('b', { class: 'pos' }, '1 1 1'), lcdTime = h('b', { class: 'tm' }, '0:00.0');
  function lcd(g) { const st = playing && g >= 0 ? g : playing && g < 0 && g !== -2 ? g : ph;
    if (playing && !songMode && g >= 0) lcdPos.textContent = 'Pat ' + P().name + '  ' + (Math.floor(st % STEPS / 4) + 1) + ' ' + (st % 4 + 1);
    else if (st < 0) lcdPos.textContent = '-1 ' + (Math.floor((st + STEPS) / 4) + 1) + ' 1';
    else lcdPos.textContent = fmtPos(st);
    lcdTime.textContent = fmtTime(Math.max(0, st) * stepLen()); }
  const aiBtn = (id, tip, help, txt) => { const b = ib('sparkle', tip, noAI, { cls: 'ai', help, txt }); b.dataset.ai = id; return b; };
  const tail = h('span', { class: 'lx-tail nx-toolbar', style: 'display:inline-flex;gap:6px;align-items:center' }, toolTail(ctx, 'sound', { onExport: () => exportWav(), exportLabel: 'Export WAV', exportTitle: 'Bounce: mix the whole song down to one sound file (.wav)', sendItem: () => 'sound:song' }).slice(1));
  tail.querySelector('.nx-slot').append(aiBtn('sound.beat', 'AI beat', 'Describe the music in words and Claude writes a starting beat into an empty pattern.'));
  function brand() {
    brandBar.replaceChildren(ctx.pageTabs('sound'),   /* the studio tabs carry the Nexus Studio logo, as on every studio */ h('span', { class: 'st-spacer' }),
      h('span', { class: 'lx-proj' },
        
        ib('game', 'Play in my world', () => { S.inGame = !S.inGame; save(); brand(); ctx.toast(S.inGame ? 'Your song will loop when you press Run in the World.' : 'Game music is off.'); }, { on: S.inGame, tog: true, help: 'Loop this song as background music while your 3D or 2D world is playing.' }),
        ib('video', 'Send to Video', async () => { if (empty()) return ctx.toast('Your song is empty. Add some notes and put a region on a track first.'); ctx.goStudio('video'); ctx.videoAddSong && ctx.videoAddSong(); }, { help: 'Put this song on the music track in the Video studio.' }),
        tail));
  }
  function bar() {
    if (!open) return; brand();
    const L = h('div', { class: 'lx-grp' },
      h('span', { class: 'lx-seg' }, ib('library', 'Library', () => { left.lib = !left.lib; draw(); }, { on: left.lib, tog: true, key: 'Y', help: 'Library: instrument sounds and drum kits. Click one to give it to the selected channel.' }),
        ib('inspector', 'Inspector', () => { left.insp = !left.insp; draw(); }, { on: left.insp, tog: true, key: 'I', help: 'Inspector: the settings of the selected region and channel.' }),
        ib('toolbar', 'Toolbar', () => { showTools = !showTools; draw(); }, { on: showTools, tog: true, help: 'Toolbar: tool menus, snap, zoom, undo and redo.' })),
      h('span', { class: 'lx-seg' }, ib('help', 'Quick Help', () => { help = !help; qh.hidden = !help; bar(); }, { on: help, tog: true, key: '/', help: 'Quick Help: a small window that explains whatever you point at.' })),
      h('span', { class: 'lx-seg' }, ib('smart', 'Smart Controls', () => { view = view === 'smart' ? '' : 'smart'; draw(); }, { on: view === 'smart', tog: true, key: 'B', help: 'Smart Controls: big knobs for the sound of the selected channel.' }),
        ib('mixer', 'Mixer', () => { view = view === 'mixer' ? '' : 'mixer'; if (view) audio(); draw(); }, { on: view === 'mixer', tog: true, key: 'X', help: 'Mixer: a fader, pan, meter and effects for every channel.' }),
        ib('editors', 'Editors', () => { view = isEd(view) ? '' : edTab; draw(); }, { on: isEd(view), tog: true, key: 'E', help: 'Editors: Piano Roll, Step Sequencer and Live Pads for the pattern in the selected region.' })));
    const T = h('div', { class: 'lx-grp lx-transport', role: 'group', 'aria-label': 'Transport' },
      h('span', { class: 'lx-seg' },
        ib('begin', 'Go to Beginning', () => goTo(0), { key: 'Return', help: 'Move the playhead back to the start of the song.' }),
        ib('rew', 'Rewind', () => goTo(Math.ceil(ph / STEPS) * STEPS - STEPS), { key: ',', help: 'Move the playhead back one bar.' }),
        ib('fwd', 'Forward', () => goTo(Math.floor(ph / STEPS) * STEPS + STEPS), { key: '.', help: 'Move the playhead forward one bar.' }),
        playing ? ib('pause', 'Pause', () => stop(), { help: 'Stop, keeping the playhead where it is.' }) : ib('stop', 'Stop', () => { if (!playing) goTo(0); }, { help: 'Stop. Press again to go back to the beginning.' }),
        ib('play', 'Play', () => { playing && songMode ? stop() : play(true); }, { on: playing, cls: 'play', key: 'Space', help: 'Play the song on the tracks from the playhead. In Cycle mode it loops the yellow cycle area.' }),
        ib('rec', 'Record', recordNow, { on: rec, cls: 'rec', key: 'R', help: 'Record what you play (letter keys, on-screen keys, pads or a MIDI keyboard) into the pattern open in the Editor, while it loops.' }),
        ib('cycle', 'Cycle', toggleCycle, { on: !!cyc(), tog: true, cls: 'cyc', key: 'C', help: 'Cycle: loop the area marked on the ruler. Drag along the top of the ruler to set it.' })),
      h('div', { class: 'sd-lcd lx-lcd', role: 'group', 'aria-label': 'Display' },
        h('span', { class: 'lx-lcd-pos', 'data-tip': 'Playhead: bar, beat, step' }, lcdPos, h('small', null, 'bar  beat  div')),
        h('span', { 'data-tip': 'Time from the start' }, lcdTime, h('small', null, 'time')),
        h('label', { 'data-tip': 'Tempo in beats per minute' }, h('input', { type: 'number', min: 60, max: 180, value: S.bpm, 'aria-label': 'Tempo in beats per minute', onchange: e => { S.bpm = clamp(Math.round(+e.target.value) || 100, 60, 180); e.target.value = S.bpm; save(); lcd(-2); } }), h('small', null, 'bpm')),
        h('span', { 'data-tip': 'Time signature' }, h('b', null, '4/4'), h('small', null, 'time sig')),
        h('label', { class: 'lx-key', 'data-tip': 'Key and scale. The Piano Roll dims notes outside it.' }, h('span', null, h('select', { 'aria-label': 'Key', onchange: e => { S.root = e.target.value; save(); draw(); } }, Object.keys(ROOT_SEMI).map(r => h('option', { value: r, selected: r === S.root }, r))),
          h('select', { 'aria-label': 'Scale', onchange: e => { S.scale = e.target.value; save(); draw(); } }, Object.keys(SCALES).map(k => h('option', { value: k, selected: k === S.scale }, ({ pentatonic: 'Pent', major: 'Major', minor: 'Minor', blues: 'Blues', all: 'Chrom' })[k] || k)))), h('small', null, 'key'))),
      h('span', { class: 'lx-seg' }, ib('countin', 'Count-in', () => { S.countIn = !S.countIn; save(); bar(); }, { on: !!S.countIn, tog: true, help: 'Count-in: one bar of clicks before recording starts.' }),
        ib('metro', 'Metronome', () => { S.metro = !S.metro; save(); bar(); }, { on: !!S.metro, tog: true, key: 'K', help: 'Metronome: a click on every beat while playing. The first beat of each bar is higher.' })));
    const Rg = h('div', { class: 'lx-grp' }, h('span', { class: 'lx-seg' },
      ib('list', 'List Editors', () => side('list'), { on: right === 'list', tog: true, key: 'D', help: 'List Editors: every region and every note as a list you can edit with numbers.' }),
      ib('notes', 'Note Pad', () => side('notes'), { on: right === 'notes', tog: true, key: 'P', help: 'Note Pad: write lyrics, ideas and to-dos for this song. They are saved with it.' }),
      ib('loops', 'Loops', () => side('loops'), { on: right === 'loops', tog: true, key: 'O', help: 'Loops: ready-made drum, bass, melody and chord loops. Drag one onto a track or press Add.' }),
      ib('browser', 'Browsers', () => side('browser'), { on: right === 'browser', tog: true, key: 'F', help: 'Browsers: your sound files and starter songs. Upload new sounds here.' })));
    ctrl.replaceChildren(L, T, Rg); lcd(-2);
    toolRow.hidden = !showTools; if (showTools) tools();
    status([{ k: 'STATE', v: (playing ? (songMode ? 'Playing the song' : 'Looping pattern ' + P().name) + (rec ? ', recording' : '') : 'Stopped') }, { k: 'TOOL', v: toolOf(tool)[1] }, { k: 'BPM', v: S.bpm }, { k: 'KEY', v: S.root + ' ' + S.scale }, { k: 'PATTERN', v: P().name }, { k: 'HINT', v: mt ? 'Musical typing on' : 'Press T for tools' }]);
  }
  const isEd = v => ['roll', 'rack', 'pads', 'auto', 'audio'].includes(v) || !!(X.views[v] && X.views[v].ed);
  const side = k => { right = right === k ? '' : k; draw(); };
  var TP = transport(ctx);
  const vOff = () => { try { return (ctx.video && ctx.video.songStart && ctx.project.video && ctx.video.songStart()) || 0; } catch (e) { return 0; } };
  const phSec = () => ph * stepLen() + vOff();
  TP.attach('sound', { time: () => phSec(), playing: () => playing && songMode, play: () => { if (open) play(true); }, pause: () => stop(), bpm: () => S.bpm, seek: sec => { if (ctx.project.song !== S) return; ph = Math.max(0, Math.round((sec - vOff()) / stepLen())); if (open) { lcd(-2); head(); } } });
  // Score to picture: the video's cuts and markers on the ruler, and a small picture that follows the playhead
  var pic = { on: false, at: -1, last: 0 }; const picCv = h('canvas', { width: 320, height: 180, 'aria-label': 'Video picture at the playhead' }), picCap = h('span', { class: 'nx-readout' }, ''),
    picBox = h('div', { class: 'lx-pic nx-panel', hidden: true, role: 'group', 'aria-label': 'Score to picture', }, picCv, picCap);
  if (!document.getElementById('nx-lx-style')) document.head.append(h('style', { id: 'nx-lx-style' }, ':where(.lx-pic){position:absolute;right:12px;bottom:44px;z-index:5;padding:6px;display:grid;gap:4px;width:332px;max-width:60vw}:where(.lx-pic[hidden]){display:none}:where(.lx-pic canvas){width:100%;height:auto;display:block;background:#000}:where(.lx-vmk){position:absolute;bottom:0;width:2px;height:14px;background:var(--nx-accent,#3ddcff);pointer-events:none}:where(.lx-vmk.cut){width:1px;height:8px;background:currentColor;opacity:.5}'));
  root.append(picBox);
  function scoreMarks() { const v = ctx.project.video; if (!v || !Array.isArray(v.clips) || !v.clips.length || !ctx.video) return []; try { const mk = (ctx.video.markers ? ctx.video.markers() : []).map(m => ({ t: m.t, label: m.label })), cut = (ctx.video.cuts ? ctx.video.cuts() : []).filter(t => !mk.some(m => Math.abs(m.t - t) < .02)).map(t => ({ t, cut: true })); return [...cut, ...mk].slice(0, 300); } catch (e) { return []; } }
  function picDraw() { if (!pic || !pic.on || !open) return; const sec = phSec(), now = performance.now(); if (Math.abs(sec - pic.at) < .02 || now - pic.last < 90) return; pic.at = sec; pic.last = now;
    const g2 = picCv.getContext('2d'), cv = ctx.video && ctx.video.frameAt && ctx.project.video && Array.isArray(ctx.project.video.clips) && ctx.project.video.clips.length ? ctx.video.frameAt(sec) : null;
    if (!cv) { g2.fillStyle = '#000'; g2.fillRect(0, 0, 320, 180); picCap.textContent = 'No video yet. Add clips in the Video Studio.'; return; }
    const hh = Math.round(320 * cv.height / cv.width); if (picCv.height !== hh) picCv.height = hh; g2.drawImage(cv, 0, 0, 320, hh); picCap.textContent = 'Video at ' + sec.toFixed(1) + ' s'; }
  const barAt = () => q16(ph / STEPS);
  const targetClip = () => { const at = ph / STEPS, inside = c => at > c.start + 1e-6 && at < c.start + c.len - 1e-6; return selClip && S.clips.includes(selClip) && inside(selClip) ? selClip : S.clips.find(c => c.track === selTrk && inside(c)) || S.clips.find(inside) || null; };
  function cutClip(cl, cut) { const b = { ...cl, id: uid(), start: cut, len: q16(cl.start + cl.len - cut) }; cl.len = q16(cut - cl.start); if (cl.type === 'audio') { b.off = (cl.off || 0) + Math.round((cut - cl.start) * STEPS); b.fi = 0; cl.fo = 0; cl.cut = b.cut = true; } if (cl.type === 'pat' && (cut - cl.start) % 1) b.phase = ((cl.phase || 0) + Math.round((cut - cl.start) * STEPS)) % STEPS; S.clips.push(b); return b; }
  function cutAtHead() { const cl = targetClip(), cut = barAt(); if (!cl || cut <= cl.start + 1e-6 || cut >= cl.start + cl.len - 1e-6) { ctx.toast('Move the playhead inside a region first.'); return null; } if (cl.type === 'auto' || X.clip[cl.type]) { ctx.toast('This kind of region cannot be cut. Make it shorter instead.'); return null; } return [cl, cutClip(cl, cut)]; }
  function splitSel() { const r = cutAtHead(); if (!r) return false; selClip = r[1]; picked = new Set([r[1]]); save(); draw(); return true; }
  function trimSel(end) { const r = cutAtHead(); if (!r) return false; const drop = end ? r[1] : r[0], keep = end ? r[0] : r[1]; S.clips = S.clips.filter(c => c !== drop); selClip = keep; picked = new Set([keep]); save(); draw(); return true; }
  function rippleSel() { const gone = S.clips.filter(c => picked.has(c) || c === selClip); if (!gone.length) return false; S.clips = S.clips.filter(c => !gone.includes(c)); gone.sort((a, b) => b.start - a.start).forEach(g2 => { S.clips.forEach(c => { if (c.track === g2.track && c.start >= g2.start + g2.len - 1e-6) c.start = q16(Math.max(0, c.start - g2.len)); }); }); picked = new Set(); selClip = null; save(); draw(); ctx.toast('Deleted, and everything after it on the track moved up to close the gap.'); return true; }
  function fadeSel(v) { const cl = selClip; if (!cl) return false; if (cl.type !== 'audio') { ctx.toast('Fades work on audio regions. For a pattern, draw a volume curve with New automation.'); return false; } const lim = Math.round(cl.len * STEPS / 2), on = !(cl.fi || cl.fo), st = Number.isFinite(+v) && v !== undefined ? clamp(Math.round(+v / stepLen()), 0, lim) : on ? Math.min(lim, Math.max(1, Math.round(.5 / stepLen()))) : 0; cl.fi = st; cl.fo = st; save(); draw(); return true; }
  function dupSel() { const src = S.clips.filter(c => picked.has(c) || c === selClip); if (!src.length) return false; const made = src.map(c => ({ ...c, id: uid(), start: q16(c.start + c.len) })); S.clips.push(...made); selClip = made[0]; picked = new Set(made); save(); draw(); return true; }
  function goTo(st) { const was = playing && songMode; ph = Math.max(0, st); if (was) play(true); else { lcd(-2); head(); TP.tell('seek', 'sound', phSec()); } }
  function toggleCycle() { const c = S.cycle = S.cycle || { on: false, a: 0, b: 4 }; if (!c.on && selClip && !(c.b > c.a)) { c.a = selClip.start; c.b = selClip.start + selClip.len; } c.on = !c.on; if (c.b <= c.a) { c.a = 0; c.b = Math.max(1, Math.ceil(songBars())); } save(); draw(); }
  async function recordNow() { if (rec) { rec = false; stop(); bar(); return; } if (isStep(SEL()) && !S.channels.some(c => !isStep(c))) return ctx.toast('Add an instrument channel first.'); rec = true; if (!isEd(view)) view = edTab; draw(); await play(false, !!S.countIn); ctx.toast('Recording into pattern ' + P().name + '. Play notes or pads. Press Record again to stop.'); }

  function tools() {
    const menuBtn = (which) => { const cur = which === 1 ? tool : tool2, t = toolOf(cur); return h('button', { type: 'button', class: 'lx-toolbtn', 'aria-haspopup': 'menu', 'aria-label': (which === 1 ? 'Left-click tool: ' : 'Command-click tool: ') + t[1], 'data-tip': which === 1 ? 'Left-Click Tool  T' : 'Command-Click Tool (Ctrl-click on Windows)', 'data-help': which === 1 ? 'The tool you use with a normal click on the Tracks area. Press T to open this menu, then the letter of a tool.' : 'The tool you get while holding Command (Mac) or Ctrl (Windows) and clicking.', onclick: e => toolMenu(e.currentTarget, which) }, tIco(cur), ico('chev')); };
    const sn = S.snap = S.snap || { on: true, v: 'smart' };
    toolRow.replaceChildren(
      h('span', { class: 'lx-seg' }, ib('undo', 'Undo', undo, { key: 'Ctrl+Z', dis: !undoS.length, help: 'Undo the last change.' }), ib('redo', 'Redo', redo, { key: 'Ctrl+Shift+Z', dis: !redoS.length, help: 'Redo what you undid.' })),
      h('span', { class: 'lx-seg lx-toolpick' }, menuBtn(1), menuBtn(2)),
      h('span', { class: 'lx-field' }, h('span', null, 'Snap'), ib('power', sn.on ? 'Snap is on' : 'Snap is off', () => { sn.on = !sn.on; save(); bar(); }, { on: sn.on, tog: true, cls: 'sm', help: 'Snap: regions, cuts and the playhead land on the grid. Off lets them land on any step.' }),
        h('select', { 'aria-label': 'Snap grid', disabled: !sn.on, onchange: e => { sn.v = e.target.value; save(); } }, [['smart', 'Smart'], ['bar', 'Bar'], ['beat', 'Beat'], ['div', 'Division']].map(([k, l]) => h('option', { value: k, selected: k === sn.v }, l)))),
      h('span', { class: 'lx-field' }, h('span', null, 'New regions'), h('select', { 'aria-label': 'What the Pencil Tool adds', 'data-tip': 'What the Pencil Tool adds', onchange: e => { brush = e.target.value; } }, h('optgroup', { label: 'Patterns' }, S.patterns.map((q, i) => h('option', { value: 'pat:' + i, selected: brush === 'pat:' + i }, 'Pattern ' + q.name))), S.audio.length ? h('optgroup', { label: 'Sounds' }, S.audio.map(a => h('option', { value: 'audio:' + a.id, selected: brush === 'audio:' + a.id }, a.name))) : null, S.autos.length ? h('optgroup', { label: 'Automation' }, S.autos.map(a => h('option', { value: 'auto:' + a.id, selected: brush === 'auto:' + a.id }, a.name))) : null)),
      h('span', { class: 'lx-seg' }, btn(pic.on ? 'Hide picture' : 'Score to picture', () => { pic.on = !pic.on; picBox.hidden = !pic.on; draw(); }, 'Score to picture: see your video while you compose. Its cuts and markers show on the ruler.'),         ib('upload', 'Import audio file', () => { audioWant = 'clip'; fileIn.click(); }, { help: 'Add a sound file from this device. It lands on a track at the playhead.' }),
        ib('plus', 'New automation', newAuto, { help: 'Automation: a curve that changes a volume, pan or brightness over time. It lands on a track at the playhead.' })),
      X.toolbar.length ? h('span', { class: 'lx-seg lx-xtools' }, X.toolbar.map(f => f())) : null,
      h('span', { class: 'st-spacer' }),
      h('span', { class: 'lx-field lx-zoom' }, ib('minus', 'Zoom out', () => zoomBy(1 / 1.4), { cls: 'sm' }), h('input', { type: 'range', min: 24, max: 220, value: bw, 'aria-label': 'Horizontal zoom', 'data-tip': 'Horizontal zoom', oninput: e => { bw = +e.target.value; drawTracks(); } }), ib('plus', 'Zoom in', () => zoomBy(1.4), { cls: 'sm' })));
  }
  function toolMenu(anchor, which) {
    closeMenu(); const cur = which === 1 ? tool : tool2, r = anchor.getBoundingClientRect();
    menuEl = h('div', { class: 'lx-menu', role: 'menu', 'aria-label': which === 1 ? 'Left-click tool' : 'Command-click tool', style: `left:${r.left}px;top:${r.bottom + 6}px` },
      TOOLS.map(([id, name, about, k]) => h('button', { type: 'button', role: 'menuitemradio', 'aria-checked': String(id === cur), class: id === cur ? 'on' : '', 'data-help': about, title: about, onclick: () => { if (which === 1) tool = id; else tool2 = id; closeMenu(); draw(); } },
        h('i', { class: 'lx-check' }, id === cur ? '✓' : ''), tIco(id), h('span', null, name), h('kbd', null, k))));
    root.append(menuEl); (menuEl.querySelector('.on') || menuEl.firstChild).focus();
    menuEl.onkeydown = e => { const items = [...menuEl.querySelectorAll('button')], i = items.indexOf(document.activeElement); if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); items[(i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length].focus(); } else if (e.key === 'Escape') { e.preventDefault(); closeMenu(); anchor.focus(); } else { const t = TOOLS.find(x => x[3] === e.key.toUpperCase()); if (t) { e.preventDefault(); items[TOOLS.indexOf(t)].click(); } } e.stopPropagation(); };
    setTimeout(() => document.addEventListener('pointerdown', outside, true), 0);
  }
  const outside = e => { if (menuEl && !menuEl.contains(e.target)) closeMenu(); };
  function closeMenu() { if (menuEl) { menuEl.remove(); menuEl = null; } document.removeEventListener('pointerdown', outside, true); }
  function zoomBy(f, atBar) { const sc = root.querySelector('.lx-scroll'), keep = atBar ?? (sc ? (sc.scrollLeft + (sc.clientWidth - 170) / 2) / bw : 0); bw = clamp(Math.round(bw * f), 24, 220); drawTracks(); const s2 = root.querySelector('.lx-scroll'); if (s2) s2.scrollLeft = Math.max(0, keep * bw - (s2.clientWidth - 170) / 2); const z = toolRow.querySelector('.lx-zoom input'); if (z) z.value = bw; }
  function newAuto() { const a = { id: uid(), name: 'Automation ' + (S.autos.length + 1), target: 'master.vol', pts: Array(32).fill(.8) }; S.autos.push(a); brush = 'auto:' + a.id; placeAt('auto', a.id, 2); view = 'auto'; save(); draw(); ctx.toast('Draw its curve in the Editor below and choose what it changes.'); }

  /* ---------- Tracks area ---------- */
  const RULER = 34, HEADW = 176;
  function head() { picDraw(); const x = ph / STEPS * bw; root.querySelectorAll('.lx-ph').forEach(el => el.style.left = x + 'px');
    if (playing && songMode) { const sc = root.querySelector('.lx-scroll'); if (sc) { const vx = x + HEADW; if (vx > sc.scrollLeft + sc.clientWidth - 40 || vx < sc.scrollLeft + HEADW) sc.scrollLeft = Math.max(0, x - 60); } } }
  function tracksView() {
    const n = nT(), W = laneBars() * bw, H = n * TH, cy = S.cycle;
    const ruler = h('div', { class: 'lx-ruler', style: `width:${W}px` }, h('div', { class: 'lx-cyc-strip', 'data-tip': 'Cycle area: drag here to set it, click it to turn Cycle on or off' }), h('i', { class: 'lx-ph lx-ph-top' }));
    if (cy && cy.b > cy.a) ruler.firstChild.append(h('i', { class: 'lx-cyc' + (cy.on ? ' on' : ''), style: `left:${cy.a * bw}px;width:${(cy.b - cy.a) * bw}px` }));
    scoreMarks().forEach(mk => { const x = (mk.t - vOff()) / stepLen() / STEPS * bw; if (x >= 0 && x <= W) ruler.append(h('i', { class: 'lx-vmk' + (mk.cut ? ' cut' : ''), 'data-tip': (mk.label || (mk.cut ? 'Cut in the video' : 'Video marker')) + ' at ' + mk.t.toFixed(1) + ' s', style: `left:${x}px` })); });
    const every = bw < 36 ? 4 : bw < 60 ? 2 : 1;
    for (let b = 0; b < laneBars(); b++) { if (b % every === 0) ruler.append(h('small', { style: `left:${b * bw}px` }, String(b + 1))); if (bw >= 90) for (let k = 1; k < 4; k++) ruler.append(h('u', { style: `left:${(b + k / 4) * bw}px` })); }
    const lane = h('div', { class: 'lx-lane tool-' + tool, style: `width:${W}px;height:${H}px;--bw:${bw}px;--th:${TH}px` }, h('i', { class: 'lx-ph' }));
    if (cy && cy.on && cy.b > cy.a) lane.append(h('i', { class: 'lx-cyc-shade', style: `left:${cy.a * bw}px;width:${(cy.b - cy.a) * bw}px` }));
    for (let t = 0; t < n; t++) lane.append(h('i', { class: 'lx-row' + (t === selTrk ? ' sel' : ''), style: `top:${t * TH}px` }));
    const els = new Map();
    S.clips.forEach(cl => { const w = Math.max(6, cl.len * bw - 2), e = h('div', { class: 'lx-rg ' + cl.type + (picked.has(cl) ? ' sel' : '') + (cl.mute ? ' muted' : ''), style: `left:${cl.start * bw}px;width:${w}px;top:${cl.track * TH + 2}px;height:${TH - 4}px;--hue:${hueOf(cl)}`, 'aria-label': regionName(cl) + ', bar ' + (Math.floor(cl.start) + 1) },
      h('span', null, cl.mute ? 'M  ' : '', regionName(cl), cl.type === 'audio' && cl.gain != null && Math.abs(cl.gain - 1) > .01 ? h('em', null, ' ' + (20 * Math.log10(cl.gain)).toFixed(1) + ' dB') : null), clipArt(cl, w, TH - 22));
      if (cl.type === 'audio') { const sl = bw / STEPS; if (cl.fi) e.append(h('i', { class: 'lx-fi', style: `width:${cl.fi * sl}px` })); if (cl.fo) e.append(h('i', { class: 'lx-fo', style: `width:${cl.fo * sl}px` })); }
      els.set(e, cl); lane.append(e); });
    const band = h('i', { class: 'lx-band', hidden: true }); lane.append(band);
    const at = e => { const r = lane.getBoundingClientRect(); return { fb: Math.max(0, (e.clientX - r.left) / bw), trk: clamp(Math.floor((e.clientY - r.top) / TH), 0, n - 1), x: e.clientX - r.left, y: e.clientY - r.top }; };
    const regAt = e => { const el = e.target.closest && e.target.closest('.lx-rg'); return el ? [els.get(el), el] : [null, null]; };
    let drag = null;
    lane.onpointerdown = e => { if (e.button > 0) return; closeMenu(); const q = at(e), [cl, el] = regAt(e), tl = (e.metaKey || e.ctrlKey) ? tool2 : tool; selTrk = q.trk; lane.setPointerCapture(e.pointerId);
      const u = snapU();
      if (tl === 'zoom') { zoomBy(e.shiftKey || e.altKey ? 1 / 1.5 : 1.5, q.fb); return; }
      if (!cl) {
        if (tl === 'pencil' || (tl === 'pointer' && e.detail === 2)) { const [type, ref] = brush.split(':'); let len = snapU() >= 1 ? 1 : .25, r = ref; if (type === 'pat') { r = +ref; len = 1; } else if (type === 'audio') { const a = S.audio.find(x => x.id === ref); if (!a) return ctx.toast('Choose what New regions adds first.'); len = Math.max(.25, Math.ceil(a.dur / (STEPS * stepLen()) * 4) / 4); } else { if (!S.autos.find(x => x.id === ref)) return ctx.toast('Make an automation first with New automation.'); len = 2; }
          const c = { id: uid(), track: q.trk, start: snapTo(q.fb, u), len, type, ref: r }; S.clips.push(c); selClip = c; picked = new Set([c]); save(); draw(); return; }
        if (tl === 'pointer' || tl === 'marquee') { drag = { mode: 'band', x0: q.x, y0: q.y, add: e.shiftKey }; if (!e.shiftKey) { picked = new Set(); selClip = null; lane.querySelectorAll('.lx-rg.sel').forEach(x => x.classList.remove('sel')); } lane.querySelectorAll('.lx-row').forEach((r, i) => r.classList.toggle('sel', i === q.trk)); return; }
        return; }
      switch (tl) {
        case 'eraser': S.clips = S.clips.filter(c => c !== cl); picked.delete(cl); if (selClip === cl) selClip = null; el.remove(); drag = { mode: 'erase' }; return;
        case 'text': askPrompt(ctx, 'Name this region', { value: regionName(cl), maxLength: 24 }).then(nm => { if (nm != null) { cl.name = nm.trim().slice(0, 24) || undefined; save(); draw(); } }); return;
        case 'mute': cl.mute = !cl.mute; save(); draw(); return;
        case 'scissors': { const inside = x => x > cl.start + 1e-6 && x < cl.start + cl.len - 1e-6; let cut = q16(u >= 1 ? Math.round(q.fb / u) * u : snapTo(q.fb, u)); if (!inside(cut)) cut = q16(Math.round(q.fb * 4) / 4); if (!inside(cut)) cut = q16(Math.round(q.fb * 16) / 16); if (cut <= cl.start + 1e-6 || cut >= cl.start + cl.len - 1e-6) return ctx.toast('Click inside the region, away from its edges, to cut it.'); if (cl.type === 'auto' || X.clip[cl.type]) return ctx.toast('This kind of region cannot be cut. Make it shorter instead.');
          const b = { ...cl, id: uid(), start: cut, len: q16(cl.start + cl.len - cut) }; cl.len = q16(cut - cl.start); if (cl.type === 'audio') { b.off = (cl.off || 0) + Math.round((cut - cl.start) * STEPS); b.fi = 0; cl.fo = 0; cl.cut = b.cut = true; } if (cl.type === 'pat' && (cut - cl.start) % 1) b.phase = ((cl.phase || 0) + Math.round((cut - cl.start) * STEPS)) % STEPS;
          S.clips.push(b); selClip = b; picked = new Set([b]); save(); draw(); return; }
        case 'glue': { const nx = S.clips.filter(c => c !== cl && c.track === cl.track && Math.abs(c.start - (cl.start + cl.len)) < 1e-6 && c.type === cl.type && c.ref === cl.ref).sort((a, b) => a.start - b.start)[0];
          if (!nx || (cl.type === 'audio' && (nx.off || 0) !== (cl.off || 0) + Math.round(cl.len * STEPS))) return ctx.toast('Join needs the next region on this track to touch it and use the same pattern or sound.');
          cl.len = q16(cl.len + nx.len); cl.fo = nx.fo; if (cl.type === 'audio') cl.cut = nx.cut; S.clips = S.clips.filter(c => c !== nx); picked = new Set([cl]); selClip = cl; save(); draw(); return; }
        case 'solo': { const keep = S.trk.map(t => !!t.solo); S.trk.forEach((t, i) => t.solo = i === cl.track); ph = Math.round(cl.start * STEPS); play(true); drag = { mode: 'solo', keep }; el.classList.add('soloing'); return; }
        case 'fade': if (cl.type !== 'audio') return ctx.toast('Fades work on audio regions: recordings and sound files.'); drag = { mode: 'fade', cl, el, end: q.fb > cl.start + cl.len / 2 }; return;
        case 'gain': if (cl.type !== 'audio') return ctx.toast('The Gain Tool works on audio regions. Change a channel’s volume in the Mixer.'); drag = { mode: 'gain', cl, el, y0: e.clientY, db0: 20 * Math.log10(cl.gain ?? 1) }; return;
        case 'marquee': picked.add(cl); selClip = cl; el.classList.add('sel'); return;
      }
      // pointer and pencil on a region: select, then move or resize
      if (e.shiftKey) { picked.has(cl) ? picked.delete(cl) : picked.add(cl); selClip = cl; el.classList.toggle('sel'); return; }
      if (!picked.has(cl)) { picked = new Set([cl]); lane.querySelectorAll('.lx-rg.sel').forEach(x => x.classList.remove('sel')); el.classList.add('sel'); }
      selClip = cl; if (cl.type === 'pat') pat = cl.ref;
      if (e.detail === 2) { if (cl.type === 'pat') { view = ['roll', 'rack', 'pads'].includes(edTab) ? edTab : 'roll'; } else view = cl.type; draw(); return; }
      const edge = el.getBoundingClientRect().right - e.clientX < 8;
      drag = { mode: edge ? 'size' : 'move', cl, el, fb0: q.fb, t0: q.trk, moved: false, orig: [...picked].map(c => [c, c.start, c.track, c.len]) }; };
    lane.onpointermove = e => { if (!drag) return; const q = at(e), u = snapU();
      if (drag.mode === 'erase') { const [cl, el] = regAt(e); if (cl) { S.clips = S.clips.filter(c => c !== cl); picked.delete(cl); el.remove(); } return; }
      if (drag.mode === 'band') { const x = Math.min(drag.x0, q.x), y = Math.min(drag.y0, q.y), w = Math.abs(q.x - drag.x0), hh = Math.abs(q.y - drag.y0); if (w + hh < 4) return; Object.assign(band.style, { left: x + 'px', top: y + 'px', width: w + 'px', height: hh + 'px' }); band.hidden = false;
        els.forEach((cl, el) => { const hit = cl.start * bw < x + w && (cl.start + cl.len) * bw > x && cl.track * TH < y + hh && (cl.track + 1) * TH > y; if (hit) picked.add(cl); else if (!drag.add) picked.delete(cl); el.classList.toggle('sel', picked.has(cl)); }); return; }
      if (drag.mode === 'fade') { const cl = drag.cl, st = Math.round(drag.end ? (cl.start + cl.len - q.fb) * STEPS : (q.fb - cl.start) * STEPS), lim = Math.round(cl.len * STEPS); if (drag.end) cl.fo = clamp(st, 0, lim - (cl.fi || 0)); else cl.fi = clamp(st, 0, lim - (cl.fo || 0)); const sl = bw / STEPS;
        drag.el.querySelector(drag.end ? '.lx-fo' : '.lx-fi')?.remove(); const v = drag.end ? cl.fo : cl.fi; if (v) drag.el.append(h('i', { class: drag.end ? 'lx-fo' : 'lx-fi', style: `width:${v * sl}px` })); status((drag.end ? 'Fade out ' : 'Fade in ') + (v / 4).toFixed(2) + ' beats'); return; }
      if (drag.mode === 'gain') { const db = clamp(Math.round((drag.db0 + (drag.y0 - e.clientY) / 4) * 2) / 2, -30, 12); drag.cl.gain = Math.pow(10, db / 20); const sp = drag.el.querySelector('span'); sp.textContent = regionName(drag.cl) + '  ' + db.toFixed(1) + ' dB'; status('Gain ' + db.toFixed(1) + ' dB'); return; }
      if (drag.mode === 'solo') return;
      const d = q.fb - drag.fb0; if (!drag.moved && Math.abs(d * bw) < 3 && q.trk === drag.t0) return; drag.moved = true;
      if (drag.mode === 'size') { const cl = drag.cl, len = Math.max(u, snapTo(q.fb, u) - cl.start + (u >= 1 ? u : 0)); cl.len = q16(Math.max(1 / 16, (u >= 1 ? Math.ceil((q.fb - cl.start) / u) * u : len))); if (cl.type === 'audio') cl.cut = true; drag.el.style.width = Math.max(6, cl.len * bw - 2) + 'px'; status('Length ' + cl.len + (cl.len === 1 ? ' bar' : ' bars')); return; }
      const db = Math.round(d / u) * u, dt = q.trk - drag.t0, lo = Math.min(...drag.orig.map(o => o[1])), mt2 = Math.min(...drag.orig.map(o => o[2])), shift = Math.max(-lo, db), tsh = Math.max(-mt2, dt);
      drag.orig.forEach(([c, s0, t0]) => { c.start = q16(s0 + shift); c.track = Math.min(n - 1, t0 + tsh); const el2 = [...els].find(([, v]) => v === c)?.[0]; if (el2) { el2.style.left = c.start * bw + 'px'; el2.style.top = c.track * TH + 2 + 'px'; } }); status('Position ' + fmtPos(drag.cl.start * STEPS)); };
    lane.onpointerup = lane.onpointercancel = () => { if (!drag) return; const d = drag; drag = null; band.hidden = true;
      if (d.mode === 'solo') { stop(); S.trk.forEach((t, i) => t.solo = d.keep[i]); draw(); return; }
      if (d.mode === 'band') { selClip = [...picked][0] || null; draw(); return; }
      save(); draw(); };
    // loops and sounds can be dragged in from the right-hand browsers
    lane.ondragover = e => { if ([...e.dataTransfer.types].includes('text/x-nexus-loop') || [...e.dataTransfer.types].includes('text/x-nexus-audio')) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; } };
    lane.ondrop = e => { e.preventDefault(); const q = at(e), lp = e.dataTransfer.getData('text/x-nexus-loop'), au = e.dataTransfer.getData('text/x-nexus-audio'); selTrk = q.trk; ph = Math.round(snapTo(q.fb) * STEPS); if (lp) addLoop(lp); else if (au) { placeAt('audio', au); save(); draw(); } };
    const heads = h('div', { class: 'lx-heads' }, S.trk.slice(0, n).map((tr, i) => h('div', { class: 'lx-th' + (tr.mute ? ' off' : '') + (i === selTrk ? ' sel' : ''), style: '--hue:' + HUES[i % HUES.length], onpointerdown: e => { if (e.target.closest('button')) return; selTrk = i; draw(); } },
      h('i', { class: 'lx-tnum' }, String(i + 1)), h('button', { type: 'button', class: 'lx-tn', 'data-tip': 'Rename this track', onclick: async () => { selTrk = i; const nm = await askPrompt(ctx, 'Name this track', { value: tr.name, maxLength: 18 }); if (nm && nm.trim()) { tr.name = nm.trim().slice(0, 18); save(); } draw(); } }, trackLabel(tr, i)),
      h('button', { type: 'button', class: 'lx-ms' + (tr.mute ? ' on m' : ''), 'aria-pressed': String(!!tr.mute), 'aria-label': 'Mute ' + tr.name, 'data-tip': 'Mute', onclick: () => { tr.mute = !tr.mute; save(); draw(); } }, 'M'),
      h('button', { type: 'button', class: 'lx-ms' + (tr.solo ? ' on s' : ''), 'aria-pressed': String(!!tr.solo), 'aria-label': 'Solo ' + tr.name, 'data-tip': 'Solo', onclick: () => { tr.solo = !tr.solo; save(); draw(); } }, 'S'))));
    const corner = h('div', { class: 'lx-corner' }, ib('plus', 'New Track', () => { S.trk.push({ name: 'Track ' + (S.trk.length + 1) }); selTrk = S.trk.length - 1; save(); draw(); }, { cls: 'sm', help: 'Add another track to arrange regions on.' }), h('b', null, 'Tracks'));
    ruler.onpointerdown = e => { const r = ruler.getBoundingClientRect(), fb = Math.max(0, (e.clientX - r.left) / bw), inCyc = e.clientY - r.top < 14; ruler.setPointerCapture(e.pointerId);
      if (inCyc) { const a0 = Math.floor(fb), c = S.cycle = S.cycle || { on: false, a: 0, b: 0 }, hit = c.b > c.a && fb >= c.a && fb < c.b; let moved = false;
        ruler.onpointermove = ev => { const f = Math.max(0, (ev.clientX - r.left) / bw); if (Math.abs(f - fb) * bw < 4 && !moved) return; moved = true; c.a = Math.min(a0, Math.floor(f)); c.b = Math.max(a0 + 1, Math.ceil(f)); c.on = true; const el = ruler.querySelector('.lx-cyc') || ruler.firstChild.appendChild(h('i', { class: 'lx-cyc' })); el.className = 'lx-cyc on'; el.style.left = c.a * bw + 'px'; el.style.width = (c.b - c.a) * bw + 'px'; };
        ruler.onpointerup = () => { ruler.onpointermove = ruler.onpointerup = null; if (!moved && hit) c.on = !c.on; else if (!moved) { c.a = a0; c.b = a0 + 1; c.on = true; } save(); draw(); }; return; }
      const set = f => { ph = Math.round(snapTo(f, Math.min(1, snapU())) * STEPS); lcd(-2); head(); }; set(fb);
      ruler.onpointermove = ev => set(Math.max(0, (ev.clientX - r.left) / bw)); ruler.onpointerup = () => { ruler.onpointermove = ruler.onpointerup = null; if (playing && songMode) play(true); }; };
    const xr = X.rows.map(f => f({ W, bw, n })).filter(Boolean);   /* extra rows under the ruler, such as the chord track */
    const grid = h('div', { class: 'lx-grid', style: `grid-template-columns:${HEADW}px ${W}px;grid-template-rows:${RULER}px ${xr.map(r => r.h + 'px ').join('')}${H}px` }, corner, ruler, xr.flatMap(r => [r.head, r.lane]), heads, lane);
    const sc = h('div', { class: 'lx-scroll' }, grid);
    sc.onwheel = e => { if (e.ctrlKey || e.metaKey) { e.preventDefault(); zoomBy(e.deltaY < 0 ? 1.15 : 1 / 1.15); } };
    return h('section', { class: 'lx-tracks nx-stage nx-scan', 'data-hud': '', 'aria-label': 'Tracks' }, sc);
  }
  let scrollMem = [0, 0];
  function drawTracks() { const old = root.querySelector('.lx-tracks'); if (!old) return; const sc = old.querySelector('.lx-scroll'), keep = sc ? [sc.scrollLeft, sc.scrollTop] : scrollMem; const nw = tracksView(); old.replaceWith(nw); const s2 = nw.querySelector('.lx-scroll'); s2.scrollLeft = keep[0]; s2.scrollTop = keep[1]; head(); }

  /* ---------- left: Library and Inspector ---------- */
  const panelHead = (title, close, extra) => h('header', { class: 'lx-ph-head nx-head' }, h('b', null, title), extra || null, h('span', { class: 'st-spacer' }), ib('close', 'Close ' + title, close, { cls: 'sm' }));
  function libraryView() { const sc = SEL(), synth = sc && sc.type === 'synth';
    const pickSynth = k => { const pz = PRESETS[k] || S.presets.find(x => x.name === k); if (!pz) return; let ch = synth ? sc : null; if (!ch) { if (S.channels.length >= 16) return ctx.toast('Sixteen channels is the most a song can hold.'); ch = synthCh(uid(), pz.name, PRESETS[k] ? k : '', .6); S.channels.push(ch); sel = ch.id; rerig(); } ch.synth = { ...pz }; delete ch.synth.name; ch.preset = k; save(); draw(); preview(ch); };
    const addDrum = k => { if (S.channels.length >= 16) return ctx.toast('Sixteen channels is the most a song can hold.'); const ch = { ...drumCh(k, .7), id: uid() }; S.channels.push(ch); sel = ch.id; rerig(); save(); draw(); preview(ch); };
    const item = (label, on, fn, tip) => h('button', { type: 'button', class: 'lx-li' + (on ? ' on' : ''), title: tip, onclick: fn }, label);
    return h('aside', { class: 'lx-panel lx-lib', 'aria-label': 'Library' }, panelHead('Library', () => { left.lib = false; draw(); }),
      h('p', { class: 'lx-for' }, synth ? 'Sound for ' + sc.name : 'Click an instrument to add it as a new channel'),
      h('div', { class: 'lx-scrolly' },
        h('h5', null, 'Instruments'), Object.entries(PRESETS).map(([k, pz]) => item(pz.name, synth && sc.preset === k, () => pickSynth(k), synth ? 'Give ' + sc.name + ' the ' + pz.name + ' sound' : 'Add a ' + pz.name + ' channel')),
        S.presets.length ? [h('h5', null, 'My sounds'), S.presets.map(pz => item(pz.name, synth && sc.preset === pz.name, () => pickSynth(pz.name)))] : null,
        h('h5', null, 'Drum kits'), Object.entries(KITS).map(([k, l]) => item(l, S.kit === k, () => { S.kit = k; save(); draw(); preview(S.channels.find(c => c.type === 'drum') || sc); }, 'Every drum channel uses this kit')),
        h('h5', null, 'Add a drum'), h('div', { class: 'lx-chips' }, Object.entries(DRUMS).map(([k, l]) => btn(l, () => addDrum(k), 'Add a ' + l + ' channel')))));
  }
  function inspectorView() {
    const cl = selClip && S.clips.includes(selClip) ? selClip : null, ch = SEL(), num = (label, v, min, max, step, fn, tip) => h('label', { class: 'lx-row2', title: tip || '' }, h('span', null, label), h('input', { type: 'number', value: v, min, max, step, onchange: e => fn(+e.target.value) }));
    const reg = cl ? h('section', { class: 'lx-sec' }, h('h5', null, 'Region: ' + regionName(cl)),
      h('label', { class: 'lx-row2' }, h('span', null, 'Name'), h('input', { type: 'text', value: cl.name || '', placeholder: regionName(cl), maxlength: 24, onchange: e => { cl.name = e.target.value.trim() || undefined; save(); draw(); } })),
      cl.type === 'pat' ? h('label', { class: 'lx-row2' }, h('span', null, 'Pattern'), h('select', { onchange: e => { cl.ref = +e.target.value; pat = cl.ref; save(); draw(); } }, S.patterns.map((q, i) => h('option', { value: i, selected: i === cl.ref }, q.name)))) : null,
      num('Bar', +(cl.start + 1).toFixed(3), 1, 999, snapU(), v => { cl.start = q16(Math.max(0, v - 1)); save(); draw(); }, 'Where the region starts'),
      num('Length', cl.len, 1 / 16, 64, snapU(), v => { cl.len = q16(clamp(v, 1 / 16, 64)); if (cl.type === 'audio') cl.cut = true; save(); draw(); }, 'Length in bars'),
      h('label', { class: 'lx-row2' }, h('span', null, 'Track'), h('select', { onchange: e => { cl.track = +e.target.value; save(); draw(); } }, S.trk.map((t, i) => h('option', { value: i, selected: i === cl.track }, (i + 1) + '  ' + t.name)))),
      h('label', { class: 'lx-row2 chk' }, h('span', null, 'Mute'), h('input', { type: 'checkbox', checked: !!cl.mute, onchange: e => { cl.mute = e.target.checked; save(); draw(); } })),
      cl.type === 'audio' ? [h('div', { class: 'lx-knobs' }, knob({ l: 'Gain', min: -30, max: 12, d: 0, step: .5, u: ' dB' }, +(20 * Math.log10(cl.gain ?? 1)).toFixed(1), v => { cl.gain = Math.pow(10, v / 20); }, () => { save(); drawTracks(); }),
        knob({ l: 'Fade in', min: 0, max: Math.round(cl.len * STEPS), d: 0, step: 1, u: ' st' }, cl.fi || 0, v => { cl.fi = v; }, () => { save(); drawTracks(); }), knob({ l: 'Fade out', min: 0, max: Math.round(cl.len * STEPS), d: 0, step: 1, u: ' st' }, cl.fo || 0, v => { cl.fo = v; }, () => { save(); drawTracks(); }))] : null,
      X.insp.map(f => f(cl)),
      h('div', { class: 'lx-chips' }, cl.type === 'pat' ? btn('Open in Editor', () => { pat = cl.ref; view = ['roll', 'rack', 'pads'].includes(edTab) ? edTab : 'roll'; draw(); }) : btn('Open in Editor', () => { view = cl.type; draw(); }), btn('Delete', () => { S.clips = S.clips.filter(c => !picked.has(c) && c !== cl); picked = new Set(); selClip = null; save(); draw(); }, 'Delete the selected regions (Delete)', 'danger')))
      : h('section', { class: 'lx-sec' }, h('h5', null, 'Region'), h('p', { class: 'hint' }, 'Select a region on the tracks to see its settings here.'));
    const chs = ch ? h('section', { class: 'lx-sec' }, h('h5', null, 'Channel'),
      h('label', { class: 'lx-row2' }, h('span', null, 'Channel'), h('select', { onchange: e => { sel = e.target.value; draw(); } }, S.channels.map(c => h('option', { value: c.id, selected: c.id === ch.id }, c.name)))),
      h('div', { class: 'lx-strip' }, h('i', { class: 'lx-swatch', style: 'background:' + HUES[S.channels.indexOf(ch) % HUES.length] }), h('b', null, ch.name), h('span', { class: 'st-spacer' }),
        h('button', { type: 'button', class: 'lx-ms' + (ch.mute ? ' on m' : ''), 'aria-pressed': String(!!ch.mute), 'aria-label': 'Mute ' + ch.name, onclick: () => { ch.mute = !ch.mute; save(); draw(); } }, 'M'),
        h('button', { type: 'button', class: 'lx-ms' + (ch.solo ? ' on s' : ''), 'aria-pressed': String(!!ch.solo), 'aria-label': 'Solo ' + ch.name, onclick: () => { ch.solo = !ch.solo; save(); draw(); } }, 'S')),
      h('div', { class: 'lx-knobs' }, knob({ l: 'Volume', min: 0, max: 100, d: 70, step: 1, u: '' }, Math.round(ch.vol * 100), v => { ch.vol = v / 100; R && R.ch[ch.id] && (R.ch[ch.id].g.gain.value = ch.vol); }, () => save()),
        knob({ l: 'Pan', min: -100, max: 100, d: 0, step: 1, u: '' }, Math.round((ch.pan || 0) * 100), v => { ch.pan = v / 100; const o = R && R.ch[ch.id]; if (o && o.p.pan) o.p.pan.value = ch.pan; }, () => save())),
      X.chan.map(f => f(ch)),
      h('p', { class: 'lx-fxsum' }, 'Effects: ' + ((ch.fx || []).filter(x => x.on !== false).map(x => (ctx.plugins.sound.find(d => d.id === x.type) || {}).short || 'FX').join(', ') || 'none')),
      h('div', { class: 'lx-chips' }, btn('Edit effects', () => { mxFx = ch.id; view = 'mixer'; audio(); draw(); }), btn('Sound', () => { view = 'smart'; draw(); }, 'Open Smart Controls for ' + ch.name), btn('Hear it', () => preview(ch)))) : null;
    return h('aside', { class: 'lx-panel lx-insp nx-panel nx-inspector', 'aria-label': 'Inspector' }, panelHead('Inspector', () => { left.insp = false; draw(); }), h('div', { class: 'lx-scrolly' }, reg, chs));
  }

  /* ---------- right: List Editors, Note Pad, Loops, Browsers ---------- */
  function listView() {
    const tabs = h('div', { class: 'lx-tabs', role: 'tablist' }, [['regions', 'Regions'], ['events', 'Events']].map(([k, l]) => h('button', { type: 'button', role: 'tab', 'aria-selected': String(k === listTab), class: k === listTab ? 'on' : '', onclick: () => { listTab = k; draw(); } }, l)));
    let content;
    if (listTab === 'regions') { const rows = [...S.clips].sort((a, b) => a.start - b.start || a.track - b.track);
      content = rows.length ? h('table', { class: 'lx-table' }, h('thead', null, h('tr', null, h('th', null, 'Position'), h('th', null, 'Name'), h('th', null, 'Trk'), h('th', null, 'Length'))),
        h('tbody', null, rows.map(cl => h('tr', { class: picked.has(cl) ? 'sel' : '', tabindex: 0, onclick: () => { selClip = cl; picked = new Set([cl]); if (cl.type === 'pat') pat = cl.ref; draw(); }, onkeydown: e => { if (e.key === 'Enter') e.currentTarget.click(); } },
          h('td', null, fmtPos(cl.start * STEPS)), h('td', null, h('i', { class: 'lx-swatch', style: 'background:' + hueOf(cl) }), regionName(cl)), h('td', null, String(cl.track + 1)), h('td', null, String(cl.len))))))
        : h('p', { class: 'hint' }, 'No regions yet. Use the Pencil Tool or drag a loop onto a track.'); }
    else { const ch = SEL(), p = P();
      if (isStep(ch)) { const st = p.steps[ch.id] || []; content = h('div', null, h('p', { class: 'lx-for' }, ch.name + ' in pattern ' + p.name), h('table', { class: 'lx-table' }, h('thead', null, h('tr', null, h('th', null, 'Step'), h('th', null, 'Hit'), h('th', null, 'Velocity'))),
        h('tbody', null, st.map((v, i) => v ? h('tr', null, h('td', null, String(i + 1)), h('td', null, ch.name), h('td', null, h('input', { type: 'number', min: 1, max: 127, value: Math.round(v * 127), 'aria-label': 'Velocity of step ' + (i + 1), onchange: e => { st[i] = clamp(+e.target.value / 127, .05, 1); save(); } }))) : null))), st.some(Boolean) ? null : h('p', { class: 'hint' }, 'No hits. Turn steps on in the Step Sequencer.')); }
      else { const list = p.notes[ch.id] || (p.notes[ch.id] = []); list.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
        const cell = (n, k, min, max, label) => h('input', { type: 'number', min, max, value: k === 3 ? Math.round((n[3] ?? .8) * 127) : k === 0 ? n[0] + 1 : n[k], 'aria-label': label, onchange: e => { const v = +e.target.value; if (k === 3) n[3] = clamp(v / 127, .05, 1); else if (k === 0) n[0] = clamp(v - 1, 0, STEPS - 1); else n[k] = clamp(v, min, max); if (n[0] + n[2] > STEPS) n[2] = STEPS - n[0]; save(); draw(); } });
        content = h('div', null, h('p', { class: 'lx-for' }, ch.name + ' in pattern ' + p.name), list.length ? h('table', { class: 'lx-table' }, h('thead', null, h('tr', null, h('th', null, 'Step'), h('th', null, 'Note'), h('th', null, 'Len'), h('th', null, 'Vel'), h('th', null, ''))),
          h('tbody', null, list.map(n => h('tr', null, h('td', null, cell(n, 0, 1, STEPS, 'Start step')), h('td', null, h('span', { class: 'lx-note' }, NOTE[n[1] % 12] + (Math.floor(n[1] / 12) - 1)), cell(n, 1, LO, HI, 'Pitch (MIDI number)')), h('td', null, cell(n, 2, 1, STEPS, 'Length in steps')), h('td', null, cell(n, 3, 1, 127, 'Velocity')),
            h('td', null, ib('trash', 'Delete note', () => { list.splice(list.indexOf(n), 1); save(); draw(); }, { cls: 'sm' })))))) : h('p', { class: 'hint' }, 'No notes yet.'),
          h('div', { class: 'lx-chips' }, btn('+ Add note', () => { list.push([0, ch.role === 'bass' ? 48 : 60 + ROOT_SEMI[S.root], 2, .8]); save(); draw(); }))); } }
    return h('aside', { class: 'lx-panel lx-right nx-panel nx-side', 'aria-label': 'List Editors' }, panelHead('List Editors', () => side('list')), tabs, h('div', { class: 'lx-scrolly' }, content));
  }
  function notesView() { const pad = h('textarea', { class: 'lx-pad', 'aria-label': 'Notes for this song', placeholder: 'Lyrics, ideas, what to fix next…', value: S.notepad || '', oninput: e => { S.notepad = e.target.value; save(); } });
    return h('aside', { class: 'lx-panel lx-right nx-panel nx-side', 'aria-label': 'Note Pad' }, panelHead('Note Pad', () => side('notes')),
    pad, h('div', { class: 'lx-pad-foot' }, h('p', { class: 'hint' }, 'Saved with the song.'), ctx.rich ? ctx.rich.formatButton(pad, { label: 'Song notes' }) : null)); }

  // the loop library: short patterns written on the scale, so they always fit the song's key
  const LOOPS = [
    ['Four on the Floor', 'Drums', { kick: [0, 4, 8, 12], hat: [2, 6, 10, 14], clap: [4, 12] }], ['Boom Bap', 'Drums', { kick: [0, 7, 10], snare: [4, 12], hat: [0, 2, 4, 6, 8, 10, 12, 14] }],
    ['Trap Hats', 'Drums', { kick: [0, 11], snare: [8], hat: [0, 2, 4, 5, 6, 8, 10, 12, 13, 14, 15] }], ['Rock Beat', 'Drums', { kick: [0, 6, 8], snare: [4, 12], hat: [0, 2, 4, 6, 8, 10, 12, 14] }],
    ['Dembow', 'Drums', { kick: [0, 4, 8, 12], snare: [3, 6, 11, 14], hat: [0, 2, 4, 6, 8, 10, 12, 14] }], ['Breakbeat', 'Drums', { kick: [0, 10], snare: [4, 12, 15], hat: [0, 2, 4, 6, 8, 10, 12, 14] }],
    ['Root Pulse', 'Bass', { bass: [[0, 0, 2], [4, 0, 2], [8, 0, 2], [12, 0, 2]] }], ['Octave Bounce', 'Bass', { bass: [[0, 0, 1], [2, 5, 1], [4, 0, 1], [6, 5, 1], [8, 2, 1], [10, 7, 1], [12, 3, 1], [14, 8, 1]] }],
    ['Walking Line', 'Bass', { bass: [[0, 0, 4], [4, 1, 4], [8, 2, 4], [12, 3, 4]] }], ['Arp Up', 'Melody', { lead: [[0, 0, 2], [2, 2, 2], [4, 4, 2], [6, 5, 2], [8, 7, 2], [10, 5, 2], [12, 4, 2], [14, 2, 2]] }],
    ['Hook', 'Melody', { lead: [[0, 4, 2], [2, 5, 2], [4, 7, 3], [8, 5, 2], [10, 4, 2], [12, 2, 4]] }], ['Call and Answer', 'Melody', { lead: [[0, 7, 1], [1, 7, 1], [2, 5, 2], [8, 4, 1], [9, 4, 1], [10, 2, 2], [12, 0, 4]] }],
    ['Pad Chords', 'Chords', { chords: [[0, 0, 8], [8, 3, 8]] }], ['Stabs', 'Chords', { chords: [[0, 0, 1], [3, 0, 1], [6, 2, 1], [10, 3, 1], [12, 2, 2]] }]].concat(MORE_LOOPS);
  const scaleMidi = (row, base) => { const sc = SCALES[S.scale], n = sc.length; return base + ROOT_SEMI[S.root] + sc[((row % n) + n) % n] + 12 * Math.floor(row / n); };
  function loopPattern(L) { const d = L[2], q = blankPat('?'); const findDrum = k => S.channels.find(c => c.type === 'drum' && c.drum === k); let need = [];
    Object.entries(d).forEach(([k, v]) => { if (DRUMS[k]) { let ch = findDrum(k); if (!ch) need.push(k); else { q.steps[ch.id] = Array(STEPS).fill(0); v.forEach(i => q.steps[ch.id][i] = .8); } } });
    const synthBy = role => S.channels.find(c => c.role === role) || S.channels.find(c => c.type === 'synth');
    if (d.bass) { const ch = synthBy('bass'); if (ch) q.notes[ch.id] = d.bass.map(([s, r, l]) => [s, scaleMidi(r, 36), l, .8]); }
    if (d.lead) { const ch = synthBy('lead'); if (ch) q.notes[ch.id] = d.lead.map(([s, r, l]) => [s, scaleMidi(r, 60), l, .8]); }
    if (d.chords) { const ch = synthBy('lead'); if (ch) q.notes[ch.id] = d.chords.flatMap(([s, r, l]) => [0, 2, 4].map(k => [s, scaleMidi(r + k, 60), l, .7])); }
    return { q, need }; }
  function addLoop(name) { const L = LOOPS.find(x => x[0] === name); if (!L) return; if (S.patterns.length >= 12) return ctx.toast('Twelve patterns is the most a song can hold. Delete some regions and reuse a pattern.');
    const fresh1 = loopPattern(L); fresh1.need.forEach(k => { if (S.channels.length < 16) S.channels.push({ ...drumCh(k, .7), id: uid() }); }); if (fresh1.need.length) rerig();
    const { q } = loopPattern(L); q.name = String.fromCharCode(65 + S.patterns.length); q.title = L[0]; S.patterns.push(q); const i = S.patterns.length - 1; brush = 'pat:' + i; pat = i;
    const c = placeAt('pat', i, 1); c.name = L[0]; save(); draw(); ctx.toast(L[0] + ' added as pattern ' + q.name + '. Drag its right edge to repeat it.'); }
  async function hearLoop(name) { const L = LOOPS.find(x => x[0] === name); if (!L) return; if (loopPrev === name && playing) { stop(); return draw(); } await play(false, false, loopPattern(L).q); loopPrev = name; draw(); }
  function loopsView() { const cats = ['All', 'Drums', 'Bass', 'Melody', 'Chords'];
    return h('aside', { class: 'lx-panel lx-right nx-panel nx-side', 'aria-label': 'Loops' }, panelHead('Loops', () => side('loops')),
      h('input', { type: 'search', class: 'lx-search', placeholder: 'Search loops', 'aria-label': 'Search loops', value: loopQ, oninput: e => { loopQ = e.target.value.toLowerCase(); const r = root.querySelector('.lx-loops'); if (r) r.replaceWith(rowsL()); } }),
      h('div', { class: 'lx-chips' }, cats.map(c => tog(c, c === loopCat, () => { loopCat = c; draw(); }))), rowsL(), h('p', { class: 'hint' }, 'Loops follow the song’s key and tempo. Drag one onto a track, or press + to add it at the playhead.'));
    function rowsL() { const l2 = LOOPS.filter(L => (loopCat === 'All' || L[1] === loopCat) && L[0].toLowerCase().includes(loopQ)); return h('div', { class: 'lx-loops lx-scrolly' }, l2.map(L => h('div', { class: 'lx-loop', 'data-clip': 'loop:' + L[0], draggable: 'true', ondragstart: e => { e.dataTransfer.setData('text/x-nexus-loop', L[0]); e.dataTransfer.effectAllowed = 'copy'; } },
      ib(loopPrev === L[0] && playing && prevPat ? 'stop' : 'play', 'Preview ' + L[0], () => hearLoop(L[0]), { cls: 'sm' }), h('span', null, h('b', null, L[0]), h('small', null, L[1])), ib('plus', 'Add ' + L[0] + ' at the playhead', () => addLoop(L[0]), { cls: 'sm' })))); } }
  function browserView() {
    const sounds = S.audio.length ? S.audio.map(a => h('div', { class: 'lx-loop', 'data-clip': 'audio:' + a.id, draggable: 'true', ondragstart: e => { e.dataTransfer.setData('text/x-nexus-audio', a.id); e.dataTransfer.effectAllowed = 'copy'; } },
      ib('play', 'Hear ' + a.name, async () => { await prep(); const b = bufs.get(a.id); if (!b) return; const s = ac.createBufferSource(); s.buffer = b; s.connect(R.master); s.start(); R.srcs.push(s); }, { cls: 'sm' }), h('span', null, h('b', null, a.name), h('small', null, a.dur.toFixed(1) + ' s')),
      ib('plus', 'Put ' + a.name + ' on a track at the playhead', () => { placeAt('audio', a.id); save(); draw(); }, { cls: 'sm' }),
      ib('keys', 'Make ' + a.name + ' an instrument', () => { audioWant = 'channel'; gotAudio(a); }, { cls: 'sm' }))) : h('p', { class: 'hint' }, 'No sounds yet.');
    return h('aside', { class: 'lx-panel lx-right nx-panel nx-side', 'aria-label': 'Browsers' }, panelHead('Browsers', () => side('browser')),
      h('div', { class: 'lx-scrolly' }, h('h5', null, 'Your sounds'), h('div', { class: 'lx-loops' }, sounds),
        h('div', { class: 'lx-chips' }, btn('Upload a sound…', () => { audioWant = 'clip'; fileIn.click(); }, 'Add a sound file from this device. Record on your device first, then upload it here.')),
        ...(ctx.sfx ? ctx.sfx.shelf('sound') : []),
        h('h5', null, 'Starter songs'), h('div', { class: 'lx-loops' }, Object.keys(STARTERS).map(k => h('div', { class: 'lx-loop' }, h('span', null, h('b', null, k)), btn('Open', async () => { if (!empty() && !await askConfirm(ctx, 'Replace your song with the "' + k + '" starter? You can undo this.', { title: 'Open a starter song', ok: 'Replace' })) return; S = STARTERS[k](); pat = 0; sel = 'lead'; selClip = null; picked = new Set(); rerig(); save(); draw(); }, 'Replace this song with the ' + k + ' starter')))),
        h('h5', null, 'Export'), h('div', { class: 'lx-chips' }, btn('Bounce to WAV', exportWav, 'Download the song as a sound file'), btn('Stems…', e => popMenu(e.currentTarget, [{ head: 'Each track as its own sound, lined up from the start' }, { label: 'Remix kit in the Library', hint: 'for Video and other songs', run: () => exportStems('library') }, { label: 'Save as a .zip', hint: 'WAVs + mix notes', run: () => exportStems('zip') }]), 'Each track as its own sound with mix notes: as a remix kit in the Library, or a zip for another app'), btn('Send to Video', async () => { if (empty()) return ctx.toast('Your song is empty.'); ctx.goStudio('video'); ctx.videoAddSong && ctx.videoAddSong(); }))));
  }

  /* ---------- bottom: Editors, Mixer and Smart Controls ---------- */
  const preview = ch => { audio(); trig(R, ch, 60, ac.currentTime + .01, .85, .3); };
  const patChips = () => h('div', { class: 'sd-pats' }, h('b', null, 'Pattern'), S.patterns.map((q, i) => h('button', { type: 'button', class: i === pat ? 'on' : '', 'aria-pressed': String(i === pat), 'data-clip': 'pat:' + i, title: 'Edit pattern ' + q.name + (q.title ? ': ' + q.title : '') + '. Drag it onto a track to place it.', onclick: () => { pat = i; brush = 'pat:' + i; draw(); } }, q.name)),
    btn('+', () => { if (S.patterns.length >= 12) return ctx.toast('Twelve patterns is the most a song can hold.'); S.patterns.push(blankPat(String.fromCharCode(65 + S.patterns.length))); pat = S.patterns.length - 1; brush = 'pat:' + pat; save(); draw(); }, 'Add an empty pattern'),
    btn('Copy to next', async () => { const to = (pat + 1) % S.patterns.length, old = S.patterns[to], full = Object.values(old.steps || {}).some(a => a.some(Boolean)) || Object.values(old.notes || {}).some(a => a.length); if (to === pat) return ctx.toast('Add another pattern first.'); if (full && !await askConfirm(ctx, 'Pattern ' + old.name + ' already has a beat in it. Replace it with a copy of this one? You can undo this.', { ok: 'Replace' })) return; const c = JSON.parse(JSON.stringify(P())); c.name = S.patterns[to].name; S.patterns[to] = c; pat = to; save(); draw(); ctx.toast('Copied. You are now editing pattern ' + c.name + '.'); }, 'Copy this pattern into the next one so you can change it a little'),
    btn('Clear', () => { S.patterns[pat] = blankPat(P().name); save(); draw(); }, 'Empty this pattern'));
  function smartView() { const ch = SEL(); if (!ch) return [];
    const re = () => { ch.preset = ''; }, sy = ch.synth, K = (l, k, min, max, step, u, def) => knob({ l, min, max, d: def, step, u }, sy[k] ?? def, v => { sy[k] = v; re(); }, () => { save(); });
    const mixK = [knob({ l: 'Volume', min: 0, max: 100, d: 70, step: 1, u: '' }, Math.round(ch.vol * 100), v => { ch.vol = v / 100; R && R.ch[ch.id] && (R.ch[ch.id].g.gain.value = ch.vol); }, () => save()),
      knob({ l: 'Pan', min: -100, max: 100, d: 0, step: 1, u: '' }, Math.round((ch.pan || 0) * 100), v => { ch.pan = v / 100; const o = R && R.ch[ch.id]; if (o && o.p.pan) o.p.pan.value = ch.pan; }, () => save())];
    if (ch.type !== 'synth') return [h('section', { class: 'sd-card lx-smart' }, h('div', { class: 'lx-kgroup' }, h('h5', null, 'Mix'), h('div', { class: 'lx-knobs' }, mixK)),
      ch.type === 'drum' ? h('div', { class: 'lx-kgroup' }, h('h5', null, 'Kit'), h('div', { class: 'lx-chips' }, Object.entries(KITS).map(([k, l]) => tog(l, S.kit === k, () => { S.kit = k; save(); draw(); preview(ch); }))), h('p', { class: 'hint' }, 'Tune single steps in the Step Sequencer’s Tune lane.')) : h('p', { class: 'hint' }, ch.type === 'mod' ? 'This is a modular synth. Build its sound in the Synth rack editor.' : 'This instrument plays your recorded sound higher and lower.'),
      h('div', { class: 'lx-kgroup' }, h('h5', null, 'Feel'), h('div', { class: 'lx-knobs' }, knob({ l: 'Swing', min: 0, max: 50, d: 0, step: 5, u: '%' }, Math.round((S.swing || 0) * 100), v => { S.swing = v / 100; }, () => save()))), h('div', { class: 'lx-chips' }, btn('Hear it', () => preview(ch))))];
    return [h('section', { class: 'sd-card lx-smart' },
      h('div', { class: 'lx-kgroup' }, h('h5', null, 'Sound'), h('label', { class: 'sd-knob' }, h('span', null, 'Preset'), h('select', { onchange: e => { const v = e.target.value; if (!v) return; const pz = PRESETS[v] || S.presets.find(x => x.name === v); ch.synth = { ...pz }; ch.preset = v; save(); draw(); preview(ch); } }, h('option', { value: '' }, 'Custom'), Object.entries(PRESETS).map(([k, pz]) => h('option', { value: k, selected: k === ch.preset }, pz.name)), S.presets.map(pz => h('option', { value: pz.name, selected: pz.name === ch.preset }, pz.name)))),
        h('label', { class: 'sd-knob' }, h('span', null, 'Wave'), h('select', { onchange: e => { sy.wave = e.target.value; re(); save(); preview(ch); } }, [['sine', 'Smooth'], ['triangle', 'Soft'], ['square', 'Hollow'], ['sawtooth', 'Bright']].map(([k, l]) => h('option', { value: k, selected: k === sy.wave }, l)))),
        h('div', { class: 'lx-chips' }, btn('Hear it', () => preview(ch)), btn('Save as my preset', async () => { const name = ((await askPrompt(ctx, 'Name this sound', { maxLength: 20 })) || '').trim(); if (!name) return; S.presets = S.presets.filter(x => x.name !== name).concat({ ...sy, name: name.slice(0, 20) }); ch.preset = name.slice(0, 20); save(); draw(); }))),
      h('div', { class: 'lx-kgroup' }, h('h5', null, 'Filter'), h('div', { class: 'lx-knobs' }, K('Brightness', 'cut', 200, 8000, 50, ' Hz', 2600), K('Ring', 'res', .5, 12, .5, '', 1))),
      h('div', { class: 'lx-kgroup' }, h('h5', null, 'Envelope'), h('div', { class: 'lx-knobs' }, K('Attack', 'att', .002, 1, .002, ' s', .005), K('Decay', 'dec', .05, 1.5, .05, ' s', .25), K('Sustain', 'sus', 0, 1, .05, '', 0), K('Release', 'rel', .02, 1.5, .02, ' s', .1))),
      h('div', { class: 'lx-kgroup' }, h('h5', null, 'Movement'), h('div', { class: 'lx-knobs' }, K('Wobble rate', 'lfoR', .5, 12, .5, ' Hz', 4), K('Wobble', 'lfoD', 0, 1, .05, '', 0), K('Thicken', 'detune', 0, 30, 1, '', 0))),
      h('div', { class: 'lx-kgroup' }, h('h5', null, 'Mix'), h('div', { class: 'lx-knobs' }, mixK)))];
  }
  function autoView() {
    const au = selClip && selClip.type === 'auto' && S.autos.find(a => a.id === selClip.ref); if (!au) return [h('section', { class: 'sd-card' }, h('p', { class: 'hint' }, 'Select an automation region on the tracks to draw its curve here. Make one with New automation in the toolbar.'))];
    const targets = [['master.vol', 'Whole song volume'], ...S.channels.flatMap(c => [[c.id + '.vol', c.name + ' volume'], [c.id + '.pan', c.name + ' left-right'], ...(c.type === 'synth' ? [[c.id + '.cut', c.name + ' brightness']] : [])])];
    if (!au.nodes) { const p = au.pts || [.8, .8], n = p.length - 1; au.nodes = []; p.forEach((v, i) => { if (!i || i === n || Math.abs((p[i + 1] - v) - (v - p[i - 1])) > .02) au.nodes.push([+(i / n).toFixed(3), +v.toFixed(2), 'l']); }); }
    const done = () => { save(); drawTracks(); };
    const shape = pts => label => h('button', { type: 'button', onclick: () => { au.nodes = pts.map(p => [...p, 'l']); ed.refresh(); done(); } }, label);
    const ed = nodeEditor({ ease: 'l', lanes: [{ key: 'v', label: 'Amount', min: 0, max: 1, step: .01, def: .8, fmt: v => v ? 'high' : 'low' }], get: () => au.nodes, set: (k, a) => { au.nodes = a || []; }, dur: () => 1, commit: done, tfmt: f => Math.round(f * 100) + '%',
      extra: [shape([[0, .8], [1, .8]])('Flat'), shape([[0, 0], [1, 1]])('Rise'), shape([[0, 1], [1, 0]])('Fall')], hint: 'Double-click to add a node, drag nodes to shape the change. High is loud or bright, low is quiet or dull.' });
    return [h('section', { class: 'sd-card' }, h('div', { class: 'pl-auto' }, h('div', { class: 'sd-line' }, h('b', null, au.name), h('label', null, 'Changes', h('select', { onchange: e => { au.target = e.target.value; save(); } }, targets.map(([k, l]) => h('option', { value: k, selected: k === au.target }, l))))), ed.el))];
  }
  function audioView() { const cl = selClip && selClip.type === 'audio' ? selClip : null; if (!cl) return [h('section', { class: 'sd-card' }, h('p', { class: 'hint' }, 'Select an audio region on the tracks to see its waveform here.'))];
    const w = Math.max(600, Math.min(1400, cl.len * 160)), cv = clipArt(cl, w, 120); cv.className = 'lx-wave';
    return [h('section', { class: 'sd-card' }, h('div', { class: 'sd-line' }, h('b', null, regionName(cl)), h('span', { class: 'hint' }, 'Use the Fade and Gain tools on the region, or the knobs in the Inspector. The Scissors Tool cuts it.')), h('div', { class: 'lx-wavebox', style: '--hue:' + hueOf(cl) }, cv))]; }
  function quantize(g) { const ch = SEL(), l = ch && P().notes[ch.id]; if (!l || !l.length) return ctx.toast('There are no notes on this channel to quantize.'); l.forEach(n => { n[0] = clamp(Math.round(n[0] / g) * g, 0, STEPS - 1); n[2] = clamp(n[2], 1, STEPS - n[0]); }); save(); draw(); ctx.toast('Notes moved onto the ' + (g === 2 ? '1/8' : '1/4') + ' note grid. Undo puts them back.'); }
  function bottom() {
    if (!view) return null; const ed = isEd(view); if (ed) edTab = view;
    const etabs = [['roll', 'Piano Roll'], ['rack', 'Step Sequencer'], ['pads', 'Live Pads'], ...(selClip && selClip.type === 'auto' ? [['auto', 'Automation']] : []), ...(selClip && selClip.type === 'audio' ? [['audio', 'Audio']] : []), ...X.tabs.filter(t => !t.when || t.when()).map(t => [t.id, t.label])];
    const headL = ed ? h('div', { class: 'lx-tabs', role: 'tablist', 'aria-label': 'Editors' }, etabs.map(([k, l]) => h('button', { type: 'button', role: 'tab', 'aria-selected': String(k === view), class: k === view ? 'on' : '', onclick: () => { view = k; if (k === 'pads') mt = true; draw(); } }, l)))
      : h('b', { class: 'lx-btitle' }, view === 'mixer' ? 'Mixer' : X.views[view] ? X.views[view].label : 'Smart Controls');
    const chSel = h('label', { class: 'lx-field' }, h('span', null, 'Channel'), h('select', { 'aria-label': 'Channel', onchange: e => { sel = e.target.value; draw(); } }, S.channels.map(c => h('option', { value: c.id, selected: c.id === sel }, c.name))));
    const extra = ['roll', 'rack', 'pads'].includes(view) ? [btn(playing && !songMode ? '■ Stop loop' : '▶ Loop pattern', () => playing && !songMode ? stop() : play(false), 'Loop just this pattern while you edit it', playing && !songMode ? 'danger' : 'run'),
      ib('keys', 'Musical Typing', () => { mt = !mt; bar(); draw(); }, { on: mt, tog: true, key: 'Ctrl+Shift+K', help: 'Musical Typing (Ctrl or Cmd + Shift + K): play notes with the letter keys A W S E D F T G Y H U J K, Z and X change octave, 1 to 8 hit the pads. While it is on, those keys play instead of opening panels.' }), patChips(),
      view === 'roll' ? h('label', { class: 'lx-field' }, h('span', null, 'Quantize'), h('select', { 'aria-label': 'Quantize: move the notes of this channel onto a beat grid', title: 'Move every note of this channel in this pattern onto the grid you pick', onchange: e => { const g = +e.target.value; e.target.value = ''; if (g) quantize(g); } }, h('option', { value: '' }, 'Off'), h('option', { value: 2 }, '1/8 notes'), h('option', { value: 4 }, '1/4 notes'))) : null,
      view === 'roll' ? aiBtn('sound.melody', 'Melody idea', 'Claude suggests three melodies that fit this pattern. Listen, then pick one.', 'Melody idea') : null,
      view === 'roll' ? aiBtn('sound.vary', 'Vary', 'Claude suggests three variations of this melody. Listen, then pick one.', 'Vary') : null]
      : view === 'smart' ? [chSel] : [];
    const content = X.views[view] ? X.views[view].draw() : view === 'roll' ? rollView() : view === 'rack' ? rackView() : view === 'pads' ? padsView() : view === 'mixer' ? mixerView() : view === 'smart' ? smartView() : view === 'auto' ? autoView() : audioView();
    const split = h('div', { class: 'lx-split', role: 'separator', 'aria-orientation': 'horizontal', 'aria-label': 'Resize the lower pane', tabindex: 0, onkeydown: e => { if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); botH = clamp((botH || pane.offsetHeight) + (e.key === 'ArrowUp' ? 24 : -24), 140, innerHeight - 220); pane.style.height = botH + 'px'; } } });
    split.onpointerdown = e => { split.setPointerCapture(e.pointerId); const y0 = e.clientY, h0 = pane.offsetHeight; split.onpointermove = ev => { botH = clamp(h0 + y0 - ev.clientY, 140, innerHeight - 220); pane.style.height = botH + 'px'; }; split.onpointerup = () => { split.onpointermove = split.onpointerup = null; }; };
    const pane = h('section', { class: 'lx-bottom nx-dock', 'data-view': view, style: botH ? `height:${botH}px` : '' }, h('header', { class: 'lx-bhead' }, headL, ...extra, h('span', { class: 'st-spacer' }), ib('close', 'Close', () => { view = ''; draw(); }, { cls: 'sm' })), h('div', { class: 'lx-bbody' }, content));
    return [split, pane];
  }

  function draw() { if (!open) return; ctx.tools && ctx.tools.changed('sound'); closeMenu(); bar();
    const sc = root.querySelector('.lx-scroll'); if (sc) scrollMem = [sc.scrollLeft, sc.scrollTop];
    const leftP = [left.lib ? libraryView() : null, left.insp ? inspectorView() : null], rightP = right === 'list' ? listView() : right === 'notes' ? notesView() : right === 'loops' ? loopsView() : right === 'browser' ? browserView() : null;
    const center = h('div', { class: 'lx-center' }, tracksView(), bottom());
    body.replaceChildren(leftP[0], center, leftP[1], rightP || '');   /* Library on the left; the Inspector sits on the right, as in every studio */ body.dataset.view = view;
    const s2 = root.querySelector('.lx-scroll'); if (s2) { s2.scrollLeft = scrollMem[0]; s2.scrollTop = scrollMem[1]; } head();
    if ((view === 'mixer' || view === 'pads') && !rafId) { if (view === 'mixer') audio(); rafId = requestAnimationFrame(loop); } }
  const stepMark = (p, id, i) => { const d = p.det && p.det[id]; if (!d) return null; const m = (d.rep[i] > 1 ? '×' + d.rep[i] : '') + (d.prob[i] < 1 ? '?' : '') + (d.pit[i] ? (d.pit[i] > 0 ? '↑' : '↓') : ''); return m || null; };
  let lane = 'vel', clip = null;
  function rackView() {
    const p = P(), sc = SEL();
    const head = h('div', { class: 'sd-line' },
      h('label', null, 'Drum kit', h('select', { onchange: e => { S.kit = e.target.value; save(); preview(S.channels.find(c => c.type === 'drum') || sc); } }, Object.entries(KITS).map(([k, l]) => h('option', { value: k, selected: k === S.kit }, l)))),
      slider('Swing', S, 'swing', 0, .5, .05, null, v => Math.round(v * 200) + '%'),
      h('label', null, 'Start from', h('select', { onchange: async e => { const k = e.target.value, el = e.target; if (!k) return; if (!empty() && !await askConfirm(ctx, 'Replace your song with the "' + k + '" starter? You can undo this.', { title: 'Open a starter song', ok: 'Replace' })) { el.value = ''; return; } S = STARTERS[k](); pat = 0; sel = 'lead'; rerig(); save(); draw(); } }, h('option', { value: '' }, 'Choose…'), Object.keys(STARTERS).map(k => h('option', { value: k }, k)))));
    const rows = S.channels.map((ch, ci) => { const st = p.steps[ch.id] || (p.steps[ch.id] = Array(STEPS).fill(0)), ns = p.notes[ch.id] || [];
      return h('div', { class: 'sq-row' + (ch.id === sel ? ' sel' : ''), style: '--hue:' + HUES[ci % HUES.length] },
        h('button', { class: 'sq-name', style: 'border-left:4px solid ' + HUES[ci % HUES.length], title: 'Select and hear ' + ch.name, onclick: () => { sel = ch.id; preview(ch); draw(); } }, ch.name),
        tog('M', ch.mute, () => { ch.mute = !ch.mute; save(); draw(); }, 'Mute ' + ch.name), tog('S', ch.solo, () => { ch.solo = !ch.solo; save(); draw(); }, 'Solo: hear only ' + ch.name),
        h('input', { type: 'range', class: 'sq-vol', min: 0, max: 100, value: Math.round(ch.vol * 100), 'aria-label': ch.name + ' volume', oninput: e => { ch.vol = e.target.value / 100; R && R.ch[ch.id] && (R.ch[ch.id].g.gain.value = ch.vol); save(); } }),
        isStep(ch) ? h('div', { class: 'sq-steps' }, st.map((v, i) => h('button', { class: 'sq-step' + (v ? ' on' : '') + (Math.floor(i / 4) % 2 ? ' alt' : ''), 'data-step': i, style: v ? 'opacity:' + (.45 + v * .55) : '', 'data-mark': v ? stepMark(p, ch.id, i) : null, 'aria-pressed': String(!!v), 'aria-label': ch.name + ' step ' + (i + 1), onclick: () => { st[i] = st[i] ? 0 : .8; sel = ch.id; if (st[i] && !playing) preview(ch); save(); draw(); } })))
          : h('button', { class: 'sq-steps sq-mini', title: 'Open ' + ch.name + ' in the Piano roll', onclick: () => { sel = ch.id; view = 'roll'; draw(); } }, Array.from({ length: STEPS }, (_, i) => h('i', { class: (ns.some(n => n[0] === i) ? 'on' : ns.some(n => i > n[0] && i < n[0] + n[2]) ? 'tail' : '') + (Math.floor(i / 4) % 2 ? ' alt' : ''), 'data-step': i }))),
        btn('×', async () => { if (S.channels.length < 2) return; if ((patHasCh(ch.id)) && !await askConfirm(ctx, 'Delete ' + ch.name + ' and its notes? You can undo this.', { ok: 'Delete', danger: true })) return; S.channels = S.channels.filter(c => c !== ch); S.patterns.forEach(q => { delete q.steps[ch.id]; delete q.notes[ch.id]; }); if (sel === ch.id) sel = S.channels[0].id; rerig(); save(); draw(); }, 'Delete ' + ch.name, 'sq-del')); });
    const add = h('select', { class: 'sq-add', 'aria-label': 'Add a channel', onchange: e => { const [t, k] = e.target.value.split(':'); e.target.value = ''; if (!t) return; if (S.channels.length >= 16) return ctx.toast('Sixteen channels is the most a song can hold.');
      if (t === 'file') { audioWant = 'channel'; return fileIn.click(); }
      if (t === 'mod') { if (!X.newMod) return ctx.toast('The synth rack is still loading. Try again in a moment.'); const m = X.newMod(); S.channels.push(m); sel = m.id; rerig(); save(); view = 'modrack'; draw(); return; }
      const ch = t === 'drum' ? { ...drumCh(k, .7), id: uid() } : synthCh(uid(), PRESETS[k].name, k, .6); S.channels.push(ch); sel = ch.id; rerig(); save(); draw(); preview(ch); } },
      h('option', { value: '' }, '+ Add channel…'), h('optgroup', { label: 'Drums' }, Object.entries(DRUMS).map(([k, l]) => h('option', { value: 'drum:' + k }, l))), h('optgroup', { label: 'Instruments' }, Object.entries(PRESETS).map(([k, pz]) => h('option', { value: 'synth:' + k }, pz.name))), h('optgroup', { label: 'Build your own' }, h('option', { value: 'mod:' }, 'Modular synth')), h('optgroup', { label: 'Your own sound' }, h('option', { value: 'file:' }, 'Sound from a file…')));
    let vel = null;
    if (isStep(sc)) { const st = p.steps[sc.id]; p.det = p.det || {}; const d = p.det[sc.id] = p.det[sc.id] || { prob: Array(STEPS).fill(1), rep: Array(STEPS).fill(1), pit: Array(STEPS).fill(0) };
      const LANES = { vel: ['Loudness', 0, 100, 1, i => Math.round(st[i] * 100), (i, x) => st[i] = x / 100, 'How loud each step hits'], prob: ['Chance', 0, 100, 5, i => Math.round(d.prob[i] * 100), (i, x) => d.prob[i] = x / 100, 'How likely the step is to play. Below 100% the beat changes a little every time round.'], rep: ['Repeats', 1, 4, 1, i => d.rep[i], (i, x) => d.rep[i] = x, 'Play the step 2, 3 or 4 times quickly: a roll'], pit: ['Tune', -12, 12, 1, i => d.pit[i], (i, x) => d.pit[i] = x, 'Tune the step up or down in semitones'] }, L = LANES[lane] || LANES.vel;
      const edit = fn => { fn(); save(); draw(); }, on = () => st.map((v, i) => v ? i : -1).filter(i => i >= 0);
      const euclid = k => { st.fill(0); for (let i = 0; i < k; i++) st[Math.floor(i * STEPS / k)] = .8; };
      const rot = n => { [st, d.prob, d.rep, d.pit].forEach(a => { const c = a.slice(); a.forEach((_, i) => a[i] = c[(i - n + STEPS) % STEPS]); }); };
      vel = h('div', { class: 'sq-vel' },
        h('div', { class: 'sd-line' }, h('b', null, sc.name + ' step editor'), h('div', { class: 'sd-views', role: 'tablist', 'aria-label': 'Step lane' }, Object.entries(LANES).map(([k, l]) => h('button', { class: k === lane ? 'on' : '', role: 'tab', 'aria-selected': String(k === lane), title: l[6], onclick: () => { lane = k; draw(); } }, l[0]))), h('span', { class: 'hint' }, L[6] + '. Drag a bar.')),
        h('div', { class: 'sq-velbars' }, st.map((v, i) => h('input', { type: 'range', min: L[1], max: L[2], step: L[3], value: L[4](i), disabled: lane !== 'vel' && !v, class: 'sq-velbar', 'aria-label': sc.name + ' step ' + (i + 1) + ' ' + L[0].toLowerCase(), title: 'Step ' + (i + 1) + ': ' + L[4](i), oninput: e => { L[5](i, +e.target.value); e.target.title = 'Step ' + (i + 1) + ': ' + e.target.value; save(); }, onchange: draw }))),
        h('div', { class: 'sd-line sq-tools' }, h('span', { class: 'hint' }, 'Fill'), btn('Every 2', () => edit(() => st.forEach((_, i) => st[i] = i % 2 ? 0 : .8)), 'A hit on every second step'), btn('Every 4', () => edit(() => st.forEach((_, i) => st[i] = i % 4 ? 0 : .8)), 'A hit on every beat'), btn('Off-beat', () => edit(() => st.forEach((_, i) => st[i] = i % 4 === 2 ? .8 : 0)), 'Hits between the beats'),
          h('label', null, 'Spread', h('select', { 'aria-label': 'Spread hits evenly', title: 'Spread this many hits evenly across the bar (a Euclidean rhythm)', onchange: e => { const k = +e.target.value; if (k) edit(() => euclid(k)); } }, h('option', { value: '' }, 'hits…'), [3, 5, 6, 7, 9, 11].map(k => h('option', { value: k }, k + ' hits')))),
          btn('◀ Shift', () => edit(() => rot(-1)), 'Move the whole row one step earlier'), btn('Shift ▶', () => edit(() => rot(1)), 'Move the whole row one step later'),
          btn('Random', () => edit(() => st.forEach((_, i) => st[i] = Math.random() < .3 ? +(.5 + Math.random() * .5).toFixed(2) : 0)), 'A random pattern to start from'),
          btn('Humanise', () => edit(() => on().forEach(i => st[i] = clamp(+(st[i] + (Math.random() - .5) * .3).toFixed(2), .2, 1))), 'Small changes in loudness so it sounds played by a person'),
          btn('Build-up', () => edit(() => on().forEach((i, n, a) => st[i] = +(.35 + .65 * n / Math.max(1, a.length - 1)).toFixed(2))), 'Each hit louder than the one before'),
          btn('Copy row', () => { clip = { st: st.slice(), prob: d.prob.slice(), rep: d.rep.slice(), pit: d.pit.slice() }; ctx.toast('Row copied. Select another row or pattern and press Paste row.'); }), clip ? btn('Paste row', () => edit(() => { clip.st.forEach((v, i) => st[i] = v); ['prob', 'rep', 'pit'].forEach(k => clip[k].forEach((v, i) => d[k][i] = v)); })) : null,
          btn('Clear', () => edit(() => { st.fill(0); d.prob.fill(1); d.rep.fill(1); d.pit.fill(0); }), 'Empty this row'))); }
    return [h('section', { class: 'sd-card' }, head), h('section', { class: 'sd-card' }, h('div', { class: 'sq-rack' }, rows), h('div', { class: 'sd-line' }, add, sc.type === 'sample' ? btn('Slice to pads', () => sliceCh(sc), 'Cut this sound into 8 pieces you can sequence like drums') : null, h('span', { class: 'hint' }, 'Click squares to make a beat. Instruments open in the Piano roll.')), vel)];
  }
  const patHasCh = id => S.patterns.some(q => (q.steps[id] || []).some(Boolean) || (q.notes[id] || []).length);
  function sliceCh(ch) { if (S.channels.length > 8) return ctx.toast('Delete some channels first. Slicing adds 8.'); for (let i = 0; i < 8; i++) S.channels.push({ id: uid(), name: ch.name.slice(0, 10) + ' ' + (i + 1), type: 'slice', sample: ch.sample, slice: [i / 8, (i + 1) / 8], vol: ch.vol, pan: 0, fx: [] }); rerig(); save(); draw(); ctx.toast('Sliced into 8 pads. Sequence them in the Rack or play them on the Pads.'); }

  function rollView() {
    const ch = SEL(), p = P(); if (isStep(ch)) { const first = S.channels.find(c => !isStep(c)); if (first) { sel = first.id; return rollView(); } return [h('section', { class: 'sd-card' }, h('p', { class: 'hint' }, 'Add an instrument channel in the Rack to use the Piano roll.'))]; }
    const list = p.notes[ch.id] || (p.notes[ch.id] = []), rowsN = HI - LO + 1, grid = h('div', { class: 'pr-grid', style: `height:${rowsN * RH}px` });
    for (let m = HI; m >= LO; m--) grid.append(h('i', { class: 'pr-row' + (NOTE[m % 12].includes('#') ? ' blk' : '') + (inScale(m) ? '' : ' off') + (m % 12 === ROOT_SEMI[S.root] ? ' root' : ''), style: `top:${(HI - m) * RH}px` }));
    for (let i = 0; i < STEPS; i++) grid.append(h('i', { class: 'pr-col' + (i % 4 === 0 ? ' b4' : ''), 'data-step': i, style: `left:${i / STEPS * 100}%` }));
    S.channels.forEach(o => { if (o !== ch && !isStep(o)) (p.notes[o.id] || []).forEach(([s, m, l]) => { if (m <= HI && m >= LO) grid.append(h('i', { class: 'pr-ghost', style: `left:${s / STEPS * 100}%;width:${l / STEPS * 100}%;top:${(HI - m) * RH}px` })); }); });
    const noteEl = n => h('b', { class: 'pr-note', style: `left:${n[0] / STEPS * 100}%;width:${n[2] / STEPS * 100}%;top:${(HI - n[1]) * RH}px;opacity:${.45 + (n[3] ?? .8) * .55}` }, NOTE[n[1] % 12]);
    const els = new Map(); list.forEach(n => { if (n[1] <= HI && n[1] >= LO) { const e = noteEl(n); els.set(e, n); grid.append(e); } });
    const at = e => { const r = grid.getBoundingClientRect(); return { s: clamp(Math.floor((e.clientX - r.left) / r.width * STEPS), 0, STEPS - 1), m: lockM(clamp(HI - Math.floor((e.clientY - r.top) / RH), LO, HI)), fx: (e.clientX - r.left) / r.width * STEPS }; };
    let drag = null;
    grid.onpointerdown = e => { if (e.button > 1) return; grid.setPointerCapture(e.pointerId); const q = at(e), n = els.get(e.target);
      if (n) { const edge = e.target.getBoundingClientRect().right - e.clientX < 8; drag = { n, el: e.target, mode: edge ? 'size' : 'move', ds: q.s - n[0], moved: false, s0: q.s, m0: q.m }; }
      else { const sh = (CHORDS.find(c => c[0] === chord) || CHORDS[0])[2], made = sh.map(d => [q.s, clamp(q.m + d, LO, HI), Math.min(lastLen, STEPS - q.s), .8]); list.push(...made); noteOn2(ch, made); drag = { n: made[0], made, mode: 'size', moved: true, fresh: true, s0: q.s, m0: q.m }; made.forEach(n2 => { const el = noteEl(n2); els.set(el, n2); grid.append(el); if (n2 === made[0]) drag.el = el; drag.els = (drag.els || []).concat(el); }); } };
    grid.onpointermove = e => { if (!drag) return; const q = at(e), n = drag.n; if (q.s !== drag.s0 || q.m !== drag.m0) drag.moved = true; if (!drag.moved) return;
      if (drag.mode === 'size') { const l = clamp(Math.ceil(q.fx - n[0]), 1, STEPS - n[0]); (drag.made || [n]).forEach(x => x[2] = l); (drag.els || [drag.el]).forEach(el => el.style.width = l / STEPS * 100 + '%'); }
      else { const s = clamp(q.s - drag.ds, 0, STEPS - n[2]); if (q.m !== n[1]) { n[1] = q.m; trig(R, ch, q.m, audio().currentTime + .005, n[3] ?? .8, .2); } n[0] = s; drag.el.style.left = s / STEPS * 100 + '%'; drag.el.style.top = (HI - n[1]) * RH + 'px'; drag.el.textContent = NOTE[n[1] % 12]; } };
    grid.onpointerup = () => { if (!drag) return; const d = drag; drag = null; if (!d.moved && !d.fresh) list.splice(list.indexOf(d.n), 1); else lastLen = d.n[2]; save(); draw(); };
    grid.oncontextmenu = e => { e.preventDefault(); const n = els.get(e.target); if (n) { list.splice(list.indexOf(n), 1); save(); draw(); } };
    const keys = h('div', { class: 'pr-keys', style: `height:${rowsN * RH}px` }, Array.from({ length: rowsN }, (_, k) => { const m = HI - k; return h('button', { class: 'pr-key' + (NOTE[m % 12].includes('#') ? ' blk' : ''), 'data-key': m, 'aria-label': NOTE[m % 12] + (Math.floor(m / 12) - 1), onpointerdown: () => noteOn(m), onpointerup: () => noteOff(m), onpointerleave: () => noteOff(m) }, m % 12 === 0 ? 'C' + (Math.floor(m / 12) - 1) : ''); }));
    const velLane = h('div', { class: 'pr-vel' }, Array.from({ length: STEPS }, (_, i) => { const ns = list.filter(n => n[0] === i); return ns.length ? h('input', { type: 'range', class: 'sq-velbar', min: 5, max: 100, value: Math.round((ns[0][3] ?? .8) * 100), 'aria-label': 'Loudness of notes at step ' + (i + 1), oninput: e => { ns.forEach(n => n[3] = e.target.value / 100); save(); }, onchange: draw }) : h('i'); }));
    const scroll = h('div', { class: 'pr-scroll' }, keys, grid); setTimeout(() => { const mids = list.map(n => n[1]), c = mids.length ? (Math.max(...mids) + Math.min(...mids)) / 2 : ch.role === 'bass' ? 45 : 66; scroll.scrollTop = (HI - c) * RH - scroll.clientHeight / 2; }, 0);
    const tools = h('div', { class: 'sd-line' },
      h('label', null, 'Instrument', h('select', { 'aria-label': 'Instrument channel', onchange: e => { sel = e.target.value; draw(); } }, S.channels.filter(c => !isStep(c)).map(c => h('option', { value: c.id, selected: c.id === sel }, c.name)))),
      h('label', null, 'Click adds', h('select', { 'aria-label': 'What a click adds', onchange: e => { chord = e.target.value; } }, CHORDS.map(([k, l]) => h('option', { value: k, selected: k === chord }, l)))),
      tog('Scale lock', !!S.lock, () => { S.lock = !S.lock; save(); draw(); ctx.toast(S.lock ? 'Scale lock is on: every note you add or play lands in ' + S.root + ' ' + S.scale + '.' : 'Scale lock is off.'); }, 'Scale lock: notes you add, move or play snap to the key of the song'),
      btn('Arpeggiate', () => { const by = {}; list.forEach(n => (by[n[0]] = by[n[0]] || []).push(n)); let did = false; Object.values(by).forEach(g => { if (g.length < 2) return; did = true; g.sort((a, b) => a[1] - b[1]); const len = Math.max(...g.map(n => n[2])), s0 = g[0][0], vv = g[0][3]; g.forEach(n => list.splice(list.indexOf(n), 1)); for (let k = 0; k < len && s0 + k < STEPS; k++) list.push([s0 + k, g[k % g.length][1], 1, vv]); }); if (!did) return ctx.toast('Arpeggiate needs a chord: two or more notes that start together.'); save(); draw(); }, 'Turn each chord into a run of single notes'),
      btn('Up an octave', () => { list.forEach(n => n[1] = clamp(n[1] + 12, LO, HI)); save(); draw(); }), btn('Down an octave', () => { list.forEach(n => n[1] = clamp(n[1] - 12, LO, HI)); save(); draw(); }),
      h('span', { class: 'hint', title: 'Click to add a note and drag to stretch it. Drag a note to move it. Tap a note to remove it. Dimmed rows are outside the key. Faint notes are your other instruments.' }, 'Click to add a note and drag to stretch it. Drag a note to move it. Tap a note to remove it. Dimmed rows are outside the key. Faint notes are your other instruments. Sound settings are in Smart Controls.'));
    return [h('section', { class: 'sd-card' }, tools), h('section', { class: 'sd-card pr' }, h('div', { class: 'pr-main' }, scroll, h('div', { class: 'pr-velrow' }, h('span', { class: 'pr-vlab' }, 'Loud'), velLane)))];
  }
  function noteOn2(ch, made) { audio(); made.forEach(n => trig(R, ch, n[1], ac.currentTime + .005, n[3], .25)); }
  function clipArt(cl, w, hh) {                                       // a small picture of what is inside a clip: its notes, its sound wave or its curve
    const c = h('canvas', { width: Math.max(8, Math.round(w)), height: hh, 'aria-hidden': 'true' }), x = c.getContext('2d'); x.fillStyle = x.strokeStyle = 'rgba(255,255,255,.85)';
    if (X.clip[cl.type]) { try { X.clip[cl.type].art && X.clip[cl.type].art(cl, x, w, hh, bw); } catch (e) { /* no picture */ } return c; }
    if (cl.type === 'pat') { const p = S.patterns[cl.ref]; if (!p) return c; const chs = S.channels, rh = hh / Math.max(1, chs.length), sw = bw / STEPS;
      for (let b = 0; b < cl.len; b++) chs.forEach((ch, ri) => { if (isStep(ch)) (p.steps[ch.id] || []).forEach((v, i) => { if (v) x.fillRect(b * bw + i * sw, ri * rh, Math.max(1.5, sw - 1), Math.max(1.5, rh - 1)); });
        else { const ns = p.notes[ch.id] || []; if (!ns.length) return; const ms = ns.map(n => n[1]), lo = Math.min(...ms), hi = Math.max(...ms); ns.forEach(n => x.fillRect(b * bw + n[0] * sw, ri * rh + (hi === lo ? .4 : 1 - (n[1] - lo) / (hi - lo)) * Math.max(0, rh - 2), Math.max(1.5, n[2] * sw - 1), 2)); } }); }
    else if (cl.type === 'audio') { const b = bufs.get(cl.ref); if (!b) return c; const d = b.getChannelData(0), per = cl.len * STEPS * stepLen() * b.sampleRate / w, blk = Math.max(1, Math.floor(per)), o0 = (cl.off || 0) * stepLen() * b.sampleRate; for (let px = 0; px < w; px++) { const i0 = Math.floor(o0 + px * per); if (i0 >= d.length) break; let mx = 0; for (let j = i0; j < Math.min(d.length, i0 + blk); j += 8) { const a = Math.abs(d[j]); if (a > mx) mx = a; } const bh = Math.max(1, mx * hh); x.fillRect(px, (hh - bh) / 2, 1, bh); } }
    else { const au = S.autos.find(a => a.id === cl.ref); if (!au) return c; x.lineWidth = 1.5; x.beginPath(); for (let px = 0; px <= w; px += 2) { const py = hh - 1 - auVal(au, px / w) * (hh - 2); px ? x.lineTo(px, py) : x.moveTo(px, py); } x.stroke(); }
    return c;
  }

  let mxFx = 'master';
  const mixerView = () => [...mixerCore(), ...X.mix.flatMap(f => f() || [])];
  function mixerCore() {
    normFx(); const fxBtn = (o, key, scope, name) => { const n = (o[key] || []).filter(x => x.on !== false); return h('button', { class: 'mx-fxbtn' + (mxFx === scope ? ' on' : ''), 'aria-pressed': String(mxFx === scope), title: 'Show the effects on ' + name, onclick: () => { mxFx = scope; draw(); } }, n.length ? n.slice(0, 3).map(x => (ctx.plugins.sound.find(d => d.id === x.type) || {}).short || 'FX').join(' · ') + (n.length > 3 ? ' +' + (n.length - 3) : '') : 'FX +'); };
    const strip = (id, name, o, vk, pk, fxk, hue) => h('div', { class: 'mx-strip' + (id === sel ? ' sel' : '') }, h('b', { style: hue ? 'border-top:3px solid ' + hue : '' }, name),
      h('div', { class: 'mx-fader' }, h('i', { class: 'mx-meter' }, h('u', { 'data-meter': id })), h('input', { type: 'range', class: 'mx-vol', min: 0, max: 100, value: Math.round((o[vk] ?? .9) * 100), 'aria-label': name + ' volume', oninput: e => { o[vk] = e.target.value / 100; const n = id === 'master' ? null : (R && (R.ch[id] || R.audio)); if (n) n.g.gain.value = o[vk]; save(); } })),
      pk ? h('label', { class: 'mx-pan' }, 'L', h('input', { type: 'range', min: -100, max: 100, value: Math.round((o[pk] || 0) * 100), 'aria-label': name + ' left to right', oninput: e => { o[pk] = e.target.value / 100; const n = R && R.ch[id]; if (n && n.p.pan) n.p.pan.value = o[pk]; save(); } }), 'R') : null,
      pk ? h('div', { class: 'mx-ms' }, tog('M', o.mute, () => { o.mute = !o.mute; save(); draw(); }, 'Mute'), tog('S', o.solo, () => { o.solo = !o.solo; save(); draw(); }, 'Solo')) : null, fxBtn(o, fxk, id, name));
    return [h('section', { class: 'sd-card mx' }, h('div', { class: 'mx-strips' }, S.channels.map((ch, i) => strip(ch.id, ch.name, ch, 'vol', 'pan', 'fx', HUES[i % HUES.length])), strip('audio', 'Recordings', S, 'audioVol', null, 'audioFx')),
      h('div', { class: 'mx-master' }, h('h4', null, 'Master'), h('canvas', { class: 'mx-spec', width: 300, height: 90, 'aria-label': 'Spectrum' }), h('canvas', { class: 'mx-scope', width: 300, height: 60, 'aria-label': 'Wave shape' }), h('div', { class: 'mx-fader wide' }, h('i', { class: 'mx-meter' }, h('u', { 'data-meter': 'master' }))), fxBtn(S, 'fx', 'master', 'the whole song'), h('p', { class: 'hint' }, 'Press Play to see the meters move. Every strip has its own effects rack.'))),
      (() => { const ch = CH(mxFx), slots = mxFx === 'master' ? S.fx : mxFx === 'audio' ? S.audioFx : ch ? ch.fx : (mxFx = 'master', S.fx); return h('section', { class: 'sd-card' }, rack(ctx, { title: 'Effects on ' + (mxFx === 'master' ? 'the whole song (master)' : mxFx === 'audio' ? 'Recordings' : ch.name), slots, lib: ctx.plugins.sound, changed: st => { if (st) { rerig(); save(); } }, empty: 'No effects here yet. Press Add effect to open the library: EQ, compressor, reverb, delay and more. The sound goes through them from top to bottom.' })); })()];
  }

  function padsView() { if (isStep(SEL())) { const f = S.channels.find(c => !isStep(c)); if (f) sel = f.id; }
    const steps = S.channels.filter(isStep), ch = SEL(), base = 60 + oct * 12;
    return [h('section', { class: 'sd-card' }, h('h4', null, 'Launch patterns'), h('div', { class: 'pd-grid' }, S.patterns.map((q, i) => h('button', { class: 'pd-pad pat' + (i === pat ? ' on' : '') + (i === queued ? ' next' : ''), title: 'Switch to pattern ' + q.name + ' at the next bar', onclick: () => { if (playing && !songMode) { queued = i; draw(); } else { pat = i; play(false); draw(); } } }, q.name, patHas(q) ? null : h('small', null, 'empty')))), h('p', { class: 'hint' }, 'While a pattern loops, tap another to switch to it on the next bar.')),
      h('section', { class: 'sd-card' }, h('h4', null, 'Drum pads'), h('div', { class: 'pd-grid' }, steps.map((c, i) => h('button', { class: 'pd-pad', 'data-pad': c.id, style: 'border-color:' + HUES[i % HUES.length], onpointerdown: () => padHit(i) }, c.name, i < 8 ? h('small', null, String(i + 1)) : null))), h('p', { class: 'hint' }, 'Tap, press number keys 1 to 8, or use the buttons on a game controller.')),
      h('section', { class: 'sd-card' }, h('div', { class: 'sd-line' }, h('h4', null, 'Keys'), h('label', null, 'Instrument', h('select', { onchange: e => { sel = e.target.value; draw(); } }, S.channels.filter(c => !isStep(c)).map(c => h('option', { value: c.id, selected: c.id === ch.id }, c.name)))), btn('Octave down', () => { oct = Math.max(-2, oct - 1); draw(); }, 'Z'), btn('Octave up', () => { oct = Math.min(1, oct + 1); draw(); }, 'X'), tog(midiOn ? 'MIDI connected' : 'Connect MIDI keyboard', midiOn, midiConnect, 'Use a MIDI keyboard or pad controller')),
        h('div', { class: 'pd-keys' }, Array.from({ length: 25 }, (_, k) => { const m = base + k, blk = NOTE[m % 12].includes('#'); return h('button', { class: 'pd-key' + (blk ? ' blk' : ''), 'data-key': m, 'aria-label': NOTE[m % 12], onpointerdown: e => { e.preventDefault(); noteOn(m); }, onpointerup: () => noteOff(m), onpointerleave: () => noteOff(m) }, k < 13 ? h('small', null, KEYS[k].toUpperCase()) : null); })),
        h('p', { class: 'hint' }, 'Play with the letter keys shown. Turn on Rec and Play pattern to write what you play into the pattern.'))];
  }
  const typing = e => { const t = e.target; return t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable || (t.tagName === 'INPUT' && !/^(range|checkbox|radio|button)$/.test(t.type)); };
  // Logic-style key commands. While Musical Typing is on, the letter keys play notes instead.
  window.addEventListener('keydown', e => { if (!open || typing(e) || !$('modal').hidden) return; if (e.target.closest && e.target.closest('[role=slider],[role=application],.lx-menu')) return;   // knobs, the node graph and open menus handle their own keys
    if (e.target !== document.body && e.target !== document.documentElement && !root.contains(e.target)) return;   // a dialog, the Copilot palette or the asset tray has the keyboard
    if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'z') { e.preventDefault(); e.stopImmediatePropagation(); e.shiftKey ? redo() : undo(); return; }
    if ((e.ctrlKey || e.metaKey) && e.shiftKey && !e.altKey && e.key.toLowerCase() === 'k') { e.preventDefault(); e.stopImmediatePropagation(); mt = !mt; bar(); draw(); ctx.toast(mt ? 'Musical Typing is on: the letter keys play notes.' : 'Musical Typing is off.'); return; }
    if (e.ctrlKey || e.metaKey || e.altKey) return;   // Ctrl/Cmd+K (Copilot), Ctrl/Cmd+S and Ctrl/Cmd+E belong to the whole app
    if (e.key === '?' || (e.shiftKey && e.key.toLowerCase() === 'a')) return;   // shortcuts overlay and asset tray
    e.stopImmediatePropagation();
    if (e.key === ' ' && e.target.tagName !== 'BUTTON') { e.preventDefault(); if (playing) stop(); else play(true); return; }
    if (e.key === 'Escape') { closeMenu(); if (picked.size) { picked = new Set(); selClip = null; draw(); } return; }
    if ((e.key === 'Delete' || e.key === 'Backspace') && (picked.size || selClip)) { e.preventDefault(); if (e.shiftKey) { rippleSel(); return; } S.clips = S.clips.filter(c => !picked.has(c) && c !== selClip); picked = new Set(); selClip = null; save(); draw(); return; }
    if (e.repeat) return; const k = e.key.toLowerCase();
    if (mt) { if (k === 'z') { oct = Math.max(-2, oct - 1); if (view === 'pads') draw(); return; } if (k === 'x') { oct = Math.min(1, oct + 1); if (view === 'pads') draw(); return; }
      if (KEYS.includes(k)) { noteOn(60 + oct * 12 + KEYS.indexOf(k)); return; } if (k >= '1' && k <= '8') { padHit(+k - 1); return; } }
    if (e.key === 'Enter') { e.preventDefault(); goTo(0); return; }
    const cmd = { ',': () => goTo(Math.ceil(ph / STEPS) * STEPS - STEPS), '.': () => goTo(Math.floor(ph / STEPS) * STEPS + STEPS), r: recordNow, c: toggleCycle, k: () => { S.metro = !S.metro; save(); bar(); },
      y: () => { left.lib = !left.lib; draw(); }, i: () => { left.insp = !left.insp; draw(); }, b: () => { view = view === 'smart' ? '' : 'smart'; draw(); }, x: () => { view = view === 'mixer' ? '' : 'mixer'; if (view) audio(); draw(); }, e: () => { view = isEd(view) ? '' : edTab; draw(); },
      d: () => side('list'), p: () => side('notes'), o: () => side('loops'), f: () => side('browser'), '/': () => { help = !help; qh.hidden = !help; bar(); },
      t: () => { if (!showTools) { showTools = true; draw(); } const b = toolRow.querySelector('.lx-toolbtn'); if (b) toolMenu(b, 1); }, '-': () => zoomBy(1 / 1.4), '=': () => zoomBy(1.4), s: () => splitSel(), q: () => trimSel(false), w: () => trimSel(true), v: () => { tool = 'pointer'; draw(); } }[k];
    if (cmd) { e.preventDefault(); cmd(); }
  }, true);
  window.addEventListener('keyup', e => { if (!open || typing(e) || !mt) return; const k = e.key.toLowerCase(); if (KEYS.includes(k)) noteOff(60 + oct * 12 + KEYS.indexOf(k)); }, true);
  ctx.openSound = () => { if (ctx.playing) ctx.stopPlay(); load(); open = true; root.hidden = false; selClip = null; picked = new Set(); draw(); };
  ctx.closeSound = () => { stop(); closeMenu(); open = false; root.hidden = true; tipEl.hidden = true; };
  /* ---------- O2: shared transport, score to picture, and the shared tools ---------- */
  // Short one-shot sounds for games and for Video's sound-effect drops, rendered from the drum kit.
  const SFX_LIST = Object.entries(DRUMS).map(([id, name]) => ({ id: 'sfx:' + id, name, drum: id })).concat(Object.entries(SFX).map(([id, s]) => ({ id: 'fx:' + id, name: s[0], made: id })));
  async function sfxBlob(id) { const it = SFX_LIST.find(x => x.id === id || x.drum === id); if (!it) return null; if (it.made) return sfxWav(it.made); const OC = window.OfflineAudioContext || window.webkitOfflineAudioContext; if (!OC) return null; const c = new OC(1, 44100, 44100); drumHit(c, c.destination, it.drum, S.kit, 0.01, 1); const b = await c.startRendering(), d = b.getChannelData(0), n = d.length, buf = new ArrayBuffer(44 + n * 2), v = new DataView(buf), w = (o, t) => { for (let i = 0; i < t.length; i++) v.setUint8(o + i, t.charCodeAt(i)); };
    w(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); w(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, 44100, true); v.setUint32(28, 88200, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, n * 2, true); for (let i = 0; i < n; i++) v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, d[i])) * 32767, true); return new Blob([buf], { type: 'audio/wav' }); }
  ctx.sound = { x: { get S() { return S; }, get R() { return R; }, get ac() { return ac; }, get bw() { return bw; }, get ph() { return ph; }, set ph(v) { ph = Math.max(0, v); lcd(-2); head(); }, get selClip() { return selClip && S.clips.includes(selClip) ? selClip : null; }, set selClip(c) { selClip = c; picked = new Set(c ? [c] : []); }, get sel() { return sel; }, set sel(v) { sel = v; }, get pat() { return pat; }, set pat(v) { pat = v; }, get view() { return view; }, set view(v) { view = v; }, get selTrk() { return selTrk; }, set selTrk(v) { selTrk = v; }, get playing() { return playing; }, get songMode() { return songMode; }, get open() { return open; },
      root, bufs, save, draw, drawTracks, addLoop, play, stop, get picked() { return [...picked].filter(c => S.clips.includes(c)); }, status, audio, prep, rerig, stepLen, trig, addAudio, placeAt, nT, uid, btn, ib, tog, knob, slider, CH, SEL, P, hz, inScale, lockM, wav, regionName, synthNote, drumHit, noise, env, songBars, load: () => { load(); if (open) draw(); }, STEPS, TH, HEADW, SCALES, ROOT_SEMI, NOTE, PRESETS, HUES, blankPat, synthCh, drumCh, isStep, toData },
    renamables: kind => { if (kind === 'clips') return S.clips.slice().sort((a, b) => a.track - b.track || a.start - b.start).map(c => ({ id: c.id, name: regionName(c) })); const n = nT(); return S.trk.slice(0, n).map((t, i) => ({ id: 't' + i, name: t.name })); },
    renameMany: (kind, map) => { let n = 0; if (kind === 'clips') S.clips.forEach(c => { if (map[c.id] && map[c.id] !== regionName(c)) { c.name = String(map[c.id]).slice(0, 24); n++; } }); else { nT(); S.trk.forEach((t, i) => { if (map['t' + i] && map['t' + i] !== t.name) { t.name = String(map['t' + i]).slice(0, 18); n++; } }); } if (n) { save(); if (open) draw(); } return n; }, sfx: () => SFX_LIST.map(x => ({ id: x.id, name: x.name })), sfxBlob, splitAtPlayhead: () => splitSel(), trimStart: () => trimSel(false), trimEnd: () => trimSel(true), rippleDelete: () => rippleSel(), fade: v => fadeSel(v), duplicate: () => dupSel(), seek: sec => TP.seek(sec), get time() { return phSec(); }, applyBeat, audition, summary, undo, redo, exportWav, quantize, get state() { return S; }, play, stop, renderSong, noteOn, noteOff, padHit, setView: v => { view = v === 'list' ? '' : v; draw(); }, addAudio, setTool: (a, b) => { if (a) tool = a; if (b) tool2 = b; draw(); }, get tools() { return [tool, tool2]; } };
  /* one undo for the whole app, the shared library, and the shortcut list */
  if (ctx.tools) {
    const MODE = { select: 'pointer', cut: 'scissors', trim: 'pointer', draw: 'pencil', erase: 'eraser', text: 'text' }; let asked = 'select';
    const mode = k => ({ ownKey: true, noSelection: true, apply: () => { asked = k; tool = MODE[k]; if (!showTools) showTools = true; draw(); } }), act = (fn, o) => ({ ownKey: true, apply: (target, arg) => fn(arg), ...o });
    ctx.tools.adapt('sound', {
      selection: () => { if (!open || !selClip || !S.clips.includes(selClip)) return null; const el = root.querySelector('.lx-rg.sel'); let rect = el ? el.getBoundingClientRect() : null; /* a region scrolled out of the track list has no place for a tool bar */ for (let p = el && el.parentElement; rect && p && p !== root; p = p.parentElement) { if (getComputedStyle(p).overflowY === 'visible') continue; const c = p.getBoundingClientRect(); if (rect.bottom < c.top + 4 || rect.top > c.bottom - 4 || rect.right < c.left + 4 || rect.left > c.right - 4) rect = null; } return { kind: 'clip', id: selClip.id, name: regionName(selClip), rect }; },
      current: () => tool === 'pointer' ? (asked === 'trim' ? 'trim' : 'select') : tool === 'scissors' ? 'cut' : tool === 'pencil' ? 'draw' : tool === 'eraser' ? 'erase' : tool === 'text' ? 'text' : tool,
      tools: { select: mode('select'), cut: mode('cut'), trim: mode('trim'), draw: mode('draw'), erase: mode('erase'), text: mode('text'),
        split: act(() => splitSel(), { noSelection: true }), trimStart: act(() => trimSel(false), { noSelection: true }), trimEnd: act(() => trimSel(true), { noSelection: true }), ripple: act(() => rippleSel()), fade: act(v => fadeSel(v)),
        speed: act(v => { const nv = Number.isFinite(+v) && v !== undefined ? clamp(Math.round(+v > 4 ? +v : S.bpm * +v), 60, 180) : S.bpm >= 180 ? 60 : Math.min(180, S.bpm + 20); S.bpm = nv; save(); draw(); ctx.toast('The whole song now plays at ' + nv + ' beats per minute.'); TP.tell('bpm', 'sound'); }, { noSelection: true, name: 'Tempo', hint: 'In Sound, speed is the tempo of the whole song.' }),
        marker: act(() => { const c = S.cycle = S.cycle || { on: false, a: 0, b: 4 }, at = Math.floor(ph / STEPS); c.a = at; c.b = Math.max(at + 1, c.b > at ? c.b : at + 4); save(); draw(); ctx.toast('The cycle area now starts at bar ' + (at + 1) + '.'); }, { noSelection: true, name: 'Mark this bar', hint: 'Start the cycle area at the playhead.' }),
        duplicate: act(() => dupSel(), { ownKey: false }), delete: act(() => { S.clips = S.clips.filter(c => !picked.has(c) && c !== selClip); picked = new Set(); selClip = null; save(); draw(); }, { ownKey: true }),
        zoomIn: { noSelection: true, apply: () => zoomBy(1.4) }, zoomOut: { noSelection: true, apply: () => zoomBy(1 / 1.4) }, fit: { noSelection: true, apply: () => { const sc = root.querySelector('.lx-scroll'); if (sc) zoomBy(clamp((sc.clientWidth - HEADW - 20) / Math.max(4, Math.ceil(songBars())), 24, 220) / bw, 0); } } } });
  }
  ctx.history && ctx.history.register('sound', { undo, redo, canUndo: () => undoS.length > 0, canRedo: () => redoS.length > 0, ownKeys: true });
  if (ctx.library) {
    ctx.library.provide('sound', () => { const sg = ctx.project.song; if (!sg) return []; if (sg !== S) load(); const out = [];
      if (!empty()) out.push({ id: 'sound:song', kind: 'audio', name: ($('proj-name').value || 'My') + ' song', main: true, get: async () => { const a = await ctx.songAudio(); if (!a) throw new Error('Your song is empty.'); return { blob: a.blob }; } });
      (S.audio || []).slice(0, 12).forEach(a => out.push({ id: 'sound:audio:' + a.id, kind: 'audio', name: a.name, get: async () => ({ url: a.data }) })); return out; });
    ctx.library.accept('sound', { kinds: ['audio'], label: 'Sound: a track', take: async item => { if (ctx.project.song !== S) load(); const blob = await ctx.library.toBlob(item), a = await addAudio(blob, item.name || 'Sound'); if (!a) return false; audioWant = 'clip'; gotAudio(a); return { note: a.name + ' is on a track in Sound at the playhead.' }; } });
  }
  if (ctx.addCommand) [['sound.play', 'Play or stop the song', 'Space', () => { playing ? stop() : play(true); }], ['sound.stems', 'Export stems: each track as its own WAV (zip)', '', () => exportStems()], ['sound.remixkit', 'Remix kit: every track as its own sound in the Library', '', () => exportStems('library')], ['sound.typing', 'Musical Typing: play notes with the letter keys', 'Ctrl+Shift+K', () => { mt = !mt; bar(); draw(); }], ['sound.record', 'Record what you play into the pattern', 'R', () => recordNow()], ['sound.cycle', 'Cycle: loop the marked area', 'C', () => toggleCycle()],
    ['sound.mixer', 'Open or close the Mixer', 'X', () => { view = view === 'mixer' ? '' : 'mixer'; draw(); }], ['sound.editors', 'Open or close the Editors', 'E', () => { view = isEd(view) ? '' : edTab; draw(); }], ['sound.tools', 'Tool menu', 'T', () => { const b = toolRow.querySelector('.lx-toolbtn'); if (b) toolMenu(b, 1); }], ['sound.help', 'Quick Help', '/', () => { help = !help; qh.hidden = !help; bar(); }], ['sound.start', 'Go to the beginning', 'Enter', () => goTo(0)]]
    .forEach(([id, label, keys, run]) => ctx.addCommand({ id, label, studio: 'sound', keys, run: () => { if (open) run(); } }));
}
