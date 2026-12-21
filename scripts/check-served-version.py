"""After a deploy: is the page the edge serves the one this build produced?

The bundle checker proves the pages and the assets inside the zip agree. It cannot
see what a visitor gets, and twice on 21 December the edge served a page from an
older build than the script beside it: the hub head came from a different build
script, and the customs page was older than its own script, so a feature that
existed in the code was not in the markup a reader received. The ?v= token makes
that visible: every /site/ link on every page carries this build's version, so a
page from another build carries another token.

Run after the deploy, with the same tree the bundle was built from.
"""
import re
import sys
import time
import urllib.request

import importlib
import os

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__))))
asset_version = importlib.import_module('build-atlas-pages').asset_version

BASE = sys.argv[1] if len(sys.argv) > 1 else 'https://atlasworkbench.pages.dev'
PAGES = ['/', '/customs/', '/procad/', '/homzdoctor/', '/innovator/', '/genopedia/',
         '/ar/', '/ar/customs/', '/ar/procad/', '/zh-hans/customs/']
WAIT_SECONDS = int(sys.argv[2]) if len(sys.argv) > 2 else 180

expected = asset_version(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))


def tokens(page):
    return set(re.findall(r'/site/[^"\s?]+\?v=([0-9a-f]{6,})', page))


def fetch(path):
    sep = '&' if '?' in path else '?'
    url = BASE + path + sep + 'cb=' + str(int(time.time() * 1000))
    req = urllib.request.Request(url, headers={
        'cache-control': 'no-cache',
        'pragma': 'no-cache',
        'user-agent': 'atlas-served-version-check/1 (+build verification)',
    })
    with urllib.request.urlopen(req, timeout=30) as r:
        return r.read().decode('utf-8', 'replace')


deadline = time.time() + WAIT_SECONDS
wrong = {}
while True:
    wrong = {}
    for path in PAGES:
        try:
            page = fetch(path)
        except Exception as e:  # a page that will not load is a failure of its own
            wrong[path] = 'could not be fetched: %s' % e
            continue
        got = tokens(page)
        if not got:
            wrong[path] = 'carries no versioned /site/ asset'
        elif expected not in got:
            wrong[path] = 'carries %s, this build is %s' % (sorted(got), expected)
    if not wrong or time.time() >= deadline:
        break
    time.sleep(10)

if wrong:
    print('FAIL: the edge is not serving this build (%s):' % expected)
    for path, why in wrong.items():
        print('  %-22s %s' % (path, why))
    sys.exit(1)

print('PASS: every served page carries this build\'s asset version (%s).' % expected)
