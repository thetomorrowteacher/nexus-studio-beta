// Nexus Studio — Orbit look. Styles: orbit.css. Classic = html without .orbit (Workspace settings switch, ctx.orbit.set).
// Adds: the pixel project readout and status LEDs in the top bar, the 3D lens (compass tick ring, live blueprint marks,
// telemetry), arc toolbars around a round Run button, a curved tool rail, working knobs on the device panel, magnetic
// side modules (pull off to float, drop back to dock; kept with workspace layouts), the Play minimap and hotbar, the
// Home studio dial and a once-per-session power-on. Arc and hotbar buttons are stand-ins that click the real controls,
// so ids (ribbon-play, btn-save, t-undo, t-redo, btn-export, t-draw3d, proj-name) and their handlers stay where they are.
import { icon } from './chrome.js';

const NS = 'http://www.w3.org/2000/svg', D = document, H = D.documentElement, B = D.body;
const $ = id => D.getElementById(id);
const el = (t, a = {}, ...kids) => { const n = D.createElement(t); for (const [k, v] of Object.entries(a)) { if (v == null) continue; if (k === 'text') n.textContent = v; else if (k.startsWith('on')) n.addEventListener(k.slice(2), v); else n.setAttribute(k, v); } n.append(...kids.flat().filter(x => x != null)); return n; };
const sv = (t, a = {}) => { const n = D.createElementNS(NS, t); for (const [k, v] of Object.entries(a)) n.setAttribute(k, v); return n; };
const ls = { get: k => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* private mode */ } } };
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches || B.classList.contains('lowfx') || B.classList.contains('motion-off');
const vis = n => !!n && n.getClientRects().length > 0 && getComputedStyle(n).visibility !== 'hidden' && +getComputedStyle(n).opacity > .05;
const isWorld = () => !B.dataset.page || B.dataset.page === 'world';

(async function boot() {
  let ctx = null; for (let i = 0; i < 300 && !(ctx = window.nexus) ?.bus; i++) await new Promise(r => setTimeout(r, 100));
  if (!ctx || !ctx.bus) return;
  const bus = ctx.bus;

  /* ---------- look on/off ---------- */
  let ready = false; const on = () => H.classList.contains('orbit');
  const setLook = (look, save) => { H.classList.toggle('orbit', look !== 'classic'); if (save) ls.set('nexus.look', look); if (!ready) return; dispatchEvent(new Event('resize')); layout(); compact(); ctx.orbit.setFloats(floats()); };
  ctx.orbit = { get: () => on() ? 'orbit' : 'classic', set: l => setLook(l, true), sound: v => { if (v === undefined) return ls.get('nexus.orbit.clicks') !== 'off'; ls.set('nexus.orbit.clicks', v ? 'on' : 'off'); } };
  setLook(ls.get('nexus.look') || 'orbit');

  /* ---------- detent clicks (Nexus had no UI sound set, so this is a tiny one; off with Settings or Low power) ---------- */
  let ac = null;
  const click = (hi) => { if (!ctx.orbit.sound() || B.classList.contains('lowfx')) return; try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); const t = ac.currentTime, o = ac.createOscillator(), g = ac.createGain();
    o.type = 'triangle'; o.frequency.setValueAtTime(hi ? 2400 : 1700, t); g.gain.setValueAtTime(.035, t); g.gain.exponentialRampToValueAtTime(.0001, t + .03); o.connect(g).connect(ac.destination); o.start(t); o.stop(t + .035); } catch (e) { /* no audio */ } };
  ctx.orbit.click = click;

  /* ---------- pixel project readout + LEDs ---------- */
  const pn = $('proj-name');
  if (pn && !pn.previousElementSibling?.classList.contains('orb-par')) { pn.before(el('span', { class: 'orb-par l', 'aria-hidden': 'true', text: '(' })); pn.after(el('span', { class: 'orb-par r', 'aria-hidden': 'true', text: ')' })); }
  let lastName = pn ? pn.value : '', typeT = 0;
  const typed = () => { if (calm()) return; H.classList.remove('orb-typing'); void H.offsetWidth; H.classList.add('orb-typing'); clearTimeout(typeT); typeT = setTimeout(() => H.classList.remove('orb-typing'), 1600); };
  const leds = el('span', { class: 'orb-leds', role: 'group', 'aria-label': 'Status lights' },
    ['save', 'pflx', 'net'].map(k => el('i', { class: 'orb-led', 'data-k': k, role: 'img', tabindex: '0' })));
  const tb = $('titlebar'); if (tb) { const g = tb.querySelector('.nx-global'); g ? g.before(leds) : tb.append(leds); }
  const led = (k, lit, busy, label) => { const n = leds.querySelector(`[data-k="${k}"]`); n.classList.toggle('on', lit); n.classList.toggle('busy', !!busy); n.title = label; n.setAttribute('aria-label', label); };
  const pflxLinked = () => !!H.dataset.warp; // set only by the PFLX skin bridge (bridge/ttt-skin.js) on a verified PFLX parent
  function paintLeds() {
    const chip = D.querySelector('.nx-chip[data-state]'), st = chip ? chip.dataset.state : 'saved', busy = st === 'saving' || st === 'dirty';
    led('save', true, busy, busy ? 'Saving on this device' : st === 'saved' ? 'Saved on this device' : 'Not saved yet: open the save chip');
    const p = pflxLinked(); led('pflx', p, false, p ? 'Connected to PFLX' : 'Not connected to PFLX (open Nexus from PFLX to link)');
    const off = !navigator.onLine; led('net', off, false, off ? 'Offline: your work still saves on this device' : 'Online');
    if (pn && pn.value !== lastName) { lastName = pn.value; typed(); }
  }
  setInterval(paintLeds, 600); addEventListener('online', paintLeds); addEventListener('nexus-skin-changed', paintLeds); addEventListener('offline', paintLeds); paintLeds();

  /* ---------- the 3D lens ---------- */
  const lens = el('div', { id: 'orb-lens', 'aria-hidden': 'true' }); B.append(lens);
  const svg = sv('svg'); lens.append(svg);
  const defs = sv('defs'); const pat = sv('pattern', { id: 'orb-bp', width: 24, height: 24, patternUnits: 'userSpaceOnUse' }); pat.append(sv('path', { d: 'M24 0H0V24', class: 'bgrid', fill: 'none' })); defs.append(pat); svg.append(defs);
  const G = { vig: sv('path', { class: 'vig', 'fill-rule': 'evenodd' }), bp: sv('path', { fill: 'url(#orb-bp)', 'fill-rule': 'evenodd', opacity: '.8' }), band: sv('rect', { class: 'ring-band' }), lo: sv('rect', { class: 'ring-lo' }), hi: sv('rect', { class: 'ring-hi' }), rim: sv('rect', { class: 'ring-rim' }),
    guide: sv('circle', { class: 'guide' }), spin: sv('g', { class: 'spin' }), ticks: sv('g'), cross: sv('g'), marks: sv('g') };
  G.spin.append(G.ticks); svg.append(G.bp, G.vig, G.guide, G.band, G.lo, G.hi, G.rim, G.spin, G.cross, G.marks);
  const txt = (cls, anchor) => { const t = sv('text', { class: 'mark ' + (cls || ''), 'text-anchor': anchor || 'start' }); G.marks.append(t); return t; };
  const M = { title: txt('title'), sel: txt('hot'), hdg: txt('', 'end'), grid: txt(), clock: txt('', 'end'), tele: txt('', 'middle'), hdgv: txt('hdg', 'middle') };
  for (let a = 0; a < 360; a += 5) { const big = a % 30 === 0; G.ticks.append(sv('line', { class: 'tick' + (big ? ' big' : ''), 'data-a': a, 'data-big': big ? 1 : 0 })); if (a % 90 === 0) { const t = sv('text', { class: 'card', 'text-anchor': 'middle', 'dominant-baseline': 'middle', 'data-a': a }); t.textContent = 'NESW'[a / 90]; G.ticks.append(t); } }
  let L = null, modeTurn = 0;
  function freeRect() {
    const W = innerWidth, Hh = innerHeight, vp = $('viewport'), q0 = vp && vis(vp) ? vp.getBoundingClientRect() : { left: 0, top: 0, right: W, bottom: Hh };
    let l = Math.max(12, q0.left + 8), r = Math.min(W - 12, q0.right - 8), t = Math.max(12, q0.top + 8), b = Math.min(Hh - 12, q0.bottom - 8);
    const hit = q => q.right > l && q.left < r && q.bottom > t && q.top < b;
    const side = id => { const n = $(id); if (!vis(n) || n.classList.contains('orb-float')) return false; const q = n.getBoundingClientRect(); if (!hit(q)) return false; if ((q.left + q.right) / 2 < (l + r) / 2) l = Math.max(l, q.right + 14); else r = Math.min(r, q.left - 14); return true; };
    side('left'); if (!side('right')) side('dock-rail'); side('px-panel');   // the 2D Parallax layers panel: keep the tool ring clear of it { const rb = $('ribbon'); if (vis(rb)) { const q = rb.getBoundingClientRect(); if (q.height > q.width * 1.5) side('ribbon'); } }
    ['titlebar', 'ribbon', 'scenebar'].forEach(id => { const n = $(id); if (!vis(n)) return; const q = n.getBoundingClientRect(); if (q.height > q.width) return; if (hit(q) && (q.top + q.bottom) / 2 < (t + b) / 2) t = Math.max(t, q.bottom + 10); });
    [$('bottom'), D.querySelector('#status .nx-status'), $('g2')].forEach(n => { if (!vis(n)) return; const q = n.getBoundingClientRect(); if (hit(q) && (q.top + q.bottom) / 2 > (t + b) / 2) b = Math.min(b, q.top - 8); });
    return { l, r, t, b, w: Math.max(0, r - l), h: Math.max(0, b - t) };
  }
  function layout() {
    if (!on()) return; const F = freeRect(); H.classList.toggle('orb-small', F.h < 300 || F.w < 380); const W = innerWidth, Hh = innerHeight, rect = W <= 1024 || B.classList.contains('tablet');
    const band = W >= 1700 ? 40 : 32, cx = F.l + F.w / 2, cy = F.t + F.h / 2;
    const R = Math.max(80, Math.min(F.w, F.h) / 2 - band / 2 - 4), rw = rect ? F.w - band - 8 : R * 2, rh = rect ? F.h - band - 8 : R * 2, rr = rect ? 46 : R;
    L = { cx, cy, R, band, rect, rw, rh, F };
    svg.setAttribute('viewBox', `0 0 ${W} ${Hh}`);
    const hole = rect ? roundRect(cx - rw / 2, cy - rh / 2, rw, rh, rr) : `M${cx - R} ${cy}a${R} ${R} 0 1 0 ${R * 2} 0a${R} ${R} 0 1 0 ${-R * 2} 0Z`;
    const outer = `M${F.l} ${F.t}H${F.r}V${F.b}H${F.l}Z`; G.vig.setAttribute('d', outer + hole); G.bp.setAttribute('d', outer + hole);
    [G.band, G.lo, G.hi, G.rim].forEach((n, i) => { const o = [0, band / 2, -band / 2, -band / 2 - 1][i]; n.setAttribute('x', cx - rw / 2 - o); n.setAttribute('y', cy - rh / 2 - o); n.setAttribute('width', rw + 2 * o); n.setAttribute('height', rh + 2 * o); n.setAttribute('rx', rect ? rr + o : R + o); });
    G.band.setAttribute('stroke-width', band);
    G.guide.setAttribute('cx', cx); G.guide.setAttribute('cy', cy); G.guide.setAttribute('r', Math.max(10, (rect ? Math.min(rw, rh) / 2 : R) * .62));
    G.spin.style.transformOrigin = `${cx}px ${cy}px`; G.ticks.style.display = rect ? 'none' : '';
    G.ticks.querySelectorAll('line').forEach(n => { const a = +n.dataset.a * Math.PI / 180, r0 = R - band / 2 + 3, r1 = r0 + (n.dataset.big === '1' ? 9 : 5); n.setAttribute('x1', cx + Math.sin(a) * r0); n.setAttribute('y1', cy - Math.cos(a) * r0); n.setAttribute('x2', cx + Math.sin(a) * r1); n.setAttribute('y2', cy - Math.cos(a) * r1); });
    G.ticks.querySelectorAll('text').forEach(n => { const a = +n.dataset.a * Math.PI / 180, r0 = R - band / 2 + 20; n.setAttribute('x', cx + Math.sin(a) * r0); n.setAttribute('y', cy - Math.cos(a) * r0); });
    G.cross.replaceChildren(...[[-12, 0, -4, 0], [4, 0, 12, 0], [0, -12, 0, -4], [0, 4, 0, 12]].map(([a, b, c, d]) => sv('line', { class: 'cross', x1: cx + a, y1: cy + b, x2: cx + c, y2: cy + d })));
    const pad = 14; M.title.setAttribute('x', F.l + pad); M.title.setAttribute('y', F.t + 18); M.title.textContent = '( NEXUS STUDIO )';
    M.sel.setAttribute('x', F.l + pad); M.sel.setAttribute('y', F.t + 34);
    M.hdg.setAttribute('x', F.r - pad); M.hdg.setAttribute('y', F.t + 18);
    M.grid.setAttribute('x', F.l + pad); M.grid.setAttribute('y', F.b - 12);
    M.clock.setAttribute('x', F.r - pad); M.clock.setAttribute('y', F.b - 12);
    M.tele.setAttribute('x', cx); M.tele.setAttribute('y', Math.min(F.b - 12, cy + (rect ? rh / 2 : R) + band / 2 + 14)); M.tele.style.display = F.b - (cy + R + band / 2) > 18 || rect ? '' : 'none';
    M.hdgv.setAttribute('x', cx); M.hdgv.setAttribute('y', cy - (rect ? rh / 2 : R) - band / 2 - 6); M.hdgv.style.display = rect ? 'none' : '';
    placeArcs(); curveRail();
  }
  const roundRect = (x, y, w, h, r) => `M${x + r} ${y}H${x + w - r}A${r} ${r} 0 0 1 ${x + w} ${y + r}V${y + h - r}A${r} ${r} 0 0 1 ${x + w - r} ${y + h}H${x + r}A${r} ${r} 0 0 1 ${x} ${y + h - r}V${y + r}A${r} ${r} 0 0 1 ${x + r} ${y}Z`;

  /* live blueprint data */
  const t0 = Date.now(); let frames = 0, fps = 0, fpsAt = performance.now();
  (function count() { frames++; const n = performance.now(); if (n - fpsAt > 1000) { fps = Math.round(frames * 1000 / (n - fpsAt)); frames = 0; fpsAt = n; } requestAnimationFrame(count); })();
  const f2 = v => (v >= 0 ? ' ' : '') + v.toFixed(2);
  let heading = 0;
  function tick() {
    if (!on() || !isWorld() || !L) return;
    const cam = ctx.camera; if (cam && ctx.THREE) { const d = new ctx.THREE.Vector3(); cam.getWorldDirection(d); heading = (Math.atan2(d.x, -d.z) * 180 / Math.PI + 360) % 360; }
    G.spin.style.transform = `rotate(${-heading + modeTurn}deg)`;
    const s = ctx.getSelected && ctx.getSelected();
    M.sel.textContent = s ? `SEL ${String(s.name || 'object').toUpperCase().slice(0, 18)}  X${f2(s.position.x)} Y${f2(s.position.y)} Z${f2(s.position.z)}` : 'SEL NONE';
    M.hdg.textContent = `HDG ${String(Math.round(heading)).padStart(3, '0')}°`; M.hdgv.textContent = String(Math.round(heading)).padStart(3, '0') + '°';
    const ss = $('t-snapsize'); M.grid.textContent = 'GRID ' + (ss ? (ss.value === 'off' ? 'OFF' : (+ss.value).toFixed(2)) : '—') + ($('t-snap')?.classList.contains('on') ? ' · SNAP' : '');
    const sec = Math.floor((Date.now() - t0) / 1000); M.clock.textContent = 'PRJ ' + [sec / 3600 | 0, (sec / 60 | 0) % 60, sec % 60].map(v => String(v).padStart(2, '0')).join(':');
    let n = 0; try { n = (ctx.things ? ctx.things() : []).length; } catch (e) { /* not ready */ } M.tele.textContent = `OBJ ${n}  ·  FPS ${fps}  ·  ${ctx.settings?.mode2d ? '2D' : '3D'}`;
  }
  setInterval(tick, 120);

  /* ---------- arcs around the ring (stand-ins for the real controls) ---------- */
  const arcs = el('div', { id: 'orb-arcs' }); B.append(arcs);
  const track = sv('svg', { class: 'orb-track' }); arcs.append(track);
  const proxy = (sel, label, ic, opt = {}) => { const real = () => typeof sel === 'function' ? sel() : D.querySelector(sel);
    const b = el('button', { type: 'button', class: 'orb-seg' + (opt.icon ? ' icon' : '') + (opt.keep ? ' keep' : ''), title: opt.title || label, 'aria-label': label, onclick: () => { const r = real(); if (r && !r.disabled) { r.click(); click(true); if (opt.turn) turn(); } } },
      icon(ic), opt.icon ? null : el('span', { class: 'lbl', text: label }));
    b._real = real; return b; };
  const TOP = [proxy('[data-tool="translate"]', 'Move', 'move', { turn: 1 }), proxy('[data-tool="rotate"]', 'Rotate', 'rotate', { turn: 1 }), proxy('[data-tool="scale"]', 'Scale', 'scale', { turn: 1 }),
    proxy('#t-draw3d', 'Draw', 'brush', { turn: 1, keep: 1 }), proxy('#t-mode', '2D / 3D', 'layers', { turn: 1 }), proxy('#t-scene', 'Scene', 'scene')];
  const BOT_L = [proxy('#t-undo', 'Undo', 'undo', { icon: 1 }), proxy('#t-redo', 'Redo', 'redo', { icon: 1 }), proxy('#t-dup', 'Duplicate', 'copy', { icon: 1 }), proxy('#t-del', 'Delete', 'trash', { icon: 1 })];
  const BOT_R = [proxy('[data-add="cube"]', 'Add a cube', 'cube', { icon: 1 }), proxy('[data-add="sphere"]', 'Add a sphere', 'sphere', { icon: 1 }), proxy('[data-add="pointlight"]', 'Add a light', 'bulb', { icon: 1 }), proxy('[data-add="player"]', 'Add the player', 'person', { icon: 1 })];
  const run = el('button', { type: 'button', class: 'orb-run', title: 'Play your world', 'aria-label': 'Run: play your world', onclick: () => { const r = $('btn-run'); if (r) { click(true); r.click(); } } }, icon('play'), el('span', { text: 'Run' }));
  TOP.forEach(b => b.classList.add('top')); arcs.append(...TOP, ...BOT_L, ...BOT_R, run);
  const turn = () => { modeTurn = (modeTurn + 12) % 360; tick(); };
  function placeOn(list, center, step, R, below) { const n = list.length; list.forEach((b, i) => { const a = (center + (i - (n - 1) / 2) * step) * Math.PI / 180, x = L.cx + Math.sin(a) * R, y = L.cy - Math.cos(a) * R;
    b.style.left = x + 'px'; b.style.top = y + 'px'; b.style.setProperty('--r', (below ? (a * 180 / Math.PI - 180) : a * 180 / Math.PI).toFixed(1) + 'deg'); b.style.setProperty('--dy', below ? '-8px' : '8px'); }); }
  function placeLine(list, y, x0, gap) { let x = x0; list.forEach(b => { b.style.left = x + 'px'; b.style.top = y + 'px'; b.style.setProperty('--r', '0deg'); x += (b.offsetWidth || 34) + gap; }); }
  function placeArcs() {
    if (!L) return; const { cx, cy, R, rect, rw, rh } = L, small = innerWidth <= 1440 || innerHeight <= 800;
    track.setAttribute('viewBox', `0 0 ${innerWidth} ${innerHeight}`); track.replaceChildren();
    if (rect) {   // 1024 and below: straight pill bars
      const tw = TOP.reduce((s, b) => s + (b.offsetWidth || 70) + 6, 0); placeLine(TOP, cy - rh / 2, cx - tw / 2 + 35, 6);
      const bw = [...BOT_L, ...BOT_R].length * 40 + 90; placeLine(BOT_L, cy + rh / 2, cx - bw / 2 + 17, 6); placeLine(BOT_R, cy + rh / 2, cx + 62, 6);
      run.style.left = cx + 'px'; run.style.top = cy + rh / 2 + 'px'; return; }
    const stepT = (small ? 34 : 78) / Math.max(1, R / 100) * (small ? 1.2 : 1), stepB = 40 / R * 180 / Math.PI;
    placeOn(TOP, 0, Math.min(stepT, 15), R, false); placeOn(BOT_L, 180 + (BOT_L.length + 1) / 2 * stepB + 4, -stepB, R, true); placeOn(BOT_R, 180 - (BOT_R.length + 1) / 2 * stepB - 4, -stepB, R, true);
    run.style.left = cx + 'px'; run.style.top = cy + R + 'px';
  }
  function syncArcs() { [...TOP, ...BOT_L, ...BOT_R].forEach(b => { const r = b._real(); if (!r) { b.hidden = true; return; } b.hidden = false; b.disabled = !!r.disabled; b.classList.toggle('on', r.classList.contains('on') || r.getAttribute('aria-pressed') === 'true'); });
    const m = $('t-mode'); if (m) TOP[4].querySelector('.lbl').textContent = (m.textContent || '').trim() === '2D' ? '2D' : '3D'; }
  setInterval(() => { if (on() && isWorld()) syncArcs(); }, 400);

  /* ---------- curved left rail ---------- */
  function curveRail() { const r = D.querySelector('.nx-frail'); if (!r) return; const tools = [...r.querySelectorAll('.nx-tool:not(.orb-cb)')], n = tools.length; const right = r.getBoundingClientRect().left > innerWidth / 2;
    tools.forEach((t, i) => { const u = n > 1 ? (i / (n - 1)) * 2 - 1 : 0, off = on() ? Math.round((1 - Math.sqrt(Math.max(0, 1 - u * u * .7))) * 22) : 0; t.style.setProperty('--cx', (right ? -off : off) + 'px'); }); }
  new MutationObserver(() => curveRail()).observe($('nx-layer') || B, { childList: true, subtree: true });

  /* ---------- device panel: knobs ---------- */
  const right = $('right');
  const KN = [
    { k: 'size', label: 'Size', min: .1, max: 10, get: o => o.scale.x, fmt: v => '×' + v.toFixed(2), step: v => v * .05, detent: .1 },
    { k: 'turn', label: 'Turn', min: -180, max: 180, get: o => Math.round(new ctx.THREE.Euler().setFromQuaternion(o.quaternion, 'YXZ').y * 180 / Math.PI), fmt: v => Math.round(v) + '°', step: () => 1, detent: 15 },
    { k: 'hue', label: 'Colour', min: 0, max: 359, get: o => { const m = mats(o)[0]; if (!m) return 0; const hsl = {}; m.color.getHSL(hsl); return Math.round(hsl.h * 360); }, fmt: v => Math.round(v) + '° hue', step: () => 2, detent: 15 }];
  const mats = o => { const out = []; o.traverse(c => { if (!c.isMesh) return; (Array.isArray(c.material) ? c.material : [c.material]).forEach(m => { if (m && m.color && !out.includes(m)) out.push(m); }); }); return out; };
  const knobs = el('div', { class: 'orb-knobs', role: 'group', 'aria-label': 'Quick controls for the selection' });
  const kUI = KN.map(K => { const dial = el('div', { class: 'orb-dial', role: 'slider', tabindex: '0', 'aria-label': K.label + ' of the selected object', 'aria-valuemin': K.min, 'aria-valuemax': K.max }, el('i'));
    const chip = el('span', { class: 'orb-chip', 'aria-hidden': 'true', text: '—' }); const w = el('div', { class: 'orb-knob' }, el('b', { text: K.label }), dial, chip); knobs.append(w); return { K, dial, chip }; });
  if (right) right.append(knobs);
  let drag = null;
  const begin = (o) => ({ o, p: o.position.clone(), q: o.quaternion.clone(), s: o.scale.clone(), cols: mats(o).map(m => [m, m.color.clone()]) });
  function setVal(U, o, v, base) { const K = U.K; v = Math.max(K.min, Math.min(K.max, v));
    if (K.k === 'size') { const f = v / Math.max(1e-6, base.s.x); o.scale.set(base.s.x * f, base.s.y * f, base.s.z * f); }
    if (K.k === 'turn') { const e = new ctx.THREE.Euler().setFromQuaternion(base.q, 'YXZ'); e.y = v * Math.PI / 180; o.quaternion.setFromEuler(e); }
    if (K.k === 'hue') base.cols.forEach(([m, c]) => { const hsl = {}; c.getHSL(hsl); m.color.setHSL(v / 360, hsl.s, hsl.l); });
    bus.emit('transform', o); return v; }
  function commit(U, o, base) { if (U.K.k === 'hue') { const after = mats(o).map(m => [m, m.color.clone()]); if (after.every(([m, c], i) => base.cols[i] && c.equals(base.cols[i][1]))) return;
      const put = list => { list.forEach(([m, c]) => m.color.copy(c)); bus.emit('changed', o); }; ctx.pushCmd && ctx.pushCmd({ undo: () => put(base.cols), redo: () => put(after) }); bus.emit('changed', o); return; }
    ctx.recordTransform && ctx.recordTransform(o, base); }
  function paintKnobs() { const o = ctx.getSelected && ctx.getSelected();
    kUI.forEach(U => { const ok = !!o && !(o.userData && o.userData.locked) && (U.K.k !== 'hue' || mats(o).length); U.dial.setAttribute('aria-disabled', String(!ok));
      if (!ok) { U.chip.textContent = '—'; U.dial.style.setProperty('--a', '-135deg'); U.dial.style.setProperty('--p', '0deg'); U.dial.setAttribute('aria-valuetext', 'Select an object first'); return; }
      const v = U.K.get(o), K = U.K, p = K.k === 'size' ? Math.log(v / K.min) / Math.log(K.max / K.min) : (v - K.min) / (K.max - K.min), a = -135 + Math.max(0, Math.min(1, p)) * 270;
      U.dial.style.setProperty('--a', a + 'deg'); U.dial.style.setProperty('--p', (a + 135) + 'deg'); U.chip.textContent = K.fmt(v); U.dial.setAttribute('aria-valuenow', String(+v.toFixed(2))); U.dial.setAttribute('aria-valuetext', K.fmt(v)); }); }
  kUI.forEach(U => {
    const step = (dir, big) => { const o = ctx.getSelected(); if (!o || U.dial.getAttribute('aria-disabled') === 'true') return; const base = begin(o), v0 = U.K.get(o), K = U.K;
      const v = K.k === 'size' ? v0 * Math.pow(big ? 1.5 : 1.1, dir) : (Math.round(v0 / K.detent) + dir * (big ? 3 : 1)) * K.detent; const wrap = K.k === 'hue' ? ((v % 360) + 360) % 360 : v;
      setVal(U, o, wrap, base); commit(U, o, base); click(); paintKnobs(); };
    U.dial.addEventListener('keydown', e => { const m = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1, PageUp: 1, PageDown: -1 }[e.key]; if (m) { e.preventDefault(); step(m, e.key.startsWith('Page') || e.shiftKey); } });
    U.dial.addEventListener('wheel', e => { e.preventDefault(); step(e.deltaY < 0 ? 1 : -1, e.shiftKey); }, { passive: false });
    U.dial.addEventListener('pointerdown', e => { const o = ctx.getSelected(); if (!o || U.dial.getAttribute('aria-disabled') === 'true' || !e.isPrimary) return; e.preventDefault(); U.dial.setPointerCapture(e.pointerId); U.dial.focus();
      drag = { U, o, base: begin(o), y: e.clientY, v0: U.K.get(o), det: null }; });
    U.dial.addEventListener('pointermove', e => { if (!drag || drag.U !== U) return; const dy = drag.y - e.clientY, K = U.K; let v;
      if (K.k === 'size') v = drag.v0 * Math.exp(dy * .01); else v = drag.v0 + dy * (K.k === 'turn' ? 1.2 : 1.5);
      if (K.k === 'hue') v = ((v % 360) + 360) % 360; else if (K.k === 'turn') v = Math.max(-180, Math.min(180, v));
      v = setVal(U, drag.o, v, drag.base); const d = Math.floor((K.k === 'size' ? Math.log(v) / Math.log(1.1) : v / K.detent)); if (drag.det !== null && d !== drag.det) click(); drag.det = d; paintKnobs(); });
    const end = () => { if (!drag || drag.U !== U) return; commit(U, drag.o, drag.base); drag = null; paintKnobs(); };
    U.dial.addEventListener('pointerup', end); U.dial.addEventListener('pointercancel', end);
  });
  bus.on('select', paintKnobs); bus.on('transform', () => { if (!drag) paintKnobs(); }); bus.on('changed', () => { if (!drag) paintKnobs(); }); setInterval(() => { if (!drag && on()) paintKnobs(); }, 700);

  /* ---------- magnetic side modules + collapse to tabs ---------- */
  const FK = 'nexus.orbit.float';
  const floats = () => { try { return JSON.parse(ls.get(FK) || '{}') || {}; } catch (e) { return {}; } };
  const applyFloat = (id, pos) => { const n = $(id); if (!n) return; if (pos && on() && !B.classList.contains('tablet') && !B.classList.contains('phone')) { n.classList.add('orb-float'); n.style.left = Math.max(8, Math.min(innerWidth - 120, pos.x)) + 'px'; n.style.top = Math.max(8, Math.min(innerHeight - 80, pos.y)) + 'px'; n.style.right = 'auto'; }
    else { n.classList.remove('orb-float'); n.style.left = n.style.top = n.style.right = ''; } };
  ctx.orbit.floats = () => floats(); ctx.orbit.setFloats = f => { const v = f && typeof f === 'object' ? f : {}; ls.set(FK, JSON.stringify(v)); ['left', 'right'].forEach(id => applyFloat(id, v[id])); layout(); };
  ['left', 'right'].forEach(id => { const P = $(id); if (!P) return;
    const grip = el('button', { type: 'button', class: 'orb-grip', title: 'Drag to pull this module off and float it. Drop it back by its edge to dock it. Enter docks or floats it.', 'aria-label': 'Pull off or dock this panel' });
    const chev = el('button', { type: 'button', class: 'orb-chev', title: id === 'right' ? 'Fold the panel to its tabs' : 'Hide the list', 'aria-label': id === 'right' ? 'Fold the panel to its tabs' : 'Hide the list', text: id === 'right' ? '›' : '‹' });
    P.append(grip, chev);
    chev.addEventListener('click', () => { if (id === 'right') { const f = !P.classList.contains('orb-tabs'); P.classList.toggle('orb-tabs', f); ls.set('nexus.orbit.rtabs', f ? '1' : '0'); chev.textContent = f ? '‹' : '›'; } else { const b = D.querySelector('#dock-rail [data-dock="left"], #dock-rail button'); B.classList.remove('dk-left'); } dispatchEvent(new Event('resize')); setTimeout(layout, 60); });
    grip.addEventListener('keydown', e => { if (e.key !== 'Enter' && e.key !== ' ') return; e.preventDefault(); const f = floats(); if (f[id]) delete f[id]; else { const q = P.getBoundingClientRect(); f[id] = { x: q.left + (id === 'left' ? 40 : -40), y: q.top + 30 }; } ctx.orbit.setFloats(f); });
    let g = null, hint = null;
    grip.addEventListener('pointerdown', e => { if (!e.isPrimary) return; e.preventDefault(); grip.setPointerCapture(e.pointerId); const q = P.getBoundingClientRect(); const wasFloat = P.classList.contains('orb-float');
      if (!wasFloat) { P.style.left = ''; } const home = wasFloat ? null : q; g = { dx: e.clientX - q.left, dy: e.clientY - q.top, home: home || dockRect(id), moved: false }; });
    grip.addEventListener('pointermove', e => { if (!g) return; const x = e.clientX - g.dx, y = e.clientY - g.dy; if (!g.moved && Math.hypot(x - P.getBoundingClientRect().left, y - P.getBoundingClientRect().top) < 24) return; g.moved = true;
      applyFloat(id, { x, y }); const near = Math.abs(x - g.home.left) < 70 && Math.abs(y - g.home.top) < 90; if (!hint) { hint = el('div', { class: 'orb-snap-hint' }); B.append(hint); }
      Object.assign(hint.style, { left: g.home.left + 'px', top: g.home.top + 'px', width: g.home.width + 'px', height: g.home.height + 'px', opacity: near ? '1' : '.35' }); layout(); });
    grip.addEventListener('pointerup', e => { if (!g) return; const f = floats(); if (g.moved) { const q = P.getBoundingClientRect(); const near = Math.abs(q.left - g.home.left) < 70 && Math.abs(q.top - g.home.top) < 90; if (near) { delete f[id]; click(true); } else f[id] = { x: q.left, y: q.top }; ctx.orbit.setFloats(f); } g = null; if (hint) { hint.remove(); hint = null; } });
  });
  const dockRect = id => { const n = $(id), was = n.className, st = n.getAttribute('style'); n.classList.remove('orb-float'); n.removeAttribute('style'); const q = n.getBoundingClientRect(); n.className = was; if (st) n.setAttribute('style', st); return { left: q.left, top: q.top, width: q.width, height: q.height }; };
  function compact() { if (!right) return; const auto = innerWidth <= 1440 || innerHeight <= 800, saved = ls.get('nexus.orbit.rtabs'); const f = on() && (saved === '1' || (saved == null && auto)); right.classList.toggle('orb-tabs', f); const c = right.querySelector('.orb-chev'); if (c) c.textContent = f ? '‹' : '›'; }
  right && right.querySelector('nav.tabs')?.addEventListener('click', e => { if (!e.target.closest('button') || !right.classList.contains('orb-tabs')) return; right.classList.remove('orb-tabs'); ls.set('nexus.orbit.rtabs', '0'); setTimeout(layout, 50); });
  let lastAuto = innerWidth <= 1440 || innerHeight <= 800;
  addEventListener('resize', () => { const a = innerWidth <= 1440 || innerHeight <= 800; if (a !== lastAuto) { lastAuto = a; try { localStorage.removeItem('nexus.orbit.rtabs'); } catch (e) { /* */ } compact(); } requestAnimationFrame(layout); });
  compact(); ctx.orbit.setFloats(floats());

  /* ---------- Play: minimap lens + curved hotbar ---------- */
  const mini = el('div', { id: 'orb-mini', role: 'img', 'aria-label': 'Minimap: you are the arrow in the middle' }); const mc = el('canvas', { width: 300, height: 300 }); mini.append(mc, el('span', { text: 'MAP' })); B.append(mini);
  const hot = el('div', { id: 'orb-hotbar', class: 'orb-bezel', role: 'toolbar', 'aria-label': 'Play controls' }); B.append(hot);
  const hb = (sel, label, ic, cls) => el('button', { type: 'button', class: cls || '', title: label, 'aria-label': label, onclick: () => { const r = D.querySelector(sel); r && r.click(); } }, icon(ic));
  hot.append(hb('#btn-stop', 'Stop and edit (Esc)', 'stop', 'stop'), hb('#btn-present', 'Fill the screen', 'expand'), hb('#btn-help', 'Help', 'help'));
  [...hot.children].forEach((b, i, a) => b.style.setProperty('--hy', (-Math.sin(i / Math.max(1, a.length - 1) * Math.PI / 2) * 10).toFixed(1) + 'px'));
  const cssv = n => getComputedStyle(H).getPropertyValue(n).trim();
  function drawMini() { if (!B.classList.contains('playing') || !on()) return; const g = mc.getContext('2d'), W = 300, cam = ctx.camera; if (!cam) return; g.clearRect(0, 0, W, W);
    const d = new ctx.THREE.Vector3(); cam.getWorldDirection(d); const yaw = Math.atan2(d.x, -d.z), c = cam.position, sc = 6;
    g.save(); g.translate(W / 2, W / 2); g.rotate(-yaw); g.strokeStyle = cssv('--line'); g.lineWidth = 1; for (let i = -10; i <= 10; i++) { g.beginPath(); g.moveTo(i * 30, -300); g.lineTo(i * 30, 300); g.moveTo(-300, i * 30); g.lineTo(300, i * 30); g.stroke(); }
    let list = []; try { list = ctx.things(); } catch (e) { /* */ }
    list.forEach(o => { const p = o.getWorldPosition ? o.getWorldPosition(new ctx.THREE.Vector3()) : o.position, x = (p.x - c.x) * sc, y = (p.z - c.z) * sc; if (Math.abs(x) > 160 || Math.abs(y) > 160) return; const k = o.userData || {};
      g.fillStyle = k.kind === 'coin' || /coin|gem|star/i.test(o.name) ? cssv('--warn') : /enemy|robot|guard/i.test(o.name) ? cssv('--bad') : cssv('--mute'); g.beginPath(); g.arc(x, y, 4, 0, 6.283); g.fill(); });
    g.restore(); g.fillStyle = cssv('--ac'); g.beginPath(); g.moveTo(W / 2, W / 2 - 13); g.lineTo(W / 2 + 9, W / 2 + 9); g.lineTo(W / 2, W / 2 + 4); g.lineTo(W / 2 - 9, W / 2 + 9); g.closePath(); g.fill(); }
  setInterval(drawMini, 200);

  /* ---------- Home: the studio dial ---------- */
  const STU = [['world', '3D & Games', 'Build worlds and games you can walk around in, then press Run.', '--ai'], ['game2d', '2D game', 'Make a side-on or top-down game with sprites and levels.', '--go'], ['arcade', 'Arcade', 'Play and remix games your class has made.', '--go'],
    ['design', 'Design', 'Lay out posters, posts and app screens with vector shapes.', '--ac'], ['art', 'Art', 'Paint, draw and animate frame by frame.', '--warn'], ['sound', 'Sound', 'Make beats, melodies and mixes.', '--ac'],
    ['video', 'Video', 'Cut clips, add titles, music and colour.', '--mag'], ['plan', 'Pre-Production', 'Plan it first: whiteboard, storyboard, story and script.', '--vi']];
  let pick = +(ls.get('nexus.orbit.dial') || 0) % STU.length;
  function openStudio(id) { ctx.closeHomePage && ctx.closeHomePage(); if (id === 'game2d') { ctx.setMode2d && ctx.setMode2d(true); ctx.goStudio('world'); } else if (id === 'world') { if (ctx.settings?.mode2d) ctx.setMode2d(false); ctx.goStudio('world'); } else ctx.goStudio(id); }
  function dialModule() {
    const N = STU.length, step = 360 / N, size = 300, c = size / 2, R = 118;
    const wrap = el('div', { class: 'orb-dialwrap' }); const s = sv('svg', { viewBox: `0 0 ${size} ${size}` });
    const ring = sv('g', { class: 'orb-sring', tabindex: '0', role: 'slider', 'aria-label': 'Studio dial: turn to pick a studio', 'aria-valuemin': '1', 'aria-valuemax': String(N) });
    const rot = sv('g', { class: 'rot' }); rot.style.transformOrigin = `${c}px ${c}px`;
    ring.append(sv('circle', { class: 'face', cx: c, cy: c, r: R + 26 }), sv('circle', { class: 'band', cx: c, cy: c, r: R })); ring.append(rot);
    for (let a = 0; a < 360; a += step / 3) { const r = a * Math.PI / 180, big = Math.abs(a % step) < .01; rot.append(sv('line', { class: 'det', x1: c + Math.sin(r) * (R + 26), y1: c - Math.cos(r) * (R + 26), x2: c + Math.sin(r) * (R + (big ? 16 : 21)), y2: c - Math.cos(r) * (R + (big ? 16 : 21)), opacity: big ? 1 : .5 })); }
    const labs = STU.map(([id, name, , col], i) => { const r = i * step * Math.PI / 180, x = c + Math.sin(r) * R, y = c - Math.cos(r) * R; const g = sv('g', { transform: `rotate(${i * step} ${x} ${y})` });
      const dot = sv('circle', { class: 'dot', cx: c + Math.sin(r) * (R + 15), cy: c - Math.cos(r) * (R + 15), r: 3.2, fill: `var(${col})` }); rot.append(dot); const t = sv('text', { class: 'lab', x, y: y + 4, 'text-anchor': 'middle' }); t.textContent = name.length > 11 ? name.split(' ')[0] : name;
      g.append(t); g.addEventListener('click', () => set(i, true)); rot.append(g); t._g = g; t._xy = [x, y, i * step]; return t; });
    const upright = () => labs.forEach(t => { const [x, y, a] = t._xy, w = ((a + ang) % 360 + 360) % 360, flip = w > 90 && w < 270; t._g.setAttribute('transform', `rotate(${a + (flip ? 180 : 0)} ${x} ${y})`); t.setAttribute('y', y + (flip ? -4 : 4)); t.setAttribute('dominant-baseline', flip ? 'hanging' : 'auto'); });
    s.append(ring, sv('path', { class: 'notch', d: `M${c - 8} 4L${c + 8} 4L${c} 16Z` })); wrap.append(s);
    const cont = D.querySelector('#home-page .hp-resume .run'), name = D.querySelector('#home-page .hp-resume h1');
    const hub = el('button', { type: 'button', class: 'orb-hub', title: cont ? cont.textContent + (name ? ': ' + name.textContent : '') : 'Continue', onclick: () => { const b = D.querySelector('#home-page .hp-resume .run'); b ? b.click() : openStudio(STU[pick][0]); } },
      el('span', { text: cont && /continue/i.test(cont.textContent) ? 'Continue' : 'Start' }), name ? el('small', { text: name.textContent }) : null);
    wrap.append(hub);
    const cardBox = el('div', { class: 'orb-cardbox', 'aria-live': 'polite' });
    let ang = -pick * step;
    function set(i, snd) { pick = ((i % N) + N) % N; ls.set('nexus.orbit.dial', String(pick)); ang = -pick * step + Math.round((ang + pick * step) / 360) * 360; rot.classList.remove('drag'); rot.style.transform = `rotate(${ang}deg)`; upright();
      labs.forEach((t, k) => t.classList.toggle('on', k === pick)); const [id, nm, blurb, col] = STU[pick]; ring.setAttribute('aria-valuenow', String(pick + 1)); ring.setAttribute('aria-valuetext', nm);
      const card = el('div', { class: 'orb-card', style: `--c:var(${col})` }, el('small', { text: 'Studio ' + (pick + 1) + ' of ' + N }), el('h3', { text: nm }), el('p', { text: blurb }),
        el('div', { class: 'hp-row' }, el('button', { type: 'button', class: 'primary', onclick: () => openStudio(id) }, 'Open ' + nm)));
      cardBox.replaceChildren(card); if (snd) click(true); }
    ring.addEventListener('keydown', e => { const m = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (m) { e.preventDefault(); ang -= m * step; set(pick + m, true); } else if (e.key === 'Enter') openStudio(STU[pick][0]); else if (e.key === 'Home') { e.preventDefault(); set(0, true); } });
    ring.addEventListener('wheel', e => { e.preventDefault(); const m = e.deltaY > 0 ? 1 : -1; ang -= m * step; set(pick + m, true); }, { passive: false });
    let dg = null; const angOf = e => { const q = s.getBoundingClientRect(); return Math.atan2(e.clientX - (q.left + q.width / 2), -(e.clientY - (q.top + q.height / 2))) * 180 / Math.PI; };
    ring.addEventListener('pointerdown', e => { if (!e.isPrimary || e.target.closest('.lab')) return; ring.setPointerCapture(e.pointerId); dg = { a: angOf(e), base: ang, det: pick, moved: false }; rot.classList.add('drag'); });
    ring.addEventListener('pointermove', e => { if (!dg) return; let d = angOf(e) - dg.a; d = ((d + 540) % 360) - 180; if (Math.abs(d) > 2) dg.moved = true; dg.a = angOf(e); dg.base += d; ang = dg.base; rot.style.transform = `rotate(${ang}deg)`; upright(); const i = ((Math.round(-ang / step) % N) + N) % N; if (i !== dg.det) { dg.det = i; click(); labs.forEach((t, k) => t.classList.toggle('on', k === i)); } });
    const up = () => { if (!dg) return; const i = Math.round(-ang / step); const moved = dg.moved; dg = null; ang = -i * step; if (moved) set(i, true); else rot.classList.remove('drag'); };
    ring.addEventListener('pointerup', up); ring.addEventListener('pointercancel', up);
    rot.style.transform = `rotate(${ang}deg)`; set(pick, false);
    return el('section', { class: 'orb-home', 'aria-label': 'Studio dial' }, el('h2', { text: '( NEXUS STUDIO )' }), wrap, cardBox);
  }
  const home = $('home-page');
  if (home) new MutationObserver(() => { if (!on()) return; const col = home.querySelector('.hp-col'); if (col && !col.querySelector('.orb-home')) col.prepend(dialModule()); }).observe(home, { childList: true });

  /* ---------- power-on, once per session ---------- */
  // inside PFLX it waits for the reveal (see hud.js); the once-per-session mark is only spent when it actually runs
  const afterReveal = fn => { let done = false; const go = () => { if (done) return; done = true; removeEventListener('nexus-reveal', go); clearInterval(iv); fn(); }; if (!window.NEXUS_HOLD_BOOT) return fn(); addEventListener('nexus-reveal', go); const iv = setInterval(() => { if (!window.NEXUS_HOLD_BOOT) go(); }, 100); };
  afterReveal(() => { let booted = false; try { booted = sessionStorage.getItem('nexus.orbit.on') === '1'; sessionStorage.setItem('nexus.orbit.on', '1'); } catch (e) { booted = true; }
  if (!booted && on() && !calm()) { H.classList.add('orb-power'); const stop = () => { H.classList.remove('orb-power'); removeEventListener('pointerdown', stop, true); removeEventListener('keydown', stop, true); };
    addEventListener('pointerdown', stop, true); addEventListener('keydown', stop, true); setTimeout(stop, 1150); } });

  bus.on('studio', () => { setTimeout(() => { layout(); compact(); }, 80); arcs.classList.remove('in'); void arcs.offsetWidth; arcs.classList.add('in'); });
  bus.on('mode', () => setTimeout(layout, 60));
  new MutationObserver(() => requestAnimationFrame(layout)).observe(B, { attributes: true, attributeFilter: ['class'] });
  // the 2D editor's strips grow when its level panel opens: keep the Run dial above them
  { let g2seen = null; const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(() => setTimeout(layout, 30)) : null;
    new MutationObserver(() => { const g = $('g2'); if (ro && g && g !== g2seen) { if (g2seen) ro.unobserve(g2seen); g2seen = g; ro.observe(g); } }).observe(B, { childList: true, subtree: true }); }
  ready = true; setTimeout(layout, 200); setTimeout(layout, 1500); tick();
})();
