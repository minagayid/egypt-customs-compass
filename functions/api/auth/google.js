// Sign in with a Google account, through the Google provider of this site's Firebase project.
//
// The page gets a Google ID token from Google's own library and posts it here. This route does
// three things and no more: it asks Firebase to exchange that token for a Firebase token for
// this project, it asks Firebase who the token belongs to, and then it finds or creates the
// Atlas account for that identity and issues this site's own session.
//
// What is never done: the token is not trusted because it arrived, the address is not used to
// match an existing account (a person's Google address is not proof that they own the password
// account with the same address here), and a Google sign-in never grants a role that the owner
// appoints. An account with that address already present is told to sign in with its password.
import {
  addMembership, fail, findUserByEmail, findUserByProvider, getMembership, getKV, googleConfig, guard, hasPassword,
  issueSession,
  json, linkProvider, normaliseEmail, putUser, randomId, readJson, roleFor, sameOrigin, SIGNUP_ROLES, signupOpen, tenantOf, validEmail,
} from './_lib.mjs';
import { firebaseSignInWithGoogle } from '../../../lib/atlas-production/firebase-provider.mjs';
import { lookupVerifiedIdentity } from '../../../lib/atlas-production/firebase-verified-identity.mjs';

const PROJECT = /^[a-z][a-z0-9-]{4,28}[a-z0-9]$/;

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
    const { clientId, projectId, webApiKey } = googleConfig(env, tenant.id);
    // Not configured is said plainly: a page must never offer a door that opens onto nothing.
    if (!clientId || !PROJECT.test(projectId) || !webApiKey) {
      return fail(503, 'google_not_configured', 'Google sign-in is not set up on this site.');
    }
    const credential = String(body?.credential || '');
    if (credential.length < 100) return fail(400, 'google_token_missing', 'That Google sign-in did not arrive in full. Try again.');

    const exchanged = await firebaseSignInWithGoogle({
      googleIdToken: credential, requestUri: requestUriOf(request), webApiKey,
    });
    if (exchanged.status === 'rate_limited') {
      return fail(429, 'too_many_attempts', 'Too many attempts just now. Wait a minute and try again.');
    }
    if (exchanged.status === 'denied') {
      return fail(401, 'google_token_rejected', 'Google did not accept that sign-in. Try again.');
    }
    if (exchanged.status !== 'ok') {
      return fail(503, 'google_unavailable', 'The sign-in service is not available right now, and nothing you typed was lost.');
    }

    const verified = await lookupVerifiedIdentity({
      projectId, webApiKey, idToken: exchanged.idToken, allowProviders: ['google.com'],
    });
    if (verified.status === 'unavailable') {
      return fail(503, 'google_unavailable', 'The sign-in service is not available right now, and nothing you typed was lost.');
    }
    if (verified.status === 'unverified') {
      return fail(403, 'google_email_unverified', 'That Google account has no confirmed address, so it cannot sign in here.');
    }
    if (verified.status !== 'verified') {
      return fail(401, 'google_token_rejected', 'Google did not accept that sign-in. Try again.');
    }

    const { subject, email: rawEmail } = verified.identity;
    const email = normaliseEmail(rawEmail);
    if (!validEmail(email)) return fail(400, 'bad_email', 'Enter an email address.');

    const linked = await findUserByProvider(env, 'firebase', projectId, subject);
    if (linked) {
      const membership = await getMembership(env, tenant.id, linked.id);
      if (!membership) {
        return fail(403, 'no_membership', 'This Google account is not a member of this site yet. Ask the site owner for access.');
      }
      return signedIn(env, linked, tenant.id, membership);
    }

    /* An account with this address already exists. There are three cases, and they are not
       the same question.
       - It has a password: refused. Signing the Google identity into it would hand one
         person's records to whoever controls the address, and the account was made by someone
         else. This is the refusal that stops an address taking over a real account.
       - It has no usable password and no Google identity: it can only have been created for this
         address by the owner, and nobody can enter it at all. The person has just proved
         control of that address at Google, so the sign-in claims it. The invite pattern.
       - It already carries a different Google identity: refused, because one account does not
         answer to two people. */
    const existing = await findUserByEmail(env, email);
    if (existing) {
      if (hasPassword(existing)) {
        return fail(409, 'account_has_password', 'An account with this address already exists here. Sign in with its password.');
      }
      if (existing.google_sub && String(existing.google_sub) !== subject) {
        return fail(409, 'account_linked_elsewhere', 'This account is already connected to a different Google account.');
      }
      const claimMembership = await getMembership(env, tenant.id, existing.id);
      if (!claimMembership) {
        // Claiming would attach an identity to an account that cannot use this site. Say what
        // to do instead of doing half of it.
        return fail(403, 'no_membership', 'This account is not a member of this site yet. Ask the site owner for access.');
      }
      await linkProvider(env, 'firebase', projectId, subject, existing.id);
      await putUser(env, { ...existing, google_sub: subject, google_email: email, google_linked_at: new Date().toISOString() });
      return signedIn(env, { ...existing, google_sub: subject }, tenant.id, claimMembership);
    }
    if (!signupOpen(env, tenant.id)) {
      return fail(403, 'signup_closed', 'Accounts on this site are opened by its owner. Ask for one.');
    }
    /* Which kind of account this is comes from the person, not from this route. A site that offers
       two sides cannot be defaulted into one of them: a doctor signed in as a patient is a wrong
       account with a right password, and the page is the only place that knows what was chosen. */
    const role = roleFor(tenant.id, body?.role);
    if (!role) {
      const offered = SIGNUP_ROLES[tenant.id] || [];
      return fail(400, 'role_required', offered.length > 1
        ? 'Say which kind of account this is before signing in with Google: ' + offered.join(' or ') + '.'
        : 'Choose the kind of account this site offers.');
    }

    /* No password is stored for this account: there is none to store, and a hash of nothing
       is the kind of value a later code path mistakes for a real one. Signing in with a
       password is refused for an account that has none. */
    const user = await putUser(env, {
      // The provider's display name if it has one, and nothing invented if it does not.
      id: randomId(), email, name: String(verified.identity.name || '').slice(0, 80), org: '',
      salt: null, iterations: 0, hash: null, epoch: 0,
      created_at: new Date().toISOString(),
      verified_at: new Date().toISOString(),
      signup_via: 'google',
    });
    await linkProvider(env, 'firebase', projectId, subject, user.id);
    const membership = await addMembership(env, tenant.id, user.id, role);
    return signedIn(env, user, tenant.id, membership, 201);
  } catch (error) {
    return guard(error);
  }
}

async function signedIn(env, user, tenantId, membership, status = 200) {
  return new Response(JSON.stringify({
    signed_in: true, tenant: tenantId, email: user.email, name: user.name, org: user.org || '',
    role: membership.role || 'member', member_since: membership.joined_at, via: 'google',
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
