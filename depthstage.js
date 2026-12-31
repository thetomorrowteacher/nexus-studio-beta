// Nexus Studio — Depth Stage: 3D compositing with flat cards (O-Craft 18).
// Pictures, Art frames (transparent cut-outs work best), words and colour washes stand as cards at different depths, like the
// glass plates of a multiplane camera. A camera then flies through them: push in, drift past, crane up, orbit, or the
// dolly-zoom "Vertigo" move. Near cards slide faster than far ones, haze tints the far ones and a focus distance blurs what
// is out of focus. A side view shows every card's depth and the camera path, and cards can be dragged there to change depth.
// Out: a video clip (recorded from the stage, then sent to the Video Studio or saved) or a still PNG.
// Saved as project.depth = { cards: [...], cam: { a: key, b: key, ease }, dur, fog, focus, blur, fmt, bg }.
import { h } from './ui.js';

const uid = () => Math.random().toString(36).slice(2, 8), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, t) => a + (b - a) * t;
const EASE = { linear: t => t, smooth: t => t * t * (3 - 2 * t), 'slow in': t => t * t, 'slow out': t => 1 - (1 - t) * (1 - t) };
const FMT = { '16:9': [640, 360], '9:16': [270, 480], '1:1': [400, 400] };
const KEY0 = () => ({ x: 0, y: 0, z: 0, fov: 40 });
export const MOVES = {
  'Push in': S => ({ a: { ...KEY0() }, b: { ...KEY0(), z: Math.min(60, focusOf(S) * .45) } }),
  'Drift past': () => ({ a: { ...KEY0(), x: -14 }, b: { ...KEY0(), x: 14 } }),
  'Crane up': () => ({ a: { ...KEY0(), y: -10 }, b: { ...KEY0(), y: 12 } }),
  'Orbit': () => ({ a: { ...KEY0(), x: -18, z: 6 }, b: { ...KEY0(), x: 18, z: 6 } }),
  'Vertigo': S => { const f = focusOf(S), z2 = f * .5, fov1 = 26, fov2 = 2 * Math.atan(Math.tan(fov1 * Math.PI / 360) * f / (f - z2)) * 180 / Math.PI; return { a: { ...KEY0(), fov: fov1 }, b: { ...KEY0(), z: z2, fov: Math.min(100, fov2) } }; },
  'Hold still': () => ({ a: KEY0(), b: KEY0() }),
};
const focusOf = S => S.focus || 60;
export function camAt(S, t) { const c = S.cam, e = (EASE[c.ease] || EASE.smooth)(clamp(t, 0, 1)); return { x: lerp(c.a.x, c.b.x, e), y: lerp(c.a.y, c.b.y, e), z: lerp(c.a.z, c.b.z, e), fov: lerp(c.a.fov, c.b.fov, e) }; }
// where a card lands on screen: centre, size in pixels and blur
export function project(S, card, cam, W, H, time = 0) { const dist = card.d - cam.z; if (dist <= 1) return null; const F = (H / 2) / Math.tan(cam.fov * Math.PI / 360), k = F / dist;
  const sway = (card.sway || 0) * Math.sin(time * 1.4 + (card.ph || 0)), x = card.x + sway - cam.x, y = card.y - cam.y;
  const blur = S.blur ? clamp(S.blur * Math.abs(dist - focusOf(S)) / focusOf(S), 0, 14) : 0, haze = S.fog ? clamp(S.fog * (dist / 200), 0, .9) : 0;
  return { cx: W / 2 + x * k, cy: H / 2 - y * k, w: card.w * k, k, dist, blur, haze, rot: (card.sway || 0) * .01 * Math.sin(time * 1.4 + (card.ph || 0) + .7) }; }
const fill = (fov, d, W, H) => 2 * d * Math.tan(fov * Math.PI / 360) * (W / H);

export function depthStage(ctx) {
  const S = ctx.project.depth = Object.assign({ cards: [], cam: { ...MOVES['Push in']({ focus: 60 }), ease: 'smooth' }, dur: 5, fog: .4, focus: 60, blur: 3, fmt: '16:9', bg: '#0b1220' }, ctx.project.depth || {});
  const imgs = new Map(), tmp = document.createElement('canvas'), tg = tmp.getContext('2d');
  let W = FMT[S.fmt][0], H = FMT[S.fmt][1], sel = S.cards[0] ? S.cards[0].id : null, t = 0, playing = 0, rec = null, keyEdit = 'a';
  const cv = h('canvas', { class: 'ds-cv', width: W * 2, height: H * 2, role: 'img', 'aria-label': 'Depth Stage camera view' }), g = cv.getContext('2d');
  const side = h('canvas', { class: 'ds-side', width: 1120, height: 200, tabindex: 0, 'aria-label': 'Side view. Each line is a card at its depth, the camera is on the left. Drag a card left or right to change its depth, or select a card and use the arrow keys.' }), sg = side.getContext('2d');
  const save = () => { ctx.project.depth = S; ctx.bus && ctx.bus.emit('changed'); };
  const img = c => { if (!c.src) return null; let i = imgs.get(c.id); if (!i || i.srcKey !== c.src) { i = new Image(); i.srcKey = c.src; i.onload = () => draw(); i.src = c.src; imgs.set(c.id, i); } return i.complete && i.naturalWidth ? i : null; };
  function cardCanvas(c, pw, ph) { tmp.width = Math.max(1, Math.round(pw)); tmp.height = Math.max(1, Math.round(ph)); tg.clearRect(0, 0, tmp.width, tmp.height);
    if (c.kind === 'pic') { const i = img(c); if (!i) return null; tg.drawImage(i, 0, 0, tmp.width, tmp.height); }
    else if (c.kind === 'wash') { const gr = tg.createLinearGradient(0, 0, 0, tmp.height); gr.addColorStop(0, c.color || '#2b8cff'); gr.addColorStop(1, c.color2 || '#0b1220'); tg.fillStyle = gr; tg.fillRect(0, 0, tmp.width, tmp.height); }
    else if (c.kind === 'text') { const fs = tmp.height * .7; tg.font = `800 ${fs}px system-ui, sans-serif`; tg.textAlign = 'center'; tg.textBaseline = 'middle'; tg.fillStyle = c.color || '#ffffff'; tg.shadowColor = 'rgba(0,0,0,.5)'; tg.shadowBlur = fs * .12; tg.fillText(c.text || 'Words', tmp.width / 2, tmp.height / 2, tmp.width * .96); }
    return tmp; }
  const aspect = c => { if (c.kind === 'pic') { const i = img(c); return i ? i.naturalHeight / i.naturalWidth : .6; } if (c.kind === 'text') return .22; return 9 / 16; };
  function render(G, w, hh, time, tt) { const cam = camAt(S, tt); G.save(); G.fillStyle = S.bg; G.fillRect(0, 0, w, hh);
    const list = S.cards.filter(c => !c.hide).map(c => ({ c, p: project(S, c, cam, w, hh, time) })).filter(o => o.p).sort((a, b) => b.p.dist - a.p.dist);
    for (const { c, p } of list) { const pw = p.w, ph = p.w * aspect(c); if (pw < 1 || pw > w * 30) continue; const src = cardCanvas(c, Math.min(pw, 1600), Math.min(ph, 1600 * aspect(c))); if (!src) continue;
      if (p.haze > 0) { tg.globalCompositeOperation = 'source-atop'; tg.globalAlpha = p.haze; tg.fillStyle = S.bg; tg.fillRect(0, 0, tmp.width, tmp.height); tg.globalAlpha = 1; tg.globalCompositeOperation = 'source-over'; }
      G.save(); G.globalAlpha = c.op ?? 1; if (p.blur > .3 && 'filter' in G) G.filter = `blur(${(p.blur * w / 640).toFixed(1)}px)`; G.translate(p.cx, p.cy); G.rotate(p.rot); G.drawImage(src, -pw / 2, -ph / 2, pw, ph); G.restore(); }
    G.restore(); return list.length; }
  function draw() { const k = cv.width / W; g.setTransform(1, 0, 0, 1, 0, 0); render(g, cv.width, cv.height, t * S.dur, t);
    const c = S.cards.find(x => x.id === sel), cam = camAt(S, t), p = c && project(S, c, cam, cv.width, cv.height, t * S.dur);
    if (p && !playing && !rec) { const ph = p.w * aspect(c); g.strokeStyle = '#22e3f2'; g.lineWidth = 2 * k / 2; g.setLineDash([6, 4]); g.strokeRect(p.cx - p.w / 2, p.cy - ph / 2, p.w, ph); g.setLineDash([]); }
    sideView(); readout.textContent = `${(t * S.dur).toFixed(1)} s of ${S.dur} s · camera z ${cam.z.toFixed(0)} · lens ${cam.fov.toFixed(0)}°`; scrub.value = String(Math.round(t * 1000)); }
  // side view: depth runs left to right, height up and down; the camera path is drawn from key A to key B
  const SX = d => 40 + d * (side.width - 70) / 220, SY = y => side.height / 2 - y * 3.2;
  function sideView() { const w = side.width, hh = side.height; sg.fillStyle = '#0d1522'; sg.fillRect(0, 0, w, hh); sg.font = '20px system-ui'; sg.fillStyle = 'rgba(233,239,247,.5)';
    for (let d = 0; d <= 200; d += 25) { const x = SX(d); sg.fillRect(x, hh - 14, 1, 8); if (d % 50 === 0) sg.fillText(String(d), x + 3, hh - 4); }
    const f = SX(focusOf(S)); sg.strokeStyle = 'rgba(255,178,46,.6)'; sg.setLineDash([6, 6]); sg.beginPath(); sg.moveTo(f, 6); sg.lineTo(f, hh - 20); sg.stroke(); sg.setLineDash([]); sg.fillStyle = 'rgba(255,178,46,.8)'; sg.fillText('focus', f + 4, 22);
    S.cards.forEach(c => { const x = SX(c.d), half = c.w * aspect(c) / 2; sg.strokeStyle = c.id === sel ? '#22e3f2' : c.hide ? 'rgba(233,239,247,.25)' : '#e9eff7'; sg.lineWidth = c.id === sel ? 5 : 3; sg.beginPath(); sg.moveTo(x, clamp(SY(c.y + half), 4, hh - 20)); sg.lineTo(x, clamp(SY(c.y - half), 4, hh - 20)); sg.stroke(); });
    const A = S.cam.a, B = S.cam.b, cam = camAt(S, t); sg.strokeStyle = '#ff3df0'; sg.lineWidth = 2; sg.beginPath(); sg.moveTo(SX(A.z), SY(A.y)); sg.lineTo(SX(B.z), SY(B.y)); sg.stroke();
    const cx = SX(cam.z), cy = SY(cam.y), half = Math.tan(cam.fov * Math.PI / 360); sg.fillStyle = 'rgba(255,61,240,.15)'; sg.beginPath(); sg.moveTo(cx, cy); const sl = half * 3.2 / ((side.width - 70) / 220); sg.lineTo(w, cy - (w - cx) * sl); sg.lineTo(w, cy + (w - cx) * sl); sg.closePath(); sg.fill();
    sg.fillStyle = '#ff3df0'; sg.beginPath(); sg.arc(cx, cy, 8, 0, 7); sg.fill(); }
  let sdrag = null; const toSide = e => { const r = side.getBoundingClientRect(); return [(e.clientX - r.left) * side.width / r.width, (e.clientY - r.top) * side.height / r.height]; };
  side.addEventListener('pointerdown', e => { const [x] = toSide(e); let best = null, bd = 18; S.cards.forEach(c => { const d = Math.abs(SX(c.d) - x); if (d < bd) { bd = d; best = c; } }); if (!best) return; sel = best.id; sdrag = best; side.setPointerCapture(e.pointerId); props(); draw(); });
  side.addEventListener('pointermove', e => { if (!sdrag) return; const [x] = toSide(e); sdrag.d = Math.round(clamp((x - 40) * 220 / (side.width - 70), 3, 220)); props(); draw(); });
  side.addEventListener('pointerup', () => { if (sdrag) { sdrag = null; save(); list(); } });
  side.addEventListener('keydown', e => { const c = S.cards.find(x => x.id === sel); if (!c) return; const k = { ArrowLeft: -2, ArrowRight: 2, ArrowUp: 0, ArrowDown: 0 }[e.key]; if (k === undefined) return; e.preventDefault(); if (e.key === 'ArrowUp') c.y += 1; else if (e.key === 'ArrowDown') c.y -= 1; else c.d = clamp(c.d + k, 3, 220); save(); props(); draw(); });
  // ---------- cards ----------
  const listEl = h('ul', { class: 'ds-list', 'aria-label': 'Cards, nearest first' }), propEl = h('div', { class: 'ds-props' }), camEl = h('div', { class: 'ds-cam' }), readout = h('div', { class: 'ds-read', role: 'status' });
  function addCard(c) { const d = c.d ?? (S.cards.length ? Math.max(...S.cards.map(x => x.d)) + 25 : 40), w = c.w ?? fill(40, d, W, H) * (c.kind === 'text' ? .6 : 1.25);
    const card = { id: uid(), x: 0, y: 0, op: 1, sway: 0, ph: Math.random() * 6, ...c, d: Math.min(220, d), w }; S.cards.push(card); sel = card.id; save(); list(); props(); draw(); return card; }
  const shrink = file => new Promise((res, rej) => { const im = new Image(); im.onload = () => { const k = Math.min(1, 1024 / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k); const x = c.getContext('2d'); x.drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(im.src);
    let alpha = false; try { const d = x.getImageData(0, 0, c.width, c.height).data; for (let i = 3; i < d.length; i += 4 * 97) if (d[i] < 250) { alpha = true; break; } } catch (e) { alpha = false; } res(alpha ? c.toDataURL('image/png') : c.toDataURL('image/jpeg', .85)); }; im.onerror = rej; im.src = URL.createObjectURL(file); });
  const fileIn = h('input', { type: 'file', accept: 'image/*', multiple: true, hidden: true, onchange: async e => { for (const f of [...e.target.files].slice(0, 8)) { try { addCard({ kind: 'pic', name: f.name.replace(/\.[^.]+$/, '').slice(0, 30), src: await shrink(f) }); } catch (er) { ctx.toast('Could not open ' + f.name); } } e.target.value = ''; } });
  function fromArt() { const A = ctx.project.art, fr = A && A.frames ? A.frames.filter(f => f.png) : []; if (!fr.length) return ctx.toast('Draw something in the Art studio first. Transparent drawings make the best cut-out layers.');
    const pick = h('div', { class: 'ds-pick' }, ...fr.slice(0, 24).map((f, i) => h('button', { type: 'button', 'aria-label': 'Art frame ' + (i + 1), onclick: () => { addCard({ kind: 'pic', name: 'Art frame ' + (i + 1), src: f.png }); pick.remove(); } }, h('img', { src: f.png, alt: '' }))));
    listEl.before(pick); }
  function list() { const sorted = S.cards.slice().sort((a, b) => a.d - b.d); listEl.replaceChildren(...sorted.map(c => h('li', null, h('button', { type: 'button', class: 'ds-item' + (c.id === sel ? ' on' : ''), 'aria-pressed': String(c.id === sel), onclick: () => { sel = c.id; list(); props(); draw(); } },
    h('span', { class: 'ds-sw', 'aria-hidden': 'true', style: c.kind === 'pic' ? `background-image:url(${c.src})` : c.kind === 'wash' ? `background:linear-gradient(${c.color},${c.color2})` : '' }, c.kind === 'text' ? 'Aa' : ''), h('span', null, c.name || (c.kind === 'text' ? c.text : c.kind === 'wash' ? 'Colour wash' : 'Picture')), h('small', null, Math.round(c.d))))));
    if (!S.cards.length) listEl.append(h('li', { class: 'hint' }, 'Add a few cards: a sky wash far away, a picture in the middle, a cut-out drawing up close.')); }
  const num = (label, val, mn, mx, st, on) => { const id = 'ds-' + uid(), r = h('input', { id, type: 'range', min: mn, max: mx, step: st, value: val, oninput: e => on(+e.target.value) }); return h('label', { class: 'ds-f', for: id }, h('span', null, label), r); };
  function props() { const c = S.cards.find(x => x.id === sel); if (!c) { propEl.replaceChildren(h('p', { class: 'hint' }, 'Select a card to move it.')); return; } const upd = (k, v) => { c[k] = v; save(); draw(); };
    propEl.replaceChildren(h('h4', null, 'Card'), c.kind === 'text' ? h('label', { class: 'ds-f' }, h('span', null, 'Words'), h('input', { type: 'text', value: c.text || '', maxlength: 60, oninput: e => { c.text = e.target.value; c.name = c.text.slice(0, 24); save(); draw(); list(); } })) : null,
      c.kind !== 'pic' ? h('label', { class: 'ds-f' }, h('span', null, 'Colour'), h('input', { type: 'color', value: c.color || '#ffffff', oninput: e => upd('color', e.target.value) }), c.kind === 'wash' ? h('input', { type: 'color', value: c.color2 || '#0b1220', 'aria-label': 'Bottom colour', oninput: e => upd('color2', e.target.value) }) : null) : null,
      num('Depth', c.d, 3, 220, 1, v => { upd('d', v); list(); }), num('Left / right', c.x, -80, 80, .5, v => upd('x', v)), num('Up / down', c.y, -50, 50, .5, v => upd('y', v)), num('Size', c.w, 2, 400, 1, v => upd('w', v)), num('Opacity', c.op ?? 1, 0, 1, .05, v => upd('op', v)), num('Sway in the wind', c.sway || 0, 0, 6, .1, v => upd('sway', v)),
      h('div', { class: 'btns ds-small' }, h('button', { type: 'button', onclick: () => { c.w = fill(camAt(S, 0).fov, c.d - S.cam.a.z, W, H) * 1.25; c.x = 0; c.y = 0; save(); props(); draw(); } }, 'Fill the frame'), h('button', { type: 'button', onclick: () => { c.hide = !c.hide; save(); list(); draw(); props(); } }, c.hide ? 'Show' : 'Hide'),
        h('button', { type: 'button', class: 'danger', onclick: () => { S.cards = S.cards.filter(x => x !== c); sel = S.cards[0] ? S.cards[0].id : null; save(); list(); props(); draw(); } }, 'Remove'))); }
  function camPanel() { const k = S.cam[keyEdit], upd = (f, v) => { k[f] = v; save(); t = keyEdit === 'a' ? 0 : 1; draw(); };
    camEl.replaceChildren(h('h4', null, 'Camera move'), h('div', { class: 'ds-moves', role: 'group', 'aria-label': 'Ready-made moves' }, ...Object.keys(MOVES).map(m => h('button', { type: 'button', class: 'tool mini', onclick: () => { const r = MOVES[m](S); S.cam.a = r.a; S.cam.b = r.b; save(); camPanel(); t = 0; draw(); if (m === 'Vertigo') ctx.toast('Vertigo: the camera pushes in while the lens widens, so the focus card stays the same size and the world stretches behind it.'); } }, m))),
      h('div', { class: 'ds-keys', role: 'radiogroup', 'aria-label': 'Which end of the move to change' }, ...[['a', 'Start'], ['b', 'End']].map(([kk, l]) => h('button', { type: 'button', role: 'radio', 'aria-checked': String(keyEdit === kk), class: 'tool mini' + (keyEdit === kk ? ' on' : ''), onclick: () => { keyEdit = kk; t = kk === 'a' ? 0 : 1; camPanel(); draw(); } }, l))),
      num('Forward', k.z, -20, 150, 1, v => upd('z', v)), num('Sideways', k.x, -60, 60, .5, v => upd('x', v)), num('Height', k.y, -40, 40, .5, v => upd('y', v)), num('Lens (wide ↔ zoom)', 110 - k.fov, 10, 100, 1, v => upd('fov', 110 - v)),
      h('label', { class: 'ds-f' }, h('span', null, 'Easing'), h('select', { onchange: e => { S.cam.ease = e.target.value; save(); } }, Object.keys(EASE).map(e => h('option', { value: e, selected: S.cam.ease === e }, e)))),
      num('Length (s)', S.dur, 1, 20, .5, v => { S.dur = v; save(); draw(); }), num('Haze', S.fog, 0, 1, .05, v => { S.fog = v; save(); draw(); }), num('Focus distance', S.focus, 5, 220, 1, v => { S.focus = v; save(); draw(); }), num('Blur out of focus', S.blur, 0, 10, .5, v => { S.blur = v; save(); draw(); }),
      h('label', { class: 'ds-f' }, h('span', null, 'Background'), h('input', { type: 'color', value: S.bg, oninput: e => { S.bg = e.target.value; save(); draw(); } }))); }
  // ---------- play, record ----------
  const scrub = h('input', { type: 'range', min: 0, max: 1000, value: 0, class: 'ds-scrub', 'aria-label': 'Time', oninput: e => { stop(); t = +e.target.value / 1000; draw(); } });
  const playBtn = h('button', { type: 'button', class: 'tool', 'aria-label': 'Play the move' }, '▶');
  function stop() { if (playing) cancelAnimationFrame(playing); playing = 0; playBtn.textContent = '▶'; }
  function play(onEnd) { stop(); const t0 = performance.now() - t * S.dur * 1000; if (t >= 1) t = 0; playBtn.textContent = '❚❚'; const step = now => { t = clamp((now - t0) / (S.dur * 1000), 0, 1); draw(); if (t < 1) playing = requestAnimationFrame(step); else { playing = 0; playBtn.textContent = '▶'; onEnd && onEnd(); } }; playing = requestAnimationFrame(step); }
  playBtn.onclick = () => playing ? stop() : (t >= 1 && (t = 0), play());
  const mime = () => ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm', 'video/mp4'].find(m => window.MediaRecorder && MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(m));
  function record() { return new Promise((res, rej) => { const type = mime(); if (!type || !cv.captureStream) return rej(new Error('This browser cannot record video.')); const R = new MediaRecorder(cv.captureStream(30), { mimeType: type, videoBitsPerSecond: 6e6 }), parts = [];
    R.ondataavailable = e => e.data.size && parts.push(e.data); R.onstop = () => { rec = null; res(new Blob(parts, { type: type.split(';')[0] })); }; rec = R; t = 0; draw(); R.start(200); play(() => setTimeout(() => R.state !== 'inactive' && R.stop(), 150)); }); }
  async function toVideo(sendIt) { if (!S.cards.length) return ctx.toast('Add some cards first.'); if (rec) return; const btns = [...document.querySelectorAll('.ds-dlg .btns button')]; btns.forEach(b => b.disabled = true); ctx.toast('Recording the move…');
    try { const blob = await record(), ext = blob.type.includes('mp4') ? 'mp4' : 'webm', name = 'depth-stage-' + new Date().toISOString().slice(11, 19).replace(/:/g, '') + '.' + ext;
      if (sendIt && ctx.video && ctx.video.addFile) { await ctx.video.addFile(new File([blob], name, { type: blob.type }), { dur: S.dur }); ctx.toast('Your Depth Stage clip is on the Video Studio timeline.'); }
      else { await ctx.download(name, blob); ctx.toast('Clip saved.'); } }
    catch (e) { ctx.toast(e.message || 'Recording failed.', { err: true }); } finally { btns.forEach(b => b.disabled = false); draw(); } }
  async function still() { const c = document.createElement('canvas'); c.width = W * 3; c.height = H * 3; render(c.getContext('2d'), c.width, c.height, t * S.dur, t); const b = await new Promise(r => c.toBlob(r, 'image/png')); await ctx.download('depth-stage-still.png', b); }
  const fmtSel = h('select', { 'aria-label': 'Frame shape', onchange: e => { S.fmt = e.target.value; [W, H] = FMT[S.fmt]; cv.width = W * 2; cv.height = H * 2; cv.dataset.fmt = S.fmt; save(); draw(); } }, Object.keys(FMT).map(k => h('option', { value: k, selected: S.fmt === k }, k)));
  cv.dataset.fmt = S.fmt;
  ctx.modal(h('div', { class: 'ds-dlg' }, h('div', { class: 'ds-head' }, h('h3', null, 'Depth Stage'), h('p', { class: 'hint' }, 'Stand flat cards at different depths, then fly a camera through them. Near cards move faster than far ones.'), fmtSel),
    h('div', { class: 'ds-wrap' }, h('div', { class: 'ds-left' }, h('div', { class: 'btns ds-small' }, fileIn, h('button', { type: 'button', onclick: () => fileIn.click() }, '+ Picture'), h('button', { type: 'button', onclick: fromArt }, '+ Art frame'),
        h('button', { type: 'button', onclick: () => addCard({ kind: 'text', text: 'Title', name: 'Title', color: '#ffffff', d: 30 }) }, '+ Words'), h('button', { type: 'button', onclick: () => addCard({ kind: 'wash', name: 'Sky', color: '#5b93ff', color2: '#0b1220', d: 200 }) }, '+ Colour wash')), listEl),
      h('div', { class: 'ds-mid' }, h('div', { class: 'ds-stage' }, cv), h('div', { class: 'ds-play' }, playBtn, scrub), readout, side),
      h('div', { class: 'ds-right' }, propEl, camEl)),
    h('div', { class: 'btns' }, h('button', { type: 'button', class: 'primary', onclick: () => toVideo(true) }, 'Send to Video Studio'), h('button', { type: 'button', onclick: () => toVideo(false) }, 'Save clip'), h('button', { type: 'button', onclick: still }, 'Save still'), h('button', { type: 'button', onclick: () => { stop(); if (rec && rec.state !== 'inactive') rec.stop(); ctx.closeModal(); } }, 'Close'))));
  list(); props(); camPanel(); draw();
  return { get state() { return S; }, addCard, render, draw, setT: v => { t = v; draw(); }, move: m => { const r = MOVES[m](S); S.cam.a = r.a; S.cam.b = r.b; camPanel(); draw(); }, record, still }; }

export function initDepthStage(ctx) {
  ctx.depthStage = () => depthStage(ctx);
  (function tab() { if (!ctx.video || !ctx.video.addTab) return setTimeout(tab, 250); ctx.video.addTab({ id: 'depth', label: 'Depth', render: () => [h('p', { class: 'hint' }, 'Depth Stage: stand pictures, drawings and words at different depths and fly a camera through them for a 3D parallax shot.'), h('button', { type: 'button', class: 'primary', onclick: () => depthStage(ctx) }, 'Open Depth Stage…')] }); })();
}
