// Which sound went wrong? Pure functions, no DOM.
//
// The recogniser only gives back words. When it writes "dessous" for
// "dessus", comparing how the two words are pronounced (Lexique 3) shows that
// "u" became "ou". Only clear, known mix-ups are reported: if the word heard
// is too far from the target, nothing is said rather than guess.
//
// A pronunciation is a string with one character per sound (see lexicon.js):
// y = u, u = ou, 2/9 = eu, ° = mute e, @ = an, § = on, 5 = in, 1 = un.
const VOWELS = new Set('aAeEiouOy293°@§51');
const isV = (c) => VOWELS.has(c);

// right sound → what is heard instead → [lesson, name of what was heard]
const SUB = {
  y: { u: ['u', '“ou”'], i: ['u', '“i”'] },
  u: { y: ['ou', '“u”'], o: ['ou', '“o”'] },
  2: { u: ['eu', '“ou”'], o: ['eu', '“o”'], y: ['eu', '“u”'], O: ['eu', '“o”'] },
  9: { u: ['oe', '“ou”'], o: ['oe', '“o”'], O: ['oe', '“o”'], y: ['oe', '“u”'], E: ['oe', '“è”'] },
  '°': { e: ['me', '“é”'], E: ['me', '“è”'], a: ['me', '“a”'] },
  e: { '°': ['me', '“e”'], E: ['e', '“è”'], i: ['e', '“i”'] },
  E: { e: ['e', '“é”'], i: ['e', '“i”'], a: ['e', '“a”'], 5: ['oral', 'a nasal vowel'] },
  o: { O: ['o', 'an open “o”'], u: ['o', '“ou”'], '§': ['oral', 'a nasal vowel'] },
  O: { o: ['o', 'a closed “o”'], '§': ['oral', 'a nasal vowel'] },
  a: { '@': ['oral', 'a nasal vowel'] },
  '@': { '§': ['an', '“on”'], 5: ['an', '“in”'], a: ['oral', 'a plain “a”'] },
  '§': { '@': ['on', '“an”'], 5: ['on', '“in”'], o: ['oral', 'a plain “o”'], O: ['oral', 'a plain “o”'] },
  5: { '@': ['in', '“an”'], '§': ['in', '“on”'], E: ['oral', 'a plain “è”'], a: ['oral', 'a plain “a”'] },
  R: { l: ['r', '“l”'], w: ['r', '“w”'], g: ['r', '“g”'] },
  j: { l: ['j', '“l”'], Z: ['j', '“j”'] },
  8: { w: ['ui', '“w”'], y: ['ui', '“u”'], u: ['ui', '“ou”'] },
  N: { n: ['gn', '“n”'], g: ['gn', '“g”'] },
  s: { z: ['sz', '“z”'] }, z: { s: ['sz', '“s”'] },
};
SUB['1'] = { ...SUB['5'], y: ['oral', 'a plain “u”'] };
SUB['5'].i = ['oral', 'a plain “i”'];
SUB['3'] = SUB['°'];
const VOICE = { p: 'b', t: 'd', k: 'g', b: 'p', d: 't', g: 'k' };

/** Cheapest way to turn a into b: list of [i, from, to] ('' = missing/added). */
export function edits(a, b) {
  const cost = (x, y) => (x === y ? 0 : SUB[x]?.[y] || VOICE[x] === y ? 0.7 : isV(x) === isV(y) ? 1 : 1.8);
  const n = a.length;
  const m = b.length;
  const d = Array.from({ length: n + 1 }, (_, i) => Array.from({ length: m + 1 }, (_, j) => (i ? (j ? 0 : i) : j)));
  for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost(a[i - 1], b[j - 1]));
  const out = [];
  let i = n;
  let j = m;
  while (i || j) {
    if (i && j && Math.abs(d[i][j] - d[i - 1][j - 1] - cost(a[i - 1], b[j - 1])) < 1e-9) {
      if (a[i - 1] !== b[j - 1]) out.push([i - 1, a[i - 1], b[j - 1]]);
      i--; j--;
    } else if (i && Math.abs(d[i][j] - d[i - 1][j] - 1) < 1e-9) { out.push([i - 1, a[i - 1], '']); i--; } else { out.push([i, '', b[j - 1]]); j--; }
  }
  return out.reverse();
}

/** The mix-ups between a word and what was heard: [{ sound, heard }]. */
export function confusions(a, b) {
  if (!a || !b || a === b) return [];
  a = a.replace(/3/g, '°');
  b = b.replace(/3/g, '°');
  const all = edits(a, b);
  // Too different: another word altogether, not a sound to blame.
  if (all.length > 2) return [];
  let known = 0;
  const out = [];
  const add = (sound, heard) => { if (!out.some((x) => x.sound === sound)) out.push({ sound, heard }); };
  let nasal = false;
  for (const [i, x, y] of all) {
    if (x && y) {
      if (SUB[x]?.[y]) { const [s, h] = SUB[x][y]; add(s, h); known++; nasal ||= s === 'oral'; } else if (VOICE[x] === y) { add('ptk', `“${y}”`); known++; }
    } else if (/[nmN]/.test(x || y) && (nasal || /[@§51]/.test(a) !== /[@§51]/.test(b))) {
      add('oral', y ? 'a vowel plus “n”' : 'a nasal vowel'); known++;
    } else if (x && i >= a.length - 1 && !isV(x)) { add('silent', 'the word without its last sound'); known++; } else if (y && i >= a.length && !isV(y)) { add('silent', 'an extra consonant at the end'); known++; }
  }
  // Two differences in a short word: only when both are typical mix-ups.
  return all.length > Math.max(1, a.length / 2) && known < all.length ? [] : out;
}

/** Lessons whose sound is in this word (what a well-said word is evidence of). */
export function soundsIn(p) {
  const s = [];
  const test = [['u', /y/], ['ou', /u/], ['eu', /2/], ['oe', /9/], ['me', /°/], ['e', /[eE]/], ['o', /[oO]/], ['an', /@/], ['on', /§/], ['in', /[51]/], ['r', /R/], ['ptk', /^[ptk]/], ['j', /[iaeE9u]j/], ['ui', /8/], ['gn', /N/], ['sz', /[sz]/], ['oral', /[@§51]|[aEO][nm]$/]];
  for (const [id, re] of test) if (re.test(p)) s.push(id);
  return s;
}

/**
 * words: scoreSpeech(...).words; pron(word) → pronunciation or ''.
 * → { wrong: [{ sound, word, heard, as }], right: [sound, …] }
 */
export function diagnose(words, pron) {
  const wrong = [];
  const right = new Set();
  for (const x of words) {
    const a = pron(x.w);
    if (!a || !x.heard) continue;
    if (x.credit >= 1) { for (const s of soundsIn(a)) right.add(s); continue; }
    if (x.heard.includes(' ')) continue;
    for (const c of confusions(a, pron(x.heard))) wrong.push({ sound: c.sound, word: x.w, heard: x.heard, as: c.heard });
  }
  for (const w of wrong) right.delete(w.sound);
  return { wrong, right: [...right] };
}
// ------------------------------------------------------------ mastery
/** One more observation (0–1) of weight w; starts undecided. */
export function learn(rec, value, w) {
  const m = Number.isFinite(rec?.m) ? rec.m : 0.5;
  return { m: Math.round((m + (value - m) * w) * 1000) / 1000, n: Math.min(999, (rec?.n || 0) + 1) };
}
/** 'new' | 'weak' | 'mid' | 'good' from the ear and the mouth. */
export function level(rec) {
  const parts = [rec?.ear, rec?.say].filter((x) => x && x.n >= 2);
  if (!parts.length) return 'new';
  const m = Math.min(...parts.map((x) => x.m));
  return m < 0.5 ? 'weak' : m < 0.78 || parts.length < 2 ? 'mid' : 'good';
}
/** Weakest practised sounds first (never the solid ones). */
export function weakest(map, ids) {
  const low = (r) => Math.min(...[r?.ear, r?.say].filter((x) => x && x.n >= 2).map((x) => x.m));
  return ids.filter((id) => ['weak', 'mid'].includes(level(map[id]))).sort((a, b) => low(map[a]) - low(map[b]));
}
