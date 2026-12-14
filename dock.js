// Nexus Studio — the floating shell. The world fills the window; tools live in a left rail, panels open from a right rail,
// and the menus fold into one button. Phones and tablets keep their own layout (mobile.js).
import { h } from './ui.js';
import { icon } from './chrome.js';
const KEY = 'nexus.dock';
const svg = d => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', 'ic'); s.innerHTML = d; return s; };
const PANELS = [
  ['left', 'assets', 'Assets: things to add to your world', () => icon('cube')],
  ['left', 'materials', 'Materials: colours and surfaces', () => svg('<circle cx="12" cy="12" r="8.5"/><path d="M12 3.5a8.5 8.5 0 0 0 0 17z" class="fill"/>')],
  ['left', 'outliner', 'Scene: everything in your world', () => icon('layers')],
  null,
  ['right', 'inspect', 'Inspector: change the selected object', () => icon('wrench')],
  ['right', 'animate', 'Animate: make things move over time', () => svg('<path d="M12 4l5 8-5 8-5-8z"/><path d="M3 12h2M19 12h2"/>')],
  ['right', 'world', 'World: sky, light and rules', () => icon('scene')],
  ['right', 'map', 'Build Map: plan and track your build', () => icon('map')],
  null,
  ['code', null, 'Code: blocks, JavaScript, Vibe, story and console', () => icon('blocks')],
];

export function initDock(ctx) {
  const B = document.body, { bus } = ctx, bar = document.getElementById('titlebar');
  let st = { left: true, right: false, code: false, closedRight: false }; try { st = { ...st, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch (e) { /* defaults */ }
  const tabOn = (side, tab) => !!document.querySelector(`.tabs[data-group="${side}"] button[data-tab="${tab}"].on`);
  const btns = [];
  function apply() {
    B.classList.toggle('dk-left', st.left); B.classList.toggle('dk-right', st.right); B.classList.toggle('dk-code', st.code); B.classList.remove('code-min');
    btns.forEach(([b, side, tab]) => b.setAttribute('aria-pressed', String(side === 'code' ? st.code : st[side] && tabOn(side, tab))));
    try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) { /* fine */ }
    requestAnimationFrame(() => { window.dispatchEvent(new Event('resize')); if (window.Blockly && ctx.ws) window.Blockly.svgResize(ctx.ws); });
  }
  function toggle(side, tab) {
    if (side === 'code') st.code = !st.code;
    else if (st[side] && tabOn(side, tab)) { st[side] = false; if (side === 'right') st.closedRight = true; }
    else { st[side] = true; document.querySelector(`.tabs[data-group="${side}"] button[data-tab="${tab}"]`).click(); }
    apply();
  }
  const rail = h('nav', { id: 'dock-rail', 'aria-label': 'Panels' }, PANELS.map(p => { if (!p) return h('hr');
    const [side, tab, tip, ic] = p, b = h('button', { title: tip, 'aria-label': tip.split(':')[0], 'aria-pressed': 'false', onclick: () => toggle(side, tab) }, ic(), h('span', null, tip.split(':')[0] === 'Build Map' ? 'Map' : tip.split(':')[0])); btns.push([b, side, tab]); return b; }));
  B.append(rail);
  document.querySelectorAll('.tabs[data-group="left"],.tabs[data-group="right"]').forEach(n => n.addEventListener('click', () => setTimeout(apply)));
  // every panel gets a close button in its tab row
  [['left', 'left'], ['right', 'right'], ['bottom', 'code']].forEach(([id, side]) => { const nav = document.querySelector(`#${id} > .tabs`); if (!nav) return;
    nav.append(h('button', { class: 'icon-only dock-x', title: 'Close this panel', 'aria-label': 'Close this panel', onclick: e => { e.stopPropagation(); st[side] = false; if (side === 'right') st.closedRight = true; apply(); } }, icon('close'))); });
  // the menus fold into one button
  const menus = h('div', { id: 'menus' }), mb = h('button', { id: 'btn-menu', class: 'icon-only', title: 'Menu: File, Edit, View, Add and more', 'aria-label': 'Menu', 'aria-expanded': 'false', onclick: e => { e.stopPropagation(); const o = !menus.classList.contains('open'); if (o) menus.style.left = Math.max(0, Math.min(mb.offsetLeft, (mb.offsetParent ? mb.offsetParent.clientWidth : innerWidth) - 200)) + 'px'; menus.classList.toggle('open', o); mb.setAttribute('aria-expanded', String(o)); } },
    icon('menu'));
  const first = bar.querySelector('.menu'); if (first) { first.before(mb, menus); bar.querySelectorAll(':scope > .menu').forEach(m => menus.append(m)); }
  const shut = () => { menus.classList.remove('open'); mb.setAttribute('aria-expanded', 'false'); };
  document.addEventListener('click', e => { if (!menus.contains(e.target) || e.target.closest('.menu-pop [role^="menuitem"]')) shut(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') shut(); });
  // selecting something brings up the Inspector, unless you closed it yourself
  bus.on('select', o => { if (o && !st.right && !st.closedRight && B.classList.contains('dock')) { st.right = true; apply(); } });
  // lessons point at tabs inside the panels, so keep them open while a lesson is running
  setInterval(() => { const t = document.getElementById('tutor'); if (t && !t.hidden && !(st.left && st.code)) { st.left = true; st.code = true; apply(); } }, 600);
  // the tool rail folds to one button, and on tablets it floats over the corner of the world
  const tools = document.getElementById('vp-tools'), fold = h('button', { id: 'rail-fold', onclick: () => { const on = B.classList.toggle('rail-min'); try { localStorage.setItem('nexus.rail', on ? '1' : ''); } catch (e) { /* fine */ } label(); } }, svg('<path d="M6 15l6-6 6 6"/>'));
  const label = () => { const on = B.classList.contains('rail-min'), t = on ? 'Show the build tools' : 'Hide the build tools'; fold.title = t; fold.setAttribute('aria-label', t); fold.setAttribute('aria-expanded', String(!on)); };
  try { if (localStorage.getItem('nexus.rail')) B.classList.add('rail-min'); } catch (e) { /* fine */ } label(); if (tools) tools.prepend(fold);
  const place = () => { const v = document.getElementById('viewport'); if (!v) return; const r = v.getBoundingClientRect(); B.style.setProperty('--vpx', Math.round(r.left) + 'px'); B.style.setProperty('--vpy', Math.round(r.top) + 'px'); B.style.setProperty('--vph', Math.round(r.height) + 'px'); };
  window.addEventListener('resize', () => requestAnimationFrame(place)); if (window.ResizeObserver) new ResizeObserver(place).observe(document.getElementById('viewport')); setTimeout(place, 0);
  B.classList.add('dock'); apply();
  ctx.dock = { get state() { return st; }, toggle, set: (k, v) => { st[k] = !!v; apply(); } };
}
