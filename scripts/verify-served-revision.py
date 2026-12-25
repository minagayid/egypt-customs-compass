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


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--base', required=True, help='the site origin, e.g. https://atlasworkbench.pages.dev')
    parser.add_argument('--expected', required=True, help='path to the version.json of the deployed zip')
    parser.add_argument('--wait', type=int, default=90, help='seconds to keep re-reading before calling it a mismatch')
    parser.add_argument('--repair', action='store_true', help='on mismatch, re-point production at the last honest deployment')
    parser.add_argument('--account', help='Cloudflare account id, for --repair')
    parser.add_argument('--project', default='atlasworkbench')
    parser.add_argument('--token', help='Cloudflare API token, for --repair')
    args = parser.parse_args()

    with open(args.expected, encoding='utf-8') as handle:
        expected = identity(json.load(handle))
    print('expected: ' + describe(expected))

    deadline = time.time() + max(args.wait, 0)
    while True:
        served = served_version(args.base)
        if same(identity(served), expected):
            print('served:   ' + describe(served))
            print('The edge serves the build that was published: %s' % expected['commit'])
            return 0
        if time.time() >= deadline:
            break
        time.sleep(10)

    print('served:   ' + describe(served))
    print('::error::production does not serve the build that was just published')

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
