"""Two served scripts must not carry copies of one function that disagree.

A function that exists in more than one served script is either the same function (one body, the
others importing or calling it) or it is not a copy at all. What must not happen is the third case:
the same function, copied, and then fixed in one place only. That is how the DentaLoop crown studio
came to hand over meshes the landing page refused, and how four separate fixes were needed for one
defect.

The check reads the built bundle, so it sees what a reader downloads, not the source tree. For each
function name that appears in more than one script it compares the bodies:

  identical                     fine, one body per name
  different, and not similar    not a copy; two unrelated functions that share a name (draw, load,
                                apply are generic names, and measured on this tree such pairs score
                                0.005 to 0.106)
  different, and >= THRESHOLD   drift: the same code, changed in one place. Fails the build.

The threshold is the definition of a copy, not a tolerance: measured on this tree, real drifted
copies score 0.889 to 0.98 and unrelated same-named functions score below 0.11, so 0.85 sits in an
empty band. A copy that genuinely has to differ is named in EXCEPTIONS with its reason, and every
exception is printed on every run so it cannot be forgotten.

    python3 scripts/check-function-bodies.py atlas.zip
"""
import difflib
import re
import sys
import zipfile
from pathlib import Path

THRESHOLD = 0.85
MIN_BODY = 120
NAME = re.compile(r'(?:export\s+)?(?:async\s+)?function\s+([A-Za-z_$][\w$]*)\s*\(')

# (function, first script, second script) -> why the two bodies must differ.
# Empty on purpose: a copy that has to differ is a design decision, and this is where it is stated.
EXCEPTIONS = {}


def bodies(text):
    """Every named function body in a script, brace-matched, name -> body."""
    out = {}
    for m in NAME.finditer(text):
        i = m.end() - 1
        depth, j = 0, i
        while j < len(text):
            if text[j] == '{':
                depth += 1
            elif text[j] == '}':
                depth -= 1
                if depth == 0:
                    break
            j += 1
        body = text[i:j + 1]
        if len(body) >= MIN_BODY:
            out.setdefault(m.group(1), body)
    return out


def scripts(source):
    """(name, text) for every served script, from a built zip or an unpacked tree."""
    if source.is_dir():
        for p in sorted(source.rglob('*')):
            if p.suffix in ('.js', '.mjs') and p.is_file():
                yield p.relative_to(source).as_posix(), p.read_text(encoding='utf-8', errors='replace')
        return
    with zipfile.ZipFile(source) as z:
        for n in sorted(z.namelist()):
            if n.endswith(('.js', '.mjs')):
                yield n, z.read(n).decode('utf-8', 'replace')


def main(argv):
    if len(argv) != 2:
        print(__doc__.strip().splitlines()[-1].strip())
        return 2
    source = Path(argv[1])
    seen = {}
    for path, text in scripts(source):
        for name, body in bodies(text).items():
            seen.setdefault(name, []).append((path, body))

    drift, copies, checked = [], 0, 0
    for name, found in sorted(seen.items()):
        for i in range(len(found)):
            for j in range(i + 1, len(found)):
                (fa, ba), (fb, bb) = found[i], found[j]
                checked += 1
                if ba == bb:
                    copies += 1
                    continue
                ratio = difflib.SequenceMatcher(None, ba, bb).ratio()
                if ratio < THRESHOLD:
                    continue
                key = (name, fa, fb) if fa < fb else (name, fb, fa)
                reason = EXCEPTIONS.get(key)
                if reason:
                    print('exception  %-14s %s / %s (%.3f): %s' % (name, fa, fb, ratio, reason))
                    continue
                drift.append((name, fa, fb, ratio))

    print('%d scripts, %d same-name pairs compared, %d identical copies'
          % (len({p for v in seen.values() for p, _ in v}), checked, copies))
    if drift:
        for name, fa, fb, ratio in drift:
            print('::error::%s differs between %s and %s (%.3f similar: one copy, changed in one place)'
                  % (name, fa, fb, ratio), file=sys.stderr)
        print('%d drifted copies. One body per name, or state the exception and why.' % len(drift),
              file=sys.stderr)
        return 1
    print('no function is carried in two scripts with different bodies')
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv))
