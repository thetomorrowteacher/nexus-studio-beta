// Live sharing for every studio that is not the 3D world or the Whiteboard (collab.js does those).
// Each studio's state (ctx.project.design, .art, .song, .video, .storyboard, .script, .lore) is cut into small entries,
// so two people working on different things never overwrite each other:
//   part:field             a plain field, as JSON
//   part:field#            the order of a list whose items have ids (JSON array of ids)
//   part:field#<id>        one item, without its own lists
//   part:field@            the length of a list whose items have no ids; part:field@<i> is item i
//   ...#<id>/sub#<id2>     a list inside an item is cut the same way, one level deep
// Every entry is one doc in projects/<CODE>/s. A value too big for one doc is written in chunks first.
// A room topic, 'st', carries small changes at once; the saved copy follows.

export const SHARED_PARTS = ['design', 'art', 'song', 'video', 'storyboard', 'script', 'lore'];
const LOCAL_ONLY = { art: ['cur'] };          // where each person is looking stays on their own device
const CHUNK = 80000, MAX_VALUE = 4000000, FAST = 24000;
const ID = /^[A-Za-z0-9_-]{1,40}$/;

const isObj = x => x && typeof x === 'object' && !Array.isArray(x);
const isIdList = a => Array.isArray(a) && a.every(x => isObj(x) && typeof x.id === 'string' && ID.test(x.id)) && new Set(a.map(x => x.id)).size === a.length;
const isObjList = a => Array.isArray(a) && a.length > 0 && a.every(isObj);
const J = v => JSON.stringify(v === undefined ? null : v);
const parse = s => { try { return JSON.parse(s); } catch (e) { return undefined; } };

function listOut(v, base, depth, out) {
  if (isIdList(v)) { out[base + '#'] = J(v.map(x => x.id)); v.forEach(x => itemOut(x, base + '#' + x.id, depth, out)); }
  else { out[base + '@'] = String(v.length); v.forEach((x, i) => itemOut(x, base + '@' + i, depth, out)); }
}
function itemOut(x, key, depth, out) {
  const own = {};
  for (const f of Object.keys(x)) { const v = x[f]; if (v === undefined || typeof v === 'function' || f[0] === '_') continue;
    if (depth < 1 && (isIdList(v) || isObjList(v)) && !/[#@/]/.test(f)) listOut(v, key + '/' + f, depth + 1, out); else own[f] = v; }
  out[key] = J(own);
}
export function flatten(part, obj) {
  const out = {}; if (!isObj(obj)) { out[part + ':='] = J(obj == null ? null : obj); return out; }
  const skip = LOCAL_ONLY[part] || [];
  for (const f of Object.keys(obj)) { const v = obj[f]; if (v === undefined || typeof v === 'function' || skip.includes(f) || f[0] === '_') continue;
    if (!/[#@/=]/.test(f) && (isIdList(v) || isObjList(v))) listOut(v, part + ':' + f, 0, out); else out[part + ':' + f] = J(v); }
  return out;
}

// m holds the entries of one part, keys without the "part:" prefix; '' means deleted
function buildList(m, base, kind) {
  if (kind === '#') {
    const order = parse(m[base + '#']) || [], re = new RegExp('^' + base.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '#([^/]+)$');
    const have = Object.keys(m).map(k => (re.exec(k) || [])[1]).filter(id => id && m[base + '#' + id]);
    const ids = order.filter(id => have.includes(id)).concat(have.filter(id => !order.includes(id)));
    return ids.map(id => buildItem(m, base + '#' + id)).filter(Boolean);
  }
  const n = Math.max(0, +m[base + '@'] || 0), out = [];
  for (let i = 0; i < n; i++) if (m[base + '@' + i]) { const it = buildItem(m, base + '@' + i); if (it) out.push(it); }
  return out;
}
function buildItem(m, key) {
  const own = parse(m[key]); if (!isObj(own)) return null; const pre = key + '/';
  const subs = new Map(); Object.keys(m).forEach(k => { if (!k.startsWith(pre) || !m[k]) return; const r = /^([^#@/]+)([#@])$/.exec(k.slice(pre.length)); if (r && subs.get(r[1]) !== '@') subs.set(r[1], r[2]); });
  subs.forEach((kind, f) => { own[f] = buildList(m, pre + f, kind); }); return own;
}
export function build(m) {
  if ('=' in m && m['=']) return parse(m['=']) ?? null;
  const o = {}, lists = new Map(); let any = false;
  Object.keys(m).forEach(k => { if (!m[k]) return; const r = /^([^#@/=]+)([#@])$/.exec(k); if (r) { if (lists.get(r[1]) !== '@') lists.set(r[1], r[2]); any = true; } else if (!/[#@/=]/.test(k)) { const v = parse(m[k]); if (v !== undefined) { o[k] = v; any = true; } } });
  lists.forEach((kind, f) => { o[f] = buildList(m, f, kind); });
  return any ? o : null;
}

const docId = k => 'e' + k.replace(/[^A-Za-z0-9_]/g, c => { const n = c.charCodeAt(0); return n < 256 ? '.' + n.toString(16).padStart(2, '0') : '..' + n.toString(16).padStart(4, '0'); });
const hash = s => { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return (h >>> 0).toString(36) + s.length.toString(36); };

export function initShare(ctx, { cid }) {
  const { bus } = ctx;
  let cur = null;                           // { col, room, unsub, canWrite }
  let seen = {}, mine = {};                 // what the cloud says / what of ours is known to be in the cloud
  let applying = false, timer = 0, writing = false, warnedBig = false;
  const held = new Map();                   // key -> value waiting for the pointer or the keyboard to let go
  const chunks = new Map();                 // doc id -> { h, n, parts }
  const docSeen = new Map();                // doc id -> last raw string, to spot what changed in a snapshot
  const sentFast = new Map();
  const wroteAt = new Map();                // key -> when this device last wrote it; an older copy from the cloud is stale

  const snapshotLocal = () => { const m = {}; SHARED_PARTS.forEach(p => { if (ctx.project[p] != null) Object.assign(m, flatten(p, ctx.project[p])); }); return m; };
  const partOf = k => k.slice(0, k.indexOf(':'));

  /* ---------- writing ---------- */
  // writes run a few at a time; two writes of the same entry always go in order
  const chains = new Map(); let running = 0; const waiting = [];
  const denied = e => { if (e && e.code === 'invalid_argument' && cur && cur.canWrite) { cur.canWrite = false; ctx.toast('You can look at this project, but your changes are not being saved. Ask the owner for Contributor access.', { err: true, ms: 9000 }); } };
  const slot = () => new Promise(r => { if (running < 6) { running++; r(); } else waiting.push(r); });
  const free = () => { const n = waiting.shift(); if (n) n(); else running--; };
  function enqueue(id, f) { const prev = chains.get(id) || Promise.resolve(); const p = prev.then(async () => { await slot(); try { await f(); } catch (e) { denied(e); } finally { free(); } }); chains.set(id, p); p.then(() => { if (chains.get(id) === p) chains.delete(id); }); }
  const oldChunks = new Map();              // doc id -> how many chunk docs we last wrote
  function writeEntry(col, k, v) {
    const id = docId(k); wroteAt.set(k, Date.now());
    enqueue(id, async () => {
      const before = oldChunks.get(id) || 0;
      if (v.length > CHUNK) { const h = hash(v), n = Math.ceil(v.length / CHUNK);
        for (let i = 0; i < n; i++) await col.doc(id + '~' + i).set({ k, h, i, c: v.slice(i * CHUNK, (i + 1) * CHUNK) });
        await col.doc(id).set({ k, n, h, at: Date.now(), by: cid }); oldChunks.set(id, n);
        for (let i = n; i < before; i++) await col.doc(id + '~' + i).delete().catch(() => {});
      } else { await col.doc(id).set({ k, v, at: Date.now(), by: cid }); oldChunks.set(id, 0); for (let i = 0; i < before; i++) await col.doc(id + '~' + i).delete().catch(() => {}); }
    });
  }
  function collect() {
    if (!cur || !cur.canWrite || applying || ctx.booting) return;
    const now = snapshotLocal();
    for (const k of Object.keys(now)) { const v = now[k]; if (v === mine[k]) continue;
      if (v.length > MAX_VALUE) { if (!warnedBig) { warnedBig = true; ctx.toast('One thing in this project is too big to share live (a long sound or a very large picture). It stays on this device.', { err: true, ms: 8000 }); } continue; }
      mine[k] = seen[k] = v; writeEntry(cur.col, k, v); }
    for (const k of Object.keys(mine)) if (mine[k] && !(k in now)) { mine[k] = seen[k] = ''; writeEntry(cur.col, k, ''); }
  }
  function sendFast() {
    const r = cur && cur.room; if (!r || !cur.canWrite || applying) return; const now = snapshotLocal(), out = [];
    Object.keys(now).forEach(k => { const v = now[k]; if (v !== mine[k] && v !== sentFast.get(k) && v.length <= FAST) { sentFast.set(k, v); out.push([k, v]); } });
    Object.keys(mine).forEach(k => { if (mine[k] && !(k in now) && sentFast.get(k) !== '') { sentFast.set(k, ''); out.push([k, '']); } });
    out.slice(0, 40).forEach(([k, v]) => r.emit('st', { cid, k, v }).catch(() => { /* the saved copy still arrives */ }));
  }
  let fastTimer = 0;
  bus.on('changed', o => { if (!cur || applying || (o && o.isObject3D)) return; clearTimeout(fastTimer); fastTimer = setTimeout(sendFast, 60); clearTimeout(timer); timer = setTimeout(collect, 900 + Math.random() * 300); });

  /* ---------- applying what others did ---------- */
  let pointerDown = false;
  addEventListener('pointerdown', () => { pointerDown = true; }, true);
  addEventListener('pointerup', () => { pointerDown = false; setTimeout(release, 30); }, true);
  addEventListener('pointercancel', () => { pointerDown = false; setTimeout(release, 30); }, true);
  document.addEventListener('focusout', () => setTimeout(release, 30), true);
  const busy = () => { const a = document.activeElement; return pointerDown || !!(a && (a.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) && a.closest('.studio')); };
  function release() { if (!held.size || busy()) return; const m = Object.fromEntries(held); held.clear(); apply(m); }

  function apply(changes) {
    // The shared copy (seen) is rebuilt with this device's unsaved edits laid over it, so an edit not yet saved is never lost;
    // it reaches the others with the next save.
    if (busy()) { Object.keys(changes).forEach(k => held.set(k, changes[k])); return; }
    const now = snapshotLocal(), parts = new Set();
    for (const k of Object.keys(changes)) { seen[k] = changes[k]; const p = partOf(k); if (SHARED_PARTS.includes(p) && (now[k] ?? '') !== changes[k]) parts.add(p); }
    if (!parts.size) return;
    applying = true;
    try {
      parts.forEach(p => {
        const pre = p + ':', m = {};
        Object.keys(seen).forEach(k => { if (k.startsWith(pre)) m[k.slice(pre.length)] = seen[k]; });
        Object.keys(now).forEach(k => { if (k.startsWith(pre) && now[k] !== (mine[k] ?? '')) m[k.slice(pre.length)] = now[k]; });
        Object.keys(mine).forEach(k => { if (k.startsWith(pre) && mine[k] && !(k in now)) m[k.slice(pre.length)] = ''; });
        const next = build(m), old = ctx.project[p];
        if (next && isObj(old)) { (LOCAL_ONLY[p] || []).forEach(f => { if (f in old) next[f] = old[f]; }); Object.keys(old).forEach(f => { if (f[0] === '_' && !(f in next)) next[f] = old[f]; }); }   // fields that start with _ are never sent, so they stay as they were on this device
        ctx.project[p] = next;
        // what this device now holds counts as saved, except the edits that were laid over the shared copy
        const after = next == null ? {} : flatten(p, next);
        Object.keys(mine).forEach(k => { if (k.startsWith(pre) && !(k in after)) mine[k] = ''; });
        Object.keys(after).forEach(k => { const unsaved = (now[k] ?? '') !== (mine[k] ?? '') && (now[k] ?? '') !== (seen[k] ?? ''); if (!unsaved) mine[k] = after[k]; });
        bus.emit('shared-part', p);
      });
    } catch (e) { ctx.log && ctx.log('warn', 'Could not apply a shared change.'); }
    finally { applying = false; }
  }

  function onDocs(docs) {
    const changes = {};
    for (const d of docs) {
      const id = d.id, x = d.data ? d.data() : null; if (!x || typeof x.k !== 'string') continue;
      const raw = JSON.stringify(x); if (docSeen.get(id) === raw) continue; docSeen.set(id, raw);
      if (x.by !== cid && typeof x.at === 'number' && x.at < (wroteAt.get(x.k) || 0)) continue;
      const t = id.indexOf('~');
      if (t > 0) { const main = id.slice(0, t), c = chunks.get(main) || { parts: {} }; if (c.h !== x.h) { if (c.h && c.n) { /* a newer chunk set is arriving */ } c.parts = c.h === x.h ? c.parts : {}; c.h = x.h; } c.parts[x.i] = x.c; chunks.set(main, c); }
      else if (typeof x.n === 'number') { const c = chunks.get(id) || { parts: {} }; if (c.h !== x.h) { c.parts = {}; c.h = x.h; } c.n = x.n; c.k = x.k; chunks.set(id, c); }
      else if (typeof x.v === 'string') { chunks.delete(id); if (x.by !== cid && seen[x.k] !== x.v) changes[x.k] = x.v; else seen[x.k] = x.v; }
    }
    chunks.forEach((c, id) => { if (!c.n || !c.k) return; for (let i = 0; i < c.n; i++) if (typeof c.parts[i] !== 'string') return;
      const v = Array.from({ length: c.n }, (_, i) => c.parts[i]).join(''); chunks.delete(id); if (hash(v) === c.h && seen[c.k] !== v) changes[c.k] = v; });
    if (Object.keys(changes).length) apply(changes);
  }

  /* ---------- start / stop ---------- */
  async function start({ db, code, room, fresh, keepLocal, canWrite = true }) {
    stop(); const col = db.collection('projects/' + code + '/s');
    cur = { col, room: room || null, canWrite, unsub: null };
    seen = {}; mine = {};
    if (fresh) {                            // a new cloud project: upload what we have
      const m = snapshotLocal(); Object.keys(m).forEach(k => { if (m[k].length <= MAX_VALUE) { seen[k] = mine[k] = m[k]; writeEntry(col, k, m[k]); } });
    } else {
      let docs = []; try { docs = (await col.get()).docs || []; } catch (e) { docs = []; }
      if (!cur || cur.col !== col) return;
      if (!docs.length && keepLocal) { const m = snapshotLocal(); Object.keys(m).forEach(k => { seen[k] = mine[k] = m[k]; writeEntry(col, k, m[k]); }); }
      else {
        // the shared studios replace this device's ones
        const all = {}; const raw = new Map(); docs.forEach(d => raw.set(d.id, d));
        applying = true;
        try {
          const vals = {}; chunks.clear();
          docs.forEach(d => { const x = d.data(); if (!x || typeof x.k !== 'string') return; docSeen.set(d.id, JSON.stringify(x)); if (typeof x.v === 'string') vals[x.k] = x.v; else if (typeof x.n === 'number') { const parts = []; for (let i = 0; i < x.n; i++) { const c = raw.get(d.id + '~' + i); const cx = c && c.data(); parts.push(cx && cx.h === x.h ? cx.c : null); } if (parts.every(s => typeof s === 'string')) { const v = parts.join(''); if (hash(v) === x.h) vals[x.k] = v; } oldChunks.set(d.id, x.n); } });
          SHARED_PARTS.forEach(p => { const m = {}, pre = p + ':'; Object.keys(vals).forEach(k => { if (k.startsWith(pre)) m[k.slice(pre.length)] = vals[k]; });
            const next = Object.keys(m).length ? build(m) : null, old = ctx.project[p];
            if (next && isObj(old)) { (LOCAL_ONLY[p] || []).forEach(f => { if (f in old) next[f] = old[f]; }); Object.keys(old).forEach(f => { if (f[0] === '_' && !(f in next)) next[f] = old[f]; }); }   // fields that start with _ are never sent, so they stay as they were on this device
            ctx.project[p] = next; bus.emit('shared-part', p); });
          Object.assign(all, vals); seen = { ...all }; mine = snapshotLocal(); Object.keys(all).forEach(k => { if (!(k in mine)) mine[k] = ''; });
        } finally { applying = false; }
      }
    }
    try { cur.unsub = col.onSnapshot(snap => { if (!cur || cur.col !== col) return; onDocs(snap.docs || []); }, () => {}); } catch (e) { /* no live updates: saving still works */ }
  }
  function setRoom(r) {
    if (!cur) return; cur.room = r; if (!r) return;
    const off = r.on('st', m => { const x = m && m.data; if (!x || m.sameTab || x.cid === cid || typeof x.k !== 'string' || typeof x.v !== 'string' || !cur || cur.room !== r) return; if (seen[x.k] === x.v) return; sentFast.set(x.k, x.v); apply({ [x.k]: x.v }); });
    (r._offs = r._offs || []).push(off);
  }
  function stop() { if (!cur) return; try { collect(); } catch (e) { /* best effort */ } try { cur.unsub && cur.unsub(); } catch (e) { /* gone */ } cur = null; clearTimeout(timer); held.clear(); wroteAt.clear(); chunks.clear(); docSeen.clear(); sentFast.clear(); seen = {}; mine = {}; }
  const flushNow = () => collect();
  // another feature can share its own ctx.project field: call before a session starts (or it shares from the next one)
  const addPart = name => { if (typeof name === 'string' && /^[a-z][A-Za-z0-9]{1,30}$/.test(name) && !SHARED_PARTS.includes(name)) SHARED_PARTS.push(name); };
  return { start, stop, setRoom, flushNow, addPart, get live() { return !!cur; } };
}
