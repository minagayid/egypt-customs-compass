# HomzDoctor fictional clinic review: acceptance and release limits

Production Atlas remains in demo mode. The clinic reviewer is a test lane, not a
clinical service. Its backend requires an exact, separate HTTPS origin and a
dedicated fixture KV binding. It is not enabled by this change. Do not populate
either the public or test environment with patient data.

- Provision a small, server-managed list of specialist test identities, tenant IDs,
  and explicit case assignments. Never provide public role self-enrollment. Seed
  fictional cases from an operator-controlled source; only seeded records with
  the matching tenant and ID are eligible. A separate KV *namespace* is required
  (two binding names alone do not prove separation). The test manifest is bounded
  and not a substitute for an institution's identity or grant system.
- A valid clinic login is not case access. Queue, case detail, image and source
  review validate account, assignment, tenant and fixture provenance. Grants are
  read on each request; changing a deployed manifest takes effect when config is
  deployed. Review response bodies must not advertise previous model decisions
  or leak credentials. No public diagnostics, prescriptions, provider calls or
  patient uploads are exposed through pilot routing.
- Compare the exact original FHIR fixture and four fields side by side. The
  reviewer confirms each field; missing fields, versions that changed after
  opening, and discrepancies do not get a receipt. An accepted receipt is
  bound to source and extraction revision and records only the actor and review
  metadata for 24 hours. It is not a treatment or prescribing gate that can
  authorize release. Only the narrow supported, final quantity profile passes.
- PDF/image text recognition remains unapproved. Offset, page, comparator,
  units, script and precision must be checked against original records before
  any dependent clinical inference. Validate with separately adjudicated,
  authorized cases by modality/language, record abstention and false approval,
  and require independent clinical and privacy sign-off. Never infer a medical
  conclusion from the fictional sample tests.
- Before any real pilot: review legal basis, data transfers/retention and processor
  terms; implement durable institutional patient and clinician identities,
  per-case transactional grants/revocation, consent, data-minimized logging and
  audit, deletion and tested approval controls. The present fixture lane does
  not satisfy any of those by itself.

## Gate: the free model allowance (added 25 December 2026)

| gate | what it requires | where it is stated |
| --- | --- | --- |
| H-FREE-01 | The free Workers AI allowance is a hard product limit: 10,000 neurons a day, shared by every project on this account, about 55 model calls or about 28 complete HomzDoctor cases. Nothing may promise a visitor a model reading without saying what happens when it is gone. | `docs/homzdoctor-free-model-ceiling.md` |
| H-FREE-02 | When the allowance is exhausted the warning-pattern screen still runs and still decides; the case keeps that level; the page says the detailed reading is queued or did not run, in both languages; no error code and no invented reading reaches the visitor. | `docs/homzdoctor-free-model-ceiling.md`, `functions/api/homz/model.mjs` (`failureBody`), `atlas-homz/homzdoctor/render.js` (`assessmentQueued`) |
| H-FREE-03 | A measurement or a demo may not spend the allowance a visitor needs: the measurement route calls the free binding with an allowlist and a daily cap, and never the provider key. | `functions/api/homz/measure.js` |

| gate | what it requires | where it is stated |
| --- | --- | --- |
| H-FREE-04 | The model path is a ladder with known ceilings, tried in order: Workers AI 10,000 neurons a day (whole account), Groq 100 requests a day, OpenRouter 50 requests a day when a key is present. A rung that is spent is skipped before it is called; a rung that answers with its own quota is marked spent for the day; the next rung answers. A spent rung is never the page's refusal. | `functions/api/homz/ladder.mjs`, `docs/homzdoctor-free-model-ceiling.md` |
| H-FREE-05 | Visitors keep their share of every rung: a measurement may take 20% of the Workers AI rung and 40% of the keyed rungs, a case may take the whole rung. No measurement may spend a visitor's model call. | `functions/api/homz/ladder.mjs` (`share`), `functions/api/homz/measure.js` |
| H-FREE-06 | Every rung answers the same shape and is normalised by the same parser, so the level a case reaches does not depend on which rung answered it. With every rung spent, the case keeps the floor's level. | `functions/api/homz/model.mjs` (`askJson`) |
| H-FREE-07 | A rung with no key is reported dormant by `/api/homz/health` rather than silently counted, so a reviewer can see which rungs are live and what is left on each. | `functions/api/homz/health.js`, `functions/api/homz/ladder.mjs` (`budgetReport`) |

**Attribution gap, recorded rather than repaired (25 December 2026).** Commits pushed by this lane
before e9c7be8 were made under the clone's shared git identity, so the served `/version.json` shows
the deploy as attributed to the workflow actor rather than to an agent. They were not rewritten
because rewriting pushed commits under a live deploy is a worse risk than an honest gap. The gap
means "attribution was not configured", not "no agent authored these": the lane's own report carries
the commit list.
