// Nexus Studio — crash recovery. The project itself is already autosaved (project.js). This adds WHERE you were:
// every 30 seconds (and when the tab is hidden) it notes the studio, the spot in it (a deep link: time, bar, page, scene,
// layer, object), the text cursor and the scroll positions. If the app closed without saying goodbye (a crash, a dead
// battery, a killed tab), the next open asks in an app dialog whether to go back there. After a normal close it only
// offers it quietly in a toast. Stored in localStorage 'nexus.recover.v1' (small, optional; old saves are untouched).
import { askConfirm } from './commands.js';

const KEY = 'nexus.recover.v1', EVERY = 30000;
const read = () => { try { const r = JSON.parse(localStorage.getItem(KEY) || 'null'); return r && typeof r === 'object' && r.studio ? r : null; } catch (e) { return null; } };

export function initRecover(ctx) {
  const before = read();                                   // what the LAST session left, read before this one overwrites it
  const studio = () => (ctx.plus && ctx.plus.currentStudio ? ctx.plus.currentStudio() : document.body.dataset.page) || 'world';
  const pathOf = el => { const parts = []; let n = el; while (n && n !== document.body && parts.length < 5) { if (n.id) { parts.unshift('#' + CSS.escape(n.id)); break; } const cls = [...n.classList].filter(c => /^[a-z][\w-]*$/i.test(c) && !/^(on|open|active|sel|hover|drag)/.test(c)).slice(0, 2); parts.unshift(n.tagName.toLowerCase() + cls.map(c => '.' + c).join('')); n = n.parentElement; } return parts.join(' > '); };
  function scrolls() { const out = []; const all = document.querySelectorAll('main *, .studio *, #board *, #panel-left, #panel-right'); for (const el of all) { if (out.length >= 8) break; if ((el.scrollTop > 4 || el.scrollLeft > 4) && el.offsetParent !== null) out.push({ p: pathOf(el), y: Math.round(el.scrollTop), x: Math.round(el.scrollLeft) }); } return out; }
  function caret() { const a = document.activeElement; if (!a || !/^(TEXTAREA|INPUT)$/.test(a.tagName) || a.type === 'password') return null; let at = null; try { at = a.selectionStart; } catch (e) { at = null; } return { p: a.dataset && a.dataset.id ? '[data-id="' + a.dataset.id + '"]' : pathOf(a), at }; }
  function capture(clean) {
    if (ctx.booting || ctx.playing) return null; const st = studio(), rec = { v: 1, at: Date.now(), clean: !!clean, studio: st, name: (document.getElementById('proj-name') || {}).value || '' };
    try { rec.link = ctx.link ? ctx.link.here() : ''; } catch (e) { rec.link = ''; }
    try { rec.scroll = scrolls(); rec.caret = caret(); } catch (e) { /* the studio and link are enough */ }
    try { const t = st === 'world' && ctx.getSelected && ctx.getSelected(); if (t) rec.sel = t.name; } catch (e) { /* no selection */ }
    try { localStorage.setItem(KEY, JSON.stringify(rec)); } catch (e) { /* no room: the autosave matters more */ }
    return rec;
  }
  async function restore(rec) {
    rec = rec || before; if (!rec) return false;
    let ok = false; try { ok = rec.link && ctx.link ? await ctx.link.open(rec.link) : (ctx.goStudio(rec.studio === 'chars' ? 'chardesign' : rec.studio), true); } catch (e) { ok = false; }
    await new Promise(r => setTimeout(r, 250));
    (rec.scroll || []).forEach(s => { try { const el = document.querySelector(s.p); if (el) { el.scrollTop = s.y; el.scrollLeft = s.x; } } catch (e) { /* that panel is gone */ } });
    if (rec.caret) try { const el = document.querySelector(rec.caret.p); if (el && el.focus) { el.focus(); if (rec.caret.at != null && el.setSelectionRange) el.setSelectionRange(rec.caret.at, rec.caret.at); } } catch (e) { /* no cursor to put back */ }
    return ok;
  }
  const where = rec => { let d = ''; try { const o = rec.link && ctx.link && ctx.link.parse(rec.link); if (o) d = ctx.link.describe({ ...o, label: '' }); } catch (e) { d = ''; } return d || 'the ' + rec.studio + ' studio'; };
  const ago = t => { const m = Math.max(0, Math.round((Date.now() - t) / 60000)); return m < 1 ? 'a moment ago' : m < 60 ? m + ' min ago' : m < 1440 ? Math.round(m / 60) + ' h ago' : Math.round(m / 1440) + ' days ago'; };
  async function offer(r) {
    const rec = r || before; if (!rec || !rec.at || Date.now() - rec.at > 14 * 864e5) return;
    let n = 0; while (ctx.booting && n++ < 100) await new Promise(r => setTimeout(r, 100));
    await new Promise(r => setTimeout(r, 400));
    if (!ctx.autosaveText || !ctx.autosaveText()) return;                    // nothing was restored, so there is nowhere to go back to
    if (rec.studio === 'world' && !rec.sel && !(rec.scroll || []).length && rec.clean) return;   // already where the app opens
    if (!rec.clean) { if (await askConfirm(ctx, 'Nexus closed without warning ' + ago(rec.at) + '. Your work was saved. Go back to where you were: ' + where(rec) + '?', { title: 'Pick up where you left off', ok: 'Take me back', cancel: 'Stay here' })) restore(rec); }
    else ctx.toast('Last time you were in ' + where(rec) + '.', { ms: 9000, action: { label: 'Go back there', fn: () => restore(rec) } });
  }
  setInterval(() => { if (document.visibilityState !== 'hidden') capture(false); }, EVERY);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') capture(false); });
  window.addEventListener('pagehide', () => capture(true));                  // a normal close says goodbye
  ctx.recover = { capture: () => capture(false), restore, last: () => before, read, offer, key: KEY };
  if (ctx.addCommand) ctx.addCommand({ id: 'recover:back', label: 'Go back to where I was last time', run: async () => { if (!before) ctx.toast('Nothing to go back to yet.'); else await restore(before); } });
  offer();
}
