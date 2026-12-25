// The second half of a connect finished by redirect: the person has seen the Google address and
// pressed the button, and this writes it.
//
// The session decides whose account it is, here as everywhere else, and the pending record must
// name the same account: a link prepared in one browser cannot be confirmed from another.
import { currentUser, fail, getKV, guard, json, sameOrigin, tenantOf } from './_lib.mjs';
import { applyGoogleLink } from './_google-link.mjs';

export async function onRequestPost({ request, env }) {
  if (!sameOrigin(request)) return fail(403, 'bad_origin', 'Cross-origin requests are not accepted.');
  try {
    const kv = getKV(env);
    const body = await request.json().catch(() => ({}));
    const tenant = tenantOf(body?.tenant);
    if (!tenant) return fail(404, 'not_found', 'No such site.');
    const who = await currentUser(env, request, tenant.id);
    if (!who) return fail(401, 'signed_out', 'Sign in to this site first, then connect a Google account.');

    const id = String(body?.pending || '');
    if (!id) return fail(400, 'no_pending_link', 'That connect did not arrive in full. Try again.');
    const raw = await kv.get('linkpending:' + tenant.id + ':' + id);
    if (!raw) return fail(410, 'pending_expired', 'That connect expired. Press the button again.');
    const held = JSON.parse(raw);
    if (String(held.user_id) !== String(who.user.id)) {
      // A pending connect made for another account is not this account's to confirm.
      return fail(409, 'pending_other_account', 'That connect was made for a different account.');
    }

    const joined = await applyGoogleLink({
      env, tenant, user: who.user, projectId: held.project_id,
      subject: held.subject, googleEmail: held.google_email,
    });
    if (!joined.ok) {
      await kv.delete('linkpending:' + tenant.id + ':' + id);
      return fail(joined.status, joined.code, joined.message);
    }
    await kv.delete('linkpending:' + tenant.id + ':' + id);
    return json({ linked: true, ...(joined.already ? { already: true } : {}), google_email: joined.googleEmail, account_email: joined.accountEmail });
  } catch (error) {
    return guard(error);
  }
}
