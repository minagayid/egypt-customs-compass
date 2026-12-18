// Sign in to one site. A correct password with no membership in this site joins it, because
// that is what the person is doing by signing in here.
import {
  ITERATIONS, fail, findUserByEmail, getKV, getMembership, guard, hashPassword, issueSession,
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
    const email = normaliseEmail(body.email);
    const password = String(body.password || '');
    const user = await findUserByEmail(env, email);
    const hash = await hashPassword(password, user ? user.salt : DUMMY_SALT, (user && user.iterations) || ITERATIONS);
    if (!user || !timingSafeEqualHex(hash, user.hash)) {
      return fail(401, 'bad_credentials', 'That email and password do not match an account.');
    }
    const membership = await getMembership(env, tenant.id, user.id);
    if (!membership) return fail(403, 'membership_required', 'This account is not enabled for this project. Ask the Atlas owner for access.');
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
