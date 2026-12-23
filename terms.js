// Atelier · Mots de la vie: vocabulary packs for real situations (health, pay,
// money) with ready-made sentences, a game per pack, and the role-plays that
// use the words. Words that differ are marked UK or Australia.
import { get } from './settings.js';
import { h, stepDone, placeUrl } from './dom.js';
import { shuffle, fold } from './bank.js';
import { addReview, registerDeck } from './review.js';
import { sayButton } from './sentences.js';

const STORE = 'si.terms.v1';
const WHERE = { CA: 'Québec', BE: 'Belgium', CH: 'Switzerland' };
let data = null;
let loading = null;
const json = (f) => fetch(f).then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json(); });
function load() {
  loading ||= Promise.all([json('terms.json'), json('roleplay.json')]).then(([d, r]) => { data = { ...d, scenes: r.scenes }; return data; }).catch((e) => { loading = null; throw e; });
  return loading;
}
const isObj = (v) => v && typeof v === 'object';
const progress = () => { try { const p = JSON.parse(localStorage.getItem(STORE) || '{}'); return { best: isObj(p.best) ? p.best : {} }; } catch { return { best: {} }; } };
const save = (p) => { try { localStorage.setItem(STORE, JSON.stringify(p)); } catch { /* private mode */ } };
const btn = (cls, t, fn) => h('button', { type: 'button', class: cls, onclick: fn }, t);
const stars = (n) => h('span', { class: 'gstars', role: 'img', 'aria-label': `${n} of 3 stars` }, [1, 2, 3].map((i) => h('span', { class: i <= n ? 'on' : '' }, '★')));
const flag = (t) => (t.c ? h('span', { class: `tflag ${t.c}` }, WHERE[t.c]) : null);
/** The example, with the words it illustrates in bold (or hidden). */
const parts = (t, fn) => { let rest = t.ex; const out = []; for (const k of t.key) { const i = rest.indexOf(k); out.push(rest.slice(0, i), fn(k)); rest = rest.slice(i + k.length); } return [...out, rest]; };
const bold = (t) => parts(t, (k) => h('b', {}, k));
const blank = (t) => parts(t, () => h('span', { class: 'tgap' }, '____'));
/** The words offered for a gap: the form used there, when it's one block. */
const form = (t) => t.key.join(' … ');

export async function mountTerms(root, ctx) {
  const top = () => window.scrollTo({ top: 0 });
  const show = (...kids) => root.replaceChildren(h('div', { class: 'vhead' }, ctx.header()), ...kids.flat().filter(Boolean));
  const setUrl = (id) => placeUrl(root, `?m=workshop&s=terms${id ? `&l=${id}` : ''}`);
  const open = (s, id) => document.dispatchEvent(new CustomEvent('dl:lesson', { detail: { sub: s, id } }));
  show(h('p', { class: 'note' }, 'Loading…'));
  try { await load(); } catch {
    show(h('p', {}, 'The words could not be loaded.'), h('div', { class: 'row' }, btn('primary', 'Try again', () => mountTerms(root, ctx))));
    return;
  }
  const words = (p) => p.terms;
  const packs = () => data.packs.filter((p) => words(p).length >= 6);

  const card = (t) => h('article', { class: 'tcard' },
    h('p', { class: 'ten', lang: 'fr' }, t.fr, ' ', flag(t)), h('p', { class: 'tfr' }, t.en),
    h('div', { class: 'trow' }, sayButton(t.fr)),
    h('p', { class: 'tex', lang: 'fr' }, bold(t)), h('div', { class: 'trow' }, sayButton(t.ex)),
    t.note ? h('p', { class: 'tnote' }, t.note) : null);

  function menu() {
    setUrl(null);
    const best = progress().best;
    const list = h('div', { class: 'tlist' });
    const groups = () => [...new Set(packs().map((p) => p.group))].flatMap((g) => [h('h3', {}, g), h('div', { class: 'rpgrid' }, packs().filter((p) => p.group === g).map((p) => {
      const b = btn('rpcard', null, () => { pack(p); top(); });
      b.append(h('span', { class: 'rpicon', 'aria-hidden': 'true' }, p.icon), h('span', {}, h('strong', {}, p.title), h('span', { class: 'glv' }, `${words(p).length} words · ${p.say.length} sentences`)), stars(best[p.id] || 0));
      return b;
    }))]);
    const search = h('input', { type: 'search', class: 'gsearch', placeholder: 'A word, in French or in English…', 'aria-label': 'Search a word', autocomplete: 'off' });
    search.addEventListener('input', () => {
      const q = fold(search.value.trim());
      if (q.length < 2) { list.replaceChildren(...groups()); return; }
      const hits = packs().flatMap((p) => words(p).filter((t) => fold(`${t.fr} ${t.en}`).includes(q))).slice(0, 20);
      const said = packs().flatMap((p) => p.say.filter((x) => fold(`${x.fr} ${x.en}`).includes(q))).slice(0, 10);
      list.replaceChildren(...(hits.length + said.length ? [h('div', { class: 'tcards' }, hits.map(card)), said.length ? sentences(said) : ''] : [h('p', { class: 'note' }, 'Nothing here. The dictionary probably knows this word.')]));
    });
    list.append(...groups());
    show(h('p', {}, 'The words and sentences you really need: at the doctor’s, at work, at the bank. Learn them, play, then act out the scene.'),
      search, list,
      h('p', { class: 'note acredits' }, `${data.count} words and ${data.say} sentences, written for learning. The themes for daily life follow the French public services’ own pages, linked in each one. For your rights and your health, always read the official page.`));
  }

  const sentences = (list) => h('div', { class: 'tsay' }, list.map((x) => h('div', {}, h('p', { class: 'ten', lang: 'fr' }, x.fr), h('p', { class: 'tfr' }, x.en), h('div', { class: 'trow' }, sayButton(x.fr)))));

  function pack(p) {
    setUrl(p.id);
    const list = words(p);
    const scenes = data.scenes.filter((s) => s.pack === p.id);
    const go = () => btn('primary big', 'Play →', () => { game(p); top(); });
    show(h('div', { class: 'gtop' }, ['Feelings', 'Love'].includes(p.group) ? btn('link-btn', '← The heart', () => open('heart', '')) : btn('link-btn', '← All themes', () => { menu(); top(); }), stars(progress().best[p.id] || 0)),
      h('div', { class: 'ttitle' }, h('h2', {}, `${p.icon} ${p.title}`), go()),
      p.src ? h('p', { class: 'note tsrc' }, 'Official page: ', h('a', { href: p.src.url, rel: 'noopener noreferrer' }, p.src.name)) : null,
      h('h3', {}, 'Real-life sentences'), sentences(p.say),
      h('h3', {}, `Words (${list.length})`), h('div', { class: 'tcards' }, list.map(card)),
      scenes.length ? [h('h3', {}, 'Your turn: play the scene'), h('div', { class: 'rpgrid' }, scenes.map((s) => {
        const b = btn('rpcard', null, () => open('roleplay', s.id));
        b.append(h('span', { class: 'rpicon', 'aria-hidden': 'true' }, s.icon), h('span', {}, h('strong', {}, s.title), h('span', { class: 'glv' }, 'Role-play')));
        return b;
      }))] : null,
      h('div', { class: 'row gmid' }, go()),
      p.refs ? h('p', { class: 'note acredits' }, 'Checked in: ', p.refs.flatMap((x, i) => [i ? ', ' : null, h('a', { href: x.u, rel: 'noopener noreferrer' }, x.t)]).filter(Boolean), '. Our texts and examples are original.') : null);
  }

  // -------------------------------------------------------------- the game
  function game(p) {
    const list = words(p);
    // One short sentence at a time: long ones make a tedious puzzle.
    const short = shuffle(p.say.filter((x) => x.fr.split(' ').length <= 9 && !/[.?!] /.test(x.fr))).slice(0, get('round') < 10 ? 1 : 3);
    const terms = shuffle([...list]).slice(0, get('round') - short.length);
    const kinds = shuffle(terms.map((t, i) => ['gap', 'ear', 'en', 'gap'][i % 4]));
    const qs = shuffle([...terms.map((t, i) => ({ t, k: kinds[i] })), ...short.map((x) => ({ x, k: 'order' }))]);
    const box = h('section', { class: 'card quiz' });
    let i = 0;
    let good = 0;
    show(h('div', { class: 'gtop' }, btn('link-btn', '← Stop', () => { pack(p); top(); }), h('strong', {}, `${p.icon} ${p.title}`), h('span', {})), box);

    const others = (t, get1) => {
      const seen = new Set([get1(t).toLowerCase()]);
      const same = shuffle(list.filter((o) => o !== t && o.en !== t.en));
      return same.filter((o) => { const v = get1(o).toLowerCase(); if (seen.has(v)) return false; seen.add(v); return true; }).slice(0, 3);
    };
    const step = () => {
      if (i >= qs.length) { finish(); return; }
      const q = qs[i];
      const after = h('div', { class: 'gafter', hidden: true, 'aria-live': 'polite' });
      const count = h('p', { class: 'note' }, `${i + 1} / ${qs.length}`);
      const end = (ok, ...more) => {
        if (ok) good++; else if (q.t) addReview('terms', `${p.id}.${q.t.id}`);
        after.replaceChildren(...[h('p', { class: ok ? 'good' : 'bad' }, ok ? 'Right!' : 'Not quite.'), ...more.filter(Boolean),
          h('div', { class: 'row' }, btn('primary', i + 1 < qs.length ? 'Next →' : 'Finish', () => { i++; step(); }))]);
        after.hidden = false;
        after.querySelector('.primary').focus({ preventScroll: true });
        after.scrollIntoView({ block: 'nearest' });
      };
      if (q.k === 'order') { box.replaceChildren(count, ...order(q.x, end), after); return; }
      const { t, k } = q;
      const label = k === 'ear' ? (o) => o.en : k === 'gap' ? form : (o) => o.fr;
      const options = shuffle([t, ...others(t, label)]);
      const buttons = options.map((o) => {
        const b = btn('opt', label(o), () => {
          buttons.forEach((x, n) => { x.disabled = true; if (options[n] === t) x.classList.add('right'); });
          if (o !== t) b.classList.add('wrong');
          end(o === t, h('p', { lang: 'fr' }, h('b', {}, t.fr), ' ', flag(t)), h('p', {}, t.en), h('p', { lang: 'fr' }, bold(t), ' ', sayButton(t.ex)), t.note ? h('p', { class: 'note' }, t.note) : null);
        });
        if (k !== 'ear') b.lang = 'fr';
        return b;
      });
      const play = k === 'ear' ? h('button', { type: 'button', class: 'form-btn big-play' }, h('span', { class: 'mini-ic', 'aria-hidden': 'true' }), 'Listen') : null;
      play?.addEventListener('click', () => (/\s/.test(t.fr) ? ctx.speak(t.fr, t.c === 'CA' ? 'fr-CA' : undefined, play) : ctx.playWord(t.fr, play)));
      box.replaceChildren(...[count,
        h('p', { class: 'fq' }, { gap: 'Complete the sentence.', ear: 'Listen. What does it mean?', en: 'How do you say it?' }[k]),
        k === 'gap' ? h('div', {}, h('p', { class: 'qsentence', lang: 'fr' }, blank(t)), h('p', { class: 'note' }, t.en, ' ', flag(t))) : k === 'en' ? h('p', { class: 'qsentence' }, t.en, ' ', flag(t)) : h('div', { class: 'row' }, play),
        h('div', { class: 'opts' }, buttons), after].filter(Boolean));
      if (play && get('autoplay')) setTimeout(() => { if (play.isConnected) play.click(); }, 150);
    };

    // A real-life sentence to rebuild from its words.
    const order = (x, end) => {
      const all = x.fr.replace(/[.?!]$/, '').split(' ');
      const line = h('div', { class: 'gline', lang: 'fr', 'aria-label': 'Your sentence' });
      const bank = h('div', { class: 'gbank', lang: 'fr' });
      const placed = [];
      const check = btn('primary', 'Check', () => {
        for (const w of tiles) w.b.disabled = true;
        check.hidden = true;
        const ok = placed.map((w) => w.w).join(' ') === all.join(' ');
        line.classList.add(ok ? 'right' : 'wrong');
        end(ok, h('p', { lang: 'fr' }, h('b', {}, x.fr), ' ', sayButton(x.fr)));
      });
      const paint = () => { line.replaceChildren(...placed.map((w) => w.b)); bank.replaceChildren(...tiles.filter((w) => !placed.includes(w)).map((w) => w.b)); check.disabled = placed.length !== tiles.length; };
      const tiles = shuffle(all.map((w) => ({ w })));
      for (const w of tiles) w.b = btn('gtile', w.w, () => { const at = placed.indexOf(w); if (at >= 0) placed.splice(at, 1); else placed.push(w); paint(); });
      paint();
      return [h('p', { class: 'fq' }, 'Say it in French: tap the words in order.'), h('p', { class: 'qsentence' }, x.en), line, bank, h('div', { class: 'row' }, check)];
    };

    const finish = () => {
      const n = good >= qs.length ? 3 : good >= qs.length * 0.75 ? 2 : good >= qs.length * 0.5 ? 1 : 0;
      const pr = progress();
      pr.best[p.id] = Math.max(pr.best[p.id] || 0, n);
      save(pr);
      stepDone('say', 1);
      const scene = data.scenes.find((s) => s.pack === p.id);
      box.replaceWith(h('div', { class: 'card gresult' }, h('div', { class: 'gbig' }, stars(n)), h('p', { class: 'big-score' }, `${good} / ${qs.length}`), h('p', {}, n === 3 ? 'Not one mistake!' : 'The words you missed are waiting in your reviews.')),
        h('div', { class: 'row gmid' }, scene ? btn('primary', `${scene.icon} Play the scene →`, () => open('roleplay', scene.id)) : null, btn(scene ? 'ghost' : 'primary', 'Play again', () => { game(p); top(); }), btn('ghost', 'All themes', () => { menu(); top(); })));
      top();
    };
    step();
  }

  const want = data.packs.find((p) => p.id === new URLSearchParams(location.search).get('l'));
  if (want) pack(want); else menu();
}

registerDeck({
  id: 'terms',
  title: 'Words for real life',
  load: async () => { const d = await load(); return new Map(d.packs.flatMap((p) => p.terms.map((t) => [`${p.id}.${t.id}`, { p, t }]))); },
  flash: ({ p, t }) => ({
    front: [h('p', { class: 'fq' }, `${p.icon} How do you say it?`), h('p', { class: 'qsentence' }, t.en, ' ', flag(t))],
    back: [h('p', { class: 'fa', lang: 'fr' }, h('b', {}, t.fr), ' ', sayButton(t.fr)), h('p', { lang: 'fr' }, bold(t), ' ', sayButton(t.ex)), t.note ? h('p', { class: 'note' }, t.note) : null].filter(Boolean),
  }),
});
