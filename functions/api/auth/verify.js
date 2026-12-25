// Verify a clinician's identity and licence, or a reviewer's. Owner only, and the owner is a token
// in the deployment's environment rather than an account: there is no session that can reach this
// route, so a doctor cannot verify themselves however they are signed in.
//
// The rule this exists for: a doctor who has not been checked may read and may correct, but may
// not approve, and the case gate asks the membership rather than the session.
import {
  fail, findUserByEmail, getMembership, json, normaliseEmail, readJson, sameOrigin, sha256Hex, tenantOf,
  timingSafeEqualHex, verifyMembership,
} from './_lib.mjs';

/* The owner's token, compared the way the other owner-only routes compare it. */
async function ownerOnly(env, request) {
  const configured = env && env.ATLAS_OWNER_TOKEN;
  if (!configured) return false;
  const given = request.headers.get('x-owner-token');
  if (!given) return false;
  return timingSafeEqualHex(await sha256Hex(given), await sha256Hex(configured));
}

export async function onRequestPost({ request, env }) {
  if (!sameOrigin(request)) return fail(403, 'bad_origin', 'Cross-origin requests are not accepted.');
  if (!(await ownerOnly(env, request))) {
    return fail(403, 'owner_only', 'Verifying a clinician is the owner\'s action. A clinician cannot verify an account, including their own.');
  }
  try {
    const body = await readJson(request, 4000);
    const tenant = tenantOf(body && body.tenant);
    if (!tenant) return fail(400, 'bad_tenant', 'Say which site this account belongs to.');
    const email = normaliseEmail(body && body.email);
    const user = await findUserByEmail(env, email);
    if (!user) return fail(404, 'no_account', 'No account has that address.');
    const membership = await getMembership(env, tenant.id, user.id);
    if (!membership) return fail(404, 'no_membership', 'That account is not a member of this site.');
    const verified = await verifyMembership(env, tenant.id, user.id, {
      licence_no: body && body.licence_no,
      licence_country: body && body.licence_country,
      by: 'owner',
    });
    if (!verified) return fail(400, 'not_a_clinician', 'Only a doctor or a reviewer has a licence to check.');
    return json({ ok: true, tenant: tenant.id, email, role: verified.role, status: verified.status, verified_at: verified.verified_at, licence_country: verified.licence_country });
  } catch (error) {
    return fail(400, 'bad_request', 'That request could not be read.');
  }
}
