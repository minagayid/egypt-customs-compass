// Red-flag screening for the words a person types about themselves.
//
// This is deliberately not a model. A model that answers "is this an emergency"
// in one breath is a model that can answer it wrongly in one breath, and this
// line decides whether somebody waits three months or goes to a hospital today.
// So the check is a fixed table of warning patterns, matched on normalized text
// in Arabic (including Egyptian colloquial) and English. It is auditable, it is
// free, it answers in microseconds, and when it is wrong it is wrong in a way
// somebody can read and correct.
//
// Two rules of the house:
//   - It only ever escalates. Nothing in here can talk a person out of seeking
//     care, and no phrase list can prove a case is safe.
//   - It says what it is. The banner is a prompt to seek care, not a diagnosis,
//     and the copy says plainly that a fixed list cannot catch everything.
//
// A match is evidence about words, never about a person: the level it returns is
// the loudest thing the words support, and "routine" here means only "none of
// these patterns were found".

const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';

/**
 * Text as the matcher sees it: lower case, no Arabic diacritics or tatweel,
 * alef and yaa and taa-marbuta folded to one form each, Arabic-Indic digits to
 * ASCII, and every run of punctuation collapsed to a single space. Folding is
 * what lets "أتنفس" and "اتنفس" be the same word, which is the difference
 * between catching a sentence and missing it.
 */
export function normalize(value) {
  return String(value == null ? '' : value)
    .toLowerCase()
    .replace(/[\u0610-\u061a\u064b-\u065f\u0670\u06d6-\u06ed\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/[٠-٩]/g, (d) => String(AR_DIGITS.indexOf(d)))
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

// Phrases are written the way a person writes them and normalized here, so the
// table below stays readable to the person reviewing it.
const p = (list) => list.map(normalize).filter(Boolean);

/**
 * Each rule is a conjunction of groups; every group has to match at least one
 * of its phrases. One group means "any of these", two groups mean "this and
 * that", which is how "chest pain" stays routine-ish on its own and becomes an
 * emergency next to breathlessness.
 */
export const RULES = [
  {
    id: 'chest-pain-with-features',
    level: 'emergency',
    groups: [
      ['وجع في صدري', 'الم في صدري', 'ألم في صدري', 'صدري بيوجعني', 'وجع في صدري', 'بصدري وجع', 'وجع بصدري', 'ضغط على صدري', 'حاسس بثقل على صدري', 'حاجة واقفة على صدري', 'chest pain', 'pain in my chest', 'chest tightness', 'pressure in my chest'],
      ['ضيق نفس', 'ضيق في النفس', 'مش قادر أتنفس', 'مش قادر اخد نفسي', 'نفسي قصير', 'نفسي بيتقطع', 'بلهث', 'بنهج', 'عرق بارد', 'بيطلع في دراعي', 'في دراعي الشمال', 'في فكي', 'غثيان', 'shortness of breath', 'breathless', 'sweating', 'cold sweat', 'radiating', 'my arm', 'my jaw'],
    ],
    ar: 'ألم في الصدر مع ضيق نفس أو عرق بارد أو ألم بيمتد للدراع أو الفك',
    en: 'chest pain with breathlessness, sweating, or pain spreading to the arm or jaw',
  },
  {
    id: 'severe-breathlessness',
    level: 'emergency',
    groups: [
      ['مش قادر أتنفس', 'مش قادر اخد نفسي', 'نفسي واقف', 'بلهث وأنا ساكن', 'بنهج وأنا ساكن', 'مش قادر أتكلم من التعب', 'cant breathe', 'cannot breathe', 'gasping for air', 'struggling to breathe', 'cannot speak from breathlessness'],
    ],
    ar: 'ضيق نفس شديد وهو ساكن',
    en: 'severe breathlessness at rest',
  },
  {
    id: 'stroke-signs',
    level: 'emergency',
    groups: [
      ['وشي مايل', 'نص وشي واقع', 'وشي اتلخبط', 'مش قادر أتكلم', 'كلامي متلخبط', 'لساني تقل', 'مش قادر أحرك دراعي', 'دراعي وقع', 'تنميل في نص جسمي', 'نص جسمي مش حاسس بيه', 'شلل مفاجئ', 'face drooping', 'slurred speech', 'cant move my arm', 'weakness on one side', 'numb on one side'],
    ],
    ar: 'علامات جلطة: وش مايل، أو كلام متلخبط، أو ضعف في نص الجسم',
    en: 'stroke signs: face drooping, slurred speech, or weakness on one side',
  },
  {
    id: 'anaphylaxis',
    level: 'emergency',
    groups: [
      ['تورم في وشي', 'وشي وارم', 'لساني وارم', 'زوري بيتقفل', 'تورم في زوري', 'ضيق نفس بعد دوا', 'ضيق نفس بعد أكل', 'حساسية شديدة وضيق نفس', 'anaphylaxis', 'throat closing', 'swollen lips', 'swollen tongue', 'allergic reaction and breathless'],
    ],
    ar: 'تورم في الوش أو اللسان أو الزور، أو ضيق نفس بعد دوا أو أكل',
    en: 'swelling of the face, tongue or throat, or breathlessness after a medicine or food',
  },
  {
    id: 'bleeding',
    level: 'emergency',
    groups: [
      ['نزيف مش بيقف', 'نزيف شديد', 'دم كتير', 'بتقيأ دم', 'دم في القيء', 'دم في البراز', 'دم مع البراز', 'نزيف من الشرج', 'bleeding heavily', 'bleeding wont stop', 'vomiting blood', 'blood in stool', 'blood in vomit'],
    ],
    ar: 'نزيف شديد أو دم في القيء أو البراز',
    en: 'heavy bleeding, or blood in vomit or stool',
  },
  {
    id: 'consciousness',
    level: 'emergency',
    groups: [
      ['فقدت الوعي', 'أغمى عليا', 'اغمي عليا', 'وقعت ومش فاكر', 'جالي تشنجات', 'تشنجات', 'passed out', 'lost consciousness', 'seizure', 'fit', 'unresponsive'],
    ],
    ar: 'فقدان وعي أو تشنجات',
    en: 'loss of consciousness or a seizure',
  },
  {
    id: 'suicide-risk',
    level: 'emergency',
    groups: [
      ['عايز أموت', 'عاوز أموت', 'هأذي نفسي', 'هاذي نفسي', 'بفكر في الانتحار', 'انتحار', 'أقتل نفسي', 'مش عايز أكمل', 'suicide', 'kill myself', 'end my life', 'self harm', 'hurt myself'],
    ],
    ar: 'كلام عن إيذاء النفس أو الانتحار',
    en: 'thoughts of suicide or self-harm',
  },
  {
    id: 'sudden-worst-headache',
    level: 'emergency',
    groups: [
      ['أسوأ صداع في حياتي', 'صداع مفاجئ شديد', 'صداع فجأة زي الضربة', 'worst headache of my life', 'thunderclap headache', 'sudden severe headache'],
    ],
    ar: 'صداع مفاجئ شديد، أسوأ صداع في العمر',
    en: 'a sudden, severe headache, the worst of your life',
  },
  {
    id: 'pregnancy-bleeding',
    level: 'emergency',
    groups: [
      ['حامل', 'pregnant', 'pregnancy'],
      ['نزيف', 'دم', 'bleeding', 'spotting'],
    ],
    ar: 'نزيف في الحمل',
    en: 'bleeding in pregnancy',
  },
  {
    id: 'testicular-pain-sudden',
    level: 'emergency',
    groups: [
      ['خصيتي', 'الخصية', 'testicle', 'testicular'],
      ['وجع', 'الم', 'ألم', 'pain'],
      ['مفاجئ', 'فجأة', 'من غير مقدمات', 'sudden', 'out of nowhere'],
    ],
    ar: 'وجع مفاجئ في الخصية',
    en: 'sudden pain in a testicle',
  },
  {
    id: 'head-injury',
    level: 'urgent',
    groups: [
      ['خبطت في دماغي', 'ضربة على دماغي', 'وقعت على دماغي', 'head injury', 'hit my head', 'bang on the head'],
      ['ترجيع', 'أغمى', 'نعسان', 'مش شايف كويس', 'vomiting', 'passed out', 'drowsy', 'blurred vision'],
    ],
    ar: 'ضربة على الراس مع ترجيع أو نعاس أو فقدان وعي',
    en: 'a head injury with vomiting, drowsiness, or passing out',
  },
  {
    id: 'abdominal-rigid',
    level: 'urgent',
    groups: [
      ['بطني ناشفة', 'بطني صلبة', 'بطني زي الحجر', 'وجع في بطني شديد ومش قادر أتحرك', 'rigid abdomen', 'stomach like a board', 'severe abdominal pain'],
    ],
    ar: 'وجع بطن شديد والبطن ناشفة',
    en: 'severe abdominal pain with a hard abdomen',
  },
  {
    id: 'cant-keep-fluids',
    level: 'urgent',
    groups: [
      ['مش قادر أشرب', 'بترجع كل حاجة', 'بترجع أي حاجة', 'مش قادر آكل ولا أشرب', 'cant keep fluids', 'cannot keep anything down', 'vomiting everything'],
    ],
    ar: 'مش قادر يشرب أو بترجع كل حاجة',
    en: 'cannot keep fluids down',
  },
  {
    id: 'breathless',
    level: 'urgent',
    groups: [
      ['ضيق نفس', 'ضيق في النفس', 'نفسي قصير', 'نفسي بيتقطع', 'بلهث', 'بنهج', 'shortness of breath', 'breathless', 'short of breath'],
    ],
    ar: 'ضيق نفس',
    en: 'breathlessness',
  },
  {
    id: 'chest-pain',
    level: 'urgent',
    groups: [
      ['وجع في صدري', 'الم في صدري', 'ألم في صدري', 'صدري بيوجعني', 'بصدري وجع', 'وجع بصدري', 'ضغط على صدري', 'chest pain', 'pain in my chest', 'chest tightness'],
    ],
    ar: 'ألم في الصدر',
    en: 'chest pain',
  },
];

// Arabic attaches its prepositions and its article to the front of a word, so
// "ضيق نفس" is written "ضيق في النفس" or "بضيق نفس" by different people on the
// same day. Matching therefore tolerates one of these prefixes on a word of
// three letters or more, and only on Arabic words: it is what makes "بضيق في
// النفس" find the same rule as "ضيق نفس", and the three-letter floor is what
// keeps "دم" from matching inside "قدم".
const AR_PREFIXES = ['ال', 'بال', 'وال', 'فال', 'لل', 'و', 'ف', 'ب', 'ل', 'ك'];
const ARABIC_WORD = /[\u0600-\u06ff]/;

export function wordMatches(hay, needle) {
  if (hay === needle) return true;
  if (!ARABIC_WORD.test(needle) || needle.length < 3) return false;
  for (const prefix of AR_PREFIXES) {
    if (hay === prefix + needle) return true;
    if (needle.startsWith(prefix) && hay === needle.slice(prefix.length)) return true;
  }
  return false;
}

/* A symptom a person has just denied is not a symptom. "No chest pain" matched the chest-pain
   pattern and told the reader to seek urgent care for something they said they do not have,
   which is the fastest way to teach somebody to ignore the banner.

   The check is deliberately narrow. A negator counts only when it sits immediately before the
   phrase, or one word before through a short list of fillers ("any", "signs of", "history of",
   "عندي"). Anything further back is treated as unrelated, so "not sure but chest pain" still
   fires. A sentence that mentions the symptom twice, once denied and once not, fires: a false
   alarm is safer than a missed one, and only the positive mention has to survive. */
const NEGATORS = new Set(['no', 'not', 'without', 'denies', 'denied', 'never', 'none', 'مش', 'مفيش', 'بدون', 'بلا', 'نفي', 'معدش']);
const NEGATOR_PAIRS = [['من', 'غير'], ['لا', 'يوجد'], ['free', 'of'], ['ruled', 'out'], ['never', 'had'], ['no', 'signs'], ['no', 'evidence'], ['no', 'history'], ['لا', 'يوجد']];
const FILLERS = new Set(['any', 'signs', 'sign', 'symptoms', 'symptom', 'evidence', 'history', 'of', 'عندي', 'عندى', 'فيه', 'اي']);

const CONTRAST = new Set(['but', 'however', 'although', 'though', 'except', 'بس', 'لكن', 'الا', 'إلا']);
const NEGATOR_AFTER = [['ruled', 'out'], ['نفي'], ['excluded'], ['negative'], ['مش', 'موجود']];

/* Scoped like a reader scopes it: a negator reaches forward through the rest of its clause and
   stops at a contrast word. "Denies chest pain and shortness of breath" denies both; "not sure
   what it is, but chest pain" denies nothing after the but. A phrase can also be denied from
   behind - "chest pain ruled out". */
function negatedAt(tokens, start, length = 1) {
  for (const pair of NEGATOR_AFTER) {
    const at = start + length;
    if (at + pair.length > tokens.length) continue;
    if (pair.every((w, i) => wordMatches(tokens[at + i], w))) return true;
  }
  for (let back = 1; back <= 6; back++) {
    const at = start - back;
    if (at < 0) break;
    if (CONTRAST.has(tokens[at])) return false;
    if (NEGATORS.has(tokens[at])) return true;
    for (const pair of NEGATOR_PAIRS) {
      const pAt = at - pair.length + 1;
      if (pAt < 0) continue;
      if (pair.every((w, i) => wordMatches(tokens[pAt + i], w))) return true;
    }
  }
  return false;
}

function phraseMatches(tokens, phrase) {
  if (!phrase.length) return false;
  for (let start = 0; start + phrase.length <= tokens.length; start++) {
    let hit = true;
    for (let i = 0; i < phrase.length; i++) {
      if (!wordMatches(tokens[start + i], phrase[i])) { hit = false; break; }
    }
    if (hit && !negatedAt(tokens, start, phrase.length)) return true;
  }
  return false;
}

const tokens = (value) => normalize(value).split(' ').filter(Boolean);

// Compiled once per isolate: normalized phrases, grouped.
const COMPILED = RULES.map((rule) => ({
  ...rule,
  groups: rule.groups.map((group) => p(group).map((phrase) => phrase.split(' ').filter(Boolean))),
}));

export const EMERGENCY_NUMBERS = {
  eg: '123',
  eu: '112',
  us: '911',
  uk: '999',
};

export function emergencyLine(lang) {
  if (lang === 'ar') {
    return 'اتصل بـ123 دلوقتي لو انت في مصر (112 في أوروبا، 911 في أمريكا وكندا، 999 في بريطانيا)، أو روح أقرب استقبال طوارئ. ما تستناش الاستمارة دي ولا المراجعة ولا الموعد.';
  }
  return 'Call 123 now if you are in Egypt (112 in the EU, 911 in the US and Canada, 999 in the UK), or go to the nearest emergency department. Do not wait for this form, for a review, or for your appointment.';
}

export function urgentLine(lang) {
  if (lang === 'ar') {
    return 'الكلام ده محتاج رعاية النهاردة. كلّم دكتور أو عيادة النهاردة بدل ما تستنى الموعد، ولو الحالة زادت اتصل بالإسعاف.';
  }
  return 'This may need care today. Contact a doctor or a clinic today rather than waiting for your appointment, and if it gets worse call the emergency number.';
}

// Said with every banner, in both levels, because the check is a word list and
// a word list is not a clinician.
export function caveat(lang) {
  if (lang === 'ar') {
    return 'ده تنبيه إنك تدور على رعاية، مش تشخيص. بيدوّر على كلمات معيّنة في قايمة ثابتة، بالعربي والإنجليزي، ومش بيمسك كل حاجة. لو قلقان، روح اطمن حتى لو مفيش تنبيه.';
  }
  return 'This is a prompt to seek care, not a diagnosis. It matches your words against a fixed list of warning patterns, in Arabic and English. It cannot catch everything, and it is not a substitute for a clinician. If you are worried, seek care even if nothing is flagged.';
}

/**
 * Screen one piece of free text.
 *
 * `age` is the age band when the page knows it (the infant rule needs it), and
 * `lang` only chooses the language of the line the page will show; the matching
 * itself always runs on both languages, because people mix them in one sentence
 * and a person writing English about chest pain is not less urgent.
 */
export function screen(text, options = {}) {
  const words = tokens(text);
  const haystack = ' ' + words.join(' ') + ' ';
  const matches = [];
  for (const rule of COMPILED) {
    let all = true;
    let phrase = '';
    for (const group of rule.groups) {
      const hit = group.find((candidate) => phraseMatches(words, candidate));
      if (!hit) { all = false; break; }
      if (!phrase) phrase = hit.join(' ');
    }
    if (all) matches.push({ id: rule.id, level: rule.level, phrase, ar: rule.ar, en: rule.en });
  }

  // The infant rule needs the age band, so it cannot live in the table above.
  const band = String(options.age || '');
  if (band === '0-1') {
    const fever = words.findIndex((w) => /^(سخونيه|سخونه|حراره|حمي|fever|temperature)$/.test(w));
    if (fever >= 0 && !negatedAt(words, fever)) {
      matches.push({ id: 'infant-fever', level: 'urgent', phrase: 'fever in a baby under one', ar: 'سخونية في طفل تحت سنة', en: 'fever in a baby under one' });
    }
  }

  const level = matches.some((m) => m.level === 'emergency') ? 'emergency'
    : matches.length ? 'urgent' : 'routine';
  return { level, matches, screened_at: new Date().toISOString() };
}

export function triageLine(level, lang) {
  if (level === 'emergency') return emergencyLine(lang);
  if (level === 'urgent') return urgentLine(lang);
  return '';
}
