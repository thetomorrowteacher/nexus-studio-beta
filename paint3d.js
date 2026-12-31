// Nexus Studio — Surface Paint: paint straight onto 3D models (O-Craft 14). Pick an object, press "Paint on model" and brush
// over it in the 3D view: the paint lands on the surface where the brush touches, wrapping round curves. Brushes: Paint,
// Glow (paint that lights up in the dark), Spray (speckles, like a can), Erase (back to how it was) and Sticker (stamps the
// drawing open in Art, so a student's own logo or character goes on the model). Each part keeps its own paint picture,
// saved with the material as userData.paint = { src, glow, w }, undone one stroke at a time, and rebuilt when the world loads.
import * as THREE from 'three';
import { h } from './ui.js';

const SIZE = 1024, BRUSHES = [['paint', 'Paint', 'Brush colour onto the surface'], ['glow', 'Glow', 'Paint that shines in the dark'], ['spray', 'Spray', 'Speckles, like a spray can'], ['erase', 'Erase', 'Take paint off again'], ['sticker', 'Sticker', 'Stamp the drawing you have open in Art']];
const loadImg = src => new Promise(res => { const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = src; });

// rebuild saved paint on a material (called when a world loads, and by undo/redo)
export async function applyPaint(m) { const P = m.userData && m.userData.paint; if (!P) return; const im = await loadImg(P.src); if (!im) return;
  const c = document.createElement('canvas'); c.width = c.height = P.w || SIZE; c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); setMap(m, 'map', c);
  if (m.color) m.color.set('#ffffff'); if (P.glow && 'emissiveMap' in m) { const gi = await loadImg(P.glow); if (gi) { const g = document.createElement('canvas'); g.width = g.height = c.width; g.getContext('2d').drawImage(gi, 0, 0, g.width, g.height); setMap(m, 'emissiveMap', g); if (m.emissive) m.emissive.set('#ffffff'); m.emissiveIntensity = Math.max(1, m.emissiveIntensity || 0); } } m.needsUpdate = true; }
function setMap(m, key, c) { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; if (m[key] && m[key].dispose && m[key].userData && m[key].userData.paint) m[key].dispose(); t.userData = { paint: true }; m[key] = t; m.needsUpdate = true; return t; }

export function initPaint3d(ctx) {
  const { bus } = ctx, $ = id => document.getElementById(id), canvas = ctx.renderer.domElement, vp = $('viewport');
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), opt = { brush: 'paint', color: '#ff3df0', size: .25, strength: .8, soft: .5 };
  let S = null; // { o, parts: Map(material -> { c, g, glow, gg, orig, map }), stroke }
  const ring = new THREE.Mesh(new THREE.RingGeometry(.9, 1, 40), new THREE.MeshBasicMaterial({ color: 0xff3df0, transparent: true, opacity: .9, depthTest: false, side: THREE.DoubleSide }));
  ring.renderOrder = 999; ring.visible = false; ring.userData.helper = true; ctx.scene.add(ring);
  let sticker = null;

  async function start(o) {
    o = o || ctx.getSelected(); if (!o) return ctx.toast('Select an object first, then Paint on model.'); if (ctx.playing) return ctx.toast('Stop playing first.');
    ['sculpt', 'pose3d', 'draw3d'].forEach(k => ctx[k] && ctx[k].active && ctx[k].stop());
    const meshes = []; o.traverse(c => { if (c.isMesh && !c.userData.helper) meshes.push(c); });
    if (!meshes.length) return ctx.toast('There is no surface to paint here.'); if (!meshes.some(m => m.geometry.attributes.uv)) return ctx.toast('This shape has no paint map (UVs). Try a shape from the library.');
    if (S) stop(); S = { o, meshes: meshes.filter(m => m.geometry.attributes.uv), parts: new Map() };
    // own copies of the materials, so painting this object never paints others that shared them
    S.meshes.forEach(me => { const one = mt => { if (mt.userData && mt.userData.paintOwner === o.uuid) return mt; const n = (mt.isMeshPhongMaterial || mt.isMeshLambertMaterial || mt.isMeshBasicMaterial) ? new THREE.MeshStandardMaterial({ color: mt.color ? mt.color.clone() : 0xffffff, map: mt.map, roughness: .6, metalness: .05, side: mt.side, transparent: mt.transparent, opacity: mt.opacity }) : mt.clone();
      n.name = mt.name; n.userData = { ...(mt.userData || {}), paintOwner: o.uuid }; return n; }; me.material = Array.isArray(me.material) ? me.material.map(one) : one(me.material); });
    for (const me of S.meshes) for (const mt of [].concat(me.material)) if (!S.parts.has(mt)) S.parts.set(mt, await partOf(mt));
    bus.emit('mats', o); ctx.select(o); ctx.tc.detach(); vp.classList.add('painting3d'); bar(true);
    ctx.toast('Paint on the model. Drag off it to turn the view. [ and ] change the brush size. Esc when done.'); }
  async function partOf(mt) { const c = document.createElement('canvas'); c.width = c.height = SIZE; const g = c.getContext('2d');
    const base = mt.color ? '#' + mt.color.getHexString() : '#ffffff', src = mt.map && mt.map.image; g.fillStyle = base; g.fillRect(0, 0, SIZE, SIZE);
    if (src && (src.width || src.naturalWidth)) { try { const r = (mt.map.repeat && mt.map.repeat.x) || 1; g.save(); g.globalCompositeOperation = 'multiply'; const tw = SIZE / r; for (let y = 0; y < SIZE; y += tw) for (let x = 0; x < SIZE; x += tw) g.drawImage(src, x, y, tw, tw); g.restore(); } catch (e) { /* a picture from elsewhere may refuse to be read */ } }
    const orig = document.createElement('canvas'); orig.width = orig.height = SIZE; orig.getContext('2d').drawImage(c, 0, 0);
    const glow = document.createElement('canvas'); glow.width = glow.height = SIZE; const gg = glow.getContext('2d'); gg.fillStyle = '#000'; gg.fillRect(0, 0, SIZE, SIZE);
    if (mt.userData && mt.userData.paint) { const im = await loadImg(mt.userData.paint.src); if (im) { g.drawImage(im, 0, 0, SIZE, SIZE); } if (mt.userData.paint.glow) { const gi = await loadImg(mt.userData.paint.glow); if (gi) gg.drawImage(gi, 0, 0, SIZE, SIZE); } }
    const tex = setMap(mt, 'map', c); tex.repeat.set(1, 1); if (mt.color) mt.color.set('#ffffff'); return { c, g, glow, gg, orig, tex, gtex: null, mt }; }
  function stop() { if (!S) return; const o = S.o; S = null; ring.visible = false; bar(false); vp.classList.remove('painting3d'); ctx.controls.enabled = !ctx.playing; if (o && o.parent) ctx.select(o); }

  function hit(cx, cy) { const r = canvas.getBoundingClientRect(); ndc.set((cx - r.left) / r.width * 2 - 1, -(cy - r.top) / r.height * 2 + 1); ray.setFromCamera(ndc, ctx.camera); return ray.intersectObjects(S.meshes, false).find(x => x.uv) || null; }
  // how many paint-map pixels one world unit covers on the face that was hit, so the brush keeps its size on screen
  function texelScale(hh) { const g = hh.object.geometry, P = g.attributes.position, U = g.attributes.uv, f = hh.face, a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
    a.fromBufferAttribute(P, f.a).applyMatrix4(hh.object.matrixWorld); b.fromBufferAttribute(P, f.b).applyMatrix4(hh.object.matrixWorld); c.fromBufferAttribute(P, f.c).applyMatrix4(hh.object.matrixWorld);
    const wa = b.clone().sub(a).cross(c.clone().sub(a)).length() / 2, ua = Math.abs((U.getX(f.b) - U.getX(f.a)) * (U.getY(f.c) - U.getY(f.a)) - (U.getX(f.c) - U.getX(f.a)) * (U.getY(f.b) - U.getY(f.a))) / 2;
    return wa > 1e-9 && ua > 1e-12 ? Math.sqrt(ua / wa) * SIZE : SIZE / 4; }
  function dab(hh, pressure = 1) { const mt = Array.isArray(hh.object.material) ? hh.object.material[hh.face.materialIndex || 0] : hh.object.material, p = S.parts.get(mt); if (!p) return;
    const x = hh.uv.x * SIZE, y = (1 - hh.uv.y) * SIZE, R = Math.max(1.5, opt.size * texelScale(hh)), B = opt.brush;
    const each = fn => { for (const ox of [-SIZE, 0, SIZE]) for (const oy of [-SIZE, 0, SIZE]) if (x + ox > -R && x + ox < SIZE + R && y + oy > -R && y + oy < SIZE + R) fn(x + ox, y + oy); };
    const soft = (g, cx, cy, col, a) => { const gr = g.createRadialGradient(cx, cy, 0, cx, cy, R); gr.addColorStop(0, col); gr.addColorStop(Math.max(.01, 1 - opt.soft), col); gr.addColorStop(1, col.replace(/[\d.]+\)$/, '0)')); g.globalAlpha = a; g.fillStyle = gr; g.beginPath(); g.arc(cx, cy, R, 0, 7); g.fill(); g.globalAlpha = 1; };
    const rgba = (hex, a = 1) => { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16 & 255},${n >> 8 & 255},${n & 255},${a})`; }, a = opt.strength * pressure * .7;
    if (B === 'paint') each((cx, cy) => soft(p.g, cx, cy, rgba(opt.color), a));
    else if (B === 'glow') { each((cx, cy) => { soft(p.g, cx, cy, rgba(opt.color), a); soft(p.gg, cx, cy, rgba(opt.color), a); }); if (!p.gtex) { p.gtex = setMap(mt, 'emissiveMap', p.glow); if (mt.emissive) mt.emissive.set('#ffffff'); mt.emissiveIntensity = Math.max(1.5, mt.emissiveIntensity || 0); } p.gtex.needsUpdate = true; }
    else if (B === 'spray') each((cx, cy) => { p.g.fillStyle = rgba(opt.color, Math.min(1, opt.strength + .2)); for (let i = 0; i < 26; i++) { const t = Math.random() * 7, r = Math.sqrt(Math.random()) * R; p.g.beginPath(); p.g.arc(cx + Math.cos(t) * r, cy + Math.sin(t) * r, Math.max(.8, R * .035), 0, 7); p.g.fill(); } });
    else if (B === 'erase') each((cx, cy) => { for (const [g, src] of [[p.g, p.orig], [p.gg, null]]) { g.save(); g.beginPath(); g.arc(cx, cy, R, 0, 7); g.clip(); g.globalAlpha = Math.min(1, a * 2); if (src) g.drawImage(src, 0, 0); else { g.fillStyle = '#000'; g.fillRect(cx - R, cy - R, R * 2, R * 2); } g.restore(); } if (p.gtex) p.gtex.needsUpdate = true; });
    else if (B === 'sticker' && sticker) { const w = R * 2, hh2 = w * sticker.height / sticker.width; each((cx, cy) => { p.g.globalAlpha = Math.min(1, opt.strength + .2); p.g.drawImage(sticker, cx - w / 2, cy - hh2 / 2, w, hh2); p.g.globalAlpha = 1; }); }
    p.tex.needsUpdate = true; p.dirty = true; }

  const snapAll = () => [...S.parts.values()].map(p => ({ p, ud: JSON.stringify(p.mt.userData.paint || null) }));
  function strokeEnd() { if (!S || !S.stroke) return; const before = S.stroke.before; S.stroke = null; ctx.controls.enabled = !ctx.playing;
    const changed = [...S.parts.values()].filter(p => p.dirty); changed.forEach(p => { p.dirty = false; const hasGlow = !!p.gtex; p.mt.userData = { ...(p.mt.userData || {}), paint: { src: shrink(p.c), glow: hasGlow ? shrink(p.glow) : undefined, w: 768 } }; });
    if (!changed.length) return; const o = S.o, after = changed.map(p => ({ mt: p.mt, ud: JSON.stringify(p.mt.userData.paint) })), bef = changed.map(p => ({ mt: p.mt, ud: (before.find(b => b.p === p) || {}).ud || 'null' }));
    const put = list => { list.forEach(({ mt, ud }) => { const v = JSON.parse(ud); if (v) mt.userData = { ...(mt.userData || {}), paint: v }; else if (mt.userData) delete mt.userData.paint;
      const p = S && S.parts.get(mt); if (p) { p.g.drawImage(p.orig, 0, 0); p.gg.fillStyle = '#000'; p.gg.fillRect(0, 0, SIZE, SIZE); if (v) loadImg(v.src).then(im => { if (im) { p.g.drawImage(im, 0, 0, SIZE, SIZE); p.tex.needsUpdate = true; } }); if (v && v.glow) loadImg(v.glow).then(im => { if (im) { p.gg.drawImage(im, 0, 0, SIZE, SIZE); if (p.gtex) p.gtex.needsUpdate = true; } }); p.tex.needsUpdate = true; if (p.gtex) p.gtex.needsUpdate = true; }
      else if (v) applyPaint(mt); }); bus.emit('changed', o); };
    ctx.pushCmd({ undo: () => put(bef), redo: () => put(after) }); bus.emit('changed', o); }
  const shrink = c => { const s = document.createElement('canvas'); s.width = s.height = 768; s.getContext('2d').drawImage(c, 0, 0, 768, 768); return s.toDataURL('image/jpeg', .9); };

  vp.addEventListener('pointerdown', e => { if (!S || e.button !== 0 || e.target !== canvas) return; const hh = hit(e.clientX, e.clientY); if (!hh) return;
    if (opt.brush === 'sticker' && !sticker) { ctx.toast('Open a drawing in Art first: the sticker uses the frame you have open there.'); return; }
    e.preventDefault(); e.stopPropagation(); ctx.controls.enabled = false; canvas.setPointerCapture?.(e.pointerId); S.stroke = { before: snapAll(), last: hh.point.clone() }; dab(hh, e.pressure || 1); }, true);
  window.addEventListener('pointermove', e => { if (!S) return; const hh = e.target === canvas ? hit(e.clientX, e.clientY) : null;
    if (hh) { ring.visible = true; ring.position.copy(hh.point); const n = hh.face.normal.clone().transformDirection(hh.object.matrixWorld); ring.lookAt(hh.point.clone().add(n)); ring.position.addScaledVector(n, .005); ring.scale.setScalar(opt.size); ring.material.color.set(opt.brush === 'erase' ? '#ffffff' : opt.color); } else ring.visible = false;
    if (!S.stroke || !hh || opt.brush === 'sticker') return; const step = opt.size * .3, d = hh.point.distanceTo(S.stroke.last); if (d < step) return; dab(hh, e.pressure || 1); S.stroke.last.copy(hh.point); });
  window.addEventListener('pointerup', () => { if (S && S.stroke) strokeEnd(); });
  window.addEventListener('keydown', e => { if (!S || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
    if (e.key === 'Escape') { e.preventDefault(); stop(); return; } const n = '12345'.indexOf(e.key); if (n >= 0 && !e.ctrlKey && !e.metaKey) { opt.brush = BRUSHES[n][0]; pickSticker(); bar(true); }
    if (e.key === '[' || e.key === ']') { opt.size = Math.max(.02, Math.min(3, opt.size * (e.key === ']' ? 1.15 : 1 / 1.15))); bar(true); } }, true);
  async function pickSticker() { if (opt.brush !== 'sticker') return; const A = ctx.project && ctx.project.art, f = A && A.frames && A.frames[A.cur || 0]; sticker = f && f.png ? await loadImg(f.png) : null; if (!sticker) ctx.toast('Open a drawing in Art first: the sticker uses the frame you have open there.'); }

  function bar(on) { let b = $('paint3d-bar'); if (!on) { if (b) b.remove(); return; }
    const sl = (label, key, min, max, step) => { const val = h('span', { class: 'sc-val' }, (+opt[key]).toFixed(2)); return h('label', { class: 'sc-sl' }, h('span', null, label), h('input', { type: 'range', min, max, step, value: opt[key], 'aria-label': label, oninput: e => { opt[key] = +e.target.value; val.textContent = opt[key].toFixed(2); } }), val); };
    const nb = h('div', { id: 'paint3d-bar', class: 'sculpt-bar p3-bar', role: 'toolbar', 'aria-label': 'Surface paint brushes' }, h('b', { class: 'sc-title' }, 'Surface paint'),
      h('div', { class: 'sc-brushes' }, BRUSHES.map(([k, l, t], i) => h('button', { type: 'button', class: 'tool mini' + (opt.brush === k ? ' on' : ''), 'aria-pressed': String(opt.brush === k), title: t + ' (' + (i + 1) + ')', onclick: () => { opt.brush = k; pickSticker(); bar(true); } }, l))),
      h('label', { class: 'sc-sl' }, h('span', null, 'Colour'), h('input', { type: 'color', value: opt.color, 'aria-label': 'Paint colour', oninput: e => { opt.color = e.target.value; } })),
      sl('Size', 'size', .02, 3, .01), sl('Strength', 'strength', .05, 1, .05), sl('Soft edge', 'soft', 0, 1, .05),
      h('button', { type: 'button', class: 'tool mini', title: 'Remove all paint from this object', onclick: clearAll }, 'Clear paint'),
      h('button', { type: 'button', class: 'tool mini primary', title: 'Finish painting (Esc)', onclick: () => stop() }, 'Done'));
    if (b) b.replaceWith(nb); else vp.append(nb); }
  async function clearAll() { if (!S) return; if (!await ctx.confirm('Take all the paint off this object?', { title: 'Clear paint', ok: 'Clear' })) return; S.stroke = { before: snapAll() };
    S.parts.forEach(p => { p.g.drawImage(p.orig, 0, 0); p.gg.fillStyle = '#000'; p.gg.fillRect(0, 0, SIZE, SIZE); p.tex.needsUpdate = true; if (p.gtex) p.gtex.needsUpdate = true; p.dirty = true; }); strokeEnd(); }

  ctx.paint3d = { start, stop, get active() { return !!S; }, opt };
}
