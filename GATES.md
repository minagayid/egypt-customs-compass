# Gates: overnight Atlas fixes, measured on served bytes

OWNS: scripts/gate-*.mjs, atlas-dentaloop/**, atlas-homz/homzdoctor/app.js, atlas-pages/innovator.js, atlas-pages/signin.js, scripts/build-atlas-pages.py

Scope: every claim made tonight about atlasworkbench.pages.dev holds when read from the served site, not from the source.

- [x] G1: the Denta Lab chart survives a reload and a language switch, and the lab order clears on reload as the page says
  CHECK: GATE_MODULES_DIR=/tmp/gatekit node scripts/gate-dentaloop-persist.mjs
  EXPECT: dentaloop persistence passed
  EVIDENCE: automatic-evidence=v1; definition-sha256=7a9c88661c4acc019aa546b4a79f9aa673248b1a8bdd39b08e4444136e31b674; exit=0; EXPECT=matched; output-sha256=d4926229a0e3a69816e52a032c50858252199cc44bf76157eebb4bfd32e1bce3; output-bytes=155; shell=/bin/sh; cwd=/tmp/atlE; path=a531d4f0af40/11 entries

- [x] G2: the served claims about sources, the badge, the chip and the citation all hold
  CHECK: node scripts/gate-served-claims.mjs
  EXPECT: served claims passed
  EVIDENCE: automatic-evidence=v1; definition-sha256=1ca313df7b2962a2de02cda0b70ee8a586eed3c2c89127f8e3b2f55540629009; exit=0; EXPECT=matched; output-sha256=d552481479e76d13813fa27bade6cb96c2fc547291550173d1bea8ab1aa4014e; output-bytes=105; shell=/bin/sh; cwd=/tmp/atlE; path=a531d4f0af40/11 entries

- [x] G3: Show an example then Prepare on HomzDoctor produces a case without touching the slider
  CHECK: GATE_MODULES_DIR=/tmp/gatekit node scripts/gate-homz-example.mjs
  EXPECT: homzdoctor example passed
  EVIDENCE: automatic-evidence=v1; definition-sha256=0b401b749f8cc19efb9ff881be0619dd524ea43d5b019204f822a575589135c6; exit=0; EXPECT=matched; output-sha256=ff6873b66b493aa3c618c2abb5f0d1eff3f103bdc55ab64f064f44d8856ce374; output-bytes=87; shell=/bin/sh; cwd=/tmp/atlE; path=a531d4f0af40/11 entries

- [x] G4: the served clinic pages name the deployment they describe and match what health reports
  CHECK: node scripts/gate-clinic-copy.mjs
  EXPECT: clinic copy passed
  EVIDENCE: automatic-evidence=v1; definition-sha256=c2c06e2bbc628af36ba17ea8dbf363380dba16e9fe4171935ec2c8fe293febc4; exit=0; EXPECT=matched; output-sha256=3f1908fa6888883fdc0850da33d1e405fb3b0220e5f8b716097c83454d371e5c; output-bytes=98; shell=/bin/sh; cwd=/tmp/atlE; path=a531d4f0af40/11 entries

- [x] G5: the Innovator Chat panel carries the disclosure and a reachable consent control, and Send leaves only after it is ticked
  CHECK: GATE_MODULES_DIR=/tmp/gatekit node scripts/gate-innovator-chat.mjs
  EXPECT: innovator chat passed
  EVIDENCE: automatic-evidence=v1; definition-sha256=f092c35871287e1ae4fea3f6ba869fb6279efb41b17780717dc7a4ee856dafc8; exit=0; EXPECT=matched; output-sha256=34f170922493823782bcfa5bac44aaf953b51e3232360a9777b842dad65333f5; output-bytes=143; shell=/bin/sh; cwd=/tmp/atlE; path=a531d4f0af40/11 entries

- [x] G6: the note beside the charge components claims no language in any served page
  CHECK: node scripts/gate-charge-names-note.mjs
  EXPECT: charge names note passed
  EVIDENCE: automatic-evidence=v1; definition-sha256=87fd0211f4a5c1863638ff8a0febc52f53dd1373448273d580ec5d5c3bbaaebf; exit=0; EXPECT=matched; output-sha256=4f23eda586f44faadb98f34ee9408a92d8f7a0ede15f5244c5c0249ed5a9ecf2; output-bytes=93; shell=/bin/sh; cwd=/tmp/atlE; path=a531d4f0af40/11 entries

- [x] G7: the eight Denta Lab trees carry the same behaviour and the case survives a reload in each
  CHECK: GATE_MODULES_DIR=/tmp/gatekit node scripts/gate-dentaloop-trees.mjs
  EXPECT: dentaloop trees passed
  EVIDENCE: automatic-evidence=v1; definition-sha256=36980f92ba8217ffdb6dfeaedb46e645e8f5524e0ac5caaff2508f440ad24a93; exit=0; EXPECT=matched; output-sha256=f9c2cf229b8a8f754a094005dc39b96882a0945ed0ad785421265603575aa4ed; output-bytes=186; shell=/bin/sh; cwd=/tmp/atlE; path=a531d4f0af40/11 entries

- [x] G8: an empty sent date reads as missing, not invalid, in all eight Denta Lab trees, and the invalid check is still in the served script of every tree
  CHECK: GATE_MODULES_DIR=/tmp/gatekit node scripts/gate-dentaloop-missing-wording.mjs
  EXPECT: dentaloop missing wording passed
  EVIDENCE: automatic-evidence=v1; definition-sha256=020efed66e0748c072b0fee326ca69164f3a69d913154a8d9956fd484a548c18; exit=0; EXPECT=matched; output-sha256=105a297b3bdd8a7bfd8bf1beeb7bbbbaf8a6791bf511ce90a811a73a9cc71fcf; output-bytes=156; shell=/bin/sh; cwd=/tmp/atlE; path=a531d4f0af40/11 entries

- [x] G9: the HomzDoctor landing promises only what this deployment keeps, and a demonstration case says nothing was stored, before and after a reload
  CHECK: GATE_MODULES_DIR=/tmp/gatekit node scripts/gate-homz-storage-truth.mjs
  EXPECT: homz storage truth passed
  EVIDENCE: automatic-evidence=v1; definition-sha256=e08065dd0a08206f76dcda2ddf80757a83af0126d382b66bcbfd53fcbb6bfaa8; exit=0; EXPECT=matched; output-sha256=11c586ee317222126494aa9afbff39d78150eb59b557632bfecd70431bcbd5e9; output-bytes=198; shell=/bin/sh; cwd=/tmp/atlE; path=a531d4f0af40/11 entries

- [x] G10: a case saved by an earlier build is named as such on a demonstration deployment, listed with Open and Delete, and Delete removes it from the list and the device
  CHECK: GATE_MODULES_DIR=/tmp/gatekit node scripts/gate-homz-earlier-cases.mjs
  EXPECT: homz earlier cases passed
  EVIDENCE: automatic-evidence=v1; definition-sha256=c3598778456bd65f517644ff17edd4fbc4d9e0a9ac98df360a4ec91b6f9f96a7; exit=0; EXPECT=matched; output-sha256=d171089c135e9bdbb42357994cb63661efc8ddeb62f37aa0b7ed6e0686b93848; output-bytes=192; shell=/bin/sh; cwd=/tmp/atlE; path=a531d4f0af40/11 entries

- [x] G11: the HomzDoctor landing labels the clinician door as a sign-in in all eight languages, the old invitation is gone, and the page behind it asks for the clinic account without showing a stranger a case
  CHECK: GATE_MODULES_DIR=/tmp/gatekit node scripts/gate-clinic-door.mjs
  EXPECT: clinic door passed
  EVIDENCE: automatic-evidence=v1; definition-sha256=de02fb9f1cfe5ce7a087c14371623a0bc2ba4c1f6d5ca7ee66499a78c5525a87; exit=0; EXPECT=matched; output-sha256=42938bfd32cbd9a7612a56f6c980afbced37952c93fdcad03976f0c17b64fe1b; output-bytes=173; shell=/bin/sh; cwd=/tmp/atlE; path=a531d4f0af40/11 entries

- [x] G12: the exchange rate the customs money path converts at is a source the Sources page names and links in all eight languages, and the hub badge counts what that page lists
  CHECK: GATE_MODULES_DIR=/tmp/gatekit node scripts/gate-fx-source.mjs
  EXPECT: fx source passed
  EVIDENCE: automatic-evidence=v1; definition-sha256=77b861cf440d8d3680e6de48b6461b1b55c1c9dc9adff4a6362f892ea240ebf4; exit=0; EXPECT=matched; output-sha256=2b7d30361eecc30b7db35fae18114212d4a9905abd81c9fa8f23fdbb23493585; output-bytes=172; shell=/bin/sh; cwd=/tmp/atlE; path=a531d4f0af40/11 entries
