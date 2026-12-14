"""Verify the local public bundle; never request a deployed website."""
from html.parser import HTMLParser
from pathlib import PurePosixPath
from sys import argv
from zipfile import ZipFile
import json
import hashlib
import csv
from io import StringIO

class Page(HTMLParser):
    def __init__(self, html):
        super().__init__()
        self.links = []
        self.frames = []
        self.feed(html)

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == "a" and "href" in attrs:
            self.links.append(attrs["href"])
        elif tag == "iframe":
            self.frames.append(attrs.get("src"))

def must(ok, message):
    if not ok:
        raise SystemExit(message)

with ZipFile(argv[1]) as bundle:
    names = bundle.namelist()
    must(len(names) == len(set(names)), "Duplicate archive paths")
    must(all(not PurePosixPath(n).is_absolute() and ".." not in PurePosixPath(n).parts for n in names), "Invalid archive path")
    def read(path):
        return bundle.read(path).decode("utf-8")

    root = Page(read("index.html"))
    must(not root.frames and "/projects/customs/" in root.links and "/projects/procad/" in root.links, "Homepage routing changed unexpectedly")
    backup = "https://atlas-workbench-backup.pages.dev/"
    for slug in ("innovator", "genopedia", "homzdoctor"):
        url = backup + slug + "/"
        old_route = Page(read(slug + "/index.html"))
        must(url in old_route.links, "Missing direct backup route: " + slug)
        must(not old_route.frames, "Unexpected iframe for " + slug)
    destinations = {"innovator": backup + "innovator/", "genopedia": backup + "genopedia/", "homzdoctor": backup + "homzdoctor/",
                    "procad": "https://minagayid-procad-tooth-shape-research.static.hf.space/", "customs": "/customs/"}
    locales = ("en", "ar", "fr", "es", "ru", "hi", "zh-hans", "de")
    for locale in locales:
        prefix, landing = ("projects", "") if locale == "en" else (locale, locale + "/")
        index = Page(read(landing + "index.html"))
        must(not index.frames, "Localized hub should not start a third-party app")
        for slug, dest in destinations.items():
            path = f"{prefix}/{slug}/"
            must("/" + path in index.links, "Missing localized hub link")
            app_html = read(path + "index.html")
            app_page = Page(app_html)
            target = f'/customs/demo/{locale}/' if slug == 'customs' and locale in {'es', 'ru', 'hi', 'zh-hans', 'de'} else dest
            if slug == 'innovator' and locale in {'es', 'ru', 'hi', 'zh-hans', 'de'}:
                target = f'/innovator/demo/?lang={"zh-Hans" if locale == "zh-hans" else locale}'
            if locale in {'es', 'ru', 'hi', 'zh-hans', 'de'}:
                if slug == 'homzdoctor':
                    target = f'/homzdoctor/demo/?lang={locale}'
                elif slug == 'procad':
                    target = dest + f'?lang={locale}'
                elif slug == 'genopedia':
                    target = f'https://genopedia-structure-atlas.pages.dev/?lang={locale}'
            must(f"/install/{slug}/?lang={locale}" in app_page.links, "Missing project install link")
            must(target in app_page.links and not app_page.frames and f'lang="{locale}"' in app_html, "Localized app launch missing")
            must('/atlas-theme.js' in app_html and app_html.count('aria-current="page"') == 2, "Incorrect theme or selection state")
            must({f"/{'projects' if lang == 'en' else lang}/{slug}/" for lang in locales} <= set(app_page.links), "Language change loses selected project")
            must('id="atlas-locale"' in app_html and f'dir="{"rtl" if locale == "ar" else "ltr"}"' in app_html, "Missing language menu or incorrect script direction")
    for locale in ("es", "ru", "hi", "zh-hans", "de"):
        localized_customs = read(f"customs/demo/{locale}/index.html")
        customs_page = Page(localized_customs)
        must(f'lang="{locale}"' in localized_customs and "connect-src 'none'" in localized_customs, "Customs demo localization or offline policy missing")
        must(f"/install/customs/?lang={locale}" in customs_page.links, "Missing localized inline install link")
        must("/customs/" in customs_page.links and not customs_page.frames, "Arabic advanced fallback missing")
        must("/customs/demo/de/" in customs_page.links, "German journey missing from language switch")
    must("credentials:'omit'" in read("innovator/demo/app.js") and "PATENTSCOPE" in read("innovator/demo/index.html"), "Missing bounded research preview")
    releases = json.loads(read("install/releases.json"))
    must(set(releases) == set(destinations), "Wrong application list")
    for slug, row in releases.items():
        route = f"/install/{slug}/"
        html = read(route[1:] + "index.html")
        install_page = Page(html)
        must('id="atlas-install-language"' in html and 'id="atlas-theme"' in html, "Installed launch preferences missing")
        must(('data-scope' in html) == (slug == "procad"), "Incorrect offline scope notice")
        script = read("install/install.js")
        must("history.replaceState" in script and "localStorage.setItem(k,lang)" in script, "Install locale persistence missing")
        manifest = json.loads(read(route[1:] + "app.webmanifest"))
        must(manifest["id"] == manifest["start_url"] == route and manifest["display"] == "standalone", "Install identity changed")
        must({icon["sizes"] for icon in manifest["icons"]} == {"192x192", "512x512"}, "Missing PWA icons")
        must(all(bundle.read(x["src"][1:]).startswith(b"\x89PNG") for x in manifest["icons"]), "Bad PWA icon format")
        apk_path = "install/apk/" + row["filename"]
        apk = bundle.read(apk_path)
        must("/" + apk_path in install_page.links and hashlib.sha256(apk).hexdigest() == row["sha256"] and len(apk) == row["bytes"], "APK link or checksum mismatch")
        must(apk.startswith(b"PK\x03\x04"), "Unexpected APK format")
    must("Cache-Control: no-store" in read("_headers") and "cache:'no-store'" in read("install/sw.js"), "Install page freshness contract missing")
    must(Page(read("procad/index.html")).frames == ["https://minagayid-procad-tooth-shape-research.static.hf.space/"], "ProCAD origin changed")
    must(all("vercel.app" not in read(n).lower() for n in names if n.endswith(".html")), "Found a Vercel dependency")
    must(json.loads(read("_routes.json")) == {"version":1,"include":["/api/tariff"],"exclude":[]}, "Unexpected function routes")
    must("minagayid-procad-tooth-shape-research.static.hf.space" in read("_headers"), "ProCAD frame policy missing")
    must(all(n in names for n in ("customs/index.html", "customs/app.js", "customs/historical-rates-2022.json", "customs/duty-reference.html")), "Customs demo files missing")
    must("/data/en/" in root.links and "/data/" in Page(read("ar/index.html")).links, "Missing Atlas data-index link")
    for slug in ("innovator","genopedia","homzdoctor","procad","customs"):
        payload = json.loads(read(f"data/{slug}.json"))
        must(payload["project"] == slug and bool(payload["sources"]) and bool(payload["records"]), "Missing project data: " + slug)
        rows = list(csv.DictReader(StringIO(read(f"data/{slug}.csv").lstrip("\ufeff"))))
        must(len(rows) == len(payload["records"]) and all(r["project"] == slug for r in rows), "CSV and JSON records differ")
        must(all(r["record_url"].startswith("https://") and -1 == r["record_url"].find("vercel.app") for r in rows), "Unexpected data source URL")
    must(all('id="atlas-theme"' in read(path) for path in ("data/index.html","data/en/index.html")), "Data views lack shared theme")
    arabic, english = Page(read("data/index.html")), Page(read("data/en/index.html"))
    must("/data/en/" in arabic.links and "/data/" in english.links, "Missing bilingual navigation")
    for slug in ("innovator","genopedia","homzdoctor","procad","customs"):
        must(f"/data/{slug}.csv" in english.links and f"/data/{slug}.json" in english.links, "Missing English download")
    all_records = json.loads(read("data/innovator.json"))["records"]
    samples = [r for r in all_records if r["source"] in ("OpenAlex", "Europe PMC")]
    must(len(samples) >= 4 and all(r["date_or_version"] <= "2019-12-31" for r in samples), "Literature cutoff fixture regression")
    therapy = json.loads(read("data/homzdoctor.json"))["records"]
    must({"6690-2", "789-8", "4544-3", "777-3"} <= {r["id"] for r in therapy}, "Missing exact clinical terminology references")
    customs = json.loads(read("data/customs.json"))["records"]
    must(any(r["id"] == "0901.11.00" and "no duties" in r["scope"] for r in customs), "Missing US nomenclature snapshot")
    source_csv = list(csv.DictReader(StringIO(read("data/sources.csv").lstrip("\ufeff"))))
    must(len(source_csv) >= 20, "Missing project sources")
    must("credentials: \"omit\"" in read("data/uk-sample.js") and "0901110000" in read("data/uk-sample.js"), "Unexpected UK sample")
    print("PASS: five project CSV/JSON data exports and verified source registry.")
    print("PASS: five Atlas links, no Vercel dependency, existing Customs and ProCAD preserved.")
