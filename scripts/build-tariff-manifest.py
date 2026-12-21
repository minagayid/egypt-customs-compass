"""Write the tariff manifest the site reads, from the stores that exist.

    python3 scripts/build-tariff-manifest.py

Each store directory under data/tariffs is written by scripts/load-tariffs.py. This script
does not load anything itself: it lists what is present, with the release metadata the site
must show next to a rate (publisher, licence, attribution, as-of date, coverage). A
jurisdiction with no store is simply absent, and the site says so instead of showing a rate.
"""
import json
import subprocess
import sys
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
STORES = ROOT / "data" / "tariffs"
# Which jurisdictions may appear in the site's selector. A store that cannot answer the
# question a person actually has (what applies to my shipment) is worse than a shorter list,
# because it looks like coverage and behaves like a dead end. The data and the loader stay;
# only the listing is gated, so a store comes back the day it can speak. Egypt ships on
# Article 141 of Law 82 of 2002: the schedule is an official document, reproduced whole.
# A store ships when its loader has run and its licence allows us to publish the
# rates: US (no copyright claimed), EG (official document, Law 82/2002 art. 141),
# AU (CC BY 3.0 AU, attributed to the Department of Home Affairs).
SHIPPED = ("US", "EG", "AU", "EU", "GB", "CA")
# Two European stores can exist: "eu" is a day's TARIC publication (a delta, useful
# for nothing but the day it was taken) and "eu-cn" is the Combined Nomenclature
# annex, which is the schedule. Only the schedule ships.
SKIP_STORES = {"eu"}


def ensure_archived_stores() -> None:
    """Unpack the stores that travel as a compressed archive, and stop if one cannot be read.

    A manifest that lists a country whose chapters are not on disk advertises a rate the build
    cannot answer, so a failed unpack is fatal here rather than a warning."""
    result = subprocess.run([sys.executable, str(ROOT / "scripts" / "tariff-store-archive.py"), "--check"],
                            capture_output=True, text=True)
    if result.returncode != 0:
        raise SystemExit("tariff stores could not be unpacked:\n" + (result.stderr or result.stdout))


def main():
    ensure_archived_stores()
    stores = []
    held_back = []
    for index_path in sorted(STORES.glob("*/index.json")):
        index = json.loads(index_path.read_text(encoding="utf-8"))
        release = index["release"]
        if index_path.parent.name in SKIP_STORES:
            continue
        if release["jurisdiction"] not in SHIPPED:
            held_back.append({
                "jurisdiction": release["jurisdiction"],
                "path": index_path.parent.name,
                "label_en": release.get("label_en"),
                "label_ar": release.get("label_ar"),
                "reason_en": release.get("label_en") or release.get("notes"),
                "coverage": release.get("coverage"),
                "lines": (index.get("counts") or {}).get("lines"),
            })
            continue
        stores.append({
            "jurisdiction": release["jurisdiction"],
            "path": index_path.parent.name,
            "name_en": release.get("name_en", release["jurisdiction"]),
            "name_ar": release.get("name_ar", release["jurisdiction"]),
            "chapters": sorted(index["chapters"]),
            # Preferences live in their own file per chapter where the schedule prints one row
            # per agreement (the UK and Canada stores). The page fetches that file only when a
            # reader asks for rates by origin, so a code lookup does not carry 30 MB of
            # preferences nobody asked for.
            # One entry per (chapter, agreement): the page fetches the agreement the reader
            # asks about, which is small, instead of every agreement for the chapter, which is
            # what a static host refuses to serve at all.
            "preferential": {chapter: {slug: {"file": spec["file"], "origin_scope": spec.get("origin_scope")}
                                       for slug, spec in (entry.get("preferential") or {}).get("files", {}).items()}
                             for chapter, entry in index["chapters"].items()
                             if (entry.get("preferential") or {}).get("files")},
            "counts": index["counts"],
            "release": {
                "id": release["id"],
                "title": release["title"],
                "publisher": release["publisher"],
                "attribution": release["attribution"],
                "licence": release["licence"],
                "licence_url": release.get("licence_url"),
                "source_url": release["source_url"],
                "as_of_date": release["as_of_date"],
                # Which version of the publisher's release this store holds, where the source
                # publishes versions (the UK bulk download does, daily). A reader can judge
                # staleness from a version they can look up; they cannot from a read date alone.
                "bulk_version": release.get("bulk_version"),
                "schedule_effective_from": release["schedule_effective_from"],
                "reuse_status": release["reuse_status"],
                # A store that holds the whole published schedule says so in one word, so
                # the page prints the full-schedule sentence rather than "the rest is not
                # read yet" about a schedule that has been read to the end.
                "coverage": "full-schedule" if release.get("complete_scope", True) else release.get("coverage", "partial"),
                "label_en": release.get("label_en"),
                "label_ar": release.get("label_ar"),
                "notes": release.get("notes"),
                "skipped": release.get("skipped"),
            },
        })
    manifest = {
        "generated_utc": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "stores": stores,
        "held_back": held_back,
    }
    target = STORES / "index.json"
    target.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"{target}: {len(stores)} store(s) " + ", ".join(
        f"{store['jurisdiction']} {store['counts']['lines']} lines" for store in stores)
        + (f"; held back: " + ", ".join(h["jurisdiction"] for h in held_back) if held_back else ""))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
