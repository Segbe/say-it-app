// A word bank page with two sections, shared by Expressions, Phrasal verbs
// and Faux amis:
//  • Apprendre: themes (sticky chips), a search box, one folded card per item
//    (one open at a time, ← → inside the card, media loaded ahead while you
//    scroll), "Je la connais" and "+ À réviser".
//  • S'entraîner: short quizzes on one theme or all; missed answers
//    go to the reviews (review.js).
// Each bank gives its own content through a config object (see idioms.js).
import { get } from './settings.js';
import { h, live } from './dom.js';
import { watchCards } from './prefetch.js';
import { fold } from './lexicon.js';
import { addReview, registerDeck, reviewToggle } from './review.js';

export const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
export const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
export { fold } from './lexicon.js';
export const wikiUrl = (host, title) => `https://${host}/wiki/${encodeURIComponent(title.replace(/ /g, '_'))}`;

/** A regular expression from the bank's "match" sources (any of them). */
export const matcher = (sources) => new RegExp(`(?<![\\p{L}])((?:${sources.join(')|(?:')}))(?![\\p{L}])`, 'iu');

/** Whole words only: \\b doesn't know accented letters. */
export const wordRe = (forms) => new RegExp(`(?<![\\p{L}])(${forms.map(esc).join('|')})(?![\\p{L}])`, 'iu');

/** Text with the parts matched by re in bold. */
export function marked(text, re) {
  return text.split(re).map((part, i) => (i % 2 ? h('b', {}, part) : part)).filter((p) => p !== undefined);
}

/** The sentence with one word or group hidden. */
export function blanked(sentence, re) {
  const m = sentence.match(re);
  if (!m) return [sentence];
  return [sentence.slice(0, m.index), h('span', { class: 'blank', 'aria-label': 'missing word' }, '_____'), sentence.slice(m.index + m[0].length)];
}

/**
 * cfg: {
 *   id, url, list ('idioms' | 'items'), store, title, intro(data, known),
 *   word: { one, many, known, knownMany }, accent (CSS class),
 *   summary(it) → [english, french], body(it, ctx) → nodes,
 *   media(it) → { forms, opts, tv } | null, links(it, ctx) → nodes,
 *   search(it) → strings, modes: { key: { title, desc, prompt(it, ctx), right(it), field(x), lang } },
 *   feedback(it, ctx) → nodes, flash(it, ctx) → { front, back }
 * }
 */
export function createBank(cfg) {
  let data = null;
  let byId = null;
  let ctx = null;
  let root = null;
  let loading = null;
  const state = { view: 'learn', theme: null, practiceTheme: '', run: null, query: '' };
  let stopWatch = () => {};
  const W = cfg.word;

  // ---------------------------------------------------------- data
  function fetchData() {
    loading ??= fetch(cfg.url).then((r) => {
      if (!r.ok) throw new Error(String(r.status));
      return r.json();
    }).then((d) => {
      data = d;
      data.list = d[cfg.list];
      byId = new Map(data.list.map((it) => [it.id, it]));
      state.theme ??= data.themes[0].id;
      return byId;
    }).catch((e) => { loading = null; throw e; });
    return loading;
  }
  registerDeck({ id: cfg.id, title: cfg.title, load: fetchData, flash: (it, c) => cfg.flash(it, c) });

  // ------------------------------------------------------ progress
  const loadProgress = () => { try { return JSON.parse(localStorage.getItem(cfg.store) || '{}') || {}; } catch { return {}; } };
  const saveProgress = (p) => { try { localStorage.setItem(cfg.store, JSON.stringify(p)); } catch { /* private mode */ } };
  function setKnown(id, ok) {
    const p = loadProgress();
    p.known ??= {};
    if (ok) p.known[id] = 1; else delete p.known[id];
    saveProgress(p);
  }
  const isKnown = (id) => loadProgress().known?.[id] === 1;
  const knownCount = () => Object.keys(loadProgress().known || {}).filter((id) => byId?.has(id)).length;

  // -------------------------------------------------------- views
  function tabs() {
    const mk = (view, label) => {
      const b = h('button', { type: 'button', class: 'seg', 'aria-pressed': String(state.view === view) }, label);
      b.addEventListener('click', () => { state.view = view; state.run = null; render(); });
      return b;
    };
    return h('div', { class: 'segs', role: 'group', 'aria-label': 'Section' }, mk('learn', 'Learn'), mk('practice', 'Practise'));
  }

  function themeChips(current, onPick, withAll = false, withAllLabel = '') {
    const chips = data.themes.map((t, i) => {
      const b = h('button', { type: 'button', class: 'gchip', 'aria-pressed': String(current === t.id) },
        h('span', { class: 'gnum' }, String(i + 1)), t.title);
      b.addEventListener('click', () => onPick(t.id));
      return b;
    });
    if (withAll) {
      const all = h('button', { type: 'button', class: 'gchip', 'aria-pressed': String(current === '') }, withAllLabel || `All ${W.many}`);
      all.addEventListener('click', () => onPick(''));
      chips.unshift(all);
    }
    return h('div', { class: 'gchips' }, chips);
  }

  function itemCard(it) {
    const known = isKnown(it.id);
    const knownLabel = (k) => (k ? '✓ I know it' : 'I know it');
    const knowBtn = h('button', { type: 'button', class: 'ghost small', 'aria-pressed': String(known) }, knownLabel(known));
    const badge = h('span', { class: 'ok-badge', title: W.known, hidden: !known }, ' ✓');
    knowBtn.addEventListener('click', () => {
      const now = !isKnown(it.id);
      setKnown(it.id, now);
      knowBtn.setAttribute('aria-pressed', String(now));
      knowBtn.textContent = knownLabel(now);
      badge.hidden = !now;
    });

    const media = cfg.media?.(it) || null;
    const body = h('div', { class: 'vbody ibody' }, cfg.body(it, ctx));
    const links = cfg.links(it, ctx);
    const tail = h('div', { class: 'itail' },
      
      h('p', { class: 'row ilinks' }, links.map((l, i) => [i ? ' · ' : '', l])),
      h('div', { class: 'row' }, knowBtn, reviewToggle(cfg.id, it.id)));
    body.append(tail);
    const nav = h('div', { class: 'cardnav' });
    body.append(nav);
    const [fr, en] = cfg.summary(it);
    const card = h('details', { class: 'vcard icard', id: `${cfg.id}-${it.id}`, name: cfg.id },
      h('summary', {}, h('span', { class: 'ien', lang: 'fr' }, fr), h('span', { class: 'vfr' }, en, badge)),
      body);
    let loaded = false;
    card.addEventListener('toggle', () => {
      if (!card.open) return;
      requestAnimationFrame(() => { if (card.getBoundingClientRect().top < 0) card.scrollIntoView({ block: 'start' }); });
      if (!loaded && media) {
        loaded = true;
        if (media.forms) body.insertBefore(ctx.humanSentences(media.forms, media.opts), tail);
        if (media.tv) body.insertBefore(ctx.tvBlock(media.tv), tail);
      }
    });
    if (media) {
      card.prefetch = () => Promise.all([
        media.forms ? ctx.loadSentences(media.forms, media.opts) : null,
        media.tv ? ctx.prefetchTv(media.tv) : null,
        // The example sentence's recording, so "Listen" answers at once.
        it.ex?.fr ? ctx.findRecording?.(it.ex.fr) : null,
        cfg.listenWord ? ctx.prefetchWord?.(cfg.listenWord(it)) : null]);
    }
    card.nav = nav;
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
      card.nav.replaceChildren(
        prev ? btn(prev, `← ${prev.querySelector('.ien').textContent}`) : h('span'),
        next ? btn(next, `${next.querySelector('.ien').textContent} →`) : after?.() || h('span'));
    });
  }

  const scrollTop = () => root.scrollIntoView({ behavior: 'smooth', block: 'start' });

  function learnView() {
    const t = data.themes.find((x) => x.id === state.theme) || data.themes[0];
    const n = data.themes.indexOf(t);
    const known = loadProgress().known || {};
    const done = t.ids.filter((id) => known[id]).length;
    const list = h('div', { class: 'vlist' });
    const count = h('p', { class: 'found', 'aria-live': 'polite' });
    const head = h('section', { class: 'ghead card' },
      h('p', { class: 'gkicker' }, `Theme ${n + 1} of ${data.themes.length} · ${t.ids.length} ${W.many}${done ? ` · ${done} ${done > 1 ? W.knownMany : W.known}` : ''}`),
      h('h2', {}, t.title),
      h('p', {}, t.desc));
    const go = (k) => { state.theme = data.themes[k].id; render(); scrollTop(); };
    const gnav = h('div', { class: 'row gnav' },
      n > 0 ? h('button', { type: 'button', class: 'ghost', onclick: () => go(n - 1) }, '← Previous theme') : null,
      n < data.themes.length - 1 ? h('button', { type: 'button', class: 'ghost', onclick: () => go(n + 1) }, 'Next theme →') : null);
    const nextTheme = () => (n < data.themes.length - 1
      ? h('button', { type: 'button', class: 'ghost small', onclick: () => go(n + 1) }, `Next theme: ${data.themes[n + 1].title} →`)
      : null);

    const fill = () => {
      const q = fold(state.query.trim());
      const items = q ? data.list.filter((it) => cfg.search(it).some((s) => fold(s).includes(q))) : t.ids.map((id) => byId.get(id));
      const cards = items.map(itemCard);
      list.replaceChildren(...cards);
      linkCards(cards, q ? null : nextTheme);
      head.hidden = gnav.hidden = Boolean(q);
      count.textContent = q ? (items.length ? `${items.length} ${items.length > 1 ? W.many : W.one}` : 'Nothing found.') : '';
      stopWatch();
      stopWatch = () => {};
      requestAnimationFrame(() => { if (cards[0]?.isConnected) { stopWatch(); stopWatch = watchCards(cards); } });
      if (cards.length === 1 && q) cards[0].open = true;
    };
    const input = h('input', { type: 'search', placeholder: cfg.placeholder, 'aria-label': cfg.placeholder, value: state.query, enterkeyhint: 'search', autocomplete: 'off', spellcheck: 'false' });
    let timer;
    input.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(() => { state.query = input.value; fill(); }, 150); });
    fill();
    return [
      h('div', { class: 'finder' }, input),
      h('div', { class: 'stickybar' }, themeChips(t.id, (id) => { state.theme = id; state.query = ''; render(); })),
      count, head, list, gnav,
    ];
  }

  // ------------------------------------------------------- practice
  const pool = () => (state.practiceTheme ? data.themes.find((t) => t.id === state.practiceTheme).ids.map((id) => byId.get(id)) : data.list);

  /** Three wrong answers different from the right one (same theme first). */
  function distractors(it, field, right) {
    const same = shuffle(data.list.filter((x) => x.theme === it.theme && x.id !== it.id));
    const others = shuffle(data.list.filter((x) => x.theme !== it.theme));
    const out = [];
    for (const x of [...same, ...others]) {
      const v = field(x, it);
      if (v && v.toLowerCase() !== right.toLowerCase() && !out.some((o) => o.toLowerCase() === v.toLowerCase())) out.push(v);
      if (out.length === 3) break;
    }
    return out;
  }

  function makeQuestion(mode, it) {
    const m = cfg.modes[mode];
    const right = m.right(it);
    const wrong = m.options ? m.options(it, data.list) : distractors(it, m.field, right);
    return { it, right, options: shuffle([right, ...wrong]) };
  }

  function startRun(mode, items) {
    const usable = items.filter((it) => !cfg.modes[mode].usable || cfg.modes[mode].usable(it));
    state.run = { mode, items: usable.map((it) => makeQuestion(mode, it)), i: 0, score: 0, done: 0, wrong: [], answered: false };
    render();
  }

  function practiceSetup() {
    const items = pool();
    return [
      h('p', { class: 'note' }, 'Pick a theme (or all of them), then an exercise of ', live(() => String(get('round'))), ' questions. Your mistakes go to your reviews.'),
      h('div', { class: 'stickybar' }, themeChips(state.practiceTheme, (id) => { state.practiceTheme = id; render(); }, true, 'All themes')),
      h('div', { class: 'choices' }, Object.entries(cfg.modes).map(([mode, m]) => {
        const b = h('button', { type: 'button', class: 'choice' }, h('strong', {}, m.title), h('span', {}, m.desc));
        b.addEventListener('click', () => {
          const ok = items.filter((it) => !m.usable || m.usable(it));
          startRun(mode, shuffle([...ok]).slice(0, get('round')));
        });
        return b;
      })),
    ];
  }

  function progressBar(run) {
    const pct = Math.round((run.done / run.items.length) * 100);
    return h('div', { class: 'pbar', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': String(run.items.length), 'aria-valuenow': String(run.done) },
      h('span', { class: 'pfill', 'data-pct': String(pct) }),
      h('span', { class: 'plabel' }, `${run.done} / ${run.items.length} · ${run.score} right`));
  }

  function question(run) {
    const q = run.items[run.i];
    const it = q.it;
    const m = cfg.modes[run.mode];
    const out = h('div', { class: 'feedback', 'aria-live': 'polite' });
    const buttons = q.options.map((opt) => {
      const b = h('button', { type: 'button', class: 'opt', lang: m.lang || 'fr' }, opt);
      b.addEventListener('click', () => {
        if (run.answered) return;
        run.answered = true;
        const ok = opt === q.right;
        run.done++;
        if (ok) { run.score++; setKnown(it.id, true); } else { run.wrong.push(it); addReview(cfg.id, it.id); }
        for (const x of buttons) {
          x.disabled = true;
          if (x.textContent === q.right) x.classList.add('right');
          else if (x === b) x.classList.add('wrong');
        }
        out.replaceChildren(
          h('p', { class: ok ? 'good' : 'bad' }, ok ? 'Well done!' : 'Not quite. This card goes to your reviews.'),
          ...[cfg.feedback(it, ctx)].flat(Infinity).filter(Boolean),
          nextButton(run));
        const bar = root.querySelector('.pbar');
        if (bar) bar.replaceWith(progressBar(run));
        paintBars();
      });
      return b;
    });
    return h('section', { class: 'quiz card' }, m.prompt(it, ctx), h('div', { class: `opts${m.two ? ' two' : ''}` }, buttons), out);
  }

  function nextButton(run) {
    const last = run.i >= run.items.length - 1;
    const b = h('button', { type: 'button', class: 'primary' }, last ? 'See your score' : 'Next →');
    b.addEventListener('click', () => { run.i++; run.answered = false; render(); root.querySelector('.opt')?.focus(); });
    return b;
  }

  function paintBars() {
    for (const f of root.querySelectorAll('.pfill')) f.style.width = `${f.dataset.pct}%`;
  }

  function results(run) {
    const again = h('button', { type: 'button', class: 'primary' }, 'Try again');
    again.addEventListener('click', () => startRun(run.mode, shuffle(run.items.map((q) => q.it))));
    const retry = run.wrong.length ? h('button', { type: 'button', class: 'ghost' }, `Redo my ${run.wrong.length} mistake${run.wrong.length > 1 ? 's' : ''}`) : null;
    retry?.addEventListener('click', () => startRun(run.mode, shuffle([...run.wrong])));
    const back = h('button', { type: 'button', class: 'ghost' }, 'Choose another exercise');
    back.addEventListener('click', () => { state.run = null; render(); });
    const pct = Math.round((run.score / run.items.length) * 100);
    return h('section', { class: 'card result' },
      h('p', { class: 'big-score' }, `${run.score} / ${run.items.length}`),
      h('p', {}, pct === 100 ? 'Perfect!' : pct >= 70 ? 'Very good, keep going!' : 'Keep going: read the theme again in the “Learn” tab.'),
      run.wrong.length ? h('p', { class: 'note' }, 'To review: ', run.wrong.map((it, i) => [i ? ', ' : '', h('strong', { lang: 'fr' }, cfg.summary(it)[0])])) : null,
      h('div', { class: 'row' }, again, retry, back));
  }

  function practiceView() {
    const run = state.run;
    if (!run) return practiceSetup();
    if (run.i >= run.items.length) return [results(run)];
    return [
      progressBar(run),
      question(run),
      h('div', { class: 'row' }, h('button', { type: 'button', class: 'link-btn', onclick: () => { state.run = null; render(); } }, '← Stop the exercise')),
    ];
  }

  function render() {
    if (!root) return;
    const intro = h('div', { class: `vhead ${cfg.accent || ''}` },
      ctx?.header ? ctx.header() : h('h1', { class: 'vtitle' }, cfg.title),
      h('p', { class: 'note' }, cfg.intro(data, knownCount())),
      tabs());
    if (state.view !== 'learn') { stopWatch(); stopWatch = () => {}; }
    root.replaceChildren(intro, ...(state.view === 'learn' ? learnView() : practiceView()));
    paintBars();
  }

  return {
    id: cfg.id,
    count: () => data?.list.length ?? null,
    load: fetchData,
    async mount(el, context) {
      root = el;
      ctx = context;
      if (!data) {
        root.replaceChildren(h('div', { class: 'skel big' }), h('div', { class: 'skel' }));
        try { await fetchData(); } catch {
          root.replaceChildren(h('p', { class: 'msg' }, 'The data could not be loaded. Check your connection.'));
          return;
        }
      }
      if (root !== el) return;
      render();
    },
    unmount() { stopWatch(); stopWatch = () => {}; root = null; },
  };
}
