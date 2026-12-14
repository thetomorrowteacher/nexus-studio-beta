// Nexus Studio — background removal for pictures with MediaPipe (Apache-2.0), the same library and model quick.js uses for video.
// NOT ENABLED. imagetools.js loads this file only when its SMART_ENGINE constant is 'mediapipe'; nothing else imports it.
// Same contract as imagetools.smartMask: (canvas, onProgress) -> Uint8ClampedArray of alpha (0–255), one value per pixel of the canvas.
// Limits to know before switching: the selfie model finds people. For pictures with no person the mask is mostly empty, and this
// function says so by throwing { code: 'no-subject' } so the caller can keep its colour-based removal instead. Download is about 1 MB
// of model plus the vision runtime (against about 40 MB for the current library).
const VISION = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.21';
const SEG_MODEL = 'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite';
let seg = null, loading = null;
async function load(onProgress) {
  if (seg) return seg;
  if (!loading) loading = (async () => {
    onProgress && onProgress('fetch', .1);
    const M = await import(VISION + '/vision_bundle.mjs'), fs = await M.FilesetResolver.forVisionTasks(VISION + '/wasm');
    onProgress && onProgress('fetch', .6);
    const make = delegate => M.ImageSegmenter.createFromOptions(fs, { baseOptions: { modelAssetPath: SEG_MODEL, delegate }, runningMode: 'IMAGE', outputConfidenceMasks: true, outputCategoryMask: false });
    try { seg = await make('GPU'); } catch (e) { seg = await make('CPU'); }
    return seg;
  })().catch(e => { loading = null; throw e; });
  return loading;
}
export async function smartMaskMP(canvas, onProgress, opt = {}) {
  const s = await load(onProgress); onProgress && onProgress('compute', .8);
  const W = canvas.width, H = canvas.height, cut = opt.cut ?? .5, soft = opt.soft ?? .16, lo = cut - soft / 2, hi = cut + soft / 2 + 1e-4;
  const res = s.segment(canvas);
  try {
    const m = res.confidenceMasks && res.confidenceMasks[0]; if (!m) throw Object.assign(new Error('no mask'), { code: 'no-subject' });
    const a = m.getAsFloat32Array(), mw = m.width, mh = m.height;
    // the mask is smaller than the picture: draw it once and let the canvas scale it smoothly
    const small = document.createElement('canvas'); small.width = mw; small.height = mh; const sg = small.getContext('2d'), im = sg.createImageData(mw, mh); let kept = 0;
    for (let p = 0; p < a.length; p++) { const v = Math.max(0, Math.min(1, (a[p] - lo) / (hi - lo))); if (v > .5) kept++; im.data[p * 4 + 3] = v * 255; }
    if (kept < a.length * .01) throw Object.assign(new Error('no person found'), { code: 'no-subject' });
    sg.putImageData(im, 0, 0);
    const big = document.createElement('canvas'); big.width = W; big.height = H; const bg = big.getContext('2d', { willReadFrequently: true }); bg.imageSmoothingEnabled = true; bg.imageSmoothingQuality = 'high'; bg.drawImage(small, 0, 0, W, H);
    const d = bg.getImageData(0, 0, W, H).data, out = new Uint8ClampedArray(W * H); for (let p = 0; p < out.length; p++) out[p] = d[p * 4 + 3];
    onProgress && onProgress('compute', 1); return out;
  } finally { try { res.close && res.close(); } catch (e) { /* fine */ } }
}
