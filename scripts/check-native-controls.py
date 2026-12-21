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
import posixpath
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


LINK = re.compile(r'<link[^>]+rel="stylesheet"[^>]*>', re.I)
SCRIPT = re.compile(r'<script[^>]+src="([^"]+)"[^>]*>', re.I)
HREF = re.compile(r'href="([^"]+)"')


def stylesheet_rule_missing(z, name, html):
    """A page that ships a filepick label must link a stylesheet that hides the input.

    The Arabic lab page links its own copy of denta.css, so the rule has to be in
    that copy too. Checking the markup alone let a page pass while the native
    control was still laid out and still printing the browser's words.
    """
    # The lab page builds its picker in JavaScript, so the page's own markup is not
    # where the label is: a linked script that writes one counts the same.
    css = ''
    picker_in_page = '<label class="filepick"' in html
    if not picker_in_page:
        for src in SCRIPT.findall(html):
            href = src.split('?')[0]
            path = (href[1:] if href.startswith('/')
                    else posixpath.normpath(posixpath.join(posixpath.dirname(name), href)))
            try:
                if '<label class="filepick"' in z.read(path).decode('utf-8', 'replace'):
                    picker_in_page = True
                    break
            except KeyError:
                continue
    if not picker_in_page:
        return None
    for link in LINK.findall(html):
        m = HREF.search(link)
        if not m:
            continue
        href = m.group(1).split('?')[0]
        if not href.endswith('.css'):
            continue
        path = (href[1:] if href.startswith('/')
                else posixpath.normpath(posixpath.join(posixpath.dirname(name), href)))
        try:
            css += z.read(path).decode('utf-8', 'replace')
        except KeyError:
            continue
    if '.filepick>input[type=file]' in css:
        return None
    return name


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
            missing_css = stylesheet_rule_missing(z, name, html)
            if missing_css:
                bad.append((missing_css, 'filepick label but no stylesheet hides the input'))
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
