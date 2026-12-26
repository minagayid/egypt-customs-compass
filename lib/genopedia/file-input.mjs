// A sequence or a variant file, read in the page.
//
// Two formats a person actually has on disk: FASTA (a header line, then the
// sequence) and VCF (a #CHROM header, then one variant per line). The reading is
// here, without a DOM, so it can be tested on its own and driven through the
// page's own wiring.
//
// What it refuses, it refuses with the reason. A file that is not one of these
// two is not guessed at: a variant file read as a sequence would be a wrong
// answer that looks like a right one.
//
// What it does not do: a VCF's genomic positions are counted and classified, not
// mapped onto a protein record. That mapping needs a transcript and a translation
// model, and this page does not pretend to have one.

const IUPAC_DNA = /^[ACGTUNRYKMSWBDHV]*$/i;
const IUPAC_PROTEIN = /^[ACDEFGHIKLMNPQRSTVWYOUXBZJ*]*$/i;

const COPY = {
  en: {
    pick: 'Choose a FASTA or VCF file', local: 'Read in your browser. Nothing is uploaded.',
    notAFile: 'That file is empty or could not be read as text.',
    notFasta: 'That is not a FASTA file: it has no line starting with ">".',
    fastaEmpty: 'The FASTA record has no sequence under its header.',
    fastaBad: 'Line {line}: the FASTA sequence has characters that are not nucleotides or amino acids.',
    fastaIgnored: 'Read the first record. {n} more record(s) in the file were not used.',
    vcfNoHeader: 'That is not a VCF file: it has no line starting with "#CHROM".',
    vcfEmpty: 'The VCF header is there but the file has no variants.',
    vcfBad: 'Line {line} has an invalid VCF column count or empty field.',
    vcfReport: '{alleles} at {positions} on {chromosomes}: {snv} single-base, {indel} insertion or deletion, {other} other.',
    vcfLimit: 'Positions are counted, not mapped onto the protein record: that needs a transcript and a translation model, and this page does not have one.',
    fastaLoaded: 'Read {n} characters from {name}.',
    unknownType: 'Unrecognized file type. Use a .fasta, .fa, .fna or .vcf file.',
    saved: 'Saved {name}.',
    fastaHeader: 'Line {line}: a FASTA header is empty. Every record needs a name after ">".',
    fastaRecords: 'Read {n} records from {name}. Record {k} is analysed; choose another below.',
    fastaBounded: 'Read the first {n} records. The file holds more, and those were not read.',
    vcfBadHeader: 'The VCF has an invalid or duplicate #CHROM header.',
    vcfMnvDetail: 'Of the other alleles, {mnv} are multi-base substitutions.',
    vcfNoAltDetail: 'Rows with no alternate allele: {n}.',
    vcfPreamble: 'Line {line} comes before the #CHROM header, so the file is not a readable VCF.',
    vcfBadChrom: 'Line {line} of the VCF has no chromosome name.',
    vcfBadPos: 'Line {line} of the VCF has a position that is not a whole number from 1 upward.',
    vcfBadRef: 'Line {line} of the VCF has a reference allele that is not a base sequence.',
    vcfBadAlt: 'Line {line} of the VCF has an alternate allele this page cannot read.',
    vcfBounded: 'Counted the first {lines} variant lines. The file is longer, and the rest were not read.',
    gzipUnsupported: 'That file is compressed and this browser has no decompressor, so nothing was read.',
    gzipBad: 'That compressed file could not be decompressed, so nothing was read.',
    tooLarge: 'The file exceeds this page’s 5 MB input limit, including decompressed files. Nothing was read.',
    fastaLimit: 'The FASTA exceeds 200,000 residues in one record or 2,000,000 total. No partial record is returned.',
  },
  ar: {
    pick: 'اختار ملف FASTA أو VCF', local: 'بيتقرا في المتصفح. مفيش حاجة بتترفع.',
    notAFile: 'الملف فاضي أو ما اتقراش كنص.',
    notFasta: 'ده مش ملف FASTA: مفيش سطر بيبدأ بـ ">".',
    fastaEmpty: 'سجل FASTA مفيش تحته تسلسل.',
    fastaBad: 'السطر {line}: التسلسل فيه حروف مش نيوكليوتيدات ولا أحماض أمينية.',
    fastaIgnored: 'اتقرا أول سجل. فيه {n} سجل تاني في الملف ما اتستعملوش.',
    vcfNoHeader: 'ده مش ملف VCF: مفيش سطر بيبدأ بـ "#CHROM".',
    vcfEmpty: 'الترويسة موجودة بس مفيش متغيرات في الملف.',
    vcfBad: 'السطر {line} فيه عدد أعمدة غير مطابق للترويسة أو خانة فارغة.',
    vcfReport: '{alleles} في {positions} على {chromosomes}: {snv} قاعدة واحدة، {indel} إضافة أو حذف، {other} غير ذلك.',
    vcfLimit: 'المواضع بتتعد وتتصنف، مش بتترجم على سجل البروتين: ده محتاج نسخة ونموذج ترجمة، والصفحة دي مش عندها.',
    fastaLoaded: 'عدد الأحرف المقروءة من {name}: {n}.',
    unknownType: 'نوع الملف مش معروف. استخدم ملف .fasta أو .fa أو .fna أو .vcf.',
    saved: 'اتحفظ {name}.',
    fastaHeader: 'السطر {line}: عنوان FASTA فاضي. كل سجل لازم يكون له اسم بعد ">".',
    fastaRecords: 'اتقرا {n} سجل من {name}. بيتحلل السجل {k}، واختار غيره تحت.',
    fastaBounded: 'اتقرا أول {n} سجل. الملف فيه أكتر، والباقي ما اتقراش.',
    vcfBadHeader: 'ترويسة #CHROM في الـVCF غير صحيحة أو مكررة.',
    vcfMnvDetail: 'من الأليلات الأخرى، {mnv} استبدال أكتر من قاعدة.',
    vcfNoAltDetail: 'صفوف بدون أليل بديل: {n}.',
    vcfPreamble: 'السطر {line} جاي قبل ترويسة #CHROM، فالملف مش VCF مقروء.',
    vcfBadChrom: 'السطر {line} في الـVCF مفيش فيه اسم كروموسوم.',
    vcfBadPos: 'السطر {line} في الـVCF موضعه مش رقم صحيح من 1 وطالع.',
    vcfBadRef: 'السطر {line} في الـVCF أليل المرجع فيه مش تسلسل قواعد.',
    vcfBadAlt: 'السطر {line} في الـVCF فيه أليل بديل الصفحة دي ما تعرفش تقراه.',
    vcfBounded: 'اتعد أول {lines} سطر متغيرات. الملف أطول، والباقي ما اتقراش.',
    gzipUnsupported: 'الملف مضغوط والمتصفح ده مفيش فيه فك ضغط، فما اتقراش حاجة.',
    gzipBad: 'الملف المضغوط ما اتفكش، فما اتقراش حاجة.',
    tooLarge: 'الملف أكبر من سقف 5 ميغابايت للقراءة هنا، سواء قبل أو بعد الفك. ما اتقراش حاجة.',
    fastaLimit: 'ملف FASTA تجاوز 200,000 حرف في سجل واحد أو 2,000,000 في الإجمالي. مش هنرجع سجل ناقص.',
  },
  fr: {
    pick: 'Choisir un fichier FASTA ou VCF', local: 'Lu dans votre navigateur. Rien n’est envoyé.',
    notAFile: 'Ce fichier est vide ou illisible comme texte.',
    notFasta: 'Ce n’est pas un fichier FASTA : aucune ligne ne commence par « > ».',
    fastaEmpty: 'L’enregistrement FASTA n’a pas de séquence sous son en-tête.',
    fastaBad: 'Ligne {line} : la séquence contient des caractères qui ne sont ni des nucléotides ni des acides aminés.',
    fastaIgnored: 'Premier enregistrement lu. {n} autre(s) enregistrement(s) du fichier n’ont pas servi.',
    vcfNoHeader: 'Ce n’est pas un fichier VCF : aucune ligne ne commence par « #CHROM ».',
    vcfEmpty: 'L’en-tête VCF est là mais le fichier ne contient aucune variante.',
    vcfBad: 'La ligne {line} a un nombre de colonnes incorrect ou un champ vide.',
    vcfReport: '{alleles} à {positions} sur {chromosomes} : {snv} substitution, {indel} insertion ou délétion, {other} autre.',
    vcfLimit: 'Les positions sont comptées, pas reportées sur la fiche protéique : cela demande un transcrit et un modèle de traduction, que cette page n’a pas.',
    fastaLoaded: '{n} caractères lus dans {name}.',
    unknownType: 'Type de fichier inconnu. Utilisez un fichier .fasta, .fa, .fna ou .vcf.',
    saved: '{name} enregistré.',
    fastaHeader: 'Ligne {line} : un en-tête FASTA est vide. Chaque enregistrement a besoin d’un nom après « > ».',
    fastaRecords: '{n} enregistrements lus dans {name}. L’enregistrement {k} est analysé ; choisissez-en un autre ci-dessous.',
    fastaBounded: 'Les {n} premiers enregistrements ont été lus. Le fichier en contient plus, non lus.',
    vcfBadHeader: 'L’en-tête #CHROM du VCF est invalide ou répété.',
    vcfMnvDetail: 'Parmi les autres allèles, {mnv} sont des substitutions multibases.',
    vcfNoAltDetail: 'Lignes sans allèle alternatif : {n}.',
    vcfPreamble: 'La ligne {line} précède l’en-tête #CHROM : le fichier n’est pas un VCF lisible.',
    vcfBadChrom: 'La ligne {line} du VCF n’a pas de nom de chromosome.',
    vcfBadPos: 'La ligne {line} du VCF a une position qui n’est pas un entier à partir de 1.',
    vcfBadRef: 'La ligne {line} du VCF a un allèle de référence qui n’est pas une séquence de bases.',
    vcfBadAlt: 'La ligne {line} du VCF a un allèle alternatif que cette page ne sait pas lire.',
    vcfBounded: 'Les {lines} premières lignes de variants ont été comptées. Le fichier est plus long, non lu au-delà.',
    gzipUnsupported: 'Ce fichier est compressé et ce navigateur n’a pas de décompresseur : rien n’a été lu.',
    gzipBad: 'Ce fichier compressé n’a pas pu être décompressé : rien n’a été lu.',
    tooLarge: 'Ce fichier dépasse la limite de 5 Mo, y compris après décompression. Rien n’a été lu.',
    fastaLimit: 'Le FASTA dépasse 200 000 résidus par séquence ou 2 000 000 au total. Aucune séquence partielle n’est renvoyée.',
  },
  es: {
    pick: 'Elegir un archivo FASTA o VCF', local: 'Se lee en tu navegador. No se sube nada.',
    notAFile: 'Ese archivo está vacío o no se pudo leer como texto.',
    notFasta: 'No es un archivo FASTA: ninguna línea empieza por ">".',
    fastaEmpty: 'El registro FASTA no tiene secuencia bajo su cabecera.',
    fastaBad: 'Línea {line}: la secuencia tiene caracteres que no son nucleótidos ni aminoácidos.',
    fastaIgnored: 'Se leyó el primer registro. {n} registro(s) más del archivo no se usaron.',
    vcfNoHeader: 'No es un archivo VCF: ninguna línea empieza por "#CHROM".',
    vcfEmpty: 'La cabecera VCF está, pero el archivo no tiene variantes.',
    vcfBad: 'La línea {line} tiene un número de columnas incorrecto o un campo vacío.',
    vcfReport: '{alleles} en {positions} de {chromosomes}: {snv} de una base, {indel} inserción o deleción, {other} otras.',
    vcfLimit: 'Las posiciones se cuentan, no se llevan al registro de la proteína: eso necesita un transcrito y un modelo de traducción, y esta página no los tiene.',
    fastaLoaded: 'Se leyeron {n} caracteres de {name}.',
    unknownType: 'Tipo de archivo desconocido. Usa un archivo .fasta, .fa, .fna o .vcf.',
    saved: '{name} guardado.',
    fastaHeader: 'Línea {line}: una cabecera FASTA está vacía. Cada registro necesita un nombre tras ">".',
    fastaRecords: 'Se leyeron {n} registros de {name}. Se analiza el registro {k}; elige otro abajo.',
    fastaBounded: 'Se leyeron los primeros {n} registros. El archivo tiene más y no se leyeron.',
    vcfBadHeader: 'La cabecera #CHROM del VCF es inválida o está duplicada.',
    vcfMnvDetail: 'De los otros alelos, {mnv} son sustituciones multibase.',
    vcfNoAltDetail: 'Filas sin alelo alternativo: {n}.',
    vcfPreamble: 'La línea {line} va antes de la cabecera #CHROM, así que el archivo no es un VCF legible.',
    vcfBadChrom: 'La línea {line} del VCF no tiene nombre de cromosoma.',
    vcfBadPos: 'La línea {line} del VCF tiene una posición que no es un entero desde 1.',
    vcfBadRef: 'La línea {line} del VCF tiene un alelo de referencia que no es una secuencia de bases.',
    vcfBadAlt: 'La línea {line} del VCF tiene un alelo alternativo que esta página no sabe leer.',
    vcfBounded: 'Se contaron las primeras {lines} líneas de variantes. El archivo es más largo y el resto no se leyó.',
    gzipUnsupported: 'Ese archivo está comprimido y este navegador no tiene descompresor, así que no se leyó nada.',
    gzipBad: 'Ese archivo comprimido no se pudo descomprimir, así que no se leyó nada.',
    tooLarge: 'El archivo supera el límite de 5 MB, incluso descomprimido. No se leyó nada.',
    fastaLimit: 'El FASTA supera 200 000 residuos por registro o 2 000 000 en total. No se devuelve un registro parcial.',
  },
  de: {
    pick: 'FASTA- oder VCF-Datei wählen', local: 'Wird im Browser gelesen. Nichts wird hochgeladen.',
    notAFile: 'Diese Datei ist leer oder nicht als Text lesbar.',
    notFasta: 'Das ist keine FASTA-Datei: keine Zeile beginnt mit ">".',
    fastaEmpty: 'Der FASTA-Eintrag hat keine Sequenz unter seiner Kopfzeile.',
    fastaBad: 'Zeile {line}: Die Sequenz enthält Zeichen, die weder Nukleotide noch Aminosäuren sind.',
    fastaIgnored: 'Der erste Eintrag wurde gelesen. {n} weitere Einträge der Datei wurden nicht verwendet.',
    vcfNoHeader: 'Das ist keine VCF-Datei: keine Zeile beginnt mit "#CHROM".',
    vcfEmpty: 'Der VCF-Kopf ist da, aber die Datei enthält keine Varianten.',
    vcfBad: 'Zeile {line} hat eine falsche Spaltenzahl oder ein leeres Feld.',
    vcfReport: '{alleles} an {positions} auf {chromosomes}: {snv} Einzelbasen, {indel} Insertion oder Deletion, {other} andere.',
    vcfLimit: 'Positionen werden gezählt, nicht auf den Proteineintrag übertragen: dafür braucht es ein Transkript und ein Translationsmodell, die diese Seite nicht hat.',
    fastaLoaded: '{n} Zeichen aus {name} gelesen.',
    unknownType: 'Unbekannter Dateityp. Verwenden Sie .fasta, .fa, .fna oder .vcf.',
    saved: '{name} gespeichert.',
    fastaHeader: 'Zeile {line}: Eine FASTA-Kopfzeile ist leer. Jeder Eintrag braucht einen Namen nach ">".',
    fastaRecords: '{n} Einträge aus {name} gelesen. Analysiert wird Eintrag {k}; wählen Sie unten einen anderen.',
    fastaBounded: 'Die ersten {n} Einträge wurden gelesen. Die Datei enthält mehr, diese wurden nicht gelesen.',
    vcfBadHeader: 'Die #CHROM-Kopfzeile der VCF ist ungültig oder doppelt.',
    vcfMnvDetail: 'Von den anderen Allelen sind {mnv} Mehrbasensubstitutionen.',
    vcfNoAltDetail: 'Zeilen ohne alternatives Allel: {n}.',
    vcfPreamble: 'Zeile {line} steht vor der #CHROM-Kopfzeile; die Datei ist keine lesbare VCF.',
    vcfBadChrom: 'Zeile {line} der VCF hat keinen Chromosomnamen.',
    vcfBadPos: 'Zeile {line} der VCF hat eine Position, die keine ganze Zahl ab 1 ist.',
    vcfBadRef: 'Zeile {line} der VCF hat ein Referenzallel, das keine Basenfolge ist.',
    vcfBadAlt: 'Zeile {line} der VCF hat ein alternatives Allel, das diese Seite nicht lesen kann.',
    vcfBounded: 'Die ersten {lines} Variantenzeilen wurden gezählt. Die Datei ist länger, der Rest wurde nicht gelesen.',
    gzipUnsupported: 'Diese Datei ist komprimiert und dieser Browser hat keinen Entpacker; nichts wurde gelesen.',
    gzipBad: 'Diese komprimierte Datei ließ sich nicht entpacken; nichts wurde gelesen.',
    tooLarge: 'Die Datei überschreitet das 5-MB-Limit, auch nach dem Entpacken. Nichts wurde gelesen.',
    fastaLimit: 'Die FASTA überschreitet 200.000 Reste pro Eintrag oder 2.000.000 insgesamt. Kein unvollständiger Eintrag wird ausgegeben.',
  },
  ru: {
    pick: 'Выбрать файл FASTA или VCF', local: 'Читается в браузере. Ничего не отправляется.',
    notAFile: 'Файл пуст или не читается как текст.',
    notFasta: 'Это не FASTA: ни одна строка не начинается с ">".',
    fastaEmpty: 'У записи FASTA нет последовательности под заголовком.',
    fastaBad: 'Строка {line}: в последовательности есть символы, не являющиеся нуклеотидами или аминокислотами.',
    fastaIgnored: 'Прочитана первая запись. Ещё {n} записей файла не использованы.',
    vcfNoHeader: 'Это не VCF: ни одна строка не начинается с "#CHROM".',
    vcfEmpty: 'Заголовок VCF есть, но вариантов в файле нет.',
    vcfBad: 'Строка {line} содержит неверное число столбцов или пустое поле.',
    vcfReport: '{alleles} в {positions} на {chromosomes}: {snv} однонуклеотидных, {indel} вставок или делеций, {other} прочих.',
    vcfLimit: 'Позиции считаются, но не переносятся на запись белка: для этого нужны транскрипт и модель трансляции, которых здесь нет.',
    fastaLoaded: 'Прочитано {n} символов из {name}.',
    unknownType: 'Неизвестный тип файла. Используйте .fasta, .fa, .fna или .vcf.',
    saved: '{name} сохранён.',
    fastaHeader: 'Строка {line}: заголовок FASTA пуст. Каждой записи нужно имя после ">".',
    fastaRecords: 'Прочитано записей: {n} из {name}. Анализируется запись {k}; другую можно выбрать ниже.',
    fastaBounded: 'Прочитаны первые {n} записей. В файле есть ещё, они не прочитаны.',
    vcfBadHeader: 'Заголовок #CHROM в VCF неверный или повторяется.',
    vcfMnvDetail: 'Среди прочих аллелей {mnv} многоосновных замен.',
    vcfNoAltDetail: 'Строк без альтернативного аллеля: {n}.',
    vcfPreamble: 'Строка {line} стоит до заголовка #CHROM, поэтому файл не читается как VCF.',
    vcfBadChrom: 'В строке {line} VCF нет названия хромосомы.',
    vcfBadPos: 'В строке {line} VCF позиция не целое число от 1.',
    vcfBadRef: 'В строке {line} VCF референсный аллель не является последовательностью оснований.',
    vcfBadAlt: 'В строке {line} VCF альтернативный аллель эта страница прочитать не может.',
    vcfBounded: 'Посчитаны первые {lines} строк вариантов. Файл длиннее, остальное не прочитано.',
    gzipUnsupported: 'Файл сжат, а в этом браузере нет распаковщика, поэтому ничего не прочитано.',
    gzipBad: 'Сжатый файл не удалось распаковать, поэтому ничего не прочитано.',
    tooLarge: 'Файл превышает лимит 5 МБ, в том числе после распаковки. Ничего не прочитано.',
    fastaLimit: 'FASTA превышает 200 000 остатков на запись или 2 000 000 всего. Неполные записи не возвращаются.',
  },
  hi: {
    pick: 'FASTA या VCF फ़ाइल चुनें', local: 'ब्राउज़र में पढ़ा जाता है। कुछ अपलोड नहीं होता।',
    notAFile: 'वह फ़ाइल खाली है या पाठ के रूप में नहीं पढ़ी जा सकी।',
    notFasta: 'यह FASTA फ़ाइल नहीं है: कोई पंक्ति ">" से शुरू नहीं होती।',
    fastaEmpty: 'FASTA रिकॉर्ड के शीर्षक के नीचे कोई अनुक्रम नहीं है।',
    fastaBad: 'पंक्ति {line}: अनुक्रम में ऐसे अक्षर हैं जो न्यूक्लियोटाइड या अमीनो अम्ल नहीं हैं।',
    fastaIgnored: 'पहला रिकॉर्ड पढ़ा गया। फ़ाइल के {n} अन्य रिकॉर्ड उपयोग नहीं हुए।',
    vcfNoHeader: 'यह VCF फ़ाइल नहीं है: कोई पंक्ति "#CHROM" से शुरू नहीं होती।',
    vcfEmpty: 'VCF शीर्षक है, पर फ़ाइल में कोई वेरिएंट नहीं है।',
    vcfBad: 'पंक्ति {line} में स्तंभों की संख्या गलत है या कोई फ़ील्ड खाली है।',
    vcfReport: '{chromosomes} पर {positions} में {alleles}: {snv} एकल-आधार, {indel} इन्सर्शन या डिलीशन, {other} अन्य।',
    vcfLimit: 'स्थितियाँ गिनी जाती हैं, प्रोटीन रिकॉर्ड पर मैप नहीं की जातीं: उसके लिए ट्रांसक्रिप्ट और ट्रांसलेशन मॉडल चाहिए, जो इस पेज के पास नहीं है।',
    fastaLoaded: '{name} से {n} अक्षर पढ़े गए।',
    unknownType: 'अज्ञात फ़ाइल प्रकार। .fasta, .fa, .fna या .vcf फ़ाइल दें।',
    saved: '{name} सहेजा गया।',
    fastaHeader: 'पंक्ति {line}: FASTA शीर्षक खाली है। हर रिकॉर्ड को ">" के बाद नाम चाहिए।',
    fastaRecords: '{name} से {n} रिकॉर्ड पढ़े गए। रिकॉर्ड {k} का विश्लेषण हो रहा है; नीचे से दूसरा चुनें।',
    fastaBounded: 'पहले {n} रिकॉर्ड पढ़े गए। फ़ाइल में और हैं, वे नहीं पढ़े गए।',
    vcfBadHeader: 'VCF का #CHROM शीर्षक अमान्य या दोहराया गया है।',
    vcfMnvDetail: 'अन्य ऐलील में {mnv} बहु-आधार प्रतिस्थापन हैं।',
    vcfNoAltDetail: 'वैकल्पिक ऐलील के बिना पंक्तियाँ: {n}।',
    vcfPreamble: 'पंक्ति {line} #CHROM शीर्षक से पहले है, इसलिए फ़ाइल पठनीय VCF नहीं है।',
    vcfBadChrom: 'VCF की पंक्ति {line} में क्रोमोसोम नाम नहीं है।',
    vcfBadPos: 'VCF की पंक्ति {line} में स्थिति 1 से शुरू होने वाला पूर्णांक नहीं है।',
    vcfBadRef: 'VCF की पंक्ति {line} में संदर्भ ऐलील क्षारक अनुक्रम नहीं है।',
    vcfBadAlt: 'VCF की पंक्ति {line} में वैकल्पिक ऐलील है जिसे यह पेज नहीं पढ़ सकता।',
    vcfBounded: 'पहली {lines} वेरिएंट पंक्तियाँ गिनी गईं। फ़ाइल लंबी है, बाकी नहीं पढ़ी गईं।',
    gzipUnsupported: 'वह फ़ाइल संपीड़ित है और इस ब्राउज़र में डीकंप्रेसर नहीं है, इसलिए कुछ नहीं पढ़ा गया।',
    gzipBad: 'वह संपीड़ित फ़ाइल खुल नहीं सकी, इसलिए कुछ नहीं पढ़ा गया।',
    tooLarge: 'फ़ाइल 5 MB सीमा से अधिक है, जिसमें विघटित आकार भी शामिल है। कुछ नहीं पढ़ा गया।',
    fastaLimit: 'FASTA में एक रिकॉर्ड में 200,000 या कुल 2,000,000 से अधिक वर्ण हैं। अधूरा रिकॉर्ड नहीं लौटाया जाएगा।',
  },
  'zh-hans': {
    pick: '选择 FASTA 或 VCF 文件', local: '在浏览器中读取，不上传。',
    notAFile: '该文件为空或无法作为文本读取。',
    notFasta: '这不是 FASTA 文件：没有以 ">" 开头的行。',
    fastaEmpty: 'FASTA 记录的标题下没有序列。',
    fastaBad: '第 {line} 行：序列含有既非核苷酸也非氨基酸的字符。',
    fastaIgnored: '已读取第一条记录，文件中另有 {n} 条未使用。',
    vcfNoHeader: '这不是 VCF 文件：没有以 "#CHROM" 开头的行。',
    vcfEmpty: 'VCF 表头存在，但文件里没有变异。',
    vcfBad: 'VCF 第 {line} 行列数错误或存在空字段。',
    vcfReport: '{chromosomes}上{positions}共有{alleles}：{snv} 个单碱基、{indel} 个插入或缺失、{other} 个其他。',
    vcfLimit: '位置只做统计，不映射到蛋白记录：那需要转录本和翻译模型，本页没有。',
    fastaLoaded: '已从 {name} 读取 {n} 个字符。',
    unknownType: '无法识别的文件类型。请使用 .fasta、.fa、.fna 或 .vcf 文件。',
    saved: '已保存 {name}。',
    fastaHeader: '第 {line} 行：有一条 FASTA 标题为空。每条记录都需要 ">" 后带名称。',
    fastaRecords: '已从 {name} 读取 {n} 条记录，正在分析第 {k} 条；可在下方选择其他记录。',
    fastaBounded: '已读取前 {n} 条记录。文件中还有更多，未读取。',
    vcfBadHeader: 'VCF 的 #CHROM 表头无效或重复。',
    vcfMnvDetail: '其他等位基因中，{mnv} 个为多碱基替换。',
    vcfNoAltDetail: '无替代等位基因的记录：{n}。',
    vcfPreamble: '第 {line} 行位于 #CHROM 表头之前，因此该文件不是可读的 VCF。',
    vcfBadChrom: '该 VCF 第 {line} 行没有染色体名称。',
    vcfBadPos: '该 VCF 第 {line} 行的位置不是从 1 开始的整数。',
    vcfBadRef: '该 VCF 第 {line} 行的参考等位基因不是碱基序列。',
    vcfBadAlt: '该 VCF 第 {line} 行含有本页无法读取的替代等位基因。',
    vcfBounded: '已统计前 {lines} 行变异。文件更长，其余未读取。',
    gzipUnsupported: '该文件已压缩，而此浏览器没有解压器，因此未读取任何内容。',
    gzipBad: '该压缩文件无法解压，因此未读取任何内容。',
    tooLarge: '文件超过 5 MB 的读取上限（包括解压后大小）。未读取任何内容。',
    fastaLimit: 'FASTA 单条记录超过 200,000 个残基或总计超过 2,000,000 个残基，不返回不完整记录。',
  },
};

export function fileCopy(lang, key, params = {}) {
  const table = COPY[lang] || COPY.en;
  let text = table[key] == null ? COPY.en[key] : table[key];
  if (text == null) return '';
  for (const [name, value] of Object.entries(params)) text = text.split(`{${name}}`).join(String(value));
  return text;
}

/* A number has to agree with the word after it, and English is not the only
   language on this page: Arabic and Russian each need more than two forms, and
   Chinese needs one. Intl.PluralRules picks the category; the forms below are the
   words for each category in each language. "1 positions" and "chromosome(s)" are
   both this defect: one is a plural that cannot agree, the other is a hedge where
   the page does know the number. */
const COUNT_FORMS = {
  en: {
    allele: { one: '{n} alternate allele', other: '{n} alternate alleles' },
    position: { one: '{n} position', other: '{n} positions' },
    chromosome: { one: '{n} chromosome', other: '{n} chromosomes' },
  },
  ar: {
    allele: { one: 'أليل بديل واحد', two: 'أليلان بديلان', few: '{n} أليلات بديلة', other: '{n} أليلًا بديلًا' },
    position: { one: 'موضع واحد', two: 'موضعان', few: '{n} مواضع', other: '{n} موضعًا' },
    chromosome: { one: 'كروموسوم واحد', two: 'كروموسومان', few: '{n} كروموسومات', other: '{n} كروموسومًا' },
  },
  fr: {
    allele: { one: '{n} allèle alternatif', other: '{n} allèles alternatifs' },
    position: { one: '{n} position', other: '{n} positions' },
    chromosome: { one: '{n} chromosome', other: '{n} chromosomes' },
  },
  es: {
    allele: { one: '{n} alelo alternativo', other: '{n} alelos alternativos' },
    position: { one: '{n} posición', other: '{n} posiciones' },
    chromosome: { one: '{n} cromosoma', other: '{n} cromosomas' },
  },
  de: {
    allele: { one: '{n} alternatives Allel', other: '{n} alternative Allele' },
    position: { one: '{n} Position', other: '{n} Positionen' },
    chromosome: { one: '{n} Chromosom', other: '{n} Chromosomen' },
  },
  ru: {
    allele: { one: '{n} альтернативный аллель', few: '{n} альтернативных аллеля', many: '{n} альтернативных аллелей', other: '{n} альтернативного аллеля' },
    position: { one: '{n} позиция', few: '{n} позиции', many: '{n} позиций', other: '{n} позиции' },
    chromosome: { one: '{n} хромосома', few: '{n} хромосомы', many: '{n} хромосом', other: '{n} хромосомы' },
  },
  hi: {
    allele: { one: '{n} वैकल्पिक एलील', other: '{n} वैकल्पिक एलील' },
    position: { one: '{n} स्थिति', other: '{n} स्थितियाँ' },
    chromosome: { one: '{n} क्रोमोसोम', other: '{n} क्रोमोसोम' },
  },
  'zh-hans': {
    allele: { other: '{n} 个替代等位基因' },
    position: { other: '{n} 个位置' },
    chromosome: { other: '{n} 条染色体' },
  },
};
const PLURAL_LOCALE = { 'zh-hans': 'zh-Hans' };
export function countPhrase(lang, kind, n) {
  const table = COUNT_FORMS[lang] ?? COUNT_FORMS.en;
  const forms = table[kind] ?? COUNT_FORMS.en[kind];
  const value = Number(n);
  let category = 'other';
  try { category = new Intl.PluralRules(PLURAL_LOCALE[lang] ?? lang).select(value); } catch { category = value === 1 ? 'one' : 'other'; }
  const form = forms[category] ?? forms.other ?? forms.one;
  return form.split('{n}').join(String(value));
}

const strip = (line) => line.replace(/\s+/g, '');

/* Bounds. A file is read whole only when it is small enough to be read whole;
   past that the reader stops and says where it stopped, rather than reporting a
   total it did not count. */
export const LIMITS = { records: 200, recordResidues: 200000, totalResidues: 2000000, vcfLines: 200000, textBytes: 5000000 };

const isGzip = (bytes) => bytes && bytes.length > 1 && bytes[0] === 0x1f && bytes[1] === 0x8b;

/* FASTA: every record is parsed and validated, up to the bounds above. The page
   picks which one to analyse, so a file with two records is not silently one
   record. A record that fails its own validation refuses the file: half a file
   read is worse than none. */
export function parseFasta(text) {
  const body=String(text == null ? '' : text);
  if(body.length > LIMITS.textBytes || new TextEncoder().encode(body).byteLength > LIMITS.textBytes) return {ok:false,reason:'too_large'};
  const lines = body.split(/\r?\n/);
  const records = [];
  let current = null;
  let total = 0;
  let truncated = false;
  /* A refusal that says "a header is empty" sends the reader looking through the
     whole file. The line number is the difference between a message and a
     direction, so it is the file's own line, counted from the top. */
  for (let at = 0; at < lines.length; at += 1) {
    const line = lines[at];
    const lineNo = at + 1;
    if (line.startsWith('>')) {
      if (records.length >= LIMITS.records) { truncated = true; break; }
      const header = line.slice(1).trim();
      if (!header) return { ok: false, reason: 'fasta_bad_header', line: lineNo };
      current = { header, parts: [], length: 0, headerLine: lineNo, seqLine: null, badLine: null };
      records.push(current);
      continue;
    }
    if (!line.trim() || line.startsWith(';')) continue;
    if (!current) return { ok: false, reason: 'not_fasta' };
    const chunk = strip(line);
    if (current.seqLine === null && chunk.length) current.seqLine = lineNo;
    if (current.badLine === null && !/^[A-Za-z*]*$/.test(line.replace(/\s+/g, ''))) current.badLine = lineNo;
    if (total + chunk.length > LIMITS.totalResidues || current.length + chunk.length > LIMITS.recordResidues) return {ok:false,reason:'fasta_limit'};
    current.parts.push(chunk); current.length += chunk.length;
    total += chunk.length;
  }
  if (!records.length) return { ok: false, reason: 'not_fasta' };
  const parsed = [];
  for (let i = 0; i < records.length; i += 1) {
    const original = records[i].parts.join('');
    const where = records[i].badLine ?? records[i].seqLine ?? records[i].headerLine ?? (i + 1);
    if (!/^[A-Za-z*]*$/.test(original)) return { ok: false, reason: 'fasta_bad', line: where };
    const sequence = original.toUpperCase();
    if (!sequence) return { ok: false, reason: 'fasta_empty', line: records[i].headerLine ?? (i + 1) };
    if (!IUPAC_DNA.test(sequence) && !IUPAC_PROTEIN.test(sequence)) return { ok: false, reason: 'fasta_bad', line: where };
    parsed.push({ header: records[i].header, sequence, length: sequence.length, kind: IUPAC_DNA.test(sequence) ? 'nucleotide' : 'protein' });
  }
  return {
    ok: true, format: 'fasta', records: parsed, count: parsed.length, truncated,
    header: parsed[0].header, sequence: parsed[0].sequence,
  };
}

/* VCF: a #CHROM header, then one variant per line in at least eight columns.
   Everything before the header must be a comment: a line of data before #CHROM is
   a broken file, not a variant. POS, REF and ALT are validated, and a line that
   fails refuses the file with its number.

   What a count means here: one alternate allele is one entry, and the positions
   are counted separately, because two alleles at one position are one locus and a
   page that called them two variants would overstate what the file holds. */
const BASES = /^[ACGTN]+$/i;
const VCF_FIELDS = ['#CHROM','POS','ID','REF','ALT','QUAL','FILTER','INFO'];
// Structural and breakend syntax is recognized only for local counts, not interpreted.
const SYMBOLIC = /^<[^<>\s,]+>$/;
const BREAKEND = /^(?:[ACGTN]*([\[\]])[^\[\]\s,]+:\d+\1[ACGTN]*|[ACGTN]+\.|\.[ACGTN]+)$/i;
function typeOfAllele(ref, alt) {
  if (!BASES.test(alt)) return 'other';
  if (ref.length === alt.length) {
    const differing = [...ref].filter((base,i)=>base!==alt[i]).length;
    return differing === 1 ? 'snv' : 'mnv';
  }
  let r=ref,a=alt;
  while(r && a && r[0]===a[0]) {r=r.slice(1);a=a.slice(1);}
  while(r && a && r.at(-1)===a.at(-1)) {r=r.slice(0,-1);a=a.slice(0,-1);}
  return !r || !a ? 'indel' : 'other';
}
export function parseVcf(text) {
  const body=String(text == null ? '' : text);
  if(body.length > LIMITS.textBytes || new TextEncoder().encode(body).byteLength > LIMITS.textBytes) return {ok:false,reason:'too_large'};
  const lines = body.split(/\r?\n/);
  let sawHeader = false, sawFormat=false, expectedColumns=0, samples=0;
  let alleles=0,snv=0,indel=0,mnv=0,other=0,dataLines=0,capped=false,referenceOnlyLines=0;
  const chroms=new Set(),loci=new Set();
  for (let i=0;i<lines.length;i+=1) {
    const line=lines[i];
    if(!line.trim())continue;
    if(line.startsWith('##')) {
      if(sawHeader)return {ok:false,reason:'vcf_bad_header',line:i+1};
      if(line.startsWith('##fileformat=')){
        if(sawFormat || !/^##fileformat=VCFv4\.[0-5]$/.test(line))return {ok:false,reason:'vcf_bad_header',line:i+1};
        sawFormat=true;
      } else if(!sawFormat)return {ok:false,reason:'vcf_bad_header',line:i+1};
      continue;
    }
    if(line.startsWith('#')) {
      if(!line.startsWith('#CHROM'))return {ok:false,reason:'vcf_no_header',line:i+1};
      const headers=line.split('\t');
      if(!sawFormat || sawHeader || VCF_FIELDS.some((field,j)=>headers[j]!==field) ||
         (headers.length!==8 && (headers.length<10 || headers[8]!=='FORMAT' ||
          headers.slice(9).some(x=>!x || /\s/.test(x)) || new Set(headers.slice(9)).size!==headers.length-9))) {
        return {ok:false,reason:'vcf_bad_header',line:i+1};
      }
      sawHeader=true;expectedColumns=headers.length;samples=Math.max(0,headers.length-9);continue;
    }
    if(!sawHeader)return {ok:false,reason:'vcf_preamble',line:i+1};
    if(dataLines>=LIMITS.vcfLines){capped=true;break;}
    const columns=line.split('\t');
    if(columns.length!==expectedColumns)return {ok:false,reason:'vcf_bad',line:i+1};
    const [chrom,pos,,rawRef,rawAlt]=columns;
    if(!chrom || /\s/.test(chrom))return {ok:false,reason:'vcf_bad_chrom',line:i+1};
    const position=Number(pos);
    if(!/^\d+$/.test(String(pos))||!Number.isSafeInteger(position)||position<1||position>2147483647)
      return {ok:false,reason:'vcf_bad_pos',line:i+1};
    if(!BASES.test(rawRef))return {ok:false,reason:'vcf_bad_ref',line:i+1};
    if(columns.some((x,j)=>j!==0&&!x.trim()))return {ok:false,reason:'vcf_bad',line:i+1};
    const ref=rawRef.toUpperCase();
    const alternates=rawAlt.split(',').map(v=>BASES.test(v)?v.toUpperCase():v);
    if(rawAlt==='.') {dataLines+=1;referenceOnlyLines+=1;continue;}
    if(!alternates.length || new Set(alternates).size!==alternates.length ||
        alternates.some(v=>v===ref || !(BASES.test(v)||v==='*'||SYMBOLIC.test(v)||BREAKEND.test(v))))
      return {ok:false,reason:'vcf_bad_alt',line:i+1};
    dataLines+=1;chroms.add(chrom);loci.add(`${chrom}:${position}`);
    for(const allele of alternates){
      alleles+=1;const kind=typeOfAllele(ref,allele);
      if(kind==='snv')snv+=1;
      else if(kind==='indel')indel+=1;
      else {other+=1;if(kind==='mnv')mnv+=1;}
    }
  }
  if(!sawHeader)return {ok:false,reason:'vcf_no_header'};
  return {ok:true,format:'vcf',alleles,loci:loci.size,chroms:chroms.size,samples,snv,indel,mnv,other,referenceOnlyLines,lines:dataLines,capped};
}

/* A bare sequence with no header is what a person pastes from a paper, and the
   page already reads that; a file of one is read the same way. */
export function parseRaw(text) {
  const original = strip(String(text == null ? '' : text));
  if (!/^[A-Za-z*]*$/.test(original)) return { ok: false, reason: 'fasta_bad' };
  const sequence = original.toUpperCase();
  if (!sequence) return { ok: false, reason: 'not_a_file' };
  if (sequence.length > LIMITS.recordResidues) return {ok:false,reason:'fasta_limit'};
  if (!IUPAC_DNA.test(sequence) && !IUPAC_PROTEIN.test(sequence)) return { ok: false, reason: 'fasta_bad' };
  return { ok: true, format: 'raw', sequence, header: '', count: 1 };
}

export function readSequenceFile({ name = '', type = '', text = '' } = {}) {
  const body = String(text == null ? '' : text);
  if (body.length > LIMITS.textBytes || new TextEncoder().encode(body).byteLength > LIMITS.textBytes) return {ok:false,reason:'too_large'};
  if (!body.trim()) return { ok: false, reason: 'not_a_file' };
  const lower = String(name).toLowerCase();
  const isVcf = /\.vcf(\.gz)?$/.test(lower) || /vcf/i.test(type);
  if (isVcf) return parseVcf(body);
  const isFasta = /\.(fa|fasta|fna|faa|fas)(\.gz)?$/.test(lower) || /fasta/i.test(type) || body.trimStart().startsWith('>');
  if (isFasta) return parseFasta(body);
  const known = /\.(txt|seq)$/.test(lower) || /^text\//i.test(type);
  if (known || !name) return parseRaw(body);
  return { ok: false, reason: 'unknown_type' };
}

/* Bytes in, text out, with gzip handled only when it can be handled safely: the
   magic number decides, the output is bounded, and a browser without a
   decompressor gets a refusal rather than mojibake read as a variant file. */
export async function readFileBytes({ bytes, name = '', type = '', decompress = null }) {
  const raw = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes || []);
  if (!raw.length) return { ok: false, reason: 'not_a_file' };
  if (raw.byteLength > LIMITS.textBytes) return {ok:false,reason:'too_large',bytes:raw.byteLength};
  if (!isGzip(raw)) {
    try {return readSequenceFile({name,type,text:new TextDecoder('utf-8',{fatal:true}).decode(raw)});}
    catch{return {ok:false,reason:'not_a_file'};}
  }
  const stream = decompress || (typeof DecompressionStream === 'function' ? (b) => new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip')) : null);
  if (!stream) return { ok: false, reason: 'gzip_unsupported' };
  let text;
  try {
    const reader = new Response(stream(raw)).body.getReader();
    const chunks = []; let size = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > LIMITS.textBytes) { await reader.cancel(); return { ok: false, reason: 'too_large', bytes: size }; }
      chunks.push(value);
    }
    const all = new Uint8Array(size); let at = 0;
    for (const chunk of chunks) { all.set(chunk, at); at += chunk.length; }
    text = new TextDecoder('utf-8',{fatal:true}).decode(all);
  } catch { return { ok: false, reason: 'gzip_bad' }; }
  return readSequenceFile({ name: name.replace(/\.gz$/i, ''), type, text });
}

export function clearPreviousResult({ seq, field, document: doc }) {
  if (seq) {
    seq.result = null;
    seq.phase = 'idle';
    seq.text = '';
  }
  if (field) field.value = '';
  const host = doc && typeof doc.getElementById === 'function' ? doc.getElementById('seq-result') : null;
  if (host && typeof host.replaceChildren === 'function') host.replaceChildren();
}

/* The wiring, with the DOM passed in so it can be driven in a test. The input is
   visually hidden by the caller and the label carries the page's own words, so no
   browser-drawn "Choose File" appears in the middle of the page's language.

   onClear runs before anything else on every change: a result left standing under
   a file that was never analysed is the defect this exists to prevent. */
export function fastaStatus(lang, {count, length, name, truncated, index=0}) {
  const parts=[fileCopy(lang,count>1?'fastaRecords':'fastaLoaded',{n:count>1?count:length,k:index+1,name})];
  if(truncated)parts.push(fileCopy(lang,'fastaBounded',{n:count}));
  return parts.join(' ');
}

export function wireFileInput({ document, input, lang = 'en', onSequence, onVcf, onMessage, onClear, isCurrent }) {
  const say = (key, params, text = null) => { if (typeof onMessage === 'function') onMessage(text ?? fileCopy(lang, key, params)); };
  // onClear already ran at the top of the change handler, so a refusal only speaks.
  const refuse = (key, params) => { say(key, params); };
  let generation=0;
  input.addEventListener('change', async () => {
    const chosen=++generation;
    const file = input.files && input.files[0];
    if (!file) return;
    const ticket = typeof onClear === 'function' ? onClear() : undefined;
    const stillCurrent = () => chosen === generation && (typeof isCurrent !== 'function' || isCurrent(ticket));
    if (Number(file.size)>LIMITS.textBytes) {refuse('tooLarge',{bytes:file.size});return;}
    let got;
    try {
      if (typeof file.arrayBuffer === 'function') got = await readFileBytes({ bytes: new Uint8Array(await file.arrayBuffer()), name: file.name, type: file.type });
      else got = readSequenceFile({ name: file.name, type: file.type, text: await file.text() });
    } catch {
      if(stillCurrent())refuse('notAFile');
      return;
    }
    if(!stillCurrent())return;
    if (!got.ok) {
      const known = {
        not_fasta: 'notFasta', fasta_empty: 'fastaEmpty', fasta_bad: 'fastaBad', fasta_bad_header: 'fastaHeader', fasta_limit: 'fastaLimit',
        vcf_no_header: 'vcfNoHeader', vcf_empty: 'vcfEmpty', vcf_bad: 'vcfBad', vcf_bad_header: 'vcfBadHeader',
        vcf_preamble: 'vcfPreamble', vcf_bad_chrom: 'vcfBadChrom', vcf_bad_pos: 'vcfBadPos',
        vcf_bad_ref: 'vcfBadRef', vcf_bad_alt: 'vcfBadAlt', gzip_unsupported: 'gzipUnsupported',
        gzip_bad: 'gzipBad', too_large: 'tooLarge', unknown_type: 'unknownType', not_a_file: 'notAFile',
      };
      refuse(known[got.reason] || 'notAFile', got);
      return;
    }
    if (got.format === 'vcf') {
      /* One message, in one place: the count first, then what was and was not read,
         then the limit. A second message that overwrote the count would be the page
         hiding what it actually did. */
      const parts = [fileCopy(lang, 'vcfReport', {
        alleles: countPhrase(lang, 'allele', got.alleles),
        positions: countPhrase(lang, 'position', got.loci),
        chromosomes: countPhrase(lang, 'chromosome', got.chroms),
        snv: got.snv, indel: got.indel, other: got.other
      })];
      if (!got.alleles) parts.push(fileCopy(lang,'vcfEmpty'));
      if (got.mnv) parts.push(fileCopy(lang,'vcfMnvDetail',{mnv:got.mnv}));
      if (got.referenceOnlyLines) parts.push(fileCopy(lang,'vcfNoAltDetail',{n:got.referenceOnlyLines}));
      if (got.capped) parts.push(fileCopy(lang, 'vcfBounded', { lines: got.lines }));
      parts.push(fileCopy(lang, 'vcfLimit'));
      say(null, null, parts.join(' '));
      if (typeof onVcf === 'function') onVcf(got);
      return;
    }
    if (got.format === 'fasta') {
      say(null,null,fastaStatus(lang,{count:got.count,length:got.records[0].length,name:file.name,truncated:got.truncated}));
      if (typeof onSequence === 'function') onSequence({ ...got, sourceName:file.name, index: 0, sequence: got.records[0].sequence, header: got.records[0].header });
      return;
    }
    say('fastaLoaded', { n: got.sequence.length, name: file.name });
    if (typeof onSequence === 'function') onSequence(got);
  });
  return { copy: (key, params) => fileCopy(lang, key, params) };
}
