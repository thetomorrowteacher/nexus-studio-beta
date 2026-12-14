// One shared transport for the Sound and Video studios (O2). Time is in seconds on the Video timeline;
// Sound maps it to bars through the place its song sits in the video (0 when the song is not in the video).
//   ctx.transport.time / .playing / .bpm / .owner      read-only state
//   ctx.transport.play() / pause() / seek(t)            drive whichever studio is open (both follow)
//   ctx.transport.on(fn) → off()                        fn({ type: 'play'|'pause'|'seek'|'bpm', time, from })
//   ctx.transport.attach(name, driver)                  studios plug in: { time(), playing(), play(), pause(), seek(t), bpm?() }
//   ctx.transport.tell(type, from, time?)               studios report what the user just did there
//   bus 'transport' ({ type, time, from })
export function transport(ctx) {
  if (ctx.transport) return ctx.transport;
  const subs = new Set(), drv = {}; let time = 0, owner = null, busy = false;
  const emit = (type, from) => { const ev = { type, time: T.time, from: from || owner }; subs.forEach(fn => { try { fn(ev); } catch (e) { /* a listener must not stop the transport */ } }); ctx.bus && ctx.bus.emit('transport', ev); };
  const quiet = fn => { if (busy) return; busy = true; try { fn(); } catch (e) { /* the other studio is not ready */ } finally { busy = false; } };
  const here = () => { const s = ctx.studio || document.body.dataset.page; return drv[s] ? s : drv.video && drv.video.has && drv.video.has() ? 'video' : drv.sound ? 'sound' : Object.keys(drv)[0]; };
  const T = {
    get time() { const d = drv[owner]; return d && d.playing() ? d.time() : time; },
    get playing() { return Object.values(drv).some(d => { try { return d.playing(); } catch (e) { return false; } }); },
    get bpm() { try { return (drv.sound && drv.sound.bpm && drv.sound.bpm()) || 120; } catch (e) { return 120; } },
    get owner() { return owner; }, get busy() { return busy; },
    attach(name, d) { drv[name] = d; },
    play() { const d = drv[here()]; if (d) d.play(); },
    pause() { Object.values(drv).forEach(d => { if (d.playing()) d.pause(); }); },
    seek(t) { time = Math.max(0, +t || 0); quiet(() => Object.values(drv).forEach(d => d.seek(time))); emit('seek'); },
    on(fn) { subs.add(fn); return () => subs.delete(fn); },
    tell(type, from, t) {
      if (busy) return; if (Number.isFinite(t)) time = Math.max(0, t);
      if (type === 'play') { owner = from; quiet(() => Object.entries(drv).forEach(([k, d]) => { if (k !== from && d.playing()) d.pause(); })); }   // one studio makes the sound at a time
      else if (type === 'seek' || type === 'pause') quiet(() => Object.entries(drv).forEach(([k, d]) => { if (k !== from && !d.playing()) d.seek(time); }));
      emit(type, from);
    },
  };
  ctx.transport = T; return T;
}
