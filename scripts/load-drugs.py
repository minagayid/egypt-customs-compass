#!/usr/bin/env python3
"""Build the drug dictionary store from a downloaded publisher file.

  python3 scripts/load-drugs.py --source openfda-ndc --from-file /tmp/ndc.zip \
      --jurisdiction US --out data/drugs/us

Nothing is fetched here: the archive is downloaded by hand or by CI, and the
licence gate in Store refuses a source that is not declared as redistributable.
"""
import argparse
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from drug_loaders import openfda_ndc  # noqa: E402
from drug_loaders.base import Store, check_licence, declared_sources  # noqa: E402

LOADERS = {'openfda-ndc': openfda_ndc}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--source', required=True, choices=sorted(LOADERS))
    ap.add_argument('--from-file', required=True)
    ap.add_argument('--jurisdiction', default='US')
    ap.add_argument('--out', required=True)
    a = ap.parse_args()

    licences = declared_sources()
    check_licence(a.source)          # refuse before reading a single row
    loader = LOADERS[a.source]
    store = Store(a.jurisdiction, licences)
    rows = loader.rows(a.from_file)
    kept = sum(1 for row, _ in rows if store.add(row, a.source))
    coverage = loader.coverage(rows[0][1] if rows else {}, len(rows))
    lines, shards = store.write(a.out, coverage)
    print(json.dumps({'jurisdiction': a.jurisdiction, 'coverage': coverage,
                      'products_read': len(rows), 'products_kept': lines,
                      'shards': shards, 'out': a.out}, indent=1))


if __name__ == '__main__':
    main()
