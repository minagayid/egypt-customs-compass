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
- `site_roles` — `(tenant, user_id) -> role, status, licence fields`, **only on the sites that
  have roles**: DentaLoop's clinic or lab, HomzDoctor's patient, clinic, doctor or reviewer,
  Customs' importer, exporter, broker or inspector, Innovator's inventor or researcher. This is not
  a door. Being signed in is being in; on GenoPedia and ProCAD there is no row at all, and nothing
  asks for one, because those two have one kind of user today.

The list of roles lives in one table, `lib/atlas-roles.mjs`, and sign-up, the role route and the
desk route all read it. Adding a role in one place and forgetting another is what the table exists
to stop.

A role is chosen by the person, on the account page, and it changes from there:
`POST /api/auth/role` with the session for that site. `SELF_SERVICE_ROLES` is that table's `self`
list. A reviewer is never on it: a role that decides who may make a clinical output count is
appointed by the owner, and the route refuses to overwrite an appointment (`role_appointed`).
Choosing doctor requires a licence and lands the account unverified (`invited`) until the owner
checks it.

Sign-up still asks for a side on only two sites (`SIGNUP_ROLES`: DentaLoop, HomzDoctor). Everywhere
else the side is chosen after the account exists, so adding a role never changes what a site's
sign-up form demands or refuses, and an account that has not chosen one has no role row and no desk.

## The desk

`GET /api/auth/desk?tenant=<id>&lang=en|ar` answers with the role's work: a title, one line, two or
three jobs with the address each one acts at, and the one line saying what the role does not do. The
page renders what the server returns and holds no role of its own, so:

- a signed-out visitor gets `signed_in: false` and no desk;
- a signed-in account with no role on that site gets `role: null` and no desk, and the read writes
  nothing - a page load never hands out a role;
- a site with one kind of user gets no desk at all;
- a role the site has no desk written for yet gets `desk: null`, which is the truthful answer.

The desk is English and Arabic only, like the intake and clinician screens, and renders on English
and Arabic pages. The other six languages are deliberately unchanged: sixteen role names written
into eight languages in one night would be coverage on paper and bad translation in practice.

HomzDoctor's clinic role is additive. The clinician page is still granted by the owner per address
(`HOMZ_CLINIC_GRANTS`), and holding the clinic role does not open it: the role records who is
filing and gives that account its own desk, and the desk says so.

In KV, because each has a lifetime and is never queried: (sessions and reset tokens moved to D1 - see below)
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

The cost is the thing that went wrong, so it is written down with the fix. The first version swept
the namespace - one KV list per prefix, plus a page per thousand keys - and on 25 Dec KV List
operations reached 747 of the 1,000 free daily allowance. KV has no query and the account id lives
inside the value, so a scan was the only way to find an account's keys *before* the index existed.

Now every KV key that belongs to an account has a row in `account_keys` (`user_id, key, kind`),
written where the key is written: a session, an event, a reset token, a pending Google link. A
delete is one query and a delete per key. Measured by `tests/atlas-kv-list-budget.test.mjs`:

| Path | KV list calls before | after |
| --- | --- | --- |
| Delete one account | 5 (one per prefix, more per 1,000 keys) | 0 |
| Count a site (`tenantCounts`) | 1 per 1,000 events, every call | 0 |
| Redeem a reset (cancel other tokens) | 1 per 1,000 reset keys | 0 |

The audit's three findings in this path are fixed and have tests (`tests/atlas-delete-audit.test.mjs`):
the KV mirror of the account - its `user:`, `email:`, `idp:` and `member:` keys - is deleted first, so
a deleted account cannot come back through the read-both fallback; a pending Google intent is matched
by account rather than by tenant, so a deletion cannot cancel somebody else's sign-in; and the six
session cookies are emitted as six `Set-Cookie` headers, because one header with commas is one cookie
with a strange name and the other five sessions would survive.

An account created before the index has no rows, so that one account falls back to the sweep and
the answer says `swept: true`. The fallback disappears as the old accounts do.

What still lists, once per request, is the applications' own data: the HomzDoctor case and image
listings and the DentaLoop queues. Those are reads a page asks for, not account bookkeeping, and
they are the next thing to move if the allowance gets close again.

## Sessions and reset tokens are rows, because a race is not a corner case

A session and a reset token both need one operation KV cannot do: a conditional write that says
whether *this* call was the one that changed anything. KV is eventually consistent, so a refresh in
flight could write `last_seen` over a logout, and two redemptions of one reset link could both read
an unused token and both succeed.

- `sessions(sid_hash, tenant, user_id, epoch, created_at, last_seen, revoked_at, expires_at)`. The
  cookie carries the id; the table carries its sha256. The renewal is
  `UPDATE sessions SET last_seen = ? WHERE sid_hash = ? AND revoked_at IS NULL`, and a row count of
  zero means the session was revoked while the request was in flight - the request is treated as
  signed out rather than renewing it. Sign-out is the same shape, and a second sign-out reports
  false instead of reviving anything.
- `reset_tokens(token_hash, user_id, email, issued_at, expires_at, used_at)`. Redeeming is
  `UPDATE ... SET used_at = ? WHERE token_hash = ? AND used_at IS NULL AND expires_at > ?`: exactly
  one caller changes a row, and the others are told the link cannot be used. Redeeming also spends
  every other outstanding link for the account in one statement.

A session issued before this table existed is promoted into it on first use, so the deploy does not
sign everyone out. The tests that hold this are `tests/auth-session-idle.test.mjs` (a refresh cannot
bring back a revoked session) and `tests/atlas-auth-atomicity.test.mjs` (two redemptions, one
winner; replay refused; an expired link reported as expired).

With both in D1, the account code has two KV lists left, and both are fallbacks for accounts that
predate the migration: the empty-store check and the legacy delete sweep.

## Confirming an address

A new password account is created with `verified_at` null, and the site has no mail transport - so
the honest state is "signed in, address unconfirmed", and the account page says exactly that rather
than promising a message.

Everything around the sender is built: `email_challenges(token_hash, user_id, email, purpose,
created_at, expires_at, used_at)`, `POST /api/auth/verify-email` claiming the token with one
conditional write, a 24-hour expiry, and `functions/api/auth/_sender.mjs` as the single switch. With
`ATLAS_MAIL_SENDER` unbound the answer to a signup is `verification: "not_sent"`; bind a transport
whose `send({to, subject, text})` resolves and the same signup sends one link that works once.
`tests/atlas-email-verification.test.mjs` drives both states with a fake sender, so turning the real
one on is a binding, not a build.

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
