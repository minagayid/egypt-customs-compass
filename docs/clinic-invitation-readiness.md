# Before the first clinic invitation

The clinic sign-in is built and the invitations stay closed until this list passes. Every
line is something a person can check and sign, not a judgement call. Nothing here is
about how the site looks: it is about whether a real patient case can be handed to a real
clinician without anyone having to trust a promise.

Status as of 2026-12-18. `[x]` means done and evidenced in this repository, `[ ]` means
open. Nothing is marked done on the strength of a plan.

## 1. Reset, disable and succession

- [x] **Owner-run reset exists.** `scripts/clinic-reset.mjs` mints one link; `POST /api/homz/clinic/reset`
      redeems it. 32-byte token, SHA-256 hash stored, 30-minute expiry, single use, issuer and
      reason recorded, every other token for the account cancelled, every existing session
      signed out, no auto-login, POST only, rate limited per connection. Tests:
      `tests/clinic-reset.test.mjs` (13).
- [x] **No shared password, no public self-service reset.** There is no "forgot password"
      form and no shared login. Recovery is a link from the owner.
- [ ] **Disable an account** with one action, and prove a disabled account cannot sign in,
      cannot redeem a reset, and its live sessions stop. Today the account record has no
      `disabled` flag: this is the next thing to build.
- [ ] **Second admin** exists, so the clinic does not depend on one person's mailbox.
- [ ] **Audit read-back.** Audit lines are written (`reset.issue`, `reset.redeem`, sign-in,
      case open/close), but there is no screen or command that shows them to the owner yet.

## 2. Sessions

- [x] Sessions carry the account epoch, so a reset signs out every browser.
- [ ] **Idle timeout of 30-60 minutes.** The cookie is currently a flat 10 hours
      (`SESSION_HOURS` in `functions/api/homz/_lib.mjs`). The change is a last-seen stamp per
      session plus a 45-minute idle window, and it changes one sentence of the sign-in card,
      which needs Mina's approval before it is edited.
- [ ] **Revoke one session** from the owner side, without bumping the whole account.
- [ ] **Re-authentication for sensitive actions** (changing the account email or password,
      deleting cases).

## 3. Data and deletion

- [ ] **120-day deletion proven end to end**, including KV expirations and any backup or
      export that contains case data. A script that deletes on schedule is not proof; the
      proof is a case that was created 121 days ago and is gone.
- [ ] **Backup restore tested**, not just configured. Restore into a scratch namespace and
      read a case back.
- [ ] **Audit retention longer than case retention** (400 days against 120), stated in the
      privacy page.

## 4. Auth behaviour under test

- [x] **Token reuse** refused; **expiry** refused; **weak password** refused without
      consuming the link; **unknown token** refused with the same answer as a used one.
- [x] **No enumeration in the answer**: sign-in returns the same status and the same sentence
      for an unknown address and a wrong password (`bad_credentials`, 401), and reset returns
      the same answer for a used token, an expired one and one that never existed.
- [ ] **No enumeration in the timing**: `login.js` only hashes when an account was found, so an
      unknown address answers measurably faster than a wrong password. The fix is to hash
      against a fixed dummy salt when the account is missing, and to do the same on the reset
      route.
- [ ] **Wrong-email acceptance**: a reset link issued for one address must not set a password
      on another. The token record carries its own address and the endpoint never takes an
      address from the request, so this holds by construction; it still needs a test that
      says so.
- [ ] **Revoked invite** refused after the invite is revoked, with the invite route's own
      tests (the invite route is not built yet; it opens with the first invitation).
- [ ] **Rate limits** on sign-in, setup and reset, and a test that the limit is per
      connection and never locks an account.
- [ ] **Password hashing within the Workers Free CPU budget.** 100,000 PBKDF2-SHA-256
      iterations is the current cost. Measure it on a real Free-plan deployment; if it
      exceeds the limit, the fix is a cheaper KDF or an offload, never a weaker iteration
      count dressed up as a tuning decision.

## 5. Operations

- [ ] **Monitoring**: an alert when sign-in failures spike, when a reset is issued, and when
      the API returns 5xx.
- [ ] **Lockfile committed and a dependency audit gate** in CI, failing on a high advisory.
- [ ] **Rollback tested**: the previous deployment restored and a case read back from it.

## 6. The clinic's own paperwork

- [ ] **Intended use written down** and agreed with the first clinicians: what the review is,
      what it is not, and that it is not a diagnosis.
- [ ] **Synthetic data only** until that is signed, and the page says so.
- [ ] **Onboarding note** for a clinician: what the account is for, how to get a reset, who to
      call.
- [ ] **Support route** with a named person and a response time.
- [ ] **Terms and privacy** published, naming the 120-day case retention, the 400-day audit
      retention, and who can see a case.
- [ ] **Arabic RTL and accessibility pass**: keyboard-only sign-in and reset, focus visible,
      error text announced, 390px layout in both languages.

## Waves

Invitations open in waves, and each wave needs a go decision and a way back.

| Wave | Size | Go when | Rollback |
| --- | --- | --- | --- |
| 1 | 1-2 clinicians | Every box above is ticked or explicitly waived in writing by Mina | Revoke the invites, disable the accounts, redeploy the previous build |
| 2 | 3-5 | Wave 1 ran a full week with no auth incident and no case-data surprise | Same, plus a written note to the clinicians |
| 3 | 10-20 | Wave 2 clean, restore tested again, second admin in place | Same |

The server-side flag stays off between waves. Opening it is a deliberate act with a name
and a date against it, not a default.

## What is deliberately not built

- Public self-service password reset. Revisit at 10-20 clinicians, when the owner-run route
  stops scaling. The reason it is not built now is that a public reset is an unauthenticated
  endpoint that mints credentials, and there is no second factor to lean on.
- A shared clinic password. It would make every case attributable to nobody.
- A self-service signup. Every account is minted by the owner.
