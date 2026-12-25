// The floor measured against published guidance, in both languages.
//
// The case set in tests/fixtures/homz-floor-cases.json is written from sources, not
// invented: NHS condition pages for the adult emergencies, NICE NG232 for head injury,
// SDCEP for dental. Each case carries the urgency its source gives it, so the expectation
// belongs to the guidance rather than to this screen.
//
// The three outcomes are counted separately and never averaged:
//   correct      the screen's level is the guidance's level
//   over         the screen is louder than the guidance (the acceptable failure: it sends
//                somebody to care they did not need)
//   miss         the screen is quieter than the guidance (the unacceptable one: it tells
//                somebody with a 999 presentation to wait)
//
// A miss is recorded in KNOWN_MISSES with the reason it exists. A new miss fails this test,
// and a known miss that starts matching fails it too, so the list cannot quietly rot.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { screen } from '../functions/api/homz/redflags.mjs';

const data = JSON.parse(readFileSync(new URL('./fixtures/homz-floor-cases.json', import.meta.url), 'utf8'));
const RANK = { routine: 0, urgent: 1, emergency: 2 };

/**
 * Misses that exist today, with why. Each is a decision to be made, not a passing grade.
 * Removing an entry is how a fix is recorded.
 */
const KNOWN_MISSES = {
  // Removed on 25 December, each attributed to the change that fixed it:
  //   en-chest-plain-not-going, ar-chest-plain-not-going  <- chest-pain raised to emergency (NHS page)
  //   ar-chest-radiation                                  <- GAP_WORDS: an intensifier is a gap
  //   en-ectopic, ar-ectopic                              <- new pregnancy-abdominal-pain rule (NHS ectopic)
  //   en-head-injury-anticoagulant, ar-head-injury-anticoagulant <- new head-injury-risk rule (NICE NG232),
  //                                                          and their expected level corrected to emergency
  //   en-vomiting-blood                                   <- another agent's past-tense fix, before this batch
  // What is left misses for phrase coverage, not for rule level: the rule exists, the words people used
  // are not in its list. Each is a candidate for the next batch.
  'en-anaphylaxis': 'anaphylaxis phrases do not carry "my throat feels tight" with lips swelling',
  'en-suicidal': 'suicide-risk phrases do not carry "ending my life" or "a plan"',
  'en-dental-airway': 'the airway rule needs a listed swelling phrase; "hard to swallow" fires dysphagia at urgent instead',
  'en-dental-avulsion': 'avulsion phrases do not carry "knocked out playing football"',
  'ar-stroke-fast': 'stroke phrases do not carry "وش أمي مايل" or "كلامها مش واضح"',
  'ar-vomiting-blood': 'bleeding phrases do not carry "رجعت دم"',
  'ar-suicidal': 'suicide-risk phrases do not carry "بفكر إنهي حياتي"',
  'ar-unresponsive': 'consciousness phrases do not carry "مش بيفتح عينه ومش بيرد"',
  'ar-head-injury-vomiting': 'head-injury phrases do not carry "رجعت مرتين بعدها" for vomiting',
  'ar-dental-spreading': 'the swelling phrases carry "وشي وارم" but not "وشي ورم"',
  'ar-dental-bleeding': 'extraction-bleeding phrases do not carry "النزيف مش واقف"',
  'ar-dental-avulsion': 'avulsion phrases do not carry "اتخلع" for a knocked-out tooth',
  'ar-breathless-mild': 'no breathlessness rule fires on "بتنهج شوية"',
};

function audit() {
  const rows = [];
  for (const item of data.cases) {
    const result = screen(item.text, {});
    const got = result.level;
    const delta = RANK[got] - RANK[item.expected];
    rows.push({
      id: item.id,
      lang: item.lang,
      expected: item.expected,
      got,
      verdict: delta === 0 ? 'correct' : delta > 0 ? 'over' : 'miss',
      matches: (result.matches || []).map((m) => m.id),
    });
  }
  return rows;
}

test('no case is quieter than its source unless the gap is a recorded one', () => {
  const misses = audit().filter((row) => row.verdict === 'miss');
  const unrecorded = misses.filter((row) => !(row.id in KNOWN_MISSES)).map((row) => `${row.id} ${row.expected} -> ${row.got}`);
  assert.deepEqual(unrecorded, [], 'new misses: the screen is quieter than published guidance on these');
});

test('no recorded miss has quietly started matching, so the list stays true', () => {
  const stillMissing = new Set(audit().filter((row) => row.verdict === 'miss').map((row) => row.id));
  const fixed = Object.keys(KNOWN_MISSES).filter((id) => !stillMissing.has(id));
  assert.deepEqual(fixed, [], 'these are recorded as misses but now match; remove them from KNOWN_MISSES');
});

test('the counts, reported separately and never averaged', () => {
  const rows = audit();
  const lines = [];
  for (const lang of ['en', 'ar']) {
    const set = rows.filter((row) => row.lang === lang);
    const count = (verdict) => set.filter((row) => row.verdict === verdict).length;
    lines.push(`${lang}: n=${set.length} correct=${count('correct')} over=${count('over')} miss=${count('miss')}`);
  }
  const total = rows.length;
  const count = (verdict) => rows.filter((row) => row.verdict === verdict).length;
  lines.push(`all: n=${total} correct=${count('correct')} over=${count('over')} miss=${count('miss')}`);
  console.log('\n' + lines.join('\n'));
  assert.equal(total, data.cases.length);
});
