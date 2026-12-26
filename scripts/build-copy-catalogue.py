#!/usr/bin/env python3
"""Write the copy catalogue from the tables the pages already carry.

The catalogue is not a new source of strings: it is the copy tables, one file per surface per
locale, in one place a checker can read and a translator can work from. The account page comes
first because it is the surface with a real table - 83 strings in English and Arabic - and the one
whose refusals matter most.

    python3 scripts/build-copy-catalogue.py

Writes atlas-copy/account/<locale>.json. Run it after editing scripts/account_pages.py; the checker
in tests/atlas-copy-catalogue.test.mjs fails if the two disagree.
"""
import importlib.util
import json
import pathlib
import re

ROOT = pathlib.Path(__file__).resolve().parent.parent


def load_account_pages():
    spec = importlib.util.spec_from_file_location('account_pages', ROOT / 'scripts' / 'account_pages.py')
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def account_langs():
    """The locales the build generates account pages for, read from the build itself."""
    text = (ROOT / 'scripts' / 'build-atlas-pages.py').read_text(encoding='utf-8')
    match = re.search(r"^ACCOUNT_LANGS = \(([^)]*)\)", text, re.M)
    if not match:
        raise SystemExit('ACCOUNT_LANGS is not declared in scripts/build-atlas-pages.py')
    return [part.strip().strip("'\"") for part in match.group(1).split(',') if part.strip()]


def main():
    module = load_account_pages()
    out = ROOT / 'atlas-copy' / 'account'
    out.mkdir(parents=True, exist_ok=True)
    langs = account_langs()
    for lang in langs:
        table = module.COPY.get(lang)
        if not table:
            raise SystemExit('no copy table for ' + lang)
        (out / (lang + '.json')).write_text(
            json.dumps(table, ensure_ascii=False, indent=2, sort_keys=True) + '\n', encoding='utf-8')
    # The number of silent English fallbacks in the page script, recorded next to the catalogue.
    # The checker fails when the page grows past this number, so raising it is a deliberate edit in
    # the same commit that adds the strings - re-running this generator is that edit.
    page = (ROOT / 'atlas-pages' / 'account.js').read_text(encoding='utf-8')
    found = re.findall(r"S\.[a-z0-9_]+\s*\|\|\s*'([^']*)'", page)
    counts = {
        'page': 'atlas-pages/account.js',
        'total': len(found),
        'english': len([text for text in found if text.strip()]),
        'null_guards': len([text for text in found if not text.strip()]),
    }
    (out / 'fallbacks.json').write_text(json.dumps(counts, indent=2) + '\n', encoding='utf-8')

    # Every page script that carries a silent English fallback, counted the same way. This is the
    # row's number in one place: a page that grows one fails the checker, and the count only falls
    # when a string moves into a catalogue and the fallback goes.
    pages = {}
    for path in sorted((ROOT / 'atlas-pages').glob('*.js')):
        text = path.read_text(encoding='utf-8')
        hits = [t for t in re.findall(r"S\.[a-z0-9_]+\s*\|\|\s*'([^']*)'", text) if t.strip()]
        if hits:
            pages['atlas-pages/' + path.name] = len(hits)
    (out / 'pages.json').write_text(json.dumps(pages, indent=2, sort_keys=True) + '\n', encoding='utf-8')
    print('page scripts with English fallbacks:', sum(pages.values()), 'across', len(pages))
    print('wrote', len(langs), 'catalogues to', out.relative_to(ROOT), 'for', ', '.join(langs))
    print('account.js fallbacks:', counts['english'], 'English,', counts['null_guards'], 'null guards')


if __name__ == '__main__':
    main()
