// Nexus Studio — the "plus" pack: features that close the gap with classroom 3D tools, built in Nexus's own design.
//   physics.js   objects fall, roll, bounce and get pushed (3D & Games)
//   liveplay.js  Live Play: the host presses Play and everyone in the session plays the same world as avatars
//   aichar.js    AI characters: any Character Design character can talk in the world, or be interviewed in Pre-Production
//   shots.js     camera paths (shots) that play, film into the Video studio and drop frames into the Storyboard
//   classhub.js  Class Hub: classes, assignments for any studio, turn in / take back, feedback and live observe
// This file is the one loader (index.html adds it after engine.js). It also gives the pack one place to keep its data:
//   ctx.plus.data       project-level data, saved in the project file as `plus`
//   ctx.plus.objKeys    userData keys saved per object (and so shared live through collab, which sends serializeObject)
//   ctx.plus.addBlocks  adds a block category to the Code toolbox
import { h } from './ui.js';
import { initPhysics } from './physics.js';
import { initAIChar } from './aichar.js';
import { initShots } from './shots.js';
import { initLivePlay } from './liveplay.js';
import { initClassHub } from './classhub.js';

const ctx = window.nexus;
const { bus, $ } = ctx;
document.head.append(h('style', { id: 'plus-css' }, '@import url("plus.css") layer(base);')); // in the same layer as the other legacy sheets, so hud.css wins

/* ---------- saving ---------- */
const plus = ctx.plus = { data: {}, objKeys: [], studioButtons: [] };
const ser = ctx.serializeObject, app = ctx.applyObjectData;
ctx.serializeObject = o => { const d = ser(o); for (const k of plus.objKeys) if (o.userData[k] != null) d[k] = JSON.parse(JSON.stringify(o.userData[k])); return d; };
ctx.applyObjectData = (o, d) => { app(o, d); for (const k of plus.objKeys) { if (d[k] != null) o.userData[k] = JSON.parse(JSON.stringify(d[k])); else if (k in d) delete o.userData[k]; } };
const serP = ctx.serializeProject, loadP = ctx.loadProject, newP = ctx.newProject;
ctx.serializeProject = async (o) => { const p = await serP(o); p.plus = JSON.parse(JSON.stringify(plus.data)); return p; };
ctx.loadProject = async (p, o) => { plus.data = (p && p.plus && typeof p.plus === 'object') ? JSON.parse(JSON.stringify(p.plus)) : {}; return loadP(p, o); };
ctx.newProject = (...a) => { plus.data = {}; return newP(...a); };
// the session may have been restored before this pack loaded: pick up what it saved
(function restore() {
  if (ctx.booting) return setTimeout(restore, 100);
  let p = null; try { p = JSON.parse(localStorage.getItem('nexus.autosave.v1') || 'null'); } catch (e) { p = null; }
  if (!p || !Array.isArray(p.objects)) return;
  // Other modules may already have made an empty slot (workspace, …) before this runs: fill every key that is missing or
  // still empty from the save, rather than skipping the whole restore because one key exists.
  if (p.plus && typeof p.plus === 'object') for (const [k, v] of Object.entries(p.plus)) { const cur = plus.data[k]; if (cur == null || (typeof cur === 'object' && !Object.keys(cur).length)) plus.data[k] = v; }
  for (const d of p.objects) { const o = d.nid && ctx.byNid(d.nid); if (o) for (const k of plus.objKeys) if (d[k] != null && o.userData[k] == null) o.userData[k] = d[k]; }
  bus.emit('plus-restored');
})();

/* ---------- block categories ---------- */
const COLORS = [];
plus.addBlocks = (cat, fn) => {
  const Blockly = window.Blockly, gen = ctx.blockApi.gen, Order = Blockly.JavaScript.Order || {};
  const O = { NONE: Order.NONE ?? 99, CALL: Order.FUNCTION_CALL ?? 2 };
  const types = [];
  const objOptions = extra => function () { const names = ctx.listObjectNames(); const cur = this && this.getValue ? this.getValue() : null; const l = [...extra, ...names.filter(n => !extra.includes(n))]; if (cur && !l.includes(cur)) l.push(cur); return l.length ? l.map(n => [n, n]) : [['(none)', '']]; };
  const def = (type, spec, kind, g, o = {}) => {
    const toks = spec.match(/\{[^}]+\}|\S+/g).map(t => { if (t[0] !== '{') return { w: t }; const m = /^\{(\w+):(\w+)(?:=(.*))?\}$/.exec(t); return { k: m[1], n: m[2], d: m[3] }; });
    const shadows = {};
    Blockly.Blocks[type] = { init() {
      let pend = []; const flush = inp => { pend.forEach(([f, n]) => inp.appendField(f, n)); pend = []; };
      for (const t of toks) {
        if (t.w) { pend.push([t.w]); continue; }
        if (t.k === 'num') flush(this.appendValueInput(t.n).setCheck('Number'));
        else if (t.k === 'text') flush(this.appendValueInput(t.n));
        else if (t.k === 'do') flush(this.appendStatementInput(t.n));
        else if (t.k === 'obj') pend.push([new Blockly.FieldDropdown(objOptions(['Player'])), t.n]);
        else if (t.k === 'objany') pend.push([new Blockly.FieldDropdown(objOptions(['anything', 'Player'])), t.n]);
        else if (t.k === 'dd') pend.push([new Blockly.FieldDropdown(t.d.split('|').map(x => [x, x])), t.n]);
        else if (t.k === 'dyn') pend.push([new Blockly.FieldDropdown(function () { const l = (o.options && o.options[t.n] && o.options[t.n]()) || []; const cur = this && this.getValue ? this.getValue() : null; if (cur && !l.find(x => x[1] === cur)) l.push([cur, cur]); return l.length ? l : [['(none)', '']]; }), t.n]);
      }
      if (pend.length) flush(this.appendDummyInput());
      this.setInputsInline(true); this.setColour(cat.colour);
      if (kind === 'hat') this.hat = 'cap'; else if (kind === 'value') this.setOutput(true, o.out || null); else { this.setPreviousStatement(true); this.setNextStatement(true); }
    } };
    for (const t of toks) if (t.k === 'num' || t.k === 'text') shadows[t.n] = t.k === 'num' ? { type: 'math_number', fields: { NUM: Number(t.d ?? 0) } } : { type: 'text', fields: { TEXT: t.d ?? '' } };
    gen.forBlock[type] = b => { const H = { v: n => gen.valueToCode(b, n, O.NONE) || '0', f: n => b.getFieldValue(n), s: n => gen.statementToCode(b, n), q: s => JSON.stringify(String(s)) }; const code = g(H, b); return kind === 'value' ? [code, O.CALL] : code; };
    types.push({ type, shadows });
  };
  fn(def);
  COLORS.push({ cat, types });
  refreshToolbox();
};
let tbTimer = 0;
function refreshToolbox() { clearTimeout(tbTimer); tbTimer = setTimeout(() => {
  if (!ctx.ws || !ctx.blockApi) return; const tb = ctx.blockApi.toolbox(); const at = tb.contents.findIndex(c => c.kind === 'sep');
  const cats = COLORS.map(({ cat, types }) => ({ kind: 'category', name: cat.name, colour: cat.colour, contents: types.map(t => ({ kind: 'block', type: t.type, inputs: Object.fromEntries(Object.entries(t.shadows).map(([k, s]) => [k, { shadow: s }])) })) }));
  tb.contents.splice(at < 0 ? tb.contents.length : at, 0, ...cats);
  try { ctx.ws.updateToolbox(tb); } catch (e) { console.warn('toolbox', e); }
}, 0); }

/* ---------- a button on every studio's tab bar (Class Hub, Live Play...) ---------- */
// buttons: { id, label, title, icon?, onclick, show?(here) }
const pt = ctx.pageTabs;
const addButtons = (nav, here) => { if (!nav || nav.querySelector('.plus-btns')) return; const wrap = h('span', { class: 'plus-btns' });
  for (const b of plus.studioButtons) if (!b.show || b.show(here)) { const el = h('button', { class: 'pg-plus' + (b.cls ? ' ' + b.cls : ''), 'data-plus': b.id, title: b.title || b.label, 'aria-label': b.title || b.label, onclick: e => b.onclick(e, here) }, b.label); if (b.render) b.render(el); wrap.append(el); }
  const g = nav.querySelector('.nx-global'); if (g) g.before(wrap); else nav.append(wrap); };
ctx.pageTabs = (here, idFor) => { const r = pt(here, idFor); const nav = r.nodeType === 11 ? r.querySelector('nav.pages') : r; addButtons(nav, here); return r; };
plus.addStudioButton = b => { plus.studioButtons.push(b); document.querySelectorAll('nav.pages').forEach(nav => { nav.querySelector('.plus-btns')?.remove(); const here = nav.closest('.studio,#chardesign,#board')?.id || 'world'; addButtons(nav, here); }); bus.emit('plus-buttons'); };
plus.refreshButtons = () => document.querySelectorAll('.pg-plus').forEach(el => { const b = plus.studioButtons.find(x => x.id === el.dataset.plus); if (b && b.render) b.render(el); });

/* ---------- which studio is open ---------- */
plus.currentStudio = () => { const pg = document.body.dataset.page; if (pg) return pg === 'chardesign' ? 'chars' : pg; const open = [...document.querySelectorAll('.studio:not([hidden]),#board:not([hidden])')].filter(el => !el.classList.contains('float')); const el = open[open.length - 1]; if (!el) return 'world';
  const map = { chardesign: 'chars' }; return map[el.id] || el.dataset.studio || el.id; };

initPhysics(ctx);
initAIChar(ctx);
initShots(ctx);
initLivePlay(ctx);
initClassHub(ctx);
