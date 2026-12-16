// Nexus HUD — the shared shell every studio sits in: status readouts, status chips, the save chip, tooltips, popover menus,
// the shortcuts overlay, the one-shot sweep on studio entry, the boot sequence, and the low-power and reduced-motion switches.
// ui.js calls initHud(ctx) first thing, so ctx.hud exists before any studio is built. Nothing here knows about a studio's data.
import { icon } from './chrome.js';

const el = (tag, props, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) { if (v == null || v === false) continue; if (k === 'class') e.className = v; else if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'text') e.textContent = v; else e.setAttribute(k, v === true ? '' : v); }
  for (const c of kids.flat(9)) if (c != null && c !== false) e.append(c.nodeType ? c : document.createTextNode(c)); return e;
};
const MAC = /Mac|iPhone|iPad/.test(navigator.platform || '');
export const keyLabel = k => String(k || '').replace(/Ctrl\/Cmd\+?|Cmd\+|Ctrl\+/g, MAC ? '⌘' : 'Ctrl+').replace(/Shift\+/g, MAC ? '⇧' : 'Shift+').replace(/Alt\+/g, MAC ? '⌥' : 'Alt+');
const NAMES = { world: '3D & Games', board: 'Whiteboard', storyboard: 'Storyboard', story: 'Story & World', chars: 'Character design', script: 'Script', design: 'Design', art: 'Art', sound: 'Sound', video: 'Video', arcade: 'Arcade', prehome: 'Pre-Production', post: 'Post-Production', notes: 'Notes' };
const ROOT = { chars: 'chardesign' };   // prehome and post use their own ids
// keys that already work in the 3D & Games studio; other studios list theirs through ctx.addCommand({ keys })
const WORLD_KEYS = [['W', 'Move tool'], ['E', 'Rotate tool'], ['R', 'Scale tool'], ['F', 'Zoom to the selected object'], ['Ctrl+D', 'Duplicate'], ['Del', 'Delete'], ['Ctrl+C', 'Copy'], ['Ctrl+V', 'Paste'], ['Ctrl+A', 'Select all'], ['Ctrl+G', 'Group shapes'], ['Ctrl+Shift+G', 'Ungroup'], ['H', 'Turn into a hole'], ['S', 'Turn back into a solid'], ['L', 'Align'], ['Ctrl+L', 'Lock or unlock'], ['W A S D', 'Walk while playing'], ['Space', 'Jump while playing'], ['Esc', 'Stop playing']];
const SHARED_KEYS = [['Ctrl+K', 'Copilot and commands'], ['Ctrl+Z', 'Undo'], ['Ctrl+Shift+Z', 'Redo'], ['Ctrl+S', 'Save project file'], ['Ctrl+E', 'Export from this studio'], ['Shift+A', 'Asset tray'], ['?', 'Keyboard shortcuts'], ['Esc', 'Close a menu or dialog']];

export function initHud(ctx) {
  const B = document.body, { bus } = ctx, ls = { get: k => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* private mode */ } } };
  const layer = document.getElementById('nx-layer') || B.appendChild(el('div', { id: 'nx-layer' }));
  if (!document.getElementById('nx-tray')) layer.before(el('div', { id: 'nx-tray', hidden: true }));

  /* ---------- low power and reduced motion ---------- */
  const weak = (navigator.hardwareConcurrency || 8) <= 4 || (navigator.deviceMemory || 8) <= 4;
  const setLow = (on, keep) => { B.classList.toggle('lowfx', !!on); if (keep) ls.set('nexus.lowfx', on ? '1' : '0'); };
  const setMotion = (on, keep) => { B.classList.toggle('motion-off', !on); if (keep) ls.set('nexus.motion', on ? 'on' : 'off'); };
  { const l = ls.get('nexus.lowfx'); setLow(l === '1' || (l == null && weak)); setMotion(ls.get('nexus.motion') !== 'off'); }
  const still = () => B.classList.contains('motion-off') || matchMedia('(prefers-reduced-motion: reduce)').matches;
  const calm = () => still() || B.classList.contains('lowfx');

  /* ---------- status bar: mono readouts per studio, and a hint for whatever the pointer is over ---------- */
  const stat = {};   // studio id → { src: Map(key → [{k, v}]) }
  const rootOf = id => id === 'world' ? document.getElementById('status') : document.getElementById(ROOT[id] || id);
  function statusEl(id, make) {
    const root = rootOf(id); if (!root) return null;
    let bar = root.querySelector(':scope .nx-status'); if (!bar && make) { bar = el('footer', { class: 'nx-status' }); root.append(bar); }
    if (bar && !bar.querySelector(':scope > .nx-hint')) bar.append(el('span', { class: 'nx-hint', 'aria-hidden': 'true' }));
    return bar;
  }
  function drawStatus(id) {
    const s = stat[id], bar = statusEl(id, true); if (!s || !bar) return; const hint = bar.querySelector(':scope > .nx-hint');
    const rows = [...s.src.values()].flat().filter(r => r && r.k != null && r.v != null && r.v !== '');
    bar.querySelectorAll(':scope > .nx-readout').forEach(n => n.remove());
    hint.before(...rows.slice(0, 12).map(r => el('span', { class: 'nx-readout' + (r.tone ? ' is-' + r.tone : '') }, el('b', { text: String(r.k) }), el('span', { text: String(r.v) }))));
    bar.hidden = false;
  }
  function status(id, list, key = 'studio') {
    if (!id) return; const s = stat[id] || (stat[id] = { src: new Map([['base', []]]) });
    s.src.set(key, Array.isArray(list) ? list : []); drawStatus(id);
  }
  const baseStatus = id => { if (id !== 'world') status(id, [{ k: 'STUDIO', v: NAMES[id] || id }], 'base'); };
  // the hint: the label of the control under the pointer, shown at the right of the open studio's status bar
  { let last = null;
    document.addEventListener('pointerover', e => {
      if (e.pointerType === 'touch') return; const t = e.target.closest?.('[data-tip],[title],button[aria-label]'); if (t === last) return; last = t;
      const bar = statusEl(ctx.studio || 'world', false), hint = bar && bar.querySelector(':scope > .nx-hint'); if (!hint) return;
      const txt = t && !t.closest('.nx-status') ? (t.dataset.tip || t.getAttribute('title') || t.getAttribute('aria-label') || '') : ''; hint.textContent = txt.length > 140 ? txt.slice(0, 139) + '…' : txt;
    }, { passive: true }); }

  /* ---------- chips and the buttons that sit in every top bar (.nx-global) ---------- */
  const chips = new Map(); let hist = null, save = { state: 'saved', at: 0 };
  const chipNode = (id, c) => { const n = el(c.onclick ? 'button' : 'span', { class: 'nx-chip', 'data-chip': id, 'data-tone': c.tone || 'info', title: c.title || null, type: c.onclick ? 'button' : null }, c.icon ? icon(c.icon) : el('i', { class: 'nx-dot', 'aria-hidden': 'true' }), el('span', { text: c.label || '' })); if (c.onclick) n.addEventListener('click', c.onclick); if (c.busy) n.append(el('span', { class: 'nx-dots', 'aria-hidden': 'true' }, el('i'), el('i'), el('i'))); return n; };
  const fillSlot = slot => slot.replaceChildren(...[...chips].map(([id, c]) => chipNode(id, c)));
  const SAVE = { saved: ['Saved', 'ok'], saving: ['Saving…', 'info'], dirty: ['Edited', 'info'], toobig: ['Not saved: too big. Save a file', 'warn'], error: ['Not saved. Retry', 'bad'] };
  const ago = t => { const s = Math.max(0, Math.round((Date.now() - t) / 1000)); return s < 5 ? 'just now' : s < 60 ? s + 's ago' : s < 3600 ? Math.round(s / 60) + ' min ago' : Math.round(s / 3600) + ' h ago'; };
  function paintSave(chip, pulse) {
    const [label, tone] = SAVE[save.state] || SAVE.saved; chip.dataset.tone = tone; chip.dataset.state = save.state;
    const txt = chip.querySelector('span') || chip; txt.textContent = save.state === 'saved' && save.at ? 'Saved · ' + ago(save.at) : label;
    const when = save.at ? new Date(save.at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : '';
    chip.title = save.state === 'saved' ? (when ? 'Saved on this device at ' + when : 'Your work saves on this device as you go') + (save.store === 'idb' ? ' (large project)' : '') : save.state === 'saving' ? 'Saving on this device' : save.state === 'dirty' ? 'Changes are saved a moment after you stop' : 'Click to save a project file so nothing is lost';
    chip.classList.toggle('is-action', save.state === 'toobig' || save.state === 'error');
    if (pulse && save.state === 'saved' && !calm()) { chip.classList.remove('nx-pulse'); void chip.offsetWidth; chip.classList.add('nx-pulse'); }
  }
  function paintHist(nav) { if (!hist) return; const u = nav.querySelector('[data-cmd="undo"]'), r = nav.querySelector('[data-cmd="redo"]'); if (u) u.disabled = !hist.canUndo; if (r) r.disabled = !hist.canRedo; }
  // studios.js calls this for every top bar it builds, so a new bar shows the current state at once
  function fill(nav) { const s = nav.querySelector('.nx-slot[data-slot="chips"]'); if (s) fillSlot(s); const c = nav.querySelector('[data-nx="save"]'); if (c) paintSave(c, false); paintHist(nav); }
  const allNavs = () => document.querySelectorAll('nav.pages');
  function chip(id, c) { if (!id) return; if (c) chips.set(id, c); else chips.delete(id); document.querySelectorAll('.nx-slot[data-slot="chips"]').forEach(fillSlot); }
  const busy = label => chip('_busy', label ? { label: String(label).slice(0, 40), tone: 'ai', busy: true, title: 'Working' } : null);
  bus.on('history', h => { hist = h || null; allNavs().forEach(paintHist); });
  bus.on('save-state', s => { if (!s || !SAVE[s.state]) return; gotSaveState = true; save = { at: Date.now(), ...s }; document.querySelectorAll('[data-nx="save"]').forEach(c => paintSave(c, true)); });
  bus.on('ai-busy', (on, label) => busy(on ? (label || 'Thinking') : null));
  // until the autosave reports its own state, show "Edited" then "Saved" around the same 1.5 s the autosave waits
  let gotSaveState = false, fake = 0;
  const guess = () => { if (gotSaveState || ctx.booting || ctx.playing) return; clearTimeout(fake); if (save.state !== 'dirty') { save = { state: 'dirty', at: save.at }; document.querySelectorAll('[data-nx="save"]').forEach(c => paintSave(c, false)); }
    fake = setTimeout(() => { if (gotSaveState) return; save = { state: 'saved', at: Date.now() }; document.querySelectorAll('[data-nx="save"]').forEach(c => paintSave(c, true)); }, 2200); };
  bus.on('changed', guess);
  setInterval(() => { if (save.state === 'saved' && save.at && !document.hidden) document.querySelectorAll('[data-nx="save"]').forEach(c => paintSave(c, false)); }, 10000);

  /* ---------- one click listener for every [data-cmd] button ---------- */
  const fallback = { undo: () => (ctx.history ? ctx.history.undo() : ctx.studio === 'world' && ctx.undo && ctx.undo()), redo: () => (ctx.history ? ctx.history.redo() : ctx.studio === 'world' && ctx.redo && ctx.redo()),
    keys: () => shortcuts(), save: () => document.getElementById('btn-save')?.click(), tray: () => toggleTray(), palette: () => { if (!ctx.ai) shortcuts(); } };
  document.addEventListener('click', e => {
    const b = e.target.closest?.('[data-cmd]'); if (!b || b.disabled) return; const id = b.dataset.cmd;
    if (typeof ctx.cmd === 'function' && (!ctx.commands || ctx.commands.has(id))) { if (id === 'tray' && !ctx.library) return toggleTray(); ctx.cmd(id); } else fallback[id]?.();
  });
  document.addEventListener('click', e => { const c = e.target.closest?.('[data-nx="save"].is-action'); if (c) document.getElementById('btn-save')?.click(); });
  function toggleTray() { const t = document.getElementById('nx-tray'); if (!t) return; if (!t.childElementCount) t.append(el('div', { class: 'nx-empty' }, icon('tray'), el('p', { text: 'Things you make in each studio will show here, ready to reuse in another one.' }), el('button', { onclick: () => { t.hidden = true; } }, 'Close'))); t.hidden = !t.hidden; }

  /* ---------- popover menu: rows = { label, hint, icon, run, checked, disabled } | '-' | { head } ---------- */
  let openMenu = null;
  function menu(anchor, rows, o = {}) {
    if (openMenu) { const same = openMenu.anchor === anchor; openMenu.close(false); if (same) return null; }
    const m = el('div', { class: 'nx-menu', role: 'menu', 'aria-label': o.label || null }, rows.filter(Boolean).map(r => r === '-' ? el('hr') : r.head ? el('div', { class: 'nx-menu-head', text: r.head }) :
      el('button', { type: 'button', role: r.checked == null ? 'menuitem' : 'menuitemradio', 'aria-checked': r.checked == null ? null : String(!!r.checked), class: r.checked ? 'on' : null, disabled: !!r.disabled, onclick: () => { close(true); r.run && r.run(); } }, r.icon ? icon(r.icon) : null, el('span', { text: r.label }), r.hint ? el('kbd', { class: 'nx-kbd', text: keyLabel(r.hint) }) : null)));
    const close = back => { if (openMenu !== me) return; openMenu = null; m.remove(); document.removeEventListener('pointerdown', away, true); window.removeEventListener('keydown', key, true); anchor?.setAttribute?.('aria-expanded', 'false'); if (back && anchor?.focus) anchor.focus(); };
    const away = e => { if (!m.contains(e.target) && !(anchor && anchor.contains(e.target))) close(false); };
    const key = e => { const b = [...m.querySelectorAll('button:not(:disabled)')], i = b.indexOf(document.activeElement);
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(true); } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); e.stopPropagation(); (b[(i + (e.key === 'ArrowDown' ? 1 : -1) + b.length) % b.length] || b[0])?.focus(); } else if (e.key === 'Tab') close(false); };
    const me = openMenu = { anchor, close }; layer.append(m); anchor?.setAttribute?.('aria-expanded', 'true');
    const r = anchor.getBoundingClientRect(), w = m.offsetWidth, hh = m.offsetHeight, up = r.bottom + hh + 10 > innerHeight && r.top > hh;
    const left = Math.max(8, Math.min(innerWidth - w - 8, o.align === 'right' ? r.right - w : r.left)); m.style.left = left + 'px'; m.style.top = (up ? r.top - hh - 6 : r.bottom + 6) + 'px';
    m.style.transformOrigin = Math.round(Math.max(0, Math.min(w, r.left + r.width / 2 - left))) + 'px ' + (up ? '100%' : '0');
    setTimeout(() => { if (openMenu !== me) return; document.addEventListener('pointerdown', away, true); window.addEventListener('keydown', key, true); (m.querySelector('button.on') || m.querySelector('button:not(:disabled)'))?.focus(); }, 0);
    return m;
  }

  /* ---------- tooltips: one shared element for [data-tip]; "Name (Key)" puts the key in a kbd ---------- */
  { const tip = el('div', { id: 'nx-tooltip', role: 'tooltip', hidden: true }); layer.append(tip); let t = 0, cur = null;
    const engineOwns = n => !!n.closest('#ribbon,#scenebar,.nx-pop,#nx-gizmo') && B.classList.contains('nx-eng');
    const show = n => { const s = n.dataset.tip; if (!s || !n.isConnected) return; const m = s.match(/^(.*?)\s*\(([^()]{1,24})\)\s*\.?$/), keys = n.dataset.keys || (m && m[2]);
      tip.replaceChildren(el('span', { text: m ? m[1] : s }), keys ? el('kbd', { class: 'nx-kbd', text: keyLabel(keys) }) : null); tip.hidden = false;
      const r = n.getBoundingClientRect(), w = tip.offsetWidth, hh = tip.offsetHeight; tip.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2)) + 'px'; tip.style.top = (r.bottom + 8 + hh > innerHeight ? r.top - hh - 8 : r.bottom + 8) + 'px'; };
    const hide = () => { clearTimeout(t); tip.hidden = true; };
    document.addEventListener('pointerover', e => { if (e.pointerType === 'touch') return; const n = e.target.closest?.('[data-tip]'); if (n === cur) return; cur = n; hide(); if (n && !engineOwns(n)) t = setTimeout(() => show(n), 400); }, { passive: true });
    document.addEventListener('focusin', e => { const n = e.target.closest?.('[data-tip]'); if (n && !engineOwns(n) && n.matches(':focus-visible')) show(n); });
    ['pointerdown', 'focusout', 'scroll', 'keydown'].forEach(ev => document.addEventListener(ev, hide, true)); }

  /* ---------- the sweep: one line crosses the studio once when you arrive ---------- */
  function sweep(root) { if (calm() || !root) return; root.querySelectorAll(':scope > .nx-sweep').forEach(n => n.remove()); const s = el('i', { class: 'nx-sweep', 'aria-hidden': 'true' }); s.addEventListener('animationend', () => s.remove()); root.append(s); setTimeout(() => s.remove(), 1200); }
  bus.on('studio', (id, prev) => {
    baseStatus(id); const root = id === 'world' ? document.getElementById('viewport') : document.getElementById(ROOT[id] || id);
    if (root && id !== prev) { if (id !== 'world' && !calm() && !root.classList.contains('float')) { root.classList.remove('nx-enter'); void root.offsetWidth; root.classList.add('nx-enter'); setTimeout(() => root.classList.remove('nx-enter'), 500); } sweep(root); }
    fitBars();
  });

  /* ---------- tool bars on a phone: what does not fit on one row folds into a More menu ---------- */
  const narrow = () => innerWidth <= 700;
  function fitBar(bar) {
    if (bar._fitting) return; bar._fitting = true;
    let more = bar.querySelector(':scope > .nx-more'), pop = bar.querySelector(':scope > .nx-more-pop');
    if (pop) { [...pop.children].forEach(n => (more || pop).before(n)); }
    const kids = [...bar.children].filter(n => !n.matches('nav.pages,.plan-tabs,.nx-more,.nx-more-pop,.nx-tail-gap,.st-spacer,[hidden]'));
    const done = () => { queueMicrotask(() => { bar._fitting = false; }); };
    if (!narrow() || !kids.length || bar.closest('[hidden]')) { more?.remove(); pop?.remove(); return done(); }
    if (!more) { more = el('button', { class: 'nx-more', type: 'button', 'aria-label': 'More tools', 'aria-haspopup': 'true', 'aria-expanded': 'false', title: 'More tools' }, icon('more'), el('span', { text: 'More' })); pop = el('div', { class: 'nx-more-pop', hidden: true });
      more.addEventListener('click', e => { e.stopPropagation(); pop.hidden = !pop.hidden; more.setAttribute('aria-expanded', String(!pop.hidden)); }); }
    bar.append(more, pop); pop.hidden = true; more.setAttribute('aria-expanded', 'false');
    const top = kids[0].offsetTop, fits = () => more.offsetTop <= top + 4;
    let i = kids.length; while (i > 1 && !fits()) { pop.prepend(kids[--i]); }
    if (!pop.childElementCount) { more.remove(); pop.remove(); }
    done();
  }
  const bars = () => document.querySelectorAll('.studio:not([hidden]) > .st-top:not(.nx-nofit), #board:not([hidden]) > .bd-top');
  // the page bar: step down one level at a time (labels, then extras, then the tabs become a picker) until nothing spills
  function fitNav(nav) { const host = getComputedStyle(nav).display === 'contents' ? nav.parentElement : nav; if (!host || !host.clientWidth) return; const was = nav.dataset.fit || '';
    let lvl = 0; delete nav.dataset.fit; while (lvl < 7 && host.scrollWidth > host.clientWidth + 1) nav.dataset.fit = ((nav.dataset.fit || '') + ' ' + (++lvl)).trim(); /* cumulative: "1 2 3", matched with [data-fit~="3"] */ return (nav.dataset.fit || '') !== was; }
  let nq = 0; function fitNavs() { cancelAnimationFrame(nq); nq = requestAnimationFrame(() => { let moved = false; document.querySelectorAll('nav.pages').forEach(n => { if (fitNav(n)) moved = true; }); if (moved && ctx.placeTabs) ctx.placeTabs(); }); }
  addEventListener('resize', fitNavs); bus.on('studio', () => setTimeout(fitNavs, 60)); setInterval(() => { if (!document.hidden) fitNavs(); }, 10000);
  let fq = 0; function fitBars() { cancelAnimationFrame(fq); fq = requestAnimationFrame(() => bars().forEach(b => { fitBar(b); if (!b._mo) { b._mo = new MutationObserver(() => { if (!b._fitting) fitBars(); }); b._mo.observe(b, { childList: true }); } })); }
  addEventListener('resize', fitBars);
  document.addEventListener('click', e => { document.querySelectorAll('.nx-more-pop:not([hidden])').forEach(p => { if (!p.contains(e.target) || e.target.closest('button:not([aria-haspopup])')) { p.hidden = true; p.parentElement?.querySelector(':scope > .nx-more')?.setAttribute('aria-expanded', 'false'); } }); });

  /* ---------- shortcuts overlay: "Everywhere" and the studio you are in, read from ctx.commands ---------- */
  function shortcuts() {
    const here = ctx.studio || 'world', all = ctx.commands ? [...ctx.commands.values()].filter(c => c.keys) : [];
    const uniq = rows => { const seen = new Set(); return rows.filter(([k, l]) => { const id = k + '|' + l; if (seen.has(id)) return false; seen.add(id); return true; }); };
    const everywhere = uniq([...SHARED_KEYS, ...all.filter(c => (c.studio || '*') === '*').map(c => [c.keys, c.label])].filter((r, i, a) => a.findIndex(x => x[0] === r[0]) === i));
    const tl = ctx.tools && ctx.tools.list ? (() => { try { return ctx.tools.list(here).map(t => [ctx.keymap ? ctx.keymap.keyFor(t.id, t.key) : t.key, t.name]).filter(r => r[0]); } catch (e) { return []; } })() : [];   // tool keys come from the registry, so the overlay, the rail and the strip never disagree
    const mine = uniq([...(ctx.keymap ? ctx.keymap.rows(here) : []), ...tl, ...all.filter(c => c.studio === here && !String(c.id || '').startsWith('tool:')).map(c => [c.keys, c.label]), ...(here === 'world' ? WORLD_KEYS : [])]);
    const col = (title, rows, none) => el('section', { class: 'nx-keys-col' }, el('h4', { class: 'nx-head' }, el('b', { text: title }), el('span', { class: 'nx-readout' }, el('span', { text: rows.length + ' keys' }))),
      rows.length ? el('dl', { class: 'nx-keys' }, rows.map(([k, l]) => [el('dt', null, String(k).split(' / ').map(x => el('kbd', { class: 'nx-kbd', text: keyLabel(x) }))), el('dd', { text: l })])) : el('p', { class: 'hint', text: none }));
    ctx.modal(el('div', { class: 'nx-shortcuts' }, el('h3', { text: 'Keyboard shortcuts' }),
      ctx.keymap ? el('div', { class: 'nx-keys-profile' }, (() => { const p = ctx.keymap.picker(); p.querySelector('select').addEventListener('change', () => setTimeout(() => { ctx.closeModal(); shortcuts(); }, 0)); return p; })(), el('span', { class: 'hint', text: ctx.keymap.get() === 'nexus' ? 'These are the Nexus keys.' : 'Showing ' + ctx.keymap.name() + ' keys. The Nexus keys they do not replace still work.' })) : null,
      el('div', { class: 'nx-keys-cols' }, col('Everywhere', everywhere), col(NAMES[here] || here, mine, 'Hover over any tool in this studio to see its key.')),
      el('div', { class: 'btns' }, el('button', { class: 'primary', onclick: () => ctx.closeModal() }, 'Done'), el('button', { onclick: () => { ctx.closeModal(); ctx.help && ctx.help(); } }, 'How Nexus Studio works'))), { label: 'Keyboard shortcuts', wide: true });
  }
  window.addEventListener('keydown', e => { if (e.key !== '?' || e.defaultPrevented || ctx.commands?.has('keys') || e.ctrlKey || e.metaKey || e.altKey) return; const t = e.target; if (t && (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable || t.closest?.('#blockly,.blocklyWidgetDiv'))) return; e.preventDefault(); shortcuts(); });

  /* ---------- boot: the splash in index.html shows while the page loads; the three lines tick on once per session ---------- */
  { const splash = document.getElementById('nx-boot'), lines = splash ? [...splash.querySelectorAll('.nx-boot-lines li')] : [];
    let first = true; try { first = !sessionStorage.getItem('nexus.boot'); sessionStorage.setItem('nexus.boot', '1'); } catch (e) { /* private mode */ }
    const play = first && !calm() && !navigator.webdriver, t0 = performance.now();
    const on = (i, txt) => { const li = lines[i]; if (!li) return; if (txt) li.lastChild.textContent = txt; li.classList.add('on'); };
    const end = () => { if (!splash) return; splash.classList.add('out'); setTimeout(() => splash.remove(), play ? 260 : 0); B.classList.add('nx-booted'); };
    // Inside PFLX the hosted bridge holds the boot (window.NEXUS_HOLD_BOOT) until PFLX's own loading screen is done: nothing ticks
    // until 'nexus-reveal' or the flag clears (the bridge clears it after 9 s at most). The 12 s cap still ends the splash.
    const afterReveal = fn => { let done = false; const go = () => { if (done) return; done = true; removeEventListener('nexus-reveal', go); clearInterval(iv); fn(); }; if (!window.NEXUS_HOLD_BOOT) return fn(); addEventListener('nexus-reveal', go); const iv = setInterval(() => { if (!window.NEXUS_HOLD_BOOT) go(); }, 100); };
    if (splash) { if (!play) splash.classList.add('quick'); afterReveal(() => { on(0);
      const wait = setInterval(() => { if (ctx.booting !== false && performance.now() - t0 < 12000) return; clearInterval(wait);
        if (!play) return end(); on(1);
        const copilot = ok => { on(2, ok ? 'Copilot ready' : 'Copilot offline'); setTimeout(end, 320); };
        let said = false; const say = ok => { if (!said) { said = true; copilot(ok); } };
        setTimeout(() => { Promise.resolve(ctx.ai && ctx.ai.ready).then(r => say(!!(r && r.sample)), () => say(false)); setTimeout(() => say(B.classList.contains('ai-on')), 260); }, 200);
      }, 80); }); } else B.classList.add('nx-booted'); }

  /* ---------- floating toolbars (O3): one tool rail you can drag and dock, a bar above the selection, a quick wheel ----------
     All three read C's tool registry (ctx.tools) and do nothing without it. They never sit over a pointer that is drawing,
     and they take one-finger input only, so two- and three-finger gestures on a canvas pass straight through. */
  const SVGNS = 'http://www.w3.org/2000/svg';
  const toolIcon = t => { if (t.icon && !/^[Mm][\d\s.-]/.test(t.icon)) return icon(t.icon); const s = document.createElementNS(SVGNS, 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', 'ic'); s.setAttribute('aria-hidden', 'true'); const p = document.createElementNS(SVGNS, 'path'); p.setAttribute('d', t.icon || 'M5 12h14'); s.append(p); return s; };
  const here = () => { const p = B.dataset.page; return p === 'prehome' || p === 'post' ? p : ctx.studio || 'world'; };
  const stageOf = id => { const root = id === 'world' ? document.getElementById('viewport') : document.getElementById(ROOT[id] || id); if (!root || root.hidden) return null; if (id === 'sound' && innerWidth < 1100) return root;   // Sound's stage is its track list: on tablets the rail uses the window's side gutter instead
    return root.querySelector('.nx-stage') || root; };
  const T = () => ctx.tools && typeof ctx.tools.list === 'function' ? ctx.tools : null;
  const safeList = fn => { try { const r = fn(); return Array.isArray(r) ? r : []; } catch (e) { return []; } };
  const railPos = { get: id => { try { const p = JSON.parse(ls.get('nexus.toolrail') || '{}')[id]; return p && typeof p === 'object' ? p : null; } catch (e) { return null; } },
    set: (id, p) => { try { const all = JSON.parse(ls.get('nexus.toolrail') || '{}'); all[id] = p; ls.set('nexus.toolrail', JSON.stringify(all)); } catch (e) { /* not saved */ } } };
  const SIDES = ['left', 'top', 'right', 'bottom', 'free'];
  const RAIL_NARROW = { sound: { side: 'right', at: .5 }, video: { side: 'right', at: 0 } };   // tablets: beside the picture, never over track headers or a timeline
  const RAIL_HOME = { world: { side: 'free', x: .225, y: .3 }, art: { side: 'bottom', at: .5 }, board: { side: 'bottom', at: .5 }, sound: { side: 'right', at: .5 }, video: { side: 'right', at: 0 } };   // where a studio keeps its own panels or track headers on the left
  let rail = null, railFor = null, railSig = '', lastActive = null, strip = null, stripT = 0;
  function placeRail() {
    if (!rail || rail.hidden || rail.classList.contains('is-drag')) return; const st = stageOf(railFor); if (!st) { rail.hidden = true; return; }
    const r = st.getBoundingClientRect(), p = railPos.get(railFor) || (innerWidth < 1100 ? (RAIL_NARROW[railFor] || { side: 'top', at: .5 }) : RAIL_HOME[railFor]) || { side: 'left', at: .5 }; rail.dataset.side = SIDES.includes(p.side) ? p.side : 'left';
    { const side = rail.dataset.side, tall = railFor === 'video' && (side === 'left' || side === 'right'); rail.classList.remove('is-wrap'); rail.style.gridTemplateRows = '';   /* Video on short screens: a rail taller than the monitors folds into two columns instead of hanging over the timeline */
      if (tall && rail.offsetHeight > r.height - 24) { rail.classList.add('is-wrap'); rail.style.gridTemplateRows = `repeat(${Math.max(2, Math.floor((r.height - 36) / 48))}, auto)`; } }
    const w = rail.offsetWidth, hh = rail.offsetHeight, pad = 12, cl = (v, a, b) => Math.max(a, Math.min(Math.max(a, b), v)); let x, y;
    const along = (from, len, size) => cl(from + (len - size) * (p.at == null ? .5 : p.at), from + pad, from + len - size - pad);
    if (p.side === 'top') { x = along(r.left, r.width, w); y = r.top + pad; } else if (p.side === 'bottom') { x = along(r.left, r.width, w); y = r.bottom - hh - pad; }
    else if (p.side === 'right') { x = r.right - w - pad; y = along(r.top, r.height, hh); } else if (p.side === 'free') { x = cl(r.left + (p.x || 0) * r.width, 4, innerWidth - w - 4); y = cl(r.top + (p.y || 0) * r.height, 4, innerHeight - hh - 4); }
    else { x = r.left + pad; y = along(r.top, r.height, hh); }
    rail._x = Math.round(x); rail._y = Math.round(y); rail.style.transform = `translate(${rail._x}px,${rail._y}px)`;
    if (railFor === 'video') { const side = rail.dataset.side, room = (side === 'top' || side === 'bottom' ? hh : w) + 18 + 'px'; if (st.dataset.rail !== side || st.style.getPropertyValue('--rail-room') !== room) { st.dataset.rail = side; st.style.setProperty('--rail-room', room); requestAnimationFrame(placeRail); } }   // Video: the monitors make room for a docked rail, so it never covers the picture
  }
  function showStrip(t) {
    if (!t) return; clearTimeout(stripT); strip?.remove(); const st = stageOf(railFor); if (!st) return; const r = st.getBoundingClientRect();
    strip = el('div', { class: 'nx-toolstrip', role: 'status' }, el('b', { text: t.name }), el('span', { text: t.hint || '' }), t.key ? el('small', { text: 'Key ' + keyLabel(t.key) }) : null);
    layer.append(strip); strip.style.left = Math.round(r.left + r.width / 2 - strip.offsetWidth / 2) + 'px'; strip.style.top = Math.round(r.top + 10) + 'px';
    const s = strip; stripT = setTimeout(() => { s.classList.add('out'); setTimeout(() => s.remove(), 400); }, 2600);
  }
  function drawRail() {
    const tools = T(), id = here(), list = tools ? safeList(() => tools.list(id)).filter(t => t.kind === 'mode') : [];
    if (list.length < 2 || !stageOf(id) || document.querySelector('#home-page:not([hidden])')) { if (rail) rail.hidden = true; railFor = id; railSig = ''; lastActive = null; return; }
    if (!rail) { rail = el('div', { class: 'nx-frail', role: 'toolbar', 'aria-label': 'Tools', 'aria-orientation': 'vertical' }); layer.append(rail); dragRail(rail); }
    const sig = id + '|' + list.map(t => t.id + (t.active ? '*' : '') + (t.enabled ? '' : '-')).join(','), active = (list.find(t => t.active) || {}).id || null;
    if (sig !== railSig) {
      const had = rail.contains(document.activeElement) ? document.activeElement.dataset.tool : null;
      rail.replaceChildren(el('button', { class: 'nx-frail-grip', type: 'button', 'aria-label': 'Move the tool rail. Drag it, or press Enter to move it to the next edge', title: 'Drag to move. Drop near an edge to dock it there.' }),
        ...list.map(t => el('button', { class: 'nx-tool' + (t.active ? ' on' : ''), type: 'button', 'data-tool': t.id, 'aria-label': t.name, 'aria-pressed': String(!!t.active), disabled: !t.enabled, 'data-tip': t.name + (t.key ? ' (' + t.key + ')' : ''), onclick: () => { try { tools.run(t.id); } catch (e) { /* the studio reports its own errors */ } } }, toolIcon(t))));
      if (had) rail.querySelector(`[data-tool="${had}"]`)?.focus();
      if (railFor === id && lastActive && active && active !== lastActive) showStrip(list.find(t => t.id === active));
      railSig = sig; lastActive = active;
    }
    railFor = id; rail.hidden = false; placeRail();
  }
  function dragRail(r) {
    let d = null, zone = null;
    const sideAt = (x, y, st) => { const k = 56; return x - st.left < k ? 'left' : st.right - x < k ? 'right' : y - st.top < k ? 'top' : st.bottom - y < k ? 'bottom' : 'free'; };
    const showZone = (side, st) => { if (side === 'free') { zone?.remove(); zone = null; return; } if (!zone) { zone = el('i', { class: 'nx-snapzone', 'aria-hidden': 'true' }); layer.append(zone); }
      const t = 68, b = { left: [st.left + 6, st.top + 6, t, st.height - 12], right: [st.right - t - 6, st.top + 6, t, st.height - 12], top: [st.left + 6, st.top + 6, st.width - 12, t], bottom: [st.left + 6, st.bottom - t - 6, st.width - 12, t] }[side];
      Object.assign(zone.style, { left: b[0] + 'px', top: b[1] + 'px', width: b[2] + 'px', height: b[3] + 'px' }); };
    r.addEventListener('pointerdown', e => { const g = e.target.closest('.nx-frail-grip'); if (!g || !e.isPrimary) return; const st = stageOf(railFor); if (!st) return; d = { dx: e.clientX - r._x, dy: e.clientY - r._y, st: st.getBoundingClientRect(), moved: false, sx: e.clientX, sy: e.clientY }; g.setPointerCapture(e.pointerId); });
    r.addEventListener('pointermove', e => { if (!d) return; if (!d.moved && Math.hypot(e.clientX - d.sx, e.clientY - d.sy) < 5) return; d.moved = true; r.classList.add('is-drag');
      r._x = Math.max(0, Math.min(innerWidth - r.offsetWidth, e.clientX - d.dx)); r._y = Math.max(0, Math.min(innerHeight - r.offsetHeight, e.clientY - d.dy)); r.style.transform = `translate(${r._x}px,${r._y}px)`; showZone(sideAt(e.clientX, e.clientY, d.st), d.st); });
    const end = e => { if (!d) return; const was = d; d = null; zone?.remove(); zone = null; r.classList.remove('is-drag'); if (!was.moved) return; r._justDragged = true; setTimeout(() => { r._justDragged = false; }, 0);
      const st = was.st, side = sideAt(e.clientX, e.clientY, st), horiz = side === 'top' || side === 'bottom';
      railPos.set(railFor, side === 'free' ? { side, x: (r._x - st.left) / Math.max(1, st.width), y: (r._y - st.top) / Math.max(1, st.height) } : { side, at: Math.max(0, Math.min(1, horiz ? (r._x - st.left) / Math.max(1, st.width - r.offsetWidth) : (r._y - st.top) / Math.max(1, st.height - r.offsetHeight))) });
      rail.dataset.side = side; requestAnimationFrame(placeRail); };
    r.addEventListener('pointerup', end); r.addEventListener('pointercancel', end);
    r.addEventListener('click', e => { if (!e.target.closest('.nx-frail-grip') || r._justDragged) return; const p = railPos.get(railFor) || RAIL_HOME[railFor] || { side: 'left' }, next = SIDES[(SIDES.indexOf(p.side) + 1) % 4]; railPos.set(railFor, { side: next, at: .5 }); placeRail(); r.querySelector('.nx-frail-grip')?.focus(); });
    r.addEventListener('keydown', e => { const b = [...r.querySelectorAll('button:not(:disabled)')], i = b.indexOf(document.activeElement), fwd = e.key === 'ArrowDown' || e.key === 'ArrowRight', back = e.key === 'ArrowUp' || e.key === 'ArrowLeft'; if ((fwd || back) && i >= 0) { e.preventDefault(); b[(i + (fwd ? 1 : -1) + b.length) % b.length].focus(); } });
  }

  // the bar above what is selected
  let selbar = null, selSig = '', selTick = 0, pressing = false;
  const SEL_ORDER = ['split', 'trimStart', 'trimEnd', 'ripple', 'roll', 'slip', 'slide', 'fade', 'speed', 'crop', 'mask', 'duplicate', 'forward', 'backward', 'lock', 'marker', 'send', 'delete'];
  const SHORT = { split: 'Split', trimStart: 'Trim start', trimEnd: 'Trim end', ripple: 'Ripple delete', forward: 'Forward', backward: 'Back', send: 'Send to', zoomIn: 'Zoom in', zoomOut: 'Zoom out', fit: 'Fit' };
  const rank = t => { const i = SEL_ORDER.indexOf(t.id); return i < 0 ? 50 : i; };
  function placeSel(rect) {
    if (!selbar || !rect) return; const w = selbar.offsetWidth, hh = selbar.offsetHeight; let x = rect.left + rect.width / 2 - w / 2, y = rect.top - hh - 10; const st = stageOf(here()), sr = st ? st.getBoundingClientRect() : { top: 0, bottom: innerHeight };
    if (y < sr.top + 4) y = rect.height > 160 ? Math.max(rect.top, sr.top) + 10 : Math.min(innerHeight - hh - 4, rect.bottom + 10);
    selbar.style.transform = `translate(${Math.round(Math.max(8, Math.min(innerWidth - w - 8, x)))}px,${Math.round(Math.max(4, y))}px)`;
  }
  function drawSel() {
    const tools = T(), id = here(); let sel = null; try { sel = tools && tools.selection ? tools.selection(id) : null; } catch (e) { sel = null; }
    const rect = sel && sel.rect && sel.rect.width != null ? sel.rect : null, acts = rect && !pressing && !B.classList.contains('is-drawing') ? safeList(() => tools.forSelection(id)).filter(t => !/^zoom|^fit$/.test(t.id)).sort((a, b) => rank(a) - rank(b)) : [];
    const stg = rect ? stageOf(id) : null, sb = stg ? stg.getBoundingClientRect() : null, whole = !!sb && rect.width * rect.height >= sb.width * sb.height * .6;   // the whole canvas is not a selection worth a bar
    if (!acts.length || whole || rect.width <= 0 && rect.height <= 0 || rect.bottom < 0 || rect.top > innerHeight) { if (selbar) { selbar.remove(); selbar = null; selSig = ''; } return; }
    const sig = id + '|' + (sel.kind || '') + '|' + (sel.id || '') + '|' + acts.map(t => t.id).join(',');
    if (!selbar || sig !== selSig) {
      selbar?.remove(); const head = acts.slice(0, innerWidth <= 700 ? 4 : 6), rest = acts.slice(head.length);
      const btn = t => el('button', { type: 'button', class: t.id === 'send' ? 'is-send' : t.id === 'delete' || t.id === 'ripple' ? 'is-danger' : null, 'data-tool': t.id, title: (t.hint || t.name) + (t.key ? ' (' + t.key + ')' : ''), 'aria-label': t.name, 'data-keys': t.key || null, onclick: () => { try { tools.run(t.id); } catch (e) { /* studio reports */ } } }, toolIcon(t), el('span', { text: SHORT[t.id] || t.name }));
      selbar = el('div', { class: 'nx-selbar' + (innerWidth <= 700 ? ' is-compact' : ''), role: 'toolbar', 'aria-label': 'Tools for ' + (sel.name || 'the selection') }, head.map(btn),
        rest.length ? el('button', { type: 'button', 'aria-label': 'More tools', 'aria-haspopup': 'true', title: 'More', onclick: e => menu(e.currentTarget, rest.map(t => ({ label: t.name, hint: t.key, run: () => { try { tools.run(t.id); } catch (x) { /* studio reports */ } } })), { label: 'More tools' }) }, icon('more'), el('span', { text: 'More' })) : null);
      layer.append(selbar); selSig = sig;
    }
    placeSel(rect);
  }
  // a selection can move without telling anyone (drag, scroll, zoom): follow it lightly while the bar is up
  setInterval(() => { if (!selbar && !pressing) return; if (document.hidden) return; drawSel(); }, 300);
  document.addEventListener('pointerdown', e => { if (e.target.closest?.('.nx-selbar,.nx-frail,.nx-wheel,.nx-menu,#nx-tray')) return; if (!e.target.closest?.('.nx-stage,#viewport')) return; pressing = true; if (selbar) { selbar.remove(); selbar = null; selSig = ''; } }, true);
  ['pointerup', 'pointercancel'].forEach(ev => document.addEventListener(ev, () => { if (pressing) { pressing = false; clearTimeout(selTick); selTick = setTimeout(drawSel, 120); } }, true));

  // the quick wheel: right-click, long-press or hold Q
  let wheel = null, ptr = { x: innerWidth / 2, y: innerHeight / 2, t: null };
  document.addEventListener('pointermove', e => { ptr.x = e.clientX; ptr.y = e.clientY; ptr.t = e.target; }, { passive: true });
  const closeWheel = () => { if (!wheel) return; const w = wheel; wheel = null; w.el.remove(); document.removeEventListener('pointerdown', w.away, true); w.back?.focus?.({ preventScroll: true }); };
  function wheelItems(id) {
    const tools = T(); if (!tools) return []; const ctxTools = safeList(() => tools.forSelection(id)).sort((a, b) => rank(a) - rank(b)), modes = safeList(() => tools.list(id)).filter(t => t.kind === 'mode' && t.enabled && !t.active);
    const pick = (ctxTools.length ? [...ctxTools.filter(t => t.id !== 'send' && t.id !== 'delete').slice(0, 3), ...modes] : modes).slice(0, 4).map(t => ({ label: SHORT[t.id] || t.name, node: toolIcon(t), run: () => tools.run(t.id) }));
    if (!pick.length) return [];
    pick.push({ label: 'Undo', node: icon('undo'), run: () => (typeof ctx.cmd === 'function' && ctx.commands?.has('undo') ? ctx.cmd('undo') : fallback.undo()) });
    if (ctxTools.some(t => t.id === 'send')) pick.push({ label: 'Send to', node: icon('send'), run: () => tools.run('send') });
    if (B.classList.contains('ai-on') && pick.length < 6) pick.push({ label: 'Ask', node: icon('sparkle'), run: () => (typeof ctx.cmd === 'function' && ctx.commands?.has('palette') ? ctx.cmd('palette') : null) });
    return pick.slice(0, 6);
  }
  function openWheel(x, y, hold) {
    closeWheel(); const id = here(), items = wheelItems(id); if (!items.length) return false;
    const name = el('div', { class: 'nx-wheel-name', 'aria-hidden': 'true' });
    const box = el('div', { class: 'nx-wheel', role: 'menu', 'aria-label': 'Quick tools' }, items.map((it, i) => el('button', { type: 'button', role: 'menuitem', style: '--a:' + Math.round(i * 360 / items.length) + 'deg', 'aria-label': it.label, onpointerenter: () => { name.textContent = it.label; }, onfocus: () => { name.textContent = it.label; }, onclick: () => { closeWheel(); try { it.run(); } catch (e) { /* studio reports */ } } }, it.node, el('span', { text: it.label.length > 9 ? '' : it.label }))),
      el('button', { type: 'button', class: 'nx-wheel-hub', 'aria-label': 'Close quick tools', onclick: closeWheel }, hold ? 'Q' : icon('close')), name);
    box.style.left = Math.max(100, Math.min(innerWidth - 100, x)) + 'px'; box.style.top = Math.max(100, Math.min(innerHeight - 124, y)) + 'px';
    const away = e => { if (!box.contains(e.target)) closeWheel(); };
    wheel = { el: box, away, hold: !!hold, back: document.activeElement }; layer.append(box); setTimeout(() => { if (wheel && wheel.el === box) document.addEventListener('pointerdown', away, true); }, 0);
    box.addEventListener('keydown', e => { const b = [...box.querySelectorAll('button[role=menuitem]')], i = b.indexOf(document.activeElement); if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeWheel(); } else if (/^Arrow/.test(e.key)) { e.preventDefault(); b[(i + (e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : -1) + b.length) % b.length].focus(); } });
    if (!hold) box.querySelector('button')?.focus({ preventScroll: true }); return true;
  }
  const typing = t => !!t && (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable || !!t.closest?.('#blockly,.blocklyWidgetDiv,.nx-scrim,.nx-ask,#modal'));
  const onStage = t => { const st = stageOf(here()); return !!st && !!t && st.contains(t) && !t.closest('button,a,input,select,textarea,[contenteditable="true"]'); };
  document.addEventListener('contextmenu', e => { if (e.defaultPrevented || !T() || !onStage(e.target) || here() === 'world') return; if (openWheel(e.clientX, e.clientY)) e.preventDefault(); });
  { let lp = 0, start = null, touches = 0;   // long-press with one finger; a second finger cancels it so pinch and two-finger taps pass through
    const stop = () => { clearTimeout(lp); lp = 0; start = null; };
    document.addEventListener('pointerdown', e => { if (e.pointerType !== 'touch') return; touches++; if (touches > 1) return stop(); if (!T() || !onStage(e.target) || here() === 'world') return; start = { x: e.clientX, y: e.clientY }; lp = setTimeout(() => { if (start && !B.classList.contains('is-drawing')) openWheel(start.x, start.y); stop(); }, 600); }, true);
    document.addEventListener('pointermove', e => { if (start && e.pointerType === 'touch' && Math.hypot(e.clientX - start.x, e.clientY - start.y) > 10) stop(); }, true);
    ['pointerup', 'pointercancel'].forEach(ev => document.addEventListener(ev, e => { if (e.pointerType !== 'touch') return; touches = Math.max(0, touches - 1); stop(); }, true)); }
  window.addEventListener('keydown', e => { if (e.key !== 'q' && e.key !== 'Q' || e.repeat || e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented || typing(e.target) || ctx.playing || wheel || here() === 'world') return; if (!T()) return; if (openWheel(ptr.x, ptr.y, true)) e.preventDefault(); });
  window.addEventListener('keyup', e => { if ((e.key === 'q' || e.key === 'Q') && wheel && wheel.hold) { const hot = wheel.el.querySelector('button[role=menuitem]:hover'); if (hot) hot.click(); else closeWheel(); } });

  // focus mode: the bars step back so the canvas has the screen; they return when the pointer reaches them
  let focusChip = null;
  function focusMode(on) { on = on == null ? !B.classList.contains('nx-focus') : !!on; B.classList.toggle('nx-focus', on); focusChip?.remove(); focusChip = null;
    if (on) { focusChip = el('button', { class: 'nx-chip nx-focus-chip', type: 'button', 'data-tone': 'info', title: 'Show the bars again (\\)', onclick: () => focusMode(false) }, icon('eye'), el('span', { text: 'Show bars' })); layer.append(focusChip); ctx.toast && ctx.toast('Focus mode. Move to an edge to see a bar, or press \\ to bring them all back.'); }
    return on; }
  window.addEventListener('keydown', e => { if (e.key !== '\\' || e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented || typing(e.target) || ctx.playing) return; e.preventDefault(); focusMode(); });

  let ft = 0; const refreshFloat = () => { cancelAnimationFrame(ft); ft = requestAnimationFrame(() => { drawRail(); drawSel(); }); };
  bus.on('tools', refreshFloat); bus.on('studio', () => { closeWheel(); railSig = ''; lastActive = null; refreshFloat(); setTimeout(refreshFloat, 300); });
  addEventListener('resize', () => { closeWheel(); refreshFloat(); }); bus.on('tray', () => setTimeout(refreshFloat, 50));
  new MutationObserver(refreshFloat).observe(B, { attributes: true, attributeFilter: ['data-page', 'class'] });

  ctx.hud = { status, chip, busy, menu, sweep, fill, fitBars, fitNav, fitNavs, keyLabel, focus: focusMode, wheel: openWheel, refreshTools: refreshFloat, lowPower: { get: () => B.classList.contains('lowfx'), set: v => setLow(v, true) }, motion: { get: () => !B.classList.contains('motion-off'), set: v => setMotion(v, true) } };
  ctx.shortcuts = shortcuts;
  const start = setInterval(() => { if (ctx.booting !== false) return; clearInterval(start); baseStatus(ctx.studio || 'world'); fitBars(); fitNavs(); setTimeout(fitNavs, 1500); }, 250);
}
