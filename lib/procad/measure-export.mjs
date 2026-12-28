// The numbers on the ProCAD panel, out as one file a spreadsheet can read.
//
// The panel shows its numbers in the reader's own digits: "٩٫٣" in Arabic, with
// the decimal separator that language uses, and volume rounded to a whole number
// for the label. Copying that text into a file made an export that a colleague
// cannot sum, sort or plot. These are the same numbers the page computed, written
// once, in one row per measurement.
//
// What it does not do: it does not invent a unit. When the file carried no units
// the panel withholds "mm", and the unit column is empty here too, with the reason
// in the note column.

const BOM = '\ufeff';

export function num(value, digits) {
  if (value == null || typeof value === 'boolean' || (typeof value === 'string' && !value.trim())) return '';
  const n = Number(value);
  if (!isFinite(n)) return '';
  // Positive fractional geometry must not become a zero in the CSV either.
  // Keep the same three significant figures as the visible measurement, in plain digits
  // or standard ASCII exponent notation. Integer-count and legacy negative-zero rules stay.
  if (digits > 0 && n > 0 && n < 1) return Number(n.toPrecision(3)).toString();
  const fixed = digits === 0 ? String(Math.round(n)) : n.toFixed(digits);
  return fixed === '-0' || fixed === '-0.0' ? fixed.slice(1) : fixed;
}

function cell(value) {
  let s = String(value == null ? '' : value);
  // Keep plain numeric measurements numeric; neutralize formulas in user-controlled text.
  if (!/^-?\d+(?:\.\d+)?$/.test(s) && (/^[\s\uFEFF]*[=+@-]/.test(s) || /^[\t\r\n]/.test(s))) s = "'" + s;
  return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}

export function toCsv(rows) {
  return BOM + rows.map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n';
}

export function buildRows(o) {
  const words = o.words || {};
  const unit = o.unitKnown ? 'mm' : '';
  const noUnit = o.unitKnown ? '' : (o.unitNote || 'unit not stated: the file carries no units');
  const rows = [['item', 'value', 'unit', 'note']];
  rows.push(['mesh', o.mesh || '', '', '']);
  rows.push(['read', o.when || '', '', '']);
  const labels = o.labels || [];
  const dims = o.dims || {};
  [['w', dims.w], ['h', dims.h], ['d', dims.d]].forEach((pair, i) => {
    rows.push([labels[i] || pair[0], num(pair[1], 1), unit, noUnit]);
  });
  rows.push([words.triangles || 'Triangles', num(o.tris, 0), '', '']);
  const integ = o.integrity || {};
  const closed = integ.valid ? '' : (o.withheld || 'withheld') + ': ' + (integ.words || '');
  rows.push([words.volume || 'Mesh volume', integ.valid ? num(o.volume, 1) : '', integ.valid && unit ? unit + '³' : '', closed || noUnit]);
  rows.push([words.area || 'Surface area', integ.valid ? num(o.area, 1) : '', integ.valid && unit ? unit + '²' : '', closed || noUnit]);
  if (o.slice) {
    const s = o.slice;
    rows.push([words.slice || 'Slice', num(s.h, 1), unit, noUnit]);
    rows.push([words.sliceArea || 'Area at the slice', num(s.area, 1), unit ? unit + '²' : '', noUnit]);
    rows.push([words.slicePerim || 'Perimeter at the slice', num(s.perimeter, 1), unit, noUnit]);
    rows.push([words.sliceWD || 'Width x depth at the slice', num(s.width, 1) + ' x ' + num(s.depth, 1), unit, noUnit]);
  }
  (o.notes || []).forEach((n) => { if (n) rows.push(['note', n, '', '']); });
  return rows;
}
