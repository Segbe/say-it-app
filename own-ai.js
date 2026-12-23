// The learner's own AI: Claude, ChatGPT or Mistral, with a key from their own
// account. Their sentences go straight from this device to that company: our
// server never sees them, nor the key. The key stays in this browser, out of
// the backups. The free AIs (freetalk.js) stay the first choice.
// Google's terms refuse Gemini in an app that people under 18 may use.
import { h } from './dom.js';
import { get, set } from './settings.js';
import { messages, checkMessages, parse, parseCheck, within } from './coach.js';

const KEY = 'si.own.v1';
const text = { type: 'string' };
const shape = (properties) => ({ type: 'object', properties, required: Object.keys(properties), additionalProperties: false });
const TALK = shape({ goals: { type: 'array', items: { type: 'integer' } }, reply: text });
const CHECK = shape({ kind: { type: 'string', enum: ['sound', 'french', 'habit', 'none'] }, word: text, better: text, correction: text, why: text });

const bearer = (key) => ({ authorization: `Bearer ${key}` });
const chat = (o) => o?.choices?.[0]?.message?.content;
/** Same addresses in the page's connect-src (index.html). */
export const AIS = {
  claude: {
    name: 'Claude', by: 'Anthropic', api: 'https://api.anthropic.com/v1/', path: 'messages', starts: 'sk-ant-',
    keys: 'https://platform.claude.com/settings/keys',
    note: 'The API is billed apart from a Claude subscription. Max and Team plans include some credit for it.',
    head: (key) => ({ 'x-api-key': key, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' }),
    body: ([first, ...rest], schema, max) => ({ model: 'claude-haiku-5-5', max_tokens: max, thinking: { type: 'disabled' }, system: first.content, messages: rest, output_config: { format: { type: 'json_schema', schema } } }),
    read: (o) => o?.stop_reason !== 'refusal' && o?.content?.find((x) => x.type === 'text')?.text,
  },
  chatgpt: {
    name: 'ChatGPT', by: 'OpenAI', api: 'https://api.openai.com/v1/', path: 'chat/completions', starts: 'sk-',
    keys: 'https://platform.openai.com/api-keys',
    note: 'The API is billed apart from a ChatGPT subscription.',
    head: bearer, read: chat,
    body: (list, schema, max) => ({ model: 'gpt-6-luna', max_completion_tokens: max, reasoning_effort: 'none', store: false, messages: list, response_format: { type: 'json_object' } }),
  },
  mistral: {
    name: 'Mistral', by: 'Mistral AI', api: 'https://api.mistral.ai/v1/', path: 'chat/completions', starts: '',
    keys: 'https://console.mistral.ai/api-keys',
    note: 'It has a free plan, with limits. On that plan your sentences may be used to train its models, unless you switch that off in your Mistral account.',
    head: bearer, read: chat,
    body: (list, schema, max) => ({ model: 'mistral-small-latest', max_tokens: max, messages: list, response_format: { type: 'json_object' } }),
  },
};

// ---------------------------------------------------------------- the key
let here = null; // storage blocked: for this visit only
function kept() {
  let v = here;
  try { v = JSON.parse(localStorage.getItem(KEY) || 'null') || here; } catch { /* damaged or blocked */ }
  return v && Object.hasOwn(AIS, v.who) && typeof v.key === 'string' && v.key ? v : null;
}
/** The AI connected on this device: { name, by… }, or null. */
export const connected = () => { const v = kept(); return v && AIS[v.who]; };
function keep(who, key) { here = { who, key }; try { localStorage.setItem(KEY, JSON.stringify(here)); } catch { /* this visit only */ } }
export function forget() { here = null; try { localStorage.removeItem(KEY); } catch { /* nothing kept */ } }

/** One request. Throws 'key', 'credit' or 'busy'. */
async function call(who, key, path, body, ms) {
  const ai = AIS[who];
  const res = await fetch(ai.api + path, { method: body ? 'POST' : 'GET', headers: { ...ai.head(key), ...(body ? { 'content-type': 'application/json' } : {}) }, credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(ms), ...(body ? { body: JSON.stringify(body) } : {}) });
  if (res.ok) return res.json();
  const said = await res.text().catch(() => '');
  throw new Error(res.status === 401 ? 'key' : res.status === 402 || /credit balance|insufficient_quota|billing/i.test(said) ? 'credit' : 'busy');
}

/** One turn: { reply, goals (from 1), check }, like the online helper. */
export async function askOwn(scene, history, done) {
  const v = kept();
  if (!v) throw new Error('key');
  const ai = AIS[v.who];
  const talk = history.slice(-9);
  const run = async ([first, ...rest], schema, max, ms) => {
    // These services want the learner's side to speak first.
    const list = [first, ...(rest[0].role === 'user' ? [] : [{ role: 'user', content: '(The scene starts.)' }]), ...rest];
    return ai.read(await call(v.who, v.key, ai.path, ai.body(list, schema, max), ms)) || '';
  };
  const heard = talk.at(-1).text;
  const check = run(checkMessages(scene, talk.at(-2)?.text, heard), CHECK, 500, 12000).then((raw) => parseCheck(raw, heard)).catch(() => ({ kind: 'none' }));
  const out = parse(await run(messages(scene, talk, done), TALK, 500, 14000), scene, talk);
  if (!out) throw new Error('busy');
  return { ...out, check: await within(check, 4000).catch(() => ({ kind: 'none' })) };
}

/** Why it stopped, in the learner's words; '' when trying again is enough. */
export const trouble = (e) => {
  const { name } = connected() || { name: 'Your AI' };
  return { key: `${name} doesn’t accept the key any more. Check it in Settings. The scene goes on with its written lines.`, credit: `Your ${name} account has no API credit left. The scene goes on with its written lines.` }[e.message] || '';
};

// --------------------------------------------------------------- the card
/** Connect, or see and remove, one's own AI. done(): connected; other(): back to the free ones. */
export function ownCard(done, other) {
  const box = h('section', { class: 'card ftsetup own' });
  let who = kept()?.who || 'claude';
  const btn = (cls, t, fn) => h('button', { type: 'button', class: cls, onclick: fn }, t);
  function draw() {
    const mine = connected();
    if (mine) {
      box.replaceChildren(h('p', {}, h('b', {}, `${mine.name} is connected.`), ` Your sentences go straight to ${mine.by}, with your key, on your account.`),
        h('div', { class: 'row' }, btn('ghost', 'Remove the key from this device', () => { forget(); draw(); })));
      return;
    }
    const ai = AIS[who];
    const pick = h('div', { class: 'segs', role: 'group', 'aria-label': 'Your AI' }, Object.entries(AIS).map(([id, x]) => { const b = btn('seg', x.name, () => { who = id; draw(); }); b.setAttribute('aria-pressed', String(id === who)); return b; }));
    const field = h('input', { type: 'password', class: 'gsearch', 'aria-label': `Your ${ai.name} API key`, placeholder: ai.starts ? `API key: ${ai.starts}…` : 'API key', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', maxlength: '300' });
    const state = h('p', { class: 'note', role: 'status' });
    const go = h('button', { type: 'submit', class: 'primary big' }, 'Connect');
    const form = h('form', { class: 'ownform' }, field, go);
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const key = field.value.trim();
      if (!/^[\x21-\x7e]{16,300}$/.test(key) || !key.startsWith(ai.starts)) { state.textContent = `This doesn’t look like a ${ai.name} API key${ai.starts ? `: it starts with ${ai.starts}` : ''}.`; return; }
      go.disabled = true;
      state.textContent = 'Checking the key…';
      try { await call(who, key, 'models', null, 12000); } catch (err) {
        go.disabled = false;
        state.textContent = err.message === 'key' ? `${ai.name} doesn’t accept this key.` : 'The key could not be checked: it was refused, or the connection failed. Look at it again.';
        return;
      }
      if (!box.isConnected) return;
      keep(who, key);
      if (get('talk') !== 'own') set('talk', 'own');
      if (done) done(); else draw();
    });
    box.replaceChildren(...[h('h2', {}, 'Your own AI'), pick,
      h('ul', { class: 'ftfacts' },
        h('li', {}, h('a', { href: ai.keys, target: '_blank', rel: 'noopener noreferrer' }, `Create an API key at ${ai.by}`), ' (adults only), with a spending limit, then paste it here.'),
        h('li', {}, `You pay ${ai.by}, not us: usually less than a cent per conversation. ${ai.note}`),
        h('li', {}, `Your sentences go straight to ${ai.by}, under its terms. They don’t pass through us.`),
        h('li', {}, 'The key is kept in this browser only. Don’t do this on a shared device.')),
      form, state, other ? btn('link-btn', '← Use the free AI', other) : null].filter(Boolean));
  }
  draw();
  return box;
}
