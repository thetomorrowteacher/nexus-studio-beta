// Nexus Studio — the 3D book: the Writing room cover as a book you can turn in your hand. It has a front, a spine with
// the title, page edges and a back cover with the blurb. Shown small in the Story & World header and on the project's
// home card, large in its own viewer, and saved as a PNG. A special edition adds coloured or sprayed page edges and a
// foil title. Reads and writes the same book settings as Book & cover (compile.js): bg, fg, accent, blurb, trim, pages,
// plus frontId (a shared-library picture) and edition { edge: 'plain'|'color'|'sprayed', edgeColor, foil }.
import { h } from './ui.js';

const TRIM_RATIO = { '5x8': 5 / 8, '5.5x8.5': 5.5 / 8.5, '6x9': 6 / 9, '7x10': .7, '8.5x11': 8.5 / 11, '8x8': 1, '8.25x8.25': 1 };
const hexOk = c => /^#[0-9a-f]{6}$/i.test(String(c || ''));
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export function initBook3d(ctx) {
  const B = () => (ctx.compile && ctx.compile.book ? ctx.compile.book() : {});
  const title = () => (ctx.compile && ctx.compile.title ? ctx.compile.title() : 'My story');
  const author = () => (ctx.compile && ctx.compile.author ? ctx.compile.author() : '');
  const ed = () => { const b = B(); if (!b.edition || typeof b.edition !== 'object') b.edition = { edge: 'plain', edgeColor: '#c0392b', foil: false }; return b.edition; };
  const col = () => { const b = B(), g = ctx.genre && ctx.genre.suggest ? ctx.genre.suggest() : null;
    return { bg: hexOk(b.bg) ? b.bg : g ? g.colors[0] : '#16171a', fg: hexOk(b.fg) ? b.fg : g ? g.colors[1] : '#ffffff', ac: hexOk(b.accent) ? b.accent : g ? g.accent : '#5b93ff', font: g ? g.font : '"Geist", system-ui, sans-serif' }; };
  const dims = H => { const b = B(), r = TRIM_RATIO[b.trim] || TRIM_RATIO['6x9']; let sp = .25; try { sp = ctx.compile.spec().spine || .25; } catch (e) { /* no chapters yet */ }
    const W = Math.round(H * r), D = Math.max(Math.round(H * .045), Math.min(Math.round(H * .3), Math.round(sp / 9 * H))); return { W, H, D }; };
  const chapters = () => ((ctx.project && ctx.project.lore && ctx.project.lore.entries) || []).filter(e => e && e.type === 'chapter');

  // The front picture, loaded once and kept until it changes.
  let picId = null, pic = null;
  async function loadPic() { const id = B().frontId || null; if (id === picId) return pic; picId = id; pic = null; if (!id || !ctx.library) return null;
    const it = ctx.library.find(id); if (!it) return null; try { pic = await ctx.library.toCanvas(it); } catch (e) { pic = null; } return pic; }

  function wrap(g, text, x, y, maxW, lh, maxLines) { const words = String(text || '').split(/\s+/).filter(Boolean); let line = '', n = 0;
    for (const w of words) { const t = line ? line + ' ' + w : w; if (g.measureText(t).width > maxW && line) { g.fillText(line, x, y + n * lh); line = w; if (++n >= maxLines) return; } else line = t; }
    if (line && n < maxLines) g.fillText(line, x, y + n * lh); }
  const foilFill = (g, x, y, w) => { const gr = g.createLinearGradient(x, y - w * .1, x + w, y + w * .1); ['#8a6b1f', '#f7e7a1', '#b8902f', '#fff4c8', '#9c7a26'].forEach((c, i, a) => gr.addColorStop(i / (a.length - 1), c)); return gr; };

  function front(W, H) { const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'), k = col(), e = ed();
    g.fillStyle = k.bg; g.fillRect(0, 0, W, H);
    if (pic) { const s = Math.max(W / pic.width, H * .72 / pic.height), w = pic.width * s, hh = pic.height * s; g.save(); g.beginPath(); g.rect(0, 0, W, H * .72); g.clip(); g.drawImage(pic, (W - w) / 2, (H * .72 - hh) / 2, w, hh); g.restore();
      const gr = g.createLinearGradient(0, H * .5, 0, H * .74); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, k.bg); g.fillStyle = gr; g.fillRect(0, H * .5, W, H * .24); }
    g.fillStyle = k.ac; g.fillRect(W * .1, H * .745, W * .22, Math.max(2, H * .008));
    const fs = Math.round(W * .11); g.font = '700 ' + fs + 'px ' + k.font; g.textBaseline = 'top'; g.fillStyle = e.foil ? foilFill(g, W * .1, H * .77, W * .8) : k.fg;
    wrap(g, title(), W * .1, H * .77, W * .8, fs * 1.08, 2);
    g.font = '500 ' + Math.round(W * .05) + 'px "Geist", system-ui, sans-serif'; g.fillStyle = k.fg; g.globalAlpha = .85; g.fillText(author() || ' ', W * .1, H * .92); g.globalAlpha = 1;
    if (!pic) { g.strokeStyle = k.ac; g.globalAlpha = .35; g.lineWidth = Math.max(1, W * .006); for (let i = 0; i < 5; i++) { g.beginPath(); g.arc(W * .72, H * .3, W * (.08 + i * .07), 0, Math.PI * 2); g.stroke(); } g.globalAlpha = 1; }
    return c; }
  function back(W, H) { const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'), k = col(), b = B();
    g.fillStyle = k.bg; g.fillRect(0, 0, W, H); g.fillStyle = k.fg; g.textBaseline = 'top'; const fs = Math.max(9, Math.round(W * .045)); g.font = '400 ' + fs + 'px "Geist", system-ui, sans-serif';
    wrap(g, b.blurb || 'Words for the back cover go here. Add them in Book & cover.', W * .1, H * .12, W * .8, fs * 1.45, 18);
    g.fillStyle = '#ffffff'; g.fillRect(W * .58, H * .82, W * .32, H * .1); g.fillStyle = '#111111'; for (let i = 0; i < 26; i++) if ((i * 7) % 3) g.fillRect(W * .6 + i * W * .011, H * .835, Math.max(1, W * .006), H * .07);
    return c; }
  function spine(D, H) { const c = document.createElement('canvas'); c.width = Math.max(4, D); c.height = H; const g = c.getContext('2d'), k = col(), e = ed();
    g.fillStyle = k.bg; g.fillRect(0, 0, D, H); g.fillStyle = k.ac; g.fillRect(0, H * .06, D, Math.max(2, H * .006)); g.fillRect(0, H * .94, D, Math.max(2, H * .006));
    g.save(); g.translate(D / 2, H * .1); g.rotate(Math.PI / 2); const fs = Math.max(6, Math.round(D * .45)); g.font = '700 ' + fs + 'px ' + k.font; g.textBaseline = 'middle';
    g.fillStyle = e.foil ? foilFill(g, 0, 0, H * .6) : k.fg; g.fillText(title().slice(0, 40), 0, 0); g.restore(); return c; }
  const edgeBg = () => { const e = ed(), c = hexOk(e.edgeColor) ? e.edgeColor : '#c0392b';
    if (e.edge === 'sprayed') return 'linear-gradient(90deg,' + c + ',color-mix(in srgb,' + c + ' 60%,white) 50%,' + c + ')';
    if (e.edge === 'color') return 'repeating-linear-gradient(0deg,' + c + ' 0 2px,color-mix(in srgb,' + c + ' 80%,black) 2px 3px)';
    return 'repeating-linear-gradient(0deg,#f4efe4 0 2px,#d9d2c3 2px 3px)'; };

  // The book in 3D (CSS transforms). size = height in px. o.interactive adds drag, arrow keys and focus.
  function el(size, o = {}) { const { W, H, D } = dims(size), wrapEl = h('div', { class: 'b3-scene' + (o.mini ? ' mini' : ''), style: 'width:' + (W + D) + 'px;height:' + H + 'px' });
    let ry = o.ry != null ? o.ry : 28, rx = o.rx != null ? o.rx : 6; const box = h('div', { class: 'b3', style: 'width:' + W + 'px;height:' + H + 'px;--b3-d:' + D + 'px' });
    const face = (cls, node, st) => { const f = h('div', { class: 'b3-f ' + cls, style: st }); if (node) f.append(node); return f; };
    const fc = front(W * 2, H * 2), bc = back(W * 2, H * 2), sc = spine(D * 2, H * 2);
    box.append(face('b3-front', fc, 'width:' + W + 'px;height:' + H + 'px;transform:translateZ(' + D / 2 + 'px)'), face('b3-back', bc, 'width:' + W + 'px;height:' + H + 'px;transform:rotateY(180deg) translateZ(' + D / 2 + 'px)'),
      face('b3-spine', sc, 'width:' + D + 'px;height:' + H + 'px;left:' + (W - D) / 2 + 'px;transform:rotateY(-90deg) translateZ(' + W / 2 + 'px)'),
      face('b3-edge', null, 'width:' + D + 'px;height:' + (H - 4) + 'px;top:2px;left:' + (W - D) / 2 + 'px;transform:rotateY(90deg) translateZ(' + (W / 2 - 2) + 'px);background:' + edgeBg()),
      face('b3-edge', null, 'width:' + (W - 4) + 'px;height:' + D + 'px;top:' + (H - D) / 2 + 'px;transform:rotateX(90deg) translateZ(' + H / 2 + 'px);background:' + edgeBg().replace('0deg', '90deg').replace('90deg,', '0deg,')),
      face('b3-edge', null, 'width:' + (W - 4) + 'px;height:' + D + 'px;top:' + (H - D) / 2 + 'px;transform:rotateX(-90deg) translateZ(' + H / 2 + 'px);background:' + edgeBg().replace('0deg', '90deg').replace('90deg,', '0deg,')));
    if (ed().foil) box.querySelector('.b3-front').append(h('span', { class: 'b3-foil', 'aria-hidden': 'true' }));
    const turn = () => { box.style.transform = 'rotateX(' + rx + 'deg) rotateY(' + ry + 'deg)'; }; turn(); wrapEl.append(box);
    if (o.interactive) { wrapEl.tabIndex = 0; wrapEl.setAttribute('role', 'img'); wrapEl.setAttribute('aria-label', '3D book: ' + title() + '. Drag or use the arrow keys to turn it.');
      let drag = null; wrapEl.addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY, ry, rx }; wrapEl.setPointerCapture(e.pointerId); });
      wrapEl.addEventListener('pointermove', e => { if (!drag) return; ry = drag.ry + (e.clientX - drag.x) * .6; rx = Math.max(-40, Math.min(40, drag.rx - (e.clientY - drag.y) * .4)); turn(); });
      wrapEl.addEventListener('pointerup', () => { drag = null; });
      wrapEl.addEventListener('keydown', e => { const m = { ArrowLeft: [0, -15], ArrowRight: [0, 15], ArrowUp: [8, 0], ArrowDown: [-8, 0] }[e.key]; if (!m) return; e.preventDefault(); rx = Math.max(-40, Math.min(40, rx + m[0])); ry += m[1]; turn(); });
      wrapEl.show = (y, x = 6) => { ry = y; rx = x; turn(); }; }
    else if (o.label) { wrapEl.setAttribute('role', 'img'); wrapEl.setAttribute('aria-label', o.label); }
    return wrapEl; }

  // A flat picture of the book at three-quarters: front cover, the page block and a soft shadow. Transparent background.
  function png(Wc = 1200, Hc = 900) { const c = document.createElement('canvas'); c.width = Wc; c.height = Hc; const g = c.getContext('2d');
    const { W, H, D } = dims(Math.round(Hc * .78)), x0 = Math.round((Wc - W * .94 - D * .7) / 2), y0 = Math.round((Hc - H) / 2), fw = Math.round(W * .94), dx = Math.round(D * .7), k = Math.round(H * .03);
    g.save(); g.filter = 'blur(18px)'; g.fillStyle = 'rgba(0,0,0,.45)'; g.beginPath(); g.ellipse(x0 + fw / 2 + dx / 2, y0 + H + 10, fw * .6, 22, 0, 0, Math.PI * 2); g.fill(); g.restore();
    // the page block, receding to the right
    g.save(); g.beginPath(); g.moveTo(x0 + fw, y0); g.lineTo(x0 + fw + dx, y0 + k); g.lineTo(x0 + fw + dx, y0 + H - k); g.lineTo(x0 + fw, y0 + H); g.closePath(); g.clip();
    const e = ed(), ec = hexOk(e.edgeColor) ? e.edgeColor : '#c0392b', paper = e.edge === 'plain' ? ['#f4efe4', '#d9d2c3'] : [ec, e.edge === 'sprayed' ? ec : '#00000033'];
    g.fillStyle = paper[0]; g.fillRect(x0 + fw, y0, dx, H); g.fillStyle = paper[1]; for (let y = y0; y < y0 + H; y += 3) g.fillRect(x0 + fw, y, dx, 1);
    if (e.edge === 'sprayed') { const gr = g.createLinearGradient(x0 + fw, 0, x0 + fw + dx, 0); gr.addColorStop(0, 'rgba(255,255,255,.35)'); gr.addColorStop(1, 'rgba(0,0,0,.2)'); g.fillStyle = gr; g.fillRect(x0 + fw, y0, dx, H); }
    const sh = g.createLinearGradient(x0 + fw, 0, x0 + fw + dx, 0); sh.addColorStop(0, 'rgba(0,0,0,.25)'); sh.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = sh; g.fillRect(x0 + fw, y0, dx, H); g.restore();
    // the front cover, with a hinge shadow near the spine
    g.drawImage(front(W * 2, H * 2), x0, y0, fw, H);
    const hg = g.createLinearGradient(x0, 0, x0 + fw * .06, 0); hg.addColorStop(0, 'rgba(0,0,0,.35)'); hg.addColorStop(.5, 'rgba(255,255,255,.08)'); hg.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = hg; g.fillRect(x0, y0, fw * .06, H);
    return c; }
  async function savePng() { await ready(); const c = png(); const blob = await new Promise(r => c.toBlob(r, 'image/png')); const name = (title().replace(/[^\w\- ]+/g, '').trim() || 'book').replace(/\s+/g, '-').toLowerCase() + '-3d-book.png';
    if (await ctx.download(name, blob)) ctx.toast('Saved the 3D book picture.'); }
  const ready = async () => { await loadPic(); try { const f = col().font.split(',')[0]; await document.fonts.load('700 40px ' + f); } catch (e) { /* fallback font is fine */ } };

  // The viewer: turn the book, choose the edition, save a picture.
  async function open() { if (!ctx.modal) return; await ready(); const e = ed(), b = B(); const stage = h('div', { class: 'b3-stage' }); let view;
    const redraw = () => { view = el(Math.min(420, Math.round(innerHeight * .5)), { interactive: true }); stage.replaceChildren(view); };
    const keep = () => { ctx.bus.emit('changed'); ctx.bus.emit('book3d'); redraw(); };
    const fronts = ctx.library ? ctx.library.list().filter(i => i.kind === 'image').slice(0, 40) : [];
    const body = h('div', { class: 'b3-dlg' }, h('h3', null, '3D book'), h('p', { class: 'hint' }, 'Your cover as a real book. Drag it or use the arrow keys to turn it. The colours, blurb and page count come from Book & cover.'), stage,
      h('div', { class: 'row b3-views', role: 'group', 'aria-label': 'Turn to' }, [['Front', 28, 6], ['Spine', 90, 0], ['Back', 180, 4], ['Pages', -70, 10]].map(([n, y, x]) => h('button', { type: 'button', onclick: () => view.show && view.show(y, x) }, n))),
      h('div', { class: 'row' }, fronts.length ? h('label', { class: 'wr-f' }, 'Front picture', h('select', { onchange: async ev => { if (ev.target.value) b.frontId = ev.target.value; else delete b.frontId; await loadPic(); keep(); } }, h('option', { value: '' }, 'None'), fronts.map(i => h('option', { value: i.id, selected: i.id === b.frontId }, String(i.name).slice(0, 40))))) : null),
      h('h4', null, 'Special edition'), h('div', { class: 'row' },
        h('label', { class: 'wr-f' }, 'Page edges', h('select', { onchange: ev => { e.edge = ev.target.value; keep(); } }, [['plain', 'Plain paper'], ['color', 'Coloured'], ['sprayed', 'Sprayed']].map(([v, n]) => h('option', { value: v, selected: e.edge === v }, n)))),
        h('label', { class: 'wr-f' }, 'Edge colour', h('input', { type: 'color', value: hexOk(e.edgeColor) ? e.edgeColor : '#c0392b', oninput: ev => { e.edgeColor = ev.target.value; if (e.edge === 'plain') e.edge = 'sprayed'; keep(); } })),
        h('label', { class: 'wr-f b3-chk' }, h('input', { type: 'checkbox', checked: !!e.foil, onchange: ev => { e.foil = ev.target.checked; keep(); } }), 'Foil title')),
      h('div', { class: 'btns' }, ctx.compile ? h('button', { type: 'button', onclick: () => { ctx.closeModal(); ctx.compile.open(); } }, 'Book & cover settings…') : null,
        h('button', { type: 'button', onclick: savePng }, 'Save as PNG'), h('button', { type: 'button', class: 'primary', onclick: () => ctx.closeModal() }, 'Done')));
    redraw(); ctx.modal(body, { label: '3D book', wide: true });
    // a slow turn on open that settles facing the reader (skipped with reduced motion)
    const rm = (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches) || document.body.classList.contains('motion-off');
    if (!rm && view && view.show) { const t0 = performance.now(), D = 1700, from = -200, to = 24; const step = t => { if (!view.isConnected) return; const k = Math.min(1, (t - t0) / D), e = 1 - Math.pow(1 - k, 3); view.show(from + (to - from) * e, 6 + Math.sin(k * Math.PI) * 6); if (k < 1) requestAnimationFrame(step); }; requestAnimationFrame(step); } }

  // Small book for the Story & World header; null when the story has no chapters yet.
  function mini() { if (!chapters().length) return null; const n = el(26, { mini: true, ry: 32, rx: 4, label: '' }); n.removeAttribute('role');
    return h('button', { type: 'button', class: 'b3-mini-btn', title: '3D book: turn your cover, choose a special edition, save a picture', 'aria-label': 'Open the 3D book' }, n); }
  // A still picture for the home card (sync; uses the front picture only if it is already loaded).
  function thumb() { if (!chapters().length) return null; try { return png(320, 180).toDataURL('image/png'); } catch (e) { return null; } }

  ctx.bus.on('project-loaded', () => { picId = undefined; loadPic(); });
  ctx.book3d = { el, png, savePng, open, mini, thumb, has: () => chapters().length > 0, ready };
  if (ctx.addCommand) ctx.addCommand({ id: 'book3d:open', label: '3D book: turn your cover and save a picture', run: open });
}
