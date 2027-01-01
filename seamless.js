// Seamless tiling: make a picture repeat side by side (and, if asked, top to bottom) with no visible join.
// How it works, in the words the Game Designer lesson uses:
//   1. Offset: slide the picture half its width, wrapping round, so the old left and right edges meet in the middle
//      and the new edges are the picture's own middle (which already joins up with itself).
//   2. Blend: paint the original middle back over that new centre join, fading it out towards the sides,
//      so the join melts away.
// makeSeamless(src, { blend, vertical }) returns a new canvas; src is never changed.
// repeatPreview(canvas, n) draws n copies side by side so students can check the joins.

const cv = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, w | 0); c.height = Math.max(1, h | 0); return c; };

function wrapShift(src, dx, dy) {
  const W = src.width, H = src.height, out = cv(W, H), g = out.getContext('2d');
  for (const ox of [dx - W, dx]) for (const oy of (dy ? [dy - H, dy] : [0])) g.drawImage(src, ox, oy);
  return out;
}
// the original, faded out away from the centre line (horizontal: a vertical band; vertical: a horizontal band)
function centreBand(src, blend, horizontal) {
  const W = src.width, H = src.height, out = cv(W, H), g = out.getContext('2d');
  g.drawImage(src, 0, 0);
  const span = horizontal ? W : H, half = Math.max(2, Math.round(span * blend / 2)), mid = span / 2;
  const grad = horizontal ? g.createLinearGradient(mid - half, 0, mid + half, 0) : g.createLinearGradient(0, mid - half, 0, mid + half);
  grad.addColorStop(0, 'rgba(0,0,0,0)'); grad.addColorStop(.35, 'rgba(0,0,0,1)'); grad.addColorStop(.65, 'rgba(0,0,0,1)'); grad.addColorStop(1, 'rgba(0,0,0,0)');
  g.globalCompositeOperation = 'destination-in'; g.fillStyle = grad; g.fillRect(0, 0, W, H);
  return out;
}

export function makeSeamless(src, { blend = .25, vertical = false } = {}) {
  blend = Math.max(.05, Math.min(.6, +blend || .25));
  const W = src.width, H = src.height;
  let cur = cv(W, H); cur.getContext('2d').drawImage(src, 0, 0);
  // across
  { const shifted = wrapShift(cur, Math.round(W / 2), 0), g = shifted.getContext('2d'); g.drawImage(centreBand(cur, blend, true), 0, 0); cur = shifted; }
  // up and down, only when asked
  if (vertical) { const shifted = cv(W, H), g = shifted.getContext('2d'); g.drawImage(cur, 0, Math.round(H / 2) - H); g.drawImage(cur, 0, Math.round(H / 2)); g.drawImage(centreBand(cur, blend, false), 0, 0); cur = shifted; }
  return cur;
}

export function repeatPreview(src, n = 3, vertical = false, maxW = 720) {
  const k = Math.min(1, maxW / (src.width * n)), w = Math.round(src.width * k), h = Math.round(src.height * k), rows = vertical ? 2 : 1;
  const out = cv(w * n, h * rows), g = out.getContext('2d');
  for (let r = 0; r < rows; r++) for (let i = 0; i < n; i++) g.drawImage(src, i * w, r * h, w, h);
  return out;
}

// How visible the join is, 0 (none) to 1: the average colour jump across the wrap edge, compared with the jump inside the picture.
export function seamScore(src) {
  const W = src.width, H = src.height; if (W < 4 || H < 2) return 0;
  const d = src.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, W, H).data, px = (x, y, c) => d[(y * W + x) * 4 + c];
  let edge = 0, inner = 0; const step = Math.max(1, Math.floor(H / 64));
  for (let y = 0; y < H; y += step) for (let c = 0; c < 4; c++) { edge += Math.abs(px(W - 1, y, c) - px(0, y, c)); inner += Math.abs(px(W >> 1, y, c) - px((W >> 1) - 1, y, c)); }
  return Math.max(0, Math.min(1, (edge - inner) / (edge + inner + 1)));
}
