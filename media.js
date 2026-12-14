// Nexus Studio — 4. shared media (LucidLink and Blackmagic Cloud's shared bins, Frame.io Camera to Cloud, done on free parts).
//   In a live session the Video studio's files travel with the project: each video or sound file is uploaded once as an
//   artifact asset and everyone's copy fetches it. Files over the upload limit travel as a small preview copy (480p),
//   made in the browser, and the person who added it keeps the full file for the final export.
//   Phone as a camera: open Nexus on a phone, join with the session code, record up to a minute and it lands on everyone's
//   timeline.
import { h } from './ui.js';

const LIMIT = 19.5 * 1024 * 1024, PROXY_MAX_S = 300, PHONE_MAX_S = 60;
const NEXUS_URL = 'https://claude.ai/artifact/HJaGX9nYxKZfdfhfgwSyn3';

export function initMedia(ctx) {
  const { bus } = ctx, R = ctx.review;
  let assets; const getAssets = async () => (assets !== undefined ? assets : (assets = await R.use('assets')));
  const busy = new Map();          // media id -> 'uploading' | 'preview' | 'failed'
  const V = () => ctx.video && ctx.video.state;

  /* ---------- fetching: a clip whose file is not here comes from the shared asset ---------- */
  (function hook() {
    if (!ctx.video) return setTimeout(hook, 200);
    ctx.video.fetchAsset = async m => { try { const r = await fetch('/_blob/' + m.asset); if (!r.ok) return null; return await r.blob(); } catch (e) { return null; } };
  })();

  /* ---------- a 480p preview copy, made by playing the file once into a recorder ---------- */
  function preview(blob, m) {
    return new Promise((res, rej) => {
      const url = URL.createObjectURL(blob), v = document.createElement('video'); v.src = url; v.muted = false; v.playsInline = true; v.preload = 'auto';
      v.onerror = () => { URL.revokeObjectURL(url); rej(new Error('cannot read')); };
      v.onloadedmetadata = async () => {
        const k = Math.min(1, 480 / Math.max(1, Math.min(v.videoWidth, v.videoHeight))), W = Math.max(2, Math.round(v.videoWidth * k / 2) * 2), H = Math.max(2, Math.round(v.videoHeight * k / 2) * 2);
        const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d');
        const stream = cv.captureStream(24);
        try { const ac = new AudioContext(), src = ac.createMediaElementSource(v), dst = ac.createMediaStreamDestination(); src.connect(dst); dst.stream.getAudioTracks().forEach(t => stream.addTrack(t)); v._ac = ac; } catch (e) { v.muted = true; }
        const type = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4'].find(t => MediaRecorder.isTypeSupported(t)) || '';
        const rec = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 700000, audioBitsPerSecond: 64000 }), parts = [];
        rec.ondataavailable = e => e.data.size && parts.push(e.data);
        rec.onstop = () => { URL.revokeObjectURL(url); try { v._ac && v._ac.close(); } catch (e) {} res(new Blob(parts, { type: (type || 'video/webm').split(';')[0] })); };
        let raf = 0; const draw = () => { g.drawImage(v, 0, 0, W, H); if (v.currentTime >= PROXY_MAX_S || v.ended) { cancelAnimationFrame(raf); v.pause(); if (rec.state !== 'inactive') rec.stop(); return; } busy.set(m.id, 'preview ' + Math.round(100 * v.currentTime / Math.min(PROXY_MAX_S, v.duration || 1)) + '%'); paintList(); raf = requestAnimationFrame(draw); };
        v.onended = () => { if (rec.state !== 'inactive') rec.stop(); };
        rec.start(1000); try { await v.play(); } catch (e) { v.muted = true; await v.play().catch(() => {}); } draw();
      };
    });
  }

  /* ---------- sharing one file ---------- */
  async function share(m, quiet) {
    if (!m || m.asset || busy.get(m.id) === 'uploading' || String(busy.get(m.id) || '').startsWith('preview')) return;
    if (m.kind !== 'video' && m.kind !== 'audio' && m.kind !== 'song') return;
    const a = await getAssets(); if (!a) { if (!quiet) ctx.toast('Only Editors of Nexus can share files here. Your clips stay on this device.'); return; }
    let blob = null; try { blob = await ctx.video.file(m); } catch (e) { blob = null; }
    if (!blob) { if (!quiet) ctx.toast(m.name + ' is not on this device, so it cannot be shared from here.'); return; }
    let up = blob, isProxy = false;
    if (blob.size > LIMIT) {
      if (m.kind !== 'video') { busy.set(m.id, 'failed'); paintList(); if (!quiet) ctx.toast(m.name + ' is too big to share. Shorter sound files work.'); return; }
      busy.set(m.id, 'preview 0%'); paintList();
      try { up = await preview(blob, m); isProxy = true; } catch (e) { busy.set(m.id, 'failed'); paintList(); return; }
      if (up.size > LIMIT) { busy.set(m.id, 'failed'); paintList(); ctx.toast('The preview of ' + m.name + ' is still too big. Trim it shorter first.'); return; }
    }
    busy.set(m.id, 'uploading'); paintList();
    try {
      const r = await a.upload(up instanceof File ? up : new File([up], (m.name || 'clip').replace(/[^\w.-]+/g, '_'), { type: up.type || (m.kind === 'video' ? 'video/webm' : 'audio/webm') }));
      m.asset = r.id; if (isProxy) { m.proxy = true; if ((m.dur || 0) > PROXY_MAX_S) m.proxyCut = PROXY_MAX_S; } busy.delete(m.id);
      ctx.video.commit(true); paintList();
      if (!quiet) ctx.toast(m.name + (isProxy ? ' is shared as a preview copy. Your full file stays here for the final export.' : ' is shared with the session.'));
    } catch (e) {
      busy.set(m.id, 'failed'); paintList();
      if (!quiet) ctx.toast((e && e.message) || ('Could not share ' + m.name));
    }
  }
  const unshared = () => (V() ? V().media : []).filter(m => (m.kind === 'video' || m.kind === 'audio' || m.kind === 'song') && !m.asset);
  async function shareAll(quiet) { for (const m of unshared()) { if (busy.get(m.id) === 'failed' && quiet) continue; await share(m, quiet); } }
  // in a live session, new files are shared by the person who added them, a few seconds after they land
  setInterval(() => { if (R.live && R.can('edit') && ctx.video && unshared().length && ![...busy.values()].some(s => s === 'uploading' || String(s).startsWith('preview'))) shareAll(true); }, 5000);

  /* ---------- the Media panel ---------- */
  let listEl = null;
  const state = m => m.asset ? (m.proxy ? ['Shared as a preview copy', 'ok'] : ['Shared', 'ok']) : busy.get(m.id) === 'uploading' ? ['Sharing…', 'go'] : String(busy.get(m.id) || '').startsWith('preview') ? ['Making a preview copy ' + busy.get(m.id).split(' ')[1], 'go'] : busy.get(m.id) === 'failed' ? ['Could not share', 'bad'] : ctx.video.hasFile(m) ? ['On this device only', 'loc'] : ['Missing here', 'bad'];
  function paintList() {
    if (!listEl || !listEl.isConnected) return; const ms = (V() ? V().media : []).filter(m => m.kind !== 'image');
    listEl.replaceChildren(...(ms.length ? ms.map(m => { const [s, c] = state(m); return h('li', { class: 'rv-mrow' }, h('b', null, m.name || 'Clip'), h('span', { class: 'rv-tag rv-' + c }, s), !m.asset && ctx.video.hasFile(m) && !busy.has(m.id) ? h('button', { class: 'rv-mini', onclick: () => share(m) }, 'Share') : null); }) : [h('li', { class: 'rv-empty' }, 'No video or sound files yet. Import some in Video, or record one with a phone.')]));
  }
  function openPanel() {
    listEl = h('ul', { class: 'rv-mlist' });
    R.modal('Shared media',
      h('p', { class: 'hint' }, R.live ? 'Everyone in this session sees the same files. Big files travel as a 480p preview copy; the person who added one keeps the full file for the final export.' : 'Start or join a live session (the Live pill) and your video and sound files are shared with everyone in it.'),
      listEl,
      h('div', { class: 'btns' },
        h('button', { disabled: !unshared().length, onclick: () => shareAll(false) }, 'Share all now'),
        h('button', { onclick: phoneInfo }, 'Phone as a camera'),
        h('button', { onclick: () => phoneCam() }, 'Record with this device')));
    paintList();
  }
  bus.on('changed', () => paintList());

  /* ---------- the phone as a camera ---------- */
  const loadQR = () => window.qrcode ? Promise.resolve(window.qrcode) : new Promise((res) => { const s = document.createElement('script'); s.src = './vendor/qrcode-generator/qrcode.js'; s.onload = () => res(window.qrcode || null); s.onerror = () => res(null); document.head.append(s); });
  async function phoneInfo() {
    const box = h('div', { class: 'rv-qr' }, 'Making the code…'), code = ctx.collab && ctx.collab.code;
    R.modal('Use a phone as a camera', box,
      h('ol', { class: 'rv-steps' },
        h('li', null, 'Scan this with the phone, or open Nexus Studio on it.'),
        h('li', null, code ? 'Join the session with the code ' : 'Start a live session here first (the Live pill), then join it on the phone with its code.', code ? h('b', { class: 'rv-code' }, code) : null),
        h('li', null, 'On the phone open Video, then Tools, Shared media, Record with this device. Up to one minute.'),
        h('li', null, 'The clip lands on everyone\'s timeline, on the Main track at the end.')));
    const q = await loadQR(); if (!q) { box.textContent = NEXUS_URL; return; }
    const qr = q(0, 'M'); qr.addData(NEXUS_URL); qr.make(); const n = qr.getModuleCount(), s = 6, cv = document.createElement('canvas'); cv.width = cv.height = (n + 8) * s; const g = cv.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height); g.fillStyle = '#000';
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (qr.isDark(y, x)) g.fillRect((x + 4) * s, (y + 4) * s, s, s);
    cv.setAttribute('aria-label', 'QR code for Nexus Studio'); box.replaceChildren(cv);
  }
  async function phoneCam() {
    if (!navigator.mediaDevices || !window.MediaRecorder) return ctx.toast('This browser cannot record video.');
    let stream; try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 } }, audio: true }); } catch (e) { return ctx.toast('The camera is blocked. Allow it in the browser and try again.'); }
    ctx.closeModal && ctx.closeModal();
    const vid = h('video', { autoplay: true, muted: true, playsinline: true }); vid.srcObject = stream;
    const time = h('span', { class: 'rv-rtime' }, '0:00'), btn = h('button', { class: 'rv-recbtn', 'aria-label': 'Record' }), close = h('button', { onclick: () => end(false) }, 'Close');
    const ov = h('div', { id: 'rv-cam', class: 'rv-ui' }, vid, h('div', { class: 'rv-cambar' }, close, btn, time)); document.body.append(ov);
    let rec = null, parts = [], t0 = 0, iv = 0;
    const end = (keep) => { clearInterval(iv); if (rec && rec.state !== 'inactive') { rec._keep = keep; rec.stop(); } else { stream.getTracks().forEach(t => t.stop()); ov.remove(); } };
    btn.onclick = () => {
      if (rec) return end(true);
      const type = ['video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4'].find(t => MediaRecorder.isTypeSupported(t)) || '';
      rec = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 1500000 }); parts = [];
      rec.ondataavailable = e => e.data.size && parts.push(e.data);
      rec.onstop = async () => {
        stream.getTracks().forEach(t => t.stop()); ov.remove(); if (rec._keep === false) return;
        const secs = Math.max(.5, (performance.now() - t0) / 1000), blob = new Blob(parts, { type: (type || 'video/webm').split(';')[0] });
        if (ctx.goStudio) ctx.goStudio('video'); else if (ctx.openVideo) ctx.openVideo();
        const v = ctx.video; if (!v) return; const m = { id: v.uid(), name: 'Phone clip · ' + R.me().name, kind: 'video', dur: secs };
        v.attachBlob(m, blob); v.state.media.push(m); v.place(m); v.commit(); ctx.toast('Your clip is on the timeline.');
        if (R.live) { await share(m, true); R.send('phone', { name: m.name }); }
      };
      t0 = performance.now(); rec.start(1000); btn.classList.add('on'); btn.setAttribute('aria-label', 'Stop');
      iv = setInterval(() => { const s = (performance.now() - t0) / 1000; time.textContent = R.tc(s) + ' / 1:00'; if (s >= PHONE_MAX_S) end(true); }, 250);
    };
  }
  R.on('phone', d => ctx.toast((d.by || 'Someone') + ' sent a phone clip. It is on the timeline.'));

  R.media = { share, shareAll, open: openPanel, phoneCam, phoneInfo };
  // no bar button of its own: it opens from Team (in a session) and from Video's Tools tab
}
