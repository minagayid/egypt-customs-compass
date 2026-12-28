/**
 * POST /api/innovator/concepts
 *
 * Takes the records a person ticked, resolves their full text where a free
 * open-access copy exists, and asks the model to combine them into three to five
 * concepts. Body: { items: [{ doi | arxiv, title }], field?, query? }
 *
 * Guards that matter more than the model:
 *   - a record with no retrievable text is not described as if it had been read;
 *   - if nothing in the selection has text, the request is refused instead of
 *     answered from titles;
 *   - a concept that cites none of the selected records is dropped;
 *   - wording that claims novelty is flagged, never presented as a result.
 */

import { resolveAll } from '../../_lib/innovator-fulltext.mjs';
import { failureMessage, failureReason, failureRetryAfter, failureStatus, providerReady, providersReady, runChain } from '../../_lib/innovator-provider.mjs';
import { readBody } from '../../_lib/read-body.mjs';
import {
  applyTextBudget, buildMessages, buildRetryMessages, conceptResult, parseConcepts, partialMessage, refusalMessage,
  validateConceptRequest,
} from '../../_lib/innovator-concepts.mjs';

/* A selection of eight records carrying their own text is not a 6 KB request. The cap is
   the refusal threshold for something genuinely oversized; the real limit on what reaches
   the model is the per-document and aggregate text budget applied below. */
const MAX_BODY = 32768;
/* The first model gets 45 s, because the same payload was measured at about 40 on
   it and an 18 s cap guaranteed a timeout for every model strong enough to do the
   job. The fallbacks share what is left of the request budget instead of each
   holding a slice of their own. */
/* Groq answers these in 2.5-5 s, so 22 s is four times the margin; a provider
   that has not answered by then is not going to save this attempt. */
const FIRST_MODEL_MS = 22000;
const FALLBACK_MS = 15000;
/* 45 s, not 85: an 86-second first attempt is one an audience has already
   given up on. Failing fast and saying why beats a slow silence. */
const CHAIN_BUDGET_MS = 45000;
/* One repair, on the provider that answered, inside what is left of the request. */
const REPAIR_MS = 15000;
/* Output caps: the first answer asks for three concepts at 2,800 tokens, the
   repair for 1,600, because 2,600 came back cut off at the cap twice. */
const FIRST_TOKENS = 2800;
const REPAIR_TOKENS = 1600;
/* Groq's free tier allows 8,000 tokens a minute. A first answer plus a repair
   crosses that on its own, and the second call would earn a 429 the person
   sees, so the repair waits for the minute instead. */
const GROQ_TOKENS_PER_MINUTE = 8000;
const response = (body, status = 200) => Response.json(body, {
  status,
  headers: { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' },
});


/* Both free providers reset their day at 00:00 UTC. */
function resetClock() {
  const now = new Date();
  const next = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1));
  try {
    return new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Cairo', hour: '2-digit', minute: '2-digit', hour12: false }).format(next);
  } catch (error) {
    return '02:00';
  }
}

export const onRequestPost = async ({ request, env }) => {
  if (!/^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type') || '')) {
    return response({ error: 'json_required' }, 415);
  }
  const read = await readBody(request, MAX_BODY);
  if (read && read.tooLarge) return response({ error: 'request_too_long' }, 413);
  const req = read ? validateConceptRequest(read.body) : null;
  /* A retracted record is refused by name, before any model is asked. Answering
     around it would leave the person thinking the withdrawn paper had been read. */
  if (req && req.refused === 'retracted') {
    return response({
      error: 'retracted_record',
      message: 'A record in this selection was retracted, so it cannot be used as evidence. Untick it and try again.',
      titles: Array.isArray(req.titles) ? req.titles.slice(0, 8) : [],
    }, 422);
  }
  if (!req) {
    return response({
      error: 'selection_required',
      message: 'Tick between one and eight results, then ask for concepts.',
    }, 400);
  }

  /* What is sent to the model is bounded here, not by the body cap, and the answer carries
     what was trimmed so the page can say what was actually used. */
  const budgeted = applyTextBudget(req.items);
  req.items = budgeted.items;
  const textBudget = { perDocument: budgeted.budget.perDocument, aggregate: budgeted.budget.aggregate, sent: budgeted.sent, trimmed: budgeted.trimmed };
  const sources = await resolveAll(req.items);
  const readable = sources.filter((s) => s.chars >= 200);
  /* A tick that could not be read is not the same as a tick that was used. It is
     named on the answer, so the page can say how many of the ticked records the
     concepts were actually built from. */
  const readableIds0 = new Set(readable.map((s) => s.id || `doi:${s.doi}`));
  const unused = req.items.filter((i) => !readableIds0.has(i.id)).map((i) => ({
    doi: i.doi,
    arxiv: i.arxiv || '',
    id: i.id,
    title: i.title,
    reason: (sources.find((x) => (x.id || `doi:${x.doi}`) === i.id) || {}).reason || 'no_open_text',
  }));
  if (!readable.length) {
    /* A record we ran out of time to read is not a record without open text. Saying
       the second when the first happened is a false statement about someone else's
       paper, made by our own timeout, so the two are separated here and the page is
       told which one it was. */
    const timedOut = unused.filter((u) => u.reason === 'timeout');
    const outOfBudget = unused.filter((u) => u.reason === 'rate_limited');
    const onlyTimeout = timedOut.length === unused.length;
    const allBusy = !onlyTimeout && unused.length > 0 && (timedOut.length + outOfBudget.length) === unused.length;
    const why = onlyTimeout ? 'timeout' : allBusy ? 'sources_busy' : 'no_open_text';
    const MESSAGES = {
      timeout: 'The sources did not answer in time to read these records, so no concept was written. Nothing is wrong with the records themselves. Run it again.',
      sources_busy: 'The sources that carry full text are out of their free budget or too slow right now, so nothing could be read and no concept was written. Nothing is wrong with the records themselves. Try again later.',
      no_open_text: 'These records do not have open full text or an abstract this page can read, so no concept was written. Tick records that have full text, or search again.',
    };
    return response({
      status: 'refused',
      reason: why,
      concepts: [],
      message: MESSAGES[why],
      sources: conceptResult({ ok: false, reason: why, concepts: [], dropped: [] }, sources).sources,
      unused,
      budget: textBudget,
      used: 0,
      ticked: req.items.length,
    }, 422);
  }

  if (!providerReady(env)) {
    return response({
      error: 'ai_not_configured',
      message: 'No model provider is configured on this deployment, so no concepts were written.',
      sources: conceptResult({ ok: false, reason: 'ai_not_configured', concepts: [], dropped: [] }, sources).sources,
    }, 503);
  }

  // Only a record whose text was actually read goes to the model. A title on its
  // own is not prior art anyone can combine, and a concept built from one is the
  // failure this step exists to avoid.
  const readableIds = new Set(readable.map((s) => s.id || `doi:${s.doi}`));
  const withText = req.items.filter((i) => readableIds.has(i.id));
  const messages = buildMessages({ items: withText, field: req.field, query: req.query, sources });
  /* Two providers, in order: Groq when this deployment holds its key, then the
     Workers AI binding. Whichever answers, the same guards judge it, and an
     answer the guard rejected comes back here so the repair can name what was
     wrong with it instead of another provider repeating the mistake. */
  const texts = new Map(readable.map((s) => [s.id || `doi:${s.doi}`, s.text || '']));
  const allowedIds = withText.map((i) => i.id);
  const chain = await runChain(env, messages, {
    maxTokens: FIRST_TOKENS,
    temperature: 0.35,
    firstMs: FIRST_MODEL_MS,
    nextMs: FALLBACK_MS,
    budgetMs: CHAIN_BUDGET_MS,
    jsonMode: true,
    secondPass: true,
    judge: (text) => {
      const tried = parseConcepts(text, allowedIds, texts);
      if ((tried.concepts || []).length) return { accept: true, value: tried };
      /* The model answered and the guard rejected every concept. That is worth one
         repair with the rejection named, not another provider making the same
         mistake: hand this answer to the retry below. */
      if ((tried.authored || 0) > 0) return { accept: true, stop: true, note: 'guard_rejected', value: tried };
      /* An empty list is not an answer. Move to the next provider. */
      return { accept: false, note: 'no_concepts' };
    },
  });
  const attempts = chain.attempts;
  if (!chain.ok) {
    return response({
      error: 'model_failed',
      state: 'all_models_failed',
      provider: chain.providers.join(' then ') || 'none',
      providers: chain.providers,
      attempts,
      reason: failureReason(chain),
      budget: textBudget,
      retryAfterSeconds: failureRetryAfter(chain),
      /* When the day comes back, on the reader's clock, computed here so the page and the
         assistant's route can say the same instant the same way (register #88). The page
         keeps no clock of its own. */
      resetAt: resetClock(),
      message: failureMessage(chain),
      sources: conceptResult({ ok: false, reason: 'model_failed', concepts: [], dropped: [] }, sources).sources,
    }, failureStatus(chain));
  }
  const raw = chain.content;
  const modelUsed = chain.model;
  const providerUsed = chain.provider;
  let parsed = chain.value;

  /* The citation rule stays. What changes is that the pipeline gives itself one
     more chance, with the ticked ids named, before it tells a person no. */
  if (!parsed.ok) {
    try {
      const problems = (parsed.dropped || []).slice(0, 8).map((d) => 'concept ' + (Number(d.index) + 1) + ': ' + (
        d.reason === 'no_source' ? 'cites none of the ticked records'
          : d.reason === 'invalid_reference' ? 'contains a reference outside the selected and cited records'
          : d.reason === 'no_derivation' ? 'cites a record without saying what it took from it'
            : d.reason === 'incomplete' ? 'is missing a title, an abstract, three ordered steps, a use or named parts'
              : d.reason === 'over_limit' ? 'is beyond the fifth concept'
              /* The guard knows which phrase was not found and in which record, so the
                 retry says that instead of repeating the rule it just broke. */
              : d.reason === 'element_not_in_record'
                ? `says the record ${d.recordId} contains "${d.element}", and that phrase does not appear in the text that was read from it`
                : d.reason === 'near_duplicate' ? `repeats concept ${d.of} with the same parts and the same steps`
                  : String(d.reason)));
      if (!problems.length) problems.push(parsed.written ? 'every concept was dropped' : 'you wrote no concepts at all');
      /* Name the records the answer ignored. The model wrote two concepts from two
         records and left the third untouched, which is why three were never
         reached; telling it which id it skipped is more use than repeating the
         count. */
      const usedIds = new Set((parsed.concepts || []).flatMap((c) => c.basedOn || []));
      const skipped = allowedIds.filter((id) => !usedIds.has(id));
      if (skipped.length) problems.push('no concept used these ticked records: ' + skipped.join(', '));
      const retryMessages = buildRetryMessages({ items: withText, field: req.field, query: req.query, sources, previousRaw: raw, problems });
      /* Wait out the minute rather than spend it on a 429. Four seconds is
         invisible to the person; a rate-limit error is not. */
      const spent = attempts.reduce((n, a) => n + ((a.tokens && a.tokens.total) || 0), 0);
      const estimate = 1400 + REPAIR_TOKENS;
      if (providerUsed === 'groq' && spent + estimate > GROQ_TOKENS_PER_MINUTE) {
        const hint = attempts.reduce((n, a) => Math.max(n, Number(a.resetMs) || 0), 0);
        const waitMs = hint > 0 ? hint + 200 : (60000 - (Date.now() % 60000)) + 200;
        if (waitMs > 0 && waitMs <= 20000) await new Promise((resolve) => setTimeout(resolve, waitMs));
      }
      const again = await runChain(env, retryMessages, {
        maxTokens: REPAIR_TOKENS,
        temperature: 0.25,
        firstMs: REPAIR_MS,
        budgetMs: REPAIR_MS,
        jsonMode: true,
        order: [providerUsed],
        judge: (text) => ({ accept: true, value: parseConcepts(text, allowedIds, texts) }),
      });
      for (const a of again.attempts) attempts.push({ ...a, phase: 'repair' });
      if (again.ok) {
        const second = again.value;
        if (second.ok || (second.concepts || []).length > (parsed.concepts || []).length) parsed = second;
      }
    } catch (error) {
      /* the first answer still stands */
    }
  }

  const body = conceptResult(parsed, sources);
  const keptCount = (parsed.concepts || []).length;
  body.written = parsed.written || 0;
  body.provider = providerUsed;
  body.model = modelUsed;
  body.providers = providersReady(env);
  body.attempts = attempts;
  body.unused = unused;
  body.used = withText.length;
  body.ticked = req.items.length;
  /* What the selection actually carried, after the budget: the page shows this rather than
     implying the whole file was read. */
  body.budget = textBudget;
  if (!parsed.ok) {
    body.needed = 3;
    body.kept = keptCount;
    body.ticked = withText.length;
    /* Fewer than three survived. If any survived, they are shown: a page that says
       "two of three came back, run it again for the third" is usable, and a bare
       refusal throws away concepts that passed every guard. Only a set with nothing
       in it is refused outright. */
    if (keptCount > 0) {
      body.status = 'partial';
      body.partial = true;
      body.message = partialMessage(keptCount);
      return response(body, 200);
    }
    body.message = refusalMessage(parsed, withText.length);
    return response(body, 422);
  }
  return response(body, 200);
};

export const onRequest = (context) => context.request.method === 'POST'
  ? onRequestPost(context)
  : response({ error: 'method_not_allowed' }, 405);
