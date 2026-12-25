// The one thing a redirect needs to remember between leaving this site and coming back to it.
//
// Google posts the credential back from its own origin, and it matches the redirect URI as a
// whole string: anything variable in the address - a site, a role, a ticket - can never be
// registered, so a mismatch is guaranteed. So the address is fixed and registered, and what
// varies travels in a short-lived cookie instead: which site, which kind of account, and, for a
// connect, whose account the page was connecting for.
//
// The record behind the cookie is one use and ten minutes old at most. The callbacks refuse a
// post whose intent is missing rather than falling back to anything weaker: no intent, no
// sign-in, no link, nothing written.
import { getKV, randomId, rememberKey } from './_lib.mjs';

export const INTENT_SECONDS = 600;
export const INTENT_COOKIE = 'atlas_gi';

export async function createIntent(env, { tenantId, role, userId }) {
  const id = randomId();
  const key = 'gintent:' + tenantId + ':' + id;
  await getKV(env).put(key, JSON.stringify({
    tenant: tenantId, role: role || null, user_id: userId || null, created_at: new Date().toISOString(),
  }), { expirationTtl: INTENT_SECONDS });
  /* An intent made by a signed-in account is indexed like its other keys, so deleting that account
   * removes its own intents and nobody else's. A signed-out attempt has no account to index. */
  if (userId) await rememberKey(env, userId, key, 'gintent');
  return id;
}

export async function readIntent(env, tenantId, id) {
  if (!id) return null;
  const raw = await getKV(env).get('gintent:' + tenantId + ':' + String(id));
  if (!raw) return null;
  try { return JSON.parse(raw); } catch { return null; }
}

export async function dropIntent(env, tenantId, id) {
  if (!id) return;
  await getKV(env).delete('gintent:' + tenantId + ':' + String(id));
}

/* The cookie that carries the intent id. SameSite=None because the post that carries it back
 * comes from Google's origin; Secure because a SameSite=None cookie must be; HttpOnly because
 * no script needs to read it; and scoped to the two callback paths so it is not sent anywhere
 * else on the site. */
export function intentCookie(id) {
  return INTENT_COOKIE + '=' + encodeURIComponent(id)
    + '; Path=/api/auth; Max-Age=' + INTENT_SECONDS + '; HttpOnly; Secure; SameSite=None';
}

export function intentCookieValue(request) {
  const cookie = String(request.headers.get('cookie') || '');
  const match = cookie.match(new RegExp('(?:^|;\\s*)' + INTENT_COOKIE + '=([^;]+)'));
  return match ? decodeURIComponent(match[1]) : '';
}

/* A spent or missing intent leaves the cookie behind in the browser. Clearing it here means the
 * next attempt starts clean rather than presenting an id that is already dead. */
export function clearIntentCookie() {
  return INTENT_COOKIE + '=; Path=/api/auth; Max-Age=0; HttpOnly; Secure; SameSite=None';
}
