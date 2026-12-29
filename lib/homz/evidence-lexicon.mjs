'use strict';
/* Typed symptoms into the evidence codes the differential was trained on.
 *
 * The training vocabulary is 527 tokens: 223 base codes from the DDXPlus release plus 292
 * value-bearing tokens of the form E_54_@_V_112, and the sex and age tokens. This module maps
 * English and Arabic sentences onto a curated subset of them, and says plainly what it could not
 * map. A word it does not know is never guessed at.
 *
 * THE ENGLISH LABELS IN THE RELEASE ARE MACHINE TRANSLATIONS AND SEVERAL ARE WRONG. For the pain
 * characters, the French original and the shipped English are:
 *   lancinante -> "haunting"   (throbbing or shooting)
 *   déchirante -> "heartbreaking" (tearing)
 *   un coup de couteau -> "a knife stroke" (stabbing)
 *   pénible -> "tedious" (distressing, aching)
 * A patient typing "throbbing pain" scores zero against "haunting" and the page looks like it
 * worked. So this file carries its own English labels, written from the French, and matches those;
 * the shipped English string is kept beside it in SHIPPED_EN so the disagreement is visible rather
 * than buried. Arabic is written here too: the release has French and English only.
 */

import { BOOLEANS, VALUES } from './evidence-lexicon-data.mjs';

const AR_DIACRITICS = /[\u0617-\u061A\u064B-\u0652\u0670\u06D6-\u06ED]/g;

export function normalize(text) {
  return String(text || '')
    .toLowerCase()
    .replace(AR_DIACRITICS, '')
    .replace(/[\u0622\u0623\u0625\u0671]/g, '\u0627')
    .replace(/\u0649/g, '\u064a')
    .replace(/\u0629/g, '\u0647')
    .replace(/[^\p{L}\p{N}\s_@]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/* Pain characters. The key is the token the counts use; `fr` is the release's own French, `en` is
   what this page matches, and `shipped` is the release's English so the correction can be checked. */
export const PAIN_CHARACTERS = [
  { code: 'E_54_@_V_71', fr: 'déchirante', shipped: 'heartbreaking', en: ['tearing'], ar: ['تمزيق', 'ممزق'] },
  { code: 'E_54_@_V_112', fr: 'lancinante', shipped: 'haunting', en: ['throbbing', 'shooting', 'lancinating'], ar: ['نابض', 'خافق', 'مثل الطعنات'] },
  { code: 'E_54_@_V_154', fr: 'pénible', shipped: 'tedious', en: ['aching', 'distressing', 'sore'], ar: ['مؤلم', 'متعب', 'وجع مستمر'] },
  { code: 'E_54_@_V_161', fr: 'sensible', shipped: 'sensitive', en: ['tender', 'sensitive to touch'], ar: ['حساس', 'مؤلم عند اللمس'] },
  { code: 'E_54_@_V_179', fr: 'un coup de couteau', shipped: 'a knife stroke', en: ['stabbing', 'knife-like'], ar: ['طعن', 'مثل السكين'] },
  { code: 'E_54_@_V_180', fr: 'un tiraillement', shipped: 'tugging', en: ['pulling', 'tightness'], ar: ['شد', 'تشدّد'] },
  { code: 'E_54_@_V_181', fr: 'une brûlure', shipped: 'burning', en: ['burning'], ar: ['حرقان', 'حارق'] },
  { code: 'E_54_@_V_182', fr: 'une crampe', shipped: 'a cramp', en: ['cramping', 'cramp'], ar: ['مغص', 'تقلص'] },
  { code: 'E_54_@_V_183', fr: 'une lourdeur', shipped: 'heavy', en: ['heaviness', 'heavy'], ar: ['ثقل', 'تقل'] },
  { code: 'E_54_@_V_184', fr: 'une pulsation', shipped: 'a pulse', en: ['pulsating', 'pulsing'], ar: ['نبض', 'نابض'] },
  { code: 'E_54_@_V_191', fr: 'violente', shipped: 'violent', en: ['severe', 'violent'], ar: ['شديد', 'عنيف'] },
  { code: 'E_54_@_V_192', fr: 'vive', shipped: 'sharp', en: ['sharp'], ar: ['حاد'] },
  { code: 'E_54_@_V_193', fr: 'écoeurante', shipped: 'sickening', en: ['sickening', 'nauseating'], ar: ['مقرف', 'يثير الغثيان'] },
  { code: 'E_54_@_V_196', fr: 'épeurante', shipped: 'scary', en: ['frightening', 'scary'], ar: ['مخيف'] },
  { code: 'E_54_@_V_198', fr: 'épuisante', shipped: 'exhausting', en: ['exhausting', 'wearing'], ar: ['منهك', 'مرهق'] },
];

/* The curated symptoms: the codes a person actually types, with English and Arabic written here
   rather than derived. Every other boolean code still gets an entry from the generated data, so
   the lexicon reaches all 208; these are the ones with wording a patient would use. */
export const CURATED = {
  E_103: { en: ['lost my sense of smell', 'loss of smell', 'cannot smell'], ar: ['فقدان الشم', 'مش شامم'] },
  E_140: { en: ['black stools', 'black stool', 'tarry stool'], ar: ['براز اسود'] },
  E_144: { en: ['muscle pain', 'body aches', 'body ache', 'myalgia'], ar: ['الام عضليه', 'وجع في الجسم', 'جسمي بيوجعني'] },
  E_148: { en: ['nausea', 'nauseous', 'vomit', 'vomiting', 'throwing up'], ar: ['غثيان', 'قيء', 'استفراغ', 'ترجيع'] },
  E_155: { en: ['palpitations', 'heart racing', 'racing heart', 'heart pounding'], ar: ['خفقان', 'تسارع النبض', 'قلبي بيدق بسرعه'] },
  E_156: { en: ['face drooping', 'facial weakness', 'one side of my face'], ar: ['ضعف في الوجه', 'وشي مايل'] },
  E_157: { en: ['numbness in my arms and legs', 'tingling in my hands and feet', 'pins and needles'], ar: ['تنميل في الاطراف', 'خدر في الايدين والرجلين'] },
  E_159: { en: ['passed out', 'loss of consciousness', 'lost consciousness', 'blacked out'], ar: ['فقدان الوعي', 'اغماء', 'غبت عن الوعي'] },
  E_161: { en: ['loss of appetite', 'no appetite', 'not hungry'], ar: ['فقدان الشهيه', 'مفيش شهيه'] },
  E_162: { en: ['weight loss', 'losing weight', 'lost weight'], ar: ['فقدان الوزن', 'نزول الوزن', 'وزني نزل'] },
  E_173: { en: ['heartburn', 'burning in my stomach', 'acid reflux'], ar: ['حرقه', 'حموضه', 'حرقان في المعده'] },
  E_179: { en: ['blood in stool', 'blood in my stool', 'rectal bleeding'], ar: ['دم في البراز'] },
  E_181: { en: ['runny nose', 'blocked nose', 'stuffy nose', 'nasal congestion'], ar: ['زكام', 'انسداد الانف', 'سيلان الانف'] },
  E_188: { en: ['pale stools', 'dark urine'], ar: ['براز فاتح', 'بول غامق'] },
  E_201: { en: ['cough', 'coughing'], ar: ['كحه', 'سعال', 'كح'] },
  E_210: { en: ['vomiting blood', 'blood in vomit', 'coffee ground'], ar: ['تقيؤ دم', 'دم في القيء'] },
  E_214: { en: ['wheezing', 'wheeze', 'whistling when i breathe'], ar: ['صفير', 'ازيز'] },
  E_220: { en: ['pain when breathing in', 'worse when i breathe in', 'pleuritic'], ar: ['الم يزيد مع الشهيق', 'وجع مع النفس العميق'] },
  E_30: { en: ['bloated', 'bloating', 'distended abdomen'], ar: ['انتفاخ البطن', 'انتفاخ'] },
  E_39: { en: ['confused', 'disoriented', 'disorientated'], ar: ['تشوش', 'ارتباك', 'مش متاكد من مكاني'] },
  E_45: { en: ['coughing up blood', 'blood in sputum', 'haemoptysis', 'hemoptysis'], ar: ['دم مع الكحه', 'بلغم فيه دم'] },
  E_50: { en: ['sweating', 'sweats', 'night sweats'], ar: ['تعرق', 'عرق', 'تعرق ليلي'] },
  E_51: { en: ['diarrhoea', 'diarrhea', 'loose stools'], ar: ['اسهال'] },
  E_53: { en: ['pain', 'ache', 'hurts'], ar: ['الم', 'وجع', 'بيوجعني'] },
  E_63: { en: ['slurred speech', 'difficulty speaking', 'cannot speak'], ar: ['صعوبه الكلام', 'كلامي متلخبط'] },
  E_65: { en: ['difficulty swallowing', 'cannot swallow', 'cant swallow', 'painful swallowing'], ar: ['صعوبه بلع', 'مش قادر ابلع'] },
  E_66: { en: ['shortness of breath', 'breathless', 'cannot breathe', 'cant breathe', 'difficulty breathing', 'out of breath'], ar: ['ضيق نفس', 'ضيق في التنفس', 'صعوبه تنفس', 'مش قادر اتنفس'] },
  E_77: { en: ['sputum', 'phlegm', 'productive cough'], ar: ['بلغم'] },
  E_82: { en: ['dizzy', 'lightheaded', 'about to faint', 'fainting'], ar: ['دوخه', 'دوار', 'هحس اني بغيب'] },
  E_89: { en: ['fatigue', 'tired', 'exhausted', 'no energy'], ar: ['تعب', 'ارهاق', 'خمول', 'مفيش طاقه'] },
  E_9: { en: ['swollen glands', 'lymph nodes', 'swollen lymph'], ar: ['غدد', 'تورم الغدد'] },
  E_91: { en: ['fever', 'feverish', 'temperature', 'febrile'], ar: ['حمى', 'حرارة', 'سخونه'] },
  E_94: { en: ['chills', 'shivering'], ar: ['رجفه', 'قشعريره'] },
  E_96: { en: ['weight gain', 'gaining weight'], ar: ['زياده الوزن', 'وزني زاد'] },
  E_97: { en: ['sore throat'], ar: ['التهاب حلق', 'الم في الحلق', 'حرقان في الحلق', 'زور'] },
};

/* Every boolean code, curated wording first and the derived wording after it. */
export const SYMPTOMS = BOOLEANS.map((row) => ({
  code: row.code,
  question: row.question,
  en: CURATED[row.code] ? [...CURATED[row.code].en, ...row.en] : row.en,
  ar: CURATED[row.code] ? CURATED[row.code].ar : [],
}));

/* Location, colour, peeling and travel values, matched as text. The ordinal scales are left out:
   a number on a scale reaches its token through parseScales, never through a word. */
/* E_54 is here too: the pain characters are curated in this file, and letting the release's shipped
   English in as well would put 'haunting' back in as a synonym for a throbbing pain. */
const SCALE_BASES = new Set(['E_56', 'E_58', 'E_59', 'E_132', 'E_134', 'E_136', 'E_54']);
/* Arabic for the places and colours a person actually says, written from the French original and not
   from the shipped English. A word outside this list is reported unmatched rather than mapped to a
   near neighbour: the vocabulary is sub-regions, so "الصدر" alone has no token and guessing one would
   invent an anatomy the sentence did not name. */
const AR_PLACES = {
  'ventre': ['البطن', 'بطني'], 'épigastre': ['فم المعدة', 'أعلى البطن'],
  'haut du thorax': ['أعلى الصدر', 'اعلى الصدر'], 'bas du thorax': ['أسفل الصدر', 'اسفل الصدر'],
  'côté du thorax(D)': ['جانب الصدر الأيمن'], 'côté du thorax(G)': ['جانب الصدر الأيسر'],
  'thorax postérieur(D)': ['مؤخرة الصدر اليمنى'], 'thorax postérieur(G)': ['مؤخرة الصدر اليسرى'],
  'arrière de tête': ['مؤخرة الرأس'], 'dessus de tête': ['أعلى الرأس'], 'front': ['الجبين'],
  'occiput': ['القفا'], 'arrière du cou': ['مؤخرة الرقبة'],
  'côté du cou(D)': ['جانب الرقبة الأيمن'], 'côté du cou(G)': ['جانب الرقبة الأيسر'],
  'épaule(D)': ['الكتف الأيمن'], 'épaule(G)': ['الكتف الأيسر'],
  'bras(D)': ['الذراع الأيمن'], 'bras(G)': ['الذراع الأيسر'],
  'avant-bras(D)': ['الساعد الأيمن'], 'avant-bras(G)': ['الساعد الأيسر'],
  'cuisse(D)': ['الفخذ الأيمن'], 'cuisse(G)': ['الفخذ الأيسر'],
  'genou(D)': ['الركبة اليمنى'], 'genou(G)': ['الركبة اليسرى'],
  'jambe(D)': ['الساق اليمنى'], 'jambe(G)': ['الساق اليسرى'],
  'cheville(D)': ['الكاحل الأيمن'], 'cheville(G)': ['الكاحل الأيسر'],
  'hanche(D)': ['الورك الأيمن'], 'hanche(G)': ['الورك الأيسر'],
  'aine(D)': ['الأربية اليمنى'], 'aine(G)': ['الأربية اليسرى'],
  'flanc(D)': ['الخاصرة اليمنى'], 'flanc(G)': ['الخاصرة اليسرى'],
  'hypochondre(D)': ['المتن الأيمن'], 'hypochondre(G)': ['المتن الأيسر'],
  'sein(D)': ['الثدي الأيمن'], 'sein(G)': ['الثدي الأيسر'],
  'colonne lombaire': ['أسفل الظهر'], 'dos': ['الظهر', 'ضهري'],
  'nez': ['الأنف'], 'bouche': ['الفم'], 'pharynx': ['البلعوم'], 'trachée': ['القصبة الهوائية'],
  'oreille(D)': ['الأذن اليمنى'], 'oreille(G)': ['الأذن اليسرى'],
  'oeil(D)': ['العين اليمنى'], 'oeil(G)': ['العين اليسرى'],
  'gorge': ['الحلق', 'الزور'], 'nulle part': ['لا مكان', 'مفيش مكان'],
  'rouge': ['أحمر'], 'jaune': ['أصفر'], 'rose': ['وردي'], 'pâle': ['فاتح', 'شاحب'], 'foncée': ['غامق'],
  'Afrique du Nord': ['شمال أفريقيا'], "Afrique de l'Ouest": ['غرب أفريقيا'],
  'Afrique du Sud': ['جنوب أفريقيا'], 'Amérique du Nord': ['أمريكا الشمالية'],
  'Amérique Centrale': ['أمريكا الوسطى'], 'Europe': ['أوروبا'], 'Asie': ['آسيا'],
  'Moyen-Orient': ['الشرق الأوسط'],
};export const VALUE_TEXT = VALUES
  .filter((row) => !SCALE_BASES.has(row.base) && row.shipped && row.shipped !== 'NA')
  .map((row) => ({
    code: row.token,
    base: row.base,
    fr: row.fr,
    en: [String(row.shipped).toLowerCase()],
    ar: AR_PLACES[row.fr] || [],
  }));
const NEGATIONS = ['no', 'not', 'without', 'denies', 'deny', 'never', 'none', 'negative for', 'لا', 'ما', 'مش', 'مفيش', 'بدون', 'من غير', 'لم'];

function tokens(text) {
  return normalize(text).split(' ').filter(Boolean);
}

/* Arabic glues its conjunctions and prepositions to the front of a word: "وكحة" is "and a cough",
   and a matcher that compares whole tokens misses every symptom a person joins with a waw. The
   variant list keeps the match honest - it strips one leading particle, never more. */
const AR_PREFIXES = ['و', 'ف', 'ب', 'ل', 'ك'];
function variants(word) {
  const out = [word];
  for (const prefix of AR_PREFIXES) {
    if (word.length > prefix.length + 1 && word.startsWith(prefix)) out.push(word.slice(prefix.length));
  }
  return out;
}

function phraseAt(words, phraseWords, index) {
  for (let i = 0; i < phraseWords.length; i += 1) {
    if (!variants(words[index + i]).includes(phraseWords[i])) return false;
  }
  return true;
}

/* A negation reaches the words of its own clause and no further: "no fever but I have a cough" and
   "مفيش حمى وعندي كحة" both deny only the fever. A waw or fa at the front of an Arabic word starts
   the next clause, so the scan stops there instead of denying the symptom that follows it. */
const BOUNDARIES = ['but', 'however', 'though', 'لكن', 'الا'];
function negatedBefore(words, index, claimed = []) {
  for (let i = index - 1; i >= Math.max(0, index - 4); i -= 1) {
    const word = words[i];
    if (word.startsWith('\u0648') || word.startsWith('\u0641')) return false;
    if (BOUNDARIES.includes(word)) return false;
    if (claimed[i]) return false;
    if (NEGATIONS.includes(word)) return true;
  }
  return false;
}



/* Arabic question copy for the codes a person can actually answer by typing. The release has French
   and English only, so an Arabic reader met an English question after Arabic input. The questions
   path prefers these codes on an Arabic page, and prints the English beside the Arabic. */
export const QUESTION_AR = {
  E_103: "هل فقدت حاسة الشم؟",
  E_140: "هل كان برازك أسود مثل الفحم مؤخراً؟",
  E_144: "هل عندك آلام عضلية منتشرة في الجسم؟",
  E_148: "هل تحس بغثيان أو رغبة في القيء؟",
  E_155: "هل تحس بخفقان أو تسارع في ضربات القلب أو عدم انتظامها؟",
  E_156: "هل عندك ضعف أو شلل في جانب واحد من الوجه، الآن أو في وقت سابق؟",
  E_157: "هل عندك تنميل أو خدر في اليدين والرجلين وحول الفم مؤخراً؟",
  E_159: "هل فقدت الوعي؟",
  E_161: "هل فقدت شهيتك أو تشبع بسرعة أكثر من المعتاد؟",
  E_162: "هل نزل وزنك دون أن تحاول ذلك في الثلاثة أشهر الماضية؟",
  E_173: "هل عندك إحساس حرقان يبدأ من المعدة ويصعد إلى الحلق، وربما مع طعم مر في الفم؟",
  E_179: "هل لاحظت دماً أحمر فاتحاً أو تخثرات في البراز؟",
  E_181: "هل عندك انسداد في الأنف أو سيلان مائي؟",
  E_188: "هل عندك براز فاتح اللون وبول غامق؟",
  E_201: "هل عندك كحة؟",
  E_210: "هل تقيأت دماً أو شيئاً يشبه حبيبات القهوة مؤخراً؟",
  E_214: "هل لاحظت صوت صفير عند الزفير؟",
  E_220: "هل يزيد الألم عند الشهيق العميق؟",
  E_30: "هل تحس أن بطنك منتفخ أو مشدود؟",
  E_39: "هل تحس بتشوش أو ارتباك أو عدم معرفة المكان مؤخراً؟",
  E_45: "هل كحيت دماً؟",
  E_50: "هل زاد تعرقك بشكل واضح؟",
  E_51: "هل عندك إسهال أو زيادة في عدد مرات التبرز؟",
  E_53: "هل عندك ألم في مكان ما بسبب حالتك الحالية؟",
  E_63: "هل عندك صعوبة في نطق الكلام أو تلعثم؟",
  E_65: "هل عندك صعوبة أو إحساس بانسداد عند البلع؟",
  E_66: "هل عندك ضيق نفس أو صعوبة في التنفس بشكل واضح؟",
  E_77: "هل كحتك تخرج بلغماً بلون أو كمية أكثر من المعتاد؟",
  E_82: "هل تحس بدوخة أو دوار أو أنك على وشك الإغماء؟",
  E_89: "هل تحس بتعب مستمر أو نوم غير مريح؟",
  E_9: "هل عندك غدد ليمفاوية متضخمة أو مؤلمة؟",
  E_91: "هل عندك حمى (محسوسة أو مقيسة بميزان الحرارة)؟",
  E_94: "هل عندك رجفة أو قشعريرة؟",
  E_96: "هل زاد وزنك مؤخراً؟",
  E_97: "هل عندك التهاب أو ألم في الحلق؟",
};

/* The six scale codes are the only denials this dataset records. A token <code>_@_0 means asked and
   answered none; a token that never appears means never asked. For the other 217 codes there is no
   denial in the data at all, so a sentence denying them is shown and not scored. Scoring the zeros
   was measured at top-1 0.9898 against 0.9907 ignored on the 28,076 held-out rows that carry one -
   25 rows the wrong way, which is noise - and the tokens are already in the artefact, so this is an
   emitter and not a new fetch. */
export const SCALES = [
  { code: 'E_56', max: 10, en: ['pain intensity', 'pain score', 'pain level', 'pain scale', 'pain is', 'pain at'], ar: ['شده الالم', 'درجه الالم', 'مستوي الالم'] },
  { code: 'E_56', max: 10, tight: true, en: ['pain'], ar: ['الم', 'وجع'] },
  { code: 'E_136', max: 10, en: ['itching', 'itchiness', 'itch severity', 'itch is', 'itch at'], ar: ['الحكه', 'شده الحكه', 'حكه'] },
  { code: 'E_134', max: 8, en: ['rash pain', 'pain from the rash', 'rash hurts'], ar: ['الم الطفح', 'الطفح بيوجع'] },
  { code: 'E_132', max: 7, en: ['rash swelling', 'swollen rash', 'rash is swollen'], ar: ['تورم الطفح'] },
];

/* A number reaches a scale token only when the sentence names the scale: "itching 0" is an answer,
   "severe" is not, and no severity word is turned into a number because the release carries no
   anchor for one. A number immediately followed by 10 is read as "x out of 10". */
function parseScales(words, negatedBefore, claimed) {
  const found = [];
  for (const scale of SCALES) {
    for (const phrase of [...scale.en, ...scale.ar]) {
      const phraseWords = normalize(phrase).split(' ').filter(Boolean);
      for (let i = 0; i + phraseWords.length <= words.length; i += 1) {
        if (!phraseAt(words, phraseWords, i)) continue;
        const end = i + phraseWords.length;
        let value = null;
        const reach = scale.tight ? 2 : 6;
        for (let j = end; j < Math.min(words.length, end + reach); j += 1) {
          const spoken = { 'صفر': 0, 'واحد': 1, 'اثنان': 2, 'ثلاثه': 3, 'اربعه': 4, 'خمسه': 5, 'سته': 6, 'سبعه': 7, 'ثمانيه': 8, 'تسعه': 9, 'عشره': 10 };
          if (!/^\d{1,2}$/.test(words[j]) && !(words[j] in spoken)) continue;
          const number = /^\d{1,2}$/.test(words[j]) ? Number(words[j]) : spoken[words[j]];
          if (number > scale.max) continue;
          if (words[j + 1] === '10' && j > end - 1) {
            value = number;
            break;
          }
          value = number;
          break;
        }
        /* "no chest pain" is a denial of pain, not a pain intensity of zero: only a named scale takes a
           zero from a negation, and the bare word pain needs a digit. */
        if (value === null && !scale.tight && negatedBefore(words, i, claimed)) value = 0;
        if (value !== null && !found.some((row) => row.code === scale.code)) {
          found.push({ code: `${scale.code}_@_${value}`, scale: scale.code, value, phrase, span: [i, Math.min(words.length, end + 3)] });
        }
      }
    }
  }
  return found;
}

/* Returns what the sentence says in the model's vocabulary:
     present  - codes the sentence affirms
     denied   - codes the sentence explicitly denies, with the words that denied them
     characters - pain-character tokens (E_54_@_V_*)
     unmatched - the words no entry claimed, so the page can say what it did not understand
   A denial is reported, never scored: the artefact's counts are presence-only, so silence and a
   denial reach the scorer as the same input. Saying that out loud is the honest option; quietly
   dropping denials would make the page look like it used them. */
export function matchEvidence(text) {
  const words = tokens(text);
  const present = [];
  const denied = [];
  const characters = [];
  const valueHits = [];
  const claimed = new Array(words.length).fill(false);

  const scan = (entries, sink) => {
    for (const entry of entries) {
      for (const phrase of entry.en) {
        const phraseWords = normalize(phrase).split(' ').filter(Boolean);
        for (let i = 0; i + phraseWords.length <= words.length; i += 1) {
          if (!phraseAt(words, phraseWords, i)) continue;
          for (let j = 0; j < phraseWords.length; j += 1) claimed[i + j] = true;
          const record = { code: entry.code, phrase, question: entry.question || null };
          if (negatedBefore(words, i, claimed)) {
            if (!sink.denied.some((row) => row.code === entry.code)) sink.denied.push(record);
          } else if (!sink.present.some((row) => row.code === entry.code)) {
            sink.present.push(record);
          }
        }
      }
      for (const phrase of entry.ar) {
        const phraseWords = normalize(phrase).split(' ').filter(Boolean);
        for (let i = 0; i + phraseWords.length <= words.length; i += 1) {
          if (!phraseAt(words, phraseWords, i)) continue;
          for (let j = 0; j < phraseWords.length; j += 1) claimed[i + j] = true;
          const record = { code: entry.code, phrase, question: entry.question || null };
          if (negatedBefore(words, i, claimed)) {
            if (!sink.denied.some((row) => row.code === entry.code)) sink.denied.push(record);
          } else if (!sink.present.some((row) => row.code === entry.code)) {
            sink.present.push(record);
          }
        }
      }
    }
  };

  const symptomSink = { present, denied };
  scan(SYMPTOMS, symptomSink);
  /* A character describes a pain: "severe itching" is not a severe pain, so the characters are only
     read when the sentence carries a pain word. */
  const PAIN_WORDS = ['pain', 'ache', 'aches', 'aching', 'hurts', 'hurt', '\u0627\u0644\u0645', '\u0648\u062c\u0639'];
  if (words.some((word) => PAIN_WORDS.includes(word) || PAIN_WORDS.includes(variants(word)[1] || ''))) {
    scan(PAIN_CHARACTERS.map((row) => ({ code: row.code, en: row.en, ar: row.ar })), { present: characters, denied: [] });
  }

  /* A location token belongs to one base: pain location when the sentence is about pain, swelling
     location only when it says swelling, radiation only when it says the pain spreads. Emitting the
     same word to all four bases would inflate the evidence with one fact counted four times. */
  const joined = ` ${words.join(' ')} `;
  const painMentioned = /\b(pain|ache|aching|hurts|hurt)\b/.test(joined) || /(الم|وجع)/.test(joined);
  const swellingMentioned = /(swell|swollen|swelling|تورم|منتفخ)/.test(joined);
  const radiationMentioned = /(radiat|spreads? to|ينتشر|بيمتد)/.test(joined);
  const values = VALUE_TEXT.filter((row) => {
    if (row.base === 'E_55') return painMentioned;
    if (row.base === 'E_152') return swellingMentioned;
    if (row.base === 'E_57') return radiationMentioned;
    if (row.base === 'E_133') return false;
    return true;
  });
  scan(values, { present: valueHits, denied: [] });

  const scales = parseScales(words, negatedBefore, claimed);
  for (const row of scales) {
    for (let i = row.span[0]; i < row.span[1]; i += 1) claimed[i] = true;
  }
  /* A scale zero is a denial the model scores; every other denial is reported and not scored. */
  const scoredDenials = scales.filter((row) => row.value === 0);
  const deniedOnly = denied.filter((row) => !scales.some((scale) => scale.scale === row.code));

  const noise = new Set([...NEGATIONS, ...BOUNDARIES,
    'and', 'the', 'a', 'an', 'for', 'with', 'my', 'of', 'in', 'on', 'i', 'is', 'it', 'to', 'at',
    'في', 'مع', 'من', 'علي', 'الي', 'عندي', 'عند', 'هل', 'و', 'او', 'علي', 'بي', 'بيا']);
  const unmatched = words.filter((word, index) => !claimed[index] && word.length > 1 && !/^\d{1,2}$/.test(word) && !noise.has(word));
  return {
    present,
    denied: deniedOnly,
    characters,
    scales,
    scoredDenials,
    values: valueHits,
    codes: [...present.map((row) => row.code), ...characters.map((row) => row.code), ...valueHits.map((row) => row.code), ...scales.map((row) => row.code)],
    unmatched: [...new Set(unmatched)],
  };
}

/* The questions worth asking next: for the leading condition, the unanswered codes whose stored
   weight differs most from the other conditions in the top five. That is a spread, not a
   probability of being right, and the page says so. */
export function nextQuestions(model, codes, options = {}) {
  const k = Math.max(1, Math.floor(options.k || 3));
  const answered = new Set(codes);
  const byName = new Map(model.diseases.map((disease) => [disease.id, disease]));
  const leaders = (options.leaders || []).map((name) => byName.get(name)).filter(Boolean);
  if (leaders.length === 0) return [];
  const rows = [];
  for (const entry of SYMPTOMS) {
    if (answered.has(entry.code)) continue;
    const weights = leaders.map((disease) => {
      const stored = disease.w.get(entry.code);
      return stored === undefined ? Math.log(0.5) : stored;
    });
    const spread = Math.max(...weights) - Math.min(...weights);
    rows.push({ code: entry.code, question: entry.question, question_ar: QUESTION_AR[entry.code] || null, spread });
  }
  rows.sort((a, b) => b.spread - a.spread || a.code.localeCompare(b.code));
  if (options.lang === 'ar') {
    const withArabic = rows.filter((row) => QUESTION_AR[row.code]);
    const rest = rows.filter((row) => !QUESTION_AR[row.code]);
    return [...withArabic, ...rest].slice(0, k);
  }
  return rows.slice(0, k);
}
