// Data layer: there is no server, so the browser talks to the open sources
// directly. The page's Content-Security-Policy only allows the hosts listed
// below, so nothing else (ads, trackers) can load.
import { parseWiktionnaire, wiktionnaireUrl, pageContent } from './shared/wiktionnaire.js';
import { enWiktionaryMultiUrl, parseEnWiktionary } from './shared/enwiktionary.js';
import { buildEntry, titleCandidates } from './shared/entry.js';
import { bareEnglish, englishTitles, parseEnglishPages } from './shared/translations.js';
import { parseTatoeba, findExact, tatoebaWordsUrl, tatoebaExactUrl, tatoebaSentenceUrl, parseTatoebaOne, parseTatoebaIds } from './shared/tatoeba.js';
import { tatoebaTextUrl, parseTatoebaText, wikipediaUrl, parseWikipedia, mixSentences } from './shared/textsentences.js';
import { tvUrl, parseTv } from './shared/tv.js';
import { photoUrl } from './shared/wikiphotos.js';
import { lexicon, englishWords, englishFirst, fold, toIpa } from './lexicon.js';

const API_HOSTS = new Set(['fr.wiktionary.org', 'en.wiktionary.org', 'api.tatoeba.org', 'fr.wikipedia.org', 'archive.org']);
const AUDIO_HOSTS = new Set(['upload.wikimedia.org', 'api.tatoeba.org']);

// Clickjacking guard (GitHub Pages can't send frame-ancestors / X-Frame-Options).
if (window.top !== window.self) {
  document.documentElement.replaceChildren();
  throw new Error('Say it refuses to run inside a frame.');
}

class HttpError extends Error {
  constructor(status) { super(`HTTP ${status}`); this.status = status; }
}

/** One more try when a source is busy or the network hiccups. */
async function getJson(url, signal, maxChars, ms) {
  try { return await getOnce(url, signal, maxChars, ms); } catch (e) {
    if (signal?.aborted || e.name === 'TimeoutError' || (e.status && e.status !== 429 && e.status < 500) || e.status === 502) throw e;
    await new Promise((r) => { setTimeout(r, 900); });
    if (signal?.aborted) throw e;
    return getOnce(url, signal, maxChars, ms);
  }
}
async function getOnce(url, signal, maxChars = 3_000_000, ms = 10_000) {
  const u = new URL(url);
  if (u.protocol !== 'https:' || !API_HOSTS.has(u.hostname)) throw new HttpError(400);
  const timeout = AbortSignal.timeout(ms);
  const res = await fetch(u, {
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    headers: { accept: 'application/json' },
  });
  if (!res.ok) throw new HttpError(res.status);
  const text = await res.text();
  if (text.length > maxChars) throw new HttpError(413);
  try { return JSON.parse(text); } catch { throw new HttpError(502); }
}

// ------------------------------------------------------------- word list
/** The lexicon sorted without accents, so "ecole" finds "école". */
let sorted = null;
async function sortedWords() {
  const map = await lexicon();
  sorted ??= [...map.keys()].map((w) => [fold(w), w]).sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
  return { map, list: sorted };
}
function firstAt(list, key) {
  let lo = 0;
  let hi = list.length;
  while (lo < hi) { const mid = (lo + hi) >> 1; if (list[mid][0] < key) lo = mid + 1; else hi = mid; }
  return lo;
}
async function suggestFrom(prefix, limit = 8) {
  const { map, list } = await sortedWords();
  const key = fold(prefix);
  const out = [];
  for (let i = firstAt(list, key); i < list.length && out.length < 6000 && list[i][0].startsWith(key); i++) out.push(list[i][1]);
  const exact = prefix.toLowerCase();
  return out
    .map((w) => ({ w, s: map.get(w).tier * 12 + w.length - (w === exact ? 100 : fold(w) === key ? 40 : 0) }))
    .sort((a, b) => a.s - b.s || (a.w < b.w ? -1 : 1))
    .slice(0, limit);
}
/** "ecole" typed without its accent → "école", when "ecole" isn't a word. */
async function withAccents(word) {
  const { map, list } = await sortedWords();
  const w = word.toLowerCase();
  if (map.has(w) || /[^a-z' -]/.test(w)) return word;
  const hits = [];
  for (let i = firstAt(list, w); i < list.length && list[i][0] === w; i++) hits.push(list[i][1]);
  return hits.sort((a, b) => map.get(a).tier - map.get(b).tier)[0] || word;
}
/** English words that start like this, most common first. */
async function suggestEnglish(prefix, limit) {
  if (prefix.length < 2 || /[^a-z' -]/.test(prefix)) return [];
  const out = [];
  for (const [w, tier] of await englishWords()) if (w.startsWith(prefix)) out.push([tier * 12 + w.length - (w === prefix ? 100 : 0), w]);
  return out.sort((a, b) => a[0] - b[0] || (a[1] < b[1] ? -1 : 1)).slice(0, limit).map(([s, w]) => ({ w, s }));
}
const withTimeout = (p, ms, fallback) => Promise.race([p.catch(() => fallback), new Promise((r) => { setTimeout(() => r(fallback), ms); })]);
lexicon().catch(() => {});

// ------------------------------------------------------------- dictionary
async function wiktionnaire(word, signal) {
  for (const title of titleCandidates(word)) {
    const text = pageContent(await getJson(wiktionnaireUrl(title), signal));
    if (!text) continue;
    const parsed = parseWiktionnaire(text);
    if (parsed && (parsed.senses.length || parsed.ipa.length || parsed.audio.length)) return { title, ...parsed };
  }
  return null;
}
/** One request for both directions: the French word, and the English word typed. */
async function enWiktionary(word, typed, signal) {
  const titles = titleCandidates(word);
  const data = await getJson(enWiktionaryMultiUrl([...new Set([...titles, ...(typed ? englishTitles(typed) : [])])]), signal, 6_000_000);
  return { french: parseEnWiktionary(data, titles), english: typed ? await english(parseEnglishPages(data, typed), signal) : null };
}
/** A form ("went", "colour") has no translations of its own: read its base word. */
async function english(r, signal) {
  const target = !r.groups.length && (r.lemma || r.see[0]);
  if (!target) return r.groups.length ? r : null;
  try {
    const base = parseEnglishPages(await getJson(enWiktionaryMultiUrl(englishTitles(target)), signal, 6_000_000), target);
    return base.groups.length ? { ...base, formOf: r.lemma ? r.word : '', seeFrom: r.lemma ? '' : r.word } : null;
  } catch { return null; }
}
/** "la maison", "se laver" → "maison", "laver". */
const bareFrench = (w) => w.replace(/^(?:(?:le|la|les|un|une|des|se)\s+|[ls]')(?=\S)/i, '');
const okAudio = (u) => { try { const x = new URL(u); return x.protocol === 'https:' && AUDIO_HOSTS.has(x.hostname); } catch { return false; } };

const wordCache = new Map();
const sentenceCache = new Map();
const exactCache = new Map();

export const api = {
  async word(typed, signal) {
    const word = await withTimeout(withAccents(typed), 3000, typed);
    const key = word.toLowerCase();
    const cacheKey = `${key}|${typed.toLowerCase()}`;
    if (wordCache.has(cacheKey)) return wordCache.get(cacheKey);
    const enTyped = /[^A-Za-z' -]/.test(typed) ? '' : bareEnglish(typed);
    const [wk, ew] = await Promise.allSettled([wiktionnaire(word, signal), enWiktionary(word, enTyped, signal)]);
    if (signal?.aborted) throw new DOMException('aborted', 'AbortError');
    const map = await withTimeout(lexicon(), 3000, new Map());
    const x = map.get(key);
    const entry = buildEntry({
      word,
      wiki: wk.status === 'fulfilled' ? wk.value : null,
      enw: ew.status === 'fulfilled' ? ew.value.french : null,
      lex: x ? { ipa: toIpa(x.code), g: x.g } : null,
      wikiFailed: wk.status === 'rejected',
      enwFailed: ew.status === 'rejected',
      allowUrl: okAudio,
    });
    const eng = ew.status === 'fulfilled' ? ew.value.english : null;
    if (eng) {
      const common = await withTimeout(englishWords(), 3000, new Map());
      entry.english = eng;
      entry.first = !entry.found || englishFirst(x?.tier, common.get(enTyped.toLowerCase())) ? 'en' : 'fr';
    }
    if (entry.found || eng) {
      const result = { ok: true, status: 200, data: entry };
      if (!entry.partial) wordCache.set(cacheKey, result);
      return result;
    }
    const bare = bareFrench(word);
    if (bare !== word && !entry.upstreamDown) return api.word(bare, signal);
    const suggestions = (await suggestFrom(key.slice(0, Math.max(2, key.length - 2)), 6).catch(() => [])).map((x) => x.w).filter((w) => w !== key);
    return { ok: false, status: entry.upstreamDown ? 502 : 404, data: { ...entry, suggestions } };
  },

  /** [{ w, en }]: French words and English ones to translate, most common first. */
  async suggest(q) {
    const key = q.toLowerCase();
    const [fr, en] = await Promise.all([suggestFrom(key), suggestEnglish(bareEnglish(key), 8).catch(() => [])]);
    const n = Math.min(en.length, Math.max(3, 8 - fr.length));
    return [...fr.slice(0, 8 - n).map((x) => ({ ...x, en: false })), ...en.slice(0, n).map((x) => ({ ...x, en: true }))].sort((a, b) => a.s - b.s);
  },

  /** Real sentences recorded by people (Tatoeba) containing any of these forms. */
  async sentences(forms, { phrase = false } = {}) {
    const key = `${phrase ? 'p' : 'w'}:${forms.join('|').toLowerCase()}`;
    if (!sentenceCache.has(key)) {
      sentenceCache.set(key, getJson(tatoebaWordsUrl(forms, 8, { phrase }), null, 2_000_000, 8000).then(parseTatoeba).catch(() => {
        sentenceCache.delete(key);
        return [];
      }));
    }
    return sentenceCache.get(key);
  },

  /** Written sentences (Tatoeba without recording, Wikipedia), read by the device's voice. */
  async moreSentences(forms, { phrase = false } = {}) {
    const key = `m${phrase ? 'p' : ''}:${forms.join('|').toLowerCase()}`;
    if (!sentenceCache.has(key)) {
      sentenceCache.set(key, Promise.all([
        getJson(tatoebaTextUrl(forms, 10, { phrase }), null, 2_000_000, 8000).then(parseTatoebaText).catch(() => []),
        // Wikipedia names things after idioms (a record, a game): words only.
        phrase ? [] : getJson(wikipediaUrl(forms), null, 1_500_000, 8000).then((d) => parseWikipedia(d, forms)).catch(() => []),
      ]).then(([t, w]) => mixSentences([t, w], forms, phrase ? 30 : 10, { filter: !phrase })));
    }
    return sentenceCache.get(key);
  },

  /** Recorded sentences containing a phrase: ids and text only (fast search). */
  async phraseSearch(phrases) {
    const key = `ps:${phrases.join('|').toLowerCase()}`;
    if (!sentenceCache.has(key)) {
      sentenceCache.set(key, getJson(tatoebaWordsUrl(phrases, 8, { phrase: true }), null, 2_000_000, 10000).then(parseTatoebaIds).catch(() => {
        sentenceCache.delete(key);
        return [];
      }));
    }
    return sentenceCache.get(key);
  },

  /** One sentence with its recording (or null). */
  async sentenceById(id) {
    const key = `id:${Number(id)}`;
    if (!sentenceCache.has(key)) {
      sentenceCache.set(key, getJson(tatoebaSentenceUrl(id), null, 500_000, 8000).then(parseTatoebaOne).catch(() => {
        sentenceCache.delete(key);
        return null;
      }));
    }
    return sentenceCache.get(key);
  },

  /** A human recording of exactly this sentence, or null. */
  async sentenceAudio(text) {
    const key = text.toLowerCase();
    if (!exactCache.has(key)) {
      exactCache.set(key, getJson(tatoebaExactUrl(text), null, 1_000_000, 5000).then((d) => findExact(d, text)).catch(() => {
        exactCache.delete(key);
        return null;
      }));
    }
    return exactCache.get(key);
  },

  /** One-minute TV clips (France 24) where a word or phrase is said; null if the archive is down. */
  async tvClips(phrase) {
    const key = `tv:${phrase.toLowerCase()}`;
    if (!sentenceCache.has(key)) {
      sentenceCache.set(key, getJson(tvUrl(phrase), null, 3_000_000, 9000).then((d) => parseTv(d, phrase)).catch(() => {
        sentenceCache.delete(key);
        return null;
      }));
    }
    return sentenceCache.get(key);
  },

  /** Playable URLs for a Tatoeba recording. */
  sentenceSources: (s) => (s?.audio?.url && /^https:\/\/api\.tatoeba\.org\/v1\/audios\/\d+\/file$/.test(s.audio.url) ? [s.audio.url] : []),

  audioSources: (a) => (a.urls || []).filter(okAudio),

  /** Photo of "What is this called?": the Wikimedia thumbnail itself. */
  picSrc: (path) => photoUrl(path),

};
