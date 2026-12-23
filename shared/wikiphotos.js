// Photos for "What is this called?": the main picture of English Wikipedia
// articles (free licences only), with author and licence for the credit.
// Two requests per batch of up to 20 articles:
//   1. pageImagesUrl(titles)  → which file illustrates each article
//   2. fileInfoUrl(files)     → author, licence and a 480 px thumbnail
// Run once, at build time, by check/harvest.html (the app itself never calls
// the API): the result is stored in data/pictures/photo-meta.tsv, and the app
// only loads the thumbnail from upload.wikimedia.org (Pages edition) or
// through /api/pic (server edition).

const API = 'https://en.wikipedia.org/w/api.php';
/** Wikimedia's image hosts: thumbnails come from thumb.wikimedia.org, originals from upload.wikimedia.org. */
export const WM_HOSTS = new Set(['thumb.wikimedia.org', 'upload.wikimedia.org']);
export const MAX_TITLES = 50;
const clean = (t) => String(t).replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim().slice(0, 120);

function url(params) {
  const u = new URL(API);
  for (const [k, v] of Object.entries({ format: 'json', formatversion: '2', origin: '*', ...params })) u.searchParams.set(k, v);
  return u.href;
}

export const validTitle = (t) => typeof t === 'string' && t.length > 0 && t.length <= 100 && !/[|#<>[\]{}]/.test(t);

/** Which file illustrates each article (free files only). */
export function pageImagesUrl(titles) {
  return url({ action: 'query', prop: 'pageimages', piprop: 'name', pilicense: 'free', redirects: '1', titles: titles.slice(0, MAX_TITLES).join('|') });
}

/** title asked → file name ("Kettle" → "Electric_kettle.jpg"), following redirects. */
export function parsePageImages(json, titles) {
  const q = json?.query || {};
  const alias = new Map();
  for (const n of q.normalized || []) alias.set(n.from, n.to);
  for (const r of q.redirects || []) alias.set(r.from, r.to);
  const byTitle = new Map((q.pages || []).filter((p) => p.pageimage && !p.missing).map((p) => [p.title, p.pageimage]));
  const out = new Map();
  for (const t of titles) {
    let k = t;
    for (let i = 0; i < 3 && alias.has(k); i++) k = alias.get(k);
    const f = byTitle.get(k);
    if (f && /\.(jpe?g|png|svg|webp|tiff?)$/i.test(f)) out.set(t, { file: f, page: k });
  }
  return out;
}

/** Author, licence and thumbnail of each file. */
export function fileInfoUrl(files) {
  return url({
    action: 'query', prop: 'imageinfo', iiprop: 'url|extmetadata', iiurlwidth: '500',
    iiextmetadatafilter: 'Artist|LicenseShortName|UsageTerms',
    titles: files.slice(0, MAX_TITLES).map((f) => `File:${f}`).join('|'),
  });
}

export function parseFileInfo(json) {
  const q = json?.query || {};
  const alias = new Map((q.normalized || []).map((n) => [n.to, n.from]));
  const out = new Map();
  for (const p of q.pages || []) {
    const ii = p.imageinfo?.[0];
    if (!ii?.thumburl) continue;
    const m = ii.extmetadata || {};
    const license = clean(m.LicenseShortName?.value || m.UsageTerms?.value || '');
    if (!license) continue; // no licence, no photo
    const thumb = new URL(ii.thumburl);
    if (thumb.protocol !== 'https:' || !WM_HOSTS.has(thumb.hostname)) continue;
    thumb.search = ''; // tracking parameters
    const name = (alias.get(p.title) || p.title).replace(/^File:/, '');
    out.set(name.replace(/ /g, '_'), { thumb: thumb.href, artist: clean(m.Artist?.value || '') || 'unknown author', license, filePage: ii.descriptionurl || '' });
    out.set(name.replace(/_/g, ' '), out.get(name.replace(/ /g, '_')));
  }
  return out;
}

/** Image path below https://<host>/wikipedia/ (Commons or English Wikipedia files only). */
export const PHOTO_PATH = /^(commons|en)\/(thumb\/)?[0-9a-f]\/[0-9a-f]{2}\/[A-Za-z0-9%._~!$&'()*+,;=:@-]+\.(jpe?g|png|svg|webp|tiff?)(\/(?:[a-z0-9]+-){0,2}\d{2,4}px-[A-Za-z0-9%._~!$&'()*+,;=:@-]+\.(jpe?g|png|webp))?$/i;
export const validPhotoPath = (p) => typeof p === 'string' && p.length <= 400 && !p.includes('..') && PHOTO_PATH.test(p);
export const photoUrl = (p) => (validPhotoPath(p) ? `https://${p.includes('/thumb/') ? 'thumb' : 'upload'}.wikimedia.org/wikipedia/${p}` : '');
/** Path of a Wikimedia image URL, or '' (other hosts). */
export const photoPath = (u) => { try { const x = new URL(u); return WM_HOSTS.has(x.hostname) && x.pathname.startsWith('/wikipedia/') ? x.pathname.slice(11) : ''; } catch { return ''; } };
/** The file's description page (author, licence). */
export const photoPage = (p, file) => `https://${p.startsWith('en/') ? 'en.wikipedia.org' : 'commons.wikimedia.org'}/wiki/File:${encodeURIComponent(file.replace(/ /g, '_'))}`;

/** Joins both answers: [{ title, thumb, artist, license, filePage }]. */
export function joinPhotos(titles, images, infos) {
  const out = [];
  for (const t of titles) {
    const im = images.get(t);
    if (!im) continue;
    const info = infos.get(im.file) || infos.get(im.file.replace(/_/g, ' '));
    if (!info) continue;
    out.push({ title: t, ...info, filePage: /^https:\/\/(commons|en)\.wikimedia\.org\/|^https:\/\/en\.wikipedia\.org\//.test(info.filePage) ? info.filePage : '' });
  }
  return out;
}
