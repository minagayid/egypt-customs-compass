"""Shared machinery for the drug dictionary loaders.

A loader turns one publisher's file into normalized product rows. It may not
write anything until its source is declared in data/reference/drug-sources.json
with redistribution allowed: that check is the reuse gate, the same idea as
reuse_status in the tariff schema.
"""
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SOURCES = ROOT / 'data' / 'reference' / 'drug-sources.json'

# A product row may only carry these keys. Anything else a publisher offers is
# dropped rather than passed through, so a field we never vetted cannot leak
# into the store.
ALLOWED_FIELDS = (
    'generic_name', 'brand_names', 'ingredients', 'dosage_form', 'route',
    'product_type', 'marketing_category', 'first_marketed', 'ndc_count',
    'rxcui', 'pharm_class',
)


class LicenceError(Exception):
    """Raised when a source has no licence record or may not be redistributed."""


def declared_sources():
    if not SOURCES.exists():
        raise LicenceError(f'no source register at {SOURCES}')
    return json.loads(SOURCES.read_text(encoding='utf-8'))['sources']


def check_licence(source_id):
    """Return the licence record for a source, or refuse to load it."""
    src = declared_sources().get(source_id)
    if src is None:
        raise LicenceError(
            f'source {source_id!r} is not declared in {SOURCES.name}; '
            'read its licence and record it before loading')
    if src.get('redistribution') != 'allowed':
        raise LicenceError(
            f'source {source_id!r} redistribution is {src.get("redistribution")!r}; '
            'it cannot go into a published open-source product')
    return src


def slug(text, limit=40):
    s = re.sub(r'[^a-z0-9]+', '-', (text or '').lower()).strip('-')
    return (s or 'x')[:limit]


def bucket(name):
    """Shard key: the first two letters of the generic name, so the page fetches
    one small file for the prefix being typed. A name too short to have two
    letters, or one starting with anything but a letter, lands in 'xx'."""
    s = re.sub(r'[^a-z]', '', (name or '').lower())[:2]
    return s if len(s) == 2 else 'xx'


class Store:
    """Collects product rows, then writes one JSON shard per first letter plus
    an index that describes the columns and carries the coverage string."""

    COLUMNS = ('generic_name', 'brand_names', 'ingredients', 'dosage_form',
               'route', 'product_type', 'marketing_category', 'first_marketed',
               'ndc_count', 'rxcui', 'pharm_class')

    def __init__(self, jurisdiction, licence_records):
        self.jurisdiction = jurisdiction
        self.licences = licence_records
        self.rows = {}
        self.sources = set()

    def add(self, row, source_id):
        extra = set(row) - set(ALLOWED_FIELDS)
        if extra:
            raise ValueError(f'row carries fields the store does not vet: {sorted(extra)}')
        check_licence(source_id)
        self.sources.add(source_id)
        name = (row.get('generic_name') or '').strip()
        if not name:
            return False
        key = (name.lower(), (row.get('dosage_form') or '').lower(),
               ','.join(row.get('route') or []), row.get('product_type') or '',
               ';'.join(f'{i[0]}|{i[1]}' for i in row.get('ingredients') or []))
        cur = self.rows.get(key)
        if cur is None:
            self.rows[key] = {
                'generic_name': name,
                'brand_names': sorted({b for b in (row.get('brand_names') or []) if b}),
                'ingredients': row.get('ingredients') or [],
                'dosage_form': row.get('dosage_form') or '',
                'route': row.get('route') or [],
                'product_type': row.get('product_type') or '',
                'marketing_category': row.get('marketing_category') or '',
                'first_marketed': row.get('first_marketed') or '',
                'ndc_count': int(row.get('ndc_count') or 1),
                'rxcui': sorted({str(r) for r in (row.get('rxcui') or []) if r}),
                'pharm_class': sorted({p for p in (row.get('pharm_class') or []) if p}),
            }
        else:
            cur['ndc_count'] += int(row.get('ndc_count') or 1)
            cur['brand_names'] = sorted(set(cur['brand_names']) | set(row.get('brand_names') or []))
            cur['rxcui'] = sorted(set(cur['rxcui']) | {str(r) for r in (row.get('rxcui') or []) if r})
            cur['pharm_class'] = sorted(set(cur['pharm_class']) | set(row.get('pharm_class') or []))
            fm = row.get('first_marketed') or ''
            if fm and (not cur['first_marketed'] or fm < cur['first_marketed']):
                cur['first_marketed'] = fm
        return True

    def write(self, out_dir, coverage, extra=None):
        out = Path(out_dir)
        out.mkdir(parents=True, exist_ok=True)
        for old in out.glob('g-*.json'):
            old.unlink()
        shards = {}
        for row in self.rows.values():
            shards.setdefault(bucket(row['generic_name']), []).append(row)
        lines = 0
        for letter, rows in sorted(shards.items()):
            rows.sort(key=lambda r: (r['generic_name'].lower(), r['dosage_form'], ','.join(r['route'])))
            (out / f'g-{letter}.json').write_text(
                json.dumps(rows, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
            lines += len(rows)
        index = {
            'schema_version': 1,
            'jurisdiction': self.jurisdiction,
            'coverage': coverage,
            'products': lines,
            'shards': {letter: f'g-{letter}.json' for letter in sorted(shards)},
            'shard_key': 'first two letters of generic_name, lowercased; short or non-alpha names in xx',
            'shard_min_prefix': 2,
            'columns': list(self.COLUMNS),
            'sources': [self.licences[s] for s in sorted(self.sources)],
            'not_included': [
                'dosing, indications, interactions and any clinical advice: openFDA states its data is not validated for clinical decisions, and this product gives no medical advice',
                'Egyptian trade names: the Egyptian Drug Authority publishes no machine-readable product file, so none is claimed',
            ],
        }
        if extra:
            index.update(extra)
        (out / 'index.json').write_text(
            json.dumps(index, ensure_ascii=False, indent=1), encoding='utf-8')
        return lines, len(shards)
