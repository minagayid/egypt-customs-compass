// What each row on the hospital list actually is.
//
// The list sat under a heading that says "nearest emergency department" and mixed
// in a pharmacy 5.5 km away, an oncology centre, and an entry whose whole name was
// "38". The caveat underneath said the map is not a hospital directory, but a
// person in an emergency does not read caveats, and the pharmacy was further away
// than the nearest hospital. So each facility is classified before it reaches the
// page, the things that are not places to be treated are kept out of the main list,
// and every row that stays says what it is.

const PATTERNS = {
  // A pharmacy is the dangerous one: it is a real place, close by, and it cannot
  // treat an emergency.
  pharmacy: /(pharm|chemist|drug ?store|صيدل|صيدلي|اقراص|أقراص)/i,
  laboratory: /(معمل|مختبر|laborator|\blab\b|تحاليل)/i,
  oncology: /(أورام|اورام|onco|cancer|tumou?r|سرطان)/i,
  clinic: /(عياد|clinic|polyclinic|مركز طب|مركز صح|medical cent|health cent|وحدة صح)/i,
  hospital: /(مستشف|hospital|مستوصف|طوارئ|emergency|تخصصي|تخصصى|معهد|institute)/i,
};

// A name that is only digits, or only punctuation, tells a person nothing and
// takes a row from something that would.
export function usableName(name) {
  const text = String(name == null ? '' : name).replace(/\s+/g, ' ').trim();
  if (text.length < 2) return '';
  if (!/[\p{L}]/u.test(text)) return '';
  return text.slice(0, 120);
}

export function classifyFacility(element) {
  const tags = (element && element.tags) || {};
  const name = usableName(tags.name || tags['name:en'] || tags['name:ar'] || '');
  const amenity = String(tags.amenity || '').toLowerCase();
  const healthcare = String(tags.healthcare || '').toLowerCase();
  const emergency = String(tags.emergency || '').toLowerCase() === 'yes';

  if (!name) return { kind: 'unnamed', name: '', emergency, keep: false };

  // The tag decides when it is specific, and the name decides when the tag is
  // generic: pharmacies tagged amenity=hospital are common in Cairo, and a
  // dermatology clinic tagged amenity=hospital opened this list once.
  let kind = 'unknown';
  if (amenity === 'pharmacy' || healthcare === 'pharmacy' || PATTERNS.pharmacy.test(name)) kind = 'pharmacy';
  else if (amenity === 'laboratory' || healthcare === 'laboratory' || PATTERNS.laboratory.test(name)) kind = 'laboratory';
  else if (PATTERNS.oncology.test(name)) kind = 'oncology';
  else if (amenity === 'clinic' || healthcare === 'clinic' || PATTERNS.clinic.test(name)) kind = 'clinic';
  else if (amenity === 'hospital' || healthcare === 'hospital' || PATTERNS.hospital.test(name)) kind = 'hospital';

  // A pharmacy or a lab is not somewhere to be treated, so it is not in the main
  // list at all; it is counted in a line under it instead of silently dropped.
  const keep = kind !== 'pharmacy' && kind !== 'laboratory';
  return { kind, name, emergency, keep };
}

// Hospitals first, then the places that may be one, then clinics; within each, the
// nearest first. An emergency-capable facility leads its group.
export function rankFacilities(rows) {
  const weight = { hospital: 0, oncology: 0, unknown: 1, clinic: 2 };
  return [...rows].sort((a, b) => {
    const group = (weight[a.kind] == null ? 1 : weight[a.kind]) - (weight[b.kind] == null ? 1 : weight[b.kind]);
    if (group) return group;
    if (Boolean(b.emergency) !== Boolean(a.emergency)) return b.emergency ? 1 : -1;
    return a.km - b.km;
  });
}
