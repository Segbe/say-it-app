// Light, dark or like the phone. Runs before the page is painted (a plain
// script in <head>), so the right colours show from the first frame. The
// choice itself is made in the side tab (quick.js) or on the settings page
// ("theme" in settings.js).
(() => {
  const root = document.documentElement;
  const system = matchMedia('(prefers-color-scheme: dark)');
  const known = (c) => (c === 'light' || c === 'dark' || c === 'auto' ? c : null);
  let choice = null;
  try { choice = known(JSON.parse(localStorage.getItem('si.settings.v1') || '{}')?.s?.theme) || known(localStorage.getItem('si.theme.v1')); } catch { /* private mode, or damaged */ }
  const apply = () => {
    if (choice === 'light' || choice === 'dark') root.dataset.theme = choice; else root.removeAttribute('data-theme');
    const dark = choice === 'dark' || (choice !== 'light' && system.matches);
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#0a1430' : '#0f2350');
  };
  apply();
  system.addEventListener('change', apply);
  document.addEventListener('dl:setting', (e) => { if (e.detail.id === 'theme') { choice = e.detail.value; apply(); } });
})();
