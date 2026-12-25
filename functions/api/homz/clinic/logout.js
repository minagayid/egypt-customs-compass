import { clearSession, endSession, fail, sameOrigin } from '../_lib.mjs';

/* Signing out ends the session, it does not only ask the browser to forget it. The record behind
 * the cookie is deleted, so a copy of the cookie taken before the click stops working too: that is
 * the difference between a logout and a suggestion. */
export async function onRequestPost({ request, env }) {
  if (!sameOrigin(request)) return fail(403, 'bad_origin', 'Cross-origin submissions are not accepted.');
  let revoked = false;
  try { ({ revoked } = await endSession(env, request)); } catch { revoked = false; }
  return new Response(JSON.stringify({ signed_out: true, session_ended: revoked }), {
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'set-cookie': clearSession() },
  });
}
