// The state development levy's base includes the customs duty.
//
// Law 147 of 1984, item 25, as amended: "٥٪ من قيمتها مضافًا إليها الضريبة على القيمة
// المضافة وغيرها من الضرائب والرسوم الأخرى" - five per cent of the value plus VAT and
// the other taxes and fees. The customs duty is one of those other taxes, so the base is
// the value plus the duty plus the VAT, not the value plus VAT.
//
// The store had this row on customs-value-plus-vat, which priced 8517140010 at 1,110.00
// on a CIF of 1,110.00 and charged 64.05 where the statute gives 69.60. The production
// audit found it as a levy base of 1,280.94 that left out the 111.00 duty.

import test from 'node:test';
import assert from 'node:assert/strict';

import { depsFor } from '../scripts/customs-benchmark.mjs';
import { handleEstimate } from '../lib/customs/handler.mjs';

const ask = () => handleEstimate({
  input: '8517140010', kind: 'code', jurisdiction: 'EG',
  value: { invoice: 1000, freight: 100, insurance: 10, currency: 'EGP' },
}, depsFor('EG'));

test('the development levy is charged on the value plus duty plus VAT', async () => {
  const a = await ask();
  assert.equal(a.ok, true);
  const byName = Object.fromEntries(a.estimate.components.map((c) => [c.component + ':' + (c.label_ar || ''), c]));
  const levy = a.estimate.components.find((c) => String(c.label_ar || '').includes('تنمية الموارد'));
  assert.ok(levy, 'the development levy is on the line');
  assert.equal(levy.base_state, 'value_plus_duty_plus_vat');
  assert.equal(levy.base, 1391.94, 'value 1,110.00 + duty 111.00 + VAT 170.94');
  assert.equal(levy.amount, 69.6, '5% of 1,391.94');
  assert.equal(levy.base_includes_duty, true);
});

test('the total on the line carries the corrected levy', async () => {
  const a = await ask();
  assert.equal(a.estimate.total_charges, 351.54, 'duty 111.00 + levy 69.60 + VAT 170.94');
  assert.equal(a.estimate.landed_total, 1461.54);
});
