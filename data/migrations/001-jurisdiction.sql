-- Migration 001: give every source release and every tariff rule a jurisdiction.
--
-- The pre-jurisdiction contract had one implicit country, so every existing row is
-- carried over as EG (Egypt). New release metadata that the old rows never recorded
-- (title, attribution, licence, schedule effective date) is filled with the publisher
-- name and a licence note that says plainly it still needs review. Nothing is dropped:
-- the row ids, effective dates, rates and approval states survive unchanged.
--
-- Run with scripts/migrate-jurisdiction.py, which applies this file only when the
-- jurisdiction column is missing, so running it twice is harmless.
PRAGMA foreign_keys=OFF;
BEGIN;

CREATE TABLE source_release_jurisdiction_migration (
  id TEXT PRIMARY KEY, publisher TEXT NOT NULL, source_url TEXT NOT NULL,
  jurisdiction TEXT NOT NULL CHECK(length(jurisdiction) = 2 AND jurisdiction = upper(jurisdiction) AND jurisdiction NOT GLOB '*[^A-Z]*'),
  title TEXT NOT NULL, attribution TEXT NOT NULL, licence TEXT NOT NULL, licence_url TEXT,
  as_of_date TEXT NOT NULL, schedule_effective_from TEXT NOT NULL,
  acquired_utc TEXT NOT NULL, checksum_sha256 TEXT,
  reuse_status TEXT NOT NULL CHECK(reuse_status IN ('unknown','internal-approved','redistributable')),
  source_type TEXT NOT NULL CHECK(source_type IN ('legal','lookup','statistics','synthetic'))
);

INSERT INTO source_release_jurisdiction_migration
  (id, publisher, source_url, jurisdiction, title, attribution, licence, licence_url,
   as_of_date, schedule_effective_from, acquired_utc, checksum_sha256, reuse_status, source_type)
SELECT id, publisher, source_url, 'EG', publisher || ' release of ' || as_of_date, publisher,
       'Migrated from the pre-jurisdiction contract. Licence not recorded: review before publication.',
       NULL, as_of_date, as_of_date, acquired_utc, checksum_sha256, reuse_status, source_type
FROM source_release;

CREATE TABLE tariff_rule_jurisdiction_migration (
  id TEXT PRIMARY KEY, source_id TEXT NOT NULL REFERENCES source_release_jurisdiction_migration(id),
  jurisdiction TEXT NOT NULL CHECK(length(jurisdiction) = 2 AND jurisdiction = upper(jurisdiction) AND jurisdiction NOT GLOB '*[^A-Z]*'),
  national_code TEXT NOT NULL CHECK(length(national_code) IN (6,8,10) AND national_code NOT GLOB '*[^0-9]*'),
  scheme_edition TEXT NOT NULL, label_ar TEXT, label_en TEXT,
  direction TEXT NOT NULL CHECK(direction IN ('import','export')),
  regime TEXT NOT NULL, origin_scope TEXT NOT NULL, origin_evidence_required INTEGER NOT NULL CHECK(origin_evidence_required IN (0,1)),
  component TEXT NOT NULL CHECK(component IN ('duty','vat','table_tax','fixed_charge','exemption')),
  method TEXT NOT NULL CHECK(method IN ('ad_valorem','per_unit','compound','exempt','manual','other')),
  rate_bps INTEGER CHECK(rate_bps >= 0), amount_minor INTEGER CHECK(amount_minor >= 0),
  currency TEXT, unit TEXT, valuation_base TEXT NOT NULL, eligibility_note TEXT,
  raw_rate_text TEXT,
  effective_from TEXT NOT NULL, effective_until TEXT CHECK(effective_until > effective_from),
  legal_citation TEXT NOT NULL, supersedes_rule_id TEXT REFERENCES tariff_rule_jurisdiction_migration(id),
  approval_state TEXT NOT NULL CHECK(approval_state IN ('staged','approved','retired')),
  reviewed_by TEXT, reviewed_at TEXT,
  CHECK(approval_state != 'approved' OR (reviewed_by IS NOT NULL AND reviewed_at IS NOT NULL)),
  CHECK(method != 'ad_valorem' OR rate_bps IS NOT NULL),
  CHECK(method != 'per_unit' OR (amount_minor IS NOT NULL AND currency IS NOT NULL AND unit IS NOT NULL)),
  CHECK(method NOT IN ('compound','other') OR (raw_rate_text IS NOT NULL AND length(trim(raw_rate_text)) > 0)),
  CHECK(raw_rate_text IS NULL OR length(trim(raw_rate_text)) > 0),
  UNIQUE(source_id,jurisdiction,national_code,direction,regime,origin_scope,component,effective_from)
);

INSERT INTO tariff_rule_jurisdiction_migration
  (id, source_id, jurisdiction, national_code, scheme_edition, label_ar, label_en, direction,
   regime, origin_scope, origin_evidence_required, component, method, rate_bps, amount_minor,
   currency, unit, valuation_base, eligibility_note, raw_rate_text, effective_from, effective_until,
   legal_citation, supersedes_rule_id, approval_state, reviewed_by, reviewed_at)
SELECT id, source_id, 'EG', national_code, scheme_edition, label_ar, label_en, direction,
       regime, origin_scope, origin_evidence_required, component, method, rate_bps, amount_minor,
       currency, unit, valuation_base, eligibility_note, NULL, effective_from, effective_until,
       legal_citation, supersedes_rule_id, approval_state, reviewed_by, reviewed_at
FROM tariff_rule;

DROP TABLE tariff_rule;
DROP TABLE source_release;
ALTER TABLE source_release_jurisdiction_migration RENAME TO source_release;
ALTER TABLE tariff_rule_jurisdiction_migration RENAME TO tariff_rule;

CREATE INDEX IF NOT EXISTS tariff_effective ON tariff_rule(jurisdiction,national_code,direction,regime,origin_scope,effective_from);

CREATE TRIGGER IF NOT EXISTS tariff_rule_jurisdiction_guard
BEFORE INSERT ON tariff_rule
WHEN (SELECT jurisdiction FROM source_release WHERE id = NEW.source_id) IS NOT NEW.jurisdiction
BEGIN
  SELECT RAISE(ABORT, 'tariff_rule jurisdiction does not match its source_release');
END;

CREATE TRIGGER IF NOT EXISTS tariff_rule_redistribution_guard
BEFORE UPDATE OF approval_state ON tariff_rule
WHEN NEW.approval_state = 'approved'
  AND (SELECT reuse_status FROM source_release WHERE id = NEW.source_id) != 'redistributable'
BEGIN
  SELECT RAISE(ABORT, 'approval requires a redistributable source release');
END;

COMMIT;
PRAGMA foreign_keys=ON;
