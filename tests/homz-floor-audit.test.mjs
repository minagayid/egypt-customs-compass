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
  // Removed on 25 December in the phrase-coverage batch, each attributed to the phrase that fixed it.
  // Every one of them was added because a published source already covers the presentation; none of
  // them is a new level.
  //   ar-stroke-fast          <- «وش أمي مايل», «كلامها مش واضح» into stroke-signs (NHS stroke, FAST)
  //   ar-vomiting-blood       <- «رجعت دم» into haematemesis (NHS vomiting blood)
  //   ar-suicidal             <- «بفكر إنهي حياتي», «محدد طريقة» into suicide-risk (NHS urgent mental health)
  //   ar-unresponsive         <- «مش بيفتح عينه», «مش بيرد عليّ» into consciousness (St John Ambulance)
  //   ar-head-injury-vomiting <- «رجعت مرتين», «بنعاس» into head-injury, and «خبطت دماغي» into its
  //                              first group, which needed the preposition (NICE NG232)
  //   ar-dental-spreading     <- «وشي ورم», «حرارتي عالية» into dental-spreading-infection (SDCEP)
  //   ar-dental-bleeding      <- «النزيف مش واقف» into dental-bleeding (SDCEP Emergency)
  //   ar-dental-avulsion      <- «اتخلع وهو بيلعب» into dental-avulsion (SDCEP Emergency)
  //   ar-breathless-mild      <- «بتنهج» into breathless (NHS shortness of breath)
  // What is left misses for phrase coverage, not for rule level: the rule exists, the words people used
  // are not in its list. Each is a candidate for the next batch.
  'en-anaphylaxis': 'anaphylaxis phrases do not carry "my throat feels tight" with lips swelling',
  'en-suicidal': 'suicide-risk phrases do not carry "ending my life" or "a plan"',
  'en-dental-airway': 'the airway rule needs a listed swelling phrase; "hard to swallow" fires dysphagia at urgent instead',
  'en-dental-avulsion': 'avulsion phrases do not carry "knocked out playing football"',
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
