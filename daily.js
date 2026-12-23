// "Aujourd'hui": about ten minutes a day, on the home page. Four steps, chosen
// from what this device already knows and at the learner's level (level.js):
// cards due, a grammar lesson, a round of pictures, three sentences to say. A day counts when the four are done.
// The workshops announce finished work with a "dl:step" event.
import { get, chosen } from './settings.js';
import { h } from './dom.js';
import { reviewCounts, today } from './review.js';
import { sayButton } from './sentences.js';
import { canRecognise } from './sayit.js';
import { loadMap, loadSounds, weakest } from './soundmap.js';
import { SKILLS, NAMES, SENTENCE, readLevel, levelOf, choose, common, adapt, pickLesson, pickScene } from './level.js';
import { backupCard, backupDue, saveCopy, snoozeBackup, protect } from './backup.js';

const STORE = 'si.daily.v1';
export const STEPS = ['review', 'grammar', 'pictures', 'say'];

// ---------------------------------------------------------- pure (tested)
/** Today's record; a new day starts from zero but keeps the past days. */
export function forDay(p, day, due) {
  const days = Array.isArray(p?.days) ? p.days.filter(Number.isInteger) : [];
  const lv = readLevel(p?.lv);
  if (p && p.day === day) return { lv, ...(p.plan && typeof p.plan === 'object' ? { plan: p.plan } : {}), day, goal: Number.isInteger(p.goal) ? p.goal : 0, done: { ...(p.done || {}) }, days };
  return { lv, day, goal: Math.min(get('dayCards'), due), done: {}, days };
}
export function isDone(p, step) {
  const n = Number(p.done[step]) || 0;
  return n >= (step === 'review' ? p.goal : step === 'say' ? get('daySay') : 1);
}
export const allDone = (p) => STEPS.every((s) => isDone(p, s));
/** Days in a row, up to today (or yesterday, if today isn't finished yet). */
export function streak(days, day) {
  const set = new Set(days);
  let d = set.has(day) ? day : day - 1;
  let n = 0;
  while (set.has(d)) { n++; d--; }
  return n;
}
/** The day's sentences, going round the whole list before repeating. */
export function pickDaily(list, day, n = get('daySay')) {
  const step = [37, 41, 43].find((s) => list.length % s) || 1;
  return Array.from({ length: Math.min(n, list.length) }, (_, i) => list[((day * n + i) * step) % list.length]);
}

// ---------------------------------------------------------------- storage
function load() {
  let p = null;
  try { p = JSON.parse(localStorage.getItem(STORE) || 'null'); } catch { /* start again */ }
  return forDay(p, today(), reviewCounts().due);
}
const save = (p) => { try { localStorage.setItem(STORE, JSON.stringify(p)); } catch { /* private mode */ } };

/** The home page is shown again: today's numbers may have changed. */
export const refreshDaily = () => repaint();

let nav = () => {};
let repaint = () => {};
let bank = null; // daily.json: lessons, sentences and scenes by level
let banking = null;
function loadBank() {
  banking ||= fetch('daily.json').then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json(); }).then((d) => { bank = d; return d; }).catch((e) => { banking = null; throw e; });
  return banking;
}
const stored = (k, f) => { try { const x = JSON.parse(localStorage.getItem(k) || '{}')?.[f]; return x && typeof x === 'object' ? x : {}; } catch { return {}; } };
/** Today's lesson: the same all day, unless the level changes before it's done. */
function lessonOf(p) {
  if (!bank) return null;
  const level = levelOf(p.lv, 'grammar');
  const kept = p.plan && bank.units.find((u) => u[0] === p.plan.id);
  if (kept && (p.plan.l === level || isDone(p, 'grammar'))) return kept;
  const u = pickLesson(bank.units, stored('si.grammar.v1', 'stars'), level, p.day);
  p.plan = { id: u[0], l: level };
  return u;
}
/** The weakest sounds take turns, one a day; { sound, list } or null. */
async function soundOfDay() {
  const map = loadMap().s;
  const ids = weakest(map, Object.keys(map)).slice(0, 3);
  if (!ids.length) return null;
  const s = (await loadSounds()).byId.get(ids[today() % ids.length]);
  return s ? { title: s.title, list: s.say } : null;
}
const lvl = (p, s) => NAMES[levelOf(p.lv, s)];
const TEXT = {
  review: (p) => (p.goal ? [`Review ${p.goal} card${p.goal > 1 ? 's' : ''}`, 'Your mistakes, at the right time'] : ['Reviews', 'Nothing to review today']),
  grammar: (p) => { const u = lessonOf(p); return u ? [u[1], `Grammar · ${NAMES[u[2]]}`] : ['A grammar lesson', `${lvl(p, 'grammar')} · one minute, then a game`]; },
  pictures: (p) => [`${{ 5: 'Five', 10: 'Ten', 15: 'Fifteen', 20: 'Twenty' }[get('round')]} pictures to name`, `${lvl(p, 'pictures')} · What is this called?`],
  say: (p) => [{ 1: 'One sentence to say', 3: 'Three sentences to say', 5: 'Five sentences to say', 10: 'Ten sentences to say' }[get('daySay')], `${lvl(p, 'say')} · listen, then your turn`],
};
const SKILL = { grammar: 'Grammar', pictures: 'Vocabulary', say: 'Speaking' };
const SUB = { review: 'revisions', grammar: 'grammar', pictures: 'pictures' };

/** Move a skill up or down after a result; the news for the learner, or ''. */
function learnFrom(p, skill, { score, level }, weight) {
  const x = adapt(p.lv, skill, score, level, weight);
  p.lv = x.lv;
  if (!x.change) return '';
  const name = NAMES[levelOf(p.lv, skill)];
  return x.change > 0 ? `${SKILL[skill]}: you move up to ${name} ↑ ` : `${SKILL[skill]}: let’s strengthen ${name}. `;
}

/** Count work done; tell the learner what comes next. */
function mark(step, n = 1, result = {}, weight = undefined) {
  if (!STEPS.includes(step)) return;
  const p = load();
  const before = isDone(p, step);
  const full = allDone(p);
  p.done[step] = Math.min(99, (Number(p.done[step]) || 0) + n);
  const news = learnFrom(p, step, result, weight);
  if (allDone(p) && !p.days.includes(p.day)) p.days = [...p.days, p.day].slice(-400);
  save(p);
  protect();
  repaint();
  const fresh = !before && isDone(p, step) && !full;
  if (fresh || news) toast(p, news, fresh);
}

function toast(p, news = '', fresh = true) {
  document.querySelector('.daytoast')?.remove();
  const next = fresh ? STEPS.find((s) => !isDone(p, s)) : null;
  const n = streak(p.days, p.day);
  const close = h('button', { type: 'button', class: 'dtx', 'aria-label': 'Close' }, '×');
  const text = !fresh ? h('span', {}, h('b', {}, news)) : next ? h('span', {}, h('b', {}, news || 'Step done ✓ '), `Next: ${TEXT[next](p)[0]}`) : h('span', {}, h('b', {}, 'Day complete! '), news, n > 1 ? `🔥 ${n} days in a row` : 'See you tomorrow?');
  const el = h('div', { class: 'daytoast', role: 'status' }, text, next ? h('button', { type: 'button', class: 'dtgo', onclick: () => { el.remove(); open(next); } }, 'Continue →') : null, close);
  close.addEventListener('click', () => el.remove());
  document.body.append(el);
  setTimeout(() => el.remove(), 12000);
}

let sayOpen = false;
function open(step) {
  if (step === 'say') {
    sayOpen = true;
    nav(null);
    document.querySelector('.dsay')?.scrollIntoView({ block: 'center' });
    return;
  }
  const p = load();
  const l = step === 'grammar' ? lessonOf(p)?.[0] : step === 'pictures' ? String(levelOf(p.lv, 'pictures')) : null;
  save(p);
  if (l) document.dispatchEvent(new CustomEvent('dl:lesson', { detail: { sub: SUB[step], id: l } })); else nav(SUB[step]);
}

/** The day's sentences, at the level; one of them works on the learner's weakest sound. */
function sayPanel(level) {
  const box = h('div', { class: 'dsay' }, h('p', { class: 'note' }, 'Loading…'));
  Promise.all([soundOfDay().catch(() => null), loadBank()]).then(([sod, d]) => {
    const list = pickDaily(d.say[level], today()).map((s) => ({ s, level }));
    if (sod && list.length > 1) list[list.length - 1] = { s: pickDaily(sod.list, today(), 1)[0], why: `For you: ${sod.title.charAt(0).toLowerCase()}${sod.title.slice(1)}` };
    const spoken = new Set();
    const scene = pickScene(d.scenes, stored('si.roleplay.v1', 'best'), level, today());
    box.replaceChildren(...list.map((x) => {
      const did = h('button', { type: 'button', class: 'link-btn', hidden: canRecognise() }, 'I said it ✓');
      const row = h('div', { class: 'dsent' }, h('span', { class: 'dtick', 'aria-hidden': 'true' }), h('div', {}, x.why ? h('p', { class: 'note dwhy' }, x.why) : null, h('p', { lang: 'fr' }, x.s), h('div', { class: 'row' }, sayButton(x.s), did)));
      // The first try is the one that says something about the level.
      const ok = (e) => {
        if (spoken.has(x.s)) return;
        spoken.add(x.s);
        row.classList.add('done');
        did.hidden = true;
        const score = e?.detail?.score;
        mark('say', 1, x.level && Number.isFinite(score) ? { score: score / 100, level: x.level } : {}, SENTENCE);
      };
      row.addEventListener('dl:said', ok);
      row.addEventListener('dl:sayfail', () => { if (!spoken.has(x.s)) did.hidden = false; });
      did.addEventListener('click', () => ok());
      return row;
    }), h('div', { class: 'dalt' }, h('span', { class: 'note' }, 'Or a conversation: '), h('button', { type: 'button', class: 'link-btn', onclick: () => document.dispatchEvent(new CustomEvent('dl:lesson', { detail: { sub: 'roleplay', id: scene[0] } })) }, `${scene[2]} ${scene[1]} →`)));
  }).catch(() => { box.replaceChildren(h('p', { class: 'note' }, 'The sentences could not be loaded. Try again later.')); });
  return box;
}

/** Choose a level; let it follow the results or not. */
let levelOpen = false;
function levelPanel(p, change) {
  const same = common(p.lv);
  const auto = h('input', { type: 'checkbox', id: 'lvauto' });
  auto.checked = p.lv.auto;
  auto.addEventListener('change', () => change((lv) => ({ ...lv, set: true, auto: auto.checked })));
  return h('div', { class: 'dlevel' },
    p.lv.set ? null : h('p', { class: 'dlq' }, 'What is your level?'),
    h('div', { class: 'segs', role: 'group', 'aria-label': 'Level' }, [1, 2, 3].map((n) => {
      const b = h('button', { type: 'button', class: 'seg', 'data-n': String(n), onclick: () => change((lv) => choose(lv, n)) }, NAMES[n]);
      b.setAttribute('aria-pressed', String(p.lv.set && same === n));
      return b;
    })),
    h('label', { class: 'dlauto' }, auto, h('span', {}, h('strong', {}, 'Adapts to my results'), h('small', {}, p.lv.auto ? 'Three good rounds: it goes up. Three hard ones: it gets easier.' : 'The level stays the one you chose.'))),
    p.lv.set ? h('p', { class: 'note' }, SKILLS.map((s) => `${SKILL[s]}: ${lvl(p, s)}`).join(' · ')) : null);
}

/** The home page block: today's path, then (elsewhere on the page) the backup card. */
export function dailyCard() {
  const el = h('section', { class: 'card daycard' });
  const bar = h('span', { class: 'dfill' });
  const headline = h('div', { class: 'dhead' });
  const level = h('div', {});
  const steps = h('ol', { class: 'dsteps' });
  const foot = h('div', {});
  let panel = null;
  let panelLevel = 0;
  let panelSay = 0;
  const change = (fn) => {
    const p = load();
    const focus = document.activeElement?.dataset?.n || document.activeElement?.id;
    const first = !p.lv.set;
    p.lv = fn(p.lv);
    if (first) levelOpen = true;
    save(p);
    paint();
    (level.querySelector(`[data-n="${focus}"]`) || level.querySelector('#lvauto'))?.focus({ preventScroll: true });
  };
  const paint = () => {
    const p = load();
    lessonOf(p);
    save(p);
    const k = STEPS.filter((s) => isDone(p, s)).length;
    const n = streak(p.days, p.day);
    const next = STEPS.find((s) => !isDone(p, s));
    const week = Array.from({ length: 7 }, (_, i) => p.day - 6 + i);
    headline.replaceChildren(
      h('div', {}, h('h2', {}, next ? (['round', 'daySay', 'dayCards'].some(chosen) ? 'Today' : 'Today · 10 minutes') : 'Bravo, day complete!'),
        h('p', {}, n ? `🔥 ${n} day${n > 1 ? 's' : ''} in a row` : 'Four small steps. Start your streak!')),
      h('div', { class: 'dweek', role: 'img', 'aria-label': `${week.filter((d) => p.days.includes(d)).length} complete days out of the last 7` },
        week.map((d) => h('span', { class: `${p.days.includes(d) ? 'on' : ''}${d === p.day ? ' now' : ''}` }, 'TFSSMTW'[((d % 7) + 7) % 7]))));
    const same = common(p.lv);
    const shown = levelOpen || !p.lv.set;
    const lb = h('button', { type: 'button', class: 'dlbtn', 'aria-expanded': String(shown), onclick: () => { levelOpen = !levelOpen; paint(); level.querySelector('.dlbtn')?.focus({ preventScroll: true }); } },
      h('span', {}, 'Level: ', h('b', {}, same ? NAMES[same] : 'custom'), p.lv.auto ? ' · adapts' : ''), h('span', { 'aria-hidden': 'true' }, shown ? '▴' : '▾'));
    level.replaceChildren(...[p.lv.set ? lb : null, shown ? levelPanel(p, change) : null].filter(Boolean));
    bar.style.width = `${k * 25}%`;
    steps.replaceChildren(...STEPS.map((s) => {
      const [title, sub] = TEXT[s](p);
      const ok = isDone(p, s);
      const c = Number(p.done[s]) || 0;
      const part = !ok && c && s !== 'grammar' && s !== 'pictures' ? ` · ${c} / ${s === 'say' ? get('daySay') : p.goal}` : '';
      const b = h('button', { type: 'button', class: `dstep${ok ? ' done' : ''}${s === next ? ' next' : ''}` },
        h('span', { class: 'dtick', 'aria-hidden': 'true' }), h('span', {}, h('strong', {}, title), h('small', {}, sub + part)), h('span', { class: 'sr' }, ok ? 'done' : 'to do'), h('span', { class: 'dgo', 'aria-hidden': 'true' }, ok ? '' : s === next ? 'Start' : '→'));
      b.addEventListener('click', () => { if (s === 'say') { sayOpen = !sayOpen; paint(); } else open(s); });
      const li = h('li', {}, b);
      if (s === 'say') { const l = levelOf(p.lv, 'say'); if (sayOpen) { if (!panel || (panelLevel !== l && !c) || panelSay !== get('daySay')) { panel = sayPanel(l); panelLevel = l; panelSay = get('daySay'); } li.append(panel); } else panel = null; b.setAttribute('aria-expanded', String(sayOpen)); }
      return li;
    }));
    foot.replaceChildren(...(backupDue() ? [h('div', { class: 'dremind' }, h('p', {}, 'Your progress has no recent copy. One small file keeps it safe.'),
      h('div', { class: 'row' },
        h('button', { type: 'button', class: 'ghost small', onclick: () => { saveCopy(); paint(); } }, 'Save a copy'),
        h('button', { type: 'button', class: 'link-btn', onclick: () => { snoozeBackup(); paint(); } }, 'Later')))] : []));
  };
  repaint = () => { if (el.isConnected) paint(); };
  el.append(headline, h('div', { class: 'dbar' }, bar), level, steps, foot);
  paint();
  if (!bank) loadBank().then(() => repaint()).catch(() => { /* the step stays general */ });
  return el;
}

let notice = '';
/** The "Vos progrès" card; after a restore the page starts again with the merged data. */
export function progressCard() {
  const { el, say } = backupCard((text) => { try { sessionStorage.setItem('si.notice', text); } catch { /* fine */ } location.reload(); });
  try { notice ||= sessionStorage.getItem('si.notice') || ''; sessionStorage.removeItem('si.notice'); } catch { /* fine */ }
  if (notice) {
    say(notice);
    notice = '';
    requestAnimationFrame(() => el.scrollIntoView({ block: 'center' }));
  }
  return el;
}

/** The settings page sends here to choose a level. */
export function openLevel() {
  levelOpen = true;
  nav(null);
  repaint();
  document.querySelector('.dlevel')?.scrollIntoView({ block: 'center' });
}

/** app.js gives the way to a workshop (nav('grammar')) or home (nav(null)). */
export function initDaily(goTo) {
  nav = goTo;
  document.addEventListener('dl:step', (e) => mark(e.detail?.step, e.detail?.n || 1, e.detail || {}));
  document.addEventListener('dl:copied', () => repaint());
  document.addEventListener('visibilitychange', () => { if (!document.hidden) repaint(); });
}
