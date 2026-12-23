// Service worker: makes Say it installable and opens instantly, even offline.
// Only the app's own files are cached. Dictionary lookups (/api/) always go to
// the network, so results are never stale and nothing personal is stored.
const VERSION = 'say-it-v20';
// The speech runtime (vendor/, 27 MB) has its own cache, kept across app
// updates; its name changes only when the runtime itself changes.
const VENDOR_CACHE = 'say-it-vendor-tjs4.3.2';
// Paths are relative to where the app is hosted (/ or /say-it-app/ on GitHub Pages).
const BASE = new URL('./', self.location).pathname;
const SHELL = ['', 'app.js', 'api.js', 'dom.js', 'audio.js', 'sentences.js', 'verbs.js', 'verbs.json', 'idioms.js', 'idioms.json', 'bank.js', 'review.js', 'atelier.js', 'fauxamis.js', 'fauxamis.json', 'phrasal.js', 'phrasal.json', 'speech.js', 'speech.json', 'intonation.js', 'intonation.json', 'shadowing.js', 'shadowing.json', 'pronpractice.js', 'prefetch.js', 'daily.js', 'daily.json', 'level.js', 'backup.js', 'sounds.js', 'sounds.json', 'sounds-engine.js', 'sounddraw.js', 'soundmap.js', 'lexicon.js', 'videos.js', 'settings.js', 'settings-page.js', 'pages.js', 'online.js', 'own-ai.js', 'coach.js', 'freetalk.js', 'freetalk-brain.js', 'chat-worker.js', 'roleplay.js', 'roleplay.json', 'roleplay-judge.js', 'official.js', 'terms.js', 'terms.json', 'heart.js', 'heart.json', 'podcasts.js', 'podcasts.json', 'player.js', 'quick.js', 'grammar.js', 'grammar.json', 'pictures.js', 'pictures.json', 'score.js', 'sayit.js', 'theme.js', 'trust.js', 'stt-worker.js', 'style.css', 'icon.svg', 'icon-192.png', 'manifest.webmanifest'].map((p) => BASE + p);

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('say-it') && k !== VERSION && k !== VENDOR_CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith(BASE + 'api/')) return;
  if (url.pathname.startsWith(BASE + 'vendor/')) {
    // Cache first: these files never change under the same cache name.
    e.respondWith(caches.open(VENDOR_CACHE).then(async (c) => (await c.match(e.request)) || fetch(e.request).then((res) => {
      if (res.ok) c.put(e.request, res.clone());
      return res;
    })));
    return;
  }
  // Network first (always the latest version when online), cache when offline.
  e.respondWith(
    // Revalidate with the server (cheap 304s) so a new version shows up at once,
    // instead of waiting for the browser's 10-minute HTTP cache on GitHub Pages.
    (e.request.mode === 'navigate' ? fetch(e.request) : fetch(e.request.url, { cache: 'no-cache', credentials: 'same-origin' })).then((res) => {
      if (res.ok && (SHELL.includes(url.pathname) || url.pathname === BASE + 'words.csv' || url.pathname === BASE + 'english.txt' || url.pathname.startsWith(BASE + 'shared/') || url.pathname.startsWith(BASE + 'pics/') || url.pathname.startsWith(BASE + 'speech/'))) {
        const copy = res.clone();
        // Without what follows “?”: words looked up and sign-in codes are not kept.
        caches.open(VERSION).then((c) => c.put(url.origin + url.pathname, copy));
      }
      return res;
    }).catch(async () => (await caches.match(e.request, { ignoreSearch: true })) || (e.request.mode === 'navigate' ? caches.match(BASE) : Response.error()))
  );
});
