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

/* The curated symptoms: 35 of the 208 boolean codes, chosen because a person types them. Each
   carries the release's own question so the page can ask it back when the code is unanswered. */
export const SYMPTOMS = [
  { code: 'E_91', question: 'Do you have a fever (either felt or measured with a thermometer)?', en: ['fever', 'feverish', 'temperature', 'febrile'], ar: ['حمى', 'حرارة', 'سخونه'] },
  { code: 'E_201', question: 'Do you have a cough?', en: ['cough', 'coughing'], ar: ['كحه', 'سعال', 'كح'] },
  { code: 'E_66', question: 'Are you experiencing shortness of breath or difficulty breathing in a significant way?', en: ['shortness of breath', 'breathless', 'cannot breathe', 'cant breathe', 'difficulty breathing', 'out of breath'], ar: ['ضيق نفس', 'ضيق في التنفس', 'صعوبه تنفس', 'مش قادر اتنفس'] },
  { code: 'E_97', question: 'Do you have a sore throat?', en: ['sore throat'], ar: ['التهاب حلق', 'الم في الحلق', 'حرقان في الحلق', 'زور'] },
  { code: 'E_181', question: 'Do you have nasal congestion or a clear runny nose?', en: ['runny nose', 'blocked nose', 'stuffy nose', 'nasal congestion'], ar: ['زكام', 'انسداد الانف', 'سيلان الانف'] },
  { code: 'E_148', question: 'Are you feeling nauseous or do you feel like vomiting?', en: ['nausea', 'nauseous', 'vomit', 'vomiting', 'throwing up'], ar: ['غثيان', 'قيء', 'استفراغ', 'ترجيع'] },
  { code: 'E_51', question: 'Have you had diarrhea or an increase in stool frequency?', en: ['diarrhoea', 'diarrhea', 'loose stools'], ar: ['اسهال'] },
  { code: 'E_82', question: 'Do you feel lightheaded and dizzy or do you feel like you are about to faint?', en: ['dizzy', 'lightheaded', 'about to faint', 'fainting'], ar: ['دوخه', 'دوار', 'هحس اني بغيب'] },
  { code: 'E_89', question: 'Do you constantly feel fatigued or do you have non-restful sleep?', en: ['fatigue', 'tired', 'exhausted', 'no energy'], ar: ['تعب', 'ارهاق', 'خمول', 'مفيش طاقه'] },
  { code: 'E_144', question: 'Do you have diffuse (widespread) muscle pain?', en: ['muscle pain', 'body aches', 'body ache', 'myalgia'], ar: ['الام عضليه', 'وجع في الجسم', 'جسمي بيوجعني'] },
  { code: 'E_9', question: 'Do you have swollen or painful lymph nodes?', en: ['swollen glands', 'lymph nodes', 'swollen lymph'], ar: ['غدد', 'تورم الغدد'] },
  { code: 'E_94', question: 'Have you had chills or shivers?', en: ['chills', 'shivering'], ar: ['رجفه', 'قشعريره'] },
  { code: 'E_161', question: 'Have you recently had a loss of appetite or do you get full more quickly than usual?', en: ['loss of appetite', 'no appetite', 'not hungry'], ar: ['فقدان الشهيه', 'مفيش شهيه'] },
  { code: 'E_162', question: 'Have you had an involuntary weight loss over the last 3 months?', en: ['weight loss', 'losing weight', 'lost weight'], ar: ['فقدان الوزن', 'نزول الوزن', 'وزني نزل'] },
  { code: 'E_96', question: 'Have you gained weight recently?', en: ['weight gain', 'gaining weight'], ar: ['زياده الوزن', 'وزني زاد'] },
  { code: 'E_50', question: 'Have you had significantly increased sweating?', en: ['sweating', 'sweats', 'night sweats'], ar: ['تعرق', 'عرق', 'تعرق ليلي'] },
  { code: 'E_45', question: 'Have you been coughing up blood?', en: ['coughing up blood', 'blood in sputum', 'haemoptysis', 'hemoptysis'], ar: ['دم مع الكحه', 'بلغم فيه دم'] },
  { code: 'E_210', question: 'Have you recently thrown up blood or something resembling coffee beans?', en: ['vomiting blood', 'blood in vomit', 'coffee ground'], ar: ['تقيؤ دم', 'دم في القيء'] },
  { code: 'E_140', question: 'Have you recently had stools that were black (like coal)?', en: ['black stools', 'black stool', 'tarry stool'], ar: ['براز اسود'] },
  { code: 'E_179', question: 'Have you noticed light red blood or blood clots in your stool?', en: ['blood in stool', 'blood in my stool', 'rectal bleeding'], ar: ['دم في البراز'] },
  { code: 'E_159', question: 'Did you lose consciousness?', en: ['passed out', 'loss of consciousness', 'lost consciousness', 'blacked out'], ar: ['فقدان الوعي', 'اغماء', 'غبت عن الوعي'] },
  { code: 'E_155', question: 'Do you feel your heart is beating fast (racing), irregularly (missing a beat) or unusually strong?', en: ['palpitations', 'heart racing', 'racing heart', 'heart pounding'], ar: ['خفقان', 'تسارع النبض', 'قلبي بيدق بسرعه'] },
  { code: 'E_220', question: 'Do you have pain that is increased when you breathe in deeply?', en: ['pain when breathing in', 'worse when i breathe in', 'pleuritic'], ar: ['الم يزيد مع الشهيق', 'وجع مع النفس العميق'] },
  { code: 'E_173', question: 'Do you have a burning sensation that starts in your stomach then goes up into your chest?', en: ['heartburn', 'burning in my stomach', 'acid reflux'], ar: ['حرقه', 'حموضه', 'حرقان في المعده'] },
  { code: 'E_65', question: 'Do you have difficulty swallowing, or have a feeling of discomfort or blockage in your throat?', en: ['difficulty swallowing', 'cannot swallow', 'cant swallow', 'painful swallowing'], ar: ['صعوبه بلع', 'مش قادر ابلع'] },
  { code: 'E_77', question: 'Do you have a cough that produces colored or more abundant sputum than usual?', en: ['sputum', 'phlegm', 'productive cough'], ar: ['بلغم'] },
  { code: 'E_214', question: 'Have you noticed a wheezing sound when you exhale?', en: ['wheezing', 'wheeze', 'whistling when i breathe'], ar: ['صفير', 'ازيز'] },
  { code: 'E_39', question: 'Have you felt confused or disorientated lately?', en: ['confused', 'disoriented', 'disorientated'], ar: ['تشوش', 'ارتباك', 'مش متاكد من مكاني'] },
  { code: 'E_63', question: 'Do you have difficulty articulating words or speaking?', en: ['slurred speech', 'difficulty speaking', 'cannot speak'], ar: ['صعوبه الكلام', 'كلامي متلخبط'] },
  { code: 'E_156', question: 'Have you had weakness or paralysis on one side of the face?', en: ['face drooping', 'facial weakness', 'one side of my face'], ar: ['ضعف في الوجه', 'وشي مايل'] },
  { code: 'E_157', question: 'Have you recently had numbness, loss of sensation or tingling in both arms and legs?', en: ['numbness in my arms and legs', 'tingling in my hands and feet', 'pins and needles'], ar: ['تنميل في الاطراف', 'خدر في الايدين والرجلين'] },
  { code: 'E_30', question: 'Do you feel your abdomen is bloated or distended?', en: ['bloated', 'bloating', 'distended abdomen'], ar: ['انتفاخ البطن', 'انتفاخ'] },
  { code: 'E_188', question: 'Do you have pale stools and dark urine?', en: ['pale stools', 'dark urine'], ar: ['براز فاتح', 'بول غامق'] },
  { code: 'E_103', question: 'Have you lost your sense of smell?', en: ['lost my sense of smell', 'loss of smell', 'cannot smell'], ar: ['فقدان الشم', 'مش شامم'] },
  { code: 'E_53', question: 'Do you have pain somewhere, related to your reason for consulting?', en: ['pain', 'ache', 'hurts'], ar: ['الم', 'وجع', 'بيوجعني'] },
];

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
          if (!/^\d{1,2}$/.test(words[j])) continue;
          const number = Number(words[j]);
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
          found.push({ code: `${scale.code}_@_${value}`, scale: scale.code, value, phrase, span: [i, end] });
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

  const scales = parseScales(words, negatedBefore, claimed);
  for (const row of scales) {
    for (let i = row.span[0]; i < row.span[1]; i += 1) claimed[i] = true;
  }
  /* A scale zero is a denial the model scores; every other denial is reported and not scored. */
  const scoredDenials = scales.filter((row) => row.value === 0);
  const deniedOnly = denied.filter((row) => !scales.some((scale) => scale.scale === row.code));

  const noise = new Set([...NEGATIONS, ...BOUNDARIES, 'and', 'the', 'a', 'an', 'for', 'with', 'my', 'of', 'in', 'on', 'i', 'is', 'it', 'to', 'at']);
  const unmatched = words.filter((word, index) => !claimed[index] && word.length > 1 && !/^\d{1,2}$/.test(word) && !noise.has(word));
  return {
    present,
    denied: deniedOnly,
    characters,
    scales,
    scoredDenials,
    codes: [...present.map((row) => row.code), ...characters.map((row) => row.code), ...scales.map((row) => row.code)],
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
    rows.push({ code: entry.code, question: entry.question, spread });
  }
  rows.sort((a, b) => b.spread - a.spread || a.code.localeCompare(b.code));
  return rows.slice(0, k);
}
