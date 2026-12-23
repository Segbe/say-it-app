// The app's own small server (relay/index.js on Cloudflare): the free
// conversations and the better ear. Only the public site uses it. The voice
// leaves the phone only after a clear yes, and this choice can be changed.
import { h } from './dom.js';
import { get, set } from './settings.js';

// relay/ on Cloudflare; the same address is in the page's connect-src. Empty:
// no server, everything stays on the device.
const RELAY = 'https://say-it.dites-le.workers.dev';
export const online = () => Boolean(RELAY);

export async function relay(path, body, ms) {
  const res = await fetch(`${RELAY}${path}`, { method: 'POST', headers: { 'content-type': 'text/plain' }, credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(ms), body });
  const out = await res.json();
  if (!res.ok) throw new Error(String(out.error));
  return out;
}

// ---------------------------------------------------------------- the voice
let spentOn = ''; // the day the free allowance ran out
const today = () => new Date().toISOString().slice(0, 10);
/** 'net', 'phone', or null when never asked. */
export const voiceChoice = () => (online() ? get('voice') : 'phone');
/** Should this recording be sent? */
export const voiceOnline = () => voiceChoice() === 'net' && spentOn !== today() && navigator.onLine !== false;

/** Before the first recording: asks once. Resolves to false if the question is closed. */
export function chooseVoice() {
  if (voiceChoice()) return Promise.resolve(true);
  return new Promise((resolve) => {
    const d = h('dialog', { class: 'voicebox', 'aria-labelledby': 'voice-t' });
    const pick = (v) => { set('voice', v); d.close(); };
    d.append(h('h2', { id: 'voice-t' }, 'Who should listen?'),
      h('p', {}, 'The online listener is a much bigger model: it usually understands an accent better.'),
      h('button', { type: 'button', class: 'vopt main', onclick: () => pick('net') }, h('strong', {}, 'Online'), h('span', {}, 'Your recording is sent to Cloudflare, turned into text, then deleted. It isn’t used to train an AI.')),
      h('button', { type: 'button', class: 'vopt', onclick: () => pick('phone') }, h('strong', {}, 'On my device'), h('span', {}, 'Your voice never leaves it. Less accurate, and 77 MB to download once.')),
      h('p', { class: 'note' }, 'You can change your mind in Settings.'));
    d.addEventListener('close', () => { d.remove(); resolve(Boolean(voiceChoice())); });
    document.body.append(d);
    d.showModal();
  });
}

/** 16 kHz samples → a WAV file, in base64. */
function wav(x) {
  const v = new DataView(new ArrayBuffer(44 + x.length * 2));
  const word = (at, t) => { for (let i = 0; i < 4; i++) v.setUint8(at + i, t.charCodeAt(i)); };
  word(0, 'RIFF'); v.setUint32(4, 36 + x.length * 2, true); word(8, 'WAVE'); word(12, 'fmt ');
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, 16000, true); v.setUint32(28, 32000, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  word(36, 'data'); v.setUint32(40, x.length * 2, true);
  for (let i = 0; i < x.length; i++) v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, x[i])) * 32767, true);
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result.slice(r.result.indexOf(',') + 1));
    r.onerror = () => reject(new Error('wav'));
    r.readAsDataURL(new Blob([v]));
  });
}
/** What was said, heard online. */
export async function hearOnline(samples) {
  try {
    return String((await relay('/hear', await wav(samples), 12000)).text || '');
  } catch (e) {
    if (e.message === 'daily limit') spentOn = today();
    throw e;
  }
}
