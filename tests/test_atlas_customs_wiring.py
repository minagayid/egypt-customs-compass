"""The customs page must be the generated one, and it must carry the tariff selector.

The deployer's finding was that a country selector in site/ never reached the deployed page,
because the build generates the customs page from atlas-pages/customs.js and build-atlas-pages.py
and never copies site/. This test fails if that ever happens again: it builds the page set the
same way the build does and checks the selector, the attribution line and the store wiring are
in it, in both languages.
"""
import json
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))

from importlib import import_module  # noqa: E402

make_pages = import_module("build-atlas-pages").make_pages


class GeneratedCustomsPageTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.pages = make_pages(ROOT)

    def test_the_generated_page_carries_the_selector_and_the_attribution_line(self):
        for path in ("customs/index.html", "ar/customs/index.html"):
            page = self.pages[path]
            self.assertIn('id="cc-dest"', page, path)
            self.assertIn('id="cc-attrib"', page, path)
            self.assertIn('id="cc-value-block"', page, path)
            self.assertIn("Importing country" if path.startswith("customs") else "بلد الاستيراد", page, path)

    def test_the_script_that_drives_it_is_the_generated_asset(self):
        script = self.pages["site/customs.js"]
        self.assertIn("/data/tariffs/index.json", script)
        self.assertIn("not_loaded_title", script)
        self.assertIn("schedule_effective_from", script)

    def test_the_bundle_wiring_copies_the_stores_the_manifest_names(self):
        build = (ROOT / "scripts" / "build-atlas.py").read_text(encoding="utf-8")
        self.assertIn("data/tariffs/index.json", build)
        self.assertIn("manifest.get('stores'", build)

    def test_the_manifest_lists_only_stores_that_exist(self):
        path = ROOT / "data" / "tariffs" / "index.json"
        if not path.is_file():
            self.skipTest("no tariff stores generated in this checkout; run scripts/load-tariffs.py")
        manifest = json.loads(path.read_text(encoding="utf-8"))
        for store in manifest["stores"]:
            store_dir = ROOT / "data" / "tariffs" / store["path"]
            self.assertTrue((store_dir / "index.json").is_file(), store["path"])
            for chapter in store["chapters"]:
                self.assertTrue((store_dir / "chapters" / f"ch-{chapter}.json").is_file(),
                                f"{store['path']} chapter {chapter}")


if __name__ == "__main__":
    unittest.main()

class TestPartialHeader(unittest.TestCase):
    def test_the_line_count_cannot_stand_for_a_schedule_the_store_does_not_hold(self):
        """A store still being read says so in the same sentence as the number.

        "Loaded: 37,295 lines in 98 chapters" is true only when the store holds the whole
        schedule. A partial store must never print that sentence, because a reader takes
        the number as the tariff itself.
        """
        js = (ROOT / "atlas-pages" / "customs.js").read_text(encoding="utf-8")
        self.assertIn("loaded_partial_note", js)
        self.assertTrue("=== 'full-schedule'" in js or '=== "full-schedule"' in js,
                        "the header must pick its sentence from the store's coverage")
        build = (ROOT / "scripts" / "build-atlas-pages.py").read_text(encoding="utf-8")
        self.assertEqual(build.count("loaded_partial_note="), 4, "both dictionaries, both languages")
        self.assertIn("Loaded so far:", build)
        self.assertIn("لسه ما اتقراش", build)


class LiveRateTests(unittest.TestCase):
    """The rate is read live, and the page can only convert what it can name.

    Mina's ask on 17 December: the rate is worked out when the order is worked
    out, not typed in once. What that has to mean in the generated page is a
    currency next to the value, a line that carries the rate, its date and its
    publisher, and a single origin: the page asks this site's own route, which
    reads the source server-side, so the CSP stays one origin and the rate can
    never be a number the browser invented.
    """

    RATE_KEYS = ("fx_reading", "fx_read", "fx_cif", "fx_caveat", "fx_fail")

    @classmethod
    def setUpClass(cls):
        cls.pages = make_pages(ROOT)

    def test_the_value_block_carries_a_currency_and_a_rate_line(self):
        for path in ("customs/index.html", "ar/customs/index.html"):
            page = self.pages[path]
            self.assertIn('id="cc-cur"', page, path)
            self.assertIn('id="cc-fx"', page, path)
        self.assertIn("Currency", self.pages["customs/index.html"])
        self.assertIn("العملة", self.pages["ar/customs/index.html"])

    def test_the_page_asks_this_site_and_no_third_party_from_the_browser(self):
        js = self.pages["site/customs.js"]
        self.assertIn("/api/customs/fx", js)
        for host in ("frankfurter", "er-api", "exchangerate"):
            self.assertNotIn(host, js, "the rate is read server-side; the browser keeps one origin")

    def test_every_language_carries_the_rate_strings(self):
        import json as _json
        import re as _re
        langs = ("customs", "ar/customs", "es/customs", "de/customs", "fr/customs",
                 "ru/customs", "hi/customs", "zh-hans/customs")
        for lang in langs:
            html = self.pages[lang + "/index.html"]
            found = _re.search(r'id="i18n"[^>]*>(.*?)</script>', html, _re.S)
            self.assertIsNotNone(found, lang)
            dictionary = _json.loads(found.group(1))
            for key in self.RATE_KEYS:
                self.assertTrue(dictionary.get(key), f"{lang} is missing {key}")

    def test_the_engine_route_refuses_a_foreign_value_with_no_rate(self):
        handler = (ROOT / "lib" / "customs" / "handler.mjs").read_text(encoding="utf-8")
        self.assertIn("fx_unavailable", handler)
        self.assertIn("resolveFx", handler)
        self.assertNotIn("currency_not_supported", handler)
