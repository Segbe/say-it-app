// The word list: how 60,000 French words sound, how common they are, and the
// gender of nouns (words.csv, from Lexique 3, CC BY-SA 4.0). Loaded once.
// A pronunciation is a string with one character per sound (Lexique's codes).
export const IPA = {
  a: 'a', A: 'ɑ', e: 'e', E: 'ɛ', i: 'i', o: 'o', O: 'ɔ', u: 'u', y: 'y', 2: 'ø', 9: 'œ', '°': 'ə', 3: 'ə',
  '@': 'ɑ̃', '§': 'ɔ̃', 5: 'ɛ̃', 1: 'œ̃', j: 'j', w: 'w', 8: 'ɥ',
  b: 'b', d: 'd', f: 'f', g: 'ɡ', k: 'k', l: 'l', m: 'm', n: 'n', N: 'ɲ', G: 'ŋ', p: 'p', R: 'ʁ', s: 's', S: 'ʃ', t: 't', v: 'v', z: 'z', Z: 'ʒ', x: 'x',
};
export const toIpa = (code) => [...(code || '')].map((c) => IPA[c] || '').join('');
export const fold = (t) => String(t).toLowerCase().replace(/œ/g, 'oe').replace(/æ/g, 'ae').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’‘]/g, "'");

let promise = null;
let loaded = null;
export function parseLexicon(text) {
  const map = new Map();
  for (const line of text.split('\n')) {
    const [w, code, tier, g] = line.split(',');
    if (w) map.set(w, { code: code || '', tier: Number(tier) || 0, g: g || '' });
  }
  loaded = map;
  return map;
}
export function lexicon() {
  promise ??= fetch('words.csv').then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.text(); }).then(parseLexicon)
    .catch((e) => { promise = null; throw e; });
  return promise;
}
// Common English words (english.txt, from SCOWL): word → 0 (most common) to 2.
let english = null;
export const parseEnglish = (text) => new Map(text.split('\n').flatMap((l, i) => l.split(' ').filter(Boolean).map((w) => [w, i])));
export function englishWords() {
  english ??= fetch('english.txt').then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.text(); }).then(parseEnglish)
    .catch((e) => { english = null; throw e; });
  return english;
}
/**
 * Someone types "house" or "chat": which entry comes first, the French word or
 * the translation of the English one? Everyday French words win (chat, table,
 * pain); a loanword or a rare word gives way to a common English word.
 */
export function englishFirst(lexTier, enTier) {
  if (lexTier === undefined) return true;
  if (enTier === undefined || lexTier <= 1) return false;
  return enTier === 0 || (enTier === 1 && lexTier >= 3) || lexTier >= 4;
}
/** The lexicon if it is already here (never waits). */
export const lexiconNow = () => loaded;

// j' = "je" without its vowel: the word that follows gives the rest.
const ELIDED = { j: 'Z', l: 'l', d: 'd', n: 'n', m: 'm', t: 't', s: 's', c: 's', qu: 'k', jusqu: 'Zysk', lorsqu: 'lORsk', puisqu: 'p8isk', quelqu: 'kElk' };
/** Pronunciation of a word ("c'est", "arc-en-ciel" too), or ''. */
export function pronOf(word, map = loaded) {
  if (!map) return '';
  const w = String(word).toLowerCase().replace(/[’‘]/g, "'");
  const hit = map.get(w);
  if (hit) return hit.code;
  const m = w.match(/^(j|l|d|n|m|t|s|c|qu|jusqu|lorsqu|puisqu|quelqu)'(.+)$/);
  if (m) { const rest = pronOf(m[2], map); return rest ? ELIDED[m[1]] + rest : ''; }
  if (w.includes('-')) { const ps = w.split('-').map((x) => pronOf(x, map)); return ps.every(Boolean) ? ps.join('') : ''; }
  return '';
}
/** "la banane", "le chat", "l’avion (m)": a noun with its article. */
export function withArticle(noun, g) {
  if (g !== 'm' && g !== 'f') return '';
  const f = fold(noun);
  const vowel = /^[aeiouy]/.test(f) && !/^(y[aeiou]|ouistiti|oui$|onz|uhlan)/.test(f);
  const hMute = /^h/.test(f) && !ASPIRATED.test(f);
  return vowel || hMute ? `l’${noun}` : `${g === 'f' ? 'la' : 'le'} ${noun}`;
}
// "h aspiré": no l’ and no liaison (le héros, la hache).
const ASPIRATED = /^(hache|hachis|hachoir|haie|haine|hall(s|e|es)?$|halo$|halte$|hamac|hamburger|hameau|hamster|hanche|hand|hangar|hanneton|haras|harcel|hardi|hareng|haricot|harnais|harpe|harpon|hasard|hate|hauss|haut|havre|herisson|hernie|heron|heros$|hetre|heurt|hibou|hic$|hierarchi|hippie|hiss|hobby|hocher|hockey|holland|homard|hongr|honte|honteu|hoquet|hors|hot-?dog|house$|hotte|houmous|harfang|houblon|houe|houle|housse|houx|hublot|huer|huit$|huitieme|huitaine|huche|hurl|hurluberlu|husky|hutte|hyene$|haleter|hockeyeur)/;
export const isAspirated = (w) => ASPIRATED.test(fold(w));
