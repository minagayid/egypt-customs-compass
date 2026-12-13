"""Verify the local public bundle; never request a deployed website."""
from html.parser import HTMLParser
from pathlib import PurePosixPath
from sys import argv
from zipfile import ZipFile
import json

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
    must(not root.frames and "/customs/" in root.links and "/procad/" in root.links, "Homepage routing changed unexpectedly")
    backup = "https://atlas-workbench-backup.pages.dev/"
    for slug in ("innovator", "genopedia", "homzdoctor"):
        url = backup + slug + "/"
        old_route = Page(read(slug + "/index.html"))
        must(url in root.links and url in old_route.links, "Missing direct backup route: " + slug)
        must(not old_route.frames, "Unexpected iframe for " + slug)
    must(Page(read("procad/index.html")).frames == ["https://minagayid-procad-tooth-shape-research.static.hf.space/"], "ProCAD origin changed")
    must(all("vercel.app" not in read(n).lower() for n in names if n.endswith(".html")), "Found a Vercel dependency")
    must(json.loads(read("_routes.json")) == {"version":1,"include":["/api/tariff"],"exclude":[]}, "Unexpected function routes")
    must("minagayid-procad-tooth-shape-research.static.hf.space" in read("_headers"), "ProCAD frame policy missing")
    must(all(n in names for n in ("customs/index.html", "customs/app.js", "customs/historical-rates-2022.json", "customs/duty-reference.html")), "Customs demo files missing")
    print("PASS: five Atlas links, no Vercel dependency, existing Customs and ProCAD preserved.")
