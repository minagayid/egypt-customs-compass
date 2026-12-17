"""The medicine suggestion on the intake form, checked in the built pages.

A suggestion that arrives without the sentence that qualifies it reads as
advice, so the note is asserted next to the list, in both languages.
"""
import json
import re
import subprocess
import sys
import tempfile
import unittest
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


class BuiltHomzPages(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.TemporaryDirectory()
        cls.zip_path = Path(cls.tmp.name) / 'atlas.zip'
        subprocess.run([sys.executable, 'scripts/build-atlas.py', str(cls.zip_path)],
                       cwd=ROOT, check=True, capture_output=True)
        with zipfile.ZipFile(cls.zip_path) as z:
            cls.names = set(z.namelist())
            cls.en = z.read('homzdoctor/index.html').decode('utf-8')
            cls.ar = z.read('ar/homzdoctor/index.html').decode('utf-8')
            cls.js = z.read('site/homzdoctor.js').decode('utf-8')
            cls.css = z.read('site/site.css').decode('utf-8')
            index = json.loads(z.read('data/drugs/us/index.json').decode('utf-8'))
            shard = json.loads(z.read('data/drugs/us/g-me.json').decode('utf-8'))
        cls.index, cls.shard = index, shard

    @classmethod
    def tearDownClass(cls):
        cls.tmp.cleanup()

    def test_the_store_ships_in_the_bundle(self):
        self.assertIn('data/drugs/us/index.json', self.names)
        self.assertEqual(len(self.index['shards']), 293)
        self.assertTrue(any(r['generic_name'].lower().startswith('metformin') for r in self.shard))

    def test_list_and_note_sit_in_the_same_field(self):
        for page in (self.en, self.ar):
            field = re.search(r'<textarea id="hd-meds".*?</div>', page, re.S).group(0)
            self.assertIn('id="hd-drug-list"', field)
            self.assertIn('id="hd-drug-note"', field)
            self.assertIn('role="listbox"', field)
            self.assertIn('aria-controls="hd-drug-list"', field)

    def test_the_note_says_what_it_is_not_and_what_licence_allows_it(self):
        for page in (self.en, self.ar):
            self.assertIn('CC0 1.0', page)
            self.assertIn('NLM', page)
            self.assertIn('openFDA', page)
            self.assertIn('{coverage}', page)
        self.assertIn('not clinical guidance', self.en)
        self.assertIn('not validated for clinical decisions', self.en)
        self.assertIn('Egyptian trade names differ', self.en)
        self.assertIn('مش إرشاد طبي', self.ar)
        self.assertIn('الأسماء التجارية المصرية مختلفة', self.ar)

    def test_the_snapshot_date_comes_from_the_store_not_from_copy(self):
        self.assertRegex(self.index['coverage'], r'^openfda-ndc:\d{4}-\d{2}-\d{2} \(\d+ listed products\)$')
        self.assertNotIn('openfda-ndc:2026', self.en)
        self.assertIn("'{coverage}'", self.js)
        self.assertTrue("/data/drugs/us/" in self.js, 'the page must read the store, not a copied date')
        self.assertTrue("STORE + 'index.json'" in self.js, 'the snapshot comes from the store index')

    def test_latin_runs_inside_arabic_prose_are_isolated(self):
        note = re.search(r'<div id="hd-drug-note"[^>]*>(.*?)</div>', self.ar, re.S).group(1)
        for run in ('openFDA', 'CC0 1.0', 'RxCUI', 'NLM', '{coverage}'):
            self.assertIn(f'<bdi dir="ltr">{run}</bdi>', note)

    def test_suggestions_are_read_only_and_stay_on_the_page(self):
        self.assertNotIn('XMLHttpRequest', self.js)
        self.assertIn("credentials: 'omit'", self.js)
        self.assertIn('hd-drugs', self.css)
        self.assertIn('hd-drug-note', self.css)


if __name__ == '__main__':
    unittest.main()
