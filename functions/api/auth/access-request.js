// Ask for access to one site, and have it recorded rather than mailed.
//
// There is no mail sender on this project, so "ask the site owner" used to end in a sentence and
// nothing else. This writes the request where the owner reads it: the site, the address that asked
// and the time it asked. Nothing else is kept - no IP, no agent string, no guess at who they are.
//
// The answer is the same for every address. That is the whole point: this route is reachable
// without a password, so it must not tell anyone whether an account exists. The record is written
// only when the address is well formed; a repeat from the same address updates nothing, so the
// owner sees one request per address rather than a queue of the same person pressing twice.
import { fail, getKV, json, normaliseEmail, readJson, sameOrigin, tenantOf, validEmail } from './_lib.mjs';

export const ANSWER = 'Your request is recorded. The site owner sees it on their account page and decides. If this address already has an account here, sign in as usual: nothing about it has changed.';

export async function onRequestPost({ request, env }) {
  if (!sameOrigin(request)) return fail(403, 'bad_origin', 'Cross-origin requests are not accepted.');
  let body;
  try {
    body = await readJson(request, 4000);
  } catch {
    return fail(400, 'bad_request', 'That request could not be read.');
  }
  const tenant = tenantOf(body?.tenant);
  if (!tenant) return fail(400, 'bad_tenant', 'Choose a site.');
  const email = normaliseEmail(body?.email);
  // A malformed address is the only refusal, and it says nothing about any account.
  if (!validEmail(email)) return fail(400, 'bad_email', 'Enter an email address.');

  const kv = getKV(env);
  const key = `access_request:${tenant.id}:${email}`;
  const seen = await kv.get(key);
  if (!seen) {
    await kv.put(key, JSON.stringify({ tenant: tenant.id, email, at: new Date().toISOString() }));
  }
  return json({ recorded: true, message: ANSWER });
}
