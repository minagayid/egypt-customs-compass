# The clinic-mode staging target

A Pages deployment that runs HomzDoctor in clinic mode so the hard-deny layer can be
observed on a real endpoint. It is staging only: the public site stays `HOMZ_MODE=demo`
and answers `403 demo_read_only`.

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
- `meta:session_key` - the HMAC key the session cookie is signed with. The deployment
  generates one itself on the first session; writing it makes a cookie mintable from
  outside.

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

With a signed clinician cookie and the seeded case id, all three clinical routes answer
`403 clinical_release_disabled`. `GET /api/homz/health` answers
`{"mode":"fixture-pilot","keeps_cases":false,"kv_bound":true}`. The pilot namespace's keys
must be the same three afterwards.

A build whose pilot route table does not include `/api/homz/assess` refuses GET as well
as POST at the middleware, so a GET that returns `403` rather than a `200` status object
means the deny patch is not in that build.
