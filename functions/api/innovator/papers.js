/**
 * POST /api/innovator/papers
 *
 * One page of paper results from Crossref and OpenAlex, each with its own total
 * and its own status, plus the standing line that patents were not searched.
 * Body: { query, from?, to?, page?, perPage?, sort?, type? }
 */

import { searchUspto } from '../../_lib/innovator-uspto.mjs';
import { doiLookupParams, searchPapers, validatePaperSearch, normalizeDoi } from '../../_lib/innovator-papers.mjs';

import { readBody } from '../../_lib/read-body.mjs';
const MAX_BODY = 1024;
const response = (body, status = 200) => Response.json(body, {
  status,
  headers: { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' },
});


export const onRequestPost = async ({ request, env }) => {
  if (!/^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type') || '')) {
    return response({ error: 'json_required' }, 415);
  }
  const read = await readBody(request, MAX_BODY);
  if (read && read.tooLarge) return response({ error: 'request_too_long' }, 413);
  /* A DOI is an identifier, not a phrase. The keyword rule below refuses anything
     without a short search word in it, and a DOI is digits and punctuation, so the
     number was refused before any lookup could run and the page blamed the sources
     for not answering. A DOI is answered here, before that rule, and the rule stays
     exactly as it is for everything else. */
  const doi = normalizeDoi(read && read.body ? read.body.query : '');
  if (doi) {
    /* Answered here, before the keyword rule, because a DOI is digits and
       punctuation and that rule wants a short search word. Patents are not part of
       a DOI lookup, and saying so is the honest block rather than an empty one. */
    /* The range the reader set travels with the number. It used to be dropped here, so a
       record dated after the cutoff came back unmarked. */
    const exact = doiLookupParams(read.body);
    if (!exact) return response({error:'invalid_doi_request'},400);
    const answer = await searchPapers(
      exact,
      fetch, { patents: { status: 'skipped', rows: [], reason: 'doi_lookup' } });
    return response(answer);
  }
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
  /* The key is a deployment secret, not a constant: it raises OpenAlex's daily
     budget, and a deployment without one keeps behaving exactly as before. */
  const openAlexKey = String(env?.OPENALEX_API_KEY || '').trim();
  /* The patent register runs beside the publication registers, not after them: the page stops
     waiting at 20 s, and a second register that starts when the first finishes would spend the
     budget twice. A slow register gives up on its own and says so. */
  const patents = searchUspto(params.query, { env }).catch(() => ({ status: 'failed', rows: [], reason: 'no_answer' }));
  const patentResult = await Promise.race([
    patents,
    new Promise((resolve) => setTimeout(() => resolve({ status: 'failed', rows: [], reason: 'timeout' }), 8000))
  ]);
  const body = await searchPapers(
    { ...params, ...(contact ? { contact } : {}), ...(openAlexKey ? { openAlexKey } : {}) },
    fetch, { patents: patentResult });
  return response(body);
};

export const onRequest = (context) => context.request.method === 'POST'
  ? onRequestPost(context)
  : response({ error: 'method_not_allowed' }, 405);
