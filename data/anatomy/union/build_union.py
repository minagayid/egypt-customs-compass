#!/usr/bin/env python3
"""Build a coverage union of two anatomy indexes. Not a merge, not a dedup.

Every row keeps its own source and its own id. Where two rows share a display name, both stay and both carry
a note saying so: identity is not established and nothing here proves it. The union exists to show coverage,
not to make a smaller number.

    python3 build_union.py library-v4.5-index.json served-index.json union-coverage.json
"""
import hashlib
import json
import re
import sys


def norm(name):
    return re.sub(r"\s+", " ", (name or "").strip().lower())


def main(argv):
    if len(argv) != 4:
        print("usage: build_union.py <ours.json> <served.json> <out.json>")
        return 2
    ours_path, served_path, out_path = argv[1], argv[2], argv[3]
    ours = json.load(open(ours_path, encoding="utf-8"))
    served = json.load(open(served_path, encoding="utf-8"))

    rows = []
    for r in ours["structures"]:
        rows.append({
            "union_id": "v45:" + r["id"],
            "source": "bp3d-4.0",
            "source_index": "library-v4.5-index.json",
            "source_id": r["id"],
            "name_en": r.get("name_en"),
            "name_ar": r.get("name_ar"),
            "kind": r.get("kind"),
            "region": r.get("region"),
            "fma": r.get("fma"),
            "mesh": r.get("mesh"),
            "triangles": r.get("triangles"),
            "licence": r.get("licence"),
            "provenance": "BodyParts3D 4.0, DBCLS, CC BY 4.0; region evidence " + str(r.get("evidence")),
            "identity_note": None,
        })
    for r in served["structures"]:
        rows.append({
            "union_id": "served:" + r["id"],
            "source": "served-3.0.0",
            "source_index": "served library index 3.0.0 (build of 3fc24411 + historical patch)",
            "source_id": r["id"],
            "name_en": r.get("name_en"),
            "name_ar": r.get("name_ar"),
            "kind": r.get("kind"),
            "region": r.get("region"),
            "fma": r.get("fma"),
            "mesh": r.get("mesh"),
            "triangles": r.get("triangles"),
            "licence": r.get("licence"),
            "provenance": "BodyParts3D 4.0, DBCLS, CC BY 4.0, as carried by the served library index",
            "identity_note": None,
        })

    by_name = {}
    for row in rows:
        by_name.setdefault(norm(row["name_en"]), []).append(row)
    collisions = 0
    for name, group in by_name.items():
        if len(group) < 2 or not name:
            continue
        sources = {g["source"] for g in group}
        if len(sources) < 2:
            continue
        collisions += 1
        for row in group:
            others = [g["union_id"] for g in group if g["union_id"] != row["union_id"]]
            row["identity_note"] = ("shares a display name with " + ", ".join(others) +
                                    "; both rows are kept and identity is not established")

    out = {
        "schema": "anatomy-coverage-union/0.1",
        "generated": "2026-12-29",
        "note": ("Coverage union of two indexes. Not a merge and not a dedup: every row keeps its source and "
                 "its id, and rows that share a display name are both kept with a note. The union is an upper "
                 "bound on coverage, not a count of distinct anatomy."),
        "sources": [
            {"name": "bp3d-4.0", "index": "library-v4.5-index.json",
             "sha256": hashlib.sha256(open(ours_path, "rb").read()).hexdigest(),
             "rows": len(ours["structures"])},
            {"name": "served-3.0.0", "index": "served library index",
             "sha256": hashlib.sha256(open(served_path, "rb").read()).hexdigest(),
             "rows": len(served["structures"])},
        ],
        "counts": {
            "rows": len(rows),
            "by_source": {s: sum(1 for r in rows if r["source"] == s) for s in ("bp3d-4.0", "served-3.0.0")},
            "by_kind": {},
            "shared_display_names": collisions,
            "rows_with_identity_note": sum(1 for r in rows if r["identity_note"]),
        },
        "rows": rows,
    }
    for r in rows:
        out["counts"]["by_kind"][r["kind"]] = out["counts"]["by_kind"].get(r["kind"], 0) + 1
    json.dump(out, open(out_path, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print("union rows:", len(rows))
    print("by source:", out["counts"]["by_source"])
    print("by kind:", sorted(out["counts"]["by_kind"].items(), key=lambda kv: -kv[1]))
    print("shared display names:", collisions, "rows carrying the note:", out["counts"]["rows_with_identity_note"])
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
