// The body part the person named, and the body part the reading is about.
//
// Why this exists: on 26 December the Arabic fixture «حالة خيالية: زوري بيوجعني وسخونية بقالي
// يومين» (my throat hurts and I have had a fever for two days) came back from the served page with a
// summary about fever and body aches and a differential of appendicitis, kidney infection, pneumonia
// and meningitis - four marked dangerous - and a chest X-ray among the tests. The echo was word for
// word correct. So the echo guard, which compares the echo with the person's words, had nothing to
// say: the model repeated the throat sentence and then reasoned about the abdomen. A guard that
// reads the echo cannot catch a reading that leaves the echo behind.
//
// This one reads the reading. If the person named a body part, the reading must name a part in the
// same GROUP as theirs.
//
// By group, not by word, because adjacent parts are the same complaint and refusing them would be
// the next false-refusal bug: a sore throat legitimately produces a differential of peritonsillar
// abscess, retropharyngeal abscess and deep neck infection - the neck is exactly where the danger
// is - and a chest complaint legitimately produces pneumonia, a heart attack and a rib problem. The
// abdomen-for-a-throat case still fails, because the abdomen is not in the throat's group.
//
// A reading that names no part at all is not refused by this rule - "no part named" is not "wrong
// part named", and the echo guard and the level floor still stand over it.

const PARTS = [
  /* head and everything in it: a headache with sinusitis or a dental cause is the same complaint. */
  { part: 'head', group: 'head', words: ['head', 'headache', 'migraine', 'راس', 'صداع', 'شقيقة'] },
  { part: 'brain', group: 'head', words: ['brain', 'mening', 'مخ', 'دماغ', 'سحايا'] },
  { part: 'eye', group: 'head', words: ['eye', 'vision', 'عين', 'عيون', 'نظر'] },
  { part: 'ear', group: 'head', words: ['ear', 'hearing', 'أذن', 'اذن', 'ودن', 'سمع'] },
  { part: 'nose', group: 'head', words: ['nose', 'sinus', 'أنف', 'انف', 'مناخير', 'جيوب'] },
  { part: 'tooth', group: 'head', words: ['tooth', 'teeth', 'dental', 'jaw', 'ضرس', 'سن', 'اسنان', 'فك'] },

  /* the throat and the neck it sits in: deep neck infection is the dangerous version of a sore
     throat, not a different complaint. */
  { part: 'throat', group: 'throat', words: ['throat', 'pharynx', 'tonsil', 'زور', 'حلق', 'لوز', 'بلعوم'] },
  { part: 'neck', group: 'throat', words: ['neck', 'larynx', 'epiglottis', 'رقبة', 'رقبه', 'حنجرة'] },

  /* chest, lungs, breathing and the heart: a chest complaint and a cardiac one are the same visit. */
  { part: 'chest', group: 'chest', words: ['chest', 'صدر'] },
  { part: 'lung', group: 'chest', words: ['lung', 'pulmonary', 'pneumon', 'رئة', 'رئات', 'رئوي'] },
  { part: 'breathing', group: 'chest', words: ['breath', 'breathing', 'cough', 'نفس', 'تنفس', 'كحة'] },
  { part: 'heart', group: 'chest', words: ['heart', 'cardiac', 'قلب'] },

  /* the belly and the urinary tract behind it: flank pain, kidney infection and cystitis all arrive
     as a belly or back complaint. */
  { part: 'abdomen', group: 'abdomen', words: ['abdomen', 'abdominal', 'belly', 'stomach', 'tummy', 'بطن', 'معدة', 'معد'] },
  { part: 'bowel', group: 'abdomen', words: ['intestin', 'appendix', 'appendic', 'liver', 'gallbladder', 'مصران', 'امعاء', 'زائدة', 'كبد', 'مرارة'] },
  { part: 'kidney', group: 'abdomen', words: ['kidney', 'renal', 'flank', 'كلى', 'كلوي', 'خاصرة'] },
  { part: 'urine', group: 'abdomen', words: ['urine', 'urinary', 'bladder', 'بول', 'مثانة'] },
  { part: 'back', group: 'abdomen', words: ['back', 'spine', 'ظهر', 'عمود فقري'] },

  { part: 'skin', group: 'skin', words: ['skin', 'rash', 'جلد', 'طفح'] },
  { part: 'leg', group: 'limb', words: ['leg', 'knee', 'ankle', 'ساق', 'رجل', 'ركبة', 'كاحل'] },
  { part: 'arm', group: 'limb', words: ['arm', 'shoulder', 'elbow', 'wrist', 'دراع', 'ذراع', 'كتف', 'كوع'] },
];

/** The parts of the body a piece of text names, as canonical names with their group. */
export function bodyParts(text) {
  const raw = String(text == null ? '' : text).toLowerCase();
  const found = new Map();
  for (const { part, group, words } of PARTS) {
    if (words.some((word) => raw.includes(word))) found.set(part, group);
  }
  return found;
}

/**
 * Is the reading about the complaint the person wrote?
 *
 * The rule reads where the person's part appears, not just whether it appears. A sore throat can
 * turn up as the tenth row under a reading whose dangerous rows are the chest and the head, and a
 * rule that only asked "does the word appear anywhere" passed exactly that: on 26 December one run
 * led with pneumonia and meningitis and mentioned strep throat further down, and it was shown.
 *
 * So the person's part has to be in the reading's leading edge - among the conditions marked
 * dangerous, or in the first two rows. A reading whose dangerous rows are all in another group, and
 * whose only mention of the person's part is at the bottom, is a reading about something else
 * wearing the right word.
 *
 * reading: the shaped reading ({ summary, differential, tests }) or a plain piece of text.
 */
export function bodyConsistent(story, reading) {
  const said = bodyParts(story);
  if (!said.size) return { ok: true, said, read: new Map(), reason: 'no_part_in_the_words' };

  const isShaped = reading && typeof reading === 'object' && Array.isArray(reading.differential);
  const rows = isShaped ? reading.differential : [];
  const text = isShaped ? String(reading.summary || '') : String(reading == null ? '' : reading);
  const read = bodyParts([text, ...rows.map((r) => `${r.condition || ''} ${r.why || ''}`)].join(' | '));
  if (!read.size) return { ok: true, said, read, reason: 'no_part_in_the_reading' };

  /* The leading edge: every condition marked dangerous, and the first two rows whatever they say. */
  /* The summary counts as the leading edge: a reading whose summary says "sore throat" leads with the
     throat even when its first row is a named organism rather than a body part. */
  const lead = isShaped
    ? [{ condition: text, why: '', dangerous: false }, ...rows.filter((row, index) => row.dangerous === true || index < 2)]
    : [{ condition: text, dangerous: false }];
  const leadParts = bodyParts(lead.map((row) => `${row.condition || ''} ${row.why || ''}`).join(' | '));

  const saidGroups = new Set([...said.values()]);
  const leading = [...leadParts.entries()].filter(([, group]) => saidGroups.has(group)).map(([part]) => part);
  if (leading.length) return { ok: true, said, read, leading, reason: 'same_group_leading' };

  /* The person's part is in the list but not where it decides anything. */
  const anywhere = [...read.entries()].filter(([, group]) => saidGroups.has(group)).map(([part]) => part);
  if (anywhere.length) return { ok: false, said, read, anywhere, reason: 'buried_below_the_leading_edge' };
  return { ok: false, said, read, reason: 'different_group' };
}
