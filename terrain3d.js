// Nexus Studio — the world map raised into 3D land. The flat map becomes a heightfield: regions are land and the rest is
// sea, mountain stamps push up peaks, water stamps sink lakes, forests grow little trees and castles, ruins and camps
// stand as small models. Pins stand as glowing beacons. A route becomes a journey trail: a light travels from pin to pin
// with the camera following, and at each stop a card shows the place and the entry linked to it. Nothing is stored beyond
// lore.map.relief (height) and lore.map.sea (sea level); everything is rebuilt from the 2D map each time.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { h } from './ui.js';
import { gfx, pipeline } from './gfx.js';

const GX = 160, GY = 102, SIZE = 10;   // grid cells and world width; height is SIZE * 768/1200
const inPoly = (x, y, pts) => { let o = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const [xi, yi] = pts[i], [xj, yj] = pts[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) o = !o; } return o; };
const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
function noise(x, y) { const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1); return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v; }
const fbm = (x, y) => noise(x, y) * .5 + noise(x * 2.1, y * 2.1) * .25 + noise(x * 4.3, y * 4.3) * .125;

export function initTerrain(ctx) {
  let open = null;
  // heights in 0..1 world units over a GX x GY grid, from the map's regions and stamps
  function heights(L, relief) { const m = L.map || {}, regions = (m.regions || []).filter(r => Array.isArray(r.pts) && r.pts.length > 2), stamps = m.stamps || [], hasLand = regions.length > 0;
    const land = new Float32Array(GX * GY);
    for (let j = 0; j < GY; j++) for (let i = 0; i < GX; i++) { const x = i / (GX - 1), y = j / (GY - 1); land[j * GX + i] = hasLand ? (regions.some(r => inPoly(x, y, r.pts)) ? 1 : 0) : 1; }
    for (let pass = 0; pass < 4; pass++) { const t = land.slice(); for (let j = 1; j < GY - 1; j++) for (let i = 1; i < GX - 1; i++) { const k = j * GX + i; land[k] = (t[k] * 4 + t[k - 1] + t[k + 1] + t[k - GX] + t[k + GX]) / 8; } }
    const hgt = new Float32Array(GX * GY);
    for (let j = 0; j < GY; j++) for (let i = 0; i < GX; i++) { const k = j * GX + i, x = i / (GX - 1), y = j / (GY - 1), edge = hasLand ? 1 : Math.min(1, Math.min(x, 1 - x, y, 1 - y) * 8);
      hgt[k] = (land[k] * edge) * (.12 + fbm(x * 6, y * 6) * .14) - (1 - land[k] * edge) * .08; }
    stamps.forEach(s => { const sc = s.s || 1, cx = s.x * (GX - 1), cy = s.y * (GY - 1);
      const add = (amp, rad, sink) => { const r = rad * GX, r2 = r * r * 2; for (let j = Math.max(0, Math.floor(cy - r * 3)); j < Math.min(GY, cy + r * 3); j++) for (let i = Math.max(0, Math.floor(cx - r * 3)); i < Math.min(GX, cx + r * 3); i++) { const d2 = (i - cx) ** 2 + (j - cy) ** 2, f = Math.exp(-d2 / r2); const k = j * GX + i; if (sink) hgt[k] = hgt[k] * (1 - f) + (-.08) * f; else hgt[k] += amp * f * (.75 + fbm(i * .3, j * .3) * .5); } };
      if (s.kind === 'mountain') { add(.26 * sc, .032 * sc); add(.14 * sc, .02 * sc); }
      else if (s.kind === 'water') add(0, .03 * sc, true);
      else if (s.kind === 'forest') add(.04 * sc, .03 * sc);
      else add(.05 * sc, .02 * sc); });
    const rel = relief || 1; for (let k = 0; k < hgt.length; k++) hgt[k] *= rel; return { hgt, land }; }
  const sample = (hgt, x, y) => { const fx = Math.max(0, Math.min(GX - 1.001, x * (GX - 1))), fy = Math.max(0, Math.min(GY - 1.001, y * (GY - 1))), i = Math.floor(fx), j = Math.floor(fy), u = fx - i, v = fy - j, k = j * GX + i;
    return (hgt[k] * (1 - u) + hgt[k + 1] * u) * (1 - v) + (hgt[k + GX] * (1 - u) + hgt[k + GX + 1] * u) * v; };

  async function texture(L) { const W = 1200, H = 768, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d'), d = ctx.worldMap && ctx.worldMap.draw, m = L.map || {}, style = m.style || 'parchment';
    const img = L._mapImg ? await new Promise(res => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = L._mapImg; }) : null;
    if (img) g.drawImage(img, 0, 0, W, H); else if (d) d.ground(g, W, H, style); else { g.fillStyle = '#5a7d4a'; g.fillRect(0, 0, W, H); }
    if (d) { (m.regions || []).forEach(r => d.region(g, r, W, H, style)); const f = ctx.genre && ctx.genre.suggest && ctx.genre.suggest() ? ctx.genre.suggest().font : 'Georgia, serif'; (m.regions || []).forEach(r => d.curvedLabel(g, r, W, H, style, f)); }
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }

  async function show(goApi) { const L = ctx.project && ctx.project.lore; if (!L || !L.map) return ctx.toast('Make a map first: paint some land or stamp a mountain.'); if (open) return;
    const m = L.map, calm = matchMedia('(prefers-reduced-motion: reduce)').matches, D = SIZE * 768 / 1200;
    const pinVisible = p => !p.era || !m.era || p.era === m.era, pins = (L.pins || []).filter(pinVisible), routes = (L.routes || []).filter(r => (r.pins || []).filter(id => pins.some(p => p.id === id)).length >= 2);
    const cv = h('canvas', { class: 't3-cv', tabindex: 0, 'aria-label': '3D view of the world map. Drag to turn, scroll to zoom.' }), card = h('div', { class: 't3-card', role: 'status', 'aria-live': 'polite', hidden: true });
    const routeSel = h('select', { 'aria-label': 'Journey route' }, routes.length ? routes.map(r => h('option', { value: r.id }, r.name || 'Route')) : h('option', { value: '' }, 'No routes yet'));
    const playB = h('button', { type: 'button', class: 'primary', disabled: !routes.length || null }, '▶ Play journey'), prevB = h('button', { type: 'button', 'aria-label': 'Previous stop', disabled: !routes.length || null }, '‹'), nextB = h('button', { type: 'button', 'aria-label': 'Next stop', disabled: !routes.length || null }, '›');
    const relief = h('input', { type: 'range', min: .3, max: 2.5, step: .1, value: m.relief || 1, 'aria-label': 'Height of the land' }), spin = h('input', { type: 'checkbox', checked: !calm || null }), shotB = h('button', { type: 'button' }, 'Save picture'), closeB = h('button', { type: 'button', 'aria-label': 'Close 3D view' }, '×');
    const wrap = h('div', { class: 't3', role: 'dialog', 'aria-modal': 'true', 'aria-label': '3D world' },
      h('header', { class: 't3-bar' }, h('b', null, (L.worldName || 'My world') + ' in 3D'), h('label', { class: 't3-f' }, 'Height', relief), h('label', { class: 't3-f' }, spin, 'Slow turn'),
        h('span', { class: 'st-spacer' }), routes.length ? null : h('span', { class: 'hint' }, 'Add a route with two or more pins to take a journey.'), h('label', { class: 't3-f' }, 'Journey', routeSel), prevB, playB, nextB, shotB, closeB), cv, card);
    document.body.append(wrap); open = wrap;
    const renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true, preserveDrawingBuffer: true }); renderer.setPixelRatio(gfx.pixelRatio()); renderer.outputColorSpace = THREE.SRGBColorSpace;
    const scene = new THREE.Scene(), sky = m.style === 'painted' ? 0x9fd0ea : 0xd9c9a3; scene.background = new THREE.Color(sky); scene.fog = new THREE.Fog(sky, 14, 30);
    const cam = new THREE.PerspectiveCamera(45, 1, .05, 100); cam.position.set(0, 7, 8.5); const ctl = new OrbitControls(cam, cv); ctl.enableDamping = true; ctl.target.set(0, 0, 0); ctl.maxPolarAngle = 1.45; ctl.minDistance = 1.5; ctl.maxDistance = 22;
    scene.add(new THREE.HemisphereLight(0xffffff, 0x445533, 1.4)); const sun = new THREE.DirectionalLight(0xfff2d8, 2.2); sun.position.set(-5, 8, 4); scene.add(sun);
    const fx = pipeline(renderer, scene, cam, { look: 'world', toneMap: true }); { const e = fx.env('day'); if (e) { scene.environment = e; scene.environmentIntensity = .6; } }   // graphics tier (gfx.js)
    const tex = await texture(L); if (open !== wrap) { fx.dispose(); renderer.dispose(); return; }
    const world = new THREE.Group(); scene.add(world); let H = null;
    const P = (x, y, lift = 0) => new THREE.Vector3((x - .5) * SIZE, sample(H.hgt, x, y) * 3 + lift, (y - .5) * D);
    const sea = new THREE.Mesh(new THREE.PlaneGeometry(SIZE * 3, D * 3), new THREE.MeshStandardMaterial({ color: m.style === 'painted' ? 0x2d6a8a : 0x7fa3a8, transparent: true, opacity: .82, roughness: .25, metalness: .1 })); sea.rotation.x = -Math.PI / 2; sea.position.y = 0.005; scene.add(sea);
    function build() { world.clear(); H = heights(L, +relief.value); const geo = new THREE.PlaneGeometry(SIZE, D, GX - 1, GY - 1); geo.rotateX(-Math.PI / 2); const pos = geo.attributes.position;
      for (let k = 0; k < pos.count; k++) pos.setY(k, H.hgt[k] * 3); geo.computeVertexNormals();
      world.add(new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: tex, roughness: .92 })));
      const skirt = new THREE.Mesh(new THREE.BoxGeometry(SIZE, .3, D), new THREE.MeshStandardMaterial({ color: 0x3a2f22 })); skirt.position.y = -.4; world.add(skirt);
      const trunk = new THREE.MeshStandardMaterial({ color: 0x5b3a1e }), leaf = new THREE.MeshStandardMaterial({ color: 0x2f6b3a, roughness: .8 }), stone = new THREE.MeshStandardMaterial({ color: 0x9a9384, roughness: .9 }), roof = new THREE.MeshStandardMaterial({ color: 0x8a2b2b }), cloth = new THREE.MeshStandardMaterial({ color: 0xc9a46a });
      (m.stamps || []).forEach((s, n) => { const sc = (s.s || 1) * .9, at = P(s.x, s.y);
        if (s.kind === 'forest') for (let t = 0; t < 9; t++) { const a = t * 2.4 + n, r = .06 + (t % 3) * .09, x = s.x + Math.cos(a) * r * sc / SIZE * 1.4, y = s.y + Math.sin(a) * r * sc / D * 1.4, p = P(x, y), tr = new THREE.Group(), hh = .14 + hash(t, n) * .08;
          const tk = new THREE.Mesh(new THREE.CylinderGeometry(.012, .016, .05, 5), trunk); tk.position.y = .025; const cn = new THREE.Mesh(new THREE.ConeGeometry(.055, hh, 7), leaf); cn.position.y = .05 + hh / 2; tr.add(tk, cn); tr.position.copy(p); tr.scale.setScalar(sc); world.add(tr); }
        else if (s.kind === 'castle') { const g = new THREE.Group(), keep = new THREE.Mesh(new THREE.BoxGeometry(.16, .16, .16), stone); keep.position.y = .08; g.add(keep); [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([a, b]) => { const tw = new THREE.Mesh(new THREE.CylinderGeometry(.035, .035, .24, 8), stone); tw.position.set(a * .09, .12, b * .09); const rf = new THREE.Mesh(new THREE.ConeGeometry(.045, .08, 8), roof); rf.position.set(a * .09, .28, b * .09); g.add(tw, rf); }); g.position.copy(at); g.scale.setScalar(sc); world.add(g); }
        else if (s.kind === 'ruins') { const g = new THREE.Group(); for (let c = 0; c < 5; c++) { const hh = .05 + hash(c, n) * .12, col = new THREE.Mesh(new THREE.CylinderGeometry(.018, .02, hh, 6), stone); const a = c / 5 * Math.PI * 2; col.position.set(Math.cos(a) * .08, hh / 2, Math.sin(a) * .08); g.add(col); } g.position.copy(at); g.scale.setScalar(sc); world.add(g); }
        else if (s.kind === 'camp') { const g = new THREE.Group(), tent = new THREE.Mesh(new THREE.ConeGeometry(.07, .1, 4), cloth); tent.position.y = .05; const fire = new THREE.Mesh(new THREE.SphereGeometry(.015, 6, 6), new THREE.MeshBasicMaterial({ color: 0xffa23a })); fire.position.set(.09, .015, .02); g.add(tent, fire); g.position.copy(at); g.scale.setScalar(sc); world.add(g); } });
      pins.forEach(p => { const col = new THREE.Color(p.color || '#ffcc33'), at = P(p.x, p.y), g = new THREE.Group(); const beam = new THREE.Mesh(new THREE.CylinderGeometry(.008, .008, .5, 6), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: .55 })); beam.position.y = .25;
        const orb = new THREE.Mesh(new THREE.SphereGeometry(.045, 16, 12), new THREE.MeshBasicMaterial({ color: col })); orb.position.y = .52; g.add(beam, orb); g.position.copy(at); g.userData.pin = p; world.add(g);
        const lc = document.createElement('canvas'); lc.width = 256; lc.height = 64; const lg = lc.getContext('2d'); lg.font = '700 30px Geist, sans-serif'; lg.textAlign = 'center'; lg.textBaseline = 'middle'; lg.lineWidth = 6; lg.strokeStyle = 'rgba(0,0,0,.65)'; lg.strokeText(p.name || 'Pin', 128, 32); lg.fillStyle = '#fff'; lg.fillText(p.name || 'Pin', 128, 32);
        const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(lc), depthTest: false, transparent: true })); sp.scale.set(.8, .2, 1); sp.position.set(at.x, at.y + .7, at.z); world.add(sp); });
      trail(); }
    // the journey: a smooth path over the land through the route's pins
    let curve = null, stops = [], line = null, light = null, t = 0, playing = false, stop = -1, wait = 0;
    function trail() { const r = routes.find(x => x.id === routeSel.value); curve = null; stops = []; if (!r) return; const ps = (r.pins || []).map(id => pins.find(p => p.id === id)).filter(Boolean); if (ps.length < 2) return;
      const pts = []; ps.forEach((p, i) => { if (i) { const a = ps[i - 1]; for (let s = 1; s < 8; s++) { const f = s / 8, x = a.x + (p.x - a.x) * f, y = a.y + (p.y - a.y) * f; pts.push(P(x, y, .08)); } } stops.push(pts.length); pts.push(P(p.x, p.y, .08)); });
      curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal'); const col = new THREE.Color(r.color || '#ffd75e');
      line = new THREE.Mesh(new THREE.TubeGeometry(curve, pts.length * 6, .018, 6, false), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: .9 })); world.add(line);
      light = new THREE.Mesh(new THREE.SphereGeometry(.07, 16, 12), new THREE.MeshBasicMaterial({ color: 0xffffff })); const halo = new THREE.Mesh(new THREE.SphereGeometry(.13, 16, 12), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: .35 })); light.add(halo); world.add(light);
      stops = stops.map(i => i / (pts.length - 1)); t = 0; stop = -1; light.position.copy(curve.getPointAt(0)); }
    const entryOf = p => p.entry && L.entries.find(e => e.id === p.entry);
    function arrive(i) { stop = i; const r = routes.find(x => x.id === routeSel.value), p = pins.find(q => q.id === r.pins.filter(id => pins.some(pp => pp.id === id))[i]); if (!p) return; const e = entryOf(p), body = e ? String(e.body || '').replace(/\[\[([^\]\n]+)\]\]/g, '$1').replace(/\s+/g, ' ').slice(0, 220) : '';
      card.replaceChildren(h('small', null, 'Stop ' + (i + 1) + ' of ' + stops.length), h('h3', null, p.name || 'A place'), e ? h('p', null, h('b', null, e.name), body ? ' · ' + body + (String(e.body).length > 220 ? '…' : '') : '') : h('p', { class: 'hint' }, 'Link this pin to a place to tell its story here.'),
        e && goApi && goApi.go ? h('button', { type: 'button', onclick: () => { close(); goApi.go(e.id); } }, 'Open ' + e.name) : null); card.hidden = false; }
    function jump(i) { if (!curve) return; i = Math.max(0, Math.min(stops.length - 1, i)); playing = false; playB.textContent = '▶ Play journey'; t = stops[i]; light.position.copy(curve.getPointAt(t)); const p = light.position; ctl.target.copy(p); cam.position.set(p.x - 1.2, p.y + 1.6, p.z + 2); arrive(i); }
    playB.onclick = () => { if (!curve) return; if (calm) return jump(stop + 1 >= stops.length ? 0 : stop + 1); playing = !playing; if (playing && t >= 1) { t = 0; stop = -1; } if (playing && t === 0 && stop < 0) { arrive(0); wait = 1.6; } playB.textContent = playing ? '❚❚ Pause' : '▶ Play journey'; if (playing) spin.checked = false; };
    prevB.onclick = () => jump(stop <= 0 ? 0 : stop - 1); nextB.onclick = () => jump(stop + 1);
    routeSel.onchange = () => { playing = false; playB.textContent = '▶ Play journey'; card.hidden = true; build(); };
    relief.oninput = () => { m.relief = +relief.value; build(); }; relief.onchange = () => ctx.bus && ctx.bus.emit('changed');
    shotB.onclick = () => cv.toBlob(b => b && ctx.download(((L.worldName || 'world') + '-3d.png').replace(/[^\w.-]+/g, '-').toLowerCase(), b), 'image/png');
    build();
    const fit = () => { const w = wrap.clientWidth, hh = wrap.clientHeight - wrap.querySelector('.t3-bar').offsetHeight; renderer.setSize(w, hh, false); fx.setSize(w, hh); cv.style.width = w + 'px'; cv.style.height = hh + 'px'; cam.aspect = w / Math.max(1, hh); cam.updateProjectionMatrix(); };
    fit(); const ro = new ResizeObserver(fit); ro.observe(wrap);
    let last = performance.now(), raf = 0;
    const loop = now => { raf = requestAnimationFrame(loop); const dt = Math.min(.05, (now - last) / 1000); last = now; ctl.autoRotate = spin.checked && !playing; ctl.autoRotateSpeed = .6;
      if (playing && curve) { if (wait > 0) wait -= dt; else { const len = curve.getLength(), nt = Math.min(1, t + dt * 1.6 / len); const ns = stops.findIndex(s => s > t + 1e-6 && s <= nt + 1e-6); t = ns >= 0 ? stops[ns] : nt; if (ns >= 0) { arrive(ns); wait = 2.2; } if (t >= 1) { playing = false; playB.textContent = '▶ Play again'; } }
        const p = curve.getPointAt(t), ahead = curve.getPointAt(Math.min(1, t + .02)); light.position.copy(p); const dir = ahead.clone().sub(p).setY(0); if (dir.lengthSq() < 1e-6) dir.set(0, 0, -1); dir.normalize();
        ctl.target.lerp(p, .08); cam.position.lerp(new THREE.Vector3(p.x - dir.x * 1.8, p.y + 1.3, p.z - dir.z * 1.8), .04); }
      if (light) light.children[0].scale.setScalar(1 + Math.sin(now / 300) * .15); ctl.update(); fx.render(dt); };
    raf = requestAnimationFrame(loop);
    function close() { cancelAnimationFrame(raf); ro.disconnect(); fx.dispose(); ctl.dispose(); scene.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) { (Array.isArray(o.material) ? o.material : [o.material]).forEach(mt => { if (mt.map) mt.map.dispose(); mt.dispose(); }); } }); tex.dispose(); renderer.dispose(); wrap.remove(); open = null; document.removeEventListener('keydown', key, true); }
    const key = e => { if (!open) return; if (e.key === 'Escape') { e.stopPropagation(); close(); } else if (e.key === 'ArrowRight' && e.target.tagName !== 'INPUT') { e.preventDefault(); nextB.click(); } else if (e.key === 'ArrowLeft' && e.target.tagName !== 'INPUT') { e.preventDefault(); prevB.click(); } else if (e.key === ' ' && e.target === cv) { e.preventDefault(); playB.click(); } };
    document.addEventListener('keydown', key, true); closeB.onclick = close; cv.focus();
    return { close, jump, state: () => ({ stops: stops.length, stop, playing, t }) }; }

  let api = null;
  ctx.terrain = { open: async goApi => { api = await show(goApi); return api; }, get: () => api, heights };
}
