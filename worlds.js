// Nexus Studio — several story worlds in one project. The world being worked on is project.lore, as always; the others wait in
// project.worlds [{ id, name, lore }]. Switching swaps them, so every studio that reads project.lore follows. On Home the worlds
// orbit the current one like planets; in Story & World a chip at the top of the sidebar switches them.
import { h } from './ui.js';
import { askPrompt, popMenu } from './commands.js';

const uid = () => Math.random().toString(36).slice(2, 9);

export function initWorlds(ctx) {
  const P = () => ctx.project || {};
  const others = () => (Array.isArray(P().worlds) ? P().worlds : (P().worlds = []));
  const nameOf = L => (L && L.worldName) || 'My world';
  const sizeOf = L => ((L && L.entries) || []).length;
  const hueOf = L => { const g = L && L.genre && ctx.genre && ctx.genre.list ? ctx.genre.list().find(x => x.id === L.genre.id) : null; return (L && L.genre && L.genre.accent) || (g && g.accent) || null; };
  const current = () => ({ id: 'current', name: nameOf(P().lore), lore: P().lore });
  const list = () => [current()].concat(others());
  function changed() { ctx.bus.emit('shared-part', 'lore'); ctx.bus.emit('changed'); ctx.genre && ctx.genre.apply && ctx.genre.apply(); ctx.bus.emit('worlds'); }
  function switchTo(id) { const ws = others(), i = ws.findIndex(w => w.id === id); if (i < 0) return false; const nx = ws[i], cur = P().lore || { entries: [] };
    ws.splice(i, 1, { id: uid(), name: nameOf(cur), lore: cur }); P().lore = nx.lore || { entries: [] }; P().lore.worldName = nx.name; changed(); ctx.toast && ctx.toast('Now in ' + nx.name + '.'); return true; }
  async function create(name) { if (others().length >= 11) { ctx.toast('A project holds 12 worlds. Start a new project for more.'); return null; }
    if (name == null) name = await askPrompt(ctx, 'Name your new world', { title: 'New world', ok: 'Make it', value: 'World ' + (others().length + 2) }); if (!name || !name.trim()) return null;
    const cur = P().lore || { entries: [] }; if (!cur.worldName) cur.worldName = nameOf(cur); others().push({ id: uid(), name: cur.worldName, lore: cur }); P().lore = { entries: [], worldName: name.trim().slice(0, 40) }; changed(); return P().lore; }
  async function rename() { const v = await askPrompt(ctx, 'Rename this world', { title: 'Rename world', ok: 'Rename', value: nameOf(P().lore) }); if (!v || !v.trim()) return; P().lore = P().lore || { entries: [] }; P().lore.worldName = v.trim().slice(0, 40); changed(); }
  async function remove(id) { const ws = others(), w = ws.find(x => x.id === id); if (!w) return; if (!await ctx.confirm('Delete the world “' + w.name + '” and its ' + sizeOf(w.lore) + ' entries? You can undo with Version history on Home.', { title: 'Delete this world?', ok: 'Delete', danger: true })) return; ws.splice(ws.indexOf(w), 1); ctx.bus.emit('changed'); ctx.bus.emit('worlds'); }

  // The orbit: the current world in the middle, the others circling it.
  function orbit(o = {}) { const ws = others(), cur = P().lore, n = ws.length + 1;
    const planet = (w, i) => { const a = (i / n) * 360, hue = hueOf(w.lore); return h('li', { class: 'wo-planet', style: '--a:' + a + 'deg' + (hue ? ';--p:' + hue : '') },
      h('button', { type: 'button', class: 'wo-ball', title: 'Switch to ' + w.name, 'aria-label': 'Switch to ' + w.name + ', ' + sizeOf(w.lore) + ' entries', onclick: () => { switchTo(w.id); o.after && o.after(); } }, h('i'), h('span', null, h('b', null, w.name), h('small', null, sizeOf(w.lore) + ' entries')))); };
    const hue = hueOf(cur);
    return h('div', { class: 'wo' }, h('div', { class: 'wo-sys' }, h('div', { class: 'wo-ring', 'aria-hidden': 'true' }),
      h('button', { type: 'button', class: 'wo-core', style: hue ? '--p:' + hue : null, title: 'Open ' + nameOf(cur) + ' in Story & World', onclick: () => { o.open && o.open(); } }, h('b', null, nameOf(cur)), h('small', null, sizeOf(cur) + ' entries'), h('em', null, 'Open')),
      h('ul', { class: 'wo-planets', 'aria-label': 'Your other worlds' }, ws.map(planet), h('li', { class: 'wo-planet wo-new', style: '--a:' + (ws.length / n) * 360 + 'deg' }, h('button', { type: 'button', class: 'wo-ball', 'aria-label': 'Make a new world', onclick: async () => { if (await create()) o.after && o.after(); } }, h('i', null, '+'), h('span', null, h('b', null, 'New world')))))),
      o.compact ? null : h('p', { class: 'hint' }, 'Each world keeps its own entries, map, genre and blueprints. Click a planet to switch.'));
  }
  function homeSection(close) { return h('section', { class: 'hp-sec wo-home' }, h('div', { class: 'hp-sec-head' }, h('h2', null, 'Your worlds'), h('span', { class: 'row' }, ctx.atlas ? h('button', { type: 'button', title: 'Your world’s showcase page', onclick: () => ctx.atlas.open() }, 'Atlas page') : null, h('button', { type: 'button', onclick: rename }, 'Rename this world'))),
    orbit({ open: () => { close(); ctx.goStudio('story'); }, after: () => { ctx.homePage && ctx.homePage(); } })); }
  // The chip at the top of the Story sidebar.
  function chip() { const cur = P().lore; return h('button', { type: 'button', class: 'wo-chip', title: 'Switch worlds or make a new one', onclick: ev => popMenu(ev.currentTarget, [{ head: 'Worlds' }, { label: nameOf(cur), hint: 'You are here · ' + sizeOf(cur) + ' entries', disabled: true }].concat(others().map(w => ({ label: w.name, hint: sizeOf(w.lore) + ' entries', run: () => switchTo(w.id) })), ['-', { label: 'New world…', run: () => create() }, { label: 'Rename this world…', run: rename }], others().length ? [{ label: 'Delete another world…', run: () => popMenu(ev.target, others().map(w => ({ label: w.name, run: () => remove(w.id) })), {}) }] : [])) },
    h('i', { class: 'wo-dot', 'aria-hidden': 'true' }), h('span', null, nameOf(cur)), others().length ? h('small', null, '+' + others().length) : null); }
  ctx.worlds = { list, current, switchTo, create, rename, remove, orbit, homeSection, chip };
}
