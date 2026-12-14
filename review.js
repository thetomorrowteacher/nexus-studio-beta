// Nexus Studio — the review pack: what Frame.io, Premiere Team Projects, DaVinci Resolve, CapCut and Canva do for people
// working on the same project, built in Nexus's own design and connected across every studio.
//   comments.js   1. pinned comments and drawings in every studio (times and ranges in Video), replies, @mentions, live cursors,
//                    Class Hub feedback pinned to the work
//   versions.js   2. named versions with status (Draft, Needs review, Changes asked, Approved), compare, automatic history
//   roles.js      3. Editor / Commenter / Viewer access, crew roles (Edit, Colour, Sound, Titles) and clip locks in Video
//   media.js      4. shared media: video and sound files (or small preview copies) travel with the session; phone as a camera
//   quick.js      5. CapCut-style quick tools in Video: captions, silence and beat cuts, reframe, speed ramps, freeze, PiP,
//                    background removal, voice clean-up, screen recording, highlights, safe zones
//   templates.js  6. templates with drop-in slots, the brand kit, approval before export and publish presets
// This file is the loader (index.html adds it after plus.js) and the shared core every module uses: the data, who is who,
// which studio is open, and one room topic ('rv') for everything momentary.
// Data: ctx.project.review = { comments: [], versions: [], roles: {}, brand: {}, rules: {} }, saved in the project file and
// shared live like the studios (share.js cuts the comment and version lists into one entry per item).
import { h } from './ui.js';
import { initComments } from './comments.js';
import { initVersions } from './versions.js';
import { initRoles } from './roles.js';
import { initMedia } from './media.js';
import { initQuick } from './quick.js';
import { initTemplates } from './templates.js';

const ctx = window.nexus;
const { bus } = ctx;
document.head.append(h('link', { rel: 'stylesheet', href: 'review.css' }));

const blank = () => ({ comments: [], versions: [], roles: {}, brand: {}, rules: {} });
const norm = r => { const d = r && typeof r === 'object' ? r : {}; const b = blank(); for (const k of Object.keys(b)) if (d[k] == null || typeof d[k] !== typeof b[k] || Array.isArray(d[k]) !== Array.isArray(b[k])) d[k] = b[k]; return d; };
ctx.project.review = norm(ctx.project.review);

/* ---------- saving: the project file and the autosave carry `review` ---------- */
const serP = ctx.serializeProject, loadP = ctx.loadProject, newP = ctx.newProject;
ctx.serializeProject = async (o) => { const p = await serP(o); p.review = JSON.parse(JSON.stringify(ctx.project.review || blank())); return p; };
ctx.loadProject = async (p, o) => { ctx.project.review = norm(p && p.review ? JSON.parse(JSON.stringify(p.review)) : null); const r = await loadP(p, o); bus.emit('review-changed'); return r; };
if (newP) ctx.newProject = (...a) => { ctx.project.review = blank(); const r = newP(...a); bus.emit('review-changed'); return r; };
(function restore() {
  if (ctx.booting) return setTimeout(restore, 100);
  let p = null; try { p = JSON.parse((ctx.autosaveText && ctx.autosaveText()) || localStorage.getItem('nexus.autosave.v1') || 'null'); } catch (e) { p = null; }
  const R = ctx.project.review; if (p && p.review && !R.comments.length && !R.versions.length) { ctx.project.review = norm(p.review); bus.emit('review-changed'); }
})();
// shared live: share.js flattens ctx.project.review like a studio part
if (ctx.collab && ctx.collab.sharePart) ctx.collab.sharePart('review');
bus.on('shared-part', p => { if (p === 'review') { ctx.project.review = norm(ctx.project.review); bus.emit('review-changed'); } });
bus.on('project-loaded', () => { ctx.project.review = norm(ctx.project.review); bus.emit('review-changed'); });

/* ---------- the core every module uses ---------- */
const STUDIO_NAMES = { world: '3D & Games', board: 'Whiteboard', storyboard: 'Storyboard', story: 'Story & World', chars: 'Character Design', script: 'Script', design: 'Design', art: 'Art', sound: 'Sound', video: 'Video', arcade: 'Arcade' };
const rid = Math.random().toString(36).slice(2, 9);         // this tab, for messages on the room
const listeners = new Map();
const R = ctx.review = {
  rid, STUDIO_NAMES,
  get data() { return (ctx.project.review = norm(ctx.project.review)); },
  uid: (p = '') => p + Date.now().toString(36).slice(-5) + Math.random().toString(36).slice(2, 6),
  save(light) { bus.emit('changed'); if (!light) bus.emit('review-changed'); },
  me() { const m = (ctx.collab && ctx.collab.me) || {}; const cls = ctx.classHub && ctx.classHub.current; return { name: (m.nick || '').trim() || (cls && cls.role === 'teacher' && cls.doc && cls.doc.teacherName) || m.fallback || 'Me', color: m.color || '#00d4ff' }; },
  get live() { return !!(ctx.collab && ctx.collab.live); },
  peers() { return ctx.collab ? ctx.collab.peers.filter(p => !p.me) : []; },
  studio() { const s = ctx.plus && ctx.plus.currentStudio ? ctx.plus.currentStudio() : (document.body.dataset.page || 'world'); return s === 'chardesign' ? 'chars' : s === 'plan' ? 'board' : s; },
  studioName: s => STUDIO_NAMES[s] || s,
  rootOf(s) { const id = { chars: 'chardesign', world: 'viewport' }[s] || s; const el = document.getElementById(id); return el && !el.hidden ? el : null; },
  isTeacher() { const c = ctx.classHub && ctx.classHub.current; return !!(c && c.role === 'teacher'); },
  // the host runs the session: the person who first took the host seat, or a Class Hub teacher
  isHost() { const r = R.data.roles || {}; return R.isTeacher() || !r.host || r.host === R.me().name; },
  send(k, d = {}) { if (!R.live) return; ctx.collab.send('rv', { k, rid, by: R.me().name, col: R.me().color, ...d }).catch(() => {}); },
  on(k, fn) { const s = listeners.get(k) || new Set(); s.add(fn); listeners.set(k, s); return () => s.delete(fn); },
  ago(t) { const s = Math.round((Date.now() - (t || 0)) / 1000); return s < 45 ? 'just now' : s < 3600 ? Math.round(s / 60) + ' min ago' : s < 86400 ? Math.round(s / 3600) + ' h ago' : new Date(t).toLocaleDateString(); },
  tc(x) { x = Math.max(0, +x || 0); return Math.floor(x / 60) + ':' + String(Math.floor(x % 60)).padStart(2, '0') + (x % 1 >= .05 ? '.' + Math.floor((x % 1) * 10) : ''); },
  // a picture of what is open now, for version cards and compare
  thumb(s, w = 240) {
    let src = null;
    if (s === 'video' && ctx.video && ctx.video.canvas && ctx.video.canvas.width) src = ctx.video.canvas;
    else { const root = R.rootOf(s); if (root) { let best = 0; root.querySelectorAll('canvas').forEach(c => { const r = c.getBoundingClientRect(), a = r.width * r.height; if (a > best && c.width > 40 && !c.closest('.rv-ui')) { best = a; src = c; } }); } }
    if (!src) return null;
    try { const k = w / src.width, c = document.createElement('canvas'); c.width = w; c.height = Math.max(1, Math.round(src.height * k)); const g = c.getContext('2d'); g.fillStyle = '#0a1020'; g.fillRect(0, 0, c.width, c.height); g.drawImage(src, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', .7); } catch (e) { return null; }
  },
  async use(name) { try { return window.claude && window.claude.use ? await window.claude.use(name) : null; } catch (e) { return null; } },
  modal(title, ...kids) { const body = h('div', { class: 'rv-modal' }, h('h3', null, title), ...kids); ctx.modal(body); return body; },
};
// one room topic for everything momentary (cursors, holds, mentions, phone clips)
let hooked = null;
const hookRoom = () => { const c = ctx.collab; if (!c || hooked === c) return; hooked = c; c.on('rv', (d) => { if (!d || typeof d.k !== 'string' || d.rid === rid) return; (listeners.get(d.k) || []).forEach(f => { try { f(d); } catch (e) { console.warn('review', e); } }); }); };
hookRoom(); bus.on('collab-state', hookRoom);

// a studio-bar button that is only shown in some studios
R.button = (b) => ctx.plus.addStudioButton(b);
// Video hooks, shared by the modules: ruler(el, HW, pps) and deco(clip, el) draw extras; guard(clip) may say no; beforeExport() may stop a save
R.hooks = { ruler: [], deco: [], guard: [], beforeExport: [] };
(function videoHooks() {
  const v = ctx.video; if (!v) return setTimeout(videoHooks, 200);
  v.ruler = (el, HW, pps) => R.hooks.ruler.forEach(f => { try { f(el, HW, pps); } catch (e) { console.warn(e); } });
  v.deco = (c, el) => R.hooks.deco.forEach(f => { try { f(c, el); } catch (e) { console.warn(e); } });
  v.guard = c => R.hooks.guard.every(f => { try { return f(c) !== false; } catch (e) { return true; } });
  v.beforeExport = () => R.hooks.beforeExport.every(f => { try { return f() !== false; } catch (e) { return true; } });
  if (v.open) v.drawAll();
})();
R.redrawVideo = () => { const v = ctx.video; if (v && v.open && !v.playing) v.drawAll(); };

initComments(ctx);
initVersions(ctx);
initRoles(ctx);
initMedia(ctx);
initQuick(ctx);
initTemplates(ctx);
