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
import struct

LIBRARY_VERSION = '3.0.0'
SCHEMA = 'atlas-anatomy-library/3.0'
ATTRIBUTION = ('BodyParts3D, © The Database Center for Life Science licensed under '
               'CC Attribution 4.0 International')
DENTAL_ATTRIBUTION = ('Dental parameters from dental-anatomy-library v0.5.1, with per-source '
                      'attribution in dental-anatomy-library-v0.5.1/manifest.sources.json.')

REGION_ORDER = ('Skull', 'Spine', 'Thorax', 'Shoulder girdle', 'Upper limb', 'Pelvis',
                'Lower limb', 'Neck', 'Dentition')

DIMENSION_KEYS = ('length_over_all', 'crown_length', 'root_length', 'mesiodistal_at_contact',
                  'mesiodistal_at_cervix', 'buccolingual_at_crest', 'curvature_cervical_line')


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


def make_library(root):
    """Every served document, as {path in the bundle: bytes}."""
    root = Path(root)
    base = root / 'data' / 'anatomy'
    index = _load(base / 'index.json')
    types = _load(base / 'params' / 'tooth-types.json')

    rows = index['structures']
    by_id = {row['id']: row for row in rows}
    assert len(by_id) == len(rows), 'duplicate structure id in the index'

    out = {}

    structures = []
    for row in rows:
        structures.append({
            'id': row['id'],
            'kind': row['kind'],
            'name_en': row['name_en'],
            'name_ar': row['name_ar'],
            'region': row['region'],
            'region_ar': row.get('region_ar'),
            'subregion': row.get('subregion'),
            'side': row.get('side'),
            'fma': row.get('fma_id'),
            'extent_mm': row.get('extent_mm'),
            'triangles': row.get('triangles'),
            'vertices': row.get('vertices'),
            'licence': row.get('licence'),
            'fdi': row.get('fdi'),
            'tooth_type': row.get('tooth_type'),
            'mesh': 'mesh/%s.obj' % row['id'],
        })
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
            'teeth': sum(1 for s in members if s['kind'] == 'tooth'),
        })

    counts = {
        'structures': len(structures),
        'bones': sum(1 for s in structures if s['kind'] == 'bone'),
        'cartilage': sum(1 for s in structures if s['kind'] == 'cartilage'),
        'teeth': sum(1 for s in structures if s['kind'] == 'tooth'),
        'regions': len(regions),
        'tooth_types': len(types),
        'total_triangles': sum(s['triangles'] or 0 for s in structures),
    }

    out['assets/anatomy/library/index.json'] = json.dumps({
        'schema': SCHEMA,
        'library': 'human-anatomy-library',
        'version': LIBRARY_VERSION,
        'generated': index.get('generated'),
        'attribution': ATTRIBUTION,
        'dental_attribution': DENTAL_ATTRIBUTION,
        'counts': counts,
        'regions': regions,
        'structures': structures,
    }, ensure_ascii=False, separators=(',', ':')).encode('utf-8')

    # Teeth, keyed for a chart: FDI is what a case selects, the type id is what
    # carries the morphology, and the mesh is what a viewer opens.
    teeth = []
    for row in rows:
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
            'universal': ids.get('universal'),
            'palmer': (ids.get('palmer') or {}).get('position') if ids.get('palmer') else None,
            'tooth_type': row.get('tooth_type'),
            'type_name': (rec.get('names') or {}).get('preferred'),
            'dimensions_mm': (rec.get('crown') or {}).get('dimensions_mm') or {},
            'roots': counts_rec.get('roots'),
            'canals': counts_rec.get('canals'),
            'cusps': counts_rec.get('cusps'),
            'extent_mm': row.get('extent_mm'),
            'triangles': row.get('triangles'),
            'mesh': 'mesh/%s.obj' % row['id'],
        })
    teeth.sort(key=lambda t: int(t['fdi']))
    assert len(teeth) == 28, 'expected 28 teeth, found %d' % len(teeth)

    out['assets/anatomy/library/teeth.json'] = json.dumps({
        'schema': SCHEMA,
        'version': LIBRARY_VERSION,
        'count': len(teeth),
        'note': ('Reference dimensions are means of many teeth as published in the dental '
                 'library, not measurements of any patient. A real zero is a zero; a value the '
                 'sources do not give is null, never a guess.'),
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
    }, ensure_ascii=False, separators=(',', ':')).encode('utf-8')

    return out


def meshes(root):
    """{structure id: OBJ bytes} for every structure the index lists."""
    root = Path(root)
    base = root / 'data' / 'anatomy'
    index = _load(base / 'index.json')
    geometry = base / 'geometry'

    bones, cartilages = {}, {}
    for row in index['structures']:
        if row['kind'] == 'tooth':
            continue
        archive = 'skeleton-bodyparts3d-obj.zip' if row['kind'] == 'bone' else 'cartilage-bodyparts3d-obj.zip'
        name = row['file'].split('!')[1]
        (bones if row['kind'] == 'bone' else cartilages)[row['id']] = (archive, name)

    out = {}
    with ZipFile(geometry / 'skeleton-bodyparts3d-obj.zip') as skel, \
            ZipFile(geometry / 'cartilage-bodyparts3d-obj.zip') as cart:
        for row in index['structures']:
            if row['kind'] == 'tooth':
                continue
            name = row['file'].split('!')[1]
            source = skel if row['kind'] == 'bone' else cart
            text = source.read(name).decode('utf-8', 'replace')
            if _obj_triangle_count(text) != row.get('triangles'):
                raise SystemExit('%s: the mesh has %d faces, the index says %s'
                                 % (row['id'], _obj_triangle_count(text), row.get('triangles')))
            out[row['id']] = text.encode('utf-8')

    for row in index['structures']:
        if row['kind'] != 'tooth':
            continue
        name = row['file'].split('!')[1].split('.')[0]
        path = geometry / 'dentition' / (name + '.b3d.gz')
        if not path.is_file():
            continue
        text = b3d_to_obj(gzip.decompress(path.read_bytes()))
        out[row['id']] = text.encode('utf-8')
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
