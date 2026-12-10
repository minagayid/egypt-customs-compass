import test from "node:test";
import assert from "node:assert/strict";
import "../site/intake.js";

const { analyze } = globalThis.CustomsIntake;
const tariffs = [
  { code: "847130", label: "أجهزة حاسوب محمولة", kind: "demo" },
  { code: "854143", label: "ألواح خلايا شمسية", kind: "demo" },
  { code: "481910", label: "عبوات من ورق مقوّى", kind: "historical" },
];

test("extracts independently supplied Arabic details and suggests a unique demo code", () => {
  const result = analyze("استيراد جهاز حاسوب محمول، المنشأ: ألمانيا، الكمية: ٢٠، قيمة الفاتورة: ٢٠٬٠٠٠٫٥٠ ج.م.، الشحن: ۵۰۰، التأمين: ٠", tariffs);
  assert.deepEqual(result.fields, {
    product: "جهاز حاسوب محمول", direction: "import", origin: "ألمانيا", quantity: "20",
    value: "20000.50", freight: "500", insurance: "0", code: "847130",
  });
  assert.deepEqual(result.classification, { code: "847130", label: "أجهزة حاسوب محمولة", source: "suggested" });
});

test("keeps URL and image-only intake as references without inferring from their names", () => {
  const linked = analyze("https://example.com/laptop", tariffs);
  assert.deepEqual(linked.fields, { reference: "https://example.com/laptop" });
  assert.equal(linked.kind, "link");
  assert.equal(linked.classification, null);
  const image = analyze("", tariffs, true);
  assert.equal(image.kind, "image");
  assert.deepEqual(image.fields, {});
  assert.equal(image.classification, null);
  assert.deepEqual(analyze("http://example.com/laptop", tariffs).issues, ["invalid_link"]);
  assert.deepEqual(analyze("www.example.com", tariffs).fields, {});
});

test("preserves clearly supplied tariff codes and leaves ambiguous or historical matches for review", () => {
  const supplied = analyze("لابتوب، البند: ٨٥٤١.٤٣", tariffs);
  assert.equal(supplied.fields.code, "854143");
  assert.equal(supplied.classification.source, "provided");
  assert.equal(analyze("لابتوب وألواح شمسية", tariffs).classification, null);
  assert.equal(analyze("عبوات من ورق مقوّى", tariffs).classification, null);
  assert.equal(analyze("لابتوب", [tariffs[0], tariffs[0]]).classification, null);
});

test("leaves foreign-currency and ambiguous amounts for the trader to confirm", () => {
  const result = analyze("لابتوب، قيمة الفاتورة: ٥٠٠ USD، الشحن: 1,00", tariffs);
  assert.equal(result.fields.value, undefined);
  assert.equal(result.fields.freight, undefined);
  assert.equal(result.fields.origin, undefined);
});
