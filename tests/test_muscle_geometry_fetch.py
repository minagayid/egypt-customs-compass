"""Offline regression tests for the pinned anatomy cache download."""
import hashlib
import importlib.util
import io
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
import zipfile

SCRIPT = Path(__file__).resolve().parents[1] / 'scripts/fetch-muscle-geometry.py'
spec = importlib.util.spec_from_file_location('fetch_muscle_geometry', SCRIPT)
fetch = importlib.util.module_from_spec(spec)
spec.loader.exec_module(fetch)
OBJ = b'v 0 0 0\n'
DIGEST = hashlib.sha256(OBJ).hexdigest()
INDEX = {'structures': [{'kind': 'muscle', 'file': 'geometry/muscle-bodyparts3d-obj.zip!example.obj', 'mesh_sha256': DIGEST}]}

def archive(entries):
    stream = io.BytesIO()
    with zipfile.ZipFile(stream, 'w') as z:
        for name, data in entries:
            z.writestr(name, data)
    return stream.getvalue()

GOOD = archive([('source/example.obj', OBJ)])
BAD = archive([('source/example.obj', b'wrong')])

class MuscleFetch(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.target = Path(self.tmp.name) / 'muscle-bodyparts3d-obj.zip'

    def test_bad_primary_uses_verified_mirror(self):
        with patch.object(fetch, 'download', side_effect=[BAD, GOOD]) as down, patch.object(fetch, 'MIRROR_SHA256', hashlib.sha256(GOOD).hexdigest()):
            fetch.ensure_archive(INDEX, self.target)
        self.assertEqual(down.call_count, 2)
        self.assertTrue(fetch.current_ok(INDEX, self.target))

    def test_failed_both_preserves_valid_existing_cache(self):
        self.target.write_bytes(archive([('example.obj', OBJ)]))
        original = self.target.read_bytes()
        with patch.object(fetch, 'download', side_effect=[TimeoutError(), BAD]):
            with self.assertRaises(RuntimeError):
                fetch.ensure_archive(INDEX, self.target, force=True)
        self.assertEqual(self.target.read_bytes(), original)
        self.assertEqual(list(self.target.parent.iterdir()), [self.target])

    def test_missing_and_duplicate_basenames_refused(self):
        for entries in [[('other.obj', OBJ)], [('a/example.obj', OBJ), ('b/example.obj', OBJ)]]:
            with self.subTest(entries=entries):
                with self.assertRaises(ValueError):
                    fetch.cache_from_payload(archive(entries), INDEX, self.target)
                self.assertFalse(self.target.exists())

    def test_cache_verified_not_just_present(self):
        self.target.write_bytes(archive([('example.obj', b'wrong')]))
        with patch.object(fetch, 'download', return_value=GOOD) as down:
            fetch.ensure_archive(INDEX, self.target)
        self.assertEqual(down.call_count, 1)
        self.assertTrue(fetch.current_ok(INDEX, self.target))
        with patch.object(fetch, 'download', side_effect=AssertionError('network forbidden')):
            fetch.ensure_archive(INDEX, self.target)

    def test_unpinned_member_rejected(self):
        unpinned = {'structures': [{**INDEX['structures'][0], 'mesh_sha256': None}]}
        with self.assertRaises(ValueError):
            fetch.cache_from_payload(GOOD, unpinned, self.target)
        self.assertFalse(self.target.exists())

    def test_partial_tree_never_downloads(self):
        import json
        builder_path = SCRIPT.with_name('build-anatomy-library.py')
        builder_spec = importlib.util.spec_from_file_location('anatomy_builder', builder_path)
        builder = importlib.util.module_from_spec(builder_spec)
        builder_spec.loader.exec_module(builder)
        root = Path(self.tmp.name)
        base = root / 'data' / 'anatomy'
        base.mkdir(parents=True)
        index = {'structures': INDEX['structures'] + [{'kind': 'bone', 'file': 'geometry/missing.zip!bone.obj'}]}
        (base / 'index.json').write_text(json.dumps(index))
        with patch.object(fetch.urllib.request, 'urlopen', side_effect=AssertionError('network forbidden')):
            with self.assertRaises(FileNotFoundError): builder.meshes(root)

    def test_transport_byte_ceiling(self):
        response = unittest.mock.MagicMock()
        response.__enter__.return_value = response
        response.read1.return_value = b'larger than cap'
        with patch.object(fetch.urllib.request, 'urlopen', return_value=response), patch.object(fetch, 'MAX_BYTES', 3):
            with self.assertRaisesRegex(ValueError, 'size limit'):
                fetch.download(fetch.SOURCE, 300)

    def test_transport_elapsed_ceiling(self):
        response = unittest.mock.MagicMock()
        response.__enter__.return_value = response
        with patch.object(fetch.urllib.request, 'urlopen', return_value=response), patch.object(fetch.time, 'monotonic', side_effect=[0, 301]):
            with self.assertRaises(TimeoutError):
                fetch.download(fetch.SOURCE, 300)
        response.read1.assert_not_called()

    def test_wrong_mirror_digest_never_installed(self):
        with patch.object(fetch, 'download', side_effect=[TimeoutError(), GOOD]):
            with self.assertRaises(RuntimeError):
                fetch.ensure_archive(INDEX, self.target)
        self.assertFalse(self.target.exists())

if __name__ == '__main__':
    unittest.main()
