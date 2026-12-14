// Multiplayer + cloud projects.
// A cloud project is one `db` document, projects/<CODE>, that everyone with the join code edits together:
//   { env, blocks, js, vibe, story: strings, objs: { <nid>: json | '' }, board: { <item id>: json | '' }, owner, at }
// The Whiteboard is shared item by item (board), like world objects, so two people drawing at once never overwrite each other.
// Each part and each object is written on its own (update() merges), so two people never overwrite each other's work.
// A named `room` (p-<code>) carries only what is momentary: fast object moves, cursors and who is here.
import * as THREE from 'three';
import { h } from './ui.js';
import { initShare } from './share.js';

const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';           // no 0/O/1/I/L: easy to read aloud in a classroom
const PARTS = ['env', 'blocks', 'js', 'vibe', 'story'];
const COLORS = ['#ff7a3d', '#12a37a', '#7c5cff', '#e0497a', '#2f8fe0', '#c79a12'];
const LAST = 'nexus.cloud.last', MINE = 'nexus.cloud.projects', NICK = 'nexus.cloud.nick';
const ls = { get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch (e) { /* private mode */ } } };
const MAX_PLAYERS = 30;                                         // a class-sized lobby: co-build and play together
const cleanCode = s => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);

export function initCollab(ctx) {
  const { $, bus } = ctx; const btn = $('btn-collab');
  const cid = Math.random().toString(36).slice(2, 8);
  const me = { nick: ls.get(NICK) || '', fallback: 'Builder-' + cid.slice(0, 3).toUpperCase(), color: COLORS[parseInt(cid, 36) % COLORS.length], uid: null };
  let db = null, lobby = null, user = null, canWrite = true;
  let cur = null;                          // { code, ref, unsub, room, offs: [] }
  let seen = {}, mine = {};                // last value heard from the cloud / last value of ours known to be in sync
  let applying = false, pendingSnap = null, patch = null, writing = false, flushTimer = 0, warned = false;
  const cursors = new Map(); let peersNow = [];
  const names = new Map();                 // uid -> profile name
  const share = initShare(ctx, { cid });   // every other studio (Design, Art, Sound, Video and the Pre-Production tools) shares through projects/<CODE>/s

  /* ---------- reading the local world as parts ---------- */
  const objKey = nid => 'o:' + nid;
  const BIG = 120000;                       // a board item bigger than this (a large pasted picture) stays on this device
  const boardItems = () => (ctx.project.board && Array.isArray(ctx.project.board.items) ? ctx.project.board.items : []);
  const serItem = it => JSON.stringify(it, (k, v) => (k && k[0] === '_' ? undefined : v));
  const syncable = o => o && o.userData.nid && !o.userData.imported && o.parent === ctx.world;
  const serObj = o => JSON.stringify(ctx.serializeObject(o));
  function serPart(k) {
    if (k === 'env') return JSON.stringify({ name: $('proj-name').value, settings: { ...ctx.settings }, cameras: ctx.project.cameras, buildmap: ctx.project.buildmap || null });
    if (k === 'blocks') return JSON.stringify(ctx.blocks.save() || null);
    if (k === 'js') return $('js-code').value;
    if (k === 'vibe') return ctx.vibe ? ctx.vibe.source : '';
    if (k === 'story') return JSON.stringify(ctx.project.story);
  }
  function snapshotLocal() { const m = {}; PARTS.forEach(k => { m[k] = serPart(k); }); ctx.things().filter(syncable).forEach(o => { m[objKey(o.userData.nid)] = serObj(o); });
    boardItems().forEach(it => { if (it && typeof it.id === 'string') { const v = serItem(it); if (v.length <= BIG) m['b:' + it.id] = v; } }); return m; }
  function applyItemStr(id, v) {
    if (!ctx.board || !ctx.board.applyRemote) return; let it = null;
    if (v) { try { it = JSON.parse(v); } catch (e) { return; } if (!it || it.id !== id) return; }
    return ctx.board.applyRemote(id, it);
  }

  /* ---------- applying what the cloud says ---------- */
  const typing = id => document.activeElement && document.activeElement.id === id;
  function applyPart(k, v) {
    try {
      if (k === 'env') { const e = JSON.parse(v); if (!typing('proj-name')) $('proj-name').value = e.name || $('proj-name').value; Object.assign(ctx.settings, e.settings || {}); ctx.applySettings(); ctx.project.cameras = e.cameras || []; ctx.project.buildmap = e.buildmap || null; ctx.drawBuildMap && ctx.drawBuildMap(); }
      else if (k === 'blocks') ctx.blocks.load(JSON.parse(v));
      else if (k === 'js') { if (!typing('js-code')) $('js-code').value = v; }
      else if (k === 'vibe') { if (ctx.vibe && !typing('vibe-src')) ctx.vibe.source = v; }
      else if (k === 'story') { ctx.project.story = JSON.parse(v); ctx.drawStory && ctx.drawStory(); }
    } catch (e) { ctx.log && ctx.log('warn', 'Could not apply a shared ' + k + ' change.'); }
  }
  function applyObjStr(nid, v) {
    const o = ctx.byNid(nid);
    if (!v) { if (o) ctx.removeObject(o, { silent: true }); return; }
    let d; try { d = JSON.parse(v); } catch (e) { return; } if (!d || d.nid !== nid) return;
    if (!o) ctx.createFromData(d); else { ctx.applyObjectData(o, d); if (ctx.getSelected() === o) bus.emit('prop', o, 'remote'); }
  }
  const remoteMap = d => { const m = {}; PARTS.forEach(k => { if (typeof d[k] === 'string') m[k] = d[k]; }); const ob = d.objs && typeof d.objs === 'object' ? d.objs : {}; Object.keys(ob).forEach(n => { if (typeof ob[n] === 'string') m[objKey(n)] = ob[n]; });
    const bd = d.board && typeof d.board === 'object' ? d.board : {}; Object.keys(bd).forEach(n => { if (typeof bd[n] === 'string') m['b:' + n] = bd[n]; }); return m; };
  function applyRemote(d) {
    if (ctx.playing) { pendingSnap = d; return; }
    const r = remoteMap(d); applying = true;
    try {
      for (const k of Object.keys(r)) {
        if (r[k] === seen[k]) continue; seen[k] = r[k];
        if (k.startsWith('o:')) { const nid = k.slice(2); applyObjStr(nid, r[k]); const o = ctx.byNid(nid); mine[k] = o ? serObj(o) : ''; }
        else if (k.startsWith('b:')) { if (applyItemStr(k.slice(2), r[k]) !== false) mine[k] = r[k]; }
        else { applyPart(k, r[k]); mine[k] = serPart(k); }
      }
    } finally { applying = false; }
  }
  bus.on('mode', () => { if (!ctx.playing && pendingSnap) { const d = pendingSnap; pendingSnap = null; applyRemote(d); } });

  /* ---------- sending our changes ---------- */
  function collect() {
    if (!cur || !canWrite || applying || ctx.playing || ctx.booting) return;
    const now = snapshotLocal(); patch = patch || {};
    const into = (k, v) => { if (k.startsWith('o:')) (patch.objs = patch.objs || {})[k.slice(2)] = v; else if (k.startsWith('b:')) (patch.board = patch.board || {})[k.slice(2)] = v; else patch[k] = v; };
    for (const k of Object.keys(now)) if (now[k] !== mine[k]) { mine[k] = seen[k] = now[k]; into(k, now[k]); }
    for (const k of Object.keys(mine)) if ((k.startsWith('o:') || k.startsWith('b:')) && mine[k] && !(k in now)) { mine[k] = seen[k] = ''; into(k, ''); }
    if (!Object.keys(patch).length) patch = null;
  }
  async function flush() {
    collect(); if (!patch || writing || !cur) return;
    const p = patch; patch = null; writing = true; p.at = Date.now(); const ref = cur.ref;
    try { await ref.update(p); setState(); }
    catch (e) {
      const code = e && e.code;
      if (code === 'invalid_argument' && !warned) { warned = true; canWrite = false; ctx.toast('You can look at this project, but your changes are not being saved. Ask the owner for Contributor access.', { err: true, ms: 9000 }); }
      else if (code === 'quota_exceeded' && !warned) { warned = true; ctx.toast('The cloud is full for this page. Save a project file from the File menu to keep your work.', { err: true, ms: 9000 }); }
      else if (!warned) { patch = Object.assign(p, patch || {}, { objs: Object.assign({}, p.objs, patch && patch.objs), board: Object.assign({}, p.board, patch && patch.board) }); if (!Object.keys(patch.objs).length) delete patch.objs; if (!Object.keys(patch.board).length) delete patch.board; }
    } finally { writing = false; if (patch) schedule(600); }
  }
  const schedule = (ms = 1200) => { if (!cur) return; clearTimeout(flushTimer); flushTimer = setTimeout(flush, ms + Math.random() * 400); };
  bus.on('changed', () => { if (!applying) schedule(); }); bus.on('settings', () => { if (!applying) schedule(); });
  ['js-code', 'proj-name'].forEach(id => $(id).addEventListener('input', () => schedule()));

  /* ---------- the fast lane: moves and cursors through the room ---------- */
  const pendingObj = new Map();
  const sendObj = o => { const r = cur && cur.room; if (!r || applying || ctx.playing || ctx.booting || !syncable(o)) return; clearTimeout(pendingObj.get(o)); pendingObj.set(o, setTimeout(() => { pendingObj.delete(o); if (syncable(o) && cur && cur.room === r) r.emit('obj', { cid, d: ctx.serializeObject(o) }).catch(() => { /* too large or dropped: the saved copy still arrives */ }); }, 90)); };
  bus.on('changed', o => { if (o && o.isObject3D) sendObj(o); }); bus.on('transform', o => o && sendObj(o)); bus.on('added', o => sendObj(o));
  const sentFast = new Map(); let fastTimer = 0;
  function sendBoard() {                     // the board's fast lane: what changed here since the last save reaches the others at once; the saved copy follows
    const r = cur && cur.room; if (!r || applying || !canWrite) return; const out = [], now = new Set();
    boardItems().forEach(it => { if (!it || typeof it.id !== 'string') return; now.add(it.id); const v = serItem(it), k = 'b:' + it.id; if (v !== mine[k] && v !== sentFast.get(it.id)) { sentFast.set(it.id, v); if (v.length <= 24000) out.push({ id: it.id, v }); } });
    Object.keys(mine).forEach(k => { if (k.startsWith('b:') && mine[k]) { const id = k.slice(2); if (!now.has(id) && sentFast.get(id) !== '') { sentFast.set(id, ''); out.push({ id, v: '' }); } } });
    out.slice(0, 40).forEach(x => r.emit('bd', { cid, id: x.id, v: x.v }).catch(() => { /* too large or dropped: the saved copy still arrives */ }));
  }
  bus.on('changed', o => { if (!o && cur && cur.room && ctx.board && ctx.board.open) { clearTimeout(fastTimer); fastTimer = setTimeout(sendBoard, 60); } });
  let lastBoardMove = 0;
  bus.on('board-pointer', (x, y) => { const r = cur && cur.room; if (!r || performance.now() - lastBoardMove < 90) return; lastBoardMove = performance.now(); r.presence(myPresence({ play: false, at: null, bd: [Math.round(x), Math.round(y)] })).catch(() => {}); });
  function boardPeers() {
    if (!ctx.board || !ctx.board.setPeers) return;
    ctx.board.setPeers(peersNow.filter(p => !p.sameTab).map(p => { const b = p.presence && p.presence.bd; return { id: p.peer, name: nameOf(p), color: colorOf(p), x: Array.isArray(b) ? +b[0] : NaN, y: Array.isArray(b) ? +b[1] : NaN }; }));
  }
  bus.on('removed', o => { const r = cur && cur.room; if (r && !applying && !ctx.playing && o.userData.nid) r.emit('del', { cid, nid: o.userData.nid }).catch(() => {}); });

  function label(text, color) {
    const c = document.createElement('canvas'); c.width = 256; c.height = 64; const g = c.getContext('2d'); g.font = '700 30px system-ui,sans-serif'; g.fillStyle = 'rgba(20,16,24,.82)'; g.beginPath(); g.roundRect(0, 8, 256, 48, 24); g.fill();
    g.fillStyle = color; g.textAlign = 'center'; g.fillText(String(text).slice(0, 14), 128, 42); const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false, transparent: true })); s.scale.set(1.6, .4, 1); s.renderOrder = 10; return s;
  }
  const nameOf = p => { const st = p.presence || {}; return (typeof st.nick === 'string' && st.nick.trim()) || names.get(p.by || st.uid) || (typeof st.fb === 'string' && st.fb) || 'Builder'; };
  const colorOf = p => { const c = p.presence && p.presence.color; return typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c) ? c : '#ff7a3d'; };
  function showPeer(p) {
    const st = p.presence || {}, nm = nameOf(p), col = colorOf(p), play = !!st.play, sig = nm + col + play; let c = cursors.get(p.peer);
    if (c && c.userData.sig !== sig) { ctx.scene.remove(c); c = null; }
    if (!c) {
      c = new THREE.Group(); c.userData.sig = sig; const mat = new THREE.MeshBasicMaterial({ color: col });
      if (play) { const body = new THREE.Mesh(new THREE.CapsuleGeometry(.3, .9, 4, 12), new THREE.MeshStandardMaterial({ color: col, roughness: .6 })); body.position.y = .75; const l = label(nm, col); l.position.y = 1.9; c.add(body, l); }
      else { const cone = new THREE.Mesh(new THREE.ConeGeometry(.16, .5, 12), mat); cone.rotation.x = Math.PI; cone.position.y = .25; const l = label(nm, col); l.position.y = 1; c.add(cone, l); }
      ctx.scene.add(c); cursors.set(p.peer, c);
    }
    const at = st.at; if (Array.isArray(at) && at.length === 3 && at.every(Number.isFinite)) { c.visible = true; c.position.set(at[0], at[1], at[2]); } else c.visible = false;
  }
  function clearCursors() { cursors.forEach(c => ctx.scene.remove(c)); cursors.clear(); }
  async function resolveNames(peers) {
    if (!user || !user.profiles) return; const ids = [...new Set(peers.map(p => p.by).filter(id => id && !names.has(id)))]; if (!ids.length) return;
    try { const ps = await user.profiles(ids); ids.forEach(id => names.set(id, (ps && ps[id] && ps[id].name) || '')); peersNow.forEach(p => !p.sameTab && showPeer(p)); boardPeers(); } catch (e) { /* names are optional */ }
  }
  const pageNow = () => document.body.dataset.page || 'world';
  const myPresence = extra => ({ cid, uid: me.uid, nick: me.nick, fb: me.fallback, color: me.color, t: me.t, pg: pageNow(), ...extra });
  let lastMove = 0;
  ctx.renderer.domElement.addEventListener('pointermove', e => {
    const r = cur && cur.room; if (!r || ctx.playing || performance.now() - lastMove < 100) return; lastMove = performance.now();
    const p = ctx.groundPoint(e.clientX, e.clientY); r.presence(myPresence({ play: false, at: [+p.x.toFixed(2), +p.y.toFixed(2), +p.z.toFixed(2)] })).catch(() => {});
  });
  bus.on('frame', () => {                 // while playing, the others see where your player is
    const r = cur && cur.room; if (!r || !ctx.playing || performance.now() - lastMove < 100) return; lastMove = performance.now();
    const pl = ctx.rt && ctx.rt.RT && ctx.rt.RT.player; const v = pl ? pl.position : null;
    r.presence(myPresence({ play: true, at: v ? [+v.x.toFixed(2), +v.y.toFixed(2), +v.z.toFixed(2)] : null })).catch(() => {});
  });
  bus.on('mode', () => { const r = cur && cur.room; if (r && !ctx.playing) r.presence(myPresence({ play: false, at: null })).catch(() => {}); });

  async function enterRoom(code) {
    if (!lobby || !lobby.join) return null; let r;
    try { r = await lobby.join('p-' + code.toLowerCase()); } catch (e) { return null; }
    me.t = Date.now(); const since = performance.now();
    // A project holds MAX_PLAYERS players. Whoever arrived first stays; one more keeps a copy but is not live.
    const seat = () => { if (!cur || cur.room !== r || performance.now() - since < 2500) return; const order = peersNow.slice().sort((a, b) => ((a.presence && +a.presence.t) || 0) - ((b.presence && +b.presence.t) || 0) || (a.peer < b.peer ? -1 : 1));
      if (order.findIndex(p => p.sameTab) >= MAX_PLAYERS) { ctx.toast('This project already has ' + MAX_PLAYERS + ' players. You have a copy to explore, but it is not live. Try again when someone leaves.', { err: true, ms: 9000 }); leave({ quiet: true }); } };
    setTimeout(seat, 2700);
    const offs = [], dead = () => { if (cur && cur.room === r) { cur.room = null; share.setRoom(null); clearCursors(); peersNow = []; boardPeers(); setState(); } };
    offs.push(r.on('obj', m => { const x = m && m.data; if (!x || m.sameTab || x.cid === cid || ctx.playing || !x.d || typeof x.d.nid !== 'string') return;
      applying = true; try { const o = ctx.byNid(x.d.nid) || ctx.createFromData(x.d); if (o) { if (ctx.byNid(x.d.nid) === o) ctx.applyObjectData(o, x.d); mine[objKey(x.d.nid)] = serObj(o); if (ctx.getSelected() === o) bus.emit('prop', o, 'remote'); } } finally { applying = false; } }, dead));
    offs.push(r.on('bd', m => { const x = m && m.data; if (!x || m.sameTab || x.cid === cid || typeof x.id !== 'string' || typeof x.v !== 'string') return;
      applying = true; try { if (applyItemStr(x.id, x.v) !== false) { mine['b:' + x.id] = seen['b:' + x.id] = x.v; sentFast.set(x.id, x.v); } } finally { applying = false; } }, dead));
    offs.push(r.on('del', m => { const x = m && m.data; if (!x || m.sameTab || x.cid === cid || ctx.playing) return; const o = ctx.byNid(x.nid); if (o) { applying = true; try { ctx.removeObject(o, { silent: true }); mine[objKey(x.nid)] = ''; } finally { applying = false; } } }, dead));
    offs.push(r.onPeers(ch => {
      peersNow = (ch.peers || []).filter(p => p.kind !== 'agent'); const here = new Set();
      peersNow.forEach(p => { if (p.sameTab) return; here.add(p.peer); showPeer(p); });
      cursors.forEach((c, k) => { if (!here.has(k)) { ctx.scene.remove(c); cursors.delete(k); } });
      (ch.joined || []).forEach(p => { if (!p.sameTab && !p.isMe && cur && cur.announced) ctx.toast(nameOf(p) + ' joined'); });
      setState(); boardPeers(); resolveNames(peersNow); if ($('mp-players')) drawPlayers($('mp-players')); seat();
    }, dead));
    r.presence(myPresence({ play: false, at: null })).catch(() => {});
    setTimeout(() => { if (cur) cur.announced = true; }, 3000);
    r._offs = offs; return r;
  }

  /* ---------- my projects (private to each person) ---------- */
  const localList = () => { try { return JSON.parse(ls.get(MINE) || '[]').filter(x => x && x.code); } catch (e) { return []; } };
  const myCol = () => (db && me.uid ? db.collection('data/users/' + me.uid) : null);
  async function remember(code, name) {
    const item = { code, name: String(name || 'Untitled').slice(0, 60), at: Date.now() };
    ls.set(MINE, JSON.stringify([item, ...localList().filter(x => x.code !== code)].slice(0, 40))); ls.set(LAST, code);
    const c = myCol(); if (c) { try { await c.doc('proj-' + code).set(item); } catch (e) { /* the local list still has it */ } }
  }
  async function forget(code) { ls.set(MINE, JSON.stringify(localList().filter(x => x.code !== code))); if (ls.get(LAST) === code) ls.set(LAST, null); const c = myCol(); if (c) { try { await c.doc('proj-' + code).delete(); } catch (e) { /* fine */ } } }
  async function myProjects() {
    const map = new Map(localList().map(x => [x.code, x])); const c = myCol();
    if (c) { try { const q = await c.get(); q.docs.forEach(s => { const d = s.data(); if (s.id.startsWith('proj-') && d && d.code) { const o = map.get(d.code); if (!o || (d.at || 0) > (o.at || 0)) map.set(d.code, { code: cleanCode(d.code), name: String(d.name || 'Untitled'), at: +d.at || 0 }); } }); } catch (e) { /* offline: local list */ } }
    return [...map.values()].sort((a, b) => (b.at || 0) - (a.at || 0));
  }

  /* ---------- create / join / leave ---------- */
  async function leave({ quiet = false, keepLast = false } = {}) {
    if (!cur) return; await flush().catch(() => {}); share.stop(); const c = cur; cur = null; clearTimeout(flushTimer); patch = null;
    try { c.unsub && c.unsub(); } catch (e) { /* already gone */ }
    if (c.room) { (c.room._offs || []).forEach(f => { try { f(); } catch (e) { /* gone */ } }); c.room.leave().catch(() => {}); }
    clearCursors(); peersNow = []; boardPeers(); sentFast.clear(); seen = {}; mine = {}; if (!keepLast) ls.set(LAST, null); setState(); if (!quiet) ctx.toast('You left the project. This copy is now just yours.');
  }
  function attach(code, ref, firstData) {
    cur = { code, ref, room: null, announced: false }; warned = false; setState();
    let first = true;
    cur.unsub = ref.onSnapshot(snap => {
      if (!cur || cur.ref !== ref) return;
      if (!snap.exists) { if (!first) { ctx.toast('This project was deleted by its owner.', { err: true }); leave({ quiet: true }); } return; }
      if (first) { first = false; if (firstData) return; }
      if (snap.metadata && snap.metadata.hasPendingWrites) return;
      applyRemote(snap.data());
    }, () => { if (cur && cur.ref === ref) { ctx.toast('Lost the connection to the cloud. Your work is still on this device.', { err: true }); } });
    enterRoom(code).then(r => { if (cur && cur.ref === ref) { cur.room = r; share.setRoom(r); setState(); } else if (r) r.leave().catch(() => {}); });
  }
  // create({ lobby: true }) gives a six-digit code that is easy to read out and type on any keyboard; older letter codes still join the same way
  async function create(opt = {}) {
    if (!db) return ctx.toast('Cloud projects need you to be signed in.', { err: true });
    if (cur) await leave({ quiet: true });
    try {
      let code = '', ref = null;
      for (let i = 0; i < 6; i++) { code = opt.lobby ? String(100000 + Math.floor(Math.random() * 900000)) : Array.from({ length: 6 }, () => ALPHABET[Math.floor(Math.random() * ALPHABET.length)]).join(''); ref = db.doc('projects/' + code); const s = await ref.get(); if (!s.exists) break; ref = null; }
      if (!ref) throw new Error('no free code');
      const m = snapshotLocal(), body = { v: 1, owner: me.uid || '', at: Date.now(), objs: {}, board: {} };
      Object.keys(m).forEach(k => { if (k.startsWith('o:')) body.objs[k.slice(2)] = m[k]; else if (k.startsWith('b:')) body.board[k.slice(2)] = m[k]; else body[k] = m[k]; });
      if (JSON.stringify(body).length > 240000) return ctx.toast('This project is too big for the cloud. Remove some objects or large pictures on the Whiteboard, or share it as a project file.', { err: true, ms: 8000 });
      await ref.set(body); seen = { ...m }; mine = { ...m }; canWrite = true;
      attach(code, ref, true); share.start({ db, code, fresh: true }); await remember(code, $('proj-name').value);
      if (!opt.quiet) ctx.toast('Project saved to the cloud. Join code: ' + code, { ms: 7000 }); return code;
    } catch (e) { ctx.toast(e && e.code === 'invalid_argument' ? 'You need Contributor access to this page to start a cloud project.' : 'Could not start the project. Try again in a moment.', { err: true }); }
  }
  async function join(raw, { quiet = false } = {}) {
    const code = cleanCode(raw); if (code.length < 4) { if (!quiet) ctx.toast('Type the join code first, for example 482915 or K7QM2X.', { err: true }); return false; }
    if (!db) { if (!quiet) ctx.toast('Joining needs you to be signed in.', { err: true }); return false; }
    if (cur && cur.code === code) return true;
    try {
      const ref = db.doc('projects/' + code), s = await ref.get();
      if (!s.exists && !quiet && ctx.openShared) { const sh = await db.doc('shares/' + code).get(); if (sh.exists) { if (cur) await leave({ quiet: true }); return ctx.openShared(sh.data()); } }
      if (!s.exists) { if (!quiet) ctx.toast('No project has the code ' + code + '. Check it and try again.', { err: true }); else ls.set(LAST, null); return false; }
      if (cur) await leave({ quiet: true });
      const d = s.data(), r = remoteMap(d), env = (() => { try { return JSON.parse(r.env || '{}'); } catch (e) { return {}; } })(), parse = (v, f) => { try { return JSON.parse(v); } catch (e) { return f; } };
      const objects = Object.keys(r).filter(k => k.startsWith('o:') && r[k]).map(k => parse(r[k], null)).filter(Boolean);
      // The shared Whiteboard replaces this device's one. A project from before boards were shared keeps the owner's own board, which then uploads.
      const sharedItems = Object.keys(r).filter(k => k.startsWith('b:') && r[k]).map(k => parse(r[k], null)).filter(it => it && typeof it.id === 'string');
      const keepMine = !d.board && me.uid && d.owner === me.uid, oldView = ctx.project.board && ctx.project.board.view;
      const board = keepMine ? ctx.project.board : (sharedItems.length || d.board ? { items: sharedItems, view: oldView || { x: -480, y: -300, z: 1 } } : null);
      applying = true;
      try { await ctx.loadProject({ format: 'nexus-1', name: env.name || 'Shared project', settings: env.settings, cameras: env.cameras, buildmap: env.buildmap || null, objects, blocks: parse(r.blocks || 'null', null), js: r.js || '', vibe: r.vibe || '', story: parse(r.story || 'null', null) || undefined,
        design: ctx.project.design, art: ctx.project.art, board, song: ctx.project.song, video: ctx.project.video, storyboard: ctx.project.storyboard, script: ctx.project.script, lore: ctx.project.lore }, { quiet: true }); }   // work that is not shared stays on this device instead of being wiped
      finally { applying = false; }
      seen = r; mine = snapshotLocal(); Object.keys(r).forEach(k => { if (!(k in mine)) mine[k] = ''; });
      canWrite = !user || !user.can ? true : (await user.can('data.write')) !== false;
      attach(code, ref, true); await share.start({ db, code, keepLocal: !!(me.uid && d.owner === me.uid), canWrite });
      await remember(code, env.name);
      if (!quiet) ctx.toast('You are in! Everyone with the code ' + code + ' works on this project together, in every studio.', { ms: 6000 }); else ctx.toast('Continuing "' + (env.name || 'your project') + '" (code ' + code + ').', { ms: 5000 });
      return true;
    } catch (e) { if (!quiet) ctx.toast('Could not open that project. Try again in a moment.', { err: true }); return false; }
  }

  /* ---------- the button and the dialog ---------- */
  /* ---------- a Live pill in every studio that has none of its own ---------- */
  const PILL_PAGES = new Set(['storyboard', 'script', 'chars', 'story', 'design', 'art', 'sound', 'video']);
  const pill = h('div', { class: 'cb-live', hidden: true });
  document.head.append(h('style', { id: 'cb-live-css' }, `
    :where(.cb-live) { position: fixed; right: 16px; bottom: 12px; z-index: 90; display: flex; }
    :where(.cb-live[hidden], body:has(#home-page:not([hidden])) .cb-live, body:has(#modal:not([hidden])) .cb-live) { display: none; }
    :where(.cb-live button) { display: inline-flex; align-items: center; gap: 8px; height: 34px; padding: 0 12px 0 10px; border-radius: 17px; font-family: inherit; font-size: 13px; font-weight: 600; color: #fff;
      background: linear-gradient(90deg, #0E7490, #7C3AED); border: 1px solid rgba(255,255,255,.18); box-shadow: 0 4px 16px rgba(0,0,0,.35); cursor: pointer; }
    :where(.cb-live button.on) { background: rgba(10,16,32,.88); border-color: rgba(0,212,255,.45); }
    :where(.cb-live .cb-livedot) { width: 8px; height: 8px; border-radius: 50%; background: #3ddc84; box-shadow: 0 0 8px #3ddc84; }
    :where(.cb-live .nx-dots) { display: inline-flex; margin-left: 2px; }
    :where(.cb-live .nx-dot) { width: 22px; height: 22px; border-radius: 50%; margin-left: -6px; border: 2px solid rgba(10,16,32,.9); display: inline-flex; align-items: center; justify-content: center; font-size: 11px; font-weight: 700; color: #fff; font-style: normal; }
  `));
  document.body.append(pill);
  function drawPill() {
    const pg = pageNow(); pill.hidden = !PILL_PAGES.has(pg);
    if (pill.hidden) return;
    const here = cur ? peersNow.filter(p => !p.sameTab && p.presence && p.presence.pg === pg) : [];
    const dots = here.slice(0, 5).map(p => h('i', { class: 'nx-dot', style: 'background:' + colorOf(p), title: nameOf(p) + ' is in this studio' }, String(nameOf(p)).slice(0, 1).toUpperCase()));
    pill.replaceChildren(h('button', { class: cur ? 'on' : '', title: cur ? 'Live session ' + cur.code + ': click for the join code and who is here' : 'Start a live session: everyone with the join code works in this studio with you',
      'aria-label': cur ? 'Live session, code ' + cur.code + ', ' + here.length + ' others in this studio' : 'Start a live session', onclick: openDialog },
      cur ? h('span', { class: 'nx-livedot', 'aria-hidden': 'true' }) : null, cur ? 'Live · ' + cur.code : 'Go live', dots.length ? h('span', { class: 'nx-dots' }, ...dots) : null));
  }
  new MutationObserver(() => { drawPill(); const r = cur && cur.room; if (r) r.presence(myPresence({ play: false, at: null })).catch(() => {}); }).observe(document.body, { attributes: true, attributeFilter: ['data-page'] });
  function setState() {
    drawPill(); bus.emit('collab-state');
    const n = peersNow.length || 1; btn.classList.toggle('live', !!cur);
    btn.textContent = cur ? `${cur.code} · ${Math.min(n, MAX_PLAYERS)}/${MAX_PLAYERS}` : 'Multiplayer';
    if (ctx.board && ctx.board.setLive) ctx.board.setLive(cur ? { code: cur.code, n: Math.min(n, MAX_PLAYERS), max: MAX_PLAYERS } : null);
    btn.title = cur ? 'This project saves to the cloud. Click for the join code and who is here.' : 'Save this project to the cloud and build with others using a join code';
    try { lobby && lobby.presence({ project: cur ? cur.code : null, mode: ctx.playing ? 'play' : 'build' }).catch(() => {}); } catch (e) { /* optional */ }
  }
  function drawPlayers(root) {
    const list = peersNow.length ? peersNow : [{ sameTab: true, presence: myPresence({}) }];
    root.replaceChildren(...list.map(p => h('div', { class: 'mp-player' }, h('i', { style: 'background:' + colorOf(p) }), h('span', null, nameOf(p)), p.sameTab ? h('em', null, 'you') : (p.presence && p.presence.play ? h('em', null, 'playing') : null))));
  }
  async function openDialog() {
    const nick = h('input', { type: 'text', value: me.nick, maxLength: 20, placeholder: me.fallback, 'aria-label': 'Your name in this project', onchange: e => { me.nick = e.target.value.trim(); ls.set(NICK, me.nick || null); cur && cur.room && cur.room.presence(myPresence({})).catch(() => {}); } });
    const codeIn = h('input', { type: 'text', class: 'mp-code-in', maxLength: 8, placeholder: 'JOIN CODE', 'aria-label': 'Join code', autocomplete: 'off', spellcheck: false, oninput: e => { e.target.value = cleanCode(e.target.value); }, onkeydown: e => { if (e.key === 'Enter') go(); } });
    const go = async () => { if (await join(codeIn.value)) ctx.closeModal(); };
    const mineBox = h('div', { class: 'mp-list' }, h('p', { class: 'hint' }, 'Looking for your projects…'));
    const body = h('div', { class: 'mp' }, h('h3', null, 'Multiplayer'));
    if (!db) body.append(h('p', null, 'Cloud projects and join codes work when you open this page signed in. Until then your world is still remembered on this device, and you can save it as a file from the File menu.'));
    else if (cur) {
      const players = h('div', { id: 'mp-players', class: 'mp-players' }); drawPlayers(players);
      body.append(h('p', null, 'This project saves to the cloud by itself. Share the code and anyone who can open this page can work with you live in every studio: the world, the Whiteboard and the rest of Pre-Production, Design, Art, Sound and Video.'),
        h('div', { class: 'mp-codebox' }, h('span', { class: 'mp-code' }, cur.code), h('button', { onclick: async e => { try { await navigator.clipboard.writeText(cur.code); e.target.textContent = 'Copied'; } catch (x) { e.target.textContent = 'Code: ' + cur.code; } } }, 'Copy code')),
        canWrite ? null : h('p', { class: 'hint' }, 'You have view-only access, so your changes are not saved.'),
        h('h5', null, 'Here now (up to ' + MAX_PLAYERS + ' players)'), players, h('div', { class: 'btns' }, h('button', { onclick: () => openLobby() }, 'Open the lobby')));
    } else body.append(h('p', null, 'Turn this project into a cloud project. Every studio saves by itself, you can pick it up again on any device, and you get a join code so up to ' + (MAX_PLAYERS - 1) + ' others can work in any studio with you live.'),
      h('div', { class: 'btns' }, h('button', { class: 'primary', onclick: async () => { if (await create()) openDialog(); } }, 'Save to cloud and get a join code'), h('button', { onclick: () => openLobby(), title: 'A six-digit code for your class to build and play this world together' }, 'Launch lobby')));
    if (db) body.append(h('h5', null, cur ? 'Join a different project' : 'Join with a code'), h('div', { class: 'row' }, codeIn, h('button', { class: cur ? '' : 'primary', onclick: go }, 'Join')),
      h('h5', null, 'My projects'), mineBox, h('h5', null, 'Your name'), h('div', { class: 'row' }, nick));
    body.append(h('div', { class: 'btns mp-foot' }, cur ? h('button', { onclick: async () => { await leave(); ctx.closeModal(); } }, 'Leave project') : null, h('button', { onclick: ctx.closeModal }, 'Close')));
    ctx.modal(body); if (db && !cur) codeIn.focus();
    if (!db) return;
    const list = await myProjects();
    mineBox.replaceChildren(...(list.length ? list.map(x => h('div', { class: 'mp-item' + (cur && cur.code === x.code ? ' on' : '') },
      h('span', { class: 'mp-name' }, x.name), h('span', { class: 'mp-small' }, x.code),
      cur && cur.code === x.code ? h('em', null, 'open') : h('button', { onclick: async () => { if (await join(x.code)) ctx.closeModal(); } }, 'Open'),
      h('button', { 'aria-label': 'Remove ' + x.name + ' from my list', title: 'Remove from my list', onclick: async e => { await forget(x.code); e.target.closest('.mp-item').remove(); } }, 'Remove')))
      : [h('p', { class: 'hint' }, 'Projects you start or join show up here, so you can carry on later.')]));
  }
  btn.onclick = openDialog; setState();

  /* ---------- connect, then carry on where we left off ---------- */
  (async () => {
    if (!window.claude || !window.claude.use) return;
    try { db = await window.claude.use('db'); } catch (e) { db = null; }
    try { user = await window.claude.use('user'); me.uid = user ? await user.id() : null; } catch (e) { user = null; }
    try { lobby = await window.claude.use('room'); } catch (e) { lobby = null; }
    const last = cleanCode(ls.get(LAST)); if (!db || !last) return;
    for (let i = 0; i < 100 && ctx.booting !== false; i++) await new Promise(r => setTimeout(r, 100));
    join(last, { quiet: true });
  })();
  // For other features (Live Play, Class Hub...): one join-code session for everything.
  //   collab.code / collab.live, collab.peers (who is here and which studio they are in),
  //   collab.send(topic, data) and collab.on(topic, fn) on the session's room (declare each new topic first),
  //   collab.sharePart(name) to share ctx.project[name] live like the studios do. bus 'collab-state' fires on any change.
  const listeners = new Map();
  const roomOn = (topic, fn) => { const set = listeners.get(topic) || new Set(); set.add(fn); listeners.set(topic, set); hook(topic); return () => set.delete(fn); };
  const hooked = new WeakMap();
  function hook(topic) { const r = cur && cur.room; if (!r) return; const done = hooked.get(r) || new Set(); if (done.has(topic)) return; done.add(topic); hooked.set(r, done);
    (r._offs = r._offs || []).push(r.on(topic, m => { if (!m || m.sameTab) return; const x = m.data; if (x && x.cid === cid) return; (listeners.get(topic) || []).forEach(f => { try { f(x && x.d !== undefined ? x.d : x, { from: m.peer || m.by || null }); } catch (e) { /* a listener's own error */ } }); })); }
  bus.on('collab-state', () => listeners.forEach((_, t) => hook(t)));
  /* The lobby: one screen with the join code and everyone who is here. The host starts the game for all; until then people can build together. */
  async function openLobby(opt = {}) {
    if (!db) { ctx.toast('A lobby needs you to be signed in.', { err: true }); return false; }
    if (!cur) { const code = await create({ lobby: true, quiet: true }); if (!code) return false; cur.host = true; }
    const host = !!cur.host || opt.host === true;
    const players = h('div', { id: 'mp-players', class: 'mp-players', 'aria-live': 'polite' }); drawPlayers(players);
    const nick = h('input', { type: 'text', value: me.nick, maxLength: 20, placeholder: me.fallback, 'aria-label': 'Your name in the lobby', onchange: e => { me.nick = e.target.value.trim(); ls.set(NICK, me.nick || null); cur && cur.room && cur.room.presence(myPresence({})).catch(() => {}); } });
    ctx.modal(h('div', { class: 'mp mp-lobby' }, h('h3', null, 'Lobby'),
      h('p', null, host ? 'Read this code out. Anyone who can open this page types it under Multiplayer, then Join, and lands here. Up to ' + MAX_PLAYERS + ' people can build and play together.' : 'You are in. Build together now, and when the host starts the game you get an invite to play.'),
      h('div', { class: 'mp-codebox' }, h('span', { class: 'mp-code', 'aria-label': 'Join code ' + cur.code.split('').join(' ') }, cur.code), h('button', { onclick: async e => { try { await navigator.clipboard.writeText(cur.code); e.target.textContent = 'Copied'; } catch (x) { e.target.textContent = 'Code: ' + cur.code; } } }, 'Copy code')),
      h('h5', null, 'Here now (up to ' + MAX_PLAYERS + ')'), players, h('h5', null, 'Your name'), h('div', { class: 'row' }, nick),
      h('div', { class: 'btns mp-foot' }, h('button', { onclick: async () => { await leave(); ctx.closeModal(); } }, host ? 'Close the lobby' : 'Leave'), h('button', { onclick: ctx.closeModal }, 'Build together'),
        host && ctx.livePlay ? h('button', { class: 'primary', onclick: () => { ctx.closeModal(); ctx.livePlay.start(); } }, 'Start the game for everyone') : null)), { label: 'Lobby' });
    return cur.code;
  }
  ctx.collab = { me, create, join, leave, open: openDialog, lobby: openLobby, max: MAX_PLAYERS, get host() { return !!(cur && cur.host); }, get code() { return cur && cur.code; }, get live() { return !!cur; },
    get peers() { return peersNow.map(p => ({ id: p.peer, me: !!p.sameTab, name: nameOf(p), color: colorOf(p), page: (p.presence && p.presence.pg) || null, playing: !!(p.presence && p.presence.play) })); },
    send: (topic, data) => { const r = cur && cur.room; return r ? r.emit(topic, { cid, d: data }) : Promise.reject(new Error('not live')); },
    on: roomOn, sharePart: share.addPart };
}
