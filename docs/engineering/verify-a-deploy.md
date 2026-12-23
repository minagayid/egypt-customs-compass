# Verify the build before you record anything from the page

Rule: a read-back is only evidence when the page you read is the build that is deployed.
Check first, then record.

## The check, by hand

```bash
curl -s https://atlasworkbench.pages.dev/version.json | grep -o '"build": "[^"]*"'
curl -s https://atlasworkbench.pages.dev/innovator/ | grep -o 'site/innovator.js?v=[a-f0-9]*' | head -1
```

The two hashes must be the same. If they are not, reload the page (a hard reload if it
persists) and check again before you write down a single observation.

## The check, as a command

```bash
node scripts/verify-served-build.mjs                      # /innovator/
node scripts/verify-served-build.mjs https://atlasworkbench.pages.dev/ar/innovator/
```

Exit 0: the page and its assets agree with the deployment, and it prints the build and the
commit. Exit 1: the page is a previous build, reload it. Exit 2: it could not tell.

## Why this exists

On 23 December 2026, about two minutes after the deploy of `3750188` (build `5da7a416`), a
page loaded at `atlasworkbench.pages.dev/innovator/` came back as the previous build
(`459a2946`), with `/site/innovator.js?v=459a2946` in it. The fix under test was in the
deployed asset, so a read-back recorded from that copy would have reported a fixed defect as
still broken. A fresh load two minutes later took the new build.

## What makes a stale read safe to recognise

Every asset URL in a served page carries the build hash (`/site/innovator.js?v=5da7a416`),
and the whole page is rendered from one build. So a stale read is the *whole* previous build,
page and assets as a matching pair. It is never a new page with old scripts, which is the
state that produces confusing results. That is why the check above works with one comparison.

Both the page and the assets answer with `cache-control: public, max-age=0, s-maxage=0,
must-revalidate`, so nothing may reuse a copy without revalidating. The window is short and it
follows a deploy; it is not a standing condition.

## When the page stays stale after a reload

Then it is not a cache, and it is worth reporting as its own finding: the deployment or the
CDN is serving the wrong build. Say which page, which build you saw, and which build
`/version.json` named, with the time.
