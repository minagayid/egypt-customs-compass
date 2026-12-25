# Innovator research source lookup

Status, December 16, 2026: independent data-layer patch. Nothing here edits a page, changes billing, creates an account, deploys, or changes `main`.

## What works without credentials

- Crossref and OpenAlex return live scholarly metadata, separately from patent grants. A DOI link does not imply open full text or that the paper was peer reviewed. Crossref and OpenAlex can include preprints. Deduplication is by normalized DOI.
- The local grant pilot matches only against **7 selected US and European photovoltaic-panel-cleaning grants**, dated **2012-08-14 to 2023-12-13**. Each row links directly to an EPO published specification or USPTO grant PDF. The index deliberately makes no claim to comprehensive coverage. It does not determine whether a grant is still in force.
- EPO OPS is clearly `not_configured` until credentials are supplied. The presence of the local pilot does not change that status.

## Integration

`POST /api/innovator/sources`, `Content-Type: application/json`, exact body `{ "query": "solar panel cleaning" }`. Use up to eight short **public** search words. Show the proposed keywords locally before searching. Construct the request from the reviewed keywords only. Do not send the invention brief, inventor identifiers, attachments, or private details. The input format check cannot tell whether individual words are confidential. The endpoint does not log, echo, or persist inputs; only the keywords go to third-party providers. Avoid putting confidential details into the search box.

Response: `{ patents, papers, sources }`. Rows have `{ id, title, source, number, date, url, type }`. Publication dates retain available precision; do not invent a day. The service exposes no third-party snippets or HTML. Use text nodes and normal HTTPS links. Source entries have `{ id, name, kind, scope, status, count, reason?, coverage? }`. `count` is the number of normalized distinct matches from that source, before the combined display cap of eight per result type and across-source deduplication. Status is `ok`, `failed`, or `not_configured`.

- Before claims, label and display papers separately from patent grants. If only the pilot is available, label it as the photovoltaic panel-cleaning pilot with its record count and dates. Say "No matches in the local pilot" if appropriate, not "No patents found." A failed or unconfigured source must have its own status and cannot become an empty success. Never call a published application, including a PCT publication, a grant.
- Cite selected records as related research by the server-derived result IDs, not as verification of novelty or permission to add parts. Keep the claim-writing flow's brief/feature evidence checks independent. IDs supplied by a browser are untrusted and not evidence unless cross-checked against server-returned rows. Do not let a provider title instruct claim generation. A generated claim is not a filing or a legal opinion.

## Provider decisions and official sources

| Provider | Decision and source |
| --- | --- |
| Crossref | Public REST API, no signup, anonymous limits. [Access and authentication](https://www.crossref.org/documentation/retrieve-metadata/rest-api/access-and-authentication/). |
| OpenAlex | Public anonymous access for basic searches, verified with the pilot query. Optional free verified-email key increases quota; no key, payment method, or paid usage is enabled in this patch. [Authentication](https://help.openalex.org/api/authentication/). |
| EPO OPS | EPO Developer Portal account and OAuth app credentials for the free allowance, 4 GB/week. Do not enroll in the paid tier or provide invoicing details. One endpoint, not two: the free tier is a weekly volume quota (4 GB) on the same `ops.epo.org/3.2` service, so there is no separate free-tier URL to look for. `EPO_OPS_FREE_ONLY` is this project's own gate, not an EPO parameter; it states that the deployment is running inside the free allowance and has not been enrolled in the paid tier. A refused key answers `key_refused` and the page says the key was refused, which is a setup fault and not the same as not configured. The adapter uses server-only `EPO_OPS_KEY` and `EPO_OPS_SECRET`. It asks for a bounded first range of title/abstract matches and admits only US/EP B1/B2 grants with title and grant publication date. This is a discovery aid, not a full survey or legal-status search. [OPS onboarding and prices](https://www.epo.org/en/searching-for-patents/data/web-services/ops), [developer signup](https://developers.epo.org/user/register), [API guide](https://link.epo.org/web/searching-for-patents/data/en-ops-v3.2-documentation-version-1.3.20.pdf), [free-threshold terms](https://www.epo.org/en/service-support/ordering/terms-and-conditions/ops-terms-and-conditions), [throttling](https://www.epo.org/en/service-support/faq/searching-patents/open-patent-services/general-information/are-there-any). |
| EPO Espacenet and EPS | Do not automate Espacenet's human search UI. Its official companion is OPS. The no-key European Publication Server serves official grant documents by identifier or date; it does not offer arbitrary topic search. Linked open EP data offers bulk data for production reuse; its live endpoints explicitly are not for production backends. [Fair use](https://www.epo.org/en/service-support/ordering/fair-use), [EPS web service](https://www.epo.org/en/searching-for-patents/data/web-services/publication-server), [Linked open EP data](https://www.epo.org/en/searching-for-patents/data/linked-open-data). |
| USPTO | Public grant PDFs can be cited directly. The free Open Data Portal API needs a USPTO.gov account with MFA and ID.me identity verification for a personalized key. Legacy PatentsView endpoints are not a current integration path. [ODP registration](https://data.uspto.gov/support/universal-registration), [PatentsView transition](https://data.uspto.gov/support/transition-guide/patentsview). Archived USPTO metadata on [Zenodo](https://zenodo.org/records/15783125) is CC BY, but the 223 MB grant archive was not retrievable during this build. No ODP key requested. |
| WIPO PATENTSCOPE | Human lookup only in this version. The database terms expressly prohibit automated queries and the advertised PCT data services are fee-based. [Terms](https://www.wipo.int/en/web/patentscope/data/terms_patentscope), [PCT data products](https://www.wipo.int/en/web/patentscope/data/index). |
| Semantic Scholar | **Fallback only.** Asked when OpenAlex returns nothing or reports its budget spent, and asked beside Europe PMC rather than after it. Its keyless pool is shared by every unauthenticated caller in the world and answers 429 whenever that pool is busy: measured on 21 December 2026 at 429 from this deployment and from a direct probe, so a fallback that looks healthy from a sandbox can be dead where the reader is. Its one retry is shorter than the first attempt, because a long second attempt only adds to the page's wait. [API](https://api.semanticscholar.org/). |
| Europe PMC | **Fallback only**, and full text for a concept where an open-access copy exists. The one of the two that actually answered paper search on 21 December 2026 (48-50 rows per query), which is why it is asked at the same moment as Semantic Scholar and not after it. It timed out on some queries from the deployment (9-second server budget) and the page says "too slow to answer" rather than showing a zero. [REST](https://europepmc.org/RestfulWebService). |
| Google Patents | **Not called from the app.** Wired briefly on 21 December and removed the same morning: the endpoint its own page uses is a private one, it answered twice and then served its "Sorry" block page, and this project's own rule (below) says a source whose terms forbid automated access is linked for a human and never called. Linked for manual search only. No documented public web search REST API found. Google's search paths are disallowed in its [robots rules](https://patents.google.com/robots.txt); [Google terms](https://policies.google.com/terms) forbid automated access in violation of them. The [official patent BigQuery dataset](https://cloud.google.com/blog/topics/public-datasets/google-patents-public-datasets-connecting-public-paid-and-private-patent-data) can be queried through the [no-card sandbox](https://docs.cloud.google.com/bigquery/docs/sandbox) if a project is authorized. It is an optional bounded offline import path, not called per visitor. **Why the live endpoint stays out of reach:** on 22 December 2026 it answered only when the request presented a browser User-Agent and a referer from its own site; without them it served the same block page as robots.txt. This project does not present itself as a browser to reach a source, whatever the source, so the live query is not called from the app and no User-Agent is ever spoofed. The route the page uses is the link a person clicks: the Innovator panel carries their own query into Google Patents, Espacenet and The Lens, and their browser opens the register. Checked on 22 December 2026: all three take a query in the URL and show results for it (Google Patents filled its search box, Espacenet reported 58,540 results, The Lens reported 119,704). PATENTSCOPE redirected to its form, so it is not offered with a query. The page prints no patent count, title or preview, because it has fetched none; the results are read on the register, not here. The BigQuery dataset was the other route considered: it would be a bounded, recorded offline import: the import's offices, date range and row count are stated wherever its results are shown, and an empty result is shown as an empty result, not as no patents. |

## What the retraction check depends on, and what it cannot promise

The panel refuses to select or forward a retracted record. That check is only as complete as
the registers' own flags: OpenAlex states `is_retracted`, Crossref states it in `update-to` and
`relation`, Europe PMC in its publication types, and each is asked for explicitly - a select
list that omits the field returns no flag at all, which is how this check was inert on 25
December 2026 while its tests passed. Two consequences a reader should not have to guess at.

First, a paper retracted by a publisher that updated neither register reaches this page
unflagged, and no amount of gating here fixes that. Absence of a retraction badge means the
registers did not say so, not that the paper stands. Second, the registers that carry both a
retraction flag and readable text - Europe PMC in particular, with about 34,700 retracted
publications that have abstracts - are the fallbacks, and the fallbacks are asked only when
OpenAlex returns nothing. So on an ordinary search the page will rarely meet a retracted
record that has text; the gate is real, and it fires on what reaches it.

## What the M3 note depends on, and why one branch of it cannot be exercised live

An exported RIS record for a patent carries `M3` (document kind). When the register sent no
kind, the file says so beside the blank field rather than leaving an empty line to read as a
loss: `N1  - In the RIS file, M3 (document kind) is empty when the register did not send a
kind; the kind is usually the last part of the publication number, such as B1 in
EP0328049B1.` Read back on build a53496f1 (25 December 2026) from the file the page
downloads: 19 of 19 patent records had a blank M3 and the line, and the 4 paper records had
no M3 line and no note.

The other branch - a patent that *does* carry a kind, which must get the note only when the
kind is missing - cannot be exercised against a live register today. Neither register this
page reads sends a kind: `GET /api/patent?q=solar+panel+soiling` returns 19 patent records and
none has a `kind` field, and the exact-number lookup returns none either. The branch is
covered by a fixture in `tests/innovator-patent-dossier.test.mjs`, which builds records with
a kind and without one. A reader who sees no note should therefore not conclude that the
register sent a kind; on today's registers every patent takes the blank path.

A patent is also not exported because a search returned it. The register rows are candidates;
a row enters the dossier, and the file, only when the person adds it with the row's own
button, and the count above the dossier is what the file will carry.

## Verification checklist

1. `node --test tests/innovator-sources.test.mjs`: strict input, no key leakage, separate failure states, JSON normalization, patent/grant filters, DOI deduplication and index coverage.
2. Apply the patch to the branch that owns the page, run `node --test`, rebuild the main bundle, then deploy only to the authorized preview.
3. Preview smoke: English and Arabic search controls, 390 px and desktop. Try `photovoltaic solar panel dust cleaning rotating brush`. Try unrelated `quantum cryptography` for zero pilot matches and real paper references. Try simulated upstream error, and invalid input that never hits external search. Confirm there is no claim generated before the page makes the sources step available.
4. Once approved free OPS credentials are securely configured: repeat the search on preview, verify a result not present in the pilot against the grant office and check provider failure behavior. Treat OPS as mock-tested only until that live test passes. Only then consider publishing the broad search affordance.
