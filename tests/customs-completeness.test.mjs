import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';

import { quote } from '../lib/customs/calc.mjs';
import { linesFromRows } from '../lib/customs/store.mjs';
import { buildAnswer } from '../lib/customs/estimate.mjs';

/* The completeness rule, in one sentence: a charge whose base the store states
   is priced, a charge whose base nobody states is refused and said out loud, and
   the total always equals the sum of the parts.

   Why these tests exist. The five-component store carries a valuation base on
   every row. The engine used to ignore it for every charge except duty and VAT,
   so 501 fixed charges and 182 schedule taxes with a published rate and a
   published base were shown as "the authority states no base for this charge".
   The page was not lying about its data, it was lying about the authority's. A
   count test is what stops that coming back the next time a loader learns a new
   field. */

const chapterDir = new URL('../data/tariffs/eg/chapters/', import.meta.url);
const STATED = new Set(['customs-value', 'cif-value', 'customs-value-plus-duty',
  'customs-value-plus-vat', 'customs-value-plus-duty-plus-vat']);

let storeCache = null;
function store() {
  if (storeCache) return storeCache;
  const rows = [];
  for (const file of readdirSync(chapterDir).filter((f) => /^ch-\d+\.json$/.test(f))) {
    rows.push(...JSON.parse(readFileSync(new URL(file, chapterDir), 'utf8')));
  }
  storeCache = { rows, lines: linesFromRows(rows) };
  return storeCache;
}

const comp = (over) => ({ component: 'duty', method: 'ad_valorem', rate_bps: 1000, raw: '10%', ...over });
const lineOf = (components) => ({ code: '0000.00.00', ar: 'بند', citation: 'test', effective_from: '2026-01-01', components });

test('each of the five stated bases is used, and used the way it says', () => {
  const at = (base, component = 'fixed_charge', rate = 500) => quote(
    lineOf([comp({ component: 'duty', rate_bps: 1000 }), comp({ component: 'vat', rate_bps: 1400, raw: '14%' }),
      comp({ component, rate_bps: rate, base })]),
    { invoice: 1000 },
  );
  const amount = (q, c) => q.components.find((x) => x.component === c).amount;
  const baseOf = (q, c) => q.components.find((x) => x.component === c).base;

  // customs value 1,000; duty 10% = 100; VAT 14% of 1,100 = 154.
  const cv = at('customs-value');
  assert.equal(baseOf(cv, 'fixed_charge'), 1000);
  assert.equal(amount(cv, 'fixed_charge'), 50);

  assert.equal(baseOf(at('cif-value'), 'fixed_charge'), 1000);

  const plusDuty = at('customs-value-plus-duty');
  assert.equal(baseOf(plusDuty, 'fixed_charge'), 1100);
  assert.equal(amount(plusDuty, 'fixed_charge'), 55);

  const plusVat = at('customs-value-plus-vat');
  assert.equal(baseOf(plusVat, 'fixed_charge'), 1154);
  assert.equal(amount(plusVat, 'fixed_charge'), 57.7);

  const both = at('customs-value-plus-duty-plus-vat');
  assert.equal(baseOf(both, 'fixed_charge'), 1254);
  assert.equal(amount(both, 'fixed_charge'), 62.7);
});

test('VAT is worked out before a charge that sits on top of it, and the display order still ends with VAT', () => {
  const q = quote(lineOf([
    comp({ component: 'duty', rate_bps: 1000 }),
    comp({ component: 'vat', rate_bps: 1400, raw: '14%' }),
    comp({ component: 'fixed_charge', rate_bps: 500, base: 'customs-value-plus-duty-plus-vat' }),
  ]), { invoice: 1000 });

  const levy = q.components.find((c) => c.component === 'fixed_charge');
  // If the two passes were swapped, VAT would still be 0 when the levy is priced
  // and this would come out at 55.00 instead of 62.70.
  assert.equal(levy.base, 1254);
  assert.equal(levy.amount, 62.7);
  assert.notEqual(levy.amount, 55);

  // The reader still sees VAT last, because VAT is charged on the rest.
  assert.deepEqual(q.components.map((c) => c.component), ['duty', 'fixed_charge', 'vat']);
  assert.equal(q.total_charges, 100 + 62.7 + 154);
  assert.equal(q.complete, true);
});

test('a charge with no stated base is refused, not priced at zero and not priced on a guess', () => {
  const q = quote(lineOf([
    comp({ component: 'duty', rate_bps: 1000 }),
    comp({ component: 'vat', rate_bps: 1400, raw: '14%' }),
    comp({ component: 'fixed_charge', rate_bps: 500, base: 'not-stated' }),
  ]), { invoice: 1000 });
  const levy = q.components.find((c) => c.component === 'fixed_charge');
  assert.equal(levy.status, 'base_not_stated');
  assert.equal(levy.amount, null);
  assert.equal(q.complete, false);
  assert.equal(q.missing.length, 1);
  assert.match(q.missing[0].reason, /states no base/);
  // The refusal does not stop the rest being worked out.
  assert.equal(q.total_charges, 100 + 154);
});

test('a zero rate needs no base, because zero of anything is zero', () => {
  const q = quote(lineOf([
    comp({ component: 'duty', rate_bps: 1000 }),
    comp({ component: 'vat', rate_bps: 0, raw: 'صفر', base: 'not-stated' }),
  ]), { invoice: 1000 });
  const vat = q.components.find((c) => c.component === 'vat');
  assert.equal(vat.status, 'applied');
  assert.equal(vat.amount, 0);
  assert.equal(q.complete, true);
});

test('the three charging cases still behave: a rate, a rate that needs a quantity, and a rate that is not a percentage', () => {
  const q = quote(lineOf([
    comp({ component: 'duty', rate_bps: 3000 }),
    comp({ component: 'vat', rate_bps: 1400, raw: '14%' }),
    comp({ component: 'table_tax', method: 'per_unit', rate_bps: null, raw: '15 جنية لكل لتر سائل', base: 'not-stated' }),
    comp({ component: 'fixed_charge', method: 'other', rate_bps: null, raw: 'بحد ادنى 60 جنية', base: 'not-stated' }),
  ]), { invoice: 1000 });

  assert.equal(q.minimum_rule_unresolved, true);
  assert.equal(q.complete, false);
  assert.equal(q.total_charges, null);
  assert.equal(q.landed_total, null);
  assert.ok(q.components.every(c => c.amount === null));
  assert.equal(q.components.find((c) => c.component === 'fixed_charge').status, 'minimum_rule_unresolved');

  const withQuantity = quote(lineOf([
    comp({ component: 'duty', rate_bps: 3000 }),
    comp({ component: 'table_tax', method: 'per_unit', rate_bps: null, raw: '15 جنية لكل لتر سائل', base: 'not-stated' }),
  ]), { invoice: 1000, quantity: 10 });
  assert.equal(withQuantity.components.find((c) => c.component === 'table_tax').amount, 150);
});

test('across the Egyptian store, every charge with a stated base is priced except unresolved minimum rules', () => {
  const { rows, lines } = store();
  const stated = rows.filter((r) => STATED.has(String(r.valuation_base || '').toLowerCase())
    && r.method === 'ad_valorem' && r.rate_bps != null && r.rate_bps > 0);
  assert.ok(stated.length > 600, 'the store still carries stated bases: ' + stated.length);

  // Counted per component type per line, because a line can carry two of the
  // same component with different bases, and matching them by type would compare
  // the wrong pair.
  let statedSeen = 0;
  const short = [];
  for (const line of lines) {
    const q = quote(line, { invoice: 1000 });
    if (q.minimum_rule_unresolved) {
      assert.equal(q.total_charges, null);
      assert.equal(q.complete, false);
      continue;
    }
    const types = new Set(line.components.map((c) => c.component));
    for (const type of types) {
      // A preferential row is shown beside the ordinary rate and not applied
      // when no origin is given, so it is not counted as a charge that should
      // have been priced.
      const rowsOfType = line.components.filter((c) => c.component === type && String(c.regime || '') !== 'preferential');
      const entries = q.components.filter((c) => c.component === type && c.status !== 'not_applied');
      const statedHere = rowsOfType.filter((r) => STATED.has(String(r.base || '').toLowerCase())
        && r.method === 'ad_valorem' && r.rate_bps > 0).length;
      const pricedHere = entries.filter((e) => e.status === 'applied' && e.amount != null).length;
      statedSeen += statedHere;
      if (pricedHere < statedHere) short.push(`${line.code}/${type}: ${statedHere} stated, ${pricedHere} priced`);
    }
  }
  assert.equal(short.length, 0, short.slice(0, 8).join(', '));
  assert.ok(statedSeen > 600, 'the count test is actually looking at charges: ' + statedSeen);
});

test('outside unresolved minimum-rule lines, the other refusals are charges whose base nobody states', () => {
  const { lines } = store();
  // Counted from the lines the engine is handed, not from the raw rows: the
  // loader drops a duplicate row, and a test that counts what the engine never
  // sees would fail for the wrong reason.
  const silent = [];
  for (const line of lines) {
    if (quote(line, { invoice: 1000 }).minimum_rule_unresolved) continue;
    for (const c of line.components) {
      if (!STATED.has(String(c.base || '').toLowerCase())
        && c.method === 'ad_valorem' && c.rate_bps > 0 && c.component !== 'vat') silent.push(c.component);
    }
  }
  const silentFixed = silent.filter((c) => c === 'fixed_charge').length;
  const silentTable = silent.filter((c) => c === 'table_tax').length;
  assert.ok(silentFixed > 200, 'fixed charges with no stated base: ' + silentFixed);
  assert.ok(silentTable > 0, 'schedule taxes with no stated base: ' + silentTable);

  const refused = { fixed_charge: 0, table_tax: 0, vat: 0 };
  for (const line of lines) {
    const q = quote(line, { invoice: 1000 });
    for (const c of q.components) {
      if (c.status !== 'base_not_stated') continue;
      refused[c.component] = (refused[c.component] || 0) + 1;
    }
  }
  assert.equal(refused.fixed_charge, silentFixed, 'every silent fixed charge is refused, and no stated one is');
  assert.equal(refused.table_tax, silentTable);
  // VAT is the exception, and it is a statute rather than an inference: VAT law
  // 67 of 2016 puts it on the value plus duty whatever the line prints.
  assert.equal(refused.vat, 0);
});

test('all 18 published minimum pairs survive succession and withhold all monetary totals', () => {
  const { lines } = store();
  const blocked = lines.filter(l => l.components.some(c => c.kind === 'minimum'));
  assert.equal(blocked.length,18);
  for (const line of blocked) for (const quantity of [0, 100]) {
    const answer = buildAnswer({ line, values: { invoice: 1000, quantity } });
    const q = answer.estimate;
    assert.equal(q.minimum_rule_unresolved,true,line.code);
    assert.equal(q.complete,false,line.code);
    assert.equal(q.total_charges,null,line.code);
    assert.equal(q.landed_total,null,line.code);
    assert.equal(q.effective_percent_of_customs_value,null,line.code);
    assert.equal(answer.rates.complete,false,line.code);
    assert.equal(answer.conditions.line_state,'conditional',line.code);
    assert.ok(q.minimum_rules[0].rate_text && q.minimum_rules[0].citation,line.code);
    assert.ok(answer.rates.parts.some(p=>p.minimum_rule && p.rate_text),line.code);
    assert.ok(q.components.every(c=>c.amount===null),line.code);
    assert.ok(!q.superseded.some(c=>c.rate_text===q.minimum_rules[0].rate_text),line.code);
  }
});

test('the total equals the sum of its parts, to the piastre, on a real line', () => {
  const { lines } = store();
  const line = lines.find((l) => l.code === '8518309010');
  assert.ok(line, 'the wireless earbuds line is in the store');
  const q = quote(line, { invoice: 3357.49 });
  const sum = q.components.reduce((s, c) => s + (c.amount || 0), 0);
  assert.equal(Math.round(sum * 100) / 100, q.total_charges);
  assert.equal(q.landed_total, Math.round((q.customs_value + q.total_charges) * 100) / 100);

  const answer = buildAnswer({ line, values: { invoice: 3357.49, freight: 0, insurance: 0, currency: 'EGP' } });
  assert.equal(answer.estimate.total_charges, q.total_charges);
  // Every charge on this line now has a base, so the answer says it is complete.
  assert.equal(answer.estimate.complete, true);
  assert.ok(answer.estimate.components.every((c) => c.status !== 'base_not_stated'));
});

test('a component whose rate arrives without printed text still reads as a rate, never as null', () => {
  // The state development levy reaches the engine as basis points with no
  // printed rate text. "Fixed charge — null on the value plus duty 4,364.74 EGP"
  // reads like a missing number in front of a real amount.
  const line = lineOf([
    comp({ component: 'duty', rate_bps: 3000 }),
    comp({ component: 'vat', rate_bps: 1400, raw: '14%' }),
    comp({ component: 'fixed_charge', rate_bps: 1000, raw: null, base: 'customs-value-plus-duty' }),
  ]);
  const answer = buildAnswer({ line, values: { invoice: 1000, currency: 'EGP' } });
  const rows = answer.breakdown.join('\n');
  assert.ok(!/null/.test(rows), rows);
  assert.ok(/10% on the value plus duty 1,300\.00 EGP = 130\.00 EGP/.test(rows), rows);
});
