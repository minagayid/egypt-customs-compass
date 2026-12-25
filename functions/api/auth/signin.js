// Sign-in requires an existing membership in this site; it never enrolls an account.
import {
  ITERATIONS, accountsExist, getMembership, fail, findUserByEmail, getKV, guard, hasPassword, hashPassword, issueSession, json,
  normaliseEmail, readJson, sameOrigin, tenantOf, timingSafeEqualHex,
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
    /* No account has been created here yet. "That email and password do not match an
       account" would send the person away believing they mistyped it. */
    if (!(await accountsExist(env))) {
      return fail(409, 'no_accounts',
        'No accounts have been created on this site yet. Accounts are opened by the site owner.');
    }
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
    /* The password is right and this project is not enabled for the account. Saying "that email
       and password do not match an account" sends the person to retype a password that was
       correct, and the page beside it promises the same details work on every project. The
       sentence is only safe here because the password has just been proved: an address alone
       never reaches it. */
    if (passwordHolds && !membership) {
      return fail(403, 'not_a_member',
        'This account exists, and this project is not enabled for it. Ask the site owner to enable it.');
    }
    if (!passwordHolds || !membership) {
      return fail(401, 'bad_credentials', 'That email and password do not match an account.');
    }
    return new Response(JSON.stringify({
      signed_in: true, tenant: tenant.id, email: user.email, name: user.name, org: user.org || '',
      role: membership.role || 'member', member_since: membership.joined_at,
    }), {
      status: 200,
      headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'set-cookie': await issueSession(env, user, tenant.id) },
    });
  } catch (error) {
    return guard(error);
  }
}
