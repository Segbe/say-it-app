// Example sentences: recorded by real people (Tatoeba) or written (Wiktionary,
// Tatoeba, Wikipedia) and read by the device's voice; always labelled.
//  • sayButton(text): "listen" for an example sentence. It plays a human
//    recording of that exact sentence when Tatoeba has one, otherwise the
//    device's voice, and says which one it is.
//  • humanSentences(forms): sentences containing the word: real recordings
//    first, then written sentences from other open sources when needed,
//    with French translations, sources and voice credits.
import { h } from './dom.js';
import { api } from './api.js';
import { playUrl, speak } from './audio.js';
import { sayIt, withSayIt } from './sayit.js';

const https = (u) => { try { const x = new URL(u); return x.protocol === 'https:' ? x.href : ''; } catch { return ''; } };

// Human recordings of exact sentences, looked up once per sentence.
const recordings = new Map();
/** The Tatoeba recording of exactly this sentence, or null. */
export function findRecording(text) {
  if (!recordings.has(text)) {
    const p = api.sentenceAudio(text).catch(() => null);
    recordings.set(text, p);
    // No recording (or no network): ask again next time; the API keeps its own cache.
    p.then((r) => { if (!r) recordings.delete(text); });
  }
  return recordings.get(text);
}

/** Resolves with the promise's value, or with null after ms (the promise keeps going). */
export const within = (p, ms) => Promise.race([p, new Promise((r) => { setTimeout(() => r(null), ms); })]);

/**
 * Play a sentence: a real voice when there is one, else the device voice.
 * Sound starts within 1.2 s: if the recording isn't found by then (slow
 * network, Tatoeba down), the device voice plays now and the search goes on,
 * so the next tap gets the human voice. Returns the recording or null.
 */
export async function playSentence(text, btn = null) {
  btn?.classList.add('busy');
  const found = await within(findRecording(text), 1200);
  btn?.classList.remove('busy');
  if (found) playUrl(api.sentenceSources(found), btn);
  else speak(text, undefined, btn);
  return found;
}

export function sayButton(text) {
  const label = h('span', {}, 'listen');
  const b = h('button', { type: 'button', class: 'say', 'aria-label': 'Listen to the sentence' }, label);
  b.addEventListener('click', async () => {
    const found = await playSentence(text, b);
    label.textContent = found ? 'listen · human voice' : 'listen · device voice';
    b.title = found
      ? `Voice: ${found.audio.author} (${found.audio.license}), via Tatoeba`
      : 'No human recording of this sentence: your device’s voice';
  });
  return withSayIt(b, text);
}

/** Highlight the word (or idiom, with a ready-made regular expression). */
function highlight(text, forms, re = null) {
  if (!re) {
    const alts = forms.map((f) => f.replace(/[^\p{L}' -]/gu, '').replace(/'/g, "['’]")).filter(Boolean).sort((a, b) => b.length - a.length);
    if (!alts.length) return text;
    re = new RegExp(`(?<![\\p{L}])(${alts.join('|')})(?![\\p{L}])`, 'iu');
  }
  return text.split(re).map((part, i) => (i % 2 ? h('b', {}, part) : part));
}

/**
 * For idioms: a test that keeps real uses only ("spilled the beans", not "I ate
 * a piece of cake"), and the regular expression that highlights them.
 */
function idiomFilter(match, avoid) {
  const res = (match || []).map((m) => { try { return new RegExp(`(?<![\\p{L}])(?:${m})(?![\\p{L}])`, 'iu'); } catch { return null; } }).filter(Boolean);
  if (!res.length) return null;
  const bad = new Set(avoid || []);
  const hl = new RegExp(`(?<![\\p{L}])((?:${match.join(')|(?:')}))(?![\\p{L}])`, 'iu');
  return {
    hl,
    ok: (t) => res.some((re) => re.test(t)) && !String(t).toLowerCase().split(/[^\p{L}']+/u).some((w) => bad.has(w)),
  };
}

const plainKey = (t) => String(t).toLowerCase().replace(/[^\p{L}0-9]+/gu, ' ').trim();

function humanItem(s, forms, re) {
  const play = h('button', { type: 'button', class: 'form-btn', 'aria-label': 'Listen (human voice)' }, h('span', { class: 'mini-ic', 'aria-hidden': 'true' }));
  play.addEventListener('click', () => playUrl(api.sentenceSources(s), play));
  const page = https(s.page);
  return h('li', {}, h('span', { class: 'hs-btns' }, play, sayIt(s.fr, { mini: true })),
    h('span', { class: 'hs-t' },
      h('span', { class: 'fr', lang: 'fr' }, highlight(s.fr, forms, re)),
      s.en ? h('span', { class: 'en' }, s.en) : null,
      h('span', { class: 'credit' }, h('span', { class: 'tag human-tag' }, 'human voice'), ` ${s.audio.author || 'anonymous'} · ${s.audio.license}`,
        page ? [' · ', h('a', { href: page, rel: 'noopener noreferrer' }, 'Tatoeba')] : ' · Tatoeba')));
}

function writtenItem(s, forms, re) {
  const play = h('button', { type: 'button', class: 'form-btn synth', 'aria-label': 'Listen (device voice)' }, h('span', { class: 'mini-ic', 'aria-hidden': 'true' }));
  play.addEventListener('click', () => speak(s.fr, undefined, play));
  const page = https(s.page);
  const src = page ? h('a', { href: page, rel: 'noopener noreferrer' }, s.source) : s.source;
  return h('li', {}, h('span', { class: 'hs-btns' }, play, sayIt(s.fr, { mini: true })),
    h('span', { class: 'hs-t' },
      h('span', { class: 'fr', lang: 'fr' }, highlight(s.fr, forms, re)),
      s.en ? h('span', { class: 'en' }, s.en) : null,
      h('span', { class: 'credit' }, h('span', { class: 'tag' }, 'device voice'), ' ', s.credit ? `${s.credit} · ` : '', src, ` · ${s.license}`)));
}

/**
 * Sentences containing the word, from several sources: recordings by real
 * people first (Tatoeba); when there aren't enough, written sentences
 * (Wiktionary quotations, Tatoeba, Wikipedia) read by the device's voice.
 * @param {string[]} forms   word or verb forms to look for
 * @param {{level?: string, limit?: number, extra?: object[], phrase?: boolean, match?: string[], avoid?: string[], what?: string}} [opts]
 *        extra: written sentences already at hand (Wiktionary quotations)
 *        phrase, match, avoid: idiom mode (search whole phrases, keep real uses)
 * loadSentences fetches (and caches) the list, so the app can fetch it ahead
 * of time while you scroll; humanSentences displays it.
 */
const loaded = new Map();
export function loadSentences(forms, { limit = 6, extra = [], phrase = false, match = null, avoid = null } = {}) {
  const key = JSON.stringify([forms, limit, phrase, match, avoid, extra.length]);
  if (loaded.has(key)) return loaded.get(key);
  const filter = phrase ? idiomFilter(match, avoid) : null;
  const keep = (s) => !filter || filter.ok(s.fr);
  const p = (async () => {
    let human;
    if (phrase && api.phraseSearch) {
      // Idioms: fast search, keep real uses, then fetch those recordings.
      // A few extra: some recordings can't be reused (no licence) and are skipped.
      const found = (await api.phraseSearch(forms).catch(() => [])).filter(keep).slice(0, limit + 4);
      human = (await Promise.all(found.map((x) => api.sentenceById(x.id).catch(() => null)))).filter(Boolean).slice(0, limit);
    } else {
      human = (await api.sentences(forms, { phrase }).catch(() => [])).filter(keep).slice(0, limit);
    }
    const written = [];
    if (human.length < limit) {
      const more = api.moreSentences ? (await api.moreSentences(forms, { phrase }).catch(() => [])).filter(keep) : [];
      const seen = new Set(human.map((s) => plainKey(s.fr)));
      // Mix: alternate Wiktionary quotations with the other written sources.
      const a = [...extra];
      const b = [...more];
      while ((a.length || b.length) && human.length + written.length < limit) {
        for (const s of [a.shift(), b.shift()]) {
          if (!s || human.length + written.length >= limit || seen.has(plainKey(s.fr))) continue;
          seen.add(plainKey(s.fr));
          written.push(s);
        }
      }
    }
    return { human, written, re: filter?.hl || null };
  })();
  loaded.set(key, p);
  p.catch(() => loaded.delete(key));
  return p;
}

export function humanSentences(forms, opts = {}) {
  const { level = 'h2', what = 'this word' } = opts;
  const box = h('section', { class: `human${level === 'h2' ? ' card' : ''}` },
    h(level, {}, `Sentences with ${what}`),
    h('div', { class: 'skel' }));
  (async () => {
    const { human, written, re } = await loadSentences(forms, opts);
    const title = written.length ? `Sentences with ${what}` : 'Sentences said by real people';
    if (!human.length && !written.length) {
      box.replaceChildren(h(level, {}, title), h('p', { class: 'note' }, 'No sentence found for now.'));
      return;
    }
    box.replaceChildren(
      h(level, {}, title),
      h('ul', { class: 'hs' }, human.map((s) => humanItem(s, forms, re)), written.map((s) => writtenItem(s, forms, re))),
      h('p', { class: 'note' }, written.length
        ? (human.length
          ? 'Real voices first (Tatoeba), then written sentences (Wiktionary, Tatoeba, Wikipedia) read by your device.'
          : 'No human recording yet: written sentences (Wiktionary, Tatoeba, Wikipedia) read by your device.')
        : 'Recordings by the Tatoeba community: real voices, with their authors and licences.'));
  })().catch(() => box.remove());
  return box;
}
