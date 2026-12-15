// Nexus Studio — Post-Production (owner addition O5): one place to export anything made in any studio, preview it,
// choose where it goes (a task, the portfolio, a download, another studio), tag it and turn it in.
//
// Tasks come from a provider so the screen does not care where they live:
//   ctx.tasks.use({ id, name, list() → [{ id, title, meta, due, brief }], attach(taskId, artifact) → { ok, note } })
//   artifact = { title, format, tags: [], pathway, studio, checkpoint, note, name, blob, manifest }
// Today's provider is the Class Hub plus an export bundle (the file and a manifest JSON the student uploads in PFLX).
// When Nexus Studio is hosted next to PFLX, a PFLX provider replaces it with ctx.tasks.use(...) and nothing here changes.
import { h } from './ui.js';
import { askPrompt, askConfirm, studioName } from './commands.js';

const T = (s, n) => String(s ?? '').slice(0, n);
const SIZES = [['pflx', 'Best for PFLX', 1280, .88], ['small', 'Small file', 720, .7], ['full', 'Full quality', 0, .95], ['tall', 'Phone, tall', -1, .88]];
const DESTS = [
  { id: 'task', name: 'Turn in to a task', about: '', go: 'Turn in' },
  { id: 'portfolio', name: 'Add to my portfolio', about: 'It is added to your portfolio list in this project, and the file is saved with a tag sheet so you can upload it to your public portfolio.', go: 'Add to portfolio' },
  { id: 'download', name: 'Download', about: 'Saves the file to this device in the format you picked.', go: 'Download' },
  { id: 'publish', name: 'Publish as a website', about: '', go: 'Request to publish', only: 'design' },
  { id: 'studio', name: 'Send to another studio', about: 'Puts it in the asset tray so you can keep working on it in any other studio.', go: 'Send to asset tray' }];
const PATHWAYS = { video: 'CC', sound: 'SD', art: 'DA', design: 'DA', world: 'GD', storyboard: 'CC', script: 'CC', board: 'DA', prehome: 'CC' };
const safeName = s => (String(s || 'nexus').replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-') || 'nexus').slice(0, 60);

/* a tiny PDF writer: one JPEG picture per page */
async function pdfFrom(canvases) {
  const enc = new TextEncoder(), parts = [], offs = []; let len = 0; const push = x => { const u = typeof x === 'string' ? enc.encode(x) : x; parts.push(u); len += u.length; };
  const obj = (n, body) => { offs[n] = len; push(n + ' 0 obj\n'); body(); push('\nendobj\n'); };
  push('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n'); const n = canvases.length, kids = canvases.map((c, i) => (3 + i * 3) + ' 0 R').join(' ');
  obj(1, () => push('<< /Type /Catalog /Pages 2 0 R >>')); obj(2, () => push('<< /Type /Pages /Kids [' + kids + '] /Count ' + n + ' >>'));
  for (let i = 0; i < n; i++) { const c = canvases[i], w = c.width, hh = c.height, pw = 842, ph = Math.round(842 * hh / w), jpg = new Uint8Array(await (await new Promise(r => flat(c).toBlob(r, 'image/jpeg', .9))).arrayBuffer()), cs = 'q ' + pw + ' 0 0 ' + ph + ' 0 0 cm /Im0 Do Q';
    obj(3 + i * 3, () => push('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + pw + ' ' + ph + '] /Resources << /XObject << /Im0 ' + (4 + i * 3) + ' 0 R >> >> /Contents ' + (5 + i * 3) + ' 0 R >>'));
    obj(4 + i * 3, () => { push('<< /Type /XObject /Subtype /Image /Width ' + w + ' /Height ' + hh + ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + jpg.length + ' >>\nstream\n'); push(jpg); push('\nendstream'); });
    obj(5 + i * 3, () => push('<< /Length ' + cs.length + ' >>\nstream\n' + cs + '\nendstream')); }
  const xref = len, total = 3 + n * 3; push('xref\n0 ' + total + '\n0000000000 65535 f \n'); for (let i = 1; i < total; i++) push(String(offs[i]).padStart(10, '0') + ' 00000 n \n');
  push('trailer\n<< /Size ' + total + ' /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF'); return new Blob(parts, { type: 'application/pdf' });
}
function flat(c, bg = '#ffffff') { const d = document.createElement('canvas'); d.width = c.width; d.height = c.height; const x = d.getContext('2d'); x.fillStyle = bg; x.fillRect(0, 0, d.width, d.height); x.drawImage(c, 0, 0); return d; }
function sized(c, size) { const [, , max] = SIZES.find(s => s[0] === size) || SIZES[0]; const d = document.createElement('canvas'), x = d.getContext('2d');
  if (max === -1) { d.width = 1080; d.height = 1920; x.fillStyle = '#05060d'; x.fillRect(0, 0, 1080, 1920); const k = Math.min(1080 / c.width, 1920 / c.height); x.drawImage(c, (1080 - c.width * k) / 2, (1920 - c.height * k) / 2, c.width * k, c.height * k); return d; }
  const k = max ? Math.min(1, max / Math.max(c.width, c.height)) : 1; if (k === 1) return c; d.width = Math.max(1, Math.round(c.width * k)); d.height = Math.max(1, Math.round(c.height * k)); x.drawImage(c, 0, 0, d.width, d.height); return d; }
const toBlob = (c, type, q) => new Promise(r => c.toBlob(r, type, q));

export function initPostProd(ctx) {
  const { bus, $ } = ctx;
  const root = h('div', { id: 'post', class: 'studio post', hidden: true, role: 'region', 'aria-label': 'Post-Production' }); document.body.append(root);
  const top = h('div', { class: 'st-top' }), body = h('div', { class: 'post-body' }), status = h('div', { class: 'nx-status' }); root.append(top, body, status);
  let open = false, cid = null, fmt = null, size = 'pflx', dest = 'task', tid = null, tags = [], tasks = [], sent = '', busy = false, prevTok = 0;
  const store = () => { const P = ctx.plus ? ctx.plus.data : (ctx._postData ||= {}); const d = (P.post && typeof P.post === 'object') ? P.post : (P.post = {}); if (!Array.isArray(d.portfolio)) d.portfolio = []; if (!Array.isArray(d.turnedIn)) d.turnedIn = []; if (!d.tags || typeof d.tags !== 'object') d.tags = {}; return d; };
  const projName = () => T($('proj-name')?.value || 'My project', 60);

  /* ---------- tasks provider ---------- */
  const bundleProvider = { id: 'classhub', name: 'Class Hub and export bundle',
    async list() { try { const l = ctx.classHub && typeof ctx.classHub.tasks === 'function' ? await ctx.classHub.tasks() : []; return Array.isArray(l) ? l : []; } catch (e) { return []; } },
    async attach(taskId, a) { let note = ''; try { if (ctx.classHub && typeof ctx.classHub.attach === 'function' && !String(taskId).startsWith('local:')) { const r = await ctx.classHub.attach(taskId, a); if (r && r.note) note = r.note; } } catch (e) { note = ''; }
      const ok1 = await ctx.download(a.name, a.blob); if (!ok1) return { ok: false, note: 'The download was cancelled.' };
      await ctx.download(a.name.replace(/\.[^.]+$/, '') + '.pflx.json', new Blob([JSON.stringify(a.manifest, null, 2)], { type: 'application/json' }));
      return { ok: true, note: note || 'Saved the file and its tag sheet. Upload both to the task in PFLX.' }; } };
  let provider = bundleProvider;
  ctx.tasks = { get provider() { return provider; }, use(p) { if (p && typeof p.list === 'function' && typeof p.attach === 'function') { provider = p; if (open) refreshTasks(); } }, list: async () => { try { return (await provider.list() || []).map(t => ({ id: String(t.id), title: T(t.title, 120), meta: T(t.meta, 160), due: T(t.due, 40), brief: T(t.brief, 2000), studio: t.studio || '', rubric: t.rubric ? T(typeof t.rubric === 'string' ? t.rubric : JSON.stringify(t.rubric), 4000) : '' })); } catch (e) { return []; } }, attach: (id, a) => provider.attach(id, a), current: () => { const t = allTasks().find(x => x.id === tid) || null; return t ? { ...t } : null; } };
  async function refreshTasks() { tasks = await ctx.tasks.list(); if (!tasks.some(t => t.id === tid)) tid = tasks[0] ? tasks[0].id : null; if (open) draw(); }

  /* ---------- what can be exported ---------- */
  const lib = () => ctx.library.list();
  const canvasOf = id => { const it = ctx.library.find(id); if (!it) throw new Error('That item is no longer in the project.'); return ctx.library.toCanvas(it); };
  const pic = (name, getC, o = {}) => ({ PNG: async s => ({ blob: await toBlob(sized(await getC(), s), 'image/png'), name: name + '.png' }), JPG: async s => { const q = (SIZES.find(x => x[0] === s) || SIZES[0])[3]; return { blob: await toBlob(flat(sized(await getC(), s)), 'image/jpeg', q), name: name + '.jpg' }; },
    PDF: async s => ({ blob: await pdfFrom(o.all ? await o.all(s) : [sized(await getC(), s)]), name: name + '.pdf' }),
    'SVG (picture inside)': async s => { const c = sized(await getC(), s); return { blob: new Blob(['<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="' + c.width + '" height="' + c.height + '" viewBox="0 0 ' + c.width + ' ' + c.height + '"><image width="' + c.width + '" height="' + c.height + '" xlink:href="' + c.toDataURL('image/png') + '"/></svg>'], { type: 'image/svg+xml' }), name: name + '.svg' }; } });
  const worldShot = () => { ctx.renderer.render(ctx.scene, ctx.camera); const s = ctx.renderer.domElement, c = document.createElement('canvas'); c.width = s.width; c.height = s.height; c.getContext('2d').drawImage(s, 0, 0); return c; };
  const projectFile = async () => ({ blob: new Blob([JSON.stringify(await ctx.serializeProject())], { type: 'application/json' }), name: safeName(projName()) + '.nexus.json' });
  function creations() {
    const out = [], items = lib(), p = ctx.project, base = safeName(projName()), main = from => items.find(i => i.from === from && i.kind === 'image' && i.main) || items.find(i => i.from === from && i.kind === 'image');
    const v = p.video; if (v && ((v.clips && v.clips.length) || (v.tracks && v.tracks.length) || (v.media && v.media.length))) { const f = {}; const cover = main('video');
      f['Video file'] = async s => { if (ctx.video && typeof ctx.video.exportBlob === 'function') { const r = await ctx.video.exportBlob({ size: s, onProgress: k => setBusy('Exporting video ' + Math.round(k * 100) + '%') }); if (r && r.blob) return { blob: r.blob, name: base + '-video.' + (/mp4/.test(r.blob.type) ? 'mp4' : 'webm') }; } return { redirect: 'video', note: 'Video exports from the Video studio: press Export there. It records the timeline as it plays.' }; };
      if (cover) Object.assign(f, { 'Cover picture PNG': pic(base + '-cover', () => canvasOf(cover.id)).PNG }); out.push({ id: 'video', title: projName() + ' video', studio: 'video', kind: 'VIDEO', formats: f, thumb: cover }); }
    const songItem = items.find(i => i.from === 'sound' && i.kind === 'audio'), soundListed = items.some(i => i.from === 'sound') || !ctx.sound || !ctx.sound.summary;
    if (ctx.songAudio && (songItem || (p.song && soundListed && !items.some(i => i.from === 'sound')))) out.push({ id: 'song', title: projName() + ' song', studio: 'sound', kind: 'SOUND', audio: true, formats: { WAV: async () => { const a = await ctx.songAudio(); if (!a) throw new Error('The song is empty. Add some notes in Sound first.'); return { blob: a.blob, name: base + '-song.wav' }; } } });
    const art = items.filter(i => i.from === 'art' && i.kind === 'image' && /^art:frame:/.test(i.id)); if (art.length) { const cur = art.find(i => i.main) || art[0]; out.push({ id: 'art', title: projName() + ' artwork', studio: 'art', kind: 'PICTURE', thumb: cur, formats: pic(base + '-art', () => canvasOf(cur.id), art.length > 1 ? { all: async s => { const cs = []; for (const i of art) cs.push(sized(await canvasOf(i.id), s)); return cs; } } : {}) }); }
    const des = items.filter(i => i.from === 'design' && i.kind === 'image'); if (des.length) { const cur = des.find(i => i.main) || des[0]; const f = pic(base + '-design', () => canvasOf(cur.id), { all: async s => { const cs = []; for (const i of des) cs.push(sized(await canvasOf(i.id), s)); return cs; } }); out.push({ id: 'design', title: projName() + ' design', studio: 'design', kind: 'DESIGN', thumb: cur, formats: { PDF: f.PDF, PNG: f.PNG, JPG: f.JPG, ...(ctx.design && ctx.design.exportSite ? { 'Website (HTML)': async () => { const site = await ctx.design.exportSite(); const first = site.files.find(x => x.name === 'index.html') || site.files[0]; return { name: first.name, blob: first.blob, extra: site.files.filter(x => x !== first), hash: site.hash }; } } : {}) }, pages: des.length }); }
    const sb = items.filter(i => i.from === 'storyboard' && i.kind === 'image'); if (sb.length) { const sheet = async () => { const cs = []; for (const i of sb.slice(0, 24)) cs.push(await canvasOf(i.id)); const cols = Math.min(3, cs.length), w = 480, hh = 270, c = document.createElement('canvas'); c.width = cols * (w + 16) + 16; c.height = Math.ceil(cs.length / cols) * (hh + 16) + 16; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); cs.forEach((k, i) => x.drawImage(k, 16 + (i % cols) * (w + 16), 16 + Math.floor(i / cols) * (hh + 16), w, hh)); return c; };
      const f = pic(base + '-storyboard', sheet, { all: async s => { const cs = []; for (const i of sb) cs.push(sized(await canvasOf(i.id), s)); return cs; } }); out.push({ id: 'storyboard', title: projName() + ' storyboard', studio: 'storyboard', kind: 'STORYBOARD', thumb: sb[0], formats: { PDF: f.PDF, 'PNG sheet': f.PNG } }); }
    const sc = p.script && p.script.lines && p.script.lines.length ? p.script.lines : null; if (sc) { const text = () => ctx.script && ctx.script.text ? ctx.script.text() : sc.map(l => l.text).join('\n'); out.push({ id: 'script', title: projName() + ' script', studio: 'script', kind: 'SCRIPT', text, formats: { 'Text file': async () => ({ blob: new Blob([text()], { type: 'text/plain' }), name: base + '-script.txt' }), 'Web page HTML': async () => { const pre = document.createElement('pre'); pre.textContent = text(); return { blob: new Blob(['<!doctype html><meta charset="utf-8"><title>Script</title><body style="font:16px/1.5 Courier New,monospace;max-width:640px;margin:40px auto">' + pre.outerHTML], { type: 'text/html' }), name: base + '-script.html' }; } } }); }
    const bd = main('board'); if (bd) out.push({ id: 'board', title: projName() + ' whiteboard', studio: 'board', kind: 'BOARD', thumb: bd, formats: (f => ({ PNG: f.PNG, JPG: f.JPG, PDF: f.PDF }))(pic(base + '-board', () => canvasOf(bd.id))) });
    if (ctx.things().length) { const two = !!ctx.settings.mode2d, f = pic(base + '-cover', async () => worldShot());
      if (two) out.push({ id: 'game', title: projName() + (two ? ' 2D game' : ' game'), studio: 'world', kind: 'GAME', world: true, formats: { 'Game file for the Arcade': projectFile, 'Cover picture PNG': f.PNG } });
      else out.push({ id: 'model', title: projName() + ' 3D world', studio: 'world', kind: '3D MODEL', world: true, formats: { GLB: async () => { if (ctx.exportGLBBlob) return { blob: await ctx.exportGLBBlob(), name: base + '.glb' }; return { click: 'btn-export' }; }, 'STL for printing': async () => ({ call: () => ctx.exportSTL && ctx.exportSTL() }), 'Game file for the Arcade': projectFile, 'Cover picture PNG': f.PNG } }); }
    out.push({ id: 'project', title: projName() + ' (whole project)', studio: '', kind: 'PROJECT', formats: { 'Project file': projectFile } });
    return out;
  }

  /* ---------- publish to the web, only with a teacher's approval (O11 J) ----------
     request -> the class teacher approves or sends back -> only then may a publisher make a public link. Any edit after approval returns the site to draft.
     The approval record (requester, approver, time, version hash, slug) lives in the Class Hub; this file never makes anything public by itself. */
  let pub = { state: 'draft', rec: null, hash: '', note: '' };
  if (!ctx.publisher) ctx.publisher = { connected: false, name: '', publish: async () => ({ ok: false, note: 'Publishing host not connected.' }), unpublish: async () => ({ ok: true }) };
  const PUB_LABEL = { draft: 'Draft: only you can see it', waiting: 'Waiting for your teacher', approved: 'Approved by your teacher', returned: 'Sent back with a note' };
  async function refreshPub() { const P = ctx.classHub && ctx.classHub.publish; let next = { state: 'draft', rec: null, hash: '', note: '' };
    try { if (ctx.design && ctx.design.siteVersion && ctx.project.design) next.hash = await ctx.design.siteVersion(); } catch (e) { /* nothing to publish yet */ }
    try { if (P && P.mine) { const mine = ((await P.mine()) || []).filter(r => r && r.kind === 'site').sort((a, b) => (b.at || 0) - (a.at || 0)); let r = mine[0] || null;
        if (r && r.state === 'approved' && next.hash && r.hash !== next.hash) { if (P.edited) await P.edited(r.id, next.hash); if (ctx.publisher.connected) { try { await ctx.publisher.unpublish(r); } catch (e) { /* host unreachable: the record is already back to draft */ } } r = null; next.note = 'You changed the site after it was approved, so it is a draft again. Ask to publish the new version.'; }
        if (r) { next.rec = r; next.state = r.state === 'pending' ? 'waiting' : r.state === 'approved' ? 'approved' : r.state === 'sentback' ? 'returned' : 'draft'; } } } catch (e) { /* no class: stay a draft */ }
    const was = pub.state + pub.hash + (pub.rec && pub.rec.id); pub = next; if (open && was !== pub.state + pub.hash + (pub.rec && pub.rec.id)) draw(); }
  async function requestPublish(c) { const P = ctx.classHub && ctx.classHub.publish;
    if (!ctx.design || !ctx.design.siteVersion) { sent = 'Only a Design made of pages can be published as a site.'; return; }
    if (!P || !P.request) { sent = 'Publishing needs your class. Join it in the Class Hub first: a teacher has to approve before anything is public.'; return; }
    const hash = await ctx.design.siteVersion(); const rec = await P.request({ title: ((store().meta || {})[c.id] || {}).title || c.title, hash, kind: 'site' });
    if (!rec) { sent = 'Join your class in the Class Hub first. Nothing goes public until your teacher approves it.'; return; }
    sent = 'Request sent. Your teacher will approve it or send it back with a note. It stays private until then.'; await refreshPub(); }
  async function goLive() { const r = pub.rec, P = ctx.classHub && ctx.classHub.publish; if (!r || pub.state !== 'approved' || !P || !(P.isApproved ? P.isApproved(r, pub.hash) : (r.approver && r.decidedAt && r.hash === pub.hash))) { sent = 'This version has no approval record, so it cannot be made public.'; draw(); return; }
    if (!ctx.publisher.connected) { sent = 'Approved. Publishing host not connected: on this site the public link cannot be made. Download the Website (HTML) files, or use the hosted Nexus Studio.'; draw(); return; }
    setBusy('Publishing…'); try { const site = await ctx.design.exportSite(); if (site.hash !== r.hash) { sent = 'The site changed since it was approved. Ask again.'; return; } const res = await ctx.publisher.publish({ slug: r.slug, files: site.files, record: r }); sent = res && res.ok ? 'Published: ' + T(res.url, 200) : (res && res.note) || 'Publishing did not go through.'; } catch (e) { sent = 'Publishing did not go through.'; } finally { setBusy(null); draw(); } }
  async function unpublish() { const r = pub.rec, P = ctx.classHub && ctx.classHub.publish; if (!r || !P) return; if (!(await askConfirm(ctx, 'Take this site down? The public link stops working and it becomes a draft again.', { title: 'Unpublish', ok: 'Unpublish', danger: true }))) return; try { if (ctx.publisher.connected) await ctx.publisher.unpublish(r); await P.unpublish(r.id); sent = 'Unpublished. It is a private draft again.'; } catch (e) { sent = 'That did not go through. Try again.'; } await refreshPub(); draw(); }
  const pubBlock = c => h('div', { class: 'post-pub' }, h('span', { class: 'nx-chip', 'data-pub': pub.state }, PUB_LABEL[pub.state]),
    pub.note ? h('p', { class: 'hint' }, pub.note) : null, pub.state === 'returned' && pub.rec && pub.rec.comment ? h('p', { class: 'post-about' }, 'Teacher’s note: ', h('span', { textContent: T(pub.rec.comment, 400) })) : null,
    h('p', { class: 'post-about' }, pub.state === 'approved' ? (ctx.publisher.connected ? 'Your teacher approved this version. You can make the public link now.' : 'Your teacher approved this version. Publishing host not connected, so no public link can be made from here.') : pub.state === 'waiting' ? 'Your request is with your teacher. If you change the site, you will need to ask again.' : 'Ask your teacher to publish this site. They see the request in the Class Hub and approve it or send it back with a note. Nothing is public until they approve, and the link never contains your name.'),
    pub.state === 'approved' ? h('div', { class: 'btns' }, h('button', { onclick: goLive }, 'Make the public link'), h('button', { onclick: unpublish }, 'Unpublish')) : null);
  bus.on('publish-state', () => { if (open) refreshPub(); });

  /* ---------- actions ---------- */
  const setBusy = t => { busy = !!t; try { ctx.hud && ctx.hud.busy && ctx.hud.busy(t || null); } catch (e) { /* no shell */ } const b = root.querySelector('.post-go'); if (b) { b.disabled = busy; if (t) b.textContent = t; } };
  async function make(c) { const f = c.formats[fmt]; if (!f) throw new Error('Pick a format first.'); return await f(size); }
  async function go() {
    const list = creations(), c = list.find(x => x.id === cid); if (!c || busy) return; sent = ''; setBusy('Preparing…');
    try {
      if (dest === 'publish') { if (c.id !== 'design') { sent = 'Pick your Design first.'; return; } await requestPublish(c); return; }
      const r = await make(c);
      if (r.redirect) { ctx.toast(r.note, { ms: 7000 }); ctx.goStudio(r.redirect); return; } if (r.click) { $(r.click)?.click(); sent = 'Export started.'; return; } if (r.call) { await r.call(); sent = 'Export started.'; return; }
      const kb = Math.max(1, Math.round(r.blob.size / 1024)), task = tasks.find(t => t.id === tid), d = store();
      const manifest = { app: 'nexus-studio', v: 1, title: ((store().meta || {})[c.id] || {}).title || c.title, description: ((store().meta || {})[c.id] || {}).description || '', format: fmt, file: { name: r.name, type: r.blob.type, bytes: r.blob.size }, studio: c.studio || 'project', pathway: PATHWAYS[c.studio] || '', tags: tags.slice(), project: projName(), at: new Date().toISOString(), dest, task: dest === 'task' && task ? { id: task.id, title: task.title, meta: task.meta } : null };
      if (dest === 'download') { if (await ctx.download(r.name, r.blob)) { for (const x of r.extra || []) await ctx.download(x.name, x.blob); sent = 'Done. "' + c.title + '" (' + fmt + ', ' + kb + ' KB) was saved to this device.' + (r.extra && r.extra.length ? ' Keep the ' + (r.extra.length + 1) + ' files together in one folder.' : ''); } }
      else if (dest === 'studio') { if (/^image\/|^audio\/|^video\//.test(r.blob.type)) { await ctx.library.add({ kind: r.blob.type.split('/')[0], name: c.title, blob: r.blob }); ctx.library.toggleTray(true); sent = 'Done. "' + c.title + '" is in the asset tray for every studio.'; } else sent = 'Only pictures, sound and video can go in the asset tray. Pick PNG, JPG or WAV.'; }
      else if (dest === 'portfolio') { if (await ctx.download(r.name, r.blob)) { await ctx.download(r.name.replace(/\.[^.]+$/, '') + '.pflx.json', new Blob([JSON.stringify(manifest, null, 2)], { type: 'application/json' })); d.portfolio.unshift({ title: c.title, format: fmt, tags: tags.slice(), at: manifest.at, file: r.name }); d.portfolio = d.portfolio.slice(0, 40); bus.emit('changed'); sent = 'Added to your portfolio list. The file and its tag sheet were saved: upload both to your PFLX portfolio.'; } }
      else { if (!task) { sent = 'Pick a task first, or choose Download.'; return; }
        const res = await ctx.tasks.attach(task.id, { title: c.title, format: fmt, tags: tags.slice(), pathway: manifest.pathway, studio: manifest.studio, checkpoint: task.meta, note: '', name: r.name, blob: r.blob, manifest });
        if (res && res.ok !== false) { d.turnedIn.unshift({ task: task.id, taskTitle: task.title, title: c.title, format: fmt, tags: tags.slice(), at: manifest.at }); d.turnedIn = d.turnedIn.slice(0, 40); bus.emit('changed'); sent = '"' + c.title + '" (' + fmt + ') is attached to the task "' + task.title + '". ' + ((res && res.note) || ''); } else sent = (res && res.note) || 'That did not go through. Try again.'; }
    } catch (e) { sent = 'Could not export: ' + (e && e.message || e); } finally { setBusy(null); if (open) draw(); }
  }
  async function addTag() { const t = await askPrompt(ctx, 'Add a tag', { label: 'One or two words, such as “draft 2” or “brand”.', maxLength: 24 }); const v = T(t, 24).trim().toLowerCase(); if (v && !tags.includes(v) && tags.length < 8) { tags.push(v); store().tags[cid] = tags.slice(); bus.emit('changed'); draw(); } }
  async function addLocalTask() { const t = await askPrompt(ctx, 'Add a task', { label: 'The task name as it is written in PFLX.', maxLength: 100 }); const v = T(t, 100).trim(); if (!v) return; const d = store(); d.myTasks = (Array.isArray(d.myTasks) ? d.myTasks : []).concat({ id: 'local:' + ctx.uid(), title: v, meta: 'Added by me' }).slice(-12); bus.emit('changed'); tid = d.myTasks[d.myTasks.length - 1].id; draw(); }
  const allTasks = () => tasks.concat((Array.isArray(store().myTasks) ? store().myTasks : []).map(t => ({ id: String(t.id), title: T(t.title, 120), meta: T(t.meta, 160) })));

  /* ---------- drawing ---------- */
  function preview(c) {
    const box = h('div', { class: 'post-preview nx-stage', 'data-hud': '' }), tok = ++prevTok; const cap = h('div', { class: 'post-cap' }, h('div', { class: 'pre-kicker' }, c.kind), h('div', null, c.title), h('small', null, 'Exports as ' + (fmt || '…') + (c.pages ? ' · ' + c.pages + ' pages' : '')));
    const holder = h('div', { class: 'post-pic' }, 'Preparing a preview…'); box.append(holder, cap);
    (async () => { try {
      if (c.text) { const pre = h('pre', { class: 'post-text' }); pre.textContent = T(c.text(), 1800); holder.replaceChildren(pre); }
      else if (c.audio) { const a = await ctx.songAudio(); if (tok !== prevTok) return; if (!a) { holder.textContent = 'The song is empty.'; return; } const au = h('audio', { controls: true, src: URL.createObjectURL(a.blob) }); holder.replaceChildren(au, h('small', null, a.seconds.toFixed(1) + ' seconds')); }
      else { const cv = c.world ? worldShot() : c.thumb ? await ctx.library.toCanvas(c.thumb) : null; if (tok !== prevTok) return; if (!cv) { holder.textContent = c.kind === 'PROJECT' ? 'Everything in this project in one file. Open it again with File, Import.' : 'No preview for this one.'; return; } const s = sized(cv, size === 'tall' ? 'tall' : 'small'); s.className = 'post-canvas'; holder.replaceChildren(s === cv ? flatCopy(cv) : s); }
    } catch (e) { if (tok === prevTok) holder.textContent = 'No preview: ' + (e.message || e); } })();
    return box;
  }
  const flatCopy = c => { const d = document.createElement('canvas'); d.width = c.width; d.height = c.height; d.getContext('2d').drawImage(c, 0, 0); d.className = 'post-canvas'; return d; };
  function draw() {
    if (!open) return; let nav = null; try { nav = ctx.pageTabs('world'); } catch (e) { nav = null; }
    if (nav && nav.querySelectorAll) { nav.querySelectorAll('button.on').forEach(b => { b.classList.remove('on'); b.removeAttribute('aria-current'); }); const me = nav.querySelector('[data-page="post"],.pg-post'); if (me) { me.classList.add('on'); me.setAttribute('aria-current', 'page'); } } top.replaceChildren(nav);
    const list = creations(); let c = list.find(x => x.id === cid); if (!c) { c = list[0]; cid = c.id; tags = (store().tags[cid] || []).slice(0, 8); } const fmts = Object.keys(c.formats); if (!fmts.includes(fmt)) fmt = fmts[0];
    if (dest === 'publish' && c.id !== 'design') dest = 'task';
    const isPic = /PNG|JPG|PDF|SVG|sheet|picture|Video file/.test(fmt), ts = allTasks(), dcur = DESTS.find(d => d.id === dest) || DESTS[0];
    if (dest === 'task' && !ts.some(t => t.id === tid)) tid = ts[0] ? ts[0].id : null;
    body.replaceChildren(
      h('div', { class: 'post-list nx-side', role: 'list', 'aria-label': 'Your creations' }, h('div', { class: 'pre-kicker' }, 'POST-PRODUCTION'), h('h1', null, 'Your creations'),
        list.map(x => h('button', { class: 'post-item' + (x.id === cid ? ' on' : ''), role: 'listitem', 'aria-pressed': String(x.id === cid), onclick: () => { cid = x.id; fmt = null; sent = ''; tags = (store().tags[cid] || []).slice(0, 8); draw(); } }, h('span', null, x.title), h('small', null, x.studio ? studioName(x.studio) : 'Project'))),
        list.length < 3 ? h('p', { class: 'hint' }, 'Things you make in any studio show up here, ready to export.') : null,
        h('label', { class: 'post-import' }, h('input', { type: 'file', multiple: true, hidden: true, onchange: async e => { for (const f of e.target.files) { const k = f.type.split('/')[0]; if (['image', 'audio', 'video'].includes(k)) await ctx.library.add({ kind: k, name: f.name.replace(/\.[^.]+$/, ''), blob: f }); else ctx.importFiles([f]); } e.target.value = ''; ctx.toast('Brought in. Pictures, sound and video are in the asset tray.'); } }), h('span', { class: 'post-import-b' }, 'Bring a file into this project'))),
      h('div', { class: 'post-main' }, h('div', { class: 'post-head' }, h('h2', null, c.title), h('span', { class: 'hint' }, 'Preview before you turn in')), preview(c),
        h('div', { class: 'pre-kicker' }, 'EXPORT AS'), h('div', { class: 'post-row', role: 'group', 'aria-label': 'Format' }, fmts.map(f => h('button', { class: 'chip' + (f === fmt ? ' on' : ''), 'aria-pressed': String(f === fmt), onclick: () => { fmt = f; sent = ''; draw(); } }, f))),
        isPic ? [h('div', { class: 'pre-kicker' }, 'SIZE'), h('div', { class: 'post-row', role: 'group', 'aria-label': 'Size' }, SIZES.map(([id, name]) => h('button', { class: 'chip' + (id === size ? ' on' : ''), 'aria-pressed': String(id === size), onclick: () => { size = id; sent = ''; draw(); } }, name)))] : null,
        h('div', { class: 'post-ai' }, h('button', { class: 'ai', 'data-ai': 'critique' }, 'Check my work first'), h('span', { class: 'nx-slot', 'data-slot': 'ai' })),
        sent ? h('div', { class: 'post-sent', role: 'status' }, sent) : null),
      h('aside', { class: 'post-side nx-panel nx-inspector' }, h('div', { class: 'pre-kicker nx-head' }, 'WHERE IT GOES'),
        h('div', { class: 'post-dests', role: 'group', 'aria-label': 'Where it goes' }, DESTS.filter(d => !d.only || (d.only === c.id && ctx.design && ctx.design.exportSite)).map(d => h('button', { class: 'post-dest' + (d.id === dest ? ' on' : ''), 'aria-pressed': String(d.id === dest), onclick: () => { dest = d.id; sent = ''; if (d.id === 'publish') refreshPub(); draw(); } }, d.name))),
        dest === 'task' ? h('div', { class: 'post-tasks' }, h('div', { class: 'pre-kicker nx-head' }, 'ATTACH TO A TASK'),
          ts.length ? ts.map(t => h('button', { class: 'post-task' + (t.id === tid ? ' on' : ''), 'aria-pressed': String(t.id === tid), onclick: () => { tid = t.id; sent = ''; draw(); } }, h('i', { 'aria-hidden': 'true' }), h('span', null, h('b', null, t.title), h('small', null, [t.meta, t.due ? 'due ' + t.due : ''].filter(Boolean).join(' · ')))))
            : h('p', { class: 'hint' }, 'No tasks yet. Join your class in the Class Hub to see its tasks, or add the task name yourself.'),
          h('div', { class: 'btns' }, h('button', { onclick: addLocalTask }, 'Add a task'), ctx.classHub ? h('button', { onclick: () => ctx.classHub.open() }, 'Open Class Hub') : null))
          : dest === 'publish' ? pubBlock(c) : h('p', { class: 'post-about' }, dcur.about),
        dest === 'task' || dest === 'portfolio' ? [h('div', { class: 'pre-kicker nx-head' }, 'TAGS'), h('div', { class: 'post-tags' }, [PATHWAYS[c.studio], c.studio ? studioName(c.studio) : null].filter(Boolean).map(t => h('span', { class: 'chip fixed' }, t)), tags.map(t => h('button', { class: 'chip', title: 'Remove this tag', 'aria-label': 'Remove tag ' + t, onclick: () => { tags = tags.filter(x => x !== t); store().tags[cid] = tags.slice(); draw(); } }, t)), h('button', { class: 'chip add', onclick: addTag }, 'Add tag'))] : null,
        h('button', { class: 'primary post-go', onclick: go, disabled: busy || (dest === 'publish' && (pub.state === 'waiting' || pub.state === 'approved')) }, dest === 'publish' && pub.state === 'waiting' ? 'Waiting for approval' : dest === 'task' ? (provider.goLabel || 'Turn in') : dcur.go),
        ctx.bundles ? h('button', { class: 'post-bundles', style: 'min-height:44px;margin-top:8px', onclick: () => ctx.bundles.open() }, 'Export bundles: several formats at once') : null,
        dest === 'task' && provider === bundleProvider ? h('p', { class: 'hint' }, 'Saves the file and a small tag sheet (.pflx.json). Upload both to the task in PFLX. Class Hub tasks are also marked there.') : null));
    if (ctx.hud && typeof ctx.hud.status === 'function') ctx.hud.status('post', [{ k: 'STUDIO', v: 'Post-Production' }], 'base'); ctx.status('post', [{ k: 'ITEM', v: c.kind }, { k: 'FORMAT', v: fmt }, { k: 'GOES TO', v: dcur.name }, { k: 'TASKS', v: ts.length }]);
  }
  function show(pick) { if (pick) { cid = pick; fmt = null; } if (!open) { open = true; root.hidden = false; sent = ''; refreshTasks(); } draw(); }
  function hide() { if (!open) return; open = false; root.hidden = true; prevTok++; }
  bus.on('project-loaded', () => { cid = null; if (open) draw(); });
  // for the AI helpers: which creation is picked, and a way to set its title, description and tags (one saved change)
  bus.on('studio', id => { if (id === 'post') setTimeout(() => { if (ctx.hud && typeof ctx.hud.status === 'function') ctx.hud.status('post', [{ k: 'STUDIO', v: 'Post-Production' }], 'base'); }, 0); });
  ctx.post = { current: () => { const c = creations().find(x => x.id === cid) || creations()[0]; if (!c) return null; const m = (store().meta || {})[c.id] || {}; return { id: c.id, name: m.title || c.title, kind: c.kind, studio: c.studio || '', description: m.description || '', tags: (store().tags[c.id] || []).slice() }; },
    setMeta: (meta, id) => { const c = creations().find(x => x.id === (id || cid)) || creations()[0]; if (!c || !meta) return { ok: false }; const d = store(); if (!d.meta || typeof d.meta !== 'object') d.meta = {}; const m = d.meta[c.id] || {};
      if (meta.title != null) m.title = T(meta.title, 120); if (meta.description != null) m.description = T(meta.description, 600); d.meta[c.id] = m;
      if (Array.isArray(meta.tags)) { const tg = [...new Set(meta.tags.map(t => T(t, 24).trim().toLowerCase()).filter(Boolean))].slice(0, 8); d.tags[c.id] = tg; if (c.id === cid) tags = tg.slice(); }
      bus.emit('changed'); if (open) draw(); return { ok: true, id: c.id }; } };
  ctx.postProd = { open: show, close: hide, get isOpen() { return open; }, creations, export: async (id, format, sz = 'pflx') => { const c = creations().find(x => x.id === id); if (!c || !c.formats[format]) return null; return await c.formats[format](sz); } };
  ctx.addCommand({ id: 'go:post', label: 'Go to Post-Production: export and turn in', run: () => ctx.goStudio('post') });
  if (!document.getElementById('nx-postprod-style')) document.head.append(h('style', { id: 'nx-postprod-style', textContent: CSS }));
}

const CSS = `
:where(#post){display:flex;flex-direction:column}:where(#post[hidden]){display:none}
:where(.post-body){flex:1 1 auto;min-height:0;overflow:auto;display:grid;grid-template-columns:260px minmax(0,1fr) 340px;gap:20px;padding:24px 28px;box-sizing:border-box}
:where(.post-list h1){font-size:22px;margin:0 0 12px}:where(.post-list){display:flex;flex-direction:column;gap:6px}
:where(.post-item){display:flex;flex-direction:column;align-items:flex-start;gap:2px;text-align:left;padding:10px 12px;border-radius:8px;border:1px solid transparent;border-left:3px solid transparent;background:var(--s1,#101322);color:inherit;font:inherit;font-size:13px;cursor:pointer;min-height:44px}
:where(.post-item.on){border-left-color:var(--ac,#00d4ff);background:var(--s3,#1c2238)}:where(.post-item small,.post-task small){color:var(--mute,#7f88a8);font-size:11px}
:where(.post-import-b){display:inline-block;margin-top:10px;font-size:12px;padding:7px 10px;border:1px dashed var(--line2,#33406a);border-radius:8px;cursor:pointer;color:var(--dim,#a3add0)}
:where(.post-head){display:flex;align-items:baseline;gap:12px;flex-wrap:wrap}:where(.post-head h2){font-size:20px;margin:0}
:where(.post-preview){position:relative;margin:12px 0 4px;border-radius:10px;border:1px solid var(--line2,#33406a);background:var(--void,#05060d);min-height:300px;display:flex;flex-direction:column}
:where(.post-pic){flex:1;display:grid;place-items:center;padding:14px;color:var(--dim,#a3add0);font-size:13px;gap:8px;min-height:240px}
:where(.post-canvas){max-width:100%;max-height:42vh;border-radius:4px;background:repeating-conic-gradient(#232a45 0 25%,#1a2036 0 50%) 0 0/16px 16px}
:where(.post-text){max-height:42vh;overflow:auto;white-space:pre-wrap;text-align:left;font:13px/1.5 ui-monospace,monospace;margin:0;width:100%}
:where(.post-cap){padding:10px 14px;border-top:1px solid var(--line,#222a45);display:flex;gap:12px;align-items:baseline;flex-wrap:wrap;font-size:13px}:where(.post-cap .pre-kicker){margin:0}:where(.post-cap small){color:var(--mute,#7f88a8)}
:where(.post-row,.post-tags){display:flex;gap:8px;flex-wrap:wrap}
:where(.post-row .chip,.post-tags .chip){font:inherit;font-size:13px;padding:7px 14px;border-radius:99px;border:1px solid var(--line2,#33406a);background:none;color:inherit;cursor:pointer;min-height:34px}
:where(.post-row .chip.on){background:var(--ac,#00d4ff);border-color:var(--ac,#00d4ff);color:var(--ac-ink,#04121c);font-weight:600}
:where(.post-tags .chip){font-size:12px;padding:4px 10px;min-height:0}:where(.post-tags .chip.fixed){cursor:default;color:var(--dim,#a3add0)}:where(.post-tags .chip.add){border-style:dashed}
:where(.post-ai){margin-top:14px;display:flex;gap:8px}
:where(.post-sent){margin-top:14px;padding:12px 14px;border-radius:8px;border:1px solid var(--go,#3ecf8e);background:rgba(62,207,142,.1);font-size:13px;line-height:1.45}
:where(.post-side){align-self:start;padding:18px;border-radius:10px;border:1px solid var(--line2,#33406a);background:var(--s1,#101322);display:flex;flex-direction:column;gap:6px}
:where(.post-dests,.post-tasks){display:flex;flex-direction:column;gap:6px}
:where(.post-dest,.post-task){display:flex;gap:10px;align-items:center;text-align:left;padding:10px 12px;border-radius:8px;border:1px solid var(--line,#222a45);background:none;color:inherit;font:inherit;font-size:13px;cursor:pointer;min-height:44px}
:where(.post-dest.on,.post-task.on){border-color:var(--ac,#00d4ff);background:var(--s3,#1c2238)}
:where(.post-task i){width:10px;height:10px;border-radius:50%;border:1.5px solid var(--line2,#33406a);flex:none}:where(.post-task.on i){background:var(--ac,#00d4ff);border-color:var(--ac,#00d4ff)}:where(.post-task span){display:flex;flex-direction:column}
:where(.post-about){color:var(--dim,#a3add0);font-size:13px;line-height:1.5}:where(.post-go){min-height:46px;margin-top:12px;font-weight:600}
@media (max-width:1100px){:where(.post-body){grid-template-columns:minmax(0,1fr);padding:16px}:where(.post-list){flex-direction:row;flex-wrap:wrap;align-items:center}:where(.post-list h1,.post-list .pre-kicker){flex-basis:100%;margin:0}}
`;
