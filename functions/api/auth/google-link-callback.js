// The connect step, finished by a redirect instead of a popup.
//
// Google posts the credential here. The intent cookie says which signed-in account the page was
// connecting for; without one this route does nothing, because a credential on its own opens
// nothing. What it writes is a pending connect, not the connect itself: the person is sent back
// to their account page to see the Google address and the account it will join, and to press the
// button. That is the connect rule kept on the redirect path as well - a redirect that linked
// silently would be a link nobody agreed to.
//
// The address is fixed and registered with Google, because Google matches a redirect URI as a
// whole string; everything that varies is in the cookie.
import { fail, getKV, guard, randomId, TENANTS, tenantOf } from './_lib.mjs';
import { verifiedGoogleIdentity } from './_google-link.mjs';
import { clearIntentCookie, dropIntent, intentCookieValue, readIntent } from './_google-intent.mjs';

const PENDING_SECONDS = 600;

function back(request, tenantId, outcome, cookie) {
  const origin = new URL(request.url).origin;
  const headers = { location: origin + '/' + tenantId + '/account/?' + outcome, 'cache-control': 'no-store' };
  if (cookie) headers['set-cookie'] = cookie;
  return new Response(null, { status: 303, headers });
}

function doubleSubmitHolds(request, form) {
  const cookie = String(request.headers.get('cookie') || '');
  const match = cookie.match(/(?:^|;\s*)g_csrf_token=([^;]+)/);
  const posted = String(form.get('g_csrf_token') || '');
  if (!match || !posted) return false;
  return match[1] === posted;
}

async function resolveIntent(env, intentId, hinted) {
  const candidates = hinted ? [hinted.id] : [];
  for (const id of Object.keys(TENANTS)) if (!candidates.includes(id)) candidates.push(id);
  for (const id of candidates) {
    const intent = await readIntent(env, id, intentId);
    if (intent) return { tenantId: id, intent };
  }
  return null;
}

export async function onRequestPost({ request, env }) {
  const url = new URL(request.url);
  const hinted = tenantOf(url.searchParams.get('tenant'));
  try {
    const kv = getKV(env);
    const form = await request.formData();
    const intentId = intentCookieValue(request);
    const resolved = intentId ? await resolveIntent(env, intentId, hinted) : null;
    if (!resolved || !resolved.intent.user_id) {
      // No intent, or an intent made by someone who was not signed in: there is no account this
      // connect could belong to, so nothing is written and the page says the attempt expired.
      return hinted
        ? back(request, hinted.id, 'google_link=expired', clearIntentCookie())
        : fail(400, 'google_intent_missing', 'That connect expired. Open the account page and press the button again.');
    }
    const { tenantId, intent } = resolved;

    if (!doubleSubmitHolds(request, form)) {
      await dropIntent(env, tenantId, intentId);
      return back(request, tenantId, 'google_link=rejected', clearIntentCookie());
    }

    const identity = await verifiedGoogleIdentity({
      env, tenant: { id: tenantId }, credential: form.get('credential'), requestUri: url.origin + '/',
    });
    await dropIntent(env, tenantId, intentId);
    if (!identity.ok) {
      return back(request, tenantId, 'google_link=' + encodeURIComponent(identity.code), clearIntentCookie());
    }

    const pending = randomId();
    await kv.put('linkpending:' + tenantId + ':' + pending, JSON.stringify({
      user_id: intent.user_id, project_id: identity.projectId,
      subject: identity.subject, google_email: identity.googleEmail,
      created_at: new Date().toISOString(),
    }), { expirationTtl: PENDING_SECONDS });
    return back(request, tenantId, 'google_link=' + encodeURIComponent(pending), clearIntentCookie());
  } catch (error) {
    return guard(error);
  }
}
