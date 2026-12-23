// The learner's level on the daily path. Pure functions, no DOM.
// Grammar, pictures and speaking each have a rating: 2.5 is the middle of
// level 2. Good results push it up, hard ones pull it down; crossing into
// another level starts in its middle, so it doesn't flicker.
export const SKILLS = ['grammar', 'pictures', 'say'];
export const NAMES = { 1: 'Beginner', 2: 'Intermediate', 3: 'Advanced', 4: 'Expert' };
const MAX = { grammar: 3, pictures: 4, say: 3 };
export const ROUND = 0.17; // three good (or three hard) rounds change the level
export const SENTENCE = 0.06; // one sentence said: nine, about three days
const GOOD = 0.8;
const HARD = 0.5;

const at = (n) => ({ grammar: n + 0.5, pictures: n + 0.5, say: n + 0.5 });
/** Stored settings, checked. set: the learner has chosen a level. */
export function readLevel(x) {
  const ok = x && typeof x === 'object' && x.r && typeof x.r === 'object';
  const r = at(1);
  if (ok) for (const k of SKILLS) if (Number.isFinite(x.r[k])) r[k] = Math.min(MAX[k] + 0.99, Math.max(1, x.r[k]));
  return { auto: ok ? x.auto !== false : true, set: Boolean(ok && x.set), r };
}
export const levelOf = (lv, skill) => Math.floor(lv.r[skill]);
export const choose = (lv, n) => ({ ...lv, set: true, r: at(n) });
/** The same level for the three skills, or 0. */
export const common = (lv) => { const l = SKILLS.map((s) => levelOf(lv, s)); return l.every((x) => x === l[0]) ? l[0] : 0; };

/** After a result (score 0 to 1, on work of that level): { lv, change: -1 | 0 | 1 }. */
export function adapt(lv, skill, score, level, weight = ROUND) {
  if (!lv.auto || !SKILLS.includes(skill) || !Number.isFinite(score) || !Number.isInteger(level)) return { lv, change: 0 };
  const now = levelOf(lv, skill);
  // An easy exercise done well, or a hard one missed, says nothing new.
  const dir = score >= GOOD && level >= now ? 1 : score <= HARD && level <= now ? -1 : 0;
  if (!dir) return { lv, change: 0 };
  let r = lv.r[skill] + dir * weight;
  let change = 0;
  if (r >= now + 1) { if (now < MAX[skill]) { r = now + 1.5; change = 1; } else r = now + 0.99; } else if (r < now) { if (now > 1) { r = now - 0.5; change = -1; } else r = 1; }
  return { lv: { ...lv, r: { ...lv.r, [skill]: Math.round(r * 1000) / 1000 } }, change };
}

/** The lesson of the day: new ones in order; every third day, a shaky one (1 star) again. */
export function pickLesson(units, stars, level, day) {
  const n = (u) => Number(stars[u[0]]) || 0;
  const mine = units.filter((u) => u[2] === level);
  const again = mine.find((u) => n(u) === 1);
  const fresh = mine.find((u) => !n(u));
  if (again && (day % 3 === 0 || !fresh)) return again;
  return fresh || mine.find((u) => n(u) < 3) || units.find((u) => n(u) < 3) || mine[day % mine.length];
}
/** A role-play of the level: not played yet if possible. */
export function pickScene(scenes, best, level, day) {
  const mine = scenes.filter((s) => s[3] === level);
  const left = mine.filter((s) => !best[s[0]]);
  const list = left.length ? left : mine;
  return list[day % list.length];
}
