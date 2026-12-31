// Nexus Studio — charts and tables for Design pages. Two item kinds drawn on the page canvas like any other item, so they
// export, present, go to Video and print with everything else:
//   { t: 'chart', kind: 'column'|'bar'|'line'|'area'|'pie'|'donut', data: { labels: [], series: [{ name, values: [] }] },
//     colors: [..], ink, title, legend, values, grid, font }
//   { t: 'table', rows: [[cell, ...], ...], header: true, band: true, head, ink, line, fill, align, font }
// The editor is a small grid of cells, with paste from a spreadsheet (tab or comma separated) and table → chart.
import { h } from './ui.js';

const num = v => { const n = parseFloat(String(v == null ? '' : v).replace(/[^0-9.\-]/g, '')); return Number.isFinite(n) ? n : 0; };
const fmt = n => (Math.abs(n) >= 1000 ? (Math.round(n / 100) / 10) + 'k' : String(Math.round(n * 100) / 100));
export const CHART_KINDS = [['column', 'Columns'], ['bar', 'Bars'], ['line', 'Line'], ['area', 'Area'], ['pie', 'Pie'], ['donut', 'Donut']];

export function parseGrid(text) { const lines = String(text || '').replace(/\r/g, '').split('\n').filter(l => l.trim()); if (!lines.length) return null; const sep = lines[0].includes('\t') ? '\t' : lines[0].includes(';') && !lines[0].includes(',') ? ';' : ',';
  const split = l => { if (sep !== ',') return l.split(sep); const out = []; let cur = '', q = false; for (const ch of l) { if (ch === '"') q = !q; else if (ch === ',' && !q) { out.push(cur); cur = ''; } else cur += ch; } out.push(cur); return out; };
  const rows = lines.slice(0, 40).map(l => split(l).slice(0, 12).map(s => s.trim())); const w = Math.max(...rows.map(r => r.length)); return rows.map(r => r.concat(Array(w - r.length).fill(''))); }
// a table's rows as chart data: first row = series names, first column = labels
export function rowsToData(rows) { if (!rows || rows.length < 2 || rows[0].length < 2) return null; return { labels: rows.slice(1).map(r => String(r[0] || '')), series: rows[0].slice(1).map((name, j) => ({ name: String(name || 'Series ' + (j + 1)), values: rows.slice(1).map(r => num(r[j + 1])) })) }; }
export function dataToRows(d) { return [[''].concat(d.series.map(s => s.name))].concat(d.labels.map((l, i) => [l].concat(d.series.map(s => String(s.values[i] ?? ''))))); }

export function paintChart(c, it, family) { const W = it.w, H = it.h, d = it.data || { labels: [], series: [] }, cols = it.colors && it.colors.length ? it.colors : ['#38e0ff', '#f04be0', '#ffb22e', '#19b8a6', '#7c5cff'], ink = it.ink || '#ffffff', fs = Math.max(10, Math.min(W, H) * .045);
  const f = (w, s) => w + ' ' + Math.round(s) + 'px ' + (family || 'Geist, sans-serif'); c.save(); c.textBaseline = 'middle'; let top = 0;
  if (it.title) { c.fillStyle = ink; c.font = f(700, fs * 1.5); c.textAlign = 'center'; c.fillText(it.title, W / 2, fs * 1.1, W); top = fs * 2.4; }
  const series = d.series.filter(s => s && Array.isArray(s.values)), n = d.labels.length;
  const legendH = it.legend !== false && (series.length > 1 || it.kind === 'pie' || it.kind === 'donut') ? fs * 2 : 0;
  if (legendH) { const items = it.kind === 'pie' || it.kind === 'donut' ? d.labels.map((l, i) => [l, cols[i % cols.length]]) : series.map((s, i) => [s.name, cols[i % cols.length]]); c.font = f(500, fs * .9); let x = 0; const widths = items.map(([l]) => c.measureText(l).width + fs * 2), total = widths.reduce((a, b) => a + b, 0); x = Math.max(0, (W - total) / 2);
    items.forEach(([l, col], i) => { c.fillStyle = col; c.fillRect(x, H - legendH / 2 - fs * .35, fs * .7, fs * .7); c.fillStyle = ink; c.textAlign = 'left'; c.fillText(l, x + fs, H - legendH / 2); x += widths[i]; }); }
  const area = { x: 0, y: top, w: W, h: H - top - legendH };
  if (!n || !series.length) { c.fillStyle = ink; c.globalAlpha *= .6; c.font = f(500, fs); c.textAlign = 'center'; c.fillText('Add some numbers', W / 2, H / 2); c.restore(); return; }
  if (it.kind === 'pie' || it.kind === 'donut') { const vals = (series[0].values || []).map(v => Math.max(0, num(v))), sum = vals.reduce((a, b) => a + b, 0) || 1, r = Math.min(area.w, area.h) / 2 * .9, cx = W / 2, cy = area.y + area.h / 2; let a0 = -Math.PI / 2;
    vals.forEach((v, i) => { const a1 = a0 + v / sum * Math.PI * 2; c.beginPath(); if (it.kind === 'donut') { c.arc(cx, cy, r, a0, a1); c.arc(cx, cy, r * .55, a1, a0, true); } else { c.moveTo(cx, cy); c.arc(cx, cy, r, a0, a1); } c.closePath(); c.fillStyle = cols[i % cols.length]; c.fill(); c.strokeStyle = it.gap || 'rgba(0,0,0,.25)'; c.lineWidth = Math.max(1, r * .012); c.stroke();
      if (it.values !== false && v / sum > .04) { const am = (a0 + a1) / 2, rr = it.kind === 'donut' ? r * .78 : r * .62; c.fillStyle = '#ffffff'; c.font = f(700, fs * .95); c.textAlign = 'center'; c.shadowColor = 'rgba(0,0,0,.5)'; c.shadowBlur = 4; c.fillText(Math.round(v / sum * 100) + '%', cx + Math.cos(am) * rr, cy + Math.sin(am) * rr); c.shadowBlur = 0; } a0 = a1; });
    if (it.kind === 'donut') { if (series[0].name) { c.fillStyle = ink; c.font = f(700, fs * 1.1); c.textAlign = 'center'; c.fillText(series[0].name, cx, cy, r); } }
    c.restore(); return; }
  const all = series.flatMap(s => s.values.map(num)), max = Math.max(0, ...all), min = Math.min(0, ...all), span = (max - min) || 1, horiz = it.kind === 'bar';
  c.font = f(500, fs * .85); const labW = horiz ? Math.min(area.w * .3, Math.max(...d.labels.map(l => c.measureText(l).width)) + fs) : 0, valW = horiz ? 0 : c.measureText(fmt(max)).width + fs * .8, labH = horiz ? 0 : fs * 1.8;
  const px = area.x + (horiz ? labW : valW), py = area.y + fs * .5, pw = area.w - (horiz ? labW : valW) - fs * .5, ph = area.h - labH - fs * .5;
  const vy = v => py + ph - (num(v) - min) / span * ph, vx = v => px + (num(v) - min) / span * pw;
  if (it.grid !== false) { c.strokeStyle = ink; c.globalAlpha *= .18; c.lineWidth = 1; for (let k = 0; k <= 4; k++) { c.beginPath(); if (horiz) { const x = px + pw * k / 4; c.moveTo(x, py); c.lineTo(x, py + ph); } else { const y = py + ph * k / 4; c.moveTo(px, y); c.lineTo(px + pw, y); } c.stroke(); } c.globalAlpha /= .18;
    if (!horiz) { c.fillStyle = ink; c.textAlign = 'right'; c.globalAlpha *= .7; for (let k = 0; k <= 4; k++) c.fillText(fmt(min + span * (4 - k) / 4), px - fs * .4, py + ph * k / 4); c.globalAlpha /= .7; } }
  c.fillStyle = ink; c.textAlign = horiz ? 'right' : 'center';
  d.labels.forEach((l, i) => { if (horiz) c.fillText(l, px - fs * .4, py + ph * (i + .5) / n, labW - fs * .5); else c.fillText(l, px + pw * (i + .5) / n, py + ph + labH / 2, pw / n * .95); });
  if (it.kind === 'line' || it.kind === 'area') series.forEach((s, j) => { const col = cols[j % cols.length], pts = s.values.slice(0, n).map((v, i) => [px + pw * (i + .5) / n, vy(v)]);
      if (it.kind === 'area') { c.beginPath(); c.moveTo(pts[0][0], vy(Math.max(min, 0))); pts.forEach(p => c.lineTo(p[0], p[1])); c.lineTo(pts[pts.length - 1][0], vy(Math.max(min, 0))); c.closePath(); c.fillStyle = col; c.globalAlpha *= .35; c.fill(); c.globalAlpha /= .35; }
      c.beginPath(); pts.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]))); c.strokeStyle = col; c.lineWidth = Math.max(2, fs * .22); c.lineJoin = 'round'; c.stroke();
      pts.forEach((p, i) => { c.beginPath(); c.arc(p[0], p[1], Math.max(3, fs * .28), 0, 7); c.fillStyle = col; c.fill(); if (it.values !== false) { c.fillStyle = ink; c.textAlign = 'center'; c.fillText(fmt(num(s.values[i])), p[0], p[1] - fs * .9); } }); });
  else { const groupW = (horiz ? ph : pw) / n, barW = groupW * .76 / series.length;
    series.forEach((s, j) => { c.fillStyle = cols[j % cols.length]; s.values.slice(0, n).forEach((v, i) => { const o = groupW * i + groupW * .12 + barW * j, r = Math.min(barW * .25, fs * .4);
      if (horiz) { const x0 = vx(Math.max(min, 0)), x1 = vx(v); c.beginPath(); c.roundRect(Math.min(x0, x1), py + o, Math.abs(x1 - x0), barW, r); c.fill(); if (it.values !== false) { c.save(); c.fillStyle = ink; c.textAlign = 'left'; c.fillText(fmt(num(v)), Math.max(x0, x1) + fs * .3, py + o + barW / 2); c.restore(); } }
      else { const y0 = vy(Math.max(min, 0)), y1 = vy(v); c.beginPath(); c.roundRect(px + o, Math.min(y0, y1), barW, Math.abs(y1 - y0), r); c.fill(); if (it.values !== false) { c.save(); c.fillStyle = ink; c.textAlign = 'center'; c.fillText(fmt(num(v)), px + o + barW / 2, Math.min(y0, y1) - fs * .55); c.restore(); } } }); }); }
  c.restore(); }

export function paintTable(c, it, family) { const rows = Array.isArray(it.rows) && it.rows.length ? it.rows : [['']], nr = rows.length, nc = Math.max(...rows.map(r => r.length)), W = it.w, H = it.h, rh = H / nr, cw = W / nc, ink = it.ink || '#111111', line = it.line || 'rgba(0,0,0,.18)';
  const fs = Math.max(9, Math.min(rh * .42, cw * .2, 60)); c.save(); c.textBaseline = 'middle';
  c.beginPath(); c.roundRect(0, 0, W, H, Math.min(16, W * .02)); c.clip(); if (it.fill) { c.fillStyle = it.fill; c.fillRect(0, 0, W, H); }
  rows.forEach((r, i) => { const head = it.header !== false && i === 0; if (head) { c.fillStyle = it.head || '#222a45'; c.fillRect(0, 0, W, rh); } else if (it.band !== false && i % 2 === 0) { c.fillStyle = it.bandColor || 'rgba(0,0,0,.05)'; c.fillRect(0, i * rh, W, rh); }
    for (let j = 0; j < nc; j++) { const v = String(r[j] ?? ''), numeric = /^[\s$€£¥-]*[0-9][0-9.,]*\s*%?$/.test(v) && !head, al = it.align || (numeric ? 'right' : 'left'), pad = fs * .6, x = al === 'right' ? (j + 1) * cw - pad : al === 'center' ? (j + .5) * cw : j * cw + pad;
      c.fillStyle = head ? (it.headInk || '#ffffff') : ink; c.font = (head || (j === 0 && it.firstBold) ? '700 ' : '500 ') + Math.round(fs) + 'px ' + (family || 'Geist, sans-serif'); c.textAlign = al; let t = v; while (t.length > 1 && c.measureText(t).width > cw - pad * 2) t = t.slice(0, -2) + '…'; c.fillText(t, x, i * rh + rh / 2); } });
  c.strokeStyle = line; c.lineWidth = Math.max(1, fs * .06); for (let i = 1; i < nr; i++) { c.beginPath(); c.moveTo(0, i * rh); c.lineTo(W, i * rh); c.stroke(); } if (it.cols !== false) for (let j = 1; j < nc; j++) { c.beginPath(); c.moveTo(j * cw, 0); c.lineTo(j * cw, H); c.stroke(); }
  c.restore(); }

// The editor shown in Design's details panel for a chart or a table.
export function dataPanel(it, { commit, render, kit, addItem, fonts }) {
  const isChart = it.t === 'chart', rowsOf = () => (isChart ? dataToRows(it.data || { labels: [], series: [] }) : it.rows), setRows = rows => { if (isChart) { const d = rowsToData(rows); if (d) it.data = d; } else it.rows = rows; };
  const wrap = h('div', { class: 'dv-panel' });
  function grid() { const rows = rowsOf(), g = h('div', { class: 'dv-grid', role: 'grid', 'aria-label': isChart ? 'Chart numbers' : 'Table cells', style: 'grid-template-columns:repeat(' + rows[0].length + ',minmax(56px,1fr))' });
    rows.forEach((r, i) => r.forEach((v, j) => { const corner = isChart && i === 0 && j === 0; const inp = h('input', { value: v, disabled: corner || null, 'aria-label': corner ? 'Empty corner' : (isChart ? (i === 0 ? 'Series name ' + j : j === 0 ? 'Label ' + i : 'Value for ' + (rows[i][0] || 'row ' + i) + ', ' + (rows[0][j] || 'series ' + j)) : 'Row ' + (i + 1) + ', column ' + (j + 1)), class: (i === 0 ? 'dv-h ' : '') + (isChart && i > 0 && j > 0 ? 'dv-n' : ''), inputmode: isChart && i > 0 && j > 0 ? 'decimal' : null });
      inp.oninput = () => { const rr = rowsOf(); rr[i][j] = inp.value.slice(0, 80); setRows(rr); render(); }; inp.onchange = commit; inp.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') { const nx = g.children[(i + 1) * rows[0].length + j]; if (nx) nx.focus(); } }; g.append(inp); }));
    return g; }
  const edit = (fn) => () => { const rows = rowsOf().map(r => r.slice()); fn(rows); setRows(rows); commit(); draw(); };
  const btn = (label, fn, title) => h('button', { type: 'button', title: title || null, onclick: fn }, label);
  const sel = (label, key, opts, dflt) => h('label', { class: 'vd-row' }, h('span', null, label), h('select', { 'aria-label': label, onchange: e => { it[key] = e.target.value; commit(); draw(); } }, opts.map(([v, n]) => h('option', { value: v, selected: (it[key] ?? dflt) === v }, n))));
  const tog = (label, key, dflt = true) => h('label', { class: 'dv-tog' }, h('input', { type: 'checkbox', checked: (it[key] ?? dflt) !== false, onchange: e => { it[key] = e.target.checked; commit(); } }), label);
  const color = (label, key, dflt) => h('label', { class: 'dv-col' }, h('span', null, label), h('input', { type: 'color', 'aria-label': label, value: /^#[0-9a-f]{6}$/i.test(it[key] || '') ? it[key] : dflt, onchange: e => { it[key] = e.target.value; commit(); } }));
  function draw() { const rows = rowsOf(), paste = h('textarea', { rows: 2, placeholder: 'Paste rows from a spreadsheet here (tab or comma separated)', 'aria-label': 'Paste from a spreadsheet' }); paste.onkeydown = e => e.stopPropagation();
    paste.oninput = () => { const g = parseGrid(paste.value); if (!g || g.length < 1) return; if (isChart && (g.length < 2 || g[0].length < 2)) return; setRows(g); commit(); draw(); };
    wrap.replaceChildren(h('h4', null, isChart ? 'Chart' : 'Table'),
      isChart ? sel('Kind', 'kind', CHART_KINDS, 'column') : null,
      isChart ? h('label', { class: 'vd-row' }, h('span', null, 'Title'), (() => { const t = h('input', { value: it.title || '', placeholder: 'What the chart shows', 'aria-label': 'Chart title' }); t.oninput = () => { it.title = t.value.slice(0, 80); render(); }; t.onchange = commit; t.onkeydown = e => e.stopPropagation(); return t; })()) : null,
      grid(),
      h('div', { class: 'btns dv-btns' }, btn('+ Row', edit(r => r.push(r[0].map((_, j) => (j === 0 && isChart ? 'Item ' + r.length : isChart ? '0' : ''))))), btn('+ Column', edit(r => r.forEach((row, i) => row.push(i === 0 ? (isChart ? 'Series ' + row.length : 'Column ' + (row.length + 1)) : isChart ? '0' : '')))),
        rows.length > (isChart ? 2 : 1) ? btn('− Row', edit(r => r.pop())) : null, rows[0].length > (isChart ? 2 : 1) ? btn('− Column', edit(r => r.forEach(row => row.pop()))) : null),
      paste,
      isChart ? h('div', { class: 'dv-togs' }, tog('Values', 'values'), tog('Legend', 'legend'), tog('Grid lines', 'grid')) : h('div', { class: 'dv-togs' }, tog('Header row', 'header'), tog('Stripes', 'band'), tog('Column lines', 'cols'), tog('Bold first column', 'firstBold', false)),
      !isChart ? sel('Align', 'align', [['', 'Auto (numbers right)'], ['left', 'Left'], ['center', 'Centre'], ['right', 'Right']], '') : null,
      sel('Font', 'font', Object.entries(fonts).map(([k, v]) => [k, v[0]]), 'clean'),
      h('div', { class: 'dv-cols' }, isChart ? [color('Text', 'ink', '#ffffff'), ...(it.colors || kit()).slice(0, 5).map((cc, i) => h('label', { class: 'dv-col' }, h('span', null, 'Colour ' + (i + 1)), h('input', { type: 'color', 'aria-label': 'Series colour ' + (i + 1), value: /^#[0-9a-f]{6}$/i.test(cc) ? cc : '#38e0ff', onchange: e => { it.colors = (it.colors || kit()).slice(0, 5); it.colors[i] = e.target.value; commit(); } })))]
        : [color('Text', 'ink', '#111111'), color('Header', 'head', '#222a45'), color('Header text', 'headInk', '#ffffff'), color('Background', 'fill', '#ffffff')]),
      h('div', { class: 'btns' }, isChart ? btn('Use brand kit colours', () => { it.colors = kit().slice(0, 5); commit(); draw(); }) : btn('Make a chart from this table', () => { const d = rowsToData(it.rows); if (!d) return; addItem({ t: 'chart', kind: 'column', data: d, x: it.x, y: it.y + it.h + 20, w: it.w, h: Math.max(200, it.w * .6), colors: kit().slice(0, 5), ink: it.ink || '#ffffff', font: it.font }); }, 'First row: series names. First column: labels.'),
        isChart ? btn('Show as a table', () => addItem({ t: 'table', rows: dataToRows(it.data), x: it.x, y: it.y + it.h + 20, w: it.w, h: Math.min(600, 54 * (it.data.labels.length + 1)), header: true, band: true, head: (it.colors || kit())[0], font: it.font })) : null));
  }
  draw(); return wrap; }
