export const FIXTURES = Object.freeze({
  demo_widget: {
    code: "DEMO-0001", description: "Widget fixture (not a real HS classification)",
    dutyBps: 1000, vatBps: 1400, source: "Illustrative-only assumptions; not an Egyptian tariff ruling",
    reference: "https://www.customs.gov.eg/Services/Tarif", complete: true,
  },
  unsupported: { code: "", description: "Unclassified item", complete: false },
});

const toMinor = (value) => {
  if (!['number','string'].includes(typeof value)) return null;
  const normalized = String(value).trim().replace(/[٠-٩]/g, m => '٠١٢٣٤٥٦٧٨٩'.indexOf(m)).replace('٫','.');
  if (!/^\d{1,10}(?:\.\d{1,2})?$/.test(normalized)) return null;
  const [whole, decimals = ''] = normalized.split('.');
  const minor = Number(whole) * 100 + Number(decimals.padEnd(2,'0'));
  return minor <= 100_000_000_000 ? minor : null;
};
const fromMinor = (n) => Number((n / 100).toFixed(2));
const rate = (baseMinor, bps) => Math.round((baseMinor * bps) / 10_000);

export function safeUrl(input) {
  if (!input) return { value: "", valid: true };
  try {
    const u = new URL(String(input));
    if (u.protocol !== "https:" || !u.hostname || u.username || u.password) return { value: "", valid: false };
    return { value: u.href, valid: true };
  } catch { return { value: "", valid: false }; }
}

/** Estimate only the named synthetic fixture. Never infer a commodity classification. */
export function estimate({ fixture = "unsupported", item = "", goods, freight, insurance, reference = "" }) {
  const f = FIXTURES[fixture];
  const link = safeUrl(reference);
  if (!f || !f.complete || !String(item ?? '').trim() || !link.valid) return { status: "manual_review", reason: !link.valid ? "invalid_reference" : "unsupported_or_incomplete", reference: link.value };
  const goodsMinor = toMinor(goods), freightMinor = toMinor(freight), insuranceMinor = toMinor(insurance);
  if ([goodsMinor, freightMinor, insuranceMinor].some(v => v === null)) return { status: "manual_review", reason: "invalid_amount" };
  const customsValueMinor = goodsMinor + freightMinor + insuranceMinor;
  const dutyMinor = rate(customsValueMinor, f.dutyBps);
  const vatBaseMinor = customsValueMinor + dutyMinor;
  const vatMinor = rate(vatBaseMinor, f.vatBps);
  const chargesMinor = dutyMinor + vatMinor;
  return {
    status: "illustrative_only", item: String(item).trim(), fixture: f.code,
    amountsEGP: { goods: fromMinor(goodsMinor), freight: fromMinor(freightMinor), insurance: fromMinor(insuranceMinor), customsValue: fromMinor(customsValueMinor), duty: fromMinor(dutyMinor), vatBase: fromMinor(vatBaseMinor), vat: fromMinor(vatMinor), charges: fromMinor(chargesMinor), landed: fromMinor(customsValueMinor + chargesMinor) },
    assumptions: { dutyBps: f.dutyBps, vatBps: f.vatBps, rounding: "nearest piastre per tax line", rateBasis: "synthetic sample only" },
    source: f.source, tariffSourceUrl: f.reference, reference: link.value,
  };
}

export function createQueueEntry(input) {
  const result = estimate(input);
  return { id: input.id || `DEMO-${Date.now()}`, item: String(input.item || "Unspecified").slice(0, 120), result, state: "pending", history: [{ state: "pending", at: new Date().toISOString(), note: "Synthetic demo request" }] };
}

export function transition(entry, action, note = "") {
  if (!entry || entry.state !== "pending" || !["approve", "flag"].includes(action)) return { ok: false, reason: "invalid_transition" };
  if (action === "flag" && !String(note).trim()) return { ok: false, reason: "reason_required" };
  const state = action === "approve" ? "reviewed_demo" : "flagged_demo";
  return { ok: true, entry: { ...entry, state, history: [...entry.history, { state, at: new Date().toISOString(), note: String(note).trim().slice(0, 240) }] } };
}

export function mockPay(entry) {
  if (!entry || entry.state !== 'reviewed_demo' || entry.result?.status !== 'illustrative_only') {
    return { ok: false, reason: 'mock_payment_unavailable' };
  }
  if (entry.mockReceipt) return { ok: true, entry, alreadyRecorded: true };
  const mockReceipt = { id: `SIM-${entry.id}`, amountEGP: entry.result.amountsEGP.charges, noFundsMoved: true };
  return { ok: true, entry: { ...entry, mockReceipt, history: [...entry.history,
    { state: 'mock_receipt', at: new Date().toISOString(), note: 'No funds moved' }] } };
}

export function aggregate(rows) {
  const imports = rows.filter(r => r.flow === "import");
  const exports = rows.filter(r => r.flow === "export");
  const sum = rs => Number(rs.reduce((a, r) => a + (Number(r.valueEGP) || 0), 0).toFixed(2));
  return { label: "SYNTHETIC DEMO ONLY", importCount: imports.length, exportCount: exports.length, importValueEGP: sum(imports), exportValueEGP: sum(exports) };
}

export function scenario(rows, percentDelta) {
  const pct = Number(percentDelta);
  if (!Number.isFinite(pct) || Math.abs(pct) > 100) throw new RangeError("Scenario change must be between -100% and 100%.");
  const base = aggregate(rows);
  return { ...base, changePct: pct, importValueAfterEGP: Number((base.importValueEGP * (1 + pct / 100)).toFixed(2)), note: "Mechanical what-if only; not a forecast or policy recommendation." };
}

export const DEMO_ROWS = Object.freeze([
  { flow: "import", category: "Synthetic machinery cohort A", valueEGP: 100000 },
  { flow: "import", category: "Synthetic consumer cohort B", valueEGP: 50000 },
  { flow: "export", category: "Synthetic food cohort C", valueEGP: 80000 },
]);
