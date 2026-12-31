// Nexus Studio — Core Pathway modules launcher.
// The modules themselves live on the Core Pathways site: each opens as a sidebar beside an embedded Nexus Studio
// and submits to PFLX for approval there. This file only lists them (academy-data.js: ids, titles, package folders,
// studios) and lets the student pick a pathway and a module. Start in PFLX is the real way in (work is saved and sent
// for approval there); Preview opens the module page directly, at a level, with nothing sent to PFLX.
// When Nexus is already running inside a Core Pathways module, the launcher hides itself.
import { h } from './ui.js';
import { icon } from './chrome.js';

const PORTAL = 'https://pflx-pathway-portal.vercel.app/';
const PFLX = 'https://www.prototypeflx.com';
const LV = [['starter', 'Starter', 'I am new to this.'], ['novice', 'Novice', 'I know a little.'], ['pro', 'Pro', 'I have made this before.']];
const STUDIO_NAME = { world: '3D & Games', design: 'Design', art: 'Art', sound: 'Sound', video: 'Video', plan: 'Pre-Production', script: 'Script', storyboard: 'Storyboard', board: 'Whiteboard', post: 'Post-Production' };
const HAS_ART = ['gd', 'cc', 'da', '3d', 'sd', 'cs'];   // pathways/*.png; Professional Entrepreneur has none yet

// true when this Nexus is the studio frame of a Core Pathways module page
export function insidePathways() {
  try {
    if (window.parent === window) return false;
    const anc = location.ancestorOrigins && location.ancestorOrigins.length ? location.ancestorOrigins[0] : document.referrer;
    return /pflx-pathway-portal|pathways?\.thetomorrowteacher\.org/i.test(String(anc || ''));
  } catch (e) { return false; }
}
export const moduleUrl = (pkg, tier) => PORTAL + 'modules/' + encodeURIComponent(pkg) + '/viewer.html' + (tier ? '?tier=' + encodeURIComponent(tier) : '');

export function initAcademy(ctx) {
  if (insidePathways()) { document.documentElement.classList.add('in-pathways'); return; }
  let A = null, loading = null;
  const load = () => A ? Promise.resolve(A) : (loading ||= import('./academy-data.js').then(m => (A = m.ACADEMY)));
  const ls = (k, v) => { try { if (v === undefined) return localStorage.getItem('nexus.acad.' + k); localStorage.setItem('nexus.acad.' + k, v); } catch (e) { return null; } return v; };
  const pwArt = p => HAS_ART.includes(p.icon) ? h('img', { src: 'pathways/' + p.icon + '.png', alt: '' }) : icon('cap');

  function launch(m, tier) {
    ls('last', m.id); ls('tier', tier);
    const a = h('a', { href: moduleUrl(m.pkg, tier), target: '_blank', rel: 'noopener' }); a.click();   // a real link, so pop-up blockers let it through
    ctx.closeModal(); ctx.toast('Preview of ' + m.t + ' is opening in a new tab. Your work there is not sent to PFLX.', { ms: 5000 });
  }

  async function catalog(filter) {
    await load(); let pw = filter || ls('pw') || A.PW[0].code, q = '';
    if (!A.PW.some(p => p.code === pw)) pw = A.PW[0].code;
    const list = h('div', { class: 'acad-cat-list' });
    const paint = () => {
      const mods = A.MODS.filter(m => m.pw === pw && (!q || m.t.toLowerCase().includes(q))), stages = [...new Set(mods.map(m => m.stage))].sort((a, b) => a - b);
      list.replaceChildren(...stages.map(s => h('section', null, h('h4', null, s === 0 ? 'Start here' : 'Step ' + (s + 1)), h('div', { class: 'acad-cat-grid' }, mods.filter(m => m.stage === s).map(m =>
        h('button', { class: 'acad-card' + (ls('last') === m.id ? ' started' : ''), onclick: () => pick(m) }, h('b', null, m.t), h('span', { class: 'acad-chips' }, h('em', null, 'Uses ' + (STUDIO_NAME[m.studio] || 'Nexus Studio')), ls('last') === m.id ? h('em', { class: 'on' }, 'Last opened') : null)))))));
      if (!stages.length) list.replaceChildren(h('p', { class: 'nx-empty' }, 'No module matches.'));
    };
    const chips = h('div', { class: 'acad-pws', role: 'tablist', 'aria-label': 'Core Pathways' }, A.PW.map(p => h('button', { role: 'tab', 'aria-selected': String(p.code === pw), class: p.code === pw ? 'on' : '', onclick: e => { pw = p.code; ls('pw', pw); chips.querySelectorAll('button').forEach(b => { b.classList.toggle('on', b === e.currentTarget); b.setAttribute('aria-selected', String(b === e.currentTarget)); }); paint(); } }, pwArt(p), p.name)));
    const search = h('input', { type: 'search', placeholder: 'Find a module', 'aria-label': 'Find a module', oninput: e => { q = e.target.value.trim().toLowerCase(); paint(); } });
    paint();
    ctx.modal(h('div', { class: 'acad-cat' }, h('div', { class: 'acad-cat-head' }, h('div', null, h('h3', null, 'Core Pathway modules'), h('p', { class: 'hint' }, 'Pick a module to see how to start it in PFLX, where your work is saved and sent for approval.')), search),
      chips, list, h('div', { class: 'btns mp-foot' }, h('button', { onclick: ctx.closeModal }, 'Close'))), { label: 'Core Pathway modules', wide: true });
  }

  // A module opened straight from its page is not linked to PFLX: progress stays in that browser and the submission
  // is never sent. So the main way in is PFLX itself; the direct page is a preview only.
  function pick(m) {
    const pw = (A.PW.find(p => p.code === m.pw) || {}).name || 'your pathway', last = ls('tier');
    const goPflx = () => { ls('last', m.id); h('a', { href: PFLX, target: '_blank', rel: 'noopener' }).click(); ctx.closeModal(); ctx.toast('PFLX is opening in a new tab. Go to Core Pathways, then ' + pw + ' → ' + m.t + '.', { ms: 7000 }); };
    ctx.modal(h('div', { class: 'acad-dlg' }, h('h3', null, m.t), h('p', { class: 'hint' }, pw + ' · uses ' + (STUDIO_NAME[m.studio] || 'Nexus Studio')),
      h('p', null, 'Open Core Pathways in PFLX, then tap ', h('b', null, pw), ' → ', h('b', null, m.t), ' to start this module.'),
      h('div', { class: 'btns' }, h('button', { class: 'primary', onclick: goPflx }, 'Start in PFLX')),
      h('details', { class: 'acad-preview' }, h('summary', null, 'Preview'),
        h('p', { class: 'hint', role: 'note' }, 'Preview only. Your work here is not sent to PFLX.'),
        h('div', { class: 'acad-levels', role: 'group', 'aria-label': 'Preview at level' }, LV.map(([k, n, d]) => h('button', { class: k === last ? 'on' : '', 'aria-label': 'Preview at ' + n + ' level. Your work here is not sent to PFLX.', onclick: () => launch(m, k) }, h('b', null, n), h('small', null, d))))),
      h('div', { class: 'btns mp-foot' }, h('button', { onclick: () => catalog(m.pw) }, 'Back'))), { label: m.t });
  }

  async function open(id, tier) { await load(); const m = A.MODS.find(x => x.id === id); if (!m) return catalog(); if (tier) return launch(m, tier); pick(m); }

  ctx.academy = { catalog, open, url: moduleUrl };
  if (ctx.addCommand) ctx.addCommand({ id: 'academy.open', label: 'Core Pathway modules: open a module', run: () => catalog() });
}
