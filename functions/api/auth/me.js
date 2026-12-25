import { guard, hasPassword, json, sessionFor, tenantOf } from './_lib.mjs';

export async function onRequestGet({ request, env }) {
  try {
    const tenant = tenantOf(new URL(request.url).searchParams.get('tenant'));
    if (!tenant) return json({ signed_in: false }, 404);
    const who = await sessionFor(env, request, tenant.id);
    if (!who) return json({ signed_in: false, tenant: tenant.id }, 200);
    return json({
      signed_in: true, tenant: tenant.id,
      email: who.user.email, name: who.user.name, org: who.user.org || '',
      member: Boolean(who.membership),
      password: hasPassword(who.user),
      verified: Boolean(who.user && who.user.verified_at),
      role: who.membership ? (who.membership.role || 'member') : null,
      member_since: who.membership ? who.membership.joined_at : null, session_since: who.session.created_at,
    });
  } catch (error) {
    return guard(error);
  }
}
