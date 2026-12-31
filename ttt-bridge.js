/* Nexus Studio hosting bridge (TTT Prototype Suite), 14 Dec 2026.
   Nexus Studio was written as a claude.ai artifact, so every cloud feature goes through window.claude.use(name).
   This file supplies that same window.claude.use, backed by the shared PFLX Supabase project:
     db        -> nexus-api /v1/db (documents in nexus.docs), live updates by polling + Realtime pings
     room      -> Supabase Realtime channels (broadcast + presence)
     user      -> the signed-in PFLX player
     sample    -> nexus-api /v1/sample (AI helpers; off until the server has an AI key)
     downloads -> a chooser: Download to this device, or Send to PFLX (saved as a Nexus creation)
   It also adds the PFLX sign-in and a "Send to PFLX" choice on every other export the studios make.
   Load it as a classic script BEFORE main.js. No secrets live here: the publishable key is public by design. */
(function () {
  'use strict';
  var CFG = Object.assign({
    supabaseUrl: 'https://hyxiagexyptzvetqjmnj.supabase.co',
    publishableKey: 'sb_publishable_BtN0DbvxdMjshCpuc7mS_g_izfzJJ5j',
    app: 'nexus',
    pflxUrl: 'https://prototypeflx.com'
  }, window.NEXUS_BRIDGE_CONFIG || {});
  var API = CFG.supabaseUrl + '/functions/v1/nexus-api';
  var TK = 'nexus.pflx.token', PK = 'nexus.pflx.player', OFF = 'nexus.pflx.offline';
  // "Keep me signed in": the pass lives in localStorage (survives closing the browser, 30 days)
  // when ticked, otherwise in sessionStorage (gone when the tab or browser closes).
  var KEEP = 'nexus.pflx.keep';
  function keepOn() { try { return localStorage.getItem(KEEP) !== '0'; } catch (e) { return true; } }
  var ls = {
    get: function (k) { try { var v = localStorage.getItem(k); if (v == null) v = sessionStorage.getItem(k); return v; } catch (e) { return null; } },
    set: function (k, v) {
      try { localStorage.removeItem(k); sessionStorage.removeItem(k); } catch (e) { /* private mode */ }
      if (v == null) return;
      try { (keepOn() || k === OFF ? localStorage : sessionStorage).setItem(k, v); } catch (e) { /* private mode */ }
    }
  };
  var token = ls.get(TK), player = null, statusText = '', beforeSignOut = null;
  try { player = JSON.parse(ls.get(PK) || 'null'); } catch (e) { player = null; }

  /* ---------- tiny DOM helper + styles ---------- */
  function el(tag, attrs) {
    var n = document.createElement(tag), kids = [].slice.call(arguments, 2);
    Object.keys(attrs || {}).forEach(function (k) {
      if (k === 'style') n.style.cssText = attrs[k];
      else if (k.slice(0, 2) === 'on') n.addEventListener(k.slice(2), attrs[k]);
      else if (k === 'text') n.textContent = attrs[k];
      else n.setAttribute(k, attrs[k]);
    });
    kids.forEach(function (c) { if (c != null) n.append(c); });
    return n;
  }
  var css = '.ttb-scrim{position:fixed;inset:0;z-index:2147483000;background:var(--scrim,rgba(20,21,24,.45));display:grid;place-items:center;font-family:var(--f-body,system-ui,sans-serif)}' +
    '.ttb-card{width:min(380px,calc(100vw - 32px));background:var(--s1,#fff);color:var(--tx,#17181b);border:1px solid var(--line,#e1e1e5);border-radius:var(--r3,10px);box-shadow:var(--shadow,0 6px 20px rgba(0,0,0,.15));padding:24px;display:grid;gap:12px}' +
    '.ttb-card h2{margin:0;font-size:var(--t-xl,20px);font-weight:600}.ttb-card p{margin:0;color:var(--dim,#575b65);font-size:var(--t-md,13px);line-height:1.45}' +
    '.ttb-card label{display:grid;gap:4px;font-size:var(--t-sm,12px);color:var(--dim,#575b65)}.ttb-card label.ttb-keep{display:flex;align-items:center;gap:8px;cursor:pointer;min-height:32px}.ttb-card label.ttb-keep input{width:18px;height:18px;margin:0;accent-color:var(--accent,#3de0ff)}' +
    '.ttb-card select{font:inherit;font-size:var(--t-md,13px);padding:8px 10px;border:1px solid var(--line2,#c3c5cb);border-radius:var(--r2,6px);background:var(--s2,#f6f6f7);color:inherit;max-width:100%}.ttb-card input{font:inherit;font-size:var(--t-lg,15px);padding:8px 10px;border:1px solid var(--line2,#c3c5cb);border-radius:var(--r2,6px);background:var(--s2,#f6f6f7);color:inherit}' +
    '.ttb-card input:focus-visible,.ttb-btn:focus-visible{outline:2px solid var(--ac,#2563eb);outline-offset:2px}' +
    '.ttb-row{display:flex;gap:8px;flex-wrap:wrap;justify-content:flex-end}' +
    '.ttb-btn{font:inherit;font-size:var(--t-md,13px);padding:8px 14px;border-radius:var(--r2,6px);border:1px solid var(--line2,#c3c5cb);background:var(--s2,#f6f6f7);color:inherit;cursor:pointer}' +
    '.ttb-btn.pri{background:var(--ac,#2563eb);border-color:var(--ac,#2563eb);color:var(--ac-ink,#fff)}.ttb-btn[disabled]{opacity:.55;cursor:default}' +
    '.ttb-err{color:var(--bad,#cf3046)!important}.ttb-link{background:none;border:0;padding:0;color:var(--ac,#2563eb);cursor:pointer;font:inherit;font-size:var(--t-sm,12px);justify-self:start}' +
    '.ttb-chip{position:fixed;right:12px;bottom:12px;z-index:2147482000;font:12px var(--f-body,system-ui,sans-serif);background:var(--s1,#fff);color:var(--dim,#575b65);border:1px solid var(--line,#e1e1e5);border-radius:99px;padding:4px 10px;box-shadow:var(--shadow,0 4px 12px rgba(0,0,0,.12));cursor:pointer}';
  function addCss() { if (!document.getElementById('ttb-css')) document.head.append(el('style', { id: 'ttb-css' }, css)); }

  /* ---------- API ---------- */
  function api(path, body) {
    var h = { 'content-type': 'application/json', apikey: CFG.publishableKey };
    if (token) h['x-pflx-token'] = token;
    return fetch(API + path, { method: 'POST', headers: h, body: JSON.stringify(body || {}) }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) {
        if (r.status === 401 && path !== '/v1/login') { signOut(true); }
        if (!r.ok || j.error) { var e = new Error(j.error || ('HTTP ' + r.status)); e.status = r.status; throw e; }
        return j;
      });
    });
  }

  /* ---------- sign-in ---------- */
  var ready, resolveReady;
  ready = new Promise(function (res) { resolveReady = res; });
  function setSession(t, p) { token = t; player = p; ls.set(TK, t); ls.set(PK, p ? JSON.stringify(p) : null); ls.set(OFF, null); chip(); }
  function signOut(expired) {
    token = null; player = null; ls.set(TK, null); ls.set(PK, null);
    chip(); if (expired) showSignIn('Your sign-in ran out. Sign in again to keep saving to PFLX.');
  }
  function showSignIn(note) {
    addCss();
    if (document.querySelector('.ttb-scrim[data-k="login"]')) return;
    var who = el('input', { autocomplete: 'username', placeholder: 'Your PFLX brand name or email', autocapitalize: 'none', spellcheck: 'false', required: '' });
    var pin = el('input', { type: 'password', inputmode: 'numeric', autocomplete: 'current-password', placeholder: 'PIN', required: '' });
    var keep = el('input', { type: 'checkbox', id: 'ttb-keep' }); keep.checked = keepOn();
    var msg = el('p', { 'aria-live': 'polite' }, note || 'Sign in with your PFLX brand name or email and your PIN.');
    var go = el('button', { class: 'ttb-btn pri', type: 'submit' }, 'Sign in');
    var skip = el('button', { class: 'ttb-link', type: 'button', onclick: function () { ls.set(OFF, '1'); close(); resolveReady(); } }, 'Use without signing in (nothing is shared or sent to PFLX)');
    var form = el('form', { class: 'ttb-card', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'ttb-h' },
      el('h2', { id: 'ttb-h' }, 'Sign in to Nexus Studio'), msg,
      el('label', null, 'Brand name or email', who), el('label', null, 'PIN', pin),
      el('label', { class: 'ttb-keep', for: 'ttb-keep' }, keep, el('span', null, 'Keep me signed in on this device')),
      el('div', { class: 'ttb-row' }, go), skip);
    var scrim = el('div', { class: 'ttb-scrim', 'data-k': 'login' }, form);
    function close() { scrim.remove(); }
    form.addEventListener('submit', function (e) {
      e.preventDefault(); try { localStorage.setItem(KEEP, keep.checked ? '1' : '0'); } catch (x) { /* */ } go.disabled = true; msg.className = ''; msg.textContent = 'Signing in…';
      api('/v1/login', { who: who.value.trim(), pin: pin.value.trim() }).then(function (j) {
        if (!j.ok || !j.token) throw new Error(j.error || 'no_token');
        setSession(j.token, j.player ? { id: j.player.id, name: j.player.brand || j.player.name || 'Player', host: !!j.player.host } : null);
        return api('/v1/me').then(function (m) { setSession(token, { id: m.player.id, name: m.player.brand || m.player.name, host: !!m.player.host }); });
      }).then(function () { close(); resolveReady(); try { window.dispatchEvent(new Event('nexus-signin')); } catch (e) { /* */ } }).catch(function (err) {
        go.disabled = false; msg.className = 'ttb-err';
        var s = String(err && err.message || '');
        msg.textContent = /locked|too_many|429/i.test(s) ? 'Too many tries. Wait a few minutes, then try again.'
          : /bad|invalid|wrong|not_found|401|403/i.test(s) ? 'That brand name or email and PIN did not match. Check both and try again.'
          : 'Could not reach PFLX. Check your connection and try again.';
        pin.select();
      });
    });
    (document.body || document.documentElement).append(scrim);
    setTimeout(function () { who.focus(); }, 0);
  }
  function chip() {
    if (!document.body) return;
    var c = document.querySelector('.ttb-chip');
    if (!c) { addCss(); c = el('button', { class: 'ttb-chip', type: 'button' }); document.body.append(c);
      c.addEventListener('click', function () { if (player) { if (confirm('Sign out of ' + player.name + '? Your work is saved to your account first.')) { c.textContent = 'Saving…'; Promise.resolve(beforeSignOut && beforeSignOut()).catch(function () {}).then(function () { signOut(false); location.reload(); }); } } else showSignIn(); }); }
    c.textContent = player ? 'PFLX: ' + player.name + (statusText ? ' · ' + statusText : '') : 'Not signed in';
    c.title = player ? 'Signed in to PFLX. Click to sign out.' : 'Sign in to share and send work to PFLX';
  }
  function boot() {
    chip();
    if (token && player) { api('/v1/me').then(function (m) { setSession(token, { id: m.player.id, name: m.player.brand || m.player.name, host: !!m.player.host }); resolveReady(); }, function (e) { if (e.status !== 401) resolveReady(); }); }
    else if (ls.get(OFF)) resolveReady();
    else showSignIn();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
  // never hold the app forever: after 1.5 s it starts, and cloud calls wait for sign-in on their own
  var started = Promise.race([ready, new Promise(function (r) { setTimeout(r, 1500); })]);
  function needPlayer() { return ready.then(function () { if (!token) { var e = new Error('Sign in to PFLX to use this.'); e.code = 'unauthenticated'; throw e; } }); }

  /* ---------- Realtime (lazy) ---------- */
  var rtP = null;
  function rt() {
    if (!rtP) rtP = new Promise(function (res, rej) {
      if (window.supabase && window.supabase.createClient) return res(window.supabase);
      var sc = document.createElement('script'); sc.src = CFG.supabaseJs || 'vendor/supabase/supabase.js';
      sc.onload = function () { window.supabase ? res(window.supabase) : rej(new Error('realtime library missing')); };
      sc.onerror = function () { rej(new Error('realtime library did not load')); };
      document.head.append(sc);
    }).then(function (m) {
      return m.createClient(CFG.supabaseUrl, CFG.publishableKey, { auth: { persistSession: false, autoRefreshToken: false } });
    }).catch(function (e) { rtP = null; throw e; });
    return rtP;
  }
  // one shared channel that tells other tabs "path P changed" so snapshot listeners refetch at once
  var pingCh = null, pingFns = new Set();
  function pings() {
    if (pingCh) return pingCh;
    pingCh = rt().then(function (c) {
      var ch = c.channel('nexus-db', { config: { broadcast: { self: false } } });
      ch.on('broadcast', { event: 'w' }, function (m) { var p = m && m.payload && m.payload.p; if (p) pingFns.forEach(function (f) { f(p); }); });
      ch.subscribe(); return ch;
    }).catch(function () { pingCh = null; return null; });
    return pingCh;
  }
  function pingWrite(path) { pingFns.forEach(function (f) { f(path); }); pings().then(function (ch) { ch && ch.send({ type: 'broadcast', event: 'w', payload: { p: path } }); }); }

  /* ---------- db ---------- */
  function docSnap(path, r) {
    var d = r && r.exists ? r.data : undefined;
    return { id: path.split('/').pop(), ref: makeDoc(path), exists: !!(r && r.exists), metadata: { hasPendingWrites: false, fromCache: false },
      data: function () { return d === undefined ? undefined : JSON.parse(JSON.stringify(d)); }, get: function (f) { return d ? d[f] : undefined; } };
  }
  function querySnap(base, docs) {
    var list = docs.map(function (r) { return docSnap(base + '/' + r.id, r); });
    return { docs: list, size: list.length, empty: !list.length, forEach: function (f) { list.forEach(f); } };
  }
  function watch(path, fetcher, cb, onErr) {
    var last = null, stop = false, timer = null, busy = false, again = false;
    function run() {
      if (stop) return; if (busy) { again = true; return; } busy = true;
      fetcher().then(function (res) {
        var sig = JSON.stringify(res.sig); if (!stop && sig !== last) { last = sig; try { cb(res.snap); } catch (e) { console.error(e); } }
      }, function (e) { if (!stop && onErr) try { onErr(e); } catch (x) { /* */ } }).then(function () {
        busy = false; if (again) { again = false; run(); }
      });
    }
    function sched() { clearTimeout(timer); timer = setTimeout(function () { run(); sched(); }, document.hidden ? 15000 : 4000); }
    function onPing(p) { if (p === path || p.indexOf(path + '/') === 0 || path.indexOf(p + '/') === 0) run(); }
    pingFns.add(onPing); pings(); run(); sched();
    return function () { stop = true; clearTimeout(timer); pingFns.delete(onPing); };
  }
  function makeDoc(path) {
    return {
      id: path.split('/').pop(), path: path,
      get: function () { return needPlayer().then(function () { return api('/v1/db', { op: 'get', path: path }); }).then(function (r) { return docSnap(path, r); }); },
      set: function (data, opt) { return needPlayer().then(function () { return api('/v1/db', { op: 'set', path: path, data: data, merge: !!(opt && opt.merge) }); }).then(function () { pingWrite(path); }); },
      update: function (data) { return needPlayer().then(function () { return api('/v1/db', { op: 'update', path: path, data: data }); }).then(function () { pingWrite(path); }); },
      delete: function () { return needPlayer().then(function () { return api('/v1/db', { op: 'delete', path: path }); }).then(function () { pingWrite(path); }); },
      collection: function (sub) { return makeCol(path + '/' + sub); },
      onSnapshot: function (cb, onErr) {
        return watch(path, function () { return needPlayer().then(function () { return api('/v1/db', { op: 'get', path: path }); }).then(function (r) { return { sig: [r.exists, r.updatedAt, r.exists ? r.data : null], snap: docSnap(path, r) }; }); }, cb, onErr);
      }
    };
  }
  function makeCol(path) {
    return {
      id: path.split('/').pop(), path: path,
      doc: function (id) { return makeDoc(path + '/' + (id || Math.random().toString(36).slice(2, 12))); },
      get: function () { return needPlayer().then(function () { return api('/v1/db', { op: 'list', path: path }); }).then(function (r) { return querySnap(path, r.docs || []); }); },
      add: function (data) { return needPlayer().then(function () { return api('/v1/db', { op: 'add', path: path, data: data }); }).then(function (r) { pingWrite(r.path); return makeDoc(r.path); }); },
      onSnapshot: function (cb, onErr) {
        return watch(path, function () { return needPlayer().then(function () { return api('/v1/db', { op: 'list', path: path }); }).then(function (r) { var d = r.docs || []; return { sig: d.map(function (x) { return [x.id, x.updatedAt]; }), snap: querySnap(path, d) }; }); }, cb, onErr);
      }
    };
  }
  var dbApi = { doc: makeDoc, collection: makeCol };

  /* ---------- room ---------- */
  var tabPeer = 't' + Math.random().toString(36).slice(2, 10);
  function joinRoom(name) {
    return needPlayer().then(rt).then(function (c) {
      var peer = tabPeer + '-' + Math.random().toString(36).slice(2, 6), mine = {}, peerFns = [], dead = false;
      var ch = c.channel('nexus-room:' + name, { config: { broadcast: { self: false, ack: false }, presence: { key: peer } } });
      function peers() {
        var st = ch.presenceState(), out = [];
        Object.keys(st).forEach(function (k) {
          var m = st[k] && st[k][st[k].length - 1]; if (!m) return;
          var pres = Object.assign({}, m.p || {});
          out.push({ peer: k, presence: pres, by: m.by || null, sameTab: k === peer, isMe: k === peer, kind: 'peer' });
        });
        return out;
      }
      function firePeers(joined) { var list = peers(); peerFns.forEach(function (f) { try { f.fn({ peers: list, joined: joined || [] }); } catch (e) { console.error(e); } }); }
      ch.on('presence', { event: 'sync' }, function () { firePeers(); });
      ch.on('presence', { event: 'join' }, function (x) { firePeers((x.newPresences || []).map(function () { return x.key; })); });
      var room = {
        id: name,
        on: function (topic, fn, onDead) {
          var live = true;
          ch.on('broadcast', { event: 't:' + topic }, function (m) { if (!live) return; var p = m.payload || {}; try { fn({ data: p.d, peer: p.peer, by: p.by, sameTab: String(p.peer || '').indexOf(tabPeer) === 0 }); } catch (e) { console.error(e); } });
          if (onDead) peerFns.push({ fn: function () {}, dead: onDead });
          return function () { live = false; };
        },
        onPeers: function (fn, onDead) { var o = { fn: fn, dead: onDead }; peerFns.push(o); setTimeout(function () { try { fn({ peers: peers(), joined: [] }); } catch (e) { /* */ } }, 0); return function () { peerFns = peerFns.filter(function (x) { return x !== o; }); }; },
        presence: function (obj) { mine = obj || {}; return ch.track({ p: mine, by: player && player.id }).then(function () {}); },
        emit: function (topic, data) {
          var payload = { d: data, peer: peer, by: player && player.id };
          if (JSON.stringify(payload).length > 240000) return Promise.reject(new Error('message too large'));
          return ch.send({ type: 'broadcast', event: 't:' + topic, payload: payload }).then(function (r) { if (r !== 'ok') throw new Error('not sent: ' + r); });
        },
        leave: function () { dead = true; return c.removeChannel(ch).then(function () {}, function () {}); }
      };
      return new Promise(function (res, rej) {
        var settled = false;
        ch.subscribe(function (status) {
          if (status === 'SUBSCRIBED' && !settled) { settled = true; ch.track({ p: mine, by: player && player.id }); res(room); }
          else if ((status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED')) {
            if (!settled) { settled = true; rej(new Error('room ' + status)); }
            else if (!dead) peerFns.forEach(function (f) { try { f.dead && f.dead(); } catch (e) { /* */ } });
          }
        });
      });
    });
  }
  var roomApi = { join: joinRoom, presence: function () { return Promise.resolve(); } };

  /* ---------- user ---------- */
  var userApi = {
    id: function () { return ready.then(function () { return player ? player.id : null; }); },
    profiles: function (ids) { return needPlayer().then(function () { return api('/v1/profiles', { ids: ids || [] }); }).then(function (r) { return r.profiles || {}; }); }
  };

  /* ---------- sample (AI helpers) ---------- */
  function sampleFn(prompt, opts) {
    var p = typeof prompt === 'string' ? prompt : (prompt && (prompt.prompt || JSON.stringify(prompt))) || '';
    return needPlayer().then(function () { return api('/v1/sample', { prompt: p, system: opts && opts.system }); });
  }

  /* ---------- Send to PFLX ---------- */
  var KINDS = { png: 'image', jpg: 'image', jpeg: 'image', gif: 'image', webp: 'image', svg: 'image', mp4: 'video', mov: 'video', webm: 'video', m4v: 'video',
    mp3: 'audio', wav: 'audio', aac: 'audio', aau: 'audio', m4a: 'audio', ogg: 'audio', flac: 'audio', pdf: 'pdf', html: 'html', htm: 'html',
    stl: 'model', gcode: 'model', obj: 'model', glb: 'model', gltf: 'model', txt: 'text', md: 'text', json: 'project' };
  function studioNow() { var b = document.body; return (b && (b.dataset.page || b.dataset.studio)) || ''; }
  // the signed-in student's Mission Control tasks (read-only), cached for a minute
  var taskCache = null;
  function tasks(force) {
    if (!force && taskCache && Date.now() - taskCache.at < 60000) return Promise.resolve(taskCache.list);
    return needPlayer().then(function () { return api('/v1/tasks'); }).then(function (r) { taskCache = { at: Date.now(), list: r.tasks || [] }; return taskCache.list; });
  }
  function sendToPflx(name, blob, title, opt) {
    return needPlayer().then(function () {
      var type = blob.type || 'application/octet-stream';
      return api('/v1/creations/start', { fileName: name, mime: type, size: blob.size, title: title || name.replace(/\.[^.]+$/, ''), studio: studioNow(), taskId: (opt && opt.taskId) || undefined, tags: (opt && opt.tags) || [] }).then(function (s) {
        return fetch(s.upload.url, { method: 'PUT', headers: { 'content-type': type, 'x-upsert': 'false' }, body: blob }).then(function (r) {
          if (!r.ok) throw new Error('upload failed (' + r.status + ')');
          return api('/v1/creations/done', { id: s.creation.id });
        });
      });
    }).then(function (r) { return r.creation; });
  }
  function toBlob(data, name) {
    if (data instanceof Blob) return data;
    var ext = (name.split('.').pop() || '').toLowerCase();
    var mime = { json: 'application/json', txt: 'text/plain', png: 'image/png', wav: 'audio/wav', glb: 'model/gltf-binary', stl: 'model/stl', html: 'text/html', mp4: 'video/mp4', webm: 'video/webm' }[ext] || 'application/octet-stream';
    return new Blob([typeof data === 'string' ? data : data], { type: mime });
  }
  function nativeDownload(name, blob) {
    var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.__ttb = true;
    document.body.append(a); origClick.call(a); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 8000);
  }
  // Ask where an export goes. Resolves 'download' | 'sent'; rejects with a "cancelled" error on Cancel.
  function chooser(name, blob) {
    addCss();
    return new Promise(function (res, rej) {
      var ext = (name.split('.').pop() || '').toLowerCase();
      var title = el('input', { value: name.replace(/(\.nexus)?\.[^.]+$/, '').replace(/[-_]+/g, ' ').slice(0, 80), maxlength: '80' });
      var task = el('select', null, el('option', { value: '' }, 'No task yet (decide later in PFLX)'));
      var tagsIn = el('input', { value: studioNow() ? studioNow() : '', maxlength: '120', placeholder: 'For example: BrandBuilder, logo, draft 2' });
      var taskLabel = el('label', null, 'Attach to a task', task), tagLabel = el('label', null, 'Tags (separate with commas)', tagsIn);
      if (token) tasks().then(function (list) {
        var groups = {};
        list.filter(function (t) { return t.allowFileUpload; }).forEach(function (t) { (groups[t.projectTitle || 'Other tasks'] = groups[t.projectTitle || 'Other tasks'] || []).push(t); });
        Object.keys(groups).sort().forEach(function (g) {
          var og = el('optgroup', { label: g });
          groups[g].forEach(function (t) { og.append(el('option', { value: t.id, 'data-t': t.title }, t.title + (t.dueDate ? ' (due ' + t.dueDate + ')' : ''))); });
          task.append(og);
        });
        if (!list.length) task.firstChild.textContent = 'No tasks are assigned to you right now';
      }, function () { task.firstChild.textContent = 'Could not load your tasks (you can attach it later in PFLX)'; });
      var msg = el('p', { 'aria-live': 'polite' }, token ? 'Send it to PFLX to turn it in on a task or show it in your portfolio. You can also keep a copy on this device.' : 'Sign in to PFLX to send this to your tasks and portfolio.');
      var send = el('button', { class: 'ttb-btn pri', type: 'button' }, token ? 'Send to PFLX' : 'Sign in to send');
      var dl = el('button', { class: 'ttb-btn', type: 'button' }, 'Download');
      var cancel = el('button', { class: 'ttb-btn', type: 'button' }, 'Cancel');
      // PFLX Creator Showdown: when Nexus was opened from a battle, offer to send this export straight back to it
      var SD = window.NexusShowdown && window.NexusShowdown.active ? window.NexusShowdown : null;
      var sd = SD ? el('button', { class: 'ttb-btn pri', type: 'button' }, token ? 'Submit to Showdown' : 'Sign in to submit') : null;
      var card = el('div', { class: 'ttb-card', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'ttb-x' },
        el('h2', { id: 'ttb-x' }, 'Save ' + name), msg, token ? el('label', null, 'Title in PFLX', title) : null, token ? taskLabel : null, token ? tagLabel : null,
        el('div', { class: 'ttb-row' }, cancel, dl, sd ? null : send, sd));
      if (sd) msg.textContent = token ? 'Submit this to your Showdown battle. It is also saved in your Nexus creations.' : 'Sign in to PFLX to submit this to your Showdown battle.';
      var scrim = el('div', { class: 'ttb-scrim' }, card);
      function close() { scrim.remove(); document.removeEventListener('keydown', esc, true); }
      function esc(e) { if (e.key === 'Escape') { e.stopPropagation(); close(); var x = new Error('cancelled'); x.code = 'cancelled'; rej(x); } }
      document.addEventListener('keydown', esc, true);
      cancel.onclick = function () { close(); var x = new Error('cancelled'); x.code = 'cancelled'; rej(x); };
      dl.onclick = function () { close(); nativeDownload(name, blob); res('download'); };
      if (sd) sd.onclick = function () {
        if (!token) { close(); showSignIn('Sign in, then export again to submit it.'); var x = new Error('cancelled'); x.code = 'cancelled'; return rej(x); }
        sd.disabled = dl.disabled = true; msg.className = ''; msg.textContent = 'Sending to your battle…';
        SD.submit(name, blob, title.value.trim()).then(function (r) {
          msg.textContent = r.delivered ? 'Sent. Go back to the Arena tab and press Submit entry.' : 'Saved to PFLX. The link is in the Showdown panel to paste into your entry.';
          sd.textContent = 'Done'; sd.disabled = false; sd.onclick = function () { close(); res('sent'); }; dl.disabled = false; cancel.remove();
        }, function (e) { sd.disabled = dl.disabled = false; msg.className = 'ttb-err'; msg.textContent = 'Sending failed (' + e.message + '). Try again, or download it.'; });
      };
      send.onclick = function () {
        if (!token) { close(); showSignIn('Sign in, then export again to send it to PFLX.'); var x = new Error('cancelled'); x.code = 'cancelled'; return rej(x); }
        send.disabled = dl.disabled = true; msg.className = ''; msg.textContent = 'Sending ' + Math.max(1, Math.round(blob.size / 1024)) + ' KB to PFLX…';
        var picked = task.value, pickedName = picked ? task.options[task.selectedIndex].getAttribute('data-t') : '';
        var tagList = tagsIn.value.split(',').map(function (x) { return x.trim(); }).filter(Boolean);
        sendToPflx(name, blob, title.value.trim(), { taskId: picked, tags: tagList }).then(function () {
          msg.textContent = picked ? 'Sent and attached to “' + pickedName + '”. Open that task in PFLX to preview it and turn it in.' : 'Sent. It is in your Nexus creations on PFLX, ready to import on any task.';
          task.disabled = tagsIn.disabled = title.disabled = true;
          send.textContent = 'Done'; send.disabled = false; send.onclick = function () { close(); res('sent'); }; dl.disabled = false; cancel.remove();
        }, function (e) {
          send.disabled = dl.disabled = false; msg.className = 'ttb-err';
          msg.textContent = /200 MB|413/.test(e.message) ? 'This file is over 200 MB, so it cannot go to PFLX. Download it instead.' : /daily/.test(e.message) ? 'You have sent 60 files today. Try again tomorrow, or download it.' : 'Sending failed (' + e.message + '). Try again, or download it.';
        });
      };
      document.body.append(scrim); setTimeout(function () { (token ? send : dl).focus(); }, 0);
    });
  }
  var dlApi = { save: function (o) { var name = (o && o.filename) || 'nexus-export'; return chooser(name, toBlob(o && o.data, name)).then(function () {}); } };

  // Every other studio exports with a programmatic <a download> click on a blob: URL. Offer the same choice there.
  var origClick = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () {
    var a = this, href = a.href || '';
    if (a.__ttb || !a.hasAttribute('download') || !/^(blob|data):/.test(href)) return origClick.call(a);
    var name = a.getAttribute('download') || 'nexus-export';
    var got = fetch(href).then(function (r) { return r.blob(); });  // read before the page revokes the URL
    got.then(function (blob) { return chooser(name, blob); }).catch(function (e) { if (!e || e.code !== 'cancelled') { console.warn('[nexus bridge] export fallback', e); origClick.call(a); } });
  };

  /* ---------- window.claude ---------- */
  var caps = { db: dbApi, room: roomApi, user: userApi, sample: sampleFn, downloads: dlApi };
  window.claude = Object.assign(window.claude || {}, {
    use: function (name) {
      return started.then(function () {
        if (!(name in caps)) throw new Error('capability not available: ' + name);
        // with no sign-in, cloud capabilities are simply absent, which the studios already handle
        if (!token && name !== 'downloads' && name !== 'user') return null;
        return caps[name];
      });
    }
  });
  window.NexusBridge = { version: 2, api: api, tasks: tasks, creations: function () { return needPlayer().then(function () { return api('/v1/creations/list'); }).then(function (r) { return r.creations || []; }); }, tagCreation: function (id, taskId, tags) { return api('/v1/creations/tag', { id: id, taskId: taskId || null, tags: tags }).then(function (r) { return r.creation; }); }, ui: { el: el, addCss: addCss }, setStatus: function (t) { statusText = t || ''; chip(); }, set beforeSignOut(f) { beforeSignOut = f; }, sendToPflx: sendToPflx, signIn: showSignIn, signOut: signOut, get player() { return player; }, ready: ready, config: CFG };
})();
