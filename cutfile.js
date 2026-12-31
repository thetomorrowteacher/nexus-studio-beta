// Nexus Studio — Cut File Workshop (O-Craft 15). Turns a Design page into a file for a cutting machine or a laser cutter.
// Every shape gets a job (Cut, Score, Draw or Skip), picked from its colour to start with and changeable by hand. The page is
// scaled to real millimetres, pieces can be nested close together to save material, each piece can get a weeding box (for
// vinyl), and a kerf setting grows the outline by half the beam's width so laser parts fit snugly. The Box Maker adds the
// panels of a finger-jointed box for any size and material thickness. Out comes an SVG in millimetres, one coloured group
// per job (red cut, blue score, black draw), which cutting-machine and laser programs open.
// Settings live on the design as D.cut = { mat, pageMm, ops: { itemId: job }, kerf, weed, nest, box }.
import { h } from './ui.js';

export const MATS = { m12: ['Cutting mat 12 × 12 in', 304.8, 304.8], m24: ['Cutting mat 12 × 24 in', 304.8, 609.6], a4: ['A4 sheet', 210, 297], laser: ['Laser bed 300 × 200 mm', 300, 200], laserL: ['Laser bed 600 × 400 mm', 600, 400] };
export const JOBS = [['cut', 'Cut', '#ff0000'], ['score', 'Score', '#0000ff'], ['draw', 'Draw', '#000000'], ['skip', 'Skip', null]];
const JOBCOL = Object.fromEntries(JOBS.map(j => [j[0], j[2]]));
const area = r => { let s = 0; for (let i = 0; i < r.length; i++) { const [x0, y0] = r[i], [x1, y1] = r[(i + 1) % r.length]; s += x0 * y1 - x1 * y0; } return s / 2; };
const bbox = rings => { const p = rings.flat(); return [Math.min(...p.map(q => q[0])), Math.min(...p.map(q => q[1])), Math.max(...p.map(q => q[0])), Math.max(...p.map(q => q[1]))]; };

// grow (d > 0) or shrink a closed outline by d, keeping corners sharp (mitre, capped so spikes stay short)
export function offsetRing(r, d) { if (!d) return r; const n = r.length, s = area(r) > 0 ? 1 : -1;
  return r.map((p, i) => { const a = r[(i - 1 + n) % n], b = r[(i + 1) % n], e1 = [p[0] - a[0], p[1] - a[1]], e2 = [b[0] - p[0], b[1] - p[1]], l1 = Math.hypot(...e1) || 1, l2 = Math.hypot(...e2) || 1;
    const n1 = [e1[1] / l1 * s, -e1[0] / l1 * s], n2 = [e2[1] / l2 * s, -e2[0] / l2 * s], m = [n1[0] + n2[0], n1[1] + n2[1]], ml = Math.hypot(...m) || 1, k = Math.min(3, 1 / Math.max(.33, (m[0] * n1[0] + m[1] * n1[1]) / ml));
    return [p[0] + m[0] / ml * d * k, p[1] + m[1] / ml * d * k]; }); }

// one edge of a finger joint: interior points only, from corner A towards B, fingers sticking out where state is 0
function fingerEdge(A, B, nrm, L, t, fw, flip, plain) { if (plain) return []; let k = Math.max(3, Math.round(L / fw)); if (k % 2 === 0) k++; const pts = [], seg = L / k, dir = [(B[0] - A[0]) / L, (B[1] - A[1]) / L];
  const off = i => (((i % 2 === 0) !== !!flip) ? 0 : t), at = (s, o) => [A[0] + dir[0] * s + nrm[0] * o, A[1] + dir[1] * s + nrm[1] * o];
  for (let j = 1; j < k; j++) { pts.push(at(j * seg, off(j - 1)), at(j * seg, off(j))); } return { pts, o0: off(0), o1: off(k - 1) }; }
// a panel W x H whose four edges (top, right, bottom, left) each say { flip, plain }
function panel(W, H, t, fw, e) { const C = [[0, 0], [W, 0], [W, H], [0, H]], N = [[0, 1], [-1, 0], [0, -1], [1, 0]], L = [W, H, W, H], edges = e.map((q, i) => q.plain ? { pts: [], o0: 0, o1: 0 } : fingerEdge(C[i], C[(i + 1) % 4], N[i], L[i], t, fw, q.flip));
  const ring = []; for (let i = 0; i < 4; i++) { const prev = edges[(i + 3) % 4], cur = edges[i], np = N[(i + 3) % 4], nc = N[i]; ring.push([C[i][0] + np[0] * prev.o1 + nc[0] * cur.o0, C[i][1] + np[1] * prev.o1 + nc[1] * cur.o0]); ring.push(...cur.pts); } return ring; }
// the five (or six) panels of a finger-jointed box, outer size w x d x h millimetres, material thickness t
export function boxPanels({ w = 120, d = 80, h = 60, t = 3, f = 10, open = true }) { const P = (name, W, H, e) => ({ name, rings: [panel(W, H, t, f, e)] });
  const wall = side => [{ plain: open, flip: 0 }, { flip: side }, { flip: 0 }, { flip: side }];
  const out = [P('Front', w, h, wall(0)), P('Back', w, h, wall(0)), P('Left side', d, h, wall(1)), P('Right side', d, h, wall(1)), P('Bottom', w, d, [{ flip: 1 }, { flip: 1 }, { flip: 1 }, { flip: 1 }])];
  if (!open) out.push(P('Lid', w, d, [{ flip: 1 }, { flip: 1 }, { flip: 1 }, { flip: 1 }])); return out; }
// shelf nesting: tallest pieces first, left to right in rows across the material
export function nest(pieces, matW, matH, gap) { const order = pieces.map((p, i) => ({ p, i, b: bbox(p.rings) })).sort((a, b) => (b.b[3] - b.b[1]) - (a.b[3] - a.b[1])); let x = gap, y = gap, rowH = 0, fits = true;
  for (const q of order) { const w = q.b[2] - q.b[0], hh = q.b[3] - q.b[1]; if (x + w + gap > matW && x > gap) { x = gap; y += rowH + gap; rowH = 0; } if (y + hh + gap > matH) fits = false;
    const dx = x - q.b[0], dy = y - q.b[1]; q.p.rings = q.p.rings.map(r => r.map(([a, b]) => [a + dx, b + dy])); if (q.p.text) { q.p.text.x += dx; q.p.text.y += dy; } x += w + gap; rowH = Math.max(rowH, hh); } return fits; }

export function cutDialog(ctx, { D, page, ringsOf, commit }) {
  const C = D.cut = Object.assign({ mat: 'm12', pageMm: 250, ops: {}, kerf: 0, weed: 0, nest: true, box: null }, D.cut || {}), PW = D.w;
  const guess = it => { if (it.t === 'text') return 'draw'; const c = String((it.stroke && it.sw ? it.stroke : it.fill) || '').toLowerCase().replace('#', ''); if (c === '0000ff' || c === '00f') return 'score'; if (c === '000000' || c === '000') return (it.fill && !it.stroke) ? 'cut' : 'draw'; return 'cut'; };
  const jobOf = it => C.ops[it.id] || guess(it);
  const usable = () => page.items.filter(it => !it.hide && (['rect', 'ellipse', 'path'].includes(it.t) || it.t === 'text'));
  function pieces() { const k = C.pageMm / PW, out = [];
    usable().forEach(it => { const job = jobOf(it); if (job === 'skip') return; if (it.t === 'text') { out.push({ job: 'draw', name: (it.text || '').slice(0, 20) || 'Words', rings: [[[it.x * k, it.y * k], [(it.x + it.w) * k, it.y * k], [(it.x + it.w) * k, (it.y + it.h) * k], [it.x * k, (it.y + it.h) * k]]], text: { s: it.text || '', x: it.x * k, y: it.y * k, size: (it.size || 40) * k, color: '#000' }, box: true }); return; }
      const rs = ringsOf(it).map(r => r.map(([x, y]) => [x * k, y * k])); if (!rs.length) return; out.push({ job, name: it.name || it.t, rings: job === 'cut' && C.kerf ? rs.map(r => offsetRing(r, C.kerf / 2)) : rs }); });
    let bx = 6; const by = D.h * k + 10;
    if (C.box) boxPanels(C.box).map(p => { const b = bbox(p.rings), dx = bx - b[0], dy = by - b[1]; bx += b[2] - b[0] + 6; return { ...p, rings: p.rings.map(r => r.map(([x, y]) => [x + dx, y + dy])) }; }).forEach(p => out.push({ job: 'cut', solo: true, name: 'Box: ' + p.name, rings: C.kerf ? p.rings.map(r => offsetRing(r, C.kerf / 2)) : p.rings }));
    // pieces that touch become one group for nesting, so a shape and its score lines stay together
    const groups = []; out.forEach(p => { const b = bbox(p.rings); const g = !p.solo && groups.find(G => !G.solo && G.b[0] < b[2] && b[0] < G.b[2] && G.b[1] < b[3] && b[1] < G.b[3]); if (g) { g.items.push(p); g.b = [Math.min(g.b[0], b[0]), Math.min(g.b[1], b[1]), Math.max(g.b[2], b[2]), Math.max(g.b[3], b[3])]; } else groups.push({ b, items: [p], solo: !!p.solo }); });
    const [, MW, MH] = MATS[C.mat]; let fits = true;
    if (C.nest) { const proxies = groups.map(G => ({ rings: [[[G.b[0], G.b[1]], [G.b[2], G.b[3]]]], G })); fits = nest(proxies, MW, MH, 6 + (C.weed || 0) * 2);
      proxies.forEach(px => { const dx = px.rings[0][0][0] - px.G.b[0], dy = px.rings[0][0][1] - px.G.b[1]; px.G.items.forEach(p => { p.rings = p.rings.map(r => r.map(([a, b]) => [a + dx, b + dy])); if (p.text) { p.text.x += dx; p.text.y += dy; } }); px.G.b = [px.G.b[0] + dx, px.G.b[1] + dy, px.G.b[2] + dx, px.G.b[3] + dy]; }); }
    else { const all = bbox(out.flatMap(p => p.rings)); fits = out.length ? all[2] <= MW && all[3] <= MH && all[0] >= 0 && all[1] >= 0 : true; }
    if (C.weed) groups.forEach(G => { if (G.items.some(p => p.job === 'cut')) { const m = C.weed; out.push({ job: 'cut', name: 'Weeding box', weed: true, rings: [[[G.b[0] - m, G.b[1] - m], [G.b[2] + m, G.b[1] - m], [G.b[2] + m, G.b[3] + m], [G.b[0] - m, G.b[3] + m]]] }); } });
    return { out, fits, MW, MH }; }
  const cv = h('canvas', { class: 'cf-cv', width: 520, height: 520, 'aria-label': 'Preview of the material with the pieces laid out on it' }), g = cv.getContext('2d'), info = h('p', { class: 'cf-info', role: 'status' });
  function draw() { const { out, fits, MW, MH } = pieces(), S = Math.min(500 / MW, 500 / MH); cv.width = Math.round(MW * S) + 20; cv.height = Math.round(MH * S) + 20; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, cv.width, cv.height);
    g.translate(10, 10); g.fillStyle = '#f4f6fa'; g.fillRect(0, 0, MW * S, MH * S); g.strokeStyle = 'rgba(40,60,90,.12)'; g.lineWidth = 1; const step = /m12|m24/.test(C.mat) ? 25.4 : 10;
    for (let x = step; x < MW; x += step) { g.beginPath(); g.moveTo(x * S, 0); g.lineTo(x * S, MH * S); g.stroke(); } for (let y = step; y < MH; y += step) { g.beginPath(); g.moveTo(0, y * S); g.lineTo(MW * S, y * S); g.stroke(); }
    g.strokeStyle = '#8aa0bf'; g.strokeRect(0, 0, MW * S, MH * S); let used = 0;
    out.forEach(p => { g.beginPath(); p.rings.forEach(r => { r.forEach(([x, y], i) => i ? g.lineTo(x * S, y * S) : g.moveTo(x * S, y * S)); g.closePath(); }); if (p.job === 'cut' && !p.weed) { g.fillStyle = 'rgba(255,61,240,.12)'; g.fill('evenodd'); used += Math.abs(p.rings.reduce((s, r) => s + area(r), 0)); }
      g.strokeStyle = JOBCOL[p.job]; g.lineWidth = p.job === 'score' ? 1.5 : 1.2; g.setLineDash(p.job === 'score' ? [4, 3] : p.weed ? [2, 3] : []); g.stroke(); g.setLineDash([]);
      if (p.text) { g.fillStyle = '#000'; g.font = Math.max(6, p.text.size * S) + 'px sans-serif'; g.textBaseline = 'top'; g.fillText(p.text.s.split('\n')[0], p.text.x * S, p.text.y * S); } });
    const cuts = out.filter(p => p.job === 'cut' && !p.weed).length, sc = out.filter(p => p.job === 'score').length, dr = out.filter(p => p.job === 'draw').length;
    info.textContent = `${cuts} to cut · ${sc} to score · ${dr} to draw · pieces cover ${Math.round(used / (MW * MH) * 100)}% of the material` + (fits ? '' : ' · ⚠ Some pieces fall off the material: make the page smaller or choose a bigger mat.');
    info.classList.toggle('warn', !fits); return out; }
  function svg() { const out = draw(), [, MW, MH] = MATS[C.mat], f = n => (+n).toFixed(2), grp = {};
    out.forEach(p => { (grp[p.job] = grp[p.job] || []).push(p.text ? `<text x="${f(p.text.x)}" y="${f(p.text.y + p.text.size * .85)}" font-size="${f(p.text.size)}" font-family="sans-serif" fill="#000000">${p.text.s.split('\n')[0].replace(/[<&>]/g, c => ({ '<': '&lt;', '&': '&amp;', '>': '&gt;' })[c])}</text>` : `<path d="${p.rings.map(r => 'M' + r.map(([x, y]) => f(x) + ' ' + f(y)).join(' L') + ' Z').join(' ')}"/>`); });
    const layers = JOBS.filter(j => grp[j[0]]).map(([k, l, c]) => `<g id="${k}" inkscape:label="${l}" inkscape:groupmode="layer" fill="none" stroke="${c}" stroke-width="0.1">${grp[k].join('')}</g>`).join('\n');
    return `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape" width="${f(MW)}mm" height="${f(MH)}mm" viewBox="0 0 ${f(MW)} ${f(MH)}">\n<!-- Made in Nexus Studio. Red = cut, blue = score, black = draw. Units: millimetres. -->\n${layers}\n</svg>`; }
  const num = (label, key, min, max, step, obj = C, after) => h('label', { class: 'cf-f' }, h('span', null, label), h('input', { type: 'number', min, max, step, value: obj[key], 'aria-label': label, onchange: e => { obj[key] = Math.max(min, Math.min(max, +e.target.value || 0)); after && after(); commit(true); draw(); } }));
  const list = h('div', { class: 'cf-list', role: 'list', 'aria-label': 'What happens to each shape' });
  function drawList() { const its = usable(); list.replaceChildren(...(its.length ? its.map(it => h('div', { class: 'cf-row', role: 'listitem' }, h('span', { class: 'cf-sw', style: `background:${it.t === 'text' ? 'transparent' : (it.fill || it.stroke || 'transparent')}`, 'aria-hidden': 'true' }), h('span', { class: 'cf-name' }, it.t === 'text' ? '“' + (it.text || '').slice(0, 18) + '”' : (it.name || ({ rect: 'Rectangle', ellipse: 'Ellipse', path: 'Shape' })[it.t])),
      h('select', { 'aria-label': 'Job for ' + (it.name || it.t), onchange: e => { C.ops[it.id] = e.target.value; commit(true); draw(); } }, JOBS.filter(j => it.t !== 'text' || j[0] === 'draw' || j[0] === 'skip').map(([k, l]) => h('option', { value: k, selected: jobOf(it) === k }, l))))) : [h('p', { class: 'hint' }, 'This page has no shapes yet. Draw rectangles, circles or pen shapes, or use the Box Maker.')])); }
  const boxBox = h('div', { class: 'cf-box' });
  function drawBox() { const B = C.box; boxBox.replaceChildren(h('label', { class: 'st-check' }, h('input', { type: 'checkbox', checked: !!B, onchange: e => { C.box = e.target.checked ? { w: 120, d: 80, h: 60, t: 3, f: 10, open: true } : null; commit(true); drawBox(); draw(); } }), 'Add a finger-jointed box'),
    B ? h('div', { class: 'cf-grid' }, num('Width mm', 'w', 20, 600, 1, B), num('Depth mm', 'd', 20, 600, 1, B), num('Height mm', 'h', 10, 600, 1, B), num('Material mm', 't', .5, 12, .1, B), num('Finger mm', 'f', 3, 60, 1, B),
      h('label', { class: 'st-check' }, h('input', { type: 'checkbox', checked: !B.open, onchange: e => { B.open = !e.target.checked; commit(true); draw(); } }), 'With a lid')) : null); }
  ctx.modal(h('div', { class: 'cf-dlg' }, h('h3', null, 'Cut file'), h('p', { class: 'hint' }, 'For a cutting machine or a laser cutter. Red lines are cut, blue are scored (folded), black are drawn with a pen or engraved.'),
    h('div', { class: 'cf-wrap' }, h('div', { class: 'cf-left' }, cv, info),
      h('div', { class: 'cf-side' }, h('label', { class: 'cf-f' }, h('span', null, 'Material'), h('select', { 'aria-label': 'Material size', onchange: e => { C.mat = e.target.value; commit(true); draw(); } }, Object.entries(MATS).map(([k, m]) => h('option', { value: k, selected: C.mat === k }, m[0])))),
        num('Page width mm', 'pageMm', 10, 1200, 1), num('Kerf mm', 'kerf', 0, 1, .05), num('Weeding box mm', 'weed', 0, 20, .5),
        h('label', { class: 'st-check' }, h('input', { type: 'checkbox', checked: C.nest, onchange: e => { C.nest = e.target.checked; commit(true); draw(); } }), 'Nest pieces to save material'),
        h('h4', null, 'Shapes'), list, h('h4', null, 'Box Maker'), boxBox)),
    h('div', { class: 'btns' }, h('button', { type: 'button', onclick: () => ctx.closeModal() }, 'Close'), h('button', { type: 'button', class: 'primary', onclick: () => { const s = svg(), a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([s], { type: 'image/svg+xml' })); a.download = (D.name || 'nexus') .replace(/[^\w-]+/g, '-').toLowerCase() + '-cut.svg'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); ctx.toast('Cut file saved (SVG in millimetres). Open it in your cutter or laser program.'); } }, 'Save cut file (SVG)'))));
  drawList(); drawBox(); draw();
  return { svg, pieces }; }
