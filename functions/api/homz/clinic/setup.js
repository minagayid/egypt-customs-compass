import { isDemo, demoRefusal,
  accountCount, getAccount, getKV, guard, hashPassword, issueSession, json, newSalt, putAccount,
  readJson, sameOrigin, fail,
} from '../_lib.mjs';

// The first clinician account is created here, once, and never again from the
// public page. After that the clinic page only signs in.
export async function onRequestGet({ env }) {
  if (isDemo(env)) return demoRefusal();
  try {
    const count = await accountCount(env);
    return json({ needs_setup: count === 0, accounts: count });
  } catch (error) {
    return guard(error);
  }
}

export async function onRequestPost({ request, env }) {
  if (isDemo(env)) return demoRefusal();
  if (!sameOrigin(request)) return fail(403, 'bad_origin', 'Cross-origin submissions are not accepted.');
  try {
    getKV(env);
    if ((await accountCount(env)) > 0) return fail(409, 'already_set_up', 'A clinician account already exists. Sign in instead.');
    const body = await readJson(request, 20000);
    const email = String(body.email || '').trim().toLowerCase();
    const name = String(body.name || '').trim().slice(0, 80);
    const password = String(body.password || '');
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return fail(400, 'bad_email', 'Enter an email address for the account.');
    if (name.length < 2) return fail(400, 'bad_name', 'Enter the name to show on reviews.');
    if (password.length < 10) return fail(400, 'weak_password', 'Use at least 10 characters for the password.');
    if (await getAccount(env, email)) return fail(409, 'exists', 'That account already exists.');
    const salt = newSalt();
    const account = {
      email, name, salt, iterations: 100000,
      hash: await hashPassword(password, salt),
      created_at: new Date().toISOString(),
    };
    await putAccount(env, account);
    return new Response(JSON.stringify({ signed_in: true, name, email }), {
      status: 201,
      headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'set-cookie': await issueSession(env, account) },
    });
  } catch (error) {
    return guard(error);
  }
}
