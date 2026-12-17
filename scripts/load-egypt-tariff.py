"""Build the Egyptian tariff store from the crawled authority parts.

    python3 scripts/load-egypt-tariff.py --read-on 2026-12-17

The crawl (scripts/crawl-egypt-tariff.py) reads the authority's public lookup into
data/tariffs/eg/parts. This turns those parts into the same store shape every other
jurisdiction uses, carrying the store's own label, the legal basis and the notes about what
the authority prints and what it does not.
"""
import argparse
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from tariff_loaders import egypt_customs
from tariff_loaders.base import LoaderError

ROOT = Path(__file__).resolve().parents[1]
STORE = ROOT / "data" / "tariffs" / "eg"


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(description=__doc__,
                                     formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--read-on", required=True,
                        help="the date the authority's lookup was read (YYYY-MM-DD)")
    parser.add_argument("--parts", default=str(STORE / "parts"))
    parser.add_argument("--out", default=str(STORE))
    args = parser.parse_args(argv)
    provenance = json.loads((STORE / "provenance.json").read_text(encoding="utf-8"))
    try:
        index = egypt_customs.build(Path(args.parts), Path(args.out), provenance, args.read_on)
    except LoaderError as error:
        print(f"loader refused: {error}")
        return 2
    print(f"{index['counts']['lines']} rows over {index['counts']['chapters']} chapters; "
          f"{index['release']['reuse_status']}; label: {index['release']['label_en'][:80]}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
