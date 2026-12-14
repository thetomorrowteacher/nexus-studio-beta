// Nexus Media Production Studio — phone and tablet layouts, and on-screen controls for playing by touch.
import { h } from './ui.js';

export function initMobile(ctx) {
  const { $, bus } = ctx;
  const B = document.body;
  const coarse = () => matchMedia('(pointer:coarse)').matches;
  const VIEWS = [['world', 'World'], ['assets', 'Add'], ['code', 'Code'], ['details', 'Details']];
  const nav = h('nav', { id: 'mnav', 'aria-label': 'Sections' }, VIEWS.map(([id, label]) => h('button', { 'data-view': id, onclick: () => view(id) }, label)));
  $('status').before(nav);
  function view(id) { B.dataset.view = id; nav.querySelectorAll('button').forEach(b => { const on = b.dataset.view === id; b.classList.toggle('on', on); b.setAttribute('aria-current', on ? 'page' : 'false'); }); window.dispatchEvent(new Event('resize')); }
  const drawer = h('button', { id: 'btn-details', class: 'chip', 'aria-expanded': 'false', onclick: () => { const on = B.classList.toggle('details-open'); drawer.setAttribute('aria-expanded', String(on)); } }, 'Inspector');
  $('viewport').append(drawer);

  function size() {
    const w = innerWidth, hh = innerHeight, phone = w <= 700 || (coarse() && Math.min(w, hh) < 520), tablet = !phone && (w <= 1100 || (coarse() && w <= 1400));
    if (B.classList.contains('phone') !== phone || B.classList.contains('tablet') !== tablet) { B.classList.toggle('phone', phone); B.classList.toggle('tablet', tablet); B.classList.remove('details-open'); if (phone && !B.dataset.view) view('world'); window.dispatchEvent(new Event('resize')); }
  }
  addEventListener('resize', size); size(); view(B.dataset.view || 'world');
  // on a phone, adding something or pressing Run takes you back to the world
  bus.on('op', e => { if (B.classList.contains('phone') && e && e.t === 'add') view('world'); });
  bus.on('mode', () => { if (ctx.playing && B.classList.contains('phone')) view('world'); pad.hidden = !(ctx.playing && (coarse() || B.classList.contains('phone') || B.classList.contains('tablet'))); if (pad.hidden) release(); });

  /* ---------- touch controls while playing: a stick to move, a button to jump ---------- */
  const knob = h('i'); const stick = h('div', { class: 'pad-stick', role: 'img', 'aria-label': 'Move stick' }, knob);
  const jump = h('button', { class: 'pad-jump', 'aria-label': 'Jump' }, 'Jump');
  const pad = h('div', { id: 'pad', hidden: true }, stick, jump); $('viewport').append(pad);
  const keys = () => ctx.rt.RT.keys;
  const release = () => { ['a', 'd', 'w', 's', 'space'].forEach(k => keys().delete(k)); knob.style.transform = ''; };
  const steer = e => { const r = stick.getBoundingClientRect(), dx = (e.clientX - r.left - r.width / 2) / (r.width / 2), dy = (e.clientY - r.top - r.height / 2) / (r.height / 2), l = Math.max(1, Math.hypot(dx, dy)), x = dx / l, y = dy / l; knob.style.transform = `translate(${x * 30}px,${y * 30}px)`; const K = keys(); [['d', x > .35], ['a', x < -.35], ['s', y > .35], ['w', y < -.35]].forEach(([k, on]) => on ? K.add(k) : K.delete(k)); };
  stick.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); stick.setPointerCapture(e.pointerId); steer(e); });
  stick.addEventListener('pointermove', e => { if (stick.hasPointerCapture(e.pointerId)) steer(e); });
  ['pointerup', 'pointercancel'].forEach(t => stick.addEventListener(t, () => { ['a', 'd', 'w', 's'].forEach(k => keys().delete(k)); knob.style.transform = ''; }));
  jump.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); keys().add('space'); });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach(t => jump.addEventListener(t, () => keys().delete('space')));
}
