/**
 * POST /api/innovator/guide
 *
 * Answers a question about the Saudi patent examination guide from the guide, and prints
 * a citation only when a check confirms the paragraph carries the answer.
 *
 * Body: { question }
 *
 * The rule lives in lib/innovator/guide-rule.mjs: retrieval, the citation check, and the
 * verdict the page is allowed to show. This file is only the wire: read the body, ask the
 * one model, hand its text to the rule, return the verdict.
 *
 * The model is Workers AI llama-3.3-70b through the same door the concepts and talk routes
 * use, and it is the only model this route asks. It is the model the page's measured
 * numbers came from, so the page can state a figure it can defend instead of borrowing one
 * from a model it is not running. If the door cannot serve it, the route says so and the
 * page stays dark; it never substitutes a different model and keeps the number.
 */

import { failureReason, providersReady, runChain } from '../../_lib/innovator-provider.mjs';
import { readBody } from '../../_lib/read-body.mjs';
import {
  ATTRIBUTION_MIN_OVERLAP, GUIDE_MODEL, PARAGRAPH_COUNT, judge, prompt, retrieve,
} from '../../../lib/innovator/guide-rule.mjs';

const MAX_BODY = 8192;
const MIN_QUESTION = 8;
const MAX_QUESTION = 1200;
/* One answer of six paragraphs, a rule and its reason: 700 tokens is about twice what
   the measured answers took. */
const MAX_TOKENS = 700;
/* The talk route measures this model at a few seconds per turn; 25 s is a wide margin
   for a longer prompt, and one retry inside a 45 s budget covers a slow minute. */
const FIRST_MS = 25000;
const NEXT_MS = 20000;
const BUDGET_MS = 45000;
/* A day: the guide's paragraphs do not change between deploys, and the question is the
   cache key, so a repeated question costs one call a day instead of one per visit. */
const GUIDE_CACHE_TTL = 86400;

const json = (body, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
});

const SYSTEM =
  'أنت مساعد يشرح دليل محتوى تقرير الفحص السعودي. تجيب فقط من المقاطع المعطاة، '
  + 'وتشير إلى رقم المقطع، وتقول صراحة إن كانت المقاطع لا تكفي.';

export async function onRequestPost({ request, env }) {
  const read = await readBody(request, MAX_BODY);
  if (!read) return json({ error: 'bad_request', message: 'Send a JSON body: { "question": "..." }.' }, 400);
  if (read.tooLarge) return json({ error: 'too_large', message: 'The question is too long.' }, 413);

  const question = String((read.body && read.body.question) || '').replace(/\s+/g, ' ').trim();
  if (question.length < MIN_QUESTION) {
    return json({ error: 'bad_request', message: 'Ask a fuller question about the guide.' }, 400);
  }
  if (question.length > MAX_QUESTION) {
    return json({ error: 'bad_request', message: 'Ask a shorter question about the guide.' }, 400);
  }

  const paragraphs = retrieve(question, PARAGRAPH_COUNT);
  if (!paragraphs.length) {
    return json({ status: 'unavailable', reason: 'no_paragraphs', message: 'The guide index is empty on this deployment.' }, 503);
  }

  /* This route asks the Workers AI binding only, so a deployment with just a Groq
     key is not a deployment that can serve it. */
  if (!providersReady(env).includes('workers-ai')) {
    return json({
      status: 'unavailable',
      reason: 'no_model',
      message: 'The guide page has no model on this deployment, so it answers nothing rather than answering from memory.',
      paragraphs,
    }, 503);
  }

  let chain;
  try {
    chain = await runChain(env, [
      { role: 'system', content: SYSTEM },
      { role: 'user', content: prompt(question, paragraphs) },
    ], {
      /* One provider, one model: no chain across providers for this route. */
      order: ['workers-ai'],
      model: GUIDE_MODEL,
      maxTokens: MAX_TOKENS,
      temperature: 0.2,
      firstMs: FIRST_MS,
      nextMs: NEXT_MS,
      budgetMs: BUDGET_MS,
      /* The guide is published text, so this call may be logged and cached on the
         gateway. The shared default stays off, because the concepts and talk turns
         carry an unregistered invention and nothing about it may be logged. This is
         the only route that opens it, and it opens it for one call. */
      gateway: { collectLog: true, skipCache: false, cacheTtl: GUIDE_CACHE_TTL, metadata: { route: 'innovator-guide' } },
    });
  } catch (error) {
    return json({ status: 'unavailable', reason: 'model_failed', message: 'The model call failed, so nothing was written.', paragraphs }, 502);
  }

  if (!chain.ok) {
    const why = failureReason(chain);
    return json({
      status: 'unavailable',
      reason: why || 'model_failed',
      message: why === 'quota'
        ? 'The free model allowance is spent for today. The paragraphs are below; no answer was written.'
        : 'The model did not answer, so nothing was written. The paragraphs are below.',
      model: GUIDE_MODEL,
      attempts: chain.attempts,
      paragraphs,
    }, why === 'quota' ? 429 : 502);
  }

  const verdict = judge(chain.content, paragraphs, ATTRIBUTION_MIN_OVERLAP);

  /* The model that wrote the answer is named in the response, not just in the code: the
     page states which model it ran on, because the measured figures belong to that model. */
  return json({
    status: verdict.status,
    cites: verdict.status === 'attributed' ? verdict.cited : [],
    overlap: verdict.overlap,
    threshold: ATTRIBUTION_MIN_OVERLAP,
    answer: verdict.answer || null,
    said: verdict.said || null,
    paragraphs: verdict.paragraphs,
    model: chain.model || GUIDE_MODEL,
    provider: chain.provider || 'workers-ai',
  });
}

export const onRequestGet = async () => json({
  error: 'method_not_allowed',
  message: 'POST { "question": "..." } to this route.',
}, 405);
