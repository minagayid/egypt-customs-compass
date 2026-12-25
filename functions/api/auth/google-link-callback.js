// The connect step, finished by a redirect instead of a popup.
//
// Google posts the credential here. The ticket says which signed-in account the page was
// connecting for; without one this route does nothing, because a credential on its own opens
// nothing. What it writes is a pending connect, not the connect itself: the person is sent back
// to their account page to see the Google address and the account it will join, and to press the
// button. That is rule 2 of the connect route, kept on the redirect path as well - a redirect
// that linked silently would be a link nobody agreed to.
import { fail, getKV, guard, randomId, tenantOf } from './_lib.mjs';
import { verifiedGoogleIdentity } from './_google-link.mjs';
import { dropTicket, readTicket } from './_link-ticket.mjs';

const PENDING_SECONDS = 600;

function back(request, tenantId, outcome) {
  const origin = new URL(request.url).origin;
  return new Response(null, {
    status: 303,
    headers: { location: origin + '/' + tenantId + '/account/?' + outcome, 'cache-control': 'no-store' },
  });
}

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
    const kv = getKV(env);
    const form = await request.formData();
    if (!doubleSubmitHolds(request, form)) return back(request, tenant.id, 'google_link=rejected');

    const ticket = url.searchParams.get('ticket');
    const held = await readTicket(env, tenant.id, ticket);
    if (!held) return back(request, tenant.id, 'google_link=expired');

    const identity = await verifiedGoogleIdentity({
      env, tenant, credential: form.get('credential'), requestUri: url.origin + '/',
    });
    if (!identity.ok) return back(request, tenant.id, 'google_link=' + encodeURIComponent(identity.code));

    const pending = randomId();
    await kv.put('linkpending:' + tenant.id + ':' + pending, JSON.stringify({
      user_id: held.user_id, project_id: identity.projectId,
      subject: identity.subject, google_email: identity.googleEmail,
      created_at: new Date().toISOString(),
    }), { expirationTtl: PENDING_SECONDS });
    await dropTicket(env, tenant.id, ticket);
    return back(request, tenant.id, 'google_link=' + encodeURIComponent(pending));
  } catch (error) {
    return guard(error);
  }
}
