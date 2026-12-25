import { isDemo, demoRefusal, getImage, getKV, guard, fail } from './_lib.mjs';
import { readableCase } from './case-access.mjs';

export async function onRequestGet({ request, env }) {
  if (isDemo(env)) return demoRefusal();
  try {
    getKV(env);
    const url = new URL(request.url);
    const id = url.searchParams.get('id');
    const token = url.searchParams.get('token');
    const index = Number(url.searchParams.get('n') || 0);
    if (!id) return fail(400, 'missing', 'A case id is required.');
    /* One answer for every request that may not see this photograph: somebody else's case, a case
       that does not exist, and a signed-out stranger all get the same status, code and sentence. A
       different answer for the first would confirm that a case with that id exists and holds
       photographs, which is a fact about another person. The rule is not written here: this route
       asks the question the case route asks, through the same function. */
    const record = await readableCase(env, request, id, token);
    if (!record) return fail(404, 'not_found', 'No photograph matches that link.');
    if (!Number.isInteger(index) || index < 0 || index > 1) return fail(400, 'bad_index', 'Unknown photograph.');
    const image = await getImage(env, id, index);
    if (!image) return fail(404, 'not_found', 'No photograph matches that link.');
    return new Response(image.bytes, {
      headers: {
        'content-type': image.mime,
        'cache-control': 'private, no-store',
        'content-disposition': 'inline',
        'x-content-type-options': 'nosniff',
      },
    });
  } catch (error) {
    return guard(error);
  }
}
