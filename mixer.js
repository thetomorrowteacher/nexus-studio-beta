// Nexus Studio — Sound: mixing, mastering and making music together (O14 I and J). Plugs into sound.js through ctx.soundExt and ctx.sound.x.
//   I  buses with their own effects, sends from every channel, groups (a channel's output goes to a bus) · mastering presets on the whole song
//      · a listening preview (phone, earbuds, laptop, club) that is never part of the exported file
//   J  co-production: the song is already shared live in a session (share.js); this adds who-is-where cursors on the tracks, the list of
//      people who worked on it, and "fork my own copy" that carries a credit in the same shape as the Arcade's remix credit.
// Saved inside the song: song.buses = [{ id, name, vol, mute, fx }], channel.out, channel.sends = { busId: amount }, song.master = { preset },
// song.title, song.by = [names from the session], song.remixOf = { name, byName, at, chain }. Old songs load unchanged.
import { h } from './ui.js';
import { rack, slotOf, normSlots } from './fx.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lin = db => Math.pow(10, db / 20);
const MASTER = {
  off: { name: 'Off', about: 'No mastering. The mix plays exactly as it is.' },
  balanced: { name: 'Balanced', about: 'A gentle polish: a little more low end and air, and steadier loudness.', lo: 1, hi: 1.5, hf: 9000, thr: -18, ratio: 2.5, gain: 2 },
  loud: { name: 'Loud and punchy', about: 'Pushes everything forward. Good for dance tracks and trailers.', lo: 2, hi: 2, hf: 8000, thr: -24, ratio: 4, gain: 5 },
  warm: { name: 'Warm', about: 'Fuller lows and softer highs, like an old record.', lo: 3, lf: 120, hi: -2, hf: 8000, thr: -20, ratio: 2, gain: 2 },
  bright: { name: 'Bright pop', about: 'Clear vocals and sparkling highs.', mid: 1.5, hi: 4, hf: 10000, thr: -18, ratio: 2.5, gain: 2 },
  lofi: { name: 'Lo-fi tape', about: 'Narrow and squashed, like a worn cassette.', hp: 120, lp: 5500, thr: -26, ratio: 5, gain: 4 },
  film: { name: 'Film score', about: 'Keeps quiet and loud moments far apart, with deep lows.', lo: 2, lf: 60, hi: 1, thr: -14, ratio: 1.5, gain: 1 },
};
const PREVIEW = {
  off: { name: 'Studio (off)' }, phone: { name: 'Phone speaker', hp: 420, lp: 5200, pk: 4, pf: 2200, mono: true }, earbuds: { name: 'Earbuds', hp: 70, pk: 3, pf: 3000, sh: -2 },
  laptop: { name: 'Laptop', hp: 220, lp: 12000, pk: 2, pf: 1500 }, club: { name: 'Club system', lsh: 7, pk: -2, pf: 400, lp: 14000 } };

function start(ctx) {
  const x = ctx.sound.x, X = ctx.soundExt, S = () => x.S, STEPS = x.STEPS, bus = ctx.bus;
  const buses = () => (S().buses = S().buses || []);
  let preview = 'off', busFx = '';

  /* ---------- I: the extra stages of the mixer graph, built for live playing and for the export alike ---------- */
  function masterStage(c) {
    const lo = c.createBiquadFilter(), mid = c.createBiquadFilter(), hi = c.createBiquadFilter(), hp = c.createBiquadFilter(), lp = c.createBiquadFilter(), comp = c.createDynamicsCompressor(), mk = c.createGain(), lim = c.createDynamicsCompressor();
    lo.type = 'lowshelf'; mid.type = 'peaking'; mid.frequency.value = 3000; mid.Q.value = .8; hi.type = 'highshelf'; hp.type = 'highpass'; lp.type = 'lowpass'; hp.Q.value = lp.Q.value = .7; comp.attack.value = .01; comp.release.value = .2; lim.attack.value = .002; lim.release.value = .1; lim.knee.value = 0;
    const trim = c.createGain(); hp.connect(lo).connect(mid).connect(hi).connect(lp).connect(comp).connect(mk).connect(lim).connect(trim);
    const set = k => { const p = MASTER[k] || MASTER.off, on = p !== MASTER.off; lo.frequency.value = p.lf || 100; lo.gain.value = p.lo || 0; mid.gain.value = p.mid || 0; hi.frequency.value = p.hf || 9000; hi.gain.value = p.hi || 0; hp.frequency.value = p.hp || 10; lp.frequency.value = p.lp || 20000;
      comp.threshold.value = on ? p.thr : 0; comp.ratio.value = on ? p.ratio : 1; mk.gain.value = lin(p.gain || 0); lim.threshold.value = on ? -1 : 0; lim.ratio.value = on ? 20 : 1; trim.gain.value = on ? .9 : 1; };
    return { inp: hp, out: trim, set };
  }
  function previewStage(c) {
    const hp = c.createBiquadFilter(), pk = c.createBiquadFilter(), ls = c.createBiquadFilter(), sh = c.createBiquadFilter(), lp = c.createBiquadFilter(), mono = c.createGain();
    hp.type = 'highpass'; pk.type = 'peaking'; ls.type = 'lowshelf'; ls.frequency.value = 70; sh.type = 'highshelf'; sh.frequency.value = 10000; lp.type = 'lowpass'; hp.Q.value = lp.Q.value = .7; pk.Q.value = 1;
    hp.connect(pk).connect(ls).connect(sh).connect(lp).connect(mono);
    const set = k => { const p = PREVIEW[k] || PREVIEW.off; hp.frequency.value = p.hp || 10; lp.frequency.value = p.lp || 20000; pk.frequency.value = p.pf || 1000; pk.gain.value = p.pk || 0; ls.gain.value = p.lsh || 0; sh.gain.value = p.sh || 0;
      try { mono.channelCountMode = p.mono ? 'explicit' : 'max'; mono.channelCount = p.mono ? 1 : 2; } catch (e) { /* some browsers fix the channel count */ } };
    return { inp: hp, out: mono, set };
  }
  X.rigs.push((r, c, live) => {
    const s = S(); r.bus = {};
    (s.buses || []).forEach(b => { const inp = c.createGain(), g = c.createGain(); b.fx = normSlots(b.fx); g.gain.value = b.mute ? 0 : b.vol ?? .8; inp.connect(r.chain(c, b.fx, g)); g.connect(r.master); const o = { inp, g }; if (live) { o.an = c.createAnalyser(); o.an.fftSize = 256; g.connect(o.an); } r.bus[b.id] = o; });
    s.channels.forEach(ch => { const o = r.ch[ch.id]; if (!o) return; o.sends = {};
      if (ch.out && r.bus[ch.out]) { o.p.disconnect(); o.p.connect(r.bus[ch.out].inp); }
      Object.entries(ch.sends || {}).forEach(([id, amt]) => { if (!r.bus[id] || id === ch.out) return; const sg = c.createGain(); sg.gain.value = clamp(+amt || 0, 0, 1); o.p.connect(sg); sg.connect(r.bus[id].inp); o.sends[id] = sg; }); });
    const ms = masterStage(c); ms.set((s.master && s.master.preset) || 'off'); r.out.disconnect(); r.out.connect(ms.inp); r.ms = ms; let tail = ms.out;
    if (live) { const pv = previewStage(c); pv.set(preview); tail.connect(pv.inp); tail = pv.out; r.pv = pv; }
    tail.connect(r.dest);
  });

  const ADD = [['Reverb bus', 'reverb', 'A shared room. Send a little of each channel here.'], ['Delay bus', 'delay', 'Shared echoes.'], ['Group', '', 'An empty bus. Route several channels into it to move them with one fader.']];
  function addBus(name, fxType) { const bs = buses(); if (bs.length >= 6) return ctx.toast('Six buses is the most a song can hold.'); const b = { id: 'b' + x.uid(), name, vol: .8, fx: fxType ? [slotOf(fxType)] : [] }; bs.push(b); busFx = b.id; x.rerig(); x.save(); x.draw(); return b; }
  function drumGroup() { const b = addBus('Drums', ''); if (!b) return; S().channels.forEach(ch => { if (ch.type === 'drum') ch.out = b.id; }); x.rerig(); x.save(); x.draw(); ctx.toast('Every drum now plays through the Drums group. Its fader moves them all, and effects on it glue them together.'); }
  function removeBus(b) { const s = S(); s.buses = buses().filter(k => k !== b); s.channels.forEach(ch => { if (ch.out === b.id) delete ch.out; if (ch.sends) delete ch.sends[b.id]; }); if (busFx === b.id) busFx = ''; x.rerig(); x.save(); x.draw(); }
  function mixSection() {
    const s = S(), bs = buses(), R = () => x.R;
    const strip = b => h('div', { class: 'mx-strip mxb-strip' + (busFx === b.id ? ' sel' : '') }, h('b', { style: 'border-top:3px solid var(--ai,#8b5cf6)' }, b.name),
      h('div', { class: 'mx-fader' }, h('i', { class: 'mx-meter' }, h('u', { 'data-meter': b.id })), h('input', { type: 'range', class: 'mx-vol', min: 0, max: 100, value: Math.round((b.vol ?? .8) * 100), 'aria-label': b.name + ' volume', oninput: e => { b.vol = e.target.value / 100; const n = R() && R().bus && R().bus[b.id]; if (n && !b.mute) n.g.gain.value = b.vol; x.save(); } })),
      h('div', { class: 'mx-ms' }, x.tog('M', b.mute, () => { b.mute = !b.mute; const n = R() && R().bus && R().bus[b.id]; if (n) n.g.gain.value = b.mute ? 0 : b.vol; x.save(); x.draw(); }, 'Mute ' + b.name)),
      h('button', { type: 'button', class: 'mx-fxbtn' + (busFx === b.id ? ' on' : ''), 'aria-pressed': String(busFx === b.id), title: 'Show the effects on ' + b.name, onclick: () => { busFx = busFx === b.id ? '' : b.id; x.draw(); } }, (b.fx || []).filter(f => f.on !== false).map(f => (ctx.plugins.sound.find(d => d.id === f.type) || {}).short || 'FX').join(' · ') || 'FX +'),
      h('span', { class: 'lx-chips' }, x.btn('Rename', async () => { const nm = await ctx.prompt('Name this bus', { value: b.name, maxLength: 14 }); if (nm && nm.trim()) { b.name = nm.trim().slice(0, 14); x.save(); x.draw(); } }, 'Rename ' + b.name), x.btn('Delete', () => removeBus(b), 'Delete ' + b.name + '. Channels sent here go back to the master.', 'danger')));
    const routing = bs.length ? h('div', { class: 'mxb-scroll' }, h('table', { class: 'mxb-table' }, h('thead', null, h('tr', null, h('th', { scope: 'col' }, 'Channel'), h('th', { scope: 'col' }, 'Output'), bs.map(b => h('th', { scope: 'col' }, 'Send to ' + b.name)))),
      h('tbody', null, s.channels.map(ch => h('tr', null, h('th', { scope: 'row' }, ch.name),
        h('td', null, h('select', { 'aria-label': 'Output of ' + ch.name, onchange: e => { if (e.target.value) ch.out = e.target.value; else delete ch.out; x.rerig(); x.save(); x.draw(); } }, h('option', { value: '' }, 'Master'), bs.map(b => h('option', { value: b.id, selected: ch.out === b.id }, b.name)))),
        bs.map(b => h('td', null, ch.out === b.id ? h('span', { class: 'hint' }, 'in group') : h('input', { type: 'range', min: 0, max: 100, step: 5, value: Math.round(((ch.sends || {})[b.id] || 0) * 100), 'aria-label': 'Send ' + ch.name + ' to ' + b.name, oninput: e => { const v = e.target.value / 100; ch.sends = ch.sends || {}; if (v) ch.sends[b.id] = v; else delete ch.sends[b.id]; const o = R() && R().ch[ch.id], sg = o && o.sends && o.sends[b.id]; if (sg) sg.gain.value = v; }, onchange: () => { x.rerig(); x.save(); } }))))))))
      : h('p', { class: 'hint' }, 'A bus is an extra mixer strip that other channels play into. Add a reverb bus and send a little of every channel to it so they share one room, or make a group to move all your drums with one fader.');
    const bsel = bs.find(b => b.id === busFx);
    const cur = (s.master && s.master.preset) || 'off';
    return [h('section', { class: 'sd-card mxb' }, h('div', { class: 'sd-line' }, h('h4', null, 'Buses, sends and groups'), ADD.map(([n, f, tip]) => x.btn('+ ' + n, () => addBus(n === 'Group' ? 'Group ' + (bs.filter(b => /^Group/.test(b.name)).length + 1) : n, f), tip)), s.channels.some(c => c.type === 'drum') ? x.btn('Group the drums', drumGroup, 'Make a Drums group and route every drum channel into it') : null),
      bs.length ? h('div', { class: 'mx-strips mxb-strips' }, bs.map(strip)) : null, routing,
      bsel ? rack(ctx, { title: 'Effects on ' + bsel.name, slots: bsel.fx = normSlots(bsel.fx), lib: ctx.plugins.sound, changed: st => { if (st) { x.rerig(); x.save(); } }, empty: 'No effects on this bus yet. Press Add effect.' }) : null),
    h('section', { class: 'sd-card mxb' }, h('div', { class: 'sd-line' }, h('h4', null, 'Mastering'), Object.entries(MASTER).map(([k, p]) => x.tog(p.name, k === cur, () => { s.master = { preset: k }; const r = R(); if (r && r.ms) r.ms.set(k); x.save(); x.draw(); }, p.about))),
      h('p', { class: 'hint' }, MASTER[cur].about + ' Mastering is part of the song: it is in the exported file and in the Video studio.'),
      h('div', { class: 'sd-line' }, h('h4', null, 'Hear it on'), Object.entries(PREVIEW).map(([k, p]) => x.tog(p.name, k === preview, () => { preview = k; const r = R(); if (r && r.pv) r.pv.set(k); x.draw(); }, k === 'off' ? 'Listen to the real mix' : 'Hear roughly how the song sounds on a ' + p.name.toLowerCase()))),
      h('p', { class: 'hint' }, preview === 'off' ? 'Check your mix the way listeners will hear it. This only changes what you hear now.' : 'You are hearing a ' + PREVIEW[preview].name.toLowerCase() + ' preview. It is never in the exported file. Switch back to Studio before judging the final sound.'))];
  }
  X.mix.push(mixSection);
  X.chan.push(ch => { const bs = buses(); return bs.length ? h('label', { class: 'lx-row2', title: 'Where this channel plays: straight to the master, or into a group bus' }, h('span', null, 'Output'), h('select', { 'aria-label': 'Output of ' + ch.name, onchange: e => { if (e.target.value) ch.out = e.target.value; else delete ch.out; x.rerig(); x.save(); } }, h('option', { value: '' }, 'Master'), bs.map(b => h('option', { value: b.id, selected: ch.out === b.id }, b.name)))) : null; });

  /* ---------- J: making a song together ---------- */
  const co = () => ctx.collab, live = () => !!(co() && co().live), myName = () => { const m = co() && co().me; return String((m && (m.nick || m.fallback)) || (ctx.review && ctx.review.me && ctx.review.me().name) || 'Me').slice(0, 20); };
  const peers = () => { try { return (co() && co().peers) || []; } catch (e) { return []; } };
  const safeCol = c => /^#[0-9a-f]{3,8}$/i.test(String(c)) ? c : '#22e3f2';
  const curs = new Map(); let showCur = true, lastSent = '', lastAt = 0;
  function paint() { const lane = x.root.querySelector('.lx-lane'); if (!lane) return; lane.querySelectorAll('.co-cur').forEach(e => e.remove()); const fr = x.root.querySelector('.lx-foot-r'), r = S().remixOf;
    if (fr) fr.textContent = r && r.name ? 'Remix of “' + String(r.name).slice(0, 40) + '” by ' + String(r.byName || 'a classmate').slice(0, 60) : '';
    if (!showCur || !live()) return; const now = Date.now(); curs.forEach((c, id) => { if (now - c.at > 7000) return curs.delete(id); lane.append(h('i', { class: 'co-cur', style: `left:${c.bar * x.bw}px;top:${clamp(c.trk, 0, 40) * x.TH}px;--c:${safeCol(c.col)}`, 'aria-hidden': 'true' }, h('small', null, String(c.name || 'Someone').slice(0, 20)))); }); }
  X.rows.push(() => { setTimeout(paint, 0); return null; });
  let hooked = null;
  const hook = () => { const c = co(); if (!c || !c.on || hooked === c) return; hooked = c; c.on('rv', d => { if (!d || d.k !== 'snd.cur' || typeof d.rid !== 'string') return; curs.set(d.rid, { bar: clamp(+d.bar || 0, 0, 999), trk: Math.round(+d.trk) || 0, name: d.by, col: d.col, at: Date.now() }); if (x.open) paint(); }); };
  const rid = Math.random().toString(36).slice(2, 10);
  setInterval(() => { hook(); if (!x.open || !live() || !showCur) return; const cur = (x.ph / STEPS).toFixed(2) + ':' + x.selTrk, now = Date.now(); if (cur === lastSent && now - lastAt < 4000) return; lastSent = cur; lastAt = now;
    const m = co().me || {}; co().send('rv', { k: 'snd.cur', rid, by: myName(), col: m.color, bar: +(x.ph / STEPS).toFixed(2), trk: x.selTrk }).catch(() => {}); if (curs.size) paint(); }, 900);
  bus.on('changed', () => { if (!x.open || !live()) return; const s = S(), n = myName(); s.by = s.by || []; if (!s.by.includes(n) && s.by.length < 12) s.by.push(n); });
  bus.on('collab-state', () => { hook(); if (x.open && x.view === 'co') x.draw(); });
  async function fork() {
    const s = S(), title = (s.title || ((document.getElementById('proj-name') || {}).value || 'My') + ' song').slice(0, 40), others = peers().filter(p => !p.me).map(p => String(p.name || '').slice(0, 20)).filter(Boolean);
    const by = [...new Set([...(s.by || []), ...others])]; const makers = (by.length ? by : [myName()]).slice(0, 8).join(', ');
    if (!await ctx.confirm('Make your own copy of “' + title + '”?' + (live() ? ' You will leave the live session, so your changes stay yours. Everyone else keeps the shared song.' : '') + ' Your copy carries a credit to ' + makers + ' that stays on it.', { title: 'Fork this song', ok: 'Make my copy' })) return;
    if (live()) { try { await co().leave(); } catch (e) { /* already out */ } }
    const prev = s.remixOf; s.remixOf = { name: title, byName: makers, at: Date.now(), ...(prev && prev.name ? { chain: [{ name: String(prev.name).slice(0, 40), byName: String(prev.byName || '').slice(0, 60) }, ...((prev.chain || []).slice(0, 6))] } : {}) };
    s.title = (title.replace(/ remix$/i, '') + ' remix').slice(0, 40); s.by = [myName()]; x.save(); x.draw(); ctx.toast('This copy is yours. It says “Remix of ' + title + ' by ' + makers + '”, and the credit stays when you share it.', { ms: 7000 });
  }
  function coView() {
    const s = S(), ps = peers(), here = ps.filter(p => p.page === 'sound' || p.me), r = s.remixOf;
    const who = live() ? h('div', { class: 'co-people' }, ps.length ? ps.map(p => h('span', { class: 'co-person' }, h('i', { style: 'background:' + safeCol(p.color) }), String(p.name || 'Someone').slice(0, 20) + (p.me ? ' (you)' : ''), h('small', null, p.page === 'sound' || p.me ? 'in Sound' : 'in another studio'))) : h('span', { class: 'hint' }, 'Nobody else is here yet.'))
      : h('p', { class: 'hint' }, 'Start a live session and share the join code. Everyone who joins hears and edits this same song: patterns, regions, chords and the mix all stay in step.');
    return [h('section', { class: 'sd-card' }, h('div', { class: 'sd-line' }, h('h4', null, live() ? 'Live session ' + (co().code || '') : 'Make this song together'),
      co() ? x.btn(live() ? 'Session and join code…' : 'Start or join a session…', () => co().open(), 'Open Multiplayer: start a session, see the join code, or join with a code') : h('span', { class: 'hint' }, 'Live sessions are not available here.'),
      live() ? x.tog('Show where others are', showCur, () => { showCur = !showCur; x.draw(); }, 'Show a marker on the tracks at each person’s playhead, and share yours') : null,
      live() ? h('span', { class: 'hint' }, here.length + (here.length === 1 ? ' person' : ' people') + ' in Sound') : null), who),
    h('section', { class: 'sd-card' }, h('div', { class: 'sd-line' }, h('h4', null, 'Credits'),
      h('label', null, 'Song title', h('input', { type: 'text', value: s.title || '', maxlength: 40, placeholder: 'My song', 'aria-label': 'Song title', onchange: e => { s.title = e.target.value.trim().slice(0, 40) || undefined; x.save(); } })),
      x.btn('Fork my own copy', fork, 'Take your own copy of this song to remix. It keeps a credit to the people who made it.')),
      h('p', null, h('b', null, 'Made by: '), (s.by && s.by.length ? s.by : [myName()]).join(', ')),
      r && r.name ? h('p', { class: 'ac-credit' }, 'Remix of “' + r.name + '” by ' + (r.byName || 'a classmate') + '.' + (r.chain && r.chain.length ? ' Built on ' + r.chain.map(c => '“' + c.name + '” by ' + (c.byName || 'a classmate')).join(', then ') + '.' : '') + ' This credit stays on your song.') : h('p', { class: 'hint' }, 'Names come from the people in your live session. When someone forks the song, their copy says whose song it was remixed from.'))];
  }
  X.views.co = { label: 'Together', draw: coView };
  X.toolbar.push(() => x.btn(live() ? 'Together · ' + peers().length : 'Together', () => { x.view = x.view === 'co' ? '' : 'co'; x.draw(); }, 'Make this song with other people in a live session, see who made it, or fork your own copy to remix'));

  ctx.sound.mix = { addBus, removeBus, drumGroup, presets: Object.keys(MASTER), setMaster: k => { S().master = { preset: MASTER[k] ? k : 'off' }; const r = x.R; if (r && r.ms) r.ms.set(k); x.save(); if (x.open) x.draw(); }, get preview() { return preview; }, setPreview: k => { preview = PREVIEW[k] ? k : 'off'; const r = x.R; if (r && r.pv) r.pv.set(preview); if (x.open) x.draw(); }, fork, cursors: curs };
  if (x.ac) x.rerig();
  if (x.open) x.draw();
}
(function wait(n) { const ctx = window.nexus; if (ctx && ctx.sound && ctx.sound.x && ctx.soundExt && (ctx.booting === false || n > 150)) { try { start(ctx); } catch (e) { console.warn('mixer.js', e); } return; } setTimeout(() => wait(n + 1), 100); })(0);
