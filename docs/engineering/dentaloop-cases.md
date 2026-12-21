# DentaLoop cases: author, state, claim, role

A case in DentaLoop used to be a chart and a reference with no author and no state. It now
carries both, and a lab queue filters on the state instead of listing everything the store
holds. Nothing in this change deletes a case.

## The states

| State | What it means | Who sets it |
| --- | --- | --- |
| `unclaimed` | Filed before anyone signed in. It exists, and no lab queue shows it. | the store, on submit with no session |
| `open` | Claimed by a clinic and waiting for the lab. | the store, or a claim, or the author |
| `demo` | A test case. Ours are all demo. | the author, the lab holding the claim link, or `scripts/dentaloop-mark-demo.mjs` |
| `junk` | Filed by mistake. Kept. | the author or the lab |
| `archived` | Finished. Kept. | the author or the lab |

A record written before this change has no `state`; `stateOf()` reads it as `demo` if it says
`demo: true`, `open` if it has an author, and `unclaimed` if it does not. So the three cases
that were in the store before this change read as `unclaimed` and disappear from every queue
until they are re-filed. `scripts/dentaloop-mark-demo.mjs` does that, without touching
anything else in the record.

## The routes

```
POST   /api/dentaloop/case                 file a case
POST   /api/dentaloop/case?claim=<ref>     claim an unclaimed case as the signed-in clinic
GET    /api/dentaloop/case?lab=<slug>      a lab's queue, open cases only
GET    /api/dentaloop/case?lab=<slug>&state=demo|junk|archived|all
GET    /api/dentaloop/case?mine=1          the signed-in clinic's own cases
PATCH  /api/dentaloop/case?ref=<ref>       move a case between states; body {"state":"demo"}
DELETE /api/dentaloop/case?ref=<ref>       the owner's hard delete, needs x-owner-token
```

The queue needs the lab's claim link in `x-lab-token`. `state=all` means every state except
`unclaimed`: an unclaimed case belongs to nobody and must never appear as work a lab can take.

## What changed in the store

- `state` and `claimed_at` on the record. `demo` stays, because the page still sends it.
- A case filed with a session is `open` and carries `by_user`. A case filed without one is
  `unclaimed` and carries no author. A claim writes `by_user` and moves it to `open`, and
  nothing else.
- `?mine=1` now lists only the author's own rows. It used to list every anonymous case to
  every signed-in clinic, which is the bug this change exists to close.

## Roles

DentaLoop is the only site with two sides. Its membership record carries `role`, `clinic` or
`lab`, chosen at signup and never changed afterwards: an account that could switch sides
would read the other side's cases by editing one field. A `lab` account cannot file a case
(`403 lab_account_cannot_file`); a `clinic` account files and claims. The other five sites
have no role, and their memberships still say `member`.

Signup on DentaLoop now requires the role (`400 role_required` without one). Nothing else
about signup changed, and it is still closed unless `ATLAS_SIGNUP_TENANTS` names the tenant.

## Deleting

A lab must never be able to destroy a clinic's case: the clinic cannot recreate the scan, and
no lab workflow needs that power. The queue's button archives (`PATCH state=archived`) and
says so. The hard `DELETE` stays in the API for the owner and opens only with
`x-owner-token` matching the deployment's `ATLAS_OWNER_TOKEN`; with no such secret set it
refuses everything with `403 owner_only`. A lab holding a valid claim link still cannot call
it.

## The scan

A scan travels with the case up to 24 MB (`MAX_SCAN_BYTES` in `functions/api/dentaloop/scan.js`).
A larger scan travels as a link, and the page says so where the case is recorded, in English
and Arabic. No R2, nothing paid.

## Verification

`tests/dentaloop-case-state.test.mjs` proves, among other things:

- a clinic's case is `open`, carries an author, and appears in that lab's queue;
- a case filed before signing in is `unclaimed`, appears in no queue even with `state=all`,
  and appears in no clinic's list;
- claiming attaches the author and keeps the same case;
- **a clinic that filed nothing sees an empty list**, and two clinics filing into the same lab
  each see only their own case;
- `demo`, `junk` and `archived` each remove a case from the open queue without deleting it,
  and the chart and author survive every change;
- a state outside the list is refused;
- a lab account cannot file, and DentaLoop signup needs a role while Customs does not.
