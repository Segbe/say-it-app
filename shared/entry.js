// Builds one dictionary entry from the parsed sources.
import { commonsAudioUrls, placeFromFile } from './commons.js';
import { tipsFor } from './phonetics.js';

const ORDER = { fr: 0, be: 1, ch: 2, ca: 3, af: 4 };

/**
 * wiki: parsed Wiktionnaire (with .title); enw: parsed English Wiktionary;
 * lex: { ipa, g } from Lexique 3, or null; *Failed: source unreachable.
 */
export function buildEntry({ word, wiki, enw = null, lex = null, wikiFailed = false, enwFailed = false, allowUrl = () => true }) {
  const ipa = [];
  const pushIpa = (text, label, source) => {
    const t = String(text).replace(/^[\\/[]|[\\/\]]$/g, '').replace(/‿/g, '').trim();
    const key = (x) => x.replace(/[.\s]/g, '');
    if (!t || ipa.some((x) => key(x.text) === key(t))) return;
    ipa.push({ text: t, accent: label || '', source });
  };
  for (const p of wiki?.ipa || []) pushIpa(p.text, p.label, 'Wiktionnaire');
  if (!ipa.length && lex?.ipa) pushIpa(lex.ipa, '', 'Lexique');
  for (const p of enw?.ipa || []) if (p.label && !ipa.some((x) => x.accent === p.label)) pushIpa(p.text, p.label, 'Wiktionary');
  ipa.sort((a, b) => (a.accent ? 1 : 0) - (b.accent ? 1 : 0));

  const audio = [];
  const seen = new Set();
  for (const a of [...(wiki?.audio || []), ...(enw?.audio || [])]) {
    const urls = commonsAudioUrls(a.file);
    if (!urls || seen.has(urls.at(-1)) || !urls.every(allowUrl)) continue;
    seen.add(urls.at(-1));
    audio.push({ ...placeFromFile(a.file, a.region), source: /^LL-/.test(a.file) ? 'Lingua Libre' : 'Wikimedia Commons', urls,
      page: `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(a.file.trim().replace(/ /g, '_'))}`, license: '' });
  }
  audio.sort((a, b) => ORDER[a.accent] - ORDER[b.accent]);
  // A few voices are enough: at most five, no more than three from one place.
  const places = new Map();
  const audioOut = audio.filter((a) => { const n = places.get(a.accent) || 0; places.set(a.accent, n + 1); return n < 3; }).slice(0, 5);

  let en = enw?.senses || [];
  if (!en.length && wiki?.trans?.length) en = [{ pos: 'Translation', defs: [{ text: wiki.trans.join(', '), examples: [] }] }];
  const fr = wiki?.senses || [];
  if (!en.length && !fr.length && !audioOut.length && !ipa.length) return { found: false, upstreamDown: wikiFailed && enwFailed, word };

  const examples = en.flatMap((s) => s.defs.flatMap((d) => d.examples || [])).filter((x) => x.fr.split(' ').length > 3)
    .map((x) => ({ ...x, source: 'Wiktionary', license: 'CC BY-SA 4.0', credit: '', page: `https://en.wiktionary.org/wiki/${encodeURIComponent(enw?.title || word)}` }));
  const title = enw?.title || wiki?.title || word;
  const noun = [...en, ...fr].some((s) => /^(Noun|Nom)\b/.test(s.pos));
  return {
    found: true,
    partial: wikiFailed || enwFailed,
    word: title,
    gender: noun ? enw?.gender || wiki?.gender || lex?.g || '' : '',
    ipa: ipa.slice(0, 4),
    audio: audioOut,
    tips: tipsFor(title, ipa.map((x) => x.text)),
    en, fr,
    examples: examples.slice(0, 8),
    sources: [
      ...(enw ? [{ name: 'Wiktionary', url: `https://en.wiktionary.org/wiki/${encodeURIComponent(enw.title)}#French`, license: 'CC BY-SA 4.0' }] : []),
      ...(wiki ? [{ name: 'Wiktionnaire', url: `https://fr.wiktionary.org/wiki/${encodeURIComponent(wiki.title)}`, license: 'CC BY-SA 4.0' }] : []),
      ...(ipa.some((x) => x.source === 'Lexique') ? [{ name: 'Lexique 3', url: 'http://www.lexique.org', license: 'CC BY-SA 4.0' }] : []),
    ],
  };
}

/** Titles are case-sensitive: as typed, lower case, then capitalised (Paris, Noël). */
export const titleCandidates = (word) => {
  const lower = word.toLowerCase();
  return [...new Set([word, lower, lower[0].toUpperCase() + lower.slice(1)])];
};
