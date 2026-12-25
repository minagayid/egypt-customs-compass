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

LANG_CODES = ('ar', 'es', 'de', 'fr', 'ru', 'hi', 'zh-hans')

# The hand-written HomzDoctor pages: one English copy, one Arabic copy, nothing else.
HOMZ_WORKING = ('app/', 'clinic/', 'me/', 'model-lab/', 'visit-checklist.html', 'ocr-check.html')

HOMZ_LOCALES = tuple(code for code in LANG_CODES if code != 'ar')


def rules():
    """The redirect lines, ready for the Pages _redirects file."""
    return ''.join('/%s/homzdoctor/%s   /homzdoctor/%s   302\n' % (locale, page, page)
                   for locale in HOMZ_LOCALES for page in HOMZ_WORKING)
