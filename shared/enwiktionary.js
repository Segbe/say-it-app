// English Wiktionary (CC BY-SA 4.0): what a French word means in English, with
// examples and their translations, plus recordings. Only the French section
// of a page is read.
import { findTemplates, splitTopLevel, toPlainText } from './wikitext.js';

function params(inner) {
  const named = {};
  const pos = [];
  for (const p of splitTopLevel(inner).slice(1)) {
    const m = p.match(/^([\w-]+)\s*=\s*([\s\S]*)$/);
    if (m) named[m[1].toLowerCase()] = m[2].trim();
    else pos.push(p.trim());
  }
  return { named, pos };
}
/** "<<France>> (<<Lyon>>)" → "France (Lyon)"; "frog<g:m>" → "frog". */
const tidy = (s) => String(s || '').replace(/<<([^>]*)>>/g, '$1').replace(/<[a-z]+:[^>]*>/g, '').trim();

/** French section only, up to the next language heading. */
function frenchSection(text) {
  const start = text.search(/^==\s*French\s*==\s*$/m);
  if (start < 0) return '';
  const rest = text.slice(start).replace(/^==\s*French\s*==\s*$/m, '');
  const end = rest.search(/^==[^=].*==\s*$/m);
  return end >= 0 ? rest.slice(0, end) : rest;
}

export function parsePronunciation(wikitext) {
  const ipa = [];
  const audio = [];
  for (const line of frenchSection(String(wikitext || '')).split('\n')) {
    if (!/^\*/.test(line)) continue;
    for (const t of findTemplates(line, ['ipa'])) {
      const { named, pos } = params(t);
      if (pos[0] !== 'fr') continue;
      const label = tidy(named.a || named.aa || '');
      for (const p of pos.slice(1)) {
        const m = p.match(/^\/([^/]{1,60})\/$/);
        if (m && !ipa.some((x) => x.text === m[1])) ipa.push({ text: m[1], label });
      }
    }
    for (const t of findTemplates(line, ['audio'])) {
      const { named, pos } = params(t);
      if (pos[0] !== 'fr' || !pos[1]) continue;
      const file = pos[1].replace(/^(File|Image):/i, '').trim();
      if (/\.(ogg|oga|opus|wav|mp3|flac|webm)$/i.test(file) && !audio.some((a) => a.file === file)) audio.push({ file, region: tidy(named.a || '') });
    }
  }
  return { ipa: ipa.slice(0, 6), audio: audio.slice(0, 12) };
}

const POS = new Set(['Noun', 'Proper noun', 'Verb', 'Adjective', 'Adverb', 'Pronoun', 'Preposition', 'Conjunction', 'Interjection', 'Determiner', 'Article', 'Numeral', 'Number', 'Phrase', 'Prepositional phrase', 'Idiom', 'Proverb', 'Prefix', 'Suffix', 'Contraction', 'Participle', 'Particle']);
const PERSON = { 1: 'first-person', 2: 'second-person', 3: 'third-person', s: 'singular', p: 'plural', pres: 'present', ind: 'indicative', sub: 'subjunctive', subj: 'subjunctive', impf: 'imperfect', imperf: 'imperfect', imp: 'imperative', phis: 'past historic', 'past historic': 'past historic', fut: 'future', futr: 'future', cond: 'conditional', m: 'masculine', f: 'feminine', part: 'participle', past: 'past' };

/** A definition line → { text, lemma }: links and labels as plain text. */
function definition(line) {
  let lemma = '';
  let s = line;
  for (let i = 0; i < 6 && /\{\{/.test(s); i++) {
    const next = s.replace(/\{\{([^{}]*)\}\}/g, (_, inner) => {
      const p = splitTopLevel(inner);
      const name = p[0].toLowerCase();
      const pos = p.slice(1).filter((x) => !/^[\w-]+=/.test(x)).map(tidy);
      const named = Object.fromEntries(p.slice(1).map((x) => x.match(/^([\w-]+)=(.*)$/)).filter(Boolean).map((m) => [m[1], m[2]]));
      if (['lb', 'lbl', 'label', 'tlb'].includes(name)) {
        const labels = pos.slice(1).filter((x) => x && !['_', 'and', 'or'].includes(x));
        return labels.length ? `(${labels.join(', ')}) ` : '';
      }
      if (['l', 'm', 'll', 'link', 'mention'].includes(name)) return pos[2] || pos[1] || '';
      if (['w', 'pedia', 'taxlink', 'taxfmt', 'vern', 'ngd', 'non-gloss definition', 'non-gloss', 'n-g', 'ng', 'def-uncertain'].includes(name)) return pos[1] && name === 'w' ? pos[1] : pos[0] || '';
      if (['gloss', 'gl', 'q', 'qualifier', 'i', 'qual', 's', 'sense'].includes(name)) return pos.length ? `(${pos.join(', ')})` : '';
      if (name === 'place') return pos.filter((x) => x !== 'fr').join(', ').replace(/\b[a-z]+\//g, '');
      // "plural of", "inflection of", "feminine singular of"…
      if (/ of$/.test(name) || ['infl of', 'fr-verb form of', 'fr-verb-form'].includes(name)) {
        const args = pos[0] === 'fr' ? pos.slice(1) : pos;
        lemma = args[0] || '';
        const tags = args.slice(2).filter((x) => x && x !== ',').map((x) => x.split('//').map((y) => PERSON[y] || y).join('/')).join(' ').replace(/ ;/g, ';');
        const kind = ['inflection of', 'infl of'].includes(name) ? `${tags || 'form'} of` : name;
        const gloss = named.t || '';
        return `${kind} ${lemma}${gloss ? ` (${gloss})` : ''}`;
      }
      return '';
    });
    if (next === s) break;
    s = next;
  }
  return { text: toPlainText(s).replace(/^[\s,;:.]+/, '').trim(), lemma: toPlainText(lemma) };
}

/** Meanings per part of speech: [{ pos, defs: [{ text, lemma?, examples: [{ fr, en }] }] }]. */
export function parseMeanings(wikitext) {
  const out = [];
  let cur = null;
  let gender = '';
  for (const line of frenchSection(String(wikitext || '')).split('\n')) {
    const hm = line.match(/^={3,5}\s*([^=]+?)\s*={3,5}\s*$/);
    if (hm) {
      cur = POS.has(hm[1]) ? { pos: hm[1], defs: [] } : null;
      if (cur) out.push(cur);
      continue;
    }
    if (!cur) continue;
    const g = !gender && line.match(/\{\{fr-noun\|(mfbysense|mf|fm|m|f)\b/);
    if (g) gender = g[1].length > 1 ? 'mf' : g[1];
    const dm = line.match(/^#\s*([^#*:].*)$/);
    if (dm) {
      if (cur.defs.length >= 8) continue;
      const d = definition(dm[1]);
      if (d.text.length > 1) cur.defs.push({ text: d.text.slice(0, 400), ...(d.lemma ? { lemma: d.lemma } : {}), examples: [] });
      continue;
    }
    const last = cur.defs.at(-1);
    if (last && /^#+:/.test(line) && last.examples.length < 3) {
      for (const t of findTemplates(line, ['ux', 'uxi', 'usex', 'quote', 'co', 'coi'])) {
        const { named, pos } = params(t);
        if (pos[0] !== 'fr' || !pos[1]) continue;
        const fr = toPlainText(tidy(pos[1]));
        const en = toPlainText(tidy(pos[2] || named.t || named.translation || ''));
        if (fr && fr.length < 240) last.examples.push({ fr, en });
      }
    }
  }
  return { gender, senses: out.filter((m) => m.defs.length) };
}

/** Query several titles at once ("noël" and "Noël"). */
export function enWiktionaryMultiUrl(titles) {
  const p = new URLSearchParams({
    action: 'query', prop: 'revisions', rvprop: 'content', rvslots: 'main',
    titles: titles.join('|'), format: 'json', formatversion: '2', redirects: '1', origin: '*',
  });
  return `https://en.wiktionary.org/w/api.php?${p}`;
}

/** Pick the best page (title order) with a French section and parse it. */
export function parseEnWiktionary(data, titles) {
  const pages = Array.isArray(data?.query?.pages) ? data.query.pages : [];
  const redirects = Array.isArray(data?.query?.redirects) ? data.query.redirects : [];
  const norm = Array.isArray(data?.query?.normalized) ? data.query.normalized : [];
  const resolve = (t) => {
    const n = norm.find((x) => x.from === t)?.to || t;
    return redirects.find((x) => x.from === n)?.to || n;
  };
  for (const t of titles) {
    const page = pages.find((p) => p.title === resolve(t));
    const content = page?.revisions?.[0]?.slots?.main?.content;
    if (typeof content !== 'string' || !/^==\s*French\s*==\s*$/m.test(content)) continue;
    const { senses, gender } = parseMeanings(content);
    const pron = parsePronunciation(content);
    if (senses.length || pron.audio.length) return { title: page.title, ...pron, senses, gender };
  }
  return null;
}
