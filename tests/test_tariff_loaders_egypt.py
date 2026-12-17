"""The Egyptian store: what the authority prints, what it does not, and the legal basis."""
import json
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))

from tariff_loaders import egypt_customs  # noqa: E402
from tariff_loaders.base import JURISDICTIONS, LoaderError, release_record  # noqa: E402

PROVENANCE = {
    "publisher": "Egyptian Customs Authority, Ministry of Finance",
    "publisher_url": "https://www.customs.gov.eg/Services/Tarif",
    "label_en": "Egyptian Customs Authority tariff schedule, retrieved 17 December 2026. "
                "The schedule is an official document, republished here without any claim of rights in it.",
    "label_ar": "جدول التعريفة الجمركية من مصلحة الجمارك المصرية، متقرأ في 17 ديسمبر 2026.",
}


def parts(tmp, rows):
    directory = Path(tmp) / "parts"
    directory.mkdir(parents=True, exist_ok=True)
    (directory / "chapter-01.jsonl").write_text(
        "\n".join(json.dumps(row, ensure_ascii=False) for row in rows) + "\n", encoding="utf-8")
    return directory


class EgyptStoreTests(unittest.TestCase):
    def test_duty_and_vat_become_two_rows_on_one_line(self):
        with tempfile.TemporaryDirectory() as tmp:
            directory = parts(tmp, [{
                "national_code": "01/06/14/00/90", "description_ar": "أرانب",
                "taxes_ar": ["ضريبة الوارد :  5%", "ضريبة قيمه مضافه :  14% (من القيمة + ر.ض.جمركية)"],
            }])
            lines = egypt_customs.load_parts(directory, "2026-12-17")
            self.assertEqual({line.component for line in lines}, {"duty", "vat"})
            duty = [line for line in lines if line.component == "duty"][0]
            self.assertEqual((duty.national_code, duty.rate_bps), ("0106140090", 500))

    def test_a_line_the_authority_prints_no_rate_for_is_carried_with_no_rate_claimed(self):
        with tempfile.TemporaryDirectory() as tmp:
            directory = parts(tmp, [{
                "national_code": "15/10/10/00/00", "description_ar": "زيوت",
                "taxes_ar": [],
            }])
            lines = egypt_customs.load_parts(directory, "2026-12-17")
            self.assertEqual(len(lines), 1)
            self.assertEqual(lines[0].method, "other")
            self.assertIn("no duty or VAT printed", lines[0].raw_rate_text)

    def test_a_refused_line_stops_the_load_instead_of_being_skipped(self):
        with tempfile.TemporaryDirectory() as tmp:
            directory = parts(tmp, [{
                "national_code": "01/01/21/00/00", "description_ar": "خيول",
                "refused": "HTTP Error 500: Internal Server Error",
            }])
            with self.assertRaises(LoaderError):
                egypt_customs.load_parts(directory, "2026-12-17")

    def test_the_store_carries_the_authority_its_date_and_the_basis(self):
        with tempfile.TemporaryDirectory() as tmp:
            directory = parts(tmp, [{
                "national_code": "01/06/14/00/90", "description_ar": "أرانب",
                "taxes_ar": ["ضريبة الوارد :  5%"],
            }])
            index = egypt_customs.build(directory, Path(tmp) / "store", PROVENANCE, "2026-12-17")
            release = index["release"]
            self.assertEqual(release["reuse_status"], "official-document")
            self.assertEqual(release["coverage"], "full-schedule")
            self.assertIn("Egyptian Customs Authority", release["label_en"])
            self.assertIn("17 December 2026", release["label_en"])
            self.assertIn("17 ديسمبر 2026", release["label_ar"])
            self.assertIn("Article 141", release["licence"])

    def test_the_registry_records_the_article_that_lets_it_ship(self):
        registry = JURISDICTIONS["EG"]
        self.assertTrue(registry["redistributable"])
        self.assertIn("Article 141", registry["licence"])
        self.assertIn("official documents", registry["licence"])
        release = release_record("EG", title="t", as_of_date="2026-12-17",
                                 schedule_effective_from="2026-12-17",
                                 reuse_status="official-document")
        self.assertEqual(release["reuse_status"], "official-document")


if __name__ == "__main__":
    unittest.main()
