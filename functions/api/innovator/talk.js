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

import { TALK_MODEL, COMPOSE_SCHEMA, TALK_SCHEMA, buildComposeMessages, buildReviseMessages, buildTalkMessages, parseCompose, parseTalk, validateTalk } from '../../_lib/innovator-talk.mjs';
import { resolveAll } from '../../_lib/innovator-fulltext.mjs';
import { aiReady, aiRun } from '../../_lib/innovator-ai.mjs';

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
  if (!aiReady(env)) {
    return response({
      error: 'ai_not_configured',
      message: 'The model is not bound to this deployment, so nothing was written.',
    }, 503);
  }

  /* The conversation is grounded in the records the person ticked, the same way
     the concept step is: their own text, read here, with ids the reply can cite. */
  let records = [];
  if (req.mode === 'talk' && req.items.length) {
    const sources = await resolveAll(req.items);
    records = req.items.map((item) => {
      const s = sources.find((x) => x.doi === item.doi) || {};
      return { id: item.id, title: item.title || s.doi || item.doi, kind: s.kind || 'none', text: s.text || '' };
    });
  }
  const messages = req.mode === 'compose'
    ? buildComposeMessages(req)
    : req.mode === 'revise'
      ? buildReviseMessages(req)
      : buildTalkMessages({ ...req, records });
  /* One call, bounded, through the gateway. JSON mode is asked for on every
     call because the model this endpoint runs supports it; if the decoder
     cannot meet the schema it says so, and that is a reason to ask again
     without the constraint rather than to fail the turn. */
  const schema = req.mode === 'talk' ? TALK_SCHEMA : COMPOSE_SCHEMA;
  const bounded = (promise) => Promise.race([
    promise,
    new Promise((_, reject) => {
      /* The loser of the race keeps its timer pending, which is fine in a Worker and
         keeps a Node test process alive for the whole timeout. unref lets the runner
         exit; it is absent in the Workers runtime, so the guard is the whole change. */
      const t = setTimeout(() => reject(Object.assign(new Error('timeout'), { reason: 'timeout' })), MODEL_TIMEOUT_MS);
      if (t && typeof t.unref === 'function') t.unref();
    }),
  ]);

  const runOnce = async (msgs, opts) => {
    try {
      return await bounded(aiRun(env, TALK_MODEL, {
        messages: msgs,
        ...opts,
        response_format: { type: 'json_schema', json_schema: schema },
      }));
    } catch (error) {
      const message = String((error && error.message) || error);
      if (!/json/i.test(message)) throw error;
      return bounded(aiRun(env, TALK_MODEL, { messages: msgs, ...opts }));
    }
  };

  let raw;
  try {
    const out = await runOnce(messages, {
      max_tokens: req.mode === 'talk' ? 900 : 4000,
      temperature: req.mode === 'talk' ? 0.4 : 0.35,
    });
    raw = out && out.response !== undefined ? out.response : out;
  } catch (error) {
    return response({ error: 'model_failed', state: (error && error.reason) || 'failed', message: 'The model call failed, so nothing was written.' }, 502);
  }

  let parsed = req.mode === 'talk' ? parseTalk(raw, records.map((r) => r.id)) : parseCompose(raw);

  /* An answer that cannot be used gets one more ask with the shortfall named,
     in both modes. A talk turn used to have no second chance, and one turn in
     six came back unusable because of it. */
  if (!parsed.ok) {
    const d = parsed.detail || {};
    const shortfall = [
      d.parts !== undefined ? `you returned ${d.parts} named parts and at least 3 are needed` : '',
      d.assembly !== undefined ? `you returned ${d.assembly} assembly steps and at least 6 are needed` : '',
      !d.title ? 'the title was missing' : '',
      !d.summary ? 'the summary was missing' : '',
      !d.use ? 'the use statement was missing' : '',
    ].filter(Boolean).join('; ');
    const nudge = req.mode === 'talk'
      ? `Your previous answer could not be used: ${parsed.reason}. Return one reply as JSON only, in exactly the shape asked for, with a "reply" string, a "missing" list, a boolean "ready", and a "brief" object.`
      : `Your previous answer could not be used: ${shortfall || parsed.reason}. `
        + 'Return the whole invention again as JSON only, in the same shape, with a title, a summary of at most four sentences, at least three named parts, at least eight ordered assembly steps, and a use statement.';
    try {
      const again = await runOnce(messages.concat([{ role: 'user', content: nudge }]), {
        max_tokens: req.mode === 'talk' ? 900 : 4000,
        temperature: 0.25,
      });
      const rawAgain = again && again.response !== undefined ? again.response : again;
      const second = req.mode === 'talk' ? parseTalk(rawAgain, records.map((r) => r.id)) : parseCompose(rawAgain);
      if (second.ok) parsed = second;
    } catch (error) {
      /* the first answer stands */
    }
  }

  if (!parsed.ok) {
    return response({
      error: parsed.reason,
      detail: parsed.detail || null,
      message: 'The model did not answer in a shape this page can use. Try again.',
    }, 422);
  }
  return response(req.mode === 'talk' ? parsed.turn : parsed.invention);
};

export const onRequest = (context) => context.request.method === 'POST'
  ? onRequestPost(context)
  : response({ error: 'method_not_allowed' }, 405);
