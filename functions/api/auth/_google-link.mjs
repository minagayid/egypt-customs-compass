// Connecting a Google account to the account you are already signed in to, decided in one place.
//
// The connect step has two ways in, for the same reason the sign-in does: a popup that never
// comes back leaves a person on a page that looks as if the press did nothing. Both ways must
// decide the same four things - the session says whose account it is, the identity must not
// already belong to someone else, the account must not already carry a different identity, and
// the address must not belong to another account here. A second copy of that rule is how one
// door ends up merging what the other refuses.
import {
  findUserByEmail, findUserByProvider, googleConfig, linkProvider, normaliseEmail, putUser,
} from './_lib.mjs';
import { firebaseSignInWithGoogle } from '../../../lib/atlas-production/firebase-provider.mjs';
import { lookupVerifiedIdentity } from '../../../lib/atlas-production/firebase-verified-identity.mjs';

const PROJECT = /^[a-z][a-z0-9-]{4,28}[a-z0-9]$/;

const refusal = (status, code, message) => ({ ok: false, status, code, message });

/* The credential Google handed over, checked as far as "this is a real Google identity for this
 * project". Nothing is written here: what the identity may join is a separate decision. */
export async function verifiedGoogleIdentity({ env, tenant, credential, requestUri }) {
  const { clientId, projectId, webApiKey } = googleConfig(env, tenant.id);
  if (!clientId || !PROJECT.test(projectId) || !webApiKey) {
    return refusal(503, 'google_not_configured', 'Google sign-in is not set up on this site.');
  }
  const token = String(credential || '');
  if (token.length < 100) return refusal(400, 'google_token_missing', 'That Google sign-in did not arrive in full. Try again.');

  const exchanged = await firebaseSignInWithGoogle({ googleIdToken: token, requestUri, webApiKey });
  if (exchanged.status === 'rate_limited') return refusal(429, 'too_many_attempts', 'Too many attempts just now. Wait a minute and try again.');
  if (exchanged.status === 'denied') return refusal(401, 'google_token_rejected', 'Google did not accept that sign-in. Try again.');
  if (exchanged.status !== 'ok') return refusal(503, 'google_unavailable', 'The service is not available right now, and nothing you typed was lost.');

  const verified = await lookupVerifiedIdentity({ projectId, webApiKey, idToken: exchanged.idToken, allowProviders: ['google.com'] });
  if (verified.status === 'unavailable') return refusal(503, 'google_unavailable', 'The service is not available right now, and nothing you typed was lost.');
  if (verified.status === 'unverified') return refusal(403, 'google_email_unverified', 'That Google account has no confirmed address, so it cannot be connected here.');
  if (verified.status !== 'verified') return refusal(401, 'google_token_rejected', 'Google did not accept that sign-in. Try again.');

  return { ok: true, projectId, subject: verified.identity.subject, googleEmail: verified.identity.email };
}

/* Whether this identity may join this account, and then joining it. `user` is the account the
 * session names - never one chosen by the request. */
export async function applyGoogleLink({ env, tenant, user, projectId, subject, googleEmail }) {
  const linked = await findUserByProvider(env, 'firebase', projectId, subject);
  if (linked && linked.id !== user.id) {
    return refusal(409, 'google_linked_elsewhere', 'That Google account is already connected to a different account here. Sign in with it instead.');
  }
  if (linked && linked.id === user.id) {
    return { ok: true, already: true, googleEmail, accountEmail: user.email };
  }
  /* "Already connected to a different Google account" is answered by the per-project provider
   * link above and by nothing else. The account used to carry a single google_sub, but a Firebase
   * subject belongs to a Firebase project: the same Google account is a different subject on every
   * site, so that field refused a person their own identity the moment they tried a second site.
   * The field is gone; the per-project link is the one record of which identity answers for which
   * account on which site. */
  if (user.google_email && normaliseEmail(user.google_email) && normaliseEmail(user.google_email) !== normaliseEmail(googleEmail)) {
    return refusal(409, 'account_linked_elsewhere', 'This account is already connected to a different Google account.');
  }
  // An address that belongs to another account here stays that account's: connecting would make
  // two accounts answer to one address, which is how one person ends up in the other's.
  const byEmail = await findUserByEmail(env, googleEmail);
  if (byEmail && byEmail.id !== user.id) {
    return refusal(409, 'google_address_in_use', 'That Google address already belongs to a different account here.');
  }

  await linkProvider(env, 'firebase', projectId, subject, user.id);
  // The reverse of the link, on the account, so the next attempt can tell "already connected to
  // this one" from "connected to someone else" without listing the store.
  /* The address is recorded on the account for display and for the check above. The subject is
   * not: it lives in the per-project link, which is the only place that can hold it correctly. */
  const next = { ...user, google_email: normaliseEmail(googleEmail), google_linked_at: new Date().toISOString() };
  delete next.google_sub;
  await putUser(env, next);
  return { ok: true, googleEmail, accountEmail: user.email };
}
