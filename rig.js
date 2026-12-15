// Nexus Studio — 2D rigging for Video (O14 Motion C). Three generated clips, all drawn by motion.js's generator hook:
//   puppet  a jointed character whose hands and feet are IK targets: move a hand and the elbow works itself out. Ready-made
//           actions (wave, walk, jump, cheer, dance) plus squash and stretch.
//   mouth   a lip-synced mouth on its own, to sit on a character the student drew. The mouth shapes come from the timed words
//           of a clip's transcript, from a typed line, or from the loudness of the timeline's sound. No microphone, no face detection.
//   warp    a picture with mesh-warp pins: pins hold, sway or react to sound, and the picture bends between them.
// The maths (ik, visemes, warp) is exported and has no DOM in it.
import { h } from './ui.js';

const cl = (v, a, b) => Math.max(a, Math.min(b, v));
// two-bone IK: where is the elbow, given shoulder, hand target and the two bone lengths? bend is +1 or -1
export function ik(ax, ay, tx, ty, l1, l2, bend = 1) { let dx = tx - ax, dy = ty - ay, d = Math.hypot(dx, dy); const max = l1 + l2 - 1e-3, min = Math.abs(l1 - l2) + 1e-3; if (d < 1e-6) { dx = 0; dy = 1; d = 1e-6; } const dd = cl(d, min, max), ux = dx / d, uy = dy / d, a = (l1 * l1 - l2 * l2 + dd * dd) / (2 * dd), hgt = Math.sqrt(Math.max(0, l1 * l1 - a * a));
  return { jx: ax + ux * a - uy * hgt * bend, jy: ay + uy * a + ux * hgt * bend, ex: ax + ux * dd, ey: ay + uy * dd, reach: d <= max }; }
/* ---------- lip-sync ---------- */
export const VISEMES = ['rest', 'A', 'E', 'O', 'U', 'M', 'F', 'L'];
// the mouth shapes of one word, in order
export function wordVisemes(word) { const w = String(word || '').toLowerCase().replace(/[^a-z']/g, ''), out = []; const push = v => { if (out[out.length - 1] !== v) out.push(v); };
  for (let i = 0; i < w.length; i++) { const ch = w[i], two = w.slice(i, i + 2); if (two === 'th' || two === 'sh' || two === 'ch') { push('L'); i++; } else if (two === 'oo' || two === 'ou' || two === 'ow') { push('U'); i++; } else if (two === 'ee' || two === 'ea') { push('E'); i++; } else if ('a'.includes(ch)) push('A'); else if ('eiy'.includes(ch)) push('E'); else if (ch === 'o') push('O'); else if ('uwq'.includes(ch)) push('U'); else if ('mbp'.includes(ch)) push('M'); else if ('fv'.includes(ch)) push('F'); else if ('ltdn'.includes(ch)) push('L'); else if ('sczjxkgrh'.includes(ch) && !out.length) push('E'); }
  return out.length ? out : ['E']; }
// a typed line spread over a length of time -> [{ w, t, d }], the same shape as a clip's transcript
export function lineWords(line, dur) { const ws = String(line || '').replace(/\s+/g, ' ').trim().split(' ').filter(Boolean).slice(0, 400); if (!ws.length) return []; const chars = ws.reduce((n, w) => n + w.length + 1, 0), speak = Math.min(dur, Math.max(ws.length * .22, chars * .065)); let at = 0; return ws.map(w => { const d = speak * (w.length + 1) / chars, o = { w, t: +at.toFixed(3), d: +(d * .9).toFixed(3) }; at += d; return o; }); }
// which mouth shape at a time (seconds, same clock as the words)
export function visemeAt(words, time) { if (!Array.isArray(words)) return 'rest'; for (const w of words) { if (time < w.t) break; if (time < w.t + w.d) { const v = wordVisemes(w.w); return v[Math.min(v.length - 1, Math.floor((time - w.t) / w.d * v.length))]; } } return 'rest'; }
export const levelViseme = lv => lv < .06 ? 'rest' : lv < .16 ? 'M' : lv < .3 ? 'E' : lv < .55 ? 'A' : 'O';
// how open and how wide each shape is, for the drawn mouths
const SHAPE = { rest: [.06, .8], A: [.75, .85], E: [.32, 1.05], O: [.7, .5], U: [.34, .36], M: [0, .82], F: [.16, .8], L: [.42, .8] };
export function drawMouth(g, vis, x, y, w, style = 'cartoon', ink = '#2a2024', set = null, img = null) {
  if (set && img) { const k = ({ rest: 'rest', M: 'rest', F: 'rest', U: 'O', O: 'O', A: 'A', L: 'E', E: 'E' })[vis] || 'rest', im = img(set[k] || set.rest); if (im) { const q = w / (im.naturalWidth || im.width); g.drawImage(im, x - w / 2, y - (im.naturalHeight || im.height) * q / 2, w, (im.naturalHeight || im.height) * q); return; } }
  const [open, wide] = SHAPE[vis] || SHAPE.rest, mw = w * wide, mh = Math.max(w * .06, w * .62 * open); g.save(); g.lineJoin = g.lineCap = 'round';
  if (style === 'robot') { const n = 7; g.fillStyle = ink; for (let i = 0; i < n; i++) { const bh = w * .08 + mh * (.4 + .6 * Math.abs(Math.sin(i * 1.7 + open * 9))) * (open > .05 ? 1 : 0); g.fillRect(x - w / 2 + i * w / n + w * .02, y - bh / 2, w / n - w * .04, bh); } g.restore(); return; }
  if (style === 'simple' || open <= .07) { g.strokeStyle = ink; g.lineWidth = Math.max(2, w * .07); g.beginPath(); if (open <= .07) { g.moveTo(x - mw / 2, y); g.quadraticCurveTo(x, y + w * (vis === 'M' ? 0 : .1), x + mw / 2, y); } else g.ellipse(x, y, mw / 2, mh / 2, 0, 0, 6.283); g.stroke(); g.restore(); return; }
  g.beginPath(); g.ellipse(x, y, mw / 2, mh / 2, 0, 0, 6.283); g.fillStyle = '#5a1f2b'; g.fill(); g.save(); g.clip();
  if (vis !== 'O' && vis !== 'U') { g.fillStyle = '#ffffff'; g.fillRect(x - mw / 2, y - mh / 2, mw, mh * (vis === 'F' ? .6 : .26)); }
  if (vis === 'A' || vis === 'L' || vis === 'O') { g.fillStyle = '#e5627a'; g.beginPath(); g.ellipse(x, y + mh * (vis === 'L' ? .12 : .42), mw * .32, mh * .3, 0, 0, 6.283); g.fill(); }
  g.restore(); g.strokeStyle = ink; g.lineWidth = Math.max(2, w * .05); g.beginPath(); g.ellipse(x, y, mw / 2, mh / 2, 0, 0, 6.283); g.stroke(); g.restore();
}
/* ---------- mesh warp ---------- */
// move a point by the pins near it: each pin pulls the picture near it, less with distance; where pins overlap they share, so a pin that does not move holds its spot
export function warpPoint(x, y, pins) { let sx = 0, sy = 0, sw = 0; for (const p of pins) { const d2 = (x - p.x) * (x - p.x) + (y - p.y) * (y - p.y), w = Math.exp(-d2 / .06); sx += p.ox * w; sy += p.oy * w; sw += w; } const n = Math.max(1, sw); return [x + sx / n, y + sy / n]; }
function tri(g, im, s, d) { const [x0, y0, x1, y1, x2, y2] = s, [u0, v0, u1, v1, u2, v2] = d, den = x0 * (y1 - y2) - x1 * (y0 - y2) + x2 * (y0 - y1); if (Math.abs(den) < 1e-9) return;
  const a = (u0 * (y1 - y2) - u1 * (y0 - y2) + u2 * (y0 - y1)) / den, b = (v0 * (y1 - y2) - v1 * (y0 - y2) + v2 * (y0 - y1)) / den, c = (x0 * (u1 - u2) - x1 * (u0 - u2) + x2 * (u0 - u1)) / den, dd = (x0 * (v1 - v2) - x1 * (v0 - v2) + x2 * (v0 - v1)) / den, e = u0 - a * x0 - c * y0, f = v0 - b * x0 - dd * y0;
  const mx = (u0 + u1 + u2) / 3, my = (v0 + v1 + v2) / 3, gr = 1.03, q = (u, v) => [mx + (u - mx) * gr, my + (v - my) * gr];   /* each triangle is drawn a touch large so no seams show */
  g.save(); g.beginPath(); g.moveTo(...q(u0, v0)); g.lineTo(...q(u1, v1)); g.lineTo(...q(u2, v2)); g.closePath(); g.clip(); g.transform(a, b, c, dd, e, f); g.drawImage(im, 0, 0); g.restore(); }
export function drawWarp(g, im, pins, bx, by, bw, bh, N = 12) { const iw = im.naturalWidth || im.width, ih = im.naturalHeight || im.height, P = [];
  for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) { const u = i / N, v = j / N, [wx, wy] = pins.length ? warpPoint(u, v, pins) : [u, v]; P.push(bx + wx * bw, by + wy * bh); }
  const at = (i, j) => { const k = (j * (N + 1) + i) * 2; return [P[k], P[k + 1]]; };
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const sx0 = i / N * iw, sy0 = j / N * ih, sx1 = (i + 1) / N * iw, sy1 = (j + 1) / N * ih, a = at(i, j), b = at(i + 1, j), c = at(i, j + 1), d = at(i + 1, j + 1); tri(g, im, [sx0, sy0, sx1, sy0, sx0, sy1], [...a, ...b, ...c]); tri(g, im, [sx1, sy0, sx1, sy1, sx0, sy1], [...b, ...d, ...c]); } }

export const ACTIONS = [['idle', 'Stand and breathe'], ['wave', 'Wave'], ['walk', 'Walk on the spot'], ['jump', 'Jump'], ['cheer', 'Cheer'], ['point', 'Point'], ['dance', 'Dance to the beat'], ['talk', 'Talk with hands']];
// where the body, hands and feet want to be for an action. Lengths are in "body units" (1 = the puppet's height); +y is down, the hip is the origin
export function pose(action, tc, o = {}) { const lv = o.level || 0, beat = o.beat || 0, P = { by: 0, lean: 0, sq: 1, head: 0, lh: [-.2, -.02], rh: [.2, -.02], lf: [-.09, .46], rf: [.09, .46] }, s = Math.sin, br = s(tc * 2) * .006;
  P.by = br; P.lh[1] += br; P.rh[1] += br;
  if (action === 'wave') { P.rh = [.24 + s(tc * 9) * .06, -.5 + Math.cos(tc * 9) * .02]; P.head = s(tc * 2) * .06; }
  else if (action === 'walk') { const a = tc * 6; P.lf = [-.05 + s(a) * .12, .46 - Math.max(0, Math.cos(a)) * .07]; P.rf = [.05 - s(a) * .12, .46 - Math.max(0, -Math.cos(a)) * .07]; P.lh = [-.16 - s(a) * .1, 0]; P.rh = [.16 + s(a) * .1, 0]; P.by = -Math.abs(s(a)) * .015; P.lean = .03; }
  else if (action === 'jump') { const per = 1.1, u = (tc % per) / per; if (u < .18) { const k = u / .18; P.sq = 1 - .22 * s(k * Math.PI); P.by = .05 * s(k * Math.PI); } else if (u < .82) { const k = (u - .18) / .64, hgt = 4 * k * (1 - k); P.by = -.32 * hgt; P.sq = 1 + .16 * Math.abs(1 - 2 * k) * (hgt > .05 ? 1 : 0); P.lf = [-.08, .46 - .06 * hgt]; P.rf = [.08, .46 - .06 * hgt]; P.lh = [-.26, -.3 * hgt]; P.rh = [.26, -.3 * hgt]; } else { const k = (u - .82) / .18; P.sq = 1 - .2 * s(k * Math.PI); P.by = .04 * s(k * Math.PI); } }
  else if (action === 'cheer') { const b = Math.abs(s(tc * 7)); P.lh = [-.2, -.52 - b * .05]; P.rh = [.2, -.52 - b * .05]; P.by = -b * .03; P.sq = 1 + b * .04; }
  else if (action === 'point') { P.lh = [-.42, -.24 + s(tc * 3) * .01]; P.head = -.08; }
  else if (action === 'dance') { const k = s(beat * 6.283), k2 = s(beat * 6.283 + 1.57); P.by = -Math.abs(k) * .04; P.sq = 1 + k2 * .06; P.lh = [-.26 - k * .08, -.2 - k2 * .18]; P.rh = [.26 - k * .08, -.2 + k2 * .18]; P.lean = k * .08; P.lf = [-.1 + k * .03, .46]; P.rf = [.1 + k * .03, .46]; P.head = k * .1; }
  else if (action === 'talk') { P.rh = [.24 + s(tc * 3.1) * .04, -.16 - lv * .22]; P.lh = [-.22, -.06 - lv * .1 + s(tc * 2.3) * .02]; P.head = s(tc * 1.7) * .04 + lv * .05; }
  ['lh', 'rh', 'lf', 'rf'].forEach(k => { const a = o[k]; if (a) { P[k][0] += +a[0] || 0; P[k][1] += +a[1] || 0; } }); return P; }
export function drawPuppet(g, G, cx, cy, size, tc, o = {}) {
  const P = pose(G.action || 'idle', tc, { level: o.level, beat: o.beat, lh: G.lh, rh: G.rh, lf: G.lf, rf: G.rf }), U = size, skin = G.skin || '#f2c9a0', top = G.top || '#2b8cff', legs = G.legs || '#2a2f4a', ink = G.ink || '#1c1c26', sq = 1 + (P.sq - 1) * (G.squash == null ? 1 : G.squash);
  const footY = .46, lw = Math.max(3, U * .075); g.save(); g.translate(cx, cy + footY * U); g.scale(1 / Math.sqrt(sq), sq); g.translate(0, -footY * U); g.lineCap = g.lineJoin = 'round';   /* squash and stretch about the feet, keeping the same area */
  const hip = [0, P.by * U], neck = [P.lean * U, (P.by - .3) * U], sh = .085 * U, hw = .055 * U, limb = (ax, ay, t, l1, l2, bend, col) => { const r = ik(ax, ay, t[0] * U, t[1] * U, l1 * U, l2 * U, bend); g.strokeStyle = col; g.lineWidth = lw; g.beginPath(); g.moveTo(ax, ay); g.lineTo(r.jx, r.jy); g.lineTo(r.ex, r.ey); g.stroke(); return r; };
  const L = limb(hip[0] - hw, hip[1], P.lf, .24, .24, 1, legs), Rr = limb(hip[0] + hw, hip[1], P.rf, .24, .24, -1, legs); g.fillStyle = ink; [L, Rr].forEach((r, i) => { g.beginPath(); g.ellipse(r.ex + (i ? 1 : -1) * U * .025, r.ey, U * .05, U * .024, 0, 0, 6.283); g.fill(); });
  g.strokeStyle = top; g.lineWidth = U * .17; g.beginPath(); g.moveTo(hip[0], hip[1] - U * .03); g.lineTo(neck[0], neck[1] + U * .06); g.stroke();
  const la = limb(neck[0] - sh, neck[1] + U * .05, P.lh, .2, .2, -1, top), ra = limb(neck[0] + sh, neck[1] + U * .05, P.rh, .2, .2, 1, top); g.fillStyle = skin; [la, ra].forEach(r => { g.beginPath(); g.arc(r.ex, r.ey, U * .035, 0, 6.283); g.fill(); });
  const hr = U * .105, hx = neck[0] + P.head * U * .5, hy = neck[1] - hr * .95; g.save(); g.translate(hx, hy); g.rotate(P.head + P.lean); g.fillStyle = skin; g.beginPath(); g.arc(0, 0, hr, 0, 6.283); g.fill(); g.fillStyle = G.hair || '#3a2a20'; g.beginPath(); g.arc(0, -hr * .15, hr * 1.02, Math.PI * 1.08, Math.PI * 1.92); g.closePath(); g.fill();
  const blink = (tc % 3.4) > 3.28; g.fillStyle = ink; [-1, 1].forEach(k => { g.beginPath(); g.ellipse(k * hr * .36, -hr * .05, hr * .09, blink ? hr * .015 : hr * .12, 0, 0, 6.283); g.fill(); });
  drawMouth(g, o.vis || 'rest', 0, hr * .46, hr * .7, G.mouth || 'cartoon', ink, G.set, o.img); g.restore(); g.restore();
}

export function initRig(ctx) {
  const M = () => ctx.motion, V = () => ctx.video, clips = () => (ctx.project.video && Array.isArray(ctx.project.video.clips) ? ctx.project.video.clips : []);
  const beatOf = t => ((t * ((ctx.vars && +ctx.vars.get('bpm')) || 120) / 60) % 1);
  const wordCache = new Map();
  // the mouth shape for a generated clip at a time on the timeline
  function vis(c, tc, t, level) { const G = c.gen, src = G.sync || 'text';
    if (src === 'audio') return levelViseme(level(t));
    if (src === 'clip') { const s = clips().find(x => x.id === G.from); return s && s.tr ? visemeAt(s.tr.words, t - s.start) : 'rest'; }
    const key = c.id + '|' + c.dur + '|' + (G.line || ''); let w = wordCache.get(key); if (!w) { w = lineWords(G.line || '', c.dur); if (wordCache.size > 60) wordCache.clear(); wordCache.set(key, w); } return visemeAt(w, tc); }
  const syncRows = c => { const G = c.gen, m = M(), withTr = clips().filter(x => x.tr && x.tr.words && x.tr.words.length), done = () => m.commit(true);
    return [m.pick('Lips follow', [['text', 'Words I type'], ['clip', 'A clip’s transcript'], ['audio', 'The loudness of the sound']], G.sync || 'text', x => { G.sync = x; m.commit(); }),
      (G.sync || 'text') === 'text' ? h('textarea', { rows: 2, 'aria-label': 'Words to say', placeholder: 'Type what is said. The words are spread over this clip.', style: 'width:100%;box-sizing:border-box;font:inherit', value: G.line || '', oninput: e => { G.line = e.target.value.slice(0, 600); m.redraw(); }, onchange: done }) : null,
      G.sync === 'clip' ? (withTr.length ? m.pick('Clip', withTr.map(x => [x.id, String(x.name || (V().mediaOf(x) || {}).name || 'Clip').slice(0, 30)]), G.from || '', x => { G.from = x; m.commit(); }) : h('p', { class: 'hint' }, 'No clip has a transcript yet. Select a voice clip, then use Paste transcript in its Clip tab.')) : null,
      G.sync === 'clip' && withTr.length && !G.from ? (G.from = withTr[0].id, null) : null,
      m.pick('Mouth set', [['cartoon', 'Cartoon'], ['simple', 'Simple line'], ['robot', 'Robot lights'], ['own', 'My own drawings']], G.set ? 'own' : (G.mouth || 'cartoon'), x => { if (x === 'own') G.set = G.set || {}; else { delete G.set; G.mouth = x; } m.commit(); }),
      G.set ? h('div', { class: 'mo-grid' }, [['rest', 'Closed'], ['E', 'A little open'], ['A', 'Wide open'], ['O', 'Round']].map(([k, l]) => h('button', { type: 'button', class: G.set[k] ? 'on' : '', title: 'Choose your drawing of this mouth from the library', onclick: () => m.pickPicture(url => { G.set[k] = url; m.commit(true); m.redraw(); }, 200) }, l + (G.set[k] ? ' (chosen)' : '')))) : null]; };
  const colour = (label, G, k, def) => h('label', { class: 'mo-row' }, h('span', null, label), h('input', { type: 'color', value: G[k] || def, 'aria-label': label, style: 'grid-column:2 / 4;width:64px;min-height:36px', onchange: e => { G[k] = e.target.value; M().commit(true); M().redraw(); } }));
  (function wait() { const m = ctx.motion; if (!m) return setTimeout(wait, 100);
    m.register('puppet', { name: 'Puppet', dur: 5, make: () => ({ action: 'wave', sync: 'text', line: '' }),
      draw(g, c, W, H, tc, t, k) { drawPuppet(g, c.gen, W / 2, H * .5, Math.min(W, H) * .78, tc, { level: k.level(t), beat: beatOf(t), vis: vis(c, tc, t, k.level), img: m.imgOf }); },
      props(c) { const G = c.gen, off = (key, label) => { G[key] = Array.isArray(G[key]) ? G[key] : [0, 0]; return [m.row(label + ' across', -.4, .4, .01, G[key][0], x => { G[key][0] = x; m.redraw(); }, () => m.commit(true)), m.row(label + ' up/down', -.5, .4, .01, G[key][1], x => { G[key][1] = x; m.redraw(); }, () => m.commit(true))]; };
        return [h('p', { class: 'hint' }, 'A jointed character. Its hands and feet are targets: move one and the elbow or knee bends to reach it. Use the Motion tab to place and size the whole puppet.'),
          m.pick('Action', ACTIONS, G.action || 'idle', x => { G.action = x; m.commit(); V().seek(c.start); V().play(); }), m.row('Squash and stretch', 0, 2.5, .05, G.squash == null ? 1 : G.squash, x => { G.squash = x; m.redraw(); }, () => m.commit(true)),
          h('h4', { class: 'mo-sec' }, 'Reach (IK)'), ...off('rh', 'Right hand'), ...off('lh', 'Left hand'), ...off('rf', 'Right foot'), ...off('lf', 'Left foot'),
          h('h4', { class: 'mo-sec' }, 'Lip-sync'), ...syncRows(c), h('h4', { class: 'mo-sec' }, 'Colours'), colour('Body', G, 'skin', '#f2c9a0'), colour('Hair', G, 'hair', '#3a2a20'), colour('Top', G, 'top', '#2b8cff'), colour('Legs', G, 'legs', '#2a2f4a')]; } });
    m.register('mouth', { name: 'Lip-sync mouth', dur: 4, make: () => ({ sync: 'text', line: 'Hello there', mouth: 'cartoon' }),
      draw(g, c, W, H, tc, t, k) { drawMouth(g, vis(c, tc, t, k.level), W / 2, H / 2, Math.min(W, H) * .22, c.gen.mouth || 'cartoon', c.gen.ink || '#2a2024', c.gen.set, m.imgOf); },
      props(c) { return [h('p', { class: 'hint' }, 'A talking mouth to put on a character you drew. Place and size it with the Motion tab, or drag it on the Program monitor.'), ...syncRows(c), colour('Outline', c.gen, 'ink', '#2a2024')]; } });
    m.register('warp', { name: 'Warp picture', dur: 5, make: () => ({ img: '', pins: [], sq: 0 }),
      draw(g, c, W, H, tc, t, k) { const G = c.gen, im = m.imgOf(G.img); if (!im) { g.fillStyle = 'rgba(255,255,255,.85)'; g.font = `600 ${W / 40}px Geist, sans-serif`; g.textAlign = 'center'; g.fillText('Choose a picture in Setup', W / 2, H / 2); return; }
        const iw = im.naturalWidth, ih = im.naturalHeight, q = Math.min(W * .8 / iw, H * .8 / ih), lv = k.level(t), s = 1 + (G.sq || 0) * .12 * Math.sin(tc * 5), bw = iw * q / Math.sqrt(s), bh = ih * q * s, bx = (W - bw) / 2, by = (H + ih * q) / 2 - bh;
        const pins = (Array.isArray(G.pins) ? G.pins : []).slice(0, 16).map((p, i) => { const a = p.mode === 'sway' ? Math.sin(tc * (p.sp || 2) + i * 1.3) : p.mode === 'audio' ? lv * 1.6 : 1; return { x: p.x, y: p.y, ox: (p.dx || 0) * a, oy: (p.dy || 0) * a }; });
        drawWarp(g, im, pins, bx, by, bw, bh, 12);
        if (G.showPins && V().sel === c && !V().playing) pins.forEach((p, i) => { g.fillStyle = G.pins[i].mode === 'hold' && !G.pins[i].dx && !G.pins[i].dy ? '#ffffff' : '#22e3f2'; g.strokeStyle = '#000'; g.lineWidth = 2; g.beginPath(); g.arc(bx + (p.x + p.ox) * bw, by + (p.y + p.oy) * bh, Math.max(6, W / 140), 0, 6.283); g.fill(); g.stroke(); }); },
      props(c) { const G = c.gen; G.pins = Array.isArray(G.pins) ? G.pins : []; const done = () => m.commit(true);
        return [h('p', { class: 'hint' }, 'Put pins on a picture. A pin can hold its spot still, sway, or move with the sound, and the picture bends between the pins like rubber.'),
          h('div', { class: 'btns' }, h('button', { type: 'button', onclick: () => m.pickPicture(url => { G.img = url; m.commit(); }, 640) }, G.img ? 'Change the picture' : 'Choose a picture'),
            h('button', { type: 'button', disabled: !G.img || G.pins.length >= 16, title: 'Adds a pin in the middle. Slide it to where you want it.', onclick: () => { G.pins.push({ x: .5, y: .5, dx: 0, dy: 0, mode: 'hold' }); G.showPins = true; m.commit(); } }, 'Add a pin'),
            h('label', null, h('input', { type: 'checkbox', checked: !!G.showPins, onchange: e => { G.showPins = e.target.checked; done(); m.redraw(); } }), ' Show pins')),
          m.row('Squash and stretch', 0, 2, .05, G.sq || 0, x => { G.sq = x; m.redraw(); }, done),
          ...G.pins.map((p, i) => h('div', { class: 'mo-box' }, h('div', { class: 'mo-head' }, h('b', null, 'Pin ' + (i + 1)), h('button', { type: 'button', onclick: () => { G.pins.splice(i, 1); m.commit(); } }, 'Remove')),
            m.row('Across', 0, 1, .01, p.x, x => { p.x = x; m.redraw(); }, done), m.row('Down', 0, 1, .01, p.y, x => { p.y = x; m.redraw(); }, done), m.pick('Does', [['hold', 'Holds / pulls'], ['sway', 'Sways'], ['audio', 'Moves with sound']], p.mode || 'hold', x => { p.mode = x; m.commit(); }),
            m.row('Pull across', -.4, .4, .01, p.dx || 0, x => { p.dx = x; m.redraw(); }, done), m.row('Pull down', -.4, .4, .01, p.dy || 0, x => { p.dy = x; m.redraw(); }, done), p.mode === 'sway' ? m.row('Speed', .5, 10, .1, p.sp || 2, x => { p.sp = x; m.redraw(); }, done) : null))]; } });
    m.addSection({ order: 20, title: 'Characters and rigs', render: () => [h('p', { class: 'hint' }, 'A puppet with bending arms and legs, a talking mouth for your own drawing, or a picture that bends on pins.'), h('div', { class: 'mo-grid' },
      h('button', { type: 'button', onclick: () => m.addGen('puppet', null, { track: 'over2' }) }, 'Puppet'), h('button', { type: 'button', onclick: () => m.addGen('mouth') }, 'Lip-sync mouth'), h('button', { type: 'button', onclick: () => m.addGen('warp', null, { track: 'over2' }) }, 'Warp a picture'))] });
  })();
  ctx.rig = { ik, pose, wordVisemes, lineWords, visemeAt, levelViseme, warpPoint, ACTIONS, VISEMES };
}
