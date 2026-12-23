// Atelier · Podcasts: a shelf of shows (for learners, Radio France, RFI…) by level and theme.
// Nothing of theirs is copied here: only names and our own descriptions.
// The sound, the pictures and the texts stay in Apple's official player, made
// to be placed on other sites; it streams from the publisher, who counts each play.
// The list of recent episodes (titles and dates) comes from Apple's directory.
import { h, placeUrl } from './dom.js';
import { fold } from './bank.js';
import { openPlayer, playing } from './player.js';

const STORE = 'si.podcasts.v1';
const LEVELS = ['Easy', 'Intermediate', 'Like a native'];
const PLAYER = 'https://embed.podcasts.apple.com/fr/podcast/id';
const PAGE = 'https://podcasts.apple.com/fr/podcast/id';
let loading = null;
const load = () => { loading ||= fetch('podcasts.json').then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json(); }).catch((e) => { loading = null; throw e; }); return loading; };
const isObj = (v) => v && typeof v === 'object';
const kept = () => { try { const p = JSON.parse(localStorage.getItem(STORE) || '{}'); return { fav: isObj(p.fav) ? p.fav : {}, last: typeof p.last === 'string' ? p.last : '' }; } catch { return { fav: {}, last: '' }; } };
const save = (p) => { try { localStorage.setItem(STORE, JSON.stringify(p)); } catch { /* private mode */ } };
const btn = (cls, t, fn) => h('button', { type: 'button', class: cls, onclick: fn }, t);

/** Our name first when we gave one, always with the real one. */
const title = (s) => (s.nick ? [h('strong', {}, s.nick), h('span', { class: 'preal', lang: 'fr' }, s.name)] : [h('strong', { lang: 'fr' }, s.name)]);

/** Apple's answer → the episodes already out: [{ id, title, day, min }]. */
export function episodesOf(answer, now = Date.now()) {
  return (Array.isArray(answer?.results) ? answer.results : [])
    .filter((e) => e?.wrapperType === 'podcastEpisode' && Number.isInteger(e.trackId) && typeof e.trackName === 'string' && Date.parse(e.releaseDate) <= now)
    .map((e) => ({ id: e.trackId, title: e.trackName.slice(0, 200), day: new Date(e.releaseDate), min: Math.round((Number(e.trackTimeMillis) || 0) / 60000) }));
}
async function episodes(id) {
  const r = await fetch(`https://itunes.apple.com/lookup?id=${id}&country=fr&media=podcast&entity=podcastEpisode&limit=30`, { credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(12000) });
  if (!r.ok) throw new Error(String(r.status));
  return episodesOf(await r.json());
}

/** On the home page: straight to the shelf, or to a show already chosen. */
const FIRST = ['1541856876', '1573764973', '1231472946'];
export function podcastCard() {
  const open = (id) => document.dispatchEvent(new CustomEvent('dl:lesson', { detail: { sub: 'podcasts', id } }));
  const chips = h('div', { class: 'chips' });
  const el = h('section', { class: 'card podcard' }, h('h2', {}, 'Podcasts'), h('p', { class: 'note' }, 'Just listen: real voices, and the app keeps working beside them.'), chips,
    h('div', { class: 'row' }, btn('primary', '▶\uFE0E Listen to a podcast', () => open(''))));
  const paint = () => load().then((d) => {
    const all = new Map(d.groups.flatMap((g) => g.shows).map((s) => [s.id, s]));
    const { fav, last } = kept();
    const ids = [...new Set([last, ...Object.keys(fav), ...FIRST])].filter((id) => all.has(id)).slice(0, 3);
    chips.replaceChildren(...ids.map((id) => btn('', all.get(id).nick || all.get(id).name, () => open(id))));
  }).catch(() => {});
  paint();
  document.addEventListener('dl:player', () => { if (el.isConnected) paint(); });
  return el;
}

export async function mountPodcasts(root, ctx) {
  const top = () => window.scrollTo({ top: 0 });
  const show = (...kids) => root.replaceChildren(h('div', { class: 'vhead' }, ctx.header()), ...kids.flat().filter(Boolean));
  const setUrl = (id) => placeUrl(root, `?m=workshop&s=podcasts${id ? `&l=${id}` : ''}`);
  show(h('p', { class: 'note' }, 'Loading…'));
  let data;
  try { data = await load(); } catch {
    show(h('p', {}, 'The list could not be loaded.'), h('div', { class: 'row' }, btn('primary', 'Try again', () => mountPodcasts(root, ctx))));
    return;
  }
  const all = data.groups.flatMap((g) => g.shows);
  let level = 0;
  let q = '';

  // The episode being played, in its list.
  const mark = () => { for (const b of root.querySelectorAll('.pep')) b.setAttribute('aria-pressed', String(b.dataset.ep === playing())); };
  document.addEventListener('dl:player', mark);

  function menu() {
    setUrl(null);
    const list = h('div', {});
    const card = (s) => {
      const b = btn('rpcard', null, () => { listen(s); top(); });
      b.append(h('span', {}, ...title(s), h('span', { class: 'note' }, s.about), h('span', { class: `plv l${s.level}` }, LEVELS[s.level - 1])), kept().fav[s.id] ? h('span', { class: 'pfav', role: 'img', 'aria-label': 'Favourite' }, '♥\uFE0E') : '');
      return b;
    };
    const paint = () => {
      const ok = (s) => (!level || s.level === level) && (!q || fold(`${s.name} ${s.nick || ''} ${s.about}`).includes(q));
      const fav = all.filter((s) => kept().fav[s.id] && ok(s));
      const groups = [...(fav.length ? [{ title: 'My favourites', shows: fav }] : []), ...data.groups].map((g) => [g.title, g.shows.filter(ok)]).filter(([, l]) => l.length);
      list.replaceChildren(...(groups.length ? groups.flatMap(([t, l]) => [h('h3', {}, t), h('div', { class: 'rpgrid' }, l.map(card))]) : [h('p', { class: 'note' }, 'No show matches.')]));
    };
    const segs = [0, 1, 2, 3].map((n) => { const b = btn('seg', n ? LEVELS[n - 1] : 'All', () => { level = n; segs.forEach((x, i) => x.setAttribute('aria-pressed', String(i === n))); paint(); }); b.setAttribute('aria-pressed', String(level === n)); return b; });
    const search = h('input', { type: 'search', class: 'gsearch', placeholder: 'A name, a subject…', 'aria-label': 'Search a show', autocomplete: 'off', value: q });
    search.addEventListener('input', () => { q = fold(search.value.trim()); paint(); });
    paint();
    show(h('p', {}, 'Real French voices, chosen by level. Start short, listen again, then move up a step.'),
      h('div', { class: 'segs', role: 'group', 'aria-label': 'Level' }, segs), search, list,
      h('p', { class: 'note acredits' }, `${data.count} shows. The shows, their names and their pictures belong to the publisher named on their page. Say it copies, records and transcribes nothing: you listen in Apple Podcasts’ own player. Say it is not linked to the publishers or to Apple, and doesn’t necessarily share their opinions. Our descriptions are original.`));
  }

  function listen(s) {
    setUrl(s.id);
    const real = s.nick || s.name;
    const play = (e) => { save({ ...kept(), last: s.id }); openPlayer(e ? { id: `${s.id}/${e.id}`, src: `${PLAYER}${s.id}?i=${e.id}`, title: e.title, show: real } : { id: s.id, src: `${PLAYER}${s.id}`, title: s.name, show: 'Latest episode' }); };
    let latest = null; // without the list, Apple's player still has the last one
    const start = btn('primary', '▶\uFE0E Latest episode', () => play(latest));
    const on = () => Boolean(kept().fav[s.id]);
    const fav = btn('ghost small', '', () => { const p = kept(); if (p.fav[s.id]) delete p.fav[s.id]; else p.fav[s.id] = 1; save(p); name(); });
    const name = () => { fav.textContent = on() ? '♥\uFE0E Favourite' : '♡\uFE0E Favourite'; fav.setAttribute('aria-pressed', String(on())); };
    name();
    const list = h('div', { class: 'peps' }, h('p', { class: 'note' }, 'The episodes are coming…'));
    episodes(s.id).then((l) => {
      if (!l.length) throw new Error('none');
      const buttons = l.map((e) => {
        const b = btn('pep', null, () => play(e));
        b.dataset.ep = `${s.id}/${e.id}`;
        b.append(h('strong', { lang: 'fr' }, e.title), h('span', { class: 'note' }, [e.day.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }), e.min ? `${e.min} min` : ''].filter(Boolean).join(' · ')));
        return b;
      });
      [latest] = l;
      list.replaceChildren(...buttons);
      mark();
    }).catch(() => list.replaceChildren(h('p', { class: 'note' }, 'The list of episodes is not available. The button above plays the latest.')));
    const word = h('input', { type: 'text', class: 'gsearch', id: 'pod-word', lang: 'fr', autocomplete: 'off', autocapitalize: 'off', maxlength: '48', placeholder: 'For example: dépaysement' });
    const look = h('form', { class: 'row pword' }, word, h('button', { type: 'submit', class: 'ghost' }, 'Look up'));
    look.addEventListener('submit', (e) => { e.preventDefault(); const w = word.value.trim(); if (ctx.canOpen(w)) ctx.openWord(w); });
    show(h('div', { class: 'gtop' }, btn('link-btn', '← All shows', () => { menu(); top(); }), fav),
      h('h2', s.nick ? {} : { lang: 'fr' }, s.nick || s.name), s.nick ? h('p', { class: 'preal', lang: 'fr' }, s.name) : null, h('p', {}, s.about, ' ', h('span', { class: `plv l${s.level}` }, LEVELS[s.level - 1])),
      h('div', { class: 'row' }, start), h('p', { class: 'note' }, 'The player stays at the bottom of the screen: look up a word or change page, and it keeps playing.'),
      h('details', { class: 'treal' }, h('summary', {}, 'How to listen well'), h('ol', { class: 'phow' },
        h('li', {}, 'Once through without stopping: what is it about, and who is speaking?'),
        h('li', {}, 'Once more, thirty seconds at a time: write down three words, even badly spelt.'),
        h('li', {}, 'Then sum up the episode out loud, in French, in three sentences.'))),
      h('label', { for: 'pod-word' }, h('b', {}, 'Missed a word?')), look,
      h('h3', {}, 'Episodes'), list,
      h('p', { class: 'note acredits' }, `© ${s.by}. You listen in Apple Podcasts’ own player: Apple sees your IP address, and so does the publisher. `, h('a', { href: `${PAGE}${s.id}`, target: '_blank', rel: 'noopener noreferrer' }, 'Open in Apple Podcasts'), '.'));
  }
  const want = all.find((s) => s.id === new URLSearchParams(location.search).get('l'));
  if (want) listen(want); else menu();
  return { stop: () => document.removeEventListener('dl:player', mark) };
}
