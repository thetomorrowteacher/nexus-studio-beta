// Nexus Studio — World hub: the story world is the centre that every studio's work hangs from.
// Any lore entry (character, place, item, event…) keeps a list of the things made from it in other studios. Only
// references are stored, never copies:  entry.made = ['art:frame:0', 'obj:<nid>', 'level:2', 'storyboard:panel:<id>', …]
// and entry.portrait = one of those (a picture). A reference is a shared-library item id (any studio's provider), a 3D
// object ('obj:' + its nid) or a 2D game level ('level:' + index). A reference whose thing was deleted shows as missing.
//   ctx.worldHub.panel(entry, redraw)  -> the "Made from this world" card for an entry (story.js shows it)
//   ctx.worldHub.links(entry)          -> resolved references [{ ref, name, studio, thumb, open, missing }]
//   ctx.worldHub.attach(entryId, ref) / detach(entryId, ref) / setPortrait(entryId, ref|null)
//   ctx.worldHub.make(entry, action)   -> opens a studio with the entry filled in and links what was made
//   ctx.worldHub.gather()              -> every entry with its links (for the world showcase page)
import { h } from './ui.js';
import { popMenu, studioName } from './commands.js';

const GO = { game2d: 'world', chars: 'chars', prehome: 'prehome' };      // library "from" ids that open a different studio
const KIND_LABEL = { image: 'Picture', audio: 'Sound', video: 'Video', text: 'Words', palette: 'Palette' };

export function initWorldHub(ctx) {
  const lore = () => { const p = ctx.project; if (!p) return null; if (!p.lore || typeof p.lore !== 'object') p.lore = { entries: [] }; if (!Array.isArray(p.lore.entries)) p.lore.entries = []; return p.lore; };
  const entry = id => { const L = lore(); return L ? L.entries.find(e => e && e.id === id) || null : null; };
  const madeOf = e => Array.isArray(e.made) ? e.made.filter(r => typeof r === 'string') : [];
  const changed = () => { ctx.bus.emit('changed'); ctx.bus.emit('world-links'); };
  const sugg = () => ctx.genre && ctx.genre.suggest ? ctx.genre.suggest() : null;

  function attach(id, ref) { const e = entry(id); if (!e || !ref) return false; const m = madeOf(e); if (!m.includes(ref)) { m.push(ref); e.made = m.slice(-40); changed(); } return true; }
  function detach(id, ref) { const e = entry(id); if (!e) return; e.made = madeOf(e).filter(r => r !== ref); if (!e.made.length) delete e.made; if (e.portrait === ref) delete e.portrait; changed(); }
  function setPortrait(id, ref) { const e = entry(id); if (!e) return; if (ref) e.portrait = ref; else delete e.portrait; changed(); }

  const thumbURL = t => { try { if (typeof t === 'function') t = t(); if (!t) return null; if (typeof t === 'string') return t; if (t.toDataURL) return t.toDataURL('image/png'); } catch (err) { /* a provider that cannot draw its thumb right now */ } return null; };
  function resolve(ref) {
    if (ref.startsWith('obj:')) { const o = ctx.byNid && ctx.byNid(ref.slice(4)); return o ? { ref, name: o.name, studio: 'world', kind: '3D model', open: () => { ctx.goStudio('world'); ctx.select && ctx.select(o); } } : { ref, missing: true, name: '3D model (deleted)', studio: 'world' }; }
    if (ref.startsWith('level:')) { const i = +ref.slice(6), g = ctx.game2d, lv = g && Array.isArray(g.levels) && g.levels[i]; return lv ? { ref, name: lv.name || 'Level ' + (i + 1), studio: 'world', kind: '2D level', open: () => { ctx.goStudio('world'); g.goLevel && g.goLevel(i); } } : { ref, missing: true, name: '2D level (deleted)', studio: 'world' }; }
    const it = ctx.library && ctx.library.find(ref);
    if (!it) { // things that exist but have nothing to show in the library yet (an undrawn panel, a song not started)
      const pr = ctx.project || {};
      if (ref.startsWith('storyboard:panel:')) { const ps = (pr.storyboard && pr.storyboard.panels) || [], i = ps.findIndex(p => p.id === ref.slice(17)); if (i >= 0) return { ref, name: 'Storyboard shot ' + (i + 1), studio: 'storyboard', kind: 'Panel (not drawn yet)', open: () => { ctx.goStudio('storyboard'); ctx.storyboard && ctx.storyboard.goto && ctx.storyboard.goto(i); } }; }
      if (ref === 'sound:song') return { ref, name: 'Song', studio: 'sound', kind: pr.song ? 'Sound' : 'Not started yet', open: () => ctx.goStudio('sound') };
      return { ref, missing: true, name: 'Missing: ' + ref.split(':')[0], studio: ref.split(':')[0] }; }
    const st = GO[it.from] || it.from; return { ref, name: it.name, studio: st, kind: KIND_LABEL[it.kind] || it.kind, img: it.kind === 'image', thumb: thumbURL(it.thumb), colors: it.colors, open: () => ctx.goStudio(st) };
  }
  const links = e => madeOf(e).map(resolve);
  const gather = () => { const L = lore(); return L ? L.entries.filter(e => madeOf(e).length).map(e => ({ entry: e, links: links(e), portrait: e.portrait ? resolve(e.portrait) : null })) : []; };

  // A text item handed to a studio's "take" without going into the library.
  const textItem = (name, text) => ({ id: 'world:text', kind: 'text', name, from: 'worldhub', get: async () => ({ text }) });
  const palItem = () => { const s = sugg(); return s ? { id: 'world:palette', kind: 'palette', name: 'World palette (' + s.name + ')', from: 'worldhub', colors: s.colors.slice(), get: async () => ({ colors: s.colors.slice() }) } : null; };
  const offerPalette = async studio => { const p = palItem(); if (p && ctx.library && ctx.library.targets(p).some(t => t.studio === studio)) await ctx.library.send(p, studio, { quiet: true }); };
  const mainOf = studio => { const it = ctx.library && ctx.library.list().find(i => i.from === studio && i.main); return it ? it.id : null; };
  const blurb = e => String(e.body || '').replace(/\[\[([^\]|]+)(\|[^\]]*)?\]\]/g, '$1').replace(/\s+/g, ' ').trim().slice(0, 220);
  const pickAsset = re => { const a = (ctx.ASSETS || []).find(x => re.test(x.id + ' ' + x.name) && !/^sp_/.test(x.id)); return a ? a.id : 'sign'; };

  // Things you can make from an entry. Each one opens the studio with the entry filled in and links what it made.
  const ACT = {
    portrait: { label: 'Portrait in Art', hint: 'a new picture, with the world palette', run: async e => { ctx.goStudio('art'); await offerPalette('art'); await tick(); return mainOf('art'); } },
    sheet: { label: 'Character sheet', hint: 'sketch, turnaround and palette', run: async () => { ctx.goStudio('chars'); await tick(); return null; } },
    figure: { label: '3D figure', hint: 'a figure in your 3D world', run: async e => { ctx.goStudio('world'); const o = ctx.addAsset && ctx.addAsset('person', { name: e.name }); return o ? 'obj:' + o.userData.nid : null; } },
    prop: { label: '3D prop', hint: 'an object in your 3D world', run: async e => { ctx.goStudio('world'); const o = ctx.addAsset && ctx.addAsset(pickAsset(/chest|crate|gem|coin|box|barrel|crystal/i), { name: e.name }); return o ? 'obj:' + o.userData.nid : null; } },
    marker: { label: '3D scene', hint: 'a sign board named for this place', run: async e => { ctx.goStudio('world'); const o = ctx.addAsset && ctx.addAsset('sign', { name: e.name }); return o ? 'obj:' + o.userData.nid : null; } },
    level: { label: '2D game level', hint: 'a ready-made level to reshape', run: async e => { ctx.goStudio('world'); const g = ctx.game2d; if (!g || !g.starter) return null; const r = g.starter(0); const ls = Array.isArray(g.levels) ? g.levels : []; const i = ls.length - 1; return r === false || i < 0 ? null : 'level:' + i; } },
    theme: { label: 'Theme music in Sound', hint: 'the song, linked to this entry', run: async () => { ctx.goStudio('sound'); await tick(); return mainOf('sound') || 'sound:song'; } },
    ambience: { label: 'Ambience in Sound', hint: 'background sound for this place', run: async () => { ctx.goStudio('sound'); await tick(); return mainOf('sound') || 'sound:song'; } },
    poster: { label: 'Poster in Design', hint: 'title in the genre colour and font', run: async e => { ctx.goStudio('design'); const d = ctx.design; if (!d || !d.addItem) return null; const s = sugg();
      d.addItem({ id: ctx.uid(), t: 'text', x: 60, y: 80, w: 680, h: 90, text: e.name, size: 64, font: s ? s.designFont : 'display', weight: 800, align: 'center', color: s ? s.accent : '#ffffff', lh: 1.15 });
      await offerPalette('design'); await tick(); return mainOf('design'); } },
    panel: { label: 'Storyboard panel', hint: 'a panel with this as the action', run: async e => { ctx.goStudio('storyboard'); const sb = ctx.storyboard; if (!sb || !sb.add) return null; const p = sb.add({ action: e.name + (blurb(e) ? ': ' + blurb(e) : '') }); return p ? 'storyboard:panel:' + p.id : null; } },
    scene: { label: 'Script scene', hint: 'a scene heading and action line', run: async e => { ctx.goStudio('script'); const r = await ctx.library.send(textItem(e.name, 'EXT. ' + e.name.toUpperCase() + ' - DAY\n\n' + (blurb(e) || e.name)), 'script', { quiet: true }); return r && r.ok ? 'script:text' : null; } },
    video: { label: 'Video title card', hint: 'a full-screen title on the timeline', run: async e => { ctx.goStudio('video'); const v = ctx.video; if (!v || !v.addTitle) return null; v.addTitle(false); const c = v.state.clips[v.state.clips.length - 1]; if (c) c.text = e.name; return null; } },
  };
  const tick = () => new Promise(r => setTimeout(r, 250));
  const FOR = { char: ['portrait', 'sheet', 'figure', 'theme', 'poster'], place: ['marker', 'level', 'ambience', 'poster', 'portrait'], item: ['prop', 'portrait', 'poster'], group: ['poster', 'portrait', 'theme'],
    event: ['panel', 'scene', 'video'], lore: ['poster', 'portrait', 'panel'], chapter: ['scene', 'panel', 'video', 'poster'] };

  async function make(e, key) { const a = ACT[key]; if (!a || !e) return; let ref = null;
    try { ref = await a.run(e); } catch (err) { ctx.toast('That could not be made: ' + (err && err.message || err), { err: true }); return; }
    if (ref) { attach(e.id, ref); ctx.toast('Made from "' + e.name + '" and linked to it.', { action: { label: 'Back to the world', fn: () => ctx.goStudio('story') } }); }
    else ctx.toast(a.label + ' is open for "' + e.name + '". When it is ready, choose Send to › Story world entry to link it.', { action: { label: 'Back to the world', fn: () => ctx.goStudio('story') } }); }

  // Everything that could be linked: library items from every studio, 3D objects and 2D levels.
  function candidates() { const out = [];
    (ctx.library ? ctx.library.list() : []).filter(i => i.from !== 'story' && i.from !== 'worldhub' && !/^(storyboard|script):(add|play|delete|video|shots|type|storyboard|dialogue)$/.test(i.id)).forEach(i => out.push({ ref: i.id, name: i.name, group: studioName(GO[i.from] || i.from) || i.from }));
    if (ctx.things) ctx.things().slice(0, 40).forEach(o => out.push({ ref: 'obj:' + o.userData.nid, name: o.name, group: '3D world' }));
    else if (ctx.scene) ctx.scene.children.filter(o => o.userData && o.userData.nid && o.userData.assetId).slice(0, 40).forEach(o => out.push({ ref: 'obj:' + o.userData.nid, name: o.name, group: '3D world' }));
    const g = ctx.game2d; if (g && Array.isArray(g.levels)) g.levels.forEach((lv, i) => out.push({ ref: 'level:' + i, name: lv.name || 'Level ' + (i + 1), group: '2D game' }));
    return out; }
  function linkMenu(anchor, e, redraw) { const have = new Set(madeOf(e)), rows = [], groups = {};
    candidates().filter(c => !have.has(c.ref)).forEach(c => (groups[c.group] = groups[c.group] || []).push(c));
    Object.entries(groups).forEach(([g, cs]) => { rows.push({ head: g }); cs.slice(0, 12).forEach(c => rows.push({ label: c.name, run: () => { attach(e.id, c.ref); redraw && redraw(); } })); });
    if (!rows.length) rows.push({ label: 'Nothing made yet in other studios', disabled: true });
    return popMenu(anchor, rows); }

  function panel(e, redraw) { const ls = links(e), acts = FOR[e.type] || FOR.lore, s = sugg();
    const tile = l => h('div', { class: 'wh-tile' + (l.missing ? ' missing' : '') + (e.portrait === l.ref ? ' portrait' : '') },
      h('button', { type: 'button', class: 'wh-open', disabled: !!l.missing, title: l.missing ? 'This was deleted in its studio' : 'Open it in ' + (studioName(l.studio) || l.studio), onclick: () => l.open && l.open() },
        l.thumb ? h('img', { src: l.thumb, alt: '' }) : l.colors ? h('span', { class: 'wh-sw', 'aria-hidden': 'true' }, l.colors.slice(0, 5).map(c => h('i', { style: 'background:' + c }))) : h('span', { class: 'wh-ic', 'aria-hidden': 'true' }, l.kind || '?'),
        h('strong', null, l.name), h('small', null, (studioName(l.studio) || l.studio) + (l.kind ? ' · ' + l.kind : ''))),
      h('div', { class: 'wh-tools' },
        l.img && !l.missing ? h('button', { type: 'button', 'aria-pressed': String(e.portrait === l.ref), title: 'Use as the portrait on cards and the showcase', onclick: () => { setPortrait(e.id, e.portrait === l.ref ? null : l.ref); redraw && redraw(); } }, e.portrait === l.ref ? 'Portrait ✓' : 'Portrait') : null,
        h('button', { type: 'button', 'aria-label': 'Unlink ' + l.name, title: 'Unlink (the thing itself stays in its studio)', onclick: () => { detach(e.id, l.ref); redraw && redraw(); } }, 'Unlink')));
    return h('section', { class: 'sd-card wh-card' },
      h('div', { class: 'sd-line' }, h('h4', null, 'Made from this world'), h('span', { class: 'hint' }, ls.length ? ls.length + ' linked' : 'Art, 3D, sound, levels, posters and scenes made from "' + e.name + '" show here.'), h('span', { class: 'st-spacer' }),
        h('button', { type: 'button', title: 'Link something already made in another studio', onclick: ev => linkMenu(ev.currentTarget, e, redraw) }, 'Link…')),
      ls.length ? h('div', { class: 'wh-strip', role: 'list' }, ls.map(l => h('div', { role: 'listitem' }, tile(l)))) : null,
      h('div', { class: 'wh-make', role: 'group', 'aria-label': 'Make from ' + e.name }, h('span', { class: 'hint' }, 'Make…'),
        acts.map(k => h('button', { type: 'button', title: ACT[k].hint, onclick: () => make(e, k) }, ACT[k].label))),
      s ? h('p', { class: 'hint wh-pal' }, h('span', { class: 'wh-sw', 'aria-hidden': 'true' }, s.colors.slice(0, 5).map(c => h('i', { style: 'background:' + c }))), ' The ' + s.name + ' palette goes with art and posters made from here. It is only a suggestion: change any colour in the studio.') : null); }

  // Every studio's "Send to" menu gets "Story world entry": pick an entry to link the thing to.
  if (ctx.library) {
    ctx.library.accept('worldhub', { kinds: ['image', 'audio', 'video', 'text', 'palette'], label: 'Story world entry…', when: it => !String(it.id).startsWith('world:') && it.from !== 'story', take: item => new Promise(res => {
      const L = lore(), es = L ? L.entries.filter(e => e && e.type !== 'chapter') : []; if (!es.length) { res({ ok: false, note: 'Add a character, place or item in Story & World first.' }); return; }
      let done = false; const pick = e => { done = true; attach(e.id, item.id); ctx.closeModal(); res({ ok: true, note: '“' + item.name + '” is linked to ' + e.name + '.' }); };
      ctx.modal(h('div', { class: 'wh-pick' }, h('h3', null, 'Link to a world entry'), h('p', { class: 'hint' }, '“' + item.name + '” stays where it is; the entry keeps a link to it.'),
        h('div', { class: 'wh-pick-list' }, es.map(e => h('button', { type: 'button', onclick: () => pick(e) }, e.name, h('small', null, ' ' + (e.type || ''))))),
        h('div', { class: 'btns' }, h('button', { type: 'button', onclick: () => { ctx.closeModal(); if (!done) res({ ok: false }); } }, 'Cancel'))), { label: 'Link to a world entry' }); }) });
    // The genre palette, offered to every studio that takes palettes.
    ctx.library.provide('worldhub', () => { const p = palItem(); return p ? [{ ...p, thumb: null }] : []; });
  }
  ctx.bus.on('genre', () => ctx.library && ctx.library.provide('worldhub', () => { const p = palItem(); return p ? [{ ...p, thumb: null }] : []; }));
  ctx.worldHub = { forType: t => (FOR[t] || ['portrait', 'poster', 'panel']).map(k => [k, ACT[k].label]), panel, links, attach, detach, setPortrait, make, gather, actions: () => Object.keys(ACT) };
}
