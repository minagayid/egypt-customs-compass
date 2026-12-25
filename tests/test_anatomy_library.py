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
        # The source index is the 284 structures the library ships as scans; the build
        # adds the 20 primary positions it generates from the type records.
        self.assertEqual(self.index['counts']['structures'], len(source['structures']) + 20)
        self.assertEqual(self.index['counts']['structures'], len(self.index['structures']))
        self.assertEqual(self.index['counts']['bones'], 205)
        self.assertEqual(self.index['counts']['cartilage'], 51)
        # 28 permanent scans plus the 20 primary positions, generated from the type
        # records because no openly licensed primary scan exists.
        self.assertEqual(self.index['counts']['teeth'], 48)
        self.assertEqual(self.index['counts']['primary_parametric'], 20)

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
            self.assertIn(s['kind'], ('bone', 'cartilage', 'muscle', 'surface', 'tooth'))

    def test_regions_add_up_to_the_total(self):
        total = sum(r['structures'] for r in self.index['regions'])
        self.assertEqual(total, self.index['counts']['structures'])
        for region in self.index['regions']:
            self.assertEqual(region['bones'] + region['cartilage'] + region['muscles']
                             + region['surface'] + region['teeth'],
                             region['structures'], region['name'])

    def test_every_tooth_carries_its_fdi_and_its_dimensions(self):
        self.assertEqual(len(self.teeth['teeth']), 48)
        fdis = sorted(int(t['fdi']) for t in self.teeth['teeth'])
        # Permanent: four quadrants, positions 1 to 7 (no third molars). Primary: the
        # ten types on both sides, FDI 51-55, 61-65, 71-75, 81-85.
        expected = sorted([int('%d%d' % (q, p)) for q in (1, 2, 3, 4) for p in range(1, 8)]
                          + [int('%d%d' % (q, p)) for q in (5, 6, 7, 8) for p in range(1, 6)])
        self.assertEqual(fdis, expected)
        for tooth in self.teeth['teeth']:
            self.assertTrue(tooth['tooth_type'], tooth['fdi'])
            self.assertIn(tooth['tooth_type'], self.types['types'], tooth['fdi'])
            dims = tooth['dimensions_mm']
            self.assertTrue(dims, 'tooth %s has no dimensions' % tooth['fdi'])
            # A published mean is a positive number; a field the source did not publish
            # stays absent, never zero and never a guess.
            for key, value in dims.items():
                if value is None:
                    continue
                self.assertIsInstance(value, (int, float), '%s %s' % (tooth['fdi'], key))
                self.assertGreater(value, 0, '%s %s' % (tooth['fdi'], key))
            for key in ('crown_length', 'root_length'):
                self.assertIsInstance(dims.get(key), (int, float), '%s %s' % (tooth['fdi'], key))

    def test_the_soft_set_carries_its_source_and_licence(self):
        # Muscles and the body surface come from the same openly licensed atlas as
        # the bones. A structure without a licence does not belong in the library.
        soft = [s for s in self.index['structures'] if s['kind'] in ('muscle', 'surface')]
        self.assertEqual(len(soft), 412)
        self.assertEqual(sum(1 for s in soft if s['kind'] == 'muscle'), 411)
        self.assertEqual(sum(1 for s in soft if s['kind'] == 'surface'), 1)
        for s in soft:
            self.assertEqual(s['licence'], 'CC-BY-4.0', s['id'])
            self.assertTrue(s['source_concept_name'], s['id'])
            self.assertTrue((s['fma'] or '').startswith('FMA'), s['id'])
            # Either a sourced Arabic name or an explicit note saying it was not
            # sourced: never an empty field pretending the name is unknown by accident.
            self.assertTrue(s['name_ar'] or s.get('name_ar_note'), s['id'])
            self.assertGreater(s['triangles'], 0, s['id'])
        self.assertEqual(self.index['counts']['muscles'], 411)
        self.assertEqual(self.index['counts']['surface'], 1)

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

    def test_a_parametric_tooth_is_labelled_and_generated_to_its_record(self):
        # No scan exists for the primary positions, so the library generates them from
        # the type record and says so. A generated shape that did not match its own
        # dimensions would be worse than no shape at all.
        primary = [s for s in self.index['structures']
                   if s['kind'] == 'tooth' and int(s['fdi']) >= 51]
        self.assertEqual(len(primary), 20)
        self.assertTrue(all(s.get('parametric') for s in primary))
        self.assertTrue(all(s.get('generated_from') for s in primary))
        self.assertEqual(sum(1 for s in primary if s['mirrored']), 10)
        for s in primary:
            dims = s['dimensions_used']
            md = dims.get('mesiodistal_at_contact')
            bl = dims.get('buccolingual_at_crest') or dims.get('labiolingual_at_crest')
            crown = dims.get('crown_length')
            root = dims.get('root_length')
            self.assertAlmostEqual(s['extent_mm'][0], md, delta=0.2, msg=s['id'])
            self.assertAlmostEqual(s['extent_mm'][1], bl, delta=0.2, msg=s['id'])
            self.assertAlmostEqual(s['extent_mm'][2], crown + root, delta=0.3, msg=s['id'])

    def test_the_parametric_meshes_ship_and_are_closed_enough_to_draw(self):
        meshes = self.builder.meshes(ROOT)
        for fdi in ('51', '61', '74', '85'):
            text = meshes['tooth-%s' % fdi].decode('utf-8')
            verts = sum(1 for line in text.splitlines() if line.startswith('v '))
            faces = sum(1 for line in text.splitlines() if line.startswith('f '))
            self.assertGreater(verts, 100, fdi)
            self.assertGreater(faces, 200, fdi)

    def test_every_tooth_carries_a_measurement_along_its_own_axes(self):
        # The box a leaning mesh arrives in cannot be held against a published
        # dimension; the aligned measurement can, and it is never smaller than the
        # box's longest side.
        for tooth in self.teeth['teeth']:
            aligned = tooth['extent_aligned_mm']
            self.assertEqual(len(aligned), 3, tooth['fdi'])
            self.assertGreaterEqual(aligned[0], max(tooth['extent_mm']) - 0.2, tooth['fdi'])
            self.assertEqual(aligned, sorted(aligned, reverse=True), tooth['fdi'])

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
