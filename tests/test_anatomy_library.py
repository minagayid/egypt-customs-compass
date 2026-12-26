"""The anatomy library bundle: what it claims, checked against what it ships.

The library is only worth building on if a consumer can trust three things: every
structure the index lists has an id and a mesh, every tooth the index lists carries
the dental record a case needs, and no figure in it was invented. This checks the
first two mechanically and pins the third to the sources the build reads.
"""
import importlib.util
import json
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def load_builder_ontology():
    path = ROOT / 'scripts' / 'build-anatomy-ontology.py'
    spec = importlib.util.spec_from_file_location('build_anatomy_ontology', path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def load_builder():
    path = ROOT / 'scripts' / 'build-anatomy-library.py'
    spec = importlib.util.spec_from_file_location('build_anatomy_library', path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


class SourceIndexCounts(unittest.TestCase):
    """The source index's own counts block, checked against the rows it sits in.

    The block said 697 structures and 206 bones while the file held 698 rows and 207
    bones: the library grew and the summary did not. Nothing reads it for the served
    page - the build counts the structure list it ships - but a wrong number in a data
    file is trusted by the next person who opens it, which is exactly what the 716 in a
    page description did this morning. A block checked against its own file cannot drift.
    """

    def setUp(self):
        self.source = json.loads((ROOT / 'data' / 'anatomy' / 'index.json').read_text(encoding='utf-8'))

    def test_the_block_counts_the_rows_it_sits_in(self):
        rows = self.source['structures']
        kinds = {}
        for row in rows:
            kinds[row['kind']] = kinds.get(row['kind'], 0) + 1
        block = self.source['counts']
        # Say which side moved: the row count or the block.
        self.assertEqual(block['structures'], len(rows),
                         'the counts block says %d structures, the file holds %d rows'
                         % (block['structures'], len(rows)))
        self.assertEqual(block['bones'], kinds.get('bone', 0),
                         'the counts block says %d bones, the rows hold %d'
                         % (block['bones'], kinds.get('bone', 0)))
        self.assertEqual(block['cartilage'], kinds.get('cartilage', 0))
        self.assertEqual(block['teeth'], kinds.get('tooth', 0))

    def test_the_block_is_not_a_claim_about_the_built_library(self):
        # The built library adds the 20 primary teeth, so the two numbers must differ by
        # exactly that: if they ever agree, somebody has made the source block describe
        # the build and the build's own count is the thing to look at.
        rows = len(self.source['structures'])
        self.assertEqual(rows + 20, 718)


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
        self.assertEqual(self.index["counts"]["bones"], 207)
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
        # The build derives every region from the release's trees now, and refuses to run
        # without them. This fixture was written before that requirement existed, so it built
        # a tree the builder could not start on: the two tests below errored at the door with
        # "no anatomy ontology" instead of checking the primary dentition. The fixture copies
        # what the build reads, the same way it copies the index and the tooth types.
        import shutil
        shutil.copytree(root / 'data' / 'anatomy' / 'ontology', base / 'ontology')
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


class AnatomyRegions(unittest.TestCase):
    """Every region comes from the release's own trees, and the bridge is auditable.

    The library used to carry a hand-typed region per row. Because a row carried no parent,
    the only way to place a structure was a substring of its name, and every muscle belly's
    IS-A parent is the concept "head of muscle organ" - so 40 muscles were filed under the
    skull. These tests pin the replacement: regions are derived, the bridge from a release
    concept to a region is data with a source on every row, and a row that disagrees with
    the derivation stops the build.
    """

    @classmethod
    def setUpClass(cls):
        cls.builder = load_builder()
        cls.index = json.loads((ROOT / 'data' / 'anatomy' / 'index.json').read_text(encoding='utf-8'))
        cls.rows = cls.index['structures']
        cls.ontology = cls.builder.load_ontology(ROOT)
        cls.regions = json.loads((ROOT / 'data' / 'anatomy' / 'ontology' / 'regions.json')
                                 .read_text(encoding='utf-8'))
        cls.by_name = {row['name_en']: row for row in cls.rows}

    def region(self, name):
        row = self.by_name[name]
        region, _basis = self.builder.derive_region(row, self.ontology)
        return region

    def test_every_row_is_placed_and_agrees_with_the_derivation(self):
        derived, unplaced, disagreements = self.builder.region_audit(self.rows, self.ontology)
        self.assertEqual(unplaced, [])
        self.assertEqual(disagreements, [])
        self.assertEqual(len(derived), len(self.rows))

    def test_no_muscle_sits_outside_its_parent_muscles_region(self):
        parts = 0
        for row in self.rows:
            if row['kind'] != 'muscle':
                continue
            chain = self.builder.ancestors(self.ontology, row['fma_id'])
            parent = self.builder.parent_muscle(row, chain, self.ontology)
            if not parent:
                continue
            parts += 1
            region, _basis = self.builder.derive_region(row, self.ontology)
            self.assertEqual(region, self.ontology['parent_muscles'][parent]['region'],
                             '%s (%s) is a part of %s' % (row['id'], row['name_en'], parent))
        self.assertGreaterEqual(parts, 40, 'the belly rows should resolve to a parent muscle')

    def test_no_belly_is_filed_under_the_skull(self):
        for row in self.rows:
            if row['kind'] != 'muscle':
                continue
            concept = (row.get('source_concept_name') or '').lower()
            if ' head of ' not in ' %s ' % concept and not concept.startswith('head of '):
                continue
            if row['id'].endswith('inferior-oblique'):
                continue  # a head-position muscle of the eye, not a belly of another muscle
            self.assertNotEqual(self.region(row['name_en']), 'Skull',
                                '%s is a belly of another muscle' % row['id'])

    def test_the_pectoralis_major_pair(self):
        for name in ('Abdominal part of left pectoralis major', 'Abdominal part of right pectoralis major',
                     'Clavicular part of left pectoralis major', 'Clavicular part of right pectoralis major'):
            self.assertEqual(self.region(name), 'Thorax', name)

    def test_the_head_muscles_stay_under_the_skull(self):
        for name in ('Left superior rectus', 'Right genioglossus', 'Left levator veli palatini',
                     'Uvular muscle'):
            self.assertEqual(self.region(name), 'Skull', name)

    def test_the_skull_region_holds_only_genuine_head_muscles(self):
        skull = [row for row in self.rows if row['kind'] == 'muscle' and row['region'] == 'Skull']
        self.assertEqual(len(skull), 23)
        for row in skull:
            chain = self.builder.ancestors(self.ontology, row['fma_id'])
            self.assertTrue(any(name in ('muscle of head', 'muscle of face', 'muscle of tongue',
                                         'muscle of palate') for _t, _c, name in chain), row['id'])

    def test_the_limb_grouping_does_not_hide_a_muscle_from_its_limb(self):
        for name in ('Acromial part of left deltoid', 'Right supraspinatus', 'Left teres major',
                     'Right subscapularis'):
            self.assertEqual(self.region(name), 'Upper limb', name)
        for name in ('Left gluteus maximus', 'Right piriformis', 'Left iliacus',
                     'Right tensor fasciae latae'):
            self.assertEqual(self.region(name), 'Lower limb', name)

    def test_the_clavicular_decision_is_recorded(self):
        major = next(row for row in self.regions['parent_muscles'] if row['muscle'] == 'pectoralis major')
        self.assertIn('clavicular', major['source'])
        self.assertEqual(major['region'], 'Thorax')

    def test_the_independent_table_agrees_row_by_row(self):
        import csv
        path = ROOT / 'data' / 'anatomy' / 'ontology' / 'muscle-region-fix.csv'
        with path.open(encoding='utf-8') as handle:
            rows = list(csv.DictReader(handle))
        self.assertEqual(len(rows), 40)
        for row in rows:
            structure = next(s for s in self.rows if s['id'] == row['structure_id'])
            region, _basis = self.builder.derive_region(structure, self.ontology)
            self.assertEqual(region, row['proposed_region'], row['structure_id'])

    def test_every_bridge_row_cites_a_source(self):
        for row in self.regions['parent_muscles']:
            self.assertTrue((row.get('source') or '').strip(), row)
        for row in self.regions['overrides']:
            self.assertTrue((row.get('source') or '').strip(), row)

    def test_the_generator_refuses_a_row_without_a_source(self):
        module = load_builder_ontology()
        doc = json.loads(json.dumps(self.regions))
        doc['parent_muscles'][0]['source'] = ''
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / 'regions.json'
            path.write_text(json.dumps(doc), encoding='utf-8')
            with self.assertRaises(SystemExit):
                module.authored(path)

    def test_a_hand_typed_region_stops_the_build(self):
        rows = [dict(row) for row in self.rows]
        target = next(row for row in rows if row['id'] == 'mus-left-gluteus-maximus')
        target['region'] = 'Skull'
        target['region_ar'] = 'الجمجمة'
        _derived, _unplaced, disagreements = self.builder.region_audit(rows, self.ontology)
        self.assertTrue(any('mus-left-gluteus-maximus' in line for line in disagreements),
                        'a typed region has to be caught')
