// The conversation partner: a small language model in a background worker,
// entirely on the device. What the learner says never leaves the phone.
// Model: LFM2.5 1.2B by Liquid AI (LFM Open License v1.0), downloaded once from
// Hugging Face when the learner asks for it, then kept in the browser's cache.
// Runtime: Transformers.js + ONNX Runtime Web, served from this site (vendor/).
import { AutoTokenizer, AutoModelForCausalLM, TextStreamer, InterruptableStoppingCriteria, env } from './vendor/transformers.min.js';

// (Compared with four others, see test/model-check/.)
const MODELS = { full: 'LiquidAI/LFM2.5-1.2B-Instruct-ONNX' };
const here = (f) => new URL(`./vendor/${f}`, import.meta.url).href;
env.allowLocalModels = false;
env.useBrowserCache = true;
env.backends.onnx.wasm.wasmPaths = { mjs: here('ort-wasm-simd-threaded.asyncify.mjs'), wasm: here('ort-wasm-simd-threaded.asyncify.wasm') };
env.backends.onnx.wasm.numThreads = 1;
env.backends.onnx.wasm.proxy = false;

/** The graphics chip, or null: the processor alone takes half a minute per answer. */
async function backend() {
  try {
    const a = await navigator.gpu?.requestAdapter({ powerPreference: 'high-performance' });
    if (a) return { device: 'webgpu', dtype: a.features.has('shader-f16') ? 'q4f16' : 'q4' };
  } catch { /* no WebGPU */ }
  return null;
}

let engine = null; // { size, tokenizer, model, device }
let loading = null;
const stopper = new InterruptableStoppingCriteria();

async function load(size) {
  if (engine?.size === size) return engine;
  if (loading) { await loading.catch(() => {}); if (engine?.size === size) return engine; }
  loading = (async () => {
    if (engine) { await engine.model.dispose?.(); engine = null; }
    const id = MODELS[size];
    const where = await backend();
    if (!where) throw new Error('no graphics chip');
    const files = new Map();
    let last = 0;
    const progress_callback = (p) => {
      if (p.status !== 'progress' || !p.file) return;
      files.set(p.file, [p.loaded || 0, p.total || 0]);
      const now = Date.now();
      if (now - last < 200) return;
      last = now;
      let loaded = 0;
      let total = 0;
      for (const [l, t] of files.values()) { loaded += l; total += t; }
      postMessage({ type: 'progress', loaded, total });
    };
    const tokenizer = await AutoTokenizer.from_pretrained(id, { progress_callback });
    const model = await AutoModelForCausalLM.from_pretrained(id, { ...where, progress_callback });
    engine = { size, tokenizer, model, device: where.device };
    postMessage({ type: 'ready', size, device: where.device });
    return engine;
  })();
  try { return await loading; } finally { loading = null; }
}

async function run({ id, size, messages, max = 60, greedy = false }) {
  const { tokenizer, model } = await load(size);
  stopper.reset();
  const inputs = tokenizer.apply_chat_template(messages, { add_generation_prompt: true, return_dict: true });
  let text = '';
  const streamer = new TextStreamer(tokenizer, { skip_prompt: true, skip_special_tokens: true, callback_function: (t) => { text += t; postMessage({ type: 'text', id, text }); } });
  await model.generate({
    ...inputs, max_new_tokens: max, streamer, stopping_criteria: stopper,
    ...(greedy ? { do_sample: false } : { do_sample: true, temperature: 0.4, top_k: 40, repetition_penalty: 1.08 }),
  });
  postMessage({ type: 'result', id, text: text.trim() });
}

// One thing at a time; "stop" goes straight through.
let queue = Promise.resolve();
self.addEventListener('message', (e) => {
  const m = e.data || {};
  if (m.type === 'stop') { stopper.interrupt(); return; }
  if (!MODELS[m.size]) return;
  queue = queue.then(() => (m.type === 'load' ? load(m.size) : m.type === 'run' ? run(m) : null))
    .catch((err) => { postMessage({ type: 'error', id: m.id, message: String(err?.message || err).slice(0, 300) }); });
});
