"""The ProCAD scan page in the six languages it was translated into.

The page was committed seven times, once per language tree under atlas-homz/, so the chrome inside
each copy was hand-written too: the theme button said "Toggle theme" and the language switcher's
accessible name began with the English word "Language" on every one of them. The translated bodies
are the valuable part. They live here, unchanged, one file per language, and the build writes the
page from them with the chrome words taken from the site's own tables.

The move came before the deletion for a reason: deleting the copies and generating from the English
page would have thrown the translations away. A test holds that the generated page still says
everything the committed one said, and that no chrome word reverts to English.

Arabic is not here. atlas-homz/ar/procad/scan/ is a page in its own right with its own Arabic
chrome, and it stays where it is.
"""

import importlib
from pathlib import Path

SOURCE = Path(__file__).with_name('scan_page')
CODES = ('es', 'de', 'fr', 'ru', 'hi', 'zh-hans')


def page(code):
    """The scan page for one language, with its chrome words in that language."""
    if code not in CODES:
        raise KeyError('no translated scan page for %r' % code)
    html = (SOURCE / (code + '.html')).read_text(encoding='utf-8')
    pages = importlib.import_module('build-atlas-pages')
    nav = pages.NAV.get(code) or pages.NAV['en']
    word = pages.LANGUAGE_LABEL.get(code, 'Language')
    # The theme button: its accessible name and, where present, its tooltip.
    html = html.replace('aria-label="Toggle theme"', 'aria-label="%s"' % nav['theme'])
    html = html.replace('title="Toggle theme"', 'title="%s"' % nav['theme'])
    # The language switcher: "Language: Français" on the copies, "Language" on the plain shape.
    html = html.replace('aria-label="Language: ', 'aria-label="%s: ' % word)
    html = html.replace('aria-label="Language"', 'aria-label="%s"' % word)
    return html
