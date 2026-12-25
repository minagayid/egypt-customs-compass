// POST /api/customs/origin - the exporter's question.
//
//   { "input": "<code | description>", "kind": "code|text",
//     "jurisdiction": "GB", "origin": "EG" }
//
// The importer's route prices a shipment and the inspector's compares a declaration. This one
// answers whether the destination's published line carries a rate for the sender's origin, which
// rate won, and what the preference still needs. It prices nothing: an exporter is not the one
// paying the duty, and a number here would invite it to be read as one.
import { engine, json } from './estimate.js';
import { handleEstimate, methodRefusal } from '../../../lib/customs/handler.mjs';
import { originAnswer } from '../../../lib/customs/origin.mjs';

export async function onRequestPost({ request, env }) {
  const type = request.headers.get('content-type') || '';
  if (!/application\/json/i.test(type)) {
    return json({ ok: false, error: { code: 'bad_content_type', message: 'send application/json' } }, 415);
  }
  const raw = await request.text();
  if (raw.length > 512 * 1024) return json({ ok: false, error: { code: 'too_large', message: 'the request is too large' } }, 413);
  let body;
  try { body = JSON.parse(raw); } catch { return json({ ok: false, error: { code: 'bad_json', message: 'the body is not JSON' } }, 400); }
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return json({ ok: false, error: { code: 'bad_json', message: 'the body is not a JSON object' } }, 400);
  }
  if (!body.input || typeof body.input !== 'string') {
    return json({ ok: false, error: { code: 'input_required', message: 'Give the goods as a code or in words.' } }, 400);
  }
  /* The origin is the whole question. Without it the route would answer with a rate for nothing in
   * particular, which reads as a preference that applies to everyone. */
  const origin = String(body.origin || '').trim().toUpperCase();
  if (origin.length < 2) {
    return json({ ok: false, error: { code: 'origin_required', message: 'Give the origin as a two-letter country code or a country name.' } }, 400);
  }

  try {
    const url = new URL(request.url);
    const { classifiers, getChapterFor, trained } = await engine(url.origin);
    const jurisdiction = String(body.jurisdiction || 'GB').toUpperCase();
    const classifier = classifiers[jurisdiction] || classifiers.EG;
    const answer = await handleEstimate(
      { input: body.input, kind: body.kind || 'text', jurisdiction, origin },
      { classifier, getChapterFor, env, trained, baseUrl: url.origin },
    );
    const shaped = originAnswer(answer, { origin });
    return json({ ok: shaped.verdict !== 'cannot_say', ...shaped }, shaped.verdict === 'cannot_say' ? 422 : 200);
  } catch (e) {
    return json({ ok: false, verdict: 'cannot_say', why: 'engine_failed', message: 'the engine could not answer' }, 500);
  }
}

/* The example in the refusal is this route's own body, so a person who got the method wrong is told
 * what this route takes rather than what its neighbour takes. */
const EXAMPLE = '{ "input": "8504.40", "jurisdiction": "GB", "origin": "EG" }';

export const onRequestGet = () => methodRefusal(EXAMPLE);
