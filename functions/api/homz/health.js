import { json, getKV } from './_lib.mjs';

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
  return json({ service: 'homzdoctor', storage, detail, at: new Date().toISOString() });
}
