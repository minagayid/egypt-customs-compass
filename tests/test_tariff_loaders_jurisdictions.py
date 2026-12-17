"""Loader tests for the Canadian, EU and UK schedules, using small in-memory fixtures."""
import io
import sys
import unittest
import zipfile
from datetime import datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))

from tariff_loaders import base, canada, eu_taric, uk_tariff  # noqa: E402

try:
    from openpyxl import Workbook
except ImportError:  # pragma: no cover
    Workbook = None


def workbook(sheet_name, header, rows):
    book = Workbook()
    sheet = book.active
    sheet.title = sheet_name
    sheet.append(header)
    for row in rows:
        sheet.append(row)
    stream = io.BytesIO()
    book.save(stream)
    return stream.getvalue()


CA_HEADER = ["TARIFF", "EFF_DATE_DESC", "CHANGE_DESC", "EFF_DATE_RATE", "CHANGE_RATE", "SUB_CHAP",
             "DESC1", "DESC2", "DESC3", "FOOTNOTE", "UOM", "MFN", "GT", "CPTPT", "row_id"]
CA_ROWS = [
    ["01.01", datetime(1998, 1, 1), "0", None, "", "", "Live horses, asses, mules and hinnies.", "", "", "", "", "", "", "", 1],
    ["0101.21.00", datetime(2012, 1, 1), "0", datetime(2026, 12, 1), "1", "", "Pure-bred breeding animals", "", "", "", "NMB", "Free", "35%", "0%", 2],
    ["0101.21.00.00", datetime(2012, 1, 1), "0", None, "", "", "Pure-bred breeding animals", "", "", "", "NMB", "", "", "", 3],
    ["0101.29.00", datetime(2012, 1, 1), "0", datetime(2026, 12, 1), "1", "", "Other", "", "", "", "NMB", "6.5%", "35%", "", 4],
]

EU_MEASURES = ["GOODS CODE", "ADD_CODE", "ORD_NUMB", "START_DATE", "DESCR_START_DATE", "END_DATE",
               "RED_IND", "REGULATION", "DUTY", "GEOGR_AREA", "MEAS_TYP_ID", "PUBLISH", "REC_SEQ_NUM"]
EU_MEASURE_ROWS = [
    ["0901210000", "", "", "01/01/2027 00:00", "", "31/12/2027 00:00", "", "R1234/26", "6.800 % ", "ERGA OMNES", "103", "INSERT", "1"],
    ["0901210000", "", "", "01/01/2027 00:00", "", "", "", "R1234/26", "", "ERGA OMNES", "999", "INSERT", "2"],
    ["0901210000", "", "", "01/01/2027 00:00", "", "", "", "R1234/26", "0.000 % ", "ERGA OMNES", "103", "DELETE", "3"],
]
EU_GOODS = ["GOODS CODE", "START_DATE", "END_DATE", "LANG_COD", "HIER_POS", "INDENTS", "DESCR_TEXT",
            "PUBLISH", "DESCR_START_DATE", "REC_SEQ_NUM"]
EU_GOODS_ROWS = [
    ["0901210000", "01/01/2012 00:00", "", "EN", "10", "--", "Roasted coffee, not decaffeinated", "UPDATE", "01/01/2012 00:00", "1"],
    ["0901210000", "01/01/2012 00:00", "", "FR", "10", "--", "Café torréfié", "UPDATE", "01/01/2012 00:00", "2"],
]
EU_MAP = {"103": {"regime": "mfn", "origin_scope": "erga-omnes", "component": "duty",
                  "origin_evidence_required": 0}}


def taric_zip():
    stream = io.BytesIO()
    with zipfile.ZipFile(stream, "w") as archive:
        archive.writestr("Measures_20261215_1917.xlsx", workbook("Measures", EU_MEASURES, EU_MEASURE_ROWS))
        archive.writestr("Goods_Nomenclature_20261215_1917.xlsx",
                         workbook("Goods_Nomenclature", EU_GOODS, EU_GOODS_ROWS))
    return stream.getvalue()


class CanadaTests(unittest.TestCase):
    @unittest.skipIf(Workbook is None, "openpyxl not installed")
    def test_rate_columns_become_regimes_with_their_own_effective_dates(self):
        payload = workbook("Data", CA_HEADER, CA_ROWS)
        release, lines = canada.load(payload, as_of_date="2026-12-16")
        self.assertEqual(release["jurisdiction"], "CA")
        self.assertIn("Open Government Licence", release["licence"])
        by_key = {(line.national_code, line.regime): line for line in lines}
        self.assertEqual(by_key[("01012100", "mfn")].method, "exempt")
        self.assertEqual(by_key[("01012100", "general-tariff")].rate_bps, 3500)
        agreement = by_key[("01012100", "preferential")]
        self.assertEqual((agreement.origin_scope, agreement.origin_evidence_required), ("CPTPT", 1))
        self.assertEqual(agreement.rate_bps, 0)
        self.assertEqual(by_key[("01012900", "mfn")].rate_bps, 650)
        self.assertTrue(all(line.effective_from == "2026-12-01" for line in lines))

    @unittest.skipIf(Workbook is None, "openpyxl not installed")
    def test_label_keeps_its_heading_path(self):
        _, lines = canada.load(workbook("Data", CA_HEADER, CA_ROWS), as_of_date="2026-12-16")
        self.assertEqual(lines[0].label_en,
                         "Live horses, asses, mules and hinnies. > Pure-bred breeding animals")

    @unittest.skipIf(Workbook is None, "openpyxl not installed")
    def test_duty_line_without_its_own_rate_date_fails_loudly(self):
        rows = CA_ROWS + [["0101.30.00", datetime(2012, 1, 1), "0", None, "", "", "Asses", "", "", "",
                           "NMB", "Free", "35%", "", 5]]
        with self.assertRaises(base.LoaderError) as caught:
            canada.load(workbook("Data", CA_HEADER, rows), as_of_date="2026-12-16")
        self.assertIn("01013000", str(caught.exception))


class EUTaricDutyShapeTests(unittest.TestCase):
    def test_specific_duty_per_100_kg(self):
        parsed = eu_taric.parse_taric_duty("12.500 EUR DTN")
        self.assertEqual((parsed["method"], parsed["amount_minor"], parsed["currency"], parsed["unit"]),
                         ("per_unit", 125000, "EUR", "100 kg"))

    def test_condition_set_is_refused_rather_than_published_as_a_rate(self):
        for text in ("Cond:  B cert: N-990 (27):; B (08):; V 6", "Cond: V 209.400 EUR/HLT(01):0.000 %"):
            with self.assertRaises(base.LoaderError):
                eu_taric.parse_taric_duty(text)

    def test_plain_percentage_still_parses(self):
        self.assertEqual(eu_taric.parse_taric_duty("3.400 %")["rate_bps"], 340)


class EUTaricTests(unittest.TestCase):
    @unittest.skipIf(Workbook is None, "openpyxl not installed")
    def test_measures_become_lines_with_english_labels(self):
        release, lines = eu_taric.load(taric_zip(), as_of_date="2026-12-16", measure_types=EU_MAP,
                                       coverage="daily-extract:2026-12-15 19:17")
        self.assertEqual(release["coverage"], "daily-extract:2026-12-15 19:17")
        self.assertEqual(len(lines), 1)
        line = lines[0]
        self.assertEqual((line.national_code, line.rate_bps, line.effective_from), ("0901210000", 680, "2027-01-01"))
        self.assertEqual(line.label_en, "Roasted coffee, not decaffeinated")
        self.assertEqual(release["skipped"]["unnamed_measure_type"], 1)

    def test_the_shipped_map_names_the_duty_and_preference_types_only(self):
        shipped = eu_taric.load_measure_types()
        self.assertEqual(sorted(shipped), ["103", "142", "143"])
        for entry in shipped.values():
            self.assertEqual(entry["component"], "duty")
        self.assertEqual(shipped["103"]["regime"], "mfn")
        self.assertEqual(shipped["142"]["regime"], "preferential")
        self.assertEqual(shipped["142"]["origin_evidence_required"], 1)

    @unittest.skipIf(Workbook is None, "openpyxl not installed")
    def test_an_empty_measure_type_map_refuses_to_publish(self):
        with self.assertRaises(base.LoaderError) as caught:
            eu_taric.load(taric_zip(), as_of_date="2026-12-16", measure_types={})
        self.assertIn("measure-type map is empty", str(caught.exception))

    @unittest.skipIf(Workbook is None, "openpyxl not installed")
    def test_deleted_measures_are_not_published(self):
        _, lines = eu_taric.load(taric_zip(), as_of_date="2026-12-16", measure_types=EU_MAP)
        self.assertNotIn(0, [line.rate_bps for line in lines])


GB_PAYLOADS = {
    "/chapters/01?include=headings": {"included": [
        {"type": "heading", "attributes": {"goods_nomenclature_item_id": "0101000000"}}]},
    "/headings/0101?include=commodities": {"included": [
        {"type": "commodity", "id": "93796", "attributes": {"goods_nomenclature_item_id": "0101210000"}}]},
    "/commodities/0101210000?include=" + uk_tariff.COMMODITY_INCLUDE: {
        "data": {"attributes": {"goods_nomenclature_item_id": "0101210000",
                                "formatted_description": "Pure-bred breeding animals"}},
        "included": [
            {"type": "measure", "id": "20000000",
             "attributes": {"import": True, "export": False,
                            "effective_start_date": "2021-01-01T00:00:00.000Z"},
             "relationships": {"measure_type": {"data": {"id": "103"}},
                               "duty_expression": {"data": {"id": "20000000-duty_expression"}},
                               "geographical_area": {"data": {"id": "1011"}}}},
            {"type": "duty_expression", "id": "20000000-duty_expression",
             "attributes": {"base": "0.00 %"}},
            {"type": "measure_type", "id": "103", "attributes": {"description": "Third country duty"}},
            {"type": "geographical_area", "id": "1011", "attributes": {"description": "ERGA OMNES"}},
        ]},
}


def gb_fetcher(url):
    path = url.replace(uk_tariff.BASE, "")
    if path not in GB_PAYLOADS:
        raise AssertionError(f"unexpected UK request {path}")
    return GB_PAYLOADS[path]


class UKTests(unittest.TestCase):
    def test_crawl_produces_a_line_with_its_measure_type(self):
        release, lines = uk_tariff.load(["01"], as_of_date="2026-12-16", fetcher=gb_fetcher, delay=0)
        self.assertEqual(release["coverage"], "chapters:01")
        self.assertEqual(release["requests"], 3)
        self.assertEqual(len(lines), 1)
        line = lines[0]
        self.assertEqual((line.national_code, line.method, line.regime, line.rate_bps),
                         ("0101210000", "ad_valorem", "mfn", 0))
        self.assertEqual(line.effective_from, "2021-01-01")
        self.assertIn("Third country duty", line.legal_citation)

    def test_request_budget_stops_the_crawl(self):
        with self.assertRaises(base.LoaderError) as caught:
            uk_tariff.load(["01"], as_of_date="2026-12-16", fetcher=gb_fetcher, delay=0, max_requests=2)
        self.assertIn("max_requests", str(caught.exception))

    def test_a_short_slice_banks_its_commodities_and_resumes_where_it_stopped(self):
        """0207 in the real tariff lists 211 commodities, 134 declarable, one request each:
        more than a short slice can finish. A slice must hand back what it fetched, and the
        next slice must continue at the commodity it stopped on, without losing or repeating
        a declarable commodity."""
        payloads = {}
        commodities = ["0101210000", "0101290000", "0101300000"]
        payloads["/headings/0101?include=commodities"] = {"included": [
            {"type": "commodity", "id": str(i),
             "attributes": {"goods_nomenclature_item_id": code, "declarable": code != "0101300000"}}
            for i, code in enumerate(commodities)]}
        for i, code in enumerate(commodities):
            payloads[f"/commodities/{code}?include=" + uk_tariff.COMMODITY_INCLUDE] = {
                "data": {"attributes": {"goods_nomenclature_item_id": code,
                                        "formatted_description": f"Commodity {code}"}},
                "included": [
                    {"type": "measure", "id": f"20{i:07d}",
                     "attributes": {"import": True, "export": False,
                                    "effective_start_date": "2021-01-01T00:00:00.000Z"},
                     "relationships": {"measure_type": {"data": {"id": "103"}},
                                       "duty_expression": {"data": {"id": f"d{i}"}},
                                       "geographical_area": {"data": {"id": "1011"}}}},
                    {"type": "duty_expression", "id": f"d{i}", "attributes": {"base": f"{i}.00 %"}},
                    {"type": "measure_type", "id": "103", "attributes": {"description": "Third country duty"}},
                    {"type": "geographical_area", "id": "1011", "attributes": {"description": "ERGA OMES"}},
                ]}

        def fetcher(url):
            return payloads[url.replace(uk_tariff.BASE, "")]

        first, first_lines = uk_tariff.load_headings(
            ["0101"], as_of_date="2026-12-16", fetcher=fetcher, delay=0, max_requests=2,
            bank_partial=True)
        head = first["progress"]["0101"]
        self.assertFalse(first["complete_scope"])
        self.assertFalse(head["complete"])
        self.assertEqual(head["declarable_total"], 2)
        self.assertEqual(head["fetched_codes"], ["0101210000"])
        self.assertEqual(len(first_lines), 1)

        second, second_lines = uk_tariff.load_headings(
            ["0101"], as_of_date="2026-12-16", fetcher=fetcher, delay=0, max_requests=5,
            start_after={"0101": {"last_commodity": head["last_commodity"],
                                  "declarable_done": head["declarable_done"]}},
            bank_partial=True)
        resumed = second["progress"]["0101"]
        self.assertTrue(second["complete_scope"])
        self.assertTrue(resumed["complete"])
        self.assertEqual(resumed["fetched_codes"], ["0101290000", "0101300000"])
        fetched = set(head["fetched_codes"]) | set(resumed["fetched_codes"])
        self.assertEqual(fetched, set(commodities))
        declarable = set(head["declarable_codes"])
        self.assertEqual(len(fetched & declarable), len(declarable))
        self.assertEqual(len(second_lines), 2)

    def test_unnamed_measure_type_is_counted_not_published(self):
        payloads = dict(GB_PAYLOADS)
        commodity_path = "/commodities/0101210000?include=" + uk_tariff.COMMODITY_INCLUDE
        payloads[commodity_path] = {
            "data": GB_PAYLOADS[commodity_path]["data"],
            "included": [item for item in GB_PAYLOADS[commodity_path]["included"]
                         if not (item["type"] == "measure_type")] + [
                {"type": "measure_type", "id": "103", "attributes": {"description": "Import control"}}]}

        def fetcher(url):
            return payloads[url.replace(uk_tariff.BASE, "")]

        with self.assertRaises(base.LoaderError):
            uk_tariff.load(["01"], as_of_date="2026-12-16", fetcher=fetcher, delay=0)


if __name__ == "__main__":
    unittest.main()
