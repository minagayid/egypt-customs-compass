'use strict';
(function () {
  var t = window.atlasI18n(), fmt = window.atlasFmt;
  var LANG = ['ar', 'es', 'de', 'fr', 'ru', 'hi', 'zh-hans'].indexOf(document.documentElement.lang) >= 0 ? document.documentElement.lang : 'en';
  /* Rates read from the Egyptian Customs Authority tariff. Each line keeps the
     gazette it came from and the page it sits on, so any figure can be checked. */
  var GAZETTE = { 2022: 'd772d67c-ffad-4b8c-b89e-fcdd188d2064', 2023: 'd74c21ef-7441-499f-9a00-928533ad0c4a' };
  var ROWS = [
 {
  "code": "0101.21",
  "en": "Purebred breeding horses",
  "ar": "خيول أصيلة للتناسل",
  "es": "Caballos reproductores de raza pura",
  "de": "Reinrassige Zuchtpferde",
  "fr": "Chevaux reproducteurs de race pure",
  "ru": "Чистокровные племенные лошади",
  "hi": "शुद्ध नस्ल के प्रजनन घोड़े",
  "zh-hans": "纯种繁殖马",
  "rate": 5,
  "year": 2022,
  "page": 24,
  "eff": "2022-06-07"
 },
 {
  "code": "0805.10",
  "en": "Fresh or dried oranges",
  "ar": "برتقال طازج أو مجفف",
  "es": "Naranjas frescas o secas",
  "de": "Frische oder getrocknete Orangen",
  "fr": "Oranges fraîches ou séchées",
  "ru": "Апельсины свежие или сушёные",
  "hi": "संतरे, ताज़े या सुखाए हुए",
  "zh-hans": "鲜橙或干橙",
  "rate": 60,
  "year": 2022,
  "page": 57,
  "eff": "2022-06-07"
 },
 {
  "code": "0901.11",
  "en": "Unroasted, non-decaffeinated coffee",
  "ar": "بن غير محمص بالكافيين",
  "es": "Café sin tostar y sin descafeinar",
  "de": "Nicht gerösteter Kaffee, nicht entkoffeiniert",
  "fr": "Café non torréfié, non décaféiné",
  "ru": "Кофе необжаренный, недекофеинизированный",
  "hi": "कॉफ़ी, भुनी नहीं, कैफ़ीन निकाली नहीं",
  "zh-hans": "咖啡，未烘焙，未去除咖啡因",
  "rate": 0,
  "year": 2022,
  "page": 59,
  "eff": "2022-06-07"
 },
 {
  "code": "0901.12",
  "en": "Unroasted, decaffeinated coffee",
  "ar": "بن غير محمص منزوع الكافيين",
  "es": "Café sin tostar, descafeinado",
  "de": "Nicht gerösteter Kaffee, entkoffeiniert",
  "fr": "Café non torréfié, décaféiné",
  "ru": "Кофе необжаренный, декофеинизированный",
  "hi": "कॉफ़ी, भुनी नहीं, कैफ़ीन निकाली हुई",
  "zh-hans": "咖啡，未烘焙，已去除咖啡因",
  "rate": 0,
  "year": 2022,
  "page": 59,
  "eff": "2022-06-07"
 },
 {
  "code": "0901.21",
  "en": "Roasted, non-decaffeinated coffee",
  "ar": "بن محمص بالكافيين",
  "es": "Café tostado y sin descafeinar",
  "de": "Gerösteter Kaffee, nicht entkoffeiniert",
  "fr": "Café torréfié, non décaféiné",
  "ru": "Кофе обжаренный, недекофеинизированный",
  "hi": "कॉफ़ी, भुनी हुई, कैफ़ीन निकाली नहीं",
  "zh-hans": "咖啡，已烘焙，未去除咖啡因",
  "rate": 10,
  "year": 2022,
  "page": 59,
  "eff": "2022-06-07"
 },
 {
  "code": "0901.22",
  "en": "Roasted, decaffeinated coffee",
  "ar": "بن محمص منزوع الكافيين",
  "es": "Café tostado, descafeinado",
  "de": "Gerösteter Kaffee, entkoffeiniert",
  "fr": "Café torréfié, décaféiné",
  "ru": "Кофе обжаренный, декофеинизированный",
  "hi": "कॉफ़ी, भुनी हुई, कैफ़ीन निकाली हुई",
  "zh-hans": "咖啡，已烘焙，已去除咖啡因",
  "rate": 10,
  "year": 2022,
  "page": 59,
  "eff": "2022-06-07"
 },
 {
  "code": "0901.90",
  "en": "Unroasted coffee husks and skins",
  "ar": "قشور بن غير محمص",
  "es": "Cáscaras y pieles de café sin tostar",
  "de": "Nicht geröstete Kaffeeschalen und -häutchen",
  "fr": "Enveloppes et pellicules de café non torréfiées",
  "ru": "Оболочки и плёнки кофе необжаренные",
  "hi": "कॉफ़ी के छिलके और झिल्ली, भुने नहीं",
  "zh-hans": "未烘焙咖啡的果壳与薄膜",
  "rate": 5,
  "year": 2022,
  "page": 59,
  "eff": "2022-06-07"
 },
 {
  "code": "0901.90",
  "en": "Other products within heading 09.01",
  "ar": "بن ومنتجات بن أخرى ضمن البند",
  "es": "Otros productos comprendidos en la partida 09.01",
  "de": "Andere Waren der Position 09.01",
  "fr": "Autres produits de la position 09.01",
  "ru": "Прочие товары позиции 09.01",
  "hi": "पोज़िशन 09.01 के अन्य माल",
  "zh-hans": "品目 09.01 的其他商品",
  "rate": 20,
  "year": 2022,
  "page": 59,
  "eff": "2022-06-07"
 },
 {
  "code": "4202.12",
  "en": "Cases in this group with a plastics or textile outer surface",
  "ar": "حقائب وعلب نقل بسطح من اللدائن أو النسيج",
  "es": "Maletas y estuches de este grupo con superficie exterior de plástico o textil",
  "de": "Koffer und Taschen dieser Gruppe mit Außenseite aus Kunststoff oder Textil",
  "fr": "Valises et mallettes de ce groupe à surface extérieure en matière plastique ou textile",
  "ru": "Чемоданы и сумки этой группы с наружной поверхностью из пластмассы или текстиля",
  "hi": "इस समूह के सूटकेस और बैग, बाहरी सतह प्लास्टिक या वस्त्र की",
  "zh-hans": "本组的箱包，外表面为塑料或纺织材料",
  "rate": 60,
  "year": 2022,
  "page": 204,
  "eff": "2022-06-07"
 },
 {
  "code": "4819.10",
  "en": "Cartons and boxes of corrugated paper or paperboard",
  "ar": "صناديق من ورق أو ورق مقوى مموج",
  "es": "Cajas y estuches de papel o cartón ondulado",
  "de": "Kisten und Schachteln aus Wellpapier oder Wellpappe",
  "fr": "Caisses et boîtes en papier ou carton ondulé",
  "ru": "Ящики и коробки из гофрированной бумаги или картона",
  "hi": "नालीदार कागज़ या गत्ते के बक्से और डिब्बे",
  "zh-hans": "瓦楞纸或纸板的箱盒",
  "rate": 20,
  "year": 2022,
  "page": 230,
  "eff": "2022-06-07"
 },
 {
  "code": "6109.10",
  "en": "Cotton T-shirts, singlets and similar knitted articles",
  "ar": "قمصان تي شيرت قطنية محبوكة",
  "es": "Camisetas, camisetas interiores y artículos similares de punto, de algodón",
  "de": "T-Shirts und Unterhemden aus Baumwolle, gewirkt",
  "fr": "T-shirts et maillots de corps en coton, en bonneterie",
  "ru": "Футболки и майки трикотажные из хлопка",
  "hi": "सूती बुने हुए टी-शर्ट और बनियान",
  "zh-hans": "棉制针织 T 恤和背心",
  "rate": 40,
  "year": 2022,
  "page": 281,
  "eff": "2022-06-07"
 },
 {
  "code": "6912.00",
  "en": "Ceramic household ware other than porcelain",
  "ar": "أدوات مائدة ومطبخ منزلية خزفية غير البورسلين",
  "es": "Vajilla y artículos de uso doméstico de cerámica, excepto de porcelana",
  "de": "Keramische Haushaltswaren, ausgenommen Porzellan",
  "fr": "Articles de ménage en céramique autres qu’en porcelaine",
  "ru": "Керамическая столовая и кухонная посуда, кроме фарфора",
  "hi": "चीनी मिट्टी के बर्तन, पोर्सलीन को छोड़कर",
  "zh-hans": "陶瓷餐具和厨房用具，瓷器除外",
  "rate": 60,
  "year": 2022,
  "page": 309,
  "eff": "2022-06-07"
 },
 {
  "code": "8471.30",
  "en": "Portable computers up to 10 kg with CPU, keyboard and display",
  "ar": "حاسوب محمول حتى 10 كجم بوحدة معالجة ولوحة مفاتيح وشاشة",
  "es": "Computadoras portátiles de hasta 10 kg con unidad de proceso, teclado y pantalla",
  "de": "Tragbare Computer bis 10 kg mit Rechenwerk, Tastatur und Bildschirm",
  "fr": "Ordinateurs portables de 10 kg au plus avec unité de traitement, clavier et écran",
  "ru": "Портативные компьютеры до 10 кг с процессором, клавиатурой и экраном",
  "hi": "10 किग्रा तक के पोर्टेबल कंप्यूटर, प्रोसेसर, कीबोर्ड और स्क्रीन के साथ",
  "zh-hans": "重量不超过 10 公斤的便携式计算机，带处理器、键盘和屏幕",
  "rate": 0,
  "year": 2022,
  "page": 400,
  "eff": "2022-06-07"
 },
 {
  "code": "8517.13",
  "en": "Smartphones",
  "ar": "هواتف ذكية",
  "es": "Teléfonos inteligentes",
  "de": "Smartphones",
  "fr": "Smartphones",
  "ru": "Смартфоны",
  "hi": "स्मार्टफ़ोन",
  "zh-hans": "智能手机",
  "rate": 10,
  "year": 2022,
  "page": 416,
  "eff": "2022-06-07"
 },
 {
  "code": "8517.62",
  "en": "Data reception, conversion and transmission equipment",
  "ar": "أجهزة استقبال وتحويل وإرسال البيانات",
  "es": "Aparatos para la recepción, conversión y transmisión de datos",
  "de": "Geräte zum Empfangen, Umwandeln und Senden von Daten",
  "fr": "Appareils de réception, conversion et transmission de données",
  "ru": "Аппараты для приёма, преобразования и передачи данных",
  "hi": "डेटा लेने, बदलने और भेजने के उपकरण",
  "zh-hans": "数据接收、转换和传输设备",
  "rate": 0,
  "year": 2022,
  "page": 417,
  "eff": "2022-06-07"
 },
 {
  "code": "8712.00",
  "en": "Non-motorized bicycles and other cycles",
  "ar": "دراجات غير مزودة بمحرك",
  "es": "Bicicletas y demás velocípedos sin motor",
  "de": "Fahrräder und andere nicht motorisierte Zweiräder",
  "fr": "Bicyclettes et autres cycles non motorisés",
  "ru": "Велосипеды и прочие немоторизованные средства передвижения",
  "hi": "साइकिलें और अन्य बिना मोटर वाले वाहन",
  "zh-hans": "自行车及其他非机动车辆",
  "rate": 20,
  "year": 2022,
  "page": 440,
  "eff": "2022-06-07"
 },
 {
  "code": "9403.60",
  "en": "Other wooden furniture",
  "ar": "أثاث خشبي آخر",
  "es": "Los demás muebles de madera",
  "de": "Andere Möbel aus Holz",
  "fr": "Autres meubles en bois",
  "ru": "Прочая мебель деревянная",
  "hi": "अन्य लकड़ी का फ़र्नीचर",
  "zh-hans": "其他木制家具",
  "rate": 60,
  "year": 2022,
  "page": 467,
  "eff": "2022-06-07"
 },
 {
  "code": "9503.00",
  "en": "Toys, puzzles and dolls in heading 95.03",
  "ar": "لعب وألغاز ودمى ضمن البند",
  "es": "Juguetes, rompecabezas y muñecas comprendidos en la partida 95.03",
  "de": "Spielzeug, Puzzles und Puppen der Position 95.03",
  "fr": "Jouets, puzzles et poupées de la position 95.03",
  "ru": "Игрушки, головоломки и куклы позиции 95.03",
  "hi": "पोज़िशन 95.03 के खिलौने, पहेलियाँ और गुड़ियाँ",
  "zh-hans": "品目 95.03 的玩具、智力玩具和玩偶",
  "rate": 20,
  "year": 2022,
  "page": 472,
  "eff": "2022-06-07"
 },
 {
  "code": "9701.21",
  "en": "Qualifying paintings and drawings over 100 years old",
  "ar": "لوحات ورسومات يدوية يزيد عمرها على 100 سنة ضمن البند",
  "es": "Pinturas y dibujos que cumplan los requisitos y tengan más de 100 años",
  "de": "Gemälde und Zeichnungen über 100 Jahre, welche die Voraussetzungen erfüllen",
  "fr": "Peintures et dessins de plus de 100 ans remplissant les conditions",
  "ru": "Картины и рисунки старше 100 лет, отвечающие условиям",
  "hi": "100 साल से पुराने चित्र और रेखाचित्र जो शर्तें पूरी करते हैं",
  "zh-hans": "超过 100 年且符合条件的绘画和素描",
  "rate": 30,
  "year": 2022,
  "page": 480,
  "eff": "2022-06-07"
 },
 {
  "code": "8524.91.20.00",
  "en": "LCD display modules, other than open cells, for goods of heading 85.28",
  "ar": "وحدات عرض LCD، غير الألواح المفتوحة، لأصناف البند 85.28",
  "es": "Módulos de visualización LCD, excepto celdas abiertas, para artículos de la partida 85.28",
  "de": "LCD-Anzeigemodule, ausgenommen offene Zellen, für Waren der Position 85.28",
  "fr": "Modules d’affichage LCD, autres que cellules ouvertes, pour marchandises de la position 85.28",
  "ru": "Модули дисплеев LCD, кроме открытых ячеек, для товаров позиции 85.28",
  "hi": "LCD डिस्प्ले मॉड्यूल, खुली सेल को छोड़कर, पोज़िशन 85.28 के माल के लिए",
  "zh-hans": "LCD 显示模组，开放式单元除外，用于品目 85.28 的商品",
  "rate": 20,
  "year": 2023,
  "page": 5,
  "eff": "2023-02-28",
  "hash": "a8dacfc213a331d0e932f9f766e0f94e537819f9d6acdeab47019d429d444df2"
 },
 {
  "code": "8524.92.20.00",
  "en": "OLED display modules, other than open cells, for goods of heading 85.28",
  "ar": "وحدات عرض OLED، غير الألواح المفتوحة، لأصناف البند 85.28",
  "es": "Módulos de visualización OLED, excepto celdas abiertas, para artículos de la partida 85.28",
  "de": "OLED-Anzeigemodule, ausgenommen offene Zellen, für Waren der Position 85.28",
  "fr": "Modules d’affichage OLED, autres que cellules ouvertes, pour marchandises de la position 85.28",
  "ru": "Модули дисплеев OLED, кроме открытых ячеек, для товаров позиции 85.28",
  "hi": "OLED डिस्प्ले मॉड्यूल, खुली सेल को छोड़कर, पोज़िशन 85.28 के माल के लिए",
  "zh-hans": "OLED 显示模组，开放式单元除外，用于品目 85.28 的商品",
  "rate": 20,
  "year": 2023,
  "page": 5,
  "eff": "2023-02-28",
  "hash": "741986cd256f3cff5e679e21333e7af638cbd7cacb8c502bc6a6952146fcda9c"
 }
];
  var search = document.getElementById('cc-search');
  if (!search) return;
  var list = document.getElementById('cc-list'), status = document.getElementById('cc-status');
  var rateBox = document.getElementById('cc-rate'), valueBox = document.getElementById('cc-value');
  var inv = document.getElementById('cc-inv'), frt = document.getElementById('cc-frt'), ins = document.getElementById('cc-ins');
  var missing = document.getElementById('cc-missing'), mcount = document.getElementById('cc-missing-count');
  var actions = document.getElementById('cc-actions'), download = document.getElementById('cc-download');
  var sheetBox = document.getElementById('cc-sheet'), sheetList = document.getElementById('cc-sheet-body');
  var sheetTotal = document.getElementById('cc-sheet-total'), sheetCount = document.getElementById('cc-sheet-count');
  var addBtn = document.getElementById('cc-add'), csvBtn = document.getElementById('cc-sheet-csv'), clearBtn = document.getElementById('cc-sheet-clear');
  var SHEET = 'atlas.customs.sheet.v1';
  var selected = null;
  var sheet = (function () {
    try { var v = JSON.parse(localStorage.getItem(SHEET) || '[]'); return Array.isArray(v) ? v : []; } catch (e) { return []; }
  })();
  function saveSheet() { try { localStorage.setItem(SHEET, JSON.stringify(sheet)); } catch (e) {} }

  function L(k, d) { return (t[k] == null || t[k] === '') ? d : t[k]; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function label(r) { return r[LANG] || r.en; }
  function money(n) {
    var locale = { es: 'es-ES', de: 'de-DE', fr: 'fr-FR', ru: 'ru-RU', hi: 'hi-IN', 'zh-hans': 'zh-Hans-CN' }[LANG] || 'en-US';
    return n.toLocaleString(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  function num(el) { var v = parseFloat(String(el.value).replace(/,/g, '')); return isFinite(v) && v > 0 ? v : 0; }
  function tariffUrl(r) {
    var chapter = Number(r.code.slice(0, 2));
    return 'https://customs.gov.eg/Services/Tarif?type=1&chapterId=' + chapter + '&textSearch=' + encodeURIComponent(r.code);
  }
  function gazetteUrl(r) { return 'https://customs.gov.eg/Upload/ECAAdminace/' + GAZETTE[r.year] + '.pdf#page=' + r.page; }

  /* Search aids, not classification advice. Fold Arabic letter variants and
     Arabic-Indic digits so typing looks like typing, and map the everyday words
     people actually use onto the words these recorded lines are written in
     ("قهوة" finds the coffee lines, "٠٩٠١" finds heading 09.01). */
  var ALIAS = {
    'قهوه': 'بن', 'برتقان': 'برتقال', 'موبايل': 'هواتف', 'موبيل': 'هواتف',
    'تليفون': 'هواتف', 'موبايلات': 'هواتف', 'لابتوب': 'حاسوب', 'لاب توب': 'حاسوب',
    'كمبيوتر': 'حاسوب', 'شنطه': 'حقائب', 'كارتون': 'صناديق', 'كرتون': 'صناديق',
    'موبيليا': 'اثاث', 'عجله': 'دراجات', 'بسكليته': 'دراجات', 'شاشه': 'عرض',
    'mobile': 'smartphones', 'phone': 'smartphones', 'laptop': 'portable computers',
    'bag': 'cases', 'bags': 'cases', 'carton': 'boxes', 'screen': 'display'
  };
  /* The same idea for the Spanish page: the everyday word onto the word the
     recorded lines are written in. */
  var EXTRA_ALIAS = {
    'es': {
      'movil': 'telefonos', 'celular': 'telefonos', 'telefono': 'telefonos',
      'laptop': 'portatiles', 'portatil': 'portatiles', 'computadora': 'portatiles', 'ordenador': 'portatiles',
      'bolsa': 'maletas', 'bolso': 'maletas', 'caja': 'cajas',
      'pantalla': 'visualizacion', 'bici': 'bicicletas', 'juguete': 'juguetes',
      'mueble': 'muebles', 'cuadro': 'pinturas'
    },
    'zh-hans': {
      '笔记本电脑': '计算机', '电脑': '计算机', '手机': '智能手机', '移动电话': '智能手机',
      '包': '箱包', '行李箱': '箱包', '箱子': '箱盒', '纸板': '纸板',
      '屏幕': '显示', '显示器': '显示', '自行车': '自行车', '家具': '家具',
      '玩具': '玩具', '画': '绘画', '咖啡': '咖啡', '橙子': '橙', '马': '马'
    },
    'hi': {
      'लैपटॉप': 'कंप्यूटर', 'कंप्यूटर': 'कंप्यूटर', 'फोन': 'स्मार्टफ़ोन', 'मोबाइल': 'स्मार्टफ़ोन',
      'बैग': 'सूटकेस', 'सूटकेस': 'सूटकेस', 'डिब्बा': 'बक्से', 'कार्डबोर्ड': 'गत्ते',
      'स्क्रीन': 'डिस्प्ले', 'मॉनिटर': 'डिस्प्ले', 'साइकिल': 'साइकिलें', 'फर्नीचर': 'फ़र्नीचर',
      'खिलौना': 'खिलौने', 'पहेली': 'पहेलियाँ', 'पेंटिंग': 'चित्र', 'कॉफी': 'कॉफ़ी',
      'संतरा': 'संतरे', 'घोड़ा': 'घोड़े', 'बर्तन': 'बर्तन'
    },
    'ru': {
      'ноутбук': 'компьютеры', 'компьютер': 'компьютеры', 'телефон': 'смартфоны', 'мобильник': 'смартфоны',
      'сумка': 'чемоданы', 'чемодан': 'чемоданы', 'коробка': 'ящики', 'картон': 'ящики',
      'экран': 'дисплеев', 'монитор': 'дисплеев', 'велосипед': 'велосипеды', 'мебель': 'мебель',
      'игрушка': 'игрушки', 'картина': 'картины', 'кофе': 'кофе', 'апельсин': 'апельсины', 'лошадь': 'лошади'
    },
    'fr': {
      'portable': 'ordinateurs', 'ordi': 'ordinateurs', 'telephone': 'smartphones', 'mobile': 'smartphones',
      'sac': 'valises', 'valise': 'valises', 'carton': 'caisses', 'boite': 'caisses',
      'ecran': 'affichage', 'moniteur': 'affichage', 'velo': 'bicyclettes', 'meuble': 'meubles',
      'jouet': 'jouets', 'tableau': 'peintures', 'cafe': 'cafe', 'orange': 'oranges', 'cheval': 'chevaux'
    },
    'de': {
      'handy': 'smartphones', 'smartphone': 'smartphones', 'telefon': 'smartphones', 'mobiltelefon': 'smartphones',
      'laptop': 'computer', 'notebook': 'computer', 'rechner': 'computer',
      'tasche': 'taschen', 'koffer': 'koffer', 'karton': 'kisten', 'schachtel': 'kisten',
      'bildschirm': 'anzeige', 'monitor': 'anzeige', 'display': 'anzeige',
      'fahrrad': 'fahrrader', 'rad': 'fahrrader', 'bike': 'fahrrader',
      'stuhl': 'mobel', 'tisch': 'mobel', 'spielzeug': 'spielzeug',
      'gemalde': 'gemalde', 'kaffee': 'kaffee', 'orangen': 'orangen', 'pferd': 'pferde'
    }
  };
  function fold(v) {
    return String(v == null ? '' : v).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/[\u0660-\u0669]/g, function (d) { return String(d.charCodeAt(0) - 0x0660); })
      .replace(/[\u06f0-\u06f9]/g, function (d) { return String(d.charCodeAt(0) - 0x06f0); })
      .replace(/[\u064b-\u0652\u0670\u0640]/g, '')
      .replace(/[\u0623\u0625\u0622\u0671]/g, '\u0627')
      .replace(/\u0629/g, '\u0647')
      .replace(/[\u0649\u064a]/g, '\u064a');
  }
  function needles(q) {
    var out = [q];
    var map = Object.assign({}, ALIAS, EXTRA_ALIAS[LANG] || {});
    Object.keys(map).forEach(function (k) {
      if (q.indexOf(fold(k)) > -1) out.push(q.split(fold(k)).join(fold(map[k])));
    });
    return out;
  }
  /* Whole-word match for words, so "بن" does not fire on "البند". */
  function hit(hay, n) {
    if (!n) return false;
    /* Chinese writes no spaces between words, so a whole-word boundary would
       reject "自行车" inside "自行车及其他非机动车辆". Han is matched as a
       substring; the spaced languages keep the boundary rule below. */
    if (/[\u3400-\u9fff]/.test(n)) return hay.indexOf(n) > -1;
    var safe = n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    /* Arabic words carry clitics ("وشاشة", "البن"), so allow a short prefix there. */
    var arabic = /[\u0600-\u06FF]/.test(n);
    var lead = arabic ? '(?:[\u0648\u0641\u0628\u0644\u0643\u0627]{0,2})' : '';
    var tail = arabic ? '' : 's?';
    return new RegExp('(^|[^\\p{L}\\p{N}])' + lead + safe + tail + '([^\\p{L}\\p{N}]|$)', 'u').test(hay);
  }
  var showAll = false;
  function drawList() {
    var term = fold((search.value || '').trim());
    var digits = term.replace(/[^0-9]/g, '');
    var want = term ? needles(term) : [];
    var hits = ROWS.filter(function (r) {
      if (!term) return true;
      var code = r.code.replace(/[^0-9]/g, '');
      var hay = fold(Object.keys(r).filter(function (k) {
        return k !== 'code' && k !== 'eff' && k !== 'hash';
      }).map(function (k) { return r[k]; }).join(' '));
      return (digits && code.indexOf(digits) !== -1) ||
        want.some(function (n) { return hit(hay, n); });
    });
    list.innerHTML = '';
    if (!hits.length) { status.textContent = t.nomatch; status.setAttribute('data-state', 'error'); return; }
    /* Before you type, five lines are enough to show the shape of the set;
       the rest is one tap away instead of a wall of codes. */
    var shown = (term || showAll) ? hits.length : Math.min(5, hits.length);
    hits.slice(0, shown).forEach(function (r) {
      var li = document.createElement('li');
      li.className = 'pick-row';
      li.innerHTML = '<button type="button" class="pick">' +
        '<span class="pick-code mono">' + esc(r.code) + '</span>' +
        '<span class="pick-desc">' + esc(label(r)) + '</span>' +
        '<span class="pick-rate">' + r.rate + '%</span></button>';
      li.querySelector('button').addEventListener('click', function () { pick(r); });
      list.appendChild(li);
    });
    if (!term && !showAll && hits.length > shown) {
      var more = document.createElement('li');
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'showall';
      b.textContent = fmt(t.show_all || 'Show all {n}', { n: hits.length });
      b.addEventListener('click', function () { showAll = true; drawList(); });
      more.appendChild(b); list.appendChild(more);
    }
    status.textContent = term
      ? fmt(t.matches || '{n} matching lines', { n: hits.length })
      : fmt(t.count, { n: ROWS.length });
    status.setAttribute('data-state', term ? 'ok' : '');
  }

  function pick(r) {
    selected = r;
    rateBox.hidden = false;
    document.getElementById('cc-r-code').textContent = r.code;
    document.getElementById('cc-r-desc').textContent = label(r);
    document.getElementById('cc-r-rate').textContent = r.rate + '%';
    document.getElementById('cc-r-eff').textContent = r.eff;
    document.getElementById('cc-r-seen').textContent = '2026-12-12';
    document.getElementById('cc-r-links').innerHTML =
      '<a class="textlink" href="' + tariffUrl(r) + '" rel="noopener">' +
      (LANG === 'ar' ? 'خدمة التعريفة على customs.gov.eg'
        : LANG === 'es' ? 'El servicio arancelario en customs.gov.eg'
        : LANG === 'de' ? 'Der Tarifdienst auf customs.gov.eg'
        : LANG === 'fr' ? 'Le service tarifaire sur customs.gov.eg'
        : LANG === 'ru' ? 'Тарифная служба на customs.gov.eg'
        : LANG === 'hi' ? 'customs.gov.eg पर टैरिफ़ सेवा'
        : LANG === 'zh-hans' ? 'customs.gov.eg 上的税率服务'
        : 'The tariff service on customs.gov.eg') + ' ↗</a> · ' +
      '<a class="textlink" href="' + gazetteUrl(r) + '" rel="noopener">' +
      (LANG === 'ar' ? 'الجريدة الرسمية، صفحة ' + r.page
        : LANG === 'es' ? 'Boletín oficial, página ' + r.page
        : LANG === 'de' ? 'Amtsblatt, Seite ' + r.page
        : LANG === 'fr' ? 'Journal officiel, page ' + r.page
        : LANG === 'ru' ? 'Вестник, страница ' + r.page
        : LANG === 'hi' ? 'राजपत्र, पृष्ठ ' + r.page
        : LANG === 'zh-hans' ? '公报，第 ' + r.page + ' 页'
        : 'Official gazette, page ' + r.page) + ' ↗</a>' +
      '<br><span class="mono" style="font-size:11.5px;color:var(--muted)">' + (r.year === 2022
        ? (LANG === 'ar' ? 'جريدة ٢٠٢٢ — راجع التعريفة السارية'
           : LANG === 'es' ? 'Boletín de 2022: comprueba el arancel vigente'
           : LANG === 'de' ? 'Amtsblatt 2022: prüfen Sie den geltenden Tarif'
           : LANG === 'fr' ? 'Journal officiel 2022 : vérifiez le tarif en vigueur'
           : LANG === 'ru' ? 'Вестник 2022 года: проверьте действующий тариф'
           : LANG === 'hi' ? '2022 का राजपत्र: लागू दर जाँचें'
           : LANG === 'zh-hans' ? '2022 年公报：请核对现行税率'
           : '2022 gazette — check the current tariff')
        : (LANG === 'ar' ? 'جريدة ٢٠٢٣' : LANG === 'es' ? 'Boletín de 2023'
           : LANG === 'de' ? 'Amtsblatt 2023' : LANG === 'fr' ? 'Journal officiel 2023'
           : LANG === 'ru' ? 'Вестник 2023 года' : LANG === 'hi' ? '2023 का राजपत्र'
           : LANG === 'zh-hans' ? '2023 年公报' : '2023 gazette')) + '</span>';
    actions.hidden = false;
    status.textContent = fmt(t.picked, { code: r.code });
    status.setAttribute('data-state', 'ok');
    search.value = r.code;
    drawList();
    paintValue();
  }

  function paintValue() {
    var a = num(inv), b = num(frt), c = num(ins);
    if (!a && !b && !c) { valueBox.hidden = true; return; }
    valueBox.hidden = false;
    document.getElementById('cc-v-inv').textContent = money(a);
    document.getElementById('cc-v-frt').textContent = money(b);
    document.getElementById('cc-v-ins').textContent = money(c);
    document.getElementById('cc-v-cif').textContent = money(a + b + c);
    document.getElementById('cc-formula').textContent = a ? fmt(t.cif, { v: money(a + b + c) }) : t.partial;
  }

  function paintMissing() {
    var open = 0;
    Array.prototype.forEach.call(missing.querySelectorAll('input'), function (b) { if (!b.checked) open++; });
    mcount.textContent = open ? fmt(t.missing, { n: open }) : t.allset;
  }

  function sheetTotalNow() {
    var total = sheet.reduce(function (a, r) { return a + (Number(r.cif) || 0); }, 0);
    sheetTotal.textContent = money(total);
    sheetCount.textContent = String(sheet.length);
  }
  function sheetRows() {
    sheetList.innerHTML = '';
    sheetBox.hidden = !sheet.length;
    sheet.forEach(function (row, i) {
      var li = document.createElement('li');
      li.innerHTML = '<div class="sline"><span class="mono">' + esc(row.code) + '</span>' +
        '<span class="srate">' + row.rate + '%</span>' +
        '<input class="sval" type="number" inputmode="decimal" min="0" step="0.01" value="' + Number(row.cif || 0).toFixed(2) +
        '" aria-label="' + esc(L('s_cif', 'Customs value')) + '"></div>' +
        '<div class="sdesc">' + esc(LANG === 'ar' ? row.ar : row.en) + '</div>';
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'btn ghost small'; b.textContent = L('remove', 'Remove');
      b.addEventListener('click', function () {
        sheet = JSON.parse(localStorage.getItem(SHEET) || '[]'); sheet.splice(i, 1); saveSheet(); sheetRows();
        status.textContent = L('removed', 'Line removed.'); status.setAttribute('data-state', '');
      });
      li.appendChild(b);
      sheetList.appendChild(li);
      var field = li.querySelector('input.sval');
      if (field) field.addEventListener('input', function () {
        var v = Number(field.value);
        sheet[i].cif = isFinite(v) && v > 0 ? v : 0;
        saveSheet(); sheetTotalNow();
      });
    });
    sheetTotalNow();
  }
  function sheetCsv() {
    var rows = [['code', 'description', 'published_rate_percent', 'customs_value_egp', 'gazette_year', 'gazette_page', 'effective_from']];
    sheet.forEach(function (row) {
      rows.push([row.code, row.en, String(row.rate), row.cif.toFixed(2), String(row.year), String(row.page), row.eff]);
    });
    var total = sheet.reduce(function (a, r) { return a + r.cif; }, 0);
    rows.push(['', 'TOTAL customs value (duty not calculated)', '', total.toFixed(2), '', '', '']);
    return rows.map(function (r) {
      return r.map(function (c) { return '"' + String(c).replace(/"/g, '""') + '"'; }).join(',');
    }).join('\r\n') + '\r\n';
  }
  function worksheet() {
    var a = num(inv), b = num(frt), c = num(ins);
    var lines = ['Atlas Workbench · Customs Compass worksheet · ' + new Date().toISOString().slice(0, 10), ''];
    if (selected) {
      lines.push('Commodity code: ' + selected.code + ' — ' + label(selected));
      lines.push('Published ordinary import rate: ' + selected.rate + '%');
      lines.push('Gazette: ' + selected.year + ', page ' + selected.page + ', effective ' + selected.eff);
      lines.push('Rate read on: 2026-12-12');
      lines.push('Tariff record: ' + tariffUrl(selected));
      lines.push('Gazette page: ' + gazetteUrl(selected));
    } else {
      lines.push('Commodity code: not selected');
    }
    lines.push('');
    lines.push('Invoice: ' + money(a) + ' EGP');
    lines.push('Freight: ' + money(b) + ' EGP');
    lines.push('Insurance: ' + money(c) + ' EGP');
    lines.push('Customs value (invoice + freight + insurance): ' + money(a + b + c) + ' EGP');
    lines.push('');
    lines.push('The duty amount is not calculated here. It depends on the declaration and the assessment.');
    lines.push('This is not a classification opinion and not affiliated with any authority.');
    lines.push('');
    lines.push('Still needed for a declaration:');
    Array.prototype.forEach.call(missing.querySelectorAll('input'), function (box) {
      lines.push((box.checked ? '  [x] ' : '  [ ] ') + box.parentNode.textContent.trim());
    });
    return lines.join('\n');
  }

  if (addBtn) addBtn.addEventListener('click', function () {
    if (sheetBox) sheetBox.open = true;
    if (!selected) { status.textContent = L('pick', 'Choose a code to read its published rate.'); status.setAttribute('data-state', 'error'); return; }
    var cif = num(inv) + num(frt) + num(ins);
    sheet = (function () { try { var v = JSON.parse(localStorage.getItem(SHEET) || '[]'); return Array.isArray(v) ? v : []; } catch (e) { return []; } })();
    sheet.push({ code: selected.code, en: selected.en, ar: selected.ar, rate: selected.rate,
                 year: selected.year, page: selected.page, eff: selected.eff, cif: cif });
    saveSheet(); sheetRows();
    status.textContent = L('added', 'Line added to the worksheet.'); status.setAttribute('data-state', 'ok');
  });
  if (csvBtn) csvBtn.addEventListener('click', function () {
    var blob = new Blob(['\ufeff' + sheetCsv()], { type: 'text/csv;charset=utf-8' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = L('csvname', 'atlas-tariff-worksheet.csv');
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
    status.textContent = L('csvdone', 'Worksheet downloaded as CSV.'); status.setAttribute('data-state', 'ok');
  });
  if (clearBtn) clearBtn.addEventListener('click', function () {
    sheet = []; saveSheet(); sheetRows();
    status.textContent = L('removed', 'Worksheet cleared.'); status.setAttribute('data-state', '');
  });
  search.addEventListener('input', drawList);
  [inv, frt, ins].forEach(function (el) { el.addEventListener('input', paintValue); });
  missing.addEventListener('change', paintMissing);
  if (download) download.addEventListener('click', function () {
    var blob = new Blob([worksheet()], { type: 'text/plain;charset=utf-8' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = t.downloadname || 'worksheet.txt';
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
    status.textContent = t.download; status.setAttribute('data-state', 'ok');
  });
  drawList(); paintValue(); paintMissing(); sheetRows();
})();
