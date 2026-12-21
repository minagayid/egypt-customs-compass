"""One numeral system per page: the Arabic pages print Latin digits too.

Mina's call on 17 December, made for the customs page and recorded in the build
script: "the interface prints Latin digits, so the Arabic prose does too: a page
whose counts are 19,303 and whose notes are ٨٨٦٨ is inconsistent with itself."
Every page here shows Latin digits in its controls - rate cards, inputs, tables,
the worksheet - so Arabic-Indic digits in the prose argue with the page they sit
on. The customs page was converted when he decided; this check holds the rest.

It reads every Arabic page in the bundle and fails on an Arabic-Indic digit in
the text a reader sees. Identifiers are unaffected: a tariff code, a statute
number, a licence name and a DOI are all Latin already.

The build converts the strings (see _latin_digits at the end of
build-atlas-pages.py, and the committed Arabic pages it cannot reach); this is the
proof that it worked, and the reason a new string cannot drift back.
"""
import re
import sys
from zipfile import ZipFile

ARABIC_INDIC = re.compile('[\u0660-\u0669\u06f0-\u06f9]')
ARABIC_SEPARATORS = re.compile('[\u066b\u066c]')


def visible(html):
    html = re.sub(r'<script.*?</script>', ' ', html, flags=re.S)
    html = re.sub(r'<style.*?</style>', ' ', html, flags=re.S)
    html = re.sub(r'<[^>]+>', ' ', html)
    return re.sub(r'\s+', ' ', html)


def main(path):
    problems = {}
    with ZipFile(path) as z:
        for name in z.namelist():
            if not name.endswith('.html'):
                continue
            if not (name.startswith('ar/') or '/ar/' in name):
                continue
            text = visible(z.read(name).decode('utf-8', 'replace'))
            digits = ARABIC_INDIC.findall(text)
            seps = ARABIC_SEPARATORS.findall(text)
            if digits or seps:
                sample = ''
                m = ARABIC_INDIC.search(text) or ARABIC_SEPARATORS.search(text)
                if m:
                    sample = text[max(0, m.start() - 40):m.start() + 30]
                problems[name] = (len(digits) + len(seps), sample)
    if problems:
        total = sum(v[0] for v in problems.values())
        print('FAIL: %d Arabic-Indic digits or separators in the text of %d Arabic pages:'
              % (total, len(problems)))
        for name, (n, sample) in sorted(problems.items(), key=lambda kv: -kv[1][0])[:10]:
            print('  %-34s %3d  ...%s' % (name, n, sample))
        print('Every page prints Latin digits in its controls; the prose has to match.')
        return 1
    print('PASS: every Arabic page prints Latin digits, in its prose as in its controls.')
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1] if len(sys.argv) > 1 else 'atlas.zip'))
