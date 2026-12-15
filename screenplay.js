// Nexus Studio — Screenplay mode for the Script studio (O14 K). Scene numbers, locked pages, OMITTED scenes, revision colours with
// asterisks, dual dialogue, (MORE) and (CONT'D), a real page count, alternate lines, Fountain in and out, and a PDF in screenplay layout.
// Everything it adds to a saved script is optional: script.sp, and on a line: num, omit, rev, dual, alts, fn. Old scripts load unchanged.
// Final Draft (.fdx) is not written here: it could not be made faithfully, so Fountain is the exchange format (Final Draft opens it).
import { h } from './ui.js';
import { askConfirm, askPrompt, popMenu, touchTargets } from './commands.js';
import { makePdf } from './pdfmini.js';

export const REVS = [['White', '#ffffff'], ['Blue', '#8ec5ff'], ['Pink', '#ff9ec4'], ['Yellow', '#ffe45c'], ['Green', '#8fe39a'], ['Goldenrod', '#e8b93a'], ['Buff', '#e6cf9c'], ['Salmon', '#ff9b80'], ['Cherry', '#ff6b8e']];
const SCENE_RE = /^(int|ext|est|int\.?\/ext|i\/e)[.\s]/i;
const LINES_PER_PAGE = 54, W = { action: 60, scene: 60, dialogue: 35, paren: 25, character: 38, transition: 60 }, IND = { action: 0, scene: 0, dialogue: 10, paren: 16, character: 22, transition: 0 };
export const CATS = { prop: 'Prop', props: 'Prop', costume: 'Costume', wardrobe: 'Costume', vfx: 'VFX', fx: 'VFX', location: 'Location', loc: 'Location', set: 'Location', sfx: 'Sound', sound: 'Sound', vehicle: 'Vehicle', animal: 'Animal', extra: 'Extras', extras: 'Extras', makeup: 'Makeup', stunt: 'Stunt' };
export const TAG_RE = /@([A-Za-z]+)(?:\(([^)\n]{1,60})\)|\[([^\]\n]{1,60})\]|:"([^"\n]{1,60})"|:([\w’'-]{1,40}))/g;
export const untag = s => String(s == null ? '' : s).replace(TAG_RE, (m, c, a, b, d, e) => (CATS[c.toLowerCase()] ? a || b || d || e : m));
const cueName = t => String(t || '').replace(/\s*\(.*$/, '').replace(/\s*\^$/, '').trim().toUpperCase();
const wrapChars = (text, width) => { const out = []; String(text == null ? '' : text).split('\n').forEach(par => { let line = ''; par.split(/\s+/).filter(Boolean).forEach(word => { while (word.length > width) { if (line) { out.push(line); line = ''; } out.push(word.slice(0, width)); word = word.slice(width); } const t = line ? line + ' ' + word : word; if (t.length <= width) line = t; else { out.push(line); line = word; } }); out.push(line); }); return out; };
const letters = n => { let s = ''; n++; while (n > 0) { n--; s = String.fromCharCode(65 + n % 26) + s; n = Math.floor(n / 26); } return s; };

/* ---------- scene numbers: 1, 2, 3 until the script is locked; after that a new scene between 4 and 5 is 4A ---------- */
export function sceneNumbers(lines, sp = {}) {
  const map = new Map(); let n = 0, last = '0', sub = 0;
  (lines || []).forEach(l => { if (l.type !== 'scene') return; if (sp.locked) { if (l.num) { last = String(l.num); sub = 0; map.set(l.id, last); } else { map.set(l.id, String(last).replace(/[A-Z]+$/, '') + letters(sub++)); } } else map.set(l.id, String(++n)); });
  return map;
}

/* ---------- pages: the script as rows of 10-pitch type, 54 rows a page ----------
   A row: { col, text, id, kind, mark, num }. Rules: a scene heading never sits alone at the foot of a page; a name keeps at least two
   lines of its speech; a speech that runs over gets (MORE) and NAME (CONT'D); a dual-dialogue pair never splits. */
export function paginate(lines, sp = {}) {
  const nums = sceneNumbers(lines, sp), rev = sp.rev || 0, units = []; let omit = false, lastWho = '', sceneWho = '';
  const list = lines || [];
  for (let i = 0; i < list.length; i++) { const l = list[i], text = untag(l.text || '');
    if (l.type === 'scene') { omit = !!l.omit; sceneWho = ''; units.push({ id: l.id, type: 'scene', before: 2, rows: omit ? ['OMITTED'] : wrapChars(text.toUpperCase(), W.scene), num: nums.get(l.id), rev: l.rev }); continue; }
    if (omit) continue;
    if (l.type === 'character') { const who = cueName(text); let cue = text.toUpperCase().replace(/\s*\^$/, '');
      if (sp.contd !== false && who && who === sceneWho && !/\(CONT/i.test(cue)) cue += ' (CONT’D)'; lastWho = who; sceneWho = who;
      // dual dialogue: this speech and the next one marked "dual" sit side by side
      const next = (() => { let j = i + 1; while (j < list.length && (list[j].type === 'paren' || list[j].type === 'dialogue')) j++; return list[j] && list[j].type === 'character' && list[j].dual ? j : -1; })();
      if (next > 0) { const col = (from, cueText) => { const rows = [{ text: cueText, ind: 8 }]; let j = from + 1; while (j < list.length && (list[j].type === 'paren' || list[j].type === 'dialogue')) { const x = list[j]; wrapChars(x.type === 'paren' ? (/^\(/.test(x.text) ? x.text : '(' + x.text + ')') : x.text, x.type === 'paren' ? 20 : 28).forEach(t => rows.push({ text: t, ind: x.type === 'paren' ? 4 : 0, rev: x.rev })); j++; } return { rows, end: j }; };
        const a = col(i, cue), b = col(next, String(list[next].text || '').toUpperCase().replace(/\s*\^$/, '')), n = Math.max(a.rows.length, b.rows.length), rows = [];
        for (let k = 0; k < n; k++) rows.push({ dual: [a.rows[k] || null, b.rows[k] || null] });
        units.push({ id: l.id, type: 'dual', before: 1, rows, rev: l.rev }); sceneWho = ''; i = b.end - 1; continue; }
      units.push({ id: l.id, type: 'character', before: 1, rows: [cue], who, rev: l.rev }); continue; }
    if (l.type === 'paren') { units.push({ id: l.id, type: 'paren', before: 0, rows: wrapChars(/^\(/.test(text) ? text : '(' + text + ')', W.paren), rev: l.rev }); continue; }
    if (l.type === 'dialogue') { units.push({ id: l.id, type: 'dialogue', before: 0, rows: wrapChars(text, W.dialogue), who: lastWho, rev: l.rev }); continue; }
    if (l.type === 'transition') { units.push({ id: l.id, type: 'transition', before: 1, rows: wrapChars(text.toUpperCase(), 30), rev: l.rev }); continue; }
    if (l.fn === 'pagebreak') { units.push({ id: l.id, type: 'break', before: 0, rows: [] }); continue; }
    units.push({ id: l.id, type: 'action', before: 1, rows: wrapChars(text, W.action), fn: l.fn, rev: l.rev });
  }
  // the pages
  const breaks = sp.locked && Array.isArray(sp.breaks) ? sp.breaks : [], pages = []; let page = null, base = 0, extra = 0;
  const newPage = locked => { if (locked || !sp.locked || !page) { base++; extra = 0; } else extra++; page = { no: base + (extra ? letters(extra - 1) : ''), rows: [] }; pages.push(page); };
  const room = () => LINES_PER_PAGE - page.rows.length;
  const put = (u, text, k, o = {}) => page.rows.push({ id: u.id, kind: u.type, col: o.col != null ? o.col : IND[u.type] || 0, text, mark: !!(rev && u.rev === rev), num: u.type === 'scene' && k === 0 && (sp.on || sp.locked) ? u.num : null, right: u.type === 'transition', center: u.fn === 'centered', dual: o.dual || null });
  newPage(false);
  units.forEach((u, ui) => {
    if (breaks.includes(u.id) && page.rows.length) newPage(true);
    if (u.type === 'break') { if (page.rows.length) newPage(false); return; }
    const top = !page.rows.length, before = top ? 0 : u.before, nx = units[ui + 1];
    let need = before + Math.min(u.rows.length, u.type === 'dialogue' || u.type === 'action' ? 2 : u.rows.length);
    if (u.type === 'scene') need = before + u.rows.length + (nx ? nx.before + Math.min(2, nx.rows.length || 1) : 0);
    if (u.type === 'character') need = before + 1 + (nx ? Math.min(2, nx.rows.length || 1) : 0);
    if (u.type === 'dual') need = before + u.rows.length;
    if (need > room() && !top) newPage(false);
    for (let b = page.rows.length ? u.before : 0; b > 0; b--) page.rows.push({ blank: true });
    if (u.type === 'dual') { u.rows.forEach(r => { put(u, '', 1, { dual: r.dual }); if (rev && r.dual.some(c => c && c.rev === rev)) page.rows[page.rows.length - 1].mark = true; }); return; }
    let k = 0, at0 = -1; const pin = () => breaks.includes(u.id + '@' + k), cont = () => { at0 = k; page.rows.push({ id: u.id, kind: 'character', col: IND.character, text: (u.who || 'VOICE') + ' (CONT’D)', at: k }); };
    while (k < u.rows.length) {
      if (k > 0 && k !== at0 && pin() && page.rows.length) { page.rows.push({ id: u.id, kind: 'more', col: IND.character, text: '(MORE)' }); newPage(true); cont(); }
      if (!room()) { newPage(false); }
      const left = u.rows.length - k;
      if (u.type === 'dialogue' && left > room()) {      // the speech runs over the page
        const fit = room() - 1; if (fit >= 2 && left - fit >= 2) { for (let j = 0; j < fit; j++) put(u, u.rows[k++], k); page.rows.push({ id: u.id, kind: 'more', col: IND.character, text: '(MORE)' }); newPage(pin()); cont(); continue; }
        if (page.rows.length > 2) { newPage(false); if (k > 0) cont(); continue; } }
      put(u, u.rows[k], k); k++; }
  });
  while (pages.length > 1 && !pages[pages.length - 1].rows.length) pages.pop();
  return pages;
}
export const pageCount = (lines, sp) => paginate(lines, sp).length;
// the first line of each page, to pin the pages when the script is locked
export const pageStarts = (lines, sp) => paginate(lines, { ...sp, locked: false }).slice(1).map(p => { const r = p.rows.find(x => x.id); return r ? r.id + (r.at ? '@' + r.at : '') : ''; }).filter(Boolean);

/* ---------- Fountain ---------- */
const NOTE_REV = / ?\[\[rev (\d+)\]\]$/, NOTE_ALT = /^\[\[ALT: ([\s\S]*)\]\]$/;
export function toFountain(lines, meta = {}, sp = {}) {
  const nums = sceneNumbers(lines, sp), out = []; const rv = l => (l.rev ? ' [[rev ' + l.rev + ']]' : '');
  if (meta.title) out.push('Title: ' + meta.title); if (meta.author) out.push('Author: ' + meta.author); if (meta.draft) out.push('Draft date: ' + meta.draft); if (sp.rev) out.push('Revision: ' + REVS[sp.rev][0]); if (out.length) out.push('');
  const one = (l, inner) => { const t = String(l.text || '');
    if (l.type === 'scene') { const num = l.num || (sp.locked || sp.on ? nums.get(l.id) : ''), tag = num ? ' #' + num + '#' : ''; return ['', (SCENE_RE.test(t) ? t.toUpperCase() : '.' + t.toUpperCase()) + tag + rv(l)]; }
    if (l.type === 'character') { const up = t.toUpperCase(); return ['', (/[a-z]/.test(t) || !/[A-Z]/.test(up) ? '@' + t : up) + (l.dual ? ' ^' : '') + rv(l)]; }
    if (l.type === 'paren') return [(/^\(/.test(t) ? t : '(' + t + ')') + rv(l)];
    if (l.type === 'dialogue') return [t.replace(/\n{2,}/g, '\n  \n') + rv(l), ...(Array.isArray(l.alts) ? l.alts.map(a => '[[ALT: ' + String(a).replace(/\]\]/g, ']') + ']]') : [])];
    if (l.type === 'transition') { const up = t.toUpperCase(); return ['', (/TO:$/.test(up) ? up : '> ' + up) + rv(l), '']; }
    if (l.fn === 'pagebreak') return ['', '===', '']; if (l.fn === 'section') return ['', (/^#/.test(t) ? t : '# ' + t)]; if (l.fn === 'synopsis') return ['', '= ' + t.replace(/^=\s*/, '')]; if (l.fn === 'centered') return ['', '> ' + t + ' <']; if (l.fn === 'lyric') return ['', ...t.split('\n').map(x => '~' + x)];
    const first = t.split('\n')[0], risky = SCENE_RE.test(first) || /^[.>#=~@!]/.test(first) || (first === first.toUpperCase() && /[A-Z]/.test(first) && !inner);
    return ['', (risky ? '!' : '') + t + rv(l)]; };
  for (let i = 0; i < lines.length; i++) { const l = lines[i];
    if (l.type === 'scene' && l.omit) { let j = i + 1; const body = []; while (j < lines.length && lines[j].type !== 'scene') body.push(lines[j++]); const num = l.num || nums.get(l.id);
      out.push('', '.OMITTED' + (num ? ' #' + num + '#' : ''), '', '/*OMIT ' + String(l.text || '').replace(/\*\//g, '') + '\n' + body.flatMap(x => one(x)).join('\n').replace(/\*\//g, '* /') + '\n*/'); i = j - 1; continue; }
    out.push(...one(l)); }
  return out.join('\n').replace(/\n{3,}/g, '\n\n').replace(/^\n+/, '') + '\n';
}
export function fromFountain(text) {
  let src = String(text == null ? '' : text).replace(/\r\n?/g, '\n').replace(/\t/g, '    '); const meta = {}, sp = {}, lines = [], skipped = { notes: 0 };
  const omitted = []; src = src.replace(/\/\*OMIT ([^\n]*)\n([\s\S]*?)\*\//g, (m, head, body) => { omitted.push({ head, body }); return '\u0001' + (omitted.length - 1) + '\u0001'; }).replace(/\/\*[\s\S]*?\*\//g, '');
  // title page: "Key: value" lines at the very top, up to the first blank line
  const tp = /^((?:[A-Za-z][A-Za-z ]*:.*\n(?:[ ]{3,}.*\n)*)+)\n/.exec(src + '\n'); if (tp && /^(title|credit|author|authors|source|draft date|contact|revision|copyright|notes)\s*:/i.test(src)) { let key = ''; tp[1].split('\n').forEach(row => { const m = /^([A-Za-z][A-Za-z ]*):\s*(.*)$/.exec(row); if (m) { key = m[1].trim().toLowerCase(); meta[key] = m[2].trim(); } else if (key && row.trim()) meta[key] = (meta[key] ? meta[key] + '\n' : '') + row.trim(); }); src = src.slice(tp[1].length); }
  if (meta.revision) { const k = REVS.findIndex(r => r[0].toLowerCase() === meta.revision.toLowerCase()); if (k > 0) sp.rev = k; }
  const push = (type, t, extra) => { let rev = 0; t = String(t).replace(NOTE_REV, (m, n) => { rev = Math.min(REVS.length - 1, +n || 0); return ''; }); const l = { type, text: t, ...extra }; if (rev) l.rev = rev; lines.push(l); return l; };
  const paras = src.split(/\n[ \t]*\n/), isUpper = s => /[A-Z]/.test(s) && s === s.toUpperCase();
  paras.forEach((para, pi) => { const rows = para.split('\n').map(r => r.replace(/\s+$/, '')).filter((r, i, a) => r.trim() || (i > 0 && i < a.length - 1)); if (!rows.length) return; const first = rows[0].trim();
    const om = /^\u0001(\d+)\u0001$/.exec(first); if (om) { const o = omitted[+om[1]], prev = lines[lines.length - 1]; const inner = fromFountain(o.body).lines; if (prev && prev.type === 'scene' && /^OMITTED$/i.test(prev.text)) { prev.text = o.head; prev.omit = true; } lines.push(...inner); return; }
    if (/^===+$/.test(first)) return void push('action', '', { fn: 'pagebreak' });
    if (/^#+\s?/.test(first) && rows.length === 1) return void push('action', first, { fn: 'section' });
    if (/^=(?!=)/.test(first) && rows.length === 1) return void push('action', first.replace(/^=\s*/, ''), { fn: 'synopsis' });
    if (/^>.*<$/.test(first) && rows.length === 1) return void push('action', first.replace(/^>\s*|\s*<$/g, ''), { fn: 'centered' });
    if (rows.every(r => /^~/.test(r.trim()))) return void push('action', rows.map(r => r.trim().slice(1)).join('\n'), { fn: 'lyric' });
    if ((/^\.(?!\.)/.test(first) || SCENE_RE.test(first)) && rows.length === 1) { let t = first.replace(/^\./, ''), num = ''; t = t.replace(/\s*#([^#\n]+)#\s*(?=( \[\[rev \d+\]\])?$)/, (m, n) => { num = n.trim(); return ''; }); const l = push('scene', t.trim()); if (num) { l.num = num.slice(0, 8); } return; }
    if (/^>/.test(first) && rows.length === 1) return void push('transition', first.replace(/^>\s*/, ''));
    if (rows.length === 1 && isUpper(first.replace(NOTE_REV, '')) && /TO:( \[\[rev \d+\]\])?$/.test(first)) return void push('transition', first);
    if (/^!/.test(first)) return void push('action', rows.join('\n').replace(/^!/, ''));
    const cue = first.replace(NOTE_REV, '').replace(/\s*\^$/, ''), forced = /^@/.test(first);
    if (rows.length > 1 && (forced || (isUpper(cue.replace(/\(.*?\)/g, '')) && !/^[\[(]/.test(cue)))) { const c = push('character', first.replace(/^@/, '').replace(/\s*\^(?=( \[\[rev \d+\]\])?$)/, '')); if (/\^( \[\[rev \d+\]\])?$/.test(first)) c.dual = true; let d = null;
      rows.slice(1).forEach(r => { const t = r.trim(), alt = NOTE_ALT.exec(t); if (alt && d) { (d.alts = d.alts || []).push(alt[1]); return; } if (/^\(.*\)( \[\[rev \d+\]\])?$/.test(t)) { d = null; push('paren', t); return; } if (d && !d.rev && !NOTE_REV.test(t)) d.text += '\n' + t; else d = push('dialogue', t); }); return; }
    push('action', rows.join('\n')); void pi; });
  lines.forEach(l => { if (/\[\[(?!rev |ALT: )[^\]]*\]\]/.test(l.text)) skipped.notes++; });
  if (lines.some(l => l.type === 'scene' && l.num)) sp.on = true;
  return { lines, meta, sp, skipped };
}

/* ---------- the PDF ---------- */
export function screenplayPdf(lines, meta = {}, sp = {}) {
  const doc = makePdf({ title: meta.title, author: meta.author }), X0 = 108, CH = 7.2, Y0 = 72, LH = 12, pages = paginate(lines, sp), rev = sp.rev || 0;
  if (meta.title) { doc.page(); doc.text(String(meta.title).toUpperCase(), 306, 300, { font: 'C', size: 12, align: 'center' }); if (meta.author) { doc.text('written by', 306, 348, { font: 'C', align: 'center' }); doc.text(meta.author, 306, 372, { font: 'C', align: 'center' }); } if (meta.draft) doc.text(meta.draft, 108, 700, { font: 'C' }); if (rev) doc.text(REVS[rev][0] + ' revision', 108, 716, { font: 'C' }); }
  pages.forEach((p, pi) => { doc.page(); if (pi > 0 || meta.title) doc.text(p.no + '.', 540, 40, { font: 'C', align: 'right' }); if (rev && p.rows.some(r => r.mark)) doc.text(REVS[rev][0] + ' Rev.' + (meta.draft ? ' (' + meta.draft + ')' : ''), X0, 40, { font: 'C', size: 10 });
    p.rows.forEach((r, i) => { if (r.blank) return; const y = Y0 + i * LH + 9;
      if (r.dual) { r.dual.forEach((c, k) => { if (c) doc.text(c.text, X0 + ((k ? 31 : 0) + c.ind) * CH, y, { font: 'C' }); }); if (r.mark) doc.text('*', 566, y, { font: 'C' }); return; }
      const bold = r.kind === 'scene';
      if (r.right) doc.text(r.text, X0 + 60 * CH, y, { font: 'C', align: 'right' }); else if (r.center) doc.text(r.text, X0 + 30 * CH, y, { font: 'C', align: 'center' }); else doc.text(r.text, X0 + r.col * CH, y, { font: bold ? 'CB' : 'C' });
      if (r.num) { doc.text(r.num, X0 - 36, y, { font: 'C' }); doc.text(r.num, 548, y, { font: 'C' }); }
      if (r.mark) doc.text('*', 566, y, { font: 'C' }); }); });
  return doc;
}

/* ---------- in the Script studio ---------- */
export function initScreenplay(ctx) {
  const S = () => { const s = ctx.project.script; return s && Array.isArray(s.lines) ? s : { lines: [] }; };
  const SP = make => { const s = S(); if (!s.sp || typeof s.sp !== 'object') { if (!make) return {}; s.sp = {}; } return s.sp; };
  const proj = () => (ctx.vars ? ctx.vars.get('title') : '') || (ctx.$ && ctx.$('proj-name') && ctx.$('proj-name').value) || 'My script';
  const base = () => proj().replace(/[^\w -]+/g, '').trim().replace(/\s+/g, '-').toLowerCase() || 'script';
  const meta = () => ({ title: proj(), author: (ctx.plus && ctx.plus.data && ctx.plus.data.author) || (ctx.me && ctx.me.name) || '', draft: new Date().toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }) });
  const changed = () => { if (ctx.script && ctx.script.refresh) ctx.script.refresh(); else ctx.bus.emit('changed'); };
  const cur = () => (ctx.script && ctx.script.current ? ctx.script.current() : null);
  const sceneOf = l => { const ls = S().lines; let i = ls.indexOf(l); while (i >= 0 && ls[i].type !== 'scene') i--; return i >= 0 ? ls[i] : null; };
  if (!document.getElementById('nx-sp-style')) document.head.append(h('style', { id: 'nx-sp-style' }, REVS.slice(1).map((r, i) => ':where(.sc-line[data-rev="' + (i + 1) + '"]){box-shadow:inset -6px 0 0 ' + r[1] + '}').join('') + ':where(.sc-line.sc-omit){opacity:.55;text-decoration:line-through}:where(.sc-line[data-dual]){box-shadow:inset 6px 0 0 var(--line2,#888)}:where(.sp-dlg){display:grid;grid-template-columns:minmax(0,1fr);gap:12px;width:min(620px,100%);max-height:76vh;overflow:auto;box-sizing:border-box;padding:2px}:where(.sp-dlg select,.sp-dlg button,.sp-dlg input:not([type=checkbox]):not([type=color]):not([type=file])){min-height:44px}:where(.sp-dlg p){margin:0;overflow-wrap:anywhere}:where(.sp-dlg .row){display:flex;flex-wrap:wrap;gap:8px;align-items:center}:where(.sp-dlg h4){margin:0}:where(.sp-sw){display:inline-block;width:14px;height:14px;border-radius:50%;border:1px solid #0006;vertical-align:-2px;margin-right:6px}'));

  function lock() { const s = S(), sp = SP(true); const nums = sceneNumbers(s.lines, { ...sp, locked: false }); s.lines.forEach(l => { if (l.type === 'scene') l.num = nums.get(l.id); }); sp.breaks = pageStarts(s.lines, sp); sp.locked = true; sp.on = true; changed(); ctx.toast('Locked. Scene and page numbers stay put now: a new scene after 4 becomes 4A, and a page that grows becomes 12A.'); }
  async function unlock() { if (!await askConfirm(ctx, 'Unlocking renumbers every scene and page from 1. Do this only if nobody is working from the numbered pages.', { title: 'Unlock the script?', ok: 'Unlock', danger: true })) return; const s = S(), sp = SP(true); sp.locked = false; delete sp.breaks; s.lines.forEach(l => { delete l.num; }); changed(); }
  function setRev(n) { const sp = SP(true); sp.rev = Math.max(0, Math.min(REVS.length - 1, n | 0)); sp.on = true; changed(); ctx.toast(sp.rev ? REVS[sp.rev][0] + ' revision is on. Every line you change from now gets a mark in the margin and an asterisk when printed.' : 'Revision marks are off.'); }
  function clearRev() { S().lines.forEach(l => { delete l.rev; }); changed(); }
  function omit(l) { const sc = l && sceneOf(l); if (!sc) return ctx.toast('Click inside a scene first.'); if (sc.omit) delete sc.omit; else sc.omit = true; changed(); ctx.toast(sc.omit ? 'Scene omitted. It keeps its number and prints as OMITTED. Your words are kept, so you can bring it back.' : 'Scene restored.'); }
  function dual(l) { const ls = S().lines; let i = ls.indexOf(l); while (i >= 0 && ls[i].type !== 'character') { if (ls[i].type === 'scene' || ls[i].type === 'action') { i = -1; break; } i--; } const c = ls[i]; if (!c) return ctx.toast('Click in the second speaker’s lines first.');
    let j = i - 1; while (j >= 0 && (ls[j].type === 'dialogue' || ls[j].type === 'paren')) j--; if (!ls[j] || ls[j].type !== 'character') return ctx.toast('Dual dialogue needs another speech right above this one.'); if (c.dual) delete c.dual; else c.dual = true; changed(); ctx.toast(c.dual ? cueName(ls[j].text) + ' and ' + cueName(c.text) + ' now speak at the same time, side by side on the page.' : 'They speak one after the other again.'); }
  function alts(l, anchor) { if (!l || l.type !== 'dialogue') return ctx.toast('Click in a line of dialogue first.'); const list = Array.isArray(l.alts) ? l.alts : [];
    popMenu(anchor, [{ head: 'Other ways to say this line' }, ...list.map((a, i) => ({ label: a.slice(0, 60), hint: 'use', run: () => { const old = l.text; l.text = a; l.alts[i] = old; changed(); } })), list.length ? '-' : null,
      { label: 'Write another version…', run: async () => { const t = await askPrompt(ctx, 'Another version of this line', { label: 'It is kept with the line. Pick it later to swap it in.', value: '', maxLength: 600 }); if (t && t.trim()) { (l.alts = list).push(t.trim().slice(0, 600)); if (l.alts.length > 8) l.alts.shift(); changed(); } } },
      list.length ? { label: 'Forget the other versions', run: () => { delete l.alts; changed(); } } : null].filter(Boolean)); }
  async function importFountain(text) { const r = fromFountain(text); if (!r.lines.length) { ctx.toast('No script lines were found in that file.', { err: true }); return { ok: false }; }
    const s = S(); if (s.lines.some(l => (l.text || '').trim()) && !await askConfirm(ctx, 'This replaces the ' + s.lines.length + ' lines you have with ' + r.lines.length + ' from the file. You can undo it.', { title: 'Replace your script?', ok: 'Replace', danger: true })) return { ok: false };
    if (!ctx.script || !ctx.script.setRaw) return { ok: false }; ctx.script.setRaw(r.lines.slice(0, 1200), Object.keys(r.sp).length ? r.sp : null);
    ctx.toast(r.lines.length + ' lines brought in from Fountain.' + (r.skipped.notes ? ' Notes in [[brackets]] were kept in the text.' : '')); return { ok: true, count: r.lines.length }; }
  const exportFountain = async () => { const s = S(); if (!s.lines.length) return ctx.toast('Write something first.'); if (await ctx.download(base() + '.fountain', new Blob([toFountain(s.lines, meta(), SP())], { type: 'text/plain' }))) ctx.toast('Saved as Fountain. Final Draft, Highland, WriterDuet and Trelby open it.'); };
  const exportPdf = async () => { const s = S(); if (!s.lines.length) return ctx.toast('Write something first.'); if (await ctx.download(base() + '-screenplay.pdf', screenplayPdf(s.lines, meta(), SP()).blob())) ctx.toast('Screenplay PDF saved: ' + pageCount(s.lines, SP()) + ' pages.'); };
  function open() {
    const s = S(), sp = SP(), l = cur(), sc = l && sceneOf(l), pages = paginate(s.lines, sp).length, file = h('input', { type: 'file', accept: '.fountain,.spmd,.txt,text/plain', hidden: true, onchange: async e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; if (f.size > 2e6) return ctx.toast('That file is too big to be a script.', { err: true }); const r = await importFountain(await f.text()); if (r.ok) ctx.closeModal(); } });
    const again = () => { ctx.closeModal(); open(); }, B = (label, fn, title, cls) => h('button', { type: 'button', class: cls || '', title: title || null, onclick: fn }, label);
    const body = h('div', { class: 'sp-dlg' }, h('h3', null, 'Screenplay'),
      h('p', { class: 'hint' }, pages + (pages === 1 ? ' page' : ' pages') + ' in screenplay layout · about ' + pages + (pages === 1 ? ' minute' : ' minutes') + ' on screen · ' + s.lines.filter(x => x.type === 'scene').length + ' scenes' + (sp.locked ? ' · locked' : '')),
      h('div', { class: 'row' }, h('h4', null, 'Numbers'), sp.locked ? B('Unlock', async () => { await unlock(); again(); }, 'Renumber everything from 1') : B('Lock scenes and pages', () => { lock(); again(); }, 'Freeze the numbers once people start working from the pages', 'primary'),
        h('label', { style: 'flex:1 1 260px;display:flex;gap:8px;align-items:center' }, h('input', { type: 'checkbox', checked: sp.contd !== false, onchange: e => { SP(true).contd = e.target.checked; changed(); } }), h('span', null, 'Add (CONT’D) when the same character goes on speaking'))),
      h('div', { class: 'row' }, h('h4', null, 'Revision'), h('select', { 'aria-label': 'Revision colour', onchange: e => { setRev(+e.target.value); again(); } }, REVS.map((r, i) => h('option', { value: i, selected: (sp.rev || 0) === i }, i ? r[0] + ' pages' : 'Off (first draft)'))), sp.rev ? h('span', null, h('i', { class: 'sp-sw', style: 'background:' + REVS[sp.rev][1] }), 'changed lines are marked') : null,
        s.lines.some(x => x.rev) ? B('Clear all marks', () => { clearRev(); again(); }, 'Remove every revision mark, for a clean new draft') : null),
      h('div', { class: 'row' }, h('h4', null, 'This spot'), B(sc && sc.omit ? 'Bring this scene back' : 'Omit this scene', () => { omit(l); again(); }, 'Keep the scene number but print OMITTED'), B('Dual dialogue', () => { dual(l); again(); }, 'This speech and the one above it are said at the same time'), B('Other versions of this line', e => alts(cur(), e.currentTarget), 'Keep alternate wordings of a line of dialogue')),
      h('div', { class: 'row' }, h('h4', null, 'Files'), file, B('Open a Fountain file', () => file.click(), 'Bring in a .fountain script from Final Draft, Highland or any writing app'), B('Save as Fountain', exportFountain, 'The plain-text screenplay format other apps open'), B('Save as PDF', exportPdf, 'Screenplay layout: Courier 12, numbered scenes and pages', 'primary')),
      h('p', { class: 'hint' }, 'Final Draft’s own .fdx file is not made here. Save as Fountain and open that in Final Draft: it keeps every line.'), h('div', { class: 'row' }, B('Done', () => ctx.closeModal())));
    touchTargets(body); ctx.modal(body, { label: 'Screenplay' });
  }
  ctx.screenplay = { open, lock, unlock, setRev, clearRev, omit, dual, alts, importFountain, exportFountain, exportPdf, REVS,
    paginate: () => paginate(S().lines, SP()), pages: () => pageCount(S().lines, SP()), numbers: () => sceneNumbers(S().lines, SP()), toFountain: () => toFountain(S().lines, meta(), SP()), fromFountain, pdf: () => screenplayPdf(S().lines, meta(), SP()), state: () => ({ ...SP() }) };
  if (ctx.addCommand) { ctx.addCommand({ id: 'screenplay:open', label: 'Screenplay: numbers, revisions, Fountain and PDF', studio: 'script', run: () => { ctx.goStudio('script'); open(); } }); ctx.addCommand({ id: 'screenplay:pdf', label: 'Save the script as a screenplay PDF', studio: 'script', run: exportPdf }); ctx.addCommand({ id: 'screenplay:fountain', label: 'Save the script as Fountain', studio: 'script', run: exportFountain }); }
  if (ctx.summaryParts) ctx.summaryParts.screenplay = () => { const s = S(); return s.lines.length ? 'Screenplay: ' + pageCount(s.lines, SP()) + ' pages' + (SP().locked ? ', locked' : '') + (SP().rev ? ', ' + REVS[SP().rev][0] + ' revision' : '') + '.' : ''; };
}
