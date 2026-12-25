// A supplier line that disagrees with itself.
//
// 26.5% of the 535 supplier pages read for the corpus benchmark printed a code that
// contradicts their own title: cotton shirting coded under woven synthetic staple fibres, a
// hydraulic cylinder under nuclear reactors, a 1000 kW generator under the subheading that
// stops at 75 kVA. The classifier's job on such a line is not only to pick a heading but to
// notice that the document disagrees with itself, and to say which two headings it is
// choosing between rather than picking one and sounding sure.
//
// This module only decides whether a line carries a code and what is left of it. The
// comparison of the two readings belongs to the caller, which has the classifier.

/* A number is a code when it is 4 to 10 digits in HS shape and stripping it leaves a
   description behind. It is not a code when it is a measurement, which is decided by what
   follows it: "screws 4mm" and "25ml" are a size and a volume, not tariff lines. */
const MEASURE_AFTER = /^\s*(mm|cm|m|km|kg|g|mg|µg|ug|ml|cl|dl|l|w|kw|kva|v|kv|a|mah|ah|hz|khz|ghz|gb|mb|tb|ppm|bar|psi|rpm|nm|µm|um|°c|°f|%|x\b)/i;

/* A number that names the thing rather than classifying it. "Model 6000" and "type 2200"
   are the kind of token a person reads past, and a warning built on one would be noise. */
const NAMER_BEFORE = /\b(model|no\.?|sku|type|size|item|part|ref|code no|art\.?|cat\.?)\s*$/i;

const DOTTED_HS = /\b(\d{4})[.\s](\d{2})[.\s](\d{2})(?:[.\s](\d{2}))?\b/;
const BARE = /\b(\d{4,10})\b/g;

const wordCount = (s) => (String(s).match(/[A-Za-z\u0600-\u06FF]{2,}/g) || []).length;

/* Returns {found, code, rest, ambiguous, reason}. found is false for an ordinary
   description. ambiguous is true when a code-shaped token is present but cannot be told
   apart from a model number or a measurement - the caller says the line is ambiguous
   rather than choosing. */
export function findCodeInLine(text) {
  const raw = String(text || '').trim();
  if (!raw) return { found: false };

  const candidates = [];
  const dotted = DOTTED_HS.exec(raw);
  if (dotted) {
    const code = `${dotted[1]}${dotted[2]}${dotted[3]}${dotted[4] || ''}`;
    candidates.push({ code, token: dotted[0], index: dotted.index, dotted: true });
  }
  for (const m of raw.matchAll(BARE)) {
    if (dotted && m.index >= dotted.index && m.index < dotted.index + dotted[0].length) continue;
    candidates.push({ code: m[1], token: m[0], index: m.index, dotted: false });
  }
  if (!candidates.length) return { found: false };

  const judged = candidates.map((c) => {
    const after = raw.slice(c.index + c.token.length);
    const before = raw.slice(0, c.index);
    const rest = `${before} ${after}`.replace(/\s+/g, ' ').trim();
    const isMeasurement = MEASURE_AFTER.test(after);
    const isNamer = NAMER_BEFORE.test(before);
    const enoughWords = wordCount(rest) >= 2;
    return { ...c, rest, isMeasurement, isNamer, enoughWords };
  });

  /* Several code-shaped tokens, or one that could be a measurement or a model number:
     the line is ambiguous and the caller says so. Naming one of them and warning from it
     would be the confident-wrong-answer failure this whole check exists to avoid. */
  if (judged.length > 1) {
    return { found: true, ambiguous: true, code: judged[0].code, rest: judged[0].rest,
      reason: 'more than one code-shaped number in the line' };
  }
  const c = judged[0];
  /* A measurement is not a code and there is nothing to warn about: a warning on every
     "25ml" and "4mm" would be noise, and noise is how a real disagreement gets ignored. */
  if (c.isMeasurement) return { found: false, measurement: c.code };
  if (c.isNamer) {
    return { found: true, ambiguous: true, code: c.code, rest: c.rest,
      reason: 'the number follows a word like model or type, so it may be a model number' };
  }
  if (!c.enoughWords) {
    return { found: true, ambiguous: true, code: c.code, rest: c.rest,
      reason: 'stripping the number leaves too few words to read as a description' };
  }
  return { found: true, ambiguous: false, code: c.code, rest: c.rest };
}

/* The sentence a reader sees. Both readings are named and neither is called correct: the
   supplier may be right and the title may be marketing, and we have no way to know which. */
export function disagreementNote({ code, codeHeading, codeWording, wordHeading, wordWording }) {
  const codeText = codeWording ? `${codeHeading} (${codeWording})` : codeHeading;
  const wordText = wordWording ? `${wordHeading} (${wordWording})` : wordHeading;
  return `This line disagrees with itself. The words point at ${wordText}, and the code printed in it, ${code}, is ${codeText}. Neither reading is being treated as correct: the supplier may be right about the code, or the title may be marketing. Check which one the goods actually are before using the line.`;
}

/* Compare the two readings of one line: the heading the words point at, and the heading the
   code printed in the line names. Returns the object the answer carries under
   read.code_disagreement, or null when there is nothing to warn about.

   No confidence number travels in it. Confidence on supplier text was measured at 35% right
   for answers above 0.9, so a number here would be noise dressed as judgement. */
export async function compareReadings({ found, cls, classifier }) {
  if (!found || !found.found) return null;
  if (found.ambiguous) {
    return {
      ambiguous: true,
      code: found.code,
      reason: found.reason,
      message: `A number in this line could be a tariff code or part of the description, and it is not clear which: ${found.reason}. The answer below is read from the words as written, with the number left in.`,
    };
  }
  const wordHeading = (cls && cls.headings && cls.headings[0]) || null;
  let byCode = null;
  try {
    byCode = await classifier.byCode(found.code);
  } catch {
    byCode = null;
  }
  if (!wordHeading || !byCode || !byCode.lines || !byCode.lines.length) return null;
  const codeLine = byCode.lines[0];
  const codeHs4 = String(codeLine.code || found.code).slice(0, 4);
  const wordHs4 = String(wordHeading.hs4 || '');
  if (!wordHs4 || !codeHs4 || wordHs4 === codeHs4) return null;
  /* Both wordings come from the heading list, not from the line: an Egyptian line prints its
     description in Arabic only, and a warning that reads "the words point at Sanitary ware of
     iron or steel and the code names أدوات مائدة" is half a sentence in each language. */
  const headingOf = typeof classifier.headingFor === 'function' ? classifier.headingFor : () => null;
  const codeHeadingRow = headingOf(codeHs4) || {};
  const codeWording = String(codeHeadingRow.en || codeLine.en || codeHeadingRow.ar || codeLine.ar || '');
  const wordWording = String(wordHeading.en || wordHeading.ar || '');
  return {
    ambiguous: false,
    code: found.code,
    /* Each heading carries both of its own wordings, because the page is in eight languages
       and only two of them are English or Arabic: the page picks the wording it can read, so
       an Arabic sentence does not open onto a line of English. */
    code_heading: { hs4: codeHs4, wording: codeWording,
      wording_ar: String(codeHeadingRow.ar || codeLine.ar || '') },
    word_heading: { hs4: wordHs4, wording: wordWording,
      wording_ar: String(wordHeading.ar || '') },
    message: disagreementNote({ code: found.code, codeHeading: codeHs4, codeWording,
      wordHeading: wordHs4, wordWording }),
  };
}
