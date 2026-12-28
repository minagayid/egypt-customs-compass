// Australia supplies a provisional partial estimate; it does not claim a full landed cost. These tests hold the two rules that make it defensible: every
// component names its own source and date, and a line that can carry a tax the
// tariff does not print refuses a total instead of guessing one.

import test from 'node:test';
import assert from 'node:assert/strict';
import { AU_SOURCES, ipcFor, taxesTheLineCannotRuleOut, auComponents } from '../lib/customs/jurisdictions.mjs';
import { quote } from '../lib/customs/calc.mjs';

const line = (code, bps) => ({
  code,
  ar: '',
  citation: 'Customs Tariff Act 1995, Schedule 3, ' + code,
  effective_from: '2026-12-17',
  components: [{ component: 'duty', rate_bps: bps, raw: (bps / 100) + '%', method: 'ad_valorem' }],
});

test('every Australian component carries its own source and date', () => {
  for (const key of ['gst', 'ipc', 'wet', 'lct']) {
    const s = AU_SOURCES[key];
    assert.ok(s.citation, key + ' has no citation');
    assert.ok(s.effective_from, key + ' has no effective date');
    assert.equal(s.status, 'in force');
  }
  assert.equal(AU_SOURCES.gst.rate_bps, 1000, 'GST is 10 per cent');
  assert.equal(AU_SOURCES.wet.rate_bps, 2900, 'WET is 29 per cent');
});

test('the import processing charge follows the published bands', () => {
  assert.equal(ipcFor(800).amount, 0, 'nothing at or below A$1,000');
  assert.equal(ipcFor(5000).amount, 50);
  assert.equal(ipcFor(25000).amount, 152);
  assert.equal(ipcFor(0), null, 'no value, no charge');
});

test('GST is charged on the customs value plus duty, not on the value alone', () => {
  const l = line('8518309010', 500);
  const { components } = auComponents(l, { consignmentValue: 1000 });
  const q = quote({ ...l, components }, { invoice: 1000, currency: 'AUD', jurisdiction: 'AU' });
  const duty = q.components.find((c) => c.category_en === 'Import duty');
  const gst = q.components.find((c) => c.category_en === 'VAT');
  assert.equal(duty.amount, 50);
  assert.equal(gst.amount, 105, '10% of 1,000 + 50');
});

test('the total adds duty, GST and the processing charge', () => {
  const l = line('8518309010', 500);
  const { components } = auComponents(l, { consignmentValue: 2000 });
  const q = quote({ ...l, components }, { invoice: 1000, currency: 'AUD', jurisdiction: 'AU' });
  assert.equal(q.total_charges, 50 + 105 + 50, 'duty, GST on value plus duty, and the A$50 charge');
});

test('a consignment at or below A$1,000 carries no processing charge', () => {
  const l = line('8518309010', 500);
  const { components } = auComponents(l, { consignmentValue: 1000 });
  const q = quote({ ...l, components }, { invoice: 1000, currency: 'AUD', jurisdiction: 'AU' });
  assert.equal(q.components.find((c) => c.category_en === 'Fixed charge').amount, 0);
  assert.equal(q.total_charges, 155);
});

test('a wine line and a car line refuse a total, and say which tax', () => {
  const wine = taxesTheLineCannotRuleOut('2204210000');
  assert.equal(wine.length, 1);
  assert.match(wine[0].why, /wine equalisation tax/);
  const car = taxesTheLineCannotRuleOut('8703230010');
  assert.equal(car.length, 1);
  assert.match(car[0].why, /luxury car tax/);
  assert.equal(taxesTheLineCannotRuleOut('8518309010').length, 0);
});

test('a line with no duty row still gets GST and the charge, not a guessed duty', () => {
  const l = { code: '0101210021', ar: '', components: [] };
  const { components } = auComponents(l, { consignmentValue: 2000 });
  assert.ok(!components.some((c) => c.component === 'duty'), 'no duty row is invented');
  const q = quote({ ...l, components }, { invoice: 2000, currency: 'AUD', jurisdiction: 'AU' });
  assert.equal(q.components.find((c) => c.category_en === 'VAT').amount, 200);
});

test('Australian duty excludes overseas freight and insurance, GST includes both', () => {
  const l = line('8518309010', 500);
  const { components } = auComponents(l, { consignmentValue: 2000 });
  const q = quote({ ...l, components }, { invoice: 2000, freight: 200, insurance: 10, currency: 'AUD', jurisdiction: 'AU' });
  const by = Object.fromEntries(q.components.map(c => [c.component,c]));
  assert.equal(q.customs_value,2000);
  assert.equal(by.duty.base,2000); assert.equal(by.duty.amount,100);
  assert.equal(by.vat.base,2310); assert.equal(by.vat.amount,231);
  assert.equal(by.fixed_charge.amount,50); assert.equal(q.total_charges,381);
  assert.equal(q.landed_total,2591);
});
test('Egyptian customs quote semantics remain unchanged with freight', () => {
  const q=quote(line('8518309010',500),{invoice:2000,freight:200,insurance:10,currency:'EGP'});
  assert.equal(q.customs_value,2210);
  assert.equal(q.components[0].amount,110.5);
});
