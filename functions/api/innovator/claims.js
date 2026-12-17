/**
 * Write claims from the feature list the person has seen and edited, then check
 * them. The list is the only source of parts: an element in a claim that the
 * brief never named is reported, not kept.
 */

import { draftFromFeatures } from '../../_lib/innovator-claims.mjs';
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
  if (!brief) return json({ error: 'brief_required', message: 'The brief is missing.' }, 400);
  if (!Array.isArray(body?.features)) return json({ error: 'features_required', message: 'The parts list is missing.' }, 400);
  if (!modelReady(env)) {
    return json({ error: 'ai_not_configured', message: 'The model key is not set on this deployment, so no claims were written.' }, 503);
  }
  const run = makeRun(env);
  try {
    const result = await draftFromFeatures(run, brief, body.features);
    return json(result);
  } catch (error) {
    const failure = modelFailure(error, 'no claims were written');
    return json(failure.body, failure.status);
  }
};
