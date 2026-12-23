// Workshop · Verbs + à, de…: everyday verbs and the little word that follows
// them (penser à, avoir besoin de), or the one English has and French doesn't
// (écouter, attendre). Each card: meaning, construction, example, real people
// saying it. Exercises: the meaning, the French verb, the missing word.
import { h } from './dom.js';
import { createBank, marked, matcher, shuffle, wikiUrl } from './bank.js';
import { listenButton } from './idioms.js';

const re = (it) => matcher(it.match);
const verbOf = (it) => it.fr.replace(/^(se |s’|s')/, '').split(' ')[0];
const LABEL = { à: 'à', de: 'de', '-': 'nothing', en: 'en', sur: 'sur', avec: 'avec', dans: 'dans', par: 'par', pour: 'pour', contre: 'contre' };
const HOW = {
  à: 'Followed by à. With a noun: au, à la, aux. Replacing a thing: y (“j’y pense”); a person: à lui, à elle… or lui, leur.',
  de: 'Followed by de. With a noun: du, de la, des. Replacing a thing: en (“j’en ai besoin”); a person: de lui, d’elle…',
  '-': 'Nothing between the verb and what follows, where English needs a word. Replacing it: le, la, les.',
};

/** The example with the little word hidden: "Je pense ___ mes vacances." */
function particleBlank(it) {
  const [a, b] = it.gap.split('___');
  return [a, h('span', { class: 'blank', 'aria-label': 'missing word' }, '___'), b];
}

const example = (it, ctx) => h('div', { class: 'iex' },
  h('p', { class: 'fr', lang: 'fr' }, marked(it.ex.fr, re(it)), ' ', ctx.sayButton(it.ex.fr)),
  h('p', { class: 'en' }, it.ex.en));

export const phrasalBank = createBank({
  id: 'phrasal',
  url: 'phrasal.json',
  list: 'items',
  store: 'si.phrasal.v1',
  title: 'Verbs + à, de…',
  accent: 'acc-phrasal',
  word: { one: 'verb', many: 'verbs', known: 'known', knownMany: 'known' },
  placeholder: 'Search a verb (French or English)…',
  intro: (d, known) => `${d.count} everyday verbs in ${d.themes.length} themes. English says “think about”, French says “penser à”; English “listens to”, French just “écoute”. Learn the verb with its little word.${known ? ` You know ${known}.` : ''}`,
  summary: (it) => [it.fr, it.equiv],
  search: (it) => [it.fr, it.equiv, it.sens],
  body: (it, ctx) => [
    h('div', { class: 'row ilisten' }, listenButton(ctx, it.fr)),
    h('dl', { class: 'idl' },
      h('dt', {}, 'Meaning'), h('dd', {}, it.sens),
      h('dt', {}, 'Built with'), h('dd', {}, h('span', { class: `pill ${it.particle === '-' ? 'insep' : 'sep'}` }, LABEL[it.particle]), ' ', HOW[it.particle] || '')),
    example(it, ctx),
    it.note ? h('p', { class: 'itip' }, h('strong', {}, 'Good to know: '), it.note) : null,
  ],
  media: (it) => ({
    tv: it.search[0],
    forms: it.search,
    opts: { level: 'h3', limit: 4, phrase: true, match: it.match, avoid: it.avoid, what: 'this verb' },
  }),
  links: (it, ctx) => [
    ctx.canOpen(verbOf(it)) ? h('button', { type: 'button', class: 'link-btn', onclick: () => ctx.openWord(verbOf(it)) }, `Say “${verbOf(it)}” →`) : null,
    h('a', { href: wikiUrl('fr.wiktionary.org', it.ew), rel: 'noopener noreferrer' }, 'Wiktionnaire'),
  ].filter(Boolean),
  modes: {
    sens: {
      title: 'The meaning', desc: 'A French verb: choose its translation.', lang: 'en',
      prompt: (it, ctx) => [h('p', { class: 'note' }, 'What does this verb mean?'),
        h('p', { class: 'qbig', lang: 'fr' }, it.fr, ' ', listenButton(ctx, it.fr, ''))],
      right: (it) => it.equiv, field: (x) => x.equiv,
    },
    equiv: {
      title: 'In French', desc: 'An English verb: find the French one.',
      prompt: (it) => [h('p', { class: 'note' }, 'How do you say this in French?'), h('p', { class: 'qbig' }, it.equiv)],
      right: (it) => it.fr,
      options: (it, list) => shuffle(list.filter((x) => x.id !== it.id)).slice(0, 3).map((x) => x.fr),
    },
    particle: {
      title: 'The little word', desc: 'A sentence with a gap: à, de… or nothing at all?',
      prompt: (it) => [h('p', { class: 'note' }, 'Which word is missing? (Choose “nothing” if there is none.)'),
        h('p', { class: 'qsentence', lang: 'fr' }, particleBlank(it)),
        h('p', { class: 'en' }, it.ex.en)],
      right: (it) => it.fill,
      options: (it) => it.wrong,
      two: true,
    },
  },
  feedback: (it, ctx) => [
    h('p', { class: 'row' }, listenButton(ctx, it.fr)),
    h('p', {}, h('strong', {}, it.equiv), ': ', it.sens),
    h('p', { class: 'fr', lang: 'fr' }, marked(it.ex.fr, re(it)), ' ', ctx.sayButton(it.ex.fr)),
  ],
  flash: (it, ctx) => ({
    front: [h('p', { class: 'fq' }, 'What does this verb mean?'), h('p', { class: 'qbig', lang: 'fr' }, it.fr, ' ', listenButton(ctx, it.fr, ''))],
    back: [h('p', { class: 'fa' }, h('strong', {}, it.equiv)), h('p', {}, it.sens), example(it, ctx)],
  }),
});
