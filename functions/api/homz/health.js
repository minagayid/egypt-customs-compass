import { json, getKV, isDemo } from './_lib.mjs';

export async function onRequestGet({ env }) {
  let storage = false;
  try {
    // A capability check does not consume the write quota or create a record.
    getKV(env);
    storage = true;
  } catch {}
  return json({
    service: 'homzdoctor',
    mode: isDemo(env) ? 'demo' : 'fixture-pilot',
    keeps_cases: false,
    kv_bound: storage,
    detail: storage ? 'binding present; write access not tested' : 'storage binding unavailable',
    at: new Date().toISOString(),
  });
}
