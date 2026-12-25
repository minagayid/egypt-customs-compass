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
    """Return (value, source) for version.json's attributed_to and attribution_source.

    One meaning, whichever path carried the build: attributed_to is the commit author, because the
    question a reader has is "who wrote this". The workflow actor used to be folded in here as a
    fallback, which made the field mean the author on one deploy and the pusher on the next, and a
    reader could not tell which they were looking at. The actor now has its own field
    (triggered_by, below) so the two facts stay apart.

    The committer line is deliberately not consulted: on this repository it is a shared identity a
    tool rewrites, so it describes the rewrite rather than the author.

    source - 'commit author' when an author line exists, 'none' when there is nothing to name.
    """
    text = (author or '').strip()
    match = AGENT_ID.search(text)
    if match:
        return match.group(0), 'commit author'
    if text:
        return text, 'commit author'
    return 'unattributed (no commit identity)', 'none'


def triggered_by(actor='', event=''):
    """Who started the workflow that published the build, or '' when this was not a workflow run.

    A separate fact from the author: GitHub knows which account triggered a run, and that is the
    publisher of this build. It says nothing about who wrote the change.
    """
    actor = (actor or '').strip()
    if not actor:
        return ''
    return '%s (github actions, %s)' % (actor, (event or 'workflow').strip())
