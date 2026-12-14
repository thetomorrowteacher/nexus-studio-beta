// Nexus Studio — the shared brush engine. One place that turns pointer input into paint, so every drawing surface
// (Storyboard, Character sheets, sprites, Draw in 3D, and Art's simple pads) feels the same.
//   createBrush(canvas, { getStyle, onStrokeStart, onStrokeEnd, enabled }) -> { destroy, cancel, active }
//   getStyle() -> { preset: 'pen'|'pencil'|'marker'|'airbrush'|'eraser', color, size, erase: false|'clear'|'#fff', smooth: 0..0.9 }
// Pointer Events give pressure and tilt; coalesced events keep fast strokes smooth; predicted events are drawn on a
// throw-away overlay so the line keeps up with the pen and never ends up in the picture.
export const BRUSHES = {
  pen:      { name: 'Pen',      width: [.35, 1],  alpha: 1,   tilt: 0,  smooth: .35 },
  pencil:   { name: 'Pencil',   width: [.5, .8],  alpha: .72, tilt: 1.2, smooth: .2, grain: true },
  marker:   { name: 'Marker',   width: [.9, 1.1], alpha: .55, tilt: .4, smooth: .3, cap: 'square' },
  airbrush: { name: 'Airbrush', width: [.8, 1.6], alpha: .12, tilt: .8, smooth: .4, soft: true },
  eraser:   { name: 'Eraser',   width: [.8, 1],   alpha: 1,   tilt: 0,  smooth: .2, erase: true },
};
// A 2D context that the browser may draw straight to the screen (lower pen latency). Ask for it before any other getContext call.
export const brushContext = canvas => canvas.getContext('2d', { desynchronized: true }) || canvas.getContext('2d');
export const pressureOf = e => e.pointerType === 'pen' ? Math.max(.05, e.pressure || .5) : 1;
export const tiltOf = e => e.pointerType === 'pen' ? Math.min(1, Math.hypot(e.tiltX || 0, e.tiltY || 0) / 70) : 0;
export const coalesced = e => { try { const l = e.getCoalescedEvents && e.getCoalescedEvents(); return l && l.length ? l : [e]; } catch (x) { return [e]; } };
export const predicted = e => { try { return (e.getPredictedEvents && e.getPredictedEvents()) || []; } catch (x) { return []; } };

function segment(g, B, st, a, b) {
  const w0 = st.size * (B.width[0] + (B.width[1] - B.width[0]) * a.p) * (1 + B.tilt * a.t), w1 = st.size * (B.width[0] + (B.width[1] - B.width[0]) * b.p) * (1 + B.tilt * b.t);
  if (B.soft) {                                   // stamps of a soft dot along the way
    const d = Math.hypot(b.x - a.x, b.y - a.y), step = Math.max(1, w1 * .18), n = Math.max(1, Math.ceil(d / step));
    for (let i = 1; i <= n; i++) { const k = i / n, x = a.x + (b.x - a.x) * k, y = a.y + (b.y - a.y) * k, r = Math.max(1, (w0 + (w1 - w0) * k) / 2), gr = g.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, st.paint); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.globalAlpha = B.alpha * (.4 + .6 * b.p); g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
    return;
  }
  g.globalAlpha = B.alpha * (B.grain ? .75 + .25 * b.p : 1); g.strokeStyle = st.paint; g.lineCap = B.cap || 'round'; g.lineJoin = 'round'; g.lineWidth = Math.max(.5, (w0 + w1) / 2);
  g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x === a.x && b.y === a.y ? b.x + .01 : b.x, b.y); g.stroke();
}

export function createBrush(canvas, opt = {}) {
  const g = brushContext(canvas); let s = null, over = null, og = null;
  const style = () => { const o = (opt.getStyle && opt.getStyle()) || {}, B = BRUSHES[o.preset] || BRUSHES.pen, erase = o.erase != null ? o.erase : (B.erase ? 'clear' : false);
    return { B, size: Math.max(.5, +o.size || 4), erase, paint: typeof erase === 'string' && erase !== 'clear' ? erase : (o.color || '#111'), smooth: Math.max(0, Math.min(.9, o.smooth != null ? +o.smooth : B.smooth)) }; };
  const at = e => { const r = canvas.getBoundingClientRect(); return { x: (e.clientX - r.left) * canvas.width / (r.width || 1), y: (e.clientY - r.top) * canvas.height / (r.height || 1), p: pressureOf(e), t: tiltOf(e) }; };
  const begin = gg => { gg.save(); gg.globalCompositeOperation = s.st.erase === 'clear' ? 'destination-out' : 'source-over'; };
  function overlay() {                              // a see-through canvas on top, only for the predicted tail
    if (over || !canvas.parentNode) return; over = document.createElement('canvas'); over.width = canvas.width; over.height = canvas.height; over.setAttribute('aria-hidden', 'true');
    over.style.cssText = 'position:absolute;pointer-events:none;left:' + canvas.offsetLeft + 'px;top:' + canvas.offsetTop + 'px;width:' + canvas.offsetWidth + 'px;height:' + canvas.offsetHeight + 'px';
    canvas.parentNode.insertBefore(over, canvas.nextSibling); og = over.getContext('2d');
  }
  const dropOverlay = () => { if (over) over.remove(); over = og = null; };
  function down(e) {
    if (s || (e.button && e.button !== 0) || (opt.enabled && !opt.enabled(e))) return; e.preventDefault(); try { canvas.setPointerCapture(e.pointerId); } catch (x) { /* already released */ }
    if (opt.onStrokeStart) opt.onStrokeStart(e); const st = style(), p = at(e); s = { id: e.pointerId, st, last: p, moved: false };
    begin(g); segment(g, st.B, st, p, p); g.restore(); if (!st.erase && e.pointerType !== 'touch' && e.getPredictedEvents) overlay();
  }
  function move(e) {
    if (!s || e.pointerId !== s.id) return; const st = s.st, k = st.smooth; begin(g);
    for (const ev of coalesced(e)) { const r = at(ev), p = { x: s.last.x + (r.x - s.last.x) * (1 - k), y: s.last.y + (r.y - s.last.y) * (1 - k), p: r.p, t: r.t }; segment(g, st.B, st, s.last, p); s.last = p; s.moved = true; }
    g.restore();
    if (og) { og.clearRect(0, 0, over.width, over.height); let a = s.last; og.save(); for (const ev of predicted(e)) { const b = at(ev); segment(og, st.B, st, a, b); a = b; } og.restore(); }
  }
  function up(e) { if (!s || (e && e.pointerId !== s.id)) return; const moved = s.moved; s = null; dropOverlay(); if (opt.onStrokeEnd) opt.onStrokeEnd({ moved, cancelled: !!(e && e.type === 'pointercancel') }); }
  canvas.addEventListener('pointerdown', down); canvas.addEventListener('pointermove', move); canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
  if (!canvas.style.touchAction) canvas.style.touchAction = 'none';
  return { get active() { return !!s; }, cancel: () => { if (s) { s = null; dropOverlay(); } },
    destroy: () => { canvas.removeEventListener('pointerdown', down); canvas.removeEventListener('pointermove', move); canvas.removeEventListener('pointerup', up); canvas.removeEventListener('pointercancel', up); dropOverlay(); } };
}
