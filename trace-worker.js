// Nexus Studio — runs the tracer off the main thread so the page stays responsive while a big picture is traced.
import { traceData } from './tracecore.js';
self.onmessage = e => { const { id, data, w, h, opts } = e.data || {};
  try { const r = traceData(data, w, h, opts); self.postMessage({ id, r }); } catch (err) { self.postMessage({ id, err: String((err && err.message) || err) }); } };
