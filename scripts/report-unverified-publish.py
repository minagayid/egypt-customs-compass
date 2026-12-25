#!/usr/bin/env python3
"""Turn a failed read-back into an issue a person will see.

The publish job deploys, then reads back what the edge serves and compares all four hashes. When
that read-back fails, the build is already on production and the run is red - and until this
existed, the only trace was a log nobody was watching. A build that reaches production
unverified and unannounced is worse than a refused publish.

So: on exit 1 (mismatch) or exit 2 (unreadable) from verify-served-revision.py, the workflow runs
this and opens an issue carrying the identities as text a person can copy - the commit it meant to
serve, the four fields it actually read, which of them disagreed, the run, and the recovery
dispatch with its parameters filled in. Nothing is written on success, so the issue stream stays
meaningful.

  python3 scripts/report-unverified-publish.py --result verify.json --run-url URL \\
      --commit SHA --project atlasworkbench --title-out title.txt --body-out body.md
"""
import argparse
import json

FIELDS = ('commit', 'build', 'functions', 'bundle')


def block(identity):
    if not identity:
        return '(nothing readable)'
    return '\n'.join('%s: %s' % (field, identity.get(field) or 'missing') for field in FIELDS)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--result', required=True)
    parser.add_argument('--run-url', required=True)
    parser.add_argument('--commit', default='')
    parser.add_argument('--project', default='atlasworkbench')
    parser.add_argument('--title-out', required=True)
    parser.add_argument('--body-out', required=True)
    args = parser.parse_args()

    try:
        with open(args.result, encoding='utf-8') as handle:
            result = json.load(handle)
    except (OSError, ValueError):
        result = {'outcome': 'unreadable', 'served_unreadable': 'the result file was not written'}

    outcome = result.get('outcome') or 'unreadable'
    expected = result.get('expected') or {}
    served = result.get('served') or {}
    commit = expected.get('commit') or args.commit or 'unknown'
    short = commit[:8]

    if outcome == 'mismatch':
        title = 'Production unverified: %s is deployed but the edge serves something else' % short
        why = ('The deploy was accepted and the read-back found a readable identity that differs. '
               'The build that is live is not the build this run made.')
    else:
        title = 'Production unverified: %s was deployed and its identity could not be read' % short
        why = ('The deploy was accepted and the read-back could not establish what the edge serves. '
               '"I cannot tell" is not the same as "it is fine", so treat the served build as unknown.')

    disagreeing = result.get('disagreeing') or []
    missing = result.get('missing') or []
    lines = [
        'The publish job for `%s` deployed and then could not confirm what production serves.' % commit,
        '',
        why,
        '',
        '**Expected to serve**',
        '```',
        block(expected),
        '```',
        '',
        '**Read from the site**',
        '```',
        block(served) if served else ('unreadable: ' + (result.get('served_unreadable') or 'no identity returned')),
        '```',
        '',
    ]
    if disagreeing:
        lines += ['**Fields that disagree:** ' + ', '.join(disagreeing), '']
    if missing:
        lines += ['**Fields missing from the answer:** ' + ', '.join(missing), '']
    lines += [
        '**Run:** ' + args.run_url,
        '',
        '**Nothing has been changed by the job.** The verify step is read only, so production is',
        'wherever it was when the read happened. Moving it is a person\'s decision, made with the',
        '"Recover production to a named deployment" dispatch:',
        '',
        '```',
        'gh workflow run recover-production.yml \\',
        '  -f deployment_id=<the deployment id to point production at> \\',
        '  -f expected_commit=%s \\' % (expected.get('commit') or '<commit>'),
        '  -f expected_build=%s \\' % (expected.get('build') or '<build>'),
        '  -f expected_functions=%s \\' % (expected.get('functions') or '<functions>'),
        '  -f expected_bundle=%s' % (expected.get('bundle') or '<bundle>'),
        '```',
        '',
        'Pick the deployment id from the Pages deployments API for project `%s`; the four hashes' % args.project,
        'above are the identity that deployment must prove after the rollback.',
    ]

    with open(args.title_out, 'w', encoding='utf-8') as handle:
        handle.write(title + '\n')
    with open(args.body_out, 'w', encoding='utf-8') as handle:
        handle.write('\n'.join(lines) + '\n')
    print(title)


if __name__ == '__main__':
    main()
