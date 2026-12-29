/* Strings for Denta Lab. Keys match the Atlas locale keys: en, ar, fr, es, de, ru, hi, zh-hans. */
(function (root) {
  'use strict';
  var S = {};
  S.en = { name:'English', title:'Denta Lab', sub:'Tooth numbering, case builder and a scan-file check',
    conv:'Convert a tooth number', system:'Numbering system', fdi:'FDI', universal:'Universal', palmer:'Palmer', input:'Tooth', ph:'e.g. 16, 3, UR6',
    invalid:'Not a valid tooth in this system.', type:'Type', arch:'Arch', upper:'Upper', lower:'Lower', primary:'Primary', permanent:'Permanent',
    incisor:'Incisor', canine:'Canine', premolar:'Premolar', molar:'Molar',
    chart:'Tooth chart', chart_hint:'Tap teeth to add or remove them from the case.', right:'Patient right', left:'Patient left',
    selected:'Selected teeth', none:'No teeth selected.', clear:'Clear', case_kept:'The case is kept in this browser as you build it, so a reload or a language switch does not lose it. Clear starts a new one.',
    cased:'Case builder', role:'I am a', clinic:'Clinic', lab:'Lab', ind:'Indication', crown:'Crown', bridge:'Bridge', inlay:'Inlay / onlay', veneer:'Veneer', other:'Other',
    stl:'Scan file (STL)', stl_pick:'Choose an STL file', stl_local:'The file is read in your browser only. Nothing is uploaded or saved.', stl_ok:'Binary STL, {n} triangles, {kb} KB.', stl_ascii:'ASCII STL, {n} facets, {kb} KB.', stl_bad:'This does not look like an STL file.',
    w_bridge_n:'A bridge needs at least three teeth in the case.', w_bridge_a:'A bridge spans one arch. These teeth are in both arches.', w_mix:'The case mixes primary and permanent teeth.',
    summary:'Case summary', copy:'Copy', copied:'Copied', s_role:'From', s_ind:'Indication', s_teeth:'Teeth (FDI / Universal / Palmer)', s_file:'Scan', s_none:'none attached',
    labs:'Lab list', labs_warn:'These are leads from a research workbook, not partners. No lab here has agreed to receive cases and none is ready for routing. Check with the lab yourself before sending anything.',
    f_all:'All leads', f_stl:'STL intake advertised', search:'Search by name', status:'Status in workbook', optin:'No opt-in verified', routing:'Not ready',
    src:'Source', checked:'Checked', claim:'Workbook note (original text)', count:'{n} of {t} leads', formats:'Formats', city:'Area', unk:'not listed', lang:'Language',
    foot:'Research tool. Not a medical device. Numbering uses fixed tables; lab data comes from DentaLoop Final.xlsx (checked 3 to 9 Dec 2026). Teeth segmentation model: 0.718 mIoU on its own held-out split as published; 0.662 IoU on a random 60 of the CC0 set, an upper bound because the original 518/80 split lives in the training notebook; on 12 radiographs from a different source it found a plausible 21% teeth area, with no masks to score against. Training data CC0, weights CC0, so the model is usable commercially.' };
  S.ar = { name:'العربية', title:'Denta Lab', sub:'ترقيم الأسنان، وإنشاء الحالة، وفحص ملف المسح',
    conv:'تحويل رقم السن', system:'نظام الترقيم', fdi:'FDI', universal:'العالمي', palmer:'بالمر', input:'السن', ph:'مثلًا 16 أو 3 أو UR6',
    invalid:'ليس سنًّا صحيحًا في هذا النظام.', type:'النوع', arch:'الفك', upper:'العلوي', lower:'السفلي', primary:'أسنان لبنية', permanent:'أسنان دائمة',
    incisor:'قاطع', canine:'ناب', premolar:'ضاحك', molar:'طاحن',
    chart:'مخطط الأسنان', chart_hint:'اضغط على السن لإضافته إلى الحالة أو إزالته.', right:'يمين المريض', left:'يسار المريض',
    selected:'الأسنان المختارة', none:'لم يتم اختيار أسنان.', clear:'إفراغ', case_kept:'الحالة بتتحفظ في المتصفح ده وإنت بتبنيها، فلو عملت تحديث للصفحة أو غيّرت اللغة مش هتضيع. إفراغ بيبدأ حالة جديدة.',
    cased:'بيانات الحالة', role:'أنا', clinic:'عيادة', lab:'معمل', ind:'نوع العمل', crown:'تاج', bridge:'جسر', inlay:'حشوة داخلية / خارجية', veneer:'قشرة', other:'أخرى',
    stl:'ملف المسح (STL)', stl_pick:'اختار ملف المسح', stl_local:'يُقرأ الملف داخل متصفحك فقط. لا يُرفع ولا يُحفظ أي شيء.', stl_ok:'STL ثنائي، عدد المثلثات {n}، {kb} كيلوبايت.', stl_ascii:'STL نصي، عدد الأوجه {n}، {kb} كيلوبايت.', stl_bad:'هذا لا يبدو ملف STL صالحًا.',
    w_bridge_n:'الجسر يحتاج ثلاثة أسنان على الأقل في الحالة.', w_bridge_a:'الجسر يمتد في فك واحد، وهذه الأسنان في الفكين.', w_mix:'الحالة تخلط بين أسنان لبنية ودائمة.',
    summary:'ملخص الحالة', copy:'نسخ', copied:'تم النسخ', s_role:'الجهة', s_ind:'نوع العمل', s_teeth:'الأسنان (FDI / عالمي / بالمر)', s_file:'المسح', s_none:'لا يوجد ملف',
    labs:'قائمة المعامل', labs_warn:'هذه قائمة عملاء محتملين من ملف بحث، وليست شركاء. لم يوافق أي معمل هنا على استقبال حالات، ولا يوجد معمل جاهز للتوجيه. تواصل مع المعمل بنفسك قبل إرسال أي شيء.',
    f_all:'الكل', f_stl:'يعلن قبول ملفات STL', search:'ابحث بالاسم', status:'الحالة في الملف', optin:'لا توجد موافقة مؤكدة', routing:'غير جاهز',
    src:'المصدر', checked:'تاريخ الفحص', claim:'ملاحظة الملف (النص الأصلي)', count:'{n} من {t}', formats:'الصيغ', city:'المنطقة', unk:'غير مذكور', lang:'اللغة',
    foot:'أداة بحثية وليست جهازًا طبيًا. الترقيم من جداول ثابتة، وبيانات المعامل من DentaLoop Final.xlsx (فُحصت من 3 إلى 9 ديسمبر 2026). نموذج تقطيع الأسنان: 0.718 mIoU على التقسيم المحجوز كما نُشر؛ و0.662 IoU على 60 صورة عشوائية من مجموعة CC0، وهو حد أعلى لأن التقسيم الأصلي 518/80 داخل دفتر التدريب؛ وعلى 12 صورة أشعة من مصدر آخر وجد مساحة أسنان معقولة 21٪، بدون أقنعة للحكم عليها. بيانات التدريب CC0 والأوزان CC0، فالنموذج صالح للاستخدام التجاري.' };
  S.fr = { name:'Français', title:'Denta Lab', sub:'Numérotation des dents, dossier de cas et vérification d’un fichier de scan',
    conv:'Convertir un numéro de dent', system:'Système de numérotation', fdi:'FDI', universal:'Universel', palmer:'Palmer', input:'Dent', ph:'ex. 16, 3, UR6',
    invalid:'Dent non valide dans ce système.', type:'Type', arch:'Arcade', upper:'Supérieure', lower:'Inférieure', primary:'Temporaire', permanent:'Permanente',
    incisor:'Incisive', canine:'Canine', premolar:'Prémolaire', molar:'Molaire',
    chart:'Schéma dentaire', chart_hint:'Touchez les dents pour les ajouter au cas ou les retirer.', right:'Droite du patient', left:'Gauche du patient',
    selected:'Dents sélectionnées', none:'Aucune dent sélectionnée.', clear:'Effacer', case_kept:'Le dossier est conservé dans ce navigateur au fur et à mesure : un rechargement ou un changement de langue ne le perd pas. Effacer en commence un nouveau.',
    cased:'Constructeur de cas', role:'Je suis', clinic:'Cabinet', lab:'Laboratoire', ind:'Indication', crown:'Couronne', bridge:'Bridge', inlay:'Inlay / onlay', veneer:'Facette', other:'Autre',
    stl:'Fichier de scan (STL)', stl_pick:'Choisir un fichier STL', stl_local:'Le fichier est lu dans votre navigateur uniquement. Rien n’est envoyé ni enregistré.', stl_ok:'STL binaire, {n} triangles, {kb} Ko.', stl_ascii:'STL ASCII, {n} facettes, {kb} Ko.', stl_bad:'Ce fichier ne ressemble pas à un STL.',
    w_bridge_n:'Un bridge demande au moins trois dents dans le cas.', w_bridge_a:'Un bridge couvre une seule arcade. Ces dents sont sur les deux.', w_mix:'Le cas mélange dents temporaires et permanentes.',
    summary:'Résumé du cas', copy:'Copier', copied:'Copié', s_role:'De', s_ind:'Indication', s_teeth:'Dents (FDI / Universel / Palmer)', s_file:'Scan', s_none:'aucun joint',
    labs:'Liste des laboratoires', labs_warn:'Ce sont des pistes tirées d’un classeur de recherche, pas des partenaires. Aucun laboratoire ici n’a accepté de recevoir des cas et aucun n’est prêt pour l’acheminement. Contactez vous-même le laboratoire avant d’envoyer quoi que ce soit.',
    f_all:'Toutes les pistes', f_stl:'Réception STL annoncée', search:'Rechercher par nom', status:'Statut dans le classeur', optin:'Aucun accord vérifié', routing:'Pas prêt',
    src:'Source', checked:'Vérifié le', claim:'Note du classeur (texte d’origine)', count:'{n} sur {t} pistes', formats:'Formats', city:'Zone', unk:'non indiqué', lang:'Langue',
    foot:'Outil de recherche, pas un dispositif médical. La numérotation vient de tables fixes ; les données des laboratoires viennent de DentaLoop Final.xlsx (vérifiées du 3 au 9 déc. 2026).' };
  S.es = { name:'Español', title:'Denta Lab', sub:'Numeración dental, creador de casos y comprobación de un archivo de escaneo',
    conv:'Convertir un número de diente', system:'Sistema de numeración', fdi:'FDI', universal:'Universal', palmer:'Palmer', input:'Diente', ph:'p. ej. 16, 3, UR6',
    invalid:'No es un diente válido en este sistema.', type:'Tipo', arch:'Arcada', upper:'Superior', lower:'Inferior', primary:'Temporal', permanent:'Permanente',
    incisor:'Incisivo', canine:'Canino', premolar:'Premolar', molar:'Molar',
    chart:'Odontograma', chart_hint:'Toca los dientes para añadirlos al caso o quitarlos.', right:'Derecha del paciente', left:'Izquierda del paciente',
    selected:'Dientes seleccionados', none:'Ningún diente seleccionado.', clear:'Borrar', case_kept:'El caso se guarda en este navegador mientras lo construyes, así que recargar o cambiar de idioma no lo pierde. Borrar empieza uno nuevo.',
    cased:'Creador de casos', role:'Soy', clinic:'Clínica', lab:'Laboratorio', ind:'Indicación', crown:'Corona', bridge:'Puente', inlay:'Incrustación / onlay', veneer:'Carilla', other:'Otra',
    stl:'Archivo de escaneo (STL)', stl_pick:'Elegir un archivo STL', stl_local:'El archivo se lee solo en tu navegador. No se sube ni se guarda nada.', stl_ok:'STL binario, {n} triángulos, {kb} KB.', stl_ascii:'STL ASCII, {n} facetas, {kb} KB.', stl_bad:'Esto no parece un archivo STL.',
    w_bridge_n:'Un puente necesita al menos tres dientes en el caso.', w_bridge_a:'Un puente abarca una sola arcada. Estos dientes están en las dos.', w_mix:'El caso mezcla dientes temporales y permanentes.',
    summary:'Resumen del caso', copy:'Copiar', copied:'Copiado', s_role:'De', s_ind:'Indicación', s_teeth:'Dientes (FDI / Universal / Palmer)', s_file:'Escaneo', s_none:'ninguno adjunto',
    labs:'Lista de laboratorios', labs_warn:'Son pistas de un libro de investigación, no socios. Ningún laboratorio de aquí ha aceptado recibir casos y ninguno está listo para derivación. Consulta tú mismo con el laboratorio antes de enviar nada.',
    f_all:'Todas las pistas', f_stl:'Anuncian recepción de STL', search:'Buscar por nombre', status:'Estado en el libro', optin:'Sin aceptación verificada', routing:'No listo',
    src:'Fuente', checked:'Revisado', claim:'Nota del libro (texto original)', count:'{n} de {t} pistas', formats:'Formatos', city:'Zona', unk:'no indicado', lang:'Idioma',
    foot:'Herramienta de investigación, no un producto sanitario. La numeración usa tablas fijas; los datos de laboratorios vienen de DentaLoop Final.xlsx (revisados del 3 al 9 dic. 2026).' };
  S.de = { name:'Deutsch', title:'Denta Lab', sub:'Zahnnummerierung, Fallerfassung und Prüfung einer Scan-Datei',
    conv:'Zahnnummer umrechnen', system:'Nummerierungssystem', fdi:'FDI', universal:'Universal', palmer:'Palmer', input:'Zahn', ph:'z. B. 16, 3, UR6',
    invalid:'In diesem System kein gültiger Zahn.', type:'Typ', arch:'Kiefer', upper:'Oberkiefer', lower:'Unterkiefer', primary:'Milchzahn', permanent:'Bleibender Zahn',
    incisor:'Schneidezahn', canine:'Eckzahn', premolar:'Prämolar', molar:'Molar',
    chart:'Zahnschema', chart_hint:'Zähne antippen, um sie dem Fall hinzuzufügen oder zu entfernen.', right:'Rechts des Patienten', left:'Links des Patienten',
    selected:'Gewählte Zähne', none:'Keine Zähne gewählt.', clear:'Leeren', case_kept:'Der Fall wird in diesem Browser mitgeschrieben, damit ein Neuladen oder ein Sprachwechsel ihn nicht verliert. Leeren beginnt einen neuen.',
    cased:'Fallerfassung', role:'Ich bin', clinic:'Praxis', lab:'Labor', ind:'Indikation', crown:'Krone', bridge:'Brücke', inlay:'Inlay / Onlay', veneer:'Veneer', other:'Sonstiges',
    stl:'Scandatei (STL)', stl_pick:'STL-Datei wählen', stl_local:'Die Datei wird nur in Ihrem Browser gelesen. Nichts wird hochgeladen oder gespeichert.', stl_ok:'Binäres STL, {n} Dreiecke, {kb} KB.', stl_ascii:'ASCII-STL, {n} Facetten, {kb} KB.', stl_bad:'Das sieht nicht nach einer STL-Datei aus.',
    w_bridge_n:'Eine Brücke braucht mindestens drei Zähne im Fall.', w_bridge_a:'Eine Brücke liegt in einem Kiefer. Diese Zähne liegen in beiden.', w_mix:'Der Fall mischt Milchzähne und bleibende Zähne.',
    summary:'Fallübersicht', copy:'Kopieren', copied:'Kopiert', s_role:'Von', s_ind:'Indikation', s_teeth:'Zähne (FDI / Universal / Palmer)', s_file:'Scan', s_none:'keiner angehängt',
    labs:'Labliste', labs_warn:'Das sind Hinweise aus einer Recherchetabelle, keine Partner. Kein Labor hier hat zugesagt, Fälle anzunehmen, und keines ist für die Weiterleitung bereit. Fragen Sie das Labor selbst, bevor Sie etwas senden.',
    f_all:'Alle Hinweise', f_stl:'STL-Annahme angegeben', search:'Nach Namen suchen', status:'Status in der Tabelle', optin:'Keine Zusage belegt', routing:'Nicht bereit',
    src:'Quelle', checked:'Geprüft', claim:'Tabellenvermerk (Originaltext)', count:'{n} von {t} Hinweisen', formats:'Formate', city:'Gebiet', unk:'nicht angegeben', lang:'Sprache',
    foot:'Forschungswerkzeug, kein Medizinprodukt. Die Nummerierung nutzt feste Tabellen; die Labordaten stammen aus DentaLoop Final.xlsx (geprüft 3. bis 9. Dez. 2026).' };
  S.ru = { name:'Русский', title:'Denta Lab', sub:'Нумерация зубов, карточка случая и проверка файла сканирования',
    conv:'Перевести номер зуба', system:'Система нумерации', fdi:'FDI', universal:'Универсальная', palmer:'Палмер', input:'Зуб', ph:'напр. 16, 3, UR6',
    invalid:'Для этой системы такого зуба нет.', type:'Тип', arch:'Челюсть', upper:'Верхняя', lower:'Нижняя', primary:'Молочный', permanent:'Постоянный',
    incisor:'Резец', canine:'Клык', premolar:'Премоляр', molar:'Моляр',
    chart:'Схема зубов', chart_hint:'Нажимайте на зубы, чтобы добавить их в случай или убрать.', right:'Справа от пациента', left:'Слева от пациента',
    selected:'Выбранные зубы', none:'Зубы не выбраны.', clear:'Очистить', case_kept:'Случай сохраняется в этом браузере по мере заполнения, поэтому перезагрузка или смена языка его не потеряют. «Очистить» начинает новый.',
    cased:'Карточка случая', role:'Я', clinic:'Клиника', lab:'Лаборатория', ind:'Показание', crown:'Коронка', bridge:'Мост', inlay:'Вкладка / накладка', veneer:'Винир', other:'Другое',
    stl:'Файл скана (STL)', stl_pick:'Выбрать файл STL', stl_local:'Файл читается только в вашем браузере. Ничего не загружается и не сохраняется.', stl_ok:'Двоичный STL, треугольников: {n}, {kb} КБ.', stl_ascii:'Текстовый STL, граней: {n}, {kb} КБ.', stl_bad:'Это не похоже на файл STL.',
    w_bridge_n:'Для моста в случае нужно не меньше трёх зубов.', w_bridge_a:'Мост находится на одной челюсти. Эти зубы на обеих.', w_mix:'В случае смешаны молочные и постоянные зубы.',
    summary:'Сводка случая', copy:'Копировать', copied:'Скопировано', s_role:'От', s_ind:'Показание', s_teeth:'Зубы (FDI / универсальная / Палмер)', s_file:'Скан', s_none:'не прикреплён',
    labs:'Список лабораторий', labs_warn:'Это наводки из исследовательской таблицы, а не партнёры. Ни одна лаборатория здесь не согласилась принимать случаи, и ни одна не готова к передаче. Свяжитесь с лабораторией сами, прежде чем что-либо отправлять.',
    f_all:'Все наводки', f_stl:'Заявлен приём STL', search:'Поиск по названию', status:'Статус в таблице', optin:'Согласие не подтверждено', routing:'Не готова',
    src:'Источник', checked:'Проверено', claim:'Заметка таблицы (оригинал)', count:'{n} из {t}', formats:'Форматы', city:'Район', unk:'не указано', lang:'Язык',
    foot:'Исследовательский инструмент, не медицинское изделие. Нумерация — по фиксированным таблицам; данные лабораторий из DentaLoop Final.xlsx (проверены 3–9 дек. 2026).' };
  S.hi = { name:'हिन्दी', title:'Denta Lab', sub:'दाँतों की नंबरिंग, केस बिल्डर और स्कैन फ़ाइल की जाँच',
    conv:'दाँत का नंबर बदलें', system:'नंबरिंग प्रणाली', fdi:'FDI', universal:'यूनिवर्सल', palmer:'पामर', input:'दाँत', ph:'जैसे 16, 3, UR6',
    invalid:'इस प्रणाली में यह सही दाँत नहीं है।', type:'प्रकार', arch:'जबड़ा', upper:'ऊपरी', lower:'निचला', primary:'दूध का', permanent:'स्थायी',
    incisor:'कृंतक', canine:'रदनक', premolar:'अग्रचर्वणक', molar:'चर्वणक',
    chart:'दाँतों का चार्ट', chart_hint:'केस में जोड़ने या हटाने के लिए दाँत पर टैप करें।', right:'मरीज़ का दायाँ', left:'मरीज़ का बायाँ',
    selected:'चुने हुए दाँत', none:'कोई दाँत नहीं चुना।', clear:'साफ़ करें', case_kept:'केस बनाते समय यह इसी ब्राउज़र में सहेजा जाता है, इसलिए पेज दोबारा खोलने या भाषा बदलने पर वह नहीं खोता। साफ़ करें से नया केस शुरू होता है।',
    cased:'केस बिल्डर', role:'मैं हूँ', clinic:'क्लिनिक', lab:'लैब', ind:'काम का प्रकार', crown:'क्राउन', bridge:'ब्रिज', inlay:'इनले / ऑनले', veneer:'वीनियर', other:'अन्य',
    stl:'स्कैन फ़ाइल (STL)', stl_pick:'STL फ़ाइल चुनें', stl_local:'फ़ाइल सिर्फ़ आपके ब्राउज़र में पढ़ी जाती है। कुछ भी अपलोड या सेव नहीं होता।', stl_ok:'बाइनरी STL, {n} त्रिभुज, {kb} KB।', stl_ascii:'ASCII STL, {n} फलक, {kb} KB।', stl_bad:'यह STL फ़ाइल जैसी नहीं लगती।',
    w_bridge_n:'ब्रिज के लिए केस में कम से कम तीन दाँत चाहिए।', w_bridge_a:'ब्रिज एक ही जबड़े में होता है। ये दाँत दोनों जबड़ों में हैं।', w_mix:'केस में दूध के और स्थायी दाँत मिले हैं।',
    summary:'केस का सार', copy:'कॉपी', copied:'कॉपी हो गया', s_role:'की ओर से', s_ind:'काम का प्रकार', s_teeth:'दाँत (FDI / यूनिवर्सल / पामर)', s_file:'स्कैन', s_none:'कोई संलग्न नहीं',
    labs:'प्रयोगशाला सूची', labs_warn:'ये एक शोध वर्कबुक से मिले सुराग हैं, साझेदार नहीं। यहाँ किसी लैब ने केस लेने की सहमति नहीं दी है और कोई भी भेजने के लिए तैयार नहीं है। कुछ भी भेजने से पहले लैब से खुद बात करें।',
    f_all:'सभी सुराग', f_stl:'STL लेने का दावा', search:'नाम से खोजें', status:'वर्कबुक में स्थिति', optin:'सहमति की पुष्टि नहीं', routing:'तैयार नहीं',
    src:'स्रोत', checked:'जाँच की तारीख़', claim:'वर्कबुक का नोट (मूल पाठ)', count:'{t} में से {n}', formats:'फ़ॉर्मेट', city:'क्षेत्र', unk:'दर्ज नहीं', lang:'भाषा',
    foot:'शोध उपकरण, चिकित्सा उपकरण नहीं। नंबरिंग तय तालिकाओं से है; लैब डेटा DentaLoop Final.xlsx से है (3 से 9 दिसंबर 2026 को जाँचा गया)।' };
  S['zh-hans'] = { name:'简体中文', title:'Denta Lab', sub:'牙位编号、病例整理与扫描文件检查',
    conv:'换算牙位编号', system:'编号系统', fdi:'FDI', universal:'通用制', palmer:'Palmer', input:'牙位', ph:'例如 16、3、UR6',
    invalid:'在此系统中不是有效牙位。', type:'类型', arch:'牙弓', upper:'上颌', lower:'下颌', primary:'乳牙', permanent:'恒牙',
    incisor:'切牙', canine:'尖牙', premolar:'前磨牙', molar:'磨牙',
    chart:'牙位图', chart_hint:'点按牙齿即可加入或移出病例。', right:'患者右侧', left:'患者左侧',
    selected:'已选牙齿', none:'尚未选择牙齿。', clear:'清除', case_kept:'病例在填写过程中保存在本浏览器中，刷新页面或切换语言都不会丢失。清除即开始新病例。',
    cased:'病例整理', role:'我是', clinic:'诊所', lab:'技工所', ind:'修复类型', crown:'牙冠', bridge:'牙桥', inlay:'嵌体 / 高嵌体', veneer:'贴面', other:'其他',
    stl:'扫描文件（STL）', stl_pick:'选择 STL 文件', stl_local:'文件只在你的浏览器中读取，不会上传或保存。', stl_ok:'二进制 STL，{n} 个三角面，{kb} KB。', stl_ascii:'ASCII STL，{n} 个面片，{kb} KB。', stl_bad:'这看起来不是 STL 文件。',
    w_bridge_n:'牙桥至少需要病例中有三颗牙。', w_bridge_a:'牙桥只在一个牙弓内，这些牙齿分布在上下两个牙弓。', w_mix:'病例中混有乳牙和恒牙。',
    summary:'病例摘要', copy:'复制', copied:'已复制', s_role:'来自', s_ind:'修复类型', s_teeth:'牙位（FDI / 通用制 / Palmer）', s_file:'扫描', s_none:'未附文件',
    labs:'技工所名单', labs_warn:'这些是研究表格中的线索，不是合作伙伴。这里没有任何技工所同意接收病例，也没有任何一家已可转送。发送任何东西之前，请自己先联系技工所。',
    f_all:'全部线索', f_stl:'声称接收 STL', search:'按名称搜索', status:'表格中的状态', optin:'未核实同意', routing:'未就绪',
    src:'来源', checked:'核查日期', claim:'表格备注（原文）', count:'共 {t} 条中的 {n} 条', formats:'格式', city:'地区', unk:'未列出', lang:'语言',
    foot:'研究工具，不是医疗器械。编号来自固定对照表；技工所数据来自 DentaLoop Final.xlsx（2026 年 12 月 3 日至 9 日核查）。' };

  // The lab list is outreach data. It is not published with this page, so every
  // locale says that in its own words instead of showing an empty panel.
  S.en.labs_private = 'The research lab list is private and not loaded on this page. No lab’s consent to receive cases is verified. Recording an order does not send it to a lab; lab routing is not available here.';
  S.ar.labs_private = 'قائمة المعامل البحثية خاصة ومش بتتحمل على الصفحة دي. مفيش موافقة موثقة من أي معمل على استقبال الحالات. تسجيل طلب مش معناه إرساله للمعمل؛ توجيه الطلبات للمعامل مش متاح هنا.';
  S.fr.labs_private = 'La liste de laboratoires de recherche est privée et n’est pas chargée sur cette page. Aucun consentement de laboratoire à recevoir des cas n’est vérifié. Enregistrer un bon ne l’envoie pas à un laboratoire ; l’acheminement vers un laboratoire n’est pas disponible ici.';
  S.es.labs_private = 'La lista de laboratorios de investigación es privada y no se carga en esta página. No hay consentimiento verificado de ningún laboratorio para recibir casos. Registrar un pedido no lo envía a un laboratorio; la derivación a laboratorios no está disponible aquí.';
  S.de.labs_private = 'Die Forschungslaborliste ist privat und wird auf dieser Seite nicht geladen. Keine Einwilligung eines Labors zur Fallannahme ist bestätigt. Das Erfassen eines Auftrags sendet ihn nicht an ein Labor; eine Weiterleitung an Labore ist hier nicht verfügbar.';
  S.ru.labs_private = 'Исследовательский список лабораторий закрыт и не загружается на этой странице. Согласие лабораторий на приём случаев не подтверждено. Регистрация заказа не отправляет его в лабораторию; маршрутизация в лаборатории здесь недоступна.';
  S.hi.labs_private = 'शोध के लिए तैयार की गई लैब सूची निजी है और इस पेज पर लोड नहीं होती। केस लेने के लिए किसी लैब की सहमति सत्यापित नहीं है। ऑर्डर दर्ज करना उसे लैब में नहीं भेजता; यहाँ लैब को भेजने की सुविधा उपलब्ध नहीं है।';
  S['zh-hans'].labs_private = '研究用技工所名单为私有资料，不在此页面加载。尚未核实任何技工所同意接收病例。记录订单并不会将其发送给技工所；本页面不提供病例转送功能。';

  S.en.foot_private = 'Research tool. Not a medical device. Numbering uses fixed tables. The lab list is held privately and is not part of this page.';
  S.ar.foot_private = 'أداة بحثية وليست جهازًا طبيًا. الترقيم من جداول ثابتة. قائمة المعامل محفوظة بشكل خاص وليست جزءًا من هذه الصفحة.';
  S.fr.foot_private = 'Outil de recherche, pas un dispositif médical. La numérotation vient de tables fixes. La liste des laboratoires est conservée en privé et ne fait pas partie de cette page.';
  S.es.foot_private = 'Herramienta de investigación, no un producto sanitario. La numeración usa tablas fijas. La lista de laboratorios se guarda en privado y no forma parte de esta página.';
  S.de.foot_private = 'Forschungswerkzeug, kein Medizinprodukt. Die Nummerierung nutzt feste Tabellen. Die Labliste wird privat gehalten und ist nicht Teil dieser Seite.';
  S.ru.foot_private = 'Исследовательский инструмент, не медицинское изделие. Нумерация по фиксированным таблицам. Список лабораторий хранится отдельно и не является частью этой страницы.';
  S.hi.foot_private = 'शोध उपकरण, चिकित्सा उपकरण नहीं। नंबरिंग निश्चित तालिकाओं से होती है। प्रयोगशाला सूची निजी रूप से रखी जाती है और इस पृष्ठ का हिस्सा नहीं है।';
  S['zh-hans'].foot_private = '研究工具，不是医疗器械。编号来自固定对照表。技工所名单单独保存，不属于本页面。';


  /* Added 17 Dec 2026: the copy gate and the STL structure check. Same author,
     same unreviewed status as the rest of the translations. */
  var X = {
    en: {w_empty:'No teeth are selected, so there is nothing to copy.',
         copy_blocked:'Select at least one tooth to copy the case.',
         checks:'Checks to confirm', s_ref:'Scan ref',
         stl_limit:'STL only, up to 50 MB. Coordinates are read as millimetres. Nothing is uploaded.',
         stl_box:'Extent {x} × {y} × {z} mm.',
         why_size:'The file is {size} MB. The limit is {limit} MB, and the size is checked before the file is read.',
         why_struct:'The file is not a well-formed STL: the structure stops before it is complete.',
         why_coords:'A coordinate is missing, is not a number, or is far outside a dental scan.',
         why_dimensions:'The model exceeds 500 mm along at least one axis (assuming millimetres).',
         why_degenerate:'The triangles have no area, so there is no surface to read.'},
    ar: {w_empty:'لا توجد أسنان مختارة، لذا لا يوجد ما يُنسخ.',
         copy_blocked:'اختر سنًا واحدًا على الأقل لنسخ الحالة.',
         checks:'بنود تحتاج إلى تأكيد', s_ref:'مرجع المسح',
         stl_limit:'ملفات STL فقط، حتى 50 ميجابايت. تُقرأ الإحداثيات بالمليمتر. لا يُرفع أي شيء.',
         stl_box:'الأبعاد {x} × {y} × {z} مم.',
         why_size:'حجم الملف {size} ميجابايت، والحد الأقصى {limit} ميجابايت. يُفحص الحجم قبل قراءة الملف.',
         why_struct:'بنية الملف غير مكتملة: الملف يتوقف قبل أن يكتمل.',
         why_coords:'أحد الإحداثيات مفقود أو ليس رقمًا أو يقع بعيدًا جدًا عن نطاق مسح الأسنان.',
         why_dimensions:'المجسم أكبر من 500 مم على محور واحد على الأقل (بافتراض أن الوحدة هي المليمتر).',
         why_degenerate:'لا توجد مساحة للمثلثات، فلا يوجد سطح يمكن قراءته.'},
    fr: {w_empty:'Aucune dent sélectionnée : il n’y a rien à copier.',
         copy_blocked:'Sélectionnez au moins une dent pour copier le cas.',
         checks:'Points à confirmer', s_ref:'Réf. du scan',
         stl_limit:'STL uniquement, jusqu’à 50 Mo. Les coordonnées sont lues en millimètres. Rien n’est envoyé.',
         stl_box:'Étendue {x} × {y} × {z} mm.',
         why_size:'Le fichier fait {size} Mo. La limite est de {limit} Mo, et la taille est vérifiée avant la lecture du fichier.',
         why_struct:'Ce n’est pas un STL bien formé : la structure s’arrête avant la fin.',
         why_coords:'Une coordonnée manque, n’est pas un nombre, ou sort largement d’un scan dentaire.',
         why_dimensions:'Le modèle dépasse 500 mm sur au moins un axe (si les unités sont des millimètres).',
         why_degenerate:'Les triangles n’ont pas de surface : il n’y a rien à lire.'},
    es: {w_empty:'No hay dientes seleccionados, así que no hay nada que copiar.',
         copy_blocked:'Selecciona al menos un diente para copiar el caso.',
         checks:'Comprobaciones que confirmar', s_ref:'Ref. del escaneo',
         stl_limit:'Solo STL, hasta 50 MB. Las coordenadas se leen en milímetros. No se sube nada.',
         stl_box:'Extensión {x} × {y} × {z} mm.',
         why_size:'El archivo ocupa {size} MB. El límite es {limit} MB, y el tamaño se comprueba antes de leer el archivo.',
         why_struct:'No es un STL bien formado: la estructura se corta antes de terminar.',
         why_coords:'Falta una coordenada, no es un número o está muy fuera de un escaneo dental.',
         why_dimensions:'El modelo supera 500 mm en al menos un eje (si la unidad es el milímetro).',
         why_degenerate:'Los triángulos no tienen área, así que no hay superficie que leer.'},
    de: {w_empty:'Keine Zähne ausgewählt, es gibt nichts zu kopieren.',
         copy_blocked:'Wähle mindestens einen Zahn, um den Fall zu kopieren.',
         checks:'Zu bestätigende Prüfungen', s_ref:'Scan-Ref.',
         stl_limit:'Nur STL, bis 50 MB. Koordinaten werden als Millimeter gelesen. Nichts wird hochgeladen.',
         stl_box:'Ausdehnung {x} × {y} × {z} mm.',
         why_size:'Die Datei ist {size} MB groß. Die Grenze liegt bei {limit} MB, und die Größe wird geprüft, bevor die Datei gelesen wird.',
         why_struct:'Das ist kein wohlgeformtes STL: die Struktur bricht vor dem Ende ab.',
         why_coords:'Eine Koordinate fehlt, ist keine Zahl oder liegt weit außerhalb eines Zahnscans.',
         why_dimensions:'Das Modell überschreitet auf mindestens einer Achse 500 mm (bei Millimetern als Einheit).',
         why_degenerate:'Die Dreiecke haben keine Fläche, es gibt also keine Oberfläche zu lesen.'},
    ru: {w_empty:'Зубы не выбраны, копировать нечего.',
         copy_blocked:'Выберите хотя бы один зуб, чтобы скопировать случай.',
         checks:'Что нужно подтвердить', s_ref:'Номер скана',
         stl_limit:'Только STL, до 50 МБ. Координаты читаются в миллиметрах. Ничего не загружается.',
         stl_box:'Габариты {x} × {y} × {z} мм.',
         why_size:'Размер файла {size} МБ. Предел — {limit} МБ, и размер проверяется до чтения файла.',
         why_struct:'Это не корректный STL: структура обрывается, не дойдя до конца.',
         why_coords:'Координата отсутствует, не является числом или сильно выходит за пределы зубного скана.',
         why_dimensions:'Размер модели по крайней мере по одной оси превышает 500 мм (если единицы — миллиметры).',
         why_degenerate:'У треугольников нет площади, читать нечего.'},
    hi: {w_empty:'कोई दांत चुना नहीं गया है, इसलिए कॉपी करने के लिए कुछ नहीं है।',
         copy_blocked:'केस कॉपी करने के लिए कम से कम एक दांत चुनें।',
         checks:'इनकी पुष्टि करें', s_ref:'स्कैन संदर्भ',
         stl_limit:'केवल STL, 50 MB तक। निर्देशांक मिलीमीटर में पढ़े जाते हैं। कुछ भी अपलोड नहीं होता।',
         stl_box:'विस्तार {x} × {y} × {z} मिमी।',
         why_size:'फ़ाइल {size} MB की है। सीमा {limit} MB है, और फ़ाइल पढ़ने से पहले आकार जाँचा जाता है।',
         why_struct:'यह सही बनावट वाला STL नहीं है: बनावट पूरी होने से पहले रुक जाती है।',
         why_coords:'कोई निर्देशांक गायब है, संख्या नहीं है, या दंत स्कैन से बहुत बाहर है।',
         why_dimensions:'मॉडल कम से कम एक अक्ष पर 500 मिमी से बड़ा है (यदि इकाई मिलीमीटर है)।',
         why_degenerate:'त्रिभुजों का कोई क्षेत्र नहीं है, इसलिए पढ़ने के लिए सतह नहीं है।'},
    'zh-hans': {w_empty:'没有选择牙齿，因此没有可复制的内容。',
         copy_blocked:'请至少选择一颗牙齿再复制病例。',
         checks:'需要确认的检查', s_ref:'扫描编号',
         stl_limit:'仅支持 STL，最大 50 MB。坐标按毫米读取。不会上传任何内容。',
         stl_box:'范围 {x} × {y} × {z} 毫米。',
         why_size:'文件为 {size} MB。上限是 {limit} MB，且先检查大小再读取文件。',
         why_struct:'这不是结构完整的 STL：结构在结束前中断。',
         why_coords:'某个坐标缺失、不是数字，或远超牙科扫描的范围。',
         why_dimensions:'模型至少有一个轴向尺寸超过 500 毫米（假设单位为毫米）。',
         why_degenerate:'三角形没有面积，因此没有可读取的表面。'}
  };
  Object.keys(X).forEach(function (l) {
    if (!S[l]) return;
    Object.keys(X[l]).forEach(function (k) { S[l][k] = X[l][k]; });
  });


  /* Added 17 Dec 2026: a read in progress, and a read that failed. */
  var RD = {
    en: {stl_reading:'Reading the file…', why_read:'The browser could not read the file. Try choosing it again.'},
    ar: {stl_reading:'جارٍ قراءة الملف…', why_read:'لم يتمكن المتصفح من قراءة الملف. حاول اختياره مرة أخرى.'},
    fr: {stl_reading:'Lecture du fichier…', why_read:'Le navigateur n’a pas pu lire le fichier. Essayez de le choisir à nouveau.'},
    es: {stl_reading:'Leyendo el archivo…', why_read:'El navegador no pudo leer el archivo. Inténtalo de nuevo.'},
    de: {stl_reading:'Datei wird gelesen…', why_read:'Der Browser konnte die Datei nicht lesen. Bitte erneut auswählen.'},
    ru: {stl_reading:'Чтение файла…', why_read:'Браузер не смог прочитать файл. Выберите его снова.'},
    hi: {stl_reading:'फ़ाइल पढ़ी जा रही है…', why_read:'ब्राउज़र फ़ाइल नहीं पढ़ सका। कृपया इसे फिर से चुनें।'},
    'zh-hans': {stl_reading:'正在读取文件…', why_read:'浏览器无法读取该文件，请重新选择。'}
  };
  Object.keys(RD).forEach(function (l) {
    if (!S[l]) return;
    Object.keys(RD[l]).forEach(function (k) { S[l][k] = RD[l][k]; });
  });


  /* Added 17 Dec 2026: zero-area triangles, in the plural form each language
     actually uses. Intl.PluralRules picks the form; every language carries the
     same six keys so the key count stays equal across languages. */
  var DG = {
    en: {zero:'{n} triangles have no area and are ignored.', one:'1 triangle has no area and is ignored.', two:'{n} triangles have no area and are ignored.', few:'{n} triangles have no area and are ignored.', many:'{n} triangles have no area and are ignored.', other:'{n} triangles have no area and are ignored.'},
    fr: {zero:'{n} triangles n’ont pas de surface et sont ignorés.', one:'1 triangle n’a pas de surface et est ignoré.', two:'{n} triangles n’ont pas de surface et sont ignorés.', few:'{n} triangles n’ont pas de surface et sont ignorés.', many:'{n} triangles n’ont pas de surface et sont ignorés.', other:'{n} triangles n’ont pas de surface et sont ignorés.'},
    es: {zero:'{n} triángulos no tienen área y se ignoran.', one:'1 triángulo no tiene área y se ignora.', two:'{n} triángulos no tienen área y se ignoran.', few:'{n} triángulos no tienen área y se ignoran.', many:'{n} triángulos no tienen área y se ignoran.', other:'{n} triángulos no tienen área y se ignoran.'},
    de: {zero:'{n} Dreiecke haben keine Fläche und werden ignoriert.', one:'1 Dreieck hat keine Fläche und wird ignoriert.', two:'{n} Dreiecke haben keine Fläche und werden ignoriert.', few:'{n} Dreiecke haben keine Fläche und werden ignoriert.', many:'{n} Dreiecke haben keine Fläche und werden ignoriert.', other:'{n} Dreiecke haben keine Fläche und werden ignoriert.'},
    ru: {zero:'{n} треугольников без площади, они игнорируются.', one:'1 треугольник без площади, он игнорируется.', two:'{n} треугольников без площади, они игнорируются.', few:'{n} треугольника без площади, они игнорируются.', many:'{n} треугольников без площади, они игнорируются.', other:'{n} треугольников без площади, они игнорируются.'},
    ar: {zero:'لا توجد مثلثات بلا مساحة.', one:'مثلث واحد بلا مساحة ويتم تجاهله.', two:'مثلثان بلا مساحة ويتم تجاهلهما.', few:'{n} مثلثات بلا مساحة ويتم تجاهلها.', many:'{n} مثلثًا بلا مساحة ويتم تجاهلها.', other:'{n} مثلثًا بلا مساحة ويتم تجاهلها.'},
    hi: {zero:'{n} त्रिभुजों का कोई क्षेत्र नहीं है, उन्हें छोड़ दिया जाता है।', one:'1 त्रिभुज का कोई क्षेत्र नहीं है, उसे छोड़ दिया जाता है।', two:'{n} त्रिभुजों का कोई क्षेत्र नहीं है, उन्हें छोड़ दिया जाता है।', few:'{n} त्रिभुजों का कोई क्षेत्र नहीं है, उन्हें छोड़ दिया जाता है।', many:'{n} त्रिभुजों का कोई क्षेत्र नहीं है, उन्हें छोड़ दिया जाता है।', other:'{n} त्रिभुजों का कोई क्षेत्र नहीं है, उन्हें छोड़ दिया जाता है।'},
    'zh-hans': {zero:'{n} 个三角形没有面积，已忽略。', one:'{n} 个三角形没有面积，已忽略。', two:'{n} 个三角形没有面积，已忽略。', few:'{n} 个三角形没有面积，已忽略。', many:'{n} 个三角形没有面积，已忽略。', other:'{n} 个三角形没有面积，已忽略。'},
  };
  Object.keys(DG).forEach(function (l) {
    if (!S[l]) return;
    Object.keys(DG[l]).forEach(function (k) { S[l]['stl_degen_' + k] = DG[l][k]; });
  });

  /* Added 17 Dec 2026: a copy that finished after the case had changed. */
  var CS = {
    en: {copy_stale:'The case changed while copying, so nothing was copied.'},
    ar: {copy_stale:'تغيّرت الحالة أثناء النسخ، لذا لم يتم نسخ أي شيء.'},
    fr: {copy_stale:'Le cas a changé pendant la copie, donc rien n’a été copié.'},
    es: {copy_stale:'El caso cambió durante la copia, así que no se copió nada.'},
    de: {copy_stale:'Der Fall hat sich beim Kopieren geändert, es wurde nichts kopiert.'},
    ru: {copy_stale:'Случай изменился во время копирования, поэтому ничего не скопировано.'},
    hi: {copy_stale:'कॉपी करते समय केस बदल गया, इसलिए कुछ भी कॉपी नहीं हुआ।'},
    'zh-hans': {copy_stale:'复制过程中病例已更改，因此没有复制任何内容。'}
  };
  Object.keys(CS).forEach(function (l) {
    if (!S[l]) return;
    Object.keys(CS[l]).forEach(function (k) { S[l][k] = CS[l][k]; });
  });

  /* Added 18 Dec 2026: the name of the primary/permanent switch, so the two
     buttons have a group label rather than standing bare. */
  var DN = {
    en: {dentition:'Dentition'},
    ar: {dentition:'نوع الأسنان'},
    fr: {dentition:'Dentition'},
    es: {dentition:'Dentición'},
    de: {dentition:'Gebiss'},
    ru: {dentition:'Тип зубов'},
    hi: {dentition:'दांत का प्रकार'},
    'zh-hans': {dentition:'牙列'}
  };
  Object.keys(DN).forEach(function (l) {
    if (!S[l]) return;
    Object.keys(DN[l]).forEach(function (k) { S[l][k] = DN[l][k]; });
  });

  /* Added 18 Dec 2026: a scan big enough that reading it takes a moment. The size
     is read before the file is, so this is an advisory on a file that was read,
     not a refusal. */
  var LG = {
    en: {stl_large:'This is a large scan ({size} MB). It is read on this device and can take a few seconds.'},
    ar: {stl_large:'هذا مسح كبير ({size} ميجابايت). يُقرأ على جهازك وقد يستغرق بضع ثوانٍ.'},
    fr: {stl_large:'C’est un scan volumineux ({size} Mo). Il est lu sur votre appareil et peut prendre quelques secondes.'},
    es: {stl_large:'Es un escaneado grande ({size} MB). Se lee en tu dispositivo y puede tardar unos segundos.'},
    de: {stl_large:'Das ist ein großer Scan ({size} MB). Er wird auf diesem Gerät gelesen und kann einige Sekunden dauern.'},
    ru: {stl_large:'Это большой скан ({size} МБ). Он читается на этом устройстве и может занять несколько секунд.'},
    hi: {stl_large:'यह बड़ा स्कैन है ({size} MB)। इसे इसी डिवाइस पर पढ़ा जाता है और कुछ सेकंड लग सकते हैं।'},
    'zh-hans': {stl_large:'这是较大的扫描文件（{size} MB）。它在本设备上读取，可能需要几秒钟。'}
  };
  Object.keys(LG).forEach(function (l) {
    if (!S[l]) return;
    Object.keys(LG[l]).forEach(function (k) { S[l][k] = LG[l][k]; });
  });

  /* Added 18 Dec 2026: the dentition switch takes teeth out of the case when they
     are not in the arch now on screen, and says so rather than letting a selection
     vanish. The count is spoken in the plural form each language uses, so it reads
     "1 tooth" and not "1 teeth". */
  /* Added 18 Dec 2026: a dentition switch that would remove teeth asks first. */
  var DA = {
    en: {dent_ask_one:'This will remove 1 tooth from the case, because it is not in the other arch. It cannot be undone.',
         dent_ask_other:'This will remove {n} teeth from the case, because they are not in the other arch. It cannot be undone.',
         dent_ask_yes:'Switch and remove', dent_ask_no:'Keep this arch'},
    ar: {dent_ask_one:'سيؤدي هذا إلى إزالة سن واحد من الحالة لأنه ليس في الفك الآخر. لا يمكن التراجع عن ذلك.',
         dent_ask_two:'سيؤدي هذا إلى إزالة سنين من الحالة لأنهما ليسا في الفك الآخر. لا يمكن التراجع عن ذلك.',
         dent_ask_few:'سيؤدي هذا إلى إزالة {n} أسنان من الحالة لأنها ليست في الفك الآخر. لا يمكن التراجع عن ذلك.',
         dent_ask_other:'سيؤدي هذا إلى إزالة {n} سنًا من الحالة لأنها ليست في الفك الآخر. لا يمكن التراجع عن ذلك.',
         dent_ask_yes:'بدّل وأزل', dent_ask_no:'أبقِ هذا الفك'},
    fr: {dent_ask:'Cela retirera {n} dents du cas, car elles ne sont pas dans l’autre arcade. C’est irréversible.',
         dent_ask_yes:'Changer et retirer', dent_ask_no:'Garder cette arcade'},
    es: {dent_ask:'Esto quitará {n} dientes del caso, porque no están en la otra arcada. No se puede deshacer.',
         dent_ask_yes:'Cambiar y quitar', dent_ask_no:'Mantener esta arcada'},
    de: {dent_ask:'Dadurch werden {n} Zähne aus dem Fall entfernt, weil sie nicht im anderen Zahnbogen liegen. Das lässt sich nicht rückgängig machen.',
         dent_ask_yes:'Wechseln und entfernen', dent_ask_no:'Diesen Bogen behalten'},
    ru: {dent_ask_one:'Из случая будет убран 1 зуб: его нет в другой дуге. Отменить это нельзя.',
         dent_ask_few:'Из случая будет убрано {n} зуба: их нет в другой дуге. Отменить это нельзя.',
         dent_ask_other:'Из случая будет убрано {n} зубов: их нет в другой дуге. Отменить это нельзя.',
         dent_ask_yes:'Сменить и убрать', dent_ask_no:'Оставить эту дугу'},
    hi: {dent_ask:'इससे {n} दाँत केस से हट जाएँगे, क्योंकि वे दूसरे आर्च में नहीं हैं। इसे वापस नहीं लाया जा सकता।',
         dent_ask_yes:'बदलें और हटाएँ', dent_ask_no:'यही आर्च रखें'},
    'zh-hans': {dent_ask:'这将从病例中移除 {n} 颗牙，因为它们不在另一侧牙弓内。此操作无法撤销。',
         dent_ask_yes:'切换并移除', dent_ask_no:'保留当前牙弓'}
  };
  Object.keys(DA).forEach(function (l) {
    if (!S[l]) return;
    Object.keys(DA[l]).forEach(function (k) { S[l][k] = DA[l][k]; });
  });

  var DD = {
    en: {one:'Switching dentition removed 1 tooth from the case, because it is not in this arch.',
         other:'Switching dentition removed {n} teeth from the case, because they are not in this arch.'},
    ar: {one:'تغيير نوع الأسنان أزال سنًا واحدًا من الحالة لأنه ليس في هذا الفك.',
         two:'تغيير نوع الأسنان أزال سنين من الحالة لأنهما ليسا في هذا الفك.',
         few:'تغيير نوع الأسنان أزال {n} أسنان من الحالة لأنها ليست في هذا الفك.',
         other:'تغيير نوع الأسنان أزال {n} سنًا من الحالة لأنها ليست في هذا الفك.'},
    fr: {one:'Le changement de dentition a retiré 1 dent du cas, car elle n’est pas dans cette arcade.',
         other:'Le changement de dentition a retiré {n} dents du cas, car elles ne sont pas dans cette arcade.'},
    es: {one:'El cambio de dentición quitó 1 diente del caso, porque no está en esta arcada.',
         other:'El cambio de dentición quitó {n} dientes del caso, porque no están en esta arcada.'},
    de: {one:'Der Wechsel des Gebisses hat 1 Zahn aus dem Fall entfernt, weil er nicht in diesem Zahnbogen liegt.',
         other:'Der Wechsel des Gebisses hat {n} Zähne aus dem Fall entfernt, weil sie nicht in diesem Zahnbogen liegen.'},
    ru: {one:'Смена прикуса убрала 1 зуб из случая: его нет в этой дуге.',
         few:'Смена прикуса убрала {n} зуба из случая: их нет в этой дуге.',
         other:'Смена прикуса убрала {n} зубов из случая: их нет в этой дуге.'},
    hi: {one:'दाँत का प्रकार बदलने पर 1 दाँत केस से हट गया, क्योंकि वह इस आर्च में नहीं है।',
         other:'दाँत का प्रकार बदलने पर {n} दाँत केस से हट गए, क्योंकि वे इस आर्च में नहीं हैं।'},
    'zh-hans': {other:'切换牙列后有 {n} 颗牙已从当前病例中移除，因为它们不在当前牙弓内。'}
  };
  Object.keys(DD).forEach(function (l) {
    if (!S[l]) return;
    var t = DD[l];
    Object.keys(t).forEach(function (k) { S[l]['dent_dropped_' + k] = t[k]; });
  });

  /* The research footer, in the six locales the patch did not carry. Same content as the
     English: the published number, the upper bound and why, the cross-source check, and the
     licence position. */
  S.de.foot = 'Forschungswerkzeug, kein Medizinprodukt. Die Nummerierung folgt festen Tabellen; die Labordaten stammen aus DentaLoop Final.xlsx (geprüft 3. bis 9. Dezember 2026). Zahnsegmentierungsmodell: 0,718 mIoU auf dem eigenen zurückgehaltenen Split wie veröffentlicht; 0,662 IoU auf 60 zufälligen Bildern des CC0-Satzes, eine Obergrenze, weil der ursprüngliche 518/80-Split im Trainingsnotebook liegt; auf 12 Röntgenbildern aus einer anderen Quelle fand es plausible 21 % Zahnfläche, ohne Masken zum Vergleichen. Trainingsdaten CC0, Gewichte CC0, das Modell ist also kommerziell nutzbar.';
  S.fr.foot = 'Outil de recherche, pas un dispositif médical. La numérotation suit des tables fixes ; les données de laboratoire viennent de DentaLoop Final.xlsx (vérifiées du 3 au 9 décembre 2026). Modèle de segmentation dentaire : 0,718 mIoU sur son propre jeu de validation tel que publié ; 0,662 IoU sur 60 images tirées au hasard du jeu CC0, une borne haute car la répartition d’origine 518/80 se trouve dans le carnet d’entraînement ; sur 12 radiographies d’une autre source, il a trouvé 21 % de surface dentaire plausible, sans masques pour comparer. Données d’entraînement CC0, poids CC0 : le modèle est donc utilisable commercialement.';
  S.es.foot = 'Herramienta de investigación, no un dispositivo médico. La numeración usa tablas fijas; los datos de laboratorio vienen de DentaLoop Final.xlsx (revisados del 3 al 9 de diciembre de 2026). Modelo de segmentación dental: 0,718 mIoU en su propio conjunto reservado según lo publicado; 0,662 IoU en 60 imágenes al azar del conjunto CC0, una cota superior porque la partición original 518/80 está en el cuaderno de entrenamiento; en 12 radiografías de otra fuente encontró un 21 % de superficie dental plausible, sin máscaras con las que comparar. Datos de entrenamiento CC0, pesos CC0, así que el modelo puede usarse comercialmente.';
  S.ru.foot = 'Исследовательский инструмент, не медицинское изделие. Нумерация идёт по фиксированным таблицам; данные лаборатории взяты из DentaLoop Final.xlsx (проверены 3–9 декабря 2026). Модель сегментации зубов: 0,718 mIoU на собственном отложенном наборе, как опубликовано; 0,662 IoU на 60 случайных снимках набора CC0 — верхняя граница, потому что исходное разбиение 518/80 хранится в блокноте обучения; на 12 рентгеновских снимках из другого источника она нашла правдоподобные 21 % площади зубов, но масок для сравнения нет. Данные обучения CC0, веса CC0, значит модель можно использовать коммерчески.';
  S.hi.foot = 'शोध उपकरण, चिकित्सा उपकरण नहीं। नंबरिंग निश्चित तालिकाओं से होती है; लैब डेटा DentaLoop Final.xlsx से है (3 से 9 दिसंबर 2026 को जाँचा गया)। दाँत विभाजन मॉडल: प्रकाशित रूप में अपने ही रोके गए हिस्से पर 0.718 mIoU; CC0 सेट की 60 यादृच्छिक छवियों पर 0.662 IoU, जो ऊपरी सीमा है क्योंकि मूल 518/80 विभाजन प्रशिक्षण नोटबुक में है; किसी दूसरे स्रोत की 12 रेडियोग्राफ़ पर उसे 21% दाँत क्षेत्र मिला, पर तुलना के लिए मास्क नहीं हैं। प्रशिक्षण डेटा CC0, वेट CC0, इसलिए मॉडल व्यावसायिक रूप से उपयोग योग्य है।';
  S['zh-hans'].foot = '研究工具，不是医疗器械。编号使用固定表格；实验室数据来自 DentaLoop Final.xlsx（2026 年 12 月 3 日至 9 日核对）。牙齿分割模型：按发表版本在其自留集上为 0.718 mIoU；在 CC0 数据集中随机 60 张影像上为 0.662 IoU，这是上限，因为原始 518/80 划分保存在训练笔记本中；在另一来源的 12 张 X 光片上，它找到约 21% 的牙齿面积，但没有掩膜可用于比对。训练数据为 CC0，权重为 CC0，因此该模型可商用。';

  /* The anatomy library record for the tooth being converted. The values are read
     from /assets/anatomy/library/teeth.json, which the build makes from the library
     sources; nothing here computes an anatomy. */
  var LIB = {
    en: { lib:'Tooth library', lib_crown:'Crown', lib_root:'Root', lib_canals:'Canals', lib_mm:'mm', lib_means:'Published means from the anatomy library, not a measurement of this patient.', lib_none:'No library record for this tooth.' },
    ar: { lib:'مكتبة التشريح', lib_crown:'التاج', lib_root:'الجذر', lib_canals:'القنوات', lib_mm:'مم', lib_means:'متوسطات منشورة من مكتبة التشريح، وليست قياسًا لهذا المريض.', lib_none:'لا يوجد سجل في المكتبة لهذا السن.' },
    fr: { lib:'Bibliothèque d’anatomie', lib_crown:'Couronne', lib_root:'Racine', lib_canals:'Canaux', lib_mm:'mm', lib_means:'Moyennes publiées de la bibliothèque d’anatomie, pas une mesure de ce patient.', lib_none:'Aucun enregistrement de bibliothèque pour cette dent.' },
    es: { lib:'Biblioteca de anatomía', lib_crown:'Corona', lib_root:'Raíz', lib_canals:'Conductos', lib_mm:'mm', lib_means:'Medias publicadas de la biblioteca de anatomía, no una medición de este paciente.', lib_none:'No hay registro en la biblioteca para este diente.' },
    de: { lib:'Anatomiebibliothek', lib_crown:'Krone', lib_root:'Wurzel', lib_canals:'Kanäle', lib_mm:'mm', lib_means:'Veröffentlichte Mittelwerte aus der Anatomiebibliothek, keine Messung dieses Patienten.', lib_none:'Kein Bibliothekseintrag für diesen Zahn.' },
    ru: { lib:'Библиотека анатомии', lib_crown:'Коронка', lib_root:'Корень', lib_canals:'Каналы', lib_mm:'мм', lib_means:'Опубликованные средние из библиотеки анатомии, а не измерение этого пациента.', lib_none:'В библиотеке нет записи для этого зуба.' },
    hi: { lib:'शरीर रचना लाइब्रेरी', lib_crown:'क्राउन', lib_root:'जड़', lib_canals:'नलिकाएँ', lib_mm:'मिमी', lib_means:'शरीर रचना लाइब्रेरी के प्रकाशित औसत, इस मरीज़ की माप नहीं।', lib_none:'इस दाँत की लाइब्रेरी में कोई प्रविष्टि नहीं।' },
    'zh-hans': { lib:'解剖库', lib_crown:'牙冠', lib_root:'牙根', lib_canals:'根管', lib_mm:'毫米', lib_means:'解剖库中已发表的平均值，不是对该患者的测量。', lib_none:'库中没有这颗牙的记录。' }
  };
  Object.keys(LIB).forEach(function (l) {
    if (!S[l]) return;
    Object.keys(LIB[l]).forEach(function (k) { S[l][k] = LIB[l][k]; });
  });

  // The radiograph panel: a film has no scale, so the dentist calibrates on a
  // known length and measures against it. Every sentence here says what was
  // measured, never what it means.
  var RX = {
    en: { rx:'Radiograph (X-ray)', rx_pick:'Choose a radiograph', rx_local:'Read in your browser only. Nothing is uploaded or saved.',
      rx_how:'Click two points on a known length and type that length in mm. Then click two points on the tooth.',
      rx_known:'Known length (mm)', rx_none:'Nothing measured yet.', rx_bad:'That file could not be read as an image.', anatomy_pending:'The 3D viewer has not loaded yet. If it does not appear, it could not be loaded - reload the page to try again.', anatomy_failed:'The 3D viewer could not load, so opening a scan will not show it yet.', anatomy_retry:'Reload the page',
      rx_cal:'Calibrated: {px} px = {mm} mm', rx_reading:'Reading: {px} px = {mm} mm',
      rx_cmp:'Library figure {lib} mm; this reading is {diff} mm {dir}',
      rx_inside:'Library figure {lib} mm; this reading is within {tol} mm of it',
      rx_longer:'longer', rx_shorter:'shorter',
      rx_one_tooth:'Select one tooth in the chart to compare with its published figure.',
      rx_no_lib:'No published crown figure for this tooth.' },
    ar: { rx:'أشعة (X-ray)', rx_pick:'اختار صورة أشعة', rx_local:'بتتقرا في المتصفح بس. مفيش حاجة بتترفع ولا بتتحفظ.',
      rx_how:'دوس على نقطتين على طول معروف واكتب الطول بالمليمتر. بعدها دوس على نقطتين على الضرس.',
      rx_known:'الطول المعروف (مم)', rx_none:'لسه مفيش قياس.', rx_bad:'الملف ده ما اتقراش كصورة.', anatomy_pending:'عارض المجسمات لسه ما اتحملش. لو ما ظهرش، يبقى ما اتحملش - أعد تحميل الصفحة.', anatomy_failed:'عارض المجسمات ما اتحملش، فتح مشهد مش هيعرضه دلوقتي.', anatomy_retry:'أعد تحميل الصفحة',
      rx_cal:'اتظبط: {px} بكسل = {mm} مم', rx_reading:'القياس: {px} بكسل = {mm} مم',
      rx_cmp:'رقم المكتبة {lib} مم؛ القياس ده {diff} مم {dir}',
      rx_inside:'رقم المكتبة {lib} مم؛ القياس ده داخل {tol} مم منه',
      rx_longer:'أطول', rx_shorter:'أقصر',
      rx_one_tooth:'اختار ضرس واحد في الخريطة عشان يتقارن برقم المكتبة.',
      rx_no_lib:'مفيش رقم منشور لطول التاج للضرس ده.' },
    fr: { rx:'Radiographie', rx_pick:'Choisir une radiographie', rx_local:'Lue dans votre navigateur uniquement. Rien n’est envoyé ni enregistré.',
      rx_how:'Cliquez deux points sur une longueur connue et saisissez cette longueur en mm. Cliquez ensuite deux points sur la dent.',
      rx_known:'Longueur connue (mm)', rx_none:'Rien de mesuré pour l’instant.', rx_bad:'Ce fichier n’a pas pu être lu comme une image.', anatomy_pending:'La visionneuse 3D n’est pas encore chargée. Si elle n’apparaît pas, elle n’a pas pu se charger : rechargez la page.', anatomy_failed:'La visionneuse 3D n’a pas pu se charger : ouvrir un scan ne l’affichera pas.', anatomy_retry:'Recharger la page',
      rx_cal:'Calibré : {px} px = {mm} mm', rx_reading:'Mesure : {px} px = {mm} mm',
      rx_cmp:'Valeur de la bibliothèque {lib} mm ; cette mesure est {diff} mm {dir}',
      rx_inside:'Valeur de la bibliothèque {lib} mm ; cette mesure est à {tol} mm près',
      rx_longer:'plus longue', rx_shorter:'plus courte',
      rx_one_tooth:'Sélectionnez une dent dans le schéma pour la comparer à sa valeur publiée.',
      rx_no_lib:'Aucune valeur publiée de couronne pour cette dent.' },
    es: { rx:'Radiografía', rx_pick:'Elegir una radiografía', rx_local:'Se lee solo en tu navegador. No se sube ni se guarda nada.',
      rx_how:'Haz clic en dos puntos de una longitud conocida y escribe esa longitud en mm. Luego haz clic en dos puntos del diente.',
      rx_known:'Longitud conocida (mm)', rx_none:'Todavía no hay medida.', rx_bad:'Ese archivo no se pudo leer como imagen.', anatomy_pending:'El visor 3D aún no se ha cargado. Si no aparece, no se pudo cargar: recarga la página.', anatomy_failed:'El visor 3D no se pudo cargar: abrir un escaneo no lo mostrará.', anatomy_retry:'Recargar la página',
      rx_cal:'Calibrado: {px} px = {mm} mm', rx_reading:'Medida: {px} px = {mm} mm',
      rx_cmp:'Valor de la biblioteca {lib} mm; esta medida es {diff} mm {dir}',
      rx_inside:'Valor de la biblioteca {lib} mm; esta medida está dentro de {tol} mm',
      rx_longer:'mayor', rx_shorter:'menor',
      rx_one_tooth:'Selecciona un diente en el esquema para compararlo con su valor publicado.',
      rx_no_lib:'No hay valor publicado de corona para este diente.' },
    de: { rx:'Röntgenbild', rx_pick:'Röntgenbild wählen', rx_local:'Wird nur im Browser gelesen. Nichts wird hochgeladen oder gespeichert.',
      rx_how:'Zwei Punkte auf einer bekannten Länge anklicken und die Länge in mm eingeben. Danach zwei Punkte am Zahn anklicken.',
      rx_known:'Bekannte Länge (mm)', rx_none:'Noch nichts gemessen.', rx_bad:'Diese Datei konnte nicht als Bild gelesen werden.', anatomy_pending:'Der 3D-Viewer ist noch nicht geladen. Erscheint er nicht, konnte er nicht geladen werden - Seite neu laden.', anatomy_failed:'Der 3D-Viewer konnte nicht geladen werden; ein Scan wird deshalb noch nicht angezeigt.', anatomy_retry:'Seite neu laden',
      rx_cal:'Kalibriert: {px} px = {mm} mm', rx_reading:'Messung: {px} px = {mm} mm',
      rx_cmp:'Bibliothekswert {lib} mm; diese Messung ist {diff} mm {dir}',
      rx_inside:'Bibliothekswert {lib} mm; diese Messung liegt innerhalb von {tol} mm',
      rx_longer:'länger', rx_shorter:'kürzer',
      rx_one_tooth:'Wählen Sie einen Zahn im Schema, um ihn mit seinem veröffentlichten Wert zu vergleichen.',
      rx_no_lib:'Für diesen Zahn gibt es keinen veröffentlichten Kronenwert.' },
    ru: { rx:'Рентгеновский снимок', rx_pick:'Выбрать снимок', rx_local:'Читается только в браузере. Ничего не отправляется и не сохраняется.',
      rx_how:'Нажмите две точки на известной длине и введите эту длину в мм. Затем нажмите две точки на зубе.',
      rx_known:'Известная длина (мм)', rx_none:'Пока ничего не измерено.', rx_bad:'Этот файл не удалось прочитать как изображение.', anatomy_pending:'3D-просмотрщик ещё не загружен. Если он не появится, значит загрузиться не удалось - перезагрузите страницу.', anatomy_failed:'3D-просмотрщик не загрузился, поэтому сканирование пока не отобразится.', anatomy_retry:'Перезагрузить страницу',
      rx_cal:'Откалибровано: {px} px = {mm} мм', rx_reading:'Измерение: {px} px = {mm} мм',
      rx_cmp:'Значение библиотеки {lib} мм; это измерение {diff} мм {dir}',
      rx_inside:'Значение библиотеки {lib} мм; измерение в пределах {tol} мм',
      rx_longer:'длиннее', rx_shorter:'короче',
      rx_one_tooth:'Выберите один зуб на схеме, чтобы сравнить его с опубликованным значением.',
      rx_no_lib:'Для этого зуба нет опубликованного значения коронки.' },
    hi: { rx:'रेडियोग्राफ़ (एक्स-रे)', rx_pick:'रेडियोग्राफ़ चुनें', rx_local:'सिर्फ़ आपके ब्राउज़र में पढ़ा जाता है। कुछ अपलोड या सहेजा नहीं जाता।',
      rx_how:'ज्ञात लंबाई पर दो बिंदु दबाएँ और वह लंबाई मिमी में लिखें। फिर दाँत पर दो बिंदु दबाएँ।',
      rx_known:'ज्ञात लंबाई (मिमी)', rx_none:'अभी कोई माप नहीं।', rx_bad:'यह फ़ाइल चित्र के रूप में नहीं पढ़ी जा सकी।', anatomy_pending:'3D व्यूअर अभी लोड नहीं हुआ। अगर यह न दिखे, तो यह लोड नहीं हो सका - पेज फिर से लोड करें।', anatomy_failed:'3D व्यूअर लोड नहीं हो सका, इसलिए स्कैन खोलने पर वह दिखेगा नहीं।', anatomy_retry:'पेज फिर से लोड करें',
      rx_cal:'कैलिब्रेट: {px} px = {mm} मिमी', rx_reading:'माप: {px} px = {mm} मिमी',
      rx_cmp:'लाइब्रेरी मान {lib} मिमी; यह माप {diff} मिमी {dir}',
      rx_inside:'लाइब्रेरी मान {lib} मिमी; यह माप {tol} मिमी के भीतर है',
      rx_longer:'अधिक', rx_shorter:'कम',
      rx_one_tooth:'तुलना के लिए चार्ट में एक दाँत चुनें।',
      rx_no_lib:'इस दाँत के लिए प्रकाशित क्राउन मान नहीं है।' },
    'zh-hans': { rx:'X 光片', rx_pick:'选择 X 光片', rx_local:'仅在浏览器中读取，不上传也不保存。',
      rx_how:'在已知长度上点两个点并输入该长度（毫米），然后在牙齿上点两个点。',
      rx_known:'已知长度（毫米）', rx_none:'还没有测量。', rx_bad:'无法将此文件作为图片读取。', anatomy_pending:'3D 查看器尚未加载。如果没有出现，说明无法加载 - 请重新加载页面。', anatomy_failed:'3D 查看器未能加载，因此现在打开扫描也不会显示。', anatomy_retry:'重新加载页面',
      rx_cal:'已校准：{px} px = {mm} 毫米', rx_reading:'测量：{px} px = {mm} 毫米',
      rx_cmp:'库中数值 {lib} 毫米；本次测量 {diff} 毫米{dir}',
      rx_inside:'库中数值 {lib} 毫米；本次测量在其 {tol} 毫米以内',
      rx_longer:'更长', rx_shorter:'更短',
      rx_one_tooth:'在牙位图中选择一颗牙，以便与其已发表数值比较。',
      rx_no_lib:'这颗牙没有已发表的牙冠数值。' }
  };
  Object.keys(RX).forEach(function (l) {
    if (!S[l]) return;
    Object.keys(RX[l]).forEach(function (k) { S[l][k] = RX[l][k]; });
  });

  // The line under the heading is this table's, and this is the only place it is written. The
  // dictionaries above used to carry a second copy of `det` with a different sentence in it; the
  // loop below ran last and replaced all eight, so the copy in the dictionaries was a sentence
  // nobody could reach and an edit nobody could see. One field, one writer: a sentence that lives
  // in two places in one file is a sentence that disagrees with itself the next time it is edited.
  var DET = {
    en: 'This page is the deterministic half: fixed tables, no model. It converts tooth numbers, builds a case list, and measures on the radiograph you bring. It does not find teeth and it does not read a diagnosis from the film: you mark the points, and the figure it compares with is the published average.',
    ar: 'الصفحة دي النص الحتمي: جداول ثابتة، من غير موديل. بتحوّل أرقام الأسنان، وتبني قايمة الحالة، وبتقيس على الأشعة اللي انت بتيجي بيها. مش بتلاقي الأسنان ومش بتقرا تشخيص من الصورة: انت اللي بتحدد النقط، والرقم اللي بتتقارن بيه هو المتوسط المنشور.',
    fr: 'Cette page est la moitié déterministe : des tables fixes, pas de modèle. Elle convertit les numéros de dents, construit une liste de cas et mesure sur la radiographie que vous apportez. Elle ne trouve pas les dents et ne lit pas de diagnostic sur le film : c’est vous qui placez les points, et la valeur de comparaison est la moyenne publiée.',
    es: 'Esta página es la mitad determinista: tablas fijas, sin modelo. Convierte números de dientes, construye una lista de casos y mide sobre la radiografía que usted aporta. No encuentra los dientes ni lee un diagnóstico de la película: los puntos los marca usted, y el valor con el que se compara es la media publicada.',
    de: 'Diese Seite ist die deterministische Hälfte: feste Tabellen, kein Modell. Sie rechnet Zahnnummern um, baut eine Fallliste und misst auf dem Röntgenbild, das Sie mitbringen. Sie findet keine Zähne und liest keine Diagnose aus dem Bild: Die Punkte setzen Sie, und der Vergleichswert ist der veröffentlichte Mittelwert.',
    ru: 'Эта страница — детерминированная половина: фиксированные таблицы, без модели. Она переводит номера зубов, собирает список случаев и измеряет на снимке, который вы приносите. Она не находит зубы и не читает диагноз по снимку: точки ставите вы, а значение для сравнения — опубликованное среднее.',
    hi: 'यह पेज नियत हिस्सा है: तय तालिकाएँ, कोई मॉडल नहीं। यह दाँतों के नंबर बदलता है, केस सूची बनाता है, और आप जो रेडियोग्राफ़ लाते हैं उस पर मापता है। यह दाँत नहीं खोजता और फ़िल्म से निदान नहीं पढ़ता: बिंदु आप लगाते हैं, और जिस मान से तुलना होती है वह प्रकाशित औसत है।',
    'zh-hans': '本页是确定性的那一半：固定表格，没有模型。它转换牙位编号、建立病例清单，并在您带来的 X 光片上测量。它不寻找牙齿，也不从片子读出诊断：点由您来标，用来比较的数值是已发表的平均值。'
  };
  Object.keys(DET).forEach(function (l) { if (S[l]) S[l].det = DET[l]; });
  var api = { S: S, LANGS: ['en','ar','fr','es','de','ru','hi','zh-hans'] };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.DentaI18n = api;
})(typeof self !== 'undefined' ? self : this);
