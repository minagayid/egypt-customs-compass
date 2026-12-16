import { clearSession, fail, sameOrigin } from '../_lib.mjs';

export async function onRequestPost({ request }) {
  if (!sameOrigin(request)) return fail(403, 'bad_origin', 'Cross-origin submissions are not accepted.');
  return new Response(JSON.stringify({ signed_out: true }), {
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'set-cookie': clearSession() },
  });
}
