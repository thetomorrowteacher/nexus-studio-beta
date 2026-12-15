// Nexus Studio — chiptune maker: 8-bit style game music and sound effects made with Web Audio (no samples, no mic).
//   A TUNE is 16 or 32 steps of three voices: a square-wave lead, a triangle bass and noise drums. It loops while a 2D
//   level plays (level music "chip:<id>") or when a script calls playTune("name") / stopTune().
//   A SOUND EFFECT is one sweep: wave, start pitch -> end pitch, length. sound("its name") plays it from blocks and JS.
// Saved in the project as plus.chip = { tunes: [...], sfx: [...] } (optional: old saves have neither).
import { h } from './ui.js';
import { askConfirm, touchTargets } from './commands.js';

const LEAD = ['C5', 'A4', 'G4', 'E4', 'D4', 'C4', 'A3', 'G3'], BASS = ['C3', 'A2', 'G2', 'F2', 'E2', 'D2', 'C2'], DRUMS = ['Hat', 'Snare', 'Kick'];
const SEMI = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
export const noteHz = n => { const m = /^([A-G])(#?)(\d)$/.exec(n); if (!m) return 440; return 440 * Math.pow(2, (SEMI[m[1]] + (m[2] ? 1 : 0) + (+m[3] - 4) * 12 - 9) / 12); };
const cl = (v, a, b) => Math.max(a, Math.min(b, v)), uid = () => Math.random().toString(36).slice(2, 8);
const SFX_PRESETS = [{ name: 'Jump', wave: 'square', f0: 260, f1: 620, dur: .16, vol: .5 }, { name: 'Coin', wave: 'square', f0: 990, f1: 1320, dur: .12, vol: .45, step: true }, { name: 'Hurt', wave: 'sawtooth', f0: 420, f1: 90, dur: .28, vol: .5 }, { name: 'Laser', wave: 'sawtooth', f0: 1400, f1: 180, dur: .2, vol: .4 }, { name: 'Power-up', wave: 'triangle', f0: 330, f1: 1320, dur: .45, vol: .5, step: true }, { name: 'Boom', wave: 'noise', f0: 900, f1: 60, dur: .5, vol: .6 }];
export const cleanTune = t => { const steps = t && +t.steps === 32 ? 32 : 16, row = (a, max) => Array.from({ length: steps }, (_, i) => { const v = Array.isArray(a) ? a[i] : -1; return Number.isInteger(v) && v >= 0 && v < max ? v : -1; });
  const d = t && t.drum && typeof t.drum === 'object' ? t.drum : {}; return { id: String((t && t.id) || uid()).slice(0, 12), name: String((t && t.name) || 'My tune').slice(0, 24), bpm: cl(Math.round(+(t && t.bpm) || 120), 60, 220), steps, duty: [.125, .25, .5].includes(t && t.duty) ? t.duty : .5, lead: row(t && t.lead, LEAD.length), bass: row(t && t.bass, BASS.length), drum: Object.fromEntries(DRUMS.map((_, i) => [i, Array.from({ length: steps }, (_, s) => (Array.isArray(d[i]) && d[i][s] ? 1 : 0))])) }; };
export const cleanSfx = s => ({ id: String((s && s.id) || uid()).slice(0, 12), name: String((s && s.name) || 'My sound').replace(/["\\]/g, '').slice(0, 20), wave: ['square', 'triangle', 'sawtooth', 'noise'].includes(s && s.wave) ? s.wave : 'square', f0: cl(+(s && s.f0) || 440, 40, 4000), f1: cl(+(s && s.f1) || 440, 40, 4000), dur: cl(+(s && s.dur) || .2, .03, 1.5), vol: cl(+(s && s.vol) || .5, .05, 1), step: !!(s && s.step) });
const DEMO = () => cleanTune({ name: 'Level one', bpm: 132, lead: [5, -1, 3, -1, 2, -1, 3, -1, 1, -1, 2, 3, 2, -1, 4, -1], bass: [0, -1, -1, 0, -1, -1, 2, -1, 1, -1, -1, 1, -1, -1, 2, -1], drum: { 0: [1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 1], 1: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0], 2: [1, 0, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, 0, 0, 1, 0] } });

export function initChiptune(ctx) {
  const { bus } = ctx;
  const store = () => { const d = ctx.plus.data; if (!d.chip || typeof d.chip !== 'object') d.chip = {}; const c = d.chip; c.tunes = Array.isArray(c.tunes) ? c.tunes.slice(0, 12) : []; c.sfx = Array.isArray(c.sfx) ? c.sfx.slice(0, 24) : []; return c; };
  const has = () => { const c = ctx.plus.data.chip; return !!(c && ((c.tunes && c.tunes.length) || (c.sfx && c.sfx.length))); };
  const tunes = () => (has() ? store().tunes : []), sfx = () => (has() ? store().sfx : []);
  const saved = () => bus.emit('changed');
  let ac = null, master = null, noiseBuf = null, waves = {};
  const audio = () => { if (!ac) { ac = new (window.AudioContext || window.webkitAudioContext)(); master = ac.createGain(); master.gain.value = .5; const comp = ac.createDynamicsCompressor(); master.connect(comp); comp.connect(ac.destination); } if (ac.state === 'suspended') ac.resume().catch(() => {}); return ac; };
  const noise = () => { if (!noiseBuf) { const a = audio(); noiseBuf = a.createBuffer(1, a.sampleRate, a.sampleRate); const d = noiseBuf.getChannelData(0); let v = 0; for (let i = 0; i < d.length; i++) { if (i % 6 === 0) v = Math.random() * 2 - 1; d[i] = v; } } return noiseBuf; };   // held samples: the crunchy 8-bit hiss
  const pulse = duty => { if (duty === .5) return null; if (!waves[duty]) { const n = 32, re = new Float32Array(n), im = new Float32Array(n); for (let k = 1; k < n; k++) im[k] = (2 / (k * Math.PI)) * Math.sin(k * Math.PI * duty); waves[duty] = audio().createPeriodicWave(re, im); } return waves[duty]; };
  function tone(type, f0, f1, t, dur, vol, o = {}) { const a = audio(), g = a.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .005); g.gain.setValueAtTime(vol, t + Math.max(.006, dur * .6)); g.gain.exponentialRampToValueAtTime(.0008, t + dur); g.connect(o.out || master); let src;
    if (type === 'noise') { src = a.createBufferSource(); src.buffer = noise(); src.loop = true; const fl = a.createBiquadFilter(); fl.type = 'bandpass'; fl.frequency.setValueAtTime(f0, t); fl.frequency.exponentialRampToValueAtTime(Math.max(40, f1), t + dur); src.connect(fl); fl.connect(g); }
    else { src = a.createOscillator(); const pw = type === 'square' && o.duty ? pulse(o.duty) : null; if (pw) src.setPeriodicWave(pw); else src.type = type; src.frequency.setValueAtTime(f0, t); if (o.step) src.frequency.setValueAtTime(f1, t + dur * .45); else if (f1 !== f0) src.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur); src.connect(g); }
    src.start(t); src.stop(t + dur + .03); return src; }
  const playSfxObj = s => { try { const a = audio(), x = cleanSfx(s); tone(x.wave, x.f0, x.f1, a.currentTime + .01, x.dur, x.vol * .7, { step: x.step }); return true; } catch (e) { return false; } };
  const findSfx = name => { const n = String(name || '').trim().toLowerCase(); return sfx().find(s => s.name.toLowerCase() === n || s.id === name) || null; };
  const playSfx = name => { const s = findSfx(name); return s ? playSfxObj(s) : false; };

  /* ---------- the looping player ---------- */
  let loop = null;
  function stop() { if (loop) { clearInterval(loop.timer); try { loop.out.gain.setTargetAtTime(0, audio().currentTime, .03); const o = loop.out; setTimeout(() => { try { o.disconnect(); } catch (e) { /* gone */ } }, 300); } catch (e) { /* no audio */ } const l = loop; loop = null; if (l.onStep) l.onStep(-1); } }
  function play(ref, opt = {}) { const t = cleanTune(typeof ref === 'object' ? ref : tunes().find(x => x.id === ref || x.name.toLowerCase() === String(ref || '').toLowerCase()) || tunes()[0]); if (!t || (typeof ref !== 'object' && !tunes().length)) return false; stop();
    let a; try { a = audio(); } catch (e) { return false; } const out = a.createGain(); out.gain.value = cl(opt.volume == null ? .8 : opt.volume, 0, 1); out.connect(master);
    const live = typeof ref === 'object' && opt.live ? ref : null, st = { out, step: 0, next: a.currentTime + .06, onStep: opt.onStep, id: t.id };
    const sched = () => { const cur = live ? cleanTune(live) : t, sd = 60 / cur.bpm / 4; while (st.next < a.currentTime + .15) { const i = st.step % cur.steps, at = st.next;
        if (cur.lead[i] >= 0) tone('square', noteHz(LEAD[cur.lead[i]]), noteHz(LEAD[cur.lead[i]]), at, sd * 1.7, .22, { out, duty: cur.duty });
        if (cur.bass[i] >= 0) tone('triangle', noteHz(BASS[cur.bass[i]]), noteHz(BASS[cur.bass[i]]), at, sd * 1.9, .42, { out });
        if (cur.drum[0][i]) tone('noise', 7000, 5000, at, .04, .14, { out }); if (cur.drum[1][i]) tone('noise', 1800, 700, at, .12, .3, { out }); if (cur.drum[2][i]) tone('triangle', 150, 45, at, .14, .6, { out });
        if (st.onStep) { const s = i; setTimeout(() => { if (loop === st) st.onStep(s); }, Math.max(0, (at - a.currentTime) * 1000)); }
        st.step++; st.next += sd; } };
    st.timer = setInterval(sched, 40); loop = st; sched(); return true; }
  // offline render to a WAV (for the Sound studio or a download)
  async function render(ref, loops = 2) { const t = cleanTune(typeof ref === 'object' ? ref : tunes().find(x => x.id === ref) || tunes()[0]), sd = 60 / t.bpm / 4, len = t.steps * sd * loops + .4, rate = 22050, off = new OfflineAudioContext(1, Math.ceil(len * rate), rate), save = { ac, master, noiseBuf, waves };
    ac = off; master = off.createGain(); master.gain.value = .5; master.connect(off.destination); noiseBuf = null; waves = {};
    try { for (let n = 0; n < t.steps * loops; n++) { const i = n % t.steps, at = n * sd + .02; if (t.lead[i] >= 0) tone('square', noteHz(LEAD[t.lead[i]]), noteHz(LEAD[t.lead[i]]), at, sd * 1.7, .22, { duty: t.duty }); if (t.bass[i] >= 0) tone('triangle', noteHz(BASS[t.bass[i]]), noteHz(BASS[t.bass[i]]), at, sd * 1.9, .42); if (t.drum[0][i]) tone('noise', 7000, 5000, at, .04, .14); if (t.drum[1][i]) tone('noise', 1800, 700, at, .12, .3); if (t.drum[2][i]) tone('triangle', 150, 45, at, .14, .6); }
      const buf = await off.startRendering(), d = buf.getChannelData(0), wav = new DataView(new ArrayBuffer(44 + d.length * 2)), W = (o, s) => { for (let i = 0; i < s.length; i++) wav.setUint8(o + i, s.charCodeAt(i)); };
      W(0, 'RIFF'); wav.setUint32(4, 36 + d.length * 2, true); W(8, 'WAVEfmt '); wav.setUint32(16, 16, true); wav.setUint16(20, 1, true); wav.setUint16(22, 1, true); wav.setUint32(24, rate, true); wav.setUint32(28, rate * 2, true); wav.setUint16(32, 2, true); wav.setUint16(34, 16, true); W(36, 'data'); wav.setUint32(40, d.length * 2, true);
      for (let i = 0; i < d.length; i++) wav.setInt16(44 + i * 2, cl(d[i], -1, 1) * 32767, true); return { blob: new Blob([wav], { type: 'audio/wav' }), name: (t.name.replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-') || 'tune') + '.wav', seconds: len };
    } finally { ac = save.ac; master = save.master; noiseBuf = save.noiseBuf; waves = save.waves; } }

  /* ---------- level music and scripts ---------- */
  bus.on('mode', m => { if (m !== 'play') { stop(); return; } const p = ctx.game2d && ctx.game2d.playInfo ? ctx.game2d.playInfo() : null; if (p && /^chip:/.test(p.music || '')) play(p.music.slice(5), { volume: .6 }); });
  bus.on('project-loaded', stop);

  /* ---------- the maker ---------- */
  if (!document.getElementById('nx-chip-style')) document.head.append(h('style', { id: 'nx-chip-style' }, `
:where(.ch){display:grid;gap:12px;min-width:0}
:where(.ch-row){display:flex;gap:8px;flex-wrap:wrap;align-items:center}
:where(.ch-row button,.ch-row select,.ch-row input){min-height:44px;min-width:0}
:where(.ch-tabs button[aria-pressed=true]){outline:2px solid var(--accent,#00d4ff);outline-offset:-2px}
:where(.ch-grid){overflow:auto;max-height:52vh;border:1px solid var(--line,#3334);border-radius:8px;padding:6px}
:where(.ch-line){display:grid;grid-auto-flow:column;grid-auto-columns:30px;gap:2px;align-items:center;margin-bottom:2px}
:where(.ch-line b){position:sticky;left:0;width:52px;grid-column:span 2;font-size:11px;font-weight:600;background:var(--s1,#101322);z-index:1;padding:0 4px;line-height:30px}
:where(.ch-cell){width:30px;height:30px;padding:0;border-radius:4px;border:1px solid var(--line,#3336);background:transparent;cursor:pointer}
:where(.ch-cell.beat){border-color:var(--line,#6668)}
:where(.ch-cell[aria-pressed=true]){background:var(--accent,#00d4ff);border-color:transparent}
:where(.ch-cell.bass[aria-pressed=true]){background:#7c5cff}:where(.ch-cell.drum[aria-pressed=true]){background:#ffb020}
:where(.ch-cell.now){box-shadow:0 0 0 2px #fff8 inset}
:where(.ch-gap){height:8px}
:where(.ch-sfx){display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px}
:where(.ch-sfx label){display:grid;gap:2px;font-size:12px}
`));
  let tab = 'tune', tid = null, sid = null;
  function open(which) {
    const c = store(); if (which) tab = which; if (!c.tunes.length && tab === 'tune') { c.tunes.push(DEMO()); saved(); }
    const body = h('div', { class: 'ch' }); let cells = [];
    const draw = () => { cells = []; const T = c.tunes.find(x => x.id === tid) || c.tunes[0]; if (T) tid = T.id; let S = c.sfx.find(x => x.id === sid) || c.sfx[0]; if (S) sid = S.id;
      const tabs = h('div', { class: 'ch-row ch-tabs', role: 'group', 'aria-label': 'What to make' }, h('button', { 'aria-pressed': String(tab === 'tune'), onclick: () => { tab = 'tune'; if (!c.tunes.length) { c.tunes.push(DEMO()); saved(); } draw(); } }, 'Music'), h('button', { 'aria-pressed': String(tab === 'sfx'), onclick: () => { stop(); tab = 'sfx'; draw(); } }, 'Sound effects'));
      if (tab === 'tune' && T) { Object.assign(T, cleanTune(T)); const playing = loop && loop.id === T.id;
        const cell = (kind, row, i, label, on, toggle) => { const b = h('button', { type: 'button', 'data-tiny': '1', class: 'ch-cell ' + kind + (i % 4 === 0 ? ' beat' : ''), 'aria-pressed': String(on), 'aria-label': label + ', step ' + (i + 1), onclick: () => { toggle(); saved(); b.setAttribute('aria-pressed', String(b.getAttribute('aria-pressed') !== 'true')); if (kind !== 'drum') [...b.parentNode.parentNode.querySelectorAll('.ch-cell.' + kind)].forEach(x => { if (x !== b && x.dataset.i === String(i)) x.setAttribute('aria-pressed', 'false'); }); } }); b.dataset.i = i; (cells[i] ||= []).push(b); return b; };
        const grid = h('div', { class: 'ch-grid', role: 'group', 'aria-label': 'Steps' },
          LEAD.map((n, r) => h('div', { class: 'ch-line' }, h('b', null, 'Lead ' + n), Array.from({ length: T.steps }, (_, i) => cell('lead', r, i, 'Lead ' + n, T.lead[i] === r, () => { const on = T.lead[i] === r; T.lead[i] = on ? -1 : r; if (!on && !loop) try { tone('square', noteHz(n), noteHz(n), audio().currentTime + .01, .15, .2, { duty: T.duty }); } catch (e) { /* silent */ } })))), h('div', { class: 'ch-gap' }),
          BASS.map((n, r) => h('div', { class: 'ch-line' }, h('b', null, 'Bass ' + n), Array.from({ length: T.steps }, (_, i) => cell('bass', r, i, 'Bass ' + n, T.bass[i] === r, () => { const on = T.bass[i] === r; T.bass[i] = on ? -1 : r; if (!on && !loop) try { tone('triangle', noteHz(n), noteHz(n), audio().currentTime + .01, .18, .4); } catch (e) { /* silent */ } })))), h('div', { class: 'ch-gap' }),
          DRUMS.map((n, r) => h('div', { class: 'ch-line' }, h('b', null, n), Array.from({ length: T.steps }, (_, i) => cell('drum', r, i, n, !!T.drum[r][i], () => { T.drum[r][i] = T.drum[r][i] ? 0 : 1; })))));
        const onStep = s => { body.querySelectorAll('.ch-cell.now').forEach(x => x.classList.remove('now')); if (s >= 0 && cells[s]) cells[s].forEach(x => x.classList.add('now')); };
        const lv = ctx.game2d && ctx.game2d.levels && ctx.game2d.levels.length ? ctx.game2d : null;
        body.replaceChildren(h('h3', null, 'Chiptune maker'), tabs,
          h('div', { class: 'ch-row' }, c.tunes.length > 1 ? h('select', { 'aria-label': 'Tune', onchange: e => { stop(); tid = e.target.value; draw(); } }, c.tunes.map(x => h('option', { value: x.id, selected: x.id === T.id }, x.name))) : null, h('input', { type: 'text', value: T.name, maxLength: 24, 'aria-label': 'Tune name', style: 'flex:1 1 120px', onchange: e => { T.name = e.target.value.trim().slice(0, 24) || 'My tune'; saved(); draw(); } }),
            h('button', { class: 'primary', onclick: () => { if (loop && loop.id === T.id) stop(); else play(T, { live: true, onStep }); draw(); } }, playing ? 'Stop' : 'Play'),
            h('label', { class: 'ch-row' }, 'Speed', h('input', { type: 'number', min: 60, max: 220, step: 4, value: T.bpm, style: 'width:5.5em', 'aria-label': 'Beats per minute', onchange: e => { T.bpm = cl(Math.round(+e.target.value || 120), 60, 220); saved(); } })),
            h('label', { class: 'ch-row' }, 'Length', h('select', { 'aria-label': 'Steps', onchange: e => { T.steps = +e.target.value; Object.assign(T, cleanTune(T)); saved(); draw(); } }, [16, 32].map(n => h('option', { value: n, selected: T.steps === n }, n + ' steps')))),
            h('label', { class: 'ch-row' }, 'Lead sound', h('select', { 'aria-label': 'Lead sound', onchange: e => { T.duty = +e.target.value; saved(); } }, [[.5, 'Full square'], [.25, 'Thin'], [.125, 'Buzzy']].map(([v, n]) => h('option', { value: v, selected: T.duty === v }, n))))),
          grid,
          h('div', { class: 'ch-row' }, c.tunes.length < 12 ? h('button', { onclick: () => { stop(); const n = cleanTune({ name: 'Tune ' + (c.tunes.length + 1) }); c.tunes.push(n); tid = n.id; saved(); draw(); } }, 'New tune') : null,
            lv ? h('button', { onclick: () => { const d = ctx.plus.data.game2d, i = lv.cur(); if (d && d.levels && d.levels[i]) { d.levels[i].music = 'chip:' + T.id; saved(); ctx.toast('“' + T.name + '” now plays in ' + (d.levels[i].name || 'this level') + '.'); } } }, 'Use in this 2D level') : null,
            h('button', { onclick: async () => { const r = await render(T, 4); await ctx.download(r.name, r.blob); } }, 'Save as a WAV file'),
            h('button', { onclick: async () => { if (await askConfirm(ctx, 'Delete the tune “' + T.name + '”?', { title: 'Delete tune', ok: 'Delete', danger: true })) { stop(); c.tunes.splice(c.tunes.indexOf(T), 1); tid = null; saved(); draw(); } } }, 'Delete')),
          h('p', { class: 'hint' }, 'In blocks or JavaScript: playTune("' + T.name + '") and stopTune().'), h('div', { class: 'btns' }, h('button', { onclick: () => { stop(); ctx.closeModal(); } }, 'Done')));
      } else { const num = (label, key, min, max, step) => h('label', null, label, h('input', { type: 'range', min, max, step, value: S[key], 'aria-label': label, oninput: e => { S[key] = +e.target.value; }, onchange: () => { Object.assign(S, cleanSfx(S)); saved(); playSfxObj(S); } }));
        body.replaceChildren(h('h3', null, 'Chiptune maker'), tabs, h('p', { class: 'hint' }, 'Start from a ready-made sound, then shape it.'),
          h('div', { class: 'ch-row' }, SFX_PRESETS.map(p => h('button', { onclick: () => { if (c.sfx.length >= 24) return ctx.toast('A game can have up to 24 sound effects.'); let nm = p.name, k = 2; while (c.sfx.some(x => x.name.toLowerCase() === nm.toLowerCase())) nm = p.name + ' ' + k++; const s = cleanSfx({ ...p, name: nm }); c.sfx.push(s); sid = s.id; saved(); playSfxObj(s); draw(); } }, p.name))),
          S ? h('div', { class: 'ch' }, h('div', { class: 'ch-row' }, c.sfx.length > 1 ? h('select', { 'aria-label': 'Sound effect', onchange: e => { sid = e.target.value; draw(); } }, c.sfx.map(x => h('option', { value: x.id, selected: x.id === S.id }, x.name))) : null, h('input', { type: 'text', value: S.name, maxLength: 20, 'aria-label': 'Sound name', style: 'flex:1 1 120px', onchange: e => { const nm = cleanSfx({ name: e.target.value.trim() }).name; if (nm && !c.sfx.some(x => x !== S && x.name.toLowerCase() === nm.toLowerCase())) S.name = nm; saved(); draw(); } }), h('button', { class: 'primary', onclick: () => playSfxObj(S) }, 'Play'),
              h('button', { onclick: () => { c.sfx.splice(c.sfx.indexOf(S), 1); sid = null; saved(); draw(); } }, 'Delete')),
            h('div', { class: 'ch-sfx' }, h('label', null, 'Sound', h('select', { 'aria-label': 'Wave', style: 'min-height:44px', onchange: e => { S.wave = e.target.value; saved(); playSfxObj(S); } }, [['square', 'Square (beep)'], ['triangle', 'Triangle (soft)'], ['sawtooth', 'Saw (buzz)'], ['noise', 'Noise (crash)']].map(([v, n]) => h('option', { value: v, selected: S.wave === v }, n)))),
              num('Starts at (pitch)', 'f0', 40, 2000, 10), num('Ends at (pitch)', 'f1', 40, 2000, 10), num('Length', 'dur', .03, 1.5, .01), num('Loudness', 'vol', .05, 1, .05),
              h('label', { class: 'ch-row' }, h('input', { type: 'checkbox', checked: S.step, onchange: e => { S.step = e.target.checked; saved(); playSfxObj(S); } }), 'Jump to the end pitch (two notes)')),
            h('p', { class: 'hint' }, 'In blocks or JavaScript: sound("' + S.name + '").')) : h('p', { class: 'hint nx-empty' }, 'No sound effects yet. Pick one above to start.'),
          h('div', { class: 'btns' }, h('button', { onclick: ctx.closeModal }, 'Done'))); } };
    draw(); touchTargets(body); ctx.modal(body, { label: 'Chiptune maker' });
  }
  ctx.chip = { open, tunes: () => tunes().map(t => ({ id: t.id, name: t.name, bpm: t.bpm, steps: t.steps })), sfx: () => sfx().map(s => ({ id: s.id, name: s.name })), sfxNames: () => sfx().map(s => s.name), addTune: t => { const c = store(); if (c.tunes.length >= 12) return null; const x = cleanTune(t); c.tunes.push(x); saved(); return x; }, addSfx: s => { const c = store(); if (c.sfx.length >= 24) return null; const x = cleanSfx(s); c.sfx.push(x); saved(); return x; },
    play, stop, playSfx, render, get playing() { return loop ? loop.id : null; }, presets: () => SFX_PRESETS.map(p => p.name), notes: { lead: LEAD, bass: BASS, drums: DRUMS } };
  if (ctx.addCommand) ctx.addCommand({ id: 'chip:open', label: 'Chiptune maker: game music and sound effects', run: () => open() });
  if (ctx.plus && ctx.plus.addStudioButton) ctx.plus.addStudioButton({ id: 'chip', label: 'Chiptune', title: 'Make 8-bit game music and sound effects', show: here => here === 'world' || here === 'sound', onclick: () => open() });
  if (ctx.summaryParts) ctx.summaryParts.chip = () => (has() ? 'CHIPTUNE: tunes ' + (tunes().map(t => t.name).join(', ') || 'none') + '; sound effects ' + (sfx().map(s => s.name).join(', ') || 'none') + '.' : '');
}
