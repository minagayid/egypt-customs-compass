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
      ['وشي مايل', 'نص وشي واقع', 'وشي اتلخبط', 'مش قادر أتكلم', 'كلامي متلخبط', 'لساني تقل', 'مش قادر أحرك دراعي', 'دراعي وقع', 'تنميل في نص جسمي', 'نص جسمي مش حاسس بيه', 'شلل مفاجئ', 'face drooping', 'face is drooping', 'my face is drooping', 'one side of my face', 'slurred speech', 'speech is slurred', 'my speech is slurred', 'cant move my arm', 'weakness on one side', 'numb on one side'],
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
      ['فقدت الوعي', 'أغمى عليا', 'اغمي عليا', 'وقعت ومش فاكر', 'تشنجات', 'passed out', 'lost consciousness', 'seizure', 'fit', 'unresponsive'],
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

   The other direction is worse, and the first version of this guard had it: a negator that
   reached back across a sentence silenced a plain mention. "No fever. Chest pain now." came
   back routine, and so did "I do not have a cough. I have chest pain." and «مفيش سخونية. عندي
   وجع في صدري». A missed alarm is the one failure this page cannot have.

   So the scope is read the way a clinician reads a note, and it is the same scope the symptom
   reader in negation.mjs uses, because the two cannot be allowed to disagree:
     - a cue covers the rest of its sentence, including a list ("no fever, no cough");
     - a contrast ends it ("no chest pain but chest pain on stairs");
     - an affirmation ends it ("no fever and I have a cough");
     - two cues in a row affirm ("not without chest pain");
     - a denial followed by a plain mention fires ("no chest pain, chest pain started");
     - "مش قادر" negates the ability, which is the symptom itself, not a denial of it.
   A phrase can also be denied from behind ("chest pain ruled out"), which is its own table. */
const NEGATORS = new Set(['no', 'not', 'without', 'denies', 'denied', 'deny', 'never', 'none', 'nor', 'neither',
  'dont', 'doesnt', 'didnt', 'isnt', 'arent', 'wasnt', 'werent', 'hasnt', 'havent', 'hadnt',
  'negative', 'absent', 'absence',
  'مش', 'مفيش', 'مافيش', 'بدون', 'بلا', 'نفي', 'معدش', 'لا', 'ولا', 'غير', 'مو']);
const NEGATOR_PAIRS = [['من', 'غير'], ['لا', 'يوجد'], ['ما', 'فيه'], ['ما', 'فيش'], ['free', 'of'], ['ruled', 'out'],
  ['never', 'had'], ['no', 'signs'], ['no', 'evidence'], ['no', 'history'], ['don', 't'], ['doesn', 't'], ['didn', 't'], ['isn', 't'], ['aren', 't']];
const FILLERS = new Set(['any', 'signs', 'sign', 'symptoms', 'symptom', 'evidence', 'history', 'of', 'عندي', 'عندى', 'فيه', 'اي']);

const CONTRAST = new Set(['but', 'however', 'although', 'though', 'except', 'بس', 'لكن', 'الا', 'إلا']);
const NEGATOR_AFTER = [['ruled', 'out'], ['نفي'], ['excluded'], ['negative'], ['مش', 'موجود']];

// A cue in front of one of these negates an ability, not a symptom: «مش قادر أتنفس» is the
// symptom itself.
const ABILITY = new Set(['قادر', 'قادره', 'قادرين', 'اقدر', 'تقدر', 'نقدر', 'اتحمل', 'تتحمل', 'able', 'manage', 'tolerate']);

// An affirmation ends the scope too: "no fever and I have a cough" is one absent symptom and
// one present one.
// A sentence that starts a new statement after a comma is a report, not a list: "no chest
// pain, I am vomiting blood" is one denial and one finding. The subject words are what marks
// the new statement, and a negated list ("no fever, no cough") has none of them.
const TERMINATORS = new Set(['i', 'im', 'am', 'my', 'he', 'she', 'they', 'we', 'you', 'your', 'his', 'her', 'their', 'our', 'there',
  'have', 'has', 'had', 'having', 'with', 'reports', 'reported', 'experiencing', 'feels', 'felt',
  'started', 'start', 'starts', 'began', 'begins', 'developed', 'came', 'comes', 'returned',
  'عنده', 'عندها', 'عندهم', 'معايا', 'معاي', 'حاسس', 'حاسه', 'بحس', 'بيجيلي', 'جالي', 'جاتلي', 'بدا', 'بدات', 'يوجد', 'موجود', 'رجع', 'رجعت']);

// A mention followed by an onset verb is a report, whatever came before it in the sentence.
const ONSET = new Set(['started', 'start', 'starts', 'began', 'begin', 'begins', 'returned', 'came', 'back', 'جالي', 'جاتلي', 'بدا', 'بدات', 'رجع', 'رجعت']);

// Sentence ends only: a comma is how a denied list is written ("no fever, no cough"), so it
// cannot end the scope.
const CLAUSE_SPLIT = /[.!?؟;؛\n]+/;

// Arabic attaches و (and) to the next word, so «وكحة» is «و» + «كحة».
function bare(token) {
  return /^و[\u0600-\u06ff]{2,}$/.test(token) ? token.slice(1) : token;
}

function clauses(text) {
  return String(text == null ? '' : text)
    .split(CLAUSE_SPLIT)
    .map((part) => part && part.trim())
    .filter(Boolean)
    .map((part) => normalize(part).split(' ').filter(Boolean));
}

// For each word in a sentence, whether a denial is in scope at that word.
function clauseStates(words) {
  const states = new Array(words.length).fill(false);
  let negated = false;
  let doubleNegated = false;
  let lastWasCue = false;
  let pending = false;
  for (let i = 0; i < words.length; i++) {
    const word = bare(words[i]);
    const next = words[i + 1];
    const bigram = NEGATOR_PAIRS.find(([a, b]) => a === word && b === bare(next));
    if (CONTRAST.has(word)) { negated = false; doubleNegated = false; lastWasCue = false; pending = false; continue; }
    const isCue = NEGATORS.has(word) || Boolean(bigram);
    if (!isCue && TERMINATORS.has(word)) {
      if (!pending) { negated = false; doubleNegated = false; }
      lastWasCue = false;
      continue;
    }
    if (isCue) {
      const afterCue = bigram ? words[i + 2] : next;
      if (ABILITY.has(afterCue)) { lastWasCue = false; i += bigram ? 1 : 0; continue; }
      if (lastWasCue) { doubleNegated = true; negated = false; }
      else { negated = true; doubleNegated = false; }
      lastWasCue = true;
      pending = true;
      if (bigram) i += 1;
      continue;
    }
    lastWasCue = false;
    if (FILLERS.has(word)) continue;
    pending = false;
    states[i] = negated && !doubleNegated;
  }
  return states;
}

// Denied from behind: "chest pain ruled out", «الوجع نفي».
function deniedAfter(words, at) {
  for (const pair of NEGATOR_AFTER) {
    if (at + pair.length > words.length) continue;
    if (pair.every((w, i) => wordMatches(words[at + i], w))) return true;
  }
  return false;
}

/**
 * Whether a phrase is denied wherever it appears, and whether it is ever said plainly.
 * `positive` is what a warning needs: at least one mention that is not inside a denial.
 */
function phrasePolarity(text, phrase) {
  let positive = false;
  if (!phrase || !phrase.length) return false;
  for (const words of clauses(text)) {
    const states = clauseStates(words);
    for (let start = 0; start + phrase.length <= words.length; start++) {
      let hit = true;
      for (let i = 0; i < phrase.length; i++) {
        if (!wordMatches(words[start + i], phrase[i])) { hit = false; break; }
      }
      if (!hit) continue;
      if (deniedAfter(words, start + phrase.length)) continue;
      if (!states[start]) { positive = true; continue; }
      const after = words.slice(start + phrase.length, start + phrase.length + 3).map(bare);
      if (after.some((word) => ONSET.has(word))) positive = true;
    }
  }
  return positive;
}

function phraseMatches(text, phrase) {
  return phrasePolarity(text, phrase);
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
      const hit = group.find((candidate) => phraseMatches(text, candidate));
      if (!hit) { all = false; break; }
      if (!phrase) phrase = hit.join(' ');
    }
    if (all) matches.push({ id: rule.id, level: rule.level, phrase, ar: rule.ar, en: rule.en });
  }

  // The infant rule needs the age band, so it cannot live in the table above.
  const band = String(options.age || '');
  if (band === '0-1') {
    const fever = words.findIndex((w) => /^(سخونيه|سخونه|حراره|حمي|fever|temperature)$/.test(w));
    if (fever >= 0 && phrasePolarity(text, [words[fever]])) {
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
