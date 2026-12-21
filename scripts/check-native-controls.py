"""No page may ship a file input whose text the browser writes.

A file input's "Choose File" and "No file chosen" are drawn by the browser in the
browser's own language, not the page's. On the Arabic DentaLoop page that put two
English strings in the middle of otherwise Arabic copy, on the first control a
reader touches. Hiding the native control and labelling it from the page's own
wording is the fix; this is the check that keeps it fixed.

The rule is structural, so it holds in every language: a file input either carries
`hidden`, or the `visually-hidden` class, or sits inside a `label.filepick` whose
CSS hides it and shows the page's own button. Nothing about it depends on reading
the rendered text, which is what makes it reliable across eight languages.
"""
import re
import sys
from zipfile import ZipFile

INPUT = re.compile(r'<input\b[^>]*>', re.I)
HIDDEN_OK = (
    re.compile(r'\bhidden\b', re.I),
    re.compile(r'class="[^"]*visually-hidden[^"]*"', re.I),
)


def hidden_by_wrapper(html, start):
    """True when the input sits inside <label class="filepick"> ... </label>."""
    before = html[:start]
    open_at = before.rfind('<label class="filepick"')
    if open_at == -1:
        return False
    return before.rfind('</label>') < open_at


def main(path):
    bad = []
    with ZipFile(path) as z:
        for name in z.namelist():
            if not name.endswith('.html'):
                continue
            html = z.read(name).decode('utf-8', 'replace')
            for m in INPUT.finditer(html):
                tag = m.group(0)
                if not re.search(r'type="file"', tag, re.I):
                    continue
                if any(p.search(tag) for p in HIDDEN_OK):
                    continue
                if hidden_by_wrapper(html, m.start()):
                    continue
                bad.append((name, tag[:120]))
    if bad:
        print('FAIL: %d file inputs would print the browser\'s own words on the page:' % len(bad))
        for name, tag in bad[:12]:
            print('  %-44s %s' % (name, tag))
        print('Wrap the input in <label class="filepick"> with a .filepick-btn carrying')
        print('the page\'s wording, or mark it hidden and drive it from your own button.')
        return 1
    print('PASS: every file input is labelled from the page, in every language.')
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1] if len(sys.argv) > 1 else 'atlas.zip'))
