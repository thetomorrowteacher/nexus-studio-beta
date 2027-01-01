// Nexus Studio — Design Studio, interface and web mode: links between pages, a full-screen click-through player,
// an inspect panel and a static website export. design.js calls initProto(ctx, api); nothing here publishes anything.
// Saved data: page.id (optional) and item.link = { to: pageId, fx: 'fade'|'slide'|'pop'|'none' } (optional).
import { frameCss, packFontCss } from './packs.js';
import { h } from './ui.js';
import { paintChart } from './datavis.js';
import { phoneCss } from './dlayout.js';

const FX = { fade: 'Fade', slide: 'Slide', pop: 'Pop', smart: 'Smart animate (matching items move)', none: 'No motion' };
const uid = () => 'p' + Math.random().toString(36).slice(2, 9);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pc = (v, of) => +(v / of * 100).toFixed(3) + '%';
const COL = /^#[0-9a-f]{3,8}$/i, col = (c, d) => (typeof c === 'string' && COL.test(c) ? c : d);
const TILT = { soft: 8, strong: 16 };   // 3D card tilt: how far an item leans toward the pointer, in degrees
const tiltOf = it => (it && TILT[it.tilt]) || 0;
const fxOk = f => (Object.prototype.hasOwnProperty.call(FX, f) ? f : 'fade');

async function sha(text) {
  try { const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)); return [...new Uint8Array(b)].slice(0, 8).map(x => x.toString(16).padStart(2, '0')).join(''); }
  catch (e) { let a = 0x811c9dc5, b = 0x1b873593; for (let i = 0; i < text.length; i++) { const c = text.charCodeAt(i); a = Math.imul(a ^ c, 16777619); b = Math.imul(b ^ c, 2246822519) + a | 0; } return (a >>> 0).toString(16).padStart(8, '0') + (b >>> 0).toString(16).padStart(8, '0'); }
}

export function initProto(ctx, api) {
  // api: { D(), page(), sel(), goPage(i), commit(), decode(page), pageCanvas(i), img(src), fonts, title() }
  const pages = () => api.D().pages;
  const pageId = p => { if (!p.id) p.id = uid(); return p.id; };
  const indexOf = id => (id ? pages().findIndex(p => p.id === id) : -1);
  const linkOf = it => { const l = it && it.link; if (!l || typeof l !== 'object') return null; const i = indexOf(l.to); return i < 0 ? null : { i, fx: fxOk(l.fx) }; };

  /* ---------- details panel: link + inspect ---------- */
  function cssOf(it) {
    const D = api.D(), out = ['position: absolute;', `left: ${Math.round(it.x)}px;`, `top: ${Math.round(it.y)}px;`, `width: ${Math.round(it.w)}px;`, `height: ${Math.round(it.h)}px;`];
    if (it.t === 'text') { out.push(`font: ${it.weight || 700} ${Math.round(it.size)}px/${it.lh || 1.15} ${(api.fonts[it.font || 'display'] || api.fonts.display)[1]};`, `color: ${col(it.color, '#000')};`, `text-align: ${it.align || 'left'};`); if (it.caps) out.push('text-transform: uppercase;'); }
    else if (it.t === 'line') out.push(`border-top: ${it.sw || 8}px solid ${col(it.fill, '#fff')};`);
    else { if (it.t !== 'img' && it.t !== 'path' && it.fill) out.push(`background: ${col(it.fill, '#000')};`); if (it.stroke && it.sw) out.push(`border: ${it.sw}px solid ${col(it.stroke, '#000')};`); if (it.t === 'ellipse') out.push('border-radius: 50%;'); else if (it.radius) out.push(`border-radius: ${Math.round(it.radius)}px;`); }
    if (it.rot) out.push(`transform: rotate(${it.rot}deg);`); if (it.op != null && it.op !== 1) out.push(`opacity: ${it.op};`);
    return `/* page ${D.w} x ${D.h} */\n` + out.join('\n');
  }
  function panel(it) {
    if (!it) { const n = pages().reduce((a, p) => a + p.items.filter(x => linkOf(x)).length, 0);
      return h('div', { class: 'dz-proto nx-panel' }, h('h4', { class: 'nx-head' }, 'Prototype'), h('p', { class: 'hint' }, n ? n + (n === 1 ? ' link' : ' links') + ' between pages. Press Present to click through them.' : 'Pick anything on the page, then choose where a click on it should go. Press Present to try it.')); }
    const cur = linkOf(it), self = api.page();
    const to = h('select', { 'aria-label': 'When clicked, go to', onchange: e => { const v = e.target.value; if (v === '') delete it.link; else it.link = { to: pageId(pages()[+v]), fx: fxOk(it.link && it.link.fx) }; api.commit(); } },
      h('option', { value: '', selected: !cur }, 'Nowhere'), pages().map((p, i) => i === self ? null : h('option', { value: String(i), selected: !!cur && cur.i === i }, 'Page ' + (i + 1))));
    const fx = h('select', { 'aria-label': 'How the next page arrives', disabled: !cur, onchange: e => { if (it.link) { it.link.fx = fxOk(e.target.value); api.commit(); } } }, Object.entries(FX).map(([k, l]) => h('option', { value: k, selected: !!cur && cur.fx === k }, l)));
    const css = cssOf(it), pre = h('pre', { class: 'dz-css', tabindex: 0, 'aria-label': 'CSS for this item' }); pre.textContent = css;
    const colours = [['Text', it.t === 'text' ? it.color : null], ['Fill', it.t !== 'text' && it.t !== 'img' ? it.fill : null], ['Outline', it.stroke && it.sw ? it.stroke : null]].filter(c => c[1]);
    return h('div', { class: 'dz-proto nx-panel' },
      h('h4', { class: 'nx-head' }, 'Link'),
      pages().length < 2 ? h('p', { class: 'hint' }, 'Add a second page to link to it.') : null,
      h('label', { class: 'vd-row' }, h('span', null, 'Click goes to'), to), h('label', { class: 'vd-row' }, h('span', null, 'Motion'), fx),
      h('label', { class: 'vd-row', title: 'In Present and on your exported website, the item leans toward the pointer like a card in your hand' }, h('span', null, '3D tilt'),
        h('select', { 'aria-label': '3D tilt on hover', onchange: e => { const v = e.target.value; if (TILT[v]) it.tilt = v; else delete it.tilt; api.commit(); } },
          [['', 'None'], ['soft', 'Soft'], ['strong', 'Strong']].map(([k, l]) => h('option', { value: k, selected: (it.tilt || '') === k }, l)))),
      h('details', { class: 'dz-inspect' }, h('summary', null, 'Inspect'),
        h('dl', { class: 'dz-dl' }, h('dt', null, 'Size'), h('dd', null, Math.round(it.w) + ' × ' + Math.round(it.h)), h('dt', null, 'Position'), h('dd', null, Math.round(it.x) + ', ' + Math.round(it.y)),
          colours.map(([k, v]) => [h('dt', null, k), h('dd', null, h('i', { class: 'dz-chip', style: 'background:' + col(v, '#000') }), String(v).toLowerCase())])),
        pre, h('button', { title: 'Copy this CSS', onclick: async () => { try { await navigator.clipboard.writeText(css); ctx.toast('CSS copied.'); } catch (e) { const r = document.createRange(); r.selectNodeContents(pre); const s = getSelection(); s.removeAllRanges(); s.addRange(r); ctx.toast('Copying is blocked here. The CSS is selected: press Ctrl+C.'); } } }, 'Copy CSS')));
  }
  // a small corner mark on linked items in the editor
  function marks(g, page, u) { page.items.forEach(it => { if (it.hide || !linkOf(it)) return; g.save(); g.translate(it.x + it.w / 2, it.y + it.h / 2); g.rotate((it.rot || 0) * Math.PI / 180); const s = u * 14; g.fillStyle = '#22e3f2'; g.beginPath(); g.moveTo(it.w / 2, -it.h / 2); g.lineTo(it.w / 2 - s, -it.h / 2); g.lineTo(it.w / 2, -it.h / 2 + s); g.closePath(); g.fill(); g.restore(); }); }

  /* ---------- Present: full-screen click-through player ---------- */
  let player = null;
  async function present(start = 0) {
    if (player) return; const D = api.D(); if (!D || !pages().length) return;
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, back = [], prevFocus = document.activeElement;
    const frame = h('div', { class: 'dzp-frame' }), count = h('span', { class: 'dzp-count', 'aria-live': 'polite' });
    const nav = (label, txt, fn) => h('button', { class: 'dzp-btn', 'aria-label': label, title: label, onclick: fn }, txt);
    const el = h('div', { class: 'dzp', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Present', tabindex: -1 }, frame,
      h('div', { class: 'dzp-bar' }, nav('Previous page (Left arrow)', 'Back', () => step(-1)), count, nav('Next page (Right arrow)', 'Next', () => step(1)),
        h('button', { class: 'dzp-btn', 'aria-pressed': 'false', title: 'Presenter view: your notes, the next page and a timer beside the page (P)', onclick: () => togglePv() }, 'Presenter view'),
        h('button', { class: 'dzp-btn', title: 'Open your notes in their own window, to keep on your screen while the class display shows the pages', onclick: () => notesWin() }, 'Notes window'),
        h('button', { class: 'dzp-btn dzp-x', title: 'Leave (Escape)', onclick: () => stop() }, 'Close')));
    let cur = -1, view = null, pv = false, win = null; const t0 = Date.now();
    // Presenter view: a side column with the timer, the next page and the speaker notes (Design pages keep them in page.notes)
    const clock = h('b', { class: 'dzp-clock', 'aria-label': 'Time presenting' }), nextBox = h('div', { class: 'dzp-next' }), notesBox = h('div', { class: 'dzp-notes', 'aria-live': 'polite' });
    const side = h('aside', { class: 'dzp-side', hidden: true, 'aria-label': 'Presenter notes' }, h('div', { class: 'dzp-row' }, clock, h('button', { class: 'dzp-btn', title: 'Start the timer again', onclick: () => { t0r = Date.now(); tick(); } }, 'Reset')), h('small', null, 'Next'), nextBox, h('small', null, 'Speaker notes'), notesBox);
    let t0r = t0; const tick = () => { const s2 = Math.floor((Date.now() - t0r) / 1000), txt = Math.floor(s2 / 60) + ':' + String(s2 % 60).padStart(2, '0'); clock.textContent = txt; if (win && !win.closed) { const c2 = win.document.getElementById('clock'); if (c2) c2.textContent = txt; } }; const timer = setInterval(tick, 1000); tick();
    el.append(side);
    function sideFill() { const ps = pages(), p = ps[cur] || {}, n = ps[cur + 1], note = String(p.notes || '').trim();
      if (note && ctx.rich) { notesBox.innerHTML = ctx.rich.toHtml(note, { xhtml: true }); } else notesBox.replaceChildren(...(note ? note.split(/\n+/).map(t => h('p', null, t)) : [h('p', { class: 'dzp-none' }, 'No notes for this page. Add them under the page strip in Design.')]));
      nextBox.replaceChildren(n ? (() => { const c = api.pageCanvas(cur + 1); c.className = 'dzp-ncv'; return c; })() : h('p', { class: 'dzp-none' }, 'This is the last page.'));
      if (win && !win.closed) { const d = win.document; d.getElementById('count').textContent = 'Page ' + (cur + 1) + ' of ' + ps.length; d.getElementById('notes').textContent = (note && ctx.rich ? ctx.rich.plain(note) : note) || 'No notes for this page.'; const nx = d.getElementById('next'); nx.replaceChildren(); if (n) { const c = api.pageCanvas(cur + 1), im = d.createElement('img'); im.src = c.toDataURL('image/jpeg', .7); im.alt = 'Next page'; nx.append(im); } else nx.textContent = 'This is the last page.'; } }
    function togglePv() { pv = !pv; side.hidden = !pv; el.classList.toggle('pv', pv); const b = [...el.querySelectorAll('.dzp-bar .dzp-btn')].find(x => x.textContent === 'Presenter view'); if (b) b.setAttribute('aria-pressed', String(pv)); fit(); sideFill(); }
    function notesWin() { try { win = window.open('', 'nexus-notes', 'width=560,height=680'); } catch (e) { win = null; }
      if (!win) { ctx.toast('The notes window was blocked here. Use Presenter view instead (P).'); if (!pv) togglePv(); return; }
      const d = win.document; d.title = 'Speaker notes'; d.body.innerHTML = ''; const st = d.createElement('style'); st.textContent = 'body{margin:0;padding:20px;font:20px/1.5 system-ui,sans-serif;background:#0b1020;color:#eef}header{display:flex;justify-content:space-between;align-items:center;margin-bottom:12px}#clock{font:700 28px ui-monospace,monospace}#count{opacity:.7}#next img{max-width:100%;border-radius:8px;opacity:.85}#notes{white-space:pre-wrap;font-size:24px;margin-top:16px}small{display:block;opacity:.6;margin-top:14px;text-transform:uppercase;letter-spacing:.1em;font-size:12px}'; d.head.append(st);
      d.body.insertAdjacentHTML('beforeend', '<header><span id="count"></span><span id="clock"></span></header><small>Next</small><div id="next"></div><small>Speaker notes</small><div id="notes"></div>'); tick(); sideFill(); }
    const fit = () => { const W = el.clientWidth - 24 - (pv ? Math.min(380, el.clientWidth * .32) : 0), H = el.clientHeight - 84, k = Math.min(W / D.w, H / D.h); frame.style.width = Math.max(40, Math.floor(D.w * k)) + 'px'; frame.style.height = Math.max(40, Math.floor(D.h * k)) + 'px'; };
    // Smart animate (Figma / XD auto-animate): items that appear on both pages glide from their old place, size, turn,
    // colour and opacity to the new ones; the rest fade. Items match by symbol, then by layer name, then by the same words.
    const keyOf = (it, seen) => { if (it.sym) return 's:' + it.sym + ':' + (it.rgi || 0); if (it.name) return 'n:' + it.name; if (it.t === 'text' && it.text) return 't:' + it.text; const n = seen[it.t] = (seen[it.t] || 0) + 1; return 'k:' + it.t + ':' + n; };   // last: the nth shape of that kind, like default layer names
    const hx = c => (typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c) ? [1, 3, 5].map(k => parseInt(c.slice(k, k + 2), 16)) : null);
    const mixC = (a, b, t) => { const x = hx(a), y = hx(b); return x && y ? '#' + x.map((v, k) => Math.round(v + (y[k] - v) * t).toString(16).padStart(2, '0')).join('') : t < .5 ? a : b; };
    const ease = t => 1 - Math.pow(1 - t, 3);
    function smart(c, from, to) { return new Promise(done => { const D = api.D(), g = c.getContext('2d'), olds = new Map(), s1 = {}, s2 = {}; from.items.forEach(it => { const k = keyOf(it, s1); if (k && !it.hide && !olds.has(k)) olds.set(k, it); });
      const toKeys = to.items.map(it => keyOf(it, s2)), t0 = performance.now(), dur = 420;
      const frame = now => { const t = ease(Math.min(1, (now - t0) / dur)), items = [], used = new Set();
        to.items.forEach((it, j) => { if (it.hide) return; const k = toKeys[j], o = k && olds.get(k); if (o) { used.add(k); const L = (p, d = 0) => (o[p] ?? d) + ((it[p] ?? d) - (o[p] ?? d)) * t;
            items.push({ ...it, x: L('x'), y: L('y'), w: L('w'), h: L('h'), rot: L('rot'), op: L('op', 1), size: it.size != null ? L('size', it.size) : it.size, fill: mixC(o.fill, it.fill, t), color: mixC(o.color, it.color, t) }); }
          else items.push({ ...it, op: (it.op ?? 1) * t }); });
        olds.forEach((o, k) => { if (!used.has(k)) items.push({ ...o, op: (o.op ?? 1) * (1 - t) }); });
        const ms = D.pages.find(q => q.master), under = ms && ms !== to && !to.noMaster ? ms.items : []; api.paintPage(g, { bg: mixC(from.bg || '#ffffff', to.bg || '#ffffff', t), items: [...under, ...items] }, D.w, D.h); if (t < 1 && player) requestAnimationFrame(frame); else done(); };
      frame(t0); }); }
    async function show(i, fx = 'none', dir = 1) {
      i = Math.max(0, Math.min(pages().length - 1, i)); if (i === cur) return; const page = pages()[i]; await api.decode(page); if (!player) return;
      const tilts = calm || !api.paintPage ? [] : page.items.filter(it => !it.hide && tiltOf(it));
      let c; if (tilts.length) { c = document.createElement('canvas'); c.width = D.w; c.height = D.h; api.paintPage(c.getContext('2d'), { ...page, items: page.items.map(it => tilts.includes(it) ? { ...it, hide: true } : it) }, D.w, D.h); } else c = api.pageCanvas(i);
      c.className = 'dzp-cv'; const nv = h('div', { class: 'dzp-view' }, c);
      // 3D card tilt: each tilted item is drawn on its own layer, which leans toward the pointer and catches a little light
      const tl = tilts.map(it => { const lc = document.createElement('canvas'); lc.width = D.w; lc.height = D.h; api.paintPage(lc.getContext('2d'), { bg: 'rgba(0,0,0,0)', noMaster: true, items: [it] }, D.w, D.h);
        const cx = pc(it.x + it.w / 2, D.w), cy = pc(it.y + it.h / 2, D.h), shine = h('i', { class: 'dzp-shine', style: `left:${pc(it.x, D.w)};top:${pc(it.y, D.h)};width:${pc(it.w, D.w)};height:${pc(it.h, D.h)};border-radius:${it.t === 'ellipse' ? '50%' : it.radius ? pc(it.radius, it.w) + '/' + pc(it.radius, it.h) : '0'};transform:rotate(${+it.rot || 0}deg)` });
        const lay = h('div', { class: 'dzp-tilt', style: `transform-origin:${cx} ${cy}` }, lc, shine); nv.append(lay); return [it, lay, shine]; });
      if (tl.length) { const lean = e => { const r = c.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * D.w, y = (e.clientY - r.top) / r.height * D.h;
          tl.forEach(([it, lay, shine]) => { const inside = e.type === 'pointermove' && x >= it.x && x <= it.x + it.w && y >= it.y && y <= it.y + it.h;
            if (!inside) { lay.style.transform = ''; lay.classList.remove('on'); return; }
            const u = (x - it.x) / it.w - .5, v = (y - it.y) / it.h - .5, deg = tiltOf(it);
            lay.style.transform = `perspective(${Math.round(r.width * 1.4)}px) rotateX(${(-v * 2 * deg).toFixed(2)}deg) rotateY(${(u * 2 * deg).toFixed(2)}deg) scale(1.03)`;
            lay.classList.add('on'); shine.style.setProperty('--sx', ((u + .5) * 100).toFixed(1) + '%'); shine.style.setProperty('--sy', ((v + .5) * 100).toFixed(1) + '%'); }); };
        nv.addEventListener('pointermove', lean); nv.addEventListener('pointerleave', lean); }
      page.items.forEach(it => { const l = linkOf(it); if (!l || it.hide) return; nv.append(h('button', { class: 'dzp-hot', 'aria-label': 'Go to page ' + (l.i + 1), style: `left:${pc(it.x, D.w)};top:${pc(it.y, D.h)};width:${pc(it.w, D.w)};height:${pc(it.h, D.h)};transform:rotate(${+it.rot || 0}deg)`, onclick: e => { e.stopPropagation(); back.push(cur); show(l.i, l.fx, 1); } })); });
      const hovs = page.items.filter(it => !it.hide && !tilts.includes(it) && it.sym && it.vr !== 'Hover' && D.variants && D.variants[it.sym] && D.variants[it.sym].Hover).map(it => { const hc = document.createElement('canvas'); hc.width = D.w; hc.height = D.h; hc.className = 'dzp-hov'; api.paintPage(hc.getContext('2d'), { bg: 'rgba(0,0,0,0)', noMaster: true, items: [{ ...it, ...JSON.parse(JSON.stringify(D.variants[it.sym].Hover)) }] }, D.w, D.h); nv.append(hc); return [it, hc]; });
      if (hovs.length) nv.addEventListener('pointermove', e => { const r = c.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * D.w, y = (e.clientY - r.top) / r.height * D.h; hovs.forEach(([it, hc]) => hc.classList.toggle('on', x >= it.x && x <= it.x + it.w && y >= it.y && y <= it.y + it.h)); });
      nv.addEventListener('click', () => { nv.classList.remove('hint'); void nv.offsetWidth; nv.classList.add('hint'); });   // a click that misses shows where the links are
      const old = view, was = cur; view = nv; cur = i; frame.append(nv); count.textContent = (i + 1) + ' / ' + pages().length; sideFill();
      if (old && fx === 'smart' && !calm && api.paintPage && pages()[was]) { old.remove(); const fin = api.pageCanvas(i); await smart(c, pages()[was], page); c.getContext('2d').setTransform(1, 0, 0, 1, 0, 0); c.getContext('2d').drawImage(fin, 0, 0); }
      else if (old) { if (calm || fx === 'none' || !nv.animate) old.remove(); else { const from = fx === 'slide' ? { transform: `translateX(${dir * 100}%)` } : fx === 'pop' ? { transform: 'scale(.86)', opacity: 0 } : { opacity: 0 };
        const a = nv.animate([from, { transform: 'none', opacity: 1 }], { duration: 260, easing: 'cubic-bezier(.2,.7,.2,1)' }); if (fx === 'slide') old.animate([{ transform: 'none' }, { transform: `translateX(${-dir * 100}%)` }], { duration: 260, easing: 'cubic-bezier(.2,.7,.2,1)' }); a.onfinish = a.oncancel = () => old.remove(); } }
      const hot = nv.querySelector('.dzp-hot'); (hot || el).focus({ preventScroll: true });
    }
    const step = d => { if (d < 0 && back.length) return show(back.pop(), 'slide', -1); show(cur + d, 'slide', d); };
    const key = e => { if (!player) return; const k = e.key; if (k === 'Escape') { e.preventDefault(); e.stopPropagation(); stop(); } else if (k === 'ArrowRight' || k === 'PageDown' || (k === ' ' && e.target.tagName !== 'BUTTON')) { e.preventDefault(); e.stopPropagation(); step(1); } else if (k === 'ArrowLeft' || k === 'PageUp') { e.preventDefault(); e.stopPropagation(); step(-1); } else if ((k === 'p' || k === 'P') && !(e.ctrlKey || e.metaKey)) { e.preventDefault(); e.stopPropagation(); togglePv(); } else if (k === 'Home') { e.preventDefault(); show(0); } else if (k === 'End') { e.preventDefault(); show(pages().length - 1); }
      else if (k === 'Tab') { const f = [...el.querySelectorAll('button')].filter(b => !b.disabled && b.offsetParent); if (!f.length) return; const a = document.activeElement, first = f[0], last = f[f.length - 1]; if (e.shiftKey && (a === first || !el.contains(a))) { e.preventDefault(); last.focus(); } else if (!e.shiftKey && a === last) { e.preventDefault(); first.focus(); } } else if (!(e.ctrlKey || e.metaKey)) e.stopPropagation(); };
    const ro = new ResizeObserver(fit);
    function stop() { if (!player) return; player = null; clearInterval(timer); try { if (win && !win.closed) win.close(); } catch (e) { /* gone */ } window.removeEventListener('keydown', key, true); ro.disconnect(); try { if (document.fullscreenElement === el) document.exitFullscreen(); } catch (e) { /* not in full screen */ } el.remove(); if (cur >= 0) api.goPage(cur); if (prevFocus && prevFocus.focus) prevFocus.focus({ preventScroll: true }); }
    player = { stop }; document.body.append(el); window.addEventListener('keydown', key, true); ro.observe(el); fit();
    try { if (el.requestFullscreen) el.requestFullscreen().catch(() => {}); } catch (e) { /* the frame may not allow full screen: the overlay already covers the app */ }
    el.addEventListener('fullscreenchange', fit); await show(start);
  }

  /* ---------- static website (HTML + CSS, no scripts) ---------- */
  const fileOf = i => (i === 0 ? 'index.html' : 'page-' + (i + 1) + '.html');
  function itemHtml(it, D) {
    if (it.hide) return ''; const l = linkOf(it), st = [`left:${pc(it.x, D.w)}`, `top:${pc(it.y, D.h)}`, `width:${pc(it.w, D.w)}`, `height:${pc(it.h, D.h)}`];
    if (it.rot) st.push(`transform:rotate(${+it.rot || 0}deg)`); if (it.op != null && +it.op !== 1) st.push(`opacity:${Math.max(0, Math.min(1, +it.op || 0))}`);
    let inner = '', cls = 'it';
    if (it.t === 'text') { cls += ' tx'; const fl = api.flow ? api.flow(it) : null; if (fl) it = { ...fl.head, x: it.x, y: it.y, w: it.w, h: it.h, rot: it.rot, id: it.id, text: fl.text };   // a box in a story: its own words, the story's style
      const fam = (api.fonts[it.font || 'display'] || api.fonts.display)[1]; st.push(`font-family:${esc(fam)}`, `font-weight:${Math.round(+it.weight || 700)}`, `font-size:${+(it.size / D.w * 100).toFixed(3)}cqw`, `line-height:${+it.lh || 1.15}`, `color:${col(it.color, '#000000')}`, `text-align:${['left', 'center', 'right'].includes(it.align) ? it.align : 'left'}`); if (it.caps) st.push('text-transform:uppercase'); if (it.shadow) st.push('text-shadow:0 .1em .3em rgba(0,0,0,.45)'); st[3] = 'height:auto'; inner = esc(it.text); }
    else if (it.t === 'img') { cls += ' im'; const im = api.img(it.src), ok = im && im.complete && im.naturalWidth, rad = it.radius ? `border-radius:${pc(it.radius, it.w)}/${pc(it.radius, it.h)}` : ''; if (it.mask && frameCss(it)) st.push(frameCss(it)); else if (rad) st.push(rad);
      const efx = ctx.photoEdits ? (it.look ? ctx.photoEdits.projectLook() : it.fx) : null, src = ok && efx && efx.length ? (() => { try { const c = ctx.photoEdits.render(im, it.src, efx); return c && c.toDataURL ? c.toDataURL('image/jpeg', .9) : it.src; } catch (e) { return it.src; } })() : it.src;
      if (ok) { const k = Math.max(it.w / im.naturalWidth, it.h / im.naturalHeight) * (it.pz || 1), dw = im.naturalWidth * k, dh = im.naturalHeight * k, dx = (it.w - dw) * (.5 + (it.px || 0) / 2), dy = (it.h - dh) * (.5 + (it.py || 0) / 2); inner = `<img alt="${esc(it.alt || it.name || '')}" src="${esc(src)}" style="left:${pc(dx, it.w)};top:${pc(dy, it.h)};width:${pc(dw, it.w)};height:${pc(dh, it.h)}">`; }
      else inner = `<img alt="${esc(it.alt || it.name || '')}" src="${esc(it.src)}" style="inset:0;width:100%;height:100%;object-fit:cover">`; }
    else if (it.t === 'line') { st[3] = 'height:0'; st[1] = `top:${pc(it.y + it.h / 2, D.h)}`; st.push(`border-top:${+((it.sw || 8) / D.w * 100).toFixed(3)}cqw solid ${col(it.fill, '#ffffff')}`, 'translate:0 -50%'); }
    else if (it.t === 'chart') { cls += ' im'; const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(it.w * 2)); c.height = Math.max(1, Math.round(it.h * 2)); const g = c.getContext('2d'); g.scale(2, 2); paintChart(g, it, (api.fonts[it.font || 'clean'] || api.fonts.clean || ['', 'sans-serif'])[1]);
      const d = it.data || { labels: [], series: [] }, alt = (it.title ? it.title + '. ' : 'Chart. ') + d.series.map(se => se.name + ': ' + d.labels.map((l, i) => l + ' ' + (se.values[i] ?? '')).join(', ')).join('; ');
      inner = `<img alt="${esc(alt.slice(0, 600))}" src="${c.toDataURL('image/png')}" style="inset:0;width:100%;height:100%">`; }
    else if (it.t === 'table') { cls += ' tb'; const rows = Array.isArray(it.rows) ? it.rows : [], fam = (api.fonts[it.font || 'clean'] || api.fonts.clean || ['', 'sans-serif'])[1], nr = Math.max(1, rows.length), fsz = +((Math.min(it.h / nr * .42, 60) / D.w) * 100).toFixed(3);
      st.push(`font-family:${esc(fam)}`, `font-size:${fsz}cqw`, `color:${col(it.ink, '#111111')}`, `background:${col(it.fill, '#ffffff')}`, 'border-radius:.6em', 'overflow:hidden');
      inner = '<table style="width:100%;height:100%;border-collapse:collapse">' + rows.map((r, i) => '<tr>' + r.map(v => { const head = it.header !== false && i === 0; return head ? `<th scope="col" style="background:${col(it.head, '#222a45')};color:${col(it.headInk, '#ffffff')};text-align:left;padding:0 .6em">${esc(v)}</th>` : `<td style="padding:0 .6em;border-top:1px solid rgba(0,0,0,.15)">${esc(v)}</td>`; }).join('') + '</tr>').join('') + '</table>'; }
    else if (it.t === 'path') { const sw = it.stroke && it.sw ? ` stroke="${col(it.stroke, '#000000')}" stroke-width="${+it.sw}" stroke-linejoin="round" stroke-linecap="round"` : ''; inner = `<svg viewBox="0 0 ${+it.w} ${+it.h}" preserveAspectRatio="none" style="position:absolute;inset:0;width:100%;height:100%;overflow:visible" aria-hidden="true"><path d="${esc(api.pathD ? api.pathD(it) : '')}" fill="${it.fill ? col(it.fill, '#000000') : 'none'}" fill-rule="evenodd"${sw}/></svg>`; }
    else { if (it.fill) st.push(`background:${col(it.fill, '#000000')}`); if (it.stroke && it.sw) st.push(`border:${+(it.sw / D.w * 100).toFixed(3)}cqw solid ${col(it.stroke, '#000000')}`); if (it.t === 'ellipse') st.push('border-radius:50%'); else if (it.radius) st.push(`border-radius:${pc(it.radius, it.w)}/${pc(it.radius, it.h)}`); }
    const tag = l ? 'a' : 'div', href = l ? ` href="${fileOf(l.i)}"` + (it.t === 'text' ? '' : ` aria-label="Go to page ${l.i + 1}"`) : '';
    if (tiltOf(it) && !it._hv) {   // 3D card tilt with no script: nine hover zones over the card, each leans the face its own way
      const pos = st.slice(0, 4), rot = st.find(x => x.startsWith('transform:rotate')), face = st.slice(4).filter(x => x !== rot);
      return `<${tag} id="i-${esc(it.id)}" class="tl"${href} style="${[...pos, rot, '--t:' + tiltOf(it) + 'deg'].filter(Boolean).join(';')}">${'<i class="z"></i>'.repeat(9)}<div class="${cls} face" style="${face.join(';')}">${inner}</div></${tag}>`;
    }
    const html1 = `<${tag} id="i-${esc(it.id)}" class="${cls}${it._hv ? ' hv' : ''}"${href} style="${st.join(';')}"${it._hv ? ' aria-hidden="true" tabindex="-1"' : ''}>${inner}</${tag}>`;
    const HV = !it._hv && it.sym && D.variants && D.variants[it.sym] && D.variants[it.sym].Hover; return HV && it.vr !== 'Hover' ? html1 + itemHtml({ ...it, ...JSON.parse(JSON.stringify(HV)), id: it.id + '-hover', _hv: 1, ph: { hide: true } }, D) : html1;
  }
  const SITE_CSS = `*{box-sizing:border-box}html{height:100%}body{margin:0;min-height:100%;display:flex;flex-direction:column;align-items:center;background:#0b0d14;font-family:system-ui,sans-serif}
.pg{position:relative;width:100%;overflow:hidden;container-type:inline-size}
.it{position:absolute;display:block;white-space:pre-wrap;overflow-wrap:break-word;text-decoration:none}
.im{overflow:hidden}.im img{position:absolute;display:block;max-width:none}
a.it{cursor:pointer}a.it:focus-visible{outline:3px solid #22e3f2;outline-offset:3px}
nav{display:flex;flex-wrap:wrap;gap:4px 12px;justify-content:center;padding:12px;font-size:14px}nav a{color:#cfd6f5;padding:12px 10px;min-height:44px}nav a[aria-current]{color:#fff;font-weight:700}
@view-transition{navigation:auto}
.hv{opacity:0;transition:opacity .18s}.hv:hover{opacity:1}@media (prefers-reduced-motion:reduce){.hv{transition:none}}
.tl{position:absolute;display:block;perspective:800px;text-decoration:none}.tl>.z{position:absolute;z-index:2;width:33.4%;height:33.4%}
.tl>.z:nth-child(3n+1){left:0}.tl>.z:nth-child(3n+2){left:33.3%}.tl>.z:nth-child(3n){left:66.6%}.tl>.z:nth-child(-n+3){top:0}.tl>.z:nth-child(n+4):nth-child(-n+6){top:33.3%}.tl>.z:nth-child(n+7){top:66.6%}
.tl>.face{position:absolute;inset:0;transition:transform .25s ease-out,filter .25s}
.tl:hover>.face{filter:drop-shadow(0 14px 18px rgba(0,0,0,.35))}
.tl>.z:nth-child(1):hover~.face{transform:rotateX(var(--t)) rotateY(calc(var(--t)*-1)) scale(1.03)}.tl>.z:nth-child(2):hover~.face{transform:rotateX(var(--t)) scale(1.03)}.tl>.z:nth-child(3):hover~.face{transform:rotateX(var(--t)) rotateY(var(--t)) scale(1.03)}
.tl>.z:nth-child(4):hover~.face{transform:rotateY(calc(var(--t)*-1)) scale(1.03)}.tl>.z:nth-child(5):hover~.face{transform:scale(1.04)}.tl>.z:nth-child(6):hover~.face{transform:rotateY(var(--t)) scale(1.03)}
.tl>.z:nth-child(7):hover~.face{transform:rotateX(calc(var(--t)*-1)) rotateY(calc(var(--t)*-1)) scale(1.03)}.tl>.z:nth-child(8):hover~.face{transform:rotateX(calc(var(--t)*-1)) scale(1.03)}.tl>.z:nth-child(9):hover~.face{transform:rotateX(calc(var(--t)*-1)) rotateY(var(--t)) scale(1.03)}
a.tl:focus-visible{outline:3px solid #22e3f2;outline-offset:3px}
@media (prefers-reduced-motion:reduce){.tl>.face{transition:none}.tl>.z:hover~.face{transform:none!important}}
`;
  async function build() {
    const D = api.D(); if (!D || !Array.isArray(D.pages) || !D.pages.length) throw new Error('There are no pages to export yet.');
    for (const p of D.pages) await api.decode(p);
    const title = String(api.title() || 'My site').slice(0, 80), n = D.pages.length;
    const out = D.pages.map((p, i) => { const nav = n > 1 ? '<nav aria-label="Pages">' + D.pages.map((q, j) => `<a href="${fileOf(j)}"${j === i ? ' aria-current="page"' : ''}>Page ${j + 1}</a>`).join('') + '</nav>' : '';
      const html = `<!DOCTYPE html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n<title>${esc(title)}${n > 1 ? ' · page ' + (i + 1) : ''}</title>\n<link rel="stylesheet" href="style.css">\n</head>\n<body>\n<main class="pg" style="max-width:${Math.round(D.w)}px;aspect-ratio:${Math.round(D.w)}/${Math.round(D.h)};background:${col(p.bg, '#ffffff')}">\n${Object.values(p.stacks || {}).filter(st => st.fill && st.box).map(st => `<div class="it stk" aria-hidden="true" style="left:${pc(st.box.x, D.w)};top:${pc(st.box.y, D.h)};width:${pc(st.box.w, D.w)};height:${pc(st.box.h, D.h)};background:${col(st.fill, '#ffffff')};border-radius:${+(Math.min(+st.radius || 0, st.box.h / 2) / D.w * 100).toFixed(3)}cqw"></div>\n`).join('')}${p.items.map(it => itemHtml(it, D)).filter(Boolean).join('\n')}\n</main>\n<style>${phoneCss(p, D, o => 'i-' + o.id)}</style>\n${nav}\n</body>\n</html>\n`;
      return { name: fileOf(i), text: html }; });
    out.push({ name: 'style.css', text: [await packFontCss(D.pages), SITE_CSS].filter(Boolean).join('\n') });
    return { out, hash: await sha(out.map(f => f.name + '\n' + f.text).join('\n\u0000')) };
  }
  async function exportSite() { const { out, hash } = await build(); return { files: out.map(f => ({ name: f.name, blob: new Blob([f.text], { type: f.name.endsWith('.css') ? 'text/css' : 'text/html' }) })), hash, pages: out.length - 1 }; }
  async function siteVersion() { return (await build()).hash; }

  if (!document.getElementById('nx-dzp-style')) document.head.append(h('style', { id: 'nx-dzp-style', textContent: CSS }));
  return { panel, marks, present, stop: () => player && player.stop(), exportSite, siteVersion, linkOf, FX };
}

// Fallback looks. Zero-specificity (:where) so the shell's hud.css always wins.
const CSS = `
:where(.dzp){position:fixed;inset:0;z-index:4000;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;background:#05060b;color:#e8ecff;outline:none}
:where(.dzp-frame){position:relative;overflow:hidden;background:#000;box-shadow:0 10px 60px rgba(0,0,0,.6)}
:where(.dzp-view){position:absolute;inset:0}:where(.dzp-cv){width:100%;height:100%;display:block}
:where(.dzp-hot){position:absolute;margin:0;padding:0;min-width:0;min-height:0;background:transparent;border:0;border-radius:4px;cursor:pointer}
:where(.dzp-hot:focus-visible){outline:3px solid #22e3f2;outline-offset:2px}
:where(.dzp-view.hint .dzp-hot){animation:dzp-hint .7s ease-out}
@keyframes dzp-hint{0%{box-shadow:inset 0 0 0 3px rgba(34,227,242,.95)}100%{box-shadow:inset 0 0 0 3px rgba(34,227,242,0)}}
:where(.dzp-bar){display:flex;align-items:center;gap:8px}:where(.dzp-btn){min-width:44px;min-height:44px;display:inline-flex;align-items:center;justify-content:center}
:where(.dzp-count){min-width:64px;text-align:center;font-variant-numeric:tabular-nums}
:where(#design .dz-proto){margin-top:14px;border-top:1px solid var(--line,#222a45);padding-top:8px}
:where(#design .dz-inspect){margin-top:8px}:where(#design .dz-inspect summary){cursor:pointer;min-height:32px;display:flex;align-items:center}
:where(#design .dz-dl){display:grid;grid-template-columns:auto 1fr;gap:2px 10px;margin:6px 0;font-size:12px}:where(#design .dz-dl dd){margin:0;font-variant-numeric:tabular-nums}
:where(#design .dz-chip){display:inline-block;width:12px;height:12px;border-radius:3px;margin-right:6px;vertical-align:-1px;border:1px solid rgba(255,255,255,.3)}
:where(#design .dz-css){margin:6px 0;padding:8px;max-height:160px;overflow:auto;font:11px/1.45 ui-monospace,Menlo,Consolas,monospace;background:rgba(0,0,0,.3);border-radius:6px;white-space:pre-wrap;user-select:text}
@media (prefers-reduced-motion:reduce){:where(.dzp-view.hint .dzp-hot){animation:none;box-shadow:inset 0 0 0 3px rgba(34,227,242,.8)}}
`;
