"""Every English default a page's JavaScript falls back to must exist in that
page's dictionary, in every language the page is served in.

A page translates itself with L('key', 'English default'). When the dictionary
has the key, the default is never shown; when it does not, the page silently
prints English and nothing notices, because the dictionary comparison only
compares dictionaries with each other and the default lives in the JavaScript.
This check reads the built bundle, pairs each page's dictionary with the
L() calls in the scripts that page loads, and fails when a language would fall
back to English.

    python3 scripts/check-js-defaults.py atlas.zip
"""
import json, re, sys, zipfile

CALL = re.compile(r"""\bL\(\s*(['"])([A-Za-z0-9_]+)\1\s*,\s*(['"])((?:[^\\]|\\.)*?)\3""")
SCRIPT = re.compile(r'<script[^>]+src="([^"]+)"')
I18N = re.compile(r'id="i18n"[^>]*>(.*?)</script>', re.S)
PAGE = re.compile(r'^(?:[a-z-]+/)?[a-z0-9-]+/index\.html$')


def scripts_of(html):
    out = []
    for src in SCRIPT.findall(html):
        src = src.split('?')[0]
        if src.startswith('/'):
            out.append(src.lstrip('/'))
    return out


def main(argv):
    if len(argv) < 2:
        print('usage: check-js-defaults.py <bundle.zip>')
        return 2
    zf = zipfile.ZipFile(argv[1])
    names = set(zf.namelist())
    js_cache = {}
    bad = 0
    pages = 0
    checked = 0
    for name in sorted(n for n in names if n.endswith('.html') and PAGE.match(n)):
        html = zf.read(name).decode('utf-8', 'ignore')
        m = I18N.search(html)
        if not m:
            continue
        try:
            d = json.loads(m.group(1))
        except Exception:
            print('FAIL %s: the i18n block is not JSON' % name)
            bad += 1
            continue
        pages += 1
        calls = {}
        for src in scripts_of(html):
            if src not in names:
                continue
            if src not in js_cache:
                js_cache[src] = CALL.findall(zf.read(src).decode('utf-8', 'ignore'))
            for _, key, _, default in js_cache[src]:
                calls.setdefault(key, default)
        missing = []
        for key, default in sorted(calls.items()):
            checked += 1
            if key not in d or d[key] in (None, ''):
                missing.append('%s (default: %s)' % (key, default[:60]))
        if missing:
            print('FAIL %s: %d L() default(s) with no entry in this language' % (name, len(missing)))
            for x in missing:
                print('    %s' % x)
            bad += 1
    print('%d pages, %d L() calls checked, %d page(s) with an English default and no dictionary entry'
          % (pages, checked, bad))
    return 1 if bad else 0


if __name__ == '__main__':
    sys.exit(main(sys.argv))
