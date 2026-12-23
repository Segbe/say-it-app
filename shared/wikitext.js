// Minimal, safe wikitext → plain text conversion for Wiktionnaire entries.
// Output is always plain text (never HTML): the browser renders it with
// textContent, so even a malicious page edit cannot inject markup.

const LABELS = {
  figuré: 'Sens figuré', fig: 'Sens figuré', familier: 'Familier', fam: 'Familier',
  vulgaire: 'Vulgaire', vulg: 'Vulgaire', argot: 'Argot', soutenu: 'Soutenu',
  vieilli: 'Vieilli', désuet: 'Désuet', archaïque: 'Archaïque', rare: 'Rare',
  péjoratif: 'Péjoratif', ironique: 'Ironique', poétique: 'Poétique', littéraire: 'Littéraire',
  us: 'États-Unis', 'états-unis': 'États-Unis', uk: 'Royaume-Uni', 'royaume-uni': 'Royaume-Uni',
  britannique: 'Britannique', australie: 'Australie', canada: 'Canada', irlande: 'Irlande',
  écosse: 'Écosse', 'nouvelle-zélande': 'Nouvelle-Zélande', afrique: 'Afrique',
  transitif: 'Transitif', intransitif: 'Intransitif', pronl: 'Pronominal',
  indénombrable: 'Indénombrable', dénombrable: 'Dénombrable', 'au pluriel': 'Au pluriel',
  info: 'Informatique', informatique: 'Informatique', musique: 'Musique', sport: 'Sport',
  médecine: 'Médecine', droit: 'Droit', cuisine: 'Cuisine', zoologie: 'Zoologie',
  botanique: 'Botanique', finance: 'Finance', commerce: 'Commerce', politique: 'Politique',
  militaire: 'Militaire', marine: 'Marine', religion: 'Religion', mathématiques: 'Mathématiques',
  physique: 'Physique', chimie: 'Chimie', économie: 'Économie', ellipse: 'Ellipse',
  métonymie: 'Métonymie', injurieux: 'Injurieux', propre: 'Sens propre', 'par extension': 'Par extension',
  'par ext': 'Par extension', analogie: 'Par analogie', hyperbole: 'Hyperbole',
};

const DROP = new Set([
  'source', 'réf', 'ref', 'ébauche-déf', 'ébauche-exe', 'ébauche-trad', 'ébauche',
  'référence nécessaire', 'réf néc', 'ancre', 'siècle', 'date', 'trad-début', 'trad-fin',
  'clé de tri', 'non standard', 'lien web', 'ouvrage', 'citation nécessaire',
]);

const ENTITIES = { '&nbsp;': ' ', '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'", '&ndash;': '–', '&mdash;': '—' };

function cap(s) {
  return s ? s[0].toUpperCase() + s.slice(1) : s;
}

/** Split template inner text into name, positional and named params. */
export function splitTemplate(inner) {
  const parts = inner.split('|').map((s) => s.trim());
  const name = (parts.shift() || '').toLowerCase();
  const positional = [];
  const named = {};
  for (const p of parts) {
    const eq = p.indexOf('=');
    if (eq > 0 && /^[\wéèêà -]+$/i.test(p.slice(0, eq).trim())) named[p.slice(0, eq).trim().toLowerCase()] = p.slice(eq + 1).trim();
    else positional.push(p);
  }
  return { name, positional, named };
}

function renderTemplate(inner) {
  const { name, positional: p, named } = splitTemplate(inner);
  if (DROP.has(name)) return '';
  switch (name) {
    case 'pron': case 'phon': case 'phono': case 'pron-api':
      return p[0] ? `/${p[0]}/` : '';
    case 'lien': case 'l': case 'lang': case 'smcp': case 'pc': case 'nobr': case 'term_lien':
      return name === 'lang' ? p[1] || '' : p[0] || '';
    case 'w': case 'wp':
      return p[1] || p[0] || '';
    case 'e': case 'er': case 'exp': case 'ème':
      return p[0] || (name === 'er' ? 'er' : 'e');
    case 'term': case 'term lien':
      return p[0] ? `(${cap(p[0])})` : '';
    case 'lexique': case 'info lex': case 'domaine': {
      const labels = p.filter((x) => x !== 'fr' && x.length > 1).map(cap);
      return labels.length ? `(${labels.join(', ')})` : '';
    }
    case 'cf': case 'voir':
      return p.length ? `→ voir ${p.filter((x) => x !== 'fr').join(', ')}` : '';
    case 'variante de': case 'variante ortho de': case 'variante orthographique de':
      return p[0] ? `Variante de ${p[0]}` : '';
    case 'unité':
      return p.join('\u00a0');
    case 'nom w pc':
      return p.join(' ');
    case 'sigle': case 'acronyme': case 'abréviation': case 'abrév':
      return `(${cap(name)})`;
    default: {
      if (LABELS[name]) return `(${LABELS[name]})`;
      // Generic context label templates such as {{chasse|en}}: a single lower
      // case word with only a language code as parameter.
      if (/^[a-zéèêëàâîïôöûüç' -]{3,30}$/.test(name) && p.every((x) => x === 'fr' || x === '') && !Object.keys(named).length) {
        return `(${cap(name)})`;
      }
      return '';
    }
  }
}

/** Convert [[links]], templates, quotes, refs and HTML into plain text. */
export function toPlainText(src) {
  let s = String(src);
  s = s.replace(/<ref[^>]*\/>/gi, '').replace(/<ref[^>]*>[\s\S]*?<\/ref>/gi, '');
  s = s.replace(/<!--[\s\S]*?-->/g, '');
  // Links: drop files/categories, keep visible text.
  s = s.replace(/\[\[(?:Fichier|File|Image|Catégorie|Category):[^\]]*\]\]/gi, '');
  s = s.replace(/\[\[([^\]|]*)\|([^\]]*)\]\]/g, '$2').replace(/\[\[([^\]]*)\]\]/g, (_, t) => t.split('#')[0]);
  s = s.replace(/\[https?:\/\/[^\s\]]+\s+([^\]]*)\]/g, '$1').replace(/\[https?:\/\/[^\]]+\]/g, '');
  // Templates, innermost first.
  for (let i = 0; i < 25 && s.includes('{{'); i++) {
    const next = s.replace(/\{\{([^{}]*)\}\}/g, (_, inner) => renderTemplate(inner));
    if (next === s) break;
    s = next;
  }
  s = s.replace(/\{\{|\}\}/g, '');
  s = s.replace(/'''|''/g, '');
  s = s.replace(/<[^>]+>/g, '');
  s = s.replace(/&[a-z#0-9]+;/gi, (e) => ENTITIES[e] ?? ' ');
  s = s.replace(/\s+/g, ' ').replace(/\s+([.,)])/g, '$1').replace(/\(\s*\)/g, '').trim();
  // Merge consecutive labels: "(Figuré) (Familier)" → "(Figuré, familier)"
  s = s.replace(/\)\s*\(/g, ', ');
  return s;
}

/** Find all templates (with nesting) whose name matches, returning raw inner text. */
export function findTemplates(src, names) {
  const out = [];
  let depth = 0;
  let start = -1;
  for (let i = 0; i < src.length - 1; i++) {
    if (src[i] === '{' && src[i + 1] === '{') {
      if (depth === 0) start = i + 2;
      depth++;
      i++;
    } else if (src[i] === '}' && src[i + 1] === '}' && depth > 0) {
      depth--;
      if (depth === 0) {
        const inner = src.slice(start, i);
        const name = inner.split('|')[0].trim().toLowerCase();
        if (names.includes(name)) out.push(inner);
      }
      i++;
    }
  }
  return out;
}

/** Split template inner text at top-level pipes only (ignoring nested {{ }} and [[ ]]). */
export function splitTopLevel(inner) {
  const parts = [];
  let depth = 0;
  let cur = '';
  for (let i = 0; i < inner.length; i++) {
    const two = inner.slice(i, i + 2);
    if (two === '{{' || two === '[[') { depth++; cur += two; i++; continue; }
    if ((two === '}}' || two === ']]') && depth > 0) { depth--; cur += two; i++; continue; }
    if (inner[i] === '|' && depth === 0) { parts.push(cur); cur = ''; continue; }
    cur += inner[i];
  }
  parts.push(cur);
  return parts.map((s) => s.trim());
}
