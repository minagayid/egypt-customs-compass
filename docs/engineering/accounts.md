# Atlas accounts

One account, a membership per site, a session per site. Read this before adding a field.

## What the store holds, and what it cannot hold

- `user:<id>` — `{id, email, name, org, salt, iterations, hash, epoch, created_at, verified_at}`
- `email:<sha256(email)>` — the lookup key, so a copy of the namespace is not a list of addresses
- `member:<tenant>:<user_id>` — one per site joined, with `joined_at`
- `session:<tenant>:<sid>` — `{user_id, tenant, created_at, last_seen, revoked_at}`, 30-day TTL
- `event:<tenant>:<iso>:<id>` — `{tenant, kind, user_id, org, at}`, 400-day TTL

`kind` is checked against a fixed list per site. There is no free-text field anywhere, so
nothing a person types can reach the store. A test posts "patient has a fever" as a kind and
expects 400. If a change needs a field that could hold a patient record, a scan, a symptom or
a test result, it does not belong here and the change is wrong.

## The first ceiling a real launch hits: KV writes

The Free plan allows **1,000 writes a day to different keys**. One account action costs:

| Action | Writes |
| --- | --- |
| Sign in | 1 (the session record) |
| First sign in to a new site | 2 (the session and the membership) |
| Each usage event | 1 |

So with people doing ten things per session, one session is 1 sign-in + 10 events = **11
writes**, and 1,000 a day is about **90 active people a day**. That is the number. It is not
storage and it is not reads:

- Reads: 100,000 a day. A page load costs two or three. Not the limit.
- Storage: 1 GB. A user record is about 300 bytes and an event about 120, so 1,000 events a
  day for the 400-day retention is roughly 48 MB. Not the limit.

When the write ceiling gets close, in order of preference: batch the events for a session into
one write, then move the events to D1 (Free: 100,000 rows written a day, 5 GB), which is where
they want to be anyway for a query a person can read.

## The registration switch

Public registration is closed unless `ATLAS_SIGNUP` is `on`. One variable decides, and three
things read it: `POST /api/auth/signup` refuses with `403 signup_closed`, `GET /api/auth/setup`
reports `{signup:false}`, and the account page ships with the create-account tab and the
"create one" line hidden, opening them only when setup says so. A visitor with no JavaScript
sees a sign-in form and nothing else, and the server refuses regardless.

Sign-in is not gated: an account the owner created keeps working with the switch closed. To
create one while it is closed, run `scripts/account-create.mjs`, which prints the two records
to write and never prints the password.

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
