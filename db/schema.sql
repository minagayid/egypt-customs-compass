PRAGMA foreign_keys = ON;

CREATE TABLE parties (
    id TEXT PRIMARY KEY,
    display_name TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('trader', 'examiner', 'ministry')),
    UNIQUE (id, role)
) STRICT;

CREATE TABLE tariff_sources (
    id INTEGER PRIMARY KEY,
    publisher TEXT NOT NULL,
    jurisdiction TEXT NOT NULL DEFAULT 'EG' CHECK (length(jurisdiction) = 2),
    title TEXT NOT NULL,
    url TEXT,
    retrieved_on TEXT,
    dataset_kind TEXT NOT NULL CHECK (dataset_kind IN ('demo', 'historical', 'verified'))
) STRICT;

CREATE TABLE tariff_lines (
    id INTEGER PRIMARY KEY,
    source_id INTEGER NOT NULL REFERENCES tariff_sources (id),
    hs_code TEXT NOT NULL CHECK (length(hs_code) BETWEEN 6 AND 12 AND hs_code NOT GLOB '*[^0-9]*'),
    description_ar TEXT NOT NULL,
    description_en TEXT,
    valid_from TEXT,
    valid_until TEXT,
    duty_basis_points INTEGER CHECK (duty_basis_points >= 0),
    vat_basis_points INTEGER CHECK (vat_basis_points >= 0),
    notes TEXT,
    CHECK (valid_until IS NULL OR valid_from IS NOT NULL AND valid_until >= valid_from)
) STRICT;

CREATE INDEX tariff_lines_by_code ON tariff_lines (hs_code, valid_from);

CREATE TABLE declarations (
    id TEXT PRIMARY KEY,
    trader_id TEXT NOT NULL,
    trader_role TEXT NOT NULL DEFAULT 'trader' CHECK (trader_role = 'trader'),
    examiner_id TEXT,
    examiner_role TEXT NOT NULL DEFAULT 'examiner' CHECK (examiner_role = 'examiner'),
    direction TEXT NOT NULL CHECK (direction IN ('import', 'export')),
    status TEXT NOT NULL CHECK (status IN ('pending_review', 'changes_requested', 'rejected', 'awaiting_payment', 'paid', 'released')),
    port TEXT,
    external_reference TEXT,
    review_note TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL CHECK (updated_at >= created_at),
    FOREIGN KEY (trader_id, trader_role) REFERENCES parties (id, role),
    FOREIGN KEY (examiner_id, examiner_role) REFERENCES parties (id, role)
) STRICT;

CREATE INDEX declarations_review_queue ON declarations (status, examiner_id, created_at);
CREATE INDEX declarations_trade_summary ON declarations (direction, port, created_at);

CREATE TABLE declaration_items (
    id INTEGER PRIMARY KEY,
    declaration_id TEXT NOT NULL REFERENCES declarations (id),
    hs_code TEXT CHECK (length(hs_code) BETWEEN 6 AND 12 AND hs_code NOT GLOB '*[^0-9]*'),
    description TEXT NOT NULL,
    origin_country TEXT NOT NULL,
    quantity REAL NOT NULL CHECK (quantity > 0),
    invoice_piastres INTEGER NOT NULL CHECK (invoice_piastres > 0),
    freight_piastres INTEGER NOT NULL DEFAULT 0 CHECK (freight_piastres >= 0),
    insurance_piastres INTEGER NOT NULL DEFAULT 0 CHECK (insurance_piastres >= 0)
) STRICT;

CREATE INDEX declaration_items_by_declaration ON declaration_items (declaration_id);

CREATE TABLE declaration_documents (
    id INTEGER PRIMARY KEY,
    declaration_id TEXT NOT NULL REFERENCES declarations (id),
    display_name TEXT NOT NULL,
    storage_reference TEXT,
    submitted_at TEXT NOT NULL
) STRICT;

CREATE TABLE assessments (
    id INTEGER PRIMARY KEY,
    declaration_id TEXT NOT NULL REFERENCES declarations (id),
    tariff_line_id INTEGER REFERENCES tariff_lines (id),
    revision INTEGER NOT NULL CHECK (revision > 0),
    assessment_kind TEXT NOT NULL CHECK (assessment_kind IN ('tariff_demo', 'manual_demo', 'unresolved')),
    customs_value_piastres INTEGER NOT NULL CHECK (customs_value_piastres >= 0),
    duty_piastres INTEGER CHECK (duty_piastres >= 0),
    vat_piastres INTEGER CHECK (vat_piastres >= 0),
    total_piastres INTEGER CHECK (total_piastres >= 0),
    rationale TEXT,
    assessed_at TEXT NOT NULL,
    UNIQUE (declaration_id, revision),
    UNIQUE (id, declaration_id, total_piastres),
    CHECK (
        assessment_kind = 'tariff_demo' AND tariff_line_id IS NOT NULL
            AND duty_piastres IS NOT NULL AND vat_piastres IS NOT NULL
            AND total_piastres IS NOT NULL AND total_piastres = duty_piastres + vat_piastres
        OR assessment_kind = 'manual_demo' AND total_piastres IS NOT NULL
            AND duty_piastres IS NULL AND vat_piastres IS NULL AND length(trim(coalesce(rationale, ''))) > 0
        OR assessment_kind = 'unresolved' AND total_piastres IS NULL
            AND duty_piastres IS NULL AND vat_piastres IS NULL
    )
) STRICT;

CREATE TABLE payments (
    reference TEXT PRIMARY KEY,
    declaration_id TEXT NOT NULL UNIQUE,
    assessment_id INTEGER NOT NULL,
    amount_piastres INTEGER NOT NULL CHECK (amount_piastres >= 0),
    mode TEXT NOT NULL DEFAULT 'simulation' CHECK (mode = 'simulation'),
    paid_at TEXT NOT NULL,
    FOREIGN KEY (assessment_id, declaration_id, amount_piastres)
        REFERENCES assessments (id, declaration_id, total_piastres)
) STRICT;

CREATE TABLE declaration_events (
    id INTEGER PRIMARY KEY,
    declaration_id TEXT NOT NULL REFERENCES declarations (id),
    actor_id TEXT NOT NULL,
    actor_role TEXT NOT NULL,
    action TEXT NOT NULL,
    note TEXT,
    occurred_at TEXT NOT NULL,
    FOREIGN KEY (actor_id, actor_role) REFERENCES parties (id, role),
    CHECK (actor_role = 'trader' AND action IN ('submit', 'resubmit', 'pay')
        OR actor_role = 'examiner' AND action IN ('approve', 'request_changes', 'reject', 'release')),
    CHECK (action NOT IN ('request_changes', 'reject') OR length(trim(coalesce(note, ''))) > 0)
) STRICT;

CREATE INDEX declaration_event_history ON declaration_events (declaration_id, occurred_at, id);
