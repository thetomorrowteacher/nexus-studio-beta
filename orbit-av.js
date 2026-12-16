// Nexus Studio — Orbit look, stage 2: Sound and Video (styles: orbit.css section 9). Everything here is a stand-in or a
// decoration over the studios' own controls: the knobs move the real range inputs and fire their input events, the round
// transport buttons click the real Play and Record, so saving, undo and the audio graph work exactly as before.
// Sound: a round transport dial (waveform rim from the live analyser, a needle that walks the bar, big Play and Record),
//        Gain / Pan / Send knobs on every mixer channel module with LED meters.
// Video: a timecode ring drawn around (never over) the Program picture, with one notch per second and the playhead on it.
import { icon } from './chrome.js';

const D = document, H = D.documentElement, B = D.body, NS = 'http://www.w3.org/2000/svg';
const el = (t, a = {}, ...kids) => { const n = D.createElement(t); for (const [k, v] of Object.entries(a)) { if (v == null) continue; if (k === 'text') n.textContent = v; else if (k.startsWith('on')) n.addEventListener(k.slice(2), v); else n.setAttribute(k, v); } n.append(...kids.flat().filter(x => x != null)); return n; };
const sv = (t, a = {}) => { const n = D.createElementNS(NS, t); for (const [k, v] of Object.entries(a)) n.setAttribute(k, v); return n; };
const on = () => H.classList.contains('orbit');
const page = () => B.dataset.page || 'world';
const css = k => getComputedStyle(H).getPropertyValue(k).trim();

(async function boot() {
  let ctx = null; for (let i = 0; i < 300 && !((ctx = window.nexus) && ctx.orbit); i++) await new Promise(r => setTimeout(r, 100));
  if (!ctx || !ctx.orbit) return;
  const click = hi => ctx.orbit.click && ctx.orbit.click(hi);

  /* ---------- a knob that drives an existing <input type=range> ---------- */
  function knob(input, label, fmt, opt = {}) {
    const dial = el('div', { class: 'orb-dial', role: 'slider', tabindex: '0', 'aria-label': opt.aria || label }, el('i'));
    const chip = el('span', { class: 'orb-chip', 'aria-hidden': 'true', text: '—' });
    const w = el('div', { class: 'orb-knob sm', title: opt.tip || null }, el('b', { text: label }), dial, chip);
    const num = k => +input[k];
    const paint = () => {
      if (!input || !input.isConnected || input.disabled) { dial.setAttribute('aria-disabled', 'true'); dial.setAttribute('aria-valuetext', opt.none || 'Not available'); chip.textContent = '—'; dial.style.setProperty('--a', '-135deg'); dial.style.setProperty('--p', '0deg'); return; }
      const v = num('value'), mn = num('min'), mx = num('max'), p = (v - mn) / ((mx - mn) || 1), a = -135 + Math.max(0, Math.min(1, p)) * 270;
      dial.removeAttribute('aria-disabled'); dial.style.setProperty('--a', a + 'deg'); dial.style.setProperty('--p', (a + 135) + 'deg');
      dial.setAttribute('aria-valuemin', mn); dial.setAttribute('aria-valuemax', mx); dial.setAttribute('aria-valuenow', v); dial.setAttribute('aria-valuetext', fmt(v)); chip.textContent = fmt(v); };
    const set = v => { if (!input || dial.getAttribute('aria-disabled') === 'true') return; const mn = num('min'), mx = num('max'), st = +input.step || 1;
      v = Math.max(mn, Math.min(mx, Math.round(v / st) * st)); const old = num('value'); if (v === old) return;
      input.value = v; input.dispatchEvent(new Event('input', { bubbles: true })); input.dispatchEvent(new Event('change', { bubbles: true }));
      const det = (mx - mn) / 10; if (Math.floor((v - mn) / det) !== Math.floor((old - mn) / det) || v === mn || v === mx) click(); paint(); };
    const span = () => num('max') - num('min');
    dial.addEventListener('keydown', e => { if (!input) return; const st = Math.max(+input.step || 1, span() / 40);
      const m = { ArrowUp: st, ArrowRight: st, ArrowDown: -st, ArrowLeft: -st, PageUp: span() / 5, PageDown: -span() / 5 }[e.key];
      if (m) { e.preventDefault(); set(num('value') + m * (e.shiftKey ? 4 : 1)); } else if (e.key === 'Home') { e.preventDefault(); set(num('min')); } else if (e.key === 'End') { e.preventDefault(); set(num('max')); } });
    dial.addEventListener('wheel', e => { if (!input) return; e.preventDefault(); set(num('value') + (e.deltaY < 0 ? 1 : -1) * Math.max(+input.step || 1, span() / 40)); }, { passive: false });
    let drag = null;
    dial.addEventListener('pointerdown', e => { if (!input || dial.getAttribute('aria-disabled') === 'true' || !e.isPrimary) return; e.preventDefault(); dial.setPointerCapture(e.pointerId); dial.focus(); drag = { y: e.clientY, v0: num('value') }; });
    dial.addEventListener('pointermove', e => { if (drag) set(drag.v0 + (drag.y - e.clientY) * span() / 160); });
    const end = () => { drag = null; }; dial.addEventListener('pointerup', end); dial.addEventListener('pointercancel', end);
    dial.addEventListener('dblclick', () => { if (opt.def !== undefined) set(opt.def); });
    if (input) input.addEventListener('input', paint);
    paint(); w._paint = paint; return w;
  }

  /* ---------- Sound: mixer channel modules ---------- */
  const snd = () => D.getElementById('sound');
  function decorateMixer(root) {
    const sends = [...root.querySelectorAll('input[type=range][aria-label^="Send "]')];
    root.querySelectorAll('.mx-strip').forEach(st => {
      const name = (st.querySelector(':scope > b') || {}).textContent || '';
      const vol = st.querySelector('.mx-vol'), pan = st.querySelector('.mx-pan input');
      const send = sends.find(i => i.getAttribute('aria-label').startsWith('Send ' + name + ' to '));
      const sig = [vol, pan, send].map(x => x ? '1' : '0').join('') + sends.length;
      if (st.dataset.orb === sig) return; st.dataset.orb = sig; st.querySelector('.orb-kn3') ?.remove();
      const box = el('div', { class: 'orb-kn3' });
      if (vol) box.append(knob(vol, 'Gain', v => Math.round(v) + '%', { aria: name + ' gain' }));
      if (pan) box.append(knob(pan, 'Pan', v => +v === 0 ? 'C' : (v < 0 ? 'L' : 'R') + Math.abs(Math.round(v)), { aria: name + ' pan, left to right', def: 0 }));
      if (pan) box.append(knob(send || null, 'Send', v => Math.round(v) + '%', { aria: send ? send.getAttribute('aria-label') : name + ' send', none: 'Add a bus first: Buses, sends and groups, below', tip: send ? null : 'Add a bus below to send this channel to it', def: 0 }));
      const fader = st.querySelector('.mx-fader'); (fader || st.firstElementChild).after(box);
    });
  }

  /* ---------- Sound: transport dial ---------- */
  let tdial = null, cv = null, playB = null, recB = null, t0 = 0, tStart = 0, wasPlaying = false;
  const realPlay = () => snd() && snd().querySelector('.lx-transport .lx-ib.play'), realRec = () => snd() && snd().querySelector('.lx-transport .lx-ib.rec');
  function buildDial() {
    cv = el('canvas', { width: 152, height: 152, 'aria-hidden': 'true' });
    playB = el('button', { type: 'button', class: 'orb-tplay', 'aria-label': 'Play', title: 'Play (Space)', onclick: () => { const x = ctx.sound && ctx.sound.x, stop = snd() && [...snd().querySelectorAll('.lx-transport .lx-ib')].find(b => /^Stop\b/.test(b.title || b.getAttribute('aria-label') || '')); const r = x && x.playing && stop ? stop : realPlay(); if (r) { r.click(); click(true); } } }, icon('play'));
    recB = el('button', { type: 'button', class: 'orb-trec', 'aria-label': 'Record', title: 'Record', onclick: () => { const r = realRec(); if (r) { r.click(); click(true); } } }, el('i'));
    tdial = el('div', { class: 'orb-tdial', role: 'group', 'aria-label': 'Transport dial' }, cv, playB, recB);
  }
  function placeDial(root) { const tp = root.querySelector('.lx-transport'); if (!tp) return; if (!tdial) buildDial(); if (tdial.parentNode !== tp) tp.prepend(tdial); }
  function drawDial() {
    if (!cv || !cv.isConnected) return; const x = ctx.sound && ctx.sound.x; if (!x) return;
    const playing = !!x.playing; if (playing && !wasPlaying) { t0 = performance.now(); tStart = ctx.sound.time || 0; } wasPlaying = playing;
    const rp = realPlay(), rr = realRec(); const recOn = !!rr && (rr.classList.contains('on') || rr.getAttribute('aria-pressed') === 'true');
    playB.classList.toggle('on', playing); playB.setAttribute('aria-label', playing ? 'Stop' : 'Play'); playB.title = playing ? 'Stop (Space)' : 'Play (Space)';
    if (playB._st !== playing) { playB._st = playing; playB.replaceChildren(icon(playing ? 'stop' : 'play')); }
    recB.classList.toggle('on', recOn); recB.setAttribute('aria-pressed', String(recOn)); playB.disabled = !rp;
    const g = cv.getContext('2d'), W = 152, c = W / 2; g.clearRect(0, 0, W, W);
    const ac = css('--ac') || 'currentColor', line = css('--line2') || 'gray', mute = css('--mute') || 'gray', bad = css('--bad') || 'red';
    // waveform rim
    let amps = new Array(64).fill(.06);
    const an = x.R && x.R.an; if (playing && an) { const d = new Uint8Array(an.fftSize || 1024); an.getByteTimeDomainData(d); const per = Math.floor(d.length / 64);
      amps = amps.map((_, i) => { let m = 0; for (let k = i * per; k < (i + 1) * per; k++) m = Math.max(m, Math.abs(d[k] - 128)); return Math.max(.06, Math.min(1, m / 96)); }); }
    g.lineCap = 'round'; g.lineWidth = 3;
    amps.forEach((a, i) => { const ang = i / 64 * Math.PI * 2 - Math.PI / 2, r0 = 58, r1 = r0 + a * 16;
      g.strokeStyle = playing ? ac : line; g.globalAlpha = playing ? .35 + a * .65 : .7; g.beginPath(); g.moveTo(c + Math.cos(ang) * r0, c + Math.sin(ang) * r0); g.lineTo(c + Math.cos(ang) * r1, c + Math.sin(ang) * r1); g.stroke(); });
    g.globalAlpha = 1;
    // 16 step ticks, beats longer
    for (let i = 0; i < 16; i++) { const ang = i / 16 * Math.PI * 2 - Math.PI / 2, beat = i % 4 === 0, r0 = beat ? 44 : 48, r1 = 53;
      g.strokeStyle = beat ? (css('--tx') || mute) : mute; g.lineWidth = beat ? 2.5 : 1.5; g.beginPath(); g.moveTo(c + Math.cos(ang) * r0, c + Math.sin(ang) * r0); g.lineTo(c + Math.cos(ang) * r1, c + Math.sin(ang) * r1); g.stroke(); }
    // needle: where the playhead is inside the bar
    const bpm = (x.S && x.S.bpm) || 100; const sec = playing ? tStart + (performance.now() - t0) / 1000 : (ctx.sound.time || 0);
    const frac = ((sec * bpm / 60) % 4) / 4, ang = frac * Math.PI * 2 - Math.PI / 2;
    g.strokeStyle = recOn ? bad : ac; g.lineWidth = 3; g.shadowColor = g.strokeStyle; g.shadowBlur = 8; g.beginPath(); g.moveTo(c + Math.cos(ang) * 30, c + Math.sin(ang) * 30); g.lineTo(c + Math.cos(ang) * 74, c + Math.sin(ang) * 74); g.stroke(); g.shadowBlur = 0;
  }

  /* ---------- Video: timecode ring around the Program picture ---------- */
  let ring = null, rView = null, tcChip = null;
  const vid = () => D.getElementById('video');
  const tc = s => { s = Math.max(0, s || 0); const f = Math.floor((s % 1) * 30), S = Math.floor(s) % 60, M = Math.floor(s / 60) % 60, Hh = Math.floor(s / 3600); return [Hh, M, S, f].map(n => String(n).padStart(2, '0')).join(':'); };
  function placeRing(root) {
    const view = root.querySelector('.vd-mon[aria-label="Program monitor"] .vd-view'); if (!view) return;
    if (!ring) { ring = sv('svg', { class: 'orb-tcring', 'aria-hidden': 'true' });
      ['track', 'notch', 'prog'].forEach(k => ring.append(sv('path', { class: k })));
      ring.append(sv('circle', { class: 'head', r: 4.5 }));
      tcChip = el('span', { class: 'orb-tcchip', 'aria-hidden': 'true' }); }
    if (ring.parentNode !== view) { view.append(ring, tcChip); rView = view; }
  }
  const rr = (x, y, w, h, r) => `M${x + r} ${y}H${x + w - r}A${r} ${r} 0 0 1 ${x + w} ${y + r}V${y + h - r}A${r} ${r} 0 0 1 ${x + w - r} ${y + h}H${x + r}A${r} ${r} 0 0 1 ${x} ${y + h - r}V${y + r}A${r} ${r} 0 0 1 ${x + r} ${y}Z`;
  function drawRing() {
    if (!ring || !rView || !rView.isConnected) return; const cvs = rView.querySelector('.vd-canvas'); const v = ctx.video; if (!cvs || !v) { ring.style.display = 'none'; tcChip.hidden = true; return; }
    const vr = rView.getBoundingClientRect(), cr = cvs.getBoundingClientRect(); if (!vr.width || !cr.width) return; ring.style.display = '';
    const pad = 6, x = cr.left - vr.left - pad, y = cr.top - vr.top - pad, w = cr.width + pad * 2, h = cr.height + pad * 2, d = rr(x, y, w, h, 12);
    ring.setAttribute('viewBox', `0 0 ${vr.width} ${vr.height}`);
    const total = ((v.state && v.state.clips) || []).reduce((m, c) => Math.max(m, c.start + c.dur), 0), t = v.t || 0, secs = Math.max(1, Math.round(total));
    ring.querySelectorAll('path').forEach(p => p.setAttribute('d', d));
    const prog = ring.querySelector('.prog'), notch = ring.querySelector('.notch'), L = prog.getTotalLength();
    // the ring starts at the top middle and runs clockwise, like a clock
    const startOff = w / 2 - 12; const frac = total > 0 ? Math.min(1, t / total) : 0;
    prog.style.strokeDasharray = `${frac * L} ${L}`; prog.style.strokeDashoffset = String(-startOff);
    const per = L / Math.min(secs, 240); notch.style.strokeDasharray = `1.5 ${Math.max(2, per - 1.5)}`; notch.style.strokeDashoffset = String(-startOff);
    const pt = prog.getPointAtLength(((startOff + frac * L) % L + L) % L), hd = ring.querySelector('.head'); hd.setAttribute('cx', pt.x); hd.setAttribute('cy', pt.y);
    const room = vr.width - (x + w);
    tcChip.hidden = room < 96; tcChip.textContent = tc(t); tcChip.style.left = (x + w + 10) + 'px'; tcChip.style.top = (y + h / 2 - 11) + 'px';
  }

  /* ---------- watch both studios (they re-render their own DOM) ---------- */
  let pend = false;
  const refresh = () => { if (pend) return; pend = true; requestAnimationFrame(() => { pend = false; const s = snd(), v = vid();
    if (s) { decorateMixer(s); placeDial(s); }
    if (v) placeRing(v); }); };
  const mo = new MutationObserver(refresh);
  const watch = () => { [snd(), vid()].forEach(r => { if (r && !r._orbW) { r._orbW = 1; mo.observe(r, { childList: true, subtree: true }); } }); refresh(); };
  watch(); ctx.bus.on('studio', () => setTimeout(watch, 50));
  addEventListener('resize', () => { drawRing(); });
  let last = 0;
  (function loop(now) { requestAnimationFrame(loop); if (!on() || D.hidden) return; const pg = page();
    if (pg === 'sound') { const x = ctx.sound && ctx.sound.x; if (now - last < (x && x.playing ? 33 : 300)) return; last = now; drawDial(); }
    else if (pg === 'video') { const v = ctx.video; if (now - last < (v && v.playing ? 50 : 250)) return; last = now; drawRing(); } })(0);
})();
