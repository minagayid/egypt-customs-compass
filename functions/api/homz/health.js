import { json, getKV, isDemo } from './_lib.mjs';
import { budgetReport } from './ladder.mjs';

export async function onRequestGet({ env }) {
  let storage = false;
  try {
    // A capability check does not consume the write quota or create a record.
    getKV(env);
    storage = true;
  } catch {}
  let budget = [];
  try { budget = await budgetReport(env, getKV(env)); } catch {}
  return json({
    service: 'homzdoctor',
    model_ladder: budget,
    mode: isDemo(env) ? 'demo' : 'fixture-pilot',
    keeps_cases: false,
    kv_bound: storage,
    detail: storage ? 'binding present; write access not tested' : 'storage binding unavailable',
    at: new Date().toISOString(),
  });
}
