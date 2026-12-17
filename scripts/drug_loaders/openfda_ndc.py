"""openFDA Drug NDC Directory -> normalized product rows. Licence: CC0 1.0."""
import json
import zipfile

SOURCE_ID = 'openfda-ndc'


def _date(s):
    s = str(s or '')
    return f'{s[0:4]}-{s[4:6]}-{s[6:8]}' if len(s) == 8 and s.isdigit() else ''


def rows(zip_path):
    """Return [(row, meta)] product rows from an openFDA NDC bulk archive."""
    with zipfile.ZipFile(zip_path) as z:
        name = next(n for n in z.namelist() if n.endswith('.json'))
        doc = json.loads(z.read(name).decode('utf-8'))
    meta = doc.get('meta') or {}
    out = []
    for rec in doc.get('results') or []:
        if rec.get('finished') is False:
            continue
        ing = [{'name': (a.get('name') or '').strip(), 'strength': (a.get('strength') or '').strip()}
               for a in rec.get('active_ingredients') or [] if a.get('name')]
        if not ing:
            continue
        of = rec.get('openfda') or {}
        out.append(({
            'generic_name': (rec.get('generic_name') or '').strip(),
            'brand_names': [rec.get('brand_name_base') or rec.get('brand_name') or ''],
            'ingredients': [[i['name'], i['strength']] for i in ing],
            'dosage_form': (rec.get('dosage_form') or '').strip(),
            'route': [r for r in rec.get('route') or [] if r],
            'product_type': (rec.get('product_type') or '').strip(),
            'marketing_category': (rec.get('marketing_category') or '').strip(),
            'first_marketed': _date(rec.get('marketing_start_date')),
            'ndc_count': 1,
            'rxcui': of.get('rxcui') or [],
            'pharm_class': (of.get('pharm_class_epc') or []) + (of.get('pharm_class_moa') or []),
        }, meta))
    return out


def coverage(meta, rows_read):
    export = _date(meta.get('last_updated')) or str(meta.get('last_updated') or '')
    return f'openfda-ndc:{export} ({rows_read} listed products)'
