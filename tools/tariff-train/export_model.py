#!/usr/bin/env python3
"""Train the bigram naive Bayes and export it as a compact JSON the site serves.

The asset is deliberately small: only the strongest features of each heading are
kept, because a Worker scores it on every request. Accuracy is measured on a
held-out fifth and written into the asset, so the page can state what it is worth.

    python3 tools/tariff-train/export_model.py --out data/customs/heading-model.json
"""
import argparse
import collections
import json
import math
import random
import re
import sys

# Every feature a heading actually uses is kept. Pruning to the "strongest" ones
# looked sensible and was wrong: naive Bayes adds one term per matched feature,
# so a heading that loses most of its features stops accumulating evidence and
# loses to whichever heading kept its generic ones. Measured after pruning:
# top-1 fell apart on plain descriptions, and the file was only a third smaller.
FEATURES_PER_CLASS = None


def tokens(text):
    words = re.findall(r'[a-z]{3,}', text.lower())
    return words + [a + '_' + b for a, b in zip(words, words[1:])]


def train(rows, seed=7):
    random.seed(seed)
    random.shuffle(rows)
    cut = int(len(rows) * 0.8)
    tr, te = rows[:cut], rows[cut:]
    vocab = collections.Counter()
    per = collections.defaultdict(collections.Counter)
    total = collections.Counter()
    docs = collections.Counter()
    for row in tr:
        docs[row['heading']] += 1
        for feat in tokens(row['text']):
            vocab[feat] += 1
            per[row['heading']][feat] += 1
            total[row['heading']] += 1
    V = len(vocab)
    classes = list(per)

    def rank(text, k=5):
        feats = [f for f in tokens(text) if f in vocab]
        scored = []
        for h in classes:
            score = math.log(docs[h] / len(tr))
            denom = total[h] + V
            for f in feats:
                score += math.log((per[h][f] + 1) / denom)
            scored.append((score, h))
        scored.sort(reverse=True)
        return [h for _, h in scored[:k]]

    top1 = top5 = 0
    for row in te:
        guess = rank(row['text'])
        top1 += guess[0] == row['heading']
        top5 += row['heading'] in guess
    n = len(te)
    metrics = {'top1': round(top1 / n, 4), 'top5': round(top5 / n, 4), 'test': n, 'seed': seed}

    vocab.clear(); per.clear(); total.clear(); docs.clear()
    for row in rows:
        docs[row['heading']] += 1
        for feat in tokens(row['text']):
            vocab[feat] += 1
            per[row['heading']][feat] += 1
            total[row['heading']] += 1
    return per, total, docs, len(vocab), metrics


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--pairs', default='/tmp/us.jsonl')
    ap.add_argument('--out', required=True)
    args = ap.parse_args()

    rows = [json.loads(line) for line in open(args.pairs, encoding='utf-8')]
    per, total, docs, V, metrics = train(rows)

    # A feature that is everywhere ("for", "other", "made") says nothing about
    # which heading a description belongs to. Each weight is therefore how much
    # more this heading uses the feature than the corpus does, and a feature the
    # heading does not use is scored by the same formula rather than skipped:
    # skipping it was the bug that made the first export rank every description
    # by prior alone, because a heading that knew the word paid for it and a
    # heading that did not paid nothing.
    df = collections.Counter()
    for h, counts in per.items():
        for f in counts:
            df[f] += docs[h]
    N = sum(docs.values())
    bg = {f: math.log((df[f] + 1) / (N + V)) for f in df}

    vocab = sorted(df)
    fid = {f: i for i, f in enumerate(vocab)}

    classes = []
    for h in sorted(per):
        denom = total[h] + V
        floor = -math.log(denom)
        feats = [[fid[f], round(math.log((c + 1) / denom) - bg[f], 4)] for f, c in sorted(per[h].items())]
        classes.append({
            'heading': h,
            'prior': round(math.log(docs[h] / len(rows)), 4),
            'floor': round(floor, 4),
            'feats': feats,
        })

    asset = {
        'version': 2,
        'trainedOn': 'the published tariff rows, US schedule, English labels',
        'rows': len(rows),
        'headings': len(classes),
        'metrics': metrics,
        'vocab': vocab,
        'bg': [round(bg[f], 4) for f in vocab],
        'classes': classes,
    }
    with open(args.out, 'w', encoding='utf-8') as fh:
        json.dump(asset, fh, separators=(',', ':'))
    print(json.dumps({'out': args.out, 'rows': len(rows), 'headings': len(classes),
                      'vocab': len(vocab), 'metrics': metrics}), file=sys.stderr)


if __name__ == '__main__':
    main()
