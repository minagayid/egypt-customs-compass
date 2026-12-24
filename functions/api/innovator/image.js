/**
 * POST /api/innovator/image
 *
 * Body: { concept: { title, parts, use } } or { prompt }.
 * Returns { kind: 'workers_ai', dataUrl } or { kind: 'none', reason }. The page labels every result as an illustration and
 * keeps its schematic when this comes back empty.
 */

import { MAX_PROMPT, generateImage, imagePrompt, seedFor } from '../../_lib/innovator-image.mjs';

const MAX_BODY = 4096;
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

/* Both free providers reset their day at 00:00 UTC. */
function resetClock() {
  const now = new Date();
  const next = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1));
  try {
    return new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Cairo', hour: '2-digit', minute: '2-digit', hour12: false }).format(next);
  } catch (error) {
    return '02:00';
  }
}

export const onRequestPost = async ({ request, env }) => {
  if (!/^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type') || '')) {
    return response({ error: 'json_required' }, 415);
  }
  const read = await readBody(request);
  if (read && read.tooLarge) return response({ error: 'request_too_long' }, 413);
  const body = read && read.body;
  if (!body || typeof body !== 'object' || Array.isArray(body)) return response({ error: 'concept_required' }, 400);
  const allowed = ['concept', 'prompt'];
  if (Object.keys(body).some((k) => !allowed.includes(k))) return response({ error: 'concept_required' }, 400);

  const concept = body.concept && typeof body.concept === 'object' ? body.concept : null;
  // A concept with no parts and no use is not a concept: a generic prompt would
  // produce a picture of nothing in particular, so it is refused instead.
  if (concept) {
    const title = String(concept.title || '').trim();
    const parts = Array.isArray(concept.parts) ? concept.parts.filter(Boolean) : [];
    if (title.length < 3 || (!parts.length && !String(concept.use || '').trim())) {
      return response({ error: 'concept_too_thin', message: 'A concept needs a title and at least one part or a use.' }, 400);
    }
  }
  const prompt = concept ? imagePrompt(concept) : String(body.prompt || '').replace(/\s+/g, ' ').trim();
  if (prompt.length < 20 || prompt.length > MAX_PROMPT) return response({ error: 'prompt_required' }, 400);

  const image = await generateImage({ prompt, seed: seedFor(prompt), concept }, env);
  return response({
    ...image,
    prompt,
    note: 'An illustration of the concept, not an engineering drawing, and not to scale.',
    /* When the image allowance is the thing that ran out, say when it comes back,
       on the reader's clock and computed here: the page keeps no clock of its own
       (tests/innovator-pool-note.test.mjs). */
    ...(image && image.reason === 'allowance_used' ? { resetAt: resetClock() } : {}),
  });
};

export const onRequest = (context) => context.request.method === 'POST'
  ? onRequestPost(context)
  : response({ error: 'method_not_allowed' }, 405);
