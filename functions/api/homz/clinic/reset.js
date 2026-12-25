// Redeem an owner-issued reset token. POST only, never signs anyone in.
import { isDemo, demoRefusal, clientKey, fail, getKV, guard, hashPassword, newSalt, readJson, sameOrigin, tooManyAttempts } from '../_lib.mjs';
import { RESET_MIN_PASSWORD, redeemReset } from '../../../../lib/clinic-reset.mjs';

const MESSAGES = {
  token_missing: 'Open the reset link you were given.',
  weak_password: `Use at least ${RESET_MIN_PASSWORD} characters for the new password.`,
  token_expired: 'That link has expired. Ask the clinic owner for a new one.',
  token_not_usable: 'That link cannot be used. Ask the clinic owner for a new one.',
};

export async function onRequestGet() {
  // A reset link is a POST target, never a page that acts on a GET: a link opened by a
  // mail scanner must not consume it.
  return fail(405, 'post_only', 'This link has to be submitted from the reset form.');
}

export async function onRequestPost({ request, env }) {
  if (isDemo(env)) return demoRefusal();
  if (!sameOrigin(request)) return fail(403, 'bad_origin', 'Cross-origin submissions are not accepted.');
  try {
    getKV(env);
    const key = 'reset:' + clientKey(request);
    if (await tooManyAttempts(env, key, 8)) {
      return fail(429, 'too_many', 'Too many attempts from this connection. Wait ten minutes and try again.');
    }
    const body = await readJson(request, 20000);
    const result = await redeemReset(getKV(env), {
      token: body.token,
      password: body.password,
      hashPassword,
      newSalt,
      client: clientKey(request),
    });
    if (!result.ok) return fail(result.code === 'weak_password' ? 400 : 404, result.code, MESSAGES[result.code] || MESSAGES.token_not_usable);
    // No Set-Cookie: the person signs in with the new password, which also proves it works.
    return new Response(JSON.stringify({ reset: true, email: result.email }), {
      headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
    });
  } catch (error) {
    return guard(error);
  }
}
