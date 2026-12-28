import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import '../site/workflow.js';

const {createDeclaration, statistics, transition} = globalThis.CustomsWorkflow;
const tariffs = JSON.parse(readFileSync(new URL('../data/demo-tariffs.json', import.meta.url)));
const browserData = readFileSync(new URL('../site/demo-tariffs.js', import.meta.url), 'utf8');
const base = { product: 'عينة اختبار', origin: 'مصر', direction: 'import', port: 'منفذ تجريبي', quantity: 1 };

// Hand-calculated synthetic values, EGP. Round each charge separately to piastres.
// HS, invoice, freight, insurance, customs value, demo duty, demo VAT, total.
const cases = [
  ['٠٩٠١٢١', '١٠٠٠', '١٠٠', '٥٠', 1150, 230, 193.20, 423.20],
  ['610910', '50', '25', '25', 100, 30, 18.20, 48.20],
  ['481910', '0.05', '0', '0', 0.05, 0.01, 0.01, 0.02],
  ['847130', '200', '50', '10', 260, 13, 38.22, 51.22],
  ['870899', '80', '15', '5', 100, 15, 16.10, 31.10],
].map(([code, value, freight, insurance, customsValue, duty, vat, total]) => ({
  input: { ...base, code, value, freight, insurance },
  expected: { customsValue, duty, vat, total },
}));

function checkAssessment(row, expected) {
  assert.equal(row.assessment.kind, 'demo');
  for (const [field, amount] of Object.entries(expected)) {
    assert.equal(row.assessment[field], amount, row.code + ' ' + field);
  }
}

function checkReport(rows) {
  const stats = statistics(rows);
  assert.equal(stats.total, 5);
  assert.equal(stats.cleared, 5);
  assert.equal(stats.assessedTotal, 553.74);
  assert.equal(stats.paymentsTotal, 553.74);
  assert.equal(stats.pending, 0);
}

test('browser and pilot share the same synthetic tariff fixtures', () => {
  assert.deepEqual(JSON.parse(browserData.trim().replace(/^window\.CustomsDemoTariffs\s*=\s*/, '').replace(/;$/, '')), tariffs);
});

test('five synthetic settlements reconcile with the dashboard and no receipt is counted twice', () => {
  const receipts = new Set();
  const rows = cases.map(({ input, expected }) => {
    const submitted = createDeclaration(input, tariffs);
    checkAssessment(submitted, expected);
    const reviewed = transition(submitted, 'approve');
    assert.equal(statistics([reviewed]).paymentsTotal, 0);
    const paid = transition(reviewed, 'pay');
    assert.equal(paid.payment.mode, 'simulation');
    assert.equal(paid.payment.amount, expected.total);
    assert.match(paid.payment.reference, /^TEST-/);
    receipts.add(paid.payment.reference);
    assert.throws(() => transition(paid, 'pay'));
    return transition(paid, 'release');
  });
  assert.equal(receipts.size, 5);
  checkReport(rows);
});

test('rejects a stale assessment or inconsistent receipt instead of confirming settlement', () => {
  const submitted = createDeclaration(cases[0].input, tariffs);
  const reviewed = transition(submitted, 'approve');
  const paid = transition(reviewed, 'pay');
  for (const changes of [{total: 1}, {kind: 'historical'}, {total: -5}, {total: null}]) {
    const assessment = { ...reviewed.assessment, ...changes };
    assert.throws(() => transition({ ...submitted, assessment }, 'approve'));
    assert.throws(() => transition({ ...reviewed, assessment }, 'pay'));
  }
  for (const payment of [null, {...paid.payment, amount: 0}, {...paid.payment, mode: 'other'}, {...paid.payment, reference: ''}]) {
    assert.throws(() => transition({ ...paid, payment }, 'release'));
  }
});

// The local SQLite server is introduced in the pilot branch. Keep the static
// workflow executable on main and run role checks automatically when present.
const storePath = new URL('../server/store.mjs', import.meta.url);
test('pilot reconciles the same five examples across three separate accounts', {
  skip: existsSync(storePath) ? false : 'SQLite pilot is not installed in this checkout',
}, async t => {
  const { openStore } = await import(storePath.href);
  const store = openStore(':memory:');
  t.after(() => store.close());
  const account = role => {
    const password = 'fixture-passphrase';
    store.addAccount(role, role, role, password);
    return store.account(store.authenticate(role, password));
  };
  const trader = account('trader'), examiner = account('examiner'), ministry = account('ministry');
  for (const {input, expected} of cases) {
    const row = store.create(trader, input);
    checkAssessment(row, expected);
    assert.throws(() => store.act(ministry, row.id, 'approve', {}));
    store.act(examiner, row.id, 'approve', {});
    const paid = store.act(trader, row.id, 'pay', {});
    assert.equal(paid.payment.amount, expected.total);
    assert.equal(paid.payment.mode, 'simulation');
    store.act(examiner, row.id, 'release', {});
  }
  checkReport(store.list(ministry));
});


test('SQLite synthetic pilot rejects incomplete quantity without creating a declaration', async t => {
  const {openStore}=await import(storePath.href);
  const store=openStore(':memory:');t.after(()=>store.close());
  const password='synthetic-fixture-passphrase';
  store.addAccount('trader','Synthetic trader','trader',password);
  store.addAccount('examiner','Synthetic examiner','examiner',password);
  const trader=store.account(store.authenticate('trader',password));
  const examiner=store.account(store.authenticate('examiner',password));
  const {quantity,...input}=cases[0].input;
  for(const invalid of [undefined,'',1.25,100000001]){
    assert.throws(()=>store.create(trader,{...input,quantity:invalid}),/أدخل كمية صحيحة/);
    assert.equal(store.list(trader).length,0);
    assert.equal(store.list(examiner).length,0);
  }
  const submitted=store.create(trader,{...input,quantity:'٢'});
  assert.equal(submitted.quantity,2);
  assert.equal(store.list(examiner)[0].quantity,2);
  assert.equal(store.list(trader).length,1);
});
