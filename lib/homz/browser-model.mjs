// A differential that runs in the page.
//
// The trained model's job here is one thing: given the evidence a person reports, rank the
// conditions with the model's own probabilities. It does not decide urgency. The rule floor in
// redflags.mjs decides that, and it can only be raised by the floor, never lowered by this file -
// a model that talks a red flag down is the failure the whole page exists to prevent.
//
// Nothing here fetches, imports or depends on anything: the artefact is plain JSON and this module
// is arithmetic over it, so it runs in a browser tab, in a Worker, or in a test with no server.

/** What the artefact must contain, and the only shape this module reads. */
export const MODEL_VERSION = 1;

function isFiniteNumber(value) {
  return typeof value === 'number' && Number.isFinite(value);
}

/**
 * Validate an artefact and return it in the form the scorer uses.
 * Throws with a sentence naming the field, because a half-read model that quietly scores zeros
 * is worse than one that refuses.
 */
export function parseModel(raw) {
  if (!raw || typeof raw !== 'object') throw new Error('the model artefact is not an object');
  if (raw.version !== MODEL_VERSION) throw new Error(`unsupported model version: ${raw.version}`);
  const diseases = Array.isArray(raw.diseases) ? raw.diseases : null;
  if (!diseases || !diseases.length) throw new Error('the artefact lists no conditions');
  const ids = new Set();
  for (const disease of diseases) {
    if (!disease || typeof disease.id !== 'string' || !disease.id) throw new Error('a condition has no id');
    if (ids.has(disease.id)) throw new Error(`condition listed twice: ${disease.id}`);
    ids.add(disease.id);
    if (!isFiniteNumber(disease.prior) || disease.prior <= 0) throw new Error(`condition ${disease.id} has no positive prior`);
  }
  const evidences = Array.isArray(raw.evidences) ? raw.evidences : [];
  const byEvidence = new Map();
  for (const evidence of evidences) {
    if (!evidence || typeof evidence.id !== 'string' || !evidence.id) throw new Error('an evidence row has no id');
    if (byEvidence.has(evidence.id)) throw new Error(`evidence listed twice: ${evidence.id}`);
    const weights = evidence.w && typeof evidence.w === 'object' ? evidence.w : {};
    const clean = new Map();
    for (const [diseaseId, value] of Object.entries(weights)) {
      if (!ids.has(diseaseId)) throw new Error(`evidence ${evidence.id} names an unknown condition: ${diseaseId}`);
      if (!isFiniteNumber(value)) throw new Error(`evidence ${evidence.id} has a non-numeric weight for ${diseaseId}`);
      /* Zero is the neutral weight and is never stored: an absent entry and a zero mean the same
         thing, and dropping the zeros is most of the artefact's size. */
      if (value !== 0) clean.set(diseaseId, value);
    }
    byEvidence.set(evidence.id, clean);
  }
  return { version: MODEL_VERSION, diseases, byEvidence, labels: raw.labels || {} };
}

/**
 * The model's ranking for a set of reported evidence.
 *
 * Naive Bayes in log space with per-evidence log-likelihood ratios: the artefact stores the ratio
 * each evidence contributes to each condition, and the posterior is the priors plus those ratios,
 * normalised. Evidence the artefact does not know is ignored rather than treated as an absence,
 * because a symptom we never modelled is not a symptom the person does not have.
 */
export function rank(model, evidenceIds, options = {}) {
  const top = Math.max(1, Math.floor(options.top || 5));
  const logPosterior = new Map();
  for (const disease of model.diseases) logPosterior.set(disease.id, Math.log(disease.prior));
  const used = [];
  const ignored = [];
  for (const id of evidenceIds || []) {
    const weights = model.byEvidence.get(id);
    if (!weights) { ignored.push(id); continue; }
    used.push(id);
    for (const [diseaseId, value] of weights) {
      logPosterior.set(diseaseId, logPosterior.get(diseaseId) + value);
    }
  }
  const values = [...logPosterior.values()];
  const max = Math.max(...values);
  let total = 0;
  const exponentiated = new Map();
  for (const [diseaseId, value] of logPosterior) {
    const e = Math.exp(value - max);
    exponentiated.set(diseaseId, e);
    total += e;
  }
  const ranked = model.diseases
    .map((disease) => ({
      id: disease.id,
      label: model.labels[disease.id] || disease.label || disease.id,
      p: exponentiated.get(disease.id) / total,
    }))
    .sort((a, b) => b.p - a.p || a.id.localeCompare(b.id))
    .slice(0, top);
  return { ranked, used, ignored };
}

const BANDS = ['routine', 'soon', 'urgent', 'emergency'];

/**
 * The page's urgency, given the model's ranking and the rule floor.
 *
 * The floor wins whenever it is louder, and the model can never lower it. This is the whole safety
 * contract between the two, in one function, so there is one place to read it.
 */
export function combineWithFloor(modelBand, floorBand) {
  const floor = BANDS.includes(floorBand) ? floorBand : 'routine';
  const band = BANDS.includes(modelBand) ? modelBand : 'routine';
  return BANDS.indexOf(band) > BANDS.indexOf(floor) ? band : floor;
}
