// Nexus Studio — a small PDF writer and a small ZIP writer, written here (no library). Both are plain functions with no page access,
// so the screenplay, call sheet, book, cover, card and comic exports all share them.
// PDF: the 14 built-in fonts only (Courier, Helvetica, Times), text, boxes, lines, ovals and JPEG pictures. Positions are in points
// from the TOP-LEFT of the page (72 points = 1 inch); text y is the baseline.
const FONT = { C: 'Courier', CB: 'Courier-Bold', CI: 'Courier-Oblique', H: 'Helvetica', HB: 'Helvetica-Bold', HI: 'Helvetica-Oblique', T: 'Times-Roman', TB: 'Times-Bold', TI: 'Times-Italic' };
const HW = [278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556, 1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556, 333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584];
const TW = [250, 333, 408, 500, 500, 833, 778, 180, 333, 333, 500, 564, 250, 333, 250, 278, 500, 500, 500, 500, 500, 500, 500, 500, 500, 500, 278, 278, 564, 564, 564, 444, 921, 722, 667, 667, 722, 611, 556, 722, 722, 333, 389, 722, 611, 889, 722, 722, 556, 722, 667, 556, 611, 722, 722, 944, 722, 722, 611, 333, 278, 333, 469, 500, 333, 444, 500, 444, 500, 444, 333, 500, 500, 278, 278, 500, 278, 778, 500, 500, 500, 500, 333, 389, 278, 500, 500, 722, 500, 500, 444, 480, 200, 480, 541];
// Characters outside Latin-1 that Windows-1252 still has (curly quotes, dashes, the ellipsis, the bullet, the euro).
const CP = { 0x2018: 145, 0x2019: 146, 0x201c: 147, 0x201d: 148, 0x2022: 149, 0x2013: 150, 0x2014: 151, 0x2026: 133, 0x20ac: 128, 0x2122: 153, 0x0152: 140, 0x0153: 156, 0x0160: 138, 0x0161: 154, 0x0178: 159, 0x017d: 142, 0x017e: 158 };
const code = ch => { const c = ch.codePointAt(0); return c < 32 ? 32 : c < 127 || (c >= 160 && c <= 255) ? c : CP[c] || 63; };
export const pdfSafe = s => [...String(s == null ? '' : s)].map(ch => String.fromCharCode(code(ch))).join('');
const esc = s => [...String(s == null ? '' : s)].map(ch => { const c = code(ch); return c === 40 || c === 41 || c === 92 ? '\\' + String.fromCharCode(c) : c > 126 ? '\\' + c.toString(8).padStart(3, '0') : String.fromCharCode(c); }).join('');
const rgb = c => { const m = /^#?([0-9a-f]{6})$/i.exec(String(c || '')) || /^#?([0-9a-f])([0-9a-f])([0-9a-f])$/i.exec(String(c || '')); if (!m) return '0 0 0'; const hex = m.length === 2 ? m[1] : m[1] + m[1] + m[2] + m[2] + m[3] + m[3]; return [0, 2, 4].map(i => (parseInt(hex.slice(i, i + 2), 16) / 255).toFixed(3)).join(' '); };
const n2 = v => (Math.round(v * 100) / 100).toString();
export function textWidth(str, font = 'H', size = 12) { if (font[0] === 'C') return [...String(str)].length * .6 * size; const t = font[0] === 'T' ? TW : HW, bold = font[1] === 'B' ? 1.06 : 1; let w = 0; for (const ch of String(str)) { const c = code(ch); w += c >= 32 && c <= 126 ? t[c - 32] : 556; } return w * bold * size / 1000; }
export function wrapText(str, font, size, maxW) { const out = []; String(str == null ? '' : str).split('\n').forEach(par => { let line = ''; par.split(/\s+/).filter(Boolean).forEach(word => { let w = word; while (textWidth(w, font, size) > maxW && w.length > 1) { let k = w.length - 1; while (k > 1 && textWidth(w.slice(0, k), font, size) > maxW) k--; if (line) { out.push(line); line = ''; } out.push(w.slice(0, k)); w = w.slice(k); }
  const t = line ? line + ' ' + w : w; if (textWidth(t, font, size) <= maxW) line = t; else { if (line) out.push(line); line = w; } }); out.push(line); }); return out; }

export function makePdf(meta = {}) {
  const pages = [], images = []; let cur = null;
  const api = {
    page(w = 612, h = 792) { cur = { w, h, ops: [], imgs: new Set() }; pages.push(cur); return api; },
    get count() { return pages.length; }, get w() { return cur.w; }, get h() { return cur.h; },
    text(str, x, y, o = {}) { if (!cur) api.page(); const f = FONT[o.font] ? o.font : 'H', size = o.size || 12, s = String(str == null ? '' : str); if (!s) return api; const w = textWidth(s, f, size); if (o.align === 'center') x -= w / 2; else if (o.align === 'right') x -= w;
      const a = (o.rot || 0) * Math.PI / 180, c = Math.cos(a), sn = Math.sin(a), Y = cur.h - y;
      cur.ops.push('BT /' + f + ' ' + n2(size) + ' Tf ' + rgb(o.color) + ' rg ' + (o.rot ? n2(c) + ' ' + n2(-sn) + ' ' + n2(sn) + ' ' + n2(c) + ' ' + n2(x) + ' ' + n2(Y) + ' Tm' : '1 0 0 1 ' + n2(x) + ' ' + n2(Y) + ' Tm') + ' (' + esc(s) + ') Tj ET'); return api; },
    // a paragraph: wraps to maxW and returns the y under the last line
    para(str, x, y, maxW, o = {}) { const size = o.size || 12, lh = (o.lh || 1.25) * size; wrapText(str, FONT[o.font] ? o.font : 'H', size, maxW).forEach(line => { if (o.maxY && y > o.maxY) return; api.text(line, o.align === 'center' ? x + maxW / 2 : o.align === 'right' ? x + maxW : x, y, o); y += lh; }); return y; },
    rect(x, y, w, h, o = {}) { if (!cur) api.page(); const Y = cur.h - y - h, r = Math.min(o.r || 0, w / 2, h / 2), k = r * .5523; let p;
      if (r) p = [n2(x + r) + ' ' + n2(Y) + ' m', n2(x + w - r) + ' ' + n2(Y) + ' l', [x + w - r + k, Y, x + w, Y + r - k, x + w, Y + r].map(n2).join(' ') + ' c', n2(x + w) + ' ' + n2(Y + h - r) + ' l', [x + w, Y + h - r + k, x + w - r + k, Y + h, x + w - r, Y + h].map(n2).join(' ') + ' c', n2(x + r) + ' ' + n2(Y + h) + ' l', [x + r - k, Y + h, x, Y + h - r + k, x, Y + h - r].map(n2).join(' ') + ' c', n2(x) + ' ' + n2(Y + r) + ' l', [x, Y + r - k, x + r - k, Y, x + r, Y].map(n2).join(' ') + ' c', 'h'].join(' ');
      else p = [x, Y, w, h].map(n2).join(' ') + ' re';
      cur.ops.push((o.fill ? rgb(o.fill) + ' rg ' : '') + (o.stroke ? rgb(o.stroke) + ' RG ' + n2(o.lw || 1) + ' w ' : '') + p + (o.fill && o.stroke ? ' B' : o.fill ? ' f' : ' S')); return api; },
    ellipse(cx, cy, rx, ry, o = {}) { if (!cur) api.page(); const Y = cur.h - cy, kx = rx * .5523, ky = ry * .5523, P = a => a.map(n2).join(' ');
      cur.ops.push((o.fill ? rgb(o.fill) + ' rg ' : '') + (o.stroke ? rgb(o.stroke) + ' RG ' + n2(o.lw || 1) + ' w ' : '') + P([cx + rx, Y]) + ' m ' + P([cx + rx, Y + ky, cx + kx, Y + ry, cx, Y + ry]) + ' c ' + P([cx - kx, Y + ry, cx - rx, Y + ky, cx - rx, Y]) + ' c ' + P([cx - rx, Y - ky, cx - kx, Y - ry, cx, Y - ry]) + ' c ' + P([cx + kx, Y - ry, cx + rx, Y - ky, cx + rx, Y]) + ' c h' + (o.fill && o.stroke ? ' B' : o.fill ? ' f' : ' S')); return api; },
    line(x1, y1, x2, y2, o = {}) { if (!cur) api.page(); cur.ops.push(rgb(o.stroke || '#000') + ' RG ' + n2(o.lw || 1) + ' w ' + (o.dash ? '[' + o.dash + '] 0 d ' : '') + n2(x1) + ' ' + n2(cur.h - y1) + ' m ' + n2(x2) + ' ' + n2(cur.h - y2) + ' l S' + (o.dash ? ' [] 0 d' : '')); return api; },
    // a JPEG (bytes as Uint8Array, with its pixel size) drawn into the box x, y, w, h
    image(bytes, pw, ph, x, y, w, h) { if (!cur || !bytes || !bytes.length) return api; let i = images.findIndex(m => m.bytes === bytes); if (i < 0) { images.push({ bytes, pw, ph }); i = images.length - 1; } cur.imgs.add(i);
      cur.ops.push('q ' + n2(w) + ' 0 0 ' + n2(h) + ' ' + n2(x) + ' ' + n2(cur.h - y - h) + ' cm /Im' + i + ' Do Q'); return api; },
    bytes() {
      if (!pages.length) api.page(); const enc = new TextEncoder(), parts = [], offs = []; let len = 0;
      const push = v => { const b = typeof v === 'string' ? Uint8Array.from(v, ch => ch.charCodeAt(0) & 255) : v; parts.push(b); len += b.length; };
      const fontKeys = Object.keys(FONT), nF = fontKeys.length, firstImg = 3 + nF, firstPage = firstImg + images.length, total = firstPage + pages.length * 2 + 1;
      const obj = (n, body) => { offs[n] = len; push(n + ' 0 obj\n'); if (typeof body === 'string') push(body); else body.forEach(push); push('\nendobj\n'); };
      push('%PDF-1.4\n%\xe2\xe3\xcf\xd3\n');
      obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
      obj(2, '<< /Type /Pages /Count ' + pages.length + ' /Kids [' + pages.map((p, i) => (firstPage + i * 2) + ' 0 R').join(' ') + '] >>');
      fontKeys.forEach((k, i) => obj(3 + i, '<< /Type /Font /Subtype /Type1 /BaseFont /' + FONT[k] + ' /Encoding /WinAnsiEncoding >>'));
      images.forEach((m, i) => obj(firstImg + i, ['<< /Type /XObject /Subtype /Image /Width ' + m.pw + ' /Height ' + m.ph + ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + m.bytes.length + ' >>\nstream\n', m.bytes, '\nendstream']));
      const fontRes = '/Font << ' + fontKeys.map((k, i) => '/' + k + ' ' + (3 + i) + ' 0 R').join(' ') + ' >>';
      pages.forEach((p, i) => { const n = firstPage + i * 2, stream = p.ops.join('\n'), xo = p.imgs.size ? ' /XObject << ' + [...p.imgs].map(k => '/Im' + k + ' ' + (firstImg + k) + ' 0 R').join(' ') + ' >>' : '';
        obj(n, '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + n2(p.w) + ' ' + n2(p.h) + '] /Resources << ' + fontRes + xo + ' >> /Contents ' + (n + 1) + ' 0 R >>');
        obj(n + 1, '<< /Length ' + stream.length + ' >>\nstream\n' + stream + '\nendstream'); });
      const info = total; obj(info, '<< /Title (' + esc(meta.title || '') + ') /Author (' + esc(meta.author || '') + ') /Creator (Nexus Studio) >>');
      const xref = len; push('xref\n0 ' + (total + 1) + '\n0000000000 65535 f \n'); for (let n = 1; n <= total; n++) push(String(offs[n]).padStart(10, '0') + ' 00000 n \n');
      push('trailer\n<< /Size ' + (total + 1) + ' /Root 1 0 R /Info ' + info + ' 0 R >>\nstartxref\n' + xref + '\n%%EOF\n');
      const out = new Uint8Array(len); let o = 0; parts.forEach(b => { out.set(b, o); o += b.length; }); void enc; return out; },
    blob() { return new Blob([api.bytes()], { type: 'application/pdf' }); },
  };
  return api;
}
// A data: URL (as a canvas makes) into bytes. Only JPEG goes into a PDF here.
export function dataUrlBytes(url) { const m = /^data:([^;,]+)[^,]*;base64,(.*)$/s.exec(String(url || '')); if (!m) return null; const bin = atob(m[2]), out = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i); return { type: m[1], bytes: out }; }

/* ---------- ZIP, stored (not squeezed): enough for an EPUB, which must keep its first file unsqueezed anyway ---------- */
let CRC = null;
const crc32 = b => { if (!CRC) { CRC = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; CRC[n] = c >>> 0; } } let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
export function makeZip(files) {       // [{ name, data: string | Uint8Array }] → Uint8Array
  const enc = new TextEncoder(), parts = [], central = []; let off = 0;
  const u16 = v => [v & 255, (v >>> 8) & 255], u32 = v => [v & 255, (v >>> 8) & 255, (v >>> 16) & 255, (v >>> 24) & 255];
  files.forEach(f => { const name = enc.encode(f.name), data = typeof f.data === 'string' ? enc.encode(f.data) : f.data, crc = crc32(data);
    const head = Uint8Array.from([0x50, 0x4b, 3, 4, ...u16(20), ...u16(0x800), ...u16(0), ...u16(0), ...u16(0x21), ...u32(crc), ...u32(data.length), ...u32(data.length), ...u16(name.length), ...u16(0)]);
    central.push(Uint8Array.from([0x50, 0x4b, 1, 2, ...u16(20), ...u16(20), ...u16(0x800), ...u16(0), ...u16(0), ...u16(0x21), ...u32(crc), ...u32(data.length), ...u32(data.length), ...u16(name.length), ...u16(0), ...u16(0), ...u16(0), ...u16(0), ...u32(0), ...u32(off)]), name);
    parts.push(head, name, data); off += head.length + name.length + data.length; });
  const cl = central.reduce((n, b) => n + b.length, 0), end = Uint8Array.from([0x50, 0x4b, 5, 6, ...u16(0), ...u16(0), ...u16(files.length), ...u16(files.length), ...u32(cl), ...u32(off), ...u16(0)]);
  const all = [...parts, ...central, end], out = new Uint8Array(all.reduce((n, b) => n + b.length, 0)); let o = 0; all.forEach(b => { out.set(b, o); o += b.length; }); return out;
}
