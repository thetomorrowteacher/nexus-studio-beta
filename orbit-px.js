// Nexus Studio — Orbit look, stage 5: Learn and the 2D pixel level editor (styles: orbit.css section 12).
// Markup only; nothing here changes what a lesson or a level does. Everything is hidden in Classic (html without .orbit).
//   Learn: a course meter above the lesson cards (done of total, from the same list Learn keeps), and the tutor card's
//          progress bar becomes one light per step.
//   2D editor: each tile key gets a data-kind (solid, hazard, pickup, goal, enemy, player) for its colour edge, a gap
//          after the eraser, and a readout that says what the brush paints. [ and ] step through the tiles.
const H = document.documentElement, ctx = () => window.nexus;
const on = () => H.classList.contains('orbit');
const el = (tag, attrs = {}, ...kids) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); e.append(...kids); return e; };

/* ---------- Learn ---------- */
function course() {
  document.querySelectorAll('.home-pane .home-grid').forEach(grid => {
    const cards = [...grid.querySelectorAll(':scope>.home-card')], lessons = cards.filter(c => c.querySelector(':scope>em'));
    let meter = grid.previousElementSibling && grid.previousElementSibling.classList.contains('orb-course') ? grid.previousElementSibling : null;
    if (lessons.length < 3) { if (meter) meter.remove(); return; }
    const done = lessons.filter(c => c.querySelector(':scope>em.ok')).length, n = lessons.length, key = done + '/' + n;
    if (meter && meter.dataset.k === key) return;
    if (!meter) { meter = el('div', { class: 'orb-course', role: 'img' }); grid.before(meter); }
    meter.dataset.k = key; meter.setAttribute('aria-label', done + ' of ' + n + ' lessons done');
    const r = 26, C = 2 * Math.PI * r, f = n ? done / n : 0;
    meter.innerHTML = '<span class="ring"><svg viewBox="0 0 64 64" aria-hidden="true"><circle class="trk" cx="32" cy="32" r="' + r + '"/><circle class="val" cx="32" cy="32" r="' + r + '" stroke-dasharray="' + (C * f).toFixed(1) + ' ' + C.toFixed(1) + '" transform="rotate(-90 32 32)"' + (done ? '' : ' visibility="hidden"') + '/></svg><b></b></span><span class="txt"><b></b><small></small></span><span class="cells" aria-hidden="true"></span>';
    meter.querySelector('.ring b').textContent = Math.round(f * 100) + '%';
    meter.querySelector('.txt b').textContent = done + ' of ' + n + ' lessons done';
    meter.querySelector('.txt small').textContent = done === n ? 'Every lesson finished' : 'Next: ' + ((lessons.find(c => !c.querySelector(':scope>em.ok')) || {}).querySelector?.('b')?.textContent || '').replace(/^\d+\.\s*/, '');
    const cells = meter.querySelector('.cells'); lessons.forEach(c => cells.append(el('i', { class: c.querySelector(':scope>em.ok') ? 'ok' : '' })));
  });
}
function tutorSteps() {
  const card = document.getElementById('tutor'); if (!card || card.hidden) return;
  const bar = card.querySelector('.tutor-bar'), lab = card.querySelector('.tutor-head span'), m = lab && /(\d+)\D+(\d+)/.exec(lab.textContent); if (!bar || !m) return;
  const i = +m[1], n = Math.min(+m[2], 24), fill = bar.querySelector('i'), full = fill && parseFloat(fill.style.width) >= (i / n) * 100 - .5, key = i + '/' + n + (full ? '+' : '');
  if (bar.dataset.k === key && bar.querySelector('.orb-steps')) return; bar.dataset.k = key;
  bar.querySelector('.orb-steps')?.remove(); const row = el('span', { class: 'orb-steps', 'aria-hidden': 'true' });
  for (let s = 1; s <= n; s++) row.append(el('i', { class: s < i || (s === i && full) ? 'ok' : s === i ? 'now' : '' }));
  bar.append(row);
}

/* ---------- 2D pixel editor ---------- */
let readout = null;
function palette() {
  const pal = document.getElementById('g2-palette'), g = ctx() && ctx().game2d; if (!pal || !g) return;
  const kinds = new Map(g.palette().map(t => [t.id, t.kind])); let prev = null;
  pal.querySelectorAll('button[data-tile]').forEach(b => { const id = b.dataset.tile, k = id === 'erase' ? 'erase' : (kinds.get(id) || (id.startsWith('spr:') ? 'player' : 'solid'));
    if (b.dataset.kind !== k) b.dataset.kind = k; b.classList.toggle('orb-kgap', k !== 'erase' && prev === 'erase'); prev = k; });
  const armed = g.armed(), t = armed && (armed === 'erase' ? { name: 'Eraser' } : g.palette().find(x => x.id === armed));
  if (!readout || !readout.isConnected) { readout = el('span', { class: 'orb-g2-now', role: 'status', 'aria-live': 'polite' }); }
  const cap = pal.querySelector('.g2-cap'); if (cap && readout.previousElementSibling !== cap) cap.after(readout);
  const txt = t ? (armed === 'erase' ? 'Erasing' : 'Painting: ' + t.name) : 'Pick a tile, [ ] to step';
  if (readout.textContent !== txt) { readout.textContent = txt; readout.dataset.kind = t ? (armed === 'erase' ? 'erase' : (t.kind || 'solid')) : ''; }
}
// the Orbit right panel is wider than the Classic rail the strips were sized for: end the strips where that panel starts
function fit2d() {
  const g = document.getElementById('g2'), r = document.getElementById('right'); if (!g) return;
  let v = ''; if (r && getComputedStyle(r).display !== 'none') { const q = r.getBoundingClientRect(), gq = g.getBoundingClientRect(); if (q.width && q.left < innerWidth && q.bottom > gq.top) v = Math.round(innerWidth - q.left + 8) + 'px'; }
  if (g.style.getPropertyValue('--orb-g2r') !== v) { if (v) g.style.setProperty('--orb-g2r', v); else g.style.removeProperty('--orb-g2r'); }
}
addEventListener('resize', () => { if (on()) fit2d(); });
addEventListener('keydown', e => {
  if (!on() || (e.key !== '[' && e.key !== ']') || e.ctrlKey || e.metaKey || e.altKey) return;
  const B = document.body, g = ctx() && ctx().game2d; if (!g || !B.classList.contains('mode2d') || B.classList.contains('playing') || (B.dataset.page && B.dataset.page !== 'world')) return;
  const t = e.target; if (t && t.closest && t.closest('input,textarea,select,[contenteditable="true"],[role=slider],dialog,.modal')) return;
  const ids = ['erase', ...g.palette().map(x => x.id)], i = ids.indexOf(g.armed()), n = ids.length;
  const next = ids[i < 0 ? (e.key === ']' ? 1 : n - 1) : (i + (e.key === ']' ? 1 : n - 1)) % n];
  e.preventDefault(); g.pick(next); document.querySelector('#g2-palette button[data-tile="' + CSS.escape(next) + '"]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
});

/* ---------- one observer, batched to a frame ---------- */
let q = 0; const run = () => { q = 0; if (!on()) return; try { course(); tutorSteps(); palette(); fit2d(); } catch (er) { /* markup changed under us: try on the next change */ } };
new MutationObserver(() => { if (!q) q = setTimeout(run, 40); })   /* a timer, not a frame: frames stop in a hidden tab */.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden', 'class', 'aria-pressed'] });
new MutationObserver(run).observe(H, { attributes: true, attributeFilter: ['class'] });
run();
