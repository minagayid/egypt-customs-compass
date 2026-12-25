-- DentaLoop two-sided flow: the schema, on paper.
--
-- This file is NOT applied to anything. There is no D1 database in the deployment today; cases
-- live in KV (functions/api/dentaloop/case.js) and will keep living there until this is built.
-- It is here so the shape is reviewable before anyone writes it twice.
--
-- Two decisions are deliberately open and are NOT settled here:
--   1. Re-assignment after a lab has accepted. The schema supports it (assignments.active); the
--      product question is Mina's.
--   2. Retention. cases.retention_until stays NULL until he answers. Today's enforced period is
--      CASE_TTL_SECONDS (400 days) in the KV route; nothing here changes that.
--
-- The access decision is not in this file and not in a second function: every route loads the facts
-- and hands them to the one pure decision function (lib/atlas-production/homz-case-access.mjs,
-- mayReadCase). The id-driven entry point the lab side wants - mayAccessCase(accountId, caseId,
-- intent) - is expected to be a thin loader that gathers membership, assignment and version scope
-- and calls that function, so a missing fact is a refusal rather than a default.

-- A clinic is an organisation, not a person: staff come and go, the cases stay.
CREATE TABLE clinics (
  id           TEXT PRIMARY KEY,          -- cl-<ulid>
  name         TEXT NOT NULL,
  country      TEXT,
  created_at   TEXT NOT NULL
);

-- A lab is an organisation. Same reason, plus: a lab with three technicians needs three logins
-- and one inbox.
CREATE TABLE labs (
  id           TEXT PRIMARY KEY,          -- lab-<ulid>
  name         TEXT NOT NULL,
  country      TEXT,
  city         TEXT,
  address      TEXT,
  lat          REAL, lon REAL,
  directory_id TEXT,                      -- id in data/dentaloop/lab-picker.json, NULL when typed by hand
  status       TEXT NOT NULL DEFAULT 'active',   -- active | suspended
  created_at   TEXT NOT NULL
);

-- Membership is the join between an Atlas account and an organisation. The role is on the
-- membership, not on the account. The account's clinic/lab signup attribute stays a label nobody
-- reads.
CREATE TABLE memberships (
  account_id   TEXT NOT NULL,
  org_type     TEXT NOT NULL,             -- clinic | lab
  org_id       TEXT NOT NULL,
  member_role  TEXT NOT NULL,             -- owner | staff | technician
  created_at   TEXT NOT NULL,
  PRIMARY KEY (account_id, org_id)
);
CREATE INDEX idx_memberships_org ON memberships(org_id, org_type);

CREATE TABLE cases (
  id            TEXT PRIMARY KEY,         -- DL-XXXXXX as today, server-checked for uniqueness
  clinic_id     TEXT NOT NULL REFERENCES clinics(id),
  created_by    TEXT NOT NULL,            -- account_id
  status        TEXT NOT NULL DEFAULT 'draft',
                                          -- draft | sent | accepted | declined | in_production | returned | closed
  order_json    TEXT NOT NULL,            -- the order object exactly as lab-order.js builds it today
  version       INTEGER NOT NULL DEFAULT 1,
  retention_until TEXT,                   -- NULL until the retention question is answered
  created_at    TEXT NOT NULL,
  updated_at    TEXT NOT NULL
);
CREATE INDEX idx_cases_clinic ON cases(clinic_id, created_at DESC);

-- Assignment is its own record, not a column on the case: it answers which case, which lab, when,
-- by whom, and it survives a re-assignment.
CREATE TABLE assignments (
  id           TEXT PRIMARY KEY,
  case_id      TEXT NOT NULL REFERENCES cases(id),
  lab_id       TEXT NOT NULL REFERENCES labs(id),
  assigned_by  TEXT NOT NULL,
  assigned_at  TEXT NOT NULL,
  accepted_at  TEXT,
  declined_at  TEXT,
  decline_reason TEXT,
  active       INTEGER NOT NULL DEFAULT 1
);
-- One active assignment per case, enforced by the database rather than by every route agreeing.
CREATE UNIQUE INDEX idx_one_active_assignment ON assignments(case_id) WHERE active = 1;
CREATE INDEX idx_assignments_lab ON assignments(lab_id, active);

-- Files move both ways. direction says which way and is derived from the caller's membership, never
-- from the body; order_version ties a return to the version it answers.
CREATE TABLE case_files (
  id            TEXT PRIMARY KEY,
  case_id       TEXT NOT NULL REFERENCES cases(id),
  order_version INTEGER NOT NULL,
  direction     TEXT NOT NULL,            -- clinic_to_lab | lab_to_clinic
  kind          TEXT NOT NULL,            -- scan | photo | design_stl | design_report | invoice
  uploaded_by   TEXT NOT NULL,
  filename      TEXT,
  bytes         INTEGER,
  sha256        TEXT,
  storage_key   TEXT NOT NULL,            -- R2 key
  created_at    TEXT NOT NULL
);
CREATE INDEX idx_files_case ON case_files(case_id, order_version);

CREATE TABLE case_events (
  id         TEXT PRIMARY KEY,
  case_id    TEXT NOT NULL REFERENCES cases(id),
  actor      TEXT NOT NULL,
  action     TEXT NOT NULL,               -- created | sent | assigned | accepted | declined | file_in | file_out | amended | closed
  detail_json TEXT,
  created_at TEXT NOT NULL
);

-- Scale, written where the next person will meet it: KV is right for the pilot and wrong for many
-- clinics. The access decision survives the move to D1 untouched; the move itself is a project.
