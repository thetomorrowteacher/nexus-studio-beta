/* Nexus Studio x PFLX Creator Showdown (hosted build only).
   The Battle Arena opens Nexus with #showdown=<base64url JSON>: the match id, brief, challenge type and which asset pack.
   This script:
     - puts every asset of that pack in the asset tray (a "Showdown pack" source), so it can be sent to any studio
     - opens the pack's studio and, for "Continue the story", loads the story so far (places 3D pieces, sends the
       song, clip or panel to the studio)
     - shows a small brief panel with the clock
     - adds "Submit to Showdown" to the export chooser (ttt-bridge.js calls NexusShowdown.submit), which uploads the
       export as a Nexus creation and posts its public link back to the Arena tab that opened Nexus.
   Nothing here runs without the #showdown hash. Only the brief and pack come in; only the creation's public URL goes out. */
(function () {
  'use strict';
  var SS = 'nexus.showdown.v1';
  var ARENA_ORIGINS = /^https:\/\/([a-z0-9-]+\.)*(vercel\.app|prototypeflx\.com|thetomorrowteacher\.org)$|^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;
  var PACK_HOSTS = /^https:\/\/([a-z0-9-]+\.)*(vercel\.app|prototypeflx\.com|thetomorrowteacher\.org)\/|^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?\//;

  function parse() {
    var m = /[#&]showdown=([A-Za-z0-9_-]+)/.exec(location.hash || '');
    if (m) {
      try {
        var b = m[1].replace(/-/g, '+').replace(/_/g, '/'); while (b.length % 4) b += '=';
        var d = JSON.parse(decodeURIComponent(escape(atob(b))));
        if (d && d.v === 1 && d.match && d.pack && PACK_HOSTS.test(String(d.packs || '')) && ARENA_ORIGINS.test(String(d.from || ''))) {
          try { sessionStorage.setItem(SS, JSON.stringify(d)); } catch (e) { /* private mode */ }
          try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { /* fine */ }
          return d;
        }
      } catch (e) { console.warn('[showdown] bad link', e); }
    }
    try { return JSON.parse(sessionStorage.getItem(SS) || 'null'); } catch (e) { return null; }
  }
  var S = parse();
  var api = { active: !!S, info: S, submit: submit, end: end };
  window.NexusShowdown = api;
  if (!S) return;

  var pack = null, base = '';
  var fileUrl = function (f) { return new URL(f, base).href; };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var CH = { 'continue': 'Continue the story', remix: 'New style', fresh: 'Start fresh' };

  function ready(fn) {
    var n = 0; (function wait() { var x = window.nexus; if (x && x.library && x.goStudio && document.body) return fn(x); if (++n < 600) setTimeout(wait, 100); })();
  }
  function itemsFor(nx) {
    var blobs = {};
    var get = function (it) { return function () { if (blobs[it.id]) return Promise.resolve({ blob: blobs[it.id] }); return fetch(fileUrl(it.file)).then(function (r) { if (!r.ok) throw new Error('Pack file missing (' + r.status + ')'); return r.blob(); }).then(function (b) { blobs[it.id] = b; return { blob: b }; }); }; };
    return pack.items.map(function (it) {
      var name = '🎒 ' + it.name;
      if (it.kind === 'image') return { id: 'sd:' + it.id, kind: 'image', name: name, thumb: fileUrl(it.file), main: !!it.main, get: get(it) };
      if (it.kind === 'audio' || it.kind === 'video') return { id: 'sd:' + it.id, kind: it.kind, name: name, main: !!it.main, get: get(it) };
      if (it.kind === 'palette') return { id: 'sd:' + it.id, kind: 'palette', name: name, get: function () { return { colors: it.colors }; } };
      if (it.kind === 'text') return { id: 'sd:' + it.id, kind: 'text', name: name, main: !!it.main, get: function () { return it.text ? { text: it.text } : fetch(fileUrl(it.file)).then(function (r) { return r.text(); }).then(function (t) { return { text: t }; }); } };
      return null;
    }).filter(Boolean);
  }
  function placeScene(nx, it) {
    var key = 'nexus.showdown.placed.' + S.match;
    try { if (localStorage.getItem(key)) return; } catch (e) { /* fine */ }
    (it.place || []).forEach(function (p) { try { nx.addAsset(p[0], { pos: p[1] }); } catch (e) { console.warn('[showdown] could not place', p[0], e); } });
    try { localStorage.setItem(key, '1'); } catch (e) { /* fine */ }
  }
  function loadStart(nx) {
    var key = 'nexus.showdown.started.' + S.match;
    try { if (localStorage.getItem(key)) return; localStorage.setItem(key, '1'); } catch (e) { /* fine */ }
    var start = pack.items.filter(function (it) { return it.start; })[0];
    if (!start) return;
    if (start.kind === 'nexus-scene') { if (S.challenge === 'continue' || S.challenge === 'remix') placeScene(nx, start); return; }
    if (S.challenge !== 'continue') return;
    var lib = nx.library, item = lib.find('sd:' + start.id);
    if (item && lib.targets(item).some(function (t) { return t.studio === pack.studio; })) lib.send(item, pack.studio, { quiet: true });
  }
  // the Home page can open on boot over any studio, so close it and open the pack's studio once boot is done
  function goStudio(nx) { if (!pack.studio) return; try { nx.closeHomePage && nx.closeHomePage(); nx.goStudio(pack.studio); } catch (e) { console.warn('[showdown] studio', e); } }
  function whenBooted(nx, fn) { var n = 0; (function w() { if (!nx.booting || ++n > 100) return fn(); setTimeout(w, 100); })(); }
  function addKit(nx, id) { try { nx.addAsset(id); nx.toast('Added ' + id + ' from the pack.'); } catch (e) { nx.toast('Could not add ' + id + '.'); } }

  /* ---------- brief panel ---------- */
  var panel, clockEl, timer;
  function css() {
    if (document.getElementById('sd-css')) return;
    var st = document.createElement('style'); st.id = 'sd-css';
    st.textContent = '#sd-panel{position:fixed;right:16px;bottom:16px;z-index:2147482000;width:min(340px,calc(100vw - 32px));max-height:min(70vh,560px);display:flex;flex-direction:column;background:rgba(8,12,30,.96);color:#eaf2ff;border:1px solid rgba(37,228,255,.45);border-radius:16px;box-shadow:0 18px 50px rgba(0,0,0,.55);font:500 13px/1.45 system-ui,sans-serif}' +
      '#sd-panel.min .sd-body{display:none}#sd-panel header{display:flex;align-items:center;gap:8px;padding:10px 12px;border-bottom:1px solid rgba(255,255,255,.08);cursor:default}' +
      '#sd-panel .sd-k{font:700 11px system-ui;letter-spacing:.08em;text-transform:uppercase;color:#ffb22e}#sd-panel .sd-clock{margin-left:auto;font:700 18px ui-monospace,monospace;color:#39ff88}#sd-panel .sd-clock.hurry{color:#ff4455}' +
      '#sd-panel .sd-body{overflow:auto;padding:12px;display:flex;flex-direction:column;gap:10px}#sd-panel h2{margin:0;font:700 15px/1.35 system-ui;color:#fff}#sd-panel ul{margin:0;padding-left:18px}#sd-panel .sd-tw{padding:8px 10px;border-radius:10px;background:rgba(255,178,46,.12);border:1px solid rgba(255,178,46,.4)}' +
      '#sd-panel button{font:700 13px system-ui;border-radius:10px;border:1px solid rgba(255,255,255,.18);background:rgba(255,255,255,.06);color:#eaf2ff;padding:9px 12px;min-height:40px;cursor:pointer}#sd-panel button.pri{background:linear-gradient(180deg,#ffd27a,#ffb22e);color:#1a1205;border:0}' +
      '#sd-panel .sd-row{display:flex;gap:8px;flex-wrap:wrap}#sd-panel .sd-kit{display:flex;flex-wrap:wrap;gap:6px}#sd-panel .sd-kit button{min-height:32px;padding:5px 9px;font-size:12px}#sd-panel .sd-hint{color:#9aa6ba;font-size:12px}#sd-panel .sd-x{min-height:32px;padding:4px 9px}' +
      '#sd-panel .sd-ok{color:#39ff88;font-weight:700}#sd-panel input{width:100%;box-sizing:border-box;background:#060912;color:#eaf2ff;border:1px solid rgba(255,255,255,.2);border-radius:8px;padding:7px;font:12px ui-monospace,monospace}' +
      '@media (prefers-reduced-motion:no-preference){#sd-panel{animation:sdIn .25s ease-out}@keyframes sdIn{from{opacity:0;transform:translateY(12px)}to{opacity:1;transform:none}}}';
    document.head.append(st);
  }
  function tick() {
    if (!clockEl) return;
    var ms = (S.endsAt || 0) - Date.now();
    if (!S.endsAt) { clockEl.textContent = ''; return; }
    var t = Math.max(0, Math.ceil(ms / 1000)); clockEl.textContent = Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0');
    clockEl.classList.toggle('hurry', t <= 120);
  }
  function render(nx, note) {
    css();
    if (!panel) { panel = document.createElement('section'); panel.id = 'sd-panel'; panel.setAttribute('aria-label', 'Creator Showdown brief'); document.body.append(panel); }
    var kit = pack.items.filter(function (it) { return it.kind === 'nexus-kit'; })[0];
    panel.innerHTML = '<header><span class="sd-k">⚔ Showdown · ' + esc(CH[S.challenge] || '') + '</span><span class="sd-clock" aria-label="Time left"></span>' +
      '<button type="button" class="sd-x" data-a="min" aria-label="Hide or show the brief">▾</button></header>' +
      '<div class="sd-body"><h2>' + esc(S.prompt) + '</h2>' +
      (S.challenge === 'remix' && S.style ? '<div><b>Style:</b> ' + esc(S.style) + '</div>' : '') +
      (S.challenge === 'continue' ? '<div class="sd-hint"><b>Story so far:</b> ' + esc(pack.soFar) + '</div>' : '') +
      (S.rules && S.rules.length ? '<ul>' + S.rules.map(function (r) { return '<li>' + esc(r) + '</li>'; }).join('') + '</ul>' : '') +
      (S.twist ? '<div class="sd-tw"><b>⚡ Plot twist:</b> ' + esc(S.twist) + '</div>' : '') +
      '<div class="sd-row"><button type="button" data-a="tray">🎒 Pack (' + pack.items.length + ')</button>' + (pack.studio ? '<button type="button" data-a="studio">Go to ' + esc({ sound: 'Sound', art: 'Art', video: 'Video', world: '3D & Games', design: 'Design' }[pack.studio] || pack.studio) + '</button>' : '') + '</div>' +
      (kit ? '<div class="sd-hint">Pack 3D pieces (tap to add):</div><div class="sd-kit">' + kit.assets.map(function (a) { return '<button type="button" data-kit="' + esc(a) + '">' + esc(a) + '</button>'; }).join('') + '</div>' : '') +
      '<button type="button" class="pri" data-a="submit">Submit to Showdown</button>' +
      '<div class="sd-hint" aria-live="polite">' + (note || 'Export your work and pick <b>Submit to Showdown</b>. It goes straight back to your battle.') + '</div></div>';
    clockEl = panel.querySelector('.sd-clock'); tick();
    panel.onclick = function (e) {
      var b = e.target.closest('button'); if (!b) return;
      var a = b.getAttribute('data-a'), k = b.getAttribute('data-kit');
      if (k) return addKit(nx, k);
      if (a === 'min') { panel.classList.toggle('min'); b.textContent = panel.classList.contains('min') ? '▴' : '▾'; }
      if (a === 'tray') nx.library.toggleTray(true);
      if (a === 'studio') goStudio(nx);
      if (a === 'submit') { try { nx.cmd('export'); } catch (err) { nx.toast('Use Export in this studio, then pick Submit to Showdown.'); } }
    };
  }

  /* ---------- submit (called by ttt-bridge.js's export chooser) ---------- */
  function submit(name, blob, title) {
    var B = window.NexusBridge; if (!B) return Promise.reject(new Error('not ready'));
    return B.sendToPflx(name, blob, title || S.title, { tags: ['showdown', S.mode, S.match] }).then(function (cr) {
      var msg = { type: 'nexus_showdown_submit', v: 1, match: S.match, url: cr.url, kind: cr.kind, title: cr.title || title || '', fileName: cr.fileName || name };
      var sent = false;
      try { if (window.opener && !window.opener.closed) { window.opener.postMessage(msg, S.from); sent = true; } } catch (e) { /* closed */ }
      if (window.nexus) render(window.nexus, sent ? '<span class="sd-ok">✓ Sent to your battle.</span> Go back to the Arena tab, check it and press Submit entry.'
        : 'Sent to PFLX. The Arena tab was closed, so paste this link into your entry:<input readonly value="' + esc(cr.url) + '" onclick="this.select()">');
      return { creation: cr, delivered: sent };
    });
  }
  function end() { try { sessionStorage.removeItem(SS); } catch (e) { /* fine */ } if (panel) panel.remove(); api.active = false; clearInterval(timer); }

  window.addEventListener('message', function (ev) {
    if (ev.origin !== S.from) return; var d = ev.data;
    if (d && d.type === 'nexus_showdown_received' && d.match === S.match && window.nexus) window.nexus.toast('Your battle has your entry. Press Submit entry in the Arena.');
  });

  ready(function (nx) {
    fetch(S.packs, { cache: 'no-cache' }).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }).then(function (j) {
      base = S.packs; pack = (j.packs || []).filter(function (p) { return p.id === S.pack; })[0];
      if (!pack) throw new Error('pack ' + S.pack + ' not found');
      nx.library.provide('showdown', function () { return itemsFor(nx); });
      whenBooted(nx, function () { goStudio(nx); setTimeout(function () { goStudio(nx); loadStart(nx); }, 1500); });
      // Nexus opens its Home page a moment after boot; for a battle, go straight to the studio instead (first 20 s only)
      var until = Date.now() + 20000, home = function () { var el = document.getElementById('home-page'); if (el && !el.hidden && Date.now() < until) goStudio(nx); };
      try { var mo = new MutationObserver(home); mo.observe(document.body, { attributes: true, subtree: true, attributeFilter: ['hidden'] }); setTimeout(function () { mo.disconnect(); }, 20000); } catch (e) { /* old browser */ }
      render(nx); timer = setInterval(tick, 1000);
      nx.toast('Showdown pack loaded: ' + pack.name + '. Everything is in the asset tray.');
      setTimeout(function () { try { nx.library.toggleTray(true); } catch (e) { /* fine */ } }, 900);
    }).catch(function (e) { console.warn('[showdown]', e); try { nx.toast('Could not load the Showdown pack (' + e.message + '). Download the assets from the Arena instead.', { err: true, ms: 9000 }); } catch (x) { /* fine */ } });
  });
})();
