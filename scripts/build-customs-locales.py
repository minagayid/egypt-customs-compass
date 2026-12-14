"""Build the isolated multilingual Customs Compass journey without changing the Arabic pilot."""
from html import escape
import json

LANGUAGES = {"en": "English", "fr": "Français", "es": "Español", "ru": "Русский", "hi": "हिन्दी", "zh-hans": "简体中文", "de": "Deutsch"}

def make_customs_locale_assets(base):
    copy = json.loads((base / "copy.json").read_text())
    assert set(copy) == set(LANGUAGES)
    result = {f"customs/demo/{n}": (base / n).read_text() for n in ("style.css", "demo.js")}
    for lang, row in copy.items():
        assert len(row["labels"]) == len(row["states"]) == 6 and len(row["roles"]) == 3
        assert len(row["breakdown"]) == 7
        breakdown = [escape(label) for label in row["breakdown"]]
        breakdown_items = "".join(f'<dt>{label}</dt><dd data-breakdown="{name}"></dd>' for name, label in zip(("value", "freight", "insurance", "customsValue", "duty", "vat"), breakdown[1:]))
        text = {key: escape(value) for key, value in row.items() if isinstance(value, str)}
        links = "".join(
            f'<a href="/customs/demo/{code}/" lang="{code}" hreflang="{code}"' +
            (' aria-current="page"' if code == lang else "") + f'>{label}</a>'
            for code, label in LANGUAGES.items()
        )
        roles = "".join(f'<section class="panel" id="customs-stage-{i}"><h2>{escape(label)}</h2></section>'
                        for i, label in enumerate(row["roles"]))
        # Data only: escape '<' to prevent an injected closing script element.
        serialized = json.dumps(row, ensure_ascii=False, separators=(",", ":")).replace("<", r"\u003c")
        hub = "/projects/customs/" if lang == "en" else f"/{lang}/customs/"
        result[f"customs/demo/{lang}/index.html"] = f'''<!doctype html><html lang="{lang}" dir="ltr"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="referrer" content="no-referrer">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'">
<title>{text["title"]} · Atlas Workbench</title>
<link rel="stylesheet" href="/customs/demo/style.css"><script src="/customs/workflow.js" defer></script><script src="/customs/demo-tariffs.js" defer></script><script src="/customs/demo/demo.js" defer></script>
<script type="application/json" id="customs-demo-copy">{serialized}</script>
</head><body><header><a href="{hub}">{text["back"]}</a><nav aria-label="{text["language"]}">{links}</nav></header>
<main><h1>{text["title"]}</h1><p>{text["subtitle"]}</p><p class="warning">{text["warning"]}</p>
<div class="overview"><section class="panel"><h2>{text["shipment"]}</h2><dl><dt>{text["product"]}</dt><dd>{text["code"]}: <bdi>481910</bdi></dd><dt>{text["tax"]}</dt><dd id="customs-quote"></dd></dl></section>
<section class="panel"><h2>{text["status"]}</h2><p id="customs-status" role="status" aria-live="polite"></p></section>
<section class="panel"><h2>{text["metrics"]}</h2><dl><dt>{text["releaseCount"]}</dt><dd id="customs-count"></dd></dl></section></div>
<div class="stages">{roles}</div><details id="customs-breakdown" class="panel" hidden><summary>{breakdown[0]}</summary><dl>{breakdown_items}</dl></details><section class="panel"><h2>{text["history"]}</h2><ol id="customs-history"></ol><button id="customs-reset" type="button">{text["restart"]}</button></section></main>
<footer><a href="/install/customs/?lang={lang}">{text["install"]}</a><a href="/customs/" hreflang="ar">{text["advanced"]}</a><a href="/data/en/#customs" hreflang="en">{text["sources"]}</a></footer></body></html>'''
    return result
