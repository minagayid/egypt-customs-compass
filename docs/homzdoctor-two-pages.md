# Two pages, three names in common, and why they are not one implementation

`/homzdoctor/app/` (app.js, the person's page) and `/homzdoctor/clinic/` (clinic.js, the clinician's
page) are separate documents that each load their own script. Three function names exist in both, and
the register asked whether that is duplication or a decision.

It is a decision, with one exception that is worth writing down. Neither script is a module: both are
classic scripts, so sharing code would mean a shared module loaded with a dynamic import on a page
that has to render before it can afford one. That is why the shared surface is three names and not a
library, and why the three are documented here rather than extracted.

| Name | app.js | clinic.js | Same? |
| --- | --- | --- | --- |
| `say` | Writes the status line, and pins it to the bottom of the screen while it is busy (`dataset.busy`). | Writes the status line only. | Almost. The busy pinning exists because the person's page can wait twenty seconds for a case and a message below the fold looks like a frozen page. The clinician's page answers from a queue that is already on screen. |
| `openCase` | Reads a case id and token from localStorage, then refreshes it from `/api/homz/cases` with that token. | Calls `/api/homz/clinic/case?id=` with the clinician's session and draws the detail view. | No. One is a person reopening their own case on their own device; the other is a clinician opening a case they were assigned. Same name, different authority, different endpoint, different view. |
| `boot` | Scrubs a legacy draft, asks whether the clinical check is configured, shows the form, and never opens a case or restores a draft on load. | Takes a reset token, loads the queue from `/api/homz/clinic/setup`, and routes to setup, queue or reset. | No. Nothing in common except the name and the fact that each runs once on load. |

## The rule

A name in both files is allowed only when this document says why. `tests/homzdoctor-two-pages.test.mjs`
computes the intersection of top-level function names in the two files and fails when a name appears
in both and is not in the table above, so the next duplicated function has to be argued for rather
than discovered later.

The failure the register recorded — a function existing twice and the wrong copy being served — is a
different thing: that is a build copying the wrong file, not two pages sharing a name. The build
copies `app.js` to `/homzdoctor/app.js` and `clinic.js` to `/homzdoctor/clinic.js` and each page loads
its own; `tests/homz-local-screen.test.mjs` and the parity checks cover the served copies.
