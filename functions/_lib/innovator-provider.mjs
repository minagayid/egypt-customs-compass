/**
 * The one place Innovator asks a model for text, and the two free providers it
 * may ask, in order: Groq first, then the Workers AI binding.
 *
 * Why two: the Workers AI binding is free with no key, but its free daily
 * allowance is shared by the whole account and runs out; when it did, every
 * model in the chain failed in a fifth of a second and the page could only say
 * that the models had failed. Groq's free tier is keyed, so a deployment that
 * holds the key answers even after the binding's allowance is gone, and a
 * deployment without the key falls back to exactly what it did before.
 *
 * Nothing here decides anything about a concept. It sends messages, classifies
 * what came back, and records what each provider did, so a failure names the
 * reason instead of reporting four dead models.
 */

const GROQ = {
  name: 'groq',
  envKey: 'GROQ_API_KEY',
  endpoint: 'https://api.groq.com/openai/v1/chat/completions',
  model: 'openai/gpt-oss-120b',
};

const WORKERS = {
  name: 'workers-ai',
  envKey: 'AI',
  model: '@cf/meta/llama-3.3-70b-instruct-fp8-fast',
};

/* A third free door, after the other two. Groq's day is a hundred requests and
   the binding's is ten thousand neurons; when both are spent the page went dark
   until midnight. OpenRouter's free models have their own day, so the chain now
   has one more place to answer from. */
const OPENROUTER = {
  name: 'openrouter',
  envKey: 'OPENROUTER_API_KEY',
  endpoint: 'https://openrouter.ai/api/v1/chat/completions',
  model: 'z-ai/glm-5.3:free',
};

/* A model we serve ourselves. llama.cpp's server speaks the OpenAI chat shape, so this
   provider is Groq's call with a URL that comes from the deployment instead of a vendor.
   It exists because every door in this chain belongs to somebody else: Groq's hundred
   requests, the binding's ten thousand neurons, OpenRouter's free day. A machine of our
   own has no daily cap and no key to run out, so when one is configured it goes first and
   the vendors become the fallback rather than the only route.
   Nothing changes when LOCAL_MODEL_URL is unset: the chain is exactly what it was. */
const LOCAL = {
  name: 'local',
  envKey: 'LOCAL_MODEL_URL',
  /* What llama.cpp reports when asked for its model list; only a default, because the
     deployment names its own with LOCAL_MODEL_ID. */
  model: 'qwen3-4b-lora',
};

/* The models a caller may name, per provider. A closed list, not a pass-through:
   a batch job that names a model must not be able to point this route at any id
   on the account, and a model the deployment cannot serve should fail as a bad
   request rather than as a provider error halfway through a run.
   The Workers AI figures are Cloudflare's own neuron prices per million tokens
   (26,668 in / 204,805 out for the 70B; 4,119 / 34,868 for the 8B; 4,625 / 30,475
   for the 3B), which is why a translation job would rather not use the 70B. */
export const MODELS = {
  groq: ['openai/gpt-oss-120b', 'qwen/qwen3.8-27b', 'openai/gpt-oss-20b'],
  'workers-ai': [
    '@cf/meta/llama-3.3-70b-instruct-fp8-fast',
    '@cf/meta/llama-3.1-8b-instruct-fp8-fast',
  ],
  /* Empty on purpose. A free id goes in here only after a real call through this
     route answered with it, and none has yet: glm-5.3:free and gemma-4-26b:free
     both came back 429 from upstream and liquid/lfm-3-1.7b:free answered with no
     text at all. The chain still uses the default below as its third door; what
     this stops is a batch job naming an id nobody has seen answer. */
  openrouter: [],
  /* Not a closed list: the deployment names its own model id, and a machine we run
     cannot serve an id the operator did not load. */
  local: [],
};

/* How many tokens of answer each model may be asked for.
   The route used to ask for 900 in talk mode, about 3,600 characters, so a whole
   subtitle file could never come back in one answer and every reply that ran past
   the cap arrived cut at the tail. Groq's free tier allows 8,000 tokens a minute
   including the prompt, so its ceiling leaves room for one. Workers AI has no
   per-minute token cap, only the model's context window (24,000 tokens for both
   Llama 3 fast models here), so its ceiling is half of that and the input keeps
   the other half. */
const OUT_CEILING = {
  /* 3,000, not 6,000: Groq counts the tokens you ask for against the minute, and
     its free tier allows 8,000. A 6,000-token ask plus the prompt leaves no room
     for the retry, and Groq answers "Request too large for model" with a 429 that
     looks like a rate limit. 3,000 fits a prompt, the answer, and one retry. */
  'qwen/qwen3.8-27b': 3000,
  'openai/gpt-oss-120b': 3000,
  'openai/gpt-oss-20b': 3000,
  '@cf/meta/llama-3.3-70b-instruct-fp8-fast': 12000,
  '@cf/meta/llama-3.1-8b-instruct-fp8-fast': 12000,
  /* OpenRouter's free tier limits requests a minute and a day, not tokens a
     minute, so the ceiling is the model's own and 6,000 is well inside it. */
  'z-ai/glm-5.3:free': 6000,
};

/** The most tokens of answer this provider and model may be asked for. */
export function maxOutFor(provider, model) {
  const id = model || (provider === GROQ.name ? GROQ.model : WORKERS.model);
  return OUT_CEILING[id] || 4000;
}

/* The order each provider's own models are tried in when the caller names none.
   Groq's daily request cap is per model, not per account: gpt-oss-120b can be at
   100 of 100 while qwen has its whole day left. So a spent model is one dead
   model, not a dead provider. */
const MODEL_ORDER = {
  /* gpt-oss first, qwen behind it. Measured on the served build on 26 December: qwen3.8-27b is at
     its output-tokens-per-minute ceiling (1,000) on the first request of a turn, so it answered 429
     and the chain waited out the full pause before asking the model that actually answers. Every
     visitor's first question spent twenty-one seconds in that wait. A model that is throttled on
     every request is a delay, not a fallback, so it keeps its place only behind the one that
     answers. */
  groq: ['openai/gpt-oss-120b', 'qwen/qwen3.8-27b'],
  'workers-ai': ['@cf/meta/llama-3.3-70b-instruct-fp8-fast'],
  openrouter: ['z-ai/glm-5.3:free'],
};

/** The model ids to try for this provider, in order; a named one is the only one. */
function modelsFor(provider, options, env) {
  if (provider === LOCAL.name) return [options.model || localModel(env)];
  if (options.model) return [options.model];
  return MODEL_ORDER[provider] || [];
}

/** What is actually asked for: the caller's number, inside the model's ceiling. */
function maxTokensFor(provider, model, asked) {
  const want = Math.floor(Number(asked)) || 1400;
  return Math.max(256, Math.min(want, maxOutFor(provider, model)));
}

/** True when this model may be asked for by this provider. */
export function modelAllowed(provider, model) {
  return Array.isArray(MODELS[provider]) && MODELS[provider].includes(model);
}

/* A key shorter than this is a placeholder, not a key. A deployment with none
   skips Groq silently rather than failing a request over it. */
const MIN_KEY = 10;
/* Low, not medium: the reasoning tokens come out of the same completion budget
   as the answer, and on this task the answer is what the page needs. */
const GROQ_REASONING_EFFORT = 'low';

export class ProviderError extends Error {
  constructor(state, detail, provider, model, extra = {}) {
    super(detail || state);
    this.state = state;
    this.detail = String(detail || '').slice(0, 200);
    this.provider = provider || null;
    this.model = model || null;
    /* How long the provider itself says to wait, so a per-minute limit is a
       pause to honour rather than a failure to hand back to the person. */
    this.retryAfterMs = Number(extra.retryAfterMs) > 0 ? Number(extra.retryAfterMs) : 0;
    this.tokens = extra.tokens || null;
  }
}

/** The wait a provider asked for, in ms, from retry-after or Groq's reset hint. */
function retryAfterFrom(headers) {
  if (!headers || typeof headers.get !== 'function') return 0;
  const after = headers.get('retry-after');
  if (after) {
    const secs = Number(after);
    if (Number.isFinite(secs) && secs > 0) return Math.min(secs * 1000, 60000);
  }
  const reset = headers.get('x-ratelimit-reset-tokens') || headers.get('x-ratelimit-reset-requests');
  if (reset) {
    /* Groq prints this as 7.2s, 1m2.4s or 480ms. */
    const m = String(reset).trim().match(/^(?:(\d+(?:\.\d+)?)m)?(?:(\d+(?:\.\d+)?)s)?(?:(\d+(?:\.\d+)?)ms)?$/);
    if (m && (m[1] || m[2] || m[3])) {
      const ms = (Number(m[1] || 0) * 60000) + (Number(m[2] || 0) * 1000) + Number(m[3] || 0);
      if (ms > 0) return Math.min(ms, 60000);
    }
  }
  return 0;
}

export function groqReady(env) {
  return Boolean(env && typeof env[GROQ.envKey] === 'string' && env[GROQ.envKey].trim().length > MIN_KEY);
}

/* On, on the free plan. Switched off for an hour on 21 December 2026 while the
   account's plan was checked and found free; WORKERS_AI_ENABLED=false is the kill
   switch, and no value at all leaves it on. Groq stays first because it is free
   and faster. */
export function workersEnabled(env) {
  const flag = String((env && env.WORKERS_AI_ENABLED) || '').trim().toLowerCase();
  return flag !== 'false' && flag !== 'off' && flag !== '0';
}

/** OpenRouter answers when the deployment holds a key for it. */
export function openRouterReady(env) {
  return Boolean(env && typeof env[OPENROUTER.envKey] === 'string' && env[OPENROUTER.envKey].trim().length >= MIN_KEY);
}

/** The local endpoint, normalised: no trailing slash, and no doubled /v1. */
export function localBase(env) {
  const raw = String((env && env[LOCAL.envKey]) || '').trim();
  if (!/^https?:\/\//i.test(raw)) return '';
  return raw.replace(/\/+$/, '');
}

/** The model id the local server was started with. */
export function localModel(env) {
  const id = String((env && env.LOCAL_MODEL_ID) || '').trim();
  return id || LOCAL.model;
}

/** On when the deployment points at a local server. Unset means the chain is unchanged. */
export function localReady(env) {
  return localBase(env).length > 0;
}

export function workersReady(env) {
  return workersEnabled(env) && Boolean(env && env.AI && typeof env.AI.run === 'function');
}

/** Which providers this deployment can call, in the order they are tried. */
export function providersReady(env) {
  const out = [];
  /* Ours first when it is configured: no daily cap, no key, and the answer is the one
     the operator chose to serve. */
  if (localReady(env)) out.push(LOCAL.name);
  if (groqReady(env)) out.push(GROQ.name);
  if (workersReady(env)) out.push(WORKERS.name);
  if (openRouterReady(env)) out.push(OPENROUTER.name);
  return out;
}

export function providerReady(env) {
  return providersReady(env).length > 0;
}

/** The messages as one string, for the checks that are about the whole request. */
function textOf(messages) {
  return (Array.isArray(messages) ? messages : [])
    .map((m) => (m && typeof m.content === 'string' ? m.content : ''))
    .join('\n');
}

/** Groq's json_object mode rejects a request whose messages never say JSON. */
function asksForJson(messages) {
  return /json/i.test(textOf(messages));
}

/** The provider's own token count, kept so a spend can be measured, not guessed. */
function tokensFrom(usage) {
  if (!usage || typeof usage !== 'object') return null;
  const prompt = Number(usage.prompt_tokens) || 0;
  const completion = Number(usage.completion_tokens) || 0;
  const total = Number(usage.total_tokens) || (prompt + completion);
  if (!total) return null;
  return { in: prompt, out: completion, total };
}

function classify(status, body, headers) {
  const remaining = headers && typeof headers.get === 'function' ? headers.get('x-ratelimit-remaining-requests') : null;
  if (status === 429) return remaining === '0' ? 'quota' : 'rate';
  if (status === 401 || status === 403) return 'key';
  if (status === 400 || status === 404) return 'bad_request';
  return 'failed';
}

async function callGroq(env, messages, options) {
  const timeoutMs = options.timeoutMs || 45000;
  const model = options.model || GROQ.model;
  const maxTokens = maxTokensFor(GROQ.name, model, options.maxTokens);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const format = options.jsonMode && asksForJson(messages) ? { type: 'json_object' } : null;
  try {
    let response;
    try {
      response = await fetch(GROQ.endpoint, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: 'Bearer ' + String(env[GROQ.envKey]).trim(),
        },
        body: JSON.stringify({
          model,
          messages,
          max_tokens: maxTokens,
          temperature: options.temperature === undefined ? 0.35 : options.temperature,
          /* gpt-oss is a reasoning model and Groq counts its reasoning tokens in
             completion_tokens. Measured on live records: 2,800 completion tokens
             for two concepts whose visible text is about 450 tokens, so the cap
             was cutting the third concept before it was written. Low effort
             keeps the model and gives the budget back to the answer. */
          ...(options.reasoningEffort === null ? {} : { reasoning_effort: options.reasoningEffort || GROQ_REASONING_EFFORT }),
          ...(format ? { response_format: format } : {}),
        }),
        signal: controller.signal,
      });
    } catch (error) {
      if (controller.signal.aborted) throw new ProviderError('timeout', 'no answer inside ' + timeoutMs + ' ms', GROQ.name, GROQ.model);
      throw new ProviderError('unreachable', String((error && error.message) || error), GROQ.name, GROQ.model);
    }
    if (!response.ok) {
      const detail = (response.status + ' ' + (await response.text().catch(() => ''))).replace(/\s+/g, ' ').trim().slice(0, 200);
      const state = classify(response.status, detail, response.headers);
      /* A 400 from the format hint is worth one more ask without it: the answer
         the model can give is usually fine, it is the constraint it refused. */
      if (state === 'bad_request' && /reasoning_effort|reasoning/i.test(detail) && options.reasoningEffort !== null) {
        return callGroq(env, messages, { ...options, reasoningEffort: null, retriedWithoutFormat: options.retriedWithoutFormat });
      }
      if (state === 'bad_request' && format && !options.retriedWithoutFormat) {
        return callGroq(env, messages, { ...options, jsonMode: false, retriedWithoutFormat: true });
      }
      throw new ProviderError(state, detail, GROQ.name, GROQ.model, {
        retryAfterMs: state === 'rate' ? retryAfterFrom(response.headers) : 0,
      });
    }
    const payload = await response.json().catch(() => null);
    const content = payload && payload.choices && payload.choices[0] && payload.choices[0].message
      ? payload.choices[0].message.content : '';
    if (typeof content !== 'string' || !content.trim()) {
      throw new ProviderError('empty', 'the provider returned no text', GROQ.name, GROQ.model);
    }
    return {
      content, provider: GROQ.name, model, maxTokens,
      /* 'length' means the answer was cut by the cap, not finished. A caller that
         does not see this reads a truncated file as a complete one. */
      finishReason: (payload && payload.choices && payload.choices[0] && payload.choices[0].finish_reason) || null,
      tokens: tokensFrom(payload && payload.usage),
      /* When the minute's tokens come back, so a caller can wait instead of
         earning a 429 it can see coming. */
      resetMs: retryAfterFrom(response.headers),
    };
  } finally {
    clearTimeout(timer);
  }
}

/* OpenRouter speaks the OpenAI shape, so this is the Groq call with its own
   endpoint, its own key and the two headers it asks for. */
async function callOpenRouter(env, messages, options) {
  const timeoutMs = options.timeoutMs || 45000;
  const model = options.model || OPENROUTER.model;
  const maxTokens = maxTokensFor(OPENROUTER.name, model, options.maxTokens);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const format = options.jsonMode && asksForJson(messages) ? { type: 'json_object' } : null;
  try {
    let response;
    try {
      response = await fetch(OPENROUTER.endpoint, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: 'Bearer ' + String(env[OPENROUTER.envKey]).trim(),
          'HTTP-Referer': 'https://atlasworkbench.pages.dev',
          'X-Title': 'Atlas Workbench',
        },
        body: JSON.stringify({
          model,
          messages,
          max_tokens: maxTokens,
          temperature: options.temperature === undefined ? 0.35 : options.temperature,
          ...(format ? { response_format: format } : {}),
        }),
        signal: controller.signal,
      });
    } catch (error) {
      if (controller.signal.aborted) throw new ProviderError('timeout', 'no answer inside ' + timeoutMs + ' ms', OPENROUTER.name, model);
      throw new ProviderError('unreachable', String((error && error.message) || error), OPENROUTER.name, model);
    }
    if (!response.ok) {
      const detail = (response.status + ' ' + (await response.text().catch(() => ''))).replace(/\s+/g, ' ').trim().slice(0, 200);
      /* A 402 is the credit balance, which for a free-only account means the free
         models are spent; a 429 is either this minute or this day. */
      const state = response.status === 402 ? 'quota'
        : classify(response.status, detail, response.headers);
      if (state === 'bad_request' && format && !options.retriedWithoutFormat) {
        return callOpenRouter(env, messages, { ...options, jsonMode: false, retriedWithoutFormat: true });
      }
      throw new ProviderError(state, detail, OPENROUTER.name, model, {
        retryAfterMs: state === 'rate' ? retryAfterFrom(response.headers) : 0,
      });
    }
    const payload = await response.json().catch(() => null);
    const content = payload && payload.choices && payload.choices[0] && payload.choices[0].message
      ? payload.choices[0].message.content : '';
    if (typeof content !== 'string' || !content.trim()) {
      throw new ProviderError('empty', 'the provider returned no text', OPENROUTER.name, model);
    }
    return {
      content, provider: OPENROUTER.name, model, maxTokens,
      finishReason: (payload && payload.choices && payload.choices[0] && payload.choices[0].finish_reason) || null,
      tokens: tokensFrom(payload && payload.usage),
      resetMs: retryAfterFrom(response.headers),
    };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * The gateway options for one Workers AI call.
 *
 * Off by default: no log, no cache. The concepts and talk turns carry an unregistered
 * invention, and the project rule is that it is never logged or persisted, so the
 * default has to stay shut for every caller that does not say otherwise.
 *
 * A caller may open it for public text only, per call, by passing `gateway`. The guide
 * route does that: the examination guide is published, so its answers may be logged and
 * cached. Nothing here flips the shared default, and a caller cannot use this to turn
 * logging on for invention text without writing that into its own call.
 */
export function workersGateway(env, override) {
  const id = (env && typeof env.AI_GATEWAY_ID === 'string' && env.AI_GATEWAY_ID.trim()) || 'default';
  const base = { id, skipCache: true, collectLog: false };
  if (!override || typeof override !== 'object') return base;
  const out = { ...base };
  if (override.collectLog === true) out.collectLog = true;
  if (override.skipCache === false) out.skipCache = false;
  const ttl = Number(override.cacheTtl);
  if (Number.isFinite(ttl) && ttl > 0) out.cacheTtl = Math.floor(ttl);
  if (override.metadata && typeof override.metadata === 'object') out.metadata = override.metadata;
  return out;
}

async function callWorkers(env, messages, options) {
  const timeoutMs = options.timeoutMs || 45000;
  const model = options.model || WORKERS.model;
  const maxTokens = maxTokensFor(WORKERS.name, model, options.maxTokens);
  const format = options.workersFormat || (options.jsonMode ? { type: 'json_object' } : null);
  try {
    const out = await Promise.race([
      env.AI.run(model, {
        messages,
        max_tokens: maxTokens,
        temperature: options.temperature === undefined ? 0.35 : options.temperature,
        ...(format ? { response_format: format } : {}),
      }, { gateway: workersGateway(env, options.gateway) }),
      new Promise((_, reject) => {
        const t = setTimeout(() => reject(new ProviderError('timeout', 'no answer inside ' + timeoutMs + ' ms', WORKERS.name, WORKERS.model)), timeoutMs);
        if (t && typeof t.unref === 'function') t.unref();
      }),
    ]);
    /* With JSON mode the binding hands back the parsed object in `response`. */
    const raw = out && (out.response !== undefined ? out.response : out.result);
    const content = typeof raw === 'string' ? raw : (raw && typeof raw === 'object' ? JSON.stringify(raw) : '');
    if (!String(content).trim()) throw new ProviderError('empty', 'the binding returned no text', WORKERS.name, WORKERS.model);
    return {
      content, provider: WORKERS.name, model, maxTokens,
      finishReason: (out && (out.finish_reason || (out.usage && out.usage.finish_reason))) || null,
      tokens: tokensFrom(out && out.usage),
    };
  } catch (error) {
    if (error instanceof ProviderError) throw error;
    const detail = String((error && (error.message || error)) || error).slice(0, 200);
    /* The binding reports a refused format as a JSON error rather than a status. */
    if (/json/i.test(detail) && format && !options.retriedWithoutFormat) {
      return callWorkers(env, messages, { ...options, workersFormat: null, jsonMode: false, retriedWithoutFormat: true });
    }
    /* The binding reports its free daily allowance as an error text with code
       4006, not as a status, so it is classified here or it reads as a dead model. */
    const state = /4006|daily free allocation|neurons/i.test(detail)
      ? 'quota'
      : (/json/i.test(detail) ? 'bad_request' : 'failed');
    throw new ProviderError(state, detail, WORKERS.name, WORKERS.model);
  }
}

/* The OpenAI chat shape against a server we run. Same body as Groq's, no vendor key
   unless the server was started with one, and the same error classification so the chain
   treats a dead local server exactly like a dead vendor: it moves to the next door. */
async function callLocal(env, messages, options) {
  const timeoutMs = options.timeoutMs || 45000;
  const model = options.model || localModel(env);
  const maxTokens = maxTokensFor(LOCAL.name, model, options.maxTokens);
  const base = localBase(env);
  if (!base) throw new ProviderError('unconfigured', 'LOCAL_MODEL_URL is not set', LOCAL.name, model);
  /* A base may be given as http://host:8080, http://host:8080/ or http://host:8080/v1;
     the endpoint is always /v1/chat/completions. */
  const endpoint = /\/v1$/i.test(base) ? base + '/chat/completions' : base + '/v1/chat/completions';
  const key = String((env && env.LOCAL_MODEL_API_KEY) || '').trim();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const format = options.jsonMode && asksForJson(messages) ? { type: 'json_object' } : null;
  try {
    let response;
    try {
      response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          ...(key ? { authorization: 'Bearer ' + key } : {}),
        },
        body: JSON.stringify({
          model,
          messages,
          max_tokens: maxTokens,
          temperature: options.temperature === undefined ? 0.35 : options.temperature,
          stream: false,
          ...(format ? { response_format: format } : {}),
        }),
        signal: controller.signal,
      });
    } catch (error) {
      if (controller.signal.aborted) throw new ProviderError('timeout', 'no answer inside ' + timeoutMs + ' ms', LOCAL.name, model);
      throw new ProviderError('unreachable', String((error && error.message) || error), LOCAL.name, model);
    }
    if (!response.ok) {
      const detail = (response.status + ' ' + (await response.text().catch(() => ''))).replace(/\s+/g, ' ').trim().slice(0, 200);
      const state = classify(response.status, detail, response.headers);
      throw new ProviderError(state, detail, LOCAL.name, model, {
        retryAfterMs: state === 'rate' ? retryAfterFrom(response.headers) : 0,
      });
    }
    const payload = await response.json().catch(() => null);
    const content = payload && payload.choices && payload.choices[0] && payload.choices[0].message
      ? payload.choices[0].message.content : '';
    if (typeof content !== 'string' || !content.trim()) {
      throw new ProviderError('empty', 'the local server returned no text', LOCAL.name, model);
    }
    return {
      content, provider: LOCAL.name, model, maxTokens,
      finishReason: (payload && payload.choices && payload.choices[0] && payload.choices[0].finish_reason) || null,
      tokens: tokensFrom(payload && payload.usage),
      resetMs: 0,
    };
  } finally {
    clearTimeout(timer);
  }
}

function callOne(provider, env, messages, options) {
  if (provider === LOCAL.name) return callLocal(env, messages, options);
  if (provider === GROQ.name) return callGroq(env, messages, options);
  if (provider === OPENROUTER.name) return callOpenRouter(env, messages, options);
  return callWorkers(env, messages, options);
}

/**
 * Ask the providers in order until one answers.
 *
 * `judge` lets a caller decide whether an answer is usable without moving the
 * parsing into this module: it returns {accept, stop, value, note}. An answer
 * that is not accepted and does not stop the chain (an empty concept list, for
 * instance) moves on to the next provider; one that stops it (the guard rejected
 * what the model wrote) comes back so the caller can repair it.
 */
/* One place knows which provider is spent. The talk route had its own provider list and never
   consulted the ladder, so a provider that had refused its free allowance for the day was still
   asked by talk, and Workers AI went unused there while the account still had neurons. The route
   keeps its own models and schema - those differ per endpoint - but the ledger of refusals is the
   ladder's, so a refusal recorded anywhere is honoured everywhere. */
import { markExhausted, refusedToday } from '../api/homz/ladder.mjs';
import { getKV } from '../api/homz/_lib.mjs';

function ladderKv(env) {
  try { return getKV(env); } catch { return null; }
}

export async function runChain(env, messages, options = {}) {
  const started = Date.now();
  const attempts = [];
  const ready = providersReady(env);
  const order = Array.isArray(options.order) && options.order.length
    ? options.order.filter((name) => ready.includes(name))
    : ready;
  if (!ready.length) {
    return {
      ok: false, attempts, providers: ready,
      error: new ProviderError('unconfigured', 'no model provider key is set on this deployment and the Workers AI binding is not bound', null, null),
    };
  }
  const budget = options.budgetMs || 45000;
  const firstMs = options.firstMs || 22000;
  const nextMs = options.nextMs || firstMs;
  /* A per-minute limit is a pause, not a wall. When the provider says how long
     to wait, the chain waits that long once and asks the same provider again,
     instead of spending the person's minute on a fallback that is also out. */
  /* Two and a half seconds, not twenty. A person on a phone gives up long before twenty seconds,
     and a fast hand-over to the next provider beats a slow retry of the one that is throttled: the
     served route spent 21.1 s per first question waiting on a 429 whose own retry hint was 1 ms. */
  const RATE_WAIT_CAP_MS = 2500;
  /* Not unref'd: this timer is the whole point of the pause, so the request must
     stay alive for it (a test runner would otherwise end the process first). */
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  /* One pass over the providers. Returns the success object, or null when every
     provider in this pass failed. */
  const kv = options.kv || ladderKv(env);
  const onePass = async (caps) => {
    let first = true;
    for (const provider of order) {
      /* The provider itself said no for today. Asking it again spends the visitor's turn on a
         refusal we already have on record. */
      if (await refusedToday(kv, provider)) {
        attempts.push({ provider, model: null, state: 'skipped_refused', detail: 'the provider refused its free allowance today', ms: 0 });
        continue;
      }
      /* A caller may name one model from that provider's closed list; the
         attempt record and the returned model then name what actually ran.
         With no name, each of the provider's own models gets its turn: one spent
         model is not a spent provider. */
      const models = modelsFor(provider, options, env);
      for (const model of models) {
      for (let round = 0; round < 2; round += 1) {
        const left = budget - (Date.now() - started);
        const cap = Math.min(first ? caps.first : caps.next, left);
        first = false;
        if (cap < 4000) {
          attempts.push({ provider, model, state: 'skipped_budget', detail: 'no time left in the request budget', ms: 0 });
          break;
        }
        const t0 = Date.now();
        try {
          const out = await callOne(provider, env, messages, { ...options, model, timeoutMs: cap });
          const ms = Date.now() - t0;
          const judged = typeof options.judge === 'function' ? options.judge(out.content) : { accept: true };
          const tokens = out.tokens || null;
          if (judged && judged.accept) {
            attempts.push({ provider, model, state: judged.stop ? (judged.note || 'guard_rejected') : 'answered', detail: '', ms, tokens, maxTokens: out.maxTokens || null, finishReason: out.finishReason || null, ...(out.resetMs ? { resetMs: out.resetMs } : {}) });
            return {
              ok: true, content: out.content, provider, model, attempts, providers: ready,
              value: judged.value, stopped: Boolean(judged.stop), ms,
              /* What the answer cost and whether the cap cut it. A truncated
                 answer that reports itself complete is how a subtitle batch ends
                 up shipping half a file. */
              tokens, maxTokens: out.maxTokens || null,
              finishReason: out.finishReason || null,
              truncated: out.finishReason === 'length',
            };
          }
          attempts.push({ provider, model, state: (judged && judged.note) || 'no_answer', detail: '', ms, tokens, ...(out.resetMs ? { resetMs: out.resetMs } : {}) });
          break;
        } catch (error) {
          const state = (error && error.state) || 'failed';
          const detail = String((error && (error.detail || error.message)) || error).slice(0, 200);
          const ms = Date.now() - t0;
          const asked = Number(error && error.retryAfterMs) || 0;
          const pause = Math.min(asked || 6000, RATE_WAIT_CAP_MS);
          const afterPause = budget - (Date.now() - started) - pause;
          if (state === 'rate' && round === 0 && options.rateRetry !== false && afterPause > 4000) {
            attempts.push({ provider, model, state: 'rate_wait', detail: detail + ' (waited ' + pause + ' ms and asked again)', ms, waitedMs: pause });
            await wait(pause);
            continue;
          }
          attempts.push({ provider, model, state, detail, ms, ...(asked ? { retryAfterMs: asked } : {}) });
          if (state === 'quota') await markExhausted(kv, provider);
          break;
        }
      }
      }
    }
    return null;
  };

  const done = await onePass({ first: firstMs, next: nextMs });
  if (done) return done;
  /* A first pass that died fast is worth one more inside the same request: a
     person should not have to press the button twice because a provider blipped.
     A spent daily allowance is the one failure a second pass cannot fix, so it is
     not tried. */
  const states = attempts.map((a) => a.state);
  const hopeless = states.length > 0 && states.every((s) => s === 'quota' || s === 'skipped_refused');
  const left = budget - (Date.now() - started);
  if (options.secondPass !== false && !hopeless && left > 12000) {
    const again = await onePass({ first: Math.min(10000, left), next: Math.min(10000, left) });
    if (again) return again;
  }
  const all = attempts.map((a) => a.state);
  const onlyAllowance = all.length > 0 && all.every((s) => s === 'quota' || s === 'rate' || s === 'rate_wait' || s === 'skipped_refused');
  return { ok: false, attempts, providers: ready, error: new ProviderError(onlyAllowance ? 'quota' : 'failed', all.join(','), null, null) };
}

/** A short code for why the chain failed, so a page can pick its own sentence. */
export function failureReason(result) {
  const states = (result.attempts || []).map((a) => a.state);
  if (!states.length) return 'unconfigured';
  if (states.includes('key')) return 'key';
  /* Every provider refused the question itself, rather than running out: a different failure from a
     spent allowance, and the one the visitor is owed a retrieval answer for. A refusal mixed with a
     spent allowance is reported as the allowance, because that is what will clear by itself. */
  const refused = states.some((s) => s === 'refused');
  if (refused && !states.some((s) => s === 'rate' || s === 'rate_wait' || s === 'quota')) return 'refused';
  const busy = states.some((s) => s === 'rate' || s === 'rate_wait');
  const spent = states.some((s) => s === 'quota');
  if (busy && !spent) return 'busy';
  if (spent && !busy) return 'quota';
  if (busy && spent) return 'busy_then_quota';
  if (states.every((s) => s === 'timeout')) return 'timeout';
  return 'failed';
}

/** A sentence that names the reason, so a failure is not four dead models. */
export function failureMessage(result) {
  const states = (result.attempts || []).map((a) => a.state);
  if (!states.length) return 'No model provider is configured on this deployment, so nothing was written.';
  const busy = states.filter((s) => s === 'rate' || s === 'rate_wait').length;
  const spent = states.filter((s) => s === 'quota').length;
  if (states.includes('key')) return 'The model provider refused this deployment\'s key, so nothing was written.';
  if (states.every((s) => s === 'timeout')) return 'Nothing answered in time, so nothing was written.';
  /* A per-minute limit clears in under a minute and a daily one clears at
     midnight UTC. Telling someone their day is over when it is forty seconds
     is how a person stops trying, so the two never share a sentence. */
  if (busy && spent) return 'The model was busy for the moment and today\'s free allowance is used up, so nothing was written. Run it again in a minute, and the other provider is back after 00:00 UTC.';
  if (busy) return 'The model is busy for the moment, so nothing was written. Run it again in a minute.';
  if (spent) return 'The free allowance for today is used up, so nothing was written. It resets at 00:00 UTC.';
  return 'The model call failed, so nothing was written.';
}

/** The status a failed chain should answer with: 429 for a pause, else 502. */
export function failureStatus(result) {
  const states = (result.attempts || []).map((a) => a.state);
  if (states.length && states.every((s) => s === 'quota' || s === 'rate' || s === 'rate_wait')) return 429;
  return 502;
}

/** Seconds to put in a retry-after, when the reason is a pause rather than a day. */
export function failureRetryAfter(result) {
  const states = (result.attempts || []).map((a) => a.state);
  if (!states.length) return null;
  if (states.every((s) => s === 'rate' || s === 'rate_wait')) return 60;
  return null;
}
