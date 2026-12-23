# The clinic-mode staging target

A Pages deployment that runs HomzDoctor in clinic mode so the hard-deny layer can be
observed on a real endpoint. It is staging only: the public site defaults to demo mode when
HOMZ_MODE is unset. Protected writes respond with HTTP 403 and demo_read_only.

- Hostname: https://atlasworkbench-clinic-staging.pages.dev
- Project: `atlasworkbench-clinic-staging` (Pages, free tier)
- Seeded case id: `b423a352-d946-4df2-8f0b-f9ad1338e307`

## Why it needs more than HOMZ_MODE=clinic

`functions/api/homz/_middleware.js` refuses a clinic deployment that is not also a
synthetic pilot. A clinic deployment must carry:

| setting | value |
| --- | --- |
| `HOMZ_MODE` | `clinic` |
| `HOMZ_PILOT_MODE` | `synthetic-only` |
| `HOMZ_PILOT_ORIGIN` | `https://atlasworkbench-clinic-staging.pages.dev` |
| `HOMZ_PILOT_KV` | a namespace that is not the same as `HOMZ_KV` |
| `HOMZ_KV` | a namespace of its own, never the production one |
| `HOMZ_CLINIC_GRANTS` | `{"version":1,"grants":[{"email","clinicianId","tenant","cases":[...]}]}` |

The origin must match the request exactly, carry no path or query, and must not be under
`atlasworkbench.pages.dev`; the staging hostname satisfies that and the production one
does not.

## What is seeded, and where

In `HOMZ_PILOT_KV` (the pilot namespace is the one `getKV()` reads when
`HOMZ_PILOT_MODE=synthetic-only`):

- `case:<id>` - the case, with `clinic_tenant` matching the grant and
  `fixture_class: operator_seeded_synthetic`. Without that class the assigned path
  refuses by design, and the refusal would read as a failure.
- `clinic:<email>` - the clinician account, so a session can be minted.
- `meta:session_key` - private signing material managed by the deployment. Do not export it.

## Deploying

The full site bundle is 14,610 files and the upload does not finish in one command
window. The clinic endpoints need only the functions, the shared `lib/`, the HomzDoctor
data and pages, `_headers` and `_redirects`:

    python3 -m zipfile -e atlas.zip dist
    mkdir stg && cp -r dist/functions dist/lib dist/site stg/ && cp dist/_headers dist/_redirects stg/
    mkdir -p stg/data && cp -r dist/data/homzdoctor stg/data/
    mkdir -p stg/homzdoctor && cp -r dist/homzdoctor/app dist/homzdoctor/index.html stg/homzdoctor/
    npx wrangler pages deploy stg --project-name=atlasworkbench-clinic-staging --branch=main

`molstar@5.14.0` must be installed in the repo first, or the functions bundle fails to
resolve it.

## The checks

Keep the public deployment in demo mode. Use the read-only health endpoint to verify
the staging mode (fixture-pilot), keeps_cases (false) and kv_bound (true). This confirms
a binding only. It cannot verify access control or the absence of writes.

In the isolated pilot, the middleware refuses both GET and POST on the assessment
route with HTTP 403 and clinical_release_disabled. This is expected. A 403 alone
cannot identify the deployed build or prove handler-level denial. Verify the
deployed commit separately and test each layer locally with synthetic fixtures.

In local direct handler tests, the assessment GET returns HTTP 200 with configured
false, clinical_release_disabled true and clinician null. Assessment and prescription
POST handlers deny before I/O. Do not add a clinical route to the pilot allowlist
to make a status check pass. Use only dedicated test accounts for hosted checks.
Never obtain the deployment signing key or mint sessions outside the application.
