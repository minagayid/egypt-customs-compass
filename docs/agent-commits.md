# A commit names the agent that made it

Every commit in this repository used to be made as one shared identity, so `git log` could not
answer "which agent pushed this" and an agent's own report was the only evidence. On 21-22 December
that cost a night of stamping, left a QA row that could not be checked against the repository, and
produced a served `version.json` field that printed the same generic name for every deploy.

## The rule

Before your first commit in a clone, run:

    sh scripts/agent-identity.sh agent-01ABCDEFGHJKMNPQRSTVWXYZ01

The script sets `user.name` to `Atlas <role> (<agent id>)` and `user.email` to
`<agent id>@agents.atlas.invalid`. Use your own agent id, not someone else's. It is a local git
config, so it travels with that clone and no history is rewritten.

What this proves is authorship, not authority: a commit still carries whatever the pusher's token
allows. It answers "who made this", not "who was allowed to".

## What the served site says

`/version.json` carries:

- `build` - hash of the shared assets; the cache-busting token in every asset URL
- `functions` - hash of the function sources
- `bundle` - hash of every entry in the served archive except version.json itself
- `deployed_by` - the agent id of the commit whose push this deploy published, or
  `unattributed (...)` when that commit carries the shared identity
- `committed_at` - the time of that commit

`deployed_by` reads `unattributed` for any deploy whose tip commit was made before this rule was
followed. That is the honest answer, and it is the reason to follow the rule: an agent that does not
name itself makes the deploy unattributable for everyone reading the site.

## Landing someone else's patch

When an agent lands a patch another agent wrote, the landing agent's identity is what `git am`
records, so the author becomes invisible. Two things keep them visible:

- The owner puts `Authored-by: <agent id>` as a trailer at the end of the commit message. It is
  the record, and `git am` keeps it: a trailer survives the apply untouched.
- The landing agent leaves the `From:` line alone and never rewrites the message. If a patch
  arrives without a trailer, ask for it rather than inventing one, and if it has to be landed
  before the trailer arrives, say so in the report.

The served site answers "who published this" through `deployed_by`; the repository answers "who
wrote this" through the trailer and the author line. Neither replaces the other.
