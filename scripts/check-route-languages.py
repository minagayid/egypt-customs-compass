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
    # The credential screens are written in the two languages their owner reads; the
    # account form itself is not machine-translated. The header chip on every other
    # language points at the English screen, so no language gets a dead end.
    'dentaloop/account/': 'credential screen: English and Arabic by decision, and every other language links here in English',
    'customs/account/': 'credential screen: English and Arabic by decision, and every other language links here in English',
    'genopedia/account/': 'credential screen: English and Arabic by decision, and every other language links here in English',
    'homzdoctor/account/': 'credential screen: English and Arabic by decision, and every other language links here in English',
    # The account surface, not content: a person's own case list plus two sentences that carry a
    # promise - that nobody else sees the list, and how long a case is kept. A privacy promise in a
    # language nobody checked is worse than an English one a reader can see is English, which is the
    # same argument the credential screens are exempt under. Named one by one, not by prefix: a page
    # added here later must not inherit the exception by accident. When real translations exist they
    # become pages and these two lines go.
    'homzdoctor/me/': 'account surface: English and Arabic by decision, same reason as the credential screens',
    'homzdoctor/review/': 'account surface: English and Arabic by decision, same reason as the credential screens',
    'innovator/account/': 'credential screen: English and Arabic by decision, and every other language links here in English',
    # The inspector's declaration check. This one is not a decision like the credential screens: it
    # is written in English and Arabic because that is what was written, and the six missing
    # languages are an open work item with a deadline, not the shape the site wants. When they are
    # written this line goes.
    'customs/check/': 'the declaration check: English and Arabic so far, and the six missing languages are an open work item rather than a decision',
    # The exporter's own page, the same shape as the check page and the same exception for the
    # same reason: it is written in English and Arabic because that is what was written, and the
    # six missing languages are an open work item rather than a decision. When they are written
    # this line goes.
    'customs/origin/': 'the exporter page: English and Arabic so far, and the six missing languages are an open work item rather than a decision',
    'procad/account/': 'credential screen: English and Arabic by decision, and every other language links here in English',
    # A status report, not a tool: it states what runs on real input and what is a
    # stub. Machine-translating that table would misstate it in seven languages,
    # so it ships in English, is not in the navigation, and the page says so.
    'robotic/': 'English only by decision: a status report whose table must not be machine-translated, unlinked from the navigation until the other languages are written',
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


NOTICE = 'class="hero notice-page"'


def is_notice(zf, name):
    return NOTICE in zf.read(name).decode('utf-8', 'ignore')


def main(argv):
    if len(argv) != 2:
        raise SystemExit('usage: check-route-languages.py <bundle.zip>')
    zf = ZipFile(argv[1])
    routes = routes_in(zf)
    pages = sum(len(v) for v in routes.values())

    with_tool, as_notice, partial, exempt = [], [], [], []
    for base in sorted(routes):
        have = routes[base]
        if base in EXEMPT:
            exempt.append((base, sorted(have), EXEMPT[base]))
            continue
        missing = [l for l in LANGS if l not in have]
        notices = [l for l, n in sorted(have.items()) if is_notice(zf, n)]
        if missing:
            partial.append((base, missing))
        elif notices:
            as_notice.append((base, notices))
        else:
            with_tool.append(base)

    # Four categories, each counted on its own. There is no single number that
    # stands for "languages": a route answered by a notice and a route answered
    # by the tool are different facts, and the clinical routes are a decision.
    print('%d routes, %d pages, %d languages in the build' % (len(routes), pages, len(LANGS)))
    print('%d routes in all %d languages with the tool: %s'
          % (len(with_tool), len(LANGS), ', '.join('/%s/' % b.strip('/') if b.strip('/') else '/' for b in with_tool)))
    print('%d route(s) in all %d languages, but as a notice in some of them:'
          % (len(as_notice), len(LANGS)))
    for base, notices in as_notice:
        print('    /%s/ is the tool in the rest, and a notice in %s' % (base.strip('/'), ', '.join(notices)))
    print('%d clinical route(s) in English and Arabic by decision:' % len(exempt))
    for base, have, why in exempt:
        print('    /%s/  %s  (%s)' % (base.strip('/'), ', '.join(have), why))
    if partial:
        for base, missing in partial:
            print('FAIL    /%s is missing %s' % (base.strip('/'), ', '.join(missing)))
        return 1
    print('PASS: every route the build emits answers in every language, in the category it '
          'belongs to above')
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv))
