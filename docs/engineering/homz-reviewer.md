# The reviewing doctor

One person, one account, one question: does this output stand? A reviewer is not an admin. An
admin changes the system; a reviewer answers a question about one case, and the answer is what
the clinic is waiting for.

## What the role can and cannot do

| | Reviewer |
| --- | --- |
| Sign in with their own account | yes |
| See the output of a case they were granted | yes |
| Accept it, or reject it with a reason | yes |
| See a case they were not granted | no, `404 not_found` |
| See a case another reviewer has already decided | no, it leaves their list |
| File a case | no, `403 reviewer_cannot_file` |
| Edit a case | no, `403 reviewer_cannot_edit` |
| Open a queue, change a setting, manage an account | no such route |

## Two things at once, and both are required

1. **The account.** A HomzDoctor account whose membership says `role: "reviewer"`. The role is
   appointed by the owner and is never offered at signup: `SIGNUP_ROLES` in
   `functions/api/auth/_lib.mjs` lists `member` for HomzDoctor, so a signup asking for
   `reviewer` is refused rather than quietly downgraded. The role decides who can make an
   output count, so it is not something a form may hand out.
2. **The grant.** The same server-side list the clinic uses, `HOMZ_CLINIC_GRANTS`, keyed by the
   reviewer's email and naming the case ids they may open. The role alone sees nothing; a grant
   alone cannot sign in as a reviewer. That is how "cannot see another reviewer's queue" is
   true rather than promised: the list comes from the grant, not from a scan of the store.

Only cases with `fixture_class: "operator_seeded_synthetic"` are reachable, the same rule the
clinic queue uses. A real patient's case is not reviewable by this role until that rule changes,
and changing it is a clinical decision, not a code decision.

## Creating the account when he is ready

Two commands, both owner-run, and the account does not exist until the first one is given a
name and an address:

```
ATLAS_ACCOUNT_PASSWORD='...' node scripts/account-create.mjs \
  --email <his address> --name "<his name>" --org "HomzDoctor review" --tenant homzdoctor

node scripts/account-set-role.mjs --email <his address> --tenant homzdoctor --role reviewer --apply
```

The first creates the account and its HomzDoctor membership; the second changes that
membership's role from `member` to `reviewer`. Neither touches a password or a session he
already has. Then his email goes into `HOMZ_CLINIC_GRANTS` with the case ids he may review, and
the deployment is redeployed with that value.

## What is recorded

On the case record:

```json
"status": "accepted",
"review": { "decision": "accepted", "reason": "", "reviewer": { "id": "user-…", "name": "…" }, "at": "2026-12-22T07:10:00.000Z" },
"review_history": [ …earlier decisions… ]
```

A rejection needs a reason (`400 reason_required`); an acceptance may stand without one. The
previous decision moves into `review_history`, so a second decision does not erase the first.

## The wall this route sits behind

`functions/api/homz/_middleware.js` is an allow-list for clinic-mode deployments, and
`/api/homz/review` is deliberately **not** in it. On a pilot deployment the route answers
`403 clinical_release_disabled` today, exactly like the existing clinician review route, which
is also not in that list. That file is where the "clinical decisions are unavailable" rule
lives, and turning the reviewer on for a pilot deployment is one line in it:

```js
['/api/homz/review', new Set(['GET', 'POST'])],
```

That line is Mina's decision, not a build step. The role, the endpoint, the grants and the
recording are all ready for it.
