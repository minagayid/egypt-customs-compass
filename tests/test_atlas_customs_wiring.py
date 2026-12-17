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
