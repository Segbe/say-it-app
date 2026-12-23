// Atelier · Role-plays: the app plays one side of a short conversation, the
// learner answers aloud in their own words (or picks an answer). The goal is
// given in French, never the sentence; a hint shows model answers.
import { get } from './settings.js';
import { h, stepDone, placeUrl, WHOLE } from './dom.js';
import { shuffle } from './bank.js';
import { addReview, registerDeck } from './review.js';
import { sayButton } from './sentences.js';
import { canRecognise, prepareRecognition, hearOnce } from './sayit.js';
import { stopAudio } from './audio.js';
import { judge, starsOf } from './roleplay-judge.js';
import { freeTalk, setupCard, installed, ready, usesNet, usesOwn, uninstall, release, MEGABYTES } from './freetalk.js';
import { connected } from './own-ai.js';

const STORE = 'si.roleplay.v1';
const WHERE = { CA: 'Québec', BE: 'Belgium', CH: 'Switzerland' };
const LEVELS = { 1: 'A1', 2: 'A2–B1', 3: 'B1–B2' };
let data = null;
let loading = null;
function load() {
  loading ||= fetch('roleplay.json').then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json(); }).then((d) => { data = d; return d; }).catch((e) => { loading = null; throw e; });
  return loading;
}
const progress = () => { try { const p = JSON.parse(localStorage.getItem(STORE) || '{}'); return { best: p.best && typeof p.best === 'object' ? p.best : {}, free: p.free === true }; } catch { return { best: {}, free: false }; } };
const save = (p) => { try { localStorage.setItem(STORE, JSON.stringify(p)); } catch { /* private mode */ } };
const btn = (cls, t, fn) => h('button', { type: 'button', class: cls, onclick: fn }, t);
const stars = (n) => h('span', { class: 'gstars', role: 'img', 'aria-label': `${n} of 3 stars` }, [1, 2, 3].map((i) => h('span', { class: i <= n ? 'on' : '' }, '★')));

export async function mountRoleplay(root, ctx) {
  let live = 0; // changes when the learner leaves a scene: late answers are dropped
  let rec = null;
  let mode = canRecognise() ? 'say' : 'pick';
  let free = progress().free; // free talk (AI) or guided scenes; not ready: the set-up card says what to do
  let talk = null;
  const quiet = () => { live++; talk?.stop(); talk = null; rec?.stop(); rec = null; stopAudio(); };
  const top = () => window.scrollTo({ top: 0 });
  const show = (...kids) => { quiet(); root.replaceChildren(h('div', { class: 'vhead' }, ctx.header()), ...kids.flat().filter(Boolean)); };
  show(h('p', { class: 'note' }, 'Loading…'));
  try { await load(); } catch {
    show(h('p', {}, 'The scenes could not be loaded.'), h('div', { class: 'row' }, btn('primary', 'Try again', () => mountRoleplay(root, ctx))));
    return quiet;
  }

  const setUrl = (id) => placeUrl(root, `?m=workshop&s=roleplay${id ? `&l=${id}` : ''}`);

  let atMenu = false;
  const onSetting = (e) => { if (e.detail.id === 'talk' && atMenu) menu(); };
  document.addEventListener('dl:setting', onSetting);
  function menu() {
    atMenu = true;
    const best = progress().best;
    const seg = (v, t) => { const b = btn('seg', t, () => { mode = v; menu(); }); b.setAttribute('aria-pressed', String(mode === v)); return b; };
    setUrl(null);
    const kind = (v, t) => { const b = btn('seg', t, () => { free = v; save({ ...progress(), free }); menu(); }); b.setAttribute('aria-pressed', String(free === v)); return b; };
    show(h('div', { class: 'segs', role: 'group', 'aria-label': 'Kind of conversation' }, kind(false, 'Guided scene'), kind(true, 'Free, with AI')),
      h('p', {}, free ? 'Say what you like, in French: the AI answers and stays in its role. Your goals are ticked off as you go.' : 'A real little conversation: they speak, you answer in your own words. No sentence to repeat, just something to get done.'),
      free && !ready() ? setupCard(menu) : null,
      !free && canRecognise() ? h('div', { class: 'segs', role: 'group', 'aria-label': 'How to answer' }, seg('say', 'Say it'), seg('pick', 'Tap the answer')) : null,
      [...new Set(data.scenes.map((s) => s.group))].flatMap((g) => [h('h3', {}, g), h('div', { class: 'rpgrid' }, data.scenes.filter((s) => s.group === g).map((s) => {
        const b = btn('rpcard', null, () => { play(s); top(); });
        b.append(h('span', { class: 'rpicon', 'aria-hidden': 'true' }, s.icon), h('span', {}, h('strong', {}, s.title, s.c ? [' ', h('span', { class: `tflag ${s.c}` }, WHERE[s.c])] : null), h('span', { class: `glv l${s.level}` }, `${LEVELS[s.level]} · ${s.turns.length} turns`)), stars(best[s.id] || 0));
        return b;
      }))]),
      free && usesNet() ? h('p', { class: 'note' }, 'The free AI (Gemma, by Google) answers online, at Cloudflare: only the text is sent, and it isn’t kept. It can be wrong, and gives no medical or financial advice. ', h('a', { href: '?m=settings' }, 'Change →')) : null,
      free && usesOwn() ? h('p', { class: 'note' }, `${connected().name} (by ${connected().by}) answers, on your own account: only the text is sent, straight to them. It can be wrong, and gives no medical or financial advice. `, h('a', { href: '?m=settings' }, 'Change →')) : null,
      free && !usesNet() && !usesOwn() && ready() ? h('p', { class: 'note' }, 'A small AI (LFM2.5, by Liquid AI) runs on your device: it can be wrong, and gives no medical or financial advice. ', installed() ? btn('link-btn', `Delete the AI (free ${MEGABYTES} MB)`, async () => { await uninstall(); menu(); }) : null) : null,
      h('p', { class: 'note' }, 'Your answer is judged on the words that matter: several ways of saying it are accepted.'));
  }

  const wordsOf = (s) => h('details', { class: 'rpwords' }, h('summary', {}, 'Useful words'),
    s.words.map((w) => h('div', {}, h('p', {}, h('b', { lang: 'fr' }, w.fr), ` · ${w.en}`), sayButton(w.fr))),
    btn('link-btn', 'The whole theme →', () => document.dispatchEvent(new CustomEvent('dl:lesson', { detail: { sub: 'terms', id: s.pack } }))));

  function playFree(s) {
    atMenu = false;
    setUrl(s.id);
    const box = h('div', { class: 'ftbox' });
    show(h('div', { class: 'gtop' }, btn('link-btn', '← Stop', () => { menu(); top(); }), h('strong', {}, `${s.icon} ${s.title}`), h('span', {})), h('p', { class: 'gidea' }, s.intro), s.words ? wordsOf(s) : null, box);
    const me = live;
    const begin = () => {
      if (me !== live || !box.isConnected) return;
      talk = freeTalk(box, s, ctx, {
        onEnd: (n) => { const p = progress(); p.best[s.id] = Math.max(p.best[s.id] || 0, n); save(p); },
        buttons: { stars, again: () => btn('primary', 'Play again', () => { playFree(s); top(); }), menu: () => btn('ghost', 'All scenes', () => { menu(); top(); }) },
      });
    };
    if (usesNet() || usesOwn()) { queueMicrotask(begin); return; }
    box.append(setupCard(begin));
    if (installed()) box.querySelector('.ftsetup').dataset.auto = '1';
  }

  function play(s) {
    atMenu = false;
    if (free) { playFree(s); return; }
    setUrl(s.id);
    let i = 0;
    let good = 0;
    const lang = s.c === 'CA' ? 'fr-CA' : undefined;
    const log = h('div', { class: 'rplog' });
    const dock = h('section', { class: 'card rpdock' });
    show(h('div', { class: 'gtop' }, btn('link-btn', '← Stop', () => { menu(); top(); }), h('strong', {}, `${s.icon} ${s.title}`), h('span', {})), h('p', { class: 'gidea' }, s.intro), s.words ? wordsOf(s) : null, log, dock);
    const me = live;
    const here = () => me === live;
    const down = () => dock.scrollIntoView({ block: 'nearest' });
    const them = (text) => {
      const again = h('button', { type: 'button', class: 'rpplay', 'aria-label': 'Listen again' }, h('span', { class: 'mini-ic', 'aria-hidden': 'true' }));
      again.addEventListener('click', () => ctx.speak(text, lang, again));
      log.append(h('div', { class: 'rpb them' }, h('small', {}, s.who), h('p', { lang: 'fr' }, text), again));
      if (get('autoplay')) ctx.speak(text, lang, again);
    };
    const you = (text) => log.append(h('div', { class: 'rpb you' }, h('small', {}, 'You'), h('p', { lang: 'fr' }, text)));

    const turn = () => {
      if (i >= s.turns.length) { finish(); return; }
      const t = s.turns[i];
      let first = true; // only the first try counts for the stars
      let usedHint = false;
      them(t.say);
      const next = () => { i++; turn(); };
      const score = (ok) => {
        if (!first) return;
        first = false;
        if (ok && !usedHint) good++; else addReview('roleplay', `${s.id}.${i}`);
      };
      const ask = () => {
        const out = h('div', { class: 'rpout', 'aria-live': 'polite' });
        const hint = btn('link-btn', 'A hint', () => { usedHint = true; hint.replaceWith(h('div', { class: 'rphint' }, t.ok.map((a) => h('p', { lang: 'fr' }, a, ' ', sayButton(a))))); });
        const goal = h('p', { class: 'rpgoal' }, h('small', {}, `Your goal · ${i + 1} / ${s.turns.length}`), t.goal);
        if (mode === 'pick') {
          const options = shuffle([{ s: t.ok[0], ok: true }, ...t.no.map((x) => ({ ...x, ok: false }))]);
          const list = options.map((o) => btn('opt', o.s, () => {
            list.forEach((b, k) => { b.disabled = true; if (options[k].ok) b.classList.add('right'); });
            if (!o.ok) list[options.indexOf(o)].classList.add('wrong');
            score(o.ok);
            out.replaceChildren(h('p', { class: o.ok ? 'good' : 'bad' }, o.ok ? 'Right!' : 'Not quite.'), ...(o.ok ? [] : [h('p', {}, o.why)]),
              h('p', { lang: 'fr' }, h('b', {}, t.ok[0]), ' ', sayButton(t.ok[0])),
              h('div', { class: 'row' }, btn('primary', 'Next →', () => { you(t.ok[0]); next(); })));
            down();
          }));
          for (const b of list) b.lang = 'fr';
          dock.replaceChildren(goal, h('div', { class: 'opts' }, list), out);
        } else {
          const label = h('span', {}, 'Answer');
          const mic = h('button', { type: 'button', class: 'rpmic' }, h('span', { class: 'si-ic', 'aria-hidden': 'true' }), label);
          const idle = (text = 'Answer') => { mic.dataset.state = ''; mic.disabled = false; label.textContent = text; };
          const skip = btn('link-btn', 'Tap an answer instead', () => { rec?.stop(); mode = 'pick'; ask(); });
          mic.addEventListener('click', async () => {
            if (mic.dataset.state === 'on') { rec?.stop(); return; }
            if (mic.dataset.state) return;
            out.replaceChildren();
            stopAudio();
            try {
              mic.dataset.state = 'load';
              label.textContent = 'Getting ready…';
              await prepareRecognition((f) => { if (mic.dataset.state === 'load') label.textContent = `Loading ${Math.round(f * 100)}%`; });
              if (!here() || !mic.isConnected) return;
              mic.dataset.state = 'on';
              label.textContent = 'Listening… tap to stop';
              rec = hearOnce({ maxMs: 18000, talk: true, onLevel: (l) => mic.style.setProperty('--lv', l.toFixed(2)), onThinking: () => { mic.dataset.state = 'think'; label.textContent = 'Checking…'; } });
              const heard = await rec.done;
              rec = null;
              if (!here() || !mic.isConnected) return;
              answer(heard);
            } catch (e) {
              rec = null;
              if (!here() || !mic.isConnected) return;
              idle('Try again');
              if (e?.name !== 'AbortError') out.replaceChildren(h('p', { class: 'bad' }, e?.name === 'NotAllowedError' ? 'The microphone is blocked: allow it in the browser settings, or tap an answer instead.' : 'Something went wrong. Try again, or tap an answer instead.'));
            }
          });
          const answer = (heard) => {
            const v = judge(t, heard);
            if (v.r === 'none') { idle('Try again'); out.replaceChildren(h('p', { class: 'bad' }, 'I didn’t hear anything.')); return; }
            // Close to a model sentence: its sounds feed the sound map too.
            if (v.score >= 60) mic.dispatchEvent(new CustomEvent('dl:said', { bubbles: true, detail: { score: v.score, target: v.model, heard, mini: true } }));
            const ok = v.r === 'good';
            score(ok);
            idle('Say it again');
            const natural = v.score >= 90 ? null : h('p', { lang: 'fr' }, h('span', { class: 'note', lang: 'en' }, ok ? 'You can also say: ' : 'For example: '), h('b', {}, v.model), ' ', sayButton(v.model));
            out.replaceChildren(...[
              h('p', {}, h('span', { class: 'note' }, 'Heard: '), h('i', { lang: 'fr' }, heard)),
              h('p', { class: ok ? 'good' : 'bad' }, { good: 'Message received!', almost: 'Almost: part of the message is missing.', off: 'The message did not get through.', poor: 'People will understand, but…' }[v.r]),
              v.why ? h('p', {}, v.why) : null, natural,
              h('div', { class: 'row' }, btn('primary', ok ? 'Next →' : 'Carry on anyway →', () => { you(ok ? heard : v.model); next(); })),
            ].filter(Boolean));
            down();
          };
          mic.addEventListener('dl:heard', (e) => answer(e.detail)); // tests
          dock.replaceChildren(goal, h('div', { class: 'row' }, mic), h('div', { class: 'row' }, hint, skip), out);
        }
        down();
      };
      ask();
    };

    const finish = () => {
      them(s.end);
      const n = starsOf(good, s.turns.length);
      const p = progress();
      p.best[s.id] = Math.max(p.best[s.id] || 0, n);
      try { localStorage.setItem(STORE, JSON.stringify(p)); } catch { /* private mode */ }
      stepDone('say', WHOLE, { score: good / s.turns.length, level: s.level });
      const nx = data.scenes[(data.scenes.indexOf(s) + 1) % data.scenes.length];
      dock.replaceChildren(h('div', { class: 'card gresult' }, h('div', { class: 'gbig' }, stars(n)), h('p', { class: 'big-score' }, `${good} / ${s.turns.length}`), h('p', {}, n === 3 ? 'Perfect: you can handle this!' : 'Play the scene again without hints to earn the stars.')),
        h('div', { class: 'row gmid' }, btn('primary', `${nx.icon} ${nx.title} →`, () => { play(nx); top(); }), btn('ghost', 'Play again', () => { play(s); top(); }), btn('ghost', 'All scenes', () => { menu(); top(); })),
        h('details', {}, h('summary', {}, 'Sentences to keep'), h('div', { class: 'rpkeep' }, s.turns.map((t) => h('div', {}, h('small', {}, t.goal), h('p', { lang: 'fr' }, t.ok[0], ' ', sayButton(t.ok[0])))))));
      dock.classList.remove('rpdock');
      down();
    };
    turn();
  }

  const want = data.scenes.find((s) => s.id === new URLSearchParams(location.search).get('l'));
  if (want) play(want); else menu();
  // Parked while another module is open: the scene goes on when the learner is back.
  return { stop: () => { document.removeEventListener('dl:setting', onSetting); quiet(); release(); }, pause: () => { rec?.stop(); talk?.pause(); stopAudio(); } };
}

registerDeck({
  id: 'roleplay',
  title: 'Role-plays',
  load: async () => { const d = await load(); return new Map(d.scenes.flatMap((s) => s.turns.map((t, i) => [`${s.id}.${i}`, { s, t }]))); },
  flash: ({ s, t }) => ({
    front: [h('p', { class: 'fq' }, `${s.icon} ${s.who}:`), h('p', { class: 'qsentence', lang: 'fr' }, t.say), h('p', {}, t.goal)],
    back: t.ok.map((a) => h('p', { class: 'gsol', lang: 'fr' }, a, ' ', sayButton(a))),
  }),
});
