#!/usr/bin/env python3
"""Fail when applying a patch removed a line the patch never mentioned.

Twice on 25 December a patch silently deleted a line from a file it did not intend to
change, because it was cut against a tree that did not carry that line: the served
identity route entered the archive twice, the bundle gate refused it, and two runs
never deployed. Both times the patch applied cleanly, so nothing complained.

The rule this enforces is narrow on purpose: a line that was in the base and is not in
the patch as a removed line must still be in the file. A patch is allowed to delete
what it declares; it is not allowed to delete anything else.

    python3 scripts/check-patch-lines.py <patch> --base <ref> [--root DIR]

Run it after `git apply`, from the repository root. Exit 0 means every line survived,
exit 1 names the lines that did not, exit 2 means it could not tell - which is not a
pass, because a check that cannot read the base must not answer "fine".
"""
import argparse
import subprocess
import sys
from collections import Counter
from pathlib import Path


def parse_patch(text):
    """Files the patch touches, with the lines it says it removes and adds.

    Only the hunk body is read: a '---' or '+++' line is a file header, not a deletion
    or an addition, and treating them as content is how a checker reports nonsense.
    """
    files = {}
    path = None
    in_hunk = False
    for line in text.splitlines():
        if line.startswith('diff --git '):
            path = None
            in_hunk = False
            continue
        if line.startswith('+++ '):
            target = line[4:].strip()
            if target == '/dev/null':
                path = None
            else:
                path = target[2:] if target.startswith('b/') else target
                files.setdefault(path, {'removed': Counter(), 'added': Counter()})
            continue
        if line.startswith('@@'):
            in_hunk = True
            continue
        if not in_hunk or path is None:
            continue
        if line.startswith('-'):
            files[path]['removed'][line[1:]] += 1
        elif line.startswith('+'):
            files[path]['added'][line[1:]] += 1
    return files


def dropped_lines(base_text, new_text, removed):
    """Lines in the base that the new file has lost and the patch never removed.

    Counted rather than searched, because a line can appear more than once and a patch that
    removes one copy while another disappears is exactly the case this is for: the patch says
    it removed one, and two are gone.
    """
    base = base_text.splitlines()
    in_base = Counter(base)
    in_new = Counter(new_text.splitlines())
    allowed = Counter(removed)
    positions = {}
    for number, line in enumerate(base, start=1):
        positions.setdefault(line, []).append(number)
    missing = []
    for line, count in in_base.items():
        if not line.strip():
            continue
        expected = count - allowed[line]
        lost = expected - in_new[line]
        if lost <= 0:
            continue
        for number in positions[line][count - lost:count]:
            missing.append((number, line))
    missing.sort()
    return missing


def base_text(root, ref, path):
    """The file at the base, or None when it did not exist there.

    A file the patch creates has no base to lose lines from, and that is a different answer
    from "could not read the base" - one is nothing to check, the other is a check that
    cannot run. `git cat-file -e` is what tells them apart.
    """
    exists = subprocess.run(['git', 'cat-file', '-e', '%s:%s' % (ref, path)], cwd=str(root),
                            capture_output=True, text=True)
    if exists.returncode != 0:
        return None
    result = subprocess.run(['git', 'show', '%s:%s' % (ref, path)], cwd=str(root),
                            capture_output=True, text=True)
    if result.returncode != 0:
        raise SystemExit('could not read %s at %s: %s' % (path, ref, result.stderr.strip()[:200]))
    return result.stdout


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('patch')
    parser.add_argument('--base', required=True,
                        help='the tree the patch was applied to (HEAD before the apply)')
    parser.add_argument('--patch-base', default=None,
                        help='the commit the patch message says it was cut against; when given, '
                             'a removal that only exists after that commit is newer work the '
                             'patch is undoing without saying so')
    parser.add_argument('--root', default='.', help='the repository root (default: here)')
    args = parser.parse_args(argv)

    root = Path(args.root).resolve()
    text = Path(args.patch).read_text(encoding='utf-8', errors='replace')
    files = parse_patch(text)
    if not files:
        print('the patch touches no file this checker can read')
        return 2

    problems = 0
    unknown = 0
    rewound = 0
    unapplied = []
    for path, change in files.items():
        target = root / path
        if not target.exists():
            # A deleted file is the patch's own business; a file that vanished without the
            # patch saying so is caught by the caller's `git status`, not here.
            continue
        if change['added']:
            # If not one of the lines the patch adds is in the file, the patch is not in this
            # tree and every verdict below would be about something else. Saying "clean" there
            # is the failure mode this whole script exists to prevent.
            now = Counter(target.read_text(encoding='utf-8', errors='replace').splitlines())
            if not any(now[line] for line in change['added']):
                unapplied.append(path)
                continue
        before = base_text(root, args.base, path)
        if before is None:
            continue  # created by the patch: nothing to lose
        if args.patch_base:
            # The failure this catches: a patch cut from an old tree, applied cleanly to a newer
            # one, deleting the newer work because its own hunks declare those lines as removals.
            # Nothing in the patch is wrong; the tree it was cut from is simply older than the
            # tree it landed on, and that is invisible unless someone looks.
            old = base_text(root, args.patch_base, path)
            if old is not None:
                old_lines = Counter(old.splitlines())
                newer = [line for line in change['removed'] if not old_lines[line]]
                if newer:
                    rewound += len(newer)
                    print('%s: %d removal(s) are lines that only exist after %s'
                          % (path, len(newer), args.patch_base))
                    for line in newer[:5]:
                        print('  newer work removed: %s' % line.strip()[:160])
        missing = dropped_lines(before, target.read_text(encoding='utf-8', errors='replace'),
                                change['removed'])
        if missing:
            problems += len(missing)
            print('%s: %d line(s) the patch did not remove are gone' % (path, len(missing)))
            for number, line in missing[:10]:
                print('  base line %d: %s' % (number, line.strip()[:160]))
    if unapplied:
        print('%d file(s) carry none of the lines the patch adds; it does not look applied: %s'
              % (len(unapplied), ', '.join(unapplied[:5])))
        return 2
    if unknown:
        print('%d file(s) could not be read at %s; that is not a pass' % (unknown, args.base))
        return 2
    if rewound:
        print('%d line(s) of newer work are removed by this patch; it was cut from an older tree'
              % rewound)
        return 1
    if problems:
        print('%d line(s) disappeared that the patch never removed' % problems)
        return 1
    print('every line the patch did not remove is still there (%d file(s) checked)' % len(files))
    return 0


if __name__ == '__main__':
    sys.exit(main())
