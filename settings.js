// Every choice the app makes for the learner, in one list. The settings page
// (settings-page.js) is drawn from it, and the rest of the app reads it with
// get(). Adding a setting = one entry here + one get() where it matters. The rules are in SETTINGS.md; they are
// checked by test/settings.test.mjs and nothing is published when one is broken.
// No DOM is needed here: this file also runs in the tests.

const KEY = 'si.settings.v1';

export const GROUPS = [
  { id: 'voice', title: 'Voice and AI' },
  { id: 'sound', title: 'Sound' },
  { id: 'games', title: 'Games and exercises' },
  { id: 'daily', title: 'Every day' },
  { id: 'look', title: 'Display and data' },
];

/**
 * id       never changes and is never used again for something else
 * options  [value, label]; the first match of `def` is what a new learner gets
 * def      null: not chosen yet, the app asks when it's needed
 * device   true: belongs to this phone (a consent, a connection), so it is
 *          never copied to another one with a backup
 * site     true: only while our small server is switched on (online.js)
 * quick    also in the side tab (quick.js); { value: shorter word } when needed
 * old()    a value kept by an earlier version, read once
 */
export const SETTINGS = [
  { id: 'voice', group: 'voice', label: 'Who listens to you?', def: null, device: true, site: true,
    help: 'Online: a much bigger model, usually better with an accent; the recording is sent to Cloudflare, turned into text, then deleted. On my device: nothing is sent, but it is less accurate (77 MB to download once).',
    options: [['net', 'Online'], ['phone', 'On my device']] },
  { id: 'talk', group: 'voice', label: 'The AI in free conversations', def: null, device: true, site: true,
    help: 'Online: free, nothing to install; the text of the conversation is sent to Cloudflare and not kept. On my device: free, nothing is sent, but it is more limited (760 MB to download with the first conversation). My own AI: ChatGPT, Claude, Mistral and others, on your own account.',
    options: [['net', 'Online'], ['phone', 'On my device'], ['own', 'My own AI']] },
  { id: 'talkPause', group: 'voice', label: 'Time to find your words', def: 1900,
    help: 'In conversations, the microphone stops after this silence. You can always stop it yourself.',
    options: [[1200, '1 s'], [1900, '2 s'], [3000, '3 s'], [5000, '5 s']] },
  { id: 'fixes', group: 'voice', label: 'Correct my sentences', def: 'now',
    help: 'In free conversations.',
    options: [['now', 'Straight away'], ['end', 'At the end'], ['off', 'Never']] },

  { id: 'autoplay', group: 'sound', label: 'Read aloud by itself', def: true,
    help: 'The lines of conversations and the words of listening exercises. Otherwise, tap “Listen”.',
    options: [[true, 'Yes'], [false, 'No']] },
  { id: 'speed', group: 'sound', label: 'Speed of the voices', def: 1, quick: {},
    help: 'The “Slow” button on a word is always there too.',
    options: [[0.7, 'Slow'], [0.85, 'Unhurried'], [1, 'Normal']] },
  { id: 'accent', group: 'sound', label: 'Favourite accent', def: 'fr-FR',
    help: 'When a word has several recordings, and for the device’s voice if it has that accent.',
    options: [['fr-FR', 'France'], ['fr-CA', 'Québec'], ['fr-BE', 'Belgium'], ['fr-CH', 'Switzerland']] },

  { id: 'round', group: 'games', label: 'Questions per round', def: 10,
    help: 'For every exercise except grammar lessons. Fewer when a list is shorter.',
    options: [[5, '5'], [10, '10'], [15, '15'], [20, '20']] },
  { id: 'picTime', group: 'games', label: 'Time to name a picture', def: 1,
    help: 'In “What is this called?”.',
    options: [[0.7, 'Fast'], [1, 'Normal'], [2, 'Double'], [0, 'No limit']] },
  { id: 'picNext', group: 'games', label: 'Go to the next picture by itself', def: true,
    help: 'Otherwise the game waits until you tap “Next”.',
    options: [[true, 'Yes'], [false, 'No']] },
  { id: 'sprint', group: 'games', label: 'Length of the grammar sprint', def: 60,
    help: 'A record is kept for each length.',
    options: [[30, '30 s'], [60, '1 min'], [120, '2 min'], [180, '3 min']] },

  { id: 'daySay', group: 'daily', label: 'Sentences to say each day', def: 3,
    options: [[1, '1'], [3, '3'], [5, '5'], [10, '10']] },
  { id: 'dayCards', group: 'daily', label: 'Cards to review each day', def: 10,
    help: 'The goal of the “Review” step. A change counts from tomorrow.',
    options: [[5, '5'], [10, '10'], [20, '20'], [40, '40']] },
  { id: 'cards', group: 'daily', label: 'Cards per review session', def: 20,
    options: [[10, '10'], [20, '20'], [40, '40']] },
  { id: 'remind', group: 'daily', label: 'Remind me to back up my progress', def: 21,
    options: [[7, 'Every week'], [21, 'Every 3 weeks'], [0, 'Never']] },

  { id: 'theme', group: 'look', label: 'Theme', def: 'auto', quick: { auto: 'Auto' },
    options: [['light', 'Light'], ['dark', 'Dark'], ['auto', 'Like the phone']], old: (read) => read('si.theme.v1') },
  { id: 'ahead', group: 'look', label: 'Load sounds and videos ahead', def: true, device: true,
    help: 'No: less mobile data, but a short wait when you open a card.',
    options: [[true, 'Yes'], [false, 'No']] },
];

const byId = new Map(SETTINGS.map((s) => [s.id, s]));
/** The value if it is one of the options, otherwise undefined. */
export const valid = (s, v) => s.options.find(([o]) => o === v)?.[0];

// ---------------------------------------------------------------- storage
let mine = null; // what the learner chose, and entries of a newer version (kept as they are)
const raw = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
function load() {
  if (mine) return mine;
  mine = {};
  let kept = null;
  try { kept = JSON.parse(raw(KEY) || 'null'); } catch { /* damaged: start again */ }
  if (kept?.s && typeof kept.s === 'object' && !Array.isArray(kept.s)) mine = { ...kept.s };
  // Choices made before this page existed.
  for (const s of SETTINGS) {
    if (!s.old || Object.hasOwn(mine, s.id)) continue;
    const v = valid(s, s.old(raw));
    if (v !== undefined && v !== s.def) mine[s.id] = v;
  }
  return mine;
}
function store() { try { localStorage.setItem(KEY, JSON.stringify({ v: 1, s: mine })); } catch { /* private mode: for this visit only */ } }

/** The value to use now. Anything missing, damaged or withdrawn gives the default. */
export function get(id) {
  const s = byId.get(id);
  if (!s) { console.error(`unknown setting: ${id}`); return null; }
  const v = valid(s, load()[id]);
  return v === undefined ? s.def : v;
}
/** Has the learner chosen it? */
export const chosen = (id) => valid(byId.get(id), load()[id]) !== undefined;
const tell = (id) => globalThis.document?.dispatchEvent(new CustomEvent('dl:setting', { detail: { id, value: get(id) } }));
export function set(id, v) {
  const s = byId.get(id);
  if (!s || valid(s, v) === undefined) return false;
  load()[id] = v;
  store();
  tell(id);
  return true;
}
/** Everything as on the first day (consents are asked again). */
export function resetAll() {
  mine = {};
  // An explicit empty choice, so that an old version's record doesn't come back.
  for (const s of SETTINGS) if (s.old) mine[s.id] = s.def;
  store();
  for (const s of SETTINGS) tell(s.id);
}
// Changed in another tab.
globalThis.addEventListener?.('storage', (e) => { if (e.key === KEY) { mine = null; for (const s of SETTINGS) tell(s.id); } });

/** Settings of a backup file: this phone's own choices win; consents never travel. */
export function mergeSettings(here, file) {
  const s = {};
  for (const x of SETTINGS) {
    if (x.device) continue;
    const v = valid(x, file?.s?.[x.id]);
    if (v !== undefined) s[x.id] = v;
  }
  return { v: 1, s: { ...s, ...(here?.s && typeof here.s === 'object' ? here.s : {}) } };
}
/** What goes in a backup file. */
export const portable = (kept) => ({ v: 1, s: Object.fromEntries(Object.entries(kept?.s || {}).filter(([id]) => byId.has(id) && !byId.get(id).device)) });

/**
 * The other records kept on the phone. They hold progress or facts, not
 * choices; test/settings.test.mjs refuses a record that is not listed.
 */
export const RECORDS = {
  'si.settings.v1': 'the settings themselves',
  'si.review.v1': 'cards to review', 'si.grammar.v1': 'stars and records', 'si.pictures.v1': 'best scores, pictures seen',
  'si.fauxamis.v1': 'cards known', 'si.phrasal.v1': 'cards known', 'si.idioms.v1': 'cards known', 'si.verbs.v1': 'verbs known',
  'si.pron.v1': 'best scores', 'si.sounds.v1': 'map of sounds', 'si.roleplay.v1': 'stars, last kind of conversation',
  'si.terms.v1': 'stars', 'si.heart.v1': 'stars', 'si.podcasts.v1': 'favourite shows, last one played', 'si.daily.v1': 'the daily path and the level (chosen on the home page, it also moves by itself)',
  'si.recent.v1': 'last words', 'si.backup.v1': 'date of the last copy', 'si.notice': 'a message kept during a reload',
  'si.charter.v1': 'version of the charter already read',
  'si.stt.v1': 'the recogniser is downloaded', 'si.chat.v1': 'the conversation AI is downloaded',
  'si.own.login.v1': 'while the learner connects their own AI', 'si.own.v1': 'the key of the learner’s own AI: never in a backup',
  'si.theme.v1': 'old: now the setting "theme"',
};
