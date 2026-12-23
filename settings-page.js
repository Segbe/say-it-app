// The settings page, drawn from the list in settings.js: nothing to change
// here when a setting is added. A faulty entry is skipped, never the page.
import { h } from './dom.js';
import { online } from './online.js';
import { ownCard } from './own-ai.js';
import { GROUPS, SETTINGS, get, set, chosen, resetAll } from './settings.js';

const shown = (s) => !s.site || online();

/** What an option needs besides being chosen. */
const MORE = { talk: () => (get('talk') === 'own' ? ownCard() : null) };

/** One setting. quick: in the side tab (short words, no explanation). */
export function row(s, quick = false) {
  const id = `${quick ? 'quick' : 'set'}-${s.id}`;
  const box = h('div', { class: 'segs setopts', role: 'radiogroup', 'aria-labelledby': id });
  const state = h('p', { class: 'note setask' }, 'Not chosen yet: the app will ask you.');
  const more = h('div', { class: 'setmore' });
  const paint = () => {
    const now = get(s.id);
    for (const b of box.children) { const on = b.value0 === now; b.setAttribute('aria-checked', String(on)); b.tabIndex = on || (now === null && b === box.firstChild) ? 0 : -1; }
    state.hidden = now !== null;
    if (MORE[s.id] && !quick) more.replaceChildren(...[MORE[s.id]()].filter(Boolean));
  };
  for (const [v, label] of s.options) {
    const b = h('button', { type: 'button', class: 'seg', role: 'radio', 'data-v': String(v) }, (quick && s.quick[v]) || label);
    b.value0 = v;
    b.addEventListener('click', () => set(s.id, v));
    box.append(b);
  }
  box.addEventListener('keydown', (e) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    const all = [...box.children];
    const next = all[(all.indexOf(document.activeElement) + step + all.length) % all.length];
    next.click();
    next.focus();
  });
  paint();
  return { id: s.id, paint, el: h('div', { class: 'setrow', [quick ? 'data-quick' : 'data-setting']: s.id }, h('h3', { id }, s.label), box, ...(quick ? [] : [state, more, s.help ? h('p', { class: 'note' }, s.help) : null])) };
}

/** go: { back(), level(), backup() } from app.js. */
export function mountSettings(root, go) {
  const rows = [];
  const cards = GROUPS.map((g) => {
    const list = SETTINGS.filter((s) => s.group === g.id && shown(s)).flatMap((s) => {
      try { const r = row(s); rows.push(r); return [r.el]; } catch (e) { console.error(`setting ${s.id}`, e); return []; }
    });
    if (g.id === 'daily') list.unshift(h('div', { class: 'setrow' }, h('h3', {}, 'Your level'), h('div', { class: 'row' }, h('button', { type: 'button', class: 'ghost', onclick: go.level }, 'Change level →')), h('p', { class: 'note' }, 'You choose it on the home page, and it can follow your results.')));
    if (g.id === 'look') list.push(h('div', { class: 'setrow' }, h('h3', {}, 'Your progress'), h('div', { class: 'row' }, h('button', { type: 'button', class: 'ghost', onclick: go.backup }, 'Save or restore a copy →'))));
    return list.length ? h('section', { class: 'card setcard' }, h('h2', {}, g.title), list) : null;
  });
  const msg = h('p', { class: 'note', role: 'status' });
  const reset = h('button', { type: 'button', class: 'ghost' }, 'Back to the original settings');
  let sure = false;
  reset.addEventListener('click', () => {
    if (!sure) { sure = true; reset.textContent = 'Yes, reset them all'; msg.textContent = 'Your progress won’t be touched. Tap again to confirm.'; return; }
    sure = false;
    resetAll();
    reset.textContent = 'Back to the original settings';
    msg.textContent = 'Done.';
  });
  const onChange = (e) => { if (!root.isConnected) return; for (const r of rows) if (r.id === e.detail.id) r.paint(); };
  document.addEventListener('dl:setting', onChange);
  root.replaceChildren(
    h('div', { class: 'settop' }, h('button', { type: 'button', class: 'link-btn', onclick: go.back }, '← Back'), h('h1', {}, 'Settings'), h('p', { class: 'note' }, 'Each choice is kept at once, on this device. A game already started keeps the settings it began with.')),
    ...cards.filter(Boolean),
    h('div', { class: 'setend' }, reset, msg));
  return { stop: () => document.removeEventListener('dl:setting', onChange), untouched: () => SETTINGS.every((s) => !chosen(s.id)) };
}
