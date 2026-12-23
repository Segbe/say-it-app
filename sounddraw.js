// Drawings for the sounds course, in SVG: a side view of the mouth for the
// consonants, a map of the vowels with the lips, syllables of different sizes
// for the rhythm. Built with DOM calls (no markup strings); colours in CSS.
import { h } from './dom.js';

const NS = 'http://www.w3.org/2000/svg';
const s = (tag, attrs, ...kids) => {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs || {})) if (v != null) e.setAttribute(k, String(v));
  for (const k of kids.flat()) if (k) e.append(k);
  return e;
};
const text = (x, y, t, cls, anchor = 'middle') => { const e = s('text', { x, y, class: cls, 'text-anchor': anchor }); e.textContent = t; return e; };

// Side view, facing left. The tongue goes from its tip to the root.
const TONGUES = {
  neutral: 'M74 139 C84 128 104 124 126 125 C152 126 170 138 176 160 C180 178 180 192 178 208',
  th: 'M45 121 C58 118 74 119 92 121 C122 122 152 126 168 146 C178 162 180 186 178 208',
  s: 'M70 106 C80 100 94 104 112 112 C138 120 158 128 170 148 C178 164 180 188 178 208',
  t: 'M72 97 C80 91 92 101 106 110 C128 122 152 126 168 146 C178 162 180 186 178 208',
  ch: 'M84 89 C92 83 104 86 120 96 C142 108 160 124 170 148 C178 164 180 188 178 208',
  r: 'M102 100 C93 101 88 116 100 124 C114 131 132 110 150 114 C168 120 178 150 180 176 C181 190 180 200 178 208',
  rfr: 'M72 142 C86 136 104 132 124 120 C142 106 160 92 172 104 C186 116 184 160 178 208',
  ng: 'M74 142 C88 136 106 128 122 110 C136 90 150 78 162 88 C178 98 184 156 178 208',
  w: 'M80 143 C92 136 108 128 124 114 C138 102 154 98 166 106 C180 118 182 164 178 208',
  l: 'M72 97 C80 92 86 114 100 126 C114 134 128 120 146 108 C164 106 180 138 180 172 C180 188 179 200 178 208',
  lfr: 'M72 97 C80 91 92 102 108 110 C132 116 154 124 168 146 C178 164 180 188 178 208',
  u: 'M66 124 C70 106 84 92 104 92 C130 94 156 116 170 146 C178 164 180 188 178 208',
  ou: 'M84 142 C98 134 112 120 126 102 C140 88 160 88 170 102 C182 118 182 164 178 208',
  gn: 'M70 140 C78 122 92 92 114 84 C136 80 158 104 170 144 C178 164 180 188 178 208',
};
const close = (d) => `${d} L92 208 C80 196 72 170 74 150 Z`;
// The mouth is a little more closed for th, t, ch…
function mouth(d) {
  const round = d.lips === 'round' || d.lips === 'tight';
  const out = round ? -9 : 0; // rounded lips go forward
  const gap = d.lips === 'tight' ? 5 : round ? 2 : 0;
  const skinTop = `M56 12 C46 26 40 40 30 52 C20 62 12 72 14 78 C16 84 28 84 34 86 C34 92 ${32 + out} 96 ${28 + out} 102 C${24 + out} 110 ${32 + out} ${116 + gap} ${42 + out} ${113 + gap} C50 110 52 104 56 100 L70 100 C74 92 84 84 100 78 C120 71 140 72 154 82 C164 90 172 100 175 114 C179 118 184 114 183 106 C181 90 172 78 176 66 C184 56 194 54 200 62 L204 208 L248 208 L248 12 Z`;
  const nose = 'M34 80 C54 74 72 66 96 62 C126 58 152 60 170 72';
  const lowLip = `M${42 + out} ${128 - gap} C${32 + out} ${125 - gap} ${25 + out} 131 ${28 + out} 140 C${31 + out} 147 36 149 37 155 C31 162 31 178 42 186 C58 196 80 196 92 208 L98 208 C82 188 66 166 63 142 L56 141 C50 141 49 131 ${42 + out} ${128 - gap} Z`;
  const kids = [
    s('path', { d: skinTop, class: 'm-skin' }), s('path', { d: nose, class: 'm-nose' }),
    s('path', { d: lowLip, class: 'm-skin' }),
    d.ghost ? s('path', { d: TONGUES[d.ghost], class: 'm-ghost' }) : null,
    s('path', { d: close(TONGUES[d.t]), class: 'm-tongue' }),
    s('path', { d: 'M56 100 L67 100 L64 116 L59 118 Z', class: 'm-tooth' }),
    s('path', { d: 'M57 142 L67 142 L63 128 L59 127 Z', class: 'm-tooth' }),
  ];
  const arrow = (p, cls = 'm-air') => s('path', { d: p, class: cls, 'marker-end': 'url(#m-head)' });
  if (d.air === 'mouth') kids.push(arrow(`M${22 + out} 121 L${0 + out} 121`));
  if (d.air === 'throat') kids.push(arrow('M192 190 C194 150 186 124 160 112 C130 102 100 108 78 116'), arrow('M24 121 L2 121'));
  if (d.air === 'nose') kids.push(arrow('M192 180 C192 140 190 100 182 84 C170 66 120 64 60 74 L20 92'));
  if (d.air === 'puff' || d.air === 'burst') for (const y of d.air === 'puff' ? [106, 121, 136] : [114, 128]) kids.push(arrow(`M${20 + out} 121 L${-6 + out} ${y}`));
  if (d.voice) kids.push(s('path', { d: 'M196 186 q5 -6 10 0 t10 0 t10 0', class: 'm-voice' }), s('path', { d: 'M196 197 q5 -6 10 0 t10 0 t10 0', class: 'm-voice' }));
  const svg = s('svg', { viewBox: '-26 6 262 204', class: 'sdraw', role: 'img', 'aria-label': 'Side view of the mouth, facing left' },
    s('defs', {}, s('marker', { id: 'm-head', viewBox: '0 0 8 8', refX: 5, refY: 4, markerWidth: 5, markerHeight: 5, orient: 'auto' }, s('path', { d: 'M0 0 L8 4 L0 8 Z', class: 'm-headp' }))), kids);
  const key = (cls, t) => h('li', {}, h('span', { class: `k ${cls}` }), t);
  return h('figure', { class: 'sfig' }, svg, h('ul', { class: 'skey' },
    key('k-tongue', 'the tongue in French'), d.ghost ? key('k-ghost', 'in English') : null,
    d.air ? key('k-air', { nose: 'air through the nose', puff: 'a puff of air', burst: 'air blocked, then released', throat: 'a breath from the throat' }[d.air] || 'the air') : null,
    key(d.voice ? 'k-voice' : 'k-mute', d.voice ? 'the throat vibrates' : 'the throat does not vibrate')));
}

// Lips from the front.
const LIPS = { spread: [36, 8, 'spread'], neutral: [27, 10, 'relaxed'], open: [29, 20, 'open'], round: [14, 12, 'rounded'] };
function lips(kind, sym) {
  const [w, o, label] = LIPS[kind];
  const t = kind === 'round' ? 10 : 8;
  return h('figure', { class: 'slip' }, s('svg', { viewBox: '-52 -36 104 72', role: 'img', 'aria-label': `Lips ${label}` },
    s('ellipse', { cx: 0, cy: 0, rx: w + t, ry: o + t, class: 'm-lip' }), s('ellipse', { cx: 0, cy: 0, rx: w, ry: o, class: 'm-hole' }),
    s('path', { d: `M${-w * 0.7} ${-o * 0.72} Q0 ${-o * 0.98} ${w * 0.7} ${-o * 0.72} L${w * 0.6} ${-o * 0.35} Q0 ${-o * 0.55} ${-w * 0.6} ${-o * 0.35} Z`, class: 'm-tooth' })),
  h('figcaption', {}, sym ? h('b', {}, sym) : null, ` ${label}`));
}
function vowel(d) {
  // The usual vowel chart: front on the left, closed at the top.
  const X = (x, y) => 34 + x * 200 + y * 74 * (1 - x);
  const Y = (y) => 26 + y * 130;
  const dot = ([sym, x, y], cls) => [s('circle', { cx: X(x, y), cy: Y(y), r: cls === 'v-fr' ? 15 : 12, class: cls }), text(X(x, y), Y(y) + 5, sym, `${cls}-t`)];
  const [a, b] = d.pts;
  const svg = s('svg', { viewBox: '0 0 268 182', class: 'sdraw', role: 'img', 'aria-label': 'Vowel chart: tongue forward on the left, mouth closed at the top' },
    s('defs', {}, s('marker', { id: 'm-head', viewBox: '0 0 8 8', refX: 5, refY: 4, markerWidth: 5, markerHeight: 5, orient: 'auto' }, s('path', { d: 'M0 0 L8 4 L0 8 Z', class: 'm-headp' }))),
    s('path', { d: `M${X(0, 0)} ${Y(0)} L${X(1, 0)} ${Y(0)} L${X(1, 1)} ${Y(1)} L${X(0, 1)} ${Y(1)} Z`, class: 'v-box' }),
    s('path', { d: `M${X(0.5, 0)} ${Y(0)} L${X(0.5, 1)} ${Y(1)} M${X(0, 0.5)} ${Y(0.5)} L${X(1, 0.5)} ${Y(0.5)}`, class: 'v-grid' }),
    text(X(0, 0) - 12, 11, 'tongue forward', 'v-lab', 'start'), text(X(1, 0) + 12, 11, 'back', 'v-lab', 'end'), text(134, 178, 'mouth open', 'v-lab'),
    d.en.flatMap((p) => dot(p, 'v-en')),
    d.glide ? s('path', { d: `M${X(a[1], a[2])} ${Y(a[2])} L${X(b[1], b[2])} ${Y(b[2])}`, class: 'v-glide' }) : null,
    d.pts.flatMap((p) => dot(p, 'v-fr')));
  return h('figure', { class: 'sfig' }, svg,
    h('ul', { class: 'skey' }, h('li', {}, h('span', { class: 'k k-fr' }), 'French'), h('li', {}, h('span', { class: 'k k-en' }), 'English')),
    h('div', { class: 'slips' }, d.lips.map((k, i) => lips(k, d.pts[i]?.[0]))));
}

function bars(d) {
  return h('figure', { class: 'sfig sbars' }, d.rows.map(([v, c, w]) => {
    const bar = h('span', { class: 'sbar' }, v);
    bar.style.width = `${w}px`;
    return h('div', { class: 'srowb', lang: 'fr' }, h('strong', {}, v + c), h('span', { class: 'sbarw' }, bar, h('span', { class: 'send' }, c)));
  }), h('figcaption', {}, 'Every syllable has the same weight; only the last one is a little longer.'));
}
const table = (d) => h('figure', { class: 'sfig stable' }, d.rows.map(([w, x]) => h('div', { lang: 'fr' }, h('strong', {}, w), h('span', { class: 'ipa' }, x))));
const beats = (d) => h('figure', { class: 'sfig sbeats' }, d.words.map((w) => h('div', { lang: 'fr' }, w.map((x) => h('span', { class: x === x.toUpperCase() && x !== 'ə' ? 'big' : '' }, x)))), h('figcaption', {}, 'Even syllables; the last one is a little longer.'));

export const draw = (d) => ({ mouth, vowel, bars, table, beats }[d.k](d));
