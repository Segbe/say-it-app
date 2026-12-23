// Did the learner's answer do the job? Pure functions, no DOM.
// A free answer is fine: it counts when it holds one word of each needed group
// ("café|crème" and "voudrais|plaît"), or is close to a model answer. A known
// poor answer ("Je veux un café") is recognised first, with its reason.
import { norm, scoreSpeech } from './score.js';

// Slips that are never right, whatever the scene. true: its “je suis” says
// nothing about who they are, so it can't reach a goal ("Say what you do").
const SLIPS = [
  [/\bje suis (\S+ ){0,2}(ans|faim|soif|chaud|froid|peur|sommeil)\b/, 'Age, hunger, heat, cold and fear take “avoir”: “j’ai trente ans”, “j’ai faim”.', true],
  [/\bje suis ((très|trop|vraiment|si|tellement) )?(excité|excitée|pleine|plein)\b(?! (de|d'))/, 'Careful: “je suis excité” sounds sexual and “je suis plein” means drunk. Say “j’ai hâte” or “je n’ai plus faim”.', true],
  [/\bj'ai (allé|venu|arrivé|parti|né|resté|tombé|descendu à|entré|sorti hier)/, 'Verbs of movement make the past with “être”: “je suis allé(e)”, “je suis arrivé(e)”.'],
  [/\bpour (deux|trois|quatre|cinq|six|sept|huit|neuf|dix|plusieurs) (ans|mois|semaines|jours|heures)\b.*\b(j'habite|je travaille|j'apprends)|\b(j'habite|je travaille|j'apprends).*\bpour (deux|trois|quatre|cinq|six|sept|huit|neuf|dix|plusieurs) (ans|mois|semaines|jours|heures)\b/, 'For something still going on, use “depuis” and the present: “j’habite ici depuis deux ans”.'],
  [/\b(attendre|attends|attend|cherche|chercher|regarde|écoute) (pour|à|au)\b(?! (la|le) (maison|gare|télé|radio))/, 'Chercher, attendre, regarder and écouter take no preposition: “je cherche un appartement”.'],
  [/\bvisiter (mes|mon|ma|un|une) (ami|amie|amis|parents|mère|père|copain|copine)\b/, 'You “visit” a place, but “rendre visite à” or “aller voir” a person.'],
  [/\b(beaucoup|trop|assez) (des|du)\b/, 'After a quantity, just “de”: “beaucoup de gens”, “trop de sucre”.'],
  [/\bje manque (ma|mon|mes|le|la) (famille|mère|père|parents|amis|amies|copain|copine|mari|femme|maison|pays)\b/, '“Manquer” works the other way round: “ma famille me manque”.'],
  [/\bje suis bon(ne)?( merci)?$|\bje suis bon(ne)? (merci|et (toi|vous))\b/, '“Je suis bon” means “I’m good at it”, or tasty. Say “ça va bien”.'],
  [/\bde (angleterre|écosse|irlande|amérique|australie|inde)\b/, 'Before a vowel, “de” becomes “d’”: “je viens d’Angleterre”.'],
  [/\bje suis une? (professeur|professeure|prof|étudiant|étudiante|ingénieur|ingénieure|infirmier|infirmière|médecin|avocat|avocate|développeur|développeuse|serveur|serveuse|vendeur|vendeuse|cuisinier|cuisinière|journaliste|comptable|artiste|retraité|retraitée)$/, 'No “un” or “une” before a job after “être”: “je suis professeur”.'],
  [/\bje voudrais que je\b/, 'Same person twice: use the infinitive, “je voudrais partir”.'],
  [/\bdans le (matin|soir|après midi)\b/, 'No “dans”: “le matin”, “le soir”.'],
];

export function judge(turn, heard) {
  const words = new Set(norm(heard || ''));
  if (!words.size) return { r: 'none' };
  const best = (list, get) => list.map((x) => ({ x, s: scoreSpeech(get(x), heard).score })).sort((a, b) => b.s - a.s)[0];
  const model = best(turn.ok, (x) => x);
  const said = norm(heard).join(' ');
  const slip = SLIPS.find(([re]) => re.test(said));
  const told = slip?.[2] ? new Set(said.replace(slip[0], ' ').split(' ')) : words;
  const met = turn.need.filter((g) => g.includes('*') || g.some((w) => norm(w).every((t) => told.has(t))));
  const does = model.s >= 70 || met.length === turn.need.length; // the message gets through
  if (slip) return { r: 'poor', why: slip[1], model: model.x, score: model.s, does };
  const poor = best(turn.no, (x) => x.s);
  // Blame it only if its own words (absent from the good answers) were said:
  // "I have a meeting" is one word away from "I have a rendezvous", and fine.
  const fine = new Set(turn.ok.flatMap(norm).concat(turn.need.flat().flatMap(norm)));
  const faulty = norm(poor.x.s).filter((w) => !fine.has(w));
  if (poor.s >= 85 && poor.s > model.s && faulty.every((w) => words.has(w))) return { r: 'poor', why: poor.x.why, model: model.x, score: model.s, does: true };
  const r = does ? 'good' : met.length ? 'almost' : 'off';
  return { r, model: model.x, score: model.s };
}
// "Oui" or "je suis…" fit any question: they prove nothing by themselves.
const LOOSE = new Set(['oui', 'non', 'suis', 'va', 'bien', 'bon', 'bonne', 'merci', 'pas', 'moi', 'toi', 'vous', 'mais', 'fais', 'fait', '*']);
/** A goal surely reached, by its own words: no need to ask the AI. */
export function surely(turn, heard) {
  const v = judge(turn, heard);
  if (v.r !== 'good' && !v.does) return false;
  const words = new Set(norm(heard));
  return v.score >= 70 || turn.need.every((g) => g.some((w) => !LOOSE.has(w) && norm(w).every((t) => words.has(t))));
}
export const starsOf = (good, n) => (good >= n ? 3 : good >= n * 0.75 ? 2 : good >= n * 0.5 ? 1 : 0);
