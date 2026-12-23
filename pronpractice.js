// Pronunciation exercises (home page, ?ex=…), for the sounds and habits that
// trip up English speakers. Words are played with a human recording when the
// dictionary has one, otherwise with the device's voice; the next question's
// word is fetched while you answer the current one.
//  • paires: hear one word of a minimal pair (tu / tout), pick it.
//  • nombre: hear a sentence, say if it is about one or several, he or she…
//  • muettes: tap a silent letter (petiT, temPS).
import { get } from './settings.js';
import { h, live } from './dom.js';
import { withSayIt } from './sayit.js';
import { api } from './api.js';

const STORE = 'si.pron.v1';

// Minimal pairs: two words that differ by one sound.
export const PAIRS = [
  { sound: 'u / ou', tip: 'For “u” (tu), say “ee” and round your lips. For “ou” (tout), the tongue goes back.',
    pairs: [['tu', 'tout'], ['dessus', 'dessous'], ['rue', 'roue'], ['vu', 'vous'], ['bulle', 'boule'], ['pull', 'poule'], ['jus', 'joue'], ['sur', 'sourd']] },
  { sound: 'an / on', tip: 'Both go through the nose. “an” (vent): mouth open. “on” (vont): lips rounded, nearly closed.',
    pairs: [['vent', 'vont'], ['sang', 'son'], ['temps', 'ton'], ['blanc', 'blond'], ['lent', 'long'], ['banc', 'bon'], ['ranger', 'ronger']] },
  { sound: 'in / an', tip: '“in” (vin): smile. “an” (vent): drop your jaw.',
    pairs: [['vin', 'vent'], ['cinq', 'cent'], ['bain', 'banc'], ['pain', 'pan'], ['teint', 'temps'], ['frein', 'franc']] },
  { sound: 'nasal or not', tip: 'bon: the vowel goes through the nose and there is no “n”. bonne: a plain vowel, then a real “n”.',
    pairs: [['bon', 'bonne'], ['an', 'âne'], ['plein', 'pleine'], ['vient', 'viennent'], ['cousin', 'cousine'], ['brun', 'brune'], ['italien', 'italienne']] },
  { sound: 'eu / ou', tip: '“eu” (deux): say “ay” and round your lips. “ou” (doux): the tongue goes back.',
    pairs: [['deux', 'doux'], ['feu', 'fou'], ['peu', 'pou'], ['jeu', 'joue'], ['nœud', 'nous'], ['queue', 'cou']] },
  { sound: 'eu / o', tip: '“eu” before a consonant (peur) is like “bird” with round lips. “o” (port) is further back.',
    pairs: [['peur', 'port'], ['cœur', 'corps'], ['sœur', 'sort'], ['meurt', 'mort'], ['seul', 'sol'], ['beurre', 'bord']] },
  { sound: 'le / les', tip: 'le: a short neutral “uh”. les: a clear “é”. That vowel is all that says one or several.',
    pairs: [['le', 'les'], ['ce', 'ces'], ['de', 'des'], ['me', 'mes'], ['je', 'j’ai']] },
  { sound: 's / z', tip: 'One s between two vowels is “z” (poison). Two are “s” (poisson).',
    pairs: [['poisson', 'poison'], ['dessert', 'désert'], ['coussin', 'cousin'], ['ruse', 'russe'], ['basse', 'base']] },
  { sound: 'last consonant', tip: 'petit: the t is silent. petite: the e makes you say it. Often the only sign of the feminine.',
    pairs: [['petit', 'petite'], ['vert', 'verte'], ['grand', 'grande'], ['gros', 'grosse'], ['français', 'française'], ['froid', 'froide'], ['heureux', 'heureuse']] },
  { sound: 'r / l', tip: 'The French “r” is made at the back of the throat, the tip of the tongue down. For “l”, the tip touches the teeth.',
    pairs: [['rue', 'lu'], ['rire', 'lire'], ['roue', 'loup'], ['rang', 'lent']] },
];

// Which letters stay silent: the word and the position(s) of its silent letters.
export const SILENT = [
  ['petit', [4]], ['grand', [4]], ['Paris', [4]], ['trop', [3]], ['beaucoup', [7]], ['hôtel', [0]], ['homme', [0, 4]], ['heure', [0, 4]],
  ['temps', [3, 4]], ['corps', [3, 4]], ['vingt', [3, 4]], ['sept', [2]], ['compter', [3, 6]], ['automne', [4, 6]], ['fils', [2]], ['pouls', [3, 4]],
  ['tabac', [4]], ['estomac', [6]], ['porc', [3]], ['blanc', [4]], ['banc', [3]], ['long', [3]], ['nez', [2]], ['chez', [3]], ['riz', [2]],
  ['parler', [5]], ['premier', [6]], ['parlent', [4, 5, 6]], ['nuit', [3]], ['fruit', [4]], ['lit', [2]], ['mot', [2]], ['prix', [3]], ['voix', [3]], ['deux', [3]],
  ['outil', [4]], ['fusil', [4]], ['gentil', [5]], ['sculpture', [4, 8]], ['baptême', [2, 6]], ['thé', [1]], ['rythme', [3, 5]],
];

// Number and gender you can hear: which word was said decides the meaning.
export const HEAR = [
  { say: 'les amis arrivent', q: 'One friend or several?', a: 'several', w: ['one'], why: '“les‿amis”: the “z” sound of the liaison says plural.' },
  { say: 'il arrive demain', q: 'One person or several?', a: 'one', w: ['several'], why: 'In the plural you would hear “ils‿arrivent”, with a “z”.' },
  { say: 'elles habitent ici', q: 'One person or several?', a: 'several', w: ['one'], why: '“elles‿habitent”: the “z” of the liaison.' },
  { say: 'elle habite ici', q: 'One person or several?', a: 'one', w: ['several'], why: 'No “z” between “elle” and “habite”: just one.' },
  { say: 'je prends le train', q: 'One train or several?', a: 'one', w: ['several'], why: '“le” has the short neutral vowel; “les” has a clear “é”.' },
  { say: 'je cherche les clés', q: 'One key or several?', a: 'several', w: ['one'], why: '“les”: a clear “é”. The “s” of “clés” is silent.' },
  { say: 'il est content', q: 'A man or a woman?', a: 'a man', w: ['a woman'], why: '“content”: the t is silent. “contente”: you hear it.' },
  { say: 'mon amie est anglaise', q: 'A man or a woman?', a: 'a woman', w: ['a man'], why: '“anglaise” ends with a “z” sound; “anglais” doesn’t. (“mon amie”: mon before a vowel, even for a woman.)' },
  { say: 'ma voisine est grande', q: 'A man or a woman?', a: 'a woman', w: ['a man'], why: '“grande”: you hear the d.' },
  { say: 'ils ont une voiture', q: 'They have it, or they are it?', a: 'they have', w: ['they are'], why: '“ils‿ont” with “z” = they have. “ils sont” with “s” = they are.' },
  { say: 'ils sont médecins', q: 'They have, or they are?', a: 'they are', w: ['they have'], why: '“ils sont” with “s” = they are.' },
  { say: 'j’ai mangé du pain', q: 'Now, or already done?', a: 'already done', w: ['now'], why: '“j’ai mangé” = I ate. “je mange” = I am eating.' },
  { say: 'je mange du pain', q: 'Now, or already done?', a: 'now', w: ['already done'], why: '“je mange”: present. The past would be “j’ai mangé”.' },
  { say: 'il est parti hier', q: 'A man or a woman?', a: 'a man', w: ['a woman'], why: '“parti” and “partie” sound the same: only “il” tells you.' },
  { say: 'nous avons vingt ans', q: 'We have, or we know?', a: 'we have', w: ['we know'], why: '“nous‿avons” with “z” = we have. “nous savons” with “s” = we know.' },
  { say: 'vous savez nager', q: 'You have, or you know?', a: 'you know', w: ['you have'], why: '“vous savez” with “s” = you know. “vous‿avez” with “z” = you have.' },
  { say: 'ce sont des enfants', q: 'One child or several?', a: 'several', w: ['one'], why: '“des‿enfants”: “z” of the liaison.' },
  { say: 'c’est un enfant', q: 'One child or several?', a: 'one', w: ['several'], why: '“un‿enfant”: the liaison is an “n”.' },
  { say: 'il y a un œuf', q: 'One egg or several?', a: 'one', w: ['several'], why: '“un œuf”: you hear the f.' },
  { say: 'il y a deux œufs', q: 'One egg or several?', a: 'several', w: ['one'], why: 'In the plural the f disappears: “des‿œufs” rhymes with “deux”.' },
];

export const KINDS = {
  paires: { title: 'Listen and choose', desc: 'Tu or tout? Vin or vent? Hear the difference between two almost identical words.' },
  nombre: { title: 'One or several?', desc: 'Le or les, il arrive or ils arrivent: catch the tiny sound that changes the meaning.' },
  muettes: { title: 'Silent letters', desc: 'Petit, temps, beaucoup: tap a letter you don’t say.' },
};

const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

function loadBest() { try { return JSON.parse(localStorage.getItem(STORE) || '{}') || {}; } catch { return {}; } }
function saveBest(kind, score) {
  try { const b = loadBest(); b[kind] = Math.max(b[kind] || 0, score); localStorage.setItem(STORE, JSON.stringify(b)); } catch { /* private mode */ }
}

// ------------------------------------------------------------------ audio
/** Fetch a word (and start loading its recording) before it is needed. */
function prefetchWord(word) {
  api.word(word).then((r) => {
    const a = r.ok ? r.data?.audio?.[0] : null;
    const url = a ? api.audioSources(a)[0] : null;
    if (url) { const el = new Audio(); el.preload = 'auto'; el.src = url; }
  }).catch(() => {});
}

/** Phonetic transcription of a word, if the dictionary has one. */
async function ipaOf(word) {
  try {
    const r = await api.word(word);
    const p = r.ok ? r.data.ipa[0] : null;
    return p ? `/${p.text}/` : '';
  } catch { return ''; }
}

// ---------------------------------------------------------------- questions
function makeRun(kind) {
  if (kind === 'paires') {
    const all = PAIRS.flatMap((g) => g.pairs.map((p) => ({ g, p })));
    return shuffle(all).slice(0, get('round')).map(({ g, p }) => ({ g, pair: p, target: p[Math.round(Math.random())] }));
  }
  if (kind === 'nombre') return shuffle([...HEAR]).slice(0, get('round')).map((x) => ({ ...x, w0: x.say }));
  return shuffle([...SILENT]).slice(0, get('round')).map(([w, idx]) => ({ w, idx }));
}

const wordOf = (kind, q) => (kind === 'paires' ? q.target : kind === 'nombre' ? q.say : q.w);

let ctx = null; // { playWord(word, btn), speak(text, lang, btn), openWord(word) }

function listen(word, label, { speakOnly = false, practice = true } = {}) {
  const b = h('button', { type: 'button', class: 'form-btn', 'aria-label': `Listen: “${word}”` }, h('span', { class: 'mini-ic', 'aria-hidden': 'true' }), label);
  b.addEventListener('click', () => (speakOnly ? ctx.speak(word, undefined, b) : ctx.playWord(word, b)));
  // "Say it" too, except on the question itself (its score would give the answer away).
  return practice ? withSayIt(b, word) : b;
}

function wordLink(word) {
  const b = h('button', { type: 'button', class: 'link-btn' }, `“${word}” in the dictionary →`);
  b.addEventListener('click', () => ctx.openWord(word));
  return b;
}

function question(kind, run, done) {
  const q = run.items[run.i];
  const out = h('div', { class: 'feedback', 'aria-live': 'polite' });
  const card = h('section', { class: 'quiz card' });
  const finish = (ok, extra) => {
    run.done++;
    if (ok) run.score++; else run.wrong.push(q);
    const last = run.i >= run.items.length - 1;
    const next = h('button', { type: 'button', class: 'primary' }, last ? 'See your score' : 'Next →');
    next.addEventListener('click', () => { run.i++; done(); });
    out.replaceChildren(h('p', { class: ok ? 'good' : 'bad' }, ok ? 'Well done!' : 'Not quite.'), ...extra.filter(Boolean), next);
    card.parentElement?.querySelector('.pbar')?.replaceWith(progressBar(run));
    next.focus({ preventScroll: true });
  };

  if (kind === 'paires') {
    const play = listen(q.target, 'Listen', { practice: false });
    play.classList.add('big-play');
    const opts = shuffle([...q.pair]).map((w) => {
      const b = h('button', { type: 'button', class: 'opt pairopt', lang: 'fr' }, w);
      b.addEventListener('click', async () => {
        if (run.answered) return;
        run.answered = true;
        for (const x of card.querySelectorAll('.pairopt')) {
          x.disabled = true;
          if (x.textContent === q.target) x.classList.add('right'); else if (x === b) x.classList.add('wrong');
        }
        const rows = q.pair.map((w2) => {
          const ipa = h('span', { class: 'ipa-note' });
          ipaOf(w2).then((t) => { ipa.textContent = t; });
          return h('p', { class: 'row pairrow' }, listen(w2, w2), ipa, w2 === q.target ? h('span', { class: 'note' }, '← the word you heard') : null);
        });
        finish(w === q.target, [...rows, h('p', { class: 'itip' }, h('strong', {}, `${q.g.sound}: `), q.g.tip)]);
      });
      return b;
    });
    card.append(h('p', { class: 'note' }, 'Listen, then pick the word you heard. Play it as many times as you like.'),
      h('div', { class: 'row' }, play), h('div', { class: 'opts two' }, opts), out);
    // Play the word right away (browsers allow it once the page has been used).
    if (get('autoplay')) setTimeout(() => play.click(), 150);
  } else if (kind === 'nombre') {
    const play = listen(q.say, 'Listen', { speakOnly: true, practice: false });
    play.classList.add('big-play');
    const opts = shuffle([q.a, ...q.w]).map((o) => {
      const b = h('button', { type: 'button', class: 'opt pairopt' }, o);
      b.addEventListener('click', () => {
        if (run.answered) return;
        run.answered = true;
        for (const x of card.querySelectorAll('.pairopt')) { x.disabled = true; if (x.textContent === q.a) x.classList.add('right'); else if (x === b) x.classList.add('wrong'); }
        finish(o === q.a, [h('p', { class: 'row' }, h('b', { lang: 'fr' }, q.say), ' ', listen(q.say, 'Listen', { speakOnly: true })), h('p', { class: 'itip' }, q.why)]);
      });
      return b;
    });
    card.append(h('p', { class: 'note' }, 'Listen, then answer. Play it as many times as you like.'), h('div', { class: 'row' }, play), h('p', { class: 'fq' }, q.q), h('div', { class: 'opts two' }, opts), out);
    setTimeout(() => play.click(), 150);
  } else {
    const letters = [...q.w].map((ch, i) => {
      const b = h('button', { type: 'button', class: 'syl letter', lang: 'fr' }, ch);
      b.addEventListener('click', () => {
        if (run.answered) return;
        run.answered = true;
        letters.forEach((x, j) => { x.disabled = true; if (q.idx.includes(j)) x.classList.add('right', 'mute'); else if (x === b) x.classList.add('wrong'); });
        finish(q.idx.includes(i), [
          h('p', { class: 'row' }, listen(q.w, 'Listen')),
          q.idx.length > 1 ? h('p', { class: 'itip' }, `Here ${q.idx.length} letters are silent.`) : null,
          wordLink(q.w),
        ]);
      });
      return b;
    });
    card.append(h('p', { class: 'note' }, 'Tap a letter you don’t pronounce.'),
      h('div', { class: 'syls letters', lang: 'fr' }, letters), out);
  }
  // Fetch the next word while this one is answered.
  const nextQ = run.items[run.i + 1];
  if (nextQ && kind !== 'nombre') prefetchWord(wordOf(kind, nextQ));
  return card;
}

function progressBar(run) {
  const pct = Math.round((run.done / run.items.length) * 100);
  const fill = h('span', { class: 'pfill' });
  fill.style.width = `${pct}%`;
  return h('div', { class: 'pbar', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': String(run.items.length), 'aria-valuenow': String(run.done) },
    fill, h('span', { class: 'plabel' }, `${run.done} / ${run.items.length} · ${run.score} right`));
}

/** The exercises menu (pronunciation home page). */
export function pronMenu(onPick) {
  const best = loadBest();
  return h('section', { class: 'pmenu' },
    h('h2', {}, 'Pronunciation practice'),
    h('p', { class: 'note' }, 'Three exercises of ', live(() => String(get('round'))), ' questions on what English ears miss in French.'),
    h('a', { href: '?m=workshop&s=sounds', class: 'slink' }, h('span', { class: 'ssym', 'aria-hidden': 'true' }, 'ʁ'), h('span', {}, h('strong', {}, 'The sounds, one by one'), h('span', {}, '19 lessons: see the mouth, hear it, say it. And your own sound map.')), h('span', { 'aria-hidden': 'true' }, '→')),
    h('div', { class: 'choices' }, Object.entries(KINDS).map(([k, m]) => {
      const b = h('button', { type: 'button', class: 'choice' }, h('strong', {}, m.title), h('span', {}, m.desc),
        best[k] ? h('span', { class: 'note' }, `Best score: ${best[k]} / 10`) : null);
      b.addEventListener('click', () => onPick(k));
      return b;
    })));
}

/** Run an exercise inside `root`. */
export function mountPronPractice(root, kind, context) {
  ctx = context;
  if (!KINDS[kind]) kind = 'paires';
  const run = { items: makeRun(kind), i: 0, score: 0, done: 0, wrong: [], answered: false };
  if (kind !== 'nombre') prefetchWord(wordOf(kind, run.items[0]));
  const head = () => h('div', { class: 'vhead' },
    h('button', { type: 'button', class: 'link-btn', onclick: () => context.back() }, '← All exercises'),
    h('h1', { class: 'vtitle small' }, KINDS[kind].title));
  const render = () => {
    run.answered = false;
    if (run.i >= run.items.length) {
      saveBest(kind, run.score);
      const again = h('button', { type: 'button', class: 'primary' }, 'Try again');
      again.addEventListener('click', () => mountPronPractice(root, kind, context));
      const other = h('button', { type: 'button', class: 'ghost', onclick: () => context.back() }, 'Another exercise');
      const wrongWords = run.wrong.map((q) => (kind === 'paires' ? q.pair.join(' / ') : q.say || q.w));
      root.replaceChildren(head(), h('section', { class: 'card result' },
        h('p', { class: 'big-score' }, `${run.score} / ${run.items.length}`),
        h('p', {}, run.score === 10 ? 'Perfect!' : run.score >= 7 ? 'Very good, keep going!' : 'Keep going: your ear improves the more you listen.'),
        wrongWords.length ? h('p', { class: 'note' }, 'To review: ', wrongWords.map((w, i) => [i ? ', ' : '', h('strong', { lang: 'fr' }, w)])) : null,
        h('div', { class: 'row' }, again, other)));
      return;
    }
    root.replaceChildren(head(), progressBar(run), question(kind, run, render));
  };
  render();
}
