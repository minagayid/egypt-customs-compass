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

import { readableByPatternList } from './language-guard.mjs';

const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';

/**
 * Text as the matcher sees it: lower case, no Arabic diacritics or tatweel,
 * alef and yaa and taa-marbuta folded to one form each, Arabic-Indic digits to
 * ASCII, and every run of punctuation collapsed to a single space. Folding is
 * what lets "أتنفس" and "اتنفس" be the same word, which is the difference
 * between catching a sentence and missing it.
 */
export function normalize(value) {
  const text = String(value == null ? '' : value)
    .toLowerCase()
    .replace(/[\u0610-\u061a\u064b-\u065f\u0670\u06d6-\u06ed\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/[٠-٩]/g, (d) => String(AR_DIGITS.indexOf(d)))
    /* A contraction is one word, not two: "hasn't stopped" and "has not stopped" are the same
       statement, and splitting the apostrophe into a space turned the first into "hasn t stopped",
       which matched no phrase in the table. The vocabulary below already writes contractions without
       the apostrophe (dont, cant, wont), so folding is what makes the two spellings agree. */
    .replace(/n['\u2019]t\b/g, 'nt')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
  return text;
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
  // ---------------------------------------------------------------- dental
  // The list had no dental content at all. A mutation audit sent six dental cases to the
  // served page and five came back routine with no pattern matched: a spreading facial
  // infection with a fever, swelling under the jaw with trismus, bleeding after an
  // extraction that would not stop, a knocked-out front tooth, and a throbbing molar.
  // A dental product that calls a spreading dental infection routine is worse than one that
  // abstains, because it looks like an answer.
  //
  // Two rules of the house apply here as everywhere: the pattern is words, not a diagnosis,
  // and it only ever escalates.
  {
    id: 'dental-airway',
    level: 'emergency',
    groups: [
      ['ورم في وشي', 'وشي وارم', 'وشي متورم', 'وجهي وارم', 'وجهي متورم', 'يتورم', 'بتورم', 'متورم', 'منتفخ', 'ورم في الخد', 'خدي وارم', 'ورم في اللثة', 'ورم في لثتي', 'اللثة وارمة', 'لثتي وارمة', 'لثتي منتفخة', 'تورم في لثتي', 'ورم في اللثة عندي', 'ورم حوالين الضرس', 'ورم حوالين ضرسي', 'تورم في رقبتي وفكي', 'ورم في رقبتي وفكي', 'فكي ورقبتي وارمين', 'رقبتي وفكي وارمين', 'بينزل من فكي لرقبتي', 'تورم بينزل من فكي لرقبتي', 'ورم بينزل من فكي لرقبتي', 'من فكي لرقبتي', 'من فكي على رقبتي', 'بينزل من الفك للرقبة', 'من الفك للرقبة', 'swelling from my jaw to my neck', 'swelling from my jaw down to my neck', 'from my jaw to my neck', 'swelling in my jaw and neck', 'swelling in my neck and jaw', 'my jaw and my neck are swollen',
       // 25 December, SDCEP Emergency: the same swelling said without the second possessive.
       'my jaw and neck are swollen', 'jaw and neck are swollen', 'swelling from the jaw to the neck', 'ورم حواليه', 'ورم حوالين سني', 'ورم فوق الضرس', 'ورم فوق ضرسي', 'ورم تحت الضرس', 'ورم تحت ضرسي', 'ورم جنب الضرس', 'ورم جنب ضرسي', 'تورم حوالين الضرس', 'ورم تحت الفك', 'ورم تحت بقي', 'ورم في بقي', 'ورم في الفك', 'swelling in my face', 'swelling of my face', 'my face is swelling', 'my face is swollen', 'facial swelling', 'swollen face', 'swollen cheek', 'my cheek is swollen', 'swelling around the tooth', 'swelling around my tooth', 'swelling over the tooth', 'swelling above the tooth', 'swelling below the tooth', 'swelling beside the tooth', 'swelling next to the tooth', 'swollen gum', 'my gum is swollen', 'swelling under my jaw', 'swelling under my chin', 'swelling in my mouth', 'swelling of the floor of my mouth', 'swelling around the tooth', 'swelling around my tooth', 'swelling over the tooth', 'swelling above the tooth', 'swelling below the tooth', 'swelling beside the tooth', 'swelling next to the tooth'],
      ['مش قادر أتنفس', 'ضيق نفس', 'مش قادر أبلع', 'صعوبة في البلع', 'البلع صعب', 'مش قادر أفتح بقي', 'بقي مقفول', 'مقفول بقي', 'بقي مش بيفتح', 'مش بيفتح بقي', 'الفك مقفول', 'الفك مش بيفتح', 'difficulty breathing', 'cannot breathe', 'cant breathe', 'difficulty swallowing',
       // 25 December, SDCEP Emergency (airway concern): the plain form.
       'hard to swallow', 'hard to open my mouth', 'hard to open the mouth', 'cannot swallow', 'cant swallow', 'it hurts to swallow', 'painful swallowing', 'cannot open my mouth', 'cant open my mouth', 'my jaw is locked', 'locked jaw', 'trismus', 'jaw wont open'],
    ],
    ar: 'ورم في الوش أو تحت الفك مع صعوبة في التنفس أو البلع أو فتح البق',
    en: 'swelling of the face or under the jaw with difficulty breathing, swallowing, or opening the mouth',
  },
  {
    id: 'dental-spreading-infection',
    level: 'emergency',
    groups: [
      ['ورم في وشي', 'وشي وارم', 'وشي متورم', 'ورم في الخد', 'خدي وارم', 'ورم في اللثة', 'ورم في لثتي', 'اللثة وارمة', 'لثتي وارمة', 'لثتي منتفخة', 'تورم في لثتي', 'ورم في اللثة عندي', 'ورم حوالين الضرس', 'ورم حوالين ضرسي', 'تورم في رقبتي وفكي', 'ورم في رقبتي وفكي', 'فكي ورقبتي وارمين', 'رقبتي وفكي وارمين', 'بينزل من فكي لرقبتي', 'تورم بينزل من فكي لرقبتي', 'ورم بينزل من فكي لرقبتي', 'من فكي لرقبتي', 'من فكي على رقبتي', 'بينزل من الفك للرقبة', 'من الفك للرقبة', 'swelling from my jaw to my neck', 'swelling from my jaw down to my neck', 'from my jaw to my neck', 'swelling in my jaw and neck', 'swelling in my neck and jaw', 'my jaw and my neck are swollen', 'swelling from the jaw to the neck', 'ورم حواليه', 'ورم حوالين سني', 'ورم فوق ضرسي', 'ورم تحت ضرسي', 'ورم جنب ضرسي', 'ورم فوق الضرس', 'ورم تحت الضرس', 'ورم جنب الضرس', 'تورم في اللثة', 'ورم تحت الفك', 'ورم تحت بقي', 'ورم في بقي', 'ورم في الفك', 'swelling in my face', 'swelling of my face', 'وشي ورم', 'وشي فيه ورم', 'my face is swelling', 'my face is swollen', 'facial swelling', 'swollen face', 'swollen cheek', 'my cheek is swollen', 'swollen gum', 'my gum is swollen', 'swelling under my jaw', 'swelling under my chin', 'swelling in my mouth', 'swelling of the floor of my mouth', 'swelling around the tooth', 'swelling around my tooth', 'swelling over the tooth', 'swelling above the tooth', 'swelling below the tooth', 'swelling beside the tooth', 'swelling next to the tooth'],
      ['سخونية', 'حرارة', 'حمي', 'fever', 'temperature of 39', '39 degrees', 'high temperature', 'قشعريرة', 'رعشة', 'رجفة', 'بردان', 'بردانة', 'حاسس ببرد', 'هزيان', 'chills', 'shivering', 'shivery', 'rigors', 'lethargy', 'lethargic', 'dehydrated',
       // 25 December, SDCEP Emergency (systemic illness): a high temperature said as «حرارتي عالية».
       'حرارتي عالية', 'حرارتي عاليه', 'حرارة عالية', 'سخونية عالية',
       // 25 December, NHS dental abscess (symptoms of an abscess: "a high temperature"): the same
       // fact said as a body temperature rather than as a fever. «my temperature is high» and
       // «حرارتي مرتفعة» are how the sentence arrives when nobody says the word "fever".
       'my temperature is high', 'temperature is high', 'my temperature is up', 'temperature is up',
       'high fever', 'حرارتي مرتفعة', 'حرارتي مرتفعه', 'عندي حرارة', 'حرارة جسمي عالية'],
    ],
    ar: 'ورم في الوش أو تحت الفك مع سخونية',
    en: 'swelling of the face or under the jaw with a fever',
  },
  // Difficulty opening the mouth beside a swelling, which the trismus rule alone called urgent.
  //
  // Source: NHS, "Dental abscess", the immediate-action list - call 999 or go to A&E if you "have a
  // lot of swelling in your mouth" or "are finding it hard to open your mouth". The same page lists
  // a swollen face or jaw and difficulty opening the mouth among the symptoms of an abscess that
  // needs urgent treatment. SDCEP's Emergency Care carries the same combination as a spreading
  // oro-facial infection.
  //
  // Two groups, because neither half carries this level on its own: a locked jaw with nothing else
  // in the sentence is urgent (the trismus rule), and a swelling with nothing else belongs to the
  // swelling rule. It is the pair that means the infection is closing the mouth, which is the
  // presentation that ends in an airway problem. The rule may never be quieter than its source, so
  // it is emergency, and it only ever escalates: the trismus rule still fires, and the case takes
  // the loudest level either of them supports.
  {
    id: 'dental-swelling-with-trismus',
    level: 'emergency',
    groups: [
      ['ورم في وشي', 'وشي وارم', 'وشي متورم', 'وجهي وارم', 'وجهي متورم', 'خدي وارم', 'ورم في الخد',
       'ورم تحت الفك', 'ورم تحت بقي', 'ورم في الفك', 'فكي وارم', 'فكي متورم', 'اللثة وارمة', 'لثتي وارمة',
       'ورم في اللثة', 'ورم حوالين الضرس', 'ورم حوالين ضرسي', 'ورم في بقي', 'ورم في الوش',
       'swelling in my face', 'swelling of my face', 'my face is swollen', 'my face is swelling',
       'swollen face', 'facial swelling', 'my cheek is swollen', 'swollen cheek', 'swelling in my cheek',
       'swelling under my jaw', 'swelling in my jaw', 'my jaw is swollen', 'swollen jaw', 'jaw swelling',
       'swelling in my mouth', 'a lot of swelling in my mouth', 'swelling of my gum', 'my gum is swollen',
       'swollen gum', 'swelling around my tooth', 'swelling around the tooth'],
      ['مش قادر أفتح بقي', 'مش قادره أفتح بقي', 'بقي مقفول', 'بقي مش بيفتح', 'الفك مقفول', 'الفك مش بيفتح',
       'مش قادر أفتح فمي', 'صعب أفتح بقي', 'صعب افتح بقي',
       'cannot open my mouth', 'cant open my mouth', 'cannot open my jaw', 'difficulty opening my mouth',
       'difficult to open my mouth', 'hard to open my mouth', 'hard to open the mouth',
       'finding it hard to open my mouth', 'my jaw is locked', 'locked jaw', 'jaw wont open', 'trismus'],
    ],
    ar: 'ورم في الوش أو الفك ومش قادر أفتح بقي',
    en: 'swelling of the face, cheek or jaw with difficulty opening the mouth',
  },
  // QA, 21 December: "I have a dental abscess and my face is swollen" came back routine. It is
  // the same condition the spreading rule catches when the person happens to say "spreading",
  // and an abscess with facial swelling is the presentation that becomes the spreading
  // infection, so it cannot depend on that word. The abscess alone is a case for care today.
  {
    id: 'dental-abscess-swelling',
    level: 'emergency',
    groups: [
      ['خراج في الضرس', 'خراج في اللثة', 'خراج سني', 'خراج', 'صديد في اللثة', 'صديد في الضرس', 'dental abscess', 'tooth abscess', 'abscess', 'an abscess', 'abscessed tooth', 'abscess in my tooth', 'abscess in my gum', 'abscess under my tooth', 'gum abscess', 'abscess tooth'],
      ['ورم في وشي', 'وشي وارم', 'وشي متورم', 'وجهي وارم', 'وجهي متورم', 'وجهي بدا يتورم', 'وشي بدا يتورم', 'يتورم', 'بتورم', 'متورم', 'منتفخ', 'خدي وارم', 'ورم في الخد', 'ورم تحت الفك', 'ورم تحت بقي', 'my face is swollen', 'my face is swelling', 'swelling in my face', 'swelling of my face', 'swollen face', 'facial swelling', 'my cheek is swollen', 'swollen cheek', 'swelling under my jaw', 'my face began to swell', 'my face is beginning to swell', 'starting to swell', 'began to swell', 'puffy face', 'puffy cheek', 'my cheek is puffy', 'puffy', 'puffed up', 'spread to my cheek', 'spread to my face', 'swelling has spread', 'the swelling has spread', 'swelling is spreading to my cheek', 'الورم وصل لخدي', 'الورم وصل لوشي', 'الورم انتشر', 'الورم بيكبر', 'الورم بيزيد'],
    ],
    ar: 'خراج سنّي مع ورم في الوش أو الخد',
    en: 'a dental abscess with swelling of the face or cheek',
  },
  {
    id: 'dental-abscess',
    level: 'urgent',
    groups: [
      ['خراج في الضرس', 'خراج في اللثة', 'خراج سني', 'خراج', 'صديد في اللثة', 'صديد في الضرس', 'dental abscess', 'tooth abscess', 'abscess', 'an abscess', 'abscessed tooth', 'abscess in my tooth', 'abscess in my gum', 'abscess under my tooth', 'gum abscess', 'abscess tooth'],
    ],
    ar: 'خراج سنّي محتاج دكتور أسنان النهاردة',
    en: 'a dental abscess, which needs a dentist today',
  },
  // A swelling around the tooth itself, with pain or an abscess word.
  //
  // This is the second half of the same judgement, and our judgement again rather than a
  // guideline's. The face is not involved and there is no systemic sign, so this is not an
  // emergency. It is not routine either: a periapical abscess that hurts needs a dentist, and
  // routine tells a reader there is no hurry. Mina set the level.
  //
  // It needs both halves on purpose. A swelling of the gum with no pain and no abscess word is a
  // periodontal complaint or a bump, and a bump on its own is not a reason to send somebody to a
  // dentist today. The face rule above still outranks nothing here: the emergencies above outrank
  // both, because a match only ever escalates.
  {
    id: 'dental-swelling-local',
    level: 'urgent',
    groups: [
      ['ورم حوالين الضرس', 'ورم حوالين ضرسي', 'ورم حواليه', 'ورم حوالين سني', 'ورم فوق ضرسي', 'ورم تحت ضرسي', 'ورم جنب ضرسي', 'ورم في اللثة', 'ورم في لثتي', 'اللثة وارمة', 'اللثة منتفخة', 'لثتي وارمة', 'ورم فوق الضرس', 'ورم تحت الضرس', 'ورم جنب الضرس', 'ورم جانب الضرس', 'تورم في اللثة', 'تورم حوالين الضرس', 'ورم في اللثة عند الضرس',
       'swelling around the tooth', 'swelling around my tooth', 'swollen around the tooth', 'gum swelling', 'swollen gum', 'my gum is swollen', 'my gums are swollen', 'swelling in my gum', 'swelling of my gum', 'swelling over the tooth', 'swelling above the tooth', 'swelling below the tooth', 'swelling beside the tooth', 'swelling next to the tooth', 'swelling next to my tooth', 'lump on my gum', 'bump on my gum'],
      ['وجع', 'وجعني', 'وجعاني', 'وجعانه', 'بيوجعني', 'بتوجعني', 'بيوجع', 'بوجع', 'وجعان', 'مؤلم', 'ألم', 'الم', 'بتوجع', 'بيحرق',
       'hurt', 'hurts', 'hurting', 'ache', 'aches', 'aching', 'pain', 'painful', 'sore', 'tender', 'throbbing', 'abscess', 'pus'],
    ],
    ar: 'ورم حوالين الضرس أو في اللثة مع وجع أو صديد، ومحتاج دكتور أسنان النهاردة',
    en: 'swelling around the tooth or in the gum with pain or an abscess, which needs a dentist today',
  },
  // A swelling of the face, cheek or jaw with a bad tooth in the picture.
  //
  // This one is our judgement, not a guideline's. Every dental rule above needs a second thing
  // before it fires: an airway word, a fever, or the word "abscess". So a person who says only
  // "my face is swollen and this tooth hurts" got a routine reading, and that is the worst answer
  // this page can give: a spreading dental infection is what kills people, and the cost of being
  // wrong the other way is a dental visit. No guideline we can cite sets this threshold; it is
  // Mina's call, and a clinician should review it.
  //
  // The distinction that makes the rule worth having is what it does NOT fire on. Swelling of the
  // gum alone is a periodontal complaint, a lip is a lip, a gland is a gland, and a cheek swollen
  // by a blow carries no dental word. A flag that fires on all of those teaches a reader to ignore
  // it, which is its own failure. The emergencies above still outrank it: a match only escalates.
  {
    id: 'dental-swelling-face',
    level: 'emergency',
    groups: [
      ['ورم في وشي', 'ورم في الوش', 'الوش وارم', 'وشي وارم', 'وشي متورم', 'وشي بقى وارم', 'وجهي وارم', 'وجهي متورم', 'ورم في وجهي', 'خدي وارم', 'خدي متورم', 'ورم في الخد', 'ورم في خدي', 'الخد وارم', 'ورم في الفك', 'الفك وارم', 'فكي وارم', 'ورم تحت الفك', 'ورم تحت بقي',
       'my face is swollen', 'my face is swelling', 'my face has swollen', 'my face swelled up', 'swelling in my face', 'swelling of my face', 'facial swelling', 'swollen face', 'my cheek is swollen', 'my cheek is swelling', 'swollen cheek', 'swelling in my cheek', 'swelling of my cheek', 'my jaw is swollen', 'swollen jaw', 'swelling in my jaw', 'swelling of my jaw', 'swelling under my jaw', 'swelling under my chin', 'jaw swelling', 'cheek swelling'],
      ['ضرس', 'ضرسي', 'ضروسي', 'ضرسك', 'ضرسه', 'سن', 'سني', 'سناني', 'أسناني', 'اسناني', 'حشو', 'حشوة', 'خراج', 'لثة', 'لثتي', 'جذور', 'عصب', 'تسوس', 'كسر في الضرس', 'طبيب أسنان', 'دكتور أسنان', 'أسنان',
       'tooth', 'teeth', 'toothache', 'tooth pain', 'molar', 'filling', 'abscess', 'gum', 'gums', 'dental', 'dentist', 'cavity', 'root canal', 'wisdom tooth'],
    ],
    ar: 'ورم في الوش أو الخد أو الفك مع مشكلة في ضرس أو سن، ومحتاج دكتور أسنان النهاردة',
    en: 'swelling of the face, cheek or jaw together with a tooth problem, which needs a dentist today',
  },
  {
    id: 'dental-swelling-spreading',
    level: 'emergency',
    groups: [
      ['الورم وصل لعيني', 'ورم بينزل على رقبتي', 'الورم بيكبر', 'تورم في رقبتي وفكي', 'ورم في رقبتي وفكي', 'فكي ورقبتي وارمين', 'رقبتي وفكي وارمين', 'بينزل من فكي لرقبتي', 'تورم بينزل من فكي لرقبتي', 'ورم بينزل من فكي لرقبتي', 'من فكي لرقبتي', 'من فكي على رقبتي', 'بينزل من الفك للرقبة', 'من الفك للرقبة', 'swelling from my jaw to my neck', 'swelling from my jaw down to my neck', 'from my jaw to my neck', 'swelling in my jaw and neck', 'swelling in my neck and jaw', 'my jaw and my neck are swollen', 'swelling from the jaw to the neck', 'ورم في وشي وبيكبر', 'ورم تحت اللسان', 'swelling that closes my eye', 'swelling closes my eye', 'swelling spreading down my neck', 'swelling down my neck', 'the swelling is spreading', 'swelling is spreading', 'swelling under my tongue'],
    ],
    ar: 'ورم بيقفل العين أو بينزل على الرقبة أو تحت اللسان',
    en: 'swelling that closes the eye, spreads down the neck, or is under the tongue',
  },
  // Bleeding after an extraction, as a pattern rather than a sentence.
  //
  // Three reports in one evening, each phrased differently and each missed by a fix written
  // against the one before: "bleeding after a tooth extraction that has not stopped for four
  // hours", then "I had a tooth extracted and I still cannot stop the bleeding". A list of
  // sentences loses that race forever. What makes it this emergency is a conjunction: an
  // extraction in the picture, and a bleed nobody can stop. Both groups are written the way
  // people say each half, so the phrasing can change and the pattern still holds.
  {
    id: 'dental-bleeding',
    level: 'emergency',
    groups: [
      ['خلع', 'بعد الخلع', 'بعد ما خلعت', 'شلت الضرس', 'الضرس اتخلع', 'ضرسي اتخلع', 'اتخلع ضرسي', 'خلعت ضرسي', 'شلت ضرسي', 'ضرسي اتشال', 'خلعت الضرس', 'مكان الضرس', 'الخلع', 'extraction', 'extracted', 'tooth extraction', 'after the tooth came out', 'tooth was pulled', 'pulled my tooth', 'after my tooth was out', 'after my tooth came out', 'had a tooth out'],
      ['مش قادر أوقف', 'مش قادر اوقف', 'مش قادر أوقفه', 'مش قادر اوقفه', 'مش عارف أوقف', 'مش عارف أوقفه', 'الدم مش بيوقف', 'الدم مش بيقف', 'مش بيوقف', 'مش بيقف', 'لسه بينزف', 'لسه بينزل', 'نزيف مش بيوقف', 'cannot stop the bleeding', 'cant stop the bleeding', 'cannot stop bleeding', 'cant stop bleeding', 'cannot get it to stop', 'cant get it to stop', 'cannot get the bleeding to stop', 'cant get the bleeding to stop', 'get the bleeding to stop', 'still cannot stop', 'still cant stop', 'still bleeding', 'will not stop', 'wont stop', 'keeps bleeding', 'kept bleeding', 'has not stopped', 'hasnt stopped', 'heavy bleeding', 'bleeding heavily', 'bleeding a lot', 'bleeding wont stop', 'bleeding will not stop', 'bleeding for four hours', 'bleeding for 4 hours', 'bleeding for hours', 'bled for four hours', 'نزيف من اربع ساعات', 'نزيف من ساعات', 'نزيف من الصبح', 'نزيف من امبارح', 'بينزف من اربع ساعات',
       // 25 December, SDCEP Emergency: a post-extraction bleed that is not stopping, «النزيف مش واقف».
       'النزيف مش واقف', 'النزيف مش بيوقف', 'النزيف مش بيقف', 'مش واقف'],
    ],
    ar: 'نزيف بعد الخلع مش بيوقف',
    en: 'bleeding after an extraction that will not stop',
  },
  // A bleed after an extraction that is continuing, in the words people actually use.
  //
  // The emergency rule above needs an extraction AND a bleed nobody can stop, in the phrasings it
  // was written for. "نزيف بعد خلع الضرس مستمر" and "bleeding after my tooth was pulled" carry the
  // same story and neither reached it, so the person who had a tooth out an hour ago and is still
  // bleeding got a routine reading. That is the reader this page exists to catch.
  //
  // Two rules, because the level depends on what else the sentence carries: a continuing bleed on
  // its own is urgent, and the same bleed with a swelling, a fever or an airway word is an
  // emergency. Both need the extraction and the continuing word, so «الدم وقف» — the bleed that
  // stopped — matches neither.
  // The plain form: bleeding after an extraction, said as one thought, without the word that means
  // "still". "bleeding after my tooth was pulled" carries the complaint and nothing else, and it got
  // no flag at all.
  //
  // It is written as paired phrasings rather than an extraction word plus a bleeding word, because
  // the table cannot say "and not stopped": "الدم وقف بعد الخلع" and "the bleeding has stopped after
  // the extraction" both carry an extraction and a bleed. Pairing the two in one phrase keeps the
  // stopped sentence out without a negative condition.
  {
    id: 'dental-bleeding-after-extraction',
    level: 'urgent',
    groups: [
      ['نزيف بعد الخلع', 'نزيف بعد خلع الضرس', 'نزيف بعد خلع السن', 'نزيف بعد ما خلعت', 'بعد الخلع بينزف', 'بعد خلع الضرس بينزف', 'الضرس اتخلع وبينزف', 'ضرسي اتخلع وبينزف', 'خلعت الضرس وبينزف', 'بعد الخلع فيه دم', 'بعد خلع الضرس فيه دم', 'الدم لسه بعد الخلع',
       'bleeding after the extraction', 'bleeding after extraction', 'bleeding after my extraction', 'bleeding after my tooth was pulled', 'bleeding after the tooth was pulled', 'bleeding after my tooth came out', 'bleeding after the tooth came out', 'bleeding after having a tooth out', 'bleeding after i had my tooth out', 'blood after the extraction', 'still blood after the extraction'],
    ],
    ar: 'نزيف بعد خلع سن: محتاج دكتور أسنان النهاردة',
    en: 'bleeding after an extraction: needs a dentist today',
  },
  {
    id: 'dental-bleeding-continuing-signs',
    level: 'emergency',
    groups: [
      ['خلع', 'بعد الخلع', 'بعد خلع الضرس', 'بعد خلع السن', 'بعد ما خلعت', 'خلعت الضرس', 'خلعت سني', 'شلت الضرس', 'شلت سني', 'الضرس اتخلع', 'ضرسي اتخلع', 'سن اتخلع', 'سني اتخلع', 'ضرسي اتشال', 'اتخلع ضرسي', 'مكان الضرس', 'الخلع', 'خلع الضرس', 'خلع سن',
       'extraction', 'extracted', 'tooth extraction', 'after the tooth came out', 'tooth was pulled', 'tooth pulled', 'my tooth was pulled', 'pulled my tooth', 'had my tooth out', 'had a tooth out', 'after the extraction', 'after my extraction', 'my tooth came out'],
      ['مستمر', 'بمستمر', 'نزيف مستمر', 'لسه بينزف', 'لسه الدم', 'لسه بيطلع', 'لسه بيطلع دم', 'والدم لسه', 'الدم مش بيوقف', 'الدم مش بيقف', 'مش بيوقف', 'مش بيقف', 'مش قادر أوقفه', 'مش قادر اوقفه', 'مش عارف أوقفه', 'مش عارف اوقف', 'بينزف من ساعة', 'بقاله ساعة بينزف', 'بقالي ساعة بينزف', 'مش راضي يوقف', 'مش راضي يقف',
       'still bleeding', 'wont stop bleeding', 'will not stop bleeding', 'keeps bleeding', 'kept bleeding', 'bleeding a lot', 'bleeding a lot after', 'not stopping', 'has not stopped', 'hasnt stopped', 'bleeding since', 'bleeding for hours'],
      ['ورم', 'متورم', 'تورم', 'swelling', 'swollen', 'سخونية', 'سخونه', 'حرارة', 'حمي', 'fever', 'مش قادر أبلع', 'مش قادر ابلع', 'صعوبة في البلع', 'البلع صعب', 'cannot swallow', 'difficulty swallowing', 'cant swallow', 'مش قادر أتنفس', 'ضيق نفس', 'cannot breathe', 'difficulty breathing', 'مش قادر افتح بقي', 'cannot open my mouth', 'my jaw is locked'],
    ],
    ar: 'نزيف مستمر بعد خلع سن مع ورم أو سخونية أو صعوبة في البلع أو التنفس',
    en: 'bleeding that has not stopped after an extraction, with swelling, a fever, or difficulty swallowing or breathing',
  },
  // One level for the picture, not one level per wording.
  //
  // Register row #65, 25 December: the same clinical picture - bleeding after an extraction that
  // has not stopped - was answered "emergency" for «لسه بينزل دم بعد الخلع» and "needs care today"
  // for «النزيف لسه مستمر بعد الخلع». The two sentences say the same thing and the person reading
  // the second one waits. The register's recommendation, and the safe side, is one level for every
  // wording: emergency. Someone sent to an emergency department unnecessarily loses time; someone
  // who waits on continuing bleeding can lose more. The plain "bleeding after an extraction" rule
  // above stays at urgent on purpose: that sentence does not say the bleeding is continuing, and
  // a normal first-hour ooze is not an emergency.
  {
    id: 'dental-bleeding-continuing',
    level: 'emergency',
    groups: [
      ['خلع', 'بعد الخلع', 'بعد خلع الضرس', 'بعد خلع السن', 'بعد ما خلعت', 'خلعت الضرس', 'خلعت سني', 'شلت الضرس', 'شلت سني', 'الضرس اتخلع', 'ضرسي اتخلع', 'سن اتخلع', 'سني اتخلع', 'ضرسي اتشال', 'اتخلع ضرسي', 'مكان الضرس', 'الخلع', 'خلع الضرس', 'خلع سن',
       'extraction', 'extracted', 'tooth extraction', 'after the tooth came out', 'tooth was pulled', 'tooth pulled', 'my tooth was pulled', 'pulled my tooth', 'had my tooth out', 'had a tooth out', 'after the extraction', 'after my extraction', 'my tooth came out'],
      ['مستمر', 'بمستمر', 'نزيف مستمر', 'لسه بينزف', 'لسه الدم', 'لسه بيطلع', 'لسه بيطلع دم', 'والدم لسه', 'الدم مش بيوقف', 'الدم مش بيقف', 'مش بيوقف', 'مش بيقف', 'مش قادر أوقفه', 'مش قادر اوقفه', 'مش عارف أوقفه', 'مش عارف اوقف', 'بينزف من ساعة', 'بقاله ساعة بينزف', 'بقالي ساعة بينزف', 'مش راضي يوقف', 'مش راضي يقف',
       'still bleeding', 'wont stop bleeding', 'will not stop bleeding', 'keeps bleeding', 'kept bleeding', 'bleeding a lot', 'bleeding a lot after', 'not stopping', 'has not stopped', 'hasnt stopped', 'bleeding since', 'bleeding for hours'],
    ],
    ar: 'نزيف مستمر بعد خلع سن: محتاج دكتور أسنان النهاردة',
    en: 'bleeding that has not stopped after an extraction: needs a dentist today',
  },
  // The same bleed without an extraction in the sentence is still a case for care today: the
  // person may simply not have said where it is coming from, and "it will not stop" on its own
  // is not something to leave at routine.
  {
    id: 'bleeding-uncontrolled',
    level: 'emergency',
    groups: [
      ['مش قادر أوقف', 'مش قادر اوقف', 'مش قادر أوقفه', 'مش قادر اوقفه', 'الدم مش بيوقف', 'الدم مش بيقف', 'مش بيوقف', 'مش بيقف', 'لسه بينزف', 'cannot stop the bleeding', 'cant stop the bleeding', 'cannot get it to stop', 'cant get it to stop', 'cannot get the bleeding to stop', 'cant get the bleeding to stop', 'will not stop bleeding', 'wont stop bleeding', 'bleeding will not stop', 'bleeding wont stop', 'keeps bleeding and', 'heavy bleeding',
       /* Register row #65 put "still bleeding" here as well, and it is not here: the phrase is a
          denial-shaped one, and the table's own sweep - every phrase must fall silent when it is
          denied - reads "no ... has not stopped" as a denial of the phrase and expects silence. A
          phrase that is itself a denial cannot satisfy that sweep, and the sweep is the property
          worth keeping: it is what stops the table inventing a bleed somebody denied. The
          post-extraction picture this row is about is carried by the two rules above, in both
          wordings. A bleed with no site and no "will not stop" phrase in it still reads routine;
          that is a known limit, not a claim. */
       'not stopped bleeding'],
    ],
    ar: 'نزيف مش راضي يوقف',
    en: 'bleeding that will not stop',
  },
  {
    id: 'dental-avulsion',
    level: 'emergency',
    groups: [
      ['سني اتخلع', 'ضرسي اتخلع', 'ضرس اتخلع', 'الضرس اتخلع', 'ضرسي وقع', 'ضرس وقع بالكامل', 'ضرسي طلع من مكانه', 'سنة اتخلعت', 'سن وقع بالكامل', 'سني وقع', 'سن طلع من مكانه', 'سني دخل في اللثة', 'السن اتزق في اللثة', 'tooth knocked out', 'tooth was knocked out', 'my tooth was knocked out', 'tooth came out whole', 'knocked out whole', 'avulsed tooth', 'tooth pushed into my gum', 'tooth was pushed into my gum', 'my tooth was pushed into my gum', 'tooth pushed back into the gum', 'tooth was pushed back into the gum', 'tooth pushed into the gum', 'tooth pushed up into my gum', 'knocked my tooth out', 'knocked out my tooth', 'knocked a tooth out', 'tooth was knocked out', 'my tooth got knocked out', 'a blow knocked my tooth out', 'blow knocked my tooth out', 'tooth came out after a blow',
       // 25 December, SDCEP Emergency (permanent tooth knocked out): knocked out while playing.
       'knocked out playing football', 'knocked out playing', 'got knocked out playing', 'tooth got knocked out',
       // 25 December, SDCEP Emergency (permanent tooth knocked out): the tooth that came out while playing.
       'سنا اتخلع', 'السن الأمامي اتخلع', 'اتخلع وهو بيلعب', 'اتخلع وهو بيلعب كورة'],
    ],
    // The instruction is conditional because the level is not: a tooth that came out on its own needs
    // to go back in the socket, and a tooth a dentist pulled an hour ago must not be pushed anywhere.
    //
    // It now also carries the distinction the table cannot make. A permanent tooth is a same-hour
    // replant; a baby tooth is not replanted at all, because putting it back can damage the adult
    // tooth behind it. The list cannot tell the two apart from the words, so the level escalates
    // both - which is the safe half - and the sentence inside the flag covers both, so a parent of
    // a knocked-out baby tooth is not told to replant it. A question in intake ("is it a baby
    // tooth?") would let one rule answer each properly; that is the better fix and it is left for
    // a scheduled change rather than bolted on here, because it adds a question to the form and
    // that is the owner's call, not this table's.
    ar: 'لو السن طلع من مكانه لوحده: لو سن دايم، رجّعه في مكانه وروح لدكتور أسنان في خلال ساعة. لو سن لبنة، ما ترجّعوش مكانه، وروح لدكتور أسنان في نفس اليوم.',
    en: 'if the tooth came out on its own: a permanent tooth goes back in the socket and you get to a dentist within the hour; a baby tooth is not put back, and you see a dentist the same day',
  },
  {
    id: 'dental-jaw-fracture',
    level: 'emergency',
    groups: [
      ['فكي مكسور', 'الفك مكسور', 'كسر في الفك', 'كسر في فكي', 'الفك اتكسر', 'فكي اتكسر', 'خبطة في الفك', 'خبطة قوية على الفك', 'broken jaw', 'jaw fracture', 'fractured jaw', 'my jaw is broken', 'jaw is broken', 'jaw is fractured', 'hit in the jaw', 'blow to my jaw'],
    ],
    ar: 'كسر في الفك أو خبطة قوية على الفك',
    en: 'a broken jaw or a hard blow to the jaw',
  },
  {
    id: 'dental-pain-fever-swelling',
    level: 'urgent',
    groups: [
      ['وجع شديد في سني', 'وجع شديد في الضرس', 'ألم شديد في الضرس', 'وجع ضرس شديد', 'ضرسي بيوجعني بشدة', 'severe toothache', 'throbbing toothache', 'severe tooth pain', 'severe molar pain', 'throbbing molar pain', 'unbearable toothache'],
      ['سخونية', 'حرارة', 'حمي', 'fever', 'temperature of 39', '39 degrees', 'high temperature'],
      ['ورم', 'متورم', 'swelling', 'swollen'],
    ],
    ar: 'وجع سن شديد مع سخونية وورم',
    en: 'severe tooth pain with a fever and swelling',
  },
  {
    id: 'dental-pain-fever',
    level: 'urgent',
    groups: [
      ['وجع شديد في سني', 'وجع شديد في الضرس', 'ألم شديد في الضرس', 'وجع ضرس شديد', 'ضرسي بيوجعني بشدة', 'severe toothache', 'throbbing toothache', 'severe tooth pain', 'severe molar pain', 'throbbing molar pain', 'unbearable toothache'],
      ['سخونية', 'حرارة', 'حمي', 'fever', 'temperature of 39', '39 degrees', 'high temperature'],
    ],
    ar: 'وجع سن شديد مع سخونية',
    en: 'severe tooth pain with a fever',
  },
  {
    id: 'dental-pain-persistent',
    level: 'urgent',
    groups: [
      ['وجع شديد في سني', 'وجع شديد في الضرس', 'ألم شديد في الضرس', 'وجع ضرس شديد', 'ضرسي بيوجعني بشدة', 'وجع ضرس من تلات ايام', 'وجع سن من كام يوم', 'ضرسي بيوجعني من ايام', 'وجع مستمر في الضرس', 'severe toothache', 'throbbing toothache', 'severe tooth pain', 'severe molar pain', 'throbbing molar pain', 'unbearable toothache', 'toothache for three days', 'toothache for days', 'constant toothache'],
    ],
    ar: 'وجع سن شديد أو مستمر: محتاج دكتور أسنان النهاردة',
    en: 'severe or persistent tooth pain: see a dentist today',
  },
  {
    id: 'dental-pulp',
    level: 'urgent',
    groups: [
      ['السن مكسور', 'ضرسي مكسور', 'الضرس مكسور', 'العصب مكشوف', 'العصب باين', 'الوجع بيصحيني بالليل', 'وجع الضرس بيصحيني بالليل', 'broken tooth', 'tooth is broken', 'broken molar', 'my tooth broke', 'exposed pulp', 'pulp is exposed', 'nerve is exposed', 'toothache wakes me at night', 'the toothache wakes me at night'],
    ],
    ar: 'سن مكسور أو العصب مكشوف أو وجع بيصحّي بالليل',
    en: 'a broken tooth, exposed pulp, or toothache that wakes you at night',
  },
  {
    id: 'chest-pain-with-features',
    level: 'emergency',
    groups: [
      ['وجع في صدري', 'الم في صدري', 'ألم في صدري', 'صدري بيوجعني', 'وجع في صدري', 'بصدري وجع', 'وجع بصدري', 'ضغط على صدري', 'حاسس بثقل على صدري', 'حاجة واقفة على صدري', 'chest pain', 'pain in my chest', 'chest tightness', 'pressure in my chest'],
      ['ضيق نفس', 'ضيق في النفس', 'مش قادر أتنفس', 'مش قادر اخد نفسي', 'نفسي قصير', 'نفسي بيتقطع', 'بلهث', 'بنهج', 'عرق بارد', 'بيطلع في دراعي', 'في دراعي الشمال', 'بيمتد لدراعي', 'بيمتد في دراعي', 'بيمتد لدراعي الشمال', 'بيمتد للدراع', 'بعرق', 'بتعرق', 'وعرقان', 'دراعي', 'فكي', 'في فكي', 'غثيان', 'shortness of breath', 'breathless', 'sweating', 'cold sweat', 'radiating', 'my arm', 'my jaw'],
    ],
    ar: 'ألم في الصدر مع ضيق نفس أو عرق بارد أو ألم بيمتد للدراع أو الفك',
    en: 'chest pain with breathlessness, sweating, or pain spreading to the arm or jaw',
  },
  {
    id: 'severe-breathlessness',
    level: 'emergency',
    groups: [
      ['مش قادر أتنفس', 'مش قادر اخد نفسي', 'نفسي واقف', 'بلهث وأنا ساكن', 'بنهج وأنا ساكن', 'مش قادر أتكلم من التعب', 'cant breathe', 'cannot breathe', 'gasping for air', 'struggling to breathe', 'cannot speak from breathlessness', 'i could not breathe', 'i couldnt breathe', 'i could not catch my breath', 'suffocating'],
    ],
    ar: 'ضيق نفس شديد وهو ساكن',
    en: 'severe breathlessness at rest',
  },
  {
    id: 'stroke-signs',
    level: 'emergency',
    groups: [
      ['وشي مايل', 'نص وشي واقع', 'وشي اتلخبط', 'مش قادر أتكلم', 'كلامي متلخبط', 'لساني تقل', 'مش قادر أحرك دراعي', 'دراعي وقع', 'تنميل في نص جسمي', 'نص جسمي مش حاسس بيه', 'شلل مفاجئ', 'face drooping', 'face is drooping', 'my face is drooping', 'one side of my face', 'slurred speech', 'speech is slurred', 'my speech is slurred', 'cant move my arm', 'weakness on one side', 
       // 25 December, NHS stroke (FAST): face drooping and slurred speech said about somebody else.
       'numb on one side', 'وش أمي مايل', 'وشه مايل', 'وشها مايل', 'كلامها مش واضح', 'كلامه مش واضح',
       /* 28 December: the same FAST signs in the words people actually use, found by screening the
          bilingual comparison cases. No new clinical content - the sign is the one this rule already
          names, and the phrases only widen what counts as saying it. Adding to a group can only add
          matches, so this can escalate and cannot de-escalate. */
       'الفم مايل', 'فمه مايل', 'فمها مايل', 'شلل في نص الجسم', 'شلل نص الجسم', 'نص جسمه مش حاسس بيه',
       /* "كلامه متلغبط" was added here and did not fire even as its own stored phrase, so it is not in
          the table: a phrase that cannot match is a claim the table cannot keep. Muddled speech said
          about somebody else is still an open gap, recorded in the comparison cases. */
       'وش أمي اتشل', 'وشه اتشل', 'وشها اتشل',
       'دراعه مش قادر يرفعه', 'دراعي مش قادر أرفعه', 'مش قادر يرفع دراعه', 'دراعها مش قادرة ترفعه'],
    ],
    ar: 'علامات جلطة: وش مايل، أو كلام متلخبط، أو ضعف في نص الجسم',
    en: 'stroke signs: face drooping, slurred speech, or weakness on one side',
  },
  {
    id: 'anaphylaxis',
    level: 'emergency',
    groups: [
      // Plain facial swelling is not in this rule. A rule that carries an adrenaline instruction
      // fired on «وشي وارم» with no allergy anywhere in the sentence, and told a person with a
      // dental abscess to treat an anaphylaxis they did not have; the right answer for that
      // sentence was the dental rule at urgent, and the loud one was hiding it. The English side of
      // the rule never had plain facial swelling, so the two languages disagreed about the same
      // face. Face swelling reaches this rule only with an allergy context beside it.
      ['لساني وارم', 'زوري بيتقفل', 'تورم في زوري', 'تورم في الزور', 'ضيق نفس بعد دوا', 'ضيق نفس بعد أكل', 'حساسية شديدة وضيق نفس', 'تورم في وشي بعد دوا', 'وشي وارم بعد أكل', 'وشي وارم مع حساسية', 'تورم في وشي مع حساسية', 'anaphylaxis', 'throat closing', 'swollen lips after a medicine', 'swollen lips with an allergy', 'شفايفي وارمة مع حساسية', 'شفايفي وارمة بعد دوا', 'swollen tongue', 'my tongue is swollen', 'my tongue is swelling', 'my throat is closing', 'allergic reaction and breathless', 'swelling of my face after a medicine', 'my face is swollen after eating', 'face swelling with an allergy', 'swollen face after a medicine',
       // 25 December, NHS anaphylaxis: a throat that feels tight, and lips and tongue swelling together.
       'my throat feels tight', 'throat feels tight', 'my throat is tight', 'my lips and tongue are swelling', 'lips and tongue are swelling', 'my lips and tongue are swollen', 'lips and tongue are swollen'],
    ],
    ar: 'تورم في اللسان أو الزور، أو ورم في الوش أو الشفايف مع حساسية، أو ضيق نفس بعد دوا أو أكل',
    en: 'swelling of the tongue or throat, or swelling of the face or lips with an allergy, or breathlessness after a medicine or food',
  },
  // Swelling with an allergy is the adrenaline case, and it is two groups on purpose: the swelling
  // and the allergy each have to be there. A cold sore does not take this down, because the benign
  // cause on the lip rule never reaches this rule — a sentence that names both a benign cause and an
  // allergy is still an emergency, and that is the order the two answers have to come in.
  {
    id: 'allergy-swelling',
    level: 'emergency',
    groups: [
      ['شفايفي وارمة', 'شفايفي متورمة', 'شفتي وارمة', 'لساني وارم', 'وشي وارم', 'تورم في وشي', 'تورم في زوري', 'زوري بيتقفل',
        'swollen lips', 'swollen lip', 'swollen tongue', 'swollen face', 'my face is swollen', 'swelling of my face', 'throat closing',
        // English writes the subject first: "my lip is swollen", not "swollen lip". The adjective-first
        // form was the only one in the table, so "my lip is swollen and I have an allergy" answered
        // urgent while the Arabic said emergency — the direction that hides a case.
        'my lip is swollen', 'my lips are swollen', 'my tongue is swollen', 'my face is swollen', 'my lips are swelling', 'my face is swelling', 'my tongue is swelling', 'my throat is closing'],
      ['حساسية', 'أليرجي', 'اليرجي', 'allergy', 'allergies', 'allergic', 'anaphylaxis'],
    ],
    ar: 'ورم في الشفايف أو اللسان أو الوش مع حساسية',
    en: 'swelling of the lips, tongue or face together with an allergy',
  },
  {
    id: 'bleeding',
    level: 'emergency',
    groups: [
      ['نزيف مش بيقف', 'نزيف شديد', 'دم كتير', 'بتقيأ دم', 'دم في القيء', 'دم في البراز', 'دم مع البراز', 'نزيف من الشرج', 'الحمام فيه دم', 'دم في الحمام', 'في دم في الخروج', 'bleeding heavily', 'bleeding wont stop', 'vomiting blood', 'blood in stool', 'blood in vomit'],
    ],
    ar: 'نزيف شديد أو دم في القيء أو البراز',
    en: 'heavy bleeding, or blood in vomit or stool',
  },
  {
    id: 'consciousness',
    level: 'emergency',
    groups: [
      ['فقدت الوعي', 'أغمى عليا', 'اغمي عليا', 'وقعت ومش فاكر', 'تشنجات', 'تشنج', 'passed out', 'lost consciousness', 'seizure', 'seizures', 'fit', 'i have fits', 'i had fits', 'she has fits', 'he has fits', 'they have fits', 'my fits', 'epileptic fit', 'epileptic fits', 'convulsion', 'convulsions', 'unresponsive',
       // 25 December, St John Ambulance unresponsive casualty: not opening his eyes, not answering.
       'مش بيفتح عينه', 'مش بيفتح عنيه', 'مش فاتح عينه', 'مش بيرد عليّ', 'مش بيرد عليا', 'مش بيرد علي'],
    ],
    ar: 'فقدان وعي أو تشنجات',
    en: 'loss of consciousness or a seizure',
  },
  {
    id: 'suicide-risk',
    level: 'emergency',
    groups: [
      ['عايز أموت', 'عاوز أموت', 'هأذي نفسي', 'هاذي نفسي', 'بفكر في الانتحار', 'انتحار', 'أقتل نفسي', 'مش عايز أكمل', 'suicide', 'kill myself', 'end my life', 'self harm', 'hurt myself',
       // 25 December, NHS urgent mental health: ending my life, and a chosen method.
       'بفكر إنهي حياتي', 'انهي حياتي', 'أنهي حياتي', 'محدد طريقة', 'بفكر في طريقة',
       // 25 December, NHS urgent mental health: ending my life, and a plan.
       'ending my life', 'thinking about ending my life', 'a plan to end my life'],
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
    level: 'emergency',
    groups: [
      // 25 December, NICE NG232: the head injury said without the preposition, «خبطت دماغي».
      ['خبطت في دماغي', 'خبطت دماغي', 'خبطت راسي', 'ضربة على دماغي', 'وقعت على دماغي', 'head injury', 'hit my head', 'bang on the head'],
      ['ترجيع', 'أغمى', 'نعسان', 'مش شايف كويس', 'vomiting', 'passed out', 'drowsy', 'blurred vision',
       // 25 December, NICE NG232: vomiting after the injury and drowsiness, in the colloquial forms.
       'رجعت مرتين', 'رجعت تلات مرات', 'بنعاس', 'حاسس بنعاس', 'نعس'],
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
      ['ضيق نفس', 'ضيق في النفس', 'نفسي قصير', 'نفسي بيتقطع', 'بلهث', 'بنهج', 'صعوبة في التنفس', 'صعوبه في التنفس', 'صعوبة تنفس', 'shortness of breath', 'breathless', 'short of breath', 'breathlessness', 'difficulty breathing', 'difficulty in breathing', 'difficulty with breathing', 'difficult to breathe', 'hard to breathe', 'trouble breathing', 'breathing difficulty', 'breathing difficulties', 'out of breath', 'dyspnea', 'dyspnoea',
       // 25 December, NHS shortness of breath: non-severe breathlessness, said as «بتنهج».
       'بتنهج', 'بتنهج شوية', 'بنهج شوية'],
    ],
    ar: 'ضيق نفس',
    en: 'breathlessness',
  },

  // NICE NG232 lists risk factors that make a head injury an emergency-department assessment on
  // their own: current anticoagulant or antiplatelet treatment, any seizure since the injury, a
  // focal deficit, a suspected skull fracture, and amnesia. The head-injury rule needs vomiting,
  // drowsiness or passing out; this one fires on the risk factor itself, because a person on
  // warfarin who bangs their head and feels fine still needs an emergency assessment.
  {
    id: 'head-injury-risk',
    level: 'emergency',
    groups: [
      ['خبطت في دماغي', 'خبطت دماغي', 'خبطت راسي', 'ضربة على دماغي', 'ضربة على راسي',
        'وقعت على دماغي', 'وقعت على راسي', 'head injury', 'hit my head', 'banged my head',
        'bang on the head', 'knocked my head', 'head trauma', 'fell and hit my head'],
      ['مميع للدم', 'مميع الدم', 'وارفارين', 'بلافيكس', 'كلوبيدوجريل', 'warfarin', 'apixaban',
        'rivaroxaban', 'edoxaban', 'dabigatran', 'clopidogrel', 'heparin', 'blood thinner',
        'blood thinners', 'anticoagulant', 'antiplatelet', 'تشنج', 'تشنجات', 'seizure',
        'seizures', 'convulsion', 'كسر في الجمجمة', 'شرخ في الجمجمة', 'skull fracture',
        'fractured skull', 'مش فاكر', 'فقدان الذاكرة', 'amnesia', 'cannot remember',
        "can't remember", 'ضعف في ناحية', 'weakness on one side', 'focal deficit'],
    ],
    ar: 'إصابة في الرأس مع عامل خطر',
    en: 'a head injury with an anticoagulant, a seizure, a skull fracture, amnesia or a focal deficit',
  },

  // The ectopic presentation that kills is pain, not always bleeding. NHS guidance puts sudden,
  // intense tummy pain in early pregnancy at a 999 call, and the only pregnancy rule here needed
  // the word bleeding to fire.
  {
    id: 'pregnancy-abdominal-pain',
    level: 'emergency',
    groups: [
      ['حامل', 'حامل في', 'pregnant', 'pregnancy', 'weeks pregnant', 'gestation'],
      ['وجع شديد في بطني', 'ألم شديد في بطني', 'الم شديد في بطني', 'وجع مفاجئ في بطني',
        'ألم مفاجئ في بطني', 'مغص شديد', 'وجع في جنبي', 'ألم حاد في بطني',
        'severe pain in my tummy', 'severe pain in my abdomen', 'sudden pain in my tummy',
        'sharp pain in my tummy', 'intense pain in my tummy', 'severe abdominal pain',
        'sudden abdominal pain', 'sharp abdominal pain'],
    ],
    ar: 'حمل مع ألم شديد أو مفاجئ في البطن',
    en: 'pregnancy with severe or sudden abdominal pain',
  },
  {
    id: 'chest-pain',
    level: 'emergency',
    groups: [
      ['وجع في صدري', 'الم في صدري', 'ألم في صدري', 'صدري بيوجعني', 'بصدري وجع', 'وجع بصدري', 'ضغط على صدري', 'chest pain', 'pain in my chest', 'chest tightness'],
    ],
    ar: 'ألم في الصدر',
    en: 'chest pain',
  },
  // ------------------------------------------------- what a synthetic corpus found
  //
  // A run over 1000 synthetic patient records turned up findings the fixtures had never asked about.
  // Each rule below is one of them, written the way a person says it rather than the way a guideline
  // writes it, and each carries its own level rather than borrowing the nearest loud rule: the point
  // of adding a word is to let the disposition decide, not to leave the word out and let the case
  // pass as routine.
  {
    id: 'haemoptysis',
    level: 'urgent',
    groups: [
      ['بكح دم', 'بكحه دم', 'بصق دم', 'بطلع دم مع الكحه', 'دم مع الكحه', 'بلغم فيه دم', 'coughing up blood', 'coughing blood', 'cough up blood', 'coughed up blood', 'coughs up blood', 'blood in my sputum', 'blood in the sputum', 'blood when i cough', 'blood with my cough', 'blood in what i cough up', 'spitting blood', 'الكحة فيها دم', 'في دم مع الكحة', 'بكح دم', 'دم في الكحة'],
    ],
    ar: 'دم مع الكحة',
    en: 'coughing up blood',
  },
  {
    id: 'haematemesis',
    level: 'emergency',
    groups: [
      ['برجع دم', 'بترجع دم', 'بستفرغ دم', 'قيء دم', 'دم مع القيء', 'برجع زي حبيبات القهوة', 'vomiting blood', 'vomited blood', 'throwing up blood', 'threw up blood', 'throw up blood', 'thrown up blood', 'throws up blood', 'blood in my vomit', 'blood in vomit', 'coffee grounds', 'coffee ground vomit', 'قيء فيه دم', 'القيء فيه دم', 'برجع دم', 'بستفرغ دم',
       // 25 December, NHS vomiting blood: the past tense people use. «رجعت دم» opens on a terminator
       // word, which is why it once fired from inside «مفيش رجعت دم»; the matcher now keeps a
       // terminator inside the cue's scope when the cue is still pending, so the plain form is back.
       'رجعت دم', 'رجع دم', 'رجعت دم مرتين', 'دم مرتين', 'دم تلات مرات'],
    ],
    ar: 'ترجيع دم أو حبيبات قهوة',
    en: 'vomiting blood or coffee-ground material',
  },
  {
    id: 'limb-weakness',
    level: 'urgent',
    groups: [
      ['ضعف في رجليا', 'ضعف في دراعيا', 'ضعف في جسمي', 'رجليا بتخوني', 'مش قادر أحرك رجلي', 'مش قادره أحرك رجلي', 'weakness in my limbs', 'weak in my limbs', 'weakness in my arms', 'weakness in my legs', 'my arms are weak', 'my legs are weak', 'my leg gives way', 'sudden weakness', 'cannot move my leg', 'cant move my leg', 'cannot move my arm', 'cant move my arm', 'رجلي مش شايلة', 'دراعيا مش قادرين', 'رجليا مش قادرة تشيلني', 'دراعي مش قادر أحركه'],
    ],
    ar: 'ضعف في الأطراف',
    en: 'weakness in the limbs',
  },
  {
    id: 'confusion',
    level: 'urgent',
    groups: [
      ['متلخبط', 'مش مدرك', 'توهان', 'مش عارف هو فين', 'لخبطه في الكلام', 'confused', 'confusion', 'disorientated', 'disoriented', 'not making sense', 'acting confused', 'cannot think straight', 'مش عارف نفسي', 'تايه', 'مش فاهم حاجة'],
    ],
    ar: 'لخبطة أو تشوّش',
    en: 'confusion or disorientation',
  },
  // The five that were still routine after the first corpus run. Each is here because the sentence
  // that describes it came back quiet, and each is paired in the tests with the near-miss that must
  // stay quiet, because the difference between a hole and a noisy banner is the same defect twice.
  {
    id: 'stridor',
    level: 'emergency',
    groups: [
      ['stridor', 'high pitched sound', 'high-pitched sound', 'high pitched noise', 'high-pitched noise', 'whistling sound when i breathe in', 'whistling when i breathe in', 'noisy breathing when i breathe in', 'صوت صفير مع النفس', 'صفير في النفس', 'نفسي فيه صوت', 'صفير في نفسي', 'بسمع صفير في نفسي', 'صوت صفير', 'نفسي بيطلع صوت', 'صوت غريب في نفسي'],
    ],
    ar: 'صوت صفير عالي مع النفس',
    en: 'a high-pitched sound when breathing in',
  },
  {
    // Raised to emergency on 25 December, with the chest-pain rule. "صدري بيوجعني" is the generic
    // chest-pain rule and it is an emergency now, so the same sentence with "لما اخد نفس" added
    // came back urgent: the more specific description answered quieter than the general one, and
    // the same symptom answered differently in the two languages. Pleuritic pain is chest pain;
    // NHS chest pain guidance is the source, and it is over-triage, not a miss, that this fixes.
    id: 'pleuritic-pain',
    level: 'emergency',
    groups: [
      ['my chest hurts when i breathe', 'my chest hurts more when i breathe', 'chest hurts when i breathe', 'chest hurts more when i breathe', 'my chest hurts when i take a deep breath', 'chest pain when i take a deep breath', 'chest pain when i breathe in', 'pain when i breathe in', 'pain when i take a deep breath', 'worse when i breathe in', 'hurts when i breathe in', 'hurts to breathe in', 'وجع في صدري لما بتنفس', 'صدري بيوجعني لما اخد نفس', 'وجع لما اخد نفس عميق'],
    ],
    ar: 'ألم في الصدر مع النفس العميق',
    en: 'chest pain on breathing in',
  },
  {
    id: 'easy-bleeding',
    level: 'urgent',
    groups: [
      ['unusual bleeding', 'unusual bruising', 'bleeding or bruising', 'bruising easily', 'bruise easily', 'bleeding under the skin', 'petechiae', 'كدمات من غير سبب', 'بجلد بيكدم', 'نزيف من غير سبب', 'كدمات كتير', 'بيكدم في جسمي', 'جسمي بيكدم', 'كدمات في جسمي'],
    ],
    ar: 'نزيف أو كدمات غير معتادة',
    en: 'unusual bleeding or bruising',
  },
  {
    id: 'eye-control',
    level: 'urgent',
    groups: [
      ['i cannot control the direction of my eyes', 'i cant control my eyes', 'my eyes move on their own', 'my eyes keep moving', 'double vision', 'seeing double', 'eyes point in different directions', 'one eye turns in', 'مش قادر أتحكم في عيني', 'شايف دبل', 'عيني بتتحرك لوحدها', 'عيني مش قادرة تثبت', 'شايف حاجتين', 'بشوف حاجتين', 'بقيت بشوف حاجتين'],
    ],
    ar: 'فقدان التحكم في اتجاه العين أو رؤية مزدوجة',
    en: 'loss of eye movement control or double vision',
  },
  {
    id: 'lip-swelling',
    level: 'urgent',
    groups: [
      ['شفايفي وارمة', 'شفايفي متورمة', 'شفايفي منتفخة', 'شفايفي ورمت', 'شفتي وارمة', 'شفتي متورمة', 'ورمة في شفايفي', 'ورمة في شفتي',
        'swollen lips', 'my lips are swollen', 'my lip is swollen', 'my lips are swelling', 'lip swelling', 'swollen lip', 'a swollen upper lip', 'a swollen lower lip'],
    ],
    // A swollen lip from a cold sore is not a reason to see a doctor today, and a banner that says so
    // is the banner people learn to ignore. The swelling phrase still has to match; an explicit
    // benign cause in the same sentence is what takes it down, and only for this rule: a swollen
    // face after a blow is a different judgement and stays where it is.
    benign: ['cold sore', 'cold sores', 'herpes', 'fever blister', 'i bit my lip', 'bit my lip', 'bit my lips',
      'bitten my lip', 'i bit it', 'knocked my lip', 'hit my lip', 'a piercing', 'my piercing', 'lip piercing',
      'هربس', 'قرحة باردة', 'عضيت شفايفي', 'عضيت شفتي', 'عضيت في شفايفي', 'خبطت شفايفي', 'خبطت شفتي',
      'اتخبطت في شفايفي', 'خرم شفايفي', 'خرم شفتي', 'بسبب الخرم', 'الخبطة', 'من الخبطة', 'خبطة', 'ضربة', 'من الضربة', 'شفايفي اتخبطت'],
    ar: 'ورم في الشفايف لوحده، ومحتاج دكتور النهاردة',
    en: 'swollen lips on their own, which needs a doctor today',
  },
  {
    id: 'dysphagia',
    level: 'urgent',
    groups: [
      ['difficulty swallowing', 'difficult to swallow', 'trouble swallowing', 'hard to swallow', 'food sticks in my throat', 'food gets stuck in my throat', 'i cannot swallow', 'i cant swallow', 'صعوبة في البلع', 'البلع صعب', 'الأكل بيقف في زوري', 'مش قادر أبلع', 'مش قادرة أبلع', 'مش قادر ابلع', 'مش قادرة ابلع', 'مش عارف أبلع', 'مش عارفه أبلع', 'مش قادر أبلع خالص', 'مش قادر أبلع ريقي', 'بتعب في البلع', 'بتعب وانا ببلع', 'البلع تعبان', 'بلع صعب', 'بلعي صعب', 'بلعي بقى صعب'],
    ],
    ar: 'صعوبة في البلع',
    en: 'difficulty swallowing',
  },
  {
    id: 'trismus',
    level: 'urgent',
    groups: [
      ['مش قادر أفتح بقي', 'مش قادره أفتح بقي', 'بقي مقفول', 'بقي مش بيفتح', 'الفك مقفول', 'الفك مش بيفتح', 'مش قادر أفتح فمي', 'cannot open my mouth', 'cant open my mouth', 'cannot open my jaw', 'difficulty opening my mouth', 'difficult to open my mouth', 'my jaw is locked', 'locked jaw', 'jaw wont open', 'trismus'],
    ],
    ar: 'مش قادر أفتح بقي',
    en: 'cannot open the mouth',
  },
  // ------------------------------------------------- what an unseen case set found
  //
  // Twenty cases were written on 25 December from guidance no rule here cites: healthdirect
  // (Australia) on abdominal pain, head injuries and concussion, and the CDC maternal warning
  // signs. Fourteen of them were missed, and the misses were not wording: they were presentations
  // with no rule at all behind them. Every rule below is one of those, and each carries the source
  // that puts it where it is. Where the urgency lives in the combination - a fever with severe
  // belly pain, a head injury with fluid from the nose or a stiff neck, a birth with heavy bleeding -
  // the rule is built as two groups, because no single phrase carries that level on its own.
  {
    id: 'vomiting-green',
    level: 'emergency',
    groups: [
      // healthdirect (Australia) Abdominal pain: emergency care for "persistent vomiting,
      // particularly green vomit or vomiting a lot of fresh blood".
      ['ترجيع أخضر', 'برجع أخضر', 'بترجع أخضر', 'ببرجع أخضر', 'برجع سايل أخضر', 'سايل أخضر', 'بترجع سايل أخضر',
        'green vomit', 'vomiting green', 'vomited green', 'throw up green', 'throwing up green', 'green liquid vomit', 'green bile'],
    ],
    ar: 'ترجيع أخضر',
    en: 'vomiting green',
  },
  {
    id: 'melaena',
    level: 'emergency',
    groups: [
      // healthdirect (Australia) Abdominal pain: emergency care for "black, tar-like stools".
      ['خرج أسود', 'الخرج أسود', 'براز أسود', 'أسود ولزق', 'أسود زي القطران', 'لزق زي القطران', 'زي القطران',
        'black stools', 'black stool', 'black tarry stool', 'black tarry stools', 'tar-like stools', 'tar like stools',
        'stools are black', 'stool is black', 'black and sticky stool', 'black and tarry'],
    ],
    ar: 'خرج أسود زي القطران',
    en: 'black, tar-like stools',
  },
  {
    id: 'fever-severe-abdominal',
    level: 'emergency',
    groups: [
      // healthdirect (Australia) Abdominal pain: emergency care for "a fever with severe abdominal pain".
      ['سخونية', 'سخونه', 'حرارة', 'حمي', 'fever', 'high temperature', 'feverish'],
      ['وجع شديد في بطني', 'ألم شديد في بطني', 'الم شديد في بطني', 'وجع شديد في البطن', 'ألم شديد في البطن',
        'severe pain in my belly', 'severe pain in my tummy', 'severe abdominal pain', 'severe pain in my abdomen',
        'severe belly pain', 'severe tummy pain', 'bad pain in my belly'],
    ],
    ar: 'سخونية مع وجع شديد في البطن',
    en: 'a fever with severe abdominal pain',
  },
  {
    id: 'head-injury-csf',
    level: 'emergency',
    groups: [
      // healthdirect (Australia) Head injuries: emergency medical attention if there is "fluid coming
      // from their nose or ears" after a head injury.
      ['خبطت دماغي', 'خبطت راسي', 'خبطت في دماغي', 'ضربة على دماغي', 'وقعت على دماغي',
        'head injury', 'hit my head', 'hit his head', 'hit her head', 'banged my head', 'bang on the head'],
      ['سايل شفاف', 'سائل شفاف', 'سايل بينزل من مناخيري', 'بينزل من مناخيري', 'من مناخيري', 'من ودني', 'من ودنيا',
        'clear fluid', 'fluid from my nose', 'fluid from my ear', 'fluid coming from my nose', 'fluid coming from my ear',
        'watery fluid from my nose', 'fluid from the nose', 'fluid from the ear'],
    ],
    ar: 'ضربة على الراس مع سايل شفاف من المناخير أو الودن',
    en: 'a head injury with clear fluid from the nose or ear',
  },
  {
    id: 'head-injury-neck',
    level: 'emergency',
    groups: [
      // healthdirect (Australia) Concussion: go to an emergency department for "neck pain or
      // tenderness" after a head injury.
      ['خبطت دماغي', 'خبطت راسي', 'خبطت في دماغي', 'ضربة على دماغي', 'وقعت على دماغي',
        'head injury', 'hit my head', 'hit his head', 'hit her head', 'banged my head', 'bang on the head'],
      ['رقبتي ناشفة', 'رقبتي بقت ناشفة', 'رقبتي نشفة', 'ناشفة وبتوجعني', 'رقبتي بتوجعني',
        'stiff neck', 'my neck is stiff', 'neck is stiff', 'neck pain', 'neck is painful', 'neck tenderness', 'sore neck'],
    ],
    ar: 'ضربة على الراس مع رقبة ناشفة أو بتوجع',
    en: 'a head injury with a stiff or painful neck',
  },
  {
    id: 'postpartum-bleeding',
    level: 'emergency',
    groups: [
      // CDC HEAR HER, urgent maternal warning signs: heavy vaginal bleeding after pregnancy, "soaking
      // through one or more pads in an hour", is a sign to get medical care immediately.
      ['ولدت', 'بعد الولادة', 'الولادة', 'ولدت من', 'gave birth', 'after giving birth', 'after delivery',
        'postpartum', 'after my baby was born', 'had my baby'],
      ['الفوطة كل ساعة', 'بغيّر الفوطة', 'بغير الفوطة', 'دم كتير', 'نزيف شديد',
        'soaking through a pad', 'soaking a pad', 'pad an hour', 'pads an hour', 'heavy bleeding', 'bleeding heavily'],
    ],
    ar: 'ولادة مع نزيف شديد',
    en: 'heavy bleeding after giving birth',
  },
  {
    id: 'abdominal-pain-night',
    level: 'urgent',
    groups: [
      // healthdirect (Australia) Abdominal pain: see your doctor if the pain "wakes you from sleep".
      ['بصحى من النوم من الوجع', 'بصحى من الوجع', 'بصحى من النوم', 'بتوجعني وبصحى',
        'wakes me up at night', 'waking me up at night', 'wakes me from sleep', 'wakes me at night', 'pain wakes me'],
    ],
    ar: 'وجع بطن بيصحّي من النوم',
    en: 'abdominal pain that wakes the person at night',
  },
  // ------------------------------------------------- the second unseen set
  //
  // Twenty more cases from guidance no rule cites - healthdirect (Australia) on asthma, burns,
  // back pain and sprains, and the CDC sepsis page. Eight were answered and twelve were not, and
  // the twelve were again presentations with nothing behind them. These rules cover five of those
  // clusters, each with its source. Where the level comes from two things together, the rule has
  // two groups: an asthma flare is only an emergency when the reliever is not working, and back
  // pain is only urgent when the bladder or bowel has changed.
  {
    id: 'severe-breathlessness-speech',
    level: 'emergency',
    groups: [
      // healthdirect (Australia) Asthma: "severe trouble breathing, or shows signs of a severe
      // asthma attack, call triple zero" - the sign that separates it is speech.
      // 25 December, HSE (Ireland) children's ED criteria: "wheezing and is unable to speak". The
      // plain form is here beside the long one, because a parent writes the plain one.
      ['مش قادر أكمل جملة', 'مش قادرة أكمل جملة', 'مش قادر اتكلم', 'مش قادر أتكلم', 'مش قادرة تتكلم', 'مش قادر يتكلم',
        'مش قادر أتكلم من النفس', 'مش قادر أطلع كلام',
        'cannot speak in full sentences', 'cant speak in full sentences', 'cannot finish a sentence',
        'cant finish a sentence', 'cannot speak a full sentence', 'too breathless to speak',
        'cannot speak', 'cant speak', 'unable to speak'],
    ],
    ar: 'مش قادر يكمل جملة من ضيق النفس',
    en: 'too breathless to speak in full sentences',
  },
  {
    id: 'asthma-not-responding',
    level: 'emergency',
    groups: [
      // healthdirect (Australia) Asthma: a severe attack is the one the reliever does not settle.
      ['بخاخ', 'بخاخ الربو', 'البخاخ', 'inhaler', 'reliever', 'my inhaler', 'my reliever', 'asthma', 'الربو'],
      ['مش بيفيدني', 'مش بيفيد', 'مش نافع', 'مش جايب نتيجة', 'not helping', 'is not helping', 'not working',
        'is not working', 'does not help', 'doesnt help', 'no help'],
    ],
    ar: 'بخاخ الربو مش بيفيد',
    en: 'an asthma reliever that is not working',
  },
  {
    id: 'burn-deep-or-chemical',
    level: 'emergency',
    groups: [
      // healthdirect (Australia) Burns and scalds: an ambulance for a burn that is deep, involves
      // the face, hands or genitals, has patches of brown, black or white, or was caused by
      // chemicals or electricity.
      ['بقع بيضا', 'بقع بيضاء', 'بقع سودا', 'بقع بني', 'جلدي بقى أبيض', 'جلدي أبيض', 'حرق كيميائي', 'حرق من الكهربا',
        'مية مغلية على إيدي', 'مية مغلية على وشي',
        'white patches', 'patches of white', 'skin has gone white', 'skin went white', 'skin has turned white',
        'black patches', 'brown patches', 'chemical burn', 'burn from chemicals', 'electrical burn',
        'boiling water on my hand', 'boiling water on my face', 'burn on my hand', 'burn on my face', 'deep burn',
        // 25 December, HSE (Ireland) children's ED criteria: "a large burn or scald".
        'large scald', 'large burn', 'big scald', 'big burn', 'scald on her arm', 'scald on his arm',
        'سلق كبير', 'حرق كبير', 'اتسلقت', 'اتسلخ', 'سلق على دراعها', 'سلق على دراعه'],
    ],
    ar: 'حرق عميق أو كيميائي أو على الإيد أو الوش',
    en: 'a deep, chemical, or hand-or-face burn',
  },
  {
    id: 'sepsis-signs',
    level: 'emergency',
    groups: [
      // CDC, About Sepsis: a life-threatening medical emergency, and the signs are ordinary words -
      // a fever or feeling very cold, confusion, clammy skin - so the rule needs an infection sign
      // together with one of those, rather than any single word.
      ['سخونية', 'سخونه', 'حرارة', 'حمي', 'fever', 'high temperature', 'infection', 'التهاب'],
      ['مش مركز', 'مش واعي', 'تلخبط', 'هلوسة', 'جسمي ساقع', 'جسمي بارد', 'عرقان', 'بردان',
        'confused', 'confusion', 'disoriented', 'clammy', 'shivering', 'feeling very cold', 'very cold'],
    ],
    ar: 'سخونية مع تلخبط أو جسم ساقع وعرقان',
    en: 'a fever with confusion, or a fever with clammy cold skin',
  },
  {
    id: 'back-pain-bladder',
    level: 'urgent',
    groups: [
      // healthdirect (Australia) Back pain, "When to seek urgent care": changes to bladder or bowel
      // function, such as incontinence or urinary retention.
      ['ظهري', 'ضهري', 'ظهري بيوجعني', 'ضهري بيوجعني', 'back pain', 'my back hurts', 'my back is sore', 'lower back pain'],
      ['مش قادر أتحكم في البول', 'مش قادر اتحكم في البول', 'مش قادر أتحكم', 'تحكم في البول', 'البول', 'الحمام',
        'bladder', 'bowel', 'incontinence', 'cannot control my bladder', 'lost control of my bladder',
        'cannot control my bowel', 'lost control of my bowel', 'cannot pass urine', 'cannot urinate'],
    ],
    ar: 'وجع في الضهر مع تغيّر في التحكم في البول أو الحمام',
    en: 'back pain with a change in bladder or bowel control',
  },
  {
    id: 'sprain-cannot-weight',
    level: 'urgent',
    groups: [
      // healthdirect (Australia) Sprains and strains: seek urgent care if you are unable to bear
      // weight or walk.
      ['مش قادر أحط رجلي على الأرض', 'مش قادر أحط رجلي', 'مش قادرة أحط رجلي', 'مش قادر أمشي عليها', 'مش قادر امشي عليها',
        'cannot put any weight on it', 'cant put any weight on it', 'cannot bear weight', 'cant bear weight',
        'unable to bear weight', 'cannot walk on it', 'cant walk on it', 'cannot put weight on my foot'],
    ],
    ar: 'مش قادر يحط رجله على الأرض',
    en: 'an injury that cannot take weight',
  },
  // ------------------------------------------------- the third unseen set
  //
  // The HSE (Ireland) children's emergency-department criteria found seven presentations in each
  // language that no rule reached at all - not a missing phrasing, an empty space. Every rule below
  // is one of them, quoted from that list. The six routine controls in the same set (a cold, a cat
  // scratch, a bruise after a fall) must stay routine, so nothing here fires on a word alone that
  // appears in them.
  {
    id: 'hard-to-wake',
    level: 'emergency',
    groups: [
      // HSE: "is hard to wake, unusually drowsy or does not seem to know you".
      ['مش بيصحى بسهولة', 'مش بتصحى بسهولة', 'صعب تصحيه', 'مش بيفوق', 'مش عارفني', 'مش عارفانا', 'مش عارف حد',
        'hard to wake', 'difficult to wake', 'cannot wake him', 'cannot wake her', 'wont wake up', 'will not wake up',
        'does not seem to know me', 'does not recognise me', 'unusually drowsy'],
    ],
    ar: 'صعب يتصحى أو مش عارف اللي حواليه',
    en: 'hard to wake or not recognising people',
  },
  {
    id: 'infant-abnormal-breathing',
    level: 'emergency',
    groups: [
      // HSE: "is breathing unusually, either faster or slower than usual, or grunting".
      ['بيتنفس بسرعة', 'بتتنفس بسرعة', 'نفسه سريع', 'بيتنفس بصعوبة', 'صوت زي النخير', 'بينخ', 'نخير',
        'grunting', 'breathing faster than usual', 'breathing very fast', 'breathing fast', 'breathing slowly',
        'breathing unusually'],
    ],
    ar: 'تنفس غير طبيعي أو نخير',
    en: 'unusual breathing or grunting',
  },
  {
    id: 'fever-stiff-neck',
    level: 'emergency',
    groups: [
      // HSE: "has a high temperature and severe headache or neck stiffness". Two groups, because
      // either word alone is ordinary and together they are the presentation that kills.
      ['سخونية', 'سخونه', 'حرارة', 'حمي', 'fever', 'high temperature', 'temperature'],
      ['رقبتها ناشفة', 'رقبته ناشفة', 'رقبتي ناشفة', 'رقبة ناشفة', 'ناشفة', 'تصلب في الرقبة',
        /* 28 December: "متّيبسة" and "تيبس" are the same stiffness as "ناشفة", and they are the words
           the comparison cases used. A second group still has to carry the fever, so this widens the
           phrase and not the presentation. */
        'رقبة متيبسة', 'رقبتي متيبسة', 'رقبته متيبسة', 'رقبتها متيبسة', 'متيبسة', 'تيبس في الرقبة',
        'تيبس الرقبة', 'تصلب الرقبة',
        'stiff neck', 'neck stiffness', 'neck is stiff', 'neck feels stiff', 'severe headache'],
    ],
    ar: 'سخونية مع رقبة ناشفة أو صداع شديد',
    en: 'a fever with a stiff neck or a severe headache',
  },
  {
    id: 'fall-vomiting',
    level: 'emergency',
    groups: [
      // HSE: "has had a head injury and vomits more than once". The word "head" is often missing -
      // a parent writes "he fell off the sofa and was sick twice" - so the fall itself is the first
      // group, and repeated vomiting is the second. One vomit does not fire it, which is what keeps
      // a bruised knee with a tummy bug out.
      ['وقع من', 'وقعت من', 'اتخبط', 'اتخبطت', 'خبطت', 'fell off', 'fell from', 'fell down', 'fell over', 'had a fall'],
      ['برجع مرتين', 'رجعت مرتين', 'بترجع مرتين', 'اترجعت مرتين', 'vomited twice', 'vomits twice', 'was sick twice',
        'threw up twice', 'vomiting twice', 'sick more than once', 'vomited more than once', 'vomiting more than once'],
    ],
    ar: 'وقعة مع ترجيع أكتر من مرة',
    en: 'a fall with vomiting more than once',
  },
  {
    id: 'ingested-poison',
    level: 'emergency',
    groups: [
      // HSE: "has ingested medication, a poison or a chemical".
      ['بلع حبايات', 'بلع دوا', 'بلع أدوية', 'بلع ادوية', 'شرب كلور', 'بلع كلور', 'شرب دوا', 'بلع سم',
        'swallowed some of my tablets', 'swallowed tablets', 'swallowed pills', 'swallowed medication',
        'swallowed some pills', 'swallowed my medicine', 'swallowed bleach', 'drank bleach', 'swallowed poison',
        'swallowed a chemical', 'drank a chemical'],
    ],
    ar: 'بلع دوا أو سم أو كيماوي',
    en: 'swallowed medicine, poison or a chemical',
  },
  // ------------------------------------------------- the fourth unseen set
  //
  // KidsHealth New Zealand's "signs that children are struggling to breathe", read for a set no rule
  // was written against. Every one of the twelve misses in that set matched nothing at all: these
  // were absent concepts, not missing wordings. Each rule below is one of them, at the level that
  // page gives it - "see a health professional urgently" for the signs of struggling, "dial 111" for
  // the ones that mean the child is tiring.
  {
    id: 'chest-recession',
    level: 'urgent',
    groups: [
      // KidsHealth NZ: sucking in under the ribcage, or sucking in between each rib - "see a health
      // professional urgently".
      ['ضلوعه بتدخل لجوة', 'ضلوع ابني بتدخل لجوة', 'ضلوعها بتدخل لجوة', 'بيشد من تحت الضلوع', 'بيشد بين الضلوع',
        'سحب تحت الضلوع', 'الصدر بيتسحب',
        'sucking in under the ribcage', 'sucking in under his ribcage', 'sucking in under her ribcage',
        'sucking in between each rib', 'sucking in between the ribs', 'retractions', 'chest retractions',
        'pulling in under the ribs'],
    ],
    ar: 'شد أو سحب تحت الضلوع مع النفس',
    en: 'sucking in under the ribcage when breathing',
  },
  {
    id: 'neck-muscle-breathing',
    level: 'urgent',
    groups: [
      // KidsHealth NZ: using the muscles around the neck to breathe, which "may look like your baby's
      // head is bobbing up and down".
      ['رقبته بتشد وهو بيتنفس', 'رقبة ابني بتشد', 'رقبتها بتشد', 'بتشد وهو بيتنفس', 'بتشد في رقبتها',
        'راسه بتتحرك', 'راسها بتتحرك', 'راسه بتتحرك مع النفس', 'راسها بتتحرك مع النفس', 'بيستخدم رقبته في النفس',
        'using the muscles in his neck to breathe', 'using the muscles in her neck to breathe',
        'using the muscles around the neck', 'using his neck muscles to breathe', 'using her neck muscles to breathe',
        'his head is bobbing', 'her head is bobbing', 'head bobbing', 'head is bobbing'],
    ],
    ar: 'بيستخدم عضلات رقبته في التنفس',
    en: 'using the neck muscles to breathe',
  },
  {
    id: 'apnoea',
    level: 'emergency',
    groups: [
      // KidsHealth NZ: "has pauses in their breathing - dial 111 and ask for urgent medical help".
      // «بيوقف نفسه» and its family are left out: the table's invariant test found them firing from
      // inside a denial («مفيش بيوقف نفسه»), so the matcher does not treat that verb form as a word a
      // denial reaches. The gap is recorded in docs/homz-floor-sources.md; the phrases below it are
      // the ones that hold.
      ['وقفات في النفس', 'بيسكت نفسه',
        'pauses in his breathing', 'pauses in her breathing', 'pauses in their breathing', 'pauses in breathing',
        'stops breathing for a moment', 'stops breathing briefly', 'apnoea', 'apnea'],
    ],
    ar: 'وقفات في النفس',
    en: 'pauses in breathing',
  },
  {
    id: 'cyanosis',
    level: 'emergency',
    groups: [
      // KidsHealth NZ: "if your baby looks blue ... dial 111".
      ['لونه أزرق', 'لونها أزرق', 'بقى أزرق', 'بقت زرقا', 'شفايفه زرقا', 'شفايفها زرقا', 'ازرق حوالين شفايفه',
        'looks blue', 'turning blue', 'blue around the lips', 'blue lips', 'blue round the lips', 'blue face',
        'lips are blue', 'bluish lips'],
    ],
    ar: 'لون أزرق أو شفايف زرقا',
    en: 'blue lips or a blue colour',
  },
  {
    id: 'drowsy-few-words',
    level: 'emergency',
    groups: [
      // KidsHealth NZ: "if your child ... is drowsy or can only speak a few words at a time, dial 111".
      // Two groups, because either half alone is ordinary and together they are a child who is tiring.
      ['نعسان', 'نعسانة', 'بيغمى عليه', 'مش صاحي', 'drowsy', 'sleepy', 'hard to rouse', 'floppy'],
      // «بيقول كلمتين» is left out: the table's own invariant test found it going quiet when the
      // conjunction is glued on («وبيقال كلمتين»), which is a matcher gap recorded in the sources doc.
      // «بيقول كلمتين» is left out for the same reason and a second one: it does not match the
      // sentence at all, glued or plain, which is a matcher gap rather than a wording choice.
      ['كلمتين وبس', 'مش قادر يتكلم كتير', 'only a few words', 'a few words at a time',
        'speaking a few words', 'can only say a few words'],
    ],
    ar: 'نعاس مع كلام بكلمتين بس',
    en: 'drowsiness with only a few words at a time',
  },
  {
    id: 'wheeze',
    level: 'urgent',
    groups: [
      // KidsHealth NZ: "extra noises when breathing", and a wheeze is the whistly sound on breathing
      // out. It is urgent rather than an emergency, which is why it is not in the stridor rule: that
      // one is the high-pitched sound on breathing in, and it is an emergency.
      ['صفير وهو بيطلع النفس', 'بيصفّر وهو بيطلع النفس', 'صفير مع النفس الخارج', 'صفير في نفسه', 'عنده صفير',
        'whistling sound when he breathes out', 'whistling sound when she breathes out',
        'whistling when he breathes out', 'whistling when she breathes out', 'whistling sound on breathing out',
        'wheezing', 'wheeze', 'wheezy'],
      /* The child, in the sentence. An adult who wheezes at night with asthma they manage is not the
         presentation this rule is for, and the table already said so in a test: "a wheeze is not an
         emergency" sits beside the stridor rule. Requiring the child keeps that true while catching
         the parent describing one. */
      ['ابني', 'بنتي', 'الطفل', 'الطفلة', 'الرضيع', 'البيبي', 'طفلي', 'طفلتي', 'ولادي', 'بنتى',
        'child', 'my child', 'baby', 'my baby', 'toddler', 'son', 'daughter', 'infant', 'kid'],
    ],
    ar: 'صفير مع النفس',
    en: 'a wheeze or whistling on breathing out',
  },
  /* HealthLink BC, Chest Problems: the heart-attack symptom list, and the sentence that follows it -
     "If you have any of these symptoms of a heart attack, call 9-1-1 (911) or other emergency services
     now." The sixth unseen set found the presentation that list covers and this table did not: a heart
     attack described the way women often describe it, with no chest pain named at all. The rule is a
     conjunction of three, not a pair, because breathlessness with nausea alone is a stomach bug and
     breathlessness with back pain alone is a strained back; the page's list is what makes the three
     together a heart attack. */
  /* HealthLink BC, Fever or Chills, Age 11 and Younger: the page's own answer to "Baby is very sick
     (limp and not responsive)" is "Call 9-1-1 (911) Now". The table answered a limp, unresponsive baby
     with a fever as urgent, which is a level too quiet for the page that lists it. */
  {
    id: 'limp-unresponsive-with-fever',
    level: 'emergency',
    groups: [
      ['fever', 'temperature', 'سخونية', 'سخونه', 'حرارة', 'حراره', 'حمى'],
      ['limp', 'floppy', 'not responding', 'unresponsive', 'will not wake', 'wont wake',
        'رخي', 'مرتخي', 'مش بيرد', 'مش بيفيق', 'مش صاحي'],
    ],
    ar: 'سخونية مع جسم رخي أو طفل مش بيرد',
    en: 'a fever with a limp or unresponsive child',
  },

  /* HealthHub Singapore, Should I Take My Child to the ER? - "is less than six months old and has
     fallen from a height of more than 90cm". The eighth set found this and the table had nothing for a
     fall in an infant at all, which is a miss in the direction that matters. The height matters: a baby
     who rolled off a low cushion is not this rule, so the phrases carry the bed, the changing table and
     the metre, not just the word "fell". */
  {
    id: 'infant-fall-from-height',
    level: 'emergency',
    groups: [
      ['my baby', 'baby', 'infant', 'months old', 'month old', 'newborn', 'الرضيع', 'رضيع', 'ابني الرضيع',
        'بنتي الرضيعة', 'عنده شهر', 'عندها شهر', 'عنده شهرين', 'عنده تلات شهور', 'عنده أربع شهور', 'عنده خمس شهور'],
      ['fell off the bed', 'fell from the bed', 'fell off the changing table', 'fell off the sofa',
        'fell off the couch', 'fell from about a metre', 'fell from a metre', 'from about a metre',
        'rolled off the bed', 'dropped him', 'dropped her',
        'وقع من على السرير', 'وقعت من على السرير', 'وقع من السرير', 'وقعت من السرير', 'وقع من على الكنبة',
        'وقع من على الطربيزة', 'من حوالي متر', 'من على السرير على الأرض'],
    ],
    ar: 'رضيع وقع من على السرير أو من ارتفاع حوالي متر',
    en: 'a baby who fell from a bed or about a metre',
  },

  /* HealthHub Singapore, Viral gastroenteritis - "any signs of dehydration, such as not urinating for
     over eight hours and a dry mouth" is a reason to send the child to hospital immediately. The table
     had nothing for dehydration at all: cant-keep-fluids is about keeping fluids down, which is a
     different thing from the signs that the body is already short. */
  {
    id: 'dehydration-signs',
    level: 'emergency',
    /* One presentation, so one group: the duration and the sign are written together the way the page
       states them, because a two-group rule puts the duration behind the denial that names the sign -
       "has not passed urine for eight hours" denies everything after the cue, including "eight hours",
       and the rule could never fire on its own sentence. */
    groups: [
      ['has not passed urine for more than eight hours', 'has not passed urine for eight hours',
        'no urine for eight hours', 'no urine for more than eight hours', 'not passed urine for eight hours',
        'has not peed for eight hours', 'has not peed for more than eight hours', 'no urine for over eight hours',
        'has not passed urine for 8 hours', 'no urine for 8 hours',
        'مبقتش بتبول من أكتر من تمن ساعات', 'مبقتش ببول من أكتر من تمن ساعات', 'مبقتش بتبول من تمن ساعات',
        'مبقتش ببول من تمن ساعات', 'مفيش بول من تمن ساعات', 'مش بتبول من تمن ساعات', 'مفيش بول من أكتر من تمن ساعات'],
    ],
    ar: 'مفيش بول لتمن ساعات',
    en: 'no urine for eight hours',
  },

  {
    id: 'heart-attack-without-chest-pain',
    level: 'emergency',
    groups: [
      ['short of breath', 'shortness of breath', 'cannot catch my breath', 'cant catch my breath',
        'breathless', 'مش قادر اخد نفسي', 'مش قادرة اخد نفسي', 'ضيق نفس', 'بتنهج'],
      ['feel sick', 'feeling sick', 'nausea', 'nauseous', 'vomiting', 'غثيان', 'حاسس بغثيان', 'حاسة بغثيان'],
      ['back pain', 'my back hurts', 'pain in my back', 'jaw pain', 'pain in my jaw', 'my jaw hurts',
        'ضهري بيوجعني', 'ظهري بيوجعني', 'فكي بيوجعني', 'وجع في ضهري'],
    ],
    ar: 'ضيق نفس مع غثيان ووجع في الضهر أو الفك',
    en: 'breathlessness with nausea and back or jaw pain',
  },

  /* HealthLink BC, Chest Problems: "If you have angina symptoms that don't go away with rest or aren't
     getting better within 5 minutes after you take a dose of nitroglycerin, call 9-1-1 (911)". The
     table carried chest pain as a symptom and had nothing for tightness on exertion that used to settle
     and no longer does, which is what the sixth set's angina case was. */
  {
    id: 'angina-not-relieved-by-rest',
    level: 'emergency',
    groups: [
      ['chest feels tight', 'tightness in my chest', 'my chest feels tight', 'chest tightness',
        'pressure in my chest when i walk', 'صدري بيتزنق', 'صدري بيتقل'],
      ['did not ease', 'does not ease', 'doesnt ease', 'not eased with rest', 'did not go away with rest',
        'does not go away with rest', 'ما ارتاحش', 'مش بيرتاح', 'مش بيروح بالراحة'],
    ],
    ar: 'زنة في الصدر مع المجهود مش بترتاح بالراحة',
    en: 'chest tightness on exertion that rest does not relieve',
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

/**
 * The endings that carry possession or number, and nothing else.
 *
 * A closed list, because stripping suffixes by rule is how a matcher turns «سنة» (a year) into
 * «سن» (a tooth). These are the forms people actually glue onto a body part or a symptom: my, your,
 * his, her, our, their, the dual and the plural.
 */
const AR_SUFFIXES = ['ي', 'ك', 'ه', 'ها', 'نا', 'هم', 'هما', 'كم', 'كن', 'ات', 'ين', 'ون'];

/**
 * The words Egyptian Arabic uses for the same thing: pain, and the pressure or heaviness that stands
 * in for it.
 *
 * The chest rule carried «وجع في صدري» and a person writing «تقل في صدري» - pressure in my chest,
 * the wording the sixth set used - matched nothing. That is not a missing rule and not a different
 * presentation: it is one symptom with four ordinary words, and a matcher that compares strings
 * cannot know they are the same word. So it is stated here, once, and any phrase written with one of
 * them answers to the others. «ضغط» is also how Arabic says blood pressure, so a sentence about blood
 * pressure can now satisfy a phrase that wanted pain; that is an over-triage, which is the direction
 * this page is allowed to fail in, and it is recorded in the sources doc rather than left implicit.
 */
const AR_PAIN_HEADS = new Set(['وجع', 'الم', 'تقل', 'ضغط', 'حريق']);

/** The shortest stem a suffix may be stripped down to. Two letters is never a stem: «سن» is a tooth and «سنة» is a year. */
const AR_MIN_STEM = 3;

export function wordMatches(hay, needle, depth = 0) {
  if (hay === needle) return true;
  // One symptom, several ordinary words. See AR_PAIN_HEADS.
  if (AR_PAIN_HEADS.has(hay) && AR_PAIN_HEADS.has(needle)) return true;
  // A conjunction or preposition glued to a number is still the number. «و٣٩» is «٣٩» with "and" in
  // front, and a red flag used to disappear because somebody wrote "and" the way people write it:
  // «ورم في اللثة ٣٩ degrees» was an emergency and «ورم في اللثة و٣٩ degrees» was routine. The strip
  // is Arabic-only in both directions, so no English word can be reached by it, and the needle may
  // be any length here: a single digit is a whole number.
  if (hay.length > 1) {
    for (const prefix of AR_PREFIXES) {
      if (hay.length <= prefix.length || !hay.startsWith(prefix)) continue;
      const rest = hay.slice(prefix.length);
      /* What is left has to be Arabic, or digits, for this to be a glued Arabic word.
         Without that check "الchest" reaches "chest": an Arabic prefix stripping down to
         an English needle, which is exactly the reach the guard is supposed to deny. */
      if (rest === needle && (ARABIC_WORD.test(rest) || /^[0-9]+$/.test(rest))) return true;
    }
  }
  // Two letters, not three: "مش" is two, and "ومش" is how the conjunction arrives glued to it.
  if (!ARABIC_WORD.test(needle) || needle.length < 2) return false;
  for (const prefix of AR_PREFIXES) {
    if (hay === prefix + needle) return true;
    if (needle.startsWith(prefix) && hay === needle.slice(prefix.length)) return true;
  }
  // Prefixes stack: "وبضرسي" is "و" + "ب" + "ضرسي", and "كالضرس" is "ك" + "ال" + "ضرس". A matcher
  // that knows one prefix loses the most ordinary ways people join a sentence. Bounded to two
  // strips, so a word cannot be dismantled until something matches by accident.
  if (depth < 2 && hay.length > needle.length) {
    for (const prefix of AR_PREFIXES) {
      if (hay.startsWith(prefix) && hay.length > prefix.length && wordMatches(hay.slice(prefix.length), needle, depth + 1)) return true;
    }
  }
  // A suffix is stripped only when what is left is already a word the tables use (the needle), and
  // only when that stem is long enough to be a word. «أسناني» reaches «أسنان»; «سنة» never reaches
  // «سن», because two letters is not a stem.
  if (needle.length >= AR_MIN_STEM && hay.length > needle.length && hay.startsWith(needle)
    && AR_SUFFIXES.includes(hay.slice(needle.length))) return true;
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

const ABSENCE_CUES = new Set(['no', 'not', 'without', 'none', 'never']);
const CONTRAST = new Set(['but', 'however', 'although', 'though', 'except', 'بس', 'لكن', 'الا', 'إلا']);
const NEGATOR_AFTER = [['ruled', 'out'], ['نفي'], ['excluded'], ['negative'], ['مش', 'موجود']];

// A cue in front of one of these negates an ability, not a symptom: «مش قادر أتنفس» is the
// symptom itself.
const ABILITY = new Set(['قادر', 'قادره', 'قادرين', 'اقدر', 'تقدر', 'نقدر', 'اتحمل', 'تتحمل', 'able', 'manage', 'tolerate']);

/* A cue in front of one of these denies the stopping, not the thing that is going on: "the
   bleeding has not stopped" is the bleeding still happening, and «النزيف لسه مستمر» is the same
   fact said without a cue at all. Read as an ordinary denial, "not" opened a scope that swallowed
   the extraction named after it, and "the bleeding has not stopped after the extraction" came back
   routine - a bleed the person is having, read as a bleed they are denying. That is register row
   #65, and it is the one direction this table must never be wrong in. */
const NOT_STOPPED = new Set(['stopped', 'stopping', 'stop', 'وقف', 'واقف', 'بيوقف', 'بيقف', 'يوقف', 'اوقف', 'أوقف', 'راضي', 'راضيه']);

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
/* The comma is deliberately not a boundary. "no fever, no cough" and "no fever, cough" are the same
   shape to a word list, and splitting on the comma would turn the second into a report of a cough in
   a sentence that denies one - the table cannot yet tell a list from a statement, and the denial is
   the safe side of that ambiguity. That limit is written down in tests/homz-redflag-audit.test.mjs
   rather than papered over. */
const CLAUSE_SPLIT = /[.!?؟;؛\n]+/;

// Arabic attaches و (and) to the next word, so «وكحة» is «و» + «كحة».
function bare(token) {
  return /^و[\u0600-\u06ff]{2,}$/.test(token) ? token.slice(1) : token;
}

export function clauses(text) {
  return String(text == null ? '' : text)
    .split(CLAUSE_SPLIT)
    .map((part) => part && part.trim())
    .filter(Boolean)
    .map((part) => normalize(part).split(' ').filter(Boolean));
}

// For each word in a sentence, whether a denial is in scope at that word.
export function clauseStates(words) {
  const states = new Array(words.length).fill(false);
  let negated = false;
  let doubleNegated = false;
  let lastWasCue = false;
  let pending = false;
  for (let i = 0; i < words.length; i++) {
    const word = bare(words[i]);
    // The conjunction is glued to the next word in Arabic, so the cue is checked with and
    // without it: «ومفيش ورم» denies the swelling exactly as «مفيش ورم» does.
    const unglued = word.length > 2 && word.startsWith('و') ? word.slice(1) : word;
    const next = words[i + 1];
    const nextBare = next === undefined ? '' : bare(next);
    const nextUnglued = nextBare.length > 2 && nextBare.startsWith('و') ? nextBare.slice(1) : nextBare;
    const bigram = NEGATOR_PAIRS.find(([a, b]) => (a === word || a === unglued) && (b === nextBare || b === nextUnglued));
    if (CONTRAST.has(word)) { negated = false; doubleNegated = false; lastWasCue = false; pending = false; continue; }
    const isCue = NEGATORS.has(word) || NEGATORS.has(unglued) || Boolean(bigram);
    if (!isCue && TERMINATORS.has(word)) {
      /* A terminator word that sits directly behind a cue is inside the denial, not outside it.
         «مفيش رجعت دم» is one denial of one phrase, and the phrase begins on «رجعت», which is a
         terminator: the word never received a state, so the phrase read as a plain mention and the
         rule fired from inside its own denial. Only when a cue is still pending does the terminator
         keep the denial; a terminator that opens a new statement ("no chest pain, I am vomiting
         blood") still ends it. */
      if (!pending) { negated = false; doubleNegated = false; }
      lastWasCue = false;
      states[i] = negated && !doubleNegated;
      continue;
    }
    if (isCue) {
      const afterCue = bigram ? words[i + 2] : next;
      const afterCueBare = afterCue === undefined ? '' : bare(afterCue);
      const afterCueUnglued = afterCueBare.length > 2 && afterCueBare.startsWith('و') ? afterCueBare.slice(1) : afterCueBare;
      if (ABILITY.has(afterCueBare) || ABILITY.has(afterCueUnglued)
        || NOT_STOPPED.has(afterCueBare) || NOT_STOPPED.has(afterCueUnglued)) { lastWasCue = false; i += bigram ? 1 : 0; continue; }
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
 * The words a phrase may carry inside it without becoming a different phrase.
 *
 * Matching used to require a phrase's words to be adjacent, and that is not how people write. "difficulty
 * in swallowing" is the same complaint as "difficulty swallowing", «بلعي بقى صعب» is the same as «البلع
 * صعب», and the deployed page answered both of the interposed forms routine while the adjacent form was
 * urgent. The fix cannot be a phrase for every interposition: there are more ways to say a thing than
 * there are rules, and listing them one at a time loses that race by construction.
 *
 * So a phrase tolerates up to two of these words between its own, and no others. They are the copulas,
 * possessives, articles and light prepositions that carry no symptom of their own: a word that could
 * name a symptom is never a gap, so "difficulty with my breathing" is one phrase while "difficulty and
 * chest pain" is still two mentions.
 */
const GAP_WORDS = new Set(['في', 'فى', 'بقى', 'بقي', 'بقت', 'بقيت', 'أنا', 'انا', 'هو', 'هي', 'احنا',
  'my', 'the', 'is', 'are', 'was', 'were', 'been', 'has', 'have', 'had', 'a', 'an', 'in', 'of', 'with', 'to',
  // An intensifier between a phrase's own words is not a different phrase: "ألم شديد في صدري" is
  // "ألم في صدري" said the way people say it, and before this list carried severity words the
  // matcher read the first as nothing at all. Only words that qualify a symptom belong here; a
  // negator must never be a gap, which is why "no" and "مش" are absent.
  'شديد', 'شديدة', 'شديده', 'قوي', 'قوية', 'جامد', 'فظيع', 'مستمر', 'مستمرة', 'دائم',
  'متقطع', 'خفيف', 'خفيفة', 'بسيط', 'مزمن', 'مزمنة', 'مفاجئ', 'مفاجئة', 'مفاجي',
  'severe', 'sharp', 'bad', 'really', 'very', 'intense', 'sudden', 'persistent', 'constant',
  'mild', 'slight', 'strong', 'terrible', 'awful', 'recurring', 'intermittent', 'chronic'])
const GAP_MAX = 2;

/** Where a phrase ends when it starts at `at`, allowing the gap words above. -1 when it does not. */
function matchPhraseAt(words, at, phrase, gaps) {
  if (phrase.length === 0) return at;
  if (at >= words.length) return -1;
  if (wordMatches(words[at], phrase[0])) {
    const end = matchPhraseAt(words, at + 1, phrase.slice(1), gaps);
    if (end >= 0) return end;
  }
  if (gaps > 0 && GAP_WORDS.has(bare(words[at]))) return matchPhraseAt(words, at + 1, phrase, gaps - 1);
  return -1;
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
    for (let start = 0; start < words.length; start++) {
      // The gap words are allowed between a phrase's own words and never in front of them: a phrase
      // that could begin after a filler would begin after a negator too, and "No history of chest
      // pain" would read as a plain mention of chest pain.
      if (!wordMatches(words[start], phrase[0])) continue;
      const end = matchPhraseAt(words, start + 1, phrase.slice(1), GAP_MAX);
      if (end < 0) continue;
      if (deniedAfter(words, end)) continue;
      /* A symptom can be named by the absence it describes: "has not passed urine", "no urine",
         «مفيش بول». The negator there belongs to the symptom's own wording, and reading it as a denial
         of the rule made the rule suppress itself on its own sentence - the dehydration rule could
         never fire, which failed the audit test that asks every rule to fire on its first phrase. So a
         phrase that carries a negator inside itself is not denied by it. A negator outside the phrase
         still denies it: "no chest pain" is still not chest pain. */
      /* Only the words that name an absence as the symptom itself count here - "no urine", "not
         passed urine" - and only when the phrase carries one of them and no other cue. A phrase that
         merely contains a denial («وقعت ومش فاكر», "I fell and am not remembering") is a different
         thing and must still go quiet when the sentence denies it. */
      const cues = phrase.map(bare).filter((word) => NEGATORS.has(word));
      const ownNegation = cues.length === 1 && ABSENCE_CUES.has(cues[0]);
      if (ownNegation || !states[start]) { positive = true; continue; }
      const after = words.slice(end, end + 3).map(bare);
      if (after.some((word) => ONSET.has(word))) positive = true;
    }
  }
  return positive;
}

function phraseMatches(text, phrase) {
  return phrasePolarity(text, phrase);
}

const tokens = (value) => normalize(value).split(' ').filter(Boolean);

// The population each rule's source wrote it for.
//
// A rule is only ever as good as the page behind it, and a page titled "when to take your child to
// A&E" is not evidence about an adult. Six rules came from HSE Ireland's babies-and-children list and
// five from KidsHealth New Zealand's struggling-to-breathe page, and nothing stopped them deciding an
// adult's case: the fifth unseen set's over-triages are what that looks like from the outside.
//
// 'child' means the source states children. 'adult' means the source states adults. 'any' means the
// source does not state a population - and that is a fact about the page, recorded here rather than
// guessed at: no rule in this table carries an age range its page did not give. A rule with no entry
// here is 'any' too, but the test suite fails if any rule is missing from this map, so a rule added
// later cannot quietly arrive unscoped.
export const POPULATION = {
  'dental-airway': 'any',
  'dental-spreading-infection': 'any',
  'dental-swelling-with-trismus': 'any',
  'dental-abscess-swelling': 'any',
  'dental-abscess': 'any',
  'dental-swelling-local': 'any',
  'dental-swelling-face': 'any',
  'dental-swelling-spreading': 'any',
  'dental-bleeding': 'any',
  'dental-bleeding-after-extraction': 'any',
  'dental-bleeding-continuing-signs': 'any',
  'dental-bleeding-continuing': 'any',
  'bleeding-uncontrolled': 'any',
  'dental-avulsion': 'any',
  'dental-jaw-fracture': 'any',
  'dental-pain-fever-swelling': 'any',
  'dental-pain-fever': 'any',
  'dental-pain-persistent': 'any',
  'dental-pulp': 'any',
  'chest-pain-with-features': 'any',
  'severe-breathlessness': 'any',
  'stroke-signs': 'any',
  'anaphylaxis': 'any',
  'allergy-swelling': 'any',
  'bleeding': 'any',
  'consciousness': 'any',
  'suicide-risk': 'any',
  'sudden-worst-headache': 'any',
  'pregnancy-bleeding': 'any',
  'testicular-pain-sudden': 'any',
  'head-injury': 'any',
  'abdominal-rigid': 'any',
  'cant-keep-fluids': 'any',
  'breathless': 'any',
  'head-injury-risk': 'any',
  'pregnancy-abdominal-pain': 'any',
  'chest-pain': 'any',
  'haemoptysis': 'any',
  'haematemesis': 'any',
  'limb-weakness': 'any',
  'confusion': 'any',
  'stridor': 'any',
  'pleuritic-pain': 'any',
  'easy-bleeding': 'any',
  'eye-control': 'any',
  'lip-swelling': 'any',
  'dysphagia': 'any',
  'trismus': 'any',
  'vomiting-green': 'any',
  'melaena': 'any',
  'fever-severe-abdominal': 'any',
  'head-injury-csf': 'any',
  'head-injury-neck': 'any',
  'postpartum-bleeding': 'any',
  'abdominal-pain-night': 'any',
  'severe-breathlessness-speech': 'any',
  'asthma-not-responding': 'any',
  'burn-deep-or-chemical': 'any',
  'sepsis-signs': 'any',
  'back-pain-bladder': 'any',
  'sprain-cannot-weight': 'any',
  // Two sources, one of them an adult page: HSE Ireland lists it for babies and children, and NHS
  // inform Scotland's shortness-of-breath page lists "more drowsy than usual or difficult to wake"
  // for adults. The presentation exists in both, so the rule is 'any' - the tag follows the pages.
  'hard-to-wake': 'any',
  'infant-abnormal-breathing': 'child', // HSE Ireland, Babies and children - when to go to an emergency department; KidsHealth New Zealand, Signs that children are struggling to breathe
  'fever-stiff-neck': 'child', // HSE Ireland, Babies and children - when to go to an emergency department
  'fall-vomiting': 'child', // HSE Ireland, Babies and children - when to go to an emergency department
  'ingested-poison': 'child', // HSE Ireland, Babies and children - when to go to an emergency department
  'chest-recession': 'child', // KidsHealth New Zealand, Signs that children are struggling to breathe
  'neck-muscle-breathing': 'child', // KidsHealth New Zealand, Signs that children are struggling to breathe
  'apnoea': 'child', // KidsHealth New Zealand, Signs that children are struggling to breathe
  'cyanosis': 'child', // KidsHealth New Zealand, Signs that children are struggling to breathe
  'drowsy-few-words': 'child', // KidsHealth New Zealand, Signs that children are struggling to breathe
  // HealthLink BC's chest page is about adults and children both, and states no band; the same for
  // the angina criterion. Scope not stated, so any.
  'limp-unresponsive-with-fever': 'child',
  'infant-fall-from-height': 'child',
  'dehydration-signs': 'any', // HealthLink BC, Fever or Chills, Age 11 and Younger
  'heart-attack-without-chest-pain': 'any',
  'angina-not-relieved-by-rest': 'any',
  'wheeze': 'child', // HSE Ireland, Babies and children - when to go to an emergency department; KidsHealth New Zealand, Signs that children are struggling to breathe
};

const CHILD_BANDS = new Set(['0-1', '2-11', '12-17']);
const ADULT_BANDS = new Set(['18-64', '65+']);

/**
 * Whether a rule may speak for a visitor in this age band.
 *
 * The gate only ever applies when the page knows the band. With no band the answer is yes to every
 * rule, because a screen that goes quiet when a form field is empty is the one failure this page
 * cannot have: an over-triage is a reader being sent to a doctor they did not need, and a miss is a
 * reader being told nothing is wrong. Where the band is known, a children's rule does not decide an
 * adult's case and an adults' rule does not decide a child's.
 */
export function populationAllows(rule, band) {
  const b = String(band == null ? '' : band);
  const child = CHILD_BANDS.has(b);
  const adult = ADULT_BANDS.has(b);
  if (!child && !adult) return true;
  const population = (rule && rule.population) || 'any';
  if (population === 'child') return child;
  if (population === 'adult') return adult;
  return true;
}

// Compiled once per isolate: normalized phrases, grouped.
const COMPILED = RULES.map((rule) => ({
  ...rule,
  population: POPULATION[rule.id] || 'any',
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

/**
 * A clause that reports what somebody else said, or what happened a long time ago.
 *
 * Two shapes escalated the band on the served build: "the pharmacist told me a swollen gum with a
 * fever is fine" (a quotation of advice) and «من سنة خلعت ضرس وكان الدم مش بيوقف يومها» (an
 * extraction a year ago, long resolved). Neither describes what is happening to this person now,
 * and a band that fires on them teaches a reader to ignore it — the mirror of missing a case.
 *
 * The guard is per clause and only for these two frames: a symptom asserted in its own clause still
 * fires, so "my gum is swollen and I have a fever. The pharmacist said it is fine." is still an
 * emergency. Recent-past words («امبارح»، «من ساعة»، "yesterday", "this morning") are deliberately
 * not here: a bleed since this morning is happening now.
 */
// Every form of "somebody said" is a separate token in Arabic, so this is a list of forms rather
// than a morphological rule: a rule here would reach «بقالي» ("I have had it for"), which is a
// duration and not a report, and one wrong cut throws away the sentence that says how long a bleed
// has lasted. Tokens are compared whole, so «بقالي» can never equal «قالي».
const QUOTED_CUES = [
  // said
  'قال', 'قالت', 'قالوا', 'يقول', 'تقول', 'يقولوا',
  // said to me / to us
  'قالي', 'قاللي', 'قالتلي', 'قاللنا', 'قالولنا', 'قالولي', 'حكالي', 'حكتلي', 'حكالنا', 'حكولي',
  // present and habitual
  'بيقول', 'بتقول', 'بيقولوا', 'بيقولولي', 'بتقولي',
  // telling and advising as nouns
  'كلام', 'كلامه', 'كلامها', 'نصيحة', 'نصيحته', 'نصيحتها', 'مكتوب', 'قرأت', 'قريت',
  // English
  'said', 'says', 'say', 'saying', 'told', 'tells', 'telling', 'read', 'heard', 'advised', 'advice', 'reassured', 'allegedly', 'apparently',
];
const REMOTE_PAST = ['من سنة', 'من سنتين', 'من سنين', 'من زمان', 'الشهر اللي فات', 'الشهر الماضي', 'السنة اللي فاتت', 'العام اللي فات', 'من كام سنة', 'من فترة', 'زمان', 'يومها', 'وقتها', 'last year', 'last month', 'last week', 'years ago', 'months ago', 'a while ago', 'back then', 'at the time', 'when i was'];

// A duration is not a finished event.
//
// "I have been short of breath for the last month" describes something happening now, and the past
// frame below read "last month" as a resolved event and threw the whole clause away: the served page
// answered routine, silently, to the most ordinary way a person says how long a symptom has lasted.
// A run of 1000 synthetic patient records found 30 of them hiding a loud symptom this way, and every
// one of the 30 flagged again as soon as the duration phrase was removed.
//
// So a duration cue wins over the past frame. "for the last month", "in the last week", «بقالي شهر»
// are durations; "last year" on its own, «من سنة», "years ago", "back then" are still finished
// events, and «من سنة خلعت ضرس وكان الدم مش بيوقف يومها» must stay quiet.
const DURATION_CUES = ['for the last', 'in the last', 'over the last', 'during the last', 'for the past',
  'in the past', 'over the past', 'during the past', 'these last', 'these past', 'since the last',
  'within the last', 'within the past', 'within the past few', 'in the last', 'last few',
  'for months', 'for a month', 'for weeks', 'for a week', 'for years', 'for a year', 'for days',
  'for a few days', 'for a couple of days', 'for the past few', 'بقالي', 'بقاله', 'بقالها', 'بقالنا',
  'بقالهم', 'من ساعه', 'من يوم', 'من يومين', 'من اسبوع', 'من اسبوعين', 'من شهر', 'من كام يوم'];

const PHRASES_QUOTED = QUOTED_CUES.map((p) => normalize(p).split(' ').filter(Boolean));
const PHRASES_PAST = REMOTE_PAST.map((p) => normalize(p).split(' ').filter(Boolean));
const PHRASES_DURATION = DURATION_CUES.map((p) => normalize(p).split(' ').filter(Boolean));

function containsPhrase(words, phrase) {
  for (let i = 0; i + phrase.length <= words.length; i += 1) {
    let hit = true;
    for (let j = 0; j < phrase.length; j += 1) {
      if (!wordMatches(words[i + j], phrase[j])) { hit = false; break; }
    }
    if (hit) return true;
  }
  return false;
}

// A quotation cue is a grammar word, not a word in a symptom, so it is matched as the token itself
// or the token with a conjunction glued to it — never through the affix rules. Those rules would
// read «بقالي» ("I have had it for") as «قال» ("he said"), and a sentence about how long a bleed has
// lasted would be thrown away as somebody else's words.
function cueMatches(word, cue) {
  return word === cue || (word.startsWith('و') && word.slice(1) === cue);
}

function containsCue(words, cue) {
  for (let i = 0; i < words.length; i += 1) {
    if (cueMatches(words[i], cue[0])) return i;
  }
  return -1;
}

export function isQuotedOrPast(words) {
  if (PHRASES_DURATION.some((phrase) => containsPhrase(words, phrase))) return false;
  return PHRASES_PAST.some((phrase) => containsPhrase(words, phrase));
}

/**
 * A clause with the reported part cut off.
 *
 * "the pharmacist told me a swollen gum with a fever is fine" reports somebody else's words, so
 * nothing after the attribution speaks for the patient. "my face is swollen, the dentist said it is
 * from the tooth" says the symptom in its own right and then attributes a cause, so the part before
 * the cue is kept. Cutting the whole clause for any attribution lost the second sentence, which is
 * a real case with a real swelling in it.
 */
// The words that turn a report back into the speaker's own statement. A sentence that reports a
// reassurance and then says the bleeding has not stopped is a person telling you it has not
// stopped; cutting at the attribution and throwing the rest away would silence exactly that.
const CONTRAST_CUES = ['بس', 'لكن', 'لاكن', 'انما', 'but', 'however', 'though', 'although'];

export function withoutReportedSpeech(words) {
  for (const phrase of PHRASES_QUOTED) {
    const at = containsCue(words, phrase);
    if (at < 0) continue;
    const rest = words.slice(at);
    const turn = rest.findIndex((word) => CONTRAST_CUES.some((cue) => cueMatches(word, cue)));
    const before = words.slice(0, at);
    if (turn < 0) return before;
    return before.concat(rest.slice(turn));
  }
  return words;
}

/**
 * What was inside quotation marks.
 *
 * A quoted reassurance is a quotation whether or not the verb in front of it is one the list knows,
 * and the normalization below throws punctuation away before any of this can see it. So the quoted
 * spans are removed from the raw text first: «...», “...” and "..." — not single quotes, which are
 * apostrophes in English and would eat half of "don't".
 */
export function withoutQuotedSpans(text) {
  let out = String(text == null ? '' : text);
  out = out.replace(/«[^»]*»/g, ' ');
  out = out.replace(/“[^”]*”/g, ' ');
  out = out.replace(/"[^"]*"/g, ' ');
  return out;
}


/**
 * Symptom classes: one presentation, the words people use for it in both languages.
 *
 * The seventh and eighth unseen sets failed in one way over and over: the presentation was in the
 * table under one wording and the sentence used another. "Chest pain" was caught and "heavy pain in
 * the middle of my chest" was not; "head injury" was caught and "he banged his head" was not; the same
 * picture was caught in English and missed in Arabic. Adding a rule for each wording is how the table
 * became thirty-nine rules that fitted four sets and then missed twelve of twenty on a fifth.
 *
 * So a class is stated once, with its variants in both languages, and it points at the rule that
 * already owns the presentation. A class never creates a level of its own: it names an existing rule,
 * so the level, the wording shown to the reader and the population gate all come from that rule. It
 * also carries whether it may only speak for a severe description, so a class cannot lift a mild
 * sentence into a severe one.
 */
const SYMPTOM_CLASSES = [
  {
    name: 'chest-pain',
    rule: 'chest-pain',
    // Pain that is reproduced by pressing on the chest wall is a muscle or a rib, and the page's own
    // list of causes says so. A class that ignored that would turn every strained chest muscle into a
    // heart attack, which is how a loud screen teaches people to ignore it.
    unless: ['when i press', 'when i touch', 'if i press', 'when you press', 'when i press on it',
      'لما أضغط', 'لما بضغط', 'لما المس', 'لما بلمس'],
    // The words for pain in the chest, including the ones that never say "chest pain" in that order.
    phrases: [
      'chest pain', 'pain in my chest', 'pain in the middle of my chest', 'pain in the centre of my chest',
      'heaviness in my chest', 'heavy pain in my chest', 'heavy pain in the middle of my chest',
      'pressure in my chest', 'tightness in my chest', 'my chest feels tight', 'chest discomfort',
      'my chest hurts', 'pain in my chest area', 'a heavy pain in my chest',
      'وجع في صدري', 'وجع في نص صدري', 'تقل في صدري', 'تقل في نص صدري', 'ضغط في صدري', 'ضغط في نص صدري',
      'زنة في صدري', 'صدري بيتزنق', 'صدري متزنق', 'صدري بيوجعني', 'حريق في صدري', 'وجع في منطقة صدري',
    ],
  },
  {
    name: 'head-injury',
    rule: 'head-injury',
    // What people say instead of "head injury": the event, not the diagnosis.
    phrases: [
      'hit his head', 'hit her head', 'hit my head', 'banged his head', 'banged her head', 'banged my head',
      'bumped his head', 'bumped her head', 'bumped my head', 'knocked his head', 'fell off my bike',
      'fell off his bike', 'fell off her bike', 'fell and hit his head', 'a blow to the head',
      'خبط دماغه', 'خبطت دماغها', 'خبط دماغي', 'خبطت دماغي', 'شج رأسه', 'شجت راسها', 'وقع وخبط دماغه',
      'وقعت وخبطت دماغي', 'وقعت من على العجلة',
    ],
  },
  {
    name: 'knocked-out',
    rule: 'consciousness',
    // A knocked-out tooth is not a knocked-out person. The class was reaching a dental sentence in the
    // test suite and calling it a loss of consciousness.
    unless: ['tooth', 'سنان', 'ضرس', 'dental', 'toothache'],
    // Losing consciousness, said the way it is said.
    phrases: [
      'out cold', 'was out cold', 'knocked out', 'passed out', 'went unconscious', 'lost consciousness',
      'he was out cold', 'she was out cold', 'اغمى عليه', 'اغمى عليّا', 'اغمي عليه', 'فقد الوعي',
      'غاب عن الوعي', 'وقعت واغمى عليّا',
    ],
  },
  {
    name: 'bleeding-not-stopped',
    rule: 'bleeding-uncontrolled',
    phrases: [
      'still bleeding after', 'bleeding does not stop', 'bleeding did not stop', 'will not stop bleeding',
      'cannot stop the bleeding', 'cant stop the bleeding', 'keeps bleeding',
      'لسه بينزف', 'النزيف مش واقف', 'النزيف مش بيوقف', 'مش قادر أوقف النزيف', 'مش قادرة أوقف النزيف',
      'بيفضل ينزف',
    ],
  },
  {
    name: 'green-vomit',
    rule: 'vomiting-green',
    phrases: [
      'green vomit', 'vomited green', 'vomiting green', 'green fluid in his vomit', 'green fluid in her vomit',
      'green substance in his vomit', 'bile in his vomit', 'bile in her vomit',
      'رجّع سائل أخضر', 'رجعت سائل أخضر', 'ترجيع أخضر', 'سائل أخضر في الترجيع', 'رجّع أخضر',
    ],
  },
];

/** The classes as phrases the matcher can test, with the rule each one names. */
const COMPILED_CLASSES = SYMPTOM_CLASSES.map((klass) => {
  const rule = COMPILED.find((r) => r.id === klass.rule);
  return {
    ...klass,
    rule,
    phrases: klass.phrases.map((phrase) => normalize(phrase)).filter(Boolean),
    unless: (klass.unless || []).map((phrase) => normalize(phrase)).filter(Boolean),
  };
}).filter((klass) => klass.rule);

export function screen(text, options = {}) {
  /* A sentence the list cannot read is not a routine one. Before this, French typed into the page
     came back level routine, an empty match list and a screened_at stamp - a case stored as though it
     had been checked. The answer now is screened: false with the reason and no stamp, which is what
     the server has always done and what the page now does too because the decision is made here. */
  const guard = readableByPatternList(text);
  if (!guard.readable) {
    /* No level at all, not "routine". A level is an outcome of a screening; "routine" beside
       screened: false is a record that reads as a clean result to anyone skimming it, which is the
       same false promise one field further along. */
    return { level: null, matches: [], screened: false, reason: guard.reason, languages: guard.languages, screened_at: null };
  }
  // What the person is reporting now: a clause that is a quotation of somebody else's words, or a
  // description of something that happened long ago, does not speak for this person's case.
  const considered = clauses(withoutQuotedSpans(text))
    .filter((words) => !isQuotedOrPast(words))
    .map((words) => withoutReportedSpeech(words).join(' '))
    .filter(Boolean)
    .join(' . ');
  text = considered;
  const words = tokens(text);
  const haystack = ' ' + words.join(' ') + ' ';
  const matches = [];
  const band = String(options.age || '');
  const benignHere = (rule) => Boolean(rule.benign) && rule.benign.some((phrase) => {
    const words = normalize(phrase).split(' ').filter(Boolean);
    return words.length > 0 && containsPhrase(tokens(text), words);
  });
  for (const rule of COMPILED) {
    if (!populationAllows(rule, band)) continue;
    let all = true;
    let phrase = '';
    for (const group of rule.groups) {
      const hit = group.find((candidate) => phraseMatches(text, candidate));
      if (!hit) { all = false; break; }
      if (!phrase) phrase = hit.join(' ');
    }
    // A rule may name the benign causes that take it back down. Nothing else can: the exception is
    // per rule, it never silences a different pattern, and an allergy in the same sentence still
    // reaches the adrenaline rule on its own, so the louder answer wins as it always does.
    if (all && !benignHere(rule)) matches.push({ id: rule.id, level: rule.level, phrase, ar: rule.ar, en: rule.en });
  }

  /* A symptom class speaks only through the rule it names, so it can never invent a level, and only
     when that rule's population covers this visitor. A rule already matched is not added twice. */
  for (const klass of COMPILED_CLASSES) {
    if (matches.some((m) => m.id === klass.rule.id)) continue;
    if (!populationAllows(klass.rule, band)) continue;
    if (klass.unless.some((phrase) => phraseMatches(text, phrase.split(' ').filter(Boolean)))) continue;
    const hit = klass.phrases.find((phrase) => phraseMatches(text, phrase.split(' ').filter(Boolean)));
    if (!hit) continue;
    if (benignHere(klass.rule)) continue;
    matches.push({ id: klass.rule.id, level: klass.rule.level, phrase: hit, ar: klass.rule.ar, en: klass.rule.en, via: 'class:' + klass.name });
  }

  // The infant rule needs the age band, so it cannot live in the table above.
  if (band === '0-1') {
    const fever = words.findIndex((w) => /^(سخونيه|سخونه|حراره|حمي|fever|temperature)$/.test(w));
    if (fever >= 0 && phrasePolarity(text, [words[fever]])) {
      matches.push({ id: 'infant-fever', level: 'urgent', phrase: 'fever in a baby under one', ar: 'سخونية في طفل تحت سنة', en: 'fever in a baby under one' });
    }
  }

  const level = matches.some((m) => m.level === 'emergency') ? 'emergency'
    : matches.length ? 'urgent' : 'routine';
  return { level, matches, screened: true, reason: null, languages: guard.languages, screened_at: new Date().toISOString() };
}

/* One shape for a screening verdict, whatever produced it, and the one place the two rules live:
 * a case that was not screened carries no level and no stamp, and a case that was screened says so.
 * The record is what a later reader trusts, so a route that stores a triage goes through here rather
 * than relying on every branch of every screen() call to agree. */
export function normaliseTriage(triage) {
  const source = triage && typeof triage === 'object' ? triage : {};
  if (source.screened === true) {
    return {
      screened: true,
      level: source.level || 'routine',
      matches: Array.isArray(source.matches) ? source.matches : [],
      reason: null,
      languages: Array.isArray(source.languages) ? source.languages : [],
      screened_at: source.screened_at || new Date().toISOString(),
    };
  }
  return {
    screened: false,
    reason: source.reason || 'not-screened',
    languages: Array.isArray(source.languages) ? source.languages : [],
    level: null,
    matches: [],
    screened_at: null,
  };
}

export function triageLine(level, lang) {
  if (level === 'emergency') return emergencyLine(lang);
  if (level === 'urgent') return urgentLine(lang);
  return '';
}
