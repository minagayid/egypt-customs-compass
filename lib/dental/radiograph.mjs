// Measuring on a radiograph, in the browser.
//
// A radiograph has no scale in it. The only honest way to get millimetres out of
// one without a segmented image is to say what a known length on the film is,
// then measure against it. That is what this module does: it turns two clicked
// points plus a known distance into millimetres, and compares a measurement with
// the published figure the library already holds for a tooth.
//
// It finds nothing and claims nothing: no tooth is detected, no root is traced,
// and a reading is a measurement a person placed by hand, not a diagnosis.

/* Pixels between two clicked points. Points are {x, y} in the image's own
   pixels, which is what the canvas gives back after scaling. */
export function distancePx(a, b) {
  const ax = a && Number(a.x), ay = a && Number(a.y);
  const bx = b && Number(b.x), by = b && Number(b.y);
  if (![ax, ay, bx, by].every(Number.isFinite)) return null;
  const d = Math.hypot(bx - ax, by - ay);
  return Number.isFinite(d) ? d : null;
}

/* The scale from a calibration: the pixel distance of something whose real
   length the person typed in. A zero-length calibration is refused rather than
   turned into an infinite scale. */
export function scaleFrom(a, b, knownMm) {
  const px = distancePx(a, b);
  const mm = Number(knownMm);
  if (!px || px < 1) return null;
  if (!Number.isFinite(mm) || mm <= 0) return null;
  return { px, mm, mmPerPx: mm / px, pxPerMm: px / mm };
}

export function measureMm(a, b, scale) {
  const px = distancePx(a, b);
  if (!px || !scale || !(scale.mmPerPx > 0)) return null;
  return { px, mm: px * scale.mmPerPx };
}

/* One decimal place, because a radiograph measured by hand does not carry two:
   a click is worth about a pixel, and a pixel at a typical scale is a tenth of a
   millimetre or more. */
export const round1 = (v) => Math.round(Number(v) * 10) / 10;

/* A measurement against the library's published figure for the same tooth.
   The difference is signed, so "the crown on this film is 1.2 mm shorter than
   the published figure" is sayable without the page deciding which is right:
   the library figure is an average, and the film is this patient. */
export function compareToLibrary(measuredMm, record, { field = 'crown_length', toleranceMm = 0.5 } = {}) {
  const measured = Number(measuredMm);
  const published = record && Number(record[field]);
  if (!Number.isFinite(measured) || measured <= 0) return { state: 'no-measurement' };
  if (!Number.isFinite(published) || published <= 0) return { state: 'no-library-figure', field };
  const diff = round1(measured - published);
  const state = Math.abs(diff) <= toleranceMm ? 'inside' : diff > 0 ? 'longer' : 'shorter';
  return { state, measured: round1(measured), published, diff, toleranceMm, field };
}

/* The line under the canvas. Every number the page shows comes from here, so the
   text and the arithmetic cannot disagree. */
export function readingLine(reading, { unit = 'mm', template = '{px} px = {mm} mm' } = {}) {
  if (!reading) return null;
  return String(template)
    .replace('{px}', String(Math.round(reading.px)))
    .replace('{mm}', round1(reading.mm).toFixed(1))
    .replace('{unit}', unit);
}
