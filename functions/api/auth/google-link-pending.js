// What the account page needs to show before a redirected connect is written: the Google address
// and the account it will join. Read only, and only for the account the session names.
import { currentUser, fail, getKV, guard, json, tenantOf } from './_lib.mjs';

export async function onRequestGet({ request, env }) {
  try {
    const kv = getKV(env);
    const url = new URL(request.url);
    const tenant = tenantOf(url.searchParams.get('tenant'));
    if (!tenant) return fail(404, 'not_found', 'No such site.');
    const who = await currentUser(env, request, tenant.id);
    if (!who) return fail(401, 'signed_out', 'Sign in to this site first, then connect a Google account.');
    const id = String(url.searchParams.get('pending') || '');
    if (!id) return fail(400, 'no_pending_link', 'That connect did not arrive in full. Try again.');
    const raw = await kv.get('linkpending:' + tenant.id + ':' + id);
    if (!raw) return fail(410, 'pending_expired', 'That connect expired. Press the button again.');
    const held = JSON.parse(raw);
    if (String(held.user_id) !== String(who.user.id)) {
      return fail(409, 'pending_other_account', 'That connect was made for a different account.');
    }
    return json({ pending: id, google_email: held.google_email, account_email: who.user.email });
  } catch (error) {
    return guard(error);
  }
}
