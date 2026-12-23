// Workshop · The heart: feelings and love as a way into everything else.
//   the pyramid      five vocabulary packs, one per level of needs (terms.js)
//   love lines       what an English love line becomes in real French (heart.json)
//   letters          love letters which teach science, money, history… and grammar
//   love, scenes     the other packs and the role-plays of the same theme
import { get } from './settings.js';
import { h, stepDone, placeUrl } from './dom.js';
import { shuffle } from './bank.js';
import { addReview, registerDeck } from './review.js';
import { sayButton } from './sentences.js';

const STORE = 'si.heart.v1';
// From the top of the pyramid to its base.
const LEVELS = [['elan', 'Fulfilment', 'inspiré, épanoui, libre'], ['estime', 'Self-esteem', 'fier, gêné, déçu'], ['appartenance', 'Love, belonging', 'seul, touché, jaloux'], ['securite', 'Safety', 'inquiet, soulagé, à l’aise'], ['besoins', 'The body', 'crevé, patraque, grognon']];
let data = null;
let loading = null;
const json = (f) => fetch(f).then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json(); });
function load() {
  loading ||= Promise.all([json('heart.json'), json('terms.json'), json('roleplay.json')]).then(([d, t, r]) => { data = { ...d, packs: t.packs, scenes: r.scenes.filter((s) => s.group === 'The heart') }; return data; }).catch((e) => { loading = null; throw e; });
  return loading;
}
const isObj = (v) => v && typeof v === 'object';
const progress = () => { try { const p = JSON.parse(localStorage.getItem(STORE) || '{}'); return { best: isObj(p.best) ? p.best : {} }; } catch { return { best: {} }; } };
const save = (id, n) => { const p = progress(); p.best[id] = Math.max(Number(p.best[id]) || 0, n); try { localStorage.setItem(STORE, JSON.stringify(p)); } catch { /* private mode */ } };
const btn = (cls, t, fn) => h('button', { type: 'button', class: cls, onclick: fn }, t);
const stars = (n) => h('span', { class: 'gstars', role: 'img', 'aria-label': `${n} of 3 stars` }, [1, 2, 3].map((i) => h('span', { class: i <= n ? 'on' : '' }, '★')));
const starsOf = (good, n) => (good >= n ? 3 : good >= n * 0.75 ? 2 : good >= n * 0.5 ? 1 : 0);
const open = (sub, id) => document.dispatchEvent(new CustomEvent('dl:lesson', { detail: { sub, id } }));
const lessonLink = (x) => btn('link-btn', `Grammar: ${x.lesson} →`, () => open('grammar', x.unit));

export async function mountHeart(root, ctx) {
  const top = () => window.scrollTo({ top: 0 });
  const show = (...kids) => { root.replaceChildren(h('div', { class: 'vhead' }, ctx.header()), ...kids.flat().filter(Boolean)); };
  const setUrl = (id) => placeUrl(root, `?m=workshop&s=heart${id ? `&l=${id}` : ''}`);
  const back = () => btn('link-btn', '← The heart', () => { menu(); top(); });
  show(h('p', { class: 'note' }, 'Loading…'));
  try { await load(); } catch {
    show(h('p', {}, 'This page could not be loaded.'), h('div', { class: 'row' }, btn('primary', 'Try again', () => mountHeart(root, ctx))));
    return;
  }
  const tile = (icon, title, sub, id, fn) => {
    const b = btn('rpcard', null, () => { fn(); top(); });
    b.append(h('span', { class: 'rpicon', 'aria-hidden': 'true' }, icon), h('span', {}, h('strong', {}, title), h('span', { class: 'glv' }, sub)), id ? stars(progress().best[id] || 0) : '');
    return b;
  };

  let part = 0; // the tab of the start page
  function menu() {
    setUrl(null);
    const packs = data.packs.filter((p) => p.group === 'Love');
    const grid = (...x) => h('div', { class: 'rpgrid' }, ...x);
    const parts = [
      ['Feel', () => [h('p', { class: 'note' }, 'How do you feel? Tap a level to find the right word.'),
        h('div', { class: 'pyramid', role: 'group', 'aria-label': 'The pyramid of needs' }, LEVELS.map(([id, t, ex], i) => {
          const b = btn(`pyr p${i + 1}`, null, () => open('terms', id));
          b.append(h('strong', {}, t), h('span', { lang: 'fr' }, ex));
          return b;
        })),
        h('p', { class: 'note' }, 'After the needs described by Abraham Maslow. The order helps you remember: in life everything gets mixed up, and the pyramid itself was drawn by others.')]],
      ['Declare', () => [h('p', { class: 'note' }, 'Your finest lines in English, and what a French speaker would really say.'), grid(data.themes.map((t) => tile(t.icon, t.title, `${t.items.length} lines`, t.id, () => lines(t))))]],
      ['Letters', () => [h('p', { class: 'note' }, 'Love letters in French, which also talk about the Moon, bread or offside.'), grid(data.letters.map((a) => tile(a.icon, a.title, `${a.topic} · ${a.point}`, a.id, () => letter(a))))]],
      ['Words', () => [h('p', { class: 'note' }, 'From the first meeting to the break-up, with the slang of the apps.'), grid(packs.map((p) => tile(p.icon, p.title, `${p.terms.length} words · ${p.say.length} sentences`, null, () => open('terms', p.id))))]],
      ['Act', () => [h('p', { class: 'note' }, 'They speak, you answer. All the characters are adults.'), grid(data.scenes.map((s) => tile(s.icon, s.title, `Role-play · ${s.who}`, null, () => open('roleplay', s.id))))]],
    ];
    const body = h('div', { class: 'hpart' });
    const tabs = parts.map(([t, make], i) => btn('seg', t, () => { part = i; tabs.forEach((x, n) => x.setAttribute('aria-pressed', String(n === i))); body.replaceChildren(...make()); }));
    tabs[part].click();
    show(h('p', {}, 'We remember what touches us. Say what you feel, flirt, comfort a friend. And, while you’re at it, pick up a little grammar, science and history.'),
      h('div', { class: 'segs htabs', role: 'group', 'aria-label': 'The heart' }, tabs), body,
      h('p', { class: 'note acredits' }, 'Original texts and dialogues. The slang was checked in the dictionaries named in its theme. A language exercise, not advice about life.'));
  }

  // -------------------------------------------------------- the love lines
  function lines(t) {
    setUrl(t.id);
    const go = () => btn('primary big', 'Play →', () => { game(t); top(); });
    show(h('div', { class: 'gtop' }, back(), stars(progress().best[t.id] || 0)),
      h('div', { class: 'ttitle' }, h('h2', {}, `${t.icon} ${t.title}`), go()),
      h('p', {}, t.intro), h('p', { class: 'note' }, 'Some words change with the person: “rencontrée” to a woman, “tombée amoureuse” from a woman. Most sound the same.'),
      h('div', { class: 'tcards' }, t.items.map((x) => {
        const copy = navigator.clipboard ? btn('link-btn', 'Copy', async () => { try { await navigator.clipboard.writeText(x.fr); copy.textContent = 'Copied ♥\uFE0E'; } catch { copy.textContent = 'Not copied'; } }) : null;
        return h('article', { class: 'tcard' },
          h('p', { class: 'tfr' }, x.en), h('p', { class: 'ten', lang: 'fr' }, x.fr), h('div', { class: 'trow' }, sayButton(x.fr), copy),
          h('p', { class: 'hno', lang: 'fr' }, h('span', { 'aria-hidden': 'true' }, '✗ '), h('s', {}, x.trap)),
          h('p', { class: 'tnote' }, x.why), h('div', {}, lessonLink(x)));
      })),
      h('div', { class: 'row gmid' }, go()));
  }

  /** One question after the other, then the score. q: { ask, options, right, after } */
  function quiz(name, id, qs, again, extra = [], before = { good: 0, n: 0 }) {
    const box = h('section', { class: 'card quiz' });
    let i = 0;
    let good = 0;
    show(h('div', { class: 'gtop' }, btn('link-btn', '← Stop', () => { again.stop(); top(); }), h('strong', {}, name), h('span', {})), box);
    const step = () => {
      if (i >= qs.length) {
        good += before.good; // a letter: its gaps count too
        const all = qs.length + before.n;
        const n = starsOf(good, all);
        save(id, n);
        stepDone('say', 1);
        box.replaceWith(h('div', { class: 'card gresult' }, h('div', { class: 'gbig' }, stars(n)), h('p', { class: 'big-score' }, `${good} / ${all}`), h('p', {}, n === 3 ? 'Not one mistake!' : 'One more try?')), ...extra,
          h('div', { class: 'row gmid' }, btn('primary', 'Play again', () => { again.start(); top(); }), btn('ghost', 'The heart', () => { menu(); top(); })));
        top();
        return;
      }
      const q = qs[i];
      const after = h('div', { class: 'gafter', hidden: true, 'aria-live': 'polite' });
      const list = shuffle([...q.options]);
      const buttons = list.map((o) => {
        const b = btn('opt', o, () => {
          buttons.forEach((x, n) => { x.disabled = true; if (list[n] === q.right) x.classList.add('right'); });
          const ok = o === q.right;
          if (ok) good++; else { b.classList.add('wrong'); q.miss?.(); }
          after.replaceChildren(h('p', { class: ok ? 'good' : 'bad' }, ok ? 'Right!' : 'Not quite.'), ...q.after(), h('div', { class: 'row' }, btn('primary', i + 1 < qs.length ? 'Next →' : 'Finish', () => { i++; step(); })));
          after.hidden = false;
          after.querySelector('.primary').focus({ preventScroll: true });
          after.scrollIntoView({ block: 'nearest' });
        });
        b.lang = 'fr';
        return b;
      });
      box.replaceChildren(h('p', { class: 'note' }, `${i + 1} / ${qs.length}`), ...q.ask, h('div', { class: 'opts' }, buttons), after);
    };
    step();
  }
  function game(t) {
    const list = shuffle([...t.items]).slice(0, get('round'));
    quiz(`${t.icon} ${t.title}`, t.id, list.map((x) => ({
      ask: [h('p', { class: 'fq' }, 'What would a French speaker say?'), h('p', { class: 'qsentence' }, x.en)],
      // The right line, its word-for-word trap, and another line of the theme.
      options: [x.fr, x.trap, shuffle(t.items.filter((o) => o.fr !== x.fr))[0].fr],
      right: x.fr,
      miss: () => addReview('heart', x.fr),
      after: () => [h('p', { lang: 'fr' }, h('b', {}, x.fr), ' ', sayButton(x.fr)), h('p', { class: 'note' }, x.why), lessonLink(x)],
    })), { start: () => game(t), stop: () => lines(t) });
  }

  // ----------------------------------------------------------- the letters
  function letter(a) {
    setUrl(a.id);
    let good = 0;
    let done = 0;
    const gaps = [];
    const card = h('article', { class: 'card letter' });
    const ask = h('div', { class: 'lask', 'aria-live': 'polite' });
    const whole = (p) => p.fr.map((x) => (Array.isArray(x) ? x[0] : x)).join('');
    for (const p of a.text) {
      card.append(h('p', { class: 'ltext', lang: 'fr' }, p.fr.map((x) => {
        if (!Array.isArray(x)) return x;
        const el = h('span', { class: 'lgap' }, '\u00a0…\u00a0');
        gaps.push({ el, words: x });
        return el;
      })), h('details', { class: 'treal' }, h('summary', {}, 'In English'), h('p', { class: 'tfr' }, p.en)));
    }
    const fill = () => {
      gaps.forEach((g, i) => g.el.classList.toggle('now', i === done));
      if (done >= gaps.length) { finished(); return; }
      const g = gaps[done];
      if (done) g.el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      const words = shuffle([...g.words]);
      ask.replaceChildren(h('p', { class: 'fq' }, `Gap ${done + 1} of ${gaps.length}: choose the right words.`), h('div', { class: 'gbank', lang: 'fr' }, words.map((w) => btn('gtile', w, () => {
        const ok = w === g.words[0];
        if (ok) good++;
        g.el.textContent = g.words[0];
        g.el.classList.add(ok ? 'right' : 'wrong');
        if (!ok) g.el.title = `You chose: ${w}`;
        done++;
        fill();
      }))));
    };
    const finished = () => {
      ask.parentElement.classList.remove('ldock'); // the letter can be read in peace
      ask.replaceChildren(h('p', {}, h('b', {}, `${good} / ${gaps.length}`), good === gaps.length ? ' · Perfect grammar.' : ' · In red: the words to look at again.'),
        ...a.text.map((p, i) => h('div', { class: 'trow' }, h('span', { class: 'note' }, a.text.length > 1 ? `Paragraph ${i + 1}` : 'The letter'), (() => { const b = h('button', { type: 'button', class: 'say', 'aria-label': `Listen to paragraph ${i + 1}` }, 'listen'); b.addEventListener('click', () => ctx.speak(whole(p), undefined, b)); return b; })())),
        h('div', { class: 'row' }, btn('primary', 'Did you understand? →', () => { questions(); top(); }), lessonLink(a)));
    };
    const questions = () => quiz(`${a.icon} ${a.title}`, a.id, a.ask.map((q) => ({ ask: [h('p', { class: 'qsentence', lang: 'fr' }, q.q)], options: q.a, right: q.a[0], after: () => [] })), { start: () => letter(a), stop: () => letter(a) },
      [h('div', { class: 'card' }, h('p', {}, h('b', {}, 'While you were at it, you learnt')), h('p', {}, a.learnt), h('p', {}, `And in grammar: ${a.point}. `, lessonLink(a)))], { good, n: gaps.length });
    show(h('div', { class: 'gtop' }, back(), stars(progress().best[a.id] || 0)),
      h('h2', {}, `${a.icon} ${a.title}`),
      h('p', { class: 'note' }, `${a.topic} · ${a.point}`),
      card, h('div', { class: 'card ldock' }, ask),
      h('details', { class: 'treal' }, h('summary', {}, 'Useful words'), h('ul', {}, a.words.map(([fr, en]) => h('li', {}, h('b', { lang: 'fr' }, fr), `: ${en}`)))));
    fill();
  }

  const want = new URLSearchParams(location.search).get('l');
  const t = data.themes.find((x) => x.id === want);
  const a = data.letters.find((x) => x.id === want);
  if (t) lines(t); else if (a) letter(a); else menu();
}

registerDeck({
  id: 'heart',
  title: 'The heart',
  load: async () => { const d = await load(); return new Map(d.themes.flatMap((t) => t.items.map((x) => [x.fr, x]))); },
  flash: (x) => ({
    front: [h('p', { class: 'fq' }, '♥\uFE0E How do you say it?'), h('p', { class: 'qsentence' }, x.en)],
    back: [h('p', { class: 'fa', lang: 'fr' }, h('b', {}, x.fr), ' ', sayButton(x.fr)), h('p', { class: 'note' }, x.why)],
  }),
});
