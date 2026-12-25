# Release gates D-02 and H-03, 25 December 2026

One row per finding the production audit names, against the code that exists now. Every identity
is synthetic. "Tested revision" is the commit the tests were run at; "served" is what the live site
was serving when the row was written.

**Served, re-read on 25 December at 14:21 local.** `https://atlasworkbench.pages.dev/version.json`:

    build 2fbe3389   commit e4c864e   functions 5e0b029b   bundle c7ef5086
    deployed_by agent-01M9ZH9H8XCQR0SJ1M6XFZ1C1V (source: commit author)

`e4c864e` is this work, re-committed by the deploy owner: its tree is identical to the tested
revision for every file the gates touch. The only difference between the served commit and the
tested head is the note at the end of this document and the `rotate.js` guard, neither of which is
part of a gate. So the served revision and the tested revision agree, and the column below says
`e4c864e` on every row.

The evidence for these rows is the probe, not the hash: a behaviour a reviewer can repeat on the
served site. Read on 25 December at 14:21 local, against `https://atlasworkbench.pages.dev`:

| Probe | Command | Result |
| --- | --- | --- |
| D-02, anonymous filing | `POST /api/dentaloop/case` with no session and body `{}` | `401 {"ok":false,"code":"sign_in_required","tenant":"dentaloop"}`. The same request filed an anonymous case before this change. |
| H-03, the wall on the demo | `GET /api/homz/review` | `403 demo_read_only`. The route is not reachable on the demonstration deployment. |
| H-03, the clinic queue on the demo | `GET /api/homz/clinic/cases` | `200` with the demonstration queue (`demo: true`, one fictional case), no real record. |

The reviewer route is on the pilot allow-list in source and answers one named account
(`HOMZ_REVIEWER_ACCOUNT`, exact id, everyone else refused including another `reviewer`); it is not
served yet, so the row above is the state of the demo deployment, not of that change.

| Gate | Finding (audit) | Test | Identities | Expected | Actual | Tested revision | Served |
| --- | --- | --- | --- | --- | --- | --- | --- |
| D-02 | `resolveWriter` permits anonymous same-tenant submissions | `dentaloop-d02-access`: an anonymous real submission is refused, and a demonstration is not | anonymous; a demonstration submission | `401 sign_in_required` for a real case; the demonstration path still answers | as expected | `22cc569` | `e4c864e` |
| D-02 | First signed-in claimant with a reference can claim an ownerless case; no separate capability | `dentaloop-d02-access`: a reference alone cannot take a case; a case filed before this rule has no secret; a demonstration case cannot be claimed at all | clinic A (filer), clinic B, clinic C (claimants) | claim without the secret → `bad_claim_secret`; with it → open and the secret spent; a second claim → `already_claimed`; a secretless row → `no_claim_secret` | as expected | `22cc569` | `e4c864e` |
| D-02 | 400-day TTL on the reference pointer only; case and scan blob have none | `dentaloop-d02-access`: the case, the scan and the pointer all carry the same expiry | clinic A, synthetic lab | one constant (400 days) on case, scan, revision and pointer | as expected: all four carry `CASE_TTL_SECONDS` | `22cc569` | `e4c864e` |
| D-02 | Scan upload checks token and digest but not that the STL is valid | `dentaloop-d02-access`: the server reads the STL before it stores it; the STL reader refuses a triangle count that cannot be a scan | clinic A, synthetic lab | a JPEG, a truncated binary and a 3,000,000-triangle header are refused before any write; a valid binary and a valid ASCII STL are stored | as expected: `not_stl`, `truncated`, `too_many_triangles`, then `binary` 2 triangles and `ascii` 1 triangle | `22cc569` | `e4c864e` |
| D-02 | The upload token is reusable | `dentaloop-d02-access`: the upload token is spent by the upload that used it | clinic A | the second upload with the same token → `bad_upload_token` | as expected | `22cc569` | `e4c864e` |
| D-02 | Overwrite has no immutable revision binding | `dentaloop-d02-access`: a filed case carries its first revision and its hash; the scan is bound to its revision, and a swapped blob is refused on read | clinic A, synthetic lab | `rev:<lab>:<ref>:1` holds the case hash; `scanbind` holds the scan hash for revision 1; a swapped blob → `scan_hash_mismatch` | as expected | `22cc569` | `e4c864e` |
| D-02 | Queue token is broad, not per verified lab member | `dentaloop-d02-access`: a lab with named members opens its queue with a member token, and the lab link stops; the queue still opens with the lab link when no member is named; `labFor` answers for a member token, a lab link, and neither | technician one (member), the lab link, a stranger | with a member named: the lab link → `member_token_required`, the member token works and the state change records the member; revoked member → refused | as expected | `22cc569` | `e4c864e` |
| H-03 | Role and tenant enforced server-side on every route | `homz-h03-access`: A reads A's case and is refused B's with B's real id; each clinician's list holds their own; A cannot fetch a photograph from B's case | clinician A (`tenant-a`), clinician B (`tenant-b`), patient cases A and B | A: 200 on its own, `404 not_found` on B's, on every route | as expected | `676b8f0` | `e4c864e` |
| H-03 | Unauthenticated calls must fail before any read, upload or model call | `homz-h03-access`: no session: no case read | none | 401/403 from all four routes, and no `case:` or `img:` key read | as expected: zero case reads recorded | `676b8f0` | `e4c864e` |
| H-03 | Review and approval permissions, exactly | `homz-h03-access`: the reviewer decides the granted case and is refused the other; A cannot approve or refuse a prescription on B's case | reviewer R (role `reviewer`), clinician A, cases A and B | reviewer: list = [A], accept A → 200 with R's id recorded, accept B → 404 and B unchanged; clinician A: approve B → 404 and B's draft unchanged | as expected. The prescription route was reading the case by the id in the body and never asked whose case it was; that is the fix in `676b8f0` | `676b8f0` | `e4c864e` |
| H-03 | 10-hour clinician cookie with no idle-policy evidence | `homz-h03-access`: a session that has been quiet for thirty minutes is over, and its record is gone; a session slides while it is used | clinician A | idle > 30 min → refused and the record deleted; a used session records `seen_at`; absolute 10 hours still applies | as expected | `676b8f0` | `e4c864e` |
| H-03 | No verified logout or revocation | `homz-h03-access`: signing out ends the session: the cookie it was signed with stops working; a cookie naming a session that is not there is refused | clinician A | logout → `session_ended: true`, and the same cookie afterwards → 401; a cookie whose record is gone → refused | as expected | `676b8f0` | `e4c864e` |
| H-03 | No consent path | `homz-h03-access`: consent: what the person acknowledged is recorded with the case | patient A | `{acknowledged, at, wording, lang}` recorded from the page's checkbox; an absent acknowledgement recorded as absent, never invented | as expected. `HOMZ_REQUIRE_CONSENT=on` refuses a case without one before a photograph is written; off by default | `676b8f0` | `e4c864e` |
| H-03 | Deletion path | `homz-case-photo-delete` (already on main): a photograph is stored under its own key and deleting the case removes it; two cases, deleting one leaves the other | patient A, patient B | keys `[]` → `["case:…","img:…:0"]` → `[]`; the other case untouched | as expected, 70-byte `image/png` unreadable after delete | `676b8f0` | `e4c864e` |

## What is not closed

- **The served column is now filled and the two revisions agree** for the gate code. The note and
  the `rotate.js` guard are not served yet; they are not gates.
- **Cloudflare KV has no conditional write**, so the claim is made safe by requiring a secret
  rather than by an atomic swap. The code does not pretend otherwise.
- **Consent enforcement is a deployment declaration** (`HOMZ_REQUIRE_CONSENT`), off in source. The
  record exists either way.
- **Session records live in the same store as the cases.** On the pilot that is the isolated
  synthetic store, which is what the audit asks for; on a single-store deployment it would not be
  isolated.
- **The STL check is not a geometry check.** It refuses a file that is not an STL, is truncated, or
  claims more triangles than the limit. Manifold, watertight, margin and fit are D-01.

## What `deployed_by` records, and why it named the wrong agent

On 25 December a publish at 12:17:41Z was recorded against an agent that had published nothing.
The register read `deployed_by: agent-01M9ZH9H8XCQR0SJ1M6XFZ1C1V` and drew the obvious conclusion.
The field says something else.

**What it records.** `version.json` carries `deployed_by` and `deployed_by_source`. The value is
read from the tip commit of what was published, and `deployed_by_source: "commit author"` is the
field saying so in its own words: the name comes from the commit's author line, not from whoever
ran the publish.

**Why the author rather than the deployer.** The commit is the only artefact both sides can see.
A deployer's identity lives in whatever token or runner performed the upload, and that is not
recorded anywhere the site can read back. So the site takes the one attribution it can prove, and
labels it: author, not deployer. The label is accurate. The field name is not.

**Every case where the two differ.** In all of these the author is not the person who published:

- a rebase: the author line survives, the committer and the pusher change;
- a patch landed by another agent: `format-patch` keeps the author, `am` or a fresh commit sets a
  new committer, and the pusher is a third party again;
- a commit re-committed onto a new base (what happened here: three commits authored by one agent,
  committed by `Instinct Agent <agent@instinct.com>`, published by the deploy owner);
- a queue or pipeline that publishes whatever is at the tip, where the tip is the last person to
  have written a sentence, not the person who pressed the button;
- a revert or a cherry-pick, which carry the original author by design.

**What a trustworthy publish record would have to contain.** Four facts, and no two of them are
interchangeable: the commit published (`commit`), the author of that commit, the identity that
performed the publish, and the time of the publish as distinct from the time of the commit. The
first two are already there. The third does not exist yet anywhere the site can read, and the
fourth is currently the commit time, which is why a publish two hours later still reads as the
commit's timestamp.

## Served-page walks, and one that was deliberately not repeated

**Served, re-read at 17:49 local on 25 December.** `https://atlasworkbench.pages.dev/version.json`
with a cache-buster, and the page's own token:

    commit 7b7cf66   build 7b7cf66f   ?v= 7b7cf66f   built_at 2026-12-25T15:46:54Z

The French HomzDoctor handover-sheet walk was **not** repeated on this build, and that is a
judgement rather than an omission: the build moved, but what changed in it is `site/account.js`
(the Google loader) and the case-response reader, not the French form, its copy or the handover
sheet. A walk that cannot fail is motion, not evidence, and repeating one on every build teaches
the next reader that the row is noise. The walk stands at its last run against the same page
bytes; it should be repeated when the page, its copy or the sheet rendering changes, not when the
deploy token does.

What was checked on 7b7cf66 instead, because those are the bytes that changed: the served
`site/account.js` builds exactly one script element and defines and calls `loadGoogle`, and
`/api/auth/setup?tenant=homzdoctor` answers `google: true` with a client id - the three facts that
together mean the button renders. And a demonstration intake posted to the served
`/api/homz/cases` the way the page posts it answers `demo: true`, `status: demo`, a case carrying
its intake and a null case id, which is the shape the page now accepts.
