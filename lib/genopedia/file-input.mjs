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
    fastaBad: 'The FASTA sequence has characters that are not nucleotides or amino acids.',
    fastaIgnored: 'Read the first record. {n} more record(s) in the file were not used.',
    vcfNoHeader: 'That is not a VCF file: it has no line starting with "#CHROM".',
    vcfEmpty: 'The VCF header is there but the file has no variants.',
    vcfBad: 'Line {line} of the VCF is not a variant: it has fewer than eight columns.',
    vcfReport: '{n} variants on {c} chromosome(s): {snv} single-base, {indel} insertion or deletion, {other} other.',
    vcfLimit: 'Positions are counted, not mapped onto the protein record: that needs a transcript and a translation model, and this page does not have one.',
    fastaLoaded: 'Loaded {n} bases from {name}. Press Analyse to read it.',
    unknownType: 'Unrecognized file type. Use a .fasta, .fa, .fna or .vcf file.',
  },
  ar: {
    pick: 'اختار ملف FASTA أو VCF', local: 'بيتقرا في المتصفح. مفيش حاجة بتترفع.',
    notAFile: 'الملف فاضي أو ما اتقراش كنص.',
    notFasta: 'ده مش ملف FASTA: مفيش سطر بيبدأ بـ ">".',
    fastaEmpty: 'سجل FASTA مفيش تحته تسلسل.',
    fastaBad: 'التسلسل فيه حروف مش نيوكليوتيدات ولا أحماض أمينية.',
    fastaIgnored: 'اتقرا أول سجل. فيه {n} سجل تاني في الملف ما اتستعملوش.',
    vcfNoHeader: 'ده مش ملف VCF: مفيش سطر بيبدأ بـ "#CHROM".',
    vcfEmpty: 'الترويسة موجودة بس مفيش متغيرات في الملف.',
    vcfBad: 'السطر {line} في الـVCF مش متغير: أقل من ثمانية أعمدة.',
    vcfReport: '{n} متغير على {c} كروموسوم: {snv} قاعدة واحدة، {indel} إضافة أو حذف، {other} غير ذلك.',
    vcfLimit: 'المواضع بتتعد وتتصنف، مش بتترجم على سجل البروتين: ده محتاج نسخة ونموذج ترجمة، والصفحة دي مش عندها.',
    fastaLoaded: 'اتقرا {n} قاعدة من {name}. دوس تحليل عشان يتقري.',
    unknownType: 'نوع الملف مش معروف. استخدم ملف .fasta أو .fa أو .fna أو .vcf.',
  },
  fr: {
    pick: 'Choisir un fichier FASTA ou VCF', local: 'Lu dans votre navigateur. Rien n’est envoyé.',
    notAFile: 'Ce fichier est vide ou illisible comme texte.',
    notFasta: 'Ce n’est pas un fichier FASTA : aucune ligne ne commence par « > ».',
    fastaEmpty: 'L’enregistrement FASTA n’a pas de séquence sous son en-tête.',
    fastaBad: 'La séquence contient des caractères qui ne sont ni des nucléotides ni des acides aminés.',
    fastaIgnored: 'Premier enregistrement lu. {n} autre(s) enregistrement(s) du fichier n’ont pas servi.',
    vcfNoHeader: 'Ce n’est pas un fichier VCF : aucune ligne ne commence par « #CHROM ».',
    vcfEmpty: 'L’en-tête VCF est là mais le fichier ne contient aucune variante.',
    vcfBad: 'La ligne {line} du VCF n’est pas une variante : moins de huit colonnes.',
    vcfReport: '{n} variants sur {c} chromosome(s) : {snv} substitution, {indel} insertion ou délétion, {other} autre.',
    vcfLimit: 'Les positions sont comptées, pas reportées sur la fiche protéique : cela demande un transcrit et un modèle de traduction, que cette page n’a pas.',
    fastaLoaded: '{n} bases lues depuis {name}. Appuyez sur Analyser pour les lire.',
    unknownType: 'Type de fichier inconnu. Utilisez un fichier .fasta, .fa, .fna ou .vcf.',
  },
  es: {
    pick: 'Elegir un archivo FASTA o VCF', local: 'Se lee en tu navegador. No se sube nada.',
    notAFile: 'Ese archivo está vacío o no se pudo leer como texto.',
    notFasta: 'No es un archivo FASTA: ninguna línea empieza por ">".',
    fastaEmpty: 'El registro FASTA no tiene secuencia bajo su cabecera.',
    fastaBad: 'La secuencia tiene caracteres que no son nucleótidos ni aminoácidos.',
    fastaIgnored: 'Se leyó el primer registro. {n} registro(s) más del archivo no se usaron.',
    vcfNoHeader: 'No es un archivo VCF: ninguna línea empieza por "#CHROM".',
    vcfEmpty: 'La cabecera VCF está, pero el archivo no tiene variantes.',
    vcfBad: 'La línea {line} del VCF no es una variante: tiene menos de ocho columnas.',
    vcfReport: '{n} variantes en {c} cromosoma(s): {snv} de una base, {indel} inserción o deleción, {other} otras.',
    vcfLimit: 'Las posiciones se cuentan, no se llevan al registro de la proteína: eso necesita un transcrito y un modelo de traducción, y esta página no los tiene.',
    fastaLoaded: 'Se cargaron {n} bases de {name}. Pulsa Analizar para leerlas.',
    unknownType: 'Tipo de archivo desconocido. Usa un archivo .fasta, .fa, .fna o .vcf.',
  },
  de: {
    pick: 'FASTA- oder VCF-Datei wählen', local: 'Wird im Browser gelesen. Nichts wird hochgeladen.',
    notAFile: 'Diese Datei ist leer oder nicht als Text lesbar.',
    notFasta: 'Das ist keine FASTA-Datei: keine Zeile beginnt mit ">".',
    fastaEmpty: 'Der FASTA-Eintrag hat keine Sequenz unter seiner Kopfzeile.',
    fastaBad: 'Die Sequenz enthält Zeichen, die weder Nukleotide noch Aminosäuren sind.',
    fastaIgnored: 'Der erste Eintrag wurde gelesen. {n} weitere Einträge der Datei wurden nicht verwendet.',
    vcfNoHeader: 'Das ist keine VCF-Datei: keine Zeile beginnt mit "#CHROM".',
    vcfEmpty: 'Der VCF-Kopf ist da, aber die Datei enthält keine Varianten.',
    vcfBad: 'Zeile {line} der VCF ist keine Variante: weniger als acht Spalten.',
    vcfReport: '{n} Varianten auf {c} Chromosom(en): {snv} Einzelbasen, {indel} Insertion oder Deletion, {other} andere.',
    vcfLimit: 'Positionen werden gezählt, nicht auf den Proteineintrag übertragen: dafür braucht es ein Transkript und ein Translationsmodell, die diese Seite nicht hat.',
    fastaLoaded: '{n} Basen aus {name} geladen. Zum Lesen auf Analysieren drücken.',
    unknownType: 'Unbekannter Dateityp. Verwenden Sie .fasta, .fa, .fna oder .vcf.',
  },
  ru: {
    pick: 'Выбрать файл FASTA или VCF', local: 'Читается в браузере. Ничего не отправляется.',
    notAFile: 'Файл пуст или не читается как текст.',
    notFasta: 'Это не FASTA: ни одна строка не начинается с ">".',
    fastaEmpty: 'У записи FASTA нет последовательности под заголовком.',
    fastaBad: 'В последовательности есть символы, не являющиеся нуклеотидами или аминокислотами.',
    fastaIgnored: 'Прочитана первая запись. Ещё {n} записей файла не использованы.',
    vcfNoHeader: 'Это не VCF: ни одна строка не начинается с "#CHROM".',
    vcfEmpty: 'Заголовок VCF есть, но вариантов в файле нет.',
    vcfBad: 'Строка {line} в VCF не является вариантом: меньше восьми столбцов.',
    vcfReport: '{n} вариантов на {c} хромосомах: {snv} однонуклеотидных, {indel} вставок или делеций, {other} прочих.',
    vcfLimit: 'Позиции считаются, но не переносятся на запись белка: для этого нужны транскрипт и модель трансляции, которых здесь нет.',
    fastaLoaded: 'Загружено {n} оснований из {name}. Нажмите «Анализ», чтобы прочитать.',
    unknownType: 'Неизвестный тип файла. Используйте .fasta, .fa, .fna или .vcf.',
  },
  hi: {
    pick: 'FASTA या VCF फ़ाइल चुनें', local: 'ब्राउज़र में पढ़ा जाता है। कुछ अपलोड नहीं होता।',
    notAFile: 'वह फ़ाइल खाली है या पाठ के रूप में नहीं पढ़ी जा सकी।',
    notFasta: 'यह FASTA फ़ाइल नहीं है: कोई पंक्ति ">" से शुरू नहीं होती।',
    fastaEmpty: 'FASTA रिकॉर्ड के शीर्षक के नीचे कोई अनुक्रम नहीं है।',
    fastaBad: 'अनुक्रम में ऐसे अक्षर हैं जो न्यूक्लियोटाइड या अमीनो अम्ल नहीं हैं।',
    fastaIgnored: 'पहला रिकॉर्ड पढ़ा गया। फ़ाइल के {n} अन्य रिकॉर्ड उपयोग नहीं हुए।',
    vcfNoHeader: 'यह VCF फ़ाइल नहीं है: कोई पंक्ति "#CHROM" से शुरू नहीं होती।',
    vcfEmpty: 'VCF शीर्षक है, पर फ़ाइल में कोई वेरिएंट नहीं है।',
    vcfBad: 'VCF की पंक्ति {line} वेरिएंट नहीं है: आठ से कम स्तंभ।',
    vcfReport: '{c} क्रोमोसोम पर {n} वेरिएंट: {snv} एकल-आधार, {indel} इन्सर्शन या डिलीशन, {other} अन्य।',
    vcfLimit: 'स्थितियाँ गिनी जाती हैं, प्रोटीन रिकॉर्ड पर मैप नहीं की जातीं: उसके लिए ट्रांसक्रिप्ट और ट्रांसलेशन मॉडल चाहिए, जो इस पेज के पास नहीं है।',
    fastaLoaded: '{name} से {n} आधार लोड हुए। पढ़ने के लिए विश्लेषण दबाएँ।',
    unknownType: 'अज्ञात फ़ाइल प्रकार। .fasta, .fa, .fna या .vcf फ़ाइल दें।',
  },
  'zh-hans': {
    pick: '选择 FASTA 或 VCF 文件', local: '在浏览器中读取，不上传。',
    notAFile: '该文件为空或无法作为文本读取。',
    notFasta: '这不是 FASTA 文件：没有以 ">" 开头的行。',
    fastaEmpty: 'FASTA 记录的标题下没有序列。',
    fastaBad: '序列含有既非核苷酸也非氨基酸的字符。',
    fastaIgnored: '已读取第一条记录，文件中另有 {n} 条未使用。',
    vcfNoHeader: '这不是 VCF 文件：没有以 "#CHROM" 开头的行。',
    vcfEmpty: 'VCF 表头存在，但文件里没有变异。',
    vcfBad: 'VCF 第 {line} 行不是变异：列数少于八列。',
    vcfReport: '{c} 条染色体上的 {n} 个变异：{snv} 个单碱基、{indel} 个插入或缺失、{other} 个其他。',
    vcfLimit: '位置只做统计，不映射到蛋白记录：那需要转录本和翻译模型，本页没有。',
    fastaLoaded: '已从 {name} 读取 {n} 个碱基。点击“分析”读取。',
    unknownType: '无法识别的文件类型。请使用 .fasta、.fa、.fna 或 .vcf 文件。',
  },
};

export function fileCopy(lang, key, params = {}) {
  const table = COPY[lang] || COPY.en;
  let text = table[key] == null ? COPY.en[key] : table[key];
  if (text == null) return '';
  for (const [name, value] of Object.entries(params)) text = text.split(`{${name}}`).join(String(value));
  return text;
}

const strip = (line) => line.replace(/\s+/g, '');

/* FASTA: one or more records, each a ">" header and sequence lines. The first
   record is the one read; the rest are counted so the page can say so. */
export function parseFasta(text) {
  const lines = String(text == null ? '' : text).split(/\r?\n/);
  const records = [];
  let current = null;
  for (const line of lines) {
    if (line.startsWith('>')) {
      current = { header: line.slice(1).trim(), parts: [] };
      records.push(current);
      continue;
    }
    if (current && line.trim()) current.parts.push(strip(line));
  }
  if (!records.length) return { ok: false, reason: 'not_fasta' };
  const first = records[0];
  const sequence = first.parts.join('').toUpperCase();
  if (!sequence) return { ok: false, reason: 'fasta_empty' };
  if (!IUPAC_DNA.test(sequence) && !IUPAC_PROTEIN.test(sequence)) return { ok: false, reason: 'fasta_bad' };
  return { ok: true, format: 'fasta', header: first.header, sequence, records: records.length, ignored: records.length - 1 };
}

/* VCF: a #CHROM header, then one variant per line in at least eight columns.
   Positions are counted and classified; they are not mapped onto a protein. */
export function parseVcf(text) {
  const lines = String(text == null ? '' : text).split(/\r?\n/);
  let sawHeader = false;
  const variants = [];
  const chroms = new Set();
  let samples = 0;
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    if (!line.trim()) continue;
    if (line.startsWith('##')) continue;
    if (line.startsWith('#')) {
      if (!line.startsWith('#CHROM')) return { ok: false, reason: 'vcf_no_header' };
      sawHeader = true;
      samples = Math.max(0, line.split('\t').length - 9);
      continue;
    }
    const columns = line.split('\t');
    if (columns.length < 8) return { ok: false, reason: 'vcf_bad', line: i + 1 };
    const [chrom, pos, , ref, alt] = columns;
    if (!/^\d+$/.test(String(pos))) return { ok: false, reason: 'vcf_bad', line: i + 1 };
    chroms.add(chrom);
    const alts = String(alt).split(',').filter(Boolean);
    for (const allele of alts) {
      if (/^<.*>$/.test(allele) || allele === '*' || /[[\]]/.test(allele)) variants.push({ kind: 'other' });
      else if (allele.length === 1 && String(ref).length === 1) variants.push({ kind: 'snv' });
      else variants.push({ kind: 'indel' });
    }
  }
  if (!sawHeader) return { ok: false, reason: 'vcf_no_header' };
  if (!variants.length) return { ok: false, reason: 'vcf_empty' };
  const count = (kind) => variants.filter((v) => v.kind === kind).length;
  return {
    ok: true, format: 'vcf', total: variants.length, chroms: chroms.size, samples,
    snv: count('snv'), indel: count('indel'), other: count('other'),
  };
}

/* A bare sequence with no header is what a person pastes from a paper, and the
   page already reads that; a file of one is read the same way. */
export function parseRaw(text) {
  const sequence = strip(String(text == null ? '' : text)).toUpperCase();
  if (!sequence) return { ok: false, reason: 'not_a_file' };
  if (!IUPAC_DNA.test(sequence) && !IUPAC_PROTEIN.test(sequence)) return { ok: false, reason: 'fasta_bad' };
  return { ok: true, format: 'raw', sequence, header: '' };
}

export function readSequenceFile({ name = '', type = '', text = '' } = {}) {
  const body = String(text == null ? '' : text);
  if (!body.trim()) return { ok: false, reason: 'not_a_file' };
  const lower = String(name).toLowerCase();
  const isVcf = /\.vcf(\.gz)?$/.test(lower) || /vcf/i.test(type);
  if (isVcf) return parseVcf(body);
  const isFasta = /\.(fa|fasta|fna|faa|fas)$/.test(lower) || /fasta/i.test(type) || body.trimStart().startsWith('>');
  if (isFasta) return parseFasta(body);
  const known = /\.(txt|seq)$/.test(lower) || /^text\//i.test(type);
  if (known || !name) return parseRaw(body);
  return { ok: false, reason: 'unknown_type' };
}

/* Choosing a new file must not leave the last one's answer on the page: a protein
   card sitting under a variant note is a wrong answer that looks like a right
   one, and it is the order a person actually works in that produces it. This
   clears the state and the rendered result, and nothing else: the file control,
   the words beside it and the status line stay where the reader is looking. */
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
   browser-drawn "Choose File" appears in the middle of the page's language. */
export function wireFileInput({ document, input, lang = 'en', onSequence, onVcf, onMessage, onClear }) {
  const say = (key, params) => { if (typeof onMessage === 'function') onMessage(fileCopy(lang, key, params)); };
  input.addEventListener('change', async () => {
    const file = input.files && input.files[0];
    if (!file) return;
    /* Before a word about the new file: the last one's answer goes. */
    if (typeof onClear === 'function') onClear();
    let text = '';
    try {
      text = typeof file.text === 'function' ? await file.text() : String(file.body || '');
    } catch {
      say('notAFile');
      return;
    }
    const got = readSequenceFile({ name: file.name, type: file.type, text });
    if (!got.ok) {
      const known = { not_fasta: 'notFasta', fasta_empty: 'fastaEmpty', fasta_bad: 'fastaBad', vcf_no_header: 'vcfNoHeader', vcf_empty: 'vcfEmpty', vcf_bad: 'vcfBad', unknown_type: 'unknownType', not_a_file: 'notAFile' };
      say(known[got.reason] || 'notAFile', got);
      return;
    }
    if (got.format === 'vcf') {
      /* One message, both facts. Said as two, the second replaced the first in the
         page's single status line, and the count the panel claims to have made was
         never on the screen. The limit is part of the answer, not a footnote: a
         variant file that looks mapped when it is only counted is the wrong thing
         to leave a reader with. */
      if (typeof onMessage === 'function') {
        onMessage(fileCopy(lang, 'vcfReport', { n: got.total, c: got.chroms, snv: got.snv, indel: got.indel, other: got.other })
          + ' ' + fileCopy(lang, 'vcfLimit'));
      }
      if (typeof onVcf === 'function') onVcf(got);
      return;
    }
    say(got.ignored ? 'fastaIgnored' : 'fastaLoaded', { n: got.ignored || got.sequence.length, name: file.name });
    if (typeof onSequence === 'function') onSequence(got);
  });
  return { copy: (key, params) => fileCopy(lang, key, params) };
}
