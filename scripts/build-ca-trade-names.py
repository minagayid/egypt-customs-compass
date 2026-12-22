"""Build the Canadian trade-name file the page reads, from the DPD index.

Source: Health Canada's Drug Product Database full register download, published
under the Open Government Licence - Canada. The index itself is built once from
the register by build_dpd_index.mjs; this script turns that index into the small
file the browser can hold: one row per active ingredient, with the product names
Health Canada lists for it, and nothing else.

Rules this file keeps:
  - It never invents a name. Every string written here is a product name as the
    register prints it, only deduplicated and length-capped for display.
  - It never says a product is available, approved for a use, or equivalent to
    anything. The page says whose list it is and when it was retrieved.
  - The salt form is stripped from the key so "cefotaxime sodium" and
    "cefotaxime" land on the same row; the product names stay as printed.

Usage: python3 scripts/build-ca-trade-names.py <dpd_index.json> <out.json>
"""
import json
import re
import sys
from pathlib import Path

SALTS = (
    'sodium', 'hydrochloride', 'hcl', 'potassium', 'calcium', 'magnesium',
    'dihydrate', 'monohydrate', 'trihydrate', 'anhydrous', 'sulfate', 'sulphate',
    'tartrate', 'maleate', 'citrate', 'acetate', 'mesylate', 'besylate',
    'fumarate', 'succinate', 'phosphate', 'chloride', 'bromide', 'nitrate',
    'bitartrate', 'gluconate', 'lactate', 'oxalate', 'carbonate', 'stearate',
    'palmitate', 'propionate', 'valerate', 'benzoate', 'salicylate', 'hydrate',
)
FORM_WORDS = {
    'cap', 'caps', 'capsule', 'tab', 'tabs', 'tablet', 'inj', 'vial', 'susp',
    'syr', 'syrp', 'sol', 'soln', 'pws', 'gran', 'supp', 'lot', 'gel', 'crm',
    'oint', 'drop', 'drops', 'spray', 'patch', 'amp', 'ampoule', 'unit', 'iu',
    'mg', 'ml', 'mcg', 'g', 'powder', 'liquid', 'cream', 'lotion', 'shampoo',
    'foam', 'aerosol', 'inhaler', 'puff', 'sachet', 'pack', 'kit', 'emul',
}
MAX_NAMES = 5
MAX_NAME_LEN = 60


def base_ingredient(key):
    """The ingredient without its salt form, for matching what a person types."""
    name = key.split('(')[0].strip().lower()
    name = re.sub(r'\s+', ' ', name)
    words = name.split(' ')
    while len(words) > 1 and words[-1] in SALTS:
        words.pop()
    return ' '.join(words)


def brand_of(product):
    """The first words of a product name, up to the first strength or form word.

    Only used to avoid listing eight strengths of the same brand. Nothing is
    rewritten: the names shown are the register's own strings.
    """
    words = str(product).split()
    keep = []
    for word in words:
        low = word.lower().strip(',')
        if any(ch.isdigit() for ch in word) or low in FORM_WORDS:
            break
        keep.append(word)
        if len(keep) >= 3:
            break
    return ' '.join(keep) if keep else str(product)


def main(index_path, out_path):
    raw = json.loads(Path(index_path).read_text(encoding='utf-8'))
    source_index = raw.get('index') or {}
    rows = {}
    for key, products in source_index.items():
        ingredient = base_ingredient(key)
        if not ingredient:
            continue
        row = rows.setdefault(ingredient, {'seen': set(), 'names': []})
        for product in products or []:
            name = str(product).strip()
            if not name or len(name) > MAX_NAME_LEN:
                continue
            brand = brand_of(name)
            if brand.lower() in row['seen']:
                continue
            row['seen'].add(brand.lower())
            row['names'].append(name)
            if len(row['names']) >= MAX_NAMES:
                break

    ingredients = [
        {'i': ingredient, 'n': row['names'][:MAX_NAMES]}
        for ingredient, row in sorted(rows.items())
        if row['names']
    ]
    generated = str(raw.get('generated_at') or '')[:10]
    out = {
        'source': raw.get('source') or 'Health Canada Drug Product Database',
        'licence': 'Open Government Licence - Canada',
        'retrieved': generated,
        'count': raw.get('products'),
        'ingredients': ingredients,
    }
    Path(out_path).write_text(json.dumps(out, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
    print(f'{len(ingredients)} ingredients, {sum(len(r["n"]) for r in ingredients)} names, '
          f'{Path(out_path).stat().st_size / 1024:.0f} KB')


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
