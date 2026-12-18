# Innovator labels: where a new string has to go, and why that is a tax

Read this before adding a control or any user-visible string to the Innovator page.

## The three places

A page label used by the Innovator template (`{t['...']}`) lives in **three** places, and a
miss in any one of them is caught only by the build's parity assertion:

1. `scripts/build-atlas-pages.py` — the English page dict, inside the big `t(...)` call.
2. `scripts/build-atlas-pages.py` — the Arabic page dict, in the same file but a separate
   `t(...)` call. English is not inherited by Arabic.
3. `scripts/atlas_<lang>.py` — one page dict per remaining language: `es`, `de`, `fr`,
   `ru`, `hi`, `zh-hans`.

There is a fourth home for strings the client reads at runtime rather than the template:
`I18N['innovator']['<lang>'].update(dict(...))`, again one entry per language, and the
English one must be added in `build-atlas-pages.py` **before** the `for _code in
LOCALE_MODULES:` loop, or the parity assertion runs before the key exists and fails.

## What that costs

Adding two labels for a paper/patent tab took four build cycles on 18 December 2026:
once for the English dict, once because the Arabic dict is separate, once because the six
language modules were missed, and once because an English key was inserted after the
parity loop instead of before it. Each cycle is a full build plus a translations check, and
none of them is visible until the build runs.

The parity assertion is the thing that catches it, so never remove it and never "fix" a
failure by adding the key only where the build complained.

## The fix, when someone has the time

Give the labels one home: one table per page in one file, with every language as a column
or one JSON file per language, and generate both the template dicts and the client
`I18N` entries from it. Then a new control needs one row, not seven edits, and the
parity assertion becomes structural rather than a thing you discover by failing.

Not done on 18 December 2026 on purpose: it is a build refactor and the page was mid-audit.
