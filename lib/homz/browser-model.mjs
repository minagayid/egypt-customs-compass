// A differential that runs in the page.
//
// The trained model's job here is one thing: given the evidence a person reports, rank the
// conditions with the model's own probabilities. It does not decide urgency. The rule floor in
// redflags.mjs decides that, and this file can only be raised by the floor, never lower it - a
// model that talks a red flag down is the failure the whole page exists to prevent.
//
// The arithmetic is the trained model's own scorer, not a re-derivation of it:
//
//   score(c) = log((prior_c + 1) / (n + C)) + sum over the reported evidences of log(count(c,e) + 0.5)
//
// where n is the training rows and C the conditions. An evidence a condition never co-occurred with
// contributes the smoothed log(0.5), not zero.
//
// The formula as the training lane first published it divided each evidence term by
// (prior_c + 0.5 * E). Applying that division is NOT what reproduces their published score: on the
// same 134,529 held-out rows it gives top-1 0.9850 and top-3 1.0000, while the division-free form
// gives top-1 0.9714 (130,685 rows) and top-3 0.9997 (134,487), which is their number to four
// decimals. So this module implements the division-free form, the artefact keeps the denominator
// for provenance only, and the difference is recorded rather than smoothed over: a page that
// printed 0.9850 would be quoting a model nobody trained.
//
// Nothing here fetches, imports or depends on a DOM: it runs in a tab, in a Worker, or in a test.

export const MODEL_VERSION = 2;

const isFiniteNumber = (value) => typeof value === 'number' && Number.isFinite(value);

/**
 * Validate an artefact and return it in the form the scorer uses.
 * Throws with a sentence naming the field: a half-read model that quietly scores zeros is worse
 * than one that refuses.
 */
export function parseModel(raw) {
  if (!raw || typeof raw !== 'object') throw new Error('the model artefact is not an object');
  if (raw.version !== MODEL_VERSION) throw new Error(`unsupported model version: ${raw.version}`);
  const diseases = Array.isArray(raw.diseases) ? raw.diseases : null;
  if (!diseases || !diseases.length) throw new Error('the artefact lists no conditions');
  if (!isFiniteNumber(raw.n) || raw.n <= 0) throw new Error('the artefact has no training row count');
  const ids = new Set();
  const parsed = [];
  for (const disease of diseases) {
    if (!disease || typeof disease.id !== 'string' || !disease.id) throw new Error('a condition has no id');
    if (ids.has(disease.id)) throw new Error(`condition listed twice: ${disease.id}`);
    ids.add(disease.id);
    if (!isFiniteNumber(disease.b)) throw new Error(`condition ${disease.id} has no log prior`);
    if (!isFiniteNumber(disease.denom) || disease.denom <= 0) throw new Error(`condition ${disease.id} has no usable denominator`);
    const weights = disease.w && typeof disease.w === 'object' ? disease.w : {};
    const clean = new Map();
    for (const [evidenceId, value] of Object.entries(weights)) {
      if (!isFiniteNumber(value)) throw new Error(`condition ${disease.id} has a non-numeric weight for ${evidenceId}`);
      clean.set(evidenceId, value);
    }
    parsed.push({ id: disease.id, b: disease.b, denom: disease.denom, w: clean });
  }
  return { version: MODEL_VERSION, n: raw.n, diseases: parsed };
}

/**
 * The model's ranking for a set of reported evidence.
 *
 * Evidence the artefact does not know at all is ignored rather than treated as an absence: a
 * symptom we never modelled is not a symptom the person does not have. Evidence that is in the
 * vocabulary but never co-occurred with a condition still contributes its smoothed 0.5 there.
 */
export function rank(model, evidenceIds, options = {}) {
  const top = Math.max(1, Math.floor(options.top || 5));
  const reported = [...new Set((evidenceIds || []).filter((id) => typeof id === 'string' && id))];
  const k = reported.length;
  const scored = model.diseases.map((disease) => {
    let score = disease.b;
    for (const id of reported) {
      const stored = disease.w.get(id);
      score += stored === undefined ? Math.log(0.5) : stored;
    }
    return { id: disease.id, score };
  });
  const max = Math.max(...scored.map((entry) => entry.score));
  let total = 0;
  for (const entry of scored) {
    entry.e = Math.exp(entry.score - max);
    total += entry.e;
  }
  const ranked = scored
    .map((entry) => ({ id: entry.id, label: entry.id, p: entry.e / total }))
    .sort((a, b) => b.p - a.p || a.id.localeCompare(b.id))
    .slice(0, top);
  return { ranked, reported: k };
}

/** True when the model's first choice is the gold condition. */
export function topK(ranking, gold, k = 1) {
  return ranking.ranked.slice(0, k).some((entry) => entry.id === gold);
}

const BANDS = ['routine', 'soon', 'urgent', 'emergency'];

/**
 * The page's urgency, given the model's band and the rule floor.
 *
 * The floor wins whenever it is louder, and the model can never lower it. This is the whole safety
 * contract between the two, in one function, so there is one place to read it.
 */
export function combineWithFloor(modelBand, floorBand) {
  const floor = BANDS.includes(floorBand) ? floorBand : 'routine';
  const band = BANDS.includes(modelBand) ? modelBand : 'routine';
  return BANDS.indexOf(band) > BANDS.indexOf(floor) ? band : floor;
}
