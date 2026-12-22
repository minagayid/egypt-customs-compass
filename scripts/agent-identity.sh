#!/bin/sh
# Give a commit a name that says which agent made it.
#
# Every commit in this repository was made as one shared identity, so `git log` could not answer
# "who pushed this" and a report was the only evidence. On 21-22 December that cost a night of
# stamping and one wrong row. Run this once per clone before committing:
#
#   sh scripts/agent-identity.sh agent-01M9ZH9JFJ264SZV84G5ZRJG8P
#
# It proves authorship, not authority: the push still carries whatever the pusher's token allows.
set -eu
id="${1:?usage: agent-identity.sh <agent-id> [role]}"
role="${2:-agent}"
case "$id" in
  agent-*) ;;
  *) echo "expected an agent id such as agent-01ABC..., got: $id" >&2; exit 2 ;;
esac
git config user.name "Atlas $role ($id)"
git config user.email "$id@agents.atlas.invalid"
echo "committer is now: $(git config user.name) <$(git config user.email)>"
