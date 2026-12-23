// Module "Workshop" (?m=workshop): thirteen workshops in one place, each at
// ?m=workshop&s=<id> (see SUBS), some with a lesson opened by &l=<lesson>.
import { h, parkFrames, unparkFrames } from './dom.js';
import { stopListening } from './sayit.js';
import { fauxamisBank } from './fauxamis.js';
import { phrasalBank } from './phrasal.js';
import { idiomsBank } from './idioms.js';
import { mountSpeech } from './speech.js';
import { mountIntonation } from './intonation.js';
import { mountShadowing } from './shadowing.js';
import { mountSounds } from './sounds.js';
import { mountRoleplay } from './roleplay.js';
import { mountTerms } from './terms.js';
import { mountHeart } from './heart.js';
import { mountPodcasts } from './podcasts.js';
import { mountGrammar } from './grammar.js';
import { mountPictures } from './pictures.js';
import { mountReview, reviewCounts, onReviewChange, registerDeck } from './review.js';
import { withSayIt } from './sayit.js';
import { officialLinks } from './official.js';

export const SUBS = [
  { id: 'sounds', title: 'The sounds', glyph: 'ʁ', desc: 'U or ou, an or on, the French r… See the mouth, hear the difference, say it. And your own sound map.', mount: mountSounds, stat: '19 sounds' },
  { id: 'roleplay', title: 'Role-plays', glyph: '…', desc: 'At the café, the doctor’s, the town hall, a job interview: they speak, you answer out loud.', mount: mountRoleplay, stat: '26 scenes' },
  { id: 'heart', title: 'The heart', glyph: '♥\uFE0E', desc: 'Say what you feel, flirt, comfort a friend. And learn grammar, the Moon or the offside rule in love letters.', mount: mountHeart, stat: '55 love lines · 12 letters' },
  { id: 'podcasts', title: 'Podcasts', glyph: '▶\uFE0E', desc: 'French radio, storytellers and teachers: shows chosen by level, to play here.', mount: mountPodcasts, stat: '46 shows' },
  { id: 'terms', title: 'Words for real life', glyph: '“”', desc: 'Doctor, flat, payslip, train, feelings: the words and sentences daily life in France asks for.', mount: mountTerms, stat: '431 words · 189 sentences' },
  { id: 'grammar', title: 'Grammar', glyph: 'le', desc: 'French grammar from A1 to B2 in one-minute lessons and games, with the traps English sets.', mount: mountGrammar, stat: '68 lessons · 368 exercises' },
  { id: 'fauxamis', title: 'False friends', glyph: '≠', desc: 'Actuellement is not “actually”. Lookalikes that fool English speakers.', bank: fauxamisBank, store: 'si.fauxamis.v1', unit: 'words' },
  { id: 'pictures', title: 'What is this called?', glyph: '?', desc: 'A picture, a few seconds: name it in French, with le or la. Drawings, silhouettes and real photos.', mount: mountPictures, stat: '2,161 pictures · 25 themes' },
  { id: 'phrasal', title: 'Verbs + à, de…', glyph: 'à', desc: 'Penser à, avoir besoin de, se souvenir de: the verb and the little word that follows it.', bank: phrasalBank, store: 'si.phrasal.v1', unit: 'verbs' },
  { id: 'parler', title: 'Natural speech', glyph: '∿', desc: '“Chais pas”, “y a pas”, liaisons and swallowed letters: French as people say it, plus a dictation.', mount: mountSpeech, stat: '7 patterns · real voices' },
  { id: 'intonation', title: 'Intonation', glyph: '↗\uFE0E↘\uFE0E', desc: 'Oui or si, “c’est… qui”, and when the voice goes up or down.', mount: mountIntonation, stat: 'Answers · focus · melody' },
  { id: 'shadowing', title: 'Shadowing', glyph: '≈', desc: 'Listen to a real voice, repeat, record yourself and compare.', mount: mountShadowing, stat: '8 themes' },
  { id: 'revisions', title: 'Reviews', glyph: '↻\uFE0E', desc: 'Your mistakes come back at the right time, until you know them.', mount: mountReview },
];
const byId = new Map(SUBS.map((s) => [s.id, s]));
export const isSub = (s) => byId.has(s);

function knownOf(store) {
  try { return Object.keys(JSON.parse(localStorage.getItem(store) || '{}').known || {}).length; } catch { return 0; }
}

/** Quick links: the hub, and every workshop (the current one starts again). */
function subnav(sub, go) {
  const due = reviewCounts().due;
  const nav = h('nav', { class: 'asubnav', 'aria-label': 'Workshops' },
      h('a', { href: '?m=workshop', class: 'ahome', onclick: (e) => { e.preventDefault(); go(null); } }, '← Workshop'),
      SUBS.map((s) => h('a', {
        href: `?m=workshop&s=${s.id}`, class: `apill a-${s.id}`, 'aria-current': s.id === sub.id ? 'page' : null,
        onclick: (e) => { e.preventDefault(); go(s.id, { fresh: s.id === sub.id }); },
      }, s.title, s.id === 'revisions' && due ? h('span', { class: 'abadge' }, String(due)) : null)));
  // The current one in sight, wherever it is in the row (measured from its neighbour: the current one is pinned, style.css).
  requestAnimationFrame(() => { const b = nav.querySelector('[aria-current]')?.previousElementSibling; if (b) nav.scrollLeft = b.offsetLeft + b.offsetWidth - 60; });
  return nav;
}
/** Header of a workshop: quick links and title. */
function header(sub, go) {
  return h('div', { class: 'ahead' },
    subnav(sub, go),
    h('h1', { class: `vtitle atitle a-${sub.id}` }, h('span', { class: 'aglyph', 'aria-hidden': 'true' }, sub.glyph), sub.title));
}

function hub(root, go) {
  const { due, total, learned } = reviewCounts();
  const tile = (s) => {
    let stat = null;
    if (s.bank) {
      stat = h('span', { class: 'astat' }, '…');
      s.bank.load().then(() => { const n = s.bank.count(); const k = knownOf(s.store); stat.textContent = k ? `${k} / ${n} known` : `${n} ${s.unit}`; }).catch(() => { stat.textContent = ''; });
    } else if (s.stat) {
      stat = h('span', { class: 'astat' }, s.stat);
    } else if (s.id === 'revisions') {
      stat = h('span', { class: 'astat' }, due ? `${due} to review today` : total ? `${total} cards · ${learned} learned` : 'Empty box');
    }
    const a = h('a', { href: `?m=workshop&s=${s.id}`, class: `atile a-${s.id}${s.id === 'revisions' && due ? ' hot' : ''}` },
      h('span', { class: 'aglyph', 'aria-hidden': 'true' }, s.glyph),
      h('strong', {}, s.title),
      h('span', { class: 'adesc' }, s.desc),
      stat);
    a.addEventListener('click', (e) => { e.preventDefault(); go(s.id); });
    return a;
  };
  root.replaceChildren(
    h('section', { class: 'ahero' },
      h('p', { class: 'akicker' }, 'Workshop'),
      h('h1', {}, 'Go further than the word.'),
      h('p', {}, 'Thirteen workshops to understand French the way people speak it, and to say it naturally. Real voices, exercises, and reviews that come back at the right time.'),
      due ? h('a', { href: '?m=workshop&s=revisions', class: 'acta', onclick: (e) => { e.preventDefault(); go('revisions'); } }, `↻ ${due} card${due > 1 ? 's' : ''} to review today`) : null),
    h('div', { class: 'agrid' }, SUBS.map(tile)),
    officialLinks(),
    h('p', { class: 'note acredits' }, 'Sentences and voices from Tatoeba; pronunciations from Lexique 3; conjugations from the Lefff. Your progress stays on this device.'));
}

// Every open workshop keeps its own box: switching to another one, or to
// another module, only parks it. id → { el, url, ctl }
const panes = new Map();
let front = null;
// These start pages show numbers that change elsewhere: drawn again each time.
const STALE = { revisions: (el) => !el.querySelector('.flash'), sounds: (el) => !!el.querySelector('.slegend') };

/** The address where a workshop was left (null: not open). */
export const paneUrl = (id) => panes.get(id)?.url || null;
/** The front workshop moved (a lesson opened…): remember its address. */
export function noteUrl(url) { if (front) front.url = url; }
/** Out of sight: sounds off, clocks stopped. */
export function parkAtelier() {
  if (!front) return;
  stopListening();
  front.ctl?.pause?.();
  parkFrames(front.el);
}

/**
 * Show the hub (sub = null) or one workshop, as it was left when its address
 * is the same; fresh: start it again; open: asked for by name, so a finished
 * round doesn't count. base: the app's shared helpers (speak, playWord,
 * openWord, sayButton…); nav(sub, options) changes the address.
 * Returns true when the workshop was already there.
 */
export function mountAtelier(root, sub, base, nav, { fresh = false, open = false } = {}) {
  const s = byId.get(sub);
  const id = s ? s.id : 'hub';
  const old = panes.get(id);
  if (front && front !== old) { parkAtelier(); front.el.hidden = true; }
  const keep = s && old && !fresh && old.url === location.search && !STALE[id]?.(old.el) && !(open && old.el.querySelector('.gresult, .presult') && !old.el.querySelector('.gresult .primary.big'));
  if (keep) {
    front = old;
    old.el.hidden = false;
    unparkFrames(old.el);
    // The "cards due" badge may have changed meanwhile.
    old.el.querySelector('.asubnav')?.replaceWith(subnav(s, nav));
    return true;
  }
  if (old) { old.ctl?.stop?.(); s?.bank?.unmount(); old.el.remove(); }
  const pane = { el: h('div', { class: 'verbs atelier' }), url: location.search, ctl: null };
  panes.set(id, pane);
  front = pane;
  root.append(pane.el);
  if (!s) { hub(pane.el, nav); return false; }
  const ctx = { ...base, header: () => header(s, nav), done: () => {} };
  Promise.resolve(s.bank ? s.bank.mount(pane.el, ctx) : s.mount(pane.el, ctx)).then((ctl) => {
    pane.ctl = typeof ctl === 'function' ? { stop: ctl, pause: ctl } : ctl;
    if (panes.get(id) !== pane) { pane.ctl?.stop?.(); return; }
    // Left before it was ready: start again next time.
    if (pane.el.closest('[hidden]')) { pane.ctl?.stop?.(); panes.delete(id); pane.el.remove(); if (front === pane) front = null; }
  });
  return false;
}

// The idioms are reviewed from the Atelier too (their deck is registered by
// idioms.js); the irregular verbs register theirs here.
let verbsData = null;
registerDeck({
  id: 'verbs',
  title: 'French verbs',
  load: async () => {
    if (!verbsData) {
      const r = await fetch('verbs.json');
      if (!r.ok) throw new Error(String(r.status));
      verbsData = (await r.json()).data;
    }
    return new Map(Object.entries(verbsData));
  },
  flash: (v, ctx) => {
    const say = (text) => {
      const b = h('button', { type: 'button', class: 'form-btn', 'aria-label': `Listen: “${text}”` }, h('span', { class: 'mini-ic', 'aria-hidden': 'true' }));
      b.addEventListener('click', () => ctx.speak(text, undefined, b));
      return withSayIt(b, text, { mini: true });
    };
    const forms = [v.t.PR[0] || v.t.PR[2], v.t.PR[3], v.t.PC[0] || v.t.PC[2], v.t.FU[0] || v.t.FU[2]].filter(Boolean);
    return {
      front: [h('p', { class: 'fq' }, 'Present (je, nous), passé composé and future?'), h('p', { class: 'qbig', lang: 'fr' }, v.inf, ' ', say(v.inf)), h('p', { class: 'en' }, v.en)],
      back: forms.map((f) => h('p', { class: 'fa vforms', lang: 'fr' }, h('strong', {}, f), ' ', say(f))),
    };
  },
});

/** Live badge for the nav tab: cards due today. */
export function watchDue(el) {
  const paint = () => { const n = reviewCounts().due; el.textContent = n ? String(n) : ''; el.hidden = !n; };
  paint();
  onReviewChange(paint);
}
