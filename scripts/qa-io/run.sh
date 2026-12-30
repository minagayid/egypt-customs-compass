#!/bin/sh
# Offline regression checks, Node 24 and Python 3.12, no package downloads.
set -eu
unset PYTHONOPTIMIZE
root=$(cd "$(dirname "$0")/../.." && pwd)
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
cd "$work"
cp "$root"/scripts/qa-io/* .
mkdir -p app/atlas-pages app/atlas-genopedia app/atlas-dentaloop/assets
for file in procad.js mesh-obj.js innovator.js; do cp "$root/atlas-pages/$file" app/atlas-pages/; done
cp "$root/atlas-pages/customs.js" .
cp "$root/atlas-dentaloop/assets/crown-studio.js" app/atlas-dentaloop/assets/
for file in paging.mjs profile.mjs record-export.mjs search-export.mjs sequence.mjs; do cp "$root/atlas-genopedia/$file" app/atlas-genopedia/; done
printf '%s\n' '{"type":"module"}' > package.json
node geometry.mjs app
node extended.mjs app
python3 worksheet.py
node resilience.cjs
node amounts.cjs
EXTRA=1 REQUIRE_EXTRA=1 node records.mjs app reports
python3 verify.py reports
