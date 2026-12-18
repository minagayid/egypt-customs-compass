"""Android app assets for the published site.

Three things live here, because they all come from the same six-app list in
android/apps.json:

1. A web manifest and an icon per project per language, so the same page can also be
   installed from Chrome as a web app, and so a Trusted Web Activity has a manifest to
   read. The manifest is not what removes the address bar; /.well-known/assetlinks.json
   is, and the build writes that from the signing certificate in CI.
2. /download/, in every language the site ships, listing the six APKs with an honest line
   about what they cannot do.
3. One small script and one stylesheet that hide the cross-project navigation when a page
   is opened from an app, so a tap inside the Customs app does not walk out to the hub.

Nothing here edits the page generator: the head tags and the footer link are injected into
the pages it produced, which keeps this file additive.
"""
import html
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
APPS = json.loads((ROOT / 'android' / 'apps.json').read_text(encoding='utf-8'))
LANGS = ('en', 'ar', 'es', 'de', 'fr', 'ru', 'hi', 'zh-hans')
RELEASE = ('https://github.com/minagayid/egypt-customs-compass/releases/download/'
           'apk-latest/%s.apk')

APP_CSS = """/* Pages opened from an Atlas Android app hide the cross-project navigation.
   The footer keeps every link, so nothing becomes unreachable. */
html[data-app] .navbar{display:none}
"""

APP_JS = """(function () {
  var el = document.documentElement;
  try {
    var q = new URLSearchParams(location.search);
    var from = q.get('app');
    if (from) { sessionStorage.setItem('atlas.app', from); }
    var running = from || sessionStorage.getItem('atlas.app');
    if (!running) { return; }
    el.setAttribute('data-app', running);
    if (from) {
      var u = new URL(location.href);
      u.searchParams.delete('app');
      history.replaceState(null, '', u.toString());
    }
  } catch (e) {}
})();
"""

DOWNLOAD_JS = """(function () {
  // Every button starts on the mirror, which always holds the last good build, and is
  // switched to this site's own copy once releases.json proves one was published here.
  // That way a failed deploy leaves a working link rather than a 404.
  var MIRROR = 'https://github.com/minagayid/egypt-customs-compass/releases/download/apk-latest/';
  var buttons = document.querySelectorAll('[data-app-link]');
  function size(bytes) {
    return bytes ? (bytes / 1048576).toFixed(1) + ' MB' : '';
  }
  buttons.forEach(function (n) {
    n.setAttribute('href', MIRROR + n.getAttribute('data-app-link') + '.apk');
  });
  fetch('releases.json', { cache: 'no-store' })
    .then(function (r) { return r.ok ? r.json() : Promise.reject(); })
    .then(function (m) {
      var apps = (m && m.apps) || {};
      buttons.forEach(function (n) {
        var key = n.getAttribute('data-app-link');
        var a = apps[key];
        if (!a) { return; }
        n.setAttribute('href', './' + key + '.apk');
        var bits = [];
        if (a.version) { bits.push('v' + a.version); }
        if (a.bytes) { bits.push(size(a.bytes)); }
        if (bits.length) {
          document.querySelectorAll('[data-app="' + key + '"]').forEach(function (p) {
            p.textContent = bits.join(' \\u00b7 ');
          });
        }
      });
    })
    .catch(function () { /* the mirror is already in place */ });
})();
"""

COPY = {
 'en': dict(
   title='Android apps · Atlas Workbench',
   desc='Six free Android apps, one per Atlas Workbench project, downloaded from this site. No store, no account.',
   eyebrow='Android',
   h1='Six apps, one for each project',
   lede='Each project has its own Android app, free to download, with its own icon, its own sign-in and its own data. There is no store and no account to create: download the file and install it.',
   dl='Download the app',
   note='Always the current build.',
   how_h='Installing it',
   steps=['Tap the app you want and download the file.',
          'Open the file when the phone finishes downloading it.',
          'Android says the file can harm your device and asks you to allow installs from this browser. That warning is what every app outside Play gets, and the file is the one this site just served you.',
          'Open the app. It shows the current version of the project every time, so a change to a project reaches the app without a new download.'],
   cant='What these apps cannot do: they need a connection. The pages, the registers and the arithmetic all come from the site, so with no network the app shows the browser error page. And they do not update themselves: Android asks you to confirm a new version.'),
 'ar': dict(
   title='تطبيقات أندرويد · Atlas Workbench',
   desc='ست تطبيقات أندرويد مجانية، واحد لكل مشروع على Atlas Workbench، بتنزّلها من الموقع ده. مفيش متجر ومفيش حساب.',
   eyebrow='أندرويد',
   h1='ست تطبيقات، واحد لكل مشروع',
   lede='كل مشروع بقى له تطبيق أندرويد لوحده، مجاني، بأيقونته وبحسابه وببياناته. مفيش متجر ومفيش حساب تعمله: بتنزّل الملف وتثبّته.',
   dl='نزّل التطبيق',
   note='آخر نسخة دايماً.',
   how_h='إزاي تثبّته',
   steps=['دوس على التطبيق اللي عايزه ونزّل الملف.',
          'افتح الملف لما التليفون يخلّص التنزيل.',
          'أندرويد هيقول إن الملف ممكن يضر جهازك وهيسألك تسمح بالتثبيت من المتصفح ده. التحذير ده بيظهر لأي تطبيق مش من بلاي، والملف هو اللي الموقع ده لسه باعته لك.',
          'افتح التطبيق. بيفتح آخر نسخة من المشروع كل مرة، فأي تغيير في المشروع بيوصله من غير ما تنزّل تاني.'],
   cant='اللي التطبيقات دي ما تعرفش تعمله: محتاجة إنترنت. الصفحات والسجلات والحسابات كلها جاية من الموقع، فمن غير شبكة التطبيق بيوريك صفحة خطأ المتصفح. وما بتحدّثش نفسها: أندرويد بيسألك تأكد كل نسخة جديدة.'),
 'es': dict(
   title='Aplicaciones Android · Atlas Workbench',
   desc='Seis aplicaciones Android gratuitas, una por proyecto de Atlas Workbench, descargadas desde este sitio. Sin tienda y sin cuenta.',
   eyebrow='Android',
   h1='Seis aplicaciones, una por proyecto',
   lede='Cada proyecto tiene su propia aplicación Android, gratis, con su icono, su inicio de sesión y sus datos. No hay tienda ni cuenta que crear: descargas el archivo y lo instalas.',
   dl='Descargar la aplicación',
   note='Siempre la versión actual.',
   how_h='Cómo se instala',
   steps=['Toca la aplicación que quieras y descarga el archivo.',
          'Abre el archivo cuando el teléfono termine de descargarlo.',
          'Android dirá que el archivo puede dañar el dispositivo y te pedirá permitir instalaciones desde este navegador. Ese aviso lo da toda aplicación que no viene de Play, y el archivo es el que este sitio acaba de darte.',
          'Abre la aplicación. Muestra la versión actual del proyecto cada vez, así que un cambio llega sin descargar nada de nuevo.'],
   cant='Lo que estas aplicaciones no pueden hacer: necesitan conexión. Las páginas, los registros y las cuentas vienen del sitio, así que sin red la aplicación muestra la página de error del navegador. Tampoco se actualizan solas: Android te pide confirmar cada versión nueva.'),
 'de': dict(
   title='Android-Apps · Atlas Workbench',
   desc='Sechs kostenlose Android-Apps, eine pro Atlas-Workbench-Projekt, direkt von dieser Seite. Kein Store, kein Konto.',
   eyebrow='Android',
   h1='Sechs Apps, eine pro Projekt',
   lede='Jedes Projekt hat seine eigene Android-App, kostenlos, mit eigenem Symbol, eigener Anmeldung und eigenen Daten. Kein Store und kein Konto: Datei herunterladen und installieren.',
   dl='App herunterladen',
   note='Immer der aktuelle Stand.',
   how_h='Installation',
   steps=['Tippe die gewünschte App an und lade die Datei herunter.',
          'Öffne die Datei, wenn das Telefon fertig geladen hat.',
          'Android meldet, die Datei könne das Gerät schädigen, und fragt, ob Installationen aus diesem Browser erlaubt sind. Diese Warnung bekommt jede App außerhalb von Play, und die Datei ist die, die diese Seite gerade ausgeliefert hat.',
          'Öffne die App. Sie zeigt jedes Mal den aktuellen Stand des Projekts, eine Änderung kommt also ohne neuen Download an.'],
   cant='Was diese Apps nicht können: sie brauchen eine Verbindung. Seiten, Register und Rechnungen kommen von der Website, ohne Netz zeigt die App die Fehlerseite des Browsers. Und sie aktualisieren sich nicht selbst: Android fragt bei jeder neuen Version nach.'),
 'fr': dict(
   title='Applications Android · Atlas Workbench',
   desc='Six applications Android gratuites, une par projet Atlas Workbench, téléchargées depuis ce site. Sans boutique et sans compte.',
   eyebrow='Android',
   h1='Six applications, une par projet',
   lede='Chaque projet a sa propre application Android, gratuite, avec son icône, sa connexion et ses données. Pas de boutique, pas de compte à créer : vous téléchargez le fichier et vous l’installez.',
   dl='Télécharger l’application',
   note='Toujours la version actuelle.',
   how_h='Installation',
   steps=['Touchez l’application voulue et téléchargez le fichier.',
          'Ouvrez le fichier quand le téléphone a fini de le télécharger.',
          'Android indique que le fichier peut endommager l’appareil et demande d’autoriser les installations depuis ce navigateur. Cet avertissement concerne toute application hors Play, et le fichier est celui que ce site vient de vous servir.',
          'Ouvrez l’application. Elle affiche la version actuelle du projet à chaque fois, donc une modification arrive sans nouveau téléchargement.'],
   cant='Ce que ces applications ne savent pas faire : il leur faut une connexion. Les pages, les registres et les calculs viennent du site, donc sans réseau l’application affiche la page d’erreur du navigateur. Elles ne se mettent pas à jour seules non plus : Android demande confirmation à chaque nouvelle version.'),
 'ru': dict(
   title='Приложения Android · Atlas Workbench',
   desc='Шесть бесплатных приложений Android, по одному на каждый проект Atlas Workbench, скачиваются с этого сайта. Без магазина и без аккаунта.',
   eyebrow='Android',
   h1='Шесть приложений, по одному на проект',
   lede='У каждого проекта своё приложение Android, бесплатное, со своим значком, своим входом и своими данными. Магазина и аккаунта нет: скачайте файл и установите.',
   dl='Скачать приложение',
   note='Всегда текущая сборка.',
   how_h='Установка',
   steps=['Нажмите нужное приложение и скачайте файл.',
          'Откройте файл, когда телефон закончит загрузку.',
          'Android сообщит, что файл может навредить устройству, и спросит разрешение на установку из этого браузера. Такое предупреждение получает любое приложение не из Play, а файл — тот, что только что отдал этот сайт.',
          'Откройте приложение. Оно каждый раз показывает текущую версию проекта, поэтому изменения приходят без новой загрузки.'],
   cant='Чего эти приложения не умеют: им нужна связь. Страницы, реестры и расчёты приходят с сайта, поэтому без сети приложение показывает страницу ошибки браузера. И они не обновляются сами: Android спрашивает подтверждение на каждую новую версию.'),
 'hi': dict(
   title='Android ऐप · Atlas Workbench',
   desc='छह मुफ़्त Android ऐप, हर Atlas Workbench प्रोजेक्ट के लिए एक, इसी साइट से डाउनलोड। कोई स्टोर नहीं, कोई खाता नहीं।',
   eyebrow='Android',
   h1='छह ऐप, हर प्रोजेक्ट के लिए एक',
   lede='हर प्रोजेक्ट का अपना Android ऐप है, मुफ़्त, अपने आइकन, अपने साइन-इन और अपने डेटा के साथ। कोई स्टोर नहीं और कोई खाता बनाने की ज़रूरत नहीं: फ़ाइल डाउनलोड करें और इंस्टॉल करें।',
   dl='ऐप डाउनलोड करें',
   note='हमेशा मौजूदा बिल्ड।',
   how_h='इंस्टॉल कैसे करें',
   steps=['जो ऐप चाहिए उस पर टैप करें और फ़ाइल डाउनलोड करें।',
          'फ़ोन पर डाउनलोड पूरा होने पर फ़ाइल खोलें।',
          'Android कहेगा कि फ़ाइल डिवाइस को नुकसान पहुँचा सकती है और इस ब्राउज़र से इंस्टॉल की अनुमति माँगेगा। यह चेतावनी हर उस ऐप को मिलती है जो Play से नहीं आता, और यह वही फ़ाइल है जो यह साइट अभी दी है।',
          'ऐप खोलें। यह हर बार प्रोजेक्ट का मौजूदा संस्करण दिखाता है, इसलिए बदलाव बिना नए डाउनलोड के पहुँच जाता है।'],
   cant='ये ऐप क्या नहीं कर सकते: इन्हें कनेक्शन चाहिए। पेज, रजिस्टर और हिसाब साइट से आते हैं, इसलिए बिना नेटवर्क ऐप ब्राउज़र का एरर पेज दिखाता है। और ये खुद अपडेट नहीं होते: हर नई वर्ज़न पर Android पुष्टि माँगता है।'),
 'zh-hans': dict(
   title='Android 应用 · Atlas Workbench',
   desc='六个免费 Android 应用，每个 Atlas Workbench 项目一个，从本站下载。没有商店，也不需要账号。',
   eyebrow='Android',
   h1='六个应用，每个项目一个',
   lede='每个项目都有自己的 Android 应用，免费，有自己的图标、自己的登录和自己的数据。没有商店，也不用注册账号：下载文件，安装即可。',
   dl='下载应用',
   note='始终是当前版本。',
   how_h='安装步骤',
   steps=['点选想要的应用并下载文件。',
          '手机下载完成后打开文件。',
          'Android 会提示该文件可能损害设备，并询问是否允许从此浏览器安装。所有不在 Play 上的应用都会收到这个提示，而这个文件正是本站刚刚提供的。',
          '打开应用。它每次显示项目的当前版本，所以项目改动无需重新下载即可生效。'],
   cant='这些应用做不到的事：它们需要联网。页面、登记册和计算都来自网站，没有网络时应用会显示浏览器的错误页。它们也不会自行更新：每个新版本都需要你在 Android 上确认。'),
}


NOSCRIPT = {
 'en': 'The download buttons need JavaScript. The same files are on the GitHub release: github.com/minagayid/egypt-customs-compass/releases',
 'ar': 'أزرار التنزيل محتاجة JavaScript. نفس الملفات موجودة على إصدار GitHub: github.com/minagayid/egypt-customs-compass/releases',
 'es': 'Los botones necesitan JavaScript. Los mismos archivos están en la versión de GitHub: github.com/minagayid/egypt-customs-compass/releases',
 'de': 'Die Schaltflächen brauchen JavaScript. Dieselben Dateien liegen im GitHub-Release: github.com/minagayid/egypt-customs-compass/releases',
 'fr': 'Les boutons ont besoin de JavaScript. Les mêmes fichiers sont dans la version GitHub : github.com/minagayid/egypt-customs-compass/releases',
 'ru': 'Кнопкам нужен JavaScript. Те же файлы есть в релизе на GitHub: github.com/minagayid/egypt-customs-compass/releases',
 'hi': 'डाउनलोड बटन के लिए JavaScript चाहिए। वही फ़ाइलें GitHub रिलीज़ पर हैं: github.com/minagayid/egypt-customs-compass/releases',
 'zh-hans': '下载按钮需要 JavaScript。相同文件也在 GitHub 发布页：github.com/minagayid/egypt-customs-compass/releases',
}


def _manifest(app, lang):
    """A web manifest for one project in one language.

    scope stays at the site root on purpose: the language switch and the sources page are
    outside the project's own path, and a narrower scope would push those taps out to
    Chrome in the middle of using the app.
    """
    return json.dumps({
        'id': '%s%s' % (pref(lang), app['path']),
        'name': app['name'],
        'short_name': app['name'],
        'start_url': '%s%s' % (pref(lang), app['path']),
        'scope': '/',
        'display': 'standalone',
        'background_color': app['color'],
        'theme_color': app['color'],
        'lang': lang,
        'dir': 'rtl' if lang == 'ar' else 'ltr',
        'icons': [{
            'src': '/app-icons/%s.png' % app['key'],
            'sizes': '512x512',
            'type': 'image/png',
            'purpose': 'any maskable',
        }],
    }, ensure_ascii=False, indent=2) + '\n'


def pref(lang):
    return '' if lang == 'en' else '/' + lang


def _download_page(lang, site):
    c = COPY[lang]
    cards = []
    for app in APPS:
        cards.append(
            '<article class="card">\n'
            '  <h3>%s</h3>\n'
            '  <p data-app="%s">%s</p>\n'
            '  <div class="actions"><a class="btn small" data-app-link="%s" '
            'href="#install" rel="noopener">%s</a></div>\n'
            '</article>' % (html.escape(app['name']), app['key'], html.escape(c['note']),
                            app['key'], html.escape(c['dl'])))
    steps = ''.join('<li>%s</li>' % html.escape(s) for s in c['steps'])
    body = (
        '<div class="wrap narrow">\n'
        '<section class="page-head">\n'
        '  <p class="eyebrow">%s</p>\n'
        '  <h1>%s</h1>\n'
        '  <p class="lede">%s</p>\n'
        '</section>\n'
        '<section><div class="cards">%s</div></section>\n'
        '<section id="install"><h2>%s</h2><ol>%s</ol>\n'
        '  <p>%s</p>\n'
        '  <noscript><p>%s</p></noscript>\n'
        '</section>\n'
        '</div>' % (html.escape(c['eyebrow']), html.escape(c['h1']),
                    html.escape(c['lede']), ''.join(cards),
                    html.escape(c['how_h']), steps, html.escape(c['cant']),
                    html.escape(NOSCRIPT[lang])))
    return site.chrome(lang, '/download/', body, c['title'], c['desc'], '/download/',
                       extra_head='<script src="/download/app.js" defer></script>')


def make_app_pages(root, pages, site):
    """Return the app assets and download pages, and mark the pages an app opens.

    pages is edited in place: every page gets the in-app script and stylesheet, each
    project page gets its manifest link, and the footer gets a link to /download/.
    """
    root = Path(root)
    version = site.asset_version(root)
    out = {}

    for app in APPS:
        icon = root / 'android' / 'icons' / app['key'] / 'mipmap-xxxhdpi' / 'ic_launcher.png'
        out['app-icons/%s.png' % app['key']] = icon.read_bytes()
        for lang in LANGS:
            # Archive paths are relative; the manifest's own URLs keep their leading slash.
            route = (pref(lang) + app['path']).lstrip('/')
            out[route + 'app.webmanifest'] = _manifest(app, lang)

    out['app/app.css'] = APP_CSS
    out['app/app.js'] = APP_JS
    out['download/app.js'] = DOWNLOAD_JS
    # The download pages go into the site's own page dict, so they get the same head and
    # footer treatment as everything else.
    for lang in LANGS:
        pages[site.page_path(lang, '/download/')] = _download_page(lang, site)

    head_common = ('<link rel="stylesheet" href="/app/app.css?v=%s">\n'
                   '<script src="/app/app.js?v=%s" defer></script>\n' % (version, version))
    project_pages = {}
    for app in APPS:
        for lang in LANGS:
            project_pages[site.page_path(lang, app['path'])] = (app, lang)

    for path, text in list(pages.items()):
        if not isinstance(text, str) or not path.endswith('.html') or '</head>' not in text:
            continue
        lang = path.split('/')[0] if path.split('/')[0] in LANGS else 'en'
        head = head_common
        if path in project_pages:
            app, lang = project_pages[path]
            head = ('<link rel="manifest" href="%s%sapp.webmanifest">\n'
                    '<link rel="apple-touch-icon" href="/app-icons/%s.png">\n'
                    % (pref(lang), app['path'], app['key'])) + head
        text = text.replace('</head>', head + '</head>', 1)
        text = text.replace(
            '  </ul>\n  <p class="fine">',
            '    <li><a href="%s/download/">%s</a></li>\n  </ul>\n  <p class="fine">'
            % (pref(lang), html.escape(COPY[lang]['eyebrow'])), 1)
        pages[path] = text

    return out
