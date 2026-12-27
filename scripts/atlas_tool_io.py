"""Conservative, translated descriptions of observable inputs and outputs."""
from html import escape

SLUGS = ('innovator','genopedia','homzdoctor','procad','customs','dentaloop')
DATA = {
'en': ('Input','Result',[
('Topic or paper title','Source-linked records; dossier export'),
('Protein name or UniProt ID','Protein entry, sequence and available structures'),
('Fictional symptoms','Structured summary for review; no prescription'),
('Guided tooth radiographs or an existing mesh','Research OBJ or mesh measurements; not a CT'),
('Commodity code, or product text for Egypt','Published line and Egypt rate; worksheet CSV, line note .txt'),
('Intraoral STL, no patient data','Local file checks; a crown STL export from the worked example, manifold-checked, not a clinical design')]),
'ar': ('المدخل','النتيجة',[
('موضوع أو عنوان بحث','سجلات بروابط المصادر وملف مراجع للتنزيل'),
('اسم بروتين أو رقم UniProt','بطاقة البروتين والتسلسل والبُنى المتاحة'),
('أعراض في حالة وهمية','ملخص منظم للمراجعة، مش وصفة'),
('أشعتين للسن بالاتجاه المطلوب أو مجسّم موجود','ملف OBJ بحثي أو قياسات للمجسّم، مش أشعة مقطعية'),
('كود جمركي أو وصف المنتج لمصر','البند المنشور والنسبة المطبقة في مصر، الورقة CSV وملاحظة البند .txt'),
('ملف مسح داخل الفم بصيغة STL ومن غير بيانات مرضى','فحص للملف على جهازك وتصدير تاج STL من المثال الجاهز؛ متحقَّق من المانيفولد، ومش تصميم سريري')]),
'es': ('Entrada','Resultado',[
('Tema o título de un estudio','Registros con fuentes y dossier exportable'),
('Nombre de proteína o ID UniProt','Ficha, secuencia y estructuras disponibles'),
('Síntomas ficticios','Resumen para revisión; sin receta'),
('Radiografías dentales guiadas o una malla','OBJ de investigación o medidas; no es una TC'),
('Código arancelario o descripción para Egipto','Partida y tipo aplicado en Egipto; hoja CSV y nota de la línea .txt'),
('STL intraoral sin datos de pacientes','Comprobación local y exportación STL de la corona desde el ejemplo; malla verificada como manifold, no es un diseño clínico')]),
'de': ('Eingabe','Ergebnis',[
('Thema oder Titel einer Studie','Datensätze mit Quellen und exportierbares Dossier'),
('Proteinname oder UniProt-ID','Proteineintrag, Sequenz und verfügbare Strukturen'),
('Fiktive Symptome','Zusammenfassung zur Prüfung; kein Rezept'),
('Geführte Zahnröntgenbilder oder vorhandenes Netz','Forschungs-OBJ oder Netzmaße; kein CT'),
('Warennummer oder Produktbeschreibung für Ägypten','Tarifposition und Ägypten-Satz; Arbeitsblatt CSV, Positionsnotiz .txt'),
('Intraorale STL-Datei ohne Patientendaten','Lokale Dateiprüfung und STL-Export der Krone aus dem Beispiel; Mannigfaltigkeit geprüft, kein klinischer Entwurf')]),
'fr': ('Entrée','Résultat',[
('Sujet ou titre d’un article','Notices sourcées et dossier exportable'),
('Nom de protéine ou identifiant UniProt','Fiche, séquence et structures disponibles'),
('Symptômes fictifs','Résumé à examiner ; pas d’ordonnance'),
('Radiographies dentaires guidées ou maillage','OBJ de recherche ou mesures ; pas de scanner CT'),
('Code douanier ou description pour l’Égypte','Ligne publiée, taux appliqué en Égypte ; feuille CSV, note de ligne .txt'),
('STL intraoral sans données de patient','Contrôle local et export STL de la couronne depuis l’exemple ; maillage vérifié manifold, pas un modèle clinique')]),
'ru': ('Вход','Результат',[
('Тема или название статьи','Записи со ссылками и экспортируемое досье'),
('Название белка или ID UniProt','Карточка, последовательность и доступные структуры'),
('Вымышленные симптомы','Сводка для проверки; без рецепта'),
('Снимки зуба по инструкции или готовая сетка','Исследовательский OBJ или размеры; не КТ'),
('Товарный код или описание для Египта','Тарифная строка и ставка для Египта; лист CSV, заметка к строке .txt'),
('Интраоральный STL без данных пациента','Локальная проверка и экспорт STL коронки из примера; проверено на многообразие, не клинический проект')]),
'hi': ('इनपुट','नतीजा',[
('विषय या शोध-पत्र का शीर्षक','स्रोतों सहित रिकॉर्ड और निर्यात योग्य रिपोर्ट'),
('प्रोटीन का नाम या UniProt ID','प्रोटीन रिकॉर्ड, अनुक्रम और उपलब्ध संरचनाएँ'),
('काल्पनिक लक्षण','समीक्षा के लिए सारांश; दवा का पर्चा नहीं'),
('निर्देशित दंत एक्स-रे या मौजूदा मेश','शोध OBJ या मेश माप; CT नहीं'),
('सीमा शुल्क कोड या मिस्र के लिए उत्पाद विवरण','प्रकाशित दर और मिस्र पर लागू दर; वर्कशीट CSV, पंक्ति नोट .txt'),
('मरीज़ की जानकारी के बिना इंट्राओरल STL','स्थानीय फ़ाइल जाँच और कार्यशील उदाहरण से क्राउन STL निर्यात; manifold जाँचा गया, नैदानिक डिज़ाइन नहीं')]),
'zh-hans': ('输入','结果',[
('主题或论文标题','带来源的记录和可导出的资料'),
('蛋白质名称或 UniProt 编号','蛋白质条目、序列和可用结构'),
('虚构症状','供审阅的结构化摘要；不提供处方'),
('按指引拍摄的牙科 X 光片或已有网格','研究用 OBJ 或网格测量；并非 CT'),
('商品编码，或用于埃及估算的商品描述','已发布税则项及埃及适用税率；工作表为 CSV，行说明为 .txt'),
('不含患者数据的口内扫描 STL','在本地检查文件并从示例导出牙冠 STL；已检查流形，非临床设计')]),
}

def tool_io(lang, slug):
    input_label, output_label, items = DATA[lang]
    inp, out = items[SLUGS.index(slug)]
    return (f'<small class="tl-io"><strong>{escape(input_label)}:</strong> {escape(inp)}</small>'
            f'<small class="tl-io"><strong>{escape(output_label)}:</strong> {escape(out)}</small>')
