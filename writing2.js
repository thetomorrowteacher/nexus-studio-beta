// Nexus Studio — Writing Room 2: Gallery wall, Story lanes, Writing Pulse, Word export, mood-board pins and threads,
// genre art for empty cards and a removable demo world. Everything is drawn here (canvas and SVG); no AI, no downloads.
//   Gallery   poster cards (student art first, genre art when empty) that grow into a detail panel and shrink back
//   Lanes     event cards over era bars from the World map, one lane per place, drag to reorder
//   Pulse     reading level band, sentence heartbeat (click a spike to jump to it), word variety, overused and filler
//             words, dialogue share and pacing per scene, shown with gauge rings
//   bookDocx  a Word document built in the browser (a stored ZIP of WordprocessingML)
//   pinBoard  the Pre-Production mood board as a pin board: pictures and notes joined by dotted, labelled threads
// Saved inside existing data: lore entries (portrait = shared-library id, pic = drawn demo art, demo = true),
// pre.mood.mode / pos / notes / threads.
import { h } from './ui.js';
import { makeZip } from './pdfmini.js';
import { SWATCH } from './genre.js';

const TAU = Math.PI * 2;
const hash = s => { let x = 2166136261; for (const c of String(s)) x = Math.imul(x ^ c.charCodeAt(0), 16777619); return x >>> 0; };
const rng = seed => { let a = seed >>> 0 || 1; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const NEXUS = ['#0b1020', '#e9eff7', '#9fb0c8', '#38e0ff', '#f04be0', '#f2f5fc'];
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[c]);
const strip = s => String(s || '').replace(/\[\[([^\]\n]+)\]\]/g, '$1');
const mix = (a, b, t) => { const p = x => [1, 3, 5].map(i => parseInt(x.slice(i, i + 2), 16)); const A = p(a), B = p(b); return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join(''); };
export const reduced = () => (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches) || document.body.classList.contains('motion-off');

/* ---------- genre art: a painterly backdrop and an emblem, the same picture for the same seed ---------- */
const ART = new Map();
export function genArt({ type = 'lore', seed = 'x', genre = null, w = 240, h: H = 340 } = {}) {
  const key = [type, seed, genre, w, H].join('|'); if (ART.has(key)) return ART.get(key);
  const P = SWATCH[genre] || NEXUS, r = rng(hash(key)), c = document.createElement('canvas'); c.width = w; c.height = H; const g = c.getContext('2d');
  const dark = P[0], ink = P[1], acc = P[3], acc2 = genre ? P[4] : P[4];
  // sky
  const sky = g.createLinearGradient(0, 0, 0, H); sky.addColorStop(0, mix(dark, acc2, .35)); sky.addColorStop(.55, mix(dark, acc, .28)); sky.addColorStop(1, dark); g.fillStyle = sky; g.fillRect(0, 0, w, H);
  // light: a sun or moon and rays
  const sx = w * (.25 + r() * .5), sy = H * (.16 + r() * .18), sr = w * (.09 + r() * .07);
  const glow = g.createRadialGradient(sx, sy, 0, sx, sy, w * .9); glow.addColorStop(0, mix(acc, ink, .5) + 'cc'); glow.addColorStop(.25, acc + '33'); glow.addColorStop(1, '#00000000'); g.fillStyle = glow; g.fillRect(0, 0, w, H);
  g.save(); g.globalAlpha = .12; g.fillStyle = mix(acc, ink, .6); for (let i = 0; i < 7; i++) { const a = -Math.PI / 2 + (r() - .5) * 2.2; g.beginPath(); g.moveTo(sx, sy); g.arc(sx, sy, H * 1.3, a, a + .05 + r() * .07); g.closePath(); g.fill(); } g.restore();
  g.fillStyle = mix(acc, ink, .55); g.beginPath(); g.arc(sx, sy, sr, 0, TAU); g.fill();
  if (genre === 'gothic' || genre === 'space') { g.fillStyle = mix(dark, acc2, .3); g.beginPath(); g.arc(sx + sr * .45, sy - sr * .2, sr * .92, 0, TAU); g.fill(); }
  // stars for night-ish palettes
  if (genre !== 'cozy' && genre !== 'solar') { g.fillStyle = ink; for (let i = 0; i < 60; i++) { g.globalAlpha = .2 + r() * .6; g.fillRect(r() * w, r() * H * .6, r() < .9 ? 1 : 2, 1); } g.globalAlpha = 1; }
  // layered silhouettes: a ridge line made of the motif for this genre
  const motif = genre || 'nexus', layers = 4;
  for (let l = 0; l < layers; l++) { const t = (l + 1) / layers, base = H * (.5 + t * .4), col = mix(mix(dark, acc, .45 - t * .35), dark, t * .7); g.fillStyle = col; g.beginPath(); g.moveTo(0, H);
    let x = 0; g.lineTo(0, base); while (x < w) { const step = 10 + r() * 26; const y = base - (motif === 'space' ? r() * 10 : r() * 40 * (1.2 - t));
      if ((motif === 'gothic' || motif === 'hist') && r() < .18) { const tw = 8 + r() * 10, th = 30 + r() * 60 * (1.2 - t); g.lineTo(x, y); g.lineTo(x, y - th); g.lineTo(x + tw / 2, y - th - tw * (motif === 'gothic' ? 1.6 : .3)); g.lineTo(x + tw, y - th); g.lineTo(x + tw, y); x += tw; continue; }
      if (motif === 'cozy' && r() < .25) { const rr = 8 + r() * 16; g.lineTo(x, y); g.arc(x + rr, y, rr, Math.PI, 0); x += rr * 2; continue; }
      if (motif === 'solar' && r() < .14) { g.lineTo(x, y); g.lineTo(x + 1, y - 46 * (1.2 - t)); g.lineTo(x + 2, y); x += 3; continue; }
      if (motif === 'nexus' && r() < .3) { g.lineTo(x, y); g.lineTo(x, y - 14); g.lineTo(x + step, y - 14); x += step; continue; }
      x += step; g.lineTo(x, y); }
    g.lineTo(w, H); g.closePath(); g.fill(); }
  // genre detail: circuitry, waves or leaves on the near ground
  g.save(); g.strokeStyle = acc; g.globalAlpha = .25; g.lineWidth = 1;
  if (motif === 'nexus' || motif === 'space') for (let i = 0; i < 9; i++) { let x = r() * w, y = H * (.8 + r() * .2); g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 3; k++) { if (r() < .5) x += 14 + r() * 20; else y -= 10 + r() * 12; g.lineTo(x, y); } g.stroke(); g.beginPath(); g.arc(x, y, 2, 0, TAU); g.stroke(); }
  else for (let i = 0; i < 5; i++) { const y = H * (.82 + i * .035); g.beginPath(); for (let x = 0; x <= w; x += 6) g.lineTo(x, y + Math.sin(x / 14 + i) * 2.5); g.stroke(); }
  g.restore();
  // emblem for the entry type
  emblem(g, type, w / 2, H * .58, Math.min(w, H) * .2, ink, acc);
  // grain and vignette
  const id = g.getImageData(0, 0, w, H), d = id.data, rr = rng(hash(key) ^ 99); for (let i = 0; i < d.length; i += 4) { const n = (rr() - .5) * 18; d[i] += n; d[i + 1] += n; d[i + 2] += n; } g.putImageData(id, 0, 0);
  const v = g.createRadialGradient(w / 2, H * .45, Math.min(w, H) * .3, w / 2, H / 2, Math.max(w, H) * .75); v.addColorStop(0, '#00000000'); v.addColorStop(1, '#000000aa'); g.fillStyle = v; g.fillRect(0, 0, w, H);
  const url = c.toDataURL('image/jpeg', .85); ART.set(key, url); if (ART.size > 300) ART.delete(ART.keys().next().value); return url;
}
function emblem(g, type, x, y, s, ink, acc) {
  g.save(); g.translate(x, y); g.shadowColor = acc; g.shadowBlur = s * .35; g.fillStyle = ink + 'dd'; g.strokeStyle = ink + 'dd'; g.lineWidth = s * .07; g.lineJoin = 'round';
  const P = new Path2D();
  if (type === 'char') { P.arc(0, -s * .45, s * .28, 0, TAU); P.moveTo(-s * .62, s * .6); P.quadraticCurveTo(-s * .6, -s * .1, 0, -s * .08); P.quadraticCurveTo(s * .6, -s * .1, s * .62, s * .6); P.closePath(); g.fill(P); }
  else if (type === 'place') { P.moveTo(0, s * .7); P.bezierCurveTo(-s * .2, s * .25, -s * .5, 0, -s * .5, -s * .3); P.arc(0, -s * .3, s * .5, Math.PI, 0); P.bezierCurveTo(s * .5, 0, s * .2, s * .25, 0, s * .7); g.fill(P); g.globalCompositeOperation = 'destination-out'; g.beginPath(); g.arc(0, -s * .3, s * .2, 0, TAU); g.fill(); }
  else if (type === 'item') { P.moveTo(0, -s * .7); P.lineTo(s * .5, -s * .2); P.lineTo(0, s * .7); P.lineTo(-s * .5, -s * .2); P.closePath(); g.fill(P); g.strokeStyle = acc; g.lineWidth = s * .04; g.beginPath(); g.moveTo(-s * .5, -s * .2); g.lineTo(s * .5, -s * .2); g.moveTo(0, -s * .7); g.lineTo(0, s * .7); g.stroke(); }
  else if (type === 'group') { P.moveTo(-s * .55, -s * .6); P.lineTo(s * .55, -s * .6); P.lineTo(s * .55, 0); P.quadraticCurveTo(s * .5, s * .5, 0, s * .75); P.quadraticCurveTo(-s * .5, s * .5, -s * .55, 0); P.closePath(); g.fill(P); g.fillStyle = acc; g.beginPath(); for (let i = 0; i < 5; i++) { const a = -Math.PI / 2 + i * TAU / 5 * 2; g.lineTo(Math.cos(a) * s * .25, Math.sin(a) * s * .25 - s * .05); } g.closePath(); g.fill(); }
  else if (type === 'creature') { g.beginPath(); g.ellipse(0, s * .25, s * .32, s * .28, 0, 0, TAU); g.fill(); [[-.42, -.2], [-.15, -.48], [.15, -.48], [.42, -.2]].forEach(([a, b]) => { g.beginPath(); g.ellipse(a * s, b * s, s * .13, s * .17, a, 0, TAU); g.fill(); }); }
  else if (type === 'event') { g.beginPath(); for (let i = 0; i < 16; i++) { const rr = i % 2 ? s * .3 : s * .72, a = i * TAU / 16; g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); } g.closePath(); g.fill(); }
  else if (type === 'chapter') { g.fillRect(-s * .55, -s * .5, s * .52, s); g.fillRect(s * .03, -s * .5, s * .52, s); }
  else { g.beginPath(); g.arc(0, 0, s * .6, 0, TAU); g.stroke(); g.beginPath(); g.arc(0, 0, s * .4, 0, TAU); g.stroke(); for (let i = 0; i < 8; i++) { const a = i * TAU / 8; g.beginPath(); g.moveTo(Math.cos(a) * s * .4, Math.sin(a) * s * .4); g.lineTo(Math.cos(a) * s * .6, Math.sin(a) * s * .6); g.stroke(); } }
  g.restore();
}

/* ---------- text analysis for the Writing Pulse ---------- */
const STOP = new Set('the a an and or but if of to in on at for with from by as is are was were be been being it its it\'s this that these those he she they them his her their our we you your i me my mine not no so then than there here what which who whom when where why how all any some can could would should will just into out up down over under again also very really had has have do did does done said say says one two like about more most such only own same too s t don didn\'t i\'m you\'re'.split(' '));
const FILLER = ['just', 'really', 'very', 'suddenly', 'actually', 'basically', 'literally', 'quite', 'somehow', 'kind of', 'sort of', 'started to', 'began to', 'seemed to', 'a lot'];
const syl = w => { w = w.toLowerCase().replace(/[^a-z]/g, ''); if (!w) return 0; if (w.length <= 3) return 1; w = w.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, '').replace(/^y/, ''); const m = w.match(/[aeiouy]{1,2}/g); return Math.max(1, m ? m.length : 1); };
export function analyse(text) {
  const raw = String(text || ''), sents = []; const re = /[^.!?\n]+(?:[.!?]+["”’']?|\n|$)/g; let m;
  while ((m = re.exec(raw))) { const s = m[0], wd = (strip(s).match(/[A-Za-z0-9’']+/g) || []); if (wd.length) sents.push({ start: m.index, end: m.index + s.trimEnd().length, words: wd.length, text: strip(s).trim() }); if (m.index === re.lastIndex) re.lastIndex++; }
  const words = (strip(raw).match(/[A-Za-z’']+/g) || []), W = words.length || 1, S = sents.length || 1, sy = words.reduce((n, w) => n + syl(w), 0);
  const grade = Math.max(1, Math.min(16, .39 * (W / S) + 11.8 * (sy / W) - 15.59));
  const g0 = Math.max(1, Math.round(grade)), band = g0 <= 3 ? 'Early reader · ages 6–8' : g0 <= 5 ? 'Grades 4–5 · ages 9–11' : g0 <= 8 ? 'Grades 6–8 · ages 11–14' : g0 <= 10 ? 'Grades 9–10 · ages 14–16' : g0 <= 12 ? 'Grades 11–12 · ages 16–18' : 'College level · 18+';
  const lw = words.slice(0, 1500).map(w => w.toLowerCase()), variety = lw.length ? new Set(lw).size / lw.length : 0;
  const counts = new Map(); words.forEach(w => { const k = w.toLowerCase().replace(/’/g, "'"); if (k.length > 3 && !STOP.has(k)) counts.set(k, (counts.get(k) || 0) + 1); });
  const lim = Math.max(3, Math.round(W * .012)), over = [...counts].filter(([, n]) => n >= lim).sort((a, b) => b[1] - a[1]).slice(0, 6);
  const low = ' ' + strip(raw).toLowerCase().replace(/[^a-z' ]+/g, ' ') + ' ', filler = FILLER.map(f => [f, (low.match(new RegExp(' ' + f + ' ', 'g')) || []).length]).filter(x => x[1]).sort((a, b) => b[1] - a[1]);
  const dlg = (raw.match(/["“][^"”]*["”]/g) || []).reduce((n, q) => n + q.length, 0), dialogue = raw.length ? Math.min(1, dlg / raw.length) : 0;
  const mean = sents.reduce((n, s) => n + s.words, 0) / S; sents.forEach(s => { s.spike = s.words >= Math.max(30, mean * 2) || (s.words <= 3 && mean > 10); });
  const scenes = []; const parts = raw.split(/\n\s*(?:\*\s*\*\s*\*|#{1,3}[^\n]*|-{3,})\s*\n/); let off = 0;
  parts.forEach((p, i) => { const a = analyseLite(p); if (a.words) scenes.push({ n: i + 1, start: raw.indexOf(p, off), ...a }); off += p.length; });
  return { sents, words: words.length, grade, band, variety, over, filler, dialogue, mean, scenes };
}
function analyseLite(p) { const w = (strip(p).match(/[A-Za-z’']+/g) || []).length, s = Math.max(1, (p.match(/[.!?]+/g) || []).length), dlg = (p.match(/["“][^"”]*["”]/g) || []).reduce((n, q) => n + q.length, 0) / Math.max(1, p.length), avg = w / s;
  const pace = avg < 10 || dlg > .45 ? 'Fast' : avg > 20 && dlg < .15 ? 'Slow' : 'Steady'; return { words: w, avg, dlg, pace }; }

/* ---------- Word document ---------- */
export function bookDocx({ title = 'My story', author = '', chapters = [], rich = null } = {}) {
  const run = (t, o = '') => '<w:r>' + (o ? '<w:rPr>' + o + '</w:rPr>' : '') + '<w:t xml:space="preserve">' + esc(t) + '</w:t></w:r>';
  const para = (t, style, extra = '') => '<w:p><w:pPr>' + (style ? '<w:pStyle w:val="' + style + '"/>' : '') + extra + '</w:pPr>' + run(t) + '</w:p>';
  let body = para(title, 'Title') + (author ? para('by ' + author, 'Subtitle') : '');
  const links = []; let bm = 1;
  chapters.forEach((c, i) => { body += para(c.title || c.name || ('Chapter ' + (i + 1)), 'Heading1', '<w:pageBreakBefore/>'); if (rich && c.md != null) { const d = rich(c.md, { bmStart: bm, mention: c.mention }); bm = d.bmNext; d.links.forEach(l => { const id = 'rIdL' + (links.length + 1); d.xml = d.xml.split('r:id="' + l.id + '"').join('r:id="' + id + '"'); links.push({ id, href: l.href }); }); body += d.xml; return; } strip(c.body).split(/\n\s*\n|\n/).map(s => s.trim()).filter(Boolean).forEach(p => { body += /^(\*\s*\*\s*\*|-{3,})$/.test(p) ? para('* * *', 'Break') : para(p, null); }); });
  const doc = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><w:body>' + body + '<w:sectPr><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr></w:body></w:document>';
  const st = (id, name, rpr, ppr = '') => '<w:style w:type="paragraph" w:styleId="' + id + '"><w:name w:val="' + name + '"/><w:basedOn w:val="Normal"/><w:qFormat/><w:pPr>' + ppr + '</w:pPr><w:rPr>' + rpr + '</w:rPr></w:style>';
  const styles = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Georgia" w:hAnsi="Georgia"/><w:sz w:val="24"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="160" w:line="360" w:lineRule="auto"/><w:ind w:firstLine="360"/></w:pPr></w:pPrDefault></w:docDefaults>'
    + '<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>'
    + st('Title', 'Title', '<w:b/><w:sz w:val="56"/>', '<w:jc w:val="center"/><w:ind w:firstLine="0"/><w:spacing w:before="2400" w:after="240"/>') + st('Subtitle', 'Subtitle', '<w:i/><w:sz w:val="28"/>', '<w:jc w:val="center"/><w:ind w:firstLine="0"/>')
    + st('Heading1', 'heading 1', '<w:b/><w:sz w:val="36"/>', '<w:keepNext/><w:outlineLvl w:val="0"/><w:ind w:firstLine="0"/><w:spacing w:before="1200" w:after="480"/>') + st('Break', 'Scene break', '', '<w:jc w:val="center"/><w:ind w:firstLine="0"/>') + st('Heading2', 'heading 2', '<w:b/><w:sz w:val="30"/>', '<w:keepNext/><w:outlineLvl w:val="1"/><w:ind w:firstLine="0"/><w:spacing w:before="360" w:after="120"/>') + st('Heading3', 'heading 3', '<w:b/><w:sz w:val="26"/>', '<w:keepNext/><w:outlineLvl w:val="2"/><w:ind w:firstLine="0"/><w:spacing w:before="240" w:after="80"/>') + st('Heading4', 'heading 4', '<w:b/><w:i/><w:sz w:val="24"/>', '<w:keepNext/><w:outlineLvl w:val="3"/><w:ind w:firstLine="0"/>') + '<w:style w:type="character" w:styleId="Hyperlink"><w:name w:val="Hyperlink"/><w:rPr><w:color w:val="1971C2"/><w:u w:val="single"/></w:rPr></w:style><w:style w:type="table" w:styleId="TableGrid"><w:name w:val="Table Grid"/></w:style></w:styles>';
  const now = new Date().toISOString().replace(/\.\d+Z$/, 'Z');
  return makeZip([
    { name: '[Content_Types].xml', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>' },
    { name: '_rels/.rels', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>' },
    { name: 'word/_rels/document.xml.rels', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' + links.map(l => '<Relationship Id="' + l.id + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink" Target="' + esc(l.href) + '" TargetMode="External"/>').join('') + '</Relationships>' },
    { name: 'word/document.xml', data: doc }, { name: 'word/styles.xml', data: styles },
    { name: 'docProps/core.xml', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>' + esc(title) + '</dc:title><dc:creator>' + esc(author || 'Nexus Studio') + '</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">' + now + '</dcterms:created></cp:coreProperties>' },
  ]);
}

/* ---------- a small demo world, illustrated here in SVG ---------- */
const svgUrl = s => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(s);
const frame = (bg1, bg2, inner) => svgUrl(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 340"><defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${bg1}"/><stop offset="1" stop-color="${bg2}"/></linearGradient><radialGradient id="v" cx=".5" cy=".45" r=".75"><stop offset=".6" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".55"/></radialGradient></defs><rect width="240" height="340" fill="url(#s)"/>${inner}<rect width="240" height="340" fill="url(#v)"/></svg>`);
const DEMO_ART = {
  mira: frame('#1b2a5c', '#0a1024', '<circle cx="170" cy="70" r="26" fill="#ffd98a"/><path d="M0 250 L60 200 L110 235 L170 180 L240 230 L240 340 L0 340Z" fill="#14204a"/><path d="M120 120c-22 0-36 18-36 40 0 18 9 30 18 36l-34 22c-10 7-16 20-16 32v90h136v-90c0-12-6-25-16-32l-34-22c9-6 18-18 18-36 0-22-14-40-36-40z" fill="#0b1230"/><path d="M84 150c4-30 24-44 46-40 22 4 30 30 24 56-10-22-30-30-70-16z" fill="#f04be0"/><path d="M96 232l24 30 24-30" stroke="#38e0ff" stroke-width="4" fill="none"/><circle cx="120" cy="290" r="9" fill="#38e0ff"/>'),
  orrin: frame('#2b1840', '#0e0716', '<circle cx="60" cy="80" r="40" fill="#f6c560" opacity=".25"/><path d="M0 280 Q120 230 240 280 V340 H0Z" fill="#1a0f26"/><path d="M120 110l-40 40 0 50 20 20v100h40V220l20-20v-50z" fill="#3a2350"/><circle cx="120" cy="132" r="24" fill="#3a2350"/><path d="M96 124h48" stroke="#ffb22e" stroke-width="5"/><path d="M60 200 l-20 120 M180 200 l20 120" stroke="#ffb22e" stroke-width="3" stroke-dasharray="4 6"/><path d="M150 210 l40 -40" stroke="#c9b6ff" stroke-width="6" stroke-linecap="round"/><circle cx="194" cy="166" r="9" fill="#c9b6ff"/>'),
  harbor: frame('#173a5a', '#06121e', '<circle cx="180" cy="60" r="20" fill="#e9eff7"/><path d="M0 200h240v140H0z" fill="#0b2338"/><g fill="#0f2f4a"><rect x="20" y="120" width="30" height="80"/><rect x="58" y="90" width="26" height="110"/><path d="M90 200V100l20-30 20 30v100z"/><rect x="140" y="130" width="40" height="70"/><rect x="186" y="110" width="34" height="90"/></g><g fill="#ffd98a"><rect x="64" y="110" width="6" height="8"/><rect x="104" y="120" width="6" height="8"/><rect x="150" y="150" width="6" height="8"/><rect x="196" y="130" width="6" height="8"/></g><path d="M0 230c30-8 60 8 90 0s60-8 90 0 40 6 60 0" stroke="#38e0ff" stroke-width="2" fill="none" opacity=".6"/><path d="M0 260c30-8 60 8 90 0s60-8 90 0 40 6 60 0" stroke="#38e0ff" stroke-width="2" fill="none" opacity=".35"/><path d="M110 70v-30" stroke="#ffd98a" stroke-width="3"/>'),
  lantern: frame('#3a2410', '#120a04', '<circle cx="120" cy="170" r="90" fill="#ffb22e" opacity=".18"/><path d="M100 90h40l-6-18h-28z" fill="#6b4a22"/><path d="M92 100h56v110l-10 14H102l-10-14z" fill="#2a1a0a" stroke="#d6a46a" stroke-width="4"/><path d="M106 120h28v80h-28z" fill="#ffd98a"/><path d="M120 140c10 14 10 24 0 40-10-16-10-26 0-40z" fill="#fff4cf"/><path d="M120 72v-22" stroke="#d6a46a" stroke-width="4"/><circle cx="120" cy="46" r="8" fill="none" stroke="#d6a46a" stroke-width="4"/>'),
  guild: frame('#0f3a2a', '#04140d', '<path d="M60 70h120v110c0 50-40 80-60 90-20-10-60-40-60-90z" fill="#145c3e" stroke="#8fe07a" stroke-width="5"/><path d="M120 110l14 30 32 3-24 21 8 32-30-17-30 17 8-32-24-21 32-3z" fill="#e9f7cf"/><path d="M30 300h180" stroke="#8fe07a" stroke-width="3" stroke-dasharray="2 8"/>'),
  glimmer: frame('#123a40', '#041417', '<path d="M0 270c40-20 80 20 120 0s80-20 120 0v70H0z" fill="#0a2a2e"/><ellipse cx="120" cy="200" rx="56" ry="34" fill="#1b5a62"/><path d="M70 200c-20-30-10-60 10-70 10 30 20 40 30 50zM170 200c20-30 10-60-10-70-10 30-20 40-30 50z" fill="#38e0ff" opacity=".6"/><circle cx="100" cy="192" r="6" fill="#e9fbff"/><circle cx="140" cy="192" r="6" fill="#e9fbff"/><g fill="#9ff6ff"><circle cx="60" cy="90" r="3"/><circle cx="190" cy="70" r="2"/><circle cx="150" cy="110" r="2.5"/><circle cx="80" cy="130" r="2"/></g>'),
  storm: frame('#2a2f45', '#0b0d16', '<path d="M30 90c0-20 30-30 50-20 10-30 60-30 70 0 20-10 50 0 50 20 0 16-14 24-30 24H60c-18 0-30-8-30-24z" fill="#4a5170"/><path d="M128 120l-30 70h26l-16 70 50-90h-28l18-50z" fill="#ffe36e"/><path d="M0 300h240" stroke="#38e0ff" stroke-width="2" opacity=".4"/>'),
};
const DEMO = () => [
  { key: 'mira', type: 'char', name: 'Juno Pell', fields: { role: 'A young cartographer', want: 'To map the lost Lantern Roads', fear: 'Being forgotten', look: 'Ink on her fingers, a cyan scarf', voice: 'Quick, curious, full of questions' }, body: 'Juno grew up in [[Saltglass Harbor]]. She carries the [[Leaning Lantern]] and keeps her maps in a satchel of old sailcloth.' },
  { key: 'orrin', type: 'char', name: 'Bram Holloway', fields: { role: 'Rival and reluctant mentor', want: 'To keep the roads closed', fear: 'What the roads remember', look: 'A grey coat with brass clasps', voice: 'Few words, always careful' }, body: 'Bram once led the [[Lamplighter Order]]. He knows why the roads went dark during [[The Long Storm]].' },
  { key: 'harbor', type: 'place', name: 'Saltglass Harbor', fields: { kind: 'A harbour town of stacked lighthouses', feel: 'Salt wind and warm windows', who: 'Fishers, mapmakers and the Lamplighter Order', secret: 'A road under the water' }, body: 'Every house keeps a light burning for the boats.' },
  { key: 'lantern', type: 'item', name: 'Leaning Lantern', fields: { does: 'Shows paths that are no longer there', owner: 'Juno Pell', cost: 'It only burns on true stories' }, body: 'A brass lantern with a flame that leans towards forgotten places.' },
  { key: 'guild', type: 'group', name: 'Lamplighter Order', fields: { goal: 'Keep the harbour safe', leader: 'Once Bram Holloway', rival: 'The fog' }, body: 'Sailors and keepers who share one oath.' },
  { key: 'glimmer', type: 'creature', name: 'Glimmerfin', fields: { habitat: 'Shallow reefs near the harbour', diet: 'Light from the lanterns', behavior: 'Gathers when someone tells a true story', role: 'Keeps the reef glowing for other fish' }, body: 'Small, shy and bright.' },
  { key: 'storm', type: 'event', name: 'The Long Storm', fields: { when: '1', where: 'Saltglass Harbor', result: 'The Lantern Roads went dark' }, body: 'Forty nights of rain that put out every light but one.' },
  { key: 'road', type: 'event', name: 'Juno finds the first road', fields: { when: '2', where: 'Saltglass Harbor', result: 'The Leaning Lantern wakes' }, body: '' },
  { key: 'guildmeet', type: 'event', name: 'The Guild refuses to help', fields: { when: '3', where: 'Lamplighter Order hall', result: 'Juno goes alone' }, body: '' },
  { key: 'ch1', type: 'chapter', name: 'The Leaning Flame', fields: { goal: 'Juno finds the lantern', pov: 'Juno', status: 'draft' }, body: 'The rain had stopped, but the harbour still smelled of it. Juno pulled her scarf tight and climbed the lighthouse stairs two at a time. "Just one more look," she whispered.\n\nAt the top, the [[Leaning Lantern]] was burning. Its flame leaned to the left, towards the black water, as if something out there was calling it. She had read about lanterns like this in her grandmother\'s notebooks, in the margins, in tiny careful letters that said the roads are not gone, only sleeping, and that a true story could wake them if someone was brave enough to tell it out loud.\n\n***\n\n"You should not have that," said a voice. [[Bram Holloway]] stood in the doorway. Rain dripped from his coat.\n\n"It was here first," Juno said. "So was I."' },
];
export function loadDemo(L, TYPES = {}, kit = null) {
  // the creature uses the project's own Creature blueprint when there is one, or adds one
  let crType = Object.keys(TYPES).find(k => /creature/i.test(TYPES[k].name || ''));
  if (!crType) { L.kit = L.kit || {}; L.kit.types = L.kit.types || {}; crType = 'x_democr'; L.kit.types[crType] = { name: 'Creature', many: 'Creatures', hue: '#16c79a', fields: [['habitat', 'Where does it live?'], ['diet', 'What does it eat or need?'], ['behavior', 'How does it behave?'], ['role', 'What is its part in the ecosystem?']] }; if (kit && kit.applyTypes) kit.applyTypes(L); }
 const made = DEMO(); const ids = {}; made.forEach(d => { ids[d.key] = Math.random().toString(36).slice(2, 9); });
  made.forEach(d => { if (L.entries.some(e => e.demo && e.name === d.name)) return; L.entries.push({ id: ids[d.key], type: d.type === 'creature' ? crType : d.type, name: d.name, fields: { ...d.fields }, body: d.body, demo: true, pic: DEMO_ART[d.key] || null }); }); return made.length; }
export const removeDemo = L => { const n = L.entries.filter(e => e.demo).length; L.entries = L.entries.filter(e => !e.demo); if (L.kit && L.kit.types && L.kit.types.x_democr && !L.entries.some(e => e.type === 'x_democr')) delete L.kit.types.x_democr; return n; };

/* ---------- the module ---------- */
export function initWriting2(ctx, TYPES) {
  const genre = () => (ctx.genre && ctx.genre.get && ctx.genre.get() ? ctx.genre.get().id : null);
  const libSrcCache = new Map();
  const libImages = () => (ctx.library && ctx.library.list ? ctx.library.list().filter(i => i.kind === 'image') : []);
  async function libSrc(id, max = 480) { const k = id + '|' + max; if (libSrcCache.has(k)) return libSrcCache.get(k); const it = ctx.library && ctx.library.find ? ctx.library.find(id) : null; if (!it) return null; let s = null; try { s = await ctx.library.toDataURL(it, max); } catch (e) { s = null; } libSrcCache.set(k, s); return s; }
  // the picture for an entry: the student's own first, drawn demo art next, genre art last (never blank)
  const emb = t => TYPES[t] && !['char', 'place', 'item', 'group', 'event', 'lore', 'chapter'].includes(t) ? (/creat|beast|animal|monster|ecolog/i.test(TYPES[t].name) ? 'creature' : /faction|guild|clan|order/i.test(TYPES[t].name) ? 'group' : 'lore') : t;
  const artFor = (e, w = 240, hh = 340) => genArt({ type: emb(e.type), seed: e.id + e.name, genre: genre(), w, h: hh });
  function picEl(e, cls = 'w2-pic', w = 240, hh = 340) { const im = h('img', { class: cls, alt: '', draggable: 'false', decoding: 'async', src: e.pic || artFor(e, w, hh) });
    if (e.portrait) libSrc(e.portrait).then(s => { if (s) im.src = s; }); return im; }
  const rmAnim = reduced;
  const typeName = t => (TYPES[t] || TYPES.lore).name, hue = t => (TYPES[t] || TYPES.lore).hue;
  const summary = e => { const f = Object.values(e.fields || {}).filter(Boolean)[0]; const b = strip(e.body).split(/(?<=[.!?])\s/)[0]; return (b && b.length > 8 ? b : f || '').slice(0, 220); };
  const linked = (L, e) => { const names = new Set([...String(e.body || '').matchAll(/\[\[([^\]\n]+)\]\]/g)].map(m => m[1].trim().toLowerCase())); const low = e.name.toLowerCase();
    return L.entries.filter(x => x !== e && x.type !== 'chapter' && (names.has(x.name.toLowerCase()) || String(x.body || '').toLowerCase().includes('[[' + low + ']]') || Object.values(x.fields || {}).some(v => String(v).toLowerCase() === low))).slice(0, 8); };

  /* ----- picture chooser ----- */
  function choosePicture(anchor, e, api) { const imgs = libImages().slice(0, 30); document.querySelectorAll('.w2-chooser').forEach(n => n.remove());
    const pop = h('div', { class: 'w2-chooser', role: 'dialog', 'aria-label': 'Choose a picture for ' + e.name },
      h('div', { class: 'w2-ch-head' }, h('strong', null, 'Picture for ' + e.name), h('button', { type: 'button', 'aria-label': 'Close', onclick: () => pop.remove() }, '✕')),
      imgs.length ? h('div', { class: 'w2-ch-grid' }, imgs.map(it => { const b = h('button', { type: 'button', class: 'w2-ch-it', title: it.name || '', 'aria-label': 'Use ' + (it.name || 'picture'), onclick: () => { e.portrait = it.id; delete e.pic; api.save(); pop.remove(); api.draw(); } }); libSrc(it.id, 140).then(s => { if (s) b.append(h('img', { src: s, alt: '' })); }); return b; }))
        : h('p', { class: 'hint' }, 'Your shared library has no pictures yet. Draw in Art, add to the asset tray or a mood board, and they appear here.'),
      h('div', { class: 'btns' }, h('button', { type: 'button', onclick: () => { delete e.portrait; delete e.pic; api.save(); pop.remove(); api.draw(); } }, 'Use genre art'), h('button', { type: 'button', onclick: () => pop.remove() }, 'Cancel')));
    pop.addEventListener('keydown', k => { if (k.key === 'Escape') { k.stopPropagation(); pop.remove(); anchor.focus(); } });
    document.body.append(pop); const r = anchor.getBoundingClientRect(); pop.style.left = Math.max(8, Math.min(innerWidth - 340, r.left)) + 'px'; pop.style.top = Math.max(8, Math.min(innerHeight - 330, r.bottom + 6)) + 'px'; (pop.querySelector('.w2-ch-it') || pop.querySelector('button')).focus(); }

  /* ----- card → detail: grows from the card and shrinks back ----- */
  function openDetail(card, e, api) { const L = api.L(); document.querySelectorAll('.w2-detail-wrap').forEach(n => n.remove());
    const from = card.getBoundingClientRect(), W = Math.min(720, innerWidth - 40), H = Math.min(560, innerHeight - 60), to = { left: (innerWidth - W) / 2, top: (innerHeight - H) / 2, width: W, height: H };
    const close = () => { const back = card.isConnected ? card.getBoundingClientRect() : from; if (rmAnim()) { wrap.remove(); card.focus && card.focus(); return; } panel.classList.add('closing'); place(back); wrap.classList.add('out'); setTimeout(() => { wrap.remove(); if (card.isConnected) card.focus(); }, 280); };
    const links = linked(L, e), f = Object.entries(e.fields || {}).filter(([, v]) => v), fl = (TYPES[e.type] || TYPES.lore).fields || [];
    const panel = h('div', { class: 'w2-detail', role: 'dialog', 'aria-modal': 'true', 'aria-label': e.name, style: '--hue:' + hue(e.type) },
      h('div', { class: 'w2-d-hero' }, picEl(e, 'w2-d-bg', 240, 340), picEl(e, 'w2-d-img', 240, 340), h('span', { class: 'w2-tag' }, typeName(e.type)), h('h3', { class: 'w2-d-title' }, e.name), h('button', { type: 'button', class: 'w2-d-x', 'aria-label': 'Close', onclick: close }, '✕')),
      h('div', { class: 'w2-d-body' }, summary(e) ? h('p', { class: 'w2-d-sum' }, summary(e)) : null,
        f.length ? h('dl', { class: 'w2-d-fields' }, f.slice(0, 6).map(([k, v]) => [h('dt', null, (fl.find(x => x[0] === k) || [k, k])[1]), h('dd', null, String(v))]).flat()) : null,
        links.length ? h('div', { class: 'w2-d-links' }, h('h4', null, 'Linked'), h('div', { class: 'w2-d-chips' }, links.map(x => h('button', { type: 'button', class: 'w2-chip', style: '--hue:' + hue(x.type), onclick: () => { wrap.remove(); api.go(x.id); } }, x.name)))) : null),
      h('div', { class: 'btns w2-d-btns' }, h('button', { type: 'button', onclick: ev => choosePicture(ev.currentTarget, e, api) }, 'Set picture…'), h('button', { type: 'button', onclick: close }, 'Close'), h('button', { type: 'button', class: 'primary', onclick: () => { wrap.remove(); api.go(e.id); } }, 'Open to write')));
    const wrap = h('div', { class: 'w2-detail-wrap', onclick: ev => { if (ev.target === wrap) close(); } }, panel);
    wrap.addEventListener('keydown', k => { if (k.key === 'Escape') { k.stopPropagation(); close(); } });
    const place = r => { panel.style.left = r.left + 'px'; panel.style.top = r.top + 'px'; panel.style.width = r.width + 'px'; panel.style.height = r.height + 'px'; };
    document.body.append(wrap);
    if (rmAnim()) place(to); else { place(from); panel.getBoundingClientRect(); requestAnimationFrame(() => { wrap.classList.add('in'); place(to); }); }
    setTimeout(() => panel.querySelector('.primary').focus(), rmAnim() ? 0 : 300); }

  /* ----- Gallery wall ----- */
  let wallType = 'all';
  function wallView(api) { const L = api.L(), es = L.entries.filter(e => e.type !== 'chapter'), hasDemo = L.entries.some(e => e.demo);
    const types = [...new Set(es.map(e => e.type))];
    const shown = es.filter(e => wallType === 'all' || e.type === wallType);
    const demoBtn = h('button', { type: 'button', onclick: () => { if (hasDemo) { const n = removeDemo(L); ctx.toast(n + ' demo entries removed.'); } else { loadDemo(L, TYPES, ctx.loreKit); ctx.toast('Demo world added: Saltglass Harbor. Remove it any time with one click.'); } api.save(); api.draw(); } }, hasDemo ? 'Remove demo world' : 'Load demo world');
    const grid = h('div', { class: 'w2-wall' + (rmAnim() ? '' : ' anim'), role: 'list' }, shown.map((e, i) => { const card = h('button', { type: 'button', class: 'w2-card', role: 'listitem', style: '--i:' + Math.min(i, 24) + ';--hue:' + hue(e.type), 'aria-label': typeName(e.type) + ': ' + e.name + '. Open details.' },
      h('span', { class: 'w2-card-art' }, picEl(e)), h('span', { class: 'w2-tag' }, typeName(e.type)), h('span', { class: 'w2-name' }, e.name)); card.onclick = () => openDetail(card, e, api); return card; }));
    const scroller = h('div', { class: 'w2-wall-scroll' }, shown.length ? grid : h('div', { class: 'nx-empty w2-empty' }, h('h4', null, 'Your gallery is empty'), h('p', null, 'Every character, place, item, faction and creature becomes a poster card here. Add an entry, or load the demo world to see how it looks.'), demoBtn.cloneNode(true)));
    const empty = scroller.querySelector('.w2-empty button'); if (empty) empty.onclick = demoBtn.onclick;
    if (!rmAnim()) { let raf = 0; scroller.addEventListener('scroll', () => { if (raf) return; raf = requestAnimationFrame(() => { raf = 0; const mid = scroller.getBoundingClientRect().top + scroller.clientHeight / 2; scroller.querySelectorAll('.w2-card-art img').forEach(im => { const r = im.parentNode.getBoundingClientRect(); im.style.transform = 'translateY(' + ((r.top + r.height / 2 - mid) * -.06).toFixed(1) + 'px) scale(1.12)'; }); }); }, { passive: true }); }
    return h('div', { class: 'sy-main wide w2-main' }, h('section', { class: 'sd-card w2-sec' },
      h('div', { class: 'sd-line' }, h('h4', null, 'Gallery'), h('div', { class: 'w2-filter', role: 'radiogroup', 'aria-label': 'Show' }, [['all', 'All']].concat(types.map(t => [t, (TYPES[t] || TYPES.lore).many])).map(([k, n]) => h('button', { type: 'button', role: 'radio', 'aria-checked': String(wallType === k), class: 'w2-f' + (wallType === k ? ' on' : ''), onclick: () => { wallType = k; api.draw(); } }, n))), h('span', { class: 'st-spacer' }), demoBtn),
      h('p', { class: 'hint' }, 'Your own pictures come first: entry portraits and anything in the shared library (Art frames, mood board, uploads). Empty cards get art drawn for your genre. Click a card to open it.'), scroller)); }

  /* ----- Story lanes ----- */
  function lanesView(api) { const L = api.L(), ev = L.entries.filter(e => e.type === 'event');
    const num = e => (e.cal && ctx.calendar ? e.cal.y + ctx.calendar.frac(e.cal) : parseFloat(e.fields && e.fields.when));
    const sorted = ev.slice().sort((a, b) => (isNaN(num(a)) ? 1e12 : num(a)) - (isNaN(num(b)) ? 1e12 : num(b)));
    const lanes = [...new Set(sorted.map(e => (e.fields.where || '').trim() || 'Main story'))].slice(0, 8);
    const eras = ((L.map && L.map.eras) || []).slice().sort((a, b) => (+a.year || 0) - (+b.year || 0));
    const COLW = 184, cols = sorted.length;
    const eraBars = eras.length && cols ? h('div', { class: 'w2-eras', style: 'width:' + cols * COLW + 'px' }, eras.map((x, i) => { const y0 = +x.year || 0, y1 = i + 1 < eras.length ? +eras[i + 1].year : Infinity; const idx = sorted.map((e, j) => [num(e), j]).filter(([n]) => !isNaN(n) && n >= y0 && n < y1).map(([, j]) => j); if (!idx.length) return null; const a = Math.min(...idx), b = Math.max(...idx);
      return h('div', { class: 'w2-era', style: 'left:' + a * COLW + 'px;width:' + ((b - a + 1) * COLW - 8) + 'px;--k:' + i }, h('span', null, x.name || ('Era ' + (i + 1))), h('small', null, ctx.calendar ? ctx.calendar.label(y0) : 'Year ' + y0)); })) : null;
    const track = h('div', { class: 'w2-lanes', style: 'width:' + Math.max(1, cols) * COLW + 'px' });
    lanes.forEach((ln, li) => { const row = h('div', { class: 'w2-lane', 'data-lane': ln }, h('span', { class: 'w2-lane-name' }, ln)); sorted.forEach((e, j) => { if (((e.fields.where || '').trim() || 'Main story') !== ln) return;
      const card = h('div', { class: 'w2-ev', tabindex: 0, role: 'button', 'data-id': e.id, style: 'left:' + j * COLW + 'px;--hue:' + hue(e.type) + ';--k:' + li, 'aria-label': e.name + '. ' + (e.cal && ctx.calendar ? ctx.calendar.format(e.cal) : 'When ' + (e.fields.when || '?')) + '. Enter opens it; drag to reorder.' },
        picEl(e, 'w2-ev-img', 184, 90), h('div', { class: 'w2-ev-t' }, h('small', null, (e.cal && ctx.calendar ? ctx.calendar.format(e.cal) : e.fields.when) || '?'), h('strong', null, e.name), h('span', null, summary(e).slice(0, 70))));
      card.addEventListener('keydown', k => { if (k.key === 'Enter') openDetail(card, e, api); if ((k.key === 'ArrowLeft' || k.key === 'ArrowRight') && k.altKey) { k.preventDefault(); move(e, j + (k.key === 'ArrowLeft' ? -1 : 1)); } });
      dragable(card, e, j); row.append(card); }); track.append(row); });
    function move(e, to) { to = Math.max(0, Math.min(sorted.length - 1, to)); const from = sorted.indexOf(e); if (to === from) return; if (e.cal) { ctx.toast('This event has a calendar date. Change its date in the Calendar to move it.'); return api.draw(); }
      const rest = sorted.filter(x => x !== e); rest.splice(to, 0, e); const prev = rest[to - 1], next = rest[to + 1], pn = prev ? num(prev) : NaN, nn = next ? num(next) : NaN;
      let v = !isNaN(pn) && !isNaN(nn) ? (pn + nn) / 2 : !isNaN(pn) ? pn + 1 : !isNaN(nn) ? nn - 1 : to + 1; v = Math.round(v * 100) / 100; e.fields.when = String(v); api.save(); api.draw(); }
    function dragable(card, e, j) { let d = null;
      card.addEventListener('pointerdown', p => { if (p.button) return; d = { x: p.clientX, y: p.clientY, moved: false, ghost: null, to: j }; card.setPointerCapture(p.pointerId); });
      card.addEventListener('pointermove', p => { if (!d) return; const dx = p.clientX - d.x; if (!d.moved && Math.abs(dx) < 6) return;
        if (!d.moved) { d.moved = true; d.ghost = card.cloneNode(true); d.ghost.classList.add('w2-ghost'); d.ghost.style.left = card.offsetLeft + 'px'; card.parentNode.append(d.ghost); card.classList.add('w2-dragging'); }
        d.ghost.style.transform = 'translateX(' + dx + 'px) rotate(' + Math.max(-4, Math.min(4, dx / 40)) + 'deg)'; d.to = Math.max(0, Math.min(sorted.length - 1, j + Math.round(dx / COLW)));
        track.querySelectorAll('.w2-ev:not(.w2-ghost)').forEach(c => { const k = sorted.findIndex(x => x.id === c.dataset.id); c.style.transform = c === card ? '' : (d.to > j && k > j && k <= d.to) ? 'translateX(-' + COLW + 'px)' : (d.to < j && k < j && k >= d.to) ? 'translateX(' + COLW + 'px)' : ''; }); });
      const end = () => { if (!d) return; const was = d; d = null; if (was.ghost) was.ghost.remove(); card.classList.remove('w2-dragging'); if (!was.moved) return openDetail(card, e, api); move(e, was.to); };
      card.addEventListener('pointerup', end); card.addEventListener('pointercancel', () => { if (d && d.ghost) d.ghost.remove(); d = null; api.draw(); }); }
    return h('div', { class: 'sy-main wide w2-main' }, h('section', { class: 'sd-card w2-sec' },
      h('div', { class: 'sd-line' }, h('h4', null, 'Story lanes'), h('span', { class: 'hint' }, 'One lane for each place (an event’s “Where”). Era bars come from your World map. Drag a card sideways to move it in time, or press Alt + arrow keys.'), h('span', { class: 'st-spacer' }), api.btn ? api.btn('New event', () => { const e = { id: Math.random().toString(36).slice(2, 9), type: 'event', name: 'New event', fields: { when: String((sorted.length ? (num(sorted[sorted.length - 1]) || sorted.length) : 0) + 1), where: '', result: '' }, body: '' }; L.entries.push(e); api.save(); api.draw(); }) : null),
      cols ? h('div', { class: 'w2-lanes-scroll' }, track, eraBars) : h('div', { class: 'nx-empty w2-empty' }, h('p', null, 'Add an event (an entry of type Event) to see it here.')))); }

  /* ----- Writing Pulse ----- */
  let pulseId = null;
  function ring(label, value, text, cls = '') { const R = 34, C = 2 * Math.PI * R, c = h('div', { class: 'w2-ring ' + cls, role: 'img', 'aria-label': label + ': ' + text });
    c.innerHTML = `<svg viewBox="0 0 84 84" aria-hidden="true"><circle cx="42" cy="42" r="${R}" class="w2-ring-bg"/><circle cx="42" cy="42" r="${R}" class="w2-ring-fg" stroke-dasharray="${C}" stroke-dashoffset="${C}" data-to="${(C * (1 - Math.max(0, Math.min(1, value)))).toFixed(1)}" transform="rotate(-90 42 42)"/></svg>`;
    c.append(h('strong', null, text), h('span', null, label)); return c; }
  function jumpTo(api, e, s) { api.go(e.id); setTimeout(() => { const ta = document.querySelector('#story .sy-text'); if (!ta) return; if (ta.rich) { const txt = (A => A)(s.text || ''); if (txt && ta.rich.selectText(txt.split(/\s+/).slice(0, 8).join(' '))) return; } ta.focus(); ta.setSelectionRange(s.start, s.end); const lh = ta.scrollHeight / Math.max(1, ta.value.length); ta.scrollTop = Math.max(0, s.start * lh - ta.clientHeight / 3); }, 60); }
  function pulseView(api) { const L = api.L(), ch = L.entries.filter(e => e.type === 'chapter'); if (!ch.length) return h('div', { class: 'sy-main' }, h('div', { class: 'sd-card nx-empty' }, h('h4', null, 'Writing Pulse'), h('p', null, 'Write a chapter first (an entry of type Chapter). The Pulse reads it and shows how your writing flows.')));
    const e = ch.find(x => x.id === pulseId) || ch[0]; pulseId = e.id; const A = analyse(ctx.rich ? ctx.rich.plain(e.body, { notes: false }).replace(/\[\[([^\]\n]+)\]\]/g, '$1') : e.body);
    const pick = h('select', { 'aria-label': 'Chapter', onchange: ev => { pulseId = ev.target.value; api.draw(); } }, ch.map((c, i) => h('option', { value: c.id, selected: c === e }, (i + 1) + '. ' + c.name)));
    // heartbeat: sentence lengths as a line; spikes are dots you can click
    const N = A.sents.length, Wd = 640, Ht = 120, mx = Math.max(12, ...A.sents.map(s => s.words)), X = i => N < 2 ? Wd / 2 : 12 + i * (Wd - 24) / (N - 1), Y = n => Ht - 14 - n / mx * (Ht - 30);
    const heart = h('div', { class: 'w2-heart' }); const pts = A.sents.map((s, i) => X(i).toFixed(1) + ',' + Y(s.words).toFixed(1)).join(' ');
    heart.innerHTML = `<svg viewBox="0 0 ${Wd} ${Ht}" preserveAspectRatio="none" aria-hidden="true"><line x1="0" x2="${Wd}" y1="${Y(A.mean).toFixed(1)}" y2="${Y(A.mean).toFixed(1)}" class="w2-mean"/><polyline points="${pts}" class="w2-beat" pathLength="1"/></svg>`;
    const dots = h('div', { class: 'w2-dots' }); A.sents.forEach((s, i) => { if (!s.spike && N > 40 && i % Math.ceil(N / 40)) return; const b = h('button', { type: 'button', class: 'w2-dot' + (s.spike ? ' spike' : ''), style: 'left:' + (X(i) / Wd * 100) + '%;top:' + (Y(s.words) / Ht * 100) + '%', title: s.words + ' words: ' + s.text.slice(0, 80), 'aria-label': 'Sentence ' + (i + 1) + ', ' + s.words + ' words' + (s.spike ? ', stands out' : '') + '. Jump to it.', onclick: () => jumpTo(api, e, s) }); dots.append(b); }); heart.append(dots);
    const spikes = A.sents.filter(s => s.spike).slice(0, 5);
    const g = Math.round(A.grade), rings = h('div', { class: 'w2-rings' }, ring('Reading level', A.grade / 14, 'Grade ' + g), ring('Word variety', Math.min(1, A.variety / .7), Math.round(A.variety * 100) + '%'), ring('Dialogue', A.dialogue, Math.round(A.dialogue * 100) + '%', 'alt'), ring('Avg sentence', Math.min(1, A.mean / 30), A.mean.toFixed(1) + ' words', 'alt2'));
    const panel = h('div', { class: 'sy-main wide w2-main' }, h('section', { class: 'sd-card w2-sec w2-pulse' },
      h('div', { class: 'sd-line' }, h('h4', null, 'Writing Pulse'), pick, h('span', { class: 'hint' }, A.words + ' words · ' + N + ' sentences · ' + A.band), h('span', { class: 'st-spacer' }), api.btn ? api.btn('Open to write', () => api.go(e.id)) : null),
      rings,
      h('h5', null, 'Sentence heartbeat'), h('p', { class: 'hint' }, 'Each point is a sentence; higher means longer. A mix of short and long sentences keeps readers moving. Pink points stand out. Click one to jump to it.'), heart,
      h('div', { class: 'w2-cols' },
        h('div', null, h('h5', null, 'Words you use a lot'), A.over.length ? h('ul', { class: 'w2-list' }, A.over.map(([w, n]) => h('li', null, h('b', null, w), ' × ' + n))) : h('p', { class: 'hint' }, 'Nothing repeats too often. Nice variety.'),
          h('h5', null, 'Filler words'), A.filler.length ? h('ul', { class: 'w2-list' }, A.filler.map(([w, n]) => h('li', null, h('b', null, w), ' × ' + n))) : h('p', { class: 'hint' }, 'No filler words found.')),
        h('div', null, h('h5', null, 'Pacing by scene'), h('p', { class: 'hint' }, 'Split scenes with a line of *** to see each one.'), h('ol', { class: 'w2-scenes' }, A.scenes.map(s => h('li', null, h('span', { class: 'w2-pace ' + s.pace.toLowerCase() }, s.pace), ' Scene ' + s.n + ' · ' + s.words + ' words · ' + Math.round(s.dlg * 100) + '% dialogue'))),
          spikes.length ? [h('h5', null, 'Sentences to look at'), h('ul', { class: 'w2-list' }, spikes.map(s => h('li', null, h('button', { type: 'button', class: 'sy-link', onclick: () => jumpTo(api, e, s) }, s.text.slice(0, 70) + (s.text.length > 70 ? '…' : '')), ' (' + s.words + ' words)')))] : null)),
      h('p', { class: 'hint' }, 'The Pulse counts; it does not judge. Every number is worked out on this device, and no AI reads your writing.')));
    requestAnimationFrame(() => requestAnimationFrame(() => panel.querySelectorAll('.w2-ring-fg').forEach(c => c.setAttribute('stroke-dashoffset', c.dataset.to))));
    return panel; }

  /* ----- mood board pins and threads ----- */
  function pinBoard(d, save, redraw) { const M = d.mood; M.pos = M.pos && typeof M.pos === 'object' ? M.pos : {}; if (!Array.isArray(M.notes)) M.notes = []; if (!Array.isArray(M.threads)) M.threads = [];
    const items = M.pics.map(p => ({ id: p.id, kind: 'pic', p })).concat(M.notes.map(n => ({ id: n.id, kind: 'note', n })));
    items.forEach((it, i) => { if (!M.pos[it.id]) M.pos[it.id] = [30 + (i % 5) * 170, 30 + Math.floor(i / 5) * 170]; });
    let linkFrom = null; const board = h('div', { class: 'w2-pins', role: 'region', 'aria-label': 'Pin board. Drag pins to move them. Choose Thread, then two pins, to join them.' }), svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); svg.setAttribute('class', 'w2-threads'); board.append(svg);
    const els = {}, center = id => { const el = els[id]; if (!el) return null; return [el.offsetLeft + el.offsetWidth / 2, el.offsetTop + 14]; };
    const status = h('span', { class: 'hint', role: 'status' }, 'Drag pins around. Choose Thread to join two of them.');
    function lines() { svg.replaceChildren(); board.querySelectorAll('.w2-tlabel').forEach(n => n.remove()); let wmax = 600, hmax = 400;
      Object.values(els).forEach(el => { wmax = Math.max(wmax, el.offsetLeft + el.offsetWidth + 40); hmax = Math.max(hmax, el.offsetTop + el.offsetHeight + 40); }); svg.setAttribute('width', wmax); svg.setAttribute('height', hmax); board.style.minHeight = hmax + 'px';
      M.threads.forEach((t, i) => { const a = center(t.a), b = center(t.b); if (!a || !b) return; const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2 + 30; const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', `M${a[0]},${a[1]} Q${mx},${my} ${b[0]},${b[1]}`); p.setAttribute('class', 'w2-thread k' + (i % 4)); svg.append(p);
        const lb = h('button', { type: 'button', class: 'w2-tlabel k' + (i % 4), style: 'left:' + mx + 'px;top:' + ((a[1] + b[1]) / 2 + 15) + 'px', title: 'Rename or remove this thread', onclick: () => editThread(t, lb) }, t.label || 'linked'); board.append(lb); }); }
    function editThread(t, lb) { const inp = h('input', { class: 'w2-tinput', value: t.label || '', maxlength: 30, 'aria-label': 'Thread label (empty removes it)' }); const done = ok => { if (ok) { const v = inp.value.trim(); if (v) t.label = v; else M.threads = M.threads.filter(x => x !== t); save(); } redraw(); };
      inp.addEventListener('keydown', k => { k.stopPropagation(); if (k.key === 'Enter') done(true); if (k.key === 'Escape') done(false); }); inp.addEventListener('blur', () => done(true), { once: true }); inp.style.left = lb.style.left; inp.style.top = lb.style.top; lb.replaceWith(inp); inp.focus(); inp.select(); }
    items.forEach(it => { const [x, y] = M.pos[it.id]; const el = h('div', { class: 'w2-pin ' + it.kind, tabindex: 0, style: 'left:' + x + 'px;top:' + y + 'px', 'aria-label': (it.kind === 'pic' ? 'Picture ' + it.p.name : 'Note: ' + it.n.text) + '. Arrow keys move it.' }, h('span', { class: 'w2-tack', 'aria-hidden': 'true' }),
        it.kind === 'pic' ? h('img', { src: it.p.src, alt: it.p.name, draggable: 'false' }) : h('p', { contenteditable: 'true', spellcheck: 'true', 'aria-label': 'Note text', onblur: ev => { it.n.text = ev.target.textContent.slice(0, 200); save(); } }, it.n.text));
      els[it.id] = el; let d = null;
      el.addEventListener('pointerdown', p => { if (p.target.isContentEditable && !linkFrom) return; if (linkFrom !== null) { p.preventDefault(); if (linkFrom === true) { linkFrom = it.id; el.classList.add('from'); status.textContent = 'Now choose the second pin.'; } else if (linkFrom !== it.id) { M.threads.push({ id: Math.random().toString(36).slice(2, 8), a: linkFrom, b: it.id, label: 'linked' }); linkFrom = null; save(); redraw(); ctx.toast('Thread added. Click its label to name it.'); } return; }
        d = { x: p.clientX, y: p.clientY, ox: el.offsetLeft, oy: el.offsetTop }; el.setPointerCapture(p.pointerId); el.classList.add('lift'); });
      el.addEventListener('pointermove', p => { if (!d) return; el.style.left = Math.max(0, d.ox + p.clientX - d.x) + 'px'; el.style.top = Math.max(0, d.oy + p.clientY - d.y) + 'px'; lines(); });
      el.addEventListener('pointerup', () => { if (!d) return; d = null; el.classList.remove('lift'); M.pos[it.id] = [el.offsetLeft, el.offsetTop]; save(); });
      el.addEventListener('keydown', k => { if (k.target !== el) return; const m = { ArrowLeft: [-10, 0], ArrowRight: [10, 0], ArrowUp: [0, -10], ArrowDown: [0, 10] }[k.key]; if (!m) return; k.preventDefault(); el.style.left = Math.max(0, el.offsetLeft + m[0]) + 'px'; el.style.top = Math.max(0, el.offsetTop + m[1]) + 'px'; M.pos[it.id] = [el.offsetLeft, el.offsetTop]; lines(); save(); });
      board.append(el); });
    const tools = h('div', { class: 'w2-pin-tools' }, h('button', { type: 'button', onclick: () => { if (M.notes.length >= 30) return ctx.toast('A board holds 30 notes.'); M.notes.push({ id: Math.random().toString(36).slice(2, 8), text: 'A new idea' }); save(); redraw(); } }, 'Add note'),
      h('button', { type: 'button', class: 'w2-thread-btn', 'aria-pressed': 'false', onclick: ev => { linkFrom = linkFrom === null ? true : null; ev.currentTarget.setAttribute('aria-pressed', String(linkFrom !== null)); board.classList.toggle('linking', linkFrom !== null); board.querySelectorAll('.from').forEach(n => n.classList.remove('from')); status.textContent = linkFrom !== null ? 'Choose the first pin.' : 'Drag pins around. Choose Thread to join two of them.'; } }, '🧵 Thread'), status);
    requestAnimationFrame(lines); return h('div', { class: 'w2-pinwrap' }, tools, board); }

  ctx.writing2 = { view: (v, api) => v === 'wall' ? wallView(api) : v === 'lanes' ? lanesView(api) : v === 'pulse' ? pulseView(api) : null, analyse, genArt, picEl, bookDocx, pinBoard, loadDemo, removeDemo, choosePicture, reduced };
}
