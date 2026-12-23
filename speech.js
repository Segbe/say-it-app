// Atelier · Le parler naturel: how English really sounds in a sentence
// (weak forms, contractions, linking, assimilation, elision, informal forms).
//  • Comprendre: each sentence as written, then as heard, and why.
//  • Dictée: listen, type what you hear, see word by word what you got.
//    "I'm" and "I am", "gonna" and "going to" both count as right.
import { get } from './settings.js';
import { h, live } from './dom.js';
import { playUrl, stopAudio } from './audio.js';
import { addReview, registerDeck, reviewToggle } from './review.js';
import { shuffle } from './bank.js';
import { norm } from './score.js';
import { fold } from './lexicon.js';
import { sayIt } from './sayit.js';

let data = null;
let loading = null;
let byId = null;
const state = { view: 'learn', cat: null, run: null, dictCat: '' };

function load() {
  loading ??= fetch('speech.json').then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json(); })
    .then((d) => { data = d; byId = new Map(d.items.map((x) => [x.id, x])); state.cat ??= d.cats[0].id; return byId; })
    .catch((e) => { loading = null; throw e; });
  return loading;
}

// --------------------------------------------------- answer checking
// Same word rules as "Say it" (score.js): contractions, gonna, digits…
export { norm };

const eq = (x, y) => x === y || fold(x) === fold(y);
/** What was typed, against the sentence as written, as people say it ("J’ai
 * pas compris") and as written without “ne”: the closest one counts. */
export function judgeTyped(it, typed) {
  const said = it.heard.replace(/‿/g, ' ');
  const ways = [it.fr, said, said.replace(/\bplu\b/, 'plus').replace(/asque/, 'arce que').replace(/asqu’/, 'arce qu’'), it.fr.replace(/(?<!\p{L})[Nn](?:e |’)/gu, '')];
  return ways.map((w) => diff(w, typed)).sort((a, b) => Number(b.right) - Number(a.right) || b.ok.filter(Boolean).length / b.words.length - a.ok.filter(Boolean).length / a.words.length)[0];
}
/** Which expected words were typed (longest common subsequence). */
export function diff(expected, typed) {
  const a = norm(expected);
  const b = norm(typed);
  const L = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) L[i][j] = eq(a[i], b[j]) ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const ok = new Array(a.length).fill(false);
  for (let i = 0, j = 0; i < a.length && j < b.length;) {
    if (eq(a[i], b[j])) { ok[i] = true; i++; j++; } else if (L[i + 1][j] >= L[i][j + 1]) i++; else j++;
  }
  return { words: a, ok, extra: b.length - L[0][0], right: L[0][0] === a.length && b.length === a.length };
}

// ---------------------------------------------------------------- views
const catOf = (id) => data.cats.find((c) => c.id === id);

/** speech/<id>.mp3: the moment somebody said it, cut out of a real conversation
 * (data/speech/voices.json). Slower: the same voice, never another one. */
const SLOWER = 0.65;
function hear(it, slower, label, main) {
  const b = h('button', { type: 'button', class: `play ${main ? '' : 'quiet'}`.trim() }, h('span', { class: 'ic', 'aria-hidden': 'true' }), label);
  b.addEventListener('click', () => playUrl(`speech/${it.id}.mp3`, b, slower ? SLOWER : 1));
  return b;
}
const both = (it) => h('div', { class: 'row spplay' }, hear(it, false, 'Listen', true), hear(it, true, 'Slower'));
const english = (it) => h('p', { class: 'spen' }, it.en);
const voiceOf = (it) => h('p', { class: 'note spby' }, `Real recording: ${it.by}`);

function heardLine(it) {
  return h('p', { class: 'heard', lang: 'fr' }, h('span', { class: 'hlabel' }, 'you hear'), h('span', { class: 'hbubble' }, it.heard), h('span', { class: 'hipa' }, `/${it.ipa}/`));
}

function sentenceCard(it) {
  return h('article', { class: 'card spcard' },
    h('p', { class: 'spwritten', lang: 'fr' }, it.fr, ' ', sayIt(it.fr)),
    english(it),
    heardLine(it),
    both(it),
    h('p', { class: 'spnote' }, it.note),
    voiceOf(it),
    h('div', { class: 'row' }, reviewToggle('speech', it.id)));
}

function learnView(render) {
  const c = catOf(state.cat) || data.cats[0];
  const n = data.cats.indexOf(c);
  const chips = h('div', { class: 'gchips' }, data.cats.map((x, i) => {
    const b = h('button', { type: 'button', class: 'gchip', 'aria-pressed': String(x.id === c.id) }, h('span', { class: 'gnum' }, String(i + 1)), x.title);
    b.addEventListener('click', () => { state.cat = x.id; render(); });
    return b;
  }));
  const cards = c.ids.map((id) => sentenceCard(byId.get(id)));
  const next = n < data.cats.length - 1 ? h('button', { type: 'button', class: 'ghost', onclick: () => { state.cat = data.cats[n + 1].id; render(); window.scrollTo({ top: 0, behavior: 'smooth' }); } }, `${data.cats[n + 1].title} →`) : null;
  const dictate = h('button', { type: 'button', class: 'primary', onclick: () => { state.view = 'dict'; state.dictCat = c.id; startDictation(c.ids); render(); } }, 'Take the dictation for this theme');
  return [
    h('div', { class: 'stickybar' }, chips),
    h('section', { class: 'ghead card' }, h('p', { class: 'gkicker' }, `${n + 1} / ${data.cats.length} · ${c.ids.length} sentences`), h('h2', {}, c.title), h('p', {}, c.desc)),
    h('div', { class: 'splist' }, cards),
    h('div', { class: 'row gnav' }, dictate, next),
  ];
}

function startDictation(ids) {
  state.run = { items: shuffle([...ids]).slice(0, get('round')).map((id) => byId.get(id)), i: 0, score: 0, wrong: [], checked: false, plays: 0 };
}

function dictSetup(render) {
  const all = h('button', { type: 'button', class: 'gchip', 'aria-pressed': String(state.dictCat === '') }, 'Mix everything');
  all.addEventListener('click', () => { state.dictCat = ''; render(); });
  const chips = h('div', { class: 'gchips' }, all, data.cats.map((x) => {
    const b = h('button', { type: 'button', class: 'gchip', 'aria-pressed': String(state.dictCat === x.id) }, x.title);
    b.addEventListener('click', () => { state.dictCat = x.id; render(); });
    return b;
  }));
  const ids = state.dictCat ? catOf(state.dictCat).ids : data.items.map((x) => x.id);
  const go = h('button', { type: 'button', class: 'primary big' }, live(() => `Start the dictation (${Math.min(get('round'), ids.length)} sentences)`));
  go.addEventListener('click', () => { startDictation(ids); render(); });
  return [
    h('section', { class: 'card dhow' },
      h('h2', {}, 'Dictation'),
      h('p', {}, 'Listen to a sentence as many times as you like, then write it, in full or as you hear it: “J’ai pas compris” counts too. Accents are checked gently: a missing one does not count as a mistake.'),
      h('p', { class: 'note' }, 'The voices are real people talking, with the room around them. “Slower” helps if it goes too fast.')),
    h('div', { class: 'stickybar' }, chips),
    h('div', { class: 'row' }, go),
  ];
}

function dictQuestion(render) {
  const run = state.run;
  const it = run.items[run.i];
  const play = hear(it, false, 'Listen', true);
  play.classList.add('bigplay');
  play.addEventListener('click', () => { run.plays++; play.lastChild.textContent = 'Listen again'; });
  const input = h('input', { type: 'text', class: 'dinput', lang: 'fr', placeholder: 'Write what you hear…', 'aria-label': 'What you hear', autocomplete: 'off', autocapitalize: 'sentences', spellcheck: 'false', enterkeyhint: 'done' });
  const out = h('div', { class: 'feedback', 'aria-live': 'polite' });
  const check = h('button', { type: 'button', class: 'primary' }, 'Check');
  const reveal = h('button', { type: 'button', class: 'link-btn' }, 'I don’t know');
  const finish = (given) => {
    if (run.checked) return;
    run.checked = true;
    input.readOnly = true;
    check.hidden = reveal.hidden = true;
    const d = judgeTyped(it, given);
    if (d.right) run.score++; else { run.wrong.push(it); addReview('speech', it.id); }
    const nextB = h('button', { type: 'button', class: 'primary' }, run.i >= run.items.length - 1 ? 'See your score' : 'Next →');
    nextB.addEventListener('click', () => { run.i++; run.checked = false; run.plays = 0; render(); });
    out.replaceChildren(
      h('p', { class: d.right ? 'good' : 'bad' }, d.right ? 'Perfect!' : given.trim() ? `${d.ok.filter(Boolean).length} word${d.ok.filter(Boolean).length > 1 ? 's' : ''} out of ${d.words.length}.` : 'Here it is:'),
      h('p', { class: 'dwords', lang: 'fr' }, d.words.map((w, i) => h('span', { class: d.ok[i] ? 'w ok' : 'w miss' }, w))),
      h('p', { class: 'spwritten', lang: 'fr' }, it.fr, ' ', sayIt(it.fr)),
      english(it),
      heardLine(it),
      both(it),
      h('p', { class: 'spnote' }, it.note),
      nextB);
    nextB.focus();
  };
  check.addEventListener('click', () => finish(input.value));
  reveal.addEventListener('click', () => finish(''));
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); finish(input.value); } });
  const pct = Math.round((run.i / run.items.length) * 100);
  const bar = h('div', { class: 'pbar' }, h('span', { class: 'pfill', 'data-pct': String(pct) }), h('span', { class: 'plabel' }, `${run.i + 1} / ${run.items.length} · ${run.score} right`));
  return [bar,
    h('section', { class: 'card quiz dict' },
      h('p', { class: 'gkicker' }, catOf(it.cat).title),
      h('div', { class: 'row' }, play, hear(it, true, 'Slower')),
      input,
      h('div', { class: 'row' }, check, reveal),
      out),
    h('div', { class: 'row' }, h('button', { type: 'button', class: 'link-btn', onclick: () => { state.run = null; render(); } }, '← Stop the dictation'))];
}

function dictResults(render) {
  const run = state.run;
  const again = h('button', { type: 'button', class: 'primary' }, 'Another dictation');
  again.addEventListener('click', () => { state.run = null; render(); });
  return [h('section', { class: 'card result' },
    h('p', { class: 'big-score' }, `${run.score} / ${run.items.length}`),
    h('p', {}, run.score === run.items.length ? 'A native speaker’s ear!' : 'The sentences you missed go to your reviews.'),
    run.wrong.length ? h('ul', { class: 'dmiss', lang: 'fr' }, run.wrong.map((x) => h('li', {}, x.fr))) : null,
    h('div', { class: 'row' }, again))];
}

export async function mountSpeech(root, ctx) {
  root.replaceChildren(h('div', { class: 'skel big' }));
  try { await load(); } catch {
    root.replaceChildren(h('p', { class: 'msg' }, 'The sentences could not be loaded. Check your connection.'));
    return;
  }
  const render = () => {
    const tabs = h('div', { class: 'segs', role: 'group', 'aria-label': 'Section' },
      ['learn', 'Understand', 'dict', 'Dictation'].reduce((acc, v, i, a) => {
        if (i % 2) return acc;
        const b = h('button', { type: 'button', class: 'seg', 'aria-pressed': String(state.view === v) }, a[i + 1]);
        b.addEventListener('click', () => { state.view = v; state.run = null; render(); });
        return [...acc, b];
      }, []));
    const head = h('div', { class: 'vhead' }, ctx.header(), h('p', { class: 'note' }, `${data.count} everyday sentences, ${data.cats.length} patterns. In spoken French words link up, shrink and disappear: learn to recognise them. The voices are real people, recorded in everyday conversations.`), tabs);
    let body;
    if (state.view === 'learn') body = learnView(render);
    else if (!state.run) body = dictSetup(render);
    else if (state.run.i >= state.run.items.length) body = dictResults(render);
    else body = dictQuestion(render);
    root.replaceChildren(head, ...body);
    for (const el of root.querySelectorAll('.pfill')) el.style.width = `${el.dataset.pct}%`;
    if (state.view === 'dict' && state.run && state.run.i < state.run.items.length) root.querySelector('.bigplay')?.focus({ preventScroll: true });
  };
  render();
  return () => stopAudio();
}

registerDeck({
  id: 'speech',
  title: 'Natural speech',
  load,
  flash: (it) => {
    const play = hear(it, false, 'Listen', true);
    return {
      front: [h('p', { class: 'fq' }, 'What do you hear?'), h('div', { class: 'row' }, play)],
      back: [h('p', { class: 'spwritten', lang: 'fr' }, it.fr, ' ', sayIt(it.fr)), english(it), heardLine(it), both(it), h('p', { class: 'spnote' }, it.note)],
    };
  },
});
