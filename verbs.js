// Module "Verbs": the French verbs you meet every day, in families that
// conjugate alike.
//  • Learn: the families and verb cards: three key forms, translated
//    examples, the full table of six tenses (built from the Lefff), and one
//    tap to hear any form.
//  • Practise: (1) type a form ("nous" of prendre, present); (2) translate a
//    sentence and say which tense you used. Progress stays on this device.
import { get } from './settings.js';
import { h, live } from './dom.js';
import { sayButton, humanSentences, loadSentences } from './sentences.js';
import { watchCards } from './prefetch.js';
import { addReview, reviewToggle } from './review.js';
import { withSayIt } from './sayit.js';
import { fold } from './lexicon.js';

const TAG = {
  PR: { short: 'pres.', long: 'present', cls: 't-b' },
  PC: { short: 'p. comp.', long: 'passé composé', cls: 't-pp' },
  IM: { short: 'imperf.', long: 'imperfect', cls: 't-ps' },
  FU: { short: 'fut.', long: 'future', cls: 't-e' },
  CO: { short: 'cond.', long: 'conditional', cls: 't-ps' },
  SU: { short: 'subj.', long: 'subjunctive', cls: 't-pp' },
};
const TENSES = [['PR', 'Present'], ['PC', 'Passé composé'], ['IM', 'Imperfect'], ['FU', 'Future'], ['CO', 'Conditional'], ['SU', 'Subjunctive']];
const PERSONS = ['je', 'tu', 'il / elle', 'nous', 'vous', 'ils / elles'];
const STORE = 'si.verbs.v1';

let data = null;
let ctx = null; // { playWord(word, btn), speak(text), openWord(word) }
let root = null;
const state = { view: 'learn', group: 1, practiceGroup: 0, mode: 'forms', run: null, query: '' };
let stopWatch = () => {};
const sentOpts = { level: 'h3', limit: 5 };

const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
function loadProgress() { try { return JSON.parse(localStorage.getItem(STORE) || '{}') || {}; } catch { return {}; } }
function saveProgress(p) { try { localStorage.setItem(STORE, JSON.stringify(p)); } catch { /* private mode */ } }
function recordForms(inf, ok) {
  const p = loadProgress();
  p.forms ??= {};
  p.forms[inf] = ok ? 1 : 0;
  saveProgress(p);
}

const norm = (s) => s.toLowerCase().replace(/[’‘]/g, "'").replace(/[^\p{L}' -]+/gu, ' ').replace(/\s+/g, ' ').trim();
/** The verb alone: "nous prenons" → "prenons", "je me lève" → "me lève"; "j'ai pris" → "ai pris". */
const noSubject = (s) => norm(s).replace(/^(que |qu')/, '').replace(/^(je |j'|tu |il |elle |on |nous (?!nous)|vous (?!vous)|ils |elles )/, '');
/** Is this the right form? → 'yes' | 'accent' (only an accent is missing) | 'no' */
export function checkForm(answer, form) {
  // "nous nous levons" can be typed whole or without its subject.
  const goal = [norm(form), noSubject(form)];
  const a = [norm(answer), noSubject(answer)];
  if (!norm(answer)) return 'no';
  if (a.some((x) => goal.includes(x))) return 'yes';
  return a.some((x) => goal.some((g) => fold(g) === fold(x))) ? 'accent' : 'no';
}
/** The starred verb forms of a model answer: "J'*ai pris* le train" → ['ai pris']. */
export const starred = (fr) => [...fr.matchAll(/\*([^*]+)\*/g)].map((m) => norm(m[1]));
/** Does a free translation contain every starred verb form? */
export function usesForms(answer, fr) {
  const a = ` ${fold(norm(answer)).replace(/'/g, ' ')} `;
  return starred(fr).every((f) => a.includes(` ${fold(f).replace(/'/g, ' ')} `));
}

const sentence = (fr, cls) => fr.split(/\*([^*]+)\*/).map((part, i) => (i % 2 ? h('b', { class: `hl ${cls}` }, part) : part));
const rich = (t) => t.split(/\*([^*]+)\*/).map((part, i) => (i % 2 ? h('i', { lang: 'fr' }, part) : part));
const pill = (tag) => h('span', { class: `pill ${TAG[tag].cls}`, title: TAG[tag].long }, TAG[tag].short);
/** The six key forms shown on the card. */
const keyForms = (v) => [v.t.PR[0], v.t.PC[0]];

function listenButton(text, label) {
  const b = h('button', { type: 'button', class: 'form-btn', 'aria-label': `Listen: “${text}”` }, h('span', { class: 'mini-ic', 'aria-hidden': 'true' }), label ?? text);
  b.addEventListener('click', () => (/\s|'/.test(text) ? ctx.speak(text, undefined, b) : ctx.playWord(text, b)));
  return withSayIt(b, text, { mini: true });
}

// ------------------------------------------------------------------ views
function tabs() {
  const mk = (view, label) => {
    const b = h('button', { type: 'button', class: 'seg', 'aria-pressed': String(state.view === view) }, label);
    b.addEventListener('click', () => { state.view = view; state.run = null; render(); });
    return b;
  };
  return h('div', { class: 'segs', role: 'group', 'aria-label': 'Section' }, mk('learn', 'Learn'), mk('practice', 'Practise'));
}

function groupChips(current, onPick, withAll = false) {
  const chips = data.groups.map((g) => {
    const b = h('button', { type: 'button', class: 'gchip', 'aria-pressed': String(current === g.n) }, h('span', { class: 'gnum' }, String(g.n)), g.title);
    b.addEventListener('click', () => onPick(g.n));
    return b;
  });
  if (withAll) {
    const all = h('button', { type: 'button', class: 'gchip', 'aria-pressed': String(current === 0) }, 'All the verbs');
    all.addEventListener('click', () => onPick(0));
    chips.unshift(all);
  }
  return h('div', { class: 'gchips' }, chips);
}

/** The full conjugation: one tense at a time, so it fits on a phone. */
function table(v) {
  const body = h('table', { class: 'conj' });
  const segs = h('div', { class: 'gchips', role: 'group', 'aria-label': 'Tense' });
  const show = (k) => {
    segs.replaceChildren(...TENSES.map(([t, name]) => {
      const b = h('button', { type: 'button', class: 'gchip', 'aria-pressed': String(t === k) }, name);
      b.addEventListener('click', () => show(t));
      return b;
    }));
    body.replaceChildren(...v.t[k].map((f, i) => {
      if (!f) return null;
      const play = h('button', { type: 'button', class: 'form-btn', 'aria-label': `Listen: “${f}”` }, h('span', { class: 'mini-ic', 'aria-hidden': 'true' }));
      play.addEventListener('click', () => ctx.speak(f, undefined, play));
      return h('tr', {}, h('th', { scope: 'row', class: 'sr' }, PERSONS[i]), h('td', { lang: 'fr' }, f), h('td', {}, play));
    }).filter(Boolean));
  };
  show('PR');
  return h('details', { class: 'conjbox' }, h('summary', {}, 'All the forms'), segs, body);
}

function verbCard(v, mastered) {
  const examples = h('ol', { class: 'vex' }, v.ex.map((e) => h('li', {}, pill(e.tag),
    h('span', { class: 'vex-t' }, h('span', { class: 'fr', lang: 'fr' }, sentence(e.fr, TAG[e.tag].cls), ' ', sayButton(e.fr.replace(/\*/g, ''))), h('span', { class: 'en' }, e.en)))));
  const more = h('button', { type: 'button', class: 'link-btn' }, 'Full entry: sound and meanings →');
  more.addEventListener('click', () => ctx.openWord(v.inf.replace(/^(se |s')/, '')));
  const nav = h('div', { class: 'cardnav' });
  const body = h('div', { class: 'vbody' }, v.note ? h('p', { class: 'itip' }, rich(v.note)) : null, examples, table(v), h('div', { class: 'row' }, more, reviewToggle('verbs', v.inf)), nav);
  let loaded = false;
  const forms = v.search;
  const [pr, pc] = keyForms(v);
  const card = h('details', { class: 'vcard', id: `v-${fold(v.inf).replace(/[^a-z]/g, '-')}`, name: 'verb' },
    h('summary', {},
      h('span', { class: 'v3' },
        h('span', { class: 'vinf', lang: 'fr' }, v.inf),
        pr ? [h('span', { class: 'arrow', 'aria-hidden': 'true' }, '→'), h('span', { lang: 'fr' }, pr)] : null,
        h('span', { class: 'arrow', 'aria-hidden': 'true' }, '→'), h('span', { lang: 'fr' }, pc || v.t.PC[2])),
      h('span', { class: 'vfr' }, v.en, mastered ? h('span', { class: 'ok-badge', title: 'Forms right in practice' }, ' ✓') : null)),
    h('div', { class: 'vlisten' }, h('span', { class: 'note' }, 'Listen: '), listenButton(v.inf), [pr, pc || v.t.PC[2]].filter(Boolean).map((f) => [h('span', { class: 'arrow' }, '→'), listenButton(f)])),
    body);
  card.addEventListener('toggle', (e) => {
    if (e.target !== card || !card.open) return;
    requestAnimationFrame(() => { if (card.getBoundingClientRect().top < 0) card.scrollIntoView({ block: 'start' }); });
    if (!loaded) { loaded = true; body.insertBefore(humanSentences(forms, { ...sentOpts, what: 'this verb' }), more.parentNode); }
  });
  card.prefetch = () => Promise.all([loadSentences(forms, { ...sentOpts, what: 'this verb' }), ctx.prefetchWord?.(v.inf)]);
  card.nav = nav;
  card.label = v.inf;
  return card;
}

function linkCards(cards, after) {
  cards.forEach((card, i) => {
    const btn = (target, label) => {
      const b = h('button', { type: 'button', class: 'ghost small' }, label);
      b.addEventListener('click', () => { target.open = true; target.querySelector('summary')?.focus({ preventScroll: true }); });
      return b;
    };
    const prev = cards[i - 1];
    const next = cards[i + 1];
    card.nav.replaceChildren(prev ? btn(prev, `← ${prev.label}`) : h('span'), next ? btn(next, `${next.label} →`) : after?.() || h('span'));
  });
}

function learnView() {
  const g = data.groups[state.group - 1];
  const progress = loadProgress().forms || {};
  const list = h('div', { class: 'vlist' });
  const count = h('p', { class: 'found', 'aria-live': 'polite' });
  const head = h('section', { class: 'ghead card' },
    h('p', { class: 'gkicker' }, `Family ${g.n} of ${data.groups.length} · ${g.verbs.length} verbs`),
    h('h2', {}, g.title),
    h('p', { class: 'gpattern', lang: 'fr' }, g.pattern),
    h('p', {}, rich(g.desc)));
  const go = (n) => { state.group = n; render(); scrollTop(); };
  const gnav = h('div', { class: 'row gnav' },
    state.group > 1 ? h('button', { type: 'button', class: 'ghost', onclick: () => go(state.group - 1) }, '← Previous family') : null,
    state.group < data.groups.length ? h('button', { type: 'button', class: 'ghost', onclick: () => go(state.group + 1) }, 'Next family →') : null);
  const nextGroup = () => (state.group < data.groups.length ? h('button', { type: 'button', class: 'ghost small', onclick: () => go(state.group + 1) }, `Next family: ${data.groups[state.group].title} →`) : null);
  const fill = () => {
    const q = fold(state.query.trim());
    const names = q
      ? data.groups.flatMap((x) => x.verbs).filter((name) => { const v = data.data[name]; return [v.inf, v.en, ...Object.values(v.t).flat()].some((t) => fold(t).includes(q)); })
      : g.verbs;
    const cards = names.map((name) => verbCard(data.data[name], progress[name] === 1));
    list.replaceChildren(...cards);
    linkCards(cards, q ? null : nextGroup);
    head.hidden = gnav.hidden = Boolean(q);
    count.textContent = q ? (names.length ? `${names.length} verb${names.length > 1 ? 's' : ''} found` : 'No verb matches.') : '';
    stopWatch();
    stopWatch = () => {};
    requestAnimationFrame(() => { if (cards[0]?.isConnected) { stopWatch(); stopWatch = watchCards(cards); } });
    if (cards.length === 1 && q) cards[0].open = true;
  };
  const input = h('input', { type: 'search', placeholder: 'Any form, or the English: “sommes”, “to take”…', 'aria-label': 'Search a verb', value: state.query, enterkeyhint: 'search', autocomplete: 'off', spellcheck: 'false' });
  let timer;
  input.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(() => { state.query = input.value; fill(); }, 150); });
  fill();
  return [
    h('div', { class: 'finder' }, input),
    h('div', { class: 'stickybar' }, groupChips(state.group, (n) => { state.group = n; state.query = ''; render(); })),
    count, head, list, gnav,
  ];
}

// ---------------------------------------------------------------- practice
const practiceVerbs = () => (state.practiceGroup ? data.groups[state.practiceGroup - 1].verbs : data.groups.flatMap((g) => g.verbs));

function startRun(mode, items) {
  state.mode = mode;
  state.run = { mode, items, i: 0, score: 0, done: 0, wrong: [], answered: false };
  render();
}
/** One form to find: { inf, tense, person }. */
function pickForm(name, tenses) {
  const v = data.data[name];
  const tense = tenses[Math.floor(Math.random() * tenses.length)];
  const persons = v.t[tense].map((f, i) => (f ? i : -1)).filter((i) => i >= 0);
  return { inf: name, tense, person: persons[Math.floor(Math.random() * persons.length)] };
}

function practiceSetup() {
  const verbs = practiceVerbs();
  const choice = (title, desc, fn) => { const b = h('button', { type: 'button', class: 'choice' }, h('strong', {}, title), h('span', {}, desc)); b.addEventListener('click', fn); return b; };
  const forms = (tenses) => () => { const list = shuffle([...verbs]); while (list.length < get('round')) list.push(...shuffle([...verbs])); startRun('forms', list.slice(0, get('round')).map((n) => pickForm(n, tenses))); };
  return [
    h('p', { class: 'note' }, 'Pick a family (or all the verbs), then an exercise of ', live(() => String(get('round'))), ' questions.'),
    h('div', { class: 'stickybar' }, groupChips(state.practiceGroup, (n) => { state.practiceGroup = n; render(); }, true)),
    h('div', { class: 'choices' },
      choice('Present', 'Write the right form for je, tu, nous…', forms(['PR'])),
      choice('Passé composé', 'Avoir or être? And which past participle?', forms(['PC'])),
      choice('All the tenses', 'Imperfect, future, conditional and subjunctive too.', forms(['PR', 'PC', 'IM', 'FU', 'CO', 'SU'])),
      choice('Translation', live(() => `Translate ${get('round')} sentences into French and say which tense you used.`), () => startRun('translate', shuffle(verbs.flatMap((n) => data.data[n].ex.map((e) => ({ ...e, inf: n })))).slice(0, get('round'))))),
  ];
}

function progressBar(run) {
  const pct = Math.round((run.done / run.items.length) * 100);
  return h('div', { class: 'pbar', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': String(run.items.length), 'aria-valuenow': String(run.done) },
    h('span', { class: 'pfill', 'data-pct': String(pct) }),
    h('span', { class: 'plabel' }, `${run.done} / ${run.items.length} · ${run.score} right`));
}
function nextButton(run) {
  const b = h('button', { type: 'button', class: 'primary' }, run.i >= run.items.length - 1 ? 'See your score' : 'Next →');
  b.addEventListener('click', () => { run.i++; run.answered = false; render(); root.querySelector('input, textarea')?.focus(); });
  return b;
}
/** Accents a UK or US keyboard doesn't have. */
function accentKeys(field) {
  return h('div', { class: 'akeys', role: 'group', 'aria-label': 'Accents' }, ['é', 'è', 'ê', 'à', 'ù', 'î', 'ô', 'ç', 'œ', '’'].map((c) => {
    const b = h('button', { type: 'button', class: 'akey', lang: 'fr', 'aria-label': `Type ${c}` }, c);
    b.addEventListener('mousedown', (e) => e.preventDefault());
    b.addEventListener('click', () => { if (field.readOnly) return; const at = field.selectionStart ?? field.value.length; field.setRangeText(c, at, field.selectionEnd ?? at, 'end'); field.focus(); });
    return b;
  }));
}

function formsQuestion(run) {
  const q = run.items[run.i];
  const v = data.data[q.inf];
  const right = v.t[q.tense][q.person];
  const input = h('input', { id: 'q-form', type: 'text', class: 'dinput', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', lang: 'fr', 'aria-label': 'The verb form', placeholder: q.tense === 'PC' ? 'j’ai…, je suis…' : 'your answer' });
  const out = h('div', { class: 'feedback', 'aria-live': 'polite' });
  const check = h('button', { type: 'submit', class: 'primary' }, 'Check');
  const keys = accentKeys(input);
  const form = h('form', { class: 'quiz card', novalidate: true },
    h('p', { class: 'qfr' }, v.en),
    h('p', { class: 'qbig', lang: 'fr' }, v.inf),
    h('p', { class: 'vask' }, h('b', { lang: 'fr' }, PERSONS[q.person]), ' · ', TAG[q.tense].long),
    input, keys, h('div', { class: 'row' }, check), out);
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (run.answered || !input.value.trim()) return;
    run.answered = true;
    const r = checkForm(input.value, right);
    const ok = r !== 'no';
    input.classList.add(ok ? 'right' : 'wrong');
    input.readOnly = true;
    run.done++;
    if (ok) run.score++; else { run.wrong.push(q); addReview('verbs', v.inf); }
    recordForms(v.inf, ok);
    out.replaceChildren(
      h('p', { class: ok ? 'good' : 'bad' }, r === 'yes' ? 'Well done!' : ok ? 'Right, but mind the accent.' : 'Not quite.'),
      h('p', { class: 'v3' }, listenButton(right)),
      h('p', { class: 'note' }, `Family: ${data.groups.find((g) => g.verbs.includes(v.inf)).pattern}`),
      nextButton(run));
    check.remove(); keys.remove();
    updateBar();
  });
  return form;
}

function translateQuestion(run) {
  const e = run.items[run.i];
  const v = data.data[e.inf];
  const answer = h('textarea', { id: 'q-fr', rows: '3', lang: 'fr', autocapitalize: 'sentences', spellcheck: 'false', placeholder: 'Your French translation…' });
  let picked = null;
  const tagBtns = Object.entries(TAG).map(([k, t]) => {
    const b = h('button', { type: 'button', class: `pill-btn ${t.cls}`, 'aria-pressed': 'false' }, t.long);
    b.addEventListener('click', () => { if (run.answered) return; picked = k; tagBtns.forEach((x) => x.setAttribute('aria-pressed', String(x === b))); });
    return b;
  });
  const out = h('div', { class: 'feedback', 'aria-live': 'polite' });
  const check = h('button', { type: 'submit', class: 'primary' }, 'Check');
  const keys = accentKeys(answer);
  const form = h('form', { class: 'quiz card', novalidate: true },
    h('p', { class: 'qverb' }, 'Verb: ', h('strong', { lang: 'fr' }, v.inf), ` (${v.en})`),
    h('p', { class: 'qsentence' }, e.en),
    h('label', { for: 'q-fr', class: 'sr' }, 'French translation'),
    answer, keys,
    h('p', { class: 'note' }, 'Which tense did you use?'),
    h('div', { class: 'pill-row' }, tagBtns),
    h('div', { class: 'row' }, check), out);
  form.addEventListener('submit', (ev) => {
    ev.preventDefault();
    if (run.answered) return;
    if (!answer.value.trim()) { answer.focus(); return; }
    run.answered = true;
    answer.readOnly = true;
    const formOk = usesForms(answer.value, e.fr);
    const tagOk = picked === e.tag;
    const ok = formOk && tagOk;
    run.done++;
    if (ok) run.score++; else { run.wrong.push(e); addReview('verbs', v.inf); }
    out.replaceChildren(
      h('p', { class: ok ? 'good' : 'bad' }, ok ? 'Well played!' : 'Review this one.'),
      h('ul', { class: 'checks' },
        h('li', { class: formOk ? 'good' : 'bad' }, formOk ? 'Right verb form: ' : 'Expected form: ', h('strong', { lang: 'fr' }, starred(e.fr).join(' … '))),
        h('li', { class: tagOk ? 'good' : 'bad' }, tagOk ? 'Right tense: ' : 'It was: ', pill(e.tag), ' ', TAG[e.tag].long)),
      h('p', { class: 'model' }, h('span', { class: 'note' }, 'Model translation: '), h('span', { lang: 'fr' }, sentence(e.fr, TAG[e.tag].cls)), ' ', sayButton(e.fr.replace(/\*/g, ''))),
      h('p', { class: 'note' }, 'Other translations can be right too: only the verb form is checked.'),
      nextButton(run));
    check.remove(); keys.remove();
    updateBar();
  });
  return form;
}

function updateBar() {
  const bar = root.querySelector('.pbar');
  if (bar && state.run) bar.replaceWith(progressBar(state.run));
  paintBars();
}
function paintBars() { for (const f of root.querySelectorAll('.pfill')) f.style.width = `${f.dataset.pct}%`; }

function results(run) {
  const again = h('button', { type: 'button', class: 'primary' }, 'Try again');
  again.addEventListener('click', () => startRun(run.mode, shuffle([...run.items])));
  const retry = run.wrong.length ? h('button', { type: 'button', class: 'ghost' }, `Redo my ${run.wrong.length} mistake${run.wrong.length > 1 ? 's' : ''}`) : null;
  retry?.addEventListener('click', () => startRun(run.mode, shuffle([...run.wrong])));
  const back = h('button', { type: 'button', class: 'ghost' }, 'Choose another exercise');
  back.addEventListener('click', () => { state.run = null; render(); });
  const pct = Math.round((run.score / run.items.length) * 100);
  return h('section', { class: 'card result' },
    h('p', { class: 'big-score' }, `${run.score} / ${run.items.length}`),
    h('p', {}, pct === 100 ? 'Perfect!' : pct >= 70 ? 'Very good, keep going!' : 'Keep practising: look at the family again in the “Learn” tab.'),
    run.wrong.length ? h('p', { class: 'note' }, 'To review: ', [...new Set(run.wrong.map((q) => q.inf))].map((n, i) => [i ? ', ' : '', h('strong', { lang: 'fr' }, n)])) : null,
    h('div', { class: 'row' }, again, retry, back));
}
function practiceView() {
  const run = state.run;
  if (!run) return practiceSetup();
  if (run.i >= run.items.length) return [results(run)];
  return [progressBar(run), run.mode === 'forms' ? formsQuestion(run) : translateQuestion(run),
    h('div', { class: 'row' }, h('button', { type: 'button', class: 'link-btn', onclick: () => { state.run = null; render(); } }, '← Stop the exercise'))];
}

const scrollTop = () => root.scrollIntoView({ behavior: 'smooth', block: 'start' });
function render() {
  if (!root) return;
  const intro = h('div', { class: 'vhead' },
    h('h1', { class: 'vtitle' }, 'French verbs'),
    h('p', { class: 'note' }, `${data.verbs} everyday verbs in ${data.groups.length} families, with ${data.examples} translated examples and their six main tenses.`),
    tabs());
  if (state.view !== 'learn') { stopWatch(); stopWatch = () => {}; }
  root.replaceChildren(intro, ...(state.view === 'learn' ? learnView() : practiceView()));
  paintBars();
}

export async function mountVerbs(el, context) {
  root = el;
  ctx = context;
  if (!data) {
    root.replaceChildren(h('div', { class: 'skel big' }), h('div', { class: 'skel' }));
    try {
      const res = await fetch('verbs.json');
      if (!res.ok) throw new Error(String(res.status));
      data = await res.json();
    } catch {
      root.replaceChildren(h('p', { class: 'msg' }, 'The verbs could not be loaded. Check your connection.'));
      return;
    }
  }
  render();
}
