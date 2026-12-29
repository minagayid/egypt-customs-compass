"""Build the public Pages ZIP for Atlas Workbench.

One generator owns every page: scripts/build-atlas-pages.py renders the English
and Arabic site (home, five project pages with their working demos, the sources
page and the 404), and this script assembles the bundle around it: shared
assets, the committed brand-hub pages, the data exports, headers, redirects and
the sitemap. Every page it renders is built in each language the generator
lists: English at the root, Arabic under /ar/ and Spanish under /es/.
"""
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED
from deploy_attribution import deployed_by, triggered_by
import tempfile
import os
from html import escape
from sys import argv
from importlib import import_module
import hashlib
import re
import json
import subprocess
import sys

make_pages = import_module('build-atlas-pages').make_pages
make_sitemap = import_module('build-atlas-pages').make_sitemap
asset_version = import_module('build-atlas-pages').asset_version
ROUTES = import_module('build-atlas-pages').ROUTES
SITE = import_module('build-atlas-pages').SITE
LANGS = import_module('build-atlas-pages').LANGS
pref = import_module('build-atlas-pages').pref
beacon = import_module('build-atlas-pages').beacon
BEACON_STATIC = import_module('build-atlas-pages').BEACON_STATIC
make_data_assets = import_module('build-atlas-data').make_data_assets
root = Path(__file__).resolve().parents[1]

# The data catalogue pages are replaced by /sources/, so the build no longer
# writes data/index.html or data/en/index.html; the CSV and JSON exports stay.
DROP_DATA_PAGES = ('data/index.html', 'data/en/index.html')

# Every language the site is built in. Used where a committed tree carries a
# translated copy under its own code, as atlas-dentaloop does.
LANG_CODES = ('ar', 'es', 'de', 'fr', 'ru', 'hi', 'zh-hans')

HEADERS = """# Cloudflare Pages headers — atlasworkbench.pages.dev
# One CSP for the whole site, and it is the same string the middleware serves (functions/_middleware.js,
# CONTENT_SECURITY_POLICY). It used to say frame-src 'none' and form-action 'none', which refuses the
# Google button's frame and every form on the site; that never showed because the middleware answers
# every request and carried no CSP, so this rule never reached a response. The demos call their public
# APIs from the browser, and the Innovator concept panel calls this site's own /api/innovator/concepts,
# which is 'self'.
#
# 'wasm-unsafe-eval' is for one thing: the HomzDoctor lab-report reader, which is Tesseract
# compiled to WebAssembly, served from this site's own /vendor. Without it a browser refuses
# to compile the module and the reader cannot start. It allows no new origin and no remote
# code: the same bytes ship in the bundle. worker-src blob: is there because the engine's
# worker is started from a blob the engine itself makes.
# The Function behind it reaches the model server-side, so no other origin is allowed out.
/*
  Content-Security-Policy: default-src 'self'; script-src 'self' 'wasm-unsafe-eval' https://static.cloudflareinsights.com https://accounts.google.com https://www.gstatic.com https://apis.google.com 'sha256-ysJaolU+9SHOcHIxLGygGsoNXzlzhjfYICfXND0hhhY='; worker-src 'self' blob:; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https://image.pollinations.ai; font-src 'self' data:; connect-src 'self' https://cloudflareinsights.com https://api.crossref.org https://rest.uniprot.org https://image.pollinations.ai https://accounts.google.com https://www.googleapis.com https://identitytoolkit.googleapis.com https://securetoken.googleapis.com; frame-src https://accounts.google.com; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'
  Strict-Transport-Security: max-age=31536000; includeSubDomains
  Referrer-Policy: no-referrer
  X-Content-Type-Options: nosniff
  Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=(), serial=(), hid=(), midi=()
  X-Frame-Options: DENY
  Cross-Origin-Opener-Policy: same-origin
  Access-Control-Allow-Origin: *
  Cache-Control: public, max-age=0, s-maxage=0, must-revalidate

# Agent discovery (RFC 8288): the homepage names the machine-readable documents that
# answer beside it, so a client that asks as an agent is told where the API and the
# skills index are instead of having to guess a path. Every target here exists: the
# catalog, the OpenAPI description it points at, and the skills index are served by
# the bundle root by scripts/build-well-known.py. The relations are the registered ones - api-catalog
# (RFC 9727), service-desc (RFC 8631) and describedby - and nothing is advertised that
# would 404. The sitemap already lives in robots.txt, so it is not repeated here.
/
  Link: </.well-known/api-catalog>; rel="api-catalog"; type="application/linkset+json", </.well-known/openapi.json>; rel="service-desc"; type="application/vnd.oai.openapi+json;version=3.1", </.well-known/agent-skills/index.json>; rel="describedby"; type="application/json", </.well-known/ai-catalog.json>; rel="ai-catalog"; type="application/ai-catalog+json"

# The catalog's media type is the one RFC 9727 names, and no filename can imply it:
# without this rule Pages answers an extensionless file as application/octet-stream,
# which a client asking for a linkset is right to refuse. The skills files need no
# rule - Pages serves a .md as text/markdown; charset=utf-8, which is what the index
# says they are.
/.well-known/api-catalog
  Content-Type: application/linkset+json
  Access-Control-Allow-Origin: *

# The ARD / AI Catalog document has its own media type for the same reason: no filename
# implies application/ai-catalog+json.
/.well-known/ai-catalog.json
  Content-Type: application/ai-catalog+json
  Access-Control-Allow-Origin: *

# Content negotiation: the same URL answers as HTML or as markdown depending on what
# the client asks for (functions/_middleware.js), so every response says which request
# header chose it. Without this a cache would hand one to the other's client.
/*
  Vary: Accept

# The emergency panel asks for a location only when the person presses "find the
# nearest emergency department", and geolocation is closed for the whole site by
# the rule above, so this path opens it for itself and nothing else.
/homzdoctor/*
  Permissions-Policy: geolocation=(self), camera=(), microphone=(), payment=(), usb=(), serial=(), hid=(), midi=()
# The Arabic and the six other localized copies of the same page ask for the same
# thing, and a person reading Arabic first must not get a narrower page than an
# English reader. Each rule names one path prefix; none of them is the site root.
/ar/homzdoctor/*
  Permissions-Policy: geolocation=(self), camera=(), microphone=(), payment=(), usb=(), serial=(), hid=(), midi=()
/es/homzdoctor/*
  Permissions-Policy: geolocation=(self), camera=(), microphone=(), payment=(), usb=(), serial=(), hid=(), midi=()
/de/homzdoctor/*
  Permissions-Policy: geolocation=(self), camera=(), microphone=(), payment=(), usb=(), serial=(), hid=(), midi=()
/fr/homzdoctor/*
  Permissions-Policy: geolocation=(self), camera=(), microphone=(), payment=(), usb=(), serial=(), hid=(), midi=()
/ru/homzdoctor/*
  Permissions-Policy: geolocation=(self), camera=(), microphone=(), payment=(), usb=(), serial=(), hid=(), midi=()
/hi/homzdoctor/*
  Permissions-Policy: geolocation=(self), camera=(), microphone=(), payment=(), usb=(), serial=(), hid=(), midi=()
/zh-hans/homzdoctor/*
  Permissions-Policy: geolocation=(self), camera=(), microphone=(), payment=(), usb=(), serial=(), hid=(), midi=()

# GenoPedia live lookup: its own strict CSP, same-origin API only.
# GenoPedia's own policy used to be stricter than the site's, and it refused the page's own
# beacon (static.cloudflareinsights.com) on every load, so the analytics never ran, and it refused
# the two inline styles the template ships, so a padding-top and a margin-top were silently
# dropped. A policy that blocks the page's own script is not a stricter policy, it is a broken one.
/genopedia/*
  Content-Security-Policy: default-src 'self'; script-src 'self' 'wasm-unsafe-eval' https://static.cloudflareinsights.com https://accounts.google.com https://www.gstatic.com https://apis.google.com 'sha256-ysJaolU+9SHOcHIxLGygGsoNXzlzhjfYICfXND0hhhY='; worker-src 'self' blob:; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https://image.pollinations.ai; font-src 'self' data:; connect-src 'self' https://cloudflareinsights.com https://api.crossref.org https://rest.uniprot.org https://image.pollinations.ai https://accounts.google.com https://www.googleapis.com https://identitytoolkit.googleapis.com https://securetoken.googleapis.com; frame-src https://accounts.google.com; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'
  Cache-Control: public, max-age=0, must-revalidate

# The two Cloudflare Web Analytics origins in script-src and connect-src above are the beacon and
# the endpoint it posts to. Without them the header blocked the beacon outright - script-src 'self'
# refused static.cloudflareinsights.com and connect-src refused cloudflareinsights.com - so the
# snippet was in every page and never ran, which is what the zeros in the dashboard were. It is a
# cookieless page counter the pages already promise, and nothing else was widened.

# Site assets change with every deploy: revalidate, never pin.
/site/*
  Cache-Control: public, max-age=0, must-revalidate

# The build token must never be cached, or the check answers with yesterday's build.
/version.json
  Cache-Control: no-store

/atlas-ui.css
  Cache-Control: public, max-age=0, must-revalidate

/atlas-theme.js
  Cache-Control: public, max-age=0, must-revalidate

/favicon.ico
  Cache-Control: public, max-age=31536000, immutable

/favicon.svg
  Cache-Control: public, max-age=31536000, immutable

/apple-touch-icon.png
  Cache-Control: public, max-age=31536000, immutable

/og/*
  Cache-Control: public, max-age=31536000, immutable

/hub/assets/*
  Cache-Control: public, max-age=86400

/data/*.csv
  Cache-Control: public, max-age=3600

/data/*.json
  Cache-Control: public, max-age=3600

/*.html
  Cache-Control: public, max-age=0, s-maxage=0, must-revalidate

# Private review hub: never index, never follow.
/hub/*
  X-Robots-Tag: noindex, nofollow

/ar/hub/*
  X-Robots-Tag: noindex, nofollow

# Investor brief: private, never indexed.
/brief/*
  X-Robots-Tag: noindex, nofollow

/ar/brief/*
  X-Robots-Tag: noindex, nofollow

/es/brief/*
  X-Robots-Tag: noindex, nofollow

/de/brief/*
  X-Robots-Tag: noindex, nofollow

/fr/brief/*
  X-Robots-Tag: noindex, nofollow

/ru/brief/*
  X-Robots-Tag: noindex, nofollow

/hi/brief/*
  X-Robots-Tag: noindex, nofollow

/zh-hans/brief/*
  X-Robots-Tag: noindex, nofollow
"""

def localize_chrome(html, code):
    """Kept here as the build's entry point; the rewrite itself lives in atlas_chrome.py so a test
    can run it on the real source pages instead of on the build."""
    return import_module('atlas_chrome').localize_chrome(html, code)


# Queue-only chrome copy. Its English source is mirrored into the six extra
# locale trees; do not change clinical/project workflows or the EN/AR originals.
_QUEUE_FOOTER_EN = ('Working tools by Mina Gayid. Not affiliated with any government '
                    'body. No clinical claim, no binding duty estimate, no payment.')
_QUEUE_FOOTER = {
    'de': 'Arbeitswerkzeuge von Mina Gayid. Mit keiner staatlichen Stelle verbunden. Keine klinische Aussage, keine verbindliche Zollschätzung, keine Zahlung.',
    'es': 'Herramientas de trabajo de Mina Gayid. Sin afiliación a ningún organismo público. Sin afirmaciones clínicas, sin estimación aduanera vinculante y sin pagos.',
    'fr': 'Outils de travail de Mina Gayid. Sans affiliation à un organisme public. Aucune allégation clinique, aucune estimation douanière contraignante, aucun paiement.',
    'hi': 'Mina Gayid के बनाए कार्य-उपकरण। किसी सरकारी निकाय से संबद्ध नहीं। कोई चिकित्सीय दावा नहीं, कोई बाध्यकारी सीमा शुल्क अनुमान नहीं, कोई भुगतान नहीं।',
    'ru': 'Рабочие инструменты Мины Гайид. Не связаны ни с одним государственным органом. Нет клинических заявлений, обязательной таможенной оценки или оплаты.',
    'zh-hans': 'Mina Gayid 制作的工作工具。与任何政府机构无关。不作临床声明，不提供有约束力的关税估算，不涉及付款。',
}


def localize_dentaloop_queue_chrome(markup, code, projects_label):
    if code in ('en', 'ar'):
        return markup
    from html import escape
    footer = _QUEUE_FOOTER[code]
    label = escape(projects_label, quote=True)
    # The compact mobile navigation derives its label from the nav aria-label.
    # Also handle already compacted markup so the transform is idempotent.
    markup = re.sub(r'(<nav\b[^>]*\baria-label=")Projects(")',
                    lambda m: m.group(1) + label + m.group(2), markup)
    markup = markup.replace('<span class="nav-disc-kind">Projects</span>',
                            '<span class="nav-disc-kind">' + label + '</span>')
    old_links = ('<li><a href="/">Projects</a></li>',
                 '<li><a href="/%s/">Projects</a></li>' % code)
    for old in old_links:
        markup = markup.replace(old, '<li><a href="/%s/">%s</a></li>' % (code, label))
    markup = markup.replace('<p class="fine">' + _QUEUE_FOOTER_EN + '</p>',
                            '<p class="fine">' + escape(footer) + '</p>')
    return markup


def localize_dentaloop_lab_nav(markup, code, items):
    """Only mirrored Denta lab/queue chrome; keep language switch and clinical routes untouched."""
    if code in ('en', 'ar'):
        return markup
    from html import escape
    start = markup.index('<nav class="navbar"')
    end = markup.index('</nav>', start) + len('</nav>')
    nav = markup[start:end]
    for slug in ('innovator', 'genopedia', 'homzdoctor', 'procad', 'customs', 'sources', 'dentaloop/lab'):
        nav = nav.replace('href="/' + slug + '/"', 'href="/' + code + '/' + slug + '/"')
    labels = {href: label for href, label, _icon in items}
    for english, slug in (('Customs', 'customs'), ('Sources', 'sources')):
        nav = nav.replace('>' + english + '<', '>' + escape(labels['/' + code + '/' + slug + '/']) + '<')
    markup = markup[:start] + nav + markup[end:]
    return markup.replace('class="wordmark" href="/"', 'class="wordmark" href="/' + code + '/"', 1)


REDIRECTS = """# Cloudflare Pages redirects — every old URL keeps working.

# Project pages (English) now live at the top level.
/projects/innovator/   /innovator/   301
/projects/genopedia/   /genopedia/   301
/projects/homzdoctor/   /homzdoctor/   301
/projects/procad/   /procad/   301
/projects/customs/   /customs/   301
/projects/   /   301

# Project pages (Arabic)
/ar/projects/innovator/   /ar/innovator/   301
/ar/projects/genopedia/   /ar/genopedia/   301
/ar/projects/homzdoctor/   /ar/homzdoctor/   301
/ar/projects/procad/   /ar/procad/   301
/ar/projects/customs/   /ar/customs/   301

# Chinese is served from /zh-hans/ ; /zh/... is the short form people type.
/zh/*   /zh-hans/:splat   301

/ar/projects/   /ar/   301

# Old demo routes fold into the project pages that now hold the demo.
/innovator/demo/   /innovator/   301
/innovator/demo/*   /innovator/   301
/homzdoctor/demo/   /homzdoctor/   301
/homzdoctor/demo/*   /homzdoctor/   301
/customs/demo/   /customs/   301
/customs/demo/*   /customs/   301
/customs/duty-reference.html   /customs/   301

# Data catalogue is now the sources page.
/data/   /sources/   301
/data   /sources/   301
/data/en/   /sources/   301
/data/en   /sources/   301

# The install pages are back: /install/<project>/ is the install page, its manifest
# sits beside it and at the project's own route, and /download/ is the index. The two
# rules that closed this path when the demos were the whole product are gone, so the
# pages this build writes are reachable instead of being redirected to the homepage.
# The index exists at the root and in Arabic, and nowhere else: a reader who guesses
# /ar/install/ after seeing /install/ should land on the Arabic index, not on a 404.
/install/   /download/   301
/ar/install/   /ar/download/   301

# The site ships six languages: English at the root, Arabic under /ar/,
# Spanish under /es/, German under /de/, French under /fr/ and Russian under
# /ru/. The two locale trees below still point at English.
"""
# Retired paths, derived from LANG_CODES so a new language cannot be half-added.
# /brief/ is the withdrawn investor brief; /hub/ is an internal review page that
# reached production. Both are closed at the edge in every language tree, because
# a deploy does not evict a cached path that no longer exists in the build.
RETIRED = ('brief', 'hub')
_retire = ['', '# Retired paths, closed in every language tree.']
for _path in RETIRED:
    _retire.append('/%s/   /   301' % _path)
    _retire.append('/%s/*   /   301' % _path)
    for _code in LANG_CODES:
        _retire.append('/%s/%s/   /%s/   301' % (_code, _path, _code))
        _retire.append('/%s/%s/*   /%s/   301' % (_code, _path, _code))
REDIRECTS = REDIRECTS + '\n'.join(_retire) + '\n'

# The credential screen is written in English and Arabic only, and that is a decision recorded
# in scripts/check-route-languages.py. A localized account URL is therefore not a page - but it
# must not be a dead end either: somebody who chose Español and then reached for the account
# screen should land on the screen that exists rather than on "this page does not exist".
# 302 rather than 301 because the day those translations exist, the localized URL becomes a
# page and a permanent redirect would have to be undone in browsers that already learned it.
_ACCOUNT_LOCALES = ('es', 'de', 'fr', 'ru', 'hi', 'zh-hans')
_ACCOUNT_SITES = ('innovator', 'genopedia', 'homzdoctor', 'procad', 'customs', 'dentaloop')
REDIRECTS = REDIRECTS + ''.join(
    '/%s/%s/account/   /%s/account/   302\n' % (locale, site, site)
    for locale in _ACCOUNT_LOCALES for site in _ACCOUNT_SITES)

# The HomzDoctor working surfaces are English and Arabic only, so their localized addresses were
# 404s: a page this site serves, answering 404 at /fr/... scripts/atlas_locale_routes.py owns the
# list and the rules, and a test holds that every one of them resolves.
REDIRECTS = REDIRECTS + import_module('atlas_locale_routes').rules()


ROBOTS = """# atlasworkbench.pages.dev - crawl rules for the Atlas Workbench hub.
#
# The public pages are published to be read, quoted and linked. /hub/ and /brief/ are
# working pages, not published ones, and are closed to every crawler.
#
# Content Signals state the same permission in machine-readable form, and they say yes
# to all three: everything published here is free and open, so indexing it, answering
# with it and learning from it are all allowed. The line is repeated in each group
# because a crawler reads only the group that matches it.

User-agent: *
Allow: /
Disallow: /hub/
Disallow: /brief/
Content-Signal: ai-train=yes, search=yes, ai-input=yes

# Search crawlers: these index a page and answer with a link back to it.
User-agent: OAI-SearchBot
User-agent: Claude-SearchBot
User-agent: PerplexityBot
User-agent: Googlebot
User-agent: Bingbot
Allow: /
Disallow: /hub/
Disallow: /brief/
Content-Signal: ai-train=yes, search=yes, ai-input=yes

# Training crawlers: named so the permission is explicit rather than inferred from the
# wildcard group, and closed only on the two private paths.
User-agent: GPTBot
User-agent: ClaudeBot
User-agent: Google-Extended
User-agent: CCBot
User-agent: Applebot-Extended
User-agent: meta-externalagent
Allow: /
Disallow: /hub/
Disallow: /brief/
Content-Signal: ai-train=yes, search=yes, ai-input=yes

Sitemap: https://atlasworkbench.pages.dev/sitemap.xml
"""

ANATOMY_LIBRARY_URL = 'https://atlasworkbench.pages.dev/assets/anatomy/library/'
_BUTTON = re.compile(r'data-mesh="([^"]*/assets/anatomy/([A-Za-z0-9_-]+)\.obj)[^"]*"'
                     r'([^>]*?)data-credit-text="([^"]*)"')


def credits_from_asset_headers(content, root, where='page'):
    """Every gallery button's credit comes from the header of the mesh it actually loads.

    The page is a committed artifact, so a credit can outlive the mesh it describes: on
    25 December the Skull button still credited a Wikimedia Commons copy under CC BY-SA 2.1
    JP after the mesh behind it had been replaced with the library's own CC BY 4.0 assembly.
    Deriving the text from the file makes that impossible, and a mesh with no header, or a
    button naming a mesh that is not in the build, stops the build instead of shipping a
    credit nobody checked.
    """
    assets = Path(root) / 'site-static'
    corrected = []

    def replace(match):
        mesh, slug, between, old = match.groups()
        path = assets / mesh.lstrip('/')
        if not path.is_file():
            raise SystemExit('%s: button loads %s, which is not in the build' % (where, mesh))
        header = ''
        with path.open('r', encoding='utf-8', errors='replace') as handle:
            for line in handle:
                if line.startswith('# '):
                    header = line[2:].strip()
                    break
        if not header:
            raise SystemExit('%s: %s has no header line, so no credit can be derived'
                             % (where, mesh))
        if header != old:
            corrected.append((slug, old, header))
        between = re.sub(r'data-credit="[^"]*"', 'data-credit="%s"' % ANATOMY_LIBRARY_URL, between)
        return 'data-mesh="%s"%sdata-credit-text="%s"' % (mesh, between, header)

    content = _BUTTON.sub(replace, content)
    for slug, old, new in corrected:
        print('anatomy credit: %s %r -> %r' % (slug, old, new))
    return content


def stamp_versions(text, shared, own):
    """One page, two kinds of asset.

    A link to /site/... is a shared asset and has to carry the shared version, or a
    change to the stylesheet never changes that page's URL and a phone keeps the old
    copy: that is how a committed page can be newer than the stylesheet it runs. A
    link to the page's own scripts keeps the hash of the tree they live in, which is
    what makes them fresh when they change. Both were being stamped with the second.
    """
    text = re.sub(r'(/site/[^"\s?]+\?v=)\{\{V\}\}', lambda m: m.group(1) + shared, text)
    return text.replace('{{V}}', own)


def public_path(name):
    parts = name.split('/')
    if parts[0] in LANG_CODES:
        parts = parts[1:]
    return not parts or parts[0] not in RETIRED

# The browser's module graph is the one thing on the site that is imported rather than linked:
# a page's script pulls in an entry module, and that module pulls in its siblings by relative
# path. Those URLs carried no version and were served must-revalidate, so every page view paid
# a conditional round trip for each of them - nineteen on the customs page, twenty-eight on the
# graph as a whole - before a search could start. On a 500 ms round trip that is the difference
# between a tool and a wait. The graph is copied under a path stamped with this build's token and
# served immutable, so a repeat view costs no round trips and a deploy changes the URL. The
# unversioned copy under /lib/ stays, because the Functions import it server-side.
MODULE_ENTRIES = {
    'customs': 'customs/browser-engine.mjs',
    'innovator': 'innovator/paper-upload.mjs',
    'procad': 'procad/measure-export.mjs',
}

def stamp_site_assets(text, token):
    """Stamp a hand-written page's links to the shared /site/ files.

    The generated pages carry the build token on every /site/ link; the hand-written trees wrote
    theirs without one, so each warm visit revalidated site.css, theme.js and site.js - five or six
    conditional round trips the rest of the site no longer pays. Stamped, a deploy changes the URL
    and the bytes behind it can be cached. The pattern only matches a bare path (the character
    after the extension must be a quote), so a page that already carries ?v= is left alone."""
    return re.sub(r'(/site/[A-Za-z0-9_.-]+\.(?:css|js))(?=["\'])',
                  lambda m: '%s?v=%s' % (m.group(1), token), text)

def version_module_paths(text, token):
    """Point a page script's /lib/ imports at this build's stamped copy of the graph."""
    return re.sub(r"/lib/([a-z0-9-]+/[A-Za-z0-9_.-]+\.m?js)",
                  lambda m: '/lib-%s/%s' % (token, m.group(1)), text)

def module_entry_for(name, token):
    """The stamped entry module for this page's project, or None."""
    parts = name.split('/')
    if parts and parts[0] in LANG_CODES:
        parts = parts[1:]
    entry = MODULE_ENTRIES.get(parts[0] if parts else '')
    return '/lib-%s/%s' % (token, entry) if entry else None

with ZipFile(argv[1], 'w', ZIP_DEFLATED) as z:
    # The module graph is stamped with the build token before any page is written, so a page
    # and the modules it imports always carry the same one.
    try:
        _early_commit = subprocess.run(['git', 'rev-parse', 'HEAD'], cwd=str(root),
                                       capture_output=True, text=True, timeout=10).stdout.strip()
    except Exception:
        _early_commit = ''
    module_version = _early_commit[:8] if _early_commit and _early_commit != 'unknown' else asset_version(root)
    pages = make_pages(root)

    # GenoPedia live lookup: the route itself is generated (it keeps the site
    # navigation, canonical and language switch), and the viewer's own files are
    # copied beside it. atlas-genopedia/index.html is not used; the generated
    # page mounts the viewer.
    genopedia = root / 'atlas-genopedia'
    assert genopedia.is_dir()
    # The sequence panel compares a pasted sequence against this static set.
    # Fail the build rather than ship a panel that cannot load its reference.
    assert (genopedia / 'seqref.tsv.gz').is_file(), (
        'atlas-genopedia/seqref.tsv.gz is missing: run '
        'node scripts/fetch-genopedia-seqref.mjs')
    for path in sorted(genopedia.rglob('*')):
        if not path.is_file() or path.name in {'README.md', 'index.html'}:
            continue
        rel = str(path.relative_to(genopedia))
        if path.suffix in {'.css', '.mjs', '.js', '.svg', '.txt', ''}:
            pages['genopedia/' + rel] = path.read_text(encoding='utf-8')
        else:
            pages['genopedia/' + rel] = path.read_bytes()

    for name, content in sorted(pages.items()):
        if not public_path(name):
            continue
        if isinstance(content, str) and name.endswith(('.js', '.mjs')):
            content = version_module_paths(content, module_version)
        elif isinstance(content, str) and name.endswith('.html'):
            entry = module_entry_for(name, module_version)
            if entry:
                # Start the engine's fetch while the visitor reads and types, instead of on
                # the press that needs it.
                content = re.sub(r'<head([^>]*)>',
                                 lambda m: '<head%s>\n<link rel="modulepreload" href="%s">' % (m.group(1), entry),
                                 content, count=1)
        z.writestr(name, content)

    # Reference data exports, without the two catalogue pages /sources/ replaces.
    for name, content in sorted(make_data_assets(root / 'atlas-data').items()):
        if name not in DROP_DATA_PAGES:
            z.writestr(name, content)

    # Committed brand-hub pages: /hub/ and /ar/hub/.
    # They use the same design system as the rest of the site, so their asset
    # links carry this build's version.
    hub_site = root / 'atlas-hub-site'
    assert hub_site.is_dir()
    # The commit is named beside the asset and function tokens: a served page that can say
    # which commit it came from ends the argument about whether a change is live. The build
    # runs in a checkout, so git has the answer; outside one it says unknown rather than
    # inventing a value.
    try:
        commit = subprocess.run(['git', 'rev-parse', 'HEAD'], cwd=str(root), capture_output=True,
                                text=True, timeout=10).stdout.strip() or 'unknown'
    except Exception:
        commit = 'unknown'

    # The build token is the commit, not a hash of the shared assets.
    #
    # It used to hash atlas-pages/*.js|css and the site's own scripts, so it moved only when one
    # of those changed. On 25 December it sat at 2fbe3389 across two deployments while the commit
    # and the bundle moved, so every asset URL was cache-stable across a deploy, and a page and a
    # data file from different deployments could be served under one token that claimed to be
    # current. QA could not tell a stale asset from a fresh one, and neither could I.
    #
    # Deriving it from the commit makes it move whenever the bytes can move. A deploy busts every
    # asset cache, including assets the commit did not touch: a cache miss costs a request, a
    # stale asset costs a wrong answer.
    version = commit[:8] if commit and commit != 'unknown' else asset_version(root)
    # The build token as a file, so a page can ask what the site is serving. Every page
    # already carries the token in its asset URLs; this is the same value it can compare
    # against, which is what the update check on page open reads.
    #
    # The functions get their own token. The page token hashes only the static assets, so
    # a commit that touches functions/ alone leaves it unchanged, and on 21 December 2026
    # that made a deployed function change indistinguishable from an undeployed one while
    # a reader and a QA pass were comparing fingerprints. This second value moves when the
    # functions move, and it is not used for asset URLs, so it busts no cache.
    IDENTITY_ROUTE = Path('functions/api/build.js')
    functions = hashlib.sha1()
    for f in sorted((root / 'functions').rglob('*')):
        if f.is_file() and f.suffix in ('.js', '.mjs'):
            # The identity route is generated below and carries this hash, so it can never be part
            # of it: a file that reports the hash cannot be hashed into itself. It is skipped by
            # path rather than by whether it looks generated, so a copy left in the tree by an
            # earlier build cannot change the answer either.
            if f.relative_to(root) == IDENTITY_ROUTE:
                continue
            functions.update(str(f.relative_to(root)).encode('utf-8'))
            functions.update(f.read_bytes())
    # built_at is the build's own stamp. Without it the only date a reader could find was the
    # anatomy library's `generated`, which is the date the library data was made (2026-12-19), and
    # on 25 December that made one page impossible to attribute to a build while every other
    # artefact could be. The bundle hash excludes version.json on purpose, so this field cannot
    # make two builds of the same tree differ.
    import datetime as _dt
    _built_at = _dt.datetime.now(_dt.timezone.utc).replace(microsecond=0).isoformat().replace('+00:00', 'Z')
    z.writestr('version.json', json.dumps({'build': version, 'commit': commit,
                                           'functions': functions.hexdigest()[:8],
                                           'built_at': _built_at}))

    # A route that reports the functions identity this build stamped. The edge can serve a new
    # manifest while a function still answers from the previous deployment - on 25 December that
    # window made a good deploy read as broken to whoever checked first - so a deploy is not up
    # until the function itself says which build it is. The file is written into the bundle and not
    # into the tree, so it never enters the hash it reports.
    identity_route = (
        "// Generated by scripts/build-atlas.py. The identity this deployment's functions were built\n"
        "// with, so a served function can be asked which build it is rather than inferred.\n"
        "export async function onRequestGet() {\n"
        "  return new Response(JSON.stringify({ functions: %r, build: %r, commit: %r }), {\n"
        "    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },\n"
        "  });\n"
        "}\n"
    ) % (functions.hexdigest()[:8], version, commit)
    z.writestr('functions/api/build.js', identity_route)
    # The bundle is not what wrangler deploys functions from. `wrangler pages deploy dist` uploads
    # dist as assets and takes Functions from the checkout's functions/ directory, so a route
    # written only into the bundle never answers: on 25 December the gate read /api/build as 404
    # on every deployment while /api/auth/setup answered 200 from the tree. The same bytes go
    # into the tree here, at a path .gitignore names, and the hash above skips that path.
    (root / IDENTITY_ROUTE).parent.mkdir(parents=True, exist_ok=True)
    (root / IDENTITY_ROUTE).write_text(identity_route, encoding='utf-8')
    for path in sorted(hub_site.rglob('*')):
        if not path.is_file() or path.is_symlink() or path.name == 'README.md':
            continue
        name = str(path.relative_to(hub_site))
        if not public_path(name):
            continue
        if path.suffix in {'.html', '.css'}:
            z.writestr(name, path.read_text(encoding='utf-8').replace('{{V}}', version))
        else:
            z.write(path, name)

    # The install half. scripts/build-install.py has built these pages since the
    # 17 December request and nothing called it, so /download/, the per-route
    # manifests and /.well-known/assetlinks.json were 404 for four days while the
    # generator sat in the tree. It is called here, and the assets it returns are
    # the bundle's: the install pages and their APKs, the manifest at each project's
    # own route, the Digital Asset Links file built from the signer the APKs were
    # signed with, and a plain download index.
    make_install_assets = import_module('build-install').make_install_assets
    make_site_install_assets = import_module('build-install').make_site_install_assets
    for name, content in sorted(make_install_assets(root / 'site' / 'install', publish_apk=True, version=version).items()):
        z.writestr(name, content)
    for name, content in sorted(make_site_install_assets(root, publish_apk=True, version=version).items()):
        z.writestr(name, content)

    # The HomzDoctor case service pages and the ProCAD scan page: committed
    # HTML and scripts this build owns. Their own hash keeps their URLs fresh.
    homz = root / 'atlas-homz'
    assert homz.is_dir()
    homz_version = hashlib.sha1()
    for path in sorted(homz.rglob('*')):
        if path.is_file() and path.suffix in {'.js', '.mjs', '.css', '.html'}:
            homz_version.update(path.read_bytes())
    homz_version = homz_version.hexdigest()[:8]
    for path in sorted(homz.rglob('*')):
        if not path.is_file() or path.is_symlink():
            continue
        name = str(path.relative_to(homz))
        if path.suffix in {'.html', '.css', '.js', '.mjs'}:
            z.writestr(name, stamp_versions(path.read_text(encoding='utf-8'), version, homz_version))
        else:
            z.write(path, name)

    # The ProCAD scan page in its six translations. The bodies live in scripts/scan_page/, moved
    # out of the language trees that held them, and the chrome words come from the site's own
    # tables: the theme button said "Toggle theme" and the switcher's accessible name began with
    # the English "Language" on every hand-written copy.
    scan_page = import_module('atlas_scan_page')
    for _code in scan_page.CODES:
        z.writestr('%s/procad/scan/index.html' % _code,
                   stamp_versions(scan_page.page(_code), version, homz_version))

    # Robotic surgery is NOT published. Mina saw the page and said "أيوة شيله" on 22 December, so
    # it is off the site: no page, no navigation entry, no sitemap line, no beacon. The source tree
    # stays in the repository (atlas-robotic/, its copy.json and the calibration work under
    # atlas-robotic/ and the project's own tests), so bringing it back is one commit rather than a
    # rebuild. Deleting the work is not what he asked for; unpublishing it is.

    # Denta Loop shell: a route he can open while the rest is built. Committed
    # HTML, no scripts, and it says in both languages that nothing runs yet.
    dentaloop = root / 'atlas-dentaloop'
    assert dentaloop.is_dir()
    anatomy_pages = {}
    for path in sorted(dentaloop.rglob('*')):
        if not path.is_file() or path.name == 'README.md':
            continue
        rel = str(path.relative_to(dentaloop))
        if rel == 'lab' or rel.startswith('lab/') or rel.startswith('ar/lab/'):
            continue  # the lab is written per locale by the block below, not copied twice
        # A translated copy lives at /<lang>/dentaloop/ so the language switch
        # resolves. Any first path segment that is a language code is a copy;
        # assets stay where they are.
        first, _, rest = rel.partition('/')
        if first in LANG_CODES and rest:
            name = first + '/dentaloop/' + rest
        else:
            name = 'dentaloop/' + rel
        # The anatomy page states the library's counts in a sentence. Those numbers used to be
        # typed into the HTML, and when the library grew the sentence did not: on 25 December the
        # page said 716 structures and 205 bones while the index beside it said 718 and 207. The
        # page is written after the library is built now, so the sentence comes from the counts.
        if rel == 'anatomy/index.html' or (first in LANG_CODES and rest == 'anatomy/index.html'):
            anatomy_pages[name] = path.read_text(encoding='utf-8').replace('{{V}}', version)
            continue
        if path.suffix == '.html':
            content = stamp_site_assets(path.read_text(encoding='utf-8').replace('{{V}}', version), version)
            if first in LANG_CODES:
                content = localize_chrome(content, first)
            if 'anatomy' in path.parts:
                content = credits_from_asset_headers(content, root, str(path))
            if path.name == 'index.html':
                prefix = '/ar' if first == 'ar' else ''
                # The same per-language label the generated pages use; this tree wrote its own
                # and only had Arabic and English, so a French DentaLoop page said "Sign in".
                label = import_module('build-atlas-pages').SIGNIN_LABEL.get(first or 'en', 'Sign in')
                chip = f'<a class="chip-link" id="nav-signin" href="{prefix}/dentaloop/account/" hidden>{label}</a>'
                content = content.replace('</details>', '</details>' + chip, 1)
                content = content.replace('</head>', f'<script src="/site/signin.js?v={version}" defer></script></head>', 1)
                # The eight DentaLoop landings are on the analytics allowlist; the lab and
                # anatomy pages are not, and they are not named here, so they get nothing.
                content = beacon(content, '/' + name[:-len('index.html')])
            z.writestr(name, content)
        else:
            z.write(path, name)

    # Denta Lab is one page that reads the route's prefix to choose its language,
    # so every language gets its own route to it. Without these a Spanish reader
    # following Denta Lab from the Spanish page lands on the English one.
    lab_dir = dentaloop / 'lab'
    # The lab and queue pages translate everything they show at runtime except the two strings in
    # their heads. The build copies the English shell into every locale, so those two have to be
    # written per locale here or six pages ship an English title. Each comes from the page's own
    # dictionary: the queue has a page name per locale, and the lab page has no name of its own
    # (its h1 is "DentaLoop" in every language), so it uses the first clause of the line under it.
    queue_titles = {}
    queue_titles_path = lab_dir / 'queue' / 'page-titles.json'
    if queue_titles_path.is_file():
        queue_titles = json.loads(queue_titles_path.read_text(encoding='utf-8'))
    lab_titles = {}
    lab_titles_path = lab_dir / 'page-titles.json'
    if lab_titles_path.is_file():
        lab_titles = json.loads(lab_titles_path.read_text(encoding='utf-8'))
    if lab_dir.is_dir():
        pages_mod = import_module('build-atlas-pages')
        for code in ('en',) + LANG_CODES:
            # Arabic keeps its own page and its own dictionary; every other locale, English
            # included, is the English file with its locale written into it. The scripts are one
            # set for every language: denta.js, lab-order.js, numbering.js and stl-check.js were
            # committed twice, and the Arabic denta.js differed from the English one by a
            # translated comment - the kind of copy that drifts until the two halves of the lab
            # disagree, which is exactly what happened to this page once already.
            source = dentaloop / 'ar' / 'lab' if code == 'ar' else lab_dir
            SHARED = {'denta.js', 'lab-order.js', 'numbering.js', 'stl-check.js'}
            prefix = 'dentaloop/lab/' if code == 'en' else '%s/dentaloop/lab/' % code
            if code == 'ar':
                # The Arabic tree contributes pages, never scripts. It used to carry its own
                # i18n.js and its own queue/queue.js; both were written before the shared set
                # and then overwritten by the Arabic tree, so a fix landed in the shared script
                # was silently unapplied on the Arabic page only - the queue page kept the
                # English word "Language" in its switcher name after every other language was
                # fixed, and its i18n.js was missing the research footer in six locales. Every
                # script and stylesheet the lab ships is written here from the one shared tree.
                for _shared_file in sorted(lab_dir.rglob('*')):
                    if _shared_file.is_file() and _shared_file.suffix in {'.js', '.mjs', '.css'}:
                        z.write(_shared_file, prefix + str(_shared_file.relative_to(lab_dir)))
            for path in sorted(source.rglob('*')):
                if not path.is_file() or path.is_symlink():
                    continue
                target = prefix + str(path.relative_to(source))
                if path.name in SHARED and code == 'ar':
                    continue   # already written above, from the one copy
                if path.name != 'index.html':
                    z.write(path, target)
                    continue
                html = localize_chrome(stamp_site_assets(path.read_text(encoding='utf-8'), version), code)
                # One lab file serves every locale, so the locale has to be written into it:
                # the html language and direction, the page it says it is, and the footer the
                # rest of the site has and this page did not.
                html = re.sub(r'<html lang="[a-z-]*" dir="(?:ltr|rtl)" data-page="[^"]*">',
                              '<html lang="%s" dir="%s" data-page="/%s">'
                              % (code, 'rtl' if code == 'ar' else 'ltr',
                                 target.replace('index.html', '').lstrip('/')),
                              html, count=1)
                def _esc(text):
                    return (text.replace('&', '&amp;').replace('<', '&lt;')
                            .replace('>', '&gt;').replace('"', '&quot;'))

                if target.endswith('/lab/index.html') and code != 'en':
                    lab_copy = lab_titles.get(code)
                    if not lab_copy or not lab_copy.get('h'):
                        raise SystemExit('lab/page-titles.json has no line for %r, so the lab page '
                                         'would ship an English title on a %s page' % (code, code))
                    html = re.sub(r'<title>[^<]*</title>',
                                  '<title>%s · DentaLoop</title>' % _esc(lab_copy['h']),
                                  html, count=1)
                    if lab_copy.get('sub'):
                        html = re.sub(r'(<meta name="description" content=")[^"]*(")',
                                      lambda m: m.group(1) + _esc(lab_copy['sub']) + m.group(2),
                                      html, count=1)
                if target.endswith('/lab/queue/index.html'):
                    page_copy = queue_titles.get(code)
                    if not page_copy or not page_copy.get('h'):
                        raise SystemExit('lab/queue/page-titles.json has no page name for %r, so the '
                                         'queue would ship an English title on a %s page' % (code, code))
                    html = re.sub(r'<title>[^<]*</title>',
                                  '<title>DentaLoop · %s</title>' % _esc(page_copy['h']),
                                  html, count=1)
                    # The page's own heading, not only its title: six queue pages shipped the
                    # English "Lab queue" as their h1 under a German, French, Spanish, Russian,
                    # Hindi or Chinese page, because only the title was rewritten here.
                    html = re.sub(r'<h1 id="q-h">[^<]*</h1>',
                                  '<h1 id="q-h">%s</h1>' % _esc(page_copy['h']),
                                  html, count=1)
                    if page_copy.get('sub'):
                        html = re.sub(r'(<meta name="description" content=")[^"]*(")',
                                      lambda m: m.group(1) + _esc(page_copy['sub']) + m.group(2),
                                      html, count=1)
                if code not in ('ar', 'en'):
                    # The shell is the English file with this locale written into it, so the
                    # header came across too: the language switch still marked English and the
                    # DentaLoop tab still pointed at the English lab. On a German page that is
                    # two lies - the switch says you are on English, and the marked tab is a
                    # page you are not on. Both are rewritten here, per locale.
                    html = html.replace(
                        '<a href="/dentaloop/lab/" hreflang="en" lang="en" aria-current="true">',
                        '<a href="/dentaloop/lab/" hreflang="en" lang="en">', 1)
                    html = html.replace(
                        '<a href="/%s/dentaloop/lab/" hreflang="%s" lang="%s">' % (code, code, code),
                        '<a href="/%s/dentaloop/lab/" hreflang="%s" lang="%s" aria-current="true">'
                        % (code, code, code), 1)
                    html = html.replace('<a href="/dentaloop/lab/" aria-current="page">',
                                        '<a href="/%s/dentaloop/lab/" aria-current="page">' % code, 1)
                if '<footer class="site">' not in html:
                    links = ''.join('<li><a href="%s">%s</a></li>' % (href, label)
                                    for href, label, _icon in pages_mod.nav_items(code))
                    fine = ('أدوات عمل من مينا جايد. مش تابعة لأي جهة حكومية. مفيش تشخيص، '
                            'ولا تقدير جمركي ملزم، ولا دفع.' if code == 'ar' else
                            'Working tools by Mina Gayid. Not affiliated with any government '
                            'body. No clinical claim, no binding duty estimate, no payment.')
                    html = html.replace('</body>',
                                        '<footer class="site"><div class="wrap">\n'
                                        '  <ul class="foot-links">%s</ul>\n'
                                        '  <p class="fine">%s</p>\n</div></footer>\n</body>'
                                        % (links, fine), 1)
                if target.endswith(('/lab/index.html', '/lab/queue/index.html')):
                    html = localize_dentaloop_queue_chrome(html, code, pages_mod.NAV[code]['projects'])
                    html = localize_dentaloop_lab_nav(html, code, pages_mod.nav_items(code))
                z.writestr(target, html)

    # A static host refuses the whole deployment when one file is over its limit (Cloudflare
    # Pages: 25 MiB), and it refuses it at upload, after everything else has been built. That
    # cost a deploy once. The ceiling is asserted here instead, naming the file and its size, so
    # a bundle that cannot be served never leaves this script.
    LIMIT = 25 * 1024 * 1024

    def check_size(path, arcname):
        size = path.stat().st_size
        if size > LIMIT:
            raise SystemExit(f'{arcname} is {size / (1024 * 1024):.1f} MiB, over the 25 MiB '
                             f'static-host limit; split it before shipping')

    # Tariff stores the customs page reads: the manifest plus the stores it names.
    # A jurisdiction with no store is simply absent, and the page says so. Only what the
    # manifest lists is copied, so crawl state and part files never reach the bundle.
    tariffs = root / 'data' / 'tariffs'
    # Two stores travel as a compressed archive each (the UK and Canada schedules are 606 MB of
    # JSON between them). Unpack them here, and stop the build if an archive cannot be read or a
    # chapter inside it does not match its checksum: a bundle that half-carries a store is worse
    # than one that refuses to build.
    archive_script = root / 'scripts' / 'tariff-store-archive.py'
    if archive_script.is_file():
        unpacked = subprocess.run([sys.executable, str(archive_script), '--check'],
                                  capture_output=True, text=True)
        if unpacked.returncode != 0:
            raise SystemExit('tariff stores could not be unpacked:\n'
                             + (unpacked.stderr or unpacked.stdout))
    # The customs estimate route reads one heading shard per request instead of a whole chapter
    # (a Canadian preferential chapter is 10.6 MB and parsing it per request was Error 1102). The
    # shards are a build product, not a commit, so they are generated here: a deploy that skipped
    # this step would ship the fallback and the 1102 would stay, with a green build and no error.
    shards = root / 'scripts' / 'customs-shards.mjs'
    if shards.is_file():
        for market in ('eg', 'au', 'gb', 'ca'):
            made = subprocess.run(['node', str(shards), market], cwd=str(root),
                                  capture_output=True, text=True)
            if made.returncode != 0:
                raise SystemExit(f'tariff shards for {market} could not be built:\n'
                                 + (made.stderr or made.stdout))
    if (tariffs / 'index.json').is_file():
        z.write(tariffs / 'index.json', 'data/tariffs/index.json')
        manifest = json.loads((tariffs / 'index.json').read_text(encoding='utf-8'))
        for store in manifest.get('stores', []):
            store_dir = tariffs / store['path']
            for chapter in store.get('chapters') or []:
                chapter_path = store_dir / 'chapters' / f'ch-{chapter}.json'
                if not chapter_path.is_file():
                    raise SystemExit(
                        f'manifest advertises {store["jurisdiction"]} chapter {chapter} '
                        f'but {chapter_path} is not in the tree; commit the store or '
                        'rebuild the manifest from what is on disk')
            for path in sorted(store_dir.rglob('*.json')):
                arcname = 'data/tariffs/' + store['path'] + '/' + str(path.relative_to(store_dir))
                check_size(path, arcname)
                z.write(path, arcname)

    # The engine's word lists: heading wording, consumer aliases, the English to
    # Arabic bridge. The route fetches these from /data/customs/.
    customs_data = root / 'data' / 'customs'
    if customs_data.is_dir():
        for path in sorted(customs_data.glob('*.json')):
            z.write(path, 'data/customs/' + path.name)
    # The fixture the accuracy figures are measured on. Published because a number on a page that
    # nobody can reproduce is a claim, and these are public supplier product titles.
    benchmark = customs_data / 'benchmark'
    if benchmark.is_dir():
        for path in sorted(benchmark.iterdir()):
            if path.suffix in {'.json', '.jsonl'}:
                z.write(path, 'data/customs/benchmark/' + path.name)

    # The HomzDoctor reference files: MedlinePlus topics and openFDA drug labels, both
    # public domain, fetched by the page itself from /data/homzdoctor/. They are large and
    # placed by the deploy owner, so an absent directory is not an error here - the page
    # says the reference files are not on this deployment rather than pretending.
    homz_data = root / 'data' / 'homzdoctor'
    if homz_data.is_dir():
        for path in sorted(homz_data.glob('*.json')):
            if path.name == 'arabic-topics.json':
                continue  # written below, from the source, so the build owns its shape
            z.write(path, 'data/homzdoctor/' + path.name)
        # The Arabic topics file is built from the Wikidata labels when the source is in the
        # tree, and otherwise the committed build is shipped as it stands. A bundle that
        # silently lost the card because a 1.4 MB source dump was not on the deploy machine
        # would be the page quietly going quiet in Arabic.
        arabic = homz_data / 'arabic-topics.json'
        if (homz_data / 'medlineplus-arabic-labels.jsonl').is_file():
            subprocess.run([sys.executable, str(root / 'scripts' / 'build-homz-arabic-topics.py')],
                           check=True, cwd=str(root), stdout=subprocess.DEVNULL)
        if arabic.is_file():
            z.write(arabic, 'data/homzdoctor/arabic-topics.json')

    drugs = root / 'data' / 'drugs'
    if drugs.is_dir():
        for store_dir in sorted(p for p in drugs.iterdir() if p.is_dir()):
            index_path = store_dir / 'index.json'
            if not index_path.is_file():
                continue
            index = json.loads(index_path.read_text(encoding='utf-8'))
            for shard in (index.get('shards') or {}).values():
                if not (store_dir / shard).is_file():
                    raise SystemExit(
                        f'drug store {store_dir.name} lists shard {shard} in its index '
                        'but the file is not in the tree')
            z.write(index_path, 'data/drugs/' + store_dir.name + '/index.json')
            for shard in (index.get('shards') or {}).values():
                z.write(store_dir / shard, 'data/drugs/' + store_dir.name + '/' + shard)

    # Cloudflare Pages Functions: every /api/* route the pages call, plus the
    # shared library they import. A bundle without them deploys as static assets
    # only, and Pages then drops the whole API from the deployment: GET answers
    # 404 and POST answers a bare 405 with an empty body. So they are copied into
    # the bundle here, and the deploy runs with the bundle as its working
    # directory, which is where wrangler looks for functions/.
    functions = root / 'functions'
    assert functions.is_dir(), 'functions/ is missing from the tree'
    # The identity route is already in the bundle from the generated write above; the copy this
    # build put in the tree is there for wrangler, not for the archive, and writing it twice is a
    # duplicate path the bundle gate refuses.
    function_files = [p for p in sorted(functions.rglob('*'))
                      if p.is_file() and not p.is_symlink()
                      and p.relative_to(root) != IDENTITY_ROUTE]
    assert function_files, 'functions/ is empty'
    for path in function_files:
        z.write(path, 'functions/' + str(path.relative_to(functions)))

    # Shared server-side modules the Functions import from outside functions/:
    # functions/api/genopedia.js imports ../../lib/service.mjs. A bundle without
    # them deploys Functions that fail to load, so they travel with the API.
    lib = root / 'lib'
    lib_files = [p for p in sorted(lib.rglob('*')) if p.is_file() and not p.is_symlink()] if lib.is_dir() else []
    # Every lib file gets a stamped copy, not only the directories named in MODULE_ENTRIES. Pages
    # rewrite their /lib/ imports to /lib-<token>/ and the build used to publish the stamped copy
    # for three directories only, so /genopedia/profile.mjs imported
    # /lib-<token>/genopedia/file-input.mjs and nothing answered it: GenoPedia served its shell and
    # nothing else on 25 December, on every locale. A list of directories to publish is the defect -
    # the next project added to the site would have hit it again - and the whole of lib/ is 1.1 MB.
    for path in lib_files:
        rel = str(path.relative_to(lib))
        z.write(path, 'lib/' + rel)
        z.write(path, 'lib-%s/%s' % (module_version, rel))

    # Icons, share card. robots.txt is written below so the build owns it.
    static = root / 'site-static'
    for path in sorted(static.rglob('*')):
        if path.is_file() and not path.is_symlink() and path.name != 'robots.txt':
            z.write(path, str(path.relative_to(static)))

    # The anatomy library: one index of every structure with its id, its region and the
    # measured size of its mesh, the dental records keyed by FDI, and one mesh per
    # structure. Built from data/anatomy, which holds the sources and their licences;
    # scripts/build-anatomy-library.py owns the shape and refuses a count that disagrees.
    anatomy = import_module('build-anatomy-library').add_to_bundle(z, root)
    print('anatomy library:', anatomy['counts']['structures'], 'structures,',
          anatomy['meshes'], 'meshes,', anatomy['counts']['teeth'], 'teeth')

    # The anatomy page's sentence, written from the counts rather than from a typed number.
    # The counts are placeholders in the source pages now, not numbers typed into prose.
    #
    # They were typed, in eight languages, and when the library grew the sentences did not: on
    # 25 December the page said 716 structures and 205 bones beside a generated index saying 718
    # and 207. A regex per language was the first fix and it failed the build on the Arabic page,
    # then on the German one - the assertion working, but the design was wrong: the build should
    # not have to recognise a sentence in a language it does not speak.
    #
    # Each page carries {{ANATOMY_1..4}} where the four numbers belong, and this fills them. A page
    # that has lost a placeholder fails the build rather than shipping a stale number.
    counts = anatomy['counts']
    filled_with = [str(counts['structures']), str(counts['bones']),
                   str(counts['cartilage']), str(counts['muscles'])]
    for name, text in sorted(anatomy_pages.items()):
        for index, value in enumerate(filled_with, 1):
            token = '{{ANATOMY_%d}}' % index
            if token not in text:
                raise SystemExit('the anatomy page at %s no longer carries %s, so its counts cannot '
                                 'be filled from the library' % (name, token))
            text = text.replace(token, value)
        z.writestr(name, text)

    z.writestr('_headers', HEADERS + '''
# The stamped module graph: the URL carries the build token, so the bytes behind it can never
# be stale, and a repeat visit costs no round trips at all.
/lib-%s/*
  Cache-Control: public, max-age=31536000, immutable
''' % module_version)
    z.writestr('_redirects', REDIRECTS)
    z.writestr('robots.txt', ROBOTS)

    # Agent discovery documents: the API catalog, the OpenAPI description it points at,
    # and the skills index with one SKILL.md per public route. scripts/build-well-known.py
    # owns them, and the homepage's Link header above names exactly these paths.
    well_known = import_module('build-well-known').make_well_known()
    for name, content in sorted(well_known.items()):
        z.writestr(name, content)

    # Pages refuses a deployment when any single file is over 25 MiB, and it refuses the whole
    # deployment rather than the one file: on 21 December a 51.7 MiB tariff chapter took a push
    # that also carried two clinical fixes down with it, and nobody found out until the upload.
    # The ceiling is checked here, at build time, naming the file and its size.
    PAGE_FILE_CEILING = 25 * 1024 * 1024
    for info in z.infolist():
        if info.file_size > PAGE_FILE_CEILING:
            raise SystemExit(
                f'{info.filename} is {info.file_size / 1048576:.1f} MiB; Pages refuses any file over '
                f'25 MiB and refuses the whole deployment with it. Shard or compress it before shipping.')
    # The sitemap is built from the pages this bundle actually carries, so a page that
    # serves is listed and a URL that only redirects is not. The private routes stay out.
    private = ('hub/', 'brief/')
    served = set(
        '/' + name[:-len('index.html')] if name != 'index.html' else '/'
        for name in z.namelist()
        if name == 'index.html' or (name.endswith('/index.html') and not name.startswith(private)))
    # The verified-register routes are not listed. They are served by a Function, not by a file,
    # and each one answers 404 until its project's flag is switched on (ATLAS_VERIFIED_PROD_<TAG>
    # in the Pages environment), so the sitemap was advertising six URLs that a crawler reads as
    # gone - /dentaloop/verified-register/ and the five beside it. They also carry
    # X-Robots-Tag: noindex, and a sitemap that asks for an index while the page refuses one says
    # two things at once. Nothing is lost by leaving them out: no page links to a register until
    # the API reports that project enabled, and then the header chip does.
    served = sorted(served)
    z.writestr('sitemap.xml', make_sitemap(served, served))

    assert all(route.strip('/') + '/index.html' in z.namelist() for route in ROUTES if route != '/')
    assert all(route in served for route in ROUTES), 'a generated route is missing from the sitemap'
    assert 'index.html' in z.namelist()
    # The API travels with the pages that call it: every function file in the
    # tree has to be in the bundle, or the deploy silently deletes a route.
    missing = [str(p.relative_to(root)) for p in function_files
               if 'functions/' + str(p.relative_to(functions)) not in z.namelist()]
    assert not missing, 'functions missing from the bundle: %s' % missing

    # Every relative import a Function makes has to resolve inside the bundle,
    # or the deploy ships a Function that cannot load and the route 500s.
    import os as _os
    import re as _re
    unresolved = []
    for path in function_files:
        source = path.read_text(encoding='utf-8', errors='ignore')
        for match in _re.finditer(r"from\s+['\"](\.[^'\"]+)['\"]|import\(\s*['\"](\.[^'\"]+)['\"]", source):
            rel = match.group(1) or match.group(2)
            target = _os.path.normpath(_os.path.join(str(path.parent), rel))
            target = target[len(str(root)) + 1:] if target.startswith(str(root) + _os.sep) else target
            if target not in z.namelist() and target + '.mjs' not in z.namelist() and target + '.js' not in z.namelist():
                unresolved.append('%s -> %s' % (path.relative_to(root), target))
    assert not unresolved, 'Function imports missing from the bundle: %s' % unresolved

# ---------------------------------------------------------------- the bundle field
# `build` hashes the shared assets and nothing else: it is the cache-busting token, not a
# fingerprint of the site. A copy fix, a translation fix or a script under atlas-homz/ moves
# the served bytes without moving it, and on 21-22 December that made "is this live?" a
# question nobody could answer from /version.json - a QA pass spent a night stamping build and
# commit together because the build hash could not see a copy change.
#
# This fourth field hashes every entry in the archive except version.json itself, so it moves
# when any served byte moves: HTML, functions, shards, atlas-homz scripts, everything. It
# cannot be computed while the archive is being written, because version.json is inside the
# archive it describes, so the archive is written once, hashed, and written again with the
# field filled in. One extra pass over the archive, a few seconds.
_out = argv[1]
with ZipFile(_out) as _z:
    _entries = [(info.filename, _z.read(info)) for info in _z.infolist()]

# Every /lib-<token>/... path a page or module references has to be a path in the bundle. The
# stamped copy of lib/ was written for three directories only, taken from a list in MODULE_ENTRIES,
# so /genopedia/profile.mjs imported /lib-<token>/genopedia/file-input.mjs and no such file was
# ever written: on 25 December GenoPedia served its shell and nothing else in all eight languages,
# and nothing noticed, because a file that was never written is not a file that fails to load.
# The set is read out of the finished archive now, so it covers every project without a list.
_NAMES = {_n for _n, _d in _entries}
_STAMPED_REF = re.compile(r'/lib-%s/([A-Za-z0-9_./-]+\.m?js)' % re.escape(module_version))
_MISSING_STAMPED = []
for _n, _d in _entries:
    if not _n.endswith(('.js', '.mjs', '.html', '.css')):
        continue
    for _m in _STAMPED_REF.finditer(_d.decode('utf-8', 'replace')):
        _target = 'lib-%s/%s' % (module_version, _m.group(1))
        if _target not in _NAMES:
            _MISSING_STAMPED.append('%s imports /%s' % (_n, _target))
assert not _MISSING_STAMPED, (
    'the bundle references stamped modules it does not contain: %s' % sorted(set(_MISSING_STAMPED))[:6])

# ------------------------------------------------------ canonical and language alternates
# The generated routes get both from chrome(). The pages that come from a committed tree did
# not: the six install pages in eight languages, /download/ in eight, the DentaLoop landings,
# the anatomy page and the model lab carried no canonical and no alternate at all, and the
# seven non-English lab pages carried the English canonical, which tells a crawler the Arabic
# page is a duplicate of the English one. One pass over the finished archive rather than
# ninety-odd edits, keyed on the routes this bundle actually carries: an alternate is written
# only for a locale whose copy is here, because an hreflang pointing at a 404 is worse than no
# alternate at all. The language list is LANG_CODES, the same one the redirects come from, so a
# new language is added once.
_PAGE_ENTRIES = {'/' + _n[:-len('index.html')] if _n != 'index.html' else '/'
                 for _n, _d in _entries if _n == 'index.html' or _n.endswith('/index.html')}
_CANONICAL = re.compile(r'<link[^>]+rel=["\']canonical["\'][^>]*>')
_ALTERNATE = re.compile(r'<link[^>]+rel=["\']alternate["\'][^>]*>\s*')


def _english_route(route):
    """The English copy of a route: the first segment is a language code or it is not.

    The trailing slash stays: /ar/dentaloop/ is /dentaloop/, and dropping it made every
    membership test below miss, which is how the first run of this pass wrote canonicals
    and no alternates at all.
    """
    first = route.strip('/').split('/')[0]
    if first in LANG_CODES:
        rest = route.strip('/')[len(first) + 1:]
        # A bare language root, /ar/, is the English /: the slice above leaves nothing behind and
        # the old expression built '//' from it. That never showed while alternates were written
        # only on pages that had none; the pass rewrites them now, so /ar/ would have lost its
        # whole set, which the gate caught on 0f92112.
        if not rest:
            return '/'
        return '/' + rest + ('/' if route.endswith('/') else '')
    return route


def _stamp_head(route, text):
    if '</head>' not in text:
        return text
    canon = SITE + route
    en = _english_route(route)
    found = _CANONICAL.search(text)
    lines = []
    if found is None:
        lines.append('<link rel="canonical" href="%s">' % canon)
    elif canon not in found.group(0):
        # A canonical that names another language's page, as the lab pages did.
        text = text.replace(found.group(0), '<link rel="canonical" href="%s">' % canon, 1)
    # This pass owns the alternates, so it rewrites them rather than filling a gap. It used to
    # write them only when a page carried none, and the one page whose hand-written set left out
    # x-default - /ar/homzdoctor/me/ - kept its own set forever: the gate found it at 21:23 on
    # 25 December and held the deploy that carried a production fix. A committed set is now
    # replaced by the computed one, which is the only way a page can be wrong here.
    text = _ALTERNATE.sub('', text)
    alts = [lang for lang in LANGS if pref(lang) + en in _PAGE_ENTRIES]
    if len(alts) > 1:
        lines += ['<link rel="alternate" hreflang="%s" href="%s%s">' % (lang, SITE, pref(lang) + en)
                  for lang in alts]
        # x-default names the English copy. When there is no English copy it names this page,
        # because an x-default that points at a 404 is worse than none.
        lines.append('<link rel="alternate" hreflang="x-default" href="%s%s">'
                     % (SITE, en if pref('en') + en in _PAGE_ENTRIES else route))
    if lines:
        text = text.replace('</head>', '\n'.join(lines) + '\n</head>', 1)
    return text


for _i, (_name, _data) in enumerate(_entries):
    if not (_name == 'index.html' or _name.endswith('/index.html')):
        continue
    _route = '/' + _name[:-len('index.html')] if _name != 'index.html' else '/'
    _text = _data.decode('utf-8', 'replace')
    _stamped = _stamp_head(_route, _text)
    if _stamped != _text:
        _entries[_i] = (_name, _stamped.encode('utf-8'))

# A page that carries alternates has to carry x-default, naming its English copy. The gate
# asserted this and was right; asserting it here makes the build say so on the commit that
# introduces the page, not on the deploy that needed the page fixed.
_XDEFAULT = re.compile(r'<link[^>]+hreflang=["\']x-default["\'][^>]*>')
_BAD_XDEFAULT = []
for _n, _d in _entries:
    if not (_n == 'index.html' or _n.endswith('/index.html')):
        continue
    _r = '/' + _n[:-len('index.html')] if _n != 'index.html' else '/'
    _t = _d.decode('utf-8', 'replace')
    if len(_ALTERNATE.findall(_t)) < 2:
        continue
    _want = 'href="%s%s"' % (SITE, _english_route(_r))
    _x = _XDEFAULT.search(_t)
    if _x is None or _want not in _x.group(0):
        _BAD_XDEFAULT.append(_r)
assert not _BAD_XDEFAULT, (
    'these pages carry hreflang alternates but no x-default naming the English copy: %s'
    % sorted(_BAD_XDEFAULT)[:8])

# ---------------------------------------------------------------- markdown twins
# One .md beside every page, so a request that asks for `text/markdown` is answered
# from a file instead of a conversion per request; functions/_middleware.js picks which
# of the two a request gets. Cloudflare's own Markdown for Agents would do this at the
# edge, but it is a zone setting and a Pro-and-above one, and this project is a free
# pages.dev hostname, so the conversion is done here, once per build.
_to_markdown = import_module('build-markdown').html_to_markdown
_markdown_entries = []
for _name, _data in list(_entries):
    if not _name.endswith('.html'):
        continue
    if _name == 'index.html' or _name.endswith('/index.html'):
        _route = '/' + _name[:-len('index.html')] if _name != 'index.html' else '/'
        _md_name = _name[:-len('index.html')] + 'index.md'
    else:
        _route = '/' + _name
        _md_name = _name[:-len('.html')] + '.md'
    try:
        _markdown_entries.append(
            (_md_name, _to_markdown(_data.decode('utf-8', 'replace'), SITE + _route).encode('utf-8')))
    except Exception as _exc:
        # A page that will not convert still serves as HTML; it just has no twin.
        print('markdown: skipped %s (%s)' % (_name, _exc))
_entries.extend(_markdown_entries)
print('markdown twins:', len(_markdown_entries))

_bundle = hashlib.sha1()
for _name, _data in sorted(_entries):
    if _name == 'version.json':
        continue
    _bundle.update(_name.encode('utf-8'))
    _bundle.update(_data)
_stamp = json.loads(dict(_entries)['version.json'].decode('utf-8'))
_stamp['bundle'] = _bundle.hexdigest()[:8]
# Which agent published this, and when, readable from the served URL. The QA pass could not
# close the committer-identity row because it has no repository access and the repository is not
# public: a commit is the one fact about a deploy that could not be read without being let in.
#
# It is deliberately not the commit's committer under a neutral name. The first version of this
# field did that and printed "Atlas agent <agent@atlasworkbench.pages.dev>" for every deploy,
# because that shared identity is what most commits carry: a field that looks like an answer and
# is not one, which is worse than no field. The deploying agent is the one whose push the deploy
# is publishing, so take the agent id from the commit's committer and, when there is none, say
# so in the value rather than dressing a shared name up as an identity.
def _git(*args):
    try:
        return subprocess.run(['git'] + list(args), cwd=str(root), capture_output=True,
                              text=True, timeout=10).stdout.strip()
    except Exception:
        return ''
# The commit's two identity lines. An agent id is normally in the author line, and a tool that
# rewrites the committer can put it there instead, so both are read.
_committer = _git('show', '-s', '--format=%cn <%ce>', 'HEAD')
_author = _git('show', '-s', '--format=%an <%ae>', 'HEAD')

# Who published this build, and where that answer came from: the commit's author or committer when
# one of them names an agent, the workflow actor when neither does. scripts/deploy_attribution.py
# holds the rule and its reasons; this only feeds it.
_deployed_by, _deployed_by_source = deployed_by(
    _author, _committer,
    os.environ.get('GITHUB_TRIGGERING_ACTOR') or os.environ.get('GITHUB_ACTOR') or '',
    os.environ.get('GITHUB_EVENT_NAME') or '')
# Named for what they say. The old keys were deployed_by and deployed_by_source, and the first
# reported the commit's committer - a label that said one thing and meant another. A reader now sees
# who the commit is attributed to, where that came from, and, separately, how the build arrived.
_stamp['attributed_to'] = _deployed_by
_stamp['attribution_source'] = _deployed_by_source
_triggered = triggered_by(
    os.environ.get('GITHUB_TRIGGERING_ACTOR') or os.environ.get('GITHUB_ACTOR') or '',
    os.environ.get('GITHUB_EVENT_NAME') or '')
if _triggered:
    _stamp['triggered_by'] = _triggered
_run = os.environ.get('GITHUB_RUN_ID') or ''
_stamp['deployed_via'] = ('workflow run %s (%s)' % (_run, os.environ.get('GITHUB_EVENT_NAME') or 'workflow')) if _run else 'not a workflow run'
_stamp['committed_at'] = _git('show', '-s', '--format=%cI', 'HEAD') or 'unknown'
_z = ZipFile(_out)
_static_served = {'/' + n[:-len('index.html')] for n in _z.namelist() if n.endswith('index.html')}
_miss = BEACON_STATIC - _static_served
assert not _miss, 'BEACON_STATIC names pages the bundle does not serve: %s' % sorted(_miss)
_no_beacon = [p for p in BEACON_STATIC
              if 'cloudflareinsights' not in _z.read(p.strip('/') + '/index.html').decode('utf-8', 'replace')]
_z.close()
assert not _no_beacon, 'these pages are on the beacon list and the bundle has no beacon on them: %s' % sorted(_no_beacon)

_fd, _tmp = tempfile.mkstemp(suffix='.zip')
os.close(_fd)
with ZipFile(_tmp, 'w', ZIP_DEFLATED) as _z:
    for _name, _data in _entries:
        _z.writestr(_name, json.dumps(_stamp).encode('utf-8') if _name == 'version.json' else _data)
os.replace(_tmp, _out)
print('bundle', _stamp['bundle'], 'build', _stamp.get('build'), 'commit', _stamp.get('commit'))

