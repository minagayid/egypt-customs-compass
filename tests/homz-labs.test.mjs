import test from "node:test";
import assert from "node:assert/strict";
import { validateLabs, interpretLabs, timingSafeEqualHex } from "../functions/api/homz/_lib.mjs";

const intake = { age: "18-64", sex: "m" };
const read = (name, value, unit) => interpretLabs(validateLabs([{ name, value, unit }]), intake).rows[0];

// The substring aliases k and na put the wrong test on the wrong interval:
// alkaline phosphatase came back as potassium 120, flagged critical, with a
// source printed beside it.
test("a name is never matched by a letter inside it", () => {
  for (const name of ["Alkaline phosphatase", "Creatine kinase", "Vitamin K"]) {
    const row = read(name, "120", "U/L");
    assert.equal(row.key, null, name + " resolved to " + row.key);
    assert.equal(row.flag, "unknown");
    assert.equal(row.note, "not-in-table");
  }
});

test("the tests that did resolve still resolve", () => {
  const expected = {
    HbA1c: "hba1c", CRP: "crp", WBC: "wbc", ALT: "alt",
    Platelets: "platelets", Creatinine: "creatinine", Sodium: "sodium", Potassium: "potassium",
  };
  for (const [name, key] of Object.entries(expected)) {
    const row = read(name, "5", "%");
    assert.equal(row.key, key, name + " did not resolve");
  }
});

test("hemoglobin 9.1 is still read as low", () => {
  const row = read("Hemoglobin", "9.1", "g/dL");
  assert.equal(row.key, "hemoglobin");
  assert.equal(row.flag, "low");
  assert.equal(row.value_usual, 9.1);
});

test("a decimal comma and a thousands separator are read differently", () => {
  assert.equal(validateLabs([{ name: "Hemoglobin", value: "9,1", unit: "g/dL" }])[0].value, 9.1);
  assert.equal(validateLabs([{ name: "Platelets", value: "1,200", unit: "10^9/L" }])[0].value, 1200);
  assert.equal(validateLabs([{ name: "Platelets", value: "1,234,567", unit: "10^9/L" }])[0].value, 1234567);
});

test("a number it cannot read is refused, not coerced", () => {
  assert.throws(() => validateLabs([{ name: "Hemoglobin", value: "1,2,3", unit: "g/dL" }]), /is not a number/);
  assert.throws(() => validateLabs([{ name: "Hemoglobin", value: "9.1.2", unit: "g/dL" }]), /is not a number/);
  assert.throws(() => validateLabs([{ name: "Hemoglobin", value: "nine", unit: "g/dL" }]), /is not a number/);
  // ٩٫١ is nine point one, not an unreadable number: it is read below.
});

test("the case token comparison does not short-circuit on the first difference", () => {
  assert.equal(timingSafeEqualHex("abcd", "abcd"), true);
  assert.equal(timingSafeEqualHex("abcd", "abce"), false);
  assert.equal(timingSafeEqualHex("abcd", "abcde"), false);
  assert.equal(timingSafeEqualHex("", ""), true);
});

/* --------------------------------------------------------------------------
   Ported from the proposed module on purpose, and kept from the deployed one on
   purpose. The four ported behaviours are the report's own interval, Arabic-Indic
   digits, the report's H/L marker and a wider unit vocabulary. The three kept
   behaviours are the number parsing (a thousands separator is never a decimal
   point), whole-word name matching, and a row the table does not hold staying
   visible as not-in-table instead of disappearing.
   -------------------------------------------------------------------------- */

test("ported: Arabic-Indic digits are read, not refused", () => {
  assert.equal(validateLabs([{ name: "Hemoglobin", value: "٩٫١", unit: "g/dL" }])[0].value, 9.1);
  assert.equal(validateLabs([{ name: "Platelets", value: "١٬٢٠٠", unit: "10^9/L" }])[0].value, 1200);
  assert.equal(validateLabs([{ name: "Hemoglobin", value: "٤٠٠", unit: "g/L" }])[0].value, 400);
  const row = read("Hemoglobin", "٤٠٠", "g/L");
  assert.equal(row.key, "hemoglobin");
  assert.equal(row.value_usual, 40);
  assert.equal(row.flag, "high");
});

test("ported: a unit is recognised by any of its spellings", () => {
  for (const unit of ["k/uL", "x10^9/L", "1000/uL"]) {
    const row = read("Platelets", "250", unit);
    assert.equal(row.flag, "normal", unit + " was not read");
    assert.equal(row.value_usual, 250);
  }
  assert.equal(read("TSH", "2.1", "uIU/mL").flag, "normal");
  assert.equal(read("ALT", "30", "IU/L").flag, "normal");
  const unknown = read("Platelets", "250", "furlongs");
  assert.equal(unknown.flag, "unknown");
  assert.match(unknown.note, /unit-not-recognised/);
});

test("ported: the report's own interval wins over the table's", () => {
  const rows = validateLabs([{ name: "Hemoglobin", value: "9.1", unit: "g/dL", ref_low: "10.5", ref_high: "14.0" }]);
  assert.equal(rows[0].refLow, 10.5);
  const row = interpretLabs(rows, intake).rows[0];
  assert.equal(row.low, 10.5);
  assert.equal(row.high, 14.0);
  assert.equal(row.flag, "low");
  assert.match(row.note, /report-range/);
  const printed = interpretLabs(validateLabs([{ name: "Hemoglobin", value: "12.0", unit: "g/dL", ref_low: "12.5", ref_high: "16.0" }]), intake).rows[0];
  assert.equal(printed.flag, "low");
  assert.equal(validateLabs([{ name: "Hemoglobin", value: "9.1", unit: "g/dL", ref_low: "14", ref_high: "10" }])[0].refLow, undefined);
});

test("ported: the report's H or L is shown when it disagrees, and never overrides the arithmetic", () => {
  const disagree = interpretLabs(validateLabs([{ name: "Hemoglobin", value: "14.0", unit: "g/dL", marker: "L" }]), intake).rows[0];
  assert.equal(disagree.flag, "normal");
  assert.match(disagree.note, /report-marks-low/);
  const agree = interpretLabs(validateLabs([{ name: "Hemoglobin", value: "9.1", unit: "g/dL", marker: "H" }]), intake).rows[0];
  assert.equal(agree.flag, "low");
  assert.match(agree.note, /report-marks-high/);
  const unknown = interpretLabs(validateLabs([{ name: "Alkaline phosphatase", value: "90", unit: "U/L", marker: "H" }]), intake).rows[0];
  assert.equal(unknown.note, "not-in-table");
});

test("kept: a thousands separator is never read as a decimal point", () => {
  assert.equal(validateLabs([{ name: "Glucose", value: "1,200", unit: "mg/dL" }])[0].value, 1200);
  assert.equal(read("Glucose", "1,200", "mg/dL").flag, "unknown");
  assert.equal(read("Fasting glucose", "1,200", "mg/dL").flag, "high");
  assert.equal(validateLabs([{ name: "Hemoglobin", value: "9,1", unit: "g/dL" }])[0].value, 9.1);
});

test("kept: a name is matched by whole words only", () => {
  for (const name of ["Alkaline phosphatase", "Creatine kinase", "Vitamin K"]) {
    assert.equal(read(name, "5", "U/L").key, null, name);
  }
  // This line used to read "hemoglobin", and that expectation was the defect: it is the P0 that
  // read a normal 5.6% HbA1c as 5.6 g/dL of haemoglobin. The whole name is the name, and it
  // reaches the HbA1c row or nothing.
  assert.equal(read("Hemoglobin A1c", "5.6", "%").key, "hba1c");
});

test("kept: a name the table does not hold stays visible as not-in-table", () => {
  const row = read("Alkaline phosphatase", "90", "U/L");
  assert.equal(row.key, null);
  assert.equal(row.flag, "unknown");
  assert.equal(row.note, "not-in-table");
  assert.equal(row.value, 90);
});
