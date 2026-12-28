// Which Arabic phrases in the floor never fire, measured rather than assumed.
//
// Found on 28 December while checking two rules the comparison cases had caught: 'كلامه متلغبط' was
// added to the stroke rule, did not fire even as its own stored phrase, and had to be taken back out.
// One phrase going quiet is a mistake; a table where nobody knows how many go quiet is a floor with an
// unknown Arabic surface. So this walks every Arabic phrase in every rule, pairs it with one Arabic
// phrase from each of the rule's other groups, and records the ones that still do not produce their own
// rule.
//
//   node scripts/homz-arabic-phrase-audit.mjs            print the count and the list
//   HOMZ_ARABIC_AUDIT_UPDATE=1 node scripts/homz-arabic-phrase-audit.mjs   rewrite the fixture
//
// The fixture is the record of a known defect, not a target: a new silent phrase fails the test, and so
// does fixing one without recording it. Most of the list starts with "مش" - the word for "not" - which
// is the symptom in "مش قادر أتنفس" and is being read as a denial by the negation machinery.
import { writeFileSync } from 'node:fs';
import * as lib from '../lib/homz/redflags.mjs';
import { screen } from '../functions/api/homz/redflags.mjs';

const RULES = Object.values(lib).find((value) => Array.isArray(value) && value[0] && value[0].id && value[0].groups);
const isArabic = (text) => /[\u0600-\u06FF]/.test(text);

export function audit() {
  let total = 0;
  const silent = [];
  for (const rule of RULES) {
    for (let g = 0; g < rule.groups.length; g += 1) {
      const others = rule.groups.filter((_, i) => i !== g).map((group) => group.find(isArabic)).filter(Boolean);
      if (others.length !== rule.groups.length - 1) continue;
      for (const phrase of rule.groups[g]) {
        if (!isArabic(phrase)) continue;
        total += 1;
        const text = [phrase, ...others].join(' و');
        const ids = (screen(text).matches || []).map((m) => m.id);
        if (!ids.includes(rule.id)) silent.push({ rule: rule.id, phrase });
      }
    }
  }
  return { total, silent };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const { total, silent } = audit();
  console.log(`arabic phrases tested ${total}, silent ${silent.length}`);
  if (process.env.HOMZ_ARABIC_AUDIT_UPDATE === '1') {
    writeFileSync(new URL('../tests/fixtures/homz-arabic-silent-phrases.json', import.meta.url),
      JSON.stringify({ measured_at: '2026-12-28', total, silent }, null, 1) + '\n');
    console.log('wrote tests/fixtures/homz-arabic-silent-phrases.json');
  }
}
