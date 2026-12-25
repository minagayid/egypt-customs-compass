"""Localized addresses that must not be dead ends.

The HomzDoctor working surfaces are written in English and Arabic only - their own header says so
and their switcher offers those two - so /fr/homzdoctor/app/ and its siblings had no page and
answered 404. A reader who chose French and reached for the case service landed on nothing. Each
localized address now redirects to the page that exists, whose header carries the two languages it
is written in.

The redirect is a 302, not a 301, for the reason the account screens above it already give: the day
one of these surfaces is translated, the localized address becomes a page of its own, and a
permanent redirect is cached in browsers that would then never see it. A temporary one keeps a
pasted link working exactly as well - the browser follows it every time.

Arabic is deliberately absent: /ar/homzdoctor/app/ is a real page with its own Arabic copy, and a
redirect there would take it away from the readers it was written for.
"""

from pathlib import Path

LANG_CODES = ('ar', 'es', 'de', 'fr', 'ru', 'hi', 'zh-hans')

# The HomzDoctor working surfaces that may be English and Arabic only. Which of them actually are is
# not a fact to write down here: model-lab/ was on this list and exists in all eight languages, so the
# redirect took a Spanish reader away from the Spanish page that was there. This is a candidate list,
# and a localized address only redirects when the tree has no page of its own at that address.
HOMZ_WORKING = ('app/', 'clinic/', 'me/', 'review/', 'model-lab/', 'visit-checklist.html', 'ocr-check.html')

HOMZ_LOCALES = tuple(code for code in LANG_CODES if code != 'ar')

HOMZ_ROOT = Path(__file__).resolve().parent.parent / 'atlas-homz'


def _localized_page_exists(locale, page):
    """True when this locale has its own page at this address, in which case it must not redirect."""
    return (HOMZ_ROOT / locale / 'homzdoctor' / page).exists()


def rules():
    """The redirect lines, ready for the Pages _redirects file."""
    lines = []
    for locale in HOMZ_LOCALES:
        for page in HOMZ_WORKING:
            if _localized_page_exists(locale, page):
                continue
            lines.append('/%s/homzdoctor/%s   /homzdoctor/%s   302\n' % (locale, page, page))
    return ''.join(lines)
