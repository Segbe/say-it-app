// Atelier · Les sons: 20 sounds French speakers find hard, one short lesson
// each: see it (drawing), hear it, tell it apart, say it. The first page is
// the learner's own sound map, filled by the lessons and by every "Say it".
import { get } from './settings.js';
import { h, stepDone, placeUrl, WHOLE } from './dom.js';
import { shuffle } from './bank.js';
import { addReview, registerDeck } from './review.js';
import { sayButton } from './sentences.js';
import { withSayIt, canRecognise } from './sayit.js';
import { draw } from './sounddraw.js';
import { loadSounds, loadMap, observe, setStars, level, weakest } from './soundmap.js';

const STATES = { new: 'to discover', weak: 'needs work', mid: 'getting there', good: 'solid' };
const stars = (n) => h('span', { class: 'gstars', role: 'img', 'aria-label': `${n} of 3 stars` }, [1, 2, 3].map((i) => h('span', { class: i <= n ? 'on' : '' }, '★')));
const btn = (cls, t, fn) => h('button', { type: 'button', class: cls, onclick: fn }, t);

export async function mountSounds(root, ctx) {
  const top = () => window.scrollTo({ top: 0 });
  const show = (...kids) => root.replaceChildren(h('div', { class: 'vhead' }, ctx.header()), ...kids.flat().filter(Boolean));
  show(h('p', { class: 'note' }, 'Loading…'));
  let d;
  try { d = await loadSounds(); } catch {
    show(h('p', {}, 'The lessons could not be loaded.'), h('div', { class: 'row' }, btn('primary', 'Try again', () => mountSounds(root, ctx))));
    return;
  }
  const listen = (w, label = w) => { const b = h('button', { type: 'button', class: 'form-btn', lang: 'fr', 'aria-label': `Listen: ${w}` }, h('span', { class: 'mini-ic', 'aria-hidden': 'true' }), label); b.addEventListener('click', () => ctx.playWord(w, b)); return b; };
  const setUrl = (id) => placeUrl(root, `?m=workshop&s=sounds${id ? `&l=${id}` : ''}`);

  // ------------------------------------------------------------ the map
  function map() {
    setUrl(null);
    const m = loadMap().s;
    const ids = d.sounds.map((s) => s.id);
    const weak = weakest(m, ids);
    const next = d.byId.get(weak[0]) || d.sounds.find((s) => !m[s.id]?.stars) || d.sounds[0];
    const solid = ids.filter((id) => level(m[id]) === 'good').length;
    const bar = (rec, name) => { const f = h('span', {}); f.style.width = rec?.n >= 2 ? `${Math.round(rec.m * 100)}%` : '0'; return h('span', { class: 'smeter' }, h('small', {}, name), h('span', { class: 'smbar' }, f)); };
    const tile = (s) => {
      const st = level(m[s.id]);
      const b = btn(`stile st-${st}`, null, () => { lesson(s); top(); });
      b.append(h('span', { class: 'ssym', 'aria-hidden': 'true' }, s.sym), h('span', { class: 'stxt' }, h('strong', {}, s.title), h('span', { class: 'sstate' }, STATES[st])), stars(m[s.id]?.stars || 0),
        h('span', { class: 'smeters' }, bar(m[s.id]?.ear, 'ear'), bar(m[s.id]?.say, 'mouth')));
      return b;
    };
    show(h('p', {}, `The ${d.count} sounds that give an English accent away. See where the tongue goes, train your ear, then say them.`),
      h('section', { class: 'card snext' },
        h('div', {}, h('p', { class: 'fdeck' }, weak.length ? 'Your sound to work on' : 'Next lesson'), h('h2', {}, h('span', { class: 'ipa' }, next.sym), ` ${next.title}`), h('p', {}, next.idea)),
        btn('primary big', 'Start', () => { lesson(next); top(); })),
      h('div', { class: 'slegend' }, h('h2', {}, 'Your sound map'), h('p', { class: 'note' }, solid ? `${solid} of ${d.count} solid. ` : '', 'It fills up with the lessons and with every “Say it” in the app.')),
      ['Vowels', 'Nasal vowels', 'Consonants', 'Links and rhythm'].map((g) => [h('h3', {}, g), h('div', { class: 'stiles' }, d.sounds.filter((s) => s.group === g).map(tile))]).flat(),
      h('p', { class: 'note acredits' }, 'Speech recognition writes the words it understands: it spots clear mix-ups (dessous for dessus), not every shade of accent. Pronunciations compared with Lexique 3. The drawings are simplified diagrams.'));
  }

  // -------------------------------------------------------------- lesson
  function lesson(s) {
    setUrl(s.id);
    const got = { ear: 0, say: 0 };
    let tab = 0;
    const NAMES = ['See', 'Hear', 'Say'];
    const body = h('div', { class: 'sbody' });
    const tabs = h('div', { class: 'segs', role: 'group', 'aria-label': 'Steps of the lesson' });
    const go = (i) => { tab = i; paint(); tabs.scrollIntoView({ block: 'nearest' }); };
    const reward = () => setStars(s.id, 1 + (got.ear >= 0.75 ? 1 : 0) + (got.say ? 1 : 0));

    const see = () => [
      h('section', { class: 'card ssee' }, draw(s.draw),
        h('div', {}, h('p', { class: 'gidea' }, s.idea), h('ol', { class: 'grules' }, s.how.map((x) => h('li', {}, h('p', {}, x)))),
          h('div', { class: 'gtrap' }, h('p', { class: 'tlabel' }, 'The English trap'), h('p', {}, s.trap)))),
      h('section', { class: 'card' }, h('h2', {}, 'Listen'), h('div', { class: 'row' }, s.words.map((w) => listen(w))),
        h('p', { class: 'note sspell' }, 'Spelling: ', s.spell.join(' · '))),
      s.pairs.length ? h('section', { class: 'card' }, h('h2', {}, 'Compare'), h('div', { class: 'spairs' }, s.pairs.slice(0, 4).map(([a, b]) => h('div', {}, listen(a), h('span', { class: 'note' }, '≠'), listen(b))))) : null,
      h('div', { class: 'row' }, btn('primary big', 'Train my ear →', () => { reward(); go(1); })),
    ];

    // Hear one of two words (or a word whose strong syllable must be found).
    const ear = () => {
      const beats = !s.pairs.length;
      const items = shuffle(beats ? s.beats.map((b, i) => ({ ...b, i0: i, w: b.syl.join('') })) : s.pairs.map((p, i) => ({ p, i0: i, w: p[Math.random() < 0.5 ? 0 : 1] }))).slice(0, get('round'));
      let i = 0;
      let ok = 0;
      const card = h('section', { class: 'card quiz' });
      const step = () => {
        if (i >= items.length) {
          got.ear = ok / items.length;
          reward();
          card.replaceChildren(h('p', { class: 'big-score' }, `${ok} / ${items.length}`), h('p', {}, got.ear >= 0.75 ? 'Your ear can hear it. Now it’s your turn to say it.' : 'That’s normal at first: the ear learns by listening again. Try once more, or go on to the mouth.'),
            h('div', { class: 'row' }, btn('primary', 'Say it →', () => go(2)), btn('ghost', 'Play again', () => go(1))));
          return;
        }
        const q = items[i];
        const play = listen(q.w, 'Listen');
        play.classList.add('big-play');
        const after = h('div', { class: 'gafter', hidden: true, 'aria-live': 'polite' });
        const choices = beats ? q.syl : shuffle([...q.p]);
        const right = beats ? q.i : choices.indexOf(q.w);
        const buttons = choices.map((x, k) => btn(beats ? 'syl' : 'opt pairopt', x, () => {
          buttons.forEach((b, n) => { b.disabled = true; if (n === right) b.classList.add('right'); });
          const good = k === right;
          if (good) ok++; else { buttons[k].classList.add('wrong'); addReview('sounds', `${s.id}.${q.i0}`); }
          observe(s.id, 'ear', good ? 1 : 0, 0.2);
          after.replaceChildren(...[h('p', { class: good ? 'good' : 'bad' }, good ? 'Right!' : 'Not quite.'),
            beats ? null : h('div', { class: 'spairs' }, h('div', {}, q.p.map((x2) => listen(x2)))),
            h('div', { class: 'row' }, btn('primary', i + 1 < items.length ? 'Next →' : 'Finish', () => { i++; step(); }))].filter(Boolean));
          after.hidden = false;
          after.querySelector('.primary').focus({ preventScroll: true });
          after.scrollIntoView({ block: 'nearest' });
        }));
        for (const b of buttons) b.lang = 'fr';
        card.replaceChildren(h('p', { class: 'note' }, `${i + 1} / ${items.length} · `, beats ? 'Listen, then tap the syllable that lasts longest.' : 'Listen, then tap the word you heard.'),
          h('div', { class: 'row' }, play), h('div', { class: beats ? 'syls' : 'opts two' }, buttons), after);
        if (get('autoplay')) setTimeout(() => { if (play.isConnected) play.click(); }, 150);
      };
      step();
      return [card];
    };

    const speak = () => {
      const said = new Set();
      const need = 4;
      const status = h('p', { class: 'note', 'aria-live': 'polite' }, `Say at least ${need} words or sentences.`);
      const done = h('div', { class: 'row', hidden: true });
      const mark = (t, row) => {
        said.add(t);
        row.classList.add('done');
        if (said.size < need) { status.textContent = `${need - said.size} to go.`; return; }
        if (got.say) return;
        got.say = 1;
        reward();
        stepDone('say', WHOLE);
        status.textContent = 'Lesson done! Go on if you like.';
        const at = d.sounds.indexOf(s);
        const nx = d.sounds[(at + 1) % d.sounds.length];
        done.replaceChildren(btn('primary', `Next: ${nx.title} →`, () => { lesson(nx); top(); }), btn('ghost', 'My sound map', () => { map(); top(); }));
        done.hidden = false;
      };
      const row = (t, listenBtn) => {
        const did = btn('link-btn', 'I said it ✓', () => { mark(t, r); did.hidden = true; });
        did.hidden = canRecognise();
        const r = h('div', { class: 'dsent' }, h('span', { class: 'dtick', 'aria-hidden': 'true' }), h('div', {}, h('p', { lang: 'fr' }, t), listenBtn, did));
        r.addEventListener('dl:said', (e) => {
          mark(t, r);
          // Rhythm can't be read from the words heard: the score is the only sign.
          if (['rhythm', 'liaison'].includes(s.id)) observe(s.id, 'say', (e.detail?.score || 0) / 100, 0.15);
        });
        r.addEventListener('dl:sayfail', () => { did.hidden = false; });
        return r;
      };
      return [h('section', { class: 'card ssay' }, h('p', { class: 'gidea' }, s.how[0]), status, done,
        h('h2', {}, 'Say the words'), s.words.slice(0, 6).map((w) => row(w, withSayIt(listen(w, 'Listen'), w))),
        h('h2', {}, 'Say the sentences'), s.say.map((t) => row(t, sayButton(t))))];
    };

    const paint = () => {
      tabs.replaceChildren(...NAMES.map((n, i) => { const b = btn('seg', `${i + 1}. ${n}`, () => go(i)); b.setAttribute('aria-pressed', String(i === tab)); return b; }));
      body.replaceChildren(...[see, ear, speak][tab]().filter(Boolean));
    };
    show(h('div', { class: 'gtop' }, btn('link-btn', '← All sounds', () => { map(); top(); }), stars(loadMap().s[s.id]?.stars || 0)),
      h('div', { class: 'stitle' }, h('span', { class: 'ssym', 'aria-hidden': 'true' }, s.sym), h('div', {}, h('h2', {}, s.title), h('p', { class: 'note' }, 'as in ', h('b', { lang: 'fr' }, s.key), ' ', listen(s.key, '')))),
      tabs, body);
    paint();
  }

  const want = d.byId.get(new URLSearchParams(location.search).get('l'));
  if (want) lesson(want); else map();
}

registerDeck({
  id: 'sounds',
  title: 'The sounds',
  load: async () => {
    const d = await loadSounds();
    return new Map(d.sounds.flatMap((s) => (s.pairs.length ? s.pairs.map((p, i) => [`${s.id}.${i}`, { s, p }]) : s.beats.map((b, i) => [`${s.id}.${i}`, { s, b }]))));
  },
  flash: ({ s, p, b }, ctx) => {
    const play = (w, label) => { const x = h('button', { type: 'button', class: 'form-btn' }, h('span', { class: 'mini-ic', 'aria-hidden': 'true' }), label); x.addEventListener('click', () => ctx.playWord(w, x)); return x; };
    if (b) return { front: [h('p', { class: 'fq' }, 'Which syllable is longest?'), h('p', { class: 'qbig', lang: 'fr' }, b.syl.join('·'), ' ', play(b.syl.join(''), 'Listen'))], back: [h('p', { class: 'fa', lang: 'fr' }, b.syl.map((x, i) => (i === b.i ? h('b', {}, x.toUpperCase()) : x)))] };
    const w = p[Math.random() < 0.5 ? 0 : 1];
    return { front: [h('p', { class: 'fq' }, 'Which word is it?'), h('p', { class: 'qbig', lang: 'fr' }, p.join(' / '), ' ', play(w, 'Listen'))], back: [h('p', { class: 'fa', lang: 'fr' }, h('b', {}, w)), h('div', { class: 'row' }, p.map((x) => play(x, x))), h('p', {}, s.idea)] };
  },
});
