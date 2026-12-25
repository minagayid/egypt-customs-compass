#!/usr/bin/env python3
"""Is the deploy actually up, or only announced?

Three things have to agree before a build is served, and on 25 December 2026 two of them agreed while
the third did not: /version.json named the new commit, the deployment record named it too, and the
function routes were still answering from the previous deployment. A read taken in that window reports
a good deploy as broken, which is how a night of work gets re-diagnosed as a regression.

  the manifest     /version.json: commit, build, functions, bundle
  the page token   a page's own ?v=, which must be the manifest's build
  the function     /api/build, which the build writes with the functions hash it stamped

The check waits, because the window closes on its own, and it names which of the three disagreed so a
reader knows whether to wait or to look for a bad deploy.

  python3 scripts/check-served-identity.py --base https://atlasworkbench.pages.dev --wait 120
"""
import argparse
import json
import sys
import time
import urllib.request

FIELDS = ('commit', 'build', 'functions', 'bundle')
PAGE = '/homzdoctor/account/'


def read(base, path, timeout=20):
    url = '%s%s%s%scb=%d' % (base.rstrip('/'), path, '&' if '?' in path else '?', '', int(time.time() * 1000))
    request = urllib.request.Request(url, headers={'User-Agent': 'atlas-gate/1.0', 'Cache-Control': 'no-cache'})
    with urllib.request.urlopen(request, timeout=timeout) as response:
        return response.read().decode('utf-8', 'replace')


def identity(base):
    """What the three surfaces say, as a dict of disagreements (empty means they agree)."""
    try:
        manifest = json.loads(read(base, '/version.json'))
    except Exception as error:  # noqa: BLE001 - a check that cannot read is a disagreement, not a pass
        return {'manifest': 'unreadable: %s' % error}
    problems = {}
    for field in FIELDS:
        if not manifest.get(field):
            problems['manifest'] = 'version.json has no %s' % field
            break
    try:
        page = read(base, PAGE)
    except Exception as error:  # noqa: BLE001
        problems['page'] = 'unreadable: %s' % error
        page = ''
    token = ''
    marker = 'v='
    at = page.find(marker)
    if at != -1:
        token = page[at + len(marker):].split('"')[0].split('&')[0].split("'")[0][:40]
    if token and manifest.get('build') and not token.startswith(str(manifest['build'])[:8]):
        problems['page'] = 'page token %s, manifest build %s' % (token, manifest.get('build'))
    try:
        func = json.loads(read(base, '/api/build'))
    except Exception as error:  # noqa: BLE001
        func = None
        problems['function'] = 'no identity route (%s)' % error
    if func is not None:
        if func.get('functions') != manifest.get('functions'):
            problems['function'] = 'route says %s, manifest says %s' % (
                func.get('functions'), manifest.get('functions'))
        elif func.get('build') != manifest.get('build'):
            problems['function'] = 'route says build %s, manifest says %s' % (
                func.get('build'), manifest.get('build'))
    return problems


def main(argv):
    parser = argparse.ArgumentParser()
    parser.add_argument('--base', default='https://atlasworkbench.pages.dev')
    parser.add_argument('--wait', type=int, default=0, help='seconds to keep trying while they disagree')
    parser.add_argument('--interval', type=int, default=10)
    args = parser.parse_args(argv[1:])

    deadline = time.time() + max(0, args.wait)
    while True:
        problems = identity(args.base)
        if not problems:
            print('served identity agrees: manifest, page token and function all name the same build')
            return 0
        for where in sorted(problems):
            print('DISAGREE %-9s %s' % (where, problems[where]))
        if time.time() >= deadline:
            print('FAIL: the three do not agree after %ds. A manifest that names a new commit while a '
                  'function answers the old one means the deploy is still propagating; a page token that '
                  'disagrees means a stale edge. Neither is a pass.' % args.wait, file=sys.stderr)
            return 1
        time.sleep(args.interval)


if __name__ == '__main__':
    sys.exit(main(sys.argv))
