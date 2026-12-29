"""Offline markup-only checks for the account tablist name. No auth execution."""
import unittest
from pathlib import Path
from html.parser import HTMLParser

if "SOURCE" not in globals():
    SOURCE = (Path(__file__).resolve().parents[1] / "scripts/account_pages.py").read_text(encoding="utf-8")

class Markup(HTMLParser):
    def __init__(self):
        super().__init__()
        self.tags = []
        self.heading = []
        self.in_heading = False

    def handle_starttag(self, tag, attrs):
        self.tags.append((tag, dict(attrs)))
        if tag == "h1":
            self.in_heading = True

    def handle_endtag(self, tag):
        if tag == "h1":
            self.in_heading = False

    def handle_data(self, data):
        if self.in_heading:
            self.heading.append(data)

def render_excerpt(label):
    lines = SOURCE.splitlines()
    headings = [line.strip() for line in lines if "<h1" in line and "c['h1'].format(site=name)" in line]
    lists = [line.strip() for line in lines if 'class="acc-tabs"' in line and 'role="tablist"' in line]
    assert len(headings) == len(lists) == 1
    snippet = headings[0].replace("{c['h1'].format(site=name)}", label) + lists[0] + "</div>"
    parser = Markup()
    parser.feed(snippet)
    return parser

class TablistLabelTests(unittest.TestCase):
    def assert_label(self, text):
        result = render_excerpt(text)
        h1, tabs = result.tags
        self.assertEqual(h1[0], "h1")
        self.assertEqual(tabs[1].get("aria-labelledby"), h1[1].get("id"))
        self.assertTrue(h1[1].get("id"))
        self.assertEqual("".join(result.heading), text)

    def test_english_heading_names_tablist(self):
        self.assert_label("Your Test account")

    def test_arabic_heading_names_tablist(self):
        self.assert_label("حساب اختبار")

    def test_heading_anchor_unique_and_initial_hidden_state_preserved(self):
        result = render_excerpt("Fictional")
        h1, tabs = result.tags
        self.assertEqual(tabs[1]["role"], "tablist")
        self.assertIn("hidden", tabs[1])
        self.assertEqual(SOURCE.count('id="acc-title"'), 1)
