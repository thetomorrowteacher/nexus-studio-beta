// Nexus Studio — Nexus Sheets: a spreadsheet with formulas (O-Craft 21).
// Cells A1…Z200 on several tabs. Formulas start with "=" and use + - * / ^ & and comparisons, cell and range references
// (A1, $B$2, A1:C9, Sheet2!B4) and 28 functions (SUM, AVERAGE, IF, COUNTIF, VLOOKUP…). Fill down and right shift the
// references; copy and paste speak tab-separated text, so cells move to and from other spreadsheet programs. Formats include
// X-Coin. The Nexus twists: "Explain" turns the selected formula into plain words for learners, ready-made studio templates
// (an X-Coin budget, a recycling tracker for the SDGs, a game balance sheet), and "Make chart" sends a range to a Design page.
// Saved as project.sheets = { tabs: [{ name, cells: { A1: { v, b, f, bg } }, w: { A: px } }], at }.
import { h } from './ui.js';
import { rowsToData, parseGrid } from './datavis.js';

const COLS = 26, ROWS = 200, L = i => String.fromCharCode(65 + i), CI = s => s.charCodeAt(0) - 65;
const key = (c, r) => L(c) + (r + 1), parseKey = k => { const m = /^([A-Z])(\d{1,3})$/.exec(k); return m ? [CI(m[1]), +m[2] - 1] : null; };
class Err { constructor(c) { this.c = c; } toString() { return this.c; } }
const E = c => new Err(c), isErr = v => v instanceof Err;

// ---------- formula parser: text -> tree ----------
export function parse(src) { let i = 0; const s = src, peek = () => s[i], ws = () => { while (s[i] === ' ') i++; };
  function prim() { ws(); const c = peek();
    if (c === '(') { i++; const e = cmp(); ws(); if (s[i] !== ')') throw 'paren'; i++; return e; }
    if (c === '"') { let j = i + 1, out = ''; while (j < s.length && s[j] !== '"') out += s[j++]; if (s[j] !== '"') throw 'quote'; i = j + 1; return { t: 'str', v: out }; }
    if (c === '-' ) { i++; return { t: 'neg', a: pow() }; } if (c === '+') { i++; return pow(); }
    let m = /^(\d+\.?\d*|\.\d+)(%?)/.exec(s.slice(i)); if (m) { i += m[0].length; return { t: 'num', v: +m[1] / (m[2] ? 100 : 1) }; }
    m = /^(?:([A-Za-z][\w ]{0,20})!)?(\$?)([A-Za-z])(\$?)(\d{1,3})(?::(\$?)([A-Za-z])(\$?)(\d{1,3}))?/.exec(s.slice(i));
    if (m && !/^[A-Za-z]\d*\(/.test(s.slice(i)) && !/[A-Za-z(]/.test(s[i + m[0].length] || '')) { i += m[0].length; const a = { c: CI(m[3].toUpperCase()), r: +m[5] - 1, ac: !!m[2], ar: !!m[4] }; if (m[7]) return { t: 'range', sh: m[1], a, b: { c: CI(m[7].toUpperCase()), r: +m[9] - 1, ac: !!m[6], ar: !!m[8] } }; return { t: 'ref', sh: m[1], a }; }
    m = /^([A-Za-z][A-Za-z0-9.]*)\s*\(/.exec(s.slice(i)); if (m) { i += m[0].length; const args = []; ws(); if (s[i] !== ')') { for (;;) { args.push(cmp()); ws(); if (s[i] === ',' || s[i] === ';') { i++; continue; } break; } } ws(); if (s[i] !== ')') throw 'paren'; i++; return { t: 'fn', n: m[1].toUpperCase(), args }; }
    m = /^(TRUE|FALSE)\b/i.exec(s.slice(i)); if (m) { i += m[0].length; return { t: 'num', v: m[1].toUpperCase() === 'TRUE' ? 1 : 0, bool: 1 }; }
    throw 'bad'; }
  function pow() { let a = prim(); ws(); while (s[i] === '^') { i++; a = { t: 'op', o: '^', a, b: prim() }; ws(); } return a; }
  function mul() { let a = pow(); ws(); while (s[i] === '*' || s[i] === '/') { const o = s[i++]; a = { t: 'op', o, a, b: pow() }; ws(); } return a; }
  function add() { let a = mul(); ws(); while (s[i] === '+' || s[i] === '-') { const o = s[i++]; a = { t: 'op', o, a, b: mul() }; ws(); } return a; }
  function cat() { let a = add(); ws(); while (s[i] === '&') { i++; a = { t: 'op', o: '&', a, b: add() }; ws(); } return a; }
  function cmp() { let a = cat(); ws(); const m = /^(<=|>=|<>|=|<|>)/.exec(s.slice(i)); if (m) { i += m[0].length; a = { t: 'op', o: m[0], a, b: cat() }; } return a; }
  const tree = cmp(); ws(); if (i < s.length) throw 'extra'; return tree; }

const num = v => isErr(v) ? v : v === '' || v == null ? 0 : typeof v === 'number' ? v : (v = String(v).trim(), v === '' ? 0 : isNaN(+v) ? E('#VALUE!') : +v);
const flat = a => a.flat(Infinity);
const nums = a => flat(a).filter(v => typeof v === 'number');
const crit = c => { const m = /^(<=|>=|<>|=|<|>)?(.*)$/.exec(String(c)), o = m[1] || '=', t = m[2], n = +t; return v => { const x = typeof v === 'number' || (v !== '' && !isNaN(+v)) ? +v : String(v).toLowerCase(), y = t !== '' && !isNaN(n) ? n : t.toLowerCase();
  return o === '=' ? x == y : o === '<>' ? x != y : o === '<' ? x < y : o === '>' ? x > y : o === '<=' ? x <= y : x >= y; }; };
export const FN = {
  SUM: a => nums(a).reduce((x, y) => x + y, 0), AVERAGE: a => { const n = nums(a); return n.length ? n.reduce((x, y) => x + y, 0) / n.length : E('#DIV/0!'); }, MIN: a => nums(a).length ? Math.min(...nums(a)) : 0, MAX: a => nums(a).length ? Math.max(...nums(a)) : 0,
  COUNT: a => nums(a).length, COUNTA: a => flat(a).filter(v => v !== '' && v != null).length, MEDIAN: a => { const n = nums(a).sort((x, y) => x - y); if (!n.length) return E('#NUM!'); const m = n.length >> 1; return n.length % 2 ? n[m] : (n[m - 1] + n[m]) / 2; },
  ROUND: ([x, d]) => { const k = 10 ** num(d || 0); return Math.round(num(x) * k) / k; }, ABS: ([x]) => Math.abs(num(x)), SQRT: ([x]) => num(x) < 0 ? E('#NUM!') : Math.sqrt(num(x)), POWER: ([x, y]) => num(x) ** num(y), MOD: ([x, y]) => num(y) === 0 ? E('#DIV/0!') : num(x) % num(y),
  IF: ([c, a, b]) => (num(c) ? a : b ?? 0), AND: a => flat(a).every(v => num(v)) ? 1 : 0, OR: a => flat(a).some(v => num(v)) ? 1 : 0, NOT: ([x]) => num(x) ? 0 : 1,
  COUNTIF: ([r, c]) => flat([r]).filter(crit(c)).length, SUMIF: ([r, c, s]) => { const R = flat([r]), S = s ? flat([s]) : R, f = crit(c); return R.reduce((t, v, i) => t + (f(v) ? (typeof S[i] === 'number' ? S[i] : 0) : 0), 0); },
  AVERAGEIF: ([r, c, s]) => { const R = flat([r]), S = s ? flat([s]) : R, f = crit(c), p = R.map((v, i) => f(v) ? S[i] : null).filter(v => typeof v === 'number'); return p.length ? p.reduce((x, y) => x + y, 0) / p.length : E('#DIV/0!'); },
  VLOOKUP: ([k, r, col, exact]) => { if (!Array.isArray(r)) return E('#REF!'); const c = num(col) - 1; const row = r.find(row => String(row[0]).toLowerCase() === String(k).toLowerCase()) || (exact === 0 || exact === undefined ? null : null); return row ? (row[c] ?? E('#REF!')) : E('#N/A'); },
  CONCAT: a => flat(a).join(''), LEN: ([x]) => String(x ?? '').length, UPPER: ([x]) => String(x ?? '').toUpperCase(), LOWER: ([x]) => String(x ?? '').toLowerCase(), TRIM: ([x]) => String(x ?? '').trim().replace(/\s+/g, ' '),
  LEFT: ([x, n]) => String(x ?? '').slice(0, num(n ?? 1)), RIGHT: ([x, n]) => { const s = String(x ?? ''); return s.slice(Math.max(0, s.length - num(n ?? 1))); },
  TODAY: () => Math.floor(Date.now() / 864e5) + 25569, PI: () => Math.PI, RANDBETWEEN: ([a, b]) => Math.floor(num(a) + Math.random() * (num(b) - num(a) + 1)),
};
const LAZY = new Set(['IF']);
// ---------- evaluation ----------
export function makeBook(B) {
  const vals = new Map(), busy = new Set(), tabIx = n => n == null ? null : B.tabs.findIndex(t => t.name.toLowerCase() === String(n).trim().toLowerCase());
  function cellVal(ti, c, r) { if (ti < 0 || c < 0 || c >= COLS || r < 0 || r >= ROWS) return E('#REF!'); const id = ti + ':' + key(c, r); if (vals.has(id)) return vals.get(id); if (busy.has(id)) return E('#CYCLE!');
    const cell = B.tabs[ti].cells[key(c, r)], raw = cell ? cell.v : ''; let v;
    if (typeof raw === 'string' && raw.startsWith('=')) { busy.add(id); try { v = ev(parse(raw.slice(1)), ti); } catch (e) { v = E(typeof e === 'string' ? '#ERROR!' : '#ERROR!'); } busy.delete(id); if (Array.isArray(v)) v = v[0] ? v[0][0] : ''; }
    else v = raw === '' || raw == null ? '' : !isNaN(+raw) && String(raw).trim() !== '' ? +raw : raw;
    vals.set(id, v); return v; }
  function ev(n, ti) { switch (n.t) {
    case 'num': return n.v; case 'str': return n.v;
    case 'neg': { const v = num(ev(n.a, ti)); return isErr(v) ? v : -v; }
    case 'ref': { const t = n.sh ? tabIx(n.sh) : ti; return t < 0 ? E('#REF!') : cellVal(t, n.a.c, n.a.r); }
    case 'range': { const t = n.sh ? tabIx(n.sh) : ti; if (t < 0) return E('#REF!'); const out = []; for (let r = Math.min(n.a.r, n.b.r); r <= Math.max(n.a.r, n.b.r); r++) { const row = []; for (let c = Math.min(n.a.c, n.b.c); c <= Math.max(n.a.c, n.b.c); c++) row.push(cellVal(t, c, r)); out.push(row); } return out; }
    case 'fn': { const f = FN[n.n]; if (!f) return E('#NAME?'); if (LAZY.has(n.n)) { const c = num(ev(n.args[0], ti)); if (isErr(c)) return c; return n.args[c ? 1 : 2] ? ev(n.args[c ? 1 : 2], ti) : (c ? 1 : 0); }
      const args = n.args.map(a => ev(a, ti)), bad = flat(args).find(isErr); if (bad && !['COUNTA', 'COUNT', 'IF'].includes(n.n)) return bad; try { return f(args); } catch (e) { return E('#VALUE!'); } }
    case 'op': { const a = ev(n.a, ti), b = ev(n.b, ti), A = Array.isArray(a) ? a[0][0] : a, Bv = Array.isArray(b) ? b[0][0] : b; if (isErr(A)) return A; if (isErr(Bv)) return Bv;
      if (n.o === '&') return String(A ?? '') + String(Bv ?? '');
      if (['=', '<>', '<', '>', '<=', '>='].includes(n.o)) { const x = typeof A === 'string' && isNaN(+A) ? A.toLowerCase() : num(A), y = typeof Bv === 'string' && isNaN(+Bv) ? Bv.toLowerCase() : num(Bv); return ({ '=': x == y, '<>': x != y, '<': x < y, '>': x > y, '<=': x <= y, '>=': x >= y })[n.o] ? 1 : 0; }
      const x = num(A), y = num(Bv); if (isErr(x)) return x; if (isErr(y)) return y; if (n.o === '/' && y === 0) return E('#DIV/0!'); return n.o === '+' ? x + y : n.o === '-' ? x - y : n.o === '*' ? x * y : n.o === '/' ? x / y : x ** y; } } }
  return { get: (ti, c, r) => cellVal(ti, c, r), reset: () => { vals.clear(); busy.clear(); } };
}
// move relative references when a formula is filled or pasted somewhere else
export function shift(f, dc, dr) { if (typeof f !== 'string' || !f.startsWith('=')) return f; let out = '', i = 0, inStr = false; const s = f;
  while (i < s.length) { const ch = s[i]; if (ch === '"') { inStr = !inStr; out += ch; i++; continue; } if (inStr) { out += ch; i++; continue; }
    const m = /^(\$?)([A-Z])(\$?)(\d{1,3})(?![\d(A-Za-z])/.exec(s.slice(i)); const prev = s[i - 1] || '';
    if (m && !/[A-Za-z0-9_.]/.test(prev)) { const c = m[1] ? CI(m[2]) : CI(m[2]) + dc, r = m[3] ? +m[4] : +m[4] + dr; out += (c < 0 || c >= COLS || r < 1 || r > ROWS) ? '#REF!' : m[1] + L(c) + m[3] + r; i += m[0].length; continue; }
    out += ch; i++; } return out; }
// "Explain": a formula in plain words
export function explain(src) { let t; try { t = parse(src.replace(/^=/, '')); } catch (e) { return 'This formula has a mistake in it: check the brackets and quotes.'; }
  const ref = a => (a.sh ? a.sh + ' ' : '') + L(a.a.c) + (a.a.r + 1), rng = n => { const w = Math.abs(n.b.c - n.a.c) + 1, hh = Math.abs(n.b.r - n.a.r) + 1; return `${L(n.a.c)}${n.a.r + 1} to ${L(n.b.c)}${n.b.r + 1} (${w * hh} cells)`; };
  const say = n => { switch (n.t) { case 'num': return n.bool ? (n.v ? 'TRUE' : 'FALSE') : String(+n.v.toFixed(6)); case 'str': return `the words "${n.v}"`; case 'neg': return 'minus ' + say(n.a); case 'ref': return 'the value in ' + ref(n); case 'range': return 'the cells ' + rng(n);
    case 'op': return ({ '+': `${say(n.a)} plus ${say(n.b)}`, '-': `${say(n.a)} minus ${say(n.b)}`, '*': `${say(n.a)} times ${say(n.b)}`, '/': `${say(n.a)} divided by ${say(n.b)}`, '^': `${say(n.a)} to the power of ${say(n.b)}`, '&': `${say(n.a)} joined to ${say(n.b)}`, '=': `whether ${say(n.a)} equals ${say(n.b)}`, '<>': `whether ${say(n.a)} is not ${say(n.b)}`, '<': `whether ${say(n.a)} is less than ${say(n.b)}`, '>': `whether ${say(n.a)} is more than ${say(n.b)}`, '<=': `whether ${say(n.a)} is at most ${say(n.b)}`, '>=': `whether ${say(n.a)} is at least ${say(n.b)}` })[n.o];
    case 'fn': { const A = n.args.map(say), W = { SUM: `the total of ${A.join(' and ')}`, AVERAGE: `the average of ${A.join(' and ')}`, MIN: `the smallest of ${A.join(' and ')}`, MAX: `the biggest of ${A.join(' and ')}`, COUNT: `how many numbers are in ${A.join(' and ')}`, COUNTA: `how many cells are filled in ${A.join(' and ')}`, MEDIAN: `the middle value of ${A.join(' and ')}`,
      ROUND: `${A[0]} rounded to ${A[1] || '0'} decimal places`, IF: `if ${A[0]}, then ${A[1] || 'TRUE'}, otherwise ${A[2] || 'FALSE'}`, COUNTIF: `how many of ${A[0]} match ${A[1]}`, SUMIF: `the total of ${A[2] || A[0]} where ${A[0]} matches ${A[1]}`, VLOOKUP: `look for ${A[0]} in the first column of ${A[1]} and give column ${A[2]} of that row`, ABS: `${A[0]} without its minus sign`, SQRT: `the square root of ${A[0]}`, CONCAT: `${A.join(', ')} joined together`, TODAY: "today's date" };
      return W[n.n] || `${n.n.toLowerCase()} of ${A.join(', ')}`; } } };
  const out = say(t); return out.charAt(0).toUpperCase() + out.slice(1) + '.'; }

const TEMPLATES = {
  'X-Coin budget': { A1: 'Item', B1: 'Cost (XC)', C1: 'How many', D1: 'Total', A2: 'Studio badge', B2: '40', C2: '1', A3: 'Power-up', B3: '15', C3: '3', A4: 'Sticker pack', B4: '5', C4: '6', A5: 'Team snacks', B5: '12', C5: '2', D2: '=B2*C2', D3: '=B3*C3', D4: '=B4*C4', D5: '=B5*C5', A7: 'Spent', D7: '=SUM(D2:D5)', A8: 'My X-Coin', D8: '250', A9: 'Left over', D9: '=D8-D7', A10: 'Can I afford it?', D10: '=IF(D9>=0,"Yes","Not yet")', _f: { B: 'xc', D: 'xc' }, _b: ['A1', 'B1', 'C1', 'D1', 'A7', 'A9'] },
  'Recycling tracker (SDG 12)': { A1: 'Week', B1: 'Plastic kg', C1: 'Paper kg', D1: 'Cans kg', E1: 'Total kg', A2: '1', B2: '3.2', C2: '5.1', D2: '1.4', A3: '2', B3: '2.8', C3: '6.0', D3: '1.9', A4: '3', B4: '4.1', C4: '4.7', D4: '2.2', A5: '4', B5: '3.6', C5: '5.5', D5: '2.0', E2: '=SUM(B2:D2)', E3: '=SUM(B3:D3)', E4: '=SUM(B4:D4)', E5: '=SUM(B5:D5)', A7: 'Average', B7: '=AVERAGE(B2:B5)', C7: '=AVERAGE(C2:C5)', D7: '=AVERAGE(D2:D5)', E7: '=AVERAGE(E2:E5)', A8: 'Best week', E8: '=MAX(E2:E5)', A9: 'Weeks over 10 kg', E9: '=COUNTIF(E2:E5,">10")', _b: ['A1', 'B1', 'C1', 'D1', 'E1', 'A7', 'A8', 'A9'] },
  'Game balance': { A1: 'Level', B1: 'Enemy HP', C1: 'Player damage', D1: 'Hits to win', E1: 'Coins dropped', A2: '1', B2: '20', C2: '5', A3: '2', B3: '=ROUND(B2*1.4,0)', C3: '=C2+1', A4: '3', B4: '=ROUND(B3*1.4,0)', C4: '=C3+1', A5: '4', B5: '=ROUND(B4*1.4,0)', C5: '=C4+1', A6: '5', B6: '=ROUND(B5*1.4,0)', C6: '=C5+1', D2: '=ROUNDUP', E2: '=A2*10', _fill: true, _b: ['A1', 'B1', 'C1', 'D1', 'E1'] },
};
TEMPLATES['Game balance'].D2 = '=ROUND(B2/C2+0.49,0)'; ['3', '4', '5', '6'].forEach(r => { TEMPLATES['Game balance']['D' + r] = `=ROUND(B${r}/C${r}+0.49,0)`; TEMPLATES['Game balance']['E' + r] = `=A${r}*10`; });

export function fmt(v, f) { if (isErr(v)) return v.c; if (v === '' || v == null) return ''; if (typeof v !== 'number') return String(v);
  if (f === 'pct') return (v * 100).toFixed(1).replace(/\.0$/, '') + '%'; if (f === 'xc') return '⨯ ' + (Math.round(v * 100) / 100).toLocaleString() + ' XC'; if (f === 'num2') return v.toFixed(2);
  if (f === 'date') { const d = new Date(Math.round((v - 25569) * 864e5)); return isNaN(d) ? String(v) : d.toISOString().slice(0, 10); } return Number.isInteger(v) ? String(v) : String(+v.toFixed(6)); }

export function openSheets(ctx) {
  const B = ctx.project.sheets = ctx.project.sheets && Array.isArray(ctx.project.sheets.tabs) ? ctx.project.sheets : { tabs: [{ name: 'Sheet1', cells: {}, w: {} }], at: 0 };
  let ti = Math.min(B.at || 0, B.tabs.length - 1), sel = [0, 0], anc = [0, 0], editing = false, undo = [], redo = [], book = makeBook(B), dragSel = false, stale = false;
  const T = () => B.tabs[ti], cellOf = (c, r) => T().cells[key(c, r)], save = () => { ctx.project.sheets = B; ctx.bus && ctx.bus.emit('changed'); };
  const snap = () => { undo.push(JSON.stringify(B.tabs)); if (undo.length > 80) undo.shift(); redo.length = 0; };
  const used = () => { let mr = 0, mc = 0; Object.keys(T().cells).forEach(k => { const p = parseKey(k); if (p && T().cells[k].v !== '') { mc = Math.max(mc, p[0]); mr = Math.max(mr, p[1]); } }); return [mc, mr]; };
  const rect = () => [Math.min(sel[0], anc[0]), Math.min(sel[1], anc[1]), Math.max(sel[0], anc[0]), Math.max(sel[1], anc[1])];
  const nameBox = h('output', { class: 'sh-name', 'aria-label': 'Selected cell' }), bar = h('input', { class: 'sh-bar', type: 'text', 'aria-label': 'Cell contents or formula', spellcheck: 'false', autocomplete: 'off' }), explainEl = h('p', { class: 'sh-explain', role: 'status' }), statEl = h('div', { class: 'sh-stat', role: 'status' });
  const grid = h('div', { class: 'sh-grid', tabindex: 0, role: 'grid', 'aria-label': 'Spreadsheet. Arrow keys move, type to fill a cell, Enter to edit, Shift and arrows to select.' }), tabsEl = h('div', { class: 'sh-tabs', role: 'tablist', 'aria-label': 'Sheets' });
  let nRows = 40, nCols = 12;
  function setCell(c, r, v, o) { const k = key(c, r), cur = T().cells[k] || {}; if (v === '' && !cur.b && !cur.f && !cur.bg) delete T().cells[k]; else T().cells[k] = { ...cur, v, ...(o || {}) }; }
  function render() { stale = false; book.reset(); const [mc, mr] = used(); nRows = Math.min(ROWS, Math.max(nRows, mr + 12, 40, sel[1] + 2, anc[1] + 2)); nCols = Math.min(COLS, Math.max(nCols, mc + 3, 12, sel[0] + 2, anc[0] + 2)); const [x0, y0, x1, y1] = rect();
    const tb = h('table', { class: 'sh-table' }), colW = c => (T().w && T().w[L(c)]) || 96;
    tb.append(h('thead', null, h('tr', null, h('th', { class: 'sh-corner' }), ...Array.from({ length: nCols }, (_, c) => h('th', { scope: 'col', style: `width:${colW(c)}px`, class: c >= x0 && c <= x1 ? 'on' : '' }, L(c))))));
    const body = h('tbody'); for (let r = 0; r < nRows; r++) { const tr = h('tr', null, h('th', { scope: 'row', class: r >= y0 && r <= y1 ? 'on' : '' }, String(r + 1)));
      for (let c = 0; c < nCols; c++) { const cl = cellOf(c, r), v = cl ? book.get(ti, c, r) : '', inR = c >= x0 && c <= x1 && r >= y0 && r <= y1, isSel = c === sel[0] && r === sel[1];
        const td = h('td', { 'data-c': c, 'data-r': r, role: 'gridcell', 'aria-selected': String(inR), class: (inR ? 'in ' : '') + (isSel ? 'cur ' : '') + (typeof v === 'number' ? 'n ' : '') + (isErr(v) ? 'err ' : '') + (cl && cl.b ? 'b' : ''), style: cl && cl.bg ? `background:${cl.bg}` : null }, fmt(v, cl && (cl.f || colFmt(c))));
        tr.append(td); } body.append(tr); }
    tb.append(body); grid.replaceChildren(tb); const cl = cellOf(...sel); nameBox.textContent = key(x0, y0) + (x1 > x0 || y1 > y0 ? ':' + key(x1, y1) : ''); if (!editing) bar.value = cl ? cl.v : '';
    explainEl.textContent = cl && typeof cl.v === 'string' && cl.v.startsWith('=') ? '💡 ' + explain(cl.v) : ''; stats(); tabs(); const td = grid.querySelector('td.cur'); if (td && td.scrollIntoView) td.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }
  const colFmt = c => T().colF && T().colF[L(c)];
  function stats() { const [x0, y0, x1, y1] = rect(); if (x0 === x1 && y0 === y1) { statEl.textContent = ''; return; } const n = []; let filled = 0; for (let r = y0; r <= y1; r++) for (let c = x0; c <= x1; c++) { const v = cellOf(c, r) ? book.get(ti, c, r) : ''; if (v !== '') filled++; if (typeof v === 'number') n.push(v); }
    statEl.textContent = n.length ? `Sum ${fmt(n.reduce((a, b) => a + b, 0))} · Average ${fmt(n.reduce((a, b) => a + b, 0) / n.length)} · Count ${n.length}` : `${filled} filled`; }
  function tabs() { tabsEl.replaceChildren(...B.tabs.map((t, i) => h('button', { type: 'button', role: 'tab', 'aria-selected': String(i === ti), class: 'sh-tab' + (i === ti ? ' on' : ''), onclick: () => { ti = B.at = i; sel = anc = [0, 0]; render(); }, title: 'Double-click to rename', ondblclick: e => { const b = e.currentTarget, inp = h('input', { class: 'sh-tabname', value: t.name, maxlength: 24, 'aria-label': 'Sheet name' }); const done = ok => { if (ok && inp.value.trim()) { snap(); t.name = inp.value.trim(); save(); } render(); grid.focus(); }; inp.addEventListener('keydown', k => { k.stopPropagation(); if (k.key === 'Enter') done(true); if (k.key === 'Escape') { k.preventDefault(); done(false); } }); inp.addEventListener('blur', () => done(true), { once: true }); b.replaceWith(inp); inp.select(); } }, t.name)),
    h('button', { type: 'button', class: 'sh-tab add', 'aria-label': 'Add a sheet', onclick: () => { if (B.tabs.length >= 8) return; snap(); B.tabs.push({ name: 'Sheet' + (B.tabs.length + 1), cells: {}, w: {} }); ti = B.at = B.tabs.length - 1; save(); render(); } }, '+')); }
  function commitBar() { if (!editing) return; editing = false; stale = true; snap(); setCell(...sel, bar.value.trim() === '' ? '' : bar.value); save(); }
  function move(dc, dr, extend) { sel = [Math.max(0, Math.min(COLS - 1, sel[0] + dc)), Math.max(0, Math.min(ROWS - 1, sel[1] + dr))]; if (!extend) anc = sel.slice(); paintSel(); }
  bar.addEventListener('input', () => { editing = true; const tdc = grid.querySelector('td.cur'); if (tdc) tdc.textContent = bar.value; });
  bar.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); commitBar(); move(0, e.shiftKey ? -1 : 1); grid.focus(); } else if (e.key === 'Tab') { e.preventDefault(); commitBar(); move(e.shiftKey ? -1 : 1, 0); grid.focus(); } else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); editing = false; render(); grid.focus(); } });
  bar.addEventListener('blur', () => { if (editing) { commitBar(); render(); } });
  /* Selection only changes classes on the cells already drawn, so the cell under the pointer is never replaced mid-click
     (replacing it lost the pointerup and left the drag stuck on). The grid captures the pointer for a drag, and the drag
     ends on pointerup, pointercancel, a lost capture, the window losing focus, or any move with no button held. */
  function paintSel() { const [x0, y0, x1, y1] = rect(); if (stale || !grid.querySelector(`td[data-c="${sel[0]}"][data-r="${sel[1]}"]`)) return render();
    grid.querySelectorAll('td').forEach(td => { const c = +td.dataset.c, r = +td.dataset.r, inR = c >= x0 && c <= x1 && r >= y0 && r <= y1, cur = c === sel[0] && r === sel[1];
      if (td.classList.contains('in') !== inR) { td.classList.toggle('in', inR); td.setAttribute('aria-selected', String(inR)); } td.classList.toggle('cur', cur); });
    grid.querySelectorAll('thead th[scope=col]').forEach((th, c) => th.classList.toggle('on', c >= x0 && c <= x1)); grid.querySelectorAll('tbody th[scope=row]').forEach((th, r) => th.classList.toggle('on', r >= y0 && r <= y1));
    const cl = cellOf(...sel); nameBox.textContent = key(x0, y0) + (x1 > x0 || y1 > y0 ? ':' + key(x1, y1) : ''); if (!editing) bar.value = cl ? cl.v : '';
    explainEl.textContent = cl && typeof cl.v === 'string' && cl.v.startsWith('=') ? '💡 ' + explain(cl.v) : ''; stats(); const td = grid.querySelector('td.cur'); if (td && td.scrollIntoView) td.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }
  let dragId = null; const endDrag = () => { dragSel = false; if (dragId != null) { try { if (grid.hasPointerCapture(dragId)) grid.releasePointerCapture(dragId); } catch (e) { /* already released */ } dragId = null; } };
  const cellAtPoint = e => { const el = document.elementFromPoint(e.clientX, e.clientY), td = el && el.closest && el.closest('td'); return td && grid.contains(td) ? [+td.dataset.c, +td.dataset.r] : null; };
  grid.addEventListener('pointerdown', e => { if (e.button !== 0) return; const td = e.target.closest('td'); if (!td) return; e.preventDefault(); const was = editing; if (editing) commitBar(); const p = [+td.dataset.c, +td.dataset.r];
    if (e.shiftKey) sel = p; else { sel = p; anc = p.slice(); } dragSel = true; dragId = e.pointerId; try { grid.setPointerCapture(e.pointerId); } catch (er) { /* fine without */ }
    if (was) render(); else paintSel(); grid.focus({ preventScroll: true }); });
  grid.addEventListener('pointermove', e => { if (!dragSel) return; if (e.buttons === 0) { endDrag(); return; } const p = cellAtPoint(e); if (!p || (p[0] === sel[0] && p[1] === sel[1])) return; sel = p; paintSel(); });
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(t => grid.addEventListener(t, endDrag));
  const winEnd = () => { if (!grid.isConnected) { window.removeEventListener('pointerup', winEnd); window.removeEventListener('blur', winEnd); return; } endDrag(); };
  window.addEventListener('pointerup', winEnd); window.addEventListener('blur', winEnd);
  grid.addEventListener('dblclick', e => { if (e.target.closest('td')) { bar.focus(); bar.setSelectionRange(bar.value.length, bar.value.length); } });
  function clearRange() { snap(); const [x0, y0, x1, y1] = rect(); for (let r = y0; r <= y1; r++) for (let c = x0; c <= x1; c++) delete T().cells[key(c, r)]; save(); render(); }
  function fill(dir) { snap(); const [x0, y0, x1, y1] = rect(); if (dir === 'down') { for (let c = x0; c <= x1; c++) { const src = cellOf(c, y0); for (let r = y0 + 1; r <= y1; r++) src ? T().cells[key(c, r)] = { ...src, v: shift(src.v, 0, r - y0) } : delete T().cells[key(c, r)]; } }
    else for (let r = y0; r <= y1; r++) { const src = cellOf(x0, r); for (let c = x0 + 1; c <= x1; c++) src ? T().cells[key(c, r)] = { ...src, v: shift(src.v, c - x0, 0) } : delete T().cells[key(c, r)]; } save(); render(); }
  function copyText() { const [x0, y0, x1, y1] = rect(), rows = []; for (let r = y0; r <= y1; r++) { const row = []; for (let c = x0; c <= x1; c++) { const cl = cellOf(c, r); row.push(cl ? fmt(book.get(ti, c, r), cl.f) : ''); } rows.push(row.join('\t')); } return rows.join('\n'); }
  let clip = null; function copy() { const [x0, y0, x1, y1] = rect(); clip = { x0, y0, cells: [] }; for (let r = y0; r <= y1; r++) for (let c = x0; c <= x1; c++) { const cl = cellOf(c, r); if (cl) clip.cells.push([c - x0, r - y0, { ...cl }]); } clip.text = copyText(); try { navigator.clipboard && navigator.clipboard.writeText(clip.text); } catch (e) { /* the inner copy still works */ } ctx.toast('Copied ' + key(x0, y0) + (x1 > x0 || y1 > y0 ? ':' + key(x1, y1) : '') + '.'); }
  function pasteText(text) { snap(); if (clip && text === clip.text) { clip.cells.forEach(([dc, dr, cl]) => { const c = sel[0] + dc, r = sel[1] + dr; if (c < COLS && r < ROWS) T().cells[key(c, r)] = { ...cl, v: shift(cl.v, sel[0] - clip.x0, sel[1] - clip.y0) }; }); }
    else { const rows = String(text).replace(/\r/g, '').split('\n').filter((l, i, a) => l !== '' || i < a.length - 1).map(l => l.split(l.includes('\t') ? '\t' : ',')); rows.forEach((row, dr) => row.forEach((v, dc) => { const c = sel[0] + dc, r = sel[1] + dr; if (c < COLS && r < ROWS) setCell(c, r, v.trim()); })); }
    save(); render(); }
  grid.addEventListener('paste', e => { e.preventDefault(); pasteText(e.clipboardData.getData('text/plain')); });
  grid.addEventListener('copy', e => { e.preventDefault(); copy(); e.clipboardData.setData('text/plain', clip.text); });
  grid.addEventListener('keydown', e => { const k = e.key, mod = e.ctrlKey || e.metaKey; e.stopPropagation();
    const arrows = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }; if (arrows[k]) { e.preventDefault(); move(...arrows[k], e.shiftKey); return; }
    if (k === 'Tab') { e.preventDefault(); move(e.shiftKey ? -1 : 1, 0); return; } if (k === 'Enter' || k === 'F2') { e.preventDefault(); bar.focus(); return; }
    if (k === 'Delete' || k === 'Backspace') { e.preventDefault(); clearRange(); return; }
    if (mod && k.toLowerCase() === 'z') { e.preventDefault(); (e.shiftKey ? doRedo : doUndo)(); return; } if (mod && k.toLowerCase() === 'y') { e.preventDefault(); doRedo(); return; }
    if (mod && k.toLowerCase() === 'd') { e.preventDefault(); fill('down'); return; } if (mod && k.toLowerCase() === 'r') { e.preventDefault(); fill('right'); return; } if (mod && k.toLowerCase() === 'b') { e.preventDefault(); bold(); return; }
    if (mod && k.toLowerCase() === 'a') { e.preventDefault(); const [mc, mr] = used(); anc = [0, 0]; sel = [mc, mr]; render(); return; }
    if (!mod && k.length === 1) { e.preventDefault(); editing = true; bar.value = k; bar.focus(); const tdc = grid.querySelector('td.cur'); if (tdc) tdc.textContent = k; } });
  const doUndo = () => { if (!undo.length) return; redo.push(JSON.stringify(B.tabs)); B.tabs = JSON.parse(undo.pop()); ti = Math.min(ti, B.tabs.length - 1); save(); render(); }, doRedo = () => { if (!redo.length) return; undo.push(JSON.stringify(B.tabs)); B.tabs = JSON.parse(redo.pop()); save(); render(); };
  const each = fn => { snap(); const [x0, y0, x1, y1] = rect(); for (let r = y0; r <= y1; r++) for (let c = x0; c <= x1; c++) { const k = key(c, r), cl = T().cells[k] || { v: '' }; fn(cl); T().cells[k] = cl; } save(); render(); };
  function bold() { const on = !(cellOf(...sel) || {}).b; each(cl => { cl.b = on ? 1 : 0; if (!cl.b) delete cl.b; }); }
  function sortCol(desc) { const [, mr] = used(), c = sel[0]; if (mr < 2) return; snap(); const rows = []; for (let r = 1; r <= mr; r++) { const row = []; for (let cc = 0; cc < COLS; cc++) row.push(T().cells[key(cc, r)]); rows.push({ row, v: book.get(ti, c, r) }); }
    rows.sort((a, b) => { const x = a.v, y = b.v; if (x === '' && y !== '') return 1; if (y === '' && x !== '') return -1; const r = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y)); return desc ? -r : r; });
    rows.forEach((o, i) => o.row.forEach((cl, cc) => { const k = key(cc, i + 1); if (cl) T().cells[k] = cl; else delete T().cells[k]; })); save(); render(); ctx.toast('Sorted by column ' + L(c) + '. Row 1 stayed as the header.'); }
  function chart() { if (!ctx.design || !ctx.design.addItem) return ctx.toast('Open the Design studio once first.'); const [x0, y0, x1, y1] = rect(); if (x1 === x0 && y1 === y0) return ctx.toast('Select a block of cells first: labels in the first column, a header row on top.');
    const rows = []; for (let r = y0; r <= y1; r++) { const row = []; for (let c = x0; c <= x1; c++) { const v = cellOf(c, r) ? book.get(ti, c, r) : ''; row.push(isErr(v) ? '' : String(v)); } rows.push(row); } const data = rowsToData(rows); if (!data) return ctx.toast('A chart needs at least two rows and two columns.');
    const D = ctx.design.state, W = D.w, H = D.h; ctx.design.addItem({ id: Math.random().toString(36).slice(2, 9), t: 'chart', kind: 'column', x: W * .1, y: H * .3, w: W * .8, h: W * .5, title: T().name, data, colors: ctx.design.chartColors ? ctx.design.chartColors() : ['#38e0ff', '#f04be0', '#ffb22e', '#39ff88', '#9b5cff'], ink: ctx.design.chartInk ? ctx.design.chartInk() : '#e9eff7', font: 'clean' });
    ctx.closeModal(); ctx.goStudio('design'); ctx.toast('Chart added to your Design page. Change its kind in the panel.'); }
  const fileIn = h('input', { type: 'file', accept: '.csv,.tsv,.txt', hidden: true, onchange: async e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; const rows = parseGrid(await f.text()); if (!rows) return ctx.toast('That file has no rows.'); snap(); rows.slice(0, ROWS).forEach((row, r) => row.slice(0, COLS).forEach((v, c) => setCell(c, r, String(v)))); save(); render(); ctx.toast(rows.length + ' rows brought in.'); } });
  function csv() { const [mc, mr] = used(), q = s => /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s, lines = []; for (let r = 0; r <= mr; r++) { const row = []; for (let c = 0; c <= mc; c++) { const cl = cellOf(c, r); row.push(q(cl ? String(fmt(book.get(ti, c, r), '')) : '')); } lines.push(row.join(',')); } return lines.join('\n'); }
  function template(name) { const t = TEMPLATES[name]; snap(); const tab = { name: name.split(' (')[0].slice(0, 24), cells: {}, w: { A: 150 } }; Object.entries(t).forEach(([k, v]) => { if (!k.startsWith('_')) tab.cells[k] = { v }; }); (t._b || []).forEach(k => { tab.cells[k] = { ...(tab.cells[k] || { v: '' }), b: 1 }; }); if (t._f) tab.colF = t._f;
    B.tabs.push(tab); ti = B.at = B.tabs.length - 1; sel = anc = [0, 0]; save(); render(); }
  const fmtSel = h('select', { 'aria-label': 'Number format', onchange: e => { const v = e.target.value; e.target.value = ''; if (!v) return; each(cl => { if (v === 'auto') delete cl.f; else cl.f = v; }); } }, h('option', { value: '' }, 'Format'), [['auto', 'Automatic'], ['num2', '2 decimals'], ['pct', 'Percent'], ['xc', 'X-Coin'], ['date', 'Date']].map(([v, l]) => h('option', { value: v }, l)));
  const fillSel = h('select', { 'aria-label': 'Cell colour', onchange: e => { const v = e.target.value; e.target.value = ''; if (!v) return; each(cl => { if (v === 'none') delete cl.bg; else cl.bg = v; }); } }, h('option', { value: '' }, 'Colour'), [['none', 'No colour'], ['rgba(56,224,255,.22)', 'Cyan'], ['rgba(240,75,224,.22)', 'Magenta'], ['rgba(255,178,46,.25)', 'Amber'], ['rgba(57,255,136,.2)', 'Green']].map(([v, l]) => h('option', { value: v }, l)));
  const tplSel = h('select', { 'aria-label': 'Start from a template', onchange: e => { const v = e.target.value; e.target.value = ''; if (v) template(v); } }, h('option', { value: '' }, 'Templates'), Object.keys(TEMPLATES).map(k => h('option', { value: k }, k)));
  const tb = (label, fn, title) => h('button', { type: 'button', class: 'tool mini', title: title || label, onclick: () => { fn(); grid.focus(); } }, label);
  ctx.modal(h('div', { class: 'sh-dlg' }, h('div', { class: 'sh-head' }, h('h3', null, 'Nexus Sheets'), h('div', { class: 'sh-tools', role: 'toolbar', 'aria-label': 'Sheet tools' }, tb('Undo', doUndo), tb('Redo', doRedo), tb('B', bold, 'Bold (Ctrl+B)'), fmtSel, fillSel, tb('Fill ↓', () => fill('down'), 'Fill down (Ctrl+D)'), tb('Fill →', () => fill('right'), 'Fill right (Ctrl+R)'), tb('Sort A→Z', () => sortCol(false), 'Sort rows by this column'), tb('Sort Z→A', () => sortCol(true)), tb('Make chart', chart, 'Send the selected cells to a Design page as a chart'), tplSel,
      fileIn, tb('Open CSV', () => fileIn.click()), tb('Save CSV', async () => { await ctx.download((T().name || 'sheet').replace(/\W+/g, '-') + '.csv', new Blob([csv()], { type: 'text/csv' })); }))),
    h('div', { class: 'sh-fx' }, nameBox, h('span', { class: 'sh-fxl', 'aria-hidden': 'true' }, 'ƒx'), bar), explainEl, grid, h('div', { class: 'sh-foot' }, tabsEl, statEl), h('div', { class: 'btns' }, h('button', { type: 'button', onclick: () => ctx.closeModal() }, 'Close'))));
  render(); requestAnimationFrame(() => grid.focus());
  return { get book() { return B; }, set: (k, v) => { const p = parseKey(k); snap(); setCell(p[0], p[1], v); save(); render(); }, val: k => { const p = parseKey(k); book.reset(); return book.get(ti, p[0], p[1]); }, text: k => { const p = parseKey(k); return fmt(book.get(ti, p[0], p[1]), (cellOf(...p) || {}).f || colFmt(p[0])); }, select: (a, b) => { const p = parseKey(a), q = parseKey(b || a); anc = p; sel = q; render(); }, fill, template, sortCol, chart, csv, pasteText, copy, tab: i => { ti = i; render(); } }; }

export function initSheets(ctx) { ctx.sheets = { open: () => openSheets(ctx) }; }
