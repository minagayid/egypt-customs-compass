-- Atlas accounts, site roles and provider links.
--
-- These three live in D1 because they need the one thing KV cannot give: a uniqueness rule the
-- store enforces. "This address already has an account" was a read followed by a write, so two
-- presses of the button could both pass the read and leave two accounts with one address. Here
-- the second INSERT fails, and the route turns that failure into the plain answer.
--
-- Sessions, usage events, password-reset tokens and pending Google links stay in KV: they have a
-- TTL and are never queried, which is what KV is good at.

CREATE TABLE IF NOT EXISTS users (
  id          TEXT PRIMARY KEY,
  email       TEXT NOT NULL,
  email_hash  TEXT NOT NULL UNIQUE,   -- sha256 of the normalised address; the uniqueness rule
  name        TEXT,
  org         TEXT,
  salt        TEXT,
  iterations  INTEGER,
  hash        TEXT,                   -- null on an account that only ever signed in with Google
  epoch       INTEGER NOT NULL DEFAULT 0,
  created_at  TEXT NOT NULL,
  verified_at TEXT,
  reset_at    TEXT
);

-- A role, only where a role means something: DentaLoop's clinic or lab, HomzDoctor's patient,
-- doctor or reviewer. This is not a door. Being signed in is being in; the row says which side of
-- the site the person is on and, for a clinician, whether the licence has been checked. On the
-- four sites with one role there is no row at all.
CREATE TABLE IF NOT EXISTS site_roles (
  tenant          TEXT NOT NULL,
  user_id         TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role            TEXT NOT NULL,
  status          TEXT NOT NULL DEFAULT 'active',
  licence_no      TEXT,
  licence_country TEXT,
  verified_at     TEXT,
  verified_by     TEXT,
  first_used_at   TEXT NOT NULL,
  PRIMARY KEY (tenant, user_id)       -- one role per account per site, enforced
);

CREATE INDEX IF NOT EXISTS site_roles_by_user ON site_roles(user_id);

CREATE TABLE IF NOT EXISTS provider_links (
  provider   TEXT NOT NULL,           -- 'firebase'
  project_id TEXT NOT NULL,           -- the Firebase project the identity belongs to
  subject    TEXT NOT NULL,           -- the provider's own stable id for the person
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  email      TEXT,                    -- the Google address at the time it was linked, for display
  linked_at  TEXT NOT NULL,
  PRIMARY KEY (provider, project_id, subject)
);

-- Every KV key that belongs to an account, so deleting an account is a lookup rather than a scan.
-- KV has no query and the account id lives inside the value, so without this table a delete has to
-- list the whole namespace - which is what took KV List operations to 747 of the 1,000 free daily
-- allowance on 25 Dec. One row per key, written where the key is written, costing a D1 write
-- (100,000 a day) instead of a KV list.
CREATE TABLE IF NOT EXISTS account_keys (
  user_id    TEXT NOT NULL,
  key        TEXT NOT NULL,
  kind       TEXT NOT NULL,           -- session, event, reset, linkpending
  created_at TEXT NOT NULL,
  PRIMARY KEY (user_id, key)
);

CREATE INDEX IF NOT EXISTS account_keys_by_kind ON account_keys(kind);

-- Sessions and reset tokens live here rather than in KV, because both need an operation KV cannot
-- do: a conditional write that says whether it was the one that won. KV is eventually consistent,
-- so a refresh in flight could undo a logout, and two redemptions of one reset token could both
-- succeed. Here a single UPDATE ... WHERE revoked_at IS NULL reports how many rows it changed, and
-- that number is the answer.
CREATE TABLE IF NOT EXISTS sessions (
  sid_hash   TEXT PRIMARY KEY,        -- sha256 of the session id; the id itself is only in the cookie
  tenant     TEXT NOT NULL,
  user_id    TEXT NOT NULL,
  epoch      INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  last_seen  TEXT NOT NULL,
  revoked_at TEXT,
  expires_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS sessions_by_user ON sessions(user_id);

CREATE TABLE IF NOT EXISTS reset_tokens (
  token_hash TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL,
  email      TEXT NOT NULL,
  issued_by  TEXT,
  reason     TEXT,
  issued_at  TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  used_at    TEXT
);

CREATE INDEX IF NOT EXISTS reset_tokens_by_user ON reset_tokens(user_id);

-- A one-use challenge that proves an address belongs to the person who signed up. The record and
-- the claim are here, not in KV, for the same reason as reset tokens: exactly one use, enforced by
-- a conditional write. Sending the message is a separate, switchable step - the site has no sender
-- yet, and this table is what makes adding one a switch rather than a build.
CREATE TABLE IF NOT EXISTS email_challenges (
  token_hash TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL,
  email      TEXT NOT NULL,
  purpose    TEXT NOT NULL DEFAULT 'verify',
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  used_at    TEXT
);

CREATE INDEX IF NOT EXISTS email_challenges_by_user ON email_challenges(user_id);

/* Attempt counters for the routes a person can guess at: sign-in, reset, verification. One row per
 * key per fixed window, and the key is a salted hash of the client address, the route and the
 * tenant - never the address being tried. Limiting by the address would make the limiter an
 * account-existence oracle (one address throttles, another does not) and would let anyone lock a
 * person out by failing their address on purpose. The window is part of the primary key, so the
 * counters of a spent window age out rather than needing to be reset, and the sweep deletes them
 * with the other expired rows. */
/* APPLYING THIS FILE IS AN OWNER STEP, AND auth_limits IS WHY.
 *
 * On 26 December the limiter shipped without this table in the live database. Every sign-in, reset
 * and verification ran the INSERT below, the statement threw, and the route answered 500 - for
 * everyone, including a correct password - because the error reached the catch-all. The schema was
 * in the repository and nothing checked that the database had it.
 *
 * Before the limiter runs in production, apply this file to the accounts database. The deployment
 * binds it as ATLAS_ACCOUNTS_DB; the D1 API calls it atlas-accounts, id
 * f17a4cde-dbc7-4b70-af40-2a3b998fccc1. It is the only database this file touches - the six
 * per-tenant databases are not involved and must not be listed in this step:
 *
 *   npx wrangler d1 execute atlas-accounts --remote --file db/atlas-accounts.sql
 *
 * Then confirm the table is there before the deploy that uses it:
 *
 *   npx wrangler d1 execute atlas-accounts --remote --command "SELECT name FROM sqlite_master WHERE name='auth_limits'"
 *
 * A lane does not run this against production; the owner does. The limiter now fails open if the
 * table is missing, so a repeat of that day refuses nobody - but it also stops limiting, silently,
 * which is why the check above is part of shipping it rather than an optional extra. */
CREATE TABLE IF NOT EXISTS auth_limits (
  key_hash     TEXT NOT NULL,
  window_start TEXT NOT NULL,
  count        INTEGER NOT NULL,
  PRIMARY KEY (key_hash, window_start)
);

CREATE INDEX IF NOT EXISTS auth_limits_by_window ON auth_limits(window_start);
