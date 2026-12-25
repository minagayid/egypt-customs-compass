// Sign in with a Google account, through the Google provider of this site's Firebase project.
//
// The page gets a Google ID token from Google's own library and posts it here. This route does
// two things and no more: it checks the request came from this site, and it hands the credential
// to the one function that decides whose account it is. The decision itself lives in
// _google-signin.mjs, because the redirect route finishes the same sign-in and must not grow a
// second copy of the rule.
import { fail, getKV, guard, json, issueSession, readJson, sameOrigin, tenantOf, googleConfig } from './_lib.mjs';
import { signInWithGoogleCredential } from './_google-signin.mjs';

/* The site's own origin, which Firebase checks the sign-in was made for. A request whose
 * Origin header is this site cannot claim another site's origin. */
function requestUriOf(request) {
  try { return new URL(request.url).origin + '/'; } catch { return ''; }
}

export async function onRequestPost({ request, env }) {
  if (!sameOrigin(request)) return fail(403, 'bad_origin', 'Cross-origin sign-ins are not accepted.');
  try {
    getKV(env);
    const body = await readJson(request, 24000);
    const tenant = tenantOf(body?.tenant);
    if (!tenant) return fail(404, 'not_found', 'No such site.');

    const outcome = await signInWithGoogleCredential({
      env, tenant, credential: body?.credential, requestUri: requestUriOf(request), askedRole: body?.role,
    });
    if (!outcome.ok) {
      /* can_connect travels with the refusal so the page can offer the connection in the same
       * moment, rather than sending the person away to find a password first. */
      if (outcome.can_connect) {
        return new Response(JSON.stringify({
          error: outcome.code, message: outcome.message, can_connect: true, link_offer: outcome.link_offer,
        }), {
          status: outcome.status,
          headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
        });
      }
      return fail(outcome.status, outcome.code, outcome.message);
    }
    return signedIn(env, outcome.user, tenant.id, outcome.membership, outcome.created ? 201 : 200);
  } catch (error) {
    return guard(error);
  }
}

/* The membership may be absent: on the four single-role sites there is no role row, because being
 * signed in is being in. The body says which state the account is in rather than inventing one. */
async function signedIn(env, user, tenantId, membership, status) {
  return new Response(JSON.stringify({
    signed_in: true, tenant: tenantId, email: user.email, name: user.name, org: user.org || '',
    member: Boolean(membership),
    role: membership ? (membership.role || 'member') : null,
    member_since: membership ? membership.joined_at : null, via: 'google',
  }), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      'set-cookie': await issueSession(env, user, tenantId),
    },
  });
}

export async function onRequestGet({ request, env }) {
  try {
    const tenant = tenantOf(new URL(request.url).searchParams.get('tenant'));
    if (!tenant) return fail(404, 'not_found', 'No such site.');
    return json({ tenant: tenant.id, configured: Boolean(googleConfig(env, tenant.id).clientId) });
  } catch (error) {
    return guard(error);
  }
}
