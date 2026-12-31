// Nexus Studio — editable motion paths for Video clips. Draw a path on the monitor, drag its points, and the clip travels
// along it while it plays (a smooth curve through the points, at an even speed), optionally turning to face the way it
// goes. Saved on the clip: mpath = { on, pts: [[x, y]…], orient, ease } with x, y as fractions of the frame from its
// centre (the same units as a clip's own position), so the path fits any video size.
import { h } from './ui.js';

const EASE = { linear: t => t, inout: t => (t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2), in: t => t * t, out: t => 1 - (1 - t) * (1 - t) };
const cl = (v, a, b) => Math.max(a, Math.min(b, v));
// A Catmull-Rom curve through the points, sampled and measured so travel is even along it.
function curve(pts, aspect) { const n = pts.length, P = i => pts[cl(i, 0, n - 1)], out = [];
  for (let i = 0; i < n - 1; i++) { const p0 = P(i - 1), p1 = P(i), p2 = P(i + 1), p3 = P(i + 2); for (let k = 0; k < 24; k++) { const t = k / 24, t2 = t * t, t3 = t2 * t;
    out.push([0, 1].map(d => .5 * (2 * p1[d] + (-p0[d] + p2[d]) * t + (2 * p0[d] - 5 * p1[d] + 4 * p2[d] - p3[d]) * t2 + (-p0[d] + 3 * p1[d] - 3 * p2[d] + p3[d]) * t3))); } }
  out.push(pts[n - 1].slice()); const len = [0]; for (let i = 1; i < out.length; i++) len.push(len[i - 1] + Math.hypot((out[i][0] - out[i - 1][0]) * aspect, out[i][1] - out[i - 1][1])); return { s: out, len, total: len[len.length - 1] || 1 }; }
function at(cv, u) { const want = cl(u, 0, 1) * cv.total; let lo = 0, hi = cv.len.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (cv.len[m] < want) lo = m; else hi = m; }
  const a = cv.s[lo], b = cv.s[hi], f = cv.len[hi] > cv.len[lo] ? (want - cv.len[lo]) / (cv.len[hi] - cv.len[lo]) : 0; return { x: a[0] + (b[0] - a[0]) * f, y: a[1] + (b[1] - a[1]) * f, dx: b[0] - a[0], dy: b[1] - a[1] }; }

export function initMotionPath(ctx) {
  const V = () => ctx.video; const cache = new WeakMap();
  const aspect = () => { const c = V() && V().canvas; return c && c.height ? c.width / c.height : 16 / 9; };
  const curveOf = mp => { const key = JSON.stringify(mp.pts) + aspect(); const hit = cache.get(mp); if (hit && hit.key === key) return hit.cv; const cv = curve(mp.pts, aspect()); cache.set(mp, { key, cv }); return cv; };
  const active = c => c && c.mpath && c.mpath.on !== false && Array.isArray(c.mpath.pts) && c.mpath.pts.length >= 2;
  function value(c, key, v, tc) { if (!active(c) || !['x', 'y', 'rot'].includes(key)) return v; const mp = c.mpath, u = (EASE[mp.ease] || EASE.linear)(c.dur > 0 ? cl(tc / c.dur, 0, 1) : 0), p = at(curveOf(mp), u);
    if (key === 'x') return p.x; if (key === 'y') return p.y; return mp.orient ? v + Math.atan2(p.dy, p.dx * aspect()) * 180 / Math.PI : v; }

  // The overlay on the monitor: the path, its points (drag to move, double-click to remove) and clicks that add points.
  let edit = null;
  function overlay(c) { stop(); const v = V(), cv = v && v.canvas; if (!cv || !cv.parentElement) return; const host = cv.parentElement; if (getComputedStyle(host).position === 'static') host.style.position = 'relative';
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); svg.setAttribute('class', 'mp-ov'); svg.setAttribute('role', 'application'); svg.setAttribute('aria-label', 'Motion path editor. Click to add a point, drag a point to move it, double-click a point to remove it.');
    const bar = h('div', { class: 'mp-bar' }, h('span', null, 'Click the picture to add points'), h('button', { type: 'button', onclick: () => { stop(); V().commit(); V().render(); refresh(); } }, 'Done'));
    host.append(svg, bar); edit = { c, svg, bar, host };
    const box = () => { const r = cv.getBoundingClientRect(), hr = host.getBoundingClientRect(); return { l: r.left - hr.left, t: r.top - hr.top, w: r.width, h: r.height }; };
    const toPx = p => { const b = box(); return [b.l + (p[0] + .5) * b.w, b.t + (p[1] + .5) * b.h]; };
    const fromEv = e => { const r = cv.getBoundingClientRect(); return [+((e.clientX - r.left) / r.width - .5).toFixed(4), +((e.clientY - r.top) / r.height - .5).toFixed(4)]; };
    const mp = () => (c.mpath = c.mpath && Array.isArray(c.mpath.pts) ? c.mpath : { on: true, pts: [], orient: false, ease: 'inout' });
    function draw() { const b = box(); svg.setAttribute('style', 'left:0;top:0;width:' + host.clientWidth + 'px;height:' + host.clientHeight + 'px'); svg.replaceChildren(); const pts = mp().pts; if (!pts.length) return;
      const ns = 'http://www.w3.org/2000/svg', path = document.createElementNS(ns, 'polyline'); path.setAttribute('class', 'mp-line');
      if (pts.length >= 2) { const cvv = curveOf(mp()); path.setAttribute('points', cvv.s.filter((_, i) => i % 3 === 0 || i === cvv.s.length - 1).map(p => toPx(p).join(',')).join(' ')); svg.append(path); }
      pts.forEach((p, i) => { const [x, y] = toPx(p), dot = document.createElementNS(ns, 'circle'); dot.setAttribute('cx', x); dot.setAttribute('cy', y); dot.setAttribute('r', i === 0 ? 9 : 7); dot.setAttribute('class', 'mp-dot' + (i === 0 ? ' first' : ''));
        dot.addEventListener('pointerdown', e => { e.stopPropagation(); dot.setPointerCapture(e.pointerId); const move = ev => { pts[i] = fromEv(ev); draw(); V().render(); }; const up = () => { dot.removeEventListener('pointermove', move); dot.removeEventListener('pointerup', up); V().commit(true); }; dot.addEventListener('pointermove', move); dot.addEventListener('pointerup', up); });
        dot.addEventListener('dblclick', e => { e.stopPropagation(); pts.splice(i, 1); draw(); V().render(); V().commit(true); }); svg.append(dot); }); void b; }
    svg.addEventListener('pointerdown', e => { if (e.target !== svg && e.target.tagName !== 'polyline') return; const pts = mp().pts; if (pts.length >= 40) return ctx.toast('A path holds 40 points.'); pts.push(fromEv(e)); draw(); V().render(); V().commit(true); });
    edit.draw = draw; addEventListener('resize', draw); draw(); }
  function stop() { if (!edit) return; edit.svg.remove(); edit.bar.remove(); removeEventListener('resize', edit.draw); edit = null; }
  let refresh = () => {};

  function tab(c) { const v = V(), mp = c.mpath, has = active(c); const wrap = h('div', { class: 'mp-tab' });
    refresh = () => { if (v.select) v.select(c); };
    wrap.append(h('p', { class: 'hint' }, 'Draw a path on the picture and this clip travels along it while it plays, at an even speed along the curve.'),
      h('div', { class: 'row' }, h('button', { type: 'button', class: 'primary', onclick: () => { if (!c.mpath) c.mpath = { on: true, pts: [], orient: false, ease: 'inout' }; overlay(c); } }, has ? 'Edit the path on the picture' : 'Draw a path'),
        mp ? h('button', { type: 'button', onclick: () => { delete c.mpath; stop(); v.commit(); v.render(); refresh(); } }, 'Remove the path') : null),
      mp ? h('div', { class: 'row' }, h('label', { class: 'st-check' }, h('input', { type: 'checkbox', checked: mp.on !== false, onchange: e => { mp.on = e.target.checked; v.commit(true); v.render(); } }), 'Follow the path'),
        h('label', { class: 'st-check' }, h('input', { type: 'checkbox', checked: !!mp.orient, onchange: e => { mp.orient = e.target.checked; v.commit(true); v.render(); } }), 'Turn to face the way it goes'),
        h('label', { class: 'wr-f' }, 'Speed', h('select', { onchange: e => { mp.ease = e.target.value; v.commit(true); v.render(); } }, [['inout', 'Start and end gently'], ['linear', 'Steady'], ['in', 'Speed up'], ['out', 'Slow down']].map(([k, n]) => h('option', { value: k, selected: (mp.ease || 'inout') === k }, n))))) : null,
      mp ? h('p', { class: 'hint' }, (mp.pts || []).length + ' points. Drag a point to move it; double-click one to remove it.') : null);
    return [wrap]; }

  // Mask tab: a shape mask, and "use the clip above as a matte".
  function maskTab(c) { const v = V(), redo = () => { v.commit(true); v.render(); v.select && v.select(c); }, live = () => { v.render(); v.commit(true); };
    const m = c.mask, mt = c.matte, num = (lab, key, min, max, step, def) => h('label', { class: 'mo-row' }, h('span', null, lab), h('input', { type: 'range', min, max, step, value: m[key] ?? def, 'aria-label': lab, oninput: e => { m[key] = +e.target.value; e.target.nextSibling.textContent = Math.round(m[key] * (max <= 1 ? 100 : 1)) + (max <= 1 ? '%' : ''); live(); } }), h('span', { class: 'st-num' }, Math.round((m[key] ?? def) * (max <= 1 ? 100 : 1)) + (max <= 1 ? '%' : '')));
    const w = h('div', { class: 'mp-tab' }, h('h4', null, 'Shape mask'), h('p', { class: 'hint' }, 'Show this clip only inside (or outside) a shape, with a soft edge if you like.'),
      h('div', { class: 'row' }, h('label', { class: 'wr-f' }, 'Shape', h('select', { onchange: e => { if (e.target.value) c.mask = Object.assign({ x: .2, y: .2, w: .6, h: .6, feather: 0 }, c.mask || {}, { shape: e.target.value }); else delete c.mask; redo(); } }, [['', 'No mask'], ['rect', 'Rectangle'], ['ellipse', 'Circle or oval']].map(([k, n]) => h('option', { value: k, selected: ((m && m.shape) || '') === k }, n))))),
      m ? [num('Left', 'x', 0, 1, .01, .2), num('Top', 'y', 0, 1, .01, .2), num('Width', 'w', .02, 1, .01, .6), num('Height', 'h', .02, 1, .01, .6), num('Soft edge', 'feather', 0, 20, .5, 0),
        h('label', { class: 'st-check' }, h('input', { type: 'checkbox', checked: !!m.invert, onchange: e => { m.invert = e.target.checked; live(); } }), 'Show outside the shape instead')] : null,
      h('h4', null, 'Track matte'), h('p', { class: 'hint' }, 'Use the clip on the track above as a stencil: this clip shows through its shape (alpha) or its bright parts (luma). The clip above is hidden while it works as the matte. Try big title text over a video.'),
      h('label', { class: 'wr-f' }, 'Matte', h('select', { onchange: e => { if (e.target.value) c.matte = { mode: e.target.value }; else delete c.matte; redo(); } }, [['', 'None'], ['alpha', 'Inside the clip above (alpha)'], ['alpha-inv', 'Outside the clip above (alpha, inverted)'], ['luma', 'Bright parts of the clip above (luma)'], ['luma-inv', 'Dark parts of the clip above (luma, inverted)']].map(([k, n]) => h('option', { value: k, selected: ((mt && mt.mode) || '') === k }, n)))),
      c.track === 'over2' ? h('p', { class: 'hint' }, 'This clip is on the top track, so there is no clip above it to use as a matte.') : null);
    return [w]; }
  (function hook() { const v = V(), m = ctx.motion; if (!v || !v.mod || !m || !m.addTab) return setTimeout(hook, 250); if (v.mod.__mp) return;
    const base = v.mod, wrapped = (c, key, val, tc, t) => value(c, key, base(c, key, val, tc, t), tc); wrapped.__mp = true; v.mod = wrapped;
    m.addTab({ id: 'mask', label: 'Mask', show: c => c && c.kind !== 'audio' && c.kind !== 'song', render: maskTab });
    m.addTab({ id: 'mpath', label: 'Path', show: c => c && c.kind !== 'audio' && c.kind !== 'song', render: tab });
    ctx.bus.on('studio', () => stop()); })();
  ctx.motionPath = { value, overlay, stop, curve, at };
}
