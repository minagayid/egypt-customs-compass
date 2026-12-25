#!/usr/bin/env python3
"""Point production at one named, preverified deployment, and prove what landed.

This exists because the publish job used to carry the repair itself. `verify-served-revision.py`
ran with `--repair` on every push to main, and when the edge answered something it did not like -
including a 403, a timeout, or JSON it could not parse - it walked back through older production
deployments and re-pointed production at the first one whose commit matched its own label. Three
things were wrong with that and all three are fixed here rather than there:

  * It ran without a person. A read it could not make was treated as a deploy that had failed,
    and the answer to "I cannot tell" was a write.
  * It chose its own target. "The newest older deployment" is a policy, not a decision anyone
    made, and it compared only the commit, so a bundle built from another tree and labelled with
    the right commit would have passed.
  * It retried the write. Each attempt in the walk was a fresh rollback, so an unknown state
    could produce several writes before it stopped.

So this script runs only from `workflow_dispatch`, and the dispatch names the deployment and the
four hashes it expects to serve. It reads production first: if that read is unreadable it stops
without writing, because a write on top of an unknown state is how you get two of them. If
production already serves the target it stops without writing. Otherwise it performs exactly one
rollback, then reads all four fields back - commit, build, functions, bundle - and fails loudly
when any of them differs from the target. There is no walk, no second attempt and no default
target.
"""
import argparse
import json
import sys
import time
import urllib.error
import urllib.request

FIELDS = ('commit', 'build', 'functions', 'bundle')
AGENT = 'atlas-recover-production/1'


def get_json(url, token=None, timeout=30):
    request = urllib.request.Request(url)
    request.add_header('User-Agent', AGENT)
    if token:
        request.add_header('Authorization', 'Bearer ' + token)
    with urllib.request.urlopen(request, timeout=timeout) as response:
        return json.loads(response.read().decode('utf-8'))


def served(base, timeout=30):
    url = base.rstrip('/') + '/version.json?cb=' + str(int(time.time() * 1000))
    try:
        return get_json(url, timeout=timeout)
    except (urllib.error.URLError, json.JSONDecodeError, TimeoutError, ValueError) as error:
        return {'error': str(error)}


def identity(stamp):
    return {field: (stamp or {}).get(field) for field in FIELDS}


def describe(stamp):
    if 'error' in (stamp or {}):
        return 'unreadable: ' + str(stamp['error'])
    return ' '.join('%s=%s' % (field, (stamp or {}).get(field) or 'missing') for field in FIELDS)


def rollback(api_base, account, project, token, deployment_id, timeout=60):
    url = ('%s/accounts/%s/pages/projects/%s/deployments/%s/rollback'
           % (api_base.rstrip('/'), account, project, deployment_id))
    request = urllib.request.Request(url, data=b'{}', method='POST')
    request.add_header('User-Agent', AGENT)
    request.add_header('Authorization', 'Bearer ' + token)
    request.add_header('content-type', 'application/json')
    with urllib.request.urlopen(request, timeout=timeout) as response:
        return json.loads(response.read().decode('utf-8'))


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--base', required=True, help='the site origin, e.g. https://atlasworkbench.pages.dev')
    parser.add_argument('--deployment', required=True, help='the one Pages deployment id to point production at')
    parser.add_argument('--expected-commit', required=True)
    parser.add_argument('--expected-build', required=True)
    parser.add_argument('--expected-functions', required=True)
    parser.add_argument('--expected-bundle', required=True)
    parser.add_argument('--account', required=True, help='Cloudflare account id')
    parser.add_argument('--project', default='atlasworkbench')
    parser.add_argument('--token', required=True, help='Cloudflare API token')
    parser.add_argument('--api-base', default='https://api.cloudflare.com/client/v4')
    parser.add_argument('--wait', type=int, default=120, help='seconds to wait for the four fields to agree')
    parser.add_argument('--read-timeout', type=int, default=30)
    args = parser.parse_args()

    target = {'commit': args.expected_commit, 'build': args.expected_build,
              'functions': args.expected_functions, 'bundle': args.expected_bundle}
    print('target:   ' + describe(target))

    before = served(args.base, timeout=args.read_timeout)
    print('serving:  ' + describe(before))
    if 'error' in before:
        print('::error::production could not be read before the write (%s).' % before['error'])
        print('Nothing was written: a rollback on top of an unknown state is how you get two.')
        return 2
    if identity(before) == target:
        print('Production already serves the target. Nothing was written.')
        return 0

    try:
        rollback(args.api_base, args.account, args.project, args.token, args.deployment)
    except (urllib.error.URLError, json.JSONDecodeError, TimeoutError, ValueError) as error:
        print('::error::the rollback request itself failed: %s' % error)
        print('Nothing further will be written. Check production by hand before trying again.')
        return 2
    print('Rolled production to deployment %s. This is the only write this run makes.' % args.deployment)

    deadline = time.time() + max(args.wait, 0)
    while True:
        landed = served(args.base, timeout=args.read_timeout)
        if identity(landed) == target:
            print('serving:  ' + describe(landed))
            print('Production serves the target on all four fields: %s' % target['commit'])
            return 0
        if time.time() >= deadline:
            print('serving:  ' + describe(landed))
            print('::error::production does not serve the target on all four fields')
            print('expected: ' + describe(target))
            print('Nothing further will be written; no second rollback is attempted.')
            return 1
        time.sleep(10)


if __name__ == '__main__':
    sys.exit(main())
