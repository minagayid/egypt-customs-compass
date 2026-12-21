#!/usr/bin/env python3
"""Turn the published tariff lines into training pairs: description -> heading.

Every row the site already ships carries a plain-English label and a national
code, so the corpus is its own supervision. The heading is the first four
digits, which is the level a classifier can learn from a few examples per class
and the level a customs classifier starts from.

    python3 tools/tariff-train/build_dataset.py --jurisdiction US --out /tmp/us.jsonl

Writes one JSON object per line: {"text": ..., "code": ..., "heading": ...}.
No network, no dependency outside the standard library.
"""
import argparse
import glob
import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))


def rows(root):
    for path in glob.glob(os.path.join(root, 'data', 'tariffs', '**', '*.json'), recursive=True):
        try:
            with open(path, encoding='utf-8') as fh:
                data = json.load(fh)
        except Exception:
            continue
        if not isinstance(data, list):
            continue
        for row in data:
            if isinstance(row, dict):
                yield row


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--jurisdiction', default='US', help='US, EG, AU or EU; ALL for every one')
    ap.add_argument('--min-examples', type=int, default=5, help='drop headings with fewer rows than this')
    ap.add_argument('--skip-chapters', default='98,99',
                    help='chapters that are not products: US 98 and 99 are special programmes, not goods')
    ap.add_argument('--out', required=True)
    args = ap.parse_args()

    skip = {c.strip() for c in args.skip_chapters.split(',') if c.strip()}
    seen = set()
    kept = []
    counts = {}
    for row in rows(ROOT):
        juris = row.get('jurisdiction') or ''
        if args.jurisdiction != 'ALL' and juris != args.jurisdiction:
            continue
        text = (row.get('label_en') or '').strip()
        code = re.sub(r'\D', '', str(row.get('national_code') or row.get('code') or ''))
        if not text or len(code) < 4:
            continue
        heading = code[:4]
        if heading[:2] in skip:
            continue
        key = (text, code)
        if key in seen:
            continue
        seen.add(key)
        kept.append({'text': text, 'code': code, 'heading': heading})
        counts[heading] = counts.get(heading, 0) + 1

    kept = [r for r in kept if counts[r['heading']] >= args.min_examples]
    with open(args.out, 'w', encoding='utf-8') as fh:
        for r in kept:
            fh.write(json.dumps(r, ensure_ascii=False) + '\n')
    print(json.dumps({'rows': len(kept), 'headings': len({r['heading'] for r in kept}), 'out': args.out}), file=sys.stderr)


if __name__ == '__main__':
    main()
