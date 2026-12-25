"""Fetch the muscle and skin meshes the library needs, at build time.

The muscle set is 59 MB of BodyParts3D 4.0 geometry, which is too heavy to keep in
the repository. This script downloads the source release, takes exactly the meshes
the index names, checks each one against the SHA-256 recorded in the index, and
writes data/anatomy/geometry/muscle-bodyparts3d-obj.zip. Running it twice is safe:
an archive whose hashes all match is left alone.

Usage: python3 scripts/fetch-muscle-geometry.py [--force]
"""
import hashlib
import io
import json
import sys
import urllib.request
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / 'data' / 'anatomy'
TARGET = DATA / 'geometry' / 'muscle-bodyparts3d-obj.zip'
SOURCE = ('https://dbarchive.biosciencedbc.jp/data/bodyparts3d/LATEST/'
          'isa_BP3D_4.0_obj_99.zip')


def wanted(index):
    """{mesh name: sha256} for every structure the muscle archive holds."""
    out = {}
    for row in index['structures']:
        if row.get('kind') not in ('muscle', 'surface'):
            continue
        archive, name = row['file'].split('!')
        if Path(archive).name != TARGET.name:
            continue
        out[name] = row.get('mesh_sha256')
    return out


def current_ok(index):
    if not TARGET.is_file():
        return False
    want = wanted(index)
    try:
        with zipfile.ZipFile(TARGET) as z:
            names = {n for n in z.namelist() if n.lower().endswith('.obj')}
            if names != set(want):
                return False
            for name, digest in want.items():
                if digest and hashlib.sha256(z.read(name)).hexdigest() != digest:
                    return False
    except (OSError, zipfile.BadZipFile):
        return False
    return True


def main():
    index = json.loads((DATA / 'index.json').read_text(encoding='utf-8'))
    if '--force' not in sys.argv and current_ok(index):
        print('%s is present and matches the index' % TARGET.name)
        return 0
    want = wanted(index)
    print('downloading %s (%d meshes needed)' % (SOURCE, len(want)))
    with urllib.request.urlopen(SOURCE, timeout=600) as response:
        payload = response.read()
    source = zipfile.ZipFile(io.BytesIO(payload))
    by_name = {n.rsplit('/', 1)[-1]: n for n in source.namelist() if n.lower().endswith('.obj')}
    TARGET.parent.mkdir(parents=True, exist_ok=True)
    written = 0
    with zipfile.ZipFile(TARGET, 'w', zipfile.ZIP_DEFLATED, compresslevel=6) as out:
        for name, digest in sorted(want.items()):
            if name not in by_name:
                raise SystemExit('%s is not in the source archive' % name)
            data = source.read(by_name[name])
            if digest and hashlib.sha256(data).hexdigest() != digest:
                raise SystemExit('%s does not match the hash in the index' % name)
            out.writestr(name, data)
            written += 1
    print('wrote %s: %d meshes, %.1f MB' % (TARGET, written, TARGET.stat().st_size / 1e6))
    return 0


if __name__ == '__main__':
    sys.exit(main())
