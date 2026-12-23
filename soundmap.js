// What the learner's ear and mouth can do, sound by sound (this device only),
// and the hint shown under "Say it" when a known mix-up is heard.
import { h } from './dom.js';
import { scoreSpeech } from './score.js';
import { lexicon, pronOf } from './lexicon.js';
import { diagnose, learn, level, weakest } from './sounds-engine.js';

const STORE = 'si.sounds.v1';
export function loadMap() {
  try { const p = JSON.parse(localStorage.getItem(STORE) || '{}'); return p && typeof p.s === 'object' && p.s ? p : { s: {} }; } catch { return { s: {} }; }
}
function save(p) { try { localStorage.setItem(STORE, JSON.stringify(p)); } catch { /* private mode */ } }
/** kind: 'ear' | 'say' */
export function observe(id, kind, value, weight) {
  const p = loadMap();
  const r = p.s[id] || {};
  r[kind] = learn(r[kind], value, weight);
  p.s[id] = r;
  save(p);
}
export function setStars(id, n) { const p = loadMap(); const r = p.s[id] || {}; r.stars = Math.max(r.stars || 0, n); p.s[id] = r; save(p); }
export { level, weakest };

let course = null;
export function loadSounds() {
  course ||= fetch('sounds.json').then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json(); }).then((d) => { d.byId = new Map(d.sounds.map((s) => [s.id, s])); return d; }).catch((e) => { course = null; throw e; });
  return course;
}
export const openLesson = (id) => document.dispatchEvent(new CustomEvent('dl:lesson', { detail: { id } }));

/** After each "Say it": learn from it, and explain a clear mix-up. */
async function onSaid(e) {
  const { target, heard, mini } = e.detail || {};
  if (!target || !heard) return;
  const btn = e.target;
  const holder = btn.closest('.sayrow') || btn;
  holder.parentElement?.querySelector(':scope > .sihint')?.remove();
  let map;
  let d;
  try { [map, d] = await Promise.all([lexicon(), loadSounds()]); } catch { return; }
  const words = scoreSpeech(target, heard).words;
  const { wrong, right } = diagnose(words, (w) => pronOf(w, map));
  // The recogniser guesses from context in a sentence: a right word there is
  // weaker proof than a word said alone. A mix-up is always a strong sign.
  const w = words.length === 1 ? 0.25 : 0.1;
  for (const id of right) observe(id, 'say', 1, w);
  for (const id of new Set(wrong.map((x) => x.sound))) observe(id, 'say', 0, 0.3);
  if (mini || !wrong.length || !btn.isConnected) return;
  const seen = new Set();
  const list = wrong.filter((x) => !seen.has(x.sound) && seen.add(x.sound)).slice(0, 2);
  holder.after(h('div', { class: 'sihint', role: 'status' }, list.map((x) => {
    const s = d.byId.get(x.sound);
    return h('p', {}, h('b', { lang: 'fr' }, x.word), ' → we heard ', h('b', { lang: 'fr' }, x.heard), `. ${s.title}: it sounded like ${x.as}. `,
      new URLSearchParams(location.search).get('l') === x.sound ? 'Listen again, then retry.' : h('button', { type: 'button', class: 'link-btn', onclick: () => openLesson(x.sound) }, 'Work on this sound →'));
  })));
}
export function initSoundMap() { document.addEventListener('dl:said', onSaid); }
