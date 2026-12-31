// Nexus Studio — Trace to vector: any picture (an Art frame, an upload, a scan, a library item) becomes clean vector shapes.
// Presets, colour count with a palette you can lock and merge, detail, smoothing and corners, speck removal, background
// removal, stacked or cut-out shapes, and a live split preview with the node count. The tracing runs in a Worker.
// Out: Design shapes (one per colour), Art shapes, an SVG file, the Cut File Workshop, Part Forge, or the asset tray.
import { h } from './ui.js';
import { traceData, toSvg, subPathD, PRESETS } from './tracecore.js';
import { popMenu, askConfirm } from './commands.js';

const SIZES = [['fast', 'Fast', 420], ['normal', 'Normal', 640], ['fine', 'Fine', 960]];
const rgbOf = hx => [1, 3, 5].map(i => parseInt(hx.slice(i, i + 2), 16));
const uid = () => 'v' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

export function initVectorize(ctx) {
  let worker = null, wfail = false, seq = 0; const pending = new Map();
  function getWorker() { if (worker || wfail) return worker; try { worker = new Worker(new URL('./trace-worker.js', import.meta.url), { type: 'module' });
      worker.onmessage = e => { const p = pending.get(e.data.id); if (!p) return; pending.delete(e.data.id); e.data.err ? p.rej(new Error(e.data.err)) : p.res(e.data.r); };
      worker.onerror = () => { wfail = true; worker = null; pending.forEach(p => p.retry()); pending.clear(); }; } catch (e) { wfail = true; worker = null; } return worker; }
  // in a Worker when possible; on this thread otherwise (same code)
  function run(img, opts) { const id = ++seq, local = () => new Promise((res, rej) => setTimeout(() => { try { res(traceData(img.data, img.width, img.height, opts)); } catch (e) { rej(e); } }, 0));
    const w = getWorker(); if (!w) return local();
    return new Promise((res, rej) => { pending.set(id, { res, rej, retry: () => local().then(res, rej) }); const copy = new Uint8ClampedArray(img.data); w.postMessage({ id, data: copy, w: img.width, h: img.height, opts }, [copy.buffer]); }); }

  async function toCanvas(src) {
    if (!src) return null;
    if (typeof src === 'string' && ctx.library) { const it = ctx.library.find(src); return it ? ctx.library.toCanvas(it) : null; }
    if (src instanceof HTMLCanvasElement) return src;
    let bm = src; if (src instanceof Blob) bm = await createImageBitmap(src); else if (src instanceof HTMLImageElement && !src.complete) await new Promise(r => { src.onload = r; src.onerror = r; });
    const c = document.createElement('canvas'); c.width = bm.naturalWidth || bm.width; c.height = bm.naturalHeight || bm.height; c.getContext('2d').drawImage(bm, 0, 0); return c; }

  /* ---------- where traced shapes go ---------- */
  const sample = (a, n = 8) => { const out = []; for (let i = 0; i < a.length; i++) { const p = a[i], q = a[(i + 1) % a.length]; out.push(p[0], p[1]); const straight = p[4] === p[0] && p[5] === p[1] && q[2] === q[0] && q[3] === q[1]; if (straight) continue;
      for (let j = 1; j < n; j++) { const t = j / n, m = 1 - t; out.push(m * m * m * p[0] + 3 * m * m * t * p[4] + 3 * m * t * t * q[2] + t * t * t * q[0], m * m * m * p[1] + 3 * m * m * t * p[5] + 3 * m * t * t * q[3] + t * t * t * q[1]); } } return out; };
  const scaleAnchors = (a, k, ox, oy) => a.map(p => p.map((v, i) => +((i % 2 ? oy : ox) + v * k).toFixed(2)));
  function designItems(res, box) { const k = Math.min(box.w / res.w, box.h / res.h), ox = box.x + (box.w - res.w * k) / 2, oy = box.y + (box.h - res.h * k) / 2;
    return res.layers.map((l, i) => ctx.design.pathItem(l.subs.map(a => ({ c: true, p: scaleAnchors(a, k, ox, oy) })), { fill: l.fill, name: 'Trace ' + (i + 1) + ' ' + l.fill })); }
  function toDesign(res, name, newPage) { if (!ctx.design) return ctx.toast('Open the Design studio once first.');
    const D = ctx.design.state || {}, W = D.w || 1080, H = D.h || 1080, box = { x: W * .1, y: H * .1, w: W * .8, h: H * .8 };
    if (newPage) { const n = ctx.design.addPages([{ name: String(name || 'Traced').slice(0, 40), items: designItems(res, { x: W * .05, y: H * .05, w: W * .9, h: H * .9 }) }]); ctx.goStudio('design'); return n; }
    ctx.goStudio('design'); setTimeout(() => { const items = designItems(res, box); items.forEach(it => ctx.design.addItem(it)); ctx.design.commit && ctx.design.commit(); ctx.toast(items.length + ' traced shapes added to Design, one per colour.'); }, 60); }
  function artShapes(res) { const [AW, AH] = ctx.art && ctx.art.size ? ctx.art.size() : [1280, 720], k = Math.min(AW / res.w, AH / res.h), ox = (AW - res.w * k) / 2, oy = (AH - res.h * k) / 2;
    return res.layers.map(l => ({ t: 'path', fill: l.fill, smooth: false, subs: l.subs.map(a => sample(a).map((v, i) => +((i % 2 ? oy : ox) + v * k).toFixed(1))) })); }
  async function toPartForge(img, opts) { if (!ctx.parts) return ctx.toast('Part Forge is in the 3D & Games studio.');
    const sil = await run(img, { ...opts, mode: 'sil', colours: 1, removeBg: true, stacked: false }); if (!sil.layers.length) return ctx.toast('No outline found to turn into a part.');
    const P = ctx.project.draft; if (P && P.ents && P.ents.length && !await askConfirm(ctx, 'Your Drafting Table drawing will be replaced by this outline. Continue?', { ok: 'Replace drawing', danger: true })) return;
    const mm = 100 / Math.max(sil.w, sil.h), ents = []; sil.layers[0].subs.forEach(a => { const s = sample(a, 6); for (let i = 0; i < s.length; i += 2) { const j = (i + 2) % s.length; ents.push({ id: uid(), L: 'outline', t: 'line', a: [+(s[i] * mm).toFixed(2), +((sil.h - s[i + 1]) * mm).toFixed(2)], b: [+(s[j] * mm).toFixed(2), +((sil.h - s[j + 1]) * mm).toFixed(2)] }); } });
    ctx.project.draft = Object.assign({ name: 'Traced outline', grid: 5, title: { by: '', scale: '1:1' } }, P || {}, { ents }); ctx.bus.emit('changed'); ctx.closeModal();
    ctx.goStudio('world'); setTimeout(() => ctx.parts.open(null, { type: 'drawing' }), 80); ctx.toast('The outline is on the Drafting Table (100 mm across). Part Forge shows it as a solid.'); }

  /* ---------- the dialog ---------- */
  async function open(o = {}) {
    if (!o.source) return pickSource(o);
    const srcC = await toCanvas(o.source).catch(() => null); if (!srcC || !srcC.width) return ctx.toast('That picture could not be read.');
    const st = { preset: o.preset && PRESETS[o.preset] ? o.preset : 'logo', size: 'normal', view: 'split', split: .5, palette: null, res: null, busy: false, ms: 0 };
    let opts = { ...PRESETS[st.preset] }; delete opts.name; delete opts.about;
    let img = null; const work = () => { const S = (SIZES.find(s => s[0] === st.size) || SIZES[1])[2], long = opts.pixel && Math.max(srcC.width, srcC.height) <= 512 ? Math.max(srcC.width, srcC.height) : (PRESETS[st.preset].size && st.size !== 'fast' ? Math.max(S, PRESETS[st.preset].size) : S), k = Math.min(1, long / Math.max(srcC.width, srcC.height));
      const c = document.createElement('canvas'); c.width = Math.max(2, Math.round(srcC.width * k)); c.height = Math.max(2, Math.round(srcC.height * k)); const g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingEnabled = !opts.pixel; if (!opts.pixel) g.filter = 'blur(0.4px)'; g.drawImage(srcC, 0, 0, c.width, c.height); img = g.getImageData(0, 0, c.width, c.height); };
    work();
    const pv = h('canvas', { class: 'vz-cv', role: 'img', 'aria-label': 'Before and after preview' }), pg = pv.getContext('2d');
    const splitIn = h('input', { type: 'range', class: 'vz-split', min: 0, max: 100, value: 50, 'aria-label': 'Before and after divider: left shows the original, right the traced shapes', oninput: e => { st.split = e.target.value / 100; paint(); } });
    const stats = h('p', { class: 'vz-stats', 'aria-live': 'polite' }, 'Tracing…'), busy = h('span', { class: 'vz-busy', hidden: true, 'aria-hidden': 'true' });
    const pal = h('div', { class: 'vz-pal', role: 'group', 'aria-label': 'Colours found. Choose one to lock or merge it.' });
    const stage = h('div', { class: 'vz-stage' }, pv, busy, splitIn);
    let dragging = false; pv.addEventListener('pointerdown', e => { if (st.view !== 'split') return; dragging = true; pv.setPointerCapture(e.pointerId); move(e); }); pv.addEventListener('pointermove', e => dragging && move(e)); pv.addEventListener('pointerup', () => { dragging = false; });
    const move = e => { const r = pv.getBoundingClientRect(); st.split = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)); splitIn.value = Math.round(st.split * 100); paint(); };
    function fitCanvas() { const box = stage.getBoundingClientRect(), mw = Math.max(200, box.width - 8), mh = Math.max(160, box.height - 36), k = Math.min(mw / srcC.width, mh / srcC.height); const dpr = Math.min(2, devicePixelRatio || 1);
      pv.width = Math.round(srcC.width * k * dpr); pv.height = Math.round(srcC.height * k * dpr); pv.style.width = Math.round(srcC.width * k) + 'px'; pv.style.height = Math.round(srcC.height * k) + 'px'; paint(); }
    function paintTraced(g, W, H, outline) { const res = st.res; if (!res) return; const k = W / res.w; g.save(); g.scale(k, k);
      res.layers.forEach(l => { const p = new Path2D(l.subs.map(a => subPathD(a)).join(' ')); if (outline) { g.strokeStyle = l.fill; g.lineWidth = 1.2 / k; g.stroke(p); } else { g.fillStyle = l.fill; g.fill(p, 'evenodd'); } });
      if (outline) { g.fillStyle = getComputedStyle(document.body).getPropertyValue('--ac') || 'currentColor'; res.layers.forEach(l => l.subs.forEach(a => a.forEach(q => g.fillRect(q[0] - 1.2 / k, q[1] - 1.2 / k, 2.4 / k, 2.4 / k)))); }
      g.restore(); }
    function paint() { const W = pv.width, H = pv.height; if (!W) return; pg.clearRect(0, 0, W, H);
      const checker = () => { const s = 12; for (let y = 0; y < H; y += s) for (let x = 0; x < W; x += s) { pg.fillStyle = ((x + y) / s) % 2 ? '#e4e6ee' : '#ffffff'; pg.fillRect(x, y, s, s); } };
      checker();
      if (st.view === 'traced' || st.view === 'outline') { if (st.view === 'outline') { pg.globalAlpha = .25; pg.drawImage(srcC, 0, 0, W, H); pg.globalAlpha = 1; } paintTraced(pg, W, H, st.view === 'outline'); return; }
      const sx = Math.round(W * st.split); pg.save(); pg.beginPath(); pg.rect(0, 0, sx, H); pg.clip(); pg.drawImage(srcC, 0, 0, W, H); pg.restore();
      pg.save(); pg.beginPath(); pg.rect(sx, 0, W - sx, H); pg.clip(); paintTraced(pg, W, H, false); pg.restore();
      pg.fillStyle = 'rgba(255,255,255,.9)'; pg.fillRect(sx - 1, 0, 2, H); pg.beginPath(); pg.arc(sx, H / 2, 9, 0, Math.PI * 2); pg.fill(); }
    let timer = 0, token = 0;
    function retrace(soon) { clearTimeout(timer); timer = setTimeout(async () => { const my = ++token; st.busy = true; busy.hidden = false; stats.textContent = 'Tracing…'; const t0 = performance.now();
        const ropts = { ...opts, palette: st.palette || undefined };
        try { const res = await run(img, ropts); if (my !== token) return; st.res = res; st.ms = Math.round(performance.now() - t0); }
        catch (e) { if (my === token) stats.textContent = 'Tracing failed: ' + e.message; return; }
        finally { if (my === token) { st.busy = false; busy.hidden = true; } }
        const r = st.res; stats.textContent = r.layers.length ? r.layers.length + ' shape' + (r.layers.length === 1 ? '' : 's') + ' · ' + r.palette.length + ' colour' + (r.palette.length === 1 ? '' : 's') + ' · ' + r.nodes.toLocaleString() + ' nodes · ' + st.ms + ' ms' : 'Nothing to trace. Try another preset or more detail.';
        drawPalette(); paint(); }, soon ? 0 : 260); }
    function drawPalette() { const r = st.res, P = st.palette; pal.replaceChildren(...(r ? r.palette : []).map((hx, i) => { const ent = P && P.find(p => p.hex === hx), locked = !!(ent && ent.lock);
        return h('button', { type: 'button', class: 'vz-sw' + (locked ? ' locked' : ''), style: '--sw:' + hx, 'aria-label': 'Colour ' + (i + 1) + ' ' + hx + (locked ? ', locked' : '') + '. Options', title: hx + (locked ? ' (locked)' : ''), onclick: e => swatchMenu(e.currentTarget, hx, i) }, locked ? '🔒' : ''); }));
      if (r && r.palette.length && opts.mode === 'colour') pal.append(h('button', { type: 'button', class: 'vz-sw-reset', disabled: !P || null, onclick: () => { st.palette = null; retrace(true); } }, 'Reset colours')); }
    // palette edits: everything currently found becomes a seed, so the others hold still while one changes
    const seedFrom = () => st.res.palette.map(hx => { const old = st.palette && st.palette.find(p => p.hex === hx); return { hex: hx, c: rgbOf(hx), lock: !!(old && old.lock) }; });
    function swatchMenu(anchor, hx, i) { if (opts.mode !== 'colour') return ctx.toast('This preset uses one colour. Pick Logo, Clipart or Detailed to edit colours.');
      const others = st.res.palette.filter(x => x !== hx); const ent = st.palette && st.palette.find(p => p.hex === hx);
      popMenu(anchor, [{ head: hx },
        { label: ent && ent.lock ? 'Unlock this colour' : 'Lock this colour', run: () => { const P = seedFrom(); P[i].lock = !P[i].lock; st.palette = P; opts.colours = P.length; colIn.value = P.length; colOut.textContent = P.length; retrace(true); } },
        { label: 'Change to an exact colour…', run: () => { const inp = h('input', { type: 'color', value: hx, style: 'position:fixed;opacity:0;pointer-events:none' }); document.body.append(inp); inp.addEventListener('change', () => { const P = seedFrom(); P[i] = { hex: inp.value, c: rgbOf(inp.value), lock: true }; st.palette = P; inp.remove(); retrace(true); }, { once: true }); inp.addEventListener('blur', () => setTimeout(() => inp.remove(), 300), { once: true }); inp.click(); } },
        others.length ? '-' : null, ...others.slice(0, 12).map(x => ({ label: 'Merge into ' + x, icon: null, run: () => { const P = seedFrom(); const j = P.findIndex(p => p.hex === x); P[i] = { ...P[i], to: j }; P[j].lock = true; st.palette = P; opts.colours = P.length - 1; colIn.value = opts.colours; colOut.textContent = opts.colours; retrace(true); } }))].filter(Boolean)); }

    const slider = (label, key, min, max, tip) => { const out = h('output', null, String(opts[key])); const inp = h('input', { type: 'range', min, max, value: opts[key], 'aria-label': label, oninput: e => { opts[key] = +e.target.value; out.textContent = opts[key]; retrace(); } }); const row = h('label', { class: 'vz-row', title: tip }, h('span', null, label), inp, out); row._in = inp; row._out = out; return row; };
    const colRow = slider('Colours', 'colours', 1, 32, 'How many colours to keep'), colIn = colRow._in, colOut = colRow._out;
    const detRow = slider('Detail', 'detail', 1, 10, 'Higher keeps small marks; lower removes specks'), smRow = slider('Smoothing', 'smooth', 0, 10, 'Higher gives rounder curves and fewer nodes'), coRow = slider('Corners', 'corner', 0, 10, 'Higher keeps more corners sharp');
    const chk = (label, key, tip) => { const inp = h('input', { type: 'checkbox', checked: !!opts[key], onchange: e => { opts[key] = e.target.checked; retrace(); } }); const l = h('label', { class: 'vz-chk', title: tip }, inp, h('span', null, label)); l._in = inp; return l; };
    const bgChk = chk('Remove background', 'removeBg', 'The colour around the edges becomes see-through');
    const stackSeg = h('div', { class: 'rt-seg vz-stack', role: 'radiogroup', 'aria-label': 'Shape layout' });
    const drawStack = () => stackSeg.replaceChildren(...[[true, 'Stacked', 'Shapes overlap, so there are no gaps between colours'], [false, 'Cut-out', 'Each shape has holes where other colours sit, like a sticker sheet']].map(([v, l, t]) => h('button', { type: 'button', role: 'radio', 'aria-checked': String(!!opts.stacked === v), title: t, onclick: () => { opts.stacked = v; drawStack(); retrace(); } }, l)));
    const sizeSel = h('select', { 'aria-label': 'Tracing size', onchange: e => { st.size = e.target.value; work(); retrace(true); } }, SIZES.map(([k, l, px]) => h('option', { value: k, selected: k === st.size }, l + ' (' + px + ' px)')));
    const viewSeg = h('div', { class: 'rt-seg', role: 'radiogroup', 'aria-label': 'Preview' });
    const drawView = () => viewSeg.replaceChildren(...[['split', 'Before | after'], ['traced', 'Traced'], ['outline', 'Outlines + nodes']].map(([k, l]) => h('button', { type: 'button', role: 'radio', 'aria-checked': String(st.view === k), onclick: () => { st.view = k; splitIn.hidden = k !== 'split'; drawView(); paint(); } }, l)));
    const presetBar = h('div', { class: 'vz-presets', role: 'radiogroup', 'aria-label': 'Preset' });
    function syncControls() { [['colours', colRow], ['detail', detRow], ['smooth', smRow], ['corner', coRow]].forEach(([k, r]) => { r._in.value = opts[k]; r._out.textContent = opts[k]; });
      colRow.hidden = opts.mode !== 'colour'; bgChk._in.checked = !!opts.removeBg; bgChk.hidden = opts.mode === 'sil'; stackSeg.hidden = opts.mode !== 'colour' || opts.pixel; drawStack(); }
    const drawPresets = () => presetBar.replaceChildren(...Object.entries(PRESETS).map(([k, p]) => h('button', { type: 'button', role: 'radio', class: 'vz-preset', 'aria-checked': String(st.preset === k), title: p.about, onclick: () => { st.preset = k; opts = { ...PRESETS[k] }; delete opts.name; delete opts.about; st.palette = null; work(); syncControls(); drawPresets(); retrace(true); } }, h('b', null, p.name), h('small', null, p.about))));

    const name = String(o.name || 'Traced picture').slice(0, 40);
    const need = fn => () => { if (!st.res || !st.res.layers.length) return ctx.toast('Nothing traced yet.'); fn(st.res); };
    const svgText = res => toSvg(res, { scale: srcC.width / res.w, title: name });
    const fileBase = name.replace(/[^\w -]+/g, '').trim().replace(/\s+/g, '-').toLowerCase() || 'traced';
    async function pngBlob(res) { const c = document.createElement('canvas'); c.width = srcC.width; c.height = srcC.height; paintTraced(c.getContext('2d'), c.width, c.height, false); return new Promise(r => c.toBlob(r, 'image/png')); }
    const outBtns = h('div', { class: 'btns vz-out' },
      o.from === 'art' ? h('button', { class: 'primary', onclick: need(res => { ctx.art.addTraced(artShapes(res), { replace: true }); ctx.closeModal(); ctx.toast('Traced. The painting is now ' + res.layers.length + ' vector shapes.'); }) }, 'Replace painting') : h('button', { class: 'primary', onclick: need(res => { ctx.closeModal(); toDesign(res, name); }) }, 'Add to Design'),
      o.from === 'art' ? h('button', { onclick: need(res => { ctx.art.addTraced(artShapes(res)); ctx.closeModal(); }) }, 'Keep both') : h('button', { onclick: need(res => { ctx.closeModal(); ctx.art && ctx.art.addTraced ? ctx.art.addTraced(artShapes(res)) : ctx.toast('Open the Art studio once first.'); }) }, 'Add to Art'),
      h('button', { onclick: need(async res => { if (await ctx.download(fileBase + '.svg', new Blob([svgText(res)], { type: 'image/svg+xml' }))) ctx.toast('Saved ' + fileBase + '.svg: one group per colour.'); }) }, 'Save SVG'),
      h('button', { 'aria-haspopup': 'menu', onclick: e => { const a = e.currentTarget; popMenu(a, [
        o.from === 'art' ? { label: 'Add to Design', run: need(res => { ctx.closeModal(); toDesign(res, name); }) } : null,
        { label: 'Add as a new Design page', run: need(res => { ctx.closeModal(); toDesign(res, name, true); }) },
        { label: 'Cut File Workshop (cutter or laser)', hint: 'Design', run: need(res => { ctx.closeModal(); toDesign(res, name, true); setTimeout(() => ctx.design && ctx.design.cutFile && ctx.design.cutFile(), 160); }) },
        { label: 'Part Forge (3D print the outline)', hint: '3D', run: need(() => toPartForge(img, opts)) },
        '-', { label: 'Copy SVG code', run: need(async res => { try { await navigator.clipboard.writeText(svgText(res)); ctx.toast('SVG copied.'); } catch (err) { ctx.toast('Copying is blocked here. Use Save SVG.'); } }) },
        { label: 'Save to the asset tray (PNG)', run: need(async res => { const b = await pngBlob(res); const id = ctx.library && await ctx.library.add({ kind: 'image', name: name + ' (traced)', blob: b }); if (id) ctx.toast('Saved to the asset tray.', { action: { label: 'Send to…', fn: () => ctx.library.sendMenu(a, 'upload', id) } }); }) }].filter(Boolean)); } }, 'More…'));

    const root = h('div', { class: 'vz-root' },
      h('div', { class: 'vz-head' }, h('h3', null, 'Trace to vector'), h('span', { class: 'hint' }, name), h('span', { class: 'st-spacer' }), viewSeg, h('button', { onclick: () => ctx.closeModal(), 'aria-label': 'Close Trace to vector' }, 'Close')),
      h('div', { class: 'vz-body' }, h('div', { class: 'vz-left' }, stage, stats),
        h('aside', { class: 'vz-side', 'aria-label': 'Trace settings' }, h('h4', null, 'Preset'), presetBar, h('h4', null, 'Colours'), colRow, pal,
          h('h4', null, 'Shape'), detRow, smRow, coRow, bgChk, stackSeg, h('label', { class: 'vz-row' }, h('span', null, 'Size'), sizeSel))),
      outBtns);
    drawPresets(); drawView(); syncControls();
    ctx.modal(root, { label: 'Trace to vector', wide: true });
    requestAnimationFrame(() => { fitCanvas(); retrace(true); });
    const ro = new ResizeObserver(() => fitCanvas()); ro.observe(stage);
    const obs = new MutationObserver(() => { if (!root.isConnected) { ro.disconnect(); obs.disconnect(); clearTimeout(timer); token++; } }); obs.observe(document.body, { childList: true, subtree: true });
    return { root, get result() { return st.res; } };
  }

  function pickSource(o) { const items = ctx.library ? ctx.library.list({ kind: 'image' }).slice(0, 24) : [];
    const file = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: e => { const f = e.target.files[0]; e.target.value = ''; if (f) open({ ...o, source: f, name: f.name.replace(/\.[^.]+$/, '') }); } });
    const thumb = it => { const t = typeof it.thumb === 'function' ? it.thumb() : it.thumb; return t && t.tagName === 'CANVAS' ? t.toDataURL() : t; };
    ctx.modal(h('div', { class: 'vz-pick' }, h('h3', null, 'Trace a picture to vector'), h('p', { class: 'hint' }, 'Pick a picture. Line drawings, logos and cartoons trace best.'),
      h('div', { class: 'btns' }, h('button', { class: 'primary', onclick: () => file.click() }, 'Choose a file…'), ctx.scanner ? h('button', { onclick: () => ctx.scanner.open({ then: 'trace' }) }, 'Scan a page…') : null, file),
      items.length ? h('div', { class: 'vz-grid', role: 'list', 'aria-label': 'Pictures in your project' }, items.map(it => h('button', { type: 'button', role: 'listitem', class: 'vz-gi', onclick: () => open({ ...o, source: it.id, name: it.name }) }, thumb(it) ? h('img', { src: thumb(it), alt: '' }) : h('span', { class: 'vz-gi-ph' }), h('small', null, it.name)))) : h('p', { class: 'hint' }, 'No pictures in the asset tray yet.'),
      h('div', { class: 'btns' }, h('button', { onclick: () => ctx.closeModal() }, 'Cancel'))), { label: 'Trace a picture' }); }

  ctx.vectorize = { open, run, PRESETS };
  if (ctx.plus && ctx.plus.addStudioButton) ctx.plus.addStudioButton({ id: 'trace', label: 'Trace', title: 'Trace a picture to vector shapes', show: here => here === 'design', onclick: () => open() });
  if (ctx.addCommand) ctx.addCommand({ id: 'vectorize:open', label: 'Trace to vector: turn a picture into shapes', run: () => open() });
}
