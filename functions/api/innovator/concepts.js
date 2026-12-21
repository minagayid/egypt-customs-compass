/**
 * POST /api/innovator/concepts
 *
 * Takes the records a person ticked, resolves their full text where a free
 * open-access copy exists, and asks the model to combine them into three to five
 * concepts. Body: { items: [{ doi, title }], field?, query? }
 *
 * Guards that matter more than the model:
 *   - a record with no retrievable text is not described as if it had been read;
 *   - if nothing in the selection has text, the request is refused instead of
 *     answered from titles;
 *   - a concept that cites none of the selected records is dropped;
 *   - wording that claims novelty is flagged, never presented as a result.
 */

import { resolveAll } from '../../_lib/innovator-fulltext.mjs';
import { aiReady, aiRun } from '../../_lib/innovator-ai.mjs';
import {
  CONCEPT_MODELS, buildMessages, buildRetryMessages, conceptResult, parseConcepts, partialMessage, refusalMessage,
  validateConceptRequest,
} from '../../_lib/innovator-concepts.mjs';

const MAX_BODY = 6144;
/* The first model gets 45 s, because the same payload was measured at about 40 on
   it and an 18 s cap guaranteed a timeout for every model strong enough to do the
   job. The fallbacks share what is left of the request budget instead of each
   holding a slice of their own. */
const FIRST_MODEL_MS = 45000;
const FALLBACK_MS = 25000;
const CHAIN_BUDGET_MS = 85000;
const response = (body, status = 200) => Response.json(body, {
  status,
  headers: { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' },
});

async function readBody(request) {
  if (!request.body) return null;
  const reader = request.body.getReader();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  try {
    let text = '';
    let size = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_BODY) { await reader.cancel(); return { tooLarge: true }; }
      text += decoder.decode(value, { stream: true });
    }
    return { body: JSON.parse(text + decoder.decode()) };
  } catch {
    return null;
  }
}

export const onRequestPost = async ({ request, env }) => {
  if (!/^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type') || '')) {
    return response({ error: 'json_required' }, 415);
  }
  const read = await readBody(request);
  if (read && read.tooLarge) return response({ error: 'request_too_long' }, 413);
  const req = read ? validateConceptRequest(read.body) : null;
  if (!req) {
    return response({
      error: 'selection_required',
      message: 'Tick between one and eight results, then ask for concepts.',
    }, 400);
  }

  const sources = await resolveAll(req.items);
  const readable = sources.filter((s) => s.chars >= 200);
  /* A tick that could not be read is not the same as a tick that was used. It is
     named on the answer, so the page can say how many of the ticked records the
     concepts were actually built from. */
  const readableIds0 = new Set(readable.map((s) => s.doi));
  const unused = req.items.filter((i) => !readableIds0.has(i.doi)).map((i) => ({
    doi: i.doi,
    title: i.title,
    reason: (sources.find((x) => x.doi === i.doi) || {}).reason || 'no_open_text',
  }));
  if (!readable.length) {
    return response({
      status: 'refused',
      reason: 'no_open_text',
      concepts: [],
      message: 'These records do not have open full text or an abstract this page can read, so no concept was written. Tick records that have full text, or search again.',
      sources: conceptResult({ ok: false, reason: 'no_open_text', concepts: [], dropped: [] }, sources).sources,
      unused,
      used: 0,
      ticked: req.items.length,
    }, 422);
  }

  if (!aiReady(env)) {
    return response({
      error: 'ai_not_configured',
      message: 'The model is not bound to this deployment, so no concepts were written.',
      sources: conceptResult({ ok: false, reason: 'ai_not_configured', concepts: [], dropped: [] }, sources).sources,
    }, 503);
  }

  // Only a record whose text was actually read goes to the model. A title on its
  // own is not prior art anyone can combine, and a concept built from one is the
  // failure this step exists to avoid.
  const readableIds = new Set(readable.map((s) => s.doi));
  const withText = req.items.filter((i) => readableIds.has(i.doi));
  const messages = buildMessages({ items: withText, field: req.field, query: req.query, sources });
  /* A chain, not one model: each is tried until one returns text. The model that
     answered is named on the answer, and a chain that produced nothing names every
     model it asked and what each one did. */
  let raw;
  let modelUsed = '';
  const attempts = [];
  /* The retrieved text of each record, so a named element can be checked against
     what the record actually says rather than taken on the model's word. Built
     before the chain so each model's answer can be judged as it arrives. */
  const texts = new Map(readable.map((s) => [`doi:${s.doi}`, s.text || '']));
  const allowedIds = withText.map((i) => i.id);
  let parsed = null;
  const chainStart = Date.now();
  let first = true;
  for (const model of CONCEPT_MODELS) {
    const left = CHAIN_BUDGET_MS - (Date.now() - chainStart);
    if (left < 5000) { attempts.push({ model, state: 'skipped_budget' }); continue; }
    const cap = Math.min(first ? FIRST_MODEL_MS : FALLBACK_MS, left);
    first = false;
    try {
      const out = await Promise.race([
        aiRun(env, model, { messages, max_tokens: 2600, temperature: 0.35 }),
        new Promise((_, reject) => {
          const t = setTimeout(() => reject(Object.assign(new Error('timeout'), { reason: 'timeout' })), cap);
          if (t && typeof t.unref === 'function') t.unref();
        }),
      ]);
      const text = out && out.response !== undefined ? out.response : out;
      if (!String(text || '').trim()) { attempts.push({ model, state: 'empty' }); continue; }
      /* An answer of {"concepts":[]} is not an answer. The flash model returns one
         every time on short records, so the chain moves on to the next model
         instead of stopping at the first reply that parses. */
      const tried = parseConcepts(text, allowedIds, texts);
      if ((tried.concepts || []).length) {
        raw = text; modelUsed = model; parsed = tried;
        attempts.push({ model, state: 'answered', written: tried.written || 0, kept: tried.concepts.length });
        break;
      }
      /* The model did answer, and the guard rejected what it wrote. That is worth one
         repair with the rejection named, not another model making the same mistake:
         hand this answer to the retry below instead of walking the chain. */
      if ((tried.authored || 0) > 0) {
        raw = text; modelUsed = model; parsed = tried;
        attempts.push({ model, state: 'guard_rejected', authored: tried.authored || 0, kept: 0 });
        break;
      }
      attempts.push({ model, state: 'no_concepts', written: tried.written || 0 });
    } catch (error) {
      attempts.push({ model, state: (error && error.reason) || 'failed' });
    }
  }
  if (!raw) {
    return response({
      error: 'model_failed',
      provider: 'Workers AI',
      models: attempts,
      state: 'all_models_failed',
      message: 'No model in the Workers AI chain answered with anything usable, so no concepts were written.',
      sources: conceptResult({ ok: false, reason: 'model_failed', concepts: [], dropped: [] }, sources).sources,
    }, 502);
  }

  if (!parsed) parsed = parseConcepts(raw, allowedIds, texts);

  /* The citation rule stays. What changes is that the pipeline gives itself one
     more chance, with the ticked ids named, before it tells a person no. */
  if (!parsed.ok) {
    try {
      const problems = (parsed.dropped || []).slice(0, 8).map((d) => 'concept ' + (Number(d.index) + 1) + ': ' + (
        d.reason === 'no_source' ? 'cites none of the ticked records'
          : d.reason === 'no_derivation' ? 'cites a record without saying what it took from it'
            : d.reason === 'incomplete' ? 'is missing a title, an abstract, three ordered steps or a use'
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
      const again = await Promise.race([
        aiRun(env, modelUsed || CONCEPT_MODELS[0], { messages: retryMessages, max_tokens: 2600, temperature: 0.25 }),
        new Promise((_, reject) => {
        /* The loser of the race keeps its timer pending, which is fine in a Worker and
           keeps a Node test process alive for the whole timeout. unref lets the runner
           exit; it is absent in the Workers runtime, so the guard is the whole change. */
        const t = setTimeout(() => reject(Object.assign(new Error('timeout'), { reason: 'timeout' })), FALLBACK_MS);
        if (t && typeof t.unref === 'function') t.unref();
      }),
      ]);
      const rawAgain = again && again.response !== undefined ? again.response : again;
      const second = parseConcepts(rawAgain, withText.map((i) => i.id), texts);
      if (second.ok || (second.concepts || []).length > (parsed.concepts || []).length) parsed = second;
    } catch (error) {
      /* the first answer still stands */
    }
  }

  const body = conceptResult(parsed, sources);
  const keptCount = (parsed.concepts || []).length;
  body.written = parsed.written || 0;
  body.provider = 'Workers AI';
  body.model = modelUsed;
  body.attempts = attempts;
  body.unused = unused;
  body.used = withText.length;
  body.ticked = req.items.length;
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
