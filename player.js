// The podcast player: one place at the bottom of the app, outside every module.
// A frame that is moved or removed starts again, so this one never is: the
// sound goes on while the learner looks up a word or changes module. Elsewhere
// than on the podcast page it folds into a thin bar (the frame keeps its size,
// only hidden); a tap opens it again to pause.
import { h } from './dom.js';

let dock = null; // { el, box, bar, frame, id }
let home = false; // on the podcast page

const nav = () => document.querySelector('.modules');
/** Above the tabs on a phone, in the corner elsewhere; the page keeps room for it. */
function place() {
  const root = document.documentElement.style;
  if (!dock) { root.removeProperty('--dock'); return; }
  const n = nav();
  dock.el.style.bottom = `${n && getComputedStyle(n).position === 'fixed' ? n.offsetHeight : 16}px`;
  root.setProperty('--dock', `${dock.el.offsetHeight + 8}px`);
}
function fold(yes) {
  if (!dock) return;
  dock.el.classList.toggle('folded', yes);
  dock.box.inert = yes;
  dock.bar.setAttribute('aria-expanded', String(!yes));
  place();
}
export function closePlayer() {
  if (!dock) return;
  dock.el.remove();
  dock = null;
  place();
  document.dispatchEvent(new CustomEvent('dl:player'));
}
/** What is in the player: the id given to openPlayer, or null. */
export const playing = () => dock?.id || null;

export function openPlayer({ id, src, title, show }) {
  if (dock?.id === id) { fold(false); return; }
  if (!dock) {
    const el = h('section', { class: 'pdock', 'aria-label': 'Podcast playing' });
    const bar = h('button', { type: 'button', class: 'pbar', 'aria-controls': 'pdock-box' });
    bar.addEventListener('click', () => fold(!el.classList.contains('folded')));
    const box = h('div', { class: 'pbox', id: 'pdock-box' });
    el.append(h('div', { class: 'phead' }, bar, h('button', { type: 'button', class: 'pclose', 'aria-label': 'Stop and close the podcast', onclick: closePlayer }, '✕')), box);
    document.body.append(el);
    dock = { el, bar, box };
  }
  dock.id = id;
  dock.bar.replaceChildren(h('span', { class: 'pchev', 'aria-hidden': 'true' }), h('span', { class: 'ptxt' }, h('b', { lang: 'fr' }, title), h('span', {}, show)));
  dock.box.replaceChildren(h('iframe', {
    src, title: `${title}: Apple Podcasts player`,
    allow: 'autoplay; encrypted-media; clipboard-write',
    // The player plays, and nothing else: a tap on its picture or its title
    // can't open another page (no popups, no top navigation).
    sandbox: 'allow-scripts allow-same-origin',
    referrerpolicy: 'no-referrer',
  }));
  fold(false);
  document.dispatchEvent(new CustomEvent('dl:player'));
}
/** The screen changed: open on the podcast page, a thin bar elsewhere. */
export function playerFor(onPodcasts) {
  if (home === onPodcasts) { if (!onPodcasts) fold(true); return; }
  home = onPodcasts;
  fold(!onPodcasts);
}
globalThis.window?.addEventListener('resize', place);
