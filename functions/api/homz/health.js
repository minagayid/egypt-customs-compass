import { json, getKV, isDemo } from './_lib.mjs';

export async function onRequestGet({ env }) {
  let storage = false;
  let detail = 'HOMZ_KV is not bound';
  try {
    const kv = getKV(env);
    await kv.put('health:ping', new Date().toISOString(), { expirationTtl: 60 });
    storage = (await kv.get('health:ping')) !== null;
    detail = storage ? 'ok' : 'write did not read back';
  } catch (error) {
    detail = String(error && error.message ? error.message : error);
  }
  /* The page asks this before it says anything about what happens to a case. A
     demonstration deployment keeps nothing, and a page that promises storage it
     does not do is worse than a page that says nothing at all. */
  /* `storage` used to mean "a KV binding answered", and it read as "this deployment
     keeps cases" — the same mistake the page copy made, one layer down. The field is
     now named for the thing it tests, and keeps_cases is the question anyone reading
     this route actually has. */
  return json({
    service: 'homzdoctor',
    mode: isDemo(env) ? 'demo' : 'clinic',
    keeps_cases: !isDemo(env) && storage,
    kv_bound: storage,
    detail,
    at: new Date().toISOString(),
  });
}
