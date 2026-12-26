// The one place HomzDoctor calls a model, and the two free providers it may call.
//
// Groq first, OpenRouter second. Both are OpenAI-compatible, both have a free
// tier with no card, and neither is called unless this deployment holds its key:
// with no key the route says so instead of pretending it read the case. Every
// failure is classified - the daily allowance, a per-minute limit, a refused key,
// a broken call, an answer that is not the JSON we asked for - and every one of
// them returns nothing rather than a partial answer, because a half-read case is
// worse than a case nobody read.
//
// Nothing here decides anything. The model drafts; the page says it is a draft;
// a clinician approves. And the model is never allowed to make a case less
// urgent than the fixed red-flag screen already made it - see assess.js.

const GROQ = {
  name: 'groq',
  envKey: 'GROQ_API_KEY',
  endpoint: 'https://api.groq.com/openai/v1/chat/completions',
  model: 'openai/gpt-oss-120b',
};

const OPENROUTER = {
  name: 'openrouter',
  envKey: 'OPENROUTER_API_KEY',
  endpoint: 'https://openrouter.ai/api/v1/chat/completions',
  model: 'meta-llama/llama-3.3-70b-instruct:free',
};

/* The binding the rest of the site already runs on. It is a provider in this
   chain, last, so a deployment with no key at all still reads a case instead of
   saying it cannot. Free allowance, no card, nothing to put in a secret. */
const WORKERS_AI = {
  name: 'workers-ai',
  binding: true,
  envKey: 'AI',
  endpoint: null,
  model: '@cf/meta/llama-3.3-70b-instruct-fp8-fast',
};

const PROVIDERS = [GROQ, OPENROUTER];
const TIMEOUT_MS = 25000;

import { configuredRungs, markExhausted, refusedToday, tryReserve } from './ladder.mjs';
import { getKV } from './_lib.mjs';

/** The KV handle the ladder counts in, or null when this deployment has no store. */
function ladderKv(env) {
  try { return getKV(env); } catch { return null; }
}

export class ModelError extends Error {
  constructor(kind, detail, provider) {
    super(detail);
    this.kind = kind;
    this.detail = detail;
    this.provider = provider || null;
  }
}

/** Which providers this deployment can actually call. */
export function providersReady(env) {
  return PROVIDERS.filter((p) => env && typeof env[p.envKey] === 'string' && env[p.envKey].trim().length > 10);
}

export function workersAiReady(env) {
  return Boolean(env && env.AI && typeof env.AI.run === 'function');
}

export function modelReady(env) {
  return providersReady(env).length > 0 || workersAiReady(env);
}

/**
 * What a Workers AI binding refusal means.
 *
 * The daily allocation is code 4006, and Cloudflare's text for it says "daily free allocation".
 * Until 26 December this also matched the bare word "neurons", and any refusal whose message
 * happened to mention neurons was therefore read as "the day's allowance is gone" - which marks
 * the rung spent until midnight and takes the model off the page while 3,031 neurons of the
 * 10,000 were still unspent. The account's own analytics for 25 December: 204 inference calls,
 * 6,968.96 neurons, 70% of the ceiling, against a health route reporting 10,000 of 10,000 used.
 * The word "neurons" is not a quota; a code and the phrase are.
 */
export function workersAiKind(detail) {
  const text = String(detail || '');
  if (/daily free allocation|\b4006\b/i.test(text)) return 'quota';
  if (/json/i.test(text)) return 'bad_request';
  return 'provider';
}

async function callWorkersAi(env, messages, options) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const out = await env.AI.run(WORKERS_AI.model, {
      messages,
      max_tokens: (options && options.max_tokens) || 1400,
      temperature: (options && options.temperature) || 0.1,
      response_format: { type: 'json_object' },
    }, { gateway: { id: (env && typeof env.AI_GATEWAY_ID === 'string' && env.AI_GATEWAY_ID.trim()) || 'default' } });
    /* With JSON mode the binding hands back the parsed object in `response`, not
       a string, and the callers parse text. Stringify it here rather than making
       every caller handle two types. */
    const raw = out && (out.response !== undefined ? out.response : out.result);
    const content = typeof raw === 'string' ? raw : (raw && typeof raw === 'object' ? JSON.stringify(raw) : '');
    if (!content.trim()) throw new ModelError('empty', 'the model returned no text', WORKERS_AI.name);
    return { content, provider: WORKERS_AI.name, model: WORKERS_AI.model };
  } catch (error) {
    if (error instanceof ModelError) throw error;
    const detail = String((error && error.message) || error).slice(0, 160);
    /* The binding refuses with its own daily-allocation error, and until this line existed that
       refusal was classified as a generic provider failure: the ladder never learned the rung was
       spent, never fell through to the next one, and the page lost the model for the rest of the
       day. The allowance is the account's, so it is recognised here and treated as a quota. */
    const kind = workersAiKind(detail);
    throw new ModelError(kind, detail, WORKERS_AI.name);
  } finally {
    clearTimeout(timer);
  }
}

async function callOne(provider, env, messages, options) {
  if (provider.binding) return callWorkersAi(env, messages, options);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  let response;
  try {
    response = await fetch(provider.endpoint, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: 'Bearer ' + String(env[provider.envKey]).trim(),
        ...(provider.name === 'openrouter' ? { 'HTTP-Referer': 'https://atlasworkbench.pages.dev', 'X-Title': 'HomzDoctor' } : {}),
      },
      body: JSON.stringify({
        model: provider.model,
        messages,
        max_tokens: (options && options.max_tokens) || 1400,
        temperature: (options && options.temperature) || 0.1,
        // Both providers honour this; it is what makes "only JSON" enforceable
        // rather than a hope.
        response_format: { type: 'json_object' },
        // gpt-oss-120b is a reasoning model and its reasoning tokens count inside max_tokens.
        // At 1200 with the default effort the JSON was cut off mid-object and Groq rejected it
        // as json_validate_failed: 2 of 6 valid at 1200, 2 of 2 at 3000, 2 of 2 at low effort in
        // 553-559 completion tokens. Low effort fits inside the budget already set, and it costs
        // about 2.5 times less per call than raising the budget would.
        ...(provider.name === 'groq' ? { reasoning_effort: 'low' } : {}),
      }),
      signal: controller.signal,
    });
  } catch (error) {
    throw new ModelError('unreachable', String((error && error.message) || error).slice(0, 160), provider.name);
  } finally {
    clearTimeout(timer);
  }

  if (!response.ok) {
    const detail = (response.status + ' ' + (await response.text().catch(() => ''))).replace(/\s+/g, ' ').trim().slice(0, 200);
    const remaining = response.headers.get('x-ratelimit-remaining-requests');
    let kind = 'provider';
    if (response.status === 429) kind = remaining === '0' ? 'quota' : 'rate';
    else if (response.status === 401 || response.status === 403) kind = 'key';
    else if (response.status === 400 && /json_validate_failed|Failed to validate JSON/i.test(detail)) {
      // A reasoning model that ran out of budget mid-object: the request was fine, this
      // provider's answer was truncated. That is the next provider's turn, not the reader's
      // problem - the same way a rate limit is.
      kind = 'json_invalid';
    }
    else if (response.status === 404 || response.status === 400) kind = 'bad_request';
    throw new ModelError(kind, detail, provider.name);
  }

  const payload = await response.json().catch(() => null);
  const content = payload && payload.choices && payload.choices[0] && payload.choices[0].message && payload.choices[0].message.content;
  if (typeof content !== 'string' || !content.trim()) throw new ModelError('empty', 'the model returned no text', provider.name);
  return { content, provider: provider.name, model: provider.model };
}

/**
 * Ask the first provider that will answer. A provider that is rate limited or
 * refuses its key hands over to the next one; a provider that answers with
 * something unparseable is a failure of that answer, not of the chain, so it
 * does not silently become the next provider's problem.
 */
export async function ask(env, messages, options) {
  /* The ladder, not a fixed order: a rung that is spent for the day is skipped before it is
     called, rather than discovered by a refusal. A provider that refuses with its own quota is
     marked spent so the next call in the same day does not pay for the same refusal. */
  const purpose = (options && options.purpose) || 'case';
  const kv = (options && options.kv) || ladderKv(env);
  const order = configuredRungs(env);
  if (!order.length) throw new ModelError('unconfigured', 'no model provider key is set on this deployment and the Workers AI binding is not bound', null);
  const failures = [];
  for (const rung of order) {
    const provider = rung.binding ? WORKERS_AI : (PROVIDERS.find((p) => p.name === rung.name) || rung);
    /* The one reason to skip a rung without asking it: the provider itself refused it today. Our
       own reservation is a guard, not a refusal - skipping on it is what told visitors the
       allowance was gone on 25 December while 3,000 neurons were unspent. */
    if (await refusedToday(kv, rung)) continue;
    try {
      if (!(await tryReserve(kv, rung, purpose))) continue;
    } catch {
      // Never spend a provider call on an unreadable or unwritable budget.
      throw new ModelError('quota', 'provider budget unavailable', rung.name);
    }
    try {
      const out = await callOne(provider, env, messages, options);
      return out;
    } catch (error) {
      failures.push(error);
      const kind = error instanceof ModelError ? error.kind : 'provider';
      if (kind === 'quota') { await markExhausted(kv, rung.name); continue; }
      /* The reservation is not handed back. A refund is a second read-modify-write on a counter
         with no atomic increment, and under concurrency the refunds raced each other until the
         counter read higher than the calls made. Over-counting makes the ladder more conservative,
         which is the safe direction: it can cost a call, never a visitor's. */
      // A key, rate or transport failure is this provider's whole story; move on.
      if (kind === 'key' || kind === 'rate' || kind === 'unreachable' || kind === 'json_invalid') continue;
      throw error;
    }
  }
  if (!failures.length) throw new ModelError('quota', 'every rung of the free ladder is spent for today', null);
  throw failures[failures.length - 1];
}

/** The first JSON object in a string, for a provider that ignores the format hint. */
/* A double-encoded answer, put back together.
 *
 * In JSON mode the Arabic reading usually comes back with the whole object written inside the echo
 * string, the inner quotes escaped, and often with a training artefact trailing it:
 *
 *   {"echo": "… يومين","severity_class":"routine","summary":…,"tests":[…]}}assistant_REFLECTION_REMOVED_{"
 *
 * Parsed literally that is one key whose value is the rest of the answer, the level is missing, and
 * the page says the reading did not finish - for a complete answer. Measured directly against the
 * model on 26 December: five of six samples, same prompt, same fixture.
 *
 * The repair is exact, not a guess: the echoed text already carries the remaining keys and closes
 * its own object, so putting the opening of the object back in front of it is valid JSON again. The
 * marker and any trailing braces are cut first, and a candidate is accepted only when it produces
 * the field that was missing.
 */
const REFLECTION_MARKER = 'assistant_REFLECTION_REMOVED';

function cutTrailingJunk(value) {
  let v = String(value);
  const at = v.indexOf(REFLECTION_MARKER);
  if (at > 0) v = v.slice(0, at);
  return v.replace(/[\s,]+$/, '');
}

function rebuildFrom(prefix, value) {
  const v = cutTrailingJunk(value);
  if (!/"?\s*,\s*"?severity_class"?\s*:/.test(v)) return null;
  const candidates = [v, v.replace(/\}+$/, '}'), v.replace(/\}+$/, '') + '}', v + '"}'];
  for (const candidate of candidates) {
    try {
      const fixed = JSON.parse('{"echo":"' + candidate);
      if (fixed && typeof fixed.severity_class !== 'undefined') return fixed;
    } catch { /* next candidate */ }
  }
  return null;
}

function repairDoubleEncoded(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return data;
  if (typeof data.severity_class !== 'undefined') return data;
  if (typeof data.echo !== 'string') return data;
  return rebuildFrom('{"echo":"', data.echo) || data;
}

/* The same answer when the escaping also swallowed the closing quote, so the text is not valid JSON
   at all: the echo is still the first key, and the rest of the answer is everything after its
   opening quote. */
function salvageEchoEncoded(raw) {
  const at = raw.indexOf('"echo"');
  if (at < 0) return null;
  const colon = raw.indexOf(':', at);
  const open = raw.indexOf('"', colon + 1);
  if (colon < 0 || open < 0) return null;
  return rebuildFrom('{"echo":"', raw.slice(open + 1).replace(/[\s}]+$/, ''));
}

export function extractJson(text) {
  const raw = String(text || '').trim();
  try { return repairDoubleEncoded(JSON.parse(raw)); } catch {}
  const start = raw.indexOf('{');
  const end = raw.lastIndexOf('}');
  if (start >= 0 && end > start) {
    try { return repairDoubleEncoded(JSON.parse(raw.slice(start, end + 1))); } catch { /* fall through */ }
  }
  return salvageEchoEncoded(raw);
}


/**
 * Ask for a JSON record, and give the model one chance to correct itself.
 *
 * Groq runs with `response_format: {type:'json_object'}` and enforces it at the
 * provider: when the model's answer is not valid JSON the request comes back as a
 * 400 with "Failed to validate JSON" and no content at all. Three probes on
 * 22 December failed two of them that way, and the reader was told nothing was
 * read from the case. The failure is almost always a stray token rather than a
 * wrong reading, so one repair turn is worth more than a second provider.
 *
 * Two paths are repaired, both exactly once: a provider 400 that is about JSON,
 * and content that came back but does not parse. The repair costs one more call
 * from the allowance, which is the honest price of an answer that can be read.
 * If the repair also fails the error is thrown as before, and the route turns it
 * into the floor's level rather than a 502 - see the callers.
 */
export async function askJson(env, messages, options) {
  let answer;
  try {
    answer = await ask(env, messages, options);
  } catch (error) {
    const kind = error instanceof ModelError ? error.kind : 'provider';
    const detail = String((error && (error.detail || error.message)) || error);
    if (kind !== 'json_invalid' && (kind !== 'bad_request' || !/json/i.test(detail))) throw error;
    answer = await ask(env, [
      ...messages,
      { role: 'user', content: 'Your previous reply was rejected by the provider as invalid JSON. Reply again with one JSON object and nothing else: no prose, no code fence, no trailing text.' },
    ], options);
  }
  const first = extractJson(answer.content);
  if (first) return { data: first, provider: answer.provider, model: answer.model, repaired: false };
  const repair = await ask(env, [
    ...messages,
    { role: 'assistant', content: String(answer.content).slice(0, 4000) },
    { role: 'user', content: 'That reply could not be read as JSON. Send the same record again as one JSON object and nothing else: no prose, no code fence, no trailing text.' },
  ], options);
  const second = extractJson(repair.content);
  if (second) return { data: second, provider: repair.provider, model: repair.model, repaired: true };
  throw new ModelError('bad_json', 'the answer was not JSON, and the repair turn was not either', repair.provider);
}

export function failureBody(error) {
  const kind = error instanceof ModelError ? error.kind : 'provider';
  /* The provider's own words stay in the log. "You have used up your daily free allocation" is
     Cloudflare talking to us, not to a patient, and no page shows it. */
  try {
    const detail = String((error && (error.detail || error.message)) || error).slice(0, 200);
    if (detail) console.log('homz model failure: ' + kind + ' ' + detail);
  } catch {}
  const nothing = 'nothing was read from this case and nothing was added to it';
  if (kind === 'unconfigured') {
    return { status: 503, body: { error: 'ai_not_configured', message: 'The clinical check needs a model provider key on this deployment, and none is set, so ' + nothing + '.' } };
  }
  if (kind === 'quota') {
    return { status: 429, body: { error: 'quota_exhausted', message: 'The free model allowance for today is used up. It resets at 00:00 UTC, and ' + nothing + '.' } };
  }
  if (kind === 'rate') {
    return { status: 429, body: { error: 'rate_limited', message: 'That was too many model requests in one minute. Wait a few seconds and run it again, and ' + nothing + '.' } };
  }
  if (kind === 'key') {
    return { status: 502, body: { error: 'provider_refused', message: 'The model provider refused this deployment\'s key, and ' + nothing + '.' } };
  }
  if (kind === 'bad_json') {
    return { status: 502, body: { error: 'bad_answer', message: 'The model answered with something that was not the record we asked for, so ' + nothing + '.' } };
  }
  return { status: 502, body: { error: 'model_failed', message: 'The model call failed, so ' + nothing + '.' } };
}
