"""Tests for the tariff loaders, the staging schema and the jurisdiction migration.

Run with:  python3 -m unittest discover -s tests -p 'test_*.py'
They use small fixtures, so they never touch the network.
"""
import json
import sqlite3
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))

from tariff_loaders import base  # noqa: E402
from tariff_loaders import us_hts  # noqa: E402
from tariff_loaders.migrate import migrate, needs_migration  # noqa: E402

HTS_FIXTURE = [
    {"htsno": "0101", "indent": "0", "description": "Live horses, asses, mules and hinnies:",
     "general": "", "special": "", "other": "", "additionalDuties": ""},
    {"htsno": "0101.21", "indent": "1", "description": "Horses:", "general": "", "special": "",
     "other": "", "additionalDuties": ""},
    {"htsno": "0101.21.00", "indent": "2", "description": "Purebred breeding animals",
     "general": "Free", "special": "Free (A*,AU,BH,CL,CO,D,E,IL,JO,KR,MA,MX,OM,P,PA,PE,S,SG)",
     "other": "Free", "additionalDuties": ""},
    {"htsno": "0101.21.00.10", "indent": "3", "description": "Males", "general": "",
     "special": "", "other": "", "additionalDuties": ""},
    {"htsno": "0901.21.00", "indent": "2", "description": "Roasted, not decaffeinated",
     "general": "6.8%", "special": "", "other": "35%", "additionalDuties": ""},
    {"htsno": "2008.11.10", "indent": "2", "description": "Peanut butter and paste",
     "general": "4.4\u00a2/kg + 3.5%", "special": "", "other": "", "additionalDuties": ""},
    {"htsno": "7318.15.20", "indent": "2", "description": "Screws and bolts",
     "general": "8.5%", "special": "", "other": "45%",
     "additionalDuties": "The duty provided in the applicable subheading + 25%"},
]


def us_payload(rows=None):
    return json.dumps(HTS_FIXTURE if rows is None else rows).encode("utf-8")


def load_us(rows=None, **overrides):
    options = dict(effective_from="2026-01-01", as_of_date="2026-12-16", revision="2026 HTS Revision 24")
    options.update(overrides)
    return us_hts.load(us_payload(rows), **options)


class RateParsingTests(unittest.TestCase):
    def test_free_is_exempt(self):
        self.assertEqual(base.parse_rate("Free")["method"], "exempt")
        self.assertEqual(base.parse_rate(" FREE ")["method"], "exempt")

    def test_percentage_becomes_basis_points(self):
        self.assertEqual(base.parse_rate("6.8%")["rate_bps"], 680)
        self.assertEqual(base.parse_rate("25 %")["rate_bps"], 2500)

    def test_specific_duty_keeps_amount_currency_and_unit(self):
        parsed = base.parse_rate("4.4\u00a2/kg")
        self.assertEqual((parsed["method"], parsed["amount_minor"], parsed["currency"], parsed["unit"]),
                         ("per_unit", 440, "USD", "kg"))

    def test_compound_duty_keeps_the_published_text(self):
        parsed = base.parse_rate("4.4\u00a2/kg + 3.5%")
        self.assertEqual(parsed["method"], "compound")
        self.assertEqual(parsed["raw_rate_text"], "4.4\u00a2/kg + 3.5%")
        self.assertIsNone(parsed.get("rate_bps"))

    def test_empty_rate_is_an_error_not_a_zero(self):
        for empty in ("", "   ", None):
            with self.assertRaises(base.LoaderError):
                base.parse_rate(empty)

    def test_program_list_is_kept_with_its_conditions(self):
        parsed = base.parse_rate("Free (A*,AU,IL)")
        self.assertEqual(parsed["method"], "exempt")
        self.assertEqual(parsed["eligibility_note"], "A*,AU,IL")


class USLoaderTests(unittest.TestCase):
    def test_lines_carry_rates_dates_and_citation(self):
        release, lines = load_us()
        self.assertEqual(release["jurisdiction"], "US")
        self.assertEqual(release["reuse_status"], "redistributable")
        self.assertIn("17 U.S.C. 105", release["licence"])
        self.assertTrue(lines)
        for line in lines:
            self.assertEqual(line.effective_from, "2026-01-01")
            self.assertEqual(line.jurisdiction, "US")
            self.assertIn("HTSUS", line.legal_citation)

    def test_each_column_keeps_its_own_regime(self):
        _, lines = load_us()
        by_regime = {}
        for line in lines:
            by_regime.setdefault(line.regime, []).append(line)
        self.assertEqual(by_regime["mfn"][0].method, "exempt")
        self.assertEqual(by_regime["preferential"][0].origin_evidence_required, 1)
        column_two = [line for line in by_regime["column-2"] if line.national_code == "09012100"][0]
        self.assertEqual(column_two.rate_bps, 3500)

    def test_compound_and_additional_duties_are_preserved_verbatim(self):
        _, lines = load_us()
        peanut = [line for line in lines if line.national_code == "20081110" and line.regime == "mfn"][0]
        self.assertEqual(peanut.method, "compound")
        self.assertEqual(peanut.raw_rate_text, "4.4\u00a2/kg + 3.5%")
        extra = [line for line in lines if line.national_code == "73181520" and line.regime == "additional-duty"]
        self.assertEqual(len(extra), 1)
        self.assertIn("+ 25%", extra[0].raw_rate_text)

    def test_label_keeps_the_heading_path(self):
        _, lines = load_us()
        purebred = [line for line in lines if line.national_code == "01012100" and line.regime == "mfn"][0]
        self.assertEqual(purebred.label_en,
                         "Live horses, asses, mules and hinnies > Horses > Purebred breeding animals")
        self.assertIsNone(purebred.label_ar)

    def test_statistical_line_without_its_own_rate_is_not_published_as_a_rate(self):
        _, lines = load_us()
        self.assertFalse([line for line in lines if line.national_code == "0101210010"])

    def test_duty_defining_line_with_no_rate_fails_loudly(self):
        broken = HTS_FIXTURE + [{"htsno": "8888.88.88", "indent": "2", "description": "Broken",
                                 "general": "", "special": "", "other": "", "additionalDuties": ""}]
        with self.assertRaises(base.LoaderError) as caught:
            load_us(broken)
        self.assertIn("88888888", str(caught.exception))

    def test_chapter_99_blank_rate_is_counted_not_published(self):
        rows = HTS_FIXTURE + [{"htsno": "9903.17.01", "indent": "2", "description": "Quota line",
                               "general": "", "special": "", "other": "", "additionalDuties": ""}]
        release, lines = load_us(rows)
        self.assertEqual(release["skipped"]["chapter_99_no_rate"], 1)
        self.assertFalse([line for line in lines if line.national_code == "99031701"])

    def test_missing_effective_date_is_refused(self):
        for value in (None, "", "12/16/2026", "2026-13-01"):
            with self.assertRaises(base.LoaderError):
                load_us(effective_from=value)

    def test_duplicate_lines_are_refused(self):
        duplicated = HTS_FIXTURE + [HTS_FIXTURE[4]]
        with self.assertRaises(base.LoaderError) as caught:
            load_us(duplicated)
        self.assertIn("duplicate", str(caught.exception))

    def test_unknown_jurisdiction_is_refused(self):
        with self.assertRaises(base.LoaderError):
            base.release_record("ZZ", title="Nowhere", as_of_date="2026-12-16",
                                schedule_effective_from="2026-01-01")

    def test_a_licence_the_registry_cannot_redistribute_cannot_be_marked_redistributable(self):
        """The guard holds even though every registered jurisdiction now ships.

        Egypt moved from internal reference to ship-able on Article 141 of its IP law, so the
        registry entry that used to prove this guard is gone; the guard is tested by taking a
        registry entry that cannot ship.
        """
        entry = dict(base.JURISDICTIONS["EG"])
        base.JURISDICTIONS["EG"] = dict(entry, redistributable=False)
        try:
            with self.assertRaises(base.LoaderError):
                base.release_record("EG", title="Egypt demo", as_of_date="2026-12-16",
                                    schedule_effective_from="2026-01-01", reuse_status="redistributable")
            with self.assertRaises(base.LoaderError):
                base.release_record("EG", title="Egypt demo", as_of_date="2026-12-16",
                                    schedule_effective_from="2026-01-01", reuse_status="official-document")
        finally:
            base.JURISDICTIONS["EG"] = entry


class StoreTests(unittest.TestCase):
    def test_store_round_trip_checks_its_own_checksum(self):
        release, lines = load_us()
        with tempfile.TemporaryDirectory() as temp:
            index = base.write_store(temp, release, lines)
            self.assertEqual(index["counts"]["lines"], len(lines))
            self.assertEqual(sorted(index["chapters"]), ["01", "09", "20", "73"])
            self.assertEqual(base.read_store(temp)["release"]["checksum_sha256"],
                             index["release"]["checksum_sha256"])
            Path(temp, "chapters", "ch-09.json").write_text("[]", encoding="utf-8")
            with self.assertRaises(base.LoaderError):
                base.read_store(temp)

    def test_store_can_keep_the_flat_lines_file(self):
        release, lines = load_us()
        with tempfile.TemporaryDirectory() as temp:
            index = base.write_store(temp, release, lines, keep_lines=True)
            self.assertEqual(index["lines_file"]["lines"], len(lines))
            self.assertTrue(Path(temp, "lines.json").exists())


OLD_SCHEMA = (ROOT / "data" / "migrations" / "000-pre-jurisdiction-baseline.sql").read_text(encoding="utf-8")
NEW_SCHEMA = (ROOT / "data" / "schema.sql").read_text(encoding="utf-8")


class SchemaTests(unittest.TestCase):
    def setUp(self):
        self.db = sqlite3.connect(":memory:")
        self.db.executescript(NEW_SCHEMA)

    def tearDown(self):
        self.db.close()

    def insert_release(self, jurisdiction="US", reuse_status="redistributable"):
        self.db.execute(
            """INSERT INTO source_release (id, publisher, source_url, jurisdiction, title, attribution,
                 licence, licence_url, as_of_date, schedule_effective_from, acquired_utc,
                 checksum_sha256, reuse_status, source_type)
               VALUES ('US-test', 'USITC', 'https://hts.usitc.gov/', ?, 'HTS test', 'USITC',
                 'public domain', NULL, '2026-12-16', '2026-01-01', '2026-12-16T00:00:00Z',
                 NULL, ?, 'legal')""", (jurisdiction, reuse_status))

    def insert_rule(self, **overrides):
        row = dict(id="r1", source_id="US-test", jurisdiction="US", national_code="09012100",
                   scheme_edition="HTS2026", label_ar=None, label_en="Roasted coffee",
                   direction="import", regime="mfn", origin_scope="normal-trade-relations",
                   origin_evidence_required=0, component="duty", method="ad_valorem",
                   rate_bps=680, amount_minor=None, currency=None, unit=None,
                   valuation_base="customs-value", eligibility_note=None, raw_rate_text="6.8%",
                   effective_from="2026-01-01", effective_until=None, legal_citation="HTSUS 0901.21.00",
                   supersedes_rule_id=None, approval_state="staged", reviewed_by=None, reviewed_at=None)
        row.update(overrides)
        self.db.execute(
            f"INSERT INTO tariff_rule ({', '.join(row)}) VALUES ({', '.join('?' for _ in row)})",
            tuple(row.values()))

    def test_rule_accepts_a_matching_jurisdiction(self):
        self.insert_release()
        self.insert_rule()
        self.assertEqual(self.db.execute("SELECT count(*) FROM tariff_rule").fetchone()[0], 1)

    def test_rule_cannot_borrow_another_jurisdictions_release(self):
        self.insert_release()
        with self.assertRaises(sqlite3.IntegrityError):
            self.insert_rule(jurisdiction="EG")

    def test_ad_valorem_without_a_rate_is_refused(self):
        self.insert_release()
        with self.assertRaises(sqlite3.IntegrityError):
            self.insert_rule(rate_bps=None)

    def test_unparsed_rate_must_keep_its_text(self):
        self.insert_release()
        with self.assertRaises(sqlite3.IntegrityError):
            self.insert_rule(method="compound", rate_bps=None, raw_rate_text="")

    def test_approval_needs_a_redistributable_release(self):
        self.insert_release(reuse_status="unknown")
        self.insert_rule()
        with self.assertRaises(sqlite3.IntegrityError):
            self.db.execute("UPDATE tariff_rule SET approval_state='approved', reviewed_by='rev', "
                            "reviewed_at='2026-12-16' WHERE id='r1'")

    def test_the_same_code_in_two_jurisdictions_is_not_a_duplicate(self):
        self.insert_release()
        self.db.execute("INSERT INTO source_release (id, publisher, source_url, jurisdiction, title, "
                        "attribution, licence, licence_url, as_of_date, schedule_effective_from, "
                        "acquired_utc, checksum_sha256, reuse_status, source_type) VALUES "
                        "('GB-test','HMRC','https://www.trade-tariff.service.gov.uk/','GB','UK test',"
                        "'HMRC','OGL v3',NULL,'2026-12-16','2026-01-01','2026-12-16T00:00:00Z',NULL,"
                        "'redistributable','legal')")
        self.insert_rule()
        self.insert_rule(id="r2", source_id="GB-test", jurisdiction="GB")
        self.assertEqual(self.db.execute("SELECT count(*) FROM tariff_rule").fetchone()[0], 2)


class MigrationTests(unittest.TestCase):
    def setUp(self):
        self.db = sqlite3.connect(":memory:")
        self.db.executescript(OLD_SCHEMA)
        self.db.execute(
            """INSERT INTO source_release (id, publisher, source_url, as_of_date, acquired_utc,
                 checksum_sha256, reuse_status, source_type)
               VALUES ('EG-demo', 'Egypt Customs Compass', 'https://customs.gov.eg', '2026-12-12',
                 '2026-12-12T00:00:00Z', NULL, 'internal-approved', 'synthetic')""")
        self.db.execute(
            """INSERT INTO tariff_rule (id, source_id, national_code, scheme_edition, label_ar, label_en,
                 direction, regime, origin_scope, origin_evidence_required, component, method, rate_bps,
                 amount_minor, currency, unit, valuation_base, eligibility_note, effective_from,
                 effective_until, legal_citation, supersedes_rule_id, approval_state, reviewed_by, reviewed_at)
               VALUES ('demo-coffee', 'EG-demo', '0901210000', '2022', 'بن محمص', 'Roasted coffee',
                 'import', 'mfn', 'most-favoured-nation', 0, 'duty', 'ad_valorem', 1000,
                 NULL, NULL, NULL, 'customs-value', NULL, '2022-06-07', NULL, 'Decree 2022', NULL,
                 'approved', 'reviewer', '2026-12-12T00:00:00Z')""")

    def tearDown(self):
        self.db.close()

    def test_migration_carries_demo_rows_as_egypt(self):
        self.assertTrue(needs_migration(self.db))
        self.assertTrue(migrate(self.db))
        self.assertFalse(needs_migration(self.db))
        self.assertFalse(migrate(self.db), "second run must be a no-op")
        release = self.db.execute("SELECT jurisdiction, licence FROM source_release").fetchone()
        self.assertEqual(release[0], "EG")
        self.assertIn("review", release[1].lower())
        rule = self.db.execute("SELECT jurisdiction, rate_bps, approval_state, effective_from "
                               "FROM tariff_rule WHERE id='demo-coffee'").fetchone()
        self.assertEqual(rule, ("EG", 1000, "approved", "2022-06-07"))
        self.assertFalse(self.db.execute("PRAGMA foreign_key_check").fetchone())

    def test_migrated_database_accepts_a_second_jurisdiction(self):
        migrate(self.db)
        self.db.execute("INSERT INTO source_release (id, publisher, source_url, jurisdiction, title, "
                        "attribution, licence, licence_url, as_of_date, schedule_effective_from, "
                        "acquired_utc, checksum_sha256, reuse_status, source_type) VALUES "
                        "('US-1','USITC','https://hts.usitc.gov/','US','HTS',"
                        "'USITC','public domain',NULL,'2026-12-16','2026-01-01','2026-12-16T00:00:00Z',"
                        "NULL,'redistributable','legal')")
        self.db.execute("INSERT INTO tariff_rule (id, source_id, jurisdiction, national_code, "
                        "scheme_edition, label_ar, label_en, direction, regime, origin_scope, "
                        "origin_evidence_required, component, method, rate_bps, amount_minor, currency, "
                        "unit, valuation_base, eligibility_note, raw_rate_text, effective_from, "
                        "effective_until, legal_citation, supersedes_rule_id, approval_state, "
                        "reviewed_by, reviewed_at) VALUES ('us-1','US-1','US','09012100','HTS2026',NULL,"
                        "'Roasted coffee','import','mfn','normal-trade-relations',0,'duty','ad_valorem',"
                        "680,NULL,NULL,NULL,'customs-value',NULL,'6.8%','2026-01-01',NULL,'HTSUS',NULL,"
                        "'staged',NULL,NULL)")
        self.assertEqual(self.db.execute("SELECT count(*) FROM tariff_rule").fetchone()[0], 2)


if __name__ == "__main__":
    unittest.main()
