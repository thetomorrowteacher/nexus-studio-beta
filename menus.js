// Nexus Media Production Studio — the menu bar (File, Edit, View, Add, AI, PFLX, Help) and the PFLX links. AI items open B's features through ctx.ai.run.
import { h } from './ui.js';

const PATHWAYS = [['GD', 'Game Designer'], ['CC', 'Content Creator'], ['3D', '3D Modeler'], ['DA', 'Digital Artist'], ['CS', 'CS / AI'], ['SD', 'Sound Designer'], ['ID', 'Industrial Designer']];
const LINK_KEYS = [['home', 'PFLX home'], ['protodev', 'ProtoDev'], ...PATHWAYS.map(([k, n]) => [k, n + ' pathway'])];
const LK = 'nexus.pflx.links';

export function initMenus(ctx) {
  const { $, bus } = ctx;
  const S = ctx.settings;
  const bar = $('btn-file').parentElement;                         // the File menu; the new menus follow it
  const pops = [];
  const closeAll = () => pops.forEach(p => p.set(false));
  let last = bar;

  // one menu: a button and a list. items: [label, action, shortcut] | '-' | null
  function menu(label, build) {
    const btn = h('button', { class: 'menu-btn', 'aria-haspopup': 'true', 'aria-expanded': 'false' }, label);
    const pop = h('div', { class: 'menu-pop', role: 'menu', hidden: true });
    const set = open => {
      if (open) {
        pop.replaceChildren(...build().filter(Boolean).map(it => it === '-' ? h('hr', { class: 'menu-sep' }) :
          h('button', { role: it[3] === undefined || it[3] === null ? 'menuitem' : 'menuitemradio', 'aria-checked': it[3] === undefined || it[3] === null ? null : String(!!it[3]), class: it[3] ? 'checked' : '', ...(it[4] || {}), onclick: () => { set(false); it[1](); } }, h('span', null, it[0]), it[2] ? h('kbd', null, it[2]) : null)));
      }
      pop.hidden = !open; btn.setAttribute('aria-expanded', String(open));
    };
    const me = { set, btn, pop }; pops.push(me);
    btn.addEventListener('click', e => { e.stopPropagation(); const open = pop.hidden; closeAll(); if (!$('file-pop').hidden) $('btn-file').click(); set(open); if (open) pop.querySelector('button')?.focus(); });
    btn.addEventListener('mouseenter', () => { if (pop.hidden && (pops.some(p => !p.pop.hidden) || !$('file-pop').hidden)) btn.click(); });
    pop.addEventListener('keydown', e => {
      const items = [...pop.querySelectorAll('button')], i = items.indexOf(document.activeElement);
      if (e.key === 'ArrowDown') { e.preventDefault(); items[(i + 1) % items.length]?.focus(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); items[(i - 1 + items.length) % items.length]?.focus(); }
      else if (e.key === 'Escape') { e.stopPropagation(); set(false); btn.focus(); }
    });
    const wrap = h('div', { class: 'menu' }, btn, pop); last.after(wrap); last = wrap; return me;
  }
  document.addEventListener('click', e => { pops.forEach(p => { if (!p.pop.hidden && !p.pop.contains(e.target)) p.set(false); }); });
  $('btn-file').addEventListener('mouseenter', () => { if ($('file-pop').hidden && pops.some(p => !p.pop.hidden)) { closeAll(); $('btn-file').click(); } });
  $('btn-file').addEventListener('click', closeAll);

  // File gains the cloud items, so everything about a project lives in one place
  const fp = $('file-pop');
  const fitem = (label, fn) => h('button', { role: 'menuitem', onclick: fn }, h('span', null, label));
  fp.append(h('hr', { class: 'menu-sep' }), fitem('Scan a page…', () => ctx.scanner && ctx.scanner.open()), fitem('Trace a picture to vector…', () => ctx.vectorize && ctx.vectorize.open()), h('hr', { class: 'menu-sep' }), fitem('Share…', () => $('btn-share').click()), fitem('Multiplayer and cloud save…', () => ctx.collab && ctx.collab.open()), fitem('Present full screen', () => ctx.present(true)));
  $('btn-new').after(fitem('New 2D game', async () => { if (await sure()) ctx.start2d(); }), fitem('Open a story world…', () => ctx.home('stories')));
  const sure = async () => !ctx.things().length || ctx.confirm('Your current world will be cleared. Save it first if you want to keep it.', { title: 'Start a new 2D game?', ok: 'Start new game', danger: true });

  const sel = () => ctx.getSelected();
  const need = fn => () => { if (!sel()) return ctx.toast('Click an object first.'); fn(); };
  const tool = id => () => $(id).click();
  const mod = /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'Ctrl+';

  menu('Edit', () => [
    ['Undo', () => ctx.undo(), mod + 'Z'], ['Redo', () => ctx.redo(), mod + 'Y'], '-',
    ['Copy', need(() => ctx.copySel()), mod + 'C'], ['Paste', () => ctx.pasteSel(), mod + 'V'], ['Duplicate', need(() => ctx.duplicate()), mod + 'D'], ['Delete', need(() => ctx.deleteSelected()), 'Del'], '-',
    ['Select all', () => ctx.selectAll(), mod + 'A'], ['Group', need(() => ctx.groupSelection()), mod + 'G'], ['Ungroup', need(() => ctx.ungroupSelection()), mod + '⇧G'], ['Lock or unlock', need(() => ctx.toggleLock()), mod + 'L'],
  ]);
  menu('View', () => [
    ['2D mode (side view)', () => ctx.setMode2d(true), null, !!S.mode2d], ['3D mode', () => ctx.setMode2d(false), null, !S.mode2d], '-',
    ['Grid', tool('t-grid'), null, !!S.grid], ['Snap to grid', tool('t-snap'), null, !!S.snapOn], ['Zoom to selected', need(() => ctx.focus(sel())), 'F'], ['Home view', () => S.mode2d ? (ctx.settings.mode2d = false, ctx.applySettings(), ctx.setMode2d(true)) : $('v-home').click()], '-',
    ['Pre-Production: Whiteboard', () => ctx.goStudio('board')], ['Pre-Production: Storyboard', () => ctx.goStudio('storyboard')], ['Pre-Production: Story & World', () => ctx.goStudio('story')], ['Pre-Production: Character Design', () => ctx.goStudio('chars')], ['Nexus Sheets (spreadsheet)…', () => ctx.sheets && ctx.sheets.open()], ['Pre-Production: Script', () => ctx.goStudio('script')], '-', ['Design Studio', () => ctx.goStudio('design')], ['Art Studio', () => ctx.goStudio('art')], ['Sound Studio', () => ctx.goStudio('sound')], ['Video Studio', () => ctx.goStudio('video')], ['Arcade', () => ctx.goStudio('arcade')], '-', ['Change scene…', () => ctx.home('scenes')], ['Present full screen', () => ctx.present(true)],
    '-', ctx.prompts ? ['Prompt Designer…', () => ctx.prompts.open()] : null,
    '-', [ctx.theme && ctx.theme.get() === 'light' ? 'Dark theme' : 'Light theme', () => ctx.theme && ctx.theme.toggle()],
    ['Reduce motion', () => ctx.hud && ctx.hud.motion.set(!ctx.hud.motion.get()), null, !!ctx.hud && !ctx.hud.motion.get()],
    ['Low power mode', () => ctx.hud && ctx.hud.lowPower.set(!ctx.hud.lowPower.get()), null, !!ctx.hud && ctx.hud.lowPower.get()],
    ['Focus mode (hide the bars)', () => ctx.hud && ctx.hud.focus && ctx.hud.focus(), '\\'],
  ]);
  const add = id => () => { const o = ctx.addAsset(id); if (o) ctx.select(o); };
  // 2D pieces come from the 2D game kit when it is loaded; the short list below is the fallback
  const pal2d = () => { let p = null; try { p = ctx.game2d?.palette?.(); } catch (e) { p = null; } if (!Array.isArray(p) || !p.length) return null;
    const rows = []; let kind = null; for (const it of p.slice(0, 40)) { if (!it || !it.id) continue; if (kind !== null && it.kind !== kind) rows.push('-'); kind = it.kind; rows.push([String(it.name || it.id).slice(0, 40), () => { try { const o = ctx.game2d.add ? ctx.game2d.add(it.id) : ctx.addAsset(it.id); if (o && o.isObject3D) ctx.select(o); } catch (e) { ctx.toast('That piece could not be added.'); } }]); }
    return rows.length ? [...rows, '-', ['Sign with words', add('sign')], ['Import files…', tool('btn-import')]] : null; };
  menu('Add', () => S.mode2d ? pal2d() || [
    ['Pip, the 2D player', add('sp_hero')], ['Grass platform', add('sp_grass')], ['Brick block', add('sp_brick')], ['Cloud step', add('sp_cloudstep')], ['Spark coin', add('sp_coin')], ['Spikes', add('sp_spike')], ['Finish flag', add('sp_flag')], '-',
    ['Tree', add('sp_tree')], ['Cloud', add('sp_cloud')], ['Sign with words', add('sign')], '-', ['Import files…', tool('btn-import')],
  ] : [
    ['Player start', add('player')], ['Character', add('person')], ['Floor', add('floor')], ['Wall', add('wall')], ['Coin', add('coin')], ['Goal flag', add('flag')], '-',
    ['Sign with words', add('sign')], ['Light', add('pointlight')], '-', ['Sketch and pull a shape…', () => ctx.sketch.start('rect')], ['Pull selected shape…', () => ctx.sketch.pull(ctx.getSelected())], ['Measure a distance', () => ctx.sketch.start('measure')], ['Part Forge: gears, boxes, springs…', () => ctx.parts && ctx.parts.open()], ['Kit Bench: snap-together packs…', () => ctx.kitbash && ctx.kitbash.open()], '-', ['Scene template…', () => ctx.home('scenes')], ['Import files…', tool('btn-import')],
  ]);
  const aiItem = (label, id) => [label, () => ctx.ai?.run(id), null, null, { 'data-ai': id }];
  const aiMenu = menu('AI', () => [
    aiItem('Build a scene from my words…', 'world.build'), aiItem('Give me a project idea', 'world.idea'), '-',
    ['Write code in plain sentences (Vibe)', () => document.querySelector('[data-tab="vibe"]')?.click()], ['Build Map coach', () => { document.querySelector('[data-tab="map"]')?.click(); }],
  ]);
  aiMenu.btn.parentElement.dataset.ai = '';
  menu('PFLX', () => { const L = links(); return [
    ['Open PFLX', go('home')], ['Open ProtoDev', go('protodev')], '-',
    ...PATHWAYS.map(([k, n]) => [k + '  ' + n, go(k), null, false]), '-',
    ['Upload a Build Map…', () => document.querySelector('[data-tab="map"]')?.click()], [Object.keys(L).length ? 'Edit PFLX links…' : 'Set up PFLX links…', editLinks],
  ]; });
  menu('Help', () => [
    ['Lessons with voice', () => ctx.home('lessons')], ['Story worlds', () => ctx.home('stories')], ['Keyboard shortcuts', () => ctx.shortcuts && ctx.shortcuts(), '?'], ['How Nexus Studio works', () => (ctx.help ? ctx.help() : $('btn-help').click())],
  ]);

  /* ---------- 2D / 3D switch in the ribbon ---------- */
  const sw = $('t-mode'); if (sw) { sw.onclick = () => ctx.setMode2d(!S.mode2d); const sync = () => { sw.classList.toggle('on', !!S.mode2d); sw.querySelector('span').textContent = S.mode2d ? '2D' : '3D'; sw.title = S.mode2d ? 'You are in 2D. Click for 3D.' : 'You are in 3D. Click for 2D (side view).'; }; bus.on('settings', sync); sync(); }

  /* ---------- PFLX links: set once by the teacher, saved for everyone who opens this studio ---------- */
  let shared = {}, sharedBy = null;
  const uid = async () => { try { const u = window.claude && await window.claude.use('user'); return u ? await u.id() : null; } catch (e) { return null; } };
  const local = () => { try { return JSON.parse(localStorage.getItem(LK) || '{}') || {}; } catch (e) { return {}; } };
  const links = () => ({ ...shared, ...local() });
  const okUrl = u => { try { const x = new URL(u); return x.protocol === 'https:'; } catch (e) { return false; } };
  (async () => { try { const db = window.claude && await window.claude.use('db'); const s = db && await db.doc('config/pflx').get(); if (s && s.exists) { const d = s.data(); if (d && d.links) { shared = d.links; sharedBy = d.by || null; } } } catch (e) { /* links stay local */ } })();
  function go(k) { return () => { const u = links()[k]; if (u && okUrl(u)) window.open(u, '_blank', 'noopener'); else editLinks(k); }; }
  function editLinks(focus) {
    const L = links(); const inputs = {};
    const save = async () => {
      const out = {}; for (const [k] of LINK_KEYS) { const v = inputs[k].value.trim(); if (v) { if (!okUrl(v)) { inputs[k].focus(); return ctx.toast('That link needs to start with https://'); } out[k] = v; } }
      try { localStorage.setItem(LK, JSON.stringify(out)); } catch (e) { /* ignore */ }
      let cloud = false; try { const db = window.claude && await window.claude.use('db'); const me = await uid(); if (db && me && (!sharedBy || sharedBy === me)) { await db.doc('config/pflx').set({ links: out, by: me, at: Date.now() }); shared = out; sharedBy = me; cloud = true; } } catch (e) { /* no write access: kept on this device */ }
      ctx.closeModal(); ctx.toast(cloud ? 'PFLX links saved for everyone who opens this studio.' : 'PFLX links saved on this device.');
    };
    ctx.modal(h('div', { class: 'pflx' }, h('h3', null, 'PFLX links'),
      h('p', { class: 'hint' }, 'Paste the address of each PFLX page once. After that, the PFLX menu opens them in a new tab.'),
      ...LINK_KEYS.map(([k, n]) => h('label', { class: 'pflx-row' }, h('span', null, n), inputs[k] = h('input', { type: 'url', placeholder: 'https://', value: L[k] || '', spellcheck: 'false' }))),
      h('div', { class: 'btns' }, h('button', { class: 'primary', onclick: save }, 'Save links'), h('button', { onclick: () => ctx.closeModal() }, 'Cancel'))));
    if (typeof focus === 'string' && inputs[focus]) inputs[focus].focus();
  }

  ctx.aiBuild = () => ctx.ai?.run('world.build'); ctx.editPflxLinks = editLinks;
}
