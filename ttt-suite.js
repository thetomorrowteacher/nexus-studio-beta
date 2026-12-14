/* Nexus Studio: TTT Prototype Suite update contract (same system as Trellis, Helm and PFLX).
   The page carries <meta name="nexus-build" content="YYYYMMDD.HHMM">, stamped by scripts/build.py.
   Every 5 minutes (and when the tab comes back) it asks ttt-suite for the latest "nexus" release.
   apply=notify shows a banner; quick refreshes after 30 s unless "Not now"; full also clears stored copies. */
(function () {
  'use strict';
  var SUITE = 'https://hyxiagexyptzvetqjmnj.supabase.co/functions/v1/ttt-suite';
  var meta = document.querySelector('meta[name="nexus-build"]');
  var BUILD = meta ? meta.content : '';
  var built = /^\d{8}\.\d{4}$/.test(BUILD);
  var KEY = 'nexus.suite.rel', ban = null, cdT = 0, last = 0;
  function lsg(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lss(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* */ } }
  function buildMs(b) { var m = /^(\d{4})(\d\d)(\d\d)\.(\d\d)(\d\d)$/.exec(b || ''); return m ? Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]) : 0; }
  function newer(r) { if (!r || !built) return false; if (/^\d{8}\.\d{4}$/.test(r.build || '')) return r.build > BUILD; return Date.parse(r.published_at || 0) > buildMs(BUILD) + 5 * 60e3; }
  function rk(r) { return (r.build || '') + '|' + (r.published_at || ''); }

  function refresh(mode) {
    var p = new Promise(function (r) { setTimeout(r, 1500); }); // the studios autosave a moment after each change
    if (mode === 'full') {
      p = p.then(function () { return Promise.all([
        window.caches && caches.keys ? caches.keys().then(function (ks) { return Promise.all(ks.map(function (k) { return caches.delete(k); })); }) : null,
        navigator.serviceWorker && navigator.serviceWorker.getRegistrations ? navigator.serviceWorker.getRegistrations().then(function (rs) { return Promise.all(rs.map(function (r) { return r.unregister(); })); }) : null
      ]); }).catch(function () {});
    }
    return p.then(function () { var u = new URL(location.href); u.searchParams.set('r', Date.now().toString(36)); setTimeout(function () { location.replace(u.toString()); }, 100); });
  }
  function paint() {
    var b = document.getElementById('nx-suban');
    if (!ban) { if (b) b.remove(); return; }
    if (!b) {
      b = document.createElement('div'); b.id = 'nx-suban'; b.setAttribute('role', 'status');
      b.style.cssText = 'position:fixed;left:50%;bottom:16px;transform:translateX(-50%);z-index:2147482500;width:min(420px,calc(100vw - 24px));background:var(--s1,#fff);color:var(--tx,#17181b);border:1px solid var(--line,#e1e1e5);border-radius:var(--r3,10px);box-shadow:var(--shadow,0 6px 20px rgba(0,0,0,.15));padding:14px 16px;font:13px/1.45 var(--f-body,system-ui,sans-serif);display:grid;gap:8px';
      document.body.append(b);
    }
    var r = ban.r, how = ban.mode === 'full' ? 'Full refresh' : 'Refresh';
    b.innerHTML = '';
    var h = document.createElement('b'); h.textContent = 'A new version of Nexus Studio is ready' + (r.version ? ': ' + r.version : ''); b.append(h);
    if (r.title) { var t = document.createElement('div'); t.style.color = 'var(--dim,#575b65)'; t.textContent = r.title; b.append(t); }
    var n = document.createElement('div'); n.style.color = 'var(--dim,#575b65)';
    n.textContent = (ban.cd ? how + ' in ' + ban.cd + ' s. ' : '') + 'Your work is saved first.'; b.append(n);
    var row = document.createElement('div'); row.style.cssText = 'display:flex;gap:8px;justify-content:flex-end';
    var later = document.createElement('button'); later.type = 'button'; later.textContent = ban.cd ? 'Not now' : 'Later';
    var go = document.createElement('button'); go.type = 'button'; go.textContent = 'Update now';
    [later, go].forEach(function (x) { x.style.cssText = 'font:inherit;padding:6px 12px;border-radius:6px;border:1px solid var(--line2,#c3c5cb);background:var(--s2,#f6f6f7);color:inherit;cursor:pointer'; });
    go.style.background = go.style.borderColor = 'var(--ac,#2563eb)'; go.style.color = 'var(--ac-ink,#fff)';
    later.onclick = function () { clearInterval(cdT); lss(KEY, ban.key); ban = null; paint(); };
    go.onclick = function () { clearInterval(cdT); var m = ban.mode; lss(KEY, ban.key); ban = null; paint(); refresh(m); };
    row.append(later, go); b.append(row);
  }
  function offer(r) {
    var mode = r.apply === 'full' ? 'full' : r.apply === 'quick' ? 'quick' : 'notify';
    ban = { r: r, mode: mode, key: rk(r), cd: mode === 'notify' ? 0 : 30 };
    clearInterval(cdT);
    if (ban.cd) cdT = setInterval(function () { if (!ban) return clearInterval(cdT); ban.cd--; if (ban.cd <= 0) { clearInterval(cdT); var m = ban.mode; lss(KEY, ban.key); ban = null; paint(); refresh(m); } else paint(); }, 1000);
    paint();
  }
  function check() {
    last = Date.now();
    return fetch(SUITE + '/v1/releases/latest?app=nexus', { cache: 'no-store' }).then(function (x) { return x.ok ? x.json() : null; }).then(function (j) {
      var r = j && j.release; if (r && newer(r) && lsg(KEY) !== rk(r) && !ban) offer(r); return r || null;
    }).catch(function () { return null; });
  }
  // tidy the ?r= marker a refresh leaves behind
  try { var u = new URL(location.href); if (u.searchParams.has('r')) { u.searchParams.delete('r'); history.replaceState(history.state, '', u.toString()); } } catch (e) { /* */ }
  if (built) {
    setTimeout(check, 4000);
    setInterval(function () { if (!document.hidden) check(); }, 5 * 60e3);
    document.addEventListener('visibilitychange', function () { if (!document.hidden && Date.now() - last > 60e3) check(); });
  }
  window.NexusSuite = { app: 'nexus', build: BUILD, check: check, refresh: function (m) { return refresh(m === 'full' ? 'full' : 'quick'); } };
})();
