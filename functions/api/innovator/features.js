/**
 * Read the parts out of a brief, for the page to show as an editable list.
 * Nothing is claimed here: a part whose quote is not in the brief is dropped,
 * and a brief that names fewer than two parts is refused with a reason.
 */

import { extractFeatures } from '../../_lib/innovator-claims.mjs';

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });

const FEATURE_MODEL = '@cf/meta/llama-3.3-70b-instruct-fp8-fast';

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
  if (!env || !env.AI || typeof env.AI.run !== 'function') {
    return json({ error: 'ai_not_configured', message: 'The model is not bound to this deployment, so no parts were read.' }, 503);
  }
  const run = async (model, messages, options) => {
    const out = await env.AI.run(model, {
      messages,
      max_tokens: (options && options.max_tokens) || 700,
      temperature: (options && options.temperature) || 0.1,
    });
    if (out && out.response !== undefined) return out.response;
    if (out && out.choices && out.choices[0] && out.choices[0].message) return out.choices[0].message.content;
    return out;
  };
  try {
    const result = await extractFeatures(run, brief, { model: FEATURE_MODEL });
    return json({ status: result.status, reason: result.reason, features: result.features });
  } catch (error) {
    const detail = String((error && error.message) || error).slice(0, 200);
    const quota = /neuron|daily free allocation/i.test(detail);
    return json({
      error: quota ? 'quota_exhausted' : 'model_failed',
      message: quota
        ? 'The free daily model allocation is used up for today. It resets at 00:00 UTC, and no parts were read.'
        : 'The model call failed, so no parts were read.',
      detail,
    }, quota ? 429 : 502);
  }
};
