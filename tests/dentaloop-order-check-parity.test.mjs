// The server refuses a bad order, and it refuses the same things the form does.
//
// The form's rules live in atlas-dentaloop/lab/lab-order.js and the server's in
// functions/_lib/dentaloop-order-check.mjs. Two copies of a rule is how the two drift, so
// this runs both over a corpus that reaches every code and fails the build on any
// difference. A record a lab acts on is refused where it is stored, and the refusal names
// the same thing the reader was shown in the form.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { checkOrder } from '../functions/_lib/dentaloop-order-check.mjs';

const src = readFileSync(new URL('../atlas-dentaloop/lab/lab-order.js', import.meta.url), 'utf8');
const ctx = { module: { exports: {} } };
vm.runInNewContext(src, ctx);
const form = ctx.module.exports;

const base = () => ({
  id: 'DL-TEST1', dentist: 'Dr A', practice: 'P', contact: 'c@example.invalid', attested: true,
  lab: 'lab', sent: '2099-01-05', due: '2099-01-20', appointment: '',
  urgency: 'routine', indication: 'crown', units: [{ fdi: 16, role: 'unit' }],
  material: 'zirconia', substitution: 'ask_first', shade_system: 'vita_classical', shade: 'A2',
  stage: 'final', enclosures: ['scan'], delivery: 'pickup', delivery_address: '',
  conditional: { margin: '1.0', thickness: '1.5', contacts: 'light', occlusion: 'even' },
  case_teeth: [16], versions: []
});
const edit = (patch) => Object.assign(base(), patch);
/* Array.from, not .map: the form runs inside a vm context, so its arrays carry that
   realm's Array.prototype and deepStrictEqual would compare prototypes rather than
   contents. */
const codes = (findings) => Array.from(findings, (f) => f.level + ':' + f.code).sort();

const corpus = {
  valid: base(),
  no_attestation: edit({ attested: false }),
  no_dentist: edit({ dentist: '' }),
  no_practice: edit({ practice: '  ' }),
  no_contact: edit({ contact: '' }),
  no_lab: edit({ lab: '' }),
  no_sent: edit({ sent: '' }),
  bad_sent: edit({ sent: '2099-02-30' }),
  no_due: edit({ due: '' }),
  bad_appointment: edit({ appointment: '2099-1-1' }),
  sent_in_past: edit({ sent: '2020-01-01', due: '2099-01-20' }),
  due_in_past: edit({ due: '2020-01-01' }),
  due_before_sent: edit({ due: '2099-01-01' }),
  appointment_before_sent: edit({ appointment: '2099-01-01' }),
  short_lead: edit({ sent: '2099-01-05', due: '2099-01-06' }),
  bad_indication: edit({ indication: 'nonsense' }),
  bad_urgency: edit({ urgency: 'whenever' }),
  bad_stage: edit({ stage: 'sometime' }),
  bad_material: edit({ material: 'unobtainium' }),
  bad_substitution: edit({ substitution: 'maybe' }),
  bad_delivery: edit({ delivery: 'drone' }),
  no_units: edit({ units: [], case_teeth: [] }),
  bad_fdi: edit({ units: [{ fdi: 19, role: 'unit' }], case_teeth: [19] }),
  bad_role: edit({ units: [{ fdi: 16, role: 'pontic' }] }),
  dual_role: edit({ units: [{ fdi: 16, role: 'unit' }, { fdi: 16, role: 'unit' }] }),
  implant_without_implant: edit({ indication: 'implant', units: [{ fdi: 16, role: 'abutment' }] }),
  removable_without_base: edit({ indication: 'removable', units: [{ fdi: 16, role: 'clasp' }] }),
  indication_mismatch: edit({ case_indication: 'bridge' }),
  bridge_without_pontic: edit({ indication: 'bridge', units: [{ fdi: 16, role: 'abutment' }, { fdi: 17, role: 'abutment' }], case_teeth: [16, 17] }),
  bridge_one_abutment: edit({ indication: 'bridge', units: [{ fdi: 16, role: 'abutment' }, { fdi: 17, role: 'pontic' }], case_teeth: [16, 17] }),
  bad_shade_system: edit({ shade_system: 'ral' }),
  no_shade: edit({ shade: '' }),
  bad_shade: edit({ shade: 'Z9' }),
  shade_na: edit({ shade_system: 'na', shade: 'A2' }),
  override_missing: edit({ material: 'composite' }),
  override_given: edit({ material: 'composite', override_reason: 'patient asked' }),
  conditional_missing: edit({ conditional: {} }),
  no_delivery_address: edit({ delivery: 'courier' }),
  tooth_without_unit: edit({ case_teeth: [16, 17] }),
  unit_not_in_case: edit({ case_teeth: [17] }),
  pmma_final: edit({ material: 'pmma' }),
  no_scan: edit({ enclosures: [] })
};

test('the server refuses exactly what the form refuses, over every code', () => {
  for (const [name, order] of Object.entries(corpus)) {
    const fromForm = codes(form.errors(form.validate(JSON.parse(JSON.stringify(order)))));
    const fromServer = codes(checkOrder(JSON.parse(JSON.stringify(order))).errors);
    assert.deepEqual(fromServer, fromForm, name);
  }
});

test('the corpus actually reaches every refusal the form can make', () => {
  const seen = new Set();
  for (const order of Object.values(corpus)) {
    codes(form.errors(form.validate(JSON.parse(JSON.stringify(order))))).forEach((c) => seen.add(c.split(':')[1]));
  }
  for (const code of ['need_attestation', 'need_dentist', 'need_sent_date', 'bad_sent_date', 'need_due_date',
    'bad_appointment_date', 'sent_in_past', 'due_in_past', 'due_before_sent', 'appointment_before_sent',
    'bad_indication', 'bad_urgency', 'bad_stage', 'bad_material', 'bad_substitution', 'bad_delivery',
    'need_units', 'bad_fdi', 'bad_role', 'dual_role', 'implant_needs_implant', 'removable_needs_base',
    'indication_mismatch', 'bridge_needs_pontic', 'bridge_needs_two_abutments', 'bad_shade_system',
    'need_shade', 'bad_shade', 'need_override_reason', 'need_conditional', 'need_delivery_address',
    'tooth_without_unit', 'unit_not_in_case']) {
    assert.ok(seen.has(code), 'the corpus never produced ' + code);
  }
});

test('a valid order passes on the server, and an empty one does not', () => {
  assert.equal(checkOrder(base()).ok, true);
  const empty = checkOrder({});
  assert.equal(empty.ok, false);
  assert.ok(empty.errors.length >= 10);
});
