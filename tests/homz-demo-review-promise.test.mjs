// A page must not promise a review in the mode where nothing is stored.
//
// On the public deployment the patient page said, three lines after "nothing was stored ... there is
// no case id, so it cannot be reviewed by a clinician", that "A clinician will review this case."
// The two sentences cannot both be true, and the one a frightened person believes is the promise.
//
// The sentence is chosen by the record's own status, not by a deployment flag read at render time:
// the same record must print the same sentence on any surface. A demonstration case says plainly
// that nobody will review it - not that it "may not" be reviewed, because a maybe is read as a yes.
import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.document = { documentElement: { lang: 'en' } };
const { assessmentCard } = await import('../atlas-homz/homzdoctor/render.js');

const withNarrowed = (status) => ({
  id: status === 'demo' ? null : 'b423a352-d946-4df2-8f0b-f9ad1338e307',
  status,
  intake: { main: 'fictional toothache' },
  triage: { level: 'routine', matches: [] },
  assessment: { status: 'narrowed', severity_class: 'routine', narrowed: { otc_withheld: 'otc_not_verified' } },
});

const otcLine = (html) => (html.match(/data-otc-withheld="[^"]*">([^<]*)/) || [])[1] || '';

test('a demonstration case is not told a clinician will review it', () => {
  const line = otcLine(assessmentCard(withNarrowed('demo')));
  assert.ok(line, 'the withheld line is missing altogether');
  assert.match(line, /nobody will review it/);
  assert.match(line, /does not save the case in this site/);
  assert.doesNotMatch(line, /clinician will review this case/, 'the demonstration still promises a review');
  assert.doesNotMatch(line, /may not be reviewed|might not be reviewed/, 'the refusal softened into a maybe');
  // The advice that is true in both modes is still there.
  assert.match(line, /pharmacist/);
});

test('a stored case keeps the review sentence, because there the promise is kept', () => {
  const line = otcLine(assessmentCard(withNarrowed('waiting')));
  assert.match(line, /A clinician will review this case/);
  assert.doesNotMatch(line, /nobody will review it/);
});

test('the Arabic page says it as Arabic, not as a translation of the English', async () => {
  globalThis.document.documentElement.lang = 'ar';
  const { assessmentCard: arabic } = await import('../atlas-homz/homzdoctor/render.js?lang=ar');
  const demo = otcLine(arabic(withNarrowed('demo')));
  assert.match(demo, /محدش هيراجعها/, 'the Arabic demonstration still promises a review');
  assert.match(demo, /مش بيحفظ الحالة/);
  assert.doesNotMatch(demo, /دكتور يراجعها/);
  assert.match(demo, /صيدلي/);

  const stored = otcLine(arabic(withNarrowed('waiting')));
  assert.match(stored, /دكتور يراجعها/);
  assert.doesNotMatch(stored, /محدش هيراجعها/);
  globalThis.document.documentElement.lang = 'en';
});
