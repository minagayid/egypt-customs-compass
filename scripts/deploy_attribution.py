"""Who published a build, and where that answer came from.

version.json carries one field a reader uses to ask "who put this live". It used to be filled from
the commit's committer line only, which on this repository is a shared identity: ten deploys in a
row said "unattributed (Instinct agent <agent@instinct.local>)" while the agent id sat in the author
line the whole time (register #87).

Reading both lines fixed that case and not the next one. A commit made by a person, or by an agent
that forgot to name itself, still carries no id, and "unattributed" is then a true statement about
the commit and a useless one about the deploy: GitHub always knows which account triggered the
workflow, and that is the publisher of this build. So the fallback names the workflow actor and says
so, rather than dressing a shared name up as an identity.

Nothing here decides who may publish. It only reports who did.
"""
import re

# ULIDs, which is what an agent id is: 26 characters, Crockford base32.
AGENT_ID = re.compile(r'agent-[0-9A-HJKMNP-TV-Z]{26}')


def deployed_by(author='', committer='', actor='', event=''):
    """Return (value, source) for version.json.

    value  - the agent id when a commit line names one, else the workflow actor, else the best
             remaining description of a commit identity.
    source - 'commit author', 'commit committer', 'workflow actor' or 'none', so a reader can tell
             an agent id apart from a fallback without parsing the value.
    """
    for source, line in (('commit author', author), ('commit committer', committer)):
        match = AGENT_ID.search(line or '')
        if match:
            return match.group(0), source
    actor = (actor or '').strip()
    if actor:
        return '%s (github actions, %s)' % (actor, (event or 'workflow').strip()), 'workflow actor'
    return 'unattributed (%s)' % ((author or committer or '').strip() or 'no commit identity'), 'none'
