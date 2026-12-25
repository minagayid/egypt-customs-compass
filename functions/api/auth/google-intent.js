// Before the page sends anyone to Google by redirect, it asks for an intent: a one-use record
// that says which site, which kind of account, and whose account this is. The id travels in a
// cookie, because Google matches the redirect address as a whole string and nothing variable can
// live in it.
import { currentUser, fail, getKV, guard, json, sameOrigin, tenantOf } from './_lib.mjs';
import { createIntent, intentCookie } from './_google-intent.mjs';

export async function onRequestPost({ request, env }) {
  if (!sameOrigin(request)) return fail(403, 'bad_origin', 'Cross-origin requests are not accepted.');
  try {
    getKV(env);
    const body = await request.json().catch(() => ({}));
    const tenant = tenantOf(body?.tenant);
    if (!tenant) return fail(404, 'not_found', 'No such site.');
    // The session, when there is one, decides whose account a connect is for. It is read here
    // and nowhere else on this path: the callback cannot see it, because Google's post is
    // cross-site and carries no session cookie.
    const who = await currentUser(env, request, tenant.id);
    const id = await createIntent(env, {
      tenantId: tenant.id, role: body?.role || null, userId: who ? who.user.id : null,
    });
    return new Response(JSON.stringify({ ok: true }), {
      status: 200,
      headers: {
        'content-type': 'application/json; charset=utf-8',
        'cache-control': 'no-store',
        'set-cookie': intentCookie(id),
      },
    });
  } catch (error) {
    return guard(error);
  }
}
