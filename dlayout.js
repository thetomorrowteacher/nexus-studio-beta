// Nexus Studio — layout smarts for Design pages.
// Stacks (auto layout): items in a stack sit in a row or a column with an even gap and padding, and move together when
//   the first one moves; when one grows, the rest make room. page.stacks = { id: { dir, gap, pad, align, fill, radius } },
//   item.stk = stack id, item.sti = place in it.
// Variants: a symbol can have named looks (Default, Hover, Pressed, Sold out…). Each copy picks one; copies only follow
//   copies with the same look. D.variants = { sym: { name: style } }. A "Hover" look plays when the pointer is over a
//   copy in Present and on the exported website.
// Phone layout (breakpoint): on narrow screens the exported website stacks the page into one readable column, in an
//   order the student sets; items can be hidden on phones. item.ph = { order, hide }.
import { h } from './ui.js';

const uid = () => Math.random().toString(36).slice(2, 9);
export const PLACE = new Set(['id', 'x', 'y', 'rot', 'link', 'grid', 'cell', 'hide', 'lock', 'rg', 'rgi', 'stk', 'sti', 'vr', 'ph', 'name']);
export const styleOf = it => { const o = {}; Object.keys(it).forEach(k => { if (!PLACE.has(k) && k !== 'sym') o[k] = JSON.parse(JSON.stringify(it[k])); }); return o; };

export function layoutStacks(page) { const S = page && page.stacks; if (!S) return; Object.keys(S).forEach(id => { const st = S[id], its = page.items.filter(o => o.stk === id).sort((a, b) => (a.sti || 0) - (b.sti || 0)); if (!its.length) { delete S[id]; return; }
  its.forEach((o, i) => { o.sti = i; }); const pad = +st.pad || 0, gap = +st.gap || 0, row = st.dir === 'row', cross = Math.max(...its.map(o => (row ? o.h : o.w) || 0));
  // lay out from (0,0), then shift so the first item stays exactly where it was dragged
  let cur = pad; const rel = its.map(o => { const off = st.align === 'center' ? (cross - (row ? o.h : o.w)) / 2 : st.align === 'end' ? cross - (row ? o.h : o.w) : 0, r = row ? [cur, pad + off] : [pad + off, cur]; cur += ((row ? o.w : o.h) || 0) + gap; return r; });
  const ox = its[0].x - rel[0][0], oy = its[0].y - rel[0][1]; its.forEach((o, i) => { o.x = Math.round(ox + rel[i][0]); o.y = Math.round(oy + rel[i][1]); });
  const len = cur - gap + pad; st.box = row ? { x: ox, y: oy, w: len, h: cross + pad * 2 } : { x: ox, y: oy, w: cross + pad * 2, h: len }; }); }

export function paintStacks(c, page) { const S = page && page.stacks; if (!S) return; Object.values(S).forEach(st => { if (!st.fill || !st.box) return; const b = st.box; c.save(); c.fillStyle = st.fill; c.beginPath(); c.roundRect(b.x, b.y, b.w, b.h, Math.min(+st.radius || 0, b.w / 2, b.h / 2)); c.fill(); c.restore(); }); }
export function outlineStack(c, page, it, k = 1) { const st = it && it.stk && page.stacks && page.stacks[it.stk]; if (!st || !st.box) return; const b = st.box; c.save(); c.setLineDash([6 / k, 4 / k]); c.strokeStyle = '#f04be0'; c.lineWidth = 1.5 / k; c.strokeRect(b.x - 3 / k, b.y - 3 / k, b.w + 6 / k, b.h + 6 / k); c.restore(); }

export function syncVariant(D, it) { if (!it || !it.sym) return; D.variants = D.variants || {}; const V = D.variants[it.sym] = D.variants[it.sym] || {}; V[it.vr || 'Default'] = styleOf(it); }

// the side-panel rows for one selected item
export function layoutPanel(it, { D, page, commit, toast, row, btn, ask }) { const P = page, S = P.stacks = P.stacks || {}, st = it.stk && S[it.stk], out = [];
  const sel = (label, val, opts, on) => h('select', { 'aria-label': label, onchange: e => on(e.target.value) }, opts.map(([v, n]) => h('option', { value: v, selected: String(val) === String(v) }, n)));
  const num = (label, val, on, max = 400) => { const el = h('input', { type: 'number', min: 0, max, value: Math.round(+val || 0), 'aria-label': label, style: 'width:64px' }); el.onchange = () => on(Math.max(0, Math.min(max, +el.value || 0))); el.onkeydown = e => e.stopPropagation(); return el; };
  if (!st) { const others = Object.entries(S).filter(([, s]) => s.box);
    out.push(row('Stack', btn('Start a stack', () => { const id = uid(); S[id] = { dir: 'col', gap: Math.round(D.w * .02), pad: 0, align: 'start' }; it.stk = id; it.sti = 0; commit(); toast('Stack started. Choose other items and press "Add to stack": they line up with an even gap.'); }, 'Auto layout: line items up in a row or column that stays tidy as they change'),
      others.length ? sel('Add to stack', '', [['', 'Add to stack…']].concat(others.map(([id], i) => [id, 'Stack ' + (i + 1) + ' (' + P.items.filter(o => o.stk === id).length + ' items)'])), v => { if (!v) return; it.stk = v; it.sti = P.items.filter(o => o.stk === v).length; commit(); }) : null)); }
  else { const its = P.items.filter(o => o.stk === it.stk).sort((a, b) => a.sti - b.sti), i = its.indexOf(it);
    out.push(row('Stack', sel('Direction', st.dir, [['col', '↓ Column'], ['row', '→ Row']], v => { st.dir = v; commit(); }), h('label', { class: 'dz-mini' }, 'Gap', num('Gap', st.gap, v => { st.gap = v; commit(); })), h('label', { class: 'dz-mini' }, 'Padding', num('Padding', st.pad, v => { st.pad = v; commit(); }))),
      row('', sel('Line up', st.align, [['start', st.dir === 'row' ? 'Top' : 'Left'], ['center', 'Centre'], ['end', st.dir === 'row' ? 'Bottom' : 'Right']], v => { st.align = v; commit(); }), h('label', { class: 'dz-mini' }, 'Box', h('input', { type: 'color', 'aria-label': 'Stack background', value: /^#[0-9a-f]{6}$/i.test(st.fill || '') ? st.fill : '#ffffff', onchange: e => { st.fill = e.target.value; commit(); } })),
        st.fill ? btn('No box', () => { delete st.fill; commit(); }) : null, st.fill ? h('label', { class: 'dz-mini' }, 'Round', num('Corner round', st.radius, v => { st.radius = v; commit(); }, 200)) : null),
      row('', btn(st.dir === 'row' ? '← Earlier' : '↑ Earlier', () => { if (i > 0) { its[i - 1].sti = i; it.sti = i - 1; commit(); } }, 'Move earlier in the stack'), btn(st.dir === 'row' ? 'Later →' : 'Later ↓', () => { if (i < its.length - 1) { its[i + 1].sti = i; it.sti = i + 1; commit(); } }, 'Move later in the stack'), btn('Leave stack', () => { delete it.stk; delete it.sti; it.x += D.w * .02; commit(); })),
      h('p', { class: 'dz-hint' }, 'Item ' + (i + 1) + ' of ' + its.length + '. Drag the first item to move the whole stack; the others keep their even gaps.')); }
  if (it.sym) { const V = (D.variants && D.variants[it.sym]) || {}, names = ['Default', ...Object.keys(V).filter(n => n !== 'Default')], cur = it.vr || 'Default';
    out.push(row('Look', sel('Variant', cur, names.map(n => [n, n]), v => { const style = V[v]; if (style) { Object.keys(styleOf(it)).forEach(k => { delete it[k]; }); Object.assign(it, JSON.parse(JSON.stringify(style))); } if (v === 'Default') delete it.vr; else it.vr = v; commit(); }),
      btn('New look…', async () => { const n = String(await ask('Name the new look', { placeholder: 'Hover', label: 'Hover plays when the pointer is over it in Present and on your website. Any other name is a look copies can switch to.' }) || '').trim().slice(0, 20); if (!n || n === 'Default') return; D.variants = D.variants || {}; const VV = D.variants[it.sym] = D.variants[it.sym] || {}; if (!VV.Default) VV.Default = styleOf(it); VV[n] = styleOf(it); it.vr = n; commit(); toast('Look "' + n + '" made from this copy. Change its colour or words: only copies with this look follow.'); }, 'Variants: a second look for this symbol, such as Hover or Sold out')),
      Object.keys(V).length > 1 ? h('p', { class: 'dz-hint' }, 'Looks: ' + names.join(', ') + (V.Hover ? '. "Hover" shows when the pointer is over a copy.' : '. Name one "Hover" to make it react to the pointer.')) : null); }
  const ph = it.ph || {};
  out.push(row('On phones', h('label', { class: 'dz-mini' }, h('input', { type: 'checkbox', checked: !!ph.hide, onchange: e => { it.ph = { ...ph, hide: e.target.checked }; if (!it.ph.hide) delete it.ph.hide; if (!Object.keys(it.ph).length) delete it.ph; commit(); } }), 'Hide'),
    h('label', { class: 'dz-mini' }, 'Order', num('Order on phones (0 means top to bottom as placed)', ph.order || 0, v => { it.ph = { ...ph, order: v }; if (!v) delete it.ph.order; if (!Object.keys(it.ph).length) delete it.ph; commit(); }, 99))));
  return out; }

// Phone layout for the website: one column, items in reading order (or the order set), images and shapes full width.
export function phoneCss(page, D, idOf) { const items = page.items.filter(o => !o.hide), order = items.map((o, i) => [o, (o.ph && o.ph.order) || 0, i]).sort((a, b) => (a[1] || 1e3 + a[0].y / D.h * 100 + a[0].x / D.w) - (b[1] || 1e3 + b[0].y / D.h * 100 + b[0].x / D.w));
  const rules = order.map(([o], n) => { const sel = '#' + idOf(o); if (o.ph && o.ph.hide) return sel + '{display:none!important}'; const wide = o.t !== 'text' && o.w / D.w > .5, w = o.t === 'text' ? 92 : Math.min(92, Math.max(40, o.w / D.w * 100 * 1.6)), ar = o.t === 'text' ? '' : 'aspect-ratio:' + Math.max(1, Math.round(o.w)) + '/' + Math.max(1, Math.round(o.h)) + ';';
    return sel + '{position:relative!important;left:auto!important;top:auto!important;order:' + n + ';width:' + (wide ? 92 : w).toFixed(1) + '%!important;height:auto!important;' + ar + 'margin:0 auto 4vw;transform:none!important' + (o.t === 'text' ? ';font-size:' + Math.max(16, Math.round((+o.size || 40) * .55)) + 'px!important' : '') + '}'; });
  return '@media (max-width:640px){.pg{display:flex!important;flex-direction:column;aspect-ratio:auto!important;padding:6vw 0;min-height:100vh}.stk{display:none}' + rules.join('') + '}'; }
