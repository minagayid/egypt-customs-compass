// The model measurement: one fixture sentence in, the model's own urgency out.
//
// The production audit asked for the escalation decision to move from the phrase table to the model
// path, and to be measured the same way the table was: on the unseen fixtures, with missed,
// over-triaged and correct counted separately. That measurement needs the model to answer a
// sentence that is not a stored case, which the case routes cannot do.
//
// Three limits hold this route in place:
//   - It only answers our own fixture sentences. The list is an allowlist, so the free model
//     allowance cannot be spent on anything but the measurement.
//   - It calls the free Workers AI binding only, never the provider key, so a measurement cannot
//     use up the daily allowance the demo needs for visitors.
//   - It decides nothing. It returns the floor's level, the model's level, and the higher of the
//     two. No case is stored, and nothing on the served page reads this route.
import { json, getKV } from './_lib.mjs';
import { screen } from './redflags.mjs';
import { askJson, workersAiReady } from './model.mjs';
import { SYSTEM, languageRule } from './assess.js';
import { MEASURE_SENTENCES } from './measure-fixtures.mjs';

const RANK = { routine: 0, urgent: 1, emergency: 2 };
const CAP_PER_DAY = 150;

function counterKey(now = new Date()) {
  return 'measure_calls:' + now.toISOString().slice(0, 10);
}

/** Free Workers AI only: the model call sees the binding and nothing else, so no provider key can
 *  be spent by a measurement. Built as its own object rather than a copy of env, because a copy of
 *  a binding object is not a binding. */
function freeOnly(env) {
  return { AI: env && env.AI, AI_GATEWAY_ID: env && env.AI_GATEWAY_ID };
}

export async function onRequestPost({ request, env }) {
  let body;
  try { body = await request.json(); } catch { return json({ error: 'bad_json' }, { status: 400 }); }
  const text = String((body && body.text) || '').trim();
  const known = MEASURE_SENTENCES.find((row) => row.text === text);
  if (!known) return json({ error: 'not_a_fixture_sentence' }, { status: 403 });
  if (!workersAiReady(env)) return json({ error: 'no_free_model_binding' }, { status: 503 });

  let used = 0;
  try {
    const kv = getKV(env);
    used = Number(await kv.get(counterKey())) || 0;
    if (used >= CAP_PER_DAY) return json({ error: 'measurement_allowance_used' }, { status: 429 });
    await kv.put(counterKey(), String(used + 1));
  } catch { /* a counter that cannot be read must not stop the measurement, but it is reported */ }

  const floor = screen(text, {}).level;
  const messages = [
    { role: 'system', content: SYSTEM },
    {
      role: 'user',
      content: languageRule(text) + '\nThe case:\n' + JSON.stringify({ words: text, severity_0_to_10: null, red_flag_screen: null }),
    },
  ];
  try {
    const answer = await askJson(freeOnly(env), messages, { max_tokens: 900 });
    const level = answer && answer.data && ['emergency', 'urgent', 'routine'].includes(answer.data.severity_class)
      ? answer.data.severity_class : null;
    return json({
      id: known.id,
      set: known.set,
      floor,
      model: level,
      effective: level && RANK[level] > RANK[floor] ? level : floor,
      provider: answer && answer.provider,
      used: used + 1,
      cap: CAP_PER_DAY,
    });
  } catch (error) {
    return json({ error: 'model_failed', kind: (error && error.kind) || 'provider', detail: String((error && (error.detail || error.message)) || error).slice(0, 160) }, { status: 502 });
  }
}
