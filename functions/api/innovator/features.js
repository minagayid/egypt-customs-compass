/**
 * Read the parts out of a brief, for the page to show as an editable list.
 * Nothing is claimed here: a part whose quote is not in the brief is dropped,
 * and a brief that names fewer than two parts is refused with a reason.
 */

import { extractFeatures } from '../../_lib/innovator-claims.mjs';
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
  if (brief.length < 40) {
    return json({ error: 'brief_too_short', message: 'That is too short to read parts from. Describe the device in a few sentences.' }, 400);
  }
  if (brief.length > 4000) {
    return json({ error: 'brief_too_long', message: 'The brief is too long. Keep it under 4000 characters.' }, 400);
  }
  if (!modelReady(env)) {
    return json({ error: 'ai_not_configured', message: 'The model key is not set on this deployment, so no parts were read.' }, 503);
  }
  const run = makeRun(env);
  try {
    const result = await extractFeatures(run, brief);
    return json({ status: result.status, reason: result.reason, features: result.features });
  } catch (error) {
    const failure = modelFailure(error, 'no parts were read');
    return json(failure.body, failure.status);
  }
};
