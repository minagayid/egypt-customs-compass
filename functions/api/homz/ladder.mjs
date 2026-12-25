// The provider ladder: which free model answers a case, in what order, and how much of it is left.
//
// The free Workers AI allowance ran out on 25 December before a measurement could make its first
// call, because that allowance belongs to the whole Cloudflare account - Innovator's image models
// and Customs vision spend it too - and nothing in this code knew that until a call came back
// refused. A page whose model path is one provider on a shared daily budget is a page that is
// offline every afternoon without saying so.
//
// So the model path is a ladder. Each rung has a free ceiling this code knows, is tried in order,
// and a rung that is spent is skipped rather than discovered. The refusal of a rung is not the
// refusal of the page: the next rung answers, and when every rung is spent the callers fall back
// to the fixed warning-pattern screen, which is what actually decides the level.
//
// Two rules hold across the rungs:
//   - Visitors first. A measurement or a model-read case may only use a slice of a rung's free
//     allowance; the rest is kept for the demo's visitors.
//   - One shape. Every rung is asked for the same JSON record and normalised by the same parser, so
//     the level a case reaches does not depend on which rung happened to answer it.

const DAY = () => new Date().toISOString().slice(0, 10);

/**
 * The rungs, cheapest first.
 *
 * workers-ai: 10,000 neurons a day for the whole account, priced at 26,668 neurons per million
 *   input tokens and 204,805 per million output tokens for llama-3.3-70b-fp8-fast. A HomzDoctor
 *   call is roughly 500 input and 800 output tokens, about 180 neurons; the figure below is the
 *   code's estimate and is corrected when a measurement reports the real number.
 * groq: 100 requests a day on the free key, no card. The demo's visitors keep most of it.
 * openrouter: the free llama-3.3-70b route, when a key is present. Rate limited per minute rather
 *   than per day, so its ceiling here is a conservative request count.
 */
export const RUNGS = Object.freeze([
  /* 40, measured, not estimated. Cloudflare's own analytics for 25 December, read from the GraphQL
     API by model:
       @cf/meta/llama-3.3-70b-instruct-fp8-fast  165 calls   2,320.63 neurons   14.06 a call
       @cf/meta/llama-3.2-11b-vision-instruct     19 calls   1,191.34 neurons   62.70 a call
       @cf/black-forest-labs/flux-1-schnell       20 calls   3,456.00 neurons  172.80 a call
     This rung is the 70b text model, so 14.06 is the average, and 40 is that with about 2.8x
     headroom for a long answer - output tokens dominate the price and an average is not a ceiling.
     The old constant was 180, which is thirteen times the real cost of this model: the counter hit
     its own ceiling after about 56 calls and the ladder declared the rung spent with roughly 70%
     of the allowance unspent, while the page told visitors in two languages that it was used up. */
  { name: 'workers-ai', envKey: 'AI', binding: true, unit: 'neurons', ceiling: 10000, perCall: 40,
    measurementShare: 0.2, caseShare: 1 },
  { name: 'groq', envKey: 'GROQ_API_KEY', unit: 'requests', ceiling: 100, perCall: 1,
    measurementShare: 0.4, caseShare: 1 },
  { name: 'openrouter', envKey: 'OPENROUTER_API_KEY', unit: 'requests', ceiling: 50, perCall: 1,
    measurementShare: 0.4, caseShare: 1 },
]);

function configured(rung, env) {
  if (rung.binding) return Boolean(env && env.AI && typeof env.AI.run === 'function');
  return Boolean(env && typeof env[rung.envKey] === 'string' && env[rung.envKey].trim().length > 10);
}

function key(rung, day) {
  return 'model_use:' + rung.name + ':' + day;
}

function refusedKey(rung, day) {
  return 'model_refused:' + rung.name + ':' + day;
}

async function readUsed(kv, rung) {
  try {
    if (!kv) return 0;
    return Number(await kv.get(key(rung, DAY()))) || 0;
  } catch { return 0; }
}

async function writeUsed(kv, rung, value) {
  try {
    if (!kv) return;
    await kv.put(key(rung, DAY()), String(Math.round(value)));
  } catch { /* tracking is best effort: a missing counter must not stop a call */ }
}

/** How much of a rung this purpose may use today. Visitors keep the rest. */
export function share(rung, purpose) {
  const fraction = purpose === 'measurement' ? rung.measurementShare : rung.caseShare;
  return rung.ceiling * (typeof fraction === 'number' ? fraction : 1);
}

/**
 * The rungs to try, in order, for this purpose. A rung that is not configured or has no share left
 * is left out rather than attempted.
 */
export async function ladderFor(env, kv, purpose = 'case') {
  const out = [];
  for (const rung of RUNGS) {
    if (!configured(rung, env)) continue;
    /* A rung is left out for two reasons only: the provider itself refused it today, or a
       measurement has used its own slice. It is never left out because our own estimate of the
       spend crossed a number: that estimate was five times the real cost on 25 December, and
       skipping on it took the model off the page with about 3,000 neurons of real allowance
       unspent. The provider's refusal is the authority; our counter is a guard. */
    if (await refusedToday(kv, rung)) continue;
    if (purpose === 'measurement') {
      const used = await readUsed(kv, rung);
      if (used + rung.perCall > share(rung, 'measurement')) continue;
    }
    out.push(rung);
  }
  return out;
}

// Only visit providers until one answers. Read and reserve against the same
// UTC day. KV has no atomic increment, so concurrent writers may still race.
export function configuredRungs(env) {
  return RUNGS.filter((rung) => configured(rung, env));
}

export async function tryReserve(kv, rung, purpose) {
  if (!kv) return true; // Preserve the existing unbound local fixture mode.
  const counter = key(rung, DAY());
  const raw = await kv.get(counter);
  const used = raw === null ? 0 : Number(raw);
  if (!Number.isSafeInteger(used) || used < 0 || (raw !== null && !String(raw).trim())) {
    throw new Error('Invalid provider counter');
  }
  const next = used + rung.perCall;
  /* The reservation caps a measurement's slice, never a visitor's case: a case that reaches this
     point is one the ladder has already decided to ask, and refusing it here would be the same
     lie in a second place. */
  if (purpose === 'measurement' && next > share(rung, 'measurement')) return false;
  await kv.put(counter, String(next));
  return true;
}

/** Record one call against a rung. */
export async function noteUse(kv, name, purpose = 'case') {
  const rung = RUNGS.find((r) => r.name === name);
  if (!rung) return;
  const used = await readUsed(kv, rung);
  await writeUsed(kv, rung, used + rung.perCall);
  void purpose;
}

/**
 * Take the call's cost out of the rung before the call is made, and give it back if the call never
 * happened.
 *
 * The first version of this checked the counter, made the call, and incremented afterwards, which
 * means two calls in flight at once could both read the same counter and both pass - a measurement
 * could starve a visitor's case by racing it rather than by taking more than its share. Reserving
 * first moves the counter before the work, so the second caller sees the first one's reservation.
 * KV has no atomic increment, so the guarantee is "to within the calls in flight at the same
 * instant", not a lock; that limit is stated in docs/homzdoctor-free-model-ceiling.md rather than
 * papered over.
 */
export async function reserve(kv, name) {
  await noteUse(kv, name, 'case');
}

/** Hand a reservation back when the call never happened. */
export async function refund(kv, name) {
  const rung = RUNGS.find((r) => r.name === name);
  if (!rung) return;
  const used = await readUsed(kv, rung);
  await writeUsed(kv, rung, Math.max(0, used - rung.perCall));
}

/** A rung that answered with its own quota error is spent for the day, whatever our counter says. */
export async function markExhausted(kv, name) {
  const rung = RUNGS.find((r) => r.name === name);
  if (!rung) return;
  /* The provider said no for today. That is recorded as what it is - a refusal - rather than by
     writing the ceiling into our own counter, which used to make an estimate look like usage and
     made the health route report a spent allowance it had never measured. */
  try {
    if (kv) await kv.put(refusedKey(rung, DAY()), '1', { expirationTtl: 90000 });
  } catch { /* a KV that cannot take the flag still lets the call through */ }
}

/** Has the provider itself refused this rung today? The only claim of "spent" this code makes. */
export async function refusedToday(kv, rung) {
  try {
    if (!kv) return false;
    /* A rung object or its name: the talk route's provider list names providers as strings, and a
       string handed to the object form silently reads model_refused:undefined:<day>, which is a
       refusal that is never found. The name is what the key is made of, so accept either. */
    const name = typeof rung === 'string' ? rung : (rung && rung.name);
    if (!name) return false;
    return (await kv.get('model_refused:' + name + ':' + DAY())) === '1';
  } catch { return false; }
}

/** What is left, per rung, for the health route and for a report. No provider text, only numbers. */
export async function budgetReport(env, kv) {
  const rows = [];
  for (const rung of RUNGS) {
    const ready = configured(rung, env);
    const used = ready ? await readUsed(kv, rung) : 0;
    const refused = ready ? await refusedToday(kv, rung) : false;
    rows.push({
      rung: rung.name,
      ready,
      /* A rung with no key is dormant, not absent: it is listed so nobody counts on it, and the
         health route says so rather than leaving a reader to assume three providers are working. */
      dormant: !ready,
      unit: rung.unit,
      ceiling: rung.ceiling,
      /* `used` is our own reservation at a per-call estimate, not the provider's meter. It is
         labelled as an estimate wherever it is published, because on 25 December this field read
         10,000 of 10,000 while the account's own analytics said 6,968.96 of 10,000. */
      used,
      used_is_estimate: true,
      estimated_remaining: Math.max(0, rung.ceiling - used),
      /* Spent means one thing: the provider refused this rung today. It is never inferred from our
         arithmetic, so no page can tell a visitor the allowance is gone on the strength of it. */
      spent: refused,
      refused_today: refused,
      measurement_share: share(rung, 'measurement'),
      case_share: share(rung, 'case'),
    });
  }
  return rows;
}
