// Workshop · Intonation: the music of French sentences.
//  • Short answers: oui or si? moi aussi or moi non plus? Pick the right one.
//  • Focus: English stresses a word, French moves it to the front with
//    "c'est… qui / que"; find the meaning, or the sentence that says it.
//  • Up or down: does the voice go up or down at the end?
import { get } from './settings.js';
import { h, live } from './dom.js';
import { addReview, registerDeck } from './review.js';
import { shuffle } from './bank.js';
import { withSayIt } from './sayit.js';

let data = null;
let loading = null;
const state = { view: 'tags', run: null };

function load() {
  loading ??= fetch('intonation.json').then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json(); })
    .then((d) => { data = d; return deckItems(); })
    .catch((e) => { loading = null; throw e; });
  return loading;
}

const TONE = {
  up: { arrow: '↗', label: 'It goes up' },
  down: { arrow: '↘', label: 'It goes down' },
  updown: { arrow: '↗↘', label: 'Up, then down' },
};

const VIEWS = {
  tags: {
    title: 'Short answers',
    lead: 'French has two words for “yes”, and “me too” changes with the sentence before it. These little answers come up in every conversation.',
    rules: [
      ['Si, not oui', 'To say yes to a negative question: “Tu ne viens pas ? – Si !”'],
      ['Moi aussi', 'You agree with a positive sentence: “J’adore ça. – Moi aussi.”'],
      ['Moi non plus', 'You agree with a negative one: “Je n’aime pas ça. – Moi non plus.”'],
      ['Moi si / pas moi', 'You differ. After a negative sentence: moi si. After a positive one: pas moi.'],
    ],
  },
  stress: {
    title: 'Focus',
    lead: 'English stresses a word with the voice: “PAUL paid.” French keeps an even rhythm and changes the sentence instead: “C’est Paul qui a payé.”',
    rules: [
      ['C’est… qui', 'To point at the subject, the one who does it.'],
      ['C’est… que', 'To point at anything else: the object, the time, the place.'],
      ['Moi, je…', 'To compare yourself with others: say “moi” first, then “je”.'],
    ],
  },
  tones: {
    title: 'Up or down',
    lead: 'Each group of words ends slightly higher, and the sentence ends low. A question without a question word goes up at the very end: that is all that makes it a question.',
    rules: [
      ['↗ Yes or no?', '“Tu viens ?”: the voice goes up on the last syllable.'],
      ['↘ Where, when, why…', '“Où tu habites ?”: the voice starts high and comes down.'],
      ['↗↘ Two parts, a list', 'Up at the end of each part, down at the end of the last one.'],
    ],
  },
};

function rulesCard(v) {
  return h('section', { class: 'card rules' },
    h('p', {}, v.lead),
    h('dl', { class: 'rgrid' }, v.rules.map(([a, b]) => [h('dt', {}, a), h('dd', {}, b)])));
}

// --------------------------------------------------------------- quizzes
function tagQuestions() {
  return shuffle([...data.tags]).slice(0, get('round')).map((t) => ({ kind: 'tag', item: t, right: t.tag, options: shuffle([t.tag, ...t.wrong]) }));
}

function stressQuestions() {
  const out = [];
  for (const g of data.stress) {
    for (const x of g.items) {
      const others = shuffle(g.items.filter((y) => y !== x)).slice(0, 3);
      out.push(Math.random() < 0.5
        ? { kind: 'meaning', g, x, right: x.meaning, options: shuffle([x.meaning, ...others.map((y) => y.meaning)]) }
        : { kind: 'word', g, x, right: x.s, options: shuffle([x.s, ...others.map((y) => y.s)]) });
    }
  }
  return shuffle(out).slice(0, get('round'));
}

function toneQuestions() {
  return shuffle([...data.tones]).slice(0, get('round')).map((t) => ({ kind: 'tone', item: t, right: t.tone, options: ['up', 'down', 'updown'] }));
}

/** The sentence with its focus in bold: "C'est *Paul* qui a payé." */
const focus = (x) => h('p', { class: 'qsentence stressed', lang: 'fr' }, x.show.split(/\*([^*]+)\*/).map((p, i) => (i % 2 ? h('b', {}, p) : p)));

function listen(ctx, text) {
  const b = h('button', { type: 'button', class: 'form-btn', 'aria-label': `Listen: “${text}”` }, h('span', { class: 'mini-ic', 'aria-hidden': 'true' }), 'Listen');
  b.addEventListener('click', () => ctx.playSentence(text, b));
  return withSayIt(b, text);
}

function questionView(ctx, render) {
  const run = state.run;
  const q = run.qs[run.i];
  const out = h('div', { class: 'feedback', 'aria-live': 'polite' });
  const answer = (given, buttons, chosen) => {
    if (run.answered) return;
    run.answered = true;
    const ok = given === q.right;
    run.done++;
    if (ok) run.score++; else addReview('intonation', q.item?.id || q.x.id);
    for (const b of buttons) {
      b.disabled = true;
      if (b.dataset.v === q.right) b.classList.add('right');
      else if (b === chosen) b.classList.add('wrong');
    }
    const nextB = h('button', { type: 'button', class: 'primary' }, run.i >= run.qs.length - 1 ? 'See your score' : 'Next →');
    nextB.addEventListener('click', () => { run.i++; run.answered = false; render(); });
    out.replaceChildren(h('p', { class: ok ? 'good' : 'bad' }, ok ? 'Well done!' : 'Not quite.'), ...explain(q, ctx), nextB);
    nextB.focus({ preventScroll: true });
  };
  let prompt;
  let choices;
  if (q.kind === 'tag') {
    const [a, b] = q.item.s.split('___');
    prompt = [h('p', { class: 'note' }, 'What do you answer?'), h('p', { class: 'qsentence', lang: 'fr' }, a, h('span', { class: 'blank' }, '_____'), b)];
    const buttons = q.options.map((o) => h('button', { type: 'button', class: 'opt', lang: 'fr', 'data-v': o }, o));
    buttons.forEach((b) => b.addEventListener('click', () => answer(b.dataset.v, buttons, b)));
    choices = h('div', { class: 'opts two' }, buttons);
  } else if (q.kind === 'meaning') {
    prompt = [h('p', { class: 'note' }, 'What does this sentence mean, exactly?'), focus(q.x)];
    const buttons = q.options.map((o) => h('button', { type: 'button', class: 'opt', 'data-v': o }, o));
    buttons.forEach((b) => b.addEventListener('click', () => answer(b.dataset.v, buttons, b)));
    choices = h('div', { class: 'opts' }, buttons);
  } else if (q.kind === 'word') {
    prompt = [h('p', { class: 'note' }, 'How do you say this?'), h('p', { class: 'qbig' }, `“${q.x.meaning}”`)];
    const buttons = q.options.map((o) => h('button', { type: 'button', class: 'opt', lang: 'fr', 'data-v': o }, o));
    buttons.forEach((b) => b.addEventListener('click', () => answer(b.dataset.v, buttons, b)));
    choices = h('div', { class: 'opts' }, buttons);
  } else {
    prompt = [h('p', { class: 'note' }, 'At the end of this sentence, the voice…'), h('p', { class: 'qbig', lang: 'fr' }, q.item.fr)];
    const buttons = q.options.map((o) => h('button', { type: 'button', class: 'opt tone', 'data-v': o }, h('span', { class: 'arrow' }, TONE[o].arrow), TONE[o].label));
    buttons.forEach((b) => b.addEventListener('click', () => answer(b.dataset.v, buttons, b)));
    choices = h('div', { class: 'opts tones3' }, buttons);
  }
  const pct = Math.round((run.done / run.qs.length) * 100);
  return [
    h('div', { class: 'pbar' }, h('span', { class: 'pfill', 'data-pct': String(pct) }), h('span', { class: 'plabel' }, `${run.done} / ${run.qs.length} · ${run.score} right`)),
    h('section', { class: 'card quiz' }, prompt, choices, out),
    h('div', { class: 'row' }, h('button', { type: 'button', class: 'link-btn', onclick: () => { state.run = null; render(); } }, '← Stop')),
  ];
}

function explain(q, ctx) {
  if (q.kind === 'tag') return [h('p', { class: 'fr', lang: 'fr' }, h('strong', {}, q.item.full), ' ', listen(ctx, q.item.full)), h('p', {}, q.item.note)];
  if (q.kind === 'tone') return [h('p', { class: 'fr', lang: 'fr' }, h('span', { class: 'arrow big' }, TONE[q.item.tone].arrow), ' ', q.item.fr, ' ', listen(ctx, q.item.fr)), h('p', {}, q.item.note)];
  return [focus(q.x), h('p', {}, listen(ctx, q.x.s)), h('p', {}, h('strong', {}, q.x.meaning))];
}

function results(render) {
  const run = state.run;
  const again = h('button', { type: 'button', class: 'primary' }, 'Try again');
  again.addEventListener('click', () => { start(); render(); });
  return [h('section', { class: 'card result' },
    h('p', { class: 'big-score' }, `${run.score} / ${run.qs.length}`),
    h('p', {}, run.score === run.qs.length ? 'Perfect!' : 'The questions you missed go to your reviews.'),
    h('div', { class: 'row' }, again, h('button', { type: 'button', class: 'ghost', onclick: () => { state.run = null; render(); } }, 'Back')))];
}

function start() {
  const qs = state.view === 'tags' ? tagQuestions() : state.view === 'stress' ? stressQuestions() : toneQuestions();
  state.run = { qs, i: 0, score: 0, done: 0, answered: false };
}

/** Examples to read before the quiz. */
function examples(ctx) {
  if (state.view === 'tags') {
    return h('ul', { class: 'exlist' }, data.tags.slice(0, 6).map((t) => h('li', { lang: 'fr' }, t.full, ' ', listen(ctx, t.full))));
  }
  if (state.view === 'stress') {
    const g = data.stress[0];
    return h('ul', { class: 'exlist stresslist' }, g.items.map((x) => h('li', {}, focus(x), h('span', { class: 'en' }, x.meaning), ' ', listen(ctx, x.s))));
  }
  return h('ul', { class: 'exlist' }, data.tones.slice(0, 8).map((t) => h('li', { lang: 'fr' }, h('span', { class: 'arrow' }, TONE[t.tone].arrow), ' ', t.fr, ' ', listen(ctx, t.fr))));
}

export async function mountIntonation(root, ctx) {
  root.replaceChildren(h('div', { class: 'skel big' }));
  try { await load(); } catch {
    root.replaceChildren(h('p', { class: 'msg' }, 'The exercises could not be loaded. Check your connection.'));
    return;
  }
  const render = () => {
    const tabs = h('div', { class: 'segs', role: 'group', 'aria-label': 'Part' }, Object.entries(VIEWS).map(([k, v]) => {
      const b = h('button', { type: 'button', class: 'seg', 'aria-pressed': String(state.view === k) }, v.title);
      b.addEventListener('click', () => { state.view = k; state.run = null; render(); });
      return b;
    }));
    const head = h('div', { class: 'vhead' }, ctx.header(), h('p', { class: 'note' }, 'The music of the sentence: the little answers, the word you point at, the voice that goes up or down.'), tabs);
    let body;
    if (!state.run) {
      const go = h('button', { type: 'button', class: 'primary big' }, 'Practise (', live(() => String(get('round'))), ' questions)');
      go.addEventListener('click', () => { start(); render(); });
      body = [rulesCard(VIEWS[state.view]), h('section', { class: 'card' }, h('h2', {}, 'Examples'), examples(ctx)), h('div', { class: 'row' }, go)];
    } else if (state.run.i >= state.run.qs.length) body = results(render);
    else body = questionView(ctx, render);
    root.replaceChildren(head, ...body);
    for (const el of root.querySelectorAll('.pfill')) el.style.width = `${el.dataset.pct}%`;
  };
  render();
}

// Reviews: every tag, tone and stressed meaning is a card.
function deckItems() {
  const m = new Map();
  for (const t of data.tags) m.set(t.id, { kind: 'tag', t });
  for (const t of data.tones) m.set(t.id, { kind: 'tone', t });
  for (const g of data.stress) for (const x of g.items) m.set(x.id, { kind: 'stress', g, x });
  return m;
}
registerDeck({
  id: 'intonation',
  title: 'Intonation',
  load,
  flash: (it, ctx) => {
    if (it.kind === 'tag') {
      const [a, b] = it.t.s.split('___');
      return { front: [h('p', { class: 'fq' }, 'What do you answer?'), h('p', { class: 'qsentence', lang: 'fr' }, a, h('span', { class: 'blank' }, '_____'), b)],
        back: [h('p', { class: 'fa', lang: 'fr' }, it.t.full, ' ', listen(ctx, it.t.full)), h('p', {}, it.t.note)] };
    }
    if (it.kind === 'tone') {
      return { front: [h('p', { class: 'fq' }, 'Does the voice go up or down?'), h('p', { class: 'qbig', lang: 'fr' }, it.t.fr)],
        back: [h('p', { class: 'fa' }, h('span', { class: 'arrow big' }, TONE[it.t.tone].arrow), ' ', TONE[it.t.tone].label), h('p', {}, it.t.note)] };
    }
    return { front: [h('p', { class: 'fq' }, 'What does it mean?'), focus(it.x)], back: [h('p', { class: 'fa' }, it.x.meaning)] };
  },
});
