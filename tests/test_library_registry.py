"""One schema for the dental registry and the prosthetics catalog.

cad.library-registry.v1 is shared so a page reads both without a special case, and its
`kind` is a closed vocabulary: anatomy-reference, parametric-model, research-software. The
prosthetics catalog defines all three and says a consumer must reject a value it does not
know, loudly. This checks that, against the published catalog itself.

The dental registry is the other adopter. It is not in this repository yet - the page fetches
it from the Denta Loop asset data, which this clone does not carry - so the dental side is
exercised here through a catalog of the same shape, and the test looks for the real file and
validates it the moment it appears.
"""
import json
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'scripts'))

import library_registry as registry  # noqa: E402

PROSTHETICS = ROOT / 'tests' / 'fixtures' / 'registry' / 'prosthetics-catalog.json'
DENTAL_CANDIDATES = (
    ROOT / 'site-static' / 'assets' / 'data' / 'dental-catalog.json',
    ROOT / 'site-static' / 'assets' / 'data' / 'catalog.json',
    ROOT / 'data' / 'dentaloop' / 'catalog.json',
    ROOT / 'data' / 'dental' / 'catalog.json',
)

KINDS_BLOCK = {
    'anatomy-reference': 'Measured anatomy from a published source.',
    'parametric-model': 'Geometry generated from published measurements by a script.',
    'research-software': 'Code, not geometry.',
    '_rule': ('kind is a closed vocabulary. A consumer must reject a value it does not know, '
              'loudly, rather than accepting it.'),
}


def dental_shaped():
    """A dental registry of the published shape, for the adopter that is not in this clone."""
    return {
        'schema': registry.SCHEMA,
        'version': 1,
        'application': 'dental',
        'kinds': dict(KINDS_BLOCK),
        'assets': [
            {'id': 'tooth-types', 'title': 'Tooth types', 'kind': 'anatomy-reference',
             'license': 'CC BY 4.0', 'licenseUrl': 'https://creativecommons.org/licenses/by/4.0/'},
            {'id': 'primary-teeth', 'title': 'Primary dentition, generated', 'kind': 'parametric-model',
             'license': 'CC BY 4.0', 'licenseUrl': 'https://creativecommons.org/licenses/by/4.0/',
             'coverage': {'population': 'published crown and root dimensions, not a patient'}},
            {'id': 'viewer', 'title': 'Eight-language viewer', 'kind': 'research-software'},
        ],
    }


class RegistrySchema(unittest.TestCase):
    def test_the_published_prosthetics_catalog_validates(self):
        catalog = json.loads(PROSTHETICS.read_text(encoding='utf-8'))
        registry.validate(catalog, 'prosthetics')
        self.assertEqual({a['kind'] for a in catalog['assets']} - set(registry.KINDS), set())

    def test_a_dental_shaped_catalog_validates_against_the_same_schema(self):
        catalog = dental_shaped()
        registry.validate(catalog, 'dental')
        self.assertEqual(catalog['schema'], registry.SCHEMA)

    def test_the_real_dental_registry_validates_when_it_is_present(self):
        for path in DENTAL_CANDIDATES:
            if path.is_file():
                registry.validate(json.loads(path.read_text(encoding='utf-8')), str(path))
                return
        self.skipTest(
            'blocked on the DentaLoop marketplace lane, which owns the dental registry '
            '(its todo: the DentaLoop marketplace). No dental registry is committed yet, so '
            'there is no file to point at; this test validates the real one automatically as '
            'soon as it lands at one of DENTAL_CANDIDATES.')

    def test_an_unknown_kind_is_rejected_loudly(self):
        catalog = dental_shaped()
        catalog['assets'][0]['kind'] = 'anatomy_reference'   # underscore instead of hyphen
        with self.assertRaises(registry.RegistryError) as caught:
            registry.validate(catalog, 'dental')
        self.assertIn('anatomy_reference', str(caught.exception))
        self.assertIn('parametric-model', str(caught.exception))

    def test_a_kind_the_vocabulary_does_not_define_is_rejected(self):
        catalog = dental_shaped()
        catalog['kinds']['scanned-anatomy'] = 'A value someone invented.'
        with self.assertRaises(registry.RegistryError) as caught:
            registry.validate(catalog, 'dental')
        self.assertIn('scanned-anatomy', str(caught.exception))

    def test_a_vocabulary_without_the_rejection_rule_is_rejected(self):
        catalog = dental_shaped()
        del catalog['kinds']['_rule']
        with self.assertRaises(registry.RegistryError):
            registry.validate(catalog, 'dental')

    def test_a_parametric_model_must_name_its_population(self):
        catalog = dental_shaped()
        del catalog['assets'][1]['coverage']
        with self.assertRaises(registry.RegistryError) as caught:
            registry.validate(catalog, 'dental')
        self.assertIn('population', str(caught.exception))

    def test_a_geometry_asset_must_carry_its_licence(self):
        catalog = dental_shaped()
        del catalog['assets'][0]['licenseUrl']
        with self.assertRaises(registry.RegistryError):
            registry.validate(catalog, 'dental')


if __name__ == '__main__':
    unittest.main()
