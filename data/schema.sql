-- SQLite staging contract for a future authorized dataset. No live data or rates included.
-- Every rule belongs to one jurisdiction, and a jurisdiction may only publish data whose
-- source release is marked redistributable.
PRAGMA foreign_keys=ON;
CREATE TABLE IF NOT EXISTS source_release (
  id TEXT PRIMARY KEY, publisher TEXT NOT NULL, source_url TEXT NOT NULL,
  jurisdiction TEXT NOT NULL CHECK(length(jurisdiction) = 2 AND jurisdiction = upper(jurisdiction) AND jurisdiction NOT GLOB '*[^A-Z]*'),
  title TEXT NOT NULL, attribution TEXT NOT NULL, licence TEXT NOT NULL, licence_url TEXT,
  as_of_date TEXT NOT NULL, schedule_effective_from TEXT NOT NULL,
  acquired_utc TEXT NOT NULL, checksum_sha256 TEXT,
  reuse_status TEXT NOT NULL CHECK(reuse_status IN ('unknown','internal-approved','redistributable')),
  source_type TEXT NOT NULL CHECK(source_type IN ('legal','lookup','statistics','synthetic'))
);
CREATE TABLE IF NOT EXISTS tariff_rule (
  id TEXT PRIMARY KEY, source_id TEXT NOT NULL REFERENCES source_release(id),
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
  legal_citation TEXT NOT NULL, supersedes_rule_id TEXT REFERENCES tariff_rule(id),
  approval_state TEXT NOT NULL CHECK(approval_state IN ('staged','approved','retired')),
  reviewed_by TEXT, reviewed_at TEXT,
  CHECK(approval_state != 'approved' OR (reviewed_by IS NOT NULL AND reviewed_at IS NOT NULL)),
  CHECK(method != 'ad_valorem' OR rate_bps IS NOT NULL),
  CHECK(method != 'per_unit' OR (amount_minor IS NOT NULL AND currency IS NOT NULL AND unit IS NOT NULL)),
  CHECK(method NOT IN ('compound','other') OR (raw_rate_text IS NOT NULL AND length(trim(raw_rate_text)) > 0)),
  CHECK(raw_rate_text IS NULL OR length(trim(raw_rate_text)) > 0),
  UNIQUE(source_id,jurisdiction,national_code,direction,regime,origin_scope,component,effective_from)
);
CREATE INDEX IF NOT EXISTS tariff_effective ON tariff_rule(jurisdiction,national_code,direction,regime,origin_scope,effective_from);

-- A rule may not claim a jurisdiction its source release does not cover.
CREATE TRIGGER IF NOT EXISTS tariff_rule_jurisdiction_guard
BEFORE INSERT ON tariff_rule
WHEN (SELECT jurisdiction FROM source_release WHERE id = NEW.source_id) IS NOT NEW.jurisdiction
BEGIN
  SELECT RAISE(ABORT, 'tariff_rule jurisdiction does not match its source_release');
END;

-- Only a redistributable release may be published, and only at approved state.
CREATE TRIGGER IF NOT EXISTS tariff_rule_redistribution_guard
BEFORE UPDATE OF approval_state ON tariff_rule
WHEN NEW.approval_state = 'approved'
  AND (SELECT reuse_status FROM source_release WHERE id = NEW.source_id) != 'redistributable'
BEGIN
  SELECT RAISE(ABORT, 'approval requires a redistributable source release');
END;

CREATE TABLE IF NOT EXISTS recorded_assessment (
  id TEXT PRIMARY KEY, computed_utc TEXT NOT NULL, engine_version TEXT NOT NULL,
  direction TEXT NOT NULL CHECK(direction IN ('import','export')), declaration_date TEXT NOT NULL,
  input_evidence_hash TEXT, fx_source_id TEXT REFERENCES source_release(id),
  audit_state TEXT NOT NULL CHECK(audit_state IN ('quoted','manual_review','reviewed','rejected')),
  provenance_json TEXT NOT NULL, result_json TEXT
);
CREATE TABLE IF NOT EXISTS assessment_rule (
  assessment_id TEXT NOT NULL REFERENCES recorded_assessment(id),
  rule_id TEXT NOT NULL REFERENCES tariff_rule(id),
  PRIMARY KEY(assessment_id,rule_id)
);
