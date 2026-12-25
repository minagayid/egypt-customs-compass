#!/usr/bin/env python3
"""Assert each site's served sign-in configuration is the one the project carries.

Cloudflare applies environment changes only on the next deployment, so a variable that was set an
hour ago can still be unread by the edge. On 25 December four Google client ids were set and the
four served sites went on answering `google: false` - the variable list said the work was done and
the served host said it was not, and only a person reading the host noticed.

This reads the served host, one request per site, and compares each answer with what is declared
here. It runs after the deploy in the publish job, so "set but unread" fails the run rather than
waiting for someone to miss a button.

A site is declared enabled in the same commit that sets its client id variable. That is the only
thing this file knows: it does not read the Cloudflare API, because the served answer is the fact
that matters and the API is what was wrong.
"""
import argparse
import json
import sys
import urllib.request

# site -> expected `google` flag on the served /api/auth/setup answer.
#
# All six are configured now. GenoPedia was the last: while it read False this table was the check
# that caught a variable set and unread, and the moment its client id was added the table blocked a
# good deploy - the same check failing in the other direction. A site meant to be off belongs here as
# False deliberately, not by forgetting to update it.
EXPECTED = {
    'homzdoctor': True,
    'innovator': True,
    'customs': True,
    'procad': True,
    'dentaloop': True,
    'genopedia': True,
}


def read(base, tenant, timeout=20):
    url = '%s/api/auth/setup?tenant=%s&view=config&cb=%d' % (base.rstrip('/'), tenant, __import__('random').randrange(10 ** 9))
    request = urllib.request.Request(url, headers={'User-Agent': 'atlas-gate/1.0'})
    with urllib.request.urlopen(request, timeout=timeout) as response:
        return json.loads(response.read().decode('utf-8'))


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--base', default='https://atlasworkbench.pages.dev')
    args = parser.parse_args()

    problems = []
    for tenant, expected in sorted(EXPECTED.items()):
        try:
            answer = read(args.base, tenant)
        except Exception as error:  # a site that cannot be read is a failure, not a pass
            problems.append('%s: could not read the setup answer (%s)' % (tenant, error))
            continue
        google = answer.get('google')
        client_id = str(answer.get('google_client_id') or '')
        print('%-11s google=%-5s client_id=%s' % (tenant, google, (client_id[:16] + '...') if client_id else 'none'))
        if google is not expected:
            problems.append('%s: served google=%s, expected %s - a variable that is set but unread looks exactly like this'
                            % (tenant, google, expected))
        elif expected and not client_id:
            problems.append('%s: google is true but no client id was sent, so the page cannot render a button' % tenant)

    if problems:
        for line in problems:
            print('::error::' + line)
        return 1
    print('every site answers the sign-in configuration it is declared to have')
    return 0


if __name__ == '__main__':
    sys.exit(main())
