"""Build per-project, network-current install pages and checked Android preview links."""
from html import escape
from pathlib import Path
import hashlib
import json

# install CTA, open app, prompt, APK download, browser fallback, update scope, Android scope
INSTALL_COPY = {
'en':('Install or download','Open project','Install web app','Download Android APK','If there’s no install prompt, use your browser menu → Install app or Add to Home Screen.','The installed web shortcut opens the current online version. An offline APK does not update itself.','Android review build · manual install · not a store release.'),
'ar':('ثبّت أو نزّل','افتح المشروع','ثبّت نسخة الويب','نزّل APK لأندرويد','لو زر التثبيت ما ظهرش، افتح قائمة المتصفح واختار تثبيت التطبيق أو إضافة للشاشة الرئيسية.','اختصار الويب بيفتح آخر نسخة منشورة لما تكون متصل. ملف APK الأوفلاين ما بيتحدّثش لوحده.','نسخة Android تجريبية بتثبيت يدوي، مش إصدار متجر.'),
'fr':('Installer ou télécharger','Ouvrir le projet','Installer l’application web','Télécharger l’APK Android','Sans invite, utilisez Installer ou Ajouter à l’écran d’accueil dans votre navigateur.','Le raccourci web ouvre la dernière version en ligne. L’APK hors connexion ne se met pas à jour seul.','Version Android d’évaluation, à installer manuellement, hors boutique.'),
'es':('Instalar o descargar','Abrir proyecto','Instalar aplicación web','Descargar APK para Android','Si no aparece el aviso, usa Instalar o Añadir a la pantalla de inicio en el menú del navegador.','El acceso web instalado abre la versión en línea actual. El APK sin conexión no se actualiza solo.','Versión de evaluación para Android, de instalación manual y fuera de la tienda.'),
'ru':('Установить или скачать','Открыть проект','Установить веб-приложение','Скачать APK для Android','Если приглашение не появится, выберите «Установить» или «Добавить на главный экран» в меню браузера.','Ярлык открывает актуальную онлайн-версию. Офлайн-APK не обновляется автоматически.','Тестовая сборка Android, ручная установка, не из магазина.'),
'hi':('इंस्टॉल या डाउनलोड करें','प्रोजेक्ट खोलें','वेब ऐप इंस्टॉल करें','Android APK डाउनलोड करें','अगर विकल्प न दिखे, ब्राउज़र मेनू में इंस्टॉल करें या होम स्क्रीन पर जोड़ें चुनें।','वेब शॉर्टकट मौजूदा ऑनलाइन संस्करण खोलता है। ऑफ़लाइन APK अपने आप अपडेट नहीं होता।','Android समीक्षा संस्करण, मैन्युअल इंस्टॉल, ऐप स्टोर रिलीज़ नहीं।'),
'zh-hans':('安装或下载','打开项目','安装网页应用','下载 Android APK','如果没有安装提示，请在浏览器菜单中选择安装应用或添加到主屏幕。','已安装的网页快捷方式打开当前在线版本。离线 APK 不会自动更新。','Android 测试版，需手动安装，不是应用商店版本。'),
'de':('Installieren oder herunterladen','Projekt öffnen','Web-App installieren','Android-APK herunterladen','Falls kein Installationsdialog erscheint, wähle im Browsermenü „Installieren“ oder „Zum Startbildschirm hinzufügen“.','Die Web-App öffnet die aktuelle Online-Version. Das Offline-APK aktualisiert sich nicht automatisch.','Android-Testversion zur manuellen Installation, kein Store-Release.'),
}
LANG_NAMES = {"en":"English","ar":"العربية","fr":"Français","es":"Español","ru":"Русский","hi":"हिन्दी","zh-hans":"简体中文","de":"Deutsch"}
PROCAD_SCOPE = {
 "en":"ProCAD’s APK contains offline references. The 3D viewer opens online.",
 "ar":"ملف ProCAD فيه مراجع أوفلاين. عارض 3D بيفتح على الإنترنت.",
 "fr":"L’APK de ProCAD contient des références hors connexion. La visionneuse 3D s’ouvre en ligne.",
 "es":"El APK de ProCAD incluye referencias sin conexión. El visor 3D se abre en línea.",
 "ru":"В APK ProCAD входят офлайн-справочники. 3D-просмотр открывается онлайн.",
 "hi":"ProCAD APK में ऑफ़लाइन संदर्भ हैं। 3D व्यूअर ऑनलाइन खुलता है।",
 "zh-hans":"ProCAD APK 包含离线参考资料。3D 查看器需联网打开。",
 "de":"Das ProCAD-APK enthält Offline-Referenzen. Der 3D-Viewer wird online geöffnet.",
}
APPS = {
 "innovator": ("Innovator", "Innovator_Review.apk", "#284983"),
 "genopedia": ("GenoPedia", "GenoPedia_Review.apk", "#196154"),
 "homzdoctor": ("HomzDoctor", "HomzDoctor_Review.apk", "#6f3e66"),
 "procad": ("ProCAD", "ProCAD_Review.apk", "#2c5671"),
 "customs": ("Customs Compass", "Customs_Compass_Review.apk", "#715122"),
}
INDEX_PATH = "/install/"
def destination(slug,lang):
    code = "zh-Hans" if lang == "zh-hans" and slug == "innovator" else lang
    if slug == "genopedia":
        return "https://genopedia-structure-atlas.pages.dev/?lang=" + lang
    if slug == "procad":
        return "https://minagayid-procad-tooth-shape-research.static.hf.space/?lang=" + lang
    if slug == "customs":
        return f"/customs/demo/{lang}/" if lang in {"es","ru","hi","zh-hans","de"} else "/customs/"
    if slug == "innovator" and lang in {"ar","fr"}:
        return "https://atlas-workbench-backup.pages.dev/innovator/"
    return f"/{slug}/demo/?lang={code}"

def make_install_assets(base):
    base=Path(base)
    releases=json.loads((base/"releases.json").read_text())
    labels=json.loads((base.parents[1]/"atlas-hub"/"copy.json").read_text())
    options="".join(f'<option value="{k}" lang="{k}">{escape(v)}</option>' for k,v in LANG_NAMES.items())
    prefs={lang:labels[lang]["ui"][5:10] for lang in INSTALL_COPY}
    assert set(releases)==set(APPS)
    assets={f"install/{f}":(base/f).read_text() for f in ("install.js","install.css","sw.js")}
    assets["install/releases.json"]=json.dumps(releases,ensure_ascii=False)
    for slug,(title,filename,color) in APPS.items():
        path=base/"apk"/filename
        apk=path.read_bytes()
        row=releases[slug]
        assert filename==row["filename"] and row["bytes"]==len(apk) and row["sha256"]==hashlib.sha256(apk).hexdigest()
        assert apk[:4]==b"PK\x03\x04" and len(apk)<1_000_000
        assets["install/apk/"+filename]=apk
        for size in (192,512):
            n=f"icons/{slug}-{size}.png"
            assets["install/"+n]=(base/n).read_bytes()
        icons=[{"src":f"/install/icons/{slug}-{size}.png","sizes":f"{size}x{size}","type":"image/png","purpose":"any"} for size in (192,512)]
        route=f"/install/{slug}/"
        assets[route[1:]+"app.webmanifest"]=json.dumps({"name":title,"short_name":title,"id":route,"start_url":route,"scope":"/","display":"standalone","background_color":"#f6f7fa","theme_color":color,"icons":icons})
        data={"copy":INSTALL_COPY,"prefs":prefs,"scope":PROCAD_SCOPE if slug=="procad" else None,"targets":{l:destination(slug,l) for l in INSTALL_COPY}}
        assets[route[1:]+"settings.js"]="window.ATLAS_INSTALL="+json.dumps(data,ensure_ascii=False).replace("<","\\u003c")+";"
        a,b,c,d,e,f,g=map(escape,INSTALL_COPY["en"])
        scope = f'<p data-scope>{escape(PROCAD_SCOPE["en"])}</p>' if slug == "procad" else ""
        assets[route[1:]+"index.html"]=f'''<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="referrer" content="no-referrer">
<meta http-equiv="Content-Security-Policy" content="default-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'">
<title>{escape(title)} · Atlas Workbench</title><link rel="manifest" href="./app.webmanifest"><link rel="apple-touch-icon" href="/install/icons/{slug}-192.png">
<link rel="stylesheet" href="/atlas-ui.css"><link rel="stylesheet" href="/install/install.css"><script src="/atlas-theme.js"></script><script src="./settings.js" defer></script><script src="/install/install.js" defer></script></head>
<body><header class="wrap top"><a class="wordmark" href="/">Atlas Workbench</a><div class="install-prefs" id="install-prefs" hidden>
<label><span data-pref="0">Language</span><select id="atlas-install-language">{options}</select></label>
<label><span data-pref="1">Appearance</span><select id="atlas-theme"><option value="system" data-pref="2">System</option><option value="light" data-pref="3">Light</option><option value="dark" data-pref="4">Dark</option></select></label></div></header><main class="wrap install"><section class="note">
<img src="/install/icons/{slug}-192.png" alt="" width="68" height="68"><span class="eyebrow" data-copy="0">{a}</span><h1>{escape(title)}</h1>
<p data-copy="5">{f}</p><div class="install-actions"><a class="open" id="open" href="{escape(destination(slug,'en'),quote=True)}" data-copy="1">{b}</a><button id="prompt" hidden type="button" data-copy="2">{c}</button>
<a id="apk" download="{filename}" href="/install/apk/{filename}" data-copy="3">{d}</a></div>
<p id="instructions" data-copy="4">{e}</p><p data-copy="6">{g}</p>{scope}<details class="version"><summary>APK · {escape(row["version"])}</summary><p><bdi>{escape(row["sha256"])}</bdi></p></details>
</section></main></body></html>'''
    return assets
