// Workshop · False friends: French words that look English but mean something
// else. Each card: what you might think, what it means, the French word you
// really want, an example, real people using it.
import { h } from './dom.js';
import { createBank, marked, blanked, wordRe, wikiUrl, shuffle } from './bank.js';
import { withSayIt } from './sayit.js';

const re = (it) => wordRe(it.forms);
/** First words of a meaning, for the answer buttons: "En fait, fr réalité." → "fr fait". */
const short = (s) => { const t = s.split(/[,;(.]/)[0].trim(); return t.charAt(0).toLowerCase() + t.slice(1); };
const firstDire = (it) => it.dire.split(/[,;(]/)[0].trim();

function hearButton(ctx, word) {
  const b = h('button', { type: 'button', class: 'form-btn', 'aria-label': `Listen: “${word}”` },
    h('span', { class: 'mini-ic', 'aria-hidden': 'true' }), 'Listen');
  b.addEventListener('click', () => ctx.playWord(word, b));
  return withSayIt(b, word);
}

/** The trap at a glance: what you think / what it means / how to say what you think. */
const trap = (it) => h('div', { class: 'trap' },
  h('div', { class: 'tno' }, h('span', { class: 'tlabel' }, 'It is not'), h('span', { class: 'tword' }, it.piege)),
  h('div', { class: 'tyes' }, h('span', { class: 'tlabel' }, 'It means'), h('span', { class: 'tword' }, short(it.sens))),
  h('div', { class: 'tsay' }, h('span', { class: 'tlabel' }, `To say “${it.piege}”`), h('span', { class: 'tword', lang: 'fr' }, it.dire)));

const example = (it, ctx) => h('div', { class: 'iex' },
  h('p', { class: 'fr', lang: 'fr' }, marked(it.ex.fr, re(it)), ' ', ctx.sayButton(it.ex.fr)),
  h('p', { class: 'en' }, it.ex.en));

const POS = { n: 'noun', nm: 'noun, masculine', nf: 'noun, feminine', v: 'verb', adj: 'adjective', adv: 'adverb' };

export const fauxamisBank = createBank({
  id: 'fauxamis',
  url: 'fauxamis.json',
  list: 'items',
  store: 'si.fauxamis.v1',
  title: 'False friends',
  accent: 'acc-fauxamis',
  word: { one: 'false friend', many: 'false friends', known: 'known', knownMany: 'known' },
  placeholder: 'Search a word (French or English)…',
  intro: (d, known) => `${d.count} French words that look English but mean something else: actuellement, librairie, sensible… For each one, the trap and the word you really want.${known ? ` You know ${known}.` : ''}`,
  summary: (it) => [it.fr, `≠ ${it.piege}`],
  // Its "Listen" plays the dictionary recording: look it up ahead of time.
  listenWord: (it) => it.fr,
  search: (it) => [it.fr, it.piege, it.sens, it.dire],
  body: (it, ctx) => [
    h('div', { class: 'row ilisten' }, hearButton(ctx, it.fr), h('span', { class: 'pos' }, POS[it.pos])),
    trap(it),
    h('p', {}, h('strong', {}, 'Meaning: '), it.sens),
    example(it, ctx),
    it.note ? h('p', { class: 'itip' }, h('strong', {}, 'Good to know: '), it.note) : null,
    it.tip ? h('p', { class: 'itip' }, h('strong', {}, 'Pronunciation: '), it.tip) : null,
  ],
  media: (it) => ({ forms: it.forms, opts: { level: 'h3', limit: 4, what: 'this word' } }),
  links: (it, ctx) => [
    ctx.canOpen(it.fr) ? h('button', { type: 'button', class: 'link-btn', onclick: () => ctx.openWord(it.fr) }, 'Full entry: pronunciation, definitions →') : null,
    h('a', { href: wikiUrl('fr.wiktionary.org', it.ew), rel: 'noopener noreferrer' }, 'Wiktionnaire'),
  ].filter(Boolean),
  modes: {
    sens: {
      title: 'The real meaning', desc: 'A French word: choose its meaning… without falling into the trap.', lang: 'fr',
      prompt: (it, ctx) => [h('p', { class: 'note' }, 'What does this word mean?'),
        h('p', { class: 'qbig', lang: 'fr' }, it.fr, ' ', hearButton(ctx, it.fr))],
      right: (it) => short(it.sens),
      // The French look-alike is always one of the wrong answers.
      options: (it, list) => {
        const right = short(it.sens).toLowerCase();
        const out = it.piege.toLowerCase() !== right ? [it.piege] : [];
        for (const x of shuffle(list.filter((y) => y.id !== it.id))) {
          const v = short(x.sens);
          if (out.length < 3 && v.toLowerCase() !== right && !out.some((o) => o.toLowerCase() === v.toLowerCase())) out.push(v);
        }
        return out;
      },
    },
    dire: {
      title: 'The right word', desc: 'An English word: how do you say it in French?',
      prompt: (it) => [h('p', { class: 'note' }, 'How do you say this in French?'), h('p', { class: 'qbig' }, `“${it.piege}”`)],
      right: (it) => firstDire(it),
      // The false friend itself is the trap.
      options: (it, list) => {
        const out = [it.fr];
        for (const x of shuffle(list.filter((y) => y.id !== it.id && y.pos[0] === it.pos[0]))) {
          const v = firstDire(x);
          if (out.length < 3 && v !== firstDire(it) && !out.includes(v)) out.push(v);
        }
        return out;
      },
    },
    complete: {
      title: 'Fill the gap', desc: 'The word is missing from the sentence: which one?',
      prompt: (it) => [h('p', { class: 'note' }, 'Which word is missing?'),
        h('p', { class: 'qsentence', lang: 'fr' }, blanked(it.ex.fr, wordRe([it.key]))),
        h('p', { class: 'en' }, it.ex.en)],
      right: (it) => it.key,
      field: (x, it) => (x.pos[0] === it.pos[0] ? x.key : null),
    },
  },
  feedback: (it, ctx) => [trap(it), example(it, ctx)],
  flash: (it, ctx) => ({
    front: [h('p', { class: 'fq' }, 'What does this word mean?'), h('p', { class: 'qbig', lang: 'fr' }, it.fr, ' ', hearButton(ctx, it.fr))],
    back: [trap(it), example(it, ctx)],
  }),
});
