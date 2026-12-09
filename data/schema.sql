-- SQLite staging contract for a future authorized dataset. No live data or rates included.
PRAGMA foreign_keys=ON;
CREATE TABLE IF NOT EXISTS source_release (
  id TEXT PRIMARY KEY, publisher TEXT NOT NULL, source_url TEXT NOT NULL,
  as_of_date TEXT NOT NULL, acquired_utc TEXT NOT NULL, checksum_sha256 TEXT,
  reuse_status TEXT NOT NULL CHECK(reuse_status IN ('unknown','internal-approved','redistributable')),
  source_type TEXT NOT NULL CHECK(source_type IN ('legal','lookup','statistics','synthetic'))
);
CREATE TABLE IF NOT EXISTS tariff_rule (
  id TEXT PRIMARY KEY, source_id TEXT NOT NULL REFERENCES source_release(id),
  national_code TEXT NOT NULL CHECK(length(national_code) IN (6,8,10) AND national_code NOT GLOB '*[^0-9]*'),
  scheme_edition TEXT NOT NULL, label_ar TEXT NOT NULL, label_en TEXT,
  direction TEXT NOT NULL CHECK(direction IN ('import','export')),
  regime TEXT NOT NULL, origin_scope TEXT NOT NULL, origin_evidence_required INTEGER NOT NULL CHECK(origin_evidence_required IN (0,1)),
  component TEXT NOT NULL CHECK(component IN ('duty','vat','table_tax','fixed_charge','exemption')),
  method TEXT NOT NULL CHECK(method IN ('ad_valorem','per_unit','exempt','manual')),
  rate_bps INTEGER CHECK(rate_bps >= 0), amount_minor INTEGER CHECK(amount_minor >= 0),
  currency TEXT, unit TEXT, valuation_base TEXT NOT NULL, eligibility_note TEXT,
  effective_from TEXT NOT NULL, effective_until TEXT CHECK(effective_until > effective_from),
  legal_citation TEXT NOT NULL, supersedes_rule_id TEXT REFERENCES tariff_rule(id),
  approval_state TEXT NOT NULL CHECK(approval_state IN ('staged','approved','retired')),
  reviewed_by TEXT, reviewed_at TEXT,
  CHECK(approval_state != 'approved' OR (reviewed_by IS NOT NULL AND reviewed_at IS NOT NULL)),
  CHECK(method != 'ad_valorem' OR rate_bps IS NOT NULL),
  CHECK(method != 'per_unit' OR (amount_minor IS NOT NULL AND currency IS NOT NULL AND unit IS NOT NULL)),
  UNIQUE(source_id,national_code,direction,regime,origin_scope,component,effective_from)
);
CREATE INDEX IF NOT EXISTS tariff_effective ON tariff_rule(national_code,direction,regime,origin_scope,effective_from);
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
