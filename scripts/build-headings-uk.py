"""Heading names for the UK store, from the publisher's own commodity hierarchy.

    python3 scripts/build-headings-uk.py /workspace/uk/commodities-v4.0.1690.csv > data/customs/headings-gb.json

The measures report that builds the store names each commodity but not its heading, and taking
a name from the lines beneath a heading gives a description of one product ("Brushless
synchronous alternating current electric motors with permanent magnets...") where a heading
name belongs ("Electric motors and generators"). The commodities report carries the hierarchy:
a code ending in 000000 is the four-digit heading and carries the authority's own heading
description. Every word here is the publisher's.
"""
import csv
import json
import sys


def main(path: str) -> int:
    headings = {}
    hs6 = {}
    with open(path, encoding="utf-8", newline="") as fh:
        for row in csv.DictReader(fh):
            code = "".join(c for c in (row.get("commodity__code") or "") if c.isdigit())
            description = (row.get("commodity__description") or "").strip()
            if not code or not description:
                continue
            if len(code) == 10 and code.endswith("000000"):
                headings[code[:4]] = {"hs4": code[:4], "ch": code[:2], "en": description, "ar": ""}
            elif len(code) >= 6:
                key = code[:6]
                if key not in hs6 or len(description) < len(hs6[key]):
                    hs6[key] = description
    out = []
    for hs4 in sorted(headings):
        entry = dict(headings[hs4])
        entry["hs6"] = [{"k": k, "d": hs6[k]} for k in sorted(hs6) if k.startswith(hs4)]
        out.append(entry)
    sys.stdout.write(json.dumps({
        "jurisdiction": "GB",
        "generated_from": "commodities report of the same bulk version, heading rows (code ending 000000)",
        "headings": out,
    }, ensure_ascii=False, indent=1))
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1]))
