#!/usr/bin/env python3
"""Check the stores inside a built bundle, not the working tree.

  python3 scripts/check-stores.py /tmp/fb

This is the check that a commit, not a working tree, has to pass: every
jurisdiction the manifest advertises must be answerable from the bundle, every
shard a drug index lists must be present, and one real code and one real drug
name must resolve. A store that passes in the tree and is missing from the
commit fails here, which is the failure that matters.
"""
import json
import sys
from pathlib import Path


def fail(msg):
    print(f'FAIL {msg}')
    return 1


def check_tariffs(root):
    index_path = root / 'data' / 'tariffs' / 'index.json'
    if not index_path.is_file():
        return fail('no tariff manifest in the bundle')
    manifest = json.loads(index_path.read_text(encoding='utf-8'))
    problems = 0
    for store in manifest.get('stores') or []:
        jur = store.get('jurisdiction')
        base = root / 'data' / 'tariffs' / store['path']
        lines = 0
        probe = None
        for chapter in store.get('chapters') or []:
            path = base / 'chapters' / f'ch-{chapter}.json'
            if not path.is_file():
                problems += fail(f'{jur} chapter {chapter} is advertised but missing from the bundle')
                continue
            rows = json.loads(path.read_text(encoding='utf-8'))
            rows = rows if isinstance(rows, list) else rows.get('rules') or rows.get('lines') or []
            lines += len(rows)
            if probe is None and rows:
                probe = rows[0]
        advertised = (store.get('counts') or {}).get('lines')
        if advertised is not None and lines != advertised:
            problems += fail(f'{jur} manifest says {advertised} lines, bundle holds {lines}')
        if probe is None:
            problems += fail(f'{jur} has no readable line to probe')
            continue
        code = probe.get('national_code') or probe.get('code') or ''
        print(f'OK   {jur}: {len(store.get("chapters") or [])} chapters, {lines} lines, '
              f'probe {code} origin {probe.get("origin_scope")} -> '
              f'{probe.get("raw_rate_text") or probe.get("method")} from {probe.get("effective_from")}')
    return problems


def check_drugs(root):
    base = root / 'data' / 'drugs'
    if not base.is_dir():
        return fail('no drug store in the bundle')
    problems = 0
    for store in sorted(p for p in base.iterdir() if p.is_dir()):
        index = json.loads((store / 'index.json').read_text(encoding='utf-8'))
        total = 0
        probe = None
        for letter, shard in (index.get('shards') or {}).items():
            path = store / shard
            if not path.is_file():
                problems += fail(f'{store.name} lists shard {shard} but it is not in the bundle')
                continue
            rows = json.loads(path.read_text(encoding='utf-8'))
            total += len(rows)
            if probe is None and rows:
                probe = rows[0]
        if total != index.get('products'):
            problems += fail(f'{store.name} index says {index.get("products")} products, bundle holds {total}')
        if probe is None:
            problems += fail(f'{store.name} has no row to probe')
            continue
        print(f'OK   drugs {store.name}: {len(index.get("shards") or {})} shards, {total} products, '
              f'probe {probe.get("generic_name")} {probe.get("dosage_form")} '
              f'({len(probe.get("rxcui") or [])} rxcui) coverage {index.get("coverage")}')
    return problems


def main():
    if len(sys.argv) < 2:
        raise SystemExit('usage: check-stores.py <bundle-dir>')
    root = Path(sys.argv[1])
    problems = check_tariffs(root) + check_drugs(root)
    print('PASS stores answer from the bundle' if not problems else f'{problems} problem(s)')
    return 1 if problems else 0


if __name__ == '__main__':
    sys.exit(main())
