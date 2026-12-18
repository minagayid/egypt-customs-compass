// One usage line. `kind` is a word from the fixed list for this tenant, never free text, so
// nothing a person typed can end up in the event store.
import { currentUser, fail, getKV, guard, json, readJson, recordEvent, sameOrigin, tenantOf } from './_lib.mjs';

export async function onRequestPost({ request, env }) {
  if (!sameOrigin(request)) return fail(403, 'bad_origin', 'Cross-origin events are not accepted.');
  try {
    getKV(env);
    const body = await readJson(request, 4000);
    const tenant = tenantOf(body.tenant);
    if (!tenant) return fail(404, 'not_found', 'No such site.');
    const who = await currentUser(env, request, tenant.id);
    if (!who) return fail(401, 'signed_out', 'Sign in first.');
    const event = await recordEvent(env, tenant.id, who.user, String(body.kind || ''));
    if (!event) return fail(400, 'bad_kind', 'Unknown action for this site.');
    return json({ recorded: true, kind: event.kind }, 201);
  } catch (error) {
    return guard(error);
  }
}
