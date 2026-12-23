// Atelier · Shadowing: listen to a real person, say it the same way right
// after, compare. Sentences come live from Tatoeba (recorded by volunteers,
// with French translations), by theme. Your voice never leaves the device.
import { h } from './dom.js';
import { api } from './api.js';
import { playUrl, stopAudio, isSlow, setSlow } from './audio.js';
import { loadSentences } from './sentences.js';
import { sayIt } from './sayit.js';

let themes = null;
const state = { theme: null, list: null, i: 0, hide: false };
let myUrl = null;
let recorder = null;

async function loadThemes() {
  if (themes) return themes;
  const r = await fetch('shadowing.json');
  if (!r.ok) throw new Error(String(r.status));
  themes = (await r.json()).themes;
  return themes;
}

function recorderButtons(sentence) {
  if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
    return h('p', { class: 'note' }, 'Your browser can’t record: repeat out loud right after the voice.');
  }
  const mine = h('button', { type: 'button', class: 'ghost', disabled: !myUrl }, 'My voice');
  const both = h('button', { type: 'button', class: 'ghost', disabled: !myUrl }, 'Original, then me');
  const rec = h('button', { type: 'button', class: 'recbtn', 'aria-label': 'Record me' }, h('span', { class: 'dot', 'aria-hidden': 'true' }), 'Record me');
  const hint = h('p', { class: 'note', 'aria-live': 'polite' });
  mine.addEventListener('click', () => myUrl && playUrl(myUrl, mine));
  both.addEventListener('click', async () => {
    if (!myUrl) return;
    await playOriginal(both, true);
    playUrl(myUrl, both);
  });
  rec.addEventListener('click', async () => {
    if (recorder?.state === 'recording') { recorder.stop(); return; }
    stopAudio();
    let stream;
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch {
      hint.textContent = 'Microphone blocked: allow it in your browser settings.';
      return;
    }
    const chunks = [];
    recorder = new MediaRecorder(stream);
    recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    recorder.onstop = () => {
      stream.getTracks().forEach((t) => t.stop());
      if (myUrl) URL.revokeObjectURL(myUrl);
      myUrl = URL.createObjectURL(new Blob(chunks, { type: recorder.mimeType }));
      rec.classList.remove('on');
      rec.lastChild.textContent = 'Record again';
      mine.disabled = both.disabled = false;
      hint.textContent = 'Listen to yourself, then compare with the original.';
      playUrl(myUrl, mine);
    };
    recorder.start();
    rec.classList.add('on');
    rec.lastChild.textContent = 'Stop';
    hint.textContent = 'Speak… (stops by itself)';
    // Long enough for the sentence said slowly, never more than 10 s.
    const ms = Math.min(10000, 2500 + sentence.split(/\s+/).length * 450);
    setTimeout(() => recorder?.state === 'recording' && recorder.stop(), ms);
  });
  return [h('div', { class: 'row recrow' }, rec, mine, both), hint];
}

let current = null;
function playOriginal(btn, wait = false) {
  if (!current) return null;
  const p = playUrl(api.sentenceSources(current), btn);
  if (!wait) return p;
  // Resolve when the recording ends (playUrl returns once it starts).
  return new Promise((resolve) => {
    const check = () => (btn.classList.contains('on') ? setTimeout(check, 150) : resolve());
    setTimeout(check, 400);
  });
}

function player(root, ctx, render) {
  const s = state.list[state.i];
  current = s;
  if (myUrl) { URL.revokeObjectURL(myUrl); myUrl = null; }
  const play = h('button', { type: 'button', class: 'play bigplay' }, h('span', { class: 'ic', 'aria-hidden': 'true' }), 'Listen');
  play.addEventListener('click', () => playOriginal(play));
  const slow = h('button', { type: 'button', class: 'ghost small', 'aria-pressed': String(isSlow()) }, 'Slow');
  slow.addEventListener('click', () => { setSlow(!isSlow()); slow.setAttribute('aria-pressed', String(isSlow())); });
  const hide = h('button', { type: 'button', class: 'ghost small', 'aria-pressed': String(state.hide) }, 'Hide the text');
  const text = h('div', { class: `shtext${state.hide ? ' masked' : ''}` },
    h('p', { class: 'shen', lang: 'fr' }, s.fr),
    s.en ? h('p', { class: 'en' }, s.en) : null);
  hide.addEventListener('click', () => { state.hide = !state.hide; hide.setAttribute('aria-pressed', String(state.hide)); text.classList.toggle('masked', state.hide); });
  const t = themes.find((x) => x.id === state.theme);
  const prev = h('button', { type: 'button', class: 'ghost', disabled: state.i === 0 }, '← Previous');
  const next = h('button', { type: 'button', class: 'ghost', disabled: state.i >= state.list.length - 1 }, 'Next →');
  prev.addEventListener('click', () => { state.i--; render(); });
  next.addEventListener('click', () => { state.i++; render(); });
  // The next recording starts downloading now: no wait when you move on.
  const nx = state.list[state.i + 1];
  if (nx) for (const u of api.sentenceSources(nx)) { const a = new Audio(); a.preload = 'auto'; a.src = u; }
  return [
    h('div', { class: 'row shtop' },
      h('button', { type: 'button', class: 'link-btn', onclick: () => { state.list = null; render(); } }, '← Themes'),
      h('span', { class: 'gkicker' }, `${t.title} · ${state.i + 1} / ${state.list.length}`)),
    h('section', { class: 'card shcard' },
      h('ol', { class: 'steps' }, h('li', {}, 'Listen'), h('li', {}, 'Repeat with it or right after'), h('li', {}, 'Compare')),
      text,
      h('div', { class: 'row' }, play, sayIt(s.fr), slow, hide),
      recorderButtons(s.fr),
      h('p', { class: 'credit' }, h('span', { class: 'tag human-tag' }, 'human voice'), ` ${s.audio.author || 'anonyme'} · ${s.audio.license} · Tatoeba`)),
    h('div', { class: 'row gnav' }, prev, next),
  ];
}

async function openTheme(t, render, root) {
  state.theme = t.id;
  state.i = 0;
  root.querySelector('.shgrid')?.setAttribute('aria-busy', 'true');
  const { human } = await loadSentences(t.forms, { limit: 15 }).catch(() => ({ human: [] }));
  state.list = human.filter((s) => s.fr.split(/\s+/).length <= 14);
  if (!state.list.length) {
    state.list = null;
    render('No recorded sentences for now (Tatoeba is not answering). Try again in a moment.');
    return;
  }
  render();
}

export async function mountShadowing(root, ctx) {
  root.replaceChildren(h('div', { class: 'skel big' }));
  try { await loadThemes(); } catch {
    root.replaceChildren(h('p', { class: 'msg' }, 'The themes could not be loaded. Check your connection.'));
    return;
  }
  const render = (msg = '') => {
    const head = h('div', { class: 'vhead' }, ctx.header(),
      h('p', { class: 'note' }, 'Shadowing: listen to a real voice and follow it like its shadow, with the same rhythm and the same melody. A few minutes a day is enough.'));
    if (!state.list) {
      const grid = h('div', { class: 'shgrid' }, themes.map((t, i) => {
        const b = h('button', { type: 'button', class: `shtile t${i % 8}` }, h('strong', {}, t.title), h('span', {}, t.desc));
        b.addEventListener('click', () => { b.classList.add('busy'); openTheme(t, render, root); });
        return b;
      }));
      root.replaceChildren(...[head, msg ? h('p', { class: 'msg' }, msg) : null, h('h2', {}, 'Choose a theme'), grid,
        h('p', { class: 'note' }, 'Sentences recorded by Tatoeba volunteers. Your voice stays on this device.')].filter(Boolean));
      return;
    }
    root.replaceChildren(head, ...player(root, ctx, render));
    root.querySelector('.bigplay')?.focus({ preventScroll: true });
  };
  render();
  return () => { stopAudio(); if (recorder?.state === 'recording') recorder.stop(); };
}
