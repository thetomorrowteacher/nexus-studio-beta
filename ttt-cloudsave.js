/* Nexus Studio cloud autosave (hosted version). Loads after ttt-bridge.js, before the app.
   The app already autosaves to this browser about 1.5 s after every change (localStorage "nexus.autosave.v1",
   or IndexedDB "nexus-autosave" for big projects). This file copies each autosave to the signed-in student's
   PFLX account (private bucket nexus-saves, one file per student) and brings it back on any other device.
   Rules: a save is never thrown away silently. If this device has unsent work AND the account has a newer save
   from somewhere else, the student chooses. On a shared device, a different student signing in gets their own work. */
(function () {
  'use strict';
  var NB = window.NexusBridge; if (!NB) return;
  var A = 'nexus.autosave.v1', BIG = 'nexus.autosave.big', OWNER = 'nexus.cloud.owner', AT = 'nexus.cloud.at', DIRTY = 'nexus.cloud.dirty';
  var S = Storage.prototype, rawSet = S.setItem, rawRemove = S.removeItem;
  function get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function set(k, v) { try { v == null ? rawRemove.call(localStorage, k) : rawSet.call(localStorage, k, v); } catch (e) { /* full or private */ } }
  var el = NB.ui.el, seq = 0, timer = 0, firstDirty = 0, uploading = false, synced = false, lastSent = 0;

  /* ---- the app's big-project store ---- */
  function idb() { return new Promise(function (res, rej) { var r = indexedDB.open('nexus-autosave', 1); r.onupgradeneeded = function () { r.result.createObjectStore('p'); }; r.onsuccess = function () { res(r.result); }; r.onerror = function () { rej(r.error); }; }); }
  function bigGet() { return idb().then(function (d) { return new Promise(function (res) { var q = d.transaction('p').objectStore('p').get('last'); q.onsuccess = function () { res(q.result || null); }; q.onerror = function () { res(null); }; }); }).catch(function () { return null; }); }
  function bigPut(s) { return idb().then(function (d) { return new Promise(function (res, rej) { var tx = d.transaction('p', 'readwrite'); tx.objectStore('p').put(s, 'last'); tx.oncomplete = res; tx.onerror = function () { rej(tx.error); }; }); }); }
  function bigClear() { return idb().then(function (d) { return new Promise(function (res) { var tx = d.transaction('p', 'readwrite'); tx.objectStore('p').delete('last'); tx.oncomplete = res; tx.onerror = res; }); }).catch(function () {}); }
  function readLocal() { return get(BIG) ? bigGet().then(function (s) { return s || get(A); }) : Promise.resolve(get(A)); }
  function writeLocal(s) {
    if (s.length < 4e6) { try { rawSet.call(localStorage, A, s); rawRemove.call(localStorage, BIG); return Promise.resolve(); } catch (e) { /* fall through to the big store */ } }
    return bigPut(s).then(function () { set(BIG, '1'); });
  }
  function clearLocal() { set(A, null); set(BIG, null); return bigClear(); }

  /* ---- notice every autosave the app makes ---- */
  S.setItem = function (k, v) {
    var mine = this === window.localStorage && (k === A || k === BIG), same = false;
    // the app re-saves the same project when it opens; only a real change counts as unsent work
    if (mine) { try { same = localStorage.getItem(k) === String(v); } catch (e) { same = false; } }
    rawSet.apply(this, arguments);
    if (mine && !same) touched();
  };
  function touched() {
    seq++; set(DIRTY, '1'); if (!firstDirty) firstDirty = Date.now();
    if (!NB.player) return;
    NB.setStatus('Saving…'); clearTimeout(timer);
    // send 6 s after the last change, and at least every 40 s while the student keeps working
    timer = setTimeout(upload, Date.now() - firstDirty > 40000 ? 0 : 6000);
  }
  function upload() {
    clearTimeout(timer);
    if (!NB.player || !synced) return Promise.resolve(false);
    if (uploading) { timer = setTimeout(upload, 1500); return Promise.resolve(false); }
    uploading = true; var mine = seq; NB.setStatus('Saving…');
    return readLocal().then(function (s) {
      if (!s) return false;
      // never replace a real online save with the untouched demo world (for example after a restore that did not load)
      if (get(AT) && !hasWork(s)) { set(DIRTY, null); NB.setStatus('Saved'); return false; }
      var blob = new Blob([s], { type: 'application/json' });
      return NB.api('/v1/save/start', { size: blob.size }).then(function (r) {
        return fetch(r.upload.url, { method: 'PUT', headers: { 'content-type': 'application/json', 'x-upsert': 'true' }, body: blob });
      }).then(function (r) {
        if (!r.ok) throw new Error('save failed (' + r.status + ')');
        return NB.api('/v1/save/get');
      }).then(function (m) {
        set(AT, m.updatedAt || ''); set(OWNER, NB.player.id); lastSent = Date.now();
        if (mine === seq) { set(DIRTY, null); firstDirty = 0; NB.setStatus('Saved'); } else { firstDirty = Date.now(); timer = setTimeout(upload, 3000); }
        return true;
      });
    }).catch(function (e) {
      NB.setStatus(/100 MB|413/.test(e.message) ? 'Too big to save online, saved on this device' : 'Offline, saved on this device');
      timer = setTimeout(upload, 20000); return false;
    }).then(function (ok) { uploading = false; return ok; });
  }

  /* ---- bring the account's save to this device ---- */
  function veil(text) { NB.ui.addCss(); var v = el('div', { class: 'ttb-scrim', 'data-k': 'cloud' }, el('div', { class: 'ttb-card', role: 'status' }, el('h2', null, text), el('p', null, 'This takes a few seconds.'))); document.body.append(v); return v; }
  function pull(meta) {
    var v = veil('Opening your saved work…');
    return fetch(meta.url).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.text(); }).then(function (s) {
      JSON.parse(s); // never replace local work with something that is not a project
      return writeLocal(s);
    }).then(function () {
      set(AT, meta.updatedAt || ''); set(OWNER, NB.player.id); set(DIRTY, null);
      location.reload();
    }).catch(function () { v.remove(); synced = true; NB.setStatus('Could not open your online save. Working from this device.'); });
  }
  function ask(meta) {
    NB.ui.addCss();
    return new Promise(function (res) {
      var when = ''; try { when = new Date(meta.updatedAt).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }); } catch (e) { /* */ }
      var open = el('button', { class: 'ttb-btn', type: 'button' }, 'Open the online save');
      var keep = el('button', { class: 'ttb-btn pri', type: 'button' }, 'Keep this device’s work');
      var scrim = el('div', { class: 'ttb-scrim', 'data-k': 'cloud' }, el('div', { class: 'ttb-card', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'ttb-c' },
        el('h2', { id: 'ttb-c' }, 'Two versions of your work'),
        el('p', null, 'This device has work that was not saved online yet. Your account also has a save from another device' + (when ? ' (' + when + ')' : '') + '.'),
        el('p', null, 'Pick the one to keep. The other one is replaced.'),
        el('div', { class: 'ttb-row' }, open, keep)));
      open.onclick = function () { scrim.remove(); res('cloud'); }; keep.onclick = function () { scrim.remove(); res('local'); };
      document.body.append(scrim); setTimeout(function () { keep.focus(); }, 0);
    });
  }
  // the untouched demo world the app opens with on a new device is not the student's work
  function hasWork(s) { try { var p = JSON.parse(s); if (p && /— demo$/.test(String(p.name || ''))) return false; return !!(p && ((p.objects && p.objects.length) || p.design || p.art || p.board || p.song || p.video || p.storyboard || p.lore || (p.script && p.script.lines && p.script.lines.length) || (p.story && p.story.beats && p.story.beats.length))); } catch (e) { return false; } }

  function sync() {
    if (!NB.player) return;
    var me = NB.player.id, owner = get(OWNER);
    Promise.all([NB.api('/v1/save/get'), readLocal()]).then(function (x) {
      var meta = x[0], local = x[1], localWork = !!local && hasWork(local), dirty = !!get(DIRTY);
      if (owner && owner !== me) {
        // a different student used this device last: this student gets their own work, never the other student's
        if (meta.exists) return pull(meta);
        return clearLocal().then(function () { set(OWNER, me); set(AT, null); set(DIRTY, null); location.reload(); });
      }
      if (!meta.exists) { synced = true; set(OWNER, me); if (localWork) { NB.setStatus('Saving…'); return upload(); } NB.setStatus('Saved'); return; }
      if (meta.updatedAt === get(AT)) { synced = true; if (dirty) return upload(); NB.setStatus('Saved'); return; }
      // the account has a save this device has not seen
      if (!localWork || (owner === me && !dirty)) return pull(meta);
      return ask(meta).then(function (pick) { if (pick === 'cloud') return pull(meta); synced = true; set(OWNER, me); return upload(); });
    }).catch(function () { synced = true; NB.setStatus('Offline, saved on this device'); timer = setTimeout(sync, 30000); });
  }
  function start() { if (document.body) sync(); else document.addEventListener('DOMContentLoaded', sync); }
  var begun = false; function once() { if (begun || !NB.player) return; begun = true; start(); }
  NB.ready.then(once); window.addEventListener('nexus-signin', once);
  NB.beforeSignOut = function () { return get(DIRTY) ? Promise.race([upload(), new Promise(function (r) { setTimeout(r, 8000); })]) : Promise.resolve(); };
  // send what is pending when the tab is hidden or closed
  document.addEventListener('visibilitychange', function () { if (document.hidden && get(DIRTY)) upload(); });
  window.addEventListener('pagehide', function () { if (get(DIRTY)) upload(); });
  window.NexusCloudSave = { saveNow: upload, sync: sync };
})();
