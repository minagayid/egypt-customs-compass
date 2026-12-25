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

Four steps, all owner-run, in this order. The account does not exist until step 1 is given a name
and an address, and it is not ready until step 3 has checked the pair.

**1. Create the account.**

```
ATLAS_ACCOUNT_PASSWORD='...' node scripts/account-create.mjs \
  --email <his address> --name "<his name>" --org "HomzDoctor review" --tenant homzdoctor
```

**2. Give it the reviewer role.** This changes the membership from `member` to `reviewer`. It
touches no password and no session he already has.

```
node scripts/account-set-role.mjs --email <his address> --tenant homzdoctor --role reviewer --apply
```

**3. Derive the grant from the account id, and check the pair.** A review records the signed-in
account's id, so the grant's `clinicianId` has to be that same id. Read it out of the store; do
not type it. The script prints the whole `HOMZ_CLINIC_GRANTS` value with the entry merged in, and
checks the value before printing it:

```
CLOUDFLARE_ACCOUNT_ID=... ATLAS_ACCOUNTS_NAMESPACE=... CLOUDFLARE_API_TOKEN=... \
  node scripts/homz-reviewer-grant.mjs derive --email <his address> \
    --tenant <the clinic's tenant> --cases <case-id>,<case-id> [--current current-grants.json]
```

`--current` takes the value already deployed so the other entries survive the merge; without it
the output is a value with his entry alone. The last two lines are the account id, the membership
role, the check, and the value to deploy.

**4. Deploy, then check the value that was deployed.** The check in step 3 covers the value the
script printed. This one covers the value that actually left the machine:

```
node scripts/homz-reviewer-grant.mjs check --email <his address> --value <the deployed value>
```

Exit code 0 and `the grant names this account` means the pair matches. Anything else names the
half that is wrong:

| code | what it means |
| --- | --- |
| `id_mismatch` | the grant names a different `clinicianId` from the account id. He would sign in and then be refused as a reviewer, which reads as a broken account. |
| `no_entry` | no grant entry for his address, so the reviewer route answers `401 not_reviewer`. |
| `value_invalid` | the value would be rejected as a whole, so every clinic and reviewer grant in it stops working, not only his. |

The runtime does not compare the two ids on each request, and should not: clinic grants written
before accounts existed carry a doctor's slug rather than an account id, and comparing would
refuse them. That is why the check is a setup step. Both shapes are accepted by the store's
validation: an account id (a UUID), and the older slug.

## What is recorded

On the case record:

```json
"status": "accepted",
"review": { "decision": "accepted", "reason": "", "reviewer": { "id": "user-…", "name": "…" }, "at": "2026-12-22T07:10:00.000Z" },
"review_history": [ …earlier decisions… ]
```

A rejection needs a reason (`400 reason_required`); an acceptance may stand without one. The
previous decision moves into `review_history`, so a second decision does not erase the first.

## The wall this route sits behind, and the one account it answers

`functions/api/homz/_middleware.js` is an allow-list for clinic-mode deployments, and
`/api/homz/review` is now on it. Being on the list is not being open: the route itself refuses
every account except the one named in `HOMZ_REVIEWER_ACCOUNT`, comparing the account id exactly,
and refuses **everyone** when that variable is unset. A second account that carries the reviewer
role is refused as well - the role says a person may review, not which person - and the refusal
is `403 not_the_named_reviewer`.

What this route is, and what it is not:

- It is an **operational review**: an output stands, or it does not, with a reason.
- It is **not clinical validation**, and the surface must not imply it. The owner of HomzDoctor and
  the reviewer are one person; a person cannot independently validate what they built. That is why
  the clinical release and the prescription release stay off in the same build, and why this route
  releases nothing: accepting an output does not approve a prescription, and
  `clinicalRelease(env).clinical` and `.prescription` are both false in source.

Turning it on was the owner's decision, and it is a deployment variable rather than a code change:
name the account in `HOMZ_REVIEWER_ACCOUNT`. Unset means closed.
