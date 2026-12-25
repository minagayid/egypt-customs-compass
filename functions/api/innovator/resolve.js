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
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_BODY) { await reader.cancel(); return null; }
      text += decoder.decode(value, { stream: true });
    }
    return JSON.parse(text + decoder.decode());
  } catch {
    return null;
  }
}

export async function onRequestPost({ request }) {
  if (!/^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type') || '')) {
    return response({ ok: false, error: 'json_required' }, 415);
  }
  const body = await readBody(request);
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
