"""Conservative, translated descriptions of observable inputs and outputs."""
from html import escape

SLUGS = ('innovator','genopedia','homzdoctor','procad','customs','dentaloop')
DATA = {
'en': ('Input','Result',[
('Topic or paper title','Source-linked records; dossier export'),
('Protein name or UniProt ID','Protein entry, sequence and available structures'),
('No data entry accepted','Public assessment unavailable; fixed fictional research examples only'),
('Guided tooth radiographs or an existing mesh','Research OBJ or mesh measurements; not a CT'),
('Commodity code, or product text for Egypt','Published line and Egypt rate; worksheet CSV, line note .txt'),
('Cropped non-patient practice STL or OBJ (one prepared tooth)','Local checks; educational crown STL export only if checks pass, not a clinical design')]),
'ar': ('المدخل','النتيجة',[
('موضوع أو عنوان بحث','سجلات بروابط المصادر وملف مراجع للتنزيل'),
('اسم بروتين أو رقم UniProt','بطاقة البروتين والتسلسل والبُنى المتاحة'),
('مفيش إدخال بيانات','التقييم العام غير متاح؛ أمثلة بحثية وهمية ثابتة فقط'),
('أشعتين للسن بالاتجاه المطلوب أو مجسّم موجود','ملف OBJ بحثي أو قياسات للمجسّم، مش أشعة مقطعية'),
('كود جمركي أو وصف المنتج لمصر','البند المنشور والنسبة المطبقة في مصر، الورقة CSV وملاحظة البند .txt'),
('ملف STL أو OBJ تدريبي غير مأخوذ من مريض ومقصوص على سن واحد محضّر','فحص محلي وتصدير تاج STL تعليمي لو الفحوصات نجحت، مش تصميم سريري')]),
'es': ('Entrada','Resultado',[
('Tema o título de un estudio','Registros con fuentes y dossier exportable'),
('Nombre de proteína o ID UniProt','Ficha, secuencia y estructuras disponibles'),
('No se admite la entrada de datos','Evaluación pública no disponible; solo ejemplos de investigación ficticios predefinidos'),
('Radiografías dentales guiadas o una malla','OBJ de investigación o medidas; no es una TC'),
('Código arancelario o descripción para Egipto','Partida y tipo aplicado en Egipto; hoja CSV y nota de la línea .txt'),
('STL u OBJ de práctica sin datos de pacientes, recortado a un diente preparado','Comprobación local; STL de corona educativa solo si la comprobación es válida, no diseño clínico')]),
'de': ('Eingabe','Ergebnis',[
('Thema oder Titel einer Studie','Datensätze mit Quellen und exportierbares Dossier'),
('Proteinname oder UniProt-ID','Proteineintrag, Sequenz und verfügbare Strukturen'),
('Keine Dateneingabe','Öffentliche Beurteilung nicht verfügbar; nur feste fiktive Forschungsbeispiele'),
('Geführte Zahnröntgenbilder oder vorhandenes Netz','Forschungs-OBJ oder Netzmaße; kein CT'),
('Warennummer oder Produktbeschreibung für Ägypten','Tarifposition und Ägypten-Satz; Arbeitsblatt CSV, Positionsnotiz .txt'),
('Zugeschnittene Übungs-STL oder OBJ ohne Patientenbezug (ein präparierter Zahn)','Lokale Prüfung; STL-Lehrkrone nur bei bestandener Prüfung, kein klinischer Entwurf')]),
'fr': ('Entrée','Résultat',[
('Sujet ou titre d’un article','Notices sourcées et dossier exportable'),
('Nom de protéine ou identifiant UniProt','Fiche, séquence et structures disponibles'),
('Aucune saisie de données','Évaluation publique indisponible ; uniquement des exemples de recherche fictifs prédéfinis'),
('Radiographies dentaires guidées ou maillage','OBJ de recherche ou mesures ; pas de scanner CT'),
('Code douanier ou description pour l’Égypte','Ligne publiée, taux appliqué en Égypte ; feuille CSV, note de ligne .txt'),
('STL ou OBJ d’entraînement sans données de patient, recadré sur une dent préparée','Contrôles locaux ; STL de couronne pédagogique seulement si les contrôles réussissent, pas un modèle clinique')]),
'ru': ('Вход','Результат',[
('Тема или название статьи','Записи со ссылками и экспортируемое досье'),
('Название белка или ID UniProt','Карточка, последовательность и доступные структуры'),
('Ввод данных недоступен','Общедоступная оценка недоступна; только заданные вымышленные исследовательские примеры'),
('Снимки зуба по инструкции или готовая сетка','Исследовательский OBJ или размеры; не КТ'),
('Товарный код или описание для Египта','Тарифная строка и ставка для Египта; лист CSV, заметка к строке .txt'),
('Учебный STL или OBJ без данных пациента, обрезанный до одного препарированного зуба','Локальная проверка; STL учебной коронки только при успешной проверке, не клиническая модель')]),
'hi': ('इनपुट','नतीजा',[
('विषय या शोध-पत्र का शीर्षक','स्रोतों सहित रिकॉर्ड और निर्यात योग्य रिपोर्ट'),
('प्रोटीन का नाम या UniProt ID','प्रोटीन रिकॉर्ड, अनुक्रम और उपलब्ध संरचनाएँ'),
('डेटा दर्ज करना उपलब्ध नहीं है','सार्वजनिक आकलन उपलब्ध नहीं है; केवल तय काल्पनिक शोध उदाहरण'),
('निर्देशित दंत एक्स-रे या मौजूदा मेश','शोध OBJ या मेश माप; CT नहीं'),
('सीमा शुल्क कोड या मिस्र के लिए उत्पाद विवरण','प्रकाशित दर और मिस्र पर लागू दर; वर्कशीट CSV, पंक्ति नोट .txt'),
('एक तैयार दाँत तक क्रॉप किया गया मरीज़-रहित अभ्यास STL या OBJ','स्थानीय जाँच; जाँच सफल होने पर ही शिक्षण क्राउन STL, नैदानिक डिज़ाइन नहीं')]),
'zh-hans': ('输入','结果',[
('主题或论文标题','带来源的记录和可导出的资料'),
('蛋白质名称或 UniProt 编号','蛋白质条目、序列和可用结构'),
('不接受数据输入','公开评估不可用；仅限预设虚构研究示例'),
('按指引拍摄的牙科 X 光片或已有网格','研究用 OBJ 或网格测量；并非 CT'),
('商品编码，或用于埃及估算的商品描述','已发布税则项及埃及适用税率；工作表为 CSV，行说明为 .txt'),
('裁剪为一颗预备牙且不含患者数据的练习 STL 或 OBJ','本地检查；仅当检查通过时导出教学牙冠 STL，并非临床设计')]),
}

def tool_io(lang, slug):
    input_label, output_label, items = DATA[lang]
    inp, out = items[SLUGS.index(slug)]
    return (f'<small class="tl-io"><strong>{escape(input_label)}:</strong> {escape(inp)}</small>'
            f'<small class="tl-io"><strong>{escape(output_label)}:</strong> {escape(out)}</small>')
