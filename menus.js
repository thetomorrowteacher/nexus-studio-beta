// Nexus Media Production Studio — the menu bar (File, Edit, View, Add, AI, PFLX, Help), the AI scene builder and the PFLX links.
import { h } from './ui.js';
import { ASSETS } from './assets.js';
import { SCENES } from './stories.js';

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
          h('button', { role: it[3] === undefined || it[3] === null ? 'menuitem' : 'menuitemradio', 'aria-checked': it[3] === undefined || it[3] === null ? null : String(!!it[3]), class: it[3] ? 'checked' : '', onclick: () => { set(false); it[1](); } }, h('span', null, it[0]), it[2] ? h('kbd', null, it[2]) : null)));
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
  fp.append(h('hr', { class: 'menu-sep' }), fitem('Share…', () => $('btn-share').click()), fitem('Multiplayer and cloud save…', () => ctx.collab && ctx.collab.open()), fitem('Present full screen', () => ctx.present(true)));
  $('btn-new').after(fitem('New 2D game', () => { if (sure()) ctx.start2d(); }), fitem('Open a story world…', () => ctx.home('stories')));
  const sure = () => !ctx.things().length || confirm('Start a new project? Your current world will be cleared. Save it first if you want to keep it.');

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
    ['Pre-Production: Whiteboard', () => ctx.goStudio('board')], ['Pre-Production: Storyboard', () => ctx.goStudio('storyboard')], ['Pre-Production: Story & World', () => ctx.goStudio('story')], ['Pre-Production: Character Design', () => ctx.goStudio('chars')], ['Pre-Production: Script', () => ctx.goStudio('script')], '-', ['Design Studio', () => ctx.goStudio('design')], ['Art Studio', () => ctx.goStudio('art')], ['Sound Studio', () => ctx.goStudio('sound')], ['Video Studio', () => ctx.goStudio('video')], ['Arcade', () => ctx.goStudio('arcade')], '-', ['Change scene…', () => ctx.home('scenes')], ['Present full screen', () => ctx.present(true)],
  ]);
  const add = id => () => { const o = ctx.addAsset(id); if (o) ctx.select(o); };
  menu('Add', () => S.mode2d ? [
    ['Pip, the 2D player', add('sp_hero')], ['Grass platform', add('sp_grass')], ['Brick block', add('sp_brick')], ['Cloud step', add('sp_cloudstep')], ['Spark coin', add('sp_coin')], ['Spikes', add('sp_spike')], ['Finish flag', add('sp_flag')], '-',
    ['Tree', add('sp_tree')], ['Cloud', add('sp_cloud')], ['Sign with words', add('sign')], '-', ['Import files…', tool('btn-import')],
  ] : [
    ['Player start', add('player')], ['Character', add('person')], ['Floor', add('floor')], ['Wall', add('wall')], ['Coin', add('coin')], ['Goal flag', add('flag')], '-',
    ['Sign with words', add('sign')], ['Light', add('pointlight')], '-', ['Sketch and pull a shape…', () => ctx.sketch.start('rect')], ['Pull selected shape…', () => ctx.sketch.pull(ctx.getSelected())], ['Measure a distance', () => ctx.sketch.start('measure')], '-', ['Scene template…', () => ctx.home('scenes')], ['Import files…', tool('btn-import')],
  ]);
  menu('AI', () => [
    ['Build a scene from my words…', aiBuild], ['Give me a project idea', aiIdea], '-',
    ['Write code in plain sentences (Vibe)', () => document.querySelector('[data-tab="vibe"]')?.click()], ['Build Map coach', () => { document.querySelector('[data-tab="map"]')?.click(); }],
  ]);
  menu('PFLX', () => { const L = links(); return [
    ['Open PFLX', go('home')], ['Open ProtoDev', go('protodev')], '-',
    ...PATHWAYS.map(([k, n]) => [k + '  ' + n, go(k), null, false]), '-',
    ['Upload a Build Map…', () => document.querySelector('[data-tab="map"]')?.click()], [Object.keys(L).length ? 'Edit PFLX links…' : 'Set up PFLX links…', editLinks],
  ]; });
  menu('Help', () => [
    ['Lessons with voice', () => ctx.home('lessons')], ['Story worlds', () => ctx.home('stories')], ['Help and shortcuts', tool('btn-help')],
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

  /* ---------- AI: describe a scene, Claude picks pieces from the library and places them ---------- */
  async function ask(prompt) {
    const s = window.claude && await window.claude.use('sample'); if (!s) throw new Error('no-ai');
    const r = await s(prompt, { modelTier: 'default', cache: false }); return (r && r.text) || '';
  }
  function aiBuild() {
    const box = h('textarea', { rows: 3, placeholder: S.mode2d ? 'A jumping game over spikes with coins in the sky' : 'A rooftop garden in a future city with a robot helper', 'aria-label': 'Describe your scene' });
    const out = h('p', { class: 'hint' }, 'Claude chooses pieces from the asset library and places them. You can move, change or delete every piece afterward.');
    const btn = h('button', { class: 'primary', onclick: run }, 'Build it');
    async function run() {
      const idea = box.value.trim(); if (!idea) return box.focus();
      btn.disabled = true; out.textContent = 'Building your scene…';
      const flat = !!S.mode2d; const pool = ASSETS.filter(a => flat ? a.id.startsWith('sp_') : !a.id.startsWith('sp_'));
      const ids = [...new Map(pool.map(a => [a.id, a.name])).entries()].map(([id, n]) => id + ' (' + n + ')').join(', ');
      const prompt = `You place objects for a student's ${flat ? '2D side-view' : '3D'} world in a classroom creative studio. The student is a beginner; keep it friendly and school-appropriate.\nStudent idea: "${idea.slice(0, 400)}"\n\nAsset ids you may use (id then name): ${ids}\n${flat ? '' : 'Scene ids: ' + SCENES.filter(s => !s.flat).map(s => s.id + ' (' + s.name + ')').join(', ') + '\n'}\nReply with ONLY JSON, no prose: {"scene": ${flat ? 'null' : '"<scene id or null>"'}, "objects": [{"id": "<asset id>", "x": number, "y": number, "z": number, "name": "<short name>"}], "tip": "<one sentence suggesting what the student could do next, without doing it for them>"}\nRules: 8 to 18 objects. x between -14 and 14. ${flat ? 'z must be 0. y is height above the ground (0 to 6). Include exactly one sp_hero near x=-10, solid platforms to stand on, some sp_coin and one sp_flag.' : 'z between -14 and 14. y is 0 unless the thing should float. Do not stack things on the same spot. Include one player near the center.'}`;
      try {
        const txt = await ask(prompt); const m = txt.match(/\{[\s\S]*\}/); const d = JSON.parse(m ? m[0] : txt);
        const list = (Array.isArray(d.objects) ? d.objects : []).filter(o => o && pool.some(a => a.id === o.id)).slice(0, 24);
        if (!list.length) throw new Error('empty');
        if (!flat && d.scene && SCENES.some(s => s.id === d.scene && !s.flat)) ctx.applyScene(d.scene, { quiet: true });
        const num = (v, lo, hi) => Math.max(lo, Math.min(hi, Number.isFinite(+v) ? +v : 0));
        let gotPlayer = ctx.things().some(o => o.userData.role === 'player'), n = 0;
        for (const o of list) { const def = pool.find(a => a.id === o.id); if (def.role === 'player') { if (gotPlayer) continue; gotPlayer = true; } const made = ctx.addAsset(o.id, { pos: [num(o.x, -14, 14), num(o.y, 0, 12) + (def.y || 0), flat ? 0 : num(o.z, -14, 14)], name: String(o.name || def.name).slice(0, 28) }); if (made) n++; }
        ctx.select(null); ctx.closeModal(); ctx.toast(n + ' pieces placed. ' + String(d.tip || 'Now make it yours.').slice(0, 160), { ms: 7000 });
      } catch (e) { btn.disabled = false; out.textContent = e.message === 'no-ai' ? 'The AI helper is not available here. Open this studio inside Claude to use it.' : 'That did not work this time. Try describing it another way, with a place and a few things in it.'; }
    }
    ctx.modal(h('div', { class: 'ai-build' }, h('h3', null, 'Build a scene from your words'), box, out, h('div', { class: 'btns' }, btn, h('button', { onclick: () => ctx.closeModal() }, 'Cancel')))); box.focus();
  }
  async function aiIdea() {
    const out = h('p', null, 'Thinking of an idea…');
    ctx.modal(h('div', { class: 'ai-build' }, h('h3', null, 'A project idea'), out, h('div', { class: 'btns' }, h('button', { class: 'primary', onclick: aiIdea }, 'Another idea'), h('button', { onclick: () => ctx.closeModal() }, 'Close'))));
    try { out.textContent = (await ask(`Suggest ONE small ${S.mode2d ? '2D game' : '3D world, story or game'} project a beginner student could build in about 30 minutes in a block-coding creative studio with characters, coins, goals, hazards, dialogue and scenes. Three short sentences: what to build, the first step, and one stretch challenge. Plain text, school-appropriate, no lists.`)).slice(0, 600); }
    catch (e) { out.textContent = 'The AI helper is not available here. Open this studio inside Claude to use it.'; }
  }
  ctx.aiBuild = aiBuild; ctx.editPflxLinks = editLinks;
}
