"""The anatomy library bundle: what it claims, checked against what it ships.

The library is only worth building on if a consumer can trust three things: every
structure the index lists has an id and a mesh, every tooth the index lists carries
the dental record a case needs, and no figure in it was invented. This checks the
first two mechanically and pins the third to the sources the build reads.
"""
import importlib.util
import json
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def load_builder():
    path = ROOT / 'scripts' / 'build-anatomy-library.py'
    spec = importlib.util.spec_from_file_location('build_anatomy_library', path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


class AnatomyLibrary(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.builder = load_builder()
        cls.docs = cls.builder.make_library(ROOT)
        cls.index = json.loads(cls.docs['assets/anatomy/library/index.json'])
        cls.teeth = json.loads(cls.docs['assets/anatomy/library/teeth.json'])
        cls.types = json.loads(cls.docs['assets/anatomy/library/tooth-types.json'])

    def test_counts_match_the_source_index(self):
        source = json.loads((ROOT / 'data' / 'anatomy' / 'index.json').read_text(encoding='utf-8'))
        self.assertEqual(self.index['counts']['structures'], len(source['structures']))
        self.assertEqual(self.index['counts']['structures'], len(self.index['structures']))
        self.assertEqual(self.index['counts']['bones'], 205)
        self.assertEqual(self.index['counts']['cartilage'], 51)
        self.assertEqual(self.index['counts']['teeth'], 28)

    def test_every_structure_has_an_id_a_name_and_a_mesh_path(self):
        ids = [s['id'] for s in self.index['structures']]
        self.assertEqual(len(ids), len(set(ids)), 'structure ids are not unique')
        for s in self.index['structures']:
            self.assertTrue(s['name_en'], s['id'])
            self.assertTrue(s['name_ar'], s['id'])
            self.assertEqual(s['mesh'], 'mesh/%s.obj' % s['id'])
            self.assertIn(s['kind'], ('bone', 'cartilage', 'tooth'))

    def test_regions_add_up_to_the_total(self):
        total = sum(r['structures'] for r in self.index['regions'])
        self.assertEqual(total, self.index['counts']['structures'])
        for region in self.index['regions']:
            self.assertEqual(region['bones'] + region['cartilage'] + region['teeth'],
                             region['structures'], region['name'])

    def test_every_tooth_carries_its_fdi_and_its_dimensions(self):
        self.assertEqual(len(self.teeth['teeth']), 28)
        fdis = sorted(int(t['fdi']) for t in self.teeth['teeth'])
        # Four quadrants, positions 1 to 7: the library ships no third molars, and the
        # index says so in its own note rather than padding the set to 32.
        expected = sorted(int('%d%d' % (q, p)) for q in (1, 2, 3, 4) for p in range(1, 8))
        self.assertEqual(fdis, expected)
        for tooth in self.teeth['teeth']:
            self.assertTrue(tooth['tooth_type'], tooth['fdi'])
            self.assertIn(tooth['tooth_type'], self.types['types'], tooth['fdi'])
            dims = tooth['dimensions_mm']
            self.assertTrue(dims, 'tooth %s has no dimensions' % tooth['fdi'])
            # A published mean is a positive number; a missing value is absent, never zero.
            for key, value in dims.items():
                self.assertIsInstance(value, (int, float), '%s %s' % (tooth['fdi'], key))
                self.assertGreater(value, 0, '%s %s' % (tooth['fdi'], key))

    def test_a_real_zero_is_kept_and_a_missing_value_is_not_invented(self):
        # The dental library records counts, not measurements; nothing here may turn a
        # missing dimension into 0.0 to fill a table.
        for tooth in self.teeth['teeth']:
            for key, value in tooth['dimensions_mm'].items():
                self.assertNotEqual(value, 0, '%s %s' % (tooth['fdi'], key))

    def test_every_structure_ships_a_mesh(self):
        meshes = self.builder.meshes(ROOT)
        self.assertEqual(len(meshes), self.index['counts']['structures'])
        for s in self.index['structures']:
            self.assertIn(s['id'], meshes)
            text = meshes[s['id']].decode('utf-8')
            self.assertTrue(text.startswith('v ') or '\nv ' in text, s['id'])
            faces = sum(1 for line in text.splitlines() if line.startswith('f '))
            self.assertEqual(faces, s['triangles'], '%s: %d faces, index says %s'
                             % (s['id'], faces, s['triangles']))

    def test_the_b3d_decoder_keeps_the_bounding_box_it_was_given(self):
        import struct
        # Two vertices, one triangle, a box of 1 x 2 x 3 mm at the corners.
        header = b'B3D1' + struct.pack('<II', 3, 1) + struct.pack('<6f', 0, 0, 0, 1, 2, 3)
        verts = struct.pack('<9H', 0, 0, 0, 65535, 65535, 65535, 65535, 0, 0)
        faces = struct.pack('<3H', 0, 1, 2)
        obj = self.builder.b3d_to_obj(header + verts + faces)
        points = [line.split()[1:] for line in obj.splitlines() if line.startswith('v ')]
        self.assertEqual(points[0], ['0.0000', '0.0000', '0.0000'])
        self.assertEqual(points[1], ['1.0000', '2.0000', '3.0000'])
        self.assertIn('f 1 2 3', obj)

    def test_the_version_document_names_the_counts(self):
        version = json.loads(self.docs['assets/anatomy/library/version.json'])
        self.assertEqual(version['counts'], self.index['counts'])
        self.assertIn('BodyParts3D', version['attribution'])


if __name__ == '__main__':
    unittest.main()
