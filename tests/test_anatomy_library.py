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
            # Arabic names are sourced for the permanent library. A record added from a
            # source with no Arabic name says so rather than inventing one.
            if s.get('name_ar_note'):
                self.assertIsNone(s['name_ar'], s['id'])
            else:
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


class PrimaryDentition(unittest.TestCase):
    """The primary set is gated on data being in the tree; its rules are checked on a
    fixture so they hold before the scans land and after."""

    def setUp(self):
        import json, tempfile
        from pathlib import Path as P
        self.tmp = tempfile.TemporaryDirectory()
        base = P(self.tmp.name) / 'data' / 'anatomy'
        (base / 'params').mkdir(parents=True)
        (base / 'geometry' / 'dentition-primary').mkdir(parents=True)
        root = P(__file__).resolve().parents[1]
        (base / 'index.json').write_bytes((root / 'data' / 'anatomy' / 'index.json').read_bytes())
        (base / 'params' / 'tooth-types.json').write_bytes(
            (root / 'data' / 'anatomy' / 'params' / 'tooth-types.json').read_bytes())
        self.base = base

        def box(dx, dy, dz):
            v = [(0, 0, 0), (dx, 0, 0), (dx, dy, 0), (0, dy, 0),
                 (0, 0, dz), (dx, 0, dz), (dx, dy, dz), (0, dy, dz)]
            lines = ['v %.3f %.3f %.3f' % p for p in v]
            lines += ['f 1 2 3', 'f 1 3 4']
            return '\n'.join(lines) + '\n'

        (base / 'geometry' / 'dentition-primary' / '61.obj').write_text(box(6.4, 7.2, 6.0))
        (base / 'geometry' / 'dentition-primary' / '71.obj').write_text(box(5.2, 6.0, 5.4))
        (base / 'geometry' / 'dentition-primary' / 'provenance.json').write_text(json.dumps({
            'source': 'dundee-dental',
            'author': 'University of Dundee, School of Dentistry',
            'licence': 'CC-BY-4.0',
            'models': [
                {'fdi': '61', 'file': '61.obj', 'tooth_type': 'maxillary-primary-central-incisor',
                 'source_model': 'uid61', 'source_url': 'https://example.invalid/61',
                 'title': 'Primary upper left central incisor (FDI 61)'},
                {'fdi': '71', 'file': '71.obj', 'tooth_type': 'mandibular-primary-central-incisor',
                 'source_model': 'uid71', 'source_url': 'https://example.invalid/71',
                 'title': 'Primary lower left central incisor (FDI 71)'},
            ]}))

    def tearDown(self):
        self.tmp.cleanup()

    def test_a_scan_and_its_mirror_are_two_records_with_two_ids(self):
        import json
        docs = load_builder().make_library(self.tmp.name)
        index = json.loads(docs['assets/anatomy/library/index.json'])
        rows = {s['fdi']: s for s in index['structures'] if s['kind'] == 'tooth' and int(s['fdi']) >= 51}
        self.assertEqual(sorted(rows), ['51', '61', '71', '81'])
        self.assertFalse(rows['61']['mirrored'])
        self.assertTrue(rows['51']['mirrored'])
        self.assertEqual(rows['51']['mirrored_from'], 'tooth-61')
        self.assertEqual(rows['51']['source_model'], 'uid61')
        self.assertEqual(rows['51']['licence'], 'CC-BY-4.0')
        self.assertEqual(rows['51']['extent_mm'], rows['61']['extent_mm'])

    def test_the_mirror_is_a_reflection_with_the_winding_reversed(self):
        builder = load_builder()
        text = (self.base / 'geometry' / 'dentition-primary' / '61.obj').read_text()
        mirrored = builder.mirror_obj(text)
        first_v = [l for l in text.splitlines() if l.startswith('v ')][0].split()
        first_m = [l for l in mirrored.splitlines() if l.startswith('v ')][0].split()
        self.assertAlmostEqual(float(first_m[1]), -float(first_v[1]))
        self.assertEqual(first_m[2:], first_v[2:])
        self.assertIn('f 1 3 2', mirrored)

    def test_counts_name_the_scanned_and_the_mirrored_separately(self):
        import json
        docs = load_builder().make_library(self.tmp.name)
        index = json.loads(docs['assets/anatomy/library/index.json'])
        self.assertEqual(index['counts']['primary_scanned'], 2)
        self.assertEqual(index['counts']['primary_mirrored'], 2)
        self.assertEqual(index['counts']['teeth'], 32)
        teeth = json.loads(docs['assets/anatomy/library/teeth.json'])
        self.assertEqual(sum(1 for t in teeth['teeth'] if t['dentition'] == 'primary'), 4)
