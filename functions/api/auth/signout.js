import { clearSession, fail, getKV, guard, json, revokeSession, sameOrigin, tenantOf } from './_lib.mjs';

export async function onRequestPost({ request, env }) {
  if (!sameOrigin(request)) return fail(403, 'bad_origin', 'Cross-origin sign-outs are not accepted.');
  try {
    getKV(env);
    const tenant = tenantOf(new URL(request.url).searchParams.get('tenant'));
    if (!tenant) return fail(404, 'not_found', 'No such site.');
    const revoked = await revokeSession(env, request, tenant.id);
    return new Response(JSON.stringify({ signed_out: true, revoked }), {
      status: 200,
      headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'set-cookie': clearSession(tenant.id) },
    });
  } catch (error) {
    return guard(error);
  }
}
