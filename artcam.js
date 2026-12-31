// Nexus Studio — the Art camera (O-Craft 10): a camera that glides over a drawing or an animation, like a film camera over
// a painted background. The student sets "stops" (where the camera looks, how close, how turned) along the move and the
// camera eases between them while the frames play. A single drawing becomes a moving shot. Saved as art.cam =
// { on, len (seconds), shake (0..1), ease, stops: [{ u (0..1 along the move), x, y (centre, fractions), z (zoom), r (turn°) }] }.
import { h } from './ui.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const EASE = { smooth: x => x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2, steady: x => x, glide: x => 1 - Math.pow(1 - x, 3), drift: x => x * x };
export const CAM_PRESETS = [
  ['push', 'Push in', [{ u: 0, x: .5, y: .5, z: 1, r: 0 }, { u: 1, x: .5, y: .45, z: 1.8, r: 0 }]],
  ['pull', 'Pull back reveal', [{ u: 0, x: .5, y: .5, z: 2.6, r: 0 }, { u: 1, x: .5, y: .5, z: 1, r: 0 }]],
  ['panr', 'Pan right', [{ u: 0, x: .3, y: .5, z: 1.6, r: 0 }, { u: 1, x: .7, y: .5, z: 1.6, r: 0 }]],
  ['tilt', 'Tilt up', [{ u: 0, x: .5, y: .72, z: 1.7, r: 0 }, { u: 1, x: .5, y: .3, z: 1.7, r: 0 }]],
  ['tour', 'Tour (three stops)', [{ u: 0, x: .28, y: .35, z: 2.2, r: 0 }, { u: .5, x: .72, y: .4, z: 2.2, r: 0 }, { u: 1, x: .5, y: .5, z: 1, r: 0 }]],
  ['dutch', 'Spiral in', [{ u: 0, x: .5, y: .5, z: 1, r: 0 }, { u: 1, x: .5, y: .5, z: 2.2, r: 18 }]]];

// where the camera is at u (0..1)
export function camAt(cam, u) { const S = (cam.stops || []).slice().sort((a, b) => a.u - b.u); if (!S.length) return { x: .5, y: .5, z: 1, r: 0 }; if (u <= S[0].u) return S[0]; if (u >= S[S.length - 1].u) return S[S.length - 1];
  const i = S.findIndex(s => s.u >= u), a = S[i - 1], b = S[i], k = (EASE[cam.ease] || EASE.smooth)((u - a.u) / Math.max(1e-6, b.u - a.u));
  // zoom eases in log space so a push in feels even all the way
  return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, z: Math.exp(Math.log(a.z) + (Math.log(b.z) - Math.log(a.z)) * k), r: a.r + (b.r - a.r) * k }; }
// draw src through the camera onto g (W x H)
export function shoot(g, src, W, H, cam, u, t = 0, bg = '#ffffff') { const p = camAt(cam, u), sh = +cam.shake || 0, jx = sh ? (Math.sin(t * 13.1) + Math.sin(t * 7.7)) * sh * W * .006 : 0, jy = sh ? (Math.cos(t * 11.3) + Math.sin(t * 5.9)) * sh * H * .006 : 0;
  g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = bg; g.fillRect(0, 0, W, H); g.translate(W / 2 + jx, H / 2 + jy); g.rotate(-p.r * Math.PI / 180); g.scale(p.z, p.z); g.translate(-p.x * W, -p.y * H); g.drawImage(src, 0, 0, W, H); g.restore(); }
// the frames to show, one per tick: the drawing loops while the camera takes cam.len seconds
export function camPlan(nFrames, fps, cam) { const n = Math.max(nFrames, Math.round(clamp(+cam.len || 3, .5, 30) * fps)); return { n, at: s => ({ frame: s % nFrames, u: n > 1 ? s / (n - 1) : 1, t: s / fps }) }; }

export function camDialog(ctx, { A, W, H, frames, save }) {
  const cam = A.cam ? JSON.parse(JSON.stringify(A.cam)) : { on: true, len: 4, shake: 0, ease: 'smooth', stops: JSON.parse(JSON.stringify(CAM_PRESETS[0][2])) };
  const PW = W >= H ? 520 : Math.round(380 * W / H), PH = Math.round(PW * H / W), pv = h('canvas', { width: PW, height: PH, class: 'ac-pv', 'aria-label': 'Camera preview' }), pg = pv.getContext('2d');
  const map = h('canvas', { width: PW, height: PH, class: 'ac-map', tabindex: 0, 'aria-label': 'Whole drawing with the camera frames. Drag a frame to move that stop.' }), mg = map.getContext('2d');
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches; let cur = 0, raf = 0, playing = false, t0 = 0, scrubU = 0; const body = h('div', { class: 'ac-stops' }), tl = h('input', { type: 'range', min: 0, max: 1, step: .001, value: 0, 'aria-label': 'Scrub through the camera move' });
  const plan = () => camPlan(frames.length, A.fps || 8, cam);
  function paintAt(u) { const P = plan(), s = Math.round(u * (P.n - 1)), st = P.at(s); shoot(pg, frames[st.frame], PW, PH, cam, st.u, st.t); }
  function paintMap() { mg.setTransform(1, 0, 0, 1, 0, 0); mg.fillStyle = '#fff'; mg.fillRect(0, 0, PW, PH); mg.drawImage(frames[0], 0, 0, PW, PH); mg.fillStyle = 'rgba(8,10,20,.35)'; mg.fillRect(0, 0, PW, PH);
    cam.stops.slice().sort((a, b) => a.u - b.u).forEach((s, i, arr) => { const on = s === cam.stops[cur], w = PW / s.z, hh = PH / s.z; mg.save(); mg.translate(s.x * PW, s.y * PH); mg.rotate(s.r * Math.PI / 180); mg.strokeStyle = on ? '#40e0ff' : '#ffffff'; mg.lineWidth = on ? 3 : 1.5; mg.setLineDash(on ? [] : [6, 4]); mg.strokeRect(-w / 2, -hh / 2, w, hh); mg.restore();
      mg.fillStyle = on ? '#40e0ff' : '#fff'; mg.font = '700 13px system-ui'; mg.fillText(String(i + 1), s.x * PW - w / 2 + 6, s.y * PH - hh / 2 + 16); if (i) { const p = arr[i - 1]; mg.setLineDash([3, 4]); mg.strokeStyle = 'rgba(255,255,255,.7)'; mg.lineWidth = 1.5; mg.beginPath(); mg.moveTo(p.x * PW, p.y * PH); mg.lineTo(s.x * PW, s.y * PH); mg.stroke(); mg.setLineDash([]); } }); }
  let drag = null; map.addEventListener('pointerdown', e => { const r = map.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height; let best = -1, bd = 1e9; cam.stops.forEach((s, i) => { const d = Math.hypot(s.x - x, s.y - y); if (d < bd) { bd = d; best = i; } }); if (best < 0) return; cur = best; drag = { dx: cam.stops[cur].x - x, dy: cam.stops[cur].y - y }; map.setPointerCapture(e.pointerId); stops(); paintMap(); paintAt(cam.stops[cur].u); });
  map.addEventListener('pointermove', e => { if (!drag) return; const r = map.getBoundingClientRect(), s = cam.stops[cur]; s.x = clamp((e.clientX - r.left) / r.width + drag.dx, 0, 1); s.y = clamp((e.clientY - r.top) / r.height + drag.dy, 0, 1); paintMap(); paintAt(s.u); });
  map.addEventListener('pointerup', () => { if (drag) { drag = null; stops(); } });
  map.addEventListener('wheel', e => { e.preventDefault(); const s = cam.stops[cur]; s.z = clamp(s.z * (e.deltaY < 0 ? 1.08 : 1 / 1.08), 1, 6); paintMap(); paintAt(s.u); stops(); }, { passive: false });
  map.addEventListener('keydown', e => { const s = cam.stops[cur]; if (!s) return; const k = e.shiftKey ? .05 : .01; if (e.key === 'ArrowLeft') s.x -= k; else if (e.key === 'ArrowRight') s.x += k; else if (e.key === 'ArrowUp') s.y -= k; else if (e.key === 'ArrowDown') s.y += k; else if (e.key === '+' || e.key === '=') s.z = Math.min(6, s.z * 1.08); else if (e.key === '-') s.z = Math.max(1, s.z / 1.08); else return; e.preventDefault(); s.x = clamp(s.x, 0, 1); s.y = clamp(s.y, 0, 1); paintMap(); paintAt(s.u); stops(); });
  function stops() { const S = cam.stops; body.replaceChildren(...S.map((s, i) => { const on = i === cur, rng = (label, k, min, max, step) => h('label', { class: 'ac-f' }, h('span', null, label), h('input', { type: 'range', min, max, step, value: s[k], 'aria-label': 'Stop ' + (i + 1) + ' ' + label, oninput: e => { s[k] = +e.target.value; paintMap(); paintAt(s.u); } }));
    return h('div', { class: 'ac-stop' + (on ? ' on' : ''), onclick: () => { if (cur !== i) { cur = i; stops(); paintMap(); paintAt(s.u); } } }, h('strong', null, 'Stop ' + (i + 1)), rng('When', 'u', 0, 1, .01), rng('Closer', 'z', 1, 6, .05), rng('Turn', 'r', -45, 45, 1),
      S.length > 2 ? h('button', { type: 'button', class: 'ac-x', 'aria-label': 'Remove stop ' + (i + 1), onclick: e => { e.stopPropagation(); S.splice(i, 1); cur = Math.max(0, cur - 1); stops(); paintMap(); } }, '×') : null); })); }
  function loop(ts) { if (!pv.isConnected) return; if (playing) { if (!t0) t0 = ts; const dur = plan().n / (A.fps || 8), u = ((ts - t0) / 1000) / dur; if (u >= 1) { playing = false; t0 = 0; playB.textContent = '▶ Play'; scrubU = 1; } else scrubU = u; tl.value = scrubU; paintAt(scrubU); } raf = requestAnimationFrame(loop); }
  tl.oninput = () => { playing = false; playB.textContent = '▶ Play'; scrubU = +tl.value; paintAt(scrubU); };
  const playB = h('button', { type: 'button', class: 'primary', onclick: () => { if (calm) { scrubU = 1; tl.value = 1; return paintAt(1); } playing = !playing; t0 = 0; playB.textContent = playing ? 'Pause' : '▶ Play'; } }, '▶ Play');
  const presets = h('div', { class: 'ac-presets', role: 'group', 'aria-label': 'Camera moves' }, CAM_PRESETS.map(([id, name, st]) => h('button', { type: 'button', onclick: () => { cam.stops = JSON.parse(JSON.stringify(st)); cur = 0; stops(); paintMap(); paintAt(0); } }, name)));
  const len = h('input', { type: 'range', min: .5, max: 20, step: .5, value: cam.len, 'aria-label': 'Length of the camera move in seconds', oninput: e => { cam.len = +e.target.value; lenOut.textContent = cam.len + ' s'; } }), lenOut = h('output', null, cam.len + ' s');
  ctx.modal(h('div', { class: 'ac-dlg' }, h('h3', null, 'Camera move'), h('p', { class: 'hint' }, 'Drag a camera frame on the left to choose where each stop looks. Scroll on it, or use + and −, to go closer. The camera glides between stops while your frames play' + (frames.length === 1 ? ', so even one drawing becomes a moving shot.' : '.')),
    h('div', { class: 'ac-grid' }, h('div', null, h('div', { class: 'ac-cap' }, 'Whole drawing'), map), h('div', null, h('div', { class: 'ac-cap' }, 'What the camera sees'), pv, h('div', { class: 'ac-play' }, playB, tl))),
    presets, body,
    h('div', { class: 'ac-row' }, h('button', { type: 'button', onclick: () => { const S = cam.stops.slice().sort((a, b) => a.u - b.u), a = S[S.length - 2] || S[0], b = S[S.length - 1], n = { u: +((a.u + b.u) / 2).toFixed(2), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: (a.z + b.z) / 2, r: (a.r + b.r) / 2 }; cam.stops.push(n); cur = cam.stops.length - 1; stops(); paintMap(); } }, '+ Add a stop'),
      h('label', { class: 'ac-f' }, h('span', null, 'Length'), len, lenOut), h('label', { class: 'ac-f' }, h('span', null, 'Feel'), h('select', { 'aria-label': 'How the camera moves', onchange: e => { cam.ease = e.target.value; } }, [['smooth', 'Smooth start and stop'], ['steady', 'Steady'], ['glide', 'Fast then gentle'], ['drift', 'Gentle then fast']].map(([v, n]) => h('option', { value: v, selected: cam.ease === v }, n)))),
      h('label', { class: 'ac-f' }, h('span', null, 'Hand-held'), h('input', { type: 'range', min: 0, max: 1, step: .05, value: cam.shake || 0, 'aria-label': 'Hand-held shake', oninput: e => { cam.shake = +e.target.value; } }))),
    h('div', { class: 'btns' }, A.cam ? h('button', { type: 'button', class: 'danger', onclick: () => { cancelAnimationFrame(raf); save(null); ctx.closeModal(); } }, 'Remove camera') : null, h('button', { type: 'button', onclick: () => { cancelAnimationFrame(raf); ctx.closeModal(); } }, 'Cancel'), h('button', { type: 'button', class: 'primary', onclick: () => { cancelAnimationFrame(raf); cam.on = true; save(cam); ctx.closeModal(); } }, 'Use this camera'))));
  stops(); paintMap(); paintAt(0); raf = requestAnimationFrame(loop); }
