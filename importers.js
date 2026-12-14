// Imports almost any 3D file format into the world. Loaders are fetched lazily the first time a format is used.
import * as THREE from 'three';

const L = n => import(`three/addons/loaders/${n}.js`);
export const MODEL_EXT = ['glb', 'gltf', 'obj', 'fbx', 'stl', 'ply', 'dae', '3ds', '3mf', 'amf', 'usdz', 'wrl', 'vtk', 'pcd', 'xyz', 'lwo', 'vox', 'svg', 'kmz'];
export const IMAGE_EXT = ['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp'];
const SIDE_EXT = ['bin', 'mtl', 'tga', 'dds', 'hdr', 'ktx2', 'webp', 'jpg', 'jpeg', 'png', 'bmp', 'gif', 'tif', 'tiff'];
const ext = f => (f.name.split('.').pop() || '').toLowerCase();
const stem = f => f.name.replace(/\.[^.]+$/, '');
const std = (c = 0xb8c4d6, o = {}) => new THREE.MeshStandardMaterial({ color: c, metalness: .15, roughness: .55, ...o });

export async function importFiles(fileList, ctx) {
  const files = [...fileList]; if (!files.length) return;
  // companion files (textures, .bin, .mtl) are resolved by file name
  const blobMap = new Map(), fileMap = new Map(); files.forEach(f => { blobMap.set(f.name.toLowerCase(), URL.createObjectURL(f)); fileMap.set(f.name.toLowerCase(), f); });
  const manager = new THREE.LoadingManager();
  manager.setURLModifier(u => {
    if (/^(data|blob):/.test(u)) return u;
    const b = decodeURIComponent(u.split('?')[0].split('#')[0].split(/[\\/]/).pop()).toLowerCase(); return blobMap.get(b) || u;
  });
  const project = files.find(f => /\.json$/i.test(f.name));
  if (project && files.length === 1) { try { await ctx.loadProject(JSON.parse(await project.text())); } catch (e) { ctx.toast('Not a Nexus project file: ' + e.message, { err: true }); } return; }
  const models = files.filter(f => MODEL_EXT.includes(ext(f)));
  const images = files.filter(f => IMAGE_EXT.includes(ext(f)));
  // images are textures for a model when a model is also dropped; otherwise they become picture frames
  const pics = models.length ? [] : images;
  const unknown = files.filter(f => ![...MODEL_EXT, ...SIDE_EXT, 'json'].includes(ext(f)));
  if (unknown.length) ctx.toast(`Can't read .${[...new Set(unknown.map(ext))].join(', .')} directly. Convert it to GLB (Blender, or any online converter) and drop it in.`, { err: true, ms: 8000 });
  if (!models.length && !pics.length && !unknown.length) ctx.toast('Drop a 3D model (glb, obj, fbx, stl, …) or an image.', { err: true });
  for (const f of models) {
    ctx.toast(`Importing ${f.name}…`);
    try {
      const r = await H[ext(f)](f, manager, fileMap);
      if (!r || !r.object) throw new Error('nothing found in the file');
      const o = ctx.addImported(r.object, r.animations || [], stem(f), { file: f.name });
      ctx.toast(`Imported “${o.name}”${r.animations?.length ? ` with ${r.animations.length} animation(s)` : ''}. Now colour it, move it or script it.`);
    } catch (e) {
      console.error(e);
      const m = /DRACO/i.test(e.message || '') ? 'It uses Draco compression — re-export it without Draco.' : (e.message || String(e));
      ctx.toast(`Couldn't import ${f.name}: ${m}`, { err: true, ms: 9000 });
    }
  }
  for (const f of pics) {
    try { ctx.addImported(await picture(f), [], stem(f), { file: f.name, normalize: false }); } catch (e) { ctx.toast('Image failed: ' + e.message, { err: true }); }
  }
}

function picture(f) {
  return new Promise((res, rej) => {
    const url = URL.createObjectURL(f);
    new THREE.TextureLoader().load(url, t => {
      t.colorSpace = THREE.SRGBColorSpace; const a = t.image.width / t.image.height, h = 2;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(h * a, h), new THREE.MeshBasicMaterial({ map: t, side: THREE.DoubleSide, transparent: true }));
      m.position.y = h / 2 + .05; const g = new THREE.Group(); g.add(m); res(g);
    }, undefined, () => rej(new Error('bad image')));
  });
}
const meshFromGeo = (g, name) => {
  const hasCol = !!g.attributes.color; if (!g.attributes.normal) g.computeVertexNormals();
  return new THREE.Mesh(g, std(0xb8c4d6, { vertexColors: hasCol, side: THREE.DoubleSide }));
};
const points = g => new THREE.Points(g, new THREE.PointsMaterial({ size: .035, vertexColors: !!g.attributes.color, color: g.attributes.color ? 0xffffff : 0x25e4ff }));
const buf = f => f.arrayBuffer(); const txt = f => f.text();

const H = {
  async glb(f, m) {
    const { GLTFLoader } = await L('GLTFLoader'); const { MeshoptDecoder } = await import('three/addons/libs/meshopt_decoder.module.js');
    const l = new GLTFLoader(m); l.setMeshoptDecoder(MeshoptDecoder);
    const data = /\.gltf$/i.test(f.name) ? await txt(f) : await buf(f);
    // GLTFLoader decodes embedded textures with fetch(blob:) when createImageBitmap exists, which sandboxed pages may block; hide it while the parser is constructed so it uses <img> instead.
    const cib = window.createImageBitmap; window.createImageBitmap = undefined; let pr;
    try { pr = new Promise((res, rej) => l.parse(data, '', res, rej)); } finally { window.createImageBitmap = cib; }
    const g = await pr;
    return { object: g.scene, animations: g.animations };
  },
  async obj(f, m, files) {
    const { OBJLoader } = await L('OBJLoader'); const text = await txt(f); const l = new OBJLoader(m);
    const mtl = /^\s*mtllib\s+(.+)$/m.exec(text)?.[1]?.trim(); const mf = mtl && files.get(mtl.toLowerCase());
    if (mf) { const { MTLLoader } = await L('MTLLoader'); const mats = new MTLLoader(m).parse(await mf.text(), ''); mats.preload(); l.setMaterials(mats); }
    const o = l.parse(text); o.traverse(c => { if (c.isMesh && (!c.material || (!mf && !c.material.map))) c.material = std(); }); return { object: o };
  },
  async fbx(f, m) { const { FBXLoader } = await L('FBXLoader'); const o = new FBXLoader(m).parse(await buf(f), ''); return { object: o, animations: o.animations }; },
  async stl(f) { const { STLLoader } = await L('STLLoader'); const g = new STLLoader().parse(await buf(f)); g.computeVertexNormals(); return { object: meshFromGeo(g) }; },
  async ply(f) { const { PLYLoader } = await L('PLYLoader'); const g = new PLYLoader().parse(await buf(f)); return { object: g.index || g.attributes.normal ? meshFromGeo(g) : points(g) }; },
  async dae(f, m) { const { ColladaLoader } = await L('ColladaLoader'); const c = new ColladaLoader(m).parse(await txt(f), ''); return { object: c.scene, animations: c.animations || [] }; },
  async '3ds'(f, m) { const { TDSLoader } = await L('TDSLoader'); return { object: new TDSLoader(m).parse(await buf(f), '') }; },
  async '3mf'(f, m) { const { ThreeMFLoader } = await L('3MFLoader'); return { object: new ThreeMFLoader(m).parse(await buf(f)) }; },
  async amf(f, m) { const { AMFLoader } = await L('AMFLoader'); return { object: new AMFLoader(m).parse(await buf(f)) }; },
  async usdz(f, m) { const { USDZLoader } = await L('USDZLoader'); return { object: new USDZLoader(m).parse(await buf(f)) }; },
  async wrl(f, m) { const { VRMLLoader } = await L('VRMLLoader'); return { object: new VRMLLoader(m).parse(await txt(f), '') }; },
  async vtk(f) { const { VTKLoader } = await L('VTKLoader'); const g = new VTKLoader().parse(await buf(f)); return { object: g.index ? meshFromGeo(g) : points(g) }; },
  async pcd(f) { const { PCDLoader } = await L('PCDLoader'); const p = new PCDLoader().parse(await buf(f)); return { object: p }; },
  async xyz(f) { const { XYZLoader } = await L('XYZLoader'); const g = new XYZLoader().parse(await txt(f)); return { object: points(g) }; },
  async lwo(f, m) { const { LWOLoader } = await L('LWOLoader'); const r = new LWOLoader(m).parse(await buf(f), ''); const g = new THREE.Group(); r.meshes.forEach(x => g.add(x)); return { object: g }; },
  async vox(f) {
    const { VOXLoader, VOXMesh } = await L('VOXLoader'); const chunks = new VOXLoader().parse(await buf(f)); const g = new THREE.Group();
    chunks.forEach(c => { const mesh = new VOXMesh(c); mesh.scale.setScalar(.1); g.add(mesh); }); return { object: g };
  },
  async kmz(f, m) { const { KMZLoader } = await L('KMZLoader'); const r = new KMZLoader(m).parse(await buf(f)); return { object: r.scene || r }; },
  async svg(f) {
    const { SVGLoader } = await L('SVGLoader'); const data = new SVGLoader().parse(await txt(f)); const g = new THREE.Group();
    data.paths.forEach(p => { const col = p.color || new THREE.Color(0x25e4ff); SVGLoader.createShapes(p).forEach(s => {
      const geo = new THREE.ExtrudeGeometry(s, { depth: 14, bevelEnabled: false }); g.add(new THREE.Mesh(geo, std(col, { side: THREE.DoubleSide }))); }); });
    const wrap = new THREE.Group(); g.scale.set(.02, -.02, .02); wrap.add(g); return { object: wrap };
  },
};
H.gltf = H.glb;
