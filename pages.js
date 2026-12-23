// The plain pages: sources and licences, legal notices, code of conduct; and
// the short welcome shown once. Reached from the footer (?m=info&p=…).
import { h } from './dom.js';
import { online } from './online.js';

const REPO = 'https://github.com/Segbe/say-it-app';
const a = (href, text) => h('a', { href, target: '_blank', rel: 'noopener noreferrer' }, text);
const p = (...x) => h('p', {}, x);
const ul = (...x) => h('ul', {}, x.map((y) => h('li', {}, y)));
const sec = (title, ...x) => h('section', { class: 'card' }, h('h2', {}, title), x);

/** Raise it when the summary changes in a way people should read again. */
export const CHARTER = 2;
/** In the legal notice and in the welcome: the same words. */
const NOT_ADVICE = 'The scenes about health, love, work or money are language exercises: they don’t replace a professional’s advice.';
const CHARTER_KEY = 'si.charter.v1';
/** The summary: shown on the first visit, and at the top of the full text. */
const SUMMARY = [
  ['We learn by getting it wrong.', 'Scores are signposts, not judgements.'],
  ['Be respectful with the AI.', 'Nothing hateful, sexual or threatening in the conversations.'],
  ['Protect yourself.', 'Never give your real details: make up a name, a date, a number.'],
  ['Say it is a learning tool, provided as it is.', `${NOT_ADVICE} The app and the AI can be wrong.`],
  ['Your progress and your AI key stay on this device. We keep nothing about you.', online() ? 'Your voice and your conversations are only sent if you choose to.' : 'So do your voice and your conversations.'],
];
const summary = () => h('ul', { class: 'csum' }, SUMMARY.map(([b, t]) => h('li', {}, h('b', {}, b), ' ', t)));

const PAGES = {
  sources: ['Sources and licences', () => [
    sec('The dictionary',
      ul([a('https://en.wiktionary.org', 'Wiktionary'), ' and ', a('https://fr.wiktionary.org', 'Wiktionnaire'), ' (CC BY-SA): meanings, examples, phonetics.'],
        [a('https://commons.wikimedia.org', 'Wikimedia Commons'), ' and ', a('https://lingualibre.org', 'Lingua Libre'), ': human voices. The author and the licence are given under each word.'],
        [a('http://www.lexique.org', 'Lexique 3'), ' (New & Pallier, CC BY-SA): pronunciations. ', a('https://almanach.inria.fr/software_and_resources/custom/Alexina-en.html', 'Lefff'), ' (Inria): conjugations.'],
        [a('http://wordlist.aspell.net', 'SCOWL'), ': the list of English words.'],
        [a('https://tatoeba.org', 'Tatoeba'), ': sentences said by real people.'],
        ['“Natural speech”: real people, from the ', a('https://www.ortolang.fr/market/corpora/cefc-orfeo', 'CEFC'), ' (Orféo project), which brings together spoken French corpora: CFPP2000, CRFP, TCOF, TUFS, OFROM, Valibel, C-ORAL-ROM, Fleuron, French Oral Narrative and Réunions de travail (', a('https://creativecommons.org/licenses/by-nc-sa/3.0/', 'CC BY-NC-SA 3.0'), ' or 4.0). We cut out short moments and evened out the volume; these clips keep that licence. The exact place of each one is in ', a(`${REPO}/blob/main/speech/voices.json`, 'this list'), '.'],
        [a('https://archive.org/details/tv', 'Internet Archive'), ': short clips of France 24.'])),
    sec('The modules',
      p('Verbs: 74 everyday verbs. Expressions: 70 everyday expressions, checked in Wiktionnaire.'),
      p('The heart: 55 lines and 12 letters, all original. The needs come from the work of Abraham Maslow.'),
      p('Podcasts: the shows, their names and their pictures belong to the publisher named on their page. You listen in the player that Apple Podcasts offers to other sites, and the list of episodes comes from Apple’s directory. Say it keeps no copy. Our descriptions are original.'),
      p('Workshop: 19 sound lessons, 26 role-plays, 431 words and 189 sentences for daily life, 68 grammar lessons (368 exercises), 67 false friends, 75 verbs with their little word and 55 sentences of natural speech, all written for Say it.'),
      p('The themes for life in France follow the public services’ own pages (', a('https://www.service-public.gouv.fr', 'Service Public'), ', ', a('https://www.ameli.fr', 'Ameli'), '), linked in each one. Informal words were checked in the dictionaries named under the list.'),
      p('“What is this called?”: 2,161 pictures. Fluent Emoji by Microsoft (MIT), silhouettes from ', a('https://game-icons.net', 'game-icons.net'), ' (CC BY 3.0) and photos from Wikimedia Commons, credited under each one.')),
    sec('Voice and AI',
      ul(['On your device: ', a('https://github.com/openai/whisper', 'Whisper'), ' by OpenAI (MIT) to listen, LFM2.5 1.2B by ', a('https://www.liquid.ai', 'Liquid AI'), ' (LFM Open License v1.0) for the conversations, with ', a('https://github.com/huggingface/transformers.js', 'Transformers.js'), '. The models come from Hugging Face.'],
        ...(online() ? [['Online, if you choose it: Whisper large by OpenAI (MIT) to listen and Gemma 4 by Google for the conversations, at ', a('https://developers.cloudflare.com/workers-ai/platform/data-usage/', 'Cloudflare'), '.'],
          ['Your own AI, if you connect one: through ', a('https://openrouter.ai', 'OpenRouter'), ', or with ', a('https://openai.com', 'OpenAI'), ', ', a('https://www.anthropic.com', 'Anthropic'), ', ', a('https://mistral.ai', 'Mistral AI'), ', ', a('https://groq.com', 'Groq'), ' or your own computer.']] : []))),
    sec('What we wrote',
      p('The texts, lessons, dialogues and exercises written for Say it are under the ', a('https://creativecommons.org/licenses/by-nc/4.0/', 'CC BY-NC 4.0'), ' licence: you can reuse them if you credit Say it, not for commercial use. Details are in the ', a(REPO, 'public repository'), '.')),
  ]],
  legal: ['Legal notice', () => [
    sec('Publisher',
      p('Say it is a personal, free, non-commercial site, published by a private individual under the name Segbe.'),
      p('Contact, problems, or requests to take something down: ', a(`${REPO}/issues`, 'the requests page, on GitHub'), '. That page is public: don’t write anything personal there.')),
    sec('Hosting',
      p('The site: GitHub, Inc., 88 Colin P. Kelly Jr. Street, San Francisco, CA 94107, USA. ', a('https://github.com', 'github.com')),
      ...(online() ? [p('The relay for online conversations and listening: Cloudflare, Inc., 101 Townsend Street, San Francisco, CA 94107, USA. ', a('https://www.cloudflare.com', 'cloudflare.com'))] : [])),
    sec('How it was made',
      p('This site was designed and built with Claude, the AI made by ', a('https://www.anthropic.com', 'Anthropic'), '. Much of the text, the lessons and the dialogues was written with its help: mistakes are possible, so please report them.'),
      p('Say it is not affiliated with Anthropic, OpenAI, Mistral AI, OpenRouter, Groq, Apple, France 24, or the publishers, dictionaries and public services it names.')),
    sec('Your data',
      p('We keep no personal data at all: no name, no key, no recording, no conversation, no progress. We have no database.'),
      ul('No account, no cookie, no advertising, no audience measurement.',
        'Your progress and your settings are kept in your browser, on your device. We can’t see them. To erase them, delete the site’s data.',
        online() ? 'Online listening and online AI, only if you choose them: the recording or the text goes through Cloudflare to be processed, and we don’t keep it. Your IP address is used for a moment to limit abuse.' : 'Your voice and your conversations are processed on your device: they are not sent anywhere.',
        ...(online() ? ['Your own AI, only if you connect one: the text goes straight from your browser to that service, over an encrypted connection, under its terms and on your account. Your key is kept in your browser, never in a backup, and we never see it.'] : []),
        'Like any host, GitHub records visitors’ IP addresses for security.',
        'To show a word, a picture or a video, your browser contacts the sources directly (Wikimedia, Tatoeba, Internet Archive, Hugging Face, Apple and the publishers for podcasts…), and they see your IP address.'),
      p('You can change your choices in ', h('a', { href: '?m=settings' }, 'Settings'), '.')),
    sec('Responsibility',
      p(`Say it is a learning tool, provided as it is. ${NOT_ADVICE}`)),
  ]],
  charter: ['Good to know', () => [
    h('section', { class: 'card' }, h('h2', {}, 'In short'), summary()),
    sec('Learning',
      ul('Getting it wrong is part of the game: nobody sees your mistakes.',
        'Speech recognition gets it wrong too, above all with an accent or some noise. A low score doesn’t mean you speak badly.',
        'Every accent is fine. The aim is to be understood, not to lose yours.')),
    sec('Conversations with the AI',
      ul('You are talking to a program playing a part, never to a real person.',
        'Nothing hateful, sexual, threatening or illegal.',
        'Don’t give real details, about yourself or anyone else: full name, address, date of birth, card number, medical file.',
        'Under 15, use the conversations with an adult.')),
    sec('What Say it is not',
      ul('Medical, legal or financial advice.',
        'An emergency service. In danger in France, call 112, or 15 for a medical emergency.',
        'An exam: levels and stars have no official value.')),
    sec('Sharing',
      ul('You can share the app and its content, not commercially, if you credit Say it and its sources.',
        'Don’t reuse the voices, photos and videos without checking their licence, shown beside them.')),
    sec('A problem?', p('A mistake, something that bothers you, an idea? ', a(`${REPO}/issues`, 'Tell us on GitHub'), '. The page is public: don’t put anything personal there.')),
  ]],
};
export const pageTitle = (id) => (PAGES[id] || PAGES.sources)[0];
export function mountPage(root, id, back) {
  const [title, body] = PAGES[id] || PAGES.sources;
  root.replaceChildren(h('div', { class: 'settop' }, h('button', { type: 'button', class: 'link-btn', onclick: back }, '← Back'), h('h1', {}, title)), ...body());
}

/** The first visit (or a new version of the charter): the summary, once. */
export function welcome() {
  let read = 0;
  try { read = Number(localStorage.getItem(CHARTER_KEY)) || 0; } catch { return; /* storage blocked: it would come back every time */ }
  if (read >= CHARTER || document.querySelector('dialog[open]')) return;
  const done = () => { try { localStorage.setItem(CHARTER_KEY, String(CHARTER)); } catch { /* private mode */ } };
  // Kept at the tap: "close" comes a moment later, maybe after the page is gone.
  const leave = () => { done(); d.close(); };
  const d = h('dialog', { class: 'voicebox welcome', 'aria-labelledby': 'welcome-t' });
  d.append(h('h2', { id: 'welcome-t', tabindex: '-1', autofocus: '' }, 'Welcome to Say it'), h('p', {}, 'Five things to know before you start.'), summary(),
    h('div', { class: 'row' }, h('button', { type: 'button', class: 'primary big', onclick: leave }, 'Got it'), h('a', { href: '?m=info&p=charter', onclick: leave }, 'Read more')));
  d.addEventListener('close', () => { done(); d.remove(); });
  document.body.append(d);
  d.showModal();
}
