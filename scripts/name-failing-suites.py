#!/usr/bin/env python3
"""Name the suites a red run failed in, so a blocked publish is attributable without a log.

Every publish waits for one test job, and that job runs the whole suite for six projects. On 25
December two ProCAD scan tests held four other lanes' verified fixes at the door for the
afternoon, and the run page said only "Run synthetic workflow and settlement checks" failed. The
hold was right; the silence was not. Nothing here changes what publishes - it only puts the
failing file names on the run page and in the job summary.

  node --test 2>&1 | tee tests.log
  python3 scripts/name-failing-suites.py tests.log
"""
import re
import sys
import os

FILE = re.compile(r'(tests/[A-Za-z0-9._/-]+\.test\.mjs)')
# A GitHub log line carries an ISO timestamp prefix; a local run does not. Both are read here,
# because the same script runs against a captured log and against the live stream.
FAILED = re.compile(r'^\s*(?:\d{4}-\d{2}-\d{2}T\S+\s+)?(?:\u2716|\u00d7|not ok)\s+(.*)$')
COUNT = re.compile(r'^\s*(?:\d{4}-\d{2}-\d{2}T\S+\s+)?#\s*fail\s+(\d+)')


def main():
    path = sys.argv[1] if len(sys.argv) > 1 else ''
    try:
        with open(path, encoding='utf-8', errors='replace') as handle:
            lines = handle.read().splitlines()
    except OSError:
        print('::error title=Publish blocked::the test log could not be read, so the failing suite is unknown')
        return 0

    files = []
    names = []
    failed = 0
    for line in lines:
        match = COUNT.match(line)
        if match:
            failed = int(match.group(1))
            continue
        if not FAILED.match(line):
            continue
        found = FILE.search(line)
        if found and found.group(1) not in files:
            files.append(found.group(1))
        else:
            name = FAILED.match(line).group(1).strip()
            name = re.sub(r'\s*\(\d+(?:\.\d+)?ms\)$', '', name).strip()
            if name.lower() == 'failing tests:':
                continue
            if name and not name.endswith('.test.mjs') and len(name) < 160 and name not in names:
                names.append(name)

    # A test file that failed is named on its own line, but node also lists the individual tests;
    # when the file lines are missing, the failing test names still say which area of the tree the
    # block came from, so they are printed rather than left out.
    if not files and not names and not failed:
        print('::error title=Publish blocked::the test job failed and the log names no failing suite')
        return 0

    headline = ('Publish blocked: ' + ', '.join(files[:3]) + ' failed') if files else ('Publish blocked: ' + ', '.join(names[:2]) + ' failed')
    if len(files) > 3:
        headline += ' (+%d more)' % (len(files) - 3)
    print('::error title=%s::%d failing test%s; files: %s'
          % (headline, failed or len(names) or len(files), '' if failed == 1 else 's',
             ', '.join(files) if files else 'not named in the log'))

    summary = os.environ.get('GITHUB_STEP_SUMMARY')
    if summary:
        with open(summary, 'a', encoding='utf-8') as handle:
            handle.write('### Publish blocked by the test job\n\n')
            if files:
                handle.write('Failing files:\n\n')
                for name in files:
                    handle.write('- `%s`\n' % name)
                handle.write('\n')
            if names:
                handle.write('Failing tests:\n\n')
                for name in names[:12]:
                    handle.write('- %s\n' % name)
                handle.write('\n')
    return 0


if __name__ == '__main__':
    sys.exit(main())
