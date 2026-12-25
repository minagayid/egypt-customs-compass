"""The patch-line guard: a patch may delete what it declares, and nothing else."""

import importlib.util
import unittest
from pathlib import Path

SCRIPT = Path(__file__).resolve().parent.parent / 'scripts' / 'check-patch-lines.py'
spec = importlib.util.spec_from_file_location('check_patch_lines', SCRIPT)
guard = importlib.util.module_from_spec(spec)
spec.loader.exec_module(guard)


class ParsePatch(unittest.TestCase):
    def test_file_headers_are_not_content(self):
        patch = (
            'diff --git a/one.py b/one.py\n'
            '--- a/one.py\n'
            '+++ b/one.py\n'
            '@@ -1,2 +1,2 @@\n'
            '-old line\n'
            '+new line\n'
            ' kept line\n'
        )
        files = guard.parse_patch(patch)
        self.assertEqual(list(files), ['one.py'])
        self.assertEqual(files['one.py']['removed'], {'old line': 1})
        self.assertEqual(files['one.py']['added'], {'new line': 1})


class DroppedLines(unittest.TestCase):
    def test_a_patch_that_only_changes_its_own_lines_is_clean(self):
        base = 'a\nb\nc\n'
        new = 'a\nB\nc\n'
        self.assertEqual(guard.dropped_lines(base, new, {'b': 1}), [])

    def test_a_line_that_vanished_without_the_patch_saying_so_is_reported(self):
        # This is the real defect: the patch changes b, and c disappears because the patch was
        # cut against a tree without it. The patch never mentions c.
        base = 'a\nb\nc\n'
        new = 'a\nB\n'
        missing = guard.dropped_lines(base, new, {'b': 1})
        self.assertEqual([line for _, line in missing], ['c'])

    def test_a_line_removed_twice_needs_the_patch_to_remove_it_twice(self):
        # Two copies in the base, the patch removes one, and one is left: nothing was lost.
        base = 'x\nx\n'
        new = 'x\n'
        self.assertEqual(guard.dropped_lines(base, new, {'x': 1}), [])
        # The same patch, and both copies are gone: one disappeared without being declared.
        self.assertEqual([line for _, line in guard.dropped_lines(base, '', {'x': 1})], ['x'])

    def test_blank_lines_are_not_a_finding(self):
        base = 'a\n\nb\n'
        new = 'a\nb\n'
        self.assertEqual(guard.dropped_lines(base, new, {}), [])


if __name__ == '__main__':
    unittest.main()
