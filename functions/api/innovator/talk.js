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

import { TALK_MODEL, buildComposeMessages, buildReviseMessages, buildTalkMessages, parseCompose, parseTalk, validateTalk } from '../../_lib/innovator-talk.mjs';

const MAX_BODY = 65536;
const MODEL_TIMEOUT_MS = 45000;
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
  const req = read ? validateTalk(read.body) : null;
  if (!req) {
    return response({ error: 'conversation_required', message: 'Send the conversation so far, ending with your own message.' }, 400);
  }
  if (!env || !env.AI || typeof env.AI.run !== 'function') {
    return response({
      error: 'ai_not_configured',
      message: 'The model is not bound to this deployment, so nothing was written.',
    }, 503);
  }

  const messages = req.mode === 'compose'
    ? buildComposeMessages(req)
    : req.mode === 'revise'
      ? buildReviseMessages(req)
      : buildTalkMessages(req);
  let raw;
  try {
    const out = await Promise.race([
      env.AI.run(TALK_MODEL, { messages, max_tokens: req.mode === 'talk' ? 900 : 2600, temperature: req.mode === 'talk' ? 0.5 : 0.35 }),
      new Promise((_, reject) => setTimeout(() => reject(Object.assign(new Error('timeout'), { reason: 'timeout' })), MODEL_TIMEOUT_MS)),
    ]);
    raw = out && out.response !== undefined ? out.response : out;
  } catch (error) {
    return response({ error: 'model_failed', state: (error && error.reason) || 'failed', message: 'The model call failed, so nothing was written.' }, 502);
  }

  const parsed = req.mode === 'talk' ? parseTalk(raw) : parseCompose(raw);
  if (!parsed.ok) {
    return response({ error: parsed.reason, message: 'The model did not answer in a shape this page can use. Try again.' }, 422);
  }
  return response(req.mode === 'talk' ? parsed.turn : parsed.invention);
};

export const onRequest = (context) => context.request.method === 'POST'
  ? onRequestPost(context)
  : response({ error: 'method_not_allowed' }, 405);
