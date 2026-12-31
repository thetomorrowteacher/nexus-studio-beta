// Nexus Studio — Class Hub. A teacher makes a class and gets a class code; students join with it.
// The teacher sets assignments for ANY studio (3D & Games, Whiteboard, Storyboard, Story & World, Script,
// Characters, Design, Art, Sound, Video), optionally starting from a lesson. Students start, turn in and take back;
// the teacher sees progress, opens each piece of work, writes feedback and returns it, and can watch the class live
// (which studio each student is in, with a small picture). AI-character chats in turned-in work are shown to the
// teacher, with anything flagged on top.
// Classes live in the `db` (not the 6-person live session), so a class can be any size:
//   classes/<CODE>                    { name, teacher, teacherName, at, assigns: { <aid>: { title, studio, lesson, notes, at } } }
//   classes/<CODE>/members/<uid>      { name, at }
//   classes/<CODE>/subs/<aid>__<uid>  { aid, uid, name, status: working|submitted|returned, n, size, feedback, flags, talks, at }
//   classes/<CODE>/files/<aid>__<uid>~<i>  the turned-in project, in 80 KB pieces
//   classes/<CODE>/pubs/<id>          { id, requester, name, cls, title, kind, hash, state: pending|approved|sentback|unpublished, approver, comment, at, decidedAt, slug }
//                                     a request to publish a site. Only the class teacher can approve; nothing is public without this record.
//   classes/<CODE>/live/<uid>         { name, pg, thumb, at }   (written every 20 s while a student has the class open)
import { h } from './ui.js';
import { askConfirm, askPrompt } from './commands.js';
import { LESSONS } from './learn.js';

const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const STUDIOS = [['world', '3D & Games'], ['board', 'Whiteboard'], ['storyboard', 'Storyboard'], ['story', 'Story & World'], ['script', 'Script'], ['chars', 'Characters'], ['design', 'Design'], ['art', 'Art'], ['sound', 'Sound'], ['video', 'Video']];
const studioName = id => (STUDIOS.find(s => s[0] === id) || [, id === 'chardesign' ? 'Characters' : id || '—'])[1];
const CHUNK = 80000, MAX = 4000000, LS = 'nexus.class.mine';
const ls = { get() { try { return JSON.parse(localStorage.getItem(LS) || '[]'); } catch (e) { return []; } }, set(v) { try { localStorage.setItem(LS, JSON.stringify(v)); } catch (e) { /* private mode */ } } };
const clean = s => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
const ago = t => { const s = Math.round((Date.now() - (t || 0)) / 1000); return s < 60 ? 'just now' : s < 3600 ? Math.round(s / 60) + ' min ago' : s < 86400 ? Math.round(s / 3600) + ' h ago' : Math.round(s / 86400) + ' d ago'; };

export function initClassHub(ctx) {
  const { bus } = ctx; const plus = ctx.plus;
  let db = null, uid = null, myName = '', ready = null;
  let cur = null;            // { code, role: 'teacher'|'student', doc }
  let liveTimer = 0, unsubClass = null;

  function connect() {
    if (ready) return ready;
    return (ready = (async () => {
      if (!window.claude || !window.claude.use) return;
      try { db = await window.claude.use('db'); } catch (e) { db = null; }
      try { const u = await window.claude.use('user'); uid = u ? await u.id() : null; if (u && u.profiles && uid) { const p = await u.profiles([uid]); myName = (p && p[uid] && p[uid].name) || ''; } } catch (e) { /* optional */ }
    })());
  }
  const nameNow = () => (ctx.collab && ctx.collab.me && ctx.collab.me.nick) || myName || 'Student';
  const C = code => db.doc('classes/' + code);

  /* ---------- remember my classes ---------- */
  const remember = (code, role, name) => { const l = ls.get().filter(x => x.code !== code); l.unshift({ code, role, name }); ls.set(l.slice(0, 12)); };
  const forget = code => ls.set(ls.get().filter(x => x.code !== code));

  async function createClass(name) {
    await connect(); if (!db || !uid) return ctx.toast('Classes work when you open this page signed in.', { err: true });
    let code = null; for (let i = 0; i < 6; i++) { const c = Array.from({ length: 6 }, () => ALPHABET[Math.floor(Math.random() * ALPHABET.length)]).join(''); const s = await C(c).get(); if (!s.exists) { code = c; break; } }
    if (!code) return ctx.toast('Could not make a class code. Try again.', { err: true });
    await C(code).set({ name: name || 'My class', teacher: uid, teacherName: nameNow(), at: Date.now(), assigns: {} });
    remember(code, 'teacher', name); await open(code);
  }
  async function joinClass(code) {
    await connect(); code = clean(code); if (!db || !uid) return ctx.toast('Classes work when you open this page signed in.', { err: true });
    const s = await C(code).get(); if (!s.exists) return ctx.toast('No class has the code ' + code + '.', { err: true });
    const d = s.data(); const role = d.teacher === uid ? 'teacher' : 'student';
    if (role === 'student') await db.doc('classes/' + code + '/members/' + uid).set({ name: nameNow(), at: Date.now() });
    remember(code, role, d.name); await open(code);
  }
  async function open(code) {
    const s = await C(code).get(); if (!s.exists) { forget(code); return ctx.toast('That class is gone.', { err: true }); }
    const d = s.data(); cur = { code, role: d.teacher === uid ? 'teacher' : 'student', doc: d };
    if (unsubClass) unsubClass(); unsubClass = C(code).onSnapshot(x => { if (cur && cur.code === code && x.exists) { cur.doc = x.data(); if (view.open && view.tab !== 'new' && view.tab !== 'pubs') view.draw(); } }, () => {});
    startLive(); plus.refreshButtons(); bus.emit('class-state'); view.show();
  }
  function leaveView() { if (unsubClass) unsubClass(); unsubClass = null; cur = null; clearInterval(liveTimer); plus.refreshButtons(); bus.emit('class-state'); }

  /* ---------- students: live status for the teacher ---------- */
  function thumb() {
    try {
      const pg = document.body.dataset.page || 'world'; let src = null;
      if (pg === 'world') { ctx.renderer.render(ctx.scene, ctx.camera); src = ctx.renderer.domElement; }
      else { const root = document.querySelector('.studio:not([hidden]),#board:not([hidden]),#chardesign:not([hidden])'); const cs = root ? [...root.querySelectorAll('canvas')].filter(c => c.width > 60 && c.offsetParent) : []; src = cs.sort((a, b) => b.width * b.height - a.width * a.height)[0] || null; }
      if (!src) return null; const c = document.createElement('canvas'), k = 200 / Math.max(src.width, src.height); c.width = Math.round(src.width * k); c.height = Math.round(src.height * k);
      const g = c.getContext('2d'); g.fillStyle = '#0a1020'; g.fillRect(0, 0, c.width, c.height); g.drawImage(src, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', .6);
    } catch (e) { return null; }
  }
  async function beat() { if (!cur || cur.role !== 'student' || !db || document.hidden) return; try { await db.doc('classes/' + cur.code + '/live/' + uid).set({ name: nameNow(), pg: document.body.dataset.page || 'world', playing: !!ctx.playing, thumb: thumb(), at: Date.now() }); } catch (e) { /* offline */ } }
  function startLive() { clearInterval(liveTimer); if (cur && cur.role === 'student') { beat(); liveTimer = setInterval(beat, 20000); } }
  new MutationObserver(() => { if (cur && cur.role === 'student') setTimeout(beat, 800); }).observe(document.body, { attributes: true, attributeFilter: ['data-page'] });

  /* ---------- turning work in ---------- */
  const subId = (aid, who) => aid + '__' + who;
  // extra (optional): { title, format, tags, note, name } from the Post-Production area. It is kept on the turn-in record.
  async function turnIn(a, extra) {
    if (!cur || !db) return { ok: false, note: 'Join a class first.' }; ctx.toast('Turning in “' + a.title + '”…');
    let proj; try { proj = await ctx.serializeProject({ glb: false }); } catch (e) { ctx.toast('Could not pack up your work.', { err: true }); return { ok: false, note: 'Could not pack up your work.' }; }
    const json = JSON.stringify(proj);
    if (json.length > MAX) { ctx.toast('This work is too big to turn in. Remove a long sound, a video or a large picture and try again.', { err: true, ms: 8000 }); return { ok: false, note: 'This work is too big to turn in.' }; }
    const id = subId(a.id, uid), n = Math.ceil(json.length / CHUNK);
    // Keep the turned-in version. The review pack does it when it is installed; otherwise the Class Hub keeps its own copy in this browser and notes it in the project.
    let kept = false; if (ctx.review && ctx.review.onTurnIn) { try { ctx.review.onTurnIn(a); kept = true; } catch (e) { kept = false; } }
    if (!kept) { try { if (ctx.mediaStore) await ctx.mediaStore.put('turnin:' + cur.code + ':' + id, json); } catch (e) { /* the class copy below is the one that matters */ }
      const list = Array.isArray(plus.data.turnIns) ? plus.data.turnIns : (plus.data.turnIns = []); list.unshift({ aid: a.id, title: String(a.title || '').slice(0, 80), code: cur.code, at: Date.now(), size: json.length, status: 'Needs review' }); list.length = Math.min(list.length, 20); bus.emit('changed'); }
    const talk = (plus.data.talkLog || []); const flags = talk.filter(t => t.flagged).length;
    const cut = (v, m) => String(v ?? '').slice(0, m), att = extra ? { title: cut(extra.title, 80), format: cut(extra.format, 40), tags: (Array.isArray(extra.tags) ? extra.tags : []).slice(0, 8).map(t => cut(t, 24)), note: cut(extra.note, 400), name: cut(extra.name, 80) } : null;
    try {
      for (let i = 0; i < n; i++) await db.doc('classes/' + cur.code + '/files/' + id + '~' + i).set({ c: json.slice(i * CHUNK, (i + 1) * CHUNK) });
      const rec = { aid: a.id, uid, name: nameNow(), status: 'submitted', n, size: json.length, talks: talk.length, flags, at: Date.now() }; if (att) rec.attach = att;
      await db.doc('classes/' + cur.code + '/subs/' + id).set(rec);
      ctx.toast('Turned in. Your teacher can see it now.');
    } catch (e) { ctx.toast('Could not turn it in. Try again in a moment.', { err: true }); return { ok: false, note: 'Could not turn it in. Try again in a moment.' }; }
    if (view.open) view.draw(); return { ok: true, note: 'Turned in to “' + a.title + '”.' };
  }
  async function takeBack(a) { try { await db.doc('classes/' + cur.code + '/subs/' + subId(a.id, uid)).update({ status: 'working', at: Date.now() }); ctx.toast('Taken back. Turn it in again when it is ready.'); } catch (e) { ctx.toast('Could not take it back.', { err: true }); } view.draw(); }
  async function loadWork(code, sub) {
    const parts = []; for (let i = 0; i < (sub.n || 0); i++) { const s = await db.doc('classes/' + code + '/files/' + subId(sub.aid, sub.uid) + '~' + i).get(); if (!s.exists) throw new Error('missing'); parts.push(s.data().c); }
    return JSON.parse(parts.join(''));
  }
  async function openWork(sub, a) {
    if (!await askConfirm(ctx, 'It replaces what is open now. Save your own work first if you need it.', { title: 'Open ' + sub.name + '’s work?', ok: 'Open' })) return;
    try { const p = await loadWork(cur.code, sub); await ctx.loadProject(p, { quiet: true }); ctx.classHub.openSub = { code: cur.code, id: subId(sub.aid, sub.uid), name: sub.name, aid: sub.aid }; /* the review pack pins the teacher's comments to this piece of work */ ctx.closeModal(); if (a && a.studio) ctx.goStudio(a.studio); ctx.toast('Showing ' + sub.name + '’s work for “' + (a ? a.title : '') + '”.'); }
    catch (e) { ctx.toast('Could not open that work.', { err: true }); }
  }
  async function startAssignment(a) {
    ctx.closeModal();
    if (a.lesson && ctx.startLesson) ctx.startLesson(a.lesson); else ctx.goStudio(a.studio || 'world');
    try { const s = await db.doc('classes/' + cur.code + '/subs/' + subId(a.id, uid)).get(); if (!s.exists) await db.doc('classes/' + cur.code + '/subs/' + subId(a.id, uid)).set({ aid: a.id, uid, name: nameNow(), status: 'working', at: Date.now() }); } catch (e) { /* optional */ }
    ctx.toast('“' + a.title + '”: when it is ready, open Class and press Turn in.', { ms: 7000 });
  }


  /* ---------- requests to publish (O11 J): a student asks, the class teacher approves or sends back ---------- */
  // Nothing here hosts a page. It keeps the approval record that a publisher must check before it makes anything public.
  const rnd = n => { const a = new Uint8Array(n); crypto.getRandomValues(a); return Array.from(a, b => 'abcdefghjkmnpqrstuvwxyz23456789'[b % 31]).join(''); };
  const P = id => db.doc('classes/' + cur.code + '/pubs/' + id);
  const isTeacher = () => !!(cur && uid && cur.doc && cur.doc.teacher === uid);
  const pubsOf = async () => { try { const s = await db.collection('classes/' + cur.code + '/pubs').get(); return s.docs.map(d => d.data()).filter(Boolean).sort((a, b) => (b.at || 0) - (a.at || 0)); } catch (e) { return []; } };
  const publish = {
    isTeacher,
    async request(o = {}) {
      await connect(); if (!db || !uid || !cur || !o.hash) return null;
      const id = 'p' + Date.now().toString(36) + rnd(4);
      const rec = { id, requester: uid, name: nameNow(), cls: cur.code, title: String(o.title || 'Untitled').slice(0, 80), kind: String(o.kind || 'site').slice(0, 20), hash: String(o.hash).slice(0, 128), state: 'pending', approver: null, comment: '', at: Date.now(), decidedAt: null, slug: rnd(20) };
      try { await P(id).set(rec); } catch (e) { return null; }
      bus.emit('publish-state', rec); return { id, state: 'pending' };
    },
    async mine() { await connect(); if (!db || !uid || !cur) return []; return (await pubsOf()).filter(r => r.requester === uid); },
    async pending() { await connect(); if (!db || !isTeacher()) return []; return (await pubsOf()).filter(r => r.state === 'pending'); },
    async all() { await connect(); if (!db || !isTeacher()) return []; return pubsOf(); },
    async get(id) { await connect(); if (!db || !cur) return null; try { const s = await P(id).get(); return s.exists ? s.data() : null; } catch (e) { return null; } },
    async approve(id) {
      await connect(); if (!db || !isTeacher()) return false;
      try { const s = await P(id).get(); if (!s.exists) return false; const r = s.data(); if (!r.hash || r.state !== 'pending') return false;
        await P(id).update({ state: 'approved', approver: uid, decidedAt: Date.now(), comment: '' }); bus.emit('publish-state', { ...r, state: 'approved' }); return true; } catch (e) { return false; }
    },
    async sendBack(id, comment) {
      await connect(); if (!db || !isTeacher()) return false;
      try { await P(id).update({ state: 'sentback', approver: uid, decidedAt: Date.now(), comment: String(comment || '').slice(0, 400) }); bus.emit('publish-state', { id, state: 'sentback' }); return true; } catch (e) { return false; }
    },
    // the teacher can take any site down; the student can take their own down
    async unpublish(id) {
      await connect(); if (!db || !cur || !uid) return false;
      try { const s = await P(id).get(); if (!s.exists) return false; const r = s.data(); if (!isTeacher() && r.requester !== uid) return false;
        await P(id).update({ state: 'unpublished', decidedAt: Date.now() }); bus.emit('publish-state', { ...r, state: 'unpublished' }); return true; } catch (e) { return false; }
    },
    // an edit after approval: the version no longer matches, so it goes back to a draft that needs a new request
    async edited(id, hash) { const r = await publish.get(id); if (!r || r.requester !== uid || r.state !== 'approved' || r.hash === hash) return false; try { await P(id).update({ state: 'unpublished', decidedAt: Date.now(), comment: 'Edited after approval. Ask again to publish the new version.' }); return true; } catch (e) { return false; } },
    // true only with a full approval record for exactly this version
    isApproved: (r, hash) => !!(r && r.state === 'approved' && r.approver && r.decidedAt && r.hash && r.hash === hash),
  };
  const PUB_ST = { pending: 'Waiting', approved: 'Approved', sentback: 'Sent back', unpublished: 'Not public' };

  /* ---------- the Class Hub window ---------- */
  const view = { open: false, tab: 'work', sel: null };
  const subsOf = async code => { try { const s = await db.collection('classes/' + code + '/subs').get(); return s.docs.map(d => d.data()).filter(Boolean); } catch (e) { return []; } };
  const membersOf = async code => { try { const s = await db.collection('classes/' + code + '/members').get(); return s.docs.map(d => ({ uid: d.id, ...d.data() })); } catch (e) { return []; } };
  const liveOf = async code => { try { const s = await db.collection('classes/' + code + '/live').get(); return s.docs.map(d => ({ uid: d.id, ...d.data() })); } catch (e) { return []; } };
  let liveRefresh = 0;
  view.show = async () => { await connect(); view.open = true; view.draw(); };
  view.close = () => { view.open = false; clearInterval(liveRefresh); ctx.closeModal(); };
  view.draw = async () => {
    if (!view.open) return; clearInterval(liveRefresh);
    const body = h('div', { class: 'ch' }, h('h3', null, 'Class Hub'));
    const foot = h('div', { class: 'btns mp-foot' }, h('button', { onclick: view.close }, 'Close'));
    if (!db || !uid) { body.append(h('p', null, 'Classes work when you open this page signed in. Your work is still saved on this device.'), foot); return show(body); }
    if (!cur) {
      const nm = h('input', { type: 'text', placeholder: 'Class name, for example 7B Media Arts', maxLength: 40, 'aria-label': 'New class name' });
      const code = h('input', { type: 'text', class: 'mp-code-in', placeholder: 'CLASS CODE', maxLength: 8, 'aria-label': 'Class code', oninput: e => { e.target.value = clean(e.target.value); }, onkeydown: e => { if (e.key === 'Enter') joinClass(code.value); } });
      const mine = ls.get();
      body.append(h('p', null, 'Join your class with the code your teacher gives you, or start a class to set work in any studio.'),
        h('h5', null, 'Join a class'), h('div', { class: 'row' }, code, h('button', { class: 'primary', onclick: () => joinClass(code.value) }, 'Join')),
        mine.length ? h('h5', null, 'My classes') : null, mine.length ? h('div', { class: 'mp-list' }, ...mine.map(x => h('div', { class: 'mp-item' }, h('span', { class: 'mp-name' }, x.name || x.code), h('span', { class: 'mp-small' }, x.code + (x.role === 'teacher' ? ' · teacher' : '')), h('button', { onclick: () => open(x.code) }, 'Open')))) : null,
        h('h5', null, 'I am a teacher'), h('div', { class: 'row' }, nm, h('button', { onclick: () => createClass(nm.value.trim()) }, 'Start a class')), foot);
      return show(body);
    }
    const d = cur.doc, assigns = Object.values(d.assigns || {}).filter(Boolean).sort((a, b) => a.at - b.at);
    body.append(h('div', { class: 'ch-top' }, h('b', null, d.name), h('span', { class: 'mp-code' }, cur.code), h('button', { onclick: async e => { try { await navigator.clipboard.writeText(cur.code); e.target.textContent = 'Copied'; } catch (x) { e.target.textContent = cur.code; } } }, 'Copy code'),
      h('button', { onclick: () => { leaveView(); view.draw(); } }, 'Switch class')));
    if (cur.role === 'student') {
      const subs = (await subsOf(cur.code)).filter(s => s.uid === uid);
      body.append(h('p', { class: 'hint' }, 'Teacher: ' + (d.teacherName || 'your teacher') + '. Your teacher can see which studio you are in while this class is open.'));
      if (!assigns.length) body.append(h('p', null, 'No work set yet.'));
      assigns.forEach(a => { const s = subs.find(x => x.aid === a.id); const st = s ? s.status : 'new';
        body.append(h('div', { class: 'ch-card' }, h('div', { class: 'ch-row' }, h('b', null, a.title), h('span', { class: 'ch-tag' }, studioName(a.studio)), h('span', { class: 'ch-st ' + st }, { new: 'Not started', working: 'Working', submitted: 'Turned in', returned: 'Returned' }[st])),
          a.notes ? (ctx.rich ? (() => { const d = h('div', { class: 'ch-notes rt-read' }); d.innerHTML = ctx.rich.toHtml(a.notes, { xhtml: true, link: (href, inner) => inner }); return d; })() : h('p', null, a.notes)) : null, a.lesson ? h('p', { class: 'hint' }, 'Starts with the lesson “' + ((LESSONS.find(l => l.id === a.lesson) || {}).title || a.lesson) + '”.') : null,
          s && s.feedback ? h('p', { class: 'ch-fb' }, h('b', null, 'Feedback: '), s.feedback) : null,
          h('div', { class: 'btns' }, h('button', { onclick: () => startAssignment(a) }, st === 'new' ? 'Start' : 'Go to ' + studioName(a.studio)),
            st === 'submitted' ? h('button', { onclick: () => takeBack(a) }, 'Take back') : h('button', { class: 'primary', onclick: () => turnIn(a) }, st === 'returned' ? 'Turn in again' : 'Turn in'), st !== 'submitted' ? h('button', { class: 'ai', 'data-ai': 'critique', 'data-ai-arg': a.studio || '', title: 'Claude reads your project and gives feedback before your teacher sees it' }, 'Check before you turn in') : null))); });
      body.append(h('div', { class: 'btns mp-foot' }, h('button', { onclick: () => { forget(cur.code); leaveView(); view.draw(); } }, 'Leave class'), h('button', { onclick: view.close }, 'Close')));
      return show(body);
    }
    // teacher
    const tabs = h('div', { class: 'sh-tabs', role: 'tablist' }, ...[['work', 'Assignments'], ['live', 'Live view'], ['pubs', 'Publish requests'], ['new', 'New assignment']].map(([id, t]) => h('button', { role: 'tab', 'aria-selected': String(view.tab === id), class: view.tab === id ? 'on' : '', onclick: () => { view.tab = id; view.sel = null; view.draw(); } }, t)));
    body.append(tabs); const pane = h('div', { class: 'ch-pane' }); body.append(pane, foot);
    if (view.tab === 'new') {
      const t = h('input', { type: 'text', placeholder: 'Title, for example My first animated short', maxLength: 60, 'aria-label': 'Title' });
      const st = h('select', { 'aria-label': 'Studio' }, ...STUDIOS.map(([id, n]) => h('option', { value: id }, n)));
      const le = h('select', { 'aria-label': 'Start with a lesson' }, h('option', { value: '' }, 'No lesson'), ...LESSONS.map(l => h('option', { value: l.id }, l.title)));
      le.onchange = () => { const L = LESSONS.find(l => l.id === le.value); if (L) { st.value = L.studio || 'world'; if (!t.value) t.value = L.title; } };
      const nt = h('textarea', { rows: 3, placeholder: 'What to make and how it will be checked', 'aria-label': 'Notes' });
      pane.append(h('div', { class: 'ch-form' }, h('label', null, 'Title', t), h('label', null, 'Studio', st), h('label', null, 'Start with a lesson (optional)', le), h('label', null, 'Notes', nt), ctx.rich ? ctx.rich.formatButton(nt, { label: 'Assignment notes' }) : null,
        h('div', { class: 'btns' }, h('button', { class: 'primary', onclick: async () => { if (!t.value.trim()) return t.focus(); const id = 'a' + Date.now().toString(36); const a = { id, title: t.value.trim(), studio: st.value, lesson: le.value || null, notes: nt.value.trim(), at: Date.now() };
          const nd = { ...(cur.doc.assigns || {}), [id]: a }; try { await C(cur.code).update({ assigns: nd }); } catch (e) { return ctx.toast('Could not save the assignment.', { err: true }); } cur.doc.assigns = { ...(cur.doc.assigns || {}), [id]: a }; view.tab = 'work'; view.draw(); ctx.toast('Assigned to ' + cur.doc.name + '.'); } }, 'Assign'))));
      return show(body);
    }
    const [members, subs] = await Promise.all([membersOf(cur.code), subsOf(cur.code)]);
    if (view.tab === 'pubs') {
      const list = await publish.all();
      pane.append(h('p', { class: 'hint' }, 'Students ask here before a site can have a public link. Open the work to check it first. You can take a site down at any time.'));
      if (!list.length) pane.append(h('p', null, 'No requests yet.'));
      list.forEach(r => { const act = async (fn, msg) => { const ok = await fn(); ctx.toast(ok ? msg : 'That did not save. Try again.', ok ? undefined : { err: true }); view.draw(); };
        pane.append(h('div', { class: 'ch-card' }, h('div', { class: 'ch-row' }, h('b', null, r.title || 'Untitled'), h('span', { class: 'ch-tag' }, r.name || 'Student'), h('span', { class: 'ch-st ' + (r.state === 'approved' ? 'returned' : r.state === 'pending' ? 'submitted' : 'working') }, PUB_ST[r.state] || r.state), h('span', { class: 'mp-small' }, ago(r.at))),
          r.comment ? h('p', { class: 'ch-fb' }, h('b', null, 'Note: '), r.comment) : null,
          h('div', { class: 'btns' },
            r.state === 'pending' ? h('button', { class: 'primary', onclick: () => act(() => publish.approve(r.id), 'Approved.') }, 'Approve') : null,
            r.state === 'pending' || r.state === 'approved' ? h('button', { onclick: async () => { const c = await askPrompt(ctx, 'Send back to ' + (r.name || 'the student'), { label: 'What should change?', multiline: true, maxLength: 400, ok: 'Send back' }); if (c == null) return; act(() => publish.sendBack(r.id, c), 'Sent back.'); } }, 'Send back') : null,
            r.state === 'approved' ? h('button', { onclick: () => act(() => publish.unpublish(r.id), 'Taken down.') }, 'Unpublish') : null))); });
      return show(body);
    }
    if (view.tab === 'live') {
      const grid = h('div', { class: 'ch-live' }); pane.append(h('p', { class: 'hint' }, members.length + ' students. Pictures update about every 20 seconds while a student has the class open.'), grid);
      const fill = async () => { const lv = await liveOf(cur.code); grid.replaceChildren(...(members.length ? members : [{ name: 'No students yet', uid: '' }]).map(m => { const l = lv.find(x => x.uid === m.uid); const on = l && Date.now() - l.at < 60000;
        return h('div', { class: 'ch-kid' + (on ? ' on' : '') }, l && l.thumb ? h('img', { src: l.thumb, alt: (m.name || 'Student') + '’s screen' }) : h('div', { class: 'ch-blank' }), h('b', null, m.name || 'Student'), h('span', null, on ? studioName(l.pg) + (l.playing ? ' · playing' : '') : l ? 'away · ' + ago(l.at) : 'not seen yet')); })); };
      fill(); liveRefresh = setInterval(() => { if (view.open && view.tab === 'live') fill(); }, 10000);
      return show(body);
    }
    if (!assigns.length) pane.append(h('p', null, 'No assignments yet. Make one under New assignment.'));
    assigns.forEach(a => {
      const ss = subs.filter(s => s.aid === a.id), done = ss.filter(s => s.status !== 'working').length, total = Math.max(members.length, ss.length);
      const card = h('div', { class: 'ch-card' }, h('div', { class: 'ch-row' }, h('b', null, a.title), h('span', { class: 'ch-tag' }, studioName(a.studio)), h('span', { class: 'mp-small' }, done + ' of ' + total + ' turned in'),
        h('button', { onclick: () => { view.sel = view.sel === a.id ? null : a.id; view.draw(); } }, view.sel === a.id ? 'Hide' : 'Review'),
        h('button', { title: 'Remove this assignment', onclick: async () => { if (!await askConfirm(ctx, 'Turned-in work stays saved.', { title: 'Remove “' + a.title + '”?', ok: 'Remove', danger: true })) return; const nd = { ...(cur.doc.assigns || {}) }; delete nd[a.id]; await C(cur.code).update({ assigns: nd }); cur.doc.assigns = nd; view.draw(); } }, 'Remove')),
        h('div', { class: 'ch-bar', role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': total, 'aria-valuenow': done }, h('i', { style: 'width:' + (total ? Math.round(done / total * 100) : 0) + '%' })));
      if (view.sel === a.id) {
        const rows = members.map(m => ss.find(s => s.uid === m.uid) || { uid: m.uid, name: m.name, status: 'new' }); ss.forEach(s => { if (!rows.find(r => r.uid === s.uid)) rows.push(s); });
        rows.forEach(s => { const fb = h('textarea', { rows: 2, placeholder: 'Feedback for ' + s.name, 'aria-label': 'Feedback for ' + s.name }, s.feedback || '');
          card.append(h('div', { class: 'ch-sub' }, h('div', { class: 'ch-row' }, h('b', null, s.name || 'Student'), h('span', { class: 'ch-st ' + s.status }, { new: 'Not started', working: 'Working', submitted: 'Turned in', returned: 'Returned' }[s.status]),
            s.flags ? h('span', { class: 'ch-flag', title: 'AI character chats with something to check' }, '⚑ ' + s.flags + ' chat' + (s.flags > 1 ? 's' : '') + ' to check') : null,
            s.n ? h('button', { onclick: () => openWork(s, a) }, 'Open work') : null, s.n && s.talks ? h('button', { onclick: () => showTalks(s) }, 'AI chats (' + s.talks + ')') : null),
            s.status === 'new' ? null : h('div', { class: 'ch-row' }, fb, h('button', { class: 'primary', onclick: async () => { await db.doc('classes/' + cur.code + '/subs/' + subId(a.id, s.uid)).update({ feedback: fb.value.trim(), status: 'returned', at: Date.now() }); ctx.toast('Returned to ' + s.name + '.'); view.draw(); } }, 'Return')))); });
      }
      pane.append(card);
    });
    return show(body);
  };
  async function showTalks(sub) {
    let p; try { p = await loadWork(cur.code, sub); } catch (e) { return ctx.toast('Could not open those chats.', { err: true }); }
    const log = ((p.plus && p.plus.talkLog) || []).slice().sort((a, b) => (b.flagged ? 1 : 0) - (a.flagged ? 1 : 0));
    const back = h('button', { onclick: () => view.draw() }, 'Back');
    show(h('div', { class: 'ch' }, h('h3', null, sub.name + ': AI character chats'), h('p', { class: 'hint' }, 'Flagged lines are on top. A flag means a word list matched, not that something is wrong.'),
      h('div', { class: 'ch-talks' }, ...(log.length ? log.map(t => h('div', { class: 'ch-talk' + (t.flagged ? ' flag' : '') }, h('span', { class: 'mp-small' }, (t.char || 'Character') + ' · ' + (t.where || '')), h('p', null, h('b', null, sub.name + ': '), t.q), h('p', null, h('b', null, (t.char || 'Character') + ': '), t.a))) : [h('p', null, 'No chats.')])), h('div', { class: 'btns mp-foot' }, back)));
  }
  function show(node) { if (!view.open) return; ctx.modal(node); }

  /* ---------- the Class button on every studio's tab bar (the 3D world's too) ---------- */
  const label = () => (cur ? 'Class · ' + (cur.doc.name || cur.code).slice(0, 14) : 'Class');
  plus.addStudioButton({ id: 'class', label: 'Class', title: 'Class Hub: assignments, turn in, feedback', onclick: () => view.show(), render: el => { el.textContent = label(); el.classList.toggle('on', !!cur); } });
  bus.on('class-state', () => plus.refreshButtons());
  bus.on('plus-buttons', () => plus.refreshButtons());

  // pick the last class back up
  (async () => { const last = ls.get()[0]; if (!last) return; await connect(); if (!db || !uid) return; for (let i = 0; i < 100 && ctx.booting !== false; i++) await new Promise(r => setTimeout(r, 100));
    try { const s = await C(last.code).get(); if (s.exists) { const d = s.data(); cur = { code: last.code, role: d.teacher === uid ? 'teacher' : 'student', doc: d }; unsubClass = C(last.code).onSnapshot(x => { if (cur && x.exists) { cur.doc = x.data(); if (view.open && view.tab !== 'new' && view.tab !== 'pubs') view.draw(); } }, () => {}); startLive(); plus.refreshButtons(); bus.emit('class-state'); } } catch (e) { /* offline */ } })();
  ctx.classHub = { open: () => view.show(), get current() { return cur; }, get db() { return db; }, get uid() { return uid; }, subId, openSub: null, publish,
    // for the Post-Production area: the assignments this student can turn in to, and a way to turn in with a title, format, tags and a note
    tasks() { if (!cur || cur.role !== 'student') return []; return Object.values(cur.doc.assigns || {}).filter(Boolean).sort((a, b) => a.at - b.at).map(a => ({ id: a.id, title: a.title, meta: (a.studio ? a.studio : 'any studio') + ' · ' + (cur.doc.name || 'Class'), studio: a.studio || null, due: a.due || null, brief: a.notes || '' })); },
    async attach(taskId, o = {}) { if (!cur || cur.role !== 'student') return { ok: false, note: 'Join a class to turn work in.' }; const a = (cur.doc.assigns || {})[taskId]; if (!a) return { ok: false, note: 'That assignment is no longer set.' }; return turnIn(a, o); } };
}
