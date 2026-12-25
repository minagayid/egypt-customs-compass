/* Lab order: the data model, the rules, and the amendment history.
 *
 * This module holds no DOM code. denta.js renders it and lab-order.test.cjs
 * exercises it directly, so every rule here can be tested without a browser.
 *
 * Two things are deliberately absent, because they are the user's decisions and
 * not ours, and guessing either would be worse than leaving it out:
 *
 *   1. A sentence about legal status. The page does not claim the form is a
 *      prescription and does not claim it is not one. The interface shows a
 *      placeholder where that sentence goes (PLACEHOLDER_LEGAL), and no text in
 *      this file states either position.
 *   2. A retention period, and it is real. A recorded version is stored on the server and the
 *      case record, its revision and the reference the case is opened by all carry
 *      `expirationTtl: CASE_TTL_SECONDS` (400 days), set in functions/api/dentaloop/case.js. The
 *      page states the period because a clinic reads that line before it sends a case, and a
 *      promise about deletion that is not enforced is worse than no promise.
 *      What is NOT decided is whether 400 days is the right period, and whether a lab's own copy
 *      is a sufficient record for a custom-made device under EU rules. Those are Mina's to answer
 *      (RETENTION_POLICY_UNDECIDED below); until then the period is whatever case.js enforces and
 *      the page says that number rather than a number this file invented.
 *      An earlier version of this comment said nothing was stored on a server, while the route
 *      was already writing every case with that TTL. The comment was the wrong half.
 */
(function (root, factory) {
  var api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.DentaLabOrder = api;
})(typeof self !== 'undefined' ? self : this, function () {

  /* The two open questions, exported so the interface and the tests can see
     that they are open rather than silently missing. */
  var PLACEHOLDER_LEGAL = 'legal_status_pending';
  /* Retention IS enforced, and this note used to say the opposite. A recorded version is written
     to the server and the case record, its revision and the reference all expire together after
     CASE_TTL_SECONDS (400 days) in functions/api/dentaloop/case.js. The number lives there and is
     not repeated here as a second value, because two copies of a period is how one of them goes
     stale. What is open is the policy, not the mechanism. */
  var RETENTION_POLICY_UNDECIDED = true;
  var RETENTION_NOTE = 'a recorded version is stored on the server and expires with its reference after the period set in case.js (400 days); whether that period is right is undecided';

  /* Vocabulary. Values are stored in English and translated at render time, so a
     stored case keeps its meaning when the interface language changes. */
  var ROLES = {
    crown: ['unit'],
    inlay: ['unit'],
    onlay: ['unit'],
    veneer: ['unit'],
    bridge: ['abutment', 'pontic'],
    implant: ['implant', 'abutment'],
    removable: ['base', 'clasp', 'saddle']
  };
  var INDICATIONS = ['crown', 'inlay', 'onlay', 'veneer', 'bridge', 'implant', 'removable'];
  var URGENCY = ['routine', 'urgent', 'emergency'];
  var STAGES = ['design', 'try_in', 'final'];
  var MATERIALS = ['zirconia', 'lithium_disilicate', 'metal_ceramic', 'pmma', 'composite', 'cobalt_chrome', 'flexible_nylon'];
  var SUBSTITUTION = ['allowed', 'not_allowed', 'ask_first'];
  var DELIVERY = ['courier', 'pickup', 'lab_collect'];
  var ENCLOSURES = ['scan', 'photos', 'bite', 'opposing', 'xray', 'stl_model'];
  var SHADES = {
    'vita_classical': /^(A|B|C|D)[1-4]$/,
    'vita_3d_master': /^[1-5][MRL][1-3](\.[0-9])?$/,
    'custom': /^.{1,20}$/
  };

  /* Which conditional groups a case needs. Each group names the fields it adds. */
  function conditionalGroups(order) {
    var g = [], ind = order.indication, mat = order.material;
    if (ind === 'crown' || ind === 'bridge' || ind === 'inlay' || ind === 'onlay' || ind === 'veneer') g.push('fixed');
    if (ind === 'bridge') g.push('bridge');
    if (ind === 'implant') g.push('implant');
    if (ind === 'removable') g.push('removable');
    /* Translucent work is the glass-ceramic family and veneers: that is where the
       stump shade, the cement and the characterisation change the result. Zirconia
       is left out on purpose, because a full-contour zirconia crown does not need a
       stump shade and asking for one would train people to fill fields blindly. */
    if (mat === 'lithium_disilicate' || ind === 'veneer') g.push('translucent');
    return g;
  }

  var GROUP_FIELDS = {
    fixed: ['margin', 'thickness', 'contacts', 'occlusion'],
    bridge: ['pontic', 'connector'],
    implant: ['implant_system', 'connection', 'platform', 'scanbody', 'abutment_type', 'retention'],
    removable: ['base', 'clasps', 'mould'],
    translucent: ['stump_shade', 'cement', 'characterisation', 'photos']
  };

  /* A material and an indication can disagree. That is a warning with a reason,
     never a silent pass and never a hard refusal: a dentist may have a good
     reason, and the reason has to travel with the case. */
  var FITS = {
    zirconia: ['crown', 'bridge', 'inlay', 'onlay', 'implant'],
    lithium_disilicate: ['crown', 'inlay', 'onlay', 'veneer', 'bridge'],
    metal_ceramic: ['crown', 'bridge'],
    pmma: ['crown', 'bridge', 'inlay', 'onlay', 'veneer'],
    composite: ['inlay', 'onlay', 'veneer'],
    cobalt_chrome: ['removable', 'bridge'],
    flexible_nylon: ['removable']
  };

  function materialFits(material, indication) {
    var list = FITS[material];
    if (!list) return false;
    return list.indexOf(indication) >= 0;
  }

  /* A pseudonymous case id. It carries nothing about the patient: no initials,
     no date of birth, no practice name. Six characters from the platform's
     random source, falling back to Math.random where that is unavailable. */
  function newCaseId() {
    var alphabet = 'ACDEFGHJKLMNPQRSTUVWXYZ23456789', out = '', buf = null;
    try {
      if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
        buf = new Uint8Array(6);
        crypto.getRandomValues(buf);
      }
    } catch (e) { buf = null; }
    for (var i = 0; i < 6; i++) {
      var n = buf ? buf[i] : Math.floor(Math.random() * 256);
      out += alphabet.charAt(n % alphabet.length);
    }
    return 'DL-' + out;
  }

  function today() {
    var d = new Date();
    return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
  }

  function makeOrder() {
    return {
      id: newCaseId(),
      dentist: '', practice: '', contact: '', attested: false,
      lab: '',
      /* A new draft has NOT been sent. Stamping today's date here made an unsent
         draft read as sent, which is the false sent state the audit found. */
      sent: '', due: '', appointment: '',
      urgency: 'routine',
      indication: 'crown',
      units: [],
      material: 'zirconia', substitution: 'ask_first',
      shade_system: 'vita_classical', shade: '',
      stage: 'final',
      enclosures: [],
      delivery: 'courier', delivery_address: '',
      allergies: '', restrictions: '', notes: '',
      conditional: {},
      versions: []
    };
  }

  function daysBetween(a, b) {
    if (!a || !b) return null;
    var da = Date.parse(a + 'T00:00:00Z'), db = Date.parse(b + 'T00:00:00Z');
    if (isNaN(da) || isNaN(db)) return null;
    return Math.round((db - da) / 86400000);
  }

  function isDate(s) {
    if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
    var at = Date.parse(s + 'T00:00:00Z');
    return Number.isFinite(at) && new Date(at).toISOString().slice(0, 10) === s;
  }

  /* FDI is the stored form: 11-48 permanent, 51-85 primary, second digit 1-8 and
     never 0, and the second digit never 9 (there is no ninth tooth in a quadrant). */
  function validFdi(n) {
    if (!Number.isInteger(n)) return false;
    var q = Math.floor(n / 10), t = n % 10;
    /* Permanent quadrants 1-4 hold eight teeth each (11-48); primary quadrants
       5-8 hold five each (51-85), so 56 or 86 is not a tooth. */
    if (q >= 1 && q <= 4) return t >= 1 && t <= 8;
    if (q >= 5 && q <= 8) return t >= 1 && t <= 5;
    return false;
  }

  /* Validation returns findings, each with a code the interface turns into a
     sentence in the reader's language, and a level. Errors block the copy;
     warnings travel with the case. */
  function validate(order) {
    var f = [];
    function add(level, code, params) { f.push({ level: level, code: code, params: params || {} }); }

    if (!order.attested) add('error', 'need_attestation');
    if (!order.dentist.trim()) add('error', 'need_dentist');
    if (!order.practice.trim()) add('error', 'need_practice');
    if (!order.contact.trim()) add('error', 'need_contact');
    if (!order.lab.trim()) add('error', 'need_lab');

    /* An empty field is missing, not invalid. "The sent date is not a date" about a field
       nobody typed into reads as an accusation, and it was the only line in the list that
       did not say what to do. */
    if (!String(order.sent || '').trim()) add('error', 'need_sent_date');
    else if (!isDate(order.sent)) add('error', 'bad_sent_date');
    if (!isDate(order.due)) add('error', 'need_due_date');
    if (order.appointment && !isDate(order.appointment)) add('error', 'bad_appointment_date');
    /* A date in the past is its own problem, and saying "only 0 days between sent
       and due" about two dates in 2020 describes the wrong one. */
    var now = today();
    if (isDate(order.sent) && order.sent < now) add('error', 'sent_in_past');
    if (isDate(order.due) && order.due < now) add('error', 'due_in_past');
    if (isDate(order.sent) && isDate(order.due)) {
      var lead = daysBetween(order.sent, order.due);
      if (lead < 0) add('error', 'due_before_sent');
      else if (lead < 2 && order.due >= now) add('warn', 'short_lead', { days: lead });
    }
    if (isDate(order.sent) && isDate(order.appointment) && daysBetween(order.sent, order.appointment) < 0) {
      add('error', 'appointment_before_sent');
    }

    if (INDICATIONS.indexOf(order.indication) < 0) add('error', 'bad_indication');
    if (URGENCY.indexOf(order.urgency) < 0) add('error', 'bad_urgency');
    if (STAGES.indexOf(order.stage) < 0) add('error', 'bad_stage');
    if (MATERIALS.indexOf(order.material) < 0) add('error', 'bad_material');
    if (SUBSTITUTION.indexOf(order.substitution) < 0) add('error', 'bad_substitution');
    if (DELIVERY.indexOf(order.delivery) < 0) add('error', 'bad_delivery');

    /* Units: at least one, a real FDI number, a role allowed for the indication,
       and no tooth carrying two roles. A tooth cannot be both an abutment and a
       pontic, so a repeated number is refused rather than merged. */
    if (!order.units.length) add('error', 'need_units');
    var seen = {};
    var allowed = ROLES[order.indication] || [];
    order.units.forEach(function (u, i) {
      if (!validFdi(u.fdi)) add('error', 'bad_fdi', { index: i + 1, fdi: u.fdi });
      if (allowed.indexOf(u.role) < 0) add('error', 'bad_role', { index: i + 1, role: u.role });
      if (seen[u.fdi]) add('error', 'dual_role', { fdi: u.fdi });
      seen[u.fdi] = true;
    });

    /* An implant case with no implant, or a removable case with no base, is the
       same class of mistake as a bridge with no pontic. */
    if (order.indication === 'implant' && order.units.length &&
        !order.units.some(function (u) { return u.role === 'implant'; })) add('error', 'implant_needs_implant');
    if (order.indication === 'removable' && order.units.length &&
        !order.units.some(function (u) { return u.role === 'base'; })) add('error', 'removable_needs_base');
    /* The case at the top of the page and the order have to describe the same work. */
    if (order.case_indication && order.case_indication !== order.indication) {
      add('error', 'indication_mismatch', { a: order.case_indication, b: order.indication });
    }
    if (order.indication === 'bridge') {
      var pontics = order.units.filter(function (u) { return u.role === 'pontic'; }).length;
      var abutments = order.units.filter(function (u) { return u.role === 'abutment'; }).length;
      if (order.units.length && !pontics) add('error', 'bridge_needs_pontic');
      if (order.units.length && abutments < 2) add('error', 'bridge_needs_two_abutments');
    }

    /* The shade is checked against its own system rather than accepted as free
       text: A1 is a VITA classical value and 2M2 is a 3D Master value, and a
       value from the wrong system is a real error at the bench. */
    if (order.shade_system === 'na') {
      if (order.shade) add('warn', 'shade_not_applicable');
    } else {
      var re = SHADES[order.shade_system];
      if (!re) add('error', 'bad_shade_system');
      else if (!order.shade.trim()) add('error', 'need_shade');
      else if (!re.test(order.shade.trim())) add('error', 'bad_shade', { system: order.shade_system });
    }

    /* Material against indication: a warning that has to carry a reason. */
    if (!materialFits(order.material, order.indication)) {
      if (!order.override_reason || !order.override_reason.trim()) add('error', 'need_override_reason', { material: order.material, indication: order.indication });
      else add('warn', 'material_override', { material: order.material, indication: order.indication, reason: order.override_reason });
    }

    /* Provisional material at a final stage is worth saying out loud. */
    if (order.material === 'pmma' && order.stage === 'final') add('warn', 'pmma_final_stage');

    /* The conditional groups the case actually needs must be filled. */
    conditionalGroups(order).forEach(function (g) {
      GROUP_FIELDS[g].forEach(function (k) {
        var v = order.conditional[k];
        if (v == null || String(v).trim() === '') add('error', 'need_conditional', { group: g, field: k });
      });
    });

    if (order.delivery !== 'pickup' && !order.delivery_address.trim()) add('error', 'need_delivery_address');
    if (order.enclosures.indexOf('scan') < 0) add('warn', 'no_scan_enclosed');

    /* Every listed tooth has to be in the case, and every case tooth in a unit. */
    if (order.case_teeth && order.case_teeth.length) {
      var inUnits = {};
      order.units.forEach(function (u) { inUnits[u.fdi] = true; });
      order.case_teeth.forEach(function (t) { if (!inUnits[t]) add('error', 'tooth_without_unit', { fdi: t }); });
      order.units.forEach(function (u) { if (order.case_teeth.indexOf(u.fdi) < 0) add('error', 'unit_not_in_case', { fdi: u.fdi }); });
    }
    return f;
  }

  function errors(findings) { return findings.filter(function (x) { return x.level === 'error'; }); }
  function warnings(findings) { return findings.filter(function (x) { return x.level === 'warn'; }); }
  function canSubmit(order) { return errors(validate(order)).length === 0; }

  /* Amendments. The stored case is never edited in place: a change produces a
     new version with the fields that moved, who moved them and when, so the lab
     can see what changed after they accepted the case. */
  var TRACKED = ['dentist', 'practice', 'contact', 'lab', 'sent', 'due', 'appointment', 'urgency',
    'indication', 'units', 'material', 'substitution', 'shade_system', 'shade', 'stage',
    'enclosures', 'delivery', 'delivery_address', 'allergies', 'restrictions', 'notes', 'conditional'];

  function snap(v) { return JSON.stringify(v === undefined ? null : v); }

  function diff(prev, next) {
    var out = [];
    TRACKED.forEach(function (k) {
      if (snap(prev[k]) !== snap(next[k])) out.push({ field: k, from: prev[k], to: next[k] });
    });
    return out;
  }

  function amend(prev, changes, who, at) {
    var next = JSON.parse(JSON.stringify(prev));
    Object.keys(changes).forEach(function (k) { next[k] = changes[k]; });
    var moved = diff(prev, next);
    next.versions = (prev.versions || []).slice();
    next.versions.push({
      n: next.versions.length + 1,
      at: at || new Date().toISOString(),
      by: who || '',
      changes: moved
    });
    return { order: next, changes: moved };
  }

  return {
    ROLES: ROLES, INDICATIONS: INDICATIONS, URGENCY: URGENCY, STAGES: STAGES,
    MATERIALS: MATERIALS, SUBSTITUTION: SUBSTITUTION, DELIVERY: DELIVERY,
    ENCLOSURES: ENCLOSURES, SHADES: SHADES, GROUP_FIELDS: GROUP_FIELDS,
    PLACEHOLDER_LEGAL: PLACEHOLDER_LEGAL, RETENTION_NOTE: RETENTION_NOTE,
    RETENTION_POLICY_UNDECIDED: RETENTION_POLICY_UNDECIDED,
    makeOrder: makeOrder, validate: validate, errors: errors, warnings: warnings,
    canSubmit: canSubmit, conditionalGroups: conditionalGroups, materialFits: materialFits,
    today: today,
    validFdi: validFdi, newCaseId: newCaseId, daysBetween: daysBetween, isDate: isDate,
    diff: diff, amend: amend
  };
});
