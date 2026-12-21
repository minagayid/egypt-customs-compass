/**
 * POST /api/innovator/papers
 *
 * One page of paper results from Crossref and OpenAlex, each with its own total
 * and its own status, plus the standing line that patents were not searched.
 * Body: { query, from?, to?, page?, perPage?, sort?, type? }
 */

import { searchPapers, validatePaperSearch } from '../../_lib/innovator-papers.mjs';

const MAX_BODY = 1024;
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
  const params = read ? validatePaperSearch(read.body) : null;
  if (!params) {
    return response({
      error: 'public_keywords_required',
      message: 'Use up to eight short public search words and an optional date range. Do not send an invention brief.',
    }, 400);
  }
  /* The OpenAlex contact is a deployment value, not a constant in the code, so the
     address can be changed in the dashboard without a rebuild. It is sent on every
     OpenAlex request because that service asks callers to identify themselves. */
  const contact = String(env?.OPENALEX_CONTACT || '').trim();
  return response(await searchPapers(contact ? { ...params, contact } : params));
};

export const onRequest = (context) => context.request.method === 'POST'
  ? onRequestPost(context)
  : response({ error: 'method_not_allowed' }, 405);
