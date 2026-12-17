/**
 * The one place the Innovator claim flow calls a model.
 *
 * Groq's OpenAI-compatible chat API on the free plan: no card, and a request the
 * plan will not carry comes back as an error rather than a bill. The calling code
 * still names its own model constant, but every name maps to GROQ_MODEL here, so
 * the flow's behaviour does not depend on which provider is behind it.
 *
 * Failure is classified rather than guessed: the daily allowance, a per-minute
 * limit, a refused key and a broken call each get their own message, and every
 * one of them returns nothing rather than a partial answer.
 */

const ENDPOINT = 'https://api.groq.com/openai/v1/chat/completions';

/** The free plan carries gpt-oss-120b at 8K tokens a minute and 200K a day. */
export const GROQ_MODEL = 'openai/gpt-oss-120b';

const TIMEOUT_MS = 20000;

export class ModelError extends Error {
  constructor(kind, detail, retryAfter) {
    super(detail);
    this.kind = kind;
    this.detail = detail;
    this.retryAfter = retryAfter || null;
  }
}

/** True when the deployment holds a key. Without one the flow refuses instead of trying. */
export function modelReady(env) {
  return Boolean(env && typeof env.GROQ_API_KEY === 'string' && env.GROQ_API_KEY.trim().length > 10);
}

/**
 * Returns the `run(model, messages, options)` the claim library expects. It
 * resolves to the model's text, which the library parses itself.
 */
export function makeRun(env) {
  const key = String(env.GROQ_API_KEY).trim();
  return async function run(model, messages, options) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    let response;
    try {
      response = await fetch(ENDPOINT, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: 'Bearer ' + key },
        body: JSON.stringify({
          model: GROQ_MODEL,
          messages,
          max_tokens: (options && options.max_tokens) || 700,
          temperature: (options && options.temperature) || 0.1,
        }),
        signal: controller.signal,
      });
    } catch (error) {
      const detail = String((error && error.message) || error).slice(0, 200);
      throw new ModelError('unreachable', detail);
    } finally {
      clearTimeout(timer);
    }

    if (!response.ok) {
      const text = await response.text().catch(() => '');
      const detail = (response.status + ' ' + text).replace(/\s+/g, ' ').trim().slice(0, 200);
      const remaining = response.headers.get('x-ratelimit-remaining-requests');
      const retry = Number(response.headers.get('retry-after'));
      let kind = 'provider';
      if (response.status === 429) kind = remaining === '0' ? 'quota' : 'rate';
      else if (response.status === 401 || response.status === 403) kind = 'key';
      throw new ModelError(kind, detail, Number.isFinite(retry) ? retry : null);
    }

    const payload = await response.json().catch(() => null);
    const message = payload && payload.choices && payload.choices[0] && payload.choices[0].message;
    const content = message ? message.content : null;
    if (typeof content !== 'string' || !content.trim()) {
      throw new ModelError('empty', 'the model returned no text');
    }
    return content;
  };
}

/**
 * The response body and status for a failed call. `nothing` is the clause the
 * caller's own words supply, for example 'no parts were read'.
 */
export function modelFailure(error, nothing) {
  const kind = error instanceof ModelError ? error.kind : 'provider';
  const detail = String((error && (error.detail || error.message)) || error).slice(0, 200);
  if (kind === 'quota') {
    return {
      status: 429,
      body: {
        error: 'quota_exhausted',
        message: 'The free model allowance for today is used up. It resets at 00:00 UTC, and ' + nothing + '.',
        detail,
      },
    };
  }
  if (kind === 'rate') {
    return {
      status: 429,
      body: {
        error: 'rate_limited',
        message: 'That was too many model requests in one minute. Wait a few seconds and run it again, and ' + nothing + '.',
        detail,
      },
    };
  }
  if (kind === 'key') {
    return {
      status: 502,
      body: {
        error: 'provider_refused',
        message: 'The model provider refused this deployment\'s key, and ' + nothing + '.',
        detail,
      },
    };
  }
  return {
    status: 502,
    body: {
      error: 'model_failed',
      message: 'The model call failed, so ' + nothing + '.',
      detail,
    },
  };
}
