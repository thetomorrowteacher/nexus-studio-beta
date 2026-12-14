// WebXR: immersive VR and AR sessions. Controller rays click objects; thumbsticks walk the player.
// Needs a headset / AR-capable browser — buttons stay hidden elsewhere.
import * as THREE from 'three';

export function initXR(ctx) {
  const { $, renderer, rig, scene, bus } = ctx;
  if (!navigator.xr) return;
  const rt = ctx.rt.RT; let session = null, mode = null; const ctrls = [];
  const raycaster = new THREE.Raycaster(); const m4 = new THREE.Matrix4();

  function setupControllers() {
    for (let i = 0; i < 2; i++) {
      const c = renderer.xr.getController(i); const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 0, -4)]), new THREE.LineBasicMaterial({ color: 0x25e4ff }));
      c.add(line); c.addEventListener('selectstart', () => {
        m4.identity().extractRotation(c.matrixWorld); raycaster.ray.origin.setFromMatrixPosition(c.matrixWorld); raycaster.ray.direction.set(0, 0, -1).applyMatrix4(m4);
        const hit = raycaster.intersectObjects(ctx.world.children, true).find(h => h.object.visible && !h.object.isLight);
        if (hit) { let n = hit.object; while (n.parent && n.parent !== ctx.world) n = n.parent; if (n.parent === ctx.world) { if (ctx.playing) ctx.rt.click(n); else ctx.select(n); } }
        else if (rt.dialogOpen) { const b = $('dlg-btns').querySelector('button'); if (b) b.click(); }
      });
      rig.add(c); ctrls.push(c);
    }
  }

  async function enter(kind) {
    const m = kind === 'vr' ? 'immersive-vr' : 'immersive-ar';
    try {
      const s = await navigator.xr.requestSession(m, { optionalFeatures: ['local-floor', 'bounded-floor', 'hand-tracking'] });
      session = s; mode = kind; if (!ctrls.length) setupControllers();
      renderer.xr.setReferenceSpaceType('local-floor'); await renderer.xr.setSession(s);
      ctx.controls.enabled = false; if (kind === 'ar') { scene.background = null; scene.fog = null; ctx.grid.visible = false; }
      rt.xr = { x: 0, z: 0, yaw: 0 }; ctx.startPlay(); ctx.rt.setCamMode('orbit'); ctx.controls.enabled = false;
      const p = rt.player; rig.position.set(p ? p.position.x : 0, p ? p.position.y : 0, p ? p.position.z : 3); if (p) p.visible = false;
      s.addEventListener('end', () => { session = null; rt.xr = null; rig.position.set(0, 0, 0); rig.rotation.set(0, 0, 0); ctx.applySettings(); ctx.stopPlay(); ctx.toast('Left ' + kind.toUpperCase()); });
    } catch (e) { ctx.toast(`Couldn't start ${kind.toUpperCase()}: ${e.message}. This page may need to be opened directly in the headset browser.`, { err: true, ms: 7000 }); }
  }
  for (const k of ['vr', 'ar']) {
    const mode = k === 'vr' ? 'immersive-vr' : 'immersive-ar';
    navigator.xr.isSessionSupported(mode).then(ok => { if (ok) { $('btn-' + k).hidden = false; $('btn-' + k).onclick = () => enter(k); } }).catch(() => { });
  }
  const head = new THREE.Vector3();
  bus.on('frame', () => {
    if (!session || !rt.xr) return;
    let ax = 0, az = 0;
    for (const src of session.inputSources) { const g = src.gamepad; if (!g || !g.axes) continue; const x = g.axes[2] ?? 0, y = g.axes[3] ?? 0; if (Math.abs(x) > .15 || Math.abs(y) > .15) { ax = x; az = -y; } }
    ctx.camera.getWorldDirection(head); rt.xr.yaw = Math.atan2(head.x, head.z) + Math.PI; rt.xr.x = ax; rt.xr.z = az;
    if (rt.player) rig.position.set(rt.player.position.x, rt.player.position.y, rt.player.position.z);
  });
}
