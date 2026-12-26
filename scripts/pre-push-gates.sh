#!/usr/bin/env bash
# The gates that must pass before a push, run by git rather than remembered by a person.
#
# Why this exists: on 26 December the corpus check was on the pre-push list, was run on nine pushes,
# and was skipped on the tenth - the hurried one. That push went out with a snapshot that did not
# carry three new sentences, the deploy job failed at the corpus assertion, and the publish step never
# ran, so a fix sat on main unserved until a second build was spent. The failure was not that nobody
# knew the rule; it was that the rule depended on somebody remembering it in the one moment when
# nobody does.
#
# Install once per clone (hooks are not versioned):
#     ln -sf ../../scripts/pre-push-gates.sh .git/hooks/pre-push
# or, in a linked worktree:
#     ln -sf "$(git rev-parse --show-toplevel)/scripts/pre-push-gates.sh" "$(git rev-parse --git-common-dir)/hooks/pre-push"
#
# It runs the whole test suite and eslint. The whole suite, not a selection: on 26 December a hand-
# picked list of three test files went out with a red catalogue check that lived in a file whose name
# says nothing about the page it guards. A selection is a gate that measures the picker's imagination.
# The bundle gates need a build, which is what the CI job is for.
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
log="${TMPDIR:-/tmp}/prepush-gates.log"

echo "pre-push: the whole test suite (a few minutes; this is the gate, not a formality)"
if ! node --test >"$log" 2>&1; then
  echo "pre-push: the suite is RED - push refused."
  grep -E '^not ok' "$log" | head -20
  echo "pre-push: if the failure is the corpus snapshot, a sentence has no level: read the diff and"
  echo "pre-push: sanction it with HOMZ_CORPUS_UPDATE=1, or fix the sentence."
  echo "pre-push: log at $log"
  exit 1
fi

echo "pre-push: eslint"
if ! npx eslint atlas-pages --ext .js >>"$log" 2>&1; then
  echo "pre-push: eslint FAILED - log at $log"
  exit 1
fi

echo "pre-push: ok"
