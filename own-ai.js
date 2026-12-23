// The learner's own AI for the free conversations: an account they have at an
// AI service, or a program on their computer. Their sentences go straight from
// this device to that service: our server never sees them, nor the key. The key
// stays in this browser, out of the backups. The free AIs (freetalk.js) stay
// the first choice. Only the addresses below are allowed by the page's
// security policy (index.html), so a key can't be sent elsewhere.
// Google's terms refuse Gemini in an app that people under 18 may use.
import { h } from './dom.js';
import { get, set } from './settings.js';
import { messages, checkMessages, parse, parseCheck, within } from './coach.js';

const KEY = 'si.own.v1';
const LOGIN = 'si.own.login.v1'; // while OpenRouter's page is open
const JSON_ONLY = { response_format: { type: 'json_object' } };
/**
 * keys: where a key is made; make: which options to choose; use: which models
 * can chat; first: the ones to propose, small and quick; usual: for a key kept
 * before models could be chosen. Names change often: the list always comes
 * from the service itself. always: what protects the learner, never dropped;
 * extra: wishes a model may refuse.
 */
export const AIS = {
  openrouter: {
    name: 'OpenRouter', by: 'OpenRouter', api: 'https://openrouter.ai/api/v1', keys: 'https://openrouter.ai/settings/keys', key: /^sk-or-\S{20,}$/, starts: 'sk-or-', login: true,
    hint: 'One account for nearly every AI (ChatGPT, Claude, Mistral…), with some free models.',
    make: ['Tap “Create” or “New Key”, and give it a name, for example Say it.', 'Credit limit: set a small one.', 'Don’t take a “Management” or “Provisioning” key: it can’t chat.'],
    use: (m) => /^~[^:]+(?::free)?$|^openrouter\/free$/.test(m.id) && !/google|gemini/.test(m.id) && Number(m.pricing?.prompt) >= 0, first: [/^~z-ai\/glm-latest:free$/, /^openrouter\/free$/],
    always: { provider: { data_collection: 'deny', zdr: true } }, extra: { reasoning: { effort: 'low' }, max_tokens: 1200 },
    data: 'Say it only accepts providers that promise not to record your sentences or use them. Some may keep a trace for a while, against abuse.',
  },
  chatgpt: {
    name: 'ChatGPT', by: 'OpenAI', api: 'https://api.openai.com/v1', keys: 'https://platform.openai.com/api-keys', key: /^sk-(?!ant-|or-)\S{20,}$/, starts: 'sk-', bill: true, usual: 'gpt-6-luna',
    make: ['Tap “Create new secret key”, and give it a name, for example Say it.', 'Owned by: You.', 'Permissions: All is the simplest. Or Restricted, with “Models” on Read and “Model capabilities” on Request.', 'Don’t take an “Admin” key.'],
    use: (m) => /^(?:gpt|chatgpt|o\d)/.test(m.id) && !/audio|realtime|image|tts|transcribe|search|embed|instruct|codex|\d{4}-\d\d-\d\d|-\d{4}$/.test(m.id), first: [/luna|nano/, /mini/],
    always: { store: false }, extra: { reasoning_effort: 'low', max_completion_tokens: 1200, ...JSON_ONLY },
    data: 'OpenAI doesn’t train its models on them, unless you agreed to it, but can keep them for 30 days against abuse.',
  },
  claude: {
    name: 'Claude', by: 'Anthropic', api: 'https://api.anthropic.com/v1', keys: 'https://platform.claude.com/settings/keys', key: /^sk-ant-\S{12,}$/, starts: 'sk-ant-', bill: true, usual: 'claude-haiku-5-5',
    make: ['Tap “Create key”. If other ways to connect are offered, choose “Somewhere else”.', 'Name: Say it.', 'Linked account: the line marked “(you)”.', 'Scope: your workspace (Default). Not “Organization”: the key wouldn’t work here.', 'Expires: a date of your own, a few months away. It can’t be changed later.', 'Don’t take an “Admin” key.'],
    use: (m) => /^claude/.test(m.id), first: [/haiku/], extra: { thinking: { type: 'disabled' } },
    data: 'By default, Anthropic doesn’t train on them and doesn’t keep the conversations, except for 30 days with some models.',
  },
  mistral: {
    name: 'Mistral', by: 'Mistral AI', api: 'https://api.mistral.ai/v1', keys: 'https://console.mistral.ai/api-keys', key: /^(?!sk-)\S{20,}$/, starts: '', usual: 'mistral-small-latest',
    hint: 'It has a free plan, with limits.',
    make: ['In Studio › API Keys, tap “New key”. Not a Vibe key.', 'Name: Say it.', 'Expiration: a date a few months away.', 'Connector access: “Shared connectors only”.', 'So that your sentences aren’t used for training: Admin › Privacy, and switch it off.'],
    use: (m) => m.capabilities?.completion_chat !== false && !/embed|moderation|ocr|transcribe|voxtral|code|devstral|\d{4}$/.test(m.id), first: [/small-latest/, /small|flash/], extra: { max_tokens: 1200, ...JSON_ONLY },
    data: 'Mistral can use them for training as long as the switch of the last step is on.',
  },
  groq: {
    name: 'Groq', by: 'Groq', api: 'https://api.groq.com/openai/v1', keys: 'https://console.groq.com/keys', key: /^gsk_\S{20,}$/, starts: 'gsk_',
    hint: 'Very quick, with limited free use.',
    make: ['Tap “Create API Key”, and give it a name, for example Say it.'],
    use: (m) => m.active !== false && !/whisper|tts|guard|orpheus|safeguard|compound/.test(m.id), first: [/gpt-oss-20b/, /gpt-oss/, /llama/], extra: { max_tokens: 1200 },
    data: 'By default, Groq doesn’t keep them, except for a time after a breakdown or abuse.',
  },
  local: {
    name: 'My computer', by: 'your computer', apis: ['http://localhost:11434/v1', 'http://localhost:1234/v1'], local: true,
    hint: 'For an AI installed (Ollama, LM Studio) on the computer where you use Say it. Nothing leaves it.',
    use: (m) => !/embed/.test(m.id), first: [/./], extra: { max_tokens: 1200 },
  },
};

// ---------------------------------------------------------------- the key
const read = (k) => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch { return null; } };
const write = (k, v) => { try { if (v) localStorage.setItem(k, JSON.stringify(v)); else localStorage.removeItem(k); } catch { /* storage blocked: for this visit only */ } };
let here = null; // storage blocked
/** { who, key, model, api }, or null. */
function kept() {
  const v = read(KEY) || here;
  const ai = v && Object.hasOwn(AIS, v.who) ? AIS[v.who] : null;
  const model = typeof v?.model === 'string' && v.model ? v.model : ai?.usual;
  if (!ai || !model) return null;
  if (ai.local) return ai.apis.includes(v.api) ? { who: v.who, key: '', model, api: v.api } : null;
  return typeof v.key === 'string' && ai.key.test(v.key) ? { who: v.who, key: v.key, model, api: ai.api } : null;
}
/** The AI connected on this device: { name, by… }, or null. */
export const connected = () => { const v = kept(); return v && AIS[v.who]; };
function keep(v) { here = v; plain = false; write(KEY, v); }
export function forget() { here = null; write(KEY, null); write(LOGIN, null); }
/** "OpenRouter · gpt-mini": for the screens. */
const label = (v) => `${AIS[v.who].name} · ${v.model.replace(/^~?[\w-]+\//, '').replace(/^free$/, 'free models')}`;

// ------------------------------------------------------------- talking to it
/** What went wrong, in one word: 'key', 'credit', 'slow down', 'model',
    'private' (nobody offers this model without keeping the text), 'offline', 'busy'. */
export function problem(status, text = '') {
  if (/data policy/i.test(text)) return 'private';
  if (status === 402 || /insufficient|billing|credit|payment/i.test(text)) return 'credit';
  if (status === 401 || status === 403 || /api key|x-api-key/i.test(text)) return 'key';
  if (status === 429) return /quota/i.test(text) ? 'credit' : 'slow down';
  return status === 404 ? 'model' : 'busy';
}
const WORDS = {
  key: 'The key is refused. Check that it is complete, and still active.',
  credit: 'The account has no credit left, or its limit is reached.',
  'slow down': 'Too many requests in a short time. Wait a minute.',
  model: 'You don’t have access to this model. Choose another one.',
  private: 'Nobody offers this model without keeping your sentences, so nothing was sent to it. Choose another one.',
  offline: 'No answer. Check your connection.',
  busy: 'The service could not answer. Try again in a moment.',
};
const say = (e) => WORDS[e?.message] || WORDS.busy;
async function call(v, path, body, ms) {
  const own = v.who === 'claude'
    ? { 'x-api-key': v.key, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' }
    : v.key ? { authorization: `Bearer ${v.key}` } : {};
  let res;
  try {
    res = await fetch(`${v.api}${path}`, { method: body ? 'POST' : 'GET', headers: { ...own, ...(body ? { 'content-type': 'application/json' } : {}) }, credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer', cache: 'no-store', signal: AbortSignal.timeout(ms), ...(body ? { body: JSON.stringify(body) } : {}) });
  } catch { throw new Error('offline'); }
  const text = await res.text();
  if (!res.ok) throw Object.assign(new Error(problem(res.status, text)), { status: res.status });
  try { return JSON.parse(text); } catch { throw new Error('busy'); }
}

/** The models of this account that can chat, newest first: [{ id, name, cost }]. */
export async function models(v) {
  const d = await call(v, v.who === 'claude' ? '/models?limit=100' : '/models', null, 15000);
  const when = (m) => Number(m.created) || Date.parse(m.created_at) / 1000 || 0;
  return (Array.isArray(d.data) ? d.data : []).filter((m) => typeof m?.id === 'string').filter(AIS[v.who].use)
    .sort((a, b) => when(b) - when(a) || (a.id < b.id ? 1 : -1))
    .map((m) => ({ id: m.id, name: String(m.display_name || m.name || m.id).slice(0, 80), cost: m.pricing ? sceneCost(m.pricing) : null }));
}
/** About what a ten-sentence scene costs, in cents of a dollar (18,000 tokens read, 2,500 written). */
export const sceneCost = (p) => (Number(p.prompt) * 18000 + Number(p.completion) * 2500) * 100;
/** The one to propose first. */
export function propose(ai, list) {
  for (const re of ai.first) { const m = list.find((x) => re.test(x.id)); if (m) return m.id; }
  return list[0]?.id || '';
}

let plain = false; // this model refuses our extra wishes
/** The answer to [system, ...turns]. */
export async function chat(v, [first, ...rest], ms) {
  const ai = AIS[v.who];
  // These services want the learner's side to speak first.
  const turns = [...(rest[0].role === 'user' ? [] : [{ role: 'user', content: '(The scene starts.)' }]), ...rest];
  const claude = v.who === 'claude';
  const base = claude ? { model: v.model, max_tokens: 1200, system: first.content, messages: turns } : { model: v.model, messages: [first, ...turns], ...ai.always };
  const ask = (extra) => call(v, claude ? '/messages' : '/chat/completions', { ...base, ...extra }, ms);
  let d;
  try { d = await ask(plain ? {} : ai.extra); } catch (e) {
    if (plain || e.message !== 'busy' || (e.status !== 400 && e.status !== 422)) throw e;
    d = await ask({});
    plain = true;
  }
  if (claude) return d?.stop_reason === 'refusal' ? '' : (Array.isArray(d?.content) ? d.content : []).filter((x) => x.type === 'text').map((x) => x.text).join('');
  const c = d?.choices?.[0]?.message?.content;
  return typeof c === 'string' ? c : Array.isArray(c) ? c.map((x) => x.text || '').join('') : '';
}

/** One turn: { reply, goals (from 1), check }, like the online helper. */
export async function askOwn(scene, history, done) {
  const v = kept();
  if (!v) throw new Error('key');
  const talk = history.slice(-9);
  const heard = talk.at(-1).text;
  const check = chat(v, checkMessages(scene, talk.at(-2)?.text, heard), 12000).then((raw) => parseCheck(raw, heard)).catch(() => ({ kind: 'none' }));
  const out = parse(await chat(v, messages(scene, talk, done), 14000), scene, talk);
  if (!out) throw new Error('busy');
  return { ...out, check: await within(check, 4000).catch(() => ({ kind: 'none' })) };
}

/** Why it stopped, in the learner's words; '' when trying again is enough. */
export const trouble = (e) => (['key', 'credit', 'model', 'private'].includes(e.message) ? `${connected()?.name || 'Your AI'}: ${WORDS[e.message]} The scene goes on with its written lines.` : '');

// ------------------------------------------- connecting without copying a key
const b64 = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const random = () => b64(crypto.getRandomValues(new Uint8Array(32)));
/** The address of OpenRouter's own page, where the learner says yes. The key it
    makes has a small limit and an end date, which they can change there. */
export async function loginUrl(back) {
  const verifier = random();
  const state = random();
  write(LOGIN, { verifier, state, at: Date.now() });
  const challenge = b64(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
  return `https://openrouter.ai/auth?${new URLSearchParams({ callback_url: back, code_challenge: challenge, code_challenge_method: 'S256', state, key_label: 'Say it', limit: '5', expiration: '90-days' })}`;
}
/** Back from that page: the code becomes a key. Only for a request made here, minutes ago. */
export async function finishLogin(params) {
  const asked = read(LOGIN);
  write(LOGIN, null);
  const code = params.get('code') || '';
  if (!asked || !code || code.length > 300 || params.get('state') !== asked.state || Date.now() - asked.at > 15 * 60e3) throw new Error('key');
  const { api, key: shape } = AIS.openrouter;
  const { key } = await call({ who: 'openrouter', key: '', api }, '/auth/keys', { code, code_verifier: asked.verifier, code_challenge_method: 'S256' }, 15000);
  if (!shape.test(key || '')) throw new Error('key');
  return { who: 'openrouter', key, api };
}
let waiting = null; // connected on OpenRouter's page: the model is still to choose
let failed = '';
export function resume(found, error = '') { waiting = found; failed = error; }

// --------------------------------------------------------------- the card
const btn = (cls, t, fn) => h('button', { type: 'button', class: cls, onclick: fn }, t);
const link = (u, t) => h('a', { href: u, target: '_blank', rel: 'noopener noreferrer' }, t);
const price = (c) => (c === null ? '' : c === 0 ? ' · free' : c < 0.1 ? ' · under 0.1 cent a scene' : ` · about ${c.toLocaleString('en-GB', { maximumFractionDigits: c < 1 ? 1 : 0 })} cent${c >= 1.5 ? 's' : ''} a scene`);
/** Connect, or see and remove, one's own AI. done(): connected; other(): back to the free ones. */
export function ownCard(done, other) {
  // Shown inside another site, someone else could guide the taps.
  if (window.top !== window.self) return h('p', { class: 'note' }, 'Open Say it directly to connect your AI.');
  const box = h('section', { class: 'card ftsetup own' });
  const put = (...x) => box.replaceChildren(...x.flat().filter(Boolean));
  const back = () => (other ? btn('link-btn', '← Use the free AI', other) : null);

  function mine() {
    const v = kept();
    const ai = AIS[v.who];
    const state = h('p', { class: 'note', role: 'status' });
    put(h('p', {}, h('b', {}, `✓ ${ai.name} is connected.`), ` ${label(v).split(' · ')[1]}`), h('p', { class: 'note' }, ai.local ? 'Your sentences stay on your computer.' : `Your sentences go straight to ${ai.by}, with your key, on your account.`), state,
      h('div', { class: 'row' }, btn('ghost', 'Test it', () => test(v, state)), btn('ghost', 'Change model', () => pick(v)), btn('ghost', ai.local ? 'Disconnect' : 'Remove the key from this device', () => { forget(); choose(); })),
      ai.local ? null : h('p', { class: 'note' }, 'To cancel the key everywhere, delete it too ', link(ai.keys, `at ${ai.by}`), '.'));
  }
  async function test(v, state) {
    state.textContent = 'Testing…';
    const t = performance.now();
    try {
      if (!(await chat(v, [{ role: 'system', content: 'Answer in JSON: {"reply":"one word"}' }, { role: 'user', content: 'Say hello.' }], 25000)).trim()) throw new Error('busy');
      const s = (performance.now() - t) / 1000;
      state.textContent = `Your AI answers in ${s.toFixed(1)} s.${s > 6 ? ' That is slow for a conversation: try a smaller model.' : ''}`;
      return true;
    } catch (e) { state.textContent = say(e); return false; }
  }
  /** The key works: which model? */
  async function pick(v) {
    const ai = AIS[v.who];
    put(h('p', { class: 'note', role: 'status' }, 'Your models are coming…'));
    let list;
    try { list = await models(v); if (!list.length) throw new Error('model'); } catch (e) {
      if (waiting) { waiting = null; failed = say(e); choose(); } else form(v.who, say(e));
      return;
    }
    const field = h('select', { class: 'gsearch', id: 'own-model' }, list.map((m) => h('option', { value: m.id }, `${m.name}${price(m.cost)}`)));
    field.value = list.some((m) => m.id === v.model) ? v.model : propose(ai, list);
    const state = h('p', { class: 'note', role: 'status' });
    const ok = btn('primary big', 'Use this model', async () => {
      const next = { who: v.who, key: v.key, api: v.api, model: field.value };
      ok.disabled = true;
      const good = await test(next, state);
      ok.disabled = false;
      if (!good || !box.isConnected) return;
      keep(next);
      waiting = null;
      if (get('talk') !== 'own') set('talk', 'own');
      if (done) done(); else mine();
    });
    put(h('label', { for: 'own-model' }, h('b', {}, `${ai.name}: which model?`)), field,
      h('p', { class: 'note' }, v.who === 'openrouter' ? 'A small model is enough. Free models have a daily limit, and often keep the sentences: Say it then refuses to use them.' : ai.local ? 'The bigger the model, the better it is, and the slower.' : 'A small model is enough, and answers faster.'),
      state, h('div', { class: 'row' }, ok, btn('link-btn', 'Cancel', () => { waiting = null; if (kept()) mine(); else choose(); })));
  }
  function form(who, error = '') {
    const ai = AIS[who];
    const state = h('p', { class: 'note', role: 'status' }, error);
    const others = btn('link-btn', '← Another service', () => choose());
    if (ai.local) {
      const go = btn('primary big', 'Find my AI', async () => {
        go.disabled = true;
        state.textContent = 'Searching…';
        for (const api of ai.apis) { try { await models({ who, key: '', api }); pick({ who, key: '', api }); return; } catch { /* the next one */ } }
        go.disabled = false;
        state.textContent = 'No AI found on this computer.';
      });
      put(h('h2', {}, ai.name), h('p', { class: 'note' }, ai.hint, ' The program must allow this site: start Ollama with ', h('code', {}, `OLLAMA_ORIGINS=${location.origin}`), '; in LM Studio, switch on “CORS” in the server’s settings.'), state, h('div', { class: 'row' }, go), others);
      return;
    }
    const field = h('input', { type: 'password', class: 'gsearch', 'aria-label': `Your ${ai.name} API key`, placeholder: ai.starts ? `API key: ${ai.starts}…` : 'API key', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', maxlength: '400' });
    const go = h('button', { type: 'submit', class: 'primary big' }, 'Connect');
    const f = h('form', { class: 'ownform' }, field, go);
    f.addEventListener('submit', (e) => {
      e.preventDefault();
      const key = field.value.trim();
      if (/^sk-(?:ant-)?admin/.test(key)) { field.value = ''; state.textContent = 'This is an “Admin” key: it runs the account and can’t chat. Create an ordinary key.'; return; }
      if (!ai.key.test(key)) { state.textContent = `This doesn’t look like a ${ai.name} API key${ai.starts ? `: it starts with ${ai.starts}` : ''}. Or a piece is missing.`; return; }
      field.value = '';
      pick({ who, key, api: ai.api });
    });
    put(h('h2', {}, ai.name), h('p', {}, link(ai.keys, `Create a key at ${ai.by}`), ', then paste it here.', ai.hint ? ` ${ai.hint}` : '', ai.bill ? ` The API is billed apart: a ${ai.name} subscription isn’t enough.` : ''),
      h('details', { class: 'treal' }, h('summary', {}, 'Which options should I choose?'), h('ol', { class: 'phow' }, ai.make.map((t) => h('li', {}, t))), h('p', { class: 'note' }, 'Copy the key at once: it is shown only once.')),
      h('p', { class: 'note' }, h('b', {}, 'Your sentences. '), ai.data), f, state, others);
  }
  function choose() {
    const error = failed;
    failed = '';
    const easy = AIS.openrouter;
    const go = btn('primary big', 'Connect in one tap →', async () => { go.disabled = true; location.assign(await loginUrl(`${location.origin}${location.pathname}?m=ai`)); });
    put(h('h2', {}, 'Your own AI'), error ? h('p', { role: 'status' }, error) : null,
      h('p', {}, h('b', {}, `With ${easy.name}. `), easy.hint, ' You sign in on their page, you accept, and you come back here. No key to copy.'), h('div', { class: 'row' }, go),
      h('details', { class: 'treal' }, h('summary', {}, 'I already have a key, or an AI on my computer'), h('div', { class: 'row ownlist' }, Object.entries(AIS).map(([id, x]) => btn('ghost small', x.name, () => form(id))))),
      h('ul', { class: 'ftfacts' },
        h('li', {}, 'Check the service’s minimum age: most of these accounts are for adults.'),
        h('li', {}, 'You pay the service, not us: usually less than a cent per conversation.'),
        h('li', {}, 'Your sentences go straight to your AI. They don’t pass through us.'),
        h('li', {}, 'The key is kept in this browser only. Keep a small spending limit: someone who uses your device could read it.')),
      h('p', { class: 'note' }, easy.data.replace('Say it', 'With OpenRouter, Say it')), back());
  }
  if (waiting) pick(waiting); else if (kept()) mine(); else choose();
  return box;
}
