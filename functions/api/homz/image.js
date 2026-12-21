import { isDemo, demoRefusal, getImage, getKV, guard, fail, sha256Hex, getCase } from './_lib.mjs';

export async function onRequestGet({ request, env }) {
  if (isDemo(env)) return demoRefusal();
  try {
    getKV(env);
    const url = new URL(request.url);
    const id = url.searchParams.get('id');
    const token = url.searchParams.get('token');
    const index = Number(url.searchParams.get('n') || 0);
    if (!id || !token) return fail(400, 'missing', 'A case id and token are required.');
    const record = await getCase(env, id);
    if (!record || (await sha256Hex(String(token))) !== record.token_hash) return fail(404, 'not_found', 'No photograph matches that link.');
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
