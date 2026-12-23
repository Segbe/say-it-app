// The small tab on the right edge: it slides in when the app opens, then tucks
// itself away. A tap opens the few settings marked `quick` in settings.js, and
// a link to all of them. Same rows as the settings page: nothing is decided here.
import { h } from './dom.js';
import { SETTINGS } from './settings.js';
import { row } from './settings-page.js';

const rows = SETTINGS.filter((s) => s.quick).reverse().map((s) => row(s, true)); // the theme first
const panel = h('div', { class: 'quick', id: 'quick', popover: 'auto', role: 'dialog', 'aria-label': 'Quick settings' },
  rows.map((r) => r.el), h('a', { href: '?m=settings', class: 'qall' }, 'All settings →'));
const tab = h('button', { type: 'button', class: 'settab', 'data-state': 'peek', 'aria-label': 'Quick settings', 'aria-controls': 'quick', 'aria-expanded': 'false' }, h('span', { 'aria-hidden': 'true' }, '⚙\uFE0E'));
document.body.append(tab, panel);
const close = () => { if (panel.matches(':popover-open')) panel.hidePopover(); };
if ('popoverTargetElement' in tab) {
  // The browser opens it, and closes it with a tap elsewhere or Escape.
  tab.popoverTargetElement = panel;
  panel.addEventListener('toggle', (e) => { const on = e.newState === 'open'; tab.setAttribute('aria-expanded', String(on)); tab.dataset.state = on ? 'peek' : 'tucked'; });
  panel.querySelector('.qall').addEventListener('click', close);
  window.addEventListener('popstate', close);
} else {
  // An old browser: straight to the page, as before.
  panel.remove();
  tab.addEventListener('click', () => { const a = h('a', { href: '?m=settings', hidden: true }); document.body.append(a); a.click(); a.remove(); });
}
document.addEventListener('dl:setting', (e) => { for (const r of rows) if (r.id === e.detail.id) r.paint(); });
setTimeout(() => { if (!('popoverTargetElement' in tab) || !panel.matches(':popover-open')) tab.dataset.state = 'tucked'; }, 3500);
