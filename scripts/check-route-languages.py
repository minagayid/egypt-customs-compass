"""Every page the build emits must be reachable in every language it serves.

The route list is read out of the bundle, not written down here. That is the point:
a list can be out of date the moment somebody adds a route, which is how
/procad/scan/ shipped in English and Arabic while its six other languages 404ed
and the audit that was given a list did not notice.

A route counts as served in a language when the bundle holds that language's page
for it. English lives at the root, every other language under its own prefix.

Some pages are deliberately not in every language. They are listed in EXEMPT with
the reason, so a new one cannot slip through as an exception nobody agreed to:
adding to that list is a decision, and it shows up in a diff.
"""
import sys
from pathlib import Path
from zipfile import ZipFile

LANGS = ('en', 'ar', 'es', 'de', 'fr', 'ru', 'hi', 'zh-hans')

# Route -> why it is not in every language. Keep this list short and say why.
EXEMPT = {
    # Clinical intake: a mistranslated symptom question is worse than an English
    # one, so it stays English and Arabic and the page linking to it says so.
    'homzdoctor/app/': 'clinical intake: English and Arabic by decision, because a mistranslated clinical screen is worse than an English one',
    'homzdoctor/clinic/': 'clinician review: English and Arabic by decision, same reason as the intake app, and the HomzDoctor page says so before the link',
}


def routes_in(zf):
    """Every route the bundle serves, as {route: {lang: path}}."""
    routes = {}
    for name in zf.namelist():
        if name.startswith('functions/'):
            continue
        if name == 'index.html':
            route = ''
        elif name.endswith('/index.html'):
            route = name[:-len('index.html')]
        else:
            continue
        first, _, rest = route.partition('/')
        if first in LANGS:
            lang, base = first, rest
        else:
            lang, base = 'en', route
        routes.setdefault(base, {})[lang] = name
    return routes


def main(argv):
    if len(argv) != 2:
        raise SystemExit('usage: check-route-languages.py <bundle.zip>')
    zf = ZipFile(argv[1])
    routes = routes_in(zf)
    pages = sum(len(v) for v in routes.values())

    full, partial, exempt = [], [], []
    for base in sorted(routes):
        have = routes[base]
        if base in EXEMPT:
            exempt.append((base, sorted(have), EXEMPT[base]))
        elif len(have) == len(LANGS):
            full.append(base)
        else:
            partial.append((base, sorted(have)))

    print('%d routes, %d pages, %d languages' % (len(routes), pages, len(LANGS)))
    print('%d routes in all %d languages' % (len(full), len(LANGS)))
    for base, have, why in exempt:
        print('exempt  /%s  %s  (%s)' % (base, ', '.join(have), why))
    if partial:
        for base, have in partial:
            missing = [l for l in LANGS if l not in have]
            print('FAIL    /%s is missing %s' % (base, ', '.join(missing)))
        return 1
    print('PASS: every route the build emits is served in every language, '
          'except the %d that say why above' % len(exempt))
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv))
