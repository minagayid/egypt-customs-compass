# Gates: overnight Atlas fixes, measured on served bytes

OWNS: scripts/gate-*.mjs, atlas-dentaloop/**, atlas-homz/homzdoctor/app.js, atlas-pages/innovator.js, atlas-pages/signin.js, scripts/build-atlas-pages.py

Scope: every claim made tonight about atlasworkbench.pages.dev holds when read from the served site, not from the source.

- [ ] G1: the Denta Lab case survives a reload and a language switch
  CHECK: GATE_MODULES_DIR=/tmp/gatekit node scripts/gate-dentaloop-persist.mjs
  EXPECT: dentaloop persistence passed
  EVIDENCE: pending

- [ ] G2: the served claims about sources, the badge, the chip and the citation all hold
  CHECK: node scripts/gate-served-claims.mjs
  EXPECT: served claims passed
  EVIDENCE: pending

- [ ] G3: Show an example then Prepare on HomzDoctor produces a case without touching the slider
  CHECK: GATE_MODULES_DIR=/tmp/gatekit node scripts/gate-homz-example.mjs
  EXPECT: homzdoctor example passed
  EVIDENCE: pending

- [ ] G4: the served clinic pages name the deployment they describe and match what health reports
  CHECK: node scripts/gate-clinic-copy.mjs
  EXPECT: clinic copy passed
  EVIDENCE: pending

- [ ] G5: the Innovator Chat panel carries the disclosure and a reachable consent control, and Send leaves only after it is ticked
  CHECK: GATE_MODULES_DIR=/tmp/gatekit node scripts/gate-innovator-chat.mjs
  EXPECT: innovator chat passed
  EVIDENCE: pending

- [ ] G6: the note beside the charge components claims no language in any served page
  CHECK: node scripts/gate-charge-names-note.mjs
  EXPECT: charge names note passed
  EVIDENCE: pending
