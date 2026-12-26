// Redeem an owner-issued password reset. POST only, never signs anyone in, and a GET is
// refused so a link opened by a mail scanner cannot consume it.
import { MIN_PASSWORD, clientKey, fail, getKV, guard, json, readJson, redeemAccountReset, sameOrigin, takeAttempt, tooMany } from './_lib.mjs';

const MESSAGES = {
  token_missing: 'Open the reset link you were given.',
  weak_password: `Use at least ${MIN_PASSWORD} characters for the new password.`,
  token_expired: 'That link has expired. Ask the site owner for a new one.',
  token_not_usable: 'That link cannot be used. Ask the site owner for a new one.',
};

export async function onRequestGet() {
  return fail(405, 'post_only', 'This link has to be submitted from the reset form.');
}

export async function onRequestPost({ request, env }) {
  if (!sameOrigin(request)) return fail(403, 'bad_origin', 'Cross-origin submissions are not accepted.');
  try {
    getKV(env);
    const body = await readJson(request, 20000);
    /* Five resets an hour per client: a link is single-use, but guessing one is a numbers game and
       this is where it stops. */
    const attempt = await takeAttempt(env, request, 'reset', 'all');
    if (!attempt.allowed) return tooMany(attempt.retryAfter, 'Too many reset attempts. Wait ' + attempt.retryAfter + ' seconds and try again.');
    const result = await redeemAccountReset(env, { token: body.token, password: body.password });
    if (!result.ok) {
      const status = result.code === 'weak_password' ? 400 : 404;
      return fail(status, result.code, MESSAGES[result.code] || MESSAGES.token_not_usable);
    }
    // No Set-Cookie: the person signs in with the new password, which proves it works.
    return json({ reset: true, email: result.email, signed_out_everywhere: true, audit_recorded: result.audit_recorded === true });
  } catch (error) {
    return guard(error);
  }
}
