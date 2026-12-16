"""The drug dictionary loaders, and the rules that keep an unlicensed or
unvetted field out of a published store."""
import json
import subprocess
import sys
import tempfile
import unittest
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'scripts'))
from drug_loaders import base, openfda_ndc  # noqa: E402


def ndc_archive(path, records, last_updated='20261216'):
    doc = {'meta': {'last_updated': last_updated}, 'results': records}
    with zipfile.ZipFile(path, 'w') as z:
        z.writestr('drug-ndc-0001-of-0001.json', json.dumps(doc))
    return path


def norm(generic, brand, form='TABLET', strength='500 mg/1', rxcui=None, ndc_count=1):
    """A row in the shape the loader hands to Store, not a raw openFDA record."""
    return {
        'generic_name': generic,
        'brand_names': [brand],
        'ingredients': [[generic.upper(), strength]],
        'dosage_form': form,
        'route': ['ORAL'],
        'product_type': 'HUMAN PRESCRIPTION DRUG',
        'marketing_category': 'ANDA',
        'first_marketed': '2019-01-02',
        'ndc_count': ndc_count,
        'rxcui': rxcui or [],
        'pharm_class': ['Biguanide [EPC]'],
    }


def rec(generic, brand, form='TABLET', strength='500 mg/1', rxcui=None, ndc_count=1):
    return {
        'generic_name': generic,
        'brand_name_base': brand,
        'dosage_form': form,
        'route': ['ORAL'],
        'product_type': 'HUMAN PRESCRIPTION DRUG',
        'marketing_category': 'ANDA',
        'marketing_start_date': '20190102',
        'active_ingredients': [{'name': generic.upper(), 'strength': strength}],
        'openfda': {'rxcui': rxcui or [], 'pharm_class_epc': ['Biguanide [EPC]']},
        'finished': True,
    }


class LicenceGate(unittest.TestCase):
    def test_declared_source_has_a_licence_record(self):
        src = base.check_licence('openfda-ndc')
        self.assertEqual(src['redistribution'], 'allowed')
        self.assertIn('CC0', src['licence'])

    def test_undeclared_source_is_refused(self):
        with self.assertRaises(base.LicenceError) as ctx:
            base.check_licence('some-other-database')
        self.assertIn('not declared', str(ctx.exception))

    def test_non_redistributable_source_is_refused(self):
        register = {'sources': {'locked': {'redistribution': 'not-allowed'}}}
        with tempfile.TemporaryDirectory() as tmp:
            p = Path(tmp) / 'sources.json'
            p.write_text(json.dumps(register), encoding='utf-8')
            original = base.SOURCES
            base.SOURCES = p
            try:
                with self.assertRaises(base.LicenceError) as ctx:
                    base.check_licence('locked')
                self.assertIn('cannot go into a published open-source product', str(ctx.exception))
            finally:
                base.SOURCES = original

    def test_store_refuses_a_field_we_never_vetted(self):
        store = base.Store('US', base.declared_sources())
        row = {'generic_name': 'Metformin', 'prescriber_notes': 'give with food'}
        with self.assertRaises(ValueError):
            store.add(row, 'openfda-ndc')


class Loader(unittest.TestCase):
    def test_skips_unfinished_and_ingredient_less_products(self):
        with tempfile.TemporaryDirectory() as tmp:
            z = ndc_archive(Path(tmp) / 'ndc.zip', [
                rec('Metformin', 'Metformin'),
                dict(rec('Ghost', 'Ghost'), finished=False),
                dict(rec('Empty', 'Empty'), active_ingredients=[]),
            ])
            rows = openfda_ndc.rows(z)
        self.assertEqual([r['generic_name'] for r, _ in rows], ['Metformin'])

    def test_rows_only_carry_vetted_fields(self):
        with tempfile.TemporaryDirectory() as tmp:
            z = ndc_archive(Path(tmp) / 'ndc.zip', [rec('Metformin', 'Glucophage')])
            rows = openfda_ndc.rows(z)
        self.assertEqual(set(rows[0][0]) - set(base.ALLOWED_FIELDS), set())

    def test_coverage_names_the_export_date(self):
        with tempfile.TemporaryDirectory() as tmp:
            z = ndc_archive(Path(tmp) / 'ndc.zip', [rec('Metformin', 'Metformin')])
            rows = openfda_ndc.rows(z)
        self.assertEqual(openfda_ndc.coverage(rows[0][1], len(rows)),
                         'openfda-ndc:2026-12-16 (1 listed products)')


class Store(unittest.TestCase):
    def test_same_product_from_two_labelers_is_one_line(self):
        store = base.Store('US', base.declared_sources())
        store.add(norm('Metformin', 'Metformin'), 'openfda-ndc')
        store.add(norm('Metformin', 'Metformin'), 'openfda-ndc')
        self.assertEqual(len(store.rows), 1)
        self.assertEqual(next(iter(store.rows.values()))['ndc_count'], 2)

    def test_brands_and_rxcui_merge_across_labelers(self):
        store = base.Store('US', base.declared_sources())
        store.add(norm('Metformin', 'Glucophage', rxcui=['6809']), 'openfda-ndc')
        store.add(norm('Metformin', 'Fortamet', rxcui=['860974']), 'openfda-ndc')
        row = next(iter(store.rows.values()))
        self.assertEqual(row['brand_names'], ['Fortamet', 'Glucophage'])
        self.assertEqual(row['rxcui'], ['6809', '860974'])

    def test_strength_and_form_keep_products_apart(self):
        store = base.Store('US', base.declared_sources())
        store.add(norm('Metformin', 'Metformin', strength='500 mg/1'), 'openfda-ndc')
        store.add(norm('Metformin', 'Metformin', strength='1000 mg/1'), 'openfda-ndc')
        self.assertEqual(len(store.rows), 2)

    def test_shard_is_the_first_two_letters(self):
        self.assertEqual(base.bucket('Metformin'), 'me')
        self.assertEqual(base.bucket('5-FU'), 'fu')
        self.assertEqual(base.bucket('X'), 'xx')

    def test_index_lists_every_shard_it_wrote(self):
        store = base.Store('US', base.declared_sources())
        store.add(norm('Metformin', 'Metformin'), 'openfda-ndc')
        store.add(norm('Aspirin', 'Bayer'), 'openfda-ndc')
        with tempfile.TemporaryDirectory() as tmp:
            lines, shards = store.write(tmp, 'openfda-ndc:2026-12-16 (2 listed products)')
            index = json.loads((Path(tmp) / 'index.json').read_text(encoding='utf-8'))
            for shard in index['shards'].values():
                self.assertTrue((Path(tmp) / shard).is_file(), shard)
            total = sum(len(json.loads((Path(tmp) / s).read_text(encoding='utf-8')))
                        for s in index['shards'].values())
        self.assertEqual((lines, shards, total), (2, 2, 2))
        self.assertEqual(index['coverage'], 'openfda-ndc:2026-12-16 (2 listed products)')
        self.assertTrue(any('no machine-readable product file' in n for n in index['not_included']))


class StoresAreCommittable(unittest.TestCase):
    """The failure that shipped an empty EU selector: a store the manifest
    advertises whose files .gitignore hides. This test asks git, not a glob."""

    def ignored(self, path):
        probe = subprocess.run(['git', 'rev-parse', '--git-dir'], cwd=ROOT,
                               capture_output=True, text=True)
        self.assertEqual(
            probe.returncode, 0,
            'this test asks git which store files are ignored, so it needs a git '
            'checkout: run the suite from a clone, not from an exported archive or a '
            'container build that copies files without .git ('
            + (probe.stderr or '').strip() + ')')
        out = subprocess.run(['git', 'check-ignore', '-q', path], cwd=ROOT)
        return out.returncode == 0

    def test_shipping_stores_are_not_ignored(self):
        for path in ('data/tariffs/eu/chapters/ch-06.json',
                     'data/tariffs/us/chapters/ch-01.json',
                     'data/drugs/us/index.json',
                     'data/drugs/us/g-ac.json'):
            self.assertFalse(self.ignored(path), f'{path} is ignored and would not ship')

    def test_only_the_uk_crawl_scratch_is_ignored(self):
        self.assertTrue(self.ignored('data/tariffs/gb/chapters/ch-01.json'))


if __name__ == '__main__':
    unittest.main()
