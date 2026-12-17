/**
 * Innovator draft endpoint.
 *
 * The flow is deliberate: the brief is read into a list of parts that must quote
 * the brief, the claims are written only from that list in sections, and every
 * claim set is checked before it is returned. A brief that cannot become claims
 * is refused with a reason instead of being answered with prose, and a claim set
 * that still fails a check comes back as "unchecked" with the failing parts
 * named, never as a silent pass.
 *
 * The model is Groq's free plan through functions/_lib/model-run.mjs: no card on
 * the account, and a request the plan will not carry comes back as an error
 * rather than a bill.
 */

import { draftInvention } from '../../_lib/innovator-claims.mjs';
import { makeRun, modelFailure, modelReady } from '../../_lib/model-run.mjs';

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });

export const onRequestPost = async ({ request, env }) => {
  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: 'body must be JSON', message: 'The request body must be JSON.' }, 400);
  }
  const brief = typeof body?.brief === 'string' ? body.brief.replace(/\s+/g, ' ').trim() : '';
  if (!brief) {
    return json({ error: 'brief_required', message: 'Describe the invention first: the parts it is made of and how they work together.' }, 400);
  }
  if (brief.length < 40) {
    return json({ error: 'brief_too_short', message: 'That is too short to read parts from. Describe the device in a few sentences.' }, 400);
  }
  if (brief.length > 4000) {
    return json({ error: 'brief_too_long', message: 'The brief is too long. Keep it under 4000 characters.' }, 400);
  }
  if (!modelReady(env)) {
    return json({ error: 'ai_not_configured', message: 'The model key is not set on this deployment, so no draft was written.' }, 503);
  }
  const run = makeRun(env);
  try {
    const result = await draftInvention(run, brief);
    return json(result);
  } catch (error) {
    const failure = modelFailure(error, 'no draft was written');
    return json(failure.body, failure.status);
  }
};
