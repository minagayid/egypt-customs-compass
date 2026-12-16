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
  assert.throws(() => validateLabs([{ name: "Hemoglobin", value: "٩٫١", unit: "g/dL" }]), /is not a number/);
  assert.throws(() => validateLabs([{ name: "Hemoglobin", value: "nine", unit: "g/dL" }]), /is not a number/);
});

test("the case token comparison does not short-circuit on the first difference", () => {
  assert.equal(timingSafeEqualHex("abcd", "abcd"), true);
  assert.equal(timingSafeEqualHex("abcd", "abce"), false);
  assert.equal(timingSafeEqualHex("abcd", "abcde"), false);
  assert.equal(timingSafeEqualHex("", ""), true);
});
