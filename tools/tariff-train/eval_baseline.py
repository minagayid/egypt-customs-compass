#!/usr/bin/env python3
"""The floor any trained model has to beat: multinomial naive Bayes over words.

Standard library only, so the number is reproducible on any machine and no
training service has to be reachable. Reads the JSONL build_dataset.py writes,
splits 80/20 by row, and prints top-1 and top-5 accuracy over the headings.

    python3 tools/tariff-train/build_dataset.py --jurisdiction US --out /tmp/us.jsonl
    python3 tools/tariff-train/eval_baseline.py /tmp/us.jsonl
"""
import collections
import json
import math
import random
import re
import sys


def tokens(text):
    return re.findall(r'[a-z]{3,}', text.lower())


def main():
    path = sys.argv[1]
    seed = int(sys.argv[2]) if len(sys.argv) > 2 else 7
    random.seed(seed)
    rows = [json.loads(line) for line in open(path, encoding='utf-8')]
    random.shuffle(rows)
    cut = int(len(rows) * 0.8)
    train, test = rows[:cut], rows[cut:]

    vocab = collections.Counter()
    per = collections.defaultdict(collections.Counter)
    total = collections.Counter()
    docs = collections.Counter()
    for row in train:
        docs[row['heading']] += 1
        for word in tokens(row['text']):
            vocab[word] += 1
            per[row['heading']][word] += 1
            total[row['heading']] += 1
    V = len(vocab)
    prior = {h: math.log(docs[h] / len(train)) for h in per}

    def rank(text):
        words = [w for w in tokens(text) if w in vocab]
        scored = []
        for heading in per:
            score = prior[heading]
            denom = total[heading] + V
            for word in words:
                score += math.log((per[heading][word] + 1) / denom)
            scored.append((score, heading))
        scored.sort(reverse=True)
        return [h for _, h in scored[:5]]

    top1 = top5 = 0
    for row in test:
        guess = rank(row['text'])
        top1 += guess[0] == row['heading']
        top5 += row['heading'] in guess
    n = len(test)
    print(json.dumps({
        'rows': len(rows), 'train': len(train), 'test': n,
        'headings': len(per), 'vocab': V, 'seed': seed,
        'top1': round(top1 / n, 4), 'top5': round(top5 / n, 4),
    }))


if __name__ == '__main__':
    main()
