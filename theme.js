// Light, dark or like the phone. Runs before the page is painted (a plain
// script in <head>), so the right colours show from the first frame. Then adds
// a small tab on the right edge: it slides in when the app opens, tucks itself
// away, and opens again with a tap.
(() => {
  const KEY = 'si.theme.v1';
  const root = document.documentElement;
  const system = matchMedia('(prefers-color-scheme: dark)');
  let choice = 'auto';
  try { const c = localStorage.getItem(KEY); if (c === 'light' || c === 'dark') choice = c; } catch { /* private mode */ }
  const apply = () => {
    if (choice === 'auto') root.removeAttribute('data-theme'); else root.dataset.theme = choice;
    const dark = choice === 'dark' || (choice === 'auto' && system.matches);
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#0a1430' : '#0f2350');
  };
  apply();
  system.addEventListener('change', apply);

  const el = (tag, attrs, ...kids) => {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
    e.append(...kids);
    return e;
  };
  document.addEventListener('DOMContentLoaded', () => {
    const MODES = [['light', '☀\uFE0E', 'Light'], ['dark', '☾\uFE0E', 'Dark'], ['auto', '', 'Phone']];
    const box = el('div', { class: 'thsw', 'data-state': 'peek' });
    const panel = el('div', { class: 'thsw-panel', id: 'thsw-panel', role: 'group', 'aria-label': 'Theme' });
    const icon = el('span', { 'aria-hidden': 'true' });
    const tab = el('button', { type: 'button', class: 'thsw-tab', 'aria-controls': 'thsw-panel', 'aria-label': 'Theme: light, dark or like the phone' }, icon);
    let timer = 0;
    const state = (s, then = 0) => {
      clearTimeout(timer);
      box.dataset.state = s;
      panel.inert = s !== 'open';
      tab.setAttribute('aria-expanded', String(s === 'open'));
      if (then) timer = setTimeout(() => state('tucked'), then);
    };
    const paint = () => {
      icon.className = choice;
      icon.textContent = MODES.find((m) => m[0] === choice)[1];
      for (const b of panel.children) b.setAttribute('aria-pressed', String(b.dataset.mode === choice));
    };
    for (const [mode, glyph, text] of MODES) {
      const b = el('button', { type: 'button', 'data-mode': mode }, el('span', { class: mode, 'aria-hidden': 'true' }, glyph), text);
      b.addEventListener('click', () => {
        choice = mode;
        try { if (mode === 'auto') localStorage.removeItem(KEY); else localStorage.setItem(KEY, mode); } catch { /* private mode */ }
        apply(); paint();
        tab.focus({ preventScroll: true });
        state('open', 900);
      });
      panel.append(b);
    }
    tab.addEventListener('click', () => (box.dataset.state === 'open' ? state('tucked') : state('open', 8000)));
    document.addEventListener('pointerdown', (e) => { if (box.dataset.state === 'open' && !box.contains(e.target)) state('tucked'); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && box.dataset.state === 'open') { state('tucked'); tab.focus(); } });
    box.append(tab, panel);
    document.body.append(box);
    paint();
    state('peek', 3500);
  });
})();
