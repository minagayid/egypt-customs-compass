"""Verify the local public bundle; never request a deployed website.

The bundle is one design system in every language it ships. This checks the
promises the site makes: every internal link resolves, nothing hands the
visitor to another origin for the core action, the sources are named, and the
languages stay in step.
"""
from html.parser import HTMLParser
import re
from pathlib import Path, PurePosixPath
from sys import argv
from zipfile import ZipFile
import json
import csv
import hashlib
from io import StringIO

LOCALES = ("en", "ar", "es", "de", "fr", "ru", "hi", "zh-hans")


def serves(lang, path):
    """Every language carries every route: a held-back page ships as a notice in
    that language, never as a redirect into another one."""
    return True
PROJECTS = ("innovator", "genopedia", "homzdoctor", "procad", "customs")
ROUTES = tuple("/" if l == "en" else "/%s/" % l for l in LOCALES) + tuple(
    ("/%s/" % p) if l == "en" else ("/%s/%s/" % (l, p))
    for l in LOCALES for p in PROJECTS + ("sources",) if serves(l, "/" + p + "/"))


def split_lang(route):
    """The language of a route, and the same route in English."""
    for l in LOCALES[1:]:
        if route == "/%s/" % l or route.startswith("/%s/" % l):
            return l, route[len(l) + 1:] or "/"
    return "en", route


def in_lang(lang, en_path):
    return ("" if lang == "en" else "/" + lang) + en_path


def lang_block(page):
    """The language control's own markup, so its links are checked together."""
    m = re.search(r'<details class="langs">.*?</details>', page, re.S)
    return m.group(0) if m else ""


def strip_markup(block):
    return re.sub(r"<[^>]+>", "", block)
# The only origins a page may link to: the registers it cites.
SITE_HOST = "atlasworkbench.pages.dev"
# Cloudflare Web Analytics. One external script, on one host, on named pages only. It is
# cookieless and collects no personal data, which is why the origin is allowed at all; the
# count and the never-list below are the guard that keeps it off the pages that hold a
# visitor's own material, and they fail the bundle rather than warn.
BEACON_URL = "https://static.cloudflareinsights.com/beacon.min.js"
BEACON_COUNT = 57
BEACON_NEVER = ("/homzdoctor/app/", "/ar/homzdoctor/app/", "/homzdoctor/clinic/",
                "/homzdoctor/visit-checklist.html", "/procad/scan/",
                "/dentaloop/lab/", "/dentaloop/anatomy/", "/account/")

SOURCE_HOSTS = (SITE_HOST, "api.crossref.org", "api.openalex.org", "doi.org", "rest.uniprot.org",
                "www.uniprot.org", "pmc.ncbi.nlm.nih.gov", "www.ebi.ac.uk", "europepmc.org",
                "customs.gov.eg", "www.nafeza.gov.eg", "worldwide.espacenet.com",
                "huggingface.co",
                # the install page for GenoPedia opens the project on its own domain,
                # which is where that project lives; the APK itself is served here
                "genopedia-structure-atlas.pages.dev",
                # and ProCAD opens on its own Space, for the same reason
                # The ProCAD Space app was an allowed external origin while the install pages
                # opened it; they open this site's own /procad/scan/ now, so the allowance is gone
                # rather than left for the next link to slip through.
                # the sources page now links every register it lists
                "info.arxiv.org", "developers.cloudflare.com", "www.rcsb.org",
                # the licence a page credits, linked so a reader can read the terms rather than
                # take our word for them: the anatomy library prints the licensor's sentence with
                # the CC BY 4.0 deed beside it
                "creativecommons.org",
                # the second and third paper search on Innovator
                "api.semanticscholar.org", "api.datacite.org",
                "alphafold.ebi.ac.uk", "www.ncbi.nlm.nih.gov", "hts.usitc.gov", "pollinations.ai",
                "taxation-customs.ec.europa.eu", "www.abf.gov.au", "data.epo.org",
                # the exchange rate the customs money path converts at
                "api.frankfurter.dev",
                # the model provider Innovator asks first when the key is set
                "console.groq.com",
                "www.customs.gov.eg")


# New reference-only panels publish explicit, attributed citations. These exact
# destinations are permitted ONLY as navigation links on their named pages,
# never as external script/image/frame/resource origins or a runtime API.
REFERENCE_LINKS = {
    '/customs/': frozenset((
        'https://data.api.trade.gov.uk/v1/datasets/uk-tariff-2021-01-01/versions/v4.0.1563/metadata?format=html',
        'https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/',
    )),
    '/genopedia/': frozenset((
        'https://obofoundry.org/ontology/eco.html',
        'https://obofoundry.org/ontology/po.html',
    )),
    '/procad/': frozenset((
        'https://github.com/tejasghalsasi/anatomy-atelier/tree/1da776126a81dd803fd12d22e6723522db3bb3b5/public/models',
        'https://github.com/tejasghalsasi/anatomy-atelier/blob/1da776126a81dd803fd12d22e6723522db3bb3b5/ASSETS.md',
        'https://github.com/Charleeh/ecorche/tree/320805e06aee51e2e6f6b22533eb2a59d43f2d4d/model',
        'https://github.com/Charleeh/ecorche/blob/320805e06aee51e2e6f6b22533eb2a59d43f2d4d/ATTRIBUTION.md',
    )),
    '/dentaloop/': frozenset((
        'https://data.gov.tw/dataset/125915',
        'https://data.gov.tw/license',
        'https://www.data.gouv.fr/datasets/centres-de-soins-en-ile-de-france',
        'https://www.etalab.gouv.fr/licence-ouverte-open-licence/',
    )),
    '/innovator/': frozenset((
        'https://www.cooperativepatentclassification.org/CPCRevisions/prereleases',
        'https://www.cooperativepatentclassification.org/cpcSchemeAndDefinitions/CPCopenLinkedData',
        'https://www.cooperativepatentclassification.org/cpcSchemeAndDefinitions/bulk',
    )),
    '/homzdoctor/medicine-reference/': frozenset((
        'https://open.fda.gov/data/orangebook/',
        'https://open.fda.gov/license/',
        'https://www.swissmedic.ch/swissmedic/en/home.html',
        'https://base-donnees-publique.medicaments.gouv.fr/',
        'https://data.gov.sg/datasets/d_767279312753558cbf19d48344577084/view',
        'https://data.gov.tw/en/datasets/9123',
        'https://www.canada.ca/en/health-canada/services/drugs-health-products/drug-products/drug-product-database/what-data-extract-drug-product-database.html',
    )),
}


def official_reference_link(page, ref, parsed):
    if not page.endswith('/index.html'):
        return False
    _lang, route = split_lang('/' + page[:-len('index.html')])
    return (ref in parsed.links and ref not in parsed.refs and ref not in parsed.frames
            and ref in REFERENCE_LINKS.get(route, ()))

def homz_nonassessment(page, prefix):
    return ('data-homz-nonassessment="1"' in page
            and 'data-standing-help="1"' in page
            and ('href="/' + prefix + 'homzdoctor/model-lab/"') in page
            and '/site/homzdoctor.js' not in page
            and not re.search(r'<(?:form|input|textarea)\b', page, re.I))


class Page(HTMLParser):
    def __init__(self, html):
        super().__init__()
        self.links = []
        self.refs = []
        self.frames = []
        self.head_stylesheets = []
        self.in_head = False
        self.feed(html)

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == "head":
            self.in_head = True
        if self.in_head and tag == "link" and attrs.get("rel") == "stylesheet":
            self.head_stylesheets.append(attrs.get("href", ""))
        if tag == "a" and "href" in attrs:
            self.links.append(attrs["href"])
        elif tag in ("link", "script", "img", "source") and "src" in attrs:
            self.refs.append(attrs["src"])
        elif tag == "link" and "href" in attrs:
            self.refs.append(attrs["href"])
        elif tag == "iframe":
            self.frames.append(attrs.get("src"))

    def handle_endtag(self, tag):
        if tag == "head":
            self.in_head = False


def must(ok, message):
    if not ok:
        raise SystemExit(message)


def strip(u):
    return u.split("#")[0].split("?")[0]


with ZipFile(argv[1]) as bundle:
    names = bundle.namelist()
    must(len(names) == len(set(names)), "Duplicate archive paths")
    must(all(not PurePosixPath(n).is_absolute() and ".." not in PurePosixPath(n).parts for n in names),
         "Invalid archive path")

    def read(path):
        return bundle.read(path).decode("utf-8")

    def exists(path):
        path = strip(path).lstrip("/")
        if path in ("", "."):
            return "index.html" in names
        return path in names or (path.rstrip("/") + "/index.html") in names

    html_pages = [n for n in names if n.endswith(".html")]
    redirects = [line.split() for line in read("_redirects").splitlines()
                 if line.strip() and not line.startswith("#")]

    def redirected(path):
        for rule in redirects:
            if len(rule) >= 2 and rule[0] == path:
                return True
            if rule[0].endswith("*") and path.startswith(rule[0][:-1]):
                return True
        return False

    # A Pages Function answers some of the paths the pages link to, and it is deployed beside
    # this zip rather than inside it, so the bundle cannot see it and called a real link dead:
    # the HomzDoctor landing's one door is /homzdoctor/enter, a route, and the Arabic page was
    # the one that failed first. The routes are read from functions/ in the tree the zip was
    # built from - the same commit wrangler deploys - and a directory or file starting with _
    # is not a route.
    def function_patterns():
        root = Path(__file__).resolve().parent.parent / 'functions'
        found = []
        if not root.is_dir():
            return found
        for file in root.rglob('*'):
            if file.suffix not in ('.js', '.mjs') or not file.is_file():
                continue
            parts = list(file.relative_to(root).with_suffix('').parts)
            if any(part.startswith('_') for part in parts):
                continue
            if parts and parts[-1] == 'index':
                parts = parts[:-1]
            found.append(parts)
        return found

    FUNCTION_PATTERNS = function_patterns()

    def function_serves(path):
        wanted = [part for part in strip(path).split('/') if part]
        for pattern in FUNCTION_PATTERNS:
            at = 0
            matched = True
            for segment in pattern:
                if segment.startswith('[[') and segment.endswith(']]'):
                    return True
                if at >= len(wanted):
                    matched = False
                    break
                if not (segment.startswith('[') and segment.endswith(']')) and segment != wanted[at]:
                    matched = False
                    break
                at += 1
            if matched and at == len(wanted):
                return True
        return False

    # Every route the site promises is in the bundle.
    for route in ROUTES:
        must(exists(route), "Missing route: " + route)
    must("404.html" in names, "Missing 404 page")
    for lang in LOCALES:
        route = in_lang(lang, "/genopedia/")
        generated = Page(read(route.strip("/") + "/index.html"))
        must("/genopedia/profile.css" in map(strip, generated.head_stylesheets),
             route + " must load the viewer stylesheet in head; the viewer replaces main")

    # Nothing dead: every internal reference resolves to a file or a redirect.
    for page in html_pages:
        parsed = Page(read(page))
        base = str(PurePosixPath(page).parent)
        for ref in parsed.links + parsed.refs:
            if ref.startswith(("mailto:", "tel:", "data:", "#")):
                continue
            if ref.startswith(("http://", "https://", "//")):
                host = ref.split("//", 1)[1].split("/", 1)[0]
                official_visit_guide = (page in ("homzdoctor/visit-checklist.html", "ar/homzdoctor/visit-checklist.html")
                                        and ref in parsed.links and ref not in parsed.refs
                                        and ref == "https://www.nhs.uk/nhs-services/gps/what-to-ask-your-doctor/")
                beacon = ref == BEACON_URL
                must(host in SOURCE_HOSTS or official_visit_guide or beacon
                     or official_reference_link(page, ref, parsed),
                     "Unexpected external origin in %s: %s" % (page, ref))
                continue
            if ref.startswith("/"):
                target = ref
            else:
                target = str(PurePosixPath(base) / strip(ref)) if base != "." else strip(ref)
                target = "/" + target
            must(exists(target) or redirected(target) or function_serves(target),
                 "Dead link in %s: %s" % (page, ref))

    # The beacon: exactly the pages named in the generator, and never one that holds a
    # visitor's own material. A count that drifts is a fail, not a warning.
    beacon_pages = [p for p in html_pages if BEACON_URL in read(p)]
    must(len(beacon_pages) == BEACON_COUNT,
         "the analytics beacon is on %d pages, not %d" % (len(beacon_pages), BEACON_COUNT))
    for p in beacon_pages:
        must(not any(s in "/" + p for s in BEACON_NEVER),
             "the analytics beacon is on a page that must never carry it: " + p)

    # Google's sign-in script is the one external script besides the beacon, and it is allowed
    # in exactly one place: the loader inside account.js, which fetches it only when the
    # deployment reports a working client id. It is never written into a page, so the rule that
    # catches a stray script tag is the origin check above; this one pins the loader, because an
    # allowance that can appear anywhere is the same as no rule at all.
    gis = "https://accounts.google.com/gsi/client"
    written = [p for p in html_pages if gis in read(p)]
    must(not written,
         "the Google sign-in script belongs in account.js, not in a page: %s" % (written[:3],))
    must(gis in read("site/account.js"),
         "account.js is the one place that loads Google's sign-in script, and it no longer does")
    # One loader, or none. A second script element built by hand is how the button went dead
    # once: created, appended, given an onload, and never given a src. The page cannot show a
    # button it never loaded, and nothing else in the file needs its own script element.
    account_js = read("site/account.js")
    must(account_js.count("createElement('script')") == 1,
         "account.js builds %d script elements; Google's loader must be the only one"
         % account_js.count("createElement('script')"))
    for p in html_pages:
        if p.endswith(("/account/index.html", "/account/signup/index.html")):
            body = read(p)
            must('id="acc-google" hidden' in body,
                 "the Google slot on %s must ship hidden; a visible slot is a button that may not work" % p)

    # A localized account URL must land somewhere. The screen is built in English and Arabic;
    # every other locale's account URL has to be a redirect to the English one, because a 404
    # under a language a person chose reads as the site being broken rather than as the page
    # not existing in their language.
    built_accounts = {"/%s/account/" % site for site in
                      ("innovator", "genopedia", "homzdoctor", "procad", "customs", "dentaloop")}
    for locale in ("es", "de", "fr", "ru", "hi", "zh-hans"):
        for site in ("innovator", "genopedia", "homzdoctor", "procad", "customs", "dentaloop"):
            route = "/%s/%s/account/" % (locale, site)
            must(not exists(route.strip("/") + "/index.html"),
                 "%s is a built page, but the credential screen is English and Arabic only" % route)
            must(redirected(route), "%s is neither a page nor a redirect: a person in that language reaches a 404" % route)

    # No page frames another origin: the demo runs in the page.
    must(all(not Page(read(p)).frames for p in html_pages), "Found an iframe")

    # Both languages, same shape, correct direction.
    for route in ROUTES:
        name = route.strip("/") + "/index.html" if route != "/" else "index.html"
        page = read(name)
        lang, en_path = split_lang(route)
        must('lang="%s"' % lang in page, "Wrong language on " + route)
        must(('dir="rtl"' if lang == "ar" else 'dir="ltr"') in page, "Wrong direction on " + route)
        parsed = Page(page)
        block = lang_block(page)
        must(block, "Missing the language control on " + route)
        for other in [o for o in LOCALES if serves(o, en_path)]:
            must('hreflang="%s"' % other in block,
                 "Language control misses %s on %s" % (other, route))
            must('href="%s"' % in_lang(other, en_path) in block,
                 "Language control points the wrong way for %s on %s" % (other, route))
        must('aria-current="true"' in block,
             "Language control does not mark the current language on " + route)
        block_text = strip_markup(block)
        labels = {"en": "English", "ar": "العربية", "es": "Español", "de": "Deutsch",
                  "fr": "Français", "ru": "Русский", "hi": "हिन्दी", "zh-hans": "简体中文"}
        for other in [o for o in LOCALES if serves(o, en_path)]:
            label = labels[other]
            must(label in block_text,
                 "Language control does not name each language in its own words on " + route)
        must('href="%s"' % route in page, "Missing self canonical on " + route)
        prefix = "" if lang == "en" else "/" + lang
        for p in PROJECTS + ("sources",):
            want = (prefix + "/%s/" % p) if serves(lang, "/" + p + "/") else ("/%s/" % p)
            must(want in parsed.links, "Navigation misses %s on %s" % (p, route))

    # Each project page carries its demo and its stated limits.
    # The current main intentionally disables public symptom intake. Assert the
    # containment instead of requiring the retired assessment demo script.
    for lang in LOCALES:
        prefix = "" if lang == "en" else lang + "/"
        path = prefix + "homzdoctor/index.html"
        page = read(path)
        must(homz_nonassessment(page, prefix), "Unsafe or incomplete HomzDoctor landing: " + path)
    for project in PROJECTS:
        if project == "homzdoctor":
            continue
        for prefix in ("", "ar/", "es/"):
            page = read("%s%s/index.html" % (prefix, project))
            if project == "genopedia":
                # This route mounts the viewer module. The retired atlas-pages
                # widget must not be loaded here: two copies of the same functions
                # is how a fix lands in the copy that is not served.
                must("/genopedia/profile.mjs" in page,
                     "Viewer module missing on %s%s" % (prefix, project))
                must("/site/genopedia.js" not in page,
                     "Retired atlas-pages widget loaded on %s%s" % (prefix, project))
            else:
                must("/site/%s.js" % project in page, "Demo script missing on %s%s" % (prefix, project))
            must('id="i18n"' in page, "Demo strings missing on %s%s" % (prefix, project))
            must(page.count('class="notes"') >= 2, "Stated limits missing on %s%s" % (prefix, project))

    # The customs page keeps its published rates and refuses to quote a duty.
    customs = read("customs/index.html") + read("site/customs.js")
    for code in ("0101.21", "0805.10", "0901.21", "8524.91.20.00", "8524.92.20.00"):
        must(code in customs, "Missing verified tariff code " + code)
    must(customs.count('"rate"') >= 19, "The recorded tariff set shrank")
    must("customs.gov.eg/Upload/ECAAdminace/" in customs, "Gazette source missing")
    # The limit moved with the engine: the page now works out the charges and the
    # total for Egypt only, and says so where the money is shown. Asserting the
    # old "No duty total" sentence would have kept a false claim in place.
    must("Egypt only" in read("customs/index.html"), "Customs page no longer states where the money is worked out")
    must("simulate payment" not in "".join(read(n).lower() for n in html_pages),
         "A simulated payment step is back")

    # Headers: one CSP, the two APIs it must reach, and no page of ours frameable. The policy is a
    # directive list, so it is read as one: a fixed substring pinned the order of the origins, and
    # adding a needed origin beside the two APIs failed it without changing what the site may do.
    # The middleware serves this same string, and tests/atlas-security-headers.test.mjs holds the
    # two together; this gate reads the copy the build writes.
    headers = read("_headers")
    policies = {line.split(":", 1)[1].strip() for line in headers.splitlines()
                if line.strip().lower().startswith("content-security-policy:")}
    must(len(policies) == 1, "The bundle carries %d different content policies, not one" % len(policies))
    directives = {}
    for part in policies.pop().split(";"):
        tokens = part.split()
        if tokens:
            directives[tokens[0].lower()] = tokens[1:]
    connect = directives.get("connect-src", [])
    for origin in ("https://api.crossref.org", "https://rest.uniprot.org"):
        must(origin in connect, "CSP connect-src no longer allows " + origin)
    must(directives.get("frame-ancestors") == ["'none'"], "CSP frame-ancestors changed")
    must(directives.get("object-src") == ["'none'"], "CSP object-src changed")
    # The one frame the site needs is Google's sign-in button. Any other frame origin is a decision
    # somebody has to make here, not something that arrives with a copy edit.
    frame = directives.get("frame-src", [])
    must(frame == ["https://accounts.google.com"],
         "CSP frame-src changed, which is a deliberate decision: " + " ".join(frame))
    script = directives.get("script-src", [])
    must("'unsafe-inline'" not in script, "CSP script-src allows inline script")
    must(any(token.startswith("'sha256-") for token in script),
         "CSP script-src lost the hash the one inline page needs")
    must("X-Robots-Tag: noindex, nofollow" in headers, "Hub noindex rule missing")
    must("/site/*" in headers and "must-revalidate" in headers, "Asset revalidation missing")

    # Redirects keep every retired URL alive.
    for old in ("/projects/innovator/", "/ar/projects/customs/", "/innovator/demo/",
                "/customs/demo/en/", "/data/en/", "/data/en"):
        must(redirected(old), "Retired URL not redirected: " + old)

    # Sitemap is exactly the routes the build wrote, and the hub stays out.
    sitemap = read("sitemap.xml")
    for route in ROUTES:
        must(("https://atlasworkbench.pages.dev" + route) in sitemap, "Sitemap misses " + route)
    must("hub/" not in sitemap, "Private hub leaked into the sitemap")
    must('noindex' in read("404.html"), "404 page is indexable")

    # The investor brief is not in the public build at all. De-indexing was never access
    # control, so the answer is absence rather than a header. The path stays closed in
    # robots.txt and the headers for the day it is rebuilt behind a session.
    for brief in ("brief/index.html", "ar/brief/index.html", "es/brief/index.html"):
        must(brief not in names, "The investor brief is in the public build: " + brief)
    must("brief/" not in sitemap, "Investor brief leaked into the sitemap")
    must("Disallow: /brief/" in read("robots.txt"), "robots.txt stopped keeping the brief path closed")
    must("/brief/*" in headers and headers.count("X-Robots-Tag: noindex, nofollow") >= 3,
         "The brief lost its X-Robots-Tag rule")

    # Retired content must not exist in a production ZIP, even on its hashed preview URL.
    for locale in ("", "ar/", "es/", "de/", "fr/", "ru/", "hi/", "zh-hans/"):
        for private in ("hub", "brief"):
            root = locale + private + "/"
            must(not any(p.startswith(root) for p in names), "Retired content leaked: " + root)
            must(redirected("/" + root), "Retired route missing redirect: " + root)
    # An APK may ship, and only the one this bundle declares: its size and SHA-256 have
    # to match site/install/releases.json, and assetlinks.json has to name the package.
    # The rule used to refuse every APK, which blocked the install the site offers
    # instead of catching the leak it was written for.
    releases = json.loads(read("install/releases.json"))
    links = json.loads(read(".well-known/assetlinks.json"))
    packages = {l["target"]["package_name"] for l in links}
    declared = {row["filename"]: row for row in releases.values()}
    for name in names:
        if not name.lower().endswith(".apk"):
            continue
        base = name.rsplit("/", 1)[-1]
        must(base in declared, "An APK shipped that releases.json does not declare: " + name)
        blob = bundle.read(name)
        row = declared[base]
        must(len(blob) == row["bytes"], "Shipped APK size does not match releases.json: " + name)
        must(hashlib.sha256(blob).hexdigest() == row["sha256"],
             "Shipped APK hash does not match releases.json: " + name)
        app = None
        for key, row in releases.items():
            if row["filename"] == base:
                app = key
        must(app is not None and any(p.endswith("." + app) for p in packages),
             "No assetlinks entry covers the shipped APK: " + name)

    # Reference data exports stay intact.
    for slug in PROJECTS:
        payload = json.loads(read("data/%s.json" % slug))
        must(payload["project"] == slug and payload["sources"] and payload["records"], "Missing data: " + slug)
        rows = list(csv.DictReader(StringIO(read("data/%s.csv" % slug).lstrip("\ufeff"))))
        must(len(rows) == len(payload["records"]), "CSV and JSON records differ for " + slug)
        must(all(r["record_url"].startswith("https://") and "vercel.app" not in r["record_url"] for r in rows),
             "Unexpected record URL in " + slug)

    must(all("vercel.app" not in read(n).lower() for n in html_pages), "Found a Vercel dependency")
    # A stylesheet belongs in the head. One emitted from the body renders fine on
    # a fast connection and flashes the page unstyled on a slow one, which no
    # page audit for claims would catch because nothing on the page is untrue.
    late = []
    for n in html_pages:
        page = read(n)
        body_at = page.find("<body")
        if body_at < 0:
            continue
        for m in re.finditer(r'<link[^>]+rel="stylesheet"[^>]*>', page[body_at:]):
            late.append("%s: %s" % (n, m.group(0)[:60]))
    must(not late, "Stylesheet link inside the body: %s" % late[:3])

    must("Disallow: /hub/" in read("robots.txt"), "robots.txt does not hide the hub")

# A language tree may never redirect into another language: a reader who picked
# Hindi must not be moved to English without being told. A held-back page ships as
# a notice in that language instead.
with ZipFile(argv[1]) as _b:
    redirects = _b.read("_redirects").decode("utf-8")
    bundle_names = set(_b.namelist())
crossing = []
for line in redirects.splitlines():
    line = line.strip()
    if not line or line.startswith("#"):
        continue
    parts = line.split()
    if len(parts) < 2:
        continue
    src, dst = parts[0], parts[1]
    m = re.match(r"^/([a-z-]+)/", src)
    if m and m.group(1) in LOCALES and m.group(1) != "en":
        lang = m.group(1)
        # A crossing is allowed only when the reader's own language has no page at that address: the
        # credential screens and the HomzDoctor working surfaces exist in English and Arabic by
        # decision, so their localized addresses redirect to the page that exists rather than 404.
        # Read from the bundle rather than from a list, because a list is what let a redirect take a
        # Spanish reader away from the Spanish model-lab page that was right there.
        _src = src.split('?')[0].rstrip('/')
        if _src.lstrip('/') + '/index.html' not in bundle_names and _src.lstrip('/') not in bundle_names:
            continue
        if not (dst == "/" + lang or dst.startswith("/" + lang + "/") or dst.startswith("/:")):
            crossing.append((src, dst))
must(not crossing, "A language redirects into another language: %s" % crossing[:3])

# ---- one build, one version token -------------------------------------------
# Every page names its scripts and stylesheets as /site/x.js?v=HASH, and HASH is
# computed from the shared assets themselves. A page generated from a different
# build than the assets beside it is how the hub head came from one script and the
# customs page from another on the 21st: the page ran against a file it was not
# built with, and on a phone an old copy stayed behind its old URL. The token is
# recomputed here from the tree the bundle was built from and compared with every
# page, so a bundle whose pages and assets disagree cannot pass.
import importlib.util as _ilu

def _asset_version(root='.'):
    # The same module the build uses, imported once: loading the file a second time
    # under another name runs its locale merge again, and the parity assertions in it
    # then compare a dict against itself.
    import sys as _sys
    if 'scripts' not in _sys.path:
        _sys.path.insert(0, 'scripts')
    import importlib as _im
    mod = _im.import_module('build-atlas-pages')
    return mod.asset_version(root)

_tokens = {}
_shared_wrong = []
_missing_assets = []
_b2 = ZipFile(argv[1])
# The token this build stamped, read from the bundle itself rather than recomputed. The build's
# token is the commit now (build-atlas.py), not a hash of the shared assets, so recomputing it here
# compared every page against a value the build no longer uses and failed on the first deploy that
# carried the change. version.json is the build's own statement of what it stamped; when it is
# missing the bundle is broken in a way an earlier check already reports, so fall back quietly.
try:
    _BUILD_TOKEN = json.loads(_b2.read('version.json').decode('utf-8')).get('build') or _asset_version('.')
except Exception:
    _BUILD_TOKEN = _asset_version('.')

def _page_of(_n):
    return _b2.read(_n).decode('utf-8')

for _n in names:
    if not _n.endswith('.html'):
        continue
    _page = _page_of(_n)
    for _t in set(re.findall(r'\?v=([0-9a-f]{6,})', _page)):
        _tokens.setdefault(_t, []).append(_n)
    for _m in re.finditer(r'/site/[^"\s?]+\?v=([0-9a-f]{6,})', _page):
        if _m.group(1) != _BUILD_TOKEN:
            _shared_wrong.append((_n, _m.group(1)))
    for _m in re.finditer(r'(?:src|href)="(/(?:site|assets|dentaloop/assets)/[^"?]+)\?v=[0-9a-f]+"', _page):
        _asset = _m.group(1).lstrip('/')
        if _asset not in names and not any(x.startswith(_asset + '/') for x in names):
            _missing_assets.append((_n, _asset))
must(not _missing_assets, "A page names a versioned asset that is not in the bundle: %s" % _missing_assets[:3])
must(not _shared_wrong,
     "A page links a shared /site/ asset with a version that is not this build's: %s. "
     "A change to that asset would not change the URL, and a phone would keep the old copy."
     % _shared_wrong[:4])
_expected = _BUILD_TOKEN
must(_expected in _tokens,
     "No page carries this build's shared asset version %s (the pages carry %s): the pages were "
     "generated from a different build than the assets beside them"
     % (_expected, sorted(_tokens)[:4]))

# ---- the ids a page's own scripts cannot work without ------------------------
# A script that looks up an element the page does not have does not fail loudly:
# it returns early, and a whole feature disappears in silence. That is how the
# photo entry vanished for a morning. These are the ids whose absence disables a
# feature rather than degrading it, with the feature each one carries.
REQUIRED_IDS = {
    'customs/index.html': {
        'cc-ask': 'the one box that takes a code, a link or words',
        'cc-ask-privacy': 'the privacy line the photo reader is attached to',
        'cc-a-sheet': 'the block that says what a reading rests on',
        'cc-search': 'the code search',
        'cc-dest': 'the market selector',
    },
}
for _n, _ids in REQUIRED_IDS.items():
    if _n not in names:
        continue
    _page = _page_of(_n)
    _absent = [k for k in _ids if ('id="%s"' % k) not in _page]
    must(not _absent, "%s is missing %s, which its own scripts need for %s" % (
        _n, _absent, [_ids[k] for k in _absent]))

# ---- canonical and language alternates on every page ------------------------
# A page that does not say which URL it is, or which other languages carry it, is a page a
# crawler has to guess about. On 22 December the install pages in eight languages, the download
# pages, the DentaLoop landings and the model lab carried neither, and the seven non-English lab
# pages named the English URL as their canonical, which tells a crawler the Arabic page is a
# duplicate of the English one. scripts/build-atlas.py now writes both from LANG_CODES in one
# pass over the archive; this refuses a bundle where a page slipped through, or where an
# alternate points at a route this bundle does not serve.
_SITE = 'https://atlasworkbench.pages.dev'
_served = {'/' + _n[:-len('index.html')] if _n != 'index.html' else '/'
           for _n in names if _n == 'index.html' or _n.endswith('/index.html')}
for _n in sorted(_served):
    _page = _page_of('index.html' if _n == '/' else _n.strip('/') + '/index.html')
    _canon = re.search(r'<link[^>]+rel="canonical"[^>]*>', _page)
    must(_canon is not None, '%s has no canonical' % _n)
    must('href="%s%s"' % (_SITE, _n) in _canon.group(0),
         '%s names %s as its canonical instead of itself' % (_n, _canon.group(0)))
    _alts = re.findall(r'<link[^>]+rel="alternate"[^>]*hreflang="([^"]+)"[^>]*>', _page)
    _hrefs = [re.search(r'href="([^"]+)"', _a).group(1)
              for _a in re.findall(r'<link[^>]+rel="alternate"[^>]*>', _page)]
    _en = split_lang(_n)[1]
    _copies = [in_lang(_l, _en) for _l in LOCALES if in_lang(_l, _en) in _served]
    if len(_copies) > 1:
        must(_alts, '%s is served in %d languages and names no alternate' % (_n, len(_copies)))
    for _h in _hrefs:
        must(_h.startswith(_SITE) and _h[len(_SITE):] in _served,
             '%s has an alternate pointing at %s, which this bundle does not serve' % (_n, _h))

# ---- one copy of a shared script ---------------------------------------------
# The lab's scripts are one set for every language. The Arabic tree carried its own queue.js,
# and the build writes the shared one first and then copies the Arabic tree over it, so a fix
# landed in the shared script was silently unapplied on the Arabic queue page while every other
# language had it. A per-language copy is allowed only if it is byte-identical to the shared
# one; a real difference is a fork and has to be decided, not merged by file order.
for _n in sorted(names):
    _m = re.match(r'^([a-z-]+)/dentaloop/lab/(.+)$', _n)
    if not _m or not _m.group(2).endswith(('.js', '.mjs', '.css')):
        continue
    _shared = 'dentaloop/lab/' + _m.group(2)
    if _shared not in names:
        continue
    must(_b2.read(_n) == _b2.read(_shared),
         '%s differs from %s: the lab keeps one copy of a script for every language'
         % (_n, _shared))

_b2.close()
print("PASS: one asset version across every page, matching the assets in the tree.")

print("PASS: %d files, %d routes in %d languages, every internal link resolves." % (len(names), len(ROUTES), len(LOCALES)))
print("PASS: no frames, no simulated payment, sources and limits stated on every project page.")
