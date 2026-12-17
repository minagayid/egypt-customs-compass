"""The Australian loader reads the Working Tariff without guessing.

What these tests hold: the general rate and the preferential codes printed beside
it are separated, a phased rate is resolved to the phase in force on the date
read, a statistical sub-row inherits its line's rate, and the schedule's shape
(96 chapters, 77 reserved) is stated rather than silently short.
"""
import json
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))

from tariff_loaders import au  # noqa: E402

FIXTURE = """
<table>
 <tr><th>Reference Number</th><th>Statistical Code</th><th>Unit</th><th>Goods</th><th>Rate#</th><th>TCOs</th></tr>
 <tr><td>8518</td><td></td><td></td><td>MICROPHONES AND STANDS THEREFOR:</td><td></td><td></td></tr>
 <tr><td>8518.10.10</td><td>30</td><td>No</td><td>--- For telecommunication use</td><td>Free</td><td></td></tr>
 <tr><td>8518.10.90</td><td></td><td></td><td>--- Other</td><td>5% From 1 July 2018: 3.75% From 1 July 2019: Free</td><td></td></tr>
 <tr><td>8518.21.00</td><td></td><td></td><td>-- Single loudspeakers</td><td>5% DCS:4% DCT:5%</td><td></td></tr>
 <tr><td>89</td><td>No</td><td>Wired microphones</td><td></td><td></td></tr>
</table>
"""


class RateColumnTests(unittest.TestCase):
    def test_the_general_rate_is_separated_from_the_preferential_codes(self):
        general, pref = au.split_preferential("5% DCS:4% DCT:5%")
        self.assertEqual(general, "5%")
        self.assertEqual(pref, [("DCS", "4%"), ("DCT", "5%")])
        self.assertEqual(au.split_preferential("Free"), ("Free", []))
        # A phased rate is not a preferential code, and must not be split on "From".
        general, pref = au.split_preferential("5% From 1 July 2018: 3.75% From 1 July 2019: Free")
        self.assertEqual(pref, [])
        self.assertTrue(general.startswith("5% From"))

    def test_a_phased_rate_is_the_phase_in_force_on_the_date_read(self):
        parsed, when, phased = au.rate_at("5% From 1 July 2018: 3.75% From 1 July 2019: Free", "2026-12-17")
        self.assertEqual(parsed["method"], "exempt")
        self.assertEqual(when, "2019-07-01")
        self.assertTrue(phased)

        parsed, when, _ = au.rate_at("5% From 1 July 2018: 3.75% From 1 July 2019: Free", "2018-09-01")
        self.assertEqual(parsed["rate_bps"], 375)
        self.assertEqual(when, "2018-07-01")

    def test_a_rate_that_is_not_a_percentage_is_kept_as_printed(self):
        parsed = au.parse_au_rate("5%, or $1.20/kg, whichever is greater")
        self.assertEqual(parsed["method"], "compound")
        self.assertEqual(parsed["raw_rate_text"], "5%, or $1.20/kg, whichever is greater")


class ChapterParseTests(unittest.TestCase):
    def setUp(self):
        self.lines, self.skipped = au.parse_chapter(FIXTURE, chapter=85, as_of_date="2026-12-17")

    def codes(self):
        return {(line.national_code, line.regime, line.origin_scope): line for line in self.lines}

    def test_a_heading_row_is_not_a_tariff_line(self):
        self.assertNotIn("8518", [line.national_code for line in self.lines])
        self.assertEqual(self.skipped["heading_row"], 1)

    def test_a_statistical_code_becomes_ten_digits(self):
        self.assertIn(("8518101030", "mfn", "general-tariff"), self.codes())

    def test_the_preferential_codes_become_their_own_lines(self):
        codes = self.codes()
        self.assertIn(("85182100", "mfn", "general-tariff"), codes)
        self.assertIn(("85182100", "preferential", "DCS"), codes)
        self.assertEqual(codes[("85182100", "preferential", "DCS")].rate_bps, 400)
        self.assertEqual(codes[("85182100", "preferential", "DCS")].component, "duty")

    def test_a_statistical_sub_row_inherits_its_parents_rate(self):
        # The sub-row "89" hangs under 8518.21.00, whose general rate is 5%, and
        # prints no rate of its own.
        codes = self.codes()
        self.assertIn(("8518210089", "mfn", "general-tariff"), codes)
        line = codes[("8518210089", "mfn", "general-tariff")]
        self.assertEqual(line.rate_bps, 500)
        self.assertEqual(line.label_en, "Wired microphones")
        self.assertEqual(line.method, "ad_valorem")

    def test_every_line_carries_a_citation_and_a_date(self):
        for line in self.lines:
            self.assertIn("Customs Tariff Act 1995, Schedule 3", line.legal_citation)
            self.assertRegex(line.effective_from, r"^\d{4}-\d{2}-\d{2}$")


class ScheduleShapeTests(unittest.TestCase):
    def test_chapter_77_is_reserved_not_missing(self):
        published = au.chapters_published()
        self.assertEqual(len(published), 96)
        self.assertNotIn(77, published)

    def test_the_committed_store_says_it_is_the_whole_published_schedule(self):
        path = ROOT / "data" / "tariffs" / "au" / "index.json"
        if not path.is_file():
            self.skipTest("no Australian store in this checkout; run scripts/load-tariffs.py AU")
        index = json.loads(path.read_text(encoding="utf-8"))
        self.assertTrue(index["release"]["complete_scope"])
        self.assertEqual(sorted(index["chapters"]), [f"{c:02d}" for c in au.chapters_published()])
        self.assertNotIn("77", index["chapters"])
        self.assertEqual(index["release"]["reuse_status"], "redistributable")
        self.assertIn("CC BY 3.0 AU", index["release"]["attribution"])

    def test_the_manifest_ships_australia_beside_egypt(self):
        path = ROOT / "data" / "tariffs" / "index.json"
        manifest = json.loads(path.read_text(encoding="utf-8"))
        shipped = {store["jurisdiction"]: store for store in manifest["stores"]}
        self.assertIn("AU", shipped)
        self.assertIn("EG", shipped)
        # Australia is a schedule of its own, not a translation of Egypt's: its
        # store carries the publisher's licence and the read date, not Egypt's.
        au = shipped["AU"]["release"]
        self.assertIn("CC BY 3.0 AU", au["attribution"])
        self.assertNotEqual(au["licence"], shipped["EG"]["release"]["licence"])
        # The day's TARIC delta is not a schedule and must not ship as one.
        self.assertNotIn("eu", {store["path"] for store in manifest["stores"]})


if __name__ == "__main__":
    unittest.main()


class EuropeanAnnexTests(unittest.TestCase):
    """The EU store is the Combined Nomenclature annex, and it says which year."""

    def test_the_citation_carries_the_annex_year_and_the_regulation(self):
        from tariff_loaders import eu_cn
        text = eu_cn.citation("85183000")
        self.assertIn("Combined Nomenclature 2026", text)
        self.assertIn("2025/1926", text)
        self.assertIn("OJ L, 2025/1926", text)
        self.assertIn("8518 30 00", text)
        self.assertEqual(eu_cn.ANNEX["effective_from"], "2026-01-01")

    def test_the_rate_column_reads_a_bare_number_as_a_percentage(self):
        from tariff_loaders import eu_cn
        self.assertEqual(eu_cn.parse_rate("7,5")["rate_bps"], 750)
        self.assertEqual(eu_cn.parse_rate("10")["rate_bps"], 1000)
        self.assertEqual(eu_cn.parse_rate("Free")["method"], "exempt")
        # A specific duty keeps its own currency and stays as printed.
        self.assertEqual(eu_cn.parse_rate("10,2 + 93,1 \u20ac/100 kg/net")["method"], "compound")

    def test_the_committed_eu_store_is_the_annex_and_not_a_days_extract(self):
        path = ROOT / "data" / "tariffs" / "eu-cn" / "index.json"
        if not path.is_file():
            self.skipTest("no Combined Nomenclature store in this checkout")
        index = json.loads(path.read_text(encoding="utf-8"))
        self.assertEqual(index["release"]["annex"]["year"], 2026)
        self.assertEqual(index["release"]["schedule_effective_from"], "2026-01-01")
        self.assertGreater(index["counts"]["lines"], 9000)
        self.assertEqual(index["counts"]["by_regime"], {"mfn": index["counts"]["lines"]})
