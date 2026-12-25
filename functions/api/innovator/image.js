/**
 * POST /api/innovator/image
 *
 * Body: { concept: { title, parts, use } } or { prompt }.
 * Returns { kind: 'workers_ai', dataUrl } or { kind: 'none', reason }. The page labels every result as an illustration and
 * keeps its schematic when this comes back empty.
 */

import {
  IMAGE_KEEP_DAYS, MAX_PROMPT, generateImage, imageBudget, imageCacheKey, imageDayKey, imagePrompt, seedFor,
} from '../../_lib/innovator-image.mjs';

import { readBody } from '../../_lib/read-body.mjs';
const MAX_BODY = 4096;
const response = (body, status = 200) => Response.json(body, {
  status,
  headers: { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' },
});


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
  const read = await readBody(request, MAX_BODY);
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

  const seed = seedFor(prompt);
  /* The same concept is drawn once. The key is the whole prompt and the seed, so the same
     words never spend a second generation, and a page that reopens a concept shows the
     picture it already has. */
  const kv = env && env.ATLAS_ACCOUNTS_KV;
  const canStore = kv && typeof kv.get === 'function' && typeof kv.put === 'function';
  const key = imageCacheKey(prompt, seed);
  if (canStore) {
    try {
      const kept = await kv.get(key, 'json');
      if (kept && kept.dataUrl) {
        return response({
          kind: kept.kind || 'workers_ai', model: kept.model || '', seed, dataUrl: kept.dataUrl,
          prompt, cached: true,
          note: 'An illustration of the concept, not an engineering drawing, and not to scale.',
        });
      }
    } catch (error) { /* a cache that cannot be read is not an error: the image is drawn */ }
    /* The day's ceiling, counted in the same store. A busy day must not spend the free
       allowance on pictures alone, and a refusal says which ceiling it hit. */
    try {
      const count = Number(await kv.get(imageDayKey(), 'text')) || 0;
      const budget = imageBudget(count);
      if (!budget.allowed) {
        return response({
          kind: 'none', seed, prompt, reason: 'allowance_used', resetAt: resetClock(),
          message: 'This site has made its pictures for today. The allowance comes back at ' + resetClock() + '.',
          dayCap: budget.cap, dayUsed: budget.used,
        });
      }
    } catch (error) { /* a counter that cannot be read does not stop a single image */ }
  }
  const image = await generateImage({ prompt, seed, concept }, env);
  /* Only a picture that was actually drawn is kept and counted: a refusal costs nothing. */
  if (canStore && image && image.dataUrl) {
    try {
      await kv.put(key, JSON.stringify({ dataUrl: image.dataUrl, kind: image.kind, model: image.model || '' }),
        { expirationTtl: IMAGE_KEEP_DAYS * 24 * 60 * 60 });
      const count = Number(await kv.get(imageDayKey(), 'text')) || 0;
      await kv.put(imageDayKey(), String(count + 1), { expirationTtl: 2 * 24 * 60 * 60 });
    } catch (error) { /* an image that could not be kept is still a picture for this reader */ }
  }
  return response({
    ...image,
    /* Which provider drew it, named rather than implied: when the free allowance has gone on
       cases, a visitor may get a Pollinations or Space picture, and a picture that silently
       changes source is the same failure as a sentence that silently changes author. */
    drawn_by: image && image.kind ? image.kind : 'none',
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
