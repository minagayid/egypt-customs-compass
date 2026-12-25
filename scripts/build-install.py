"""Build per-project, network-current install pages and checked Android preview links."""
from html import escape
from pathlib import Path
import hashlib
import json
import re

# install CTA, open app, prompt, APK download, browser fallback, update scope, Android scope
INSTALL_COPY = {
'en':('Install or download','Open project','Install web app','Download Android APK','If there’s no install prompt, use your browser menu → Install app or Add to Home Screen.','The installed web shortcut opens the current online version. An offline APK does not update itself.','Android review build · manual install · not a store release.', 'Review build, signed with a review certificate. It is not a Play Store release: you install it by sideloading, and a later signed release has to be installed after removing this one. This build is signed with a new review key, so if an earlier Atlas review app is already installed, uninstall it first: Android refuses an update signed with a different key.', 'The app opens the live site, so it is always current and the file stays small.'),
'ar':('ثبّت أو نزّل','افتح المشروع','ثبّت نسخة الويب','نزّل APK لأندرويد','لو زر التثبيت ما ظهرش، افتح قائمة المتصفح واختار تثبيت التطبيق أو إضافة للشاشة الرئيسية.','اختصار الويب بيفتح آخر نسخة منشورة لما تكون متصل. ملف APK الأوفلاين ما بيتحدّثش لوحده.','نسخة Android تجريبية بتثبيت يدوي، مش إصدار متجر.', 'نسخة تجريبية موقّعة بشهادة تجريبية. دي مش إصدار على Play Store: بتتثبّت يدوي، وأي إصدار موقّع بعد كده لازم يتثبّت بعد ما تشيل دي. الإصدار ده موقّع بمفتاح تجريبي جديد، فلو عندك نسخة أطلس تجريبية قديمة متثبتة، شيلها الأول: أندرويد بيرفض تحديث موقّع بمفتاح مختلف.', 'التطبيق بيفتح الموقع المنشور على طول، فدايمًا حديث وحجم الملف بيفضل صغير.'),
'fr':('Installer ou télécharger','Ouvrir le projet','Installer l’application web','Télécharger l’APK Android','Sans invite, utilisez Installer ou Ajouter à l’écran d’accueil dans votre navigateur.','Le raccourci web ouvre la dernière version en ligne. L’APK hors connexion ne se met pas à jour seul.','Version Android d’évaluation, à installer manuellement, hors boutique.', 'Version d’évaluation, signée avec un certificat d’évaluation. Ce n’est pas une version Play Store : elle s’installe par sideload, et une version signée ultérieure devra être installée après avoir désinstallé celle-ci. Cette version est signée avec une nouvelle clé d’évaluation : si une version d’évaluation Atlas plus ancienne est déjà installée, désinstallez-la d’abord, car Android refuse une mise à jour signée avec une autre clé.', 'L’application ouvre le site en ligne : elle reste à jour et le fichier reste petit.'),
'es':('Instalar o descargar','Abrir proyecto','Instalar aplicación web','Descargar APK para Android','Si no aparece el aviso, usa Instalar o Añadir a la pantalla de inicio en el menú del navegador.','El acceso web instalado abre la versión en línea actual. El APK sin conexión no se actualiza solo.','Versión de evaluación para Android, de instalación manual y fuera de la tienda.', 'Versión de evaluación, firmada con un certificado de evaluación. No es una versión de Play Store: se instala por sideload, y una versión firmada posterior tendrá que instalarse después de desinstalar esta. Esta versión está firmada con una clave de evaluación nueva: si ya tienes instalada una versión de evaluación de Atlas anterior, desinstálala primero, porque Android rechaza una actualización firmada con otra clave.', 'La aplicación abre el sitio en línea: siempre está al día y el archivo sigue siendo pequeño.'),
'ru':('Установить или скачать','Открыть проект','Установить веб-приложение','Скачать APK для Android','Если приглашение не появится, выберите «Установить» или «Добавить на главный экран» в меню браузера.','Ярлык открывает актуальную онлайн-версию. Офлайн-APK не обновляется автоматически.','Тестовая сборка Android, ручная установка, не из магазина.', 'Тестовая сборка, подписанная тестовым сертификатом. Это не версия из Play Store: устанавливается вручную, а подписанную версию позже придётся ставить после удаления этой. Эта сборка подписана новым тестовым ключом: если у вас уже установлена более ранняя тестовая версия Atlas, сначала удалите её — Android не принимает обновление, подписанное другим ключом.', 'Приложение открывает живой сайт: оно всегда актуально, а файл остаётся небольшим.'),
'hi':('इंस्टॉल या डाउनलोड करें','प्रोजेक्ट खोलें','वेब ऐप इंस्टॉल करें','Android APK डाउनलोड करें','अगर विकल्प न दिखे, ब्राउज़र मेनू में इंस्टॉल करें या होम स्क्रीन पर जोड़ें चुनें।','वेब शॉर्टकट मौजूदा ऑनलाइन संस्करण खोलता है। ऑफ़लाइन APK अपने आप अपडेट नहीं होता।','Android समीक्षा संस्करण, मैन्युअल इंस्टॉल, ऐप स्टोर रिलीज़ नहीं।', 'समीक्षा बिल्ड, समीक्षा प्रमाणपत्र से हस्ताक्षरित। यह Play Store रिलीज़ नहीं है: इसे साइडलोड से इंस्टॉल करते हैं, और बाद का हस्ताक्षरित रिलीज़ इसे हटाने के बाद ही इंस्टॉल होगा। यह बिल्ड नई समीक्षा कुंजी से हस्ताक्षरित है: अगर Atlas का पुराना समीक्षा संस्करण पहले से इंस्टॉल है, तो पहले उसे अनइंस्टॉल करें, क्योंकि Android दूसरी कुंजी से हस्ताक्षरित अपडेट स्वीकार नहीं करता।', 'ऐप लाइव साइट खोलता है, इसलिए यह हमेशा अद्यतित रहता है और फ़ाइल छोटी रहती है।'),
'zh-hans':('安装或下载','打开项目','安装网页应用','下载 Android APK','如果没有安装提示，请在浏览器菜单中选择安装应用或添加到主屏幕。','已安装的网页快捷方式打开当前在线版本。离线 APK 不会自动更新。','Android 测试版，需手动安装，不是应用商店版本。', '测试版，使用测试证书签名。这不是 Play 商店版本：需侧载安装，之后的签名版本必须先卸载此版本再安装。 此版本使用新的测试密钥签名：如果你已安装较早的 Atlas 测试版，请先卸载它，因为 Android 不接受用其他密钥签名的更新。', '应用打开的是在线网站，因此始终是最新的，文件也很小。'),
'de':('Installieren oder herunterladen','Projekt öffnen','Web-App installieren','Android-APK herunterladen','Falls kein Installationsdialog erscheint, wähle im Browsermenü „Installieren“ oder „Zum Startbildschirm hinzufügen“.','Die Web-App öffnet die aktuelle Online-Version. Das Offline-APK aktualisiert sich nicht automatisch.','Android-Testversion zur manuellen Installation, kein Store-Release.', 'Testversion, mit einem Testzertifikat signiert. Keine Play-Store-Version: Sie installieren sie per Sideload, und eine später signierte Version muss nach dem Entfernen dieser hier installiert werden. Diese Version ist mit einem neuen Testschlüssel signiert: Wenn bereits eine ältere Atlas-Testversion installiert ist, deinstalliere sie zuerst, denn Android lehnt ein Update ab, das mit einem anderen Schlüssel signiert ist.', 'Die App öffnet die Live-Website: Sie bleibt aktuell und die Datei bleibt klein.'),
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
 "dentaloop": ("DentaLoop", "DentaLoop_Review.apk", "#1f4f57"),
}
INDEX_PATH = "/install/"

# An install page carried the product page's own title, so the two tabs could not be told apart in
# a browser, and none of them had a description while every other page on these sites does. Each
# project supplies its own, per language, naming the product the way its product page names it.
# A project with no strings yet falls back to a title that still says what the page is, and the
# fallback deliberately differs from the product title so the two tabs stay distinguishable.
INSTALL_TITLE = {
 "customs": {
  "en": "Install Customs Compass \u00b7 Atlas Workbench",
  "ar": "\u062b\u0628\u0651\u062a \u0628\u0648\u0635\u0644\u0629 \u0627\u0644\u062c\u0645\u0627\u0631\u0643 \u00b7 Atlas Workbench",
  "es": "Instalar Br\u00fajula aduanera \u00b7 Atlas Workbench",
  "de": "Zollkompass installieren \u00b7 Atlas Workbench",
  "fr": "Installer Boussole douani\u00e8re \u00b7 Atlas Workbench",
  "ru": "\u0423\u0441\u0442\u0430\u043d\u043e\u0432\u0438\u0442\u044c \u0422\u0430\u043c\u043e\u0436\u0435\u043d\u043d\u044b\u0439 \u043a\u043e\u043c\u043f\u0430\u0441 \u00b7 Atlas Workbench",
  "hi": "\u0938\u0940\u092e\u093e \u0936\u0941\u0932\u094d\u0915 \u0915\u092e\u094d\u092a\u093e\u0938 \u0907\u0902\u0938\u094d\u091f\u0949\u0932 \u0915\u0930\u0947\u0902 \u00b7 Atlas Workbench",
  "zh-hans": "\u5b89\u88c5\u6d77\u5173\u6307\u5357\u9488 \u00b7 Atlas Workbench",
 },
}
INSTALL_DESC = {
 "customs": {
  "en": "Install Customs Compass as a web app, open the live tool, or download the Android review build. The installed shortcut opens the current version.",
  "ar": "\u062b\u0628\u0651\u062a \u0628\u0648\u0635\u0644\u0629 \u0627\u0644\u062c\u0645\u0627\u0631\u0643 \u0643\u062a\u0637\u0628\u064a\u0642 \u0648\u064a\u0628\u060c \u0627\u0641\u062a\u062d \u0627\u0644\u0623\u062f\u0627\u0629 \u0627\u0644\u0645\u0646\u0634\u0648\u0631\u0629\u060c \u0623\u0648 \u0646\u0632\u0651\u0644 \u0646\u0633\u062e\u0629 \u0623\u0646\u062f\u0631\u0648\u064a\u062f \u0627\u0644\u062a\u062c\u0631\u064a\u0628\u064a\u0629. \u0627\u0644\u0627\u062e\u062a\u0635\u0627\u0631 \u0627\u0644\u0645\u062b\u0628\u062a \u0628\u064a\u0641\u062a\u062d \u0622\u062e\u0631 \u0646\u0633\u062e\u0629.",
  "es": "Instala Br\u00fajula aduanera como aplicaci\u00f3n web, abre la herramienta en l\u00ednea o descarga la versi\u00f3n de evaluaci\u00f3n para Android. El acceso instalado abre la versi\u00f3n actual.",
  "de": "Zollkompass als Web-App installieren, das Live-Werkzeug \u00f6ffnen oder die Android-Testversion herunterladen. Die installierte Verkn\u00fcpfung \u00f6ffnet die aktuelle Version.",
  "fr": "Installez Boussole douani\u00e8re comme application web, ouvrez l\u2019outil en ligne ou t\u00e9l\u00e9chargez la version d\u2019\u00e9valuation Android. Le raccourci install\u00e9 ouvre la version actuelle.",
  "ru": "\u0423\u0441\u0442\u0430\u043d\u043e\u0432\u0438\u0442\u0435 \u0422\u0430\u043c\u043e\u0436\u0435\u043d\u043d\u044b\u0439 \u043a\u043e\u043c\u043f\u0430\u0441 \u043a\u0430\u043a \u0432\u0435\u0431-\u043f\u0440\u0438\u043b\u043e\u0436\u0435\u043d\u0438\u0435, \u043e\u0442\u043a\u0440\u043e\u0439\u0442\u0435 \u0436\u0438\u0432\u043e\u0439 \u0438\u043d\u0441\u0442\u0440\u0443\u043c\u0435\u043d\u0442 \u0438\u043b\u0438 \u0441\u043a\u0430\u0447\u0430\u0439\u0442\u0435 \u0442\u0435\u0441\u0442\u043e\u0432\u0443\u044e \u0441\u0431\u043e\u0440\u043a\u0443 \u0434\u043b\u044f Android. \u042f\u0440\u043b\u044b\u043a \u043e\u0442\u043a\u0440\u044b\u0432\u0430\u0435\u0442 \u0430\u043a\u0442\u0443\u0430\u043b\u044c\u043d\u0443\u044e \u0432\u0435\u0440\u0441\u0438\u044e.",
  "hi": "\u0938\u0940\u092e\u093e \u0936\u0941\u0932\u094d\u0915 \u0915\u092e\u094d\u092a\u093e\u0938 \u0915\u094b \u0935\u0947\u092c \u0910\u092a \u0915\u0947 \u0930\u0942\u092a \u092e\u0947\u0902 \u0907\u0902\u0938\u094d\u091f\u0949\u0932 \u0915\u0930\u0947\u0902, \u0932\u093e\u0907\u0935 \u091f\u0942\u0932 \u0916\u094b\u0932\u0947\u0902, \u092f\u093e Android \u0938\u092e\u0940\u0915\u094d\u0937\u093e \u092c\u093f\u0932\u094d\u0921 \u0921\u093e\u0909\u0928\u0932\u094b\u0921 \u0915\u0930\u0947\u0902. \u0907\u0902\u0938\u094d\u091f\u0949\u0932 \u0915\u093f\u092f\u093e \u0917\u092f\u093e \u0936\u0949\u0930\u094d\u091f\u0915\u091f \u092e\u094c\u091c\u0942\u0926\u093e \u0938\u0902\u0938\u094d\u0915\u0930\u0923 \u0916\u094b\u0932\u0924\u093e \u0939\u0948\u0964",
  "zh-hans": "\u5c06\u6d77\u5173\u6307\u5357\u9488\u5b89\u88c5\u4e3a\u7f51\u9875\u5e94\u7528\u3001\u6253\u5f00\u5728\u7ebf\u5de5\u5177\uff0c\u6216\u4e0b\u8f7d Android \u6d4b\u8bd5\u7248\u3002\u5df2\u5b89\u88c5\u7684\u5feb\u6377\u65b9\u5f0f\u6253\u5f00\u5f53\u524d\u7248\u672c\u3002",
 },
}


def install_title(slug, lang, product):
    """The install page's own title. The fallback still differs from the product page's title."""
    supplied = (INSTALL_TITLE.get(slug) or {}).get(lang)
    if supplied:
        return supplied
    return f"{product} \u00b7 {INSTALL_COPY[lang][0]}"


def install_desc(slug, lang, product):
    supplied = (INSTALL_DESC.get(slug) or {}).get(lang)
    if supplied:
        return supplied
    return f"{product} \u00b7 {INSTALL_COPY[lang][0]}"

def destination(slug,lang):
    code = "zh-Hans" if lang == "zh-hans" and slug == "innovator" else lang
    if slug == "genopedia":
        # The structure viewer is a different tool with no way back, so the button opens
        # GenoPedia's own page like the other five. If the viewer is worth keeping, it belongs on
        # that page as a labelled secondary link, not as the primary button on the install sheet.
        return ("/" + lang if lang != "en" else "") + "/genopedia/"
    if slug == "procad":
        # The ProCAD app is served from this site now. It used to open the Hugging Face Space,
        # which was a second deployment of the same tool; the Space's source is kept in
        # hf-spaces/procad-tooth-shape-research/ so nothing lives only there, and the install
        # pages point at the page this site deploys.
        return ("/" + lang if lang != "en" else "") + "/procad/scan/"
    if slug == "customs":
        return "/customs/" if lang=="ar" else f"/customs/demo/{lang}/"
    if slug == "dentaloop":
        # DentaLoop has no /demo/ route: the tool is the lab, one page per language. Pointing the
        # install page at /dentaloop/demo/ made the bundle check fail on a dead link, which is how
        # this was found on the first run that tried to publish the APK.
        return ("/" + lang if lang != "en" else "") + "/dentaloop/lab/"
    # The install page is the one place a reader arrives already in their language, so the button
    # must not drop it. This used to point at /<slug>/demo/?lang=<code>, which redirects to the
    # English landing and ignores the parameter: a reader who installed from the German page opened
    # an English tool, on a site that does languages properly. Where a language has no translated
    # tool (Hindi and Simplified Chinese for Innovator) the localized page is the notice that says
    # so, which is a better landing than a silent switch to English.
    return ("/" + lang if lang != "en" else "") + "/" + slug + "/"

def manifest_for(slug, lang, title, color, icons):
    """What the installed icon opens.

    The project's own page in this language, never the sheet that installed it: start_url used to
    be the install route, so tapping the icon landed a person back on the install page. The
    manifest is per language because the tool's address is per language.
    """
    return {
        "name": install_title(slug, lang, title), "short_name": title,
        "id": f"/install/{slug}/", "start_url": destination(slug, lang), "scope": "/",
        "display": "standalone", "background_color": "#f6f7fa",
        "theme_color": color, "icons": icons,
    }


def make_install_assets(base, publish_apk=False, version='0'):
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
        # A review APK used to be a few tens of kilobytes; the signed release builds are ~3.8 MB
        # (measured 22 December 2026). The cap is here to catch a whole bundle or a stray archive
        # being published under an APK name, so it sits well above a real build and far below that.
        assert apk[:4]==b"PK\x03\x04" and len(apk)<40_000_000
        if publish_apk:
            assets["install/apk/"+filename]=apk
        for size in (192,512):
            n=f"icons/{slug}-{size}.png"
            assets["install/"+n]=(base/n).read_bytes()
        icons=[{"src":f"/install/icons/{slug}-{size}.png","sizes":f"{size}x{size}","type":"image/png","purpose":"any"} for size in (192,512)]
        route=f"/install/{slug}/"
        # The installed app must open the tool, not the sheet that installed it. start_url used to
        # be the install route, so tapping the icon landed a person back on the page that installed
        # it. The manifest is per language because the tool's address is per language: a German
        # installer's icon opens the German page. /install/<slug>/app.webmanifest stays as the
        # English default so an address already in the wild keeps resolving.
        for _lang in INSTALL_COPY:
            _name = "app.webmanifest" if _lang == "en" else "app-" + _lang + ".webmanifest"
            assets[route[1:] + _name] = json.dumps(manifest_for(slug, _lang, title, color, icons), ensure_ascii=False)
        data={"copy":INSTALL_COPY,"prefs":prefs,"scope":PROCAD_SCOPE if slug=="procad" else None,"targets":{l:destination(slug,l) for l in INSTALL_COPY}}
        assets[route[1:]+"settings.js"]="window.ATLAS_INSTALL="+json.dumps(data,ensure_ascii=False).replace("<","\\u003c")+";"
        for lang in INSTALL_COPY:
            a, b, c, d, e, f, g, h, live = map(escape, INSTALL_COPY[lang])
            folder = DL_DIR[lang]
            prefix = ('/' + folder) if folder else ''
            direction = ' dir="rtl"' if lang == 'ar' else ' dir="ltr"'
            scope = (f'<p data-scope>{escape(PROCAD_SCOPE[lang])}</p>' if slug == 'procad' else '')
            apk_anchor = (f'<a id="apk" download="{filename}" href="/install/apk/{filename}" data-copy="3">{d}</a>'
                          f'<p class="d-meta" id="apk-review" data-copy="7">{h}</p>'
                          if publish_apk else
                          f'<span id="apk" class="pending" data-copy="3">{d} · not published yet</span>')
            manifest_name = 'app.webmanifest' if lang == 'en' else 'app-' + lang + '.webmanifest'
            path = (folder + '/' if folder else '') + 'install/' + slug + '/index.html'
            assets[path] = f'''<!doctype html><html lang="{lang}"{direction}><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="referrer" content="no-referrer">
<meta http-equiv="Content-Security-Policy" content="default-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'">
<title>{escape(install_title(slug, lang, title))}</title><meta name="description" content="{escape(install_desc(slug, lang, title), quote=True)}"><link rel="manifest" href="/install/{slug}/{manifest_name}"><link rel="apple-touch-icon" href="/install/icons/{slug}-192.png">
<link rel="stylesheet" href="/site/site.css?v={version}"><link rel="stylesheet" href="/install/install.css?v={version}"><script src="/site/theme.js?v={version}"></script><script src="/install/{slug}/settings.js?v={version}" defer></script><script src="/install/install.js?v={version}" defer></script></head>
<body><header class="wrap top"><a class="wordmark" href="{prefix}/">Atlas Workbench</a><div class="install-prefs" id="install-prefs" hidden>
<label><span data-pref="0">Language</span><select id="atlas-install-language">{options}</select></label>
<label><span data-pref="1">Appearance</span><select id="atlas-theme"><option value="system" data-pref="2">System</option><option value="light" data-pref="3">Light</option><option value="dark" data-pref="4">Dark</option></select></label></div></header><main class="wrap install"><section class="note">
<img src="/install/icons/{slug}-192.png" alt="" width="68" height="68"><span class="eyebrow" data-copy="0">{a}</span><h1>{escape(install_title(slug, lang, title).split(" · ")[0])}</h1>
<p data-copy="5">{f}</p><div class="install-actions"><a class="open" id="open" href="{escape(destination(slug, lang), quote=True)}" data-copy="1">{b}</a><button id="prompt" hidden type="button" data-copy="2">{c}</button>
{apk_anchor}</div>
<p id="instructions" data-copy="4">{e}</p><p data-copy="6">{g}</p><p class="d-meta" data-copy="8">{live}</p>{scope}<details class="version"><summary>APK · {escape(row["version"])}</summary><p><bdi>{escape(row["sha256"])}</bdi></p></details>
</section></main></body></html>'''
    return assets



# The download index, in every language the site is built in. Six short lines, so it is
# written here rather than machine-translated at build time.
DOWNLOAD_COPY = {
 'en': ('Downloads', 'Android review builds, installed by hand. These are not store releases and they do not update themselves. Each one opens the site; the checksum is the file\u2019s own SHA-256.', 'App', 'Version', 'Size', 'SHA-256', 'Install page', 'The desktop install is the web app: open a project and use the browser\u2019s own install, which reads the manifest at that project\u2019s route.'),
 'ar': ('التنزيلات', 'نسخ أندرويد تجريبية بتتثبّت بإيدك. دي مش إصدارات متجر وما بتحدّثش نفسها. كل واحدة بتفتح الموقع، والبصمة هي SHA-256 بتاعة الملف نفسه.', 'التطبيق', 'الإصدار', 'الحجم', 'SHA-256', 'صفحة التثبيت', 'تثبيت الكمبيوتر هو تطبيق الويب: افتح مشروع واستخدم تثبيت المتصفح نفسه، اللي بيقرا المانيفست من مسار المشروع.'),
 'fr': ('Téléchargements', 'Versions Android d\u2019évaluation, à installer à la main. Ce ne sont pas des versions de boutique et elles ne se mettent pas à jour seules. Chacune ouvre le site ; l\u2019empreinte est le SHA-256 du fichier.', 'Application', 'Version', 'Taille', 'SHA-256', 'Page d\u2019installation', 'L\u2019installation sur ordinateur, c\u2019est l\u2019application web : ouvrez un projet et utilisez l\u2019installation du navigateur, qui lit le manifeste à la route du projet.'),
 'es': ('Descargas', 'Versiones de evaluación para Android, instaladas a mano. No son versiones de tienda y no se actualizan solas. Cada una abre el sitio; la huella es el SHA-256 del propio archivo.', 'Aplicación', 'Versión', 'Tamaño', 'SHA-256', 'Página de instalación', 'La instalación en ordenador es la aplicación web: abra un proyecto y use la instalación del navegador, que lee el manifiesto en la ruta del proyecto.'),
 'de': ('Downloads', 'Android-Testversionen, von Hand installiert. Keine Store-Versionen, und sie aktualisieren sich nicht selbst. Jede öffnet die Website; die Prüfsumme ist die SHA-256 der Datei selbst.', 'App', 'Version', 'Größe', 'SHA-256', 'Installationsseite', 'Die Installation auf dem Rechner ist die Web-App: Öffnen Sie ein Projekt und nutzen Sie die Installation des Browsers, der das Manifest unter der Route des Projekts liest.'),
 'ru': ('Загрузки', 'Тестовые сборки для Android, устанавливаются вручную. Это не версии из магазина, и сами они не обновляются. Каждая открывает сайт; контрольная сумма — SHA-256 самого файла.', 'Приложение', 'Версия', 'Размер', 'SHA-256', 'Страница установки', 'Установка на компьютер — это веб-приложение: откройте проект и используйте установку браузера, который читает манифест по адресу проекта.'),
 'hi': ('डाउनलोड', 'Android समीक्षा बिल्ड, हाथ से इंस्टॉल करने के लिए। ये स्टोर रिलीज़ नहीं हैं और अपने आप अपडेट नहीं होते। हर एक साइट खोलता है; चेकसम फ़ाइल का अपना SHA-256 है।', 'ऐप', 'वर्शन', 'आकार', 'SHA-256', 'इंस्टॉल पेज', 'कंप्यूटर पर इंस्टॉल वेब ऐप है: कोई प्रोजेक्ट खोलें और ब्राउज़र का अपना इंस्टॉल इस्तेमाल करें, जो प्रोजेक्ट के रूट पर मैनिफ़ेस्ट पढ़ता है।'),
 'zh-hans': ('下载', 'Android 测试版，需手动安装。这些不是应用商店版本，也不会自动更新。每一个都会打开网站；校验和是文件本身的 SHA-256。', '应用', '版本', '大小', 'SHA-256', '安装页面', '电脑上的安装就是网页应用：打开一个项目，使用浏览器自带的安装，它会读取该项目路径下的清单文件。'),
}
UNITS = {'en': 'bytes', 'ar': 'بايت', 'fr': 'octets', 'es': 'bytes', 'de': 'Bytes', 'ru': 'байт', 'hi': 'बाइट', 'zh-hans': '字节'}
NO_ANDROID = {'en': 'DentaLoop has no Android build yet. It runs in the browser, and the web app install is the way to keep it on a phone.', 'ar': 'DentaLoop لسه ملهاش نسخة أندرويد. بتشتغل في المتصفح، وتثبيت تطبيق الويب هو طريقة تخليها على الموبايل.', 'fr': 'DentaLoop n’a pas encore de version Android. Il tourne dans le navigateur, et l’installation de l’application web est le moyen de le garder sur un téléphone.', 'es': 'DentaLoop aún no tiene versión para Android. Funciona en el navegador, y la instalación de la aplicación web es la forma de tenerlo en un teléfono.', 'de': 'DentaLoop hat noch keine Android-Version. Es läuft im Browser, und die Installation der Web-App ist der Weg, es auf einem Telefon zu behalten.', 'ru': 'У DentaLoop пока нет сборки для Android. Он работает в браузере, и установка веб-приложения — способ держать его на телефоне.', 'hi': 'DentaLoop का अभी Android बिल्ड नहीं है। यह ब्राउज़र में चलता है, और वेब ऐप इंस्टॉल इसे फ़ोन पर रखने का तरीका है।', 'zh-hans': 'DentaLoop 目前没有 Android 版本。它在浏览器中运行，安装网页应用可以让它留在手机上。'}
DL_DIR = {'en': '', 'ar': 'ar', 'es': 'es', 'de': 'de', 'fr': 'fr', 'ru': 'ru', 'hi': 'hi', 'zh-hans': 'zh-hans'}

# The install half has three entry points a browser or a phone asks for directly:
# a manifest at each project's own route, the Digital Asset Links file the Android
# app verifies itself against, and a plain download index. They are built from the
# same files the install pages are, so the site cannot serve a manifest for an APK
# it does not ship, or a signer it did not sign with.
def make_site_install_assets(root, publish_apk=False, version='0'):
    root = Path(root)
    base = root / 'site' / 'install'
    releases = json.loads((base / 'releases.json').read_text())
    signer = json.loads((base / 'signer.json').read_text())
    apps = {a['key']: a for a in json.loads((root / 'android' / 'apps.json').read_text())}
    assert set(releases) <= set(apps), 'releases.json names an app android/apps.json does not'
    fingerprint = signer['sha256']
    assert re.fullmatch(r'(?:[0-9A-F]{2}:){31}[0-9A-F]{2}', fingerprint), 'signer.json sha256 is not a SHA-256 fingerprint'

    assets = {}
    links = []
    for slug, (title, filename, color) in APPS.items():
        row = releases[slug]
        app = apps[slug]
        route = app['path']
        icons = [{"src": f"/install/icons/{slug}-{size}.png", "sizes": f"{size}x{size}",
                  "type": "image/png", "purpose": "any"} for size in (192, 512)]
        # The manifest at the project's own route: what a reader who installs from the
        # project page gets, opening that page rather than the install page.
        assets[route.lstrip('/') + 'app.webmanifest'] = json.dumps({
            "name": title, "short_name": title, "id": route, "start_url": route,
            "scope": route, "display": "standalone",
            "background_color": "#f6f7fa", "theme_color": color, "icons": icons,
        }, ensure_ascii=False)
        links.append({"relation": ["delegate_permission/common.handle_all_urls"],
                      "target": {"namespace": "android_app",
                                 "package_name": app['packageId'],
                                 "sha256_cert_fingerprints": [fingerprint]}})

    assets['.well-known/assetlinks.json'] = json.dumps(links, indent=2) + '\n'

    def name_cell(slug_key):
        title = escape(APPS[slug_key][0])
        if not publish_apk:
            return title
        href = '/install/apk/' + escape(releases[slug_key]['filename'])
        return '<a href="%s" download>%s</a>' % (href, title)

    for lang, (title, lede, col_app, col_ver, col_size, col_sha, col_page, note) in DOWNLOAD_COPY.items():
        unit = UNITS[lang]
        rows = []
        cards = []
        for key in releases:
            row = releases[key]
            app_name = escape(APPS[key][0])
            size = f'{row["bytes"]:,} {unit}'
            if publish_apk:
                name_html = ('<a href="/install/apk/%s" download>%s</a>'
                             % (escape(row['filename']), app_name))
                button = ('<a class="dl-btn" href="/install/apk/%s" download>%s</a>'
                          % (escape(row['filename']), escape(INSTALL_COPY[lang][3])))
            else:
                name_html = app_name
                button = '<span class="dl-btn pending">%s</span>' % escape(INSTALL_COPY[lang][3])
            install_href = (('/' + DL_DIR[lang]) if DL_DIR[lang] else '') + '/install/' + key + '/'
            rows.append(
                f'<tr><th scope="row">{name_html}</th>'
                f'<td><bdi dir="ltr">{escape(row["version"])}</bdi></td>'
                f'<td>{size}</td>'
                f'<td><code dir="ltr">{escape(row["sha256"][:16])}…</code></td>'
                f'<td><a href="{install_href}">{escape(col_page)}</a></td></tr>')
            cards.append(
                f'<li class="dl-card"><h2>{name_html}</h2>'
                f'<dl><dt>{escape(col_ver)}</dt><dd><bdi dir="ltr">{escape(row["version"])}</bdi></dd>'
                f'<dt>{escape(col_size)}</dt><dd>{size}</dd>'
                f'<dt>{escape(col_sha)}</dt><dd><code dir="ltr">{escape(row["sha256"][:16])}…</code></dd></dl>'
                f'<div class="dl-card-actions">{button}'
                f'<a class="dl-install" href="{install_href}">{escape(col_page)}</a></div></li>')
        folder = DL_DIR[lang]
        prefix = ('/' + folder) if folder else ''
        # dir is written on every locale, not only Arabic: an <html> without it leaves the
        # direction to the browser's guess, and the gate reads a missing dir as a defect.
        direction = ' dir="rtl"' if lang == 'ar' else ' dir="ltr"'
        assets[(folder + '/download/index.html' if folder else 'download/index.html')] = f'''<!doctype html><html lang="{lang}"{direction}><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><meta name="referrer" content="no-referrer">
<title>{escape(title)} · Atlas Workbench</title>
<link rel="stylesheet" href="/site/site.css?v={version}">
<style>
/* A five-column table on a phone is the wrong shape even when it scrolls: the column
   that reaches the download falls off the screen. Below the breakpoint each app is a
   card instead, with its own button, and the table stays for the wide view. */
.dl-cards{{display:none;list-style:none;padding:0;margin:18px 0}}
.dl-card{{border:1px solid var(--line,#d7dbe2);border-radius:10px;padding:14px 16px;margin:0 0 12px}}
.dl-card h2{{margin:0 0 8px;font-size:1.05rem}}
.dl-card dl{{display:grid;grid-template-columns:auto 1fr;gap:4px 12px;margin:0 0 12px;font-size:.92rem}}
.dl-card dt{{color:var(--ink2,#556);}}
.dl-card dd{{margin:0}}
.dl-card-actions{{display:flex;flex-wrap:wrap;gap:10px;align-items:center}}
.dl-btn{{display:inline-flex;align-items:center;min-height:44px;padding:0 16px;border-radius:8px;background:var(--green,#0f6b52);color:#fff;text-decoration:none;font-weight:600}}
.dl-btn.pending{{background:transparent;border:1px solid currentColor;color:inherit;opacity:.6}}
.dl-install{{min-height:44px;display:inline-flex;align-items:center}}
@media (max-width:720px){{
  table.dl{{display:none}}
  .dl-cards{{display:block}}
}}
</style>
</head><body class="sub"><header class="top"><div class="wrap top-in"><a class="wordmark" href="{prefix}/">Atlas Workbench</a></div></header>
<main class="wrap narrow"><h1>{escape(title)}</h1>
<p class="lede">{escape(lede)}</p>
<table class="dl"><thead><tr><th scope="col">{escape(col_app)}</th><th scope="col">{escape(col_ver)}</th><th scope="col">{escape(col_size)}</th><th scope="col">{escape(col_sha)}</th><th scope="col">{escape(col_page)}</th></tr></thead>
<tbody>{''.join(rows)}</tbody></table>
<ul class="dl-cards">{''.join(cards)}</ul>
<p class="d-meta">{escape(NO_ANDROID[lang])}</p>
<p class="d-meta">{escape(note)}</p>
<p class="d-meta">{escape(INSTALL_COPY[lang][7])}</p>
</main></body></html>'''
    return assets
