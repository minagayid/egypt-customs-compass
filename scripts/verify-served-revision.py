#!/usr/bin/env python3
"""Verify that production serves the build it was just told to publish, and repair it if not.

On 25 December a deployment record said 65ce43d while the bytes behind it were the c168bf7
build: the deployment was a direct upload that stamped a commit hash it had not built from.
Every gate closed that afternoon would have named a served version, and the served version
would have been wrong. A publish that reports success it cannot see is worse than a stale
build, so the publish job now reads back what the edge serves and refuses to call that
success unless the two agree.

What "agree" means is the manifest: the four hashes in /version.json - commit, build,
functions, bundle - must equal the ones in the version.json of the zip that was deployed.
Comparing the commit alone would miss a bundle built from another tree and labelled with
the right commit, which is the same failure with better paperwork.

  python3 scripts/verify-served-revision.py --base https://atlasworkbench.pages.dev \
      --expected dist/version.json --wait 90

Exit 0 when the edge serves the expected revision. Exit 1 with both identities printed when
it does not. With --repair, a mismatch re-points production at the newest older deployment
whose own bytes match its own label, one deployment at a time, and reports what it settled on.
"""
import argparse
import json
import re
import sys
import time
import urllib.error
import urllib.request

FIELDS = ('commit', 'build', 'functions', 'bundle')


# The edge answers 403 to urllib's default user agent, so the read carries one of its own. A
# 403 is reported as unreadable rather than as a mismatch: the job still fails, but the message
# says which of the two happened.
AGENT = 'atlas-verify-served-revision/1'


def get_json(url, token=None, timeout=30):
    request = urllib.request.Request(url)
    request.add_header('User-Agent', AGENT)
    if token:
        request.add_header('Authorization', 'Bearer ' + token)
    with urllib.request.urlopen(request, timeout=timeout) as response:
        return json.loads(response.read().decode('utf-8'))


def served_version(base):
    """What the edge says it serves. The cache-buster matters: version.json is no-store, but a
    query that changes every call is the only thing that proves the answer is not a stale copy
    held by something in front of it."""
    url = base.rstrip('/') + '/version.json?cb=' + str(int(time.time() * 1000))
    try:
        return get_json(url)
    except (urllib.error.URLError, json.JSONDecodeError, TimeoutError) as error:
        return {'error': str(error)}


def identity(stamp):
    return {field: (stamp or {}).get(field) for field in FIELDS}


def same(a, b):
    return all(a.get(field) and a.get(field) == b.get(field) for field in FIELDS)


def describe(stamp):
    if 'error' in (stamp or {}):
        return 'unreadable: ' + str(stamp['error'])
    parts = ['%s=%s' % (field, (stamp or {}).get(field) or 'missing') for field in FIELDS]
    return ' '.join(parts)


def production_deployments(account, project, token):
    url = ('https://api.cloudflare.com/client/v4/accounts/%s/pages/projects/%s/deployments?per_page=20'
           % (account, project))
    payload = get_json(url, token=token)
    if not payload.get('success'):
        raise SystemExit('could not list deployments: %s' % payload.get('errors'))
    rows = []
    for deployment in payload.get('result') or []:
        if (deployment.get('environment') or '') != 'production':
            continue
        rows.append({
            'id': deployment.get('id'),
            'commit': ((deployment.get('deployment_trigger') or {}).get('metadata') or {}).get('commit_hash') or '',
        })
    return rows


def rollback(account, project, token, deployment_id):
    url = ('https://api.cloudflare.com/client/v4/accounts/%s/pages/projects/%s/deployments/%s/rollback'
           % (account, project, deployment_id))
    request = urllib.request.Request(url, data=b'{}', method='POST')
    request.add_header('User-Agent', AGENT)
    request.add_header('Authorization', 'Bearer ' + token)
    request.add_header('content-type', 'application/json')
    with urllib.request.urlopen(request, timeout=60) as response:
        return json.loads(response.read().decode('utf-8'))



def read_url(url):
    request = urllib.request.Request(url)
    request.add_header('User-Agent', AGENT)
    with urllib.request.urlopen(request, timeout=30) as response:
        return response.read().decode('utf-8', 'replace')


def page_build_token(html):
    """The build token the page's own asset links carry. When it equals version.json's build the
    page came out of the same build as the rest of the site; when it does not, two deployments are
    being served at once."""
    found = re.findall(r'\?v=([0-9a-f]{6,12})', html)
    return found[0] if found else ''


def check_pair(spec, build=''):
    """One served page and one served data file that must carry the same numbers.

    A pair can disagree in two ways and this says which: the page's build token differs from the
    site's build (two deployments served at once), or the tokens match and the numbers do not (the
    build contradicts itself - on 25 December the anatomy page's counts were typed into the HTML
    while the index beside it was generated, so the page kept claiming 716 structures and 205 bones
    after the library had grown to 718 and 207)."""
    stamp = 'cb=' + str(int(time.time() * 1000))
    page_html = read_url(spec['page'] + ('&' if '?' in spec['page'] else '?') + stamp)
    document = json.loads(read_url(spec['data'] + ('&' if '?' in spec['data'] else '?') + stamp))
    values = []
    for path in spec['data_json']:
        node = document
        for part in path.split('.'):
            node = node.get(part) if isinstance(node, dict) else None
            if node is None:
                break
        values.append(node)
    found = re.search(spec['page_regex'], page_html)
    page_values = list(found.groups()) if found else []
    token = page_build_token(page_html)
    ok = bool(found) and [str(v) for v in page_values] == [str(v) for v in values]
    if ok:
        cause = ''
    elif token and build and token != build:
        cause = 'two deployments served at once: the page carries build %s and the site says %s' % (token, build)
    else:
        cause = 'the page and its data disagree inside one build: the number is typed, not derived'
    return {'page': spec['page'], 'data': spec['data'], 'ok': ok, 'page_values': page_values,
            'data_values': values, 'page_build_token': token, 'build': build, 'cause': cause}



# A health route is a served surface like any other, and a new field on it is a new claim. It must
# answer with a small JSON object and never with an internal dump: a binding name, a key, a stack.
# The ladder lane is adding model_ladder to /api/homz/health, so this reports the keys it sees
# rather than requiring one, and fails only on the things a health route must never print.
HEALTH_LEAKS = ('CLOUDFLARE_API_TOKEN', 'ATLAS_OWNER_TOKEN', 'authorization', 'Bearer ',
                'AI_GATEWAY', 'api_token', 'password', 'secret')


def check_health(base):
    url = base.rstrip('/') + '/api/homz/health?cb=' + str(int(time.time() * 1000))
    request = urllib.request.Request(url)
    request.add_header('User-Agent', AGENT)
    try:
        with urllib.request.urlopen(request, timeout=30) as response:
            body = response.read().decode('utf-8', 'replace')
            code = response.status
    except urllib.error.HTTPError as error:
        return {'url': url, 'ok': False, 'code': error.code, 'problem': 'the health route answered %d' % error.code}
    except urllib.error.URLError as error:
        return {'url': url, 'ok': False, 'code': 0, 'problem': 'unreachable: %s' % error}
    try:
        parsed = json.loads(body)
    except json.JSONDecodeError:
        return {'url': url, 'ok': False, 'code': code, 'problem': 'the body is not JSON'}
    if not isinstance(parsed, dict):
        return {'url': url, 'ok': False, 'code': code, 'problem': 'the body is not an object'}
    leaked = [marker for marker in HEALTH_LEAKS if marker in body]
    too_big = len(body) > 2048
    problem = ''
    if leaked:
        problem = 'the body carries something a health route must not print: ' + ', '.join(leaked)
    elif too_big:
        problem = 'the body is %d bytes, which is a dump rather than a health line' % len(body)
    return {'url': url, 'ok': not problem, 'code': code, 'problem': problem,
            'keys': sorted(parsed), 'bytes': len(body),
            'model_ladder': 'model_ladder' in parsed}


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--base', required=True, help='the site origin, e.g. https://atlasworkbench.pages.dev')
    parser.add_argument('--expected', required=True, help='path to the version.json of the deployed zip')
    parser.add_argument('--wait', type=int, default=90, help='seconds to keep re-reading before calling it a mismatch')
    parser.add_argument('--repair', action='store_true', help='on mismatch, re-point production at the last honest deployment')
    parser.add_argument('--account', help='Cloudflare account id, for --repair')
    parser.add_argument('--project', default='atlasworkbench')
    parser.add_argument('--token', help='Cloudflare API token, for --repair')
    parser.add_argument('--health', action='store_true',
                        help='also check /api/homz/health answers a small JSON object and prints no secret')
    parser.add_argument('--pair', action='append', default=[], metavar='SPEC',
                        help='JSON {page,page_regex,data,data_json}: a page and a data file that must carry the same numbers')
    args = parser.parse_args()

    with open(args.expected, encoding='utf-8') as handle:
        expected = identity(json.load(handle))
    print('expected: ' + describe(expected))

    deadline = time.time() + max(args.wait, 0)
    matched = False
    while True:
        served = served_version(args.base)
        if same(identity(served), expected):
            print('served:   ' + describe(served))
            print('The edge serves the build that was published: %s' % expected['commit'])
            matched = True
            break
        if time.time() >= deadline:
            break
        time.sleep(10)

    if not matched:
        print('served:   ' + describe(served))
        print('::error::production does not serve the build that was just published')

    failures = 0
    if args.health:
        result = check_health(args.base)
        if result['ok']:
            print('health ok: %d bytes, keys %s%s' % (result['bytes'], ','.join(result['keys']),
                                                      ', model_ladder present' if result['model_ladder'] else ''))
        else:
            failures += 1
            print('::error::health: %s (%s)' % (result['problem'], result['url']))

    if args.pair:
        for raw in args.pair:
            result = check_pair(json.loads(raw), build=expected.get('build') or '')
            if result['ok']:
                print('pair agrees: %s %s' % (result['page'], result['page_values']))
            else:
                failures += 1
                print('::error::pair disagrees: %s says %s and %s says %s - %s'
                      % (result['page'], result['page_values'], result['data'], result['data_values'], result['cause']))
        if failures:
            return 1

    if matched:
        return 0
    if not args.repair:
        return 1
    if not (args.account and args.token):
        print('::error::--repair needs --account and --token')
        return 1

    # Walk back through older production deployments and stop at the first whose own bytes match
    # its own label. A rollback is only honest when the thing it lands on can prove what it is.
    for deployment in production_deployments(args.account, args.project, args.token)[1:6]:
        if not deployment['commit']:
            continue
        print('trying %s, recorded as %s' % (deployment['id'], deployment['commit']))
        rollback(args.account, args.project, args.token, deployment['id'])
        for _ in range(9):
            time.sleep(10)
            landed = served_version(args.base)
            if (identity(landed).get('commit') or '') == deployment['commit']:
                print('rolled production back to %s, which serves its own commit' % deployment['commit'])
                print('served:   ' + describe(landed))
                return 1
    print('::error::no older deployment serves the commit it is labelled with; production needs a human')
    return 1


if __name__ == '__main__':
    sys.exit(main())
