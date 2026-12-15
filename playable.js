// Nexus Studio — paint to playable. Your Art frames become a sprite you can play as (game2d.spriteFromArt already does
// the pictures); this adds the HITBOX: the part of the picture that bumps into walls, coins and enemies.
//   sprite.hit = { x, y, w, h }   fractions of the picture, from its top-left (optional: no hit = the whole picture, as before)
//   ctx.game2d.hitOf(object)      the hitbox of the sprite an object wears, or null
//   ctx.game2d.fitHit(sprite)     work the box out from the drawing itself (everything that is not see-through)
//   ctx.game2d.editHit(spriteId)  the editor: drag the box or its corners, or type the numbers
//   ctx.game2d.makePlayable()     Art frames -> sprite -> fitted hitbox -> the editor, in one go
import { h } from './ui.js';
import { touchTargets } from './commands.js';

const cl = (v, a, b) => Math.max(a, Math.min(b, v));
export const cleanHit = hit => { if (!hit || typeof hit !== 'object') return null; let x = cl(+hit.x || 0, 0, .95), y = cl(+hit.y || 0, 0, .95), w = cl(+hit.w || 1, .05, 1 - x), hh = cl(+hit.h || 1, .05, 1 - y); const r = v => Math.round(v * 1000) / 1000; return { x: r(x), y: r(y), w: r(w), h: r(hh) }; };
export function alphaBounds(data, W, H, min = 24) { let x0 = W, y0 = H, x1 = -1, y1 = -1; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (data[(y * W + x) * 4 + 3] > min) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } return x1 < 0 ? null : { x: x0 / W, y: y0 / H, w: (x1 - x0 + 1) / W, h: (y1 - y0 + 1) / H }; }

export function initPlayable(ctx) {
  const G = ctx.game2d; if (!G) return;
  const sprites = () => G.sprites(), byId = id => sprites().find(s => s.id === id);
  const load = url => new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => rej(new Error('picture')); im.src = url; });
  async function fitHit(s) { s = typeof s === 'string' ? byId(s) : s; if (!s || !s.frames || !s.frames.length) return null; let box = null;
    for (const f of s.frames.slice(0, 12)) { try { const im = await load(f), c = document.createElement('canvas'); c.width = im.naturalWidth || 1; c.height = im.naturalHeight || 1; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0); const b = alphaBounds(g.getImageData(0, 0, c.width, c.height).data, c.width, c.height); if (!b) continue;
        box = box ? { x: Math.min(box.x, b.x), y: Math.min(box.y, b.y), w: Math.max(box.x + box.w, b.x + b.w) - Math.min(box.x, b.x), h: Math.max(box.y + box.h, b.y + b.h) - Math.min(box.y, b.y) } : b; } catch (e) { /* skip a frame that will not load */ } }
    return cleanHit(box || { x: 0, y: 0, w: 1, h: 1 }); }
  const setHit = (id, hit) => { const s = byId(id); if (!s) return null; const v = hit ? cleanHit(hit) : null; if (v && !(v.x === 0 && v.y === 0 && v.w === 1 && v.h === 1)) s.hit = v; else delete s.hit; ctx.bus.emit('changed'); return s.hit || null; };
  const hitOf = o => { const id = o && o.userData && o.userData.sprite; if (!id) return null; const s = byId(id); return s && s.hit ? s.hit : null; };

  if (!document.getElementById('nx-playable-style')) document.head.append(h('style', { id: 'nx-playable-style' }, `
:where(.pb){display:grid;gap:12px;min-width:0}
:where(.pb-stage){position:relative;justify-self:center;width:min(320px,70vw);aspect-ratio:1;border-radius:10px;overflow:hidden;touch-action:none;background:repeating-conic-gradient(#8883 0 25%,#0000 0 50%) 0 0/20px 20px}
:where(.pb-stage img){position:absolute;inset:0;width:100%;height:100%;object-fit:fill;image-rendering:pixelated;pointer-events:none}
:where(.pb-box){position:absolute;border:2px solid #40e0ff;background:#40e0ff22;cursor:move;box-sizing:border-box}
:where(.pb-box i){position:absolute;width:22px;height:22px;border-radius:50%;background:#40e0ff;border:2px solid #04101c;box-sizing:border-box}
:where(.pb-box i[data-c=nw]){left:-11px;top:-11px;cursor:nwse-resize}:where(.pb-box i[data-c=ne]){right:-11px;top:-11px;cursor:nesw-resize}
:where(.pb-box i[data-c=sw]){left:-11px;bottom:-11px;cursor:nesw-resize}:where(.pb-box i[data-c=se]){right:-11px;bottom:-11px;cursor:nwse-resize}
:where(.pb-nums){display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px}
:where(.pb-nums label){display:grid;gap:2px;font-size:12px}
:where(.pb-nums input,.pb-row button,.pb-row select){min-height:44px;min-width:0}
:where(.pb-row){display:flex;gap:8px;flex-wrap:wrap;align-items:center}
`));
  function editHit(id) {
    const list = sprites(); if (!list.length) { ctx.toast('No sprite yet. Draw a character in Art, then choose “Make my drawing playable”.'); return false; }
    let s = byId(id) || list[list.length - 1], hit = cleanHit(s.hit || { x: 0, y: 0, w: 1, h: 1 });
    const img = h('img', { alt: s.name + ', first frame' }), box = h('div', { class: 'pb-box' }, ['nw', 'ne', 'sw', 'se'].map(c => h('i', { 'data-c': c }))), stage = h('div', { class: 'pb-stage' }, img, box), nums = h('div', { class: 'pb-nums' }), note = h('p', { class: 'hint', 'aria-live': 'polite' });
    const draw = () => { img.src = s.frames[0]; Object.assign(box.style, { left: hit.x * 100 + '%', top: hit.y * 100 + '%', width: hit.w * 100 + '%', height: hit.h * 100 + '%' });
      nums.replaceChildren(...[['x', 'Left'], ['y', 'Top'], ['w', 'Width'], ['h', 'Height']].map(([k, label]) => h('label', null, label + ' %', h('input', { type: 'number', min: k === 'w' || k === 'h' ? 5 : 0, max: 100, step: 1, value: Math.round(hit[k] * 100), 'aria-label': label + ' of the hitbox in percent', onchange: e => { hit = cleanHit({ ...hit, [k]: (+e.target.value || 0) / 100 }); save(); draw(); } }))));
      note.textContent = 'The blue box is what touches walls, coins and enemies: ' + Math.round(hit.w * 100) + '% wide, ' + Math.round(hit.h * 100) + '% tall.'; };
    const save = () => setHit(s.id, hit);
    let drag = null;
    stage.addEventListener('pointerdown', e => { const r = stage.getBoundingClientRect(), c = e.target.dataset && e.target.dataset.c; if (!c && e.target !== box) return; e.preventDefault(); drag = { c: c || 'move', px: e.clientX, py: e.clientY, r, start: { ...hit } }; try { stage.setPointerCapture(e.pointerId); } catch (er) { /* fine */ } });
    stage.addEventListener('pointermove', e => { if (!drag) return; const dx = (e.clientX - drag.px) / drag.r.width, dy = (e.clientY - drag.py) / drag.r.height, a = drag.start; let x0 = a.x, y0 = a.y, x1 = a.x + a.w, y1 = a.y + a.h;
      if (drag.c === 'move') { const nx = cl(a.x + dx, 0, 1 - a.w), ny = cl(a.y + dy, 0, 1 - a.h); x0 = nx; y0 = ny; x1 = nx + a.w; y1 = ny + a.h; } else { if (drag.c[1] === 'w') x0 = cl(a.x + dx, 0, x1 - .05); else x1 = cl(x1 + dx, x0 + .05, 1); if (drag.c[0] === 'n') y0 = cl(a.y + dy, 0, y1 - .05); else y1 = cl(y1 + dy, y0 + .05, 1); }
      hit = cleanHit({ x: x0, y: y0, w: x1 - x0, h: y1 - y0 }); Object.assign(box.style, { left: hit.x * 100 + '%', top: hit.y * 100 + '%', width: hit.w * 100 + '%', height: hit.h * 100 + '%' }); });
    const up = () => { if (!drag) return; drag = null; save(); draw(); }; stage.addEventListener('pointerup', up); stage.addEventListener('pointercancel', up);
    const body = h('div', { class: 'pb' }, h('h3', null, 'Hitbox'), list.length > 1 ? h('div', { class: 'pb-row' }, h('select', { 'aria-label': 'Sprite', onchange: e => { s = byId(e.target.value) || s; hit = cleanHit(s.hit || { x: 0, y: 0, w: 1, h: 1 }); draw(); } }, list.map(x => h('option', { value: x.id, selected: x === s }, x.name)))) : h('p', { class: 'hint' }, s.name),
      stage, nums, note, h('div', { class: 'pb-row' }, h('button', { onclick: async () => { hit = (await fitHit(s)) || hit; save(); draw(); } }, 'Fit to the drawing'), h('button', { onclick: () => { hit = { x: 0, y: 0, w: 1, h: 1 }; save(); draw(); } }, 'Whole picture')),
      h('div', { class: 'btns' }, h('button', { class: 'primary', onclick: ctx.closeModal }, 'Done')));
    draw(); touchTargets(body); ctx.modal(body, { label: 'Sprite hitbox' }); return true;
  }
  async function makePlayable(opt = {}) {
    if (!ctx.project.art || !ctx.art || !ctx.art.frameCanvas) { ctx.toast('Draw your character in Art first. Each frame becomes one step of the animation.', { action: { label: 'Open Art', fn: () => ctx.goStudio('art') } }); return null; }
    const s = G.spriteFromArt(opt.frames, { name: opt.name }); if (!s) { ctx.toast('The Art frames could not be read. Open Art once, then try again.', { err: true }); return null; }
    const hit = await fitHit(s); if (hit) setHit(s.id, hit);
    if (!opt.quiet) { ctx.goStudio('world'); if (ctx.setMode2d) ctx.setMode2d(true); G.pick('spr:' + s.id); ctx.toast('“' + s.name + '” is ready with ' + s.frames.length + (s.frames.length === 1 ? ' frame' : ' frames') + '. Paint it into the level to play as it.', { ms: 8000, action: { label: 'Edit hitbox', fn: () => editHit(s.id) } }); }
    return s;
  }
  Object.assign(G, { hitOf, setHit, fitHit, editHit, makePlayable });
  if (ctx.addCommand) { ctx.addCommand({ id: 'g2:playable', label: 'Make my drawing playable (Art frames to a sprite)', run: () => makePlayable() }); ctx.addCommand({ id: 'g2:hitbox', label: 'Edit a sprite\'s hitbox', studio: 'world', run: () => editHit() }); }
  if (ctx.plus && ctx.plus.addStudioButton) { ctx.plus.addStudioButton({ id: 'playable', label: 'Make playable', title: 'Turn these frames into a sprite you can play as in a 2D game', show: here => here === 'art', onclick: () => makePlayable() });
    ctx.plus.addStudioButton({ id: 'hitbox', label: 'Hitbox', title: 'Set which part of your sprite touches walls, coins and enemies', show: here => here === 'world' && !!ctx.settings.mode2d && sprites().length > 0, onclick: () => editHit() }); }
}
