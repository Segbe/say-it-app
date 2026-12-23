// Say it — client. No framework, no innerHTML: every piece of text coming
// from outside is inserted with DOM APIs (text nodes), which together with
// the Trusted Types CSP makes DOM-based XSS impossible.
//
// All data goes through ./api.js, which calls the open dictionaries directly
// from the browser. In the data and in the code, `fr` is the French text and
// `en` its English meaning.
import { get, set } from './settings.js';
import { playerFor } from './player.js';
import { podcastCard } from './podcasts.js';
import { finishLogin, resume } from './own-ai.js';
import './quick.js';
import { api } from './api.js';
import { h, $, parkFrames, unparkFrames } from './dom.js';
import { withArticle } from './lexicon.js';
import { mountVerbs } from './verbs.js';
import { mountIdioms } from './idioms.js';
import { scriptURL } from './trust.js';
import { sayIt, stopListening } from './sayit.js';
import { mountAtelier, paneUrl, noteUrl, parkAtelier, isSub, watchDue, SUBS } from './atelier.js';
import { dailyCard, progressCard, initDaily, refreshDaily, openLevel } from './daily.js';
import { mountSettings } from './settings-page.js';
import { mountPage, pageTitle, welcome } from './pages.js';
import { initSoundMap, openLesson } from './soundmap.js';
import { pronMenu, mountPronPractice } from './pronpractice.js';
import { playUrl, speak, stopAudio, isSlow, setSlow } from './audio.js';
import { wordVideos, tvBlock, prefetchTv } from './videos.js';
import { humanSentences, sayButton, loadSentences, playSentence, findRecording, within } from './sentences.js';
const WORD_RE = /^\p{L}(?:[\p{L}'’-]|\s(?=\p{L})){0,47}$/u;

// Tips of the dictionary → lessons of the sounds course.
const LESSON = { y: 'u', 'ɑ̃': 'an', 'ɔ̃': 'on', 'ɛ̃': 'in', 'ʁ': 'r', 'ø': 'eu', 'œ': 'oe', 'ɥ': 'ui', 'ɲ': 'gn', j: 'j', 'e/o': 'e', silent: 'silent' };
const safeHttps = (u) => {
  try { const x = new URL(u); return x.protocol === 'https:' ? x.href : null; } catch { return null; }
};

// ------------------------------------------------------------ local store
const RECENT_KEY = 'si.recent.v1';
function getRecent() {
  try {
    const v = JSON.parse(localStorage.getItem(RECENT_KEY) || '[]');
    return Array.isArray(v) ? v.filter((w) => typeof w === 'string' && WORD_RE.test(w)).slice(0, 10) : [];
  } catch { return []; }
}
function addRecent(w) {
  try { localStorage.setItem(RECENT_KEY, JSON.stringify([w, ...getRecent().filter((x) => x !== w)].slice(0, 10))); } catch { /* private mode */ }
}
function renderRecent() {
  const list = getRecent();
  $('recent-wrap').hidden = !list.length;
  $('recent').replaceChildren(...list.map((w) => h('button', { type: 'button', 'data-w': w }, w)));
}

// ------------------------------------------------------------------- audio
// ---------------------------------------------------------- record yourself
let recorder = null;
let myVoiceUrl = null;
function recordButton() {
  if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) return null;
  const mine = h('button', { type: 'button', class: 'ghost', hidden: true }, 'My voice');
  const btn = h('button', { type: 'button', class: 'ghost rec' }, 'Record me');
  mine.addEventListener('click', () => myVoiceUrl && playUrl(myVoiceUrl, null));
  btn.addEventListener('click', async () => {
    if (recorder?.state === 'recording') return recorder.stop();
    stopAudio();
    let stream;
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch {
      btn.textContent = 'Mic blocked';
      return;
    }
    const chunks = [];
    recorder = new MediaRecorder(stream);
    recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    recorder.onstop = () => {
      stream.getTracks().forEach((t) => t.stop());
      if (myVoiceUrl) URL.revokeObjectURL(myVoiceUrl);
      myVoiceUrl = URL.createObjectURL(new Blob(chunks, { type: recorder.mimeType }));
      btn.textContent = 'Record again';
      mine.hidden = false;
      playUrl(myVoiceUrl, null);
    };
    recorder.start();
    btn.textContent = 'Stop';
    setTimeout(() => recorder?.state === 'recording' && recorder.stop(), 4000);
  });
  return [btn, mine];
}

// -------------------------------------------------------------- rendering
function ipaNode(text) {
  // Colour the stress marks so learners see where the accent falls.
  const parts = text.split(/([ˈˌ])/);
  return h('span', { class: 'ipa' }, '/', parts.map((p) => (p === 'ˈ' || p === 'ˌ' ? h('span', { class: 'st' }, p) : p)), '/');
}

/** "la banane · feminine": a French noun is learnt with its article. */
function genderLine(d) {
  if (!d.gender) return null;
  if (d.gender === 'mf') return h('p', { class: 'gender mf' }, 'Noun · masculine or feminine, depending on the meaning or the person');
  return h('p', { class: `gender ${d.gender}` }, h('b', { lang: 'fr' }, withArticle(d.word, d.gender)), ` · ${d.gender === 'f' ? 'feminine' : 'masculine'}`);
}

/** "France (Lyon)" → "Lyon", "Vosges (France)" → "Vosges". */
const cityOf = (label) => { const m = /^(.*?)\s*\((.*)\)$/.exec(label || ''); return m ? (/^France$/i.test(m[2]) ? m[1] : m[2]) : label || 'Listen'; };

function renderEntry(d, typed = d.word) {
  stopAudio();
  const listen = h('div', { class: 'listen' });
  if (d.audio.length) {
    d.audio.forEach((a) => {
      const btn = h('button', { type: 'button', class: 'play', title: `Human voice · ${a.source}${a.speaker ? ' · ' + a.speaker : ''}` },
        h('span', { class: 'ic', 'aria-hidden': 'true' }), cityOf(a.label), ' ', h('small', {}, 'human voice'));
      btn.addEventListener('click', () => playUrl(api.audioSources(a), btn));
      listen.append(btn);
    });
  } else if ('speechSynthesis' in window) {
    const btn = h('button', { type: 'button', class: 'play' }, h('span', { class: 'ic', 'aria-hidden': 'true' }), 'Listen ', h('small', {}, 'device voice'));
    btn.addEventListener('click', () => speak(d.word));
    listen.append(btn);
  }
  // "Say it": the learner says the word, the button shows the score.
  const say = sayIt(d.word);
  if (say) { say.classList.add('big'); listen.append(say); }
  const slowBtn = h('button', { type: 'button', class: 'ghost', 'aria-pressed': String(isSlow()) }, 'Slow');
  slowBtn.addEventListener('click', () => {
    setSlow(!isSlow());
    slowBtn.setAttribute('aria-pressed', String(isSlow()));
  });
  listen.append(slowBtn);
  const rec = recordButton();
  if (rec) listen.append(...rec);

  const head = h('div', { class: 'head' },
    h('h1', { class: 'word', lang: 'fr' }, d.word),
    genderLine(d),
    d.ipa.length ? h('div', { class: 'prons' }, d.ipa.map((p) => h('span', {}, p.accent ? h('span', { class: 'acc' }, p.accent) : null, ipaNode(p.text)))) : null,
    listen,
    d.audio.length
      ? h('p', { class: 'note' }, 'Recordings: ', d.audio.map((a, i) => {
          const url = safeHttps(a.page);
          const name = [a.label, a.speaker].filter(Boolean).join(', ');
          return [i ? ' · ' : '', url ? h('a', { href: url, rel: 'noopener noreferrer' }, name || a.source) : name || a.source, a.license ? ` (${a.license})` : ''];
        }), ' · authors and licences on Wikimedia Commons.')
      : h('p', { class: 'note' }, 'No human recording of this word yet: your device’s voice reads it.'),
  );

  const tips = d.tips.length ? h('section', { class: 'tips card' },
    h('h2', {}, 'Tips to say it well'),
    h('ul', {}, d.tips.map((t) => h('li', {}, h('span', { class: 'snd' }, t.sound), h('span', {}, t.text, LESSON[t.sound] ? [' ', h('button', { type: 'button', class: 'link-btn', onclick: () => openLesson(LESSON[t.sound]) }, 'The lesson →')] : null)))),
  ) : null;

  const exampleList = (examples) => examples.length ? h('ul', { class: 'ex' }, examples.map((ex) => {
    const say = sayButton(ex.fr);
    return h('li', {}, h('i', { lang: 'fr' }, ex.fr, say), ex.en ? h('span', {}, ex.en) : null);
  })) : null;

  const en = d.en.length ? h('section', { class: 'card' },
    h('h2', {}, 'Meaning'),
    d.en.map((s) => [
      h('h3', {}, s.pos),
      h('ol', { class: 'defs' }, s.defs.map((def) => {
        let lemma = null;
        if (def.lemma && WORD_RE.test(def.lemma)) {
          lemma = h('button', { type: 'button', class: 'lemma' }, `→ ${def.lemma}`);
          lemma.addEventListener('click', () => go(def.lemma));
        }
        return h('li', {}, def.text, lemma, exampleList(def.examples));
      })),
    ]),
  ) : null;

  const fr = d.fr.length ? h('details', { class: 'en card', open: !d.en.length },
    h('summary', {}, d.en.length ? 'Definitions in French' : 'Definitions (in French)'),
    d.fr.map((m) => [
      h('h3', { lang: 'fr' }, m.pos),
      h('ol', { class: 'defs', lang: 'fr' }, m.defs.map((def) => h('li', {}, def.text, def.example ? exampleList([{ fr: def.example, en: '' }]) : null))),
    ]),
  ) : null;

  const videos = wordVideos(d.word,
    h('ul', { class: 'outlinks' },
      h('li', {}, h('a', { href: `https://youglish.com/pronounce/${encodeURIComponent(d.word)}/french`, rel: 'noopener noreferrer' }, 'YouGlish'), ' · the word in videos'),
      h('li', {}, h('a', { href: `https://www.dictionnaire-academie.fr/search?query=${encodeURIComponent(d.word)}`, rel: 'noopener noreferrer' }, 'Dictionnaire de l’Académie française'), ' · the official dictionary'),
      h('li', {}, h('a', { href: `https://forvo.com/word/${encodeURIComponent(d.word)}/#fr`, rel: 'noopener noreferrer' }, 'Forvo'), ' · more speakers')));

  const sources = h('p', { class: 'src' }, 'Sources: ',
    d.sources.map((s, i) => {
      const url = safeHttps(s.url);
      return [i ? ' · ' : '', url ? h('a', { href: url, rel: 'noopener noreferrer' }, s.name) : s.name, ` (${s.license})`];
    }),
    d.partial ? ' · one source did not answer: this is a partial result.' : '');

  const article = h('article', { class: 'entry' },
    head, englishNote(d, typed),
    h('div', { class: 'cols' }, h('div', { class: 'stackc' }, tips, videos), h('div', { class: 'stackc' }, en, humanSentences([d.word], { extra: d.examples || [] }), fr || null)),
    sources,
  );
  $('result').replaceChildren(article);
}

/** "maison" (f) → "la maison": a noun is shown with its article. */
const frLabel = (x, pos) => (/^Noun$/.test(pos) && x.g && x.g !== 'mf' ? (x.pl ? `les ${x.fr}` : withArticle(x.fr, x.g)) : x.fr);
const gName = (x) => [{ m: 'masculine', f: 'feminine', mf: 'masculine or feminine' }[x.g], x.pl ? 'plural' : ''].filter(Boolean).join(' ');

/** An English word: how to say it in French, sense by sense. */
function renderEnglish(d, typed) {
  stopAudio();
  const e = d.english;
  const row = (x, pos) => {
    const play = h('button', { type: 'button', class: 'tplay', 'aria-label': `Listen: ${x.fr}` }, h('span', { class: 'ic', 'aria-hidden': 'true' }));
    play.addEventListener('click', () => playWord(x.fr, play));
    const label = frLabel(x, pos);
    return h('li', {}, play,
      WORD_RE.test(x.fr) ? h('button', { type: 'button', class: 'tword', lang: 'fr', onclick: () => go(x.fr, 'fr') }, label) : h('b', { class: 'tword', lang: 'fr' }, label),
      h('small', {}, [gName(x), x.note].filter(Boolean).join(' · ')));
  };
  const byPos = [...new Set(e.groups.map((g) => g.pos))].map((pos) => ({ pos, groups: e.groups.filter((g) => g.pos === pos) }));
  const senses = (pos, groups) => groups.map((g) => h('div', { class: 'tsense' }, g.sense ? h('p', {}, g.sense) : null, h('ul', { class: 'trs' }, g.words.map((x) => row(x, pos)))));
  const link = (w) => h('button', { type: 'button', class: 'link-btn', onclick: () => go(w, 'en') }, w);
  $('result').replaceChildren(h('article', { class: 'entry' },
    h('div', { class: 'head' },
      h('h1', { class: 'word', lang: 'en' }, e.word),
      h('p', { class: 'gender' }, 'English word · how to say it in French'),
      e.formOf ? h('p', { class: 'note' }, `“${e.formOf}” is a form of “${e.word}”.`) : e.seeFrom ? h('p', { class: 'note' }, `“${e.seeFrom}”: see “${e.word}”.`) : null,
      d.found ? h('p', { class: 'note' }, `“${d.word}” is also a French word. `, h('button', { type: 'button', class: 'link-btn', onclick: () => go(typed, 'fr') }, 'See the French word →')) : null),
    h('div', { class: 'stackc' },
      byPos.map(({ pos, groups }) => h('section', { class: 'card' }, h('h2', {}, pos || 'In French'),
        senses(pos, groups.slice(0, 6)),
        groups.length > 6 ? h('details', {}, h('summary', {}, `${groups.length - 6} more meanings`), senses(pos, groups.slice(6))) : null)),
      e.see.length ? h('p', { class: 'note' }, 'See also: ', e.see.map((w, i) => [i ? ' · ' : '', link(w)])) : null,
      h('p', { class: 'note' }, 'Tap a French word for its pronunciation, tips and sentences.')),
    h('p', { class: 'src' }, 'Source: ', h('a', { href: `https://en.wiktionary.org/wiki/${encodeURIComponent(e.word)}#Translations`, rel: 'noopener noreferrer' }, 'Wiktionary'), ' (CC BY-SA 4.0)'),
  ));
}
/** On a French entry whose spelling is also an English word (chat, pain, four). */
function englishNote(d, typed) {
  const e = d.english;
  if (!e) return null;
  const words = [...new Set(e.groups.flatMap((g) => g.words.slice(0, 1).map((x) => frLabel(x, g.pos))))].filter((w) => w.toLowerCase() !== d.word.toLowerCase()).slice(0, 3);
  if (!words.length) return null;
  return h('p', { class: 'also' }, `The English word “${e.formOf || e.seeFrom || e.word}”? In French: `, h('b', { lang: 'fr' }, words.join(', ')), '. ',
    h('button', { type: 'button', class: 'link-btn', onclick: () => go(typed, 'en') }, 'See it →'));
}

function renderMessage(text, words = []) {
  const box = h('div', { class: 'msg' }, h('p', {}, text));
  if (words.length) {
    box.append(h('p', { class: 'note' }, 'Did you mean:'), h('div', { class: 'chips' }, words.filter((w) => WORD_RE.test(w)).map((w) => h('button', { type: 'button', 'data-w': w }, w))));
  }
  $('result').replaceChildren(box);
}

// ------------------------------------------------------------- navigation
let lookupCtl = null;
async function lookup(word, from = '') {
  lookupCtl?.abort();
  lookupCtl = new AbortController();
  $('band').classList.add('compact');
  $('q').value = word;
  document.title = `${word} · Say it`;
  $('result').replaceChildren(h('div', { class: 'entry' }, h('div', { class: 'skel big' }), h('div', { class: 'skel' }), h('div', { class: 'skel' })));
  let r;
  try {
    r = await api.word(word, lookupCtl.signal);
  } catch (e) {
    if (e.name !== 'AbortError') renderMessage('No connection. Check your network and try again.');
    return;
  }
  const d = r.data;
  if (r.ok && d?.english && (from === 'en' || !d.found || (from !== 'fr' && d.first === 'en'))) {
    addRecent(word);
    renderEnglish(d, word);
  } else if (r.ok && d?.found) {
    addRecent(word.toLowerCase() === d.word.toLowerCase() ? d.word : word);
    renderEntry(d, word);
  } else if (r.status === 404) {
    renderMessage(`No result for “${word}”.`, d?.suggestions || []);
  } else if (r.status === 429) {
    renderMessage('Too many searches at once. Wait a few seconds.');
  } else {
    renderMessage('The dictionary is not answering. Try again in a moment.');
  }
}

function go(raw, from = '') {
  const word = String(raw).normalize('NFC').replace(/’/g, "'").trim().replace(/\s+/g, ' ');
  if (!WORD_RE.test(word)) {
    renderMessage('Type a French or English word (letters, apostrophe or hyphen, 48 characters at most).');
    return;
  }
  navigate(`?w=${encodeURIComponent(word)}${from ? `&from=${from}` : ''}`, { fresh: true });
}

// ---------------------------------------------------------------- modules
// Six modules share the page (settings: ?m=settings, plain pages:
// ?m=info&p=…): "Prononciation" (dictionary), "Verbes
// irréguliers" (?m=verbes), "Expressions" (?m=expressions) and "Atelier"
// (?m=atelier, with its workshops in &s=…).
function showModule(name) {
  const pron = name === 'pron';
  $('band').hidden = !pron;
  $('result').hidden = !pron;
  $('verbs').hidden = name !== 'verbs';
  $('idioms').hidden = name !== 'idioms';
  $('atelier').hidden = name !== 'atelier';
  $('settings').hidden = name !== 'settings';
  $('infos').hidden = name !== 'infos';
  for (const id of ['m-pron', 'm-verbs', 'm-idioms', 'm-atelier']) $(id).removeAttribute('aria-current');
  $({ pron: 'm-pron', verbs: 'm-verbs', idioms: 'm-idioms', atelier: 'm-atelier' }[name])?.setAttribute('aria-current', 'page');
}

/**
 * Play a word with a human recording when the dictionary has one, else the
 * device voice. Sound starts within 1.2 s: if the dictionary is slow, the
 * device voice plays now and the lookup finishes in the background (cached),
 * so the next tap gets the human voice.
 */
const wordLookups = new Map();
function lookupWord(word) {
  if (!wordLookups.has(word)) {
    const p = api.word(word).then((r) => (r.ok ? r.data?.audio || [] : [])).catch(() => []);
    wordLookups.set(word, p);
    p.then((a) => { if (!a.length) wordLookups.delete(word); });
  }
  return wordLookups.get(word);
}
async function playWord(word, btn) {
  btn?.classList.add('busy');
  const all = await within(lookupWord(word), 1200);
  const a = all?.find((x) => x.accent === get('accent').slice(3).toLowerCase()) || all?.[0];
  btn?.classList.remove('busy');
  if (a) return playUrl(api.audioSources(a), btn);
  speak(word, undefined, btn);
}

let verbsMounted = false;
let idiomsMounted = false;
const shared = () => ({ playWord, prefetchWord: lookupWord, speak, openWord: (w) => go(w), canOpen: (w) => WORD_RE.test(w), tvBlock, prefetchTv, humanSentences, loadSentences, sayButton, playSentence, findRecording });

/** Go to an address of the app ('' = home); options: see route(). */
function navigate(search, options) {
  if (location.search !== search) history.pushState({}, '', search || location.pathname);
  route(options);
}
/** The Atelier's hub (null) or a workshop, where it was left unless fresh. */
function atelierNav(sub, { fresh = false } = {}) {
  navigate((!fresh && sub && paneUrl(sub)) || `?m=workshop${sub ? `&s=${sub}` : ''}`, { fresh });
}
const goHome = () => navigate('', { fresh: true });

initDaily((sub) => { if (sub) atelierNav(sub); else navigate(''); });

initSoundMap();
document.addEventListener('dl:lesson', (e) => {
  navigate(`?m=workshop&s=${isSub(e.detail.sub) ? e.detail.sub : 'sounds'}&l=${encodeURIComponent(e.detail.id)}`, { open: true });
});

// What is on screen, and where each module was left: its address, its title.
// Switching modules parks a screen; coming back shows it as it was.
const PLAIN = ['settings', 'infos'];
let before = '';
let settingsPage = null;
const leave = () => navigate(before);
let view = null; // { mod, key }
const last = {};
const scrolls = new Map();
document.addEventListener('dl:url', () => { if (view?.mod === 'atelier') { last.atelier = { ...last.atelier, url: location.search }; noteUrl(location.search); } });

const boxOf = (mod) => $(mod === 'pron' ? 'result' : mod);

/**
 * Show the screen of the current address. fresh: start it again even if it is
 * still there; open: a lesson asked for by name; back: the browser's back or
 * forward button.
 */
function route({ fresh = false, open = false, back = false } = {}) {
  const params = new URLSearchParams(location.search);
  const m = { workshop: 'atelier', expressions: 'idioms', verbs: 'verbs', settings: 'settings', info: 'infos' }[params.get('m')] || 'pron';
  const sub = m === 'atelier' && isSub(params.get('s')) ? params.get('s') : null;
  const key = m === 'pron' ? `pron${location.search}` : m === 'atelier' ? `atelier/${sub || 'hub'}` : m === 'infos' ? `infos/${params.get('p')}` : m;
  if (view) {
    scrolls.set(view.key, window.scrollY);
    last[view.mod] = { ...last[view.mod], title: document.title };
    if (view.mod !== m) {
      stopListening();
      if (view.mod === 'atelier') parkAtelier(); else parkFrames(boxOf(view.mod));
    }
  }
  const same = view?.mod === m;
  // Where "← Retour" goes: the last screen that wasn't one of the plain pages.
  if (view && !PLAIN.includes(view.mod)) before = last[view.mod]?.url ?? '';
  const was = last[m];
  last[m] = { url: location.search };
  view = { mod: m, key };
  playerFor(sub === 'podcasts');
  stopAudio();
  hideSugg();
  showModule(m);
  if (!same && m !== 'atelier') unparkFrames(boxOf(m));
  let kept = false;
  if (m === 'atelier') {
    document.title = `${sub ? `${SUBS.find((x) => x.id === sub).title} · ` : ''}Workshop · Say it`;
    kept = mountAtelier($('atelier'), sub, shared(), atelierNav, { fresh, open });
  } else if (m === 'idioms') {
    document.title = 'French expressions · Say it';
    kept = idiomsMounted;
    if (!idiomsMounted) { idiomsMounted = true; mountIdioms($('idioms'), shared()); }
  } else if (m === 'verbs') {
    document.title = 'French verbs · Say it';
    kept = verbsMounted;
    if (!verbsMounted) { verbsMounted = true; mountVerbs($('verbs'), { playWord, prefetchWord: lookupWord, speak, openWord: (w) => go(w) }); }
  } else if (m === 'settings') {
    document.title = 'Settings · Say it';
    settingsPage?.stop();
    settingsPage = mountSettings($('settings'), { back: leave, level: () => openLevel(), backup: () => { navigate(''); $('progress')?.scrollIntoView({ block: 'center' }); } });
  } else if (m === 'infos') {
    document.title = `${pageTitle(params.get('p'))} · Say it`;
    mountPage($('infos'), params.get('p'), leave);
  } else if (!fresh && was?.url === location.search) {
    kept = true;
    document.title = was.title || document.title;
    refreshDaily();
  } else pronScreen(params);
  window.scrollTo({ top: (kept && !fresh) || back ? scrolls.get(key) || 0 : 0 });
}

/** The first module: an exercise, a word, or the home page. */
function pronScreen(params) {
  lookupCtl?.abort();
  const ex = params.get('ex');
  const w = params.get('w');
  if (ex) {
    $('band').classList.add('compact');
    document.title = 'Practice · Say it';
    mountPronPractice($('result'), ex, { playWord, speak, openWord: (w2) => go(w2), back: goHome });
  } else if (w && WORD_RE.test(w)) lookup(w, ['en', 'fr'].includes(params.get('from')) ? params.get('from') : '');
  else {
    $('band').classList.remove('compact');
    $('result').replaceChildren(dailyCard(), podcastCard(), pronMenu((k) => navigate(`?ex=${k}`, { fresh: true })), progressCard());
    $('q').value = '';
    document.title = 'Say it · French for English speakers';
    renderRecent();
  }
}

// ------------------------------------------------------------ autocomplete
let suggCtl = null;
let suggTimer = 0;
let active = -1;
function hideSugg() {
  $('sugg').hidden = true;
  $('q').setAttribute('aria-expanded', 'false');
  $('q').removeAttribute('aria-activedescendant');
  active = -1;
}
function showSugg(list) {
  const ul = $('sugg');
  if (!list.length) return hideSugg();
  ul.replaceChildren(...list.map(({ w, en }, i) => {
    const li = h('li', { role: 'option', id: `s${i}`, 'aria-selected': 'false', 'data-word': w, ...(en ? { 'data-en': '1' } : {}) }, h('span', { lang: en ? 'en' : 'fr' }, w), en ? h('small', {}, 'English → French') : null);
    li.addEventListener('mousedown', (e) => { e.preventDefault(); go(w, en ? 'en' : 'fr'); });
    return li;
  }));
  ul.hidden = false;
  $('q').setAttribute('aria-expanded', 'true');
}
function moveActive(delta) {
  const items = [...$('sugg').children];
  if (!items.length || $('sugg').hidden) return;
  active = (active + delta + items.length) % items.length;
  items.forEach((li, i) => li.setAttribute('aria-selected', String(i === active)));
  $('q').setAttribute('aria-activedescendant', items[active].id);
}

$('q').addEventListener('input', () => {
  clearTimeout(suggTimer);
  const q = $('q').value.trim().toLowerCase();
  if (!/^\p{L}[\p{L}' -]{0,39}$/u.test(q)) return hideSugg();
  suggTimer = setTimeout(async () => {
    suggCtl?.abort();
    suggCtl = new AbortController();
    try {
      const list = await api.suggest(q, suggCtl.signal);
      if ($('q').value.trim().toLowerCase() === q) showSugg(list.filter((x) => WORD_RE.test(x.w)));
    } catch { /* ignore */ }
  }, 120);
});
$('q').addEventListener('keydown', (e) => {
  if (e.key === 'ArrowDown') { e.preventDefault(); moveActive(1); }
  else if (e.key === 'ArrowUp') { e.preventDefault(); moveActive(-1); }
  else if (e.key === 'Escape') hideSugg();
  else if (e.key === 'Enter' && active >= 0 && !$('sugg').hidden) { e.preventDefault(); const { word, en } = $('sugg').children[active].dataset; go(word, en ? 'en' : 'fr'); }
});
$('q').addEventListener('blur', () => setTimeout(hideSugg, 100));

$('search').addEventListener('submit', (e) => { e.preventDefault(); go($('q').value); });
$('home').addEventListener('click', (e) => { e.preventDefault(); goHome(); });
// A tab brings its module back as it was left. The tab of the module on
// screen goes to its first page.
const TABS = { 'm-pron': ['pron', ''], 'm-verbs': ['verbs', '?m=verbs'], 'm-idioms': ['idioms', '?m=expressions'], 'm-atelier': ['atelier', '?m=workshop'] };
for (const [id, [mod, first]] of Object.entries(TABS)) {
  $(id).addEventListener('click', (e) => {
    e.preventDefault();
    if (view?.mod === mod) navigate(first, { fresh: true });
    else navigate(last[mod]?.url ?? first);
  });
}
watchDue($('due'));
document.addEventListener('click', (e) => {
  const b = e.target.closest?.('button[data-w]');
  if (b) go(b.dataset.w);
});
document.addEventListener('keydown', (e) => {
  if (e.key === '/' && document.activeElement !== $('q')) { e.preventDefault(); $('q').focus(); }
});
history.scrollRestoration = 'manual';
window.addEventListener('popstate', () => route({ back: true }));

// Back to top: appears once the page has been scrolled a long way.
{
  const top = $('totop');
  let ticking = false;
  window.addEventListener('scroll', () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => { top.hidden = window.scrollY < 900; ticking = false; });
  }, { passive: true });
  top.addEventListener('click', () => window.scrollTo({ top: 0, behavior: 'smooth' }));
}
if ('speechSynthesis' in window) speechSynthesis.getVoices();
// Links inside the app (footer, settings tab) change the screen, not the page.
document.addEventListener('click', (e) => {
  const link = e.target.closest?.('a[href^="?m=settings"], a[href^="?m=info"]');
  if (!link || e.ctrlKey || e.metaKey || e.shiftKey || e.button) return;
  e.preventDefault();
  navigate(link.getAttribute('href'), { fresh: true });
});
route();
welcome();
// Back from OpenRouter's page (own-ai.js): the code in the address is used once
// and leaves the address bar at once.
if (new URLSearchParams(location.search).get('m') === 'ai') {
  const params = new URLSearchParams(location.search);
  history.replaceState(null, '', '?m=settings');
  finishLogin(params).then(resume, () => resume(null, 'The connection to OpenRouter didn’t go through. Try again.')).finally(() => {
    set('talk', 'own');
    route({ fresh: true });
    document.querySelector('[data-setting="talk"]')?.scrollIntoView({ block: 'start' });
  });
}

// Installable app (Android "Add to home screen" / Play Store). The Trusted
// Types policy (trust.js) accepts our service worker and the speech worker only.
if ('serviceWorker' in navigator) {
  try {
    navigator.serviceWorker.register(scriptURL('./sw.js')).catch(() => {});
  } catch { /* the app works without it */ }
}
