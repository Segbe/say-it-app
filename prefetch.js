// Loads what folded cards will need before they are opened: as the list
// scrolls, the cards on screen and the next few (about 6) start loading their
// sentences, recordings and video clips in the background, two at a time so
// the sources aren't flooded. Opening a card then shows its media at once.
import { get } from './settings.js';

const queue = [];
let active = 0;
const MAX = 2;
const started = new WeakSet();

function pump() {
  while (active < MAX && queue.length) {
    const task = queue.shift();
    active++;
    Promise.resolve().then(task).catch(() => {}).finally(() => { active--; pump(); });
  }
}

/** Run a task in the background (at most two at once). */
export function background(task) {
  queue.push(task);
  pump();
}

/**
 * Watch a list of cards; each card has a `prefetch` function. When a card
 * comes near the screen, it and the `ahead` cards after it are prefetched.
 * Returns a function that stops watching.
 */
export function watchCards(cards, ahead = 6) {
  if (!('IntersectionObserver' in window) || !cards.length) return () => {};
  const list = [...cards];
  // Slow connections: fetch less ahead.
  const conn = navigator.connection;
  if (!get('ahead') || conn?.saveData || /2g/.test(conn?.effectiveType || '')) return () => {};
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      const i = list.indexOf(e.target);
      for (const card of list.slice(i, i + ahead + 1)) {
        if (started.has(card) || typeof card.prefetch !== 'function') continue;
        started.add(card);
        background(card.prefetch);
      }
    }
  }, { rootMargin: '100px 0px 400px 0px' });
  for (const c of list) io.observe(c);
  return () => io.disconnect();
}

/** Warm the browser cache for a few pictures. */
export function preloadImages(urls) {
  if (!get('ahead')) return;
  for (const u of urls.filter(Boolean).slice(0, 3)) {
    const img = new Image();
    img.decoding = 'async';
    img.referrerPolicy = 'no-referrer';
    img.src = u;
  }
}
