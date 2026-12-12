"""Check the public response for each reviewed line. Never change rates automatically."""
from hashlib import sha256
import json
from pathlib import Path
from subprocess import check_output
from urllib.request import urlopen

root = Path(__file__).resolve().parents[1]
rows = json.loads(check_output(["node", "--input-type=module", "-e",
    "import './site/duty-reference.js';console.log(JSON.stringify(globalThis.CustomsDutyReference.rows))"], cwd=root))
if not rows:
    raise SystemExit("No reviewed lines")
changed = []
for row in rows:
    code = row["code"]
    if not (len(code) == 10 and code.isascii() and code.isdecimal()):
        raise ValueError("Unexpected tariff code")
    printed = "/".join(code[i:i+2] for i in range(0,10,2))
    url = f"https://customs.gov.eg/Services/TrfDetails?trfNumber={printed}&trfType=1"
    with urlopen(url, data=b"", timeout=25) as response:
        body = response.read(2_000_000)
    if sha256(body).hexdigest() != row["responseSha256"] or json.loads(body)["Number"] != printed:
        changed.append(code)
    else:
        print(code, "matched")
if changed:
    raise SystemExit(f"Manual review required for {changed}")
