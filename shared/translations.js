// English Wiktionary (CC BY-SA 4.0), the other way round: an English word →
// its French translations, sense by sense. Only the English section of a page
// is read; long pages keep their boxes on a "word/translations" subpage.
import { splitTopLevel, toPlainText } from './wikitext.js';

const POS = new Set(['Noun', 'Proper noun', 'Verb', 'Adjective', 'Adverb', 'Pronoun', 'Preposition', 'Conjunction', 'Interjection', 'Determiner', 'Article', 'Numeral', 'Number', 'Phrase', 'Prepositional phrase', 'Idiom', 'Proverb', 'Prefix', 'Suffix', 'Contraction', 'Particle']);
// "went" → go, "houses" → house, "colour" → color: where the translations are.
const FORM = /\{\{\s*(?:infl of|inflection of|plural of|comparative of|superlative of|(?:simple )?past(?: tense)? of|(?:past|present) participle of|en-[a-z -]+ of|(?:alternative|standard|nonstandard|obsolete|dated) (?:spelling|form|case form) of|alt (?:spell|sp|form|case)|altform|altspell|standard spelling of|synonym of|syn of|contraction of)\s*\|(?:en\|)?([^|{}]+)/i;

export function englishSection(text) {
  const src = String(text || '');
  const m = /^==\s*English\s*==\s*$/m.exec(src);
  if (!m) return '';
  const rest = src.slice(m.index + m[0].length);
  const end = rest.search(/^==[^=].*==\s*$/m);
  return end >= 0 ? rest.slice(0, end) : rest;
}

const plain = (s) => toPlainText(String(s || '').replace(/\{\{(?:l|m|ll)\|en\|([^|{}]*)[^{}]*\}\}/g, '$1').replace(/\{\{(?:gloss|gl|q|qualifier|lb\|en)\|([^{}]*)\}\}/g, '($1)'));

/** "* French: {{tt+|fr|maison|f}}, {{q|Quebec}} {{t|fr|…}}" → [{ fr, g, note }]. */
function frenchWords(line) {
  const out = [];
  let notes = [];
  let fresh = true; // nothing translated yet since the last comma
  const re = /\{\{([^{}]*)\}\}|([,;])/g;
  for (let m; (m = re.exec(line));) {
    if (m[2]) { fresh = true; notes = []; continue; }
    const p = splitTopLevel(m[1]).map((x) => x.trim());
    const name = p[0].toLowerCase();
    if (['q', 'qual', 'qualifier', 'i', 'gloss', 'gl', 'lb', 's', 'sense'].includes(name)) {
      const text = p.slice(1).filter((x) => x && x !== 'fr' && !/^\w+=/.test(x)).join(', ');
      if (!fresh && out.length) out.at(-1).note ||= text; else notes.push(text);
      continue;
    }
    if (!/^tt?\+?$/.test(name) || p[1] !== 'fr') continue;
    const alt = p.find((x) => /^alt=/.test(x));
    const pos = p.slice(2).filter((x) => !/^\w+=/.test(x));
    const fr = toPlainText(alt ? alt.slice(4) : pos[0]).slice(0, 80);
    if (!fr || out.some((x) => x.fr === fr)) continue;
    const g = pos.slice(1).join('-');
    out.push({ fr, g: /mf|m-f|m.*\bf\b/.test(g) ? 'mf' : /\bm\b/.test(g) ? 'm' : /\bf\b/.test(g) ? 'f' : '', pl: /\bp\b/.test(g), note: notes.join(', ') });
    fresh = false;
    notes = [];
  }
  return out;
}

/** One page → { groups: [{ pos, sense, words }], see: [other English words], lemma }. */
export function parseTranslations(wikitext) {
  const groups = [];
  const see = [];
  const order = []; // parts of speech, as the page presents them
  let pos = '';
  let sense = null;
  let lemma = '';
  for (const raw of englishSection(wikitext).split('\n')) {
    const line = raw.trim();
    const hm = line.match(/^={3,6}\s*([^=]+?)\s*={3,6}$/);
    if (hm) { if (POS.has(hm[1])) { pos = hm[1]; if (!order.includes(pos)) order.push(pos); } sense = null; continue; }
    const top = line.match(/^\{\{(trans-top(?:-see|-also)?|trans-see|checktrans-top)\s*(?:\|((?:[^{}]|\{\{[^{}]*\}\})*))?\}\}/);
    if (top) {
      const p = splitTopLevel(top[2] || '').filter((x) => !/^\s*(id|column-width)\s*=/.test(x)).map((x) => plain(x));
      if (top[1] === 'trans-see') { const to = p.slice(1).filter(Boolean); see.push(...(to.length ? to : p.slice(0, 1))); sense = null; }
      else sense = top[1] === 'checktrans-top' ? null : p[0] || '';
      continue;
    }
    if (/^\{\{trans-bottom/.test(line)) { sense = null; continue; }
    const fr = sense !== null && line.match(/^\*\s*French:\s*(.+)$/);
    if (fr) {
      const words = frenchWords(fr[1]);
      if (words.length) groups.push({ pos, sense: sense.slice(0, 200), words: words.slice(0, 10) });
      continue;
    }
    if (!lemma && /^#[^:*]/.test(line)) { const f = line.match(FORM); if (f) lemma = plain(f[1]).replace(/#.*$/, ''); }
  }
  return { groups, order, see: [...new Set(see.map((x) => x.replace(/\/translations.*$/, '').replace(/[#:].*$/, '').trim()).filter((x) => /^[\p{L}][\p{L}' -]{0,40}$/u.test(x)))].slice(0, 6), lemma };
}

/** "to eat", "the house" → "eat", "house". */
export const bareEnglish = (w) => w.replace(/^(?:to|a|an|the)\s+(?=\S)/i, '');
/** Pages to ask for: as typed, lower case, capitalised (Monday), and their subpages. */
export function englishTitles(word) {
  const lower = word.toLowerCase();
  const t = [...new Set([lower, word, lower[0].toUpperCase() + lower.slice(1)])];
  return [...t, `${t[0]}/translations`];
}
export function parseEnglishPages(data, word) {
  const pages = new Map((Array.isArray(data?.query?.pages) ? data.query.pages : []).map((p) => [p.title, p?.revisions?.[0]?.slots?.main?.content]));
  const res = { word: '', groups: [], see: [], lemma: '' };
  const order = [];
  for (const t of englishTitles(word)) {
    const content = pages.get(t);
    if (typeof content !== 'string') continue;
    const r = parseTranslations(content);
    // "Table" or "China" after "table" or "china": only when the plain word gave nothing.
    if (res.groups.length && !t.endsWith('/translations')) continue;
    if (!r.groups.length && !r.see.length && !r.lemma) continue;
    res.word ||= t.replace(/\/translations$/, '');
    order.push(...r.order.filter((p) => !order.includes(p)));
    res.groups.push(...r.groups);
    res.see = [...new Set([...res.see, ...r.see])].slice(0, 6);
    res.lemma ||= r.lemma;
  }
  // The noun of "house" is on the subpage, its verb on the page: follow the page's order.
  res.groups.sort((a, b) => order.indexOf(a.pos) - order.indexOf(b.pos));
  return res;
}
