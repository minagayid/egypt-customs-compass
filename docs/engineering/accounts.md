# Atlas accounts

One account, a membership per site, a session per site. Read this before adding a field.

## What the store holds, and what it cannot hold

Three tables in D1, and KV for everything with a lifetime.

- `users` — `id, email, email_hash, name, org, salt, iterations, hash, epoch, created_at,
  verified_at, reset_at`. `email_hash` is `UNIQUE`, and that is the point of the move: a second
  sign-up for one address is an INSERT that fails rather than a read that raced.
- `provider_links` — `(provider, project_id, subject) -> user_id`, plus the Google address at the
  time it was linked. The project is part of the key, so one Google account on two projects is two
  links to one account, and a different Google account is a different subject and stays refused.
- `site_roles` — `(tenant, user_id) -> role, status, licence fields`, **only on the two sites that
  have roles**: DentaLoop's clinic or lab, HomzDoctor's patient, doctor or reviewer. This is not a
  door. Being signed in is being in; on Innovator, GenoPedia, Customs and ProCAD there is no row at
  all, and nothing asks for one.

A role is chosen by the person, on the account page, and it changes from there:
`POST /api/auth/role` with the session for that site. The two self-service lists are
`SELF_SERVICE_ROLES` in `_lib.mjs` - DentaLoop's clinic or lab, HomzDoctor's patient or doctor.
A reviewer is never on them: a role that decides who may make a clinical output count is appointed
by the owner, and the route refuses to overwrite an appointment (`role_appointed`). Choosing doctor
requires a licence and lands the account unverified (`invited`) until the owner checks it.

In KV, because each has a lifetime and is never queried: `session:<tenant>:<sid>` (30-day TTL),
`event:<tenant>:<iso>:<id>` (400-day TTL), `accreset:<hash>` (30 minutes), the pending Google link
offer, and `meta:session_key`.

`kind` on an event is checked against a fixed list per site. There is no free-text field anywhere,
so nothing a person types can reach the store. A test posts "patient has a fever" as a kind and
expects 400. If a change needs a field that could hold a patient record, a scan, a symptom or a
test result, it does not belong here and the change is wrong.

## What the move costs, on the free plan

D1 Free is **100,000 rows written and 5,000,000 rows read a day, 5 GB stored**. One account action:

| Action | D1 writes | KV writes |
| --- | --- | --- |
| Sign up | 1, or 2 on a two-role site | 1 (the session) |
| Sign in | 0 | 1 (the session) |
| Each usage event | 0 | 1 |

So the account ceiling is about **50,000 sign-ups a day** rather than the roughly 250 the KV write
budget allowed, and the KV budget stops being shared with accounts at all: 1,000 writes a day now
pays only for sessions and events, which is the number the old ceiling was really about.

## The KV budget, after the move

The KV namespace is now spent on sessions and usage only: **1,000 writes a day to different
keys** on the Free plan. One session is 1 sign-in + 10 events = **11 writes**, so about **90
active people a day** before that ceiling bites. Reads are 100,000 a day and storage is 1 GB,
neither of which is close.

When it gets close, in order: batch a session's events into one write, then move events to D1
(Free: 100,000 rows written a day), which is where they want to be anyway for a query a person can
read.

## The registration switch

Leave `ATLAS_SIGNUP_TENANTS` unset in production until verified enrollment and abuse
controls are deployed. The old global `ATLAS_SIGNUP` toggle has no effect. In isolated QA,
an explicit comma-separated set of tenant IDs controls only their registrations.
`POST /api/auth/signup` denies all others; `GET /api/auth/setup?tenant=<id>` surfaces the
same decision, and without a tenant it never advertises signup. The account form is hidden
by default, and the server makes the access decision.

Sign-up being closed stops new accounts being created; it never stops an existing account from
signing in, and it does not gate entry to a site. There is no membership to provision: an account
signs in on any of the six, and a role is chosen on the two sites that have one.

## Deleting an account

The person deletes it themselves, from the account page, with no owner and no email:
`POST /api/auth/delete` with the session for the site they are on, the word `delete` typed, and the
account password (or, for an account that only ever signed in with Google, its own address).

It removes the `users` row, which takes the `site_roles` and `provider_links` rows with it, and then
sweeps KV for the sessions on every site, the usage events that carry the account, the outstanding
reset tokens and any pending Google link. It returns counts, and the page names what stays: the sites
and their content, and the per-site counts, which drop by one.

The cost is worth writing down: the KV sweep reads every `session:`, `event:`, `accreset:` and
`linkpending:` key in the namespace, because KV has no query and the account id is inside the value.
At pilot size that is a few hundred reads on a path a person takes once.

## Password reset

There is no public "forgot password" form and no email sending. The owner issues a link:

```
node scripts/account-reset.mjs --email m@example.com --reason "asked by email" --by "Mina" \
  --user-id <the id from user:<id>> --namespace <ATLAS_ACCOUNTS_KV id>
```

It prints the record and the exact `wrangler kv key put`. The link is
`/account/?reset=<token>`, works once, expires in thirty minutes, and redeeming it bumps the
account's epoch, which stops every session on every site. Any other outstanding link for the
same account is cancelled at the same moment.

## Password hashing, and the number that is still missing

100,000 PBKDF2-SHA256 iterations, measured at **11.7 ms** of CPU in Node on the build box
(five runs, 11.6-12.2 ms). The Workers Free plan allows **10 ms of CPU per request**.

That measurement is not the deployment. It has to be taken on the Worker that serves the
site before real traffic, with one of:

1. `npx wrangler dev --remote` against the real bindings, calling `/api/auth/signin` once and
   reading the CPU time in the response headers of the tail.
2. `npx wrangler tail` while one sign-in runs on the deployment, reading `cpuTime`.
3. The Workers dashboard's per-invocation CPU for the sign-in route after the first day.

If it is over 10 ms, the answer is not fewer iterations. The options are Workers Paid at $5 a
month, or moving the hash off the request path, and both are a decision for the owner.
