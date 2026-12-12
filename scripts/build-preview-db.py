"""Build an offline SQLite prototype with separately keyed reference datasets."""

import argparse
import csv
import json
import sqlite3
from pathlib import Path
from tempfile import TemporaryDirectory

ROOT = Path(__file__).resolve().parents[1]

REFERENCE_SCHEMA = """
CREATE TABLE historical_tariff_reference (
    code TEXT NOT NULL,
    label_ar TEXT,
    label_en TEXT,
    duty_type TEXT NOT NULL,
    duty_rate_percent REAL,
    source_url TEXT NOT NULL,
    source_page INTEGER NOT NULL CHECK(source_page > 0),
    effective_from TEXT NOT NULL,
    PRIMARY KEY (source_url, code, source_page)
);
CREATE TABLE national_trade_context (
    fiscal_year TEXT PRIMARY KEY,
    imports_usd_million INTEGER NOT NULL CHECK(imports_usd_million >= 0),
    exports_usd_million INTEGER NOT NULL CHECK(exports_usd_million >= 0),
    source_url TEXT NOT NULL,
    source_table TEXT NOT NULL
);
CREATE TABLE unreviewed_tariff_candidate (
    code_candidate TEXT NOT NULL,
    chapter_candidate TEXT NOT NULL,
    source_page INTEGER NOT NULL CHECK(source_page BETWEEN 1 AND 485),
    source_line INTEGER NOT NULL CHECK(source_line > 0),
    left_cell_candidate TEXT,
    source_url TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'needs_review' CHECK(status = 'needs_review'),
    PRIMARY KEY (code_candidate, source_page, source_line)
);
CREATE INDEX unreviewed_candidate_chapter ON unreviewed_tariff_candidate (chapter_candidate);
"""


def load_json(name):
    return json.loads((ROOT / "data" / name).read_text(encoding="utf-8"))


def import_candidates(db, path, source_url):
    with path.open(encoding="utf-8", newline="") as stream:
        candidates = list(csv.DictReader(stream))
    if any(row["status"] != "needs_review" for row in candidates):
        raise ValueError("Expected a needs_review historical staging worksheet")
    db.executemany(
        """INSERT INTO unreviewed_tariff_candidate
           (code_candidate, chapter_candidate, source_page, source_line, left_cell_candidate, source_url)
           VALUES (?, ?, ?, ?, ?, ?)""",
        (
            (
                row["code_candidate"], row["chapter_candidate"], int(row["pdf_page"]),
                int(row["line_on_page"]), row["left_cell_candidate"] or None, source_url,
            )
            for row in candidates
        ),
    )
    return len(candidates)


def build(output, candidates=None):
    demo = load_json("demo-tariffs.json")
    baseline = load_json("historical-rates-2022.json")
    histories = [baseline, load_json("historical-rates-2023.json")]
    trade = load_json("trade-context.json")
    output = output.resolve()
    output.parent.mkdir(parents=True, exist_ok=True)
    candidate_count = 0
    with TemporaryDirectory(dir=output.parent) as temp:
        staged = Path(temp) / output.name
        with sqlite3.connect(staged) as db:
            for schema in ("data/schema.sql", "db/schema.sql"):
                db.executescript((ROOT / schema).read_text(encoding="utf-8"))
            db.executescript(REFERENCE_SCHEMA)
            source_id = db.execute(
                "INSERT INTO tariff_sources (publisher, title, dataset_kind) VALUES (?, ?, ?)",
                ("Egypt Customs Compass", "Illustrative rates for the prototype", "demo"),
            ).lastrowid
            db.executemany(
                """INSERT INTO tariff_lines
                   (source_id, hs_code, description_ar, duty_basis_points, vat_basis_points)
                   VALUES (?, ?, ?, ?, ?)""",
                (
                    (source_id, row["code"], row["label"], row["dutyRate"] * 100, row["vatRate"] * 100)
                    for row in demo
                ),
            )
            db.executemany(
                "INSERT INTO historical_tariff_reference VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
                (
                    (
                        row["code"], row["labelAr"], row["labelEn"], row["dutyType"],
                        row["dutyRate"], history["source"]["url"], row["sourcePage"],
                        history["source"]["effectiveFrom"],
                    )
                    for history in histories for row in history["rows"]
                ),
            )
            db.executemany(
                "INSERT INTO national_trade_context VALUES (?, ?, ?, ?, ?)",
                (
                    (row["year"], row["imports"], row["exports"], trade["sourceUrl"], trade["table"])
                    for row in trade["rows"]
                ),
            )
            if candidates:
                candidate_count = import_candidates(db, candidates, baseline["source"]["url"])
            if db.execute("PRAGMA foreign_key_check").fetchone():
                raise RuntimeError("Foreign key validation failed")
            if db.execute("PRAGMA integrity_check").fetchone() != ("ok",):
                raise RuntimeError("Database integrity validation failed")
        staged.replace(output)
    return len(demo), sum(len(history["rows"]) for history in histories), len(trade["rows"]), candidate_count


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path, help="Destination SQLite file")
    parser.add_argument("--historical-candidates", type=Path, help="Optional historical staging CSV")
    args = parser.parse_args()
    demo_rows, tariff_rows, trade_rows, candidate_rows = build(args.output, args.historical_candidates)
    print(f"{args.output}: {demo_rows} demo profiles, {tariff_rows} historical tariff rows, "
          f"{trade_rows} national trade rows and {candidate_rows} unreviewed tariff candidates")
