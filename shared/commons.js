// Wikimedia Commons audio files (human recordings, e.g. "Fr-maison.ogg" or
// Lingua Libre's "LL-Q150 (fra)-Speaker-maison.wav").
import { md5 } from './md5.js';

const SAFE_NAME = /^[^#<>[\]|{}/\\:\u0000-\u001f]{1,200}\.(ogg|oga|opus|wav|mp3|flac|webm)$/i;

/**
 * Build candidate URLs for a Commons file. The MP3 transcode comes first
 * because Safari/iOS cannot play Ogg; the original file is the fallback.
 */
export function commonsAudioUrls(file) {
  let name = String(file).trim().replace(/^(Fichier|File):/i, '').replace(/ /g, '_');
  if (!name) return null;
  name = name[0].toUpperCase() + name.slice(1);
  if (!SAFE_NAME.test(name)) return null;
  const h = md5(name);
  const enc = encodeURIComponent(name);
  const dir = `${h[0]}/${h.slice(0, 2)}`;
  const base = 'https://upload.wikimedia.org/wikipedia/commons';
  const urls = [];
  if (!/\.mp3$/i.test(name)) urls.push(`${base}/transcoded/${dir}/${enc}/${enc}.mp3`);
  urls.push(`${base}/${dir}/${enc}`);
  return urls;
}

/** Where the speaker is from ("France (Lyon)", "Québec"…) and who they are. */
export function placeFromFile(file, region = '') {
  const speaker = /^LL-Q150/i.test(file) ? file.split('-').slice(2, -1).join('-').trim() : '';
  const r = String(region).replace(/<<|>>/g, '').trim();
  const qc = /qu[ée]bec|montr[ée]al|canada/i.test(r) || /^qc-/i.test(file);
  const be = /belgi|bruxelles|brussels/i.test(r);
  const ch = /suisse|switzerland|gen[èe]ve|geneva|lausanne/i.test(r);
  const accent = qc ? 'ca' : be ? 'be' : ch ? 'ch' : /afrique|africa|s[ée]n[ée]gal|cameroun|congo|ivoire|b[ée]nin|togo/i.test(r) ? 'af' : 'fr';
  return { accent, label: r || (speaker ? 'Lingua Libre' : 'French'), speaker };
}
