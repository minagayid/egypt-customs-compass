import test from "node:test";
import assert from "node:assert/strict";
import "../site/duty-reference.js";
const { rows, quote } = globalThis.CustomsDutyReference;
const ordinary = { code: "0901210000", ordinaryImport: true, customsValue: "251.45" };
test("published import-duty illustration uses exact code and rounds once in piastres", () => {
  assert.equal(quote(ordinary).dutyEGP, 25.15);
  assert.equal(quote({ ...ordinary, customsValue: "٢٥١٫٤٥" }).dutyEGP, 25.15);
  assert.equal(quote({ ...ordinary, code: "0901110000" }).dutyEGP, 0);
  for (const row of rows) {
    const observed = quote({ ...ordinary, code: row.code, customsValue: 100 });
    assert.equal(observed.dutyEGP, row.ratePercent);
    assert.ok(row.sourceUrl.startsWith("https://customs.gov.eg/Services/Tarif?"));
    assert.ok(row.gazetteUrl.includes("#page="));
    assert.match(row.responseSha256, /^[a-f0-9]{64}$/);
  }
});
test("special or unconfirmed regimes, prefixes, and invalid values require review", () => {
  for (const change of [{ordinaryImport: false}, {ordinaryImport: undefined}, {code:"090121"},
    {customsValue: null}, {customsValue: 0}, {customsValue: -1}, {customsValue:"49.001"},
    {customsValue:"1e5"}, {customsValue:"1234567890123"}]) {
    assert.equal(quote({...ordinary, ...change}).status, "review");
  }
});
