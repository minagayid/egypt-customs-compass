import { lookupSources, validateSourceQuery, MAX_PUBLIC_PATENT_WORDS } from '../../_lib/innovator-sources.mjs';

const response = (body, status = 200) => Response.json(body, { status, headers: { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' } });
const onRequestPost = async ({ request, env }) => {
  if (!/^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type') || '')) {
    return response({ error: 'json_required' }, 415);
  }
  let body;
  // Cap bytes even with chunked encoding. Never log or echo a malformed brief.
  if (!request.body) return response({ error: 'invalid_json' }, 400);
  const reader = request.body.getReader();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  try {
    let text = '', size = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 768) { await reader.cancel(); return response({ error: 'keywords_too_long' }, 413); }
      text += decoder.decode(value, { stream: true });
    }
    body = JSON.parse(text + decoder.decode());
  } catch {
    return response({ error: 'invalid_json' }, 400);
  }
  const query = validateSourceQuery(body);
  if (!query) return response({ error: 'public_keywords_required', message: `Use up to ${MAX_PUBLIC_PATENT_WORDS} short public search words. Do not include an invention brief or any private details.` }, 400);
  return response(await lookupSources(query, env, fetch, {publicPatentOnly: true}));
};
export const onRequest = (context) => context.request.method === 'POST'
  ? onRequestPost(context)
  : response({ error: 'method_not_allowed' }, 405);
