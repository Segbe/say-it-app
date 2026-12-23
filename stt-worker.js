// Speech-to-text in a background worker, entirely on the device.
// Model: Whisper Base (OpenAI, MIT licence), told to listen for French; 8-bit
// version from onnx-community (about 77 MB, downloaded once from Hugging
// Face, then kept in the browser's cache).
// Runtime: Transformers.js (Apache-2.0) + ONNX Runtime Web (MIT), served
// from this site (vendor/), never from a CDN.
// The audio never leaves this worker: it only receives samples and returns text.
import { pipeline, env } from './vendor/transformers.min.js';

const MODEL = 'onnx-community/whisper-base';
const here = (f) => new URL(`./vendor/${f}`, import.meta.url).href;

env.allowLocalModels = false;
env.useBrowserCache = true;
env.backends.onnx.wasm.wasmPaths = { mjs: here('ort-wasm-simd-threaded.asyncify.mjs'), wasm: here('ort-wasm-simd-threaded.asyncify.wasm') };
env.backends.onnx.wasm.numThreads = 1;
env.backends.onnx.wasm.proxy = false;

// Silence and noise make Whisper invent subtitles credits: never the learner's words.
const GHOST = /sous-titr|amara\.org|radio-canada|merci d'avoir regard|abonnez-vous/i;
const tidy = (t) => { const x = String(t || '').replace(/\[[^\]]*\]|\([^)]*\)|\*[^*]*\*/g, '').trim(); return GHOST.test(x) ? '' : x; };

let asr = null;
let loading = null;

function load() {
  if (loading) return loading;
  const files = new Map();
  let last = 0;
  loading = pipeline('automatic-speech-recognition', MODEL, {
    device: 'wasm',
    dtype: 'q8',
    progress_callback: (p) => {
      if (p.status !== 'progress' || !p.file) return;
      files.set(p.file, { loaded: p.loaded || 0, total: p.total || 0 });
      let loaded = 0;
      let total = 0;
      for (const f of files.values()) { loaded += f.loaded; total += f.total; }
      const now = Date.now();
      if (now - last > 150) { last = now; postMessage({ type: 'progress', loaded, total }); }
    },
  }).then((p) => { asr = p; postMessage({ type: 'ready' }); return p; })
    .catch((e) => { loading = null; postMessage({ type: 'error', message: String(e?.message || e) }); throw e; });
  return loading;
}

self.addEventListener('message', async (e) => {
  const m = e.data || {};
  if (m.type === 'load') { load().catch(() => {}); return; }
  if (m.type !== 'run' || !(m.audio instanceof Float32Array)) return;
  try {
    const p = asr || await load();
    const seconds = m.audio.length / 16000;
    // A few tokens per second of speech are plenty; it stops runaway repeats.
    const out = await p(m.audio, { language: 'french', task: 'transcribe', max_new_tokens: Math.min(160, Math.ceil(seconds * 9) + 12) });
    postMessage({ type: 'result', id: m.id, text: tidy(out?.text) });
  } catch (err) {
    postMessage({ type: 'error', id: m.id, message: String(err?.message || err) });
  }
});
