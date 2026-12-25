// One Google sign-in, decided in one place.
//
// Two routes finish a Google sign-in: the JSON route the page posts a credential to, and the
// redirect route Google posts the credential to when there is no popup to come back to. The
// decision - whose account this is, whether an existing account may be claimed, what role a new
// one gets - is the same question in both, so it is answered here once. A second copy of this
// rule is how one of the two doors ends up merging identities the other refuses.
//
// What is never done: the token is not trusted because it arrived, the address is not used to
// match an existing account that has a password, and a Google sign-in never grants a role the
// owner appoints.
import {
  addMembership, findUserByEmail, findUserByProvider, getMembership, googleConfig, hasPassword,
  linkProvider, normaliseEmail, putUser, randomId, roleFor, SIGNUP_ROLES, signupOpen, tenantOf, validEmail,
} from './_lib.mjs';
import { firebaseSignInWithGoogle } from '../../../lib/atlas-production/firebase-provider.mjs';
import { lookupVerifiedIdentity } from '../../../lib/atlas-production/firebase-verified-identity.mjs';

const PROJECT = /^[a-z][a-z0-9-]{4,28}[a-z0-9]$/;

const refusal = (status, code, message) => ({ ok: false, status, code, message });

/* Returns either { ok: true, user, membership, created } or
 * { ok: false, status, code, message } - a refusal the caller turns into its own kind of answer,
 * a JSON error or a redirect, without deciding anything itself. */
export async function signInWithGoogleCredential({ env, tenant, credential, requestUri, askedRole }) {
  const { clientId, projectId, webApiKey } = googleConfig(env, tenant.id);
  // Not configured is said plainly: a page must never offer a door that opens onto nothing.
  if (!clientId || !PROJECT.test(projectId) || !webApiKey) {
    return refusal(503, 'google_not_configured', 'Google sign-in is not set up on this site.');
  }
  const token = String(credential || '');
  if (token.length < 100) return refusal(400, 'google_token_missing', 'That Google sign-in did not arrive in full. Try again.');

  const exchanged = await firebaseSignInWithGoogle({ googleIdToken: token, requestUri, webApiKey });
  if (exchanged.status === 'rate_limited') {
    return refusal(429, 'too_many_attempts', 'Too many attempts just now. Wait a minute and try again.');
  }
  if (exchanged.status === 'denied') return refusal(401, 'google_token_rejected', 'Google did not accept that sign-in. Try again.');
  if (exchanged.status !== 'ok') {
    return refusal(503, 'google_unavailable', 'The sign-in service is not available right now, and nothing you typed was lost.');
  }

  const verified = await lookupVerifiedIdentity({
    projectId, webApiKey, idToken: exchanged.idToken, allowProviders: ['google.com'],
  });
  if (verified.status === 'unavailable') {
    return refusal(503, 'google_unavailable', 'The sign-in service is not available right now, and nothing you typed was lost.');
  }
  if (verified.status === 'unverified') {
    return refusal(403, 'google_email_unverified', 'That Google account has no confirmed address, so it cannot sign in here.');
  }
  if (verified.status !== 'verified') return refusal(401, 'google_token_rejected', 'Google did not accept that sign-in. Try again.');

  const { subject } = verified.identity;
  const email = normaliseEmail(verified.identity.email);
  if (!validEmail(email)) return refusal(400, 'bad_email', 'Enter an email address.');

  const linked = await findUserByProvider(env, 'firebase', projectId, subject);
  if (linked) {
    const membership = await getMembership(env, tenant.id, linked.id);
    if (!membership) {
      return refusal(403, 'no_membership', 'This Google account is not a member of this site yet. Ask the site owner for access.');
    }
    return { ok: true, user: linked, membership, created: false };
  }

  /* An account with this address already exists. Three cases, three different answers.
     - It has a password: refused. The account was made by someone else, and signing a Google
       identity into it would hand that person's records to whoever controls the address.
     - It has no usable password and no Google identity: it can only have been created for this
       address, and nobody can enter it at all. The person has just proved control of the address
       at Google, so the sign-in claims it. The invite pattern.
     - It already carries a different Google identity: refused, because one account does not
       answer to two people. */
  const existing = await findUserByEmail(env, email);
  if (existing) {
    if (hasPassword(existing)) {
      return refusal(409, 'account_has_password', 'An account with this address already exists here. Sign in with its password.');
    }
    if (existing.google_sub && String(existing.google_sub) !== subject) {
      return refusal(409, 'account_linked_elsewhere', 'This account is already connected to a different Google account.');
    }
    const claimMembership = await getMembership(env, tenant.id, existing.id);
    if (!claimMembership) {
      return refusal(403, 'no_membership', 'This account is not a member of this site yet. Ask the site owner for access.');
    }
    await linkProvider(env, 'firebase', projectId, subject, existing.id);
    const claimed = { ...existing, google_sub: subject, google_email: email, google_linked_at: new Date().toISOString() };
    await putUser(env, claimed);
    return { ok: true, user: claimed, membership: claimMembership, created: false };
  }

  if (!signupOpen(env, tenant.id)) {
    return refusal(403, 'signup_closed', 'Accounts on this site are opened by its owner. Ask for one.');
  }
  /* Which kind of account this is comes from the person, not from this route. A site that offers
     two sides cannot be defaulted into one of them: a doctor signed in as a patient is a wrong
     account with a right password, and the page is the only place that knows what was chosen. */
  const role = roleFor(tenant.id, askedRole);
  if (!role) {
    const offered = SIGNUP_ROLES[tenant.id] || [];
    return refusal(400, 'role_required', offered.length > 1
      ? 'Say which kind of account this is before signing in with Google: ' + offered.join(' or ') + '.'
      : 'Choose the kind of account this site offers.');
  }

  /* No password is stored for this account: there is none to store, and a hash of nothing is the
     kind of value a later code path mistakes for a real one. */
  const user = await putUser(env, {
    id: randomId(), email, name: String(verified.identity.name || '').slice(0, 80), org: '',
    salt: null, iterations: 0, hash: null, epoch: 0,
    created_at: new Date().toISOString(),
    verified_at: new Date().toISOString(),
    signup_via: 'google',
  });
  await linkProvider(env, 'firebase', projectId, subject, user.id);
  const membership = await addMembership(env, tenant.id, user.id, role);
  return { ok: true, user, membership, created: true };
}

export { tenantOf };
