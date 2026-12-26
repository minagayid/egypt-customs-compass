/* DentaLoop lab queue: the cases a clinic recorded and addressed to this lab.
 *
 * The claim token arrives in the fragment (#t=...), so it is not sent to the server in a URL
 * and not written into a referrer; every request carries it in a header instead. There is no
 * sign-in on this page: the link is the key, and the page says so.
 */
(function () {
  'use strict';
  var T = {
    en: { h: 'Lab queue', sub: 'Cases a clinic recorded and addressed here. Opened with the claim link the lab was sent; the link is the key to it.', receiptDigest: 'Stored SHA-256 receipt', legacyScan: 'Scan integrity is unverified; request a fresh synthetic upload.', integrityFail: 'The scan did not match its stored receipt. Nothing was downloaded.', ref: 'This is the DentaLoop reference lab. It exists so the submit path is real end to end. No customer work goes to it.', loading: 'Reading the queue…', notopened: 'This queue has not been opened yet, so there is nothing to list. Open the whole claim link the lab was sent, and the cases appear here.', empty: 'No cases have arrived yet.', n: '{n} case(s)', bad: 'That claim link does not open this queue. Open the link this lab was sent, whole.', teeth: 'Teeth', units: 'Units', material: 'Material', shade: 'Shade', due: 'Due', versions: 'Versions', scan: 'Scan', none: 'none', foot: 'A case here is what the clinic recorded: the version, who recorded it, and when. It is not a clinical approval.', waiting: 'No case has appeared yet. A case recorded in the last minute can take a few seconds to reach this queue; this page checks again on its own.', vline: 'v{n} · {at} · by {by}', download: 'Download the scan', digest: 'SHA-256', noscan: 'No scan is attached to this case yet.', demo: 'Demonstration case', st_open: 'Open', st_demo: 'Demo', st_junk: 'Junk', st_archived: 'Archived', remove: 'Archive it', removed: 'Case archived. It is still stored, under Archived.', linknote: 'The claim link is the only key to this queue. There is no sign-in, and anyone holding the link can read these cases.', dlfail: 'The scan could not be downloaded. The claim link may have changed.', askremove: 'Archive this case? It leaves the open queue and is kept under Archived. Nothing is deleted.' , member: 'This lab opens its queue with a member link, not the lab link. Ask the lab owner for your own link.', openedby: 'Opened by {name}' },
    ar: { h: 'قائمة انتظار المعمل', sub: 'الحالات اللي العيادة سجلتها ووجّهتها للمعمل ده. بتتفتح بلينك المطالبة اللي المعمل اتبعتله؛ اللينك هو المفتاح.', receiptDigest: 'بصمة SHA-256 المسجلة', legacyScan: 'سلامة ملف المسح غير مؤكدة؛ اطلب رفع عينة تجريبية جديدة.', integrityFail: 'ملف المسح لا يطابق البصمة المسجلة. لم يتم تنزيل أي ملف.', ref: 'ده معمل DentaLoop المرجعي. موجود عشان مسار الإرسال يبقى حقيقي من أوله لآخره. مفيش شغل عملاء بيتبعت له.', loading: 'بيقرا القائمة…', notopened: 'القائمة دي لسه ما اتفتحتش، فمفيش حاجة تتعرض. افتح لينك المطالبة اللي المعمل اتبعتله كامل، والحالات هتظهر هنا.', empty: 'مفيش حالات وصلت لسه.', n: '{n} حالة', bad: 'لينك المطالبة ده مش بيفتح القائمة دي. افتح اللينك اللي المعمل اتبعتله كامل.', teeth: 'الأسنان', units: 'الوحدات', material: 'المادة', shade: 'اللون', due: 'الاستحقاق', versions: 'النسخ', scan: 'المسح', none: 'لا يوجد', foot: 'الحالة هنا هي اللي العيادة سجلتها: النسخة، ومين سجلها، وامتى. ده مش موافقة سريرية.', waiting: 'مفيش حالة ظهرت لسه. الحالة اللي اتسجلت في الدقيقة الأخيرة ممكن تاخد كام ثانية توصل للقائمة دي؛ الصفحة بتراجع لوحدها.', vline: 'نسخة {n} · {at} · بواسطة {by}', download: 'نزّل المسح', digest: 'بصمة SHA-256', noscan: 'مفيش مسح مرفق بالحالة دي لسه.', demo: 'حالة تجريبية', st_open: 'مفتوحة', st_demo: 'تجريبية', st_junk: 'غير صالحة', st_archived: 'مؤرشفة', remove: 'أرشفها', removed: 'الحالة اتأرشفت. لسه محفوظة تحت «مؤرشفة».', linknote: 'لينك المطالبة هو المفتاح الوحيد للقائمة دي. مفيش تسجيل دخول، وأي حد معاه اللينك يقدر يقرا الحالات دي.', dlfail: 'المسح ما اتنزّلش. ممكن اللينك اتغيّر.', askremove: 'تأرشف الحالة دي؟ هتخرج من القائمة المفتوحة وتفضل محفوظة تحت «مؤرشفة». مفيش حاجة بتتمسح.' , member: 'المعمل ده بيفتح قائمته بلينك عضو، مش لينك المعمل. اطلب من صاحب المعمل لينك خاص بيك.', openedby: 'اتفتحت بواسطة {name}' },
    de: { h: 'Warteschlange des Labors', sub: 'Fälle, die eine Praxis aufgenommen und an dieses Labor adressiert hat. Geöffnet mit dem Anspruchslink, den das Labor erhalten hat; der Link ist der Schlüssel.', receiptDigest: 'Gespeicherter SHA-256-Beleg', legacyScan: 'Scan-Integrität ungeprüft; neuen synthetischen Upload anfordern.', integrityFail: 'Der Scan stimmte nicht mit dem gespeicherten Beleg überein. Nichts wurde heruntergeladen.', ref: 'Dies ist das DentaLoop-Referenzlabor. Es existiert, damit der Übermittlungsweg wirklich durchläuft. Es erhält keine Kundenarbeit.', loading: 'Warteschlange wird gelesen…', notopened: 'Diese Warteschlange ist noch nicht geöffnet, deshalb steht hier nichts. Öffnen Sie den vollständigen Anspruchslink, den das Labor erhalten hat, und die Fälle erscheinen hier.', empty: 'Noch keine Fälle eingegangen.', n: '{n} Fall/Fälle', bad: 'Dieser Anspruchslink öffnet diese Warteschlange nicht. Öffnen Sie den Link vollständig, den das Labor erhalten hat.', teeth: 'Zähne', units: 'Einheiten', material: 'Material', shade: 'Farbe', due: 'Fällig', versions: 'Versionen', scan: 'Scan', none: 'keine', foot: 'Ein Fall hier ist das, was die Praxis aufgenommen hat: die Version, wer sie aufgenommen hat und wann. Das ist keine klinische Freigabe.', waiting: 'Noch ist kein Fall erschienen. Ein gerade aufgenommener Fall braucht manchmal ein paar Sekunden bis zu dieser Warteschlange; die Seite prüft von selbst erneut.', vline: 'v{n} · {at} · von {by}', download: 'Scan herunterladen', digest: 'SHA-256', noscan: 'Zu diesem Fall ist noch kein Scan hinterlegt.', demo: 'Demonstrationsfall', st_open: 'Offen', st_demo: 'Demo', st_junk: 'Ausschuss', st_archived: 'Archiviert', remove: 'Archivieren', removed: 'Fall archiviert. Er bleibt unter „Archiviert“ gespeichert.', linknote: 'Der Anspruchslink ist der einzige Schlüssel zu dieser Warteschlange. Es gibt keine Anmeldung, und wer den Link hat, kann diese Fälle lesen.', dlfail: 'Der Scan konnte nicht geladen werden. Vielleicht hat sich der Anspruchslink geändert.', askremove: 'Diesen Fall archivieren? Er verlässt die offene Warteschlange und bleibt unter „Archiviert“ erhalten. Nichts wird gelöscht.' , member: 'Dieses Labor öffnet seine Warteschlange mit einem Mitgliederlink, nicht mit dem Link des Labors. Bitten Sie um Ihren eigenen Link.', openedby: 'Geöffnet von {name}' },
    fr: { h: 'File d’attente du laboratoire', sub: 'Cas enregistrés par un cabinet et adressés à ce laboratoire. Ouvert avec le lien de revendication envoyé au laboratoire ; le lien en est la clé.', receiptDigest: 'Empreinte SHA-256 enregistrée', legacyScan: 'Intégrité du scan non vérifiée ; demandez un nouvel envoi synthétique.', integrityFail: 'Le scan ne correspond pas à l’empreinte enregistrée. Aucun fichier téléchargé.', ref: 'Ceci est le laboratoire de référence DentaLoop. Il existe pour que l’envoi fonctionne de bout en bout. Aucun travail client ne lui est adressé.', loading: 'Lecture de la file…', notopened: 'Cette file n’est pas encore ouverte : il n’y a donc rien à afficher. Ouvrez le lien de revendication complet envoyé au laboratoire, et les cas apparaîtront ici.', empty: 'Aucun cas reçu pour l’instant.', n: '{n} cas', bad: 'Ce lien de revendication n’ouvre pas cette file. Ouvrez le lien envoyé au laboratoire, en entier.', teeth: 'Dents', units: 'Unités', material: 'Matériau', shade: 'Teinte', due: 'Échéance', versions: 'Versions', scan: 'Scan', none: 'aucun', foot: 'Un cas ici est ce que le cabinet a enregistré : la version, qui l’a enregistrée et quand. Ce n’est pas une validation clinique.', waiting: 'Aucun cas n’apparaît encore. Un cas enregistré à l’instant peut mettre quelques secondes à rejoindre cette file ; la page vérifie de nouveau d’elle-même.', vline: 'v{n} · {at} · par {by}', download: 'Télécharger le scan', digest: 'SHA-256', noscan: 'Aucun scan n’est encore joint à ce cas.', demo: 'Cas de démonstration', st_open: 'Ouverts', st_demo: 'Démo', st_junk: 'Rebut', st_archived: 'Archivés', remove: 'Archiver', removed: 'Cas archivé. Il reste conservé sous « Archivés ».', linknote: 'Le lien de revendication est la seule clé de cette file. Il n’y a pas de connexion, et quiconque détient le lien peut lire ces cas.', dlfail: 'Le scan n’a pas pu être téléchargé. Le lien a peut-être changé.', askremove: 'Archiver ce cas ? Il quitte la file ouverte et reste conservé sous « Archivés ». Rien n’est supprimé.' , member: 'Ce laboratoire ouvre sa file avec un lien de membre, pas avec le lien du laboratoire. Demandez votre propre lien.', openedby: 'Ouverte par {name}' },
    es: { h: 'Cola del laboratorio', sub: 'Casos que una clínica registró y dirigió a este laboratorio. Se abre con el enlace de reclamación que recibió el laboratorio; el enlace es la llave.', receiptDigest: 'Huella SHA-256 registrada', legacyScan: 'Integridad del escaneo no verificada; solicita una nueva carga sintética.', integrityFail: 'El escaneo no coincide con la huella registrada. No se descargó nada.', ref: 'Este es el laboratorio de referencia de DentaLoop. Existe para que el envío funcione de principio a fin. No recibe trabajo de clientes.', loading: 'Leyendo la cola…', notopened: 'Esta cola todavía no está abierta, así que no hay nada que mostrar. Abra el enlace de reclamación completo que recibió el laboratorio y los casos aparecerán aquí.', empty: 'Todavía no ha llegado ningún caso.', n: '{n} caso(s)', bad: 'Ese enlace de reclamación no abre esta cola. Abre el enlace que recibió el laboratorio, completo.', teeth: 'Dientes', units: 'Unidades', material: 'Material', shade: 'Color', due: 'Vence', versions: 'Versiones', scan: 'Escaneo', none: 'ninguno', foot: 'Un caso aquí es lo que la clínica registró: la versión, quién la registró y cuándo. No es una aprobación clínica.', waiting: 'Todavía no aparece ningún caso. Un caso registrado hace un momento puede tardar unos segundos en llegar a esta cola; la página vuelve a mirar sola.', vline: 'v{n} · {at} · por {by}', download: 'Descargar el escaneo', digest: 'SHA-256', noscan: 'Este caso todavía no tiene escaneo adjunto.', demo: 'Caso de demostración', st_open: 'Abiertos', st_demo: 'Demo', st_junk: 'Descartados', st_archived: 'Archivados', remove: 'Archivar', removed: 'Caso archivado. Sigue guardado en «Archivados».', linknote: 'El enlace de reclamación es la única llave de esta cola. No hay inicio de sesión, y quien tenga el enlace puede leer estos casos.', dlfail: 'No se pudo descargar el escaneo. Puede que el enlace haya cambiado.', askremove: '¿Archivar este caso? Sale de la cola abierta y se conserva en «Archivados». No se borra nada.' , member: 'Este laboratorio abre su cola con un enlace de miembro, no con el enlace del laboratorio. Pida su propio enlace.', openedby: 'Abierta por {name}' },
    ru: { h: 'Очередь лаборатории', sub: 'Случаи, которые клиника записала и адресовала этой лаборатории. Открывается по ссылке, отправленной лаборатории; ссылка и есть ключ.', receiptDigest: 'Сохранённая контрольная сумма SHA-256', legacyScan: 'Целостность скана не проверена; запросите новую синтетическую загрузку.', integrityFail: 'Скан не совпал с сохранённой контрольной суммой. Ничего не скачано.', ref: 'Это справочная лаборатория DentaLoop. Она существует, чтобы путь отправки работал от начала до конца. Работа клиентов сюда не поступает.', loading: 'Чтение очереди…', notopened: 'Эта очередь ещё не открыта, поэтому здесь нечего показывать. Откройте полностью ссылку, отправленную лаборатории, и случаи появятся здесь.', empty: 'Случаи ещё не поступили.', n: '{n} случай(ев)', bad: 'Эта ссылка не открывает очередь. Откройте ссылку, отправленную лаборатории, целиком.', teeth: 'Зубы', units: 'Единицы', material: 'Материал', shade: 'Цвет', due: 'Срок', versions: 'Версии', scan: 'Скан', none: 'нет', foot: 'Случай здесь — это то, что записала клиника: версия, кто и когда её записал. Это не клиническое одобрение.', waiting: 'Случаев пока нет. Только что записанному случаю нужно несколько секунд, чтобы дойти до этой очереди; страница проверит ещё раз сама.', vline: 'в.{n} · {at} · {by}', download: 'Скачать скан', digest: 'SHA-256', noscan: 'К этому случаю скан ещё не приложен.', demo: 'Демонстрационный случай', st_open: 'Открытые', st_demo: 'Демо', st_junk: 'Брак', st_archived: 'В архиве', remove: 'В архив', removed: 'Случай в архиве. Он сохранён во вкладке «В архиве».', linknote: 'Ссылка — единственный ключ к этой очереди. Входа нет, и любой, у кого есть ссылка, может читать эти случаи.', dlfail: 'Скан не удалось скачать. Возможно, ссылка изменилась.', askremove: 'Отправить этот случай в архив? Он уйдёт из открытой очереди и сохранится в архиве. Ничего не удаляется.' , member: 'Эта лаборатория открывает очередь по ссылке участника, а не по ссылке лаборатории. Попросите свою ссылку.', openedby: 'Открыл(а) {name}' },
    hi: { h: 'लैब कतार', sub: 'क्लिनिक ने जो केस दर्ज कर इस लैब को भेजे हैं। यह उस दावा-लिंक से खुलती है जो लैब को भेजा गया था; लिंक ही कुंजी है।', receiptDigest: 'दर्ज SHA-256 फ़िंगरप्रिंट', legacyScan: 'स्कैन की अखंडता अप्रमाणित है; नया कृत्रिम नमूना अपलोड करने को कहें।', integrityFail: 'स्कैन दर्ज फ़िंगरप्रिंट से मेल नहीं खाता। कुछ डाउनलोड नहीं हुआ।', ref: 'यह DentaLoop संदर्भ लैब है। यह इसलिए है कि भेजने का रास्ता शुरू से अंत तक असली हो। इसे कोई ग्राहक काम नहीं भेजा जाता।', loading: 'कतार पढ़ी जा रही है…', notopened: 'यह कतार अभी खुली नहीं है, इसलिए यहाँ दिखाने के लिए कुछ नहीं है। लैब को भेजा गया पूरा दावा-लिंक खोलें, और केस यहाँ दिखेंगे।', empty: 'अभी कोई केस नहीं आया।', n: '{n} केस', bad: 'यह दावा-लिंक यह कतार नहीं खोलता। लैब को भेजा गया लिंक पूरा खोलें।', teeth: 'दाँत', units: 'इकाइयाँ', material: 'सामग्री', shade: 'शेड', due: 'देय', versions: 'संस्करण', scan: 'स्कैन', none: 'कोई नहीं', foot: 'यहाँ का केस वही है जो क्लिनिक ने दर्ज किया: संस्करण, किसने दर्ज किया और कब। यह नैदानिक स्वीकृति नहीं है।', waiting: 'अभी कोई केस नहीं दिखा। अभी-अभी दर्ज केस को इस कतार तक पहुँचने में कुछ सेकंड लग सकते हैं; यह पेज खुद फिर जाँचता है।', vline: 'v{n} · {at} · {by} द्वारा', download: 'स्कैन डाउनलोड करें', digest: 'SHA-256', noscan: 'इस केस के साथ अभी कोई स्कैन नहीं है।', demo: 'प्रदर्शन केस', st_open: 'खुले', st_demo: 'डेमो', st_junk: 'रद्दी', st_archived: 'संग्रहीत', remove: 'संग्रहीत करें', removed: 'केस संग्रहीत हो गया। यह संग्रहीत में सुरक्षित रहता है।', linknote: 'दावा-लिंक ही इस कतार की एकमात्र कुंजी है। साइन-इन नहीं है, और जिसके पास लिंक है वह ये केस पढ़ सकता है।', dlfail: 'स्कैन डाउनलोड नहीं हुआ। हो सकता है लिंक बदल गया हो।', askremove: 'यह केस संग्रहीत करें? यह खुली कतार से हट जाएगा और संग्रहीत में सुरक्षित रहेगा। कुछ भी मिटता नहीं।' , member: 'यह लैब अपनी कतार सदस्य-लिंक से खोलती है, लैब-लिंक से नहीं। अपना लिंक माँगें।', openedby: '{name} ने खोली' },
    'zh-hans': { h: '实验室队列', sub: '诊所记录并发送给本实验室的病例。用发送给该实验室的认领链接打开；链接即钥匙。', receiptDigest: '已记录的 SHA-256 摘要', legacyScan: '扫描文件完整性未经验证；请请求重新上传合成样本。', integrityFail: '扫描文件与已记录的摘要不符。未下载任何文件。', ref: '这是 DentaLoop 参考实验室。它的存在是为了让提交流程真正跑通。不接收客户工作。', loading: '正在读取队列…', notopened: '此队列尚未打开，因此这里没有可显示的内容。请完整打开发送给实验室的认领链接，病例会显示在这里。', empty: '尚无病例到达。', n: '{n} 个病例', bad: '该认领链接无法打开此队列。请完整打开发送给实验室的链接。', teeth: '牙齿', units: '单位', material: '材料', shade: '色号', due: '到期', versions: '版本', scan: '扫描', none: '无', foot: '此处的病例就是诊所记录的内容：版本、记录人和时间。这不是临床批准。', waiting: '尚无病例显示。刚刚记录的病例可能需要几秒才能到达此队列；本页会自动再次检查。', vline: 'v{n} · {at} · {by}', download: '下载扫描文件', digest: 'SHA-256', noscan: '该病例尚未附带扫描文件。', demo: '演示病例', st_open: '待处理', st_demo: '演示', st_junk: '废件', st_archived: '已归档', remove: '归档', removed: '病例已归档，仍保存在“已归档”中。', linknote: '认领链接是打开本队列的唯一钥匙。没有登录，任何持有链接的人都能读取这些病例。', dlfail: '无法下载扫描文件。链接可能已更改。', askremove: '归档此病例？它将离开待处理队列并保存在“已归档”中，不会删除任何内容。', member: '本实验室用成员链接打开队列，而不是实验室链接。请向实验室索取你自己的链接。', openedby: '由 {name} 打开' }
  };
  var LANG_NAME = { en: 'English', ar: 'العربية', es: 'Español', de: 'Deutsch', fr: 'Français', ru: 'Русский', hi: 'हिन्दी', 'zh-hans': '简体中文' };
  var lang = (document.documentElement.lang || 'en').toLowerCase();
  if (!T[lang]) lang = lang.indexOf('zh') === 0 ? 'zh-hans' : 'en';
  var t = T[lang];
  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function fill(s, vars) { return String(s).replace(/\{(\w+)\}/g, function (m, k) { return vars[k] != null ? vars[k] : m; }); }
  function when(iso) { try { return new Date(iso).toISOString().slice(0, 16).replace('T', ' '); } catch (e) { return iso; } }
  function size(b) { return b < 1024 ? b + ' B' : b >= 1048576 ? (b / 1048576).toFixed(1) + ' MB' : Math.round(b / 1024) + ' KB'; }

  // The word for "language" in the page's own language. The header ships
  // aria-label="Language" in English on every queue page, and the chip below is then filled
  // with the language's own name, so the name a screen reader reads did not contain the words
  // on screen - WCAG 2.5.3, and axe flags the control in every language that has this page.
  var LANG_WORD = { en: 'Language', ar: 'اللغة', es: 'Idioma', de: 'Sprache', fr: 'Langue', ru: 'Язык', hi: 'भाषा', 'zh-hans': '语言' };

  // The language chip shows the language the page is in, and the list marks it.
  (function () {
    var chip = document.querySelector('.langs summary span');
    if (chip && LANG_NAME[lang]) chip.textContent = LANG_NAME[lang];
    var sum = document.querySelector('.langs summary');
    if (sum && LANG_NAME[lang]) {
      sum.setAttribute('aria-label',
        (LANG_WORD[lang] || LANG_WORD.en) + (lang === 'zh-hans' ? '：' : ': ') + LANG_NAME[lang]);
    }
    var here = location.pathname;
    Array.prototype.forEach.call(document.querySelectorAll('.langs-list a'), function (a) {
      if (a.getAttribute('href') === here) { a.setAttribute('aria-current', 'true'); }
    });
  })();

  document.title = 'DentaLoop · ' + t.h;
  $('q-h').textContent = t.h;
  $('q-sub').textContent = t.sub;
  $('q-foot').textContent = t.foot;

  var params = new URLSearchParams(location.search);
  var lab = params.get('lab') || 'reference-lab';
  var hash = new URLSearchParams(location.hash.replace(/^#/, ''));
  var token = hash.get('t') || '';
  $('q-status').textContent = t.loading;

  // Four states and no fifth: a lab distinguishes open work, its own demos, cases filed by
  // mistake, and finished ones. The state lives in the URL, so a queue can be linked to.
  //
  // The filters belong to the lab, not to the page. They are drawn only once a queue has opened
  // with a link that works: a stranger who has no link was being shown Demo, Junk and Archived
  // over an empty page, which offers a filing system to someone who cannot see a single case.
  var stateNow = params.get('state') || 'open';
  var tabsDrawn = false;
  function drawTabs() {
    if (tabsDrawn) return;
    tabsDrawn = true;
    var row = document.createElement('div');
    row.className = 'q-tabs';
    [['open', 'st_open'], ['demo', 'st_demo'], ['junk', 'st_junk'], ['archived', 'st_archived']].forEach(function (pair) {
      var b = document.createElement('button');
      b.type = 'button';
      b.textContent = t[pair[1]];
      if (pair[0] === stateNow) { b.className = 'on'; b.setAttribute('aria-current', 'true'); }
      b.onclick = function () {
        var u = new URL(location.href);
        if (pair[0] === 'open') u.searchParams.delete('state'); else u.searchParams.set('state', pair[0]);
        location.href = u.toString();
      };
      row.appendChild(b);
    });
    var host = document.getElementById('q-cases');
    if (host && host.parentNode) host.parentNode.insertBefore(row, host);
  }


  function api(method, path) {
    return fetch(path, { method: method, headers: token ? { 'x-lab-token': token } : {}, cache: 'no-store' })
      .then(function (r) { return r.json().then(function (b) { return { status: r.status, body: b || {} }; }); });
  }

  function render(b) {
    /* A page that says "this lab" twice and never names it is a page that could belong to anyone.
       The answer says which lab this queue is; the heading says it too, so the reader knows whose
       queue they are reading before they read a single case. */
    if (b.lab && b.lab.name) $('q-h').textContent = t.h + ' \u00b7 ' + b.lab.name;
    /* Who opened it, when the lab has named members: the same list read by two people is not
       the same event, and the page should not pretend the lab is one reader. */
    var opened = b.opened_by && b.opened_by.member ? ' · ' + fill(t.openedby, { name: b.opened_by.member }) : '';
    $('q-status').textContent = fill(t.n, { n: (b.cases || []).length }) + opened;
    var host = $('q-cases');
    if (!(b.cases || []).length) {
      /* Two sentences, in this order: the queue is empty, and a case recorded a moment ago can
         still be on its way. It used to print only the second, which reads as "wait" to a lab
         that has nothing coming. */
      host.innerHTML = '<p class="q-empty">' + esc(t.empty) + '</p>' +
        '<p class="q-meta">' + esc(t.waiting) + '</p>';
      return;
    }
    host.innerHTML = b.cases.map(function (c) {
      var v = c.last_version ? fill(t.vline, { n: c.last_version.n, at: when(c.last_version.at), by: esc(c.last_version.by || '—') }) : esc(t.none);
      var hasRawScan = !!(c.scan && c.scan.stored && c.scan.sha256_scheme === 'raw-bytes-v1' &&
        /^[a-f0-9]{64}$/.test(c.scan.sha256 || '') && Number.isSafeInteger(c.scan.bytes) &&
        c.scan.bytes > 0 && c.scan.bytes <= 24 * 1024 * 1024);
      var scan = hasRawScan
        ? esc(t.scan) + ': ' + esc(size(c.scan.bytes)) + ' · ' + esc(t.receiptDigest) + ' ' + esc(c.scan.sha256.slice(0, 16)) + '…'
        : esc(c.scan && c.scan.stored ? t.legacyScan : t.noscan);
      return '<article class="q-card" data-ref="' + esc(c.reference) + '">' +
        '<h3>' + esc(c.reference) + ' · ' + esc(c.practice || '—') +
        (c.demo ? '<span class="q-demo">' + esc(t.demo) + '</span>' : '') + '</h3>' +
        '<div class="q-row">' +
        '<span>' + esc(t.teeth) + ': <b>' + esc((c.teeth || []).join(' ')) + '</b></span>' +
        '<span>' + esc(t.units) + ': <b>' + esc(c.units) + '</b></span>' +
        '<span>' + esc(t.material) + ': <b>' + esc(c.material || '—') + '</b></span>' +
        '<span>' + esc(t.shade) + ': <b>' + esc(c.shade || '—') + '</b></span>' +
        '<span>' + esc(t.due) + ': <b>' + esc(c.due || '—') + '</b></span>' +
        '<span>' + esc(t.versions) + ': <b>' + esc(c.versions) + '</b></span>' +
        '</div>' +
        '<p class="q-meta">' + v + '</p>' +
        '<p class="q-meta">' + scan + '</p>' +
        '<div class="q-acts">' +
        (hasRawScan ? '<button type="button" class="d-btn sec" data-dl="' + esc(c.reference) + '" data-sha="' + esc(c.scan.sha256) + '" data-bytes="' + c.scan.bytes + '">' + esc(t.download) + '</button>' : '') +
        '<button type="button" class="d-btn sec" data-rm="' + esc(c.reference) + '">' + esc(t.remove) + '</button>' +
        '</div>' +
        '</article>';
    }).join('');

    Array.prototype.forEach.call(host.querySelectorAll('[data-dl]'), function (btn) {
      btn.onclick = function () {
        var ref = btn.getAttribute('data-dl');
        var expected = btn.getAttribute('data-sha'), expectedBytes = Number(btn.getAttribute('data-bytes'));
        if (btn.disabled) return;
        btn.disabled = true;
        return fetch('/api/dentaloop/scan?ref=' + encodeURIComponent(ref), { headers: { 'x-lab-token': token }, cache: 'no-store' })
          .then(function (r) {
            if (r.status === 409) throw new Error('integrity');
            if (!r.ok) throw new Error('no');
            if (r.headers.get('x-scan-sha256') !== expected) throw new Error('integrity');
            return r.blob();
          })
          .then(async function (blob) {
            if (blob.size !== expectedBytes || !globalThis.crypto?.subtle) throw new Error('integrity');
            var bytes = await blob.arrayBuffer();
            var digest = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)),
              function (b) { return b.toString(16).padStart(2, '0'); }).join('');
            if (digest !== expected) throw new Error('integrity');
            var a = document.createElement('a');
            a.href = URL.createObjectURL(blob);
            a.download = ref + '.stl';
            a.click();
            setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
          })
          .catch(function (error) { $('q-status').textContent = error.message === 'integrity' ? t.integrityFail : t.dlfail; $('q-status').className = 'q-bad'; })
          .finally(function () { btn.disabled = false; });
      };
    });
    Array.prototype.forEach.call(host.querySelectorAll('[data-rm]'), function (btn) {
      btn.onclick = function () {
        if (!window.confirm(t.askremove)) return;
        var ref = btn.getAttribute('data-rm');
        // A lab archives; it never destroys a clinic's case. The hard delete stays in the
        // API for the owner, and is not reachable from this page.
        fetch('/api/dentaloop/case?ref=' + encodeURIComponent(ref), { method: 'PATCH', headers: Object.assign({ 'content-type': 'application/json' }, token ? { 'x-lab-token': token } : {}), body: JSON.stringify({ state: 'archived' }), cache: 'no-store' })
          .then(function (r) { return r.json(); }).then(function (got) {
          if (got.body.ok) { $('q-status').textContent = t.removed; load(); }
        });
      };
    });
  }

  function load() {
    api('GET', '/api/dentaloop/case?lab=' + encodeURIComponent(lab) + (params.get('state') ? '&state=' + encodeURIComponent(params.get('state')) : '')).then(function (got) {
      var b = got.body || {};
      if (!b.ok) {
        /* Two different people reach this branch and they need different sentences.
           Someone with no link at all has done nothing wrong and is not looking at an error:
           the page explains what the queue is opened with, in the same neutral tone as the rest
           of it, and shows no filters. Someone who did bring a link that was refused is told
           that, in the error tone, because something they hold did not work.
           A lab that names its members opens its queue with a member's own link, so the lab-wide
           link gets its own sentence rather than "that link does not open this queue". */
        var refused = b.code === 'bad_token' || b.code === 'member_token_required';
        if (!token && !refused) {
          $('q-status').textContent = t.linknote;
          $('q-status').className = 'q-meta';
          /* And the place the cases would be says which state the queue is in. It used to stay
             blank between the link sentence above and the footer below, which reads as a page
             that failed rather than a queue nobody has opened - and an empty queue that looks
             broken is the first thing a lab sees. "No cases have arrived" is a different
             sentence and stays for the lab that has opened the queue. */
          $('q-cases').innerHTML = '<p class="q-empty">' + esc(t.notopened) + '</p>';
          return;
        }
        $('q-status').textContent = b.code === 'member_token_required' ? t.member
          : (b.code === 'bad_token' || b.code === 'need_token' ? t.bad : (b.message || t.bad));
        $('q-status').className = 'q-bad';
        return;
      }
      if (b.lab && b.lab.kind === 'reference') {
        var note = $('q-refnote');
        note.textContent = t.ref;
        note.hidden = false;
      }
      $('q-foot').textContent = t.foot + ' ' + t.linknote;
      drawTabs();
      render(b);
      // A case recorded a moment ago reaches the store first and the list a little later, so
      // an empty queue looks again twice before it settles.
      if (!(b.cases || []).length && !window.__qRetried) {
        window.__qRetried = 1;
        setTimeout(function () { window.__qRetried = 2; load(); }, 6000);
      } else if (!(b.cases || []).length && window.__qRetried === 1) {
        setTimeout(load, 9000);
      }
    }).catch(function () {
      $('q-status').textContent = t.bad;
      $('q-status').className = 'q-bad';
    });
  }
  load();
})();
