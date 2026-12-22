/**
 * POST /api/innovator/patent
 *
 * One publication number in, one record out, from the EPO Publication Server.
 * This is a lookup of a number a person already has. It is not a search: the
 * page says patents are not searched here, and this endpoint cannot search.
 * Body: { number }
 */

import { lookupPublication, parsePublicationNumber } from '../../_lib/innovator-patent.mjs';

const MAX_BODY = 512;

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

export const onRequestPost = async ({ request }) => {
  if (!/^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type') || '')) {
    return response({ error: 'json_required' }, 415);
  }
  const read = await readBody(request);
  if (!read || !read.body || read.tooLarge) return response({ error: 'bad_request' }, 400);
  const raw = typeof read.body.number === 'string' ? read.body.number.trim() : '';
  if (!raw) return response({ error: 'number_required' }, 400);
  if (raw.length > 40) return response({ error: 'number_too_long' }, 400);
  const parsed = parsePublicationNumber(raw);
  if (!parsed) {
    return response({
      ok: false,
      reason: 'not_a_number',
      message: 'That is not a European publication number. This box takes one number, such as EP4369598A1 or 4369598.',
    }, 400);
  }
  const found = await lookupPublication(raw);
  if (found.ok) {
    return response({
      ok: true,
      record: found.record,
      url: found.url,
      lookup: { number: parsed.number, kind: parsed.kind || '', tried: found.tried },
    });
  }
  /* A register that answers 500 for a number we asked about is not proof that
     the patent does not exist, so the page gets the status and says which it is. */
  return response({
    ok: false,
    reason: found.reason,
    lookup: { number: parsed.number, kind: parsed.kind || '', tried: found.tried },
    message: found.reason === 'rate_limited'
      ? 'The EPO Publication Server is refusing automated queries right now. Nothing was found either way; try again later.'
      : found.reason === 'unreachable'
        ? 'The EPO Publication Server did not answer. Nothing was found either way.'
        : 'The EPO Publication Server did not return a document for that number. That can mean the number is not published, or that the number or the kind is wrong. This page cannot tell which.',
  }, 404);
};
