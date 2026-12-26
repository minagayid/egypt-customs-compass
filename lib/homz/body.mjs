// The body part the person named, and the body part the reading is about.
//
// Why this exists: on 26 December the Arabic fixture «حالة خيالية: زوري بيوجعني وسخونية بقالي
// يومين» (my throat hurts and I have had a fever for two days) came back from the served page with
// a summary about fever and body aches and a differential of appendicitis, kidney infection,
// pneumonia and meningitis - four of them marked dangerous - and a chest X-ray among the tests. The
// echo was word for word correct. So the echo guard, which compares the echo with the person's
// words, had nothing to say: the model repeated the throat sentence and then reasoned about the
// abdomen. A guard that reads the echo cannot catch a reading that leaves the echo behind.
//
// This one reads the reading. If the person named a body part, the reading must name at least one
// of the same parts; a reading that names parts and none of them is the person's is about somebody
// else's complaint, and it is refused rather than shown. A reading that names no part at all is not
// refused by this rule - "no part named" is not "wrong part named" - because the echo guard and the
// level floor still stand over it, and this rule is for the confident wrong body, not for brevity.
//
// The list is deliberately small and closed: the parts a person actually writes in a complaint, in
// the two languages this page reads. It is not an anatomy ontology and does not try to be. Arabic
// words are matched on the stem, because people glue the article and the possessive onto them.

const PARTS = [
  { part: 'throat', words: ['throat', 'pharynx', 'tonsil', 'زور', 'حلق', 'لوز', 'بلعوم'] },
  { part: 'chest', words: ['chest', 'صدر'] },
  { part: 'breathing', words: ['breath', 'breathing', 'نفس', 'تنفس'] },
  { part: 'abdomen', words: ['abdomen', 'abdominal', 'belly', 'stomach', 'tummy', 'بطن', 'معدة', 'معد'] },
  { part: 'head', words: ['head', 'headache', 'راس', 'صداع'] },
  { part: 'brain', words: ['brain', 'mening', 'مخ', 'دماغ', 'سحايا'] },
  { part: 'back', words: ['back', 'spine', 'ظهر', 'عمود فقري'] },
  { part: 'kidney', words: ['kidney', 'renal', 'كلى', 'كلوي'] },
  { part: 'urine', words: ['urine', 'urinary', 'bladder', 'بول', 'مثانة'] },
  { part: 'lung', words: ['lung', 'pulmonary', 'pneumon', 'رئة', 'رئات', 'رئوي', 'التهاب رئوي'] },
  { part: 'heart', words: ['heart', 'cardiac', 'قلب'] },
  { part: 'ear', words: ['ear', 'أذن', 'اذن', 'ودن'] },
  { part: 'eye', words: ['eye', 'عين', 'عيون'] },
  { part: 'nose', words: ['nose', 'sinus', 'أنف', 'انف', 'مناخير', 'جيوب'] },
  { part: 'skin', words: ['skin', 'rash', 'جلد', 'طفح'] },
  { part: 'leg', words: ['leg', 'knee', 'ankle', 'ساق', 'رجل', 'ركبة', 'كاحل'] },
  { part: 'arm', words: ['arm', 'shoulder', 'elbow', 'wrist', 'دراع', 'ذراع', 'كتف', 'كوع'] },
  { part: 'neck', words: ['neck', 'رقبة', 'رقبه'] },
  { part: 'tooth', words: ['tooth', 'teeth', 'dental', 'ضرس', 'سن', 'اسنان'] },
];

/** The parts of the body a piece of text names, as a set of canonical names. */
export function bodyParts(text) {
  const raw = String(text == null ? '' : text).toLowerCase();
  const found = new Set();
  for (const { part, words } of PARTS) {
    if (words.some((word) => raw.includes(word))) found.add(part);
  }
  return found;
}

/**
 * Is the reading about the complaint the person wrote?
 *
 * said: the parts in the person's own words. read: the parts the reading names, from its summary,
 * its conditions, the reasons it gives and its tests. The reading passes when it shares a part with
 * the person, or when it names no part at all.
 */
export function bodyConsistent(story, readingText) {
  const said = bodyParts(story);
  const read = bodyParts(readingText);
  if (!said.size) return { ok: true, said, read, reason: 'no_part_in_the_words' };
  if (!read.size) return { ok: true, said, read, reason: 'no_part_in_the_reading' };
  const shared = [...said].filter((part) => read.has(part));
  if (shared.length) return { ok: true, said, read, shared, reason: 'same_part' };
  return { ok: false, said, read, reason: 'different_part' };
}
