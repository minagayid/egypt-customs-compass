/* A charge the line bands by engine capacity, and the one box that has to carry the
   capacity. QA found the dead end on the served page: a car line said it needed an
   engine capacity, and the page had no field to put one in. These tests hold both
   halves of the fix: the capacity is read out of the sentence, and the band it lands
   in prices the charge on the base the store states. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { quote } from '../lib/customs/calc.mjs';
import { engineCapacityFrom } from '../lib/customs/handler.mjs';
import { marketRoot } from './helpers/tariff-archive.mjs';

/* The heading shard is a build product, not a commit: on a fresh checkout this file did not exist
   and the whole test file died before its first assertion, which reads as one failed file rather
   than the missing build step it is. Build it into a temporary directory, from the chapters the
   repository carries, and read that. */
const eg = marketRoot('eg');
const shard = path.join(eg, 'headings', 'ch-87.8702.json');
if (!fs.existsSync(shard)) {
  execFileSync(process.execPath, [path.join(import.meta.dirname, '..', 'scripts', 'customs-shards.mjs'),
    'eg', '--chapters-dir', path.join(eg, 'chapters'), '--out-dir', eg], { stdio: 'ignore' });
}
const heading = JSON.parse(fs.readFileSync(shard, 'utf8'));
const rows = heading.rows.filter((r) => r.national_code === '8702200010');
assert.ok(rows.length >= 3, 'the bus line is in the Egyptian store');
const line = { code: '8702200010', ar: 'x', components: rows };
const levy = (q) => q.components.find((c) => c.component === 'fixed_charge');

// The capacity is read from what a person would actually type.
assert.equal(engineCapacityFrom('a 1600cc diesel car from Germany'), 1600);
assert.equal(engineCapacityFrom('1.6 litre diesel car'), 1600);
assert.equal(engineCapacityFrom('2,0 لتر ديزل'), 2000);
assert.equal(engineCapacityFrom('سيارة 1600 سي سي'), 1600);
assert.equal(engineCapacityFrom('1600 سم3'), 1600);
assert.equal(engineCapacityFrom('a 3000 cc bus'), 3000);
// Units that are not an engine size are not read as one, so a bottle is not a car.
assert.equal(engineCapacityFrom('500 ml bottle of oil'), null);
assert.equal(engineCapacityFrom('16 GB phone'), null);
assert.equal(engineCapacityFrom('wireless earbuds, 40 dollars'), null);
assert.equal(engineCapacityFrom('8702 0010'), null);
// Two readings in a row: the pattern is global and its lastIndex must not carry.
assert.equal(engineCapacityFrom('a 1600cc car'), 1600);
assert.equal(engineCapacityFrom('a 2000cc car'), 2000);

// Without a capacity the charge is not priced, and the answer asks for the capacity
// in words rather than saying a fact is missing.
const without = levy(quote(line, { invoice: 500000, currency: 'EGP' }));
assert.equal(without.status, 'needs_input');
assert.equal(without.amount, null);
assert.match(without.needs, /engine size in cc, for example 1600cc/);
assert.equal(quote(line, { invoice: 500000, currency: 'EGP' }).complete, false);

// Each band the line prints prices the charge on the base the store states: the
// customs value plus duty plus VAT.
const bands = [
  [1000, 0.25, 1852.5, 'up to 1330 cc'],
  [1330, 0.25, 1852.5, 'up to 1330 cc'],
  [1600, 1, 7410, 'over 1330 to 1630 cc'],
  [2000, 1.75, 12967.5, 'over 1630 to 2030 cc'],
  [3000, 2.5, 18525, 'over 2030 cc'],
];
for (const [cc, percent, amount, words] of bands) {
  const q = quote(line, { invoice: 500000, currency: 'EGP', engine_capacity_cc: cc });
  const l = levy(q);
  assert.equal(l.status, 'applied', `${cc} cc is priced`);
  assert.equal(l.percent, percent, `${cc} cc carries ${percent}%`);
  assert.equal(l.amount, amount, `${cc} cc is ${amount} on 741,000`);
  assert.equal(l.base, 741000, 'the levy sits on value plus duty plus VAT');
  assert.ok(l.rate_text.includes(words), `${cc} cc says which band it took`);
  assert.equal(l.band.engine_capacity_cc, cc);
  assert.equal(q.complete, true, 'nothing is missing once the capacity is known');
}
// The band is a published rate, so the total moves with it and nothing else does.
const q1600 = quote(line, { invoice: 500000, currency: 'EGP', engine_capacity_cc: 1600 });
assert.equal(q1600.total_charges, 254910);

// A row that asks for a capacity but prints bands this page does not hold is not
// priced with these bands: it refuses, and says why.
const foreign = { code: 'X', ar: 'x', components: [{
  ...rows.find((r) => r.requires_input && r.requires_input.length),
  condition_ar: 'الفئة حسب السعة اللترية: حتى ٩٩٩ سم٣ ٣%',
}] };
const f = quote(foreign, { invoice: 100000, currency: 'EGP', engine_capacity_cc: 1600 });
assert.equal(f.components[0].status, 'needs_input');
assert.equal(f.components[0].amount, null);

console.log('engine capacity: read from the sentence, banded from the line, priced on the stated base');

/* The page must not ask for a capacity the sentence already carried, and the headline
   must read the band rather than the four bands. Both come from the answer saying what
   it read, before any value is given. */
const { buildAnswer } = await import('../lib/customs/estimate.mjs');
const bare = buildAnswer({
  line: { code: '8702200010', ar: 'x', effective_from: '2026-12-17', components: rows },
  values: {}, classification: { status: 'single' }, read: { kind: 'text' },
  jurisdiction: 'EG', engineCapacityCc: 1600,
});
assert.equal(bare.engine_capacity_cc, 1600, 'the answer says what capacity it read');
const fixedPart = (bare.rates.parts || []).find((p) => p.component === 'fixed_charge');
assert.ok(fixedPart, 'the line carries a fixed charge');
assert.equal(fixedPart.percent, 1, 'the headline reads the band, not the bracket list');
assert.ok(String(fixedPart.rate_text).includes('over 1330 to 1630 cc'), 'and says which band');
const noCc = buildAnswer({
  line: { code: '8702200010', ar: 'x', effective_from: '2026-12-17', components: rows },
  values: {}, classification: { status: 'single' }, read: { kind: 'text' }, jurisdiction: 'EG',
});
assert.equal(noCc.engine_capacity_cc, null);
const noCcPart = (noCc.rates.parts || []).find((p) => p.component === 'fixed_charge');
assert.equal(noCcPart.percent, null, 'without a capacity no band is picked');
assert.ok(String(noCcPart.rate_text).includes('by engine capacity'), 'the bands stay as printed');
