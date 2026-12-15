// Nexus Studio — deep links. A link is text you can paste anywhere: [[video@0:12.5|Intro]], [[art#layer=2&frame=1]],
// [[sound#bar=9]], [[script#scene=3]], [[storyboard#panel=4]], [[design#page=2]], [[world#object=Robot]].
//   ctx.link.make({ studio, time | layer | frame | bar | page | scene | panel | object, label }) -> string
//   ctx.link.here()                  -> a link to where you are now (what "Copy link to here" copies)
//   ctx.link.open(link)              -> goes there
//   ctx.link.render(text)            -> nodes for showing text with its links as buttons (text stays text: nothing is parsed as HTML)
//   ctx.link.buttons(text)           -> just the link buttons found in a text (for places where the text sits in an input)
import { h } from './ui.js';
import { askPrompt } from './commands.js';

const STUDIOS = { video: 'Video', art: 'Art', sound: 'Sound', script: 'Script', storyboard: 'Storyboard', design: 'Design', world: '3D & Games', board: 'Whiteboard', chars: 'Character Design', story: 'Story & World' };
const KEYS = ['time', 'layer', 'frame', 'bar', 'page', 'scene', 'panel', 'object', 'line'];
const RE = /\[\[\s*([a-z]+)\s*(?:@\s*([0-9:.]+))?\s*(?:#([^\]|]*))?(?:\|([^\]]*))?\]\]/gi;
const tc = s => { s = Math.max(0, +s || 0); const m = Math.floor(s / 60), r = +(s - m * 60).toFixed(2); return m + ':' + (r < 10 ? '0' : '') + r; };
const secs = t => { const p = String(t || '').split(':').map(Number); if (p.some(n => !isFinite(n))) return null; return p.reduce((a, n) => a * 60 + n, 0); };

export function parseLink(text) {
  RE.lastIndex = 0; const m = RE.exec(String(text || '')); if (!m) return null; const studio = m[1].toLowerCase(); if (!STUDIOS[studio]) return null;
  const out = { studio }; if (m[2] != null) { const t = secs(m[2]); if (t != null) out.time = t; }
  String(m[3] || '').split('&').forEach(kv => { const i = kv.indexOf('='); if (i < 1) return; const k = kv.slice(0, i).trim().toLowerCase(); let v = kv.slice(i + 1).trim(); try { v = decodeURIComponent(v); } catch (e) { /* as typed */ } if (KEYS.includes(k)) out[k] = k === 'object' || k === 'line' ? v.slice(0, 80) : (isFinite(+v) ? +v : v.slice(0, 80)); });
  if (m[4]) out.label = m[4].trim().slice(0, 60); return out;
}
export function makeLink(o) {
  if (!o || !STUDIOS[o.studio]) return ''; const kv = [];
  KEYS.forEach(k => { if (k !== 'time' && o[k] != null && o[k] !== '') kv.push(k + '=' + (typeof o[k] === 'number' ? o[k] : encodeURIComponent(String(o[k]).slice(0, 80)).replace(/%20/g, ' '))); });
  const label = String(o.label || '').replace(/[\[\]|]/g, '').trim().slice(0, 60);
  return '[[' + o.studio + (o.time != null ? '@' + tc(o.time) : '') + (kv.length ? '#' + kv.join('&') : '') + (label ? '|' + label : '') + ']]';
}
const describe = o => o.label || (STUDIOS[o.studio] + (o.time != null ? ' at ' + tc(o.time) : '') + (o.bar != null ? ' bar ' + o.bar : '') + (o.page != null ? ' page ' + o.page : '') + (o.scene != null ? ' scene ' + o.scene : '') + (o.panel != null ? ' panel ' + o.panel : '') + (o.layer != null ? ' layer ' + o.layer : '') + (o.frame != null ? ' frame ' + o.frame : '') + (o.object ? ': ' + o.object : ''));

export function initLinks(ctx) {
  const studioNow = () => { const s = (ctx.plus && ctx.plus.currentStudio ? ctx.plus.currentStudio() : document.body.dataset.page) || 'world'; return s === 'chardesign' ? 'chars' : s; };
  const later = (fn, n = 0) => new Promise(res => { const go = () => { let ok = false; try { ok = fn() !== false; } catch (e) { ok = false; } if (ok || n++ > 12) res(ok); else setTimeout(go, 120); }; setTimeout(go, 60); });
  async function open(link) {
    const o = typeof link === 'string' ? parseLink(link) : link; if (!o || !STUDIOS[o.studio]) { ctx.toast('That link does not point anywhere in this project.', { err: true }); return false; }
    if (ctx.playing) ctx.stopPlay(); if (ctx.closeModal) ctx.closeModal(); if (studioNow() !== o.studio) ctx.goStudio(o.studio === 'chars' ? 'chardesign' : o.studio);
    let ok = true;
    if (o.studio === 'video') ok = await later(() => { const v = ctx.video; if (!v || !v.open) return false; if (o.time != null) v.seek(Math.min(o.time, Math.max(0, v.total()))); });
    else if (o.studio === 'sound') ok = await later(() => { const s = ctx.sound; if (!s || !s.state) return false; const bpm = s.state.bpm || 100; if (o.bar != null) s.seek(Math.max(0, (o.bar - 1)) * 4 * 60 / bpm); else if (o.time != null) s.seek(o.time); });
    else if (o.studio === 'art') ok = await later(() => (ctx.art && ctx.art.goto ? ctx.art.goto({ frame: o.frame, layer: o.layer }) : false));
    else if (o.studio === 'script') ok = await later(() => (ctx.script && ctx.script.goto ? ctx.script.goto({ scene: o.scene, line: o.line }) : false));
    else if (o.studio === 'storyboard') ok = await later(() => (ctx.storyboard && ctx.storyboard.goto ? ctx.storyboard.goto(o.panel) : false));
    else if (o.studio === 'design') ok = await later(() => (ctx.design && ctx.design.goPage ? ctx.design.goPage(o.page) : false));
    else if (o.studio === 'world' && o.object) { const t = ctx.byNid(o.object) || ctx.byName(o.object); if (t) { ctx.select(t); ctx.focus(t); } else { ok = false; ctx.toast('“' + o.object + '” is not in the world any more.', { err: true }); return false; } }
    if (!ok) ctx.toast('Opened ' + STUDIOS[o.studio] + ', but that exact spot is not there any more.'); return ok;
  }
  function here() {
    const s = studioNow(), o = { studio: s };
    try {
      if (s === 'video' && ctx.video) { o.time = +(+ctx.video.t || 0).toFixed(2); const c = ctx.video.selected && ctx.video.selected(); if (c) o.label = c.name; }
      else if (s === 'sound' && ctx.sound && ctx.sound.state) { const bpm = ctx.sound.state.bpm || 100; o.bar = Math.floor((ctx.sound.time || 0) / (4 * 60 / bpm)) + 1; }
      else if (s === 'art' && ctx.art && ctx.art.where) Object.assign(o, ctx.art.where());
      else if (s === 'script' && ctx.script && ctx.script.where) Object.assign(o, ctx.script.where());
      else if (s === 'storyboard' && ctx.storyboard && ctx.storyboard.where) Object.assign(o, ctx.storyboard.where());
      else if (s === 'design' && ctx.design && ctx.design.where) Object.assign(o, ctx.design.where());
      else if (s === 'world') { const t = ctx.getSelected && ctx.getSelected(); if (t) { o.object = t.name; o.label = t.name; } }
    } catch (e) { /* a plain studio link is still useful */ }
    if (!STUDIOS[o.studio]) o.studio = 'world'; return makeLink(o);
  }
  async function copyHere() { const l = here(); let ok = false; try { await navigator.clipboard.writeText(l); ok = true; } catch (e) { ok = false; }
    if (ok) ctx.toast('Link copied: ' + l + '. Paste it into a task, a comment or a note.', { ms: 6000 }); else await askPrompt(ctx, 'Link to here', { label: 'Copy this text and paste it into a task, a comment or a note.', value: l, maxLength: 200 }); return l; }
  const button = (o, raw) => h('button', { type: 'button', class: 'nx-link', 'data-nx-link': raw, title: 'Go to ' + describe(o), onclick: e => { e.preventDefault(); e.stopPropagation(); open(o); } }, describe(o));
  function render(text) { const s = String(text == null ? '' : text), out = []; let last = 0, m; RE.lastIndex = 0;
    while ((m = RE.exec(s))) { const o = parseLink(m[0]); if (!o) continue; if (m.index > last) out.push(s.slice(last, m.index)); out.push(button(o, m[0])); last = m.index + m[0].length; }
    if (last < s.length) out.push(s.slice(last)); return out; }
  const buttons = text => render(text).filter(x => typeof x !== 'string');
  const find = text => { const out = []; let m; RE.lastIndex = 0; const s = String(text || ''); while ((m = RE.exec(s))) { const o = parseLink(m[0]); if (o) out.push(o); } return out; };
  if (!document.getElementById('nx-links-style')) document.head.append(h('style', { id: 'nx-links-style' }, ':where(.nx-link){min-height:32px;padding:2px 10px;border-radius:999px;font:inherit;cursor:pointer}'));
  ctx.link = { make: makeLink, parse: parseLink, open, here, copyHere, render, buttons, find, describe };
  if (ctx.addCommand) ctx.addCommand({ id: 'link:copy', label: 'Copy link to here', keys: '', run: () => copyHere() });
  if (ctx.addCommand) ctx.addCommand({ id: 'link:open', label: 'Open a link ([[…]])', run: async () => { const t = await askPrompt(ctx, 'Open a link', { label: 'Paste a link such as [[video@0:12]] or [[script#scene=2]].', value: '', maxLength: 200 }); if (t) open(t); } });
}
