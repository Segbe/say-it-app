// The learner's progress lives on this device only (localStorage). This file
// lets them keep a copy: a small file they save or share wherever they like,
// and load again on another phone. Nothing is sent anywhere by the app.
//  • Restoring merges: for each record the best or latest of both is kept, so
//    an old file never wipes newer progress.
//  • A restored file is outside data: only known records are read, with checked
//    shapes and sizes, and it is only ever shown as text.
import { get, mergeSettings, portable } from './settings.js';
import { h } from './dom.js';
import { today } from './review.js';

export const STORES = ['si.review.v1', 'si.grammar.v1', 'si.pictures.v1', 'si.fauxamis.v1', 'si.phrasal.v1', 'si.idioms.v1', 'si.verbs.v1', 'si.pron.v1', 'si.sounds.v1', 'si.roleplay.v1', 'si.terms.v1', 'si.heart.v1', 'si.podcasts.v1', 'si.daily.v1', 'si.recent.v1', 'si.settings.v1'];
const META = 'si.backup.v1';
const MAX_BYTES = 2_000_000;
const FIRST_REMIND_DAYS = 7;

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const read = (k) => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch { return null; } };
const write = (k, v) => localStorage.setItem(k, JSON.stringify(v));

// ------------------------------------------------------------- pure parts
/** Plain data only: no odd keys, no deep or huge structures. */
export function clean(v, depth = 0) {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (typeof v === 'boolean' || v === null) return v;
  if (typeof v === 'string') return v.slice(0, 300);
  if (depth > 6) return null;
  if (Array.isArray(v)) return v.slice(0, 5000).map((x) => clean(x, depth + 1));
  if (!isObj(v)) return null;
  const out = {};
  for (const k of Object.keys(v).slice(0, 20000)) {
    if (k.length > 200 || k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
    out[k] = clean(v[k], depth + 1);
  }
  return out;
}
/** Both sides kept: highest number, union of lists and of keys. */
export function merge(a, b) {
  if (a == null) return b;
  if (b == null) return a;
  if (typeof a === 'number' && typeof b === 'number') return Math.max(a, b);
  if (typeof a === 'boolean' && typeof b === 'boolean') return a || b;
  if (Array.isArray(a) && Array.isArray(b)) return [...new Set([...a, ...b])];
  if (isObj(a) && isObj(b)) {
    const out = { ...a };
    for (const k of Object.keys(b)) out[k] = Object.hasOwn(a, k) ? merge(a[k], b[k]) : b[k];
    return out;
  }
  return a; // different kinds: trust this device
}
const card = (c) => isObj(c) && Number.isInteger(c.b) && c.b >= 0 && c.b <= 5 && Number.isInteger(c.d);
export function mergeStore(key, mine, file) {
  if (key === 'si.recent.v1') {
    const words = (Array.isArray(file) ? file : []).filter((w) => typeof w === 'string' && /^\p{L}[\p{L}'’ -]{0,47}$/u.test(w));
    return [...new Set([...(Array.isArray(mine) ? mine : []), ...words])].slice(0, 10);
  }
  if (!isObj(file)) return mine;
  if (key === 'si.settings.v1') return mergeSettings(mine, file);
  if (key === 'si.review.v1') {
    // A card seen on both sides: the one scheduled later was reviewed last.
    const items = { ...(isObj(mine?.items) ? mine.items : {}) };
    for (const [k, c] of Object.entries(isObj(file.items) ? file.items : {})) {
      if (card(c) && /^[a-z]+:/.test(k) && (!card(items[k]) || c.d > items[k].d)) items[k] = { b: c.b, d: c.d };
    }
    return { items };
  }
  if (key === 'si.daily.v1') {
    const days = (d) => (Array.isArray(d?.days) ? d.days.filter(Number.isInteger) : []);
    const same = isObj(mine) && mine.day === file.day;
    const now = same ? { ...mine, goal: merge(mine.goal, clean(file.goal)), done: merge(isObj(mine.done) ? mine.done : {}, isObj(file.done) ? file.done : {}) } : isObj(mine) && mine.day >= (file.day || 0) ? mine : { ...(mine || {}), day: Number.isInteger(file.day) ? file.day : 0, goal: Number.isInteger(file.goal) ? file.goal : 0, done: isObj(file.done) ? file.done : {} };
    const lv = isObj(mine?.lv) && (mine.lv.set || !isObj(file.lv)) ? mine.lv : isObj(file.lv) ? clean(file.lv) : null;
    return { ...now, ...(lv ? { lv } : {}), days: [...new Set([...days(mine), ...days(file)])].sort((x, y) => x - y).slice(-400) };
  }
  return merge(isObj(mine) ? mine : null, file);
}
/** Text of a backup file → { date, data }, or an Error the learner can read. */
export function parseBackup(text) {
  const no = () => new Error('This file is not a Say it copy.');
  if (text.length > MAX_BYTES) throw no();
  let f;
  try { f = JSON.parse(text); } catch { throw no(); }
  if (!isObj(f) || f.app !== 'say-it' || f.v !== 1 || !isObj(f.data)) throw no();
  const data = {};
  for (const k of STORES) if (Object.hasOwn(f.data, k)) data[k] = clean(f.data[k]);
  return { date: typeof f.date === 'string' && /^\d{4}-\d\d-\d\d/.test(f.date) ? f.date.slice(0, 10) : '', data };
}

// ------------------------------------------------------------- this device
const has = () => STORES.some((k) => !['si.recent.v1', 'si.settings.v1'].includes(k) && localStorage.getItem(k));
function makeBackup() {
  const data = {};
  for (const k of STORES) { const v = read(k); if (v !== null) data[k] = k === 'si.settings.v1' ? portable(v) : v; }
  return JSON.stringify({ app: 'say-it', v: 1, date: new Date().toISOString(), data });
}
const fileName = (ext) => {
  const d = new Date();
  return `say-it-progress-${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}.${ext}`;
};
const meta = () => { const m = read(META); return isObj(m) ? m : {}; };
const setMeta = (x) => { try { write(META, { ...meta(), ...x }); } catch { /* private mode */ } if (x.at) document.dispatchEvent(new CustomEvent('dl:copied')); };
function restore(text) {
  const { date, data } = parseBackup(text);
  for (const k of Object.keys(data)) { const v = mergeStore(k, read(k), data[k]); if (v != null) write(k, v); }
  return date;
}
/** Ask the browser not to clear this data when space runs low. */
export async function protect() {
  try { return (await navigator.storage?.persisted?.()) || (await navigator.storage?.persist?.()) || false; } catch { return false; }
}
function ago(day) {
  const n = today() - day;
  if (n <= 0) return 'today';
  if (n === 1) return 'yesterday';
  if (n < 14) return `${n} days ago`;
  if (n < 60) return `${Math.round(n / 7)} weeks ago`;
  return `${Math.round(n / 30)} months ago`;
}
/** Is it time to suggest a copy? */
export function backupDue() {
  const every = get('remind');
  if (!every || !has()) return false;
  const m = meta();
  const t = today();
  if (!Number.isInteger(m.first)) { setMeta({ first: t }); return false; }
  if (m.snooze > t) return false;
  return Number.isInteger(m.at) ? t - m.at >= every : t - m.first >= FIRST_REMIND_DAYS;
}
export const snoozeBackup = () => setMeta({ snooze: today() + 7 });
export function saveCopy() {
  const url = URL.createObjectURL(new Blob([makeBackup()], { type: 'application/json' }));
  const a = h('a', { href: url, download: fileName('json') });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
  setMeta({ at: today() });
  protect();
}

/** "Vos progrès": save, share, restore. done() is called after a restore. */
export function backupCard(done) {
  const msg = h('p', { class: 'bkmsg', role: 'status' });
  const line = h('p', { class: 'note' });
  const paint = () => { const m = meta(); line.textContent = Number.isInteger(m.at) ? `Last copy: ${ago(m.at)}.` : 'No copy yet.'; };
  const say = (text, bad = false) => { msg.textContent = text; msg.className = `bkmsg ${bad ? 'bad' : 'good'}`; };
  const save = h('button', { type: 'button', class: 'primary' }, 'Save a copy');
  save.addEventListener('click', () => { saveCopy(); paint(); say('Copy saved in your downloads.'); });

  // Phones share text files, not .json: same content, .txt name.
  const shareFile = () => new File([makeBackup()], fileName('txt'), { type: 'text/plain' });
  let canShare = false;
  try { canShare = Boolean(navigator.canShare?.({ files: [shareFile()] })); } catch { /* not supported */ }
  const share = canShare ? h('button', { type: 'button', class: 'ghost' }, 'Share… (Drive, email)') : null;
  share?.addEventListener('click', async () => {
    try { await navigator.share({ files: [shareFile()], title: 'My Say it progress' }); setMeta({ at: today() }); paint(); say('Copy shared.'); } catch (e) { if (e?.name !== 'AbortError') say('Sharing did not work. Save a copy instead.', true); }
  });

  const input = h('input', { type: 'file', accept: '.json,.txt,application/json,text/plain', hidden: true, 'aria-label': 'Copy file' });
  const load = h('button', { type: 'button', class: 'ghost' }, 'Restore');
  load.addEventListener('click', () => input.click());
  input.addEventListener('change', async () => {
    const f = input.files?.[0];
    input.value = '';
    if (!f) return;
    try {
      if (f.size > MAX_BYTES) throw new Error('This file is not a Say it copy.');
      const date = restore(await f.text());
      done(`Progress restored${date ? ` (copy of ${date.split('-').reverse().join('/')})` : ''}. Nothing newer was overwritten.`);
    } catch (e) {
      say(e?.name === 'QuotaExceededError' ? 'Not enough space on this device.' : e?.message || 'The file could not be read.', true);
    }
  });
  const safe = h('p', { class: 'note', hidden: true }, '✓ Protected storage: the browser won’t clear it to save space.');
  navigator.storage?.persisted?.().then((p) => { safe.hidden = !p; }).catch(() => {});
  paint();
  const el = h('section', { class: 'card bkcard', id: 'progress' },
    h('h2', {}, 'Your progress'),
    h('p', {}, 'It stays on this device and is never sent to us. Keep a copy to find it again on another phone.'),
    line, safe,
    h('div', { class: 'row' }, save, share, load), input, msg);
  return { el, say };
}
