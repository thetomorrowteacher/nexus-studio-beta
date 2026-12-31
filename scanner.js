// Nexus Studio — Scanner: point the camera at a page (or upload photos) and get a clean, flat, digital page.
// It finds the page edges live and can take the picture by itself once you hold still, then straightens and crops it and
// cleans it up: paper turns white, shadows and glare go, lines get crisp. Pages stack into a batch you can reorder, fix
// by hand (corners, filter, brightness, contrast, sharpness, rotation) and export as one PDF or PNGs, or send on: to the
// asset tray, Art, Design, Collage, a Story & World entry or chapter, Trace to vector, or Art frames (a sketchbook).
// Everything happens on this device. No face detection; nothing is uploaded. No OCR: no on-device text reader small
// enough to bundle is included.
import { h } from './ui.js';
import { findPage, warp, clean, classify, rotate, order } from './scancore.js';
import { makePdf, dataUrlBytes, makeZip } from './pdfmini.js';
import { popMenu, askConfirm } from './commands.js';

const FILTERS = [['auto', 'Auto', 'Picks the best clean-up for this page'], ['magic', 'Magic colour', 'White paper, bright ink, colours kept'], ['bw', 'Black & white', 'Crisp black lines on white: best for text and line drawings'], ['grey', 'Greyscale', 'Clean grey tones, no colour'], ['original', 'Original', 'Straightened and cropped only']];
const uid = () => 's' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches || document.body.classList.contains('motion-off');

export function initScanner(ctx) {
  let S = null;   // the open session

  function open(o = {}) {
    if (S) close();
    S = { pages: [], cur: -1, mode: 'start', stream: null, timer: 0, auto: true, stable: 0, last: null, needMove: false, cool: 0, then: o.then || null, adjusting: false };
    const root = h('div', { class: 'sc-root' }); S.root = root; draw();
    ctx.modal(root, { label: 'Scanner', wide: true });
    const obs = new MutationObserver(() => { if (!root.isConnected) { obs.disconnect(); stopCam(); S = null; } }); obs.observe(document.body, { childList: true, subtree: true });
    if (o.camera) startCam();
  }
  function close() { stopCam(); S = null; ctx.closeModal(); }

  /* ---------- camera ---------- */
  async function startCam() { if (!S) return; S.mode = 'camera'; draw();
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { camError('This browser has no camera access here. Upload photos instead.'); return; }
    try { S.stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false }); }
    catch (e) { camError(e && e.name === 'NotAllowedError' ? 'Camera permission was not given. You can allow it in the browser, or upload photos instead.' : 'No camera could be opened. Upload photos instead.'); return; }
    if (!S) { S && stopCam(); return; } const v = S.root.querySelector('.sc-video'); if (!v) return; v.srcObject = S.stream; await v.play().catch(() => {}); loop(); }
  function camError(msg) { if (!S) return; S.mode = 'start'; draw(); ctx.toast(msg); }
  function stopCam() { if (!S) return; clearTimeout(S.timer); if (S.stream) S.stream.getTracks().forEach(t => t.stop()); S.stream = null; }
  const det = document.createElement('canvas');
  function loop() { if (!S || S.mode !== 'camera') return; const v = S.root.querySelector('.sc-video'), ov = S.root.querySelector('.sc-ov'), msg = S.root.querySelector('.sc-msg');
    if (v && v.videoWidth && ov) { const k = Math.min(1, 480 / Math.max(v.videoWidth, v.videoHeight)); det.width = Math.round(v.videoWidth * k); det.height = Math.round(v.videoHeight * k); det.getContext('2d', { willReadFrequently: true }).drawImage(v, 0, 0, det.width, det.height);
      const q = findPage(det), r = v.getBoundingClientRect(); ov.width = r.width; ov.height = r.height; const og = ov.getContext('2d'); og.clearRect(0, 0, ov.width, ov.height);
      // the video is shown with object-fit: contain
      const vk = Math.min(r.width / v.videoWidth, r.height / v.videoHeight), ox = (r.width - v.videoWidth * vk) / 2, oy = (r.height - v.videoHeight * vk) / 2, toScreen = p => [ox + p[0] / k * vk, oy + p[1] / k * vk];
      if (q) { const moved = S.last ? Math.max(...q.map((p, i) => Math.hypot(p[0] - S.last[i][0], p[1] - S.last[i][1]))) / Math.max(det.width, det.height) : 1;
        S.stable = moved < .022 ? S.stable + 1 : 0; if (S.needMove && moved > .08) S.needMove = false; S.last = q;
        const ready = Math.min(1, S.stable / 7), col = getComputedStyle(S.root).getPropertyValue(ready >= 1 ? '--ok' : '--ac').trim() || '#3cf';
        og.lineWidth = 3; og.strokeStyle = col; og.fillStyle = col; og.beginPath(); q.map(toScreen).forEach((p, i) => i ? og.lineTo(p[0], p[1]) : og.moveTo(p[0], p[1])); og.closePath(); og.globalAlpha = .16; og.fill(); og.globalAlpha = 1; og.stroke();
        q.map(toScreen).forEach(p => { og.beginPath(); og.arc(p[0], p[1], 6, 0, Math.PI * 2); og.fillStyle = col; og.fill(); });
        if (msg) msg.textContent = S.needMove ? 'Got it. Move to the next page.' : S.auto ? (ready >= 1 ? 'Capturing…' : 'Page found. Hold still…') : 'Page found. Press the shutter.';
        if (S.auto && !S.needMove && S.stable >= 7 && Date.now() > S.cool) capture(q.map(p => [p[0] / k, p[1] / k])); }
      else { S.stable = 0; S.last = null; S.needMove = false; if (msg) msg.textContent = 'Looking for the page… Put it on a darker surface, with all four corners in view.'; } }
    S.timer = setTimeout(loop, 170); }
  function capture(quad) { if (!S) return; const v = S.root.querySelector('.sc-video'); if (!v || !v.videoWidth) return; const c = document.createElement('canvas'); c.width = v.videoWidth; c.height = v.videoHeight; c.getContext('2d').drawImage(v, 0, 0);
    if (!quad) { const k = Math.min(1, 480 / Math.max(c.width, c.height)); const q = S.last; quad = q ? q.map(p => [p[0] / k, p[1] / k]) : null; }
    S.cool = Date.now() + 1800; S.needMove = true; S.stable = 0;
    const fl = S.root.querySelector('.sc-flash'); if (fl && !calm()) { fl.classList.remove('go'); void fl.offsetWidth; fl.classList.add('go'); }
    addPage(c, quad); ctx.toast('Page ' + S.pages.length + ' captured.'); }

  /* ---------- pages ---------- */
  const full = c => [[0, 0], [c.width, 0], [c.width, c.height], [0, c.height]];
  function addPage(orig, quad) { const p = { id: uid(), orig, found: quad, quad: quad || full(orig), filter: 'auto', adj: { bright: 0, contrast: 0, sharpen: 1, strength: 5 }, rot: 0, flat: null, out: null, kind: null }; S.pages.push(p); S.cur = S.pages.length - 1; process(p); drawStack(); return p; }
  function process(p, soon) { p.out = null; p.busy = true; if (S && S.mode !== 'camera') drawView(); setTimeout(() => { if (!S) return;
      if (!p.flat) p.flat = warp(p.orig, p.quad); if (!p.kind) p.kind = classify(p.flat); p.out = rotate(clean(p.flat, p.filter, p.adj), p.rot); p.busy = false; p.thumb = thumbOf(p.out);
      drawStack(); if (S.mode !== 'camera' && S.pages[S.cur] === p) drawView(); }, soon ? 0 : 30); }
  const thumbOf = c => { const k = 120 / Math.max(c.width, c.height), t = document.createElement('canvas'); t.width = Math.max(1, Math.round(c.width * k)); t.height = Math.max(1, Math.round(c.height * k)); t.getContext('2d').drawImage(c, 0, 0, t.width, t.height); return t.toDataURL('image/jpeg', .7); };
  async function upload(files) { const list = [...files].filter(f => /^image\//.test(f.type)).slice(0, 30); if (!list.length) return; S.mode = 'pages'; draw();
    for (const f of list) { try { const bm = await createImageBitmap(f), k = Math.min(1, 3000 / Math.max(bm.width, bm.height)), c = document.createElement('canvas'); c.width = Math.round(bm.width * k); c.height = Math.round(bm.height * k); c.getContext('2d').drawImage(bm, 0, 0, c.width, c.height); addPage(c, findPage(c)); } catch (e) { ctx.toast('“' + f.name + '” could not be read.'); } }
    drawView(); }

  /* ---------- drawing the dialog ---------- */
  function draw() { if (!S) return; const root = S.root;
    const file = h('input', { type: 'file', accept: 'image/*', multiple: true, hidden: true, onchange: e => { upload(e.target.files); e.target.value = ''; } });
    const head = h('div', { class: 'sc-head' }, h('h3', null, 'Scanner'), h('span', { class: 'hint' }, 'Turns a photo of a page into a clean digital page. Stays on this device.'), h('span', { class: 'st-spacer' }),
      S.pages.length && S.mode === 'camera' ? h('button', { class: 'primary', onclick: () => { stopCam(); S.mode = 'pages'; draw(); } }, 'Done (' + S.pages.length + ')') : null,
      h('button', { onclick: close, 'aria-label': 'Close Scanner' }, 'Close'));
    S.fileIn = file;
    if (S.mode === 'start') { root.replaceChildren(head, h('div', { class: 'sc-start' },
        h('button', { class: 'sc-big', onclick: startCam }, h('b', null, '📷 Use the camera'), h('small', null, 'Finds the page and snaps it when you hold still')),
        h('button', { class: 'sc-big', onclick: () => file.click() }, h('b', null, '⬆ Upload photos'), h('small', null, 'One or many pictures of pages, drawings or whiteboards')), file,
        h('ul', { class: 'sc-tips' }, h('li', null, 'Lay the page on a darker table, all four corners in view.'), h('li', null, 'Even light is best; the clean-up removes most shadows.'), h('li', null, 'Scanning a sketchbook? Each page can become an Art frame.'))),
      S.pages.length ? h('div', { class: 'btns' }, h('button', { onclick: () => { S.mode = 'pages'; draw(); } }, 'Back to my pages')) : null); return; }
    if (S.mode === 'camera') { root.replaceChildren(head, h('div', { class: 'sc-cam' },
        h('div', { class: 'sc-camview' }, h('video', { class: 'sc-video', playsinline: '', muted: '', autoplay: '', 'aria-label': 'Camera view' }), h('canvas', { class: 'sc-ov', 'aria-hidden': 'true' }), h('div', { class: 'sc-flash', 'aria-hidden': 'true' })),
        h('div', { class: 'sc-camctl' }, h('p', { class: 'sc-msg', role: 'status', 'aria-live': 'polite' }, 'Starting the camera…'),
          h('label', { class: 'vz-chk' }, h('input', { type: 'checkbox', checked: S.auto, onchange: e => { S.auto = e.target.checked; } }), h('span', null, 'Auto-capture when steady')),
          h('button', { class: 'sc-shutter', 'aria-label': 'Take the picture now', onclick: () => capture(null) }),
          h('div', { class: 'sc-mini' }, S.pages.slice(-4).map(p => p.thumb ? h('img', { src: p.thumb, alt: '' }) : h('span', { class: 'sc-mini-ph' }))),
          h('button', { onclick: () => file.click() }, 'Upload instead'), file))); return; }
    root.replaceChildren(head, h('div', { class: 'sc-body' }, h('aside', { class: 'sc-stack', 'aria-label': 'Pages' }), h('div', { class: 'sc-view' }), h('aside', { class: 'sc-side', 'aria-label': 'Clean-up' })), h('div', { class: 'btns sc-out' }), file);
    drawStack(); drawView(); }

  function drawStack() { if (!S) return; const box = S.root.querySelector('.sc-stack'); if (!box) { const mini = S.root.querySelector('.sc-mini'); if (mini) mini.replaceChildren(...S.pages.slice(-4).map(p => p.thumb ? h('img', { src: p.thumb, alt: '' }) : h('span', { class: 'sc-mini-ph' }))); return; }
    const moveP = (i, d) => { const j = i + d; if (j < 0 || j >= S.pages.length) return; [S.pages[i], S.pages[j]] = [S.pages[j], S.pages[i]]; S.cur = j; drawStack(); drawView(); setTimeout(() => S && S.root.querySelector('.sc-th[data-i="' + j + '"]')?.focus(), 0); };
    box.replaceChildren(h('ol', { class: 'sc-list' }, S.pages.map((p, i) => h('li', { class: i === S.cur ? 'on' : '' },
      h('button', { type: 'button', class: 'sc-th', 'data-i': i, 'aria-current': i === S.cur ? 'true' : null, 'aria-label': 'Page ' + (i + 1) + (p.busy ? ', cleaning up' : '') + '. Alt+Up or Alt+Down to move it.', onclick: () => { S.cur = i; S.adjusting = false; drawStack(); drawView(); },
        onkeydown: e => { if (e.altKey && e.key === 'ArrowUp') { e.preventDefault(); moveP(i, -1); } else if (e.altKey && e.key === 'ArrowDown') { e.preventDefault(); moveP(i, 1); } else if (e.key === 'Delete') { e.preventDefault(); del(i); } } },
        p.thumb ? h('img', { src: p.thumb, alt: '' }) : h('span', { class: 'sc-th-ph' }, '…'), h('b', null, String(i + 1))),
      h('span', { class: 'sc-thb' }, h('button', { type: 'button', 'aria-label': 'Move page ' + (i + 1) + ' up', disabled: i === 0 || null, onclick: () => moveP(i, -1) }, '↑'), h('button', { type: 'button', 'aria-label': 'Move page ' + (i + 1) + ' down', disabled: i === S.pages.length - 1 || null, onclick: () => moveP(i, 1) }, '↓'), h('button', { type: 'button', 'aria-label': 'Remove page ' + (i + 1), onclick: () => del(i) }, '✕'))))),
      h('div', { class: 'sc-add' }, h('button', { onclick: startCam }, '+ Camera'), h('button', { onclick: () => S.fileIn.click() }, '+ Upload'))); }
  async function del(i) { if (!await askConfirm(ctx, 'Remove page ' + (i + 1) + ' from this scan?', { ok: 'Remove', danger: true })) return; S.pages.splice(i, 1); S.cur = Math.min(S.cur, S.pages.length - 1); if (!S.pages.length) { S.mode = 'start'; draw(); return; } drawStack(); drawView(); }

  function drawView() { if (!S) return; const view = S.root.querySelector('.sc-view'), side = S.root.querySelector('.sc-side'), out = S.root.querySelector('.sc-out'); if (!view) return; const p = S.pages[S.cur];
    if (!p) { view.replaceChildren(h('p', { class: 'hint' }, 'No pages yet.')); side.replaceChildren(); out.replaceChildren(); return; }
    if (S.adjusting) cornerEditor(view, p); else { view.replaceChildren(p.out ? (() => { const c = p.out; c.classList.add('sc-page'); c.setAttribute('role', 'img'); c.setAttribute('aria-label', 'Page ' + (S.cur + 1) + ' after clean-up'); return c; })() : h('div', { class: 'sc-busy', role: 'status' }, 'Cleaning up…'));
      if (p.out) { const c = p.out, fitIt = () => { const r = view.getBoundingClientRect(), k = Math.min((r.width - 24) / c.width, (r.height - 24) / c.height); c.style.width = Math.max(40, c.width * k) + 'px'; c.style.height = Math.max(40, c.height * k) + 'px'; }; fitIt(); requestAnimationFrame(fitIt); } }
    const kindName = { document: 'a text page', drawing: 'a drawing', photo: 'a photo' }[p.kind] || '';
    const adjRow = (label, key, min, max) => h('label', { class: 'vz-row' }, h('span', null, label), h('input', { type: 'range', min, max, value: p.adj[key], 'aria-label': label, onchange: e => { p.adj[key] = +e.target.value; e.target.nextSibling.textContent = p.adj[key]; process(p); } }), h('output', null, String(p.adj[key])));
    side.replaceChildren(h('h4', null, 'Clean-up'), h('div', { class: 'sc-filters', role: 'radiogroup', 'aria-label': 'Clean-up filter' }, FILTERS.map(([k, l, t]) => h('button', { type: 'button', role: 'radio', 'aria-checked': String(p.filter === k), title: t, onclick: () => { p.filter = k; process(p); drawView(); } }, l))),
      p.filter === 'auto' && kindName ? h('p', { class: 'hint' }, 'Looks like ' + kindName + '.') : null,
      h('details', { class: 'sc-adj', open: S.adjOpen || null, ontoggle: e => { S.adjOpen = e.target.open; } }, h('summary', null, 'Adjust'), adjRow('Brightness', 'bright', -50, 50), adjRow('Contrast', 'contrast', -50, 50), adjRow('Sharpen', 'sharpen', 0, 3), p.filter === 'bw' ? adjRow('Ink strength', 'strength', 0, 10) : null),
      h('div', { class: 'btns sc-rot' }, h('button', { 'aria-label': 'Turn left', title: 'Turn left', onclick: () => { p.rot--; process(p, true); } }, '⟲'), h('button', { 'aria-label': 'Turn right', title: 'Turn right', onclick: () => { p.rot++; process(p, true); } }, '⟳'),
        h('button', { 'aria-pressed': String(S.adjusting), onclick: () => { S.adjusting = !S.adjusting; drawView(); } }, S.adjusting ? 'Done with corners' : 'Adjust corners')),
      S.pages.length > 1 ? h('button', { class: 'sc-all', onclick: () => { S.pages.forEach(q => { if (q === p) return; q.filter = p.filter; q.adj = { ...p.adj }; process(q); }); ctx.toast('Applied to all ' + S.pages.length + ' pages.'); } }, 'Use these settings on every page') : null,
      h('p', { class: 'hint sc-note' }, 'Text reading (OCR) is not included: no on-device reader small enough to bundle. Your scan stays a picture.'));
    out.replaceChildren(h('button', { class: 'primary', onclick: e => pdfMenu(e.currentTarget) }, 'Export PDF (' + S.pages.length + ' page' + (S.pages.length === 1 ? '' : 's') + ')'),
      h('button', { onclick: savePngs }, S.pages.length > 1 ? 'Save PNGs (.zip)' : 'Save PNG'),
      h('button', { 'aria-haspopup': 'menu', onclick: e => sendMenu(e.currentTarget) }, 'Send to…'),
      h('button', { 'aria-haspopup': 'menu', onclick: e => turnMenu(e.currentTarget) }, 'Turn into…'),
      S.then === 'trace' ? h('button', { class: 'primary', onclick: () => traceCur() }, 'Trace this page') : null); }

  function cornerEditor(view, p) { const wrap = h('div', { class: 'sc-corners' }), c = p.orig; const img = h('canvas', { class: 'sc-orig', width: c.width, height: c.height, 'aria-hidden': 'true' }); img.getContext('2d').drawImage(c, 0, 0);
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); svg.setAttribute('class', 'sc-quad'); svg.setAttribute('viewBox', '0 0 ' + c.width + ' ' + c.height); svg.setAttribute('preserveAspectRatio', 'none'); svg.setAttribute('aria-hidden', 'true');
    const poly = document.createElementNS('http://www.w3.org/2000/svg', 'polygon'); svg.append(poly); const names = ['Top-left', 'Top-right', 'Bottom-right', 'Bottom-left'];
    const q = p.quad.map(pt => pt.slice()); const handles = q.map((pt, i) => h('button', { type: 'button', class: 'sc-h', 'aria-label': names[i] + ' corner. Arrow keys move it; Shift moves faster.' }));
    const place = () => { poly.setAttribute('points', q.map(pt => pt.join(',')).join(' ')); handles.forEach((b, i) => { b.style.left = (q[i][0] / c.width * 100) + '%'; b.style.top = (q[i][1] / c.height * 100) + '%'; }); };
    const commit = () => { p.quad = order(q.map(pt => pt.slice())); p.flat = null; p.kind = null; process(p); };
    handles.forEach((b, i) => { b.addEventListener('pointerdown', e => { e.preventDefault(); b.setPointerCapture(e.pointerId); const r = img.getBoundingClientRect(); const mv = ev => { q[i][0] = Math.max(0, Math.min(c.width, (ev.clientX - r.left) / r.width * c.width)); q[i][1] = Math.max(0, Math.min(c.height, (ev.clientY - r.top) / r.height * c.height)); place(); }; const up = () => { b.removeEventListener('pointermove', mv); b.removeEventListener('pointerup', up); commit(); }; b.addEventListener('pointermove', mv); b.addEventListener('pointerup', up); });
      b.addEventListener('keydown', e => { const st = (e.shiftKey ? .03 : .005) * Math.max(c.width, c.height), d = { ArrowLeft: [-st, 0], ArrowRight: [st, 0], ArrowUp: [0, -st], ArrowDown: [0, st] }[e.key]; if (!d) return; e.preventDefault(); q[i][0] = Math.max(0, Math.min(c.width, q[i][0] + d[0])); q[i][1] = Math.max(0, Math.min(c.height, q[i][1] + d[1])); place(); clearTimeout(b._t); b._t = setTimeout(commit, 350); }); });
    const stage = h('div', { class: 'sc-cstage' }, img, svg, ...handles); place();
    wrap.append(stage, h('div', { class: 'btns' }, p.found ? h('button', { onclick: () => { p.quad = p.found.map(pt => pt.slice()); p.flat = null; process(p); cornerEditor(view, p); } }, 'Back to the found page') : null, h('button', { onclick: () => { p.quad = full(c); p.flat = null; process(p); cornerEditor(view, p); } }, 'Use the whole photo'), h('button', { class: 'primary', onclick: () => { S.adjusting = false; drawView(); } }, 'Done')));
    view.replaceChildren(wrap);
    // size the photo to fit the space, so the handles (placed in %) sit on the real corners
    requestAnimationFrame(() => { const r = view.getBoundingClientRect(), bh = wrap.querySelector('.btns').getBoundingClientRect().height, k = Math.min((r.width - 24) / c.width, (r.height - bh - 36) / c.height); stage.style.width = Math.max(50, c.width * k) + 'px'; stage.style.height = Math.max(50, c.height * k) + 'px'; }); }

  /* ---------- out ---------- */
  const ready = () => { if (S.pages.some(p => !p.out)) { ctx.toast('Still cleaning up. Try again in a moment.'); return false; } return true; };
  const baseName = () => 'scan-' + new Date().toISOString().slice(0, 10);
  function pdfMenu(anchor) { popMenu(anchor, [{ head: 'Page size' }, { label: 'Fit each page to its scan', run: () => savePdf('fit') }, { label: 'A4', run: () => savePdf('a4') }, { label: 'US Letter', run: () => savePdf('letter') }]); }
  async function savePdf(size) { if (!ready()) return; const pdf = makePdf({ title: 'Scan' });
    for (const p of S.pages) { const c = p.out, bytes = (dataUrlBytes(c.toDataURL('image/jpeg', p.filter === 'bw' ? .82 : .86)) || {}).bytes; const land = c.width > c.height;
      let pw, ph; if (size === 'a4') [pw, ph] = land ? [842, 595] : [595, 842]; else if (size === 'letter') [pw, ph] = land ? [792, 612] : [612, 792]; else { const k = 72 / 150; pw = Math.min(1440, c.width * k); ph = c.height * (pw / c.width); }
      const m = size === 'fit' ? 0 : 24, k = Math.min((pw - m * 2) / c.width, (ph - m * 2) / c.height), w = c.width * k, hh = c.height * k;
      pdf.page(pw, ph).image(bytes, c.width, c.height, (pw - w) / 2, (ph - hh) / 2, w, hh); }
    const n = S.pages.length; if (await ctx.download(baseName() + '.pdf', pdf.blob())) ctx.toast('Saved a ' + n + '-page PDF.'); }
  const pngBytes = c => new Promise(r => c.toBlob(b => b.arrayBuffer().then(a => r(new Uint8Array(a))), 'image/png'));
  async function savePngs() { if (!ready()) return; const pages = S.pages.slice(); if (pages.length === 1) { const b = await new Promise(r => pages[0].out.toBlob(r, 'image/png')); if (await ctx.download(baseName() + '.png', b)) ctx.toast('Saved the page as a PNG.'); return; }
    const files = []; for (let i = 0; i < pages.length; i++) files.push({ name: baseName() + '-' + String(i + 1).padStart(2, '0') + '.png', data: await pngBytes(pages[i].out) });
    if (await ctx.download(baseName() + '.zip', new Blob([makeZip(files)], { type: 'application/zip' }))) ctx.toast('Saved ' + files.length + ' PNGs in a .zip.'); }
  // into the asset tray (this device's store), so every studio's Send to can use the page
  async function toLibrary(p, i) { if (!ctx.library) return null; if (p.libId) return p.libId; const b = await new Promise(r => p.out.toBlob(r, p.filter === 'bw' || p.kind !== 'photo' ? 'image/png' : 'image/jpeg', .9)); p.libId = await ctx.library.add({ kind: 'image', name: 'Scan ' + (i + 1), blob: b }); return p.libId; }
  async function sendMenu(anchor) { if (!ready()) return; const i = S.cur, id = await toLibrary(S.pages[i], i); if (!id) return ctx.toast('The asset tray is not available.'); ctx.library.sendMenu(anchor, 'upload', id); }
  function turnMenu(anchor) { popMenu(anchor, [
    { label: 'Trace to vector', hint: 'this page', run: () => traceCur() },
    { label: 'Art frames (sketchbook)', hint: S.pages.length + ' page' + (S.pages.length === 1 ? '' : 's'), run: () => { if (!ready()) return; if (!ctx.art || !ctx.art.addFrames) return ctx.toast('Open the Art studio once first.'); const n = S.pages.length; ctx.art.addFrames(S.pages.map(p => p.out)); close(); ctx.toast(n + ' new Art frame' + (n === 1 ? '' : 's') + ', one per page. Press Play to flip through.'); } },
    { label: 'Story & World entry…', hint: 'this page', run: async () => { if (!ready()) return; const id = await toLibrary(S.pages[S.cur], S.cur); if (id) ctx.library.send(id, 'worldhub'); } },
    { label: 'A chapter page…', hint: 'this page', run: () => toChapter() },
    { label: 'All pages to the asset tray', run: async () => { if (!ready()) return; const pages = S.pages.slice(); for (let i = 0; i < pages.length; i++) await toLibrary(pages[i], i); ctx.toast(pages.length + ' page' + (pages.length === 1 ? '' : 's') + ' in the asset tray (Shift+A).'); } }]); }
  function traceCur() { if (!ready() || !ctx.vectorize) return; const p = S.pages[S.cur], c = p.out, name = 'Scan ' + (S.cur + 1), preset = p.filter === 'bw' || p.kind === 'document' || p.kind === 'drawing' ? 'line' : 'clip'; close(); ctx.vectorize.open({ source: c, name, preset }); }
  async function toChapter() { if (!ready()) return; const L = ctx.project && ctx.project.lore, chs = L && Array.isArray(L.entries) ? L.entries.filter(e => e && e.type === 'chapter') : [];
    if (!chs.length) return ctx.toast('Add a chapter in Story & World first.'); const i = S.cur, id = await toLibrary(S.pages[i], i); if (!id) return;
    const pick = e => { e.body = String(e.body || '').replace(/\s+$/, '') + '\n\n![Scan ' + (i + 1) + '](lib:' + id + '){center}\n'; ctx.bus.emit('changed'); close(); ctx.toast('The page is in “' + e.name + '”.', { action: { label: 'Open', fn: () => { ctx.goStudio('story'); setTimeout(() => ctx.openStory && ctx.openStory(e.id), 60); } } }); };
    popMenu(S.root.querySelector('.sc-out button:last-child') || S.root, [{ head: 'Add to which chapter?' }, ...chs.slice(0, 30).map(e => ({ label: e.name || 'Untitled chapter', run: () => pick(e) }))]); }

  ctx.scanner = { open, close };
  if (ctx.plus && ctx.plus.addStudioButton) ctx.plus.addStudioButton({ id: 'scan', label: 'Scan', title: 'Scanner: turn a photo of a page into a clean digital page', show: here => here === 'design' || here === 'art', onclick: () => open() });
  if (ctx.addCommand) ctx.addCommand({ id: 'scanner:open', label: 'Scanner: turn a photo of a page into a clean digital page', run: () => open() });
}
