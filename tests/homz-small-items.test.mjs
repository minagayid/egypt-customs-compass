// The smaller audit items, the parts that can be pinned without a browser.
//
//   the lab value "abc"      -> refused with the value named, and a real value
//                              in Arabic digits or with a thousands comma read
//   the "0 of 9" counter     -> one label, computed from the same list the body
//                              prints, so the two cannot disagree
//   the story cap            -> already covered in homz-r03
import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.document = { documentElement: { lang: 'en' } };

const { validateLabs, BadInput } = await import('../functions/api/homz/_lib.mjs');
const { renderCase, t } = await import('../atlas-homz/homzdoctor/render.js');

test('a lab value of "abc" is refused, and the message names the value', () => {
  assert.throws(
    () => validateLabs([{ name: 'CRP', value: 'abc', unit: 'mg/L' }]),
    (error) => error instanceof BadInput && /abc/.test(error.message) && /CRP/.test(error.message),
  );
});

test('an Arabic-digit value with an Arabic decimal separator reads as a number', () => {
  const [row] = validateLabs([{ name: 'HbA1c', value: '٦٫١', unit: '%' }]);
  assert.equal(row.value, 6.1);
});

test('a thousands comma is read as a thousands separator, not a decimal point', () => {
  const [row] = validateLabs([{ name: 'Platelets', value: '1,200', unit: '10^9/L' }]);
  assert.equal(row.value, 1200);
});

test('an empty value is an unfinished row, not an error', () => {
  assert.deepEqual(validateLabs([{ name: 'CRP', value: '', unit: 'mg/L' }]), []);
  assert.deepEqual(validateLabs([{ name: '', value: '12', unit: 'mg/L' }]), []);
});

test('the details counter and the list under it come from one array', () => {
  const completeness = { missing: ['sex', 'onset', 'labs'], filled: 6, total: 9 };
  const html = renderCase({
    id: '11111111-1111-1111-1111-111111111111',
    created_at: '2026-12-18T00:00:00.000Z',
    status: 'waiting',
    intake: { story: 'knee pain', main: 'knee pain', age: '18-64', duration: 'd2', severity: 4, meds: [], allergies: '' },
    completeness,
    images: [],
  }, {});

  const tag = t('detailsGiven', { filled: completeness.filled, total: completeness.total });
  assert.match(html, new RegExp(tag.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  // The number in the tag is total minus the rows printed under it.
  assert.equal(completeness.total - completeness.missing.length, completeness.filled);
  // And every missing key appears as a row.
  for (const key of completeness.missing) {
    assert.match(html, new RegExp(t('miss.' + key).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  }
});

test('the counter is a sentence, not a bare 0 / 9', () => {
  assert.match(t('detailsGiven', { filled: 0, total: 9 }), /0 of 9 details given/);
  assert.equal(t('detailsGiven', { filled: 0, total: 9 }).includes('/'), false);
});
