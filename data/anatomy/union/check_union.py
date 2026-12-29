#!/usr/bin/env python3
"""Check a coverage union: every row carries its provenance, nothing was silently dropped, and no identity
claim was made where identity was not proven.

    python3 check_union.py union-coverage-2026-12-29.json
"""
import json
import re
import sys

REQUIRED = ("union_id", "source", "source_index", "source_id", "licence", "provenance")


def norm(name):
    return re.sub(r"\s+", " ", (name or "").strip().lower())


def main(argv):
    if len(argv) != 2:
        print("usage: check_union.py <union.json>")
        return 2
    u = json.load(open(argv[1], encoding="utf-8"))
    rows = u["rows"]
    fails = []

    def report(name, ok, detail):
        print("%-4s %-52s %s" % ("ok" if ok else "FAIL", name, detail))
        if not ok:
            fails.append(name)

    missing = [r.get("union_id") for r in rows if any(r.get(k) in (None, "") for k in REQUIRED)]
    report("every row carries source, id, licence and provenance", not missing,
           "%d rows, %d missing a required field" % (len(rows), len(missing)))

    unnamed = [r["union_id"] for r in rows if not (r.get("name_en") or "").strip()]
    report("rows with no name in their source are counted, not hidden", True,
           "%d rows carry no name_en (a null name is not a name)" % len(unnamed))

    ids = [r["union_id"] for r in rows]
    report("union ids are unique", len(ids) == len(set(ids)), "%d rows, %d distinct ids" % (len(ids), len(set(ids))))

    declared = u["counts"]["rows"]
    report("row count matches the declared count", declared == len(rows), "declared %d, present %d" % (declared, len(rows)))

    src_total = sum(u["counts"]["by_source"].values())
    report("every source row is present", src_total == len(rows),
           "sources declare %d rows, union holds %d" % (src_total, len(rows)))

    by_name = {}
    for r in rows:
        by_name.setdefault(norm(r["name_en"]), []).append(r)
    shared = {n: g for n, g in by_name.items() if n and len({x["source"] for x in g}) > 1}
    uncommented = [n for n, g in shared.items() if not all(x.get("identity_note") for x in g)]
    report("shared display names are kept and noted", not uncommented,
           "%d shared names across sources, %d without a note" % (len(shared), len(uncommented)))

    bad_lic = [r["union_id"] for r in rows if r["licence"] != "CC-BY-4.0"]
    report("every row carries the same licence", not bad_lic, "%d rows, %d with another licence" % (len(rows), len(bad_lic)))

    note = (u.get("note") or "").lower()
    report("the file states it is not a merge or a dedup", ("not a merge" in note and "not a dedup" in note),
           "the note states what the union is")

    print()
    if fails:
        print("%d CHECK(S) FAILED" % len(fails))
        return 1
    print("UNION CHECKS PASSED")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
