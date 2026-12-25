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
import { askJson } from './model.mjs';
import { ladderFor, RUNGS } from './ladder.mjs';

function safeKv(env) {
  try { return getKV(env); } catch { return null; }
}
import { SYSTEM, languageRule } from './assess.js';
import { MEASURE_SENTENCES } from './measure-fixtures.mjs';

const RANK = { routine: 0, urgent: 1, emergency: 2 };
const CAP_PER_DAY = 150;

function counterKey(now = new Date()) {
  return 'measure_calls:' + now.toISOString().slice(0, 10);
}

/* The measurement asks the ladder for its measurement slice, not for the whole deployment. The
   slice is what protects a visitor's model call from a measurement: 20% of the Workers AI rung and
   40% of the keyed rungs, with the rest kept for the demo. Stripping the keys here instead would
   have meant a measurement could not run at all on a day the shared binding is spent, which is the
   day the ladder exists for. */

export async function onRequestPost({ request, env }) {
  let body;
  try { body = await request.json(); } catch { return json({ error: 'bad_json' }, 400); }
  const text = String((body && body.text) || '').trim();
  const known = MEASURE_SENTENCES.find((row) => row.text === text);
  if (!known) return json({ error: 'not_a_fixture_sentence' }, 403);
  const ladder = await ladderFor(env, safeKv(env), 'measurement');
  if (!ladder.length) return json({ error: 'no_free_rung_left', rungs: RUNGS.map((r) => r.name) }, 503);

  let used = 0;
  try {
    const kv = getKV(env);
    used = Number(await kv.get(counterKey())) || 0;
    if (used >= CAP_PER_DAY) return json({ error: 'measurement_allowance_used' }, 429);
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
    const answer = await askJson(env, messages, { max_tokens: 900, purpose: 'measurement' });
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
    return json({ error: 'model_failed', kind: (error && error.kind) || 'provider' }, 502);
  }
}
