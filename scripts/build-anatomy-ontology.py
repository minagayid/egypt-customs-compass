"""Derive the anatomy library's regions from BodyParts3D's own trees, once, into data/.

The library used to carry a hand-typed region on every row, and the row carried no
parent, so the only way to place a structure was to look for a word in its name. That
is how 40 muscles ended up under "Skull": every muscle belly's is_a parent is the
concept "head of muscle organ" (FMA85453), the word "head" matched, and the belly was
filed under the skull. The clavicular parts of pectoralis major went the same way.

This script turns the release's own relations into the two files the build reads:

  data/anatomy/ontology/isa.tsv      the IS-A edges among the concepts the library uses
  data/anatomy/ontology/partof.tsv   the PART-OF edges among the same concepts
  data/anatomy/ontology/regions.json the audited bridge from a release concept to one
                                     of this library's regions, plus the two cases the
                                     trees cannot decide (see below)

The trees are trimmed to the closure of the FMA ids in data/anatomy/index.json, so the
committed files hold exactly what the build needs and nothing else.

The bridge is the only authored part, and it is authored at the level of a named
release concept (an FMA id), never a substring. Where the release does not model the
structure the build needs - it has no "biceps brachii" node, only its heads - the
parent muscle is named in parent_muscles with the ground for its region, and the build
resolves the belly to that parent from the concept name. Anything the build cannot
place stops it.

Usage: python3 scripts/build-anatomy-ontology.py [--cache DIR] [--check]
       --check re-derives and compares against the committed files without writing.
"""
import json
import sys
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / 'data' / 'anatomy'
OUT = DATA / 'ontology'
RELEASE = {
    'name': 'BodyParts3D 4.0 (20130619)',
    'publisher': 'Database Center for Life Science (DBCLS), Japan, through the LSDB Archive',
    'licence': 'CC BY 4.0',
    'licence_url': 'https://creativecommons.org/licenses/by/4.0/',
    'page': 'https://dbarchive.biosciencedbc.jp/en/bodyparts3d/download.html',
}
FILES = {
    'isa': ('isa_inclusion_relation_list.txt',
            'Data describing the inclusion relationships between two organs (IS-A Tree)'),
    'partof': ('partof_inclusion_relation_list.txt',
               'Data describing the inclusion relationships between two organs (PART-OF Tree)'),
}
URL = 'https://dbarchive.biosciencedbc.jp/data/bodyparts3d/LATEST/%s'

REGIONS_FILE = OUT / 'regions.json'


def authored(path=REGIONS_FILE):
    """The hand-authored bridge, as data: concepts, parent muscles, overrides."""
    doc = json.loads(Path(path).read_text(encoding='utf-8'))
    for key in ('concepts', 'parent_muscles', 'overrides'):
        if not doc.get(key):
            raise SystemExit('regions.json has no %s rows' % key)
    for row in doc['concepts']:
        if not row.get('concept') or not row.get('region'):
            raise SystemExit('a concepts row is missing its concept or region: %r' % row)
    # Every row that carries a judgement rather than a release concept must say why.
    for row in doc['parent_muscles']:
        if not row.get('muscle') or not row.get('region') or not (row.get('source') or '').strip():
            raise SystemExit('parent_muscles row without a source: %r' % row)
    for row in doc['overrides']:
        if not row.get('structure') or not row.get('region') or not (row.get('source') or '').strip():
            raise SystemExit('overrides row without a source: %r' % row)
    return doc


def read_relations(path):
    """[(parent id, parent name, child id, child name)] from a release relation file."""
    rows = []
    text = Path(path).read_text(encoding='utf-8-sig')
    for line in text.splitlines()[1:]:
        parts = line.rstrip('\n').split('\t')
        if len(parts) < 4:
            continue
        rows.append((parts[0].strip(), parts[1].strip(), parts[2].strip(), parts[3].strip()))
    return rows


def fetch(name, cache):
    path = Path(cache) / name
    if path.is_file():
        return path
    path.parent.mkdir(parents=True, exist_ok=True)
    with urllib.request.urlopen(URL % name, timeout=120) as response:
        path.write_bytes(response.read())
    return path


def closure(relations, seeds):
    """Every edge reachable upward from a seed concept."""
    parent_of = {child: (pid, pname, cname) for pid, pname, child, cname in relations}
    keep = {}
    for seed in seeds:
        current = seed
        seen = set()
        while current in parent_of and current not in seen:
            seen.add(current)
            pid, pname, cname = parent_of[current]
            keep[current] = (pid, pname, cname)
            current = pid
    return keep


def build(cache, regions_path=REGIONS_FILE):
    index = json.loads((DATA / 'index.json').read_text(encoding='utf-8'))
    rows = index['structures']
    seeds = {row['fma_id'] for row in rows if row.get('fma_id')}
    isa = read_relations(fetch(FILES['isa'][0], cache))
    partof = read_relations(fetch(FILES['partof'][0], cache))
    isa_keep = closure(isa, seeds)
    partof_keep = closure(partof, seeds)

    names = {}
    for pid, pname, child, cname in isa + partof:
        names.setdefault(child, cname)
        names.setdefault(pid, pname)

    doc = authored(regions_path)
    concepts = {}
    for row in doc['concepts']:
        ids = [cid for cid, cname in names.items() if cname == row['concept']]
        if not ids:
            raise SystemExit('the release has no concept named %r (region %s)'
                             % (row['concept'], row['region']))
        for cid in ids:
            if cid in concepts and concepts[cid] != row['region']:
                raise SystemExit('%s (%s) is claimed by two regions' % (cid, row['concept']))
            concepts[cid] = row['region']

    by_id = {row['id']: row for row in rows}
    for row in doc['overrides']:
        if row['structure'] not in by_id:
            raise SystemExit('override names a structure the index does not have: %s' % row['structure'])
    # A parent muscle is named either by a row's own concept name ("short head of biceps
    # brachii") or by a release zone concept ("zone of quadriceps femoris"); one of the two
    # has to exist, so a typo cannot add a row that nothing ever resolves to.
    muscle_names = ' | '.join((row.get('source_concept_name') or '') for row in rows if row['kind'] == 'muscle')
    release_names = ' | '.join(names.values())
    for row in doc['parent_muscles']:
        if row['muscle'] not in muscle_names and row['muscle'] not in release_names:
            raise SystemExit('parent muscle %r is named by no muscle row and no release concept'
                             % row['muscle'])

    def tsv(keep):
        lines = ['child id\tchild name\tparent id\tparent name']
        for child in sorted(keep):
            pid, pname, cname = keep[child]
            lines.append('%s\t%s\t%s\t%s' % (child, cname, pid, pname))
        return '\n'.join(lines) + '\n'

    concept_names = {cid: names[cid] for cid in concepts}
    files = {
        'isa.tsv': tsv(isa_keep),
        'partof.tsv': tsv(partof_keep),
        'concepts.json': json.dumps({
            'schema': 'anatomy-concept-regions/1.0',
            'what': ('Every release concept this library maps to a region, resolved to its FMA id '
                     'from data/anatomy/ontology/regions.json. Generated; edit regions.json instead.'),
            'release': RELEASE,
            'concepts': {cid: {'name': concept_names[cid], 'region': region}
                         for cid, region in sorted(concepts.items())},
        }, indent=1, ensure_ascii=False, sort_keys=True) + '\n',
    }
    return files, {'isa_edges': len(isa_keep), 'partof_edges': len(partof_keep),
                   'concepts': len(concepts), 'seeds': len(seeds),
                   'parent_muscles': len(doc['parent_muscles']), 'overrides': len(doc['overrides'])}


def main(argv):
    cache = '/tmp/anatomy-ontology'
    check = '--check' in argv
    for i, arg in enumerate(argv):
        if arg == '--cache' and i + 1 < len(argv):
            cache = argv[i + 1]
    files, stats = build(cache)
    if check:
        stale = [name for name, text in files.items()
                 if not (OUT / name).is_file() or (OUT / name).read_text(encoding='utf-8') != text]
        print(json.dumps({'stale': stale, **stats}))
        return 1 if stale else 0
    OUT.mkdir(parents=True, exist_ok=True)
    for name, text in files.items():
        (OUT / name).write_text(text, encoding='utf-8')
    print(json.dumps({'written': sorted(files), **stats}))
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
