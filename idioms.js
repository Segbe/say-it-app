// Module "Expressions": everyday French expressions by theme: meaning, closest
// English one, word-for-word translation, example, and real people saying them
// (Tatoeba recordings, literal uses filtered out). Exercises: the meaning, the
// French expression, fill the gap. Missed answers go to the reviews.
import { h } from './dom.js';
import { createBank, marked, matcher, blanked, wordRe, wikiUrl } from './bank.js';
import { withSayIt } from './sayit.js';

const re = (it) => matcher(it.match);
const spoken = (it) => it.fr;

export function listenButton(ctx, text, label = 'Listen') {
  const b = h('button', { type: 'button', class: 'form-btn', 'aria-label': `Listen: “${text}”` },
    h('span', { class: 'mini-ic', 'aria-hidden': 'true' }), label);
  b.addEventListener('click', () => ctx.speak(text, undefined, b));
  return withSayIt(b, text);
}

const example = (it, ctx) => h('div', { class: 'iex' },
  h('p', { class: 'fr', lang: 'fr' }, marked(it.ex.fr, re(it)), ' ', ctx.sayButton(it.ex.fr)),
  h('p', { class: 'en' }, it.ex.en));

export const idiomsBank = createBank({
  id: 'idioms',
  url: 'idioms.json',
  list: 'idioms',
  store: 'si.idioms.v1',
  title: 'Expressions',
  accent: 'acc-idioms',
  word: { one: 'expression', many: 'expressions', known: 'known', knownMany: 'known' },
  placeholder: 'Search an expression (French or English)…',
  intro: (d, known) => `${d.count} everyday French expressions in ${d.themes.length} themes: what they mean, the closest English one, the word-for-word picture, and real people saying them.${known ? ` You know ${known}.` : ''}`,
  summary: (it) => [it.fr, it.equiv],
  search: (it) => [it.fr, it.equiv, it.sens, it.lit],
  body: (it, ctx) => [
    h('div', { class: 'row ilisten' }, listenButton(ctx, spoken(it))),
    h('dl', { class: 'idl' },
      h('dt', {}, 'Meaning'), h('dd', {}, it.sens),
      h('dt', {}, 'In English'), h('dd', {}, h('strong', {}, it.equiv)),
      h('dt', {}, 'Word for word'), h('dd', {}, h('i', {}, it.lit)),
      it.reg !== 'everyday' ? [h('dt', {}, 'Register'), h('dd', {}, it.reg)] : null),
    example(it, ctx),
    it.tip ? h('p', { class: 'itip' }, h('strong', {}, 'Pronunciation: '), it.tip) : null,
    it.note ? h('p', { class: 'itip' }, h('strong', {}, 'Good to know: '), it.note) : null,
  ],
  media: (it) => ({
    tv: it.search[0],
    forms: it.search,
    opts: { level: 'h3', limit: 4, phrase: true, match: it.match, avoid: it.avoid, what: 'this expression' },
  }),
  links: (it, ctx) => [
    ctx.canOpen(it.ew) ? h('button', { type: 'button', class: 'link-btn', onclick: () => ctx.openWord(it.ew) }, 'Open in the dictionary →') : null,
    h('a', { href: wikiUrl('fr.wiktionary.org', it.ew), rel: 'noopener noreferrer' }, 'Wiktionnaire'),
    it.frw ? h('a', { href: wikiUrl('en.wiktionary.org', it.frw), rel: 'noopener noreferrer' }, 'Wiktionary') : null,
  ].filter(Boolean),
  modes: {
    sens: {
      title: 'The meaning', desc: 'A French expression: choose what it means.', lang: 'fr',
      prompt: (it, ctx) => [h('p', { class: 'note' }, 'What does this expression mean?'),
        h('p', { class: 'qbig', lang: 'fr' }, it.fr, ' ', listenButton(ctx, spoken(it), ''))],
      right: (it) => it.sens, field: (x) => x.sens,
    },
    equiv: {
      title: 'The French expression', desc: 'An English phrase: find the French expression.',
      prompt: (it) => [h('p', { class: 'note' }, 'Which French expression means:'), h('p', { class: 'qbig' }, it.equiv)],
      right: (it) => it.fr, field: (x) => x.fr,
    },
    complete: {
      title: 'Fill the gap', desc: 'A word of the expression is missing: find it.',
      prompt: (it) => [h('p', { class: 'note' }, 'Complete the expression:'),
        h('p', { class: 'qsentence', lang: 'fr' }, blanked(it.ex.fr, wordRe([it.key]))),
        h('p', { class: 'en' }, it.ex.en)],
      right: (it) => it.key, field: (x) => x.key,
    },
  },
  feedback: (it, ctx) => [
    h('p', { class: 'row' }, listenButton(ctx, spoken(it))),
    h('p', {}, h('strong', {}, it.equiv), ': ', it.sens),
    h('p', { class: 'fr', lang: 'fr' }, marked(it.ex.fr, re(it)), ' ', ctx.sayButton(it.ex.fr)),
  ],
  flash: (it, ctx) => ({
    front: [h('p', { class: 'fq' }, 'What does this expression mean?'),
      h('p', { class: 'qbig', lang: 'fr' }, it.fr, ' ', listenButton(ctx, spoken(it), ''))],
    back: [h('p', { class: 'fa' }, h('strong', {}, it.equiv)), h('p', {}, it.sens), example(it, ctx)],
  }),
});

export const mountIdioms = (el, ctx) => idiomsBank.mount(el, ctx);
