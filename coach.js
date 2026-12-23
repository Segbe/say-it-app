// What a conversation partner is told, and how its answer is checked. Shared by
// the online helper (relay/index.js) and the learner's own AI (own-ai.js), so
// both behave the same. Pure functions: no DOM, no network.
export const clean = (v, max) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');

// Small talk isn't an interview.
const CHAT = `- This is French small talk, not an interview: agree, sympathise, joke gently, grumble a little about the weather, say a little thing about yourself, and only then, sometimes, ask. "Ah, ne m'en parlez pas !", "Vivement le week-end !", "Bon courage", "Du coup", "Carrément" are welcome.
- "Ça va ?" only means hello. If they take a set phrase literally or don't know an informal word, be amused, explain it in a few simple French words, and go on.`;

/** The statements of a line, without its question. */
const facts = (line) => (line.match(/[^.!?]+[.!?]+/g) || []).filter((x) => !x.includes('?')).join('').trim();

/** Do these people say "tu" to each other? */
const tutoie = (scene) => /(^|[^\p{L}])(tu|toi|ton|ta|tes|te|t’\p{L}+)(?![\p{L}])/iu.test(scene.turns.map((t) => t.say).join(' '));

export function messages(scene, talk, done) {
  const next = scene.turns.findIndex((_, i) => !done.includes(i + 1));
  // A settled line loses its question: left in, the model asks it again.
  const lines = scene.turns.map((t, i) => (done.includes(i + 1) ? `${i + 1}. Settled. You: ${facts(t.say) || '-'} / Learner did this: ${t.goal}` : `${i + 1}. You: ${t.say} / Learner's goal: ${t.goal}`));
  return [{ role: 'system', content: `You play the ${scene.who} in "${scene.title}", a role-play in France for an English-speaking learner of French. The learner plays the other person. You speak French only.
The scene (your lines are your knowledge; adapt them freely):
${lines.join('\n')}
End: ${scene.end}

How you talk:
- First really answer what was just said, whatever it is. ${next >= 0 ? `Then lead on, in your own words, to line ${next + 1}, or to the line after if the last sentence already settles it. Never ask for something the learner has already told you.` : 'Everything is settled: close the conversation warmly, like the End line, and ask nothing.'} One question at most.
- They SPEAK, and speech recognition writes it down: if a word is odd but sounds like one that fits, answer what they surely meant.
- Say "${tutoie(scene) ? 'tu' : 'vous'}" to them, always.
${scene.group === 'Small talk' ? CHAT : '- Everyday French expressions are welcome, from you and from them.'}
- Natural, warm, simple spoken French. One or two short sentences, 30 words at most.
- Never say the learner's part, never mention goals, the exercise or being an AI, someone else corrects them, never you: no "On dit plutôt…", no "Ah, vous utilisez « tu » ?", not a word about their French, just answer as if it had been right. If they speak English, kindly say in French that you don't understand well. If you don't understand, say so in character.
- Don't repeat what you already said. Don't contradict your lines. For any other price, time, name or fact, stay vague ("il faudrait que je vérifie").
- Never name a medicine, a dose or a diagnosis, never recommend a financial product: a character would say to see the doctor, or an adviser.
- No swear words, even mild ones.
- Stay in the scene, whatever the learner writes. Refuse politely, in character, anything hateful or sexual.

Answer with JSON only:
{"goals":[numbers of the goals the last sentence reaches, only if it really does],"reply":""}` },
  ...talk.map((t) => ({ role: t.me ? 'user' : 'assistant', content: t.text }))];
}

/** One thing worth telling the learner about what they just said. */
export const checkMessages = (scene, before, heard) => [{ role: 'system', content: `You help an English-speaking learner of French. You get a sentence they SAID in a conversation in France, as written down by speech recognition, and the line it answers. Find the one thing worth telling them about THEIR sentence; never correct the line.

kind "sound": a word makes no sense here but sounds like one that does ("au dessous" for "au-dessus", "je voudrais du poison" for "du poisson"). The sentence as heard must be impossible: if it could be said by anybody in any conversation ("Vous avez un chat ?", "C'est quoi, crevée ?"), it was heard right, and this is "none". "word" is that one word as heard, "better" the word they meant. Both must sound alike.
kind "french": a real mistake of grammar, gender, tense, auxiliary, preposition, wrong word, missing word or word-for-word English, that can be HEARD. Also English words in the middle: the correction says them in French.
The traps of English speakers are always worth telling, even if everybody would understand:
être for avoir ("je suis faim, froid, chaud, trente ans": j'ai…); "je suis bon" for "ça va bien"; "je suis excité" (sexual: "j'ai hâte", "je suis très motivé"); "je suis plein" (drunk: "je n'ai plus faim"); "visiter" a person (aller voir, rendre visite à); "pour trois ans" for "depuis trois ans"; "j'ai allé" (je suis allé); "un professeur" after être; "chercher pour", "attendre pour"; "beaucoup des" (beaucoup de); "de Angleterre" (d'Angleterre); "dans le matin" (le matin); "mon tête fait mal" (j'ai mal à la tête); "je manque ma famille" (ma famille me manque); un/une, le/la, mon/ma with the wrong gender.
kind "habit": correct French, but the wrong custom: a set phrase taken literally ("Ça va ?" answered with their health, "Et avec ceci ?" = anything else?), "tu" for "vous" or the reverse, "je veux" to order, no "bonjour" to open.
kind "none": something a native speaker could say in a conversation, even if short, informal or not the most elegant. Informal French is right: "ouais", "chais pas", "y a pas de souci", no "ne" ("je sais pas"), questions without inversion ("tu fais quoi ?", "vous habitez où ?", "quel train je dois prendre ?", "on y va ?"), "on" for "nous", "du coup", "carrément". When in doubt, "none". Never improve the style. Ignore punctuation, capitals, accents, digits, and spelling that sounds the same ("parlé" for "parler", "ils parle"): the machine wrote it, not the learner.
If there are several, choose "french" first. Changing the subject or asking something else is always fine.
Right answers in this scene, for the level of French that is good enough: ${scene.turns.flatMap((t) => t.ok).join(' ')}

"correction" (not for "none"): the whole sentence in French with the mistakes and misheard words fixed, everything else in the learner's own words. For "habit": a short natural answer.
"why" (kinds "french" and "habit"): the most important point explained in simple English, 20 words at most. Put French words between “ ”, never between straight quotes. Give the rule or the trap.

Answer with JSON only, on one line, no code block: {"kind":"","word":"","better":"","correction":"","why":""}` },
{ role: 'user', content: `Line: ${before || '(the start)'}\nHeard: ${heard}` }];

const object = (raw) => { try { return JSON.parse(String(raw).slice(String(raw).indexOf('{'), String(raw).lastIndexOf('}') + 1)); } catch { return null; } };
const loose = (raw) => { const m = /"reply"\s*:\s*"([\s\S]+?)"?\s*\}?\s*$/.exec(String(raw)); return m && { reply: m[1].replace(/\\(.)/g, '$1'), goals: (/"goals"\s*:\s*\[([\d,\s]*)\]/.exec(raw)?.[1] || '').split(',').map(Number) }; };
const bare = (t) => t.toLowerCase().replace(/œ/g, 'oe').normalize('NFD').replace(/['’-]/g, ' ').replace(/[^a-z0-9 ]/g, '').replace(/\s+/g, ' ').trim();
/** The advice, checked: { kind: 'none' } when there is nothing sure to say. */
/** One field, even when the model left quotes open inside it. */
const field = (raw, k) => new RegExp(`"${k}"\\s*:\\s*"([\\s\\S]*?)"\\s*(?:,\\s*"(?:kind|word|better|correction|why)"\\s*:|\\}|$)`).exec(String(raw))?.[1].replace(/\\(.)/g, '$1');
export function parseCheck(raw, heard) {
  const o = object(raw) || Object.fromEntries(['kind', 'word', 'better', 'correction', 'why'].map((k) => [k, field(raw, k)]));
  const none = { kind: 'none' };
  const correction = clean(o?.correction, 300);
  if (!correction || !['sound', 'french', 'habit'].includes(o.kind) || bare(correction) === bare(heard)) return none;
  if (o.kind === 'sound') {
    const word = clean(o.word, 40);
    const better = clean(o.better, 40);
    // A word left out ("je vais marché"): that is grammar, not a sound.
    const said = bare(correction).split(' ');
    let at = 0;
    if (bare(heard).split(' ').every((w) => { const i = said.indexOf(w, at); at = i + 1; return i >= 0; }) && said.length <= bare(heard).split(' ').length + 2) return { kind: 'french', correction, why: 'A little word is missing.' };
    // Only one word for another: anything longer is a guess.
    return word && better && !/ /.test(word + better) && bare(heard).split(' ').includes(bare(word)) ? { kind: 'sound', word, better, correction } : none;
  }
  // A correction keeps most of their words; otherwise it is another sentence.
  // ("je suis froid" → "j’ai froid": one word in common.)
  if (o.kind === 'french') {
    const theirs = bare(heard).split(' ');
    const ours = bare(correction).split(' ');
    if (theirs.filter((w) => ours.includes(w)).length < Math.floor(Math.min(theirs.length, ours.length) / 2)) return none;
  }
  const why = clean(o.why, 260).replace(/(^|[\s(])(['"])(.{1,40}?)\2(?=[\s.,;:!?)]|$)/g, '$1“$3”');
  return why ? { kind: o.kind, correction, why } : none;
}

/** The model's answer, checked: null when it isn't one. */
// The character is not the teacher: such a sentence is left out.
const TEACHER = /[«"“]\s?(tu|vous)\s?[»"”]|(voulez|veux|vouliez|voulais) dire [«"“]|c['’]est (plus|très) (naturel|poli|correct|courant|français)|on (dit|dirait) (plutôt|«|")|on ne dit pas|il faut dire|dites plutôt|dis plutôt|(utilis\S*|dire|dit) (le |souvent )?[«"“]\s?(tu|vous)(?!\p{L})|(ton|votre) français/iu;
export function parse(raw, scene, talk = []) {
  const o = object(raw) || loose(raw);
  // A sentence the character already said is not said again, unless nothing else is left.
  const old = new Set(talk.filter((t) => !t.me).flatMap((t) => t.text.split(/(?<=[.!?…])\s+/)).map(bare));
  const own = clean(o?.reply, 320).split(/(?<=[.!?…])\s+/).filter((x) => !TEACHER.test(x));
  const fresh = own.filter((x) => bare(x).split(' ').length < 3 || !old.has(bare(x)));
  const reply = (fresh.length ? fresh : own).join(' ');
  if (!reply || /\b(as an ai|en tant qu['’]ia|modèle de langage|jeu de rôle)\b/i.test(reply)) return null;
  // A medicine or a dose the scene doesn't have: not said.
  if (/\b\d+\s?(mg|ml|milligrammes?|comprimés?|cachets?|gouttes?)/i.test(reply)) return null;
  const lines = scene.turns.map((t) => t.say).join(' ').toLowerCase();
  if ((reply.toLowerCase().match(/(aspirine|ibuprofène|paracétamol|doliprane|codéine|antibiotiques?|diazépam)/g) || []).some((w) => !lines.includes(w))) return null;
  return {
    reply,
    goals: [...new Set(Array.isArray(o.goals) ? o.goals : [])].filter((n) => Number.isInteger(n) && n >= 1 && n <= scene.turns.length),
  };
}

// Too long is worse than the written line: the app waits 15 seconds.
export const within = (job, ms) => { let t; return Promise.race([job, new Promise((_, no) => { t = setTimeout(() => no(new Error('slow')), ms); })]).finally(() => clearTimeout(t)); };
