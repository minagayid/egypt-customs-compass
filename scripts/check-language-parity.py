#!/usr/bin/env python3
"""Every language's page carries the same element ids as the English one.

A control whose markup exists in one language and not another is not a translation
gap: the code guards it with an `if`, so the panel renders with no list, no count
and no way to act, and nothing throws. That is how the HomzDoctor privacy panel
shipped: English had the toggle, the count and the clear control, Arabic had the
old markup, and a stored case was unreachable in Arabic while the page looked fine.

Usage:  check-language-parity.py <bundle.zip> [route ...]
"""
import re
import sys
import zipfile
from html.parser import HTMLParser
from pathlib import Path

LANGS = ('en', 'ar', 'es', 'de', 'fr', 'ru', 'hi', 'zh-hans')

# An id may differ by language only if it is listed here with the reason. Empty is
# the right size for this list: an exception is how the defect comes back.
ALLOWED = {}


class Ids(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.ids = set()

    def handle_starttag(self, tag, attrs):
        for k, v in attrs:
            if k == 'id' and v:
                self.ids.add(v)


def ids_of(html):
    p = Ids()
    p.feed(html)
    return p.ids


def path_for(lang, route):
    route = route.strip('/')
    if lang == 'en':
        return (route + '/index.html') if route else 'index.html'
    return (lang + '/' + route + '/index.html') if route else lang + '/index.html'


def main(argv):
    if len(argv) < 2:
        print(__doc__)
        return 2
    bundle = Path(argv[1])
    routes = argv[2:]
    with zipfile.ZipFile(bundle) as z:
        names = set(z.namelist())
        if not routes:
            routes = sorted({re.sub(r'^([a-z-]+/)?(.*?)(index\.html)?$', '', n)
                             for n in names if n.endswith('index.html')})
            routes = sorted({('/'.join(n.split('/')[:-1])) for n in names if n.endswith('index.html')})
        problems = 0
        checked = 0
        for route in routes:
            base = path_for('en', route)
            if base not in names:
                continue
            want = ids_of(z.read(base).decode('utf-8'))
            for lang in LANGS[1:]:
                path = path_for(lang, route)
                if path not in names:
                    continue
                html = z.read(path).decode('utf-8')
                # A route held back in a language serves a notice page instead of
                # the tool; that is a decision, not a missing control.
                if 'notice-page' in html:
                    continue
                checked += 1
                got = ids_of(html)
                missing = sorted(i for i in want - got if i not in ALLOWED)
                extra = sorted(i for i in got - want if i not in ALLOWED)
                if missing or extra:
                    problems += 1
                    print('FAIL %s vs en on /%s/' % (lang, route))
                    if missing:
                        print('   missing in %s: %s' % (lang, ', '.join(missing)))
                    if extra:
                        print('   only in %s: %s' % (lang, ', '.join(extra)))
        if problems:
            print('FAIL: %d page(s) carry a different set of ids from English' % problems)
            return 1
    print('PASS: %d language pages carry the same element ids as English' % checked)
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv))
