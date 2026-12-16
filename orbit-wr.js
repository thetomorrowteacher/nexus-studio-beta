// Nexus Studio — Orbit look, stage 4: Writing, Pre-Production, the dashboards, Learn and Arcade (styles: orbit.css section 11).
// Writing (Script, Story & World, Notes): a "Focus" switch on each studio's top bar dims the side panels and bars so only the
//   page is lit; a panel comes back while the pointer or keyboard is in it. The script page itself stays true white paper.
// Arcade / Playtest bot: the report opens with a gauge ring (green when the level can be finished, amber for things to look
//   at, red for stops) read from the report's own list, so it never disagrees with the words under it.
// Everything else in this stage is CSS: moulded shells, segmented tabs and device-module cards.
const D = document, H = D.documentElement, B = D.body, NS = 'http://www.w3.org/2000/svg';
const el = (t, a = {}, ...kids) => { const n = D.createElement(t); for (const [k, v] of Object.entries(a)) { if (v == null) continue; if (k === 'text') n.textContent = v; else n.setAttribute(k, v); } n.append(...kids); return n; };
const sv = (t, a = {}, ...kids) => { const n = D.createElementNS(NS, t); for (const [k, v] of Object.entries(a)) n.setAttribute(k, v); n.append(...kids); return n; };
const ls = { get: k => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* private mode */ } } };
const WRITING = ['script', 'story', 'notes'];

(async function boot() {
  let ctx = null; for (let i = 0; i < 300 && !((ctx = window.nexus) && ctx.orbit); i++) await new Promise(r => setTimeout(r, 100));
  if (!ctx || !ctx.orbit) return;
  const click = hi => ctx.orbit.click && ctx.orbit.click(hi);

  /* ---------- Writing focus ---------- */
  const isFocus = () => ls.get('nexus.orbit.focus') === '1';
  const setFocus = on => { ls.set('nexus.orbit.focus', on ? '1' : '0'); H.classList.toggle('orb-focus', on);
    D.querySelectorAll('.orb-focus-pill').forEach(b => b.setAttribute('aria-pressed', on ? 'true' : 'false')); };
  function addFocus() {
    for (const id of WRITING) { const top = D.querySelector('#' + id + ' > .st-top'); if (!top || top.querySelector('.orb-focus-pill')) continue;
      const b = el('button', { type: 'button', class: 'orb-pill orb-focus-pill', 'aria-pressed': isFocus() ? 'true' : 'false', title: 'Dim the side panels so only the page is lit' }, el('i', { 'aria-hidden': 'true' }), 'Focus');
      b.addEventListener('click', () => { click(); setFocus(!isFocus()); });
      const anchor = top.querySelector('.st-spacer'); anchor ? anchor.after(b) : top.append(b); }
  }
  H.classList.toggle('orb-focus', isFocus());

  /* ---------- Playtest gauge ---------- */
  function gauge(pt) {
    const items = [...pt.querySelectorAll('.pt-list .pt-sev')].map(s => s.dataset.s), stop = items.filter(s => s === 'stop').length, warn = items.filter(s => s === 'warn').length, other = items.length - stop - warn;
    const sig = stop + '/' + warn + '/' + other; let g = pt.querySelector(':scope > .orb-ptg'); if (g && g.dataset.sig === sig) return;
    const state = stop ? 'stop' : items.length ? 'warn' : 'ok', R = 30, C = 2 * Math.PI * R, ring = sv('svg', { viewBox: '0 0 72 72', 'aria-hidden': 'true' }, sv('circle', { cx: 36, cy: 36, r: R, class: 'trk' }));
    const segs = items.length ? [['stop', stop], ['warn', warn], ['note', other]] : [['ok', 1]], total = items.length || 1; let off = 0;
    for (const [k, n] of segs) { if (!n) continue; const len = C * n / total; ring.append(sv('circle', { cx: 36, cy: 36, r: R, class: 'seg ' + k, 'stroke-dasharray': Math.max(0, len - (items.length > 1 ? 3 : 0)) + ' ' + C, 'stroke-dashoffset': -off, transform: 'rotate(-90 36 36)' })); off += len; }
    const big = state === 'ok' ? 'OK' : String(stop || warn + other), word = state === 'ok' ? 'Can be finished' : state === 'stop' ? (stop === 1 ? 'stop' : 'stops') + ' · cannot be finished yet' : (items.length === 1 ? 'thing' : 'things') + ' to look at';
    const ng = el('div', { class: 'orb-ptg', 'data-state': state, 'data-sig': sig, 'aria-hidden': 'true' }, el('div', { class: 'ring' }, ring, el('b', { text: big })), el('span', { text: word }));
    g ? g.replaceWith(ng) : (pt.querySelector(':scope > h3') || pt.firstChild).after(ng);
  }

  /* ---------- keep it in step ---------- */
  let q = 0; const sync = () => { q = 0; if (!H.classList.contains('orbit')) return; addFocus(); D.querySelectorAll('.pt').forEach(gauge); };
  new MutationObserver(() => { if (!q) q = requestAnimationFrame(sync); }).observe(B, { childList: true, subtree: true });
  sync();
})();
