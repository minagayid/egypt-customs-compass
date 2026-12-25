// A short-lived ticket that lets the redirect route know whose account it is finishing a connect
// for. The connect route requires a signed-in session; Google's redirect posts back from Google's
// own origin, and a cross-site POST carries no session cookie. So the page, while it still has
// the session, exchanges it here for a ticket that names the account. The ticket is not a
// credential for anything else, and it dies when it is used.
import { currentUser, fail, getKV, guard, json, sameOrigin, tenantOf } from './_lib.mjs';
import { createTicket, TICKET_SECONDS } from './_link-ticket.mjs';

export async function onRequestPost({ request, env }) {
  if (!sameOrigin(request)) return fail(403, 'bad_origin', 'Cross-origin requests are not accepted.');
  try {
    getKV(env);
    const body = await request.json().catch(() => ({}));
    const tenant = tenantOf(body?.tenant);
    if (!tenant) return fail(404, 'not_found', 'No such site.');
    const who = await currentUser(env, request, tenant.id);
    if (!who) return fail(401, 'signed_out', 'Sign in to this site first, then connect a Google account.');
    const ticket = await createTicket(env, tenant.id, who.user.id);
    return json({ ticket, expires_in: TICKET_SECONDS });
  } catch (error) {
    return guard(error);
  }
}
