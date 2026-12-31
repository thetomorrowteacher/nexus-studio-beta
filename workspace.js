// Nexus Studio — workspace tools that follow you into every studio (Workstream A):
//   1. Scratchpad drawer (Alt+S): notes saved with the project, a calculator line and unit converters
//   2. Low power (the bolt in the top bar): lower pixel ratio, about 30 frames a second, decorative motion paused
//   3. Workspace layouts (Alt+L): Focus, Edit & Timeline, Review & Export, plus your own
//   4. Before/After (Alt+B in Art): ctx.compare(beforeCanvas, afterCanvas) draws a draggable wipe any studio can use
//   5. Find & Replace (Ctrl/Cmd+Shift+F): every text in the project, with a preview and one Undo
// It talks to the rest of the app through ctx only, and every call into another file is guarded.
import { icon, addIcons } from './chrome.js';

const el = (tag, a, ...kids) => { const n = document.createElement(tag); for (const [k, v] of Object.entries(a || {})) { if (v == null || v === false) continue; if (k === 'text') n.textContent = v; else if (k.startsWith('on') && typeof v === 'function') n.addEventListener(k.slice(2), v); else if (k in n && k !== 'list' && typeof v !== 'string') n[k] = v; else n.setAttribute(k, v === true ? '' : v); } n.append(...kids.flat(Infinity).filter(x => x != null && x !== false)); return n; };
const ls = { get: k => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* private mode */ } } };
const typing = t => !!t && (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable);

/* ---------- a small, safe calculator: numbers, + - * / % ^, brackets, a few functions. No eval, no Function ---------- */
const FN = { sqrt: Math.sqrt, abs: Math.abs, round: Math.round, floor: Math.floor, ceil: Math.ceil, sin: Math.sin, cos: Math.cos, tan: Math.tan, log: Math.log10, ln: Math.log, min: Math.min, max: Math.max };
export function calc(src) {
  const s = String(src).replace(/[×x]/g, m => (m === '×' ? '*' : m)).replace(/÷/g, '/').replace(/,/g, ','); let i = 0;
  const ws = () => { while (s[i] === ' ') i++; };
  const fail = m => { throw new Error(m); };
  const num = () => { ws(); const m = /^(\d+\.?\d*|\.\d+)(e[+-]?\d+)?/i.exec(s.slice(i)); if (!m) fail('Expected a number'); i += m[0].length; return parseFloat(m[0]); };
  const atom = () => { ws();
    if (s[i] === '(') { i++; const v = expr(); ws(); if (s[i] !== ')') fail('Missing )'); i++; return v; }
    if (s[i] === '-') { i++; return -power(); } if (s[i] === '+') { i++; return power(); }
    const w = /^[a-z]+/i.exec(s.slice(i)); if (w) { const name = w[0].toLowerCase(); i += w[0].length; if (name === 'pi') return Math.PI; if (name === 'e') return Math.E; const f = Object.prototype.hasOwnProperty.call(FN, name) ? FN[name] : null; if (!f) fail('Unknown word: ' + w[0]); ws(); if (s[i] !== '(') fail(name + ' needs brackets'); i++; const args = [expr()]; ws(); while (s[i] === ',') { i++; args.push(expr()); ws(); } if (s[i] !== ')') fail('Missing )'); i++; return f(...args); }
    return num(); };
  const post = () => { let v = atom(); ws(); while (s[i] === '%') { i++; v /= 100; ws(); } return v; };
  const power = () => { const b = post(); ws(); if (s[i] === '^') { i++; return Math.pow(b, power()); } return b; };
  const term = () => { let v = power(); for (;;) { ws(); if (s[i] === '*') { i++; v *= power(); } else if (s[i] === '/') { i++; v /= power(); } else return v; } };
  const expr = () => { let v = term(); for (;;) { ws(); if (s[i] === '+') { i++; v += term(); } else if (s[i] === '-') { i++; v -= term(); } else return v; } };
  if (s.length > 200) fail('Too long'); const v = expr(); ws(); if (i < s.length) fail('Did not understand “' + s.slice(i, i + 8) + '”'); if (!Number.isFinite(v)) fail('Not a number'); return v;
}
const fmt = v => { const r = Math.round(v * 1e6) / 1e6; return Math.abs(r) >= 1e9 || (r !== 0 && Math.abs(r) < 1e-4) ? v.toExponential(4) : String(r); };

function start(ctx) {
  const { bus } = ctx, B = document.body, calm = () => matchMedia('(prefers-reduced-motion:reduce)').matches || B.classList.contains('motion-off');
  addIcons({ wsLayout: 'M4 5h16v14H4zM4 10h16M10 10v9', wsCompare: 'M12 3v18M4 6h5v12H4zM15 6h5v12h-5z', wsPad: 'M6 4h12v16H6zM9 8h6M9 12h6M9 16h3' });
  const add = c => { try { ctx.addCommand && ctx.addCommand(c); } catch (e) { /* no registry */ } };
  const toast = (m, o) => { try { ctx.toast && ctx.toast(m, o); } catch (e) { /* no toast */ } };
  const layer = document.getElementById('nx-layer') || B;
  const store = () => { const P = ctx.plus && ctx.plus.data; if (!P) return null; if (!P.workspace || typeof P.workspace !== 'object') P.workspace = {}; return P.workspace; };

  /* ================= 1. Scratchpad ================= */
  let padOpen = false, padTab = ls.get('nexus.pad.tab') || 'notes', saveT = 0; const hist = [];
  const pad = el('aside', { id: 'ws-pad', class: 'nx-panel', role: 'complementary', 'aria-label': 'Scratchpad', hidden: true }), padBody = el('div', { class: 'ws-pad-body' });
  const padHandle = el('button', { id: 'ws-pad-tab', type: 'button', 'aria-label': 'Scratchpad', 'aria-expanded': 'false', 'data-tip': 'Scratchpad: notes, calculator, converter (Alt+S)', onclick: () => togglePad() }, icon('wsPad'));
  const notesGet = () => { const s = store(); return s ? String(s.notes || '') : (ls.get('nexus.pad.notes') || ''); };
  const notesSet = v => { const s = store(); if (s) { s.notes = v.slice(0, 20000); clearTimeout(saveT); saveT = setTimeout(() => bus.emit('changed'), 800); } else ls.set('nexus.pad.notes', v.slice(0, 20000)); };
  const row = (label, ...kids) => el('label', { class: 'ws-row' }, el('span', { text: label }), ...kids);
  const out = (label, value) => el('div', { class: 'ws-out' }, el('span', { text: label }), el('output', { text: value }));
  function notesView() { const ta = el('textarea', { id: 'ws-notes', 'aria-label': 'Notes for this project', placeholder: 'Jot anything: ideas, to-dos, numbers to remember. Saved with this project.', maxLength: 20000, spellcheck: true, oninput: e => notesSet(e.target.value) }); ta.value = notesGet();
    return [ta, el('div', { class: 'ws-notes-foot' }, el('p', { class: 'hint', text: 'Saved with this project. Only you and people you share the project with see it.' }), ctx.rich ? ctx.rich.formatButton(ta, { label: 'Project notes', maxLength: 20000 }) : null)]; }
  function calcView() {
    const res = el('output', { class: 'ws-calc-res', 'aria-live': 'polite', text: ' ' }), list = el('ul', { class: 'ws-calc-hist', 'aria-label': 'Earlier sums' });
    const paint = () => list.replaceChildren(...hist.slice(-6).reverse().map(([q, a]) => el('li', null, el('span', { text: q }), el('b', { text: '= ' + a }), el('button', { type: 'button', class: 'ws-mini', 'aria-label': 'Put ' + a + ' in my notes', title: 'Add to notes', onclick: () => { notesSet((notesGet() ? notesGet() + '\n' : '') + q + ' = ' + a); toast('Added to your notes.'); } }, icon('note')))));
    const inp = el('input', { id: 'ws-calc', type: 'text', inputMode: 'decimal', autocomplete: 'off', spellcheck: false, 'aria-label': 'Sum to work out', placeholder: 'Try 1920 / 16 * 9 or 15% * 240',
      oninput: () => { const q = inp.value.trim(); if (!q) { res.textContent = ' '; res.classList.remove('bad'); return; } try { res.textContent = '= ' + fmt(calc(q)); res.classList.remove('bad'); } catch (e) { res.textContent = e.message; res.classList.add('bad'); } },
      onkeydown: e => { if (e.key !== 'Enter') return; const q = inp.value.trim(); if (!q) return; try { const a = fmt(calc(q)); hist.push([q, a]); inp.value = a; res.textContent = ' '; paint(); } catch (x) { /* message already shown */ } } });
    paint(); return [row('Type a sum', inp), res, list, el('p', { class: 'hint', text: 'Press Enter to keep an answer. Works with + − × ÷ % ^, brackets, sqrt( ), round( ), pi.' })]; }
  const hex2 = n => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
  function convertView() {
    const lenOut = el('div', { class: 'ws-outs' }), tOut = el('div', { class: 'ws-outs' }), cOut = el('div', { class: 'ws-outs' });
    const lv = el('input', { type: 'number', value: '1080', step: 'any', 'aria-label': 'Length' }), lu = el('select', { 'aria-label': 'Unit' }, ['px', 'in', 'cm', 'mm'].map(u => el('option', { value: u, text: u }))), dpi = el('input', { type: 'number', value: '96', min: '1', max: '2400', 'aria-label': 'Pixels per inch' });
    const len = () => { const v = parseFloat(lv.value), d = Math.max(1, parseFloat(dpi.value) || 96); if (!Number.isFinite(v)) return lenOut.replaceChildren(el('p', { class: 'hint', text: 'Type a number.' })); const inch = { px: v / d, in: v, cm: v / 2.54, mm: v / 25.4 }[lu.value];
      lenOut.replaceChildren(...[['px', inch * d], ['in', inch], ['cm', inch * 2.54], ['mm', inch * 25.4]].filter(([u]) => u !== lu.value).map(([u, x]) => out(u, fmt(Math.round(x * 1000) / 1000)))); };
    [lv, lu, dpi].forEach(n => n.addEventListener('input', len));
    const tv = el('input', { type: 'number', value: '120', step: 'any', min: '0', 'aria-label': 'Tempo or time' }), tu = el('select', { 'aria-label': 'Unit' }, el('option', { value: 'bpm', text: 'BPM' }), el('option', { value: 'ms', text: 'ms per beat' }));
    const tempo = () => { const v = parseFloat(tv.value); if (!(v > 0)) return tOut.replaceChildren(el('p', { class: 'hint', text: 'Type a number above zero.' })); const bpm = tu.value === 'bpm' ? v : 60000 / v, beat = 60000 / bpm;
      tOut.replaceChildren(tu.value === 'bpm' ? out('1 beat', fmt(Math.round(beat * 10) / 10) + ' ms') : out('Tempo', fmt(Math.round(bpm * 100) / 100) + ' BPM'), out('1/8 note', fmt(Math.round(beat / 2 * 10) / 10) + ' ms'), out('1/16 note', fmt(Math.round(beat / 4 * 10) / 10) + ' ms'), out('1 bar (4/4)', fmt(Math.round(beat * 4) / 1000) + ' s'), out('Frames per beat at 30 fps', fmt(Math.round(beat / 1000 * 30 * 100) / 100))); };
    [tv, tu].forEach(n => n.addEventListener('input', tempo));
    const cv = el('input', { type: 'text', value: '#3de0ff', maxLength: 32, spellcheck: false, autocomplete: 'off', 'aria-label': 'Colour as hex or rgb' }), sw = el('i', { class: 'ws-swatch', 'aria-hidden': 'true' });
    const col = () => { const q = cv.value.trim(); let rgb = null; const h6 = /^#?([0-9a-f]{6})$/i.exec(q), h3 = /^#?([0-9a-f]{3})$/i.exec(q), r = /^(?:rgb\s*\()?\s*(\d{1,3})[\s,]+(\d{1,3})[\s,]+(\d{1,3})\s*\)?$/i.exec(q);
      if (h6) rgb = [0, 2, 4].map(k => parseInt(h6[1].slice(k, k + 2), 16)); else if (h3) rgb = [...h3[1]].map(c => parseInt(c + c, 16)); else if (r && r.slice(1).every(n => +n <= 255)) rgb = r.slice(1).map(Number);
      if (!rgb) { sw.style.background = 'transparent'; return cOut.replaceChildren(el('p', { class: 'hint', text: 'Type a hex like #3de0ff or rgb like 61, 224, 255.' })); }
      const hex = '#' + rgb.map(hex2).join(''), mx = Math.max(...rgb) / 255, mn = Math.min(...rgb) / 255, l = (mx + mn) / 2, d = mx - mn, [R, G, Bl] = rgb.map(x => x / 255); let hh = 0; if (d) { hh = mx === R ? ((G - Bl) / d) % 6 : mx === G ? (Bl - R) / d + 2 : (R - G) / d + 4; hh = Math.round(hh * 60); if (hh < 0) hh += 360; }
      sw.style.background = hex; cOut.replaceChildren(out('hex', hex), out('rgb', 'rgb(' + rgb.join(', ') + ')'), out('hsl', 'hsl(' + hh + ', ' + Math.round((d ? d / (1 - Math.abs(2 * l - 1)) : 0) * 100) + '%, ' + Math.round(l * 100) + '%)')); };
    cv.addEventListener('input', col); len(); tempo(); col();
    return [el('h4', { class: 'nx-eyebrow', text: 'Length' }), el('div', { class: 'ws-line' }, lv, lu, row('at', dpi, el('span', { text: 'px per inch' }))), lenOut,
      el('h4', { class: 'nx-eyebrow', text: 'Tempo' }), el('div', { class: 'ws-line' }, tv, tu), tOut, el('h4', { class: 'nx-eyebrow', text: 'Colour' }), el('div', { class: 'ws-line' }, sw, cv), cOut]; }
  const TABS = [['notes', 'Notes', notesView], ['calc', 'Calculator', calcView], ['convert', 'Convert', convertView]];
  function drawPad() {
    const tabs = el('div', { class: 'ws-tabs', role: 'tablist', 'aria-label': 'Scratchpad tools' }, TABS.map(([id, name]) => el('button', { type: 'button', role: 'tab', 'aria-selected': String(id === padTab), class: id === padTab ? 'on' : null, tabIndex: id === padTab ? 0 : -1, onclick: () => { padTab = id; ls.set('nexus.pad.tab', id); drawPad(); pad.querySelector('[role=tab].on')?.focus(); },
      onkeydown: e => { if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return; e.preventDefault(); const i = TABS.findIndex(t => t[0] === padTab); padTab = TABS[(i + (e.key === 'ArrowRight' ? 1 : -1) + TABS.length) % TABS.length][0]; ls.set('nexus.pad.tab', padTab); drawPad(); pad.querySelector('[role=tab].on')?.focus(); } }, name)));
    padBody.replaceChildren(...(TABS.find(t => t[0] === padTab) || TABS[0])[2]());
    pad.replaceChildren(el('header', { class: 'nx-head' }, el('b', { text: 'Scratchpad' }), el('kbd', { class: 'nx-kbd', text: 'Alt+S' }), el('button', { type: 'button', class: 'ws-pad-lay', 'aria-haspopup': 'menu', title: 'Workspace layouts and tools', onclick: e => layoutMenu(e.currentTarget) }, icon('wsLayout'), 'Layouts'), el('button', { type: 'button', class: 'ws-x', 'aria-label': 'Close the scratchpad', onclick: () => togglePad(false) }, icon('close'))), tabs, padBody);
  }
  function togglePad(on = !padOpen) { padOpen = !!on; padHandle.setAttribute('aria-expanded', String(padOpen)); B.classList.toggle('ws-pad-open', padOpen);
    if (padOpen) { drawPad(); pad.hidden = false; requestAnimationFrame(() => { pad.classList.add('on'); (pad.querySelector('textarea,input') || pad).focus({ preventScroll: true }); }); }
    else { pad.classList.remove('on'); const hide = () => { if (!padOpen) pad.hidden = true; }; calm() ? hide() : setTimeout(hide, 220); if (pad.contains(document.activeElement)) padHandle.focus(); } }
  pad.addEventListener('keydown', e => { if (e.key === 'Escape') { e.stopPropagation(); togglePad(false); } });
  layer.append(padHandle, pad); bus.on('project-loaded', () => { if (padOpen) drawPad(); });
  add({ id: 'scratchpad', label: 'Scratchpad: notes, calculator, converter', keys: 'Alt+S', icon: 'wsPad', run: () => togglePad() });

  /* ================= 2. Low power ================= */
  const raf0 = window.requestAnimationFrame, caf0 = window.cancelAnimationFrame; let capOn = false, lastFrame = -1e9, seq = 0; const waiting = new Map();
  // About 30 frames a second: when two frames come closer than 30 ms, callbacks wait for the next one. Whole frames are skipped
  // (never a single render), so a picture taken of the world is never empty.
  function capFrames(on) { if (on === capOn) return; capOn = on;
    if (!on) { window.requestAnimationFrame = raf0; window.cancelAnimationFrame = caf0; return; }
    window.requestAnimationFrame = cb => { const id = 'w' + (++seq); const tick = t => { if (capOn && t !== lastFrame && t - lastFrame < 30) { waiting.set(id, raf0.call(window, tick)); return; } lastFrame = t; waiting.delete(id); cb(t); }; waiting.set(id, raf0.call(window, tick)); return id; };
    window.cancelAnimationFrame = id => { if (waiting.has(id)) { caf0.call(window, waiting.get(id)); waiting.delete(id); } else caf0.call(window, id); }; }
  const isLow = () => B.classList.contains('lowfx');
  function applyLow() { const on = isLow();
    try { const r = ctx.renderer; if (r && r.setPixelRatio) { r.setPixelRatio(on ? Math.min(devicePixelRatio || 1, 1) : Math.min(devicePixelRatio || 1, 2)); dispatchEvent(new Event('resize')); } } catch (e) { /* no renderer */ }
    capFrames(on); document.querySelectorAll('[data-cmd="lowpower"]').forEach(b => { b.setAttribute('aria-pressed', String(on)); b.classList.toggle('on', on); }); }
  function setLow(on) { if (ctx.hud && ctx.hud.lowPower) ctx.hud.lowPower.set(!!on); else { B.classList.toggle('lowfx', !!on); ls.set('nexus.lowfx', on ? '1' : '0'); } applyLow(); }
  let lowWas = isLow(); new MutationObserver(() => { if (isLow() !== lowWas) { lowWas = isLow(); applyLow(); } }).observe(B, { attributes: true, attributeFilter: ['class'] });
  bus.on('studio', () => setTimeout(() => document.querySelectorAll('[data-cmd="lowpower"]').forEach(b => { b.setAttribute('aria-pressed', String(isLow())); b.classList.toggle('on', isLow()); }), 80));
  add({ id: 'lowpower', label: 'Low power mode: on or off', icon: 'bolt', run: () => { setLow(!isLow()); toast(isLow() ? 'Low power is on: softer picture, about 30 frames a second, background motion paused.' : 'Low power is off.'); } });
  applyLow();
  try { if (navigator.getBattery) navigator.getBattery().then(b => { let asked = false; const check = () => { if (asked || isLow() || b.charging || b.level > .2) return; asked = true; toast('Battery is at ' + Math.round(b.level * 100) + '%. Low power mode makes it last longer.', { ms: 9000, action: { label: 'Turn on', fn: () => setLow(true) } }); }; check(); b.addEventListener('levelchange', check); b.addEventListener('chargingchange', check); }).catch(() => {}); } catch (e) { /* no battery information here */ }

  /* ================= 3. Workspace layouts ================= */
  // A layout is which shared panels show: side lists, inspectors, the floating tool rail, the status row, the asset tray, Review.
  const PRESETS = [
    { id: 'all', name: 'Everything', side: true, inspector: true, rail: true, status: true, tray: null, review: null },
    { id: 'focus', name: 'Focus and writing', side: false, inspector: false, rail: false, status: true, tray: false, review: false },
    { id: 'edit', name: 'Edit and timeline', side: true, inspector: true, rail: true, status: true, tray: false, review: false },
    { id: 'review', name: 'Review and export', side: false, inspector: true, rail: false, status: true, tray: true, review: true }];
  const mine = () => { try { const a = JSON.parse(ls.get('nexus.layouts') || '[]'); return Array.isArray(a) ? a.filter(x => x && x.id && x.name).slice(0, 8) : []; } catch (e) { return []; } };
  const layouts = () => [...PRESETS, ...mine()]; let layoutId = ls.get('nexus.layout') || 'all';
  function applyLayout(id, quiet) { const L = layouts().find(x => x.id === id) || PRESETS[0]; layoutId = L.id; ls.set('nexus.layout', L.id);
    B.classList.toggle('ws-noside', L.side === false); B.classList.toggle('ws-noinsp', L.inspector === false); B.classList.toggle('ws-norail', L.rail === false); B.classList.toggle('ws-nostatus', L.status === false);
    try { if (L.tray != null && ctx.library && ctx.library.toggleTray && B.classList.contains('tray-open') !== L.tray) ctx.library.toggleTray(L.tray); } catch (e) { /* no tray */ }
    try { const c = ctx.review && ctx.review.comments; if (L.review != null && c && c.toggle && !!c.open !== L.review) c.toggle(L.review); } catch (e) { /* no review pack */ }
    try { if (ctx.orbit && ctx.orbit.setFloats) ctx.orbit.setFloats(L.float || {}); } catch (e) { /* no Orbit */ }
    dispatchEvent(new Event('resize')); if (!quiet) toast('Layout: ' + L.name + '.'); }
  const current = () => ({ side: !B.classList.contains('ws-noside'), inspector: !B.classList.contains('ws-noinsp'), rail: !B.classList.contains('ws-norail'), status: !B.classList.contains('ws-nostatus'), tray: B.classList.contains('tray-open'), review: !!(ctx.review && ctx.review.comments && ctx.review.comments.open), float: ctx.orbit && ctx.orbit.floats ? ctx.orbit.floats() : {} });
  async function saveLayout() { if (!ctx.prompt) return; const name = await ctx.prompt('Save this layout', { label: 'A short name for the panels as they are now.', maxLength: 30 }); const n = String(name || '').trim(); if (!n) return;
    const id = 'my-' + Date.now().toString(36), l = mine().filter(x => x.name !== n); l.push({ id, name: n, ...current() }); ls.set('nexus.layouts', JSON.stringify(l.slice(-8))); layoutId = id; ls.set('nexus.layout', id); regLayouts(); toast('Layout “' + n + '” saved. Switch with Alt+L or from the workspace menu.'); }
  function layoutMenu(anchor) { if (!ctx.hud || !ctx.hud.menu) return; const Wk = ctx.workspace || {}, km = ctx.keymap, ms = ctx.mastery;
    ctx.hud.menu(anchor, [{ head: 'Layouts' }, ...layouts().map(L => ({ label: L.name, checked: L.id === layoutId, run: () => applyLayout(L.id) })), '-',
      Wk.zero ? { label: 'Zero-UI mode', hint: 'Alt+Z', checked: !!(Wk.isZero && Wk.isZero()), run: () => Wk.zero() } : null,
      { label: 'Low power mode', checked: isLow(), run: () => ctx.cmd('lowpower') }, '-',
      { label: 'Scratchpad', hint: 'Alt+S', icon: 'wsPad', run: () => togglePad() }, { label: 'Find and replace', hint: 'Ctrl+Shift+F', icon: 'search', run: () => openFind() },
      { label: 'Before and after', hint: 'Alt+B', icon: 'wsCompare', run: () => compareHere() }, Wk.pinMenu ? { label: 'Pin a reference…', icon: 'mdPin', run: () => setTimeout(() => Wk.pinMenu(anchor), 0) } : null,
      { label: 'Asset tray', hint: 'Shift+A', icon: 'tray', run: () => ctx.cmd('tray') }, '-',
      km && Wk.profileMenu ? { label: 'Shortcuts: ' + km.name(), icon: 'mdKeys', run: () => setTimeout(() => Wk.profileMenu(anchor), 0) } : null,
      { label: 'Keyboard shortcuts', hint: '?', icon: 'keys', run: () => ctx.cmd('keys') },
      Wk.settings ? { label: (ms ? 'Skill level ' + ms.get() + ' · ' : '') + 'Workspace settings…', icon: 'settings', run: () => Wk.settings() } : { label: 'Save this layout…', run: saveLayout }], { label: 'Workspace' }); }
  function regLayouts() { layouts().forEach(L => add({ id: 'layout:' + L.id, label: 'Layout: ' + L.name, icon: 'wsLayout', run: () => applyLayout(L.id) })); }
  regLayouts(); add({ id: 'workspace', label: 'Workspace: layouts and tools', icon: 'wsLayout', run: () => layoutMenu([...document.querySelectorAll('[data-cmd="workspace"],[data-cmd="lowpower"],.nx-global [data-cmd="tray"]')].find(b => b.offsetWidth) || padHandle) });
  add({ id: 'layout:next', label: 'Next workspace layout', keys: 'Alt+L', icon: 'wsLayout', run: () => { const l = layouts(), i = l.findIndex(x => x.id === layoutId); applyLayout(l[(i + 1) % l.length].id); } });
  add({ id: 'layout:save', label: 'Save this layout', icon: 'wsLayout', run: saveLayout });
  if (layoutId !== 'all') applyLayout(layoutId, true);

  /* ================= 4. Before / After ================= */
  let cmp = null;
  function closeCompare() { if (!cmp) return; const c = cmp; cmp = null; c.box.remove(); window.removeEventListener('keydown', c.key, true); c.back && c.back.focus && c.back.focus({ preventScroll: true }); }
  // ctx.compare(before, after, { title, beforeLabel, afterLabel }): both are canvases or images; returns { close }.
  function compare(before, after, o = {}) {
    closeCompare(); if (!before || !after) return null; const w = after.width || after.naturalWidth || 16, hgt = after.height || after.naturalHeight || 9;
    const mk = (src, cls) => { const c = el('canvas', { class: cls, width: w, height: hgt }); try { c.getContext('2d').drawImage(src, 0, 0, w, hgt); } catch (e) { /* tainted or empty */ } return c; };
    const stage = el('div', { class: 'ws-cmp-stage', style: 'aspect-ratio:' + w + '/' + hgt }), a = mk(before, 'ws-cmp-a'), b = mk(after, 'ws-cmp-b'), bar = el('i', { class: 'ws-cmp-bar', 'aria-hidden': 'true' }, el('i'));
    const range = el('input', { type: 'range', min: '0', max: '100', value: '50', class: 'ws-cmp-range', 'aria-label': 'Slide between before and after' });
    const set = v => { v = Math.max(0, Math.min(100, v)); range.value = String(v); stage.style.setProperty('--x', v + '%'); };
    range.addEventListener('input', () => set(+range.value));
    let drag = false; const at = e => { const r = stage.getBoundingClientRect(); set((e.clientX - r.left) / Math.max(1, r.width) * 100); };
    stage.addEventListener('pointerdown', e => { if (!e.isPrimary) return; drag = true; stage.setPointerCapture(e.pointerId); at(e); }); stage.addEventListener('pointermove', e => { if (drag) at(e); }); ['pointerup', 'pointercancel'].forEach(ev => stage.addEventListener(ev, () => { drag = false; }));
    stage.append(a, b, bar, el('span', { class: 'ws-cmp-l', text: o.beforeLabel || 'Before' }), el('span', { class: 'ws-cmp-r', text: o.afterLabel || 'After' }));
    const box = el('div', { class: 'ws-cmp', role: 'dialog', 'aria-modal': 'true', 'aria-label': o.title || 'Before and after' }, el('div', { class: 'ws-cmp-card nx-panel' },
      el('header', { class: 'nx-head' }, el('b', { text: o.title || 'Before and after' }), el('span', { class: 'hint', text: 'Drag across the picture, or use the arrow keys.' }), el('button', { type: 'button', class: 'ws-x', 'aria-label': 'Close', onclick: closeCompare }, icon('close'))),
      stage, range, o.actions ? el('div', { class: 'btns' }, o.actions.map(([label, fn]) => el('button', { type: 'button', onclick: fn }, label))) : null));
    box.addEventListener('pointerdown', e => { if (e.target === box) closeCompare(); });
    const key = e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeCompare(); } else if (e.key === 'Tab') { const f = [...box.querySelectorAll('button,input')]; if (!f.length) return; const i = f.indexOf(document.activeElement); e.preventDefault(); f[(i + (e.shiftKey ? -1 : 1) + f.length) % f.length].focus(); } };
    cmp = { box, key, back: document.activeElement }; B.append(box); window.addEventListener('keydown', key, true); set(50); range.focus({ preventScroll: true }); return { close: closeCompare };
  }
  ctx.compare = compare;
  // Art: "before" is the picture as it was when you opened Art this time, or the moment you last pressed "Use this as Before".
  let artBefore = null;
  const artNow = async () => { try { const L = ctx.library; if (!L || !L.list || !L.toCanvas) return null; const items = L.list().filter(i => i.from === 'art' && i.kind === 'image' && /^art:frame:/.test(i.id)), it = items.find(i => i.main) || items[0]; if (!it) return null; const c = await L.toCanvas(it), d = document.createElement('canvas'); d.width = c.width; d.height = c.height; d.getContext('2d').drawImage(c, 0, 0); return d; } catch (e) { return null; } };
  const here = () => { const p = B.dataset.page; return p === 'prehome' || p === 'post' ? p : ctx.studio || 'world'; };
  bus.on('studio', id => { if (id === 'art') setTimeout(async () => { artBefore = await artNow(); }, 700); });
  async function compareHere() {
    if (here() !== 'art') { toast('Before and after works in Art. Open a drawing, change it, then press Alt+B.'); return; }
    const now = await artNow(); if (!now) { toast('Draw something first, then compare.'); return; }
    if (!artBefore) { artBefore = now; toast('This picture is now your Before. Keep working, then press Alt+B again to compare.'); return; }
    compare(artBefore, now, { title: 'Before and after', beforeLabel: 'Before', afterLabel: 'Now', actions: [['Use this as Before', () => { artBefore = now; closeCompare(); toast('Saved as your new Before.'); }]] });
  }
  add({ id: 'compare', label: 'Before and after (Art)', keys: 'Alt+B', icon: 'wsCompare', studio: 'art', run: compareHere });

  /* ================= 5. Find and replace ================= */
  const KEYS = new Set(['text', 'name', 'title', 'body', 'notes', 'label', 'idea', 'caption', 'who', 'place', 'tag', 'line', 'note', 'heading', 'subtitle']), LISTS = new Set(['tags', 'keywords']);
  const roots = () => { const p = ctx.project || {}, pd = (ctx.plus && ctx.plus.data) || {}; let rv = null; try { rv = ctx.review && ctx.review.data; } catch (e) { rv = null; }
    return [['Script', 'script', p.script], ['Story and world', 'story', p.lore], ['Storyboard', 'storyboard', p.storyboard], ['Whiteboard', 'board', p.board], ['Design', 'design', p.design], ['Art', 'art', p.art], ['Sound', 'sound', p.song], ['Video', 'video', p.video],
      ['Notes', 'notes', pd.notes], ['Pre-Production', 'plan', pd.pre], ['Post-Production tags', 'post', pd.post], ['Comments', 'review', rv], ['Scratchpad', 'pad', pd.workspace]].filter(r => r[2] && typeof r[2] === 'object'); };
  function walk(node, path, cb, depth = 0) { if (!node || typeof node !== 'object' || depth > 7) return;
    if (Array.isArray(node)) { node.forEach((v, i) => { if (typeof v === 'string') { if (LISTS.has(path[path.length - 1])) cb(node, i, path); } else walk(v, path, cb, depth + 1); }); return; }
    for (const k of Object.keys(node)) { const v = node[k]; if (typeof v === 'string') { if (KEYS.has(k) && v.length < 20000 && !v.startsWith('data:') && !v.startsWith('blob:')) cb(node, k, [...path, k]); } else if (v && typeof v === 'object') walk(v, [...path, k], cb, depth + 1); } }
  const NICE = { text: 'text', name: 'name', title: 'title', body: 'text', notes: 'notes', label: 'label', idea: 'idea', tags: 'tag', markers: 'marker', comments: 'comment', lines: 'line', entries: 'entry', slides: 'card', channels: 'track', clips: 'clip', layers: 'layer', schedule: 'task', re: 'reply' };
  const kindOf = path => { const p = path.filter(x => typeof x === 'string'), last = p[p.length - 1], par = p[p.length - 2]; return (NICE[par] ? NICE[par] + ' ' : '') + (NICE[last] || last); };
  let find = null, fq = '', fr = '', fCase = false, fWord = false, hits = [], undoSnap = null;
  const rx = () => { if (!fq) return null; const esc = fq.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); return new RegExp(fWord ? '(?<![\\p{L}\\p{N}_])' + esc + '(?![\\p{L}\\p{N}_])' : esc, 'g' + (fCase ? '' : 'i') + 'u'); };
  function search() { hits = []; const re = rx(); if (!re) return;
    roots().forEach(([name, studio, root]) => walk(root, [], (obj, key, path) => { const v = obj[key]; re.lastIndex = 0; const m = re.exec(v); if (m) hits.push({ name, studio, obj, key, kind: kindOf(path), at: m.index, on: true }); }));
    try { (ctx.things ? ctx.things() : []).forEach(o => { const v = String(o.name || ''); re.lastIndex = 0; const m = re.exec(v); if (m) hits.push({ name: '3D & Games', studio: 'world', obj: o, key: 'name', kind: 'object name', at: m.index, on: true, thing: o }); }); } catch (e) { /* no world */ }
    hits = hits.slice(0, 300); }
  const snippet = (v, at, len) => { const a = Math.max(0, at - 24), b = Math.min(v.length, at + len + 40); return [(a ? '…' : '') + v.slice(a, at), v.slice(at, at + len), v.slice(at + len, b) + (b < v.length ? '…' : '')]; };
  function jump(h) { try { if (h.studio === 'review') { ctx.review && ctx.review.comments && ctx.review.comments.toggle(true); } else if (h.studio === 'pad') { padTab = 'notes'; togglePad(true); } else if (h.thing) { ctx.goStudio('world'); ctx.select && ctx.select(h.thing); } else ctx.goStudio(h.studio); } catch (e) { toast('Could not open that place.'); } }
  function reopen() { try { const s = ctx.studio; if (B.dataset.page === 'prehome' && ctx.preProd) { ctx.preProd.close(); ctx.preProd.open('home'); } else if (s && s !== 'world') { const page = B.dataset.page; ctx.goStudio('world'); ctx.goStudio(page === 'post' ? 'post' : s); } if (padOpen) drawPad(); } catch (e) { /* the studio redraws next time it opens */ } }
  function replaceAll() { const re = rx(), chosen = hits.filter(h => h.on); if (!re || !chosen.length) return; const snap = chosen.map(h => [h.obj, h.key, h.obj[h.key]]); let n = 0;
    chosen.forEach(h => { const v = String(h.obj[h.key] ?? ''); re.lastIndex = 0; const out = v.replace(re, () => { n++; return fr; }); try { h.obj[h.key] = out; } catch (e) { /* read-only */ } });
    undoSnap = snap; bus.emit('changed'); try { ctx.review && ctx.review.save && hits.some(h => h.on && h.studio === 'review') && ctx.review.save(); } catch (e) { /* no review */ } reopen(); search(); drawFind();
    toast('Replaced ' + n + (n === 1 ? ' match' : ' matches') + ' in ' + chosen.length + (chosen.length === 1 ? ' place.' : ' places.'), { ms: 9000, action: { label: 'Undo', fn: undoReplace } }); }
  function undoReplace() { if (!undoSnap) return; undoSnap.forEach(([o, k, v]) => { try { o[k] = v; } catch (e) { /* gone */ } }); undoSnap = null; bus.emit('changed'); reopen(); if (find) { search(); drawFind(); } toast('Replace undone.'); }
  function drawFind() { if (!find) return; const list = find.querySelector('.ws-find-list'), count = find.querySelector('.ws-find-count'), go = find.querySelector('.ws-find-go'), un = find.querySelector('.ws-find-undo'); const on = hits.filter(h => h.on).length;
    count.textContent = !fq ? 'Type a word to look for.' : hits.length ? hits.length + (hits.length >= 300 ? '+' : '') + (hits.length === 1 ? ' place' : ' places') + ' · ' + on + ' ticked' : 'Nothing found.'; go.disabled = !on; go.textContent = 'Replace in ' + on + (on === 1 ? ' place' : ' places'); un.hidden = !undoSnap;
    let group = ''; list.replaceChildren(...hits.flatMap((h, i) => { const v = String(h.obj[h.key] ?? ''), [a, m, z] = snippet(v, h.at, fq.length), rows = [];
      if (h.name !== group) { group = h.name; rows.push(el('li', { class: 'ws-find-group nx-eyebrow', text: h.name })); }
      rows.push(el('li', { class: 'ws-find-hit' }, el('input', { type: 'checkbox', checked: h.on, 'aria-label': 'Replace here: ' + h.kind, onchange: e => { h.on = e.target.checked; drawFind(); find.querySelectorAll('.ws-find-hit input')[i]?.focus(); } }),
        el('button', { type: 'button', class: 'ws-find-jump', title: 'Go to this ' + h.kind, onclick: () => jump(h) }, el('small', { text: h.kind }), el('span', null, a, el('mark', { text: m }), fr ? el('ins', { text: fr }) : null, z))));
      return rows; })); }
  let ft = 0; const again = () => { clearTimeout(ft); ft = setTimeout(() => { search(); drawFind(); }, 140); };
  function closeFind() { if (!find) return; const f = find; find = null; f.remove(); f._back && f._back.focus && f._back.focus({ preventScroll: true }); }
  function openFind() { if (find) { find.querySelector('#ws-find-q').select(); return; } const back = document.activeElement;
    const q = el('input', { id: 'ws-find-q', type: 'search', value: fq, maxLength: 120, autocomplete: 'off', spellcheck: false, 'aria-label': 'Find', placeholder: 'Find in the whole project', oninput: e => { fq = e.target.value; again(); } });
    const r = el('input', { id: 'ws-find-r', type: 'text', value: fr, maxLength: 200, autocomplete: 'off', 'aria-label': 'Replace with', placeholder: 'Replace with', oninput: e => { fr = e.target.value; drawFind(); } });
    const chk = (label, get, set) => el('label', { class: 'ws-check' }, el('input', { type: 'checkbox', checked: get(), onchange: e => { set(e.target.checked); again(); } }), label);
    find = el('section', { id: 'ws-find', class: 'nx-panel', role: 'dialog', 'aria-label': 'Find and replace' },
      el('header', { class: 'nx-head' }, el('b', { text: 'Find and replace' }), el('span', { class: 'hint', text: 'Script, story, names, markers, tags, comments and cards' }), el('button', { type: 'button', class: 'ws-x', 'aria-label': 'Close', onclick: closeFind }, icon('close'))),
      el('div', { class: 'ws-find-form' }, q, r, el('div', { class: 'ws-line' }, chk('Match capitals', () => fCase, v => { fCase = v; }), chk('Whole words', () => fWord, v => { fWord = v; }))),
      el('p', { class: 'ws-find-count hint', role: 'status' }), el('ul', { class: 'ws-find-list', 'aria-label': 'Places found' }),
      el('div', { class: 'btns' }, el('button', { type: 'button', class: 'ws-find-undo', hidden: true, onclick: undoReplace }, 'Undo last replace'), el('button', { type: 'button', class: 'primary ws-find-go', onclick: replaceAll }, 'Replace')));
    find._back = back; find.addEventListener('keydown', e => { if (e.key === 'Escape') { e.stopPropagation(); closeFind(); } else if (e.key === 'Enter' && e.target === q) { const first = find.querySelector('.ws-find-jump'); first && first.focus(); } });
    layer.append(find); search(); drawFind(); q.focus(); q.select(); }
  add({ id: 'find', label: 'Find and replace in the whole project', keys: 'Ctrl+Shift+F', icon: 'search', run: openFind });
  /* ---------- top bar: the low-power bolt and the workspace menu sit beside the asset tray in every studio ---------- */
  const tbtn = (cmd, ic, label, tip) => el('button', { class: 'nx-tool ws-btn', type: 'button', 'data-cmd': cmd, 'aria-label': label, 'data-tip': tip }, icon(ic));
  function dress() { document.querySelectorAll('.nx-global').forEach(g => { if (g.querySelector('.ws-btn')) return; const after = g.querySelector('[data-cmd="tray"]'); if (!after) return;
    const low = tbtn('lowpower', 'bolt', 'Low power mode', 'Low power: softer picture, fewer frames, less motion. Good on battery.'), ws = tbtn('workspace', 'wsLayout', 'Workspace layouts and tools', 'Workspace: layouts, scratchpad, find and replace (Alt+L next layout)');
    low.setAttribute('aria-pressed', String(isLow())); low.classList.toggle('on', isLow()); ws.setAttribute('aria-haspopup', 'menu'); after.after(ws, low); try { ctx.hud && ctx.hud.fitNavs && ctx.hud.fitNavs(); } catch (e) { /* fits on next resize */ } }); }
  dress(); bus.on('studio', () => setTimeout(dress, 60)); let dressT = 0; new MutationObserver(() => { clearTimeout(dressT); dressT = setTimeout(dress, 200); }).observe(B, { childList: true });
  ctx.workspace = Object.assign(ctx.workspace || {}, { pad: togglePad, lowPower: setLow, layout: applyLayout, layouts, find: openFind, compare, calc });

  /* ---------- keys: Alt+S scratchpad, Alt+L next layout, Alt+B before/after, Ctrl/Cmd+Shift+F find ---------- */
  window.addEventListener('keydown', e => { if (e.defaultPrevented || ctx.playing || document.querySelector('.nx-ask,.nx-scrim')) return; const mod = e.ctrlKey || e.metaKey;
    if (mod && e.shiftKey && !e.altKey && e.code === 'KeyF') { e.preventDefault(); openFind(); return; }
    if (!e.altKey || mod || e.shiftKey) return; if (typing(e.target) && !pad.contains(e.target)) { if (e.code !== 'KeyS') return; }
    if (e.code === 'KeyS') { e.preventDefault(); togglePad(); } else if (e.code === 'KeyL') { e.preventDefault(); ctx.cmd ? ctx.cmd('layout:next') : null; } else if (e.code === 'KeyB') { e.preventDefault(); compareHere(); } });
}

(function wait(n) { const ctx = window.nexus; if (ctx && (ctx.booting === false || n > 150)) { try { start(ctx); } catch (e) { console.warn('Nexus workspace tools did not start:', e); } return; } if (n > 600) return; setTimeout(() => wait(n + 1), 100); })(0);
