"""Generate localized Atlas navigation without changing application origins."""
from html import escape
from importlib import import_module
install_label = import_module("build-install").INSTALL_COPY
import json

SHAPES = {
    "atlas": '<path d="M3 19 12 4l9 15M7 15h10M3 19h18"/>',
    "innovator": '<path d="M12 2v4m0 12v4M2 12h4m12 0h4M7 7l10 10M17 7 7 17"/><circle cx="12" cy="12" r="5"/>',
    "genopedia": '<path d="M5 3c0 10 14 8 14 18M19 3c0 10-14 8-14 18M7 6h10M6 18h12"/>',
    "homzdoctor": '<path d="M4 4h16v16H4zM12 7v10m-5-5h10"/>',
    "procad": '<path d="m12 2 9 5v10l-9 5-9-5V7zm0 20V12m9-5-9 5-9-5"/>',
    "customs": '<path d="M3 5h18v14H3zM3 9h18m-13 6h3m3 0h3"/>',
}
LOCALES = {"en": "English", "ar": "العربية", "fr": "Français", "es": "Español",
           "ru": "Русский", "hi": "हिन्दी", "zh-hans": "简体中文", "de": "Deutsch"}
LANG_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6"><circle cx="12" cy="12" r="8"/><ellipse cx="12" cy="12" rx="3.5" ry="8"/><path d="M4 12h16"/></svg>'
HOMZ_BACKUP_LABEL = {
    "en":"Older research preview (English)", "ar":"المعاينة البحثية القديمة (بالإنجليزي)",
    "fr":"Ancien aperçu de recherche (anglais)", "es":"Vista previa de investigación anterior (inglés)",
    "ru":"Предыдущая исследовательская версия (английский)", "hi":"पुराना शोध पूर्वावलोकन (अंग्रेज़ी)",
    "zh-hans":"旧版研究预览（英语）", "de":"Ältere Forschungsvorschau (Englisch)",
}
THEME_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6"><circle cx="12" cy="12" r="8"/><path d="M12 4v16a8 8 0 0 0 0-16Z" fill="currentColor" stroke="none"/></svg>'
CHEVRON = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2"><path d="m7 10 5 5 5-5"/></svg>'

def icon(name):
    return ('<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" '
            'stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">'
            + SHAPES[name] + '</svg>')


SCOPE_EN = {
    "innovator": "This page opens the demo: the dossier form and a live Crossref paper search. The full Innovator Studio is not running. Patent lookup is a set of manual links, not a connected search.",
    "genopedia": "Metadata only, read live from UniProtKB. There is no structure viewer or sequence workspace on this page.",
    "homzdoctor": "The demo organizes visit notes. It does not triage, score risk, or contact anyone, and it accepts no patient data.",
    "procad": "Two-view shape estimate, computed in the browser. Research only, no clinical or milling use. The Android file is a web wrapper around this page; Install web app is the better option.",
    "customs": "The English demo replays one fixed shipment from declaration to release. The Arabic demo has the trader, examiner and ministry forms.",
}

def route(lang, project=None):
    if lang == "en":
        return "/" if project is None else f"/projects/{project}/"
    return f"/{lang}/" if project is None else f"/{lang}/{project}/"

def make_hub_assets(base, apps):
    copy = json.loads((base / "copy.json").read_text())
    targets = {slug: (url or "/customs/") for slug, _, _, _, url in apps}
    assert set(LOCALES) == set(copy)
    assets = {"atlas-ui.css": (base / "style.css").read_text(), "atlas-theme.js": (base / "theme.js").read_text()}
    for lang in LOCALES:
        text = copy[lang]
        (all_label, eyebrow, main_title, main_desc, projects_label, langs_label, theme_label,
         system, light, dark, open_app, sources, note, skip, back, tariffs) = map(escape, text["ui"])
        scope_label = escape((text.get("ui_extra") or {}).get("scope", "Scope"))
        assert set(text["projects"]) == set(targets)
        for slug in [None, *targets]:
            dir_attr = "rtl" if lang == "ar" else "ltr"
            active = ' aria-current="page"'
            data_root = "/data/" if lang == "ar" else "/data/en/"
            data_link = f'{data_root}#{slug}' if slug else data_root
            lang_nav = "".join(
                f'<a href="{route(l, slug)}" lang="{l}" hreflang="{l}"{active if l == lang else ""}>{label}</a>'
                for l, label in LOCALES.items()
            )
            tabs = f'<li><a href="{route(lang)}"{active if not slug else ""}>{all_label}</a></li>' + "".join(
                f'<li><a href="{route(lang,item)}"{active if slug == item else ""}>{icon(item)}{escape(text["projects"][item][0])}</a></li>'
                for item in targets
            )
            brand = f'<a class="wordmark" href="{route(lang)}"><span class="logo">{icon("atlas")}</span><bdi>Atlas Workbench</bdi></a>'
            nav = f'<nav class="tabbar" aria-label="{projects_label}"><ul>{tabs}</ul></nav>'
            info = ''
            scope = ((text.get("scope") or {}).get(slug) or SCOPE_EN.get(slug)) if slug else None
            if slug:
                title, heading, desc, limitation = map(escape, text["projects"][slug])
                target = f'/customs/demo/{lang}/' if slug == "customs" and lang != "ar" else targets[slug]
                if slug in ('innovator', 'homzdoctor'):
                    # The localized tool page, and the notice page where a language has none. The
                    # old /<slug>/demo/?lang=<code> redirects to the English landing and ignores
                    # the parameter, so a German reader opened an English tool.
                    target = ('/' + lang if lang != 'en' else '') + '/' + slug + '/'
                if slug == 'procad':
                    target = targets[slug] + f'?lang={lang}'
                elif slug == 'genopedia':
                    # Its own page on this site, not the structure viewer: the viewer is a
                    # different tool with no way back to the lookup.
                    target = ('/' + lang if lang != 'en' else '') + '/genopedia/'
                actions = (f'<a class="primary" href="{escape(target,quote=True)}">{open_app}</a>'
                           f'<a href="{data_link}">{sources}</a><a href="/install/{slug}/?lang={lang}">{escape(install_label[lang][0])}</a>')
                scope_line = f'<p><strong>{scope_label}.</strong> {escape(scope)}</p>' if scope else ""
                info = f'<section class="note" aria-label="{note}"><p><strong>{note}.</strong> {limitation}</p>{scope_line}<a href="{route(lang)}">{back}</a></section>'
                if slug == 'homzdoctor':
                    backup = escape(targets[slug], quote=True)
                    label = escape(HOMZ_BACKUP_LABEL[lang])
                    actions += f'<a href="{backup}" hreflang="en">{label}</a>'
                glyph = slug
            else:
                title, heading, desc = main_title, eyebrow, main_desc
                trade = 'https://atlas-workbench-backup.pages.dev/trade/' + ('ar/' if lang == "ar" else '')
                actions = f'<a class="primary" href="{data_link}">{sources}</a><a href="{trade}">{tariffs}</a>'
                glyph = "atlas"
                cards=[]
                for item in targets:
                    label, topic, description, _ = map(escape, text["projects"][item])
                    cards.append(f'<a class="card {item}" href="{route(lang,item)}"><span class="card-icon">{icon(item)}</span>'
                                 f'<span class="eyebrow">{topic}</span><h2>{label}</h2><p>{description}</p></a>')
                info = '<section class="projects" aria-label="' + projects_label + '">' + ''.join(cards) + '</section>'
            alts = ''.join(f'<link rel="alternate" hreflang="{l}" href="{route(l,slug)}">' for l in LOCALES)
            # The data catalogue is bilingual; label the destination explicitly.
            en_data_label = ' hreflang="en"' if lang not in {"en", "ar"} else ''
            foreign_sources = sources + (' (EN)' if en_data_label else '')
            actions = actions.replace(f'>{sources}</a>', f'>{foreign_sources}</a>')
            page_title = f"{title} · Atlas Workbench"
            meta_desc = (desc if slug else main_desc).strip()
            if len(meta_desc) > 158:
                meta_desc = meta_desc[:155].rsplit(" ", 1)[0] + "\u2026"
            canonical_path = route(lang, slug)
            result = f'''<!doctype html><html lang="{lang}" dir="{dir_attr}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="referrer" content="no-referrer">
<meta http-equiv="Content-Security-Policy" content="default-src 'self'; connect-src 'none'; frame-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'"><title>{page_title}</title>
<meta name="description" content="{meta_desc}">
<link rel="canonical" href="https://atlasworkbench.pages.dev{canonical_path}">{alts}
<link rel="icon" href="/favicon.ico" sizes="any"><link rel="icon" type="image/svg+xml" href="/favicon.svg"><link rel="apple-touch-icon" href="/apple-touch-icon.png">
<meta property="og:type" content="website"><meta property="og:site_name" content="Atlas Workbench">
<meta property="og:title" content="{page_title}"><meta property="og:description" content="{meta_desc}">
<meta property="og:url" content="https://atlasworkbench.pages.dev{canonical_path}"><meta property="og:image" content="https://atlasworkbench.pages.dev/og/atlas-workbench.png">
<meta name="twitter:card" content="summary_large_image">
<script src="/atlas-theme.js"></script><link rel="stylesheet" href="/atlas-ui.css"></head>
<body><a class="skip" href="#main">{skip}</a><header class="wrap top">{brand}<div class="tools"><details class="locale-menu" id="atlas-locale">
<summary aria-label="{langs_label}: {LOCALES[lang]}">{LANG_ICON}<bdi lang="{lang}">{LOCALES[lang]}</bdi>{CHEVRON}</summary>
<nav class="langs" aria-label="{langs_label}">{lang_nav}</nav></details>
<div class="theme-control">{THEME_ICON}<label class="visually-hidden" for="atlas-theme">{theme_label}</label><select id="atlas-theme"><option value="system">{system}</option><option value="light">{light}</option><option value="dark">{dark}</option></select>{CHEVRON}</div></div></header><div class="wrap">{nav}
<main id="main" tabindex="-1"><section class="hero {slug or 'overview'}"><div><span class="eyebrow">{heading}</span><h1>{title}</h1><p>{desc}</p><div class="actions">{actions}</div></div><div class="hero-art" aria-hidden="true">{icon(glyph)}</div></section>{info}</main>
<footer><a href="{data_link}"{en_data_label}>{foreign_sources}</a></footer></div></body></html>'''
            assets[route(lang, slug).lstrip("/") + "index.html"] = result
    return assets
