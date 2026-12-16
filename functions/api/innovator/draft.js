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
 * The model is Workers AI through the project's AI binding: no API key, and the
 * free allocation fails rather than bills.
 */

import { draftInvention } from '../../_lib/innovator-claims.mjs';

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
  if (!env || !env.AI || typeof env.AI.run !== 'function') {
    return json({ error: 'ai_not_configured', message: 'The model is not bound to this deployment, so no claims were written.' }, 503);
  }
  // env.AI.run resolves to the provider envelope, and the text (or, for a model
  // answering in JSON, the already-parsed object) sits on .response.
  const run = async (model, messages, options) => {
    const out = await env.AI.run(model, {
      messages,
      max_tokens: (options && options.max_tokens) || 800,
      temperature: (options && options.temperature) || 0.2,
    });
    if (out && out.response !== undefined) return out.response;
    if (out && out.choices && out.choices[0] && out.choices[0].message) return out.choices[0].message.content;
    return out;
  };
  try {
    const result = await draftInvention(run, brief);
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
