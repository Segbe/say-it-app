// French Wiktionary (Wiktionnaire, CC BY-SA): how a French word is said (IPA and
// human recordings, Lingua Libre included), its definitions in French, its
// gender, and its translations into English.
import { toPlainText, findTemplates, splitTopLevel } from './wikitext.js';

const POS = {
  nom: 'Nom', 'nom commun': 'Nom', 'nom propre': 'Nom propre', verbe: 'Verbe', adjectif: 'Adjectif',
  adverbe: 'Adverbe', pronom: 'Pronom', 'pronom personnel': 'Pronom personnel',
  'pronom relatif': 'Pronom relatif', 'pronom interrogatif': 'Pronom interrogatif',
  'pronom démonstratif': 'Pronom démonstratif', 'pronom indéfini': 'Pronom indéfini',
  'pronom possessif': 'Pronom possessif', préposition: 'Préposition', conjonction: 'Conjonction',
  'conjonction de coordination': 'Conjonction de coordination', interjection: 'Interjection',
  'article défini': 'Article défini', 'article indéfini': 'Article indéfini',
  'adjectif numéral': 'Adjectif numéral', 'adjectif possessif': 'Adjectif possessif',
  'adjectif démonstratif': 'Adjectif démonstratif', 'adjectif interrogatif': 'Adjectif interrogatif',
  'adjectif indéfini': 'Adjectif indéfini', 'adjectif exclamatif': 'Adjectif exclamatif',
  'locution-phrase': 'Locution-phrase', 'locution phrase': 'Locution-phrase', locution: 'Locution',
  onomatopée: 'Onomatopée', prénom: 'Prénom', 'nom de famille': 'Nom de famille', préfixe: 'Préfixe',
  suffixe: 'Suffixe', particule: 'Particule', symbole: 'Symbole', numéral: 'Numéral',
  déterminant: 'Déterminant', lettre: 'Lettre', 'verbe auxiliaire': 'Verbe auxiliaire',
  'verbe modal': 'Verbe modal', 'adverbe interrogatif': 'Adverbe interrogatif',
};

const LEMMA_RE = /(pluriel|participe|prétérit|passé|personne|comparatif|superlatif|gérondif|forme|variante)[^[]{0,80}\[\[([^\]|#]+)/i;

const MAX_DEFS = 8;


/** Join lines while a {{template}} is still open, so multi-line templates parse as one line. */
function joinTemplates(text) {
  const out = [];
  let buf = '';
  let depth = 0;
  for (const line of text.split('\n')) {
    buf = buf ? `${buf} ${line.trim()}` : line;
    depth += (line.match(/\{\{/g) || []).length - (line.match(/\}\}/g) || []).length;
    if (depth <= 0 || buf.length > 4000) {
      out.push(buf);
      buf = '';
      depth = 0;
    }
  }
  if (buf) out.push(buf);
  return out;
}

/** Parse the French (== {{langue|fr}} ==) section of a Wiktionnaire page. */
export function parseWiktionnaire(wikitext) {
  const start = wikitext.match(/^==\s*\{\{langue\|fr\}\}\s*==\s*$/m);
  if (!start) return null;
  let body = wikitext.slice(start.index + start[0].length);
  const end = body.search(/^==\s*\{\{langue\|[^}]+\}\}\s*==\s*$/m);
  if (end >= 0) body = body.slice(0, end);
  const senses = [];
  const ipa = [];
  const audio = [];
  const trans = new Set();
  let gender = '';
  let current = null;
  let lastDef = null;
  const addIpa = (text, label) => {
    const t = String(text || '').replace(/^[\\/[]|[\\/\]]$/g, '').trim();
    if (t && t.length < 60 && !/[=|{]/.test(t) && !ipa.some((x) => x.text === t)) ipa.push({ text: t, label: label || '' });
  };
  for (const raw of joinTemplates(body)) {
    const line = raw.trimEnd();
    const heading = line.match(/^(={3,6})\s*\{\{S\|([^|}]+)((?:\|[^}]*)?)\}\}.*?\1\s*$/);
    if (heading) {
      const name = heading[2].trim().toLowerCase();
      const level = heading[1].length;
      lastDef = null;
      if (POS[name] && level === 3) {
        current = { pos: POS[name] + (/flexion/.test(heading[3]) ? ' (forme fléchie)' : ''), defs: [] };
        senses.push(current);
      } else if (level <= 4) current = null;
      continue;
    }
    if (/^=+/.test(line)) { current = null; continue; }
    // The headword line ('''mot''' {{pron|…|fr}} {{m}}) and the pronunciation section.
    if (/^(?:'''|\*)/.test(line)) {
      const local = /^\*\s*(?!\{\{(?:pron|écouter))[^{:]*?(Bretagne|Québec|Canada|Suisse|Belgique|Louisiane|Midi|Occitanie|Acadie)/i.exec(line)?.[1] || '';
      for (const t of findTemplates(line, ['pron'])) {
        const parts = splitTopLevel(t).slice(1);
        if (parts.indexOf('fr') > 0) addIpa(parts[0], local);
      }
      for (const t of findTemplates(line, ['écouter'])) {
        const named = {};
        const pos = [];
        for (const p of splitTopLevel(t).slice(1)) {
          const m = p.match(/^([\w-]+)\s*=\s*(.*)$/);
          if (m) named[m[1].toLowerCase()] = m[2].trim();
          else pos.push(p);
        }
        if ((named.lang && named.lang !== 'fr') || !named.audio || /bon niveau|non natif|apprenant/i.test(line)) continue;
        audio.push({ file: named.audio, region: toPlainText(pos[0] || '').replace(/^\((.*)\)$/, '$1') });
      }
    }
    // * {{T|en}} : {{trad+|en|yogurt}}, …
    if (/^\*\s*\{\{T\|en[|}]/.test(line)) {
      for (const t of findTemplates(line, ['trad+', 'trad-', 'trad', 'trad--'])) {
        const p = splitTopLevel(t);
        if (p[1] === 'en' && p[2]) trans.add(toPlainText(p[2]));
      }
    }
    if (!current) continue;
    if (!gender && /^'''/.test(line)) {
      const g = line.match(/\{\{(m|f|mf|fm)(?:\|[^}]*)?\}\}/) || line.match(/\{\{genre\|(m|f|mf)\}\}/);
      if (g) gender = g[1].length > 1 ? 'mf' : g[1];
    }
    const def = line.match(/^#{1,2}(?![*:#])\s*(.*)$/);
    if (def) {
      lastDef = null;
      const text = toPlainText(def[1]);
      if (current.defs.length >= MAX_DEFS || text.length < 2) continue;
      const lemma = def[1].match(LEMMA_RE);
      lastDef = { text, example: '', ...(lemma ? { lemma: lemma[2].trim() } : {}) };
      current.defs.push(lastDef);
      continue;
    }
    const ex = line.match(/^#+\*(?!:)\s*(.*)$/);
    if (ex && lastDef && !lastDef.example) {
      const tpl = findTemplates(ex[1], ['exemple'])[0];
      const text = toPlainText(tpl ? splitTopLevel(tpl).slice(1).find((p) => p && !/^[\w-]+\s*=/.test(p)) || '' : ex[1]);
      if (text.length < 240) lastDef.example = text;
    }
  }
  return { senses: senses.filter((s) => s.defs.length), ipa, audio, gender, trans: [...trans].slice(0, 8) };
}

/** Query URL for one page's wikitext (origin=* allows browser CORS). */
export function wiktionnaireUrl(title) {
  const params = new URLSearchParams({
    action: 'query', prop: 'revisions', rvprop: 'content', rvslots: 'main',
    titles: title, format: 'json', formatversion: '2', redirects: '1', origin: '*',
  });
  return `https://fr.wiktionary.org/w/api.php?${params}`;
}

/** Extract the wikitext from an API response, or null. */
export function pageContent(data) {
  const page = data?.query?.pages?.[0];
  if (!page || page.missing || page.invalid) return null;
  const content = page.revisions?.[0]?.slots?.main?.content;
  return typeof content === 'string' ? content : null;
}
