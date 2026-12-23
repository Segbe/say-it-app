// The video player: a few seconds of France 24 where a word or an expression is
// said (Internet Archive), on word pages and expression cards.
import { api } from './api.js';
import { tvEmbed } from './shared/tv.js';
import { h } from './dom.js';
import { stopAudio } from './audio.js';
import { preloadImages } from './prefetch.js';

const fmtDate = (d) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d || ''); return m ? `${Number(m[3])} ${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][m[2] - 1]} ${m[1]}` : ''; };

/** The words found, in bold, with text nodes only. */
function highlight(text, found) {
  const i = found ? text.toLowerCase().indexOf(found.toLowerCase()) : -1;
  return i < 0 ? text : [text.slice(0, i), h('b', {}, text.slice(i, i + found.length)), text.slice(i + found.length)];
}

function show(stage, c, { scroll = false, autoplay = false, earlier = 0 } = {}) {
  stopAudio();
  const frame = h('iframe', {
    src: tvEmbed(c, { earlier, autoplay }), title: `France 24, ${fmtDate(c.date)}`, loading: 'lazy',
    allow: 'autoplay; fullscreen; picture-in-picture; encrypted-media',
    // No popups, no top-level navigation, no forms: the player stays in its box.
    sandbox: 'allow-scripts allow-same-origin allow-presentation', referrerpolicy: 'no-referrer',
  });
  const again = (label, opts) => h('button', { type: 'button', class: 'ghost small', onclick: () => show(stage, c, { autoplay: true, ...opts }) }, label);
  stage.replaceChildren(frame, h('div', { class: 'row' }, again('Play again', { earlier }), again('Start 10 s earlier', { earlier: earlier + 10 }), h('a', { href: c.page, rel: 'noopener noreferrer', class: 'note' }, 'The programme on the Internet Archive')));
  if (scroll) frame.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

function card(c, stage) {
  const srcs = [c.thumb, c.thumb2].filter(Boolean);
  const img = h('img', { src: srcs[0], alt: '', loading: 'lazy', decoding: 'async', referrerpolicy: 'no-referrer' });
  // No picture of this minute: the programme's own, then a plain tile.
  img.addEventListener('error', () => { const next = srcs.indexOf(img.getAttribute('src')) + 1; if (next > 0 && next < srcs.length) img.src = srcs[next]; else img.remove(); });
  const b = h('button', { type: 'button', class: 'thumb' }, h('span', { class: 'pic' }, img),
    h('span', { class: 't cap', lang: 'fr' }, '“', highlight(c.snippet, c.found), '”'),
    h('span', { class: 'a' }, [c.author, fmtDate(c.date), `${c.end - c.start} s`].filter(Boolean).join(' · ')));
  b.addEventListener('click', () => {
    for (const x of b.parentElement?.querySelectorAll('.thumb') || []) x.removeAttribute('aria-current');
    b.setAttribute('aria-current', 'true');
    show(stage, c, { scroll: true, autoplay: true });
  });
  return b;
}

/** The player with the first clip in it, and the other clips below. */
function reel(clips, phrase) {
  const stage = h('div', { class: 'player' });
  const list = h('div', { class: 'reel' }, clips.map((c) => card(c, stage)));
  list.firstElementChild?.setAttribute('aria-current', 'true');
  show(stage, clips[0]);
  return [h('p', { class: 'note' }, 'Someone says ', h('b', { lang: 'fr' }, phrase), ' in each of these short clips from France 24. The words come in the first seconds: listen for the caption.'), stage, list];
}

export async function prefetchTv(phrase) {
  const clips = await api.tvClips(phrase);
  if (clips?.length) preloadImages(clips.map((c) => c.thumb).filter(Boolean));
}

/** Section "On French TV" of an expression card: gone when nobody said it. */
export function tvBlock(phrase) {
  const box = h('div', { class: 'tvblock' });
  (async () => {
    const clips = await api.tvClips(phrase);
    if (clips?.length) box.replaceChildren(h('h3', {}, 'On French TV'), ...reel(clips, phrase));
    else box.remove();
  })();
  return box;
}

/** Card "Hear it in real life" of a word: TV clips, then links to more speakers. */
export function wordVideos(word, links) {
  const slot = h('div', { class: 'tvblock' }, h('div', { class: 'skel' }));
  const box = h('section', { class: 'videos card' }, h('h2', {}, 'Hear it in real life'), slot, h('p', { class: 'note' }, 'More people using this word, on other sites:'), links);
  (async () => {
    const clips = await api.tvClips(word);
    if (clips?.length) slot.replaceChildren(...reel(clips, word));
    else slot.replaceChildren(h('p', { class: 'note' }, clips ? 'No TV clip found for this word.' : 'The TV archive is not answering right now.'));
  })();
  return box;
}
