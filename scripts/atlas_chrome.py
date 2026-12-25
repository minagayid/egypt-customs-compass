"""The chrome words a hand-written page carries, in the page's own language.

The generated pages take these from NAV and the language tables; the hand-written trees wrote their
own English, so a French lab page offered "Skip to content", "Toggle theme", a switcher labelled
"Language" and, in the one place only a screen reader reads, the accessible name "Language:
English" on a French page. One function, applied wherever a locale copy is written, so the next
hand-written page inherits it instead of adding a fourth copy.

It lives in its own module because a test runs it on the real source pages: the check that would
have caught these is "the French page has no English chrome word, in its text or in its accessible
names", and that check needs the transform, not the build.
"""

import importlib
import re

# The English words the source pages are written with, and the attribute shapes they appear in.
_ENGLISH_SKIP = '>Skip to content</a>'
_ENGLISH_THEME = 'Toggle theme'
_ENGLISH_SWITCHER_TEXT = '<summary class="chip-link" aria-label="Language: English"><span>English</span>'
_ENGLISH_SWITCHER_NAME = 'aria-label="Language: English"'
# The queue page's switcher is the plain shape: no language name in it at all, and the visible
# word inside a span. The first version of this rewrite replaced only the opening tag, so seven
# queue pages kept the English word "Language" in the chip while the page around it was German,
# French, Spanish, Russian, Hindi or Chinese.
_ENGLISH_SWITCHER_PLAIN = '<summary class="chip-link" aria-label="Language"><span>Language</span>'


def localize_chrome(html, code):
    """The chrome words of one page, in the language of the copy being written."""
    if code == 'en':
        return html
    pages = importlib.import_module('build-atlas-pages')
    nav = pages.NAV.get(code) or pages.NAV['en']
    word = pages.LANGUAGE_LABEL.get(code, 'Language')
    name = pages.LANGUAGE_NAME.get(code, 'English')
    html = html.replace(_ENGLISH_SKIP, '>%s</a>' % nav['skip'])
    html = html.replace('aria-label="%s"' % _ENGLISH_THEME, 'aria-label="%s"' % nav['theme'])
    html = html.replace('title="%s"' % _ENGLISH_THEME, 'title="%s"' % nav['theme'])
    # The switcher: its visible word and the name it announces, which are two different strings.
    html = html.replace(_ENGLISH_SWITCHER_TEXT,
                        '<summary class="chip-link" aria-label="%s: %s"><span>%s</span>' % (word, name, name))
    html = html.replace(_ENGLISH_SWITCHER_NAME, 'aria-label="%s: %s"' % (word, name))
    html = html.replace(_ENGLISH_SWITCHER_PLAIN,
                        '<summary class="chip-link" aria-label="%s: %s"><span>%s</span>'
                        % (word, name, name))
    # A hand-written page can carry the English word with another language's name beside it: the
    # Arabic queue page announced "Language: العربية". The word is chrome and the name is not, so
    # the word is rewritten and the name is left exactly as the page has it.
    html = re.sub(r'aria-label="Language: ([^"]*)"',
                  lambda m: 'aria-label="%s: %s"' % (word, m.group(1)), html)
    return html
