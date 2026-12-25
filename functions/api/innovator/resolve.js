// POST /api/innovator/resolve
//
// Body: { url }. Returns { ok, kind: 'doi'|'arxiv'|'title', value, title?, source }.
//
// A link in the search box is a page, not a query. This reads the page's own
// citation metadata and hands back the identifier it declares, so the search runs
// on the DOI the publisher printed rather than on the letters in its URL. A link
// whose URL already carries a DOI or an arXiv id is answered without a request.
//
// Nothing is stored and nothing is searched here: one page in, one identifier out.

import { resolveLink } from '../../../lib/innovator/resolve-link.mjs';

import { readBody } from '../../_lib/read-body.mjs';
const MAX_BODY = 1024;

const response = (body, status = 200) => Response.json(body, {
  status,
  headers: { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' },
});


export async function onRequestPost({ request }) {
  if (!/^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type') || '')) {
    return response({ ok: false, error: 'json_required' }, 415);
  }
  const read = await readBody(request, MAX_BODY);
  /* Over the cap is the same answer as unreadable here: this route takes one URL, so a
     body too large for it is not a body this route can use. */
  const body = read && !read.tooLarge ? read.body : null;
  if (!body || typeof body.url !== 'string' || !body.url.trim()) {
    return response({ ok: false, error: 'invalid_json' }, 400);
  }
  const got = await resolveLink(body.url);
  if (!got.ok) {
    const refused = ['not_a_url', 'only_http', 'private_host', 'credentials_in_url'];
    const status = refused.includes(got.reason) ? 400 : 422;
    return response({ ok: false, error: got.reason }, status);
  }
  return response({ ok: true, kind: got.kind, value: got.value, title: got.title || null, source: got.source });
}

export async function onRequest({ request }) {
  if (request.method === 'POST') return onRequestPost({ request });
  return new Response(null, { status: 405, headers: { allow: 'POST' } });
}
