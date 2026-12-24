import { assignedClinician, assignedCase } from './_access.mjs';
import { isDemo, demoRefusal, getImage, getKV, guard, fail } from '../_lib.mjs';

// Photographs of a case are case data; the route answered 401 on its own session check.
const CLINICAL_RELEASE_ENABLED = false;

export async function onRequestGet({ request, env }) {
  if (isDemo(env)) return demoRefusal();
  if (!CLINICAL_RELEASE_ENABLED) return fail(403, 'clinical_release_disabled', 'Clinical case records are unavailable.');
  return readAssignedImage(env, request);
}

/** What the photograph route does once the release layer allows it. */
export async function readAssignedImage(env, request) {
  try {
    getKV(env);
    const clinician = await assignedClinician(env, request);
    if (!clinician) return fail(401, 'signed_out', 'Sign in to see photographs.');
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
