(function () {
  'use strict';
  var T = {
    en: { h: 'Lab queue', sub: 'Cases a clinic recorded and addressed to this lab. Opened with the claim link this lab was sent; there is no sign-in on this page yet.', ref: 'This is the DentaLoop reference lab. It exists so the submit path is real end to end. No customer work goes to it.', loading: 'Reading the queue…', empty: 'No cases have arrived yet.', n: '{n} case(s)', bad: 'That claim link does not open this queue. Open the link this lab was sent, whole.', teeth: 'Teeth', units: 'Units', material: 'Material', shade: 'Shade', due: 'Due', versions: 'Versions', scan: 'Scan', none: 'none', foot: 'A case here is what the clinic recorded: the version, who recorded it, and when. It is not a clinical approval.', vline: 'v{n} · {at} · by {by}' },
    ar: { h: 'قائمة انتظار المعمل', sub: 'الحالات اللي العيادة سجلتها ووجّهتها للمعمل ده. بتتفتح بلينك المطالبة اللي المعمل اتبعتله؛ مفيش تسجيل دخول على الصفحة دي لسه.', ref: 'ده معمل DentaLoop المرجعي. موجود عشان مسار الإرسال يبقى حقيقي من أوله لآخره. مفيش شغل عملاء بيتبعت له.', loading: 'بيقرا القائمة…', empty: 'مفيش حالات وصلت لسه.', n: '{n} حالة', bad: 'لينك المطالبة ده مش بيفتح القائمة دي. افتح اللينك اللي المعمل اتبعتله كامل.', teeth: 'الأسنان', units: 'الوحدات', material: 'المادة', shade: 'اللون', due: 'الاستحقاق', versions: 'النسخ', scan: 'المسح', none: 'لا يوجد', foot: 'الحالة هنا هي اللي العيادة سجلتها: النسخة، ومين سجلها، وامتى. ده مش موافقة سريرية.', vline: 'نسخة {n} · {at} · بواسطة {by}' },
    de: { h: 'Warteschlange des Labors', sub: 'Fälle, die eine Praxis aufgenommen und an dieses Labor adressiert hat. Geöffnet mit dem Anspruchslink, den dieses Labor erhalten hat; eine Anmeldung gibt es hier noch nicht.', ref: 'Dies ist das DentaLoop-Referenzlabor. Es existiert, damit der Übermittlungsweg wirklich durchläuft. Es erhält keine Kundenarbeit.', loading: 'Warteschlange wird gelesen…', empty: 'Noch keine Fälle eingegangen.', n: '{n} Fall/Fälle', bad: 'Dieser Anspruchslink öffnet diese Warteschlange nicht. Öffnen Sie den Link vollständig, den das Labor erhalten hat.', teeth: 'Zähne', units: 'Einheiten', material: 'Material', shade: 'Farbe', due: 'Fällig', versions: 'Versionen', scan: 'Scan', none: 'keine', foot: 'Ein Fall hier ist das, was die Praxis aufgenommen hat: die Version, wer sie aufgenommen hat und wann. Das ist keine klinische Freigabe.', vline: 'v{n} · {at} · von {by}' },
    fr: { h: 'File d’attente du laboratoire', sub: 'Cas enregistrés par un cabinet et adressés à ce laboratoire. Ouvert avec le lien de revendication envoyé à ce laboratoire ; il n’y a pas encore de connexion sur cette page.', ref: 'Ceci est le laboratoire de référence DentaLoop. Il existe pour que l’envoi fonctionne de bout en bout. Aucun travail client ne lui est adressé.', loading: 'Lecture de la file…', empty: 'Aucun cas reçu pour l’instant.', n: '{n} cas', bad: 'Ce lien de revendication n’ouvre pas cette file. Ouvrez le lien envoyé au laboratoire, en entier.', teeth: 'Dents', units: 'Unités', material: 'Matériau', shade: 'Teinte', due: 'Échéance', versions: 'Versions', scan: 'Scan', none: 'aucun', foot: 'Un cas ici est ce que le cabinet a enregistré : la version, qui l’a enregistrée et quand. Ce n’est pas une validation clinique.', vline: 'v{n} · {at} · par {by}' },
    es: { h: 'Cola del laboratorio', sub: 'Casos que una clínica registró y dirigió a este laboratorio. Se abre con el enlace de reclamación que recibió el laboratorio; en esta página todavía no hay inicio de sesión.', ref: 'Este es el laboratorio de referencia de DentaLoop. Existe para que el envío funcione de principio a fin. No recibe trabajo de clientes.', loading: 'Leyendo la cola…', empty: 'Todavía no ha llegado ningún caso.', n: '{n} caso(s)', bad: 'Ese enlace de reclamación no abre esta cola. Abre el enlace que recibió el laboratorio, completo.', teeth: 'Dientes', units: 'Unidades', material: 'Material', shade: 'Color', due: 'Vence', versions: 'Versiones', scan: 'Escaneo', none: 'ninguno', foot: 'Un caso aquí es lo que la clínica registró: la versión, quién la registró y cuándo. No es una aprobación clínica.', vline: 'v{n} · {at} · por {by}' },
    ru: { h: 'Очередь лаборатории', sub: 'Случаи, которые клиника записала и адресовала этой лаборатории. Открывается по ссылке, отправленной лаборатории; входа на странице пока нет.', ref: 'Это справочная лаборатория DentaLoop. Она существует, чтобы путь отправки работал от начала до конца. Работа клиентов сюда не поступает.', loading: 'Чтение очереди…', empty: 'Случаи ещё не поступили.', n: '{n} случай(ев)', bad: 'Эта ссылка не открывает очередь. Откройте ссылку, отправленную лаборатории, целиком.', teeth: 'Зубы', units: 'Единицы', material: 'Материал', shade: 'Цвет', due: 'Срок', versions: 'Версии', scan: 'Скан', none: 'нет', foot: 'Случай здесь — это то, что записала клиника: версия, кто и когда её записал. Это не клиническое одобрение.', vline: 'в.{n} · {at} · {by}' },
    hi: { h: 'लैब कतार', sub: 'क्लिनिक ने जो केस दर्ज कर इस लैब को भेजे हैं। यह उस दावा-लिंक से खुलती है जो इस लैब को भेजा गया था; इस पेज पर अभी साइन-इन नहीं है।', ref: 'यह DentaLoop संदर्भ लैब है। यह इसलिए है कि भेजने का रास्ता शुरू से अंत तक असली हो। इसे कोई ग्राहक काम नहीं भेजा जाता।', loading: 'कतार पढ़ी जा रही है…', empty: 'अभी कोई केस नहीं आया।', n: '{n} केस', bad: 'यह दावा-लिंक यह कतार नहीं खोलता। लैब को भेजा गया लिंक पूरा खोलें।', teeth: 'दाँत', units: 'इकाइयाँ', material: 'सामग्री', shade: 'शेड', due: 'देय', versions: 'संस्करण', scan: 'स्कैन', none: 'कोई नहीं', foot: 'यहाँ का केस वही है जो क्लिनिक ने दर्ज किया: संस्करण, किसने दर्ज किया और कब। यह नैदानिक स्वीकृति नहीं है।', vline: 'v{n} · {at} · {by} द्वारा' },
    'zh-hans': { h: '实验室队列', sub: '诊所记录并发送给本实验室的病例。用发送给本实验室的认领链接打开；此页尚无登录。', ref: '这是 DentaLoop 参考实验室。它的存在是为了让提交流程真正跑通。不接收客户工作。', loading: '正在读取队列…', empty: '尚无病例到达。', n: '{n} 个病例', bad: '该认领链接无法打开此队列。请完整打开发送给实验室的链接。', teeth: '牙齿', units: '单位', material: '材料', shade: '色号', due: '到期', versions: '版本', scan: '扫描', none: '无', foot: '此处的病例就是诊所记录的内容：版本、记录人和时间。这不是临床批准。', vline: 'v{n} · {at} · {by}' }
  };
  var lang = (document.documentElement.lang || 'en').toLowerCase();
  if (!T[lang]) lang = lang.indexOf('zh') === 0 ? 'zh-hans' : 'en';
  var t = T[lang];
  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function fill(s, vars) { return String(s).replace(/\{(\w+)\}/g, function (m, k) { return vars[k] != null ? vars[k] : m; }); }
  function when(iso) { try { return new Date(iso).toISOString().slice(0, 16).replace('T', ' '); } catch (e) { return iso; } }

  document.title = 'DentaLoop · ' + t.h;
  $('q-h').textContent = t.h;
  $('q-sub').textContent = t.sub;
  $('q-foot').textContent = t.foot;

  var params = new URLSearchParams(location.search);
  var lab = params.get('lab') || 'reference-lab';
  var hash = new URLSearchParams(location.hash.replace(/^#/, ''));
  var token = hash.get('t') || '';
  $('q-status').textContent = t.loading;

  fetch('/api/dentaloop/case?lab=' + encodeURIComponent(lab), { headers: token ? { 'x-lab-token': token } : {}, cache: 'no-store' })
    .then(function (r) { return r.json().then(function (b) { return { status: r.status, body: b }; }); })
    .then(function (got) {
      var b = got.body || {};
      if (!b.ok) {
        $('q-status').textContent = b.code === 'bad_token' || b.code === 'need_token' ? t.bad : (b.message || t.bad);
        $('q-status').className = 'q-bad';
        return;
      }
      if (b.lab && b.lab.kind === 'reference') {
        var note = $('q-refnote');
        note.textContent = t.ref;
        note.hidden = false;
      }
      $('q-status').textContent = fill(t.n, { n: (b.cases || []).length });
      var host = $('q-cases');
      if (!(b.cases || []).length) { host.innerHTML = '<p class="q-meta">' + esc(t.empty) + '</p>'; return; }
      host.innerHTML = b.cases.map(function (c) {
        var v = c.last_version ? fill(t.vline, { n: c.last_version.n, at: when(c.last_version.at), by: esc(c.last_version.by || '—') }) : esc(t.none);
        return '<article class="q-card">' +
          '<h3>' + esc(c.reference) + ' · ' + esc(c.practice || '—') + '</h3>' +
          '<div class="q-row">' +
          '<span>' + esc(t.teeth) + ': <b>' + esc((c.teeth || []).join(' ')) + '</b></span>' +
          '<span>' + esc(t.units) + ': <b>' + esc(c.units) + '</b></span>' +
          '<span>' + esc(t.material) + ': <b>' + esc(c.material || '—') + '</b></span>' +
          '<span>' + esc(t.shade) + ': <b>' + esc(c.shade || '—') + '</b></span>' +
          '<span>' + esc(t.due) + ': <b>' + esc(c.due || '—') + '</b></span>' +
          '<span>' + esc(t.versions) + ': <b>' + esc(c.versions) + '</b></span>' +
          '</div>' +
          '<p class="q-meta">' + v + '</p>' +
          '<p class="q-meta">' + esc(t.scan) + ': ' + esc(c.scan ? (c.scan.name + ' · ' + c.scan.bytes + ' B') : t.none) + '</p>' +
          '</article>';
      }).join('');
    })
    .catch(function () {
      $('q-status').textContent = t.bad;
      $('q-status').className = 'q-bad';
    });
})();
