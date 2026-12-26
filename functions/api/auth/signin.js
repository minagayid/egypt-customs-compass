// Sign-in requires an existing membership in this site; it never enrolls an account.
import {
  ITERATIONS, accountsExist, getMembership, fail, findUserByEmail, getKV, guard, hasPassword, hashPassword, issueSession, json,
  normaliseEmail, readJson, sameOrigin, tenantOf, timingSafeEqualHex, takeAttempt, tooMany,
} from './_lib.mjs';

// A fixed salt for the miss path, so an unknown address costs the same as a wrong password.
const DUMMY_SALT = 'a3f1c9d2b7e4805611c2d3e4f5a6b7c8';

export async function onRequestPost({ request, env }) {
  if (!sameOrigin(request)) return fail(403, 'bad_origin', 'Cross-origin sign-ins are not accepted.');
  try {
    getKV(env);
    const body = await readJson(request, 20000);
    const tenant = tenantOf(body.tenant);
    if (!tenant) return fail(404, 'not_found', 'No such site.');
    /* Ten attempts per ten minutes per client, before the password is even read: a brute force is
       stopped at the door, and the answer says how long to wait rather than only that it failed. */
    const attempt = await takeAttempt(env, request, 'signin', tenant.id);
    if (!attempt.allowed) return tooMany(attempt.retryAfter, 'Too many sign-in attempts. Wait ' + attempt.retryAfter + ' seconds and try again.');
    const email = normaliseEmail(body.email);
    const password = String(body.password || '');
    const user = await findUserByEmail(env, email);
    /* An account created through Google has no password at all. It must not be signable with
       one, and it must not be faster to fail than an account that has a password: the dummy
       salt keeps the cost the same, and the answer stays the one sentence either way. */
    const canUsePassword = hasPassword(user);
    const hash = await hashPassword(password, canUsePassword ? user.salt : DUMMY_SALT, (user && user.iterations) || ITERATIONS);
    const membership = user ? await getMembership(env, tenant.id, user.id) : null;
    const passwordHolds = canUsePassword && timingSafeEqualHex(hash, user.hash);
    if (!passwordHolds) {
      // A known account never depends on a separate KV listing. Only a
      // confirmed empty store merits the first-use message.
      if (!user && (await accountsExist(env)) === false) {
        return fail(409, 'no_accounts',
          'No accounts have been created on this site yet. Accounts are opened by the site owner.');
      }
      return fail(401, 'bad_credentials', 'That email and password do not match an account.');
    }
    /* Signed in, whether or not this account has joined this project yet. Joining is the person's
       own action now, on the account page: the answer says which state they are in rather than
       refusing them at the door, because there is no owner to ask. */
    return new Response(JSON.stringify({
      signed_in: true, tenant: tenant.id, email: user.email, name: user.name, org: user.org || '',
      member: Boolean(membership),
      role: membership ? (membership.role || 'member') : null,
      member_since: membership ? membership.joined_at : null,
    }), {
      status: 200,
      headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'set-cookie': await issueSession(env, user, tenant.id) },
    });
  } catch (error) {
    return guard(error);
  }
}
