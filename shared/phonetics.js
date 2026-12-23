// Short, concrete tips for English speakers, from a word and its sounds.
// Pure functions. Each tip: { sound, text }; app.js links sounds to lessons.
import { isAspirated } from '../lexicon.js';

export function tipsFor(word, ipaList) {
  const w = word.toLowerCase();
  const ipa = (ipaList.find(Boolean) || '').replace(/[/[\]\\.\s‿]/g, '');
  const tips = [];
  const add = (sound, text) => { if (!tips.some((t) => t.sound === sound)) tips.push({ sound, text }); };
  if (ipa) {
    if (ipa.includes('y')) add('y', 'The French “u”: say “ee”, keep your tongue there, and round your lips. Not “oo”.');
    if (/ɑ̃/.test(ipa)) add('ɑ̃', '“an / en”: mouth open, air through the nose, and no “n” at the end.');
    if (/ɔ̃/.test(ipa)) add('ɔ̃', '“on”: lips rounded and nearly closed, air through the nose, and no “n” at the end.');
    if (/ɛ̃|œ̃/.test(ipa)) add('ɛ̃', '“in / ain / un”: a smiling “a” as in “cat”, through the nose, with no “n” at the end.');
    if (/[ʁʀ]/.test(ipa)) add('ʁ', 'The French “r”: at the back of the throat, like a light gargle. The tip of the tongue stays down.');
    if (/ø/.test(ipa)) add('ø', '“eu” (deux): say “ay” and round your lips tightly.');
    if (/œ(?!̃)/.test(ipa)) add('œ', '“eu / œu” (peur): like the vowel of “bird” without the r, lips rounded.');
    if (/ɥ/.test(ipa)) add('ɥ', '“ui” (huit): start from the French “u”, not from “w”, and slide fast to “ee”.');
    if (/ɲ/.test(ipa)) add('ɲ', '“gn”: like “ny” in “canyon”.');
    if (/j$/.test(ipa) && /ill?e?s?$/.test(w)) add('j', 'The “ill” ending is a “y” sound here (fille, travail), not an “l”.');
    if (/[eo](?![̃])/.test(ipa.replace(/ɔ̃/g, ''))) add('e/o', 'Keep “é” and “o” still: no slide towards “ay-ee” or “oh-oo”.');
  }
  if (/^h/.test(w)) add('h', isAspirated(w) ? 'The “h” is silent, but it blocks the link: “le”, not “l’”, and no liaison.' : 'The “h” is silent: start straight on the vowel, and use “l’”.');
  if (ipa) {
    if (/[^aeiouyéèêëàâîïôûùü]e?s?$/.test(w) && /[dtpsxzg]s?$/.test(w) && !new RegExp({ d: '[dt]', t: 't', p: 'p', s: 's', x: '[sk]', z: '[zs]', g: '[ɡgk]' }[w.replace(/s$/, '').at(-1)] + '$' || '$^').test(ipa)) add('silent', 'The last consonant is silent. (It may come back in a liaison before a vowel.)');
    if (/tion$/.test(w)) add('tion', '“-tion” is “syon”, never “shun”.');
    if (/ent$/.test(w) && !/ɑ̃$/.test(ipa)) add('silent', 'The “-ent” of verbs is silent: “ils parlent” ends like “il parle”.');
    if (/^ch|[^s]ch/.test(w) && /ʃ/.test(ipa)) add('ch', '“ch” is “sh” (chat), without the “t” of “chat” in English.');
    if (/^j|ge|gi/.test(w) && /ʒ/.test(ipa) && !/dʒ/.test(ipa)) add('ʒ', '“j / ge” is the soft sound in “measure”, without a “d” before it.');
    if (/qu/.test(w)) add('qu', '“qu” is just “k”, with no “w”.');
  }
  return tips.slice(0, 6);
}
