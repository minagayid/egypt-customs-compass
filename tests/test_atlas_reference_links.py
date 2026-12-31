"""Ensure official citations cannot become external runtime dependencies."""
import ast
from html.parser import HTMLParser
import re
from pathlib import Path
import unittest

path = Path(__file__).resolve().parents[1] / 'scripts/check-atlas-bundle.py'
tree = ast.parse(path.read_text())
names = {'LOCALES', 'REFERENCE_LINKS', 'split_lang', 'Page', 'official_reference_link', 'homz_nonassessment'}
nodes = []
for node in tree.body:
    if isinstance(node, ast.Assign) and any(isinstance(t, ast.Name) and t.id in names for t in node.targets):
        nodes.append(node)
    if isinstance(node, (ast.FunctionDef, ast.ClassDef)) and node.name in names:
        nodes.append(node)
ns = {'HTMLParser': HTMLParser, 're': re}
exec(compile(ast.Module(body=nodes, type_ignores=[]), str(path), 'exec'), ns)
allowed = ns['official_reference_link']
Page = ns['Page']

class ReferenceLinks(unittest.TestCase):
    def test_exact_hrefs_on_named_route_only(self):
        for route, refs in ns['REFERENCE_LINKS'].items():
            for ref in refs:
                page = route.strip('/') + '/index.html'
                parsed = Page('<a href="%s">Source</a>' % ref)
                self.assertTrue(allowed(page, ref, parsed))
                self.assertTrue(allowed('ar/' + page, ref, parsed))
                self.assertFalse(allowed('index.html', ref, parsed))
                self.assertFalse(allowed('homzdoctor/app/index.html', ref, parsed))
                for changed in (ref + '#change', ref.replace('https:', 'http:'), ref + '?extra=1'):
                    self.assertFalse(allowed(page, changed, Page('<a href="%s">Source</a>' % changed)))

    def test_homz_containment_requires_both_notices_and_rejects_intake(self):
        page = '<p data-homz-nonassessment="1"></p><p data-standing-help="1"></p><a href="/ar/homzdoctor/model-lab/">Lab</a>'
        check = ns['homz_nonassessment']
        self.assertTrue(check(page, 'ar/'))
        for invalid in (page.replace('data-standing-help="1"', ''), page + '<form></form>', page + '<input>', page + '<textarea></textarea>', page + '<script src="/site/homzdoctor.js"></script>'):
            self.assertFalse(check(invalid, 'ar/'))

    def test_source_cannot_be_a_resource_or_frame(self):
        url = next(iter(ns['REFERENCE_LINKS']['/procad/']))
        for tag in ('<script src="%s"></script>', '<img src="%s">', '<iframe src="%s"></iframe>', '<link rel="preload" href="%s">'):
            parsed = Page('<a href="%s">Source</a>' % url + tag % url)
            self.assertFalse(allowed('procad/index.html', url, parsed))

if __name__ == '__main__':
    unittest.main()
