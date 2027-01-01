// Nexus Studio — Campaign Planner, a world tool in Story & World. It does not keep a second cast or atlas: it is a way of
// looking at what the story bible already holds, plus the things only a campaign needs.
//   Home       an editable banner and title, the premise, and a row of portraits from the bible with campaign roles
//   Map        a Map builder map, the City page block, or the story map picture, with pins linked to Places and
//              characters and coloured zones (districts, danger, quests, safe ground, faction turf); a side list stays in sync
//   Characters one long page per character: portrait, role, goals, secret, relationships, the Story Loops they appear in
//              and where they stand on the map. Goals, fear and secret are the bible entry's own fields, so both sides edit the same words.
//   Explore    places and people grouped by zone, faction or tag, with search
//   Seats      group play inside a class: the host opens a table with one seat per character and shares a four-letter code;
//              players pick a seat, then type a first name or nickname. Nothing else about a player is asked for or kept.
//              Seats live under classes/<CLASS>/tables/<CODE> in the Class Hub's database, so only that class can reach them.
//              Without a class, seats work on this one device for pass-and-play.
// Saved in project.lore.campaign = { title, premise, banner: { style, portrait? }, cast: [charId], roles: { id: role },
//   tags: { id: [tag] }, map: { base, mapId, pins: [{ id, x, y, label, entry }], zones: [{ id, kind, name, x, y, w, h }] },
//   seats: { charId: nickname }, table: { code, cls } }   (pin and zone positions are 0..1 of the map)
import { h } from './ui.js';
import { popMenu, askConfirm } from './commands.js';
import { TYPES } from './story.js';

const uid = () => Math.random().toString(36).slice(2, 9);
const S = v => String(v == null ? '' : v).trim();
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const W = 1200, H = 800;
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const ROLES = [['hero', 'Hero'], ['guide', 'Guide'], ['rival', 'Rival'], ['villain', 'Villain'], ['ally', 'Ally'], ['player', 'Player-controlled'], ['extra', 'Supporting']];
export const ZONES = [['district', 'District', '--ac', '#3de0ff'], ['danger', 'Danger', '--bad', '#f2596b'], ['quest', 'Quest area', '--warn', '#ffb547'], ['safe', 'Safe ground', '--go', '#5cf2a6'], ['faction', 'Faction turf', '--vi', '#7c3aed']];
const BANNERS = [['skyline', 'Skyline'], ['peaks', 'Peaks'], ['nebula', 'Nebula'], ['tide', 'Tide']];
const roleName = r => (ROLES.find(x => x[0] === r) || ROLES[6])[1];
const zoneKind = k => ZONES.find(z => z[0] === k) || ZONES[0];
const css = (v, fb) => { try { return getComputedStyle(document.documentElement).getPropertyValue(v).trim() || fb; } catch (e) { return fb; } };
const zoneColor = k => { const z = zoneKind(k); return css(z[2], z[3]); };
const guessRole = e => { const s = S(e.fields && e.fields.role).toLowerCase(); return /hero|protagon|main/.test(s) ? 'hero' : /mentor|guide|teacher|coach/.test(s) ? 'guide' : /rival/.test(s) ? 'rival' : /villain|antagon|enemy|boss/.test(s) ? 'villain' : /friend|ally|sidekick|partner/.test(s) ? 'ally' : 'extra'; };
// a first name or nickname: letters, spaces, hyphens and apostrophes, up to 20. No emails, numbers or surnames asked for.
export const cleanNick = s => { const t = S(s).replace(/\s+/g, ' '); return /^\p{L}[\p{L}' -]{0,19}$/u.test(t) && t.split(' ').length <= 2 ? t : null; };
const slug = s => S(s).replace(/[^\w -]+/g, '').trim().replace(/\s+/g, '-').toLowerCase() || 'campaign';
const esc = t => String(t == null ? '' : t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export function initCampaign(ctx) {
  let sub = 'home', curChar = null, sel = null, hover = null, tool = 'select', groupBy = 'zone', q = '';
  let joined = null, pollTimer = 0;   // joined = { cls, code } for a player at a table
  try { joined = JSON.parse(sessionStorage.getItem('nexus.camp.seat') || 'null'); } catch (e) { joined = null; }
  const remember = v => { joined = v; try { v ? sessionStorage.setItem('nexus.camp.seat', JSON.stringify(v)) : sessionStorage.removeItem('nexus.camp.seat'); } catch (e) { /* private mode */ } };

  const store = L => { if (!L.campaign || typeof L.campaign !== 'object') L.campaign = {}; const C = L.campaign;
    if (typeof C.title !== 'string') C.title = ''; if (typeof C.premise !== 'string') C.premise = '';
    if (!C.banner || typeof C.banner !== 'object') C.banner = { style: 'skyline' }; if (!Array.isArray(C.cast)) C.cast = [];
    ['roles', 'tags', 'seats'].forEach(k => { if (!C[k] || typeof C[k] !== 'object' || Array.isArray(C[k])) C[k] = {}; });
    if (!C.map || typeof C.map !== 'object') C.map = { base: 'mapb', mapId: null, pins: [], zones: [] }; if (!Array.isArray(C.map.pins)) C.map.pins = []; if (!Array.isArray(C.map.zones)) C.map.zones = [];
    C.cast = C.cast.filter(id => L.entries.some(e => e.id === id && e.type === 'char')); return C; };
  const lore = () => ctx.project.lore || { entries: [] };
  const castOf = (L, C) => C.cast.map(id => L.entries.find(e => e.id === id)).filter(Boolean);
  const started = C => !!(S(C.title) || C.cast.length || C.map.pins.length || C.map.zones.length);
  const portrait = (e, w = 120, hh = 160, cls = 'cm-pic') => ctx.writing2 && ctx.writing2.picEl ? ctx.writing2.picEl(e, cls, w, hh) : h('span', { class: cls + ' cm-noart', 'aria-hidden': 'true' }, S(e.name).slice(0, 1).toUpperCase() || '?');
  const loopsOf = (L, id) => (L.loops || []).filter(l => l.who === id || (l.chars || []).includes(id));
  const relsOf = (L, id) => (L.rels || []).filter(r => r.a === id || r.b === id);
  const relKinds = () => (ctx.bible && ctx.bible.REL_KINDS) || [['friend', 'Friends'], ['rival', 'Rivals'], ['other', 'Linked']];
  const inZone = (p, z) => p.x >= z.x && p.x <= z.x + z.w && p.y >= z.y && p.y <= z.y + z.h;
  const zonesAt = (C, p) => C.map.zones.filter(z => inZone(p, z));
  const pinsOf = (C, id) => C.map.pins.filter(p => p.entry === id);
  const tagsOf = (C, e) => [...new Set([].concat(e.folder ? [e.folder] : [], C.tags[e.id] || []).map(S).filter(Boolean))];
  const factionsOf = (L, e) => { const groups = L.entries.filter(x => x.type === 'group'), low = n => S(n).toLowerCase(), names = new Set((ctx.bible ? ctx.bible.mentionsOf(e) : []).map(low));
    return groups.filter(g => g !== e && (names.has(low(g.name)) || (L.rels || []).some(r => (r.a === e.id && r.b === g.id) || (r.b === e.id && r.a === g.id)) || (ctx.bible ? ctx.bible.mentionsOf(g) : []).map(low).includes(low(e.name)) || low(e.fields && e.fields.who).includes(low(g.name)))); };

  /* ---------- the map: a base picture, then zones, then pins ---------- */
  const baseCache = { key: '', c: null }; let picImg = null, picSrc = '';
  function cityPlan(g, L) { const P = ctx.cityPage ? ctx.cityPage.places() : [], K = (ctx.cityPage && ctx.cityPage.KINDS) || {};
    g.fillStyle = '#0d1a2a'; g.fillRect(0, 0, W, H); g.fillStyle = '#243c2c'; g.beginPath(); g.roundRect(30, 40, W - 60, 560, 18); g.fill();
    g.fillStyle = '#2a2f3c'; g.fillRect(0, 640, W, 120); g.fillStyle = '#8a8679'; g.fillRect(0, 610, W, 30); g.fillRect(0, 760, W, 20);
    g.strokeStyle = '#f2e6b0'; g.lineWidth = 4; g.setLineDash([36, 28]); g.beginPath(); g.moveTo(0, 700); g.lineTo(W, 700); g.stroke(); g.setLineDash([]);
    lots(P.length).forEach((r, i) => { const p = P[i], k = K[p.kind] || { c: '#c9b79a', roof: '#6b4f3a', n: 'Place' };
      g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.roundRect(r.x + 8, r.y + 10, r.w, r.h, 10); g.fill();
      g.fillStyle = k.roof; g.beginPath(); g.roundRect(r.x, r.y, r.w, r.h, 10); g.fill(); g.fillStyle = k.c; g.beginPath(); g.roundRect(r.x + 12, r.y + 12, r.w - 24, r.h - 24, 6); g.fill();
      g.fillStyle = 'rgba(8,12,28,.82)'; g.font = '700 17px Geist, system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; const label = S(p.name).slice(0, 22), tw = g.measureText(label).width + 18;
      g.beginPath(); g.roundRect(r.x + r.w / 2 - tw / 2, r.y + r.h / 2 - 16, tw, 32, 16); g.fill(); g.fillStyle = '#ffffff'; g.fillText(label, r.x + r.w / 2, r.y + r.h / 2 + 1); });
    g.fillStyle = '#4f8a3a'; for (let i = 0; i < 9; i++) { g.beginPath(); g.arc(70 + i * 133, 625, 11, 0, Math.PI * 2); g.fill(); } }
  const lots = n => { const out = [], per = n > 4 ? Math.ceil(n / 2) : Math.max(1, n), rows = n > 4 ? 2 : 1, w = (W - 120 - (per - 1) * 24) / per, hh = rows === 2 ? 240 : 380;
    for (let i = 0; i < n; i++) { const row = Math.floor(i / per), col = i % per; out.push({ x: 60 + col * (w + 24), y: (rows === 2 ? 70 : 140) + row * (hh + 30), w, h: hh }); } return out; };
  function baseCanvas(L, C, onReady) { const M = C.map, T = L.tmap && Array.isArray(L.tmap.maps) ? L.tmap : { maps: [] }, m = T.maps.find(x => x.id === M.mapId) || T.maps[0];
    const P = ctx.cityPage ? ctx.cityPage.places() : [], key = M.base + '|' + (m ? m.id + JSON.stringify(m.props.length + ':' + m.tokens.length + m.ground + m.grid) : '') + '|' + P.map(p => p.name + p.kind).join(',') + '|' + (L._mapImg ? L._mapImg.length : 0);
    if (baseCache.key === key && baseCache.c) return baseCache.c; const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
    if (M.base === 'mapb' && m && ctx.mapBuilder) ctx.mapBuilder.render(m, c);
    else if (M.base === 'city') cityPlan(g, L);
    else if (M.base === 'pic' && L._mapImg) { if (picSrc !== L._mapImg) { picSrc = L._mapImg; picImg = new Image(); picImg.onload = () => { baseCache.key = ''; onReady && onReady(); }; picImg.src = L._mapImg; }
      g.fillStyle = '#0d1a2a'; g.fillRect(0, 0, W, H); if (picImg && picImg.complete && picImg.naturalWidth) { const s = Math.min(W / picImg.naturalWidth, H / picImg.naturalHeight), w = picImg.naturalWidth * s, hh = picImg.naturalHeight * s; g.drawImage(picImg, (W - w) / 2, (H - hh) / 2, w, hh); } else return c; }
    else { g.fillStyle = '#0b1424'; g.fillRect(0, 0, W, H); g.strokeStyle = 'rgba(61,224,255,.14)'; g.lineWidth = 1; g.beginPath(); for (let x = 50; x < W; x += 50) { g.moveTo(x + .5, 0); g.lineTo(x + .5, H); } for (let y = 50; y < H; y += 50) { g.moveTo(0, y + .5); g.lineTo(W, y + .5); } g.stroke(); }
    baseCache.key = key; baseCache.c = c; return c; }
  function paintMap(g, L, C, { chrome = true } = {}) { const base = baseCanvas(L, C, () => chrome && g.canvas.isConnected && paintMap(g, L, C)); g.clearRect(0, 0, W, H); g.drawImage(base, 0, 0);
    const E = id => L.entries.find(e => e.id === id);
    C.map.zones.forEach(z => { const col = zoneColor(z.kind), x = z.x * W, y = z.y * H, w = z.w * W, hh = z.h * H, on = chrome && sel && sel.id === z.id, hv = chrome && hover && hover.id === z.id;
      g.save(); g.globalAlpha = on || hv ? .32 : .2; g.fillStyle = col; g.beginPath(); g.roundRect(x, y, w, hh, 14); g.fill(); g.globalAlpha = 1; g.strokeStyle = col; g.lineWidth = on ? 4 : 2.5; g.setLineDash(z.kind === 'danger' ? [12, 7] : []); g.stroke(); g.setLineDash([]);
      g.font = '700 15px Geist, system-ui, sans-serif'; g.textAlign = 'left'; g.textBaseline = 'middle'; const label = (S(z.name) || zoneKind(z.kind)[1]).slice(0, 28), tw = g.measureText(label).width + 16;
      g.fillStyle = 'rgba(8,12,28,.8)'; g.beginPath(); g.roundRect(x + 8, y + 8, tw, 26, 13); g.fill(); g.fillStyle = col; g.fillText(label, x + 16, y + 21.5);
      if (on) { g.fillStyle = col; g.fillRect(x + w - 8, y + hh - 8, 16, 16); } g.restore(); });
    C.map.pins.forEach((p, i) => { const e = E(p.entry), hue = e ? hueOf(e.type) : css('--ac', '#3de0ff'), x = p.x * W, y = p.y * H, on = chrome && sel && sel.id === p.id, hv = chrome && hover && hover.id === p.id;
      g.save(); if (on || hv) { g.strokeStyle = '#ffffff'; g.lineWidth = 3; g.beginPath(); g.arc(x, y - 22, 20, 0, Math.PI * 2); g.stroke(); }
      g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.ellipse(x + 2, y + 2, 9, 4, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = hue; g.beginPath(); g.arc(x, y - 22, 14, Math.PI * .8, Math.PI * 2.2); g.lineTo(x, y); g.closePath(); g.fill(); g.lineWidth = 2; g.strokeStyle = '#ffffff'; g.stroke();
      g.fillStyle = '#0b1020'; g.font = '800 13px Geist, system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(i + 1), x, y - 21);
      const label = (S(p.label) || (e && e.name) || 'Pin ' + (i + 1)).slice(0, 26); g.font = '600 13px Geist, system-ui, sans-serif'; const tw = g.measureText(label).width + 12;
      g.fillStyle = 'rgba(8,12,28,.8)'; g.beginPath(); g.roundRect(x - tw / 2, y + 5, tw, 20, 10); g.fill(); g.fillStyle = '#ffffff'; g.fillText(label, x, y + 15.5); g.restore(); }); }
  const hueOf = t => (TYPES[t] && TYPES[t].hue) || '#3de0ff';
  const pinName = (L, p, i) => S(p.label) || ((L.entries.find(e => e.id === p.entry) || {}).name) || 'Pin ' + (i + 1);

  /* ---------- small pieces ---------- */
  const navBtn = (k, l) => h('button', { type: 'button', class: sub === k ? 'on' : '', role: 'tab', 'aria-selected': String(sub === k), onclick: () => { sub = k; api_.draw(); } }, l);
  let api_ = null;
  const field = (label, value, onchange, o = {}) => { const id = 'cm-f-' + uid(); const el = h(o.long ? 'textarea' : 'input', { id, class: 'cm-in', value: value || '', placeholder: o.ph || '', maxlength: o.max || 400, rows: o.long ? (o.rows || 3) : null, onchange: ev => onchange(ev.target.value.slice(0, o.max || 400)) }); if (o.long) el.value = value || '';
    return h('label', { class: 'cm-f' + (o.cls ? ' ' + o.cls : ''), for: id }, h('span', null, label, o.note ? h('small', null, ' ' + o.note) : null), el); };
  const roleSelect = (C, e, api, label) => h('select', { class: 'cm-role-pick', 'aria-label': label || 'Campaign role for ' + e.name, onchange: ev => { C.roles[e.id] = ev.target.value; api.save(); api.draw(); } }, ROLES.map(([k, n]) => h('option', { value: k, selected: (C.roles[e.id] || guessRole(e)) === k }, n)));
  const roleBadge = (C, e) => { const r = C.roles[e.id] || guessRole(e); return h('span', { class: 'cm-role cm-r-' + r }, roleName(r)); };
  const openChar = id => { curChar = id; sub = 'chars'; api_.draw(); requestAnimationFrame(() => { const t = document.querySelector('.cm-charpage h3'); if (t) { t.setAttribute('tabindex', '-1'); t.focus(); } }); };
  const addToCast = (C, id) => { if (!C.cast.includes(id)) C.cast.push(id); };

  function bannerArt(C, w = 1200, hh = 300) { const c = document.createElement('canvas'); c.width = w; c.height = hh; const g = c.getContext('2d'), ac = css('--ac', '#3de0ff'), vi = css('--vi', '#7c3aed'), vo = css('--void', '#050814'), st = C.banner.style || 'skyline';
    const bg = g.createLinearGradient(0, 0, 0, hh); bg.addColorStop(0, vo); bg.addColorStop(.6, vi); bg.addColorStop(1, ac); g.fillStyle = bg; g.fillRect(0, 0, w, hh);
    let s = 7; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    g.fillStyle = 'rgba(255,255,255,.8)'; for (let i = 0; i < 90; i++) { g.globalAlpha = .2 + r() * .7; g.fillRect(r() * w, r() * hh * .55, 1.6, 1.6); } g.globalAlpha = 1;
    if (st === 'skyline') { [[.55, 'rgba(5,8,20,.55)'], [.72, 'rgba(5,8,20,.85)']].forEach(([y0, col], k) => { g.fillStyle = col; let x = 0; while (x < w) { const bw = 30 + r() * 70, bh = hh * (1 - y0) + r() * hh * .35; g.fillRect(x, hh - bh, bw - 4, bh); if (k) { g.fillStyle = 'rgba(255,220,140,.7)'; for (let j = 0; j < 6; j++) if (r() < .5) g.fillRect(x + 6 + r() * (bw - 18), hh - bh + 10 + r() * (bh - 20), 4, 5); g.fillStyle = col; } x += bw; } }); }
    else if (st === 'peaks') { [[.45, 'rgba(5,8,20,.45)'], [.62, 'rgba(5,8,20,.8)']].forEach(([y0, col]) => { g.fillStyle = col; g.beginPath(); g.moveTo(0, hh); let x = 0; while (x <= w) { g.lineTo(x, hh * y0 + r() * hh * .3); x += 60 + r() * 90; } g.lineTo(w, hh); g.closePath(); g.fill(); }); }
    else if (st === 'nebula') { for (let i = 0; i < 7; i++) { const x = r() * w, y = r() * hh, rad = 80 + r() * 200, gr = g.createRadialGradient(x, y, 0, x, y, rad); gr.addColorStop(0, i % 2 ? 'rgba(61,224,255,.35)' : 'rgba(240,75,224,.3)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, hh); } }
    else { g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 2; for (let k = 0; k < 6; k++) { g.beginPath(); for (let x = 0; x <= w; x += 10) { const y = hh * .55 + k * 20 + Math.sin(x / 90 + k) * 10; x ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke(); } }
    const v = g.createLinearGradient(0, hh * .4, 0, hh); v.addColorStop(0, 'rgba(5,8,20,0)'); v.addColorStop(1, 'rgba(5,8,20,.75)'); g.fillStyle = v; g.fillRect(0, 0, w, hh); return c; }
  function bannerEl(C, api) { const wrap = h('div', { class: 'cm-banner' }); const art = h('img', { class: 'cm-banner-art', alt: '', src: bannerArt(C).toDataURL('image/jpeg', .85) });
    if (C.banner.portrait && ctx.library && ctx.library.find) { const it = ctx.library.find(C.banner.portrait); if (it) ctx.library.toDataURL(it, 1400).then(s => { if (s) art.src = s; }).catch(() => {}); }
    const title = h('input', { class: 'cm-title', 'aria-label': 'Campaign title', placeholder: 'Name your campaign', maxlength: 70, value: C.title, onchange: ev => { C.title = S(ev.target.value).slice(0, 70); api.save(); } });
    wrap.append(art, h('div', { class: 'cm-banner-in' }, h('span', { class: 'cm-kicker' }, 'Campaign'), title),
      h('div', { class: 'cm-banner-tools' }, h('label', { class: 'cm-mini' }, h('span', { class: 'sr-only' }, 'Banner style'), h('select', { 'aria-label': 'Banner style', onchange: ev => { C.banner.style = ev.target.value; delete C.banner.portrait; api.save(); api.draw(); } }, BANNERS.map(([k, n]) => h('option', { value: k, selected: C.banner.style === k && !C.banner.portrait }, n)))),
        ctx.writing2 && ctx.writing2.choosePicture ? h('button', { type: 'button', onclick: ev => { const o = { name: 'the banner', get portrait() { return C.banner.portrait; }, set portrait(v) { C.banner.portrait = v; }, get pic() { return null; }, set pic(v) { void v; } }; ctx.writing2.choosePicture(ev.currentTarget, o, { save: () => api.save(), draw: () => api.draw() }); } }, 'Use a picture') : null));
    return wrap; }

  /* ---------- Home ---------- */
  function home(L, C, api) { const cast = castOf(L, C), chars = L.entries.filter(e => e.type === 'char'), spare = chars.filter(e => !C.cast.includes(e.id));
    const pinsN = C.map.pins.length, loopsN = new Set(cast.flatMap(e => loopsOf(L, e.id).map(l => l.id))).size, seatsN = Object.values(C.seats).filter(Boolean).length;
    const card = e => h('article', { class: 'cm-card' }, h('button', { type: 'button', class: 'cm-card-pic', 'aria-label': 'Open the character page for ' + e.name, onclick: () => openChar(e.id) }, portrait(e, 120, 160)),
      h('b', null, e.name), roleSelect(C, e, api));
    return [bannerEl(C, api),
      h('div', { class: 'cm-home' }, h('div', { class: 'cm-home-main' },
        field('Premise', C.premise, v => { C.premise = v; api.save(); }, { long: true, rows: 3, max: 800, ph: 'In one or two sentences: where are we, what is wrong, and what will the players try to do?' }),
        h('div', { class: 'sd-line' }, h('h4', null, 'Cast'), h('span', { class: 'hint' }, 'Portraits come from your story bible. Pick each one’s role in the campaign.'), h('span', { class: 'st-spacer' }),
          spare.length ? h('select', { 'aria-label': 'Add a character from your story bible', onchange: ev => { if (ev.target.value) { addToCast(C, ev.target.value); api.save(); api.draw(); } } }, h('option', { value: '' }, 'Add from story bible…'), spare.map(e => h('option', { value: e.id }, e.name))) : null,
          api.btn('New character', () => { const e = { id: uid(), type: 'char', name: 'New character', fields: {}, body: '' }; L.entries.push(e); addToCast(C, e.id); C.roles[e.id] = 'extra'; api.save(); openChar(e.id); }, 'Adds a character to the story bible and this campaign')),
        cast.length ? h('div', { class: 'cm-cast', role: 'list' }, cast.map(e => h('div', { role: 'listitem' }, card(e))))
          : h('div', { class: 'nx-empty cm-empty' }, h('p', null, chars.length ? 'Your story bible has ' + chars.length + (chars.length === 1 ? ' character' : ' characters') + '. Bring them in, and their roles are guessed from what you wrote.' : 'No characters yet. Try the example, or make your first character.'),
            h('div', { class: 'btns' }, chars.length ? api.btn('Bring in my characters', () => { chars.slice(0, 12).forEach(e => { addToCast(C, e.id); if (!C.roles[e.id]) C.roles[e.id] = guessRole(e); }); api.save(); api.draw(); }, null, 'primary') : null, api.btn('Try an example', () => example(L, C, api), 'Adds an example campaign you can change or delete')))),
      h('aside', { class: 'cm-home-side' }, h('h4', null, 'At a glance'),
        h('ul', { class: 'cm-stats' }, [['Characters', cast.length], ['Map pins', pinsN], ['Zones', C.map.zones.length], ['Story loops', loopsN], ['Seats taken', seatsN]].map(([k, v]) => h('li', null, h('b', null, v), h('span', null, k)))),
        h('h4', null, 'Next steps'), h('ol', { class: 'cm-next' }, [
          !S(C.title) && 'Give the campaign a title in the banner.', !S(C.premise) && 'Write the premise.', !cast.length && 'Bring in your cast.',
          cast.length && !pinsN && h('span', null, 'Pin places and people on the ', h('button', { type: 'button', class: 'sy-link', onclick: () => { sub = 'map'; api.draw(); } }, 'map'), '.'),
          cast.length && !loopsN && 'Start a Story Loop from a character page.', cast.length && h('span', null, 'Open ', h('button', { type: 'button', class: 'sy-link', onclick: () => { sub = 'seats'; api.draw(); } }, 'seats'), ' for group play.')].filter(Boolean).slice(0, 4).map(x => h('li', null, x)))))]; }

  function example(L, C, api) { const mk = (type, name, fields, body) => { let e = L.entries.find(x => x.type === type && x.name === name); if (!e) { e = { id: uid(), type, name, fields, body: body || '' }; L.entries.push(e); } return e; };
    const juno = mk('char', 'Juno Vale', { role: 'Hero', want: 'To prove the lighthouse still matters to the harbour town', fear: 'Being the reason the town goes dark', secret: 'She switched the beacon off once, by accident' }, 'A fourteen-year-old tinkerer who fixes anything with a spring in it.');
    const okoro = mk('char', 'Ms Okoro', { role: 'Mentor and guide', want: 'To hand the lighthouse key to someone ready for it', fear: 'That the town has forgotten why the light was built', secret: 'She knows who is draining the batteries' });
    const rook = mk('char', 'Rook', { role: 'Rival', want: 'To win the harbour robotics cup', fear: 'Losing in front of his older sister', secret: 'He is building the same machine as Juno' });
    const gull = mk('char', 'Captain Gull', { role: 'Villain', want: 'A harbour with no light, so no one sees his night boats', fear: 'Daylight questions' });
    const tower = mk('place', 'The Old Lighthouse', { kind: 'Tower on the cliff', feel: 'Windy, salty, loud gulls', secret: 'A tunnel runs from the cellar to the docks' });
    const market = mk('place', 'Lantern Market', { kind: 'Night market', feel: 'Warm lights and noisy stalls' });
    const dock = mk('place', 'Fogwater Docks', { kind: 'Docks', feel: 'Cold fog, creaking boats' });
    const crew = mk('group', 'Night Boat Crew', { goal: 'Move cargo without being seen', leader: 'Captain Gull' }, 'Led by [[Captain Gull]]. They meet at [[Fogwater Docks]].');
    void crew; [[juno, 'hero'], [okoro, 'guide'], [rook, 'rival'], [gull, 'villain']].forEach(([e, r]) => { addToCast(C, e.id); C.roles[e.id] = r; });
    if (!S(C.title)) C.title = 'The Last Light of Fogwater'; if (!S(C.premise)) C.premise = 'The harbour lighthouse keeps fading at night, and boats are getting lost. Juno and her friends have one week to find out why before the town votes to shut it down for good.';
    L.rels = Array.isArray(L.rels) ? L.rels : []; L.rels.push({ id: uid(), a: okoro.id, b: juno.id, kind: 'mentor' }, { id: uid(), a: juno.id, b: rook.id, kind: 'rival' });
    if (!C.map.zones.length) C.map.zones.push({ id: uid(), kind: 'district', name: 'Old Town', x: .04, y: .06, w: .42, h: .5 }, { id: uid(), kind: 'danger', name: 'Fog line', x: .55, y: .55, w: .4, h: .38 }, { id: uid(), kind: 'quest', name: 'Beacon hunt', x: .62, y: .08, w: .3, h: .34 });
    if (!C.map.pins.length) C.map.pins.push({ id: uid(), x: .76, y: .25, label: '', entry: tower.id }, { id: uid(), x: .22, y: .32, label: '', entry: market.id }, { id: uid(), x: .72, y: .78, label: '', entry: dock.id }, { id: uid(), x: .28, y: .4, label: '', entry: juno.id }, { id: uid(), x: .8, y: .72, label: '', entry: gull.id });
    L.loops = Array.isArray(L.loops) ? L.loops : []; if (!L.loops.some(l => l.who === juno.id)) L.loops.push({ id: uid(), name: 'The fading beacon', prev: null, who: juno.id, whoText: juno.name, risk: 'The lighthouse, and the town’s trust in her', urgency: 'The vote is on Sunday', question: 'Can Juno find what is draining the beacon before the vote?', expect: 'A broken wire in the lamp room', actual: 'Fresh bootprints leading into a tunnel under the cellar', rehook: 'Who has been using the lighthouse at night?', ch: '', beat: '', chars: [juno.id, okoro.id] });
    api.save(); api.draw(); ctx.toast('Example campaign added: four characters, three places, zones, pins and a Story Loop. Change anything, or undo it.'); }

  /* ---------- Map ---------- */
  function mapView(L, C, api) { const M = C.map, T = L.tmap && Array.isArray(L.tmap.maps) ? L.tmap.maps : [];
    if (M.base === 'mapb' && !T.length) M.base = L._mapImg ? 'pic' : 'city'; if (M.base === 'pic' && !L._mapImg) M.base = 'city';
    if (sel && !(sel.kind === 'pin' ? M.pins : M.zones).some(x => x.id === sel.id)) sel = null;
    const cv = h('canvas', { class: 'cm-cv', tabindex: 0, role: 'application', 'aria-label': 'Campaign map. Choose Select, Add pin or Draw zone. Arrow keys move the selected pin or zone, Delete removes it. The list beside the map holds the same pins and zones.', 'aria-describedby': 'cm-live' });
    const dpr = Math.min(2, window.devicePixelRatio || 1); cv.width = W * dpr; cv.height = H * dpr; const g = cv.getContext('2d'); g.scale(dpr, dpr);
    const live = h('p', { id: 'cm-live', class: 'sr-only', 'aria-live': 'polite' }), say = s => { live.textContent = s; };
    const paint = () => paintMap(g, L, C); requestAnimationFrame(paint);
    const refresh = () => { paint(); side.replaceChildren(...sidePanel()); };
    const toMap = ev => { const r = cv.getBoundingClientRect(); return [clamp((ev.clientX - r.left) / r.width, 0, 1), clamp((ev.clientY - r.top) / r.height, 0, 1)]; };
    const hit = (x, y) => { for (let i = M.pins.length - 1; i >= 0; i--) { const p = M.pins[i]; if (Math.hypot((p.x - x) * W, (y - p.y) * H + 21) < 19) return { kind: 'pin', id: p.id }; }
      for (let i = M.zones.length - 1; i >= 0; i--) if (inZone({ x, y }, M.zones[i])) return { kind: 'zone', id: M.zones[i].id }; return null; };
    const obj = s => s && (s.kind === 'pin' ? M.pins : M.zones).find(x => x.id === s.id);
    const nameOf = s => { const o = obj(s); return !o ? '' : s.kind === 'pin' ? pinName(L, o, M.pins.indexOf(o)) : (S(o.name) || zoneKind(o.kind)[1]); };
    let drag = null;
    cv.addEventListener('pointerdown', ev => { if (ev.button) return; cv.focus({ preventScroll: true }); const [x, y] = toMap(ev); try { cv.setPointerCapture(ev.pointerId); } catch (e) { /* synthetic */ }
      if (tool === 'pin') { if (M.pins.length >= 80) return ctx.toast('A campaign map holds 80 pins.'); const p = { id: uid(), x, y, label: '', entry: '' }; M.pins.push(p); sel = { kind: 'pin', id: p.id }; api.save(); tool = 'select'; refresh(); say('Pin added. Link it to a place or character in the list.'); focusSel(); return; }
      if (tool === 'zone') { const z = { id: uid(), kind: 'district', name: '', x, y, w: 0, h: 0 }; drag = { mode: 'draw', o: z, x0: x, y0: y }; M.zones.push(z); sel = { kind: 'zone', id: z.id }; return; }
      const o = obj(sel); if (o && sel.kind === 'zone' && Math.abs(x - (o.x + o.w)) * W < 14 && Math.abs(y - (o.y + o.h)) * H < 14) { drag = { mode: 'size', o }; return; }
      const s = hit(x, y); sel = s; if (s) { const it = obj(s); drag = { mode: 'move', o: it, dx: x - it.x, dy: y - it.y, moved: false }; say(nameOf(s) + ' selected.'); } refresh(); });
    cv.addEventListener('pointermove', ev => { const [x, y] = toMap(ev);
      if (!drag) { const hv = tool === 'select' ? hit(x, y) : null; if ((hv && hv.id) !== (hover && hover.id)) { hover = hv; paint(); } cv.style.cursor = tool !== 'select' ? 'crosshair' : hv ? 'grab' : 'default'; return; }
      const o = drag.o; if (drag.mode === 'move') { o.x = clamp(x - drag.dx, 0, drag.o.w != null ? 1 - o.w : 1); o.y = clamp(y - drag.dy, 0, drag.o.h != null ? 1 - o.h : 1); drag.moved = true; }
      else if (drag.mode === 'size') { o.w = clamp(x - o.x, .03, 1 - o.x); o.h = clamp(y - o.y, .03, 1 - o.y); drag.moved = true; }
      else { o.x = Math.min(drag.x0, x); o.y = Math.min(drag.y0, y); o.w = Math.abs(x - drag.x0); o.h = Math.abs(y - drag.y0); } paint(); });
    const up = () => { if (!drag) return; const d = drag; drag = null;
      if (d.mode === 'draw') { if (d.o.w < .03 || d.o.h < .03) { M.zones = M.zones.filter(z => z !== d.o); sel = null; refresh(); return ctx.toast('Drag across the map to draw a zone.'); } tool = 'select'; api.save(); refresh(); say('Zone drawn. Name it and pick its kind in the list.'); focusSel(); return; }
      if (d.moved || d.mode === 'size') { api.save(); refresh(); } };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up); cv.addEventListener('pointerleave', () => { if (hover) { hover = null; paint(); } });
    cv.addEventListener('keydown', k => { if ((k.ctrlKey || k.metaKey) && /^z$/i.test(k.key)) { k.preventDefault(); k.stopPropagation(); return k.shiftKey ? ctx.storyStudio.redo() : ctx.storyStudio.undo(); }
      const o = obj(sel); if (!o) return; const st = k.shiftKey ? .05 : .01, mv = { ArrowLeft: [-st, 0], ArrowRight: [st, 0], ArrowUp: [0, -st], ArrowDown: [0, st] }[k.key];
      if (mv) { k.preventDefault(); k.stopPropagation(); o.x = clamp(o.x + mv[0], 0, o.w != null ? 1 - o.w : 1); o.y = clamp(o.y + mv[1], 0, o.h != null ? 1 - o.h : 1); api.save(); refresh(); say(nameOf(sel) + ' moved.'); }
      else if (k.key === 'Delete' || k.key === 'Backspace') { k.preventDefault(); k.stopPropagation(); remove(); } else if (k.key === 'Escape') { sel = null; refresh(); } });
    const focusSel = () => setTimeout(() => { const f = side.querySelector('.cm-edit input, .cm-edit select'); if (f) f.focus({ preventScroll: true }); }, 0);
    function remove() { const o = obj(sel); if (!o) return; const n = nameOf(sel); if (sel.kind === 'pin') M.pins = M.pins.filter(x => x !== o); else M.zones = M.zones.filter(x => x !== o); sel = null; api.save(); refresh(); say(n + ' removed. Undo brings it back.'); }
    const linkable = L.entries.filter(e => ['place', 'char', 'item', 'group'].includes(e.type));
    function sidePanel() { const o = obj(sel);
      const item = (s, label, extra, col) => { const on = sel && sel.id === s.id; return h('li', { class: on ? 'on' : '', onmouseenter: () => { hover = s; paint(); }, onmouseleave: () => { hover = null; paint(); } },
        h('button', { type: 'button', class: 'cm-li', 'aria-pressed': String(on), onclick: () => { sel = on ? null : s; refresh(); if (!on) { say(label + ' selected.'); focusSel(); } } }, col ? h('i', { class: 'cm-sw', style: '--zc:' + col, 'aria-hidden': 'true' }) : null, h('span', null, label), extra ? h('small', null, extra) : null)); };
      const edit = o ? (sel.kind === 'pin' ? h('fieldset', { class: 'cm-edit' }, h('legend', null, 'Pin ' + (M.pins.indexOf(o) + 1)),
          h('label', { class: 'cm-f' }, h('span', null, 'Linked to'), h('select', { onchange: ev => { o.entry = ev.target.value; api.save(); refresh(); } }, h('option', { value: '' }, 'Nothing (just a label)'), ['place', 'char', 'item', 'group'].map(t => { const list = linkable.filter(e => e.type === t); return list.length ? h('optgroup', { label: { place: 'Places', char: 'Characters', item: 'Items', group: 'Factions' }[t] }, list.map(e => h('option', { value: e.id, selected: o.entry === e.id }, e.name))) : null; }))),
          field('Label', o.label, v => { o.label = S(v).slice(0, 40); api.save(); refresh(); }, { max: 40, ph: o.entry ? 'Uses the entry name' : 'What is here?' }),
          h('div', { class: 'btns' }, o.entry && L.entries.find(e => e.id === o.entry) ? api.btn(L.entries.find(e => e.id === o.entry).type === 'char' ? 'Character page' : 'Open entry', () => { const e = L.entries.find(x => x.id === o.entry); if (e.type === 'char') { addToCast(C, e.id); openChar(e.id); } else api.go(e.id); }) : null, api.btn('Delete pin', remove, null, 'danger')))
        : h('fieldset', { class: 'cm-edit' }, h('legend', null, 'Zone'), field('Name', o.name, v => { o.name = S(v).slice(0, 40); api.save(); refresh(); }, { max: 40, ph: zoneKind(o.kind)[1] }),
          h('label', { class: 'cm-f' }, h('span', null, 'Kind'), h('select', { onchange: ev => { o.kind = ev.target.value; api.save(); refresh(); } }, ZONES.map(([k, n]) => h('option', { value: k, selected: o.kind === k }, n)))),
          h('p', { class: 'hint' }, (() => { const inside = M.pins.filter(p => inZone(p, o)); return inside.length ? 'Inside: ' + inside.map(p => pinName(L, p, M.pins.indexOf(p))).join(', ') : 'No pins inside yet.'; })()),
          h('div', { class: 'btns' }, api.btn('Delete zone', remove, null, 'danger')))) : h('p', { class: 'hint' }, 'Select a pin or zone, on the map or in this list, to edit it. Drag to move; drag a zone’s corner square to resize.');
      const unpinned = L.entries.filter(e => (e.type === 'place' || (e.type === 'char' && C.cast.includes(e.id))) && !M.pins.some(p => p.entry === e.id));
      return [h('div', { class: 'cm-row' }, h('label', { class: 'cm-f' }, h('span', null, 'Map'), h('select', { onchange: ev => { const v = ev.target.value; if (v.startsWith('mapb:')) { M.base = 'mapb'; M.mapId = v.slice(5); } else M.base = v; baseCache.key = ''; api.save(); api.draw(); } },
          T.map(m => h('option', { value: 'mapb:' + m.id, selected: M.base === 'mapb' && (M.mapId ? M.mapId === m.id : m === T[0]) }, 'Map builder: ' + m.name)), h('option', { value: 'city', selected: M.base === 'city' }, 'City page block'),
          L._mapImg ? h('option', { value: 'pic', selected: M.base === 'pic' }, 'Story map picture') : null, h('option', { value: 'grid', selected: M.base === 'grid' }, 'Plain grid')))),
        h('div', { class: 'cm-tools', role: 'group', 'aria-label': 'Map tool' }, [['select', 'Select'], ['pin', 'Add pin'], ['zone', 'Draw zone']].map(([k, n]) => h('button', { type: 'button', class: tool === k ? 'on' : '', 'aria-pressed': String(tool === k), onclick: () => { tool = k; side.replaceChildren(...sidePanel()); cv.focus({ preventScroll: true }); say(k === 'pin' ? 'Click the map to place a pin.' : k === 'zone' ? 'Drag across the map to draw a zone.' : 'Select mode.'); } }, n))),
        edit,
        h('h5', null, 'Pins (' + M.pins.length + ')'), M.pins.length ? h('ul', { class: 'cm-list' }, M.pins.map((p, i) => { const e = L.entries.find(x => x.id === p.entry), z = zonesAt(C, p)[0]; return item({ kind: 'pin', id: p.id }, (i + 1) + '. ' + pinName(L, p, i), [e ? ({ char: 'Character', place: 'Place', item: 'Item', group: 'Faction' }[e.type] || '') : 'Label', z ? 'in ' + (S(z.name) || zoneKind(z.kind)[1]) : ''].filter(Boolean).join(' · ')); })) : h('p', { class: 'hint' }, 'No pins yet. Choose Add pin, then click the map.'),
        unpinned.length ? h('div', { class: 'cm-row' }, api.btn('Pin ' + unpinned.length + ' unpinned', () => { const spots = M.base === 'city' ? lots((ctx.cityPage ? ctx.cityPage.places() : []).length) : [], P = ctx.cityPage ? ctx.cityPage.places() : [];
            unpinned.forEach((e, i) => { const at = P.findIndex(p => p.id === e.id), r = at >= 0 ? spots[at] : null; M.pins.push({ id: uid(), x: r ? (r.x + r.w / 2) / W : .1 + (i % 6) * .15, y: r ? (r.y + r.h * .3) / H : .12 + Math.floor(i / 6) * .14, label: '', entry: e.id }); }); api.save(); refresh(); say(unpinned.length + ' pins added.'); }, 'Adds a pin for every Place and cast member not on the map yet' + (M.base === 'city' ? '; places go on their building' : ''))) : null,
        h('h5', null, 'Zones (' + M.zones.length + ')'), M.zones.length ? h('ul', { class: 'cm-list' }, M.zones.map(z => item({ kind: 'zone', id: z.id }, S(z.name) || zoneKind(z.kind)[1], zoneKind(z.kind)[1] + ' · ' + M.pins.filter(p => inZone(p, z)).length + ' pins', zoneColor(z.kind)))) : h('p', { class: 'hint' }, 'No zones yet. Choose Draw zone, then drag across the map.'),
        h('div', { class: 'cm-legend', 'aria-hidden': 'true' }, ZONES.map(([k, n]) => h('span', null, h('i', { class: 'cm-sw', style: '--zc:' + zoneColor(k) }), n)))]; }
    const side = h('div', { class: 'cm-side' }, ...sidePanel());
    return [h('div', { class: 'sd-line' }, h('h4', null, 'Campaign map'), h('span', { class: 'hint' }, 'Pins link to Places and characters in your story bible. Zones mark districts, danger, quests, safe ground and faction turf.')),
      h('div', { class: 'cm-mapbody' }, h('div', { class: 'cm-stage' }, cv, live), side)]; }

  /* ---------- Characters ---------- */
  function charsView(L, C, api) { const cast = castOf(L, C); if (!cast.length) return [h('div', { class: 'nx-empty cm-empty' }, h('p', null, 'No characters in this campaign yet. Add them from Home.'), api.btn('Go to Home', () => { sub = 'home'; api.draw(); }, null, 'primary'))];
    if (!cast.some(e => e.id === curChar)) curChar = cast[0].id; const e = cast.find(x => x.id === curChar), i = cast.indexOf(e), E = id => L.entries.find(x => x.id === id); e.fields = e.fields || {};
    const list = h('nav', { class: 'cm-charlist', 'aria-label': 'Characters in this campaign' }, cast.map(x => h('button', { type: 'button', class: 'cm-charbtn' + (x === e ? ' on' : ''), 'aria-current': x === e ? 'true' : null, onclick: () => openChar(x.id) }, portrait(x, 48, 64, 'cm-thumb'), h('span', null, h('b', null, x.name), h('small', null, roleName(C.roles[x.id] || guessRole(x)))))));
    const rels = relsOf(L, e.id), others = L.entries.filter(x => x !== e && ['char', 'group', 'place'].includes(x.type)), kinds = relKinds();
    const relList = rels.length ? h('ul', { class: 'cm-rels' }, rels.map(r => { const o = E(r.a === e.id ? r.b : r.a), k0 = kinds.find(x => x[0] === r.kind) || kinds[kinds.length - 1], k = r.kind === 'mentor' && r.b === e.id ? [k0[0], 'Mentored by'] : k0; if (!o) return null;
      return h('li', null, h('span', { class: 'cm-relk' }, k[1]), o.type === 'char' && C.cast.includes(o.id) ? h('button', { type: 'button', class: 'sy-link', onclick: () => openChar(o.id) }, o.name) : h('button', { type: 'button', class: 'sy-link', onclick: () => api.go(o.id) }, o.name),
        h('button', { type: 'button', class: 'cm-x', 'aria-label': 'Remove the link between ' + e.name + ' and ' + o.name, onclick: () => { L.rels = L.rels.filter(x => x !== r); api.save(); api.draw(); } }, '✕')); })) : h('p', { class: 'hint' }, 'No relationships yet.');
    let relTo = '', relKind = kinds[0][0];
    const relAdd = others.length ? h('div', { class: 'cm-row' }, h('select', { 'aria-label': 'Relationship with', onchange: ev => { relTo = ev.target.value; } }, h('option', { value: '' }, 'Link to…'), others.map(o => h('option', { value: o.id }, o.name))),
      h('select', { 'aria-label': 'Kind of relationship', onchange: ev => { relKind = ev.target.value; } }, kinds.map(([k, n]) => h('option', { value: k }, n))),
      api.btn('Add', () => { if (!relTo) return ctx.toast('Pick who they are linked to.'); L.rels = Array.isArray(L.rels) ? L.rels : []; L.rels.push({ id: uid(), a: e.id, b: relTo, kind: relKind }); api.save(); api.draw(); })) : null;
    const loops = loopsOf(L, e.id), pins = pinsOf(C, e.id), zones = [...new Set(pins.flatMap(p => zonesAt(C, p)))];
    const goLoop = id => { if (ctx.storyLoop && ctx.storyLoop.select) ctx.storyLoop.select(id); if (ctx.storyStudio) ctx.storyStudio.show('loop'); };
    const tags = tagsOf(C, e);
    const page = h('article', { class: 'cm-charpage' },
      h('div', { class: 'cm-charhead' }, h('div', { class: 'cm-bigpic' }, portrait(e, 240, 320, 'cm-pic cm-pic-lg'), ctx.writing2 && ctx.writing2.choosePicture ? h('button', { type: 'button', onclick: ev => ctx.writing2.choosePicture(ev.currentTarget, e, { save: () => api.save(), draw: () => api.draw() }) }, 'Change portrait') : null),
        h('div', { class: 'cm-charmeta' }, h('h3', null, e.name), h('div', { class: 'cm-row' }, roleBadge(C, e), h('label', { class: 'cm-f cm-inline' }, h('span', null, 'Campaign role'), roleSelect(C, e, api, 'Campaign role'))),
          field('Role in the story', e.fields.role, v => { e.fields.role = v; api.save(); }, { ph: 'Hero, mentor, the one who knows too much…', max: 120 }),
          field('Goals', e.fields.want, v => { e.fields.want = v; api.save(); }, { long: true, rows: 2, note: '(the bible’s “What they want”)', ph: 'What do they want, and what will they do to get it?' }),
          field('Fear', e.fields.fear, v => { e.fields.fear = v; api.save(); }, { long: true, rows: 2, ph: 'What would they do anything to avoid?' }),
          field('Secret', e.fields.secret, v => { e.fields.secret = v; api.save(); }, { long: true, rows: 2, cls: 'cm-secret', note: '(host only: left out of seats and the player copy)', ph: 'Something the other players do not know yet' }),
          field('Tags', (C.tags[e.id] || []).join(', '), v => { C.tags[e.id] = v.split(',').map(S).filter(Boolean).slice(0, 8); api.save(); }, { ph: 'e.g. harbour, inventor', max: 160, note: e.folder ? '(plus the bible folder “' + e.folder + '”)' : '' }),
          h('div', { class: 'btns' }, api.btn('Open in story bible', () => api.go(e.id), 'The same entry, with notes and links'), i > 0 ? api.btn('← ' + cast[i - 1].name, () => openChar(cast[i - 1].id)) : null, i < cast.length - 1 ? api.btn(cast[i + 1].name + ' →', () => openChar(cast[i + 1].id)) : null,
            api.btn('Leave the campaign', () => { C.cast = C.cast.filter(x => x !== e.id); delete C.seats[e.id]; api.save(); api.draw(); ctx.toast(e.name + ' left the campaign. They stay in the story bible.'); }, 'Removes them from this campaign only')))),
      h('section', { class: 'cm-sec' }, h('h4', null, 'Relationships'), relList, relAdd),
      h('section', { class: 'cm-sec' }, h('h4', null, 'Story Loops'), loops.length ? h('ul', { class: 'cm-loops' }, loops.map(l => { const miss = ctx.storyLoop ? ctx.storyLoop.emptySteps(l) : []; return h('li', null, ctx.storyLoop ? h('span', { class: 'cm-wheel', innerHTML: ctx.storyLoop.wheelSvg(l, { size: 40, labels: false }) }) : null,
          h('div', null, h('button', { type: 'button', class: 'sy-link', onclick: () => goLoop(l.id) }, S(l.name) || 'Untitled loop'), h('small', null, (l.who === e.id ? 'At stake' : 'In the loop') + (S(l.question) ? ' · ' + S(l.question) : '') + (miss.length ? ' · empty: ' + miss.join(', ') : ''))));  }))
        : h('p', { class: 'hint' }, 'Not in any Story Loop yet.'), api.btn('Start a loop for ' + e.name, () => { L.loops = Array.isArray(L.loops) ? L.loops : []; const lp = { id: uid(), name: 'Loop for ' + e.name, prev: null, who: e.id, whoText: e.name, risk: '', urgency: '', question: '', expect: '', actual: '', rehook: '', ch: '', beat: '', chars: [e.id] }; L.loops.push(lp); api.save(); goLoop(lp.id); }, 'A new Story Loop with this character at stake')),
      h('section', { class: 'cm-sec' }, h('h4', null, 'On the map'), pins.length ? h('p', null, pins.length + (pins.length === 1 ? ' pin' : ' pins') + (zones.length ? ', in ' + zones.map(z => S(z.name) || zoneKind(z.kind)[1]).join(', ') : ', outside every zone') + '. ', h('button', { type: 'button', class: 'sy-link', onclick: () => { sel = { kind: 'pin', id: pins[0].id }; sub = 'map'; api.draw(); } }, 'Show on map'))
        : h('p', { class: 'hint' }, 'Not on the map. ', h('button', { type: 'button', class: 'sy-link', onclick: () => { const p = { id: uid(), x: .5, y: .5, label: '', entry: e.id }; C.map.pins.push(p); sel = { kind: 'pin', id: p.id }; sub = 'map'; api.save(); api.draw(); } }, 'Pin ' + e.name + ' in the middle'), ' and drag them into place.')),
      h('section', { class: 'cm-sec' }, h('h4', null, 'Notes from the bible'), S(e.body) ? h('p', { class: 'cm-notes' }, S(ctx.rich ? ctx.rich.plain(e.body, { notes: false }) : e.body).replace(/\[\[([^\]\n]+)\]\]/g, '$1').slice(0, 900)) : h('p', { class: 'hint' }, 'Nothing written yet. Open the entry in the story bible to write about them.'),
        tags.length ? h('div', { class: 'cm-tags' }, tags.map(t => h('span', { class: 'cm-tag' }, t))) : null));
    return [h('div', { class: 'cm-chars' }, list, page)]; }

  /* ---------- Explore ---------- */
  function exploreView(L, C, api) { const items = L.entries.filter(e => e.type === 'place' || (e.type === 'char' && (C.cast.includes(e.id) || !C.cast.length)));
    const hit = e => !q || ((ctx.loreKit ? ctx.loreKit.searchText(e) : (e.name + ' ' + e.body + ' ' + Object.values(e.fields || {}).join(' ')).toLowerCase()) + ' ' + tagsOf(C, e).join(' ').toLowerCase() + ' ' + (C.roles[e.id] ? roleName(C.roles[e.id]).toLowerCase() : '')).includes(q);
    const shown = items.filter(hit), groups = new Map(), put = (k, e) => { if (!groups.has(k)) groups.set(k, []); if (!groups.get(k).includes(e)) groups.get(k).push(e); };
    const none = { zone: 'Not in a zone', faction: 'No faction', tag: 'No tags' }[groupBy];
    shown.forEach(e => { const keys = groupBy === 'zone' ? [...new Set(pinsOf(C, e.id).flatMap(p => zonesAt(C, p).map(z => S(z.name) || zoneKind(z.kind)[1])))] : groupBy === 'faction' ? factionsOf(L, e).map(g => g.name) : tagsOf(C, e); (keys.length ? keys : [none]).forEach(k => put(k, e)); });
    const order = [...groups.keys()].sort((a, b) => (a === none) - (b === none) || a.localeCompare(b));
    const zoneCol = name => { const z = C.map.zones.find(x => (S(x.name) || zoneKind(x.kind)[1]) === name); return z ? zoneColor(z.kind) : null; };
    const card = e => h('li', null, h('button', { type: 'button', class: 'cm-xcard', onclick: () => { if (e.type === 'char') { addToCast(C, e.id); openChar(e.id); } else { const p = pinsOf(C, e.id)[0]; if (p) { sel = { kind: 'pin', id: p.id }; sub = 'map'; api.draw(); } else api.go(e.id); } } },
      portrait(e, 64, 84, 'cm-thumb'), h('span', null, h('b', null, e.name), h('small', null, e.type === 'char' ? roleName(C.roles[e.id] || guessRole(e)) + (S(e.fields && e.fields.want) ? ' · wants ' + S(e.fields.want).slice(0, 60) : '') : 'Place' + (S(e.fields && e.fields.kind) ? ' · ' + S(e.fields.kind) : '') + (pinsOf(C, e.id).length ? '' : ' · not on the map')))));
    const search = h('input', { type: 'search', class: 'cm-search', placeholder: 'Search places and people…', 'aria-label': 'Search places and people', value: q });
    const body = h('div', { class: 'cm-groups', 'aria-live': 'polite' }, order.length ? order.map(k => h('section', { class: 'cm-group' }, h('h5', null, zoneCol(k) ? h('i', { class: 'cm-sw', style: '--zc:' + zoneCol(k), 'aria-hidden': 'true' }) : null, k, h('small', null, ' ' + groups.get(k).length)),
      h('ul', { class: 'cm-xlist' }, groups.get(k).map(card)))) : h('p', { class: 'hint' }, q ? 'Nothing matches “' + q + '”.' : 'No places or people yet.'));
    search.oninput = ev => { q = ev.target.value.trim().toLowerCase(); const pos = ev.target.selectionStart; api.draw(); setTimeout(() => { const s = document.querySelector('.cm-search'); if (s) { s.focus(); try { s.setSelectionRange(pos, pos); } catch (er) { /* search inputs */ } } }, 0); };
    return [h('div', { class: 'sd-line' }, h('h4', null, 'Explore'), h('span', { class: 'hint' }, shown.length + ' of ' + items.length + ' places and people'), h('span', { class: 'st-spacer' }),
        h('div', { class: 'cm-tools', role: 'group', 'aria-label': 'Group by' }, [['zone', 'By zone'], ['faction', 'By faction'], ['tag', 'By tag']].map(([k, n]) => h('button', { type: 'button', class: groupBy === k ? 'on' : '', 'aria-pressed': String(groupBy === k), onclick: () => { groupBy = k; api.draw(); } }, n)))),
      search, body]; }

  /* ---------- Seats ---------- */
  const cloud = () => { const Hb = ctx.classHub; return Hb && Hb.current && Hb.db && Hb.uid ? { db: Hb.db, cls: Hb.current.code, uid: Hb.uid, name: (Hb.current.doc && Hb.current.doc.name) || 'your class', teacher: Hb.current.role === 'teacher' } : null; };
  const tableRef = (c, t) => c.db.doc('classes/' + c.cls + '/tables/' + t), seatRef = (c, t, id) => c.db.doc('classes/' + c.cls + '/tables/' + t + '/seats/' + id);
  let hostSeats = null, joinState = null;   // cached reads for the Seats view
  async function readSeats(c, t) { try { const s = await c.db.collection('classes/' + c.cls + '/tables/' + t + '/seats').get(); return s.docs.map(d => ({ id: d.id, ...d.data() })).filter(x => x.char); } catch (e) { return []; } }
  const nudge = code => { try { if (ctx.collab && ctx.collab.live) ctx.collab.send('camp-seats', { code }).catch(() => {}); } catch (e) { /* not live */ } };
  try { ctx.collab && ctx.collab.on && ctx.collab.on('camp-seats', () => { if (sub === 'seats' && api_) refreshSeats(); }); } catch (e) { /* optional */ }
  async function openTable(L, C, api) { const c = cloud(); if (!c) return; const cast = castOf(L, C); if (!cast.length) return ctx.toast('Add characters to the campaign first.');
    let code = ''; for (let i = 0; i < 8; i++) { const t = Array.from({ length: 4 }, () => ALPHABET[Math.floor(Math.random() * ALPHABET.length)]).join(''); try { const s = await tableRef(c, t).get(); if (!s.exists) { code = t; break; } } catch (e) { return ctx.toast('Could not reach the class. Check your connection.', { err: true }); } }
    if (!code) return ctx.toast('Could not make a code. Try again.', { err: true });
    const share = cast.map(e => ({ id: e.id, name: S(e.name).slice(0, 60), role: roleName(C.roles[e.id] || guessRole(e)), goal: S(e.fields && e.fields.want).slice(0, 200) }));   // never the secret
    try { await tableRef(c, code).set({ host: c.uid, title: S(C.title).slice(0, 70) || 'Campaign', premise: S(C.premise).slice(0, 400), cast: share, open: true, at: Date.now() });
      for (const x of share) await seatRef(c, code, x.id).set({ char: x.id, name: x.name, role: x.role, uid: '', nick: '', at: Date.now() }); } catch (e) { return ctx.toast('Could not open seats. Check your connection.', { err: true }); }
    C.table = { code, cls: c.cls }; api.save(); hostSeats = await readSeats(c, code); api.draw(); ctx.toast('Seats are open. Share the code ' + code + ' with your class.'); }
  async function closeTable(C, api) { const c = cloud(); if (!c || !C.table) return; if (!await askConfirm(ctx, 'Close the table? Everyone leaves their seat.', { title: 'Close seats?', ok: 'Close seats' })) return;
    try { await tableRef(c, C.table.code).update({ open: false, at: Date.now() }); for (const s of await readSeats(c, C.table.code)) await seatRef(c, C.table.code, s.id).set({ ...s, uid: '', nick: '', at: Date.now() }); } catch (e) { /* offline: still forget it here */ }
    nudge(C.table.code); delete C.table; hostSeats = null; api.save(); api.draw(); }
  async function freeSeat(C, s) { const c = cloud(); if (!c || !C.table) return; try { await seatRef(c, C.table.code, s.id).set({ ...s, uid: '', nick: '', at: Date.now() }); } catch (e) { return ctx.toast('Could not free the seat.', { err: true }); } nudge(C.table.code); refreshSeats(); }
  async function findTable(code) { const c = cloud(); if (!c) return; code = S(code).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4); if (code.length !== 4) return ctx.toast('A table code has four letters or numbers.');
    try { const s = await tableRef(c, code).get(); if (!s.exists || !s.data().open) { joinState = null; return ctx.toast('No open table with that code in ' + c.name + '.', { err: true }); } joinState = { code, doc: s.data(), seats: await readSeats(c, code), pick: null }; } catch (e) { return ctx.toast('Could not reach the class.', { err: true }); }
    api_.draw(); }
  async function claim(seatId, nickRaw) { const c = cloud(); if (!c || !joinState) return; const nick = cleanNick(nickRaw); if (!nick) return ctx.toast('Use a first name or nickname: letters only, up to 20, no surname.', { err: true });
    const code = joinState.code; try { const ref = seatRef(c, code, seatId), s = await ref.get(); if (!s.exists) return ctx.toast('That seat is gone.', { err: true }); const d = s.data(); if (d.uid && d.uid !== c.uid) { joinState.seats = await readSeats(c, code); api_.draw(); return ctx.toast('Someone just took that seat. Pick another.', { err: true }); }
      for (const o of await readSeats(c, code)) if (o.uid === c.uid && o.id !== seatId) await seatRef(c, code, o.id).set({ ...o, uid: '', nick: '', at: Date.now() });   // one seat each
      await ref.set({ ...d, uid: c.uid, nick, at: Date.now() }); const back = await ref.get(); if (!back.exists || back.data().uid !== c.uid) { joinState.seats = await readSeats(c, code); api_.draw(); return ctx.toast('Someone just took that seat. Pick another.', { err: true }); } }
    catch (e) { return ctx.toast('Could not take the seat. Check your connection.', { err: true }); }
    remember({ cls: c.cls, code }); joinState.seats = await readSeats(c, code); joinState.pick = null; nudge(code); api_.draw(); ctx.toast('You are in the seat as ' + nick + '.'); }
  async function leave() { const c = cloud(); if (!c || !joined) return; try { for (const o of await readSeats(c, joined.code)) if (o.uid === c.uid) await seatRef(c, joined.code, o.id).set({ ...o, uid: '', nick: '', at: Date.now() }); } catch (e) { /* offline */ } nudge(joined.code); remember(null); joinState = null; api_.draw(); }
  async function refreshSeats() { const c = cloud(); if (!c || !api_) return; const C = store(api_.L()); let changed = false;
    if (C.table && C.table.cls === c.cls) { const s = await readSeats(c, C.table.code); if (JSON.stringify(s) !== JSON.stringify(hostSeats)) { hostSeats = s; changed = true; } }
    const code = (joinState && joinState.code) || (joined && joined.cls === c.cls && joined.code); if (code) { try { const d = await tableRef(c, code).get(); if (d.exists) { const s = await readSeats(c, code), nx = { code, doc: d.data(), seats: s, pick: joinState ? joinState.pick : null }; if (JSON.stringify(nx.seats) !== JSON.stringify(joinState && joinState.seats) || !joinState) { joinState = nx; changed = true; } } } catch (e) { /* offline */ } }
    if (changed && sub === 'seats') api_.draw(); }

  function seatsView(L, C, api) { const c = cloud(), cast = castOf(L, C); clearInterval(pollTimer);
    if (c) { pollTimer = setInterval(() => { if (!document.querySelector('.cm-seats')) return clearInterval(pollTimer); refreshSeats(); }, 5000); if (hostSeats == null && C.table) refreshSeats(); if (!joinState && joined && joined.cls === c.cls) refreshSeats(); }
    const safety = h('p', { class: 'cm-safe' }, 'Seats stay inside your class. Players give only a first name or nickname. Nothing here is public, and secrets are never shared to seats.');
    // host
    const mine = c && C.table && C.table.cls === c.cls;
    const hostCard = h('section', { class: 'cm-sec cm-host' }, h('h4', null, 'Host a table'),
      !c ? h('p', { class: 'hint' }, 'To share seats with classmates, join or open your class in ', h('button', { type: 'button', class: 'sy-link', onclick: () => ctx.classHub && ctx.classHub.open() }, 'Class Hub'), '. Seats on this device work without a class (below).')
        : mine ? [h('p', null, 'Table code ', h('strong', { class: 'cm-code', 'aria-label': 'Table code ' + C.table.code.split('').join(' ') }, C.table.code), ' · in ' + c.name), h('p', { class: 'hint' }, 'Players open Campaign, then Seats, and type this code.'),
          h('ul', { class: 'cm-seatlist' }, (hostSeats || []).map(s => h('li', { class: s.uid ? 'taken' : '' }, h('b', null, s.name), h('small', null, s.role), h('span', { class: 'cm-seat-who' }, s.uid ? s.nick : 'Free'), s.uid ? h('button', { type: 'button', onclick: () => freeSeat(C, s), 'aria-label': 'Free the seat for ' + s.name }, 'Free seat') : null))),
          h('div', { class: 'btns' }, api.btn('Refresh', () => refreshSeats()), api.btn('Close seats', () => closeTable(C, api), null, 'danger'))]
        : [h('p', { class: 'hint' }, cast.length ? 'One seat for each of your ' + cast.length + ' characters. You get a four-letter code to share with ' + c.name + '.' : 'Add characters to the campaign first.'), api.btn('Open seats', () => openTable(L, C, api), null, 'primary')]);
    // join
    const js = joinState, myUid = c && c.uid, mySeat = js && js.seats.find(s => s.uid === myUid);
    const joinCard = c ? h('section', { class: 'cm-sec cm-join' }, h('h4', null, 'Join a table'),
      mySeat ? [h('div', { class: 'cm-you' }, h('p', null, 'You are playing ', h('b', null, mySeat.name), ' (' + mySeat.role + ') as ', h('b', null, mySeat.nick), ' in “' + js.doc.title + '”.'), (js.doc.cast.find(x => x.id === mySeat.char) || {}).goal ? h('p', null, 'Goal: ' + js.doc.cast.find(x => x.id === mySeat.char).goal) : null, S(js.doc.premise) ? h('p', { class: 'hint' }, js.doc.premise) : null),
          h('ul', { class: 'cm-seatlist' }, js.seats.map(s => h('li', { class: s.uid ? 'taken' : '' }, h('b', null, s.name), h('small', null, s.role), h('span', { class: 'cm-seat-who' }, s.uid ? (s.uid === myUid ? 'You' : s.nick) : 'Free')))), api.btn('Leave my seat', () => leave())]
      : js ? [h('p', null, '“' + js.doc.title + '”', S(js.doc.premise) ? h('span', { class: 'hint' }, ' · ' + js.doc.premise) : null), h('p', { class: 'hint' }, 'Step 1: pick a seat. Step 2: type your first name or nickname.'),
          h('ul', { class: 'cm-seatlist', role: 'list' }, js.seats.map(s => h('li', { class: (s.uid ? 'taken' : '') + (js.pick === s.id ? ' pick' : '') }, h('b', null, s.name), h('small', null, s.role), s.uid ? h('span', { class: 'cm-seat-who' }, 'Taken') : h('button', { type: 'button', 'aria-pressed': String(js.pick === s.id), onclick: () => { js.pick = s.id; api.draw(); requestAnimationFrame(() => { const n = document.getElementById('cm-nick'); if (n) n.focus(); }); } }, js.pick === s.id ? 'Picked' : 'Pick this seat')))),
          js.pick ? (() => { const inp = h('input', { id: 'cm-nick', class: 'cm-in', maxlength: 20, autocomplete: 'off', placeholder: 'e.g. Sam', 'aria-describedby': 'cm-nick-help', onkeydown: k => { if (k.key === 'Enter') { k.preventDefault(); claim(js.pick, inp.value); } } });
            return h('div', { class: 'cm-nickrow' }, h('label', { class: 'cm-f', for: 'cm-nick' }, h('span', null, 'Your first name or nickname'), inp), h('small', { id: 'cm-nick-help', class: 'hint' }, 'Letters only, up to 20. No surname, email or numbers.'), api.btn('Sit down', () => claim(js.pick, inp.value), null, 'primary')); })() : null,
          api.btn('Back', () => { joinState = null; api.draw(); })]
      : (() => { const inp = h('input', { class: 'cm-in cm-codein', maxlength: 4, autocomplete: 'off', 'aria-label': 'Table code', placeholder: 'ABCD', onkeydown: k => { if (k.key === 'Enter') { k.preventDefault(); findTable(inp.value); } } });
          return [h('p', { class: 'hint' }, 'Type the four-letter code your host shares.'), h('div', { class: 'cm-row' }, inp, api.btn('Find table', () => findTable(inp.value), null, 'primary'))]; })()) : null;
    // this device
    const localCard = h('section', { class: 'cm-sec cm-local' }, h('h4', null, 'Seats on this device'), h('p', { class: 'hint' }, 'For pass-and-play on one screen. First names or nicknames only.'),
      cast.length ? h('ul', { class: 'cm-seatlist' }, cast.map(e => { const nick = C.seats[e.id];
        if (nick) return h('li', { class: 'taken' }, h('b', null, e.name), h('small', null, roleName(C.roles[e.id] || guessRole(e))), h('span', { class: 'cm-seat-who' }, nick), h('button', { type: 'button', 'aria-label': nick + ' stands up from ' + e.name, onclick: () => { delete C.seats[e.id]; api.save(); api.draw(); } }, 'Stand up'));
        const inp = h('input', { class: 'cm-in', maxlength: 20, autocomplete: 'off', 'aria-label': 'First name or nickname for ' + e.name, placeholder: 'Name or nickname' }), sit = () => { const n = cleanNick(inp.value); if (!n) { ctx.toast('Use a first name or nickname: letters only, up to 20, no surname.', { err: true }); inp.focus(); return; } C.seats[e.id] = n; api.save(); api.draw(); };
        inp.onkeydown = k => { if (k.key === 'Enter') { k.preventDefault(); sit(); } };
        return h('li', null, h('b', null, e.name), h('small', null, roleName(C.roles[e.id] || guessRole(e))), inp, h('button', { type: 'button', onclick: sit }, 'Sit')); })) : h('p', { class: 'hint' }, 'Add characters to the campaign first.'));
    return [h('div', { class: 'sd-line' }, h('h4', null, 'Seats for group play'), h('span', { class: 'hint' }, c ? 'Class: ' + c.name : 'Not in a class right now')), safety, h('div', { class: 'cm-seats' }, hostCard, joinCard, localCard)]; }

  /* ---------- the campaign book ---------- */
  function md(o = {}) { const L = lore(); if (!L.entries) return ''; const C = store(L), host = o.host !== false, cast = castOf(L, C), E = id => L.entries.find(e => e.id === id); if (!started(C)) return '';
    const plain = s => S(ctx.rich ? ctx.rich.plain(s, { notes: false }) : s).replace(/\[\[([^\]\n]+)\]\]/g, '$1'), cell = s => S(s).replace(/\|/g, '/').replace(/\n+/g, ' ');
    const zn = z => S(z.name) || zoneKind(z.kind)[1];
    let out = (o.lead || '') + '# ' + (S(C.title) || 'Campaign') + '\n\n' + (host ? '' : '_Player copy: secrets are left out._\n\n') + (S(C.premise) ? '> ' + S(C.premise).replace(/\n+/g, ' ') + '\n\n' : '');
    if (cast.length) { out += '## Cast\n\n| Character | Role | Goals |\n|---|---|---|\n' + cast.map(e => '| ' + cell(e.name) + ' | ' + roleName(C.roles[e.id] || guessRole(e)) + ' | ' + (cell(e.fields && e.fields.want) || '—') + ' |').join('\n') + '\n\n## Characters\n';
      cast.forEach(e => { const f = e.fields || {}, rels = relsOf(L, e.id).map(r => { const x = E(r.a === e.id ? r.b : r.a), k = relKinds().find(y => y[0] === r.kind); return x ? (r.kind === 'mentor' && r.b === e.id ? 'Mentored by' : k ? k[1] : 'Linked') + ': ' + x.name : null; }).filter(Boolean), loops = loopsOf(L, e.id), pins = pinsOf(C, e.id), zs = [...new Set(pins.flatMap(p => zonesAt(C, p).map(zn)))];
        out += '\n### ' + e.name + ' (' + roleName(C.roles[e.id] || guessRole(e)) + ')\n\n';
        [['Role in the story', f.role], ['Goals', f.want], ['Fear', f.fear], host && ['Secret (host only)', f.secret], ['Relationships', rels.join('; ')], ['Story loops', loops.map(l => S(l.name) || 'Untitled loop').join(', ')], ['On the map', pins.length ? (zs.length ? 'in ' + zs.join(', ') : 'outside every zone') : ''], ['Tags', tagsOf(C, e).join(', ')]].filter(Boolean).forEach(([k, v]) => { if (S(v)) out += '- **' + k + ':** ' + S(v).replace(/\n+/g, ' ') + '\n'; });
        if (S(e.body)) out += '\n' + plain(e.body).slice(0, 2000) + '\n'; }); }
    const M = C.map; if (M.pins.length || M.zones.length) { const T = L.tmap && L.tmap.maps ? L.tmap.maps.find(m => m.id === M.mapId) || L.tmap.maps[0] : null;
      out += '\n## Map\n\nDrawn on: ' + ({ mapb: 'Map builder' + (T ? ' (' + T.name + ')' : ''), city: 'the City page block', pic: 'the story map picture', grid: 'a plain grid' }[M.base] || 'a plain grid') + '\n';
      if (M.zones.length) { out += '\n### Zones\n\n'; M.zones.forEach(z => { const inside = M.pins.filter(p => inZone(p, z)).map(p => pinName(L, p, M.pins.indexOf(p))); out += '- **' + zn(z) + '** (' + zoneKind(z.kind)[1] + ')' + (inside.length ? ': ' + inside.join(', ') : '') + '\n'; }); }
      if (M.pins.length) { out += '\n### Pins\n\n'; M.pins.forEach((p, i) => { const e = E(p.entry), z = zonesAt(C, p); out += (i + 1) + '. **' + pinName(L, p, i) + '**' + (e ? ' (' + ({ char: 'character', place: 'place', item: 'item', group: 'faction' }[e.type] || e.type) + ')' : '') + (z.length ? ' in ' + z.map(zn).join(', ') : '') + '\n'; }); } }
    const places = L.entries.filter(e => e.type === 'place'); if (places.length) { out += '\n## Places\n'; places.forEach(e => { const f = e.fields || {}, zs = [...new Set(pinsOf(C, e.id).flatMap(p => zonesAt(C, p).map(zn)))];
      out += '\n### ' + e.name + '\n\n'; [['Kind', f.kind], ['Mood', f.feel], ['Who is here', f.who], host && ['Secret (host only)', f.secret], ['Zone', zs.join(', ')], ['Factions', factionsOf(L, e).map(g => g.name).join(', ')]].filter(Boolean).forEach(([k, v]) => { if (S(v)) out += '- **' + k + ':** ' + S(v) + '\n'; }); }); }
    const loopIds = new Set(cast.flatMap(e => loopsOf(L, e.id).map(l => l.id))); if (o.loops !== false && loopIds.size && ctx.storyLoop) out += '\n' + ctx.storyLoop.md('').replace(/^## Story loops/m, '## Story loops');
    if (cast.length) out += '\n## Seats\n\n' + cast.map(e => '- ' + e.name + ' (' + roleName(C.roles[e.id] || guessRole(e)) + ')').join('\n') + '\n\n_Players choose a seat and give a first name or nickname at the table. Names are not kept in this book._\n';
    return out; }

  async function offlinePage(host) { const L = lore(), C = store(L), cast = castOf(L, C); const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
    await new Promise(r => { paintMap(g, L, C, { chrome: false }); setTimeout(r, 60); }); paintMap(g, L, C, { chrome: false });
    const mapUrl = (C.map.pins.length || C.map.zones.length) ? c.toDataURL('image/jpeg', .86) : '';
    let banner = bannerArt(C).toDataURL('image/jpeg', .85); if (C.banner.portrait && ctx.library && ctx.library.find) { const it = ctx.library.find(C.banner.portrait); if (it) try { banner = (await ctx.library.toDataURL(it, 1400)) || banner; } catch (e) { /* keep art */ } }
    const pic = async e => { if (e.pic) return e.pic; if (e.portrait && ctx.library && ctx.library.find) { const it = ctx.library.find(e.portrait); if (it) try { const s = await ctx.library.toDataURL(it, 360); if (s) return s; } catch (er) { /* fall back */ } } return ctx.writing2 && ctx.writing2.picEl ? ctx.writing2.picEl(e, 'x', 240, 320).src : ''; };   // the same genre art the gallery shows
    const pics = await Promise.all(cast.map(pic)); const bodyMd = md({ host });
    const mdToHtml = t => esc(t).split('\n').map(l => /^### /.test(l) ? '<h3>' + l.slice(4) + '</h3>' : /^## /.test(l) ? '<h2>' + l.slice(3) + '</h2>' : /^# /.test(l) ? '' : /^&gt; /.test(l) ? '<blockquote>' + l.slice(5) + '</blockquote>' : /^- /.test(l) ? '<li>' + l.slice(2) + '</li>' : /^\d+\. /.test(l) ? '<li>' + l.replace(/^\d+\. /, '') + '</li>' : /^\|[-| ]+\|$/.test(l) ? '' : /^\|/.test(l) ? '<tr>' + l.slice(1, -1).split('|').map(x => '<td>' + x.trim() + '</td>').join('') + '</tr>' : l.trim() ? '<p>' + l + '</p>' : '').filter(Boolean).join('\n').replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/_(.+?)_/g, '<i>$1</i>').replace(/(<li>[\s\S]*?<\/li>)(?!\s*<li>)/g, '$1').replace(/(?:<li>.*<\/li>\n?)+/g, m => '<ul>' + m + '</ul>').replace(/(?:<tr>.*<\/tr>\n?)+/g, m => '<table>' + m.replace(/^(<tr>.*?<\/tr>)/, r => r.replace(/td>/g, 'th>')) + '</table>');
    const cards = cast.map((e, i) => '<figure><img alt="" src="' + pics[i] + '"><figcaption><b>' + esc(e.name) + '</b><span>' + esc(roleName(C.roles[e.id] || guessRole(e))) + '</span></figcaption></figure>').join('');
    // this page is a file on the student's own device: its colours are written out, as the Nexus palette
    const style = 'body{margin:0;background:#050814;color:#e6ebff;font:16px/1.55 system-ui,sans-serif}main{max-width:960px;margin:0 auto;padding:0 20px 60px}header{position:relative;height:260px;overflow:hidden}header img{width:100%;height:100%;object-fit:cover}header h1{position:absolute;left:24px;bottom:18px;margin:0;font-size:44px;line-height:1.05;text-shadow:0 2px 12px #000}header small{position:absolute;left:26px;bottom:76px;letter-spacing:.2em;text-transform:uppercase;color:#3de0ff}.cast{display:flex;flex-wrap:wrap;gap:14px;margin:22px 0}.cast figure{margin:0;width:130px;background:#0d1326;border:1px solid #26304f;border-radius:12px;overflow:hidden}.cast img{width:130px;height:174px;object-fit:cover;display:block}.cast figcaption{padding:6px 8px;display:grid}.cast span{font-size:12px;color:#3de0ff}.map{width:100%;border-radius:12px;border:1px solid #26304f}h2{color:#3de0ff;border-bottom:1px solid #26304f;padding-bottom:4px;margin-top:34px}h3{color:#c9b6ff}blockquote{margin:16px 0;padding:10px 16px;border-left:4px solid #7c3aed;background:#0d1326;border-radius:0 10px 10px 0}li{margin:2px 0}table{border-collapse:collapse;width:100%;margin:10px 0}td,th{border:1px solid #26304f;padding:6px 10px;text-align:left;vertical-align:top}th{background:#0d1326;color:#3de0ff}';
    const html = '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' + esc(S(C.title) || 'Campaign') + '</title><style>' + style + '</style></head><body><header><img alt="" src="' + banner + '"><small>Campaign' + (host ? '' : ' · player copy') + '</small><h1>' + esc(S(C.title) || 'Campaign') + '</h1></header><main>' +
      (cards ? '<div class="cast">' + cards + '</div>' : '') + (mapUrl ? '<h2>Map</h2><img class="map" alt="The campaign map with its pins and zones" src="' + mapUrl + '">' : '') + mdToHtml(bodyMd) + '<p style="margin-top:40px;color:#8a93a8;font-size:13px">Made in Nexus Studio. This page works offline.</p></main></body></html>';
    return html; }
  async function exportBook(kind, host) { const L = lore(), C = store(L); if (!started(C)) return ctx.toast('Start the campaign first: give it a title or bring in a cast.');
    const base = slug(C.title || (ctx.$('proj-name') && ctx.$('proj-name').value)) + (host ? '' : '-player');
    if (kind === 'md') { if (await ctx.download(base + '-campaign-book.md', new Blob([md({ host })], { type: 'text/markdown' }))) ctx.toast('Campaign book saved as Markdown' + (host ? '' : ', without secrets') + '.'); return; }
    const html = await offlinePage(host); if (await ctx.download(base + '-campaign.html', new Blob([html], { type: 'text/html' }))) ctx.toast('Campaign saved as one page that works offline' + (host ? '' : ', without secrets') + '.'); }

  /* ---------- the view ---------- */
  function view(api) { api_ = api; const L = api.L(), C = store(L);
    const exportBtn = h('button', { type: 'button', class: 'primary', 'aria-haspopup': 'menu', onclick: ev => popMenu(ev.currentTarget, [{ head: 'Campaign book' }, { label: 'Markdown book', hint: 'everything, with secrets', run: () => exportBook('md', true) }, { label: 'Markdown player copy', hint: 'secrets left out', run: () => exportBook('md', false) }, '-',
      { label: 'Offline page', hint: 'one HTML file with portraits and the map', run: () => exportBook('html', true) }, { label: 'Offline page, player copy', hint: 'secrets left out', run: () => exportBook('html', false) }]) }, 'Campaign book ▾');
    const nav = h('div', { class: 'cm-nav', role: 'tablist', 'aria-label': 'Campaign pages' }, navBtn('home', 'Home'), navBtn('map', 'Map'), navBtn('chars', 'Characters'), navBtn('explore', 'Explore'), navBtn('seats', 'Seats'));
    const page = sub === 'map' ? mapView(L, C, api) : sub === 'chars' ? charsView(L, C, api) : sub === 'explore' ? exploreView(L, C, api) : sub === 'seats' ? seatsView(L, C, api) : home(L, C, api);
    return h('div', { class: 'sy-main wide cm-main' }, h('section', { class: 'sd-card' }, h('div', { class: 'sd-line cm-top' }, h('h4', null, 'Campaign planner'), nav, h('span', { class: 'st-spacer' }), exportBtn), ...[].concat(page))); }

  // a small card in the story bible, so the link goes both ways
  function entryPanel(e, api) { const L = lore(); if (!L.entries || !L.campaign || !e || !['char', 'place'].includes(e.type)) return null; const C = store(L); if (!started(C)) return null;
    const pins = pinsOf(C, e.id), zs = [...new Set(pins.flatMap(p => zonesAt(C, p).map(z => S(z.name) || zoneKind(z.kind)[1])))], inCast = e.type === 'char' && C.cast.includes(e.id);
    if (!inCast && !pins.length) return e.type === 'char' ? h('section', { class: 'sd-card cm-bible' }, h('h4', null, 'Campaign'), h('p', { class: 'hint' }, e.name + ' is not in “' + (S(C.title) || 'the campaign') + '” yet. '), api.btn('Add to the campaign', () => { addToCast(C, e.id); if (!C.roles[e.id]) C.roles[e.id] = guessRole(e); api.save(); api.draw(); })) : null;
    const go = s => { sub = s; if (e.type === 'char') curChar = e.id; if (s === 'map' && pins[0]) sel = { kind: 'pin', id: pins[0].id }; ctx.storyStudio.show('camp'); };
    return h('section', { class: 'sd-card cm-bible' }, h('h4', null, 'Campaign: ' + (S(C.title) || 'Untitled')), h('p', null, inCast ? [roleBadge(C, e), ' '] : null, pins.length ? 'On the map' + (zs.length ? ' in ' + zs.join(', ') : '') + '.' : 'Not on the campaign map yet.'),
      e.type === 'char' ? field('Secret (host only)', e.fields && e.fields.secret, v => { e.fields = e.fields || {}; e.fields.secret = v; api.save(); }, { long: true, rows: 2, cls: 'cm-secret', ph: 'Something the other players do not know yet' }) : null,
      h('div', { class: 'btns' }, inCast ? api.btn('Character page', () => go('chars')) : null, pins.length ? api.btn('Show on map', () => go('map')) : null)); }

  ctx.campaign = { view, entryPanel, md: lead => md({ host: true, lead, loops: false }), book: o => md(o || {}), mdPlayer: () => md({ host: false }), offlinePage, ROLES, ZONES, cleanNick, show: s => { sub = s; }, openChar: id => { curChar = id; sub = 'chars'; } };
}
