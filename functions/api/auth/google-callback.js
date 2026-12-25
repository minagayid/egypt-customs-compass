// The same Google sign-in, finished by a redirect instead of a popup.
//
// Google's popup closes itself and hands the credential to the page that opened it. On a phone,
// and in any browser that blocks popups, that hand-back does not happen: the window closes and
// the person is left on a page that looks like it did nothing. This route is the way in for that
// case. Google posts the credential here, the decision is made by the same function the popup
// route uses, and the person lands on their account page already signed in - or on it with a
// plain answer about why not.
//
// The address is fixed and registered with Google, because Google matches a redirect URI as a
// whole string. Which site this is comes from the intent cookie the page set before it sent the
// person here. No intent, no sign-in: there is no weaker path to fall back to.
import { fail, getKV, guard, issueSession, TENANTS, tenantOf } from './_lib.mjs';
import { signInWithGoogleCredential } from './_google-signin.mjs';
import { clearIntentCookie, dropIntent, intentCookieValue, readIntent } from './_google-intent.mjs';

/* Where a finished redirect lands. Every outcome is a redirect, never a blank page: the person
 * is on their way back from Google and deserves to arrive somewhere that says what happened. */
function back(request, tenantId, outcome, cookie) {
  const origin = new URL(request.url).origin;
  const headers = { location: origin + '/' + tenantId + '/account/?' + outcome, 'cache-control': 'no-store' };
  if (cookie) headers['set-cookie'] = cookie;
  return new Response(null, { status: 303, headers });
}

/* Google's double-submit token: it sets a cookie and posts the same value in the form. A post
 * that arrives without the pair did not come from a page Google just served. */
function doubleSubmitHolds(request, form) {
  const cookie = String(request.headers.get('cookie') || '');
  const match = cookie.match(/(?:^|;\s*)g_csrf_token=([^;]+)/);
  const posted = String(form.get('g_csrf_token') || '');
  if (!match || !posted) return false;
  return match[1] === posted;
}

export async function onRequestPost({ request, env }) {
  const url = new URL(request.url);
  // The query only says where to send the person if something goes wrong. It never decides
  // whose account this is: that is the intent, and the intent alone.
  const hinted = tenantOf(url.searchParams.get('tenant'));
  try {
    getKV(env);
    const form = await request.formData();
    const intentId = intentCookieValue(request);

    if (!intentId) {
      return hinted
        ? back(request, hinted.id, 'google=expired', clearIntentCookie())
        : fail(400, 'google_intent_missing', 'That sign-in expired. Open the account page and press the button again.');
    }
    // The intent names the site, so the site is read from it rather than from the address.
    const resolved = await resolveIntentTenant(env, intentId, hinted);
    if (!resolved) {
      return hinted
        ? back(request, hinted.id, 'google=expired', clearIntentCookie())
        : fail(400, 'google_intent_missing', 'That sign-in expired. Open the account page and press the button again.');
    }
    const { tenantId, intent } = resolved;

    if (!doubleSubmitHolds(request, form)) {
      await dropIntent(env, tenantId, intentId);
      return back(request, tenantId, 'google=rejected', clearIntentCookie());
    }

    const outcome = await signInWithGoogleCredential({
      env, tenant: { id: tenantId }, credential: form.get('credential'), requestUri: url.origin + '/',
      askedRole: intent.role,
    });
    // One use: the intent is spent whatever the answer was, so a replayed post has nothing to
    // stand on.
    await dropIntent(env, tenantId, intentId);
    if (!outcome.ok) {
      /* The reason travels in the URL as a short word rather than a sentence: the page owns the
       * words, in the reader's language, and a message in the address bar is a message in
       * whichever language this file was written in. */
      return back(request, tenantId, 'google=' + encodeURIComponent(outcome.code), clearIntentCookie());
    }
    /* Two cookies on one response, appended as two headers rather than handed over as an array.
     * An array in a plain headers object can be joined into one Set-Cookie value with a comma
     * inside it, and a browser drops a cookie it cannot parse - which looks exactly like a
     * session that was never issued: the person lands on ?google=signedin, signed out. The
     * connect callback sets one cookie and worked; this one set two and did not. */
    const headers = new Headers({
      location: url.origin + '/' + tenantId + '/account/?google=signedin',
      'cache-control': 'no-store',
    });
    headers.append('set-cookie', await issueSession(env, outcome.user, tenantId));
    headers.append('set-cookie', clearIntentCookie());
    return new Response(null, { status: 303, headers });
  } catch (error) {
    return guard(error);
  }
}

/* The intent record is keyed by site, and the site is in the record. The cookie carries only the
 * id, so the store is searched for the one record that answers to it. */
async function resolveIntentTenant(env, intentId, hinted) {
  const candidates = hinted ? [hinted.id] : [];
  for (const id of Object.keys(TENANTS)) if (!candidates.includes(id)) candidates.push(id);
  for (const id of candidates) {
    const intent = await readIntent(env, id, intentId);
    if (intent) return { tenantId: id, intent };
  }
  return null;
}
