// Nexus Studio — 2. versions (Frame.io version stacks, Google Vids version history, Resolve timeline compare).
//   Save version: a named copy of what is in this studio now (v1, v2…), with a note, a picture and a status:
//     Draft · Needs review · Changes asked · Approved. Only the host or the teacher can approve or ask for changes.
//   Comments made after a version are tagged with it, so feedback stays on the cut it was about.
//   History: this device keeps an automatic copy of each studio every time it changes (at most every 30 seconds, the last 25).
//   Compare: any two versions (or a version and now) side by side, with a wipe, and a list of what changed
//   (clips added, removed and changed in Video; items in the other studios).
//   Class Hub: turning work in saves a version marked Needs review, so the teacher grades exactly what was handed in.
import { h } from './ui.js';
import { flatten } from './share.js';
import { askConfirm } from './commands.js';

const PART = { video: 'video', art: 'art', design: 'design', sound: 'song', storyboard: 'storyboard', script: 'script', story: 'lore', chars: 'lore', board: 'board', world: '@world', project: '@project' };
const KEEP_PROJECT = 10;   // named whole-project versions kept (their data lives in project.js's snapshot store, never inside the project file)
const STATUS = [['draft', 'Draft'], ['review', 'Needs review'], ['changes', 'Changes asked'], ['ok', 'Approved']];
const MAX_NAMED = 4000000, KEEP_AUTO = 25;

export function initVersions(ctx) {
  const { bus } = ctx, R = ctx.review;
  const VS = () => R.data.versions;
  const partOf = st => PART[st] || null;
  const sname = st => (st === 'project' ? 'the whole project' : R.studioName(st)), S = () => ctx._snaps || null;
  const ask = (msg, title, ok, danger) => askConfirm(ctx, msg, { title, ok, danger });

  /* ---------- reading and writing a studio's state ---------- */
  async function snap(st) {
    const p = partOf(st); if (!p) return null;
    if (p === '@project') return S() ? S().now() : null;
    if (p === '@world') { const s = await ctx.serializeProject({ glb: false }); return JSON.stringify({ objects: s.objects, blocks: s.blocks, js: s.js, vibe: s.vibe, settings: s.settings, cameras: s.cameras, buildmap: s.buildmap }); }
    const v = ctx.project[p]; if (v == null) return null;
    return JSON.stringify(v, (k, x) => (k && k[0] === '_') || (p === 'song' && k === 'audio') ? undefined : x);
  }
  async function put(st, data) {
    const p = partOf(st); if (!p || data == null) return;
    if (p === '@project') { const keep = VS().slice(), pr = JSON.parse(data); await ctx.loadProject(pr, { quiet: true }); const have = new Set(R.data.versions.map(v => v.id)); keep.forEach(v => { if (!have.has(v.id)) R.data.versions.push(v); }); R.save(); return; }
    if (p === '@world') { const base = await ctx.serializeProject({ glb: true }), w = JSON.parse(data); const imported = (base.objects || []).filter(d => d.imported);
      Object.assign(base, w); base.objects = (w.objects || []).concat(imported); await ctx.loadProject(base, { quiet: true }); bus.emit('changed'); return; }
    const v = JSON.parse(data); if (p === 'song' && ctx.project.song && ctx.project.song.audio) v.audio = ctx.project.song.audio;
    ctx.project[p] = v;
    if (p === 'board') bus.emit('project-loaded'); else bus.emit('shared-part', p);
    bus.emit('changed');
  }
  R.snapshotOf = snap; R.restoreTo = put;

  /* ---------- named versions ---------- */
  const forStudio = st => VS().filter(v => v.st === st).sort((a, b) => a.n - b.n);
  const latest = st => { const l = forStudio(st); return l[l.length - 1] || null; };
  async function saveVersion(st, note, status = 'draft') {
    if (R.can && !R.can('edit')) { ctx.toast('Only Editors can save versions.'); return null; }
    if (st === 'project') return saveProject(note, status);
    const data = await snap(st); if (data == null) { ctx.toast('There is nothing in ' + R.studioName(st) + ' to save yet.'); return null; }
    const big = data.length > MAX_NAMED, m = R.me(), n = (forStudio(st).reduce((x, v) => Math.max(x, v.n), 0)) + 1;
    const v = { id: R.uid('v'), st, n, note: String(note || '').slice(0, 140), by: m.name, col: m.color, ts: Date.now(), status, thumb: R.thumb(st, 200), data: big ? null : data, local: big || undefined };
    if (big) { await idbPut('named:' + v.id, data); ctx.toast('This version is big, so it is kept on this device only. Others see its name and picture.', { ms: 7000 }); }
    VS().push(v); R.save(); return v;
  }
  // a named version of the whole project: the card (name, status, picture) is in the project like every other version; the data is a snapshot on this device
  async function saveProject(note, status = 'draft') { const St = S(); if (!St) return null; const label = String(note || 'Named version').slice(0, 140), id = await St.add(label.slice(0, 60)); if (!id) { ctx.toast('There is nothing to save yet.'); return null; }
    const m = R.me(), n = (forStudio('project').reduce((x, v) => Math.max(x, v.n), 0)) + 1, v = { id: R.uid('v'), st: 'project', n, note: label, by: m.name, col: m.color, ts: Date.now(), status, thumb: R.thumb(R.studio(), 200) || R.thumb('world', 200), data: null, local: true, snap: id };
    VS().push(v); const mine = forStudio('project'); while (mine.length > KEEP_PROJECT) { const old = mine.shift(); if (old.snap) await St.remove(old.snap); R.data.versions = VS().filter(x => x !== old); } R.save(); return v; }
  async function dataOf(v) { if (!v) return null; if (v.snap) return S() ? S().get(v.snap) : null; if (v.data) return v.data; if (v.local) return idbGet('named:' + v.id); return null; }
  async function restore(v) {
    if (R.can && !R.can('edit')) return ctx.toast('Only Editors can restore versions.');
    const d = await dataOf(v); if (!d) return ctx.toast('This version was saved on another device, so it cannot be restored here.', { err: true });
    ctx.closeModal(); if (!(await ask('Go back to v' + v.n + (v.note ? ' “' + v.note + '”' : '') + '? What is in ' + sname(v.st) + ' now goes to History first, so you can come back to it.', 'Restore a version', 'Restore'))) return false;
    await autoNow(v.st, true); await put(v.st, d); ctx.toast((v.st === 'project' ? 'The project' : R.studioName(v.st)) + ' is back to v' + v.n + '.'); return true;
  }
  function setStatus(v, s) {
    if ((s === 'ok' || s === 'changes') && !R.isHost()) return ctx.toast('Only the host or the teacher can approve or ask for changes.');
    v.status = s; v.statusBy = R.me().name; v.statusAt = Date.now(); R.save();
    if (s === 'review') R.send('ping', { to: hostNames(), st: v.st, txt: 'v' + v.n + ' of ' + R.studioName(v.st) + ' is ready for review.', cid: '' });
    if (s === 'ok' || s === 'changes') R.send('ping', { to: [v.by], st: v.st, txt: 'v' + v.n + (s === 'ok' ? ' was approved.' : ': changes asked.'), cid: '' });
  }
  const hostNames = () => { const r = R.data.roles || {}; return [r.host].filter(Boolean); };
  R.versions = { project: { list: () => projList(), save: async label => { const v = await saveVersion('project', label); return v ? v.id : null; }, restore: id => projRestore(id), remove: id => projRemove(id) }, save: saveVersion, auto: (st) => autoNow(st, true), latest, forStudio, restore, dataOf, statusName: s => (STATUS.find(x => x[0] === s) || STATUS[0])[1] };
  // one history: whole-project snapshots that were named before the two histories were merged become version cards (once, for this project only)
  async function migrate() { const St = S(); if (!St || ctx.booting) return; let list = []; try { list = await St.list(); } catch (e) { return; } const have = new Set(VS().map(v => v.snap).filter(Boolean)), name = (document.getElementById('proj-name') || {}).value || '';
    let n = forStudio('project').reduce((x, v) => Math.max(x, v.n), 0), added = 0; for (const s of list.slice().reverse()) { if (!s.label || have.has(s.id) || s.name !== name || /^Before /.test(s.label)) continue; VS().push({ id: R.uid('v'), st: 'project', n: ++n, note: s.label, by: R.me().name, col: R.me().color, ts: s.at, status: 'draft', thumb: null, data: null, local: true, snap: s.id }); added++; }
    if (added) R.save(true); }
  setTimeout(function go() { if (ctx.booting) return setTimeout(go, 400); migrate(); }, 1200);
  // what ctx.versions (project.js) and Home's Version history use: named whole-project versions first, then the automatic copies
  const projList = async () => { const St = S(), autos = St ? await St.list() : [], named = forStudio('project').slice().reverse(), used = new Set(named.map(v => v.snap));
    return [...named.map(v => ({ id: v.id, at: v.ts, name: (document.getElementById('proj-name') || {}).value || 'Project', bytes: (autos.find(a => a.id === v.snap) || {}).bytes || 0, label: 'v' + v.n + (v.note ? ' · ' + v.note : '') + ' · ' + R.versions.statusName(v.status), status: v.status })), ...autos.filter(a => !used.has(a.id)).map(a => ({ ...a, label: a.label || '' }))]; };
  const projRestore = async id => { const v = VS().find(x => x.id === id); if (v) return (await restore(v)) === true; const St = S(), data = St ? await St.get(id) : null; if (!data) { ctx.toast('That copy is no longer in this browser.', { err: true }); return false; }
    ctx.closeModal(); if (!(await ask('Go back to this copy? Your work as it is now is kept in the history first.', 'Restore a copy', 'Restore'))) return false; await St.add('Before restore'); await put('project', data); ctx.toast('Restored.'); return true; };
  const projRemove = async id => { const v = VS().find(x => x.id === id); if (v) { if (v.snap && S()) await S().remove(v.snap); R.data.versions = VS().filter(x => x !== v); R.save(); } else if (S()) await S().remove(id); };
  R.onTurnIn = a => { const st = a && a.studio && partOf(a.studio) ? a.studio : R.studio(); saveVersion(st, 'Turned in: ' + ((a && a.title) || ''), 'review'); };

  /* ---------- automatic history on this device ---------- */
  let dbp = null;
  const idb = () => dbp || (dbp = new Promise((res, rej) => { const r = indexedDB.open('nexus-history', 1); r.onupgradeneeded = () => r.result.createObjectStore('h'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }));
  const idbGet = async k => { try { const d = await idb(); return await new Promise(res => { const q = d.transaction('h').objectStore('h').get(k); q.onsuccess = () => res(q.result ?? null); q.onerror = () => res(null); }); } catch (e) { return null; } };
  const idbPut = async (k, v) => { try { const d = await idb(); await new Promise(res => { const tx = d.transaction('h', 'readwrite'); tx.objectStore('h').put(v, k); tx.oncomplete = res; tx.onerror = res; }); } catch (e) { /* no storage here */ } };
  const projKey = () => (ctx.collab && ctx.collab.code) || 'local';
  const hKey = st => 'auto:' + projKey() + ':' + st;
  const lastAuto = new Map(); let autoTimer = 0;
  async function autoNow(st, force) {
    if (st === 'project') { if (force && S()) await S().add(''); return; }   // project.js keeps the automatic whole-project copies itself
    const data = await snap(st); if (data == null || data.length > MAX_NAMED) return; const k = hKey(st);
    if (!force && lastAuto.get(k) === data) return; const list = (await idbGet(k)) || []; if (list.length && list[list.length - 1].data === data) { lastAuto.set(k, data); return; }
    list.push({ ts: Date.now(), by: R.me().name, data, thumb: R.thumb(st, 160) }); while (list.length > KEEP_AUTO) list.shift(); lastAuto.set(k, data); await idbPut(k, list);
  }
  bus.on('changed', o => { if (ctx.booting || (o && o.isObject3D && R.studio() !== 'world')) return; const st = R.studio(); if (!partOf(st)) return; clearTimeout(autoTimer); autoTimer = setTimeout(() => autoNow(st), 30000); });
  bus.on('shared-part', () => { const st = R.studio(); if (partOf(st)) { clearTimeout(autoTimer); autoTimer = setTimeout(() => autoNow(st), 30000); } });

  /* ---------- what changed ---------- */
  const label = x => (x && (x.name || x.title || x.text || x.label || x.heading || x.kind || x.id)) || 'item';
  function diff(st, a, b) {
    if (!a || !b || st === 'project') return [];
    let A, B; try { A = JSON.parse(a); B = JSON.parse(b); } catch (e) { return []; }
    if (st === 'video') {
      const out = [], ia = new Map((A.clips || []).map(c => [c.id, c])), ib = new Map((B.clips || []).map(c => [c.id, c]));
      const nm = (V, c) => c.kind === 'text' ? '“' + String(c.text || '').slice(0, 28) + '”' : (((V.media || []).find(m => m.id === c.media) || {}).name || c.kind) + ' at ' + R.tc(c.start);
      ib.forEach((c, id) => { if (!ia.has(id)) out.push(['add', 'Added ' + nm(B, c) + ' on ' + c.track]); });
      ia.forEach((c, id) => { if (!ib.has(id)) out.push(['del', 'Removed ' + nm(A, c)]); });
      ia.forEach((c, id) => { const d = ib.get(id); if (!d) return; const what = [];
        if (Math.abs((c.start || 0) - (d.start || 0)) > .02) what.push('moved'); if (Math.abs((c.dur || 0) - (d.dur || 0)) > .02 || Math.abs((c.in || 0) - (d.in || 0)) > .02) what.push('trimmed');
        if (c.track !== d.track) what.push('to ' + d.track); if (JSON.stringify(c.fx || []) !== JSON.stringify(d.fx || [])) what.push('effects'); if (JSON.stringify(c.kf || {}) !== JSON.stringify(d.kf || {}) || JSON.stringify(c.m || {}) !== JSON.stringify(d.m || {})) what.push('motion');
        if ((c.text || '') !== (d.text || '')) what.push('words'); if ((c.speed || 1) !== (d.speed || 1)) what.push('speed'); if ((c.trans || '') !== (d.trans || '')) what.push('transition'); if ((c.vol ?? 1) !== (d.vol ?? 1)) what.push('volume');
        if (what.length) out.push(['chg', nm(B, d) + ': ' + what.join(', ')]); });
      if (A.fmt !== B.fmt) out.push(['chg', 'Shape ' + A.fmt + ' → ' + B.fmt]);
      return out;
    }
    const p = partOf(st) === '@world' ? 'world' : partOf(st), fa = flatten(p, A), fb = flatten(p, B), out = [];
    const item = (O, k) => { const m = /^[^:]+:([^#@]+)[#@]([^/]+)$/.exec(k); if (!m) return k.replace(/^[^:]+:/, ''); const list = O[m[1]]; const it = Array.isArray(list) ? (list.find(x => x && x.id === m[2]) || list[+m[2]]) : null; return m[1] + ': ' + label(it); };
    Object.keys(fb).forEach(k => { if (/[#@]$/.test(k)) return; if (!(k in fa)) out.push(['add', 'Added ' + item(B, k)]); else if (fa[k] !== fb[k]) out.push(['chg', 'Changed ' + item(B, k)]); });
    Object.keys(fa).forEach(k => { if (/[#@]$/.test(k)) return; if (!(k in fb)) out.push(['del', 'Removed ' + item(A, k)]); });
    return out;
  }

  /* ---------- the Versions window ---------- */
  let tab = 'named';
  async function show(st = R.studio(), keepTab) {
    if (!keepTab) tab = 'named';
    if (!partOf(st)) st = 'project';
    const here = R.studio(), scope = h('div', { class: 'vd-tabs rv-scope', role: 'group', 'aria-label': 'What to look at' }, [partOf(here) && here !== 'project' ? [here, R.studioName(here)] : null, ['project', 'Whole project']].filter(Boolean).map(([k, l]) => h('button', { 'aria-pressed': String(st === k), class: st === k ? 'on' : '', onclick: () => show(k, true) }, l)));
    const tabs = h('div', { class: 'vd-tabs', role: 'tablist' }, [['named', 'Versions'], ['history', 'History on this device'], ['compare', 'Compare']].map(([k, l]) => h('button', { role: 'tab', 'aria-selected': String(tab === k), class: tab === k ? 'on' : '', onclick: () => { tab = k; show(st, true); } }, l)));
    let body;
    if (tab === 'named') {
      const note = h('input', { type: 'text', maxLength: 140, placeholder: 'What changed? (optional)', 'aria-label': 'Version note' });
      const l = forStudio(st).slice().reverse();
      body = [h('div', { class: 'row' }, note, h('button', { class: 'primary', onclick: async () => { const v = await saveVersion(st, note.value.trim()); if (v) { ctx.toast('Saved v' + v.n + '.'); show(st, true); } } }, 'Save version')),
        l.length ? h('div', { class: 'rv-vlist' }, l.map(v => h('div', { class: 'rv-ver st-' + v.status },
          v.thumb ? h('img', { src: v.thumb, alt: 'v' + v.n }) : h('i', { class: 'rv-nothumb' }, 'v' + v.n),
          h('div', null, h('b', null, 'v' + v.n + (v.note ? ' · ' + v.note : '')), h('span', { class: 'rv-when' }, (v.by || '') + ' · ' + R.ago(v.ts) + (v.local ? ' · on ' + (v.by || 'one') + '’s device only' : '')),
            h('div', { class: 'rv-acts' },
              h('select', { 'aria-label': 'Status of v' + v.n, class: 'rv-status', onchange: e => { setStatus(v, e.target.value); show(st, true); } }, STATUS.map(([k, n]) => h('option', { value: k, selected: k === v.status }, n))),
              h('button', { onclick: () => restore(v) }, 'Restore'),
              h('button', { onclick: () => { tab = 'compare'; cmp.a = v.id; cmp.b = 'now'; show(st, true); } }, 'Compare with now'),
              R.comments ? h('button', { onclick: () => { ctx.closeModal(); R.comments.toggle(true); } }, 'Comments (' + R.data.comments.filter(c => c.v === v.id && !c.done).length + ')') : null,
              v.by === R.me().name || R.isHost() ? h('button', { class: 'rv-del', onclick: async () => { ctx.closeModal(); if (await ask('Delete v' + v.n + '? This cannot be undone.', 'Delete version', 'Delete', true)) await projRemove(v.id); show(st, true); } }, 'Delete') : null))))) : h('p', { class: 'hint' }, 'No versions yet. Save one when you reach a point you want to share, get reviewed or come back to.')];
    } else if (tab === 'history') {
      const used = new Set(VS().map(v => v.snap).filter(Boolean));
      const list = st === 'project' ? (S() ? (await S().list()).filter(x => !used.has(x.id)).map(x => ({ ts: x.at, by: x.label || '', pid: x.id, thumb: null })) : []) : ((await idbGet(hKey(st))) || []).slice().reverse();
      body = [h('p', { class: 'hint' }, st === 'project' ? 'Nexus keeps a copy of the whole project on this device as you work (about every three minutes, the last ten).' : 'Nexus keeps a copy of ' + R.studioName(st) + ' on this device whenever it changes (at most every 30 seconds, the last ' + KEEP_AUTO + ').'),
        list.length ? h('div', { class: 'rv-vlist' }, list.map(x => h('div', { class: 'rv-ver' }, x.thumb ? h('img', { src: x.thumb, alt: '' }) : h('i', { class: 'rv-nothumb' }, '⟲'),
          h('div', null, h('b', null, new Date(x.ts).toLocaleString()), h('span', { class: 'rv-when' }, (x.by || '') + ' · ' + R.ago(x.ts)),
            h('div', { class: 'rv-acts' }, h('button', { onclick: async () => { if (x.pid) { await projRestore(x.pid); return; } ctx.closeModal(); if (!(await ask('Go back to this copy from ' + R.ago(x.ts) + '?', 'Restore a copy', 'Restore'))) return; await autoNow(st, true); await put(st, x.data); ctx.toast('Restored the copy from ' + R.ago(x.ts) + '.'); } }, 'Restore'),
              x.pid ? null : h('button', { onclick: async () => { const v = await saveVersion(st, 'From history ' + new Date(x.ts).toLocaleTimeString()); if (v) { v.data = x.data; v.thumb = x.thumb || v.thumb; R.save(); tab = 'named'; show(st, true); } } }, 'Save as a version'))))))
          : h('p', { class: 'hint' }, 'Nothing yet. Copies appear here as you work.')];
    } else body = await compareBody(st);
    R.modal('Versions · ' + (st === 'project' ? 'Whole project' : R.studioName(st)), scope, tabs, ...body, h('div', { class: 'btns' }, h('button', { onclick: ctx.closeModal }, 'Close')));
  }
  const cmp = { a: null, b: 'now' };
  async function compareBody(st) {
    const l = forStudio(st); if (!l.length) return [h('p', { class: 'hint' }, 'Save a version first, then compare it with another one or with what is there now.')];
    if (!cmp.a || !l.some(v => v.id === cmp.a)) cmp.a = l[l.length - 1].id;
    const opts = sel => [h('option', { value: 'now', selected: sel === 'now' }, 'Now'), ...l.map(v => h('option', { value: v.id, selected: sel === v.id }, 'v' + v.n + (v.note ? ' · ' + v.note.slice(0, 30) : '')))];
    const pick = async id => { if (id === 'now') return { data: await snap(st), thumb: R.thumb(st, 480), name: 'Now' }; const v = l.find(x => x.id === id); return v ? { data: await dataOf(v), thumb: v.thumb, name: 'v' + v.n } : null; };
    const A = await pick(cmp.a), B = await pick(cmp.b), changes = diff(st, A && A.data, B && B.data);
    const wipe = h('input', { type: 'range', min: 0, max: 100, value: 50, 'aria-label': 'Wipe between the two', class: 'rv-wipe-in' });
    const imgB = B && B.thumb ? h('img', { src: B.thumb, alt: B.name, class: 'rv-wb' }) : null;
    const view = A && A.thumb && imgB ? h('div', { class: 'rv-wipe' }, h('img', { src: A.thumb, alt: A.name }), imgB, h('span', { class: 'rv-wl' }, A.name), h('span', { class: 'rv-wr' }, B.name)) : null;
    wipe.oninput = () => { if (imgB) imgB.style.clipPath = `inset(0 0 0 ${wipe.value}%)`; }; if (imgB) imgB.style.clipPath = 'inset(0 0 0 50%)';
    return [h('div', { class: 'row' }, h('select', { 'aria-label': 'First', onchange: e => { cmp.a = e.target.value; show(st, true); } }, opts(cmp.a)), h('span', null, 'with'), h('select', { 'aria-label': 'Second', onchange: e => { cmp.b = e.target.value; show(st, true); } }, opts(cmp.b))),
      view, view ? wipe : h('p', { class: 'hint' }, 'No pictures to show for these two.'),
      h('h5', null, changes.length ? changes.length + ' change' + (changes.length > 1 ? 's' : '') : 'No changes found'),
      h('ul', { class: 'rv-diff' }, changes.slice(0, 80).map(([k, s]) => h('li', { class: 'd-' + k }, s)))];
  }

  R.button({ id: 'versions', label: 'Versions', title: 'Versions: save, review, approve and compare; history on this device', show: () => true, onclick: () => show(), render: el => { const v = latest(R.studio()); el.textContent = v ? 'v' + v.n + ' · ' + R.versions.statusName(v.status) : 'Versions'; } });
  bus.on('review-changed', () => ctx.plus.refreshButtons());
  new MutationObserver(() => ctx.plus.refreshButtons()).observe(document.body, { attributes: true, attributeFilter: ['data-page'] });
  R.versions.show = show;
}
