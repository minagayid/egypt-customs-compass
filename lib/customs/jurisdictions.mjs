// A second country, and the rule that keeps it honest.
//
// Egypt is priced from the schedule alone: every component is a row the
// authority printed. Australia is not like that. Its duty is on the line, but
// its GST and its import processing charge come from statutes and a fees
// determination, not from the tariff. So each component here carries its own
// source, its own effective date and its own status, and the total is computed
// only when every component that can apply to the line is known.
//
// A total that is wrong for most readers is worse than no total, which is why
// the United States and the European Union stay rate-only: no national
// consumption tax in one, twenty-seven VAT rates in the other. Australia has one
// national GST at a flat rate, so a landed cost there is defensible.

export const AU_SOURCES = {
  valuation: {
    citation: 'Australian Border Force, Customs Duty Calculation Routines (read 28 December 2026)',
    url: 'https://www.abf.gov.au/sdg-subsite/Pages/Customs-Duty-Calculation-Routines.aspx',
  },
  gst: {
    name_en: 'Goods and services tax',
    rate_bps: 1000,
    citation: 'A New Tax System (Goods and Services Tax) Act 1999, s 9-70; Australian Taxation Office, "How GST works" (last updated 14 September 2026)',
    effective_from: '2000-07-01',
    status: 'in force',
    base: 'au-taxable-importation',
    base_note: 'Standard taxable importation: customs value at place of export plus separate overseas transport and insurance plus duty, plus WET where applicable (WET not computed here)',
    url: 'https://www.abf.gov.au/importing-exporting-and-manufacturing/importing/cost-of-importing-goods/GST-and-other-taxes',
    base_source: 'Australian Border Force, "Value Of Taxable Importation" (page last updated 9 October 2026)',
  },
  ipc: {
    name_en: 'Import processing charge',
    citation: 'Australian Border Force, "Import Processing Charge" (charges table read 21 December 2026)',
    effective_from: '2026-07-01',
    status: 'in force',
    basis: 'fixed charge by consignment customs value, standard electronic N10 lodgement only',
    url: 'https://www.abf.gov.au/importing-exporting-and-manufacturing/importing/cost-of-importing-goods/charges/import-processing-charge',
  },
  biosecurity: {
    citation: 'Australian Border Force, Import Processing Charges and Biosecurity Cost Recovery Charges (updated 20 October 2026)',
    url: 'https://www.abf.gov.au/importing-exporting-and-manufacturing/importing/cost-of-importing-goods/charges/import-processing-charge',
    air_amount: 48,
    sea_amount: 71,
  },
  low_value: {
    citation: 'Australian Border Force, Import Declarations and GST on low value goods (read 28 December 2026)',
    url: 'https://www.abf.gov.au/importing-exporting-and-manufacturing/importing/cost-of-importing-goods/gst-and-other-taxes/gst-on-low-value-goods',
  },
  wet: {
    name_en: 'Wine equalisation tax',
    rate_bps: 2900,
    citation: 'Wine Equalisation Tax Act 1999; Australian Taxation Office, "Wine equalisation tax: how much to pay" (last updated 19 March 2025)',
    effective_from: '2000-07-01',
    status: 'in force',
  },
  lct: {
    name_en: 'Luxury car tax',
    rate_bps: 3300,
    citation: 'A New Tax System (Luxury Car Tax) Act 1999',
    effective_from: '2000-07-01',
    status: 'in force',
  },
};

/* The IPC bands, as the Border Force prints them: electronic lodgement, and a
   consignment at or below A$1,000 is not charged one. */
export function ipcFor(consignmentValue) {
  const v = Number(consignmentValue);
  if (!Number.isFinite(v) || v <= 0) return null;
  if (v <= 1000) return { amount: 0, band: 'A$1,000 or less', source: AU_SOURCES.ipc.citation };
  if (v < 10000) return { amount: 50, band: 'over A$1,000 and under A$10,000', source: AU_SOURCES.ipc.citation };
  return { amount: 152, band: 'A$10,000 or more', source: AU_SOURCES.ipc.citation };
}

/* A line can carry a tax the tariff does not print. Wine and cars are the two
   cases where that is knowable from the line itself, so the answer says so and
   does not compute a total it would be guessing at. */
export function taxesTheLineCannotRuleOut(code) {
  const c = String(code || '').replace(/[^0-9]/g, '');
  const out = [];
  if (/^2204|^2205/.test(c)) out.push({ tax: 'wet', why: 'wine is subject to wine equalisation tax at 29% of its taxable value, and whether this line is wine depends on what is in the bottle' });
  if (/^8703/.test(c)) out.push({ tax: 'lct', why: 'passenger cars can carry luxury car tax, and whether one does depends on its fuel use and price against a threshold that changes' });
  return out;
}

/* The components for one Australian line, in the order the money is worked out:
   duty first, then the GST that is charged on the value plus that duty, then the
   charge that is a flat fee. Nothing is invented: each entry names the source it
   came from and the date that source was read. */
export function auComponents(line, { consignmentValue = 0 } = {}) {
  const comps = [];
  const duty = (line?.components || []).find((c) => c.component === 'duty') || line?.duty || null;
  if (duty) {
    comps.push({
      component: 'duty',
      rate_bps: duty.rate_bps ?? null,
      raw: duty.raw ?? duty.raw_rate_text ?? null,
      method: duty.method || 'ad_valorem',
      legal_citation: duty.legal_citation || line?.citation || null,
      effective_from: duty.effective_from || line?.effective_from || null,
      source_note: 'Customs Tariff Act 1995, Schedule 3, as published for this line; duty base assumes the supplied invoice is the adjusted customs value at place of export',
    });
  }
  const uncertain = taxesTheLineCannotRuleOut(line?.code);
  comps.push({
    component: 'vat',
    rate_bps: AU_SOURCES.gst.rate_bps,
    raw: '10%',
    method: 'ad_valorem',
    base: AU_SOURCES.gst.base,
    legal_citation: AU_SOURCES.gst.citation,
    effective_from: AU_SOURCES.gst.effective_from,
    source_note: AU_SOURCES.gst.base_note,
  });
  const ipc = ipcFor(consignmentValue);
  if (ipc) {
    comps.push({
      component: 'fixed_charge',
      amount_minor: Math.round(ipc.amount * 100),
      currency: 'AUD',
      method: 'fixed',
      legal_citation: AU_SOURCES.ipc.citation,
      effective_from: AU_SOURCES.ipc.effective_from,
      source_note: `consignment ${ipc.band}, electronic lodgement`,
    });
  }
  return { components: comps, uncertain };
}
