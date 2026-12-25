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
  addMembership, findUserByEmail, findUserByProvider, getKV, getMembership, googleConfig, hasPassword,
  linkProvider, normaliseEmail, putUser, randomId, roleFor, SIGNUP_ROLES, signupOpen, tenantOf, validEmail,
} from './_lib.mjs';
import { firebaseSignInWithGoogle } from '../../../lib/atlas-production/firebase-provider.mjs';
import { lookupVerifiedIdentity } from '../../../lib/atlas-production/firebase-verified-identity.mjs';

const PROJECT = /^[a-z][a-z0-9-]{4,28}[a-z0-9]$/;

const refusal = (status, code, message, extra) => ({ ok: false, status, code, message, ...(extra || {}) });

/* Ten minutes, one use, and only confirmable by the account it names. The same record the redirect
 * connect writes, so there is one shape of pending link in the code rather than two. */
const LINK_OFFER_SECONDS = 600;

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

  /* Three questions, asked in the order a person experiences them: is this account a member of
   * this site, does this Google identity already answer for it, and only then which account the
   * address names. Asking about the address first is what made the page say "sign in with its
   * password" to someone whose real problem was that nobody had given them access. */
  const linked = await findUserByProvider(env, 'firebase', projectId, subject);
  const existing = await findUserByEmail(env, email);

  /* 1. Membership. Every sentence below is safe to be specific about the account, because Google
   * has just proved that this address belongs to the person asking. Nothing here is reachable by
   * typing an address into a form. */
  const candidate = linked || existing;
  if (candidate) {
    const membership = await getMembership(env, tenant.id, candidate.id);
    if (!membership) {
      return refusal(403, 'no_membership', linked
        ? 'This Google account belongs to an Atlas account that is not a member of this site yet. Ask the site owner for access.'
        : 'This address has an Atlas account, and it is not a member of this site yet. Ask the site owner for access.');
    }
    /* 2. The identity link. An identity that already answers for a member account is the whole
     * sign-in: no address matching, nothing written. */
    if (linked) return { ok: true, user: linked, membership, created: false };

    /* 3. The address. An account with a password is never taken over by a Google sign-in - but the
     * person is offered the connection in the same breath rather than sent to hunt for a password
     * they may not have: sign in with it once, and the page connects Google with the credential it
     * already holds. That is the state this account was in tonight, and it took a reset to escape. */
    if (hasPassword(existing)) {
      /* The offer is a record, not the credential. Google has just verified this identity, so the
       * server writes down which identity it was, against the account and the site, and hands the
       * page an id. Once the person has signed in with their password the SESSION authorises the
       * link and the id says which identity to join. The credential never travels twice and never
       * waits in the page. */
      const offer = randomId();
      await getKV(env).put('linkpending:' + tenant.id + ':' + offer, JSON.stringify({
        user_id: existing.id, project_id: projectId,
        subject, google_email: email, created_at: new Date().toISOString(),
      }), { expirationTtl: LINK_OFFER_SECONDS });
      return refusal(409, 'account_has_password',
        'This address already has an account here. Sign in with its password once, and this page will connect Google to it, so you can use Google from then on.',
        { can_connect: true, link_offer: offer });
    }
    /* The same narrowing as the connect route: a subject is scoped to a Firebase project, so the
     * account's single google_sub could not answer this question. The address can, and it is the
     * one thing about a Google identity that does not change with the project. */
    if (existing.google_email && normaliseEmail(existing.google_email) !== email) {
      return refusal(409, 'account_linked_elsewhere', 'This account is already connected to a different Google account.');
    }
    // No password and no identity: it can only have been created for this address, and nobody can
    // enter it at all. The person has just proved the address at Google, so the sign-in claims it.
    await linkProvider(env, 'firebase', projectId, subject, existing.id);
    const claimed = { ...existing, google_email: email, google_linked_at: new Date().toISOString() };
    delete claimed.google_sub;
    await putUser(env, claimed);
    return { ok: true, user: claimed, membership, created: false };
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
