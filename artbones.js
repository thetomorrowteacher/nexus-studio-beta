// Nexus Studio — Bone rig for Art (O-Craft 11). Give your own drawing a skeleton: drag out bones over it (a bone that starts
// at another bone's tip joins on as its child), then pose them. The drawing bends with the bones: it is laid on a fine mesh
// and every mesh point follows its nearest bones, blended where two bones meet, so elbows and knees bend smoothly instead of
// breaking. Save poses as keys and "Make frames" writes the in-between drawings into the Art timeline as ordinary frames.
// Saved on the art project as art.rig = { bones: [{ id, par, x, y, a, len, name }], keys: [{ id, name, rot: { boneId: rad }, dx, dy }] }.
// The maths (fk, weights, deform) has no DOM in it.
import { h } from './ui.js';

const uid = () => Math.random().toString(36).slice(2, 9), clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const segDist = (px, py, ax, ay, bx, by) => { const dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy || 1, t = clamp(((px - ax) * dx + (py - ay) * dy) / L, 0, 1); return Math.hypot(px - (ax + t * dx), py - (ay + t * dy)); };
const tipOf = b => [b.x + Math.cos(b.a) * b.len, b.y + Math.sin(b.a) * b.len];

// forward kinematics: posed joint, angle and tip of every bone, given a pose { rot: { id: rad }, dx, dy }
export function fk(bones, pose) { const out = {}, byId = Object.fromEntries(bones.map(b => [b.id, b])), rot = (pose && pose.rot) || {};
  const solve = b => { if (out[b.id]) return out[b.id]; const p = b.par && byId[b.par]; let jx, jy, a;
    if (p) { const P = solve(p), rp = P.a - p.a; // the child keeps its rest offset from the parent's joint, turned by the parent
      const ox = b.x - p.x, oy = b.y - p.y, c = Math.cos(rp), s = Math.sin(rp); jx = P.x + ox * c - oy * s; jy = P.y + ox * s + oy * c; a = b.a + rp + (rot[b.id] || 0); }
    else { jx = b.x + ((pose && pose.dx) || 0); jy = b.y + ((pose && pose.dy) || 0); a = b.a + (rot[b.id] || 0); }
    return (out[b.id] = { x: jx, y: jy, a, tip: [jx + Math.cos(a) * b.len, jy + Math.sin(a) * b.len] }); };
  bones.forEach(solve); return out; }
// skin weights for mesh points: the two nearest bones, blended near joints
export function weights(pts, bones) { return pts.map(([x, y]) => { const d = bones.map(b => { const [tx, ty] = tipOf(b); return [b.id, segDist(x, y, b.x, b.y, tx, ty)]; }).sort((p, q) => p[1] - q[1]).slice(0, 2);
  if (d.length < 2) return d.map(([id]) => [id, 1]); const w0 = 1 / Math.pow(d[0][1] + 4, 3), w1 = 1 / Math.pow(d[1][1] + 4, 3), s = w0 + w1; return [[d[0][0], w0 / s], [d[1][0], w1 / s]]; }); }
export function deform(pts, W, bones, P) { const M = {}; bones.forEach(b => { const p = P[b.id], r = p.a - b.a, c = Math.cos(r), s = Math.sin(r); M[b.id] = [c, s, p.x, p.y, b.x, b.y]; });
  return pts.map(([x, y], i) => { let ox = 0, oy = 0; for (const [id, w] of W[i]) { const [c, s, px, py, bx, by] = M[id], lx = x - bx, ly = y - by; ox += (px + lx * c - ly * s) * w; oy += (py + lx * s + ly * c) * w; } return [ox, oy]; }); }
// draw the image triangle (s = source corners) onto the destination triangle (d)
function tri(g, im, s, d) { const [u0, v0, u1, v1, u2, v2] = s, [x0, y0, x1, y1, x2, y2] = d, den = u0 * (v1 - v2) - u1 * (v0 - v2) + u2 * (v0 - v1); if (Math.abs(den) < 1e-9) return;
  const a = (x0 * (v1 - v2) - x1 * (v0 - v2) + x2 * (v0 - v1)) / den, b = (y0 * (v1 - v2) - y1 * (v0 - v2) + y2 * (v0 - v1)) / den, c = (u0 * (x1 - x2) - u1 * (x0 - x2) + u2 * (x0 - x1)) / den, dd = (u0 * (y1 - y2) - u1 * (y0 - y2) + u2 * (y0 - y1)) / den,
    e = (u0 * (v1 * x2 - v2 * x1) - u1 * (v0 * x2 - v2 * x0) + u2 * (v0 * x1 - v1 * x0)) / den, f = (u0 * (v1 * y2 - v2 * y1) - u1 * (v0 * y2 - v2 * y0) + u2 * (v0 * y1 - v1 * y0)) / den;
  // grow the clip triangle a hair so neighbouring triangles leave no seams
  const cx = (x0 + x1 + x2) / 3, cy = (y0 + y1 + y2) / 3, gr = (x, y) => { const dx = x - cx, dy = y - cy, l = Math.hypot(dx, dy) || 1; return [x + dx / l * .7, y + dy / l * .7]; };
  g.save(); g.beginPath(); g.moveTo(...gr(x0, y0)); g.lineTo(...gr(x1, y1)); g.lineTo(...gr(x2, y2)); g.closePath(); g.clip(); g.transform(a, b, c, dd, e, f); g.drawImage(im, 0, 0); g.restore(); }

export function boneDialog(ctx, { A, W, H, frame, save, addFrames }) {
  const R = A.rig ? JSON.parse(JSON.stringify(A.rig)) : { bones: [], keys: [] };
  const S = Math.min(1, 760 / W, 430 / H), CW = Math.round(W * S), CH = Math.round(H * S), cv = h('canvas', { width: CW, height: CH, class: 'ab-cv', tabindex: 0, 'aria-label': 'Your drawing with its bones. In Build, drag to add a bone. In Pose, drag a bone to turn it.' }), g = cv.getContext('2d');
  let mode = R.bones.length ? 'pose' : 'build', pose = { rot: {}, dx: 0, dy: 0 }, selB = null, drag = null, mesh = null, playing = 0;
  // the mesh covers only where there is drawing, so empty paper does not stretch
  function buildMesh() { const N = 34, cw = W / N, rows = Math.ceil(H / cw), px = frame.getContext('2d').getImageData(0, 0, W, H).data, pts = [], idx = (i, j) => j * (N + 1) + i, tris = [];
    for (let j = 0; j <= rows; j++) for (let i = 0; i <= N; i++) pts.push([Math.min(W, i * cw), Math.min(H, j * cw)]);
    const inkIn = (x0, y0) => { for (let y = y0; y < Math.min(H, y0 + cw); y += 3) for (let x = x0; x < Math.min(W, x0 + cw); x += 3) if (px[((y | 0) * W + (x | 0)) * 4 + 3] > 8) return true; return false; };
    for (let j = 0; j < rows; j++) for (let i = 0; i < N; i++) if (inkIn(i * cw, j * cw)) { tris.push([idx(i, j), idx(i + 1, j), idx(i + 1, j + 1)], [idx(i, j), idx(i + 1, j + 1), idx(i, j + 1)]); }
    mesh = { pts, tris, W: R.bones.length ? weights(pts, R.bones) : null }; }
  const posed = p => { if (!R.bones.length) return null; if (!mesh || !mesh.W) buildMesh(); const P = fk(R.bones, p); return { P, q: deform(mesh.pts, mesh.W, R.bones, P) }; };
  function renderPose(gg, p, k = 1, ink = false) { gg.save(); gg.scale(k, k); const r = posed(p); if (!r) gg.drawImage(frame, 0, 0); else for (const t of mesh.tris) { const s = t.flatMap(i => mesh.pts[i]), d = t.flatMap(i => r.q[i]); tri(gg, frame, s, d); } gg.restore(); return r; }
  function draw() { g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, CW, CH); g.fillStyle = '#fff'; g.fillRect(0, 0, CW, CH);
    const r = mode === 'build' ? (g.save(), g.scale(S, S), g.drawImage(frame, 0, 0), g.restore(), null) : renderPose(g, pose, S);
    const P = r ? r.P : fk(R.bones, { rot: {} });
    R.bones.forEach(b => { const p = P[b.id], [tx, ty] = p.tip, on = b.id === selB; g.save(); g.scale(S, S); g.lineWidth = 2 / S; const nx = -Math.sin(p.a), ny = Math.cos(p.a), wd = Math.min(14, b.len * .18);
      g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(p.x + Math.cos(p.a) * wd + nx * wd, p.y + Math.sin(p.a) * wd + ny * wd); g.lineTo(tx, ty); g.lineTo(p.x + Math.cos(p.a) * wd - nx * wd, p.y + Math.sin(p.a) * wd - ny * wd); g.closePath();
      g.fillStyle = on ? 'rgba(64,224,255,.55)' : 'rgba(240,75,224,.35)'; g.fill(); g.strokeStyle = on ? '#40e0ff' : '#f04be0'; g.stroke(); g.fillStyle = '#fff'; g.beginPath(); g.arc(p.x, p.y, 5 / S, 0, 7); g.fill(); g.stroke(); g.beginPath(); g.arc(tx, ty, 3.5 / S, 0, 7); g.fill(); g.restore(); });
    if (drag && drag.kind === 'new') { g.save(); g.scale(S, S); g.strokeStyle = '#40e0ff'; g.lineWidth = 3 / S; g.setLineDash([6 / S, 4 / S]); g.beginPath(); g.moveTo(drag.x0, drag.y0); g.lineTo(drag.x1, drag.y1); g.stroke(); g.restore(); } }
  const at = e => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * W, (e.clientY - r.top) / r.height * H]; };
  const nearBone = (x, y, P) => { let best = null, bd = 18 / S; R.bones.forEach(b => { const p = P[b.id], d = segDist(x, y, p.x, p.y, p.tip[0], p.tip[1]); if (d < bd) { bd = d; best = b; } }); return best; };
  cv.addEventListener('pointerdown', e => { const [x, y] = at(e); cv.setPointerCapture(e.pointerId);
    if (mode === 'build') { // start at a nearby tip to grow a chain
      let par = null, x0 = x, y0 = y; R.bones.forEach(b => { const [tx, ty] = tipOf(b); if (Math.hypot(tx - x, ty - y) < 16 / S) { par = b; x0 = tx; y0 = ty; } }); drag = { kind: 'new', par, x0, y0, x1: x, y1: y }; }
    else { const P = fk(R.bones, pose), b = nearBone(x, y, P); selB = b ? b.id : null; if (b) { const p = P[b.id]; drag = { kind: b.par || !e.shiftKey ? 'turn' : 'move', b, a0: Math.atan2(y - p.y, x - p.x), r0: pose.rot[b.id] || 0, x0: x, y0: y, dx0: pose.dx, dy0: pose.dy }; } }
    draw(); side(); });
  cv.addEventListener('pointermove', e => { if (!drag) return; const [x, y] = at(e);
    if (drag.kind === 'new') { drag.x1 = x; drag.y1 = y; }
    else if (drag.kind === 'turn') { const p = fk(R.bones, pose)[drag.b.id], a = Math.atan2(y - p.y, x - p.x); pose.rot[drag.b.id] = drag.r0 + (a - drag.a0); }
    else { pose.dx = drag.dx0 + x - drag.x0; pose.dy = drag.dy0 + y - drag.y0; } draw(); });
  cv.addEventListener('pointerup', () => { if (!drag) return; if (drag.kind === 'new') { const len = Math.hypot(drag.x1 - drag.x0, drag.y1 - drag.y0); if (len > 12) { const b = { id: uid(), par: drag.par ? drag.par.id : null, x: drag.x0, y: drag.y0, a: Math.atan2(drag.y1 - drag.y0, drag.x1 - drag.x0), len, name: 'Bone ' + (R.bones.length + 1) }; R.bones.push(b); selB = b.id; mesh = null; } } drag = null; draw(); side(); });
  cv.addEventListener('keydown', e => { if (mode !== 'pose' || !selB) return; if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); pose.rot[selB] = (pose.rot[selB] || 0) + (e.key === 'ArrowLeft' ? -1 : 1) * (e.shiftKey ? .15 : .03); draw(); } });
  const modeBtns = h('div', { class: 'ab-modes', role: 'radiogroup', 'aria-label': 'Rig mode' });
  const keysBox = h('div', { class: 'ab-keys' }), info = h('div', { class: 'ab-info' }), nIn = h('input', { type: 'number', min: 1, max: 12, value: 3, 'aria-label': 'In-between frames for each step', style: 'width:56px' });
  function side() { modeBtns.replaceChildren(...[['build', '🦴 Build bones'], ['pose', '✋ Pose']].map(([m, l]) => h('button', { type: 'button', role: 'radio', 'aria-checked': String(mode === m), class: mode === m ? 'on' : '', disabled: m === 'pose' && !R.bones.length, onclick: () => { mode = m; if (m === 'pose') mesh = null; draw(); side(); } }, l)));
    const b = R.bones.find(x => x.id === selB);
    info.replaceChildren(h('p', { class: 'hint' }, mode === 'build' ? 'Drag over your drawing to add a bone, from the joint to the tip. Start a drag on a bone\'s tip to join the new bone on (shoulder → elbow → hand).' : 'Drag a bone to turn it; the drawing bends with it. Shift-drag the first bone to move the whole drawing. Arrow keys turn the chosen bone.'),
      h('p', null, R.bones.length + ' bones' + (b ? ' · chosen: ' + b.name : '')),
      b && mode === 'build' ? h('div', { class: 'btns' }, h('button', { type: 'button', onclick: () => { const kill = new Set([b.id]); let grew = true; while (grew) { grew = false; R.bones.forEach(x => { if (x.par && kill.has(x.par) && !kill.has(x.id)) { kill.add(x.id); grew = true; } }); } R.bones = R.bones.filter(x => !kill.has(x.id)); R.keys.forEach(k => kill.forEach(id => delete k.rot[id])); selB = null; mesh = null; draw(); side(); } }, 'Delete bone' + (R.bones.some(x => x.par === b.id) ? ' and its children' : ''))) : null,
      mode === 'pose' ? h('div', { class: 'btns' }, h('button', { type: 'button', onclick: () => { pose = { rot: {}, dx: 0, dy: 0 }; draw(); } }, 'Back to rest'), h('button', { type: 'button', class: 'primary', onclick: () => { R.keys.push({ id: uid(), name: 'Pose ' + (R.keys.length + 1), rot: { ...pose.rot }, dx: pose.dx, dy: pose.dy }); side(); } }, '+ Save pose as key')) : null);
    keysBox.replaceChildren(h('h4', null, 'Key poses'), R.keys.length ? h('ol', { class: 'ab-klist' }, R.keys.map((k, i) => h('li', null, h('button', { type: 'button', class: 'ab-kname', onclick: () => { mode = 'pose'; pose = { rot: { ...k.rot }, dx: k.dx || 0, dy: k.dy || 0 }; mesh = mesh && mesh.W ? mesh : null; draw(); side(); } }, k.name), h('button', { type: 'button', 'aria-label': 'Remove ' + k.name, onclick: () => { R.keys.splice(i, 1); side(); } }, '×')))) : h('p', { class: 'hint' }, 'Pose the bones, then save the pose. Two or more keys make an animation.'),
      R.keys.length >= 2 ? h('div', { class: 'ab-make' }, h('label', null, nIn, ' in-betweens per step'), h('label', { class: 'st-check' }, h('input', { type: 'checkbox', class: 'ab-back' }), 'Back to the first pose at the end'), h('div', { class: 'btns' }, h('button', { type: 'button', onclick: preview }, playing ? '■ Stop' : '▶ Preview'), h('button', { type: 'button', class: 'primary', onclick: makeFrames }, 'Make frames'))) : null); }
  const lerp = (a, b, k) => ({ rot: Object.fromEntries([...new Set([...Object.keys(a.rot), ...Object.keys(b.rot)])].map(id => [id, (a.rot[id] || 0) + ((b.rot[id] || 0) - (a.rot[id] || 0)) * k])), dx: (a.dx || 0) + ((b.dx || 0) - (a.dx || 0)) * k, dy: (a.dy || 0) + ((b.dy || 0) - (a.dy || 0)) * k });
  const ez = x => x < .5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2;
  function sequence() { const n = clamp(Math.round(+nIn.value || 3), 1, 12), ks = R.keys.slice(); if (keysBox.querySelector('.ab-back') && keysBox.querySelector('.ab-back').checked) ks.push(ks[0]); const out = [];
    for (let i = 0; i < ks.length - 1; i++) for (let s = 0; s <= n; s++) out.push(lerp(ks[i], ks[i + 1], ez(s / (n + 1))));
    if (ks[ks.length - 1] !== ks[0]) out.push(lerp(ks[ks.length - 1], ks[ks.length - 1], 0)); return out; }
  function preview() { if (playing) { clearInterval(playing); playing = 0; side(); return; } const seq = sequence(); let i = 0; mode = 'pose'; mesh = mesh && mesh.W ? mesh : null; playing = setInterval(() => { if (!cv.isConnected) { clearInterval(playing); return; } pose = seq[i % seq.length]; draw(); i++; }, 1000 / (A.fps || 8)); side(); }
  async function makeFrames() { if (playing) { clearInterval(playing); playing = 0; } const seq = sequence(); if (seq.length > 80) return ctx.toast('That makes more than 80 frames. Use fewer in-betweens.'); if (!mesh || !mesh.W) buildMesh();
    const out = seq.map(p => { const c = document.createElement('canvas'); c.width = W; c.height = H; renderPose(c.getContext('2d'), p, 1); return c.toDataURL('image/png'); });
    save(R); addFrames(out); ctx.closeModal(); ctx.toast(out.length + ' frames made from your key poses. Press Play to watch them.'); }
  ctx.modal(h('div', { class: 'ab-dlg' }, h('h3', null, 'Bone rig'), h('div', { class: 'ab-grid' }, h('div', null, modeBtns, cv), h('aside', { class: 'ab-side' }, info, keysBox)),
    h('div', { class: 'btns' }, R.bones.length ? h('button', { type: 'button', class: 'danger', onclick: async () => { if (!await ctx.confirm('Remove every bone and key pose from this drawing?', { title: 'Remove rig', ok: 'Remove' })) return; save(null); ctx.closeModal(); } }, 'Remove rig') : null,
      h('button', { type: 'button', onclick: () => { if (playing) clearInterval(playing); ctx.closeModal(); } }, 'Cancel'), h('button', { type: 'button', class: 'primary', onclick: () => { if (playing) clearInterval(playing); save(R); ctx.closeModal(); ctx.toast('Rig saved with this drawing.'); } }, 'Save rig'))));
  draw(); side(); }
