// Nexus Studio — the world calendar: each world invents its own way of counting time. Months with their own lengths,
// a week of named days, an era name for the years, moons that wax and wane on their own cycles and yearly festivals.
// The Calendar view shows one month as a grid (events and festivals on their days) and the years as a ribbon with the
// map's eras as bands. Events get an exact date (entry.cal = { y, m, d }); the Timeline and the map era slider read
// dates through ctx.calendar. Stored in project.lore.calendar.
import { h } from './ui.js';

const uid = () => Math.random().toString(36).slice(2, 9);
// starter calendars, one per genre; all names are original
export const PRESETS = {
  plain: { label: 'Twelve months', era: 'Y', eraName: 'Year', months: ['First', 'Second', 'Third', 'Fourth', 'Fifth', 'Sixth', 'Seventh', 'Eighth', 'Ninth', 'Tenth', 'Eleventh', 'Twelfth'].map((n, i) => ({ name: n + ' Month', days: [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][i] })), week: ['Oneday', 'Twoday', 'Threeday', 'Fourday', 'Fiveday', 'Sixday', 'Restday'], moons: [{ name: 'The Moon', cycle: 29 }] },
  gothic: { label: 'Thirteen grey moons', era: 'AL', eraName: 'After the Lamps', months: ['Ashfall', 'Hollowing', 'Rookmonth', 'Thaw', 'Bellmoon', 'Longlight', 'Saltwind', 'Harrow', 'Lanternmoon', 'Fogturn', 'Candlemass', 'Deepfrost', 'The Hush'].map(n => ({ name: n, days: 28 })), week: ['Moonsday', 'Ravensday', 'Inkday', 'Ironday', 'Veilday', 'Bellday', 'Stillday'], moons: [{ name: 'Pale', cycle: 28 }, { name: 'Wraith', cycle: 41 }] },
  cozy: { label: 'Four gentle seasons', era: 'BH', eraName: 'Since the Burrows', months: ['Budding', 'Blossom', 'Honeyweeks', 'Long Sun', 'Berrytime', 'Hearthwind', 'Leaffall', 'Snowsoft'].map(n => ({ name: n, days: 45 })), week: ['Breadday', 'Gardenday', 'Teaday', 'Mendday', 'Marketday', 'Lazyday'], moons: [{ name: 'Lantern Moon', cycle: 30 }] },
  space: { label: 'Station cycles', era: 'SC', eraName: 'Station Cycle', months: Array.from({ length: 10 }, (_, i) => ({ name: 'Cycle ' + (i + 1), days: 36 })), week: ['Shift A', 'Shift B', 'Shift C', 'Shift D', 'Shift E', 'Offshift'], moons: [{ name: 'Kessa', cycle: 17 }, { name: 'Dross', cycle: 53 }, { name: 'Lumen', cycle: 91 }] },
  solar: { label: 'Twin-sun turns', era: 'GR', eraName: 'Green Reckoning', months: ['Seedlight', 'Highsun', 'Brightwater', 'Windharvest', 'Goldturn', 'Restlight'].map(n => ({ name: n, days: 60 })), week: ['Sunrise', 'Seedday', 'Waterday', 'Windday', 'Makeday', 'Shareday', 'Dreamday', 'Starday'], moons: [{ name: 'Solace', cycle: 24 }] },
  hist: { label: 'Old reckoning', era: 'AC', eraName: 'After the Crowning', months: ['Frostmonth', 'Stormmonth', 'Seedmonth', 'Rainmonth', 'Flowermonth', 'Haymonth', 'Harvestmonth', 'Vintagemonth', 'Wolfmonth', 'Fogmonth', 'Darkmonth', 'Yulemonth'].map(n => ({ name: n, days: 30 })), week: ['Lordsday', 'Mill-day', 'Market-day', 'Guildday', 'Fishday', 'Fairday', 'Sabbath'], moons: [{ name: 'Old Moon', cycle: 29 }] } };

export function initCalendar(ctx) {
  const lore = () => ctx.project && ctx.project.lore;
  const C = L => { L = L || lore() || {}; if (!L.calendar || typeof L.calendar !== 'object') { const g = ctx.genre && ctx.genre.get ? ctx.genre.get() : null, base = g && PRESETS[g.id] ? g.id : g && g.base && PRESETS[g.base] ? g.base : 'plain'; L.calendar = JSON.parse(JSON.stringify(PRESETS[base])); L.calendar.preset = base; L.calendar.start = 0; L.calendar.fest = []; L.calendar.at = { y: 1, m: 0 }; }
    const c = L.calendar; c.months = Array.isArray(c.months) && c.months.length ? c.months : PRESETS.plain.months.slice(); c.week = Array.isArray(c.week) && c.week.length ? c.week : PRESETS.plain.week.slice(); c.moons = Array.isArray(c.moons) ? c.moons : []; c.fest = Array.isArray(c.fest) ? c.fest : []; c.at = c.at || { y: 1, m: 0 }; return c; };
  const yearLen = c => c.months.reduce((n, m) => n + Math.max(1, +m.days || 1), 0);
  const dayIndex = (c, y, m, d) => { let n = (y - 1) * yearLen(c); for (let i = 0; i < m; i++) n += Math.max(1, +c.months[i].days || 1); return n + (d - 1) + (+c.start || 0); };   // days since day 1 of year 1
  const weekday = (c, y, m, d) => ((dayIndex(c, y, m, d) % c.week.length) + c.week.length) % c.week.length;
  const moonPhase = (c, moon, y, m, d) => { const k = ((dayIndex(c, y, m, d) % moon.cycle) + moon.cycle) % moon.cycle; return k / moon.cycle; };   // 0 new, .5 full
  const phaseGlyph = p => ['🌑', '🌒', '🌓', '🌔', '🌕', '🌖', '🌗', '🌘'][Math.round(p * 8) % 8];
  const has = () => { const L = lore(); return !!(L && L.calendar); };
  const label = y => { if (!has()) return 'Year ' + y; const c = C(); return y + ' ' + (c.era || ''); };
  const format = cal => { if (!cal) return ''; if (!has()) return 'Year ' + cal.y; const c = C(), mo = c.months[cal.m]; return (cal.d ? cal.d + ' ' : '') + (mo ? mo.name + ', ' : '') + cal.y + ' ' + (c.era || ''); };
  const frac = cal => { if (!cal) return 0; const c = C(); let n = 0; for (let i = 0; i < (cal.m || 0); i++) n += Math.max(1, +c.months[i].days || 1); return (n + (cal.d || 1) - 1) / (yearLen(c) + 1); };

  function view(api) { const L = api.L(), c = C(L), save = () => api.save(), redraw = () => api.draw(), at = c.at;
    at.m = Math.max(0, Math.min(c.months.length - 1, at.m || 0));
    const evs = L.entries.filter(e => e.type === 'event'), onDay = (y, m, d) => evs.filter(e => e.cal && e.cal.y === y && e.cal.m === m && e.cal.d === d), fests = (m, d) => c.fest.filter(f => f.m === m && f.d === d);
    const go = dm => { let m = at.m + dm, y = at.y; while (m < 0) { m += c.months.length; y--; } while (m >= c.months.length) { m -= c.months.length; y++; } at.m = m; at.y = y; save(); redraw(); };
    const mo = c.months[at.m], days = Math.max(1, +mo.days || 1), first = weekday(c, at.y, at.m, 1);
    const cells = []; for (let i = 0; i < first; i++) cells.push(h('div', { class: 'cal-day empty', 'aria-hidden': 'true' }));
    for (let d = 1; d <= days; d++) { const es = onDay(at.y, at.m, d), fs = fests(at.m, d);
      cells.push(h('div', { class: 'cal-day' + (es.length ? ' has' : '') + (fs.length ? ' fest' : ''), role: 'gridcell', 'aria-label': d + ' ' + mo.name + (fs.length ? ', ' + fs.map(f => f.name).join(', ') : '') + (es.length ? ', ' + es.length + ' event' + (es.length > 1 ? 's' : '') : '') },
        h('div', { class: 'cal-top' }, h('b', null, String(d)), h('span', { class: 'cal-moons', 'aria-hidden': 'true' }, c.moons.map(mn => { const p = moonPhase(c, mn, at.y, at.m, d); return Math.abs(p - .5) * mn.cycle < .5 ? h('i', { title: mn.name + ' is full' }, '🌕') : p * mn.cycle < 1 ? h('i', { title: 'New ' + mn.name }, '🌑') : null; }))),
        fs.map(f => h('span', { class: 'cal-fest', title: f.note || f.name }, '✦ ' + f.name)), es.map(e => h('button', { type: 'button', class: 'cal-ev', onclick: () => api.go(e.id) }, e.name)),
        h('button', { type: 'button', class: 'cal-add', 'aria-label': 'Add an event on ' + d + ' ' + mo.name, title: 'Add an event on this day', onclick: () => { const e = ctx.storyStudio && ctx.storyStudio.add ? ctx.storyStudio.add('event', 'Event on ' + d + ' ' + mo.name, { cal: { y: at.y, m: at.m, d }, fields: { when: String(at.y) } }) : null; if (e) api.go(e.id); } }, '+'))); }
    const grid = h('div', { class: 'cal-grid', role: 'grid', 'aria-label': mo.name + ' ' + label(at.y), style: 'grid-template-columns:repeat(' + c.week.length + ',minmax(0,1fr))' }, c.week.map(w => h('div', { class: 'cal-wd', role: 'columnheader' }, w)), cells);
    // the years ribbon: dated events and the map's eras
    const years = evs.filter(e => e.cal).map(e => e.cal.y).concat(((L.map && L.map.eras) || []).map(x => +x.year || 0)).concat([at.y]), y0 = Math.min(...years), y1 = Math.max(...years), span = Math.max(1, y1 - y0), pos = y => ((y - y0) / span * 92 + 4) + '%';
    const ribbon = h('div', { class: 'cal-ribbon', 'aria-label': 'Years from ' + label(y0) + ' to ' + label(y1) }, ((L.map && L.map.eras) || []).slice().sort((a, b) => a.year - b.year).map((x, i, arr) => h('span', { class: 'cal-era', style: 'left:' + pos(+x.year || 0) + ';width:calc(' + pos(arr[i + 1] ? +arr[i + 1].year : y1) + ' - ' + pos(+x.year || 0) + ')', title: 'Map era: ' + x.name }, x.name)),
      evs.filter(e => e.cal).map(e => h('button', { type: 'button', class: 'cal-dot', style: 'left:' + pos(e.cal.y), title: format(e.cal) + ': ' + e.name, 'aria-label': e.name + ', ' + format(e.cal), onclick: () => { at.y = e.cal.y; at.m = e.cal.m; save(); redraw(); } })), h('span', { class: 'cal-now', style: 'left:' + pos(at.y), title: 'The month you are looking at' }),
      h('small', { class: 'cal-y0' }, label(y0)), h('small', { class: 'cal-y1' }, label(y1)));
    const yIn = h('input', { type: 'number', value: at.y, 'aria-label': 'Year', style: 'width:90px' }); yIn.onchange = () => { at.y = Math.round(+yIn.value || 1); save(); redraw(); }; yIn.onkeydown = e => e.stopPropagation();
    const main = h('section', { class: 'cal-main' }, h('header', { class: 'cal-head' }, h('button', { type: 'button', 'aria-label': 'Previous month', onclick: () => go(-1) }, '‹'), h('h3', null, mo.name), yIn, h('span', null, c.era || ''), h('button', { type: 'button', 'aria-label': 'Next month', onclick: () => go(1) }, '›'),
      h('span', { class: 'st-spacer' }), h('span', { class: 'hint' }, days + ' days · a year has ' + yearLen(c) + ' days in ' + c.months.length + ' months')), grid, h('h4', null, 'Through the years'), ribbon);
    return h('div', { class: 'cal' }, main, setup(c, save, redraw)); }

  function setup(c, save, redraw) { const inp = (o, k, ph, w) => { const el = h('input', { value: o[k] ?? '', placeholder: ph || '', style: w ? 'width:' + w : null, 'aria-label': ph || k }); el.onchange = () => { o[k] = el.value.slice(0, 40); save(); redraw(); }; el.onkeydown = e => e.stopPropagation(); return el; };
    const numIn = (o, k, min, max, lab) => { const el = h('input', { type: 'number', min, max, value: o[k], style: 'width:64px', 'aria-label': lab }); el.onchange = () => { o[k] = Math.max(min, Math.min(max, Math.round(+el.value || min))); save(); redraw(); }; el.onkeydown = e => e.stopPropagation(); return el; };
    const x = (arr, i, lab) => h('button', { type: 'button', class: 'icon-only', 'aria-label': 'Remove ' + lab, title: 'Remove', onclick: () => { arr.splice(i, 1); save(); redraw(); } }, '×');
    return h('aside', { class: 'cal-setup' }, h('h4', null, 'How time works here'),
      h('label', { class: 'ms-f' }, h('span', null, 'Start from'), h('select', { 'aria-label': 'Start from a calendar', onchange: async ev => { const k = ev.target.value; ev.target.value = ''; if (!k) return; if (!await ctx.confirm('Replace your months, week and moons with “' + PRESETS[k].label + '”? Events keep their dates by number.', { title: 'Use this calendar?', ok: 'Replace' })) return; Object.assign(c, JSON.parse(JSON.stringify(PRESETS[k])), { preset: k }); save(); redraw(); } }, h('option', { value: '' }, 'A ready-made calendar…'), Object.entries(PRESETS).map(([k, p]) => h('option', { value: k }, p.label)))),
      h('div', { class: 'cal-row' }, h('label', { class: 'ms-f' }, h('span', null, 'Era short'), inp(c, 'era', 'AL', '70px')), h('label', { class: 'ms-f' }, h('span', null, 'Era name'), inp(c, 'eraName', 'After the Lamps'))),
      h('details', { class: 'cal-sec', open: true }, h('summary', null, 'Months (' + c.months.length + ')'), h('ol', { class: 'cal-list' }, c.months.map((m, i) => h('li', null, inp(m, 'name', 'Month name'), numIn(m, 'days', 1, 400, 'Days in ' + m.name), c.months.length > 1 ? x(c.months, i, m.name) : null))),
        h('button', { type: 'button', disabled: c.months.length >= 24, onclick: () => { c.months.push({ name: 'New month', days: 30 }); save(); redraw(); } }, '+ Month')),
      h('details', { class: 'cal-sec' }, h('summary', null, 'Week (' + c.week.length + ' days)'), h('ol', { class: 'cal-list' }, c.week.map((w, i) => { const el = h('input', { value: w, 'aria-label': 'Weekday ' + (i + 1) }); el.onchange = () => { c.week[i] = el.value.slice(0, 20) || 'Day'; save(); redraw(); }; el.onkeydown = e => e.stopPropagation(); return h('li', null, el, c.week.length > 3 ? x(c.week, i, w) : null); })),
        h('button', { type: 'button', disabled: c.week.length >= 12, onclick: () => { c.week.push('Newday'); save(); redraw(); } }, '+ Day')),
      h('details', { class: 'cal-sec' }, h('summary', null, 'Moons (' + c.moons.length + ')'), h('ol', { class: 'cal-list' }, c.moons.map((m, i) => h('li', null, inp(m, 'name', 'Moon name'), numIn(m, 'cycle', 2, 400, 'Days from full to full'), x(c.moons, i, m.name)))),
        h('p', { class: 'hint' }, 'The number is how many days each moon takes to go round. Full moons show on the calendar.'), h('button', { type: 'button', disabled: c.moons.length >= 5, onclick: () => { c.moons.push({ name: 'New moon', cycle: 30 }); save(); redraw(); } }, '+ Moon')),
      h('details', { class: 'cal-sec' }, h('summary', null, 'Festivals (' + c.fest.length + ')'), h('ol', { class: 'cal-list' }, c.fest.map((f, i) => h('li', null, inp(f, 'name', 'Festival name'), h('select', { 'aria-label': 'Month of ' + f.name, onchange: e => { f.m = +e.target.value; save(); redraw(); } }, c.months.map((m, j) => h('option', { value: j, selected: f.m === j }, m.name))), numIn(f, 'd', 1, 400, 'Day of ' + f.name), x(c.fest, i, f.name)))),
        h('button', { type: 'button', disabled: c.fest.length >= 30, onclick: () => { c.fest.push({ id: uid(), name: 'New festival', m: c.at.m || 0, d: 1 }); save(); redraw(); } }, '+ Festival')),
      h('label', { class: 'ms-f' }, h('span', null, 'Year 1 begins on'), h('select', { 'aria-label': 'Weekday that year 1 begins on', onchange: e => { c.start = +e.target.value; save(); redraw(); } }, c.week.map((w, i) => h('option', { value: i, selected: (+c.start || 0) === i }, w))))); }

  ctx.calendar = { view, label, format, frac, get: () => C(), PRESETS, phase: (moon, cal) => moonPhase(C(), moon, cal.y, cal.m, cal.d), glyph: phaseGlyph };
}
