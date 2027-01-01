// Nexus Studio — the Letter Choreographer: text animators for Video title clips (O-Craft 9).
// A title is split into letters, words or lines. Each piece starts from an "away" pose (moved, turned, shrunk, faded, blurred,
// tinted or scrambled) and lands in place, one after another, in an order the student picks. The same can play backwards at the
// end of the clip. Saved on a text clip as c.ta = { unit, order, mode, over, spread, ease, y, x, scale, rot, op, blur, tint,
// scramble, loop }. Drawing follows the same layout as plain titles (size, font, place, outline, highlight colour).
import { h } from './ui.js';
import { MORE_LETTERS } from './packs-media.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const EASES = {
  smooth: x => 1 - Math.pow(1 - x, 3),
  bounce: x => { const n = 7.5625, d = 2.75; if (x < 1 / d) return n * x * x; if (x < 2 / d) return n * (x -= 1.5 / d) * x + .75; if (x < 2.5 / d) return n * (x -= 2.25 / d) * x + .9375; return n * (x -= 2.625 / d) * x + .984375; },
  spring: x => x >= 1 ? 1 : 1 - Math.exp(-6 * x) * Math.cos(12 * x),
  snap: x => x < 1 ? 0 : 1,
  linear: x => x };
const rnd = (i, s) => { const v = Math.sin(i * 91.7 + s * 47.3) * 43758.5453; return v - Math.floor(v); };
const GLYPHS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#%&*+?!';
export const TA_PRESETS = [
  ['cascade', 'Cascade', { unit: 'letter', order: 'ltr', y: -.6, op: 0, ease: 'smooth', over: .9, spread: .6 }],
  ['bounce', 'Bounce in', { unit: 'letter', order: 'ltr', y: -1.4, ease: 'bounce', over: 1.1, spread: .55 }],
  ['scatter', 'Scatter together', { unit: 'letter', order: 'rand', x: 3, y: 2, rot: 180, op: 0, ease: 'smooth', over: 1.2, spread: .5, wild: true }],
  ['zoomword', 'Word punch', { unit: 'word', order: 'ltr', scale: 3, op: 0, ease: 'spring', over: .9, spread: .5 }],
  ['blurin', 'Focus in', { unit: 'letter', order: 'mid', blur: 1, op: 0, scale: 1.3, ease: 'smooth', over: 1, spread: .7 }],
  ['slot', 'Slot machine', { unit: 'letter', order: 'ltr', scramble: true, ease: 'snap', over: 1.2, spread: .7 }],
  ['neon', 'Neon flicker', { unit: 'letter', order: 'rand', op: 0, tint: '#40e0ff', ease: 'snap', over: .8, spread: .8, flicker: true }],
  ['lines', 'Line by line', { unit: 'line', order: 'ltr', x: -1, op: 0, ease: 'smooth', over: .9, spread: .5 }],
  ['swing', 'Swing down', { unit: 'letter', order: 'ltr', rot: -90, y: -.3, op: 0, ease: 'spring', over: 1, spread: .6 }]];
TA_PRESETS.push(...MORE_LETTERS);
const BASE = { unit: 'letter', order: 'ltr', mode: 'in', over: 1, spread: .6, ease: 'smooth', y: 0, x: 0, scale: 1, rot: 0, op: 1, blur: 0, tint: '', scramble: false, loop: false };

export function initTextAnim(ctx) {
  // the order each piece starts in, as a number from 0 (first) to 1 (last)
  const rank = (i, n, order) => { if (n <= 1) return 0; if (order === 'rtl') return (n - 1 - i) / (n - 1); if (order === 'mid') return Math.abs(i - (n - 1) / 2) / ((n - 1) / 2); if (order === 'edges') return 1 - Math.abs(i - (n - 1) / 2) / ((n - 1) / 2); if (order === 'rand') { const ids = [...Array(n).keys()].sort((a, b) => rnd(a, 3) - rnd(b, 3)); return ids.indexOf(i) / (n - 1); } return i / (n - 1); };
  // 0 = away, 1 = landed, for one piece at clip time tc
  function amount(a, r, tc, dur) { const over = clamp(+a.over || 1, .1, Math.max(.2, dur)), sp = clamp(+a.spread || 0, 0, .95), each = over * (1 - sp) || over, start = r * (over - each);
    const ein = EASES[a.ease] || EASES.smooth, lin = clamp((tc - start) / each, 0, 1); let k = ein(lin); if (lin <= 0) k = 0;
    if (a.mode === 'out' || a.mode === 'both') { const tOut = dur - over, lo = clamp((tc - tOut - start) / each, 0, 1); if (a.mode === 'out') return tc < tOut ? 1 : 1 - ein(lo); if (lo > 0) k = Math.min(k, 1 - ein(lo)); }
    if (a.loop && a.mode === 'in') { const cyc = over + .8, tt = tc % cyc; return clamp((tt - start) / each, 0, 1) > 0 ? ein(clamp((tt - start) / each, 0, 1)) : 0; }
    return k; }
  function draw(g, c, W, H, tc) { const a = { ...BASE, ...c.ta }, fs = (c.size || 64) * (W / 1280) * (W < H ? 1.5 : 1), fam = (ctx.vars && ctx.vars.fontCss(c.font || 'head')) || 'Geist, sans-serif';
    g.save(); g.font = `800 ${fs}px ${fam}`; g.textBaseline = 'middle'; g.textAlign = 'left'; if (c.bg) { g.fillStyle = c.bg; g.fillRect(0, 0, W, H); }
    const lines = []; String(c.text || '').split('\n').forEach(par => { let line = ''; par.split(' ').forEach(w => { const x = line ? line + ' ' + w : w; if (g.measureText(x).width > W * .86 && line) { lines.push(line); line = w; } else line = x; }); lines.push(line); });
    const lh = fs * 1.15, y0 = c.pos === 'top' ? H * .14 : c.pos === 'bottom' ? H * .86 - (lines.length - 1) * lh : H / 2 - (lines.length - 1) * lh / 2, sp = g.measureText(' ').width;
    // lay every letter out once, remembering which word and line it belongs to
    const L = []; let wi = 0; lines.forEach((ln, li) => { const lw = g.measureText(ln).width; let x = W / 2 - lw / 2; ln.split(' ').forEach((wd, k) => { if (k) { x += sp; } for (const ch of wd) { const cw = g.measureText(ch).width; L.push({ ch, x, w: cw, y: y0 + li * lh, li, wi }); x += cw; } wi++; }); });
    const key = a.unit === 'word' ? 'wi' : a.unit === 'line' ? 'li' : null, groups = key ? [...new Set(L.map(p => p[key]))] : L.map((p, i) => i), n = groups.length;
    const now = c.start + tc, wordsT = Array.isArray(c.words) ? c.words : null;
    L.forEach((p, i) => { const gi = key ? groups.indexOf(p[key]) : i, mem = key ? L.filter(q => q[key] === p[key]) : [p], cx = (mem[0].x + mem[mem.length - 1].x + mem[mem.length - 1].w) / 2, k = amount(a, rank(gi, n, a.order), tc, c.dur), u = 1 - k;
      if (k <= 0 && (+a.op || 0) <= 0 && !a.scramble) return; const wild = a.wild ? [(rnd(gi, 1) - .5) * 2, (rnd(gi, 2) - .5) * 2, rnd(gi, 4) - .5] : [1, 1, 1];
      g.save(); const ox = (+a.x || 0) * fs * u * wild[0], oy = (+a.y || 0) * fs * u * wild[1], sc = 1 + ((+a.scale || 1) - 1) * u, rot = (+a.rot || 0) * u * (a.wild ? wild[2] * 2 : 1) * Math.PI / 180;
      let alpha = (+a.op) + (1 - (+a.op)) * k; if (a.flicker && k > 0 && k < 1) alpha *= rnd(Math.floor(tc * 30), gi) > .45 ? 1 : .15; g.globalAlpha *= clamp(alpha, 0, 1);
      if (a.blur && u > .01) g.filter = 'blur(' + (a.blur * u * fs * .15).toFixed(1) + 'px)';
      g.translate(cx + ox, p.y + oy); g.rotate(rot); g.scale(sc, sc); g.translate(-cx, -p.y);
      let ch = p.ch; if (a.scramble && k < 1 && /\S/.test(ch)) ch = GLYPHS[Math.floor(rnd(Math.floor(tc * 18), i) * GLYPHS.length)];
      if (!c.bg) { g.lineWidth = fs * .16; g.strokeStyle = c.line || 'rgba(0,0,0,.55)'; g.lineJoin = 'round'; g.strokeText(ch, p.x, p.y); }
      let col = c.color || '#fff'; if (a.tint && u > .02) col = mix(a.tint, col, k); if (wordsT) { const wd = wordsT[p.wi]; if (wd && now >= wd.t && now < wd.t + wd.d) col = c.hi || '#40e0ff'; }
      g.fillStyle = col; g.fillText(ch, p.x, p.y); g.restore(); });
    g.restore(); }
  const hex = s => { const m = /^#?([0-9a-f]{6})$/i.exec(String(s || '')); return m ? [0, 2, 4].map(i => parseInt(m[1].slice(i, i + 2), 16)) : [255, 255, 255]; };
  const mix = (a, b, k) => { const A = hex(a), B = hex(b); return 'rgb(' + A.map((v, i) => Math.round(v + (B[i] - v) * k)).join(',') + ')'; };

  function panel(c) { const M = ctx.motion, V = ctx.video, a = c.ta ? { ...BASE, ...c.ta } : null, save = (light) => { M.commit(light); }, redraw = () => M.redraw();
    const set = (k, v) => { c.ta = { ...BASE, ...(c.ta || {}), [k]: v }; redraw(); };
    const sel = (label, k, opts) => h('label', { class: 'vd-row' }, h('span', null, label), h('select', { 'aria-label': label, onchange: e => { set(k, e.target.value); save(); } }, opts.map(([v, n]) => h('option', { value: v, selected: a && String(a[k]) === v }, n))));
    const rng = (label, k, min, max, step, hint) => { const el = h('input', { type: 'range', min, max, step, value: a ? a[k] : 0, 'aria-label': label, title: hint || label, oninput: e => set(k, +e.target.value), onchange: () => save(true) }); return h('label', { class: 'vd-row' }, h('span', null, label), el); };
    const chk = (label, k, hint) => h('label', { class: 'vd-row vd-chk', title: hint }, h('input', { type: 'checkbox', checked: !!(a && a[k]), onchange: e => { set(k, e.target.checked); save(); } }), h('span', null, label));
    const replay = () => { if (V && V.seek) V.seek(c.start); if (V && V.play) V.play(); };
    const presets = h('div', { class: 'ta-presets', role: 'group', 'aria-label': 'Letter moves' }, TA_PRESETS.map(([id, name, p]) => h('button', { type: 'button', class: 'ta-pre' + (c.ta && c.ta.preset === id ? ' on' : ''), 'aria-pressed': String(!!(c.ta && c.ta.preset === id)), onclick: () => { c.ta = { ...BASE, ...p, preset: id, mode: (c.ta && c.ta.mode) || 'in' }; delete c.anim; save(); replay(); } }, name)));
    if (!a) return [h('p', { class: 'hint' }, 'Make the words arrive letter by letter, word by word or line by line. Pick a move to start, then tune it.'), presets];
    return [h('p', { class: 'hint' }, 'Each piece starts "away" and lands in place. Change where away is with the sliders below.'), presets,
      sel('Pieces', 'unit', [['letter', 'Letters'], ['word', 'Words'], ['line', 'Lines']]),
      sel('Order', 'order', [['ltr', 'First to last'], ['rtl', 'Last to first'], ['mid', 'From the middle out'], ['edges', 'From the edges in'], ['rand', 'Shuffled']]),
      sel('When', 'mode', [['in', 'Arrive at the start'], ['out', 'Leave at the end'], ['both', 'Arrive and leave']]),
      sel('Feel', 'ease', [['smooth', 'Smooth'], ['bounce', 'Bouncy'], ['spring', 'Springy'], ['snap', 'Snap (no in-between)'], ['linear', 'Steady']]),
      rng('Takes', 'over', .2, 4, .1, 'Seconds from the first piece starting to the last piece landing'), rng('Overlap', 'spread', 0, .95, .05, 'Low: pieces move together. High: one after another'),
      h('h4', { class: 'ta-h' }, 'Away pose'),
      rng('Up / down', 'y', -3, 3, .1), rng('Across', 'x', -4, 4, .1), rng('Size', 'scale', 0, 4, .05), rng('Turn', 'rot', -360, 360, 5), rng('Opacity', 'op', 0, 1, .05), rng('Blur', 'blur', 0, 2, .05),
      h('label', { class: 'vd-row' }, h('span', null, 'Tint'), h('input', { type: 'color', 'aria-label': 'Tint while moving', value: /^#[0-9a-f]{6}$/i.test(a.tint || '') ? a.tint : '#40e0ff', onchange: e => { set('tint', e.target.value); save(); } }), a.tint ? h('button', { type: 'button', onclick: () => { set('tint', ''); save(); } }, 'No tint') : null),
      chk('Scramble letters while moving', 'scramble', 'Letters flick through random characters before they land'), chk('Scatter in different directions', 'wild', 'Every piece gets its own direction and spin'), chk('Repeat', 'loop', 'Plays again and again while the clip is on screen (arrive only)'),
      h('div', { class: 'btns' }, h('button', { type: 'button', onclick: replay }, '▶ Play it'), h('button', { type: 'button', onclick: () => { delete c.ta; save(); } }, 'Stop animating letters'))]; }
  ctx.textAnim = { draw, has: c => !!(c && c.kind === 'text' && c.ta && !c.gen), PRESETS: TA_PRESETS };
  (function hook() { const M = ctx.motion; if (!M || !M.addTab) return setTimeout(hook, 200); M.addTab({ id: 'letters', label: 'Letters', show: c => c && c.kind === 'text' && !c.gen, render: cc => panel(cc) }); })();
}
