"""Verify the local public bundle; never request a deployed website.

The bundle is one design system with two languages. This checks the promises
the site makes: every internal link resolves, nothing hands the visitor to
another origin for the core action, the sources are named, and the two
languages stay in step.
"""
from html.parser import HTMLParser
from pathlib import PurePosixPath
from sys import argv
from zipfile import ZipFile
import json
import csv
from io import StringIO

LOCALES = ("en", "ar")
PROJECTS = ("innovator", "genopedia", "homzdoctor", "procad", "customs")
ROUTES = ("/", "/ar/") + tuple(
    r for p in PROJECTS + ("sources",) for r in ("/%s/" % p, "/ar/%s/" % p))
# The only origins a page may link to: the registers it cites.
SITE_HOST = "atlasworkbench.pages.dev"
SOURCE_HOSTS = (SITE_HOST, "api.crossref.org", "doi.org", "rest.uniprot.org", "www.uniprot.org",
                "customs.gov.eg", "www.nafeza.gov.eg", "worldwide.espacenet.com",
                "huggingface.co")


class Page(HTMLParser):
    def __init__(self, html):
        super().__init__()
        self.links = []
        self.refs = []
        self.frames = []
        self.feed(html)

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == "a" and "href" in attrs:
            self.links.append(attrs["href"])
        elif tag in ("link", "script", "img", "source") and "src" in attrs:
            self.refs.append(attrs["src"])
        elif tag == "link" and "href" in attrs:
            self.refs.append(attrs["href"])
        elif tag == "iframe":
            self.frames.append(attrs.get("src"))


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

    # Every route the site promises is in the bundle.
    for route in ROUTES:
        must(exists(route), "Missing route: " + route)
    must("404.html" in names, "Missing 404 page")

    # Nothing dead: every internal reference resolves to a file or a redirect.
    for page in html_pages:
        parsed = Page(read(page))
        base = str(PurePosixPath(page).parent)
        for ref in parsed.links + parsed.refs:
            if ref.startswith(("mailto:", "tel:", "data:", "#")):
                continue
            if ref.startswith(("http://", "https://", "//")):
                host = ref.split("//", 1)[1].split("/", 1)[0]
                must(host in SOURCE_HOSTS, "Unexpected external origin in %s: %s" % (page, ref))
                continue
            if ref.startswith("/"):
                target = ref
            else:
                target = str(PurePosixPath(base) / strip(ref)) if base != "." else strip(ref)
                target = "/" + target
            must(exists(target) or redirected(target),
                 "Dead link in %s: %s" % (page, ref))

    # No page frames another origin: the demo runs in the page.
    must(all(not Page(read(p)).frames for p in html_pages), "Found an iframe")

    # Both languages, same shape, correct direction.
    for route in ROUTES:
        name = route.strip("/") + "/index.html" if route != "/" else "index.html"
        page = read(name)
        lang = "ar" if route.startswith("/ar/") else "en"
        must('lang="%s"' % lang in page, "Wrong language on " + route)
        must(('dir="rtl"' if lang == "ar" else 'dir="ltr"') in page, "Wrong direction on " + route)
        parsed = Page(page)
        other = ("/" + route[4:]) if lang == "ar" else ("/ar" + route)
        must(other in parsed.links, "Missing language switch on " + route)
        must('href="%s"' % route in page, "Missing self canonical on " + route)
        prefix = "/ar" if lang == "ar" else ""
        for p in PROJECTS + ("sources",):
            must((prefix + "/%s/" % p) in parsed.links, "Navigation misses %s on %s" % (p, route))

    # Each project page carries its demo and its stated limits.
    for project in PROJECTS:
        for prefix in ("", "ar/"):
            page = read("%s%s/index.html" % (prefix, project))
            must("/site/%s.js" % project in page, "Demo script missing on %s%s" % (prefix, project))
            must('id="i18n"' in page, "Demo strings missing on %s%s" % (prefix, project))
            must(page.count('class="notes"') >= 2, "Stated limits missing on %s%s" % (prefix, project))

    # The customs page keeps its published rates and refuses to quote a duty.
    customs = read("customs/index.html") + read("site/customs.js")
    for code in ("0101.21", "0805.10", "0901.21", "8524.91.20.00", "8524.92.20.00"):
        must(code in customs, "Missing verified tariff code " + code)
    must(customs.count('"rate"') >= 19, "The recorded tariff set shrank")
    must("customs.gov.eg/Upload/ECAAdminace/" in customs, "Gazette source missing")
    must("No duty total" in read("customs/index.html"), "Customs page no longer states its limit")
    must("simulate payment" not in "".join(read(n).lower() for n in html_pages),
         "A simulated payment step is back")

    # Headers: one CSP, the two APIs, no frames.
    headers = read("_headers")
    must("connect-src 'self' https://api.crossref.org https://rest.uniprot.org" in headers, "CSP connect-src changed")
    must("frame-src 'none'" in headers, "CSP frame-src changed")
    must("X-Robots-Tag: noindex, nofollow" in headers, "Hub noindex rule missing")
    must("/site/*" in headers and "must-revalidate" in headers, "Asset revalidation missing")

    # Redirects keep every retired URL alive.
    for old in ("/projects/innovator/", "/ar/projects/customs/", "/innovator/demo/",
                "/customs/demo/en/", "/data/en/", "/install/innovator/", "/fr/innovator/"):
        must(redirected(old), "Retired URL not redirected: " + old)

    # Sitemap is exactly the routes the build wrote, and the hub stays out.
    sitemap = read("sitemap.xml")
    for route in ROUTES:
        must(("https://atlasworkbench.pages.dev" + route) in sitemap, "Sitemap misses " + route)
    must("hub/" not in sitemap, "Private hub leaked into the sitemap")
    must('noindex' in read("404.html"), "404 page is indexable")

    # The investor brief exists, stays out of the sitemap, and is never indexed.
    for brief in ("brief/index.html", "ar/brief/index.html"):
        must(brief in names, "Missing investor brief " + brief)
        must('content="noindex, nofollow"' in read(brief), "Investor brief is indexable: " + brief)
    must("brief/" not in sitemap, "Investor brief leaked into the sitemap")
    must("Disallow: /brief/" in read("robots.txt"), "robots.txt does not hide the brief")
    must("/brief/*" in headers and headers.count("X-Robots-Tag: noindex, nofollow") >= 3,
         "The brief has no X-Robots-Tag rule")

    # The committed brand hub is present and self-contained.
    for hub in ("hub/index.html", "ar/hub/index.html", "hub/calendar/index.html", "ar/hub/calendar/index.html"):
        must(hub in names, "Missing hub page " + hub)
        parsed = Page(read(hub))
        for ref in parsed.links + parsed.refs:
            if ref.startswith(("/",)) and not ref.startswith("//"):
                must(exists(ref) or redirected(ref), "Dead hub link %s in %s" % (ref, hub))
    for asset in ("hub/hub.css", "hub/assets/clip-en.mp4", "hub/assets/clip-ar.mp4"):
        must(asset in names, "Missing hub asset " + asset)

    # Reference data exports stay intact.
    for slug in PROJECTS:
        payload = json.loads(read("data/%s.json" % slug))
        must(payload["project"] == slug and payload["sources"] and payload["records"], "Missing data: " + slug)
        rows = list(csv.DictReader(StringIO(read("data/%s.csv" % slug).lstrip("\ufeff"))))
        must(len(rows) == len(payload["records"]), "CSV and JSON records differ for " + slug)
        must(all(r["record_url"].startswith("https://") and "vercel.app" not in r["record_url"] for r in rows),
             "Unexpected record URL in " + slug)

    must(all("vercel.app" not in read(n).lower() for n in html_pages), "Found a Vercel dependency")
    must("Disallow: /hub/" in read("robots.txt"), "robots.txt does not hide the hub")

print("PASS: %d files, %d routes in two languages, every internal link resolves." % (len(names), len(ROUTES)))
print("PASS: no frames, no simulated payment, sources and limits stated on every project page.")
