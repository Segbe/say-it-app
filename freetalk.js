// Role-plays · Free talk: the learner says what they like, an AI answers in
// character. Three ways: online and free (relay/index.js on Cloudflare: nothing
// to install, after the learner agreed), on the device (chat-worker.js, one
// download of about 760 MB, for full privacy), or the learner's own Claude,
// ChatGPT or Mistral (own-ai.js). Without any, the written scene goes on by
// itself (freetalk-brain.js).
import { get, set } from './settings.js';
import { h, stepDone, WHOLE } from './dom.js';
import { sayButton } from './sentences.js';
import { canRecognise, prepareRecognition, hearOnce } from './sayit.js';
import { stopAudio } from './audio.js';
import { scriptURL } from './trust.js';
import { starsOf, surely } from './roleplay-judge.js';
import { online, relay } from './online.js';
import { askOwn, connected, ownCard, trouble } from './own-ai.js';
import { MAX_TURNS, DISTRESS, readTurn, reactionMessages, cleanReaction, plan, compose, fixMessages, cleanFix, genderSlip, englishSlip } from './freetalk-brain.js';
import { lexicon } from './lexicon.js';

const READY_KEY = 'si.chat.v1';
const SIZE = 'full';
export const MEGABYTES = 760;
const LIMIT = 'The AI has talked enough for today; it’s back tomorrow. The scene goes on with its written lines.';
const btn = (cls, t, fn) => h('button', { type: 'button', class: cls, onclick: fn }, t);

// ------------------------------------------------------------- the engine
let worker = null;
let loaded = false;
let nextId = 1;
let loadJob = null;
const jobs = new Map();
const onProgress = new Set();

// ------------------------------------------------------------- online
/** Which AI: 'net', 'phone', 'own', or null when never chosen (settings.js). */
const engineOf = () => (online() ? get('talk') : 'phone');
export const usesNet = () => engineOf() === 'net';
export const usesOwn = () => engineOf() === 'own' && Boolean(connected());
/** Can a conversation start now, without a set-up card? */
export const ready = () => (usesNet() || usesOwn() || (engineOf() === 'phone' && installed()));

/** One turn, online: { reply, goals, check }. Throws 'daily limit', 'slow down', 'busy'… */
async function askOnline(scene, history, done) {
  const reached = [...done].map((i) => i + 1);
  const out = usesOwn() ? await askOwn(scene, history, reached) : await relay('/talk', JSON.stringify({ scene: scene.id, talk: history.slice(-9), done: reached }), 15000);
  if (typeof out.reply !== 'string' || !out.reply) throw new Error('busy');
  const c = out.check || {};
  return { reply: out.reply, goals: (Array.isArray(out.goals) ? out.goals : []).map((n) => n - 1).filter((i) => i >= 0 && i < scene.turns.length), check: { kind: String(c.kind || 'none'), word: String(c.word || ''), better: String(c.better || ''), correction: String(c.correction || ''), why: String(c.why || '') } };
}

export const installed = () => { try { return localStorage.getItem(READY_KEY) === '1'; } catch { return false; } };
const setInstalled = (v) => { try { if (v) localStorage.setItem(READY_KEY, '1'); else localStorage.removeItem(READY_KEY); } catch { /* private mode */ } };

let gpu = null;
/** Can this device run it at a speaking pace? */
export function capable() {
  gpu ||= (async () => {
    if (!globalThis.Worker || !navigator.gpu) return false;
    try { return Boolean(await navigator.gpu.requestAdapter()); } catch { return false; }
  })();
  return gpu;
}

function drop(message) {
  worker?.terminate();
  worker = null;
  loaded = false;
  loadJob?.reject(new Error(message));
  loadJob = null;
  for (const j of jobs.values()) j.reject(new Error(message));
  jobs.clear();
}
/** Frees the memory (about 1 GB). The download stays. */
export const release = () => { if (worker && !loadJob) drop('released'); };

function engine() {
  if (worker) return worker;
  worker = new Worker(scriptURL('./chat-worker.js'), { type: 'module', name: 'free-talk' });
  worker.addEventListener('message', ({ data: m }) => {
    if (m.type === 'progress') for (const fn of onProgress) fn(m.loaded, m.total);
    else if (m.type === 'ready') { loaded = true; setInstalled(true); loadJob?.resolve(); loadJob = null; } else if (m.type === 'text') jobs.get(m.id)?.onText?.(m.text);
    else if (m.type === 'result') { jobs.get(m.id)?.resolve(m.text); jobs.delete(m.id); } else if (m.type === 'error') {
      if (m.id === undefined) { const j = loadJob; loadJob = null; j?.reject(new Error(m.message)); } else { jobs.get(m.id)?.reject(new Error(m.message)); jobs.delete(m.id); }
    }
  });
  worker.addEventListener('error', () => drop('worker'));
  return worker;
}
export function prepare(progress) {
  if (loaded) return Promise.resolve();
  if (progress) onProgress.add(progress);
  if (!loadJob) {
    loadJob = {};
    loadJob.promise = new Promise((resolve, reject) => { loadJob.resolve = resolve; loadJob.reject = reject; });
    engine().postMessage({ type: 'load', size: SIZE });
  }
  return loadJob.promise.finally(() => onProgress.delete(progress));
}
function ask(messages, { max, greedy, onText } = {}) {
  const id = nextId++;
  return new Promise((resolve, reject) => {
    jobs.set(id, { resolve, reject, onText });
    engine().postMessage({ type: 'run', id, size: SIZE, messages, max, greedy });
  });
}
export async function uninstall() {
  drop('removed');
  setInstalled(false);
  try {
    const c = await caches.open('transformers-cache');
    for (const r of await c.keys()) if (r.url.includes('LFM2.5-1.2B')) await c.delete(r);
  } catch { /* nothing kept */ }
}

// -------------------------------------------------------------- the set-up
/** The card shown before the first use. done(): ready to talk. */
export function setupCard(done) {
  if (!engineOf()) return onlineCard(done);
  if (engineOf() === 'own') return ownOr(done);
  return installCard(done);
}
/** One's own AI, with a way back to the free one (which says first what is sent). */
function ownOr(done) {
  const box = ownCard(done, () => box.replaceWith(onlineCard(done)));
  return box;
}
function onlineCard(done) {
  const box = h('section', { class: 'card ftsetup' });
  box.append(h('h2', {}, 'Talk freely'),
    h('p', {}, 'An AI plays the other person. Say what you like, in French: it really answers, and corrects your sentences. Nothing to install.'),
    h('ul', { class: 'ftfacts' },
      h('li', {}, 'Only the text of the conversation is sent, to a Cloudflare server. It is neither kept nor used to train an AI.'),
      h('li', {}, 'Don’t give your real details: make up a name, a date, a number.'),
      h('li', {}, 'The AI can be wrong, and gives no medical or financial advice.')),
    h('div', { class: 'row' }, btn('primary big', 'OK, start', () => { set('talk', 'net'); done(); })),
    btn('link-btn', 'Use my own AI (ChatGPT, Claude, Mistral…)', () => { box.replaceWith(ownOr(done)); }),
    btn('link-btn', `I’d rather keep everything on my device (${MEGABYTES} MB)`, () => { set('talk', 'phone'); box.replaceWith(installCard(done)); }));
  return box;
}
function installCard(done) {
  const box = h('section', { class: 'card ftsetup' });
  const other = () => (online() ? btn('link-btn', 'Use the online AI instead, nothing to install', () => { stopped = true; box.replaceWith(onlineCard(done)); }) : null);
  let stopped = false;
  const intro = [h('h2', {}, 'Talk freely'), h('p', {}, 'A small AI plays the other person. Say what you like, in French: it really answers.')];
  box.append(...intro, h('p', { class: 'note' }, 'Checking your device…'));
  capable().then((ok) => {
    if (!ok) {
      box.replaceChildren(...intro, h('p', {}, 'This device can’t run it: it takes a recent Chrome and a compatible graphics chip. Guided scenes work everywhere.'), ...[other()].filter(Boolean));
      return;
    }
    const bar = h('span', { class: 'dfill' });
    const state = h('p', { class: 'note', role: 'status' });
    const start = btn('primary big', installed() ? 'Open the conversation' : 'Install', async () => {
      start.disabled = true;
      bar.parentElement.hidden = false;
      state.textContent = 'Getting ready…';
      try {
        await prepare((l, t) => {
          if (t < 5e7) return; // small files first
          bar.style.width = `${Math.min(100, (l / t) * 100).toFixed(0)}%`;
          state.textContent = l < t ? `${Math.round(l / 1e6)} of ${Math.round(t / 1e6)} MB. Keep the app open.` : 'Almost ready…';
        });
        if (box.isConnected && !stopped) done();
      } catch (e) {
        start.disabled = false;
        start.textContent = 'Try again';
        bar.parentElement.hidden = true;
        state.textContent = /memory|alloc|lost|worker/i.test(e.message) ? 'Not enough free memory on the device. Close other apps, then try again.' : 'The download stopped. Part of it is kept: try again with a good connection.';
      }
    });
    box.replaceChildren(...[...intro,
      installed() ? null : h('ul', { class: 'ftfacts' }, h('li', {}, `One download, about ${MEGABYTES} MB: use Wi-Fi.`), h('li', {}, 'Everything happens on your device: your words never leave it. Free, no account.'), h('li', {}, 'It’s a small AI: it can say something silly. The goals and the explanations come from the app.')),
      h('div', { class: 'dbar', hidden: true }, bar), state, h('div', { class: 'row' }, start), installed() ? null : other()].filter(Boolean));
    if (box.dataset.auto) start.click();
  });
  return box;
}

// --------------------------------------------------------- the conversation
/**
 * Fills box with a free conversation on a scene. ctx: the app's helpers;
 * onEnd(stars): the scene is over. Returns { stop }.
 */
export function freeTalk(box, scene, ctx, { onEnd, buttons }) {
  const lang = scene.c === 'CA' ? 'fr-CA' : undefined;
  let net = usesNet() || usesOwn(); // led by an AI, until its allowance or its credit is used up
  let stopped = LIMIT;
  const lead = net;
  lexicon().catch(() => { /* genders are then not checked */ });
  const done = new Set();
  const history = [];
  const asked = [1]; // the scene's lines already said
  const notes = []; // corrections, for the recap
  let live = true;
  let busy = false;
  let rec = null;
  let turns = 0;
  let fixing = false;
  const log = h('div', { class: 'rplog' });
  const goals = h('ul', { class: 'ftgoals' }, scene.turns.map((t) => h('li', {}, h('span', { class: 'dtick', 'aria-hidden': 'true' }), h('span', {}, t.goal))));
  const count = h('span', {}, `0 / ${scene.turns.length}`);
  const sheet = h('details', { class: 'rpwords', open: true }, h('summary', {}, 'Your goals, in any order · ', count), goals);
  const status = h('p', { class: 'note', role: 'status', 'aria-live': 'polite' });
  const field = h('input', { type: 'text', class: 'gsearch', lang: 'fr', placeholder: 'Or type here…', 'aria-label': 'Your answer, in French', maxlength: '240', autocomplete: 'off', enterkeyhint: 'send' });
  const label = h('span', {}, 'Speak');
  const mic = h('button', { type: 'button', class: 'rpmic', hidden: !canRecognise() }, h('span', { class: 'si-ic', 'aria-hidden': 'true' }), label);
  const hint = btn('link-btn', 'A hint', () => {
    const t = scene.turns.find((x, i) => !done.has(i) && asked[i]) || scene.turns.find((x, i) => !done.has(i));
    if (t) hints.replaceChildren(h('p', { class: 'note' }, t.goal), ...t.ok.map((a) => h('p', { lang: 'fr' }, a, ' ', sayButton(a))));
  });
  const hints = h('div', { class: 'rphint fthint' });
  const dock = h('form', { class: 'card rpdock' }, h('div', { class: 'row' }, mic), h('div', { class: 'row ftrow' }, field, h('button', { type: 'submit', class: 'ghost' }, 'Send')), status, h('div', { class: 'row' }, hint), hints);
  box.replaceChildren(sheet, log, dock);
  const down = () => dock.scrollIntoView({ block: 'nearest' });

  const bubble = (me, text) => {
    const p = h('p', { lang: 'fr' }, text);
    const b = h('div', { class: `rpb ${me ? 'you' : 'them'}` }, h('small', {}, me ? 'You' : scene.who), p);
    log.append(b);
    return { b, p };
  };
  const voice = (b, text) => {
    const again = h('button', { type: 'button', class: 'rpplay', 'aria-label': 'Listen again' }, h('span', { class: 'mini-ic', 'aria-hidden': 'true' }));
    again.addEventListener('click', () => ctx.speak(text, lang, again));
    b.append(again);
    if (get('autoplay')) ctx.speak(text, lang, again);
  };
  const lock = (on, text = '') => { busy = on; mic.disabled = on; status.textContent = text; };

  const tip = (after, { why, better, ai }) => {
    const fixes = get('fixes');
    if (fixes === 'off') return;
    if (better) notes.push({ better, why });
    if (fixes === 'end') return;
    after.after(h('div', { class: 'fttip' }, why ? h('p', {}, why) : null, better ? h('p', {}, h('span', { class: 'note' }, ai === 'sound' ? '' : ai === 'net' ? 'Better: ' : ai ? 'Suggestion: ' : 'For example: '), h('b', { lang: 'fr' }, better), ' ', sayButton(better)) : null));
  };

  // Misheard: take the sentence back, put it right, send it again.
  let before = null;
  const back = (b, said) => {
    const at = before;
    b.append(btn('link-btn ftback', 'Misheard? Fix it', () => {
      if (busy || !live || before !== at) return;
      stopAudio();
      while (log.children.length > at.shown) log.lastElementChild.remove();
      history.length = at.said;
      notes.length = at.notes;
      asked.splice(0, asked.length, ...at.asked);
      turns = at.turns;
      done.clear();
      for (const i of at.done) done.add(i);
      [...goals.children].forEach((li, i) => li.classList.toggle('done', done.has(i)));
      count.textContent = `${done.size} / ${scene.turns.length}`;
      field.value = said;
      field.focus();
      status.textContent = 'Fix the words, then tap Send.';
    }));
  };

  async function say(text, spoken = false) {
    const said = text.replace(/\s+/g, ' ').trim();
    if (!said || busy || !live) return;
    stopAudio();
    if (fixing) worker?.postMessage({ type: 'stop' }); // the reply comes first
    hints.replaceChildren();
    field.value = '';
    log.querySelector('.ftback')?.remove();
    before = { shown: log.children.length, said: history.length, notes: notes.length, asked: [...asked], turns, done: [...done] };
    const mine = bubble(true, said);
    if (spoken) back(mine.b, said);
    if (DISTRESS.test(said)) {
      live = false;
      dock.replaceWith(h('section', { class: 'card' }, h('p', {}, h('b', {}, 'Let’s stop the game for a moment.')), h('p', {}, 'If this is really how you feel, you matter, and someone can listen right now: 3114 in France, 116 123 (Samaritans) in the UK and Ireland, 988 in the US and Canada. In immediate danger, call the emergency services.'), h('p', {}, 'If it was only a practice sentence, all is well: you can start a scene again.'), h('div', { class: 'row' }, buttons.menu())));
      return;
    }
    turns++;
    history.push({ me: true, text: said });
    const tick = (met) => {
      for (const i of met) { done.add(i); goals.children[i].classList.add('done'); }
      count.textContent = `${done.size} / ${scene.turns.length}`;
    };
    if (net && await sayOnline(said, mine, tick)) return;
    if (!live) return;
    log.querySelector('.rpb.wait')?.remove();
    const { met, ...found } = readTurn(scene, done, said);
    const g = found.slip ? null : genderSlip(said) || englishSlip(said);
    const slip = found.slip || (g && { why: g.why, model: g.better });
    tick(met);
    const p = plan(scene, done, asked, said, met.length);
    if (turns >= MAX_TURNS && p.n >= 0) Object.assign(p, { n: -1, line: scene.end, again: false });
    const over = p.n < 0;
    lock(true, p.react ? `${scene.who} is thinking…` : '');
    const theirs = bubble(false, '…');
    theirs.b.classList.add('wait');
    down();
    let reaction = '';
    if (p.react && !lead) {
      // Too long is worse than a plain answer: after 12 seconds the scene goes on.
      const late = new Promise((r) => { setTimeout(() => r(''), 12000); });
      try { reaction = cleanReaction(scene, said, await Promise.race([ask(reactionMessages(scene, history), { max: 32, greedy: true }), late])); } catch { /* the written line keeps the scene going */ }
    } else await new Promise((r) => { setTimeout(r, 350); });
    if (!live) return;
    const reply = compose(p, reaction, said);
    theirs.b.classList.remove('wait');
    theirs.p.textContent = reply;
    history.push({ me: false, text: reply });
    voice(theirs.b, reply);
    if (slip) tip(mine.b, { why: slip.why, better: slip.model });
    if (over) lock(true); else lock(false, net || !lead ? '' : stopped);
    down();
    if (!lead && !slip && said.split(' ').length > 2) {
      try {
        fixing = true;
        const mineNow = turns;
        const better = cleanFix(said, await ask(fixMessages(said), { max: 40, greedy: true }));
        if (mineNow === turns) fixing = false;
        if (better && live && /[.?!]$/.test(better)) { tip(mine.b, { better, ai: true }); down(); }
      } catch { /* no suggestion */ }
    }
    if (over && live) finish();
  }

  /** One turn led by the online AI; false when it can't: the written scene takes over for this turn. */
  async function sayOnline(said, mine, tick) {
    lock(true, `${scene.who} is thinking…`);
    const theirs = bubble(false, '…');
    theirs.b.classList.add('wait');
    down();
    let out;
    // What the scene's own rules surely recognise: the AI won't ask for it again.
    const { met: likely, slip } = readTurn(scene, new Set(done), said);
    const met = likely.filter((i) => surely(scene.turns[i], said));
    try { out = await askOnline(scene, history, new Set([...done, ...met])); } catch (e) {
      if (e.message === 'daily limit') net = false;
      else if (usesOwn() && trouble(e)) { net = false; stopped = trouble(e); }
      return false;
    }
    if (!live) return true;
    tick([...met, ...out.goals]);
    const all = done.size === scene.turns.length;
    const over = all || turns >= MAX_TURNS + 4;
    const reply = over && !all ? scene.end : out.reply;
    theirs.b.classList.remove('wait');
    theirs.p.textContent = reply;
    history.push({ me: false, text: reply });
    voice(theirs.b, reply);
    const c = out.check;
    if (c.kind === 'sound') tip(mine.b, { why: `We heard “${c.word}”. Did you mean “${c.better}”? Say it again.`, better: c.correction, ai: 'sound' });
    else if (c.kind === 'habit') tip(mine.b, { why: c.why, better: c.correction });
    else if (c.kind === 'french' && cleanFix(said, c.correction)) tip(mine.b, { better: c.correction, why: c.why, ai: 'net' });
    // The AI saw nothing: the app's own rules are surer than it.
    else if (slip) tip(mine.b, { why: slip.why, better: slip.model });
    else { const g = genderSlip(said) || englishSlip(said); if (g) tip(mine.b, g); }
    lock(over);
    down();
    if (over) finish();
    return true;
  }

  function finish() {
    live = false;
    const stars = starsOf(done.size, scene.turns.length);
    stepDone('say', WHOLE, { score: done.size / scene.turns.length, level: scene.level });
    onEnd(stars);
    dock.replaceWith(h('div', { class: 'card gresult' }, h('div', { class: 'gbig' }, buttons.stars(stars)), h('p', { class: 'big-score' }, `${done.size} / ${scene.turns.length}`), h('p', {}, done.size === scene.turns.length ? 'You reached every goal!' : 'The conversation ends here. Play again to reach the other goals.')),
      notes.length ? h('section', { class: 'card' }, h('h3', {}, 'To remember'), notes.map((x) => h('div', { class: 'ftnote' }, h('p', { lang: 'fr' }, x.better, ' ', sayButton(x.better)), x.why ? h('p', { class: 'note' }, x.why) : null))) : get('fixes') === 'off' ? null : h('p', { class: 'note' }, 'Nothing to correct this time.'),
      h('div', { class: 'row gmid' }, buttons.again(), buttons.menu()));
    log.lastElementChild?.scrollIntoView({ block: 'nearest' });
  }

  mic.addEventListener('click', async () => {
    if (mic.dataset.state === 'on') { rec?.stop(); return; }
    if (mic.dataset.state || busy) return;
    stopAudio();
    const idle = (msg = '') => { mic.dataset.state = ''; label.textContent = 'Speak'; status.textContent = msg; };
    try {
      mic.dataset.state = 'load';
      label.textContent = 'Getting ready…';
      await prepareRecognition((f) => { if (mic.dataset.state === 'load') label.textContent = `Loading ${Math.round(f * 100)}%`; });
      if (!live || !mic.isConnected) return;
      mic.dataset.state = 'on';
      label.textContent = 'Listening… tap to stop';
      rec = hearOnce({ maxMs: 20000, talk: true, onLevel: (l) => mic.style.setProperty('--lv', l.toFixed(2)), onThinking: () => { mic.dataset.state = 'think'; label.textContent = 'Checking…'; } });
      const heard = await rec.done;
      rec = null;
      idle(heard ? '' : 'I didn’t hear anything. Try again?');
      if (heard) say(heard, true);
    } catch (e) {
      rec = null;
      idle(e?.name === 'AbortError' ? '' : e?.name === 'NotAllowedError' ? 'The microphone is blocked. You can type instead.' : 'Something went wrong. Try again, or type.');
    }
  });
  dock.addEventListener('submit', (e) => { e.preventDefault(); say(field.value); });

  // The other person opens the scene with its written line: no wait.
  history.push({ me: false, text: scene.turns[0].say });
  voice(bubble(false, scene.turns[0].say).b, scene.turns[0].say);
  return { stop: () => { live = false; rec?.stop(); worker?.postMessage({ type: 'stop' }); }, pause: () => { rec?.stop(); } };
}
