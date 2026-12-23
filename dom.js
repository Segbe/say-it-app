// Tiny DOM helpers shared by both modules. Text is always inserted as text
// nodes (never innerHTML), so content from any source can't inject markup.
export const $ = (id) => document.getElementById(id);

/** Tell the daily path that a piece of work is finished (daily.js). */
export const stepDone = (step, n = 1, result = {}) => document.dispatchEvent(new CustomEvent('dl:step', { detail: { step, n, ...result } }));

/** A workshop notes where it is in the address (not while it's parked, out of sight). */
export function placeUrl(root, url) {
  if (!root.isConnected || root.closest('[hidden]')) return;
  if (location.search !== url) history.replaceState({}, '', url);
  document.dispatchEvent(new CustomEvent('dl:url'));
}

/** Embedded videos play on when hidden: take them out, put them back later. */
export function parkFrames(el) {
  for (const f of el.querySelectorAll('iframe')) { const hole = h('div', { class: 'fhole' }); hole.frame = f; f.replaceWith(hole); }
}
export function unparkFrames(el) { for (const hole of el.querySelectorAll('.fhole')) if (hole.frame) hole.replaceWith(hole.frame); }

/** Text that depends on a setting: written again when one changes. */
const lives = new Set();
export function live(text) {
  const el = h('span', {}, text());
  lives.add(new WeakRef(Object.assign(el, { again: text })));
  return el;
}
globalThis.document?.addEventListener?.('dl:setting', () => { for (const r of lives) { const el = r.deref(); if (el) el.textContent = el.again(); else lives.delete(r); } });

/** Finishing a whole conversation or lesson counts for all the sentences of the day. */
export const WHOLE = 99;

export function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? '' : String(v));
  }
  for (const kid of kids.flat(Infinity)) {
    if (kid == null || kid === false) continue;
    el.append(kid instanceof Node ? kid : String(kid));
  }
  return el;
}
