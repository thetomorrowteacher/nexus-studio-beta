// Nexus Studio — Orbit look, stage 3: Design and Art (styles: orbit.css section 10). The work surfaces keep true colour:
// no tint, grid, scan lines or skin texture ever lands on an artboard or a canvas; only the chrome around them changes.
// Art:    the side panels and bars fade away while a stroke is being drawn, a brush puck (Size, Opacity, Flow knobs with big
//         touch targets) drives the brush's own sliders, and a neutral grey surround can be switched on from the puck.
// Design: the Combine actions (Unite, Cut out, Overlap, Exclude) appear at the foot of the curved tool rail when a shape is
//         selected over another one; they press the Inspector's own Combine buttons.
const D = document, H = D.documentElement, B = D.body, NS = 'http://www.w3.org/2000/svg';
const el = (t, a = {}, ...kids) => { const n = D.createElement(t); for (const [k, v] of Object.entries(a)) { if (v == null) continue; if (k === 'text') n.textContent = v; else if (k.startsWith('on')) n.addEventListener(k.slice(2), v); else n.setAttribute(k, v); } n.append(...kids.flat().filter(x => x != null)); return n; };
const sv = (t, a = {}, ...kids) => { const n = D.createElementNS(NS, t); for (const [k, v] of Object.entries(a)) n.setAttribute(k, v); n.append(...kids); return n; };
const ls = { get: k => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* private mode */ } } };
const page = () => B.dataset.page || 'world';

(async function boot() {
  let ctx = null; for (let i = 0; i < 300 && !((ctx = window.nexus) && ctx.orbit); i++) await new Promise(r => setTimeout(r, 100));
  if (!ctx || !ctx.orbit) return;
  const click = hi => ctx.orbit.click && ctx.orbit.click(hi);

  /* ---------- big knob bound to a range input (same feel as the mixer knobs, sized for touch) ---------- */
  function knob(find, label, fmt, aria) {
    const dial = el('div', { class: 'orb-dial', role: 'slider', tabindex: '0', 'aria-label': aria || label }, el('i'));
    const chip = el('span', { class: 'orb-chip', 'aria-hidden': 'true', text: '—' });
    const w = el('div', { class: 'orb-knob big' }, el('b', { text: label }), dial, chip);
    const inp = () => find(); const n = (i, k) => +i[k];
    const paint = () => { const i = inp(); if (!i) { dial.setAttribute('aria-disabled', 'true'); chip.textContent = '—'; return; }
      const v = n(i, 'value'), mn = n(i, 'min'), mx = n(i, 'max'), p = (v - mn) / ((mx - mn) || 1), a = -135 + Math.max(0, Math.min(1, p)) * 270;
      dial.removeAttribute('aria-disabled'); dial.style.setProperty('--a', a + 'deg'); dial.style.setProperty('--p', (a + 135) + 'deg');
      dial.setAttribute('aria-valuemin', mn); dial.setAttribute('aria-valuemax', mx); dial.setAttribute('aria-valuenow', v); dial.setAttribute('aria-valuetext', fmt(v)); chip.textContent = fmt(v); };
    const set = v => { const i = inp(); if (!i) return; const mn = n(i, 'min'), mx = n(i, 'max'), st = +i.step || 1; v = Math.max(mn, Math.min(mx, Math.round(v / st) * st)); const old = n(i, 'value'); if (Math.abs(v - old) < st / 2) return;
      i.value = v; i.dispatchEvent(new Event('input', { bubbles: true })); i.dispatchEvent(new Event('change', { bubbles: true })); const det = (mx - mn) / 10; if (Math.floor((v - mn) / det) !== Math.floor((old - mn) / det)) click(); paint(); };
    const span = () => { const i = inp(); return i ? n(i, 'max') - n(i, 'min') : 1; }, val = () => { const i = inp(); return i ? n(i, 'value') : 0; }, stp = () => { const i = inp(); return Math.max(i ? +i.step || 1 : 1, span() / 50); };
    // Size runs on a curve, so small brushes get fine steps and big ones move fast
    const curve = label === 'Size';
    dial.addEventListener('keydown', e => { const m = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1, PageUp: 5, PageDown: -5 }[e.key]; if (!m) return; e.preventDefault();
      set(curve ? val() * Math.pow(1.08, m * (e.shiftKey ? 3 : 1)) + Math.sign(m) : val() + m * stp() * (e.shiftKey ? 3 : 1)); });
    dial.addEventListener('wheel', e => { e.preventDefault(); const m = e.deltaY < 0 ? 1 : -1; set(curve ? val() * Math.pow(1.08, m) + m : val() + m * stp()); }, { passive: false });
    let drag = null;
    dial.addEventListener('pointerdown', e => { if (!inp() || !e.isPrimary) return; e.preventDefault(); dial.setPointerCapture(e.pointerId); dial.focus(); drag = { y: e.clientY, v0: val() }; });
    dial.addEventListener('pointermove', e => { if (!drag) return; const dy = drag.y - e.clientY; set(curve ? drag.v0 * Math.exp(dy * .015) : drag.v0 + dy * span() / 180); });
    const end = () => { drag = null; }; dial.addEventListener('pointerup', end); dial.addEventListener('pointercancel', end);
    w._paint = paint; paint(); return w;
  }

  /* ---------- Art: brush puck + grey surround + fade while drawing ---------- */
  const art = () => D.getElementById('art');
  const artIn = name => () => { const a = art(); return a && a.querySelector(`.ar-sl input[aria-label="${name}"]`); };
  let puck = null, greyB = null;
  const setGrey = v => { H.classList.toggle('orb-grey', v); ls.set('nexus.orbit.grey', v ? 'on' : 'off'); if (greyB) { greyB.setAttribute('aria-pressed', String(v)); } };
  function buildPuck() {
    greyB = el('button', { type: 'button', class: 'orb-pill', 'aria-pressed': 'false', title: 'Neutral grey around the canvas, so colours are judged against grey', onclick: () => { setGrey(!H.classList.contains('orb-grey')); click(true); } }, 'Grey surround');
    puck = el('div', { class: 'orb-puck orb-bezel', role: 'group', 'aria-label': 'Brush puck' },
      knob(artIn('Size'), 'Size', v => Math.round(v) + 'px', 'Brush size'),
      knob(artIn('Opacity'), 'Opacity', v => Math.round(v * 100) + '%', 'Brush opacity'),
      knob(artIn('Flow'), 'Flow', v => Math.round(v * 100) + '%', 'Brush flow'), greyB);
    setGrey(ls.get('nexus.orbit.grey') === 'on');
  }
  function placePuck() { const a = art(); const st = a && a.querySelector('.ar-stage'); if (!st) return; if (!puck) buildPuck(); if (puck.parentNode !== st) st.append(puck); puck.querySelectorAll('.orb-knob').forEach(k => k._paint && k._paint()); }
  let inkT = 0;
  D.addEventListener('pointerdown', e => { if (!H.classList.contains('orbit') || page() !== 'art' || !e.target.closest || !e.target.closest('#art .ar-canvas')) return; clearTimeout(inkT); H.classList.add('orb-inking'); }, true);
  const lift = () => { if (!H.classList.contains('orb-inking')) return; clearTimeout(inkT); inkT = setTimeout(() => H.classList.remove('orb-inking'), 650); };
  addEventListener('pointerup', lift, true); addEventListener('pointercancel', lift, true); addEventListener('blur', () => H.classList.remove('orb-inking'));
  // keep the puck in step when the brush changes elsewhere (keys, brush library)
  D.addEventListener('input', e => { if (puck && e.target.closest && e.target.closest('#art .ar-sl')) puck.querySelectorAll('.orb-knob').forEach(k => k._paint()); }, true);

  /* ---------- Design: Combine on the curved rail ---------- */
  const OPS = [['Unite', 'Join with the shape under it', 'M9 5a7 7 0 1 0 0 14 7 7 0 0 0 6-3.4A7 7 0 1 0 9 5Z', true],
    ['Cut out', 'Cut this shape out of the one under it', 'M9 5a7 7 0 1 0 0 14 7 7 0 0 0 4-1.3 7 7 0 0 1 0-11.4A7 7 0 0 0 9 5Z', true],
    ['Overlap', 'Keep only where the two shapes overlap', 'M12 6.3a7 7 0 0 1 0 11.4 7 7 0 0 1 0-11.4Z', true],
    ['Exclude', 'Keep everything except where they overlap', 'M9 5a7 7 0 1 0 0 14 7 7 0 0 0 3-.7 7 7 0 1 0 0-12.6A7 7 0 0 0 9 5Zm3 1.3a7 7 0 0 1 0 11.4 7 7 0 0 1 0-11.4Z', false]];
  const insp = label => { const d = D.getElementById('design'); if (!d) return null; const row = [...d.querySelectorAll('.dz-row')].find(r => (r.firstElementChild || {}).textContent === 'Combine'); return row ? [...row.querySelectorAll('button')].find(b => b.textContent.trim() === label) : null; };
  let comb = null;
  function buildComb() {
    comb = el('div', { class: 'orb-comb', role: 'group', 'aria-label': 'Combine shapes' }, OPS.map(([l, tip, d]) => {
      const b = el('button', { type: 'button', class: 'nx-tool orb-cb', title: l + ': ' + tip + ' (select a shape that sits over another)', 'aria-label': 'Combine: ' + l, onclick: () => { const r = insp(l); if (r) { r.click(); click(true); } } },
        sv('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true', class: 'ic' }, sv('circle', { cx: 9, cy: 12, r: 7, fill: 'none', stroke: 'currentColor', 'stroke-width': 1.2, opacity: .5 }), sv('circle', { cx: 15, cy: 12, r: 7, fill: 'none', stroke: 'currentColor', 'stroke-width': 1.2, opacity: .5 }), sv('path', { d, fill: 'currentColor', 'fill-rule': 'evenodd', opacity: .9 })));
      b._l = l; return b; }));
  }
  function placeComb() { const rail = D.querySelector('#nx-layer .nx-frail, .nx-frail'); if (!rail) return;
    if (page() !== 'design') { if (comb && comb.isConnected) comb.remove(); return; }
    if (!comb) buildComb(); if (comb.parentNode !== rail) { rail.append(comb); fitSoon(); }
    syncComb(); }
  // the Combine buttons make the rail longer after it was placed, and it can be placed while the studio is still opening:
  // keep a docked rail on its edge of the page area, inside it, so it never sits over the Inspector
  let fitting = false;
  function fitRail(rail) { if (fitting || !rail.isConnected || rail.classList.contains('is-drag') || page() !== 'design' || !rail.checkVisibility()) return; const st = D.querySelector('#design .nx-stage'); if (!st) return;
    const s = st.getBoundingClientRect(), b = rail.getBoundingClientRect(), pad = 12, side = rail.dataset.side; if (!b.width || !s.width || side === 'free') return;
    const clamp = (lo, hi, a, len) => len > hi - lo - 2 * pad ? lo + pad : a + len > hi - pad ? lo + (hi - lo - len) / 2 : Math.max(lo + pad, a);
    let x = b.left, y = b.top;
    if (side === 'top' || side === 'bottom') { y = side === 'top' ? s.top + pad : s.bottom - b.height - pad; x = clamp(s.left, s.right, b.left, b.width); }
    else { x = side === 'right' ? s.right - b.width - pad : s.left + pad; y = clamp(s.top, s.bottom, b.top, b.height); }
    x = Math.round(x); y = Math.round(y); if (Math.abs(x - b.left) < 1 && Math.abs(y - b.top) < 1) return;
    fitting = true; rail._x = x; rail._y = y; rail.style.transform = `translate(${x}px,${y}px)`; fitting = false; }
  const fitSoon = () => { const r = D.querySelector('.nx-frail'); if (r && comb && comb.parentNode === r) setTimeout(() => fitRail(r), 30); };
  let railSeen = null; const railMo = new MutationObserver(fitSoon);
  setInterval(() => { const r = D.querySelector('.nx-frail'); if (r && r !== railSeen) { railSeen = r; railMo.disconnect(); railMo.observe(r, { attributes: true, attributeFilter: ['style', 'data-side'] }); fitSoon(); } }, 500);
  addEventListener('resize', () => setTimeout(fitSoon, 120)); ctx.bus.on('studio', () => setTimeout(fitSoon, 400));
  function syncComb() { let any = false; comb.querySelectorAll('button').forEach(b => { b.disabled = !insp(b._l); any = any || !b.disabled; }); comb.classList.toggle('live', any); }

  /* ---------- keep up with the studios' own re-renders ---------- */
  let pend = false;
  const refresh = () => { if (pend) return; pend = true; requestAnimationFrame(() => { pend = false; if (page() === 'art') placePuck(); placeComb(); }); };
  const mo = new MutationObserver(refresh);
  [D.getElementById('nx-layer'), art(), D.getElementById('design')].forEach(r => r && mo.observe(r, { childList: true, subtree: true }));
  ctx.bus.on('studio', () => setTimeout(() => { const a = art(); if (a && !a._orbW) { a._orbW = 1; mo.observe(a, { childList: true, subtree: true }); } refresh(); }, 60));
  setInterval(() => { if (page() === 'design' && comb && comb.isConnected) syncComb(); }, 600);
  refresh();
})();
