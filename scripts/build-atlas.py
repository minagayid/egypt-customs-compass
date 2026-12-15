"""Build public Pages ZIP from the static demo and four independent app origins."""
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED
from html import escape
from sys import argv
import json
from importlib import import_module
make_data_assets = import_module('build-atlas-data').make_data_assets
make_hub_assets = import_module('build-atlas-hub').make_hub_assets
make_customs_locale_assets = import_module('build-customs-locales').make_customs_locale_assets
make_install_assets = import_module('build-install').make_install_assets
root = Path(__file__).resolve().parents[1]
LOCALES = list(json.loads((root / 'atlas-hub' / 'copy.json').read_text(encoding='utf-8')))
apps = [
    ("innovator","Innovator","Invention studio","Organize a local invention dossier and try public sample research.","https://atlas-workbench-backup.pages.dev/innovator/"),
    ("genopedia","Genopedia","Reference explorer","Look up curated public protein metadata and check its source.","https://atlas-workbench-backup.pages.dev/genopedia/"),
    ("homzdoctor","HomzDoctor","Fictional case demo","Try a fictional-case simulation. No patient data or clinical use.","https://atlas-workbench-backup.pages.dev/homzdoctor/"),
    ("procad","ProCAD","Dental research","Explore a tooth shape from paired views. Research only, without clinical or milling use.","https://minagayid-procad-tooth-shape-research.static.hf.space/"),
    ("customs","Egypt Customs Compass","محاكاة تجريبية","جرّب رحلة شحنة افتراضية من التصريح إلى الفحص والمؤشرات. لا يوجد دفع حقيقي.","")
]
def page(title,body):
    return f'''<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>{escape(title)} · Atlas Workbench</title><link rel="stylesheet" href="/atlas.css"><body>{body}</body></html>'''
brand = '<a class="brand" href="/"><i aria-hidden="true"></i>Atlas Workbench</a>'
css = """
*{box-sizing:border-box}body{margin:0;background:#f6f7f2;color:#132e30;font:16px/1.5 system-ui,sans-serif}
a{color:inherit;text-decoration:none}a:focus-visible{outline:4px solid #df7731;outline-offset:3px}
header,main{width:min(1100px,91vw);margin:auto}header,nav,.brand{display:flex;align-items:center;gap:10px}
header,nav{justify-content:space-between;border-bottom:1px solid #ced7d1;height:74px}.brand{font-weight:750;letter-spacing:-.5px}
i{display:block;width:24px;height:24px;background:repeating-linear-gradient(115deg,#12a88b 0 5px,transparent 5px 8px);border-radius:50%}
.hub-note{margin:0 0 1.15rem}.hub-note a, main>p>a{text-decoration:underline;text-underline-offset:.22em}
h1{font-size:clamp(32px,5vw,60px);line-height:1.08;letter-spacing:-.05em;margin:44px 0 32px}
section{display:grid;grid-template-columns:repeat(2,1fr);gap:16px;padding-bottom:40px}
section a{position:relative;padding:26px;border-radius:17px;border:1px solid #d5ddd6;background:white;transition:box-shadow .2s}
section a:hover{box-shadow:0 6px 22px #103f351a;border-color:#08997b}
small{font-size:13px;font-weight:650;color:#236b62}h2{margin:15px 0 6px;font-size:26px;letter-spacing:-.04em}
p{margin:0;max-width:53ch;opacity:.86}b{position:absolute;right:24px;top:22px;font-size:24px}
section a:first-child{grid-column:1/-1;color:white;background:radial-gradient(circle at 92% 115%,#108c78,transparent 38%),#0c3439;overflow:hidden}
section a:first-child:after{content:'';position:absolute;width:38%;aspect-ratio:1;top:-54%;right:5%;background:repeating-radial-gradient(ellipse,#8ff9ce66 0 1px,transparent 2px 14px);transform:skewX(-22deg);border-radius:50%}
section a:first-child small{color:#8bf2d2}section a:first-child h2{font-size:38px}
nav{height:48px;padding:0 2vw;font-size:14px}nav a:last-child{color:#165e52;text-decoration:underline}iframe{display:block;width:100%;height:calc(100vh - 48px);height:calc(100dvh - 48px);border:0;background:white}
@media(max-width:850px){section a:first-child:after{display:none}}@media(max-width:640px){section{grid-template-columns:1fr}section a{padding:21px}nav span{display:none}nav{font-size:13px}header small{display:none}}
"""
with ZipFile(argv[1], 'w', ZIP_DEFLATED) as z:
    z.writestr('atlas.css',css)
    for name, content in make_data_assets(root / 'atlas-data').items():
        z.writestr(name, content)
    z.writestr('_routes.json','{"version":1,"include":["/api/tariff","/api/research","/api/patent"],"exclude":[]}')
    for i,(slug,title,label,desc,url) in enumerate(apps,1):
        if slug in {"innovator", "genopedia", "homzdoctor"}:
            body = f'<header>{brand}</header><main><h1>{escape(title)}</h1><p>{escape(desc)}</p><p><a href="{escape(url, quote=True)}"><strong>Open the Cloudflare demo ↗</strong></a></p><p><a href="/data/#{slug}">Data sources</a></p></main>'
            z.writestr(slug + '/index.html', page(title, body))
        elif url:
            nav = f'<nav>{brand}<span>{title}</span><a href="{url}" target="_blank" rel="noopener noreferrer">Open directly ↗</a></nav>'
            z.writestr(slug+'/index.html',page(title,nav+f'<iframe title="{title}" src="{url}" referrerpolicy="no-referrer" allowfullscreen></iframe>'))
    for name, content in make_hub_assets(root / 'atlas-hub', apps).items():
        z.writestr(name, content)
    for name, content in make_customs_locale_assets(root / 'site' / 'demo').items():
        z.writestr(name, content)
    for filename in ("index.html", "app.js", "locale.js", "style.css"):
        path = root / "site" / "innovator-preview" / filename
        assert path.is_file() and not path.is_symlink()
        z.write(path, "innovator/demo/" + filename)
    for filename in ("index.html", "visit.js", "copy.js", "visit.css"):
        path = root / "site" / "homz-visits" / filename
        assert path.is_file() and not path.is_symlink()
        z.write(path, "homzdoctor/demo/" + filename)
    for name, content in make_install_assets(root / 'site' / 'install').items():
        z.writestr(name, content)
    not_found_links = ''.join(f'<li><a href="/projects/{slug}/">{escape(title)}</a></li>' for slug, title, *_ in apps)
    z.writestr('404.html', f'''<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="referrer" content="no-referrer">
<title>Page not found · Atlas Workbench</title>
<meta name="robots" content="noindex">
<link rel="canonical" href="https://atlasworkbench.pages.dev/404.html">
<link rel="icon" href="/favicon.ico" sizes="any">
<link rel="icon" type="image/svg+xml" href="/favicon.svg">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="stylesheet" href="/atlas-ui.css">
</head>
<body>
<a class="skip" href="#main">Skip to content</a>
<div class="wrap">
<header class="top">
<a class="wordmark" href="/"><span class="logo" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M3 19 12 4l9 15M7 15h10M3 19h18"/></svg></span>Atlas Workbench</a>
</header>
<main id="main" tabindex="-1" style="padding-block:3rem">
<h1 style="margin:0 0 .5rem;font-size:2rem">This page does not exist</h1>
<p style="color:var(--sub);margin:0 0 1.5rem">The address may have changed, or the page moved. Everything below is live.</p>
<ul style="line-height:2;padding-inline-start:1.1rem">
<li><a href="/">All projects</a></li>
{not_found_links}
<li><a href="/data/en/">Data sources</a></li>
</ul>
</main>
</div>
</body>
</html>''')
    redirects = ['/omzdoctor /homzdoctor/ 302']
    for _lang in [l for l in LOCALES if l != 'en']:
        for _slug in (a[0] for a in apps):
            redirects.append(f'/{_lang}/projects/{_slug}/   /{_lang}/{_slug}/   301')
    for _demo in ('innovator', 'homzdoctor'):
        for _lang in [l for l in LOCALES if l != 'en']:
            redirects.append(f'/{_demo}/demo/{_lang}/   /{_demo}/demo/?lang={_lang}   302')
    redirects.append('/customs/demo/ar/   /customs/   302')
    z.writestr('_redirects', '\n'.join(redirects) + '\n')
    headers = ('/*\n'
               '  Referrer-Policy: no-referrer\n'
               '  X-Content-Type-Options: nosniff\n'
               '  Strict-Transport-Security: max-age=31536000; includeSubDomains\n'
               '  Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=(), serial=(), hid=(), midi=()\n'
               '  X-Frame-Options: DENY\n'
               '  Cross-Origin-Opener-Policy: same-origin\n'
               '  Content-Security-Policy: base-uri \'none\'; object-src \'none\'; frame-ancestors \'none\'; frame-src '
               + ' '.join(url.split('/',3)[2] for slug,*_,url in apps if slug == 'procad' and url) + '\n'
               '/install/*\n  Cache-Control: no-store\n'
               '/install/apk/*\n  Content-Type: application/vnd.android.package-archive\n'
               '/favicon.ico\n  Cache-Control: public, max-age=31536000, immutable\n'
               '/favicon.svg\n  Cache-Control: public, max-age=31536000, immutable\n'
               '/apple-touch-icon.png\n  Cache-Control: public, max-age=31536000, immutable\n'
               '/og/*\n  Cache-Control: public, max-age=31536000, immutable\n'
               '/data/*.csv\n  Cache-Control: public, max-age=3600\n'
               '/data/*.json\n  Cache-Control: public, max-age=3600\n')
    z.writestr('_headers', headers)
    # Only previously reviewed web files can be distributed by the automated job.
    for name in ('index.html','app.js','styles.css','intake.css','intake.js','workflow.js',
                 'historical-rates-2022.json','historical-rates-2023.json','trade-context.js',
                 'demo-tariffs.js','reviewed-lines.json','duty-reference.html','duty-reference.js','duty-reference.css',
                 'duty-reference-page.js','assets/noto-OFL.txt','assets/port-said.jpg',
                 'assets/noto-sans-arabic-regular.woff','assets/noto-sans-arabic-bold.woff'):
        path = root/'site'/name
        assert path.is_file() and not path.is_symlink() and path.resolve().is_relative_to((root/'site').resolve()), name
        if path.is_file() and path.suffix in {'.html','.css','.js','.woff','.jpg','.json','.txt'}:
            z.write(path, 'customs/'+str(path.relative_to(root/'site')))
    # Static extras that no generator step produces: icons, share card, robots.
    static = root / 'site-static'
    if static.is_dir():
        for path in sorted(static.rglob('*')):
            if path.is_file() and not path.is_symlink():
                z.write(path, str(path.relative_to(static)))
        if (static / 'robots.txt').is_file():
            pass
        else:
            z.writestr('robots.txt', 'User-agent: *\nAllow: /\nDisallow: /install/apk/\n\nSitemap: https://atlasworkbench.pages.dev/sitemap.xml\n')
    else:
        z.writestr('robots.txt', 'User-agent: *\nAllow: /\nDisallow: /install/apk/\n\nSitemap: https://atlasworkbench.pages.dev/sitemap.xml\n')
    # Committed brand-hub pages under atlas-hub-site/ (the /hub/ and /ar/hub/ routes).
    hub_site = root / 'atlas-hub-site'
    if hub_site.is_dir():
        for path in sorted(hub_site.rglob('*')):
            if path.is_file() and not path.is_symlink():
                z.write(path, str(path.relative_to(hub_site)))
    # Sitemap from what this build actually wrote.
    urls = []
    for name in z.namelist():
        # The brand-hub pages are noindex, so they stay out of the sitemap.
        if name.endswith('.html') and name != '404.html' and not name.startswith(('hub/', 'ar/hub/')):
            urls.append('https://atlasworkbench.pages.dev/' + (name[:-len('index.html')] if name.endswith('index.html') else name))
    urls = sorted(set(urls))
    z.writestr('sitemap.xml', '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
               + ''.join(f'  <url><loc>{escape(u)}</loc></url>\n' for u in urls)
               + '</urlset>\n')
    assert all(slug+'/index.html' in z.namelist() for slug,*_ in apps)
