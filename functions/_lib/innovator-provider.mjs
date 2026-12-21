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

/* A key shorter than this is a placeholder, not a key. A deployment with none
   skips Groq silently rather than failing a request over it. */
const MIN_KEY = 10;

export class ProviderError extends Error {
  constructor(state, detail, provider, model) {
    super(detail || state);
    this.state = state;
    this.detail = String(detail || '').slice(0, 200);
    this.provider = provider || null;
    this.model = model || null;
  }
}

export function groqReady(env) {
  return Boolean(env && typeof env[GROQ.envKey] === 'string' && env[GROQ.envKey].trim().length > MIN_KEY);
}

export function workersReady(env) {
  return Boolean(env && env.AI && typeof env.AI.run === 'function');
}

/** Which providers this deployment can call, in the order they are tried. */
export function providersReady(env) {
  const out = [];
  if (groqReady(env)) out.push(GROQ.name);
  if (workersReady(env)) out.push(WORKERS.name);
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

function classify(status, body, headers) {
  const remaining = headers && typeof headers.get === 'function' ? headers.get('x-ratelimit-remaining-requests') : null;
  if (status === 429) return remaining === '0' ? 'quota' : 'rate';
  if (status === 401 || status === 403) return 'key';
  if (status === 400 || status === 404) return 'bad_request';
  return 'failed';
}

async function callGroq(env, messages, options) {
  const timeoutMs = options.timeoutMs || 45000;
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
          model: GROQ.model,
          messages,
          max_tokens: options.maxTokens || 1400,
          temperature: options.temperature === undefined ? 0.35 : options.temperature,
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
      if (state === 'bad_request' && format && !options.retriedWithoutFormat) {
        return callGroq(env, messages, { ...options, jsonMode: false, retriedWithoutFormat: true });
      }
      throw new ProviderError(state, detail, GROQ.name, GROQ.model);
    }
    const payload = await response.json().catch(() => null);
    const content = payload && payload.choices && payload.choices[0] && payload.choices[0].message
      ? payload.choices[0].message.content : '';
    if (typeof content !== 'string' || !content.trim()) {
      throw new ProviderError('empty', 'the provider returned no text', GROQ.name, GROQ.model);
    }
    return { content, provider: GROQ.name, model: GROQ.model };
  } finally {
    clearTimeout(timer);
  }
}

async function callWorkers(env, messages, options) {
  const timeoutMs = options.timeoutMs || 45000;
  const format = options.workersFormat || (options.jsonMode ? { type: 'json_object' } : null);
  try {
    const out = await Promise.race([
      env.AI.run(WORKERS.model, {
        messages,
        max_tokens: options.maxTokens || 1400,
        temperature: options.temperature === undefined ? 0.35 : options.temperature,
        ...(format ? { response_format: format } : {}),
      }, { gateway: { id: (env && typeof env.AI_GATEWAY_ID === 'string' && env.AI_GATEWAY_ID.trim()) || 'default', skipCache: true, collectLog: false } }),
      new Promise((_, reject) => {
        const t = setTimeout(() => reject(new ProviderError('timeout', 'no answer inside ' + timeoutMs + ' ms', WORKERS.name, WORKERS.model)), timeoutMs);
        if (t && typeof t.unref === 'function') t.unref();
      }),
    ]);
    /* With JSON mode the binding hands back the parsed object in `response`. */
    const raw = out && (out.response !== undefined ? out.response : out.result);
    const content = typeof raw === 'string' ? raw : (raw && typeof raw === 'object' ? JSON.stringify(raw) : '');
    if (!String(content).trim()) throw new ProviderError('empty', 'the binding returned no text', WORKERS.name, WORKERS.model);
    return { content, provider: WORKERS.name, model: WORKERS.model };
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

function callOne(provider, env, messages, options) {
  return provider === GROQ.name ? callGroq(env, messages, options) : callWorkers(env, messages, options);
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
  const budget = options.budgetMs || 85000;
  const firstMs = options.firstMs || 45000;
  let first = true;
  for (const provider of order) {
    const left = budget - (Date.now() - started);
    const cap = Math.min(first ? firstMs : (options.nextMs || firstMs), left);
    first = false;
    const model = provider === GROQ.name ? GROQ.model : WORKERS.model;
    if (cap < 5000) {
      attempts.push({ provider, model, state: 'skipped_budget', detail: 'no time left in the request budget', ms: 0 });
      continue;
    }
    const t0 = Date.now();
    try {
      const out = await callOne(provider, env, messages, { ...options, timeoutMs: cap });
      const ms = Date.now() - t0;
      const judged = typeof options.judge === 'function' ? options.judge(out.content) : { accept: true };
      if (judged && judged.accept) {
        attempts.push({ provider, model, state: judged.stop ? (judged.note || 'guard_rejected') : 'answered', detail: '', ms });
        return { ok: true, content: out.content, provider, model, attempts, providers: ready, value: judged.value, stopped: Boolean(judged.stop), ms };
      }
      attempts.push({ provider, model, state: (judged && judged.note) || 'no_answer', detail: '', ms });
      continue;
    } catch (error) {
      const state = (error && error.state) || 'failed';
      const detail = String((error && (error.detail || error.message)) || error).slice(0, 200);
      attempts.push({ provider, model, state, detail, ms: Date.now() - t0 });
      continue;
    }
  }
  const states = attempts.map((a) => a.state);
  const onlyAllowance = states.length > 0 && states.every((s) => s === 'quota' || s === 'rate');
  return { ok: false, attempts, providers: ready, error: new ProviderError(onlyAllowance ? 'quota' : 'failed', states.join(','), null, null) };
}

/** A sentence that names the reason, so a failure is not four dead models. */
export function failureMessage(result) {
  const states = (result.attempts || []).map((a) => a.state);
  if (!states.length) return 'No model provider is configured on this deployment, so nothing was written.';
  if (states.every((s) => s === 'quota' || s === 'rate')) {
    return 'The free model allowance for today is used up, so nothing was written. It resets at 00:00 UTC.';
  }
  if (states.includes('key')) return 'The model provider refused this deployment\'s key, so nothing was written.';
  if (states.every((s) => s === 'timeout')) return 'Nothing answered in time, so nothing was written.';
  if (states.includes('quota')) return 'The free model allowance ran out and the other provider did not answer, so nothing was written. It resets at 00:00 UTC.';
  return 'The model call failed, so nothing was written.';
}

/** The status a failed chain should answer with: 429 for allowance, else 502. */
export function failureStatus(result) {
  const states = (result.attempts || []).map((a) => a.state);
  if (states.length && states.every((s) => s === 'quota' || s === 'rate')) return 429;
  return 502;
}
