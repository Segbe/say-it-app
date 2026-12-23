// Official and public-service sites worth knowing, shown at the bottom of the
// Workshop. Links only: the app never contacts them.
import { h } from './dom.js';

export const OFFICIAL = [
  ['Learn and test your level', [
    ['France Éducation international', 'https://www.france-education-international.fr/en/diplome/delf-tout-public', 'The ministry body behind the DELF and DALF diplomas (A1 to C2).'],
    ['TV5MONDE', 'https://apprendre.tv5monde.com', 'Free videos and exercises, A1 to B2.'],
    ['Common European Framework', 'https://www.coe.int/en/web/common-european-framework-reference-languages', 'What A1, B1 or C1 mean, by the Council of Europe.'],
  ]],
  ['The language', [
    ['Dictionnaire de l’Académie française', 'https://www.dictionnaire-academie.fr', 'The official dictionary, and the 1990 spelling rules.'],
    ['Vitrine linguistique', 'https://vitrinelinguistique.oqlf.gouv.qc.ca', 'Clear answers on grammar and liaisons, from Québec’s language office.'],
  ]],
  ['Living in France', [
    ['Service Public', 'https://www.service-public.gouv.fr/?lang=en', 'Your rights and paperwork, partly in English.'],
    ['Level of French for residence permits', 'https://www.service-public.gouv.fr/particuliers/vosdroits/F34501', 'Which level is asked for, and how to prove it.'],
    ['Ameli', 'https://www.ameli.fr', 'The national health insurance.'],
    ['Emergency numbers', 'https://www.service-public.gouv.fr/particuliers/vosdroits/F33954', '15 ambulance, 17 police, 18 fire, 112 everywhere in Europe, 114 by text.'],
  ]],
];

export const officialLinks = () => h('section', { class: 'card official' },
  h('h2', {}, 'Official sites'),
  h('p', { class: 'note' }, 'Where the real rules live. These links leave the app.'),
  OFFICIAL.map(([title, list]) => [h('h3', {}, title), h('ul', {}, list.map(([name, url, why]) => h('li', {}, h('a', { href: url, rel: 'noopener noreferrer' }, name), h('span', {}, why))))]));
