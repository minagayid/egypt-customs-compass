"""Write the derived regions back into data/anatomy/index.json, the only sanctioned way.

The build derives every structure's region from BodyParts3D's trees and refuses a row that
disagrees, so a region is never typed by hand. This script is the other half: it takes the
derivation and rewrites the rows, so the index and the trees agree again. It prints every
change it makes, grouped, and touches nothing but region, region_ar and the muscle
subregion.

Usage: python3 scripts/apply-anatomy-regions.py [--dry-run]
"""
import importlib.util
import json
import sys
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
INDEX = ROOT / 'data' / 'anatomy' / 'index.json'


def builder():
    path = ROOT / 'scripts' / 'build-anatomy-library.py'
    spec = importlib.util.spec_from_file_location('build_anatomy_library', path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def main(argv):
    dry = '--dry-run' in argv
    module = builder()
    index = json.loads(INDEX.read_text(encoding='utf-8'))
    rows = index['structures']
    ontology = module.load_ontology(ROOT)
    derived, unplaced, _disagreements = module.region_audit(rows, ontology)
    if unplaced:
        raise SystemExit('the ontology cannot place:\n  ' + '\n  '.join(unplaced))
    moves = Counter()
    for row in rows:
        region, _basis = derived[row['id']]
        subregion = (module.muscle_subregion(region) if row['kind'] == 'muscle'
                     else row.get('subregion'))
        region_ar = module.REGION_ARABIC[region]
        if (row.get('region'), row.get('region_ar'), row.get('subregion')) != (region, region_ar, subregion):
            moves[(row['region'], region, row['kind'])] += 1
            row['region'] = region
            row['region_ar'] = region_ar
            row['subregion'] = subregion
    for (old, new, kind), count in sorted(moves.items(), key=lambda item: -item[1]):
        print('%4d %-10s %-16s -> %s' % (count, kind, old, new))
    print('%d rows changed' % sum(moves.values()))
    if dry:
        return 0
    INDEX.write_text(json.dumps(index, indent=1, ensure_ascii=False), encoding='utf-8')
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
