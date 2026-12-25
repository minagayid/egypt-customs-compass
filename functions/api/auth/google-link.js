// Connect a Google account to the account you are already signed in to.
//
// This is the only way a Google identity joins an account that already exists. It exists
// because the sign-in route refuses to merge on an address: an address is not proof of
// owning the account that carries it, so joining the two is something the person does while
// signed in, knowingly, for the account they are looking at.
//
// Three rules, in this order:
// 1. a signed-in session for this site is required; a credential alone opens nothing;
// 2. the person is shown the Google address and the account it will join before it happens;
// 3. an identity already linked elsewhere, an account already linked elsewhere, and an
//    unverified Google address are all refused, in the same place the sign-in route refuses.
import {
  currentUser, fail, findUserByEmail, findUserByProvider, getKV, googleConfig, guard, json, linkProvider,
  putUser, readJson, sameOrigin, tenantOf,
} from './_lib.mjs';
import { firebaseSignInWithGoogle } from '../../../lib/atlas-production/firebase-provider.mjs';
import { lookupVerifiedIdentity } from '../../../lib/atlas-production/firebase-verified-identity.mjs';

const PROJECT = /^[a-z][a-z0-9-]{4,28}[a-z0-9]$/;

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

    const { clientId, projectId, webApiKey } = googleConfig(env, tenant.id);
    if (!clientId || !PROJECT.test(projectId) || !webApiKey) {
      return fail(503, 'google_not_configured', 'Google sign-in is not set up on this site.');
    }
    const credential = String(body?.credential || '');
    if (credential.length < 100) return fail(400, 'google_token_missing', 'That Google sign-in did not arrive in full. Try again.');

    const exchanged = await firebaseSignInWithGoogle({ googleIdToken: credential, requestUri: requestUriOf(request), webApiKey });
    if (exchanged.status === 'rate_limited') return fail(429, 'too_many_attempts', 'Too many attempts just now. Wait a minute and try again.');
    if (exchanged.status === 'denied') return fail(401, 'google_token_rejected', 'Google did not accept that sign-in. Try again.');
    if (exchanged.status !== 'ok') return fail(503, 'google_unavailable', 'The service is not available right now, and nothing you typed was lost.');

    const verified = await lookupVerifiedIdentity({ projectId, webApiKey, idToken: exchanged.idToken, allowProviders: ['google.com'] });
    if (verified.status === 'unavailable') return fail(503, 'google_unavailable', 'The service is not available right now, and nothing you typed was lost.');
    if (verified.status === 'unverified') return fail(403, 'google_email_unverified', 'That Google account has no confirmed address, so it cannot be connected here.');
    if (verified.status !== 'verified') return fail(401, 'google_token_rejected', 'Google did not accept that sign-in. Try again.');

    const { subject, email: googleEmail } = verified.identity;
    const user = who.user;

    // Rule 3, first: the identity must not already belong to someone else.
    const linked = await findUserByProvider(env, 'firebase', projectId, subject);
    if (linked && linked.id !== user.id) {
      return fail(409, 'google_linked_elsewhere', 'That Google account is already connected to a different account here. Sign in with it instead.');
    }
    if (linked && linked.id === user.id) {
      return json({ linked: true, already: true, google_email: googleEmail, account_email: user.email });
    }
    // Rule 3, second: this account must not already carry a different Google identity.
    if (user.google_sub && String(user.google_sub) !== subject) {
      return fail(409, 'account_linked_elsewhere', 'This account is already connected to a different Google account.');
    }
    // An address that belongs to another account here stays that account's: connecting would
    // make two accounts answer to one address, which is how one person ends up in the other's.
    const byEmail = await findUserByEmail(env, googleEmail);
    if (byEmail && byEmail.id !== user.id) {
      return fail(409, 'google_address_in_use', 'That Google address already belongs to a different account here.');
    }

    await linkProvider(env, 'firebase', projectId, subject, user.id);
    // The reverse of the link, on the account, so the next attempt can tell "already connected
    // to this one" from "connected to someone else" without listing the store.
    await putUser(env, { ...user, google_sub: subject, google_email: googleEmail, google_linked_at: new Date().toISOString() });
    return json({ linked: true, google_email: googleEmail, account_email: user.email });
  } catch (error) {
    return guard(error);
  }
}
