// Real television: France 24 in French, found by the words said on air in the
// Internet Archive's TV News Archive. Pure functions (no network, no DOM).
import { fold } from '../lexicon.js';

const clean = (s, max = 300) => (typeof s === 'string' ? s.replace(/<[^>]*>/g, ' ').replace(/[<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, max) : '');
const IA_ID = /^FRANCE24_\d{8}_\d{6}[A-Za-z0-9_.-]{0,80}$/;

// Learners shouldn't land on graphic news: clips whose captions mention these are skipped.
const SENSITIVE = /(?<!\p{L})(tu(er|é|ée|és|ées|ent|erie|eur|eurs)|mort(s|e|es|el|elle|els|elles)?|décès|décédé\p{L}*|meurtr\p{L}*|assassin\p{L}*|viol(s|ée?s?|er|eur|eurs|ences? sexuelles?)|suicid\p{L}*|terroris\p{L}*|attentats?|djihadistes?|massacr\p{L}*|bombard\p{L}*|bombes?|frappes?|missiles?|drones?|fusillades?|coups? de feu|tirs?|poignard\p{L}*|cadavres?|corps sans vie|agress\p{L}*|crimes?|criminel\p{L}*|génocid\p{L}*|otages?|tortur\p{L}*|bless(é|ée|és|ées)|victimes?|guerres?|armes?|pédo\p{L}*|sexuel\p{L}*)(?!\p{L})/iu;

// Heavy topics that are allowed, but shown after lighter ones.
const HEAVY = /(?<!\p{L})(cancers?|incendies?|feux|flammes|séismes?|inondations?|maladies?|crises?|procès|prison|police|violen\p{L}*|combats?|conflits?|militaires?|soldats?|nucléaires?|évacu\p{L}*|drames?|dramatiques?)(?!\p{L})/giu;

// Some broadcasts filed as French carry English subtitles: there the word shown is
// not the word said, so the captions themselves have to read as French.
const count = (text, re) => (text.match(re) || []).length;
const EN = /(?<![\p{L}'’-])(the|and|of|is|are|was|were|to|in|with|that|this|which|for|he|his|she|they|be|been|you|it|its|have|has|had|we|from|by|at|but|not|there|about|will|would)(?![\p{L}'’-])/giu;
const FR = /(?<!\p{L})(le|la|les|des|du|de|un|une|et|est|sont|était|que|qui|dans|pour|pas|avec|sur|ce|cette|ces|il|elle|ils|elles|nous|vous|je|au|aux|par|mais|plus|se|ne|sa|son|ses|leur|très|où|[ldjcsnmt]['’]\p{L}+|qu['’]\p{L}+)(?!\p{L})/giu;
export const isFrench = (text) => { const en = count(text, EN); return en === 0 || count(text, FR) > en * 3; };

// `start` is the second when the subtitle appears, and subtitles come after the
// voice: 1-4 s in a report prepared in advance (its subtitles are coloured),
// 5-9 s in the studio, where they are typed live (measured against the picture).
// A clip starts a little before the words and stops a little after.
const LEAD = { report: 6, live: 12 };
const TAIL = 7;

export function tvUrl(phrase, hits = 60) {
  const p = new URLSearchParams({
    service_backend: 'tvs', user_query: `"${phrase.toLowerCase().replace(/["’]/g, (c) => (c === '"' ? '' : "'"))}"`,
    hits_per_page: String(hits), aggregations: 'false',
    filter_map: JSON.stringify({ creator: { france24: 'inc' }, language: { French: 'inc' } }),
  });
  return `https://archive.org/services/search/beta/page_production/?${p}`;
}

/** About `span` words each side of the words found, marked {{{…}}} by the search. */
function excerpt(raw, phrase, span = 13) {
  // Pieces of colour tags cut in two by the search: ="#00ffff"> or 00">.
  const text = clean(raw.replace(/<\/?font[^>]*>/g, ' ').replace(/[\w="#]*">/g, ' … '), 4000)
    // The search glues pieces of captions together: "là.ans", "maison}}}?le".
    .replace(/\}\}\}\p{L}+/gu, '}}} …').replace(/([.?!])\p{Ll}\p{L}*/gu, '$1 …');
  const words = text.split(' ');
  const i = words.findIndex((w) => w.includes('{{{'));
  if (i < 0) return null;
  const compound = !phrase.includes(' ') && (/[\p{L}]-\{\{\{/u.test(words[i]) || /\}\}\}-\p{L}/u.test(words[i]));
  if (compound) return null; // "Maison-Blanche" is not "maison"
  const found = (text.match(/\{\{\{.*?\}\}\}(?:\s+\{\{\{.*?\}\}\})*/) || [''])[0].replace(/[{}]/g, '');
  // The word itself, or its plural or feminine: the search also returns cousins.
  const bare = (t) => fold(t).replace(/[^a-z' -]/g, '').trim();
  const want = bare(phrase);
  const got = bare(found.split(/\s+/).slice(0, want.split(' ').length).join(' '));
  if (got !== want && ![`${want}s`, `${want}x`, `${want}e`, `${want}es`].includes(got)) return null;
  const a = Math.max(0, i - span);
  const b = Math.min(words.length, i + phrase.split(' ').length + span);
  let out = words.slice(a, b).join(' ').replace(/[{}]/g, '').replace(/^[-–…\s,.;:?!]+/, '').replace(/(\s*…)+/g, ' …').replace(/ …[.,;:?!]+/g, ' …').trim();
  out = `${a > 0 ? '… ' : ''}${a > 0 ? out : out.charAt(0).toUpperCase() + out.slice(1)}${b < words.length && !out.endsWith('…') ? ' …' : ''}`;
  return { text: out.slice(0, 300), found, exact: got === want };
}

/** Address of the player for a few seconds of a broadcast. */
export const tvEmbed = (c, { earlier = 0, autoplay = false } = {}) => `https://archive.org/embed/${encodeURIComponent(c.id)}?start=${Math.max(0, c.start - earlier)}&end=${c.end}${autoplay ? '&autoplay=1' : ''}`;

/**
 * Short clips where the words are said, one per broadcast, best first:
 * [{ id, start, end, snippet, found, date, page, thumb, thumb2 }].
 */
export function parseTv(data, phrase, max = 6) {
  const hits = data?.response?.body?.hits?.hits;
  const seen = new Set();
  const out = [];
  for (const hit of Array.isArray(hits) ? hits : []) {
    const f = hit?.fields || {};
    const id = String(f.identifier || '');
    if (hit?.hit_type !== 'tv_clip' || !IA_ID.test(id) || seen.has(id)) continue;
    if (!(Array.isArray(f.language) ? f.language : []).includes('fre')) continue;
    const start = Number(f.start);
    if (!Number.isInteger(start) || start < 0 || start > 400000) continue;
    const raw = (Array.isArray(hit.highlight?.text) ? hit.highlight.text : []).join(' ');
    // The word looked up doesn't count: someone may well look up "guerre".
    const around = clean(raw.replace(/\{\{\{.*?\}\}\}/g, ' '), 6000);
    if (SENSITIVE.test(around)) continue;
    if (/\{\{\{chat\}\}\}[\s-]*gpt/i.test(raw)) continue; // the robot, not the cat
    const ex = excerpt(raw, phrase);
    if (!ex || !isFrench(around) || !isFrench(ex.text)) continue;
    const said = ex.text.slice(0, 60); // the same report is often broadcast twice
    if (seen.has(said)) continue;
    seen.add(id).add(said);
    const img = String(f.__img__ || '');
    const at = raw.indexOf('{{{');
    const report = /<\/?font/.test(raw.slice(Math.max(0, at - 80), at + 80));
    const from = Math.max(0, start - (report ? LEAD.report : LEAD.live));
    out.push({
      id, start: from, end: start + TAIL, snippet: ex.text, found: ex.found, author: 'France 24',
      rank: (ex.exact ? 0 : 3) + (report ? 0 : 1) + Math.min(4, (around.match(HEAVY) || []).length) * 1.5,
      date: typeof f.date === 'string' && /^\d{4}-\d{2}-\d{2}/.test(f.date) ? f.date.slice(0, 10) : '',
      page: `https://archive.org/details/${encodeURIComponent(id)}/start/${from}/end/${from + 60}`,
      thumb: /^\/download\/[A-Za-z0-9_./-]{1,300}\.jpg$/.test(img) ? `https://archive.org${img}` : '',
      thumb2: `https://archive.org/services/img/${encodeURIComponent(id)}`,
    });
  }
  return out.map((c, i) => ({ c, i })).sort((a, b) => a.c.rank - b.c.rank || a.i - b.i).slice(0, max).map((x) => x.c);
}
