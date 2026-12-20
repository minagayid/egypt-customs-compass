"""A reading that fails says so in the page's own language.

The engine answers with a code, and for a photograph a cause, and it also
carries a plain English `message` for anyone reading the route directly. The
page must write its own sentence from the code: printing the engine's English
inside an Arabic paragraph is how "published lines sit under 8517 ... narrow it
16" reached a reader, and the same sink would do it again for a photograph.
"""
import json
import re
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))

from importlib import import_module  # noqa: E402

make_pages = import_module("build-atlas-pages").make_pages

LANGS = ("customs", "ar/customs", "es/customs", "de/customs", "fr/customs",
         "ru/customs", "hi/customs", "zh-hans/customs")
KEYS = ("ask_photo_bad", "ask_photo_none", "ask_photo_off", "ask_offline",
        "ask_invalid_code", "ask_chapter_unavailable", "ask_read_failed", "not_found")


class FailureCopyTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.pages = make_pages(ROOT)

    def test_every_language_carries_the_failure_sentences(self):
        for lang in LANGS:
            html = self.pages[lang + "/index.html"]
            found = re.search(r'id="i18n"[^>]*>(.*?)</script>', html, re.S)
            self.assertIsNotNone(found, lang)
            dictionary = json.loads(found.group(1))
            for key in KEYS:
                self.assertTrue(dictionary.get(key), f"{lang} is missing {key}")

    def test_the_page_writes_the_sentence_from_the_code(self):
        js = self.pages["site/customs.js"]
        self.assertIn("function failureSentence(err)", js)
        self.assertIn("invalidateMoney(failureSentence(err))", js)
        for cause in ("invalid_image", "not_a_product", "invalid_code",
                      "chapter_missing", "code_not_found"):
            self.assertIn(cause, js)

    def test_the_engine_english_message_is_never_printed(self):
        js = self.pages["site/customs.js"]
        self.assertNotIn("invalidateMoney(err.message", js)
        self.assertNotIn("askSay(err.message", js)


if __name__ == "__main__":
    unittest.main()
