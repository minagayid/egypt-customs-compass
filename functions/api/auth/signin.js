// Sign in to one site. A correct password with no membership in this site joins it, because
// that is what the person is doing by signing in here.
import {
  ITERATIONS, accountsExist, addMembership, fail, findUserByEmail, getKV, guard, hashPassword, issueSession, json,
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
    const hash = await hashPassword(password, user ? user.salt : DUMMY_SALT, (user && user.iterations) || ITERATIONS);
    if (!user || !timingSafeEqualHex(hash, user.hash)) {
      return fail(401, 'bad_credentials', 'That email and password do not match an account.');
    }
    const membership = await addMembership(env, tenant.id, user.id, 'member');
    return new Response(JSON.stringify({
      signed_in: true, tenant: tenant.id, email: user.email, name: user.name, org: user.org || '',
      member_since: membership.joined_at,
    }), {
      status: 200,
      headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'set-cookie': await issueSession(env, user, tenant.id) },
    });
  } catch (error) {
    return guard(error);
  }
}
