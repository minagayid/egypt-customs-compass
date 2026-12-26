// Confirm an address with the one-use token from the message.
//
// The token is claimed with a conditional write, so a link works once even if two tabs open it at
// the same moment. Nothing here signs anyone in: confirming an address is a fact about the account,
// not a way in.
import { fail, guard, json, readJson, redeemEmailChallenge, sameOrigin, takeAttempt, tooMany } from './_lib.mjs';

export async function onRequestPost({ request, env }) {
  if (!sameOrigin(request)) return fail(403, 'bad_origin', 'Cross-origin requests are not accepted.');
  try {
    const body = await readJson(request, 4000);
    const attempt = await takeAttempt(env, request, 'verify', 'all');
    if (!attempt.allowed) return tooMany(attempt.retryAfter, 'Too many confirmation attempts. Wait ' + attempt.retryAfter + ' seconds and try again.');
    const result = await redeemEmailChallenge(env, { token: body?.token });
    if (result.ok) return json({ verified: true, email: result.email });
    const messages = {
      token_missing: 'That link has no code in it.',
      token_expired: 'That link has expired. Ask for a new one.',
      token_not_usable: 'That link has already been used, or it is not one of ours.',
    };
    return fail(result.code === 'token_expired' ? 410 : 404, result.code, messages[result.code] || messages.token_not_usable);
  } catch (error) {
    return guard(error);
  }
}
