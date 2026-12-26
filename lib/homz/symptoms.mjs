// Does the complaint name anything clinical at all?
//
// The failure this exists for: «مش حاسس بنفسي كويس» and "I don't feel well" went to the model, and
// the model answered with heart attack, stroke and liver disease, marked dangerous, under a routine
// banner. A complaint that names no symptom is not a case yet - it is a person saying something is
// wrong - and the page's job there is to ask what is wrong, not to guess.
//
// The list is closed on purpose, and a closed list misses real complaints phrased unusually. That is
// why the refusal asks for the symptom (what hurts, since when, how bad) instead of telling the
// person their words are not clinical: a miss then costs one more exchange, not a dead end.
//
// Matching is by whole token, never by substring. «بنفسي» contains «نفس», and a substring test read
// "I don't feel well" as a breathing complaint - the body-part list has «نفس» in it. Tokens are
// compared after the Arabic conjunction, preposition and article are stripped, because «بدوخ» and
// «ودوخ» are the same dizziness.

const SPLIT = /[^\p{L}\p{N}]+/u;
const tokensOf = (text) => String(text == null ? '' : text).toLowerCase().split(SPLIT).filter(Boolean);

/* Attached letters: و and, ف so, ب in/with, ك like, ل to, and the article ال. Two at most. */
const PREFIXES = ['وال', 'بال', 'فال', 'كال', 'لل', 'ال', 'و', 'ف', 'ب', 'ك', 'ل'];
const formsOf = (token) => {
  const out = [token];
  for (let round = 0; round < 2; round += 1) {
    const current = out[out.length - 1];
    const prefix = PREFIXES.find((p) => current.length > p.length + 2 && current.startsWith(p));
    if (!prefix) break;
    out.push(current.slice(prefix.length));
  }
  return out;
};

/* Symptoms, as stems: the shortest form the word is still recognisably that word. «نفس» is not here
 * on purpose - it is "self" as often as it is "breath", and «ضيق النفس» / «نهجان» carry the meaning
 * without that trap. */
const SYMPTOMS = [
  'pain', 'ache', 'hurt', 'sore', 'fever', 'temperature', 'cough', 'breath', 'breathless',
  'dizz', 'faint', 'nausea', 'vomit', 'sick', 'diarrh', 'constipat', 'rash', 'itch', 'swell',
  'lump', 'bleed', 'blood', 'discharge', 'burn', 'numb', 'tingl', 'weak', 'tired', 'fatigue',
  'weight', 'appetite', 'thirst', 'palpitat', 'fall', 'fell', 'collaps', 'seizure', 'shak',
  'chill', 'sweat', 'headache', 'migraine', 'cramp', 'spasm', 'stiff', 'tremor', 'insomnia',
  'sleep', 'swallow', 'hearing', 'vision', 'urine', 'pee',
  'وجع', 'الم', 'ألم', 'صداع', 'شقيق', 'دوخ', 'دوار', 'سخون', 'حرار', 'كح', 'نهجان', 'ضيق',
  'ترجيع', 'قيء', 'استفراغ', 'اسهال', 'إسهال', 'امساك', 'إمساك', 'طفح', 'هرش', 'ورم', 'تورم',
  'وارم', 'نزيف', 'صديد', 'حرقان', 'تنميل', 'وخز', 'تعب', 'ارهاق', 'إرهاق', 'عطش', 'عرق',
  'رعش', 'رجف', 'تشنج', 'مغص', 'تقلص', 'تيبس', 'وقوع', 'وقع', 'اغماء', 'إغماء', 'غثيان',
  'بلع', 'سعال', 'حساسي', 'بحة', 'جفاف', 'نوم', 'شهية', 'بول', 'تبول', 'سمع', 'نظر', 'رؤية',
];

/* Body parts, matched on the token as written. No prefix stripping here: stripping «ب» off «بنفسي»
 * leaves «نفسي», which begins with the «نفس» that means breath, and that is the trap this file
 * exists to avoid. «صدري» still matches «صدر» because it begins with it. */
const PARTS = [
  'head', 'chest', 'throat', 'back', 'stomach', 'belly', 'abdomen', 'ear', 'eye', 'tooth',
  'teeth', 'knee', 'arm', 'leg', 'shoulder', 'skin', 'neck', 'hip', 'joint', 'muscle', 'nose',
  'mouth', 'tongue', 'jaw', 'finger', 'toe', 'foot', 'ankle', 'wrist', 'elbow', 'lung', 'heart',
  'kidney', 'liver', 'bladder', 'spine', 'breast', 'testicle', 'pelvis',
  'راس', 'صدر', 'زور', 'حلق', 'ظهر', 'بطن', 'معدة', 'ودن', 'اذن', 'أذن', 'عين', 'سن', 'ضرس',
  'ركب', 'دراع', 'ذراع', 'ساق', 'رجل', 'كتف', 'جلد', 'رقب', 'ركبة', 'مفصل', 'عضل', 'انف', 'أنف',
  'فم', 'لسان', 'فك', 'صبع', 'اصبع', 'إصبع', 'كعب', 'كوع', 'رسغ', 'رئة', 'قلب', 'كلى', 'كبد',
  'مثانة', 'عمود', 'ثدي', 'خصية', 'حوض', 'ضهر',
];

const starts = (token, stem) => token.startsWith(stem);
const SYMPTOM = (token) => formsOf(token).some((form) => SYMPTOMS.some((stem) => starts(form, stem)));
const PART = (token) => PARTS.some((stem) => starts(token, stem));

/** The words in a complaint that name a symptom or a body part, in order, without repeats. */
export function clinicalWords(text) {
  const found = [];
  for (const token of tokensOf(text)) {
    if (SYMPTOM(token) || PART(token)) {
      if (!found.includes(token)) found.push(token);
    }
  }
  return found;
}

/** Whether the complaint names anything a page can act on. */
export function namesSymptom(text) {
  return clinicalWords(text).length > 0;
}
