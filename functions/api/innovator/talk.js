/**
 * POST /api/innovator/talk
 *
 * The conversation that turns a rough idea into a described invention.
 *   { mode: 'talk', messages: [...], field?, language? }     one turn
 *   { mode: 'compose', messages: [...], field?, language? }  the whole invention
 *
 * The model is the Workers AI binding the concept step already uses: free, no card.
 * When it is not bound the page says so rather than showing an empty thread.
 */

import { TALK_MODEL, COMPOSE_SCHEMA, TALK_SCHEMA, buildComposeMessages, buildReviseMessages, buildTalkMessages, capacityReply, parseCompose, parseTalk, refusalInContent, validateTalk } from '../../_lib/innovator-talk.mjs';
import { resolveAll } from '../../_lib/innovator-fulltext.mjs';
import { failureMessage, failureReason, failureRetryAfter, failureStatus, providerReady, providersReady, runChain } from '../../_lib/innovator-provider.mjs';

import { readBody } from '../../_lib/read-body.mjs';
import { contentWords, retrieve } from '../../../lib/innovator/guide-rule.mjs';
const MAX_BODY = 65536;
/* One provider's slot. Two providers, so a turn can take up to twice this. */
const MODEL_TIMEOUT_MS = 35000;
/* 3,000 for a compose turn, not 4,000: on Groq's 8,000-token minute a 4,000-token
   answer plus its own input can never share the minute with anything else. A
   compose answer cut at 3,000 degrades one answer; a 429 degrades the route. */
const COMPOSE_TOKENS = 3000;
/* Talk mode asked for 900 tokens, about 3,600 characters: a whole subtitle file
   could not fit, so every answer ran past the cap and came back cut. The provider
   clamps this to the model's own ceiling (6,000 on Groq's 8,000-token free minute,
   12,000 on the Workers AI models), so the number here is the ask, not the cap. */
const TALK_TOKENS = 8000;

/* Both free providers reset their day at 00:00 UTC. The sentence a visitor reads
   names that moment on their own clock, computed here rather than written down,
   so it stays right if the offset changes. */
function resetClock() {
  const now = new Date();
  const next = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1));
  try {
    return new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Cairo', hour: '2-digit', minute: '2-digit', hour12: false }).format(next);
  } catch (error) {
    return '02:00';
  }
}
/* Groq's free tier allows 8,000 tokens a minute, shared with the concept step. */
const GROQ_TOKENS_PER_MINUTE = 8000;
const response = (body, status = 200) => Response.json(body, {
  status,
  headers: { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' },
});


export const onRequestPost = async ({ request, env }) => {
  if (!/^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type') || '')) {
    return response({ error: 'json_required' }, 415);
  }
  const read = await readBody(request, MAX_BODY);
  if (read && read.tooLarge) return response({ error: 'request_too_long' }, 413);
  const req = read ? validateTalk(read.body) : null;
  if (!req) {
    return response({ error: 'conversation_required', message: 'Send the conversation so far, ending with your own message.' }, 400);
  }
  if (!providerReady(env)) {
    return response({
      error: 'ai_not_configured',
      message: 'No model provider is configured on this deployment, so nothing was written.',
    }, 503);
  }
  /* A caller that names one provider gets that provider or an error, never a
     quiet substitution: a batch job asking for the binding is asking to leave
     Groq alone, and answering from Groq would spend exactly what it set out to
     save. */
  const ready = providersReady(env);
  if (req.provider !== 'auto' && !ready.includes(req.provider)) {
    return response({
      error: 'provider_not_configured',
      provider: req.provider,
      providers: ready,
      message: 'That model provider is not configured on this deployment, so nothing was written.',
    }, 503);
  }

  /* The conversation is grounded in the records the person ticked, the same way
     the concept step is: their own text, read here, with ids the reply can cite. */
  let records = [];
  if (req.mode === 'talk' && req.items.length) {
    const sources = await resolveAll(req.items);
    records = req.items.map((item) => {
      const s = sources.find((x) => x.doi === item.doi) || {};
      return { id: item.id, title: item.title || s.doi || item.doi, kind: s.kind || 'none', text: s.text || '' };
    });
  }
  const messages = req.mode === 'compose'
    ? buildComposeMessages(req)
    : req.mode === 'revise'
      ? buildReviseMessages(req)
      : buildTalkMessages({ ...req, records });
  /* Groq first when the key is set, then the Workers AI binding, never in
     parallel. Groq takes a json_object hint; the binding keeps the stricter
     json_schema it already answers to. Each provider gets its own 35 s, so a
     Groq per-minute limit hands over to the binding instead of failing the turn. */
  const schema = req.mode === 'talk' ? TALK_SCHEMA : COMPOSE_SCHEMA;
  const ask = (msgs, extra = {}) => runChain(env, msgs, {
    /* 3,000 for a compose turn, not 4,000: on Groq's 8,000-token minute a 4,000-token
       answer plus its own input can never share the minute with anything else. A
       compose answer cut at 3,000 degrades one answer; a 429 degrades the route. */
    maxTokens: req.maxTokens || (req.mode === 'talk' ? TALK_TOKENS : COMPOSE_TOKENS),
    temperature: req.mode === 'talk' ? 0.4 : 0.35,
    firstMs: MODEL_TIMEOUT_MS,
    nextMs: MODEL_TIMEOUT_MS,
    budgetMs: MODEL_TIMEOUT_MS * 2,
    jsonMode: true,
    workersFormat: { type: 'json_schema', json_schema: schema },
    /* A refusal is a failed attempt, not an answer. gpt-oss-120b answered "I can't help with that
       topic" to a real question on the live route on 26 December, inside the schema, so the parser
       accepted it and the visitor read a refusal as the site's answer. The judge below makes the
       chain treat it the way it treats a rate limit: this provider failed, try the next one. */
    ...(req.mode === 'talk' ? { judge: (content) => (refusalInContent(content) ? { accept: false, note: 'refused' } : { accept: true }) } : {}),
    /* No provider named means the old order, Groq then the binding. */
    ...(req.provider === 'auto' ? {} : { order: [req.provider] }),
    /* A named model is already checked against the closed list for that provider
       in validateTalk; an absent one leaves each provider on its own default. */
    ...(req.model ? { model: req.model } : {}),
    ...extra,
  });

  let chain;
  try {
    chain = await ask(messages);
  } catch (error) {
    return response({ error: 'model_failed', state: 'all_models_failed', message: 'The model call failed, so nothing was written.' }, 502);
  }
  if (!chain.ok) {
    const why = failureReason(chain);
    /* A spent allowance or a busy minute is not the visitor's fault and not a
       broken page: the turn comes back in the shape a normal turn has, in their
       own language, and says when it returns. The real reason stays in the
       attempt records and in the log.
       Only the unpinned route gets this. A caller that named one provider is a
       batch job, and a batch job must see the failure rather than a polite
       sentence it could mistake for content. */
    if (why === 'quota' || why === 'busy' || why === 'busy_then_quota' || why === 'refused') {
      const kind = why === 'refused' ? 'refused' : (why === 'busy' ? 'busy' : 'out');
      const at = resetClock();
      const said = capacityReply(req.language, kind, at);
      console.warn('[innovator/talk] capacity ' + kind, JSON.stringify(chain.attempts));
      if (req.mode === 'talk' && req.provider === 'auto') {
        /* The models are out. Before saying so, answer from the guide itself when the question is
           one the guide's own paragraphs cover: that is retrieval, it costs no neurons, and it
           carries the paragraph number so a person can check it. It is labelled as retrieval in
           the reply and in `answeredBy`, because a person who cannot tell the two apart will trust
           the weaker one more than it deserves. */
        const fromGuide = retrievalAnswer(req, kind, at);
        if (fromGuide) {
          console.warn('[innovator/talk] retrieval fallback used', JSON.stringify({ capacity: kind, paragraphs: fromGuide.cited }));
          return response({ ...fromGuide, attempts: chain.attempts, retryAfterSeconds: failureRetryAfter(chain) });
        }
        return response({
          reply: said, cited: [], missing: [], ready: false, brief: null, warnings: [],
          label: 'capacity_not_a_search', capacity: kind,
          resetAt: kind === 'out' ? at : null, answeredBy: 'none',
          attempts: chain.attempts, retryAfterSeconds: failureRetryAfter(chain),
        });
      }
      return response({
        error: 'capacity_out', capacity: kind, message: said,
        resetAt: kind === 'out' ? at : null, reason: why,
        attempts: chain.attempts, retryAfterSeconds: failureRetryAfter(chain),
      }, 503);
    }
    return response({
      error: 'model_failed',
      state: 'all_models_failed',
      providers: chain.providers,
      attempts: chain.attempts,
      reason: failureReason(chain),
      retryAfterSeconds: failureRetryAfter(chain),
      message: failureMessage(chain),
    }, failureStatus(chain));
  }
  const raw = chain.content;
  const providerUsed = chain.provider;

  let parsed = req.mode === 'talk' ? parseTalk(raw, records.map((r) => r.id)) : parseCompose(raw);

  /* An answer that cannot be used gets one more ask with the shortfall named,
     in both modes. A talk turn used to have no second chance, and one turn in
     six came back unusable because of it. */
  if (!parsed.ok) {
    const d = parsed.detail || {};
    const shortfall = [
      d.parts !== undefined ? `you returned ${d.parts} named parts and at least 3 are needed` : '',
      d.assembly !== undefined ? `you returned ${d.assembly} assembly steps and at least 6 are needed` : '',
      !d.title ? 'the title was missing' : '',
      !d.summary ? 'the summary was missing' : '',
      !d.use ? 'the use statement was missing' : '',
    ].filter(Boolean).join('; ');
    const nudge = req.mode === 'talk'
      ? `Your previous answer could not be used: ${parsed.reason}. Return one reply as JSON only, in exactly the shape asked for, with a "reply" string, a "missing" list, a boolean "ready", and a "brief" object.`
      : `Your previous answer could not be used: ${shortfall || parsed.reason}. `
        + 'Return the whole invention again as JSON only, in the same shape, with a title, a summary of at most four sentences, at least three named parts, at least eight ordered assembly steps, and a use statement.';
    /* The same minute guard as the concept step: a second call that would cross
       the minute waits for the window instead of earning a 429 the person sees. */
    if (providerUsed === 'groq') {
      const spent = (chain.attempts || []).reduce((n, a) => n + ((a.tokens && a.tokens.total) || 0), 0);
      const estimate = 1400 + (req.maxTokens || (req.mode === 'talk' ? TALK_TOKENS : COMPOSE_TOKENS));
      if (spent + estimate > GROQ_TOKENS_PER_MINUTE) {
        const hint = (chain.attempts || []).reduce((n, a) => Math.max(n, Number(a.resetMs) || 0), 0);
        const waitMs = hint > 0 ? hint + 200 : (60000 - (Date.now() % 60000)) + 200;
        if (waitMs > 0 && waitMs <= 20000) await new Promise((resolve) => setTimeout(resolve, waitMs));
      }
    }
    try {
      const again = await ask(messages.concat([{ role: 'user', content: nudge }]), {
        temperature: 0.25,
        order: [providerUsed],
      });
      if (again.ok) {
        const second = req.mode === 'talk' ? parseTalk(again.content, records.map((r) => r.id)) : parseCompose(again.content);
        if (second.ok) parsed = second;
      }
    } catch (error) {
      /* the first answer stands */
    }
  }

  if (!parsed.ok) {
    return response({
      error: parsed.reason,
      detail: parsed.detail || null,
      message: 'The model did not answer in a shape this page can use. Try again.',
    }, 422);
  }
  /* The attempt records travel with a successful answer too, the way the concept
     step already does it: a measurement that needs the provider, the model and
     the tokens should not have to wait for a failure to get them. */
  const answer = req.mode === 'talk' ? parsed.turn : parsed.invention;
  return response({
    ...answer, answeredBy: 'model', provider: providerUsed, model: chain.model, attempts: chain.attempts,
    /* What the answer cost and whether the cap cut it. */
    tokens: chain.tokens || null, maxTokens: chain.maxTokens || null,
    finishReason: chain.finishReason || null, truncated: Boolean(chain.truncated),
  });
};

/**
 * A guide paragraph that answers the question, or null.
 *
 * Used only when every model is out: the paragraphs are the guide's own text, the number is the
 * paragraph it came from, and the reply says it was retrieved rather than written. The overlap
 * floor is the same idea as the citation check in the guide route - a paragraph that shares fewer
 * than a third of the question's content words is not an answer to it, and saying nothing is
 * better than printing the nearest paragraph and calling it one.
 */
export function retrievalAnswer(req, capacity, resetAt) {
  const last = [...(req.messages || [])].reverse().find((m) => m.role === 'user');
  const question = String((last && last.content) || '').replace(/\s+/g, ' ').trim();
  if (question.length < 12) return null;
  const wanted = contentWords(question);
  if (!wanted.size) return null;
  const [top] = retrieve(question, 1);
  if (!top || !top.text) return null;
  const have = contentWords(`${top.heading} ${top.text}`);
  let shared = 0;
  for (const w of wanted) if (have.has(w)) shared += 1;
  const overlap = shared / wanted.size;
  if (overlap < 0.34) return null;
  const ar = req.language === 'ar';
  const head = ar
    ? 'الرد ده من الدليل نفسه، مش من موديل: المقطع ' + top.n + ' بيقول:'
    : 'This is the guide itself, not a model: paragraph ' + top.n + ' says:';
  const tail = ar
    ? 'موديلات النهارده خلصت، فالرد ده استرجاع من نص الدليل ومش إجابة مكتوبة. راجع المقطع ' + top.n + '.'
    : 'The models are out for today, so this is retrieved from the guide, not written by one. Check paragraph ' + top.n + '.';
  return {
    reply: head + '\n\n' + top.text + '\n\n' + tail,
    cited: [top.n], missing: [], ready: false, brief: null, warnings: [],
    label: 'retrieval_not_a_model', answeredBy: 'retrieval', capacity,
    resetAt: capacity === 'out' ? resetAt : null,
    overlap: Math.round(overlap * 100) / 100,
  };
}

export const onRequest = (context) => context.request.method === 'POST'
  ? onRequestPost(context)
  : response({ error: 'method_not_allowed' }, 405);
