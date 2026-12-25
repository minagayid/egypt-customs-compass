import { resolveClinician, assignedCase, mayReview } from './_access.mjs';
import { clinicalRelease, isDemo, demoRefusal, getImage, getKV, guard, fail } from '../_lib.mjs';

// Photographs of a case are case data; the route answered 401 on its own session check.

export async function onRequestGet({ request, env }) {
  if (isDemo(env)) return demoRefusal();
  if (!clinicalRelease(env).clinical) return fail(403, 'clinical_release_disabled', 'Clinical case records are unavailable.');
  return readAssignedImage(env, request);
}

/** What the photograph route does once the release layer allows it. */
export async function readAssignedImage(env, request) {
  try {
    getKV(env);
    const who = await resolveClinician(env, request);
    // One refusal for a stranger and for a signed-in account the grants do not name:
    // which of the two it is belongs to the page that can say it, and a store that
    // cannot be read is neither (it throws, and guard answers for it).
    if (!who.ok || !mayReview(who.person)) return fail(401, 'signed_out', 'Sign in to see photographs.');
    const clinician = who.person;
    const url = new URL(request.url);
    const record = await assignedCase(env, clinician, url.searchParams.get('id'));
    if (!record) return fail(404, 'not_found', 'That case is not in the clinic queue.');
    const index = Number(url.searchParams.get('n') || 0);
    if (!Number.isInteger(index) || index < 0 || index > 1) return fail(400, 'bad_index', 'Unknown photograph.');
    const image = await getImage(env, record.id, index);
    if (!image) return fail(404, 'not_found', 'No photograph stored for that case.');
    return new Response(image.bytes, {
      headers: { 'content-type': image.mime, 'cache-control': 'private, no-store', 'content-disposition': 'inline', 'x-content-type-options': 'nosniff' },
    });
  } catch (error) {
    return guard(error);
  }
}
