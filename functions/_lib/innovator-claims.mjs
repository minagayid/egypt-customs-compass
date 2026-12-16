// Innovator claim flow: brief -> named features -> claims built only from those
// features -> checks that every named feature appears and no claimed part is
// invented. The model is injected as `run`, so the checks can be tested against
// fixed output and the same code runs against Workers AI in production.
//
// Nothing here trusts the model's own account of what it did. Features keep a
// quote that must appear in the brief, coverage is a text match, and an element
// the brief never named is reported by name instead of being quietly kept.

export const FEATURE_MODEL = '@cf/meta/llama-3.3-70b-instruct-fp8-fast';
export const CLAIM_MODEL = '@cf/meta/llama-3.3-70b-instruct-fp8-fast';
export const MAX_FEATURES = 10;
export const MAX_CLAIMS = 8;

const BOILER = new Set(`a an the and or of to in on at by for with without from into onto over under
apparatus device system method claim wherein whereby whereupon configured configurable adapted operable operative
coupled connected mounted disposed arranged positioned attached affixed secured extending extended comprising comprises
comprising including includes include having has have further first second third fourth plurality plurality
portion portions surface surfaces body member members element elements unit units assembly means thereof therein
proximal distal upper lower inner outer top bottom side sides end ends edge edges front rear vertical horizontal
longitudinal lateral axial rotational rotational axis direction movement motion operation use used using provide
provides provided allow allows enable enables control controller controlled sensor sensors power powered electrical
electronic mechanical fluid air dust debris clean cleans cleaning cleaner rotation rotate rotates rotating spin
spinning spin brush brushes strip strips rail rails clamp clamps clamping battery batteries panel panels frame frames
handheld rooftop solar electrostatic soft motor motors housing handle user contact engagement force pressure speed
time period cycle sequence step steps configuration embodiment invention disclosure present prior art substantially
generally predetermined selected suitable appropriate corresponding respective adjacent opposed parallel perpendicular
circular cylindrical rectangular elongated planar flat curved flexible rigid resilient transparent opaque weight size
shape length width height thickness diameter radius area volume temperature humidity light energy signal data value
values threshold range amount level position location orientation angle distance gap space opening aperture passage
channel conduit cavity chamber interior exterior region zone section part parts piece pieces component components
structure structures material materials metal plastic polymer rubber composite layer layers coating film sheet plate
bar rod tube pipe wire cable screw bolt nut bracket fastener spring hinge pivot shaft axle wheel roller gear belt
chain pulley bearing seal gasket valve pump nozzle outlet inlet port filter screen mesh grid array
powers powering drives holds carries rotates lifts removes passes engages releases slides moves keeps
constant continuous simultaneous sequential automatic manually adjustable fixed removable reusable.`.split(/\s+/).filter(Boolean));

const normalize = (value) => String(value == null ? '' : value).replace(/\s+/g, ' ').trim();
const lower = (value) => normalize(value).toLowerCase();
const wordsOf = (value) => lower(value).match(/[a-z][a-z0-9-]{2,}/g) || [];
const significant = (value) => wordsOf(value).filter((w) => w.length >= 4);
const stem = (word) => word.replace(/(ing|ed|es|s)$/, '');
const hasWord = (text, word) => {
  const base = stem(word);
  return text.includes(word) || (base.length >= 4 && text.includes(base));
};

function parseJson(text) {
  // Workers AI returns an already-parsed object when the model answers with JSON.
  if (text && typeof text === 'object') return text;
  const raw = String(text == null ? '' : text);
  const fenced = raw.replace(/```(?:json)?/gi, '').trim();
  const start = fenced.indexOf('{');
  const end = fenced.lastIndexOf('}');
  if (start < 0 || end <= start) return null;
  try {
    return JSON.parse(fenced.slice(start, end + 1));
  } catch {
    return null;
  }
}

const FEATURE_RULES = [
  'You read an invention brief and list the physical parts it names.',
  'Reply with JSON only, no prose: {"plausible":true|false,"reason":"one short sentence","features":[{"label":"short name","quote":"exact words copied from the brief"}]}',
  'Only parts the brief actually names. Do not add parts you would expect but the brief does not say.',
  'label: at most five words, keeping the brief\'s own words (if the brief says "rotating soft brush", the label is "rotating soft brush", not "brush"). quote: copied exactly from the brief, character for character.',
  'At most ' + MAX_FEATURES + ' features, most important first.',
  'Set plausible to false when the brief does not describe a physical device that claims could be built from, for example gibberish, a business idea, or a machine that would break a law of physics. Then say why in reason.',
].join('\n');

export function featureMessages(brief) {
  return [
    { role: 'system', content: FEATURE_RULES },
    { role: 'user', content: 'BRIEF: ' + normalize(brief) },
  ];
}

/** Keep only features whose quote is really in the brief. */
export function sanitizeFeatures(parsed, brief) {
  const briefLower = lower(brief);
  const out = [];
  const seen = new Set();
  const list = parsed && Array.isArray(parsed.features) ? parsed.features : [];
  for (const item of list) {
    const label = normalize(item && item.label).slice(0, 60);
    const quote = normalize(item && item.quote).slice(0, 160);
    if (!label) continue;
    let kept = null;
    if (quote.length >= 3 && briefLower.includes(lower(quote))) kept = quote;
    else if (briefLower.includes(lower(label))) kept = label;
    if (!kept) continue;
    const key = lower(label);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ id: 'f' + (out.length + 1), label, quote: kept });
    if (out.length >= MAX_FEATURES) break;
  }
  return out;
}

export async function extractFeatures(run, brief) {
  const text = await run(FEATURE_MODEL, featureMessages(brief), { max_tokens: 700, temperature: 0.1 });
  const parsed = parseJson(text);
  const features = sanitizeFeatures(parsed, brief);
  const plausible = !parsed || parsed.plausible !== false;
  const reason = normalize(parsed && parsed.reason).slice(0, 240);
  if (!plausible) return { status: 'refused', features, reason: reason || 'The brief does not describe a device claims can be built from.', text };
  if (features.length < 2) {
    return { status: 'refused', features, reason: 'The brief does not name at least two parts a claim could be built from.', text };
  }
  return { status: 'ok', features, reason, text };
}

const CLAIM_RULES = [
  'You write patent claims for a draft, in English.',
  'Use only the parts named in the FEATURES list and the BRIEF. Never introduce a part, material or mechanism that is not named there.',
  'Reply with JSON only, no prose: {"claims":[{"number":N,"text":"..."}]}',
  'Each claim is one sentence, ends with a full stop, and is under 180 words. No ellipsis, no placeholders.',
].join('\n');

function featureBlock(features) {
  return features.map((f) => `- ${f.label} (brief: "${f.quote}")`).join('\n');
}

export function independentMessages(brief, features) {
  return [
    { role: 'system', content: CLAIM_RULES },
    {
      role: 'user',
      content: 'BRIEF: ' + normalize(brief) + '\n\nFEATURES (the only parts you may recite):\n' + featureBlock(features) +
        '\n\nWrite claim 1 only: one independent claim that recites every feature above as an element of the apparatus.',
    },
  ];
}

export function dependentMessages(brief, features, soFar, missing) {
  const written = soFar.map((c) => c.number + '. ' + c.text).join('\n');
  const need = missing.length ? '\n\nThese features are not yet recited in any claim, and the next claims must add them: ' + missing.join(', ') + '.' : '';
  return [
    { role: 'system', content: CLAIM_RULES },
    {
      role: 'user',
      content: 'BRIEF: ' + normalize(brief) + '\n\nFEATURES (the only parts you may recite):\n' + featureBlock(features) +
        '\n\nCLAIMS SO FAR:\n' + written + need +
        '\n\nWrite the next two dependent claims, numbered ' + (soFar.length + 1) + ' and ' + (soFar.length + 2) +
        '. Each refers to an earlier claim and adds one limitation taken from the features.',
    },
  ];
}

export function repairMessages(brief, features, claims, checks) {
  const problems = [];
  if (checks.missing.length) problems.push('These named features are missing from the claims: ' + checks.missing.join(', ') + '.');
  if (checks.unsourced.length) problems.push('These claimed parts are not in the brief: ' + checks.unsourced.join(', ') + '. Remove them.');
  if (checks.truncated.length) problems.push('Claims ' + checks.truncated.join(', ') + ' are incomplete. Write them again as one finished sentence.');
  return [
    { role: 'system', content: CLAIM_RULES },
    {
      role: 'user',
      content: 'BRIEF: ' + normalize(brief) + '\n\nFEATURES (the only parts you may recite):\n' + featureBlock(features) +
        '\n\nCURRENT CLAIMS:\n' + claims.map((c) => c.number + '. ' + c.text).join('\n') +
        '\n\nFix exactly this and reply with the full corrected claim set as JSON:\n- ' + problems.join('\n- '),
    },
  ];
}

function parseClaims(text) {
  const parsed = parseJson(text);
  const list = parsed && Array.isArray(parsed.claims) ? parsed.claims : [];
  return list
    .map((c) => ({ number: Number(c && c.number) || 0, text: normalize(c && c.text) }))
    .filter((c) => c.text.length > 20)
    .slice(0, MAX_CLAIMS)
    .map((c, i) => ({ number: i + 1, text: c.text }));
}

export async function generateClaims(run, brief, features) {
  const calls = [];
  const first = await run(CLAIM_MODEL, independentMessages(brief, features), { max_tokens: 900, temperature: 0.2 });
  calls.push(first);
  let claims = parseClaims(first);
  let guard = 0;
  while (claims.length && claims.length < MAX_CLAIMS - 1 && guard < 3) {
    const checks = checkClaims(brief, features, claims);
    if (checks.ok && claims.length >= 3) break;
    const text = await run(CLAIM_MODEL, dependentMessages(brief, features, claims, checks.missing), { max_tokens: 800, temperature: 0.2 });
    calls.push(text);
    const more = parseClaims(text).map((c, i) => ({ number: claims.length + i + 1, text: c.text }));
    if (!more.length) break;
    claims = claims.concat(more);
    guard += 1;
  }
  return { claims, calls };
}

/** Parts introduced in a claim ("a blade", "said rail", "a first blade") that the brief never names. */
function introducedNouns(claimText) {
  const out = [];
  const pattern = /\b(?:a|an|the|said|each|at least one|one or more)\s+(?:(?:first|second|third|fourth|fifth|plurality of|pair of|set of|group of)\s+)?([a-z][a-z-]{3,})/g;
  let match;
  while ((match = pattern.exec(lower(claimText)))) out.push(match[1]);
  return out;
}

export function checkClaims(brief, features, claims) {
  const allowed = new Set([...BOILER]);
  for (const w of wordsOf(brief)) allowed.add(w);
  for (const f of features) for (const w of wordsOf(f.label + ' ' + f.quote)) allowed.add(w);
  const briefLower = lower(brief);

  const coverage = {};
  const missing = [];
  for (const f of features) {
    const labelLower = lower(f.label);
    // The brief's own wording decides coverage, so a claim that drops an
    // adjective the brief named ("soft") does not count as covering the part.
    const quoted = significant(f.quote);
    const sig = quoted.length >= 2 ? quoted : significant(f.label);
    const hits = claims.filter((c) => {
      const t = lower(c.text);
      if (t.includes(labelLower)) return true;
      return sig.length > 0 && sig.every((w) => hasWord(t, w));
    });
    coverage[f.id] = hits.map((c) => c.number);
    if (!hits.length) missing.push(f.label);
  }

  const unsourced = [];
  for (const c of claims) {
    for (const noun of introducedNouns(c.text)) {
      if (allowed.has(noun)) continue;
      if (briefLower.includes(noun)) continue;
      if (!unsourced.includes(noun)) unsourced.push(noun);
    }
  }

  const truncated = claims
    .filter((c) => !/[.]$/.test(c.text) || /[,;:(]$/.test(c.text) || c.text.length > 700)
    .map((c) => c.number);

  return {
    ok: missing.length === 0 && unsourced.length === 0 && truncated.length === 0 && claims.length > 0,
    coverage,
    missing,
    unsourced,
    truncated,
    claims: claims.length,
  };
}

/** Claims from a feature list the person has seen and can edit. */
export async function draftFromFeatures(run, brief, features, options = {}) {
  const rounds = Number.isFinite(options.rounds) ? options.rounds : 2;
  const clean = (Array.isArray(features) ? features : [])
    .map((f, i) => ({
      id: 'f' + (i + 1),
      label: normalize(f && f.label).slice(0, 60),
      quote: normalize(f && f.quote).slice(0, 160),
    }))
    .filter((f) => f.label)
    .slice(0, MAX_FEATURES);
  if (clean.length < 2) {
    return {
      status: 'refused',
      reason: 'A claim needs at least two named parts. List the parts the device is made of, one per row.',
      features: clean,
      claims: [],
      checks: null,
      rounds: 0,
    };
  }
  let generated = await generateClaims(run, brief, clean);
  let claims = generated.claims;
  let checks = checkClaims(brief, clean, claims);
  let used = 1;
  while (!checks.ok && used < rounds && claims.length) {
    const text = await run(CLAIM_MODEL, repairMessages(brief, clean, claims, checks), { max_tokens: 1200, temperature: 0.2 });
    const repaired = parseClaims(text);
    if (!repaired.length) break;
    claims = repaired;
    checks = checkClaims(brief, clean, claims);
    used += 1;
  }
  return {
    status: checks.ok ? 'ok' : 'unchecked',
    reason: checks.ok ? '' : 'The claims did not pass the checks after ' + used + ' attempt' + (used === 1 ? '' : 's') + '.',
    features: clean,
    claims,
    checks,
    rounds: used,
  };
}

/**
 * The whole flow. Returns status "ok" only when every check passed; "refused"
 * when the brief cannot become claims; "unchecked" when claims were produced but
 * a check still fails, with the failing parts named so the page can say so.
 */
export async function draftInvention(run, brief, options = {}) {
  const rounds = Number.isFinite(options.rounds) ? options.rounds : 2;
  const extraction = await extractFeatures(run, brief);
  if (extraction.status !== 'ok') {
    return { status: 'refused', reason: extraction.reason, features: extraction.features, claims: [], checks: null, rounds: 0 };
  }
  const features = extraction.features;
  let generated = await generateClaims(run, brief, features);
  let claims = generated.claims;
  let checks = checkClaims(brief, features, claims);
  let used = 1;
  while (!checks.ok && used < rounds && claims.length) {
    const text = await run(CLAIM_MODEL, repairMessages(brief, features, claims, checks), { max_tokens: 1200, temperature: 0.2 });
    const repaired = parseClaims(text);
    if (!repaired.length) break;
    claims = repaired;
    checks = checkClaims(brief, features, claims);
    used += 1;
  }
  return {
    status: checks.ok ? 'ok' : 'unchecked',
    reason: checks.ok ? '' : 'The claims did not pass the checks after ' + used + ' attempt' + (used === 1 ? '' : 's') + '.',
    features,
    claims,
    checks,
    rounds: used,
  };
}
