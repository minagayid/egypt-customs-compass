"""Generate read-only public Atlas reference pages and CSV/JSON from a checked-in catalog."""
import csv
from html import escape
from io import StringIO
import json
from pathlib import Path
from urllib.parse import urlsplit

NAMES = {"innovator": "Innovator", "genopedia": "GenoPedia", "homzdoctor": "HomzDoctor", "procad": "ProCAD / MedCAD", "customs": "بوصلة الجمارك"}
SUMMARY = {
    "innovator": "أبحاث وببليوغرافيا وبراءات مرجعية. عينة بحث، مش بحث جدة كامل.",
    "genopedia": "بيانات مراجع بشرية عامة فقط: معرّفات وإصدار ومرجع بنية تجريبية.",
    "homzdoctor": "روابط مراجع رسمية للتثقيف والمراجعة المهنية فقط. لا بيانات مرضى أو تشخيص أو جرعات أو وصفات.",
    "procad": "فهرس بيانات تقييم: الفرق بين الأشعات المقاسة والإسقاطات الاصطناعية. لا ملفات أشعة ولا اعتماد سريري.",
    "customs": "قنوات التعريفة الرسمية لخمس وجهات. لا حساب جمارك أو ضرايب أو توصية تصنيف."
}
EN_SUMMARY = {
    "innovator": "Research and patent reference metadata. These samples are not a complete prior-art or novelty search.",
    "genopedia": "Curated public human protein reference identifiers, versions and experimental structure metadata.",
    "homzdoctor": "Official education and clinician reference links only. No patient data, diagnosis or prescription.",
    "procad": "Research dataset catalog: measured radiographs and synthetic projections are distinct. No images or clinical validation.",
    "customs": "Official tariff sources for five destinations. No duty, tax, or classification advice."
}
REC = ("project", "source", "id", "label", "date_or_version", "scope", "record_url", "retrieved", "kind", "source_query")
SRC = ("project", "source", "use", "status", "access", "limits", "url")

def safe_url(value):
    p = urlsplit(value)
    if p.scheme != "https" or not p.hostname or p.username or p.password or p.port not in (None, 443):
        raise ValueError("Unexpected URL in public catalog")
    return escape(value, quote=True)

def spreadsheet(value):
    s = str(value)
    return "'" + s if s.lstrip().startswith(("=", "+", "-", "@")) or s.startswith(("\t", "\r", "\n")) else s

def csv_text(rows, fields):
    s = StringIO()
    w = csv.DictWriter(s, fieldnames=fields)
    w.writeheader()
    for row in rows:
        w.writerow({f: spreadsheet(row.get(f, "")) for f in fields})
    return "\ufeff" + s.getvalue()

def make_data_assets(base):
    base = Path(base)
    k = json.loads((base / "catalog.json").read_text())
    projects = k["projects"]
    if set(projects) != set(NAMES):
        raise ValueError("Unexpected set of projects in catalog")
    outputs = {}
    all_sources, all_records, sections = [], [], []
    for slug, label in NAMES.items():
        section = projects[slug]
        sources = [dict(x, project=slug) for x in section["sources"]]
        records = section["records"]
        for x in records:
            safe_url(x["record_url"])
            if x["source_query"]:
                safe_url(x["source_query"])
            if x["project"] != slug:
                raise ValueError("Record project mismatch")
        all_sources.extend(sources)
        all_records.extend(records)
        outputs[f"data/{slug}.json"] = json.dumps({
            "schema_version": k["schema_version"], "as_of": k["as_of"], "project": slug,
            "note_ar": SUMMARY[slug], "sources": sources, "records": records,
            **({"paper_snapshot": k["paper_snapshot"]} if slug == "innovator" else {})
        }, ensure_ascii=False, indent=2)
        outputs[f"data/{slug}.csv"] = csv_text(records, REC)
        items = "".join(
            f'<li><a href="{safe_url(x["url"])}" rel="noreferrer"><strong>{escape(x["source"])}</strong></a> · {escape(x["use"])}'
            f'<span class="status">{escape(x["status"])} · {escape(x["access"])}</span><small>{escape(x["limits"])}</small></li>'
            for x in sources
        )
        live = ""
        if slug == "customs":
            live = ('<p><button id="uk-lookup" type="button">جرّب وصف بند 0901110000 من HMRC</button></p>'
                    '<p id="uk-result" role="status">الطلب يرسل رقم البند التجريبي فقط. لا رسوم أو حسابات.</p>')
        sections.append(
            f'<section id="{slug}"><h2>{escape(label)}</h2><p>{escape(SUMMARY[slug])}</p>'
            f'<div class="outputs"><a class="asset" href="./{slug}.csv" download aria-label="CSV لمشروع {escape(label)}">CSV · {len(records)} سجلات</a>'
            f'<a class="asset" href="./{slug}.json" aria-label="JSON لمشروع {escape(label)}">JSON · مصادر وسجلات</a></div>'
            f'{live}<details open><summary>{len(sources)} مصادر</summary><ul dir="ltr" class="sources">{items}</ul></details></section>'
        )
    outputs["data/sources.csv"] = csv_text(all_sources, SRC)
    outputs["data/records.csv"] = csv_text(all_records, REC)
    outputs["data/style.css"] = (base / "style.css").read_text()
    outputs["data/uk-sample.js"] = (base / "uk-sample.js").read_text()
    def english_section(slug):
        catalog = projects[slug]
        label = 'Customs Compass' if slug == 'customs' else NAMES[slug]
        sources = ''.join(
            f'<li><a href="{safe_url(row["url"])}" rel="noreferrer"><strong>{escape(row["source"])}</strong></a> · {escape(row["use"])}'
            f'<span class="status">{escape(row["status"])} · {escape(row["access"])}</span><small>{escape(row["limits"])}</small></li>'
            for row in catalog["sources"]
        )
        return (f'<section id="{slug}"><h2>{escape(label)}</h2><p>{escape(EN_SUMMARY[slug])}</p>'
                f'<div class="outputs"><a class="asset" href="/data/{slug}.csv" download aria-label="CSV for {escape(label)}">CSV · {len(catalog["records"])} records</a>'
                f'<a class="asset" href="/data/{slug}.json" aria-label="JSON for {escape(label)}">JSON · Sources and records</a></div>'
                f'<details open><summary>{len(catalog["sources"])} sources</summary><ul class="sources">{sources}</ul></details></section>')
    html_en = "".join(map(english_section, NAMES))
    navbar_en = "".join(f'<li><a href="#{key}">{escape("Customs Compass" if key == "customs" else name)}</a></li>' for key, name in NAMES.items())
    outputs["data/en/index.html"] = f'''<!doctype html><html lang="en" dir="ltr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="referrer" content="no-referrer"><meta http-equiv="Content-Security-Policy" content="default-src 'self'; connect-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'">
<title>Data sources | Atlas Workbench</title><script src="/atlas-theme.js"></script><link rel="stylesheet" href="/data/style.css"></head>
<body><header><a href="/">Back to Atlas</a> · <a href="/data/" lang="ar">العربية</a><label>Theme<select id="atlas-theme"><option value="system">System</option><option value="light">Light</option><option value="dark">Dark</option></select></label></header><main><h1>Atlas data sources</h1>
<p class="note">{len(all_sources)} sources and {len(all_records)} reference records as of <bdi>{escape(k["as_of"])}</bdi>. Live connections, verified snapshots and manual links are labeled separately.</p>
<nav aria-label="Projects"><ul>{navbar_en}</ul></nav><div class="outputs"><a class="asset" href="/data/sources.csv" download>Source catalog CSV</a><a class="asset" href="/data/records.csv" download>Reference records CSV</a></div>
{html_en}</main></body></html>'''
    navbar = "".join(f'<li><a href="#{k}">{escape(v)}</a></li>' for k, v in NAMES.items())
    outputs["data/index.html"] = f'''<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="referrer" content="no-referrer"><meta http-equiv="Content-Security-Policy" content="default-src 'self'; connect-src https://www.trade-tariff.service.gov.uk; object-src 'none'; base-uri 'none'; form-action 'none'">
<title>مصادر البيانات | أطلس</title><script src="/atlas-theme.js"></script><link rel="stylesheet" href="./style.css"><script src="./uk-sample.js" defer></script></head>
<body><header><a href="/ar/">الرجوع لأطلس</a> · <a href="/data/en/" lang="en">English</a><label>المظهر<select id="atlas-theme"><option value="system">حسب الجهاز</option><option value="light">فاتح</option><option value="dark">داكن</option></select></label></header><main><h1>مصادر بيانات أطلس</h1><p class="note">مرجع لكل مشروع: {len(all_sources)} قناة و{len(all_records)} سجل أو عينة مرجعية حتى <bdi>{escape(k["as_of"])}</bdi>. بنفرّق بين الاتصال المباشر واللقطة واللينك اليدوي.</p>
<nav aria-label="المشاريع"><ul>{navbar}</ul></nav><div class="outputs"><a class="asset" href="./sources.csv" download>فهرس المصادر CSV</a><a class="asset" href="./records.csv" download>السجلات CSV</a></div>
{"".join(sections)}</main></body></html>'''
    return outputs
