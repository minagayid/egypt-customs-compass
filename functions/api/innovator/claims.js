/**
 * Write claims from the feature list the person has seen and edited, then check
 * them. The list is the only source of parts: an element in a claim that the
 * brief never named is reported, not kept.
 */

import { draftFromFeatures } from '../../_lib/innovator-claims.mjs';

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
  if (!env || !env.AI || typeof env.AI.run !== 'function') {
    return json({ error: 'ai_not_configured', message: 'The model is not bound to this deployment, so no claims were written.' }, 503);
  }
  const run = async (model, messages, options) => {
    const out = await env.AI.run(model, {
      messages,
      max_tokens: (options && options.max_tokens) || 900,
      temperature: (options && options.temperature) || 0.2,
    });
    if (out && out.response !== undefined) return out.response;
    if (out && out.choices && out.choices[0] && out.choices[0].message) return out.choices[0].message.content;
    return out;
  };
  try {
    const result = await draftFromFeatures(run, brief, body.features);
    return json(result);
  } catch (error) {
    const detail = String((error && error.message) || error).slice(0, 200);
    const quota = /neuron|daily free allocation/i.test(detail);
    return json({
      error: quota ? 'quota_exhausted' : 'model_failed',
      message: quota
        ? 'The free daily model allocation is used up for today. It resets at 00:00 UTC, and nothing was written.'
        : 'The model call failed, so nothing was written.',
      detail,
    }, quota ? 429 : 502);
  }
};
