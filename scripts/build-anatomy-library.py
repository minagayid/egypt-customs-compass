"""Build the anatomy library into the site bundle.

The library itself lives in data/anatomy/: one index of every structure (bone,
cartilage, tooth), the parametric records, the licences and the geometry the
sources published. This script turns that into what a page and a project can
actually use:

  assets/anatomy/library/index.json        every structure, with an id, a name in
                                           English and Arabic, its region, its
                                           measured extent in millimetres, its
                                           mesh path and its licence
  assets/anatomy/library/teeth.json        the 28 teeth keyed by FDI, with crown,
                                           root, canal and cusp counts and the
                                           measured dimensions
  assets/anatomy/library/tooth-types.json  the 26 tooth types the parameters
                                           describe, trimmed to what a consumer
                                           needs, each value still carrying its
                                           source id and locator
  assets/anatomy/library/params/*.json     the parametric layer as published
                                           (landmarks, reference planes, skeleton
                                           counts, TotalSegmentator crosswalk)
  assets/anatomy/library/version.json      what this build contains, counted
  assets/anatomy/library/mesh/<id>.obj     one triangulated mesh per structure

Nothing here invents a number. Every dimension comes from data/anatomy, and a
structure whose record is absent keeps a null rather than a guess.
"""
from pathlib import Path
from zipfile import ZipFile
import gzip
import json
import re
import struct

LIBRARY_VERSION = '3.0.0'
SCHEMA = 'atlas-anatomy-library/3.0'
ATTRIBUTION = ('BodyParts3D, © The Database Center for Life Science licensed under '
               'CC Attribution 4.0 International. Coccyx mesh: Oregon State University | '
               'Ecampus, CC BY 4.0, from a model that states no imaging provenance and is not '
               'part of the BodyParts3D release.')
DENTAL_ATTRIBUTION = ('Dental parameters from dental-anatomy-library v0.5.1, with per-source '
                      'attribution in dental-anatomy-library-v0.5.1/manifest.sources.json.')
# What a reader may do with the meshes, settled at the licensor's own notice rather than at the
# CC BY-SA 2.1 Japan line that older BodyParts3D files still carry in their headers.
LICENCE_TERMS = ('Can I sell a product built on these meshes? Yes. Copy, remesh, decimate, fit and '
                 'sell them, including this library\'s decimated meshes and your own derivatives of '
                 'them. Carry the attribution string wherever the geometry or an image of it appears, '
                 'and the coccyx credit for the coccyx. No share-alike: your product does not have to '
                 'be licensed the same way, and nothing built on these meshes inherits one. The one '
                 'way to pick up older terms by accident is to take a BodyParts3D 3.0-era file or an '
                 'Anatomography render instead of this data.')

REGION_ORDER = ('Skull', 'Spine', 'Thorax', 'Abdomen', 'Shoulder girdle', 'Upper limb', 'Pelvis',
                'Lower limb', 'Neck', 'Muscles', 'Dentition', 'Surface')

# Which archive holds the mesh for each kind of structure. The muscle and surface
# set is the same BodyParts3D 4.0 release as the bones, taken from its IS-A tree.
ARCHIVES = {'bone': 'skeleton-bodyparts3d-obj.zip',
            'cartilage': 'cartilage-bodyparts3d-obj.zip',
            'muscle': 'muscle-bodyparts3d-obj.zip',
            'surface': 'muscle-bodyparts3d-obj.zip'}

# The regions come from BodyParts3D's own trees, not from a word in a name. Every row
# used to carry a hand-typed region, and because the row carried no parent the only way
# to place a structure was to look for a substring of its name: every muscle belly's IS-A
# parent is the concept "head of muscle organ", so the word "head" filed 40 of them under
# the skull. data/anatomy/ontology/ holds the release's IS-A and PART-OF edges trimmed to
# the concepts this library uses, the audited concept-to-region bridge, and the cases the
# trees cannot decide. scripts/build-anatomy-ontology.py rebuilds them from the release;
# this build only reads them, and stops when a structure cannot be placed.
ONTOLOGY = ('data', 'anatomy', 'ontology')
REGION_ANCHOR_TREES = ('isa', 'partof')
REGION_ARABIC = {
    'Skull': 'الجمجمة', 'Spine': 'العمود الفقري', 'Thorax': 'القفص الصدري',
    'Abdomen': 'البطن', 'Pelvis': 'الحوض', 'Shoulder girdle': 'حزام الكتف',
    'Upper limb': 'الطرف العلوي', 'Lower limb': 'الطرف السفلي', 'Neck': 'الرقبة',
    'Muscles': 'العضلات', 'Dentition': 'الأسنان', 'Surface': 'السطح',
}
# "short head of biceps brachii", "clavicular part of pectoralis major",
# "zone of quadriceps femoris": the muscle the row belongs to is named after "of".
PART_OF_MUSCLE = re.compile(r'^(?:(?P<qualifier>[a-z][a-z -]*?) )?(?:head|part|zone|region) of '
                            r'(?P<muscle>[a-z][a-z -]+)$')
SIDE_PREFIX = re.compile(r'^(?:left|right) (?=[a-z])')


class UnplacedRegion(Exception):
    """A structure the ontology cannot place. The build stops rather than guess."""


DIMENSION_KEYS = ('length_over_all', 'crown_length', 'root_length', 'mesiodistal_at_contact',
                  'mesiodistal_at_cervix', 'buccolingual_at_crest', 'curvature_cervical_line')


PRIMARY_DIR = ('geometry', 'dentition-primary')
# FDI positions the primary set covers, and the quadrant each mirrors onto.
PRIMARY_MIRROR = {'61': '51', '62': '52', '63': '53', '64': '54', '65': '55',
                  '71': '81', '72': '82', '73': '83', '74': '84', '75': '85'}


def obj_stats(text):
    """(extent_mm, triangles) from OBJ text: the bounding box the mesh itself has."""
    lo = [float('inf')] * 3
    hi = [float('-inf')] * 3
    faces = 0
    for line in text.splitlines():
        if line.startswith('v '):
            parts = line.split()
            for i in range(3):
                value = float(parts[i + 1])
                lo[i] = min(lo[i], value)
                hi[i] = max(hi[i], value)
        elif line.startswith('f '):
            faces += 1
    if faces == 0:
        raise ValueError('mesh has no faces')
    return [round(hi[i] - lo[i], 1) for i in range(3)], faces



def aligned_extent(text):
    """(extent along the mesh's own axes, triangles) for a tooth.

    A tooth mesh arrives in the orientation the atlas drew it in, which leans: the
    bounding box of a leaning tooth overstates its width and its length. This
    measures the mesh along its own principal axes instead, so the numbers can be
    compared with the published crown and root dimensions. Pure stdlib: covariance
    plus power iteration, no numpy in the build.
    """
    verts = []
    faces = 0
    for line in text.splitlines():
        if line.startswith('v '):
            parts = line.split()
            verts.append((float(parts[1]), float(parts[2]), float(parts[3])))
        elif line.startswith('f '):
            faces += 1
    if faces == 0 or len(verts) < 4:
        raise ValueError('mesh has no faces')
    n = float(len(verts))
    mean = [sum(v[i] for v in verts) / n for i in range(3)]
    centred = [(v[0] - mean[0], v[1] - mean[1], v[2] - mean[2]) for v in verts]
    cov = [[sum(c[i] * c[j] for c in centred) / n for j in range(3)] for i in range(3)]

    def power(matrix, seed):
        vec = list(seed)
        for _ in range(80):
            out = [sum(matrix[i][j] * vec[j] for j in range(3)) for i in range(3)]
            norm = sum(x * x for x in out) ** 0.5
            if norm < 1e-12:
                return None
            vec = [x / norm for x in out]
        return vec

    axes = []
    work = [row[:] for row in cov]
    for seed in ((0.4, 0.5, 0.75), (1.0, 0.0, 0.0), (0.0, 1.0, 0.0), (0.0, 0.0, 1.0)):
        vec = power(work, seed)
        if vec is None:
            continue
        if any(abs(sum(vec[i] * a[i] for i in range(3))) > 0.999 for a in axes):
            continue
        lam = sum(vec[i] * sum(work[i][j] * vec[j] for j in range(3)) for i in range(3))
        axes.append(vec)
        work = [[work[i][j] - lam * vec[i] * vec[j] for j in range(3)] for i in range(3)]
        if len(axes) == 3:
            break
    if len(axes) < 3:
        axes.append((0.0, 0.0, 1.0))
    extents = []
    for axis in axes[:3]:
        proj = [sum(c[i] * axis[i] for i in range(3)) for c in centred]
        extents.append(max(proj) - min(proj))
    extents.sort(reverse=True)
    return [round(e, 1) for e in extents], faces

def mirror_obj(text):
    """The same mesh across the midline: x negated, triangle winding reversed.

    A mirror is not a scan. Every record built from one says so in its own field,
    names the model it came from, and carries the same licence as that model.
    """
    out = ['# mirror of the left-side scan, generated by scripts/build-anatomy-library.py']
    for line in text.splitlines():
        if line.startswith('v '):
            parts = line.split()
            out.append('v %.4f %s %s' % (-float(parts[1]), parts[2], parts[3]))
        elif line.startswith('f '):
            parts = line.split()
            if len(parts) != 4:
                raise ValueError('expected triangulated faces')
            out.append('f %s %s %s' % (parts[1], parts[3], parts[2]))
        elif line.startswith('#'):
            continue
    return '\n'.join(out) + '\n'


def primary_models(base):
    """The primary-dentition scans, or None when none are in the tree."""
    path = Path(base) / PRIMARY_DIR[0] / PRIMARY_DIR[1] / 'provenance.json'
    if not path.is_file():
        return None
    return _load(path)


def _load_parametric():
    """The parametric tooth generator, loaded from beside this file.

    importlib rather than a plain import: the build runs this module both as a
    script and through importlib in the tests, and only one of those puts
    scripts/ on sys.path.
    """
    import importlib.util
    spec = importlib.util.spec_from_file_location('parametric_tooth',
                                                  Path(__file__).with_name('parametric_tooth.py'))
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def _load(path):
    return json.loads(Path(path).read_text(encoding='utf-8'))


def b3d_to_obj(data):
    """Decode a B3D1 mesh (quantised vertices inside a float32 bounding box) to OBJ text.

    The format is the one the dental library publishes: magic 'B3D1', vertex and
    triangle counts as uint32, six float32 bounds, then the vertices and the
    triangle indices as uint16. Coordinates come back in millimetres because the
    bounds are in millimetres.
    """
    if data[:4] != b'B3D1':
        raise ValueError('not a B3D1 mesh')
    nv, nt = struct.unpack('<II', data[4:12])
    bb = struct.unpack('<6f', data[12:36])
    off = 36
    verts = []
    for _ in range(nv):
        q = struct.unpack('<3H', data[off:off + 6])
        off += 6
        verts.append(tuple(bb[k] + (q[k] / 65535.0) * (bb[k + 3] - bb[k]) for k in range(3)))
    faces = []
    for _ in range(nt):
        faces.append(struct.unpack('<3H', data[off:off + 6]))
        off += 6
    lines = ['# BodyParts3D 4.0 via dental-anatomy-library v0.5.1 (CC BY 4.0), millimetres']
    lines += ['v %.4f %.4f %.4f' % v for v in verts]
    lines += ['f %d %d %d' % (a + 1, b + 1, c + 1) for a, b, c in faces]
    return '\n'.join(lines) + '\n'


def _obj_triangle_count(text):
    return sum(1 for line in text.splitlines() if line.startswith('f '))


def tooth_type_record(rec):
    """One tooth type, trimmed to what a page or a case needs, sources kept."""
    counts = rec.get('counts') or {}
    crown = rec.get('crown') or {}
    return {
        'id': rec.get('id'),
        'name': (rec.get('names') or {}).get('preferred'),
        'common': (rec.get('names') or {}).get('common') or [],
        'dentition': (rec.get('classification') or {}).get('dentition'),
        'arch': (rec.get('classification') or {}).get('arch'),
        'tooth_class': (rec.get('classification') or {}).get('tooth_class'),
        'identifiers': (rec.get('identifiers') or {}).get('by_side'),
        'counts': counts,
        'dimensions_mm': crown.get('dimensions_mm') or {},
        'measurement_basis': crown.get('measurement_basis'),
        'sources': rec.get('sources') or rec.get('provenance') or [],
    }


def load_ontology(root):
    """The release trees and the audited bridge, as the build reads them."""
    base = Path(root).joinpath(*ONTOLOGY)
    if not base.is_dir():
        raise SystemExit('no anatomy ontology at %s: run scripts/build-anatomy-ontology.py' % base)

    def edges(name):
        out = {}
        for line in (base / name).read_text(encoding='utf-8').splitlines()[1:]:
            if not line.strip():
                continue
            child, _cname, parent, _pname = line.split('\t')
            out[child] = (parent, _pname)
        return out

    concepts = json.loads((base / 'concepts.json').read_text(encoding='utf-8'))['concepts']
    regions = json.loads((base / 'regions.json').read_text(encoding='utf-8'))
    return {
        'isa': edges('isa.tsv'),
        'partof': edges('partof.tsv'),
        'concepts': concepts,
        'parent_muscles': {row['muscle']: row for row in regions['parent_muscles']},
        'overrides': {row['structure']: row for row in regions['overrides']},
    }


def ancestors(ontology, fma):
    """[(tree, concept id, concept name)] from the concept upwards, nearest first."""
    out = []
    for tree in REGION_ANCHOR_TREES:
        current, seen = fma, set()
        while current in ontology[tree] and current not in seen:
            seen.add(current)
            parent, name = ontology[tree][current]
            out.append((tree, parent, name))
            current = parent
    return out


def parent_muscle(row, chain, ontology):
    """The muscle a part belongs to, when the trees stop at a generic zone."""
    for candidate in ((row.get('source_concept_name') or ''),) + tuple(name for _t, _c, name in chain):
        match = PART_OF_MUSCLE.match(candidate.strip())
        if not match:
            continue
        muscle = SIDE_PREFIX.sub('', match.group('muscle').strip())
        if muscle in ontology['parent_muscles']:
            return muscle
    return None


def derive_region(row, ontology):
    """(region, basis) for one structure, from the release's trees. Raises when it cannot."""
    if row['kind'] == 'tooth':
        return 'Dentition', 'library: the dentition set is the library own'
    if row['kind'] == 'surface':
        return 'Surface', 'library: the surface set is the library own'
    override = ontology['overrides'].get(row['id'])
    if override:
        return override['region'], 'override: %s' % override['source']
    fma = row.get('fma_id')
    chain = ancestors(ontology, fma) if fma else []
    for tree, concept, name in chain:
        hit = ontology['concepts'].get(concept)
        if hit:
            return hit['region'], '%s tree: %s (%s)' % (tree, hit['name'], concept)
    if row['kind'] == 'muscle':
        muscle = parent_muscle(row, chain, ontology)
        if muscle:
            return ontology['parent_muscles'][muscle]['region'], 'parent muscle: %s' % muscle
    raise UnplacedRegion('%s (%s, %s): no regional ancestor in the release trees'
                         % (row['id'], row.get('fma_id') or 'no FMA id',
                            row.get('source_concept_name') or row['name_en']))


def muscle_subregion(region):
    """Muscles are grouped by the region they land in; only the head ones say so."""
    return 'Muscle of the head' if region == 'Skull' else 'Muscle'


def region_audit(rows, ontology):
    """(derived, unplaced, disagreements) for every row, without raising."""
    derived, unplaced, disagreements = {}, [], []
    for row in rows:
        try:
            region, basis = derive_region(row, ontology)
        except UnplacedRegion as exc:
            unplaced.append(str(exc))
            continue
        derived[row['id']] = (region, basis)
        if row.get('region') != region:
            disagreements.append('%s: the index says %r, the trees say %r (%s)'
                                 % (row['id'], row.get('region'), region, basis))
        if row.get('region_ar') != REGION_ARABIC.get(region):
            disagreements.append('%s: the index says region_ar %r, %r is %r'
                                 % (row['id'], row.get('region_ar'), region,
                                    REGION_ARABIC.get(region)))
        if row['kind'] == 'muscle' and row.get('subregion') != muscle_subregion(region):
            disagreements.append('%s: the index says subregion %r, the region %r makes it %r'
                                 % (row['id'], row.get('subregion'), region,
                                    muscle_subregion(region)))
    return derived, unplaced, disagreements


def make_library(root):
    """Every served document, as {path in the bundle: bytes}."""
    root = Path(root)
    base = root / 'data' / 'anatomy'
    index = _load(base / 'index.json')
    types = _load(base / 'params' / 'tooth-types.json')

    rows = index['structures']
    by_id = {row['id']: row for row in rows}
    assert len(by_id) == len(rows), 'duplicate structure id in the index'

    # Every region is derived from the release's trees before anything is written. A row
    # that disagrees with the derivation stops the build, so a region cannot be re-typed by
    # hand: change data/anatomy/ontology/regions.json (with its source) or the row, and the
    # two have to agree again.
    ontology = load_ontology(root)
    derived, unplaced, disagreements = region_audit(rows, ontology)
    if unplaced:
        raise SystemExit('the ontology cannot place %d structure(s):\n  %s'
                         % (len(unplaced), '\n  '.join(unplaced)))
    if disagreements:
        raise SystemExit('data/anatomy/index.json disagrees with the derived regions in %d '
                         'place(s); fix the row with scripts/apply-anatomy-regions.py, never by '
                         'typing a region:\n  %s'
                         % (len(disagreements), '\n  '.join(disagreements[:40])))

    out = {}

    structures = []
    for row in rows:
        structures.append({
            'id': row['id'],
            'kind': row['kind'],
            'name_en': row['name_en'],
            'name_ar': row['name_ar'],
            'name_ar_note': row.get('name_ar_note'),
            'source_concept_name': row.get('source_concept_name'),
            'region': derived[row['id']][0],
            'region_ar': REGION_ARABIC[derived[row['id']][0]],
            'subregion': (muscle_subregion(derived[row['id']][0]) if row['kind'] == 'muscle'
                          else row.get('subregion')),
            'side': row.get('side'),
            'fma': row.get('fma_id'),
            'extent_mm': row.get('extent_mm'),
            'extent_basis': row.get('extent_basis'),
            'triangles': row.get('triangles'),
            'vertices': row.get('vertices'),
            'licence': row.get('licence'),
            'fdi': row.get('fdi'),
            'tooth_type': row.get('tooth_type'),
            'mesh': 'mesh/%s.obj' % row['id'],
        })
    # The primary dentition: ten scans of the left side, each mirrored onto its right
    # counterpart. A mirrored record says so, names the scan it came from, and keeps
    # that scan's licence; nothing here pretends a mirror is a second specimen.
    primary = primary_models(base)
    primary_count = mirrored_count = 0
    if primary:
        models = {m['fdi']: m for m in primary['models']}
        for fdi in sorted(PRIMARY_MIRROR):
            if fdi not in models:
                continue
            source = models[fdi]
            mesh_path = Path(base) / PRIMARY_DIR[0] / PRIMARY_DIR[1] / source['file']
            extent, triangles = obj_stats(mesh_path.read_text(encoding='utf-8'))
            type_key = source.get('tooth_type')
            type_rec = types.get(type_key) or {}
            type_name = ((type_rec.get('names') or {}).get('preferred') or source.get('title') or '').strip()
            for position, mirrored in ((fdi, False), (PRIMARY_MIRROR[fdi], True)):
                arch = 'Maxillary' if position[0] in ('5', '6') else 'Mandibular'
                side = 'right' if position[0] in ('5', '8') else 'left'
                rest = type_name.split(' ', 1)[1] if ' ' in type_name else type_name
                row = {
                    'id': 'tooth-%s' % position,
                    'kind': 'tooth',
                    'name_en': ('%s %s %s' % (arch, side, rest)).strip(),
                    'name_ar': None,
                    'name_ar_note': 'Arabic name not sourced for the primary dentition',
                    'region': 'Dentition',
                    'region_ar': 'الأسنان',
                    'subregion': ('Maxillary' if arch == 'Maxillary' else 'Mandibular') + ' primary teeth',
                    'side': side,
                    'fma': None,
                    'extent_mm': extent,
                    'triangles': triangles,
                    'vertices': None,
                    'licence': primary.get('licence'),
                    'fdi': position,
                    'tooth_type': type_key,
                    'mesh': 'mesh/tooth-%s.obj' % position,
                    'mirrored': mirrored,
                    'mirrored_from': ('tooth-%s' % fdi) if mirrored else None,
                    'source_model': source.get('source_model'),
                    'source_url': source.get('source_url'),
                    'author': primary.get('author'),
                }
                structures.append(row)
                if mirrored:
                    mirrored_count += 1
                else:
                    primary_count += 1

    # No scan in the tree: build the primary positions from the type records
    # instead. A parametric shape is labelled parametric everywhere it appears -
    # in the index, in the teeth file, in the coverage file and on the page - so
    # nobody mistakes it for a scan of a child's tooth.
    parametric_count = 0
    if not primary:
        generator = _load_parametric()
        for type_key in sorted(types):
            if 'primary' not in type_key:
                continue
            rec = types[type_key]
            dims = (rec.get('crown') or {}).get('dimensions_mm') or {}
            roots = ((rec.get('counts') or {}).get('roots') or {}).get('typical') or 1
            try:
                text = generator.tooth_obj(dims, roots=roots, label=type_key)
            except ValueError:
                continue
            extent, triangles = obj_stats(text)
            by_side = ((rec.get('identifiers') or {}).get('by_side') or {})
            left = (by_side.get('left') or {}).get('fdi')
            right = (by_side.get('right') or {}).get('fdi')
            if not left or not right:
                continue
            arch = 'Maxillary' if type_key.startswith('maxillary') else 'Mandibular'
            type_name = ((rec.get('names') or {}).get('preferred') or type_key).strip()
            rest = type_name.split(' ', 1)[1] if ' ' in type_name else type_name
            for position, mirrored in ((left, False), (right, True)):
                structures.append({
                    'id': 'tooth-%s' % position,
                    'kind': 'tooth',
                    'name_en': '%s %s %s' % (arch, 'left' if not mirrored else 'right', rest),
                    'name_ar': None,
                    'name_ar_note': 'Arabic name not sourced for the primary dentition',
                    'region': 'Dentition',
                    'region_ar': 'الأسنان',
                    'subregion': '%s primary teeth' % arch,
                    'side': 'left' if not mirrored else 'right',
                    'fma': None,
                    'extent_mm': extent,
                    'triangles': triangles,
                    'vertices': None,
                    'licence': 'CC-BY-4.0',
                    'licence_note': 'shape generated by this library from published dimensions, not a scan',
                    'fdi': position,
                    'tooth_type': type_key,
                    'mesh': 'mesh/tooth-%s.obj' % position,
                    'parametric': True,
                    'generated_from': type_key,
                    'dimensions_used': {k: v for k, v in dims.items() if v is not None},
                    'mirrored': mirrored,
                    'mirrored_from': ('tooth-%s' % left) if mirrored else None,
                })
                parametric_count += 1

    structures.sort(key=lambda s: (REGION_ORDER.index(s['region']) if s['region'] in REGION_ORDER
                                   else len(REGION_ORDER), s['name_en']))

    regions = []
    for name in REGION_ORDER:
        members = [s for s in structures if s['region'] == name]
        if not members:
            continue
        regions.append({
            'id': name.lower().replace(' ', '-'),
            'name': name,
            'name_ar': members[0]['region_ar'],
            'structures': len(members),
            'bones': sum(1 for s in members if s['kind'] == 'bone'),
            'cartilage': sum(1 for s in members if s['kind'] == 'cartilage'),
            'muscles': sum(1 for s in members if s['kind'] == 'muscle'),
            'surface': sum(1 for s in members if s['kind'] == 'surface'),
            'teeth': sum(1 for s in members if s['kind'] == 'tooth'),
        })

    counts = {
        'structures': len(structures),
        'bones': sum(1 for s in structures if s['kind'] == 'bone'),
        'cartilage': sum(1 for s in structures if s['kind'] == 'cartilage'),
        'muscles': sum(1 for s in structures if s['kind'] == 'muscle'),
        'surface': sum(1 for s in structures if s['kind'] == 'surface'),
        'teeth': sum(1 for s in structures if s['kind'] == 'tooth'),
        'regions': len(regions),
        'tooth_types': len(types),
        'primary_scanned': primary_count,
        'primary_mirrored': mirrored_count,
        'primary_parametric': parametric_count,
        'parametric_teeth': parametric_count,
        'total_triangles': sum(s['triangles'] or 0 for s in structures),
    }

    out['assets/anatomy/library/index.json'] = json.dumps({
        'schema': SCHEMA,
        'library': 'human-anatomy-library',
        'version': LIBRARY_VERSION,
        'generated': index.get('generated'),
        'attribution': ATTRIBUTION,
        'licence_terms': LICENCE_TERMS,
        'dental_attribution': DENTAL_ATTRIBUTION,
        'counts': counts,
        'regions': regions,
        'structures': structures,
    }, ensure_ascii=False, separators=(',', ':')).encode('utf-8')

    # Teeth, keyed for a chart: FDI is what a case selects, the type id is what
    # carries the morphology, and the mesh is what a viewer opens.
    teeth = []
    # Measured along each mesh's own axes as well as in the axes it arrived in: a
    # tooth drawn leaning has a bounding box wider and longer than the tooth, so the
    # raw box alone cannot be held against the published dimensions.
    try:
        built = meshes(root)
    except OSError:
        # A partial tree (a test fixture holding only the primary scans, say) has no
        # bone archives to read. The teeth it does hold keep their own box.
        built = {}
    for row in structures:
        if row['kind'] != 'tooth':
            continue
        rec = types.get(row.get('tooth_type')) or {}
        ids = ((rec.get('identifiers') or {}).get('by_side') or {}).get(row.get('side')) or {}
        counts_rec = rec.get('counts') or {}
        teeth.append({
            'fdi': row.get('fdi'),
            'id': row['id'],
            'name_en': row['name_en'],
            'name_ar': row['name_ar'],
            'arch': 'upper' if (row.get('subregion') or '').startswith('Maxillary') else 'lower',
            'side': row.get('side'),
            'position': int(row['fdi']) % 10,
            'dentition': 'primary' if int(row['fdi']) >= 51 else 'permanent',
            'parametric': bool(row.get('parametric')),
            'generated_from': row.get('generated_from'),
            'mirrored': bool(row.get('mirrored')),
            'mirrored_from': row.get('mirrored_from'),
            'universal': ids.get('universal'),
            'palmer': (ids.get('palmer') or {}).get('position') if ids.get('palmer') else None,
            'tooth_type': row.get('tooth_type'),
            'type_name': (rec.get('names') or {}).get('preferred'),
            'dimensions_mm': (rec.get('crown') or {}).get('dimensions_mm') or {},
            'roots': counts_rec.get('roots'),
            'canals': counts_rec.get('canals'),
            'cusps': counts_rec.get('cusps'),
            'extent_mm': row.get('extent_mm'),
            'extent_aligned_mm': (aligned_extent(built[row['id']].decode('utf-8'))[0]
                                  if row['id'] in built else row.get('extent_mm')),
            'triangles': row.get('triangles'),
            'mesh': 'mesh/%s.obj' % row['id'],
        })
    teeth.sort(key=lambda t: int(t['fdi']))
    expected_teeth = 28 + primary_count + mirrored_count + parametric_count
    assert len(teeth) == expected_teeth, 'expected %d teeth, found %d' % (expected_teeth, len(teeth))

    out['assets/anatomy/library/teeth.json'] = json.dumps({
        'schema': SCHEMA,
        'version': LIBRARY_VERSION,
        'count': len(teeth),
        'note': ('Reference dimensions are means of many teeth as published in the dental '
                 'library, not measurements of any patient. A real zero is a zero; a value the '
                 'sources do not give is null, never a guess. extent_mm is the bounding box the '
                 'mesh arrives in; extent_aligned_mm measures the same mesh along its own '
                 'principal axes, longest first, which is what can be held against the '
                 'published dimensions.'),
        'teeth': teeth,
    }, ensure_ascii=False, separators=(',', ':')).encode('utf-8')

    out['assets/anatomy/library/tooth-types.json'] = json.dumps({
        'schema': SCHEMA,
        'version': LIBRARY_VERSION,
        'count': len(types),
        'types': {key: tooth_type_record(rec) for key, rec in sorted(types.items())},
    }, ensure_ascii=False, separators=(',', ':')).encode('utf-8')

    for name in ('landmarks.json', 'reference-planes.json', 'skeleton-parameters.json',
                 'canal-parameters.json', 'totalsegmentator-crosswalk.json'):
        path = base / 'params' / name
        if path.is_file():
            out['assets/anatomy/library/params/' + name] = path.read_bytes()

    out['assets/anatomy/library/version.json'] = json.dumps({
        'schema': SCHEMA,
        'version': LIBRARY_VERSION,
        'generated': index.get('generated'),
        'counts': counts,
        'attribution': ATTRIBUTION,
        'licence_terms': LICENCE_TERMS,
    }, ensure_ascii=False, separators=(',', ':')).encode('utf-8')

    return out


def meshes(root):
    """{structure id: OBJ bytes} for every structure the index lists."""
    root = Path(root)
    base = root / 'data' / 'anatomy'
    index = _load(base / 'index.json')
    geometry = base / 'geometry'

    # Each row names its own archive before the '!'. The BodyParts3D sets share three
    # archives, and a bone taken from another openly licensed source carries its own,
    # so the archive is read from the row instead of being assumed from its kind.
    needed = []
    for row in index['structures']:
        if row['kind'] == 'tooth':
            continue
        spec = row['file'].split('!')[0]
        if spec not in needed:
            needed.append(spec)

    # A partial fixture or incomplete checkout should fail locally before it
    # starts an expensive network fetch for the one externally stored archive.
    for archive in needed:
        if archive != 'geometry/' + ARCHIVES['muscle'] and not (base / archive).is_file():
            raise FileNotFoundError(base / archive)
    muscle_archive = geometry / ARCHIVES['muscle']
    if 'geometry/' + ARCHIVES['muscle'] in needed:
        # A restored or interrupted cache must pass the same raw-member hashes
        # as a fresh download before any geometry is read into the bundle.
        import importlib.util
        spec = importlib.util.spec_from_file_location(
            'fetch_muscle_geometry', Path(__file__).with_name('fetch-muscle-geometry.py'))
        module = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(module)
        module.ensure_archive(index, muscle_archive)

    out = {}
    archives = {}
    try:
        for spec in needed:
            archives[spec] = ZipFile(base / spec)
        for row in index['structures']:
            if row['kind'] == 'tooth':
                continue
            name = row['file'].split('!')[1]
            source = archives[row['file'].split('!')[0]]
            text = source.read(name).decode('utf-8', 'replace')
            if _obj_triangle_count(text) != row.get('triangles'):
                raise SystemExit('%s: the mesh has %d faces, the index says %s'
                                 % (row['id'], _obj_triangle_count(text), row.get('triangles')))
            out[row['id']] = text.encode('utf-8')
    finally:
        for archive in archives.values():
            archive.close()

    for row in index['structures']:
        if row['kind'] != 'tooth':
            continue
        name = row['file'].split('!')[1].split('.')[0]
        path = geometry / 'dentition' / (name + '.b3d.gz')
        if not path.is_file():
            continue
        text = b3d_to_obj(gzip.decompress(path.read_bytes()))
        out[row['id']] = text.encode('utf-8')

    primary = primary_models(base)
    if primary:
        models = {m['fdi']: m for m in primary['models']}
        for fdi, model in models.items():
            text = (geometry / 'dentition-primary' / model['file']).read_text(encoding='utf-8')
            out['tooth-%s' % fdi] = text.encode('utf-8')
            out['tooth-%s' % PRIMARY_MIRROR[fdi]] = mirror_obj(text).encode('utf-8')
    else:
        generator = _load_parametric()
        types = _load(base / 'params' / 'tooth-types.json')
        for type_key in sorted(types):
            if 'primary' not in type_key:
                continue
            rec = types[type_key]
            dims = (rec.get('crown') or {}).get('dimensions_mm') or {}
            roots = ((rec.get('counts') or {}).get('roots') or {}).get('typical') or 1
            try:
                text = generator.tooth_obj(dims, roots=roots, label=type_key)
            except ValueError:
                continue
            by_side = ((rec.get('identifiers') or {}).get('by_side') or {})
            left = (by_side.get('left') or {}).get('fdi')
            right = (by_side.get('right') or {}).get('fdi')
            if not left or not right:
                continue
            out['tooth-%s' % left] = text.encode('utf-8')
            out['tooth-%s' % right] = mirror_obj(text).encode('utf-8')
    return out


def add_to_bundle(z, root):
    """Write the library into an open bundle zip and return what it wrote."""
    docs = make_library(root)
    for path, data in docs.items():
        z.writestr(path, data)
    written = 0
    for structure_id, data in meshes(root).items():
        z.writestr('assets/anatomy/library/mesh/%s.obj' % structure_id, data)
        written += 1
    counts = json.loads(docs['assets/anatomy/library/index.json'].decode('utf-8'))['counts']
    if written != counts['structures']:
        raise SystemExit('the library lists %d structures but shipped %d meshes'
                         % (counts['structures'], written))
    return {'documents': len(docs), 'meshes': written, 'counts': counts}


if __name__ == '__main__':
    from sys import argv
    target = Path(argv[1])
    target.mkdir(parents=True, exist_ok=True)
    for path, data in make_library(Path.cwd()).items():
        dest = target / path
        dest.parent.mkdir(parents=True, exist_ok=True)
        dest.write_bytes(data)
    mesh_dir = target / 'assets' / 'anatomy' / 'library' / 'mesh'
    mesh_dir.mkdir(parents=True, exist_ok=True)
    for structure_id, data in meshes(Path.cwd()).items():
        (mesh_dir / ('%s.obj' % structure_id)).write_bytes(data)
    print('wrote', target)
