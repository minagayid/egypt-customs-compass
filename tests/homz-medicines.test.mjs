import test from "node:test";
import assert from "node:assert/strict";
import { splitMedicines, validateIntake, lookupMedicines } from "../functions/api/homz/_lib.mjs";

// The exact line that split as one medicine in the QA pass.
const LINE = "ibuprofen 400 mg, warfarin 5 mg daily";

test("splits a medicine list typed on one line", () => {
  assert.deepEqual(splitMedicines(LINE), ["ibuprofen 400 mg", "warfarin 5 mg daily"]);
});

test("keeps a dose comma with its medicine", () => {
  assert.deepEqual(splitMedicines("metformin 1,000 mg twice a day"), ["metformin 1,000 mg twice a day"]);
  assert.deepEqual(splitMedicines("aspirin 75 mg; atorvastatin 20 mg"), ["aspirin 75 mg", "atorvastatin 20 mg"]);
  assert.deepEqual(splitMedicines("one\n\ntwo\nthree", 2), ["one", "two"]);
});

test("intake keeps both medicines from one line", () => {
  const intake = validateIntake({ age: "18-64", sex: "f", main: "headache", duration: "d3", severity: 4, meds: LINE });
  assert.deepEqual(intake.meds, ["ibuprofen 400 mg", "warfarin 5 mg daily"]);
});

const realFetch = globalThis.fetch;
test.after(() => { globalThis.fetch = realFetch; });

// Every name in `known` resolves through RxNav; the product label of each names
// the other medicine.
function stubFetch(known, labelText) {
  const urls = [];
  globalThis.fetch = async (url) => {
    const u = String(url);
    urls.push(u);
    if (u.includes("rxnav.nlm.nih.gov")) {
      const term = decodeURIComponent((u.match(/term=([^&]+)/) || [])[1] || "");
      const hit = known[term];
      const body = hit
        ? { approximateGroup: { candidate: [{ rxcui: hit.rxcui, name: hit.name }] } }
        : { approximateGroup: {} };
      return { ok: true, status: 200, json: async () => body };
    }
    return { ok: true, status: 200, json: async () => ({ results: [{ drug_interactions: [labelText] }] }) };
  };
  return urls;
}

const BOTH = { ibuprofen: { rxcui: "5640", name: "ibuprofen" }, warfarin: { rxcui: "11289", name: "warfarin" } };
const LABEL = "Concomitant use with warfarin and ibuprofen may increase bleeding risk.";

test("two medicines on one line are resolved and compared", async () => {
  stubFetch(BOTH, LABEL);
  const result = await lookupMedicines(splitMedicines(LINE));
  assert.equal(result.rows.length, 2);
  assert.deepEqual(result.rows.map((r) => r.status), ["matched", "matched"]);
  assert.equal(result.check.ran, true);
  assert.equal(result.check.recognised, 2);
  assert.ok(result.interactions.length >= 1);
  assert.ok(result.interactions.some((i) => i.pair.includes("ibuprofen") && i.pair.includes("warfarin")));
});

test("one medicine says the check did not run instead of reporting a skip", async () => {
  stubFetch(BOTH, LABEL);
  const result = await lookupMedicines(["ibuprofen 400 mg"]);
  assert.equal(result.rows.length, 1);
  assert.equal(result.check.ran, false);
  assert.equal(result.check.reason, "one-medicine");
  assert.equal(result.interactions.length, 0);
  const step = result.steps.find((s) => s.step === "fda-interactions");
  assert.equal(step.detail, "not-run-two-recognised-medicines-needed");
  assert.notEqual(step.detail, "skipped-fewer-than-two");
});

test("names the medicine it could not recognise", async () => {
  stubFetch({ ibuprofen: BOTH.ibuprofen }, LABEL);
  const result = await lookupMedicines(["ibuprofen 400 mg", "warfarin 5 mg daily"]);
  assert.equal(result.check.ran, false);
  assert.equal(result.check.reason, "not-enough-recognised");
  assert.deepEqual(result.check.unresolved, ["warfarin 5 mg daily"]);
});
