"""Fetch the pinned muscle and skin meshes required by the build.

The 59 MB output is not tracked. Prefer the original BodyParts3D 4.0
publisher; if unavailable or changed, use the byte-pinned public source
archive attachment. Both paths must match every raw OBJ hash in the index.
Cache replacement is atomic, including on a failed download or validation.

Usage: python3 scripts/fetch-muscle-geometry.py [--force]
"""
import hashlib
import io
import json
import os
import sys
import tempfile
import time
import urllib.request
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / 'data' / 'anatomy'
TARGET = DATA / 'geometry' / 'muscle-bodyparts3d-obj.zip'
SOURCE = ('https://dbarchive.biosciencedbc.jp/data/bodyparts3d/LATEST/'
          'isa_BP3D_4.0_obj_99.zip')
# Unmodified source archive; not the mirror project's derived rig.
# Source licence/attribution remain those defined in the anatomy library.
MIRROR = ('https://github.com/robin38n/human-muscle-rig/releases/download/'
          'v1.1.0/isa_BP3D_4.0_obj_99.zip')
MIRROR_SHA256 = 'ac7d9ab0b3d75b4c75445f0f39e3782f309bbb321d2191f449773107ae504793'
MAX_BYTES = 180 * 1024 * 1024


def wanted(index, target=TARGET):
    """Return every required member and its mandatory raw SHA-256."""
    out = {}
    for row in index['structures']:
        if row.get('kind') not in ('muscle', 'surface'):
            continue
        archive, name = row['file'].split('!')
        if Path(archive).name != target.name:
            continue
        digest = row.get('mesh_sha256')
        if (not isinstance(digest, str) or len(digest) != 64
                or any(c not in '0123456789abcdef' for c in digest)):
            raise ValueError('missing SHA-256 for %s' % name)
        if name in out and out[name] != digest:
            raise ValueError('conflicting hashes for %s' % name)
        out[name] = digest
    if not out:
        raise ValueError('empty muscle mesh manifest')
    return out


def cache_ok(want, path):
    try:
        with zipfile.ZipFile(path) as z:
            names = z.namelist()
            return (len(names) == len(want) and set(names) == set(want)
                    and all(hashlib.sha256(z.read(name)).hexdigest() == digest
                            for name, digest in want.items()))
    except (OSError, ValueError, KeyError, RuntimeError, zipfile.BadZipFile):
        return False


def current_ok(index, target=TARGET):
    return cache_ok(wanted(index, target), target)


def download(url, seconds):
    """Bound both inactivity and elapsed time; never retain a partial source."""
    start = time.monotonic()
    payload = bytearray()
    request = urllib.request.Request(url, headers={'User-Agent': 'Atlas-anatomy-build/1.0'})
    with urllib.request.urlopen(request, timeout=min(25, seconds)) as response:
        while True:
            if time.monotonic() - start >= seconds:
                raise TimeoutError('source archive download deadline exceeded')
            # HTTPResponse.read1 returns at most one buffered/raw read. A socket
            # read timeout still bounds inactivity while the total clock bounds
            # an active but slow response.
            chunk = response.read1(1024 * 1024)
            if not chunk:
                break
            payload.extend(chunk)
            if len(payload) > MAX_BYTES:
                raise ValueError('source archive exceeds size limit')
    return bytes(payload)


def cache_from_payload(payload, index, target=TARGET):
    want = wanted(index, target)
    target.parent.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(io.BytesIO(payload)) as source:
        by_name = {}
        for info in source.infolist():
            name = info.filename.rsplit('/', 1)[-1]
            if name in want:
                if name in by_name:
                    raise ValueError('duplicate required member %s' % name)
                by_name[name] = info
        if set(by_name) != set(want):
            raise ValueError('missing %d required members' % len(set(want) - set(by_name)))
        fd, temp_name = tempfile.mkstemp(prefix=target.name + '.', suffix='.tmp', dir=target.parent)
        os.close(fd)
        temp = Path(temp_name)
        try:
            with zipfile.ZipFile(temp, 'w', zipfile.ZIP_DEFLATED, compresslevel=6) as out:
                for name, digest in sorted(want.items()):
                    data = source.read(by_name[name])
                    if hashlib.sha256(data).hexdigest() != digest:
                        raise ValueError('%s does not match the hash in the index' % name)
                    out.writestr(name, data)
            if not cache_ok(want, temp):
                raise ValueError('generated cache failed verification')
            os.replace(temp, target)
        finally:
            temp.unlink(missing_ok=True)
    print('wrote %s: %d meshes, %.1f MB' % (target, len(want), target.stat().st_size / 1e6))


def ensure_archive(index, target=TARGET, force=False):
    if not force and current_ok(index, target):
        print('%s is present and matches the index' % target.name)
        return
    errors = []
    # The last successful Pages build took under five minutes, including this
    # download. Bound the first attempt, and the fallback, below the build cap.
    for url, seconds, archive_digest in ((SOURCE, 300, None), (MIRROR, 180, MIRROR_SHA256)):
        print('downloading %s (%d meshes needed)' % (url, len(wanted(index, target))), flush=True)
        try:
            payload = download(url, seconds)
            if archive_digest and hashlib.sha256(payload).hexdigest() != archive_digest:
                raise ValueError('source archive SHA-256 does not match the pinned mirror')
            cache_from_payload(payload, index, target)
            return
        except (OSError, ValueError, KeyError, RuntimeError, zipfile.BadZipFile) as exc:
            errors.append('%s: %s' % (url, exc))
            print('source failed: %s' % errors[-1], flush=True)
    raise RuntimeError('no verified muscle source available: ' + '; '.join(errors))


def main():
    index = json.loads((DATA / 'index.json').read_text(encoding='utf-8'))
    ensure_archive(index, TARGET, force='--force' in sys.argv)
    return 0


if __name__ == '__main__':
    sys.exit(main())
