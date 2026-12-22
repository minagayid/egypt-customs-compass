// Reading the structured fields out of one sentence.
//
// The page asks for a sentence, not a form, so something has to turn "وجع في
// بطن بنتي من ٣ ايام، عندها ٧ سنين، وشدته ٨ من ١٠" into the fields the rest of
// the system already understands. This does that without a model: a small,
// readable set of patterns over the same normalized text the red-flag check
// reads.
//
// It only fills what it can see, and every value it returns carries the words it
// came from, so the page can show the person what was read and let them change
// it. Nothing here guesses: a field it did not find stays empty and the page
// asks for it.
import { normalize, wordMatches } from './redflags.mjs';
import { readSymptoms } from './negation.mjs';

const BANDS = [
  { max: 1, band: '0-1' },
  { max: 11, band: '2-11' },
  { max: 17, band: '12-17' },
  { max: 64, band: '18-64' },
  { max: 200, band: '65+' },
];

export function bandForAge(years) {
  if (!Number.isFinite(years) || years < 0) return '';
  for (const entry of BANDS) if (years <= entry.max) return entry.band;
  return '65+';
}

const NUMBER_WORDS = new Map(Object.entries({
  يومين: 2, اسبوعين: 2, شهرين: 2, سنتين: 2, ساعتين: 2,
  تلات: 3, تلاته: 3, ثلاث: 3, ثلاثه: 3, اربع: 4, اربعه: 4,
  خمس: 5, خمسه: 5, ست: 6, سته: 6, سبع: 7, سبعه: 7,
  تمان: 8, تمانيه: 8, تسع: 9, تسعه: 9, عشر: 10, عشره: 10,
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  a: 1, an: 1,
}));

const DAY_UNITS = new Set(['يوم', 'ايام', 'يومين', 'day', 'days']);
const WEEK_UNITS = new Set(['اسبوع', 'اسابيع', 'اسبوعين', 'week', 'weeks']);
const MONTH_UNITS = new Set(['شهر', 'شهور', 'شهرين', 'month', 'months']);
const YEAR_UNITS = new Set(['سنه', 'سنين', 'سنوات', 'سنتين', 'year', 'years']);
const HOUR_UNITS = new Set(['ساعه', 'ساعات', 'ساعتين', 'hour', 'hours']);

export const SYMPTOM_WORDS = [
  { id: 'fever', words: ['سخونيه', 'سخونه', 'حراره', 'حمي', 'سخن', 'fever', 'temperature'] },
  { id: 'cough', words: ['كحه', 'كحة', 'بكح', 'cough', 'coughing'] },
  { id: 'swelling', words: ['تورم', 'ورم', 'منتفخ', 'swelling', 'swollen'] },
  { id: 'rash', words: ['طفح', 'حساسيه جلديه', 'بقع حمرا', 'rash', 'hives'] },
  { id: 'dizzy', words: ['دوخه', 'دوخة', 'دايخ', 'dizzy', 'dizziness', 'lightheaded'] },
  { id: 'vomit', words: ['ترجيع', 'قيء', 'بترجع', 'استفراغ', 'vomit', 'vomiting', 'throwing up'] },
  { id: 'tired', words: ['تعب', 'ارهاق', 'مجهد', 'خمول', 'tired', 'fatigue', 'exhausted'] },
].map((entry) => ({ ...entry, words: entry.words.map(normalize) }));

const toNumber = (token) => {
  if (/^\d{1,3}$/.test(token)) return Number(token);
  return NUMBER_WORDS.has(token) ? NUMBER_WORDS.get(token) : null;
};

// Days back from "how long", so the four duration bands are decided by one
// number instead of four separate guesses.
function daysFrom(value, unit) {
  if (HOUR_UNITS.has(unit)) return value / 24;
  if (DAY_UNITS.has(unit)) return value;
  if (WEEK_UNITS.has(unit)) return value * 7;
  if (MONTH_UNITS.has(unit)) return value * 30;
  if (YEAR_UNITS.has(unit)) return value * 365;
  return null;
}

function bandForDays(days) {
  if (!Number.isFinite(days)) return '';
  if (days < 1) return 'd1';
  if (days <= 7) return 'd2';
  if (days <= 28) return 'd3';
  return 'd4';
}

/**
 * Returns the fields it found and, for each one, the words it read them from.
 * `used` keeps the age rule off a number the duration rule already took, so
 * "من ٣ سنين" is a duration and never a three-year-old.
 */
export function readStory(text) {
  const words = normalize(text).split(' ').filter(Boolean);
  const used = new Array(words.length).fill(false);
  const read = {};

  // Severity first: "٨ من ١٠" and "8/10" are unambiguous, and they are the only
  // forms accepted, because "شدته 8" alone could be anything.
  for (let i = 0; i < words.length; i++) {
    if (!/^\d{1,2}$/.test(words[i])) continue;
    const next = words[i + 1];
    const after = words[i + 2];
    // The forms a person actually types. "7/10" reaches here as "7 10" because the
    // tokenizer drops the slash; "severity 7 of 10" and "7 on a scale of 10" are the
    // two that were missing, and the English sentence in the demonstration used the
    // first of them and came back with no severity at all.
    const isOutOfTen = (next === 'من' && after === '10') || next === '10' || next === 'outof10'
      || (next === 'out' && after === 'of' && words[i + 3] === '10')
      || (next === 'of' && after === '10')
      || (next === 'on' && after === 'a' && words[i + 3] === 'scale'
          && words[i + 4] === 'of' && words[i + 5] === '10');
    const value = Number(words[i]);
    if (isOutOfTen && value >= 0 && value <= 10) {
      const span = next === 'on' ? 6 : 4;
      const tail = words.slice(i, Math.min(words.length, i + span));
      // "8 من 10" is shown as it was read; "8/10" lost its slash in the tokenizer.
      const source = next === '10' ? words[i] + '/' + words[i + 1] : tail.join(' ');
      read.severity = { value, source };
      used[i] = true;
      break;
    }
  }

  // Age is read before duration, because "I am 55 years old" carries a unit and
  // the duration pass would take 55 years as how long the symptom has lasted.
  // A duration preposition in front of the number keeps it out of the age rule.
  const AGE_CUES = new Set(['عندي', 'عنده', 'عندها', 'عمره', 'عمرها', 'سن', 'عمر', 'am', 'is', 'are', 'aged']);
  const DURATION_CUES = new Set(['for', 'من', 'بقالي', 'بقاله', 'بقالها', 'since', 'over', 'about', 'خلال', 'في', 'in']);
  for (let i = 0; i < words.length; i++) {
    if (used[i] || !/^\d{1,3}$/.test(words[i])) continue;
    const years = Number(words[i]);
    if (years < 0 || years > 120) continue;
    const before = words[i - 1];
    const after = words[i + 1];
    const cueBefore = AGE_CUES.has(before);
    const yearsOld = YEAR_UNITS.has(after) && words[i + 2] === 'old';
    const englishAfter = after === 'yo' || after === 'yrs';
    const bareYears = YEAR_UNITS.has(after) && !DURATION_CUES.has(before);
    if (!cueBefore && !yearsOld && !englishAfter && !bareYears) continue;
    if (!cueBefore && DURATION_CUES.has(before)) continue;
    read.age = { band: bandForAge(years), years, source: words.slice(Math.max(0, i - 1), i + 2).join(' ') };
    used[i] = true;
    break;
  }
  if (!read.age && words.some((word) => ['رضيع', 'رضيعه', 'بيبي', 'مولود', 'newborn', 'infant'].some((cue) => wordMatches(word, cue)))) {
    read.age = { band: '0-1', years: null, source: 'رضيع' };
  }

  // Duration. "من امبارح" and "today" are read first because they are exact and
  // because a sentence can carry both them and an appointment ("موعدي بعد ٣
  // شهور"), and the appointment is not how long the symptom has been there.
  const hasWord = (list) => words.some((word) => list.some((candidate) => wordMatches(word, candidate)));
  if (hasWord(['امبارح', 'امس', 'yesterday', 'today', 'النهارده', 'النهاردة'])) {
    read.duration = { band: 'd1', days: 0.5, source: 'امبارح' };
  }

  // A number after "بعد" is time still to come, not time gone by.
  const FUTURE = new Set(['بعد', 'after', 'خلال', 'within', 'كمان']);

  // "اسبوعين" and "شهرين" carry both the number and the unit in one word, so
  // they are read before the number-and-unit pass.
  const UNIT_SETS = [DAY_UNITS, WEEK_UNITS, MONTH_UNITS, YEAR_UNITS, HOUR_UNITS];
  for (let i = 0; i < words.length && !read.duration; i++) {
    if (used[i] || !NUMBER_WORDS.has(words[i])) continue;
    if (FUTURE.has(words[i - 1])) continue;
    if (!UNIT_SETS.some((set) => set.has(words[i]))) continue;
    const days = daysFrom(NUMBER_WORDS.get(words[i]), words[i]);
    if (days == null) continue;
    read.duration = { band: bandForDays(days), days: Math.round(days * 10) / 10, source: words.slice(Math.max(0, i - 1), i + 1).join(' ') };
    used[i] = true;
    break;
  }

  for (let i = 0; i < words.length && !read.duration; i++) {
    if (used[i]) continue;
    const value = toNumber(words[i]);
    if (value == null) continue;
    const before = words[i - 1];
    const after = words[i + 1];
    // "من ٣ ايام" and "٣ ايام" both count; a bare "٣" does not.
    const unitAfter = DAY_UNITS.has(after) || WEEK_UNITS.has(after) || MONTH_UNITS.has(after)
      || YEAR_UNITS.has(after) || HOUR_UNITS.has(after);
    const unitBefore = DAY_UNITS.has(before) || WEEK_UNITS.has(before) || MONTH_UNITS.has(before)
      || YEAR_UNITS.has(before) || HOUR_UNITS.has(before);
    if (!unitAfter && !unitBefore) continue;
    // A number that follows "عندي" or "عمره" is an age, not a duration.
    if (['عندي', 'عنده', 'عندها', 'عمره', 'عمرها', 'سن'].includes(before)) continue;
    if (FUTURE.has(before)) continue;
    // "appointment in two months" is time still to come; "weight loss in two
    // months" is how long it has been going on. The word before the number
    // decides which, so the appointment has to be in earshot.
    if (words.slice(Math.max(0, i - 3), i).some((w) => w === 'appointment' || w === 'موعد' || w === 'موعدي')) continue;
    const unit = unitAfter ? after : before;
    const days = daysFrom(value, unit);
    if (days == null) continue;
    read.duration = { band: bandForDays(days), days: Math.round(days * 10) / 10, source: words.slice(Math.max(0, i - 1), i + 2).join(' ') };
    used[i] = true;
    if (unitAfter) used[i + 1] = true;
    break;
  }
  if (!read.duration) {
    const has = hasWord;
    if (has(['اسبوع', 'week'])) {
      read.duration = { band: 'd2', days: 7, source: 'اسبوع' };
    } else if (has(['شهر', 'month'])) {
      read.duration = { band: 'd4', days: 30, source: 'شهر' };
    }
  }

  // Symptoms carry polarity now: "no fever, no cough" is two absent symptoms and
  // «مفيش حرارة» is one. The reader is in negation.mjs and the words it read are
  // returned with each mention, so the page can show the person what was
  // understood before the case is prepared.
  const parsed = readSymptoms(text, SYMPTOM_WORDS);
  if (parsed.present.length || parsed.denied.length) {
    read.symptoms = {
      ids: parsed.present,
      denied: parsed.denied,
      source: parsed.mentions.map((m) => m.source).join(' | '),
      mentions: parsed.mentions.map((m) => ({ id: m.id, present: m.present, word: m.word, source: m.source })),
    };
  }

  // The appointment, when the sentence mentions one, is shown to the person
  // rather than parsed: "بعد شهرين" is not a date, and guessing one would put a
  // wrong date in front of a clinician.
  const appointment = /(موعد|appointment)/.test(words.join(' '));
  if (appointment) read.appointment_mentioned = true;

  return read;
}
