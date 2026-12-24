/* Fail-closed check for a lab order, on the server.
 *
 * The page already refuses a bad order in the form (atlas-dentaloop/lab/lab-order.js), and
 * that was the whole of the refusal: a POST that never touched the page stored whatever it
 * was handed, so an order the form would have blocked went into a lab's queue as a record
 * the lab is expected to make a device from. A record a lab acts on has to be refused where
 * it is stored, not only where it is typed.
 *
 * This is the same rule set, code for code, so a refusal names the same thing the form
 * names. Two copies of a rule is how they drift apart, so the two are compared directly:
 * tests/dentaloop-order-check-parity.test.mjs runs both over a corpus that hits every code
 * and fails the build if the sets differ. Change one, change the other.
 *
 * The clock: the form compares dates against the reader's local day, this compares against
 * the UTC day. At most that moves the sent/due "in the past" line by one day at midnight,
 * and it never lets a bad order through that the form would refuse on the same day.
 */
const ROLES = {
  crown: ['unit'], inlay: ['unit'], onlay: ['unit'], veneer: ['unit'],
  bridge: ['abutment', 'pontic'], implant: ['implant', 'abutment'],
  removable: ['base', 'clasp', 'saddle']
};
const INDICATIONS = ['crown', 'inlay', 'onlay', 'veneer', 'bridge', 'implant', 'removable'];
const URGENCY = ['routine', 'urgent', 'emergency'];
const STAGES = ['design', 'try_in', 'final'];
const MATERIALS = ['zirconia', 'lithium_disilicate', 'metal_ceramic', 'pmma', 'composite', 'cobalt_chrome', 'flexible_nylon'];
const SUBSTITUTION = ['allowed', 'not_allowed', 'ask_first'];
const DELIVERY = ['courier', 'pickup', 'lab_collect'];
const SHADES = {
  vita_classical: /^(A|B|C|D)[1-4]$/,
  vita_3d_master: /^[1-5][MRL][1-3](\.[0-9])?$/,
  custom: /^.{1,20}$/
};
const GROUP_FIELDS = {
  fixed: ['margin', 'thickness', 'contacts', 'occlusion'],
  bridge: ['pontic', 'connector'],
  implant: ['implant_system', 'connection', 'platform', 'scanbody', 'abutment_type', 'retention'],
  removable: ['base', 'clasps', 'mould'],
  translucent: ['stump_shade', 'cement', 'characterisation', 'photos']
};
const FITS = {
  zirconia: ['crown', 'bridge', 'inlay', 'onlay', 'implant'],
  lithium_disilicate: ['crown', 'inlay', 'onlay', 'veneer', 'bridge'],
  metal_ceramic: ['crown', 'bridge'],
  pmma: ['crown', 'bridge', 'inlay', 'onlay', 'veneer'],
  composite: ['inlay', 'onlay', 'veneer'],
  cobalt_chrome: ['removable', 'bridge'],
  flexible_nylon: ['removable']
};

const text = (v) => (typeof v === 'string' ? v : v == null ? '' : String(v)).trim();

function conditionalGroups(order) {
  const g = [], ind = order.indication, mat = order.material;
  if (['crown', 'bridge', 'inlay', 'onlay', 'veneer'].includes(ind)) g.push('fixed');
  if (ind === 'bridge') g.push('bridge');
  if (ind === 'implant') g.push('implant');
  if (ind === 'removable') g.push('removable');
  if (mat === 'lithium_disilicate' || ind === 'veneer') g.push('translucent');
  return g;
}

function materialFits(material, indication) {
  const list = FITS[material];
  return Array.isArray(list) ? list.includes(indication) : false;
}

export function isDate(s) {
    if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
    var at = Date.parse(s + 'T00:00:00Z');
    return Number.isFinite(at) && new Date(at).toISOString().slice(0, 10) === s;
  }

function daysBetween(a, b) {
  if (!a || !b) return null;
  const da = Date.parse(a + 'T00:00:00Z'), db = Date.parse(b + 'T00:00:00Z');
  if (Number.isNaN(da) || Number.isNaN(db)) return null;
  return Math.round((db - da) / 86400000);
}

export function validFdi(n) {
    if (!Number.isInteger(n)) return false;
    var q = Math.floor(n / 10), t = n % 10;
    /* Permanent quadrants 1-4 hold eight teeth each (11-48); primary quadrants
       5-8 hold five each (51-85), so 56 or 86 is not a tooth. */
    if (q >= 1 && q <= 4) return t >= 1 && t <= 8;
    if (q >= 5 && q <= 8) return t >= 1 && t <= 5;
    return false;
  }

export function checkOrder(order, today = new Date().toISOString().slice(0, 10)) {
  const f = [];
  const add = (level, code, params) => f.push({ level, code, params: params || {} });
  const o = order && typeof order === 'object' ? order : {};
  const units = Array.isArray(o.units) ? o.units : [];
  const enclosures = Array.isArray(o.enclosures) ? o.enclosures : [];
  const conditional = o.conditional && typeof o.conditional === 'object' ? o.conditional : {};

  if (!o.attested) add('error', 'need_attestation');
  if (!text(o.dentist)) add('error', 'need_dentist');
  if (!text(o.practice)) add('error', 'need_practice');
  if (!text(o.contact)) add('error', 'need_contact');
  if (!text(o.lab)) add('error', 'need_lab');

  if (!text(o.sent)) add('error', 'need_sent_date');
  else if (!isDate(o.sent)) add('error', 'bad_sent_date');
  if (!isDate(o.due)) add('error', 'need_due_date');
  if (o.appointment && !isDate(o.appointment)) add('error', 'bad_appointment_date');
  if (isDate(o.sent) && o.sent < today) add('error', 'sent_in_past');
  if (isDate(o.due) && o.due < today) add('error', 'due_in_past');
  if (isDate(o.sent) && isDate(o.due)) {
    const lead = daysBetween(o.sent, o.due);
    if (lead < 0) add('error', 'due_before_sent');
    else if (lead < 2 && o.due >= today) add('warn', 'short_lead', { days: lead });
  }
  if (isDate(o.sent) && isDate(o.appointment) && daysBetween(o.sent, o.appointment) < 0) {
    add('error', 'appointment_before_sent');
  }

  if (!INDICATIONS.includes(o.indication)) add('error', 'bad_indication');
  if (!URGENCY.includes(o.urgency)) add('error', 'bad_urgency');
  if (!STAGES.includes(o.stage)) add('error', 'bad_stage');
  if (!MATERIALS.includes(o.material)) add('error', 'bad_material');
  if (!SUBSTITUTION.includes(o.substitution)) add('error', 'bad_substitution');
  if (!DELIVERY.includes(o.delivery)) add('error', 'bad_delivery');

  if (!units.length) add('error', 'need_units');
  const seen = {};
  const allowed = ROLES[o.indication] || [];
  units.forEach((u, i) => {
    const unit = u && typeof u === 'object' ? u : {};
    if (!validFdi(unit.fdi)) add('error', 'bad_fdi', { index: i + 1, fdi: unit.fdi });
    if (!allowed.includes(unit.role)) add('error', 'bad_role', { index: i + 1, role: unit.role });
    if (seen[unit.fdi]) add('error', 'dual_role', { fdi: unit.fdi });
    seen[unit.fdi] = true;
  });

  if (o.indication === 'implant' && units.length && !units.some((u) => u && u.role === 'implant')) add('error', 'implant_needs_implant');
  if (o.indication === 'removable' && units.length && !units.some((u) => u && u.role === 'base')) add('error', 'removable_needs_base');
  if (o.case_indication && o.case_indication !== o.indication) add('error', 'indication_mismatch', { a: o.case_indication, b: o.indication });
  if (o.indication === 'bridge') {
    const pontics = units.filter((u) => u && u.role === 'pontic').length;
    const abutments = units.filter((u) => u && u.role === 'abutment').length;
    if (units.length && !pontics) add('error', 'bridge_needs_pontic');
    if (units.length && abutments < 2) add('error', 'bridge_needs_two_abutments');
  }

  if (o.shade_system === 'na') {
    if (text(o.shade)) add('warn', 'shade_not_applicable');
  } else {
    const re = SHADES[o.shade_system];
    if (!re) add('error', 'bad_shade_system');
    else if (!text(o.shade)) add('error', 'need_shade');
    else if (!re.test(text(o.shade))) add('error', 'bad_shade', { system: o.shade_system });
  }

  if (!materialFits(o.material, o.indication)) {
    if (!text(o.override_reason)) add('error', 'need_override_reason', { material: o.material, indication: o.indication });
    else add('warn', 'material_override', { material: o.material, indication: o.indication, reason: o.override_reason });
  }
  if (o.material === 'pmma' && o.stage === 'final') add('warn', 'pmma_final_stage');

  conditionalGroups(o).forEach((g) => {
    GROUP_FIELDS[g].forEach((k) => {
      const v = conditional[k];
      if (v == null || String(v).trim() === '') add('error', 'need_conditional', { group: g, field: k });
    });
  });

  if (o.delivery !== 'pickup' && !text(o.delivery_address)) add('error', 'need_delivery_address');
  if (!enclosures.includes('scan')) add('warn', 'no_scan_enclosed');

  const caseTeeth = Array.isArray(o.case_teeth) ? o.case_teeth : [];
  if (caseTeeth.length) {
    const inUnits = {};
    units.forEach((u) => { inUnits[u && u.fdi] = true; });
    caseTeeth.forEach((t) => { if (!inUnits[t]) add('error', 'tooth_without_unit', { fdi: t }); });
    units.forEach((u) => { if (!caseTeeth.includes(u && u.fdi)) add('error', 'unit_not_in_case', { fdi: u && u.fdi }); });
  }

  const errors = f.filter((x) => x.level === 'error');
  return { ok: errors.length === 0, errors, warnings: f.filter((x) => x.level === 'warn'), findings: f };
}
