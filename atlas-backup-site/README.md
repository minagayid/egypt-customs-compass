# Demo mirror (`atlas-workbench-backup`)

These files are the committed source for https://atlas-workbench-backup.pages.dev,
the mirror the Atlas site links to for the Innovator, Genopedia and HomzDoctor
previews and the official-tariff pages:

- `/` and `/ar/` — the projects index in English and Arabic
- `/innovator/` — the Innovator evidence-dossier preview
- `/genopedia/` — the Genopedia research-metadata preview
- `/homzdoctor/` — the HomzDoctor synthetic-care preview
- `/trade/` and `/trade/ar/` — the official tariff pages

They used to exist only as an uploaded artifact on a Direct Upload project, so the
mirror could drift from the repository. The `publish-backup` job in
`.github/workflows/demo-checks.yml` deploys this directory to the
`atlas-workbench-backup` project on every push to `main`, next to the main site.

Edit these files here and push; do not upload the directory by hand.
