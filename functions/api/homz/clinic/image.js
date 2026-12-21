import { assignedClinician, assignedCase } from './_access.mjs';
import { isDemo, demoRefusal, getImage, getKV, guard, fail } from '../_lib.mjs';

export async function onRequestGet({ request, env }) {
  if (isDemo(env)) return demoRefusal();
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
