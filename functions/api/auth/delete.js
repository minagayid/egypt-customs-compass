// Delete this account, from the account page, by the person who owns it.
//
// There is no owner in this path and no email: the person is signed in, they type the word and
// their password, and the account goes. The route says what it removed with counts, because
// "deleted" that leaves the sessions or the usage records behind is the kind of sentence this
// codebase spent the night removing.
import {
  MIN_PASSWORD, currentSession, deleteAccount, fail, findUserById, guard, hasPassword, hashPassword,
  readJson, sameOrigin, tenantOf, timingSafeEqualHex,
} from './_lib.mjs';

export const CONFIRM_WORD = 'delete';

export async function onRequestPost({ request, env }) {
  if (!sameOrigin(request)) return fail(403, 'bad_origin', 'Cross-origin deletions are not accepted.');
  try {
    const body = await readJson(request, 4000);
    const tenant = tenantOf(body?.tenant);
    if (!tenant) return fail(404, 'not_found', 'No such site.');
    const who = await currentSession(env, request, tenant.id);
    if (!who) return fail(401, 'not_signed_in', 'Sign in to the account you want to delete.');

    /* The word is what makes this impossible to click through by accident; the password is what
     * proves the person at the keyboard is the account's. An account that only ever signed in with
     * Google has no password to give, so it proves itself with its own address instead. */
    if (String(body?.confirm || '').trim().toLowerCase() !== CONFIRM_WORD) {
      return fail(400, 'confirm_required', `Type ${CONFIRM_WORD} to confirm. Nothing has been removed.`);
    }
    const user = await findUserById(env, who.user.id);
    if (!user) return fail(404, 'not_found', 'That account no longer exists.');
    if (hasPassword(user)) {
      const password = String(body?.password || '');
      if (password.length < MIN_PASSWORD) {
        return fail(400, 'password_required', 'Enter the account password. Nothing has been removed.');
      }
      const hash = await hashPassword(password, user.salt, user.iterations);
      if (!timingSafeEqualHex(hash, user.hash)) {
        return fail(403, 'bad_password', 'That password does not match this account. Nothing has been removed.');
      }
    } else if (String(body?.email || '').trim().toLowerCase() !== String(user.email || '').trim().toLowerCase()) {
      return fail(400, 'email_required', 'Type the account address to confirm. Nothing has been removed.');
    }

    const removed = await deleteAccount(env, user.id, tenant.id);
    return new Response(JSON.stringify({
      deleted: true,
      account: user.email,
      removed,
      /* Named on the page as well: what was kept is the site itself and the counts that no longer
         include this account. */
      survives: 'The sites and their content stay. The counts of people who used each site drop by one.',
    }), {
      status: 200,
      headers: clearHeaders(),
    });
  } catch (error) {
    return guard(error);
  }
}

/* One Set-Cookie header per site. A single header with commas in it is a header the browser reads
 * as one cookie with a strange name, so the sessions would stay on the other five sites. */
function clearHeaders() {
  const headers = new Headers({ 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
  for (const site of ['innovator', 'genopedia', 'customs', 'procad', 'homzdoctor', 'dentaloop']) {
    headers.append('set-cookie', `atlas_${site}=; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=0`);
  }
  return headers;
}
