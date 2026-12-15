// Nexus Studio — Motion for the Video Studio (O14 Motion A, B and O13 Video O).
//   A. Behaviours you drop on a clip: throw, overshoot, wiggle, react to the sound, follow a path, fade, spin. Each one IS a small
//      maths expression, shown in an expression view and editable there. Expressions are written like JavaScript maths
//      (value + sin(time * 3) * 0.1) but are read by the small parser below, never run as code: a project can come from a
//      classmate or a live room, so nothing in it may execute.
//   B. Particle and replicator clips, drawn with the app's one particle system (particles.js).
//   O. Device frames: any clip can sit inside a phone, tablet, laptop or browser window that rises, floats or tilts in.
// Saved, all optional, on a Video clip: beh [{ id, type, on, p }], expr { x, y, scale, rot, op }, mock { dev, anim, bg },
// focus [x, y], and gen { type, ... } for a generated clip (saved as a text clip with no words, so an older copy still opens it).
import { h } from './ui.js';
import { touchTargets } from './commands.js';
import { createSystem, drawParticles, PRESETS, SHAPES } from './particles.js';

/* ---------- the expression reader ---------- */
const hash = s => { let x = 2166136261; s = String(s); for (let i = 0; i < s.length; i++) { x ^= s.charCodeAt(i); x = Math.imul(x, 16777619); } return (x >>> 0) % 9973; };
const vn = (i, s) => { const x = Math.sin(i * 127.1 + s * 311.7) * 43758.5453; return (x - Math.floor(x)) * 2 - 1; };
export const noise = (x, seed = 0) => { const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f); return vn(i, seed) * (1 - u) + vn(i + 1, seed) * u; };   /* smooth, -1 to 1, the same every time */
const cl = (v, a, b) => Math.max(a, Math.min(b, v));
const PATHS = [u => [Math.cos(u * 6.283) - 1, Math.sin(u * 6.283)], u => [Math.sin(u * 6.283), Math.sin(u * 12.566) * .5], u => [u * 2 - 1, -Math.sin(u * Math.PI)], u => [u * 2 - 1, (Math.abs(((u * 4) % 2) - 1) - .5)], u => [u * 2 - 1, 0]];
export const PATH_NAMES = ['Circle', 'Figure of eight', 'Arc', 'Zigzag', 'Straight across'];
// a ball thrown up from y0 that falls and bounces on a floor (screen units: +y is down)
function ball(time, y0, vy, g, floor, rest) { if (g <= 0) return y0 + vy * time; let y = y0, v = vy, left = Math.max(0, time); for (let i = 0; i < 24; i++) { if (y >= floor && Math.abs(v) < .02) return floor; const disc = v * v + 2 * g * (floor - y), hit = disc <= 0 ? 0 : (-v + Math.sqrt(disc)) / g; if (left <= hit) return y + v * left + .5 * g * left * left; left -= hit; v = -(v + g * hit) * cl(rest, 0, .95); y = floor; } return floor; }
const FN = { sin: (e, x) => Math.sin(x), cos: (e, x) => Math.cos(x), tan: (e, x) => Math.tan(x), abs: (e, x) => Math.abs(x), min: (e, ...a) => Math.min(...a), max: (e, ...a) => Math.max(...a), floor: (e, x) => Math.floor(x), ceil: (e, x) => Math.ceil(x), round: (e, x) => Math.round(x), sqrt: (e, x) => Math.sqrt(Math.max(0, x)), pow: (e, a, b) => Math.pow(a, b), exp: (e, x) => Math.exp(x), log: (e, x) => Math.log(Math.max(1e-9, x)), sign: (e, x) => Math.sign(x),
  clamp: (e, v, a, b) => cl(v, Math.min(a, b), Math.max(a, b)), lerp: (e, a, b, k) => a + (b - a) * k, mod: (e, a, b) => b ? ((a % b) + b) % b : 0, step: (e, a, x) => x >= a ? 1 : 0, smooth: (e, a, b, x) => { if (a === b) return x >= a ? 1 : 0; const k = cl((x - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); }, ease: (e, x) => { x = cl(x, 0, 1); return x < .5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2; },
  noise: (e, x, s = 0) => noise(x, s + e.seed), wiggle: (e, freq, amp, s = 0) => noise(e.time * freq, s * 17 + e.seed) * amp, rand: (e, s = 0) => (vn(s, e.seed) + 1) / 2, pulse: (e, rate) => .5 - .5 * Math.cos(e.time * rate * 6.283),
  spring: (e, x, f = 2, d = 5) => x <= 0 ? 0 : 1 - Math.exp(-d * x) * Math.cos(6.283 * f * x), ball: (e, time, y0, vy, g, floor, rest = .6) => ball(time, y0, vy, g, floor, rest),
  pathx: (e, shape, u) => (PATHS[cl(Math.round(shape), 0, PATHS.length - 1)])(((u % 1) + 1) % 1 || (u > 0 && u % 1 === 0 ? 1 : 0))[0], pathy: (e, shape, u) => (PATHS[cl(Math.round(shape), 0, PATHS.length - 1)])(((u % 1) + 1) % 1 || (u > 0 && u % 1 === 0 ? 1 : 0))[1] };
export const EXPR_VARS = ['value', 'time', 't', 'dur', 'level', 'beat', 'w', 'h', 'pi'], EXPR_FNS = Object.keys(FN);
const cache = new Map();
// compile('value + sin(time * 3) * 0.1') -> { fn(env) -> number, err: '' , uses: Set }. Only numbers, + - * / % ^, comparisons, ? :, the names above and the functions above.
export function compile(src) {
  src = String(src == null ? '' : src).slice(0, 400); if (cache.has(src)) return cache.get(src);
  const out = { fn: null, err: '', uses: new Set() }, toks = []; let m; const re = /\s*(?:(\d+\.?\d*(?:e[-+]?\d+)?|\.\d+)|([A-Za-z_]\w*)|(<=|>=|==|!=|&&|\|\||[-+*/%^()<>?:,!]))/gy; let last = 0;
  while ((m = re.exec(src))) { if (m[0] === '') break; toks.push(m[1] != null ? { n: +m[1] } : m[2] ? { id: m[2] } : { op: m[3] }); last = re.lastIndex; }
  try { if (src.slice(last).trim()) throw new Error('I cannot read “' + src.slice(last).trim().slice(0, 12) + '”.'); if (!toks.length) throw new Error('Write a sum, such as value + 0.1.');
    let i = 0; const peek = () => toks[i] || {}, eat = op => { if (peek().op === op) { i++; return true; } return false; }, need = op => { if (!eat(op)) throw new Error('A “' + op + '” is missing.'); };
    const bin = (next, ops) => () => { let a = next(); for (;;) { const o = peek().op; if (!o || !ops[o]) return a; i++; const b = next(), f = ops[o], l = a; a = e => f(l(e), b(e)); } };
    const prim = () => { const tk = toks[i++]; if (!tk) throw new Error('The sum stops too soon.');
      if (tk.n != null) return () => tk.n; if (tk.op === '(') { const v = tern(); need(')'); return v; } if (tk.op === '-') { const v = unary(); return e => -v(e); } if (tk.op === '+') return unary(); if (tk.op === '!') { const v = unary(); return e => v(e) ? 0 : 1; }
      if (tk.id) { if (peek().op === '(') { i++; const f = FN[tk.id]; if (!f || !Object.prototype.hasOwnProperty.call(FN, tk.id)) throw new Error('There is no function called ' + tk.id + '.'); const args = []; if (!eat(')')) { do args.push(tern()); while (eat(',')); need(')'); } if (args.length > 8) throw new Error('Too many numbers in ' + tk.id + '().'); return e => f(e, ...args.map(a => a(e))); }
        if (tk.id === 'pi') return () => Math.PI; if (!EXPR_VARS.includes(tk.id)) throw new Error('I do not know the name ' + tk.id + '.'); out.uses.add(tk.id); const k = tk.id; return e => e[k]; }
      throw new Error('“' + tk.op + '” is in the wrong place.'); };
    const unary = () => prim(), powr = () => { const a = unary(); if (eat('^')) { const b = powr(); return e => Math.pow(a(e), b(e)); } return a; };
    const mul = bin(powr, { '*': (a, b) => a * b, '/': (a, b) => b === 0 ? 0 : a / b, '%': (a, b) => b === 0 ? 0 : a % b }), add = bin(mul, { '+': (a, b) => a + b, '-': (a, b) => a - b }), cmp = bin(add, { '<': (a, b) => +(a < b), '>': (a, b) => +(a > b), '<=': (a, b) => +(a <= b), '>=': (a, b) => +(a >= b), '==': (a, b) => +(a === b), '!=': (a, b) => +(a !== b) }), and = bin(cmp, { '&&': (a, b) => +(!!a && !!b) }), or = bin(and, { '||': (a, b) => +(!!a || !!b) });
    function tern() { const c = or(); if (eat('?')) { const a = tern(); need(':'); const b = tern(); return e => c(e) ? a(e) : b(e); } return c; }
    const f = tern(); if (i < toks.length) throw new Error('There is something extra after the sum.'); out.fn = f;
  } catch (e) { out.err = e.message || 'I cannot read that.'; }
  if (cache.size > 400) cache.clear(); cache.set(src, out); return out;
}
const R3 = v => +(+v).toFixed(3);
/* ---------- behaviours: each is a recipe that writes expressions ---------- */
export const BEHAVIOURS = {
  throw: { name: 'Throw', about: 'Flies off with a push, falls, and can bounce on the bottom edge.', params: [['vx', 'Push across', -2, 2, .05, .5], ['vy', 'Push up', 0, 3, .05, 1.2], ['g', 'Gravity', 0, 6, .1, 2.5], ['rest', 'Bounce', 0, .95, .05, .6], ['floor', 'Floor', -.5, 1, .01, .35]],
    expr: p => ({ x: `value + ${R3(p.vx)} * time`, y: `ball(time, value, ${R3(-p.vy)}, ${R3(p.g)}, ${R3(p.floor)}, ${R3(p.rest)})` }) },
  overshoot: { name: 'Overshoot', about: 'Pops in past its size and settles, like a spring.', params: [['f', 'Springiness', .5, 6, .1, 2], ['d', 'Settles', 1, 12, .5, 5]], expr: p => ({ scale: `value * spring(time, ${R3(p.f)}, ${R3(p.d)})` }) },
  wiggle: { name: 'Wiggle', about: 'Shakes about on its own, smoothly and never the same twice.', params: [['freq', 'Speed', .2, 12, .1, 2], ['amt', 'How far', 0, .3, .005, .03], ['turn', 'Turn', 0, 45, 1, 4]], expr: p => ({ x: `value + wiggle(${R3(p.freq)}, ${R3(p.amt)}, 1)`, y: `value + wiggle(${R3(p.freq)}, ${R3(p.amt)}, 2)`, rot: `value + wiggle(${R3(p.freq)}, ${R3(p.turn)}, 3)` }) },
  audio: { name: 'React to sound', about: 'Moves with the loudness of the music and voices on the timeline.', params: [['amt', 'How much', 0, 2, .05, .5], ['what', 'Changes', ['Size', 'Jump', 'Turn', 'Brightness'], 0]],
    expr: p => [{ scale: `value * (1 + ${R3(p.amt)} * level)` }, { y: `value - ${R3(p.amt * .2)} * level` }, { rot: `value + ${R3(p.amt * 30)} * level` }, { op: `value * clamp(0.3 + level * ${R3(p.amt * 2)}, 0, 1)` }][cl(Math.round(p.what), 0, 3)] },
  path: { name: 'Follow a path', about: 'Travels along a shape while the clip plays.', params: [['shape', 'Shape', PATH_NAMES, 0], ['size', 'Size', .02, 1, .01, .2], ['laps', 'Times round', .25, 8, .25, 1]], expr: p => ({ x: `value + ${R3(p.size)} * pathx(${Math.round(p.shape)}, t * ${R3(p.laps)})`, y: `value + ${R3(p.size)} * pathy(${Math.round(p.shape)}, t * ${R3(p.laps)})` }) },
  fade: { name: 'Fade', about: 'Fades in at the start and out at the end.', params: [['in', 'In', 0, 3, .05, .5], ['out', 'Out', 0, 3, .05, .5]], expr: p => ({ op: `value * smooth(0, ${R3(p.in)}, time) * smooth(dur, dur - ${R3(p.out)}, time)` }) },
  spin: { name: 'Spin', about: 'Turns steadily.', params: [['speed', 'Degrees a second', -720, 720, 5, 90]], expr: p => ({ rot: `value + ${R3(p.speed)} * time` }) } };
export const KEYS = [['x', 'Across'], ['y', 'Up / down'], ['scale', 'Size'], ['rot', 'Turn'], ['op', 'Opacity']];
const pOf = (b) => { const d = BEHAVIOURS[b.type], o = {}; d.params.forEach(([k, , a, bb, , def]) => { const v = b.p && b.p[k]; o[k] = Array.isArray(a) ? cl(Math.round(Number.isFinite(+v) ? +v : bb), 0, a.length - 1) : cl(Number.isFinite(+v) ? +v : def, a, bb); }); return o; };
// the expressions a clip's behaviours write for one property, in order
export function behExprs(c, key) { const out = []; (Array.isArray(c.beh) ? c.beh : []).forEach(b => { if (!b || b.on === false || !BEHAVIOURS[b.type]) return; const e = BEHAVIOURS[b.type].expr(pOf(b))[key]; if (e) out.push(e); }); return out; }
// one expression that does the same as the whole stack (each "value" is the one before it)
export const combined = (c, key) => { let s = ''; behExprs(c, key).forEach(e => { s = s ? e.replace(/\bvalue\b/g, '(' + s + ')') : e; }); const own = c.expr && c.expr[key]; if (own) s = s ? String(own).replace(/\bvalue\b/g, '(' + s + ')') : String(own); return s; };
export function evalFor(c, key, value, env) { let v = value; const run = src => { const k = compile(src); if (!k.fn) return; const r = k.fn({ ...env, value: v }); if (Number.isFinite(r)) v = r; }; behExprs(c, key).forEach(run); if (c.expr && c.expr[key]) run(c.expr[key]); return v; }

/* ---------- device frames ---------- */
export const DEVICES = [['phone', 'Phone'], ['tablet', 'Tablet'], ['laptop', 'Laptop'], ['browser', 'Browser window']], MOCK_ANIMS = [['rise', 'Rise in'], ['float', 'Float'], ['tilt', 'Tilt in'], ['none', 'Still']];
const rr = (g, x, y, w, hh, r) => { r = Math.min(r, w / 2, hh / 2); g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + hh, r); g.arcTo(x + w, y + hh, x, y + hh, r); g.arcTo(x, y + hh, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); };
export function drawDevice(g, src, mock, W, H, tc) {
  const dev = DEVICES.some(d => d[0] === mock.dev) ? mock.dev : 'phone', anim = mock.anim || 'rise', U = Math.min(W, H), ar = dev === 'phone' ? 9 / 19 : dev === 'tablet' ? 3 / 4 : 16 / 10;
  let sh = H * (dev === 'phone' ? .78 : dev === 'tablet' ? .74 : .6), sw = sh * ar; if (sw > W * .82) { sw = W * .82; sh = sw / ar; }
  const p = cl(tc / .7, 0, 1), e = anim === 'none' ? 1 : 1 - Math.pow(1 - p, 3), bob = anim === 'float' ? Math.sin(tc * 2.2) * H * .012 : 0;
  g.save(); if (mock.bg && /^#[0-9a-f]{6}$/i.test(mock.bg)) { g.fillStyle = mock.bg; g.fillRect(0, 0, W, H); }
  g.translate(W / 2, H / 2 + (1 - e) * H * .7 + bob); if (anim === 'tilt') g.rotate((1 - e) * -.22); g.globalAlpha = Math.min(1, e * 1.4);
  const bz = U * (dev === 'phone' ? .018 : .022), x = -sw / 2, y = -sh / 2 - (dev === 'laptop' ? H * .03 : 0), rad = dev === 'phone' ? sw * .11 : dev === 'browser' ? U * .016 : U * .025, bar = dev === 'browser' ? U * .05 : 0;
  g.shadowColor = 'rgba(0,0,0,.45)'; g.shadowBlur = U * .05; g.shadowOffsetY = U * .02; g.fillStyle = dev === 'browser' ? '#e9ebf0' : '#111318'; rr(g, x - bz, y - bz - bar, sw + bz * 2, sh + bz * 2 + bar, rad + bz); g.fill(); g.shadowColor = 'transparent';
  if (dev === 'browser') { ['#ff5f57', '#febc2e', '#28c840'].forEach((c, i) => { g.fillStyle = c; g.beginPath(); g.arc(x + bar * .35 + i * bar * .38, y - bz - bar / 2, bar * .12, 0, 6.283); g.fill(); }); g.fillStyle = '#ffffff'; rr(g, x + bar * 1.6, y - bz - bar * .78, sw - bar * 2.2, bar * .56, bar * .28); g.fill(); }
  g.save(); rr(g, x, y, sw, sh, dev === 'browser' ? 2 : rad); g.clip(); g.fillStyle = '#000'; g.fillRect(x, y, sw, sh); const k = Math.max(sw / W, sh / H); g.drawImage(src, -W * k / 2, y + sh / 2 - H * k / 2, W * k, H * k); g.restore();
  if (dev === 'phone') { g.fillStyle = '#111318'; rr(g, -sw * .16, y + sh * .012, sw * .32, sh * .028, sh * .014); g.fill(); }
  if (dev === 'laptop') { g.fillStyle = '#c9ccd4'; rr(g, x - sw * .09, y + sh + bz, sw * 1.18, U * .028, U * .012); g.fill(); g.fillStyle = '#9da1ab'; rr(g, -sw * .08, y + sh + bz, sw * .16, U * .008, U * .004); g.fill(); }
  g.restore();
}

export function initMotion(ctx) {
  const V = () => ctx.video, clips = () => (ctx.project.video && Array.isArray(ctx.project.video.clips) ? ctx.project.video.clips : []), uid = () => Math.random().toString(36).slice(2, 9);
  const gens = {}, sections = [], posts = [], tabs = [], scratch = document.createElement('canvas');
  if (!document.getElementById('nx-motion-style')) document.head.append(h('style', { id: 'nx-motion-style' }, ':where(.mo-box){display:grid;gap:8px;padding:10px;border:1px solid rgba(128,140,170,.28);border-radius:10px;margin:8px 0}:where(.mo-head){display:flex;gap:8px;align-items:center;justify-content:space-between;flex-wrap:wrap}:where(.mo-row){display:grid;grid-template-columns:minmax(84px,34%) minmax(0,1fr) 52px;gap:8px;align-items:center;font-size:12px}:where(.mo-row input[type=range]){width:100%;min-width:0}:where(.mo-row em){font-style:normal;text-align:right;opacity:.8;font-variant-numeric:tabular-nums}:where(.mo-row select,.mo-row input[type=text]){grid-column:2 / 4;min-width:0;min-height:36px}:where(.mo-grid){display:grid;grid-template-columns:repeat(auto-fill,minmax(104px,1fr));gap:6px}:where(.mo-grid button){min-height:44px}:where(.mo-expr){display:grid;gap:4px;font-size:12px}:where(.mo-expr textarea){font:12px/1.4 ui-monospace,Menlo,Consolas,monospace;min-height:44px;width:100%;box-sizing:border-box;resize:vertical}:where(.mo-expr code){font:11px/1.4 ui-monospace,Menlo,Consolas,monospace;opacity:.8;overflow-wrap:anywhere}:where(.mo-err){color:#e5484d;font-size:12px}:where(.mo-sec){margin:10px 0 4px;font-size:12px;letter-spacing:.06em;text-transform:uppercase;opacity:.75}'));
  /* loudness for "level": a short running average, read from the waveforms Video already has (never a microphone) */
  const level = t => { const v = V(); if (!v || !v.levelAt) return 0; return cl((v.levelAt(t) * .5 + v.levelAt(t - .04) * .3 + v.levelAt(t - .08) * .2) * 1.4, 0, 1); };
  const envOf = (c, tc, t) => { const e = { time: tc, t: c.dur > 0 ? cl(tc / c.dur, 0, 1) : 0, dur: c.dur, seed: hash(c.id), w: 1, h: 1, beat: ((t * ((ctx.vars && +ctx.vars.get('bpm')) || 120) / 60) % 1), level: 0 }; let lv = null; Object.defineProperty(e, 'level', { enumerable: true, get: () => (lv == null ? (lv = level(t)) : lv) }); return e; };
  function mod(c, key, v, tc, t) { if (!(c.beh && c.beh.length) && !(c.expr && c.expr[key])) return v; const e = envOf(c, tc, t), flat = { time: e.time, t: e.t, dur: e.dur, seed: e.seed, w: 1, h: 1, beat: e.beat, get level() { return e.level; } }; let out = v;
    const run = src => { const k = compile(src); if (!k.fn) return; flat.value = out; const r = k.fn(flat); if (Number.isFinite(r)) out = r; }; behExprs(c, key).forEach(run); if (c.expr && c.expr[key]) run(c.expr[key]);
    return key === 'op' ? cl(out, 0, 1) : key === 'scale' ? cl(out, 0, 8) : key === 'rot' ? out : cl(out, -4, 4); }
  const done = light => { const v = V(); v.commit(light === true); };
  const live = () => { const v = V(); v && v.render(); };
  /* ---------- generated clips ---------- */
  function addGen(type, data, o = {}) { const v = V(), g = gens[type]; if (!v || !g) return null; if (!v.open && ctx.openVideo) ctx.openVideo();
    const pr = type === 'particles' && data && data.cfg && PRESETS[data.cfg.preset], burstOnly = pr && pr.burst && !pr.rate;   /* a one-off burst (sparkle, boom) lasts as long as its sparks, not five empty seconds */
    const c = { id: v.uid(), track: o.track || 'over', kind: 'text', text: '', name: String(o.name || g.name).slice(0, 60), start: +(o.start == null ? v.t : o.start).toFixed(2), dur: o.dur || (burstOnly ? +Math.max(1.5, (pr.life || 1) + .7).toFixed(2) : 0) || g.dur || 4, pos: 'center', size: 56, fadeIn: 0, fadeOut: 0, gen: { type, ...(data || (g.make ? g.make() : {})) } };
    const hit = k => v.state.clips.filter(x => x.track === k && x.start < c.start + c.dur - .01 && x.start + x.dur > c.start + .01), other = c.track === 'over' ? 'over2' : c.track === 'over2' ? 'over' : null;   /* never land on top of a clip: use the other overlay track, or go after what is there */
    if (hit(c.track).length) { const open = k => k && !((v.state.tk || {})[k] || {}).lock;
      if (open(other) && !hit(other).length) c.track = other;
      else { const ks = [c.track].concat(open(other) ? [other] : []); let best = null;   /* the earliest free spot at or after the playhead, on either overlay track */
        for (const k of ks) { const s0 = c.start; for (let i = 0; i < 200; i++) { const hs = hit(k); if (!hs.length) break; c.start = +Math.max(...hs.map(x => x.start + x.dur)).toFixed(2); c.track = k; } if (!hit(k).length && (!best || c.start < best.start)) best = { k, start: c.start }; c.start = s0; }
        if (best) { c.track = best.k; c.start = best.start; } } }
    v.state.clips.push(c); v.select(c); v.commit(); if (o.tab !== false) v.showTab('gen'); return c; }
  function drawGen(g, c, W, H, tc, t) { const d = c.gen && gens[c.gen.type]; if (d) d.draw(g, c, W, H, tc, t, { level }); }
  /* particles */
  const sysCache = new Map(), imgCache = new Map();
  const imgOf = url => { if (!url) return null; let im = imgCache.get(url); if (!im) { im = new Image(); im.onload = live; im.src = url; if (imgCache.size > 30) imgCache.clear(); imgCache.set(url, im); } return im.complete && im.naturalWidth ? im : null; };
  function cfgFor(c, W, H) { const G = c.gen || {}, u = G.cfg || {}, vh = 1000 * H / W, pr = PRESETS[u.preset] || {}, o = { ...pr, ...u }; delete o.name; delete o.preset; if (u.y == null && pr.y != null) o.y = pr.y * vh / 562.5; if (u.px != null) o.x = u.px * 1000; else if (o.x == null) o.x = 500; if (u.py != null) o.y = u.py * vh; else if (o.y == null) o.y = vh * .5;
    o.floor = (u.floorAt == null ? .97 : u.floorAt) * vh; o.left = 0; o.right = 1000; o.top = 0; if (G.useBrand && ctx.vars) { const bc = ctx.vars.get('colors'); if (bc && bc.length) o.colors = bc; } return o; }
  gens.particles = { name: 'Particles', dur: 5, make: () => ({ cfg: { preset: 'confetti' } }),
    draw(g, c, W, H, tc) { const cfg = cfgFor(c, W, H), key = JSON.stringify(cfg); let s = sysCache.get(c.id); if (!s || s.key !== key) { s = { key, sys: createSystem(cfg) }; if (sysCache.size > 40) sysCache.clear(); sysCache.set(c.id, s); } s.sys.seek(tc); drawParticles(g, s.sys, W / 1000, s.sys.cfg.shape === 'image' ? imgOf(c.gen.img) : null); },
    props(c) { const u = c.gen.cfg = c.gen.cfg || {}, pr = PRESETS[u.preset] || {}, val = k => u[k] != null ? u[k] : pr[k] != null ? pr[k] : ({ rate: 30, burst: 0, life: 1.6, speed: 220, spread: 360, angle: -90, size: 14, gravity: 0, wind: 0, vortex: 0, drag: 0, bounce: .5, count: 12, cols: 4, gap: 90, radius: 180, stagger: .08, wave: 0, spin: 0 })[k];
      const sl = (k, label, a, b, st) => row(label, a, b, st, val(k), x => { u[k] = x; live(); }, () => done(true)), mode = u.mode || pr.mode || 'emit', shape = u.shape || pr.shape || 'dot';
      const pos = (k, label, def) => row(label, 0, 1, .01, u[k] == null ? def : u[k], x => { u[k] = x; live(); }, () => done(true));
      return [h('p', { class: 'hint' }, 'Particles pour out of an emitter. A replicator lays copies out in a grid or ring. Both use the same system as the effects in your games.'),
        pick('Look', Object.entries(PRESETS).map(([k, p]) => [k, p.name]), u.preset || '', x => { c.gen.cfg = { preset: x, px: u.px, py: u.py }; c.name = PRESETS[x].name; done(); }),
        pick('Kind', [['emit', 'Emitter'], ['grid', 'Replicator: grid'], ['ring', 'Replicator: ring']], mode, x => { u.mode = x; done(); }),
        pick('Made of', SHAPES, shape, x => { u.shape = x; done(); }),
        shape === 'glyph' ? h('label', { class: 'mo-row' }, h('span', null, 'Letter'), h('input', { type: 'text', maxlength: 2, value: u.glyph || pr.glyph || '★', 'aria-label': 'Letter or symbol', onchange: e => { u.glyph = e.target.value.slice(0, 2); done(true); live(); } })) : null,
        shape === 'image' ? h('div', { class: 'btns' }, h('button', { type: 'button', onclick: () => pickPicture(url => { c.gen.img = url; done(true); live(); }) }, c.gen.img ? 'Change the picture' : 'Choose a picture')) : null,
        pos('px', 'Across', .5), pos('py', 'Down', mode === 'emit' && pr.y != null ? pr.y / 562.5 : .5), sl('size', 'Size', 1, 200, 1),
        ...(mode === 'emit' ? [sl('rate', 'How many a second', 0, 200, 1), sl('burst', 'Burst at the start', 0, 200, 1), sl('life', 'Lives for', .2, 8, .1), sl('speed', 'Speed', 0, 1200, 10), sl('angle', 'Direction', -180, 180, 5), sl('spread', 'Spread', 0, 360, 5), sl('gravity', 'Gravity', -800, 1500, 10), sl('wind', 'Wind', -800, 800, 10), sl('vortex', 'Swirl', -8, 8, .1), sl('drag', 'Air drag', 0, 5, .1),
          pick('Hits', [['none', 'Nothing'], ['floor', 'The floor'], ['box', 'The edges of the picture']], u.collide || pr.collide || 'none', x => { u.collide = x; done(); }), (u.collide || pr.collide || 'none') !== 'none' ? sl('bounce', 'Bounce', 0, 1, .05) : null]
          : [sl('count', 'Copies', 1, 80, 1), mode === 'grid' ? sl('cols', 'In a row', 1, 20, 1) : sl('radius', 'Ring size', 20, 600, 5), mode === 'grid' ? sl('gap', 'Gap', 20, 400, 5) : null, sl('stagger', 'One after another', 0, .5, .01), sl('wave', 'Wave', 0, 80, 1), sl('spin', 'Spin', -6, 6, .1)]),
        h('label', { class: 'vd-row' }, h('input', { type: 'checkbox', checked: !!c.gen.useBrand, onchange: e => { c.gen.useBrand = e.target.checked; done(true); live(); } }), h('span', null, ' Use my brand colours'))]; } };
  function pickPicture(cb, size = 160) { const lib = ctx.library, list = lib && lib.list ? lib.list().filter(i => i.kind === 'image').slice(0, 24) : []; if (!list.length) return ctx.toast('Add a picture to the library first: draw one in Art or import a file.');
    const body = h('div', { class: 'mo-grid' }, list.map(it => h('button', { type: 'button', onclick: async () => { try { const url = await lib.toDataURL(it, size); ctx.closeModal(); cb(url); } catch (e) { ctx.toast('That picture could not be read.'); } } }, String(it.name || 'Picture').slice(0, 24)))); touchTargets(body); ctx.modal(h('div', null, h('h3', null, 'Choose a picture'), body, h('div', { class: 'btns' }, h('button', { type: 'button', onclick: () => ctx.closeModal() }, 'Cancel'))), { label: 'Choose a picture' }); }
  /* ---------- small form parts shared with rig.js, smart.js and grade.js ---------- */
  function row(label, min, max, step, value, oninput, onchange, unit = '') { const em = h('em', null, R3(value) + unit); return h('label', { class: 'mo-row' }, h('span', null, label), h('input', { type: 'range', min, max, step, value, 'aria-label': label, oninput: e => { em.textContent = R3(e.target.value) + unit; oninput(+e.target.value); }, onchange: () => onchange && onchange() }), em); }
  function pick(label, list, value, onchange) { return h('label', { class: 'mo-row' }, h('span', null, label), h('select', { 'aria-label': label, onchange: e => onchange(e.target.value) }, list.map(([k, l]) => h('option', { value: k, selected: String(k) === String(value) }, l)))); }
  /* ---------- the Animate tab in the inspector ---------- */
  let showExpr = false;
  function animateTab(c) {
    c.beh = Array.isArray(c.beh) ? c.beh : [];
    const add = h('select', { 'aria-label': 'Add a behaviour', onchange: e => { const k = e.target.value; if (!BEHAVIOURS[k] || c.beh.length >= 12) return; c.beh.push({ id: uid(), type: k, on: true, p: {} }); done(); const v = V(); v.seek(c.start); v.play(); } }, h('option', { value: '' }, 'Add a behaviour…'), Object.entries(BEHAVIOURS).map(([k, b]) => h('option', { value: k }, b.name)));
    const cards = c.beh.filter(b => b && BEHAVIOURS[b.type]).map(b => { const d = BEHAVIOURS[b.type], p = pOf(b); b.p = b.p || {};
      return h('div', { class: 'mo-box' }, h('div', { class: 'mo-head' }, h('label', null, h('input', { type: 'checkbox', checked: b.on !== false, 'aria-label': d.name + ' on', onchange: e => { b.on = e.target.checked; done(true); live(); } }), ' ', h('b', null, d.name)), h('button', { type: 'button', title: 'Take this behaviour off the clip', onclick: () => { c.beh.splice(c.beh.indexOf(b), 1); done(); } }, 'Remove')),
        h('p', { class: 'hint' }, d.about), d.params.map(([k, label, a, bb, st]) => Array.isArray(a) ? pick(label, a.map((l, i) => [i, l]), p[k], x => { b.p[k] = +x; done(); }) : row(label, a, bb, st, p[k], x => { b.p[k] = x; live(); }, () => done(true)))); });
    const exprBox = !showExpr ? null : h('div', { class: 'mo-box' }, h('p', { class: 'hint' }, 'Every behaviour is a sum. Write your own after it: “value” is the number so far, “time” is seconds into the clip, “t” goes 0 to 1, “level” is the loudness, “beat” goes 0 to 1 each beat. Functions: ' + EXPR_FNS.join(', ') + '.'),
      KEYS.map(([key, label]) => { const gen = behExprs(c, key), err = h('span', { class: 'mo-err', role: 'status' }), own = (c.expr && c.expr[key]) || '';
        const ta = h('textarea', { 'aria-label': label + ' expression', spellcheck: 'false', placeholder: 'value', value: own, oninput: e => { const s = e.target.value.trim(), k = s ? compile(s) : { err: '' }; err.textContent = k.err || ''; if (!k.err) { c.expr = c.expr || {}; if (s) c.expr[key] = s.slice(0, 400); else delete c.expr[key]; live(); } }, onchange: () => done(true) });
        return h('div', { class: 'mo-expr' }, h('b', null, label), gen.map(g => h('code', null, g)), ta, err); }),
      h('div', { class: 'btns' }, h('button', { type: 'button', title: 'Replace the behaviours with one editable sum for each property that does the same thing', disabled: !c.beh.length, onclick: () => { const e = {}; KEYS.forEach(([k]) => { const s = combined(c, k); if (s) e[k] = s.slice(0, 400); }); if (Object.values(e).some(s => compile(s).err)) return ctx.toast('That stack is too long to turn into one sum. Remove a behaviour first.'); c.expr = e; c.beh = []; done(); } }, 'Turn behaviours into sums'),
        h('button', { type: 'button', disabled: !(c.expr && Object.keys(c.expr).length), onclick: () => { delete c.expr; done(); } }, 'Clear my sums')));
    const m = c.mock, mockBox = h('div', { class: 'mo-box' }, h('div', { class: 'mo-head' }, h('b', null, 'Device frame'), m ? h('button', { type: 'button', onclick: () => { delete c.mock; done(); } }, 'Remove') : null),
      m ? [pick('Device', DEVICES, m.dev, x => { m.dev = x; done(); }), pick('Arrives', MOCK_ANIMS, m.anim || 'rise', x => { m.anim = x; done(); V().seek(c.start); V().play(); }), h('label', { class: 'mo-row' }, h('span', null, 'Backdrop'), h('select', { 'aria-label': 'Backdrop', onchange: e => { if (e.target.value) m.bg = e.target.value; else delete m.bg; done(); } }, [['', 'See-through'], ['#101830', 'Navy'], ['#ffffff', 'White'], ['#000000', 'Black'], ...((ctx.vars && ctx.vars.get('colors')) || []).map((x, i) => [x, 'Brand colour ' + (i + 1)])].map(([k, l]) => h('option', { value: k, selected: (m.bg || '') === k }, l))))]
        : [h('p', { class: 'hint' }, 'Show this clip on the screen of a device, for app demos and website tours.'), h('div', { class: 'mo-grid' }, DEVICES.map(([k, l]) => h('button', { type: 'button', onclick: () => { c.mock = { dev: k, anim: 'rise' }; done(); V().seek(c.start); V().play(); } }, l)))]);
    const out = [h('p', { class: 'hint' }, 'Behaviours move a clip by themselves, with no keyframes. They add to whatever the Motion tab already does.'), h('div', { class: 'mo-head' }, add, h('button', { type: 'button', 'aria-pressed': String(showExpr), class: showExpr ? 'on' : '', title: 'Show the sum behind each behaviour and write your own', onclick: () => { showExpr = !showExpr; V().drawProps(); } }, 'Expressions')), ...cards, exprBox, mockBox].filter(Boolean);
    return out; }
  /* ---------- the Motion tab on the left of Video ---------- */
  function addSection(s) { sections.push(s); sections.sort((a, b) => (a.order || 50) - (b.order || 50)); const v = V(); v && v.drawMedia && v.drawMedia(); }
  addSection({ order: 10, title: 'Particles and replicators', render: () => [h('p', { class: 'hint' }, 'Adds a clip on the Titles track at the playhead. Change it in the inspector, under Setup.'), h('div', { class: 'mo-grid' }, Object.entries(PRESETS).map(([k, p]) => h('button', { type: 'button', onclick: () => addGen('particles', { cfg: { preset: k } }, { name: p.name }) }, p.name)))] });
  const FMT = [['16:9', 'Wide'], ['9:16', 'Tall'], ['1:1', 'Square']];
  // reframe: change the shape of the video and keep each clip's chosen point of interest in view
  function reframe(fmt) { const v = V(); if (!v || !v.FORMATS[fmt]) return { ok: false, note: 'That shape is not known.' }; const [W0, H0] = v.FORMATS[v.format], [W1, H1] = v.FORMATS[fmt]; if (fmt === v.format) return { ok: true, count: 0, note: 'The video is already that shape.' }; let n = 0;
    clips().forEach(c => { if (!c.focus || (c.kind !== 'video' && c.kind !== 'image')) return; const m = v.mediaOf(c); if (!m) return; const iw = m.w || W0, ih = m.h || H0, k = Math.max(W1 / iw, H1 / ih), extraX = (iw * k - W1) / W1, extraY = (ih * k - H1) / H1; c.m = c.m || {}; c.m.x = R3(cl((.5 - c.focus[0]) * (iw * k / W1), -extraX / 2, extraX / 2)); c.m.y = R3(cl((.5 - c.focus[1]) * (ih * k / H1), -extraY / 2, extraY / 2)); n++; });
    v.setFormat(fmt); return { ok: true, count: n, note: 'The video is now ' + FMT.find(f => f[0] === fmt)[1].toLowerCase() + '.' + (n ? ' ' + n + (n === 1 ? ' clip keeps' : ' clips keep') + ' its point of interest in view.' : ' Smart templates and particles move to fit. Set a point of interest on a clip to steer the crop.') }; }
  function pickOnMonitor(hint, cb) { const v = V(), cv = v && v.canvas; if (!cv) return; ctx.toast(hint); const on = e => { e.preventDefault(); e.stopImmediatePropagation(); cv.removeEventListener('pointerdown', on, true); cv.style.cursor = ''; const r = cv.getBoundingClientRect(); cb(cl((e.clientX - r.left) / r.width, 0, 1), cl((e.clientY - r.top) / r.height, 0, 1), e); }; cv.style.cursor = 'crosshair'; cv.addEventListener('pointerdown', on, true); }
  addSection({ order: 80, title: 'Reframe for another shape', render: () => { const v = V(), c = v.sel; return [h('p', { class: 'hint' }, 'Switch between wide, tall and square. Pictures and video fill the new shape; mark a point of interest so the important part stays in view.'),
    h('div', { class: 'mo-grid' }, FMT.map(([k, l]) => h('button', { type: 'button', class: v.format === k ? 'on' : '', 'aria-pressed': String(v.format === k), onclick: () => { ctx.toast(reframe(k).note); } }, l + ' ' + k)),
      h('button', { type: 'button', disabled: !c || (c.kind !== 'video' && c.kind !== 'image'), title: 'Click the most important spot of the selected clip on the Program monitor', onclick: () => pickOnMonitor('Click the most important spot on the Program monitor.', (x, y) => { const s = V().sel; if (!s) return; s.focus = [R3(x), R3(y)]; done(true); ctx.toast('Point of interest set for this clip.'); }) }, c && c.focus ? 'Move point of interest' : 'Set point of interest'))]; } });
  const tabBody = () => { const out = []; sections.forEach(s => { let body; try { body = s.render(); } catch (e) { body = [h('p', { class: 'hint' }, 'This part could not be shown.')]; } out.push(h('h4', { class: 'mo-sec' }, s.title), ...[].concat(body).filter(Boolean)); }); const wrap = h('div', null, out); touchTargets(wrap); return [wrap]; };
  ctx.motion = { compile, BEHAVIOURS, behExprs, combined, evalAt: (c, key, v, tc, t) => mod(c, key, v, tc, t == null ? c.start + tc : t), addBehaviour: (c, type, p) => { if (!c || !BEHAVIOURS[type]) return false; c.beh = Array.isArray(c.beh) ? c.beh : []; c.beh.push({ id: uid(), type, on: true, p: p || {} }); done(); return true; },
    gens, addGen, register: (type, def) => { gens[type] = def; }, addSection, addPost: (fn, first) => { first ? posts.unshift(fn) : posts.push(fn); }, addTab: tb => tabs.push(tb), row, pick, pickPicture, pickOnMonitor, imgOf, level, reframe, PRESETS, particleCfg: cfgFor, drawDevice, redraw: live, commit: done };
  posts.push((L, c, k, W, H, tc) => { if (!c.mock) return L; if (scratch.width !== W || scratch.height !== H) { scratch.width = W; scratch.height = H; } const g = scratch.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.clearRect(0, 0, W, H); drawDevice(g, L, c.mock, W, H, tc); return scratch; });
  (function hook() { const v = ctx.video; if (!v || !v.addTab) return setTimeout(hook, 200);
    v.mod = mod; v.gen = drawGen; v.post = (L, c, k, W, H, tc, t) => { let out = L; for (const fn of posts) out = fn(out, c, k, W, H, tc, t) || out; return out; };
    v.tabs = c => { if (!c || c.kind === 'audio' || c.kind === 'song') return []; const out = []; if (c.gen && gens[c.gen.type] && gens[c.gen.type].props) out.push({ id: 'gen', label: 'Setup', render: cc => { const w = h('div', null, [].concat(gens[cc.gen.type].props(cc)).filter(Boolean)); touchTargets(w); return [w]; } });
      out.push({ id: 'anim', label: 'Animate' + ((c.beh && c.beh.length) || c.mock ? ' •' : ''), render: cc => { const w = h('div', null, animateTab(cc)); touchTargets(w); return [w]; } }); tabs.forEach(tb => { if (!tb.show || tb.show(c)) out.push(tb); }); return out; };
    v.addTab({ id: 'motion', label: 'Motion', render: tabBody }); })();
  if (ctx.addCommand) { ctx.addCommand({ id: 'motion:particles', label: 'Add particles to the video', studio: 'video', run: () => addGen('particles', { cfg: { preset: 'confetti' } }, { name: 'Confetti' }) }); FMT.forEach(([k, l]) => ctx.addCommand({ id: 'motion:reframe:' + k, label: 'Reframe the video: ' + l.toLowerCase() + ' ' + k, studio: 'video', run: () => ctx.toast(reframe(k).note) })); }
}
