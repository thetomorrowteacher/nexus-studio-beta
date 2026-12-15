// Nexus Studio — Sound: harmony, players and synthesis (O14 F and G). Plugs into sound.js through ctx.soundExt and ctx.sound.x.
//   F  a chord track the note parts follow · session players (drums, bass, keys) that play from the chords and a style, by rule
//   G  per-note expression (loudness, pitch bend, vibrato) · a small modular synth rack built from Web Audio nodes
// Saved inside the song: song.chords = [{ bar, len, root, q }], song.chordsOff, channel.follow, player clips { type:'player', role, style, energy, fill, seed, ch },
// note[4] = { b: bend in semitones, m: vibrato 0..1 }, and channels of type 'mod' with channel.rack = { amp, mods }. Old songs load unchanged.
import { h } from './ui.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const QUAL = { maj: [0, 4, 7], min: [0, 3, 7], 7: [0, 4, 7, 10], m7: [0, 3, 7, 10], maj7: [0, 4, 7, 11], dim: [0, 3, 6], sus4: [0, 5, 7] };
const QNAME = { maj: ['', 'Major'], min: ['m', 'Minor'], 7: ['7', 'Seventh'], m7: ['m7', 'Minor seventh'], maj7: ['maj7', 'Major seventh'], dim: ['dim', 'Diminished'], sus4: ['sus4', 'Suspended'] };
const PROGS = [
  ['Pop: I  V  vi  IV', [[0, 'maj'], [7, 'maj'], [9, 'min'], [5, 'maj']]], ['Fifties: I  vi  IV  V', [[0, 'maj'], [9, 'min'], [5, 'maj'], [7, 'maj']]], ['Jazz: ii  V  I', [[2, 'm7'], [7, '7'], [0, 'maj7'], [0, 'maj7']]],
  ['Twelve-bar blues', [[0, '7'], [0, '7'], [0, '7'], [0, '7'], [5, '7'], [5, '7'], [0, '7'], [0, '7'], [7, '7'], [5, '7'], [0, '7'], [7, '7']]],
  ['Epic minor: i  VI  III  VII', [[0, 'min'], [8, 'maj'], [3, 'maj'], [10, 'maj']]], ['Sad minor: i  iv  v  i', [[0, 'min'], [5, 'min'], [7, 'min'], [0, 'min']]], ['Spanish minor: i  VII  VI  V', [[0, 'min'], [10, 'maj'], [8, 'maj'], [7, 'maj']]]];
const STYLES = { pop: 'Pop', rock: 'Rock', hiphop: 'Hip-hop', house: 'House', funk: 'Funk', ballad: 'Ballad' };
// drum rows per style: x a hit, o a soft hit that drops out at low energy
const BEATS = {
  pop: { kick: 'x-------x-o-----', snare: '----x-------x---', hat: 'x-x-x-x-x-x-x-x-' }, rock: { kick: 'x-----o-x-------', snare: '----x-------x---', hat: 'x-x-x-x-x-x-x-x-', ohat: '--------------o-' },
  hiphop: { kick: 'x------o--x-----', snare: '----x-------x---', clap: '----x-------x---', hat: 'x-xox-x-x-xox-x-' }, house: { kick: 'x---x---x---x---', clap: '----x-------x---', ohat: '--x---x---x---x-', hat: 'o-o-o-o-o-o-o-o-' },
  funk: { kick: 'x--o--x---o--x--', snare: '----x--o-o--x--o', hat: 'xoxoxoxoxoxoxoxo' }, ballad: { kick: 'x---------o-----', snare: '--------x-------', hat: 'x---x---x---x---' } };
const BASS = { pop: [[0, 6, 0], [6, 2, 0, .5], [8, 6, 0], [14, 2, 7, .5]], rock: [0, 2, 4, 6, 8, 10, 12, 14].map(s => [s, 2, 0, s % 4 ? .35 : 0]), hiphop: [[0, 5, 0], [7, 2, 0, .4], [10, 4, 0], [14, 1, 12, .75]], house: [[2, 2, 0], [6, 2, 0], [10, 2, 0], [14, 2, 12, .6], [14, 2, 0, -.6]],
  funk: [[0, 2, 0], [3, 1, 12, .4], [6, 1, 0, .3], [8, 2, 0], [10, 1, 12, .4], [13, 1, 7, .5]], ballad: [[0, 12, 0], [12, 4, 7, .5]] };   // [step, length, semitones above the root, least energy (negative: only below)]
const KEYSR = { pop: [[0, 6], [6, 6], [12, 4]], rock: [[0, 3], [4, 3], [8, 3], [12, 3]], hiphop: [[0, 8], [10, 4]], house: [[2, 2], [6, 2], [10, 2], [14, 2]], funk: [[2, 1], [5, 1], [10, 1], [13, 1]], ballad: [[0, 16]] };
const MODS = { osc: ['Oscillator', () => ({ t: 'osc', wave: 'sawtooth', oct: 0, fine: 0, lvl: .6, to: 'amp' })], noise: ['Noise', () => ({ t: 'noise', lvl: .3, to: 'amp' })], filter: ['Filter', () => ({ t: 'filter', kind: 'lowpass', cut: 1800, res: 1, to: 'amp' })],
  lfo: ['Wobbler (LFO)', () => ({ t: 'lfo', wave: 'sine', rate: 4, depth: .4, to: 'amp.gain' })], env: ['Sweep (envelope)', () => ({ t: 'env', a: .01, d: .3, amt: .6, to: 'amp.gain' })] };
const PATCHES = {
  'Classic lead': () => ({ amp: { a: .01, d: .2, s: .7, r: .15 }, mods: [{ id: 'o1', t: 'osc', wave: 'sawtooth', oct: 0, fine: 0, lvl: .6, to: 'f1' }, { id: 'f1', t: 'filter', kind: 'lowpass', cut: 1200, res: 3, to: 'amp' }, { id: 'e1', t: 'env', a: .01, d: .35, amt: .6, to: 'f1.cut' }] }),
  'Wobble bass': () => ({ amp: { a: .01, d: .2, s: .9, r: .1 }, mods: [{ id: 'o1', t: 'osc', wave: 'sawtooth', oct: -1, fine: 0, lvl: .6, to: 'f1' }, { id: 'o2', t: 'osc', wave: 'square', oct: -2, fine: 0, lvl: .4, to: 'f1' }, { id: 'f1', t: 'filter', kind: 'lowpass', cut: 600, res: 7, to: 'amp' }, { id: 'l1', t: 'lfo', wave: 'sine', rate: 4, depth: .8, to: 'f1.cut' }] }),
  'Glass pad': () => ({ amp: { a: .3, d: .6, s: .8, r: .7 }, mods: [{ id: 'o1', t: 'osc', wave: 'sawtooth', oct: 0, fine: 9, lvl: .4, to: 'f1' }, { id: 'o2', t: 'osc', wave: 'sawtooth', oct: 0, fine: -9, lvl: .4, to: 'f1' }, { id: 'o3', t: 'osc', wave: 'sine', oct: 1, fine: 0, lvl: .25, to: 'amp' }, { id: 'f1', t: 'filter', kind: 'lowpass', cut: 1500, res: 1, to: 'amp' }, { id: 'l1', t: 'lfo', wave: 'sine', rate: .6, depth: .25, to: 'f1.cut' }] }),
  'Noise hit': () => ({ amp: { a: .002, d: .15, s: 0, r: .12 }, mods: [{ id: 'n1', t: 'noise', lvl: .8, to: 'f1' }, { id: 'o1', t: 'osc', wave: 'sine', oct: -1, fine: 0, lvl: .5, to: 'amp' }, { id: 'f1', t: 'filter', kind: 'bandpass', cut: 2400, res: 4, to: 'amp' }, { id: 'e1', t: 'env', a: .002, d: .12, amt: .7, to: 'o1.pitch' }] }),
};

function start(ctx) {
  const x = ctx.sound.x, X = ctx.soundExt, S = () => x.S, STEPS = x.STEPS, NOTE = x.NOTE;
  const keyRoot = () => x.ROOT_SEMI[S().root] || 0, minorKey = () => S().scale === 'minor' || S().scale === 'blues';
  const pc = m => ((m % 12) + 12) % 12, chName = c => NOTE[pc(c.root)] + QNAME[c.q][0];
  const menu = (anchor, rows, label) => ctx.hud && ctx.hud.menu ? ctx.hud.menu(anchor, rows, { label }) : null;

  /* ---------- F1: the chord track ---------- */
  const chords = () => (S().chords = S().chords || []);
  const tidy = () => { const c = chords(); c.forEach(k => { k.bar = Math.max(0, Math.round(k.bar)); k.len = clamp(Math.round(k.len) || 1, 1, 16); k.root = pc(k.root); if (!QUAL[k.q]) k.q = 'maj'; }); c.sort((a, b) => a.bar - b.bar); for (let i = c.length - 1; i > 0; i--) if (c[i].bar === c[i - 1].bar) c.splice(i - 1, 1); c.forEach((k, i) => { if (c[i + 1]) k.len = Math.min(k.len, c[i + 1].bar - k.bar); }); return c; };
  const chordAt = g => { const s = S(); if (s.chordsOff || !s.chords || !s.chords.length) return null; const b = g / STEPS; for (const k of s.chords) if (b >= k.bar && b < k.bar + k.len) return k; return null; };
  const tonic = () => ({ root: keyRoot(), q: minorKey() ? 'min' : 'maj' });
  const snap = (m, set) => { for (let d = 0; d < 7; d++) { if (set.has(pc(m - d))) return m - d; if (set.has(pc(m + d))) return m + d; } return m; };
  // a note written over the home chord moves with the chord under it, then settles on the nearest note of that chord or of the key
  X.map = (ch, m, g) => { if (ch.follow === false) return m; const c = chordAt(g); if (!c) return m; const kr = keyRoot(), sh = ((c.root - kr + 18) % 12) - 6, tones = new Set(QUAL[c.q].map(i => pc(c.root + i)));
    if (ch.role === 'bass' || ch.preset === 'bass') return snap(m + sh, tones); if (S().scale !== 'all') x.SCALES[S().scale].forEach(i => tones.add(pc(kr + i))); else return m + sh; return snap(m + sh, tones); };
  let selCh = -1;
  const hear = c => { x.audio(); const ch = S().channels.find(k => k.role === 'keys') || S().channels.find(k => !x.isStep(k)); if (!ch) return; voicing(c).forEach(m => x.trig(x.R, ch, m, x.ac.currentTime + .01, .7, .6)); };
  const addChord = (bar, o = {}) => { const t = tonic(), c = { bar, len: 1, root: t.root, q: t.q, ...o }; chords().push(c); tidy(); selCh = chords().indexOf(c); if (S().chordsOff) S().chordsOff = false; x.save(); return c; };
  function fillProg(i, each) { const [name, list] = PROGS[i], kr = keyRoot(), bars = Math.max(list.length * each, Math.ceil(x.songBars() / (list.length * each)) * list.length * each), out = [];
    for (let b = 0, k = 0; b < bars; b += each, k++) { const [d, q] = list[k % list.length]; out.push({ bar: b, len: each, root: pc(kr + d), q }); }
    S().chords = out; S().chordsOff = false; selCh = 0; x.save(); x.draw(); ctx.toast(name.split(':')[0] + ' chords are on the chord track in ' + S().root + '. Your note parts and session players now follow them.', { action: { label: 'Undo', fn: () => ctx.sound.undo() } }); }
  X.rows.push(({ W, bw }) => { const c = S().chords; if (!c || !c.length) return null; const off = !!S().chordsOff;
    const lane = h('div', { class: 'cx-clane' + (off ? ' off' : ''), style: `width:${W}px`, 'aria-label': 'Chord track' }, c.map((k, i) => h('button', { type: 'button', class: 'cx-chord' + (i === selCh ? ' sel' : ''), style: `left:${k.bar * bw}px;width:${Math.max(18, k.len * bw - 2)}px`, 'aria-label': chName(k) + ' chord at bar ' + (k.bar + 1) + ', ' + k.len + (k.len === 1 ? ' bar' : ' bars'), 'data-tip': QNAME[k.q][1] + ' chord on ' + NOTE[k.root] + '. Click to edit.', onclick: e => { e.stopPropagation(); selCh = i; hear(k); x.view = 'chords'; x.draw(); } }, chName(k))));
    lane.onclick = e => { if (e.target !== lane) return; const bar = Math.floor((e.clientX - lane.getBoundingClientRect().left) / bw); if (c.some(k => bar >= k.bar && bar < k.bar + k.len)) return; addChord(bar); x.view = 'chords'; x.draw(); };
    return { h: matchMedia('(pointer:coarse)').matches ? 40 : 26, head: h('div', { class: 'cx-chead' }, h('b', null, 'Chords'), h('button', { type: 'button', class: 'lx-ms' + (off ? '' : ' on s'), 'aria-pressed': String(!off), 'aria-label': 'Parts follow the chords', 'data-tip': off ? 'Chords are off. Parts play as written.' : 'Parts follow the chords', onclick: () => { S().chordsOff = !off; x.save(); x.draw(); } }, 'F')), lane }; });
  let each = 1;
  function chordsView() {
    const c = tidy(), s = S(); if (selCh >= c.length) selCh = c.length - 1;
    const sel = (lab, val, opts, fn) => h('label', null, lab, h('select', { 'aria-label': lab, onchange: e => fn(e.target.value) }, opts.map(([v, l]) => h('option', { value: v, selected: String(v) === String(val) }, l))));
    const num = (lab, val, min, max, fn) => h('label', null, lab, h('input', { type: 'number', min, max, step: 1, value: val, 'aria-label': lab, onchange: e => { fn(clamp(Math.round(+e.target.value) || min, min, max)); tidy(); x.save(); x.draw(); } }));
    const top = h('div', { class: 'sd-line' },
      x.tog('Parts follow chords', !s.chordsOff, () => { s.chordsOff = !s.chordsOff; x.save(); x.draw(); }, 'When on, every note part and session player moves with the chord under it'),
      h('label', null, 'Start from', h('select', { 'aria-label': 'Fill the chord track with a progression', onchange: e => { const i = e.target.value; e.target.value = ''; if (i !== '') fillProg(+i, each); } }, h('option', { value: '' }, 'A progression in ' + s.root + '…'), PROGS.map(([n], i) => h('option', { value: i }, n)))),
      sel('Each chord lasts', each, [[1, '1 bar'], [2, '2 bars'], [4, '4 bars']], v => { each = +v; }),
      x.btn('Add chord', () => { const end = c.length ? c[c.length - 1].bar + c[c.length - 1].len : Math.floor(x.ph / STEPS); addChord(end); x.draw(); }, 'Add a chord after the last one'),
      c.length ? x.btn('Clear', () => { s.chords = []; selCh = -1; x.save(); x.draw(); }, 'Remove every chord. Parts play as written again.') : null);
    const cards = c.length ? h('div', { class: 'cx-cards' }, c.map((k, i) => h('div', { class: 'cx-card' + (i === selCh ? ' sel' : ''), onpointerdown: () => { selCh = i; } }, h('b', null, chName(k)),
      num('Bar', k.bar + 1, 1, 256, v => { k.bar = v - 1; }), num('Bars long', k.len, 1, 16, v => { k.len = v; }),
      sel('Root', k.root, NOTE.map((n, j) => [j, n]), v => { k.root = +v; x.save(); x.draw(); hear(k); }), sel('Kind', k.q, Object.entries(QNAME).map(([q, n]) => [q, n[1]]), v => { k.q = v; x.save(); x.draw(); hear(k); }),
      h('span', { class: 'lx-chips' }, x.btn('Hear', () => hear(k), 'Hear this chord'), x.btn('Delete', () => { c.splice(i, 1); x.save(); x.draw(); }, 'Delete this chord', 'danger')))))
      : h('p', { class: 'hint' }, 'No chords yet. Pick a progression above, or press Add chord. A chord row then appears above the tracks: click an empty bar there to add a chord, or a chord to change it.');
    const who = h('div', { class: 'sd-line' }, h('b', null, 'Who follows'), s.channels.filter(k => !x.isStep(k)).map(k => x.tog(k.name, k.follow !== false, () => { k.follow = k.follow === false; x.save(); x.draw(); }, k.name + (k.follow !== false ? ' follows the chords' : ' plays exactly as written'))), h('span', { class: 'hint' }, 'Write a part over the home chord (' + chName(tonic()) + '). It moves to fit each chord and stays in ' + s.root + ' ' + s.scale + '.'));
    return [h('section', { class: 'sd-card' }, top), h('section', { class: 'sd-card' }, cards), h('section', { class: 'sd-card' }, who)];
  }
  X.views.chords = { ed: true, label: 'Chords', draw: chordsView }; X.tabs.push({ id: 'chords', label: 'Chords' });

  /* ---------- F2: session players. One rule set turns the chord under each step into drum hits, a bass line or keyboard chords. ---------- */
  const rnd = (seed, g, salt) => { const v = Math.sin((seed || 1) * 12.9898 + g * 78.233 + salt * 37.719) * 43758.5453; return v - Math.floor(v); };
  const voicing = c => QUAL[c.q].map(i => { let m = 48 + pc(c.root) + i; while (m < 55) m += 12; while (m >= 67) m -= 12; return m; }).sort((a, b) => a - b);
  function events(cl, k, g) {
    const st = STYLES[cl.style] ? cl.style : 'pop', e = cl.energy ?? .5, s = ((k % STEPS) + STEPS) % STEPS, bar = Math.floor(k / STEPS), out = [], c = chordAt(g) || tonic();
    if (cl.role === 'drums') { const B = BEATS[st];
      if (cl.fill !== false && bar % 4 === 3 && s >= 12 && e > .2) { out.push({ d: s >= 14 ? 'tom' : 'snare', v: .5 + (s - 12) * .12 }); return out; }
      Object.keys(B).forEach(d => { const chx = B[d][s]; if (chx === 'x') out.push({ d, v: d === 'hat' ? (s % 4 ? .5 : .7) : .9 }); else if (chx === 'o' && e >= .34) out.push({ d, v: d === 'kick' ? .75 : .4 }); });
      if (e < .34) return out.filter(o => o.d !== 'hat' || s % 4 === 0);
      if (e > .67) { if (!out.some(o => o.d === 'hat' || o.d === 'ohat') && rnd(cl.seed, s, 1) < .8) out.push({ d: 'hat', v: .28 }); if (s % 4 !== 0 && s % 2 === 1 && rnd(cl.seed, s + bar % 2 * 16, 2) < (e - .6) * .5) out.push({ d: 'snare', v: .28 }); }
      if (cl.fill !== false && bar > 0 && bar % 4 === 0 && s === 0 && e > .4) out.push({ d: 'ohat', v: .6 });
      return out; }
    if (cl.role === 'bass') { const base = 36 + pc(c.root); BASS[st].forEach(([at, len, semi, need]) => { if (at !== s) return; if (need > 0 && e < need) return; if (need < 0 && e >= -need) return; out.push({ m: base + semi, len, v: .8 + (s % 4 ? 0 : .1) }); });
      if (s === 15 && e > .7) { const nx = chordAt(g + 1); if (nx && nx !== c && !out.length) out.push({ m: 36 + pc(nx.root) - 1, len: 1, v: .7 }); }
      return out; }
    const tones = voicing(c);
    if (st === 'ballad' && e >= .5) { if (s % 2 === 0) out.push({ m: tones[(s / 2) % tones.length] + (s === 8 ? 12 : 0), len: 4, v: .55 + rnd(cl.seed, s, 3) * .15 }); return out; }
    KEYSR[st].forEach(([at, len]) => { if (at !== s) return; if (e < .34 && at % 8 !== 0 && KEYSR[st].length > 2 && at !== KEYSR[st][0][0]) return; tones.forEach((m, i) => out.push({ m, len, v: .55 + e * .2 - i * .03 })); if (e > .67) out.push({ m: tones[0] + 12, len, v: .5 }); });
    return out;
  }
  const drumFor = d => { const cs = S().channels, f = n => cs.find(c => c.type === 'drum' && c.drum === n); return f(d) || f({ ohat: 'hat', clap: 'snare', tom: 'snare', rim: 'snare' }[d] || d); };
  const pitched = cl => S().channels.find(c => c.id === cl.ch && !x.isStep(c)) || S().channels.find(c => c.role === (cl.role === 'bass' ? 'bass' : 'keys')) || null;
  X.clip.player = { hue: '#4fbf5a', view: 'player', name: cl => ({ drums: 'Drummer', bass: 'Bass player', keys: 'Keys player' })[cl.role] + ' · ' + (STYLES[cl.style] || 'Pop'),
    fire(rg, cl, g, a, z, t) { const evs = events(cl, g - a, g), sl = x.stepLen(); if (!evs.length) return; const ch = cl.role === 'drums' ? null : pitched(cl); evs.forEach(ev => { if (ev.d) { const dc = drumFor(ev.d); if (dc) x.trig(rg, dc, null, t, ev.v); } else if (ch) x.trig(rg, ch, ev.m, t, ev.v, ev.len * sl * .95); }); },
    art(cl, c2, w, hh) { const n = Math.round(cl.len * STEPS), sw = w / n, rows = { kick: .85, snare: .55, clap: .5, tom: .65, hat: .2, ohat: .1 }; for (let k = 0; k < n; k++) events(cl, k, Math.round(cl.start * STEPS) + k).forEach(ev => { if (ev.d) c2.fillRect(k * sw, rows[ev.d] * (hh - 3), Math.max(1.5, sw - 1), 2.5); else c2.fillRect(k * sw, clamp(1 - (ev.m - (cl.role === 'bass' ? 34 : 52)) / 30, 0, 1) * (hh - 3), Math.max(1.5, ev.len * sw - 1), 2); }); } };
  function addPlayer(role) {
    const s = S(); let ch = null;
    if (role !== 'drums') { ch = s.channels.find(c => c.role === (role === 'bass' ? 'bass' : 'keys')); if (!ch) { if (s.channels.length >= 16) return ctx.toast('Sixteen channels is the most a song can hold. Delete one first.'); ch = role === 'bass' ? x.synthCh(x.uid(), 'Bass', 'bass', .7, 'bass') : x.synthCh(x.uid(), 'Keys', 'keys', .5, 'keys'); s.channels.push(ch); x.rerig(); } }
    else if (!s.channels.some(c => c.type === 'drum')) return ctx.toast('Add a drum channel in the Step Sequencer first, so the drummer has something to hit.');
    const len = s.chords && s.chords.length ? clamp(Math.max(...s.chords.map(k => k.bar + k.len)), 2, 16) : 4, cl = x.placeAt('player', role, len);
    Object.assign(cl, { role, style: 'pop', energy: .5, seed: 1 + Math.floor(Math.random() * 900), ...(ch ? { ch: ch.id } : {}) }); x.view = 'player'; x.save(); x.draw();
    ctx.toast(X.clip.player.name(cl).split(' ·')[0] + ' added at the playhead.' + (s.chords && s.chords.length ? ' It follows your chord track.' : ' Add chords in the Chords editor and it will follow them.'));
  }
  function playerView() {
    const cl = x.selClip; if (!cl || cl.type !== 'player') return [h('section', { class: 'sd-card' }, h('p', { class: 'hint' }, 'Select a session player region on the tracks. Add one with Session player in the toolbar.'))];
    const set = fn => { fn(); x.save(); x.draw(); }, ch = cl.role === 'drums' ? null : pitched(cl);
    return [h('section', { class: 'sd-card' }, h('div', { class: 'sd-line' }, h('b', null, X.clip.player.name(cl).split(' ·')[0]),
      h('label', null, 'Style', h('select', { 'aria-label': 'Playing style', onchange: e => set(() => { cl.style = e.target.value; }) }, Object.entries(STYLES).map(([k, l]) => h('option', { value: k, selected: k === (cl.style || 'pop') }, l)))),
      h('label', { class: 'sd-knob' }, h('span', null, 'Energy'), h('input', { type: 'range', min: 0, max: 100, step: 5, value: Math.round((cl.energy ?? .5) * 100), 'aria-label': 'Energy: how busy the playing is', oninput: e => { cl.energy = e.target.value / 100; }, onchange: () => set(() => {}) }), h('em', null, (cl.energy ?? .5) < .34 ? 'Calm' : (cl.energy ?? .5) > .67 ? 'Busy' : 'Steady')),
      cl.role === 'drums' ? x.tog('Fills', cl.fill !== false, () => set(() => { cl.fill = cl.fill === false; }), 'A drum fill at the end of every fourth bar') : h('label', null, 'Plays', h('select', { 'aria-label': 'Which instrument plays this part', onchange: e => set(() => { cl.ch = e.target.value; }) }, S().channels.filter(c => !x.isStep(c)).map(c => h('option', { value: c.id, selected: ch && c.id === ch.id }, c.name)))),
      x.btn('New variation', () => set(() => { cl.seed = 1 + Math.floor(Math.random() * 900); }), 'Shuffle the small details of the playing'),
      x.btn(x.playing ? 'Stop' : 'Hear it', () => { if (x.playing) return x.stop(); x.ph = Math.round(cl.start * STEPS); x.play(true); }, 'Play the song from the start of this region')),
      h('p', { class: 'hint' }, cl.role === 'drums' ? 'The drummer plays your drum channels. Change the kit in Smart Controls. Mute a drum in the Mixer to take it out.' : 'This player reads the chord track and plays ' + (ch ? ch.name : 'an instrument') + '. Change a chord and the part changes with it. With no chords it stays on ' + chName(tonic()) + '.'))];
  }
  X.views.player = { ed: true, label: 'Session player', draw: playerView }; X.tabs.push({ id: 'player', label: 'Session player', when: () => !!(x.selClip && x.selClip.type === 'player') });
  X.toolbar.push(() => x.btn('Session player', e => menu(e.currentTarget, [{ head: 'Add a player at the playhead' }, { label: 'Drummer', run: () => addPlayer('drums') }, { label: 'Bass player', run: () => addPlayer('bass') }, { label: 'Keys player', run: () => addPlayer('keys') }, '-', { label: 'Chord track…', run: () => { x.view = 'chords'; x.draw(); } }], 'Session players'), 'Session players: a drummer, a bass player and a keys player that play along to your chords'));

  /* ---------- G1: per-note expression ---------- */
  let exLane = 'vel';
  function exprView() {
    const ch = x.SEL(), p = x.P(); if (!ch || x.isStep(ch)) return [h('section', { class: 'sd-card' }, h('p', { class: 'hint' }, 'Expression is for instruments that play notes. Choose a melody or bass channel in the Piano Roll first.'))];
    const list = (p.notes[ch.id] || []).slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const L = { vel: ['Loudness', 5, 100, 5, n => Math.round((n[3] ?? .8) * 100), (n, v) => { n[3] = v / 100; }, v => v + '%', 'How hard each note is played'],
      bend: ['Pitch bend', -12, 12, 1, n => (n[4] && n[4].b) || 0, (n, v) => { ex(n).b = v; }, v => (v > 0 ? '+' : '') + v + ' st', 'The note slides this many semitones up or down while it sounds'],
      mod: ['Vibrato', 0, 100, 5, n => Math.round(((n[4] && n[4].m) || 0) * 100), (n, v) => { ex(n).m = v / 100; }, v => v + '%', 'A wobble in pitch that grows as the note is held'] }[exLane];
    const ex = n => (n[4] = n[4] || {}), clean = n => { if (n[4] && !n[4].b && !n[4].m) n.length = 4; };
    const bars = list.length ? h('div', { class: 'cx-expr' }, list.map(n => { const name = NOTE[n[1] % 12] + (Math.floor(n[1] / 12) - 1), val = h('em', null, L[6](L[4](n)));
      return h('label', { class: 'cx-ex' }, h('input', { type: 'range', class: 'sq-velbar', min: L[1], max: L[2], step: L[3], value: L[4](n), 'aria-label': L[0] + ' of ' + name + ' at step ' + (n[0] + 1), oninput: e => { L[5](n, +e.target.value); val.textContent = L[6](+e.target.value); }, onchange: () => { clean(n); x.save(); } }), val, h('b', null, name), h('small', null, 'step ' + (n[0] + 1))); }))
      : h('p', { class: 'hint' }, 'There are no notes on ' + ch.name + ' in pattern ' + p.name + ' yet. Add some in the Piano Roll.');
    return [h('section', { class: 'sd-card' }, h('div', { class: 'sd-line' }, h('label', null, 'Instrument', h('select', { 'aria-label': 'Instrument channel', onchange: e => { x.sel = e.target.value; x.draw(); } }, S().channels.filter(c => !x.isStep(c)).map(c => h('option', { value: c.id, selected: c.id === ch.id }, c.name)))),
      h('div', { class: 'sd-views', role: 'tablist', 'aria-label': 'Expression lane' }, [['vel', 'Loudness'], ['bend', 'Pitch bend'], ['mod', 'Vibrato']].map(([k, l]) => h('button', { type: 'button', role: 'tab', class: k === exLane ? 'on' : '', 'aria-selected': String(k === exLane), onclick: () => { exLane = k; x.draw(); } }, l))),
      x.btn('Reset this lane', () => { list.forEach(n => { if (exLane === 'vel') n[3] = .8; else if (n[4]) { delete n[4][exLane === 'bend' ? 'b' : 'm']; clean(n); } }); x.save(); x.draw(); }, 'Put every note back to normal in this lane'),
      x.btn('Hear pattern', () => x.playing ? x.stop() : x.play(false), 'Loop this pattern'), h('span', { class: 'hint' }, L[7] + '. One bar for each note, in the order they play.' + (ch.type === 'sample' && exLane !== 'vel' ? ' Sound-file instruments only use loudness.' : ''))), bars)];
  }
  X.views.expr = { ed: true, label: 'Expression', draw: exprView }; X.tabs.push({ id: 'expr', label: 'Expression' });

  /* ---------- G2: the modular synth rack. Sound makers feed filters and the amp; wobblers and sweeps move a knob of another module. ---------- */
  X.newMod = () => ({ id: x.uid(), name: 'Modular ' + (S().channels.filter(c => c.type === 'mod').length + 1), type: 'mod', vol: .6, pan: 0, fx: [], rack: PATCHES['Classic lead']() });
  X.modNote = (c, out, ch, m, t, len, v, ex) => {
    const rk = ch.rack || PATCHES['Classic lead'](), A = rk.amp || {}, g = c.createGain(), pk = v * .3, att = Math.max(.002, A.a || .01), end = t + Math.max(len, att + .02), rel = Math.max(.02, A.r || .1), stop = end + rel * 2 + .1, mods = rk.mods || [], nodes = {}, oscs = {}, idx = id => mods.findIndex(q => q.id === id);
    g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(pk, t + att); g.gain.setTargetAtTime(Math.max(.0001, pk * (A.s ?? .7)), t + att, Math.max(.01, A.d || .2) / 3); g.gain.setTargetAtTime(.0001, end, rel / 3); g.connect(out);
    mods.forEach(q => { if (q.t !== 'filter') return; const f = c.createBiquadFilter(); f.type = q.kind || 'lowpass'; f.frequency.value = clamp(q.cut || 1800, 40, 18000); f.Q.value = q.res || 1; nodes[q.id] = f; });
    const dest = (q, i) => { const to = nodes[q.to]; return to && (q.t !== 'filter' || idx(q.to) > i) ? to : g; };
    mods.forEach((q, i) => { if (q.t === 'filter') nodes[q.id].connect(dest(q, i));
      else if (q.t === 'osc') { const o = c.createOscillator(), lg = c.createGain(), f = x.hz(m + (q.oct || 0) * 12); o.type = q.wave || 'sawtooth'; o.frequency.setValueAtTime(f, t); o.detune.value = q.fine || 0; lg.gain.value = q.lvl ?? .6; o.connect(lg).connect(dest(q, i)); o.start(t); o.stop(stop); oscs[q.id] = o;
        if (ex && ex.b) o.frequency.linearRampToValueAtTime(x.hz(m + (q.oct || 0) * 12 + ex.b), t + Math.max(.03, len));
        if (ex && ex.m) { const vb = c.createOscillator(), vg = c.createGain(); vb.frequency.value = 5.5; vg.gain.setValueAtTime(0, t); vg.gain.linearRampToValueAtTime(f * .03 * ex.m, t + Math.min(.25, len / 2)); vb.connect(vg).connect(o.frequency); vb.start(t); vb.stop(stop); } }
      else if (q.t === 'noise') { const n = x.noise(c), lg = c.createGain(); n.loop = true; lg.gain.value = q.lvl ?? .3; n.connect(lg).connect(dest(q, i)); n.start(t); n.stop(stop); } });
    mods.forEach(q => { if (q.t !== 'lfo' && q.t !== 'env') return; const [who, what] = String(q.to || '').split('.'), tm = mods.find(k => k.id === who);
      const param = who === 'amp' ? g.gain : what === 'cut' && nodes[who] ? nodes[who].frequency : what === 'pitch' && oscs[who] ? oscs[who].detune : null; if (!param) return;
      const scale = who === 'amp' ? pk * .8 : what === 'cut' ? (q.t === 'lfo' ? (tm.cut || 1800) * .9 : 6000) : (q.t === 'lfo' ? 200 : 1200), mg = c.createGain();
      if (q.t === 'lfo') { const l = c.createOscillator(); l.type = q.wave || 'sine'; l.frequency.value = q.rate || 4; mg.gain.value = (q.depth ?? .4) * scale; l.connect(mg).connect(param); l.start(t); l.stop(stop); }
      else if (c.createConstantSource) { const cs = c.createConstantSource(), a = Math.max(.002, q.a || .01); mg.gain.setValueAtTime(0, t); mg.gain.linearRampToValueAtTime((q.amt ?? .6) * scale, t + a); mg.gain.setTargetAtTime(0, t + a, Math.max(.02, q.d || .3) / 3); cs.connect(mg).connect(param); cs.start(t); cs.stop(stop); } });
  };
  function rackView() {
    const ch = x.SEL(); if (!ch || ch.type !== 'mod') return [h('section', { class: 'sd-card' }, h('p', { class: 'hint' }, 'The Synth rack is for modular synth channels. Add one in the Step Sequencer: Add channel, then Modular synth.'))];
    const rk = ch.rack = ch.rack || PATCHES['Classic lead'](), mods = rk.mods, done = () => x.save(), re = () => { x.save(); x.draw(); };
    const play = () => { x.audio(); x.trig(x.R, ch, ch.rack.mods.some(q => q.t === 'osc' && q.oct < 0) ? 48 : 60, x.ac.currentTime + .01, .85, .45); };
    const K = (o, k, l, min, max, step, u, d) => x.knob({ l, min, max, d, step, u }, o[k] ?? d, v => { o[k] = v; }, done);
    const label = q => MODS[q.t][0].split(' (')[0] + ' ' + (mods.filter(k => k.t === q.t).indexOf(q) + 1);
    const pick = (lab, val, opts, fn) => h('label', { class: 'cx-pick' }, h('span', null, lab), h('select', { 'aria-label': lab, onchange: e => { fn(e.target.value); re(); } }, opts.map(([v, l]) => h('option', { value: v, selected: v === val }, l))));
    const outs = (q, i) => [['amp', 'The amp'], ...mods.filter((k, j) => k.t === 'filter' && k !== q && (q.t !== 'filter' || j > i)).map(k => [k.id, label(k)])];
    const targets = () => [['amp.gain', 'Loudness (tremolo)'], ...mods.filter(k => k.t === 'filter').map(k => [k.id + '.cut', label(k) + ' cutoff']), ...mods.filter(k => k.t === 'osc').map(k => [k.id + '.pitch', label(k) + ' pitch'])];
    const WAVES = [['sine', 'Smooth'], ['triangle', 'Soft'], ['square', 'Hollow'], ['sawtooth', 'Bright']];
    const card = (q, i) => h('div', { class: 'cx-mod cx-' + q.t }, h('header', null, h('b', null, label(q)), x.ib('close', 'Remove ' + label(q), () => { mods.splice(i, 1); mods.forEach(k => { if (String(k.to).split('.')[0] === q.id) k.to = k.t === 'lfo' || k.t === 'env' ? 'amp.gain' : 'amp'; }); re(); }, { cls: 'sm' })),
      q.t === 'osc' ? [pick('Wave', q.wave, WAVES, v => { q.wave = v; }), h('div', { class: 'lx-knobs' }, K(q, 'oct', 'Octave', -2, 2, 1, '', 0), K(q, 'fine', 'Fine tune', -50, 50, 1, ' ct', 0), K(q, 'lvl', 'Level', 0, 1, .05, '', .6)), pick('Goes to', q.to, outs(q, i), v => { q.to = v; })]
      : q.t === 'noise' ? [h('div', { class: 'lx-knobs' }, K(q, 'lvl', 'Level', 0, 1, .05, '', .3)), pick('Goes to', q.to, outs(q, i), v => { q.to = v; })]
      : q.t === 'filter' ? [pick('Kind', q.kind, [['lowpass', 'Low-pass: cuts highs'], ['highpass', 'High-pass: cuts lows'], ['bandpass', 'Band-pass: keeps the middle']], v => { q.kind = v; }), h('div', { class: 'lx-knobs' }, K(q, 'cut', 'Cutoff', 60, 12000, 20, ' Hz', 1800), K(q, 'res', 'Ring', .5, 14, .5, '', 1)), pick('Goes to', q.to, outs(q, i), v => { q.to = v; })]
      : q.t === 'lfo' ? [pick('Shape', q.wave, WAVES, v => { q.wave = v; }), h('div', { class: 'lx-knobs' }, K(q, 'rate', 'Rate', .1, 16, .1, ' Hz', 4), K(q, 'depth', 'Depth', 0, 1, .05, '', .4)), pick('Moves', q.to, targets(), v => { q.to = v; })]
      : [h('div', { class: 'lx-knobs' }, K(q, 'a', 'Rise', .002, 1, .002, ' s', .01), K(q, 'd', 'Fall', .02, 2, .02, ' s', .3), K(q, 'amt', 'Amount', 0, 1, .05, '', .6)), pick('Moves', q.to, targets(), v => { q.to = v; })]);
    const amp = h('div', { class: 'cx-mod cx-amp' }, h('header', null, h('b', null, 'Amp')), h('div', { class: 'lx-knobs' }, K(rk.amp, 'a', 'Attack', .002, 1, .002, ' s', .01), K(rk.amp, 'd', 'Decay', .05, 1.5, .05, ' s', .2), K(rk.amp, 's', 'Sustain', 0, 1, .05, '', .7), K(rk.amp, 'r', 'Release', .02, 1.5, .02, ' s', .15)), h('p', { class: 'hint' }, 'Everything ends here, then goes to the mixer.'));
    const top = h('div', { class: 'sd-line' }, h('b', null, ch.name),
      h('label', null, 'Patch', h('select', { 'aria-label': 'Load a starting patch', onchange: e => { const k = e.target.value; e.target.value = ''; if (!PATCHES[k]) return; ch.rack = PATCHES[k](); re(); play(); } }, h('option', { value: '' }, 'Load a patch…'), Object.keys(PATCHES).map(k => h('option', { value: k }, k)))),
      h('label', null, 'Add', h('select', { 'aria-label': 'Add a module', onchange: e => { const k = e.target.value; e.target.value = ''; if (!MODS[k]) return; if (mods.length >= 8) return ctx.toast('Eight modules is the most one synth can hold.'); const q = { id: x.uid(), ...MODS[k][1]() }; if (q.t === 'env') q.to = (targets()[1] || ['amp.gain'])[0]; mods.push(q); re(); } }, h('option', { value: '' }, 'A module…'), Object.entries(MODS).map(([k, v]) => h('option', { value: k }, v[0])))),
      x.btn('Hear it', play, 'Play one note through this synth'), h('span', { class: 'hint' }, 'Oscillators and noise make the sound. Send them through a filter, then shape them with wobblers and sweeps. Play it in the Piano Roll.'));
    return [h('section', { class: 'sd-card' }, top), h('section', { class: 'sd-card' }, h('div', { class: 'cx-rack' }, mods.map(card), amp))];
  }
  X.views.modrack = { ed: true, label: 'Synth rack', draw: rackView }; X.tabs.push({ id: 'modrack', label: 'Synth rack', when: () => { const c = x.SEL(); return !!c && c.type === 'mod'; } });

  X.chan.push(ch => x.isStep(ch) ? null : h('label', { class: 'lx-row2 chk', title: 'When on, this instrument moves with the chord track' }, h('span', null, 'Follow chords'), h('input', { type: 'checkbox', checked: ch.follow !== false, onchange: e => { ch.follow = e.target.checked; x.save(); } })));
  ctx.sound.chords = { chordAt, addChord, fillProg, events, addPlayer, map: X.map, voicing, progs: PROGS.map(p => p[0]), patches: Object.keys(PATCHES) };
  if (x.open) x.draw();
}
(function wait(n) { const ctx = window.nexus; if (ctx && ctx.sound && ctx.sound.x && ctx.soundExt && (ctx.booting === false || n > 150)) { try { start(ctx); } catch (e) { console.warn('chords.js', e); } return; } setTimeout(() => wait(n + 1), 100); })(0);
