// How close is what the learner said (as heard by the speech recogniser) to
// the target word or sentence? Pure functions, no DOM: used by "Say it"
// (sayit.js), the dictation (speech.js) and the tests.
//
// The recogniser writes what it understood, so a word said well comes back
// spelt right… or as one of its homophones, and French has many: "parle",
// "parles" and "parlent" are one sound. Words are therefore compared by their
// pronunciation (Lexique 3, see lexicon.js) as well as by their spelling:
//  • same sounds = right: "vert" for "verre", "ils parlent" for "il parle";
//  • "je sais pas" = "je ne sais pas", "chais pas" = "je sais pas";
//  • "6" = "six", "8h30" = "huit heures trente", "10 %" = "dix pour cent";
//  • a near miss gets part of the credit: "dessous" for "dessus".
import { pronOf, fold } from './lexicon.js';

const LONG = [
  [/\b(?:chais|ch'sais|chui sais|j'sais)\b/g, 'je sais'], [/\b(?:chuis|j'suis|chui)\b/g, 'je suis'], [/\bj'peux\b/g, 'je peux'],
  [/(^|[^\p{L}'])t'as(?![\p{L}])/gu, '$1tu as'], [/(^|[^\p{L}'])t'es(?![\p{L}])/gu, '$1tu es'], [/(^|[^\p{L}'])t'avais(?![\p{L}])/gu, '$1tu avais'],
  [/(^|(?<!il)(?<!n') )y a\b/g, '$1il y a'], [/\bouais\b/g, 'oui'], [/\bok\b/g, "d'accord"], [/\b(?:m|mr)\. /g, 'monsieur '], [/\bmme\b/g, 'madame'],
];

const UNITS = ['zéro', 'un', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf', 'dix', 'onze', 'douze', 'treize', 'quatorze', 'quinze', 'seize', 'dix-sept', 'dix-huit', 'dix-neuf'];
const TENS = { 20: 'vingt', 30: 'trente', 40: 'quarante', 50: 'cinquante', 60: 'soixante' };
/** 0–999,999 in words (71 → "soixante et onze", 95 → "quatre-vingt-quinze"). */
export function numberWords(n) {
  if (!Number.isInteger(n) || n < 0 || n > 999999) return String(n);
  if (n < 20) return UNITS[n];
  if (n < 70) { const t = Math.floor(n / 10) * 10; const u = n % 10; return !u ? TENS[t] : u === 1 ? `${TENS[t]} et un` : `${TENS[t]}-${UNITS[u]}`; }
  if (n < 80) return n === 71 ? 'soixante et onze' : `soixante-${UNITS[n - 60]}`;
  if (n === 80) return 'quatre-vingts';
  if (n < 100) return `quatre-vingt-${UNITS[n - 80]}`;
  if (n < 1000) { const h = Math.floor(n / 100); const r = n % 100; return `${h > 1 ? `${UNITS[h]} ` : ''}cent${h > 1 && !r ? 's' : ''}${r ? ` ${numberWords(r)}` : ''}`; }
  const k = Math.floor(n / 1000);
  const r = n % 1000;
  return `${k > 1 ? `${numberWords(k).replace(/s$/, (m, i, s) => (/vingts$|cents$/.test(s) ? '' : m))} ` : ''}mille${r ? ` ${numberWords(r)}` : ''}`;
}

/** Words in a comparable form: lower case, no punctuation, digits spelt out. "c'est" stays one word. */
export function norm(s) {
  let t = ` ${String(s).toLowerCase().replace(/[’‘`´]/g, "'").replace(/[\u00a0\u202f]/g, ' ')
    .replace(/(\d) (\d{3})\b/g, '$1$2')
    .replace(/\b(\d{1,2}) ?h(?:eures?)? ?(\d{2})?\b/g, (m, h, min) => ` ${h === '1' ? 'une' : numberWords(Number(h))} heure${h === '1' || h === '0' ? '' : 's'}${min && min !== '00' ? ` ${numberWords(Number(min))}` : ''} `)
    .replace(/(\d+)[.,](\d+) ?€/g, '$1 euros $2').replace(/(\d+) ?€/g, '$1 euros').replace(/(\d+) ?%/g, '$1 pour cent')
    .replace(/(\d+)[.,](\d+)/g, '$1 virgule $2').replace(/\b1er\b/g, 'premier').replace(/(\d+)(?:e|ème)\b/g, (m, d) => ordinal(Number(d)))
    .replace(/\d+/g, (d) => ` ${numberWords(Number(d))} `)
    .replace(/[^\p{L}' -]+/gu, ' ').replace(/-/g, ' ')} `;
  for (const [re, by] of LONG) t = t.replace(re, by);
  return t.replace(/' /g, "'").split(/\s+/).map((w) => w.replace(/^'+|'+$/g, (m) => (m === "'" && w.endsWith("'") && w.length < 4 ? m : ''))).filter((w) => w && w !== "'");
}
const ordinal = (n) => ({ 5: 'cinquième', 9: 'neuvième' }[n] || (n < 1000 && n > 1 ? `${numberWords(n).replace(/e$/, '')}ième` : String(n)));

// Sounds that no listener would hold against the learner: é/è, open or closed
// o and eu, un/in, both "a", and the coming and going of the mute e.
const loose = (p) => p.replace(/E/g, 'e').replace(/O/g, 'o').replace(/[93°]/g, '2').replace(/1/g, '5').replace(/A/g, 'a');
const cache = new Map();
/** Loose sounds of a word, or '' when the lexicon doesn't know it. */
const soundsOf = (w) => { if (!cache.has(w)) { const p = pronOf(w); if (!p) return ''; cache.set(w, loose(p)); } return cache.get(w); };

const sounds = (a, b) => {
  if (a === b) return true;
  const x = soundsOf(a);
  const y = soundsOf(b);
  return x && y ? x === y : fold(a) === fold(b);
};

function lev(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  }
  return d[a.length][b.length];
}
/** 0..1: how close two words are (1 = same word or homophone). */
export function wordCredit(target, heard) {
  if (sounds(target, heard)) return 1;
  const x = soundsOf(target);
  const y = soundsOf(heard);
  const [a, b] = x && y ? [x, y] : [fold(target), fold(heard)];
  const close = 1 - lev(a, b) / Math.max(a.length, b.length, 1);
  // A different word is never full marks: at most 0.7, nothing below 0.35 closeness.
  return close < 0.35 ? 0 : Math.round(close * 0.7 * 100) / 100;
}

/** Credit for a target word heard as k words in a row ("maintenant" → "main tenant"). */
function joined(word, hw, j, k) {
  if (word.length < 5) return 0;
  const parts = hw.slice(j, j + k);
  const x = soundsOf(word);
  const y = parts.map(soundsOf);
  if (x && y.every(Boolean)) { const s = y.join(''); if (s === x) return 0.95; const c = 1 - lev(x, s) / Math.max(x.length, s.length); return c < 0.35 ? 0 : Math.round(c * 0.63 * 100) / 100; }
  return Math.round(wordCredit(word, parts.join('')) * 0.9 * 100) / 100;
}

// Spoken French drops "ne": it counts neither for nor against the learner.
const noNe = (ws) => ws.filter((w) => w !== 'ne' && w !== "n'").map((w) => w.replace(/^n'(?=\p{L})/u, ''));

/**
 * Align the heard words with the target words (weighted edit distance) and
 * score them. Returns { score 0–100, words: [{ w, heard, credit }], extra }.
 */
export function scoreSpeech(target, heardText) {
  const t = noNe(norm(target));
  const hw = noNe(norm(heardText));
  if (!t.length) return { score: 0, words: [], extra: hw.length };
  // The same string of sounds cut differently ("il est là" / "il est las",
  // "l'ami" / "la mie") is simply right.
  const all = (ws) => { const ps = ws.map(soundsOf); return ps.every(Boolean) ? ps.join('') : ''; };
  const whole = all(t);
  if (whole && whole === all(hw)) return { score: 100, words: t.map((w, i) => ({ w, heard: hw.length === t.length ? hw[i] : w, credit: 1 })), extra: 0 };
  // cost[i][j]: best cost aligning t[i..] with hw[j..]
  const n = t.length;
  const m = hw.length;
  const cost = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
  const MISS = 1;
  const EXTRA = 0.35;
  for (let i = n; i >= 0; i--) {
    for (let j = m; j >= 0; j--) {
      if (i === n && j === m) continue;
      let best = Infinity;
      if (i < n) best = Math.min(best, MISS + cost[i + 1][j]);
      if (j < m) best = Math.min(best, EXTRA + cost[i][j + 1]);
      if (i < n && j < m) best = Math.min(best, 1 - wordCredit(t[i], hw[j]) + cost[i + 1][j + 1]);
      for (let k = 2; k <= 3 && i < n && j + k <= m; k++) best = Math.min(best, 1 - joined(t[i], hw, j, k) + cost[i + 1][j + k]);
      cost[i][j] = best;
    }
  }
  // Walk the cheapest path again to say what happened to each target word.
  const words = [];
  let extra = 0;
  const eq = (x, y) => Math.abs(x - y) < 1e-9;
  let i = 0;
  let j = 0;
  while (i < n || j < m) {
    const here = cost[i][j];
    if (i < n && j < m && eq(here, 1 - wordCredit(t[i], hw[j]) + cost[i + 1][j + 1])) {
      words.push({ w: t[i], heard: hw[j], credit: wordCredit(t[i], hw[j]) });
      i += 1; j += 1;
      continue;
    }
    const k = [2, 3].find((x) => i < n && j + x <= m && eq(here, 1 - joined(t[i], hw, j, x) + cost[i + 1][j + x]));
    if (k) {
      words.push({ w: t[i], heard: hw.slice(j, j + k).join(' '), credit: joined(t[i], hw, j, k) });
      i += 1; j += k;
    } else if (i < n && eq(here, MISS + cost[i + 1][j])) {
      words.push({ w: t[i], heard: null, credit: 0 });
      i += 1;
    } else {
      extra += 1;
      j += 1;
    }
  }
  const got = words.reduce((s, x) => s + x.credit, 0);
  const raw = (got - extra * 0.25) / n;
  return { score: Math.max(0, Math.min(100, Math.round(raw * 100))), words, extra };
}

/** The short word shown in the button. */
export function verdict(score) {
  if (score >= 90) return 'Excellent';
  if (score >= 75) return 'Great';
  if (score >= 60) return 'Good';
  if (score >= 40) return 'Almost';
  return 'Retry';
}
