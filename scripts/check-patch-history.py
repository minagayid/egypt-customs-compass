#!/usr/bin/env python3
"""Fail when a landed patch removed work that did not exist at the tree it was cut from.

The incident this is for, on 25 December: a patch cut from 1c9a8ce was applied to a tree that
already carried a night of newer work. It applied cleanly, because its own hunks declared that
newer work as removals - the dossier button labels went back to the wrong ones and five test
files were deleted, and the only thing that caught it was somebody reading the served page
afterwards.

CI never sees the patch file, so the guard reads the commit instead: a commit that carries
`Patch-Source:` is a landed patch, and `Patch-Base:` says which tree it was cut from. Every line
that commit removes must exist at that base. A line it removes that the base has never seen is
newer work the patch is undoing without saying so.

It fails closed on purpose:
  * a Patch-Source commit with no Patch-Base is a commit nobody can check - fail.
  * a Patch-Base that does not resolve is a base nobody can read - fail.
  * a file that does not exist at the base but is edited by the commit - fail.

What to put in Patch-Base, learned the hard way on 25 December: a commit that is already on main,
never one of your own from the same batch. A rebase renames your own commits, so a base that points
at one of them stops resolving the moment the batch is rebased onto a moved main - the guard then
fails on a correct patch, which is the guard working and the trailer being wrong. The patch's own
stated base is the right answer: the commit it was cut from, which does not move.

    python3 scripts/check-patch-history.py --range <from>..<to>

One range that used to be red, 26 December: 9a97ddf..1bf164f reported that 0065 removed a counter
line the base had never seen. The counter is generated and is now ignored, and that range passes. A
removed sentence that the base never had still fails, which is what the gate is for - so if a range
fails, read the quoted lines before assuming the patch is stale: on 26 December this gate's own
sentence filter keyed the sentence text instead of the line, and every regenerated fixture looked like
an undo until that was fixed.
"""
import argparse
import json
import re
import subprocess
import sys
from collections import Counter
from pathlib import Path

SOURCE = 'Patch-Source:'
BASE = 'Patch-Base:'

# The sentence fixture is generated, and its first line is a counter that moves every time a test
# name is added. A patch cut before the last landing therefore removes a counter line the base has
# never seen, which is a number moving rather than work being undone - the gate failed on exactly
# that on 26 December for 0065. For this one file the unit is the sentence, not the line: a sentence
# that disappears is still caught, and a regenerated counter is not.
SENTENCE_FIXTURE = 'tests/fixtures/homz-sentence-levels.json'
SENTENCE_LINE = re.compile(r'^\s*"([^"]+)":\s*"(?:routine|urgent|emergency)",?\s*$')


def git(root, *args):
    result = subprocess.run(['git', *args], cwd=str(root), capture_output=True, text=True)
    if result.returncode != 0:
        return None
    return result.stdout


def commits(root, rev_range):
    out = git(root, 'rev-list', '--reverse', rev_range)
    if out is None:
        return None
    return [line.strip() for line in out.splitlines() if line.strip()]


def message(root, commit):
    return git(root, 'log', '-1', '--format=%B', commit) or ''


def removed_lines(root, commit, path):
    """The lines this commit removes from one file, from the diff it actually made."""
    diff = git(root, 'show', '--format=', '--unified=0', commit, '--', path) or ''
    removed = Counter()
    for line in diff.splitlines():
        if line.startswith('-') and not line.startswith('---'):
            removed[line[1:]] += 1
    return removed


def file_at(root, commit, path):
    exists = subprocess.run(['git', 'cat-file', '-e', '%s:%s' % (commit, path)], cwd=str(root),
                            capture_output=True, text=True)
    if exists.returncode != 0:
        return None
    return git(root, 'show', '%s:%s' % (commit, path))


def sentence_only(removed):
    """Only the sentence lines a fixture diff removes; the generated counter is not a sentence.

    The line stays the unit - keying by the sentence text alone broke the comparison below, which
    looks the line up in the base file's lines. That bug made every regenerated fixture look like it
    was undoing other lanes' work, and it is why homz-174 was reported as stale when it was not."""
    kept = Counter()
    for line, count in removed.items():
        if SENTENCE_LINE.match(line):
            kept[line] += count
    return kept


def files_touched(root, commit):
    out = git(root, 'show', '--name-only', '--format=', commit) or ''
    return [line.strip() for line in out.splitlines() if line.strip()]


def check_commit(root, commit):
    """Problems with one commit, as a list of sentences. Empty means it is clean."""
    body = message(root, commit)
    if SOURCE not in body:
        return []
    bases = [line.split(BASE, 1)[1].strip() for line in body.splitlines() if line.startswith(BASE)]
    if not bases:
        return ['%s carries a Patch-Source but no Patch-Base, so nobody can check what it removed'
                % commit[:8]]
    problems = []
    for base in bases:
        if git(root, 'rev-parse', '--verify', '--quiet', base + '^{commit}') is None:
            problems.append('%s names a Patch-Base that does not resolve: %s' % (commit[:8], base))
            continue
        for path in files_touched(root, commit):
            removed = removed_lines(root, commit, path)
            if not removed:
                continue
            before = file_at(root, base, path)
            if before is None:
                problems.append('%s removes %d line(s) from %s, which does not exist at %s - so the '
                                'base cannot say whether that work was newer'
                                % (commit[:8], sum(removed.values()), path, base))
                continue
            if path == SENTENCE_FIXTURE:
                removed = sentence_only(removed)
                if not removed:
                    continue
            have = Counter(before.splitlines())
            newer = [line for line, count in removed.items() for _ in range(count) if not have[line]]
            if newer:
                problems.append('%s removes %d line(s) from %s that do not exist at %s - newer work '
                                'it was undoing: %s'
                                % (commit[:8], len(newer), path, base,
                                   ' | '.join(sorted({line.strip()[:90] for line in newer})[:3])))
    return problems


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--range', required=True,
                        help='the commits this push added, as <from>..<to>')
    parser.add_argument('--root', default='.')
    args = parser.parse_args(argv)

    root = Path(args.root).resolve()
    revs = commits(root, args.range)
    if revs is None:
        print('cannot read the range %s - that is not a pass' % args.range)
        return 2

    problems = []
    checked = 0
    for commit in revs:
        if SOURCE in message(root, commit):
            checked += 1
        problems.extend(check_commit(root, commit))

    if problems:
        for line in problems:
            print('FAIL: ' + line)
        print('%d problem(s) across %d patch commit(s)' % (len(problems), checked))
        return 1
    print('%d commit(s) read, %d carrying a Patch-Source, every removal present at its base'
          % (len(revs), checked))
    return 0


if __name__ == '__main__':
    sys.exit(main())
