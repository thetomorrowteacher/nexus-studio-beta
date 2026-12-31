// Nexus Studio — the Writing room (O14 L, N, O, P): tools shared by Script, Story & World, Characters and Storyboard.
//   L  format shifter: prose <-> screenplay <-> comic script, and a comic script laid out as pages in Design or panels in Storyboard
//   N  recorded table read: an uploaded sound clip for any line, played in order (no microphone is used here)
//   O  breakdown: @Prop(...) @Costume(...) @VFX(...) @Location(...) tags -> reports and a call sheet -> Pre-Production schedule and shot list
//   P  continuity check: rules first, then Claude's suggestions if it is available. Nothing is changed for the writer.
// Saved, all optional: plus.comic { text, per }, plus.reads { clips: { lineId: libraryId } }, plus.calls [ { id, date, call, place, scenes } ].
import { h } from './ui.js';
import { popMenu, touchTargets } from './commands.js';
import { makePdf } from './pdfmini.js';
import { paginate, sceneNumbers, TAG_RE, CATS, untag } from './screenplay.js';

const cap = s => String(s || '').toLowerCase().replace(/(^|[\s-])([a-z])/g, (m, a, b) => a + b.toUpperCase());
const cue = t => String(t || '').replace(/\s*\(.*$/, '').replace(/\s*\^$/, '').trim().toUpperCase();
const SAY = 'said|asked|replied|whispered|shouted|yelled|called|cried|muttered|answered|added|laughed|sighed|gasped|growled|snapped|murmured|begged|warned|promised|agreed|began|continued';
const SCENE_RE = /^(int|ext|est|int\.?\/ext|i\/e)[.\s]/i;

/* ================= L. format shifter ================= */
export function proseToScript(text, o = {}) {
  const places = (o.places || []).filter(Boolean), out = []; let place = '', lastWho = '', prevWho = '', started = false, mention = '';
  const STOP = /^(The|They|He|She|It|A|An|And|But|Then|When|There|This|That|We|I|You|In|On|At|As|Her|His|Their|Chapter|Part)$/;
  const heading = para => { const low = para.toLowerCase(), found = places.find(p => low.includes(String(p).toLowerCase())); const ext = /\b(outside|street|forest|field|sky|garden|beach|road|yard|park|river|mountain|roof|woods|desert|sea|lake)\b/.test(low), time = /\b(night|midnight|moon|stars|dark)\b/.test(low) ? 'NIGHT' : /\b(morning|dawn|sunrise)\b/.test(low) ? 'MORNING' : /\b(evening|sunset|dusk)\b/.test(low) ? 'EVENING' : 'DAY';
    return { loc: found || '', text: (ext ? 'EXT. ' : 'INT. ') + String(found || 'SOMEWHERE').toUpperCase() + ' – ' + time }; };
  const tagAfter = new RegExp('^\\s*,?\\s*(?:(' + SAY + ')\\s+(?:the\\s+)?([A-Z][\\w’\'-]+)|([A-Z][\\w’\'-]+|he|she|they)\\s+(' + SAY + '))(\\s+\\w+ly)?\\s*[.,]?', 'i'), tagBefore = new RegExp('([A-Z][\\w’\'-]+|[Hh]e|[Ss]he|[Tt]hey)\\s+(' + SAY + ')(\\s+\\w+ly)?\\s*[,:]?\\s*$');
  const SLUG = /^(INT\.?\/EXT|EXT\.?\/INT|INT|EXT|I\/E)[.\s]\s*\S.*$/i;   /* a heading the writer typed themselves (INT. LAB - DAY) is kept as it is */
  String(text || '').replace(/\r\n?/g, '\n').replace(/^[ \t]*((?:INT|EXT|I\/E)[./][^\n]*)$/gim, '\n$1\n').split(/\n\s*\n/).map(p => p.replace(/\s*\n\s*/g, ' ').trim()).filter(Boolean).slice(0, 400).forEach(para => {
    if (SLUG.test(para) && para.length < 90) { out.push({ type: 'scene', text: para.toUpperCase().replace(/\s+-\s+/, ' – ') }); started = true; place = para; lastWho = prevWho = ''; return; }
    const brk = /^(chapter\b.*|part\b.*|\*\s*\*\s*\*|#+\s.*|-{3,})$/i.test(para), hd = heading(para);
    if (brk) { started = false; return; }
    if (!started || (hd.loc && hd.loc !== place)) { out.push({ type: 'scene', text: hd.text }); place = hd.loc || place; started = true; lastWho = prevWho = ''; }
    const parts = para.split(/([“"][^”"]+[”"])/); let carry = '', paraWho = '';
    const pw = new Set(places.flatMap(p => String(p).toLowerCase().split(/\s+/))), note = t => String(t).split(/[.!?]+/).forEach(sen => { for (const m of sen.matchAll(/\b([A-Z][a-z’'-]{2,})\b/g)) if (!STOP.test(m[1]) && !pw.has(m[1].toLowerCase())) { mention = m[1]; break; } });
    for (let i = 0; i < parts.length; i++) { let seg = parts[i]; if (!seg) continue;
      if (/^[“"]/.test(seg)) { const said = seg.slice(1, -1).trim(); let who = '', how = '';
        const after = tagAfter.exec(parts[i + 1] || ''), before = tagBefore.exec(carry);
        if (after && !/^[“"]/.test(parts[i + 1] || '')) { who = after[2] || after[3]; how = (after[5] || '').trim(); parts[i + 1] = (parts[i + 1] || '').slice(after[0].length); }
        else if (before) { who = before[1]; how = (before[3] || '').trim(); carry = carry.slice(0, before.index); }
        note(carry); if (/^(he|she|they)$/i.test(who)) who = paraWho || mention || lastWho || ''; if (!who) who = paraWho || (prevWho && prevWho !== lastWho ? prevWho : lastWho || 'VOICE');
        paraWho = who.toUpperCase();
        who = who.toUpperCase(); if (carry.replace(/[\s.,;:!?–—-]/g, '')) out.push({ type: 'action', text: carry.trim() }); carry = '';
        const last = out[out.length - 1], same = last && last.type === 'dialogue' && lastWho === who;
        if (same && !how) last.text += ' ' + said.replace(/,$/, '.'); else { if (who !== lastWho) prevWho = lastWho; lastWho = who; out.push({ type: 'character', text: who }); if (how) out.push({ type: 'paren', text: '(' + how.toLowerCase() + ')' }); out.push({ type: 'dialogue', text: said.replace(/,$/, '.') }); }
      } else carry += seg; }
    note(carry); if (carry.replace(/[\s.,;:!?–—-]/g, '')) out.push({ type: 'action', text: carry.trim() });
  });
  return out;
}
export function scriptToProse(lines) {
  const out = []; let who = '', how = '', first = true;
  (lines || []).forEach(l => { const t = String(l.text || '').trim(); if (!t && l.type !== 'scene') return;
    if (l.type === 'scene') { if (l.omit) return; const m = /^(?:int\.?\/ext|i\/e|int|ext|est)[.\s]+(.*?)(?:\s*[–—-]\s*([^–—-]+))?$/i.exec(t), loc = m ? m[1] : t, time = m && m[2] ? m[2] : ''; if (!first) out.push('* * *'); first = false; out.push(cap(loc) + (time ? ', ' + time.toLowerCase() : '') + '.'); who = ''; }
    else if (l.type === 'character') { who = cap(cue(t)); how = ''; }
    else if (l.type === 'paren') how = t.replace(/^\(|\)$/g, '');
    else if (l.type === 'dialogue') { const end = t.slice(-1), verb = end === '?' ? 'asked' : 'said', body = /[.]$/.test(t) ? t.slice(0, -1) + ',' : /[!?…]$/.test(t) ? t : t + ','; out.push('“' + body + '” ' + (who || 'someone') + ' ' + verb + (how ? ', ' + how : '') + '.'); how = ''; }
    else if (l.type === 'transition') { /* a cut is a paragraph break in prose */ }
    else if (!l.fn || l.fn === 'centered') out.push(t); });
  return out.join('\n\n');
}
export function scriptToComic(lines, o = {}) {
  const per = Math.max(1, Math.min(9, o.per || 5)), pages = []; let page = null, panel = null, who = '', pendingCap = '';
  const newPage = () => { page = { panels: [] }; pages.push(page); panel = null; };
  const newPanel = desc => { if (!page || page.panels.length >= per) newPage(); panel = { desc: desc || '', lines: [] }; if (pendingCap) { panel.lines.push({ k: 'cap', text: pendingCap }); pendingCap = ''; } page.panels.push(panel); return panel; };
  (lines || []).forEach(l => { const t = untag(l.text || '').trim(); if (!t) return;
    if (l.type === 'scene') { if (l.omit) return; if (page && page.panels.length) newPage(); pendingCap = cap(t.replace(SCENE_RE, '').trim().replace(/\s*[–—-]\s*/g, ', ')); who = ''; }
    else if (l.type === 'action') { if (l.fn && l.fn !== 'centered') return; if (panel && t.length <= 24 && t === t.toUpperCase() && /[A-Z]/.test(t)) panel.lines.push({ k: 'sfx', text: t.replace(/[.]$/, '') }); else newPanel(t); }
    else if (l.type === 'character') who = cue(t);
    else if (l.type === 'dialogue') { const bits = t.length > 110 ? (t.match(/[^.!?…]+[.!?…]*\s*/g) || [t]).reduce((a, s) => { if (a.length && (a[a.length - 1] + s).length <= 110) a[a.length - 1] += s; else a.push(s); return a; }, []) : [t];
      bits.forEach(b => { if (!panel || panel.lines.filter(x => x.k === 'say').length >= 2) newPanel(panel ? 'Close on ' + cap(who || 'the speaker') + '.' : cap(who || 'Someone') + ' speaks.'); panel.lines.push({ k: 'say', who: who || 'VOICE', text: b.trim() }); }); }
    else if (l.type === 'transition') { panel = null; } });
  if (pendingCap) newPanel('');
  return { pages: pages.filter(p => p.panels.length) };
}
export const comicToText = c => (c.pages || []).map((p, i) => 'PAGE ' + (i + 1) + ' (' + p.panels.length + (p.panels.length === 1 ? ' panel)' : ' panels)') + '\n\n' + p.panels.map((pn, j) => 'PANEL ' + (j + 1) + '\n' + (pn.desc ? pn.desc + '\n' : '') + pn.lines.map(x => (x.k === 'cap' ? 'CAPTION' : x.k === 'sfx' ? 'SFX' : x.who) + ': ' + x.text).join('\n')).join('\n\n')).join('\n\n\n') + '\n';
export function comicFromText(text) {
  const pages = []; let page = null, panel = null;
  String(text || '').replace(/\r\n?/g, '\n').split('\n').forEach(raw => { const t = raw.trim(); if (!t) return;
    if (/^page\s+\d+/i.test(t)) { page = { panels: [] }; pages.push(page); panel = null; return; }
    if (/^panel\s+\d+/i.test(t)) { if (!page) { page = { panels: [] }; pages.push(page); } panel = { desc: t.replace(/^panel\s+\d+\s*[:.–-]?\s*/i, ''), lines: [] }; page.panels.push(panel); return; }
    if (!panel) { if (!page) { page = { panels: [] }; pages.push(page); } panel = { desc: '', lines: [] }; page.panels.push(panel); }
    const m = /^([A-Z][A-Z0-9 .'’()-]{0,30}):\s*(.+)$/.exec(t);
    if (m) { const k = /^(caption|narration|cap)\b/i.test(m[1]) ? 'cap' : /^(sfx|sound)\b/i.test(m[1]) ? 'sfx' : 'say'; panel.lines.push(k === 'say' ? { k, who: m[1].trim(), text: m[2] } : { k, text: m[2] }); }
    else panel.desc = panel.desc ? panel.desc + ' ' + t : t; });
  return { pages: pages.filter(p => p.panels.length) };
}
export function comicToScript(c) { const out = []; (c.pages || []).forEach(p => p.panels.forEach(pn => { pn.lines.filter(x => x.k === 'cap').forEach(x => out.push({ type: 'scene', text: SCENE_RE.test(x.text) ? x.text : 'INT. ' + x.text.toUpperCase() })); if (pn.desc) out.push({ type: 'action', text: pn.desc }); pn.lines.forEach(x => { if (x.k === 'say') out.push({ type: 'character', text: x.who.toUpperCase() }, { type: 'dialogue', text: x.text }); else if (x.k === 'sfx') out.push({ type: 'action', text: x.text.toUpperCase() }); }); })); return out; }
const ROWS = { 1: [1], 2: [1, 1], 3: [1, 2], 4: [2, 2], 5: [2, 1, 2], 6: [2, 2, 2], 7: [2, 3, 2], 8: [3, 2, 3], 9: [3, 3, 3] };
export function comicLayout(n, W, H, margin, gutter) { const rows = ROWS[Math.max(1, Math.min(9, n))], rh = (H - margin * 2 - gutter * (rows.length - 1)) / rows.length, out = []; rows.forEach((cols, r) => { const cw = (W - margin * 2 - gutter * (cols - 1)) / cols; for (let c = 0; c < cols && out.length < n; c++) out.push({ x: margin + c * (cw + gutter), y: margin + r * (rh + gutter), w: cw, h: rh }); }); return out; }

/* ================= O. breakdown ================= */
export function breakdown(lines, sp = {}) {
  const nums = sceneNumbers(lines, sp), scenes = []; let sc = null; const rowsOf = {};
  paginate(lines, { ...sp, locked: false }).forEach(p => { let id = null; p.rows.forEach(r => { if (r.kind === 'scene' && r.num !== undefined && r.id) id = r.id; if (r.kind === 'scene') id = r.id; if (id && !r.blank) rowsOf[id] = (rowsOf[id] || 0) + 1; }); });
  const put = (cat, name) => { name = String(name || '').trim().replace(/\s+/g, ' '); if (!sc || !name) return; const list = sc.tags[cat] = sc.tags[cat] || []; if (!list.some(x => x.toLowerCase() === name.toLowerCase())) list.push(name); };
  (lines || []).forEach(l => { const t = String(l.text || '');
    if (l.type === 'scene') { const m = /^((?:int\.?\/ext|i\/e|int|ext|est))[.\s]+(.*?)(?:\s*[–—-]\s*([^–—-]+))?$/i.exec(t.trim()); sc = { id: l.id, n: nums.get(l.id), heading: t.toUpperCase(), ie: m ? m[1].toUpperCase().replace(/\.$/, '') : '', loc: (m ? m[2] : t).trim().toUpperCase(), time: m && m[3] ? m[3].trim().toUpperCase() : '', cast: [], tags: {}, omit: !!l.omit, eighths: Math.max(1, Math.ceil((rowsOf[l.id] || 1) / 54 * 8)) }; scenes.push(sc); if (sc.loc && !sc.omit) put('Location', cap(sc.loc)); return; }
    if (!sc || sc.omit) return;
    if (l.type === 'character') { const c = cue(t); if (c && !sc.cast.includes(c)) sc.cast.push(c); }
    let m; TAG_RE.lastIndex = 0; while ((m = TAG_RE.exec(t))) { const cat = CATS[m[1].toLowerCase()]; if (cat) put(cat, m[2] || m[3] || m[4] || m[5]); } });
  const totals = {}; scenes.forEach(s => { if (s.omit) return; s.cast.forEach(c => { ((totals.Cast = totals.Cast || {})[c] = totals.Cast[c] || []).push(s.n); }); Object.entries(s.tags).forEach(([cat, list]) => list.forEach(x => { const k = Object.keys(totals[cat] = totals[cat] || {}).find(y => y.toLowerCase() === x.toLowerCase()) || x; (totals[cat][k] = totals[cat][k] || []).push(s.n); })); });
  return { scenes, totals };
}
const eighths = n => (n >= 8 ? Math.floor(n / 8) + (n % 8 ? ' ' + (n % 8) + '/8' : '') : n + '/8');
export function breakdownText(b, title) { let out = (title || 'Script') + ' — breakdown\n\n'; Object.entries(b.totals).forEach(([cat, items]) => { out += cat.toUpperCase() + '\n' + Object.entries(items).sort((a, c) => c[1].length - a[1].length).map(([k, sc]) => '  ' + k + '  (scene' + (sc.length === 1 ? ' ' : 's ') + sc.join(', ') + ')').join('\n') + '\n\n'; });
  out += 'SCENE BY SCENE\n'; b.scenes.forEach(s => { out += '\n' + s.n + '  ' + (s.omit ? 'OMITTED' : s.heading) + '   ' + (s.omit ? '' : eighths(s.eighths) + ' page') + '\n'; if (s.omit) return; if (s.cast.length) out += '   Cast: ' + s.cast.join(', ') + '\n'; Object.entries(s.tags).forEach(([cat, list]) => { if (cat !== 'Location') out += '   ' + cat + ': ' + list.join(', ') + '\n'; }); }); return out; }
export function callSheetPdf(b, o = {}) {
  const doc = makePdf({ title: 'Call sheet' }).page(), pick = b.scenes.filter(s => !s.omit && (!o.scenes || o.scenes.includes(s.id))); let y = 60;
  doc.text('CALL SHEET', 54, y, { font: 'HB', size: 22 }); doc.text(o.title || '', 558, y, { font: 'HB', size: 14, align: 'right' }); y += 26;
  doc.rect(54, y, 504, 54, { stroke: '#000', lw: 1 }); [['Date', o.date || '—'], ['Crew call', o.call || '—'], ['Where', o.place || '—']].forEach(([k, v], i) => { doc.text(k.toUpperCase(), 64 + i * 168, y + 18, { font: 'HB', size: 8, color: '#555555' }); doc.text(String(v).slice(0, 28), 64 + i * 168, y + 38, { font: 'H', size: 13 }); }); y += 76;
  doc.text('SCENES TODAY', 54, y, { font: 'HB', size: 10 }); y += 8; doc.line(54, y, 558, y); y += 16;
  pick.forEach(s => { if (y > 700) { doc.page(); y = 60; } doc.text(String(s.n), 54, y, { font: 'HB', size: 11 }); doc.text(s.heading.slice(0, 60), 84, y, { font: 'HB', size: 11 }); doc.text(eighths(s.eighths) + ' pg', 558, y, { font: 'H', size: 10, align: 'right' }); y += 14;
    const rows = [s.cast.length ? 'Cast: ' + s.cast.map(cap).join(', ') : '', ...Object.entries(s.tags).filter(([c]) => c !== 'Location').map(([c, l]) => c + ': ' + l.join(', '))].filter(Boolean); rows.forEach(r => { y = doc.para(r, 84, y, 474, { font: 'H', size: 10 }); }); y += 8; });
  const all = (cat, f) => [...new Set(pick.flatMap(f))]; const cast = all('Cast', s => s.cast), needs = ['Prop', 'Costume', 'Makeup', 'Vehicle', 'Animal', 'VFX', 'Sound', 'Stunt', 'Extras'].map(c => [c, all(c, s => s.tags[c] || [])]).filter(x => x[1].length);
  if (y > 620) { doc.page(); y = 60; } y += 8; doc.text('WHO IS NEEDED', 54, y, { font: 'HB', size: 10 }); y += 8; doc.line(54, y, 558, y); y += 16; y = doc.para(cast.length ? cast.map(cap).join(', ') : 'Nobody speaks in these scenes.', 54, y, 504, { font: 'H', size: 11 }); y += 10;
  if (needs.length) { doc.text('BRING', 54, y, { font: 'HB', size: 10 }); y += 8; doc.line(54, y, 558, y); y += 16; needs.forEach(([c, l]) => { y = doc.para(c + ': ' + l.join(', '), 54, y, 504, { font: 'H', size: 11 }); }); y += 10; }
  if (o.note) { doc.text('NOTES', 54, y, { font: 'HB', size: 10 }); y += 8; doc.line(54, y, 558, y); y += 16; doc.para(o.note, 54, y, 504, { font: 'H', size: 11, maxY: 760 }); }
  return doc;
}

/* ================= P. continuity, by rules ================= */
const dist = (a, b) => { if (Math.abs(a.length - b.length) > 2) return 9; const d = Array.from({ length: a.length + 1 }, (_, i) => [i]); for (let j = 1; j <= b.length; j++) d[0][j] = j; for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); return d[a.length][b.length]; };
const COLORS = 'red|blue|green|yellow|black|white|brown|blond|blonde|grey|gray|silver|purple|pink|orange|golden|ginger|dark|fair';
export function checkContinuity({ lines = [], entries = [], panels = [], trackers = [], sp = {} } = {}) {
  const out = [], nums = sceneNumbers(lines, sp), add = (msg, where, kind = 'check') => { if (out.length < 80 && !out.some(x => x.msg === msg)) out.push({ kind, msg, where: where || '' }); };
  const b = breakdown(lines, sp), chars = entries.filter(e => e && e.type === 'char'), castNames = chars.map(e => String(e.name || '').trim().toUpperCase()).filter(Boolean), first = n => n.split(/\s+/)[0];
  // names that are nearly the same
  const near = (list, what) => { const u = [...new Set(list)]; for (let i = 0; i < u.length; i++) for (let j = i + 1; j < u.length; j++) { const a = u[i], c = u[j]; if (a.length > 3 && c.length > 3 && a !== c && dist(a, c) <= (Math.min(a.length, c.length) > 6 ? 2 : 1)) add(what + ' “' + cap(a) + '” and “' + cap(c) + '” look like the same one spelled two ways.'); } };
  const cues = b.scenes.flatMap(s => s.cast); near(cues, 'The speakers'); near(b.scenes.filter(s => !s.omit).map(s => s.loc), 'The places'); Object.entries(b.totals).forEach(([cat, items]) => { if (cat !== 'Cast' && cat !== 'Location') near(Object.keys(items).map(x => x.toUpperCase()), cat + ' items'); });
  if (castNames.length) [...new Set(cues)].forEach(c => { if (c === 'VOICE' || castNames.some(n => n === c || first(n) === c || first(c) === first(n))) return; const close = castNames.find(n => dist(first(n), first(c)) <= 1 && first(n).length > 3); add(close ? '“' + cap(c) + '” speaks in the script. Did you mean ' + cap(close) + ' from your cast?' : '“' + cap(c) + '” speaks in the script but has no entry in Story & World.', '[[script#scene=' + ((b.scenes.findIndex(s => s.cast.includes(c)) + 1) || 1) + ']]', close ? 'check' : 'note'); });
  // time of day
  const live = b.scenes.filter(s => !s.omit); live.forEach((s, i) => { const p = live[i - 1]; if (!p) return; if (/CONTINUOUS|MOMENTS LATER|SAME/.test(s.time) && p.time && s.loc === p.loc) return;
    if (s.loc === p.loc && p.time && s.time && p.time !== s.time && /^(DAY|NIGHT|MORNING|EVENING)$/.test(p.time) && /^(DAY|NIGHT|MORNING|EVENING)$/.test(s.time) && !['MORNING>DAY', 'DAY>EVENING', 'EVENING>NIGHT'].includes(p.time + '>' + s.time)) add('Scene ' + s.n + ' is ' + s.time + ' in ' + cap(s.loc) + ' straight after scene ' + p.n + ' at ' + p.time + ' in the same place. Say how much time passed (LATER, NEXT DAY).', '[[script#scene=' + (i + 1) + ']]', 'note');
    if (!s.time) add('Scene ' + s.n + ' does not say the time of day.', '[[script#scene=' + (i + 1) + ']]', 'note'); });
  // a character's age or look changing
  const ages = {}, looks = {}; let scn = 0; lines.forEach(l => { if (l.type === 'scene') scn++; if (l.type !== 'action') return; const t = String(l.text || '');
    for (const m0 of t.matchAll(/\b([A-Z][A-Za-z’'-]{2,})\s*\((\d{1,3})\)/g)) { const m = [m0[0], m0[1].toUpperCase(), m0[2]]; if (ages[m[1]] && ages[m[1]].v !== m[2]) add(cap(m[1]) + ' is ' + ages[m[1]].v + ' in scene ' + ages[m[1]].s + ' and ' + m[2] + ' in scene ' + scn + '.', '[[script#scene=' + scn + ']]'); else ages[m[1]] = ages[m[1]] || { v: m[2], s: scn }; }
    for (const m of t.matchAll(new RegExp('\\b([A-Z][a-zA-Z’\'-]{2,})[’\']s\\s+(' + COLORS + ')\\s+(hair|eyes|coat|jacket|hat|dress|shirt|scarf|hoodie|cap|boots|shoes)\\b', 'g'))) { const k = m[1].toUpperCase() + '|' + m[3]; if (looks[k] && looks[k].v !== m[2].toLowerCase()) add(cap(m[1]) + '’s ' + m[3] + (/^(eyes|boots|shoes)$/.test(m[3]) ? ' are ' : ' is ') + looks[k].v + ' in scene ' + looks[k].s + ' and ' + m[2].toLowerCase() + ' in scene ' + scn + '.', '[[script#scene=' + scn + ']]'); else looks[k] = looks[k] || { v: m[2].toLowerCase(), s: scn }; } });
  chars.forEach(e => { const look = String((e.fields && e.fields.look) || '').toLowerCase(), n = first(String(e.name || '').toUpperCase()); ['hair', 'eyes'].forEach(part => { const k = n + '|' + part, m = new RegExp('(' + COLORS + ')\\s+' + part).exec(look); if (m && looks[k] && looks[k].v !== m[1]) add(cap(n) + '’s ' + part + (part === 'eyes' ? ' are ' : ' is ') + m[1] + ' in Story & World but ' + looks[k].v + ' in scene ' + looks[k].s + ' of the script.', '[[script#scene=' + looks[k].s + ']]'); }); });
  // the world: links to nothing, one person in two places at once
  const byName = n => entries.find(e => String(e.name || '').trim().toLowerCase() === String(n).trim().toLowerCase());
  entries.forEach(e => { for (const m of String(e.body || '').matchAll(/\[\[([^\]\n|#@]+)\]\]/g)) if (!byName(m[1])) add('“' + e.name + '” links to [[' + m[1].trim() + ']], which is not written yet.', '', 'note'); });
  const evs = entries.filter(e => e.type === 'event' && e.fields && e.fields.when && e.fields.where); for (let i = 0; i < evs.length; i++) for (let j = i + 1; j < evs.length; j++) { const a = evs[i], c = evs[j]; if (String(a.fields.when).trim() !== String(c.fields.when).trim() || String(a.fields.where).trim().toLowerCase() === String(c.fields.where).trim().toLowerCase()) continue;
    const who = n => chars.filter(ch => new RegExp('(\\[\\[|@|\\b)' + String(ch.name).replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '[ _]?'), 'i').test(String(n.body || '') + ' ' + n.name)).map(ch => ch.name); const both = who(a).filter(x => who(c).includes(x)); both.forEach(x => add(x + ' is in “' + a.name + '” at ' + a.fields.where + ' and in “' + c.name + '” at ' + c.fields.where + ', both at time ' + a.fields.when + '.')); }
  // trackers with a hole, storyboard against the script
  (trackers || []).forEach(t => { const v = (t.values || []).map(x => String(x == null ? '' : x).trim()); const a = v.findIndex(Boolean), z = v.length - 1 - v.slice().reverse().findIndex(Boolean); if (a >= 0) for (let i = a + 1; i < z; i++) if (!v[i]) { add('The tracker “' + t.name + '” has no value for chapter ' + (i + 1) + ', between two chapters that do.', '', 'note'); break; } });
  if (panels.length && live.length) { const text = panels.map(p => String(p.action || '').toUpperCase()).join('\n'); const miss = live.filter(s => s.loc && !text.includes(s.loc)); if (miss.length && miss.length < live.length) add((miss.length === 1 ? 'Scene ' + miss[0].n + ' has' : 'Scenes ' + miss.map(s => s.n).join(', ') + ' have') + ' no storyboard panel yet.', '[[storyboard]]', 'note'); }
  const seen = {}; lines.forEach(l => { if (l.type === 'scene' && sp.locked) { const n = nums.get(l.id); if (seen[n]) add('Two scenes are numbered ' + n + '.'); seen[n] = 1; } });
  return out;
}

/* ================= the Writing room in the studios ================= */
export function initWritingRoom(ctx) {
  const P = () => (ctx.plus ? ctx.plus.data : (ctx._wr ||= {}));
  const script = () => { const s = ctx.project.script; return s && Array.isArray(s.lines) ? s : { lines: [] }; }, lore = () => (ctx.project.lore && Array.isArray(ctx.project.lore.entries) ? ctx.project.lore : { entries: [] });
  const title = () => (ctx.vars ? ctx.vars.get('title') : '') || (ctx.$ && ctx.$('proj-name') && ctx.$('proj-name').value) || 'My story', base = () => title().replace(/[^\w -]+/g, '').trim().replace(/\s+/g, '-').toLowerCase() || 'story';
  const B = (label, fn, t, cls) => h('button', { type: 'button', class: cls || '', title: t || null, onclick: fn }, label);
  const show = (body, label) => { touchTargets(body); ctx.modal(body, { label }); };
  if (!document.getElementById('nx-wr-style')) document.head.append(h('style', { id: 'nx-wr-style' }, ':where(.wr-dlg){display:grid;grid-template-columns:minmax(0,1fr);gap:12px;width:min(720px,100%);max-height:76vh;overflow:auto;box-sizing:border-box;padding:2px}:where(.wr-dlg select,.wr-dlg button,.wr-dlg input:not([type=checkbox]):not([type=color]):not([type=file])){min-height:44px}:where(.wr-dlg p){margin:0;overflow-wrap:anywhere}:where(.wr-f){display:inline-flex;flex-direction:column;gap:4px;min-width:0;font-size:12px}:where(.wr-f>input,.wr-f>select){max-width:100%;min-width:0;box-sizing:border-box}:where(.wr-f>input[type=color]){width:56px;padding:2px}:where(.wr-dlg .row){display:flex;flex-wrap:wrap;gap:8px;align-items:center}:where(.wr-dlg textarea){width:100%;min-height:220px;font:13px/1.45 ui-monospace,Menlo,Consolas,monospace;box-sizing:border-box}:where(.wr-dlg h3,.wr-dlg h4){margin:0}:where(.wr-list){display:grid;gap:6px;max-height:46vh;overflow:auto;margin:0;padding:0;list-style:none}:where(.wr-list li){display:flex;flex-wrap:wrap;gap:8px;align-items:center;padding:8px 10px;border:1px solid var(--line,#8884);border-radius:10px}:where(.wr-list li>span){flex:1 1 220px;min-width:0}:where(.wr-tag){font-size:11px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;padding:2px 8px;border-radius:99px;border:1px solid currentColor}:where(.wr-table){width:100%;border-collapse:collapse;font-size:13px}:where(.wr-table td,.wr-table th){text-align:left;vertical-align:top;padding:6px 8px;border-bottom:1px solid var(--line,#8884)}'));

  /* ---------- L ---------- */
  const comic = () => { const p = P(); if (!p.comic || typeof p.comic !== 'object') p.comic = { text: '', per: 5 }; return p.comic; };
  const chapters = () => lore().entries.filter(e => e.type === 'chapter');
  function comicToDesign(c) {
    if (!ctx.design || !ctx.design.addPages) return ctx.toast('Design is not available.', { err: true }); const D = ctx.design.state || { w: 1080, h: 1350 }, Wd = D.w || 1080, Hd = D.h || 1350, m = Wd * .04, g = Wd * .02, u = Wd / 1080, id = () => 'cm' + ctx.uid();
    const pages = c.pages.slice(0, 24).map(p => { const items = []; comicLayout(p.panels.length, Wd, Hd, m, g).forEach((r, i) => { const pn = p.panels[i]; items.push({ id: id(), t: 'rect', x: r.x, y: r.y, w: r.w, h: r.h, fill: '#ffffff', stroke: '#111111', sw: 5 * u, radius: 0, name: 'Panel ' + (i + 1) });
        if (pn.desc) items.push({ id: id(), t: 'text', x: r.x + 14 * u, y: r.y + r.h * .42, w: r.w - 28 * u, h: 60 * u, text: 'Draw: ' + pn.desc.slice(0, 140), size: 20 * u, font: 'clean', weight: 500, align: 'center', color: '#9aa0aa', lh: 1.2, name: 'Drawing note' });
        let top = r.y + 12 * u, bottom = r.y + r.h - 12 * u; pn.lines.forEach((x, k) => { const size = 22 * u, tw = Math.min(r.w - 24 * u, Math.max(150 * u, x.text.length * size * .34)), rowsN = Math.max(1, Math.ceil(x.text.length * size * .52 / tw)), th = rowsN * size * 1.2 + 22 * u;
          if (x.k === 'cap') { items.push({ id: id(), t: 'rect', x: r.x + 10 * u, y: top, w: tw + 16 * u, h: th, fill: '#ffe45c', stroke: '#111111', sw: 3 * u, radius: 0 }, { id: id(), t: 'text', x: r.x + 18 * u, y: top + 11 * u, w: tw, h: th, text: x.text, size, font: 'hand', weight: 700, align: 'left', color: '#111111', lh: 1.2 }); top += th + 8 * u; }
          else if (x.k === 'sfx') items.push({ id: id(), t: 'text', x: r.x + r.w * .1, y: r.y + r.h * .62, w: r.w * .8, h: 80 * u, text: x.text.toUpperCase(), size: 64 * u, font: 'display', weight: 800, align: 'center', color: '#ff3b30', lh: 1, rot: -8 });
          else { const left = k % 2 === 0, bx = left ? r.x + 12 * u : r.x + r.w - tw - 36 * u, bh = th + size * 1.3; if (top + bh > bottom) return; items.push({ id: id(), t: 'ellipse', x: bx, y: top, w: tw + 24 * u, h: bh, fill: '#ffffff', stroke: '#111111', sw: 3 * u, radius: 0, name: 'Balloon: ' + x.who }, { id: id(), t: 'text', x: bx + 12 * u, y: top + 10 * u, w: tw, h: bh, text: x.who + '\n' + x.text, size, font: 'hand', weight: 700, align: 'center', color: '#111111', lh: 1.2 }); top += bh + 6 * u; } }); });
      return { bg: '#ffffff', name: 'Comic page', items }; });
    const n = ctx.design.addPages(pages); ctx.closeModal(); ctx.goStudio('design'); ctx.toast(n + (n === 1 ? ' comic page is' : ' comic pages are') + ' in Design, with panels, balloons and captions to move and draw over.'); return n; }
  function comicToBoard(c) { if (!ctx.storyboard || !ctx.storyboard.addMany) return; const r = ctx.storyboard.addMany(c.pages.flatMap((p, i) => p.panels.map((pn, j) => ({ action: ('P' + (i + 1) + '.' + (j + 1) + ' ' + (pn.desc || pn.lines.filter(x => x.k === 'cap').map(x => x.text).join(' '))).slice(0, 300), dialogue: pn.lines.filter(x => x.k !== 'cap').map(x => (x.k === 'sfx' ? 'SFX' : x.who) + ': ' + x.text).join(' / ').slice(0, 200) })))); if (r && r.ok) { ctx.closeModal(); ctx.goStudio('storyboard'); ctx.toast(r.count + ' comic panels are now storyboard panels to sketch.'); } else ctx.toast((r && r.note) || 'No panels to add.'); }
  function shifter(from0) {
    const cm = comic(), FROM = [['story', 'Story chapters (prose)'], ['script', 'Script (screenplay)'], ['comic', 'Comic script']]; let from = from0 || (script().lines.length ? 'script' : 'story'), to = from === 'script' ? 'comic' : 'script';
    const ta = h('textarea', { 'aria-label': 'Result', spellcheck: 'false' }), note = h('p', { class: 'hint' }), acts = h('div', { class: 'row' }), per = h('select', { 'aria-label': 'Panels on a page', onchange: e => { cm.per = +e.target.value; run(); } }, [3, 4, 5, 6, 7, 9].map(n => h('option', { value: n, selected: (cm.per || 5) === n }, n + ' panels a page')));
    const places = () => lore().entries.filter(e => e.type === 'place').map(e => e.name);
    const source = () => from === 'script' ? script().lines : from === 'story' ? chapters().map(e => 'Chapter: ' + e.name + '\n\n' + String(e.body || '').replace(/\[\[([^\]\n]+)\]\]/g, '$1')).join('\n\n') : cm.text;
    const asLines = () => from === 'script' ? script().lines : from === 'story' ? proseToScript(source(), { places: places() }) : comicToScript(comicFromText(cm.text));
    function run() { const lines = asLines(); let c = null; ta.value = to === 'script' ? lines.map(l => l.type === 'scene' ? '\n' + String(l.text).toUpperCase() : l.type === 'character' ? '\n            ' + String(l.text).toUpperCase() : l.type === 'paren' ? '          ' + l.text : l.type === 'dialogue' ? '      ' + l.text : '\n' + l.text).join('\n').trim() : to === 'story' ? scriptToProse(lines) : comicToText(c = from === 'comic' ? comicFromText(cm.text) : scriptToComic(lines, { per: cm.per || 5 }));
      per.hidden = to !== 'comic' || from === 'comic'; ta.readOnly = to === 'script';
      const empty = !lines.length; note.textContent = empty ? (from === 'script' ? 'The script is empty.' : from === 'story' ? 'There are no chapters with words yet in Story & World.' : 'There is no comic script yet. Shift a script or a story into one first.') : to === 'script' ? lines.length + ' script lines. Names come from “said Maya” and “Maya said”; places come from your Places in Story & World. Read it through: this is a first pass by rules, not a rewrite.' : to === 'story' ? 'Prose made from the script by rules: headings become a line of setting, speeches become “…,” Name said. Rewrite it in your own voice.' : 'A comic script: one panel for each action, two balloons a panel at most. Edit it here, then lay it out.';
      acts.replaceChildren(...(empty ? [] : to === 'script' ? [B('Put it in the Script', async () => { const r = await ctx.script.setLines(lines, { mode: script().lines.length ? 'replace' : 'append' }); if (r.ok) { ctx.closeModal(); ctx.goStudio('script'); } ctx.toast(r.note); }, 'Replaces the script (you are asked first, and you can undo)', 'primary'), B('Add it to the end of the Script', async () => { const r = await ctx.script.setLines(lines, { mode: 'append' }); ctx.toast(r.note); })]
        : to === 'story' ? [B('New chapter in Story & World', () => { if (!ctx.storyStudio) return; ctx.storyStudio.add('chapter', 'From the script', { body: ta.value.slice(0, 20000), fields: {} }); ctx.closeModal(); ctx.goStudio('story'); ctx.toast('The prose is a new chapter. Rewrite it in your own voice.'); }, null, 'primary')]
        : [B('Keep this comic script', () => { cm.text = ta.value.slice(0, 60000); ctx.bus.emit('changed'); ctx.toast('Comic script kept with the project.'); }), B('Lay out pages in Design', () => { cm.text = ta.value.slice(0, 60000); ctx.bus.emit('changed'); comicToDesign(comicFromText(cm.text)); }, 'Panel frames, balloons and captions on new Design pages', 'primary'), B('Panels in Storyboard', () => { cm.text = ta.value.slice(0, 60000); ctx.bus.emit('changed'); comicToBoard(comicFromText(cm.text)); }, 'One storyboard panel for each comic panel')])); }
    const sel = (v, list, fn, label) => h('select', { 'aria-label': label || 'Format', onchange: e => fn(e.target.value) }, list.map(([k, l]) => h('option', { value: k, selected: k === v }, l)));
    const toSel = () => sel(to, FROM.filter(x => x[0] !== from).map(([k, l]) => [k, k === 'story' ? 'Prose (a chapter)' : l]), v => { to = v; run(); }); let toEl = toSel();
    const body = h('div', { class: 'wr-dlg' }, h('h3', null, 'Format shifter'), h('div', { class: 'row' }, h('span', { class: 'wr-f' }, 'From', sel(from, FROM, v => { from = v; if (to === from) to = from === 'script' ? 'comic' : 'script'; const n = toSel(); toEl.replaceWith(n); toEl = n; run(); })), h('span', { class: 'wr-f' }, 'To', toEl), per), note, ta, acts, h('div', { class: 'row' }, B('Done', () => ctx.closeModal())));
    run(); show(body, 'Format shifter');
  }

  /* ---------- N ---------- */
  const reads = () => { const p = P(); if (!p.reads || typeof p.reads !== 'object') p.reads = {}; if (!p.reads.clips || typeof p.reads.clips !== 'object') p.reads.clips = {}; return p.reads; };
  let playing = null;
  const stopRead = () => { if (playing) { playing.stop = true; if (playing.audio) { playing.audio.pause(); } if (playing.url) URL.revokeObjectURL(playing.url); playing = null; if (ctx.ai && ctx.ai.stopSpeaking) try { ctx.ai.stopSpeaking(); } catch (e) { /* not speaking */ } } };
  async function clipBlob(id) { const it = ctx.library && ctx.library.find ? ctx.library.find(id) : null; if (!it) return null; try { return await ctx.library.toBlob(it); } catch (e) { return null; } }
  async function playRead(from = 0, onLine) { stopRead(); const me = playing = { stop: false }, r = reads(), ls = script().lines; let who = '';
    for (let i = 0; i < ls.length && !me.stop; i++) { const l = ls[i]; if (l.type === 'character') who = cue(l.text); if (i < from || (l.type !== 'dialogue' && l.type !== 'action' && l.type !== 'scene') || !String(l.text || '').trim()) continue; if (onLine) onLine(l.id);
      const blob = r.clips[l.id] ? await clipBlob(r.clips[l.id]) : null; if (me.stop) break;
      if (blob) await new Promise(res => { me.url = URL.createObjectURL(blob); const a = me.audio = new Audio(me.url); a.onended = a.onerror = () => res(); a.play().catch(() => res()); const t = setInterval(() => { if (me.stop) { clearInterval(t); res(); } }, 150); a.addEventListener('ended', () => clearInterval(t)); });
      else if (l.type === 'dialogue') await new Promise(res => setTimeout(res, Math.min(6000, 500 + String(l.text).length * 55)));
      else await new Promise(res => setTimeout(res, 350)); if (me.url) { URL.revokeObjectURL(me.url); me.url = null; me.audio = null; } void who; }
    if (playing === me) playing = null; if (onLine) onLine(null); }
  function tableRead() {
    const r = reads(), ls = script().lines, list = h('ul', { class: 'wr-list' }), audio = () => (ctx.library && ctx.library.list ? ctx.library.list().filter(x => x.kind === 'audio') : []);
    if (!ls.some(l => l.type === 'dialogue' && String(l.text || '').trim())) return ctx.toast('Write some dialogue in the Script first.');
    const draw = () => { let who = ''; const au = audio(); list.replaceChildren(...ls.map((l, i) => { if (l.type === 'character') who = cue(l.text); if (l.type !== 'dialogue' || !String(l.text || '').trim()) return null; const has = r.clips[l.id] && au.some(a => a.id === r.clips[l.id]), up = h('input', { type: 'file', accept: 'audio/*', hidden: true, onchange: async e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; if (!/^audio\//.test(f.type) || f.size > 20e6) return ctx.toast('Pick a sound file under 20 MB.', { err: true }); const id = await ctx.library.add({ kind: 'audio', name: (who + ' ' + String(l.text).slice(0, 20)).trim(), blob: f }); if (id) { r.clips[l.id] = id; ctx.bus.emit('changed'); draw(); } } });
        return h('li', { 'data-line': l.id }, h('span', null, h('b', null, who || 'VOICE'), ' ', String(l.text).slice(0, 140)), has ? h('span', { class: 'wr-tag' }, 'clip') : null, up,
          h('select', { 'aria-label': 'Clip for this line', onchange: e => { if (e.target.value) r.clips[l.id] = e.target.value; else delete r.clips[l.id]; ctx.bus.emit('changed'); draw(); } }, h('option', { value: '' }, has ? 'No clip' : 'No clip yet'), au.map(a => h('option', { value: a.id, selected: a.id === r.clips[l.id] }, a.name))),
          B('Upload a clip', () => up.click(), 'Pick a sound file recorded on a phone or computer'), B('From here', () => playRead(i, mark), 'Play the read from this line')); }).filter(Boolean)); };
    const mark = id => list.querySelectorAll('li').forEach(li => { li.style.outline = li.dataset.line === id ? '2px solid var(--acc,#5b93ff)' : ''; if (li.dataset.line === id && li.scrollIntoView) li.scrollIntoView({ block: 'nearest' }); });
    const body = h('div', { class: 'wr-dlg' }, h('h3', null, 'Recorded table read'), h('p', { class: 'hint' }, 'Give any line a recorded clip: each actor records on a phone or computer, then the file is uploaded here. Lines with a clip play the recording; lines without one wait in silence for about as long as they take to say. Nexus does not use the microphone for this. For computer voices, use Table read in the toolbar.'),
      h('div', { class: 'row' }, B('Play the read', () => playRead(0, mark), null, 'primary'), B('Stop', stopRead), h('span', { class: 'hint' }, Object.keys(r.clips).length + ' lines have a clip')), list, h('div', { class: 'row' }, B('Done', () => { stopRead(); ctx.closeModal(); })));
    draw(); show(body, 'Recorded table read');
  }

  /* ---------- O ---------- */
  const calls = () => { const p = P(); if (!Array.isArray(p.calls)) p.calls = []; return p.calls; };
  function breakdownDlg() {
    const s = script(); if (!s.lines.some(l => l.type === 'scene')) return ctx.toast('Add a scene heading to the Script first.'); const b = breakdown(s.lines, s.sp || {}), picked = new Set();
    const cats = Object.entries(b.totals), date = h('input', { type: 'date', 'aria-label': 'Shoot date' }), call = h('input', { type: 'time', 'aria-label': 'Crew call', value: '09:00' }), place = h('input', { 'aria-label': 'Where to meet', placeholder: 'Where to meet', maxlength: 60 }), note = h('input', { 'aria-label': 'Notes', placeholder: 'Notes (bring lunch, wear dark colours…)', maxlength: 200 });
    const opt = () => ({ title: title(), date: date.value, call: call.value, place: place.value, note: note.value, scenes: picked.size ? [...picked] : null }), chosen = () => b.scenes.filter(x => !x.omit && (!picked.size || picked.has(x.id)));
    const body = h('div', { class: 'wr-dlg' }, h('h3', null, 'Breakdown'), h('p', { class: 'hint' }, 'Tag what a scene needs as you write: @Prop(brass lantern) @Costume(rain coat) @VFX(glowing door) @Location(school roof) @Sound(thunder). Tags print as plain words. Cast and places are read from the script by themselves.'),
      cats.length ? h('table', { class: 'wr-table' }, h('tbody', null, cats.map(([cat, items]) => h('tr', null, h('th', null, cat), h('td', null, Object.entries(items).map(([k, sc]) => cap(k) + ' (' + sc.join(', ') + ')').join(' · ')))))) : null,
      h('h4', null, 'Scenes for a call sheet'), h('ul', { class: 'wr-list' }, b.scenes.map(x => h('li', null, h('label', { style: 'display:flex;gap:8px;align-items:center;flex:1 1 240px' }, h('input', { type: 'checkbox', disabled: x.omit, onchange: e => { if (e.target.checked) picked.add(x.id); else picked.delete(x.id); } }), h('span', null, h('b', null, x.n + '  '), x.omit ? 'OMITTED' : x.heading)), x.omit ? null : h('small', null, eighths(x.eighths) + ' page · ' + (x.cast.length ? x.cast.map(cap).join(', ') : 'no speakers'))))),
      h('div', { class: 'row' }, date, call, place), note,
      h('div', { class: 'row' }, B('Call sheet (PDF)', async () => { if (await ctx.download(base() + '-call-sheet' + (date.value ? '-' + date.value : '') + '.pdf', callSheetPdf(b, opt()).blob())) { calls().push({ id: ctx.uid(), date: date.value, call: call.value, place: place.value.slice(0, 60), scenes: chosen().map(x => x.n) }); if (calls().length > 40) calls().shift(); ctx.bus.emit('changed'); ctx.toast('Call sheet saved.'); } }, 'One page to hand out: where, when, which scenes, who and what to bring', 'primary'),
        B('Add to the schedule', () => { if (!ctx.plan || !ctx.plan.addTodos) return ctx.toast('Pre-Production is not available.', { err: true }); const list = chosen().map(x => ({ text: 'Shoot scene ' + x.n + ': ' + x.heading.slice(0, 60) + (x.cast.length ? ' (' + x.cast.map(cap).join(', ') + ')' : '') + ' [[script#scene=' + (b.scenes.indexOf(x) + 1) + ']]', due: date.value || '' })); const r = ctx.plan.addTodos(list); ctx.toast((r && r.count != null ? r.count : list.length) + ' scenes added to the Pre-Production schedule, each with a link back to its scene.'); }, 'One step for each chosen scene, with the shoot date'),
        B('Add to the shot list', () => { if (!ctx.storyboard || !ctx.storyboard.addMany) return; const r = ctx.storyboard.addMany(chosen().map(x => ({ action: ('SC ' + x.n + ' ' + x.heading + (Object.entries(x.tags).filter(([c]) => c !== 'Location').length ? ' — needs ' + Object.entries(x.tags).filter(([c]) => c !== 'Location').flatMap(([, l]) => l).join(', ') : '')).slice(0, 300), dialogue: x.cast.map(cap).join(', ').slice(0, 200) }))); ctx.toast(r && r.ok ? r.count + ' shots added to the Storyboard shot list.' : (r && r.note) || 'Nothing to add.'); }, 'One storyboard shot for each chosen scene, listing what it needs'),
        B('Save the report', async () => { if (await ctx.download(base() + '-breakdown.txt', new Blob([breakdownText(b, title())], { type: 'text/plain' }))) ctx.toast('Breakdown report saved.'); }), B('Done', () => ctx.closeModal())));
    show(body, 'Breakdown');
  }

  /* ---------- P ---------- */
  const trackersNow = () => { const L = lore(), ch = L.entries.filter(e => e.type === 'chapter'); return (Array.isArray(L.trackers) ? L.trackers : []).map(t => ({ name: t.name, values: ch.map(c => (t.v && t.v[c.id]) || '') })); };
  const runRules = () => checkContinuity({ lines: script().lines, entries: lore().entries, panels: (ctx.project.storyboard && ctx.project.storyboard.panels) || [], trackers: trackersNow(), sp: script().sp || {} });
  function continuity() {
    const found = runRules(), aiBox = h('div', { class: 'hint', style: 'white-space:pre-wrap' }), canAi = !!(ctx.ai && ctx.ai.has && ctx.ai.has('sample') && ctx.ai.text);
    const askAi = async e => { const btn = e.currentTarget; btn.disabled = true; aiBox.textContent = 'Claude is reading…';
      const world = lore().entries.filter(x => x.type !== 'chapter').slice(0, 40).map(x => x.type + ' ' + x.name + ': ' + Object.values(x.fields || {}).join('; ').slice(0, 200)).join('\n'), text = (ctx.script && ctx.script.text ? ctx.script.text() : '').slice(0, 9000), chap = chapters().map(c => c.name + ': ' + String(c.body || '').slice(0, 1200)).join('\n\n').slice(0, 6000);
      try { const out = await ctx.ai.text('You are a script supervisor helping a school student. Read the world notes, chapters and script below and list up to 8 possible continuity problems: facts that contradict each other (who knows what, where someone is, what they hold or wear, time of day, names, ages). One short line each, naming the scene or chapter. Do not rewrite anything, do not judge the writing, and if you find nothing say so plainly.\n\nWORLD NOTES\n' + world + '\n\nCHAPTERS\n' + chap + '\n\nSCRIPT\n' + text, { feature: 'continuity', label: 'Checking continuity' }); aiBox.textContent = String(out || 'Claude had nothing to add.').slice(0, 3000); }
      catch (err) { aiBox.textContent = 'Claude could not check just now. The rule checks above still stand.'; } btn.disabled = false; };
    const body = h('div', { class: 'wr-dlg' }, h('h3', null, 'Continuity check'), h('p', { class: 'hint' }, 'These are suggestions to look at, found by simple rules. Nothing in your work has been changed, and a rule can be wrong: you decide.'),
      found.length ? h('ul', { class: 'wr-list' }, found.map(f => h('li', null, h('span', { class: 'wr-tag' }, f.kind === 'check' ? 'Check' : 'Note'), h('span', { textContent: f.msg }), f.where && ctx.link ? h('span', null, ctx.link.buttons(f.where).map(b => { b.addEventListener('click', () => ctx.closeModal(), true); return b; })) : null))) : h('p', null, 'The rules found nothing that clashes. That is not proof: read it through once more yourself.'),
      canAi ? h('div', { class: 'row' }, B('Ask Claude for a second look', askAi, 'Claude reads the script and world notes and lists what might not match. Suggestions only.', 'ai')) : h('p', { class: 'hint' }, 'Claude is not available here, so only the rule checks ran.'), h('h4', { hidden: !canAi }, 'Claude’s suggestions (check them yourself)'), aiBox, h('div', { class: 'row' }, B('Done', () => ctx.closeModal())));
    show(body, 'Continuity check'); return found;
  }

  function menu(anchor, studio) { const rows = [{ head: 'Writing room' }];
    if (ctx.screenplay) rows.push({ label: 'Screenplay…', hint: 'numbers, revisions, Fountain, PDF', run: () => { if (studio !== 'script') ctx.goStudio('script'); ctx.screenplay.open(); } });
    rows.push({ label: 'Format shifter…', hint: 'prose, script, comic', run: () => shifter(studio === 'story' ? 'story' : undefined) }, { label: 'Breakdown and call sheet…', hint: '@Prop @Costume @VFX', run: breakdownDlg }, { label: 'Continuity check…', hint: 'suggestions only', run: continuity }, { label: 'Recorded table read…', hint: 'uploaded clips', run: tableRead });
    if (ctx.book3d) rows.push('-', { label: '3D book…', hint: 'turn your cover, special edition, PNG', run: () => ctx.book3d.open() });
    if (ctx.atlas) rows.push({ label: 'Atlas page…', hint: 'your world’s showcase: map, cards, art, sound, film', run: () => ctx.atlas.open() });
    if (ctx.reader) rows.push({ label: 'Reader effects…', hint: 'soundtrack and text effects per chapter', run: () => ctx.reader.open() });
    if (ctx.genre) rows.push('-', { label: 'Genre workspace…', hint: ctx.genre.get() ? (ctx.genre.list().find(g => g.id === ctx.genre.get().id) || {}).name : 'paper, backdrop, title font', run: () => ctx.genre.open() });
    if (ctx.compile) rows.push('-', { label: 'Book, cover, cards and comic…', hint: 'PDF, EPUB, wiki', run: () => ctx.compile.open() });
    if (ctx.link) rows.push('-', { label: 'Copy link to here', run: () => ctx.link.copyHere() });
    return popMenu(anchor, rows); }
  ctx.writingRoom = { menu, shifter, tableRead, breakdown: breakdownDlg, continuity, check: runRules, playRead, stopRead, comicToDesign, comicToBoard,
    report: () => breakdown(script().lines, script().sp || {}), pure: { proseToScript, scriptToProse, scriptToComic, comicToText, comicFromText, comicToScript, comicLayout, breakdown, checkContinuity } };
  if (ctx.addCommand) [['wr:shift', 'Format shifter: prose, script, comic', () => shifter()], ['wr:breakdown', 'Breakdown and call sheet', breakdownDlg], ['wr:continuity', 'Continuity check', continuity], ['wr:read', 'Recorded table read', tableRead]].forEach(([id, label, run]) => ctx.addCommand({ id, label, run }));
  if (ctx.plus && ctx.plus.addStudioButton) ctx.plus.addStudioButton({ id: 'writingroom', label: 'Writing room', title: 'Format shifter, breakdown, continuity check, recorded table read, book and comic export', show: here => ['chars', 'chardesign', 'storyboard'].includes(here), onclick: e => menu((e && e.currentTarget) || document.body, ctx.plus.currentStudio ? ctx.plus.currentStudio() : '') });
  if (ctx.summaryParts) ctx.summaryParts.writingroom = () => { const s = script(); if (!s.lines.length) return ''; const b = breakdown(s.lines, s.sp || {}), n = Object.entries(b.totals).filter(([c]) => c !== 'Cast' && c !== 'Location').reduce((a, [, v]) => a + Object.keys(v).length, 0); return n ? 'Breakdown: ' + n + ' tagged items across ' + b.scenes.length + ' scenes.' : ''; };
}
