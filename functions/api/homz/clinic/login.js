import { clinicGrants } from './_access.mjs';
import { isDemo, demoRefusal,
  clearAttempts, clientKey, getAccount, getKV, guard, hashPassword, issueSession, json, readJson,
  sameOrigin, tooManyAttempts, fail,
} from '../_lib.mjs';

export async function onRequestPost({ request, env }) {
  if (isDemo(env)) return demoRefusal();
  if (!sameOrigin(request)) return fail(403, 'bad_origin', 'Cross-origin submissions are not accepted.');
  try {
    getKV(env);
    const key = clientKey(request);
    if (await tooManyAttempts(env, key)) return fail(429, 'too_many', 'Too many attempts from this connection. Wait ten minutes and try again.');
    const body = await readJson(request, 20000);
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');
    const eligible = clinicGrants(env.HOMZ_CLINIC_GRANTS)?.has(email);
    const account = eligible ? await getAccount(env, email) : null;
    const hash = account ? await hashPassword(password, account.salt, account.iterations || 100000) : null;
    if (!account || hash !== account.hash) return fail(401, 'bad_credentials', 'That email and password do not match an account.');
    await clearAttempts(env, key);
    return new Response(JSON.stringify({ signed_in: true, name: account.name, email: account.email }), {
      headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'set-cookie': await issueSession(env, account) },
    });
  } catch (error) {
    return guard(error);
  }
}
