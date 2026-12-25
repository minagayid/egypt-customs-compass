// The same Google sign-in, finished by a redirect instead of a popup.
//
// Google's popup closes itself and hands the credential to the page that opened it. On a phone,
// and in any browser that blocks popups, that hand-back does not happen: the window closes and
// the person is left on a page that looks like it did nothing. This route is the way in for that
// case. Google posts the credential here, the decision is made by the same function the popup
// route uses, and the person lands on their account page already signed in - or on it with a
// plain answer about why not.
//
// This is the one account route that is not same-origin, and that is deliberate: the caller is
// Google. What protects it is Google's own double-submit token, checked below, and the fact that
// the credential is verified against the project before anything is written.
import { fail, getKV, guard, issueSession, tenantOf } from './_lib.mjs';
import { signInWithGoogleCredential } from './_google-signin.mjs';

/* Where a finished redirect lands. Every outcome is a redirect, never a blank page: the person
 * is on their way back from Google and deserves to arrive somewhere that says what happened. */
function back(request, tenantId, outcome) {
  const origin = new URL(request.url).origin;
  return new Response(null, {
    status: 303,
    headers: { location: origin + '/' + tenantId + '/account/?' + outcome, 'cache-control': 'no-store' },
  });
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
  const tenant = tenantOf(url.searchParams.get('tenant'));
  if (!tenant) return fail(404, 'not_found', 'No such site.');
  try {
    getKV(env);
    const form = await request.formData();
    if (!doubleSubmitHolds(request, form)) return back(request, tenant.id, 'google=rejected');

    const outcome = await signInWithGoogleCredential({
      env, tenant, credential: form.get('credential'), requestUri: url.origin + '/',
      askedRole: url.searchParams.get('role'),
    });
    if (!outcome.ok) {
      /* The reason travels in the URL as a short word rather than a sentence: the page owns the
       * words, in the reader's language, and a message in the address bar is a message in
       * whichever language this file was written in. */
      return back(request, tenant.id, 'google=' + encodeURIComponent(outcome.code));
    }
    return new Response(null, {
      status: 303,
      headers: {
        location: url.origin + '/' + tenant.id + '/account/?google=signedin',
        'cache-control': 'no-store',
        'set-cookie': await issueSession(env, outcome.user, tenant.id),
      },
    });
  } catch (error) {
    return guard(error);
  }
}
