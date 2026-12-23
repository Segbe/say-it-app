// "Say it": a button next to every listen button. Tap, say the word or the
// sentence, and the button itself shows how close you were:
//
//   [🎙 Say it]  →  [● Listening…]  →  [Checking…]  →  [ 92  Excellent / “dessous” ]
//
// Tap again to retry. Speech recognition runs on the device (stt-worker.js:
// Whisper Base via Transformers.js); the recording never leaves the phone.
// The first use downloads the recogniser once; the button shows "Loading n%".
import { h } from './dom.js';
import { scoreSpeech, verdict } from './score.js';
import { stopAudio } from './audio.js';
import { scriptURL } from './trust.js';

const READY_KEY = 'si.stt.v1';
const supported = Boolean(globalThis.navigator?.mediaDevices?.getUserMedia && globalThis.MediaRecorder && globalThis.Worker && globalThis.WebAssembly && globalThis.OfflineAudioContext);

// ------------------------------------------------------------- worker
let worker = null;
let ready = false;
let nextId = 1;
const pending = new Map();
const progressListeners = new Set();
let loadPromise = null;

const wasReady = () => { try { return localStorage.getItem(READY_KEY) === '1'; } catch { return false; } };

function getWorker() {
  if (worker) return worker;
  worker = new Worker(scriptURL('./stt-worker.js'), { type: 'module', name: 'say-it' });
  worker.addEventListener('message', (e) => {
    const m = e.data || {};
    if (m.type === 'progress') for (const fn of progressListeners) fn(m.total ? m.loaded / m.total : 0);
    else if (m.type === 'ready') {
      ready = true;
      try { localStorage.setItem(READY_KEY, '1'); } catch { /* private mode */ }
    } else if (m.type === 'result' || m.type === 'error') {
      const p = pending.get(m.id);
      if (p) { pending.delete(m.id); if (m.type === 'result') p.resolve(m.text); else p.reject(new Error(m.message)); }
      else if (m.type === 'error' && !ready) for (const p2 of pending.values()) p2.reject(new Error(m.message));
    }
  });
  worker.addEventListener('error', () => {
    for (const p of pending.values()) p.reject(new Error('worker'));
    pending.clear();
    worker = null;
    loadPromise = null;
  });
  return worker;
}

/** Start loading the recogniser (download the first time, from cache after). */
function warmUp() {
  if (!loadPromise) {
    loadPromise = new Promise((resolve, reject) => {
      const w = getWorker();
      const onMsg = (e) => {
        if (e.data?.type === 'ready') { w.removeEventListener('message', onMsg); resolve(); }
        if (e.data?.type === 'error' && !ready) { w.removeEventListener('message', onMsg); loadPromise = null; reject(new Error(e.data.message)); }
      };
      w.addEventListener('message', onMsg);
      w.postMessage({ type: 'load' });
    });
  }
  return loadPromise;
}

function transcribe(audio) {
  const id = nextId++;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
    getWorker().postMessage({ type: 'run', id, audio }, [audio.buffer]);
  });
}

// Once the recogniser has been downloaded, get it ready quietly when the
// browser is idle, so the first "Say it" of the visit answers fast.
if (supported && wasReady() && !navigator.connection?.saveData) {
  const idle = window.requestIdleCallback || ((fn) => setTimeout(fn, 2500));
  idle(() => warmUp().catch(() => {}), { timeout: 8000 });
}

// ---------------------------------------------------------- recording
let active = null; // the button currently listening (only one at a time)

/**
 * Record until the speaker stops (0.8 s of silence after speech), or maxMs,
 * or stop() is called. Resolves to 16 kHz mono samples, or null if nothing
 * was said.
 */
function record({ maxMs, onLevel }) {
  let stopNow;
  const done = (async () => {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 } });
    const ctx = new AudioContext();
    const src = ctx.createMediaStreamSource(stream);
    const an = ctx.createAnalyser();
    an.fftSize = 1024;
    src.connect(an);
    const buf = new Float32Array(an.fftSize);
    const chunks = [];
    const rec = new MediaRecorder(stream);
    rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    const stopped = new Promise((r) => { rec.onstop = r; });
    rec.start();
    const t0 = performance.now();
    let floor = 0.01;
    let spoke = false;
    let lastVoice = 0;
    await new Promise((resolve) => {
      stopNow = resolve;
      const tick = () => {
        if (rec.state !== 'recording') return;
        an.getFloatTimeDomainData(buf);
        let sum = 0;
        for (const v of buf) sum += v * v;
        const rms = Math.sqrt(sum / buf.length);
        const t = performance.now() - t0;
        if (t < 250) floor = Math.max(floor, rms); // room noise at the start
        const voice = rms > Math.max(0.02, floor * 2.5);
        if (voice) { spoke = true; lastVoice = t; }
        onLevel?.(Math.min(1, rms * 8));
        if ((spoke && t - lastVoice > 800) || t > maxMs || (!spoke && t > 6000)) { resolve(); return; }
        setTimeout(tick, 50);
      };
      tick();
    });
    if (rec.state === 'recording') rec.stop();
    await stopped;
    stream.getTracks().forEach((tr) => tr.stop());
    await ctx.close().catch(() => {});
    if (!spoke) return null;
    // Decode and resample to 16 kHz mono, as the model expects.
    const blob = new Blob(chunks, { type: rec.mimeType });
    const decodeCtx = new AudioContext();
    const decoded = await decodeCtx.decodeAudioData(await blob.arrayBuffer());
    await decodeCtx.close().catch(() => {});
    const frames = Math.max(1, Math.ceil(decoded.duration * 16000));
    const off = new OfflineAudioContext(1, frames, 16000);
    const node = off.createBufferSource();
    node.buffer = decoded;
    node.connect(off.destination);
    node.start();
    const out = await off.startRendering();
    return trim(out.getChannelData(0));
  })();
  return { done, stop: () => stopNow?.() };
}

/** Cut the silence before and after the speech (keeps 0.2 s of margin). */
function trim(x) {
  const win = 320; // 20 ms
  let peak = 0;
  for (const v of x) peak = Math.max(peak, Math.abs(v));
  const thr = peak * 0.08;
  let a = 0;
  let b = x.length;
  for (let i = 0; i + win < x.length; i += win) { if (x.slice(i, i + win).some((v) => Math.abs(v) > thr)) { a = i; break; } }
  for (let i = x.length - win; i > 0; i -= win) { if (x.slice(i, i + win).some((v) => Math.abs(v) > thr)) { b = i + win; break; } }
  a = Math.max(0, a - 3200);
  b = Math.min(x.length, b + 3200);
  return x.slice(a, b);
}

// ------------------------------------------------------------ results
let live = null;
function announce(text) {
  if (!live) { live = h('p', { class: 'sr-only', 'aria-live': 'polite' }); document.body.append(live); }
  live.textContent = '';
  setTimeout(() => { live.textContent = text; }, 50);
}

const tier = (s) => (s >= 90 ? 'ex' : s >= 75 ? 'gr' : s >= 60 ? 'go' : s >= 40 ? 'al' : 're');

// Best score per text, for this visit: shown again if the card is re-opened.
const best = new Map();

/**
 * The "Say it" button for a word or sentence. mini: a small round button
 * (inside lists of verb forms), showing only the icon, then the score.
 */
export function sayIt(text, { mini = false } = {}) {
  const target = String(text).replace(/\*/g, '').trim();
  if (!supported || !target) return null;
  const label = h('span', { class: 'si-main' });
  const sub = h('span', { class: 'si-sub' });
  const b = h('button', { type: 'button', class: `sayit${mini ? ' mini' : ''}`, lang: 'fr' },
    h('span', { class: 'si-ic', 'aria-hidden': 'true' }), label, sub);
  let state = 'idle';
  let session = null;

  const paint = (st, main = '', small = '', aria = '') => {
    state = st;
    b.dataset.state = st;
    b.classList.remove('t-ex', 't-gr', 't-go', 't-al', 't-re');
    label.textContent = mini && !['result', 'confirm'].includes(st) ? '' : main;
    sub.textContent = mini ? '' : small;
    b.setAttribute('aria-label', aria || `${main} ${small}`.trim());
    b.title = aria || `${main} ${small}`.trim();
  };
  const idle = () => {
    const prev = best.get(target);
    if (prev != null) showScore(prev.score, prev.heard, false);
    else paint('idle', 'Say it', '', `Say it: “${target}”. Tap, then speak.`);
  };
  const showScore = (score, heard, speak = true) => {
    const word = verdict(score);
    paint('result', mini ? String(score) : `${score}`, heard ? `“${heard}”` : '', `${score} out of 100, ${word}. Heard: “${heard}”. Tap to try again.`);
    if (!mini) label.replaceChildren(h('b', {}, String(score)), ` ${word}`);
    b.classList.add(`t-${tier(score)}`);
    if (speak) announce(`${score}, ${word}. Heard: ${heard}`);
  };
  const fail = (msg, aria) => { paint('error', msg, '', aria || msg); b.dispatchEvent(new CustomEvent('dl:sayfail', { bubbles: true })); };

  async function go() {
    if (state === 'listening') { session?.stop(); return; }
    if (state === 'loading' || state === 'thinking') return;
    stopAudio();
    if (active && active !== api) active.cancel();
    active = api;
    try {
      if (!ready) {
        paint('loading', 'Loading', '', 'Loading the speech recogniser');
        const onP = (f) => { if (state === 'loading') { b.style.setProperty('--p', `${Math.round(f * 100)}%`); label.textContent = mini ? '' : `Loading ${Math.round(f * 100)}%`; } };
        progressListeners.add(onP);
        try { await warmUp(); } finally { progressListeners.delete(onP); b.style.removeProperty('--p'); }
      }
      const words = target.split(/\s+/).length;
      paint('listening', 'Listening…', 'tap to stop', `Listening. Say: “${target}”. Tap to stop.`);
      session = record({ maxMs: Math.min(15000, 2500 + words * 700), onLevel: (l) => b.style.setProperty('--lv', l.toFixed(2)) });
      const audio = await session.done;
      b.style.removeProperty('--lv');
      if (active !== api) return;
      if (!audio) { fail('No sound', 'Nothing heard. Check the microphone and tap to try again.'); return; }
      paint('thinking', 'Checking…', '', 'Checking your pronunciation');
      const heard = await transcribe(audio);
      if (active !== api) return;
      const r = scoreSpeech(target, heard);
      const prev = best.get(target);
      if (!prev || r.score >= prev.score) best.set(target, { score: r.score, heard });
      showScore(r.score, heard || '…');
      if (heard) b.dispatchEvent(new CustomEvent('dl:said', { bubbles: true, detail: { score: r.score, target, heard, mini } }));
    } catch (e) {
      b.style.removeProperty('--lv');
      if (e?.name === 'NotAllowedError' || e?.name === 'SecurityError') fail('Mic blocked', 'The microphone is blocked: allow it in the browser settings, then tap to try again.');
      else if (e?.name === 'NotFoundError') fail('No mic', 'No microphone found.');
      else fail('Retry', 'Something went wrong. Tap to try again.');
    } finally {
      if (active === api) active = null;
    }
  }
  const api = { cancel() { session?.stop(); if (['listening', 'thinking', 'loading'].includes(state)) idle(); } };
  b.addEventListener('click', go);
  idle();
  return b;
}

/** A listen button with its "Say it" next to it, as one unit. */
export function withSayIt(listenBtn, text, opts) {
  const s = sayIt(text, opts);
  return s ? h('span', { class: `sayrow${opts?.mini ? ' mini' : ''}` }, listenBtn, s) : listenBtn;
}

// ---------------------------------------------- for games (pictures.js)
/** True when this browser can record and recognise speech. */
export const canRecognise = () => supported;

/** Get the recogniser ready (download the first time); onProgress(0..1). */
export async function prepareRecognition(onProgress) {
  if (!supported) throw new Error('unsupported');
  if (ready) return;
  if (onProgress) progressListeners.add(onProgress);
  try { await warmUp(); } finally { if (onProgress) progressListeners.delete(onProgress); }
}

/** Another screen is shown: stop the microphone of a "Say it" button. */
export const stopListening = () => active?.cancel();

/**
 * Listen once: records until the speaker stops or maxMs, then transcribes.
 * Returns { done: Promise<string|null>, stop() } (null: nothing was said).
 */
export function hearOnce({ maxMs, onLevel, onThinking } = {}) {
  stopAudio();
  if (active) active.cancel();
  const s = record({ maxMs, onLevel });
  const done = s.done.then(async (audio) => {
    if (!audio) return null;
    onThinking?.();
    return transcribe(audio);
  });
  return { done, stop: s.stop };
}
