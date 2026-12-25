// Which medicines this tool is allowed to name to a patient.
//
// The rule, from Mina: a medicine may reach the person only when it is over the counter and that can
// be verified. Anything else is held for a reviewing doctor. So the list below is not a convenience
// or a cache: it is the whole of the permission. A medicine that is not on it does not appear, and
// the case goes to review instead.
//
// The list is deliberately empty in this first version, and that is the honest state rather than a
// placeholder. The Egyptian Drug Authority publishes registered products, but its public search is
// behind a security-code challenge and cannot be read at scale, and the registration record does not
// by itself say whether a product is sold over the counter. An entry is added only when somebody has
// read the source and can point at it. Until then every medicine is withheld, which is the failure
// that costs nobody a prescription they should not have had.
//
// The FDA label is corroboration only, never the authority: a product can be over the counter in the
// United States and prescription-only here, and this tool answers for Egypt.
//
// Over the counter means sold without a prescription, and nothing else. A medicine a pharmacist
// keeps behind the counter is exactly the case where their judgement is required, so it is not on
// this list and the case goes to review. The page must not read as though the two were the same
// thing: "ask a pharmacist" is advice to a person, not a substitute for this list.
//
// Shape of an entry, for whoever adds the first one:
//   { generic: 'paracetamol', brand: ['Panadol'], form: 'tablet', strength: '500 mg',
//     basis: 'otc', source: 'EDA registration <number>', read_at: 'YYYY-MM-DD', url: '<where>' }
//
// basis is the only thing that can make an entry count: 'otc' when the source says the product is
// sold without a prescription. Any other basis ('behind_counter', 'prescription', 'unclear') is
// listed for the reader and still withheld, so a well-meant addition cannot widen the gate by
// accident.
export const OTC_SOURCE = {
  authority: 'Egyptian Drug Authority (EDA)',
  url: 'https://eservices.edaegypt.gov.eg/EDASearch/SearchRegDrugs.aspx',
  read_at: '2026-12-25',
  partial: true,
  note: 'The public EDA search is behind a security-code challenge, and a registration record does not '
    + 'state over-the-counter status on its own. Nothing has been added to the list yet, so nothing is '
    + 'released. This is the first version and it is meant to withhold.',
};

export const OTC_ENTRIES = [];

const clean = (value) => String(value == null ? '' : value)
  .toLowerCase()
  .replace(/[^\p{L}\p{N}]+/gu, ' ')
  .trim();

/**
 * Whether a medicine may be named. Only an entry in the list can say yes; everything else, including
 * a name that looks ordinary, comes back unknown and is withheld by the caller.
 */
export function otcStatus(name) {
  const wanted = clean(name);
  if (!wanted) return { status: 'unknown', entry: null, reason: 'no_name' };
  for (const entry of OTC_ENTRIES) {
    const names = [entry.generic, ...(Array.isArray(entry.brand) ? entry.brand : [])]
      .map(clean)
      .filter(Boolean);
    if (!names.includes(wanted)) continue;
    // A listed medicine is only released when its basis is over the counter. Everything else keeps
    // the entry for the reader and withholds the medicine.
    if (entry.basis === 'otc') return { status: 'otc', entry, reason: 'listed' };
    return { status: 'unknown', entry, reason: 'basis_' + String(entry.basis || 'missing') };
  }
  return { status: 'unknown', entry: null, reason: 'not_listed' };
}
