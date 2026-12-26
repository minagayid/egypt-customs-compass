// The echo: the model says the complaint back in the person's own words, and the words are checked.
//
// The failure this exists for is live. An Egyptian Arabic fixture, «زوري بيوجعني وسخونية بقالي
// يومين» (my throat hurts and I have had a fever for two days), came back from the served page
// summarised as chest pain, and on another run as back pain, with the differential built on that.
// The English twin of the same clinical picture came back as a sore throat. The model did not
// mistranslate: it misread the word, and a page that shows a confident Arabic differential about
// the wrong body part is worse than a page that shows nothing.
//
// So the answer carries an echo, and the echo is compared with what the person wrote. This is a
// guard, not a hope: an answer whose echo names something the person did not say is refused, and
// the page falls back to the fixed warning-pattern screen.
//
// The comparison is deliberately strict and deliberately dumb. It does not know what a body part
// is and does not try to: every content word in the echo has to be a word the person used, after
// the ordinary Arabic joining and inflection is stripped. A correct echo written with a synonym
// the person did not use is refused too. That is the right way to be wrong here.

const AR_DIACRITICS = /[\u064B-\u0652\u0670\u0640]/g;

/** The letters as they are read, not as they are typed. */
function foldArabic(word) {
  return word
    .replace(AR_DIACRITICS, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي');
}

// Prefixes people glue to a word: "و" (and), "ف" (so), "ب" (in/with), "ك" (like), "ل" (to), and
// the article "ال". Two strips at most, so a word cannot be dismantled into something it is not.
const PREFIXES = ['وال', 'بال', 'فال', 'كال', 'لل', 'ال', 'و', 'ف', 'ب', 'ك', 'ل'];
// Suffixes that carry who or how many, not what: "ي" my, "ه" his, "ك" your, "نا" our, "ها" hers.
const SUFFIXES = ['ها', 'هم', 'نا', 'كم', 'ني', 'ي', 'ه', 'ك'];

/** A word reduced to the part that carries its meaning. */
export function echoStem(raw) {
  let word = foldArabic(String(raw || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim());
  if (!word) return '';
  for (let round = 0; round < 2; round += 1) {
    const prefix = PREFIXES.find((p) => word.length > p.length + 1 && word.startsWith(p));
    if (!prefix) break;
    word = word.slice(prefix.length);
  }
  const suffix = SUFFIXES.find((s) => word.length > s.length + 1 && word.endsWith(s));
  if (suffix) word = word.slice(0, -suffix.length);
  return word;
}

// Words that carry no content: a person says them in every sentence, and an echo that reuses them
// proves nothing. Both languages, because the rule is the same rule.
const STOP = new Set([
  'و', 'ف', 'ب', 'ل', 'ك', 'في', 'من', 'علي', 'عن', 'مع', 'انا', 'انتي', 'هو', 'هي', 'احنا',
  'بقالي', 'بقاله', 'بقالها', 'منذ', 'يوم', 'يومين', 'تلات', 'ثلاثه', 'ايام', 'اسبوع', 'اسابيع',
  'شهر', 'سنه', 'النهارده', 'امبارح', 'دلوقتي', 'شويه', 'اوي', 'جدا', 'كمان', 'بس', 'اللي', 'ده',
  'دي', 'دول', 'عندي', 'عندك', 'عنده', 'عندها', 'حاله', 'خياليه', 'مش', 'لا', 'ولا', 'او', 'ثم',
  'the', 'a', 'an', 'and', 'or', 'of', 'in', 'on', 'with', 'for', 'to', 'my', 'your', 'his', 'her',
  'i', 'you', 'he', 'she', 'we', 'have', 'had', 'has', 'is', 'are', 'was', 'were', 'been', 'for',
  'days', 'day', 'two', 'three', 'week', 'weeks', 'month', 'year', 'today', 'yesterday', 'now',
  'fictional', 'fiction', 'case', 'mild', 'some', 'something', 'it', 'that', 'this', 'there',
]);

/* Stems of the stop words too, because a word is reduced before it is looked up: «على» reduces to
   «عل», and a stop list of the written forms would let it through as content. */
const STOP_STEMS = new Set([...STOP].map((word) => echoStem(word)));

/** The content words of a sentence, as stems, in order, without repeats. */
export function echoWords(text) {
  const out = [];
  const seen = new Set();
  for (const raw of String(text || '').split(/[^\p{L}\p{N}]+/u)) {
    if (!raw) continue;
    if (/^\d+$/.test(raw)) continue;
    const stem = echoStem(raw);
    if (!stem || STOP.has(stem) || STOP_STEMS.has(stem) || seen.has(stem)) continue;
    seen.add(stem);
    out.push(stem);
  }
  return out;
}

/**
 * Whether the model's echo says what the person said.
 *
 * ok means every content word of the echo appears in the person's own words. A word the echo
 * brought in that the person never used is a word the model supplied, and this is the check that
 * refuses it. `missing` names them, so the refusal can be explained rather than asserted.
 */
/**
 * Whether the reading names anything at all.
 *
 * The echo guard cannot catch this one, and that is the point: an answer can repeat the person's
 * words perfectly and then say nothing about them. The served page showed exactly that - a faithful
 * Arabic echo, a summary reading "The patient has a mild complaint", an empty differential - and
 * every guard passed it, because it contradicted nothing. A sentence that reads like a finding and
 * is not one is the same failure as a wrong reading.
 *
 * Two conditions, both deliberately narrow. The reading must name at least one condition, and its
 * words must not all be the words of a form rather than of a finding: "patient", "complaint",
 * "mild", "condition" name nothing, and a reading made only of them has not read the complaint.
 *
 * It is not required to share a word with the complaint. Tried that first, and the existing suite
 * caught it: «التهاب الحلق» is the right reading of «زوري بيوجعني» and shares no word with it,
 * because the clinical name and the person's word for the throat are different words. Refusing
 * correct readings to catch filler is the wrong trade; the body-part guard is what ties a reading
 * to the complaint.
 */
const META = new Set(['patient', 'patients', 'complaint', 'complaints', 'case', 'condition',
  'conditions', 'finding', 'findings', 'mild', 'moderate', 'severe', 'symptom', 'symptoms',
  'presentation', 'clinical', 'picture', 'history', 'unknown', 'unspecified', 'general', 'possible',
  'likely', 'review', 'assessment', 'impression', 'diagnosis', 'diagnoses', 'problem', 'issues',
  'illness', 'sick', 'unwell', 'unclear', 'nonspecific', 'vague', 'simple', 'minor', 'major',
  'مريض', 'شكوى', 'شكوي', 'حالة', 'حاله', 'اعراض', 'عرض',
  'تشخيص', 'احتمال', 'عام', 'بسيط', 'بسيطة', 'خفيف', 'متوسط',
  'شديد', 'محدد', 'غير', 'مبدئي', 'تقييم', 'اشتباه']);
const META_STEMS = new Set([...META].map((word) => echoStem(word)));

export function readingNamesComplaint(reading) {
  const conditions = (reading && Array.isArray(reading.differential) ? reading.differential : [])
    .filter((row) => row && String(row.condition || '').trim());
  if (!conditions.length) return { ok: false, reason: 'no_condition', missing: [], named: [] };
  const words = echoWords([reading.summary || '', ...conditions.map((row) => `${row.condition || ''} ${row.why || ''}`)].join(' '));
  const named = words.filter((word) => !META.has(word) && !META_STEMS.has(word));
  if (!named.length) return { ok: false, reason: 'names_nothing', missing: words.slice(0, 8), named: [] };
  return { ok: true, reason: 'named', missing: [], named };
}

export function echoMatches(echo, story) {
  const said = echoWords(story);
  const echoed = echoWords(echo);
  if (!echoed.length) return { ok: false, missing: [], reason: 'empty_echo' };
  if (!said.length) return { ok: false, missing: echoed, reason: 'empty_story' };
  // One word is the same word as another when one begins with the other and at least three letters
  // agree: «ودن» and «ودنيا» are the same ear, «سخون» and «سخونيه» are the same fever, and «زور» and
  // «ظهر» are nothing to each other. Three letters is the shortest stem that still means something;
  // shorter and every Arabic word starts looking like every other one.
  const same = (a, b) => a === b || (a.length >= 3 && b.startsWith(a)) || (b.length >= 3 && a.startsWith(b));
  const missing = echoed.filter((word) => !said.some((other) => same(word, other)));
  return missing.length ? { ok: false, missing, reason: 'not_said' } : { ok: true, missing: [], reason: 'match' };
}
