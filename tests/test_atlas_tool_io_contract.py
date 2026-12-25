"""What each card says a tool takes and gives, in every language.

The card is the contract a reader reads before opening a tool, so it has to name
what the page actually gives. The customs card promised a worksheet .txt when the
worksheet downloads as CSV and the .txt is the single line's note; that is the kind
of sentence this test keeps honest.
"""
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'scripts'))

from atlas_tool_io import DATA, SLUGS, tool_io  # noqa: E402


class CardContract(unittest.TestCase):
    def test_every_language_carries_every_tool(self):
        for lang, (label_in, label_out, items) in DATA.items():
            self.assertEqual(len(items), len(SLUGS), lang)
            self.assertTrue(label_in and label_out, lang)
            for pair in items:
                self.assertEqual(len(pair), 2, lang)
                self.assertTrue(pair[0].strip() and pair[1].strip(), lang)

    def test_the_customs_card_names_the_formats_the_page_gives(self):
        for lang in DATA:
            result = tool_io(lang, 'customs')
            self.assertIn('CSV', result, lang)
            self.assertIn('.txt', result, lang)
            self.assertNotIn('worksheet .txt', result, lang)

    def test_the_procad_card_names_both_ways_in(self):
        en = tool_io('en', 'procad')
        self.assertIn('radiographs', en)
        self.assertIn('mesh', en.lower())
        self.assertIn('OBJ', en)


if __name__ == '__main__':
    unittest.main()
