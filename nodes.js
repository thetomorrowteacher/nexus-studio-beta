// Node graph for keyframes and automation: one curve per lane, with nodes you add, drag and delete.
// Used by the Video editor (clip motion) and the Sound studio (automation clips).
import { h } from './ui.js';
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), smooth = x => x < .5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2;
// A node is [time, value, ease]; ease says how the curve leaves it: 's' smooth, 'l' straight, 'h' hold until the next node.
export function nodeVal(a, t, def, de = 's') {
  if (!a || !a.length) return def; if (t <= a[0][0]) return a[0][1];
  for (let i = 1; i < a.length; i++) if (t <= a[i][0]) { const p = a[i - 1], q = a[i], e = p[2] || de, f = (t - p[0]) / Math.max(1e-4, q[0] - p[0]); return e === 'h' ? p[1] : p[1] + (q[1] - p[1]) * (e === 'l' ? f : smooth(f)); }
  return a[a.length - 1][1];
}
export function nodeEditor(o) {
  const H = 150, PX = 14, PY = 12, de = o.ease || 's'; let key = o.lanes[0].key, pick = -1, drag = null, W = 600, scrub = false;
  const L = () => o.lanes.find(l => l.key === key), A = () => o.get(key) || [], base = () => o.base ? o.base(key) : L().def, dur = () => Math.max(.001, o.dur());
  const X = t => PX + t / dur() * (W - PX * 2), T = x => clamp((x - PX) / (W - PX * 2), 0, 1) * dur();
  const Y = v => { const l = L(); return H - PY - (v - l.min) / (l.max - l.min) * (H - PY * 2); }, VAL = y => { const l = L(), v = l.min + clamp((H - PY - y) / (H - PY * 2), 0, 1) * (l.max - l.min); return +(Math.round(v / l.step) * l.step).toFixed(3); };
  const cv = h('canvas', { class: 'nd-cv', height: H, tabindex: 0, role: 'application', 'aria-label': 'Keyframe graph. Double-click to add a node, drag a node to move it, Delete removes the selected node, arrow keys nudge it.' }), g = cv.getContext('2d');
  const tabs = o.lanes.map(l => h('button', { role: 'tab', style: '--hue:' + (l.hue || 'var(--ac)'), title: 'Show the ' + l.label + ' curve', onclick: () => { key = l.key; pick = -1; refresh(); } }, h('i'), l.label, h('small')));
  const easeSel = h('select', { 'aria-label': 'How the curve leaves this node', title: 'How the curve leaves this node', onchange: e => { const n = A()[pick]; if (!n) return; n[2] = e.target.value; paint(); o.change && o.change(); o.commit && o.commit(); } }, [['s', 'Smooth'], ['l', 'Straight'], ['h', 'Hold']].map(([v, l]) => h('option', { value: v }, l)));
  const valIn = h('input', { type: 'number', 'aria-label': 'Value of this node', title: 'Value of this node', onchange: e => { const n = A()[pick], l = L(); if (!n) return; n[1] = clamp(+e.target.value || 0, l.min, l.max); paint(); syncBar(); o.change && o.change(); o.commit && o.commit(); } });
  const write = a => { o.set(key, a.length ? a : null); };
  const addAt = (t, v) => { const a = A().slice(), n = [+t.toFixed(3), v]; if (de !== 's') n[2] = de; const same = a.findIndex(k => Math.abs(k[0] - n[0]) < dur() * .004); if (same >= 0) a[same][1] = v; else a.push(n); a.sort((p, q) => p[0] - q[0]); write(a); pick = a.indexOf(same >= 0 ? a[same] : n); };
  const remove = () => { const a = A().slice(); if (!a[pick]) return; a.splice(pick, 1); write(a); pick = -1; refresh(); o.change && o.change(); o.commit && o.commit(); };
  const addBtn = h('button', { title: 'Add a node where the playhead is', onclick: () => { const t = o.time ? clamp(o.time(), 0, dur()) : dur() / 2; addAt(t, nodeVal(A(), t, base(), de)); refresh(); o.change && o.change(); o.commit && o.commit(); } }, 'Add node'),
    delBtn = h('button', { title: 'Delete the selected node (Delete)', onclick: remove }, 'Delete node'),
    clrBtn = h('button', { title: 'Remove every node from this curve', onclick: () => { write([]); pick = -1; refresh(); o.change && o.change(); o.commit && o.commit(); } }, 'Clear curve');
  const bar = h('div', { class: 'nd-bar' }, addBtn, delBtn, h('label', null, 'Curve', easeSel), h('label', null, 'Value', valIn), clrBtn, o.extra || null, h('span', { class: 'hint' }, o.hint || 'Double-click the graph to add a node. Drag nodes to shape the change.'));
  const el = h('div', { class: 'nd' }, o.lanes.length > 1 ? h('div', { class: 'nd-lanes', role: 'tablist', 'aria-label': 'What to animate' }, tabs) : null, h('div', { class: 'nd-main' }, bar, cv));
  function syncBar() { const n = A()[pick], l = L(); delBtn.disabled = easeSel.disabled = valIn.disabled = !n; clrBtn.disabled = !A().length; easeSel.value = n ? n[2] || de : de; valIn.min = l.min; valIn.max = l.max; valIn.step = l.step; valIn.value = n ? n[1] : ''; tabs.forEach((b, i) => { const k = o.lanes[i].key, c = (o.get(k) || []).length; b.classList.toggle('on', k === key); b.setAttribute('aria-selected', String(k === key)); b.lastChild.textContent = c ? c : ''; }); }
  function paint() {
    const r = cv.clientWidth || 600, dpr = Math.min(2, window.devicePixelRatio || 1); if (cv.width !== Math.round(r * dpr)) { cv.width = Math.round(r * dpr); cv.height = H * dpr; } W = r; g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
    const cs = getComputedStyle(cv), line = cs.getPropertyValue('--line').trim() || '#333', dim = cs.getPropertyValue('--dim').trim() || '#888', tx = cs.getPropertyValue('--tx').trim() || '#fff', l = L(), hue = (l.hue && !l.hue.startsWith('var')) ? l.hue : (cs.getPropertyValue('--ac').trim() || '#5b8def'), a = A();
    g.lineWidth = 1; g.strokeStyle = line; g.fillStyle = dim; g.font = '10px ' + (cs.getPropertyValue('--f-mono') || 'monospace'); g.beginPath();
    for (let i = 0; i <= 4; i++) { const y = Math.round(PY + i / 4 * (H - PY * 2)) + .5; g.moveTo(PX, y); g.lineTo(W - PX, y); }
    const n = Math.max(2, Math.min(12, Math.floor(W / 90))); for (let i = 0; i <= n; i++) { const x = Math.round(PX + i / n * (W - PX * 2)) + .5; g.moveTo(x, PY); g.lineTo(x, H - PY); if (o.tfmt) g.fillText(o.tfmt(i / n * dur()), Math.min(x + 3, W - 40), H - 2); } g.stroke();
    g.fillText(l.fmt ? l.fmt(l.max) : String(l.max), PX + 3, PY + 10); g.fillText(l.fmt ? l.fmt(l.min) : String(l.min), PX + 3, H - PY - 3);
    g.strokeStyle = hue; g.lineWidth = 2; g.beginPath(); for (let x = PX; x <= W - PX; x += 2) { const y = Y(nodeVal(a, T(x), base(), de)); x === PX ? g.moveTo(x, y) : g.lineTo(x, y); } if (!a.length) g.setLineDash([5, 5]); g.stroke(); g.setLineDash([]);
    a.forEach((k, i) => { const x = X(k[0]), y = Y(k[1]), s = i === pick ? 7 : 5.5; g.beginPath(); g.moveTo(x, y - s); g.lineTo(x + s, y); g.lineTo(x, y + s); g.lineTo(x - s, y); g.closePath(); g.fillStyle = i === pick ? tx : hue; g.fill(); g.lineWidth = 1.5; g.strokeStyle = i === pick ? hue : 'rgba(0,0,0,.55)'; g.stroke(); });
    if (o.time) { const t = o.time(); if (t >= 0 && t <= dur()) { const x = Math.round(X(t)) + .5; g.strokeStyle = cs.getPropertyValue('--mag').trim() || '#ff4d8d'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); } }
  }
  function refresh() { syncBar(); paint(); }
  const at = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }, hit = (x, y) => A().findIndex(k => Math.hypot(X(k[0]) - x, Y(k[1]) - y) < 11);
  cv.addEventListener('pointerdown', e => { const [x, y] = at(e), i = hit(x, y); cv.setPointerCapture(e.pointerId); cv.focus({ preventScroll: true }); if (i >= 0) { pick = i; drag = { moved: false }; } else { pick = -1; scrub = true; o.seek && o.seek(T(x)); } refresh(); });
  cv.addEventListener('pointermove', e => { const [x, y] = at(e); if (drag) { const a = A(), k = a[pick]; if (!k) return; const lo = pick ? a[pick - 1][0] + dur() * .005 : 0, hi = pick < a.length - 1 ? a[pick + 1][0] - dur() * .005 : dur(); k[0] = +clamp(T(x), lo, hi).toFixed(3); k[1] = VAL(y); drag.moved = true; refresh(); o.change && o.change(); } else if (scrub && o.seek) { o.seek(T(x)); paint(); } else cv.style.cursor = hit(x, y) >= 0 ? 'grab' : 'crosshair'; });
  const up = () => { if (drag && drag.moved && o.commit) o.commit(); drag = null; scrub = false; }; cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  cv.addEventListener('dblclick', e => { const [x, y] = at(e); if (hit(x, y) >= 0) return; addAt(T(x), VAL(y)); refresh(); o.change && o.change(); o.commit && o.commit(); });
  cv.addEventListener('keydown', e => { const a = A(), k = a[pick]; if (!k) return; const l = L(); let used = true;
    if (e.key === 'Delete' || e.key === 'Backspace') remove(); else if (e.key === 'ArrowUp') k[1] = +clamp(k[1] + l.step, l.min, l.max).toFixed(3); else if (e.key === 'ArrowDown') k[1] = +clamp(k[1] - l.step, l.min, l.max).toFixed(3);
    else if (e.key === 'ArrowLeft') k[0] = +clamp(k[0] - dur() * .01, pick ? a[pick - 1][0] + dur() * .005 : 0, dur()).toFixed(3); else if (e.key === 'ArrowRight') k[0] = +clamp(k[0] + dur() * .01, 0, pick < a.length - 1 ? a[pick + 1][0] - dur() * .005 : dur()).toFixed(3); else used = false;
    if (used) { e.preventDefault(); e.stopPropagation(); refresh(); o.change && o.change(); o.commit && o.commit(); } });
  if (window.ResizeObserver) new ResizeObserver(() => paint()).observe(cv); setTimeout(refresh, 0);
  return { el, refresh, paint, lane: k => { if (k) { key = k; pick = -1; refresh(); } return key; }, canvas: cv, x: X, y: Y };
}
