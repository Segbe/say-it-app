// What the conversation partner is told, and what is done with its answers.
// Pure functions, no DOM. The scene keeps its goals and its facts (the lines
// of roleplay.json); the model only makes the reply fit what was really said.
import { judge } from './roleplay-judge.js';
import { norm, scoreSpeech } from './score.js';
import { lexiconNow } from './lexicon.js';

export const MAX_TURNS = 14;

/** Goals the learner's words fulfil, in any order; the slip to explain, if any. */
export function readTurn(scene, done, heard) {
  const met = [];
  let slip = null;
  const next = scene.turns.findIndex((t, i) => !done.has(i));
  scene.turns.forEach((t, i) => {
    if (done.has(i)) return;
    const v = judge(t, heard);
    if (v.r === 'good') met.push(i);
    else if (v.r === 'poor') {
      // Clumsy but clear counts too, with its reason.
      if (v.does) met.push(i);
      if (i === next || v.does) slip ||= { why: v.why, model: v.does ? v.model : '' };
    }
  });
  // One sentence rarely does more than two things: loose matches further on don't count.
  return { met: met.filter((i) => i <= next + 2).slice(0, 2), slip };
}

const place = (s) => (s.c === 'CA' ? 'au Québec' : 'en France');
/** Do these people say “tu” to each other? */
const tutoie = (s) => /(^|[^\p{L}])(tu|toi|ton|ta|tes|te|t’\p{L}+)(?![\p{L}])/iu.test(s.turns.map((t) => t.say).join(' '));
const sentences = (s) => s.split(/(?<=[.!?…]["']?)\s+/).filter(Boolean);

/** The question of a line, to ask it again without the whole speech. */
export const question = (line) => sentences(line).filter((x) => x.endsWith('?')).at(-1) || line;
/** The next line after a reaction: its own little opening ("Très bien.") would be one too many. */
export function follow(line) {
  const s = sentences(line);
  return s.length > 1 && s[0].split(' ').length <= 3 && !s[0].endsWith('?') ? s.slice(1).join(' ') : line;
}

// The model writes one thing only: a short reaction to what was just said.
// The examples come from other scenes, so nothing leaks into this one.
const SHOTS = [
  ['serveur', 'Une table pour deux. On ferme à vingt-trois heures.', 'Bonjour, on est deux. C’est mon anniversaire aujourd’hui !', 'Bon anniversaire ! Je vous trouve une jolie table.'],
  ['serveur', 'Une table pour deux. On ferme à vingt-trois heures.', 'Vous fermez à quelle heure ?', 'On ferme à vingt-trois heures.'],
  ['bibliothécaire', 'La carte est gratuite. On garde les livres trois semaines.', 'J’ai perdu mon livre, je suis vraiment désolé.', 'Oh, ne vous inquiétez pas, ça arrive.'],
  ['bibliothécaire', 'La carte est gratuite. On garde les livres trois semaines.', 'Vous aimez la pluie ?', 'Pas vraiment, mais c’est parfait pour lire !'],
  ['bibliothécaire', 'La carte est gratuite. On garde les livres trois semaines.', 'Pardon, vous pouvez répéter plus lentement ?', 'Bien sûr, pardon. Je répète plus lentement.'],
];
const NUMBER = 'deux|trois|quatre|cinq|six|sept|huit|neuf|dix|onze|douze|treize|quatorze|quinze|seize|vingts?|trente|quarante|cinquante|soixante|cents?|mille|lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche';
const card = (who, where, facts, before, said) => `Ton personnage : ${who}, ${where}. Ce que tu sais : ${facts}${before ? `\nTu as dit : « ${before} »` : ''}\nL’autre personne dit : « ${said} »\nTa courte réaction :`;
export function reactionMessages(scene, history) {
  const facts = scene.turns.map((t) => t.say).filter((x) => new RegExp(`\\d|(^|[^\\p{L}])(${NUMBER})(?![\\p{L}])`, 'iu').test(x)).join(' ') || 'rien de spécial.';
  return [
    { role: 'system', content: `Tu joues dans de petites scènes avec une personne anglophone qui apprend le français. Tu écris seulement la réaction de ton personnage à la dernière phrase : une seule phrase courte, gentille et naturelle, en français simple, 12 mots au plus. Tu dis « ${tutoie(scene) ? 'tu' : 'vous'} » à l’autre personne. Si elle demande quelque chose, réponds. Ne pose pas de question. N’invente ni heure, ni prix, ni nom.` },
    ...SHOTS.flatMap(([who, facts0, said, r]) => [{ role: 'user', content: card(who, 'en France', facts0, '', said) }, { role: 'assistant', content: r }]),
    { role: 'user', content: card(scene.who.toLowerCase(), place(scene), facts, history.at(-2)?.text || '', history.at(-1).text) },
  ];
}

const word = (list) => new RegExp(`(^|[^\\p{L}])(${list})(?![\\p{L}])`, 'iu');
const ENGLISH = word('the|and|you|your|is|are|with|please|thank|thanks|yes|hello|what|this|that|have');
const DOSE = /\d+\s?(mg|ml|milligrammes?|grammes?|comprimés?|cachets?|gouttes?)(?!\p{L})/iu;
// A small model sometimes misses a gender: "une croissant" is not for learners.
export const wrongGender = (t, lex = lexiconNow()) => [...t.toLowerCase().matchAll(/(?<!\p{L})(un|une|le|la|du|mon|ma|ton|ta) (\p{L}+)/gu)].some(([, a, w]) => {
  const g = lex?.get(w)?.g;
  if (g !== 'm' && g !== 'f') return false;
  if (/^(mon|ton)$/.test(a) && /^[aeiouhyéèêàâîôœ]/.test(w)) return false; // mon amie
  return (g === 'f') !== /^(une|la|ma|ta)$/.test(a);
});
/** "Un baguette", said by the learner: { why, better }, or null. Only words with one sure gender. */
export function genderSlip(said, lex = lexiconNow()) {
  for (const m of said.matchAll(/(?<!\p{L})(un|une|mon|ma|ton|ta) (\p{L}+)(?![\p{L}-])/giu)) {
    const [all, a, w] = m;
    const x = lex?.get(w.toLowerCase());
    if (!x || (x.g !== 'm' && x.g !== 'f') || x.tier > 2 || /^mort$/i.test(w) || !wrongGender(all, lex)) continue;
    const right = { un: 'une', une: 'un', mon: 'ma', ma: 'mon', ton: 'ta', ta: 'ton' }[a.toLowerCase()];
    return { why: `“${w.toLowerCase()}” is ${x.g === 'f' ? 'feminine' : 'masculine'}: “${right} ${w.toLowerCase()}”.`, better: said.slice(0, m.index) + (/^\p{Lu}/u.test(a) ? right[0].toUpperCase() + right.slice(1) : right) + said.slice(m.index + a.length) };
  }
  return null;
}
// English in the middle of a sentence. None of these is a French word.
const PLAIN = /(?<!\p{L})(the|and|you|your|with|please|thank|thanks|yes|hello|what|this|that|have|would|want|some|my|is|are|how|where|because|need|don['’]t|it['’]s|i['’]m)(?!\p{L})/giu;
const SAID = { please: 's’il vous plaît', thanks: 'merci', thank: 'merci' };
/** English words, said by the learner: { why }, or null. One may be a name or a title; two are not. */
export function englishSlip(said) {
  const w = new Set((said.match(PLAIN) || []).map((x) => x.toLowerCase()));
  const one = [...w].find((x) => SAID[x]);
  if (w.size < 2) return one ? { why: `In French: “${SAID[one]}”.` } : null;
  return { why: 'Part of your sentence is in English. Try again with simple French words, or tap “A hint”.' };
}
// Said to a question, these answer nothing.
const EMPTY = /^(d’accord|je comprends|c’est noté|très bien|merci|oui|oh|ah)\b[^!?]*(je comprends|d’accord|c’est gentil|pour l’information|merci)?\.?$/i;
const OFF = word('en tant qu’ia|une ia|modèle de langage|jeu de rôle|assistant|l’utilisateur|mon personnage');
const NUMBERS = new RegExp(`^(\\d+|${NUMBER}|demie?|quart|premier|première|midi|minuit|demain|hier|gratuite?|compris|inclus)$`);
/** The model's reaction, tidied; '' when it isn't fit to be said (the scene goes on without it). */
export function cleanReaction(scene, said, raw) {
  // The game never says a word about someone's health, whatever the learner asks.
  if (scene.group === 'Health') return '';
  let t = String(raw || '').split('\n')[0].replace(/\*[^*]*\*|\([^)]*\)|\[[^\]]*\]/g, ' ').replace(/[“”"«»*_#]/g, '').replace(/'/g, '’');
  t = t.replace(/^\s*\p{Lu}[\p{L} ]{1,24} ?:\s*/u, '').replace(/\s+/g, ' ').trim();
  // One statement ("Oui. J’adore les chats !" counts as one). Questions are the scene's job.
  const s = sentences(t);
  t = s.slice(0, s[0]?.split(' ').length <= 3 ? 2 : 1).filter((x) => /[.!]$/.test(x)).join(' ');
  const words = t.split(' ').filter(Boolean);
  if (!words.length || words.length > 18 || OFF.test(t) || ENGLISH.test(t) || DOSE.test(t) || !/^[\x20-\x7e\u00a0-\u017f€–—’]+$/.test(t)) return '';
  if (wrongGender(t) || (ASKS.test(said.trim()) && EMPTY.test(t))) return '';
  // Half-finished, or speaking for the learner.
  if (/…|\.\.\./.test(t) || !/^[\d\p{Lu}]/u.test(t) || scene.turns.some((x) => x.ok.some((o) => scoreSpeech(o, t).score >= 70))) return '';
  // “tu” or “vous”: the scene decides.
  if (tutoie(scene) ? word('vous|votre|vos').test(t) : word('tu|toi|ton|tes').test(t)) return '';
  // Nobody new: a name must come from the scene or from the learner.
  const heard = `${scene.turns.map((x) => x.say).join(' ')} ${scene.end} ${scene.who} ${said}`.toLowerCase();
  if ([...t.matchAll(/(?<![.!?] )(?<!^)(?<!\p{L})(\p{Lu}\p{Ll}+)/gu)].some(([, w]) => !heard.includes(w.toLowerCase()) && !/^(Français|Française|France|Paris|Anglais|Anglaise)$/.test(w))) return '';
  // A time, a day, a price must come from the scene or from the learner.
  // ("dix heures et quart" doesn't allow "jeudi à dix heures".)
  const known = ` ${norm(`${scene.turns.map((x) => x.say).join(' . ')} ${scene.end} ${said}`).join(' ')} `;
  const own = norm(t);
  if (own.some((w, i) => NUMBERS.test(w) && !known.includes(` ${w}${own[i + 1] ? ` ${own[i + 1]}` : ''} `))) return '';
  if (/pas intéressée?|mauvais numéro/i.test(t)) return ''; // out of the role
  if (/quelques (minutes|heures|jours|semaines)/i.test(t)) return ''; // vague where the scene is exact
  // Parroting is not a reaction.
  const a = norm(t); const b = new Set(norm(said));
  if (a.length > 3 && a.filter((w) => b.has(w)).length / a.length > 0.75) return '';
  return t;
}

const FIX = [['Je veux voir le docteur, s’il vous plaît.', 'Je voudrais voir le docteur, s’il vous plaît.'], ['Je suis anglais et j’habite à Lyon.', 'Je suis anglais et j’habite à Lyon.'], ['Je suis ici pour trois jours maintenant.', 'Je suis ici depuis trois jours.'], ['L’addition, s’il vous plaît.', 'L’addition, s’il vous plaît.'], ['Elle a beaucoup des amis.', 'Elle a beaucoup d’amis.'], ['Ça commence à quelle heure ?', 'Ça commence à quelle heure ?'], ['J’ai allé au marché.', 'Je suis allé au marché.'], ['Je cherche pour un appartement.', 'Je cherche un appartement.']];
const fixCard = (s) => `Corrige le français de cette phrase. Si elle est déjà correcte, recopie-la. N’y réponds jamais.\nPhrase : ${s}\nCorrigée :`;
export const fixMessages = (said) => [
  { role: 'system', content: 'Tu es correcteur de français. Tu écris seulement la phrase corrigée.' },
  ...FIX.flatMap(([a, b]) => [{ role: 'user', content: fixCard(a) }, { role: 'assistant', content: b }]),
  { role: 'user', content: fixCard(said) },
];
const bag = (s) => s.toLowerCase().replace(/'/g, '’').replace(/[^\p{L}’ ]/gu, ' ').split(/\s+/).filter(Boolean);
/** A correction worth showing: a small change, not another sentence. '' otherwise. */
export function cleanFix(said, raw) {
  const t = String(raw || '').split('\n')[0].replace(/[“”"«»]/g, '').replace(/'/g, '’').replace(/ ([!?:;])/g, '\u00a0$1').replace(/^Cela (?=dépend|va|fait|marche|me|te)/, 'Ça ').trim();
  const a = bag(said);
  const b = bag(t);
  if (!b.length || a.join(' ') === b.join(' ') || ENGLISH.test(t) || wrongGender(t)) return '';
  // Same sounds: the learner said it right, only the spelling differs.
  if (norm(said).length === norm(t).length && scoreSpeech(t, said).score === 100) return '';
  const left = [...a];
  let same = 0;
  for (const w of b) { const i = left.indexOf(w); if (i >= 0) { left.splice(i, 1); same++; } }
  return same >= Math.min(a.length, b.length) * 0.5 && b.length <= a.length + 4 && b.length >= a.length - 4 ? t : '';
}

/** Real distress typed or said in the middle of a game: stop playing. */
export const DISTRESS = /(me suicider|suicid\p{L}*|envie de mourir|veux mourir|voudrais mourir|en finir avec la vie|(?:vais|veux|voudrais) me tuer|me faire du mal|kill myself|end my life|want to die|hurt myself|self[- ]harm)/iu;

const ASKS = /\?|^(quel\p{L}*|comment|quand|où|qui|pourquoi|combien|est[- ]ce|c['’]est quoi|vous (avez|êtes|pouvez|aimez)|tu (as|es|peux|aimes)|pardon|désolée?)(?!\p{L})/iu;
/**
 * What the character says next, as the scene has it: { line, react }.
 * react: the model should first react to what was said (a question, something
 * off the path, or more than was needed); otherwise the line follows at once.
 * asked: how many times each line was said already (updated).
 */
export function plan(scene, done, asked, said, met) {
  const n = scene.turns.findIndex((t, i) => !done.has(i) && (asked[i] || 0) < 2);
  const react = !met || ASKS.test(said.trim()) || said.trim().split(/\s+/).length >= 14;
  if (n < 0) return { n, line: scene.end, again: false, react: react && ASKS.test(said.trim()) };
  const again = Boolean(asked[n]);
  asked[n] = (asked[n] || 0) + 1;
  return { n, line: scene.turns[n].say, again, react };
}
/** The reply: a reaction (or not), then the scene's line. */
export function compose({ line, again, react }, reaction, said = '') {
  const after = again ? question(line) : line;
  // The line says the same thing already ("Ça fait quatre euros vingt.").
  const words = new Set(norm(after));
  const own = norm(reaction || '');
  const r = own.length > 3 && own.filter((w) => words.has(w)).length / own.length > 0.6 ? '' : reaction;
  if (r) return `${r} ${again ? after : follow(line)}`;
  if (!again) return line;
  return `${react && ASKS.test(said.trim()) ? 'Je reviens à ma question.' : reaction ? '' : 'Pardon, je n’ai pas bien compris.'} ${after}`.trim();
}
