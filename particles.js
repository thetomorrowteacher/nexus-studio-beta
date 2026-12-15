// Nexus Studio — one particle system for the whole app (O14 Motion B). The same maths drives a particle or replicator clip in Video,
// the sparkle/confetti/dust effects in a 3D or Arcade game (runtime.js), and anything else that wants moving dots.
// It is plain numbers: no canvas, no three.js, no clock. Give it a seed and a time and it always lands in the same place, so a
// video looks the same when it is scrubbed, played and exported.
//   const sys = createSystem({ rate: 40, life: 1.5, gravity: 300 }); sys.seek(2.5); sys.parts -> [{ x, y, vx, vy, age, life, size, rot, c, k }]
// Units are whatever the caller draws in. +y is down unless the caller passes a negative gravity (the 3D runtime does).
export const MAX_PARTS = 1500;
export const DEFAULTS = { mode: 'emit', rate: 30, burst: 0, life: 1.6, speed: 220, spread: 360, angle: -90, size: 14, sizeEnd: .3, spin: 0, gravity: 0, wind: 0, vortex: 0, drag: 0, collide: 'none', bounce: .5, x: 500, y: 300, w: 0, h: 0,
  floor: 560, left: 0, right: 1000, top: 0, count: 12, cols: 4, gap: 90, radius: 180, stagger: .08, wave: 0, shape: 'dot', glyph: '★', fade: 1, seed: 7, colors: ['#ffe066', '#40e0ff', '#ff5d8f'] };
export const SHAPES = [['dot', 'Dots'], ['square', 'Squares'], ['tri', 'Triangles'], ['star', 'Stars'], ['heart', 'Hearts'], ['ring', 'Rings'], ['glyph', 'A letter or symbol'], ['image', 'A picture']];
// ready-made looks; the game effects keep their old names
export const PRESETS = {
  sparkle: { name: 'Sparkle', burst: 26, rate: 0, life: .8, speed: 260, spread: 360, gravity: 500, size: 10, shape: 'star', colors: ['#ffe066', '#fff3b0'] },
  confetti: { name: 'Confetti', burst: 0, rate: 60, life: 2.4, speed: 320, spread: 70, angle: -90, gravity: 420, drag: .6, spin: 6, size: 12, sizeEnd: 1, shape: 'square', w: 600, colors: ['#40e0ff', '#ff5d8f', '#ffe066', '#7c5cff', '#2bb673'] },
  dust: { name: 'Dust', burst: 18, rate: 0, life: .7, speed: 90, spread: 180, angle: -90, gravity: 0, drag: 2, size: 12, shape: 'dot', colors: ['#cbbfa8'] },
  boom: { name: 'Boom', burst: 40, rate: 0, life: .9, speed: 420, spread: 360, gravity: 300, drag: 1.2, size: 16, shape: 'dot', colors: ['#ff7a3d', '#ffe066', '#e5484d'] },
  hearts: { name: 'Hearts', burst: 0, rate: 8, life: 2, speed: 120, spread: 40, angle: -90, gravity: -40, size: 26, sizeEnd: 1, shape: 'heart', w: 200, colors: ['#ff5d8f', '#ff8fb1'] },
  snow: { name: 'Snow', rate: 40, life: 5, speed: 40, spread: 30, angle: 90, gravity: 30, wind: 20, size: 7, sizeEnd: 1, y: -10, w: 1000, shape: 'dot', colors: ['#ffffff', '#dfe9ff'] },
  rain: { name: 'Rain', rate: 120, life: 1.2, speed: 700, spread: 4, angle: 82, gravity: 600, size: 5, sizeEnd: 1, y: -10, w: 1100, shape: 'dot', collide: 'floor', bounce: .15, colors: ['#9ad0ff'] },
  fire: { name: 'Fire', rate: 70, life: .9, speed: 160, spread: 30, angle: -90, gravity: -260, drag: 1, size: 26, sizeEnd: 0, w: 80, y: 480, shape: 'dot', colors: ['#ffe066', '#ff7a3d', '#e5484d'] },
  bubbles: { name: 'Bubbles', rate: 10, life: 3.5, speed: 70, spread: 40, angle: -90, gravity: -30, wind: 0, size: 22, sizeEnd: 1.2, y: 580, w: 900, shape: 'ring', colors: ['#bfe9ff', '#ffffff'] },
  swirl: { name: 'Swirl', rate: 50, life: 2.2, speed: 60, spread: 360, vortex: 3, gravity: 0, size: 9, shape: 'dot', colors: ['#7c5cff', '#40e0ff'] },
  grid: { name: 'Replicator grid', mode: 'grid', count: 12, cols: 4, gap: 110, stagger: .08, wave: 14, size: 40, shape: 'square', colors: ['#40e0ff', '#7c5cff'] },
  ring: { name: 'Replicator ring', mode: 'ring', count: 10, radius: 190, stagger: .06, spin: .6, size: 34, shape: 'star', colors: ['#ffe066', '#ff5d8f'] } };
export function rng(seed) { let a = (seed | 0) || 1; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const num = (v, d, lo, hi) => { v = +v; return Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : d; };
// clean a saved or typed setup: every number inside safe limits, so a huge value cannot freeze the page
export function normalize(c = {}) { const d = DEFAULTS, base = PRESETS[c.preset] ? { ...d, ...PRESETS[c.preset] } : d, v = (k, lo, hi) => num(c[k], base[k], lo, hi);
  return { mode: ['emit', 'grid', 'ring'].includes(c.mode) ? c.mode : base.mode, rate: v('rate', 0, 400), burst: Math.round(v('burst', 0, 400)), life: v('life', .1, 12), speed: v('speed', 0, 3000), spread: v('spread', 0, 360), angle: v('angle', -360, 360), size: v('size', 1, 400), sizeEnd: v('sizeEnd', 0, 4), spin: v('spin', -30, 30),
    gravity: v('gravity', -3000, 3000), wind: v('wind', -3000, 3000), vortex: v('vortex', -20, 20), drag: v('drag', 0, 10), collide: ['none', 'floor', 'box'].includes(c.collide) ? c.collide : base.collide, bounce: v('bounce', 0, 1), x: v('x', -5000, 5000), y: v('y', -5000, 5000), w: v('w', 0, 5000), h: v('h', 0, 5000),
    floor: v('floor', -5000, 5000), left: v('left', -5000, 5000), right: v('right', -5000, 5000), top: v('top', -5000, 5000), count: Math.round(v('count', 1, 200)), cols: Math.round(v('cols', 1, 40)), gap: v('gap', 1, 2000), radius: v('radius', 0, 3000), stagger: v('stagger', 0, 2), wave: v('wave', 0, 500),
    shape: SHAPES.some(s => s[0] === c.shape) ? c.shape : base.shape, glyph: String(c.glyph == null ? base.glyph : c.glyph).slice(0, 2) || '★', fade: v('fade', 0, 1), seed: Math.round(v('seed', 1, 99999)),
    colors: (Array.isArray(c.colors) && c.colors.length ? c.colors : base.colors).filter(x => /^#[0-9a-f]{3,8}$/i.test(x)).slice(0, 8), circles: (Array.isArray(c.circles) ? c.circles : []).slice(0, 8).map(o => ({ x: +o.x || 0, y: +o.y || 0, r: Math.max(1, +o.r || 40) })) }; }
export function createSystem(config) {
  const c = normalize(config), sys = { cfg: c, parts: [], t: 0, done: false }; let rnd = rng(c.seed), owed = 0, n = 0;
  const spawn = (ox, oy) => { if (sys.parts.length >= MAX_PARTS) return; const a = (c.angle + (rnd() - .5) * c.spread) * Math.PI / 180, sp = c.speed * (.55 + rnd() * .45);
    sys.parts.push({ x: (ox == null ? c.x : ox) + (rnd() - .5) * c.w, y: (oy == null ? c.y : oy) + (rnd() - .5) * c.h, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, age: 0, life: c.life * (.7 + rnd() * .3), size: c.size * (.6 + rnd() * .4), rot: rnd() * 6.283, vr: c.spin * (rnd() - .5) * 2, c: Math.floor(rnd() * Math.max(1, c.colors.length)), k: n++ }); };
  sys.reset = () => { sys.parts.length = 0; sys.t = 0; sys.done = false; rnd = rng(c.seed); owed = 0; n = 0; if (c.mode === 'emit') for (let i = 0; i < c.burst; i++) spawn(); };
  sys.burst = (count, x, y) => { for (let i = 0; i < Math.min(400, count | 0); i++) spawn(x, y); };
  sys.step = dt => { dt = Math.min(.1, Math.max(0, dt)); sys.t += dt; if (c.mode !== 'emit') return;       /* replicators are a formula of time, see place() */
    owed += c.rate * dt; while (owed >= 1) { owed -= 1; spawn(); }
    const P = sys.parts, dr = Math.max(0, 1 - c.drag * dt);
    for (let i = P.length - 1; i >= 0; i--) { const p = P[i]; p.age += dt; if (p.age >= p.life) { P[i] = P[P.length - 1]; P.pop(); continue; }
      p.vy += c.gravity * dt; p.vx += c.wind * dt;
      if (c.vortex) { const dx = p.x - c.x, dy = p.y - c.y; p.vx += -dy * c.vortex * dt; p.vy += dx * c.vortex * dt; }
      p.vx *= dr; p.vy *= dr; p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt;
      if (c.collide !== 'none') { const fl = c.gravity < 0 ? null : c.floor;
        if (fl != null && p.y > fl && p.vy > 0) { p.y = fl; p.vy = -p.vy * c.bounce; p.vx *= .8; } else if (c.gravity < 0 && p.y < c.floor && p.vy < 0) { p.y = c.floor; p.vy = -p.vy * c.bounce; p.vx *= .8; }   /* a negative gravity means +y is up: the floor is below */
        if (c.collide === 'box') { if (p.x < c.left && p.vx < 0) { p.x = c.left; p.vx = -p.vx * c.bounce; } if (p.x > c.right && p.vx > 0) { p.x = c.right; p.vx = -p.vx * c.bounce; } if (p.y < c.top && p.vy < 0 && c.gravity >= 0) { p.y = c.top; p.vy = -p.vy * c.bounce; } }
        for (const o of c.circles) { const dx = p.x - o.x, dy = p.y - o.y, d = Math.hypot(dx, dy); if (d < o.r && d > 0) { const nx = dx / d, ny = dy / d, vn = p.vx * nx + p.vy * ny; p.x = o.x + nx * o.r; p.y = o.y + ny * o.r; if (vn < 0) { p.vx -= (1 + c.bounce) * vn * nx; p.vy -= (1 + c.bounce) * vn * ny; } } } } }
    sys.done = !P.length && !c.rate && sys.t > 0; };
  // land on an exact time. Going forwards steps on; going back starts again from the seed, so the answer never depends on how it was reached.
  sys.seek = (time, fps = 30) => { time = Math.max(0, +time || 0); if (c.mode !== 'emit') { sys.t = time; place(time); return sys; } const h = 1 / fps; if (time < sys.t - 1e-6) sys.reset(); let guard = 0; while (sys.t + h <= time + 1e-6 && guard++ < 3600) sys.step(h); return sys; };
  function place(time) { const P = sys.parts; P.length = 0; const N = Math.min(c.count, MAX_PARTS), r0 = rng(c.seed);
    for (let i = 0; i < N; i++) { const born = i * c.stagger, age = time - born, a = Math.max(0, Math.min(1, age / .35)), e = 1 - Math.pow(1 - a, 3), ph = r0() * 6.283; let x, y;
      if (c.mode === 'grid') { const cols = Math.min(c.cols, N), rows = Math.ceil(N / cols); x = c.x + ((i % cols) - (cols - 1) / 2) * c.gap; y = c.y + (Math.floor(i / cols) - (rows - 1) / 2) * c.gap; } else { const ang = i / N * 6.283 + time * c.spin; x = c.x + Math.cos(ang) * c.radius; y = c.y + Math.sin(ang) * c.radius; }
      y += Math.sin(time * 3 + i * .7) * c.wave; if (age < 0) continue;
      P.push({ x, y, vx: 0, vy: 0, age: 0, life: 1, size: c.size * (.3 + .7 * e + Math.sin(a * Math.PI) * .15), rot: c.mode === 'grid' ? c.spin * time + ph * 0 : time * c.spin * 2, vr: 0, c: i % Math.max(1, c.colors.length), k: i, a: e }); } }
  sys.reset(); return sys;
}
// how big and how see-through a particle is right now
export const sizeOf = (p, c) => p.life === 1 && p.a != null ? p.size : p.size * (1 + (c.sizeEnd - 1) * (p.age / p.life));
export const alphaOf = (p, c) => p.a != null ? p.a : 1 - c.fade * Math.pow(p.age / p.life, 2);
// draw onto a 2D canvas. k scales the system's units to pixels; img is an optional picture for shape 'image'
export function drawParticles(g, sys, k = 1, img) {
  const c = sys.cfg; g.save(); g.textAlign = 'center'; g.textBaseline = 'middle';
  for (const p of sys.parts) { const s = sizeOf(p, c) * k, a = alphaOf(p, c); if (s <= .2 || a <= .01) continue; g.globalAlpha = Math.max(0, Math.min(1, a)); g.fillStyle = g.strokeStyle = c.colors[p.c] || '#ffffff'; const x = p.x * k, y = p.y * k;
    if (c.shape === 'dot') { g.beginPath(); g.arc(x, y, s / 2, 0, 6.283); g.fill(); continue; }
    g.save(); g.translate(x, y); g.rotate(p.rot);
    if (c.shape === 'square') g.fillRect(-s / 2, -s / 2, s, s * .7);
    else if (c.shape === 'tri') { g.beginPath(); g.moveTo(0, -s / 2); g.lineTo(s / 2, s / 2); g.lineTo(-s / 2, s / 2); g.closePath(); g.fill(); }
    else if (c.shape === 'star') { g.beginPath(); for (let i = 0; i < 10; i++) { const r = i % 2 ? s * .22 : s * .5, an = i * Math.PI / 5 - Math.PI / 2; g.lineTo(Math.cos(an) * r, Math.sin(an) * r); } g.closePath(); g.fill(); }
    else if (c.shape === 'heart') { const r = s / 2; g.beginPath(); g.moveTo(0, r * .9); g.bezierCurveTo(-r * 1.4, -r * .1, -r * .6, -r * 1.1, 0, -r * .35); g.bezierCurveTo(r * .6, -r * 1.1, r * 1.4, -r * .1, 0, r * .9); g.fill(); }
    else if (c.shape === 'ring') { g.lineWidth = Math.max(1, s * .1); g.beginPath(); g.arc(0, 0, s / 2, 0, 6.283); g.stroke(); }
    else if (c.shape === 'image' && img && (img.naturalWidth || img.width)) { const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height, q = s / Math.max(iw, ih); g.drawImage(img, -iw * q / 2, -ih * q / 2, iw * q, ih * q); }
    else { g.font = '700 ' + s + 'px Geist, system-ui, sans-serif'; g.fillText(c.shape === 'glyph' ? c.glyph : '●', 0, 0); }
    g.restore(); }
  g.restore();
}
