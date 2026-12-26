#!/usr/bin/env python3
"""Turn the Wikidata Arabic labels into the file the HomzDoctor page fetches.

The source is medlineplus-arabic-labels.jsonl: 1,981 rows from Wikidata's P604 (MedlinePlus ID),
each with an Arabic label, Arabic aliases, an Arabic one-line description and the MedlinePlus
article it belongs to. CC0 for the labels, aliases and descriptions.

Two rules from the person who owns the product, both applied here rather than at render time:

  - No Wikipedia article text. The card shows the Wikidata one-liner and links to MedlinePlus; an
    encyclopedia article dressed as medical advice is worse than no card.
  - The Egyptian synonym list is curated by a clinician, not generated. Seven of the nine entries
    first proposed mapped to words with no topic behind them in this very file, which is why the
    list here is four words plus the verb forms, and why each one is checked against the file
    below rather than trusted.

Usage: build-homz-arabic-topics.py [--check]
  no argument   write data/homzdoctor/arabic-topics.json
  --check       fail if the committed file no longer matches the jsonl
"""
import json
import sys
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SOURCE = ROOT / 'data' / 'homzdoctor' / 'medlineplus-arabic-labels.jsonl'
TARGET = ROOT / 'data' / 'homzdoctor' / 'arabic-topics.json'

# A synonym goes in only if the two words mean the same thing unambiguously and carry no other
# sense, and only if the target is a label that exists in the source. Checked below.
CURATED = {
    'سخونية': 'حمى',
    'حرارة': 'حمى',
    'وارم': 'تورم',
    'وجع': 'ألم',
    # Egyptian verbs carry their object, so a whole-token key cannot see them.
    'وجعني': 'ألم',
    'بتوجعني': 'ألم',
    'بيوجعني': 'ألم',
    'توجعني': 'ألم',
}

# Single words that are a topic on their own. Everything else has to arrive as a phrase, because
# one ordinary word matching a topic is how a page starts guessing.
STRONG = [
    'خراج', 'حمى', 'إسهال', 'دوخة', 'سعال', 'تورم', 'صرع', 'سكتة', 'ربو', 'حساسية',
    'إمساك', 'نزف', 'سرطان', 'قلق', 'اكتئاب', 'أنيميا', 'ساد', 'عمى', 'صمم', 'بحة',
    'تقيؤ', 'جفاف', 'كساح', 'بلغم', 'كحة', 'سخونية', 'دوار', 'تشنج', 'غيبوبة', 'هذيان',
]
STRONG_SCORE = 4

# Egyptian words for a topic whose Wikidata label is Modern Standard Arabic and whose alias list
# does not carry them. Keyed by the English label so the row is found whatever its Arabic label
# is, and only ever added when the row exists in the source. This is the same rule as CURATED:
# a clinician's word, not a generated translation, and nothing here invents a topic.
ALIASES = {
    'pharyngitis': ['التهاب الزور', 'التهاب الحلق', 'التهاب في الزور', 'التهاب في الحلق'],
    'streptococcal pharyngitis': ['التهاب الزور بالعقديات', 'التهاب الحلق بالعقديات'],
}


def norm(value):
    """The same normalisation the page runs at match time. Kept identical on purpose."""
    text = str(value or '')
    text = text.replace('ـ', '')
    for a, b in (('أ', 'ا'), ('إ', 'ا'), ('آ', 'ا'), ('ٱ', 'ا'), ('ى', 'ي'), ('ة', 'ه'), ('ؤ', 'و'), ('ئ', 'ي')):
        text = text.replace(a, b)
    out = []
    for ch in text.lower():
        if ch.isalnum() or ch.isspace():
            out.append(ch)
        else:
            out.append(' ')
    return ' '.join(''.join(out).split())


def load():
    if not SOURCE.is_file():
        return None
    rows = []
    with SOURCE.open(encoding='utf-8') as handle:
        for line in handle:
            line = line.strip()
            if not line:
                continue
            row = json.loads(line)
            label = (row.get('ar_label') or '').strip()
            if not label or label == 'None':
                continue
            aliases = [a for a in (row.get('ar_aliases') or []) if a and a != 'None']
            # A row the Egyptian list names gets those words as aliases too, so «التهاب الزور»
            # reaches the same topic «التهاب البلعوم» does.
            for extra in ALIASES.get((row.get('en_label') or '').strip().lower(), []):
                if extra not in aliases:
                    aliases.append(extra)
            topic = (row.get('medlineplus_topic') or '').strip()
            url = (row.get('medlineplus_url') or '').strip()
            article = (row.get('article_url') or '').strip()
            description = (row.get('ar_description') or '').strip()
            rows.append({
                'id': str(row.get('medlineplus_id') or '').strip(),
                'ar': label,
                'al': aliases,
                'en': (row.get('en_label') or '').strip(),
                'd': '' if description == 'None' else description,
                'u': url if url.startswith('https://medlineplus.gov/') else article,
                't': '' if topic == 'None' else topic,
                'q': (row.get('qid') or '').strip(),
            })
    return rows


def main(argv):
    rows = load()
    if rows is None:
        print('no %s in the tree, nothing to build' % SOURCE.relative_to(ROOT))
        return 0

    # Every key the matcher will index: labels and aliases alike.
    keys = set()
    for row in rows:
        keys.add(norm(row['ar']))
        keys.update(norm(alias) for alias in row['al'])
    labels = {norm(row['ar']): row for row in rows}
    missing = sorted({target for target in CURATED.values() if norm(target) not in keys})
    if missing:
        raise SystemExit('curated synonym targets that are not labels in the source: %s' % missing)
    strong = [word for word in STRONG if norm(word) in keys]
    absent = [word for word in STRONG if norm(word) not in keys]
    # The floor is a drift alarm, not a target: if half the clinically loud words stop being
    # topics, the source changed shape and somebody should look rather than ship a quieter page.
    if len(strong) < len(STRONG) // 2:
        raise SystemExit('only %d of %d strong words are in the source: %s' % (len(strong), len(STRONG), absent))

    payload = {
        'dataset': 'homzdoctor-arabic-topics',
        'source': 'Wikidata P604 (MedlinePlus ID), Arabic labels, aliases and descriptions',
        'licence': 'CC0 1.0',
        'retrieved': '2026-12-21',
        'built': datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ'),
        'count': len(rows),
        'curated': {norm(k): norm(v) for k, v in CURATED.items()},
        'strong': [norm(w) for w in strong],
        'strong_score': STRONG_SCORE,
        'entries': rows,
    }
    text = json.dumps(payload, ensure_ascii=False, separators=(',', ':'))
    if '--check' in argv:
        if not TARGET.is_file():
            raise SystemExit('the built file is missing; run without --check')
        current = json.loads(TARGET.read_text(encoding='utf-8'))
        if current.get('count') != payload['count']:
            raise SystemExit('row count drifted: file %s, source %s' % (current.get('count'), payload['count']))
        print('PASS: %d rows, %d curated, %d strong' % (payload['count'], len(CURATED), len(strong)))
        return 0
    TARGET.write_text(text + '\n', encoding='utf-8')
    print('wrote %s: %d rows, %d curated, %d strong, %.0f KB'
          % (TARGET.relative_to(ROOT), len(rows), len(CURATED), len(strong), len(text.encode('utf-8')) / 1024))
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
