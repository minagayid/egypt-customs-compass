// Create an account for one site. One account, and a membership in this site only.
import {
  ITERATIONS, MIN_PASSWORD, addMembership, currentUser, fail, findUserByEmail, getKV, guard, hashPassword,
  issueSession, json, newSalt, normaliseEmail, putUser, randomId, readJson, roleFor, sameOrigin, signupOpen, tenantOf,
  validEmail,
} from './_lib.mjs';

export async function onRequestPost({ request, env }) {
  if (!sameOrigin(request)) return fail(403, 'bad_origin', 'Cross-origin sign-ups are not accepted.');
  try {
    const body = await readJson(request, 20000);
    const tenant = tenantOf(body?.tenant);
    if (!signupOpen(env, tenant?.id)) return fail(403, 'signup_closed', 'Accounts are opened by the site owner. Ask for one.');
    // On a site with two sides, which side is part of the account and not a setting.
    const role = roleFor(tenant.id, body?.role);
    if (!role) return fail(400, 'role_required', 'Say whether this account is for a clinic or for a lab.');
    getKV(env);
    const email = normaliseEmail(body.email);
    const name = String(body.name || '').trim().slice(0, 80);
    const org = String(body.org || '').trim().slice(0, 120);
    const password = String(body.password || '');
    if (!validEmail(email)) return fail(400, 'bad_email', 'Enter an email address.');
    if (name.length < 2) return fail(400, 'bad_name', 'Enter the name to show on your account.');
    if (password.length < MIN_PASSWORD) return fail(400, 'weak_password', `Use at least ${MIN_PASSWORD} characters for the password.`);

    const existing = await findUserByEmail(env, email);
    if (existing) {
      // One answer for "this address already has an account", with the way forward in it.
      // Membership in another site is not created by sign-in.
      return fail(409, 'account_exists',
        'If you already have access to this site, sign in. Otherwise, ask the site owner for access.');
    }

    const salt = newSalt();
    const user = await putUser(env, {
      id: randomId(), email, name, org,
      salt, iterations: ITERATIONS, hash: await hashPassword(password, salt),
      epoch: 0, created_at: new Date().toISOString(), verified_at: null,
    });
    await addMembership(env, tenant.id, user.id, role);
    return new Response(JSON.stringify({ signed_in: true, tenant: tenant.id, email, name, org, role }), {
      status: 201,
      headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'set-cookie': await issueSession(env, user, tenant.id) },
    });
  } catch (error) {
    return guard(error);
  }
}

export async function onRequestGet({ request, env }) {
  try {
    const tenant = tenantOf(new URL(request.url).searchParams.get('tenant'));
    if (!tenant) return fail(404, 'not_found', 'No such site.');
    const who = await currentUser(env, request, tenant.id);
    return json({ tenant: tenant.id, signed_in: Boolean(who), email: who ? who.user.email : null });
  } catch (error) {
    return guard(error);
  }
}
