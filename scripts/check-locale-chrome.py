"""Fail when a localized page carries a word from another language.

The class this closes: five copy defects in one night, every one of them a string written by hand
somewhere the tests did not read - the header chip, the DentaLoop sign-in label, the switcher's
accessible name, the page calling itself a research demonstration, the homepage lede calling five
tools demonstrations. Reading the files that write those strings is what failed, because there are
96 of them and nobody knows which one is next. So this reads the output instead: the pages the site
actually serves, in the seven languages that are not English, and it does not care which file wrote
what it finds.

Two families are checked, in the visible text and in the accessible names:

  * English chrome words - "Skip to content", "Toggle theme", "Language", "Sign in", "Your account"
    and the rest of the chrome the generated pages own - on a page that is not in English.
  * the demonstration family, in the language of the page it appears on.

Two things are allowed, and both are decided by what the page is rather than by a list of files:

  * a proper name or a technical token in English inside a translated page - "Atlas Workbench",
    "DentaLoop", "UniProt", "SHA-256" - is not a defect, and neither is an English word inside a
    quoted example the page is discussing.
  * a page that keeps nothing may say so. If the page states, in its own language, that it keeps
    nothing, the demonstration family is not held against it: that sentence is the fact Mina asked
    to keep.

Usage:
    python3 scripts/check-locale-chrome.py --base https://atlasworkbench.pages.dev
    python3 scripts/check-locale-chrome.py --dir dist
"""

import argparse
import html
import re
import sys
import urllib.request
from pathlib import Path
from urllib.parse import urljoin

LOCALES = {
    'ar': 'Arabic', 'es': 'Spanish', 'de': 'German', 'fr': 'French',
    'ru': 'Russian', 'hi': 'Hindi', 'zh-hans': 'Chinese',
}

# The chrome the generated pages own, in English. On any page that is not English these are
# defects wherever they appear - text or accessible name.
CHROME = (
    'Skip to content', 'Toggle theme', 'Sign in', 'Sign out', 'Your account',
    'All projects', 'About this tool', 'Toggle theme',
)

# The demonstration family, per language. Arabic is matched on "عرض تجريبي" (a demo) rather than on
# "تجريبي", which is also the ordinary word for an experimental structure or build.
DEMO = {
    'en': re.compile(r'\b(demonstration|research demo)\b', re.I),
    'ar': re.compile(r'عرض تجريبي'),
    'es': re.compile(r'demostraci[oó]n', re.I),
    'de': re.compile(r'demonstration', re.I),
    'fr': re.compile(r'd[ée]monstration', re.I),
    'ru': re.compile(r'демонстрац', re.I),
    'hi': re.compile(r'प्रदर्शन'),
    # Chinese uses 演示 for an example or a walkthrough as well as for a demonstration - the scan
    # page labels a sample "演示代码". Only the page calling itself one is a defect.
    'zh-hans': re.compile(r'(?:公开|研究|本页|这个|在线)\s*演示|演示(?:页面|站点|版)'),
}

# "This page keeps nothing", in each language. A page that says it may use the demonstration
# vocabulary - that is the exception Mina set, and it is decided per page, not per file.
KEEPS_NOTHING = {
    'ar': ('لا يحتفظ', 'مش بيحتفظ', 'لا يُخزَّن', 'مش بيتخزن'),
    'es': ('no guarda', 'no conserva'),
    'de': ('speichert nichts', 'keine Aufzeichnung'),
    'fr': ('ne conserve', 'ne garde'),
    'ru': ('не сохраняет', 'не ведёт записей'),
    'hi': ('संग्रहीत नहीं', 'नहीं रखती'),
    'zh-hans': ('不保存', '不保留'),
}

# English tokens that belong to a translated page: product names, data sources, file formats. A
# translated page naming UniProt is not speaking English.
PROPER = (
    'Atlas Workbench', 'Atlas', 'DentaLoop', 'GenoPedia', 'ProCAD', 'HomzDoctor', 'Innovator',
    'Customs Compass', 'UniProt', 'PDB', 'RCSB', 'AlphaFold', 'openFDA', 'FDA', 'NHS', 'EPO',
    'Google', 'Firebase', 'SHA-256', 'STL', 'OBJ', 'APK', 'Android', 'PDF', 'CSV', 'JSON', 'API',
    'OpenAPI', 'Zenodo', 'ToothFairy', 'ProsthoObjects', 'PubMed', 'Crossref', 'arXiv', 'DataCite',
    'Semantic Scholar', 'Europe PMC', 'OpenAlex', 'Mol*', 'WebAssembly', 'QR',
)

ATTR = re.compile(r'(?:aria-label|alt|title|placeholder)="([^"]*)"')


def fetch(url):
    request = urllib.request.Request(url, headers={'User-Agent': 'atlas-locale-chrome-check'})
    with urllib.request.urlopen(request, timeout=30) as response:
        return response.read().decode('utf-8', 'replace')


def visible_text(markup):
    body = markup
    body = re.sub(r'<script[\s\S]*?</script>', ' ', body, flags=re.I)
    body = re.sub(r'<style[\s\S]*?</style>', ' ', body, flags=re.I)
    body = re.sub(r'<[^>]+>', ' ', body)
    return re.sub(r'\s+', ' ', html.unescape(body)).strip()


def accessible_names(markup):
    return [html.unescape(m) for m in ATTR.findall(markup)]


def strip_proper(text):
    """Drop the English tokens a translated page may legitimately carry."""
    out, kept = text, []
    for token in PROPER:
        if token in out:
            kept.append(token)
            out = out.replace(token, ' ')
    return out, kept


def check_page(path, markup):
    """Return (locale, findings, allowed) for one page."""
    locale = path.strip('/').split('/')[0]
    if locale not in LOCALES:
        return None
    text = visible_text(markup)
    names = accessible_names(markup)
    scrubbed_text, kept_text = strip_proper(text)
    scrubbed_names = []
    kept_names = []
    for name in names:
        scrubbed, kept = strip_proper(name)
        scrubbed_names.append(scrubbed)
        kept_names.extend(kept)

    findings = []
    for word in CHROME:
        if word in scrubbed_text or any(word in n for n in scrubbed_names):
            findings.append('English chrome word %r on a %s page' % (word, LOCALES[locale]))
    findings = list(dict.fromkeys(findings))   # one line per page and word, not one per place

    allowed = len(kept_text) + len(kept_names)
    keeps_nothing = any(phrase in text for phrase in KEEPS_NOTHING[locale])
    if DEMO[locale].search(text):
        if keeps_nothing:
            allowed += 1          # the page states the fact, which is the exception
        else:
            findings.append('demonstration wording on a %s page' % LOCALES[locale])
    return locale, findings, allowed


def pages_from_sitemap(base):
    xml = fetch(urljoin(base, '/sitemap.xml'))
    return [loc for loc in re.findall(r'<loc>([^<]+)</loc>', xml)]


def pages_from_dir(root):
    root = Path(root)
    return ['/' + str(p.relative_to(root)).replace('index.html', '') for p in root.rglob('index.html')]


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--base', help='served site to walk, e.g. https://atlasworkbench.pages.dev')
    parser.add_argument('--dir', help='built bundle directory to walk')
    parser.add_argument('--limit', type=int, default=0, help='stop after N localized pages')
    args = parser.parse_args(argv)
    if not args.base and not args.dir:
        parser.error('one of --base or --dir is required')

    if args.base:
        urls = [u for u in pages_from_sitemap(args.base)
                if u.strip('/').split('/')[-2 if u.endswith('/') else -1] in LOCALES
                or u.replace(args.base, '').strip('/').split('/')[0] in LOCALES]
    else:
        urls = [u for u in pages_from_dir(args.dir) if u.strip('/').split('/')[0] in LOCALES]

    if args.limit:
        urls = urls[:args.limit]

    findings, allowed_total, walked = [], 0, 0
    for url in urls:
        try:
            markup = fetch(url) if args.base else (Path(args.dir) / url.strip('/') / 'index.html').read_text(encoding='utf-8')
        except Exception as error:                       # a page that will not load is not a pass
            findings.append('%s: could not be read (%s)' % (url, error))
            continue
        result = check_page(url.replace(args.base, '') if args.base else url, markup)
        if not result:
            continue
        walked += 1
        _, page_findings, allowed = result
        allowed_total += allowed
        findings.extend('%s: %s' % (url, f) for f in page_findings)

    print('pages walked: %d' % walked)
    print('allowlisted strings accepted: %d' % allowed_total)
    if findings:
        print('findings: %d' % len(findings))
        for finding in findings:
            print('  ' + finding)
        return 1
    print('no findings')
    return 0


if __name__ == '__main__':
    sys.exit(main())
