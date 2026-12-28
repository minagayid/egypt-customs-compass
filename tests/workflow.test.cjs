const assert = require('node:assert/strict');
const { test } = require('node:test');
require('../site/workflow.js');
const { createDeclaration, estimate, seedDeclarations, statistics, transition } = globalThis.CustomsWorkflow;

const tariffs = [
  { code: '090121', label: 'قهوة محمصة', kind: 'demo', dutyRate: 10, vatRate: 14, source: 'عينة محاكاة' },
  { code: '090111', label: 'حبوب قهوة', kind: 'historical', dutyRate: 0, vatRate: null, source: 'مرجع تاريخي' },
];
const input = {
  direction: 'import', product: 'قهوة محمصة', origin: 'البرازيل', code: '٠٩٠١.٢١',
  value: '١٠٠٠', freight: 100, insurance: 50, quantity: 2, port: 'الإسكندرية',
};

test('item-level demo tariff calculates duty then VAT in EGP', () => {
  const result = estimate(input, tariffs);
  assert.equal(result.code, '090121');
  assert.equal(result.customsValue, 1150);
  assert.equal(result.duty, 115);
  assert.equal(result.vat, 177.10);
  assert.equal(result.total, 292.10);
  assert.equal(result.kind, 'demo');
});

test('rounds at piastre precision and accepts an explicit zero tariff', () => {
  const result = estimate({ ...input, value: '0.05', freight: 0, insurance: 0 }, tariffs);
  assert.equal(result.duty, 0.01);
  assert.equal(result.vat, 0.01);
  assert.equal(result.total, 0.02);
  const zero = estimate(input, [{ ...tariffs[0], dutyRate: 0, vatRate: 0 }]);
  assert.equal(zero.available, true);
  assert.equal(zero.total, 0);
});

test('missing, duplicate, historical, and incomplete tariff rows do not quote charges', () => {
  const history = estimate({ ...input, code: '090111' }, tariffs);
  assert.equal(history.available, false);
  assert.equal(history.reason, 'tariff_unavailable');
  assert.equal(history.total, undefined);
  assert.equal(estimate({ ...input, code: '123456' }, tariffs).available, false);
  assert.equal(estimate(input, [tariffs[0], tariffs[0]]).available, false);
  assert.equal(estimate(input, [{ ...tariffs[0], vatRate: null }]).available, false);
  assert.equal(estimate(input, [{ ...tariffs[0], dutyRate: '0' }]).available, false);
  assert.equal(estimate({ ...input, direction: 'export' }, tariffs).reason, 'export_review_required');
});

test('rejects invalid monetary, quantity, coding and origin input', () => {
  for (const value of ['', '0', '-1', '0.999', '10,000', Infinity]) {
    assert.throws(() => createDeclaration({ ...input, value }, tariffs));
  }
  assert.throws(() => createDeclaration({ ...input, quantity: 0 }, tariffs));
  assert.throws(() => createDeclaration({ ...input, code: 'ABCD' }, tariffs));
  assert.throws(() => createDeclaration({ ...input, origin: ' ' }, tariffs));
});

test('correction and resubmission preserve identity and recalculate assessment', () => {
  const declaration = createDeclaration(input, tariffs);
  assert.equal(declaration.status, 'pending_review');
  assert.throws(() => transition(declaration, 'pay'));
  assert.throws(() => transition(declaration, 'request_changes', { note: '  ' }));
  const correction = transition(declaration, 'request_changes', { note: 'يرجى إرفاق الفاتورة.' });
  const resubmitted = transition(correction, 'resubmit', { input: { value: 2000 }, tariffs });
  assert.equal(resubmitted.id, declaration.id);
  assert.equal(resubmitted.status, 'pending_review');
  assert.equal(resubmitted.assessment.customsValue, 2150);
  assert.deepEqual(resubmitted.events.map(event => event.action), ['submit', 'request_changes', 'resubmit']);
  assert.equal(declaration.events.length, 1);
  const rejected = transition(resubmitted, 'reject', { note: 'مواصفات غير مطابقة.' });
  assert.throws(() => transition(rejected, 'resubmit', { input, tariffs }));
});

test('approval, payment and release require ordered actions and record one receipt', () => {
  const declaration = createDeclaration(input, tariffs);
  const approved = transition(declaration, 'approve');
  assert.throws(() => transition(approved, 'release'));
  const paid = transition(approved, 'pay');
  assert.equal(paid.payment.amount, 292.10);
  assert.match(paid.payment.reference, /^TEST-/);
  assert.equal(paid.payment.mode, 'simulation');
  assert.throws(() => transition(paid, 'pay'));
  const released = transition(paid, 'release');
  assert.equal(released.status, 'released');
  assert.equal(released.payment.reference, paid.payment.reference);
});

test('unresolved declarations require an explicit amount and rationale for approval', () => {
  const declaration = createDeclaration({ ...input, code: '' }, tariffs);
  assert.throws(() => transition(declaration, 'approve'));
  assert.throws(() => transition(declaration, 'approve', { manualTotal: 0 }));
  const approved = transition(declaration, 'approve', { manualTotal: 0, note: 'تم التقدير لأغراض المحاكاة.' });
  assert.equal(approved.assessment.total, 0);
  assert.equal(approved.assessment.duty, null);
  assert.equal(approved.assessment.kind, 'manual_demo');
  assert.equal(approved.status, 'awaiting_payment');
});

test('ministry totals distinguish directions, status and collected assessments', () => {
  const seeded = seedDeclarations(tariffs);
  const paid = transition(transition(createDeclaration(input, tariffs), 'approve'), 'pay');
  const totals = statistics([...seeded, paid]);
  assert.equal(totals.total, 4);
  assert.equal(totals.imports, 3);
  assert.equal(totals.exports, 1);
  assert.equal(totals.pending, 3);
  assert.equal(totals.cleared, 1);
  assert.equal(totals.assessedTotal, 292.10);
  assert.equal(totals.paymentsTotal, 292.10);
  assert.deepEqual(totals.byCategory.map(group => group.count), [2, 1, 1]);
  assert.equal(totals.byPort.reduce((sum, group) => sum + group.count, 0), totals.total);
});


test('declaration quantity is mandatory and matches the existing whole-unit UI range', () => {
  const { quantity, ...withoutQuantity } = input;
  for (const invalid of [undefined, null, '', ' ', 0, -1, '1.5', 1.5, 100000001, Infinity, true, '1e2']) {
    assert.throws(() => createDeclaration({ ...withoutQuantity, quantity: invalid }, tariffs), /أدخل كمية صحيحة/);
  }
  assert.throws(() => createDeclaration(withoutQuantity, tariffs), /أدخل كمية صحيحة/);
  for (const [given, expected] of [['١',1], ['۲۰',20], [100000000,100000000]]) {
    const row=createDeclaration({...withoutQuantity,quantity:given},tariffs);
    assert.equal(row.quantity,expected);
    const changed=transition(row,'request_changes',{note:'Synthetic correction'});
    const resubmitted=transition(changed,'resubmit',{input:{product:'Synthetic corrected item'},tariffs});
    assert.equal(resubmitted.quantity,expected);
  }
});
