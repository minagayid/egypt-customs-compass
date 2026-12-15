# Atlas brand hub pages (`/hub/`, `/ar/hub/`)

These files are the committed source for the brand-hub routes:

- `hub/` → `/hub/` and `/hub/calendar/` (English)
- `ar/hub/` → `/ar/hub/` and `/ar/hub/calendar/` (Arabic)

`scripts/build-atlas.py` copies this directory into the Pages bundle, so a push
to `main` rebuilds and republishes them. Before this directory existed, these
pages were only ever uploaded as a built artifact, so the live site could drift
from the repository.

The pages are `noindex, nofollow`, so the build leaves them out of `sitemap.xml`.

To change the hub, edit the HTML/CSS and the assets in `hub/assets/`, then push.
