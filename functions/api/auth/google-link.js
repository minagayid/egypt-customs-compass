// Connect a Google account to the account you are already signed in to.
//
// This is the only way a Google identity joins an account that already exists. It exists because
// the sign-in route refuses to merge on an address: an address is not proof of owning the account
// that carries it, so joining the two is something the person does while signed in, knowingly,
// for the account they are looking at.
//
// Three rules, in this order:
// 1. a signed-in session for this site is required; a credential alone opens nothing;
// 2. the person is shown the Google address and the account it will join before it happens;
// 3. an identity already linked elsewhere, an account already linked elsewhere, and an
//    unverified Google address are all refused, in the same place the sign-in route refuses.
// The decision itself lives in _google-link.mjs, because the redirect route finishes the same
// connect and must not grow a second copy of the rule.
import { currentUser, fail, getKV, guard, json, readJson, sameOrigin, tenantOf } from './_lib.mjs';
import { applyGoogleLink, verifiedGoogleIdentity } from './_google-link.mjs';

function requestUriOf(request) {
  try { return new URL(request.url).origin + '/'; } catch { return ''; }
}

export async function onRequestPost({ request, env }) {
  if (!sameOrigin(request)) return fail(403, 'bad_origin', 'Cross-origin requests are not accepted.');
  try {
    getKV(env);
    const body = await readJson(request, 24000);
    const tenant = tenantOf(body?.tenant);
    if (!tenant) return fail(404, 'not_found', 'No such site.');
    // Rule 1: the session decides whose account this is. Nothing in the body can name one.
    const who = await currentUser(env, request, tenant.id);
    if (!who) return fail(401, 'signed_out', 'Sign in to this site first, then connect a Google account.');

    const identity = await verifiedGoogleIdentity({
      env, tenant, credential: body?.credential, requestUri: requestUriOf(request),
    });
    if (!identity.ok) return fail(identity.status, identity.code, identity.message);

    const joined = await applyGoogleLink({
      env, tenant, user: who.user, projectId: identity.projectId,
      subject: identity.subject, googleEmail: identity.googleEmail,
    });
    if (!joined.ok) return fail(joined.status, joined.code, joined.message);
    return json({ linked: true, ...(joined.already ? { already: true } : {}), google_email: joined.googleEmail, account_email: joined.accountEmail });
  } catch (error) {
    return guard(error);
  }
}
