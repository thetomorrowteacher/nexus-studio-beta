/* Reality Warp Interfaces inside PFLX (ttt-skin.js, 16 Dec 2026).
   When Nexus Studio runs inside PFLX, PFLX can repaint it with the player's equipped Reality Warp Interface
   (or a live Reality Warp System Event). Standalone, nothing changes: the student sees Nexus Studio's own colours.

   PFLX sends, to the embedded frame, a pflx_os v1 message (from prototypeflx.com only):
     { v: 1, type: 'pflx_os_skin', skin: { id, name, tokens: { bg, void, s1..s4, line, line2, tx, mute, ac, vi, ... } } }
   or { v: 1, type: 'pflx_os_skin', skin: null } to go back to Nexus Studio's own colours.
   pflx-os.js may also hand it on as a window CustomEvent 'pflx-os-skin' with the same { skin } as detail.

   Only the tokens listed below are applied, and only plain colour / gradient / shadow values, so a skin can
   recolour Nexus Studio but cannot inject CSS, load anything or change layout. */
(function () {
  'use strict';
  if (window.NEXUS_SKIN) return;
  var ORIGINS = ['https://www.prototypeflx.com', 'https://prototypeflx.com', 'https://pflx.thetomorrowteacher.org'];
  // PFLX token name -> Nexus Studio CSS custom property
  var MAP = {
    bg: '--bg', void: '--void', s1: '--s1', s2: '--s2', s3: '--s3', s4: '--s4',
    line: '--line', line2: '--line2', tx: '--tx', mute: '--mute', dim: '--dim',
    ac: '--ac', accent: '--ac', vi: '--vi', mag: '--mag', go: '--go', warn: '--warn', bad: '--bad', ai: '--ai',
    grad: '--grad', gradLine: '--grad-line', gradFill: '--grad-fill', gradTint: '--grad-tint',
    glow1: '--glow-1', glow2: '--glow-2'
  };
  var SAFE = /^[#0-9a-zA-Z(),.%\s\/-]{1,400}$/;
  var applied = [], current = null;

  function clear() {
    var st = document.documentElement.style;
    applied.forEach(function (p) { st.removeProperty(p); });
    applied = [];
    delete document.documentElement.dataset.warp;
  }
  function apply(skin) {
    clear(); current = null;
    if (!skin || typeof skin !== 'object' || !skin.tokens || typeof skin.tokens !== 'object') return;
    var st = document.documentElement.style;
    Object.keys(MAP).forEach(function (k) {
      var v = skin.tokens[k];
      if (typeof v !== 'string' || !SAFE.test(v) || /url\s*\(|expression|var\s*\(/i.test(v)) return;
      st.setProperty(MAP[k], v.trim()); applied.push(MAP[k]);
    });
    if (applied.length) {
      current = { id: String(skin.id || '').slice(0, 60), name: String(skin.name || '').slice(0, 80) };
      document.documentElement.dataset.warp = current.id || 'on';
    }
    try { window.dispatchEvent(new CustomEvent('nexus-skin-changed', { detail: current })); } catch (e) { /* old browser */ }
  }

  if (window.parent !== window) {
    window.addEventListener('message', function (ev) {
      if (ev.source !== window.parent || ORIGINS.indexOf(ev.origin) < 0) return;
      var d = ev.data;
      if (d && d.v === 1 && d.type === 'pflx_os_skin') apply(d.skin);
    });
  }
  window.addEventListener('pflx-os-skin', function (ev) {
    if (window.parent === window) return; // only inside PFLX
    apply(ev.detail && ev.detail.skin);
  });


  /* Opening scene waits for PFLX (PFLX patch 316): inside PFLX the boot splash and Orbit power-on hold until PFLX's
     own loading screen is done, signalled by { v:1, type:'pflx_os_reveal', appId } from the parent. Falls back after 9 s.
     hud.js / orbit.js read window.NEXUS_HOLD_BOOT and listen for the 'nexus-reveal' event. Standalone: no hold. */
  (function () {
    if (window.parent === window) return;
    var parentOrigin = '';
    try { if (location.ancestorOrigins && location.ancestorOrigins.length) parentOrigin = location.ancestorOrigins[0]; } catch (e) {}
    if (!parentOrigin) { try { parentOrigin = new URL(document.referrer).origin; } catch (e) {} }
    if (ORIGINS.indexOf(parentOrigin) < 0) return;
    window.NEXUS_HOLD_BOOT = true;
    var done = false, timer = 0;
    function reveal() {
      if (done) return; done = true; clearTimeout(timer);
      window.NEXUS_HOLD_BOOT = false;
      try { window.dispatchEvent(new Event('nexus-reveal')); } catch (e) {}
    }
    timer = setTimeout(reveal, 9000);
    window.addEventListener('message', function (ev) {
      if (ev.source !== window.parent || ORIGINS.indexOf(ev.origin) < 0) return;
      var d = ev.data;
      if (d && d.v === 1 && d.type === 'pflx_os_reveal') reveal();
    });
  })();

  window.NEXUS_SKIN = { get current() { return current; }, tokens: Object.keys(MAP) };
})();
